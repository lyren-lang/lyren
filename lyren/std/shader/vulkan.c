// Optional Vulkan host for a trusted D record from compile_spirv.
// Read decimal words in binding order. Floats travel as their raw bits.
#if defined(__unix__) || defined(__APPLE__)
#define _POSIX_C_SOURCE 200809L
#define LYREN_GPU_SESSION
#include <errno.h>
#include <signal.h>
#include <sys/wait.h>
#include <unistd.h>
#endif
#include "vulkan.h"
#include <ctype.h>
#include <time.h>

enum { max_count = 1048576, max_shader_words = 1048576 };
static uint32_t shader[max_shader_words];

// LGA1 contains two validated single-function shaders. Walk complete
// instructions so a literal operand can never impersonate OpFunctionEnd.
enum { tune_words = 8192, warmups = 3, samples = 5, chunk_words = 2048 };
struct variant {
  const uint32_t *code;
  size_t length;
  const char *name;
  uint32_t chunk;
};

static size_t module_words(const uint32_t *code, size_t words) {
  if (words < 5 || code[0] != 0x07230203 || code[1] != 0x10300) return 0;
  for (size_t at = 5; at < words;) {
    size_t n = code[at] >> 16;
    if (!n || n > words - at) return 0;
    if (code[at] == 0x10038) return at + 1;
    at += n;
  }
  return 0;
}

static int variants(struct variant *plans, size_t words) {
  if (words > tune_words) return 0;
  size_t split = module_words(shader, words);
  if (!split || split == words || needs_subgroup(shader, split) ||
      module_words(shader + split, words - split) != words - split ||
      !needs_subgroup(shader + split, words - split)) return 0;
  plans[0] = (struct variant){shader, 4 * split, "tree", 0};
  plans[1] = (struct variant){shader + split, 4 * (words - split), "subgroup", 0};
  plans[2] = (struct variant){shader, 4 * split, "split", chunk_words};
  return 1;
}

// Only new tree modules advertise SpecId 0 for the row width. The two
// original candidates still work with old bundles and unsplit rows.
// module_words already walked and checked every instruction length.
static int can_split(const struct variant *tree, uint32_t width) {
  if (width < 12288) return 0;
  const uint32_t *code = tree->code;
  uint32_t id = 0;
  for (size_t i = 5; i < tree->length / 4; i += code[i] >> 16) {
    if (code[i] == 0x40047 && code[i + 2] == 1 && !code[i + 3])
      id = code[i + 1]; // OpDecorate SpecId 0
    if (code[i] == 0x40032 && id && code[i + 2] == id)
      return code[i + 3] == width; // OpSpecConstant
  }
  return 0;
}

static uint64_t nanos(void) {
  struct timespec t;
#ifdef CLOCK_MONOTONIC
  if (clock_gettime(CLOCK_MONOTONIC, &t)) return 0;
#else
  if (timespec_get(&t, TIME_UTC) != TIME_UTC) return 0;
#endif
  return t.tv_sec * UINT64_C(1000000000) + t.tv_nsec;
}

static int run_rows(struct gpu_session *s, const struct variant *plan,
                    struct binding *b) {
  if (submit_bindings(s, plan->code, plan->length, 64, 1, b[1].words, 1, 2, b,
                      plan->chunk))
    return 1;
  // LGA1 has exactly one output. Keep the host input intact for validation
  // and for the next upload, even if a rejected shader modified its copy.
  memcpy(b[1].data, s->last.mapped[1], 4 * (size_t)b[1].words);
  return 0;
}

static int input_matches(const struct recording *p, const uint32_t *source) {
  if (!p->chunk || p->words[2] * p->chunk == p->words[0])
    return !memcmp(p->mapped[0], source, 4 * (size_t)p->words[0]);
  uint32_t width = p->words[0] / p->height;
  uint32_t stride = p->words[2] * p->chunk / p->height;
  for (uint32_t j = 0; j < p->height; ++j) {
    const uint32_t *row = p->mapped[0] + j * stride;
    if (memcmp(row, source + j * width, 4 * (size_t)width)) return 0;
    for (uint32_t k = width; k < stride; ++k)
      if (row[k]) return 0;
  }
  return 1;
}

