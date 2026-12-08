import { test, expect } from '@playwright/test';
import { STORAGE_KEY, freshSave, maxHp, TUNING } from '../src/rules.js';
import { HOUSES, streetDoor } from '../src/world.js';
import { newHousing, STARTER_HOME } from '../src/housing.js';
import { clampFocus, projectionFor } from '../src/view.js';

const phase = (page, name) => expect(page.locator('#game')).toHaveAttribute('data-phase', name, { timeout: 8500 });
const button = (page, cmd, arg) => page.locator(`button[data-cmd="${cmd}"]${arg === undefined ? '' : `[data-arg="${arg}"]`}`);
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);

async function enterFromTitle(page) {
  await phase(page, 'title');
  const reduced = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  await button(page, 'start-adventure').click();
  await phase(page, 'world');
  if (!reduced) await page.emulateMedia({ reducedMotion: 'no-preference' });
}

async function open(page, changes = {}, random) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ key, save, random }) => {
    if (random !== undefined) {
      // 乱数の範囲を固定しつつ、描画が生成するIDの重複は避ける。
      let seed = 8191;
      Math.random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const value = seed / 4294967296;
        return random < .15 ? value * .14 : .2 + value * .75;
      };
    }
    if (sessionStorage.getItem('試験開始')) return;
    sessionStorage.setItem('試験開始', '済');
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: STORAGE_KEY, save: { ...freshSave('math'), ownedSkills: ['spark', 'wave', 'petal', 'heal'],
    loadout: ['spark', 'wave', 'petal', 'heal'], ...changes }, random });
  await page.goto('/');
  await enterFromTitle(page);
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
  const [a, op, b, second, c] = expr.trim().replace(/ = \?$/, '').split(' ');
  if (op === '×') return Number(a) * Number(b) + Number(c);
  if (second === '÷') return Number(a) + Number(b) / Number(c);
  return op === '＋' ? Number(a) + Number(b) : Number(a) - Number(b);
}

async function answer(page, cmd, isCorrect) {
  const root = cmd === 'guard-answer' ? '#defense-layer' : '#panel';
  const problem = await page.locator(root + ' .question').innerText();
  const answer = String(resultOf(problem));
  const buttons = button(page, cmd);
  const values = await (cmd === 'guard-answer' ? buttons.locator('.guard-option') : buttons).allTextContents();
  expect(values).toContain(answer);
  await buttons.nth(values.findIndex(choice => (choice === answer) === isCorrect)).click();
  return answer;
}

async function watchGuardLabels(page) {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    const relevant = new Set(['ガードせいこう！', 'ガードしっぱい！', '0', '−7']);
    window.ガードの描画 = [];
    CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
      if (relevant.has(text)) window.ガードの描画.push({ text, at: performance.now() });
      return original.call(this, text, ...args);
    };
  });
  return () => page.evaluate(() => window.ガードの描画);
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

async function tapAdvancePane(page, info, command, nearTop = false) {
  const pane = page.locator('.advance-pane');
  await expect(pane.locator('.advance-cue')).toHaveCSS('animation-name', 'advance-cue');
  await expect(pane.locator('.action')).toHaveCount(0);
  const box = await pane.boundingBox();
  expect(await button(page, command).boundingBox()).toEqual(box);
  const x = box.x + 10, y = nearTop ? box.y + 8 : box.y + box.height - 12;
  if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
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
  await expect(action.locator('img.interact-icon')).toHaveAttribute('src', /painted\/ui-talk\.png$/);
  await expect(action).toHaveAccessibleName('話す・読む');
  expect(await element.evaluate(el => el === document.querySelector('.interact'))).toBe(true);
  await expect.poll(async () => {
    const save = await stored(page);
    if (save.y !== 8) await page.keyboard.press('ArrowDown');
    return (await stored(page)).y;
  }, { intervals: [150] }).toBe(8);
  await expect(action).toHaveAttribute('data-icon', 'idle');
  await expect(action.locator('img.interact-icon')).toHaveAttribute('src', /painted\/ui-idle\.png$/);
  expect(errors).toEqual([]);
});

test('運河で右を向いてえさを投げると魚が跳ね、終わればまた押せる', async ({ page }, info) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.drawImage;
    window.魚の描画 = { count: 0, last: 0 };
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (this.canvas.parentElement?.id === 'canvas' && image.width === 24 && image.height === 16) {
        window.魚の描画.count++;
        window.魚の描画.last = performance.now();
      }
      return original.call(this, image, ...args);
    };
  });
  // えさ台だけを検証し、運河での接触戦闘は追跡の試験で確認する。
  const errors = await open(page, { x: 19, y: 8, facing: 'left', gold: 6, defeated: { drop: 16 } });
  const action = button(page, 'interact');
  await expect(action).not.toHaveAttribute('data-icon', 'fish-feed');
  await page.keyboard.press('ArrowRight');
  await expect(action).toHaveAttribute('data-icon', 'fish-feed');
  await expect(action).toHaveAccessibleName('えさを投げる');
  const feed = () => info.project.use.hasTouch ? action.tap() : action.click();
  const draws = () => page.evaluate(() => window.魚の描画.count);
  expect(await draws()).toBe(0);
  await feed();
  await expect.poll(draws).toBeGreaterThan(0);
  await phase(page, 'world');
  await expect.poll(() => page.evaluate(() => performance.now() - window.魚の描画.last)).toBeGreaterThan(150);
  const firstJump = await draws();
  // 着水直後の演出中は入力を無視し、終了後の入力で次の魚を描く。
  await expect.poll(async () => {
    if (await draws() > firstJump) return true;
    await feed();
    return await draws() > firstJump;
  }, { intervals: [150, 250, 300] }).toBe(true);
  const save = await stored(page);
  expect([save.map, save.x, save.y, save.gold]).toEqual(['street', 19, 8, 6]);
  expect(errors).toEqual([]);
});

