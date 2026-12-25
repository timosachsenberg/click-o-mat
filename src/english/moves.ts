/**
 * The ways from room to room, as the player sees them: on a ladder, down and
 * up a hatch, on stairs, in through a door — and Wanda, who comes in after
 * Kit instead of being there before her.
 *
 * An arrival is staged in the new room's `onEnter`, which starts under the
 * black of the transition. So every helper here puts the actor on the first
 * point at once, waits for `ctx.roomShown()` and only then moves: call it
 * after everything that reads Kit's entry position (`placeWanda`,
 * `entryOf…`), and not after a load (the rooms check that she still stands at
 * the entry).
 *
 * This file imports nothing of the chapters' (`c2.ts`, `c3.ts`, `c4.ts`): they
 * and the rooms import it.
 */
import { engine } from '../engine/Engine';
import type { Actor } from '../engine/Actor';
import type { ScriptContext } from '../engine/ScriptContext';
import type { GameState } from '../engine/GameState';
import type { Facing, Vec2 } from '../engine/types';

const KIT = 'player';
const WANDA = 'wanda';
const OFF = { x: -400, y: 400 };

const hasActor = (id: string): boolean => engine.roomScene.actors.has(id);

// ---- one actor on a way ----------------------------------------------------------------------

/** Kit's (Wanda's) walking pace, px per second, on the ways here. */
const PACE = 210;
const lengthOf = (pts: Vec2[]): number => pts.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);

/**
 * `id` walks along `pts` (straight from point to point, off the walk area
 * too: on stairs), from the first of them, in `ms` in all (by default at
 * walking pace). `fade`: gone at the end, over the last 200 ms; `appear`:
 * there after the first 200 ms.
 */
export async function alongWay(ctx: ScriptContext, id: string, pts: Vec2[], opts: { ms?: number; fade?: boolean; appear?: boolean; facing?: Facing } = {}): Promise<void> {
  const a = ctx.actor(id);
  const total = lengthOf(pts);
  const ms = opts.ms ?? (total / PACE) * 1000;
  ctx.place(id, pts[0].x, pts[0].y);
  if (opts.appear) a.sprite.setAlpha(0);
  await ctx.roomShown();
  if (!a.sprite.active) return;
  await ctx.animate(id, 'walk');
  if (opts.appear) void ctx.tween(a.sprite, { alpha: 1 }, 200);
  const out = opts.fade ? fadeOut(ctx, a, ms) : null;
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]];
    ctx.face(id, opts.facing ?? (Math.abs(q.x - p.x) * 2 >= Math.abs(q.y - p.y) ? (q.x < p.x ? 'left' : 'right') : q.y < p.y ? 'up' : 'down'));
    await ctx.tween(a.sprite, { x: q.x, y: q.y, ease: 'Linear' }, (ms * Math.hypot(q.x - p.x, q.y - p.y)) / total);
    if (!a.sprite.active) return;
  }
  await out;
  await ctx.animate(id, null);
}

/** `id` hops from where it is to `to`, in an arc `high` px high. */
export async function hopTo(ctx: ScriptContext, id: string, to: Vec2, ms: number, high: number, facing?: Facing): Promise<void> {
  const sp = ctx.actor(id).sprite;
  const from = { x: sp.x, y: sp.y };
  if (facing) ctx.face(id, facing);
  const o = { k: 0 };
  const step = () => {
    if (sp.active) sp.setPosition(from.x + (to.x - from.x) * o.k, from.y + (to.y - from.y) * o.k - Math.sin(Math.PI * o.k) * high);
  };
  await ctx.tween(o, { k: 1, onUpdate: step }, ms);
  if (sp.active) ctx.place(id, to.x, to.y, facing);
}

/** `a` goes over the last 200 ms of a way of `ms`. */
async function fadeOut(ctx: ScriptContext, a: Actor, ms: number, over = 200): Promise<void> {
  await ctx.wait(Math.max(0, ms - over));
  if (a.sprite.active) await ctx.tween(a.sprite, { alpha: 0 }, over);
}

