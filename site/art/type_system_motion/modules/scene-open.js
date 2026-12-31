kit.scene('open', {
  init(kit) {
    this.draw = W.scene(kit, this, 'open', 'types',
      '<div class="words" style="left:110px;top:400px;width:820px"><h1 class="line" style="font-size:104px">Lyren の<br>型システム</h1><p class="sub">依存型・HoTT・Cubical</p></div>',
      (c, t) => W.curve(c, t + 2, 1340, 550, 305, 1.25, W.glide(t, -1.2, .8) * .4 + .6), [-1, -1]);
  },
  render(t) { this.draw(t); },
});
