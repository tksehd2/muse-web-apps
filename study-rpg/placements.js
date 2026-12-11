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
//          layer ACTION objects (houses/shops you can interact with)
//          must live on, and decoration may live here too.
//   front: objects on the FRONT layer — they pass IN FRONT of the
//          hero. DECORATION ONLY: never put anything the player
//          interacts with here.
//
// ENTRY FIELDS:
//   type:    'tree' | 'house' | 'weapon-a' | 'weapon-b' |
//            'skill-fire' | 'skill-water' | 'skill-grass' |
//            'sticker-shop' | 'clinic' |
//            'foe'
//            (the sprite: tree → prop-tree; buildings' texture keys
//            equal their type names. All buildings are authored to
//            fit a 256×256 box, §44/§45. The three skill shops are
//            one per element, each in its element's point colour:
//            fire #ff9267 / water #70c8fc / grass #a5e487. The
//            'clinic' is the recovery point (§46): ONE common design
//            on every planet — interacting fully restores HP. Its
//            interaction target is derived from this entry by the
//            engine, so moving the deg moves sprite AND trigger.
//            'foe' (§48): a field monster — extra fields below. Its
//            sprite, patrol and battle trigger all derive from this
//            entry too.)
//   deg:     position as an ANGLE IN DEGREES around the planet.
//            Convention: 0° is the TOP of the planet (the point that
//            sits at the hero's anchor when the world rotation is 0).
//            Degrees increase CLOCKWISE on screen — the direction the
//            hero travels when walking right — and wrap at 360°.
//            Arc length along the ground = deg × π/180 × R
//            (ichichome R=1222 → 1° ≈ 21.3 units;
//             north-bank R=815 → 1° ≈ 14.2 units).
//   variant: (optional) tree only: 'gold' → the golden tree sprite
//            (prop-tree-gold). Omit for the normal green tree.
//   flip:    (optional) true mirrors the sprite horizontally
//            (e.g. a house whose door sits on the other side).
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
      { type: 'house', deg: 15 },
      { type: 'tree',  deg: 39.6 },
      // Recovery clinic (§46): s≈1322 — a short walk LEFT of spawn
      // (s=1584) and clear of the tape tower (s=1680): no visual or
      // trigger-range overlap with either.
      { type: 'clinic', deg: 62 },
      // Field foe (§48): stapler (소가), patrols 94–106°.
      { type: 'foe', foe: 'stapler', deg: 100, range: 6 },
      { type: 'house', deg: 130 },
      { type: 'tree',  deg: 152.8 },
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
      // (212 wide): 227.5 + (106+10+128)/21.3 ≈ 238.9°. The house
      // that sat at 245° moved to 251.3° to keep the same gap.
      { type: 'sticker-shop', deg: 238.9 },
      { type: 'house', deg: 251.3 },
      { type: 'tree',  deg: 271.7 },
      // Field foe (§48): stapler (소가), patrols 294–306°.
      { type: 'foe', foe: 'stapler', deg: 300, range: 6 },
      { type: 'house', deg: 330, flip: true },
    ],
    front: [
      { type: 'tree', deg: 59.4,  variant: 'gold' },
      { type: 'tree', deg: 160,   variant: 'gold' },
      { type: 'tree', deg: 319.8, variant: 'gold' },
    ],
  },
  'north-bank': {
    back: [
      { type: 'tree',  deg: 19.1 },
      // Recovery clinic (§46): s≈640 — a short walk RIGHT of the
      // tape/arrival point (s=240), clear of the tape's trigger
      // range and of the tree at 19.1° (s≈272).
      { type: 'clinic', deg: 45 },
      { type: 'house', deg: 110 },
      { type: 'tree',  deg: 149.0 },
      // Field foe (§48): stapler (소가), patrols 202–218°.
      { type: 'foe', foe: 'stapler', deg: 210, range: 8 },
      { type: 'house', deg: 300, flip: true },
    ],
    front: [
      { type: 'tree', deg: 70.7,  variant: 'gold' },
      { type: 'tree', deg: 210.1, variant: 'gold' },
    ],
  },
};
