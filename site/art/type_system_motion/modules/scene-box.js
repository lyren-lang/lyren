const L = 1090, R = 1650, B = 800, T = 280;
kit.scene('box', {
  init(kit) {
    this.draw = W.scene(kit, this, 'box', 'cubical',
      '<div class="words" style="left:110px;top:240px;width:800px"><h2 class="line">ボックスを閉じて<br>パスをつなぐ</h2><p class="sub">3 辺が決まれば，checker が<br>残りの 1 辺を計算する</p><p class="code">p : x = y\nq : y = z</p><p class="code gold">join p q : x = z</p></div>' +
      '<p class="tag">x</p><p class="tag">y</p><p class="tag">x</p><p class="tag">z</p><p class="tag">p</p><p class="tag blue">q</p><p class="tag pale">refl</p><p class="tag gold">join p q</p>',
      (c, t) => {
        const a = W.glide(t, -.7, .5), b = W.glide(t, .7, 1.4), r = W.glide(t, 1.2, 1.9), h = W.glide(t, 2, 3.8);
        const f = (u, v) => [L + (R - L) * u, B + (T - B) * v - Math.sin(u * Math.PI) * 26 * Math.sin(v * Math.PI + t * 1.2) * (1 - v)];
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let i = 1; i < 40; i++) if (i / 40 <= h) W.trace(c, W.sample(u => f(u, i / 40), 30), FX.mixHex(W.col('second'), W.col('main'), i / 40), 1.4, .32 + .14 * Math.sin(i * .6 - t * 4));
        for (let i = 1; i < 20; i++) W.trace(c, W.sample(v => f(i / 20, v * h), 12), W.col('string'), 1.1, h > 0 ? .2 : 0);
        c.restore();
        c.save(); c.setLineDash([6, 20]); W.trace(c, [[L, T], [R, T]], W.col('main'), 4, .7 * W.settle(t, 1.5, 2)); c.restore();
        W.string(c, W.sample(u => f(u, 0)), W.col('second'), 5, a); W.string(c, [[L, B], [L, T]], W.col('accent'), 4, r); W.string(c, [[R, B], [R, T]], W.col('string'), 5, b);
        if (h > 0) W.string(c, W.sample(u => f(u, h)), W.col('main'), 7);
        W.star(c, L, B, 20, W.col('second')); W.star(c, R, B, 20, W.col('second'), W.settle(t, .4, .8)); W.star(c, L, T, 20, W.col('second'), W.settle(t, 1.6, 2)); W.star(c, R, T, 20, W.col('string'), W.settle(t, 1.2, 1.6));
        if (h >= 1) { const u = (t - 3.8) / 1.4; if (u < 1) W.star(c, L + (R - L) * W.glide(u, 0, 1), T, 22, W.col('main')); }
      }, [-.3, 0, .5, 4]);
  },
  render(t) {
    this.draw(t); const g = this.tags, s = W.settle, M = (L + R) / 2;
    W.put(g[0], L - 56, B, 1); W.put(g[1], R + 56, B, s(t, .4, .8)); W.put(g[2], L - 56, T, s(t, 1.6, 2)); W.put(g[3], R + 56, T, s(t, 1.2, 1.6));
    W.put(g[4], M, B + 66, s(t, .2, .7)); W.put(g[5], R + 56, (T + B) / 2, s(t, 1, 1.5)); W.put(g[6], L - 80, (T + B) / 2, s(t, 1.5, 2)); W.put(g[7], M, T - 62, s(t, 3.8, 4.2));
  },
});
