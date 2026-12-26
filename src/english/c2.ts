import { engine } from '../engine/Engine';
import { GAME_W } from '../engine/constants';
import type { GameState } from '../engine/GameState';
import type { ScriptContext } from '../engine/ScriptContext';
import type { AssetManifest, DialogChoice, DialogDef, DialogNode, Facing, HotspotDef, RoomActorPlacement, Script, ScriptOrLine, Vec2 } from '../engine/types';
import { KIT_PHONE_CAST } from './art/cast/kit';
import { WANDA_CAST, WANDA_MOUSE_CAST } from './art/cast/wanda';
import { c3GoalLines, peanutSay } from './c3';
import { c4GoalLines, c4KitX, c4TalkToWanda, c4WandaHint, kitSay, phone4Use, placeWanda4, wandaInView4, wandaSpot4 } from './c4';
import { c5GoalLines } from './c5';
import { t } from './lang';
import { takeFollow, wandaComesIn, wandaComesTo, wandaSettled } from './moves';

/**
 * Chapter 2, "A Very Big Problem": what every chapter-2 room shares (spec
 * chapter2-spec.md §1.6, §1.7, §2.2, §3, §4.4, §5.4, §5.5, §6.1).
 *
 * - Wanda and Number Seven: her spots, her hotspot, her dialog `wanda2` with
 *   "What now, Wanda?" (`goalHint`, the hint system of the whole chapter);
 * - the phone: `phoneUse` (the `phone` item's chapter-2 `use`), the phone
 *   book and the calls (`grandpaPhone`, `mumPhone`, `dad2`), Dad's high note
 *   (`highNote`) and the school call's aftermath;
 * - the actor and asset lists every chapter-2 room adds (`withC2Actors`,
 *   `withC2Casts`), `easy`, `finaleItems`.
 *
 * The dialogs are registered in `index.ts` (`C2_DIALOGS`). This file never
 * imports a room module: the rooms import it, and a cycle would hit a
 * temporal-dead-zone error at load time. What only a room can stage (its
 * art, its cutscenes) it hands in through `c2Hooks` at import time:
 *
 *   import { c2Hooks } from '../c2';
 *   c2Hooks.untangle = untangle;
 *
 * Chapter 3 (chapter3-spec.md) reuses all of this; its parts here (Wanda's
 * spots and item reactions, `goalLines` → `c3GoalLines`, the `wanda2` rows,
 * the calls) are gated by `c3Started`. `c3.ts` and this file import each
 * other: safe only while neither uses the other's exports at its top level
 * (keep every use inside a function body). Chapter 4 (chapter4-spec.md
 * §9.7) likewise: `c4.ts` and this file import each other, and every
 * chapter-4 hand-over here (`goalLines` → `c4GoalLines`, Talk to Wanda →
 * D10, the phone → `phone4`, Wanda's spot by Kit's stored position) is
 * gated by `c4Started`; chapter 5's (`goalLines` → `c5GoalLines`) by `c5Started`.
 *
 * The rule of all chapter-2 dialogs (spec §5): no cutscene and no second
 * dialog inside a dialog choice. A choice that needs one ends the dialog and
 * sets a module variable; the code that opened the dialog acts on it after
 * `ctx.dialog()` has returned (Esc can fast-forward only then).
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (s: GameState, k: string): boolean => !!s.getFlag(k);

/** Off-screen: where actors wait while the room has no use for them. */
export const AWAY: Vec2 = P(-300, 430);

// ---- hooks: what the rooms stage for the shared code ----------------------------------------

export interface C2Hooks {
  /** canal, optional: replaces the default `afterSchoolCall` (Wanda's
   *  "Mrs Dollop is coming, too?…" and Kit's "Shhh!"), e.g. to stage it. */
  afterSchoolCall?: Script;
  /** bedroom: the hatch drops open (spec §4.2 B2, step 1–2). Called by
   *  `highNote` right after the shake and thunder, with `hatchOpen` already
   *  set and the pointer back in the inventory: swing the lamp, puff the
   *  dust, show the hatch dropping (repaint when you like; `highNote`
   *  repaints after the hook anyway). Then `highNote` plays the ACHOOs,
   *  "Bless you!" and Kit's lines. Unset: just the repaint. */
  hatchDrops?: Script;
  /** bedroom, optional cameo: fade Dad's `dadpeek` layer in (`show` true)
   *  before his "Bless you!", and out (false) after it. */
  dadPeek?: (ctx: ScriptContext, show: boolean) => Promise<void>;
  /** attic, optional: dust falls from the beams when Dad's high note shakes
   *  the house (before the ACHOOs). */
  atticDust?: Script;
  /** attic: A1b, Wanda untangles the fairy lights with Number Seven (spec
   *  §4.2 A1b). Run when Kit gives or uses `fairylights` on Wanda in the
   *  attic. Unset (or outside the attic): Wanda's "Let's find a socket" line. */
  untangle?: Script;
  /** attic: open the `fetch` dialog (with its easy line, spec §5.10). Run
   *  after `wanda2` has closed with "Can Number Seven get the ball,
   *  please?" (Wanda has just said "Yes! Tell him which thing…"). Unset: the
   *  dialog `fetch` alone, if it exists. */
  fetch?: Script;
}

/** Filled by the room modules at import time (see the file comment). */
export const c2Hooks: C2Hooks = {};

// ---- lines used in more than one place ----------------------------------------------------

const SQUEAK = t('Squeak!', 'Piep!');
const ACHOO = t('ACHOO!', 'HATSCHI!');
const BLESS_YOU = t('Bless you!', 'Gesundheit!');

/**
 * Kit's easy-mode hint lines: every KIT easy line of spec §4.2 and §4.4, by
 * step. `goalHint` uses the §4.4 ones; use the same constants wherever a step
 * plays an easy line, so each keeps its one German: `await easy(ctx, EASY.B1)`.
 * The plain keys are §4.4's rows (`M1` is row M1's line, which step M2 plays
 * at the crowd); the suffixed ones are the step-only lines.
 */
export const EASY = {
  /** CL1's first easy line: the classroom opening's last line (easy only,
   *  spec §1), then "after any Talk to the class" (§4.2 CL1). */
  CL1_OPEN: t("The class only listens to Mrs Twigg. Where's her pointer?", 'Die Klasse hört nur auf Frau Twigg. Wo ist ihr Zeigestock?'),
  /** CL1's easy line "from the second time" (§4.2 CL1), and §4.4 row 1. */
  CL1: t("Mrs Twigg's pointer is under her desk! Let's pick it up.", 'Frau Twiggs Zeigestock liegt unter ihrem Pult! Heben wir ihn auf.'),
  CL2: t(
    `Let's tap the board with the pointer. Then I say Mrs Twigg's words: "Open your books at page seven."`,
    'Klopfen wir mit dem Zeigestock an die Tafel. Dann sage ich Frau Twiggs Worte: „Schlagt eure Bücher auf Seite sieben auf.“'
  ),
  /** Also the classroom door's line. */
  BUS: t("Let's go! Bus thirty!", 'Los geht\'s! Bus dreißig!'),
  /** At the crowd on the market steps (M2), and §4.4 row M1. */
  M1: t("Mr Bellows is the loudest man in London! Let's ask him for help.", 'Herr Bellows ist der lauteste Mann in London! Bitten wir ihn um Hilfe.'),
  M2: t(
    `Steve! A statue can watch a stall! But first he needs a nice word: "You're the best statue in London!"`,
    'Steve! Eine Statue kann auf einen Stand aufpassen! Aber zuerst braucht er ein nettes Wort: „Sie sind die beste Statue in London!“'
  ),
  /** Step M1: Steve's dialog, the next time it opens after `steveSadTold`. */
  M1_NICE: t(`Let's say: "You're the best statue in London!"`, 'Sagen wir: „Sie sind die beste Statue in London!“'),
  /** Step M2: after `bellowsAsked` (the short form of §4.4 row M2's line). */
  M2_SHORT: t('Steve! A statue can watch a stall!', 'Steve! Eine Statue kann auf einen Stand aufpassen!'),
  M3: t(`Let's ask Mr Bellows: "Can you help me, please?"`, 'Fragen wir Herrn Bellows: „Können Sie mir bitte helfen?“'),
  M4: t(`Let's say to Mr Bellows: "Steve can watch your stall!"`, 'Sagen wir zu Herrn Bellows: „Steve kann auf Ihren Stand aufpassen!“'),
  B1: t("Mrs Twigg's pointer is long! Let's use the pointer with the cord.", 'Frau Twiggs Zeigestock ist lang! Benutzen wir den Zeigestock mit der Schnur.'),
  B2: t(
    "Dad's high note shakes the house! Let's phone Dad. Or talk to the door: he's downstairs.",
    'Papas hoher Ton bringt das Haus zum Wackeln! Rufen wir Papa an. Oder reden wir mit der Tür: Er ist unten.'
  ),
  /** A1 easy line 1: the dark (region, Look, first entry). */
  A1_LIGHTS: t("Lots of little lights… Christmas! Let's look in the CHRISTMAS box!", 'Viele kleine Lichter … Weihnachten! Schauen wir in die WEIHNACHTS-Kiste!'),
  /** A1 easy line 2: the knot. */
  A1_KNOT: t("Let's give the fairy lights to Wanda. Four hands are better than two!", 'Geben wir Wanda die Lichterkette. Vier Hände sind besser als zwei!'),
  /** A1 easy line 3: the long lights. */
  A1_SOCKET: t("There's a socket next to the hatch!", 'Neben der Luke ist eine Steckdose!'),
  /** A2: Grandpa's age. */
  A2: t(
    `Let's look in the PHOTOS box. Or phone Grandpa and ask: "How old are you?"`,
    'Schauen wir in die FOTO-Kiste. Oder wir rufen Opa an und fragen: „Wie alt bist du?“'
  ),
  /** A3 easy 1: which sheet. */
  A3_SHEET: t("Mum's note: between the tree and the horse. Let's pull that sheet!", 'Mamas Zettel: zwischen dem Baum und dem Pferd. Ziehen wir an dem Laken!'),
  /** A3 easy 2: the number lock. */
  A3_LOCK: t('Grandpa is eighty. Eight and zero!', 'Opa ist achtzig. Acht und null!'),
  /** A3 easy 3: the tin's password. */
  A3_TIN: t("Grandpa's son is my dad. And his daughter is me! K-I-T!", 'Opas Sohn ist mein Papa. Und seine Tochter bin ich! K-I-T!'),
  /** A3 easy 4: after the tray. */
  A3_TRAY: t("Let's follow the footprints!", 'Folgen wir den Fußspuren!'),
  /** A4: a new ball for the mice. */
  A4: t(
    "A new ball for the mice! A gold one! There's a gold ball on the Christmas tree!",
    'Ein neuer Ball für die Mäuse! Ein goldener! Am Weihnachtsbaum hängt eine goldene Kugel!'
  ),
  /** A4: in `fetch`, before the first choice. */
  A4_FETCH: t('He needs all three words: small, round, gold!', 'Er braucht alle drei Wörter: klein, rund, golden!'),
  /** §4.4 row 14: the gold ball in hand. */
  A4_GIVE: t("Let's give the gold ball to the mice!", 'Geben wir den Mäusen die goldene Kugel!'),
  C: t("His favourite food? Peanuts, of course! Let's use the capsule with the peanuts.", 'Sein Lieblingsessen? Erdnüsse, natürlich! Benutzen wir die Kapsel mit den Erdnüssen.'),
  /** §4.4 row 18 (at the canal Kit says her plan herself: the club can catch Peanut). */
  CANAL: t(
    "Let's phone the school. And Mrs Twigg loves clocks: look at the station clock!",
    'Rufen wir in der Schule an. Und Frau Twigg liebt Uhren: Schau auf die Uhr an der Station!'
  ),
  F1: t("Let's phone the school! Mrs Dollop can tell Grandma.", 'Rufen wir in der Schule an! Frau Dollop kann es Oma sagen.'),
  /** F2 easy line 1: the time. */
  F2_CLOCK: t(
    `Let's tell Mrs Twigg the time: "It's twelve o'clock!" Look at the station clock!`,
    'Sagen wir Frau Twigg die Uhrzeit: „Es ist zwölf Uhr!“ Schau auf die Uhr an der Station!'
  ),
  /** F2 easy line 2: the cushion. */
  F2_BOAT: t(
    "The cushion on the boat! Let's pull the rope. Then the boat is under Peanut's trunk!",
    'Das Kissen auf dem Boot! Ziehen wir am Seil. Dann ist das Boot unter Peanuts Rüssel!'
  ),
  F3: t(
    `Let's ask Wanda: "Can I have your mouse, please?" And then show it to Peanut!`,
    'Fragen wir Wanda: „Kann ich bitte deine Maus haben?“ Und dann zeigen wir sie Peanut!'
  ),
  F4: t("Let's give the capsule peanut to Peanut!", 'Geben wir Peanut die Kapsel-Erdnuss!'),
  /** On the towpath after the HOORAY: the pointer goes back to Mrs Twigg. */
  POINTER: t("Let's give the pointer to Mrs Twigg!", 'Geben wir Frau Twigg den Zeigestock!'),
};

