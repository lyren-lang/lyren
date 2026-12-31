// Replay trusted scan and sum shaders or wide maps with real Vulkan calls.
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

// Count requested buffer bytes separately from driver memory alignment.
static unsigned live_buffers;
static uint64_t requested;

static VkResult allocate(VkDevice device, const VkBufferCreateInfo *info,
                         const void *allocator, VkBuffer *buffer) {
  VkResult result = vkCreateBuffer(device, info, allocator, buffer);
  if (result == VK_SUCCESS) {
    ++live_buffers;
    requested += info->size;
  }
  return result;
}

static void release(VkDevice device, VkBuffer buffer, const void *allocator) {
  if (buffer) {
    assert(live_buffers);
    --live_buffers;
  }
  vkDestroyBuffer(device, buffer, allocator);
}

static unsigned allocated_sets;

static VkResult descriptors(VkDevice device, const VkDescriptorSetAllocateInfo *info,
                            VkDescriptorSet *sets) {
  allocated_sets += info->descriptorSetCount;
  return vkAllocateDescriptorSets(device, info, sets);
}

static unsigned destroyed;

static void drop(VkDevice device, VkPipeline pipeline, const void *allocator) {
  if (pipeline) ++destroyed;
  vkDestroyPipeline(device, pipeline, allocator);
}

// Remember the ranges on the latest recording, in pass and binding order.
static uint64_t ranges[4];
static unsigned writes;

static void update(VkDevice device, uint32_t n, const VkWriteDescriptorSet *sets,
                   uint32_t copies, const void *src) {
  for (uint32_t i = 0; i < n; ++i)
    ranges[writes++ % 4] = sets[i].pBufferInfo->range;
  vkUpdateDescriptorSets(device, n, sets, copies, src);
}

#define vkAllocateDescriptorSets descriptors
#define vkUpdateDescriptorSets update
#define vkDestroyPipeline drop
#define vkCreateBuffer allocate
#define vkDestroyBuffer release
#define vkEndCommandBuffer finish
#define vkCreateShaderModule create
#define vkQueueSubmit send_work
#include "../../../../lyren/std/shader/vulkan.h"

static uint32_t shader[2][8192];
static size_t length[2];