// Let each recording warm up. Time transfers, submission and completion.
// Reject candidates with any missing write, wrong result or changed input.
static uint64_t measure(struct gpu_session *s, const struct variant *plan,
                        struct binding *b, const uint32_t *expected) {
  uint64_t times[samples];
  for (int i = -warmups; i < samples; ++i) {
    for (uint32_t j = 0; j < b[1].words; ++j) b[1].data[j] = ~expected[j];
    uint64_t start = nanos();
    if (run_rows(s, plan, b)) return 0;
    uint64_t end = nanos();
    if (!start || end <= start ||
        !input_matches(&s->last, b[0].data) ||
        memcmp(expected, b[1].data, 4 * b[1].words)) return 0;
    if (i < 0) continue;
    uint64_t elapsed = end - start;
    int k = i;
    while (k && times[k - 1] > elapsed) {
      times[k] = times[k - 1];
      --k;
    }
    times[k] = elapsed;
  }
  return times[samples / 2];
}

// A tuned bundle is at most tune_words words. Keep the two most recent
// winners, independently of which device and commands are currently live.
struct tuned_choice {
  VkPhysicalDevice gpu;
  uint32_t rows, words, plan;
  size_t length;
  uint32_t code[];
};

static int tune(struct gpu_session *s, const struct variant *plans, size_t length,
                struct binding *b) {
  uint32_t rows = b[1].words, words = b[0].words, width = words / rows;
  for (unsigned i = 0; i < 2; ++i) {
    struct tuned_choice *choice = s->choices[i];
    if (!choice || choice->length != length || choice->rows != rows ||
        choice->words != words || memcmp(choice->code, shader, length)) continue;
    if (select_device(s, choice->gpu) || run_rows(s, &plans[choice->plan], b))
      return 1;
    s->choices[i] = s->choices[0];
    s->choices[0] = choice;
    return 0;
  }

  if (open_instance(s)) return 1;
  uint32_t count = 0;
  CHECK(vkEnumeratePhysicalDevices(s->instance, &count, NULL));
  if (!count) return 1;
  VkPhysicalDevice *devices = calloc(count, sizeof(*devices));
  const uint32_t *source = b[0].data;
  uint32_t *expected = calloc(rows, sizeof(*expected));
  int status = 1;
  if (!devices || !expected ||
      vkEnumeratePhysicalDevices(s->instance, &count, devices) != VK_SUCCESS)
    goto done;
  // dispatch checked that each row has exactly width words.
  // Keep one wrapping sum local so the inner loop can vectorize.
  if (width == 1) {
    memcpy(expected, source, 4 * words);
  } else {
    for (uint32_t row = 0; row < rows; ++row) {
      const uint32_t *input = source + row * width;
      uint32_t sum = 0;
      for (uint32_t j = 0; j < width; ++j) sum += input[j];
      expected[row] = sum;
    }
  }

  uint32_t candidates = can_split(&plans[0], width) ? 3 : 2;
  uint64_t best = 0;
  uint32_t device = 0, plan = 0;
  for (uint32_t d = 0; d < count; ++d) {
    if (select_device(s, devices[d])) continue;
    for (uint32_t i = 0; i < candidates; ++i) {
      if (i == 1 && !s->subgroup) continue;
      if (plans[i].chunk && s->cpu) continue;
      uint64_t t = measure(s, &plans[i], b, expected);
      if (!t) {
        fprintf(stderr, "rejected device %u %s\n", d, plans[i].name);
        continue;
      }
      fprintf(stderr, "device %u %s median %" PRIu64 " ns\n", d, plans[i].name, t);
      if (!best || t < best) { best = t; device = d; plan = i; }
    }
  }
  if (!best || select_device(s, devices[device])) goto done;
  fprintf(stderr, "selected device %u %s\n", device, plans[plan].name);
  for (uint32_t j = 0; j < rows; ++j) b[1].data[j] = ~expected[j];
  if (run_rows(s, &plans[plan], b) ||
      !input_matches(&s->last, source) ||
      memcmp(expected, b[1].data, 4 * rows)) goto done;
  // Failure to remember a result must not invalidate a checked reply.
  struct tuned_choice *choice = malloc(sizeof(*choice) + length);
  if (choice) {
    choice->gpu = devices[device];
    choice->plan = plan;
    choice->length = length;
    choice->words = words;
    choice->rows = rows;
    memcpy(choice->code, shader, length);
    free(s->choices[1]);
    s->choices[1] = s->choices[0];
    s->choices[0] = choice;
  }
  status = 0;
done:
  free(expected);
  free(devices);
  return status;
}

// Only the one-shot reader consumes stdin, before opening the device.
static int input_byte(void) {
#ifdef LYREN_GPU_SESSION
  return getchar_unlocked();
#else
  return getchar();
#endif
}

