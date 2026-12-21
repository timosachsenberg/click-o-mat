import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { Layer, type HotspotDef, type LayerDef, type RoomDef, type Vec2 } from '../../engine/types';
import { dropTurn } from '../c2';
import { C4_AMBIENTS, SEVEN, c4, c4Enter, c4Exit, c4PartyHotspots, entryOf, holds, setArrival, sevenSay4, withC4, withC4Actors, withC4Casts } from '../c4';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * Mouse Town (chapter4-spec.md §2.5): a PLACEHOLDER from the chapter-4
 * foundation, so the dev scenes, the party and the exits work before the
 * room is built. It has the room's size, its walk area (the pitch through
 * the gate with `c4GateOpen`), the two entries and the three exits (§1.4)
 * and the party wiring (`c4Enter`/`c4Exit`, `C4_AMBIENTS`, the party
 * hotspots, `withC4Actors` with the guard, the coach and the keeper,
 * `withC4Casts`); the room developer replaces the art, adds the hotspots of
 * §2.5 to the `withC4` table and fills `c4Hooks.enter.mousetown`.
 *
 * Only Number Seven comes here.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const W = 1440;
const H = 450;

/** Placeholder art: the floorboards, the wall shaft with the Green Lift, Main
 *  Street, the stadium's fence and pitch, the Attic Stairs. */
function backArt(): string {
  return [
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#c98f5c"/>`,
    `<rect x="0" y="0" width="${W}" height="60" fill="#7a5233"/>`,
    `<rect x="0" y="60" width="300" height="390" fill="#a0563c"/>`,
    `<rect x="140" y="0" width="20" height="${H}" fill="#9fd67a"/>`,
    `<circle cx="40" cy="390" r="48" fill="#3a2418"/>`,
    ...[0, 1, 2].map((k) => `<rect x="${330 + k * 95}" y="300" width="70" height="95" fill="${['#5b8bd6', '#d65b5b', '#e8c84a'][k]}"/>`),
    `<rect x="620" y="200" width="640" height="190" fill="#4f9a4a"/>`,
    `<rect x="620" y="300" width="640" height="10" fill="#e8d6a8"/>`,
    `<rect x="1260" y="60" width="180" height="390" fill="#b07a48"/>`,
    `<rect x="0" y="395" width="${W}" height="55" fill="#8a5d3b"/>`,
  ].join('');
}

const layers: LayerDef[] = [{ id: 'back', depth: Layer.BEHIND, x: 0, y: 0, w: W, h: H, svg: backArt() }];

/** The street; with `c4GateOpen` the pitch through the gate too (spec §2.5). */
function walkArea(s: GameState): Vec2[] {
  if (!s.getFlag('c4GateOpen')) return [P(40, 395), P(1400, 395), P(1400, 440), P(40, 440)];
  return [
    P(40, 395),
    P(860, 395),
    P(860, 390),
    P(700, 390),
    P(700, 320),
    P(1200, 320),
    P(1200, 390),
    P(900, 390),
    P(900, 395),
    P(1400, 395),
    P(1400, 440),
    P(40, 440),
  ];
}

// ---- the exits (spec §2.5) ----

const WHEEE = t('Squeak! (Wheee!)', 'Piep! (Juhuuu!)');
const NO_PAWS = t('Squeak! (With a capsule? I need my paws!)', 'Piep! (Mit einer Kapsel? Ich brauche meine Pfoten!)');

/** The tunnel: out in the bedroom, at its `hole` entry once the bedroom has it. */
async function tunnel(ctx: ScriptContext): Promise<void> {
  setArrival(SEVEN, 'tunnel');
  await ctx.goToRoom('bedroom', entryOf('bedroom', 'hole'));
}

/** The Green Lift down to the kitchen (`lift` entry once the kitchen has it); not with the capsule. */
async function lift(ctx: ScriptContext): Promise<void> {
  if (holds(ctx.state, 'xxl', SEVEN)) return sevenSay4(ctx, NO_PAWS);
  if (await ctx.once('c4LiftRide')) await sevenSay4(ctx, WHEEE);
  setArrival(SEVEN, 'lift');
  await ctx.goToRoom('kitchen', entryOf('kitchen', 'lift'));
}

/** Up the Attic Stairs to the attic's mouse corner (`mousecorner` once the attic has it). */
async function atticStairs(ctx: ScriptContext): Promise<void> {
  setArrival(SEVEN, 'atticstairs');
  await ctx.goToRoom('attic', entryOf('attic', 'mousecorner'));
}

const HOTSPOTS: HotspotDef[] = [
  { id: 'tunnel', name: t('tunnel', 'Tunnel'), rect: { x: 0, y: 340, w: 80, h: 100 }, walkTo: P(60, 420), defaultVerb: 'use' },
  { id: 'lift', name: t('Green Lift', 'Grüner Lift'), rect: { x: 110, y: 120, w: 90, h: 300 }, walkTo: P(160, 420), defaultVerb: 'use' },
  // §1.4's name. §2.5 says "to the attic // zum Dachboden", which the sentence line
  // turns into "Walk to to the attic" / "Gehe zu zum Dachboden": the spec must pick one.
  { id: 'atticstairs', name: t('Attic Stairs', 'Dachbodentreppe'), rect: { x: 1300, y: 300, w: 140, h: 140 }, walkTo: P(1380, 420), defaultVerb: 'use' },
];

const room: RoomDef = {
  id: 'mousetown',
  name: t('Mouse Town', 'Mäusestadt'),
  size: { w: W, h: H },
  layers,
  walkArea,
  actors: withC4Actors([], 'mousetown'),
  assets: withC4Casts({}, 'mousetown'),
  entries: {
    tunnel: { x: 60, y: 420, facing: 'right' },
    attic: { x: 1380, y: 420, facing: 'left' },
  },
  hotspots: [
    ...c4PartyHotspots(),
    ...withC4('mousetown', HOTSPOTS, {
      tunnel: { [SEVEN]: { use: tunnel } },
      lift: { [SEVEN]: { use: lift } },
      atticstairs: { [SEVEN]: { use: atticStairs } },
    }),
  ],
  music: 'c4-mousemarch',
  ambients: C4_AMBIENTS,
  onExit: async (ctx) => {
    if (c4(ctx.state)) return c4Exit(ctx, 'mousetown');
    dropTurn();
  },
  onEnter: async (ctx) => {
    dropTurn();
    if (c4(ctx.state)) return c4Enter(ctx, 'mousetown');
  },
};

export const MOUSETOWN: RoomModule = { room };
