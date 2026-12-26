import { engine } from '../engine/Engine';
import type { GameState } from '../engine/GameState';
import type { ScriptContext } from '../engine/ScriptContext';
import type {
  AmbientDef,
  AssetManifest,
  DialogChoice,
  DialogDef,
  Facing,
  HotspotDef,
  ItemDef,
  RoomActorPlacement,
  Script,
  ScriptOrLine,
  SvgActorAsset,
  Vec2,
  VerbId,
} from '../engine/types';
import { c4WandaMouse, setC4WandaMouse } from './actors';
import { C4_PARTY_CAST } from './art/cast';
import { GRANDMA_PHONES_CAST } from './art/cast/grandma';
import { GRANDPA_CAST, GRANDPA_TINY_CAST, GRANDPA_UNDER_CAST } from './art/cast/grandpa';
import { MOUSETOWN_CAST } from './art/cast/mouse';
import { PEANUT_BIG_CAST } from './art/cast/peanut';
import { C4_ICONS } from './art/c4icons';
import { call, dropTurn, giveTurn, sevenSay, turnOpen, turnTaken, withC2Actors, withC2Casts } from './c2';
import { t } from './lang';
import { hopTo, takeFollow, wandaComesIn, wandaSettled } from './moves';

export { C4_ICONS };

/**
 * Chapter 4, "A Very Small Grandpa" (chapter4-spec.md): what its rooms share.
 * Like `c2.ts` and `c3.ts` it never imports a room: the rooms fill
 * `c4Hooks` at import time.
 *
 * The chapter's new idea is a party of three playable characters — Kit
 * (`player`), Peanut (`peanut`) and Number Seven (`numberseven`) — switched by
 * the portrait strip, the keys 1–3 or a click on a member in the same room.
 * "The player" is whoever is active, while every chapter-1–3 script means Kit,
 * so this module holds the rules that keep the party working (spec §1.6.7
 * R1–R7, §9.9), as helpers rather than things each room must remember:
 * - every chapter-4 hotspot goes through `withC4` (R1), never through a
 *   chapter-1–3 script;
 * - Kit's lines go through `kitSay` (R2), the animals' through `peanutSay4` /
 *   `sevenSay4` ("Toot! (…)", "Squeak! (…)"), Grandpa's through `grandpaSay`,
 *   every scene line through `say4` (the speaker on screen);
 * - easy lines through `easy4` (R5), never chapter 2's `easy()`;
 * - a member who is not active moves only through `moveMate`;
 * - an arrival is staged only from `arrival` (`setArrival` in the exit), never
 *   detected by position;
 * - `c4Enter` / `c4Exit` in every chapter-4 room's `onEnter` / `onExit`.
 *
 * This module imports functions of `c2.ts` (which imports some of this one's
 * back): it uses them only inside function bodies, never at the top level,
 * so the import cycle is safe.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (s: GameState, k: string): boolean => !!s.getFlag(k);
/** Off-screen spot for actors that are not there (chapter 2's `AWAY`; a copy,
 *  so nothing here reads `c2.ts` at the top level). */
const AWAY: Vec2 = P(-300, 430);

// ---- basics ------------------------------------------------------------------------------

/** Chapter 4 has started (spec §9.7): every chapter-4 gate reads this. */
export const c4 = (s: GameState): boolean => on(s, 'c4Started');

/** The three party members' actor ids (Kit's is the engine's `player`). */
export const KIT = 'player';
export const PEANUT = 'peanut';
export const SEVEN = 'numberseven';
/** A party member's actor id. */
export type C4Char = typeof KIT | typeof PEANUT | typeof SEVEN;
/** The rooms Kit can be in (bedroom, attic, kitchen): the shared scenes and
 *  the music of §9.4 play in these. */
export const KIT_ROOMS = ['bedroom', 'attic', 'kitchen'];

/** Grandma's three jobs are done (spec §4.3). */
export const jobsDone = (s: GameState): boolean => on(s, 'c4Table') && on(s, 'c4Chair') && on(s, 'c4Napkins');

/** The room a member is in (its stored room), or null if it is not in the party. */
export function charRoom(s: GameState, id: string): string | null {
  return s.party.includes(id) ? (s.chars[id]?.room ?? null) : null;
}

/** A member of the party is in the current room. */
export function memberHere(s: GameState, id: string): boolean {
  return charRoom(s, id) === s.currentRoom;
}

/** Whether the current room has actor `id` (`ctx.actor` throws if not). */
export function hasActor(ctx: ScriptContext, id: string): boolean {
  return !!engine.roomScene?.actors.has(id);
}

/** An actor of this room stands on screen (not at `AWAY`). */
function placed(ctx: ScriptContext, id: string): boolean {
  return hasActor(ctx, id) && ctx.actor(id).x > -100;
}

/** Nobody is busy: no scene, no dialog, no menu (for the ambients). */
export function idle(ctx: ScriptContext): boolean {
  return !ctx.busy && !engine.dialogMode && !engine.menuOpen;
}

/** Peanut rides Grandpa now (found, and not yet big again). */
export const grandpaRides = (s: GameState): boolean => on(s, 'c4GrandpaFound') && !on(s, 'c4Grown');

/** Where a member's feet are: the live actor if it is in this room, else its stored position. */
export function memberPos(ctx: ScriptContext, id: string): Vec2 | null {
  const s = ctx.state;
  if (!s.party.includes(id)) return null;
  if (memberHere(s, id) && hasActor(ctx, id)) {
    const a = ctx.actor(id);
    return P(a.x, a.y);
  }
  return s.chars[id]?.pos ?? null;
}

/** The room entry `id` if `room` has it, else undefined (the room's first entry). */
export function entryOf(room: string, id: string): string | undefined {
  return engine.rooms[room]?.entries[id] ? id : undefined;
}

// ---- module state (staging only: not saved) -----------------------------------------------

/**
 * Staging state of the chapter's scenes (spec §4.4 "Module state"). Not saved:
 * every lasting state is a flag or an inventory. `c4Enter` resets the fields
 * on every room entry (no scene spans a room change).
 */
export const c4Stage = {
  /** S4: Peanut is still drawn on Kit's head (`peanutonkit`) after
   *  `c4PeanutFree`, until the hop (spec §1.6.4). */
  hopPending: false,
  /** S13: Number Seven is still on Wanda's head (`wanda-mouse`) after
   *  `c4SevenFree`, until he hops down (mirrored into `actors.ts` for
   *  Wanda's set getter, which imports no chapter module). */
  get sevenOnWanda(): boolean {
    return c4WandaMouse();
  },
  set sevenOnWanda(on: boolean) {
    setC4WandaMouse(on);
  },
  /** S17: the mice's clue toot was heard on this room visit. */
  clueThisVisit: false,
  /** The kitchen's drop is falling. */
  dropFalling: false,
  /** When this room visit began (game clock): S8 waits until the room is on screen. */
  enteredAt: 0,
};

/** Seven still rides on Wanda's head (for Wanda's set getter in `actors.ts`). */
export const sevenOnWanda = (): boolean => c4Stage.sevenOnWanda;

/**
 * How the member entering a room came: `char` (the actor id) by `via`, one of
 * these names (spec §1.4; the room entered and `via` say where from):
 *
 * | entering   | via             | who                  | from                               |
 * |------------|-----------------|----------------------|------------------------------------|
 * | underbed   | `'gap'`         | peanut, numberseven  | bedroom, under the bed             |
 * | bedroom    | `'gap'`         | peanut, numberseven  | underbed `out`                     |
 * | mousetown  | `'hole'`        | numberseven          | bedroom `mousehole`, underbed `hole` (both come out of the `tunnel`) |
 * | bedroom    | `'tunnel'`      | numberseven          | mousetown `tunnel` (the bedroom's `hole` entry) |
 * | kitchen    | `'lift'`        | numberseven          | mousetown Green Lift (lands on the leaf) |
 * | attic      | `'atticstairs'` | numberseven          | mousetown Attic Stairs (the attic's `mousecorner`) |
 * | mousetown  | `'mousecorner'` | numberseven          | attic mouse corner (mousetown `attic` entry) |
 * | kitchen    | `'stairs'`      | player, peanut, numberseven | bedroom stairs (Peanut's first time: the banister slide, S27) |
 * | bedroom    | `'stairs'`      | player, peanut, numberseven | kitchen stairs (Peanut's first time: the seventeen stairs, `once:c4Stairs`) |
 * | attic      | `'hatch'`       | player, numberseven  | bedroom hatch ladder               |
 * | bedroom    | `'hatch'`       | player, numberseven  | attic hatch                        |
 *
 * A new way in gets a new row here.
 */
export interface C4Arrival {
  char: string;
  via: string;
}
let arrival: C4Arrival | null = null;

/**
 * Every chapter-4 exit calls this just before `goToRoom` (spec §9.7): the next
 * room's `c4Enter` hands it to its `c4Hooks.enter[room]` hook, which stages
 * the arrival, and clears it. A switch, a load or a developer jump leave it
 * `null`, so they stage nothing. Never detect an arrival by position.
 *
 *   setArrival(ctx.state.activeChar, 'gap');
 *   await ctx.goToRoom('underbed', 'front');
 */
export function setArrival(char: string, via: string): void {
  arrival = { char, via };
}

/** The arrival waiting for the next `c4Enter` (for tests; it is not cleared). */
export const peekArrival = (): C4Arrival | null => arrival;

/** Idle nudge: rows already nudged on this room visit (`<row>|<room>`). */
const nudged = new Set<string>();
/** The switch-in line or `Zzz…` said on this room visit (per member). */
const greeted = new Set<string>();
/** The game time each member was last switched away from (or seen parked). */
const parkedAt: Record<string, number> = {};
/**
 * `Zzz…`'s own clock: the last moment a scene, a dialog or the menu ran, or
 * Peanut spoke. Peanut falls asleep only after 45 s parked AND 45 s quiet,
 * never the moment a long scene he took part in ends.
 */
let zzzQuietAt = 0;
/** The `c4Hello` ambient's last look: the state, its chars, the active member and its room. */
let lastSeen: { state: GameState | null; chars: unknown; active: string; room: string } = { state: null, chars: null, active: '', room: '' };
/** A switch seen by `c4Hello` whose hello waits for a quiet moment. */
let helloDue: { id: string; prev: string; newRoom: boolean; parked: number } | null = null;
/** Kit's walk out of the others' way (`stepAside`), while it runs. */
let aside: Promise<void> | null = null;
/** The animals' two Look defaults alternate (spec §1.6.6), counted per read. */
let lookCount = 0;
/**
 * Toasts waiting for the one on screen (the engine shows one at a time),
 * each with the active member and the game state it was meant for: a switch
 * or a load drops it (a tip for Peanut must not show once Kit plays).
 */
const toastQueue: Array<{ text: string; active: string; state: GameState; row?: C4Row }> = [];
/** The easy line on screen as a toast, and its row: it goes once the row's step is done (`drainToasts`). */
let easyUp: { text: string; row: C4Row } | null = null;
/** When a waiting toast may take the place of the one on screen, and the
 *  member who was active when that one came up. */
let toastFreeAt = 0;
let toastFor = '';
/** The idle nudge's clock: the player's last action. */
let idleSince = 0;
let idleActs = -1;
let idleState: GameState | null = null;
/** The verb and item in hand at the idle clock's last look: a pick from the verb grid or the inventory is a click too (§4.3). */
let idleSel = '';

// ---- hooks the rooms fill -----------------------------------------------------------------

/**
 * Hooks through which the chapter-4 rooms hand in their own staging (filled
 * at import time, as `c3Hooks`). Every field is optional: without it the
 * shared code does the plain thing.
 */
export interface C4Hooks {
  /** The room's own part of `c4Enter`, last (after the shared part): the
   *  arrival staging from `arrival` (null after a switch, a load or a jump),
   *  the room's layer resets, placements and its own turn re-gives (§6.33). */
  enter: Partial<Record<string, (ctx: ScriptContext, arrival: C4Arrival | null) => Promise<void>>>;
  /** The room's own part of `c4Exit` (module variables, staging): never read
   *  `ctx.player` or the active member here (spec §9.9). */
  exit: Partial<Record<string, (ctx: ScriptContext) => Promise<void> | void>>;
  /** S13 row 2, per room: Wanda comes in with Seven on her head (up the
   *  ladder, through the door, through the front door) and ends at her spot.
   *  Without it she is simply placed at her spot (`placeWanda4`). */
  wandaEntrance: Partial<Record<string, (ctx: ScriptContext) => Promise<void>>>;
  /** S8 row 1, per room: Peanut has just come out (the bedroom: he walks out
   *  at the `underbed` entry). Runs before the first line. */
  planStage: Partial<Record<string, (ctx: ScriptContext) => Promise<void>>>;
  /** The kitchen's `stageKitchen` (§6.0): each of `speakers` (actor ids)
   *  outside x 340–940 walks to its parking spot (`moveMate`, no wait). The
   *  shared kitchen scenes (S8, S13, S14, S26) call it first. It returns
   *  when those walks are over; a scene awaits it only where a speaker must
   *  stand still (a close-up on him, the end of a scene that hands back control). */
  stageKitchen?: (ctx: ScriptContext, speakers: string[]) => Promise<void>;
  /** S1 row 8: the parcel hops once (the bedroom's `parcel` layer, 1.0 s). */
  parcelHop?: (ctx: ScriptContext) => Promise<void>;
  /** S25 row 2: where Peanut gallops to in this room, away from Seven at
   *  `from` (default: 200 px away, kept in the view and the walk area). */
  panicSpot?: Partial<Record<string, (ctx: ScriptContext, from: Vec2) => Vec2>>;
}

export const c4Hooks: C4Hooks = { enter: {}, exit: {}, wandaEntrance: {}, planStage: {}, panicSpot: {} };

// ---- casts and actors (spec §5.3, §5.4, §9.6) ---------------------------------------------

/**
 * The chapter's cast lists, per room (spec §9.6). Rooms add them through
 * `withC4Casts`. The party's sets load with every chapter-4 room, not at
 * boot (only their portraits are global, `C4_PORTRAITS`): loading them
 * globally doubled the boot time and the memory of a tab.
 */
export const C4_CAST: Record<'party' | 'bedroom' | 'underbed' | 'attic' | 'mousetown' | 'kitchen', SvgActorAsset[]> = {
  /** Every chapter-4 room: Peanut's rider sets and Seven's sets. */
  party: C4_PARTY_CAST,
  /** Tiny Grandpa in the parcel. */
  bedroom: GRANDPA_TINY_CAST,
  /** Big Peanut and Grandpa behind the teddy. */
  underbed: [...PEANUT_BIG_CAST, ...GRANDPA_UNDER_CAST],
  /** None of its own: Seven's sets are in `party`. */
  attic: [],
  /** The guard, the coach and the keeper. */
  mousetown: MOUSETOWN_CAST,
  /** Big Grandpa and Grandma with her headphones. */
  kitchen: [...GRANDPA_CAST, ...GRANDMA_PHONES_CAST],
};

/**
 * A chapter-4 room's assets: its own, chapter 2's (Wanda, Kit's phone poses,
 * `withC2Casts`), the party's sets and the room's chapter-4 cast. Use it in
 * an `assets` getter behind `c4Started`, so chapters 1–3 load what they did:
 *
 *   get assets() { return c4(engine.state) ? withC4Casts(OWN_ASSETS, 'bedroom') : …; }
 */
export function withC4Casts(assets: AssetManifest = {}, room: string): AssetManifest {
  const withC2 = withC2Casts(assets);
  const own = withC2.svgActors ?? [];
  const extra = [...C4_CAST.party, ...(C4_CAST[room as keyof typeof C4_CAST] ?? [])].filter((a) => !own.includes(a));
  return { ...withC2, svgActors: [...own, ...extra] };
}

/** Actors no chapter-4 room shows: always at `AWAY` (spec §2.0). */
const FORCE_AWAY = new Set(['mouse', 'seven', 'dad']);
/** Actors every chapter-4 room lists (at `AWAY` until placed). */
const C4_SHARED = ['numberseven', 'kitvoice', 'wandaclass', 'peanutvoice', 'micevoice'];
/** The state actors of §2.0 by room, at their spots (`c4Enter` places them by state). */
const C4_ROOM_ACTORS: Record<string, RoomActorPlacement[]> = {
  bedroom: [{ id: 'tinygrandpa', x: AWAY.x, y: AWAY.y }],
  underbed: [{ id: 'tinygrandpa', x: AWAY.x, y: AWAY.y }],
  kitchen: [{ id: 'grandpa', x: AWAY.x, y: AWAY.y }],
  mousetown: [
    { id: 'guard', x: 870, y: 400, facing: 'left' },
    { id: 'coach', x: 1000, y: 380, facing: 'left' },
    { id: 'keeper', x: 1190, y: 360, facing: 'left' },
  ],
};

/**
 * A chapter-4 room's actors: its own list, chapter 2's shared ones
 * (`withC2Actors`: Wanda and the voices), the shared chapter-4 ones
 * (`numberseven` as an NPC at `AWAY` until he joins, `kitvoice`,
 * `wandaclass`, …) and the room's state actors (tiny Grandpa, big Grandpa,
 * the Mouse Town mice). `mouse`, `seven` and `dad` stay in the list at
 * `AWAY` (spec §2.0). Use it in an `actors` getter behind `c4Started`:
 *
 *   get actors() { return c4(engine.state) ? withC4Actors(OWN, 'bedroom') : …; }
 */
export function withC4Actors(own: RoomActorPlacement[], room: string): RoomActorPlacement[] {
  const list = withC2Actors(own).map((a) => (FORCE_AWAY.has(a.id) ? { ...a, x: AWAY.x, y: AWAY.y } : a));
  const add = (a: RoomActorPlacement) => {
    if (!list.some((o) => o.id === a.id)) list.push(a);
  };
  for (const id of C4_SHARED) add({ id, x: AWAY.x, y: AWAY.y });
  for (const a of C4_ROOM_ACTORS[room] ?? []) add(a);
  return list;
}

/** The parking spots of §9.5 (feet): where scenes leave a member who is not
 *  active, clear of every hotspot another member needs (§9.9). */
export const C4_PARK: Record<string, Partial<Record<C4Char, Vec2>>> = {
  bedroom: { player: P(600, 440), peanut: P(330, 436), numberseven: P(500, 436) },
  underbed: { peanut: P(480, 410) },
  mousetown: { numberseven: P(940, 410) },
  kitchen: { player: P(525, 425), peanut: P(440, 436), numberseven: P(645, 440) },
};

/** A member's parking spot in a room (null: none). */
export const parkSpot = (room: string, id: string): Vec2 | null => C4_PARK[room]?.[id as C4Char] ?? null;

/**
 * Where Kit, once she is not the active member, hides a hotspot another
 * member needs, by the x of her feet (she is about 85 px wide, and taller
 * than the strip of floor is deep): their click would land on her and switch
 * back to her. `stepAside` sends her to her parking spot from there. Keep the
 * ranges in step with the rooms: an animal's new or moved hotspot belongs here.
 * The animals are small and hide next to nothing; only Peanut, back at the
 * wall, sits right in the mouse hole that Seven and Kit want to click.
 */
const IN_THE_WAY: Partial<Record<C4Char, Record<string, Array<[from: number, to: number, above?: number]>>>> = {
  player: {
    /** The gap under the bed and the mouse hole; the ladder and the door. */
    bedroom: [
      [60, 365],
      [780, 960],
    ],
    /** The party box, the pipe and the shiny spot; Grandma and Grandpa's chair. */
    kitchen: [
      [560, 770],
      [810, 1050],
    ],
  },
  peanut: {
    /** The mouse hole (his own walk to it ends at 308, 352). */
    bedroom: [[230, 350, 400]],
  },
};

/** Under the leaf in the kitchen (spec §4.4: Peanut is "under the leaf" within 36 px). */
export const UNDER: Vec2 = P(690, 372);

// ---- the lines c4.ts says (spec §1, §2.0, §3, §5.5, §6) ------------------------------------

/** Lines of the shared code, and the reused ones of chapters 1–3 (byte for
 *  byte). Rooms may use them too. */