static int run(struct gpu_session *s, unsigned sum, unsigned words, uint32_t n) {
  uint32_t input[] = {n, n + 1, UINT32_MAX, n * n};
  uint32_t output[] = {~n, ~n, ~n, ~n, ~n};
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
  assert(payload(&b, 0) == 4 * (1024 + 1 + 2));
  assert(shared_prefix(&b, &b) == 3);
  struct recording direct = {.count = 2, .words = {513, 1}};
  assert(shared_prefix(&b, &direct) == 2 && !shared_prefix(&direct, &b));
  direct.words[0] = 1024;
  assert(shared_prefix(&b, &direct) == 2 && shared_prefix(&direct, &b) == 2);
  // Synthetic sizes near the payload limit. Smaller chunks double
  // the second set of partials without changing either host binding.
  struct recording x = {.count = 2, .chunk = 2048, .words = {4190208, 2, 2046}};
  assert(fits(&x, &x));
  struct recording y = x;
  y.chunk /= 2;
  y.words[2] *= 2;
  assert(shared_prefix(&x, &y) == 2 && !fits(&x, &y));
  assert(shared_prefix(&y, &x) == 3 && fits(&y, &x));
  x.capacity[2] = 4 * y.words[2];
  assert(shared_prefix(&x, &y) == 3 && fits(&x, &y));
  // Three more retained words put the pair one word over 16 MiB.
  x.capacity[2] += 3 * sizeof(uint32_t);
  assert(!fits(&x, &y));
  // A split must never lend its partials to a third host binding
  // with an identical byte length.
  direct.count = 3;
  direct.words[2] = b.words[2];
  assert(shared_prefix(&b, &direct) == 2 && shared_prefix(&direct, &b) == 2);
  // A short descriptor still retains the entire allocation. The next
  // pair would exceed 16 MiB by one word if the extra binding were kept.
  struct recording short_view = {.count = 3, .words = {1, 1048576, 1048576},
                                 .capacity = {4 * 1048576}};
  struct recording next = {.count = 4, .words = {1, 1, 1, 1048576}};
  assert(fits(&short_view, &next));
  ++next.words[3];
  assert(!fits(&short_view, &next));

  // A larger second binding needs its own storage and ends sharing.
  a = (struct recording){.count = 3, .words = {1048576, 1, 1048575}};
  b = (struct recording){.count = 3, .words = {1048576, 1048576, 1048576}};
  assert(shared_prefix(&a, &b) == 1 && fits(&a, &b));
  ++a.words[2];
  assert(!fits(&a, &b));
  assert(shared_prefix(&b, &a) == 3 && fits(&b, &a));

  a = (struct recording){.count = 4, .words = {1048576, 1048576, 1048576, 1048576}};
  b = a;
  assert(fits(&a, &b));
  --b.words[3];
  assert(fits(&a, &b) && !fits(&b, &a));
  a = b;
  --b.words[0];
  ++b.words[3];
  assert(payload(&a, 0) == payload(&b, 0) && !fits(&a, &b));

  // Growing the first binding stops sharing. The second private buffer
  // would put the pair one word over budget. The third still fits.
  struct gpu_session s = {
    .last = {.count = 2, .words = {1048575, 2}},
    .previous = {.count = 3, .words = {1048575, 1048576, 1048576}},
    .shared = 1,
  };
  next = (struct recording){.count = 3, .words = {1048576, 1048575, 1048576}};
  assert(fits(&s.last, &next));
  move_buffers(&s, &next);
  assert(!next.capacity[0] && !next.capacity[1] && next.capacity[2] == 4 * 1048576);

  // A smaller second binding cannot take ownership of a shared buffer
  // even when the first binding is too large to borrow.
  s.previous = s.last;
  s.shared = 2;
  next = (struct recording){.count = 2, .words = {1048576, 1}};
  move_buffers(&s, &next);
  assert(!next.capacity[1]);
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

// Feed the product through host memory to a 64-row reduction. Without
// sharing the first binding these recordings exceed 16 MiB by 256 bytes.
static void products(struct gpu_session *s) {
  enum { n = 1048576, rows = 64, width = n / rows };
  static uint32_t a[n], b[n], product[n];
  struct binding map[] = {{a, n}, {b, n}, {NULL, n}};
  struct binding sum[] = {{product, n}, {NULL, rows}};
  for (unsigned r = 0; r < 4; ++r) {
    uint32_t expected[rows] = {0};
    for (unsigned i = 0; i < n; ++i) {
      a[i] = (i + r + 1) * UINT32_C(2654435769);
      b[i] = ~i ^ r;
      expected[i / width] += a[i] * b[i];
    }
    assert(!submit_bindings(s, shader[0], length[0], n / 4, 1, 1, 1, 3, map, 0));
    memcpy(product, s->last.mapped[2], sizeof(product));
    for (unsigned i = 0; i < n; ++i) assert(product[i] == a[i] * b[i]);
    assert(!submit_bindings(s, shader[1], length[1], 64, 1, rows, 1, 2, sum, 0));
    assert(!memcmp(s->last.mapped[1], expected, sizeof(expected)));
  }
  assert(attempts == 2 && submissions == 8);
  assert(live_buffers == 3 && requested == 4 * 3 * n);
  assert(s->shared == 2 && s->last.mapped[0] == s->previous.mapped[0]);
  assert(s->last.mapped[1] == s->previous.mapped[1]);
}

// Use the same width-specialized tree for both passes and the direct sum.
static int reduction(struct gpu_session *s, unsigned padded, unsigned chunk) {
  static uint32_t source[1048576];
  uint32_t words = 1048576 - padded, expected = 0, out;
  for (uint32_t i = 0; i < words; ++i) {
    source[i] = i * UINT32_C(2654435769) + submissions;
    expected += source[i];
  }
  out = ~expected;
  struct binding b[] = {{source, words}, {&out, 1}};
  if (submit_bindings(s, shader[padded], length[padded], 64, 1, 1, 1, 2, b, chunk))
    return 1;
  assert(s->last.mapped[1][0] == expected);
  assert(!memcmp(source, s->last.mapped[0], 4 * words));
  if (padded && chunk) assert(!s->last.mapped[0][words]);
  return 0;
}

static void split(struct gpu_session *s) {
  assert(!reduction(s, 0, 0));
  assert(!reduction(s, 0, 2048));
  assert(live_buffers == 3 && requested == 4 * (1048576 + 1 + 512));
  assert(s->shared && s->last.mapped[0] == s->previous.mapped[0]);
  assert(s->last.mapped[1] == s->previous.mapped[1]);
  assert(s->last.mapped[2] && !s->previous.mapped[2]);
  assert(!reduction(s, 0, 512));
  assert(live_buffers == 4);
  assert(s->shared && s->last.mapped[2] != s->previous.mapped[2]);
  assert(!reduction(s, 0, 2048) && attempts == 3);
  assert(!reduction(s, 0, 0) && s->shared);
  // Fail with the partials already bound. The direct sum must survive.
  failure = VK_ERROR_DEVICE_LOST;
  late = 1;
  assert(reduction(s, 0, 512) && submissions == 5);
  assert(!s->shared && !s->last.shader && s->previous.shader);
  assert(live_buffers == 2);
  assert(!reduction(s, 0, 0) && attempts == 5);
  failure = VK_ERROR_OUT_OF_DEVICE_MEMORY;
  late = 1;
  assert(!reduction(s, 0, 2048) && attempts == 7 && submissions == 7);
  assert(!s->shared && !s->previous.shader);
  assert(live_buffers == 3);
  assert(!reduction(s, 1, 0) && s->shared == 2);
  assert(!reduction(s, 1, 2048) && s->shared == 2);
  assert(!reduction(s, 1, 0) && attempts == 9);
  assert(live_buffers == 3 && submissions == 10);

  // Start short. The extra word of padding cannot fit in the direct input.
  release_device(s);
  assert(!reduction(s, 1, 0));
  assert(!reduction(s, 1, 2048) && !s->shared);
  assert(live_buffers == 5);

  // Both split inputs fill the same span. Alternate a nonzero final
  // word with a padding zero. Both passes overwrite their results.
  release_device(s);
  assert(!live_buffers);
  uint64_t before = requested;
  for (unsigned i = 0; i < 8; ++i)
    assert(!reduction(s, i % 2, 2048));
  assert(attempts == 13 && submissions == 20);
  assert(live_buffers == 3 && requested - before == 4 * (1048576 + 1 + 512));
  assert(s->shared && s->last.mapped[0] == s->previous.mapped[0]);
  assert(s->last.mapped[1] == s->previous.mapped[1]);
  assert(s->shared == 3 && s->last.mapped[2] == s->previous.mapped[2]);

  // Fail after borrowing all three buffers for a smaller set of partials.
  failure = VK_ERROR_DEVICE_LOST;
  late = 1;
  assert(reduction(s, 0, 4096) && submissions == 20);
  assert(!s->shared && live_buffers == 3 && s->previous.shader);
  assert(!reduction(s, 1, 2048) && submissions == 21);
  assert(!reduction(s, 0, 4096) && submissions == 22);
  assert(s->shared == 3 && s->last.words[2] == 256 && live_buffers == 3);
  assert(!reduction(s, 1, 2048) && submissions == 23);
}

// The same tree applies to different numbers of rows. Three heights
// force a new command recording on every call in a two-entry cache.
static void batches(struct gpu_session *s, unsigned split) {
  static uint32_t input[1048576];
  unsigned width = split ? 349525 : 16384;
  unsigned chunk = split ? 2048 : 0;
  unsigned parts = split ? (width + chunk - 1) / chunk : 0;
  unsigned stride = split ? parts * chunk : width;
  unsigned before = attempts, sets = allocated_sets;
  uint64_t start = requested;
  for (unsigned r = 0; r < 12; ++r) {
    unsigned rows = split ? 1 + r % 3 : 16u << (r % 3);
    unsigned words = width * rows;
    uint32_t expected[64] = {0};
    for (unsigned i = 0; i < words; ++i) {
      input[i] = (i + 1) * UINT32_C(2654435769) ^ (i + r);
      expected[i / width] += input[i];
    }
    struct binding b[] = {{input, words}, {NULL, rows}};
    writes = 0;
    assert(!submit_bindings(s, shader[split], length[split], 64, 1, rows,
                            1, 2, b, chunk));
    assert(s->shared_pipeline == (r != 0));
    assert(allocated_sets == sets + (1 + split) * (r ? 2 : 1));
    assert(s->shared == (r < 3 ? 0 : 2 + split));
    assert(!memcmp(s->last.mapped[1], expected, 4 * rows));
    assert(writes == (split ? 4 : 2));
    assert(ranges[0] == 4 * stride * rows && ranges[writes - 1] == 4 * rows);
    if (split) {
      assert(ranges[1] == 4 * parts * rows && ranges[2] == ranges[1]);
      assert((s->last.mapped[2] == s->previous.mapped[2]) == (r >= 3));
    }
    if (r >= 3) {
      unsigned peak = split ? 3 : 64;
      uint64_t retained = 4 * peak * (stride + 1 + parts);
      assert(payload(&s->last, 0) == retained);
    }
    for (unsigned j = 0; j < rows; ++j) {
      assert(!memcmp(s->last.mapped[0] + j * stride, input + j * width, 4 * width));
    }
  }
  assert(attempts == before + 1);
  // Allocate for the first three heights only.
  unsigned heights = split ? 1 + 2 + 3 : 16 + 32 + 64;
  assert(requested - start == 4 * heights * (stride + 1 + parts));
  struct recording key = s->last;
  assert(same_pipeline(&s->last, &s->previous, s->previous.shader));
  // Compare an equal-length edit without submitting the changed module.
  key.shader = shader[split];
  key.shader[2] ^= 1;
  assert(!same_pipeline(&s->last, &key, key.shader));
  key.shader[2] ^= 1;
  ++key.count;
  assert(!same_pipeline(&s->last, &key, key.shader));
  if (split) {
    key = s->last;
    key.words[2] += key.height;
    assert(!same_pipeline(&s->last, &key, key.shader));
  }
  release_device(s);
  assert(!s->shared_pipeline && !live_buffers);
}

// Change both heights while alternating between two different pipelines.
// Each new command replaces the older one, never its immediate predecessor.
static void interleave(struct gpu_session *s) {
  static uint32_t input[1048576];
  unsigned before = attempts, sets = allocated_sets;
  uint64_t peak = 0;
  for (unsigned r = 0; r < 12; ++r) {
    unsigned split = r % 2;
    unsigned width = split ? 349525 : 16384;
    unsigned batch = r / 2 % 3;
    unsigned rows = split ? batch + 1 : 16u << batch;
    unsigned words = width * rows;
    uint32_t expected[64] = {0};
    for (unsigned i = 0; i < words; ++i) {
      input[i] = (i + r) * UINT32_C(2654435769);
      expected[i / width] += input[i];
    }
    struct binding b[] = {{input, words}, {NULL, rows}};
    writes = 0;
    assert(!submit_bindings(s, shader[split], length[split], 64, 1, rows,
                            1, 2, b, split ? 2048 : 0));
    assert(writes == (split ? 4 : 2));
    assert(ranges[0] == 4 * rows * (split ? 171 * 2048 : width));
    assert(ranges[writes - 1] == 4 * rows);
    if (split) assert(ranges[1] == 4 * rows * 171 && ranges[2] == ranges[1]);
    assert(!memcmp(s->last.mapped[1], expected, 4 * rows));
    assert(!s->shared_pipeline);
    // One set for the direct sum and two for the split, even as ranges change.
    assert(allocated_sets == sets + (r ? 3 : 1));
    if (r == 5) peak = requested;
    if (r >= 6) assert(requested == peak);
  }
  assert(attempts == before + 2);

  // A retry must drop the transferred direct pipeline and start fresh.
  failure = VK_ERROR_OUT_OF_HOST_MEMORY;
  late = 1;
  struct binding retry[] = {{NULL, 16 * 16384}, {NULL, 16}};
  assert(!submit_bindings(s, shader[0], length[0], 64, 1, 16, 1, 2, retry, 0));
  assert(!s->previous.shader && !s->shared_pipeline && attempts == before + 3);
  assert(allocated_sets == sets + 4);
  for (unsigned i = 0; i < 16; ++i) assert(!s->last.mapped[1][i]);
  release_device(s);
  assert(!live_buffers);
}

// A hit makes the larger split the oldest entry. None of its three
// buffers are shared. Move them all, then fail before the first submit
// at the new height. Only the direct command should remain.
static void failed_move(struct gpu_session *s) {
  struct binding direct[] = {{NULL, 16 * 16384}, {NULL, 16}};
  struct binding split[] = {{NULL, 3 * 349525}, {NULL, 3}};
  unsigned before = submissions;
  assert(!submit_bindings(s, shader[0], length[0], 64, 1, 16, 1, 2, direct, 0));
  assert(!submit_bindings(s, shader[1], length[1], 64, 1, 3, 1, 2, split, 2048));
  assert(!submit_bindings(s, shader[0], length[0], 64, 1, 16, 1, 2, direct, 0));
  assert(!s->shared && live_buffers == 5);
  uint64_t peak = requested;
  split[0].words = 2 * 349525;
  split[1].words = 2;
  failure = VK_ERROR_DEVICE_LOST;
  late = 1;
  assert(submit_bindings(s, shader[1], length[1], 64, 1, 2, 1, 2, split, 2048));
  assert(!late && requested == peak && submissions == before + 3);
  assert(!s->last.shader && s->previous.shader && live_buffers == 2);
  assert(!submit_bindings(s, shader[0], length[0], 64, 1, 16, 1, 2, direct, 0));
  assert(requested == peak && submissions == before + 4);
  release_device(s);
  assert(!live_buffers);
}

// Fail after rewriting both sets of a split with a shared pipeline.
// The two-row recording still needs its original descriptors and buffers.
static void failed_rewrite(struct gpu_session *s) {
  static uint32_t input[3 * 349525];
  unsigned submitted = submissions, sets = allocated_sets, drops = destroyed;
  for (unsigned rows = 3; rows; --rows) {
    struct binding b[] = {{input, rows * 349525}, {NULL, rows}};
    if (rows == 1) {
      assert(s->shared_pipeline && s->shared == 3);
      failure = VK_ERROR_DEVICE_LOST;
      late = 1;
    }
    assert(submit_bindings(s, shader[1], length[1], 64, 1, rows,
                           1, 2, b, 2048) == (rows == 1));
  }
  assert(!late && !s->last.shader && !s->shared_pipeline);
  assert(allocated_sets == sets + 4 && submissions == submitted + 2);
  assert(destroyed == drops && live_buffers == 3);
  input[2 * 349525 - 1] = 42;
  struct binding retry[] = {{input, 2 * 349525}, {NULL, 2}};
  assert(!submit_bindings(s, shader[1], length[1], 64, 1, 2, 1, 2, retry, 2048));
  assert(allocated_sets == sets + 4 && submissions == submitted + 3);
  assert(!s->last.mapped[1][0] && s->last.mapped[1][1] == 42);
  release_device(s);
  assert(destroyed == drops + 2 && !live_buffers);
}

int main(int argc, char **argv) {
  int wide = argc == 4 && !strcmp(argv[1], "--vectors");
  int rows = argc == 4 && !strcmp(argv[1], "--split");
  int mixed = argc == 4 && !strcmp(argv[1], "--products");
  int vary = argc == 4 && !strcmp(argv[1], "--batches");
  if (argc != 3 && !wide && !rows && !mixed && !vary) return 2;
  for (unsigned i = 0; i < 2; ++i) {
    FILE *f = fopen(argv[i + argc - 2], "rb");
    if (!f) return 2;
    length[i] = fread(shader[i], 1, sizeof(shader[i]), f);
    if (!length[i] || length[i] % 4 || fgetc(f) != EOF || ferror(f)) return 2;
    fclose(f);
  }
  limits();
  struct gpu_session s = {0};
  if (vary) {
    batches(&s, 0);
    assert(destroyed == 1 && submissions == 12);
    batches(&s, 1);
    assert(destroyed == 3 && submissions == 24);
    interleave(&s);
    assert(destroyed == 7 && submissions == 37);
    failed_move(&s);
    failed_rewrite(&s);
    close_device(&s);
    return 0;
  }
  if (rows || mixed) {
    if (mixed) products(&s);
    else split(&s);
    close_device(&s);
    assert(!live_buffers);
    assert(!s.shared && !s.last.shader && !s.previous.shader);
    return 0;
  }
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
  assert(attempts == 2 && submissions == 64 && s.shared == 2);
  // C changes just the size of B's output. A is least recently used.
  assert(!run(&s, 1, 1, 33) && attempts == 2 && s.shared == 2);
  assert(s.shared_pipeline && s.last.cmd != s.previous.cmd);
  assert(live_buffers == 2 && s.last.mapped[1] == s.previous.mapped[1]);
  assert(!run(&s, 1, 4, 34) && attempts == 2);
  assert(!run(&s, 0, 4, 35) && attempts == 3);
  // Fail after taking the older sum pipeline. Only the scan survives.
  failure = VK_ERROR_DEVICE_LOST;
  late = 1;
  assert(run(&s, 1, 1, 36) && attempts == 3 && submissions == 67);
  assert(!s.last.shader && s.previous.shader && !s.shared_pipeline);
  assert(!memcmp(s.previous.shader, shader[0], length[0]));
  failure = VK_ERROR_OUT_OF_DEVICE_MEMORY;
  failures = 1;
  assert(!run(&s, 1, 1, 36) && attempts == 5 && submissions == 68);
  assert(!s.previous.shader);
  failure = VK_ERROR_OUT_OF_HOST_MEMORY;
  failures = 2;
  assert(run(&s, 0, 4, 37) && attempts == 7 && submissions == 68);
  assert(!s.last.shader && !s.previous.shader);
  assert(!run(&s, 1, 4, 38) && attempts == 8);
  // Reuse the sum recording with no host allocation for its output.
  // Only the first word is written. The remaining words held sentinels.
  uint32_t input[] = {8, 9, UINT32_MAX, 64};
  struct binding b[] = {{input, 4}, {NULL, 4}};
  assert(!submit_bindings(&s, shader[1], length[1], 64, 1, 1, 1, 2, b, 0));
  assert(attempts == 8 && submissions == 70);
  assert(s.last.mapped[1][0] == 80);
  for (unsigned i = 1; i < 4; ++i) assert(!s.last.mapped[1][i]);
  failure = VK_ERROR_DEVICE_LOST;
  failures = 1;
  assert(run(&s, 0, 4, 39) && attempts == 9 && submissions == 70);
  // A late failure must leave the other recording usable. An allocation
  // failure at the same point must release both before one fresh attempt.
  assert(!run(&s, 1, 4, 40) && attempts == 9);
  late = 1;
  assert(run(&s, 0, 4, 41) && attempts == 10 && submissions == 71);
  assert(!s.shared && !s.last.shader && s.previous.shader);
  assert(!run(&s, 1, 4, 42) && attempts == 10);
  failure = VK_ERROR_OUT_OF_DEVICE_MEMORY;
  late = 1;
  assert(!run(&s, 0, 4, 43) && attempts == 12 && submissions == 73);
  assert(!s.shared && !s.previous.shader);
  assert(!run(&s, 1, 4, 44) && s.shared == 2);
  // Fail after borrowing only the input. Discard the larger output.
  failure = VK_ERROR_DEVICE_LOST;
  late = 1;
  assert(run(&s, 1, 5, 45) && submissions == 74);
  assert(live_buffers == 2 && !s.shared && !s.last.shader && s.previous.shader);
  assert(!run(&s, 1, 4, 46) && attempts == 13 && submissions == 75);
  // Retry after a late allocation failure with both layouts borrowed.
  late = 1;
  failure = VK_ERROR_OUT_OF_HOST_MEMORY;
  assert(!run(&s, 1, 1, 47) && attempts == 14 && submissions == 76);
  assert(!s.shared_pipeline && !s.previous.shader && live_buffers == 2);
  close_device(&s);
  assert(!live_buffers && !s.shared && !s.last.shader && !s.previous.shader);
  return 0;
}
