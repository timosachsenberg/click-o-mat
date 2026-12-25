import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import type { AmbientDef, LayerDef, Vec2 } from '../../engine/types';
import { INK, type Pt, group, text } from '../../game/art/toon';
import { FLOWERS, GOLDDUST, type FlowerSize, type FlowerState, flowerArt, goldDust, vine } from '../art/flower';
import { hasActor } from '../c4';

/**
 * Chapter 5: a hanging flower of a room, one layer per picture. The kitchen
 * and the classroom use it. Between scenes an ambient shows it asleep or
 * awake, as the state says (`awake`); a scene stages it with `show` and gives
 * it back with `free`. Everything here is alpha and position only, so a
 * repaint never disturbs it; `reset` puts it right on every room entry.
 */
export interface HangingFlower {
  layers: LayerDef[];
  ambient: AmbientDef;
  /** Hold one picture (a scene). */
  show: (ctx: ScriptContext, state: FlowerState, f?: number) => void;
  /** Back to what the state says. */
  free: (ctx: ScriptContext) => void;
  /** On every room entry: at its place, nothing staged. */
  reset: (ctx: ScriptContext) => void;
  /** Bend down by `dy` px (0: back up). */
  bend: (ctx: ScriptContext, dy: number, ms: number) => Promise<void>;
  /** a… a… a… ACHOO!, the gold dust sinking on whoever stands below. */
  sneeze: (ctx: ScriptContext) => Promise<void>;
  /** The nose, in the room, as it hangs now. */
  nose: () => Vec2;
}

const PICTURES: Array<[FlowerState, number]> = [
  ['asleep', 0], ['asleep', 1], ['awake', 0], ['awake', 1], ['blink', 0], ['inhale', 0], ['inhale', 1], ['achoo', 0], ['achoo', 1],
];

const LETTERS = { w: 250, h: 110 };
/** The noise of a sneeze, in big comic letters. */
function achooLetters(): string {
  const l = (x: number, y: number, c: string, size: number, r: number) => text(x, y, c, { size, fill: '#ffe066', stroke: INK, sw: 7, rotate: r });
  return [...'ACHOO!'].map((c, k) => l(34 + k * 36, 74 - [0, 6, 10, 10, 6, 0][k], c, 38 + k * 3, -12 + k * 5)).join('');
}
function breathLetters(): string {
  return ['a…', 'a…', 'a…'].map((c, k) => text(30 + k * 52, 60 - k * 12, c, { size: 20 + k * 7, fill: '#ffffff', stroke: INK, sw: 5, rotate: -8 + k * 6 })).join('');
}

export interface FlowerSpec {
  size: FlowerSize;
  /** The face's centre in the room. */
  at: Vec2;
  depth: number;
  /** How far the stem goes up from the face, and its sideways swing. */
  stem: number;
  swing?: number;
  awake: (s: GameState) => boolean;
  visible?: (s: GameState) => boolean;
  /** Where the gold dust sinks (its centre), and how big it is. */
  dust: Vec2;
  dustScale: number;
  /** The left top of the big letters. */
  letters: Vec2;
}