export const C4_LINES = {
  // reused (ch1–ch3)
  TOOT: t('Toot!', 'Töröö!'),
  TOOT_Q: t('Toot?', 'Töröö?'),
  SQUEAK: t('Squeak!', 'Piep!'),
  ZZZ: t('Zzz…', 'Zzz …'),
  TOOOOT: t('TOOOOOOOOT!', 'TÖRÖÖÖÖÖÖÖ!'),
  SORRY_LATE: t("Sorry, I'm late!", 'Entschuldigung, dass ich zu spät komme!'),
  THATS_OK: t("That's OK.", 'Schon in Ordnung.'),
  TEN_MINUTES: t('Ten minutes later…', 'Zehn Minuten später …'),
  // the seam and the opening (§1.3, §6.1)
  WINDOW_NOW: t('Shhh! … Chapter four? … OK. NOW!', 'Pssst! … Kapitel vier? … Okay. JETZT!'),
  TITLE: t('JUST ADD WATER!\nChapter 4: A Very Small Grandpa', 'Kapitel 4: Ein sehr kleiner Opa'),
  MONDAY: t("Monday. Four o'clock.", 'Montag. Vier Uhr.'),
  PARCEL_INDIA: t('A parcel! From India!', 'Ein Paket! Aus Indien!'),
  PARCEL_HOLES: t("From Grandpa! … And it's got HOLES!", 'Von Opa! … Und es hat LÖCHER!'),
  /** The roof's nudge (the roof developer's ambient, §1.3). */
  ROOF_NUDGE: t('Brrr. Rain. … In, Kit. The window!', 'Brrr. Regen. … Rein, Kit. Das Fenster!'),
  /** Wanda, asked about under the bed or Mouse Town (§1.6.8). */
  TOO_BIG: t("I'm too big. Seven is the mouse in our family.", 'Ich bin zu groß. Sieben ist die Maus in unserer Familie.'),
};

/** The tutorial's lines and toasts (spec §1.6.3, T0–T4) and the switch-in gag. */
export const TUTOR = {
  /** T0 (S4, the bedroom): Peanut, behind Kit's back. */
  T0: t('Toot! (Psst! Up there! Click on MY picture!)', 'Töröö! (Pssst! Da oben! Klick auf MEIN Bild!)'),
  T0_TOAST: t("Click on Peanut's picture (top left). Then YOU are Peanut!", 'Klick oben links auf Peanuts Bild. Dann bist DU Peanut!'),
  /** T0a: the rest of the turn `c4Switch` if Kit is still active (`once:c4SwitchNudge`). */
  T0A: t('Toot? (Hello? … MY picture! Up there!)', 'Töröö? (Hallo? … MEIN Bild! Da oben!)'),
  /** T1: the first switch to Peanut (`once:c4Switched`, by `c4Hello`). */
  T1: t('You are Peanut now.', 'Jetzt bist du Peanut.'),
  /** T2: the rest of the turn `c4Light` if Peanut is still active (the underbed). */
  T2_TOAST: t("Click on Kit's picture. Kit can help!", 'Klick auf Kits Bild. Kit kann helfen!'),
  /** T2: the first switch back to Kit (`once:c4HelloKit`, by `c4Hello`). */
  T2_BACK: t('You are Kit again.', 'Jetzt bist du wieder Kit.'),
  /** T3: after Mum's call under the bed (`once:c4GiveTip`). */
  T3: t('Kit needs her phone. Click "Give", the phone, then Kit!', 'Kit braucht ihr Handy. Klick auf „Gib“, das Handy, dann auf Kit!'),
  /** T4: Seven joins (S13, its last row). */
  T4: t(
    'Number Seven is in your team! Here he is number THREE: press 3, or click on his picture.',
    'Nummer Sieben ist in deinem Team! Hier ist er Nummer DREI: Drück 3 oder klick auf sein Bild.'
  ),
  /** T4: the first switch to Seven (`once:c4HelloSeven`, by `c4Hello`). */
  T4_HELLO: t('You are Number Seven now.', 'Jetzt bist du Nummer Sieben.'),
};

/** The switch-in lines: the first switch to a member parked 60 s or more (once per member and room visit). */
const SWITCH_IN: Record<C4Char, string> = {
  player: t('At LAST! My turn!', 'ENDLICH! Ich bin dran!'),
  peanut: t("Toot?! (I'm awake! I'm AWAKE!)", 'Töröö?! (Ich bin wach! Ich bin WACH!)'),
  numberseven: t("Squeak! (I'm here! I'm NOT eating cheese.)", 'Piep! (Ich bin da! Ich esse KEINEN Käse.)'),
};

/** The switch lines (§1.6.9): the active member names who acts and the key. */
export const SWITCH_LINES: Record<C4Char, Partial<Record<C4Char, string>>> = {
  player: {
    peanut: t('Peanut can do it! Press 2.', 'Peanut kann das! Drück 2.'),
    numberseven: t('The mouse can do it! Press 3.', 'Die Maus kann das! Drück 3.'),
  },
  peanut: {
    player: t('Toot! (Kit can do it! Press 1.)', 'Töröö! (Kit kann das! Drück 1.)'),
    numberseven: t('Toot! (The mouse can do it! Press 3.)', 'Töröö! (Die Maus kann das! Drück 3.)'),
  },
  numberseven: {
    player: t('Squeak! (Kit can do it! Press 1.)', 'Piep! (Kit kann das! Drück 1.)'),
    peanut: t('Squeak! (Peanut can do it! Press 2.)', 'Piep! (Peanut kann das! Drück 2.)'),
  },
};

/**
 * An animal's answer when Kit asks it "what now?" and Kit herself acts (a
 * decision: the spec has no thought for an animal on Kit's rows, and the
 * switch line "Kit can do it! Press 1." would tell the child, who is Kit
 * already, to press 1).
 */
export const YOU_CAN_KIT: Record<'peanut' | 'numberseven', string> = {
  peanut: t('Toot! (YOU can do it, Kit!)', 'Töröö! (DU kannst das, Kit!)'),
  numberseven: t('Squeak! (YOU can do it, Kit!)', 'Piep! (DU kannst das, Kit!)'),
};

/** The eleven "next" toasts (§1.6.9): who acts next, in the room that member is in. Fixed strings, never joined. */
export const NEXT_TOASTS: Record<C4Char, Record<string, string>> = {
  player: {
    bedroom: t('Next: Kit, in her room', 'Als Nächstes: Kit, in ihrem Zimmer'),
    attic: t('Next: Kit, in the attic', 'Als Nächstes: Kit, auf dem Dachboden'),
    kitchen: t('Next: Kit, in the kitchen', 'Als Nächstes: Kit, in der Küche'),
  },
  peanut: {
    bedroom: t("Next: Peanut, in Kit's room", 'Als Nächstes: Peanut, in Kits Zimmer'),
    underbed: t('Next: Peanut, under the bed', 'Als Nächstes: Peanut, unter dem Bett'),
    kitchen: t('Next: Peanut, in the kitchen', 'Als Nächstes: Peanut, in der Küche'),
  },
  numberseven: {
    bedroom: t("Next: Seven, in Kit's room", 'Als Nächstes: Sieben, in Kits Zimmer'),
    underbed: t('Next: Seven, under the bed', 'Als Nächstes: Sieben, unter dem Bett'),
    attic: t('Next: Seven, in the attic', 'Als Nächstes: Sieben, auf dem Dachboden'),
    mousetown: t('Next: Seven, in Mouse Town', 'Als Nächstes: Sieben, in der Mäusestadt'),
    kitchen: t('Next: Seven, in the kitchen', 'Als Nächstes: Sieben, in der Küche'),
  },
};
/** The "next" toast when the active member is the one who acts. */
export const NEXT_YOU = t('Next: YOU!', 'Als Nächstes: DU!');

// ---- speakers (spec §1.6.5, §1.6.7, §5.4, §6.0) -------------------------------------------

/** How far inside the camera's view a speaker's feet must be to count as on screen. */
const VIEW_EDGE = 50;
/** The longest camera glide `say4` makes to bring a speaker into view (spec §6.0: ≤ 1.0 s). */
const GLIDE_MS = 800;

/** Whether actor `id` stands inside the camera's view (by `VIEW_EDGE`). */
export function inView(ctx: ScriptContext, id: string): boolean {
  if (!placed(ctx, id)) return false;
  const v = ctx.scene.cameras.main.worldView;
  const x = ctx.actor(id).x;
  return x >= v.x + VIEW_EDGE && x <= v.right - VIEW_EDGE;
}

/**
 * Every chapter-4 scene line (spec §6.0): `actor` says `line`, on screen. If
 * the speaker stands outside the camera's view (the scrolling rooms), the
 * camera glides until it is in view first (≤ 1 s; nobody walks): to show the
 * active member too if both fit, else the speaker. A speaker not in the room
 * (or at `AWAY`) says nothing (a dev build warns): scenes are written so that
 * never happens.
 */
export async function say4(ctx: ScriptContext, actor: string, line: string): Promise<void> {
  if (!hasActor(ctx, actor)) {
    if (import.meta.env.DEV) console.warn(`say4: "${actor}" is not in ${ctx.state.currentRoom}: ${line}`);
    return;
  }
  if (actor === 'wanda') await wandaSettled();
  const a = ctx.actor(actor);
  if (a.x <= -100) {
    if (import.meta.env.DEV) console.warn(`say4: "${actor}" stands at AWAY in ${ctx.state.currentRoom}: ${line}`);
    return;
  }
  if (!inView(ctx, actor)) {
    const cam = ctx.scene.cameras.main;
    const px = hasActor(ctx, ctx.state.activeChar) ? ctx.player.x : a.x;
    const both = Math.abs(px - a.x) <= cam.worldView.width - 2 * VIEW_EDGE;
    await ctx.panCamera(both ? (px + a.x) / 2 : a.x, undefined, GLIDE_MS);
  }
  await ctx.say(actor, line);
}

/** Where `id`'s own lines appear (the bottom of the text): just above the head (as chapter 2's). */
function lineBottom(ctx: ScriptContext, id: string): number {
  const a = ctx.actor(id);
  const headroom = a.def.headroom ?? 0;
  return a.y - (a.sprite.displayHeight - headroom * a.sprite.scaleY);
}

/** A voice says `line` at `at` (its feet), on screen, and goes back to `AWAY`
 *  (a voice missing in the room says nothing; a dev build warns, as `say4`). */
export async function voiceAt(ctx: ScriptContext, voice: string, at: Vec2, line: string): Promise<void> {
  if (!hasActor(ctx, voice)) {
    if (import.meta.env.DEV) console.warn(`voiceAt: "${voice}" is not in ${ctx.state.currentRoom}: ${line}`);
    return;
  }
  ctx.place(voice, at.x, at.y);
  try {
    await say4(ctx, voice, line);
  } finally {
    if (hasActor(ctx, voice)) ctx.place(voice, AWAY.x, AWAY.y);
  }
}

/** A voice whose line should sit right above `holder`'s head: its feet there (a voice's blank frame is 120 px). */
export function aboveHead(ctx: ScriptContext, holder: string, voice: string): Vec2 {
  const h = ctx.actor(holder);
  return P(h.x, lineBottom(ctx, holder) + 120 * ctx.actor(voice).sprite.scaleY);
}

/**
 * Kit says `line` (R2), never through `ctx.playerSay`:
 * 1. Kit is in this room → she says it (`say4`);
 * 2. this room is `underbed` and Kit is in the bedroom → Kit's giant eye: the
 *    voice `kitvoice` at (110, 300);
 * 3. this room is `mousetown` and Kit is in the attic → through the
 *    floorboards: `kitvoice` at y 40 above the active mouse's x;
 * 4. else the line is not said (no throw): only hint lines may come here.
 * Returns whether the line was said.
 */
export async function kitSay(ctx: ScriptContext, line: string): Promise<boolean> {
  const s = ctx.state;
  const kitRoom = charRoom(s, KIT);
  if (kitRoom === s.currentRoom && hasActor(ctx, KIT)) {
    if (aside) await aside; // she stands still first
    await say4(ctx, KIT, line);
    return true;
  }
  if (s.currentRoom === 'underbed' && kitRoom === 'bedroom') {
    await voiceAt(ctx, 'kitvoice', P(110, 300), line);
    return true;
  }
  if (s.currentRoom === 'mousetown' && kitRoom === 'attic') {
    const x = hasActor(ctx, s.activeChar) ? ctx.player.x : 720;
    await voiceAt(ctx, 'kitvoice', P(x, 40), line);
    return true;
  }
  return false;
}

/** The sounds an animal line must start with (spec §1.6.5). */
const ANIMAL_SOUNDS = ['Toot', 'TOOT', 'TOOO', 'Tooo', '… Toot', 'Squeak', 'SQUEAK', 'Zzz', 'A-a-a'];

/** Dev builds: an animal line that does not start with its sound is a bug (§1.6.5). */
export function checkAnimal(who: string, line: string): void {
  if (import.meta.env.DEV && !ANIMAL_SOUNDS.some((p) => line.startsWith(p))) {
    throw new Error(`${who}: an animal line must start with its sound ("Toot! (…)", "Squeak! (…)"): ${line}`);
  }
}

/** Is actor `id` in this room, and does its set have `pose` (from the front or the side)? */
export function poseExists(ctx: ScriptContext, id: string, pose: string): boolean {
  if (!hasActor(ctx, id)) return false;
  const set = ctx.actor(id).def.textureSet;
  return ctx.scene.anims.exists(`${set}-${pose}-front`) || ctx.scene.anims.exists(`${set}-${pose}-side`);
}

/** Play a pose on an actor for a line, if its set has it (a missing pose keeps normal posing). */
export async function poseIf(ctx: ScriptContext, id: string, pose: string | undefined): Promise<boolean> {
  if (!pose || !poseExists(ctx, id, pose)) return false;
  await ctx.animate(id, pose);
  return true;
}

/**
 * Peanut says `line` ("Toot! (…)": dev builds throw on anything else, §1.6.5),
 * with `pose` if his set has it. On Kit's head (until `c4PeanutFree`, and
 * during S4 until the hop) through `peanutonkit` at Kit's feet — kept there
 * while `c4Stage.hopPending`; else as the party actor `peanut` (`say4`).
 * Nothing is said where he is not.
 */
export async function peanutSay4(ctx: ScriptContext, line: string, pose?: string): Promise<void> {
  checkAnimal('peanutSay4', line);
  const s = ctx.state;
  if (!on(s, 'c4PeanutFree') || c4Stage.hopPending) {
    if (!hasActor(ctx, 'peanutonkit') || !memberHere(s, KIT) || !hasActor(ctx, KIT)) return;
    const k = ctx.actor(KIT);
    ctx.place('peanutonkit', k.x, k.y + 1, 'down');
    const posed = await poseIf(ctx, 'peanutonkit', pose);
    await say4(ctx, 'peanutonkit', line);
    if (posed) await ctx.animate('peanutonkit', null);
    if (!c4Stage.hopPending) ctx.place('peanutonkit', AWAY.x, AWAY.y);
    return;
  }
  if (!memberHere(s, PEANUT) || !hasActor(ctx, PEANUT)) {
    if (import.meta.env.DEV) console.warn(`peanutSay4: Peanut is not in ${s.currentRoom}: ${line}`);
    return;
  }
  const posed = await poseIf(ctx, PEANUT, pose);
  await say4(ctx, PEANUT, line);
  zzzQuietAt = ctx.gameTime;
  if (posed) await ctx.animate(PEANUT, null);
}

/**
 * Number Seven says `line` ("Squeak! (…)": dev builds throw on anything else).
 * From `c4SevenFree` on as the party actor `numberseven` (`say4`); before,
 * from Wanda's head through chapter 2's `sevenSay` and its `seven` voice
 * (spec §5.4).
 */
export async function sevenSay4(ctx: ScriptContext, line: string, pose?: string): Promise<void> {
  checkAnimal('sevenSay4', line);
  const s = ctx.state;
  if (!on(s, 'c4SevenFree') || c4Stage.sevenOnWanda) {
    if (hasActor(ctx, 'seven') && placed(ctx, 'wanda')) await sevenSay(ctx, line);
    return;
  }
  if (!memberHere(s, SEVEN) || !hasActor(ctx, SEVEN)) {
    if (import.meta.env.DEV) console.warn(`sevenSay4: Seven is not in ${s.currentRoom}: ${line}`);
    return;
  }
  const posed = await poseIf(ctx, SEVEN, pose);
  await say4(ctx, SEVEN, line);
  if (posed) await ctx.animate(SEVEN, null);
}

/** A line of the active member's own voice (a per-character table's string, R4). */
export async function activeSays(ctx: ScriptContext, line: string): Promise<void> {
  const id = ctx.state.activeChar;
  if (id === PEANUT) return peanutSay4(ctx, line);
  if (id === SEVEN) return sevenSay4(ctx, line);
  await say4(ctx, id, line);
}

/** Who says tiny (or big) Grandpa's lines now (spec §5.4), and where a voice stands; null: nobody here can. */
export function grandpaSpeaker(ctx: ScriptContext): { actor: string; at?: Vec2 } | null {
  const s = ctx.state;
  const room = s.currentRoom;
  if (on(s, 'c4Grown')) return hasActor(ctx, 'grandpa') && placed(ctx, 'grandpa') ? { actor: 'grandpa' } : null;
  if (!on(s, 'c4ParcelOpen')) return room === 'bedroom' ? { actor: 'grandpavoice', at: P(500, 236) } : null;
  if (!on(s, 'c4GrandpaLost')) return placed(ctx, 'tinygrandpa') ? { actor: 'tinygrandpa' } : room === 'bedroom' ? { actor: 'grandpavoice', at: P(500, 236) } : null;
  if (!on(s, 'c4GrandpaFound')) {
    if (room === 'underbed' && placed(ctx, 'tinygrandpa')) return { actor: 'tinygrandpa' };
    if (room === 'bedroom') return { actor: 'grandpavoice', at: P(120, 384) };
    return null;
  }
  // Found: on Peanut's back, wherever Peanut is in this room.
  if (!memberHere(s, PEANUT) || !hasActor(ctx, PEANUT) || !hasActor(ctx, 'grandpavoice')) return null;
  return { actor: 'grandpavoice', at: aboveHead(ctx, PEANUT, 'grandpavoice') };
}

/**
 * Grandpa says `line` (spec §5.4's table): the voice `grandpavoice` at the
 * parcel before it is open; `tinygrandpa` in the parcel and behind the teddy;
 * the voice at the gap (120, 384) while he is lost and the bedroom is shown;
 * the voice right above Peanut's head while he rides Peanut (a decision: the
 * spec's "Peanut's y − 40 / − 150" put the text far above the small Peanut,
 * so the voice stands where the line sits just over the rider, as chapter 2's
 * `sevenSay` does); big `grandpa` from F1 on. Returns whether it was said.
 */
export async function grandpaSay(ctx: ScriptContext, line: string): Promise<boolean> {
  const sp = grandpaSpeaker(ctx);
  if (!sp) {
    if (import.meta.env.DEV) console.warn(`grandpaSay: nobody can say it in ${ctx.state.currentRoom}: ${line}`);
    return false;
  }
  if (sp.at) await voiceAt(ctx, sp.actor, sp.at, line);
  else await say4(ctx, sp.actor, line);
  return true;
}

/**
 * Walk (or, with `opts.ms`, tween) a member who is not active, then store its
 * spot and facing in `state.chars` (spec §6.0): the engine stores a position
 * only for the active member, so a save, a load or a room change would put a
 * scripted walk back. Nothing happens for a member who is not in this room
 * (R3). `opts.pose` plays during the move (if the set has it). Awaits the
 * move; start it with `void` for the "no wait" rows.
 */
export async function moveMate(ctx: ScriptContext, id: string, to: Vec2, facing?: Facing, opts: { ms?: number; pose?: string } = {}): Promise<void> {
  const s = ctx.state;
  if (!memberHere(s, id) || !hasActor(ctx, id)) return;
  const a = ctx.actor(id);
  const posed = await poseIf(ctx, id, opts.pose);
  if (opts.ms) {
    if (to.x !== a.x) ctx.face(id, to.x < a.x ? 'left' : 'right');
    await ctx.tween(a.sprite, { x: to.x, y: to.y }, opts.ms);
    if (a.sprite.active) a.setPosition(to.x, to.y);
  } else {
    await ctx.walkTo(id, to.x, to.y);
  }
  if (posed && a.sprite.active) await ctx.animate(id, null);
  if (facing && a.sprite.active) ctx.face(id, facing);
  // The room may have changed meanwhile (a jump): store only where it walked.
  if (s.chars[id] && s.chars[id].room === s.currentRoom && a.sprite.active) {
    s.chars[id].pos = P(a.x, a.y);
    s.chars[id].facing = a.facing;
  }
}

