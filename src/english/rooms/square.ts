import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import type { HotspotDef, LayerDef, RoomDef } from '../../engine/types';
import { Layer } from '../../engine/types';
import { bench, budFlower, classRow, giantFlower, peanutStall, silverMan, speaker, squareBg, SQ, towerDoor, vineNose } from '../art/square';
import { dropTurn } from '../c2';
import { C5_AMBIENTS, type C5Table, c5Enter, c5Exit, c5Go, c5Hotspots, c5Music, flowerPair, lazy5, tickle, withC5Actors, withC5Casts } from '../c5';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * Big Ben's square at noon (chapter5-spec.md §2, C1–C4, E2, E4). The frame
 * only: plan, layers, hotspots and the way to the clock room; the scenes come
 * in through `c5Hooks` and `C5_TABLE`.
 */
const on = (s: GameState, k: string) => !!s.getFlag(k);
const P = (x: number, y: number) => ({ x, y });
const box = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x, y: b.y, w: b.w, h: b.h });
const noseHere = (s: GameState) => on(s, 'c5NoseSeen') && !on(s, 'c5Sniffed');

const LAYERS: LayerDef[] = [
  { id: 'bg', depth: Layer.BEHIND, w: SQ.w, h: SQ.h, svg: squareBg() },
  { id: 'door5', depth: Layer.BEHIND, ...box(SQ.door), svg: (s) => towerDoor(on(s, 'c5In')) },
  { id: 'giant5', depth: Layer.BEHIND, ...box(SQ.giant), svg: giantFlower() },
  { id: 'flower5', depth: Layer.BEHIND, ...box(SQ.flower), svg: (s) => budFlower(flowerPair(s) !== null) },
  { id: 'vinenose5', depth: Layer.BEHIND, ...box(SQ.nose), svg: vineNose(), visible: noseHere },
  { id: 'speaker5', depth: Layer.BEHIND, ...box(SQ.speaker), svg: speaker() },
  { id: 'statue5', depth: Layer.BEHIND, ...box(SQ.statue), svg: silverMan() },
  { id: 'stall5', depth: Layer.BEHIND, ...box(SQ.stall), svg: peanutStall() },
  { id: 'classmates5', depth: Layer.BEHIND, ...box(SQ.classmates), svg: classRow() },
  { id: 'bench5', depth: Layer.BEHIND, ...box(SQ.bench), svg: bench() },
];

const OWN: HotspotDef[] = [
  { id: 'stall5', name: t('peanut stall', 'Erdnussstand'), rect: box(SQ.stall), walkTo: P(90, 372), facing: 'up' },
  { id: 'classmates5', name: t('classmates', 'Klassenkameraden'), rect: box(SQ.classmates), walkTo: P(268, 378), facing: 'up', defaultVerb: 'talkto' },
  { id: 'bench', name: t('bench', 'Bank'), rect: box(SQ.bench), walkTo: P(428, 372), facing: 'up' },
  { id: 'gate', name: t('tower door', 'Turmtür'), rect: box(SQ.door), walkTo: P(628, 362), facing: 'up', defaultVerb: 'open' },
  { id: 'flower5', name: t('flower', 'Blume'), rect: box(SQ.flower), walkTo: P(542, 366), facing: 'up' },
  { id: 'vinenose', name: t('little nose', 'kleine Nase'), rect: box(SQ.nose), walkTo: P(712, 366), facing: 'up', visible: noseHere, defaultVerb: 'use' },
  { id: 'speaker5', name: t('loudspeaker', 'Lautsprecher'), rect: box(SQ.speaker), walkTo: P(792, 366), facing: 'up' },
  { id: 'statue5', name: t('silver man', 'Silbermann'), rect: box(SQ.statue), walkTo: P(886, 372), facing: 'up', defaultVerb: 'talkto' },
  { id: 'guard', name: t('guard', 'Wächter'), actor: 'benguard', walkTo: P(610, 400), facing: 'right', defaultVerb: 'talkto' },
];

/** Through the door, once the guard has let them in: the class, without Peanut's body (D1). */
async function upTheTower(ctx: ScriptContext): Promise<void> {
  if (!on(ctx.state, 'c5In')) return;
  await c5Go(ctx, 'clockroom', 'door');
}

const C5_TABLE: C5Table = {
  flower5: { player: { onItem: { use: { duster: tickle } } } },
  gate: { player: { use: upTheTower, open: upTheTower } },
};

const spots = lazy5(() => c5Hotspots({ own: OWN, table: C5_TABLE }));

const room: RoomDef = {
  id: 'square',
  name: t('Big Ben', 'Big Ben'),
  size: { w: SQ.w, h: SQ.h },
  layers: LAYERS,
  walkArea: [P(10, 356), P(950, 356), P(954, 444), P(6, 444)],
  scaling: { yTop: 356, scaleTop: 0.96, yBottom: 444, scaleBottom: 1.12 },
  entries: { bus: { x: 60, y: 415, facing: 'right' }, gate: { x: 628, y: 380, facing: 'down' } },
  get music() {
    return c5Music(engine.state, 'square');
  },
  assets: withC5Casts({}, 'square'),
  actors: withC5Actors([{ id: 'benguard', x: 672, y: 392, facing: 'down' }]),
  get hotspots() {
    return spots();
  },
  ambients: [...C5_AMBIENTS],
  onEnter: async (ctx) => {
    dropTurn();
    await c5Enter(ctx, 'square');
  },
  onExit: (ctx) => c5Exit(ctx, 'square'),
};

export const SQUARE: RoomModule = { room };