test('縦横とも探索メニューは上に状態と下に五つの全幅ボタン', async ({ page }, info) => {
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
        actions: ['loadout', 'equipment', 'review', 'sound', 'world'].map(cmd => bounds(content.querySelector(`[data-cmd="${cmd}"]`))),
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

  await page.setViewportSize({ width: 568, height: 390 });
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
  await checkVerticalSkills(actions, 5);
  await menuSummary.click();
  await expect(menuValues).toBeVisible();
  await expect(menuValues.locator('span')).toHaveCount(3);
  await expect(button(page, 'loadout')).toBeHidden();
  await expect(menuSummary).toHaveText('操作へ');
  await checkFit(page);
  await menuSummary.click();
  await checkVerticalSkills(actions, 5);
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

test('体力のハート、ゲージ内の経験値、所持金を操作欄上部に置く', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page, { hp: 27, exp: 6, gold: 14 });
  const toolbar = page.locator('#panel-toolbar');
  const menu = toolbar.getByRole('button', { name: 'メニュー' });
  const hp = toolbar.getByRole('group', { name: '体力' });
  const exp = toolbar.getByRole('progressbar', { name: '経験値' });
  const gold = toolbar.getByRole('group', { name: '所持金' });
  await expect(page.locator('#stage #hp-now, #stage #exp-meter, #stage #gold-now')).toHaveCount(0);
  await expect(hp).toHaveText('27/32');
  await expect(hp.locator('img.hp-heart')).toHaveAttribute('src', /painted\/ui-heart\.png$/);
  await expect(exp).toHaveAttribute('aria-valuenow', '6');
  await expect(exp).toHaveAttribute('aria-valuemax', '12');
  await expect(exp.locator('#exp-now')).toHaveText('EXP 6/12');
  await expect(exp.locator('#exp-fill')).toHaveAttribute('style', /width:\s*50%/);
  await expect(gold).toHaveText('14G');
  await expect(menu.locator('img.toolbar-icon')).toHaveAttribute('src', /painted\/ui-menu\.png$/);
  const [hpBox, expBox, goldBox, menuBox, toolbarBox] = await Promise.all(
    [hp, exp, gold, menu, toolbar].map(item => item.boundingBox()),
  );
  expect(hpBox.x + hpBox.width).toBeLessThan(expBox.x);
  expect(expBox.x + expBox.width).toBeLessThan(goldBox.x);
  expect(goldBox.x + goldBox.width).toBeLessThan(menuBox.x);
  expect(menuBox.x + menuBox.width).toBeCloseTo(toolbarBox.x + toolbarBox.width, 1);
  await checkFit(page);
  if (info.project.use.hasTouch) await menu.tap();
  else await menu.click();
  await phase(page, 'menu');
  await expect(hp).toBeVisible();
  await button(page, 'world').click();
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: 568, height: 320 });
  await checkFit(page);
  const compact = await toolbar.evaluate(el => {
    const bar = el.querySelector('#exp-meter').getBoundingClientRect();
    const label = el.querySelector('#exp-now').getBoundingClientRect();
    const money = el.querySelector('#gold-now').getBoundingClientRect();
    const bounds = el.getBoundingClientRect();
    return { insideBar: label.left >= bar.left && label.right <= bar.right && label.top >= bar.top && label.bottom <= bar.bottom,
      goldOnRight: money.left > bar.right && money.right <= bounds.right, height: bounds.height };
  });
  expect(compact.insideBar).toBe(true);
  expect(compact.goldOnRight).toBe(true);
  expect(compact.height).toBeCloseTo(toolbarBox.height, 1);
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
  const errors = await open(page, rival);
  await checkFit(page);
  await scenePaintsCorners(page);
  if (info.project.name === 'desktop-chromium') await page.screenshot({ path: 'test-results/一丁目-横画面-全面.png' });
  await expect.poll(() => page.evaluate(() => {
    const game = document.querySelector('#game');
    const action = game.querySelector('[data-cmd="interact"]');
    if (game.dataset.phase === 'world' && action?.getAttribute('aria-label') === '対戦する') action.click();
    return game.dataset.phase !== 'world';
  }), { timeout: 8000 }).toBe(true);
  await phase(page, 'battle');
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

test('木のうしろでは姿が隠れ、周囲を歩いて前に出ると手前に描かれる', async ({ page }) => {
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    const raf = window.requestAnimationFrame;
    let frame;
    window.木との描画順 = [];
    window.requestAnimationFrame = function(callback) {
      return raf.call(window, time => {
        frame = [];
        try { callback(time); }
        finally {
          if (frame.length) window.木との描画順 = frame;
          frame = null;
        }
      });
    };
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (frame && this.canvas.parentElement?.id === 'canvas' && args.length === 8) {
        // 外見の配色ではなく、同じ列にいる人物とケヤキの実際の描画順を計測する。
        const kind = image.width === 512 && image.height === 1024 ? 'actor' :
          image.width === 112 && image.height === 98 ? 'tree' : null;
        if (kind) {
          const {e: x, f: y} = this.getTransform();
          frame.push({kind, x, y});
        }
      }
      return draw.call(this, image, ...args);
    };
  });
  const errors = await open(page, { x: 7, y: 2, facing: 'up' });
  const inBack = delta => page.evaluate(delta => {
    const order = window.木との描画順;
    for (const [i, tree] of order.entries()) {
      if (tree.kind !== 'tree') continue;
      const actor = order.findIndex(entry => entry.kind === 'actor' &&
        Math.abs(entry.x - tree.x) <= 1 && Math.abs(entry.y - tree.y - delta) <= 2);
      if (actor !== -1) return actor < i;
    }
    return null;
  }, delta);
  await expect.poll(() => inBack(-32)).toBe(true);
  for (const [key, x, y] of [['ArrowRight', 8, 2], ['ArrowDown', 8, 3], ['ArrowDown', 8, 4], ['ArrowLeft', 7, 4]]) {
    await expect.poll(async () => {
      const save = await stored(page);
      if (save.x !== x || save.y !== y) await page.keyboard.press(key);
      const after = await stored(page);
      return [after.x, after.y];
    }, { intervals: [150] }).toEqual([x, y]);
  }
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => inBack(32)).toBe(false);
  expect((await stored(page)).y).toBe(4);
  expect(errors).toEqual([]);
});

test('住宅と植栽を読み込み、青い屋根のぶきやの玄関を使える', async ({ page }, info) => {
  const loaded = new Set();
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (response.ok() && path.startsWith('/art/')) loaded.add(path.split('/').at(-1));
  });
  const errors = await open(page, { x: 15, y: 5, facing: 'up' });
  expect([...loaded]).toEqual(expect.arrayContaining([
    'house-detail-0.png', 'house-detail-1.png', 'house-detail-2.png', 'house-detail-3.png',
    'tree-detail.png', 'tree-gold-detail.png', 'planter-pink.png', 'shrub-bed.png', 'tiles.png', 'weapon-shop-sign.png',
  ]));
  await checkFit(page);
  await scenePaintsCorners(page);
  await expect(button(page, 'interact')).toHaveAccessibleName('ぶきやに入る');
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-ぶきや看板.png' });
  await button(page, 'interact').click();
  await expect(page.locator('#area-name')).toHaveText('ぶきや');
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
  await enterFromTitle(page);
  expect((await stored(page)).y).toBe(-9);
  await expect(button(page, 'interact')).toHaveAccessibleName('話す・読む');
  await button(page, 'interact').click();
  await expect(page.getByRole('heading', { name: '運河の北広場' })).toBeVisible();
  await expect(button(page, 'talk-next')).toHaveAccessibleName('とじる');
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

