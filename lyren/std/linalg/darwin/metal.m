// Encodes the commands of ../commands.lyr for Metal. No call keeps an address of
// its arguments. A run waits for the GPU, and a session has buffers of its own.
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include <mach/vm_page_size.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

__asm__(".section __TEXT,__const\n"
        ".globl _lyren_linalg_kernels, _lyren_linalg_kernels_end\n"
        "_lyren_linalg_kernels:\n.incbin \"kernels.metal\"\n"
        "_lyren_linalg_kernels_end:\n.byte 0\n.text\n");
extern const char lyren_linalg_kernels[], lyren_linalg_kernels_end[];

// The numbers of commands.lyr.
enum {
    SKIP, FILL, MULTIPLY, PLUS, MINUS, TIMES, OVER, SCALE, GATE, GATHER, GATHER_TIMES,
    GATHER_OVER, RESIDUAL, RELU, EXP, LOGARITHM, LOGISTIC, SWISH, SMOOTH, SUM, SQUARED,
    CLASSIFY, CODES,
    // From here on only for join.
    UPDATE = CODES,
};
enum { ADD = 1, FLIP_X = 2, FLIP_Y = 4, SINGLE = 8, BANKS = 16 };
enum { DECLINED, DONE, FAILED };
enum { AHEAD = 2 };
enum { TEAM = 256, FOLD = 16 * TEAM, LANES = 32 };

typedef struct {
    uint32_t code, rows, cols, inner, width, flags, dst, x, y, z;
    float real;
} command;
_Static_assert(sizeof(command) == 44, "eleven words");

typedef struct {
    uint32_t rows, cols, inner, width;
    float real;
} shape;

// A span of bytes in one of the buffers. No id marks an operand without use.
typedef struct {
    __unsafe_unretained id<MTLBuffer> buffer;
    uint64_t at, size;
} span;

typedef struct {
    uint32_t code, rows, cols, parts;
    bool add, single, flip_a, flip_b, edge, tail;
} variant;

static id<MTLDevice> device;
static id<MTLCommandQueue> queue;
static id<MTLLibrary> library;
static NSMutableDictionary<NSString *, id<MTLComputePipelineState>> *pipelines;
static id<MTLBuffer> scratch;

static bool ready(void) {
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        @autoreleasepool {
            device = MTLCreateSystemDefaultDevice();
            // SIMD group matrices need this family. The kernels expect 32 lanes.
            if (![device supportsFamily:MTLGPUFamilyApple7] || !device.hasUnifiedMemory) return;
            NSString *source = [[NSString alloc] initWithBytes:lyren_linalg_kernels
                                                        length:lyren_linalg_kernels_end - lyren_linalg_kernels
                                                      encoding:NSUTF8StringEncoding];
            MTLCompileOptions *options = [MTLCompileOptions new];
            options.fastMathEnabled = NO;
            NSError *error = nil;
            library = [device newLibraryWithSource:source options:options error:&error];
            if (!library) NSLog(@"lyren linalg: %@", error);
            pipelines = [NSMutableDictionary new];
            queue = [device newCommandQueue];
        }
    });
    return library && queue;
}

static id<MTLComputePipelineState> pipeline(NSString *name, variant v) {
    NSString *key = [NSString stringWithFormat:@"%@ %u %u %u %u %d%d%d%d%d%d", name, v.code, v.rows, v.cols,
                                               v.parts, v.add, v.single, v.flip_a, v.flip_b, v.edge, v.tail];
    id<MTLComputePipelineState> state = pipelines[key];
    if (state) return state;
    MTLFunctionConstantValues *values = [MTLFunctionConstantValues new];
    [values setConstantValue:&v.code type:MTLDataTypeUInt atIndex:0];
    [values setConstantValue:&v.add type:MTLDataTypeBool atIndex:1];
    [values setConstantValue:&v.single type:MTLDataTypeBool atIndex:2];
    [values setConstantValue:&v.flip_a type:MTLDataTypeBool atIndex:3];
    [values setConstantValue:&v.flip_b type:MTLDataTypeBool atIndex:4];
    [values setConstantValue:&v.rows type:MTLDataTypeUInt atIndex:5];
    [values setConstantValue:&v.cols type:MTLDataTypeUInt atIndex:6];
    [values setConstantValue:&v.edge type:MTLDataTypeBool atIndex:7];
    [values setConstantValue:&v.tail type:MTLDataTypeBool atIndex:8];
    [values setConstantValue:&v.parts type:MTLDataTypeUInt atIndex:9];
    NSError *error = nil;
    id<MTLFunction> function = [library newFunctionWithName:name constantValues:values error:&error];
    if (function) state = [device newComputePipelineStateWithFunction:function error:&error];
    if (!state) NSLog(@"lyren linalg: %@", error);
    if (state.threadExecutionWidth != LANES) return nil;
    pipelines[key] = state;
    return state;
}