/** Kit says an easy-mode hint, only in easy mode (the normal mode keeps its
 *  hints in the world). `easy(ctx, EASY.B1)`, or `easy(ctx, en, de)` for a
 *  line of your own. */
export async function easy(ctx: ScriptContext, en: string, de?: string): Promise<void> {
  if (!ctx.easyMode) return;
  await ctx.playerSay(de === undefined ? en : t(en, de));
}

// ---- actors and assets of every chapter-2 room (spec §1.6, §2.2) ----------------------------

/** Actors every chapter-2 room needs: Wanda and her mouse, and every voice
 *  the phone calls. All start off-screen. */
export const C2_ACTORS: RoomActorPlacement[] = [
  'wanda',
  'seven',
  'mouse',
  'peanutonkit',
  'peanutvoice',
  'grandpavoice',
  'mumvoice',
  'dadvoice',
  'dollopvoice',
].map((id) => ({ id, x: AWAY.x, y: AWAY.y }));

/** The room's own actor list plus the shared ones it does not have yet (an
 *  id may appear only once). The revisited chapter-1 rooms use it in an
 *  `actors` getter, so chapter 1 keeps its exact list:
 *  `get actors() { return engine.state?.getFlag('c2Started') ? withC2Actors(OWN) : OWN; }` */
export const withC2Actors = (own: RoomActorPlacement[]): RoomActorPlacement[] => [
  ...own,
  ...C2_ACTORS.filter((a) => !own.some((o) => o.id === a.id)),
];

/** A room's assets plus Wanda's casts (chapter 1's and `wanda-mouse`) and Kit's phone poses (spec §1.6
 *  "Assets"). Static in the attic and the canal; the market, kitchen and
 *  bedroom add them only in chapter 2, in an `assets` getter:
 *  `get assets() { return engine.state?.getFlag('c2Started') ? withC2Casts(BASE_ASSETS) : BASE_ASSETS; }` */
export function withC2Casts(assets: AssetManifest = {}): AssetManifest {
  const own = assets.svgActors ?? [];
  const add = [...WANDA_CAST, ...WANDA_MOUSE_CAST, ...KIT_PHONE_CAST].filter((a) => !own.includes(a));
  return { ...assets, svgActors: [...own, ...add] };
}

// ---- Wanda and Number Seven (spec §1.6, §3, §5.4) -------------------------------------------

/** Wanda's spot (her feet) by room and entry, spec §1.6. The first entry of
 *  a room is its fallback. The attic overrides it from `lightsOn` on. */
const WANDA_SPOTS: Record<string, Record<string, Vec2>> = {
  classroom: { door: P(600, 430) },
  market: { bus: P(1400, 388), home: P(226, 404), steps: P(1060, 404) },
  kitchen: { stairs: P(214, 410), frontdoor: P(1036, 410) },
  bedroom: { door: P(790, 412), ladder: P(650, 414) },
  attic: { hatch: P(392, 404) },
  canal: { steps: P(262, 406) },
  roof: { window: P(700, 404) },
};

/** Where Wanda stands in `room`, come in by `entry`; null while she is not
 *  there (before chapter 2, in the evening attic, and in chapter 3 until she
 *  rings at the kitchen door). */
export function wandaSpot(s: GameState, room: string, entry: string): Vec2 | null {
  if (!on(s, 'c2Started')) return null;
  // Chapter 4: by Kit's room and stored spot, from `c4SevenFree` on (chapter4-spec.md §1.6.8).
  if (on(s, 'c4Started')) return wandaSpot4(s, room);
  if (on(s, 'c3Started')) {
    // Chapter 3 (chapter3-spec.md §1.5): by the hatch in the attic; at the
    // canal clear of Mrs Twigg's lap, facing left (Kit comes in on her left).
    if (!on(s, 'c3WandaHere')) return null;
    if (room === 'attic') return P(392, 404);
    if (room === 'canal') return P(780, 406);
  } else if (room === 'attic') {
    if (on(s, 'peanutSmall')) return null;
    if (on(s, 'lightsOn')) return P(884, 404);
  }
  const spots = WANDA_SPOTS[room];
  if (!spots) return null;
  return spots[entry] ?? Object.values(spots)[0];
}

/** The room entry nearest to Kit: on entering a room, the one she came in by. */
function entryOfKit(ctx: ScriptContext): string {
  const entries = engine.rooms[ctx.state.currentRoom]?.entries ?? {};
  let best = '';
  let bestD = Infinity;
  for (const [id, e] of Object.entries(entries)) {
    const d = Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y);
    if (d < bestD) [best, bestD] = [id, d];
  }
  return best;
}

/** Put Wanda on her spot for this room (call it in `onEnter`), facing Kit;
 *  off-screen where she is not there. Without `entry`, the entry Kit stands
 *  at (the one she came in by); `at`: this spot instead of the table's. If
 *  she comes along with Kit (`wandaFollows` in the last room's exit), she
 *  walks in behind her and gets to her spot a little later: `wandaSettled`
 *  before a line of hers. */
export function placeWanda(ctx: ScriptContext, entry?: string, at?: Vec2): void {
  // Chapter 4: Wanda follows Kit, never the active member (chapter4-spec.md §1.6.8).
  if (on(ctx.state, 'c4Started')) return placeWanda4(ctx);
  const follows = takeFollow(ctx);
  const own = wandaSpot(ctx.state, ctx.state.currentRoom, entry ?? entryOfKit(ctx));
  const spot = own && (at ?? own);
  if (!spot) {
    ctx.place('wanda', AWAY.x, AWAY.y);
    return;
  }
  const facing = (): Facing => (ctx.player.x < spot.x ? 'left' : 'right');
  if (follows) wandaComesIn(ctx, spot, facing);
  else ctx.place('wanda', spot.x, spot.y, facing());
}

/** Where `id`'s own lines appear (the bottom of the text): just above the head. */
function lineBottom(ctx: ScriptContext, id: string): number {
  const a = ctx.actor(id);
  const headroom = a.def.headroom ?? 0;
  return a.y - (a.sprite.displayHeight - headroom * a.sprite.scaleY);
}

/** Number Seven squeaks (voice `seven`): from Wanda's head, or from Kit
 *  while she holds him (item `numberseven`). His line appears where the
 *  holder's own lines do. */
export async function sevenSay(ctx: ScriptContext, text: string = SQUEAK): Promise<void> {
  const holder = ctx.hasItem('numberseven') ? ctx.state.activeChar : 'wanda';
  if (holder === 'wanda') await wandaSettled();
  const h = ctx.actor(holder);
  const seven = ctx.actor('seven');
  // A voice's line starts at the top of its blank 120 px frame.
  ctx.place('seven', h.x, lineBottom(ctx, holder) + 120 * seven.sprite.scaleY);
  await ctx.say('seven', text);
  ctx.place('seven', AWAY.x, AWAY.y);
}

/** How far inside the camera's view Wanda's feet must be for `wandaInView`
 *  (room px: about half her width). */
const WANDA_VIEW_EDGE = 50;

/**
 * Whether Wanda is in the picture: her feet inside the camera's view, by at
 * least `WANDA_VIEW_EDGE`. In the scrolling rooms Kit can look at something
 * far from Wanda's spot (the market's steps from the green door, the canal's
 * far lock gate); a line of Wanda's then would have no speaker on screen
 * (it is drawn at the screen's edge).
 */
export function wandaInView(ctx: ScriptContext): boolean {
  if (on(ctx.state, 'c4Started')) return wandaInView4(ctx);
  const v = ctx.scene.cameras.main.worldView;
  const x = ctx.actor('wanda').x;
  return x >= v.x + WANDA_VIEW_EDGE && x <= v.right - WANDA_VIEW_EDGE;
}

/** How long the camera takes to glide over to Wanda for a line of hers
 *  (`wandaSay`), and back to Kit. */
const WANDA_PAN_MS = 800;

/**
 * A line of Wanda's that the player needs (a hint, the next step), with her
 * in the picture. In a scrolling room Kit can be far from Wanda's spot (the
 * canal's far end, Steve's spot after the green door): the camera then
 * glides over until it shows her — both of them, if they fit in one picture,
 * else her alone and back to Kit after the line, so that Kit is on screen for
 * her answer. Nobody walks: the rooms' scenes count on Wanda's spot. Only
 * where the camera follows Kit (not inside a scene's own pan). A line nobody
 * needs (a gag) waits for a moment with her in the picture instead
 * (`wordGag`, `wandaInView`).
 */
