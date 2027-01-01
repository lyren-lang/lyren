#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

uint32_t blood_autograd_accelerate_sgemm(const float *a, size_t a_len, uint32_t ta, const float *b, size_t b_len, uint32_t tb,
                                         float beta, float *c, size_t c_len, uint64_t m, uint64_t k, uint64_t n);

static bool inside(uint64_t at, uint64_t items, uint64_t count) {
    return at <= count && items <= count - at;
}

// Lyren cannot lend two parts of one buffer at once if one of them changes.
// The flags say which operands are transposed (1, 2) and which lie in the
// buffer with the result (4, 8).
uint32_t lyren_linalg_sgemm_between(const float *other, size_t other_count, float *all, size_t all_count, uint32_t flags,
                                    uint64_t a, uint64_t b, uint64_t c, float beta, uint64_t m, uint64_t k, uint64_t n) {
    if (m > INT32_MAX || k > INT32_MAX || n > INT32_MAX) return 0;
    uint64_t terms_a = m * k, terms_b = k * n, results = m * n;
    bool same_a = flags & 4, same_b = flags & 8;
    if (!inside(a, terms_a, same_a ? all_count : other_count) || !inside(b, terms_b, same_b ? all_count : other_count) ||
        !inside(c, results, all_count)) return 0;
    if (same_a && a < c + results && c < a + terms_a) return 0;
    if (same_b && b < c + results && c < b + terms_b) return 0;
    return blood_autograd_accelerate_sgemm((same_a ? all : other) + a, terms_a, flags & 1, (same_b ? all : other) + b, terms_b,
                                           flags >> 1 & 1, beta, all + c, results, m, k, n);
}
