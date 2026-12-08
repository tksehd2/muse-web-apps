import { canEquipSkill, ELEMENTS, expForNext, hasSkill, isWeakHit, playerMaxHp, SKILL_BY_ID, SKILLS, SUBJECTS } from './rules.js';
import { GEAR, GEAR_BY_ID, GEAR_SLOTS, gearDescription, hasGear } from './equipment.js';
import { dialogueLabel, parseDialogue } from './dialogue.js';
import { fieldPresentation } from './field/interactions.js';
import { DECOR, DECOR_BY_ID } from './housing.js';
import { SHOP_ROLES } from './content/shops.js';
import { animateTitleHero } from './title-motion.js';
import { FIELD_UI_ART, PAINTED_ART, WORLD_ART } from './content/art.js';

const html = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const artRoot = import.meta.env.BASE_URL + 'art/';
const painted = artRoot + PAINTED_ART;
const uiPicture = (id, className = 'ui-icon') =>
  `<img class="${className}" src="${painted}ui-${id}.png" alt="" draggable="false">`;
const icon = (kind, id, label = '') =>
  `<img class="${kind}-icon" src="${painted}${kind}-${html(id)}-icon.png" alt="${html(label)}">`;
const button = (label, cmd, { arg = '', primary = false, disabled = false } = {}) =>
  `<button type="button" class="action${primary ? ' primary' : ''}" data-cmd="${cmd}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>${html(label)}</button>`;
const heading = (title, meta = '', level = 'h2') =>
  `<div class="panel-head"><${level} class="section-name">${html(title)}</${level}><span class="head-info">${typeof meta === 'string'
    ? html(meta) : icon('element', meta.element) + html(meta.text)}</span></div>`;
const panel = (title, body, footer = '', meta = '', level = 'h2') =>
  `<div class="ui ${footer ? 'has-footer' : ''}">${heading(title, meta, level)}${body}${footer ? `<div class="footer">${footer}</div>` : ''}</div>`;
const advanceControls = (cmd, label, { pending = false, description } = {}) =>
  `<img class="advance-cue" src="${painted}ui-advance.png" alt=""${pending ? ' hidden' : ''}>
   <button type="button" class="advance-hit" data-cmd="${cmd}" aria-label="${html(label)}"${description ? ` aria-description="${html(description)}"` : ''}></button>`;

// 中央ボタンの図柄は状況だけを示し、説明文は画面に足さない。
const actionPicture = id => painted + `ui-${FIELD_UI_ART.includes(id) ? id : 'idle'}.png`;
const dialogueSegmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;
const DIALOGUE_STEP_MS = 32;
const dialogueUnits = text => dialogueSegmenter
  ? Array.from(dialogueSegmenter.segment(text), ({ segment }) => segment)
  : Array.from(text);

function appendDialoguePart(container, part) {
  if (typeof part === 'string') {
    const tail = container.lastChild;
    if (tail?.nodeType === Node.TEXT_NODE) tail.appendData(part);
    else container.append(part);
    return;
  }
  const ruby = document.createElement('ruby');
  const reading = document.createElement('rt');
  reading.textContent = part.reading;
  ruby.append(part.base, reading);
  container.append(ruby);
}

function choices(quiz, command) {
  return `<div class="choices">${quiz.options.map((answer, i) =>
    `<button type="button" class="choice" data-cmd="${command}" data-arg="${i}">${html(answer)}</button>`).join('')}</div>`;
}

const guardTitle = (id = '') => `<h2 class="guard-emblem"${id ? ` id="${id}"` : ''}>
  ${uiPicture('shield', 'guard-shield')}<span>ガードチャンス！</span></h2>`;

function skillButton(skill, command, arg, detail, weak = false, disabled = false) {
  if (!skill) return command === 'slot'
    ? `<button type="button" class="skill empty-skill" data-cmd="slot" data-arg="${arg}"><span class="icon" aria-hidden="true">${uiPicture('add')}</span><span class="label">あきわく</span><small>${html(detail)}</small></button>`
    : `<div class="skill empty-skill" aria-hidden="true"><span class="icon">${uiPicture('empty')}</span><span class="label">あきわく</span></div>`;
  const elementId = SUBJECTS[skill.subject].element;
  const element = ELEMENTS[elementId];
  return `<button type="button" class="skill" style="--accent:${element.accent}" data-cmd="${command}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>
    <span class="icon" aria-hidden="true">${icon('skill', skill.id)}</span><span class="label">${html(skill.name)}</span>
    <small>${icon('element', elementId, element.label)}${html(detail)}${weak ? ' <em>よわて ×1.5</em>' : ''}</small>
  </button>`;
}

