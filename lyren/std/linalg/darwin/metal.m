// Encodes the commands of ../commands.lyr for one Metal submission. Every call
// waits for the GPU and keeps no address of its arguments.
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#include <mach/vm_page_size.h>
#include <stdint.h>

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
};
enum { ADD = 1, FLIP_X = 2, FLIP_Y = 4, SINGLE = 8, BANKS = 16 };
enum { DECLINED, DONE, FAILED };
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
    uint32_t code, rows, cols;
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
    NSString *key = [NSString stringWithFormat:@"%@ %u %u %u %d%d%d%d%d%d", name, v.code, v.rows, v.cols,
                                               v.add, v.single, v.flip_a, v.flip_b, v.edge, v.tail];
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
                     MTLSize grid, unsigned team, unsigned memory, bool exact) {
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
    MTLSize threads = MTLSizeMake(team, 1, 1);
    if (exact) [p->encoder dispatchThreads:grid threadsPerThreadgroup:threads];
    else [p->encoder dispatchThreadgroups:grid threadsPerThreadgroup:threads];
}

static void product(pass *p, const span spans[4], uint32_t m, uint32_t k, uint32_t n, bool ta, bool tb, bool add) {
    shape s = {m, n, k, 0, 0};
    variant v = {.add = add, .flip_a = ta, .flip_b = tb};
    if (m < 8 || n < 8) {
        dispatch(p, @"dots", v, spans, false, s, MTLSizeMake(n, m, 1), LANES, 0, false);
        return;
    }
    v.rows = MIN(3, m / 8);
    v.cols = MIN(3, n / 8);
    uint32_t height = 8 * v.rows, width = 8 * v.cols;
    v.edge = m % height || n % width;
    v.tail = k % 8;
    dispatch(p, @"product", v, spans, false, s, MTLSizeMake((n + width - 1) / width, (m + height - 1) / height, 1),
             LANES, v.edge || v.tail ? 256 : 0, false);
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
        span to = last ? out : (span){scratch, 4 * at, 4 * groups};
        dispatch(p, @"folds", (variant){.code = code, .add = last && add}, (span[4]){x, y, {0}, to}, false,
                 (shape){.rows = (uint32_t)n, .real = last ? real : 1}, MTLSizeMake(groups, 1, 1), TEAM, 32, false);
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
    case MULTIPLY: return (extent){n, (uint64_t)c->rows * c->inner, (uint64_t)c->inner * c->cols, 0};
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
    case MULTIPLY:
        product(p, spans, c->rows, c->inner, c->cols, c->flags & FLIP_X, c->flags & FLIP_Y, add);
        return;
    case SUM: case SQUARED:
        fold(p, c->code, spans[0], spans[1], 0, spans[3], n, 1, add);
        return;
    case CLASSIFY: {
        span losses = {scratch, 0, 4 * (uint64_t)c->rows};
        span slopes = {spans[3].buffer, spans[3].at + 4, 4 * n};
        dispatch(p, @"classes", (variant){0}, (span[4]){spans[0], spans[1], losses, slopes}, true, s,
                 MTLSizeMake(c->rows, 1, 1), LANES, 0, false);
        spans[3].size = 4;
        fold(p, SUM, losses, (span){0}, c->rows, spans[3], c->rows, 1 / (float)c->rows, false);
        return;
    }
    case GATHER: case GATHER_TIMES: case GATHER_OVER:
        if (small == n) break;
        dispatch(p, @"gathers", v, spans, false, s, MTLSizeMake(small, 1, 1), TEAM, 32, false);
        return;
    case PLUS: case MINUS: case TIMES: case OVER:
        v.edge = small != n;
        break;
    }
    dispatch(p, @"items", v, spans, false, s, MTLSizeMake(n, 1, 1), TEAM, 0, true);
}

uint32_t lyren_linalg_metal_available(void) { return ready(); }

uint32_t lyren_linalg_metal_run(const float *list, size_t words, float *values, size_t value_count, float *grads,
                                size_t grad_count) {
    if (!ready() || words % 11) return DECLINED;
    // Threads of the program share the pipelines and the scratch buffer.
    @autoreleasepool { @synchronized (queue) {
        const command *commands = (const command *)list;
        size_t count = words / 11, counts[2] = {value_count, grad_count};
        uint64_t spare = 0;
        for (size_t i = 0; i < count; i++) {
            const command *c = &commands[i];
            if (!valid(c, counts) || !classed(c, (const uint32_t *)(bank(c, 2) ? grads : values))) return DECLINED;
            uint64_t n = (uint64_t)c->rows * c->cols;
            if (c->code == SUM || c->code == SQUARED) spare = MAX(spare, folded(n));
            if (c->code == CLASSIFY) spare = MAX(spare, c->rows + folded(c->rows));
        }
        if (4 * spare > scratch.length)
            scratch = [device newBufferWithLength:4 * spare
                                          options:MTLResourceStorageModePrivate | MTLResourceHazardTrackingModeUntracked];
        if (4 * spare > scratch.length) return DECLINED;
        span banks[2] = {0};
        id<MTLBuffer> v = borrow(values, value_count, &banks[0].at), g = borrow(grads, grad_count, &banks[1].at);
        if (!v || !g) return DECLINED;
        banks[0].buffer = v;
        banks[1].buffer = g;
        id<MTLCommandBuffer> buffer = [queue commandBuffer];
        pass p = {.encoder = [buffer computeCommandEncoderWithDispatchType:MTLDispatchTypeConcurrent]};
        if (!p.encoder) return DECLINED;
        for (size_t i = 0; i < count && !p.broken; i++) encode(&p, &commands[i], banks);
        [p.encoder endEncoding];
        if (p.broken) return DECLINED;
        [buffer commit];
        [buffer waitUntilCompleted];
        if (buffer.status == MTLCommandBufferStatusCompleted) return DONE;
        NSLog(@"lyren linalg: %@", buffer.error);
        return FAILED;
    } }
}
