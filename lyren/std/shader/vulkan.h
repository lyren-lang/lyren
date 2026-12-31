// Vulkan ABI shared by the optional Lyren host and the Coda replay.
// Only for trusted, validated compute shaders with the documented layout.
#ifndef LYREN_COMPUTE_H
#define LYREN_COMPUTE_H
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <vulkan/vulkan.h>

#define CHECK_OR(call, failure) do {                         \
  VkResult r = (call);                                       \
  if (r != VK_SUCCESS) {                                     \
    fprintf(stderr, "%s returned %d\n", #call, r);            \
    return failure;                                           \
  }                                                          \
} while (0)
#define CHECK(call) CHECK_OR(call, 1)

// Only allocation failures during setup can retry without a spare.
// A failed creation must not leave an undefined handle for discard.
static int setup_error(VkResult result) {
  return result == VK_ERROR_OUT_OF_HOST_MEMORY ||
         result == VK_ERROR_OUT_OF_DEVICE_MEMORY ? -1 : 1;
}

#define SETUP(call) CHECK_OR(call, setup_error(r))
#define CREATE(slot, call) CHECK_OR(call, ((slot) = VK_NULL_HANDLE, setup_error(r)))

struct binding {
  uint32_t *data;
  uint32_t words;
};

static int portability_subset(VkPhysicalDevice gpu, uint32_t *found) {
  uint32_t count;
  CHECK(vkEnumerateDeviceExtensionProperties(gpu, NULL, &count, NULL));
  VkExtensionProperties *list = calloc(count, sizeof(*list));
  if (count && !list) return 1;
  VkResult r = vkEnumerateDeviceExtensionProperties(gpu, NULL, &count, list);
  if (r != VK_SUCCESS) { free(list); return 1; }
  *found = 0;
  for (uint32_t i = 0; i < count; ++i)
    *found |= !strcmp(list[i].extensionName, "VK_KHR_portability_subset");
  free(list);
  return 0;
}

static int buffer(VkPhysicalDevice gpu, VkDevice device, VkBuffer *buf,
                  VkDeviceMemory *memory, size_t bytes, uint32_t **mapped) {
  VkBufferCreateInfo info = {
    .sType = VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO,
    .size = bytes, .usage = VK_BUFFER_USAGE_STORAGE_BUFFER_BIT,
  };
  CREATE(*buf, vkCreateBuffer(device, &info, NULL, buf));
  VkMemoryRequirements req;
  vkGetBufferMemoryRequirements(device, *buf, &req);
  VkPhysicalDeviceMemoryProperties props;
  vkGetPhysicalDeviceMemoryProperties(gpu, &props);
  const uint32_t flags = VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT |
                         VK_MEMORY_PROPERTY_HOST_COHERENT_BIT;
  for (uint32_t i = 0; i < props.memoryTypeCount; ++i) {
    if (!(req.memoryTypeBits & (1u << i)) ||
        (props.memoryTypes[i].propertyFlags & flags) != flags) continue;
    VkMemoryAllocateInfo alloc = {
      .sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO,
      .allocationSize = req.size, .memoryTypeIndex = i,
    };
    CREATE(*memory, vkAllocateMemory(device, &alloc, NULL, memory));
    SETUP(vkBindBufferMemory(device, *buf, *memory, 0));
    void *ptr;
    SETUP(vkMapMemory(device, *memory, 0, bytes, 0, &ptr));
    *mapped = ptr;
    return 0;
  }
  fprintf(stderr, "This host needs host coherent storage buffers.\n");
  return 1;
}

// A session owns one device and up to two command buffers. All work
// completes before a binding can be refreshed or its storage reclaimed.
struct recording {
  uint32_t *shader;
  size_t length;
  uint32_t size, groups, height, depth, count, words[4];
  VkDescriptorSetLayout layout;
  VkPipelineLayout pipeline_layout;
  // A split sum uses buffer 2 for partials. It has no host binding.
  uint32_t chunk;
  VkPipeline pipeline[2];
  VkDescriptorPool pool;
  VkDescriptorSet sets[2];
  VkCommandPool commands;
  VkCommandBuffer cmd;
  VkBuffer buffers[4];
  size_t capacity[4];
  VkDeviceMemory memory[4];
  uint32_t *mapped[4];
};

