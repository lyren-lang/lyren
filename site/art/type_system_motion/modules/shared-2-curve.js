window.W ||= {};
// z1^5 + z2^5 = 1, the curve on the cover of the site (Hanson 1994).
W.curveLines = (() => {
  const pow = (x, y) => { const r = Math.pow(Math.hypot(x, y), .4), a = Math.atan2(y, x) * .4; return [r * Math.cos(a), r * Math.sin(a)]; };
  const at = (k1, k2, u, v) => {
    const [ax, ay] = pow(Math.cos(u) * Math.cosh(v), -(Math.sin(u) * Math.sinh(v))), [bx, by] = pow(Math.sin(u) * Math.cosh(v), Math.cos(u) * Math.sinh(v));
    const p = FX.TAU * k1 / 5, q = FX.TAU * k2 / 5;
    return [ax * Math.cos(p) - ay * Math.sin(p), ax * Math.sin(p) + ay * Math.cos(p), bx * Math.cos(q) - by * Math.sin(q), bx * Math.sin(q) + by * Math.cos(q)];
  };
  const out = [];
  for (let k1 = 0; k1 < 5; k1++) for (let k2 = 0; k2 < 5; k2++) {
    for (let i = 0; i <= 7; i++) { const l = []; for (let j = 0; j <= 14; j++) l.push(at(k1, k2, i / 7 * Math.PI / 2, j / 7 - 1)); out.push({ l, warm: (k1 + k2) % 2 === 0, n: i }); }
    for (let i = 0; i <= 6; i++) { const l = []; for (let j = 0; j <= 14; j++) l.push(at(k1, k2, j / 14 * Math.PI / 2, i / 3 - 1)); out.push({ l, warm: (k1 + k2) % 2 === 0, n: i }); }
  }
  return out;
})();
W.curve = (c, T, cx, cy, s, a, k = 1) => {
  const P = W.view(.4 + T * .16, .42, cx, cy, s, 5), w = .8 + T * .1, cw = Math.cos(w), sw = Math.sin(w);
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const { l, warm, n } of W.curveLines) W.trace(c, l.map(p => P(p[0], p[2], p[1] * cw + p[3] * sw)), W.col(warm ? 'second' : 'string'), n % 3 === 0 ? 1.7 : 1, (n % 3 === 0 ? .34 : .17) * a, k);
  c.restore();
};
// The mark of the site, in its own 80 by 80 box.
W.markStars = [[10, 10, 7], [30, 30, 4], [64, 16, 4.7], [70, 51, 5], [41, 73, 4.6]];
W.markPath = [0, 1, 2, 3, 4, 1, 3];
