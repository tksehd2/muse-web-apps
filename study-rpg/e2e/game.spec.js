import { test, expect } from '@playwright/test';
import { STORAGE_KEY, freshSave, maxHp, TUNING } from '../src/rules.js';
import { HOUSES, streetDoor } from '../src/world.js';

const phase = (page, name) => expect(page.locator('#game')).toHaveAttribute('data-phase', name, { timeout: 8500 });
const button = (page, cmd, arg) => page.locator(`button[data-cmd="${cmd}"]${arg === undefined ? '' : `[data-arg="${arg}"]`}`);
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);

async function open(page, changes = {}) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ key, save }) => {
    if (sessionStorage.getItem('試験開始')) return;
    sessionStorage.setItem('試験開始', '済');
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: STORAGE_KEY, save: { ...freshSave(), ...changes } });
  await page.goto('/');
  await phase(page, 'world');
  return errors;
}

const rival = { x: 12, y: 7, facing: 'right' };
const drop = { x: 16, y: 6, facing: 'right' };

async function start(page) {
  await button(page, 'interact').click();
  await phase(page, 'battle');
  await expect(button(page, 'skill')).toHaveCount(4);
  await expect(page.locator('.dpad')).toHaveCount(0);
}

function resultOf(expr) {
  const [a, op, b, second, c] = expr.trim().split(' ');
  if (op === '×') return Number(a) * Number(b) + Number(c);
  if (second === '÷') return Number(a) + Number(b) / Number(c);
  return op === '＋' ? Number(a) + Number(b) : Number(a) - Number(b);
}

async function answer(page, cmd, isCorrect) {
  const root = cmd === 'guard-answer' ? '#defense-layer' : '#panel';
  const problem = await page.locator(root + ' .question').innerText();
  const answer = String(resultOf(problem));
  const buttons = button(page, cmd);
  const values = await buttons.allTextContents();
  expect(values).toContain(answer);
  await buttons.nth(values.findIndex(choice => (choice === answer) === isCorrect)).click();
  return answer;
}

async function checkFit(page) {
  await expect.poll(() => page.locator('#stage canvas').evaluate(canvas =>
    canvas.width === canvas.clientWidth && canvas.height === canvas.clientHeight),
  ).toBe(true);
  const geometry = await page.evaluate(() => {
    const game = document.querySelector('#game').getBoundingClientRect();
    const stage = document.querySelector('#stage').getBoundingClientRect();
    const canvas = document.querySelector('#stage canvas').getBoundingClientRect();
    const panel = document.querySelector('#panel').getBoundingClientRect();
    const toolbar = document.querySelector('#panel-toolbar').getBoundingClientRect();
    const content = document.querySelector('#panel-content').getBoundingClientRect();
    const landscape = innerWidth > innerHeight;
    const boxes = [...document.querySelectorAll('#panel button')]
      .filter(el => el.getClientRects().length).map(el => el.getBoundingClientRect());
    return {
      gameUsesViewport: game.left === 0 && Math.abs(game.right - innerWidth) < .5 && Math.abs(game.bottom - innerHeight) < .5,
      canvasFillsStage: ['left', 'top', 'right', 'bottom'].every(edge => Math.abs(canvas[edge] - stage[edge]) < .5),
      percent: landscape ? stage.width / (stage.width + panel.width) : stage.height / (stage.height + panel.height),
      wanted: landscape ? .7 : .6,
      correctSide: landscape
        ? Math.abs(stage.right - panel.left) < .5 && Math.abs(stage.top - panel.top) < .5
        : Math.abs(stage.bottom - panel.top) < .5 && Math.abs(stage.left - panel.left) < .5,
      toolbarOnTop: toolbar.top >= panel.top && toolbar.bottom <= content.top,
      allButtonsFit: boxes.every(box => box.height > 0 && box.top >= panel.top && box.bottom <= panel.bottom + .5
        && box.left >= panel.left && box.right <= panel.right + .5),
      scroll: document.documentElement.scrollHeight - innerHeight,
    };
  });
  expect(geometry.gameUsesViewport).toBe(true);
  expect(geometry.canvasFillsStage).toBe(true);
  expect(geometry.percent).toBeCloseTo(geometry.wanted, 2);
  expect(geometry.correctSide).toBe(true);
  expect(geometry.toolbarOnTop).toBe(true);
  expect(geometry.allButtonsFit).toBe(true);
  expect(geometry.scroll).toBeLessThanOrEqual(0);
}