/** A ladder: its foot, and as high as one climbs (the head is through the
 *  hatch then). */
export interface Ladder {
  foot: Vec2;
  top: Vec2;
}

/** Up a ladder, from where `id` stands (at its foot): gone only over the
 *  last 250 ms. */
export async function ladderUp(ctx: ScriptContext, id: string, { top }: Ladder, ms = 1600): Promise<void> {
  const a = ctx.actor(id);
  ctx.face(id, 'up');
  await ctx.animate(id, 'walk');
  await Promise.all([ctx.tween(a.sprite, { x: top.x, y: top.y, ease: 'Linear' }, ms), fadeOut(ctx, a, ms, 250)]);
}

/** Down a ladder from `top` to its foot, once the room is on screen (until
 *  then she stands at the top). */
export async function ladderDown(ctx: ScriptContext, id: string, { foot, top }: Ladder, ms = 1600): Promise<void> {
  const a = ctx.actor(id);
  ctx.place(id, top.x, top.y, 'up');
  await ctx.roomShown();
  if (!a.sprite.active) return;
  await ctx.animate(id, 'walk');
  await ctx.tween(a.sprite, { x: foot.x, y: foot.y, ease: 'Linear' }, ms);
  if (a.sprite.active) await ctx.animate(id, null);
}

// -- a hatch in the floor --

/** What is drawn of an actor ends at this y of the room (the near edge of
 *  the hole it stands in). */
const edges = new WeakMap<Actor, number>();

/** Cut `a` off below `edge` for this frame (undefined: whole again). */
function cut(a: Actor, edge: number | undefined): void {
  const sp = a.sprite;
  if (edge === undefined) {
    if (sp.isCropped) sp.setCrop();
    return;
  }
  const h = Math.max(0, Math.min(sp.height, (edge - (sp.y - sp.displayHeight)) / sp.scaleY));
  sp.setCrop(0, 0, sp.width, h);
}

/** Run `move` with `id` cut off below `edge` in every frame. */
async function behindEdge(ctx: ScriptContext, id: string, edge: number, move: () => Promise<void>): Promise<void> {
  const a = ctx.actor(id);
  const { events } = ctx.scene;
  const each = () => a.sprite.active && cut(a, edge);
  edges.set(a, edge);
  each();
  events.on('postupdate', each);
  try {
    await move();
  } finally {
    events.off('postupdate', each);
    edges.delete(a);
  }
}

/** A hatch in the floor: where one stands in it (its middle), where one
 *  steps off it, and its near edge, which hides what has sunk below it. */
export interface FloorHatch {
  middle: Vec2;
  beside: Vec2;
  edge: number;
  /** Which way one faces going down and coming up (default: to us). */
  down?: Facing;
  up?: Facing;
}
/** How deep an actor sinks until nothing of it shows any more. */
const HATCH_DEEP = 145;

/** Down through a hatch: a step to its middle, then down out of sight.
 *  (Hidden at the end: `alpha` 0, for a scene that goes on in this room.) */
export async function hatchDown(ctx: ScriptContext, id: string, h: FloorHatch): Promise<void> {
  const a = ctx.actor(id);
  ctx.face(id, h.middle.x < a.x ? 'left' : 'right');
  await ctx.animate(id, 'walk');
  await ctx.tween(a.sprite, { x: h.middle.x, y: h.middle.y, ease: 'Linear' }, 280);
  ctx.face(id, h.down ?? 'down');
  await behindEdge(ctx, id, h.edge, () => ctx.tween(a.sprite, { y: h.middle.y + HATCH_DEEP, ease: 'Sine.easeIn' }, 850));
  if (!a.sprite.active) return;
  a.sprite.setAlpha(0);
  cut(a, undefined);
  await ctx.animate(id, null);
}