struct gpu_session {
  VkInstance instance;
  VkPhysicalDevice gpu, primary;
  int subgroup, cpu;
  VkPhysicalDeviceLimits limits;
  uint32_t family;
  VkDevice device;
  VkQueue queue;
  // Physical device choices belong to this instance, across device switches.
  struct tuned_choice *choices[2];
  struct recording last, previous;
  // Number of leading buffers retained by either survivor.
  uint32_t shared;
  int shared_pipeline;
  // Only the single-dispatch experiment supplies a timeout. An outstanding
  // fence keeps the whole session alive until the host process exits.
  const uint32_t *timeout_ms;
  VkFence pending;
};

static int open_instance(struct gpu_session *s) {
  if (s->instance) return !s->primary;
  VkApplicationInfo app = {
    .sType = VK_STRUCTURE_TYPE_APPLICATION_INFO, .apiVersion = VK_API_VERSION_1_1,
  };
  VkInstanceCreateInfo instance_info = {
    .sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO, .pApplicationInfo = &app,
#ifdef __APPLE__
    .flags = VK_INSTANCE_CREATE_ENUMERATE_PORTABILITY_BIT_KHR,
    .enabledExtensionCount = 1,
    .ppEnabledExtensionNames =
      (const char *[]){VK_KHR_PORTABILITY_ENUMERATION_EXTENSION_NAME},
#endif
  };
  CHECK(vkCreateInstance(&instance_info, NULL, &s->instance));
  uint32_t n = 1;
  VkResult got = vkEnumeratePhysicalDevices(s->instance, &n, &s->primary);
  return (got != VK_SUCCESS && got != VK_INCOMPLETE) || !n;
}

static int open_device(struct gpu_session *s, VkPhysicalDevice gpu) {
  VkPhysicalDeviceSubgroupProperties group = {
    .sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_SUBGROUP_PROPERTIES,
  };
  VkPhysicalDeviceProperties2 info = {
    .sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_PROPERTIES_2, .pNext = &group,
  };
  vkGetPhysicalDeviceProperties2(gpu, &info);
  VkPhysicalDeviceProperties props = info.properties;
  if (props.apiVersion < VK_API_VERSION_1_1) return 1;
  const VkSubgroupFeatureFlags need = VK_SUBGROUP_FEATURE_BASIC_BIT |
                                      VK_SUBGROUP_FEATURE_ARITHMETIC_BIT;
  s->subgroup = (group.supportedStages & VK_SHADER_STAGE_COMPUTE_BIT) &&
                (group.supportedOperations & need) == need;
  fprintf(stderr, "%s (device type %d)\n", props.deviceName, props.deviceType);
  uint32_t n;
  vkGetPhysicalDeviceQueueFamilyProperties(gpu, &n, NULL);
  VkQueueFamilyProperties *families = calloc(n, sizeof(*families));
  if (!families) return 1;
  vkGetPhysicalDeviceQueueFamilyProperties(gpu, &n, families);
  uint32_t family = 0;
  while (family < n && !(families[family].queueFlags & VK_QUEUE_COMPUTE_BIT))
    ++family;
  free(families);
  if (family == n) return 1;
  VkDeviceQueueCreateInfo qi = {
    .sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO, .queueFamilyIndex = family,
    .queueCount = 1, .pQueuePriorities = (float[]){1.0f},
  };
  VkDeviceCreateInfo di = {
    .sType = VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO,
    .queueCreateInfoCount = 1, .pQueueCreateInfos = &qi,
    .ppEnabledExtensionNames = (const char *[]){"VK_KHR_portability_subset"},
  };
  if (portability_subset(gpu, &di.enabledExtensionCount)) return 1;
  VkDevice device;
  CHECK(vkCreateDevice(gpu, &di, NULL, &device));
  s->device = device;
  vkGetDeviceQueue(s->device, family, 0, &s->queue);
  s->gpu = gpu;
  s->limits = props.limits;
  s->cpu = props.deviceType == VK_PHYSICAL_DEVICE_TYPE_CPU;
  s->family = family;
  return 0;
}