test('追跡型は発見の印を出して静止中のプレイヤーを追い、メニューを閉じてから接触戦闘に入る', async ({ page }, info) => {
  await page.addInitScript(() => {
    window.追跡マーク = [];
    const original = CanvasRenderingContext2D.prototype.fill;
    CanvasRenderingContext2D.prototype.fill = function(...args) {
      if (this.canvas.parentElement?.id === 'canvas' && this.fillStyle.toLowerCase() === '#ffc76a') {
        const { e, f } = this.getTransform();
        const point = `${e},${f}`;
        if (!window.追跡マーク.includes(point)) window.追跡マーク.push(point);
      }
      return original.apply(this, args);
    };
  });
  const errors = await open(page, { x: 14, y: 6, facing: 'right' });
  const action = button(page, 'interact');
  await expect(action).not.toHaveAccessibleName('戦う');
  await button(page, 'open-menu').click();
  await phase(page, 'menu');
  await page.waitForTimeout(1770);
  await phase(page, 'menu');
  const marks = () => page.evaluate(() => window.追跡マーク.length);
  expect(await marks()).toBe(0);
  await button(page, 'world').click();
  await expect(action).not.toHaveAccessibleName('戦う');
  await expect.poll(marks).toBeGreaterThan(0);
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-追跡の合図.png' });
  await expect.poll(marks).toBeGreaterThan(1);
  await phase(page, 'battle');
  expect((await stored(page)).steps).toBe(0);
  await expect(page.getByRole('heading', { name: 'しずくんとのバトル' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('追跡型にはプレイヤーからぶつかってもボタンなしで戦闘になる', async ({ page }) => {
  const errors = await open(page, drop);
  await expect(button(page, 'interact')).not.toHaveAccessibleName('戦う');
  await page.keyboard.press('ArrowRight');
  await phase(page, 'battle');
  await expect(page.getByRole('heading', { name: 'しずくんとのバトル' })).toBeVisible();
  expect(await stored(page)).toMatchObject({ x: 16, y: 6, steps: 0 });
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

test('立て札の表示面はどこを押しても進み、三角だけが点滅する', async ({ page }, info) => {
  const errors = await open(page, { x: 11, y: 10, facing: 'down' });
  const interact = button(page, 'interact');
  const frame = await page.locator('#canvas-frame').boundingBox();
  if (info.project.use.hasTouch) await interact.tap();
  else await interact.click();
  await phase(page, 'talk');
  const dialogue = page.locator('.dialogue');
  const advance = button(page, 'talk-next');
  await expect(dialogue.getByRole('heading')).toHaveAccessibleName('一丁目の立て札');
  await expect(dialogue.locator('.dialogue-text')).toContainText('ぶきやだよ');
  await expect(dialogue.locator('.action')).toHaveCount(0);
  await expect(dialogue.locator('.advance-cue')).toBeVisible();
  await expect(dialogue.locator('.advance-cue')).toHaveCSS('animation-name', 'advance-cue');
  await expect(advance).toHaveAccessibleName('つぎへ');
  await expect(dialogue.locator('h2 rt')).toHaveText(['いっちょうめ', 'た', 'ふだ']);
  await expect(dialogue.locator('.dialogue-text rt')).toHaveText(['とよす', 'いっちょうめ', 'ほくとう', 'あお', 'やね']);
  const ruby = dialogue.locator('.dialogue-text ruby').first();
  const readingAbove = await ruby.evaluate(el => {
    const kanji = document.createRange();
    kanji.setStart(el.firstChild, 0);
    kanji.setEnd(el.firstChild, el.firstChild.length);
    return el.querySelector('rt').getBoundingClientRect().top < kanji.getBoundingClientRect().top;
  });
  expect(readingAbove).toBe(true);
  const readingTop = await dialogue.locator('h2 rt').first().boundingBox();
  const dialogueTop = await dialogue.boundingBox();
  expect(readingTop.y).toBeGreaterThanOrEqual(dialogueTop.y);
  expect(await dialogue.locator('.dialogue-text').textContent()).not.toMatch(/[()]/);
  expect(await advance.boundingBox()).toEqual(await dialogue.boundingBox());
  const press = (x, y) => info.project.use.hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  const box = await dialogue.boundingBox();
  await press(box.x + 20, box.y + 8);
  await expect(dialogue.locator('.dialogue-text')).toContainText('宝箱');
  await expect(advance).toHaveAccessibleName('とじる');
  await expect(dialogue.locator('.dialogue-text rt')).toHaveText(['いえ', 'なか', 'たからばこ', 'じかん', 'あ']);
  expect(await page.locator('#canvas-frame').boundingBox()).toEqual(frame);
  await press(box.x + box.width - 6, box.y + box.height - 8);
  await phase(page, 'world');
  await expect(dialogue).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await interact.click();
  await expect(dialogue.locator('.advance-cue')).toHaveCSS('animation-name', 'none');
  await expect(advance).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialogue.locator('.dialogue-text')).toContainText('宝箱');
  await page.keyboard.press('Enter');
  await phase(page, 'world');
  expect(errors).toEqual([]);
});

test('会話は一字ずつ出て、途中の操作は全文表示だけに使う', async ({ page }) => {
  const errors = await open(page, { x: 11, y: 10, facing: 'down' });
  const interact = button(page, 'interact');
  const text = page.locator('.dialogue-text');
  const advance = button(page, 'talk-next');
  function startSign(element, skip) {
    element.click();
    const body = document.querySelector('.dialogue-text');
    const cue = document.querySelector('.advance-cue');
    const action = document.querySelector('.advance-hit');
    const initial = { text: body.textContent, cueHidden: cue.hidden, label: action.getAttribute('aria-label') };
    if (skip) action.click();
    return { initial, shown: body.textContent, cueHidden: cue.hidden, label: action.getAttribute('aria-label') };
  }
  const first = await interact.evaluate(startSign, false);
  expect(first.initial).toEqual({ text: 'こ', cueHidden: true, label: 'すべて表示' });
  await expect.poll(async () => (await text.textContent()).length).toBeGreaterThan(1);
  await page.keyboard.press('Escape');
  await phase(page, 'world');

  const skipped = await interact.evaluate(startSign, true);
  expect(skipped.initial.label).toBe('すべて表示');
  expect(skipped.shown).toContain('ぶきやだよ');
  expect(skipped.cueHidden).toBe(false);
  expect(skipped.label).toBe('つぎへ');
  await phase(page, 'talk');
  await advance.click();
  await expect(text).toContainText('宝箱');
  await expect(advance).toHaveAccessibleName('とじる');
  await advance.click();
  await phase(page, 'world');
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
  await expect(page.getByText('よわて ×1.5')).toHaveCount(1);
  await expect(page.getByText('あいて：ひ')).toBeVisible();
  await expect(page.locator('.head-info .element-icon')).toHaveAttribute('src', /element-fire-icon\.png$/);
  await expect(button(page, 'skill')).toHaveCount(4);
  await expect(button(page, 'open-menu')).toBeHidden();
  await expect(page.locator('#panel-toolbar').getByRole('progressbar', { name: '経験値' })).toBeVisible();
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

test('攻撃クイズの不正解は防御抽選せず、被弾してから記録', async ({ page }, info) => {
  const errors = await open(page, { ...rival, defense: 99 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  const correct = await answer(page, 'answer', false);
  await expect(page.locator('#hp-now')).toHaveText('25/32');
  await phase(page, 'battle-note');
  await expect(page.getByText('正解：' + correct)).toBeVisible();
  await expect(page.locator('#defense-layer')).toBeHidden();
  await checkFit(page);
  const save = await stored(page);
  expect(save.defense).toBe(99);
  expect(save.notes).toHaveLength(1);
  await tapAdvancePane(page, info, 'after-note', true);
  await phase(page, 'battle');
  expect(errors).toEqual([]);
});

test('盾の合図のあと全画面に暗幕と縦の四択を出し、正解は0ダメージ', async ({ page }, info) => {
  const painted = await watchGuardLabels(page);
  await page.addInitScript(() => {
    window.ガードの切替 = [];
    document.addEventListener('DOMContentLoaded', () => {
      const layer = document.querySelector('#defense-layer');
      const observer = new MutationObserver(() => {
        window.ガードの切替.push({ view: layer.dataset.view ?? 'hidden', answers: layer.querySelectorAll('button').length,
          clock: layer.querySelector('#defense-seconds')?.textContent, at: performance.now() });
      });
      observer.observe(layer, { attributes: true, attributeFilter: ['data-view'] });
    }, { once: true });
  });
  const errors = await open(page, { ...rival, defense: 99 });
  const frame = await page.locator('#canvas-frame').boundingBox();
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'defense');
  const views = await page.evaluate(() => window.ガードの切替);
  expect(views).toEqual([expect.objectContaining({ view: 'intro', answers: 0 }),
    expect.objectContaining({ view: 'quiz', answers: 4, clock: 'あと 11 秒' })]);
  expect(views[1].at - views[0].at).toBeGreaterThanOrEqual(TUNING.defenseIntroMs - 15);
  await checkVerticalSkills(button(page, 'guard-answer'), 4);
  await expect(page.locator('#stage .guard-number')).toHaveText(['1.', '2.', '3.', '4.']);
  await expect(page.locator('#panel .choice')).toHaveCount(0);
  const stage = page.locator('#stage');
  const defense = page.locator('#defense-layer');
  expect(await defense.boundingBox()).toEqual(await stage.boundingBox());
  await expect(defense).toHaveCSS('background-color', 'rgba(8, 11, 14, 0.55)');
  await expect(defense.locator('.defense-card')).toHaveCount(0);
  const title = defense.getByRole('heading', { name: 'ガードチャンス！' });
  await expect(defense.locator('#defense-title + .guard-instruction')).toHaveText('こたえて ふせごう！');
  await expect(defense.locator('.question')).toHaveText(/ = \?$/);
  const middle = rect => rect.x + rect.width / 2;
  const stageCenter = middle(await stage.boundingBox());
  expect(middle(await title.locator('img.guard-shield').boundingBox())).toBeCloseTo(stageCenter, 0);
  expect(middle(await title.locator('span').boundingBox())).toBeCloseTo(stageCenter, 0);
  const first = await button(page, 'guard-answer', '0').boundingBox();
  const last = await button(page, 'guard-answer', '3').boundingBox();
  expect(first.y).toBeGreaterThanOrEqual(frame.y);
  expect(last.y + last.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
  await expect(page.locator('#stage').getByRole('progressbar')).toHaveAttribute('aria-valuenow', /\d/);
  await expect(page.locator('#stage').getByText(/あと \d+ 秒/)).toBeVisible();
  expect(await page.locator('#canvas-frame').boundingBox()).toEqual(frame);
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-ガード問題.png' });
  await answer(page, 'guard-answer', true);
  await expect(defense).toBeHidden();
  await expect.poll(async () => (await painted()).map(entry => entry.text)).toContain('0');
  const result = await painted();
  const success = result.find(entry => entry.text === 'ガードせいこう！');
  const blocked = result.find(entry => entry.text === '0');
  expect(blocked.at - success.at).toBeGreaterThanOrEqual(300);
  expect(result.some(entry => entry.text === '−7')).toBe(false);
  await phase(page, 'battle');
  await expect(page.locator('#hp-now')).toHaveText('32/32');
  expect((await stored(page)).defense).toBe(0);
  expect(errors).toEqual([]);
});

test('算数のガード問題と四択が小さい縦画面・横画面に収まる', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  const errors = await open(page, { ...rival, defense: 99 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'defense');
  for (const viewport of [{ width: 320, height: 560 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(viewport);
    const { stage, question, title, last, font, overflow } = await page.locator('#stage').evaluate(view => {
      const quiz = view.querySelector('.defense-quiz');
      const problem = quiz.querySelector('.question');
      const bounds = element => element.getBoundingClientRect().toJSON();
      return {
        stage: bounds(view), question: bounds(problem), title: bounds(quiz.querySelector('#defense-title')),
        last: bounds(quiz.querySelector('.guard-choice:last-of-type')),
        font: Number.parseFloat(getComputedStyle(problem).fontSize),
        overflow: problem.scrollWidth > problem.clientWidth + 1,
      };
    });
    expect(font).toBeGreaterThanOrEqual(28);
    expect(question.top).toBeGreaterThan(title.bottom);
    expect(last.bottom).toBeLessThanOrEqual(stage.bottom + 1);
    expect(overflow).toBe(false);
  }
  expect(errors).toEqual([]);
});

test('防御クイズの不正解はしっぱいを表示し、被弾してから記録', async ({ page }) => {
  const painted = await watchGuardLabels(page);
  const errors = await open(page, { ...rival, defense: 99 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'defense');
  await answer(page, 'guard-answer', false);
  const defense = page.locator('#defense-layer');
  await expect(defense).toBeHidden();
  await phase(page, 'battle-note');
  const result = await painted();
  expect(result.find(entry => entry.text === 'ガードしっぱい！').at).toBeLessThan(result.find(entry => entry.text === '−7').at);
  expect(result.some(entry => entry.text === '0')).toBe(false);
  await expect(page.locator('#hp-now')).toHaveText('25/32');
  expect((await stored(page)).notes).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('戦闘画面の体力ゲージに、相手のレベルと名前を描く', async ({ page }, info) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    window.相手表示 = [];
    CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
      if (text.startsWith('Lv.')) window.相手表示.push({ text, font: this.font });
      return original.call(this, text, ...args);
    };
  });
  await page.setViewportSize({ width: 320, height: 560 });
  const errors = await open(page, rival);
  await start(page);
  await expect.poll(() => page.evaluate(() => window.相手表示.some(({ text, font }) =>
    text.replace(/\s+/g, ' ') === 'Lv.2 リク' && /\b8px\b/.test(font)))).toBe(true);
  await checkFit(page);
  if (info.project.name === 'iphone-webkit') {
    await page.locator('#curtain').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    await page.screenshot({ path: 'preview/一丁目-戦闘の相手名.png' });
  }
  await page.setViewportSize({ width: 568, height: 320 });
  await checkFit(page);
  expect(errors).toEqual([]);
});

test('最後の三秒を強調し、時間切れは未回答として記録', async ({ page }) => {
  const painted = await watchGuardLabels(page);
  await page.clock.install();
  const errors = await open(page, { ...rival, defense: 99 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'defense');
  const defense = page.locator('#defense-layer');
  await expect(defense.locator('.guard-urgent')).toHaveCount(0);
  await page.clock.fastForward(TUNING.defenseTimeMs - 2650);
  await expect(defense.locator('.guard-urgent')).toBeVisible();
  await expect(defense.locator('#defense-seconds')).toHaveText(/あと [1-3] 秒/);
  await page.clock.fastForward(3300);
  await expect(defense).toBeHidden();
  await expect(page.locator('#panel').getByRole('status')).toContainText('じかんぎれ');
  await phase(page, 'battle-note');
  expect((await painted()).map(entry => entry.text)).toContain('ガードしっぱい！');
  await expect(page.getByText('自分の答え：未回答')).toBeVisible();
  await expect(page.locator('#hp-now')).toHaveText('25/32');
  expect((await stored(page)).notes[0].selected).toBeNull();
  expect(errors).toEqual([]);
});

test('モンスター戦に勝利し、レベルアップと所持金を表示して元の場所へ戻る', async ({ page }, info) => {
  const errors = await open(page, { ...drop, exp: 10 }, .1);
  await page.keyboard.press('ArrowRight');
  await phase(page, 'battle');
  await expect(page.getByRole('heading', { name: 'しずくんとのバトル' })).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await button(page, 'skill', 'spark').click();
    await answer(page, 'answer', true);
    if (!i && info.project.name === 'desktop-chromium') {
      await page.waitForTimeout(555);
      await page.screenshot({ path: 'test-results/一丁目-モンスター戦.png' });
    }
    await phase(page, i === 2 ? 'result' : 'battle');
  }
  await expect(page.getByRole('heading', { name: '勝利！' })).toBeVisible();
  await expect(page.locator('#exp-now')).toHaveText('EXP 3/20');
  await expect(page.locator('#gold-now')).toHaveText('6G');
  await expect(page.locator('#hp-now')).toHaveText('40/40');
  await tapAdvancePane(page, info, 'finish');
  await phase(page, 'world');
  const save = await stored(page);
  expect(save.gold).toBe(6);
  expect(save.exp).toBe(3);
  expect(save.level).toBe(2);
  expect([save.map, save.x, save.y]).toEqual(['street', 16, 6]);
  expect(errors).toEqual([]);
});

test('HPを失うと最寄りの自宅へ戻り、記録は残る', async ({ page }, info) => {
  const errors = await open(page, { ...rival, hp: 4 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', false);
  await phase(page, 'battle-note');
  await expect(page.locator('#hp-now')).toHaveText('0/32');
  await tapAdvancePane(page, info, 'after-note');
  await phase(page, 'result');
  await tapAdvancePane(page, info, 'finish', true);
  await phase(page, 'world');
  await expect(page.locator('#hp-now')).toHaveText('32/32');
  await button(page, 'open-menu').click();
  await button(page, 'review').click();
  await expect(page.getByText('1/1')).toBeVisible();
  expect(await stored(page)).toMatchObject({ map: STARTER_HOME, x: 11, y: 12, housing: { wins: 0 } });
  expect(errors).toEqual([]);
});

for (const house of HOUSES) {
  test(`${house.title}の出入り`, async ({ page }, info) => {
    const { x, y } = streetDoor(house);
    const errors = await open(page, { x, y: y + 1, facing: 'up' });
    await expect(button(page, 'interact')).toHaveAccessibleName(house.sign ? `${house.title}に入る` : '家に入る');
    await expect(button(page, 'interact')).toHaveAttribute('data-icon', 'door');
    await button(page, 'interact').click();
    await expect(page.locator('#area-name')).toHaveText(house.title);
    expect((await stored(page)).map).toBe(house.id);
    await checkFit(page);
    await scenePaintsCorners(page);
    if (house.id === 'asa' && info.project.name === 'desktop-chromium') await page.screenshot({ path: 'test-results/一丁目-家の中.png' });
    if (house.furniture?.some(item => item.type === 'shop-stand')) await page.keyboard.press('ArrowDown');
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
  await expect(page.locator('#gold-now')).toHaveText('5G');
  await page.reload();
  await enterFromTitle(page);
  await button(page, 'interact').click();
  await expect(page.getByText(/からっぽ/)).toBeVisible();
  expect((await stored(page)).gold).toBe(5);
  await page.evaluate(key => {
    const save = JSON.parse(localStorage.getItem(key));
    save.chests.asa = Date.now() - 1;
    localStorage.setItem(key, JSON.stringify(save));
  }, STORAGE_KEY);
  await page.reload();
  await enterFromTitle(page);
  await button(page, 'interact').click();
  expect((await stored(page)).gold).toBe(10);
  await expect(page.locator('#gold-now')).toHaveText('10G');
  expect(errors).toEqual([]);
});

test('家の看板で編集し、タッチで2×2を置き、範囲外や重なりを拒否して保存する', async ({ page }, info) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.drawImage;
    window.魔法陣のコマ = [];
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (this.canvas.parentElement?.id === 'canvas' && args.length === 8 && image.width === 320 && image.height === 24) {
        const frame = args[0] / 40;
        if (frame !== window.魔法陣のコマ.at(-1)) window.魔法陣のコマ.push(frame);
      }
      return original.call(this, image, ...args);
    };
  });
  const housing = { ...newHousing(), items: { 'map-desk': 1, 'flower-pot': 1, 'magic-circle': 1 } };
  const errors = await open(page, { map: STARTER_HOME, x: 11, y: 10, facing: 'right', housing });
  await expect(button(page, 'interact')).toHaveAttribute('data-icon', 'decorate');
  await button(page, 'interact').click();
  await phase(page, 'decorate-home');
  await expect(button(page, 'select-decor', 'magic-circle')).toHaveCount(0);
  const rect = await page.locator('#canvas-frame').boundingBox();
  const view = projectionFor(rect);
  const focus = clampFocus({ x: 184, y: 166 }, view, { left: 60, top: 40, right: 304, bottom: 225 });
  const tapTile = async (x, y) => {
    const sx = rect.x + rect.width / 2 + ((x + .5) * 16 - focus.x) * view.zoom;
    const sy = rect.y + rect.height / 2 + ((y + .5) * 16 - focus.y) * view.zoom;
    if (info.project.use.hasTouch) await page.touchscreen.tap(sx, sy);
    else await page.mouse.click(sx, sy);
  };
  await button(page, 'select-decor', 'map-desk').click();
  await tapTile(11, 8);
  await expect(page.getByRole('status')).toHaveText('そこには おけないよ。');
  await tapTile(9, 6);
  await expect(page.getByRole('status')).toHaveText('かざったよ！');
  await button(page, 'select-decor', 'flower-pot').click();
  await tapTile(10, 7);
  await expect(page.getByRole('status')).toHaveText('そこには おけないよ。');
  await tapTile(11, 8);
  await expect(page.getByRole('status')).toHaveText('かざったよ！');
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-自宅の編集.png' });
  await button(page, 'select-decor', 'store').click();
  await tapTile(10, 7);
  await expect(page.getByRole('status')).toHaveText('しまったよ！');
  await button(page, 'close-decoration').click();
  await page.reload();
  await enterFromTitle(page);
  expect((await stored(page)).housing.placed[STARTER_HOME]).toEqual([{ id: 'flower-pot', x: 11, y: 8 }]);
  expect((await stored(page)).housing.items['map-desk']).toBe(1);
  await button(page, 'open-menu').click();
  await button(page, 'cosmetics').click();
  await button(page, 'wear-cosmetic', 'magic-circle').click();
  await expect(button(page, 'wear-cosmetic', 'magic-circle')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => window.魔法陣のコマ.length)).toBeGreaterThan(8);
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-足元の魔法陣.png' });
  expect((await stored(page)).housing.cosmetic).toBe('magic-circle');
  expect((await stored(page)).hp).toBe(32);
  expect(errors).toEqual([]);
});

test('敗北演出の途中で再読込しても、最寄りの自宅から復帰する', async ({ page }) => {
  await open(page, { ...rival, hp: 0, gold: 11 });
  expect(await stored(page)).toMatchObject({ map: STARTER_HOME, hp: 32, gold: 11 });
});

test('五勝目の戦闘結果から家具が所持品に入る', async ({ page }) => {
  const errors = await open(page, { ...rival, housing: { ...newHousing(), wins: 4 } }, .1);
  await start(page);
  for (let i = 0; i < 4; i++) {
    await button(page, 'skill', 'spark').click();
    await answer(page, 'answer', true);
    await phase(page, i === 3 ? 'result' : 'battle');
  }
  await expect(page.locator('.decor-prize[data-decor="flower-pot"]')).toBeVisible();
  expect((await stored(page)).housing).toMatchObject({ wins: 5, items: { 'flower-pot': 1 } });
  expect(errors).toEqual([]);
});

test('探索・メニューでは購入済みのわざだけを装着できる', async ({ page }, info) => {
  const errors = await open(page, { ownedSkills: ['spark', 'wave', 'petal', 'heal', 'sun'] });
  if (info.project.name === 'desktop-chromium') await page.screenshot({ path: 'test-results/一丁目-町.png' });
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'test-results/一丁目-縦画面-全面.png' });
  await button(page, 'move', 'up').click();
  await expect(button(page, 'interact')).toHaveAccessibleName('話す・読む');
  await button(page, 'interact').click();
  await expect(page.locator('.dialogue-text')).toContainText('へようこそ');
  await expect(button(page, 'talk-next')).toHaveAccessibleName('つぎへ');
  await button(page, 'talk-next').click();
  await expect(button(page, 'talk-next')).toHaveAccessibleName('とじる');
  await button(page, 'talk-next').click();
  await button(page, 'open-menu').click();
  await button(page, 'loadout').click();
  await checkVerticalSkills(button(page, 'slot'), 4);
  await button(page, 'slot', '0').click();
  await button(page, 'skill-page', '1').click();
  await expect(button(page, 'equip')).toHaveCount(1);
  await expect(button(page, 'equip', 'sun')).toBeEnabled();
  await expect(button(page, 'equip', 'tide')).toHaveCount(0);
  await button(page, 'equip', 'sun').click();
  expect((await stored(page)).loadout[0]).toBe('sun');
  await checkFit(page);
  expect(errors).toEqual([]);
});

test('タイトルからみため・なまえ・科目を選び、一人目の冒険を円形で開いて保存する', async ({ page }, info) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.drawImage;
    window.タイトルの動き = new Set();
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (this.canvas.classList.contains('title-avatar') && args.length === 8 && args[2] === 64 && args[3] === 64) {
        window.タイトルの動き.add(args[4]);
      }
      return original.call(this, image, ...args);
    };
  });
  await page.addInitScript(({ key, save }) => {
    if (sessionStorage.getItem('旧版試験')) return;
    sessionStorage.setItem('旧版試験', '済');
    localStorage.setItem(key, JSON.stringify(save));
  }, { key: STORAGE_KEY, save: { ...freshSave('math'), version: 2, gold: 600 } });
  await page.goto('/');
  await phase(page, 'title');
  await expect.poll(() => page.evaluate(() => window.タイトルの動き.size)).toBeGreaterThan(1);
  await expect(button(page, 'start-adventure')).toHaveCount(0);
  await button(page, 'new-character').click();
  await phase(page, 'character-create');
  await expect(page.locator('input[name="subject"]')).toHaveCount(3);
  await expect(page.locator('input[name="appearance"]')).toHaveCount(2);
  await page.locator('input[name="name"]').fill('ひかり');
  await page.locator('input[value="female"]').check();
  await page.locator('input[value="english"]').check();
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-科目選択.png' });
  await page.locator('#character-form button[type="submit"]').click();
  await page.waitForFunction(() => {
    const layer = document.querySelector('#title-layer');
    const radius = parseInt(layer.style.getPropertyValue('--iris-r'), 10);
    return layer.classList.contains('title-opening') && radius > 30 &&
      (getComputedStyle(layer).maskImage || getComputedStyle(layer).webkitMaskImage).includes('radial-gradient');
  });
  await phase(page, 'world');
  expect(await stored(page)).toMatchObject({
    version: 3, name: 'ひかり', appearance: 'female', gold: 0, starterSubject: 'english',
    ownedSkills: ['wave'], loadout: ['wave', null, null, null],
  });
  await page.reload();
  await phase(page, 'title');
  await expect(button(page, 'start-adventure')).toHaveText('ひかりの ぼうけんを はじめる');
  await enterFromTitle(page);
  await button(page, 'open-menu').click();
  await button(page, 'loadout').click();
  await button(page, 'slot', '2').click();
  await expect(button(page, 'equip')).toHaveCount(1);
  await expect(button(page, 'equip', 'wave')).toBeEnabled();
});

test('地図がまだ読み込み中なら円を開かず、準備完了後に冒険へ入る', async ({ page }) => {
  let unblock;
  const pause = new Promise(resolve => { unblock = resolve; });
  await page.route('**/art/street-surround.png', async route => { await pause; await route.continue(); });
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)),
    { key: STORAGE_KEY, save: freshSave('math') });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await phase(page, 'title');
    await button(page, 'start-adventure').click();
    await phase(page, 'adventure-opening');
    await expect(page.locator('.title-status')).toHaveText('まちを よみこみ中…');
    await expect(page.locator('#title-layer.title-opening')).toHaveCount(0);
    unblock();
    await phase(page, 'world');
    await expect(page.locator('#title-layer')).toBeHidden();
  } finally { unblock(); }
});