async function scenePaintsCorners(page) {
  await expect.poll(() => page.locator('#stage canvas').evaluate(canvas => {
    const gl = canvas.getContext('2d');
    const points = [[4, 4], [canvas.width - 5, 4], [4, canvas.height - 5], [canvas.width - 5, canvas.height - 5]];
    return points.every(([x, y]) => {
      const [r, g, b, a] = gl.getImageData(x, y, 1, 1).data;
      // 未描画時の下地色ではなく、そのシーンの絵が四隅まであること。
      return a === 255 && (r !== 52 || g !== 86 || b !== 81);
    });
  })).toBe(true);
}

async function checkVerticalSkills(buttons, count) {
  await expect(buttons).toHaveCount(count);
  const boxes = await buttons.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
  const first = boxes[0];
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    expect(box.x).toBeCloseTo(first.x, 1);
    expect(box.width).toBeCloseTo(first.width, 1);
    expect(box.height).toBeGreaterThanOrEqual(24);
    if (i) expect(box.top).toBeGreaterThanOrEqual(boxes[i - 1].bottom);
  }
  return boxes.at(-1);
}

async function checkSquarePad(page) {
  const { pad, available, keys } = await page.locator('.walk-ui').evaluate(area => ({
    pad: area.querySelector('.dpad').getBoundingClientRect().toJSON(),
    available: area.getBoundingClientRect().toJSON(),
    keys: [...area.querySelectorAll('.dpad button')].map(key => key.getBoundingClientRect().toJSON()),
  }));
  const side = Math.min(available.width, available.height);
  expect(pad.width).toBeCloseTo(side, 1);
  expect(pad.height).toBeCloseTo(side, 1);
  expect(keys).toHaveLength(5);
  for (const key of keys) {
    expect(key.width).toBeCloseTo(key.height, 1);
    expect(key.width).toBeCloseTo(keys[0].width, 1);
  }
  return { pad, available };
}

test('十字キーと中央は入る最大の正方形。左右と画面比率を崩さない', async ({ page }, info) => {
  await page.setViewportSize({ width: 1376, height: 1032 });
  const errors = await open(page);
  await checkFit(page);
  const panel = await page.locator('#panel').boundingBox(), { pad: dpad } = await checkSquarePad(page);
  const menu = await page.locator('#panel-toolbar #open-menu').boundingBox();
  expect(panel.y + panel.height - (dpad.y + dpad.height)).toBeLessThanOrEqual(14);
  expect(dpad.x - panel.x).toBeLessThanOrEqual(14);
  expect(panel.x + panel.width - (dpad.x + dpad.width)).toBeLessThanOrEqual(14);
  expect(menu.y - panel.y).toBeLessThanOrEqual(20);
  await expect(page.locator('.walk-ui > *')).toHaveCount(1);
  if (info.project.name === 'desktop-chromium') await page.screenshot({ path: 'test-results/一丁目-正方形十字キー-横.png' });

  await page.setViewportSize({ width: 390, height: 844 });
  await checkFit(page);
  const { pad: portrait, available } = await checkSquarePad(page);
  expect(portrait.left - available.left).toBeCloseTo(available.right - portrait.right, 1);
  await expect(page.locator('.walk-ui > *')).toHaveCount(1);
  if (info.project.name === 'desktop-chromium') await page.screenshot({ path: 'test-results/一丁目-正方形十字キー-縦.png' });
  for (const viewport of [{ width: 320, height: 560 }, { width: 960, height: 320 }]) {
    await page.setViewportSize(viewport);
    await checkFit(page);
    await checkSquarePad(page);
  }
  expect(errors).toEqual([]);
});

