import './style.css';
import { makePanels } from './panels.js';
import { createScenes } from './scenes.js';
import { enemyHint, playerHitFor, prepareEnemyTurn } from './battle/enemy-patterns.js';
import { makeFieldRunner, nextFieldRefresh } from './field/interactions.js';
import { GEAR_BY_ID, GEAR_SLOTS, purchaseGear, setGear } from './equipment.js';
import { SHOP_ROLES } from './content/shops.js';
import { APPEARANCES, cleanHeroName } from './hero-identity.js';
import { titleRandom } from './title-motion.js';
import { awardDecor, DECOR_BY_ID, inPlacement, placeFurniture, storeFurniture, wearCosmetic } from './housing.js';
import {
  SKILL_BY_ID, TUNING, makeQuiz, freshSave, readSave, writeSave, rollDefense,
  recordMiss, rewardFor, playerMaxHp, healingFor, incomingDamageFor, equipSkill, purchaseSkill, spawn,
} from './rules.js';
import { DIRECTIONS, bootResidents, canStep, chaseContactAt, armResidents, advanceResidents, fieldObjectsFor, homeRespawn, isBlocked, roomFor, targetAt } from './world.js';

const ui = makePanels();
const state = readSave(window.localStorage);
const initialRoom = roomFor(state.map);
const residents = bootResidents(state);
if (state.hp <= 0) {
  Object.assign(state, homeRespawn(state) ?? spawn, { hp: playerMaxHp(state) });
} else if (!initialRoom && state.map !== 'street') {
  Object.assign(state, spawn, { hp: playerMaxHp(state) });
} else if (initialRoom?.theme === 'shop' && isBlocked(state.map, state.x, state.y, state)) {
  // 改装前にいた場所が新しいカウンターに重なるときは、店の入口から再開する。
  Object.assign(state, initialRoom.entry, { facing: 'up' });
}
const bridge = { state, residents, target: () => targetAt(state, residents), muted: !!state.muted, onReady };
const scenes = createScenes(bridge);

let phase = 'loading', battle, quiz, chosenSkill, guardDeadline = 0, guardFrame = 0;
let page = 0, slot = 0, dialogue, saved = true;
let gearSlot = 'weapon';
let shopRole;
let selectedDecor = null;
let worldReady = false, waitingToOpen = false;
const randomTitleSkin = titleRandom() < .5 ? 'male' : 'female';
let moveAfter = 0, fieldTimer, residentTimer, heldMove;
const MOVE_SPACING_MS = 138;
const HOLD_DELAY_MS = 225;
const HOLD_REPEAT_MS = 150;

const wait = delay => new Promise(resolve => setTimeout(resolve, delay));
const setPhase = next => {
  if (phase === 'talk' && next !== 'talk') {
    ui.cancelTalkReveal();
    dialogue = null;
  }
  if (phase === 'world' && next !== 'world') {
    stopHold();
    clearTimeout(residentTimer);
    bridge.world.stopResidentWalks();
  }
  phase = next;
  ui.game.dataset.phase = next;
};
const persist = () => {
  saved = writeSave(window.localStorage, state);
  ui.status(state);
};
const mapName = () => roomFor(state.map)?.house.title ?? '豊洲一丁目';
const runFieldAction = makeFieldRunner();
const fieldContext = {
  state, now: Date.now,
  enterHouse, exitHouse, startBattle, openShop, openDecoration,
  showDialogue(value) { dialogue = value; showTalk(); },
  playSound: name => bridge.sound(name),
  floatAt: (x, y, text) => bridge.world.float(x, y, text),
  worldEffect: (effect, target) => effect(bridge.world, target),
  fieldChanged() {
    refreshWorld();
    persist();
    scheduleFieldRefresh();
  },
};

function onReady() {
  worldReady = true;
  if (waitingToOpen) void revealAdventure();
}

function showTitle() {
  setPhase('title');
  ui.title(state.starterSubject ? state : { appearance: randomTitleSkin });
}

function openCharacterCreator() {
  setPhase('character-create');
  ui.characterCreate(randomTitleSkin);
}

function createCharacter(form) {
  const data = new FormData(form);
  const name = cleanHeroName(data.get('name')), appearance = data.get('appearance');
  if (!name || !APPEARANCES.includes(appearance)) {
    ui.titleStatus('なまえと みためを えらんでね。');
    return;
  }
  const initial = freshSave(data.get('subject'), { name, appearance });
  if (!initial.starterSubject) return;
  Object.assign(state, initial);
  ui.title(state);
  startAdventure();
}

