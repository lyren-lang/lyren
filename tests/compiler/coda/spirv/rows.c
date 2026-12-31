// Replay a trusted DP tune bundle or compare DP rows or TP countdowns.
// No driver timing is a pass condition.
#define main vulkan_main
#include "../../../../lyren/std/shader/vulkan.c"
#undef main
#include <float.h>

static uint32_t input[max_count], output[max_count], reference[max_count];

static int trial(struct gpu_session *gpu, const struct variant *plan,
                 struct binding *b, uint64_t *elapsed) {
  for (uint32_t j = 0; j < b[1].words; ++j) output[j] = ~reference[j];
  uint64_t start = nanos();
  if (run_rows(gpu, plan, b)) return 1;
  uint64_t end = nanos();
  *elapsed = end - start;
  return !start || end < start ||
         !input_matches(&gpu->last, input) ||
         memcmp(output, reference, 4 * b[1].words);
}

static int compare(struct gpu_session *gpu, struct variant *plans,
                   uint32_t width, uint32_t rows, size_t length, int chunks) {
  struct variant previous = plans[2];
  previous.chunk = 512;
  const struct variant *pair[] = {chunks ? &previous : &plans[0], &plans[2]};
  unsigned words = width * rows;
  struct binding b[] = {{input, words}, {output, rows}};
  for (uint32_t i = 0; i < words; ++i) {
    input[i] = ((i + 1) * UINT32_C(2654435769) ^ (i >> 5)) - 13;
    reference[i / width] += input[i];
  }
  // Six warmups, then reverse the order on alternate rounds. A fresh
  // edit in each row rules out a cached result or an omitted upload.
  for (unsigned round = 0; round < 38; ++round) {
    for (uint32_t j = 0; j < rows; ++j) {
      input[j * width + (round * 101 + 17) % width] -= j + 1;
      reference[j] -= j + 1;
    }
    uint64_t times[2];
    for (unsigned i = 0; i < 2; ++i) {
      unsigned k = i ^ (round & 1);
      if (trial(&gpu[k], pair[k], b, &times[k])) return 1;
    }
    if (round >= 6)
      printf("%u,%u,%u,%" PRIu64 ",%" PRIu64 "\n",
             width, rows, round - 6, times[0], times[1]);
  }
  // The shader bytes and both host bindings stay identical. Reusing the
  // wrong recording would silently measure the previous schedule.
  uint64_t elapsed;
  if (trial(&gpu[0], &previous, b, &elapsed) ||
      gpu[0].last.chunk != previous.chunk ||
      trial(&gpu[0], &plans[2], b, &elapsed) ||
      gpu[0].last.chunk != 2048 ||
      gpu[0].last.words[2] != rows * ((width + 2047) / 2048)) return 1;
  if (width % chunk_words) {
    // Corrupt both ends of the padding and a live word in the last row.
    // Detect each edit, then check that the next upload repairs them.
    struct recording *p = &gpu[0].last;
    p->mapped[0][width] = 1;
    if (input_matches(p, input)) return 1;
    p->mapped[0][width] = 0;
    uint32_t stride = (width + chunk_words - 1) / chunk_words * chunk_words;
    p->mapped[0][rows * stride - 1] = 1;
    if (input_matches(p, input)) return 1;
    p->mapped[0][rows * stride - 1] = 0;
    ++p->mapped[0][(rows - 1) * stride + width - 1];
    if (input_matches(p, input)) return 1;
    p->mapped[0][width] = 1;
    p->mapped[0][rows * stride - 1] = 1;
    if (trial(&gpu[0], &plans[2], b, &elapsed)) return 1;
  }
  if (trial(&gpu[0], &plans[0], b, &elapsed) || gpu[0].last.chunk) return 1;
  // Run the actual search and a second call with changed input. A CPU
  // implementation must retain one of the original schedules.
  if (tune(&gpu[0], plans, length, b) || memcmp(output, reference, 4 * rows))
    return 1;
  uint32_t chunk = gpu[0].last.chunk;
  if (gpu[0].cpu && chunk) return 1;
  ++input[words - 1];
  ++reference[rows - 1];
  memset(output, 0, 4 * rows);
  return tune(&gpu[0], plans, length, b) || gpu[0].last.chunk != chunk ||
         memcmp(output, reference, 4 * rows);
}