test('中央の同じボタンが、相手が近づいたときだけ記号を切り替える', async ({ page }) => {
  const errors = await open(page);
  const action = button(page, 'interact');
  const element = await action.elementHandle();
  await expect(action).toHaveAttribute('data-icon', 'idle');
  await expect(action).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(action).toHaveAttribute('data-icon', 'talk');
  await expect(action.locator('svg circle')).toHaveCount(3);
  await expect(action).toHaveAccessibleName('話す・読む');
  expect(await element.evaluate(el => el === document.querySelector('.interact'))).toBe(true);
  await expect.poll(async () => {
    const save = await stored(page);
    if (save.y !== 8) await page.keyboard.press('ArrowDown');
    return (await stored(page)).y;
  }, { intervals: [150] }).toBe(8);
  await expect(action).toHaveAttribute('data-icon', 'idle');
  await expect(action.locator('svg path')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('縦横とも探索メニューは上に状態と下に四つの全幅ボタン', async ({ page }, info) => {
  await page.setViewportSize({ width: 1376, height: 1032 });
  const errors = await open(page);
  await button(page, 'open-menu').click();
  await phase(page, 'menu');
  async function checkFullMenu() {
    await checkFit(page);
    const boxes = await page.locator('#panel-content').evaluate(content => {
      const bounds = node => node.getBoundingClientRect().toJSON();
      return {
        content: bounds(content),
        headings: [...content.querySelectorAll('.menu-values > span')].map(bounds),
        actions: ['loadout', 'review', 'sound', 'world'].map(cmd => bounds(content.querySelector(`[data-cmd="${cmd}"]`))),
      };
    });
    const { headings, actions } = boxes;
    expect(headings).toHaveLength(3);
    expect(headings[0].top - boxes.content.top).toBeLessThan(42);
    expect(headings.at(-1).bottom).toBeLessThan(actions[0].top);
    expect(actions.at(-1).bottom).toBeCloseTo(boxes.content.bottom, 1);
    for (const group of [headings, actions]) {
      group.forEach((box, index) => {
        expect(box.left).toBeCloseTo(boxes.content.left, 1);
        expect(box.width).toBeCloseTo(boxes.content.width, 1);
        if (index) expect(box.top).toBeGreaterThanOrEqual(group[index - 1].bottom);
      });
    }
    expect(actions.every(box => box.height >= 24)).toBe(true);
  }
  await checkFullMenu();
  if (info.project.name === 'desktop-chromium') {
    await page.screenshot({ path: 'test-results/一丁目-横持ち探索メニュー.png' });
  }

  await page.setViewportSize({ width: 568, height: 320 });
  await checkFullMenu();
  await button(page, 'sound').click();
  await expect(button(page, 'sound')).toHaveText('音：切');
  expect((await stored(page)).muted).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkFullMenu();
  if (info.project.name === 'desktop-chromium') {
    await page.screenshot({ path: 'test-results/一丁目-縦持ち探索メニュー.png' });
  }
  await button(page, 'world').click();
  await phase(page, 'world');
  expect(errors).toEqual([]);
});

test('背の低い縦画面では一列の操作と状態をスクロールなしで切り替える', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  const errors = await open(page);
  await button(page, 'open-menu').click();
  const menuSummary = button(page, 'menu-summary');
  const menuValues = page.locator('.menu-values');
  await expect(menuValues).toBeHidden();
  await expect(menuSummary).toBeVisible();
  await checkFit(page);
  const actions = page.locator('.menu-actions .action');
  await checkVerticalSkills(actions, 4);
  await menuSummary.click();
  await expect(menuValues).toBeVisible();
  await expect(menuValues.locator('span')).toHaveCount(3);
  await expect(button(page, 'loadout')).toBeHidden();
  await expect(menuSummary).toHaveText('操作へ');
  await checkFit(page);
  await menuSummary.click();
  await checkVerticalSkills(actions, 4);
  await button(page, 'world').click();
  await phase(page, 'world');
  expect(errors).toEqual([]);
});

test('わざを一列に並べ、横持ちではわざと回答を右の下端に置く', async ({ page }, info) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = await open(page, rival);
  await start(page);
  await checkFit(page);
  const panel = await page.locator('#panel').boundingBox();
  const last = await checkVerticalSkills(button(page, 'skill'), 4);
  expect(panel.y + panel.height - last.bottom).toBeLessThanOrEqual(14);
  if (info.project.name === 'desktop-chromium') {
    await page.locator('#curtain').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    await page.screenshot({ path: 'test-results/一丁目-横持ちわざ.png' });
  }

  await button(page, 'skill', 'spark').click();
  await phase(page, 'attack-quiz');
  await checkFit(page);
  const attackOptions = await page.locator('#panel .choices').boundingBox();
  expect(panel.y + panel.height - attackOptions.y - attackOptions.height).toBeLessThanOrEqual(55);
  await button(page, 'cancel-quiz').click();

  await page.setViewportSize({ width: 320, height: 560 });
  await checkFit(page);
  await checkVerticalSkills(button(page, 'skill'), 4);
  expect(errors).toEqual([]);
});

test('体力とメニューを操作欄上部に置き、回転しても縦は下・横は右のまま', async ({ page }, info) => {
  const errors = await open(page);
  const toolbar = page.locator('#panel-toolbar');
  const menu = toolbar.getByRole('button', { name: 'メニュー' });
  const hp = toolbar.getByRole('meter', { name: '体力' });
  await expect(page.locator('#stage').getByRole('meter')).toHaveCount(0);
  await expect(hp).toHaveAttribute('aria-valuenow', '32');
  await expect(menu.locator('svg')).toBeVisible();
  const [hpBox, menuBox, toolbarBox] = await Promise.all([hp.boundingBox(), menu.boundingBox(), toolbar.boundingBox()]);
  expect(hpBox.x + hpBox.width).toBeLessThan(menuBox.x);
  expect(menuBox.x + menuBox.width).toBeCloseTo(toolbarBox.x + toolbarBox.width, 1);
  await checkFit(page);
  if (info.project.use.hasTouch) await menu.tap();
  else await menu.click();
  await phase(page, 'menu');
  await expect(hp).toBeVisible();
  await button(page, 'world').click();
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: 640, height: 360 });
  await checkFit(page);
  await menu.click();
  await phase(page, 'menu');
  await checkFit(page);
  await button(page, 'world').click();
  await page.setViewportSize({ width: 360, height: 640 });
  await checkFit(page);
  await scenePaintsCorners(page);
  expect(errors).toEqual([]);
});