/**
 * Peanut is under the leaf (spec §4.4): in the kitchen, his feet within 36 px
 * of `UNDER` (690, 372) — the live actor whenever he is in this room, else
 * his stored position. The flag `c4UnderLeaf` mirrors it (`c4Enter`, the
 * kitchen's `underLeafPoll`).
 */
export function peanutUnderLeaf(ctx: ScriptContext): boolean {
  const s = ctx.state;
  if (charRoom(s, PEANUT) !== 'kitchen') return false;
  const p = memberPos(ctx, PEANUT);
  return !!p && Math.hypot(p.x - UNDER.x, p.y - UNDER.y) <= 36;
}

/**
 * The row's easy line (R5), in easy mode only: Kit says it (`kitSay`) while
 * she is active; while Peanut or Seven is active it is shown as a toast (the
 * animals don't speak English). `row` defaults to the current row (§4.3).
 * (The spec's `ctx.toast(line, 7000)`: the engine's toast has no duration;
 * it stays for the learners' reading time.)
 */
export async function easy4(ctx: ScriptContext, row = c4Row(ctx.state)): Promise<void> {
  if (!ctx.easyMode) return;
  const line = easyLine(ctx.state, row);
  if (!line) return;
  if (ctx.state.activeChar === KIT) await kitSay(ctx, line);
  else c4Toast(ctx, line, row);
}

/** The step of §4.2 each hint row of §4.3 belongs to (its "Hints:" line). */
const ROW_STEP: Record<string, number> = {
  R1: 1, R2: 1, R3: 2, R4: 2, R5: 3, R6: 4, R7: 4, R8: 5, R9: 5, R10: 6, R11: 6, R12: 7, R13: 7, R14: 8, R15: 9, R16: 9,
  R17: 10, R18: 11, R19: 12, R20: 12, R21: 12, R22: 13, R23: 13, R24: 14, R25: 14, R26: 15, R27: 15, R28: 15, R29: 15, R30: 16, R31: 16,
};

/**
 * §4.3 "Wrong tries end with the easy line" (easy mode only): after a wrong
 * try of the steps `steps` (§4.2), the row's easy line (`easy4`), when the
 * row a question would get now (`c4Row`) belongs to one of them.
 */
export async function wrongEasy4(ctx: ScriptContext, ...steps: number[]): Promise<void> {
  if (!ctx.easyMode) return;
  const row = c4Row(ctx.state);
  if (steps.includes(ROW_STEP[row.id] ?? 0)) await easy4(ctx, row);
}

/** A wrong try of `steps` as a script: the active member says `line`, then `wrongEasy4`. */
export function wrong4(line: string, ...steps: number[]): Script {
  return async (ctx) => {
    await activeSays(ctx, line);
    await wrongEasy4(ctx, ...steps);
  };
}

/**
 * A toast that waits for the one on screen (the engine shows one at a time):
 * shown now if it may take its place (`toastFree`), else queued and shown by
 * the `c4Hello` ambient once it may. `row`: the hint row of an easy line.
 */
export function c4Toast(ctx: ScriptContext, text: string, row?: C4Row): void {
  if (!toastQueue.length && toastFree(ctx)) showToast(ctx, text, row);
  else toastQueue.push({ text, active: ctx.state.activeChar, state: ctx.state, row });
}

/**
 * Whether the next toast may take the place of the one on screen: once that
 * one has had the shortest time a toast stays up (a long one stays longer,
 * `engine.toastTime`, but only while no other waits: the next would come too
 * late), and at once after a switch (a tip for the member before: "Click on
 * Peanut's picture" is out of date the moment the player does).
 */
const toastFree = (ctx: ScriptContext): boolean => ctx.gameTime >= toastFreeAt || toastFor !== ctx.state.activeChar;

function showToast(ctx: ScriptContext, text: string, row?: C4Row): void {
  ctx.toast(text);
  easyUp = row ? { text, row } : null;
  toastFreeAt = ctx.gameTime + engine.toastMin + 400;
  toastFor = ctx.state.activeChar;
}

/** Member `id` holds `item` (no `chars` entry is made for a non-member, as `state.hasItem` would). */
export function holds(s: GameState, item: string, id: string): boolean {
  return s.party.includes(id) && !!s.chars[id]?.inventory.includes(item);
}

// ---- Wanda (spec §1.6.8, R6) ---------------------------------------------------------------

/** Kit's feet: her live actor if she is in this room, else her stored position (never the active actor). */
export function kitPos(ctx: ScriptContext): Vec2 | null {
  return memberPos(ctx, KIT);
}

/**
 * Wanda's kitchen spot (§1.6.8): inside x 370–910, which every camera
 * position of the 1280 px kitchen shows with `inView`'s 50 px edge (scroll
 * 0…320), so the scenes that wait for her in the picture start anywhere.
 */
export const WANDA_KITCHEN: Vec2 = P(390, 414);

/**
 * Wanda's spot in `room` (§1.6.8), or null: she is not there before
 * `c4SevenFree`, nor where Kit is not, nor under the bed or in Mouse Town.
 * In the bedroom her spot moves aside when Kit (`kit`, her feet) stands
 * within 80 px of it.
 */
export function wandaSpot4(s: GameState, room: string, kit: Vec2 | null = s.chars[KIT]?.pos ?? null): Vec2 | null {
  if (!on(s, 'c4SevenFree') || charRoom(s, KIT) !== room) return null;
  if (room === 'bedroom') return kit && Math.abs(kit.x - 560) <= 80 ? P(660, 425) : P(560, 420);
  if (room === 'attic') return P(640, 410);
  if (room === 'kitchen') return WANDA_KITCHEN;
  return null;
}

/** Put Wanda on her spot in this room (or `AWAY`), by Kit's room and position (R6): in `c4Enter`. */
export function placeWanda4(ctx: ScriptContext): void {
  if (!hasActor(ctx, 'wanda')) return;
  const follows = takeFollow(ctx);
  const room = ctx.state.currentRoom;
  const kit = kitPos(ctx);
  const spot = wandaSpot4(ctx.state, room, kit);
  if (!spot) {
    ctx.place('wanda', AWAY.x, AWAY.y);
    return;
  }
  const facing = (): Facing => (room === 'bedroom' && kit ? ((kitPos(ctx) ?? kit).x < spot.x ? 'left' : 'right') : 'right');
  if (follows) wandaComesIn(ctx, spot, facing);
  else ctx.place('wanda', spot.x, spot.y, facing());
}

/** Wanda is in the picture, in Kit's room (R6). */
export function wandaInView4(ctx: ScriptContext): boolean {
  return memberHere(ctx.state, KIT) && inView(ctx, 'wanda');
}

/** Kit's x for chapter 2's `wandaSay` while chapter 4 runs (her actor, not the active one's). */
export function c4KitX(ctx: ScriptContext): number {
  return kitPos(ctx)?.x ?? ctx.player.x;
}

// ---- the hint rows (spec §4.3, §1.6.9) -----------------------------------------------------

/** WHO acts in a row: a member, or "the active one". */
export type C4Who = C4Char | 'active';

/** A row's text: one line, or a line by state (where somebody is, who holds
 *  what). Read it through `helperFor` and `easyLine`, never directly. */
export type C4RowText = string | ((s: GameState) => string);
const rowText = (s: GameState, line: C4RowText): string => (typeof line === 'function' ? line(s) : line);

/** One row of `C4_ROWS` (spec §4.3). */
export interface C4Row {
  /** 'R1' … 'R33'; 'ALL' when every row is met. */
  id: string;
  /** Open while: the flags of the row's own step and its closing flag unset (a full predicate). */
  open: (s: GameState) => boolean;
  who: (s: GameState) => C4Who;
  /** Said by a person: Wanda, Grandpa on Peanut, Grandma, or Kit as the channel. */
  helper: C4RowText;
  /** In the WHO's own voice (for "the active one", per member). */
  thought: Partial<Record<C4Char, string>>;
  /** Kit says it in easy mode; a toast while an animal is active (R5). */
  easy?: C4RowText;
  /** The helper line in Kit's mouth, where `helper` names her (`helperFor`). */
  kit?: string;
  /** The helper line in Grandpa's mouth, where `helper` names him (`helperFor`). */
  grandpa?: string;
}

const K = (): C4Who => KIT;
const PN = (): C4Who => PEANUT;
const S7 = (): C4Who => SEVEN;
const ACT = (): C4Who => 'active';
const not = (k: string) => (s: GameState) => !on(s, k);
const all =
  (...ps: Array<(s: GameState) => boolean>) =>
  (s: GameState) =>
    ps.every((p) => p(s));
const f = (k: string) => (s: GameState) => on(s, k);

const R14_EASY: Record<string, string> = {
  bedroom: t('Seven: into the mouse hole. At the gate, squeak THREE times!', 'Sieben: ins Mauseloch. Am Stadiontor DREIMAL piepen!'),
  attic: t('Seven: go to the mouse town. At the gate, squeak THREE times!', 'Sieben: Geh in die Mäusestadt. Am Stadiontor DREIMAL piepen!'),
  mousetown: t('Seven: at the gate, squeak THREE times!', 'Sieben: Am Stadiontor DREIMAL piepen!'),
};
/** Kit is up in the attic, where Peanut can't follow her (R9, R10). */
const kitUp = (s: GameState): boolean => charRoom(s, KIT) === 'attic';
const R17_EASY = t('Seven: talk to the coach.', 'Sieben: Rede mit dem Trainer.');
const R33_HELPER = t('Hooray! Grandpa is big again!', 'Hurra! Opa ist wieder groß!');
const R33_THOUGHT: Partial<Record<C4Char, string>> = { player: R33_HELPER, peanut: t('Toot! (Hooray!)', 'Töröö! (Hurra!)'), numberseven: t('Squeak! (Hooray!)', 'Piep! (Hurra!)') };
const R13_LINE = t('Wanda is coming. With Number Seven!', 'Wanda kommt. Mit Nummer Sieben!');
const R32_LINE = t('Grandpa is big again! And… a present?', 'Opa ist wieder groß! Und … ein Geschenk?');
const R33_GRANDPA = t("Hooray! I'm big again!", 'Hurra! Ich bin wieder groß!');