function startAdventure() {
  if (!state.starterSubject || phase === 'adventure-opening') return;
  setPhase('adventure-opening');
  ui.game.querySelector('[data-cmd="start-adventure"]')?.setAttribute('disabled', '');
  if (!worldReady) {
    waitingToOpen = true;
    ui.titleStatus('まちを よみこみ中…');
  } else void revealAdventure();
}

async function revealAdventure() {
  waitingToOpen = false;
  ui.titleStatus('');
  refreshWorld();
  persist();
  ui.world(mapName(), bridge.target());
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await ui.revealAdventure(bridge.world.heroClientPoint());
  enterWorld(true);
}

function enterWorld(area = false) {
  stopHold();
  setPhase('world');
  restartResidentClock();
  ui.world(mapName(), bridge.target());
  if (area) ui.enterArea(mapName());
  scheduleFieldRefresh();
}

function refreshWorld(animate = false) {
  bridge.world.refresh(animate);
  if (phase === 'world') ui.updateWorld(bridge.target());
}

const isOutside = () => phase === 'world' && state.map === 'street' && !document.hidden;

function restartResidentClock() {
  clearTimeout(residentTimer);
  if (!isOutside()) return;
  armResidents(state, residents, performance.now());
  bridge.world.refreshResidents(residents, false);
  scheduleResidentTick();
}

function scheduleResidentTick() {
  if (!isOutside()) return;
  const next = Math.min(...residents.map(npc => npc.nextStepAt));
  if (!Number.isFinite(next)) return;
  residentTimer = setTimeout(() => {
    if (!isOutside()) return;
    const { changed, contact } = advanceResidents(state, residents, performance.now());
    if (changed.length) {
      bridge.world.refreshResidents(changed);
      ui.updateWorld(bridge.target());
    }
    if (contact) {
      startBattle(contact);
      return;
    }
    scheduleResidentTick();
  }, Math.max(1, next - performance.now()));
}

function stopHold(source) {
  if (!heldMove || (source !== undefined && source !== heldMove.source)) return;
  clearTimeout(heldMove.timer);
  heldMove = null;
}

function startHold(dir, source) {
  if (phase !== 'world' || heldMove?.source === source) return;
  stopHold();
  const hold = { source };
  heldMove = hold;
  step(dir);
  const repeat = () => {
    if (heldMove !== hold || phase !== 'world') return;
    step(dir);
    if (heldMove === hold) hold.timer = setTimeout(repeat, HOLD_REPEAT_MS);
  };
  if (heldMove === hold) hold.timer = setTimeout(repeat, HOLD_DELAY_MS);
}

function scheduleFieldRefresh() {
  clearTimeout(fieldTimer);
  const now = Date.now();
  const next = nextFieldRefresh(fieldObjectsFor(state.map), state, now);
  if (!Number.isFinite(next)) return;
  fieldTimer = setTimeout(() => {
    if (phase !== 'world') return;
    refreshWorld();
    scheduleFieldRefresh();
  }, next - now + 40);
}

function step(dir) {
  if (phase !== 'world' || !DIRECTIONS[dir] || performance.now() < moveAfter) return;
  const { dx, dy } = DIRECTIONS[dir];
  const turned = state.facing !== dir;
  state.facing = dir;
  const nextX = state.x + dx, nextY = state.y + dy;
  const contact = chaseContactAt(state, residents, nextX, nextY);
  if (contact) {
    contact.alerted = true;
    refreshWorld();
    startBattle(contact);
    return;
  }
  const moved = canStep(state, residents, nextX, nextY);
  if (moved) {
    state.x = nextX;
    state.y = nextY;
    if (state.map === 'street') state.steps++;
    moveAfter = performance.now() + MOVE_SPACING_MS;
    persist();
  }
  if (moved || turned) refreshWorld(moved);
}

function useAction() {
  if (phase !== 'world') return;
  runFieldAction(bridge.target(), fieldContext);
}

function enterHouse(house) {
  const room = roomFor(house.id);
  Object.assign(state, { map: room.house.id, ...room.entry, facing: 'up' });
  refreshWorld();
  persist();
  enterWorld(true);
}