export function hangingFlower(spec: FlowerSpec): HangingFlower {
  const B = FLOWERS[spec.size];
  const at = { x: spec.at.x - B.cx, y: spec.at.y - B.cy };
  const { depth, visible } = spec;
  const id = (st: FlowerState, f: number) => `fl5-${st}${f}`;
  const w = spec.size === 'small' ? 11 : 17;
  const STEM = { w: 150, h: spec.stem + 10 };
  const sw = spec.swing ?? 14;
  const stemPts: Pt[] = [[75 - sw * 0.4, -20], [75 + sw, spec.stem * 0.3], [75 - sw * 0.6, spec.stem * 0.68], [75, spec.stem]];
  const stem = { x: spec.at.x - 75, y: spec.at.y - spec.stem };
  const G = { w: GOLDDUST.w * spec.dustScale, h: GOLDDUST.h * spec.dustScale };
  const layers: LayerDef[] = [
    { id: 'fl5-stem', depth, x: stem.x, y: stem.y, w: STEM.w, h: STEM.h, svg: vine(stemPts, { w, wEnd: w * 0.8, leaf: spec.size === 'small' ? 20 : 30, every: 58, seed: 7, open: 'both' }), visible },
    ...PICTURES.map(([st, f]): LayerDef => ({ id: id(st, f), depth: depth + 0.1, x: at.x, y: at.y, w: B.w, h: B.h, svg: flowerArt(spec.size, st, { f }), alpha: st === 'asleep' && !f ? 1 : 0, visible })),
    ...[0, 1, 2, 3].map((k): LayerDef => ({ id: `fl5-dust${k}`, depth: 446, x: spec.dust.x - G.w / 2, y: spec.dust.y - G.h / 2, w: G.w, h: G.h, svg: group(goldDust(k), `scale(${spec.dustScale})`), alpha: 0 })),
    { id: 'fl5-breath', depth: 447, x: spec.letters.x, y: spec.letters.y, w: LETTERS.w, h: LETTERS.h, svg: breathLetters(), alpha: 0 },
    { id: 'fl5-achoo', depth: 447, x: spec.letters.x, y: spec.letters.y, w: LETTERS.w, h: LETTERS.h, svg: achooLetters(), alpha: 0 },
  ];

  let staged = false;
  let dy = 0;
  let blinkAt = 0;
  const put = (ctx: ScriptContext, st: FlowerState, f: number) => {
    const now = id(st, st === 'blink' ? 0 : f);
    for (const [s2, f2] of PICTURES) ctx.layerObj(id(s2, f2)).setAlpha(id(s2, f2) === now ? 1 : 0);
  };
  const parts = (ctx: ScriptContext) => PICTURES.map(([st, f]) => ctx.layerObj(id(st, f)));
  const natural = (ctx: ScriptContext) => {
    const now = ctx.gameTime;
    if (!spec.awake(ctx.state)) return put(ctx, 'asleep', Math.floor(now / 1100) % 2);
    if (now > blinkAt + 160) blinkAt = now + 2200 + Math.random() * 2600;
    put(ctx, now >= blinkAt ? 'blink' : 'awake', Math.floor(now / 640) % 2);
  };
  const show: HangingFlower['show'] = (ctx, st, f = 0) => {
    staged = true;
    put(ctx, st, f);
  };
  const free: HangingFlower['free'] = (ctx) => {
    staged = false;
    natural(ctx);
  };
  const place = (ctx: ScriptContext) => {
    ctx.layerObj('fl5-stem').setY(stem.y + dy);
    for (const p of parts(ctx)) p.setY(at.y + dy);
  };
  return {
    layers,
    ambient: {
      every: [120, 120],
      run: async (ctx) => {
        if (!staged) natural(ctx);
      },
    },
    show,
    free,
    reset(ctx) {
      dy = 0;
      staged = false;
      place(ctx);
      for (const k of ['breath', 'achoo', 'dust0', 'dust1', 'dust2', 'dust3']) ctx.layerObj(`fl5-${k}`).setAlpha(0);
      natural(ctx);
    },
    async bend(ctx, to, ms) {
      const k = { v: dy };
      await ctx.tween(k, { v: to, ease: 'Sine.easeInOut', onUpdate: () => ((dy = k.v), place(ctx)) }, ms);
      dy = to;
      if (hasActor(ctx, 'player')) place(ctx);
    },
    async sneeze(ctx) {
      const breath = ctx.layerObj('fl5-breath');
      const big = ctx.layerObj('fl5-achoo');
      const dusts = [0, 1, 2, 3].map((k) => ctx.layerObj(`fl5-dust${k}`));
      try {
        breath.setAlpha(1);
        for (let k = 0; k < 6; k++) {
          show(ctx, 'inhale', k % 2);
          await ctx.wait(190);
        }
        breath.setAlpha(0);
        show(ctx, 'achoo', 0);
        big.setAlpha(1);
        ctx.sfx('thunder');
        ctx.shake(350, 0.008);
        for (let k = 0; k < 4; k++) {
          dusts.forEach((d, j) => d.setAlpha(j === k ? 1 : 0));
          if (k === 1) ctx.sfx('zap');
          if (k === 2) {
            show(ctx, 'achoo', 1);
            big.setAlpha(0);
          }
          await ctx.wait([260, 420, 420, 420][k]);
        }
        await ctx.tween(dusts[3], { alpha: 0 }, 300);
      } finally {
        for (const o of [breath, big, ...dusts]) if (o.active) o.setAlpha(0);
      }
      show(ctx, 'awake', 0);
    },
    nose: () => ({ x: at.x + B.nose.x, y: at.y + B.nose.y + dy }),
  };
}

/** A small tool in somebody's hand: drawn pointing up, turning round the hand at its lower end (`grip`). */
export function handLayer(id: string, w: number, h: number, svg: string): LayerDef {
  return { id, depth: 448, x: 0, y: 0, w, h, svg, alpha: 0 };
}
export function holdAt(ctx: ScriptContext, id: string, at: Vec2, angle: number, gripY: number): void {
  ctx.layerObj(id).setOrigin(0.5, gripY).setPosition(at.x, at.y).setAngle(angle).setAlpha(1);
}

/** `id` jumps to `to` in an arc `up` px high (a small body on furniture). */
export async function hop(ctx: ScriptContext, id: string, to: Vec2, up: number, ms = 420): Promise<void> {
  const a = ctx.actor(id);
  const from = { x: a.x, y: a.y };
  if (Math.abs(to.x - from.x) > 3) ctx.face(id, to.x < from.x ? 'left' : 'right');
  const k = { v: 0 };
  ctx.sfx('step');
  await ctx.tween(k, { v: 1, ease: 'Linear', onUpdate: () => a.sprite.active && a.setPosition(from.x + (to.x - from.x) * k.v, from.y + (to.y - from.y) * k.v - up * 4 * k.v * (1 - k.v)) }, ms);
  if (a.sprite.active) a.setPosition(to.x, to.y);
}
