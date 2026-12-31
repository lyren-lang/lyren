const N = { a: [470, 540], b: [470, 770], f: [960, 655], r: [1460, 655], e: [[640, 905], [960, 935], [1280, 905]] };
const bend = (p, q, v) => u => { const m = v ? [p[0], q[1]] : [(p[0] + q[0]) / 2, p[1]], w = 1 - u; return [p[0] * w * w + 2 * m[0] * w * u + q[0] * u * u, p[1] * w * w + 2 * m[1] * w * u + q[1] * u * u]; };
const pts = f => Array.from({ length: 41 }, (_, i) => f(i / 40));
kit.scene('sig', {
  init(kit) {
    this.draw = W.scene(kit, this, 'sig', 'types',
      '<div class="words" style="left:110px;top:90px;width:1700px"><h2 class="line">関数の型は effect まで示す</h2><p class="code" style="font-size:50px">work : <span class="blue">string -&gt; u32</span> -&gt; u32 <span class="gold">/ log, alloc, fail oom</span></p></div>' +
      '<p class="tag blue">string</p><p class="tag blue">u32</p><p class="tag">work</p><p class="tag">u32</p><p class="tag gold">log</p><p class="tag gold">alloc</p><p class="tag gold">fail oom</p>',
      (c, t) => {
        const ins = [bend(N.a, N.f), bend(N.b, N.f)], out = bend(N.f, N.r), effs = N.e.map(e => u => [N.f[0] + (e[0] - N.f[0]) * u, N.f[1] + (e[1] - N.f[1]) * (u * u * .5 + u * .5)]);
        const kI = W.glide(t, .3, 1), kO = W.glide(t, 1, 1.6), kE = i => W.glide(t, 2 + i * .5, 2.6 + i * .5);
        ins.forEach(f => W.string(c, pts(f), W.col('string'), 4, kI));
        W.string(c, pts(out), W.col('second'), 4, kO);
        effs.forEach((f, i) => W.string(c, pts(f), W.col('main'), 4, kE(i)));
        const run = (f, col, off, k) => { for (let i = 0; i < 4; i++) { const u = ((t * .5 + i / 4 + off) % 1 + 1) % 1, p = f(u); if (u < k) W.star(c, p[0], p[1], 6, W.col(col), Math.sin(u * Math.PI)); } };
        run(ins[0], 'string', 0, kI); run(ins[1], 'string', .12, kI); run(out, 'second', .05, kO); effs.forEach((f, i) => run(f, 'main', i * .09, kE(i)));
        W.star(c, ...N.a, 20, W.col('string'), W.settle(t, -.2, .4)); W.star(c, ...N.b, 20, W.col('string'), W.settle(t, 0, .6));
        const beat = Math.exp(-((t % 1) * 5));
        for (let i = 0; i < 10; i++) { const P = W.view(t * .5 + i * Math.PI / 10, .4, N.f[0], N.f[1], 78 + beat * 6, 5); W.trace(c, W.line3(P, u => [Math.cos(u * FX.TAU), Math.sin(u * FX.TAU), 0], 48), W.col('accent'), 1.6, .55); }
        W.star(c, ...N.f, 16, W.col('second')); W.star(c, ...N.r, 24, W.col('second'), W.settle(t, 1.5, 2));
        N.e.forEach((e, i) => W.star(c, e[0], e[1], 18, W.col('main'), W.settle(t, 2.5 + i * .5, 3 + i * .5)));
      }, [-.3, .1]);
  },
  render(t) {
    this.draw(t); const g = this.tags, s = W.settle;
    W.put(g[0], N.a[0] - 50, N.a[1], s(t, 0, .5), 1); W.put(g[1], N.b[0] - 50, N.b[1], s(t, 0, .5), 1);
    W.put(g[2], N.f[0], N.f[1] - 118, s(t, .5, 1)); W.put(g[3], N.r[0] + 56, N.r[1], s(t, 1.5, 2), 0);
    N.e.forEach((e, i) => W.put(g[4 + i], e[0] + (i - 1) * 40, e[1] + (i === 1 ? 52 : 0), s(t, 2.5 + i * .5, 3 + i * .5), i === 0 ? 1 : i === 1 ? .5 : 0));
  },
});
