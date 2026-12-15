import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join, sep } from 'node:path';
import { chromium } from 'playwright';
import { inventory, checkAssets } from './audit.js';
import { inspectMotion, captureLap } from './visual.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'tools/results');
mkdirSync(output, { recursive: true });
const save = (name, data) => {
  assert.ok(!/[\\/]/.test(name), '画像名に区切りを含められません');
  writeFileSync(join(output, name + '.png'), data);
};
const errors = [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const url = 'http://study-rpg.test/index.html';

async function openGame() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(18000);
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('console', m => {
    if (m.type() === 'error' || /missing texture|texture key already in use/i.test(m.text())) errors.push(m.text());
  });
  // 専用のブラウザコンテキストで配信を代替。既存のセーブや外部ネットワークは使用しない。
  await page.route('**/*', route => {
    const req = new URL(route.request().url());
    const file = resolve(root, decodeURIComponent(req.pathname.slice(1)));
    if (req.href === 'https://cdn.jsdelivr.net/npm/phaser@3.60.0/dist/phaser.min.js') {
      return route.fulfill({ path: join(root,'tools/node_modules/phaser/dist/phaser.min.js') });
    }
    if (req.origin !== new URL(url).origin || !file.startsWith(resolve(root)+sep) || !existsSync(file)) {
      errors.push('参照先がありません: ' + req.href);
      return route.abort();
    }
    return route.fulfill({ path: file });
  });
  await page.goto(url);
  return page;
}

const cmd = (p, key) => p.locator('[data-cmd="' + key + '"]');
const worldReady = p => p.waitForFunction(() => window.__game?.phase === 'world' && !traveling);
async function resume(p) {
  await p.reload();
  await cmd(p,'start-adventure').click();
  await worldReady(p);
}
async function jump(p, id) {
  await cmd(p,'open-menu').click();
  await cmd(p,'debug').click();
  await p.locator('[data-cmd="debug-jump"][data-arg="' + id + '"]').click();
  await worldReady(p);
  assert.deepEqual(await p.evaluate(() => [state.planet, SCENE.regionId, readSave(localStorage).planet]), [id,id,id]);
}
async function position(p, s) {
  await p.evaluate(s => {
    state.s = s;
    targetCache.t = -Infinity;
    lastTargetShown = undefined;
    refreshWorld();
  }, s);
  await p.waitForFunction(() => SCENE.rs === state.s);
}

// フィールド上の全操作対象を中心点で確認する。移動中の重なりは別途撮影して確認する。
async function checkInteractions(p, world) {
  const result = await p.evaluate(() => {
    const planet = PLANET_BY_ID[state.planet];
    const local = foesByPlanet[planet.id];
    const saved = local.map(f => [f.s, f.hidden]);
    const origin = state.s;
    const failures = [];
    const probe = (s, id) => {
      state.s = s;
      const target = currentTarget();
      if (target?.id !== id) failures.push([id, target?.id]);
    };
    try {
      for (const f of local) { f.s = f.homeS; f.hidden = false; }
      for (const t of planet.tapes) probe(t.s, t.guardId ?? t.id);
      for (const f of local) probe(f.s, f.id);
      for (const t of fieldTargets[planet.id]) probe(t.s, t.id);
      for (const f of local) if (f.boss) f.hidden = true;
      for (const t of planet.tapes) probe(t.s, t.id);
    } finally {
      local.forEach((f, i) => { [f.s, f.hidden] = saved[i]; });
      state.s = origin;
      targetCache.t = -Infinity;
    }
    return failures;
  });
  assert.deepEqual(result, [], world.id + ': 中心点で別の対象が選ばれました ' + JSON.stringify(result));
}

