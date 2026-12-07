import './style.css';
import { makePanels } from './panels.js';
import { createScenes } from './scenes.js';
import {
  SKILL_BY_ID, TUNING, makeQuiz, readSave, writeSave, openChest, rollDefense,
  damageFor, recordMiss, rewardFor, maxHp, spawn,
} from './rules.js';
import { DIRECTIONS, bootResidents, canStep, armResidents, advanceResidents, roomFor, targetAt } from './world.js';

const ui = makePanels();
const state = readSave(window.localStorage);
const residents = bootResidents(state);
if ((!roomFor(state.map) && state.map !== 'street') || state.hp <= 0) {
  Object.assign(state, spawn, { hp: maxHp(state.level) });
}
const bridge = { state, residents, target: () => targetAt(state, residents), muted: !!state.muted, onReady };
const scenes = createScenes(bridge);

let phase = 'loading', battle, quiz, chosenSkill, guardDeadline = 0, guardFrame = 0;
let page = 0, slot = 0, dialogue, saved = true;
let moveAfter = 0, chestTimer, residentTimer, heldMove;
const MOVE_SPACING_MS = 138;
const HOLD_DELAY_MS = 225;
const HOLD_REPEAT_MS = 150;

const wait = delay => new Promise(resolve => setTimeout(resolve, delay));
const setPhase = next => {
  if (phase === 'world' && next !== 'world') {
    stopHold();
    clearTimeout(residentTimer);
    bridge.world.stopResidentWalks();
  }
  phase = next;
  ui.game.dataset.phase = next;
};
const persist = () => { saved = writeSave(window.localStorage, state); };
const mapName = () => roomFor(state.map)?.house.title ?? '豊洲一丁目';

function onReady() {
  persist();
  enterWorld(true);
}

function enterWorld(area = false) {
  stopHold();
  setPhase('world');
  restartResidentClock();
  ui.world(state, mapName(), bridge.target());
  if (area) ui.enterArea(mapName());
  scheduleChestRefresh();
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
    const changed = advanceResidents(state, residents, performance.now());
    if (changed.length) {
      bridge.world.refreshResidents(changed);
      ui.updateWorld(bridge.target());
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
    hold.timer = setTimeout(repeat, HOLD_REPEAT_MS);
  };
  hold.timer = setTimeout(repeat, HOLD_DELAY_MS);
}

function scheduleChestRefresh() {
  clearTimeout(chestTimer);
  const chest = roomFor(state.map)?.chest;
  const remaining = chest ? (state.chests[chest.id] ?? 0) - Date.now() : 0;
  if (remaining > 0) {
    chestTimer = setTimeout(() => {
      if (phase === 'world' && (state.chests[chest.id] ?? 0) <= Date.now()) refreshWorld();
    }, remaining + 40);
  }
}

function step(dir) {
  if (phase !== 'world' || !DIRECTIONS[dir] || performance.now() < moveAfter) return;
  const { dx, dy } = DIRECTIONS[dir];
  const turned = state.facing !== dir;
  state.facing = dir;
  const nextX = state.x + dx, nextY = state.y + dy;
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
  const target = bridge.target();
  if (!target) return;
  switch (target.kind) {
    case 'door': {
      const room = roomFor(target.house.id);
      Object.assign(state, { map: room.house.id, ...room.entry, facing: 'up' });
      refreshWorld();
      persist();
      enterWorld(true);
      break;
    }
    case 'exit':
      Object.assign(state, { map: 'street', x: target.house.x + 2, y: target.house.y + 4, facing: 'up' });
      refreshWorld();
      persist();
      enterWorld(true);
      break;
    case 'chest': {
      const reward = openChest(state, target);
      if (reward.gold) {
        bridge.sound('coin');
        bridge.world.float(target.x, target.y, `+${reward.gold}G`);
        refreshWorld();
        persist();
        scheduleChestRefresh();
      } else {
        dialogue = { name: '宝箱', lines: [`からっぽ。あと ${Math.ceil(reward.remaining / 60_000)} 分ほどでもう一度開けられるよ。`], cursor: 0 };
        showTalk();
      }
      break;
    }
    case 'talk':
      dialogue = { name: target.name, lines: target.lines, cursor: 0 };
      showTalk();
      break;
    case 'foe':
      startBattle(target);
      break;
  }
}

function showTalk() {
  setPhase('talk');
  ui.talk(dialogue.name, dialogue.lines[dialogue.cursor], dialogue.cursor + 1 < dialogue.lines.length);
}

function nextTalk() {
  if (++dialogue.cursor < dialogue.lines.length) showTalk();
  else {
    dialogue = null;
    enterWorld();
  }
}

function transition() {
  ui.curtain.classList.remove('transition');
  // スタイルを確定し、同じ演出を繰り返せるようにする。
  void ui.curtain.offsetWidth;
  ui.curtain.classList.add('transition');
  return wait(285);
}

async function startBattle(foe) {
  battle = { foe, hp: foe.hp, won: false };
  setPhase('transition');
  ui.message(foe.name, foe.duel ? '対戦スタート！' : 'バトルスタート！');
  await transition();
  await scenes.open(foe);
  ui.enterArea(foe.duel ? '対戦' : 'バトル');
  showBattle();
}

