import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { Layer, type HotspotDef, type LayerDef, type RoomDef, type Vec2 } from '../../engine/types';
import { dropTurn } from '../c2';
import { C4_AMBIENTS, PEANUT, SEVEN, c4, c4Enter, c4Exit, c4PartyHotspots, entryOf, setArrival, withC4, withC4Actors, withC4Casts } from '../c4';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * Under the Bed (chapter4-spec.md §2.3): a PLACEHOLDER from the chapter-4
 * foundation, so the dev scenes, the party and the exits work before the
 * room is built. It has the room's size, walk area, entry and exits (§1.4)
 * and the party wiring (`c4Enter`/`c4Exit`, `C4_AMBIENTS`, the party
 * hotspots, `withC4Actors`/`withC4Casts`); the room developer replaces the
 * art, adds the hotspots of §2.3 to the `withC4` table and fills
 * `c4Hooks.enter.underbed` (arrivals, the eye's pupil, …).
 *
 * Only Peanut and Seven come here; Kit never does.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const W = 960;
const H = 450;

/** The lamp is on (spec §2.3: two palettes, dark before `c4Lamp`). */
const lit = (s: GameState): boolean => !!s.getFlag('c4Lamp');

/** Placeholder art: the slats, the back wall with the mouse hole, the floor
 *  and the carpet strip, in the dark or the light palette. */
function backArt(s: GameState): string {
  const L = lit(s);
  const c = L
    ? { slat: '#a8743e', cloth: '#dfe8f2', wall: '#8a6a7a', skirt: '#6d4f3c', floor: '#b98a5a', carpet: '#e9c46a', hole: '#2a1a14' }
    : { slat: '#3b4250', cloth: '#58606e', wall: '#3a4150', skirt: '#2e3440', floor: '#454c5a', carpet: '#7c8494', hole: '#101318' };
  return [
    `<rect x="0" y="0" width="${W}" height="${H}" fill="${c.wall}"/>`,
    `<rect x="0" y="0" width="${W}" height="120" fill="${c.cloth}"/>`,
    ...[0, 1, 2, 3, 4].map((k) => `<rect x="${40 + k * 190}" y="0" width="70" height="120" fill="${c.slat}"/>`),
    `<rect x="0" y="280" width="${W}" height="20" fill="${c.skirt}"/>`,
    `<path d="M820 300 L820 245 Q865 195 910 245 L910 300 Z" fill="${c.hole}"/>`,
    `<rect x="0" y="300" width="${W}" height="132" fill="${c.floor}"/>`,
    `<rect x="0" y="432" width="${W}" height="18" fill="${c.carpet}"/>`,
    L ? '' : `<rect x="0" y="0" width="${W}" height="${H}" fill="#0b0e16" opacity="0.35"/>`,
  ].join('');
}

const layers: LayerDef[] = [{ id: 'back', depth: Layer.BEHIND, x: 0, y: 0, w: W, h: H, svg: backArt }];

// ---- the exits (spec §2.3) ----

/** Out to the bedroom (its `underbed` entry once the bedroom has it). */
async function goOut(ctx: ScriptContext): Promise<void> {
  setArrival(ctx.state.activeChar, 'gap');
  await ctx.goToRoom('bedroom', entryOf('bedroom', 'underbed'));
}

/** The mouse hole: Seven goes in (one way, to Mouse Town's `tunnel`). */
async function intoHole(ctx: ScriptContext): Promise<void> {
  setArrival(SEVEN, 'hole');
  await ctx.goToRoom('mousetown', 'tunnel');
}

const HOLE_REFUSAL = t('Toot?! (In THERE? With MICE? No, no, no!)', 'Töröö?! (Da REIN? Zu den MÄUSEN? Nein, nein, nein!)');

const HOTSPOTS: HotspotDef[] = [
  { id: 'out', name: t('out', 'raus'), rect: { x: 200, y: 432, w: 760, h: 18 }, walkTo: P(480, 428), defaultVerb: 'use' },
  { id: 'hole', name: t('mouse hole', 'Mauseloch'), rect: { x: 820, y: 200, w: 90, h: 100 }, walkTo: P(865, 318), defaultVerb: 'use' },
];

const room: RoomDef = {
  id: 'underbed',
  name: t('under the bed', 'unter dem Bett'),
  size: { w: W, h: H },
  layers,
  walkArea: [P(210, 300), P(560, 300), P(560, 348), P(680, 348), P(680, 300), P(940, 300), P(940, 430), P(210, 430)],
  actors: withC4Actors([], 'underbed'),
  assets: withC4Casts({}, 'underbed'),
  entries: { front: { x: 480, y: 410, facing: 'up' } },
  hotspots: [
    ...c4PartyHotspots(),
    ...withC4('underbed', HOTSPOTS, {
      out: {
        [PEANUT]: { use: goOut },
        [SEVEN]: { use: goOut },
      },
      hole: {
        [PEANUT]: { use: HOLE_REFUSAL },
        [SEVEN]: { use: intoHole },
      },
    }),
  ],
  music: 'c4-under',
  ambients: C4_AMBIENTS,
  onExit: async (ctx) => {
    if (c4(ctx.state)) return c4Exit(ctx, 'underbed');
    dropTurn();
  },
  onEnter: async (ctx) => {
    dropTurn();
    if (c4(ctx.state)) return c4Enter(ctx, 'underbed');
  },
};

export const UNDERBED: RoomModule = { room };
