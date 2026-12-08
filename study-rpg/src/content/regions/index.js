import { ichichome } from './ichichome.js';
import { northBank } from './north-bank.js';

// 隣接する区画は同じ屋外座標を使い、画面を切り替えずに歩いて移動する。
export const OUTDOOR_AREAS = Object.freeze([ichichome, northBank]);