// スマートフォンの狭い画面でも全員が見えるよう、左右の売り場を分けて測る。
async function expectMerchantIdle(page, x, firstRow) {
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.商人の描画 = new Map();
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      // Phaser は読み込み後に Blob URL を使うので、アトラスとコマの寸法で識別する。
      if (this.canvas.parentElement?.id === 'canvas' && args.length === 8 &&
          image.width === 576 && image.height === 936 && args[2] === 68 && args[3] === 74) {
        const [sourceX, sourceY, , , left, top] = args;
        const bucket = window.商人の描画;
        if (!bucket.has(sourceY)) bucket.set(sourceY, {
          frames: new Set(), positions: new Set(), rests: [], previous: null, restSince: null,
          blinkFrames: new Set(), blinkPositions: new Set(), outsideRest: false,
        });
        const track = bucket.get(sourceY);
        const { e, f } = this.getTransform();
        track.frames.add(sourceX);
        track.positions.add(`${e},${f},${left},${top}`);
        if (sourceX !== track.previous) {
          const now = performance.now();
          // アトラスの最後（506）から基本姿勢（2）へ戻った時だけ休止を測る。
          if (sourceX === 2 && track.previous === 506) track.restSince = now;
          if (sourceX !== 2 && track.restSince !== null) {
            track.rests.push(now - track.restSince);
            track.restSince = null;
          }
          track.previous = sourceX;
        }
      } else if (this.canvas.parentElement?.id === 'canvas' && args.length === 8 &&
          image.width === 136 && image.height === 888 && args[2] === 68 && args[3] === 74) {
        // 閉じ目アトラスの行から、対応する上下動アトラスの行を求める。
        const track = window.商人の描画.get(args[1] / 74 * 78 + 2);
        if (track) {
          const { e, f } = this.getTransform();
          track.blinkFrames.add(args[0]);
          track.blinkPositions.add(`${e},${f},${args[4]},${args[5]}`);
          track.outsideRest ||= track.previous !== 2;
        }
      }
      return draw.call(this, image, ...args);
    };
  });
  // 本番では時々だけ発生するまばたきを、この検証では必ず発生させる。
  const errors = await open(page, { map: 'aoi', x, y: 10, facing: 'down' }, .1);
  await expect(page.locator('#area-name')).toHaveText('ぶきや');
  // カメラ設定の完了後に、商人三人の周回と次の再生までの間を計測する。
  await page.evaluate(() => window.商人の描画.clear());
  await expect.poll(() => page.evaluate(start => [...window.商人の描画.entries()]
    .filter(([y]) => y >= start * 78 + 2 && y < (start + 3) * 78 + 2)
    .map(([, { frames, positions, rests, blinkFrames, blinkPositions, outsideRest }]) => [
      frames.size, positions.size, rests.some(ms => ms >= 1150 && ms < 3500),
      blinkFrames.size, blinkPositions.size === 1 && [...blinkPositions].every(point => positions.has(point)), outsideRest,
    ]), firstRow), { timeout: 11000 }).toEqual(Array.from({length: 3}, () => [8, 1, true, 2, true, false]));
  expect(errors).toEqual([]);
}