// Metal takes whole pages. Those around a slice are mapped as well.
static id<MTLBuffer> borrow(const float *data, size_t count, uint64_t *offset) {
    uintptr_t page = vm_page_size, start = (uintptr_t)data & ~(page - 1);
    *offset = (uintptr_t)data - start;
    size_t length = (*offset + 4 * count + page - 1) & ~(page - 1);
    return [device newBufferWithBytesNoCopy:(void *)start
                                     length:length ?: page
                                    options:MTLResourceStorageModeShared | MTLResourceHazardTrackingModeUntracked
                                deallocator:nil];
}

typedef struct {
    span use;
    bool write;
} touch;

typedef struct {
    __unsafe_unretained id<MTLComputeCommandEncoder> encoder;
    __unsafe_unretained id<MTLBuffer> scratch;
    touch uses[64];
    unsigned count;
    bool broken;
} pass;

static bool clash(const pass *p, span s, bool write) {
    for (unsigned i = 0; i < p->count; i++) {
        const touch *u = &p->uses[i];
        if ((write || u->write) && u->use.buffer == s.buffer && u->use.at < s.at + s.size && s.at < u->use.at + u->use.size)
            return true;
    }
    return false;
}

// Dispatches run concurrently. Wait only if this one touches what another wrote,
// or writes what another still reads.
static void order(pass *p, const span spans[4], const bool writes[4]) {
    bool wait = p->count + 4 > 64;
    for (int i = 0; i < 4; i++) wait |= spans[i].buffer && clash(p, spans[i], writes[i]);
    if (wait) {
        [p->encoder memoryBarrierWithScope:MTLBarrierScopeBuffers];
        p->count = 0;
    }
    for (int i = 0; i < 4; i++)
        if (spans[i].buffer) p->uses[p->count++] = (touch){spans[i], writes[i]};
}

static void dispatch(pass *p, NSString *name, variant v, const span spans[4], bool two, shape s,
                     MTLSize grid, MTLSize threads, unsigned memory, bool exact) {
    id<MTLComputePipelineState> state = pipeline(name, v);
    if (!state) {
        p->broken = true;
        return;
    }
    order(p, spans, (const bool[4]){false, false, two, true});
    [p->encoder setComputePipelineState:state];
    for (int i = 0; i < 4; i++)
        if (spans[i].buffer) [p->encoder setBuffer:spans[i].buffer offset:spans[i].at atIndex:i];
        // Validation wants every binding that a kernel declares.
        else [p->encoder setBuffer:spans[3].buffer offset:spans[3].at atIndex:i];
    [p->encoder setBytes:&s length:sizeof s atIndex:4];
    if (memory) [p->encoder setThreadgroupMemoryLength:memory atIndex:0];
    if (exact) [p->encoder dispatchThreads:grid threadsPerThreadgroup:threads];
    else [p->encoder dispatchThreadgroups:grid threadsPerThreadgroup:threads];
}

static MTLSize line(unsigned threads) { return MTLSizeMake(threads, 1, 1); }

static uint64_t tiles(uint64_t items, uint32_t blocks) { return (items + 8 * blocks - 1) / (8 * blocks); }