// Width is baked into the bundle. These launches change just the number
// of rows and the corresponding buffer sizes. Start with three rows cached.
static int choices(struct gpu_session *s, const struct variant *plans,
                   uint32_t width, size_t length) {
  const unsigned counts[] = {1, 3, 2, 3, 1};
  unsigned prior = 3;
  for (unsigned i = 0; i < 5; ++i) {
    unsigned rows = counts[i];
    struct binding b[] = {{input, rows * width}, {output, rows}};
    for (unsigned j = 0; j < rows; ++j) {
      input[(j + 1) * width - 1] -= i + j + 1;
      reference[j] -= i + j + 1;
      output[j] = ~reference[j];
    }
    // Drop the commands before a hit. The physical device is still live.
    if (i == 1) release_device(s);
    if (tune(s, plans, length, b) || memcmp(output, reference, 4 * rows) ||
        !input_matches(&s->last, input) || !s->choices[0] || !s->choices[1] ||
        s->choices[0]->rows != rows || s->choices[1]->rows != prior) return 1;
    prior = rows;
  }
  return 0;
}

// Compare row groups or split scans with either layout or a lane per row.
// Change a different word of every input row each round.
enum operation {
  scan_rows, sum_rows, float_rows, indexed_fold, tuned_rows, search_rows, scan_series
};

// Accept the previous two groups per row as well as the current four
// for two-row scans. Three rows can use two groups each.
// The first dispatch still supplies the logical row count.
static int row_grid(const uint32_t *header, uint32_t rows, int sum) {
  if (header[2] != rows) return 0;
  if (header[1] == 64) return 1;
  if (sum) return 0;
  // A single row can split in two when only its eighth chunk is partial.
  if (header[1] == 128 && rows == 1)
    return header[8] > 14336 && header[8] < 16384;
  return (header[1] == 256 && rows <= 2) ||
         (header[1] == 128 && (rows == 2 || rows == 3));
}

// Each input starts in 0..7. Even after all 38 increments the sum
// fits in 24 bits, so every addition is exact in any reduction order.
static uint32_t float_word(uint32_t value) {
  float x = (float)value;
  uint32_t bits;
  memcpy(&bits, &x, sizeof(bits));
  return bits;
}