export async function wandaSay(ctx: ScriptContext, text: string): Promise<void> {
  await wandaSettled();
  const w = ctx.actor('wanda');
  if (w.x < 0 || wandaInView(ctx)) {
    await ctx.say('wanda', text);
    return;
  }
  // Chapter 4: Kit's actor, not the active member's (chapter4-spec.md §1.6.8).
  const kx = on(ctx.state, 'c4Started') ? c4KitX(ctx) : ctx.player.x;
  const both = Math.abs(kx - w.x) <= ctx.scene.cameras.main.worldView.width - 2 * WANDA_VIEW_EDGE;
  await ctx.panCamera(both ? (kx + w.x) / 2 : w.x, undefined, WANDA_PAN_MS);
  ctx.face('wanda', kx < w.x ? 'left' : 'right');
  await ctx.say('wanda', text);
  if (!both) await ctx.followPlayer(WANDA_PAN_MS);
}

/**
 * Wanda's word gag, once per word (spec §1.8): `key` is the once key without
 * `once:` (`'wordHatch'`), `wanda` her line, `kit` Kit's answer (if any; all
 * three are `t()` strings). Returns whether it played. Only with Wanda in the
 * picture (`wandaInView`): else the word waits for a later moment — the once
 * key stays unset.
 */
export async function wordGag(ctx: ScriptContext, key: string, wanda: string, kit?: string): Promise<boolean> {
  if (!wandaInView(ctx)) return false;
  return ctx.once(key, async () => {
    await ctx.say('wanda', wanda);
    // Chapter 4: Kit's line through `kitSay`, never the active member's voice.
    if (kit && on(ctx.state, 'c4Started')) await kitSay(ctx, kit);
    else if (kit) await ctx.playerSay(kit);
  });
}

async function lookAtWanda(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  // Before she has joined Kit (and named him, `wandaJoins`), it is "the mouse".
  if (s.currentRoom === 'classroom' && !on(s, 'wandaJoined')) await ctx.playerSay(t('Wanda. And the mouse is on her head!', 'Wanda. Und die Maus sitzt auf ihrem Kopf!'));
  else if (on(s, 'mouseOff')) await ctx.playerSay(t('Wanda. Number Seven is with me.', 'Wanda. Nummer Sieben ist bei mir.'));
  else await ctx.playerSay(t('Wanda and Number Seven.', 'Wanda und Nummer Sieben.'));
}

/** Number Seven goes back to Wanda's head (Give him to her, leaving the
 *  canal, the end of F3). */
export async function mouseBack(ctx: ScriptContext): Promise<void> {
  if (ctx.hasItem('numberseven')) ctx.removeItem('numberseven');
  ctx.setFlag('mouseOff', false);
  await ctx.repaint();
}

/** Give or Use an item on Wanda (spec §3). */
const WANDA_ITEMS: Record<string, ScriptOrLine> = {
  fairylights: async (ctx) => {
    if (ctx.state.currentRoom === 'attic' && c2Hooks.untangle) return c2Hooks.untangle(ctx);
    await ctx.say('wanda', t("Fairy lights? Here? Let's find a socket first.", 'Eine Lichterkette? Hier? Suchen wir erst eine Steckdose.'));
  },
  pointer: async (ctx) => {
    if (ctx.state.currentRoom === 'bedroom') {
      await ctx.say('wanda', t("Me? I'm a bit bigger than you. A VERY small bit.", 'Ich? Ich bin ein bisschen größer als du. Ein SEHR kleines bisschen.'));
    } else {
      await ctx.say('wanda', t("Tap tap? I'm not your class, Kit!", 'Tapp tapp? Ich bin nicht deine Klasse, Kit!'));
    }
  },
  peanuts: async (ctx) => {
    if (ctx.flag('wandaJoined')) await ctx.say('wanda', t('No, thank you. But Number Seven says yes!', 'Nein, danke. Aber Nummer Sieben sagt ja!'));
    else await ctx.say('wanda', t('No, thank you. But my mouse says yes!', 'Nein, danke. Aber meine Maus sagt ja!'));
    await sevenSay(ctx);
    await ctx.playerSay(t('No. These are for Peanut.', 'Nein. Die sind für Peanut.'));
  },
  smallagain: async (ctx) => ctx.say('wanda', t("Small again? I'm happy with my size.", 'Wieder klein? Ich bin mit meiner Größe zufrieden.')),
  peanutcapsule: async (ctx) => ctx.say('wanda', t("Small again? I'm happy with my size.", 'Wieder klein? Ich bin mit meiner Größe zufrieden.')),
  goldball: async (ctx) => ctx.say('wanda', t("Pretty! But it's for the mice, right?", 'Hübsch! Aber die ist für die Mäuse, oder?')),
  longlights: async (ctx) => ctx.say('wanda', t('Now we need a socket!', 'Jetzt brauchen wir eine Steckdose!')),
  numberseven: async (ctx) => {
    await ctx.say('wanda', t('Thank you!', 'Danke!'));
    await mouseBack(ctx);
  },
  phone: async (ctx) => ctx.say('wanda', t("I haven't got a phone. I've got a mouse!", 'Ich hab kein Handy. Ich hab eine Maus!')),
  // Chapter 3's items (chapter3-spec.md §3).
  bandphoto: async (ctx) => ctx.say('wanda', t('Your dad! With horns! … And is that Mr Bellows? With HAIR?!', 'Dein Papa! Mit Hörnern! … Und ist das Herr Bellows? Mit HAAREN?!')),
  goldtrousers: async (ctx) => ctx.say('wanda', t('Gold trousers! Very Viking!', 'Eine goldene Hose! Sehr wikingermäßig!')),
  rippedtrousers: async (ctx) => ctx.say('wanda', t('Your grandma can fix that. Grandmas can fix everything!', 'Deine Oma kann das reparieren. Omas können alles reparieren!')),
  turbohair: async (ctx) => ctx.say('wanda', t('TURBO HAIR? For me? NO, thank you!', 'TURBO-HAARE? Für mich? NEIN, danke!')),
  wateringcan: async (ctx) => ctx.say('wanda', t('Water? Near your plant? Are you crazy?', 'Wasser? In der Nähe deiner Pflanze? Bist du verrückt?')),
  soap: async (ctx) => {
    await ctx.say('wanda', t("Soap for Number Seven? He's a VERY clean mouse.", 'Seife für Nummer Sieben? Er ist eine SEHR saubere Maus.'));
    await sevenSay(ctx);
  },
  flask: async (ctx) => ctx.say('wanda', t("That's for the band, Kit!", 'Die ist für die Band, Kit!')),
  chalk: async (ctx) => ctx.say('wanda', t('Chalk? Are you a teacher now?', 'Kreide? Bist du jetzt Lehrerin?')),
};

/** Give or Use Peanut (`peanut`, on Kit's head) on Wanda: chapter 3 only
 *  (chapter3-spec.md §3, §2.8). On the roof after the ACHOO, the hint for the
 *  big, loud end; anywhere else Peanut says hello to Number Seven. */
async function peanutToWanda(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (s.currentRoom === 'roof' && on(s, 'c3HighNoteFailed') && !on(s, 'c3PlantAsleep')) {
    await ctx.say('wanda', t('A toot! In something BIG and EMPTY!', 'Ein Töröö! In etwas GROSSEM und LEEREM!'));
    const kit = goalLines(s, 'roof').kit;
    if (kit) await easy(ctx, kit);
    return;
  }
  await ctx.say('wanda', t('Peanut, say hello to Number Seven!', 'Peanut, sag Hallo zu Nummer Sieben!'));
  await sevenSay(ctx);
  await peanutSay(ctx);
}

/** What `wanda2` asked for, to run once it has closed (spec §5 rule). */
let wandaNext: 'fetch' | null = null;

/** Talk to Wanda: `wanda2`, then what it asked for (the attic's `fetch`). */
export async function talkToWanda(ctx: ScriptContext): Promise<void> {
  // Chapter 4: D10 instead of `wanda2` (chapter4-spec.md §5.5).
  if (on(ctx.state, 'c4Started')) return c4TalkToWanda(ctx);
  wandaNext = null;
  await ctx.dialog('wanda2');
  const next = wandaNext;
  wandaNext = null;
  if (next === 'fetch') {
    if (c2Hooks.fetch) await c2Hooks.fetch(ctx);
    else if (engine.dialogs.fetch) await ctx.dialog('fetch');
  }
}

/**
 * Wanda's hotspot for every chapter-2 room (spec §1.6, §3): bound to the
 * `wanda` actor, visible from `c2Started` until the chapter is done (on the
 * towpath after the HOORAY she is still there; in the evening attic she has
 * gone home: off-screen, so her hotspot is out of reach).
 * Look (by room and `mouseOff`), Talk → `wanda2`, and every item of §3.
 * `extra` overrides fields (getters stay getters) and adds to `on` and
 * `onItem` — e.g. `wandaHotspot({ on: { lookat: … } })`. An item under
 * `onItem.use` replaces the shared reaction for both Give and Use; put it
 * under `onItem.give` as well only to make Give say something else.
 */
export function wandaHotspot(extra: Partial<HotspotDef> = {}): HotspotDef {
  const hs: HotspotDef = {
    id: 'wanda',
    name: t('Wanda', 'Wanda'),
    actor: 'wanda',
    defaultVerb: 'talkto',
    // Clicked while she is still coming in after Kit: to where she goes.
    get walkTo() {
      const to = wandaComesTo();
      const p = engine.roomScene.actors.get(engine.state.activeChar);
      return to && p ? { x: to.x + (p.x <= to.x ? -85 : 85), y: to.y } : undefined;
    },
    // Chapter 3: from the kitchen door on (chapter3-spec.md §9.6).
    // Chapter 4: from `c4SevenFree`, and only where she stands — in Kit's
    // room (chapter4-spec.md §1.6.8; elsewhere her actor waits at AWAY).
    visible: (s) => (on(s, 'c4Started') ? !!wandaSpot4(s, s.currentRoom) : (on(s, 'c2Started') && !on(s, 'chapter2Done')) || on(s, 'c3WandaHere')),
    on: { lookat: lookAtWanda, talkto: talkToWanda, pickup: t('Ha! No.', 'Ha! Nein.') },
    onItem: { give: { ...WANDA_ITEMS } },
  };
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(extra))) {
    if (k !== 'on' && k !== 'onItem') Object.defineProperty(hs, k, d);
  }
  hs.on = { ...hs.on, ...extra.on };
  // The shared reactions sit under `give`; a room's `use` entry must win over
  // them for Give too (Give looks at `give` first, and falls back to `use`
  // only for an item `give` lacks).
  const give: Record<string, ScriptOrLine> = { ...WANDA_ITEMS, ...extra.onItem?.use, ...extra.onItem?.give };
  // Peanut on Wanda: chapter 3 only (a getter, so chapter 2 keeps the
  // engine's own answer); a room's own `peanut` entry wins.
  if (!('peanut' in give)) {
    Object.defineProperty(give, 'peanut', { enumerable: true, get: () => (engine.state?.getFlag('c3Started') ? peanutToWanda : undefined) });
  }
  hs.onItem = { give, use: { ...extra.onItem?.use } };
  return hs;
}

