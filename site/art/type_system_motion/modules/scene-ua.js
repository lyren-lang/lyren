const L = 340, R = 1580, Y = 610;
// The cross-section goes from a circle at light to a square at flag.
const rim = (u, k, t) => { const a = u * FX.TAU + t * .25 * (1 - k), q = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), r = 1 - k + k * .86 / q; return [Math.cos(a) * r, Math.sin(a) * r]; };
const place = (s, y, z, m = 0) => { const n = 1 - .38 * Math.sin(s * Math.PI); return [L + (R - L) * s + z * 58, Y - y * 185 * n + m]; };
kit.scene('ua', {
  init(kit) {
    this.draw = W.scene(kit, this, 'ua', 'cubical',
      '<div class="words" style="left:110px;top:80px;width:1700px;gap:18px"><h2 class="line">Univalence：同値な型は等しい</h2><p class="sub">ua は同値からパスを作り，transport は値をそのパスで運ぶ</p></div>' +
      '<div class="words" style="left:110px;top:880px;width:1700px;gap:10px"><p class="code" style="font-size:42px">same_types : light = flag</p><p class="code gold" style="font-size:42px">transport same_types on = yes := refl</p></div>' +
      '<p class="tag">on</p><p class="tag pale">off</p><p class="tag">yes</p><p class="tag pale">no</p><p class="tag blue" style="font-size:44px">light</p><p class="tag blue" style="font-size:44px">flag</p>',
      (c, t) => {
        const k = W.glide(t, .2, 2);
        c.save(); c.globalCompositeOperation = 'lighter';
        const sec = s => W.sample(u => { const [z, y] = rim(u, s, t); return place(s, y, z); }, 72);
        for (let i = 1; i < 46; i++) { const s = i / 46; if (s < k) W.trace(c, sec(s), FX.mixHex(W.col('string'), W.col('main'), s), 1.3, .3 + .2 * Math.sin(i * .5 - t * 5)); }
        for (let j = 0; j < 32; j++) W.trace(c, W.sample(s => { const [z, y] = rim(j / 32, s, t); return place(s, y, z); }, 48), W.col('accent'), 1.1, .26, k);
        c.restore();
        W.string(c, sec(0), W.col('string'), 4.5); W.string(c, sec(1), W.col('main'), 4.5, W.settle(t, .2, 1));
        const m = W.glide(t, 4, 6), no = W.settle(t, .5, 1);
        const on = place(0, .42, 0), off = place(0, -.42, 0), yes = place(1, .42, 0), nn = place(1, -.42, 0), p = place(m, .42, 0);
        W.star(c, ...off, 15, W.col('accent')); W.star(c, ...nn, 15, W.col('accent'), no);
        W.ring(c, ...yes, 24, W.col('main'), 3, no * .9); W.ring(c, ...on, 24, W.col('second'), 3, .5);
        W.trace(c, W.sample(u => place(u * m, .42, 0), 40), W.col('second'), 5, .8);
        W.star(c, p[0], p[1], 24, FX.mixHex(W.col('second'), W.col('main'), m));
        if (t > 6) W.ring(c, ...yes, 24 + W.settle(t, 6, 7.4) * 150, W.col('main'), 4, .8 * (1 - W.settle(t, 6, 7.4)));
      }, [-.3, 0, 1.5, 4]);
  },
  render(t) {
    this.draw(t); const g = this.tags, s = W.settle(t, .5, 1), a = place(0, .42, 0), b = place(0, -.42, 0), c = place(1, .42, 0), d = place(1, -.42, 0);
    W.put(g[0], a[0] - 95, a[1], 1, 1); W.put(g[1], b[0] - 95, b[1], 1, 1); W.put(g[2], c[0] + 95, c[1], s, 0); W.put(g[3], d[0] + 95, d[1], s, 0);
    W.put(g[4], L, Y - 232, 1); W.put(g[5], R, Y - 232, s);
  },
});
