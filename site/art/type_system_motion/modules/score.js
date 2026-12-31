kit.score(function (S, T) {
S.tempo(120);
const play = (id, f) => S.scene(T[id], n => {
  const V = Object.values(T), i = Object.keys(T).indexOf(id), a = Math.round(S.toBeat(V[i])), z = Math.round(S.toBeat(V[i + 1]));
  for (let b = Math.max(0, a >> 2); b * 4 < z; b++) { const put = (tr, s, ...r) => b * 4 + s / 4 >= a && b * 4 + s / 4 < z && n(tr, b * 4 + s / 4 - a, ...r);
    f(b, (tr, ins, list, v) => list.forEach(([s, m, d = 1, k = 1]) => put(tr, s, d / 4, m, v * k, ins)),
      (ins, pat, v) => [...pat].forEach((c, s) => c !== '.' && put('drums', s, .25, null, v * (c === 'X' ? 1 : c === 'x' ? .7 : .25), ins)), b - (a >> 2)); }
});
// F sharp minor: i, VI, III, VII
const CH = [[54, 57, 61, 66], [54, 57, 62, 64], [52, 57, 61, 64], [52, 56, 59, 66]], PAD = [[54, 61, 66, 69], [54, 62, 66, 69], [52, 61, 64, 69], [52, 59, 64, 68]], ROOT = [30, 38, 33, 40];
const chords = (p, b, v, pat = [[0, 16]]) => p('keys', 'eguitar', pat.map(([s, d, k]) => [s, CH[b % 4], d, k]), v);
const pad = (p, b, v) => p('pad', 'pad', [[0, PAD[b % 4], 16]], v);
const bass = (p, b, v, busy) => p('bass', 'synbass', (busy ? [[0, 3], [3, 2, .7], [6, 2], [8, 3], [11, 2, .7], [14, 2]] : [[0, 7], [8, 6]]).map(([s, d, k]) => [s, ROOT[b % 4], d, k]), v);
const A = [[0, 6], [6, 4, .7], [10, 6, .8]];
play('open', (b, p) => { chords(p, b, .5); pad(p, b, .4); });
play('levels', (b, p, hit) => { chords(p, b, .5, A); pad(p, b, .4); bass(p, b, .5); hit('hat', '..x...x...x...x.', .22); });
play('sig', (b, p, hit) => { chords(p, b, .45, A); pad(p, b, .36); bass(p, b, .55, 1); hit('punch', 'X...X...X...X...', .7); hit('hat', '..x.o.x...x.o.x.', .3); if (b % 2) hit('snap', '....X.......X...', .4); });
play('vec', (b, p, hit) => { chords(p, b, .45, A); pad(p, b, .36); bass(p, b, .6, 1); hit('punch', 'X...X...X...X...', .85); hit('smack', '....X.......X...', .6); hit('hat', '..x.o.x...x.o.xo', .34); });
play('reject', (b, p, hit, i) => { pad(p, b, .4); if (i === 0) { chords(p, b, .45, A); bass(p, b, .6, 1); hit('punch', 'X...X...X...X...', .85); hit('smack', '....X.......X...', .6); hit('hat', '..x.o.x...x.o.x.', .34); } else { bass(p, b, .5); hit('rim', '....x.......x...', .4); } });
play('path', (b, p, hit) => { chords(p, b, .48); pad(p, b, .42); bass(p, b, .5); hit('kick', 'X.......X.......', .7); hit('rim', '....x.......x.x.', .35); hit('shaker', 'o.x.o.x.o.x.o.x.', .22); });
play('homot', (b, p, hit) => { chords(p, b, .48, A); pad(p, b, .42); bass(p, b, .52); hit('kick', 'X.....X.X.......', .75); hit('snap', '....X.......X...', .45); hit('shaker', 'o.x.o.x.o.x.o.xx', .25); });
play('circle', (b, p, hit) => { chords(p, b, .46, A); pad(p, b, .38); bass(p, b, .56, 1); hit('punch', 'X...X...X...X...', .75); hit('snap', '....X.......X...', .5); hit('hat', '..x...x...x...x.', .3); });
play('cube', (b, p, hit) => { chords(p, b, .46, A); pad(p, b, .38); bass(p, b, .6, 1); hit('punch', 'X...X...X...X...', .85); hit('smack', '....X.......X...', .62); hit('hat', '..x.o.x...x.o.x.', .34); });
play('box', (b, p, hit, i) => { chords(p, b, .46, A); pad(p, b, .4); bass(p, b, .6, 1); hit('punch', i === 3 ? 'X...X...X.X.X.X.' : 'X...X...X...X...', .85); hit('smack', '....X.......X...', .6); hit('hat', '..x.o.x...x.o.x.', .34); });
play('ua', (b, p, hit) => { chords(p, b, .48, A); pad(p, b, .44); p('keys', 'supersaw', [[0, PAD[b % 4], 5], [6, PAD[b % 4], 3, .8], [10, PAD[b % 4], 5, .9]], .22); bass(p, b, .64, 1); hit('punch', 'X...X...X...X...', .92); hit('smack', '....X.......X...', .7); hit('hat', 'o.x.o.x.o.x.o.xo', .36); hit('open', '..x...x...x...x.', .2); });
S.scene(T.end, n => { n('keys', 0, 8, [54, 61, 66], .6, 'eguitar'); n('pad', 0, 7, [54, 61, 66, 69], .45, 'pad'); n('bass', 0, 7, 30, .55, 'sub'); n('drums', 0, .25, null, .8, 'punch'); });
const fx = (id, f) => S.scene(T[id], f);
fx('reject', (n, at) => n('fx', at(2), .5, 49, .5, 'error'));
fx('box', (n, at) => n('fx', at(6), 4, null, .35, 'riser'));
fx('ua', (n, at) => { n('fx', at(0), 1, null, .5, 'impact'); n('fx', at(6), 1, 73, .35, 'success'); });
S.master({ fadeOut: 1.2, loudness: -14, pump: 7 });
});