// Sizes from a sweep on an M3 Pro, see .x/bench/autograd.md. Large tiles read
// less per term, but a GPU needs some hundred SIMD groups to be busy.
static variant tiled(variant v, uint32_t m, uint32_t k, uint32_t n) {
    enum { LONG = 384, TILES = 24, GROUPS = 256, PARTS = 8, BLOCKS = 4, MEMORY = 128 };
    v.rows = MIN(k < LONG ? 2 : 4, m / 8);
    v.cols = MIN(4, n / 8);
    while (v.rows * v.cols > BLOCKS && tiles(m, v.rows) * tiles(n, v.cols) < TILES) *(v.rows < v.cols ? &v.cols : &v.rows) -= 1;
    v.parts = k < LONG ? 1 : 4;
    uint64_t groups = tiles(m, v.rows) * tiles(n, v.cols);
    // The sums of all parts and one more block have to fit into 32 KiB.
    while (v.parts < PARTS && groups * v.parts < GROUPS && k / 8 >= 2 * v.parts && v.rows * v.cols * v.parts * 2 < MEMORY)
        v.parts *= 2;
    v.edge = m % (8 * v.rows) || n % (8 * v.cols);
    v.tail = k % 8;
    return v;
}

static void product(pass *p, const span spans[4], const command *c) {
    uint32_t m = c->rows, k = c->inner, n = c->cols;
    shape s = {m, n, k, 0, c->real};
    variant v = {.add = c->flags & ADD, .single = c->code == UPDATE, .flip_a = c->flags & FLIP_X, .flip_b = c->flags & FLIP_Y};
    if (m < 8 || n < 8) {
        dispatch(p, @"dots", v, spans, false, s, MTLSizeMake(n, m, 1), line(LANES), 0, false);
        return;
    }
    v = tiled(v, m, k, n);
    // One block for the ends of the operands, then the sums of each part.
    unsigned blocks = v.parts > 1 ? 1 + v.rows * v.cols * v.parts : v.edge || v.tail;
    dispatch(p, @"product", v, spans, false, s, MTLSizeMake(tiles(n, v.cols), tiles(m, v.rows), 1),
             line(LANES * v.parts), 256 * blocks, false);
}

// The scratch items that folding n items to one needs in between.
static uint64_t folded(uint64_t n) {
    uint64_t all = 0;
    while (n > FOLD) all += n = (n + FOLD - 1) / FOLD;
    return all;
}

static void fold(pass *p, uint32_t code, span x, span y, uint64_t at, span out, uint64_t n, float real,
                 bool add) {
    for (;;) {
        uint64_t groups = (n + FOLD - 1) / FOLD;
        bool last = groups == 1;
        span to = last ? out : (span){p->scratch, 4 * at, 4 * groups};
        dispatch(p, @"folds", (variant){.code = code, .add = last && add}, (span[4]){x, y, {0}, to}, false,
                 (shape){.rows = (uint32_t)n, .real = last ? real : 1}, line(groups), line(TEAM), 32, false);
        if (last) return;
        at += groups;
        n = groups;
        code = SUM;
        x = to;
        y = (span){0};
    }
}

typedef struct {
    uint64_t dst, x, y, z;
} extent;

// The items behind each operand. A wrong list must not reach the GPU.
static extent extents(const command *c) {
    uint64_t n = (uint64_t)c->rows * c->cols, small = (uint64_t)c->inner * c->width;
    uint64_t left = c->flags & SINGLE ? 1 : n;
    switch (c->code) {
    case FILL: return (extent){n, 0, 0, 0};
    case MULTIPLY: case UPDATE: return (extent){n, (uint64_t)c->rows * c->inner, (uint64_t)c->inner * c->cols, 0};
    case PLUS: case MINUS: case TIMES: case OVER: return (extent){n, left, small, 0};
    case SCALE: return (extent){n, left, 0, 0};
    case GATE: return (extent){n, left, n, 0};
    case GATHER: return (extent){small, n, 0, 0};
    case GATHER_TIMES: return (extent){small, n, n, 0};
    case GATHER_OVER: return (extent){small, n, n, small};
    case RESIDUAL: return (extent){n, n, n, 1};
    case RELU: case EXP: return (extent){n, n, 0, 0};
    case LOGARITHM: case LOGISTIC: case SWISH: case SMOOTH: return (extent){2 * n, n, 0, 0};
    case SUM: return (extent){1, n, 0, 0};
    case SQUARED: return (extent){1, n, n, 0};
    case CLASSIFY: return (extent){n + 1, n, c->rows, 0};
    default: return (extent){0};
    }
}

