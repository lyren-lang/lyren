const V = [7, 8, 9, 9, 7, 8], X = i => 460 + i * 200;
kit.scene('reject', {
  init(kit) {
    this.draw = W.scene(kit, this, 'reject', 'dependent',
      '<div class="words" style="left:110px;top:90px;width:1700px"><h2 class="line">長さが違えば，型検査で止まる</h2><p class="code reject-ok" style="font-size:52px">six : vec u32 6 := doubled pair one</p></div>' +
      '<div style="position:absolute;left:110px;top:760px;width:1700px" class="reject-err"><p class="code bad" style="font-size:42px">error[E38] Declared result mismatch.\nExpected vec u32 5, found vec u32 6.</p></div>' +
      V.map(v => '<p class="tag" style="font-size:52px">' + v + '</p>').join('') + '<p class="tag bad" style="font-size:64px">×</p>',
      (c, t) => {
        const cut = W.settle(t, 2, 2.4), sh = t > 2 ? Math.sin((t - 2) * 38) * Math.exp(-(t - 2) * 5) * 14 : 0;
        for (let i = 0; i < 6; i++) {
          const k = W.settle(t, i * .12 - .2, .4 + i * .12), last = i === 5, x = X(i) + (last ? sh : 0), y = 540 - (last ? cut * 34 : 0);
          c.strokeStyle = FX.rgba(W.col('main'), k * (last ? 1 - cut : 1) * .8); c.lineWidth = 3; c.beginPath(); c.roundRect(X(i) - 76, 464, 152, 152, 30); c.stroke();
          if (i) W.string(c, [[X(i - 1) + 54, 540], [x - 54, y]], W.col(last && t > 2 ? 'error' : 'accent'), 2.5, k * (last ? 1 - cut : 1));
          c.save(); c.globalAlpha *= k; FX.glow(c, x, y, 130, W.col(last && t > 2 ? 'error' : 'main'), .4); W.ring(c, x, y, 50, W.col(last && t > 2 ? 'error' : 'main'), 4); c.restore();
        }
      }, [-.3, 0]);
    this.sh = this.ground.querySelector('.reject-ok'); this.err = this.ground.querySelector('.reject-err');
  },
  render(t) {
    this.draw(t);
    const bad = t >= 2, cut = W.settle(t, 2, 2.4), sh = bad ? Math.sin((t - 2) * 38) * Math.exp(-(t - 2) * 5) * 14 : 0;
    const s = bad ? 'six : vec u32 5 := doubled pair one' : 'six : vec u32 6 := doubled pair one';
    if (this.sh.textContent !== s) this.sh.textContent = s;
    this.sh.style.color = bad ? 'var(--error)' : 'var(--second)';
    V.forEach((v, i) => W.put(this.tags[i], X(i) + (i === 5 ? sh : 0), 540 - (i === 5 ? cut * 34 : 0), W.settle(t, i * .12 - .2, .4 + i * .12)));
    this.tags[5].style.color = bad ? 'var(--error)' : '';
    W.put(this.tags[6], X(5) + 100, 460, cut);
    W.reveal(this.err, t, 2.5);
  },
});
