import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { AmbientDef, HotspotDef, LayerDef, RoomDef } from '../../engine/types';
import { Layer } from '../../engine/types';
import { bigNose, CK, clockBg, doorFlower, gearLayer, GEARS, lever } from '../art/clockroom';
import { dropTurn } from '../c2';
import { C5_AMBIENTS, type C5Table, c5Enter, c5Exit, c5Hotspots, c5Music, flowerPair, lazy5, tickle, withC5Actors, withC5Casts } from '../c5';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * Behind Big Ben's clock face (chapter5-spec.md §2, D1–E3). The frame only:
 * plan, layers, turning gears and hotspots; the scenes come in through
 * `c5Hooks` and `C5_TABLE`.
 */
const on = (s: GameState, k: string) => !!s.getFlag(k);
const P = (x: number, y: number) => ({ x, y });
const box = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x, y: b.y, w: b.w, h: b.h });
const noseIn = (s: GameState) => on(s, 'c5LeverDone') && !on(s, 'c5Sneezed');

const LAYERS: LayerDef[] = [
  { id: 'bg', depth: Layer.BEHIND, w: CK.w, h: CK.h, svg: clockBg() },
  ...GEARS.map((g): LayerDef => ({ id: g.id, depth: Layer.BEHIND, x: g.x - g.r - 4, y: g.y - g.r - 4, w: 2 * g.r + 8, h: 2 * g.r + 8, svg: gearLayer(g) })),
  { id: 'bignose5', depth: Layer.BEHIND, ...box(CK.nose), svg: bigNose(), visible: noseIn },
  { id: 'lever5', depth: Layer.BEHIND, ...box(CK.lever), svg: (s) => lever(on(s, 'c5LeverDone')) },
  { id: 'flower5', depth: Layer.BEHIND, ...box(CK.flower), svg: (s) => doorFlower(flowerPair(s) !== null) },
];

const OWN: HotspotDef[] = [
  { id: 'door5', name: t('door', 'Tür'), rect: box(CK.door), walkTo: P(56, 368), facing: 'up' },
  { id: 'flower5', name: t('flower', 'Blume'), rect: box(CK.flower), walkTo: P(138, 370), facing: 'up' },
  { id: 'stairs', name: t('stairs', 'Treppe'), rect: box(CK.stairs), walkTo: P(300, 372), facing: 'left' },
  { id: 'clockmice', name: t('mouse hole', 'Mauseloch'), rect: box(CK.mice), walkTo: P(380, 362), facing: 'up' },
  { id: 'clockface', name: t('clock', 'Uhr'), rect: box(CK.face), walkTo: P(520, 366), facing: 'up' },
  // In front of the clock face: later in the list.
  { id: 'bignose', name: t('big nose', 'große Nase'), rect: box(CK.nose), walkTo: P(556, 364), facing: 'up', visible: noseIn, defaultVerb: 'use' },
  { id: 'lever', name: t('lever', 'Hebel'), rect: box(CK.lever), walkTo: P(752, 368), facing: 'up' },
];

const C5_TABLE: C5Table = {
  flower5: { player: { onItem: { use: { duster: tickle } } } },
};

const spots = lazy5(() => c5Hotspots({ own: OWN, table: C5_TABLE }));

/** The gears turn, tooth by tooth, on the music's beat. */
const gearsTurn: AmbientDef = {
  every: [500, 500],
  run: async (ctx) => {
    await Promise.all(
      GEARS.map((g) => {
        const o = ctx.layerObj(g.id);
        return ctx.tween(o, { angle: o.angle + (g.turn * 360) / g.teeth / 2, ease: 'Quad.easeOut' }, 200, { skippable: false });
      })
    );
  },
};

const room: RoomDef = {
  id: 'clockroom',
  name: t('the clock room', 'das Uhrenzimmer'),
  size: { w: CK.w, h: CK.h },
  layers: LAYERS,
  walkArea: [P(10, 356), P(950, 356), P(954, 444), P(6, 444)],
  scaling: { yTop: 356, scaleTop: 0.96, yBottom: 444, scaleBottom: 1.12 },
  entries: { door: { x: 70, y: 400, facing: 'right' } },
  get music() {
    return c5Music(engine.state, 'clockroom');
  },
  assets: withC5Casts({}, 'clockroom'),
  actors: withC5Actors([]),
  get hotspots() {
    return spots();
  },
  ambients: [...C5_AMBIENTS, gearsTurn],
  onEnter: async (ctx) => {
    dropTurn();
    for (const g of GEARS) ctx.layerObj(g.id).setOrigin(0.5).setPosition(g.x, g.y);
    await c5Enter(ctx, 'clockroom');
  },
  onExit: (ctx) => c5Exit(ctx, 'clockroom'),
};

export const CLOCKROOM: RoomModule = { room };