static unsigned bank(const command *c, int operand) { return c->flags / BANKS >> operand & 1; }

static bool repeats(const command *c) {
    return c->width && c->cols % c->width == 0 && (c->inner == 1 || c->inner == c->rows);
}

static bool valid(const command *c, const size_t counts[2]) {
    if (c->code >= CODES) return false;
    if (c->code == SKIP) return true;
    extent e = extents(c);
    uint64_t sizes[4] = {e.dst, e.x, e.y, e.z};
    uint32_t starts[4] = {c->dst, c->x, c->y, c->z};
    for (int i = 0; i < 4; i++)
        if (sizes[i] > UINT32_MAX || (sizes[i] && starts[i] + sizes[i] > counts[bank(c, i)])) return false;
    // The threads of one dispatch have no order, so no operand may overlap the result.
    for (int i = 1; i < 4; i++)
        if (sizes[i] && bank(c, i) == bank(c, 0) && starts[i] < c->dst + e.dst && c->dst < starts[i] + sizes[i]) return false;
    if (c->code == CLASSIFY && c->flags & ADD) return false;
    bool pairs = c->code >= PLUS && c->code <= OVER, gathers = c->code >= GATHER && c->code <= GATHER_OVER;
    return e.dst && e.x + (c->code == FILL) && (!(pairs || gathers) || repeats(c));
}

static bool classed(const command *c, const uint32_t *labels) {
    if (c->code != CLASSIFY) return true;
    for (uint32_t i = 0; i < c->rows; i++)
        if (labels[c->y + i] >= c->cols) return false;
    return true;
}

static void encode(pass *p, const command *c, const span banks[2]) {
    extent e = extents(c);
    uint64_t sizes[4] = {e.dst, e.x, e.y, e.z};
    uint32_t starts[4] = {c->dst, c->x, c->y, c->z};
    span o[4] = {0};
    for (int i = 0; i < 4; i++) {
        span from = banks[bank(c, i)];
        if (sizes[i]) o[i] = (span){from.buffer, from.at + 4 * (uint64_t)starts[i], 4 * sizes[i]};
    }
    span spans[4] = {o[1], o[2], o[3], o[0]};
    uint64_t n = (uint64_t)c->rows * c->cols, small = (uint64_t)c->inner * c->width;
    bool add = c->flags & ADD;
    shape s = {c->rows, c->cols, c->inner, c->width, c->real};
    variant v = {.code = c->code, .add = add, .single = (c->flags & SINGLE) != 0};
    switch (c->code) {
    case SKIP: return;
    case MULTIPLY: case UPDATE:
        product(p, spans, c);
        return;
    case SUM: case SQUARED:
        fold(p, c->code, spans[0], spans[1], 0, spans[3], n, 1, add);
        return;
    case CLASSIFY: {
        span losses = {p->scratch, 0, 4 * (uint64_t)c->rows};
        span slopes = {spans[3].buffer, spans[3].at + 4, 4 * n};
        dispatch(p, @"classes", (variant){0}, (span[4]){spans[0], spans[1], losses, slopes}, true, s,
                 line(c->rows), line(LANES), 0, false);
        spans[3].size = 4;
        fold(p, SUM, losses, (span){0}, c->rows, spans[3], c->rows, 1 / (float)c->rows, false);
        return;
    }
    case GATHER: case GATHER_TIMES: case GATHER_OVER:
        if (small == n) break;
        v.single = small < LANES / 2 && n / small > TEAM;
        dispatch(p, @"gathers", v, spans, false, s, line(v.single ? small : (small + LANES - 1) / LANES), line(TEAM),
                 4 * TEAM, false);
        return;
    case PLUS: case MINUS: case TIMES: case OVER:
        v.edge = small != n;
        break;
    }
    // Rows and columns spare a repeated operand the divisions.
    unsigned across = v.edge ? MIN(c->cols, TEAM) : TEAM;
    dispatch(p, @"items", v, spans, false, s, v.edge ? MTLSizeMake(c->cols, c->rows, 1) : line(n),
             MTLSizeMake(across, TEAM / across, 1), 0, true);
}