test('装備の商人は上下動の間に休み、休止中だけまばたきする', async ({ page }) => {
  await expectMerchantIdle(page, 7, 0);
});

test('技能の商人は上下動の間に休み、休止中だけまばたきする', async ({ page }) => {
  await expectMerchantIdle(page, 16, 6);
});

test('六人の売り場でカテゴリ別の品だけを表示し、購入と装着ができる', async ({ page }, info) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    window.店の文字描画 = [];
    CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
      if (text === 'そうび' || text === 'わざ') window.店の文字描画.push(text);
      return original.call(this, text, ...args);
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.店員のコマ = new Set();
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (this.canvas.parentElement?.id === 'canvas' && args.length === 8 &&
          image.width === 576 && image.height === 936) {
        // 横のコマ番号は変わるため、商人はアトラス内の行で区別する。
        window.店員のコマ.add(args[1]);
      }
      return draw.call(this, image, ...args);
    };
  });
  const art = new Set();
  page.on('response', response => {
    if (response.ok()) art.add(new URL(response.url()).pathname.split('/').at(-1));
  });
  const errors = await open(page, { x: 15, y: 5, facing: 'up', gold: 80, ownedSkills: ['spark'],
    loadout: ['spark', null, null, null] });
  await button(page, 'interact').click();
  await expect(page.locator('#area-name')).toHaveText('ぶきや');
  expect(await page.evaluate(() => window.店の文字描画)).toEqual([]);
  expect(art.has('shop-merchant-idle.png') && art.has('shop-merchant-idle.json')).toBe(true);
  expect(art.has('shop-merchant-blink.png')).toBe(true);
  if (info.project.name === 'desktop-chromium') await page.screenshot({ path: 'preview/一丁目-ひろい店.png' });
  const stepTo = async (key, axis, target) => {
    await expect.poll(async () => {
      if ((await stored(page))[axis] !== target) await page.keyboard.press(`Arrow${key}`);
      return (await stored(page))[axis];
    }, { intervals: [155] }).toBe(target);
  };
  const visit = async (role, label, kind) => {
    await expect.poll(async () => {
      await page.keyboard.press('ArrowUp');
      return button(page, 'interact').getAttribute('data-icon');
    }, { intervals: [155] }).toBe('merchant');
    await expect(button(page, 'interact')).toHaveAccessibleName(label);
    await button(page, 'interact').click();
    await phase(page, kind + '-shop');
    await expect(page.locator('.merchant-list')).toHaveAttribute('data-merchant', role);
    await expect(page.locator('#panel-toolbar')).toBeHidden();
    await expect(page.locator('#panel').getByRole('heading')).toHaveCount(0);
    const list = await page.locator('.merchant-list').boundingBox(), panel = await page.locator('#panel').boundingBox();
    expect(list.y - panel.y).toBeLessThanOrEqual(15);
  };
  const close = () => button(page, 'close-shop').click();
  await stepTo('Left', 'x', 6);
  await visit('weapon', 'ぶきを みる', 'gear');
  await expect(button(page, 'buy-gear')).toHaveCount(30);
  const fifth = button(page, 'buy-gear', 'sword-5');
  await expect(fifth.locator('.gear-icon')).toHaveAttribute('src', /gear-sword-icon\.png$/);
  await expect(fifth.locator('small')).toHaveText('こうげきダメージが とてもおおきく ふえる');
  await expect(fifth.locator('small')).not.toContainText(/[%％0-9]/);
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-武器の一覧.png' });
  await fifth.click();
  await expect(fifth).toBeDisabled();
  await close();
  await stepTo('Right', 'x', 11);
  await stepTo('Up', 'y', 8);
  await stepTo('Left', 'x', 4);
  await visit('head', 'ぼうしを みる', 'gear');
  await expect(button(page, 'buy-gear')).toHaveCount(10);
  await button(page, 'buy-gear', 'cap-1').click();
  await close();
  await stepTo('Right', 'x', 8);
  await visit('body', 'ふくを みる', 'gear');
  await expect(button(page, 'buy-gear')).toHaveCount(10);
  await button(page, 'buy-gear', 'vest-1').click();
  await expect(page.locator('.merchant-gold')).toHaveText('19G');
  await expect(button(page, 'buy-gear', 'vest-5')).toBeDisabled();
  await close();
  await stepTo('Right', 'x', 14);
  await visit('english', 'えいごの わざを みる', 'skill');
  await expect(button(page, 'buy-skill').locator('.skill-icon')).toHaveCount(2);
  await expect(button(page, 'buy-skill', 'wave').locator('.skill-icon')).toHaveAttribute('src', /skill-wave-icon\.png$/);
  await button(page, 'buy-skill', 'wave').click();
  await expect(button(page, 'buy-skill', 'wave')).toBeDisabled();
  await expect(page.locator('.merchant-gold')).toHaveText('11G');
  await close();
  await stepTo('Right', 'x', 18);
  await visit('math', 'さんすうの わざを みる', 'skill');
  await expect(button(page, 'buy-skill')).toHaveCount(3);
  await expect(button(page, 'buy-skill', 'wave')).toHaveCount(0);
  await close();
  await stepTo('Down', 'y', 12);
  await stepTo('Left', 'x', 16);
  await visit('japanese', 'こくごの わざを みる', 'skill');
  await expect(button(page, 'buy-skill')).toHaveCount(2);
  await expect(button(page, 'buy-skill', 'petal')).toBeVisible();
  await close();
  await expect.poll(() => page.evaluate(() => window.店員のコマ.size)).toBe(6);
  await button(page, 'open-menu').click();
  await button(page, 'equipment').click();
  for (const [slot, id] of [['weapon', 'sword-5'], ['head', 'cap-1'], ['body', 'vest-1']]) {
    await button(page, 'pick-equipment', slot).click();
    await expect(button(page, 'equip-gear', id).locator('.gear-icon')).toHaveAttribute('src', new RegExp(`gear-${id.slice(0, -2)}-icon\\.png$`));
    await button(page, 'equip-gear', id).click();
  }
  await expect(page.locator('#hp-now')).toHaveText('32/33');
  await button(page, 'menu').click();
  await button(page, 'loadout').click();
  await button(page, 'slot', '1').click();
  await expect(button(page, 'equip', 'wave').locator('.skill-icon')).toHaveAttribute('src', /skill-wave-icon\.png$/);
  await button(page, 'equip', 'wave').click();
  await page.reload();
  await enterFromTitle(page);
  expect(await stored(page)).toMatchObject({
    gold: 11, equipped: { weapon: 'sword-5', head: 'cap-1', body: 'vest-1' }, loadout: ['spark', 'wave', null, null],
  });
  expect(errors).toEqual([]);
});

