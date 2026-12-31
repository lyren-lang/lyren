window.W ||= {};
// A perspective view: yaw and pitch in radians, center and scale in film pixels.
W.view = (yaw, pitch, cx, cy, s, dist = 6) => {
  const a = Math.cos(yaw), b = Math.sin(yaw), p = Math.cos(pitch), q = Math.sin(pitch);
  return (x, y, z = 0) => {
    const X = x * a + z * b, Z = z * a - x * b, Y = y * p - Z * q, D = y * q + Z * p, k = dist / (dist + D);
    return [cx + X * s * k, cy - Y * s * k, k];
  };
};
W.glide = (t, a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x < .5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2; };
W.settle = (t, a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return 1 - Math.pow(1 - x, 4); };
// Draws the first k of a polyline.
W.trace = (c, pts, col, w, a = 1, k = 1) => {
  if (k <= 0 || a <= 0 || pts.length < 2) return;
  const n = (pts.length - 1) * Math.min(1, k), m = Math.floor(n), r = n - m;
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i <= m; i++) c.lineTo(pts[i][0], pts[i][1]);
  if (r > 0 && m + 1 < pts.length) c.lineTo(pts[m][0] + (pts[m + 1][0] - pts[m][0]) * r, pts[m][1] + (pts[m + 1][1] - pts[m][1]) * r);
  c.strokeStyle = FX.rgba(col, Math.min(1, a)); c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
};
W.string = (c, pts, col, w, k = 1, a = 1) => { W.trace(c, pts, col, w * 5, .10 * a, k); W.trace(c, pts, col, w * 2.4, .2 * a, k); W.trace(c, pts, col, w, a, k); };
W.line3 = (P, f, n = 60) => { const r = []; for (let i = 0; i <= n; i++) r.push(P(...f(i / n))); return r; };
W.star = (c, x, y, r, col, a = 1) => {
  if (a <= 0 || r <= 0) return;
  c.save(); c.globalAlpha *= Math.min(1, a);
  FX.glow(c, x, y, r * 5.5, col, .5);
  c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, FX.TAU); c.fill();
  c.fillStyle = FX.shade(col, .75); c.beginPath(); c.arc(x - r * .2, y - r * .2, r * .5, 0, FX.TAU); c.fill();
  c.restore();
};
W.ring = (c, x, y, r, col, w, a = 1) => { if (a <= 0) return; c.strokeStyle = FX.rgba(col, Math.min(1, a)); c.lineWidth = w; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, FX.TAU); c.stroke(); };
// A draw in film pixels for a thing that fills the frame.
W.full = draw => (c, o, f) => { c.save(); c.translate(-960, -540); c.globalAlpha *= o.show; draw(c, o.t, f); c.restore(); };
W.sky = (c, d, f) => {
  c.fillStyle = W.col('ground'); c.fillRect(0, 0, f.W, f.H);
  const hue = W.col(d.hue);
  c.drawImage(W.layer('sky-' + d.hue, f, f.W, f.H, g => {
    const r = FX.rng(d.hue.length * 7 + 3);
    g.fillStyle = W.col('ground'); g.fillRect(0, 0, f.W, f.H);
    FX.glow(g, 1330, 520, 1050, hue, .5); FX.glow(g, 1720, 950, 700, hue, .35);
    for (let i = 0; i < 9; i++) FX.glow(g, 900 + r() * 950, 120 + r() * 850, 150 + r() * 260, FX.shade(hue, .25), .1);
    for (let i = 0; i < 520; i++) { const k = r(); g.fillStyle = FX.rgba(W.col(r() > .75 ? 'main' : 'accent'), .08 + k * k * .4); g.beginPath(); g.arc(r() * f.W, r() * f.H, .6 + k * k * 1.5, 0, FX.TAU); g.fill(); }
    g.fillStyle = FX.lin(g, 0, 0, 1050, 0, [0, FX.rgba(W.col('ground'), .75)], [1, FX.rgba(W.col('ground'), 0)]); g.fillRect(0, 0, 1050, f.H);
  }), 0, 0, f.W, f.H);
};
W.after = (c, d, f) => { FX.vignette(c, f, .22); FX.grain(c, f, .03); };
W.reveal = (el, t, t0, d = .5) => { const k = W.settle(t, t0, t0 + d); el.style.opacity = k; el.style.transform = 'translateY(' + (1 - k) * 26 + 'px)'; };
W.put = (el, x, y, a = 1, ax = .5, ay = .5) => { el.style.opacity = a; el.style.transform = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px) translate(' + -ax * 100 + '%,' + -ay * 100 + '%)'; };
// One scene: sky, one drawing, finish, and words with their times.
W.scene = (kit, self, id, hue, html, draw, times) => {
  const ground = kit.h('<div class="ground">' + html + '</div>');
  kit.stage.append(ground);
  const bg = FX.backdrop(kit, { into: ground, flat: 'var(--ground)', label: '夜空' });
  const sky = bg.paint(W.sky), things = W.run(kit, id, bg, { hero: W.full(draw) }), after = bg.paint(W.after);
  const lines = [...ground.querySelectorAll('.words > *')];
  self.ground = ground; self.lines = lines; self.tags = [...ground.querySelectorAll('.tag')];
  return t => { sky({ hue }); things(t); after({ t: 0 }); lines.forEach((el, i) => W.reveal(el, t, times[i] ?? 0)); };
};
