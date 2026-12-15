// 本編の定義から惑星ごとの素材と配置を読み取る。ファイルもセーブも変更しない。
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
import vm from 'node:vm';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const id = process.argv[2];
const read = file => readFileSync(resolve(root, file), 'utf8');
const ctx = vm.createContext({});
for (const file of ['content/worlds.js', 'content/monsters.js', 'content/connections.js',
  'content/gacha.js', 'placements.js', 'engine/world.js']) {
  vm.runInContext(read(file), ctx, { filename: file, timeout: 3000 });
}
const { planets, layout, images, types, sets, common, prices, grades, fee, odds } = vm.runInContext(`({
  planets: PLANETS, layout: PLACEMENTS, images: worldImages, types: FOE_TYPES,
  sets: GACHA_SETS, common: DECOR, prices: DECOR_PRICES, grades: RARITIES,
  fee: GACHA_PRICE, odds: GACHA_ODDS
})`, ctx);

const failures = new Set();
const files = new Set();
const wanted = planets.filter(p => !id || p.id === id);
if (!wanted.length) throw Error('未登録の惑星: ' + id + '。候補: ' + planets.map(p => p.id).join(', '));
const facilityArt = { 'vending-machine': 'vending-machine2', 'piggy-bank': 'piggy-bank-yellow' };
const services = ['clinic', 'signpost', 'piggy-bank', 'vending-machine', 'weapon-a',
  'weapon-b', 'skill-fire', 'skill-water', 'skill-grass', 'sticker-shop'];

// 所持品IDと画像キーは別管理。空のシールだけは描画時に接頭辞が付く。
const used = new Set(images(planets, types).keys());
const owned = new Set();
for (const item of [...common, ...Object.values(sets).flatMap(set => set.exclusive)]) {
  if (owned.has(item.id)) failures.add('所持品ID重複: ' + item.id);
  owned.add(item.id);
  const key = common.includes(item) ? 'decor-' + item.id : item.id;
  if (used.has(key)) failures.add('画像キー重複: ' + key);
  used.add(key);
}
for (const p of wanted) {
  const problems = message => failures.add(p.id + '：' + message);
  const entries = [...layout[p.id].back, ...layout[p.id].front];
  const provisional = p.name.includes('（仮）');
  const kinds = [...new Set(p.enemies.map(e => e.foeType))];
  const applications = entries.filter(e => e.type !== 'foe').map(e => e.type);
  const list = new Map();
  const add = (group, path) => {
    const file = path.split('?')[0];
    const full = resolve(root, file);
    if (!full.startsWith(resolve(root, 'assets') + sep)) return problems('素材パスが不正: ' + file);
    const info = statSync(full, { throwIfNoEntry: false });
    if (!info?.isFile() || !info.size) problems('欠落または空: ' + file);
    list.set(file, group);
    files.add(file);
  };
  for (const [,file] of images([p], types)) add('背景・地面・テープ・敵', 'assets/' + file);
  for (const key of new Set(applications)) add('配置物', 'assets/' + (facilityArt[key] ?? key) + '.png');
  for (const key of ['field', 'battle', 'boss']) add('曲 ' + key, 'assets/audio/' + p.bgm[key] + '.ogg');
  for (const kind of kinds) {
    const sound = types[kind].attackSound;
    if (sound) add('固有音', 'assets/audio/sfx-' + sound + '.mp3');
  }
  const shop = sets[p.gacha];
  if (!shop && (!provisional || p.gacha || applications.some(x => ['vending-machine','sticker-shop'].includes(x)))) {
    problems('ガチャと店の品ぞろえが未設定');
  }
  if (shop) {
    const ids = new Set(shop.items.map(i => i.id));
    if (common.length !== 30 || shop.exclusive.length !== 5 || ids.size !== 35 || shop.items.length !== 35 ||
        ![...common,...shop.exclusive].every(i => ids.has(i.id))) problems('共通30＋専用5の構成を確認');
    for (const grade of grades) {
      if (shop.exclusive.filter(i => i.rarity === grade).length !== 1) problems('専用品の等級: ' + grade);
    }
    for (const item of shop.items) {
      if (!grades.includes(item.rarity) || item.price !== prices[item.rarity]) problems('等級または価格: ' + item.id);
    }
    for (const item of shop.exclusive) {
      if (!Number.isFinite(item.sink) || !((item.scale ?? 1) > 0)) problems('接地・倍率: ' + item.id);
      add('専用 ' + item.rarity, item.img);
    }
  }
  const bosses = p.enemies.filter(e => e.boss);
  console.log('\n' + p.id + ' ' + p.name + ' / ' + p.tiles + '枚 / ' + list.size + 'ファイル（共用配置物込み）');
  console.log('敵 ' + kinds.length + '種 ' + p.enemies.length + '体（ボス' + bosses.length + '体）: ' + kinds.join(', '));
  for (const t of p.tapes) console.log('  ' + t.id + ' ' + t.deg + '° → ' + t.toPlanet + ' / ' + (t.guardId || '門番なし'));
  const missing = services.filter(key => !applications.includes(key));
  if (provisional) console.log('仮世界：流用曲や仮素材を完成扱いしない');
  if (missing.length) console.log('配置の要否を確認: ' + missing.join(', '));
  if (shop) console.log('店・ガチャ ' + shop.items.length + '品: ' + shop.exclusive.map(i => i.rarity + '=' + i.id).join(', '));
  if (id) for (const [file, group] of list) console.log('  ' + group + ' ' + file);
}
console.log('\nガチャ ' + fee + 'G、価格と抽選率: ' + odds.map(([k,v]) => k + ' ' + prices[k] + 'G ' + Math.round(v*100) + '%').join(' / '));
console.log('重複除外後 ' + files.size + 'ファイル。共通UI・シール画像・共通効果音は別途 tools/audit.js で確認。');
for (const message of failures) console.error(message);
if (failures.size) process.exitCode = 1;