uint32_t lyren_linalg_metal_available(void) { return ready(); }

// The scratch bytes that a list needs, or none if it must not reach the GPU.
static bool measure(const command *commands, size_t count, const size_t counts[2], uint64_t *bytes) {
    uint64_t spare = 0;
    for (size_t i = 0; i < count; i++) {
        const command *c = &commands[i];
        if (!valid(c, counts)) return false;
        uint64_t n = (uint64_t)c->rows * c->cols;
        if (c->code == SUM || c->code == SQUARED) spare = MAX(spare, folded(n));
        if (c->code == CLASSIFY) spare = MAX(spare, c->rows + folded(c->rows));
    }
    *bytes = 4 * spare;
    return true;
}

typedef struct {
    unsigned bank;
    uint64_t from, to;
} area;

static area touched(const command *c, int operand) {
    extent e = extents(c);
    uint64_t at = (const uint32_t[4]){c->dst, c->x, c->y, c->z}[operand];
    return (area){bank(c, operand), at, at + (const uint64_t[4]){e.dst, e.x, e.y, e.z}[operand]};
}

static bool meets(area a, area b) { return a.bank == b.bank && a.from < b.to && b.from < a.to; }

static bool reads(const command *c, area a) {
    for (int i = 1; i < 4; i++)
        if (meets(touched(c, i), a)) return true;
    return c->flags & ADD && meets(touched(c, 0), a);
}

static bool uses(const command *c, area a) { return reads(c, a) || meets(touched(c, 0), a); }

// The next command from i on that uses an area.
static size_t next_use(const command *list, size_t count, size_t i, area a) {
    while (i < count && !uses(&list[i], a)) i++;
    return i;
}

// Let a product change the weights itself if nothing but their update reads
// it. That holds if a later command writes over it before the list ends.
static void join(command *list, size_t count) {
    for (size_t i = 0; i < count; i++) {
        command *c = &list[i];
        if (c->code != MULTIPLY || c->flags & ADD || c->rows < 8 || c->cols < 8) continue;
        area result = touched(c, 0);
        size_t j = next_use(list, count, i + 1, result);
        if (j == count || list[j].code != SCALE || !(list[j].flags & ADD)) continue;
        area from = touched(&list[j], 1), weights = touched(&list[j], 0);
        if (from.from != result.from || from.to != result.to || next_use(list, count, i, weights) != j) continue;
        size_t k = next_use(list, count, j + 1, result);
        if (k == count || reads(&list[k], result)) continue;
        area over = touched(&list[k], 0);
        if (over.from > result.from || over.to < result.to) continue;
        c->code = UPDATE;
        c->flags = (c->flags & ~BANKS) | (list[j].flags & BANKS) | ADD;
        c->dst = list[j].dst;
        c->real = list[j].real;
        list[j].code = SKIP;
    }
}

static bool encode_all(id<MTLCommandBuffer> buffer, const command *commands, size_t count, const span banks[2],
                       id<MTLBuffer> spare) {
    pass p = {.encoder = [buffer computeCommandEncoderWithDispatchType:MTLDispatchTypeConcurrent], .scratch = spare};
    command *list = malloc((count + 1) * sizeof *list);
    if (!p.encoder || !list) {
        [p.encoder endEncoding];
        free(list);
        return false;
    }
    memcpy(list, commands, count * sizeof *list);
    join(list, count);
    for (size_t i = 0; i < count && !p.broken; i++) encode(&p, &list[i], banks);
    free(list);
    [p.encoder endEncoding];
    return !p.broken;
}

static uint32_t outcome(id<MTLCommandBuffer> buffer) {
    [buffer waitUntilCompleted];
    if (buffer.status == MTLCommandBufferStatusCompleted) return DONE;
    NSLog(@"lyren linalg: %@", buffer.error);
    return FAILED;
}