test('1376×1032 の横画面で町とバトルを四隅まで描く', async ({ page }, info) => {
  await page.setViewportSize({ width: 1376, height: 1032 });
  // 描画検証中に巡回で離れない、隣で止まる相手を使う。
  const errors = await open(page, drop);
  await checkFit(page);
  await scenePaintsCorners(page);
  if (info.project.name === 'desktop-chromium') await page.screenshot({ path: 'test-results/一丁目-横画面-全面.png' });
  await start(page);
  await checkFit(page);
  await scenePaintsCorners(page);
  if (info.project.name === 'desktop-chromium') {
    await page.locator('#curtain').evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
    await page.screenshot({ path: 'test-results/一丁目-バトル-全面.png' });
  }
  expect(errors).toEqual([]);
});

test('画面が変わってもキャラクターのドットは同じ寸法で描く', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page);
  const canvas = page.locator('#stage canvas');
  const heroSpan = () => canvas.evaluate(el => {
    const { width, height } = el;
    const pixels = el.getContext('2d').getImageData(0, 0, width, height).data;
    let left = width, right = -1;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] !== 242 || pixels[i + 1] !== 174 || pixels[i + 2] !== 82) continue;
      const x = i / 4 % width;
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    return Math.max(0, right - left + 1);
  });
  await expect.poll(heroSpan).toBeGreaterThan(0);
  const portrait = await heroSpan();
  await page.setViewportSize({ width: 1376, height: 1032 });
  await checkFit(page);
  await expect.poll(heroSpan).toBe(portrait);
  expect(errors).toEqual([]);
});

test('新しい住宅と植栽を実際に読み込み、青い屋根の家の玄関を使える', async ({ page }) => {
  const loaded = new Set();
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (response.ok() && path.startsWith('/art/')) loaded.add(path.split('/').at(-1));
  });
  const errors = await open(page, { x: 15, y: 5, facing: 'up' });
  expect([...loaded]).toEqual(expect.arrayContaining([
    'house-detail-0.png', 'house-detail-1.png', 'house-detail-2.png', 'house-detail-3.png',
    'tree-detail.png', 'tree-gold-detail.png', 'planter-pink.png', 'shrub-bed.png', 'tiles.png',
  ]));
  await checkFit(page);
  await scenePaintsCorners(page);
  await expect(button(page, 'interact')).toHaveAccessibleName('家に入る');
  await button(page, 'interact').click();
  await expect(page.locator('#area-name')).toHaveText('青い屋根の家');
  expect((await stored(page)).map).toBe('aoi');
  expect(errors).toEqual([]);
});