test('改装前のカウンター位置にいた保存は、所持金を保って店の入口から再開する', async ({ page }) => {
  await open(page, { map: 'aoi', x: 7, y: 7, gold: 19 });
  expect(await stored(page)).toMatchObject({ map: 'aoi', x: 11, y: 12, gold: 19 });
});

test('選択欄と同じわざのアイコンを正解時だけ戦闘に描く', async ({ page }) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.drawImage;
    const known = new WeakMap();
    const buffer = document.createElement('canvas');
    buffer.width = buffer.height = 24;
    const pixels = buffer.getContext('2d', { willReadFrequently: true });
    window.絵の識別 = image => {
      if (!known.has(image)) {
        pixels.clearRect(0, 0, 24, 24);
        original.call(pixels, image, 0, 0);
        known.set(image, Array.from(pixels.getImageData(0, 0, 24, 24).data).join(','));
      }
      return known.get(image);
    };
    window.発動した絵 = new Set();
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (this.canvas.parentElement?.id === 'canvas' && image.width === 24 && image.height === 24) {
        window.発動した絵.add(window.絵の識別(image));
      }
      return original.call(this, image, ...args);
    };
  });
  const errors = await open(page, rival);
  await start(page);
  const fire = button(page, 'skill', 'spark');
  await expect(fire.locator('.skill-icon')).toHaveAttribute('src', /skill-spark-icon\.png$/);
  const art = await fire.locator('.skill-icon').evaluate(async image => {
    await image.decode();
    return window.絵の識別(image);
  });
  const wasCast = () => page.evaluate(icon => window.発動した絵.has(icon), art);
  await fire.click();
  await answer(page, 'answer', false);
  await phase(page, 'battle-note');
  expect(await wasCast()).toBe(false);
  await button(page, 'after-note').click();
  await fire.click();
  await answer(page, 'answer', true);
  await expect.poll(wasCast).toBe(true);
  expect(errors).toEqual([]);
});