/** Spec §4.3's table, in its order (the order is the priority). */
export const C4_ROWS: C4Row[] = [
  {
    id: 'R1',
    open: not('c4ParcelOpen'),
    who: K,
    helper: t('A parcel from Grandpa! Open it, Kit!', 'Ein Paket von Opa! Mach es auf, Kit!'),
    thought: { player: t("A parcel with holes… Let's open it!", 'Ein Paket mit Löchern … Machen wir es auf!') },
    easy: t('Kit: click "Open", then the parcel.', 'Kit: Klick auf „Öffne“, dann auf das Paket.'),
  },
  {
    id: 'R2',
    open: all(f('c4ParcelOpen'), not('c4GrandpaLost')),
    who: K,
    helper: t('Grandpa is TINY! Talk to him, Kit!', 'Opa ist WINZIG! Rede mit ihm, Kit!'),
    thought: { player: t('Grandpa. In a parcel. Tiny!', 'Opa. In einem Paket. Winzig!') },
  },
  {
    id: 'R3',
    open: all(f('c4GrandpaLost'), not('c4PeanutFree')),
    who: K,
    helper: t('Peanut is small. HE can go under the bed!', 'Peanut ist klein. ER kann unter das Bett!'),
    thought: { player: t('My arm is too short. But Peanut is small…', 'Mein Arm ist zu kurz. Aber Peanut ist klein …') },
    easy: t('Kit: use Peanut with the bed.', 'Kit: Benutze Peanut mit dem Bett.'),
  },
  {
    // Open again once the lamp shines while Peanut is out: the teddy is under the bed, not in Kit's room.
    id: 'R4',
    open: (s) => on(s, 'c4PeanutFree') && (!on(s, 'once:c4Under') || (on(s, 'c4Lamp') && !on(s, 'c4GrandpaFound') && charRoom(s, PEANUT) !== 'underbed')),
    who: PN,
    helper: t('Peanut, go UNDER the bed!', 'Peanut, geh UNTER das Bett!'),
    thought: { peanut: t('Toot? (Under the bed. Grandpa!)', 'Töröö? (Unter das Bett. Opa!)') },
    easy: t('Peanut: click on the dark gap under the bed.', 'Peanut: Klick auf den dunklen Spalt unter dem Bett.'),
  },
  {
    id: 'R5',
    open: all(f('c4GrandpaLost'), not('c4Lamp')),
    who: K,
    helper: t("It's dark under the bed. Kit has got a lamp!", 'Unter dem Bett ist es dunkel. Kit hat eine Lampe!'),
    grandpa: t("It's dark here! Kit, you have got a lamp!", 'Hier ist es dunkel! Kit, du hast eine Lampe!'),
    thought: { player: t('Dark under the bed… My elephant lamp!', 'Dunkel unter dem Bett … Meine Elefantenlampe!') },
    easy: t('Kit: pick up the lamp. Use it with the bed.', 'Kit: Nimm die Lampe. Benutze sie mit dem Bett.'),
  },
  {
    id: 'R6',
    open: all(f('c4PeanutFree'), f('c4Lamp'), not('c4GrandpaFound')),
    who: PN,
    helper: t('BEHIND something BLUE and SOFT, Peanut!', 'HINTER etwas BLAUEM und WEICHEM, Peanut!'),
    thought: { peanut: t('Toot. (Blue AND soft. Hmm…)', 'Töröö. (Blau UND weich. Hm …)') },
    easy: t('Peanut: the BLUE TEDDY! Look BEHIND it!', 'Peanut: der BLAUE TEDDY! Schau DAHINTER!'),
  },
  {
    // Peanut's only while Kit is in her room: out there without her, his next
    // step is the phone back under the bed (R8), and the two rows would send
    // him in and out for ever.
    id: 'R7',
    open: all(f('c4GrandpaFound'), not('c4PlanKnown')),
    who: (s) => (charRoom(s, PEANUT) === 'underbed' && charRoom(s, KIT) === 'bedroom' ? PEANUT : KIT),
    helper: t('Peanut and Grandpa: out to Kit!', 'Peanut und Opa: raus zu Kit!'),
    kit: t('Peanut! Grandpa! Come out to me!', 'Peanut! Opa! Kommt raus zu mir!'),
    grandpa: t('Peanut! Out to Kit! Go, go, go!', 'Peanut! Raus zu Kit! Los, los, los!'),
    thought: {
      peanut: t('Toot! (Out! To Kit!)', 'Töröö! (Raus! Zu Kit!)'),
      player: t('Grandpa is on Peanut! I want to see him!', 'Opa sitzt auf Peanut! Ich will ihn sehen!'),
    },
    easy: t("Bring Kit and Peanut together. In Kit's room!", 'Bring Kit und Peanut zusammen. In Kits Zimmer!'),
  },
  {
    id: 'R8',
    open: all(f('c4PeanutFree'), f('c4Lamp'), not('c4PhoneFound')),
    who: PN,
    helper: t("Kit's phone is under the bed too. Peanut can get it!", 'Kits Handy ist auch unter dem Bett. Peanut kann es holen!'),
    kit: t('My phone is under the bed too. Peanut can get it!', 'Mein Handy ist auch unter dem Bett. Peanut kann es holen!'),
    thought: { peanut: t("Toot. (Kit's phone. Under the bed!)", 'Töröö. (Kits Handy. Unter dem Bett!)') },
    easy: t('Peanut: pick up the phone under the bed.', 'Peanut: Nimm das Handy unter dem Bett.'),
  },
  {
    // Kit up in the attic: Peanut can't climb the ladder, so it is her turn to
    // come down; not before she has read the sign (her own steps up there first).
    id: 'R9',
    open: (s) => holds(s, 'phone', PEANUT) && (!kitUp(s) || on(s, 'c4SignRead')),
    who: (s) => (kitUp(s) ? KIT : PEANUT),
    helper: t("Peanut has got Kit's phone. Give it to Kit!", 'Peanut hat Kits Handy. Gib es Kit!'),
    kit: t('Peanut has got my phone. Give it to me, Peanut!', 'Peanut hat mein Handy. Gib es mir, Peanut!'),
    thought: {
      peanut: t('Toot! (The phone! For Kit!)', 'Töröö! (Das Handy! Für Kit!)'),
      player: t('Peanut has got my phone. DOWN the ladder!', 'Peanut hat mein Handy. Die Leiter RUNTER!'),
    },
    easy: (s) =>
      kitUp(s)
        ? t('Kit: down the ladder, to Peanut.', 'Kit: die Leiter runter, zu Peanut.')
        : t('Peanut: click "Give", the phone, then Kit.', 'Peanut: Klick auf „Gib“, das Handy, dann auf Kit.'),
  },
  {
    id: 'R10',
    open: all(f('c4PlanKnown'), not('c4SlotEmpty')),
    who: K,
    helper: t("The XXL capsule! In Grandpa's tin. In the attic!", 'Die XXL-Kapsel! In Opas Dose. Auf dem Dachboden!'),
    grandpa: t('The XXL capsule! In my tin. In the attic!', 'Die XXL-Kapsel! In meiner Dose. Auf dem Dachboden!'),
    thought: { player: t('The XXL capsule… In the attic!', 'Die XXL-Kapsel … Auf dem Dachboden!') },
    easy: (s) =>
      kitUp(s) ? t("Kit: look at Grandpa's tin.", 'Kit: Schau dir Opas Dose an.') : t('Kit: up the ladder. Look at the tin.', 'Kit: die Leiter hoch. Schau dir die Dose an.'),
  },
  {
    id: 'R11',
    open: all(f('c4SlotEmpty'), not('c4SignRead')),
    who: K,
    helper: t('Tiny footprints… to the mouse corner!', 'Winzige Fußspuren … zur Mäuseecke!'),
    thought: { player: t('The footprints go to the mouse corner…', 'Die Fußspuren führen zur Mäuseecke …') },
    easy: t('Kit: look at the little sign in the mouse corner.', 'Kit: Schau dir das kleine Schild in der Mäuseecke an.'),
  },
  {
    id: 'R12',
    open: (s) => on(s, 'c4SignRead') && !on(s, 'c4WandaCalled') && holds(s, 'phone', KIT),
    who: K,
    helper: t('Kit needs a mouse. Wanda has got a mouse!', 'Kit braucht eine Maus. Wanda hat eine Maus!'),
    thought: { player: t('I need a mouse. Wanda has got a mouse!', 'Ich brauche eine Maus. Wanda hat eine Maus!') },
    easy: t('Kit: use your phone. Call Wanda!', 'Kit: Benutze dein Handy. Ruf Wanda an!'),
  },
  {
    id: 'R13',
    open: all(f('c4WandaCalled'), not('c4SevenFree')),
    who: K,
    helper: R13_LINE,
    thought: { player: R13_LINE },
  },
  {
    id: 'R14',
    open: all(f('c4SevenFree'), not('c4GateOpen')),
    who: S7,
    helper: t("Seven, go to Mouse Town! The password is on the mice's sign.", 'Sieben, geh in die Mäusestadt! Das Passwort steht auf dem Schild der Mäuse.'),
    thought: { numberseven: t('Squeak. (Mouse Town! The password…)', 'Piep. (Mäusestadt! Das Passwort …)') },
    // By the way in from Seven's room: the attic has no mouse hole, its mouse corner is called "mouse town".
    easy: (s) => R14_EASY[charRoom(s, SEVEN) ?? ''] ?? R14_EASY.bedroom,
  },
  {
    id: 'R15',
    open: all(f('c4GateOpen'), not('c4RefNeeded')),
    who: S7,
    helper: t('Seven, talk to the coach!', 'Sieben, rede mit dem Trainer!'),
    thought: { numberseven: t('Squeak. (The coach. With the whistle.)', 'Piep. (Der Trainer. Mit der Pfeife.)') },
    easy: t('Seven: talk to the coach. The mouse with the whistle.', 'Sieben: Rede mit dem Trainer. Die Maus mit der Pfeife.'),
  },
  {
    id: 'R16',
    open: all(f('c4RefNeeded'), not('c4Whistle')),
    who: PN,
    helper: t('A BIG, LOUD referee… Peanut can TOOT!', 'Ein GROSSER, LAUTER Schiedsrichter … Peanut kann TRÖTEN!'),
    thought: { peanut: t("Toot! (Big and loud? That's ME!)", 'Töröö! (Groß und laut? Das bin ICH!)') },
    easy: t('Peanut: talk to a mouse hole. TOOT into it!', 'Peanut: Rede mit einem Mauseloch. Tröte hinein!'),
  },
  {
    id: 'R17',
    open: all(f('c4Whistle'), not('c4BallWanted')),
    who: S7,
    helper: t('Seven, the coach! Talk to him again!', 'Sieben, der Trainer! Rede noch mal mit ihm!'),
    thought: { numberseven: t('Squeak! (Quiet now. The coach!)', 'Piep! (Jetzt ist es still. Der Trainer!)') },
    easy: R17_EASY,
  },
  {
    id: 'R18',
    open: all(f('c4BallWanted'), not('c4MarbleIn')),
    who: (s) => (holds(s, 'marble', KIT) ? KIT : PEANUT),
    helper: (s) =>
      holds(s, 'marble', KIT)
        ? t('A SMALL, ROUND, BLUE ball… Kit has got a marble!', 'Ein KLEINER, RUNDER, BLAUER Ball … Kit hat eine Murmel!')
        : holds(s, 'marble', PEANUT)
          ? t('A SMALL, ROUND, BLUE ball… Peanut has got a marble!', 'Ein KLEINER, RUNDER, BLAUER Ball … Peanut hat eine Murmel!')
          : t('A SMALL, ROUND, BLUE ball… The marble under the bed!', 'Ein KLEINER, RUNDER, BLAUER Ball … Die Murmel unter dem Bett!'),
    thought: {
      peanut: t('Toot! (The blue marble! IN the hole!)', 'Töröö! (Die blaue Murmel! IN das Loch!)'),
      player: t('My blue marble! IN the mouse hole!', 'Meine blaue Murmel! IN das Mauseloch!'),
    },
    easy: (s) =>
      holds(s, 'marble', KIT)
        ? t('Kit: use the marble with the mouse hole.', 'Kit: Benutze die Murmel mit dem Mauseloch.')
        : holds(s, 'marble', PEANUT)
          ? t('Peanut: use the marble with the mouse hole.', 'Peanut: Benutze die Murmel mit dem Mauseloch.')
          : t('Peanut: pick up the marble. Use it with the mouse hole.', 'Peanut: Nimm die Murmel. Benutze sie mit dem Mauseloch.'),
  },
  {
    id: 'R19',
    open: all(f('c4MarbleIn'), not('c4FinalPlayed')),
    who: S7,
    helper: t('A blue ball! Seven, the final! Talk to the coach!', 'Ein blauer Ball! Sieben, das Finale! Rede mit dem Trainer!'),
    thought: { numberseven: t('Squeak! (The final! The coach!)', 'Piep! (Das Finale! Der Trainer!)') },
    easy: R17_EASY,
  },
  {
    id: 'R20',
    open: all(f('c4FinalPlayed'), not('c4Goal')),
    who: S7,
    helper: t("He ALWAYS jumps to Seven's LEFT. So: RIGHT!", 'Er springt IMMER auf Siebens LINKE Seite. Also: RECHTS!'),
    thought: { numberseven: t('Squeak. (He jumps LEFT. So I kick…?)', 'Piep. (Er springt nach LINKS. Also schieße ich …?)') },
    easy: t('Seven: talk to the coach. Kick to the RIGHT!', 'Sieben: Rede mit dem Trainer. Schieß nach RECHTS!'),
  },
  {
    id: 'R21',
    open: all(f('c4Goal'), not('c4MatchWon')),
    who: S7,
    helper: t('Seven, ask for the PURPLE ball!', 'Sieben, frag nach dem LILA Ball!'),
    thought: { numberseven: t('Squeak. (The PURPLE ball. Ask for it!)', 'Piep. (Der LILA Ball. Frag danach!)') },
    easy: t('Seven: talk to the coach. "The purple sausage, please!"', 'Sieben: Rede mit dem Trainer. „Die lila Wurst, bitte!“'),
  },
  {
    id: 'R22',
    open: (s) => holds(s, 'xxl', SEVEN),
    who: S7,
    helper: t('Seven, give the capsule to KIT, please!', 'Sieben, gib KIT die Kapsel, bitte!'),
    kit: t('Seven, give the capsule to ME, please!', 'Sieben, gib MIR die Kapsel, bitte!'),
    thought: { numberseven: t('Squeak. (The capsule to KIT!)', 'Piep. (Die Kapsel zu KIT!)') },
    easy: t('Seven: go to Kit. "Give", the capsule, then Kit.', 'Sieben: Geh zu Kit. „Gib“, die Kapsel, dann Kit.'),
  },
  {
    id: 'R23',
    open: (s) => holds(s, 'xxl', KIT),
    who: K,
    helper: t("Kit, give the capsule to Grandpa! He's on Peanut.", 'Kit, gib Opa die Kapsel! Er sitzt auf Peanut.'),
    grandpa: t("Kit, give the capsule to ME! I'm on Peanut.", 'Kit, gib MIR die Kapsel! Ich sitze auf Peanut.'),
    thought: { player: t("The capsule… for Grandpa! He's on Peanut.", 'Die Kapsel … für Opa! Er sitzt auf Peanut.') },
    easy: t('Kit: give the capsule to Peanut.', 'Kit: Gib Peanut die Kapsel.'),
  },
  {
    id: 'R24',
    open: all(f('c4GrandpaFound'), not('c4GrandmaSaw')),
    who: PN,
    helper: t("Grandma can't hear us. But she can hear a TOOT!", 'Oma hört uns nicht. Aber ein TÖRÖÖ hört sie!'),
    thought: { peanut: t('Toot. (Grandma can hear a TOOT.)', 'Töröö. (Oma hört ein TÖRÖÖ.)') },
    easy: t('Peanut: talk to Grandma in the kitchen. ONE toot: yes. TWO toots: no.', 'Peanut: Rede mit Oma in der Küche. EIN Töröö: ja. ZWEI Töröös: nein.'),
  },
  {
    id: 'R25',
    open: all(f('c4GrandmaSaw'), not('c4GrandmaKnows')),
    who: PN,
    helper: t('Grandma can see Grandpa now!', 'Oma kann Opa jetzt sehen!'),
    grandpa: t('Grandma can see me now!', 'Oma kann mich jetzt sehen!'),
    thought: { peanut: t('Toot! (Grandma sees Grandpa!)', 'Töröö! (Oma sieht Opa!)') },
  },
  {
    id: 'R26',
    open: all(f('c4GrandmaKnows'), f('c4MatchWon'), not('c4Jobs')),
    who: ACT,
    helper: t('Grandma wants a party. Everybody to the kitchen!', 'Oma will eine Party. Alle in die Küche!'),
    thought: {
      player: t("Grandma's party! To the kitchen!", 'Omas Party! In die Küche!'),
      peanut: t('Toot! (A party! In the kitchen!)', 'Töröö! (Eine Party! In der Küche!)'),
      numberseven: t('Squeak! (A party! Cheese?)', 'Piep! (Eine Party! Käse?)'),
    },
  },
  {
    id: 'R27',
    open: all(f('c4Jobs'), not('c4Table')),
    who: K,
    helper: t("Grandma's job for Kit: the table!", 'Omas Aufgabe für Kit: der Tisch!'),
    thought: { player: t('My job: the table. The plates!', 'Meine Aufgabe: der Tisch. Die Teller!') },
    easy: t('Kit: pick up the plates.', 'Kit: Nimm die Teller.'),
  },
  {
    id: 'R28',
    open: all(f('c4Jobs'), not('c4Chair')),
    who: PN,
    helper: t("Grandma's job for Peanut: the dusty chair!", 'Omas Aufgabe für Peanut: der staubige Sessel!'),
    thought: { peanut: t('Toot! (My job: the dusty chair!)', 'Töröö! (Meine Aufgabe: der staubige Sessel!)') },
    easy: t("Peanut: use Grandpa's chair. BLOW!", 'Peanut: Benutze Opas Sessel. PUSTEN!'),
  },
  {
    id: 'R29',
    open: all(f('c4Jobs'), not('c4Napkins')),
    who: S7,
    helper: t("Grandma's job for Seven: the napkins!", 'Omas Aufgabe für Sieben: die Servietten!'),
    thought: { numberseven: t('Squeak! (My job: napkins. Not cheese.)', 'Piep! (Meine Aufgabe: Servietten. Kein Käse.)') },
    easy: t('Seven: pick up the party box.', 'Sieben: Nimm die Partykiste.'),
  },
  {
    id: 'R30',
    open: (s) => jobsDone(s) && holds(s, 'xxl', PEANUT) && !on(s, 'c4UnderLeaf'),
    who: PN,
    helper: t('Peanut, go UNDER the leaf! The shiny spot!', 'Peanut, geh UNTER das Blatt! Der glänzende Fleck!'),
    thought: { peanut: t('Toot. (UNDER the leaf. With Grandpa.)', 'Töröö. (UNTER das Blatt. Mit Opa.)') },
    easy: t('Peanut: walk to the shiny spot under the leaf.', 'Peanut: Geh zu dem glänzenden Fleck unter dem Blatt.'),
  },
  {
    id: 'R31',
    open: (s) => jobsDone(s) && holds(s, 'xxl', PEANUT) && on(s, 'c4UnderLeaf') && !on(s, 'c4Grown'),
    who: S7,
    helper: t('Seven, UP the pipe and ON the leaf!', 'Sieben, das Rohr HOCH und AUF das Blatt!'),
    thought: { numberseven: t('Squeak. (UP the pipe. ON the leaf!)', 'Piep. (Das Rohr HOCH. AUF das Blatt!)') },
    easy: t('Seven: use the pipe. Climb ON the leaf!', 'Sieben: Benutze das Rohr. Klettere AUF das Blatt!'),
  },
  {
    id: 'R32',
    open: all(f('c4Grown'), not('c4BookShown')),
    who: ACT,
    helper: R32_LINE,
    grandpa: t("I'm big again! And now: the present!", 'Ich bin wieder groß! Und jetzt: das Geschenk!'),
    thought: {
      player: R32_LINE,
      peanut: t('Toot! (Grandpa is BIG! A present?)', 'Töröö! (Opa ist GROSS! Ein Geschenk?)'),
      numberseven: t('Squeak! (Grandpa is BIG! Cheese?)', 'Piep! (Opa ist GROSS! Käse?)'),
    },
  },
  { id: 'R33', open: all(f('c4BookShown'), not('chapter4Done')), who: ACT, helper: R33_HELPER, grandpa: R33_GRANDPA, thought: R33_THOUGHT },
];

/** Every row met (after `chapter4Done`): the stairs start chapter 5, and everybody says so. */
const TO_BED = t("It's late. Go to bed, Kit! Up the stairs!", 'Es ist spät. Geh ins Bett, Kit! Die Treppe hoch!');
export const C4_ALL_DONE: C4Row = {
  id: 'ALL',
  open: () => true,
  who: ACT,
  helper: TO_BED,
  thought: {
    player: t("It's late. I must go to bed. Up the stairs!", 'Es ist spät. Ich muss ins Bett. Die Treppe hoch!'),
    peanut: t('Toot! (To bed! Up the stairs!)', 'Töröö! (Ins Bett! Die Treppe hoch!)'),
    numberseven: t('Squeak! (To bed! Up the stairs!)', 'Piep! (Ins Bett! Die Treppe hoch!)'),
  },
};

/** A row's WHO as a member: "the active one" is whoever is active. */
export function rowWho(s: GameState, row: C4Row): C4Char {
  const w = row.who(s);
  return (w === 'active' ? s.activeChar : w) as C4Char;
}

/**
 * A row's helper line in the mouth of `speaker` (§4.3: "said by a person"):
 * Wanda says it as written; Kit and Grandpa never name themselves — Kit says
 * her own thought when she is the row's WHO, else her variant (`kit`);
 * Grandpa his (`grandpa`).
 */
export function helperFor(s: GameState, row: C4Row, speaker: 'wanda' | 'kit' | 'grandpa'): string {
  const helper = rowText(s, row.helper);
  if (speaker === 'kit') return rowWho(s, row) === KIT ? (row.thought.player ?? row.kit ?? helper) : (row.kit ?? helper);
  if (speaker === 'grandpa') return row.grandpa ?? helper;
  return helper;
}

/** A row's easy line now, or null (it has none). */
export const easyLine = (s: GameState, row: C4Row): string | null => (row.easy === undefined ? null : rowText(s, row.easy));

/**
 * The row for a question (spec §4.3): the first open row whose WHO is the
 * active member ("the active one" always is); else the first open row; else
 * `C4_ALL_DONE`.
 */
export function c4Row(s: GameState): C4Row {
  const open = C4_ROWS.filter((r) => r.open(s));
  return open.find((r) => r.who(s) === 'active' || r.who(s) === s.activeChar) ?? open[0] ?? C4_ALL_DONE;
}

/**
 * Chapter 2's `goalLines` hands over to this once `c4Started`: the row's
 * helper line (as `wanda`), its easy line (as `kit`), and the row. Pure: the
 * tests use it too.
 */
export function c4GoalLines(s: GameState): { wanda: string; kit: string | null; row: C4Row } {
  const row = c4Row(s);
  return { wanda: helperFor(s, row, 'wanda'), kit: easyLine(s, row), row };
}

/** The switch line of `from` naming `to` (§1.6.9), or null for the same member. */
export const switchLine = (from: string, to: string): string | null => SWITCH_LINES[from as C4Char]?.[to as C4Char] ?? null;

/** The "next" toast for `who` (§1.6.9): `Next: YOU!` when it is the active member, else where `who` is. */
export function nextToast(s: GameState, who: string): string | null {
  if (who === s.activeChar) return NEXT_YOU;
  const room = charRoom(s, who);
  return room ? (NEXT_TOASTS[who as C4Char]?.[room] ?? null) : null;
}

/**
 * What member `char` says for `row` in its own voice: its thought if it is
 * the row's WHO (or the row is everybody's); else its switch line naming
 * the WHO.
 */
export function c4Thought(s: GameState, row: C4Row, char: C4Char): string | null {
  const who = row.who(s);
  if (who === 'active' || who === char) return row.thought[char] ?? (char === KIT ? helperFor(s, row, 'kit') : null);
  return switchLine(char, who);
}

/** The cuckoo clock's one-word WHO (the attic, §4.3). */
export function cuckooLine(s: GameState): string {
  const who = c4Row(s).who(s);
  if (who === KIT) return t('CUCKOO! … KIT!', 'KUCKUCK! … KIT!');
  if (who === PEANUT) return t('CUCKOO! … ELEPHANT!', 'KUCKUCK! … ELEFANT!');
  if (who === SEVEN) return t('CUCKOO! … MOUSE!', 'KUCKUCK! … MAUS!');
  return t('CUCKOO! … EVERYBODY!', 'KUCKUCK! … ALLE!');
}

/**
 * The active member's own hint (the portrait click, E2, and the idle nudge):
 * its thought if it acts; else (Kit first thinks the helper line, on the
 * portrait click) its switch line and the "next" toast. Then the easy line.
 * Kit with the capsule while Peanut and Grandpa are still under the bed (R23)
 * gets his "next" toast too: he has to come out first.
 */
async function selfHint(ctx: ScriptContext, portrait: boolean): Promise<void> {
  const s = ctx.state;
  const row = c4Row(s);
  const act = s.activeChar as C4Char;
  const who = rowWho(s, row);
  if (who === act) {
    const line = c4Thought(s, row, act);
    if (line) await activeSays(ctx, line);
    if (row.id === 'R23' && charRoom(s, PEANUT) === 'underbed') c4Toast(ctx, NEXT_TOASTS.peanut.underbed);
  } else {
    if (portrait && act === KIT) await kitSay(ctx, helperFor(s, row, 'kit'));
    const sw = switchLine(act, who);
    if (sw) await activeSays(ctx, sw);
    const nt = nextToast(s, who);
    if (nt) c4Toast(ctx, nt);
  }
  await easy4(ctx, row);
}

/**
 * The portrait click (engine change E2; `GameContent.onPortraitClick` in
 * `index.ts`): a click on the active member's own picture asks for a hint
 * (§1.6.9). Does nothing outside chapter 4.
 */
export async function c4Hint(ctx: ScriptContext, id: string): Promise<void> {
  if (!c4(ctx.state) || id !== ctx.state.activeChar) return;
  await selfHint(ctx, true);
}

/** "What now, Wanda?" in chapter 4 (D10; chapter 2's `goalHint` hands over): Wanda's helper line, then the easy line. */
export async function c4WandaHint(ctx: ScriptContext): Promise<void> {
  const row = c4Row(ctx.state);
  await say4(ctx, 'wanda', helperFor(ctx.state, row, 'wanda'));
  await easy4(ctx, row);
}

// ---- R1: withC4 — every chapter-4 hotspot reads the active member (spec §1.6.7) ------------

const VERBS: VerbId[] = ['give', 'pickup', 'use', 'open', 'lookat', 'push', 'close', 'talkto', 'pull'];

/** One hotspot's reactions for one member: a line (said by that member) or a
 *  script per verb, and per item under `onItem` (as `HotspotDef.onItem`). */
export type C4Reactions = Partial<Record<VerbId, ScriptOrLine>> & {
  onItem?: Partial<Record<'use' | 'give', Record<string, ScriptOrLine>>>;
};

/**
 * A room's chapter-4 table for `withC4`: `table[hotspotId][member]`. The key
 * `'*'` holds the room's fallbacks for every hotspot (e.g. Kit's room Look
 * of §2, an animal's room Look). Members are `player`, `peanut`,
 * `numberseven`.
 */
export type C4Table = Record<string, Partial<Record<C4Char, C4Reactions>>>;

/** Hotspots `withC4` leaves alone (the party hotspots carry their own table). */
const OWN_TABLE = new WeakSet<HotspotDef>();

/** A line of the active member as a script: animal lines pass the dev check (§1.6.5). */
const asActive = (line: ScriptOrLine): ScriptOrLine => (typeof line === 'string' ? (ctx: ScriptContext) => activeSays(ctx, line) : line);

/**
 * R1 (spec §1.6.7): wraps every hotspot's `on` and `onItem`. While
 * `c4Started` they read `table[hotspot.id][activeChar]` first; else, for Kit
 * only, the hotspot's chapter-1–3 **string** `lookat`; else the room's `'*'`
 * row; else nothing, so the engine says the active member's default
 * (`strings.ts`). Never a chapter-1–3 script. Before chapter 4 the hotspot
 * is exactly the one it wraps (getters stay getters). The `wanda` hotspot
 * gets Wanda's chapter-4 verbs (§2.0) unless the table names them; Kit's
 * `lamp` item says its "Not here" line on any hotspot without a row for it.
 *
 *   hotspots: withC4('bedroom', HOTSPOTS, {
 *     window: { peanut: { lookat: t('Toot! (Rain! WATER!)', '…') } },
 *     '*': { player: { lookat: t('My room.', 'Mein Zimmer.') } },
 *   }),
 */
export function withC4(room: string, hotspots: HotspotDef[], table: C4Table = {}): HotspotDef[] {
  return hotspots.map((h) => (OWN_TABLE.has(h) ? h : wrapHotspot(h, table)));
}

function wrapHotspot(h: HotspotDef, table: C4Table): HotspotDef {
  const out = {} as HotspotDef;
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(h))) {
    if (k !== 'on' && k !== 'onItem') Object.defineProperty(out, k, d);
  }
  const c4On: Partial<Record<VerbId, ScriptOrLine>> = {};
  for (const verb of VERBS) {
    Object.defineProperty(c4On, verb, { enumerable: true, get: () => c4Verb(h, table, verb) });
  }
  const itemMap = (kind: 'use' | 'give'): Record<string, ScriptOrLine> =>
    new Proxy({} as Record<string, ScriptOrLine>, {
      get: (_t, item) => (isItem(item) ? c4ItemReaction(h, table, kind, item) : undefined),
      has: (_t, item) => isItem(item) && c4ItemReaction(h, table, kind, item) !== undefined,
    });
  const c4Items = { use: itemMap('use'), give: itemMap('give') };
  Object.defineProperty(out, 'on', { enumerable: true, configurable: true, get: () => (c4(engine.state) ? c4On : h.on) });
  Object.defineProperty(out, 'onItem', { enumerable: true, configurable: true, get: () => (c4(engine.state) ? c4Items : h.onItem) });
  return out;
}