test('屋外の区画を同じ画面のまま徒歩で行き来でき、再読み込みでも北広場を保つ', async ({ page }, info) => {
  const errors = await open(page, { x: 10, y: -4, facing: 'up' });
  const canvas = await page.locator('#stage canvas').elementHandle();
  const go = async (key, y) => {
    await expect.poll(async () => {
      if ((await stored(page)).y !== y) await page.keyboard.press(key);
      return (await stored(page)).y;
    }, { intervals: [155] }).toBe(y);
  };
  await go('ArrowUp', -9);
  await expect.poll(async () => {
    if ((await stored(page)).x !== 11) await page.keyboard.press('ArrowRight');
    return (await stored(page)).x;
  }, { intervals: [155] }).toBe(11);
  await phase(page, 'world');
  expect((await stored(page)).map).toBe('street');
  expect(await canvas.evaluate(element => element === document.querySelector('#stage canvas'))).toBe(true);
  await expect(page.locator('#curtain')).not.toHaveClass('transition');
  await expect(button(page, 'interact')).toHaveAccessibleName('話す・読む');
  await expect(page.locator('.walk-ui > *')).toHaveCount(1);
  await checkFit(page);
  if (info.project.name === 'desktop-chromium') {
    await page.waitForTimeout(260);
    await page.screenshot({ path: 'test-results/一丁目-北広場.png' });
  }
  await page.reload();
  await phase(page, 'world');
  expect((await stored(page)).y).toBe(-9);
  await expect(button(page, 'interact')).toHaveAccessibleName('話す・読む');
  await button(page, 'interact').click();
  await expect(page.getByRole('heading', { name: '運河の北広場' })).toBeVisible();
  await button(page, 'talk-next').click();
  await go('ArrowDown', -4);
  expect((await stored(page)).map).toBe('street');
  expect(errors).toEqual([]);
});

test('最初の二歩はカメラを動かさず、遠くへ進むと公園まで追従する', async ({ page }, info) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = await open(page);
  await checkFit(page);
  const view = page.locator('#stage canvas');
  const regionHash = () => view.evaluate(canvas => {
    const data = canvas.getContext('2d').getImageData(14, 14, 58, 62).data;
    return data.reduce((hash, channel) => Math.imul(hash, 31) + channel | 0, 17);
  });
  await expect.poll(async () => {
    if ((await stored(page)).y !== 9) await page.keyboard.press('ArrowDown');
    return (await stored(page)).y;
  }).toBe(9);
  const startingView = await regionHash();
  async function goLeftTo(x) {
    await expect.poll(async () => {
      if ((await stored(page)).x > x) await page.keyboard.press('ArrowLeft');
      return (await stored(page)).x;
    }, { timeout: 6500, intervals: [150] }).toBe(x);
  }
  await goLeftTo(8);
  await page.waitForTimeout(275);
  expect(await regionHash()).toBe(startingView);
  await goLeftTo(7);
  await expect.poll(regionHash).not.toBe(startingView);
  await goLeftTo(-6);
  await page.waitForTimeout(275);
  await page.keyboard.press('ArrowLeft');
  expect((await stored(page)).x).toBe(-6);
  await scenePaintsCorners(page);
  await checkFit(page);
  if (info.project.name === 'desktop-chromium') {
    await page.screenshot({ path: 'test-results/一丁目-西の公園.png' });
  }
  expect(errors).toEqual([]);
});

test('十字キーは短押しで一歩、長押しで連続し、離すと止まる', async ({ page }, info) => {
  const errors = await open(page, { x: 9, y: 9 });
  const right = button(page, 'move', 'right');
  if (info.project.use.hasTouch) await right.tap();
  else await right.click();
  await page.waitForTimeout(380);
  expect((await stored(page)).x).toBe(10);

  const box = await right.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const cdp = info.project.name === 'tablet-chromium' ? await page.context().newCDPSession(page) : null;
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  await expect.poll(async () => (await stored(page)).x).toBeGreaterThanOrEqual(13);
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else await page.mouse.up();
  const after = (await stored(page)).x;
  await page.waitForTimeout(375);
  expect((await stored(page)).x).toBe(after);
  expect(errors).toEqual([]);
});