// ---- "What now, Wanda?" (spec §4.4) -------------------------------------------------------

/** One row of the table: while `when` holds, in `room` (null: any room)
 *  Wanda says `normal` and, in easy mode, Kit `easy`; anywhere else Wanda
 *  says `go(room)`. A row without the line it needs is skipped. */
interface Goal {
  when: (s: GameState, room: string) => boolean;
  room: string | null;
  normal?: string;
  easy?: string;
  go?: (room: string) => string;
}

const GO_MARKET = t('The people on the steps… Back to the market!', 'Die Leute auf der Treppe … Zurück zum Markt!');
const GO_HOUSE_MARKET = t('The capsule is in your attic. Go home, Kit! Then up to your room!', 'Die Kapsel ist auf deinem Dachboden. Geh nach Hause, Kit! Dann rauf in dein Zimmer!');
const GO_HOUSE_KITCHEN = t('The capsule is in your attic. To your room, Kit! Up the stairs!', 'Die Kapsel ist auf deinem Dachboden. In dein Zimmer, Kit! Die Treppe hoch!');
const GO_ATTIC = t('The capsule is up in the old attic!', 'Die Kapsel ist oben auf dem alten Dachboden!');
const GO_CANAL = t('To the canal, Kit! Down the steps at the market.', 'Zum Kanal, Kit! Die Treppe am Markt hinunter.');
/** Nothing left to do (not reachable in play: the pointer row below holds
 *  until the finale, and Wanda has gone home by the evening). */
const ALL_DONE = t('Hooray! Peanut is small again!', 'Hurra! Peanut ist wieder klein!');

const goHouse = (room: string) => (room === 'kitchen' ? GO_HOUSE_KITCHEN : GO_HOUSE_MARKET);
const goAttic = () => GO_ATTIC;
const goCanal = () => GO_CANAL;
const goMarket = () => GO_MARKET;
const not = (k: string) => (s: GameState) => !on(s, k);

/** Rows 1–3: the classroom (one way: Kit never comes back to it). */
const CLASS_ROWS: Goal[] = [
  {
    when: not('pointerTaken'),
    room: 'classroom',
    normal: t('The class only listens to Mrs Twigg. What does she always do?', 'Die Klasse hört nur auf Frau Twigg. Was macht sie immer?'),
    easy: EASY.CL1,
  },
  {
    when: not('classQuiet'),
    room: 'classroom',
    normal: t('Mrs Twigg taps the board. Then she says her boring words.', 'Frau Twigg klopft an die Tafel. Dann sagt sie ihre langweiligen Worte.'),
    easy: EASY.CL2,
  },
  {
    when: (_s, room) => room === 'classroom',
    room: 'classroom',
    normal: t("The capsule! Let's go to your house, Kit!", 'Die Kapsel! Gehen wir zu dir nach Hause, Kit!'),
    easy: EASY.BUS,
  },
];

/** Rows M1–M4: the market's branch (the steps). First while Kit is in the
 *  market; everywhere once the capsule is traded (row 15). */
const MARKET_ROWS: Goal[] = [
  {
    when: (s) => !on(s, 'stepsFree') && !on(s, 'bellowsAsked') && !on(s, 'steveHappy'),
    room: 'market',
    normal: t('Who is very, very loud? I know one man…', 'Wer ist sehr, sehr laut? Ich kenne da einen Mann …'),
    easy: EASY.M1,
    go: goMarket,
  },
  {
    when: (s) => !on(s, 'stepsFree') && on(s, 'bellowsAsked') && !on(s, 'steveHappy'),
    room: 'market',
    normal: t('Who can stand still all day? Poor Steve is very sad.', 'Wer kann den ganzen Tag stillstehen? Der arme Steve ist sehr traurig.'),
    easy: EASY.M2,
    go: goMarket,
  },
  {
    when: (s) => !on(s, 'stepsFree') && !on(s, 'bellowsAsked') && on(s, 'steveHappy'),
    room: 'market',
    normal: t('Steve is happy now. And Mr Bellows is very loud. Ask him for help!', 'Steve ist jetzt glücklich. Und Herr Bellows ist sehr laut. Bitte ihn um Hilfe!'),
    easy: EASY.M3,
    go: goMarket,
  },
  {
    when: (s) => !on(s, 'stepsFree') && on(s, 'bellowsAsked') && on(s, 'steveHappy'),
    room: 'market',
    normal: t('Steve is happy now. Tell Mr Bellows!', 'Steve ist jetzt glücklich. Sag es Herrn Bellows!'),
    easy: EASY.M4,
    go: goMarket,
  },
];

/** Rows 4–14: the house — the bedroom's hatch and the attic. */
const HOUSE_ROWS: Goal[] = [
  { when: not('hatchHooked'), room: 'bedroom', normal: t('You need something long, Kit.', 'Du brauchst etwas Langes, Kit.'), easy: EASY.B1, go: goHouse },
  {
    when: not('hatchOpen'),
    room: 'bedroom',
    normal: t('Your dad sings? A loud song can shake things.', 'Dein Papa singt? Ein lautes Lied kann Sachen zum Wackeln bringen.'),
    easy: EASY.B2,
    go: goHouse,
  },
  { when: not('lightsTaken'), room: 'attic', normal: t('We need light, Kit. Lots of little lights.', 'Wir brauchen Licht, Kit. Viele kleine Lichter.'), easy: EASY.A1_LIGHTS, go: goAttic },
  { when: not('lightsUntangled'), room: 'attic', normal: t('One big knot! Give me one end, Kit!', 'Ein einziger großer Knoten! Gib mir ein Ende, Kit!'), easy: EASY.A1_KNOT, go: goAttic },
  { when: not('lightsOn'), room: 'attic', normal: t('Long fairy lights! Now we need a socket.', 'Eine lange Lichterkette! Jetzt brauchen wir eine Steckdose.'), easy: EASY.A1_SOCKET, go: goAttic },
  { when: not('trunkFound'), room: 'attic', normal: t("Grandpa's old box… Is it under one of the sheets?", 'Opas alte Kiste … Ist sie unter einem der Laken?'), easy: EASY.A3_SHEET, go: goAttic },
  {
    when: not('knowsAge'),
    room: 'attic',
    normal: t("The lock needs Grandpa's age. A photo of his birthday? Or ask him on the phone!", 'Das Schloss braucht Opas Alter. Ein Foto von seinem Geburtstag? Oder frag ihn am Telefon!'),
    easy: EASY.A2,
    go: goAttic,
  },
  { when: not('trunkOpen'), room: 'attic', normal: t("You know Grandpa's age now. Open the box!", 'Jetzt weißt du, wie alt Opa ist. Mach die Kiste auf!'), easy: EASY.A3_LOCK, go: goAttic },
  {
    when: not('trayOpen'),
    room: 'attic',
    normal: t("Grandpa is your dad's dad. The daughter of his son… Who's that?", 'Opa ist der Papa von deinem Papa. Die Tochter seines Sohnes … Wer ist das?'),
    easy: EASY.A3_TIN,
    go: goAttic,
  },
  { when: not('ballTaken'), room: 'attic', normal: t('The mice need a new ball. A small, round one.', 'Die Mäuse brauchen einen neuen Ball. Einen kleinen, runden.'), easy: EASY.A4, go: goAttic },
  { when: not('capsuleTraded'), room: 'attic', normal: t('A new ball for the mice! Give it to them, Kit.', 'Ein neuer Ball für die Mäuse! Gib ihn ihnen, Kit.'), easy: EASY.A4_GIVE, go: goAttic },
];

/** Rows 16–23: the canal (row 17, the capsule peanut, anywhere). */
const CANAL_ROWS: Goal[] = [
  { when: not('canalSeen'), room: 'canal', go: goCanal },
  { when: not('capsuleReady'), room: null, normal: t('What does Peanut love? You know that, Kit!', 'Was liebt Peanut? Das weißt du doch, Kit!'), easy: EASY.C },
  {
    when: (s) => !on(s, 'clubCalled') && !on(s, 'twiggWants'),
    room: 'canal',
    normal: t(
      "Your grandma's club can catch Peanut! Phone the school, Kit. And Mrs Twigg loves clocks!",
      'Der Klub deiner Oma kann Peanut fangen! Ruf in der Schule an, Kit. Und Frau Twigg liebt Uhren!'
    ),
    easy: EASY.CANAL,
    go: goCanal,
  },
  { when: not('clubCalled'), room: 'canal', normal: t("Your grandma's club can catch him! Phone the school, Kit.", 'Der Klub deiner Oma kann ihn fangen! Ruf in der Schule an, Kit.'), easy: EASY.F1, go: goCanal },
  { when: not('twiggWants'), room: 'canal', normal: t('Mrs Twigg loves rules. And clocks.', 'Frau Twigg liebt Regeln. Und Uhren.'), easy: EASY.F2_CLOCK, go: goCanal },
  { when: not('twiggDown'), room: 'canal', normal: t('She needs something soft. Look at the boat!', 'Sie braucht etwas Weiches. Schau mal auf das Boot!'), easy: EASY.F2_BOAT, go: goCanal },
  {
    when: not('peanutOut'),
    room: 'canal',
    normal: t('Elephants and mice… Remember the classroom? Elephants are afraid of mice!', 'Elefanten und Mäuse … Weißt du noch, im Klassenzimmer? Elefanten haben Angst vor Mäusen!'),
    easy: EASY.F3,
    go: goCanal,
  },
  { when: not('peanutSmall'), room: 'canal', normal: t("He's out of the water. Now, Kit!", 'Er ist aus dem Wasser. Jetzt, Kit!'), easy: EASY.F4, go: goCanal },
  // On the towpath after the HOORAY, until the pointer is back with its owner.
  {
    when: (s) => s.inventory.includes('pointer'),
    room: 'canal',
    normal: t("Mrs Twigg's pointer! Give it back, Kit.", 'Frau Twiggs Zeigestock! Gib ihn ihr zurück, Kit.'),
    easy: EASY.POINTER,
    go: goCanal,
  },
];