/** Up through a hatch and off beside it. */
export async function hatchUp(ctx: ScriptContext, id: string, h: FloorHatch, facing: Facing = 'right'): Promise<void> {
  const a = ctx.actor(id);
  ctx.place(id, h.middle.x, h.middle.y + HATCH_DEEP, h.up ?? 'down');
  await behindEdge(ctx, id, h.edge, async () => {
    a.sprite.setAlpha(1);
    await ctx.roomShown();
    if (!a.sprite.active) return;
    await ctx.animate(id, 'walk');
    await ctx.tween(a.sprite, { y: h.middle.y, ease: 'Sine.easeOut' }, 850);
  });
  if (!a.sprite.active) return;
  cut(a, undefined);
  ctx.face(id, h.beside.x < h.middle.x ? 'left' : 'right');
  await ctx.tween(a.sprite, { x: h.beside.x, y: h.beside.y, ease: 'Linear' }, 280);
  if (!a.sprite.active) return;
  await ctx.animate(id, null);
  ctx.face(id, facing);
}

// -- doors --

/** In through a door one walks up to: Kit stands on `from` (the doorstep),
 *  and steps in to the entry she was placed at. Not where she no longer
 *  stands at it (a load elsewhere in the room). `appear`: past something in
 *  front of the door, so she only comes into being there. */
export async function stepIn(ctx: ScriptContext, from: Vec2, to: Vec2 & { facing?: Facing }, appear = false): Promise<void> {
  const p = ctx.player;
  if (Math.hypot(p.x - to.x, p.y - to.y) > 4) return;
  await alongWay(ctx, ctx.state.activeChar, [from, to], { ms: 450, appear });
  if (to.facing && p.sprite.active) ctx.face(ctx.state.activeChar, to.facing);
}

/** Into or out of a low gap (under the bed, a mouse hole): `y` px up (< 0) or
 *  down, gone only over the last third. */
export async function crawlOut(ctx: ScriptContext, id: string, y: number, ms = 650): Promise<void> {
  const a = ctx.actor(id);
  await Promise.all([ctx.tween(a.sprite, { y: a.y + y, ease: 'Sine.easeIn' }, ms), fadeOut(ctx, a, ms, ms / 3)]);
}

/** The way back: from `from` to `to`, there after the first third. */
export async function crawlIn(ctx: ScriptContext, id: string, from: Vec2, to: Vec2, facing: Facing, ms = 650): Promise<void> {
  const a = ctx.actor(id);
  ctx.place(id, from.x, from.y, facing);
  a.sprite.setAlpha(0);
  await ctx.roomShown();
  if (!a.sprite.active) return;
  await Promise.all([ctx.tween(a.sprite, { x: to.x, y: to.y, ease: 'Sine.easeOut' }, ms), ctx.tween(a.sprite, { alpha: 1 }, ms / 3)]);
}

// ---- Wanda comes along -------------------------------------------------------------------------

/** Kit is on her way to `room` with Wanda: set by `wandaFollows`, taken by the next `placeWanda`. */
let coming: { state: GameState; room: string } | null = null;

/** How far Wanda is behind Kit on the way in (ms). */
const BEHIND_MS = 450;
/** …and the head start Kit gets when she walks on, the way Wanda goes, too (px). */
const AHEAD = 110;
/** How long she takes to appear, wherever that is. */
const APPEAR_MS = 180;
/** How far from the way out she stays in the old room. */
const SHORT_OF = 50;

/** The way in that is running: Wanda's, in this visit. */
let way: { done: Promise<void>; walking: boolean; to: Vec2 } | null = null;
/** Newer ways replace older ones. */
let wayNo = 0;

/**
 * Kit leaves for `room`, and Wanda goes with her: call it in Kit's exits,
 * past every gate, as her way out begins (`exit`: its first point). Wanda
 * sets off for it too, and in the next room comes in behind Kit
 * (`placeWanda`). Without it — a load, a jump, a switch, a scene that goes on
 * elsewhere — she stands on her spot at once. Nothing happens where she
 * isn't, nor for Peanut and Number Seven.
 */
