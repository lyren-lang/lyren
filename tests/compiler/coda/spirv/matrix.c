// Compare a trusted KP square or earlier DP dispatch against the same
// integer product on a new DP dispatch. Check every word before reporting.
#define main vulkan_main
#include "../../../../lyren/std/shader/vulkan.c"
#undef main

struct product {
  uint32_t code[8192], width, height;
  size_t length;
};

static uint32_t left[max_count], right[max_count], result[max_count];
static uint32_t a[max_count], b[max_count], expected[max_count];

static int read_product(struct product *p, const char *path, int dispatch,
                        uint32_t m, uint32_t k, uint32_t n) {
  FILE *f = fopen(path, "rb");
  if (!f) return 1;
  if (dispatch) {
    uint32_t h[16];
    if (fread(h, 4, 16, f) != 16 || memcmp(h, "LGP2", 4) ||
        !h[1] || !h[2] || h[3] != 1 || h[4] != 3 || h[5] != 1 ||
        h[8] != m * k || h[9] != k * n || h[10] != m * n ||
        h[12] != 1 || h[13] != 1 || h[14] != 2) {
      fclose(f);
      return 1;
    }
    p->width = h[1];
    p->height = h[2];
  } else {
    p->width = 64 * ((n + 7) / 8);
    p->height = (m + 7) / 8;
  }
  p->length = fread(p->code, 1, sizeof(p->code), f);
  int bad = !p->length || p->length % 4 || fgetc(f) != EOF || ferror(f);
  fclose(f);
  return bad;
}

static int trial(struct gpu_session *s, struct product *p, struct binding *args,
                 uint64_t *duration) {
  for (uint32_t i = 0; i < args[2].words; ++i) result[i] = ~expected[i];
  uint64_t start = nanos();
  if (launch(s, p->code, p->length, p->width, 1, p->height, 1, 3, args))
    return 1;
  uint64_t end = nanos();
  *duration = end - start;
  return !start || end <= start || memcmp(left, a, 4 * args[0].words) ||
         memcmp(right, b, 4 * args[1].words) ||
         memcmp(expected, result, 4 * args[2].words);
}

static int compare(struct gpu_session *s, struct product *plans,
                   uint32_t m, uint32_t k, uint32_t n) {
  struct binding args[] = {{a, m * k}, {b, k * n}, {result, m * n}};
  for (uint32_t i = 0; i < m * k; ++i)
    left[i] = a[i] = (i + 15) * UINT32_C(2654435769) ^ (i >> 10);
  for (uint32_t i = 0; i < k * n; ++i)
    right[i] = b[i] = (i + 3) * UINT32_C(32572231) ^ (i >> 4);
  for (uint32_t i = 0; i < m; ++i)
    for (uint32_t r = 0; r < k; ++r)
      for (uint32_t j = 0; j < n; ++j)
        expected[i * n + j] += a[i * k + r] * b[r * n + j];

  for (unsigned t = 0; t < 38; ++t) {
    // Incrementing A[i,r] adds B[r,:] to just the ith output row.
    uint32_t i = t % 2 ? m - 1 : t % m, r = t % k;
    left[i * k + r] = ++a[i * k + r];
    for (uint32_t j = 0; j < n; ++j)
      expected[i * n + j] += b[r * n + j];
    uint64_t times[2];
    for (unsigned j = 0; j < 2; ++j) {
      unsigned plan = j ^ (t & 1);
      if (trial(s, &plans[plan], args, &times[plan])) return 1;
    }
    if (t >= 6)
      printf("%u,%u,%u,%u,%" PRIu64 ",%" PRIu64 "\n",
             m, k, n, t - 6, times[0], times[1]);
  }
  return 0;
}

int main(int argc, char **argv) {
  int dispatch = argc == 7 && !strcmp(argv[1], "--dispatch");
  if (dispatch) {
    ++argv;
    --argc;
  }
  if (argc != 6) return 2;
  uint32_t m, k, n;
  if (sscanf(argv[1], "%u", &m) != 1 || sscanf(argv[2], "%u", &k) != 1 ||
      sscanf(argv[3], "%u", &n) != 1 || !m || !k || !n || m > max_count / k ||
      k > max_count / n || m > max_count / n) return 2;
  struct product plans[2];
  if (read_product(plans, argv[4], dispatch, m, k, n) ||
      read_product(plans + 1, argv[5], 1, m, k, n)) return 2;
  struct gpu_session gpu = {0};
  int status = compare(&gpu, plans, m, k, n);
  close_device(&gpu);
  return status;
}