/**
 * The "What now?" lines for a state (spec §4.4): Wanda's line, and Kit's
 * easy line (null when Wanda names another room). Pure: the canal ambient
 * and the tests can use it too. Chapter 3 has a table and a search of its
 * own (`c3GoalLines` in `c3.ts`, chapter3-spec.md §4.4).
 */
export function goalLines(s: GameState, room: string): { wanda: string; kit: string | null } {
  if (on(s, 'c5Started')) return c5GoalLines(s);
  if (on(s, 'c4Started')) return c4GoalLines(s);
  if (on(s, 'c3Started')) return c3GoalLines(s, room);
  const rows = [...CLASS_ROWS, ...(room === 'market' ? MARKET_ROWS : []), ...HOUSE_ROWS, ...MARKET_ROWS, ...CANAL_ROWS];
  for (const g of rows) {
    if (!g.when(s, room)) continue;
    if (g.room === null || g.room === room) {
      if (g.normal) return { wanda: g.normal, kit: g.easy ?? null };
    } else if (g.go) {
      return { wanda: g.go(room), kit: null };
    }
  }
  return { wanda: ALL_DONE, kit: null };
}

/** "What now, Wanda?": Wanda names the next step, or the room to go to; in
 *  easy mode Kit adds the step's easy line. */
export async function goalHint(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'c4Started')) return c4WandaHint(ctx);
  const g = goalLines(ctx.state, ctx.state.currentRoom);
  await ctx.say('wanda', g.wanda);
  if (g.kit) await easy(ctx, g.kit);
}

// ---- the phone (spec §1.7, §5.5) ----------------------------------------------------------

type PhoneNext = 'grandpa' | 'mum' | 'dad' | 'school' | 'notCanal' | 'dollopHere' | 'grandma';
/** The phone book's pick, reset at the start of every `phoneUse`. */
let phoneNext: PhoneNext | null = null;
/** Kit holds the phone to her ear (pose `phone`, with `phonetalk` as its
 *  talking variant: the engine moves her mouth while a line of hers shows
 *  and stops it once the line is said, also where lines wait for a click),
 *  or puts it down (null). A room that has not loaded Kit's phone poses
 *  (`withC2Casts`) keeps her normal posing instead of a missing frame. */
async function phonePose(ctx: ScriptContext, up: boolean): Promise<void> {
  const has = (pose: string) => ctx.scene.anims.exists(`${ctx.player.def.textureSet}-${pose}-front`);
  if (!up || !has('phone')) return ctx.animate('player', null);
  await ctx.animate('player', 'phone', has('phonetalk') ? { talk: 'phonetalk' } : undefined);
}

/** A call: the called voice stands next to Kit (on the side with more room
 *  for its lines) while `run` plays, and goes back to its room spot after. */
export async function call(ctx: ScriptContext, voice: string, run: () => Promise<void>): Promise<void> {
  const v = ctx.actor(voice);
  const home = P(v.x, v.y);
  const side = ctx.player.x - ctx.scene.cameras.main.scrollX > GAME_W / 2 ? -1 : 1;
  ctx.place(voice, ctx.player.x + side * 34, ctx.player.y);
  try {
    await run();
  } finally {
    ctx.place(voice, home.x, home.y);
  }
}

/**
 * The `phone` item's chapter-2 `use` (spec §1.7). The order matters: the
 * phone book only picks, the call is opened after it has closed, and what
 * the call set off (Dad's high note, the club's arrival) runs after the
 * call has closed — never a dialog inside a dialog's choice, never a
 * cutscene inside a dialog.
 */
export async function phoneUse(ctx: ScriptContext): Promise<void> {
  // Chapter 4: its own phone book `phone4` (chapter4-spec.md §5.5).
  if (on(ctx.state, 'c4Started')) return phone4Use(ctx);
  // 0. Chapter 3: no calls on the roof (chapter3-spec.md §5.11).
  if (on(ctx.state, 'c3Started') && ctx.state.currentRoom === 'roof') {
    await ctx.playerSay(on(ctx.state, 'chapter3Done') ? t('Shhh. Not now.', 'Pssst. Nicht jetzt.') : t('Not now! The concert!', 'Jetzt nicht! Das Konzert!'));
    return;
  }
  // 1. The attic has a signal only at the round window: Kit walks there herself.
  if (ctx.state.currentRoom === 'attic' && ctx.player.x > 260) {
    await ctx.playerSay(t('No signal. … At the window: one bar!', 'Kein Empfang. … Am Fenster: ein Balken!'));
    await ctx.walkTo('player', 120, 420);
    ctx.face('player', 'left');
  }
  // 2. Pick a contact. (Whether the school was called before: a second call
  // only hears "They're coming, dear!".)
  const calledBefore = !!ctx.state.getFlag('clubCalled');
  phoneNext = null;
  let pick: PhoneNext | null = null;
  const sing = { done: false };
  await phonePose(ctx, true);
  try {
    await ctx.dialog('phonebook');
    // 3. The call (or Kit's line), after the phone book has closed.
    pick = phoneNext as PhoneNext | null;
    switch (pick) {
      case 'grandpa':
        await call(ctx, 'grandpavoice', () => grandpaCall(ctx));
        break;
      case 'mum':
        await call(ctx, 'mumvoice', () => mumPhone(ctx));
        break;
      case 'dad':
        if (!on(ctx.state, 'c3Started')) await call(ctx, 'dadvoice', () => dad2(ctx, 'phone', sing));
        else if (dadHere(ctx.state)) {
          // Chapter 3: Dad stands in the kitchen. No call: she lowers the phone.
          await phonePose(ctx, false);
          await ctx.playerSay(t('Dad is HERE. I can talk to him!', 'Papa ist HIER. Ich kann mit ihm reden!'));
        } else await call(ctx, 'dadvoice', () => dad3Phone(ctx));
        break;
      case 'school':
        await call(ctx, 'dollopvoice', () => schoolCall(ctx));
        break;
      case 'notCanal':
      case 'dollopHere':
      case 'grandma':
        // No call: she lowers the phone first.
        await phonePose(ctx, false);
        if (pick === 'notCanal') await ctx.playerSay(t('Wait. First I go back to the canal. Then I phone the school.', 'Moment. Zuerst gehe ich zurück zum Kanal. Dann rufe ich in der Schule an.'));
        else if (pick === 'dollopHere') await ctx.playerSay(t('Wait… Mrs Dollop is HERE.', 'Moment … Frau Dollop ist ja HIER.'));
        else await grandmaNoPhone(ctx);
        break;
    }
  } finally {
    await phonePose(ctx, false);
  }
  // 4. What the call set off, now that no dialog is open (Esc works again).
  // The club comes after the player's turn (the canal's ambient polls it);
  // a second call while it is on its way keeps the turn that is open (this
  // call was the player's action in it).
  if (sing.done) await highNote(ctx);
  if (pick === 'school' && ctx.state.getFlag('clubCalled') && !ctx.state.getFlag('clubHere')) {
    if (!calledBefore) await afterSchoolCall(ctx);
    giveTurn(ctx, CLUB_TURN);
  }
}

/** Grandpa's crackly call from India: his hello, then `grandpaPhone`. In
 *  chapter 3 only his message (chapter3-spec.md §5.11): he phones back at
 *  the very end. */
async function grandpaCall(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'c3Started')) {
    await ctx.say('grandpavoice', t(`Krrr… beep. "Hello! This is Grandpa. I'm in India. Bye!"`, 'Krrr … piep. „Hallo! Hier ist Opa. Ich bin in Indien. Tschüss!“'));
    await ctx.playerSay(t("… A message. He isn't there.", '… Eine Ansage. Er ist nicht da.'));
    return;
  }
  await ctx.say('grandpavoice', t("Hello, Kit! It's Grandpa! Krrr… India… krrr…", 'Hallo, Kit! Hier ist Opa! Krrr … Indien … krrr …'));
  await ctx.dialog('grandpaPhone');
}

/** Mum at a bus stop (never at the wheel): no choices, one tip by state,
 *  and she hangs up. */
export async function mumPhone(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (on(s, 'c3Started')) {
    // Chapter 3: Saturday morning, Mum is asleep (chapter3-spec.md §5.11).
    await ctx.say('mumvoice', t("Mmmf… Kit? I'm SLEEPING! Bye!", 'Mmmpf … Kit? Ich SCHLAFE! Tschüss!'));
    return;
  }
  await ctx.say('mumvoice', t("Kit? I'm at a bus stop! Quick!", 'Kit? Ich stehe an einer Haltestelle! Schnell!'));
  if (on(s, 'peanutSmall') && s.currentRoom === 'attic') {
    // The evening: Kit at home, Mum still on her bus; she saw tiny Peanut.
    await ctx.say('mumvoice', t('Good night, Kit! And good night, Peanut!', 'Gute Nacht, Kit! Und gute Nacht, Peanut!'));
  } else if (on(s, 'peanutSmall')) {
    // The towpath after the HOORAY: nothing left to tip.
    await ctx.say('mumvoice', t('Peanut is small again? Good! See you at home!', 'Peanut ist wieder klein? Gut! Bis nachher zu Hause!'));
  } else if (!on(s, 'stepsFree')) {
    await ctx.say('mumvoice', t("People on the steps? Ask Mr Bellows. He's the loudest man in London!", 'Leute auf der Treppe? Frag Herrn Bellows. Er ist der lauteste Mann in London!'));
  } else if (on(s, 'hatchOpen') && !on(s, 'knowsAge')) {
    await ctx.say('mumvoice', t("Grandpa's age? Look at his birthday photos!", 'Opas Alter? Schau dir seine Geburtstagsfotos an!'));
  } else {
    await ctx.say('mumvoice', t("Ask Wanda. She's very clever!", 'Frag Wanda. Sie ist sehr schlau!'));
  }
  await ctx.say('mumvoice', t('Bye! Beep beep!', 'Tschüss! Hup hup!'));
}

/** The phone book's "Grandma": she has no mobile phone. */
export async function grandmaNoPhone(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t("Grandma? She hasn't got a mobile phone. She's got skates!", 'Oma? Sie hat kein Handy. Sie hat Inliner!'));
  if (ctx.state.getFlag('canalSeen') && !ctx.state.getFlag('clubCalled') && !ctx.state.getFlag('peanutSmall')) await ctx.playerSay(t('But I can phone the school!', 'Aber ich kann in der Schule anrufen!'));
}

/** The school (only from the canal): Mrs Dollop's hello and Kit's, then the
 *  canal's dialog `school2` (its nodes only: the hello is said here). After
 *  the call, with `clubCalled`, only "They're coming, dear!". */
