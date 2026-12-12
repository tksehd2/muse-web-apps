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
//            (ichichome R=407 → 1° ≈ 7.11 units (§158 2 tiles);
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
    // §158 (user 2026-12-13): earth shrunk 6 -> 2 band tiles
    // (R=407, circ≈2558, 1°≈7.11u). Buildings (~215-256u each)
    // respread non-overlapping in the same relative order;
    // shop row contiguous. Foes sit in building-edge gaps
    // (patrol range 2°) so shop triggers stay reachable.
    // Boss/tape s=760 (107°), spawn s=336 (47.3°).
    // Entry ORDER unchanged from §136 so saved foe ids
    // (incl. boss defeated flag) stay stable.
    back: [
      { type: 'piggy-bank', deg: 164.6, variant: 'pink' },
      { type: 'clinic', deg: 73.2 },
      { type: 'foe', foe: 'stapler', deg: 139.3, range: 2 },
      { type: 'signpost', deg: 128.1 },
      { type: 'foe', foe: 'magnet', deg: 107.0, range: 0 },
      { type: 'piggy-bank', deg: 213.9, variant: 'blue' },
      { type: 'foe', foe: 'scotch', deg: 175.9, range: 2 },
      { type: 'vending-machine', deg: 197.0 },
      { type: 'signpost', deg: 216.7 },
      { type: 'weapon-a',    deg: 226.7 },
      { type: 'weapon-b',    deg: 258.9 },
      { type: 'skill-fire',  deg: 290.8 },
      { type: 'skill-water', deg: 323.8 },
      { type: 'skill-grass', deg: 355.6 },
      { type: 'sticker-shop', deg: 29.3 },
      { type: 'signpost', deg: 52.1 },
      { type: 'foe', foe: 'triangle', deg: 153.4, range: 2 },
      { type: 'foe', foe: 'stapler', deg: 274.3, range: 2 },
      { type: 'signpost', deg: 170.3 },
      { type: 'foe', foe: 'stapler',  deg: 340.3, range: 2 },
      { type: 'foe', foe: 'scotch',   deg: 209.7, range: 2 },
      { type: 'foe', foe: 'scotch',   deg: 307.2, range: 2 },
      { type: 'foe', foe: 'triangle', deg: 243.3, range: 2 },
      { type: 'foe', foe: 'triangle', deg: 10.8, range: 2 },
    ],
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