test('実戦で装備の威力と被ダメージ軽減が発動する', async ({ page }) => {
  const errors = await open(page, { ...rival, ownedGear: ['sword-3', 'vest-2'],
    equipped: { weapon: 'sword-3', head: null, body: 'vest-2' } }, .5);
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await expect(page.getByRole('status')).toContainText('そうびで ダメージアップ');
  await expect(page.getByRole('status')).toContainText('そうびで ダメージを へらした');
  await phase(page, 'battle');
  await expect(page.locator('#hp-now')).toHaveText('27/32');
  expect(errors).toEqual([]);
});

test('しずくんは共通攻撃モーションでため、次の手でおおなみを当てる', async ({ page }) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.drawImage;
    window.敵のコマ = [];
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (this.canvas.parentElement?.id === 'canvas' && args.length === 8 && image.width === 512 && image.height === 1024 &&
          this.getTransform().e > this.canvas.width / 2 && document.querySelector('#game').dataset.phase === 'resolving') {
        const frame = args[0] / 64 + (args[1] / 64) * 8;
        if (frame !== window.敵のコマ.at(-1)) window.敵のコマ.push(frame);
      }
      return original.call(this, image, ...args);
    };
  });
  const errors = await open(page, drop, .5);
  await page.keyboard.press('ArrowRight');
  await phase(page, 'battle');
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'battle');
  await expect(page.locator('.head-info')).toContainText('つぎは おおなみ');
  await expect(page.locator('#hp-now')).toHaveText('32/32');
  const frames = () => page.evaluate(() => window.敵のコマ.filter(frame => frame >= 64));
  const charge = await frames();
  expect(charge.length).toBeGreaterThan(0);
  expect(charge.every(frame => frame >= 80 && frame < 88)).toBe(true);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await phase(page, 'battle');
  const launched = (await frames()).slice(charge.length);
  expect(launched.length).toBeGreaterThan(0);
  expect(launched.every(frame => frame >= 80 && frame < 88)).toBe(true);
  await expect(page.locator('#hp-now')).toHaveText('25/32');
  expect(errors).toEqual([]);
});