function c4Verb(h: HotspotDef, table: C4Table, verb: VerbId): ScriptOrLine | undefined {
  const who = engine.state.activeChar as C4Char;
  const own = table[h.id]?.[who]?.[verb];
  if (own !== undefined) return asActive(own);
  if (h.id === 'wanda' && WANDA_C4[who]?.[verb]) return WANDA_C4[who]![verb];
  if (who === KIT && verb === 'lookat') {
    const old = h.on?.lookat;
    if (typeof old === 'string') return old;
  }
  const any = table['*']?.[who]?.[verb];
  if (any !== undefined) return asActive(any);
  return undefined;
}

function c4ItemReaction(h: HotspotDef, table: C4Table, kind: 'use' | 'give', item: string): ScriptOrLine | undefined {
  const who = engine.state.activeChar as C4Char;
  const r = table[h.id]?.[who]?.onItem?.[kind]?.[item] ?? table['*']?.[who]?.onItem?.[kind]?.[item];
  if (r !== undefined) return asActive(r);
  if (kind === 'use') return ITEM_ELSEWHERE[item]?.[who];
  return undefined;
}

/** An item used on a hotspot without a row for it (spec §3). */
const ITEM_ELSEWHERE: Record<string, Partial<Record<C4Char, ScriptOrLine>>> = {
  lamp: { player: t('Not here. I need light UNDER the bed.', 'Nicht hier. Ich brauche Licht UNTER dem Bett.') },
};

// ---- the party hotspots and the give table (spec §2.0) -------------------------------------

/**
 * Move an item between members (silent); `party` when Peanut's inventory
 * changed (his set shows the capsule). Mends the items first (`c4Items`), so
 * a scene that moves an item starts from §3.1's state.
 */
export function moveItem(ctx: ScriptContext, item: string, from: string, to: string): void {
  c4Items(ctx);
  if (holds(ctx.state, item, from)) ctx.removeItem(item, from);
  if (ctx.state.party.includes(to) && !holds(ctx.state, item, to)) ctx.addItem(item, { silent: true, char: to });
  if (from === PEANUT || to === PEANUT) engine.events.emit('party');
}

/** A member's spoken line, by the member (the give table's lines are said by whoever the table names). */
async function memberSays(ctx: ScriptContext, id: string, line: string): Promise<void> {
  if (id === PEANUT) return peanutSay4(ctx, line);
  if (id === SEVEN) return sevenSay4(ctx, line);
  if (id === KIT) {
    await kitSay(ctx, line);
    return;
  }
  await say4(ctx, id, line);
}

const G = {
  PHONE_BACK: t('My phone! Thank you, Peanut!', 'Mein Handy! Danke, Peanut!'),
  NO_ENGLISH: t("Toot? (A phone? I can't speak English!)", 'Töröö? (Ein Handy? Ich kann kein Englisch!)'),
  PHONE_SEVEN: t('Squeak! (Too heavy! Give it to KIT!)', 'Piep! (Zu schwer! Gib es KIT!)'),
  TOO_BIG: t('Toot! (Too big!)', 'Töröö! (Zu groß!)'),
  TOO_HEAVY: t('Squeak! (Too heavy!)', 'Piep! (Zu schwer!)'),
  MARBLE_KIT: t('My old blue marble! I love it!', 'Meine alte blaue Murmel! Ich liebe sie!'),
  IN_TRUNK: t('Toot! (In my trunk!)', 'Töröö! (In meinen Rüssel!)'),
  MARBLE_SEVEN: t('Squeak! (Too heavy! Roll it IN the hole!)', 'Piep! (Zu schwer! Roll sie IN das Loch!)'),
  XXL_FROM_SEVEN: t("Thank you, Seven! You're the BEST.", 'Danke, Sieben! Du bist der BESTE.'),
  XXL_FROM_PEANUT: t('Here, Kit. But give it BACK!', 'Hier, Kit. Aber gib sie mir ZURÜCK!'),
  XXL_TO_SEVEN: t('Squeak! (The purple sausage! Again!)', 'Piep! (Die lila Wurst! Schon wieder!)'),
  NEAR_MOUSE: t('Toot?! (Go near a MOUSE? No!)', 'Töröö?! (Zu einer MAUS? Nein!)'),
  YUM: t('Toot! (Yum! Thank you, Kit!)', 'Töröö! (Lecker! Danke, Kit!)'),
  TAXI_MONEY: t('Toot! (Yum! … Taxi money!)', 'Töröö! (Lecker! … Taxigeld!)'),
  NOT_BLUE: t('Peanuts? Small… round… but not BLUE.', 'Erdnüsse? Klein … rund … aber nicht BLAU.'),
  SEVEN_PEANUTS: t('Squeak? (Peanuts? Not cheese. … OK!)', 'Piep? (Erdnüsse? Kein Käse. … Okay!)'),
  ME_BIG: t("Me? ONE drop, and I'm a VERY big Kit. No, thank you!", 'Ich? EIN Tropfen, und ich bin eine SEHR große Kit. Nein, danke!'),
};

/**
 * S9b (spec §6.9): the phone goes back to Kit — moved first, then (in the
 * bedroom) Kit kneels (`crouch`, if her set has it), and her line. Give
 * `phone` to `c4kit` runs it; the underbed's `kiteye` calls it with its own
 * staging (Kit's hand under the eye) as `stage`.
 */
export async function phoneToKit(ctx: ScriptContext, stage?: (ctx: ScriptContext) => Promise<void>): Promise<void> {
  const from = ctx.state.activeChar;
  moveItem(ctx, 'phone', from, KIT);
  await ctx.cutscene(async () => {
    if (stage) await stage(ctx);
    else if (memberHere(ctx.state, KIT)) {
      const posed = await poseIf(ctx, KIT, 'crouch');
      if (posed) await ctx.wait(500);
      await kitSay(ctx, G.PHONE_BACK);
      if (posed) await ctx.animate(KIT, null);
      return;
    }
    await kitSay(ctx, G.PHONE_BACK);
  });
}

/** The give table (spec §2.0): what happens when the active member gives `item` to `to`; undefined: the giver's `notWanted`. */
function giveReaction(to: C4Char, item: string): ScriptOrLine | undefined {
  const s = engine.state;
  const from = s.activeChar as C4Char;
  if (from === to) return undefined;
  if (to === SEVEN && from === PEANUT) return (ctx) => peanutSay4(ctx, G.NEAR_MOUSE);
  const say = (who: string, line: string) => (ctx: ScriptContext) => memberSays(ctx, who, line);
  const give = (who: string, line: string) => async (ctx: ScriptContext) => {
    moveItem(ctx, item, from, to);
    await memberSays(ctx, who, line);
  };
  switch (item) {
    case 'phone':
      if (to === KIT && from === PEANUT) return (ctx) => phoneToKit(ctx);
      if (to === PEANUT) return say(PEANUT, G.NO_ENGLISH);
      if (to === SEVEN) return say(SEVEN, G.PHONE_SEVEN);
      return undefined;
    case 'lamp':
      if (to === PEANUT) return say(PEANUT, G.TOO_BIG);
      if (to === SEVEN) return say(SEVEN, G.TOO_HEAVY);
      return undefined;
    case 'marble':
      if (to === KIT && from === PEANUT) return give(KIT, G.MARBLE_KIT);
      if (to === PEANUT && from === KIT) return give(PEANUT, G.IN_TRUNK);
      if (to === SEVEN) return say(SEVEN, G.MARBLE_SEVEN);
      return undefined;
    case 'xxl':
      if (to === KIT && from === SEVEN) return give(KIT, G.XXL_FROM_SEVEN);
      if (to === KIT && from === PEANUT)
        return async (ctx) => {
          moveItem(ctx, item, from, to);
          await grandpaSay(ctx, G.XXL_FROM_PEANUT);
        };
      if (to === PEANUT && from === KIT) return (ctx) => capsuleToGrandpa(ctx);
      if (to === PEANUT && from === SEVEN) return (ctx) => panic(ctx);
      if (to === SEVEN && from === KIT) return give(SEVEN, G.XXL_TO_SEVEN);
      return undefined;
    case 'peanuts':
      if (to === PEANUT && from === KIT) return say(PEANUT, on(s, 'c4GrandpaFound') ? G.TAXI_MONEY : G.YUM);
      if (to === SEVEN && from === KIT) return on(s, 'c4BallWanted') && !on(s, 'c4MarbleIn') ? say(KIT, G.NOT_BLUE) : say(SEVEN, G.SEVEN_PEANUTS);
      return undefined;
  }
  return undefined;
}

/** S25 (spec §6.22): Seven gives the capsule to Peanut — the panic. The capsule stays with Seven. */
async function panic(ctx: ScriptContext): Promise<void> {
  await ctx.cutscene(async () => {
    await peanutSay4(ctx, C4_LINES.TOOOOT);
    const room = ctx.state.currentRoom;
    const seven = memberPos(ctx, SEVEN) ?? ctx.player;
    const to = c4Hooks.panicSpot?.[room]?.(ctx, P(seven.x, seven.y)) ?? panicSpot(ctx, P(seven.x, seven.y));
    await moveMate(ctx, PEANUT, to, to.x < seven.x ? 'right' : 'left', { ms: 2000, pose: 'panic' });
    await grandpaSay(ctx, t('Whoa! Slow down, taxi!', 'Hoppla! Langsamer, Taxi!'));
    await grandpaSay(ctx, t('Seven, give it to KIT, please!', 'Sieben, gib sie KIT, bitte!'));
  });
}

/** Where Peanut gallops to: about 200 px from Seven at `from`, on the side with room, inside the view and on his own y. */
function panicSpot(ctx: ScriptContext, from: Vec2): Vec2 {
  const p = ctx.actor(PEANUT);
  const v = ctx.scene.cameras.main.worldView;
  const lo = v.x + 80;
  const hi = v.right - 80;
  let x = p.x >= from.x ? from.x + 200 : from.x - 200;
  if (x > hi || x < lo) x = p.x >= from.x ? from.x - 200 : from.x + 200;
  x = Math.max(lo, Math.min(hi, x));
  return P(x, p.y);
}

/**
 * S26 (spec §6.22): Kit gives the capsule to Grandpa on Peanut's back. The
 * capsule moves first (Peanut's `-cap` set: `party` and a repaint). In the
 * kitchen with `c4GrandmaKnows` rows 3–4 name the leaf. The kitchen's
 * `stageKitchen` runs first.
 */
async function capsuleToGrandpa(ctx: ScriptContext): Promise<void> {
  moveItem(ctx, 'xxl', KIT, PEANUT);
  await ctx.repaint();
  const leaf = ctx.state.currentRoom === 'kitchen' && on(ctx.state, 'c4GrandmaKnows');
  await ctx.cutscene(async () => {
    if (ctx.state.currentRoom === 'kitchen') c4Hooks.stageKitchen?.(ctx, [KIT, PEANUT]);
    await grandpaSay(ctx, t('My capsule! Thank you, Kit!', 'Meine Kapsel! Danke, Kit!'));
    await grandpaSay(ctx, t('I hold it. ONE drop on it. And PING!', 'Ich halte sie. EIN Tropfen drauf. Und PING!'));
    await kitSay(ctx, leaf ? t('ONE drop… The leaf!', 'EIN Tropfen … Das Blatt!') : t('ONE drop… The kitchen! It drips there!', 'EIN Tropfen … Die Küche! Da tropft es doch!'));
    await grandpaSay(ctx, leaf ? t('The leaf! Yes! All part of my plan!', 'Das Blatt! Ja! Alles nach Plan!') : t('The kitchen! Yes! All part of my plan!', 'Die Küche! Ja! Alles nach Plan!'));
    await kitSay(ctx, t("Grandpa. You haven't GOT a plan.", 'Opa. Du HAST gar keinen Plan.'));
  });
}

/** A getter object: each key's value is read when the engine reads it. */
function live<T extends object>(get: Record<string, () => unknown>): T {
  const o = {} as T;
  for (const [k, g] of Object.entries(get)) Object.defineProperty(o, k, { enumerable: true, get: g });
  return o;
}

/** An item id the game knows (an own key of the item registry: not `toJSON`, `then`, `constructor`, …). */
const isItem = (key: string | symbol): key is string => typeof key === 'string' && Object.hasOwn(engine.items, key);

/**
 * The give/use-item map of a party hotspot: the give table for every item.
 * Only item ids answer (a JSON.stringify, an await or a Symbol lookup of the
 * map reads nothing). Every script mends the items first (`c4Items`, §3.1:
 * the start of every scene that moves an item).
 */
function giveMap(to: C4Char): Record<string, ScriptOrLine> {
  return new Proxy({} as Record<string, ScriptOrLine>, {
    get: (_t, item) => {
      if (!isItem(item)) return undefined;
      const r = giveReaction(to, item);
      if (typeof r !== 'function') return r;
      return async (ctx: ScriptContext) => {
        c4Items(ctx);
        await r(ctx);
      };
    },
    has: (_t, item) => isItem(item) && giveReaction(to, item) !== undefined,
  });
}

/** Per active member: the party hotspot's verbs (§2.0). */
function memberVerbs(rows: Partial<Record<C4Char, Partial<Record<VerbId, () => ScriptOrLine | undefined>>>>): Partial<Record<VerbId, ScriptOrLine>> {
  const o: Partial<Record<VerbId, ScriptOrLine>> = {};
  for (const verb of VERBS) {
    Object.defineProperty(o, verb, { enumerable: true, get: () => rows[engine.state.activeChar as C4Char]?.[verb]?.() });
  }
  return o;
}

/**
 * What member `id`, not active, answers the active member's "what now?":
 * `YOU_CAN_KIT` when Kit asks an animal on a row Kit acts on herself (no
 * switch line telling her to press 1); else `c4Thought` (its thought, or
 * its switch line naming the WHO).
 */
export function mateAnswer(s: GameState, row: C4Row, id: C4Char): string | null {
  // The row's own WHO (not "the active one", which is Kit only because she asks).
  if (s.activeChar === KIT && id !== KIT && row.who(s) === KIT) return YOU_CAN_KIT[id];
  return c4Thought(s, row, id);
}

/** "Kit, what now?": the member's own answer to the row (`mateAnswer`), then (easy mode) the row's easy line (§1.6.9). */
async function memberThought(ctx: ScriptContext, id: C4Char): Promise<void> {
  const line = mateAnswer(ctx.state, c4Row(ctx.state), id);
  if (line) await memberSays(ctx, id, line);
  await easy4(ctx);
}

/** Kit talks to Seven: with Wanda in view, the translation gag (§1.6.8, capped at two); else Seven's own answer. */
async function kitTalksToSeven(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (!wandaInView4(ctx)) {
    await kitSay(ctx, t('Seven, what now?', 'Sieben, was jetzt?'));
    await memberThought(ctx, SEVEN);
    return;
  }
  const row = c4Row(s);
  const thought = mateAnswer(s, row, SEVEN);
  if (thought) await sevenSay4(ctx, thought);
  if (await ctx.once('c4Cheese1')) await say4(ctx, 'wanda', t('Seven says… "cheese".', 'Sieben sagt … „Käse“.'));
  else if (await ctx.once('c4Cheese2')) await say4(ctx, 'wanda', t('Seven says… "MORE cheese".', 'Sieben sagt … „MEHR Käse“.'));
  else await say4(ctx, 'wanda', helperFor(s, row, 'wanda'));
  // §1.6.9 "Easy mode": after the helper line (or the thought), the row's easy line.
  await easy4(ctx, row);
}

/**
 * Where each member stands when it walks up to another member (a give, a
 * talk, a look): beyond the engine's usual gap (`55 × scale + 25`) by `dx`,
 * and `dy` lower. Different per member, so two members who walk up to the
 * same third one never stop on the same spot (one would hide the other).
 */
const APPROACH: Record<C4Char, { dx: number; dy: number }> = {
  player: { dx: 0, dy: 0 },
  peanut: { dx: 34, dy: -6 },
  numberseven: { dx: -26, dy: 8 },
};

/**
 * The spot the active member walks to for member `target`'s party hotspot:
 * on the active member's side (`APPROACH`), or on the other side when a
 * third member stands within 40 px of it and the other side is free.
 * Undefined while either actor is not in the room (the engine then uses
 * its own rule).
 */
function approachSpot(target: string): Vec2 | undefined {
  const scene = engine.roomScene;
  const active = engine.state.activeChar;
  const me = scene?.actors.get(active);
  const to = scene?.actors.get(target);
  if (!scene || !me || !to) return undefined;
  const off = APPROACH[active as C4Char] ?? { dx: 0, dy: 0 };
  const gap = 55 * to.sprite.scale + 25 + off.dx;
  // Kit on her way out of the animals' way (`stepAside`): where she is going.
  const at: Vec2 = (target === KIT && aside && engine.state.chars[KIT].pos) || to;
  const spot = (side: number): Vec2 => P(at.x + side * gap, at.y + off.dy);
  const taken = (v: Vec2): boolean =>
    engine.state.party.some((id) => {
      if (id === active || id === target) return false;
      const a = scene.actors.get(id);
      return !!a && Math.hypot(a.x - v.x, a.y - v.y) < 40;
    });
  const side = me.x <= at.x ? -1 : 1;
  const near = spot(side);
  return taken(near) && !taken(spot(-side)) ? spot(-side) : near;
}

/** The three party hotspots, built once (their verbs, items and visibility read the state live). */
let partyHotspots: HotspotDef[] | null = null;

/**
 * The three party hotspots of §2.0 (`c4kit`, `c4peanut`, `c4seven`), for
 * every chapter-4 room's hotspot list (they follow their actors; `withC4`
 * leaves them alone). Hidden for the active member (a click near yourself
 * walks; "about me" is the portrait click). The active member walks up to
 * the clicked member at `approachSpot` (never onto another member's spot).
 * The same three objects on every call.
 *
 *   hotspots: withC4('bedroom', [...c4PartyHotspots(), ...HOTSPOTS], TABLE),
 */
export function c4PartyHotspots(): HotspotDef[] {
  if (!partyHotspots) partyHotspots = buildPartyHotspots();
  return partyHotspots;
}

function buildPartyHotspots(): HotspotDef[] {
  const helper = (sound: string, who: C4Char) => async (ctx: ScriptContext) => {
    await memberSays(ctx, who, sound);
    await kitSay(ctx, helperFor(ctx.state, c4Row(ctx.state), 'kit'));
    await easy4(ctx);
  };
  const kit: HotspotDef = {
    id: 'c4kit',
    name: t('Kit', 'Kit'),
    actor: KIT,
    visible: (s) => c4(s) && memberHere(s, KIT) && s.activeChar !== KIT,
    on: memberVerbs({
      peanut: { lookat: () => asActive(t('Toot! (Kit! My Kit!)', 'Töröö! (Kit! Meine Kit!)')), talkto: () => helper(C4_LINES.TOOT, PEANUT) },
      numberseven: {
        lookat: () => asActive(t("Squeak. (Kit. Wanda's friend. No cheese.)", 'Piep. (Kit. Wandas Freundin. Kein Käse.)')),
        talkto: () => helper(C4_LINES.SQUEAK, SEVEN),
      },
    }),
    onItem: { give: giveMap(KIT), use: giveMap(KIT) },
  };
  const peanut: HotspotDef = {
    id: 'c4peanut',
    name: t('Peanut', 'Peanut'),
    actor: PEANUT,
    visible: (s) => c4(s) && on(s, 'c4PeanutFree') && memberHere(s, PEANUT) && s.activeChar !== PEANUT,
    on: memberVerbs({
      player: {
        lookat: () =>
          grandpaRides(engine.state)
            ? t('Peanut. And Grandpa on his back!', 'Peanut. Und Opa auf seinem Rücken!')
            : t('Peanut. My brave little elephant.', 'Peanut. Mein mutiger kleiner Elefant.'),
        talkto: () =>
          grandpaRides(engine.state)
            ? talkToGrandpa4
            : async (ctx) => {
                await kitSay(ctx, t('Peanut, what now?', 'Peanut, was jetzt?'));
                await memberThought(ctx, PEANUT);
              },
        pickup: () => t('No. Peanut can walk now!', 'Nein. Peanut kann jetzt laufen!'),
      },
      numberseven: {
        lookat: () => asActive(t("Squeak. (Peanut. He's afraid of ME!)", 'Piep. (Peanut. Er hat Angst vor MIR!)')),
        talkto: () => (ctx) => peanutSay4(ctx, t('Toot?! (Go away, mouse!)', 'Töröö?! (Geh weg, Maus!)')),
      },
    }),
    onItem: { give: giveMap(PEANUT), use: giveMap(PEANUT) },
  };
  const seven: HotspotDef = {
    id: 'c4seven',
    name: t('Number Seven', 'Nummer Sieben'),
    actor: SEVEN,
    visible: (s) => c4(s) && on(s, 'c4SevenFree') && memberHere(s, SEVEN) && s.activeChar !== SEVEN,
    on: memberVerbs({
      player: {
        lookat: () => (on(engine.state, 'c4Goal') ? t('Number Seven. A football star!', 'Nummer Sieben. Ein Fußballstar!') : t("Number Seven. Wanda's mouse.", 'Nummer Sieben. Wandas Maus.')),
        talkto: () => kitTalksToSeven,
      },
      peanut: {
        lookat: () => asActive(t('Toot?! (A MOUSE! Here!)', 'Töröö?! (Eine MAUS! Hier!)')),
        talkto: () => asActive(t('Toot?! (Go away, mouse!)', 'Töröö?! (Geh weg, Maus!)')),
      },
    }),
    onItem: { give: giveMap(SEVEN), use: giveMap(SEVEN) },
  };
  for (const h of [kit, peanut, seven]) {
    Object.defineProperty(h, 'walkTo', { enumerable: true, get: () => approachSpot(h.actor!) });
    OWN_TABLE.add(h);
  }
  return [kit, peanut, seven];
}

