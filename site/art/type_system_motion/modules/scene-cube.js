const C = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1, i >> 1 & 1, i >> 2 & 1]);
kit.scene('cube', {
  init(kit) {
    this.draw = W.scene(kit, this, 'cube', 'cubical',
      '<div class="words" style="left:110px;top:200px;width:800px"><h2 class="line">Cubical<br>次元は変数である</h2><p class="sub">変数を 1 つ足すと，次元が 1 つ上がる</p><p class="code" style="font-size:44px;display:flex"><span style="width:390px">x</span><span>点</span></p><p class="code" style="font-size:44px;display:flex"><span style="width:390px">| i -&gt; …</span><span>線</span></p><p class="code" style="font-size:44px;display:flex"><span style="width:390px">| i j -&gt; …</span><span>面</span></p><p class="code gold" style="font-size:44px;display:flex"><span style="width:390px">| i j k -&gt; …</span><span>立方体</span></p></div>',
      (c, t) => {
        const e = [W.glide(t, 1, 1.7), W.glide(t, 2, 2.7), W.glide(t, 3, 3.8)], turn = W.glide(t, 1.8, 4.2);
        const P0 = W.view(.62 * turn + Math.max(0, t - 2) * .13, .42 * turn, 1370, 545, 440, 5), P = (a, b, d) => P0((a - .5) * e[0], (b - .5) * e[1], (d - .5) * e[2]);
        c.save(); c.globalCompositeOperation = 'lighter';
        const n = 14;
        if (e[1] > 0) for (let i = 1; i < n; i++) for (const d of e[2] > 0 ? [0, 1] : [0]) {
          W.trace(c, [P(i / n, 0, d), P(i / n, 1, d)], W.col('string'), 1.2, .3); W.trace(c, [P(0, i / n, d), P(1, i / n, d)], W.col('accent'), 1.2, .22);
        }
        if (e[2] > 0) for (let i = 1; i < n; i++) for (const s of [0, 1]) {
          W.trace(c, [P(s, i / n, 0), P(s, i / n, 1)], W.col('main'), 1.1, .22); W.trace(c, [P(i / n, s, 0), P(i / n, s, 1)], W.col('main'), 1.1, .16);
        }
        const sweep = W.glide((t - 4) % 2, 0, 1.6);   // a slice of the cube at one value of k
        if (t > 4) for (let i = 0; i <= n; i++) W.trace(c, [P(i / n, 0, sweep), P(i / n, 1, sweep)], W.col('second'), 2, .5);
        c.restore();
        for (let a = 0; a < 8; a++) for (let d = 0; d < 3; d++) if (!C[a][d] && e[d] > 0) {
          const q = C[a].slice(); q[d] = 1; if (C[a].some((v, m) => m !== d && v && e[m] <= 0)) continue;
          W.string(c, [P(...C[a]), P(...q)], W.col(['second', 'string', 'main'][d]), 4.5);
        }
        C.forEach(v => { if (v.some((x, m) => x && e[m] <= 0)) return; const p = P(...v); W.star(c, p[0], p[1], 15 * p[2] + (e[0] < 1 ? 12 * (1 - e[0]) : 0), W.col('second')); });
      }, [-.4, 0, .5, 1, 2, 3]);
  },
  render(t) { this.draw(t); },
});