static int compare_rows(char **paths, enum operation op) {
  int search = op == search_rows;
  int series = op == scan_series;
  int sum = op != scan_rows && !series, tuned = search || op == tuned_rows;
  unsigned skip = search ? 0 : 6, pairs = search ? 10 : 32;
  if (series) {
    skip = 0;
    pairs = 2048;
  }
  static uint32_t code[2][tune_words], source[max_count];
  uint32_t header[2][16];
  size_t length[2];
  for (unsigned k = 0; k < 2; ++k) {
    FILE *f = fopen(paths[k], "rb");
    if (!f) return 2;
    size_t fields = fread(header[k], 4, 16, f);
    length[k] = fread(code[k], 1, sizeof(code[k]), f);
    int bad = fields != 16 || !length[k] || length[k] % 4 ||
              fgetc(f) != EOF || ferror(f);
    fclose(f);
    if (bad) return 2;
  }
  uint32_t *h = header[0], rows = h[2], words = h[8];
  uint32_t results = sum ? rows : words;
  if (!rows || rows > 65535 || !words || words > max_count || words % rows)
    return 2;
  uint32_t width = words / rows;
  int whole_batches = width % 32 == 0 && words <= 524288 &&
                      (rows >= 512 || (rows >= 128 && width <= 704));
  int packed_sum = width >= 129 && rows >= 96 && (width <= 512 || whole_batches);
  int even_runs = width <= 128 && width % 8 == 0 && rows <= 1024;
  int packed_scan = width >= 25 && rows >= 64 &&
                    (width <= 64 || even_runs || (width <= 96 && rows >= 512));
  int compact = !tuned && header[1][2] == 1 &&
                (header[1][1] == rows ||
                 (header[1][1] == 4 * rows && (sum ? packed_sum : packed_scan)));
  if (memcmp(h, tuned ? "LGA1" : "LGP2", 4) || memcmp(h, header[1], 4) ||
      memcmp(h + 3, header[1] + 3, 13 * 4) ||
      !row_grid(h, rows, sum) ||
      (tuned && rows > 16384) || (!compact && !row_grid(header[1], rows, sum)) ||
      h[3] != 1 || h[4] != 2 || h[5] != 1 ||
      h[9] != results || h[12] != 1 || h[13] != 2) return 2;

  if (op == float_rows && !row_grid(header[1], rows, 1)) return 2;
  if (op == indexed_fold && rows != 1) return 2;
  // A search may switch devices and discard the other recording.
  // Give each bundle its own session and keep both winners warm for --tuned.
  struct gpu_session gpu[2] = {0};
  int result = 1;
  struct binding b[] = {{input, words}, {output, results}};
  for (uint32_t i = 0; i < words; ++i)
    source[i] = input[i] = ((i + 5) * UINT32_C(2654435769) ^ (i >> 6)) - 3;
  if (op == float_rows) {
    if (sizeof(float) != 4 || FLT_RADIX != 2 || FLT_MANT_DIG != 24) return 2;
    for (uint32_t i = 0; i < words; ++i) {
      input[i] = source[i] = float_word(source[i] >> 29);
    }
  }
  for (unsigned round = 0; round < skip + pairs; ++round) {
    for (uint32_t j = 0; j < rows; ++j) {
      uint32_t start = j * width, at = start + (round * 101 + 17) % width;
      if (op == float_rows) {
        float value;
        memcpy(&value, source + at, sizeof(value));
        input[at] = source[at] = float_word((uint32_t)value + 1);
        uint32_t sum_words = 0;
        for (uint32_t i = start; i < start + width; ++i) {
          memcpy(&value, source + i, sizeof(value));
          sum_words += (uint32_t)value;
        }
        reference[j] = float_word(sum_words);
        continue;
      }
      input[at] = source[at] += j + 1;
      uint32_t total = 0;
      for (uint32_t i = start; i < start + width; ++i) {
        total += source[i];
        if (op == indexed_fold) total += i;
        if (!sum) reference[i] = total;
      }
      if (sum) reference[j] = total;
    }
    uint64_t times[2];
    for (unsigned j = 0; j < 2; ++j) {
      unsigned k = j ^ (round & 1);
      for (uint32_t i = 0; i < results; ++i) output[i] = ~reference[i];
      struct variant plans[3];
      if (tuned) {
        memcpy(shader, code[k], length[k]);
        if (!variants(plans, length[k] / 4)) goto done;
      }
      if (search || (series && !round)) {
        // Each search starts with empty recordings. A scan series times
        // the first recording and its reuse in two independent sessions.
        close_device(&gpu[k]);
        gpu[k] = (struct gpu_session){0};
        if (open_instance(&gpu[k]) || select_device(&gpu[k], gpu[k].primary))
          goto done;
      }
      struct gpu_session *session = series ? &gpu[k] : gpu;
      uint64_t start = nanos();
      int status = tuned ? tune(&gpu[k], plans, length[k], b)
                         : launch(session, code[k], length[k], header[k][1], 1,
                                  header[k][2], 1, 2, b);
      uint64_t end = nanos();
      if (status || !start || end <= start || memcmp(input, source, 4 * words) ||
          memcmp(output, reference, 4 * results)) goto done;
      if (tuned && (!input_matches(&gpu[k].last, source) ||
                    (gpu[k].cpu && gpu[k].last.chunk))) goto done;
      times[k] = end - start;
    }
    if (round >= skip)
      printf("%u,%u,%u,%" PRIu64 ",%" PRIu64 "\n",
             width, rows, round - skip, times[0], times[1]);
  }
  result = 0;
done:
  close_device(&gpu[0]);
  close_device(&gpu[1]);
  return result;
}

