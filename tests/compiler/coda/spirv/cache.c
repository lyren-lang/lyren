// Replay trusted scan and sum shaders or two wide maps with real Vulkan calls.
// Count module creation, including injected setup failures before submit.
#include <assert.h>
#include <stdint.h>
#include <vulkan/vulkan.h>

static unsigned attempts, submissions, failures;
static VkResult failure;

static VkResult create(VkDevice device, const VkShaderModuleCreateInfo *info,
                       const void *allocator, VkShaderModule *out) {
  ++attempts;
  if (failures) {
    --failures;
    return failure;
  }
  return vkCreateShaderModule(device, info, allocator, out);
}

static VkResult send_work(VkQueue queue, uint32_t count, const VkSubmitInfo *info,
                          VkFence fence) {
  ++submissions;
  return vkQueueSubmit(queue, count, info, fence);
}

// Fail after the new descriptors have already acquired their buffers.
static unsigned late;

static VkResult finish(VkCommandBuffer cmd) {
  if (!late) return vkEndCommandBuffer(cmd);
  --late;
  return failure;
}

#define vkEndCommandBuffer finish
#define vkCreateShaderModule create
#define vkQueueSubmit send_work
#include "../../../../lyren/std/shader/vulkan.h"

static uint32_t shader[2][8192];
static size_t length[2];

static int run(struct gpu_session *s, unsigned sum, unsigned words, uint32_t n) {
  uint32_t input[] = {n, n + 1, UINT32_MAX, n * n};
  uint32_t output[] = {~n, ~n, ~n, ~n};
  struct binding b[] = {{input, 4}, {output, words}};
  if (launch(s, shader[sum], length[sum], 64, 1, 1, 1, 2, b)) return 1;
  uint32_t total = n * (n + 2);
  assert(input[0] == n && input[1] == n + 1 && input[2] == UINT32_MAX &&
         input[3] == n * n);
  if (sum) {
    assert(output[0] == total);
    for (unsigned i = 1; i < words; ++i) assert(output[i] == ~n);
  } else {
    assert(output[0] == n && output[1] == 2 * n + 1 &&
           output[2] == 2 * n && output[3] == total);
  }
  return 0;
}

static void limits(void) {
  struct recording a = {.length = 2097152, .count = 2, .words = {1048576, 1048576}};
  struct recording b = a;
  assert(fits(&a, &b));
  b.length += 4;
  assert(!fits(&a, &b));
  b.length -= 4;
  ++b.words[0];
  assert(!fits(&a, &b));
  b = (struct recording){.count = 2, .chunk = 512, .words = {513, 1, 2}};
  assert(payload(&b) == 4 * (1024 + 1 + 2));
  assert(!same_storage(&b, &b));
  a.count = 4;
  a.words[2] = a.words[3] = 1048576;
  b = a;
  assert(fits(&a, &b));
  --b.words[3];
  assert(!fits(&a, &b));
  a = b;
  --b.words[0];
  ++b.words[3];
  assert(payload(&a) == payload(&b) && !fits(&a, &b));
}

// DP vector at the request limit. Each recording uses 12 MiB. Both
// must fit together without raising the 16 MiB storage budget.
static int vectors(struct gpu_session *s) {
  enum { n = 1048576 };
  static uint32_t a[n], b[n];
  struct binding args[] = {{a, n}, {b, n}, {NULL, n}};
  for (unsigned i = 0; i < n; ++i) {
    a[i] = (i + 1) * UINT32_C(2654435769);
    b[i] = ~i;
  }
  for (unsigned r = 0; r < 8; ++r) {
    a[n - 1 - r] += r + 1;
    b[r] ^= a[n - 1 - r];
    unsigned k = r % 2;
    if (submit_bindings(s, shader[k], length[k], n / 4, 1, 1, 1, 3, args, 0))
      return 1;
    assert(!memcmp(s->last.mapped[0], a, sizeof(a)));
    assert(!memcmp(s->last.mapped[1], b, sizeof(b)));
    for (unsigned i = 0; i < n; ++i)
      assert(s->last.mapped[2][i] == (k ? a[i] + b[i] : a[i] * b[i]));
  }
  assert(attempts == 2 && submissions == 8 && s->shared);
  for (unsigned i = 0; i < 3; ++i)
    assert(s->last.buffers[i] == s->previous.buffers[i]);
  return 0;
}

