// The lists of ../commands.lyr in C: what a command uses, whether a list is
// right, and how to join commands. Nothing here depends on Metal.
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// The numbers of commands.lyr.
enum {
    SKIP, FILL, MULTIPLY, PLUS, MINUS, TIMES, OVER, SCALE, GATE, GATHER, GATHER_TIMES,
    GATHER_OVER, RESIDUAL, RELU, EXP, LOGARITHM, LOGISTIC, SWISH, SMOOTH, SUM, SQUARED,
    CLASSIFY, UNPACK, CODES,
};
// BANKS is the first of four bits, one for each operand. The flags after them
// are for join: a product adds the row z, applies relu, keeps an item where z
// is above zero, or takes real as a factor.
enum { ADD = 1, FLIP_X = 2, FLIP_Y = 4, SINGLE = 8, BANKS = 16, ROW = 256, RECTIFY = 512, GATED = 1024, SCALED = 2048 };

typedef struct {
    uint32_t code, rows, cols, inner, width, flags, dst, x, y, z;
    float real;
} command;
_Static_assert(sizeof(command) == 44, "eleven words");

typedef struct {
    uint64_t dst, x, y, z;
} extent;

// The items behind each operand. A wrong list must not reach the GPU.
static extent extents(const command *c) {
    uint64_t n = (uint64_t)c->rows * c->cols, small = (uint64_t)c->inner * c->width;
    uint64_t left = c->flags & SINGLE ? 1 : n;
    switch (c->code) {
    case FILL: return (extent){n, 0, 0, 0};
    case MULTIPLY: return (extent){n, (uint64_t)c->rows * c->inner, (uint64_t)c->inner * c->cols,
                                   c->flags & ROW ? c->cols : c->flags & GATED ? n : 0};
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
    case UNPACK: return (extent){n, (n + 3) / 4, 0, 0};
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

typedef struct {
    unsigned bank;
    uint64_t from, to;
} area;

static area touched(const command *c, int operand) {
    extent e = extents(c);
    uint64_t at = (const uint32_t[4]){c->dst, c->x, c->y, c->z}[operand];
    return (area){bank(c, operand), at, at + (const uint64_t[4]){e.dst, e.x, e.y, e.z}[operand]};
}

static void place(command *c, int operand, area a) {
    *(uint32_t *[4]){&c->dst, &c->x, &c->y, &c->z}[operand] = (uint32_t)a.from;
    c->flags = (c->flags & ~(BANKS << operand)) | a.bank * BANKS << operand;
}

static bool meets(area a, area b) { return a.bank == b.bank && a.from < b.to && b.from < a.to; }

static bool covers(area a, area b) { return a.bank == b.bank && a.from <= b.from && b.to <= a.to; }

static bool writes(const command *c, area a) { return meets(touched(c, 0), a); }

static bool reads(const command *c, area a) {
    for (int i = 1; i < 4; i++)
        if (meets(touched(c, i), a)) return true;
    return c->flags & ADD && writes(c, a);
}

// The next command from i on that uses an area, or that writes to it.
static size_t next_use(const command *list, size_t count, size_t i, area a) {
    while (i < count && !reads(&list[i], a) && !writes(&list[i], a)) i++;
    return i;
}

static size_t next_write(const command *list, size_t count, size_t i, area a) {
    while (i < count && !writes(&list[i], a)) i++;
    return i;
}

// Whether nobody sees an area from command i on, since a later command of the
// list writes over all of it first.
static bool gone(const command *list, size_t count, size_t i, area a) {
    i = next_use(list, count, i, a);
    return i < count && !reads(&list[i], a) && covers(touched(&list[i], 0), a);
}

// A scale by one only copies. Let its readers take the original.
static void uncopy(command *list, size_t count, size_t i) {
    area from = touched(&list[i], 1), copy = touched(&list[i], 0);
    size_t end = next_write(list, count, i + 1, copy), kept = next_write(list, count, i + 1, from);
    if (!gone(list, count, end, copy)) return;
    for (size_t j = i + 1; j < end; j++)
        for (int k = 1; k < 4; k++) {
            area a = touched(&list[j], k);
            if (meets(a, copy) && (j >= kept || !covers(copy, a))) return;
        }
    for (size_t j = i + 1; j < end; j++)
        for (int k = 1; k < 4; k++) {
            area a = touched(&list[j], k);
            if (meets(a, copy)) place(&list[j], k, (area){from.bank, from.from + a.from - copy.from, 0});
        }
    list[i].code = SKIP;
}

// Let a product do what the only reader of its result does with each item.
static bool absorb(command *list, size_t count, size_t i) {
    command *c = &list[i];
    area result = touched(c, 0);
    size_t j = next_use(list, count, i + 1, result);
    if (j == count || !gone(list, count, j + 1, result)) return false;
    const command *next = &list[j];
    area from = touched(next, 1), to = touched(next, 0), other = touched(next, 2);
    if (!covers(from, result) || !covers(result, from)) return false;
    // The product comes first, so nothing may use its new result or change its
    // new operand on the way, and neither does it itself.
    if (next_use(list, count, i, to) != j || next_write(list, count, i, other) < j) return false;
    uint32_t done = c->flags & (ROW | RECTIFY | GATED | SCALED), flags = 0;
    bool add = next->flags & ADD;
    if (next->code == SCALE && add && !done) flags = SCALED | ADD;
    if (next->code == PLUS && !add && !done && next->inner == 1 && next->width == c->cols) flags = ROW;
    if (next->code == RELU && !add && !(done & ~ROW)) flags = RECTIFY;
    if (next->code == GATE && !add && !done) flags = GATED;
    if (!flags) return false;
    c->flags |= flags;
    if (flags == (SCALED | ADD)) c->real = next->real;
    if (flags & (ROW | GATED)) place(c, 3, other);
    place(c, 0, to);
    list[j].code = SKIP;
    return true;
}

// Shorten a valid list without a change to what it leaves behind.
static void join(command *list, size_t count) {
    for (size_t i = 0; i < count; i++) {
        const command *c = &list[i];
        if (c->code == SCALE && c->real == 1 && !(c->flags & (ADD | SINGLE))) uncopy(list, count, i);
    }
    for (size_t i = 0; i < count; i++) {
        const command *c = &list[i];
        if (c->code == MULTIPLY && !(c->flags & ADD) && c->rows >= 8 && c->cols >= 8)
            while (absorb(list, count, i)) {}
    }
}
