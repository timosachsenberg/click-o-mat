import { engine } from '../engine/Engine';
import type { GameState } from '../engine/GameState';
import type { ScriptContext } from '../engine/ScriptContext';
import type { AmbientDef, AssetManifest, Facing, HotspotDef, ItemDef, RoomActorPlacement, Script, ScriptOrLine, Vec2, VerbId } from '../engine/types';
import { C5_ICONS } from './art/c5icons';
import { DAD_C5_CAST } from './art/cast/dad';
import { GRANDPA_CAST } from './art/cast/grandpa';
import { GUARD_CAST } from './art/cast/guard';
import { KIT_C5_CAST } from './art/cast/kit';
import { SEVEN_CAST } from './art/cast/mouse';
import { PEANUT_C5_CAST, PEANUT_SCARF_CAST } from './art/cast/peanut';
import { TWIGG_C5_CAST } from './art/cast/twigg';
import { bodyName } from './actors';
import { dropTurn, giveTurn, turnOpen, turnTaken, withC2Actors, withC2Casts } from './c2';
import { charRoom, checkAnimal, hasActor, holds, idle, idleNudge, memberHere, moveMate, poseIf, resetIdle, say4, voiceAt } from './c4';
import { t } from './lang';
import { takeFollow, wandaComesIn, wandaFollows } from './moves';
import { type Body, PAIRS, type SwapPair, mindOf, swapped } from './swap';

export { C5_ICONS, PAIRS, mindOf, swapped };
export type { Body, SwapPair };

/**
 * Chapter 5, "A Very Mixed-Up Goodbye" (chapter5-spec.md): what its rooms
 * share. Like `c2.ts` to `c4.ts` it never imports a room.
 *
 * BODY AND MIND (§1.1). An actor id always means the body; `mindOf(state, id)`
 * says who is in it. No room reads `c5Swap` itself: ask `mindOf`, or
 * `swapped(state)` for the pair. Name, badge and idle pose follow by
 * themselves (getters in `actors.ts`, after `ctx.repaint()`).
 *
 * HOW A ROOM USES IT
 *
 * 1. The room's getters, behind `c5(engine.state)` (chapters 1–4 keep theirs):
 *
 *      assets:   withC5Casts(OWN_ASSETS, 'square')
 *      actors:   withC5Actors(OWN_ACTORS)
 *      hotspots: spots5(), with  const spots5 = lazy5(() =>
 *                  c5Hotspots({ old: HOTSPOTS, hide: ['lamp'], own: MINE, table: C5_TABLE }));
 *      ambients: [...C5_AMBIENTS, ...MINE]
 *      music:    c5Music(engine.state, 'square')
 *      onEnter:  dropTurn(); if (c5(ctx.state)) return c5Enter(ctx, 'square');
 *      onExit:   if (c5(ctx.state)) return c5Exit(ctx, 'square');
 *
 * 2. The table says what each hotspot answers, by mind and body:
 *
 *      const C5_TABLE: C5Table = {
 *        flower5: {
 *          player: { lookat: t('…', '…'), onItem: { use: { duster: tickle } } },
 *          'peanut@twigg': { use: skipAndSplash },
 *        },
 *        '*': { player: { lookat: t('…', '…') } },     // the room's fallbacks
 *      };
 *
 *    The key is `mind@body`, or just the body while its own mind is in it.
 *    Without a row the active one's own default answers (`c5Default`): never a
 *    line or a script of an older chapter.
 *
 * 3. The scenes go into `c5Hooks`, at import time:
 *
 *      c5Hooks.enter.square = async (ctx, via) => …   // arrival, placements
 *      c5Hooks.sneeze.square = async (ctx) => …       // the flower's ACHOO, no lines
 *      c5Hooks.tickle.square = async (ctx, pair) => … // instead of a plain `swap`
 *      c5Hooks.turns.c5In = async (ctx) => …          // the rest after a turn
 *
 *    A scene ends with `giveTurn(ctx, 'c5In')` (c2.ts); `C5_AMBIENTS` starts
 *    the rest from `c5Hooks.turns` once the player has had the turn, and
 *    `c5Enter` gives the turn again after a load (`C5_TURNS`). Don't poll
 *    `turnTaken` for these keys yourself.
 *
 * 4. In a scene: set the story flag first, then `c5Party(ctx)` where §1.4
 *    changes the party (it derives members, their items and rooms from the
 *    flags), then stage. `swap(ctx, pair)` changes the pair's minds and back,
 *    with the walk to the flower. Lines: `say5(ctx, body, line)` (Kit, the
 *    bodies, Wanda, everybody with an actor), `voiceAt` for a bodiless voice.
 *    A member who is not active moves through `move5`. Another room for the
 *    party: `c5Go`. Whoever has to play next: `takeOver`.
 *
 * `c2.ts` imports `c5GoalLines` from here and this file imports `c2.ts` and
 * `c4.ts`: use their exports inside function bodies only.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (s: GameState, k: string): boolean => !!s.getFlag(k);
/** Off-screen (chapter 2's `AWAY`; a copy, for the top level). */
const AWAY: Vec2 = P(-300, 430);

export const KIT = 'player';
export const PEANUT = 'peanut';
export const TWIGG = 'twigg';
export const DAD = 'dad';
export const SEVEN = 'numberseven';
const BODIES: Body[] = [KIT, PEANUT, TWIGG, DAD, SEVEN];
const isBody = (id: string): id is Body => (BODIES as string[]).includes(id);

/** Chapter 5 has started. */
export const c5 = (s: GameState | null | undefined): boolean => !!s && on(s, 'c5Started');

/** `mind@body` of a body now (`peanut@twigg`), or just the body with its own mind in it: the key of every table. */
export type WhoKey = Body | `${Body}@${Body}` | '*';
export function whoKey(s: GameState, id: string): WhoKey {
  const mind = mindOf(s, id);
  return (mind === id ? id : `${mind}@${id}`) as WhoKey;
}

/** An actor of this room stands in the picture's world (not at `AWAY`). */
const placed = (ctx: ScriptContext, id: string): boolean => hasActor(ctx, id) && ctx.actor(id).x > -100;

// ---- hooks the rooms fill -----------------------------------------------------------------

export interface C5Hooks {
  /** The room's own part of `c5Enter`, last: `via` is what the exit gave
   *  `c5Go` (null after a load, a switch or a developer jump: stage nothing). */
  enter: Partial<Record<string, (ctx: ScriptContext, via: string | null) => Promise<void> | void>>;
  exit: Partial<Record<string, (ctx: ScriptContext) => Promise<void> | void>>;
  /** The room's flower sneezes (a-a-a… ACHOO, gold dust): the picture only. */
  sneeze: Partial<Record<string, (ctx: ScriptContext) => Promise<void>>>;
  /** The duster on the room's awake flower, instead of a plain `swap` (it
   *  calls `swap` itself): the lines before and after, the story beats. */
  tickle: Partial<Record<string, (ctx: ScriptContext, pair: SwapPair) => Promise<void>>>;
  /** The rest after the player's turn, by turn key (`C5_TURNS`). */
  turns: Partial<Record<string, (ctx: ScriptContext) => Promise<void>>>;
  /** A1, the kitchen: after the cards of `startChapter5`. */
  opening?: (ctx: ScriptContext) => Promise<void>;
}
export const c5Hooks: C5Hooks = { enter: {}, exit: {}, sneeze: {}, tickle: {}, turns: {} };

// ---- casts, actors, spots -----------------------------------------------------------------

/** Mrs Twigg's set for the chapter: without her pointer (it lies in the classroom, then Kit has it). */
const TWIGG5 = TWIGG_C5_CAST.filter((a) => a.key === 'twigg-bare');

/** Room-only cast lists. A set that is already loaded only gets the poses it lacks. */
const C5_CAST: Record<string, NonNullable<AssetManifest['svgActors']>> = {
  kitchen: [...TWIGG5, ...PEANUT_C5_CAST, ...GRANDPA_CAST],
  classroom: [...TWIGG5, ...PEANUT_C5_CAST],
  square: [...TWIGG5, ...PEANUT_C5_CAST, ...GUARD_CAST],
  clockroom: [...TWIGG5, ...PEANUT_C5_CAST, ...KIT_C5_CAST, ...DAD_C5_CAST, ...SEVEN_CAST],
  canal: [...TWIGG5, ...PEANUT_C5_CAST, ...PEANUT_SCARF_CAST, ...KIT_C5_CAST, ...GRANDPA_CAST, ...DAD_C5_CAST],
  bedroom: [],
};

/** A chapter-5 room's assets: its own, Wanda's sets and the chapter's cast in `room` (whose version of a set wins). */
export function withC5Casts(assets: AssetManifest = {}, room: string): AssetManifest {
  const base = withC2Casts(assets);
  const cast = C5_CAST[room] ?? [];
  return { ...base, svgActors: [...(base.svgActors ?? []).filter((a) => !cast.some((c) => c.key === a.key)), ...cast] };
}

/** Everybody a chapter-5 scene may need, besides chapter 2's shared list. */
const C5_ACTORS = [PEANUT, TWIGG, DAD, SEVEN, 'grandma', 'grandpa', 'micevoice', 'everybody', 'classvoice', 'cuckoo', 'statue', 'bellowsvoice', 'pigeonvoice', 'mama'];

/** A chapter-5 room's actors: its own at their spots, everybody else at `AWAY` until placed. */
export function withC5Actors(own: RoomActorPlacement[]): RoomActorPlacement[] {
  const list = withC2Actors(own);
  for (const id of C5_ACTORS) if (!list.some((a) => a.id === id)) list.push({ id, x: AWAY.x, y: AWAY.y });
  return list;
}

