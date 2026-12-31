const X = n => 1000 + n * 128, Y = j => 800 - j * 92;
kit.scene('vec', {
  init(kit) {
    this.draw = W.scene(kit, this, 'vec', 'dependent',
      '<div class="words" style="left:110px;top:190px;width:800px"><h2 class="line">依存型<br>型が値に依存する</h2><p class="sub">vec u32 n の n は，要素の数</p><p class="code">nil  : vec a 0</p><p class="code gold">cons {n : nat} (a, vec a n)\n     : vec a (n + 1)</p></div>' +
      [0, 1, 2, 3, 4, 5, 6].map(n => '<p class="tag">' + n + '</p>').join('') + '<p class="tag pale">n : nat</p>',
      (c, t) => {
        W.string(c, [[X(0) - 40, 850], [X(6) + 40, 850]], W.col('accent'), 3, W.glide(t, -.4, .6));
        const focus = Math.min(6, Math.max(0, Math.floor((t - .5) / .5)));
        for (let n = 0; n <= 6; n++) {
          const t0 = .5 + n * .5, k = W.settle(t, t0 - .3, t0 + .3), hot = n === focus && t >= .5 ? 1 : 0;
          W.trace(c, [[X(n), 850], [X(n), Y(Math.max(n, .4)) + 30]], W.col('main'), 2, (.25 + hot * .5) * k, k);
          c.strokeStyle = FX.rgba(W.col('main'), (.18 + hot * .55) * k); c.lineWidth = 2; c.beginPath(); c.roundRect(X(n) - 46, Y(Math.max(n, 1)) + 44, 92, Math.max(n, 1) * 92 + 6, 46); c.stroke();
          for (let j = 0; j < n; j++) {
            const q = W.settle(t, t0 + j * .05, t0 + .4 + j * .05), from = X(n - 1), up = j === n - 1;
            const x = up ? X(n) : from + (X(n) - from) * q, y = up ? Y(j + 1) + 92 - 140 * (1 - q) : Y(j + 1) + 92;
            W.star(c, x, y, 17, W.col(up ? 'main' : 'second'), q);
          }
          W.star(c, X(n), 850, 9, W.col('accent'), W.settle(t, n * .08 - .2, .3 + n * .08));
        }
      }, [-.4, 0, .5, 1]);
  },
  render(t) {
    this.draw(t);
    for (let n = 0; n <= 6; n++) W.put(this.tags[n], X(n), 898, W.settle(t, n * .08 - .2, .3 + n * .08));
    W.put(this.tags[7], X(3), 962, W.settle(t, .3, .8));
  },
});
