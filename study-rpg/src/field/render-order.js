// 足元の高さを描画の基準にする。補正値はマス数ではなく描画用ピクセル。
export function fieldDepth(footY, sortOrder = 0) {
  return footY + sortOrder;
}

export function actorLayersAt(footY) {
  return { shadow: footY + .25, body: footY + .5 };
}
