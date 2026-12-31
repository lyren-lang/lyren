const go = t => t < 4 ? W.glide(t, 1, 3.5) : 1 - W.glide(t, 4, 6.5);
const A = 980, B = 1690, Y = 870;
kit.scene('path', {
  init(kit) {
    this.draw = W.scene(kit, this, 'path', 'homotopy',
      '<div class="words" style="left:110px;top:220px;width:790px"><h2 class="line">等しさはパスである</h2><p class="sub">x = y の証明は，x から y への弦．<br>i を 0 から 1 へ動かすとたどれる</p><p class="code">p : x = y</p><p class="code gold">| i -&gt; p i</p><p class="code blue">| i -&gt; p (¬i)</p></div>' +
      '<p class="tag">x</p><p class="tag">y</p><p class="tag pale">0</p><p class="tag pale">1</p><p class="tag gold">i</p>',
      (c, t) => {
        const f = u => W.between(u, 0, t), k = W.glide(t, -.3, 1), i = go(t), p = f(i), back = t > 4, col = W.col(back ? 'string' : 'main');
        for (let j = 1; j <= 6; j++) W.trace(c, W.sample(u => { const q = f(u), s = Math.sin(u * Math.PI); return [q[0], q[1] + j * 9 * s * Math.sin(t * 1.1 + j)]; }), W.col('accent'), 1.2, .3 - j * .035, k);
        W.string(c, W.sample(f), W.col('second'), 5, k);
        W.trace(c, [[A, Y], [B, Y]], W.col('accent'), 4, .8, k); W.trace(c, [[A, Y], [A + (B - A) * i, Y]], col, 7, 1);
        W.trace(c, [[A + (B - A) * i, Y - 20], [p[0], p[1] + 34]], col, 1.5, .35 * W.settle(t, .8, 1.2));
        W.star(c, ...W.ends[0], 20, W.col('second')); W.star(c, ...W.ends[1], 20, W.col('second'), W.settle(t, .5, 1));
        W.star(c, p[0], p[1], 25, col, W.settle(t, .7, 1.1)); W.star(c, A + (B - A) * i, Y, 14, col, W.settle(t, .7, 1.1));
      }, [-.4, 0, .5, 1, 4]);
  },
  render(t) {
    this.draw(t); const g = this.tags, s = W.settle, i = go(t);
    W.put(g[0], W.ends[0][0] - 10, W.ends[0][1] + 62, 1); W.put(g[1], W.ends[1][0] + 50, W.ends[1][1], s(t, .5, 1));
    W.put(g[2], A - 46, Y, s(t, .3, .8)); W.put(g[3], B + 46, Y, s(t, .3, .8)); W.put(g[4], A + (B - A) * i, Y + 54, s(t, .8, 1.2)); g[4].style.color = t > 4 ? 'var(--string)' : '';
  },
});
