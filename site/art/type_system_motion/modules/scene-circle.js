const view = t => W.view(-.35 + t * .06, .62, 1380, 545, 385, 5);
const at = u => [Math.sin(u * FX.TAU), 0, -Math.cos(u * FX.TAU)];
const pos = t => t < 4 ? W.glide(t, 0, 2.6) : 1 - W.glide(t, 4, 7);
kit.scene('circle', {
  init(kit) {
    this.draw = W.scene(kit, this, 'circle', 'homotopy',
      '<div class="words" style="left:110px;top:150px;width:800px"><h2 class="line">HoTT<br>型は空間である</h2><p class="sub">点とパスを並べて，型を定義できる</p><p class="code">circle : type 0 := (\n  | base\n  | loop : base = base\n)</p><p class="code blue">other_way : base = base :=\n  | i -&gt; loop (¬i)</p></div>' +
      '<p class="tag">base</p><p class="tag gold">loop</p>',
      (c, t) => {
        const P = view(t), k = W.glide(t, 0, 2.6), u0 = pos(t), back = t >= 4, col = W.col(back ? 'string' : 'main');
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let j = 0; j < 40; j++) {
          const a = j / 40 * FX.TAU;
          W.trace(c, W.line3(P, u => { const b = a + u * FX.TAU + t * .5, r = 1 + .2 * Math.cos(b); return [Math.sin(u * FX.TAU) * r, .2 * Math.sin(b), -Math.cos(u * FX.TAU) * r]; }, 90), W.col(j % 3 ? 'accent' : 'string'), 1.1, .24, Math.max(.001, k));
        }
        c.restore();
        W.string(c, W.line3(P, at, 100), W.col('main'), 6, k);
        const tail = Array.from({ length: 24 }, (_, i) => P(...at(pos(t - i * .018)))); W.trace(c, tail, col, 12, .5);
        const b = P(...at(0)), p = P(...at(u0));
        W.star(c, b[0], b[1], 24, W.col('second')); if (t > .1) W.star(c, p[0], p[1], 20, col);
      }, [-.3, 0, .5, 3.5]);
  },
  render(t) {
    this.draw(t); const P = view(t), b = P(0, 0, -1), l = P(0, 0, 1);
    W.put(this.tags[0], b[0], b[1] + 96, W.settle(t, -.2, .3)); W.put(this.tags[1], l[0], l[1] - 92, W.settle(t, 2, 2.5));
  },
});