static void discard_commands(struct gpu_session *s, struct recording *p) {
  VkDevice device = s->device;
  vkDestroyCommandPool(device, p->commands, NULL);
  vkDestroyDescriptorPool(device, p->pool, NULL);
  uint32_t first = s->shared;
  uint32_t count = p->count + (p->chunk != 0);
  s->shared = 0;
  for (uint32_t i = first; i < count; ++i) {
    if (p->mapped[i]) vkUnmapMemory(device, p->memory[i]);
    vkDestroyBuffer(device, p->buffers[i], NULL);
    vkFreeMemory(device, p->memory[i], NULL);
  }
}

static void discard(struct gpu_session *s, struct recording *p) {
  VkDevice device = s->device;
  if (!p->shader) {
    *p = (struct recording){0};
    return;
  }
  discard_commands(s, p);
  if (s->shared_pipeline) {
    s->shared_pipeline = 0;
  } else {
    vkDestroyPipeline(device, p->pipeline[1], NULL);
    vkDestroyPipeline(device, p->pipeline[0], NULL);
    vkDestroyPipelineLayout(device, p->pipeline_layout, NULL);
    vkDestroyDescriptorSetLayout(device, p->layout, NULL);
  }
  free(p->shader);
  *p = (struct recording){0};
}

static void release_device(struct gpu_session *s) {
  discard(s, &s->previous);
  discard(s, &s->last);
  if (s->device) vkDestroyDevice(s->device, NULL);
  s->gpu = VK_NULL_HANDLE;
  s->device = VK_NULL_HANDLE;
}

static int select_device(struct gpu_session *s, VkPhysicalDevice gpu) {
  if (s->device && s->gpu == gpu) return 0;
  release_device(s);
  return open_device(s, gpu);
}

static void close_device(struct gpu_session *s) {
  release_device(s);
  free(s->choices[0]);
  free(s->choices[1]);
  s->choices[0] = s->choices[1] = NULL;
  if (s->instance) vkDestroyInstance(s->instance, NULL);
}

// A path or slot can point at different bytes on a later call. Compare
// everything baked into the pipeline, descriptors and command buffer.
// Read/write modes govern host I/O only. All bindings are storage buffers.
static int matches(const struct recording *p, const struct recording *key,
                   const uint32_t *shader) {
  return p->shader && p->length == key->length && p->size == key->size &&
         p->groups == key->groups && p->height == key->height &&
         p->depth == key->depth && p->count == key->count &&
         p->chunk == key->chunk &&
         !memcmp(p->words, key->words, sizeof(p->words)) &&
         !memcmp(p->shader, shader, key->length);
}

static int pipelines(VkDevice device, struct recording *p, uint32_t passes) {
  VkShaderModuleCreateInfo si = {
    .sType = VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO,
    .codeSize = p->length, .pCode = p->shader,
  };
  VkShaderModule module;
  SETUP(vkCreateShaderModule(device, &si, NULL, &module));
  VkComputePipelineCreateInfo ci = {
    .sType = VK_STRUCTURE_TYPE_COMPUTE_PIPELINE_CREATE_INFO,
    .stage = {.sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO,
              .stage = VK_SHADER_STAGE_COMPUTE_BIT, .module = module, .pName = "main"},
    .layout = p->pipeline_layout,
  };
  VkResult status = VK_SUCCESS;
  for (uint32_t pass = 0; pass < passes; ++pass) {
    // The same tree first sums chunks, then the partials of each row.
    uint32_t width = pass ? p->words[2] / p->height : p->chunk;
    VkSpecializationMapEntry entry = {0, 0, sizeof(width)};
    VkSpecializationInfo spec = {1, &entry, sizeof(width), &width};
    if (p->chunk) ci.stage.pSpecializationInfo = &spec;
    status = vkCreateComputePipelines(device, VK_NULL_HANDLE, 1, &ci, NULL,
                                      &p->pipeline[pass]);
    if (status != VK_SUCCESS) break;
  }
  vkDestroyShaderModule(device, module, NULL);
  SETUP(status);
  return 0;
}