// ---- Wanda in chapter 4 (spec §2.0, §1.6.8, D10) ------------------------------------------

/** Wanda's chapter-4 verbs per active member (`withC4` gives them to the `wanda` hotspot). */
const WANDA_C4: Partial<Record<C4Char, Partial<Record<VerbId, ScriptOrLine>>>> = live({
  player: () =>
    live<Partial<Record<VerbId, ScriptOrLine>>>({
      talkto: () => c4TalkToWanda,
      lookat: () =>
        c4Stage.sevenOnWanda || !on(engine.state, 'c4SevenFree')
          ? t('Wanda. And Number Seven on her head.', 'Wanda. Und Nummer Sieben auf ihrem Kopf.')
          : t('Wanda. My friend.', 'Wanda. Meine Freundin.'),
    }),
  peanut: () => ({
    talkto: async (ctx: ScriptContext) => {
      await peanutSay4(ctx, C4_LINES.TOOT);
      await say4(ctx, 'wanda', t('Toot to you too, Peanut.', 'Dir auch ein Töröö, Peanut.'));
      await c4WandaHint(ctx);
    },
    lookat: asActive(t("Toot. (Wanda. She's nice. And BIG.)", 'Töröö. (Wanda. Sie ist nett. Und GROSS.)')),
  }),
  numberseven: () => ({
    talkto: async (ctx: ScriptContext) => {
      await sevenSay4(ctx, C4_LINES.SQUEAK);
      await say4(ctx, 'wanda', t('Good mouse!', 'Brave Maus!'));
      await c4WandaHint(ctx);
    },
    lookat: asActive(t('Squeak! (Wanda! My human!)', 'Piep! (Wanda! Mein Mensch!)')),
  }),
});

/** D10's "Where's …?" answers (spec §5.5). */
function whereIs(s: GameState, id: C4Char): string {
  const room = charRoom(s, id);
  if (room && room === charRoom(s, KIT)) return t('There! Look DOWN, Kit!', 'Da! Schau RUNTER, Kit!');
  if (id === SEVEN) {
    switch (room) {
      case 'bedroom':
        return t('In your room. Mice love bedrooms.', 'In deinem Zimmer. Mäuse lieben Schlafzimmer.');
      case 'underbed':
        return t('Under your bed. With the dust.', 'Unter deinem Bett. Beim Staub.');
      case 'attic':
        return t('In the attic. In the mouse corner, I think.', 'Auf dem Dachboden. In der Mäuseecke, glaube ich.');
      case 'mousetown':
        return on(s, 'c4GateOpen') ? t("In Mouse Town! He's a STAR there.", 'In der Mäusestadt! Da ist er ein STAR.') : t('In Mouse Town. Without a ticket.', 'In der Mäusestadt. Ohne Eintrittskarte.');
      default:
        return t('In the kitchen. Looking for crumbs.', 'In der Küche. Er sucht Krümel.');
    }
  }
  switch (room) {
    case 'bedroom':
      return t('In your room. He likes your bed.', 'In deinem Zimmer. Er mag dein Bett.');
    case 'underbed':
      return t('Under your bed. Your lamp is his sun.', 'Unter deinem Bett. Deine Lampe ist seine Sonne.');
    default:
      return t('In the kitchen. With your grandma, I think.', 'In der Küche. Bei deiner Oma, glaube ich.');
  }
}

/** D10 `c4Wanda` (spec §5.5): Kit's Talk to Wanda in chapter 4. */
const c4Wanda: DialogDef = {
  id: 'c4Wanda',
  start: 'main',
  nodes: {
    main: {
      choices: [
        { text: t('What now, Wanda?', 'Was jetzt, Wanda?'), script: c4WandaHint },
        { text: t("Where's Seven?", 'Wo ist Sieben?'), if: (s) => s.party.includes(SEVEN), script: async (ctx) => say4(ctx, 'wanda', whereIs(ctx.state, SEVEN)) },
        { text: t("Where's Peanut?", 'Wo ist Peanut?'), if: (s) => s.party.includes(PEANUT), script: async (ctx) => say4(ctx, 'wanda', whereIs(ctx.state, PEANUT)) },
        { text: t('Can you go under the bed?', 'Kannst du unter das Bett gehen?'), if: (s) => !on(s, 'c4Grown'), script: async (ctx) => say4(ctx, 'wanda', C4_LINES.TOO_BIG) },
        {
          text: t('Seven is a football star!', 'Sieben ist ein Fußballstar!'),
          if: (s) => on(s, 'c4Goal'),
          script: async (ctx) => {
            await say4(ctx, 'wanda', t("Seven? He can't kick. He can't run. He can eat.", 'Sieben? Er kann nicht schießen. Er kann nicht rennen. Er kann essen.'));
            await kitSay(ctx, t("He is! He's the star of the final!", 'Doch, ist er! Er ist der Star vom Finale!'));
            await say4(ctx, 'wanda', t('The star of the final? … MY mouse?', 'Der Star vom Finale? … MEINE Maus?'));
          },
        },
        {
          text: t('Thanks, Wanda!', 'Danke, Wanda!'),
          end: true,
          script: async (ctx) => say4(ctx, 'wanda', t("You're welcome!", 'Gern geschehen!')),
        },
      ],
    },
  },
};

/** Kit's Talk to Wanda in chapter 4: D10 (chapter 2's `talkToWanda` hands over). */
export async function c4TalkToWanda(ctx: ScriptContext): Promise<void> {
  await ctx.dialog('c4Wanda');
}

// ---- D11: Grandpa (spec §5.5) -------------------------------------------------------------

/** D11 `c4Grandpa`: Kit talks to Grandpa — on Peanut's back while he rides, big in the kitchen after F1. */
const c4Grandpa: DialogDef = {
  id: 'c4Grandpa',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: t('What now, Grandpa?', 'Was jetzt, Opa?'),
          script: async (ctx) => {
            if (on(ctx.state, 'chapter4Done')) {
              await grandpaSay(ctx, t('Now? Tea! And no more water.', 'Jetzt? Tee! Und kein Wasser mehr.'));
              await grandpaSay(ctx, TO_BED);
              return;
            }
            const row = c4Row(ctx.state);
            await grandpaSay(ctx, helperFor(ctx.state, row, 'grandpa'));
            if (!on(ctx.state, 'c4Grown')) await easy4(ctx, row);
          },
        },
        {
          text: t('How old are you, Grandpa?', 'Wie alt bist du, Opa?'),
          script: async (ctx) =>
            void (await grandpaSay(
              ctx,
              on(ctx.state, 'c4Grown') ? t('Eighty. And BIG again. Phew!', 'Achtzig. Und wieder GROSS. Puh!') : t('Eighty! … And SEVEN centimetres tall!', 'Achtzig! … Und SIEBEN Zentimeter groß!')
            )),
        },
        {
          text: t('Where are you from?', 'Woher kommst du?'),
          script: async (ctx) => void (await grandpaSay(ctx, t('From India! In a parcel! First class!', 'Aus Indien! In einem Paket! Erste Klasse!'))),
        },
        {
          text: t('Are you OK?', 'Alles in Ordnung?'),
          script: async (ctx) => {
            if (on(ctx.state, 'c4Grown')) {
              await grandpaSay(ctx, t('Big again! And very happy.', 'Wieder groß! Und sehr froh.'));
              return;
            }
            await grandpaSay(ctx, t("I'm fine! Peanut is a very good taxi. A bit slow.", 'Mir geht\'s gut! Peanut ist ein sehr gutes Taxi. Ein bisschen langsam.'));
            await peanutSay4(ctx, t('Toot! (Hey!)', 'Töröö! (He!)'));
          },
        },
        {
          text: t('How do you make your capsules?', 'Wie machst du deine Kapseln?'),
          once: true,
          script: async (ctx) => {
            await grandpaSay(ctx, t('A bit of magic. A bit of chocolate. And NO plan!', 'Ein bisschen Zauberei. Ein bisschen Schokolade. Und KEIN Plan!'));
            await kitSay(ctx, t("Chocolate? That's why mice love them!", 'Schokolade? Deshalb lieben Mäuse sie!'));
          },
        },
        {
          text: t("What's my present?", 'Was ist mein Geschenk?'),
          if: (s) => !on(s, 'c4Present'),
          script: async (ctx) => void (await grandpaSay(ctx, t('ME! … And a little something. LATER!', 'ICH! … Und eine Kleinigkeit. SPÄTER!'))),
        },
        {
          text: t('Bye, Grandpa!', 'Tschüss, Opa!'),
          end: true,
          script: async (ctx) => void (await grandpaSay(ctx, t('Bye, Kit!', 'Tschüss, Kit!'))),
        },
      ],
    },
  },
};

/** Kit's Talk to Grandpa (D11): on `c4peanut` while he rides, and on the kitchen's `grandpa` after F1. */
export async function talkToGrandpa4(ctx: ScriptContext): Promise<void> {
  await ctx.dialog('c4Grandpa');
}

// ---- D3: the phone (spec §5.5, §6.12) ------------------------------------------------------

type Phone4Pick = 'wanda' | 'mum' | 'grandpa' | 'grandma' | 'dad';
/** The phone book's pick (D3), read after it has closed. */
let phonePick: Phone4Pick | null = null;
/** The Wanda call's "I need a mouse!" was chosen: S12 runs after the call's menu has closed. */
let ratNext = false;

/** Kit holds the phone to her ear (`phone`, talking `phonetalk`), if her set has the poses; or puts it down. */
async function phonePose4(ctx: ScriptContext, up: boolean): Promise<void> {
  if (!hasActor(ctx, KIT)) return;
  const set = ctx.actor(KIT).def.textureSet;
  const has = (pose: string) => ctx.scene.anims.exists(`${set}-${pose}-front`);
  if (!up || !has('phone')) return ctx.animate(KIT, null);
  await ctx.animate(KIT, 'phone', has('phonetalk') ? { talk: 'phonetalk' } : undefined);
}

const pick = (text: string, p: Phone4Pick, show?: (s: GameState) => boolean): DialogChoice => ({
  text,
  say: false,
  end: true,
  if: show,
  script: async () => {
    phonePick = p;
  },
});

/** D3 `phone4`: Kit's phone book in chapter 4. The contacts are silent and only pick; the calls run after it has closed. */
const phone4: DialogDef = {
  id: 'phone4',
  start: 'main',
  nodes: {
    main: {
      choices: [
        pick(t('Wanda', 'Wanda'), 'wanda', (s) => on(s, 'c4ParcelOpen') && !on(s, 'c4SevenFree')),
        pick(t('Mum', 'Mama'), 'mum'),
        pick(t('Grandpa', 'Opa'), 'grandpa'),
        pick(t('Grandma', 'Oma'), 'grandma'),
        pick(t('Dad', 'Papa'), 'dad'),
        { text: t('Nobody. Bye!', 'Niemand. Tschüss!'), say: false, end: true },
      ],
    },
  },
};

/** The Wanda call's menu (D3, `wandaclass` beside Kit). */
const phone4Wanda: DialogDef = {
  id: 'phone4Wanda',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: t('Wanda, I need a mouse!', 'Wanda, ich brauche eine Maus!'),
          if: (s) => on(s, 'c4SignRead'),
          end: true,
          script: async (ctx) => {
            // S12 sets first: the flag and the word's once key; its lines run after this menu.
            ctx.setFlag('c4WandaCalled');
            ctx.setFlag('once:wordRat');
            ratNext = true;
          },
        },
        {
          text: t('Wanda, Grandpa is tiny!', 'Wanda, Opa ist winzig!'),
          script: async (ctx) => say4(ctx, 'wandaclass', t('Tiny? Like Peanut? … Your family is FUNNY, Kit.', 'Winzig? Wie Peanut? … Deine Familie ist LUSTIG, Kit.')),
        },
        {
          text: t('Do you like football?', 'Magst du Fußball?'),
          script: async (ctx) => say4(ctx, 'wandaclass', t('No. Seven likes football. As a BED.', 'Nein. Sieben mag Fußball. Als BETT.')),
        },
        {
          text: t('Bye, Wanda!', 'Tschüss, Wanda!'),
          end: true,
          script: async (ctx) => say4(ctx, 'wandaclass', t('Bye, Kit!', 'Tschüss, Kit!')),
        },
      ],
    },
  },
};

/** S12 (spec §6.12), rows 2–5: the Rat call, after the choice (row 1, Kit's echo). */
async function ratCall(ctx: ScriptContext): Promise<void> {
  await say4(ctx, 'wandaclass', t("A mouse? Kit, I've got a RAT for you!", 'Eine Maus? Kit, ich hab einen RAT für dich!'));
  await kitSay(ctx, t('A RAT?! No, thank you!', 'Eine RATTE?! Nein, danke!'));
  await say4(ctx, 'wandaclass', t('Oh! "Rat" is German. It means a TIP!', 'Oh! „Rat“ ist Deutsch. Das heißt TIPP!'));
  await say4(ctx, 'wandaclass', t("My tip: Number Seven! We're coming!", 'Mein Tipp: Nummer Sieben! Wir kommen!'));
}

/** The Mum call (D3), by state. */
async function mumCall4(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  const HI = t('Hi, Mum!', 'Hi, Mama!');
  const HOME = t('Hello, love! Is Grandpa home?', 'Hallo, Schatz! Ist Opa zu Hause?');
  const SIX = t('Lovely! See you at six!', 'Schön! Bis um sechs!');
  if (on(s, 'c4Grown')) {
    await kitSay(ctx, t('Mum! Grandpa is home. And BIG!', 'Mama! Opa ist zu Hause. Und GROSS!'));
    await say4(ctx, 'mumvoice', t('Big? … Kit, drink some tea.', 'Groß? … Kit, trink einen Tee.'));
  } else if (!on(s, 'c4ParcelOpen')) {
    await kitSay(ctx, HI);
    await say4(ctx, 'mumvoice', HOME);
    await kitSay(ctx, t("There's a parcel. With HOLES.", 'Da ist ein Paket. Mit LÖCHERN.'));
    await say4(ctx, 'mumvoice', SIX);
  } else if (on(s, 'c4SignRead') && !on(s, 'c4SevenFree')) {
    await kitSay(ctx, t('Mum, I need a mouse!', 'Mama, ich brauche eine Maus!'));
    await say4(ctx, 'mumvoice', t('A MOUSE? Kit, NO more animals!', 'Eine MAUS? Kit, KEINE Tiere mehr!'));
  } else {
    await kitSay(ctx, HI);
    await say4(ctx, 'mumvoice', HOME);
    await kitSay(ctx, t('Yes! … A very small yes.', 'Ja! … Ein sehr kleines Ja.'));
    await say4(ctx, 'mumvoice', SIX);
  }
}

/** The parcel rings (D3, Grandpa before `c4ParcelOpen`): there is no ring sound, so three short beeps over 1 s. */
async function parcelRings(ctx: ScriptContext): Promise<void> {
  for (let i = 0; i < 3; i++) {
    ctx.sfx('pickup');
    await ctx.wait(333);
  }
}

/** Chapter 2's `call` (the voice beside Kit while `run` plays) for a voice
 *  this room lists; a room without it (not yet on `withC4Actors`) plays
 *  `run` without placing it (its lines then say nothing, with a dev warning)
 *  rather than throwing. */
async function call4(ctx: ScriptContext, voice: string, run: () => Promise<void>): Promise<void> {
  if (hasActor(ctx, voice)) return call(ctx, voice, run);
  if (import.meta.env.DEV) console.warn(`call4: "${voice}" is not in ${ctx.state.currentRoom} (use withC4Actors)`);
  await run();
}

/**
 * The `phone` item's chapter-4 `use` (D3; chapter 2's `phoneUse` hands over):
 * Kit's phone book, then the call after it has closed, then what the call
 * set off (S12's lines, then the turn `c4Arrive`). Peanut cannot phone.
 */
export async function phone4Use(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (s.activeChar === PEANUT) {
    await peanutSay4(ctx, G.NO_ENGLISH);
    return;
  }
  if (s.activeChar !== KIT) return;
  phonePick = null;
  ratNext = false;
  let rat = false;
  await phonePose4(ctx, true);
  try {
    await ctx.dialog('phone4');
    const p = phonePick as Phone4Pick | null;
    phonePick = null;
    switch (p) {
      case 'wanda':
        if (on(s, 'c4WandaCalled')) {
          await call4(ctx, 'wandaclass', () => say4(ctx, 'wandaclass', t("I'm coming, Kit! With Seven!", 'Ich komme, Kit! Mit Sieben!')));
          break;
        }
        await call4(ctx, 'wandaclass', async () => {
          await kitSay(ctx, t("Hello, Wanda! It's Kit.", 'Hallo, Wanda! Hier ist Kit.'));
          await say4(ctx, 'wandaclass', t("Hi, Kit! What's up?", 'Hi, Kit! Was gibt\'s?'));
          await ctx.dialog('phone4Wanda');
          rat = ratNext;
          ratNext = false;
          if (rat) await ratCall(ctx);
        });
        break;
      case 'mum':
        await call4(ctx, 'mumvoice', () => mumCall4(ctx));
        break;
      case 'grandpa':
        if (!on(s, 'c4ParcelOpen') && s.currentRoom === 'bedroom') {
          await parcelRings(ctx);
          await phonePose4(ctx, false);
          await kitSay(ctx, t('The parcel is RINGING!', 'Das Paket KLINGELT!'));
          await grandpaSay(ctx, t('Krrr… India… krrr…', 'Krrr … Indien … krrr …'));
          await kitSay(ctx, t("… Grandpa's phone is IN the parcel?", '… Opas Handy ist IM Paket?'));
          break;
        }
        await phonePose4(ctx, false);
        if (!on(s, 'c4ParcelOpen')) await kitSay(ctx, t('No answer. … Ring ring? From my room?', 'Keine Antwort. … Ring ring? Aus meinem Zimmer?'));
        else if (!on(s, 'c4Grown')) await kitSay(ctx, t('Grandpa is HERE. Tiny, but here.', 'Opa ist HIER. Winzig, aber hier.'));
        else await kitSay(ctx, t("Grandpa is in the kitchen. I don't need the phone!", 'Opa ist in der Küche. Ich brauche das Handy nicht!'));
        break;
      case 'grandma':
        await phonePose4(ctx, false);
        await kitSay(
          ctx,
          on(s, 'c4GrandmaSaw')
            ? t('Grandma is in the kitchen. I can TALK to her!', 'Oma ist in der Küche. Ich kann mit ihr REDEN!')
            : t("Grandma? … Her headphones. She can't hear it.", 'Oma? … Ihre Kopfhörer. Sie hört es nicht.')
        );
        break;
      case 'dad':
        await call4(ctx, 'dadvoice', async () => {
          await say4(ctx, 'dadvoice', t('La la la… la la la!', 'La la la … la la la!'));
          await kitSay(ctx, t("Dad's phone. It only sings.", 'Papas Handy. Das singt nur.'));
        });
        break;
    }
  } finally {
    await phonePose4(ctx, false);
  }
  // S12 ends with the turn `c4Arrive` (rest: S13, Wanda and Seven arrive).
  if (rat) giveTurn(ctx, 'c4Arrive');
}

