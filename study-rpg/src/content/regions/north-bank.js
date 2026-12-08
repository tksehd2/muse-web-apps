import { placeResident } from '../residents.js';

export const northBank = {
  id: 'north-bank', bounds: { left: 9, top: -13, right: 26, bottom: -5 },
  ground(x, y) {
    if (x >= 20) return 'water';
    if (x >= 18) return 'quay';
    if (x <= 11 || y === -12 || y === -7) return 'paving';
    return 'grass';
  },
  houses: [],
  objects: [
    { type: 'tree-gold', x: 13, y: -10 }, { type: 'tree', x: 16, y: -11 },
    { type: 'bench', x: 15, y: -8 }, { type: 'lamp', x: 19, y: -10 },
    { type: 'flowers', x: 10, y: -12 }, { type: 'flowers', x: 14, y: -11 }, { type: 'flowers', x: 17, y: -7 },
  ],
  plantings: [{ x: 231, y: -191, type: 'planter-pink' }, { x: 271, y: -119, type: 'shrub-bed' }],
  residents: [
    placeResident('sign', { id: 'north-sign', name: '運河(うんが)の北広場(きたひろば)', x: 12, y: -9,
      lines: ['ここは運河(うんが)の北広場(きたひろば)。道(みち)を南(みなみ)にもどると、一丁目(いっちょうめ)の家(いえ)が見(み)えてくるよ。'] }),
  ],
};
