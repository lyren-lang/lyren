window.W ||= {};
W.beat = 60 / 120;
W.plan = { v: 1,
  palette: ['ground', 'main', 'second', 'accent', 'string', 'error', 'types', 'dependent', 'homotopy', 'cubical'],
  scenes: [
    ['open', '曲面'], ['levels', '型の輪'], ['sig', '関数 work'], ['vec', 'ベクタの列'], ['reject', '6 個の要素'], ['path', 'パス'],
    ['homot', 'パスの面'], ['circle', 'circle の輪'], ['cube', '立方体'], ['box', 'ボックス'], ['ua', '型の間の筒'], ['end', 'ロゴの星座'],
  ].map(([id, label]) => ({ id, set: id, note: label, cam: { zoom: 1 },
    things: [{ id: 'hero', label, kind: 'figure', at: [960, 540, 1920, 1080], color: 'main', depth: 0 }] })) };