/** Where each body stands when nothing else says so (feet): members who come
 *  along (`c5Go`), who join (`c5Party`), and `c5Enter`'s extras. A room may
 *  change its own row; `AT5` in dev.ts copies it. */
export const C5_PARK: Record<string, Partial<Record<Body, Vec2>>> = {
  kitchen: { player: P(525, 425), peanut: P(440, 436), twigg: P(838, 425) },
  classroom: { player: P(430, 434), peanut: P(236, 434), twigg: P(748, 396) },
  square: { player: P(344, 424), peanut: P(280, 436), twigg: P(466, 414) },
  clockroom: { player: P(460, 420), peanut: P(560, 432), twigg: P(217, 356), dad: P(850, 404), numberseven: P(380, 434) }, // (she sits on the stairs)
  canal: { player: P(700, 415), peanut: P(780, 425), twigg: P(480, 400), dad: P(400, 415) },
  bedroom: { player: P(600, 440) },
};

/** Wanda's spot by room (she is where Kit is). */
export const C5_WANDA: Record<string, Vec2> = {
  kitchen: P(306, 416), // (clear of Kit at the duster)
  classroom: P(600, 430),
  square: P(806, 438),
  clockroom: P(614, 430), // (her line in E1 ends short of Dad's face)
  canal: P(620, 405),
};

/** Where the pair of a flower stands for a sneeze: `[first, second]` of `PAIRS`. */
export const C5_FLOWER_SPOTS: Record<string, readonly [Vec2, Vec2]> = {
  kitchen: [P(838, 425), P(778, 436)],
  classroom: [P(440, 428), P(392, 438)],
  square: [P(590, 404), P(430, 428)],
  clockroom: [P(78, 424), P(170, 437)],
  canal: [P(860, 410), P(930, 425)],
};

/**
 * Everybody who is in `room` without being a member, by the state (`c5Enter`
 * places them; a member keeps its own spot). A room may replace its row.
 */
export const C5_EXTRAS: Record<string, (s: GameState) => RoomActorPlacement[]> = {
  kitchen: () => [
    { id: 'grandpa', x: 965, y: 370, facing: 'left' },
    { id: 'grandma', x: 1106, y: 432, facing: 'left' },
    { id: PEANUT, ...C5_PARK.kitchen.peanut!, facing: 'right' },
    { id: TWIGG, x: C5_PARK.kitchen.twigg!.x + 60, y: C5_PARK.kitchen.twigg!.y, facing: 'left' }, // where A1 leaves her (`startChapter5` keeps her outside until the knock)
  ],
  classroom: (s) => (on(s, 'c5Goodbye') ? [{ id: TWIGG, x: 448, y: 430, facing: 'left' as Facing }] : []),
  square: (s) => [
    { id: 'bellows', x: 88, y: 347, facing: 'down' as Facing },
    // Down from the tower for the last sneeze (E4).
    ...(on(s, 'c5CapsuleOut')
      ? [
          { id: TWIGG, ...C5_PARK.square.twigg!, facing: 'up' as Facing },
          { id: DAD, x: 590, y: 416, facing: 'up' as Facing },
        ]
      : []),
  ],
  clockroom: (s) =>
    on(s, 'c5In')
      ? [
          { id: TWIGG, ...C5_PARK.clockroom.twigg!, facing: 'down' as Facing },
          { id: DAD, ...C5_PARK.clockroom.dad!, facing: 'left' as Facing },
        ]
      : [],
  canal: (s) =>
    on(s, 'c5Goodbye')
      ? []
      : [
          { id: TWIGG, ...C5_PARK.canal.twigg!, facing: 'right' as Facing },
          { id: DAD, ...C5_PARK.canal.dad!, facing: 'right' as Facing },
          { id: 'grandma', x: 540, y: 425, facing: 'right' as Facing },
          { id: 'grandpa', x: 1010, y: 400, facing: 'left' as Facing },
          ...(on(s, 'c5Back') ? [{ id: PEANUT, ...C5_PARK.canal.peanut!, facing: 'left' as Facing }] : []),
        ],
};

const parkOf = (room: string, id: string): Vec2 => C5_PARK[room]?.[id as Body] ?? C5_PARK[room]?.player ?? P(480, 420);

// ---- speakers -----------------------------------------------------------------------------

/**
 * `who` (an actor id: a body, Wanda, Grandpa, …) says `line`, on screen, with
 * `pose` if the set has it. Dev builds hold the rule of §1.1: an animal's body
 * says "Toot! (…)" or "Squeak! (…)", whoever is in it, except among its own
 * kind (`free`: Kit with Peanut's mum, Dad with the mice); an animal's mind in
 * a human's body has no thoughts in brackets.
 */
export async function say5(ctx: ScriptContext, who: string, line: string, opts: { pose?: string; free?: boolean } = {}): Promise<void> {
  if ((who === PEANUT || who === SEVEN) && !opts.free) checkAnimal('say5', line);
  if (import.meta.env.DEV && isBody(who) && who !== PEANUT && who !== SEVEN) {
    const mind = mindOf(ctx.state, who);
    if ((mind === PEANUT || mind === SEVEN) && line.includes('(')) throw new Error(`say5: ${mind} in ${who} has no thoughts in brackets: ${line}`);
  }
  const posed = await poseIf(ctx, who, opts.pose);
  try {
    await say4(ctx, who, line);
  } finally {
    if (posed && hasActor(ctx, who)) await ctx.animate(who, null);
  }
}

/** The active one says `line` in its own voice (a table's string). */
export const activeSays5 = (ctx: ScriptContext, line: string): Promise<void> => say5(ctx, ctx.state.activeChar, line);

export { voiceAt };

/** Walk anybody of this room to `to`: a member keeps the new spot in a save
 *  (`moveMate`), an extra just walks; one who is at `AWAY` is put there. */
export async function move5(ctx: ScriptContext, id: string, to: Vec2, facing?: Facing, opts: { ms?: number; pose?: string } = {}): Promise<void> {
  if (!hasActor(ctx, id)) return;
  if (!placed(ctx, id)) return ctx.place(id, to.x, to.y, facing);
  if (memberHere(ctx.state, id)) return moveMate(ctx, id, to, facing, opts);
  const posed = await poseIf(ctx, id, opts.pose);
  if (opts.ms) await ctx.tween(ctx.actor(id).sprite, { x: to.x, y: to.y }, opts.ms);
  else await ctx.walkTo(id, to.x, to.y);
  if (!hasActor(ctx, id)) return;
  if (posed) await ctx.animate(id, null);
  if (facing) ctx.face(id, facing);
}

// ---- the swap (§1.3) ----------------------------------------------------------------------

/** The pair that the flower of this room changes now, or null (asleep, or not its time). */
export function flowerPair(s: GameState): SwapPair | null {
  switch (s.currentRoom) {
    case 'kitchen':
      return on(s, 'c5Swapped') && !on(s, 'c5KitchenAsleep') ? 'twigg' : null;
    case 'square':
      return on(s, 'c5Refused') && !on(s, 'c5In') ? 'twigg' : null;
    case 'clockroom':
      return on(s, 'c5DadSwap') && !on(s, 'c5LeverDone') ? 'dad' : null;
    case 'canal':
      return on(s, 'c5Mum') && !on(s, 'c5Friend') ? 'kit' : null;
    default:
      return null;
  }
}

/** ACHOO without a room's own picture: a golden flash. */
async function plainSneeze(ctx: ScriptContext): Promise<void> {
  ctx.sfx('toot');
  if (!engine.skipping) ctx.scene.cameras.main.flash(500, 255, 217, 74);
  await ctx.wait(500);
}

/**
 * The flower sneezes and `pair` changes minds — or changes back: the two walk
 * to the flower (`C5_FLOWER_SPOTS`; `walk: false` leaves them where they
 * stand), the room's `c5Hooks.sneeze` plays, then flag, names, badges, poses
 * and portraits change together. With Kit in the pair the player stays with
 * Kit's MIND: Peanut's body is the active one while they are swapped. Only
 * the two who are in this room walk; no line is said.
 */
export async function swap(ctx: ScriptContext, pair: SwapPair, opts: { walk?: boolean } = {}): Promise<void> {
  const s = ctx.state;
  const [a, b] = PAIRS[pair];
  const spots = C5_FLOWER_SPOTS[s.currentRoom];
  if (opts.walk !== false && spots) {
    const x = (spots[0].x + spots[1].x) / 2;
    await Promise.all([a, b].map((id, i) => (placed(ctx, id) ? move5(ctx, id, spots[i], spots[i].x < x ? 'right' : 'left') : undefined)));
  }
  await (c5Hooks.sneeze[s.currentRoom] ?? plainSneeze)(ctx);
  await setSwap(ctx, swapped(s) === pair ? null : pair);
}

/** Put the minds in place without a sneeze (null: everybody at home) and show it. */
export async function setSwap(ctx: ScriptContext, pair: SwapPair | null): Promise<void> {
  const before = swapped(ctx.state);
  ctx.setFlag('c5Swap', pair ?? false);
  if (pair === 'kit') takeOver(ctx, PEANUT);
  else if (before === 'kit') takeOver(ctx, KIT);
  engine.events.emit('party');
  await ctx.repaint();
}

/** The `duster` on a flower, for the rooms' tables (`onItem.use.duster`). */
export const tickle: Script = async (ctx) => {
  const pair = flowerPair(ctx.state);
  if (!pair) return say5(ctx, ctx.state.activeChar, L.ASLEEP);
  await ctx.cutscene(() => (c5Hooks.tickle[ctx.state.currentRoom] ?? swap)(ctx, pair));
};

