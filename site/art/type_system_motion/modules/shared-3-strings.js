window.W ||= {};
// Paths from x to y in the plane of the picture; h moves the string from p (0) to q (1).
W.ends = [[950, 640], [1720, 400]];
W.between = (u, h, t = 0) => {
  const [a, b] = W.ends, s = Math.sin(u * Math.PI), y = a[1] + (b[1] - a[1]) * u;
  return [a[0] + (b[0] - a[0]) * u + s * (h - .5) * 120, y - s * (230 - h * 480) + Math.sin(u * FX.TAU) * 60 * (1 - h) + Math.sin(t * 1.6 + u * 5) * 5 * s];
};
W.sample = (f, n = 60) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