const skillValue = skill => `${skill.kind === 'heal' ? 'かいふく' : 'いりょく'} ${skill.value}`;

function gearButton(item, command, arg, title, detail, disabled = false) {
  const color = item?.color.toString(16).padStart(6, '0') ?? '76978e';
  return `<button type="button" class="skill gear-card" style="--accent:#${color}" data-cmd="${command}" data-arg="${html(arg)}"${disabled ? ' disabled' : ''}>
    <span class="icon" aria-hidden="true">${item ? icon('gear', item.family) : uiPicture('add')}</span><span class="label">${html(title)}</span>
    <small>${html(detail)}</small>
  </button>`;
}

const decorPicture = item => `<img class="decor-icon" src="${item.cosmetic ? painted : artRoot + WORLD_ART.directory}decor-${item.id}.png" alt="">`;
const decorLabel = item => `<span class="decor-rank" data-rarity="${item.rarity}">${item.rarity}</span> ${html(item.name)}`;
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
  const titleLayer = document.querySelector('#title-layer');
  const titleContent = document.querySelector('#title-content');
  let preview;
  const titleArt = appearance => `<span class="creation-portrait" aria-hidden="true"
    style="background-image:url('${artRoot}${appearance === 'female' ? 'hero-female' : 'hero'}.png')"></span>`;
  function purchaseList(role, items, gold, note) {
    const previous = content.querySelector('.merchant-list');
    const y = previous?.dataset.merchant === role ? previous.scrollTop : 0;
    content.innerHTML = `<section class="merchant-panel" aria-label="${html(SHOP_ROLES[role].label)}">
      <div class="skills shop-list merchant-list" data-merchant="${role}">${items}</div>
      <div class="footer merchant-footer"><span class="caption shop-note" role="status">${html(note)}</span>
        <span class="merchant-gold" aria-label="所持金">${gold}G</span>
        ${button('もどる', 'close-shop', { primary: true })}</div>
    </section>`;
    content.querySelector('.merchant-list').scrollTop = y;
  }
  const defense = document.querySelector('#defense-layer');
  const area = document.querySelector('.area-tag');
  const areaName = document.querySelector('#area-name');
  const hpValue = document.querySelector('#hp-now');
  const expMeter = document.querySelector('#exp-meter');
  const expFill = document.querySelector('#exp-fill');
  const expValue = document.querySelector('#exp-now');
  const goldValue = document.querySelector('#gold-now');
  const curtain = document.querySelector('#curtain');
  let areaTimer, revealTimer, revealAll;
  const cancelTalkReveal = () => {
    clearTimeout(revealTimer);
    revealAll = null;
  };
  function showAdvancePane(title, body, command, label) {
    content.innerHTML = `<div class="ui advance-pane">${heading(title)}${body}${advanceControls(command, label)}</div>`;
    content.querySelector('.advance-hit').focus({ preventScroll: true });
  }

  return {
    game, defense, curtain,
    title(state) {
      preview?.stop();
      titleLayer.hidden = false;
      titleLayer.classList.remove('title-opening');
      const started = !!state.starterSubject;
      titleContent.innerHTML = `<div class="title-screen">
        <div class="title-heading"><span class="title-town">豊洲一丁目</span><h1>豊洲クイズ探検</h1></div>
        <canvas class="title-avatar" aria-label="キャラクター" width="144" height="72"></canvas>
        <div class="title-actions">
          ${button(started ? `${state.name}の ぼうけんを はじめる` : 'キャラクターを つくる',
            started ? 'start-adventure' : 'new-character', { primary: true })}
          <p class="title-status" role="status"></p>
        </div></div>`;
      preview = animateTitleHero(titleContent.querySelector('canvas'), state);
    },
    characterCreate(appearance) {
      preview?.stop();
      preview = null;
      const starters = Object.entries(SUBJECTS).map(([id, subject]) => {
        const skill = SKILL_BY_ID[subject.starter];
        return `<label class="creation-option">
          <input type="radio" name="subject" value="${id}" required>
          <span>${icon('skill', skill.id)}<ruby>${subject.label}<rt>${subject.reading}</rt></ruby></span>
        </label>`;
      }).join('');
      titleContent.innerHTML = `<form class="creation-form" id="character-form">
        <h1>キャラクターを つくる</h1>
        <fieldset><legend>みため</legend><div class="creation-options">
          ${[['male','おとこのこ'],['female','おんなのこ']].map(([id,label]) => `<label class="creation-option">
            <input type="radio" name="appearance" value="${id}"${appearance === id ? ' checked' : ''}>
            <span>${titleArt(id)}${label}</span></label>`).join('')}
        </div></fieldset>
        <label class="creation-name">なまえ<input type="text" name="name" maxlength="12" autocomplete="off" required></label>
        <fieldset><legend>すきな かもく</legend><div class="creation-options subjects">${starters}</div></fieldset>
        <p class="title-status" role="status"></p>
        <div class="footer">${button('もどる', 'title-back')}<button type="submit" class="action primary">ぼうけんを はじめる</button></div>
      </form>`;
    },
    titleStatus(text) {
      const status = titleContent.querySelector('.title-status');
      if (status) status.textContent = text;
    },
    async revealAdventure(point) {
      const box = titleLayer.getBoundingClientRect();
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced) {
        const avatar = titleContent.querySelector('.title-avatar');
        if (avatar && preview) {
          const from = preview.point();
          avatar.style.transform = `translate(${point.x - from.x}px, ${point.y - from.y}px) scale(.54)`;
        }
        const x = point.x - box.left, y = point.y - box.top;
        titleLayer.style.setProperty('--iris-x', `${x}px`);
        titleLayer.style.setProperty('--iris-y', `${y}px`);
        titleLayer.style.setProperty('--iris-r', '0px');
        titleLayer.classList.add('title-opening');
        await new Promise(resolve => setTimeout(resolve, 145));
        const radius = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y)) + 12;
        await new Promise(resolve => {
          let start;
          function grow(now) {
            start ??= now;
            const t = Math.min(1, (now - start) / 570);
            const progress = 1 - (1 - t) ** 2;
            titleLayer.style.setProperty('--iris-r', `${Math.round(radius * progress)}px`);
            if (t < 1) requestAnimationFrame(grow);
            else resolve();
          }
          requestAnimationFrame(grow);
        });
      }
      preview?.stop();
      preview = null;
      titleLayer.hidden = true;
      titleLayer.classList.remove('title-opening');
      titleContent.replaceChildren();
    },
    enterArea(name) {
      areaName.textContent = name;
      area.classList.remove('quiet');
      clearTimeout(areaTimer);
      areaTimer = setTimeout(() => area.classList.add('quiet'), 3200);
    },
    status(state) {
      const hp = `${state.hp}/${playerMaxHp(state)}`;
      const target = expForNext(state.level);
      const exp = `EXP ${state.exp}/${target}`;
      const gold = `${state.gold}G`;
      if (hpValue.textContent !== hp) hpValue.textContent = hp;
      if (expValue.textContent !== exp) {
        expValue.textContent = exp;
        expMeter.setAttribute('aria-valuemax', target);
        expMeter.setAttribute('aria-valuenow', state.exp);
        expFill.style.width = `${Math.max(0, Math.min(100, 100 * state.exp / target))}%`;
      }
      if (goldValue.textContent !== gold) goldValue.textContent = gold;
    },
    updateWorld(target) {
      const center = content.querySelector('.interact');
      if (!center) return;
      center.classList.toggle('ready', !!target);
      center.setAttribute('aria-disabled', String(!target));
      const { label, icon } = fieldPresentation(target);
      center.setAttribute('aria-label', label);
      if (center.dataset.icon !== icon) {
        center.dataset.icon = icon;
        center.querySelector('.interact-icon').src = actionPicture(icon);
      }
    },
    world(mapName, target) {
      const arrows = [['up', '上'], ['left', '左'], ['right', '右'], ['down', '下']];
      content.innerHTML = panel('豊洲クイズ探検', `<div class="panel-body walk-ui">
        <div class="dpad" aria-label="十字キー">${arrows.map(([dir, label]) =>
          `<button type="button" class="direction" data-dir="${dir}" data-cmd="move" data-arg="${dir}" aria-label="${label}">${uiPicture('advance', 'direction-icon')}</button>`).join('')}
          <button type="button" class="direction interact" data-cmd="interact" data-icon="idle" aria-label="アクション">${uiPicture('idle', 'interact-icon')}</button>
        </div>
      </div>`, '', mapName, 'h1');
      this.updateWorld(target);
    },
    talk(name, text, more) {
      cancelTalkReveal();
      const titleParts = parseDialogue(name), parts = parseDialogue(text);
      const label = more ? 'つぎへ' : 'とじる';
      content.innerHTML = `<div class="ui dialogue advance-pane">
        <div class="panel-head"><h2 class="section-name" aria-label="${html(dialogueLabel(titleParts))}"><span></span></h2></div>
        <p class="panel-body textbox dialogue-text"></p>
        ${advanceControls('talk-next', 'すべて表示', { pending: true, description: dialogueLabel(parts, true) })}
      </div>`;
      const title = content.querySelector('.dialogue h2 span');
      titleParts.forEach(part => appendDialoguePart(title, part));
      const advance = content.querySelector('.advance-hit');
      const cue = content.querySelector('.advance-cue');
      const visible = content.querySelector('.dialogue-text');
      revealAll = () => {
        cancelTalkReveal();
        visible.replaceChildren();
        parts.forEach(part => appendDialoguePart(visible, part));
        cue.hidden = false;
        advance.setAttribute('aria-label', label);
      };
      // ルビ付きの語と読みは離さず、同じタイミングで表示する。
      const units = parts.flatMap(part => typeof part === 'string' ? dialogueUnits(part) : [part]);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || units.length < 2) {
        revealAll();
      } else {
        let cursor = 0;
        const tick = () => {
          appendDialoguePart(visible, units[cursor++]);
          if (cursor === units.length) revealAll();
          else revealTimer = setTimeout(tick, DIALOGUE_STEP_MS);
        };
        tick();
      }
      advance.focus({ preventScroll: true });
    },
    finishTalkReveal() {
      if (!revealAll) return false;
      revealAll();
      return true;
    },
    cancelTalkReveal,
    menu(state, saved) {
      content.innerHTML = `<div class="ui town-menu" data-menu-view="actions">
        <div class="panel-head"><h2 class="section-name">探検メニュー</h2><div class="menu-top-actions">
          ${state.housing.items['magic-circle'] ? `<button type="button" class="action cosmetic-menu" data-cmd="cosmetics" aria-label="みため">${decorPicture(DECOR_BY_ID['magic-circle'])}</button>` : ''}
          ${button('ステータス', 'menu-summary')}</div></div>
        <div class="menu-values"><span>レベル ${state.level}</span><span>経験値 ${state.exp}/${expForNext(state.level)}</span><span>ゴールド ${state.gold}G</span></div>
        <p class="caption menu-save">保存：${saved ? 'このブラウザーに自動保存' : '利用できません'}</p>
        <div class="menu-actions">
          ${button('わざの入れかえ', 'loadout')}${button('そうび', 'equipment')}${button('まちがいノート', 'review')}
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
      const owned = SKILLS.filter(skill => hasSkill(state, skill.id));
      const list = owned.slice(page * 4, page * 4 + 4);
      const last = Math.ceil(owned.length / 4) - 1;
      content.innerHTML = panel(`${slot + 1}番のわざ`, `<div class="panel-body skills skill-library">${list.map(skill => {
        const canEquip = canEquipSkill(state, slot, skill.id);
        const detail = !canEquip ? 'こうげきわざを のこそう' : state.loadout.includes(skill.id) ? 'セットずみ' : skillValue(skill);
        return skillButton(skill, 'equip', skill.id, detail, false, !canEquip);
      }).join('')}</div>`, `${button('前', 'skill-page', { arg: page - 1, disabled: page === 0 })}
      <span class="caption">${page + 1}/${last + 1}</span>${button('次', 'skill-page', { arg: page + 1, disabled: page === last })}
      ${button('もどる', 'loadout')}`);
    },
    skillShop(state, subject, bought) {
      const items = SKILLS.filter(skill => skill.subject === subject).map(skill => {
        const owned = hasSkill(state, skill.id);
        const detail = `${skillValue(skill)} ・ ${owned ? 'もっている' : `${skill.price}G`}`;
        return skillButton(skill, 'buy-skill', skill.id, detail, false, owned || state.gold < skill.price);
      }).join('');
      purchaseList(subject, items, state.gold, bought ? `${SKILL_BY_ID[bought].name}を かったよ！` : '');
    },
    gearShop(state, slot, bought) {
      const items = GEAR.filter(item => item.slot === slot).map(item => {
        const owned = hasGear(state, item.id);
        return gearButton(item, 'buy-gear', item.id, `${item.name} ・ ${owned ? 'もっている' : `${item.price}G`}`,
          gearDescription(item), owned || state.gold < item.price);
      }).join('');
      purchaseList(slot, items, state.gold, bought ? `${GEAR_BY_ID[bought].name}を かったよ！` : '');
    },
    equipment(state) {
      const slots = Object.entries(GEAR_SLOTS).map(([slot, label]) => {
        const item = GEAR_BY_ID[state.equipped[slot]];
        return gearButton(item, 'pick-equipment', slot, `${label} ・ ${item?.name ?? 'なし'}`,
          item ? gearDescription(item) : 'えらんで そうびする');
      }).join('');
      content.innerHTML = panel('そうび', `<div class="panel-body skills skill-library">${slots}</div>`,
        button('もどる', 'menu', { primary: true }));
    },
    pickEquipment(state, slot) {
      const items = GEAR.filter(item => item.slot === slot && hasGear(state, item.id)).map(item =>
        gearButton(item, 'equip-gear', item.id, item.name, gearDescription(item), state.equipped[slot] === item.id)).join('');
      const remove = gearButton(null, 'equip-gear', '', 'はずす', 'なにも つけない', !state.equipped[slot]);
      content.innerHTML = panel(`${GEAR_SLOTS[slot]}の そうび`,
        `<div class="panel-body skills shop-list">${remove}${items || '<p class="caption">つけられる そうびを もっていないよ。</p>'}</div>`,
        button('もどる', 'equipment', { primary: true }));
    },
    decoration(housing, selected, message = '') {
      const items = DECOR.filter(item => !item.cosmetic && housing.items[item.id]).map(item =>
        `<button type="button" class="skill decor-entry" data-cmd="select-decor" data-arg="${item.id}" aria-pressed="${selected === item.id}">
          ${decorPicture(item)}<span class="label">${decorLabel(item)}</span><small>${item.width}×${item.height} ・ ${housing.items[item.id]}こ</small></button>`).join('');
      content.innerHTML = panel('かぐを かざる',
        `<div class="panel-body skills shop-list decor-list">${items || '<p class="caption">しまってある かぐは ないよ。</p>'}</div>`,
        `<span class="caption" role="status">${html(message || (selected === 'store' ? 'しまう かぐを タッチ' : 'かぐを えらんで、マスを タッチ'))}</span>
          <button type="button" class="action" data-cmd="select-decor" data-arg="store" aria-pressed="${selected === 'store'}">しまう</button>
          ${button('おわる', 'close-decoration', { primary: true })}`);
    },
    cosmetics(housing) {
      const choices = DECOR.filter(item => item.cosmetic && housing.items[item.id]).map(item =>
        `<button type="button" class="skill decor-entry" data-cmd="wear-cosmetic" data-arg="${item.id}" aria-pressed="${housing.cosmetic === item.id}">
          ${decorPicture(item)}<span class="label">${decorLabel(item)}</span><small>${housing.cosmetic === item.id ? 'つけている' : 'あしもとの えんしゅつ'}</small></button>`).join('');
      content.innerHTML = panel('みため', `<div class="panel-body skills skill-library">${choices}
        ${button('はずす', 'wear-cosmetic', { disabled: !housing.cosmetic })}</div>`, button('もどる', 'menu', { primary: true }));
    },
    review(notes, page) {
      content.innerHTML = panel('まちがいノート', noteBox(notes[page]), `${button('前', 'note-page', { arg: page - 1, disabled: page === 0 })}
        <span class="caption">${notes.length ? page + 1 : 0}/${notes.length}</span>
        ${button('次', 'note-page', { arg: page + 1, disabled: page + 1 >= notes.length })}
        ${button('もどる', 'menu', { primary: true })}`);
    },
    battle(state, foe, hint = '') {
      const element = ELEMENTS[foe.element];
      content.innerHTML = panel(foe.name + (foe.duel ? 'との対戦' : 'とのバトル'), `<div class="panel-body skills">${state.loadout.map(id => {
        const skill = SKILL_BY_ID[id];
        return skillButton(skill, 'skill', id, skill && skillValue(skill), skill && isWeakHit(skill, foe));
      }).join('')}</div>`, '', element ? { element: foe.element, text: hint || `あいて：${element.label}` } : hint);
    },
    attackQuiz(skill, quiz) {
      content.innerHTML = panel(skill.name, `<div class="panel-body quiz-body"><p class="question">${html(quiz.question)}</p>${choices(quiz, 'answer')}</div>`,
        `<span class="caption">${html(quiz.prompt)}</span>${button('やめる', 'cancel-quiz')}`, SUBJECTS[skill.subject].label);
    },
    defenseIntro() {
      defense.dataset.view = 'intro';
      defense.innerHTML = `<div role="status">${guardTitle()}</div>`;
      defense.hidden = false;
    },
    showDefense(quiz) {
      defense.dataset.view = 'quiz';
      const question = quiz.subject === 'math' ? `${quiz.question} = ?` : quiz.question;
      const answers = quiz.options.map((value, index) => `<button type="button" class="choice guard-choice"
        data-cmd="guard-answer" data-arg="${index}" aria-keyshortcuts="${index + 1}">
        <span class="guard-number" aria-hidden="true">${index + 1}.</span><span class="guard-option">${html(value)}</span>
      </button>`).join('');
      defense.innerHTML = `<section class="defense-quiz" aria-labelledby="defense-title">
        ${guardTitle('defense-title')}
        <p class="guard-instruction">こたえて ふせごう！</p>
        <div class="guard-time">
          <div class="timer" role="progressbar" aria-label="残り時間" aria-valuemin="0" aria-valuemax="100"><i></i></div>
          <span id="defense-seconds"></span>
        </div>
        <p class="guard-prompt">${html(quiz.prompt)}</p>
        <p class="question">${html(question)}</p>
        <div class="guard-answers">${answers}</div>
      </section>`;
      defense.hidden = false;
      return { bar: defense.querySelector('i'), clock: defense.querySelector('#defense-seconds'), quizView: defense.firstElementChild };
    },
    hideDefense() {
      defense.hidden = true;
      delete defense.dataset.view;
      defense.replaceChildren();
    },
    battleNote(note) {
      showAdvancePane('まちがいノート', noteBox(note), 'after-note', 'つぎへ');
    },
    message(title, text) {
      content.innerHTML = panel(title, `<p class="panel-body plain-message" role="status">${html(text)}</p>`);
    },
    result(name, rewards, state) {
      const title = rewards ? '勝利！' : '力つきた…';
      const text = rewards ? `＋${rewards.gold}G　＋${rewards.exp} EXP` : 'ちかくの じぶんの いえに もどるよ。';
      const loot = (rewards?.decor ?? []).map(id => {
        const item = DECOR_BY_ID[id];
        return `<div class="decor-prize" data-decor="${id}">${decorPicture(item)}<span>${decorLabel(item)}</span></div>`;
      }).join('');
      showAdvancePane(title, `<div class="panel-body result-box"><p class="headline">${html(text)}</p>
        ${rewards?.levelUp ? `<p>レベル ${state.level} に アップ！</p><p class="caption">さいだいHP：${playerMaxHp(state)}</p>` : `<p class="caption">${html(name)}</p>`}
        ${loot ? `<div class="decor-prizes">${loot}</div>` : ''}</div>`,
      'finish', '探検にもどる');
    },
  };
}