async function schoolCall(ctx: ScriptContext): Promise<void> {
  if (ctx.state.getFlag('clubCalled')) {
    await ctx.say('dollopvoice', t("They're coming, dear!", 'Sie sind schon unterwegs, Schätzchen!'));
    return;
  }
  await ctx.say('dollopvoice', t('Hilltop School! Canteen! Beans!', 'Hilltop School! Mensa! Bohnen!'));
  await ctx.playerSay(t("Hello, Mrs Dollop. It's Kit Plum.", 'Hallo, Frau Dollop. Hier ist Kit Plum.'));
  await ctx.dialog('school2');
}

/** Dad's hello on the phone from the shower (chapter 2's `dad2`, and
 *  chapter 3's call while he is still in the shower). */
const DAD_PHONE_HELLO = t("Hello? Kit? Why are you phoning me? I'm in the shower!", 'Hallo? Kit? Warum rufst du mich an? Ich bin unter der Dusche!');

/** Chapter 3: Dad's puppet stands in the kitchen (out of the shower, not
 *  yet off upstairs to change into THE VIKING), so the phone book's "Dad"
 *  is no call. */
const dadHere = (s: GameState): boolean => s.currentRoom === 'kitchen' && on(s, 'c3DadOut') && !on(s, 'c3TrousersWoolly') && !on(s, 'c3DadReady');

/** Chapter 3's call to Dad (chapter3-spec.md §5.11): one line, and he hangs
 *  up — never `dad2` (its talk is about the canal). */
async function dad3Phone(ctx: ScriptContext): Promise<void> {
  if (!on(ctx.state, 'c3DadOut')) await ctx.say('dadvoice', DAD_PHONE_HELLO);
  else await ctx.say('dadvoice', t("La la la! Kit? I'm practising! Bye!", 'La la la! Kit? Ich übe gerade! Tschüss!'));
}

/** Set by `dad2`'s high-note choice; `dad2()` hands it to its caller. */
let dadSings = false;
/** Dad has sung in this page load already: then "Again? OK!". */
let dadSangBefore = false;

/**
 * Talk to Dad (`dadvoice`, wherever the room has placed him): his opening —
 * on the phone, or through the bedroom door / the kitchen pipe — then the
 * dialog `dad2`. If Kit asked for the high note, `sing.done` is set: the
 * caller runs `highNote(ctx)` once the dialog has closed (`talkToDad` does).
 */
export async function dad2(ctx: ScriptContext, opening: 'phone' | 'door', sing: { done: boolean }): Promise<void> {
  dadSings = false;
  if (opening === 'phone') {
    await ctx.say('dadvoice', DAD_PHONE_HELLO);
  } else {
    await ctx.say('dadvoice', t("I'm in the shower, Kit! What is it?", 'Ich bin unter der Dusche, Kit! Was ist denn?'));
  }
  await ctx.dialog('dad2');
  if (dadSings) sing.done = true;
  dadSings = false;
}

/** Talk to the bedroom door (after Kit's "DAD!") or the kitchen pipe:
 *  `dad2` with the door opening, then the high note if she asked for it. */
export async function talkToDad(ctx: ScriptContext): Promise<void> {
  const sing = { done: false };
  await dad2(ctx, 'door', sing);
  if (sing.done) await highNote(ctx);
}

/**
 * What Dad's high note does, by room and state (spec §4.2 B2). Run it after
 * `dad2` has closed.
 * - bedroom, `hatchHooked && !hatchOpen`: B2 — the hatch drops open
 *   (`c2Hooks.hatchDrops`), the pointer comes back, ACHOO, "Bless you!";
 * - attic: dust falls (`c2Hooks.atticDust`), ACHOO, "Bless you!" from below;
 * - anywhere else: "Great singing, Dad! … But nothing happens." Only the
 *   house shakes first: Dad sings at home, the phone cannot shake the market.
 */
export async function highNote(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  const room = s.currentRoom;
  if (room === 'bedroom' && on(s, 'hatchHooked') && !on(s, 'hatchOpen')) return hatchDrops(ctx);
  if (room === 'attic') {
    ctx.shake(400);
    ctx.sfx('thunder');
    await c2Hooks.atticDust?.(ctx);
    await ctx.playerSay(ACHOO);
    if (!on(s, 'peanutSmall')) await ctx.say('wanda', ACHOO);
    await ctx.say('dadvoice', BLESS_YOU);
    return;
  }
  if (room === 'bedroom' || room === 'kitchen') {
    ctx.shake(400);
    ctx.sfx('thunder');
    await ctx.wait(500);
  }
  await ctx.playerSay(t('Great singing, Dad! … But nothing happens.', 'Toll gesungen, Papa! … Aber nichts passiert.'));
}

/** B2 in the bedroom: `hatchOpen` and the pointer together, right after the
 *  shake and before any line, so Esc never leaves one without the other. */
async function hatchDrops(ctx: ScriptContext): Promise<void> {
  ctx.shake(400);
  ctx.sfx('thunder');
  ctx.setFlag('hatchOpen');
  if (!ctx.hasItem('pointer')) ctx.addItem('pointer', { silent: true });
  await c2Hooks.hatchDrops?.(ctx);
  await ctx.repaint();
  await ctx.playerSay(ACHOO);
  await ctx.say('wanda', ACHOO);
  await sevenSay(ctx);
  await c2Hooks.dadPeek?.(ctx, true);
  await ctx.say('dadvoice', BLESS_YOU);
  await c2Hooks.dadPeek?.(ctx, false);
  await ctx.playerSay(t('Thank you, Dad!', 'Danke, Papa!'));
  // The pointer drops out of the ring (it is in the inventory already).
  ctx.sfx('pickup');
  ctx.toast(engine.strings.pickedUp(engine.items.pointer?.name ?? 'pointer'));
  await ctx.playerSay(t("My pointer… I mean, Mrs Twigg's pointer!", 'Mein Zeigestock … ich meine, Frau Twiggs Zeigestock!'));
  await ctx.playerSay(t('The ladder! Up we go!', 'Die Leiter! Rauf geht\'s!'));
}

/** After the school call (spec §5.11): Wanda and Kit's two lines. Run by
 *  `phoneUse`, only ever in the canal; then the player has a turn before the
 *  club comes (`CLUB_TURN`). The phone works anywhere in the canal, so the
 *  hint for the mouse puzzle comes with Wanda in the picture (`wandaSay`).
 *  `c2Hooks.afterSchoolCall` replaces it if set. */
export async function afterSchoolCall(ctx: ScriptContext): Promise<void> {
  if (c2Hooks.afterSchoolCall) return c2Hooks.afterSchoolCall(ctx);
  await wandaSay(ctx, t("Mrs Dollop is coming, too? She's afraid of mice. And I've got a mouse.", 'Frau Dollop kommt auch? Sie hat Angst vor Mäusen. Und ich habe eine Maus.'));
  await ctx.playerSay(t('Shhh!', 'Pssst!'));
}

// ---- the player's turn ------------------------------------------------------------------------

/** How long a scene that waits for the player's turn waits for a click
 *  before it starts anyway (ms of control, nothing running, on the game
 *  clock: `ctx.gameTime`, the one the room's ambient that polls the turn
 *  runs on). */
export const TURN_MS = 6000;
/** While the player builds a sentence (a verb picked, an item in hand), the
 *  rest waits for it to be finished or put away, but not longer than this
 *  after the last such click: a verb left selected must not hold it forever. */
const TURN_HOLD_MS = 3 * TURN_MS;
/** A click of the player's whose action kept them watching longer than this
 *  without a choice to pick (a call, a story beat of its own) was a scene of
 *  its own: after it, the player gets a fresh turn instead of the rest right
 *  away, so the two never run back to back (spec §9.7.8). Once per turn. */
const TURN_WATCH_MS = TURN_MS;
/** After the player's action has played out, the rest starts this much later. */
const TURN_AFTER_MS = 300;
/** The turn after the school call: the canal's ambient brings the club then. */
export const CLUB_TURN = 'clubArrives';

/** The turn handed over (not saved). */
interface Turn {
  key: string;
  room: string;
  /** The game state it was given in: a loaded save is another (Engine.load
   *  puts a new one in place), and a turn of the state before is none. */
  state: GameState;
  /** `ctx.playerActs` when last looked at: a change is a click of the player's. */
  acts: number;
  /** The player has acted in this turn (and it was not a scene of its own). */
  acted: boolean;
  /** What runs now is the player's own action, begun in this turn. */
  mine: boolean;
  /** ms of control with nothing running (the menu closed). */
  quiet: number;
  /** ms the player's own action has kept them only watching. */
  watch: number;
  /** The turn has started afresh after a long action: only once, or a child
   *  who keeps trying things would put the story off without end. */
  again: boolean;
  /** The sentence being built (verb, item in hand) when last looked at. */
  sel: string;
  /** The game clock (`ctx.gameTime`) when last looked at. */
  at: number;
}
let turn: Turn | null = null;
/** Turns given in this room while another was open, in order: each is
 *  handed over once the one before it has been taken or closed. */
let waiting: string[] = [];

/** The sentence the player is building: the verb and the item in hand. */
const selection = (): string => `${engine.selectedVerb ?? ''}|${engine.pendingItem ?? ''}|${engine.pendingItemVerb ?? ''}`;

/** Hand the turn `key` over now (nothing else is open). */
function handOver(ctx: ScriptContext, key: string): void {
  turn = { key, room: ctx.state.currentRoom, state: ctx.state, acts: ctx.playerActs, acted: false, mine: false, quiet: 0, watch: 0, again: false, sel: selection(), at: ctx.gameTime };
}

/** The open turn is over: the next one waiting (if any) is handed over. */
function next(ctx: ScriptContext): void {
  turn = null;
  const key = waiting.shift();
  if (key) handOver(ctx, key);
}

/**
 * Hand the player a turn before the rest of a long story beat. At the
 * learners' reading pace (`readingPace: 3`) a beat in one piece would run
 * well over a minute without a click (spec §9.7.8 asks for under 60 s), so
 * it is split: the first part ends with `giveTurn(ctx, key)`, and a room
 * ambient polls `turnTaken(ctx, key)` (every 200 ms) and plays the rest in a
 * cutscene of its own once it is true. Not saved: after a reload the room
 * hands the turn over again where its flags call for it (in `onEnter`, after
 * `dropTurn()`), and a turn is bound to the game state it was given in, so
 * one from before a load is none (the engine stops the old room's ambients
 * as a load begins as well).
 *
 * One turn at a time, and none replaces another: a turn already open (or
 * waiting) for `key` stays as it is, with its clock; a turn for another key
 * given while one is open in this room waits behind it and is handed over
 * once that one has been taken (its rest started) or closed — so a click in
 * one turn that gives the next (the class leaving in the opening's turn)
 * still gets the first one's rest first.
 */
