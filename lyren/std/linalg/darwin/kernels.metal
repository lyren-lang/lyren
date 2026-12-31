// Kernels for the commands of ../commands.lyr. Function constants select the
// variant, so a pipeline holds no branch on the shape or the operation.
#include <metal_stdlib>
using namespace metal;

constant uint CODE [[function_constant(0)]];
constant bool ADD [[function_constant(1)]];
constant bool SINGLE [[function_constant(2)]];
constant bool FLIP_A [[function_constant(3)]];
constant bool FLIP_B [[function_constant(4)]];
constant uint ROWS [[function_constant(5)]];
constant uint COLS [[function_constant(6)]];
constant bool EDGE [[function_constant(7)]];
constant bool TAIL [[function_constant(8)]];
constant uint PARTS [[function_constant(9)]];
// What a product does with each item: add a row, relu, keep it under a gate.
constant bool ROW [[function_constant(10)]];
constant bool RECTIFY [[function_constant(11)]];
constant bool GATED [[function_constant(12)]];
constant bool BY_ITEM = PARTS > 1 || ROW || RECTIFY || GATED;
constant bool SHARED = EDGE || TAIL || BY_ITEM;

// The numbers of commands.lyr.
enum : uint {
  FILL = 1, PLUS = 3, MINUS, TIMES, OVER, SCALE, GATE, GATHER, GATHER_TIMES,
  GATHER_OVER, RESIDUAL, RELU, EXP, LOGARITHM, LOGISTIC, SWISH, SMOOTH, SUM, SQUARED,
};

struct shape {
  uint rows, cols, inner, width;
  float real;
};

static float rectified(float v) { return v <= 0 ? 0 : v; }

static float gated(float v, float gate) { return v * (gate <= 0 ? 0.f : 1.f); }

#define UNROLL _Pragma("clang loop unroll(full)")