/**
 * The player plays `id` from here on (a member in this room), also in the
 * middle of a scene, where `ctx.switchTo` does nothing.
 */
export function takeOver(ctx: ScriptContext, id: string): void {
  const s = ctx.state;
  if (s.activeChar === id || !memberHere(s, id) || !hasActor(ctx, id)) return;
  const me = ctx.player;
  Object.assign(s.chars[s.activeChar], { pos: P(me.x, me.y), facing: me.facing });
  s.activeChar = id;
  engine.clearSelection();
  engine.roomScene.retargetPlayer();
  engine.events.emit('party');
  engine.events.emit('ui');
}

// ---- the party (§1.4) ---------------------------------------------------------------------

/** Who the party is, by the state (the order of the portraits). */
export function partyOf(s: GameState): Body[] {
  if (on(s, 'c5Back')) return [KIT];
  if (on(s, 'c5LeverDone')) return [KIT, PEANUT];
  if (on(s, 'c5DadSwap')) return [KIT, DAD, SEVEN];
  if (on(s, 'c5In') && charRoom(s, KIT) !== 'square') return [KIT];
  return on(s, 'c5Swapped') ? [KIT, PEANUT, TWIGG] : [KIT];
}

/**
 * Make the party what the flags say (`partyOf`): a member who leaves gives
 * its things to Kit and stays in the picture; one who joins starts where its
 * actor stands, else at its parking spot. Then the items (`c5Items`). Call it
 * after the flag that changes the party; `c5Enter` calls it too.
 */
export function c5Party(ctx: ScriptContext): void {
  const s = ctx.state;
  const want = partyOf(s);
  if (!want.includes(s.activeChar as Body)) takeOver(ctx, KIT);
  for (const id of s.party.filter((m) => !want.includes(m as Body))) {
    for (const item of [...(s.chars[id]?.inventory ?? [])]) ctx.giveTo(KIT, item, id);
    ctx.removeFromParty(id);
  }
  const kitRoom = charRoom(s, KIT) ?? s.currentRoom;
  for (const id of want.filter((m) => !s.party.includes(m))) {
    // Peanut waits in the square until the vine's nose takes him up (E2).
    const room = id === PEANUT && on(s, 'c5LeverDone') && !on(s, 'c5Sniffed') ? 'square' : kitRoom;
    const here = room === s.currentRoom;
    if (here && placed(ctx, id)) ctx.addToParty(id);
    else {
      const pos = parkOf(room, id);
      ctx.addToParty(id, { room, pos, facing: 'down' });
      if (hasActor(ctx, id)) ctx.place(id, here ? pos.x : AWAY.x, here ? pos.y : AWAY.y, 'down');
    }
  }
  if (want.every((id) => s.party.includes(id))) s.party = [...want, ...s.party.filter((id) => !want.includes(id as Body))];
  engine.events.emit('party');
  c5Items(ctx);
}

/** The minds as the state must have them (a save or a jump between scenes): where a pair may be swapped at all, as it is. */
function swapDue(s: GameState): SwapPair | null {
  const now = swapped(s);
  if (on(s, 'c5Back')) return null;
  if (on(s, 'c5KitSwap')) return 'kit';
  if (on(s, 'c5LeverDone')) return null;
  if (on(s, 'c5DadSwap')) return now === 'dad' ? now : null;
  if (on(s, 'c5In') && charRoom(s, KIT) !== 'square') return null;
  if (on(s, 'c5Refused')) return now === 'twigg' ? now : null;
  if (on(s, 'c5Signed')) return null;
  return on(s, 'c5Swapped') ? 'twigg' : null;
}

// ---- items (§3) ---------------------------------------------------------------------------

/** The items of chapter 5. */
export const C5_ITEMS: Record<string, ItemDef> = {
  duster: {
    id: 'duster',
    name: t('duster', 'Staubwedel'),
    icon: 'icon-duster',
    lookAt: t("Grandma's feather duster. It tickles!", 'Omas Staubwedel. Er kitzelt!'),
    use: t('Hee hee! It tickles!', 'Hihi! Das kitzelt!'),
  },
  ticket: {
    id: 'ticket',
    name: t('ticket', 'Eintrittskarte'),
    icon: 'icon-ticket',
    get lookAt() {
      return engine.state && on(engine.state, 'c5Signed') ? t('The ticket. With a name and one toe.', 'Die Eintrittskarte. Mit einem Namen und einem Zeh.') : t('The ticket. The teacher signs it.', 'Die Eintrittskarte. Die Lehrerin unterschreibt sie.');
    },
  },
  pointer5: {
    id: 'pointer5',
    name: t('pointer', 'Zeigestock'),
    icon: 'icon-pointer5',
    lookAt: t("Mrs Twigg's pointer. It's long!", 'Frau Twiggs Zeigestock. Er ist lang!'),
    combine: { cheese5: (ctx) => cheeseOnPointer(ctx) },
  },
  cheese5: {
    id: 'cheese5',
    name: t('mouse cheese', 'Mäusekäse'),
    icon: 'icon-cheese5',
    lookAt: async (ctx) => say5(ctx, ctx.state.activeChar, CHEESE_LOOK[whoKey(ctx.state, ctx.state.activeChar)] ?? CHEESE_LOOK.player!),
  },
  cheesepointer: {
    id: 'cheesepointer',
    name: t('cheese on the pointer', 'Käse am Zeigestock'),
    icon: 'icon-cheesepointer',
    lookAt: t('Cheese on a stick. Who loves cheese?', 'Käse am Stock. Wer liebt Käse?'),
  },
  capsule5: {
    id: 'capsule5',
    name: t('capsule without a name', 'Kapsel ohne Namen'),
    icon: 'icon-capsule5',
    lookAt: t("A capsule. It hasn't got a name.", 'Eine Kapsel. Sie hat keinen Namen.'),
    combine: { can5: wrong5(t('Not in my hand! It needs a lot of room. First the towpath!', 'Nicht in meiner Hand! Sie braucht viel Platz. Erst der Treidelpfad!'), 10) },
  },
  can5: {
    id: 'can5',
    name: t('empty watering can', 'leere Gießkanne'),
    icon: 'icon-can5',
    lookAt: t("Grandma's watering can. There's ONE drop in it.", 'Omas Gießkanne. Da ist EIN Tropfen drin.'),
  },
  scarf5: {
    id: 'scarf5',
    name: t('my scarf', 'mein Schal'),
    icon: 'icon-scarf5',
    lookAt: t('My school scarf. It smells like me.', 'Mein Schulschal. Er riecht nach mir.'),
  },
};

const CHEESE_LOOK: Partial<Record<WhoKey, string>> = {
  player: t('Very small cheese. From very small mice.', 'Sehr kleiner Käse. Von sehr kleinen Mäusen.'),
  dad: t('A present from my fans!', 'Ein Geschenk von meinen Fans!'),
  numberseven: t('Squeak! (Cheese! For ME!)', 'Piep! (Käse! Für MICH!)'),
  'dad@numberseven': t('Squeak! (A present from my fans!)', 'Piep! (Ein Geschenk von meinen Fans!)'),
  'numberseven@dad': t('CHEESE!', 'KÄSE!'),
};

/** The mouse cheese goes onto the pointer (inventory on inventory). */
async function cheeseOnPointer(ctx: ScriptContext): Promise<void> {
  for (const item of ['cheese5', 'pointer5']) ctx.removeItem(item, KIT);
  ctx.addItem('cheesepointer', { silent: true, char: KIT });
  ctx.sfx('pickup');
  await say5(ctx, KIT, t('Cheese on a stick! Now I can hold it UP.', 'Käse am Stock! Jetzt kann ich ihn HOCH halten.'));
}

/**
 * Mend the inventories from the flags (§3), like `c4Items`: whatever chapter
 * 5 doesn't know goes (the start: Kit's phone and peanuts stay at home), what
 * the state needs is there, what is used up is gone. In `c5Enter` and after
 * every change of the party. The scarf is worn until Peanut has it.
 */
export function c5Items(ctx: ScriptContext): void {
  const s = ctx.state;
  if (!c5(s)) return;
  const all = [...s.party];
  const take = (item: string, id: string) => {
    if (holds(s, item, id)) ctx.removeItem(item, id);
  };
  /** Kit has `item` exactly while `due`; `keep`: she may have it, but needn't. */
  const kits = (item: string, due: boolean, keep = false) => {
    const had = all.some((id) => holds(s, item, id));
    for (const id of all) if (id !== KIT || !(due || keep)) take(item, id);
    if ((due || (keep && had)) && !holds(s, item, KIT)) ctx.addItem(item, { silent: true, char: KIT });
  };
  for (const id of all) for (const item of [...(s.chars[id]?.inventory ?? [])]) if (!(item in C5_ITEMS)) take(item, id);
  kits('duster', on(s, 'c5Rule') && !on(s, 'c5Goodbye'), !on(s, 'c5Goodbye'));
  kits('ticket', on(s, 'c5Drawer') && !on(s, 'c5DadSwap') && !(on(s, 'c5In') && charRoom(s, KIT) !== 'square'));
  // The cheese comes to Number Seven; Kit puts it on the pointer.
  const lever = !on(s, 'c5LeverDone');
  kits('cheesepointer', false, lever && on(s, 'c5MiceTold'));
  const onPointer = holds(s, 'cheesepointer', KIT);
  kits('pointer5', lever && !onPointer && on(s, 'c5Refused'), lever && !onPointer && on(s, 'c5Signed'));
  if (!lever || onPointer || !on(s, 'c5MiceTold')) all.forEach((id) => take('cheese5', id));
  else {
    for (const id of all) if (id !== KIT && id !== SEVEN) take('cheese5', id);
    if (holds(s, 'cheese5', KIT)) take('cheese5', SEVEN);
    else if (!holds(s, 'cheese5', SEVEN)) ctx.addItem('cheese5', { silent: true, char: all.includes(SEVEN) ? SEVEN : KIT });
  }
  kits('capsule5', on(s, 'c5CapsuleOut') && !on(s, 'c5CapsuleDown'));
  kits('can5', false, on(s, 'c5Sneezed') && !on(s, 'c5Mum'));
  kits('scarf5', on(s, 'c5Back') && !on(s, 'c5Scarf'));
  if (on(s, 'scarfOn') === on(s, 'c5Scarf')) ctx.setFlag('scarfOn', !on(s, 'c5Scarf'));
}

