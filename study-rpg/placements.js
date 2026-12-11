// =====================================================================
// placements.js — FIELD OBJECT PLACEMENT DATA (human-editable)
// =====================================================================
// The engine (game.js) reads ALL field-object placement from this
// file. To move/add/remove an object, edit this file only — no engine
// code changes are needed. This file must be loaded BEFORE game.js
// (see index.html).
//
// STRUCTURE: one key per planet id ('ichichome' / 'north-bank'),
// each with two lists:
//
//   back:  objects on the BACK layer — behind the hero. This is the
//          layer ACTION objects (shops you can interact with)
//          must live on, and decoration may live here too.
//   front: objects on the FRONT layer — they pass IN FRONT of the
//          hero. DECORATION ONLY: never put anything the player
//          interacts with here.
//
// ENTRY FIELDS:
//   type:    'pencil-pot' | 'pin-mushroom' | 'button-rock' | 'memo-tree' | 'pencil-lamp' |
//            'weapon-a' | 'weapon-b' |
//            'skill-fire' | 'skill-water' | 'skill-grass' |
//            'sticker-shop' | 'vending-machine' | 'clinic' |
//            'signpost' | 'piggy-bank' |
//            'foe'
//            (§110: non-interactive decor is drawer-world stationery
//            — pencil-pot/pin-mushroom/button/memo-tree/pencil-lamp, back+front;
//            interactive objects are common across worlds. Texture
//            keys equal type names. All buildings are authored to
//            fit a 256×256 box, §44/§45. The three skill shops are
//            one per element, each in its element's point colour:
//            fire #ff9267 / water #70c8fc / grass #a5e487. The
//            'clinic' is the recovery point (§46): ONE common design
//            on every planet — interacting fully restores HP. Its
//            interaction target is derived from this entry by the
//            engine, so moving the deg moves sprite AND trigger.
//            'foe' (§48): a field monster — extra fields below. Its
//            sprite, patrol and battle trigger all derive from this
//            entry too. 'signpost' (§107): interactable direction
//            sign — sprite + trigger derive from this entry; the
//            dialogue computes the nearest notable place and its
//            arc distance in each direction at read time.
//            'piggy-bank' (§109): shake for 5-30G, then that bank
//            is empty for 15 minutes; sprite + trigger + cooldown
//            id all derive from this entry.)
//   deg:     position as an ANGLE IN DEGREES around the planet.
//            Convention: 0° is the TOP of the planet (the point that
//            sits at the hero's anchor when the world rotation is 0).
//            Degrees increase CLOCKWISE on screen — the direction the
//            hero travels when walking right — and wrap at 360°.
//            Arc length along the ground = deg × π/180 × R
//            (ichichome R=1222 → 1° ≈ 21.3 units;
//             north-bank R=815 → 1° ≈ 14.2 units).
//   flip:    (optional) true mirrors the sprite horizontally
//            (e.g. a building whose door sits on the other side).
//   foe:     ('foe' entries only) monster id in the engine's
//            FOE_TYPES ('stapler').
//   range:   ('foe' entries only, optional) patrol half-range in
//            DEGREES around deg (default 6°). The foe ambles back
//            and forth inside deg ± range.
//
// FIXED POINTS the layout respects (do not cover them):
//   ichichome: spawn s=1584 (≈74.3°), tape tower s=1680 (≈78.8°)
//   north-bank: tape tower / arrival s=240 (≈16.9°)
//   (§43 radius change made the older degree figures stale; the
//   s values are the authoritative ones — deg = s / R in radians.)
// =====================================================================