function exitHouse(house) {
  Object.assign(state, { map: 'street', x: house.x + 2, y: house.y + 4, facing: 'up' });
  refreshWorld();
  persist();
  enterWorld(true);
}

function showTalk() {
  setPhase('talk');
  ui.talk(dialogue.name, dialogue.lines[dialogue.cursor], dialogue.cursor + 1 < dialogue.lines.length);
}

function nextTalk() {
  if (ui.finishTalkReveal()) return;
  if (++dialogue.cursor < dialogue.lines.length) showTalk();
  else enterWorld();
}

function transition() {
  ui.curtain.classList.remove('transition');
  // スタイルを確定し、同じ演出を繰り返せるようにする。
  void ui.curtain.offsetWidth;
  ui.curtain.classList.add('transition');
  return wait(285);
}

async function startBattle(foe) {
  if (phase !== 'world' || foe.hidden) return;
  battle = { foe, hp: foe.hp, won: false, enemyTurns: 0, memory: {}, pendingEnemyTurn: null };
  setPhase('transition');
  ui.message(foe.name, foe.duel ? '対戦スタート！' : 'バトルスタート！');
  await transition();
  await scenes.open(foe);
  ui.enterArea(foe.duel ? '対戦' : 'バトル');
  showBattle();
}

function showBattle() {
  setPhase('battle');
  ui.battle(state, battle.foe, enemyHint(battle));
}

function chooseSkill(id) {
  if (!state.loadout.includes(id) || !SKILL_BY_ID[id]) return;
  chosenSkill = SKILL_BY_ID[id];
  quiz = makeQuiz(chosenSkill.subject, chosenSkill.tier);
  setPhase('attack-quiz');
  ui.attackQuiz(chosenSkill, quiz);
}

function lockedBattle(label, message) {
  setPhase('resolving');
  ui.message(label, message);
}

async function submitAttack(index) {
  const selected = quiz.options[index];
  if (selected === undefined) return;
  const activeQuiz = quiz, skill = chosenSkill;
  quiz = chosenSkill = null;
  if (selected !== activeQuiz.answer) {
    lockedBattle('自分のターン', 'まちがい！ 相手の攻撃がくる！');
    await takeHit(battle.foe.power, battle.foe.element);
    showBattleNote(activeQuiz, selected);
    return;
  }

  bridge.arena.showSkillIcon(skill.id);
  if (skill.kind === 'heal') {
    const { amount, critical, gearBonus } = healingFor(skill, state);
    lockedBattle('自分のターン', `正解！ ${skill.name}！${critical ? ' クリティカル ×1.5！' : ''}${gearBonus ? ' そうびで かいふくアップ！' : ''}`);
    await bridge.arena.heal(amount, critical, gearBonus);
    state.hp += amount;
  } else {
    const { weak, critical, multiplier, damage, instant, gearBonus, braced } = playerHitFor(skill, battle, state);
    const bonus = [weak ? 'よわて' : '', critical ? 'クリティカル' : ''].filter(Boolean).join(' ＋ ');
    lockedBattle('自分のターン', instant ? 'そうびの わざで いちげき！' :
      `正解！ ${skill.name}！${bonus ? ` ${bonus} ×${multiplier}！` : ''}${gearBonus ? ' そうびで ダメージアップ！' : ''}${braced ? ' あいてが もちこたえた！' : ''}`);
    await bridge.arena.strike({ subject: skill.subject, amount: instant ? battle.hp : damage, weak, critical, gearBonus, instant });
    battle.hp = instant ? 0 : Math.max(0, battle.hp - damage);
    bridge.arena.showEnemyHp(battle.hp);
    if (battle.hp === 0) {
      await winBattle();
      return;
    }
  }
  persist();

  // 自分の出題をまちがえたときの反撃は、この抽選に含めない。
  const incoming = prepareEnemyTurn(battle);
  lockedBattle('相手のターン', incoming.message);
  await wait(215);
  if (incoming.defenseSubject && rollDefense(state)) {
    persist();
    await showDefense(incoming);
  } else {
    persist();
    await runEnemyTurn(incoming);
    continueBattle();
  }
}

async function takeHit(amount, element, move) {
  const damage = incomingDamageFor(state, amount, element);
  if (damage < amount) lockedBattle('相手のターン', 'そうびで ダメージを へらした！');
  await bridge.arena.strike({ fromEnemy: true, amount: damage, gearBonus: amount - damage,
    enemyStyle: move?.style, projectile: move?.projectile, charged: move?.charged, quake: move?.shake });
  state.hp = Math.max(0, state.hp - damage);
  persist();
}