// ---- the hint rows (§4) -------------------------------------------------------------------

type RowText = string | ((s: GameState) => string);
const textOf = (s: GameState, l: RowText): string => (typeof l === 'function' ? l(s) : l);

/** One step of the puzzle chain in one swap state. */
export interface C5Row {
  id: string;
  /** The step of §4's table (0: just the way there). */
  step: number;
  open: (s: GameState) => boolean;
  /** The body that acts. */
  who: Body;
  /** Said by a person: Wanda, from F1 on Grandpa, or Kit to herself. */
  helper: RowText;
  /** In the acting body's own voice, by `mind@body` (Kit's is the helper line,
   *  unless that one speaks TO her: then her own words stand here). */
  thought?: Partial<Record<WhoKey, RowText>>;
  /** Easy mode: exactly what to click. */
  easy: RowText;
}

const kitIn = (s: GameState, room: string): boolean => charRoom(s, KIT) === room;
const kitHas = (s: GameState, item: string): boolean => holds(s, item, KIT);
const lessons = (s: GameState): number => ['c5Lesson1', 'c5Lesson2', 'c5Lesson3'].filter((k) => on(s, k)).length;
/** What to ask for next in the square (`bench`: the second one, in the speaker's words). */
const nextLesson = (s: GameState, bench: string): string =>
  !on(s, 'c5Lesson1')
    ? t('What does Mrs Twigg say when we RUN?', 'Was sagt Frau Twigg, wenn wir RENNEN?')
    : !on(s, 'c5Lesson2')
      ? bench
      : t('What does Mrs Twigg say about our books?', 'Was sagt Frau Twigg über unsere Bücher?');
const TICKLE_EASY = t('Kit: use the duster with the flower.', 'Kit: Benutze den Staubwedel mit der Blume.');