test('方向キーを長押ししても連続し、メニューに入ると押したままでも止まる', async ({ page }) => {
  const errors = await open(page, { x: 11, y: 9 });
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => (await stored(page)).x).toBeLessThanOrEqual(8);
  await page.keyboard.press('Escape');
  await phase(page, 'menu');
  const x = (await stored(page)).x;
  await page.waitForTimeout(380);
  expect((await stored(page)).x).toBe(x);
  await page.keyboard.up('ArrowLeft');
  await button(page, 'world').click();
  await page.waitForTimeout(380);
  expect((await stored(page)).x).toBe(x);
  expect(errors).toEqual([]);
});

test('メニュー中は止まり、再開すると静止中のプレイヤーを追う。戦闘開始は手動', async ({ page }) => {
  const errors = await open(page, { x: 14, y: 6, facing: 'right' });
  const action = button(page, 'interact');
  await expect(action).not.toHaveAccessibleName('戦う');
  await button(page, 'open-menu').click();
  await phase(page, 'menu');
  await page.waitForTimeout(1770);
  await button(page, 'world').click();
  await expect(action).not.toHaveAccessibleName('戦う');
  await expect(action).toHaveAccessibleName('戦う', { timeout: 5100 });
  await phase(page, 'world');
  expect((await stored(page)).steps).toBe(0);
  await start(page);
  await expect(page.getByRole('heading', { name: 'しずくんとのバトル' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('はっぱまるはプレイヤーが近くにいると、相手が動かなくても逃げる', async ({ page }) => {
  const errors = await open(page, { x: 7, y: 7, facing: 'left' });
  const action = button(page, 'interact');
  await expect(action).toHaveAccessibleName('戦う');
  await expect(action).toHaveAttribute('aria-disabled', 'true', { timeout: 4500 });
  expect((await stored(page)).steps).toBe(0);
  await phase(page, 'world');
  expect(errors).toEqual([]);
});

test('会話を開いている間は案内役が移動せず、閉じてから巡回を始める', async ({ page }) => {
  const errors = await open(page, { x: 10, y: 7, facing: 'up' });
  const action = button(page, 'interact');
  await expect(action).toHaveAccessibleName('話す・読む');
  await action.click();
  await phase(page, 'talk');
  await expect(page.getByRole('heading', { name: 'みちこさん' })).toBeVisible();
  await page.waitForTimeout(2050);
  await page.keyboard.press('Escape');
  await expect(action).toHaveAccessibleName('話す・読む');
  await expect(action).toHaveAttribute('aria-disabled', 'true', { timeout: 4500 });
  expect((await stored(page)).steps).toBe(0);
  expect(errors).toEqual([]);
});

test('アクションは手動、戦闘シーンの切替と攻撃ページでゲームビューを動かさない', async ({ page }, info) => {
  const errors = await open(page, rival);
  const stageBefore = await page.locator('#stage').boundingBox();
  const frameBefore = await page.locator('#canvas-frame').boundingBox();
  await expect(button(page, 'interact')).toHaveAccessibleName('対戦する');
  await expect(button(page, 'interact')).toHaveAttribute('data-icon', 'battle');
  await phase(page, 'world');
  await checkFit(page);
  if (info.project.use.hasTouch) {
    await button(page, 'interact').tap();
    await phase(page, 'battle');
  } else {
    await start(page);
  }
  await expect(page.getByRole('heading', { name: 'リクとの対戦' })).toBeVisible();
  await expect(page.getByText('弱点 ×2')).toHaveCount(1);
  await expect(button(page, 'skill')).toHaveCount(4);
  await expect(button(page, 'open-menu')).toBeHidden();
  await expect(page.locator('#panel-toolbar').getByRole('meter')).toBeVisible();
  await expect(page.getByText('一般攻撃')).toHaveCount(0);
  await checkFit(page);
  if (info.project.name === 'iphone-webkit') {
    await page.locator('#curtain').evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
    await page.screenshot({ path: 'test-results/一丁目-攻撃選択.png' });
  }
  await button(page, 'skill', 'spark').click();
  await phase(page, 'attack-quiz');
  await expect(page.locator('#panel .choice')).toHaveCount(4);
  await expect(page.locator('#defense-layer')).toBeHidden();
  await checkFit(page);
  expect(await page.locator('#stage').boundingBox()).toEqual(stageBefore);
  expect(await page.locator('#canvas-frame').boundingBox()).toEqual(frameBefore);
  await button(page, 'cancel-quiz').click();
  await phase(page, 'battle');
  expect((await stored(page)).hp).toBe(maxHp(1));
  expect((await stored(page)).defense).toBe(0);
  expect(errors).toEqual([]);
});

test('攻撃クイズの不正解は防御抽選せず、被弾してから記録', async ({ page }) => {
  const errors = await open(page, { ...rival, defense: 99 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  const correct = await answer(page, 'answer', false);
  await expect(page.locator('#hp-now')).toHaveText('25 / 32');
  await phase(page, 'battle-note');
  await expect(page.getByText('正解：' + correct)).toBeVisible();
  await expect(page.locator('#defense-layer')).toBeHidden();
  await checkFit(page);
  const save = await stored(page);
  expect(save.defense).toBe(99);
  expect(save.notes).toHaveLength(1);
  await button(page, 'after-note').click();
  await phase(page, 'battle');
  expect(errors).toEqual([]);
});

test('防御クイズはゲームビューだけに現れ、正解で無傷', async ({ page }, info) => {
  const errors = await open(page, { ...rival, defense: 99 });
  const frame = await page.locator('#canvas-frame').boundingBox();
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'defense');
  await expect(page.locator('#stage .choice')).toHaveCount(4);
  await expect(page.locator('#panel .choice')).toHaveCount(0);
  if (await page.evaluate(() => matchMedia('(orientation: landscape)').matches)) {
    const defense = await page.locator('#stage .choices').boundingBox();
    const stage = await page.locator('#stage').boundingBox();
    expect(stage.y + stage.height - defense.y - defense.height).toBeLessThanOrEqual(25);
    expect(defense.x - stage.x).toBeLessThanOrEqual(28);
  }
  await expect(page.locator('#stage').getByRole('progressbar')).toHaveAttribute('aria-valuenow', /\d/);
  await expect(page.locator('#stage').getByText(/あと \d+ 秒/)).toBeVisible();
  expect(await page.locator('#canvas-frame').boundingBox()).toEqual(frame);
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'test-results/一丁目-防御チャンス.png' });
  await answer(page, 'guard-answer', true);
  await phase(page, 'battle');
  await expect(page.locator('#hp-now')).toHaveText('32 / 32');
  expect((await stored(page)).correct.math).toBe(2);
  expect((await stored(page)).defense).toBe(0);
  expect(errors).toEqual([]);
});

test('防御クイズの不正解は被弾してから記録', async ({ page }) => {
  const errors = await open(page, { ...rival, defense: 99 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'defense');
  await answer(page, 'guard-answer', false);
  await phase(page, 'battle-note');
  await expect(page.locator('#hp-now')).toHaveText('25 / 32');
  expect((await stored(page)).notes).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('時間切れは選ばなくても被弾し、未回答として記録', async ({ page }) => {
  await page.clock.install();
  const errors = await open(page, { ...rival, defense: 99 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'defense');
  await page.clock.fastForward(TUNING.defenseTimeMs + 800);
  await phase(page, 'battle-note');
  await expect(page.getByText('自分の答え：未回答')).toBeVisible();
  await expect(page.locator('#hp-now')).toHaveText('25 / 32');
  expect((await stored(page)).notes[0].selected).toBeNull();
  expect(errors).toEqual([]);
});

test('モンスター戦に勝利し、報酬を得て元の場所へ戻る', async ({ page }, info) => {
  const errors = await open(page, drop);
  await start(page);
  await expect(page.getByRole('heading', { name: 'しずくんとのバトル' })).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await button(page, 'skill', 'spark').click();
    await answer(page, 'answer', true);
    if (!i && info.project.name === 'desktop-chromium') {
      await page.waitForTimeout(555);
      await page.screenshot({ path: 'test-results/一丁目-モンスター戦.png' });
    }
    await phase(page, i ? 'result' : 'battle');
  }
  await expect(page.getByRole('heading', { name: '勝利！' })).toBeVisible();
  await button(page, 'finish').click();
  await phase(page, 'world');
  const save = await stored(page);
  expect(save.gold).toBe(6);
  expect(save.exp).toBe(5);
  expect([save.map, save.x, save.y]).toEqual(['street', 16, 6]);
  expect(errors).toEqual([]);
});

test('HPを失うとノートを閉じた後に一丁目へ帰り、記録は残る', async ({ page }) => {
  const errors = await open(page, { ...rival, hp: 4 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', false);
  await phase(page, 'battle-note');
  await expect(page.locator('#hp-now')).toHaveText('0 / 32');
  await button(page, 'after-note').click();
  await phase(page, 'result');
  await button(page, 'finish').click();
  await phase(page, 'world');
  await expect(page.locator('#hp-now')).toHaveText('32 / 32');
  await button(page, 'open-menu').click();
  await button(page, 'review').click();
  await expect(page.getByText('1/1')).toBeVisible();
  expect((await stored(page)).x).toBe(10);
  expect(errors).toEqual([]);
});

for (const house of HOUSES) {
  test(`${house.title}の出入り`, async ({ page }, info) => {
    const { x, y } = streetDoor(house);
    const errors = await open(page, { x, y: y + 1, facing: 'up' });
    await expect(button(page, 'interact')).toHaveAccessibleName('家に入る');
    await expect(button(page, 'interact')).toHaveAttribute('data-icon', 'door');
    await button(page, 'interact').click();
    await expect(page.locator('#area-name')).toHaveText(house.title);
    expect((await stored(page)).map).toBe(house.id);
    await checkFit(page);
    await scenePaintsCorners(page);
    if (house.id === 'asa' && info.project.name === 'desktop-chromium') await page.screenshot({ path: 'test-results/一丁目-家の中.png' });
    await expect(button(page, 'interact')).toHaveAccessibleName('外に出る');
    await expect(button(page, 'interact')).toHaveAttribute('data-icon', 'door');
    await button(page, 'interact').click();
    await expect(page.locator('#area-name')).toHaveText('豊洲一丁目');
    const save = await stored(page);
    expect([save.map, save.x, save.y]).toEqual(['street', x, y + 1]);
    expect(errors).toEqual([]);
  });
}

test('宝箱のゴールドとクールタイムはリロード後に残り、期限後に再取得できる', async ({ page }) => {
  const errors = await open(page, { map: 'asa', x: 15, y: 7, facing: 'up' });
  await expect(button(page, 'interact')).toHaveAccessibleName('宝箱を調べる');
  await expect(button(page, 'interact')).toHaveAttribute('data-icon', 'chest');
  await button(page, 'interact').click();
  expect((await stored(page)).gold).toBe(5);
  await page.reload();
  await phase(page, 'world');
  await button(page, 'interact').click();
  await expect(page.getByText(/からっぽ/)).toBeVisible();
  expect((await stored(page)).gold).toBe(5);
  await page.evaluate(key => {
    const save = JSON.parse(localStorage.getItem(key));
    save.chests.asa = Date.now() - 1;
    localStorage.setItem(key, JSON.stringify(save));
  }, STORAGE_KEY);
  await page.reload();
  await phase(page, 'world');
  await button(page, 'interact').click();
  expect((await stored(page)).gold).toBe(10);
  expect(errors).toEqual([]);
});

test('探索・メニュー・わざの解放表示', async ({ page }, info) => {
  const errors = await open(page, { correct: { math: 5, english: 0, japanese: 0 } });
  if (info.project.name === 'desktop-chromium') await page.screenshot({ path: 'test-results/一丁目-町.png' });
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'test-results/一丁目-縦画面-全面.png' });
  await button(page, 'move', 'up').click();
  await expect(button(page, 'interact')).toHaveAccessibleName('話す・読む');
  await button(page, 'interact').click();
  await expect(page.getByText(/豊洲一丁目へようこそ/)).toBeVisible();
  await button(page, 'talk-next').click();
  await button(page, 'talk-next').click();
  await button(page, 'open-menu').click();
  await button(page, 'loadout').click();
  await checkVerticalSkills(button(page, 'slot'), 4);
  await button(page, 'slot', '0').click();
  await button(page, 'skill-page', '1').click();
  await checkVerticalSkills(button(page, 'equip'), 3);
  await expect(button(page, 'equip', 'sun')).toBeEnabled();
  await expect(button(page, 'equip', 'tide')).toBeDisabled();
  await button(page, 'equip', 'sun').click();
  expect((await stored(page)).loadout[0]).toBe('sun');
  await checkFit(page);
  expect(errors).toEqual([]);
});