function runEnemyTurn(turn) {
  return turn.run({
    battle, state, hitPlayer: takeHit, arena: bridge.arena,
    restoreEnemy(amount) {
      battle.hp = Math.min(battle.foe.hp, battle.hp + amount);
      bridge.arena.showEnemyHp(battle.hp);
    },
  });
}

async function showDefense(turn) {
  battle.pendingEnemyTurn = turn;
  setPhase('defense-intro');
  ui.message('あいての ターン', 'ゲーム画面で ガード！');
  ui.defenseIntro();
  bridge.arena.cueGuard();
  await wait(TUNING.defenseIntroMs);

  quiz = makeQuiz(turn.defenseSubject);
  setPhase('defense');
  const { bar, clock, quizView } = ui.showDefense(quiz);
  // 演出中は制限時間に入れず、解答を出した時点から計る。
  guardDeadline = performance.now() + TUNING.defenseTimeMs;
  let lastSeconds;
  const tick = now => {
    if (phase !== 'defense') return;
    const remaining = Math.max(0, guardDeadline - now);
    const fraction = remaining / TUNING.defenseTimeMs;
    bar.style.transform = `scaleX(${fraction})`;
    const seconds = Math.ceil(remaining / 1000);
    if (seconds !== lastSeconds) {
      clock.textContent = `あと ${seconds} 秒`;
      bar.parentElement.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
      const urgent = seconds > 0 && seconds <= 3;
      quizView.classList.toggle('guard-urgent', urgent);
      if (urgent) bridge.sound('guard-tick');
      lastSeconds = seconds;
    }
    if (remaining === 0) submitGuard(null);
    else guardFrame = requestAnimationFrame(tick);
  };
  tick(performance.now());
}

async function submitGuard(index) {
  if (phase !== 'defense') return;
  const activeQuiz = quiz;
  const expired = index === null || performance.now() >= guardDeadline;
  const selected = expired ? null : activeQuiz.options[index];
  if (selected === undefined) return;
  const incoming = battle.pendingEnemyTurn;
  battle.pendingEnemyTurn = null;
  quiz = null;
  cancelAnimationFrame(guardFrame);
  ui.hideDefense();
  if (selected === activeQuiz.answer) {
    lockedBattle('あいての ターン', 'バリアで こうげきを ふせごう！');
    await bridge.arena.guard(() => lockedBattle('あいての ターン', 'ダメージなし！'), incoming);
    showBattle();
    return;
  }
  lockedBattle('あいての ターン', expired ? 'じかんぎれ！' : 'こたえが ちがう！');
  await Promise.all([bridge.arena.guardLabel(false), runEnemyTurn(incoming)]);
  showBattleNote(activeQuiz, selected);
}

function showBattleNote(activeQuiz, selected) {
  const note = recordMiss(state, activeQuiz, selected);
  persist();
  setPhase('battle-note');
  ui.battleNote(note);
}

function continueBattle() {
  if (state.hp > 0) showBattle();
  else {
    setPhase('result');
    ui.result(battle.foe.name, null, state);
  }
}

async function winBattle() {
  const { foe } = battle;
  battle.won = true;
  foe.hidden = true;
  foe.alerted = false;
  state.defeated[foe.id] = state.steps + TUNING.respawnAfterSteps;
  const reward = rewardFor(state, foe);
  reward.decor = awardDecor(state.housing);
  persist();
  lockedBattle('勝利！', `${foe.name}に勝った！`);
  await bridge.arena.victory(reward);
  setPhase('result');
  ui.result(foe.name, reward, state);
}

async function returnToTown() {
  setPhase('transition');
  ui.message('豊洲一丁目', '探検にもどるよ。');
  await transition();
  if (!battle.won) {
    Object.assign(state, homeRespawn(state) ?? spawn, { hp: playerMaxHp(state) });
    persist();
  }
  scenes.close();
  battle = null;
  refreshWorld();
  enterWorld(true);
}

const showMenu = () => {
  setPhase('menu');
  ui.menu(state, saved);
};
const showLoadout = () => {
  setPhase('loadout');
  ui.loadout(state);
};
const showSkillPage = () => {
  setPhase('choose-skill');
  ui.pickSkill(state, slot, page);
};
const showReview = () => {
  setPhase('review');
  ui.review(state.notes, page);
};