export function giveTurn(ctx: ScriptContext, key: string): void {
  if (turn && !ofHere(ctx, turn)) dropTurn(); // left over from another room or game state
  if (turn?.key === key || waiting.includes(key)) return;
  if (turn) waiting.push(key);
  else handOver(ctx, key);
}

/** The turn was given in this room and this game state (not before a load). */
const ofHere = (ctx: ScriptContext, tn: Turn): boolean => tn.room === ctx.state.currentRoom && tn.state === ctx.state;

/** Whether a turn for `key` is open in this room (handed over or waiting). */
export function turnOpen(ctx: ScriptContext, key: string): boolean {
  return !!turn && ofHere(ctx, turn) && (turn.key === key || waiting.includes(key));
}

/**
 * Whether the player has had the turn `giveTurn(ctx, key)` handed over (true
 * only for the turn handed over, not one waiting behind it): after the scene
 * that handed it over,
 * - a click of the player's has played out (an interaction, a walk, an item,
 *   a call or another dialog) and TURN_AFTER_MS went by — unless it kept them
 *   watching longer than TURN_WATCH_MS: then the turn starts afresh, once
 *   (after the next action the rest comes, however long that one was);
 * - or TURN_MS of control went by without a click.
 * The click is the engine's count of the player's actions (`ctx.playerActs`),
 * so one that lands before the next poll, or an action that is over within
 * one, still counts. A scene that is not the player's (the one that handed
 * the turn over, an ambient's) and the options menu stop the clock. Picking a
 * verb, taking an item in hand or putting it away starts it again, and while
 * a sentence is half built the rest waits for it (up to TURN_HOLD_MS). True
 * once; the turn is closed then, and the next one waiting is handed over.
 */
export function turnTaken(ctx: ScriptContext, key: string): boolean {
  if (!turn || turn.key !== key || !ofHere(ctx, turn)) return false;
  const now = ctx.gameTime;
  const dt = Math.max(0, now - turn.at);
  turn.at = now;
  if (ctx.playerActs !== turn.acts) {
    // The player has acted since the last look (what it set going may be
    // running still, or over already).
    turn.acts = ctx.playerActs;
    turn.acted = true;
    turn.mine = true;
    turn.quiet = 0;
    turn.watch = 0;
  }
  if (engine.menuOpen) return false;
  if (ctx.busy || engine.dialogMode) {
    // How long the player's own action has kept them watching (its walk
    // included, as in the stretches spec §9.7.8 measures; from its last
    // dialog choice on).
    if (turn.mine) turn.watch = engine.choicesShowing ? 0 : turn.watch + dt;
    turn.quiet = 0;
    return false;
  }
  const sel = selection();
  if (turn.mine) {
    // The action has played out (and the engine has cleared its sentence).
    turn.mine = false;
    if (turn.watch > TURN_WATCH_MS && !turn.again) {
      turn.again = true;
      turn.acted = false;
    }
    turn.watch = 0;
    turn.sel = sel;
  } else if (sel !== turn.sel) {
    turn.sel = sel;
    turn.acted = false;
    turn.quiet = 0;
  }
  turn.quiet += dt;
  const choosing = !!(engine.selectedVerb || engine.pendingItem);
  if (turn.quiet < (choosing ? TURN_HOLD_MS : turn.acted ? TURN_AFTER_MS : TURN_MS)) return false;
  next(ctx);
  return true;
}

/** Close the turn for `key` without waiting (a click that plays the rest
 *  itself); if it was the one handed over, the next one waiting is now. */
export function closeTurn(ctx: ScriptContext, key: string): void {
  if (turn?.key === key) next(ctx);
  else waiting = waiting.filter((k) => k !== key);
}

/** No turn any more, nor any waiting: the `onExit` of every room that gives
 *  one (a developer jump or a room change does not run the rest in the room
 *  being left; its ambients still run during the fade), and the start of its
 *  `onEnter` (a loaded save enters without the `onExit`), which then gives
 *  the turns its flags call for again. */
export function dropTurn(): void {
  turn = null;
  waiting = [];
}

// ---- the finale (spec §6.1) ---------------------------------------------------------------

/** The inventory after the finale, whatever ran before: the towpath finale's
 *  end and the evening sting's start both run it. `keepPointer`: the towpath
 *  between the HOORAY and the pointer going back to Mrs Twigg (tiny Peanut is
 *  with Kit already, the pointer still is too). */
export function finaleItems(ctx: ScriptContext, keepPointer = false): void {
  for (const id of ['pointer', 'numberseven', 'peanutcapsule', 'smallagain', 'fairylights', 'longlights', 'goldball']) {
    if (keepPointer && id === 'pointer') continue;
    if (ctx.hasItem(id)) ctx.removeItem(id);
  }
  if (!ctx.hasItem('peanut')) ctx.addItem('peanut', { silent: true });
  ctx.setFlag('mouseOff', false);
}

// ---- dialogs ------------------------------------------------------------------------------

const inRoom = (room: string) => (s: GameState) => s.currentRoom === room;

/** "How many…?": Wanda counts, one question per room (spec §5.4). */
const howMany = (room: string, q: string, answer: (s: GameState) => string, extra: (s: GameState) => boolean = () => true): DialogChoice => ({
  text: q,
  if: (s) => inRoom(room)(s) && extra(s),
  script: async (ctx) => ctx.say('wanda', answer(ctx.state)),
});

/** Wanda's conversation, in every chapter-2 room (spec §5.4). */
const wanda2: DialogDef = {
  id: 'wanda2',
  start: 'main',
  nodes: {
    main: {
      choices: [
        { text: t('What now, Wanda?', 'Was jetzt, Wanda?'), script: goalHint },
        howMany('classroom', t('How many children are in our class?', 'Wie viele Kinder sind in unserer Klasse?'), (s) =>
          on(s, 'classQuiet') ? t('Twenty-five. All on skates now!', 'Fünfundzwanzig. Jetzt alle auf Inlinern!') : t('Twenty-five. And no teacher.', 'Fünfundzwanzig. Und keine Lehrerin.')
        ),
        howMany(
          'market',
          t('How many people are on the steps?', 'Wie viele Leute stehen auf der Treppe?'),
          (s) => (on(s, 'stepsFree') ? t('Nobody. Mr Bellows is VERY loud.', 'Niemand. Herr Bellows ist SEHR laut.') : t('Eight. And eight phones!', 'Acht. Und acht Handys!')),
          (s) => !on(s, 'c3Started')
        ),
        // Chapter 3 (chapter3-spec.md §5.9).
        howMany('market', t('How many oranges are there?', 'Wie viele Orangen gibt es?'), () => t('Twenty-five. I always count!', 'Fünfundzwanzig. Ich zähle immer!'), (s) => on(s, 'c3Started')),
        howMany('kitchen', t('How many biscuits are in the jar?', 'Wie viele Kekse sind in der Dose?'), () => t('Twelve. … Eleven. Sorry!', 'Zwölf. … Elf. Entschuldigung!')),
        howMany('bedroom', t('How many elephants are in your room?', 'Wie viele Elefanten sind in deinem Zimmer?'), (s) =>
          on(s, 'c3Started')
            ? t('Five on the shelf. And one on your head!', 'Fünf im Regal. Und einer auf deinem Kopf!')
            : t('Five on the shelf. And no real one. Not now.', 'Fünf im Regal. Und kein echter. Gerade nicht.')
        ),
        howMany(
          'attic',
          t('How many boxes are there?', 'Wie viele Kisten gibt es hier?'),
          () => t('Seven boxes. And three white… things!', 'Sieben Kisten. Und drei weiße … Dinger!'),
          (s) => !on(s, 'lightsOn') && !on(s, 'c3Started')
        ),
        howMany(
          'attic',
          t('How many mice are there?', 'Wie viele Mäuse gibt es hier?'),
          () => t('Six. And with Number Seven: seven!', 'Sechs. Und mit Nummer Sieben: sieben!'),
          (s) => on(s, 'lightsOn') && !on(s, 'c3Started')
        ),
        {
          text: t('How many capsules are in the tin?', 'Wie viele Kapseln sind in der Dose?'),
          if: (s) => inRoom('attic')(s) && on(s, 'c3Started'),
          script: async (ctx) => {
            await ctx.say(
              'wanda',
              on(ctx.state, 'c3HairTaken')
                ? t("One. A BIG purple one. DON'T touch it!", 'Eine. Eine GROSSE lila. Fass sie NICHT an!')
                : t('Two. And four empty slots.', 'Zwei. Und vier leere Fächer.')
            );
            await ctx.once('homeworkCapsule', async () => {
              await ctx.playerSay(t('Do you want a capsule, Wanda?', 'Willst du eine Kapsel, Wanda?'));
              await ctx.say('wanda', t('Yes! A HOMEWORK capsule, please!', 'Ja! Bitte eine HAUSAUFGABEN-Kapsel!'));
              await ctx.playerSay(t("He hasn't got one. I always ask!", 'Die hat er nicht. Ich frage immer!'));
            });
          },
        },
        // Grandpa's capsules, once Wanda has seen the tin (not at the canal:
        // the list there is long enough).
        {
          text: t('My grandpa is a bit crazy.', 'Mein Opa ist ein bisschen verrückt.'),
          once: true,
          if: (s) => on(s, 'trayOpen') && !on(s, 'c3Started') && s.currentRoom !== 'canal',
          script: async (ctx) => {
            await ctx.say('wanda', t('Yes! Where does he make his magic capsules?', 'Ja! Wo macht er denn seine Zauberkapseln?'));
            await ctx.playerSay(t('In India, in Egypt, in Peru…', 'In Indien, in Ägypten, in Peru …'));
            await ctx.say('wanda', t('And your grandma?', 'Und deine Oma?'));
            await ctx.playerSay(t('She says: "Not in my kitchen, love!"', 'Sie sagt: „Nicht in meiner Küche, Schatz!“'));
          },
        },
        {
          text: t('This capsule is different!', 'Diese Kapsel ist anders!'),
          once: true,
          if: (s) => on(s, 'capsuleTraded') && !on(s, 'capsuleReady') && !on(s, 'c3Started') && s.currentRoom !== 'canal',
          script: async (ctx) => ctx.say('wanda', t('Yes! No water. It goes in his food!', 'Ja! Kein Wasser. Sie kommt in sein Essen!')),
        },
        howMany('canal', t('How many crates are there?', 'Wie viele Obstkisten gibt es hier?'), () => t('Seven! Seven is my favourite number!', 'Sieben! Sieben ist meine Lieblingszahl!')),
        howMany('roof', t('How many people are in the street?', 'Wie viele Leute sind auf der Straße?'), () => t('A hundred! … And Steve.', 'Hundert! … Und Steve.'), (s) => on(s, 'c3Started')),
        {
          // Every chapter-3 room, while the plant sings (not once it sleeps).
          text: t("Do you like the plant's song?", 'Magst du das Lied der Pflanze?'),
          if: (s) => on(s, 'c3Started') && !on(s, 'c3PlantAsleep'),
          script: async (ctx) => ctx.say('wanda', t('Yes! … The first ten times.', 'Ja! … Die ersten zehn Male.')),
        },
        {
          text: t('Is Number Seven OK?', 'Geht es Nummer Sieben gut?'),
          if: (s) => on(s, 'wandaJoined'),
          script: async (ctx) =>
            ctx.say('wanda', ctx.state.getFlag('mouseOff') ? t("You've got him, Kit! Be nice to him!", 'Du hast ihn doch, Kit! Sei nett zu ihm!') : t("He's fine. He likes adventures!", 'Ihm geht\'s gut. Er mag Abenteuer!')),
        },
        {
          text: t('Can Number Seven get the ball, please?', 'Kann Nummer Sieben bitte die Kugel holen?'),
          // Once the mice need a new ball (the tin is open); before that it
          // would give the step away. Picking up the tree works any time.
          if: (s) => inRoom('attic')(s) && on(s, 'lightsOn') && on(s, 'trayOpen') && !on(s, 'ballTaken'),
          script: async (ctx) => {
            await ctx.say('wanda', t('Yes! Tell him which thing. In English!', 'Ja! Sag ihm, welches Ding. Auf Englisch!'));
            wandaNext = 'fetch';
          },
          end: true,
        },
        {
          // F3, step 1: Kit borrows the mouse — once one of its two needs is
          // met (the club is here, or Mrs Twigg is down): on the arrival the
          // choice would give the step away. Both refusals on the giant stay
          // reachable (spec §4.2 F3).
          text: t('Can I have your mouse, please?', 'Kann ich bitte deine Maus haben?'),
          if: (s) => inRoom('canal')(s) && (on(s, 'clubHere') || on(s, 'twiggDown')) && !on(s, 'mouseOff') && !on(s, 'peanutOut'),
          script: async (ctx) => {
            await ctx.say('wanda', t('My mouse? … OK. But be nice to him!', 'Meine Maus? … Okay. Aber sei nett zu ihm!'));
            ctx.addItem('numberseven');
            ctx.setFlag('mouseOff');
            await ctx.repaint();
          },
          end: true,
        },
        { text: t("Let's go!", "Los geht's!"), end: true },
      ],
    },
  },
};