static int word(uint32_t *out) {
  int c;
  do c = input_byte(); while (isspace(c));
  int negative = c == '-';
  if (negative) c = input_byte();
  if (!isdigit(c)) return 0;
  uint64_t n = 0;
  do {
    n = n * 10 + (c - '0');
    if (n > (negative ? UINT32_C(2147483648) : UINT32_MAX)) return 0;
    c = input_byte();
  } while (isdigit(c));
  if (c != EOF && !isspace(c)) return 0;
  *out = negative ? 0u - (uint32_t)n : (uint32_t)n;
  return 1;
}

// A u32 needs at most ten decimal digits and a newline. Fill each
// batch backwards so the digits and the words both emerge in order.
static int print_words(const uint32_t *data, uint32_t count) {
  // Each pair includes its leading zero. Only the highest pair may shrink.
  static const char digits[] =
      "00010203040506070809101112131415161718192021222324"
      "25262728293031323334353637383940414243444546474849"
      "50515253545556575859606162636465666768697071727374"
      "75767778798081828384858687888990919293949596979899";
  enum { batch = 512 };
  char block[batch * 11];
  while (count) {
    uint32_t n = count < batch ? count : batch;
    char *end = block + sizeof(block);
    char *p = end;
    for (uint32_t i = n; i; --i) {
      uint32_t x = data[i - 1];
      *--p = '\n';
      while (x >= 100) {
        p -= 2;
        memcpy(p, digits + 2 * (x % 100), 2);
        x /= 100;
      }
      if (x < 10) {
        *--p = (char)('0' + x);
      } else {
        p -= 2;
        memcpy(p, digits + 2 * x, 2);
      }
    }
    size_t bytes = (size_t)(end - p);
    if (fwrite(p, 1, bytes, stdout) != bytes) return 1;
    data += n;
    count -= n;
  }
  return 0;
}

// A typed dispatch specializes a seeded reduction to one iteration count.
// Entry numbers refer to the same source unit as the executable.
struct call {
  uint32_t entry, iterations, seed;
};

static int typed_header(FILE *file, struct call *call) {
  uint32_t words[3];
  if (fread(words, 4, 3, file) != 3 || memcmp(words, "LGT1", 4) ||
      !words[1] || words[1] > 4096 || !words[2] || words[2] > max_count)
    return 0;
  call->entry = words[1];
  call->iterations = words[2];
  return 1;
}

