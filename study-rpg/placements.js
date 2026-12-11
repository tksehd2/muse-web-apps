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
//            id all derive from this entry. §115: optional
//            variant: 'pink'|'blue'|'yellow'|'ribbon' picks the
//            pig art only — trigger/cooldown id unchanged.)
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
//   ichichome: spawn s=5520 (≈258.8°, §147 antipode of the boss), tape tower s=1680 (≈78.8°)
//   north-bank: tape tower / arrival s=240 (≈16.9°)
//   (§43 radius change made the older degree figures stale; the
//   s values are the authoritative ones — deg = s / R in radians.)
// =====================================================================

const PLACEMENTS = {
  'ichichome': {
    back: [
      // Piggy bank (§109): quiet stretch before the first decor.
      { type: 'piggy-bank', deg: 20, variant: 'pink' },
      // Recovery clinic (§46): s≈1322, clear of the tape tower
      // (s=1680): no visual or
      // trigger-range overlap with either.
      { type: 'clinic', deg: 62 },
      // §136 distribution: stapler (소/grass) patrols 92–104°.
      { type: 'foe', foe: 'stapler', deg: 98, range: 6 },
      // Signpost (§107): just right of the tape (78.8°), clear of
      // the foe patrol's left edge (94°).
      { type: 'signpost', deg: 86 },
      // §134 boss: horseshoe magnet guards the tape (78.8°).
      { type: 'foe', foe: 'magnet', deg: 78.8, range: 0 },
      // Piggy bank (§109): past the foe patrol (ends 106°), clear
      // of the 152.8° decor.
      { type: 'piggy-bank', deg: 130, variant: 'blue' },
      // Signpost (§107): approach to the shop cluster.
      // §134: scotch-tape dispenser (소/fire) patrols 144–156°.
      { type: 'foe', foe: 'scotch', deg: 150, range: 6 },
      // Vending gacha (§137, user order): moved OUT of the shop
      // cluster to its own spot on the approach road — 163° sits
      // between the scotch patrol (ends 156°) and the 170°
      // signpost; machine is 181 wide ≈ 8.5°, edges 158.8–167.2°,
      // clear of both. Signposts name it ガチャ.
      { type: 'vending-machine', deg: 163 },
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
      // (Vending gacha moved out of the cluster in §137 — see 163°.)
      // Signpost (§107): just past the sticker shop.
      { type: 'signpost', deg: 260 },
      // §136 distribution: triangle (중/water) patrols 285–295°.
      { type: 'foe', foe: 'triangle', deg: 290, range: 5 },
      // §136 distribution: stapler (소/grass) patrols 269–279°
      // (§147: shifted from 266 so the new spawn at the boss
      // antipode 258.8° does not start inside its trigger range).
      { type: 'foe', foe: 'stapler', deg: 274, range: 5 },
      // Signpost (§107): quiet back side of the planet.
      { type: 'signpost', deg: 340 },
      // §136 (user order): 3 of each element foe on earth, evenly
      // distributed outside the clinic/tape-boss/shop-cluster arcs.
      // Appended AFTER the existing foe entries so saved foe ids
      // (incl. the boss's defeated flag) stay stable. Final layout:
      // scotch 32/150/312, stapler 98/266/334, triangle 124/290/356.
      { type: 'foe', foe: 'stapler',  deg: 334, range: 5 },
      { type: 'foe', foe: 'scotch',   deg: 32,  range: 6 },
      { type: 'foe', foe: 'scotch',   deg: 312, range: 6 },
      { type: 'foe', foe: 'triangle', deg: 124, range: 5 },
      { type: 'foe', foe: 'triangle', deg: 356, range: 5 },
    ],
    // §119 (user order): NO pre-placed twist decor on earth — the
    // memo-tree/button-rock/pencil-pot/pin-mushroom/pencil-lamp set
    // is gacha-only now; the player places it via decorate mode
    // (front/back layer toggle). North keeps its placements for now.
    front: [],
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
      { type: 'piggy-bank', deg: 88, variant: 'ribbon' },
      // Signpost (§107): empty stretch past the clinic.
      { type: 'signpost', deg: 110 },
      { type: 'pencil-pot',  deg: 149.0 },
      // Field foe (§48): stapler (소가), patrols 202–218°.
      { type: 'foe', foe: 'stapler', deg: 210, range: 8 },
      // Signpost (§107): far side, past the foe patrol.
      { type: 'signpost', deg: 260 },
      // Piggy bank (§109): far-side stretch before the wrap decor.
      { type: 'piggy-bank', deg: 315, variant: 'yellow' },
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
