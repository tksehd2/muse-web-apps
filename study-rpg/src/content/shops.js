// 店ごとの外見は担当と男女だけを指定する。在庫と区画の位置は共通。
export const SHOP_ROLES = Object.freeze({
  head: { label: 'ぼうし', type: 'gear', x: 4, y: 7, ink: 0x9a7956, light: 0xe5bf8a,
    wares: ['gear-cap', 'gear-band'] },
  body: { label: 'ふく', type: 'gear', x: 8, y: 7, ink: 0xaf725b, light: 0xffc596,
    wares: ['gear-vest', 'gear-raincoat'] },
  weapon: { label: 'ぶき', type: 'gear', x: 6, y: 11, ink: 0x9a5d51, light: 0xe5b495,
    wares: ['gear-sword', 'gear-keen-sword', 'gear-fire-rod'] },
  english: { label: 'えいごの わざ', type: 'skill', x: 14, y: 7, ink: 0x577d9a, light: 0xa8d4f2,
    wares: ['skill-wave', 'skill-tide'] },
  math: { label: 'さんすうの わざ', type: 'skill', x: 18, y: 7, ink: 0x696b9d, light: 0xc5c0ec,
    wares: ['skill-spark', 'skill-heal', 'skill-sun'] },
  japanese: { label: 'こくごの わざ', type: 'skill', x: 16, y: 11, ink: 0x946884, light: 0xe9b2c7,
    wares: ['skill-petal', 'skill-bloom'] },
});

export function makeShop(id, staff) {
  const furniture = [], targets = [];
  for (const [role, { x, y }] of Object.entries(SHOP_ROLES)) {
    const appearance = staff[role] === 'female' ? 'female' : 'male';
    furniture.push({ type: 'shop-merchant', x, y: y - 1, frame: `${role}-${appearance}` });
    furniture.push({ type: 'shop-stand', x, y, width: 3, role });
    targets.push({ id: `${id}-merchant-${role}`, kind: 'merchant', role, x, y,
      trigger: 'front', requiresFacing: 'up', frontWidth: 3, markerHeight: 14 });
  }
  return { furniture, targets };
}