// One threadgroup computes one tile of 8 ROWS by 8 COLS outputs, reading both
// operands in place. Its SIMD groups share the terms of the sums. A tile past
// the end moves back inside the matrix and stores only the outputs that its
// neighbors leave out.
kernel void product(device const float *a [[buffer(0)]], device const float *b [[buffer(1)]],
                    device const float *z [[buffer(2)]], device float *c [[buffer(3)]],
                    constant shape &s [[buffer(4)]],
                    threadgroup float *spare [[threadgroup(0), function_constant(SHARED)]],
                    uint2 group [[threadgroup_position_in_grid]],
                    uint part [[simdgroup_index_in_threadgroup]],
                    uint lane [[thread_index_in_simdgroup]]) {
  const uint m = s.rows, n = s.cols, k = s.inner;
  const uint top = group.y * 8 * ROWS, left = group.x * 8 * COLS;
  const uint i = EDGE ? min(top, m - 8 * ROWS) : top, j = EDGE ? min(left, n - 8 * COLS) : left;
  const uint a_line = FLIP_A ? m : k, b_line = FLIP_B ? k : n;
  const uint a_row = FLIP_A ? 1 : k, a_term = FLIP_A ? m : 1;
  const uint b_col = FLIP_B ? k : 1, b_term = FLIP_B ? 1 : n;
  const uint whole = TAIL ? k & ~7u : k;
  const uint from = PARTS > 1 ? part * (whole / 8) / PARTS * 8 : 0;
  const uint to = PARTS > 1 ? (part + 1) * (whole / 8) / PARTS * 8 : whole;
  device const float *pa = a + i * a_row + from * a_term, *pb = b + j * b_col + from * b_term;
  simdgroup_float8x8 sums[4][4], x[4], y[4];
  UNROLL for (uint r = 0; r < ROWS; r++)
    UNROLL for (uint q = 0; q < COLS; q++) sums[r][q] = simdgroup_float8x8(0);
  for (uint t = from; t < to; t += 8, pa += 8 * a_term, pb += 8 * b_term) {
    UNROLL for (uint r = 0; r < ROWS; r++)
      simdgroup_load(x[r], pa + 8 * r * a_row, a_line, ulong2(0), FLIP_A);
    UNROLL for (uint q = 0; q < COLS; q++)
      simdgroup_load(y[q], pb + 8 * q * b_col, b_line, ulong2(0), FLIP_B);
    UNROLL for (uint r = 0; r < ROWS; r++)
      UNROLL for (uint q = 0; q < COLS; q++)
        simdgroup_multiply_accumulate(sums[r][q], x[r], y[q], sums[r][q]);
  }
  // Each lane owns two items of an 8 by 8 block in threadgroup memory.
  const uint u = lane & 7, v = lane >> 3;
  if (TAIL && part == PARTS - 1) {
    const uint rest = k - whole;
    UNROLL for (uint r = 0; r < ROWS; r++) {
      UNROLL for (uint w = v; w < 8; w += 4)
        spare[8 * w + u] = u < rest ? pa[(8 * r + w) * a_row + u * a_term] : 0;
      simdgroup_barrier(mem_flags::mem_threadgroup);
      simdgroup_load(x[r], spare, 8);
      simdgroup_barrier(mem_flags::mem_threadgroup);
    }
    UNROLL for (uint q = 0; q < COLS; q++) {
      UNROLL for (uint w = v; w < 8; w += 4)
        spare[8 * w + u] = w < rest ? pb[(8 * q + u) * b_col + w * b_term] : 0;
      simdgroup_barrier(mem_flags::mem_threadgroup);
      simdgroup_load(y[q], spare, 8);
      simdgroup_barrier(mem_flags::mem_threadgroup);
    }
    UNROLL for (uint r = 0; r < ROWS; r++)
      UNROLL for (uint q = 0; q < COLS; q++)
        simdgroup_multiply_accumulate(sums[r][q], x[r], y[q], sums[r][q]);
  }
  if (BY_ITEM) {
    threadgroup float *all = spare + 64;
    UNROLL for (uint r = 0; r < ROWS; r++)
      UNROLL for (uint q = 0; q < COLS; q++)
        simdgroup_store(sums[r][q], all + 64 * ((part * ROWS + r) * COLS + q), 8);
    threadgroup_barrier(mem_flags::mem_threadgroup);
    UNROLL for (uint r = 0; r < ROWS; r++)
      UNROLL for (uint q = 0; q < COLS; q++) {
        if ((r * COLS + q) % PARTS != part) continue;
        device float *out = c + (i + 8 * r) * n + j + 8 * q;
        UNROLL for (uint w = v; w < 8; w += 4) {
          float sum = 0;
          UNROLL for (uint p = 0; p < PARTS; p++)
            sum += all[64 * ((p * ROWS + r) * COLS + q) + 8 * w + u];
          if (EDGE && (i + 8 * r + w < top || j + 8 * q + u < left)) continue;
          if (SINGLE) sum *= s.real;
          if (ROW) sum += z[j + 8 * q + u];
          if (RECTIFY) sum = rectified(sum);
          if (GATED) sum = gated(sum, z[(i + 8 * r + w) * n + j + 8 * q + u]);
          out[w * n + u] = ADD ? sum + out[w * n + u] : sum;
        }
      }
    return;
  }
  // The factor of an update.
  if (SINGLE)
    UNROLL for (uint r = 0; r < ROWS; r++)
      UNROLL for (uint q = 0; q < COLS; q++)
        simdgroup_multiply(sums[r][q], sums[r][q], simdgroup_float8x8(s.real));
  const bool inside = !EDGE || (i == top && j == left);
  UNROLL for (uint r = 0; r < ROWS; r++)
    UNROLL for (uint q = 0; q < COLS; q++) {
      device float *out = c + (i + 8 * r) * n + j + 8 * q;
      if (inside) {
        if (ADD) {
          simdgroup_float8x8 old;
          simdgroup_load(old, out, n);
          simdgroup_multiply_accumulate(sums[r][q], simdgroup_float8x8(1), old, sums[r][q]);
        }
        simdgroup_store(sums[r][q], out, n);
      } else if (EDGE) {
        simdgroup_store(sums[r][q], spare, 8);
        simdgroup_barrier(mem_flags::mem_threadgroup);
        UNROLL for (uint w = v; w < 8; w += 4)
          if (i + 8 * r + w >= top && j + 8 * q + u >= left)
            out[w * n + u] = spare[8 * w + u] + (ADD ? out[w * n + u] : 0);
        simdgroup_barrier(mem_flags::mem_threadgroup);
      }
    }
}