// ---- the shared scenes: S8, S13, S14 (spec §6.8, §6.13, §6.14) ----------------------------

/** S8 (spec §6.8): the plan. Started by `planMeet` in the bedroom and the kitchen. */
async function planScene(ctx: ScriptContext): Promise<void> {
  const room = ctx.state.currentRoom;
  ctx.setFlag('c4PlanKnown');
  await ctx.cutscene(async () => {
    await c4Hooks.planStage[room]?.(ctx);
    if (room === 'kitchen') c4Hooks.stageKitchen?.(ctx, [KIT, PEANUT]);
    await kitSay(ctx, t('Grandpa! Are you OK?', 'Opa! Alles in Ordnung?'));
    await grandpaSay(ctx, t("I'm fine! So… what's the plan?", 'Mir geht\'s gut! Also … was ist der Plan?'));
    await kitSay(ctx, t('YOUR plan, Grandpa!', 'DEIN Plan, Opa!'));
    await grandpaSay(ctx, t('My plan? … Er… YES! The XXL capsule! In the attic!', 'Mein Plan? … Äh … JA! Die XXL-Kapsel! Auf dem Dachboden!'));
    await grandpaSay(ctx, t('And ONE drop of water. ONE! Not two!', 'Und EIN Tropfen Wasser. EINER! Nicht zwei!'));
    await kitSay(ctx, t('OK! The attic!', 'Okay! Der Dachboden!'));
  });
  // Row 9, no wait: a parked Peanut walks to his parking spot.
  const park = parkSpot(room, PEANUT);
  if (park && ctx.state.activeChar !== PEANUT && memberHere(ctx.state, PEANUT)) void moveMate(ctx, PEANUT, park);
}

/** S8's starter (§6.33): Grandpa found, the plan unknown, Kit and Peanut both here, nothing running. */
const planMeet: AmbientDef = {
  every: [300, 300],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s) || !idle(ctx) || (s.currentRoom !== 'bedroom' && s.currentRoom !== 'kitchen')) return;
    // Not under the entry's fade: the room is on screen first (and a dev jump
    // returns before the scene sets its flag).
    if (ctx.gameTime - c4Stage.enteredAt < 1000) return;
    if (!on(s, 'c4GrandpaFound') || on(s, 'c4PlanKnown')) return;
    if (!memberHere(s, KIT) || !memberHere(s, PEANUT) || !hasActor(ctx, KIT) || !hasActor(ctx, PEANUT)) return;
    await planScene(ctx);
  },
};

/**
 * S13 (spec §6.13): Wanda and Number Seven arrive in Kit's room — the rest of
 * the turn `c4Arrive`. Sets first `c4SevenFree` (Wanda keeps `wanda-mouse`
 * through `c4Stage.sevenOnWanda` until the hop). Ends with the turn `c4Kind`.
 */
async function wandaArrives(ctx: ScriptContext): Promise<void> {
  const room = ctx.state.currentRoom;
  ctx.setFlag('c4SevenFree');
  c4Stage.sevenOnWanda = true;
  await ctx.repaint();
  await ctx.showTitle(C4_LINES.TEN_MINUTES, 3500);
  if (room === 'kitchen') c4Hooks.stageKitchen?.(ctx, [KIT, 'wanda']);
  const entrance = c4Hooks.wandaEntrance[room];
  if (entrance) await entrance(ctx);
  else placeWanda4(ctx);
  await say4(ctx, 'wanda', C4_LINES.SORRY_LATE);
  await kitSay(ctx, C4_LINES.THATS_OK);
  await say4(ctx, 'wanda', t('Seven! Go and help Kit!', 'Sieben! Geh und hilf Kit!'));
  // The hop: Seven leaves Wanda's head and joins the party (the third picture).
  const hops = hasActor(ctx, SEVEN) && !ctx.state.party.includes(SEVEN);
  const w = ctx.actor('wanda');
  // Out of her hair in the very frame her picture loses him.
  if (hops) ctx.place(SEVEN, w.x, lineBottom(ctx, 'wanda') + 6, 'right');
  c4Stage.sevenOnWanda = false;
  void ctx.repaint();
  if (hops) {
    ctx.sfx('step');
    await hopTo(ctx, SEVEN, P(w.x + 30, w.y + 4), 500, 34, 'right');
    ctx.face(SEVEN, 'left');
    ctx.addToParty(SEVEN);
    engine.events.emit('party');
  }
  await sevenSay4(ctx, t('Squeak! (Hello, Kit!)', 'Piep! (Hallo, Kit!)'));
  await say4(ctx, 'wanda', t('Seven understands English. Watch. Seven: SIT!', 'Sieben versteht Englisch. Pass auf. Sieben: SITZ!'));
  await sevenSay4(ctx, t('Squeak. (No.)', 'Piep. (Nein.)'), 'arms');
  await say4(ctx, 'wanda', t('… A little.', '… Ein bisschen.'));
  c4Toast(ctx, TUTOR.T4);
  giveTurn(ctx, 'c4Kind');
}

/** Kit, Wanda and Peanut with Grandpa on his back, all in the picture (S14's start). */
function kindReady(ctx: ScriptContext): boolean {
  const s = ctx.state;
  return (
    c4(s) &&
    on(s, 'c4SevenFree') &&
    !c4Stage.sevenOnWanda &&
    grandpaRides(s) &&
    memberHere(s, KIT) &&
    memberHere(s, PEANUT) &&
    inView(ctx, KIT) &&
    inView(ctx, PEANUT) &&
    hasActor(ctx, 'wanda') &&
    inView(ctx, 'wanda')
  );
}

/** Actor `id` turns to actor `to`, if both are in this room. */
function faceTo(ctx: ScriptContext, id: string, to: string): void {
  if (hasActor(ctx, id) && hasActor(ctx, to)) ctx.face(id, ctx.actor(to).x < ctx.actor(id).x ? 'left' : 'right');
}

/** S14 (spec §6.14): the Kind gag, once (`once:wordKind`). */
async function kindGag(ctx: ScriptContext): Promise<void> {
  await ctx.once('wordKind', async () => {
    if (ctx.state.currentRoom === 'kitchen') c4Hooks.stageKitchen?.(ctx, [KIT, 'wanda', PEANUT]);
    // They look at Grandpa, on Peanut, then at each other.
    faceTo(ctx, KIT, PEANUT);
    faceTo(ctx, 'wanda', PEANUT);
    await kitSay(ctx, t('Wanda, this is my grandpa.', 'Wanda, das ist mein Opa.'));
    await say4(ctx, 'wanda', t('Your grandpa is so small! Like a Kind!', 'Dein Opa ist so klein! Wie ein Kind!'));
    faceTo(ctx, KIT, 'wanda');
    faceTo(ctx, 'wanda', KIT);
    await kitSay(ctx, t("Yes. He's very kind.", 'Ja. Er ist sehr nett. (Auf Englisch heißt „kind“: NETT!)'));
    await say4(ctx, 'wanda', t('No, a KIND! A child!', 'Nein, ein KIND! Ein kleines Kind!'));
    await grandpaSay(ctx, t("A child? I'm EIGHTY!", 'Ein Kind? Ich bin ACHTZIG!'));
  });
}

/** S14's starter (§6.33): in Kit's rooms, once all three are in the picture and nothing runs. */
const kindMeet: AmbientDef = {
  every: [300, 300],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s) || !idle(ctx) || on(s, 'once:wordKind') || !KIT_ROOMS.includes(s.currentRoom)) return;
    if (turnOpen(ctx, 'c4Kind') || turnOpen(ctx, 'c4Arrive')) return;
    if (kindReady(ctx)) await ctx.cutscene(() => kindGag(ctx));
  },
};

/** The rests of the shared turns: `c4Arrive` (S13) and `c4Kind` (S14, or nothing). */
const c4Turns: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s) || ctx.busy) return;
    if (turnTaken(ctx, 'c4Arrive')) {
      // Its speakers: Kit (and Wanda's actor in this room); else it comes back on a later entry.
      if (memberHere(s, KIT) && hasActor(ctx, KIT) && hasActor(ctx, 'wanda') && !on(s, 'c4SevenFree')) await ctx.cutscene(() => wandaArrives(ctx));
      return;
    }
    if (turnTaken(ctx, 'c4Kind') && kindReady(ctx)) await ctx.cutscene(() => kindGag(ctx));
  },
};

// ---- the hellos, the switch-in gag, Zzz, the toasts (spec §1.6.3) -------------------------

/** Play a pose for `ms` if the actor's set has it (staging). */
async function posePlay(ctx: ScriptContext, id: string, pose: string, ms: number): Promise<void> {
  if (poseExists(ctx, id, pose)) await ctx.animate(id, pose, ms);
}

/**
 * After a switch (spec §9.9): Kit walks to her parking spot if she was left
 * where she hides what the others need (`IN_THE_WAY`), as after her own try
 * at their job; so does Peanut from the mouse hole. Nowhere else: the animals
 * are small, and one waits under the leaf on purpose. The new spot is stored at once, so a save
 * or a room change on her way (or a switch into another room) finds her there.
 * On a room entry (`walk` false: `c4Enter`) she simply stands there: a switch
 * into another room is saved before `c4Hello` sees it, and a load is no switch.
 */
function stepAside(ctx: ScriptContext, walk = true): void {
  for (const id of [KIT, PEANUT] as const) memberAside(ctx, id, walk);
}

function memberAside(ctx: ScriptContext, id: C4Char, walk: boolean): void {
  const s = ctx.state;
  const room = charRoom(s, id);
  if (s.activeChar === id || !room || on(s, 'c4Grown')) return;
  const at = memberPos(ctx, id);
  const park = parkSpot(room, id);
  if (!at || !park || !IN_THE_WAY[id]?.[room]?.some(([from, to, above = Infinity]) => at.x >= from && at.x <= to && at.y < above)) return;
  // Kit beside Wanda in the bedroom, never on top of her (`wandaSpot4`).
  const wanda = id === KIT && room === s.currentRoom && placed(ctx, 'wanda') ? ctx.actor('wanda').x : null;
  const to = wanda !== null && Math.abs(wanda - park.x) < 50 ? P(wanda + 100, park.y) : park;
  const facing: Facing = to.x > at.x ? 'left' : 'right';
  s.chars[id].pos = to;
  s.chars[id].facing = facing;
  if (room !== s.currentRoom) return;
  if (!walk) return ctx.place(id, to.x, to.y, facing);
  const going = moveMate(ctx, id, to, facing).finally(() => {
    if (aside === going) aside = null;
  });
  if (id === KIT) aside = going;
}

/** A switch to `h.id` seen by `c4Hello`: the tutorial's hello, else the switch-in line; then the "next" toast after a fade. */
async function hello(ctx: ScriptContext, h: { id: string; prev: string; newRoom: boolean; parked: number }): Promise<void> {
  const s = ctx.state;
  const id = h.id as C4Char;
  if (s.activeChar !== id) return;
  if (id === PEANUT && on(s, 'c4PeanutFree') && (await ctx.once('c4Switched'))) {
    c4Toast(ctx, TUTOR.T1);
    await ctx.repaint();
    void posePlay(ctx, PEANUT, 'toot', 500);
  } else if (id === KIT && on(s, 'c4PeanutFree') && (await ctx.once('c4HelloKit'))) {
    c4Toast(ctx, TUTOR.T2_BACK);
    await ctx.repaint();
  } else if (id === SEVEN && (await ctx.once('c4HelloSeven'))) {
    c4Toast(ctx, TUTOR.T4_HELLO);
    void posePlay(ctx, SEVEN, 'peek', 500);
  } else if (h.parked >= 60000 && !greeted.has(id)) {
    greeted.add(id);
    await ctx.cutscene(() => activeSays(ctx, SWITCH_IN[id]));
  }
  if (h.newRoom) {
    const nt = nextToast(s, rowWho(s, c4Row(s)));
    if (nt) c4Toast(ctx, nt);
  }
}

/**
 * `c4Hello` (spec §1.6.3), every 200 ms in every chapter-4 room: compares the
 * active member with the last one seen; on a switch, once nothing runs, it
 * sends Kit (or Peanut) out of the others' way (`stepAside`) and greets (T1, the switch
 * back T2, T4, the switch-in gag, the "next" toast after a fade); a parked
 * Peanut in the picture says `Zzz…` after 45 s; the queued toasts follow each
 * other. A load or a developer jump does neither.
 */
const c4Hello: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s)) return;
    const now = ctx.gameTime;
    const room = s.currentRoom;
    if (lastSeen.state !== s || lastSeen.chars !== s.chars) {
      lastSeen = { state: s, chars: s.chars, active: s.activeChar, room };
      helloDue = null;
      for (const id of s.party) parkedAt[id] = now;
      return;
    }
    for (const id of s.party) if (parkedAt[id] === undefined) parkedAt[id] = now;
    if (s.activeChar !== lastSeen.active) {
      const parked = now - (parkedAt[s.activeChar] ?? now);
      parkedAt[lastSeen.active] = now;
      helloDue = { id: s.activeChar, prev: lastSeen.active, newRoom: room !== lastSeen.room, parked };
      lastSeen.active = s.activeChar;
    }
    lastSeen.room = room;
    if (engine.canSkipLine || engine.menuOpen) zzzQuietAt = now;
    drainToasts(ctx);
    if (!idle(ctx)) return;
    if (helloDue) {
      const h = helloDue;
      helloDue = null;
      stepAside(ctx);
      await hello(ctx, h);
      zzzQuietAt = ctx.gameTime; // its own scene (this ambient does not look while it runs)
      return;
    }
    // Zzz…: a parked Peanut in the picture, 45 s after he was last left, with 45 s without a scene or a line of his.
    const asleep = now - Math.max(parkedAt[PEANUT] ?? now, zzzQuietAt) >= 45000;
    if (memberHere(s, PEANUT) && s.activeChar !== PEANUT && on(s, 'c4PeanutFree') && !greeted.has(PEANUT) && asleep && inView(ctx, PEANUT)) {
      greeted.add(PEANUT);
      await peanutSay4(ctx, C4_LINES.ZZZ);
    }
  },
};

/**
 * Show the next queued toast once it may take the place of the one before. An
 * easy line whose step is done meanwhile goes: no toast asks for the dark gap
 * once Peanut is under the bed.
 */
function drainToasts(ctx: ScriptContext): void {
  const s = ctx.state;
  const done = (row?: C4Row) => !!row && !row.open(s);
  if (easyUp && done(easyUp.row)) {
    if (engine.uiScene.dropToast(easyUp.text)) toastFreeAt = ctx.gameTime;
    easyUp = null;
  }
  while (toastQueue.length && (toastQueue[0].state !== s || toastQueue[0].active !== s.activeChar || done(toastQueue[0].row))) toastQueue.shift();
  if (toastQueue.length && toastFree(ctx)) {
    const next = toastQueue.shift()!;
    showToast(ctx, next.text, next.row);
  }
}

/** The idle nudge's clock starts again (on every room entry). */
export function resetIdle(ctx: ScriptContext): void {
  nudged.clear();
  idleSince = ctx.gameTime;
  idleActs = ctx.playerActs;
  idleState = ctx.state;
}

/**
 * One look of the idle nudge (every second, chapters 4 and 5): 40 s without a
 * click (25 s in easy mode) with nothing running, and `hint` plays; once per
 * hint row (`row`) and room visit.
 */
export async function idleNudge(ctx: ScriptContext, row: () => string, hint: () => Promise<void>): Promise<void> {
  const s = ctx.state;
  const now = ctx.gameTime;
  const sel = `${engine.selectedVerb}|${engine.pendingItem}|${engine.pendingItemVerb}`;
  if (idleState !== s || idleActs !== ctx.playerActs || idleSel !== sel || !idle(ctx)) {
    idleState = s;
    idleActs = ctx.playerActs;
    idleSel = sel;
    idleSince = now;
    return;
  }
  if (now - idleSince < (ctx.easyMode ? 25000 : 40000)) return;
  idleSince = now;
  const key = `${row()}|${s.currentRoom}`;
  if (nudged.has(key)) return;
  nudged.add(key);
  await ctx.cutscene(hint);
}

/**
 * The idle nudge (spec §1.6.9, §4.3): the active member's own hint for the
 * row (its thought, or its switch line and the "next" toast), then the easy
 * line. Once per row and room visit.
 */
const c4Idle: AmbientDef = {
  every: [1000, 1000],
  run: async (ctx) => {
    if (!c4(ctx.state)) return;
    await idleNudge(ctx, () => c4Row(ctx.state).id, () => selfHint(ctx, false));
  },
};

/**
 * The shared ambients of every chapter-4 room: the hellos (`c4Hello`), the
 * idle nudge, the rests of `c4Arrive` / `c4Kind`, and the starters of S8
 * (bedroom, kitchen) and S14 (Kit's rooms) — each checks its own room. Put
 * them in the room's `ambients` behind `c4Started`:
 *
 *   get ambients() { return c4(engine.state) ? [...C4_AMBIENTS, ...MY_C4_AMBIENTS] : OLD; }
 */
export const C4_AMBIENTS: AmbientDef[] = [c4Hello, c4Idle, c4Turns, planMeet, kindMeet];

// ---- S0+S1: the seam and the opening (spec §1.3, §6.1) ------------------------------------

/**
 * `startChapter4` (spec §1.3): sets its state first (`c4Started`, the start
 * fix-up of the items), so Esc lands at the end of the opening: the roof's
 * `blackout` fades in (if the room has one), the title card, the bedroom at
 * `desk`, the time card, Kit's two lines, the parcel hops (`c4Hooks.parcelHop`),
 * Peanut's `Toot?`, and the turn `c4Open` (no rest). Callable from any
 * script (the tests call it from a dev scene).
 */
export async function startChapter4(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4Started');
  c4Items(ctx, true);
  try {
    const black = ctx.layerObj('blackout') as unknown as { setAlpha(a: number): unknown; alpha: number };
    black.setAlpha(0);
    await ctx.tween(black, { alpha: 1 }, 500);
  } catch {
    // A room without a blackout layer: straight to the card.
  }
  await ctx.showTitle(C4_LINES.TITLE, 3500);
  await ctx.goToRoom('bedroom', entryOf('bedroom', 'desk'));
  await ctx.showTitle(C4_LINES.MONDAY, 2500);
  await kitSay(ctx, C4_LINES.PARCEL_INDIA);
  await kitSay(ctx, C4_LINES.PARCEL_HOLES);
  await c4Hooks.parcelHop?.(ctx);
  await peanutSay4(ctx, C4_LINES.TOOT_Q, 'sniff');
  giveTurn(ctx, 'c4Open');
}

/**
 * The roof's round window from `done(s) && !c4Started` (spec §1.3): Kit's
 * line, then `startChapter4`, in the same interaction (no click can fall
 * between them). Its state is set before the line.
 */
export async function windowNow(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4Started');
  c4Items(ctx, true);
  await say4(ctx, ctx.state.activeChar, C4_LINES.WINDOW_NOW);
  await startChapter4(ctx);
}

// ---- items (spec §3, §3.1) ----------------------------------------------------------------

/** The active member's own line for an item: by member, else its "Look at own item" default. */
function byMember(lines: Partial<Record<C4Char, ScriptOrLine>>): Script {
  return async (ctx) => {
    const l = lines[ctx.state.activeChar as C4Char];
    if (typeof l === 'function') return l(ctx);
    await activeSays(ctx, l ?? engine.strings.itemLook(''));
  };
}