// The key keeps the caller's logical lengths. Only a split reduction
// has a larger physical input, rounded up separately for every row.
static size_t storage_bytes(const struct recording *p, uint32_t i) {
  if (!i && p->chunk) return 4 * (size_t)p->words[2] * p->chunk;
  return 4 * (size_t)p->words[i];
}

// A borrowed buffer may outlive the command that allocated it. Charge
// the entire allocation even when the descriptor covers a smaller span.
static size_t buffer_bytes(const struct recording *p, uint32_t i) {
  return p->capacity[i] ? p->capacity[i] : storage_bytes(p, i);
}

// Every host binding is refreshed while the queue is idle. Include padding
// in the requested span. Only two split sums can also share partials.
// Pass one writes every partial before the barrier and pass two reads it.
static uint32_t shared_prefix(const struct recording *owner,
                              const struct recording *key) {
  uint32_t i = 0;
  while (i < owner->count && i < key->count &&
         buffer_bytes(owner, i) >= storage_bytes(key, i))
    ++i;
  if (i == 2 && owner->chunk && key->chunk &&
      buffer_bytes(owner, 2) >= storage_bytes(key, 2))
    ++i;
  return i;
}

// The descriptor count fixes the layout. Only a split sum specializes
// the shader, once for the chunk and once for the partials per row.
static int same_pipeline(const struct recording *a, const struct recording *b,
                         const uint32_t *shader) {
  return a->shader && a->count == b->count && a->chunk == b->chunk &&
         (!a->chunk || a->words[2] / a->height == b->words[2] / b->height) &&
         a->length == b->length && !memcmp(a->shader, shader, a->length);
}

static void copy_pipeline(struct recording *p, const struct recording *other) {
  p->layout = other->layout;
  p->pipeline_layout = other->pipeline_layout;
  p->pipeline[0] = other->pipeline[0];
  p->pipeline[1] = other->pipeline[1];
}

static int prepare_pipeline(struct gpu_session *s, uint32_t passes) {
  struct recording *p = &s->last, *other = &s->previous;
  if (p->layout) return 0;
  if (same_pipeline(other, p, p->shader)) {
    copy_pipeline(p, other);
    s->shared_pipeline = 1;
    return 0;
  }
  VkDevice device = s->device;
  uint32_t count = p->count;
  const VkDescriptorType storage = VK_DESCRIPTOR_TYPE_STORAGE_BUFFER;
  const VkShaderStageFlags compute = VK_SHADER_STAGE_COMPUTE_BIT;
  VkDescriptorSetLayoutBinding slots[4];
  for (uint32_t i = 0; i < count; ++i)
    slots[i] = (VkDescriptorSetLayoutBinding){i, storage, 1, compute, NULL};
  VkDescriptorSetLayoutCreateInfo set_info = {
    .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO,
    .bindingCount = count, .pBindings = slots,
  };
  CREATE(p->layout, vkCreateDescriptorSetLayout(device, &set_info, NULL, &p->layout));
  VkPipelineLayoutCreateInfo pi = {
    .sType = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO,
    .setLayoutCount = 1, .pSetLayouts = &p->layout, .pushConstantRangeCount = 1,
    .pPushConstantRanges = (VkPushConstantRange[]){{compute, 0, 4}},
  };
  CREATE(p->pipeline_layout,
         vkCreatePipelineLayout(device, &pi, NULL, &p->pipeline_layout));
  return pipelines(device, p, passes);
}

