kit.scene('levels', {
  init(kit) {
    this.draw = W.scene(kit, this, 'levels', 'types',
      '<div class="words" style="left:110px;top:270px;width:800px"><h2 class="line">型も値である</h2><p class="sub">だから，型にも型がある</p><p class="code" style="font-size:46px">7      : u32</p><p class="code blue" style="font-size:46px">u32    : type 0</p><p class="code gold" style="font-size:46px">type 0 : type 1</p></div>',
      (c, t) => {
        const cx = 1360, cy = 540, zoom = 1.75 - .75 * W.glide(t, .2, 3);
        const shells = [['second', 120, .25, 9], ['string', 250, 1, 14], ['main', 400, 2, 20]];
        shells.forEach(([col, r, t0, n], s) => {
          const k = W.settle(t, t0, t0 + .9); if (k <= 0) return;
          for (let i = 0; i < n; i++) {
            const P = W.view(t * (.32 - s * .09) + i * Math.PI / n, .35 + s * .12, cx, cy, r * zoom * (.7 + .3 * k), 5);
            W.trace(c, W.line3(P, u => [Math.cos(u * FX.TAU), Math.sin(u * FX.TAU), 0], 64), W.col(col), 1.5, .3 * k, k);
          }
          const P = W.view(t * .5 + s, .35 + s * .12, cx, cy, r * zoom, 5);
          W.string(c, W.line3(P, u => [Math.cos(u * FX.TAU), 0, Math.sin(u * FX.TAU)], 80), W.col(col), 3, k);
        });
        W.star(c, cx, cy, 20 * zoom ** .5, W.col('second'));
      }, [-.3, 0, .25, 1, 2]);
  },
  render(t) { this.draw(t); },
});
