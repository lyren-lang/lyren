kit.scene('end', {
  init(kit) {
    this.draw = W.scene(kit, this, 'end', 'types',
      '<div class="words" style="left:960px;top:445px;width:800px"><p class="mark-name">Lyren</p></div>',
      (c, t) => {
        W.curve(c, t + 30, 960, 540, 560, .32);
        const s = 5.2, x0 = 420, y0 = 330, at = i => [x0 + W.markStars[i][0] * s, y0 + W.markStars[i][1] * s];
        W.string(c, W.markPath.map(at), W.col('second'), 6, W.glide(t, -.2, 1.6));
        W.markStars.forEach((m, i) => W.star(c, ...at(i), m[2] * s * .8, W.col(i ? 'second' : 'main'), W.settle(t, i * .25 - .3, .4 + i * .25)));
      }, [.5]);
  },
  render(t) { this.draw(t); },
});