int main(int argc, char **argv) {
  int wide = argc == 4 && !strcmp(argv[1], "--vectors");
  if (argc != 3 && !wide) return 2;
  for (unsigned i = 0; i < 2; ++i) {
    FILE *f = fopen(argv[i + 1 + wide], "rb");
    if (!f) return 2;
    length[i] = fread(shader[i], 1, sizeof(shader[i]), f);
    if (!length[i] || length[i] % 4 || fgetc(f) != EOF || ferror(f)) return 2;
    fclose(f);
  }
  limits();
  struct gpu_session s = {0};
  if (wide) {
    int result = vectors(&s);
    close_device(&s);
    assert(!s.shared && !s.last.shader && !s.previous.shader);
    return result;
  }
  // A and B share their layout, but differ in shader bytes.
  for (unsigned i = 0; i < 32; ++i) {
    assert(!run(&s, 0, 4, i));
    assert(!run(&s, 1, 4, ~i));
  }
  assert(attempts == 2 && submissions == 64 && s.shared);
  // C changes just the size of B's output. A is least recently used.
  assert(!run(&s, 1, 1, 33) && attempts == 3 && !s.shared);
  assert(!run(&s, 1, 4, 34) && attempts == 3);
  assert(!run(&s, 0, 4, 35) && attempts == 4);
  failure = VK_ERROR_OUT_OF_DEVICE_MEMORY;
  failures = 1;
  assert(!run(&s, 1, 1, 36) && attempts == 6 && submissions == 68);
  assert(!s.previous.shader);
  failure = VK_ERROR_OUT_OF_HOST_MEMORY;
  failures = 2;
  assert(run(&s, 0, 4, 37) && attempts == 8 && submissions == 68);
  assert(!s.last.shader && !s.previous.shader);
  assert(!run(&s, 1, 4, 38) && attempts == 9);
  // Reuse the sum recording with no host allocation for its output.
  // Only the first word is written. The remaining words held sentinels.
  uint32_t input[] = {8, 9, UINT32_MAX, 64};
  struct binding b[] = {{input, 4}, {NULL, 4}};
  assert(!submit_bindings(&s, shader[1], length[1], 64, 1, 1, 1, 2, b, 0));
  assert(attempts == 9 && submissions == 70);
  assert(s.last.mapped[1][0] == 80);
  for (unsigned i = 1; i < 4; ++i) assert(!s.last.mapped[1][i]);
  failure = VK_ERROR_DEVICE_LOST;
  failures = 1;
  assert(run(&s, 0, 4, 39) && attempts == 10 && submissions == 70);
  // A late failure must leave the other recording usable. An allocation
  // failure at the same point must release both before one fresh attempt.
  assert(!run(&s, 1, 4, 40) && attempts == 10);
  late = 1;
  assert(run(&s, 0, 4, 41) && attempts == 11 && submissions == 71);
  assert(!s.shared && !s.last.shader && s.previous.shader);
  assert(!run(&s, 1, 4, 42) && attempts == 11);
  failure = VK_ERROR_OUT_OF_DEVICE_MEMORY;
  late = 1;
  assert(!run(&s, 0, 4, 43) && attempts == 13 && submissions == 73);
  assert(!s.shared && !s.previous.shader);
  assert(!run(&s, 1, 4, 44) && s.shared);
  close_device(&s);
  assert(!s.shared && !s.last.shader && !s.previous.shader);
  return 0;
}