// In a session, a Lyren program supplies the data, never the file path,
// shader, launch geometry or buffer capacities.
static int dispatch(struct gpu_session *gpu, const char *path, FILE *request,
                    FILE *reply, const struct call *typed) {
  FILE *f = fopen(path, "rb");
  if (!f) return 2;
  if (typed) {
    struct call record;
    if (!typed_header(f, &record) || record.entry != typed->entry ||
        record.iterations != typed->iterations) {
      fclose(f);
      return 2;
    }
  }
  uint32_t header[16];
  if (fread(header, sizeof(*header), 8, f) != 8) return 2;
  uint32_t n = header[1], tile = 1, height = 1, depth = 1, count;
  uint32_t *words = header + 8, *access = header + 12;
  if (n > max_count) return 2;
  int tuned = !memcmp(header, "LGA1", 4);
  if (tuned || !memcmp(header, "LGP2", 4)) {
    if (fread(words, sizeof(*words), 8, f) != 8) return 2;
    height = header[2];
    depth = header[3];
    count = header[4];
    if (!height || !depth || height > 65535 || depth > 65535 ||
        n > max_count / height / depth || !count || count > 4 ||
        !header[5] || header[5] > 4 || header[6] || header[7]) return 2;
    for (uint32_t i = 0; i < 4; ++i) {
      if (i >= count) {
        if (words[i] || access[i]) return 2;
      } else if (!words[i] || words[i] > max_count ||
                 !access[i] || access[i] > 3) return 2;
    }
  } else if (!memcmp(header, "LGP1", 4)) {
    tile = header[2];
    uint32_t inputs = header[3], output = header[4];
    if ((tile != 1 && tile != 2 && tile != 4) ||
        !inputs || inputs > 3 || output > inputs) return 2;
    if (output < inputs && header[5 + output] != 0) return 2;
    count = inputs + (output == inputs);
    for (uint32_t i = 0; i < count; ++i) {
      uint32_t mode = i < inputs ? header[5 + i] : 0;
      if (mode > 2) return 2;
      words[i] = !n || mode == 1 ? 1 : n;
      access[i] = (i < inputs ? 1u : 0u) | (i == output ? 2u : 0u);
    }
  } else return 2;

  size_t length = fread(shader, 1, sizeof(shader), f);
  if (length < 20 || length % 4 || shader[0] != 0x07230203 ||
      fgetc(f) != EOF || ferror(f)) return 2;
  fclose(f);

  struct variant plans[3];
  if (tuned && (gpu->timeout_ms || typed || n != 64 || depth != 1 || count != 2 ||
                header[5] != 1 || words[0] % height || words[1] != height ||
                access[0] != 1 || access[1] != 2 || !variants(plans, length / 4)))
    return 2;

  if (typed) {
    if (memcmp(header, "LGP2", 4) || count != 2 || n != 64 ||
        height != 1 || depth != 1 || header[5] != 1 ||
        words[0] != 1 || words[1] != 1 || access[0] != 1 || access[1] != 2)
      return 2;
  } else if (request) {
    uint32_t sizes[2], in = 0, out = 0;
    for (uint32_t i = 0; i < count && n; ++i) {
      if (access[i] & 1) in += 4 * words[i];
      if (access[i] & 2) out += 4 * words[i];
    }
    if (fread(sizes, 4, 2, request) != 2 || sizes[0] != in || sizes[1] != out) {
      fprintf(stderr, "GPU dispatch expects %" PRIu32 " input and %" PRIu32
              " output bytes\n", in, out);
      return 2;
    }
  }

  struct binding buffers[4] = {0};
  int status = 2;
  for (uint32_t i = 0; i < count; ++i) {
    buffers[i].words = words[i];
    if (!n || (!tuned && access[i] == 2)) continue;
    uint32_t *data = calloc(words[i], sizeof(*data));
    if (!data) { status = 1; goto done; }
    buffers[i].data = data;
    if (access[i] & 1) {
      if (typed) {
        data[0] = typed->seed;
      } else if (request) {
        if (fread(data, 4, words[i], request) != words[i]) goto done;
      } else {
        for (uint32_t j = 0; j < words[i]; ++j)
          if (!word(&data[j])) goto done;
      }
    }
  }
  if (!request && !typed) {
    int c;
    do c = input_byte(); while (isspace(c));
    if (c != EOF || ferror(stdin)) goto done;
  }
  status = 1;
  if (tuned) {
    if (tune(gpu, plans, length, buffers)) goto done;
  } else if (n) {
    // A prior tuned call must not redirect a regular dispatch.
    if (open_instance(gpu) || select_device(gpu, gpu->primary)) goto done;
    int result = submit_bindings(gpu, shader, length, n, tile, height, depth,
                                 count, buffers, 0);
    if (result) { status = result; goto done; }
  }
  if (reply && !typed && fputc(0, reply) == EOF) goto done;
  for (uint32_t i = 0; i < count && n; ++i) {
    if (!(access[i] & 2)) continue;
    // The queue is idle. Consume ordinary results before the next dispatch
    // can replace this mapping. Tuning owns a separate checked host result.
    const uint32_t *data = tuned ? buffers[i].data : gpu->last.mapped[i];
    if (reply) {
      if (fwrite(data, 4, words[i], reply) != words[i]) goto done;
    } else if (print_words(data, words[i])) goto done;
  }
  FILE *out = reply ? reply : stdout;
  status = fflush(out) || ferror(out);
done:
  for (uint32_t i = 0; i < count; ++i) free(buffers[i].data);
  return status;
}

#ifdef LYREN_GPU_SESSION
// Each call is synchronous. Slot 255 ends the protocol and passes the
// rest of the program's output through. Close both pipes before waiting,
// including on a shape mismatch while the program is still sending data.
static int serve(struct gpu_session *gpu, int count, char **paths,
                 FILE *request, FILE *reply) {
  for (;;) {
    int slot = fgetc(request);
    if (slot == 255) break;
    if (slot < 0 || slot >= count) return 2;
    int status = dispatch(gpu, paths[slot], request, reply, NULL);
    if (status) return status;
  }
  return 0;
}

static int field(FILE *stream, int end, uint32_t *value) {
  uint64_t n = 0;
  int c = fgetc(stream);
  if (!isdigit(c)) return 0;
  do {
    n = n * 10 + (c - '0');
    if (n > UINT32_MAX) return 0;
    c = fgetc(stream);
  } while (isdigit(c));
  *value = (uint32_t)n;
  return c == end;
}