export function wandaFollows(ctx: ScriptContext, room: string, exit?: Vec2): void {
  coming = null;
  if (ctx.state.activeChar !== KIT || !hasActor(WANDA)) return;
  const w = ctx.actor(WANDA);
  if (w.x < 0 && !way) return;
  coming = { state: ctx.state, room };
  // Still on her own way in: she goes on with it.
  if (!exit || w.x < 0 || (way && !way.walking) || engine.skipping) return;
  const view = ctx.scene.cameras.main.worldView;
  // Far off in a wide room: from just outside the picture.
  const x = Math.min(view.right + 40, Math.max(view.x - 40, w.x));
  const d = Math.hypot(exit.x - x, exit.y - w.y);
  if (d <= SHORT_OF + 10) return;
  wayNo++;
  if (x !== w.x) ctx.place(WANDA, x, w.y);
  void ctx.walkTo(WANDA, exit.x + ((x - exit.x) * SHORT_OF) / d, exit.y + ((w.y - exit.y) * SHORT_OF) / d);
}

/** Whether Wanda comes in behind Kit now (`placeWanda` asks once per entry). */
export function takeFollow(ctx: ScriptContext): boolean {
  const c = coming;
  coming = null;
  wayNo++;
  way = null;
  return !!c && c.state === ctx.state && c.room === ctx.state.currentRoom && !engine.skipping && ctx.state.activeChar === KIT && hasActor(KIT);
}

/** Wanda is on her spot: over at once unless she is still coming in. Before
 *  anything that reads or moves her in an arrival (her own lines wait by
 *  themselves: `Actor.entrance`). */
export function wandaSettled(): Promise<void> {
  return way?.done ?? Promise.resolve();
}

/** Where Wanda is on her way in to, while she is: a click on her goes there. */
export const wandaComesTo = (): Vec2 | null => way?.to ?? null;

/**
 * Wanda comes in behind Kit and goes to `spot`: out of the picture until Kit
 * is `BEHIND_MS` ahead, then along Kit's way (down the ladder, the stairs),
 * and from where the floor begins to her spot. Where Kit just stands inside
 * the door, she appears a step behind her. Not awaited: Kit has the control
 * meanwhile (`wandaSettled` waits). A scene that places or walks her itself
 * takes over; Esc puts her on her spot.
 */
export function wandaComesIn(ctx: ScriptContext, spot: Vec2, facing: () => Facing): void {
  const mine = { done: Promise.resolve(), walking: false, to: spot };
  way = mine;
  const w = ctx.actor(WANDA);
  mine.done = comeIn(ctx, spot, facing, mine).finally(() => {
    if (way === mine) way = null;
    if (w.entrance === mine.done) w.entrance = null;
  });
  w.entrance = mine.done;
}

interface Step {
  t: number;
  x: number;
  y: number;
  alpha: number;
  facing: Facing;
  edge: number | undefined;
}