function setSkill(id) {
  if (!equipSkill(state, slot, id)) return;
  persist();
  showLoadout();
}

function openShop(role) {
  if (!Object.hasOwn(SHOP_ROLES, role)) return;
  shopRole = role;
  if (SHOP_ROLES[role].type === 'skill') {
    setPhase('skill-shop');
    ui.skillShop(state, role);
  } else {
    setPhase('gear-shop');
    ui.gearShop(state, role);
  }
}

function buySkill(id) {
  if (SKILL_BY_ID[id]?.subject !== shopRole || !purchaseSkill(state, id)) return;
  bridge.sound('coin');
  persist();
  ui.skillShop(state, shopRole, id);
}

function buyGear(id) {
  if (GEAR_BY_ID[id]?.slot !== shopRole || !purchaseGear(state, id)) return;
  bridge.sound('coin');
  persist();
  ui.gearShop(state, shopRole, id);
}

function showEquipment() {
  setPhase('equipment');
  ui.equipment(state);
}

function pickEquipment(nextSlot) {
  if (!Object.hasOwn(GEAR_SLOTS, nextSlot)) return;
  setPhase('pick-equipment');
  gearSlot = nextSlot;
  ui.pickEquipment(state, gearSlot);
}

function equipGear(id) {
  if (!setGear(state, gearSlot, id || null)) return;
  state.hp = Math.min(state.hp, playerMaxHp(state));
  bridge.world.updateEquipment();
  persist();
  showEquipment();
}

function openDecoration() {
  const { house } = roomFor(state.map) ?? {};
  if (!house?.placement || !state.housing.homes.includes(house.id)) return;
  selectedDecor = null;
  setPhase('decorate-home');
  bridge.world.showDecoration(house.placement);
  ui.decoration(state.housing, selectedDecor);
}

function selectDecoration(id) {
  if (id !== 'store' && (!Object.hasOwn(DECOR_BY_ID, id) || DECOR_BY_ID[id].cosmetic || !state.housing.items[id])) return;
  selectedDecor = id;
  ui.decoration(state.housing, selectedDecor);
}

function editDecoration(point) {
  const { house } = roomFor(state.map);
  if (!selectedDecor || !point) return;
  const { x, y } = point;
  const item = DECOR_BY_ID[selectedDecor];
  const onPlayer = item && inPlacement({ x, y, width: item.width, height: item.height }, state.x, state.y);
  const stored = selectedDecor === 'store';
  const changed = stored
    ? storeFurniture(state.housing, house.id, x, y)
    : !onPlayer && placeFurniture(state.housing, house.id, house.placement, selectedDecor, x, y);
  if (changed) {
    bridge.world.refreshHousing();
    bridge.world.showDecoration(house.placement);
    persist();
  }
  if (!stored && !state.housing.items[selectedDecor]) selectedDecor = null;
  ui.decoration(state.housing, selectedDecor, changed ? (stored ? 'しまったよ！' : 'かざったよ！') :
    (stored ? 'そこに かぐは ないよ。' : 'そこには おけないよ。'));
}

function closeDecoration() {
  bridge.world.showDecoration(null);
  enterWorld();
}

function setCosmetic(id) {
  if (!wearCosmetic(state.housing, id || null)) return;
  bridge.world.updateCosmetic();
  persist();
  ui.cosmetics(state.housing);
}

