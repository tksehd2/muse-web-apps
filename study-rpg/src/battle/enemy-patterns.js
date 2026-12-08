import { damageFor } from '../rules.js';

// わざが演出と行動を持ち、敵は使う順番だけ持つ。
export const ENEMY_SKILLS = Object.freeze({
  'water-shot': { style: 'english' },
  'big-wave': { name: 'おおなみ', style: 'english', projectile: 'wave', extra: 2, shake: .007,
    charge: { tint: 0x83d9ff } },
  'ember-strike': { style: 'math' },
  'strong-hit': { name: 'つよい こうげき', style: 'math', extra: 2, shake: .006,
    charge: { tint: 0xffc986, incoming: .75 } },
  'leaf-strike': { style: 'japanese' },
  'leaf-renew': { name: 'ひかりの かいふく', heal: 6 },
});

const rollPlayerHit = (skill, battle, player, rng) => damageFor(skill, battle.foe, rng, player);
const chargedSkill = battle => ENEMY_SKILLS[battle.memory?.charged];

function enemyStrike(battle, skill = {}) {
  return {
    kind: 'strike', name: skill.name, damage: battle.foe.power + (skill.extra ?? 0),
    element: battle.foe.element, defenseSubject: battle.foe.subject, style: skill.style ?? 'hit',
    projectile: skill.projectile, charged: !!skill.charge, shake: skill.shake ?? 0,
  };
}

function executeSkill(battle, id) {
  if (!Object.hasOwn(ENEMY_SKILLS, id)) throw new Error(`敵のわざがありません: ${id}`);
  const skill = ENEMY_SKILLS[id];
  return skill.heal ? { kind: 'recover', name: skill.name, amount: skill.heal } : enemyStrike(battle, skill);
}

// 新しい敵は battlePlan で既存のわざを組み合わせる。新しい効果だけ種類を足す。
export const ENEMY_PATTERNS = Object.freeze({
  standard: { playerHit: rollPlayerHit, choose: enemyStrike },
  rotation: {
    hint: battle => chargedSkill(battle) ? `つぎは ${chargedSkill(battle).name}` : '',
    playerHit(skill, battle, player, rng) {
      const hit = rollPlayerHit(skill, battle, player, rng);
      const multiplier = chargedSkill(battle)?.charge?.incoming;
      if (!multiplier || hit.instant) return hit;
      return { ...hit, damage: Math.max(1, Math.floor(hit.damage * multiplier)), braced: true };
    },
    choose(battle) {
      const plan = battle.foe.battlePlan;
      const memory = battle.memory;
      if (memory.charged) {
        const id = memory.charged;
        delete memory.charged;
        return executeSkill(battle, id);
      }
      if (plan.onceBelow && !memory.usedBelow && battle.hp <= battle.foe.hp * plan.onceBelow.fraction) {
        memory.usedBelow = true;
        return executeSkill(battle, plan.onceBelow.skill);
      }
      const index = (memory.cursor ?? 0) % plan.cycle.length;
      const id = plan.cycle[index];
      memory.cursor = index + 1;
      const skill = ENEMY_SKILLS[id];
      if (skill?.charge) {
        memory.charged = id;
        return { kind: 'charge', name: skill.name, tint: skill.charge.tint };
      }
      return executeSkill(battle, id);
    },
  },
});

export const ENEMY_ACTIONS = Object.freeze({
  strike: {
    defensible: true,
    message: (move, battle) => `${battle.foe.name}の${move.name ?? '攻撃'}！`,
    run: (move, context) => context.hitPlayer(move.damage, move.element, move),
  },
  charge: {
    message: (move, battle) => `${battle.foe.name}が ちからを ためている！`,
    run: (move, context) => context.arena.prepareFoe(move.tint),
  },
  recover: {
    message: (move, battle) => `${battle.foe.name}の ${move.name}！`,
    async run(move, context) {
      await context.arena.recoverFoe(move.amount);
      context.restoreEnemy(move.amount);
    },
  },
});

function patternFor(battle, patterns) {
  const key = battle.foe.battlePattern ?? (battle.foe.battlePlan ? 'rotation' : 'standard');
  if (!Object.hasOwn(patterns, key)) throw new Error(`敵の戦闘パターンがありません: ${key}`);
  return patterns[key];
}

export function playerHitFor(skill, battle, player, patterns = ENEMY_PATTERNS, rng = Math.random) {
  return (patternFor(battle, patterns).playerHit ?? ENEMY_PATTERNS.standard.playerHit)(skill, battle, player, rng);
}

export const enemyHint = battle => patternFor(battle, ENEMY_PATTERNS).hint?.(battle) ?? '';

export function prepareEnemyTurn(battle, patterns = ENEMY_PATTERNS, actions = ENEMY_ACTIONS) {
  battle.enemyTurns++;
  const move = patternFor(battle, patterns).choose(battle);
  if (!Object.hasOwn(actions, move.kind)) throw new Error(`敵の行動がありません: ${move.kind}`);
  const action = actions[move.kind];
  return {
    message: action.message(move, battle),
    defenseSubject: action.defensible ? move.defenseSubject : undefined,
    style: move.style, projectile: move.projectile, charged: move.charged,
    run: context => action.run(move, context),
  };
}