/** The three new items (spec §3): `lamp`, `marble`, `xxl`. */
export const C4_ITEMS: Record<string, ItemDef> = {
  lamp: {
    id: 'lamp',
    name: t('lamp', 'Lampe'),
    icon: 'icon-lamp',
    lookAt: byMember({ player: t('My elephant lamp. Its cable is VERY long.', 'Meine Elefantenlampe. Ihr Kabel ist SEHR lang.') }),
    use: byMember({ player: ITEM_ELSEWHERE.lamp.player! }),
  },
  marble: {
    id: 'marble',
    name: t('marble', 'Murmel'),
    icon: 'icon-marble',
    lookAt: byMember({ player: G.MARBLE_KIT, peanut: t('Toot! (Blue. Round. Hard. Shiny!)', 'Töröö! (Blau. Rund. Hart. Glänzend!)') }),
  },
  xxl: {
    id: 'xxl',
    name: t('XXL capsule', 'XXL-Kapsel'),
    icon: 'icon-xxl',
    lookAt: byMember({
      player: t("Grandpa's XXL capsule. ONE drop. Not two!", 'Opas XXL-Kapsel. EIN Tropfen. Nicht zwei!'),
      peanut: t("Toot. (Grandpa's holding it UP. Like a prize!)", 'Töröö. (Opa hält sie HOCH. Wie einen Preis!)'),
      numberseven: t('Squeak. (The purple sausage. It rolls funny.)', 'Piep. (Die lila Wurst. Sie rollt komisch.)'),
    }),
    use: byMember({
      player: G.ME_BIG,
      peanut: async (ctx) => void (await grandpaSay(ctx, t('Not yet! First: UNDER the leaf. Then ONE drop!', 'Noch nicht! Erst: UNTER das Blatt. Dann EIN Tropfen!'))),
      numberseven: (ctx) => activeSays(ctx, engine.strings.defaultResponses.use),
    }),
  },
};

/** Chapter 4's looks of the chapter-1–3 items it keeps (spec §3). */
const ITEM_LOOKS: Record<string, (s: GameState) => Partial<Record<C4Char, string>>> = {
  phone: () => ({
    player: t("My phone! Phew. It's OK.", 'Mein Handy! Puh. Alles gut.'),
    peanut: t("Toot! (Kit's phone. It talks to people!)", 'Töröö! (Kits Handy. Es redet mit Leuten!)'),
  }),
  // A week old by now (chapter 1's look says "one day old").
  peanut: (s) => ({
    player: on(s, 'c4GrandpaLost')
      ? t("Peanut. On my head. He's worried about Grandpa.", 'Peanut. Auf meinem Kopf. Er macht sich Sorgen um Opa.')
      : t("This is Peanut. He's ONE WEEK old! He likes peanuts. He doesn't like mice.", 'Das ist Peanut. Er ist EINE WOCHE alt! Er mag Erdnüsse. Er mag keine Mäuse.'),
  }),
  peanuts: () => ({ player: t('A bag of peanuts. For Peanut.', 'Eine Tüte Erdnüsse. Für Peanut.') }),
};

/**
 * Chapter 4's item pairs (inventory item on inventory item), by the item
 * whose `combine` the engine reads (it looks both ways): `peanuts` with
 * `peanut` while Peanut still rides on Kit's head (his toot has no meaning
 * yet: §6.4 row 4). Chapters 1–3's pairs of these items are not used.
 */
const ITEM_PAIRS: Record<string, Record<string, ScriptOrLine>> = {
  peanuts: {
    peanut: async (ctx) => {
      await kitSay(ctx, t('One peanut for you, Peanut.', 'Eine Erdnuss für dich, Peanut.'));
      await peanutSay4(ctx, C4_LINES.TOOT, 'toot');
    },
  },
};

/**
 * The game's items with chapter 4's looks for `phone`, `peanut` and `peanuts`
 * (spec §3) and its item pairs (`ITEM_PAIRS`): a copy of each with `lookAt`
 * and `combine` getters that read `c4Started` (the other fields, getters
 * too, are kept). `index.ts` wraps the merged items with it.
 */
export function withC4ItemLooks(items: Record<string, ItemDef>): Record<string, ItemDef> {
  const out: Record<string, ItemDef> = { ...items };
  for (const id of new Set([...Object.keys(ITEM_LOOKS), ...Object.keys(ITEM_PAIRS)])) {
    const orig = items[id];
    if (!orig) continue;
    const looks = ITEM_LOOKS[id];
    const pairs = ITEM_PAIRS[id];
    const copy = {} as ItemDef;
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(orig))) {
      if (!(k === 'lookAt' && looks) && !(k === 'combine' && pairs)) Object.defineProperty(copy, k, d);
    }
    if (looks) {
      Object.defineProperty(copy, 'lookAt', {
        enumerable: true,
        get: () => (engine.state && c4(engine.state) ? byMember(looks(engine.state)) : orig.lookAt),
      });
    }
    if (pairs) {
      Object.defineProperty(copy, 'combine', { enumerable: true, get: () => (engine.state && c4(engine.state) ? pairs : orig.combine) });
    }
    out[id] = copy;
  }
  return out;
}

/** The items chapter 4 knows (§3.1 rule 7: anything else goes). */
const C4_KEEP = ['phone', 'peanut', 'peanuts', 'lamp', 'marble', 'xxl'];

/**
 * `c4Items` (spec §3.1): the item fix-up, per member, idempotent. In
 * `c4Enter` (every entry, a load, a jump) and at the start of every scene
 * that moves an item. `start` (only in `startChapter4`): Kit's inventory
 * becomes exactly `phone`, `peanut`, `peanuts`. Emits `party` when Peanut's
 * inventory changed. Decisions: the phone goes to Kit when nobody has it
 * outside its lost stretch (also before `c4GrandpaLost`); `peanuts` is
 * Kit's only; the capsule goes before `c4MatchWon` too; it goes to Seven
 * only once he is in the party.
 */
export function c4Items(ctx: ScriptContext, start = false): void {
  const s = ctx.state;
  if (!c4(s) || on(s, 'c5Started')) return; // chapter 5 mends its own (`c5Items`)
  const inv = (id: string): string[] => (s.party.includes(id) ? (s.chars[id]?.inventory ?? []) : []);
  const before = inv(PEANUT).join(',');
  const has = (id: string, item: string) => inv(id).includes(item);
  const anyone = (item: string) => s.party.some((id) => has(id, item));
  const take = (item: string, id: string) => {
    if (has(id, item)) ctx.removeItem(item, id);
  };
  const takeAll = (item: string) => s.party.forEach((id) => take(item, id));
  const give = (item: string, id: string) => {
    if (s.party.includes(id) && !has(id, item)) ctx.addItem(item, { silent: true, char: id });
  };
  const toKit = (item: string, from: string) => {
    if (has(from, item)) {
      take(item, from);
      give(item, KIT);
    }
  };
  // 1 + 7: the start, and anything chapter 4 does not know.
  for (const id of [...s.party]) {
    for (const item of [...inv(id)]) {
      if (!C4_KEEP.includes(item) || (start && id === KIT && !['phone', 'peanut', 'peanuts'].includes(item))) take(item, id);
    }
  }
  if (start) {
    // Exactly phone, peanut, peanuts, in this order (chapter 3 ends with the peanuts before Peanut).
    for (const item of ['phone', 'peanut', 'peanuts']) take(item, KIT);
    for (const item of ['phone', 'peanut', 'peanuts']) give(item, KIT);
  }
  // 2: Peanut.
  if (!on(s, 'c4PeanutFree')) give('peanut', KIT);
  else takeAll('peanut');
  // 3: the phone.
  const phoneLost = on(s, 'c4GrandpaLost') && !on(s, 'c4PhoneFound');
  if (phoneLost) takeAll('phone');
  else {
    toKit('phone', SEVEN);
    if (!anyone('phone')) give('phone', KIT);
  }
  // 4: the lamp.
  if (on(s, 'c4Lamp')) takeAll('lamp');
  else {
    toKit('lamp', PEANUT);
    toKit('lamp', SEVEN);
  }
  // 5: the marble.
  if (on(s, 'c4MarbleIn')) takeAll('marble');
  else if (has(SEVEN, 'marble')) {
    take('marble', SEVEN);
    give('marble', PEANUT);
  }
  // 6: the capsule.
  if (on(s, 'c4Grown') || !on(s, 'c4MatchWon')) takeAll('xxl');
  else if (!anyone('xxl')) give('xxl', SEVEN);
  // The peanuts are Kit's.
  toKit('peanuts', PEANUT);
  toKit('peanuts', SEVEN);
  if (inv(PEANUT).join(',') !== before) engine.events.emit('party');
}

// ---- the defaults per member (spec §1.6.6; strings.ts reads them) -------------------------

/** The animals' defaults, per verb and per string (§1.6.6). Kit's stay the game's. */
const ANIMAL_DEFAULTS: Record<'peanut' | 'numberseven', Record<string, string>> = {
  peanut: {
    lookat: t('Toot? (What is it? Can I eat it?)', 'Töröö? (Was ist das? Kann man das essen?)'),
    lookat2: t('Toot. (Sniff, sniff… Not food. Boring.)', 'Töröö. (Schnupper, schnupper … Kein Essen. Langweilig.)'),
    talkto: t('Toot! (Hello!) … (No answer.)', 'Töröö! (Hallo!) … (Keine Antwort.)'),
    use: t("Toot. (My trunk is too short. I'm a BABY!)", 'Töröö. (Mein Rüssel ist zu kurz. Ich bin ein BABY!)'),
    pickup: t('Toot! (Too big for my trunk!)', 'Töröö! (Zu groß für meinen Rüssel!)'),
    push: t("Toot! (Hnnng! … I'm a SMALL elephant.)", 'Töröö! (Hmmpf! … Ich bin ein KLEINER Elefant.)'),
    pull: t('Toot! (Pull, pull… Now my trunk is LONG!)', 'Töröö! (Zieh, zieh … Jetzt ist mein Rüssel LANG!)'),
    open: t("Toot. (I can't open it. No hands!)", 'Töröö. (Ich kann das nicht öffnen. Keine Hände!)'),
    close: t("Toot? (Close it? It isn't open.)", 'Töröö? (Zumachen? Es ist nicht offen.)'),
    give: t("Toot. (No. It's MINE now.)", 'Töröö. (Nein. Das ist jetzt MEINS.)'),
    cantReach: t('Toot? (Too far for my little legs.)', 'Töröö? (Zu weit für meine kleinen Beine.)'),
    noEffect: t('Toot? (Nothing. … Maybe a BIGGER toot?)', 'Töröö? (Nichts. … Vielleicht ein GRÖSSERES Töröö?)'),
    notWanted: t('Toot! (Nobody wants it. More for me!)', 'Töröö! (Keiner will es. Mehr für mich!)'),
    noCombine: t("Toot? (Those two? I'm ONE WEEK old!)", 'Töröö? (Die zwei? Ich bin EINE WOCHE alt!)'),
    itemLook: t('Toot! (Mine!)', 'Töröö! (Meins!)'),
  },
  numberseven: {
    lookat: t('Squeak? (Is it cheese? … No.)', 'Piep? (Ist das Käse? … Nein.)'),
    lookat2: t('Squeak. (Not cheese. Next!)', 'Piep. (Kein Käse. Weiter!)'),
    talkto: t("Squeak? (Hello? … It can't speak Mouse.)", 'Piep? (Hallo? … Es kann kein Mäusisch.)'),
    use: t('Squeak. (My paws are too small. … But CUTE.)', 'Piep. (Meine Pfoten sind zu klein. … Aber SÜSS.)'),
    pickup: t("Squeak! (Too heavy! I'm a MOUSE!)", 'Piep! (Zu schwer! Ich bin eine MAUS!)'),
    push: t('Squeak! (Push… push… I need a BIGGER mouse.)', 'Piep! (Schieb … schieb … Ich brauche eine GRÖSSERE Maus.)'),
    pull: t("Squeak! (I'm pulling with my teeth! … No.)", 'Piep! (Ich zieh mit den Zähnen! … Nein.)'),
    open: t("Squeak. (I can't open it. Tiny paws!)", 'Piep. (Ich kann das nicht öffnen. Winzige Pfoten!)'),
    close: t('Squeak? (Close it? Mice never close things.)', 'Piep? (Zumachen? Mäuse machen nie was zu.)'),
    give: t('Squeak! (No! Mice keep things!)', 'Piep! (Nein! Mäuse behalten alles!)'),
    cantReach: t('Squeak? (Too far for a little mouse.)', 'Piep? (Zu weit für eine kleine Maus.)'),
    noEffect: t('Squeak? (Nothing. … Boring!)', 'Piep? (Nichts. … Langweilig!)'),
    notWanted: t('Squeak! (Nobody wants it. Fine!)', 'Piep! (Keiner will es. Na gut!)'),
    noCombine: t("Squeak? (Those two? … Mice don't DO that.)", 'Piep? (Die zwei? … So was machen Mäuse NICHT.)'),
    itemLook: t('Squeak! (Mine!)', 'Piep! (Meins!)'),
  },
};

/** The animal whose defaults apply now (chapter 4, Peanut or Seven active), or null (Kit's: the game's own). */
function animalNow(): 'peanut' | 'numberseven' | null {
  const s = engine.state;
  if (!s || !c4(s)) return null;
  return s.activeChar === PEANUT || s.activeChar === SEVEN ? s.activeChar : null;
}

/**
 * `strings.ts`'s getters read this (spec §1.6.6): the active animal's
 * default for `key` (a verb, or `cantReach`, `noEffect`, `notWanted`,
 * `noCombine`), or null for Kit's (the game's own) and outside chapter 4.
 * The animals' Look at alternates its two lines (counted per read).
 */
export function c4Default(key: string): string | null {
  const a = animalNow();
  if (!a) return null;
  if (key === 'lookat') return ANIMAL_DEFAULTS[a][lookCount++ % 2 === 0 ? 'lookat' : 'lookat2'];
  return ANIMAL_DEFAULTS[a][key] ?? null;
}

/** `strings.ts`'s `itemLook`: the active animal's "Look at own item" (`Toot! (Mine!)`), or null for Kit's. */
export function c4ItemLook(): string | null {
  const a = animalNow();
  return a ? ANIMAL_DEFAULTS[a].itemLook : null;
}

// ---- water, a running gag (spec §1.6.6) ---------------------------------------------------

const W = {
  LOVE: t('Toot! (Sniff… WATER! I LOVE water!)', 'Töröö! (Schnupper … WASSER! Ich LIEBE Wasser!)'),
  DRINK: t('Toot! (Just one little drink…)', 'Töröö! (Nur ein kleiner Schluck …)'),
  NO_MORE: t('Peanut! No MORE water!', 'Peanut! Kein Wasser MEHR!'),
  SORRY: t('Toot. (Sorry.)', 'Töröö. (Tschuldigung.)'),
  CANAL: t('Toot. (… No. Remember the canal!)', 'Töröö. (… Nein. Denk an den Kanal!)'),
  SEVEN: t('Squeak! (Water? Wet fur? No, thank you!)', 'Piep! (Wasser? Nasses Fell? Nein, danke!)'),
};

/**
 * Peanut at any water (spec §1.6.6): `'look'` — he loves it; `'use'` (Use or
 * Pick up) — one little drink, and Kit stops him if she is in the room, else
 * he stops himself. For a room's tables: `{ peanut: { lookat: (ctx) => peanutWater(ctx, 'look') } }`.
 */
export async function peanutWater(ctx: ScriptContext, kind: 'look' | 'use'): Promise<void> {
  if (kind === 'look') return peanutSay4(ctx, W.LOVE);
  await peanutSay4(ctx, W.DRINK);
  if (memberHere(ctx.state, KIT) && hasActor(ctx, KIT)) {
    await kitSay(ctx, W.NO_MORE);
    await peanutSay4(ctx, W.SORRY);
  } else await peanutSay4(ctx, W.CANAL);
}

/** Seven at any water (spec §1.6.6). */
export async function sevenWater(ctx: ScriptContext): Promise<void> {
  await sevenSay4(ctx, W.SEVEN);
}

// ---- the dialogs (D3, D10, D11) -----------------------------------------------------------

/** The shared chapter-4 dialogs, for `index.ts` (checked there against the rooms' own). */
export const C4_DIALOGS: Record<string, DialogDef> = { phone4, phone4Wanda, c4Wanda, c4Grandpa };

// ---- c4Enter / c4Exit (spec §9.7) ---------------------------------------------------------

/**
 * Every chapter-4 room's `onEnter`, right after `dropTurn()` (spec §9.7):
 *
 *   onEnter: async (ctx) => { dropTurn(); if (c4(ctx.state)) return c4Enter(ctx, 'bedroom'); … }
 *
 * It takes the `arrival` (and clears it), resets the visit's module state,
 * mends the items (`c4Items`), stands a Kit who is in the animals' way on her
 * parking spot (`stepAside`), puts the actors that are not there at
 * `AWAY` (`mouse`, `seven`, `dad`, the voices, `peanutonkit` once Peanut is
 * free, the `peanut` / `numberseven` NPCs while they are not members) and
 * the state actors on their spots (tiny Grandpa, big Grandpa), places
 * Wanda (`placeWanda4`), plays the room's music, mirrors `c4UnderLeaf`, gives
 * `c4Arrive` again where Kit is, emits `party`, and last runs the room's
 * own `c4Hooks.enter[room](ctx, arrival)`.
 */
export async function c4Enter(ctx: ScriptContext, room: string): Promise<void> {
  const s = ctx.state;
  const arr = arrival;
  arrival = null;
  greeted.clear();
  zzzQuietAt = ctx.gameTime;
  c4Stage.hopPending = false;
  c4Stage.sevenOnWanda = false;
  c4Stage.clueThisVisit = false;
  c4Stage.dropFalling = false;
  c4Stage.enteredAt = ctx.gameTime;
  resetIdle(ctx);
  c4Items(ctx);
  stepAside(ctx, false);
  const away = (id: string) => {
    if (hasActor(ctx, id)) ctx.place(id, AWAY.x, AWAY.y);
  };
  for (const id of ['mouse', 'seven', 'dad', 'kitvoice', 'wandaclass', 'peanutvoice', 'micevoice', 'grandpavoice', 'mumvoice', 'dadvoice', 'dollopvoice', 'everybody', 'cuckoo']) {
    if (id !== 'cuckoo' || room !== 'attic') away(id);
  }
  if (on(s, 'c4PeanutFree')) away('peanutonkit');
  if (!s.party.includes(PEANUT)) away(PEANUT);
  if (!s.party.includes(SEVEN)) away(SEVEN);
  // The state actors of §2.0.
  if (hasActor(ctx, 'tinygrandpa')) {
    if (room === 'bedroom' && on(s, 'c4ParcelOpen') && !on(s, 'c4GrandpaLost')) ctx.place('tinygrandpa', 500, 236, 'down');
    else if (room === 'underbed' && on(s, 'c4GrandpaLost') && !on(s, 'c4GrandpaFound')) ctx.place('tinygrandpa', 640, 318, 'down');
    else away('tinygrandpa');
  }
  if (hasActor(ctx, 'grandpa')) {
    if (room === 'kitchen' && on(s, 'c4Grown')) {
      if (on(s, 'chapter4Done')) ctx.place('grandpa', 965, 370, 'left');
      else ctx.place('grandpa', 760, 426, 'left');
    } else away('grandpa');
  }
  placeWanda4(ctx);
  const music = c4Music(s, room);
  if (music) ctx.playMusic(music);
  const under = peanutUnderLeaf(ctx);
  if (on(s, 'c4UnderLeaf') !== under) ctx.setFlag('c4UnderLeaf', under);
  if (on(s, 'c4WandaCalled') && !on(s, 'c4SevenFree') && memberHere(s, KIT) && KIT_ROOMS.includes(room)) giveTurn(ctx, 'c4Arrive');
  engine.events.emit('party');
  await c4Hooks.enter[room]?.(ctx, arr);
}

/** The music of a chapter-4 room (spec §9.4). */
export function c4Music(s: GameState, room: string): string | null {
  if (room === 'kitchen' && on(s, 'c4Grown')) return 'c4-finale';
  if (room === 'attic') return 'c4-rain-roof';
  if (KIT_ROOMS.includes(room)) return 'c4-rain';
  if (room === 'underbed') return 'c4-under';
  if (room === 'mousetown') return 'c4-mousemarch';
  return null;
}

/**
 * Every chapter-4 room's `onExit` (spec §9.7): the turn ends with the room,
 * and the room's own `c4Hooks.exit[room]`. It never reads `ctx.player` or
 * the active member (a switch sets the new one before the old room's exit).
 *
 *   onExit: async (ctx) => { if (c4(ctx.state)) return c4Exit(ctx, 'bedroom'); … }
 */
export async function c4Exit(ctx: ScriptContext, room: string): Promise<void> {
  dropTurn();
  await c4Hooks.exit[room]?.(ctx);
}