/** §4's table as rows, in story order: the first open one is the next step. */
export const C5_ROWS: C5Row[] = [
  { id: 'A1', step: 0, open: (s) => !on(s, 'c5Swapped'), who: KIT, helper: t('Mrs Twigg is here! Say hello, Kit!', 'Frau Twigg ist da! Sag Hallo, Kit!'), thought: { player: t('Mrs Twigg is here! I must say hello!', 'Frau Twigg ist da! Ich muss Hallo sagen!') }, easy: t('Kit: talk to Mrs Twigg.', 'Kit: Rede mit Frau Twigg.') },
  {
    id: 'A3a', step: 1, open: (s) => !on(s, 'c5KitchenAsleep') && !kitHas(s, 'duster'), who: KIT,
    helper: t('The flower must sneeze again! What tickles?', 'Die Blume muss noch einmal niesen! Was kitzelt?'),
    easy: t('Kit: pick up the duster.', 'Kit: Nimm den Staubwedel.'),
  },
  {
    id: 'A3b', step: 1, open: (s) => !on(s, 'c5KitchenAsleep'), who: KIT,
    helper: t('Tickle the flower! Then it sneezes.', 'Kitzle die Blume! Dann niest sie.'), easy: TICKLE_EASY,
  },
  {
    id: 'A4', step: 0, open: (s) => !on(s, 'c5Board') && kitIn(s, 'kitchen'), who: KIT,
    helper: t('The bus is here! To school!', 'Der Bus ist da! Zur Schule!'), easy: t('Kit: use the front door.', 'Kit: Benutze die Haustür.'),
  },
  {
    id: 'B2a', step: 2, open: (s) => !on(s, 'c5Board'), who: PEANUT,
    helper: t("Mrs Twigg knows the numbers. She's in Peanut. And a trunk can WRITE!", 'Frau Twigg kennt die Zahlen. Sie ist in Peanut. Und ein Rüssel kann SCHREIBEN!'),
    thought: { 'twigg@peanut': t("Toot! (I can't talk. But I can write! Chalk, please!)", 'Töröö! (Ich kann nicht reden. Aber ich kann schreiben! Kreide, bitte!)') },
    easy: t('Peanut: use the chalk.', 'Peanut: Benutze die Kreide.'),
  },
  {
    id: 'B2b', step: 2, open: (s) => !on(s, 'c5Drawer'), who: KIT,
    helper: t('Do the exercise on the board! Then open the drawer.', 'Mach die Aufgabe an der Tafel! Dann öffne die Schublade.'),
    easy: t("Kit: use the drawer. It's always SEVEN!", 'Kit: Benutze die Schublade. Es ist immer SIEBEN!'),
  },
  {
    id: 'B4', step: 3, open: (s) => !on(s, 'c5Signed'), who: KIT,
    helper: t('The flower sleeps. It needs MORE dust. Chalk dust!', 'Die Blume schläft. Sie braucht MEHR Staub. Kreidestaub!'),
    easy: t('Kit: use the board rubbers.', 'Kit: Benutze die Tafelschwämme.'),
  },
  {
    id: 'B5', step: 0, open: (s) => !on(s, 'c5Refused') && kitIn(s, 'classroom') && !kitHas(s, 'pointer5'), who: KIT,
    helper: t('Mrs Twigg wants her pointer. Bring it, Kit!', 'Frau Twigg will ihren Zeigestock. Bring ihn mit, Kit!'),
    thought: { player: t('She wants her pointer. I must bring it!', 'Sie will ihren Zeigestock. Ich muss ihn mitbringen!') },
    easy: t('Kit: pick up the pointer.', 'Kit: Nimm den Zeigestock.'),
  },
  {
    id: 'B6', step: 0, open: (s) => !on(s, 'c5Refused') && kitIn(s, 'classroom'), who: KIT,
    helper: t('To Big Ben! The bus is waiting.', 'Zum Big Ben! Der Bus wartet.'), easy: t('Kit: use the door.', 'Kit: Benutze die Tür.'),
  },
  {
    id: 'C1', step: 4, open: (s) => !on(s, 'c5Refused'), who: KIT,
    helper: t('Teachers go first. Ask Mrs Twigg, Kit!', 'Lehrer gehen zuerst. Frag Frau Twigg, Kit!'),
    thought: { player: t('Teachers go first. I must ask Mrs Twigg!', 'Lehrer gehen zuerst. Ich muss Frau Twigg fragen!') }, easy: t('Kit: talk to Mrs Twigg.', 'Kit: Rede mit Frau Twigg.'),
  },
  {
    id: 'C2a', step: 5, open: (s) => !on(s, 'c5GuardAsked') && !swapped(s), who: KIT,
    helper: t('Mrs Twigg is afraid. Peanut likes high places. Tickle the flower!', 'Frau Twigg hat Angst. Peanut mag hohe Orte. Kitzle die Blume!'), easy: TICKLE_EASY,
  },
  {
    id: 'C2b', step: 5, open: (s) => !on(s, 'c5GuardAsked'), who: TWIGG,
    helper: t('Now Peanut is the teacher. Go to the guard!', 'Jetzt ist Peanut die Lehrerin. Geh zum Wächter!'),
    easy: t('Mrs Twigg: talk to the guard.', 'Frau Twigg: Rede mit dem Wächter.'),
  },
  {
    id: 'C5a', step: 5, open: (s) => !on(s, 'c5In') && lessons(s) < 3 && !!swapped(s), who: KIT,
    helper: t("Peanut needs a teacher's words. From the REAL Mrs Twigg! Change them back!", 'Peanut braucht die Wörter einer Lehrerin. Von der ECHTEN Frau Twigg! Tausch sie zurück!'), easy: TICKLE_EASY,
  },
  {
    id: 'C5b', step: 5, open: (s) => !on(s, 'c5In') && lessons(s) < 3, who: KIT,
    helper: (s) => nextLesson(s, t('What does Mrs Twigg say when somebody stands on a bench?', 'Was sagt Frau Twigg, wenn jemand auf einer Bank steht?')),
    thought: { player: (s) => nextLesson(s, t('What does Mrs Twigg say when I stand on a bench?', 'Was sagt Frau Twigg, wenn ich auf einer Bank stehe?')) },
    easy: (s) =>
      !on(s, 'c5Lesson1')
        ? t('Kit: talk to the classmates.', 'Kit: Rede mit den Klassenkameraden.')
        : !on(s, 'c5Lesson2')
          ? t('Kit: use the bench.', 'Kit: Benutze die Bank.')
          : t('Kit: talk to Mrs Twigg.', 'Kit: Rede mit Frau Twigg.'),
  },
  {
    id: 'C5c', step: 5, open: (s) => !on(s, 'c5In') && !swapped(s), who: KIT,
    helper: t('Peanut knows three things now. Tickle the flower!', 'Peanut weiß jetzt drei Sachen. Kitzle die Blume!'), easy: TICKLE_EASY,
  },
  {
    id: 'C5d', step: 5, open: (s) => !on(s, 'c5In'), who: TWIGG,
    helper: t('Peanut has got his three things. Go to the guard!', 'Peanut hat seine drei Sachen. Geh zum Wächter!'), easy: t('Mrs Twigg: talk to the guard.', 'Frau Twigg: Rede mit dem Wächter.'),
  },
  {
    id: 'D0', step: 0, open: (s) => !on(s, 'c5DadSwap'), who: KIT,
    helper: (s) => (kitIn(s, 'square') ? t('The door is open. Up we go!', 'Die Tür ist offen. Hinauf mit uns!') : t('Look! A flower by the door!', 'Schau! Eine Blume an der Tür!')),
    easy: (s) => (kitIn(s, 'square') ? t('Kit: use the tower door.', 'Kit: Benutze die Turmtür.') : t('Kit: look at the flower.', 'Kit: Schau die Blume an.')),
  },
  {
    id: 'D3a', step: 6, open: (s) => !on(s, 'c5MiceTold') && swapped(s) !== 'dad', who: KIT,
    helper: t('Number Seven only talks about football. Dad must ask the mice!', 'Nummer Sieben redet nur über Fußball. Papa muss die Mäuse fragen!'), easy: TICKLE_EASY,
  },
  {
    id: 'D3b', step: 6, open: (s) => !on(s, 'c5MiceTold'), who: SEVEN,
    helper: t('Dad is a mouse now. He can talk to the clock mice!', 'Papa ist jetzt eine Maus. Er kann mit den Uhrenmäusen reden!'),
    thought: { 'dad@numberseven': t('Squeak! (A little hole! I can go in!)', 'Piep! (Ein kleines Loch! Da passe ich rein!)') },
    easy: t('Number Seven: use the mouse hole.', 'Nummer Sieben: Benutze das Mauseloch.'),
  },
  {
    id: 'D4', step: 6, open: (s) => !on(s, 'c5Told') && !on(s, 'c5LeverDone') && swapped(s) === 'dad', who: KIT,
    helper: t('Dad knows it. But he can only squeak. Change them back!', 'Papa weiß es. Aber er kann nur piepen. Tausch sie zurück!'), easy: TICKLE_EASY,
  },
  { id: 'D5', step: 6, open: (s) => !on(s, 'c5Told') && !on(s, 'c5LeverDone'), who: KIT, helper: t('Dad has got news! Talk to him!', 'Papa hat Neuigkeiten! Rede mit ihm!'), easy: t('Kit: talk to Dad.', 'Kit: Rede mit Papa.') },
  {
    id: 'D6a', step: 7, open: (s) => !on(s, 'c5LeverDone') && holds(s, 'cheese5', SEVEN), who: SEVEN,
    helper: t('Number Seven has got cheese. Kit needs it!', 'Nummer Sieben hat Käse. Kit braucht ihn!'),
    thought: {
      numberseven: t('Squeak. (My cheese. … OK. For Kit.)', 'Piep. (Mein Käse. … Okay. Für Kit.)'),
      'dad@numberseven': t('Squeak! (Kit! I have got cheese for you!)', 'Piep! (Kit! Ich habe Käse für dich!)'),
    },
    easy: t('Number Seven: give the cheese to Kit.', 'Nummer Sieben: Gib Kit den Käse.'),
  },
  {
    id: 'D6b', step: 7, open: (s) => !on(s, 'c5LeverDone') && !kitHas(s, 'cheesepointer'), who: KIT,
    helper: t('The lever is up there. The cheese must go UP, too!', 'Der Hebel ist da oben. Der Käse muss auch HOCH!'), easy: t('Kit: use the cheese with the pointer.', 'Kit: Benutze den Käse mit dem Zeigestock.'),
  },
  {
    id: 'D6c', step: 7, open: (s) => !on(s, 'c5LeverDone') && swapped(s) !== 'dad', who: KIT,
    helper: t("Dad has got long arms. Number Seven isn't afraid. Change them!", 'Papa hat lange Arme. Nummer Sieben hat keine Angst. Tausch sie!'), easy: TICKLE_EASY,
  },
  {
    id: 'D6d', step: 7, open: (s) => !on(s, 'c5LeverDone'), who: KIT,
    helper: t('He wants the cheese! Hold it over the lever!', 'Er will den Käse! Halte ihn über den Hebel!'), easy: t('Kit: use the cheese on the pointer with the lever.', 'Kit: Benutze den Käse am Zeigestock mit dem Hebel.'),
  },
  {
    id: 'E1', step: 8, open: (s) => !on(s, 'c5NoseSeen'), who: KIT,
    helper: t("Something is in the flower's nose. Look, Kit!", 'Etwas ist in der Nase der Blume. Schau, Kit!'),
    thought: { player: t("Something is in the flower's nose. I must look!", 'Etwas ist in der Nase der Blume. Ich muss nachschauen!') }, easy: t('Kit: use the big nose.', 'Kit: Benutze die große Nase.'),
  },
  {
    id: 'E2', step: 8, open: (s) => !on(s, 'c5Sniffed'), who: PEANUT,
    helper: t('We need a trunk! Peanut is down in the square.', 'Wir brauchen einen Rüssel! Peanut ist unten auf dem Platz.'),
    thought: { peanut: t('Toot? (A nose! Hello, nose!)', 'Töröö? (Eine Nase! Hallo, Nase!)') },
    easy: t('Peanut: use the little nose.', 'Peanut: Benutze die kleine Nase.'),
  },
  {
    id: 'E3', step: 9, open: (s) => !on(s, 'c5CapsuleOut'), who: PEANUT,
    helper: t('Pull when the nose is wide open, Peanut!', 'Zieh, wenn die Nase weit offen ist, Peanut!'),
    thought: { peanut: t('Toot! (My trunk! In a nose! Hee hee!)', 'Töröö! (Mein Rüssel! In einer Nase! Hihi!)') },
    easy: t('Peanut: use the big nose. Wait… then pull!', 'Peanut: Benutze die große Nase. Warte … dann zieh!'),
  },
  { id: 'E4', step: 0, open: (s) => !on(s, 'c5Sneezed'), who: KIT, helper: t('Look out! The last sneeze is coming!', 'Achtung! Der letzte Nieser kommt!'), easy: t('Kit: look at the flower.', 'Kit: Schau die Blume an.') },
  {
    id: 'F2a', step: 10, open: (s) => !on(s, 'c5CapsuleDown'), who: KIT,
    helper: t('Put it on the towpath, Kit. There is a lot of room.', 'Leg sie auf den Treidelpfad, Kit. Da ist viel Platz.'),
    thought: { player: t('The towpath! There is a lot of room.', 'Der Treidelpfad! Da ist viel Platz.') }, easy: t('Kit: use the capsule with the towpath.', 'Kit: Benutze die Kapsel mit dem Treidelpfad.'),
  },
  {
    id: 'F2b', step: 10, open: (s) => !on(s, 'c5Mum') && !kitHas(s, 'can5'), who: KIT,
    helper: t('And now one drop. Grandma has got her can!', 'Und jetzt ein Tropfen. Oma hat ihre Kanne!'), easy: t('Kit: pick up the watering can.', 'Kit: Nimm die Gießkanne.'),
  },
  {
    id: 'F2c', step: 10, open: (s) => !on(s, 'c5Mum'), who: KIT,
    helper: t('One drop on the capsule, Kit. The LAST one!', 'Ein Tropfen auf die Kapsel, Kit. Der LETZTE!'),
    thought: { player: t('One drop on the capsule. The LAST one!', 'Ein Tropfen auf die Kapsel. Der LETZTE!') }, easy: t('Kit: use the watering can with the capsule.', 'Kit: Benutze die Gießkanne mit der Kapsel.'),
  },
  {
    id: 'F4', step: 11, open: (s) => !on(s, 'c5KitSwap'), who: KIT,
    helper: t('Only an elephant can talk to her. And here is one last flower…', 'Nur ein Elefant kann mit ihr reden. Und hier ist eine letzte Blume …'), easy: TICKLE_EASY,
  },
  {
    id: 'F5', step: 11, open: (s) => !on(s, 'c5Friend'), who: PEANUT,
    helper: t('Talk to her, Kit. She can understand you now.', 'Rede mit ihr, Kit. Sie kann dich jetzt verstehen.'),
    thought: { 'player@peanut': t("Toot. (She's waiting. I must talk to her.)", 'Töröö. (Sie wartet. Ich muss mit ihr reden.)') },
    easy: t("Peanut: talk to Peanut's mum.", 'Peanut: Rede mit Peanuts Mama.'),
  },
];

/** The next step, or null: nothing to say (the goodbye, G1–G3, and after it). */
export function c5Row(s: GameState): C5Row | null {
  return on(s, 'c5Friend') ? null : (C5_ROWS.find((r) => r.open(s)) ?? null);
}

/** The helper line and the easy line of the next step (chapter 2's `goalLines` hands over; pure). */
export function c5GoalLines(s: GameState): { wanda: string; kit: string | null; row: C5Row | null } {
  const row = c5Row(s);
  return row ? { wanda: textOf(s, row.helper), kit: textOf(s, row.easy), row } : { wanda: L.QUIET, kit: null, row };
}

