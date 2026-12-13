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
//            (ichichome R=815 → 1° ≈ 14.2 units (§159 4 tiles);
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
    // §159 (user 2026-12-13): earth 2 -> 4 band tiles (R=815,
    // circ≈5121, 1°≈14.2u) — 4 is the minimum world size.
    // Respread in the same relative order, buildings non-overlapping
    // (shop row 168-258°, 18° spacing), boss/tape 95°, spawn 273.2°
    // (antipode, clear of sticker shop). Foes in gaps/open stretches,
    // patrol range 2°. Entry ORDER unchanged so saved foe ids stable.
    back: [
      { type: 'piggy-bank', deg: 132, variant: 'pink' },
      { type: 'clinic', deg: 70 },
      { type: 'foe', foe: 'stapler', deg: 118, range: 2 },
      { type: 'signpost', deg: 83 },
      { type: 'foe', foe: 'magnet', deg: 95, range: 0 },
      // §160 (user 2026-12-13): one piggy bank per planet —
      // blue bank at 302° removed, pink at 132° kept.
      { type: 'foe', foe: 'scotch', deg: 177, range: 2 },
      { type: 'vending-machine', deg: 150 },
      { type: 'signpost', deg: 199 },
      { type: 'weapon-a',    deg: 168 },
      { type: 'weapon-b',    deg: 186 },
      { type: 'skill-fire',  deg: 204 },
      { type: 'skill-water', deg: 222 },
      { type: 'skill-grass', deg: 240 },
      { type: 'sticker-shop', deg: 258 },
      { type: 'signpost', deg: 327 },
      { type: 'foe', foe: 'triangle', deg: 140, range: 2 },
      { type: 'foe', foe: 'stapler', deg: 290, range: 2 },
      { type: 'signpost', deg: 22 },
      { type: 'foe', foe: 'stapler',  deg: 12, range: 2 },
      { type: 'foe', foe: 'scotch',   deg: 315, range: 2 },
      { type: 'foe', foe: 'scotch',   deg: 32, range: 2 },
      { type: 'foe', foe: 'triangle', deg: 340, range: 2 },
      { type: 'foe', foe: 'triangle', deg: 52, range: 2 },
    ],
    front: [],
  },
  'north-bank': {
    // §190 WORLD 2 school, 6 tiles (R=1222, 1°≈21.3u). Tape/arrival
    // 95°, teacher boss 102° guards the tape. Shops common (same
    // cluster as world1), clinic, vending, ONE piggy bank.
    // Foes 9 (3 each: drawing 소 / textbook 중 / eraser 중) in gaps.
    back: [
      { type: 'clinic', deg: 70 },
      { type: 'signpost', deg: 83 },
      { type: 'foe', foe: 'teacher', deg: 282, range: 0 }, // §191 guards sky tape 275°
      { type: 'piggy-bank', deg: 132, variant: 'blue' },
      // §191: shop cluster arc-spaced like world1 (256u between
      // buildings = 12° on R=1222; copied 18° gave 384u gaps).
      { type: 'vending-machine', deg: 156 },
      { type: 'weapon-a',    deg: 168 },
      { type: 'weapon-b',    deg: 180 },
      { type: 'skill-fire',  deg: 192 },
      { type: 'skill-water', deg: 204 },
      { type: 'skill-grass', deg: 216 },
      { type: 'sticker-shop', deg: 228 },
      { type: 'signpost', deg: 240 },
      { type: 'signpost', deg: 327 },
      { type: 'foe', foe: 'drawing',  deg: 15, range: 2 },
      { type: 'foe', foe: 'textbook', deg: 35, range: 2 },
      { type: 'foe', foe: 'eraser',   deg: 55, range: 2 },
      { type: 'foe', foe: 'drawing',  deg: 118, range: 2 },
      { type: 'foe', foe: 'textbook', deg: 140, range: 2 },
      { type: 'foe', foe: 'eraser',   deg: 285, range: 2 },
      { type: 'foe', foe: 'drawing',  deg: 305, range: 2 },
      { type: 'foe', foe: 'textbook', deg: 340, range: 2 },
      { type: 'foe', foe: 'eraser',   deg: 355, range: 2 },
    ],
    front: [],
  },
  'village': {
    // §191 planet 3 stub, 6 tiles. Arrival/return tape 95°,
    // common shops arc-spaced 12°, clinic, vending, ONE piggy.
    back: [
      { type: 'clinic', deg: 70 },
      { type: 'signpost', deg: 83 },
      { type: 'piggy-bank', deg: 132, variant: 'yellow' },
      { type: 'vending-machine', deg: 156 },
      { type: 'weapon-a',    deg: 168 },
      { type: 'weapon-b',    deg: 180 },
      { type: 'skill-fire',  deg: 192 },
      { type: 'skill-water', deg: 204 },
      { type: 'skill-grass', deg: 216 },
      { type: 'sticker-shop', deg: 228 },
      { type: 'signpost', deg: 240 },
      { type: 'foe', foe: 'drawing',  deg: 15, range: 2 },
      { type: 'foe', foe: 'textbook', deg: 35, range: 2 },
      { type: 'foe', foe: 'eraser',   deg: 55, range: 2 },
      { type: 'foe', foe: 'drawing',  deg: 118, range: 2 },
      { type: 'foe', foe: 'textbook', deg: 305, range: 2 },
      { type: 'foe', foe: 'eraser',   deg: 340, range: 2 },
    ],
    front: [],
  },
};