const PLACEMENTS = {
  'ichichome': {
    back: [
      // Piggy bank (§109): quiet stretch before the first decor.
      { type: 'piggy-bank', deg: 20 },
      { type: 'pin-mushroom',  deg: 39.6 },
      // Recovery clinic (§46): s≈1322 — a short walk LEFT of spawn
      // (s=1584) and clear of the tape tower (s=1680): no visual or
      // trigger-range overlap with either.
      { type: 'clinic', deg: 62 },
      // Field foe (§48): stapler (소가), patrols 94–106°.
      { type: 'foe', foe: 'stapler', deg: 100, range: 6 },
      // Signpost (§107): just right of the tape (78.8°), clear of
      // the foe patrol's left edge (94°).
      { type: 'signpost', deg: 86 },
      // Piggy bank (§109): past the foe patrol (ends 106°), clear
      // of the 152.8° decor.
      { type: 'piggy-bank', deg: 130 },
      { type: 'memo-tree',  deg: 152.8 },
      // Signpost (§107): approach to the shop cluster.
      { type: 'signpost', deg: 170 },
      // Shop cluster (§44 layout, §45 expansion): the two weapon
      // shops stuck right together (따닥), then the THREE skill
      // shops (one per element, §45) as next-door neighbours — five
      // buildings in one row so buying never needs a long walk.
      // Spacing computed from the placed sprite widths (weapon-a
      // 231, weapon-b 215, skill-fire 229, skill-water 230,
      // skill-grass 212 units) for ~10-unit edge gaps at R=1222
      // (1° ≈ 21.3 units); the row is centred on the §44 cluster's
      // span centre (≈205.3°).
      { type: 'weapon-a',    deg: 183.6 },
      { type: 'weapon-b',    deg: 194.5 },
      { type: 'skill-fire',  deg: 205.4 },
      { type: 'skill-water', deg: 216.7 },
      { type: 'skill-grass', deg: 227.5 },
      // Sticker shop (§101): stuck right onto the cluster's end —
      // content 256 wide, ~10-unit edge gap from skill-grass
      // (212 wide): 227.5 + (106+10+128)/21.3 ≈ 238.9°.
      { type: 'sticker-shop', deg: 238.9 },
      // Vending gacha (§108): stuck right onto the sticker shop —
      // §114 flat-base redraw is 181 wide, ~10-unit edge gap from
      // sticker-shop (256 wide): 238.9 + (128+10+90.5)/21.3 ≈ 249.6°.
      // Clear of the 260° signpost.
      { type: 'vending-machine', deg: 249.6 },
      // Signpost (§107): just past the sticker shop.
      { type: 'signpost', deg: 260 },
      { type: 'pencil-lamp',  deg: 271.7 },
      // Piggy bank (§109): clear of the decor and the foe patrol
      // (starts 294°).
      { type: 'piggy-bank', deg: 285 },
      // Field foe (§48): stapler (소가), patrols 294–306°.
      { type: 'foe', foe: 'stapler', deg: 300, range: 6 },
      // Signpost (§107): quiet back side of the planet.
      { type: 'signpost', deg: 340 },
    ],
    front: [
      // §113 lap-tour fix: rock was 160° (crowding memo-tree/
      // signpost), and the 340°→20° stretch was empty; rock fills
      // the wrap stretch. §114: pot moved next to the shop cluster
      // (user order) — front layer just before weapon-a (starts
      // ≈178.2°), clear of the 170° signpost.
      { type: 'button-rock', deg: 2 },
      { type: 'pencil-pot', deg: 175.5 },
      { type: 'pin-mushroom', deg: 319.8 },
    ],
  },
  'north-bank': {
    back: [
      // §113 lap-tour fix: memo-tree was 19.1°, canopy covering
      // the tape/arrival point (16.9°). Moved to the empty far
      // stretch (foe patrol ends 218°, signpost 260°).
      { type: 'memo-tree',  deg: 237 },
      // Recovery clinic (§46): s≈640 — a short walk RIGHT of the
      // tape/arrival point (s=240), clear of the tape's trigger
      // range and of the decor at 19.1° (s≈272).
      { type: 'clinic', deg: 45 },
      // Signpost (§107): between the tape (16.9°) and the clinic.
      { type: 'signpost', deg: 30 },
      // Piggy bank (§109): past the clinic, before the signpost.
      { type: 'piggy-bank', deg: 88 },
      // Signpost (§107): empty stretch past the clinic.
      { type: 'signpost', deg: 110 },
      { type: 'pencil-pot',  deg: 149.0 },
      // Piggy bank (§109): clear of the decor and foe patrol
      // (starts 202°).
      { type: 'piggy-bank', deg: 180 },
      // Field foe (§48): stapler (소가), patrols 202–218°.
      { type: 'foe', foe: 'stapler', deg: 210, range: 8 },
      // Signpost (§107): far side, past the foe patrol.
      { type: 'signpost', deg: 260 },
      // Piggy bank (§109): far-side stretch before the wrap decor.
      { type: 'piggy-bank', deg: 315 },
    ],
    front: [
      { type: 'pencil-lamp', deg: 70.7 },
      // §113 lap-tour fix: rock was 210.1° — dead centre of the
      // foe patrol (202–218°), occluding the stapler. Moved to
      // the signpost→pot gap.
      { type: 'button-rock', deg: 132 },
    ],
  },
};