/** What body `id` says about the next step in its own voice: the thought if it is its turn, else who can do it. */
export function c5Thought(s: GameState, id: Body): string {
  const row = c5Row(s);
  const key = whoKey(s, id);
  if (!row) return ANSWERS[key] ?? L.QUIET;
  const thought = row.thought?.[key];
  if (id === KIT && key === KIT) return textOf(s, thought ?? row.helper);
  if (row.who === id) return thought ? textOf(s, thought) : (ANSWERS[key] ?? textOf(s, row.helper));
  const mind = mindOf(s, id);
  if (id === PEANUT) return NAMED.toot[row.who];
  if (id === SEVEN) return NAMED.squeak[row.who];
  return mind === id ? NAMED.say[row.who] : (ANSWERS[key] ?? L.QUIET);
}

const EN: Record<Body, [string, string]> = { player: ['Kit', 'Kit'], peanut: ['Peanut', 'Peanut'], twigg: ['Mrs Twigg', 'Frau Twigg'], dad: ['Dad', 'Papa'], numberseven: ['Number Seven', 'Nummer Sieben'] };
const named = (f: (en: string, de: string) => string) => Object.fromEntries(BODIES.map((id) => [id, f(...EN[id])])) as Record<Body, string>;
/** "It's your turn", naming the body that acts. */
const NAMED = {
  toot: named((en, de) => t(`Toot! (${en}! Your turn!)`, `Töröö! (${de}! Du bist dran!)`)),
  squeak: named((en, de) => t(`Squeak! (${en}! Your turn!)`, `Piep! (${de}! Du bist dran!)`)),
  say: named((en, de) => t(`${en}! It's your turn!`, `${de}! Du bist an der Reihe!`)),
};

/** The easy line in easy mode: Kit says it while she is active, else a toast. */
export async function easy5(ctx: ScriptContext): Promise<void> {
  const row = c5Row(ctx.state);
  if (!row || !ctx.easyMode) return;
  const line = textOf(ctx.state, row.easy);
  if (whoKey(ctx.state, ctx.state.activeChar) === KIT) await say5(ctx, KIT, line);
  else ctx.toast(line);
}

/** A wrong try of the steps `steps` (§4): the active one says `line`, then the easy line if the next step is one of them. */
export function wrong5(line: string, ...steps: number[]): Script {
  return async (ctx) => {
    await activeSays5(ctx, line);
    if (steps.includes(c5Row(ctx.state)?.step ?? -1)) await easy5(ctx);
  };
}

async function selfHint5(ctx: ScriptContext): Promise<void> {
  if (!c5Row(ctx.state)) return;
  await activeSays5(ctx, c5Thought(ctx.state, ctx.state.activeChar as Body));
  await easy5(ctx);
}

/** A click on the active one's own portrait (`GameContent.onPortraitClick`). */
export async function c5Hint(ctx: ScriptContext, id: string): Promise<void> {
  if (c5(ctx.state) && id === ctx.state.activeChar) await selfHint5(ctx);
}

/** "What now?" to Wanda (to E4) or Grandpa (from F1): the helper line, then the easy line. */
export async function c5AskHelper(ctx: ScriptContext, who: 'wanda' | 'grandpa'): Promise<void> {
  const s = ctx.state;
  const row = c5Row(s);
  const helper = on(s, 'c5Sneezed') ? 'grandpa' : 'wanda'; // (Grandpa is asked only at the canal: before that he has lines of his own)
  await say5(ctx, who, !row ? L.QUIET : who === helper ? textOf(s, row.helper) : L.ASK_GRANDPA);
  if (who === helper) await easy5(ctx);
}

// ---- the defaults and answers by mind and body ------------------------------------------------

const L = {
  TITLE: t('JUST ADD WATER!\nChapter 5: A Very Mixed-Up Goodbye', 'Kapitel 5: Ein sehr verdrehter Abschied'),
  TUESDAY: t("Tuesday morning. Eight o'clock.", 'Dienstagmorgen. Acht Uhr.'),
  ASLEEP: t("It's asleep. Zzz.", 'Sie schläft. Zzz.'),
  QUIET: t('…', '…'),
  ASK_GRANDPA: t('Ask your grandpa, Kit.', 'Frag deinen Opa, Kit.'),
  NOT_A_FLOWER: t('Only flowers sneeze.', 'Nur Blumen niesen.'),
};
export const C5_LINES = L;

const TOOT = t('Toot!', 'Töröö!');
const TOOT_Q = t('Toot?', 'Töröö?');
const TOOT_BIG = t('TOOT!', 'TÖRÖÖ!');
const CHEESE = t('Cheese!', 'Käse!');
const CHEESE_Q = t('Cheese?', 'Käse?');
/** Peanut's mind in a human's body: the mouth, but no English. */
const PEANUT_IN_HUMAN: Record<string, string> = { '*': TOOT_Q, talkto: TOOT, use: TOOT_BIG, push: TOOT_BIG, pull: TOOT_BIG, itemLook: TOOT };

/**
 * What the active one says where no row answers, by `mind@body`, then by verb
 * (or `cantReach`, `noEffect`, `notWanted`, `noCombine`, `itemLook`); `'*'` for
 * the rest. Kit, Peanut and Number Seven as themselves have theirs already
 * (`strings.ts`, `c4Default`).
 */
const DEFAULTS: Partial<Record<WhoKey, Record<string, string>>> = {
  'peanut@twigg': PEANUT_IN_HUMAN,
  'peanut@player': PEANUT_IN_HUMAN,
  'numberseven@dad': { '*': CHEESE_Q, talkto: CHEESE, use: t('CHEESE!', 'KÄSE!'), itemLook: CHEESE },
  'twigg@peanut': {
    '*': t('Toot! (I am a TEACHER! I don\'t do that!)', 'Töröö! (Ich bin LEHRERIN! So etwas mache ich nicht!)'),
    lookat: t('Toot. (Hm. Not very tidy.)', 'Töröö. (Hm. Nicht sehr ordentlich.)'),
    talkto: t('Toot! (Good morning! … No answer. Very rude.)', 'Töröö! (Guten Morgen! … Keine Antwort. Sehr unhöflich.)'),
    pickup: t("Toot! (With my NOSE? Never!)", 'Töröö! (Mit meiner NASE? Niemals!)'),
    cantReach: t('Toot. (Too far. These legs are SO short!)', 'Töröö. (Zu weit. Diese Beine sind SO kurz!)'),
    itemLook: t('Toot! (Give that to me after the lesson!)', 'Töröö! (Das gibst du mir nach der Stunde!)'),
  },
  'player@peanut': {
    '*': t("Toot. (I can't do that with a trunk.)", 'Töröö. (Mit einem Rüssel kann ich das nicht.)'),
    lookat: t('Toot. (Everything is so BIG from here.)', 'Töröö. (Von hier ist alles so GROSS.)'),
    talkto: t('Toot! (Now I only say Toot. Poor Peanut!)', 'Töröö! (Jetzt sage ich nur Töröö. Armer Peanut!)'),
    cantReach: t('Toot. (Too far for four little legs.)', 'Töröö. (Zu weit für vier kleine Beine.)'),
  },
  'dad@numberseven': {
    '*': t("Squeak! (I'm a Viking! … A very small one.)", 'Piep! (Ich bin ein Wikinger! … Ein sehr kleiner.)'),
    lookat: t('Squeak. (It looks SO big from down here.)', 'Piep. (Von hier unten sieht es SO groß aus.)'),
    talkto: t('Squeak? (Hello? … My voice is so high!)', 'Piep? (Hallo? … Meine Stimme ist so hoch!)'),
    pickup: t('Squeak! (Hnnng! … Too heavy for a mouse.)', 'Piep! (Hmmpf! … Zu schwer für eine Maus.)'),
    cantReach: t('Squeak. (Too far for my little paws.)', 'Piep. (Zu weit für meine kleinen Pfoten.)'),
  },
  twigg: {
    '*': t("No. I'm a teacher.", 'Nein. Ich bin Lehrerin.'),
    lookat: t('Hm. That is not in my lesson.', 'Hm. Das kommt in meiner Stunde nicht vor.'),
    talkto: t('No answer. Very rude.', 'Keine Antwort. Sehr unhöflich.'),
    cantReach: t("I can't go there. And I don't want to.", 'Da kann ich nicht hin. Und ich will auch nicht.'),
    itemLook: t('Mine. Hands off.', 'Meins. Finger weg.'),
  },
  dad: {
    '*': t("Hm. No. I'm only good at singing.", 'Hm. Nein. Ich kann nur gut singen.'),
    lookat: t('Nice! I can write a song about it.', 'Schön! Darüber kann ich ein Lied schreiben.'),
    talkto: t("It can't talk. Can it sing?", 'Es kann nicht reden. Kann es singen?'),
    cantReach: t("I can't get there.", 'Da komme ich nicht hin.'),
    itemLook: t('That is for my show.', 'Das ist für meine Show.'),
  },
};

/** `strings.ts` reads this first: the active one's default for `key`, or null (Kit, Peanut and Seven as themselves). */
export function c5Default(key: string): string | null {
  const s = engine.state;
  if (!c5(s)) return null;
  const d = DEFAULTS[whoKey(s, s.activeChar)];
  return d ? (d[key] ?? d['*']) : null;
}

/** What each body answers when Kit (or anybody) talks to it and it isn't its turn. */
const ANSWERS: Partial<Record<WhoKey, string>> = {
  player: t('I must think.', 'Ich muss nachdenken.'),
  peanut: TOOT,
  twigg: t('Not now. I am a teacher!', 'Jetzt nicht. Ich bin Lehrerin!'),
  dad: t('La la la! What a day!', 'La la la! Was für ein Tag!'),
  numberseven: t('Squeak!', 'Piep!'),
  'peanut@twigg': TOOT,
  'peanut@player': TOOT_Q,
  'twigg@peanut': t('Toot! (Kit Plum! I want my body BACK!)', 'Töröö! (Kit Plum! Ich will meinen Körper ZURÜCK!)'),
  'player@peanut': t("Toot! (It's me! Kit!)", 'Töröö! (Ich bin es! Kit!)'),
  'numberseven@dad': CHEESE,
  'dad@numberseven': t("Squeak! (It's me! Dad!)", 'Piep! (Ich bin es! Papa!)'),
};

