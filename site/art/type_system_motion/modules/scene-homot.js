kit.scene('homot', {
  init(kit) {
    this.draw = W.scene(kit, this, 'homot', 'homotopy',
      '<div class="words" style="left:110px;top:310px;width:790px"><h2 class="line">パスの間にも<br>パスがある</h2><p class="sub">p = q の証明は，<br>p を q へ動かす面になる</p><p class="code gold" style="font-size:46px">s : p = q</p></div>' +
      '<p class="tag">x</p><p class="tag">y</p><p class="tag">p</p><p class="tag blue">q</p>',
      (c, t) => {
        const k = W.glide(t, .5, 2.6), n = 44;
        W.string(c, W.sample(u => W.between(u, 0, t)), W.col('second'), 5); W.string(c, W.sample(u => W.between(u, 1, t)), W.col('string'), 5, W.glide(t, -.3, .5));
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let j = 1; j < n; j++) if (j / n <= k) W.trace(c, W.sample(u => W.between(u, j / n, t)), FX.mixHex(W.col('second'), W.col('string'), j / n), 1.4, .34 + .12 * Math.sin(j * .7 - t * 4));
        for (let j = 1; j < 16; j++) W.trace(c, W.sample(h => W.between(j / 16, h * k, t), 24), W.col('accent'), 1.1, .2);
        c.restore();
        if (k > 0) W.string(c, W.sample(u => W.between(u, k, t)), W.col('main'), 5, 1, 1 - W.settle(t, 2.8, 3.6) * .6);
        W.ends.forEach(e => W.star(c, e[0], e[1], 20, W.col('second')));
      }, [-.3, 0, .5]);
  },
  render(t) {
    this.draw(t); const g = this.tags;
    W.put(g[0], W.ends[0][0] - 10, W.ends[0][1] + 62, 1); W.put(g[1], W.ends[1][0] + 50, W.ends[1][1], 1);
    const p = W.between(.42, 0, t), q = W.between(.55, 1, t);
    W.put(g[2], p[0] - 20, p[1] - 52, 1); W.put(g[3], q[0] + 20, q[1] + 60, W.settle(t, 0, .5));
  },
});