uint32_t lyren_linalg_metal_run(const float *list, size_t words, float *values, size_t value_count, float *grads,
                                size_t grad_count) {
    if (!ready() || words % 11) return DECLINED;
    // Threads of the program share the pipelines and the scratch buffer.
    @autoreleasepool { @synchronized (queue) {
        const command *commands = (const command *)list;
        size_t count = words / 11, counts[2] = {value_count, grad_count};
        uint64_t spare;
        if (!measure(commands, count, counts, &spare)) return DECLINED;
        for (size_t i = 0; i < count; i++)
            if (!classed(&commands[i], (const uint32_t *)(bank(&commands[i], 2) ? grads : values))) return DECLINED;
        if (spare > scratch.length)
            scratch = [device newBufferWithLength:spare
                                          options:MTLResourceStorageModePrivate | MTLResourceHazardTrackingModeUntracked];
        if (spare > scratch.length) return DECLINED;
        span banks[2] = {0};
        id<MTLBuffer> v = borrow(values, value_count, &banks[0].at), g = borrow(grads, grad_count, &banks[1].at);
        if (!v || !g) return DECLINED;
        banks[0].buffer = v;
        banks[1].buffer = g;
        id<MTLCommandBuffer> buffer = [queue commandBuffer];
        if (!encode_all(buffer, commands, count, banks, scratch)) return DECLINED;
        [buffer commit];
        return outcome(buffer);
    } }
}

// A copy of the values and gradients that outlives a call. Metal tracks the
// hazards of these buffers, so each list sees the results of the one before.
@interface LyrenFlight : NSObject {
@public
    id<MTLCommandBuffer> buffer;
    id<MTLBlitCommandEncoder> sends;
    id<MTLBuffer> staging, results;
    size_t used, count;
}
@end
@implementation LyrenFlight
@end

@interface LyrenSession : NSObject {
@public
    id<MTLBuffer> banks[2], scratch;
    size_t counts[2];
    LyrenFlight *flights[AHEAD];
    uint32_t started, received;
}
@end
@implementation LyrenSession
@end

static NSMutableDictionary<NSNumber *, LyrenSession *> *sessions;

static LyrenSession *session_of(uint32_t number) {
    if (!ready()) return nil;
    @synchronized (queue) { return sessions[@(number)]; }
}

static id<MTLBuffer> shared(size_t bytes) {
    return [device newBufferWithLength:MAX(bytes, 4) options:MTLResourceStorageModeShared];
}

// The flight of the next list, with an open command buffer. None if all fly.
static LyrenFlight *next_flight(LyrenSession *s) {
    if (s->started - s->received == AHEAD) return nil;
    LyrenFlight *f = s->flights[s->started % AHEAD];
    if (!f->buffer) {
        f->buffer = [queue commandBuffer];
        f->used = 0;
    }
    return f->buffer ? f : nil;
}

// The number of a new session, or 0.
uint32_t lyren_linalg_metal_open(const float *values, size_t value_count, const float *grads, size_t grad_count) {
    static uint32_t last;
    if (!ready()) return 0;
    @autoreleasepool {
        LyrenSession *s = [LyrenSession new];
        const float *from[2] = {values, grads};
        s->counts[0] = value_count;
        s->counts[1] = grad_count;
        for (int i = 0; i < 2; i++) {
            if (!(s->banks[i] = shared(4 * s->counts[i]))) return 0;
            if (s->counts[i]) memcpy(s->banks[i].contents, from[i], 4 * s->counts[i]);
        }
        for (int i = 0; i < AHEAD; i++) s->flights[i] = [LyrenFlight new];
        @synchronized (queue) {
            if (!sessions) sessions = [NSMutableDictionary new];
            if (last == UINT32_MAX) return 0;
            sessions[@(++last)] = s;
            return last;
        }
    }
}