async function checkGate(p, world, gate) {
  await jump(p, world.id);
  const probes = await p.evaluate(id => {
    const tape = PLANET_BY_ID[state.planet].tapes.find(t => t.id === id);
    const max = TARGET_RANGE.tape*TILEPX;
    const start = state.s;
    let count = 0;
    for (let dx=-Math.floor(max); dx<=max; dx++) {
      state.s = wrapS(tape.s + dx);
      if (currentTarget()?.id !== tape.guardId) throw Error(id + ': 未撃破で通過可能 ' + dx);
      count++;
    }
    state.s = start;
    return count;
  }, gate.id);
  await position(p, gate.s);
  await p.getByRole('button', { name:'戦う', exact:true }).waitFor();
  await p.waitForTimeout(250);
  save(gate.id + '-撃破前', await p.screenshot());
  await cmd(p, 'interact').click();
  await p.waitForFunction(() => phase === 'battle');
  assert.equal(await p.evaluate(() => battle.foe.id), gate.guardId);
  // 戦闘の最終ターンだけを再現。問題の選択、勝利判定、報酬、保存、移動は本編を通す。
  await p.evaluate(() => { battle.hp = 1; });
  await cmd(p,'skill').first().click();
  const correct = await p.evaluate(() => quiz.options.indexOf(quiz.answer));
  await cmd(p,'answer').nth(correct).click();
  await p.waitForFunction(() => phase === 'result' && resultFlow?.ready);
  await p.getByRole('status').click();
  await worldReady(p);
  assert.equal(await p.evaluate(() => currentTarget()?.id), gate.id);
  await position(p, gate.s);
  await p.getByRole('button', { name:'テープで 移動する' }).waitFor();
  await p.waitForTimeout(420);
  save(gate.id + '-撃破後', await p.screenshot());
  await cmd(p, 'interact').click();
  await p.waitForFunction(dest => state.planet === dest && !traveling, gate.toPlanet);
  assert.equal(await p.evaluate(() => readSave(localStorage).planet), gate.toPlanet);
  await resume(p);
  assert.equal(await p.evaluate(() => state.planet), gate.toPlanet);
  assert.ok(await p.evaluate(id => foeById.get(id).hidden, gate.guardId));
  const reverse = await p.evaluate(() => currentTarget()?.toPlanet);
  assert.equal(reverse, world.id);
  await cmd(p, 'interact').click();
  await p.waitForFunction(dest => state.planet === dest && !traveling, world.id);
  await cmd(p,'open-menu').click();
  await cmd(p,'debug').click();
  await cmd(p,'debug-boss-reset').click();
  await cmd(p,'close-menu').click();
  await cmd(p,'close-menu').click();
  assert.equal(await p.evaluate(() => currentTarget()?.id), gate.guardId);
  console.log(gate.id + ': 門番 ' + probes + ' 地点・撃破・往復・再開・再ロック OK');
}

try {
  const page = await openGame();
  const data = await page.evaluate(inventory);
  const assets = checkAssets(data);
  console.log('素材 ' + assets.files + ' 件、読込画像 ' + assets.images + ' 件');
  for (const warning of assets.warnings) console.warn('要確認: ' + warning);
  await cmd(page,'new-character').click();
  await page.locator('input[name="appearance"][value="pencil"]').check();
  await page.locator('input[name="subject"][value="math"]').check();
  await page.getByRole('button',{ name:'ぼうけんを はじめる',exact:true }).click();
  await worldReady(page);
  const start = await page.evaluate(() => state.s);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(s => state.s !== s, start);
  await page.keyboard.up('ArrowRight');
  const { report, sheets } = await page.evaluate(inspectMotion);
  for (const [id, data] of Object.entries(sheets)) save('動作-' + id, Buffer.from(data,'base64'));
  for (const r of report) {
    console.log(r.id, r.frames + 'コマ 関節の最小重なり:', r.minimum);
    assert.ok(r.minimum.every(n => n > 0), r.id + ': 本体から離れるパーツがあります');
  }
  const laps = {};
  for (const w of data.worlds) {
    await jump(page,w.id);
    await checkInteractions(page, w);
    laps[w.id] = await captureLap(page,w.id,save);
  }
  await page.setViewportSize({ width:390, height:780 });
  for (const w of data.worlds) {
    await jump(page,w.id);
    await page.waitForTimeout(260);
    save(w.id + '-縦', await page.screenshot());
    await resume(page);
    assert.equal(await page.evaluate(() => state.planet), w.id);
  }
  await page.setViewportSize({ width:1280, height:800 });
  for (const world of data.worlds) {
    for (const gate of world.tapes.filter(t => t.guardId)) await checkGate(page, world, gate);
  }
  assert.deepEqual(errors, []);
  writeFileSync(join(output,'検証.json'), JSON.stringify({ assets, report, laps, errors }, null, 2));
  console.log('ブラウザ検証完了。全周・縦画面・動作・重なり候補は目視確認が必要です: ' + output);
} finally {
  await browser.close();
}