// One SIMD group per output, for products with fewer than eight rows or columns.
kernel void dots(device const float *a [[buffer(0)]], device const float *b [[buffer(1)]],
                 device float *c [[buffer(3)]], constant shape &s [[buffer(4)]],
                 uint2 at [[threadgroup_position_in_grid]],
                 uint lane [[thread_index_in_simdgroup]]) {
  const uint a_row = FLIP_A ? 1 : s.inner, a_term = FLIP_A ? s.rows : 1;
  const uint b_col = FLIP_B ? s.inner : 1, b_term = FLIP_B ? 1 : s.cols;
  float sum = 0;
  for (uint t = lane; t < s.inner; t += 32)
    sum = fma(a[at.y * a_row + t * a_term], b[at.x * b_col + t * b_term], sum);
  sum = simd_sum(sum);
  if (lane == 0) {
    device float &out = c[at.y * s.cols + at.x];
    out = sum + (ADD ? out : 0);
  }
}

// log(1 + z) for z in [0, 1]. The quotient undoes the rounding of the sum.
static float log_one_plus(float z) {
  const float sum = 1 + z;
  return sum == 1 ? z : precise::log(sum) * (z / (sum - 1));
}

static float2 bend(float v) {
  if (CODE == LOGARITHM) return float2(precise::log(v), 1 / v);
  const float z = precise::exp(-fabs(v)), d = 1 + z;
  if (CODE == SMOOTH)
    return v < 0 ? float2(log_one_plus(z), z / d) : float2(v + log_one_plus(z), 1 / d);
  const float y = v < 0 ? z / d : 1 / d, slope = z / (d * d);
  return CODE == LOGISTIC ? float2(y, slope) : float2(v * y, y + v * slope);
}

// One output per thread. A right operand may repeat down and across.
kernel void items(device const float *x [[buffer(0)]], device const float *y [[buffer(1)]],
                  device const float *z [[buffer(2)]], device float *out [[buffer(3)]],
                  constant shape &s [[buffer(4)]], uint2 at [[thread_position_in_grid]]) {
  const uint i = EDGE ? at.y * s.cols + at.x : at.x;
  float r;
  if (CODE == FILL) r = s.real;
  else if (CODE >= PLUS && CODE <= OVER) {
    const float p = x[SINGLE ? 0 : i];
    const uint j = EDGE ? (s.inner == 1 ? 0 : at.y * s.width) + (at.x < s.width ? at.x : at.x % s.width) : i;
    const float q = y[j];
    r = CODE == PLUS ? p + q : CODE == MINUS ? p - q : CODE == TIMES ? p * q : p / q;
  } else if (CODE == SCALE) r = x[SINGLE ? 0 : i] * s.real;
  else if (CODE == GATE) r = gated(x[SINGLE ? 0 : i], y[i]);
  else if (CODE == GATHER) r = s.real * x[i];
  else if (CODE == GATHER_TIMES) r = s.real * (x[i] * y[i]);
  else if (CODE == GATHER_OVER) r = s.real * (x[i] * (y[i] / z[i]));
  else if (CODE == RESIDUAL) {
    const float term = z[0] * (x[i] - y[i]);
    r = term + term;
  } else if (CODE == RELU) r = rectified(x[i]);
  else if (CODE == EXP) r = precise::exp(x[i]);
  else {
    const float2 both = bend(x[i]);
    device float &slope = out[s.rows * s.cols + i];
    slope = ADD ? slope + both.y : both.y;
    r = both.x;
  }
  out[i] = ADD ? out[i] + r : r;
}

// The four bytes of an item. The outputs can start anywhere, so a vector of
// them is packed.
kernel void unpacks(device const uint *x [[buffer(0)]], device float *out [[buffer(3)]],
                    constant shape &s [[buffer(4)]], uint i [[thread_position_in_grid]]) {
  const float4 r = float4(as_type<uchar4>(x[i])) / s.real;
  device float *to = out + 4 * i;
  const uint left = s.rows * s.cols - 4 * i;
  if (!ADD && left >= 4) *(device packed_float4 *)to = r;
  else for (uint b = 0; b < min(left, 4u); b++) to[b] = ADD ? to[b] + r[b] : r[b];
}

constant uint TEAM = 256;

static float gathered(device const float *x, device const float *y, device const float *z,
                      uint i, uint j) {
  if (CODE == GATHER) return x[i];
  return CODE == GATHER_TIMES ? x[i] * y[i] : x[i] * (y[i] / z[j]);
}