/** Kit looks at each body. */
const LOOKS: Partial<Record<WhoKey, string>> = {
  peanut: t('Peanut. My best friend.', 'Peanut. Mein bester Freund.'),
  twigg: t('Mrs Twigg. The real one.', 'Frau Twigg. Die echte.'),
  dad: t('My dad. He sings very loud.', 'Mein Papa. Er singt sehr laut.'),
  numberseven: t('Number Seven. Small, but very brave.', 'Nummer Sieben. Klein, aber sehr mutig.'),
  'peanut@twigg': t('It looks like Mrs Twigg. But it is Peanut!', 'Es sieht aus wie Frau Twigg. Aber es ist Peanut!'),
  'twigg@peanut': t('It looks like Peanut. But it is Mrs Twigg!', 'Es sieht aus wie Peanut. Aber es ist Frau Twigg!'),
  'numberseven@dad': t('It looks like Dad. But it is Number Seven!', 'Es sieht aus wie Papa. Aber es ist Nummer Sieben!'),
  'dad@numberseven': t('It looks like Number Seven. But it is Dad!', 'Es sieht aus wie Nummer Sieben. Aber es ist Papa!'),
};

// ---- withC5: hotspots by mind and body -------------------------------------------------------

const VERBS: VerbId[] = ['give', 'pickup', 'use', 'open', 'lookat', 'push', 'close', 'talkto', 'pull'];

/** One hotspot's reactions for one `mind@body`: a line (said by the active one) or a script per verb and per item. */
export type C5Reactions = Partial<Record<VerbId, ScriptOrLine>> & { onItem?: Partial<Record<'use' | 'give', Record<string, ScriptOrLine>>> };
/** `table[hotspotId][mind@body]`; hotspot `'*'`: the room's fallbacks. In a row, `'*'` is anybody. */
export type C5Table = Record<string, Partial<Record<WhoKey, C5Reactions>>>;

const asActive = (r: ScriptOrLine): ScriptOrLine => (typeof r === 'string' ? (ctx: ScriptContext) => activeSays5(ctx, r) : r);
const isItem = (key: string | symbol): key is string => typeof key === 'string' && Object.hasOwn(engine.items, key);

/** The first answer for hotspot `id` now: the room's row, the people's, the room's fallbacks. */
function find5(table: C5Table, id: string, pick: (r: C5Reactions) => ScriptOrLine | undefined): ScriptOrLine | undefined {
  const key = whoKey(engine.state, engine.state.activeChar);
  for (const row of [table[id], PEOPLE_TABLE[id], table['*']]) {
    for (const r of [row?.[key], row?.['*']]) {
      const hit = r && pick(r);
      if (hit !== undefined) return asActive(hit);
    }
  }
  return undefined;
}

/**
 * Every hotspot of a chapter-5 room goes through this: verbs and items answer
 * from `table` by the active one's `mind@body`, and what the hotspot itself
 * has under `on` / `onItem` (an older chapter's) is never read. Everything
 * else of the hotspot stays as it is, getters too.
 */
export function withC5(hotspots: HotspotDef[], table: C5Table): HotspotDef[] {
  return hotspots.map((h) => {
    const out = {} as HotspotDef;
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(h))) if (k !== 'on' && k !== 'onItem') Object.defineProperty(out, k, d);
    out.on = {};
    for (const verb of VERBS) Object.defineProperty(out.on, verb, { enumerable: true, get: () => find5(table, h.id, (r) => r[verb]) });
    const items = (kind: 'use' | 'give'): Record<string, ScriptOrLine> => {
      const get = (item: string) =>
        find5(table, h.id, (r) => r.onItem?.[kind]?.[item]) ?? (kind === 'use' && item === 'duster' ? asActive(L.NOT_A_FLOWER) : undefined);
      return new Proxy({} as Record<string, ScriptOrLine>, {
        get: (_t, item) => (isItem(item) ? get(item) : undefined),
        has: (_t, item) => isItem(item) && get(item) !== undefined,
      });
    };
    out.onItem = { use: items('use'), give: items('give') };
    return out;
  });
}

/**
 * A room's whole chapter-5 list: the hotspots it keeps from the older chapters
 * (`old`, without the ids in `hide` and without the ones that follow an actor:
 * people are `c5People`), its own (`own`), and the people.
 */
export function c5Hotspots(o: { old?: HotspotDef[]; hide?: string[]; own?: HotspotDef[]; table: C5Table }): HotspotDef[] {
  const old = (o.old ?? []).filter((h) => !h.actor && !o.hide?.includes(h.id));
  return withC5([...old, ...(o.own ?? []), ...c5People()], o.table);
}

/** An actor of the current room is in the picture and not the active one. */
const shows = (id: string) => (s: GameState): boolean => s.activeChar !== id && (engine.roomScene?.actors.get(id)?.x ?? -300) > -100;

/** The five bodies (`c5player`, `c5peanut`, `c5twigg`, `c5dad`, `c5numberseven`), Wanda and Grandpa, as
 *  members or extras: they follow their actors. A room answers for them by these ids in its table. */
export function c5People(): HotspotDef[] {
  const list: HotspotDef[] = BODIES.map((id) => ({
    id: `c5${id}`,
    get name() {
      return bodyName(id);
    },
    actor: id,
    visible: shows(id),
  }));
  list.push({ id: 'wanda', name: t('Wanda', 'Wanda'), actor: 'wanda', defaultVerb: 'talkto', visible: shows('wanda') });
  list.push({ id: 'c5grandpa', name: t('Grandpa', 'Opa'), actor: 'grandpa', visible: shows('grandpa') });
  return list;
}

/** Talk to a body: whose turn it is says its thought, the others what they always say. */
const talkTo = (id: Body): Script => async (ctx) => {
  const s = ctx.state;
  await say5(ctx, id, c5Row(s)?.who === id ? c5Thought(s, id) : (ANSWERS[whoKey(s, id)] ?? L.QUIET));
};

/** Items between members (§3: only the cheese goes from hand to hand). */
const cheeseToKit: Script = async (ctx) => {
  ctx.removeItem('cheese5');
  ctx.addItem('cheese5', { silent: true, char: KIT });
  ctx.sfx('pickup');
  await say5(ctx, KIT, t('Thank you! It smells… strong.', 'Danke! Er riecht … streng.'));
};

const PEOPLE_TABLE: C5Table = {
  ...Object.fromEntries(
    BODIES.map((id) => [
      `c5${id}`,
      {
        player: {
          get lookat() {
            return LOOKS[whoKey(engine.state, id)];
          },
          talkto: talkTo(id),
        },
        '*': { talkto: talkTo(id), ...(id === KIT ? { onItem: { give: { cheese5: cheeseToKit }, use: { cheese5: cheeseToKit } } } : {}) },
      } satisfies Partial<Record<WhoKey, C5Reactions>>,
    ])
  ),
  wanda: { player: { lookat: t('Wanda. She likes this day very much.', 'Wanda. Ihr gefällt dieser Tag sehr.') }, '*': { talkto: (ctx) => c5AskHelper(ctx, 'wanda') } },
  c5grandpa: { player: { lookat: t('Grandpa. Big again. And very happy.', 'Opa. Wieder groß. Und sehr glücklich.') }, '*': { talkto: (ctx) => c5AskHelper(ctx, 'grandpa') } },
};

// ---- turns and ambients -----------------------------------------------------------------------

/**
 * The chapter's turns (§6's "→ turn"): the room each is given in and while it
 * is still to be taken. `c5Enter` gives a due one again (a load), and
 * `C5_AMBIENTS` starts its rest (`c5Hooks.turns[key]`) in a cutscene.
 */
export const C5_TURNS: Array<{ key: string; room: string; due: (s: GameState) => boolean }> = [
  { key: 'c5Trip', room: 'kitchen', due: (s) => !on(s, 'c5Swapped') },
  { key: 'c5Rule', room: 'kitchen', due: (s) => on(s, 'c5Swapped') && !on(s, 'c5Rule') },
  { key: 'c5Bus', room: 'kitchen', due: (s) => on(s, 'c5KitchenAsleep') },
  { key: 'c5ToBen', room: 'classroom', due: (s) => on(s, 'c5Signed') && !on(s, 'c5Refused') && kitHas(s, 'pointer5') },
  { key: 'c5In', room: 'square', due: (s) => on(s, 'c5In') && !on(s, 'c5DadSwap') },
  { key: 'c5DadSneeze', room: 'clockroom', due: (s) => on(s, 'c5In') && !on(s, 'c5DadSwap') },
  { key: 'c5Squeak', room: 'clockroom', due: (s) => on(s, 'c5MiceTold') && !on(s, 'c5Told') && swapped(s) === 'dad' && !on(s, 'once:c5Squeaks') },
  { key: 'c5Lever', room: 'clockroom', due: (s) => on(s, 'c5Told') && !on(s, 'c5LeverDone') && !on(s, 'once:c5LeverTold') },
  { key: 'c5Nose', room: 'clockroom', due: (s) => on(s, 'c5LeverDone') && !on(s, 'c5NoseSeen') },
  { key: 'c5Last', room: 'clockroom', due: (s) => on(s, 'c5CapsuleOut') && !on(s, 'c5Sneezed') },
  { key: 'c5Evening', room: 'canal', due: (s) => on(s, 'c5Sneezed') && !on(s, 'c5CapsuleDown') && !on(s, 'c5Mum') && !on(s, 'once:c5Canal') },
  { key: 'c5Mum', room: 'canal', due: (s) => on(s, 'c5Mum') && !on(s, 'c5KitSwap') && !on(s, 'once:c5MumAsks') },
  { key: 'c5Back', room: 'canal', due: (s) => on(s, 'c5Friend') && !on(s, 'c5Back') },
  { key: 'c5Bye', room: 'canal', due: (s) => on(s, 'c5Scarf') && !on(s, 'c5Goodbye') },
  { key: 'c5Monday', room: 'canal', due: (s) => on(s, 'c5Goodbye') && !on(s, 'chapter5Done') },
  { key: 'c5Home', room: 'classroom', due: (s) => on(s, 'c5Goodbye') && !on(s, 'chapter5Done') },
];