async function comeIn(ctx: ScriptContext, spot: Vec2, facing: () => Facing, me: { walking: boolean }): Promise<void> {
  const no = ++wayNo;
  const rs = engine.roomScene;
  const w = ctx.actor(WANDA);
  const k = ctx.actor(KIT);
  ctx.place(WANDA, OFF.x, OFF.y);
  let last: Vec2 = { ...OFF };
  let skipped = false;
  const alive = () => no === wayNo && w.sprite.active && k.sprite.active;
  const moved = () => Math.hypot(w.x - last.x, w.y - last.y) > 0.5;
  const put = (x: number, y: number) => {
    w.setPosition(x, y);
    last = { x, y };
  };
  const whole = () => {
    w.setOverride(null);
    cut(w, undefined);
  };
  const land = () => {
    whole();
    w.sprite.setAlpha(1);
    w.stop();
    put(spot.x, spot.y);
    w.setFacing(facing());
  };
  const onSkip = () => {
    skipped = true;
    if (alive() && !(moved() && !w.walking)) land();
  };
  // She appears over APPEAR_MS, on the way or on the floor.
  let shownFor = -1;
  let along = 1; // (Kit's own alpha there, where she came out of nothing)
  const appear = (_t: number, delta: number) => {
    if (!w.sprite.active) return void rs.events.off('postupdate', appear);
    if (shownFor < 0) return;
    shownFor += delta;
    if (!skipped) w.sprite.setAlpha(Math.min(along, shownFor / APPEAR_MS));
    if (skipped || shownFor >= APPEAR_MS) rs.events.off('postupdate', appear);
  };
  engine.events.on('skipCutscene', onSkip);
  rs.events.on('postupdate', appear);
  try {
    await ctx.roomShown();
    if (!alive() || skipped) return;
    const how = await new Promise<'floor' | 'over'>((resolve) => {
      const steps: Step[] = [];
      let t = 0;
      const end = (r: 'floor' | 'over') => {
        rs.events.off('postupdate', each);
        resolve(r);
      };
      const each = (_t: number, delta: number) => {
        if (!alive() || skipped) return end('over');
        // A scene has her now.
        if (moved() || w.walking) {
          whole();
          w.sprite.setAlpha(1);
          return end('over');
        }
        t += delta;
        steps.push({ t, x: k.x, y: k.y, alpha: k.sprite.alpha, facing: k.facing, edge: edges.get(k) });
        if (steps[0].t > t - BEHIND_MS) return;
        while (steps.length > 1 && steps[1].t <= t - BEHIND_MS) steps.shift();
        const s = steps[0];
        if (shownFor < 0) {
          shownFor = 0;
          w.sprite.setAlpha(0);
          if (steps.every((q) => Math.hypot(q.x - s.x, q.y - s.y) < 3) && Math.hypot(k.x - s.x, k.y - s.y) < 3) {
            // Kit just stands there: a step behind her, on the side away from the spot.
            put(s.x + (spot.x < s.x ? 36 : -36), s.y - 4);
            return end('floor');
          }
          w.setOverride('walk');
        }
        put(s.x, s.y);
        w.setFacing(s.facing);
        cut(w, s.edge);
        along = s.alpha;
        if (shownFor >= APPEAR_MS) w.sprite.setAlpha(along);
        if (s.edge === undefined && along > 0.99 && rs.walkArea.contains({ x: s.x, y: s.y })) {
          whole();
          end('floor');
        }
      };
      rs.events.on('postupdate', each);
    });
    if (how === 'over' || !alive() || skipped) return;
    // Kit walks on ahead, the same way: she is the slower one, so Wanda lets
    // her go first (else she catches up and walks on her feet).
    const ahead = () => {
      const [dx, dy] = [k.x - w.x, k.y - w.y];
      return k.walking && Math.hypot(dx, dy) < AHEAD && dx * (spot.x - w.x) + dy * (spot.y - w.y) > 0;
    };
    while (ahead()) {
      await new Promise<void>((resolve) => rs.events.once('postupdate', () => resolve()));
      if (!alive() || skipped || w.walking || moved()) return;
    }
    me.walking = true;
    while (alive() && !skipped) {
      const r = await w.walkTo(spot, rs.walkArea);
      if (!alive() || skipped) return;
      if (r !== 'cancelled') {
        if (Math.hypot(w.x - spot.x, w.y - spot.y) < 6) put(spot.x, spot.y);
        w.setFacing(facing());
        return;
      }
      // Stopped: by a click on her (she walks on), or by a scene that has
      // placed her or walks her itself (it has her now).
      const at = { x: w.x, y: w.y };
      await Promise.resolve();
      if (w.walking) return;
      await new Promise<void>((resolve) => rs.events.once('postupdate', () => resolve()));
      if (!alive() || w.walking || Math.hypot(w.x - at.x, w.y - at.y) > 0.5) return;
    }
  } finally {
    engine.events.off('skipCutscene', onSkip);
    if (shownFor < 0) rs.events.off('postupdate', appear);
  }
}