/** A phone-book entry: not said aloud; it only picks the call (spec §5.5). */
const contact = (text: string, next: PhoneNext): DialogChoice => ({
  text,
  say: false,
  end: true,
  script: async () => {
    phoneNext = next;
  },
});

const phonebook: DialogDef = {
  id: 'phonebook',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          // Shown from the canal on, first (with the German help on, the menu
          // has pages of three: the school must not hide on the second); it
          // calls only from the canal. Gone once Peanut is small again.
          text: t('Hilltop School', 'Hilltop School'),
          say: false,
          end: true,
          if: (s) => on(s, 'canalSeen') && !on(s, 'peanutSmall'),
          script: async (ctx) => {
            phoneNext = ctx.state.currentRoom !== 'canal' ? 'notCanal' : ctx.state.getFlag('clubHere') ? 'dollopHere' : 'school';
          },
        },
        contact(t('Grandpa', 'Opa'), 'grandpa'),
        contact(t('Mum', 'Mama'), 'mum'),
        contact(t('Dad', 'Papa'), 'dad'),
        contact(t('Grandma', 'Oma'), 'grandma'),
        { text: t('Nobody. Bye!', 'Niemand. Tschüss!'), say: false, end: true },
      ],
    },
  },
};

/** Grandpa's crackly line: the first answer is broken up by "krrr"; "Sorry?
 *  Again, please!" gives the clear one (spec §5.5). */
const again = (clear: string, effect?: (ctx: ScriptContext) => void): DialogNode => ({
  choices: [
    {
      text: t('Sorry? Again, please!', 'Wie bitte? Noch mal, bitte!'),
      script: async (ctx) => {
        await ctx.say('grandpavoice', clear);
        effect?.(ctx);
      },
      next: 'main',
    },
    { text: t('OK, thank you!', 'Okay, danke!'), next: 'main' },
  ],
});

const grandpa = (line: string) => async (ctx: ScriptContext) => ctx.say('grandpavoice', line);

const grandpaPhone: DialogDef = {
  id: 'grandpaPhone',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: t('Peanut is VERY big, Grandpa!', 'Peanut ist SEHR groß, Opa!'),
          if: (s) => !on(s, 'capsuleTraded'),
          script: grandpa(
            t(
              "Krrr… MORE water? Oh dear! The SMALL-AGAIN capsule! It's in my old box. In your attic!",
              'Krrr … MEHR Wasser? Oje! Die WIEDER-KLEIN-Kapsel! Sie ist in meiner alten Kiste. Auf deinem Dachboden!'
            )
          ),
        },
        {
          text: t("Where's your old box?", 'Wo ist deine alte Kiste?'),
          if: (s) => !on(s, 'trunkFound'),
          script: grandpa(t('In your attic! Under a krrr… sheet. Krrr… the Christmas tree…', 'Auf deinem Dachboden! Unter einem krrr … Laken. Krrr … dem Weihnachtsbaum …')),
          next: 'againBox',
        },
        {
          text: t('How old are you, Grandpa?', 'Wie alt bist du, Opa?'),
          script: grandpa(t("Me? I'm krrr-ty! Ha ha!", 'Ich? Ich bin krrr-zig! Ha ha!')),
          next: 'againAge',
        },
        {
          text: t("The capsule isn't in the tin!", 'Die Kapsel ist nicht in der Dose!'),
          if: (s) => on(s, 'trayOpen') && !on(s, 'capsuleTraded'),
          script: grandpa(t('Oh dear. Krrr… mice… krrr… football!', 'Oje. Krrr … Mäuse … krrr … Fußball!')),
          next: 'againMice',
        },
        {
          text: t('How do I give him the capsule?', 'Wie gebe ich ihm die Kapsel?'),
          if: (s) => on(s, 'capsuleTraded') && !on(s, 'capsuleReady'),
          script: grandpa(t('Krrr… favourite food… krrr…', 'Krrr … Lieblingsessen … krrr …')),
          next: 'againFood',
        },
        {
          text: t('Where are you?', 'Wo bist du?'),
          script: grandpa(
            t("In India! Listen: TOOOT! That's Raju. My elephant friend. He's very big too.", 'In Indien! Hör mal: TÖRÖÖÖ! Das ist Raju. Mein Elefantenfreund. Er ist auch sehr groß.')
          ),
        },
        {
          text: t('Bye, Grandpa!', 'Tschüss, Opa!'),
          script: grandpa(t("Bye, Kit! And DON'T add MORE water!", 'Tschüss, Kit! Und gib NICHT MEHR Wasser dazu!')),
          end: true,
        },
      ],
    },
    againBox: again(t('Under a white sheet! Between the Christmas tree and the rocking horse!', 'Unter einem weißen Laken! Zwischen dem Weihnachtsbaum und dem Schaukelpferd!')),
    againAge: again(t("I'm EIGHTY! But I feel eighteen! Ha ha!", 'Ich bin ACHTZIG! Aber ich fühle mich wie achtzehn! Ha ha!'), (ctx) => ctx.setFlag('knowsAge')),
    againMice: again(t('Mice! Mice love my capsules. They play football with them!', 'Mäuse! Mäuse lieben meine Kapseln. Sie spielen Fußball damit!')),
    againFood: again(t('In his favourite food! Read my card, Kit!', 'In seinem Lieblingsessen! Lies meine Karte, Kit!')),
  },
};

const dad = (line: string) => async (ctx: ScriptContext) => ctx.say('dadvoice', line);

/** Dad in the shower: by phone, through the bedroom door or the kitchen pipe
 *  (`dad2()` says the opening). */
const dad2Dialog: DialogDef = {
  id: 'dad2',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: t('Dad, can you sing the high note, please?', 'Papa, kannst du bitte den hohen Ton singen?'),
          script: async (ctx) => {
            await ctx.say(
              'dadvoice',
              dadSangBefore ? t('Again? OK! LA LA LAAAAAA!', 'Noch mal? Okay! LA LA LAAAAAA!') : t('For you? Of course! LA LA LAAAAAA!', 'Für dich? Na klar! LA LA LAAAAAA!')
            );
            dadSangBefore = true;
            dadSings = true;
          },
          end: true,
        },
        {
          text: t("Where's Grandpa's old box?", 'Wo ist Opas alte Kiste?'),
          if: (s) => on(s, 'hatchOpen') && !on(s, 'trunkFound'),
          script: dad(t("Grandpa's box? Er… under a white sheet. Next to the Christmas tree!", 'Opas Kiste? Äh … unter einem weißen Laken. Neben dem Weihnachtsbaum!')),
        },
        {
          text: t('How old is Grandpa?', 'Wie alt ist Opa?'),
          if: (s) => on(s, 'hatchOpen') && !on(s, 'knowsAge'),
          script: dad(t("Grandpa's age? Er… old!", 'Opas Alter? Äh … alt!')),
        },
        {
          text: t('I like your gold trousers, Dad!', 'Deine goldene Hose gefällt mir, Papa!'),
          if: (s) => on(s, 'dadBoxSeen'),
          script: dad(t("My… my box! It's open?! … Thank you. They're fantastic, right?", 'Meine … meine Kiste! Sie ist offen?! … Danke. Die ist fantastisch, oder?')),
        },
        {
          text: t('Is that your Viking helmet, Dad?', 'Ist das dein Wikingerhelm, Papa?'),
          if: (s) => on(s, 'vikingFound'),
          script: dad(
            t(
              'My helmet? Wow! THE SINGING VIKINGS! The best band in London! … Long, long ago.',
              'Mein Helm? Wow! DIE SINGENDEN WIKINGER! Die beste Band in London! … Vor langer, langer Zeit.'
            )
          ),
        },
        {
          text: t('Bye, Dad!', 'Tschüss, Papa!'),
          script: dad(t('Bye, Kit! La la la…', 'Tschüss, Kit! La la la …')),
          end: true,
        },
      ],
    },
  },
};

/** The shared dialogs, registered in `index.ts` next to the rooms' own. The
 *  canal module owns `school2` (and the attic `fetch`): the phone code here
 *  opens them by id. */
export const C2_DIALOGS: Record<string, DialogDef> = { wanda2, phonebook, grandpaPhone, dad2: dad2Dialog };
