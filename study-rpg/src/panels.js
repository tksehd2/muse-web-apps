import { SKILL_BY_ID, SKILLS, SUBJECTS, expForNext, maxHp } from './rules.js';

const html = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const button = (label, cmd, { arg = '', primary = false, disabled = false } = {}) =>
  `<button type="button" class="action${primary ? ' primary' : ''}" data-cmd="${cmd}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>${html(label)}</button>`;
const heading = (title, meta = '', level = 'h2') =>
  `<div class="panel-head"><${level} class="section-name">${html(title)}</${level}><span class="head-info">${html(meta)}</span></div>`;
const panel = (title, body, footer = '', meta = '', level = 'h2') =>
  `<div class="ui ${footer ? 'has-footer' : ''}">${heading(title, meta, level)}${body}${footer ? `<div class="footer">${footer}</div>` : ''}</div>`;

// 中央ボタンの図柄は状況だけを示し、説明文は画面に足さない。
const ACTION_MARKS = {
  idle: '<path fill="currentColor" stroke="none" d="m12 5 7 7-7 7-7-7z"/>',
  talk: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></g>',
  battle: '<path d="m20 4-1.2 5.6-8.2 8.2-3.4-3.4 8.2-8.2L20 4ZM5.3 12.8l6 6m-3-3-4.6 4.6"/>',
  door: '<path d="M4 20h16M6.5 20V4h11v16m-3-7h.6"/>',
  chest: '<path d="M3 10h18v9H3zM3 10V8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2m-11 0v4h4v-4"/>',
};
const ACTION_SVG = `<svg class="interact-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ACTION_MARKS.idle}</svg>`;

function choices(quiz, command) {
  return `<div class="choices">${quiz.options.map((answer, i) =>
    `<button type="button" class="choice" data-cmd="${command}" data-arg="${i}">${html(answer)}</button>`).join('')}</div>`;
}

function skillButton(skill, command, arg, detail, weak = false, disabled = false) {
  if (!skill) return `<button type="button" class="skill" disabled><span class="label">未設定</span></button>`;
  return `<button type="button" class="skill" style="--accent:${SUBJECTS[skill.subject].accent}" data-cmd="${command}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>
    <span class="icon" aria-hidden="true">${skill.mark}</span><span class="label">${skill.name}</span><small>${html(detail)}${weak ? ' <em>弱点 ×2</em>' : ''}</small>
  </button>`;
}

function noteBox(note) {
  if (!note) return '<div class="panel-body textbox">まだまちがいノートは空だよ。</div>';
  return `<div class="panel-body note-box">
    <p class="prompt">${html(note.question)}</p>
    <div class="answer-line"><span class="incorrect">自分の答え：${html(note.selected ?? '未回答')}</span><span class="correct">正解：${html(note.answer)}</span></div>
    <p class="explain">${html(note.explanation)}</p>
  </div>`;
}