// Copy items now and let the next list find them among the values.
uint32_t lyren_linalg_metal_send(uint32_t number, uint32_t at, const float *items, size_t count) {
    @autoreleasepool {
        LyrenSession *s = session_of(number);
        if (!s || at > s->counts[0] || count > s->counts[0] - at) return DECLINED;
        LyrenFlight *f = next_flight(s);
        if (!f) return DECLINED;
        if (!count) return DONE;
        size_t bytes = 4 * count;
        if (f->used + bytes > f->staging.length) {
            // The command buffer keeps the old one for what it holds already.
            f->staging = shared(f->used + bytes);
            f->used = 0;
            if (!f->staging) return FAILED;
        }
        if (!f->sends) f->sends = [f->buffer blitCommandEncoder];
        memcpy((char *)f->staging.contents + f->used, items, bytes);
        [f->sends copyFromBuffer:f->staging sourceOffset:f->used toBuffer:s->banks[0] destinationOffset:4 * (size_t)at size:bytes];
        f->used += bytes;
        return DONE;
    }
}

// Run a list behind those that fly, then keep some of the values for receive.
uint32_t lyren_linalg_metal_start(uint32_t number, const float *list, size_t words, uint32_t at, uint32_t count) {
    @autoreleasepool {
        LyrenSession *s = session_of(number);
        uint64_t spare;
        if (!s || words % 11 || at > s->counts[0] || count > s->counts[0] - at) return DECLINED;
        if (!measure((const command *)list, words / 11, s->counts, &spare)) return DECLINED;
        LyrenFlight *f = next_flight(s);
        if (!f) return DECLINED;
        if (spare > s->scratch.length) s->scratch = [device newBufferWithLength:spare options:MTLResourceStorageModePrivate];
        if (4 * (size_t)count > f->results.length) f->results = shared(4 * (size_t)count);
        if (spare > s->scratch.length || 4 * (size_t)count > f->results.length) return FAILED;
        [f->sends endEncoding];
        f->sends = nil;
        const span banks[2] = {{s->banks[0], 0, 0}, {s->banks[1], 0, 0}};
        bool whole;
        // Threads of the program share the pipelines.
        @synchronized (queue) { whole = encode_all(f->buffer, (const command *)list, words / 11, banks, s->scratch); }
        if (!whole) {
            f->buffer = nil;
            return DECLINED;
        }
        if (count) {
            id<MTLBlitCommandEncoder> copy = [f->buffer blitCommandEncoder];
            [copy copyFromBuffer:s->banks[0] sourceOffset:4 * (size_t)at toBuffer:f->results destinationOffset:0 size:4 * (size_t)count];
            [copy endEncoding];
        }
        f->count = count;
        [f->buffer commit];
        s->started++;
        return DONE;
    }
}

// Wait for the oldest list that flies and copy what start kept.
uint32_t lyren_linalg_metal_receive(uint32_t number, float *items, size_t count) {
    @autoreleasepool {
        LyrenSession *s = session_of(number);
        if (!s || s->started == s->received) return DECLINED;
        LyrenFlight *f = s->flights[s->received % AHEAD];
        if (count != f->count) return DECLINED;
        uint32_t status = outcome(f->buffer);
        if (status == DONE && count) memcpy(items, f->results.contents, 4 * count);
        f->buffer = nil;
        s->received++;
        return status;
    }
}

// Wait for all lists, copy both buffers back and end the session.
uint32_t lyren_linalg_metal_close(uint32_t number, float *values, size_t value_count, float *grads, size_t grad_count) {
    @autoreleasepool {
        LyrenSession *s = session_of(number);
        if (!s || value_count != s->counts[0] || grad_count != s->counts[1]) return DECLINED;
        uint32_t status = DONE;
        for (; s->received != s->started; s->received++)
            if (outcome(s->flights[s->received % AHEAD]->buffer) != DONE) status = FAILED;
        LyrenFlight *open = s->flights[s->started % AHEAD];
        [open->sends endEncoding];
        if (status == DONE && value_count) memcpy(values, s->banks[0].contents, 4 * value_count);
        if (status == DONE && grad_count) memcpy(grads, s->banks[1].contents, 4 * grad_count);
        @synchronized (queue) { [sessions removeObjectForKey:@(number)]; }
        return status;
    }
}
