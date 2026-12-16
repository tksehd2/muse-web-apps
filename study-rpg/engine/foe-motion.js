// 時間は秒、角度はラジアン、支点は原画の倍率に関係なく表示座標で指定する。
// idle / move を循環し、その上に一回の動作を重ねる。角速度だけは切り替え時にも積算する。
const FOE_CHANNELS = { x:0, y:0, angle:0, scaleX:1, scaleY:1, alpha:1, spin:0 };

function validateFoeClips(rig) {
  const { canvas:[w,h], parts, clips } = rig;
  const check = (ok, msg) => { if (!ok) throw Error('敵の動作：' + msg); };
  const roles = new Set(['base']);
  const pivot = p => Array.isArray(p) && p.length === 2 && p.every((v,i) =>
    Number.isFinite(v) && v >= 0 && v <= (i ? h : w));
  check(pivot(rig.pivot) && Array.isArray(parts), '本体の支点かパーツが不正');
  for (const p of parts) {
    check(p.role && !roles.has(p.role) && p.tex && pivot(p.hinge), 'パーツ名・画像・支点を確認：' + p.role);
    // 親を先に宣言することで、循環参照も拒否する。
    check(roles.has(p.parent ?? 'base'), '親パーツが未定義：' + p.role);
    roles.add(p.role);
  }
  check(clips?.idle && clips.attack, '待機・攻撃が未定義');
  for (const [name, clip] of Object.entries(clips)) {
    check(Number.isFinite(clip.duration) && clip.duration > 0 && clip.tracks, '時間か軌道が不正：' + name);
    for (const [role, track] of Object.entries(clip.tracks)) {
      check(roles.has(role), '未定義のパーツ：' + role);
      for (const [key, values] of Object.entries(track)) {
        check(Object.hasOwn(FOE_CHANNELS,key) && (Number.isFinite(values) ||
          (Array.isArray(values) && values.length && values.every(Number.isFinite))), '不正なキー：' + name + '/' + key);
      }
    }
    for (const {at, event} of clip.events ?? []) {
      check(name !== 'idle' && name !== 'move' && Number.isFinite(at) && at >= 0 &&
        at < clip.duration && event, 'イベントが不正：' + name);
    }
  }
}

// 等間隔のキーを滑らかに補間する。数値一つなら固定値。
function sampleFoeKey(keys, phase, fallback) {
  if (keys == null) return fallback;
  if (typeof keys === 'number') return keys;
  const f = phase * (keys.length - 1), i = Math.floor(f);
  if (i >= keys.length - 1) return keys[keys.length - 1];
  const t = f - i;
  return keys[i] + (keys[i+1] - keys[i]) * t*t*(3-2*t);
}

// 個体の時計を定義と分離。シーンや乱数に依存せず同じ時刻の姿勢を再現できる。
function createFoePlayer(rig, emit, phase = 0) {
  validateFoeClips(rig);
  const { clips } = rig;
  const idle = clips.idle, move = clips.move ?? idle;
  const roles = ['base', ...rig.parts.map(p => p.role)];
  const pose = Object.create(null);
  for (const role of roles) pose[role] = { ...FOE_CHANNELS, rotation:0 };
  let action = null, elapsed = 0, blend = 0;

  function fire(from, to) {
    for (const {at,event} of action.events ?? []) if (from < at && at <= to) emit?.(event);
  }
  function play(name) {
    action = name === 'reset' ? null : clips[name] ?? null;
    elapsed = 0;
    if (action) fire(-1,0);
  }
  function update(dt, walking) {
    blend = Math.max(0, Math.min(1, blend + (walking ? dt : -dt) / .12));
    phase = (phase + dt * ((1-blend)/idle.duration + blend/move.duration)) % 1;
    if (action) {
      const end = elapsed + dt;
      fire(elapsed, end);
      elapsed = Math.min(end, action.duration);
      if (end >= action.duration && action.loop) {
        elapsed = end % action.duration;
        fire(-1,elapsed);
      } else if (end >= action.duration && !action.hold) action = null;
    }
    const t = action ? elapsed / action.duration : 0;
    for (const role of roles) {
      const a = idle.tracks[role], b = move.tracks[role], overlay = action?.tracks[role];
      const out = pose[role];
      for (const key in FOE_CHANNELS) {
        const neutral = FOE_CHANNELS[key];
        const start = sampleFoeKey(a?.[key],phase,neutral);
        const loop = start + (sampleFoeKey(b?.[key],phase,neutral) - start)*blend;
        const value = sampleFoeKey(overlay?.[key],t,neutral);
        if (key === 'spin') out.spin = overlay?.spin == null ? loop : value;
        else out[key] = neutral === 1 ? loop * value : loop + value;
      }
      out.rotation = (out.rotation + out.spin * dt) % (Math.PI*2);
    }
    return pose;
  }
  return { play, update };
}

function createClipFoe(scene, foe, emit) {
  const rig = foe.rig, [w,h] = rig.canvas;
  const player = createFoePlayer(rig,emit,Math.random());
  const spr = scene.add.container(0,0).setDepth(2);
  const nodes = Object.create(null);
  function add(role, tex, [x,y], parent, front) {
    const owner = parent?.node ?? spr;
    const dx = x - (parent?.x ?? w/2), dy = y - (parent?.y ?? h);
    const node = scene.add.container(dx,dy);
    const img = scene.add.image(0,0,tex).setOrigin(x/w,y/h).setDisplaySize(w,h);
    node.add(img);
    // 奥のパーツも宣言順に並べ、親の画像だけを境に手前と分ける。
    if (parent && !front) owner.addAt(node,owner.getIndex(parent.img));
    else owner.add(node);
    nodes[role] = { role, node, img, x, y, dx, dy };
  }
  add('base',foe.texBase,rig.pivot);
  for (const p of rig.parts) add(p.role,p.tex,p.hinge,nodes[p.parent ?? 'base'],p.front);
  const layers = Object.values(nodes);
  function update(dt, walking) {
    const pose = player.update(dt, walking);
    for (const {role,node,img,dx,dy} of layers) {
      const p = pose[role];
      node.setPosition(dx+p.x,dy+p.y).setRotation(p.angle).setScale(p.scaleX,p.scaleY).setAlpha(p.alpha);
      // 支点を中心とする自転は親の傾きと独立。横から見た回転は親の横倍率で表せる。
      img.setRotation(p.rotation);
    }
  }
  update(0,false);
  return {foe, spr, h:rig.hudHeight ?? h, base:nodes.base.img, parts:nodes, motion:{play:player.play,update}};
}