export function makePanels() {
  const game = document.querySelector('#game');
  const content = document.querySelector('#panel-content');
  const defense = document.querySelector('#defense-layer');
  const area = document.querySelector('.area-tag');
  const areaName = document.querySelector('#area-name');
  const hpValue = document.querySelector('#hp-now');
  const hpFill = document.querySelector('#hp-fill');
  const hpMeter = hpFill.parentElement;
  const curtain = document.querySelector('#curtain');
  let areaTimer;

  return {
    game, defense, curtain,
    enterArea(name) {
      areaName.textContent = name;
      area.classList.remove('quiet');
      clearTimeout(areaTimer);
      areaTimer = setTimeout(() => area.classList.add('quiet'), 3200);
    },
    hp(state) {
      const capacity = maxHp(state.level);
      hpValue.textContent = `${state.hp} / ${capacity}`;
      hpMeter.setAttribute('aria-valuemax', capacity);
      hpMeter.setAttribute('aria-valuenow', state.hp);
      hpFill.style.width = `${100 * state.hp / capacity}%`;
      hpFill.classList.toggle('low', state.hp <= capacity * .32);
    },
    updateWorld(target) {
      const center = content.querySelector('.interact');
      if (!center) return;
      center.classList.toggle('ready', !!target);
      center.setAttribute('aria-disabled', String(!target));
      const labels = { door: '家に入る', exit: '外に出る', chest: '宝箱を調べる', foe: target?.duel ? '対戦する' : '戦う', talk: '話す・読む' };
      center.setAttribute('aria-label', target ? labels[target.kind] : 'アクション');
      const icon = target?.kind === 'foe' ? 'battle' : target?.kind === 'exit' ? 'door' : target?.kind ?? 'idle';
      if (center.dataset.icon !== icon) {
        center.dataset.icon = icon;
        center.querySelector('.interact-icon').innerHTML = ACTION_MARKS[icon];
      }
    },
    world(state, mapName, target) {
      const arrows = [['up', '▲', '上'], ['left', '◀', '左'], ['right', '▶', '右'], ['down', '▼', '下']];
      content.innerHTML = panel('豊洲クイズ探検', `<div class="panel-body walk-ui">
        <div class="dpad" aria-label="十字キー">${arrows.map(([dir, icon, label]) =>
          `<button type="button" class="direction" data-dir="${dir}" data-cmd="move" data-arg="${dir}" aria-label="${label}">${icon}</button>`).join('')}
          <button type="button" class="direction interact" data-cmd="interact" data-icon="idle" aria-label="アクション">${ACTION_SVG}</button>
        </div>
      </div>`, '', mapName, 'h1');
      this.updateWorld(target);
      this.hp(state);
    },
    talk(name, text, more) {
      content.innerHTML = panel(name, `<p class="panel-body textbox">${html(text)}</p>`,
        button(more ? 'つぎへ' : 'とじる', 'talk-next', { primary: true }));
    },
    menu(state, saved) {
      content.innerHTML = `<div class="ui town-menu" data-menu-view="actions">
        <div class="panel-head"><h2 class="section-name">探検メニュー</h2>${button('ステータス', 'menu-summary')}</div>
        <div class="menu-values"><span>レベル ${state.level}</span><span>経験値 ${state.exp}/${expForNext(state.level)}</span><span>ゴールド ${state.gold}G</span></div>
        <p class="caption menu-save">保存：${saved ? 'このブラウザーに自動保存' : '利用できません'}</p>
        <div class="menu-actions">
          ${button('わざの入れかえ', 'loadout')}${button('まちがいノート', 'review')}
          ${button(state.muted ? '音：切' : '音：入', 'sound')}${button('もどる', 'world', { primary: true })}
        </div>
      </div>`;
    },
    toggleMenuSummary() {
      const menu = content.querySelector('.town-menu');
      const showStats = menu.dataset.menuView !== 'stats';
      menu.dataset.menuView = showStats ? 'stats' : 'actions';
      menu.querySelector('[data-cmd="menu-summary"]').textContent = showStats ? '操作へ' : 'ステータス';
    },
    loadout(state) {
      content.innerHTML = panel('わざの入れかえ', `<div class="panel-body skills">${state.loadout.map((id, i) =>
        skillButton(SKILL_BY_ID[id], 'slot', i, `${i + 1}番　${SUBJECTS[SKILL_BY_ID[id]?.subject]?.label ?? ''}`)).join('')}</div>`,
      `<span class="caption">入れかえる場所をえらぼう</span>${button('もどる', 'menu', { primary: true })}`);
    },
    pickSkill(state, slot, page) {
      const list = SKILLS.slice(page * 4, page * 4 + 4);
      const last = Math.ceil(SKILLS.length / 4) - 1;
      content.innerHTML = panel(`${slot + 1}番のわざ`, `<div class="panel-body skills">${list.map(skill => {
        const unlocked = state.correct[skill.subject] >= skill.need;
        const detail = unlocked ? (state.loadout.includes(skill.id) ? 'セット済み' : SUBJECTS[skill.subject].label) :
          `${SUBJECTS[skill.subject].label} 正解 ${state.correct[skill.subject]}/${skill.need}`;
        return skillButton(skill, 'equip', skill.id, detail, false, !unlocked);
      }).join('')}</div>`, `${button('前', 'skill-page', { arg: page - 1, disabled: page === 0 })}
      <span class="caption">${page + 1}/${last + 1}</span>${button('次', 'skill-page', { arg: page + 1, disabled: page === last })}
      ${button('もどる', 'loadout')}`);
    },
    review(notes, page) {
      content.innerHTML = panel('まちがいノート', noteBox(notes[page]), `${button('前', 'note-page', { arg: page - 1, disabled: page === 0 })}
        <span class="caption">${notes.length ? page + 1 : 0}/${notes.length}</span>
        ${button('次', 'note-page', { arg: page + 1, disabled: page + 1 >= notes.length })}
        ${button('もどる', 'menu', { primary: true })}`);
    },
    battle(state, foe) {
      content.innerHTML = panel(foe.name + (foe.duel ? 'との対戦' : 'とのバトル'), `<div class="panel-body skills">${state.loadout.map(id => {
        const skill = SKILL_BY_ID[id];
        const detail = skill && `${SUBJECTS[skill.subject].label} ・ ${skill.heal ? '回復' : skill.tier ? 'むずかしい' : 'ふつう'}`;
        return skillButton(skill, 'skill', id, detail, skill && !skill.heal && skill.subject === foe.weakness);
      }).join('')}</div>`, '', '自分のターン');
    },
    attackQuiz(skill, quiz) {
      content.innerHTML = panel(skill.name, `<div class="panel-body quiz-body"><p class="question">${html(quiz.question)}</p>${choices(quiz, 'answer')}</div>`,
        `<span class="caption">${html(quiz.prompt)}</span>${button('やめる', 'cancel-quiz')}`, SUBJECTS[skill.subject].label);
    },
    showDefense(quiz) {
      defense.innerHTML = `<div class="defense-card" aria-labelledby="defense-title">
        <div class="panel-head"><h2 id="defense-title">防御チャンス！</h2><small id="defense-seconds"></small></div>
        <div class="timer" role="progressbar" aria-label="残り時間"><i></i></div>
        <p class="caption">${html(quiz.prompt)}</p><p class="question">${html(quiz.question)}</p>
        ${choices(quiz, 'guard-answer')}
      </div>`;
      defense.hidden = false;
      return { bar: defense.querySelector('i'), clock: defense.querySelector('#defense-seconds') };
    },
    hideDefense() {
      defense.hidden = true;
      defense.replaceChildren();
    },
    battleNote(note) {
      content.innerHTML = panel('まちがいノート', noteBox(note), button('つぎへ', 'after-note', { primary: true }));
    },
    message(title, text) {
      content.innerHTML = panel(title, `<p class="panel-body plain-message" role="status">${html(text)}</p>`);
    },
    result(name, rewards, state) {
      const title = rewards ? '勝利！' : '力つきた…';
      const text = rewards ? `＋${rewards.gold}G　＋${rewards.exp} EXP` : '一丁目の広場にもどるよ。';
      content.innerHTML = panel(title, `<div class="panel-body result-box"><p class="headline">${html(text)}</p>
        ${rewards?.levelUp ? `<p>レベル ${state.level} に上がった！</p>` : `<p class="caption">${html(name)}</p>`}</div>`,
      button('探検にもどる', 'finish', { primary: true }));
    },
  };
}