// Time the typed dispatch including the file and seed, and compare the
// reply to an independent scalar loop over 1 through n modulo 2^32.
static int compare_sixth(char **paths) {
  struct call request;
  FILE *file = fopen(paths[0], "rb");
  if (!file) return 2;
  int ok = typed_header(file, &request);
  fclose(file);
  if (!ok) return 2;
  uint32_t sum = 0;
  for (uint32_t i = 1; i <= request.iterations; ++i)
    sum += i * i * i * i * i * i;

  FILE *reply = tmpfile();
  if (!reply) return 2;
  struct gpu_session gpu = {0};
  int status = 1;
  for (unsigned round = 0; round < 38; ++round) {
    request.seed = UINT32_MAX - UINT32_C(2654435769) * round;
    uint64_t times[2];
    for (unsigned i = 0; i < 2; ++i) {
      unsigned k = i ^ (round & 1);
      uint32_t result;
      rewind(reply);
      uint64_t start = nanos();
      int failed = dispatch(&gpu, paths[k], NULL, reply, &request);
      uint64_t end = nanos();
      if (failed || !start || end < start || ftell(reply) != 4) goto done;
      rewind(reply);
      if (fread(&result, 4, 1, reply) != 1 || result != request.seed + sum)
        goto done;
      times[k] = end - start;
    }
    if (round >= 6)
      printf("%u,1,%u,%" PRIu64 ",%" PRIu64 "\n",
             request.iterations, round - 6, times[0], times[1]);
  }
  status = 0;
done:
  fclose(reply);
  close_device(&gpu);
  return status;
}

int main(int argc, char **argv) {
  if (argc == 4 && !strcmp(argv[1], "--sixth"))
    return compare_sixth(argv + 2);
  if (argc == 4 && !strcmp(argv[1], "--indexed"))
    return compare_rows(argv + 2, indexed_fold);
  if (argc == 4 && !strcmp(argv[1], "--scan-series"))
    return compare_rows(argv + 2, scan_series);
  if (argc == 4 && !strcmp(argv[1], "--search"))
    return compare_rows(argv + 2, search_rows);
  if (argc == 4 && !strcmp(argv[1], "--tuned"))
    return compare_rows(argv + 2, tuned_rows);
  if (argc == 4 && !strcmp(argv[1], "--f32"))
    return compare_rows(argv + 2, float_rows);
  if (argc == 4 && !strcmp(argv[1], "--sum"))
    return compare_rows(argv + 2, sum_rows);
  int chunks = argc == 3 && !strcmp(argv[1], "--chunks");
  if (argc == 3 && !chunks) return compare_rows(argv + 1, scan_rows);
  if (argc != 2 && !chunks) return 2;
  FILE *f = fopen(argv[1 + chunks], "rb");
  if (!f) return 2;
  uint32_t h[16];
  if (fread(h, 4, 16, f) != 16 || memcmp(h, "LGA1", 4) || h[1] != 64 ||
      !h[2] || h[2] > 16384 || h[3] != 1 || h[4] != 2 ||
      h[8] > max_count || h[8] % h[2] || h[9] != h[2]) return 2;
  size_t length = fread(shader, 1, sizeof(shader), f);
  if (length > 4 * tune_words || length % 4 || fgetc(f) != EOF || ferror(f))
    return 2;
  fclose(f);
  uint32_t width = h[8] / h[2];
  struct variant plans[3];
  if (!variants(plans, length / 4) || !can_split(&plans[0], width)) return 2;
  if (can_split(&plans[0], width + chunk_words)) return 1;
  struct gpu_session gpu[2] = {0};
  int status = compare(gpu, plans, width, h[2], length, chunks);
  if (!status && h[2] == 3) status = choices(&gpu[0], plans, width, length);
  close_device(&gpu[0]);
  close_device(&gpu[1]);
  return status || gpu[0].choices[0] || gpu[0].choices[1];
}