/** After the first sneeze (`c5Rule`) there is no scene of its own: Wanda says what now. */
c5Hooks.turns.c5Rule = async (ctx) => {
  if (placed(ctx, 'wanda')) await c5AskHelper(ctx, 'wanda');
};

const restStarter: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c5(s)) return;
    for (const { key, room, due } of C5_TURNS) {
      if (room !== s.currentRoom || !turnOpen(ctx, key) || !turnTaken(ctx, key)) continue;
      const rest = c5Hooks.turns[key];
      if (rest && due(s)) await ctx.cutscene(() => rest(ctx));
      return;
    }
  },
};

const idle5: AmbientDef = {
  every: [1000, 1000],
  run: async (ctx) => {
    const row = c5(ctx.state) ? c5Row(ctx.state) : null;
    if (row) await idleNudge(ctx, () => row.id, () => selfHint5(ctx));
  },
};

/**
 * Where a member who is not active hides the hotspot that somebody else needs
 * next, by the x of their feet: a click there would switch to them. While it
 * is needed (`due`) they walk to their parking spot — after a switch, and
 * also where a save finds them. The one place of this kind: the clock mice's
 * hole, which Kit and Dad walk up to when they look at it, is no bigger than
 * their legs, and only Dad in Number Seven's body gets in.
 */
const IN_THE_WAY5: Array<{ room: string; who: Body[]; from: number; to: number; due: (s: GameState) => boolean }> = [
  { room: 'clockroom', who: [KIT, DAD], from: 310, to: 440, due: (s) => swapped(s) === 'dad' && !on(s, 'c5MiceTold') },
];

const stepAside5: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c5(s) || !idle(ctx)) return;
    for (const { room, who, from, to, due } of IN_THE_WAY5) {
      if (room !== s.currentRoom || !due(s)) continue;
      const id = who.find((m) => m !== s.activeChar && memberHere(s, m) && placed(ctx, m) && ctx.actor(m).x > from && ctx.actor(m).x < to);
      if (!id) continue;
      const spot = parkOf(room, id);
      s.chars[id].pos = P(spot.x, spot.y); // (a save on the way finds them there)
      await move5(ctx, id, spot, spot.x > ctx.actor(id).x ? 'left' : 'right');
    }
  },
};

/** The shared ambients of every chapter-5 room: the rests after the turns, the idle nudge, and out of the way. */
export const C5_AMBIENTS: AmbientDef[] = [restStarter, idle5, stepAside5];

// ---- rooms --------------------------------------------------------------------------------------

let arrival: string | null = null;

/**
 * The party goes to `room` together: `who` (default: everybody) stands there
 * beside the `entry` Kit comes in by. Another member who is active hands over
 * to Kit first. `via` reaches the room's `c5Hooks.enter`.
 */
export async function c5Go(ctx: ScriptContext, room: string, entry: string, opts: { via?: string; who?: string[] } = {}): Promise<void> {
  const s = ctx.state;
  takeOver(ctx, KIT);
  for (const id of opts.who ?? s.party) {
    if (id === KIT || !s.party.includes(id)) continue;
    Object.assign(s.chars[id], { room, pos: { ...parkOf(room, id) }, facing: 'down' });
  }
  arrival = opts.via ?? entry;
  wandaFollows(ctx, room);
  await ctx.goToRoom(room, entry, { ownScene: true });
}

/**
 * Every chapter-5 room's `onEnter`, right after `dropTurn()`: mends minds,
 * party and items from the flags (a scene that arrives with `via` still finds
 * the minds as they were: D1 changes them back itself), puts everybody in
 * place, starts the music, runs `c5Hooks.enter[room]`, and gives the due turn.
 */
export async function c5Enter(ctx: ScriptContext, room: string): Promise<void> {
  const s = ctx.state;
  const via = arrival;
  arrival = null;
  resetIdle(ctx);
  const mend = async () => {
    if (swapped(s) !== swapDue(s)) await setSwap(ctx, swapDue(s));
    c5Party(ctx);
  };
  if (!via) await mend();
  else c5Items(ctx);
  // Everybody who is neither a member here nor this state's extra waits off-screen.
  const extras = (C5_EXTRAS[room]?.(s) ?? []).filter((e) => !s.party.includes(e.id));
  for (const id of [...BODIES, 'grandma', 'grandpa', 'mouse', 'seven', 'peanutonkit', 'peanutcat', 'dollop', 'bellows', 'peanutvoice', 'grandpavoice', 'mumvoice', 'dadvoice', 'dollopvoice', 'micevoice', 'everybody']) {
    if (!hasActor(ctx, id) || memberHere(s, id)) continue;
    const e = extras.find((x) => x.id === id);
    ctx.place(id, e?.x ?? AWAY.x, e?.y ?? AWAY.y, e?.facing);
  }
  placeWanda5(ctx);
  ctx.playMusic(c5Music(s, room));
  await ctx.repaint();
  if (via === 'start') return; // `startChapter5` goes on from here
  if (room === 'kitchen' && !via && !on(s, 'c5Swapped') && !on(s, 'once:c5Morning')) {
    night = true;
    await ctx.repaint();
    await morning(ctx);
  }
  await c5Hooks.enter[room]?.(ctx, via);
  // The hook may have gone on to another room.
  if (ctx.state !== engine.state || s.currentRoom !== room) return;
  if (via) await mend();
  for (const turn of C5_TURNS) if (turn.room === room && turn.due(s)) giveTurn(ctx, turn.key);
}

export async function c5Exit(ctx: ScriptContext, room: string): Promise<void> {
  dropTurn();
  await c5Hooks.exit[room]?.(ctx);
}

/** Wanda on her spot in Kit's room (she walks in behind her, if they came together). */
export function placeWanda5(ctx: ScriptContext): void {
  if (!hasActor(ctx, 'wanda')) return;
  const follows = takeFollow(ctx);
  const room = ctx.state.currentRoom;
  const spot = memberHere(ctx.state, KIT) ? C5_WANDA[room] : undefined;
  if (!spot) return ctx.place('wanda', AWAY.x, AWAY.y);
  if (follows) wandaComesIn(ctx, spot, () => 'right');
  else ctx.place('wanda', spot.x, spot.y, 'right');
}

/** The music of a chapter-5 room (§9.3; F2 is silent: the canal stops it). */
export function c5Music(s: GameState, room: string): string {
  if (room === 'square') return 'c5-square';
  if (room === 'clockroom') return 'c5-clock';
  if (room === 'bedroom') return 'c5-goodbye';
  if (room === 'canal') return on(s, 'c5Back') ? 'c5-goodbye' : 'c5-canal';
  return 'c5-morning';
}

// ---- the start (§9.2) ----------------------------------------------------------------------------

let night = false;
/** The kitchen is black behind the title cards (its layer `night5`). */
export const c5Night = (): boolean => night;

/**
 * The kitchen's stairs door after `chapter4Done`, for whichever member uses
 * it: night, then Tuesday. The state is in place first (Esc lands in the
 * morning): Kit alone, without chapter 4's things, Number Seven back on
 * Wanda's head. Then the cards on the kitchen's black `night5` layer, and A1
 * (`c5Hooks.opening`).
 */
export async function startChapter5(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  ctx.setFlag('c5Started');
  if (!s.party.includes(KIT)) return;
  // Kit may be in another room: the kitchen is entered anew, with her.
  s.activeChar = KIT;
  engine.clearSelection();
  for (const id of s.party.filter((m) => m !== KIT)) ctx.removeFromParty(id);
  c5Items(ctx);
  ctx.setFlag('tieOn');
  arrival = 'start';
  night = true;
  await ctx.goToRoom('kitchen', 'stairs', { ownScene: true });
  await morning(ctx);
  giveTurn(ctx, 'c5Trip');
}

/** The cards and A1. Its once key is set as it begins: a save from before that (the AUTO slot, when the tab was closed in it) plays it from the start (`c5Enter`). */
async function morning(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('once:c5Morning');
  try {
    ctx.place(TWIGG, AWAY.x, AWAY.y);
    await ctx.showTitle(L.TITLE, 2600);
  } finally {
    night = false;
    await ctx.repaint();
  }
  await c5Hooks.opening?.(ctx);
  if (!placed(ctx, TWIGG)) ctx.place(TWIGG, C5_PARK.kitchen.twigg!.x, C5_PARK.kitchen.twigg!.y, 'left');
}

/** `make`, once, at the first call (a room's `hotspots` getter: every module is loaded then). */
export function lazy5<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= make());
}

export { idle, holds, moveMate, hasActor, memberHere, charRoom };
