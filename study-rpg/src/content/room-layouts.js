// 建物の見た目や個別の宝箱とは独立した、家具と間仕切りのひな形。
export const ROOM_LAYOUTS = [
  {
    furniture: [{ type: 'bed', x: 6, y: 6 }, { type: 'shelf', x: 10, y: 5 }, { type: 'table', x: 10, y: 8 }, { type: 'plant', x: 16, y: 10 }],
    walls: [],
  },
  {
    furniture: [{ type: 'bed', x: 15, y: 6 }, { type: 'shelf', x: 8, y: 5 }, { type: 'table', x: 14, y: 8 }, { type: 'plant', x: 6, y: 11 }, { type: 'bench', x: 8, y: 9 }],
    walls: [{ x: 11, y: 5 }, { x: 11, y: 6 }, { x: 11, y: 7 }],
  },
  {
    furniture: [{ type: 'bed', x: 14, y: 6 }, { type: 'shelf', x: 14, y: 5 }, { type: 'table', x: 8, y: 8 }, { type: 'plant', x: 15, y: 10 }, { type: 'shelf', x: 11, y: 5 }],
    walls: [{ x: 5, y: 7 }, { x: 6, y: 7 }, { x: 7, y: 7 }, { x: 12, y: 8 }, { x: 13, y: 8 }],
  },
  {
    theme: 'shop', bounds: { left: 2, right: 21, top: 5, bottom: 13 },
    furniture: [{ type: 'plant', x: 2, y: 11 }, { type: 'plant', x: 20, y: 11 }],
    walls: [],
  },
  {
    theme: 'home', bounds: { left: 8, top: 5, right: 15, bottom: 13 },
    furniture: [{ type: 'bed', x: 13, y: 7 }, { type: 'plant', x: 14, y: 11 }],
    walls: [],
  },
];