static int record(struct gpu_session *s) {
  struct recording *p = &s->last;
  VkDevice device = s->device;
  uint32_t count = p->count, passes = p->chunk ? 2 : 1;
  const VkDescriptorType storage = VK_DESCRIPTOR_TYPE_STORAGE_BUFFER;
  const VkShaderStageFlags compute = VK_SHADER_STAGE_COMPUTE_BIT;
  int result = prepare_pipeline(s, passes);
  if (result) return result;
  if (!p->pool) {
    VkDescriptorPoolCreateInfo pool_info = {
      .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO,
      .maxSets = passes, .poolSizeCount = 1,
      .pPoolSizes = (VkDescriptorPoolSize[]){{storage, count * passes}},
    };
    CREATE(p->pool, vkCreateDescriptorPool(device, &pool_info, NULL, &p->pool));
    VkDescriptorSetAllocateInfo ai = {
      .sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO,
      .descriptorPool = p->pool, .descriptorSetCount = passes,
      .pSetLayouts = (VkDescriptorSetLayout[]){p->layout, p->layout},
    };
    SETUP(vkAllocateDescriptorSets(device, &ai, p->sets));
  }
  struct recording *other = &s->previous;
  s->shared = shared_prefix(other, p);
  for (uint32_t i = 0; i < count + (p->chunk != 0); ++i) {
    if (i < s->shared) {
      p->capacity[i] = buffer_bytes(other, i);
      p->buffers[i] = other->buffers[i];
      p->memory[i] = other->memory[i];
      p->mapped[i] = other->mapped[i];
      continue;
    }
    if (p->buffers[i]) continue;
    size_t bytes = storage_bytes(p, i);
    result = buffer(s->gpu, device, &p->buffers[i], &p->memory[i], bytes,
                    &p->mapped[i]);
    if (result) return result;
  }
  for (uint32_t pass = 0; pass < passes; ++pass) {
    for (uint32_t i = 0; i < count; ++i) {
      // Single pass uses the original bindings. For a split, route
      // input -> partials and partials -> output through separate sets.
      uint32_t k = p->chunk && i != pass ? 2 : i;
      VkDescriptorBufferInfo buf = {p->buffers[k], 0, storage_bytes(p, k)};
      VkWriteDescriptorSet write = {
        .sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, .dstSet = p->sets[pass],
        .dstBinding = i, .descriptorCount = 1, .descriptorType = storage,
        .pBufferInfo = &buf,
      };
      vkUpdateDescriptorSets(device, 1, &write, 0, NULL);
    }
  }
  VkCommandPoolCreateInfo cp = {
    .sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO, .queueFamilyIndex = s->family,
  };
  CREATE(p->commands, vkCreateCommandPool(device, &cp, NULL, &p->commands));
  VkCommandBufferAllocateInfo ca = {
    .sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO, .commandPool = p->commands,
    .level = VK_COMMAND_BUFFER_LEVEL_PRIMARY, .commandBufferCount = 1,
  };
  VkCommandBuffer cmd;
  SETUP(vkAllocateCommandBuffers(device, &ca, &cmd));
  p->cmd = cmd;

  VkCommandBufferBeginInfo begin = {
    .sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO,
  };
  SETUP(vkBeginCommandBuffer(cmd, &begin));
  vkCmdPushConstants(cmd, p->pipeline_layout, compute, 0, 4, &p->size);
  for (uint32_t pass = 0; pass < passes; ++pass) {
    int more = pass + 1 < passes;
    vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, p->pipeline[pass]);
    vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, p->pipeline_layout,
                            0, 1, &p->sets[pass], 0, NULL);
    vkCmdDispatch(cmd, p->groups, more ? p->words[2] : p->height, p->depth);
    VkMemoryBarrier barrier = {
      .sType = VK_STRUCTURE_TYPE_MEMORY_BARRIER,
      .srcAccessMask = VK_ACCESS_SHADER_WRITE_BIT,
      .dstAccessMask = more ? VK_ACCESS_SHADER_READ_BIT : VK_ACCESS_HOST_READ_BIT,
    };
    vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
                         more ? VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT
                              : VK_PIPELINE_STAGE_HOST_BIT,
                         0, 1, &barrier, 0, NULL, 0, NULL);
  }
  SETUP(vkEndCommandBuffer(cmd));
  return 0;
}

// Capabilities precede the memory model in these validated SPIR-V modules.
static int needs_subgroup(const uint32_t *code, size_t words) {
  for (size_t at = 5; at + 1 < words && code[at] == 0x20011; at += 2)
    if (code[at + 1] == 63) return 1; // GroupNonUniformArithmetic
  return 0;
}

enum { dispatch_timeout = 124 };