// Reserve ASCII RS for env.std.gpu. Other bytes, including the printed
// result of main, pass through. No shader runs until a complete request.
static int serve_typed(struct gpu_session *gpu, int count, char **paths,
                       FILE *request, FILE *reply) {
  struct call records[255];
  for (int i = 0; i < count; ++i) {
    FILE *f = fopen(paths[i], "rb");
    if (!f) return 2;
    int ok = typed_header(f, &records[i]);
    fclose(f);
    if (!ok) return 2;
    for (int j = 0; j < i; ++j)
      if (records[j].entry == records[i].entry &&
          records[j].iterations == records[i].iterations) return 2;
  }
  int c;
  while ((c = fgetc(request)) != EOF) {
    if (c != 30) {
      if (putchar(c) == EOF) return 1;
      continue;
    }
    struct call call;
    char tag[4];
    if (fread(tag, 1, 4, request) != 4 || memcmp(tag, "GPU ", 4) ||
        !field(request, ' ', &call.entry) ||
        !field(request, ' ', &call.iterations) ||
        !field(request, '\n', &call.seed)) return 2;
    int i = 0;
    while (i < count && (records[i].entry != call.entry ||
           records[i].iterations != call.iterations)) ++i;
    if (i == count) return 2;
    int status = dispatch(gpu, paths[i], NULL, reply, &call);
    if (status) return status;
  }
  return ferror(request) || fflush(stdout);
}

static int session(struct gpu_session *gpu, char **args, int count, int typed) {
  if (count < 1 || count > 255) return 2;
  int input[2], output[2];
  if (pipe(input) || pipe(output)) return 1;
  pid_t pid = fork();
  if (pid < 0) return 1;
  if (!pid) {
    close(input[1]);
    close(output[0]);
    if (dup2(input[0], STDIN_FILENO) < 0 || dup2(output[1], STDOUT_FILENO) < 0)
      _exit(1);
    if (input[0] != STDIN_FILENO) close(input[0]);
    if (output[1] != STDOUT_FILENO) close(output[1]);
    char *program[] = {args[0], typed ? "lyren-gpu-v1" : NULL, NULL};
    execv(program[0], program);
    _exit(1);
  }
  close(input[0]);
  close(output[1]);
  signal(SIGPIPE, SIG_IGN);
  FILE *request = fdopen(output[0], "rb");
  FILE *reply = fdopen(input[1], "wb");
  int status = 1;
  if (request && reply)
    status = typed ? serve_typed(gpu, count, args + 1, request, reply)
                   : serve(gpu, count, args + 1, request, reply);
  if (reply) fclose(reply);
  else close(input[1]);
  if (!status && !typed) {
    int c;
    while ((c = fgetc(request)) != EOF)
      if (putchar(c) == EOF) { status = 1; break; }
    if (ferror(request) || fflush(stdout)) status = 1;
  }
  if (request) fclose(request);
  else close(output[0]);
  int result;
  while (waitpid(pid, &result, 0) < 0)
    if (errno != EINTR) return 1;
  if (status) return status;
  return WIFEXITED(result) ? WEXITSTATUS(result) : 1;
}
#endif

// Zero polls once. Exclude signs, whitespace, empty strings and overflow.
static int milliseconds(const char *arg, uint32_t *value) {
  if (!*arg) return 0;
  uint64_t n = 0;
  for (; *arg; ++arg) {
    if (*arg < '0' || *arg > '9') return 0;
    n = n * 10 + (*arg - '0');
    if (n > UINT32_MAX) return 0;
  }
  *value = (uint32_t)n;
  return 1;
}

int main(int argc, char **argv) {
  struct gpu_session gpu = {0};
  int status = 2;
  if (argc == 2) status = dispatch(&gpu, argv[1], NULL, NULL, NULL);
  uint32_t timeout;
  if (argc == 4 && !strcmp(argv[1], "--timeout-ms")) {
    if (!milliseconds(argv[2], &timeout)) return 2;
    gpu.timeout_ms = &timeout;
    status = dispatch(&gpu, argv[3], NULL, NULL, NULL);
    if (gpu.pending) _Exit(status);
  }
#ifdef LYREN_GPU_SESSION
  if (argc >= 4 && !strcmp(argv[1], "--run"))
    status = session(&gpu, argv + 2, argc - 3, 0);
  if (argc >= 4 && !strcmp(argv[1], "--typed"))
    status = session(&gpu, argv + 2, argc - 3, 1);
#endif
  close_device(&gpu);
  return status;
}