// Sum all copies of an item of a repeated operand. The SIMD groups of a
// threadgroup share the copies. Each lane has an item of its own, so that
// neighbors read along a row, or with SINGLE all lanes share one.
kernel void gathers(device const float *x [[buffer(0)]], device const float *y [[buffer(1)]],
                    device const float *z [[buffer(2)]], device float *out [[buffer(3)]],
                    constant shape &s [[buffer(4)]], threadgroup float *parts [[threadgroup(0)]],
                    uint group [[threadgroup_position_in_grid]], uint lane [[thread_index_in_simdgroup]],
                    uint sg [[simdgroup_index_in_threadgroup]],
                    uint sgs [[simdgroups_per_threadgroup]]) {
  const uint j = SINGLE ? group : group * 32 + lane, slot = SINGLE ? 0 : lane;
  const uint across = s.cols / s.width, copies = s.rows / s.inner * across;
  const uint first = j / s.width * s.cols + j % s.width;
  float sum = 0;
  if (j < s.inner * s.width)
    for (uint t = SINGLE ? sg * 32 + lane : sg; t < copies; t += SINGLE ? sgs * 32 : sgs)
      sum += gathered(x, y, z, first + (across == 1 ? t * s.cols : t / across * s.cols + t % across * s.width), j);
  parts[sg * 32 + slot] = SINGLE ? simd_sum(sum) : sum;
  threadgroup_barrier(mem_flags::mem_threadgroup);
  if (sg == 0 && slot == lane && j < s.inner * s.width) {
    float all = 0;
    for (uint p = 0; p < sgs; p++) all += parts[p * 32 + slot];
    out[j] = s.real * all + (ADD ? out[j] : 0);
  }
}

// Each threadgroup reduces 16 TEAM items. The host repeats this until one
// item is left. Rows counts the items.
kernel void folds(device const float *x [[buffer(0)]], device const float *y [[buffer(1)]],
                  device float *out [[buffer(3)]], constant shape &s [[buffer(4)]],
                  threadgroup float *parts [[threadgroup(0)]],
                  uint j [[threadgroup_position_in_grid]], uint lane [[thread_index_in_threadgroup]],
                  uint sg [[simdgroup_index_in_threadgroup]],
                  uint sgs [[simdgroups_per_threadgroup]]) {
  const uint start = j * 16 * TEAM, end = min(s.rows, start + 16 * TEAM);
  float sum = 0;
  for (uint i = start + lane; i < end; i += TEAM) {
    const float v = CODE == SQUARED ? x[i] - y[i] : x[i];
    sum += CODE == SQUARED ? v * v : v;
  }
  parts[sg] = simd_sum(sum);
  threadgroup_barrier(mem_flags::mem_threadgroup);
  if (lane == 0) {
    float all = 0;
    for (uint p = 0; p < sgs; p++) all += parts[p];
    out[j] = all * s.real + (ADD ? out[j] : 0);
  }
}

// One SIMD group per row, with the steps of row_loss in ../loss.lyr. Out
// holds the slopes and losses one item per row.
kernel void classes(device const float *x [[buffer(0)]], device const uint *labels [[buffer(1)]],
                    device float *losses [[buffer(2)]], device float *out [[buffer(3)]],
                    constant shape &s [[buffer(4)]], uint row [[threadgroup_position_in_grid]],
                    uint lane [[thread_index_in_simdgroup]]) {
  device const float *score = x + row * s.cols;
  device float *slope = out + row * s.cols;
  // An earlier command may have written over the class that the host checked.
  const uint label = min(labels[row], s.cols - 1);
  float top = -INFINITY, rest = 0;
  for (uint j = lane; j < s.cols; j += 32) top = max(top, score[j]);
  top = simd_max(top);
  for (uint j = lane; j < s.cols; j += 32) {
    const float w = j == label ? 0 : precise::exp(score[j] - top);
    slope[j] = w;
    rest += w;
  }
  rest = simd_sum(rest);
  const float gap = top - score[label], sum = rest + precise::exp(-gap);
  const float by = 1 / (float(s.rows) * sum);
  for (uint j = lane; j < s.cols; j += 32) slope[j] = j == label ? -rest * by : slope[j] * by;
  if (lane == 0) losses[row] = gap <= 0 ? (rest <= 1 ? log_one_plus(rest) : precise::log(1 + rest)) : gap + precise::log(sum);
}