// A finite wait never gives us permission to reclaim pending work.
// Leave the fence attached on timeout or error so the caller can exit
// without reading the mappings or destroying anything still in use.
static int submit_timed(struct gpu_session *s, const VkSubmitInfo *submit) {
  VkFenceCreateInfo info = {.sType = VK_STRUCTURE_TYPE_FENCE_CREATE_INFO};
  VkFence fence;
  CHECK(vkCreateFence(s->device, &info, NULL, &fence));
  VkResult sent = vkQueueSubmit(s->queue, 1, submit, fence);
  if (sent != VK_SUCCESS) {
    vkDestroyFence(s->device, fence, NULL);
    CHECK(sent);
  }
  s->pending = fence;
  uint64_t ns = UINT64_C(1000000) * *s->timeout_ms;
  VkResult waited = vkWaitForFences(s->device, 1, &fence, VK_TRUE, ns);
  if (waited == VK_TIMEOUT) return dispatch_timeout;
  CHECK(waited);
  vkDestroyFence(s->device, fence, NULL);
  s->pending = VK_NULL_HANDLE;
  return 0;
}

// Count padded inputs and partials against the same payload
// limit as the original four host bindings.
static uint64_t payload(const struct recording *p, uint32_t first) {
  uint64_t bytes = 0;
  for (uint32_t i = first; i < p->count + (p->chunk != 0); ++i)
    bytes += buffer_bytes(p, i);
  return bytes;
}

static int fits(const struct recording *a, const struct recording *b) {
  return a->length + b->length <= 4 * 1024 * 1024 &&
         payload(a, 0) + payload(b, shared_prefix(a, b)) <= 16 * 1024 * 1024;
}

// The evicted pipeline fixes the number and roles of all bindings.
// Move only private buffers that the survivor cannot lend. Charge their
// full capacity, even though descriptors use the new logical lengths.
static void move_buffers(struct gpu_session *s, struct recording *next) {
  struct recording *old = &s->previous;
  uint32_t shared = shared_prefix(&s->last, next);
  uint32_t count = next->count + (next->chunk != 0);
  for (uint32_t i = s->shared; i < count; ++i) {
    if (i < shared || buffer_bytes(old, i) < storage_bytes(next, i)) continue;
    next->capacity[i] = buffer_bytes(old, i);
    if (!fits(&s->last, next)) {
      next->capacity[i] = 0;
      continue;
    }
    next->buffers[i] = old->buffers[i];
    next->memory[i] = old->memory[i];
    next->mapped[i] = old->mapped[i];
    old->buffers[i] = VK_NULL_HANDLE;
    old->memory[i] = VK_NULL_HANDLE;
    old->mapped[i] = NULL;
  }
}

static int prepare(struct gpu_session *s, const struct recording *key,
                   const uint32_t *shader) {
  struct recording *p = &s->last, *other = &s->previous;
  if (matches(p, key, shader)) return 0;
  if (matches(other, key, shader)) {
    struct recording temp = *p;
    *p = *other;
    *other = temp;
    return 0;
  }

  // A failed recording can leave only the older entry alive.
  if (!p->shader && other->shader) {
    *p = *other;
    *other = (struct recording){0};
  }
  struct recording next = *key;
  // Keep the evicted entry's private pipeline when only the commands
  // change. A shared pipeline is already available from the survivor.
  if (!s->shared_pipeline && same_pipeline(other, key, shader)) {
    move_buffers(s, &next);
    // The idle sets match this pipeline. Rewrite every descriptor before
    // recording the new commands, including both passes of a split.
    next.pool = other->pool;
    next.sets[0] = other->sets[0];
    next.sets[1] = other->sets[1];
    other->pool = VK_NULL_HANDLE;
    discard_commands(s, other);
    next.shader = other->shader;
    copy_pipeline(&next, other);
    *other = (struct recording){0};
  } else {
    discard(s, other);
  }
  if (fits(p, key)) {
    *other = *p;
  } else {
    discard(s, p);
  }
  *p = next;
  for (;;) {
    if (!p->shader) {
      p->shader = malloc(key->length);
      if (p->shader) memcpy(p->shader, shader, key->length);
    }
    int result = -1;
    if (p->shader) {
      result = record(s);
      if (!result) return 0;
    }
    discard(s, p);
    if (result > 0 || !other->shader) return 1;
    // No command was submitted. Release the one remaining recording
    // before trying again with the original single-recording footprint.
    discard(s, other);
    *p = *key;
  }
}