test('リクの構えから強攻撃へ、はっぱまるは半分から回復へ進む', async ({ browser }, info) => {
  for (const leaf of [false, true]) {
    const page = await browser.newPage({ ...info.project.use });
    try {
      const errors = await open(page, leaf ? { x: 7, y: 7, facing: 'left' } : rival, leaf ? .5 : .1);
      await start(page);
      for (let i = 0; i < 2; i++) {
        await button(page, 'skill', 'spark').click();
        await answer(page, 'answer', true);
        if (leaf && i === 1) await expect(page.getByRole('status')).toContainText('ひかりの かいふく');
        await phase(page, 'battle');
      }
      if (leaf) {
        await expect(page.locator('#hp-now')).toHaveText('27/32');
      } else {
        await expect(page.locator('.head-info')).toContainText('つぎは つよい こうげき');
        await button(page, 'skill', 'spark').click();
        await answer(page, 'answer', true);
        await phase(page, 'battle');
        await expect(page.locator('#hp-now')).toHaveText('16/32');
      }
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  }
});

test('背景を読み込み済みでも、同じ相手への再挑戦でわざ選択まで進む', async ({ page }, info) => {
  const errors = await open(page, { ...rival, hp: 7 });
  await start(page);
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', false);
  await phase(page, 'battle-note');
  await tapAdvancePane(page, info, 'after-note');
  await phase(page, 'result');
  await tapAdvancePane(page, info, 'finish');
  await phase(page, 'world');
  expect((await stored(page)).map).toBe(STARTER_HOME);
  await expect(button(page, 'interact')).toHaveAccessibleName('外に出る');
  await button(page, 'interact').click();
  expect((await stored(page)).map).toBe('street');
  for (const [key, axis, value] of [['Right', 'x', 7], ['Down', 'y', 2], ['Right', 'x', 8], ['Down', 'y', 7], ['Right', 'x', 12]]) {
    await expect.poll(async () => {
      const before = (await stored(page))[axis];
      if (before !== value) await page.keyboard.press(`Arrow${key}`);
      return (await stored(page))[axis];
    }, { intervals: [155] }).toBe(value);
  }
  await expect(button(page, 'interact')).toHaveAttribute('data-icon', 'battle', { timeout: 7500 });
  await start(page);
  await expect(page.getByRole('heading', { name: 'リクとの対戦' })).toBeVisible();
  await button(page, 'skill', 'spark').click();
  await phase(page, 'attack-quiz');
  expect(errors).toEqual([]);
});

test('装備のドット絵は町と戦闘で人物と同じコマを描き、上向きの武器を体の奥に置く', async ({ page }, info) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.drawImage;
    const request = window.requestAnimationFrame;
    let drawGroups;
    window.装備描画記録 = [];
    window.requestAnimationFrame = callback => request.call(window, now => {
      drawGroups = new Map();
      try { callback(now); } finally {
        for (const pieces of drawGroups.values()) {
          if (pieces.length === 4 && pieces.filter(piece => piece.gear).length === 3) {
            window.装備描画記録.push(pieces);
            if (window.装備描画記録.length > 200) window.装備描画記録.shift();
          }
        }
        drawGroups = null;
      }
    });
    CanvasRenderingContext2D.prototype.drawImage = function(source, ...args) {
      if (drawGroups && args.length === 8 && this.canvas.parentElement?.id === 'canvas') {
        const [sx, sy, w, h] = args;
        const gear = w === 112 && h === 80 && source.width === 896;
        if (gear || (w === 64 && h === 64 && source.width === 512 && source.height === 1024)) {
          const { e: x, f: y } = this.getTransform();
          const point = `${x},${y}`;
          if (!drawGroups.has(point)) drawGroups.set(point, []);
          drawGroups.get(point).push({ gear, frame: sx / w + 8 * sy / h, x, y });
        }
      }
      return original.call(this, source, ...args);
    };
  });
  const errors = await open(page, { ...rival, ownedGear: ['sword-1', 'cap-1', 'vest-1'],
    equipped: { weapon: 'sword-1', head: 'cap-1', body: 'vest-1' } });
  const frames = () => page.evaluate(() => window.装備描画記録);
  const sameFrame = sample => sample.every(piece =>
    piece.frame === sample[0].frame && piece.x === sample[0].x && piece.y === sample[0].y);
  await expect.poll(async () => [...new Set((await frames()).filter(sameFrame).map(sample => sample[0].frame))].length).toBeGreaterThan(2);
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-新装備-探索.png' });
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await frames()).some(sample => sameFrame(sample) && sample[0].gear)).toBe(true);
  await expect.poll(async () => {
    if ((await stored(page)).y !== 7) await page.keyboard.press('ArrowDown');
    return (await stored(page)).y;
  }, { intervals: [155] }).toBe(7);
  await expect(button(page, 'interact')).toHaveAttribute('data-icon', 'battle', { timeout: 7500 });
  await start(page);
  if (info.project.name === 'iphone-webkit') await page.screenshot({ path: 'preview/一丁目-新装備-戦闘.png' });
  await button(page, 'skill', 'spark').click();
  await answer(page, 'answer', true);
  await expect.poll(async () => (await frames()).some(sample => sameFrame(sample) && sample[0].frame >= 96)).toBe(true);
  await expect.poll(async () => (await frames()).some(sample => sameFrame(sample) && sample[0].frame >= 64 && sample[0].frame < 96)).toBe(true);
  expect(errors).toEqual([]);
});