const commands = {
  title: { 'new-character': openCharacterCreator, 'start-adventure': startAdventure },
  'character-create': { 'title-back': showTitle },
  world: { move: step, interact: useAction, 'open-menu': showMenu },
  talk: { 'talk-next': nextTalk },
  'skill-shop': { 'buy-skill': buySkill, 'close-shop': () => enterWorld() },
  'gear-shop': { 'buy-gear': buyGear, 'close-shop': () => enterWorld() },
  menu: {
    world: () => enterWorld(),
    'menu-summary': () => ui.toggleMenuSummary(),
    sound: () => { bridge.muted = state.muted = !state.muted; persist(); showMenu(); },
    loadout: showLoadout,
    equipment: showEquipment,
    cosmetics: () => { setPhase('cosmetics'); ui.cosmetics(state.housing); },
    review: () => { page = 0; showReview(); },
  },
  loadout: { slot: arg => { slot = Number(arg); page = 0; showSkillPage(); }, menu: showMenu },
  equipment: { 'pick-equipment': pickEquipment, menu: showMenu },
  'pick-equipment': { 'equip-gear': equipGear, equipment: showEquipment },
  'decorate-home': { 'select-decor': selectDecoration, 'close-decoration': closeDecoration },
  cosmetics: { 'wear-cosmetic': setCosmetic, menu: showMenu },
  'choose-skill': { 'skill-page': arg => { page = Number(arg); showSkillPage(); }, equip: setSkill, loadout: showLoadout },
  review: { 'note-page': arg => { page = Number(arg); showReview(); }, menu: showMenu },
  battle: { skill: chooseSkill },
  'attack-quiz': { answer: arg => submitAttack(Number(arg)), 'cancel-quiz': () => { quiz = chosenSkill = null; showBattle(); } },
  defense: { 'guard-answer': arg => submitGuard(Number(arg)) },
  'battle-note': { 'after-note': continueBattle },
  result: { finish: returnToTown },
};

ui.game.addEventListener('submit', event => {
  if (event.target.id !== 'character-form') return;
  event.preventDefault();
  if (phase === 'character-create') createCharacter(event.target);
});

ui.game.addEventListener('click', event => {
  if (phase === 'decorate-home' && event.target.closest('#canvas-frame')) {
    editDecoration(bridge.world.tileAtClient(event.clientX, event.clientY));
    return;
  }
  const button = event.target.closest('button[data-cmd]');
  if (button?.disabled || !button) return;
  // マウス・タッチの移動は押した時点で処理する。キーボード等のクリックだけ残す。
  if (button.dataset.cmd === 'move' && event.detail > 0) return;
  commands[phase]?.[button.dataset.cmd]?.(button.dataset.arg);
});

const pointerSource = id => 'pointer:' + id;
ui.game.addEventListener('pointerdown', event => {
  if (phase !== 'world' || event.button !== 0 || !event.isPrimary) return;
  const button = event.target.closest('button[data-cmd="move"]');
  if (!button) return;
  button.setPointerCapture(event.pointerId);
  startHold(button.dataset.arg, pointerSource(event.pointerId));
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  window.addEventListener(type, event => stopHold(pointerSource(event.pointerId)));
}
ui.game.addEventListener('contextmenu', event => {
  if (event.target.closest('button[data-cmd="move"]')) event.preventDefault();
});
window.addEventListener('blur', () => stopHold());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopHold();
  if (phase === 'world') {
    restartResidentClock();
    if (document.hidden) bridge.world.stopResidentWalks();
  }
});

const keys = {
  ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down',
  ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
};
const keyName = key => key.length === 1 ? key.toLowerCase() : key;
window.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const key = keyName(event.key);
  if (event.target.closest?.('.advance-hit') && event.repeat && (key === 'Enter' || key === ' ')) {
    event.preventDefault();
    return;
  }
  if (phase === 'world' && keys[key]) {
    event.preventDefault();
    if (!event.repeat) startHold(keys[key], 'key:' + key);
  } else if (phase === 'world' && (key === 'Enter' || key === ' ') && !event.target.closest?.('button')) {
    event.preventDefault();
    if (!event.repeat) useAction();
  } else if (/^[1-4]$/.test(key) && !event.repeat) {
    const index = Number(key) - 1;
    if (phase === 'battle' && state.loadout[index]) chooseSkill(state.loadout[index]);
    else if (phase === 'attack-quiz') submitAttack(index);
    else if (phase === 'defense') submitGuard(index);
  } else if (key === 'Escape' && !event.repeat) {
    if (phase === 'character-create') showTitle();
    else if (phase === 'attack-quiz') commands[phase]['cancel-quiz']();
    else if (phase === 'talk' || phase === 'menu' || phase === 'skill-shop' || phase === 'gear-shop') enterWorld();
    else if (phase === 'decorate-home') closeDecoration();
    else if (phase === 'world' || phase === 'loadout' || phase === 'review' || phase === 'equipment' || phase === 'cosmetics') showMenu();
    else if (phase === 'pick-equipment') showEquipment();
    else if (phase === 'choose-skill') showLoadout();
  }
});
window.addEventListener('keyup', event => {
  const key = keyName(event.key);
  if (keys[key]) stopHold('key:' + key);
});

showTitle();