function showBattle() {
  setPhase('battle');
  ui.battle(state, battle.foe);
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
    await takeHit();
    showBattleNote(activeQuiz, selected);
    return;
  }

  state.correct[activeQuiz.subject]++;
  lockedBattle('自分のターン', `正解！ ${skill.name}！`);
  if (skill.heal) {
    const amount = Math.min(maxHp(state.level) - state.hp, skill.heal);
    await bridge.arena.heal(amount);
    state.hp += amount;
    ui.hp(state);
  } else {
    const { weak, damage } = damageFor(skill, battle.foe, state.level);
    await bridge.arena.strike({ subject: skill.subject, amount: damage, weak });
    battle.hp = Math.max(0, battle.hp - damage);
    bridge.arena.showEnemyHp(battle.hp);
    if (battle.hp === 0) {
      await winBattle();
      return;
    }
  }
  persist();

  // 自分の出題をまちがえたときの反撃は、この抽選に含めない。
  lockedBattle('相手のターン', `${battle.foe.name}の攻撃！`);
  await wait(215);
  if (rollDefense(state)) {
    persist();
    showDefense();
  } else {
    persist();
    await takeHit();
    continueBattle();
  }
}

async function takeHit() {
  const amount = battle.foe.power;
  await bridge.arena.strike({ fromEnemy: true, amount });
  state.hp = Math.max(0, state.hp - amount);
  ui.hp(state);
  persist();
}

function showDefense() {
  quiz = makeQuiz(battle.foe.subject);
  setPhase('defense');
  ui.message('相手のターン', 'ゲーム画面で答えて、攻撃をふせごう。');
  const { bar, clock } = ui.showDefense(quiz);
  guardDeadline = performance.now() + TUNING.defenseTimeMs;
  let lastSeconds;
  const tick = now => {
    if (phase !== 'defense') return;
    const remaining = Math.max(0, guardDeadline - now);
    const fraction = remaining / TUNING.defenseTimeMs;
    bar.style.transform = `scaleX(${fraction})`;
    bar.classList.toggle('short', fraction < .28);
    const seconds = Math.ceil(remaining / 1000);
    if (seconds !== lastSeconds) {
      clock.textContent = `あと ${seconds} 秒`;
      bar.parentElement.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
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
  quiz = null;
  cancelAnimationFrame(guardFrame);
  ui.hideDefense();
  if (selected === activeQuiz.answer) {
    state.correct[activeQuiz.subject]++;
    persist();
    lockedBattle('相手のターン', '防御成功！ ダメージなし！');
    await bridge.arena.guard();
    showBattle();
    return;
  }
  lockedBattle('相手のターン', expired ? '時間切れ！' : '防御失敗！');
  await takeHit();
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
  state.defeated[foe.id] = state.steps + TUNING.respawnAfterSteps;
  const reward = rewardFor(state, foe);
  persist();
  ui.hp(state);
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
    Object.assign(state, spawn, { hp: maxHp(state.level) });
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
  const skill = SKILL_BY_ID[id];
  if (!skill || state.correct[skill.subject] < skill.need) return;
  const previous = state.loadout.indexOf(id);
  if (previous !== -1) state.loadout[previous] = state.loadout[slot];
  state.loadout[slot] = id;
  persist();
  showLoadout();
}

const commands = {
  world: { move: step, interact: useAction, 'open-menu': showMenu },
  talk: { 'talk-next': nextTalk },
  menu: {
    world: () => enterWorld(),
    'menu-summary': () => ui.toggleMenuSummary(),
    sound: () => { bridge.muted = state.muted = !state.muted; persist(); showMenu(); },
    loadout: showLoadout,
    review: () => { page = 0; showReview(); },
  },
  loadout: { slot: arg => { slot = Number(arg); page = 0; showSkillPage(); }, menu: showMenu },
  'choose-skill': { 'skill-page': arg => { page = Number(arg); showSkillPage(); }, equip: setSkill, loadout: showLoadout },
  review: { 'note-page': arg => { page = Number(arg); showReview(); }, menu: showMenu },
  battle: { skill: chooseSkill },
  'attack-quiz': { answer: arg => submitAttack(Number(arg)), 'cancel-quiz': () => { quiz = chosenSkill = null; showBattle(); } },
  defense: { 'guard-answer': arg => submitGuard(Number(arg)) },
  'battle-note': { 'after-note': continueBattle },
  result: { finish: returnToTown },
};

ui.game.addEventListener('click', event => {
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
    if (phase === 'attack-quiz') commands[phase]['cancel-quiz']();
    else if (phase === 'talk' || phase === 'menu') enterWorld();
    else if (phase === 'world' || phase === 'loadout' || phase === 'review') showMenu();
    else if (phase === 'choose-skill') showLoadout();
  }
});
window.addEventListener('keyup', event => {
  const key = keyName(event.key);
  if (keys[key]) stopHold('key:' + key);
});
