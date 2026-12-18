// 1件で往復分を定義。各端の id は全体で一意、deg はその惑星での角度。
// placements.js でボスの gate に端の id を指定すると、その方向だけ撃破が必要になる。
const CONNECTIONS = [
  {
    tex: 'tape-pink2',
    a: { id: 'tape-north', planet: 'ichichome', deg: 95 },
    b: { id: 'tape-south', planet: 'north-bank', deg: 95 },
  },
  {
    tex: 'tape-sky2',
    a: { id: 'tape-village', planet: 'north-bank', deg: 275 },
    b: { id: 'tape-school', planet: 'village', deg: 95 },
  },
  {
    tex: 'tape-clouds',
    a: { id: 'tape-clouds', planet: 'village', deg: 215 },
    b: { id: 'tape-from-clouds', planet: 'clouds', deg: 95 },
  },
  {
    tex: 'tape-sea',
    a: { id: 'tape-sea', planet: 'village', deg: 335 },
    b: { id: 'tape-from-sea', planet: 'sea', deg: 95 },
  },
  {
    tex: 'tape-plane',
    a: { id: 'tape-plane', planet: 'clouds', deg: 335 },
    b: { id: 'tape-from-plane', planet: 'plane', deg: 95 },
  },
  {
    tex: 'tape-rocket',
    a: { id: 'tape-rocket', planet: 'clouds', deg: 215 },
    b: { id: 'tape-from-rocket', planet: 'rocket', deg: 95 },
  },
  {
    tex:'tape-palace',
    a:{id:'tape-palace',planet:'sea',deg:335},
    b:{id:'tape-from-palace',planet:'palace',deg:95},
  },
  {
    tex:'tape-submarine',
    a:{id:'tape-submarine',planet:'sea',deg:215},
    b:{id:'tape-from-submarine',planet:'submarine',deg:95},
  },
];