// Preserve the caller's initial contents even for write-only and inactive
// lanes. A null source requests zero initialization for an output-only
// binding. The coherent mappings are idle before every host read or write.
static int submit_bindings(struct gpu_session *s, const uint32_t *shader,
                           size_t length, uint32_t size, uint32_t tile,
                           uint32_t height, uint32_t depth, uint32_t count,
                           struct binding *bindings, uint32_t chunk) {
  uint32_t groups = size ? (size - 1) / (64 * tile) + 1 : 1;
  if (!s->device && (open_instance(s) || select_device(s, s->primary))) return 1;
  if (!s->subgroup && needs_subgroup(shader, length / 4)) {
    fprintf(stderr, "Missing compute subgroup arithmetic.\n");
    return 1;
  }
  struct recording *p = &s->last;
  if (groups > s->limits.maxComputeWorkGroupCount[0] ||
      height > s->limits.maxComputeWorkGroupCount[1] ||
      depth > s->limits.maxComputeWorkGroupCount[2] || !count || count > 4)
    return 1;
  for (uint32_t i = 0; i < count; ++i)
    if (bindings[i].words > s->limits.maxStorageBufferRange / 4) return 1;

  uint32_t partials = 0;
  if (chunk) {
    if (count != 2 || !height || groups != 1 || depth != 1 ||
        !bindings[0].words || bindings[1].words != height ||
        bindings[0].words % height) return 1;
    uint32_t width = bindings[0].words / height;
    partials = ((width - 1) / chunk + 1) * height;
    if (partials > s->limits.maxComputeWorkGroupCount[1] ||
        partials > s->limits.maxStorageBufferRange / 4 / chunk) return 1;
  }
  struct recording key = {
    .length = length, .size = size, .groups = groups, .height = height,
    .depth = depth, .count = count, .chunk = chunk,
  };
  if (chunk) key.words[2] = partials;
  for (uint32_t i = 0; i < count; ++i) key.words[i] = bindings[i].words;
  if (prepare(s, &key, shader)) return 1;

  for (uint32_t i = 0; i < count; ++i) {
    if (!bindings[i].data) {
      memset(p->mapped[i], 0, storage_bytes(p, i));
    } else if (!i && chunk && partials * chunk != p->words[0]) {
      uint32_t width = p->words[0] / height, stride = partials * chunk / height;
      for (uint32_t j = 0; j < height; ++j) {
        uint32_t *row = p->mapped[0] + j * stride;
        memcpy(row, bindings[0].data + j * width, 4 * (size_t)width);
        memset(row + width, 0, 4 * (size_t)(stride - width));
      }
    } else {
      memcpy(p->mapped[i], bindings[i].data, 4 * (size_t)p->words[i]);
    }
  }
  VkSubmitInfo submit = {
    .sType = VK_STRUCTURE_TYPE_SUBMIT_INFO,
    .commandBufferCount = 1, .pCommandBuffers = &p->cmd,
  };
  if (s->timeout_ms) return submit_timed(s, &submit);
  CHECK(vkQueueSubmit(s->queue, 1, &submit, VK_NULL_HANDLE));
  CHECK(vkQueueWaitIdle(s->queue));
  return 0;
}

// General callers also inspect read-only inputs and inactive sentinels.
static inline int launch(struct gpu_session *s, const uint32_t *shader,
                         size_t length, uint32_t size, uint32_t tile,
                         uint32_t height, uint32_t depth, uint32_t count,
                         struct binding *bindings) {
  int status = submit_bindings(s, shader, length, size, tile, height, depth,
                               count, bindings, 0);
  if (status) return status;
  struct recording *p = &s->last;
  for (uint32_t i = 0; i < count; ++i)
    memcpy(bindings[i].data, p->mapped[i], 4 * (size_t)p->words[i]);
  return 0;
}
#endif
