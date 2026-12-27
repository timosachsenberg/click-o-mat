import { ROOM_H } from '../../engine/constants';
import { engine } from '../../engine/Engine';
import type { Actor } from '../../engine/Actor';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import {
  Layer,
  type AmbientDef,
  type AssetManifest,
  type DialogDef,
  type Facing,
  type HotspotDef,
  type LayerDef,
  type Rect,
  type RoomActorPlacement,
  type RoomDef,
  type ScriptOrLine,
  type Vec2,
} from '../../engine/types';
import { group } from '../../game/art/toon';
import { t } from '../lang';
import { stepIn, wandaFollows, wandaSettled } from '../moves';
import type { RoomModule } from '../module';
import { KITCHEN5_AMBIENTS, KITCHEN5_GARDEN, KITCHEN5_HIDE, KITCHEN5_LAYERS, KITCHEN5_SPOTS, KITCHEN5_TABLE } from './kitchen5';
import { BEDROOM_DONE, C2_SCHOOL, C3_ATTIC, C3_DAD, C3_DADREADY, C3_KITCHEN, I2, I3A, I3D, I3K, IEND, devScene } from '../dev';
import {
  AWAY,
  closeTurn,
  dropTurn,
  easy,
  giveTurn,
  goalLines,
  placeWanda,
  sevenSay,
  talkToDad as talkToDad2,
  turnOpen,
  turnTaken,
  wandaHotspot,
  wandaInView,
  withC2Actors,
  withC2Casts,
} from '../c2';
import { C3_EASY, PHOTO_SEEN, ROOF_TURN, c3, c3Items, giveRoofTurn, roofStarter } from '../c3';
import {
  C4_AMBIENTS,
  C4_LINES,
  KIT,
  PEANUT,
  SEVEN,
  UNDER,
  activeSays,
  c4,
  c4Enter,
  c4Exit,
  c4Hooks,
  c4Music,
  c4PartyHotspots,
  c4Stage,
  c4Toast,
  easy4,
  grandpaRides,
  grandpaSay,
  hasActor,
  holds,
  idle,
  inView as inView4,
  jobsDone,
  kitSay,
  memberHere,
  memberPos,
  moveMate,
  parkSpot,
  peanutSay4,
  peanutUnderLeaf,
  peanutWater,
  poseExists,
  say4,
  setArrival,
  sevenSay4,
  sevenWater,
  talkToGrandpa4,
  wandaInView4,
  withC4,
  withC4Actors,
  withC4Casts,
  wrong4,
  wrongEasy4,
  WANDA_KITCHEN,
  type C4Arrival,
  type C4Table,
} from '../c4';
import { C5_AMBIENTS, c5, c5Enter, c5Exit, c5Hotspots, c5Music, c5Night, lazy5, startChapter5, withC5Actors, withC5Casts } from '../c5';
import { DAD_CAST } from '../art/cast/dad';
import { GRANDMA_WATER_CAST } from '../art/cast/grandma';
import {
  BASKET_BOX,
  BEARD_BOX,
  BOILER_BOX,
  CAN_BOX,
  CALENDAR_BOX,
  calendarSaturday,
  CANHAND,
  DOOROPEN_BOX,
  FISH_EARS_FRAMES,
  FLASK_BOX,
  HOSE_BOX,
  KNITFLY_BOX,
  SOAP_BOX,
  TENDRIL_BOX,
  TENDRIL_FRAMES,
  TENDRIL_PIVOT,
  WOOLLY_BOX,
  boilerOpen,
  canInHand,
  canOnChair,
  doorOpen,
  flaskOpen,
  gardenHose,
  knitFly,
  soapBar,
  woollyBeard,
  woollyTrousers,
  FISH,
  FISH_FRAMES,
  FLY_BOX,
  HAND_BOX,
  KI,
  KITCHEN_ICONS,
  KNIT_BOX,
  LAMP_BOX,
  TOAST_BOX,
  banister,
  basket,
  bird,
  bowlGlass,
  coinGlint,
  cups,
  drop,
  dustPuff,
  flyingToast,
  fridgeOpen,
  garden,
  kitchenBg,
  knitting,
  lamp,
  minuteHand,
  ovenSlice,
  rollingCoin,
  steam,
  sunbeam,
  table,
  toastOnCeiling,
  BAG_BOX,
  BOOK_BOX,
  BOX_BOX,
  CHEESE_BOX,
  CLOUD_BOX,
  DROP_BOX,
  GCHAIR_BOX,
  HATSFLY_BOX,
  LEAF_BOX,
  NOTES_BOX,
  PLATES_BOX,
  PUFF_BOX,
  RAIN_BOX,
  SHINE_BOX,
  SHOOT_BOX,
  SHOOT_JOINT,
  SPLASH_BOX,
  SPLOSH_BOX,
  GCAN,
  GCAN_HIT,
  GCAN_MOUTH,
  STAR_BOX,
  STREAK_BOX,
  TOASTLEAF_BOX,
  VINES_BOX,
  bookOpen,
  chairDust,
  cheese4,
  dropShine,
  drop4,
  dustCloud,
  glassDrops,
  grandpaChair,
  hatsFloor,
  hatsFly,
  lampGlow,
  leaf4,
  musicNotes,
  partyBox,
  peanutBag,
  pingStar,
  plates4,
  purplePuff,
  rainGarden,
  rainStreaks,
  shoot4,
  splash4,
  splosh4,
  bigCan,
  bigCanSpray,
  tendrilLid,
  tendrilSleep,
  toastLeaf,
  vines4,
} from '../art/kitchen';

// ---- layout ----------------------------------------------------------------------------------
// The kitchen at 8:10 (spec 2.2): K1 Peanut fetches the fifty pence from
// behind the oven, K2 Grandma's glasses (on her head) and then the scarf,
// K3 the toast rocket (plate on the table, Dad's high note), and Grandma's
// check at the front door before Kit may leave for the market.
// Grandma skates loops round the table (an ambient) and comes over to Kit
// whenever Kit talks to her or gives her something.

const P = (x: number, y: number): Vec2 => ({ x, y });
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

/** A layer drawn in room coordinates, cut to the rect `r`. */
function roomLayer(id: string, depth: number, r: Rect, art: string | ((s: GameState) => string), rest: Partial<LayerDef> = {}): LayerDef {
  const wrap = (a: string) => group(a, `translate(${-r.x} ${-r.y})`);
  return { id, depth, x: r.x, y: r.y, w: r.w, h: r.h, svg: typeof art === 'string' ? wrap(art) : (s) => wrap(art(s)), ...rest };
}

const STAIRS_SPOT = P(188, 352);
/** Where Kit disappears up the stairs (behind the banister). */
const STAIRS_TOP = P(60, 206);
const FRIDGE_SPOT = P(236, 354);
const OVEN_SPOT = P(370, 368);
const SLIT_SPOT = P(486, 356);
/** Where Peanut stands, his trunk in the slit. */
const SLIT_MOUTH = P(457, 348);
/** Where Kit steps back to while Peanut is at the slit (making room for him and the dust). */
const SLIT_ASIDE = P(SLIT_SPOT.x + 34, SLIT_SPOT.y);
/** The dust cloud's centre: it bursts out of the slit (from behind the oven's
 *  corner), low between Peanut and Kit. */
const DUST = P(476, 324);
/** The dust cloud in front of Peanut (at the slit) but behind Kit (beside it), so her face stays clear. */
const DUST_DEPTH = (SLIT_MOUTH.y + SLIT_SPOT.y) / 2;
const BOWL_SPOT = P(506, 352);
const CUPBOARD_SPOT = P(552, 352);
const TEAPOT_SPOT = P(592, 352);
const PIPE_SPOT = P(662, 358);
/** Under the window's right end, beside the back chair (not behind the toaster). */
const WINDOW_SPOT = P(896, 358);
/** Right of the plate, so Kit doesn't hide it. */
const TABLE_SPOT = P(850, 430);
const TOASTER_SPOT = P(768, 428);
const PLATE_SPOT = TABLE_SPOT;
const CORNER_SPOT = P(966, 354);
const BASKET_SPOT = P(1022, 358);
const HALL_SPOT = P(1110, 354);
const DOOR_SPOT = P(1160, 394);
/** Right in front of the door (where Kit goes out). */
const DOORSTEP = P(1205, 350);
/** Grandma blocking the door for her check (a step from Kit, so her needles stay out of Kit's face). */
const CHECK_SPOT = P(1228, 376);
/** Where Grandma makes way for Kit after the check: down on her right, off Kit's way to the door. */
const MAKE_WAY = P(1240, 436);
/** Where the toast lands when there's no plate (off the table's left end). */
const TOAST_FLOOR = P(672, 430);

/** Grandma's skating loop round the table: behind it (only her top half
 *  shows over the table), down its right side, along the front, up its left. */
const LOOP: Vec2[] = [P(640, 360), P(930, 360), P(980, 436), P(560, 436)];
/** Where Grandma is behind the table: hidden but for her head and shoulders,
 *  so clicks there go to the toaster, the table and the window instead. */
const behindTable = (x: number, y: number) => y < 378 && x > 650 && x < 920;
/** The table's footprint (a hole in the walk area). */
const TABLE_HOLE: Vec2[] = [P(700, 380), P(870, 380), P(884, 395), P(870, 410), P(700, 410), P(686, 395)];
const inTable = (x: number, y: number) => x > 674 && x < 896 && y > 372 && y < 418;
/** Inside the table's footprint itself (no margin). */
function inHole(x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = TABLE_HOLE.length - 1; i < TABLE_HOLE.length; j = i++) {
    const a = TABLE_HOLE[i];
    const b = TABLE_HOLE[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** The next point of Grandma's loop (she starts at its third point, in her corner). */
let leg = 3;
/** Grandma has stopped Kit at the door once on this visit (later checks skip the "Stop!"). */
let checkedOnce = false;
/** When the pointer was last seen off Grandma (performance.now(), like the
 *  pointer's event times) — see pointedAt(). */
let pointerOffAt = 0;

// ---- shared lines ----------------------------------------------------------------------------

const TOOT = t('Toot!', 'Töröö!');
const TOOT_BIG = t('TOOT!', 'TÖRÖÖ!');
const YES = t('Yes!', 'Ja!');
const NO_WATER = t('NO, Peanut! No water!', 'NEIN, Peanut! Kein Wasser!');
const PLATE_ON_TABLE = t('The plate is on the table.', 'Der Teller steht auf dem Tisch.');
const PLATE_UNDER_TOAST = t('The plate is on the table. Under the toast!', 'Der Teller steht auf dem Tisch. Unter dem Toast!');
const HAND_TOO_BIG = t('My hand is too big.', 'Meine Hand ist zu groß.');
const PUT_ON_TIE = t('Put on your tie, dear!', 'Zieh deine Krawatte an, Schätzchen!');
const PUT_ON_SCARF = t('Put on your scarf, dear!', 'Zieh deinen Schal an, Schätzchen!');
const TIE_ON = t('I put on my tie.', 'Ich ziehe meine Krawatte an.');
const SCARF_ON = t("I put on my scarf. It's warm.", 'Ich ziehe meinen Schal an. Er ist warm.');
const HIGH_NOTE = t('The toast comes down when your dad sings the high note.', 'Der Toast kommt runter, wenn dein Papa den hohen Ton singt.');
const NOT_HUNGRY = t("No more toast, thank you. I'm not hungry now.", 'Kein Toast mehr, danke. Ich habe jetzt keinen Hunger.');
const TOO_FAST = t("Grandma? She's too fast!", 'Oma? Sie ist zu schnell!');
const HMM_NO = t('Hmm. No.', 'Hm. Nein.');
const DAD_UPSTAIRS = t('Dad is upstairs.', 'Papa ist oben.');

// ---- helpers ----------------------------------------------------------------------------------

/** A scene (not just a walk) is running: Grandma stops skating. */
const sceneRunning = (ctx: ScriptContext) => ctx.busy && !engine.interruptible;

/** The player points at Grandma (the sentence line names her): she waits,
 *  so a click can catch her on her skates. Only for a pointer brought onto
 *  her — one that has moved since it was last seen off her: a pointer resting
 *  where she skates past doesn't stop her (she would park in front of
 *  whatever it rests on). Not after a tap: touch has no hover, and its
 *  pointer stays where the last tap was. */
function pointedAt(): boolean {
  const rs = engine.roomScene;
  const ptr = rs?.input.activePointer;
  if (ptr && !ptr.wasTouch && rs.input.isOver && ptr.y < ROOM_H && !engine.dialogMode && !engine.menuOpen) {
    const w = rs.cameras.main.getWorldPoint(ptr.x, ptr.y);
    if (rs.hotspotAt({ x: w.x, y: w.y })?.id === 'grandma') return ptr.moveTime > pointerOffAt;
  }
  pointerOffAt = performance.now();
  return false;
}

/** A pause that Esc doesn't cut short (for ambients). */
const pause = (ctx: ScriptContext, ms: number) => ctx.tween({ v: 0 }, { v: 1 }, ms, { skippable: false });

/** Peanut shows himself on Kit's hair (the `peanutonkit` frame at her feet). */
async function peanutUp(ctx: ScriptContext, pose?: string, ms = 900): Promise<void> {
  const p = ctx.player;
  ctx.face('player', 'down');
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
  if (pose) await ctx.animate('peanutonkit', pose, ms);
}

function peanutAway(ctx: ScriptContext): void {
  ctx.animate('peanutonkit', null);
  ctx.place('peanutonkit', -300, 400);
}

/** Where Grandma stands to talk to Kit (at `k`): beside her on the side
 *  `side`, at her depth. */
function besideKit(k: Vec2, side: number): Vec2 {
  const x = Math.min(1240, Math.max(40, k.x + side * 72));
  let y = Math.min(440, Math.max(352, k.y));
  if (x > 290 && x < 456 && y < 366) y = 368;
  return P(x, y);
}

/** Grandma stops and skates over to Kit, unless she already stands well
 *  beside her: not too close, not too far, at her depth, not behind the table. */
async function grandmaJoin(ctx: ScriptContext): Promise<void> {
  const g = ctx.actor('grandma');
  const p = ctx.player;
  const k = P(p.x, p.y);
  g.stop();
  const dx = Math.abs(g.x - k.x);
  if (dx < 60 || dx > 110 || Math.abs(g.y - k.y) > 24 || behindTable(g.x, g.y)) {
    const bad = (s: Vec2) => inTable(s.x, s.y) || behindTable(s.x, s.y) || Math.abs(s.x - k.x) < 60;
    let side = g.x >= k.x ? 1 : -1;
    if (bad(besideKit(k, side))) side = -side;
    await skate(ctx, clearRoute(P(g.x, g.y), [[besideKit(k, side)]], k));
  }
  ctx.face('grandma', g.x < p.x ? 'right' : 'left');
  ctx.face('player', g.x < p.x ? 'left' : 'right');
}

/** How close Grandma comes to Kit (at `k`) skating along `pts`. A step in
 *  depth counts 1.5× (passing in front of or behind her reads as passing);
 *  a leg through the table counts as 0 (she would go round it, somewhere else). */
function clearance(pts: Vec2[], k: Vec2): number {
  let min = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6));
    for (let j = 0; j <= n; j++) {
      const x = a.x + ((b.x - a.x) * j) / n;
      const y = a.y + ((b.y - a.y) * j) / n;
      if (inHole(x, y)) return 0;
      min = Math.min(min, Math.hypot(x - k.x, (y - k.y) * 1.5));
    }
  }
  return min;
}

/** Ways round the table along its back, from either end to the other (for
 *  when Kit stands right in front of it, with no room to pass her). */
const ROUND_TABLE: Vec2[][] = [
  [P(904, 432), P(930, 362), P(640, 362)],
  [P(668, 432), P(640, 362), P(930, 362)],
  [P(640, 362), P(930, 362), P(904, 432)],
  [P(930, 362), P(640, 362), P(668, 432)],
];

/** Of the `routes` from `from` (in order of preference, each also tried
 *  swinging round Kit first, in front of her or behind her, or going round
 *  the table), the first that keeps clear of Kit and ends at least `endGap`
 *  from her; else the clearest. */
function clearRoute(from: Vec2, routes: Vec2[][], k: Vec2, endGap = 0): Vec2[] {
  const swing = (r: Vec2[], y: number): Vec2[] => {
    const dir = r[0].x >= from.x ? 1 : -1;
    const x = (d: number) => Math.min(1240, Math.max(40, k.x + d * 50));
    return [P(x(-dir), y), P(x(dir), y), ...r];
  };
  const all = [
    ...routes,
    ...routes.map((r) => swing(r, Math.min(440, k.y + 70))),
    ...routes.map((r) => swing(r, Math.max(350, k.y - 70))),
    ...ROUND_TABLE.flatMap((d) => routes.map((r) => [...d, ...r])),
  ];
  const score = (r: Vec2[]) => clearance([from, ...r], k);
  const end = (r: Vec2[]) => r[r.length - 1];
  const ok = all.find((r) => score(r) >= 56 && Math.hypot(end(r).x - k.x, end(r).y - k.y) >= endGap);
  return ok ?? all.reduce((a, b) => (score(b) > score(a) ? b : a));
}

/** Grandma skates along `route` (at full speed with `sprint`). */
async function skate(ctx: ScriptContext, route: Vec2[], sprint = false): Promise<void> {
  for (const p of route) {
    const walk = ctx.walkTo('grandma', p.x, p.y);
    if (sprint) ctx.actor('grandma').sprint = true;
    await walk;
  }
}

/** Where Kit goes to talk to Grandma: beside her (as the engine would pick
 *  for an actor), but never behind or inside the table — from there Grandma
 *  skates over to her (`grandmaJoin`). Read when Kit is sent off. */
function grandmaApproach(): Vec2 | undefined {
  const actors = engine.roomScene?.actors;
  const g = actors?.get('grandma');
  const p = actors?.get('player');
  if (!g || !p) return undefined;
  const side = p.x <= g.x ? -1 : 1;
  const x = Math.min(1240, Math.max(40, g.x + side * (55 * g.sprite.scale + 25)));
  let y = g.y;
  if ((x > 640 && x < 930 && y < 400) || inTable(x, y)) y = 432;
  if (x > 290 && x < 456 && y < 366) y = 368;
  return P(x, y);
}

const grandma = (ctx: ScriptContext, line: string) => ctx.say('grandma', line);

/** Grandma at full speed (on her skates, the double-click sprint). */
async function grandmaDash(ctx: ScriptContext, x: number, y: number): Promise<void> {
  const walk = ctx.walkTo('grandma', x, y);
  ctx.actor('grandma').sprint = true;
  await walk;
}

/** Grandma is near a scene at x `x0` and in front of it (big in the
 *  foreground): she skates to `spot` and watches from there. With
 *  `join`, she also comes over to `spot` when she's far away. */
async function grandmaWatch(ctx: ScriptContext, x0: number, spot: Vec2, join = false): Promise<void> {
  const g = ctx.actor('grandma');
  g.stop();
  const dx = Math.abs(g.x - x0);
  if ((g.y > 395 && dx < 170) || (join && dx > 380)) await grandmaDash(ctx, spot.x, spot.y);
  ctx.face('grandma', g.x < x0 ? 'right' : 'left');
}

/** Show the transient "fly" toast at a point (centre), spinning freely. */
function flyToast(ctx: ScriptContext, x: number, y: number) {
  const f = ctx.layerObj('flytoast');
  f.setOrigin(0.5).setPosition(x, y).setAngle(0).setScale(1).setAlpha(1).setVisible(true);
  return f;
}

/** The lamp swings, the cups rattle: Dad is singing. */
async function houseShakes(ctx: ScriptContext, deg: number, skippable: boolean): Promise<void> {
  const l = ctx.layerObj('lamp');
  const c = ctx.layerObj('cups');
  c.setX(KI.cupboard.x);
  void ctx.tween(c, { x: KI.cupboard.x + 2, yoyo: true, repeat: deg > 6 ? 9 : 5 }, 45, { skippable }).then(() => c.setX(KI.cupboard.x));
  for (const a of [deg, -deg * 0.8, deg * 0.55, -deg * 0.3, 0]) await ctx.tween(l, { angle: a, ease: 'Sine.easeInOut' }, 280, { skippable });
}

// ---- K1: fifty pence from behind the oven ------------------------------------------------------

async function fetchCoin(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('moneyFound')) return;
  const p = ctx.player;
  await grandmaWatch(ctx, SLIT_SPOT.x, LOOP[0]);
  await peanutUp(ctx);
  await ctx.playerSay(t('Peanut, can you help me?', 'Peanut, kannst du mir helfen?'));
  await ctx.say('peanutonkit', TOOT);
  // Kit puts him down; he trots to the slit and puts his trunk in.
  peanutAway(ctx);
  ctx.place('peanut', p.x - 16, p.y + 3, 'left');
  const aside = ctx.walkTo('player', SLIT_ASIDE.x, SLIT_ASIDE.y);
  await ctx.walkTo('peanut', SLIT_MOUTH.x, SLIT_MOUTH.y);
  await aside;
  ctx.face('peanut', 'up');
  ctx.face('player', 'left');
  ctx.sfx('step');
  await ctx.animate('peanut', 'sniff', 700);
  ctx.sfx('step');
  await ctx.animate('peanut', 'sniff', 700);
  // ACHOO! A cloud of dust out of the slit.
  void ctx.animate('peanut', 'sneeze', 900);
  const dust = ctx.layerObj('dust');
  dust.setPosition(DUST.x, DUST.y).setScale(0.4).setAlpha(1).setVisible(true);
  ctx.shake(250, 0.006);
  ctx.sfx('deny');
  await ctx.tween(dust, { scale: 1.15, ease: 'Back.easeOut' }, 280);
  void ctx.tween(dust, { alpha: 0, y: DUST.y - 24, scale: 1.35, delay: 700, ease: 'Quad.easeIn' }, 1100);
  await ctx.say('peanut', t('ACHOO!', 'HATSCHI!'));
  await ctx.playerSay(t('Bless you!', 'Gesundheit!'));
  // Out he comes, black with dust — and shakes himself grey again.
  ctx.face('peanut', 'down');
  void ctx.animate('peanut', 'dusty');
  await ctx.playerSay(t('Oh! Peanut, you are black!', 'Oh! Peanut, du bist ja ganz schwarz!'));
  const pea = ctx.actor('peanut').sprite;
  dust.setPosition(pea.x, pea.y - 14).setScale(0.3).setAlpha(0.9).setVisible(true);
  void ctx.tween(dust, { scale: 0.75, alpha: 0, ease: 'Quad.easeOut' }, 900);
  await ctx.tween(pea, { x: pea.x + 3, yoyo: true, repeat: 7 }, 45);
  ctx.animate('peanut', null);
  await ctx.wait(500);
  dust.setVisible(false);
  // There's the coin, in his trunk.
  await ctx.animate('peanut', 'coin');
  await ctx.say('peanut', TOOT);
  await ctx.walkTo('player', SLIT_MOUTH.x + 26, SLIT_MOUTH.y + 8);
  ctx.face('player', 'left');
  ctx.animate('peanut', null);
  ctx.addItem('fiftypence');
  ctx.setFlag('moneyFound');
  await ctx.repaint();
  await ctx.playerSay(t('Thank you, Peanut!', 'Danke, Peanut!'));
  // Back into her hair.
  ctx.place('peanut', -300, 400);
  await peanutUp(ctx, 'toot', 700);
  peanutAway(ctx);
}

// ---- K2: Grandma's glasses, then the scarf ------------------------------------------------------

async function scarfReady(ctx: ScriptContext): Promise<void> {
  await grandma(ctx, t('Click, click, click… ready! Here\'s your new school scarf. Red and yellow, like your tie.', 'Klick, klick, klick … fertig! Hier ist dein neuer Schulschal. Rot und gelb, wie deine Krawatte.'));
  ctx.setFlag('scarfTaken');
  ctx.addItem('scarf');
  await ctx.repaint();
}

async function showPeanutToGrandma(ctx: ScriptContext): Promise<void> {
  await peanutUp(ctx);
  if (!ctx.flag('grandmaGlasses')) {
    await grandma(ctx, t('A mouse! Hello, little mouse!', 'Eine Maus! Hallo, kleine Maus!'));
    void ctx.animate('peanutonkit', 'toot', 900);
    ctx.shake(200, 0.004);
    await ctx.say('peanutonkit', TOOT_BIG);
    await ctx.playerSay(t("He's an elephant, Grandma!", 'Er ist ein Elefant, Oma!'));
    await grandma(ctx, t('Of course, dear. A grey elephant with a long tail.', 'Natürlich, Schätzchen. Ein grauer Elefant mit einem langen Schwanz.'));
  } else {
    await grandma(ctx, t('An elephant! A very small elephant! From Grandpa? Of course.', 'Ein Elefant! Ein sehr kleiner Elefant! Von Opa? Natürlich.'));
    await ctx.say('peanutonkit', TOOT);
    await grandma(ctx, t('Grandpa sends crazy things. Last year: a singing plant!', 'Opa schickt verrückte Sachen. Letztes Jahr: eine singende Pflanze!'));
  }
  peanutAway(ctx);
  // Back to Grandma (the dialog goes on).
  ctx.face('player', ctx.actor('grandma').x < ctx.player.x ? 'left' : 'right');
}

// ---- K3: breakfast — the toast rocket ----------------------------------------------------------

async function pushToaster(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('breakfastDone')) return ctx.playerSay(NOT_HUNGRY);
  if (ctx.flag('toastUp')) return ctx.playerSay(t('My toast is up there. One toast is enough!', 'Mein Toast ist da oben. Ein Toast reicht!'));
  ctx.sfx('zap');
  ctx.flash(0xfff4c0, 160);
  ctx.shake(220, 0.008);
  const f = flyToast(ctx, KI.toaster.x - 8, 296);
  await ctx.tween(f, { x: KI.toast.x, y: KI.toast.y + 6, angle: 720, ease: 'Cubic.easeOut' }, 520);
  ctx.setFlag('toastUp');
  await ctx.repaint();
  f.setVisible(false);
  ctx.sfx('step');
  await ctx.playerSay(t('Wow! My toast! It\'s on the ceiling!', 'Wow! Mein Toast! Er klebt an der Decke!'));
  await grandmaWatch(ctx, ctx.player.x, LOOP[1], true);
  await grandma(ctx, t("Grandpa's Turbo-Toaster!", 'Opas Turbo-Toaster!'));
  await grandma(ctx, HIGH_NOTE);
  if (ctx.easyMode && !ctx.flag('plateOnTable')) {
    await ctx.playerSay(t("Toast from the ceiling… Let's put a plate on the table, under the toast. Then Dad can sing!", 'Toast von der Decke … Lass uns einen Teller auf den Tisch stellen, unter den Toast. Dann kann Papa singen!'));
  }
}

async function putPlate(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('plateOnTable')) return ctx.playerSay(PLATE_ON_TABLE);
  ctx.removeItem('plate');
  ctx.setFlag('plateOnTable');
  await ctx.repaint();
  ctx.sfx('step');
  await ctx.playerSay(ctx.flag('toastUp') ? PLATE_UNDER_TOAST : PLATE_ON_TABLE);
}

/** Dad's high note — and what it does to the toast. */
async function highNote(ctx: ScriptContext): Promise<void> {
  await ctx.say('dadvoice', t('For you? Of course! LA LA LAAAAAA!', 'Für dich? Na klar! LA LA LAAAAAA!'));
  ctx.sfx('thunder');
  ctx.shake(900, 0.012);
  await houseShakes(ctx, 12, true);
  if (ctx.flag('breakfastDone')) {
    await ctx.playerSay(t('Great singing, Dad!', 'Toll gesungen, Papa!'));
    return;
  }
  if (!ctx.flag('toastUp')) {
    await ctx.playerSay(t('Great singing, Dad! But my toast is in the toaster.', 'Toll gesungen, Papa! Aber mein Toast ist im Toaster.'));
    return;
  }
  // The toast comes unstuck.
  await grandmaWatch(ctx, KI.plate.x, LOOP[1]);
  ctx.setFlag('toastUp', false);
  await ctx.repaint();
  const f = flyToast(ctx, KI.toast.x, KI.toast.y + 6);
  f.setAngle(170);
  if (ctx.flag('plateOnTable')) {
    await ctx.tween(f, { x: KI.plate.x, y: KI.plate.y - 10, angle: 360, ease: 'Bounce.easeOut' }, 900);
    ctx.sfx('step');
    await ctx.walkTo('player', PLATE_SPOT.x, PLATE_SPOT.y);
    ctx.face('player', 'up');
    await ctx.wait(300);
    f.setVisible(false);
    ctx.setFlag('breakfastDone');
    await ctx.repaint();
    ctx.sfx('win');
    await ctx.playerSay(t('Mmm! Breakfast!', 'Mmm! Frühstück!'));
    await peanutUp(ctx);
    await ctx.playerSay(t('Here, Peanut. A crumb for you.', 'Hier, Peanut. Ein Krümel für dich.'));
    void ctx.animate('peanutonkit', 'toot', 900);
    await ctx.say('peanutonkit', TOOT);
    peanutAway(ctx);
    return;
  }
  // No plate: onto the table's end, off it and onto the floor.
  await ctx.tween(f, { x: KI.toast.x - 10, y: KI.table.cy - 12, angle: 300, ease: 'Quad.easeIn' }, 520);
  ctx.sfx('step');
  await ctx.tween(f, { x: TOAST_FLOOR.x, y: TOAST_FLOOR.y, angle: 360, ease: 'Quad.easeIn' }, 420);
  f.setAngle(0);
  const g = ctx.actor('grandma');
  g.stop();
  await grandma(ctx, t("Don't eat toast from the floor, dear! Push the button again.", 'Iss keinen Toast vom Boden, Schätzchen! Drück noch mal auf den Knopf.'));
  await ctx.walkTo('grandma', TOAST_FLOOR.x + 26, TOAST_FLOOR.y);
  ctx.face('grandma', 'left');
  await ctx.wait(250);
  f.setVisible(false);
  await ctx.walkTo('grandma', KI.window.x + 70, 362);
  ctx.face('grandma', 'up');
  // Out of the open window it goes.
  flyToast(ctx, KI.window.x + 70, 300);
  await ctx.tween(f, { x: KI.window.x + 40, y: KI.window.y + 70, scale: 0.3, angle: -540, alpha: 0.2, ease: 'Sine.easeOut' }, 700);
  f.setVisible(false).setAlpha(1).setScale(1);
  ctx.face('grandma', 'left');
  await grandma(ctx, t('For the birds!', 'Für die Vögel!'));
  void flyBird(ctx, true);
}

/** A bird crosses the garden behind the window. */
async function flyBird(ctx: ScriptContext, skippable = false): Promise<void> {
  const b = ctx.layerObj('bird');
  const { x, y, w } = KI.window;
  b.setPosition(x + w + 20, y + 50).setAlpha(1).setFlipX(true);
  await ctx.tween(b, { x: x + w / 2, y: y + 30, ease: 'Sine.easeOut' }, 1300, { skippable });
  await ctx.tween(b, { x: x - 50, y: y + 46, ease: 'Sine.easeIn' }, 1300, { skippable });
  b.setAlpha(0);
}

// ---- Grandma's check at the front door ----------------------------------------------------------

async function goOut(ctx: ScriptContext): Promise<void> {
  wandaFollows(ctx, 'market', DOORSTEP);
  await ctx.walkTo('player', DOORSTEP.x, DOORSTEP.y);
  ctx.face('player', 'up');
  ctx.sfx('open');
  await ctx.goToRoom('market', 'home', { ownScene: true });
}

async function frontDoor(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('leftHome')) return goOut(ctx);
  // Grandma skates in front of the door (round Kit, not through her).
  const g = ctx.actor('grandma');
  g.stop();
  await skate(ctx, clearRoute(P(g.x, g.y), [[CHECK_SPOT]], P(ctx.player.x, ctx.player.y)), true);
  ctx.face('grandma', 'left');
  ctx.face('player', 'right');
  if (!checkedOnce) await grandma(ctx, t('Stop! Wait, Kit!', 'Halt! Warte, Kit!'));
  checkedOnce = true;
  // 1. The school bag.
  await grandma(ctx, t('School bag?', 'Schultasche?'));
  if (!ctx.flag('bagTaken')) return grandma(ctx, t("No school bag, no school! It's behind your bedroom door, dear!", 'Keine Schultasche, keine Schule! Sie ist hinter deiner Zimmertür, Schätzchen!'));
  await ctx.playerSay(YES);
  // 2. The tie (put on at once if it's only in the bag).
  await grandma(ctx, t('Tie?', 'Krawatte?'));
  if (!ctx.flag('tieOn')) {
    if (!ctx.hasItem('tie')) return grandma(ctx, t("Where's your tie, Kit?", 'Wo ist deine Krawatte, Kit?'));
    await grandma(ctx, PUT_ON_TIE);
    ctx.removeItem('tie');
    ctx.setFlag('tieOn');
    await ctx.repaint();
    await ctx.playerSay(TIE_ON);
  } else await ctx.playerSay(YES);
  // 3. The scarf.
  await grandma(ctx, t('Scarf?', 'Schal?'));
  if (!ctx.flag('scarfOn')) {
    if (!ctx.hasItem('scarf')) return grandma(ctx, t('Your scarf! Ask me for your scarf, dear!', 'Dein Schal! Frag mich nach deinem Schal, Schätzchen!'));
    await grandma(ctx, PUT_ON_SCARF);
    ctx.removeItem('scarf');
    ctx.setFlag('scarfOn');
    await ctx.repaint();
    await ctx.playerSay(SCARF_ON);
  } else await ctx.playerSay(YES);
  // 4. Breakfast.
  await grandma(ctx, t('Breakfast?', 'Frühstück?'));
  if (!ctx.flag('breakfastDone')) return grandma(ctx, t("Don't go to school without breakfast!", 'Geh nicht ohne Frühstück zur Schule!'));
  await ctx.playerSay(YES);
  // 5. The money.
  await grandma(ctx, t('Money?', 'Geld?'));
  if (!ctx.flag('moneyFound')) return grandma(ctx, t("Your fifty pence! It's behind the oven!", 'Deine fünfzig Pence! Sie liegen hinter dem Ofen!'));
  await ctx.playerSay(YES);
  // All there — and the little elephant?
  await grandma(ctx, t("And where's your little elephant?", 'Und wo ist dein kleiner Elefant?'));
  await peanutUp(ctx);
  await ctx.say('peanutonkit', TOOT);
  await grandma(ctx, t('… In your hair. Good!', '… In deinen Haaren. Gut!'));
  peanutAway(ctx);
  await grandma(ctx, t("Off you go! Bye! Don't be late!", 'Ab mit dir! Tschüss! Komm nicht zu spät!'));
  ctx.setFlag('leftHome');
  ctx.face('player', 'right');
  await ctx.playerSay(t('Bye, Grandma! Let\'s go, Peanut!', 'Tschüss, Oma! Los geht\'s, Peanut!'));
  await ctx.walkTo('grandma', MAKE_WAY.x, MAKE_WAY.y);
  ctx.face('grandma', 'left');
  await goOut(ctx);
}

// ---- the intro ---------------------------------------------------------------------------------

async function intro(ctx: ScriptContext): Promise<void> {
  const p = ctx.player;
  await ctx.wait(500);
  // Grandma skates in fast.
  ctx.place('grandma', 980, 420, 'left');
  void ctx.say('grandma', t('Wheee!', 'Juhuuu!'));
  await grandmaDash(ctx, p.x + 80, p.y);
  ctx.face('grandma', 'left');
  ctx.face('player', 'right');
  await grandma(ctx, t('Good morning, Kit!', 'Guten Morgen, Kit!'));
  await grandma(ctx, t("Here's fifty pence. Buy a banana for your lunch at the market.", 'Hier sind fünfzig Pence. Kauf dir auf dem Markt eine Banane fürs Mittagessen.'));
  // The coin slips from her glove, rolls across the floor — plink, behind the oven.
  const g = ctx.actor('grandma');
  const c = ctx.layerObj('rollcoin');
  c.setOrigin(0.5).setPosition(g.x - 18, g.y - 56).setAngle(0).setScale(1.4).setVisible(true);
  await ctx.tween(c, { y: p.y - 6, ease: 'Bounce.easeOut' }, 600);
  ctx.sfx('step');
  await ctx.tween(c, { x: 300, y: 384, angle: 540, ease: 'Sine.easeInOut' }, 900);
  await ctx.tween(c, { x: KI.coin.x, y: KI.coin.y + 6, angle: 900, ease: 'Sine.easeIn' }, 700);
  c.setVisible(false);
  ctx.sfx('pickup');
  ctx.setFlag('coinLost');
  await ctx.repaint();
  await ctx.playerSay(t('Oh no!', 'Oh nein!'));
  await grandma(ctx, t('Oops! Sorry, dear. My skates are too fast.', 'Hoppla! Tut mir leid, Schätzchen. Meine Inliner sind zu schnell.'));
  await grandma(ctx, t("And remember: don't go to school without your school bag, your tie and your scarf!", 'Und denk dran: Geh nicht ohne Schultasche, Krawatte und Schal zur Schule!'));
  await grandma(ctx, t("And don't forget your breakfast! And your money!", 'Und vergiss dein Frühstück nicht! Und dein Geld!'));
  await ctx.playerSay(t('OK, Grandma.', 'OK, Oma.'));
  leg = 0;
}

// ---- dialogs -----------------------------------------------------------------------------------

const DIALOGS: Record<string, DialogDef> = {
  grandma: {
    id: 'grandma',
    start: 'main',
    nodes: {
      main: {
        choices: [
          {
            text: t('Good morning, Grandma!', 'Guten Morgen, Oma!'),
            script: (ctx) => grandma(ctx, t('Good morning, Kit! Wheee!', 'Guten Morgen, Kit! Juhuuu!')),
          },
          {
            text: t("Where's my breakfast?", 'Wo ist mein Frühstück?'),
            if: (s) => !s.getFlag('breakfastDone'),
            script: async (ctx) => {
              if (ctx.flag('toastUp')) {
                await grandma(ctx, t("It's on the ceiling, dear!", 'Er klebt an der Decke, Schätzchen!'));
                await grandma(ctx, HIGH_NOTE);
                return;
              }
              await grandma(ctx, t('Your toast is in the toaster. Push the button!', 'Dein Toast ist im Toaster. Drück auf den Knopf!'));
              await grandma(ctx, t("It's Grandpa's toaster. It's a bit crazy.", 'Das ist Opas Toaster. Er ist ein bisschen verrückt.'));
            },
          },
          {
            text: t("Where's my money?", 'Wo ist mein Geld?'),
            if: (s) => !s.getFlag('moneyFound'),
            script: (ctx) => grandma(ctx, t('Behind the oven, dear. Sorry! My skates are too fast.', 'Hinter dem Ofen, Schätzchen. Tut mir leid! Meine Inliner sind zu schnell.')),
          },
          {
            text: t('Can I have my scarf, please?', 'Kann ich bitte meinen Schal haben?'),
            if: (s) => !s.getFlag('scarfTaken') && !s.getFlag('grandmaGlasses'),
            script: async (ctx) => {
              await grandma(ctx, t("Your scarf? It's nearly ready. But I can't see!", 'Dein Schal? Er ist fast fertig. Aber ich kann nichts sehen!'));
              await grandma(ctx, t('Where are my glasses?', 'Wo ist meine Brille?'));
            },
            next: 'glasses',
          },
          {
            text: t('Can I have my scarf, please?', 'Kann ich bitte meinen Schal haben?'),
            if: (s) => !s.getFlag('scarfTaken') && !!s.getFlag('grandmaGlasses'),
            script: scarfReady,
          },
          {
            text: t('Look, Grandma! This is Peanut.', 'Schau mal, Oma! Das ist Peanut.'),
            if: (s) => s.hasItem('peanut'),
            script: showPeanutToGrandma,
          },
          {
            text: t('Why are you on skates?', 'Warum fährst du Inliner?'),
            script: (ctx) => grandma(ctx, t("In-line skating is my sport, dear! I'm in a club!", 'Inlineskaten ist mein Sport, Schätzchen! Ich bin in einem Klub!')),
          },
          {
            text: t('Bye!', 'Tschüss!'),
            script: (ctx) => grandma(ctx, t("Bye! Don't be late!", 'Tschüss! Komm nicht zu spät!')),
            end: true,
          },
        ],
      },
      // Where are Grandma's glasses? (They're on her head, of course.)
      glasses: {
        choices: [
          {
            text: t("Your glasses? They're under the table.", 'Deine Brille? Sie ist unter dem Tisch.'),
            script: async (ctx) => {
              // Round the table she goes, bent down — the way round that
              // keeps clear of Kit — and looks under it from an end away from her.
              const k = P(ctx.player.x, ctx.player.y);
              const back = P(ctx.actor('grandma').x, ctx.actor('grandma').y);
              const [fl, fr, bl, br] = [P(700, 428), P(872, 428), P(640, 362), P(930, 362)];
              const round = clearRoute(back, [[fl, fr], [fr, fl], [br, bl, fl], [bl, br, fr], [fl], [fr]], k, 80);
              await skate(ctx, round);
              ctx.face('grandma', 'up');
              await ctx.wait(400);
              await grandma(ctx, t('Under the table? No!', 'Unter dem Tisch? Nein!'));
              await skate(ctx, clearRoute(round[round.length - 1], [[back], [...round.slice(0, -1).reverse(), back]], k));
              ctx.face('grandma', back.x < ctx.player.x ? 'right' : 'left');
            },
          },
          {
            text: t("Your glasses? They're in the fridge.", 'Deine Brille? Sie ist im Kühlschrank.'),
            script: async (ctx) => {
              const k = P(ctx.player.x, ctx.player.y);
              const back = P(ctx.actor('grandma').x, ctx.actor('grandma').y);
              const fridge = P(FRIDGE_SPOT.x + 4, FRIDGE_SPOT.y + 4);
              // Off she skates (round Kit, not through her); the camera goes along to the fridge.
              const walk = skate(ctx, clearRoute(back, [[fridge]], k), true);
              await ctx.panCamera(360, undefined, 900);
              await walk;
              ctx.face('grandma', 'up');
              ctx.sfx('open');
              ctx.layerObj('fridgeopen').setVisible(true);
              await ctx.wait(600);
              await grandma(ctx, t('In the fridge? … Only cheese!', 'Im Kühlschrank? … Nur Käse!'));
              ctx.layerObj('fridgeopen').setVisible(false);
              ctx.sfx('step');
              await skate(ctx, clearRoute(fridge, [[back]], k));
              ctx.face('grandma', back.x < ctx.player.x ? 'right' : 'left');
              await ctx.followPlayer();
            },
          },
          {
            text: t("Your glasses? They're on Bubbles.", 'Deine Brille? Sie ist auf Bubbles.'),
            script: (ctx) => grandma(ctx, t("On the goldfish? Don't be silly, dear!", 'Auf dem Goldfisch? Sei nicht albern, Schätzchen!')),
          },
          {
            text: t("Your glasses? They're on your head!", 'Deine Brille? Sie ist auf deinem Kopf!'),
            script: async (ctx) => {
              await grandma(ctx, t('On my head? …', 'Auf meinem Kopf? …'));
              ctx.setFlag('grandmaGlasses');
              await ctx.repaint();
              ctx.sfx('pickup');
              await grandma(ctx, t('Oh! Ha ha! Silly me! Thank you, Kit!', 'Oh! Ha ha! Ich Dummerchen! Danke, Kit!'));
              await scarfReady(ctx);
            },
            end: true,
          },
          {
            text: t("I don't know.", 'Ich weiß nicht.'),
            script: (ctx) => grandma(ctx, t('Well, find them, dear!', 'Tja, dann such sie, Schätzchen!')),
            next: 'main',
          },
        ],
      },
    },
  },
  dad: {
    id: 'dad',
    start: 'main',
    nodes: {
      main: {
        choices: [
          {
            text: t('Morning, Dad!', 'Morgen, Papa!'),
            script: (ctx) => ctx.say('dadvoice', t('Morning, Kit! La la la!', 'Morgen, Kit! La la la!')),
          },
          {
            text: t('Dad, can you sing the high note, please?', 'Papa, kannst du bitte den hohen Ton singen?'),
            script: highNote,
            end: true,
          },
          {
            text: t("There's an elephant in my room!", 'In meinem Zimmer ist ein Elefant!'),
            script: (ctx) => ctx.say('dadvoice', t('An elephant? Ha ha! Very funny, Kit!', 'Ein Elefant? Ha ha! Sehr lustig, Kit!')),
          },
          {
            text: t('Bye, Dad!', 'Tschüss, Papa!'),
            script: (ctx) => ctx.say('dadvoice', t('Bye! Have a great day at school!', 'Tschüss! Einen tollen Tag in der Schule!')),
            end: true,
          },
        ],
      },
    },
  },
};

// ---- hotspots ----------------------------------------------------------------------------------

/** Coming down from the bedroom: Kit appears on the stairs (behind the
 *  banister) and walks down into the kitchen. */
async function downStairs(ctx: ScriptContext): Promise<void> {
  const p = ctx.player;
  const entry = room.entries.stairs;
  if (Math.abs(p.x - entry.x) > 2 || Math.abs(p.y - entry.y) > 2) return;
  p.setPosition(STAIRS_TOP.x, STAIRS_TOP.y);
  ctx.face('player', 'right');
  await ctx.roomShown();
  void ctx.animate('player', 'walk');
  await ctx.tween(p.sprite, { x: STAIRS_SPOT.x, y: STAIRS_SPOT.y }, 800);
  ctx.animate('player', null);
  await ctx.walkTo('player', entry.x + 20, entry.y - 10);
}

async function climbStairs(ctx: ScriptContext): Promise<void> {
  // Up the stairs, behind the banister.
  wandaFollows(ctx, 'bedroom', STAIRS_SPOT);
  ctx.face('player', 'left');
  void ctx.animate('player', 'walk');
  await ctx.tween(ctx.player.sprite, { x: STAIRS_TOP.x, y: STAIRS_TOP.y }, 900);
  ctx.animate('player', null);
  await ctx.goToRoom('bedroom', 'door', { ownScene: true });
}

async function openFridge(ctx: ScriptContext): Promise<void> {
  ctx.sfx('open');
  ctx.layerObj('fridgeopen').setVisible(true);
  await ctx.playerSay(t("Milk, cheese… and Grandma's old skates?", 'Milch, Käse … und Omas alte Inliner?'));
  ctx.layerObj('fridgeopen').setVisible(false);
  ctx.sfx('step');
}

async function plateFromCupboard(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('breakfastDone')) return ctx.playerSay(t("No more plates. I'm not hungry now.", 'Keine Teller mehr. Ich habe jetzt keinen Hunger.'));
  if (ctx.hasItem('plate') || ctx.flag('plateOnTable')) return ctx.playerSay(t("I've got a plate.", 'Ich habe einen Teller.'));
  ctx.sfx('open');
  ctx.addItem('plate');
  await ctx.playerSay(t('A plate. I take one.', 'Ein Teller. Ich nehme einen.'));
}

async function trunkToWater(ctx: ScriptContext): Promise<void> {
  await peanutUp(ctx, 'sniff', 1100);
  await ctx.playerSay(NO_WATER);
  peanutAway(ctx);
}

async function talkToDad(ctx: ScriptContext): Promise<void> {
  await ctx.dialog('dad');
}

// ---- chapter 2: the transit (spec §2.5) --------------------------------------------------------
// About 9:40: Kit and Wanda pass through on their way to the attic (or back
// to the market). Grandma is at school with Kit's class, Dad still sings in
// the shower. No puzzle; a few hotspots get a chapter-2 line.

const c2 = (s: GameState) => !!s.getFlag('c2Started');
const inC2 = () => !!engine.state && c2(engine.state);

/** Chapter 2's reactions over chapter 1's: each key of `ch2` reads its value
 *  once `c2Started` is set, and chapter 1's own (or none) before. */
function withC2Lines(rec: Record<string, ScriptOrLine>, ch2: Record<string, ScriptOrLine>): Record<string, ScriptOrLine> {
  for (const [k, v] of Object.entries(ch2)) {
    const ch1 = rec[k];
    Object.defineProperty(rec, k, { get: () => (inC2() ? v : ch1), enumerable: true, configurable: true });
  }
  return rec;
}

const PEANUT_FIRST_TOAST = t('No time for toast. Peanut first!', 'Keine Zeit für Toast. Zuerst Peanut!');

async function knockC2(ctx: ScriptContext): Promise<void> {
  ctx.sfx('step');
  await ctx.playerSay(t('Knock, knock! Dad!', 'Klopf, klopf! Papa!'));
  await talkToDad2(ctx);
}

/** The first chapter-2 entry (`once:c2Kitchen`): Dad from the pipe, Wanda. */
async function c2Arrival(ctx: ScriptContext, byFrontDoor: boolean): Promise<void> {
  void houseShakes(ctx, 4, true);
  await ctx.say('dadvoice', t("La la la… Kit? Is that you? Why aren't you at school?", 'La la la … Kit? Bist du das? Warum bist du nicht in der Schule?'));
  await ctx.playerSay(t('Elephant problem, Dad!', 'Elefantenproblem, Papa!'));
  await ctx.say('dadvoice', t('An elephant? Ha ha! Very funny, Kit!', 'Ein Elefant? Ha ha! Sehr lustig, Kit!'));
  await wandaSettled();
  const toWanda = ctx.actor('wanda').x < ctx.player.x;
  ctx.face('player', toWanda ? 'left' : 'right');
  ctx.face('wanda', toWanda ? 'right' : 'left');
  await ctx.say('wanda', t('Your dad sings in the shower?', 'Dein Papa singt unter der Dusche?'));
  await ctx.playerSay(t('Every day. For hours.', 'Jeden Tag. Stundenlang.'));
  if (!byFrontDoor) return;
  await ctx.say('wanda', t('Your room? Up the stairs?', 'Dein Zimmer? Die Treppe hoch?'));
  await ctx.playerSay(t('Yes. Up the stairs.', 'Ja. Die Treppe hoch.'));
}

// ---- chapter 3: Saturday breakfast (chapter3-spec.md §2.5, §6.6a–§6.10) -----------------------
// 8:00 on a Saturday. Dad sings in the shower with the plant (its tendril
// sings at the back window), Mum wants to sleep, Grandma skates her loop
// again. The arrival (Grandma's watering can), Wanda at the door, the boiler
// (AAAAH! COLD!), the gold trousers (RRRIP), Grandma's knitting race, THE
// VIKING, and the flask at the front door. Every change is gated by
// `c3Started`, so chapters 1 and 2 play as before.

const inC3 = () => !!engine.state && c3(engine.state);
const on3 = (s: GameState, k: string) => !!s.getFlag(k);
/** Dad's puppet is in the kitchen (out of the shower, before the knitting race sends him up). */
const dadIn = (s: GameState) => c3(s) && on3(s, 'c3DadOut') && !on3(s, 'c3TrousersWoolly');

/** Dad (his puppet) by the goldfish bowl, facing right (spec §2.5). */
const DAD_SPOT = P(520, 424);
/** Where Kit stands to talk to Dad: on his right, a step away (from the
 *  left she would stand in his way down the stairs, and in his frame). */
const DADP_SPOT = P(604, 428);
/** The top of the stairs: Mum's voice, and Dad's once he is upstairs. */
const UPSTAIRS = P(90, 210);
/** The plant's voice: its lines pop up over the window, where the flower looks in. */
const SPROUT_SPOT = P(790, 250);
/** Dad's voice in the pipe (chapter 1's spot). */
const PIPE_VOICE = P(KI.pipe.x, 150);
/** Kit at the little door under the stairs, and at the boiler. */
const BOILER_SPOT = P(110, 352);
/** Wanda at the stairs end of the kitchen (the scenes there), and by the front door. */
const WANDA_LEFT = P(300, 414);
const WANDA_DOOR = P(1036, 410);
/** Grandma by her chair at the start of the arrival, and where she offers to water the plant. */
const GRANDMA_CHAIR = P(880, 420);
const GRANDMA_OFFER = P(700, 420);
/** Grandma with the flask: where she calls Kit, and beside her at the door. */
const GRANDMA_FLASK = P(900, 420);
const GRANDMA_DOOR = P(1100, 420);
/** Kit steps back from the opening front door. */
const DOOR_BACK = P(1112, 432);
/** Where Kit comes over to when Wanda rings (from the left part). */
const KIT_HALL = P(900, 430);
/** Grandma out of the line between Kit and Wanda at the door: on Kit's left. */
const GRANDMA_ASIDE = P(780, 436);
/** The woolly beard's size when Grandma tries it on (her chin is smaller than Dad's). */
const BEARD_ON_GRANDMA = 0.65;
/** THE VIKING's stage: in front of the stairs. */
const VIKING_SPOT = P(196, 404);
/** Kit's place for THE VIKING when she is off the picture's left part or too near the stairs. */
const VIKING_KIT = P(460, 432);
/** The front of Grandma's loop while Dad stands by the bowl (she skates round him, not through him). */
const LOOP_DAD = P(664, 442);

const DOOR_TURN = 'c3KitchenDoor';
const VIKING_TURN = 'c3Viking';

const PLANT_FIRST = t('Not now. The plant first!', 'Nicht jetzt. Zuerst die Pflanze!');
const NO_MORE_WATER = t('NO! No MORE water!', 'NEIN! Kein Wasser MEHR!');
const PLANT_AT_WINDOW = t("The plant is at our window. It's singing to the garden.", 'Die Pflanze ist an unserem Fenster. Sie singt für den Garten.');
const SPROUT_LAAA = t('La la LAAA!', 'La la LAAA!');
const SPROUT_LAAAA = t('La la LAAAA!', 'La la LAAAA!');
const DAD_LALALA = t('La la la… la la la!', 'La la la … la la la!');
const DAD_LA_LA_LAAA = t('LA LA LAAA!', 'LA LA LAAA!');
const WHEEE = t('Wheee!', 'Juhuuu!');
const KNOCK = t('Knock, knock! Dad!', 'Klopf, klopf! Papa!');
const NO_TEA = t("No, thank you. I don't like tea.", 'Nein, danke. Ich mag keinen Tee.');
const HOLE_GRANDMA = t('No. A hole needs a grandma.', 'Nein. Ein Loch braucht eine Oma.');
const SING_WITH_US = t('Sing with us, Dad! On the roof!', 'Sing mit uns, Papa! Auf dem Dach!');

/** Until `pred()` holds, checked every 100 ms of game time, at most `ms`
 *  (at once while Esc fast-forwards). */
async function until(ctx: ScriptContext, pred: () => boolean, ms = 6000): Promise<void> {
  for (let left = ms; left > 0 && !pred() && !ctx.skipping; left -= 100) await ctx.wait(100);
}

/** How far the point `p` is from the segment from `a` to `b` (room px). */
function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const k = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + k * dx), p.y - (a.y + k * dy));
}

/** The camera's view holds `x` (room px), at least `edge` inside. */
function inView(ctx: ScriptContext, x: number, edge = 40): boolean {
  const v = ctx.scene.cameras.main.worldView;
  return x >= v.x + edge && x <= v.right - edge;
}

/** Hold the camera still on the kitchen's left part (scrollX 0: the stairs,
 *  the pipe, the window and Dad's spot), so walking actors don't pull it
 *  away; the scene's end hands it back to Kit. */
const cameraLeft = (ctx: ScriptContext, ms = 500) => ctx.panCamera(480, undefined, ms);
/** The arrival's picture (scrollX 40): the stairs (Mum's voice), the pipe,
 *  the window and all of Grandma's chair with the can on it. */
const ARRIVAL_CAMERA_X = 520;

/** A wrong try (spec §4.2): its line, then Kit's easy hint for the kitchen. */
async function wrongTry(ctx: ScriptContext, line: string, who = 'player'): Promise<void> {
  await ctx.say(who, line);
  const k = goalLines(ctx.state, 'kitchen').kit;
  if (k) await easy(ctx, k);
}

/** Run to (x, y): a walk at full speed. */
async function dash(ctx: ScriptContext, id: string, x: number, y: number): Promise<void> {
  const walk = ctx.walkTo(id, x, y);
  ctx.actor(id).sprint = true;
  await walk;
}

/** Grandma to `to`: skating if she is in the picture, else she is just there. */
async function grandmaTo(ctx: ScriptContext, to: Vec2): Promise<void> {
  const g = ctx.actor('grandma');
  g.stop();
  if (inView(ctx, g.x, 0) || inView(ctx, to.x, 0)) await grandmaDash(ctx, to.x, to.y);
  else ctx.place('grandma', to.x, to.y);
}

/**
 * Keep the staging layer `id` at actor `who`'s hand: `dx`, `dy` in the
 * actor's own frame px from its feet, for facing right (mirrored facing
 * left), just in front of the actor (behind it seen from the back). Until
 * the returned function is called. (`holdAt`: the hand at `at`, read on
 * every frame, so a tween of it moves the hand.)
 */
function hold(ctx: ScriptContext, id: string, who: string, dx: number, dy: number, artFacesLeft = false): () => void {
  return holdAt(ctx, id, who, { dx, dy }, artFacesLeft);
}

function holdAt(ctx: ScriptContext, id: string, who: string, at: { dx: number; dy: number }, artFacesLeft = false): () => void {
  const o = ctx.layerObj(id);
  const a = ctx.actor(who);
  const scene = ctx.scene;
  const ox = o.originX;
  const update = () => {
    if (!o.active || !a.sprite.active) {
      scene.events.off('postupdate', update);
      return;
    }
    const k = a.sprite.scaleY;
    const dir = a.facing === 'left' ? -1 : 1;
    o.setPosition(a.x + dir * at.dx * k, a.y + at.dy * k).setDepth(a.y + (a.facing === 'up' ? -1 : 1));
    // A thing with a front (the can's spout) points the way its holder faces.
    if (artFacesLeft) {
      const flip = dir > 0;
      if (o.flipX !== flip) o.setFlipX(flip).setOrigin(flip ? 1 - ox : ox, o.originY);
    }
  };
  update();
  scene.events.on('postupdate', update);
  return () => scene.events.off('postupdate', update);
}

/** Show a staging layer (alpha 1, upright, its own size). */
function show(ctx: ScriptContext, id: string) {
  return ctx.layerObj(id).setAlpha(1).setAngle(0).setScale(1);
}

/** Hide a staging layer again. */
const hide = (ctx: ScriptContext, id: string) => ctx.layerObj(id).setAlpha(0);

/** Kit reaches out (to take something, to press something). */
const reach = (ctx: ScriptContext, ms = 400) => ctx.animate('player', 'reach', ms);

/** Kit takes an item she was given at the scene's start (silently, for
 *  Esc): now it shows, with the pickup toast. */
function takeNow(ctx: ScriptContext, id: string): void {
  ctx.removeItem(id);
  ctx.addItem(id);
}

/** The plant sings (its voice over the window). */
const sprout = (ctx: ScriptContext, line: string) => ctx.say('sprout', line);

/** Dad walks off up the stairs (from wherever he is) and is gone. */
async function dadUpstairs(ctx: ScriptContext, run = true): Promise<void> {
  const d = ctx.actor('dad');
  if (run) await dash(ctx, 'dad', STAIRS_SPOT.x, STAIRS_SPOT.y);
  else await ctx.walkTo('dad', STAIRS_SPOT.x, STAIRS_SPOT.y);
  ctx.face('dad', 'left');
  void ctx.animate('dad', 'walk');
  ctx.sfx('step');
  await ctx.tween(d.sprite, { x: STAIRS_TOP.x, y: STAIRS_TOP.y }, run ? 700 : 1100);
  ctx.animate('dad', null);
  ctx.place('dad', AWAY.x, AWAY.y);
}

/** Dad on his way up the stairs while the player has control again (the
 *  end of the knitting scene); a scene that brings him down waits for it. */
let dadGoing: Promise<void> | null = null;

/** Dad runs off up the stairs without holding the player up; `then` runs
 *  once he is upstairs (or the room has gone). */
function dadOffUpstairs(ctx: ScriptContext, then: () => void): void {
  const d = ctx.actor('dad');
  const going = (async () => {
    await dash(ctx, 'dad', STAIRS_SPOT.x, STAIRS_SPOT.y);
    if (!d.sprite.active) return;
    ctx.face('dad', 'left');
    void ctx.animate('dad', 'walk');
    ctx.sfx('step');
    await ctx.tween(d.sprite, { x: STAIRS_TOP.x, y: STAIRS_TOP.y }, 700, { skippable: false });
    if (!d.sprite.active) return;
    ctx.animate('dad', null);
    ctx.place('dad', AWAY.x, AWAY.y);
  })().finally(() => {
    if (d.sprite.active) then();
    if (dadGoing === going) dadGoing = null;
  });
  dadGoing = going;
}

/** Dad comes down the stairs to the bottom step (the chapter-1 stairs tween). */
async function dadDownstairs(ctx: ScriptContext, ms: number, pose = 'walk'): Promise<void> {
  if (dadGoing) await dadGoing;
  const d = ctx.actor('dad');
  ctx.place('dad', STAIRS_TOP.x, STAIRS_TOP.y, 'right');
  void ctx.animate('dad', pose);
  await ctx.tween(d.sprite, { x: STAIRS_SPOT.x, y: STAIRS_SPOT.y }, ms);
}

/** Dad shivers while he says `line`: his puppet shakes left and right
 *  (once `there`, his run over, has resolved; the line starts at once). */
async function shiver(ctx: ScriptContext, line: string, there: Promise<unknown> = Promise.resolve()): Promise<void> {
  const sp = ctx.actor('dad').sprite;
  let said = false;
  const say = ctx.say('dad', line).then(() => (said = true));
  await there;
  const x0 = sp.x;
  while (!said && sp.active && !ctx.skipping) await ctx.tween(sp, { x: x0 + 3, yoyo: true }, 60, { skippable: false });
  await say;
  if (sp.active) sp.x = x0;
}

// ---- 6.6a the arrival, part 1 ------------------------------------------------------------------

async function arrival(ctx: ScriptContext, down: Promise<void>): Promise<void> {
  const p = ctx.player;
  // (A developer jump by the front door: Kit comes into the left part first.)
  if (p.x > 700) await ctx.walkTo('player', 400, 420);
  void ctx.panCamera(ARRIVAL_CAMERA_X, undefined, 300);
  ctx.face('grandma', 'left');
  await grandma(ctx, t('Good morning, Kit!', 'Guten Morgen, Kit!'));
  // (Her next line while Kit is still on the stairs: the click on the
  // bedroom door starts this stretch, spec §6.27 wants it under 45 s.)
  const since = grandma(ctx, t('Your dad and the plant… since SIX!', 'Dein Papa und die Pflanze … seit SECHS!'));
  await down;
  ctx.face('player', 'right');
  await since;
  void houseShakes(ctx, 8, true);
  ctx.shake(400, 0.004);
  // A duet: the plant answers while Dad's line is still up.
  const dadSings = ctx.say('dadvoice', DAD_LA_LA_LAAA);
  await ctx.wait(700);
  await sprout(ctx, SPROUT_LAAAA);
  await dadSings;
  // She lifts her watering can off her chair and skates over to the window,
  // pointing it out on the way.
  ctx.face('grandma', 'right');
  await ctx.wait(150);
  ctx.layerObj('canchair').setAlpha(0);
  show(ctx, 'canhand');
  const letGo = hold(ctx, 'canhand', 'grandma', 30, -52, true);
  ctx.sfx('pickup');
  await ctx.wait(150);
  const skate = grandmaDash(ctx, GRANDMA_OFFER.x, GRANDMA_OFFER.y);
  await grandma(ctx, t('Look! Your plant is at our window!', 'Schau! Deine Pflanze ist an unserem Fenster!'));
  await skate;
  ctx.face('grandma', 'right');
  void ctx.tween(ctx.layerObj('canhand'), { angle: -28, ease: 'Sine.easeOut' }, 400);
  const asks = grandma(ctx, t('Can I water it, dear?', 'Darf ich sie gießen, Schätzchen?'));
  // Kit shouts before she has quite finished, and hurries over to take the can.
  await ctx.wait(2600);
  const run = dash(ctx, 'player', GRANDMA_OFFER.x - 74, GRANDMA_OFFER.y + 4);
  await ctx.playerSay(t("NO, Grandma! DON'T add MORE water!", 'NEIN, Oma! Gib NICHT MEHR Wasser dazu!'));
  await asks;
  await run;
  ctx.face('player', 'right');
  ctx.face('grandma', 'left');
  ctx.layerObj('canhand').setAngle(0);
  // Mum, from the top of the stairs, while Kit takes the can; Kit answers
  // before her line has gone.
  ctx.shake(300, 0.005);
  const mum = ctx.say('mumvoice', t("KIIIT! I'm SO tired! I want to SLEEP!", 'KIIIT! Ich bin SO müde! Ich will SCHLAFEN!'));
  await reach(ctx, 300);
  letGo();
  hide(ctx, 'canhand');
  ctx.setFlag('c3CanTaken');
  ctx.addItem('wateringcan');
  await ctx.repaint();
  await ctx.wait(3600);
  ctx.face('player', 'left');
  await Promise.all([mum, ctx.playerSay(t('Sorry, Mum!', 'Entschuldigung, Mama!'))]);
  leg = 3;
  giveTurn(ctx, DOOR_TURN);
}

// ---- 6.6b the arrival, part 2: Wanda -----------------------------------------------------------

async function wandaArrives(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3WandaHere');
  const p = ctx.player;
  const atDoor = p.x > 1100;
  // Ding-dong! The camera goes over to the front door.
  ctx.sfx('zap');
  let kitIn: Promise<void> = Promise.resolve();
  // (Kit comes over to the door side while Wanda comes in.)
  const kitTo = atDoor ? DOOR_BACK : p.x < 820 ? KIT_HALL : P(p.x, p.y);
  if (!atDoor && p.x < 820) kitIn = ctx.walkTo('player', KIT_HALL.x, KIT_HALL.y);
  // Grandma out of the way if she stands between Kit and Wanda (her loop
  // stops wherever she is): over to Kit's left, so the three stand in a row.
  const g = ctx.actor('grandma');
  let grandmaIn: Promise<void> | null = null;
  if (distToSegment(P(g.x, g.y), kitTo, WANDA_DOOR) <= 40) grandmaIn = grandmaTo(ctx, GRANDMA_ASIDE);
  await ctx.panCamera(800, undefined, 600);
  ctx.face('player', 'right');
  if (atDoor) await reach(ctx, 350);
  ctx.sfx('open');
  ctx.layerObj('dooropen').setAlpha(1);
  ctx.place('wanda', DOORSTEP.x, DOORSTEP.y, 'left');
  if (atDoor) kitIn = ctx.walkTo('player', DOOR_BACK.x, DOOR_BACK.y);
  await ctx.walkTo('wanda', WANDA_DOOR.x, WANDA_DOOR.y);
  ctx.sfx('step');
  hide(ctx, 'dooropen');
  const faceKit = () => {
    const left = ctx.player.x < WANDA_DOOR.x;
    ctx.face('player', left ? 'right' : 'left');
    ctx.face('wanda', left ? 'left' : 'right');
  };
  faceKit();
  await ctx.say('wanda', t('Hello, Kit! Your house is SINGING!', 'Hallo, Kit! Euer Haus SINGT!'));
  await kitIn;
  if (grandmaIn) {
    await grandmaIn;
    ctx.face('grandma', 'right');
  }
  faceKit();
  await ctx.playerSay(t("It's our plant. It grows through our roof!", 'Das ist unsere Pflanze. Sie wächst durch unser Dach!'));
  await ctx.say('wanda', t('I can hear it in MY house!', 'Ich kann sie in MEINEM Haus hören!'));
  await sevenSay(ctx, t('Squeak, squeak, SQUEAAAK!', 'Piep, piep, PIEEEP!'));
  await ctx.say('wanda', t('He sings the song ALL night! … Can we help?', 'Er singt das Lied die GANZE Nacht! … Können wir helfen?'));
  await ctx.playerSay(t("Yes! We need Dad's old band!", 'Ja! Wir brauchen Papas alte Band!'));
}

/** The little door under the stairs: the boiler. */
async function openBoiler(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3BoilerSeen');
  ctx.sfx('open');
  await ctx.repaint();
  await ctx.playerSay(t('A mop, an old ball… and the boiler! At the back.', 'Ein Wischmopp, ein alter Ball … und der Boiler! Ganz hinten.'));
  await ctx.playerSay(t('"HOT WATER: ON." Hmm…', '„HEISSES WASSER: AN.“ Hm …'));
}

// ---- 6.7 AAAAH! COLD! ----------------------------------------------------------------------------

async function hotSwitch(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('c3DadOut')) return ctx.playerSay(t('No. It stays OFF. For the plant.', 'Nein. Das bleibt AUS. Für die Pflanze.'));
  if (!ctx.flag('c3WandaHere')) {
    // Her hand on the switch — ding-dong! Wanda first (the turn's rest).
    await reach(ctx, 300);
    closeTurn(ctx, DOOR_TURN);
    return wandaArrives(ctx);
  }
  return cold(ctx);
}

async function cold(ctx: ScriptContext): Promise<void> {
  // (The soap comes into the inventory where Kit catches it, below.)
  ctx.setFlag('c3DadOut');
  void ctx.walkTo('wanda', WANDA_LEFT.x, WANDA_LEFT.y);
  // (Kit is at the boiler: the camera is there already, or nearly.)
  void cameraLeft(ctx, 400);
  const grandmaIn = grandmaTo(ctx, LOOP[0]).then(() => ctx.face('grandma', 'left'));
  ctx.face('player', 'left');
  await ctx.playerSay(t('Sorry, Dad.', 'Tut mir leid, Papa.'));
  await reach(ctx, 400);
  ctx.sfx('step');
  await ctx.repaint();
  void houseShakes(ctx, 10, true);
  ctx.shake(700, 0.012);
  ctx.sfx('deny');
  await ctx.say('dadvoice', t('AAAAH! COLD! COLD! COLD!', 'AAAAH! KALT! KALT! KALT!'));
  ctx.place('dadvoice', UPSTAIRS.x, UPSTAIRS.y);
  // Thumps on the stairs, and down he comes.
  ctx.face('player', 'right');
  const down = dadDownstairs(ctx, 900);
  for (let i = 0; i < 3; i++) {
    ctx.sfx('step');
    ctx.shake(120, 0.004);
    await ctx.wait(220);
  }
  await down;
  ctx.animate('dad', null);
  // He shivers it out while he runs to the bowl, and on the spot.
  const there = Promise.all([dash(ctx, 'dad', DAD_SPOT.x, DAD_SPOT.y), grandmaIn]).then(() => ctx.face('dad', 'left'));
  await shiver(ctx, t('B-b-b-brrr! M-m-morning, Kit!', 'B-b-b-brrr! M-m-morgen, Kit!'), there);
  await there;
  ctx.face('wanda', 'right');
  await ctx.walkTo('wanda', WANDA_LEFT.x, WANDA_LEFT.y);
  ctx.face('wanda', 'right');
  await ctx.say('wanda', t('Hello, Mr Plum! Your fingers look like raisins!', 'Hallo, Herr Plum! Ihre Finger sehen aus wie Rosinen!'));
  await ctx.say('dad', t('Raisins? … Ha! Two hours in the shower!', 'Rosinen? … Ha! Zwei Stunden unter der Dusche!'));
  await soapSlide(ctx, ctx.say('dad', t('Oops! My soap!', 'Ups! Meine Seife!')));
  // Kit picks it up as she says it.
  ctx.face('player', 'right');
  const got = ctx.playerSay(t("Dad's soap! Got it!", 'Papas Seife! Hab sie!'));
  await reach(ctx, 400);
  hide(ctx, 'soap');
  takeNow(ctx, 'soap');
  await got;
}

/** The soap shoots out of Dad's pocket and slides off to the right; Grandma
 *  skates over it, spins (Wheee!) and shoots it back across the floor to Kit. */
async function soapSlide(ctx: ScriptContext, oops: Promise<void>): Promise<void> {
  const d = ctx.actor('dad');
  const soap = show(ctx, 'soap').setDepth(KI.h);
  const k = d.sprite.scaleY;
  soap.setPosition(d.x - 14 * k, d.y - 62 * k);
  ctx.sfx('toot');
  await ctx.tween(soap, { y: d.y - 104 * k, angle: 200, ease: 'Quad.easeOut' }, 260);
  await ctx.tween(soap, { x: d.x + 30, y: d.y + 10, angle: 360, ease: 'Quad.easeIn' }, 260);
  soap.setAngle(0);
  const under = P(LOOP_DAD.x + 20, 436);
  const slide = ctx.tween(soap, { x: under.x, y: under.y + 8, ease: 'Quad.easeOut' }, 520);
  // Grandma skates down onto it.
  const g = ctx.actor('grandma');
  const skate = grandmaDash(ctx, under.x + 6, under.y);
  await slide;
  await skate;
  await oops;
  // … and spins.
  const spin = ctx.say('grandma', WHEEE);
  for (const f of ['down', 'left', 'up', 'right', 'down', 'left', 'up', 'right', 'down'] as const) {
    ctx.face('grandma', f);
    await ctx.wait(70);
  }
  // The soap shoots out from under her skate, back across the kitchen to Kit.
  const to = P(ctx.player.x + 34, ctx.player.y + 14);
  ctx.sfx('zap');
  await ctx.tween(soap, { x: to.x, y: to.y, angle: -720, ease: 'Quad.easeOut' }, 900);
  ctx.face('grandma', g.x < ctx.player.x ? 'right' : 'left');
  await spin;
}

// ---- 6.8 RRRIP --------------------------------------------------------------------------------

async function rrrip(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3TrousersRipped');
  // Kit gives the trousers away; the ripped ones come back to her at
  // "Here. They're no good now." (takeNow), not before the RRRIP.
  ctx.removeItem('goldtrousers');
  void cameraLeft(ctx, 400);
  let wandaIn: Promise<void> = Promise.resolve();
  if (!wandaInView(ctx)) wandaIn = ctx.walkTo('wanda', WANDA_LEFT.x, WANDA_LEFT.y);
  ctx.face('dad', ctx.player.x > DAD_SPOT.x ? 'right' : 'left');
  await ctx.playerSay(t('Dad! Your gold trousers!', 'Papa! Deine goldene Hose!'));
  void ctx.animate('dad', 'sing', { talk: 'sing' });
  await ctx.say('dad', t('MY GOLD TROUSERS! … Wait here!', 'MEINE GOLDENE HOSE! … Wartet hier!'));
  ctx.animate('dad', null);
  await dadUpstairs(ctx);
  ctx.place('dadvoice', UPSTAIRS.x, UPSTAIRS.y);
  ctx.face('player', 'left');
  // The lamp swings while he gets changed up there.
  void houseShakes(ctx, 3, true);
  await ctx.wait(500);
  await ctx.say('dadvoice', t("They're on! … And now: the Viking JUMP!", 'Ich hab sie an! … Und jetzt: der Wikinger-SPRUNG!'));
  // THUMP.
  await ctx.wait(200);
  ctx.sfx('deny');
  ctx.shake(300, 0.016);
  void houseShakes(ctx, 14, true);
  await ctx.wait(400);
  await ctx.say('dadvoice', t('… RRRRIIIP!', '… RAAATSCH!'));
  await wandaIn;
  ctx.face('wanda', 'left');
  // Down he comes, holding the trousers in front of him, while Wanda says it.
  const ohNo = ctx.say('wanda', t('Oh no.', 'Oh nein.'));
  await ctx.wait(300);
  await dadDownstairs(ctx, 1000, 'trouserswalk');
  await ctx.walkTo('dad', DAD_SPOT.x, DAD_SPOT.y);
  await ohNo;
  ctx.face('dad', ctx.player.x > DAD_SPOT.x ? 'right' : 'left');
  ctx.face('player', ctx.player.x > DAD_SPOT.x ? 'left' : 'right');
  ctx.face('wanda', 'right');
  void ctx.animate('dad', 'trousers', { talk: 'trouserstalk' });
  await ctx.say('dad', t("It's… VIKING style?", 'Das ist … WIKINGER-Stil?'));
  await ctx.playerSay(t("Dad. It's a HOLE.", 'Papa. Das ist ein LOCH.'));
  await ctx.say('dad', t("Here. They're no good now.", 'Hier. Die taugt jetzt nichts mehr.'));
  await reach(ctx);
  ctx.animate('dad', null);
  takeNow(ctx, 'rippedtrousers');
}

// ---- 6.9a Grandma knits ------------------------------------------------------------------------

async function knit(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3TrousersWoolly');
  ctx.removeItem('rippedtrousers');
  await grandmaJoin(ctx);
  const g = ctx.actor('grandma');
  const home = P(g.x, g.y);
  await ctx.playerSay(t('Grandma, can you help?', 'Oma, kannst du helfen?'));
  await grandma(ctx, t('Gold trousers? With a hole? Easy!', 'Eine goldene Hose? Mit einem Loch? Kinderleicht!'));
  // A lap round the table at triple speed, gold wool flying, and a circle round Dad.
  const fly = show(ctx, 'knitfly');
  const letGo = hold(ctx, 'knitfly', 'grandma', 0, -62);
  let racing = true;
  void ctx.tween(fly, { angle: 1800 }, 4400);
  void (async () => {
    while (racing && fly.active && !ctx.skipping) {
      ctx.sfx('step');
      await ctx.wait(140);
    }
  })();
  const d = DAD_SPOT;
  await skate(ctx, [LOOP[0], LOOP[1], LOOP[2], LOOP_DAD, P(d.x + 70, 446), P(d.x, 450), P(d.x - 74, 436), P(d.x - 70, 390), P(d.x, 378), P(d.x + 72, 392), home], true);
  racing = false;
  letGo();
  hide(ctx, 'knitfly');
  ctx.face('grandma', g.x < ctx.player.x ? 'right' : 'left');
  ctx.face('player', g.x < ctx.player.x ? 'left' : 'right');
  // There they are: woolly gold trousers, and a beard.
  show(ctx, 'woolly');
  const letGoTrousers = hold(ctx, 'woolly', 'grandma', 32, -46);
  await grandma(ctx, t('Knit, knit, knit… DONE!', 'Strick, strick, strick … FERTIG!'));
  await ctx.playerSay(t('Gold… and WOOLLY!', 'Golden … und aus WOLLE!'));
  // She tries the beard on herself first: smaller, hanging from her chin.
  show(ctx, 'beard').setScale(BEARD_ON_GRANDMA);
  const letGoBeard = hold(ctx, 'beard', 'grandma', 9, -59);
  await grandma(ctx, t('And a beard! Vikings have got beards.', 'Und ein Bart! Wikinger haben Bärte.'));
  ctx.face('grandma', g.x < DAD_SPOT.x ? 'right' : 'left');
  ctx.face('dad', g.x < DAD_SPOT.x ? 'left' : 'right');
  // They fly over to Dad while she says it.
  const catchIt = grandma(ctx, t('Catch, dear!', 'Fang, Schätzchen!'));
  await ctx.wait(900);
  letGoTrousers();
  letGoBeard();
  const dad = ctx.actor('dad');
  const k = dad.sprite.scaleY;
  const throwTo = async (id: string, dy: number) => {
    const o = ctx.layerObj(id).setDepth(KI.h);
    const ty = dad.y + dy * k;
    await Promise.all([
      // (The beard grows back to its own size on the way: Dad's chin.)
      ctx.tween(o, { x: dad.x, angle: 360, scale: 1 }, 600),
      ctx.tween(o, { y: Math.min(o.y, ty) - 70, ease: 'Quad.easeOut' }, 300).then(() => ctx.tween(o, { y: ty, ease: 'Quad.easeIn' }, 300)),
    ]);
  };
  ctx.sfx('zap');
  await Promise.all([throwTo('woolly', -52), throwTo('beard', -96)]);
  ctx.sfx('pickup');
  const onDad = [hold(ctx, 'woolly', 'dad', 4, -52), hold(ctx, 'beard', 'dad', 4, -96)];
  void ctx.animate('dad', 'sing', { talk: 'sing' });
  await ctx.say('dad', t('Woolly gold trousers! … FANTASTIC!', 'Eine goldene Wollhose! … FANTASTISCH!'));
  await catchIt;
  ctx.animate('dad', null);
  // Up he goes, and the player has control again meanwhile (spec §6.27:
  // the stretch from the give click stays under 45 s).
  dadOffUpstairs(ctx, () => {
    for (const off of onDad) off();
    hide(ctx, 'woolly');
    hide(ctx, 'beard');
  });
  giveTurn(ctx, VIKING_TURN);
}

// ---- 6.9b THE VIKING, with the "Hose" gag --------------------------------------------------------

async function viking(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3DadReady');
  await ctx.repaint();
  const p = ctx.player;
  void ctx.walkTo('wanda', WANDA_LEFT.x, WANDA_LEFT.y);
  let kitIn: Promise<void> = Promise.resolve();
  if (p.x < 260 || p.x > 900) kitIn = ctx.walkTo('player', VIKING_KIT.x, VIKING_KIT.y);
  const cam = cameraLeft(ctx, 600);
  // Grandma comes over too (not into Kit).
  const kx = p.x < 260 || p.x > 900 ? VIKING_KIT.x : p.x;
  const spots = [P(640, 420), P(780, 432), P(560, 438)];
  const gs = spots.find((s) => Math.abs(s.x - kx) >= 90) ?? spots[0];
  const grandmaIn = grandmaTo(ctx, gs);
  // Rumbling upstairs.
  ctx.sfx('thunder');
  ctx.shake(1300, 0.004);
  void houseShakes(ctx, 9, true);
  await cam;
  await ctx.wait(300);
  // Down he comes, while the lamp still swings: THE VIKING.
  await dadDownstairs(ctx, 1100);
  await ctx.walkTo('dad', VIKING_SPOT.x, VIKING_SPOT.y);
  // Kit may still be walking in from the far right: Dad starts once she is
  // in the picture (her own first line waits for her walk).
  await Promise.all([until(ctx, () => inView(ctx, p.x, 60)), grandmaIn]);
  void kitIn.then(() => ctx.face('player', 'left'));
  ctx.face('grandma', 'left');
  ctx.face('player', 'left');
  ctx.face('dad', 'down');
  ctx.face('wanda', 'left');
  ctx.sfx('win');
  void ctx.animate('dad', 'sing', { talk: 'sing' });
  await ctx.wait(250);
  await ctx.say('dad', t('THE SINGING VIKINGS ARE BACK!', 'DIE SINGENDEN WIKINGER SIND ZURÜCK!'));
  ctx.animate('dad', 'idle', { talk: 'talk' });
  await kitIn;
  const hose = wandaInView(ctx) && (await ctx.once('wordHose', hoseGag));
  // The shower cap (VIKING style) only without the Hose gag: both together
  // keep the player watching for over 50 s at the default text speed (the
  // target is 45 s). The pink cap still shows under his helmet.
  if (!hose) {
    ctx.face('player', 'left');
    await ctx.playerSay(t('Dad… your shower cap!', 'Papa … deine Duschhaube!'));
    ctx.animate('dad', 'shy', { talk: 'shytalk' });
    await ctx.say('dad', t("Er… it's VIKING style!", 'Äh … das ist WIKINGER-Stil!'));
    ctx.animate('dad', 'idle', { talk: 'talk' });
  }
  ctx.face('player', 'left');
  await ctx.say('dad', t("Twelve o'clock! On the roof!", 'Zwölf Uhr! Auf dem Dach!'));
  ctx.animate('dad', null);
  // Up he goes (not awaited: the player may click on).
  void (async () => {
    const d = ctx.actor('dad');
    await ctx.walkTo('dad', STAIRS_SPOT.x, STAIRS_SPOT.y);
    if (!d.sprite.active) return;
    ctx.face('dad', 'left');
    void ctx.animate('dad', 'walk');
    await ctx.tween(d.sprite, { x: STAIRS_TOP.x, y: STAIRS_TOP.y }, 1100, { skippable: false });
    if (!d.sprite.active) return;
    ctx.animate('dad', null);
    ctx.place('dad', AWAY.x, AWAY.y);
  })();
  giveRoofTurn(ctx);
}

/** Wanda's "Hose" (spec §6.9b rows 3–7): Grandma hears a garden hose. */
async function hoseGag(ctx: ScriptContext): Promise<void> {
  ctx.face('wanda', 'left');
  await ctx.say('wanda', t('I like your gold "Hose", Mr Plum!', 'Ich mag Ihre goldene „Hose“, Herr Plum!'));
  // A hose? She spins round, looking for it — there is one, on the lawn behind her.
  const looking = grandma(ctx, t('A HOSE? Where? I can water EVERYTHING!', 'Ein SCHLAUCH? Wo? Dann kann ich ALLES gießen!'));
  for (const f of ['down', 'right', 'up', 'left', 'down', 'right', 'up'] as const) {
    ctx.face('grandma', f);
    await ctx.wait(110);
  }
  await looking;
  // Kit turns to Wanda, whichever side she stands on.
  ctx.face('player', ctx.actor('wanda').x < ctx.player.x ? 'left' : 'right');
  await ctx.playerSay(t('Trousers, Wanda. TROUSERS!', '„Trousers“, Wanda. Hose heißt TROUSERS!'));
  ctx.face('wanda', 'right');
  await ctx.say('wanda', t('In English, a hose is for WATER!', 'Auf Englisch ist „hose“ ein Schlauch für WASSER!'));
  ctx.face('grandma', 'down');
  await ctx.wait(200);
  await grandma(ctx, t('… Oh.', '… Ach so.'));
  ctx.face('grandma', 'left');
  ctx.face('wanda', 'left');
}

// ---- 6.10 the flask, with the "become" gag ---------------------------------------------------------

async function frontDoor3(ctx: ScriptContext): Promise<void> {
  // Between the arrival's two parts any click is the turn's: Wanda rings.
  if (!ctx.flag('c3WandaHere')) {
    closeTurn(ctx, DOOR_TURN);
    return wandaArrives(ctx);
  }
  if (!ctx.flag('c3FlaskTaken')) return flask(ctx);
  return goOut(ctx);
}

async function flask(ctx: ScriptContext): Promise<void> {
  // (The flask comes into the inventory where Grandma hands it over: take().)
  ctx.setFlag('c3FlaskTaken');
  const w = ctx.actor('wanda');
  let wandaIn: Promise<void> = Promise.resolve();
  if (Math.hypot(w.x - WANDA_DOOR.x, w.y - WANDA_DOOR.y) > 6) wandaIn = ctx.walkTo('wanda', WANDA_DOOR.x, WANDA_DOOR.y);
  // Grandma comes skating to the door, calling as she comes (from the left
  // edge of the picture if she is out of it).
  const g = ctx.actor('grandma');
  g.stop();
  if (!inView(ctx, g.x, 0)) {
    const v = ctx.scene.cameras.main.worldView;
    ctx.place('grandma', Math.min(GRANDMA_FLASK.x, v.x - 30), GRANDMA_FLASK.y, 'right');
  }
  const skate = grandmaDash(ctx, GRANDMA_DOOR.x, GRANDMA_DOOR.y);
  if (!inView(ctx, g.x, 30)) await ctx.wait(250);
  await grandma(ctx, t('Kit! Wait!', 'Kit! Warte!'));
  ctx.face('player', 'left');
  await skate;
  ctx.face('grandma', 'right');
  show(ctx, 'flask');
  let letGo = hold(ctx, 'flask', 'grandma', 26, -58);
  await grandma(ctx, t('Tea with honey. Hot!', 'Tee mit Honig. Heiß!'));
  await ctx.playerSay(NO_TEA);
  const take = async () => {
    ctx.face('grandma', 'right');
    ctx.face('player', 'left');
    await reach(ctx);
    letGo();
    hide(ctx, 'flask');
    takeNow(ctx, 'flask');
  };
  const band = grandma(ctx, t('For your band, dear. Singers LOVE honey!', 'Für eure Band, Schätzchen. Sänger LIEBEN Honig!'));
  // Without Wanda's "become" (seen already) Kit takes it while Grandma says it.
  let taken = false;
  if (ctx.flag('once:wordBecome')) {
    await ctx.wait(1400);
    await take();
    taken = true;
  }
  await band;
  await wandaIn;
  ctx.face('wanda', 'right');
  if (!taken && wandaInView(ctx)) {
    await ctx.once('wordBecome', async () => {
      letGo();
      await becomeGag(ctx);
      letGo = hold(ctx, 'flask', 'grandma', 26, -58);
    });
  }
  if (!taken) await take();
}

/** Wanda's "become" (spec §6.10 rows 6–9): in you go, dear. */
async function becomeGag(ctx: ScriptContext): Promise<void> {
  const w = ctx.actor('wanda');
  const g = ctx.actor('grandma');
  const f = ctx.layerObj('flask');
  await ctx.say('wanda', t('Can I become a tea, too?', 'Kann ich auch einen Tee werden?'));
  // Grandma skates up to her, the open flask in her hand, lifts it and
  // tips its steaming neck at Wanda's head: in you go!
  const home = P(g.x, g.y);
  const hand = { dx: 26, dy: -58 };
  const letGo = holdAt(ctx, 'flask', 'grandma', hand);
  const inYouGo = grandma(ctx, t('A tea? OK, dear. In you go!', 'Ein Tee? Okay, Schätzchen. Rein mit dir!'));
  await grandmaDash(ctx, w.x + 50, g.y);
  ctx.face('grandma', 'left');
  await Promise.all([ctx.tween(hand, { dy: -74, ease: 'Sine.easeOut' }, 350), ctx.tween(f, { angle: -60, ease: 'Back.easeOut' }, 400)]);
  // … and on, slowly, to pour her in.
  void ctx.tween(f, { angle: -40, ease: 'Sine.easeInOut' }, 1400);
  await inYouGo;
  // Wanda hops back as she shouts.
  ctx.sfx('deny');
  const sp = w.sprite;
  const y0 = sp.y;
  const no = ctx.say('wanda', t('NO! "Bekommen" is "GET"! Can I GET a tea?', 'NEIN! „Bekommen“ heißt „GET“! Kann ich einen Tee BEKOMMEN?'));
  void ctx.tween(sp, { y: y0 - 16, yoyo: true, ease: 'Quad.easeOut' }, 160).then(() => sp.active && sp.setY(y0));
  await ctx.tween(sp, { x: w.x - 26 }, 320);
  ctx.face('wanda', 'right');
  // Grandma puts the flask upright and skates back while Wanda still
  // protests (no line of her own after it: the scene stays under 45 s).
  await ctx.wait(300);
  await Promise.all([ctx.tween(f, { angle: 0, ease: 'Sine.easeInOut' }, 400), ctx.tween(hand, { dy: -58 }, 400), grandmaDash(ctx, home.x, home.y)]);
  f.setAngle(0);
  letGo();
  await no;
}

// ---- Grandma: runner #2 ----------------------------------------------------------------------------

async function bubblesThirsty(ctx: ScriptContext): Promise<void> {
  const g = ctx.actor('grandma');
  g.stop();
  ctx.face('grandma', g.x < ctx.player.x ? 'right' : 'left');
  ctx.face('player', g.x < ctx.player.x ? 'left' : 'right');
  await grandma(ctx, t("Bubbles looks thirsty! … Where's my watering can?", 'Bubbles sieht durstig aus! … Wo ist meine Gießkanne?'));
  await ctx.playerSay(t('Grandma. He LIVES in water.', 'Oma. Er WOHNT im Wasser.'));
}

// ---- entering the kitchen in chapter 3 ----------------------------------------------------------------

/** Everybody and everything where the flags put them (before Kit comes in). */
function placeC3(ctx: ScriptContext): void {
  const s = ctx.state;
  quietFrom = -1;
  // (A save from inside the arrival can't exist; this only mends a broken state.)
  if (on3(s, 'once:c3Kitchen') && !on3(s, 'c3CanTaken')) ctx.setFlag('c3CanTaken');
  c3Items(ctx);
  const d = dadIn(s) ? DAD_SPOT : AWAY;
  ctx.place('dad', d.x, d.y, 'right');
  const dv = on3(s, 'c3DadOut') ? UPSTAIRS : PIPE_VOICE;
  ctx.place('dadvoice', dv.x, dv.y);
  ctx.place('mumvoice', UPSTAIRS.x, UPSTAIRS.y);
  ctx.place('sprout', SPROUT_SPOT.x, SPROUT_SPOT.y);
  // The arrival: Grandma by her chair, her can on it.
  if (!on3(s, 'once:c3Kitchen')) ctx.place('grandma', GRANDMA_CHAIR.x, GRANDMA_CHAIR.y, 'left');
  // The staging layers: centred, the can by its handle, the tendril swinging from the top.
  for (const id of ['soap', 'knitfly', 'woolly', 'beard', 'flask']) ctx.layerObj(id).setOrigin(0.5);
  ctx.layerObj('canhand').setOrigin(CANHAND.ox / CANHAND.w, CANHAND.oy / CANHAND.h);
  ctx.layerObj('tendril').setOrigin(TENDRIL_PIVOT.x / TENDRIL_BOX.w, 0).setPosition(TENDRIL_BOX.x + TENDRIL_PIVOT.x, TENDRIL_BOX.y);
}

/** The turns the flags call for (spec §6.0), the arrival on the first entry. */
async function startC3(ctx: ScriptContext, down: Promise<void>): Promise<void> {
  const s = ctx.state;
  if (!on3(s, 'once:c3Kitchen')) await ctx.once('c3Kitchen', (c) => arrival(c, down));
  else if (!on3(s, 'c3WandaHere')) giveTurn(ctx, DOOR_TURN);
  if (on3(s, 'c3TrousersWoolly') && !on3(s, 'c3DadReady')) giveTurn(ctx, VIKING_TURN);
  giveRoofTurn(ctx);
}

/** Nothing else wants the player now: no scene, no dialog, no turn, no sentence half built. */
function quiet(ctx: ScriptContext): boolean {
  if (ctx.busy || engine.dialogMode || engine.menuOpen || engine.pendingItem) return false;
  return ![DOOR_TURN, VIKING_TURN, ROOF_TURN].some((k) => turnOpen(ctx, k));
}

/** When the player last got the kitchen to themselves (game time; -1: not now). */
let quietFrom = -1;
const RUNNER_QUIET_MS = 5000;

/** Chapter 3's ambients: the starters of the two turns, the duet of Dad and
 *  the plant, Dad upstairs, the tendril swaying, and Grandma's runner #2. */
const C3_AMBIENTS: AmbientDef[] = [
  {
    every: [200, 200],
    run: async (ctx) => {
      if (!inC3()) return;
      const s = ctx.state;
      // Polled while busy too (as every chapter-2 starter is): `turnTaken`
      // counts how long the player's own action keeps them watching.
      if (on3(s, 'once:c3Kitchen') && !on3(s, 'c3WandaHere')) {
        if (turnTaken(ctx, DOOR_TURN)) await ctx.cutscene(wandaArrives);
      } else if (on3(s, 'c3TrousersWoolly') && !on3(s, 'c3DadReady')) {
        if (turnTaken(ctx, VIKING_TURN)) await ctx.cutscene(viking);
      }
    },
  },
  roofStarter,
  {
    // Dad and the plant sing in turns.
    every: [25000, 40000],
    run: async (ctx) => {
      if (!inC3() || ctx.busy || engine.dialogMode || ctx.flag('c3DadOut')) return;
      void houseShakes(ctx, 4, false);
      await ctx.say('dadvoice', DAD_LALALA);
      if (ctx.busy || engine.dialogMode) return;
      await sprout(ctx, SPROUT_LAAAA);
    },
  },
  {
    // THE VIKING sings upstairs (heard while the stairs are in the picture).
    every: [30000, 45000],
    run: async (ctx) => {
      if (!inC3() || ctx.busy || engine.dialogMode || !ctx.flag('c3DadReady') || !inView(ctx, UPSTAIRS.x, 30)) return;
      void houseShakes(ctx, 5, false);
      await ctx.say('dadvoice', DAD_LA_LA_LAAA);
    },
  },
  {
    // The tendril sways in the breeze.
    every: [10, 10],
    run: async (ctx) => {
      if (!inC3()) return pause(ctx, 1000);
      const tl = ctx.layerObj('tendril');
      await ctx.tween(tl, { angle: 3, ease: 'Sine.easeInOut' }, 1700, { skippable: false });
      await ctx.tween(tl, { angle: -3, ease: 'Sine.easeInOut' }, 1700, { skippable: false });
    },
  },
  {
    // Grandma's runner #2: the first time Kit and she are both in the picture.
    every: [1500, 2500],
    run: async (ctx) => {
      const s = ctx.state;
      if (!inC3() || !on3(s, 'c3WandaHere') || on3(s, 'once:c3Bubbles')) return;
      // Not glued to the end of a scene: only once the player has had the
      // game to themselves for a while.
      if (!quiet(ctx)) return void (quietFrom = -1);
      if (quietFrom < 0) quietFrom = ctx.gameTime;
      if (ctx.gameTime - quietFrom < RUNNER_QUIET_MS) return;
      const g = ctx.actor('grandma');
      if (!inView(ctx, g.x, 60) || behindTable(g.x, g.y)) return;
      await ctx.cutscene((c) => c.once('c3Bubbles', bubblesThirsty).then(() => undefined));
    },
  },
];

// ---- dialogs ---------------------------------------------------------------------------------------

const DIALOGS3: Record<string, DialogDef> = {
  dad3: {
    id: 'dad3',
    start: 'main',
    nodes: {
      main: {
        choices: [
          // Through the pipe.
          {
            text: t('Dad, can you come out, please?', 'Papa, kannst du bitte rauskommen?'),
            if: (s) => !on3(s, 'c3DadOut'),
            script: async (ctx) => {
              await ctx.say('dadvoice', t("Stop the shower? But I'm ALWAYS in the shower!", 'Mit dem Duschen aufhören? Aber ich bin IMMER unter der Dusche!'));
              await easy(ctx, C3_EASY.R6);
            },
          },
          {
            text: t('The plant sings your song, Dad!', 'Die Pflanze singt dein Lied, Papa!'),
            if: (s) => !on3(s, 'c3DadOut'),
            script: async (ctx) => {
              await ctx.say('dadvoice', t("I know! We're a duet! La la LAAA!", 'Ich weiß! Wir sind ein Duett! La la LAAA!'));
              await sprout(ctx, SPROUT_LAAAA);
            },
          },
          {
            text: t('Mum wants to sleep!', 'Mama will schlafen!'),
            if: (s) => !on3(s, 'c3DadOut'),
            script: (ctx) => ctx.say('dadvoice', t('Mum? … Oh. Er… la la la… quietly!', 'Mama? … Oh. Äh … la la la … leise!')),
          },
          // Face to face.
          {
            text: SING_WITH_US,
            if: (s) => on3(s, 'c3DadOut') && !on3(s, 'c3TrousersRipped'),
            script: async (ctx) => {
              await ctx.say('dad', t('On the ROOF? In my bathrobe? No, no.', 'Auf dem DACH? Im Bademantel? Nein, nein.'));
              await ctx.say('dad', t('A Viking needs his gold trousers!', 'Ein Wikinger braucht seine goldene Hose!'));
            },
          },
          {
            text: SING_WITH_US,
            if: (s) => on3(s, 'c3TrousersRipped'),
            script: (ctx) => ctx.say('dad', t('My gold trousers… RRRIP. Sorry, Kit.', 'Meine goldene Hose … RATSCH. Tut mir leid, Kit.')),
          },
          {
            text: t('And the words of your song, Dad?', 'Und der Text von deinem Lied, Papa?'),
            if: (s) => on3(s, 'c3DadOut'),
            script: async (ctx) => {
              await ctx.say('dad', t('The words? Our drummer. And our English teacher! Miss Twigg.', 'Der Text? Unsere Schlagzeugerin. Und unsere Englischlehrerin! Miss Twigg.'));
              await ctx.playerSay(t("Mrs Twigg?! She's MY teacher now!", 'Frau Twigg?! Sie ist jetzt MEINE Lehrerin!'));
              await ctx.say('dad', t('Ha! She always gives me four out of ten.', 'Ha! Sie gibt mir immer vier von zehn Punkten.'));
            },
          },
          {
            text: t('Why are your fingers so wrinkly?', 'Warum sind deine Finger so schrumpelig?'),
            if: (s) => on3(s, 'c3DadOut'),
            script: (ctx) => ctx.say('dad', t("Two hours in the shower! I'm a raisin. A SINGING raisin!", 'Zwei Stunden unter der Dusche! Ich bin eine Rosine. Eine SINGENDE Rosine!')),
          },
          { text: t('Bye, Dad!', 'Tschüss, Papa!'), end: true },
        ],
      },
    },
  },
  grandma3: {
    id: 'grandma3',
    start: 'main',
    nodes: {
      main: {
        choices: [
          {
            text: t('How can I get Dad out of the shower?', 'Wie kriege ich Papa aus der Dusche?'),
            if: (s) => !on3(s, 'c3DadOut'),
            script: async (ctx) => {
              await grandma(ctx, t('Ha! Only COLD water gets your dad out of the shower.', 'Ha! Nur KALTES Wasser kriegt deinen Papa aus der Dusche.'));
              await easy(ctx, C3_EASY.R6);
            },
          },
          {
            text: t('Can you knit, Grandma?', 'Kannst du stricken, Oma?'),
            script: (ctx) => grandma(ctx, t('Knit? Me? Ha! I can knit a sock in ten seconds. On skates!', 'Stricken? Ich? Ha! Ich stricke eine Socke in zehn Sekunden. Auf Inlinern!')),
          },
          {
            text: t('Do you know the Singing Vikings?', 'Kennst du die Singenden Wikinger?'),
            if: (s) => on3(s, 'c3BandKnown'),
            script: async (ctx) => {
              await grandma(ctx, t("Oh yes! Your dad's band! In our garage! LOUD!", 'Oh ja! Die Band von deinem Papa! In unserer Garage! LAUT!'));
              await grandma(ctx, t('Mr Bellows, your dad… and a very nice drummer. With pencils!', 'Herr Bellows, dein Papa … und eine sehr nette Schlagzeugerin. Mit Bleistiften!'));
            },
          },
          {
            text: t('Why do you water EVERYTHING?', 'Warum gießt du ALLES?'),
            script: (ctx) => grandma(ctx, t("Water is life, dear! … And it's fun.", 'Wasser ist Leben, Schätzchen! … Und es macht Spaß.')),
          },
          { text: t('Bye, Grandma!', 'Tschüss, Oma!'), end: true },
        ],
      },
    },
  },
};

// ---- hotspots ----------------------------------------------------------------------------------------

/** For any item at all (a hotspot's `onItem` table). Only item ids answer, as
 *  in `c4.ts`: an await (`then`), a JSON.stringify (`toJSON`) or an `in` test
 *  of the map reads nothing that is not an item. */
const isItemId = (k: string | symbol): k is string => typeof k === 'string' && Object.hasOwn(engine.items, k);
const anyItem = (r: ScriptOrLine): Record<string, ScriptOrLine> =>
  new Proxy({} as Record<string, ScriptOrLine>, { get: (_o, k) => (isItemId(k) ? r : undefined), has: (_o, k) => isItemId(k) });

async function knock3(ctx: ScriptContext): Promise<void> {
  ctx.sfx('step');
  await ctx.playerSay(KNOCK);
  await ctx.dialog('dad3');
}

/** The tendril at the window (new in chapter 3). */
const TENDRIL_HOTSPOT: HotspotDef = {
  id: 'tendril',
  name: t('singing plant', 'singende Pflanze'),
  rect: R(714, 96, 92, 108),
  walkTo: WINDOW_SPOT,
  facing: 'up',
  visible: c3,
  on: {
    lookat: PLANT_AT_WINDOW,
    talkto: async (ctx) => {
      await ctx.playerSay(t('Please stop singing!', 'Bitte hör auf zu singen!'));
      await sprout(ctx, SPROUT_LAAA);
    },
    pull: t("It's too big. The REST of it is on the roof!", 'Sie ist zu groß. Der REST ist auf dem Dach!'),
    pickup: t("It's too big. The REST of it is on the roof!", 'Sie ist zu groß. Der REST ist auf dem Dach!'),
  },
  onItem: { use: { wateringcan: (ctx) => wrongTry(ctx, NO_MORE_WATER) } },
};

/** The boiler's switch, behind the little door (new in chapter 3). */
const HOTSWITCH_HOTSPOT: HotspotDef = {
  id: 'hotswitch',
  name: t('boiler', 'Boiler'),
  rect: R(52, 240, 66, 98),
  walkTo: BOILER_SPOT,
  facing: 'left',
  visible: (s) => c3(s) && on3(s, 'c3BoilerSeen'),
  on: {
    lookat: (ctx) =>
      ctx.playerSay(
        ctx.flag('c3DadOut') ? t('"HOT WATER: OFF." Sorry, Dad.', '„HEISSES WASSER: AUS.“ Tut mir leid, Papa.') : t('"HOT WATER: ON." Dad\'s shower water!', '„HEISSES WASSER: AN.“ Papas Duschwasser!')
      ),
    push: hotSwitch,
    use: hotSwitch,
    pull: hotSwitch,
    close: t("It doesn't close. It's old.", 'Die geht nicht zu. Die ist alt.'),
  },
};

/** Dad himself, out of the shower (new in chapter 3; follows his puppet). */
const DADP_HOTSPOT: HotspotDef = {
  id: 'dadp',
  name: t('Dad', 'Papa'),
  actor: 'dad',
  walkTo: DADP_SPOT,
  facing: 'left',
  defaultVerb: 'talkto',
  // Where `dadIn` puts him; not while he runs up the stairs after the
  // knitting either (he is going).
  visible: (s) => c3(s) && on3(s, 'c3DadOut') && !on3(s, 'c3TrousersWoolly') && !dadGoing,
  on: {
    lookat: (ctx) =>
      ctx.playerSay(
        ctx.flag('c3TrousersRipped')
          ? t('Dad in his bathrobe. And no gold trousers.', 'Papa im Bademantel. Und keine goldene Hose.')
          : t('Dad. A bathrobe, a pink shower cap and foam. Very Viking!', 'Papa. Bademantel, rosa Duschhaube und Schaum. Sehr wikingermäßig!')
      ),
    talkto: (ctx) => ctx.dialog('dad3'),
  },
  onItem: {
    use: {
      goldtrousers: rrrip,
      rippedtrousers: (ctx) => wrongTry(ctx, t("They're no good, Kit. A Viking with a HOLE? No!", 'Die taugt nichts mehr, Kit. Ein Wikinger mit LOCH? Nein!'), 'dad'),
      soap: (ctx) => wrongTry(ctx, t("My soap! … No, keep it. I'm clean now.", 'Meine Seife! … Nein, behalt sie. Ich bin jetzt sauber.'), 'dad'),
      bandphoto: async (ctx) => ctx.say('dad', PHOTO_SEEN.DAD),
      wateringcan: (ctx) => wrongTry(ctx, t("More water? No, thank you. I'm a raisin!", 'Noch mehr Wasser? Nein, danke. Ich bin eine Rosine!'), 'dad'),
    },
  },
};

/** Chapter 3's reactions (spec §2.5) by hotspot id, over chapters 1 and 2. */
const C3_LINES: Record<string, Record<string, ScriptOrLine>> = {
  window: { lookat: PLANT_AT_WINDOW, close: t('Close the window? It sings through WALLS!', 'Das Fenster zumachen? Sie singt durch WÄNDE!') },
  goldfish: { lookat: t("Bubbles. He's got his fins on his ears.", 'Bubbles. Er hält sich die Flossen an die Ohren.') },
  bucket: { lookat: t("Water from Dad's shower. Keep it away from the plant!", 'Wasser von Papas Dusche. Bloß nicht in die Nähe der Pflanze!') },
  teapot: {
    lookat: (ctx) =>
      ctx.playerSay(
        ctx.flag('c3FlaskTaken') ? t('Empty. The tea is in the flask now.', 'Leer. Der Tee ist jetzt in der Thermoskanne.') : t("Grandma's tea. With honey. She LOVES honey.", 'Omas Tee. Mit Honig. Sie LIEBT Honig.')
      ),
  },
  clock: { lookat: t('Eight o\'clock on a Saturday. And everybody is up. Thank you, plant.', 'Acht Uhr an einem Samstag. Und alle sind wach. Danke, Pflanze.') },
  calendar: { lookat: t('Saturday! No school. … And no sleep.', 'Samstag! Keine Schule. … Und kein Schlaf.') },
  grandmachair: { lookat: t("Grandma's chair. Empty. She's on her skates!", 'Omas Sessel. Leer. Sie ist auf ihren Inlinern!'), use: PLANT_FIRST },
  biscuitjar: { pickup: PLANT_FIRST, open: PLANT_FIRST },
  toaster: { use: PLANT_FIRST },
  toast: { use: PLANT_FIRST },
  table: { use: PLANT_FIRST },
  plate: { use: PLANT_FIRST },
  shoes: { lookat: t("Dad's shoes, Mum's shoes. Grandma's skates? On Grandma!", 'Papas Schuhe, Mamas Schuhe. Omas Inliner? An Oma!') },
  dad: {
    lookat: t('Dad is in the shower. Since six. With the plant!', 'Papa ist unter der Dusche. Seit sechs Uhr. Mit der Pflanze!'),
    talkto: (ctx) => ctx.dialog('dad3'),
    push: knock3,
    use: knock3,
  },
  stairdoor: { open: openBoiler, use: openBoiler },
  frontdoor: { use: frontDoor3, open: frontDoor3 },
  grandma: {
    lookat: t('Grandma. On skates. At eight o\'clock on a Saturday.', 'Oma. Auf Inlinern. Um acht Uhr an einem Samstag.'),
    talkto: async (ctx) => {
      await grandmaJoin(ctx);
      await ctx.dialog('grandma3');
    },
  },
};

const holeGrandma: ScriptOrLine = (ctx) => wrongTry(ctx, HOLE_GRANDMA);
/** Chapter 3's item reactions by hotspot id (Use and Give alike), over chapter 1's. */
const C3_ITEMS: Record<string, Record<string, ScriptOrLine>> = {
  window: { wateringcan: (ctx) => wrongTry(ctx, NO_MORE_WATER) },
  oven: { rippedtrousers: holeGrandma },
  table: { rippedtrousers: holeGrandma },
  bucket: { rippedtrousers: holeGrandma },
  grandma: {
    rippedtrousers: knit,
    bandphoto: async (ctx) => {
      await grandmaJoin(ctx);
      await grandma(ctx, PHOTO_SEEN.GRANDMA);
    },
    wateringcan: async (ctx) => {
      await grandmaJoin(ctx);
      if (!ctx.flag('c3DadReady')) {
        await grandma(ctx, t('My watering can! … Now I can water the plant!', 'Meine Gießkanne! … Jetzt kann ich die Pflanze gießen!'));
        await ctx.playerSay(t('Er… no. It stays with me, Grandma.', 'Äh … nein. Die bleibt bei mir, Oma.'));
        return;
      }
      // After THE VIKING she knows: she takes it, and gives it back (as on the roof).
      const g = ctx.actor('grandma');
      ctx.face('grandma', g.x < ctx.player.x ? 'right' : 'left');
      await reach(ctx, 300);
      show(ctx, 'canhand');
      const letGo = hold(ctx, 'canhand', 'grandma', 30, -52, true);
      await grandma(ctx, t('My can! … But no plants, Kit says.', 'Meine Kanne! … Aber keine Pflanzen, sagt Kit.'));
      await reach(ctx, 300);
      letGo();
      hide(ctx, 'canhand');
    },
  },
};

/** Chapter 3's reactions over the earlier ones: each key of `ch3` reads its
 *  value once `c3Started` is set, and the earlier one (chapter 2's, or 1's) before. */
function withC3Lines(rec: Record<string, ScriptOrLine>, ch3: Record<string, ScriptOrLine>): Record<string, ScriptOrLine> {
  for (const [k, v] of Object.entries(ch3)) {
    const d = Object.getOwnPropertyDescriptor(rec, k);
    const before = () => (d?.get ? d.get() : d?.value);
    Object.defineProperty(rec, k, { get: () => (inC3() ? v : before()), enumerable: true, configurable: true });
  }
  return rec;
}

/** Chapter 3's item reactions over the hotspot's own (both Use and Give, so
 *  an older Give entry can't win over a chapter-3 Use one). */
function withC3Items(h: HotspotDef, ch3: Record<string, ScriptOrLine>, only = false): void {
  const before = h.onItem;
  const merged = only ? { use: ch3, give: ch3 } : { use: { ...before?.use, ...ch3 }, give: { ...before?.give, ...ch3 } };
  Object.defineProperty(h, 'onItem', { get: () => (inC3() ? merged : before), enumerable: true, configurable: true });
}

const HOTSPOTS: HotspotDef[] = [
  {
    id: 'window',
    name: t('window', 'Fenster'),
    rect: R(676, 82, 230, 172),
    walkTo: WINDOW_SPOT,
    facing: 'up',
    on: {
      lookat: t('Our garden. The sun is on the apple tree.', 'Unser Garten. Die Sonne scheint auf den Apfelbaum.'),
      open: t("It's open. Good.", 'Es ist offen. Gut.'),
      close: t('No. I like the sun.', 'Nein. Ich mag die Sonne.'),
    },
  },
  TENDRIL_HOTSPOT,
  {
    id: 'stairs',
    name: t('stairs', 'Treppe'),
    rect: R(0, 60, 180, 286),
    walkTo: STAIRS_SPOT,
    facing: 'left',
    defaultVerb: 'use',
    on: {
      lookat: t('The stairs go up to my bedroom.', 'Die Treppe geht hoch zu meinem Zimmer.'),
      use: climbStairs,
      open: climbStairs,
    },
  },
  {
    id: 'stairdoor',
    name: t('little door', 'kleine Tür'),
    rect: R(58, 248, 54, 86),
    walkTo: BOILER_SPOT,
    facing: 'left',
    // Chapter 3: open, the boiler's switch takes its place.
    visible: (s) => !c3(s) || !on3(s, 'c3BoilerSeen'),
    on: {
      lookat: t('A little door under the stairs.', 'Eine kleine Tür unter der Treppe.'),
      open: t('A mop and an old ball. Nothing for school.', 'Ein Wischmopp und ein alter Ball. Nichts für die Schule.'),
    },
  },
  HOTSWITCH_HOTSPOT,
  {
    id: 'fridge',
    name: t('fridge', 'Kühlschrank'),
    rect: R(178, 160, 116, 178),
    walkTo: FRIDGE_SPOT,
    facing: 'up',
    on: {
      lookat: t('Our fridge. Photos of my family are on it.', 'Unser Kühlschrank. Da hängen Fotos von meiner Familie dran.'),
      open: openFridge,
      use: openFridge,
      close: t('The fridge is closed.', 'Der Kühlschrank ist zu.'),
    },
  },
  {
    id: 'biscuitjar',
    name: t('biscuit jar', 'Keksdose'),
    rect: R(186, 154, 58, 36),
    walkTo: FRIDGE_SPOT,
    facing: 'up',
    on: {
      lookat: t("Our biscuit jar. It's an elephant! Of course.", 'Unsere Keksdose. Sie ist ein Elefant! Natürlich.'),
      pickup: t("It's too high. And no biscuits for breakfast!", 'Sie ist zu hoch. Und keine Kekse zum Frühstück!'),
      open: t("It's too high. And no biscuits for breakfast!", 'Sie ist zu hoch. Und keine Kekse zum Frühstück!'),
    },
    onItem: {
      use: {
        peanut: async (ctx) => {
          await peanutUp(ctx);
          await ctx.playerSay(t('Look, Peanut! A big elephant!', 'Schau mal, Peanut! Ein großer Elefant!'));
          void ctx.animate('peanutonkit', 'toot', 900);
          await ctx.say('peanutonkit', TOOT);
          await ctx.playerSay(t("It's only a biscuit jar, Peanut.", 'Das ist nur eine Keksdose, Peanut.'));
          peanutAway(ctx);
        },
      },
    },
  },
  {
    id: 'calendar',
    name: t('calendar', 'Kalender'),
    rect: R(338, 70, 60, 70),
    walkTo: OVEN_SPOT,
    facing: 'up',
    on: {
      lookat: t('Monday. My talk is today!', 'Montag. Heute ist mein Vortrag!'),
      pickup: t('No. It stays on the wall.', 'Nein. Das bleibt an der Wand.'),
    },
  },
  {
    id: 'photos',
    name: t('photos', 'Fotos'),
    rect: R(194, 242, 92, 78),
    walkTo: FRIDGE_SPOT,
    facing: 'up',
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t('This is my family. Mum, Dad, Grandma, Grandpa and me.', 'Das ist meine Familie. Mama, Papa, Oma, Opa und ich.'));
        await ctx.playerSay(t('Mum is a bus driver. Her bus is number thirty.', 'Mama ist Busfahrerin. Ihr Bus ist die Nummer dreißig.'));
        if (ctx.easyMode) await ctx.playerSay(t('Thirty! Not thirteen.', 'Dreißig! Nicht dreizehn.'));
      },
      pickup: t('No. They stay on the fridge.', 'Nein. Die bleiben am Kühlschrank.'),
    },
  },
  {
    id: 'oven',
    name: t('oven', 'Ofen'),
    rect: R(296, 236, 152, 122),
    walkTo: OVEN_SPOT,
    facing: 'up',
    on: {
      lookat: (ctx) =>
        ctx.playerSay(
          ctx.flag('coinLost') && !ctx.flag('moneyFound')
            ? t('Our oven. Something is shiny behind the oven.', 'Unser Ofen. Hinter dem Ofen glänzt etwas.')
            : t("Our oven. It's very old.", 'Unser Ofen. Er ist sehr alt.')
        ),
      open: t("It's empty and cold.", 'Er ist leer und kalt.'),
      push: t('The oven is too heavy.', 'Der Ofen ist zu schwer.'),
      pull: t('The oven is too heavy.', 'Der Ofen ist zu schwer.'),
    },
    onItem: {
      use: {
        peanut: async (ctx) => {
          if (ctx.flag('coinLost') && !ctx.flag('moneyFound')) {
            await ctx.walkTo('player', SLIT_SPOT.x, SLIT_SPOT.y);
            return fetchCoin(ctx);
          }
          await ctx.playerSay(t('No, Peanut. The oven is not for elephants.', 'Nein, Peanut. Der Ofen ist nichts für Elefanten.'));
        },
      },
    },
  },
  {
    id: 'behindoven',
    name: t('behind the oven', 'hinter dem Ofen'),
    rect: R(440, 284, 30, 64),
    walkTo: SLIT_SPOT,
    facing: 'left',
    visible: (s) => !!s.getFlag('coinLost') && !s.getFlag('moneyFound'),
    on: {
      lookat: t("My fifty pence! It's behind the oven.", 'Meine fünfzig Pence! Sie liegen hinter dem Ofen.'),
      pickup: async (ctx) => {
        await ctx.playerSay(HAND_TOO_BIG);
        await ctx.playerSay(
          ctx.easyMode
            ? t("But Peanut is small. And he's got a long nose!", 'Aber Peanut ist klein. Und er hat eine lange Nase!')
            : t('I need something very small… with a long nose?', 'Ich brauche etwas sehr Kleines … mit einer langen Nase?')
        );
      },
      use: HAND_TOO_BIG,
      pull: HAND_TOO_BIG,
    },
    onItem: { use: { peanut: fetchCoin } },
  },
  {
    id: 'platecupboard',
    name: t('cupboard', 'Schrank'),
    rect: R(464, 86, 174, 120),
    walkTo: CUPBOARD_SPOT,
    facing: 'up',
    on: {
      lookat: t('Plates and cups.', 'Teller und Tassen.'),
      open: plateFromCupboard,
      pickup: plateFromCupboard,
      use: plateFromCupboard,
      close: t('OK.', 'OK.'),
    },
  },
  {
    id: 'goldfish',
    name: t('goldfish', 'Goldfisch'),
    rect: R(476, 216, 62, 64),
    walkTo: BOWL_SPOT,
    facing: 'up',
    on: {
      lookat: t('Our goldfish. His name is Bubbles.', 'Unser Goldfisch. Er heißt Bubbles.'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Hi, Bubbles.', 'Hallo, Bubbles.'));
        await ctx.wait(500);
        await ctx.playerSay(t('He says: "Blub."', 'Er sagt: „Blub.“'));
      },
      pickup: t('No! Bubbles needs his water.', 'Nein! Bubbles braucht sein Wasser.'),
    },
    onItem: {
      use: {
        peanut: trunkToWater,
        plate: t('No! Bubbles is not breakfast!', 'Nein! Bubbles ist doch kein Frühstück!'),
      },
    },
  },
  {
    id: 'teapot',
    name: t('teapot', 'Teekanne'),
    rect: R(560, 230, 56, 50),
    walkTo: TEAPOT_SPOT,
    facing: 'up',
    on: {
      lookat: t("Grandma's tea. No, thank you. I don't like tea.", 'Omas Tee. Nein, danke. Ich mag keinen Tee.'),
      pickup: t("No, thank you. I don't like tea.", 'Nein, danke. Ich mag keinen Tee.'),
      use: t("No, thank you. I don't like tea.", 'Nein, danke. Ich mag keinen Tee.'),
    },
    onItem: { use: { peanut: trunkToWater } },
  },
  {
    id: 'dad',
    name: t('Dad', 'Papa'),
    polygon: [P(606, 0), P(724, 0), P(724, 28), P(666, 28), P(666, 334), P(642, 334), P(642, 28), P(606, 28)],
    walkTo: PIPE_SPOT,
    facing: 'up',
    defaultVerb: 'talkto',
    // Chapter 3: Dad out of the shower is his puppet (`dadp`).
    visible: (s) => !c3(s) || !on3(s, 'c3DadOut'),
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t("Dad is upstairs in the shower. He's singing.", 'Papa ist oben unter der Dusche. Er singt.'));
        await ctx.playerSay(t('Very loud.', 'Sehr laut.'));
      },
      talkto: talkToDad,
      push: async (ctx) => {
        ctx.sfx('step');
        await ctx.playerSay(t('Knock, knock! Dad!', 'Klopf, klopf! Papa!'));
        await talkToDad(ctx);
      },
      use: async (ctx) => {
        ctx.sfx('step');
        await ctx.playerSay(t('Knock, knock! Dad!', 'Klopf, klopf! Papa!'));
        await talkToDad(ctx);
      },
      pull: t('No! Then the shower is in the kitchen!', 'Nein! Dann ist die Dusche in der Küche!'),
      pickup: DAD_UPSTAIRS,
      open: DAD_UPSTAIRS,
      close: DAD_UPSTAIRS,
    },
    onItem: {
      use: { peanut: t('Peanut can\'t sing. He only says "toot".', 'Peanut kann nicht singen. Er sagt nur „töröö“.') },
      give: Object.fromEntries(['phone', 'pencilcase', 'tie', 'chocolate', 'fiftypence', 'scarf', 'plate'].map((id) => [id, DAD_UPSTAIRS])),
    },
  },
  {
    id: 'bucket',
    name: t('bucket', 'Eimer'),
    rect: R(660, 306, 38, 36),
    walkTo: PIPE_SPOT,
    facing: 'up',
    on: {
      lookat: t("A bucket. Water from Dad's shower. Drip, drip!", 'Ein Eimer. Wasser von Papas Dusche. Tropf, tropf!'),
      pickup: t('No. The water goes in the bucket.', 'Nein. Das Wasser tropft in den Eimer.'),
      use: t('No. The water goes in the bucket.', 'Nein. Das Wasser tropft in den Eimer.'),
    },
    onItem: { use: { peanut: trunkToWater } },
  },
  {
    id: 'lamp',
    name: t('lamp', 'Lampe'),
    rect: R(746, 40, 64, 66),
    on: {
      lookat: t('The lamp. It moves when Dad sings.', 'Die Lampe. Sie wackelt, wenn Papa singt.'),
      use: t('The lamp is too high.', 'Die Lampe ist zu hoch.'),
      push: t('The lamp is too high.', 'Die Lampe ist zu hoch.'),
      pull: t('The lamp is too high.', 'Die Lampe ist zu hoch.'),
    },
  },
  {
    id: 'toast',
    name: t('toast', 'Toast'),
    rect: R(KI.toast.x - 36, 0, 72, 40),
    visible: (s) => !!s.getFlag('toastUp'),
    on: {
      lookat: t('My breakfast. On the ceiling.', 'Mein Frühstück. An der Decke.'),
      pickup: t("I can't get it. It's too high.", 'Ich komme nicht dran. Er ist zu hoch.'),
      pull: t("I can't get it. It's too high.", 'Ich komme nicht dran. Er ist zu hoch.'),
    },
    onItem: {
      use: {
        plate: async (ctx) => {
          await ctx.walkTo('player', TABLE_SPOT.x, TABLE_SPOT.y);
          ctx.face('player', 'up');
          await putPlate(ctx);
        },
      },
    },
  },
  {
    id: 'table',
    name: t('table', 'Tisch'),
    rect: R(690, 300, 190, 112),
    walkTo: TABLE_SPOT,
    facing: 'up',
    on: {
      lookat: t('Our kitchen table. The toaster is on it.', 'Unser Küchentisch. Der Toaster steht darauf.'),
      push: t('No. The table stays here.', 'Nein. Der Tisch bleibt hier.'),
      pull: t('No. The table stays here.', 'Nein. Der Tisch bleibt hier.'),
    },
    onItem: { use: { plate: putPlate } },
  },
  {
    id: 'toaster',
    name: t('toaster', 'Toaster'),
    rect: R(734, 292, 70, 40),
    walkTo: TOASTER_SPOT,
    facing: 'up',
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t("Grandpa's Turbo-Toaster. It's from India.", 'Opas Turbo-Toaster. Er ist aus Indien.'));
        await ctx.playerSay(t('Or from the moon?', 'Oder vom Mond?'));
      },
      push: pushToaster,
      use: pushToaster,
      pickup: t("It's Grandpa's toaster. It stays on the table.", 'Das ist Opas Toaster. Er bleibt auf dem Tisch.'),
      open: t("No! It's a bit crazy.", 'Nein! Der ist ein bisschen verrückt.'),
    },
    onItem: {
      use: {
        peanut: t("No! Peanut isn't toast!", 'Nein! Peanut ist doch kein Toast!'),
        plate: putPlate,
      },
    },
  },
  {
    id: 'plate',
    name: t('plate', 'Teller'),
    rect: R(KI.plate.x - 22, KI.plate.y - 8, 44, 16),
    walkTo: PLATE_SPOT,
    facing: 'up',
    visible: (s) => !!s.getFlag('plateOnTable'),
    on: {
      lookat: (ctx) => ctx.playerSay(ctx.flag('breakfastDone') ? t('Crumbs. Only crumbs.', 'Krümel. Nur Krümel.') : t('A plate. On the table.', 'Ein Teller. Auf dem Tisch.')),
      pickup: async (ctx) => {
        if (ctx.flag('breakfastDone')) return ctx.playerSay(t('Crumbs. Only crumbs.', 'Krümel. Nur Krümel.'));
        ctx.setFlag('plateOnTable', false);
        ctx.addItem('plate');
        await ctx.repaint();
        await ctx.playerSay(t('I take my plate back.', 'Ich nehme meinen Teller zurück.'));
      },
    },
  },
  {
    id: 'grandmachair',
    name: t("Grandma's chair", 'Omas Sessel'),
    rect: R(928, 226, 76, 112),
    walkTo: CORNER_SPOT,
    facing: 'up',
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t("Grandma's chair. She never sits down.", 'Omas Sessel. Sie setzt sich nie hin.'));
        await ctx.playerSay(t('She skates!', 'Sie fährt Inliner!'));
      },
      use: t("No! No time. I'm late!", 'Nein! Keine Zeit. Ich bin spät dran!'),
    },
  },
  {
    id: 'scarf',
    name: t('scarf', 'Schal'),
    polygon: [P(986, 284), P(1064, 284), P(1064, 338), P(1104, 338), P(1104, 372), P(1012, 372), P(986, 350)],
    walkTo: BASKET_SPOT,
    facing: 'up',
    visible: (s) => !s.getFlag('scarfTaken'),
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t('My new school scarf! Grandma is knitting it.', 'Mein neuer Schulschal! Oma strickt ihn.'));
        await ctx.playerSay(t("It's very, very long.", 'Er ist sehr, sehr lang.'));
      },
      pickup: async (ctx) => {
        await grandma(ctx, t("Not now, dear! It isn't ready.", 'Jetzt nicht, Schätzchen! Er ist noch nicht fertig.'));
      },
      pull: async (ctx) => {
        await grandma(ctx, t("Not now, dear! It isn't ready.", 'Jetzt nicht, Schätzchen! Er ist noch nicht fertig.'));
      },
    },
  },
  {
    id: 'sampler',
    name: t('picture', 'Bild'),
    rect: R(940, 168, 52, 42),
    walkTo: CORNER_SPOT,
    facing: 'up',
    on: {
      lookat: t('"Home sweet home." Grandma made it.', '„Trautes Heim, Glück allein.“ Oma hat es gestickt.'),
      pickup: t('No. It stays on the wall.', 'Nein. Das bleibt an der Wand.'),
    },
  },
  {
    id: 'trophy',
    name: t('trophy', 'Pokal'),
    rect: R(1028, 172, 30, 28),
    walkTo: BASKET_SPOT,
    facing: 'up',
    on: {
      lookat: t("Grandma's trophy. She's number one in her skating club!", 'Omas Pokal. Sie ist die Nummer eins in ihrem Inliner-Klub!'),
      pickup: t("No. It's Grandma's.", 'Nein. Der gehört Oma.'),
    },
  },
  {
    id: 'clock',
    name: t('clock', 'Uhr'),
    rect: R(974, 90, 52, 52),
    on: {
      lookat: t("Eight ten! I'm late, late, late!", 'Acht Uhr zehn! Ich bin spät dran! Spät, spät, spät!'),
      pickup: t("No. It's Grandma's clock.", 'Nein. Das ist Omas Uhr.'),
    },
  },
  {
    id: 'coats',
    name: t('coats', 'Jacken'),
    rect: R(1066, 150, 90, 122),
    walkTo: HALL_SPOT,
    facing: 'up',
    on: {
      lookat: t("Coats. It's sunny today. I don't need a coat.", 'Jacken. Heute ist es sonnig. Ich brauche keine Jacke.'),
      pickup: t("I don't need a coat.", 'Ich brauche keine Jacke.'),
    },
  },
  {
    id: 'shoes',
    name: t('shoes', 'Schuhe'),
    rect: R(1066, 274, 92, 64),
    walkTo: HALL_SPOT,
    facing: 'up',
    on: {
      lookat: t("Dad's shoes, Mum's shoes and… skates. Grandma's skates.", 'Papas Schuhe, Mamas Schuhe und … Inliner. Omas Inliner.'),
      pickup: t("I've got shoes on.", 'Ich habe Schuhe an.'),
    },
  },
  {
    id: 'frontdoor',
    name: t('front door', 'Haustür'),
    rect: R(1156, 112, 98, 228),
    walkTo: DOOR_SPOT,
    facing: 'right',
    defaultVerb: 'use',
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t('The front door. The market is out there.', 'Die Haustür. Da draußen ist der Markt.'));
        await ctx.playerSay(t('And the bus stop.', 'Und die Bushaltestelle.'));
      },
      use: frontDoor,
      open: frontDoor,
    },
  },
  {
    id: 'grandma',
    name: t('Grandma', 'Oma'),
    actor: 'grandma',
    get walkTo() {
      return grandmaApproach();
    },
    visible: (s) => {
      // At school in chapter 2; home again in chapter 3.
      if (c2(s) && !c3(s)) return false;
      const g = engine.roomScene?.actors.get('grandma');
      return !g || !behindTable(g.x, g.y);
    },
    defaultVerb: 'talkto',
    on: {
      lookat: async (ctx) => {
        if (ctx.flag('grandmaGlasses')) {
          await ctx.playerSay(t('Grandma. Now her glasses are on her nose.', 'Oma. Jetzt sitzt ihre Brille auf der Nase.'));
          return;
        }
        await ctx.playerSay(t("My grandma. She's seventy-eight.", 'Meine Oma. Sie ist achtundsiebzig.'));
        await ctx.playerSay(t("She's on in-line skates!", 'Sie fährt Inliner!'));
        await ctx.playerSay(t('Her hair is very funny today.', 'Ihre Haare sehen heute sehr lustig aus.'));
        if (ctx.easyMode) await ctx.playerSay(t('Her glasses are on her head!', 'Ihre Brille sitzt oben auf ihrem Kopf!'));
      },
      talkto: async (ctx) => {
        await grandmaJoin(ctx);
        await ctx.dialog('grandma');
      },
      pickup: TOO_FAST,
      push: TOO_FAST,
      pull: TOO_FAST,
      use: TOO_FAST,
      open: HMM_NO,
      close: HMM_NO,
    },
    onItem: {
      give: {
        peanut: async (ctx) => {
          await grandmaJoin(ctx);
          await ctx.playerSay(t('Look, Grandma! This is Peanut.', 'Schau mal, Oma! Das ist Peanut.'));
          await showPeanutToGrandma(ctx);
        },
        fiftypence: async (ctx) => {
          await grandmaJoin(ctx);
          await grandma(ctx, t("No, dear. That's for YOU.", 'Nein, Schätzchen. Das ist für DICH.'));
        },
        plate: async (ctx) => {
          await grandmaJoin(ctx);
          await grandma(ctx, t('Put it on the table, dear.', 'Stell ihn auf den Tisch, Schätzchen.'));
        },
        tie: async (ctx) => {
          await grandmaJoin(ctx);
          await grandma(ctx, PUT_ON_TIE);
        },
        scarf: async (ctx) => {
          await grandmaJoin(ctx);
          await grandma(ctx, t("It's YOUR scarf, dear! Put it on!", 'Das ist DEIN Schal, Schätzchen! Zieh ihn an!'));
        },
        chocolate: async (ctx) => {
          await grandmaJoin(ctx);
          await grandma(ctx, t('Chocolate? Not for breakfast, dear!', 'Schokolade? Nicht zum Frühstück, Schätzchen!'));
        },
        pencilcase: async (ctx) => {
          await grandmaJoin(ctx);
          await grandma(ctx, t("Your pencil case? It's for school, dear.", 'Dein Mäppchen? Das ist für die Schule, Schätzchen.'));
        },
        phone: async (ctx) => {
          await grandmaJoin(ctx);
          await grandma(ctx, t('Your phone? Phone Grandpa later, dear!', 'Dein Handy? Ruf Opa später an, Schätzchen!'));
        },
      },
    },
  },
  DADP_HOTSPOT,
  wandaHotspot(),
];

const BISCUITS_C2 = t('Biscuits! … No. Peanut first!', 'Kekse! … Nein. Zuerst Peanut!');
/** Chapter 2's reactions (spec §2.5) by hotspot id, over chapter 1's verbs. */
const C2_LINES: Record<string, Record<string, ScriptOrLine>> = {
  clock: { lookat: t('Tick, tock. No school for me today. Only a very big elephant!', 'Tick, tack. Heute keine Schule für mich. Nur ein sehr großer Elefant!') },
  calendar: { lookat: t('Monday. My talk is today… and my elephant is in the canal!', 'Montag. Heute ist mein Vortrag … und mein Elefant ist im Kanal!') },
  grandmachair: {
    lookat: t("Grandma's chair. Empty. She's at school with my class!", 'Omas Sessel. Leer. Sie ist mit meiner Klasse in der Schule!'),
    use: t('No time to sit down. Peanut first!', 'Keine Zeit zum Hinsetzen. Zuerst Peanut!'),
  },
  biscuitjar: { pickup: BISCUITS_C2, open: BISCUITS_C2 },
  toaster: { use: PEANUT_FIRST_TOAST },
  toast: { use: PEANUT_FIRST_TOAST },
  table: { use: PEANUT_FIRST_TOAST },
  plate: { use: PEANUT_FIRST_TOAST },
  goldfish: {
    talkto: async (ctx) => {
      await ctx.playerSay(t('Hi, Bubbles.', 'Hallo, Bubbles.'));
      // A gag: only with Wanda in the picture (not from her spot by the
      // front door, out of the picture from the fish bowl).
      if (wandaInView(ctx)) await ctx.say('wanda', t('A goldfish! Like Fish and Chips!', 'Ein Goldfisch! Wie Fish und Chips!'));
    },
  },
  photos: { lookat: t('My family. Mum, Dad, Grandma, Grandpa and me. … And now Peanut too!', 'Meine Familie. Mama, Papa, Oma, Opa und ich. … Und jetzt auch Peanut!') },
  bucket: { lookat: t("Water from Dad's shower. Keep it away from Peanut!", 'Wasser von Papas Dusche. Bloß nicht in die Nähe von Peanut!') },
  shoes: { lookat: t("Dad's shoes, Mum's shoes. Grandma's skates aren't here. She's at school!", 'Papas Schuhe, Mamas Schuhe. Omas Inliner sind nicht da. Sie ist in der Schule!') },
  dad: {
    lookat: t("Dad's in the shower. He's ALWAYS in the shower!", 'Papa ist unter der Dusche. Er ist IMMER unter der Dusche!'),
    talkto: talkToDad2,
    push: knockC2,
    use: knockC2,
  },
  stairdoor: { open: t('A mop and an old ball. Nothing for Peanut.', 'Ein Wischmopp und ein alter Ball. Nichts für Peanut.') },
};
for (const h of HOTSPOTS) {
  const lines = C2_LINES[h.id];
  if (lines) h.on = withC2Lines(h.on ?? {}, lines);
  const lines3 = C3_LINES[h.id];
  if (lines3) h.on = withC3Lines(h.on ?? {}, lines3);
  const items3 = C3_ITEMS[h.id];
  if (items3) withC3Items(h, items3);
  // Through the ceiling? No: every item, while Dad is in the shower.
  if (h.id === 'dad') withC3Items(h, anyItem((ctx) => wrongTry(ctx, t('Dad is in the shower. Through the ceiling? No.', 'Papa ist unter der Dusche. Durch die Decke? Nein.'))), true);
}

// ---- chapter 4: One Drop (chapter4-spec.md §2.6, §4.2 steps 14–16, D8, D9, §6.23–§6.34) -------
// Monday, five o'clock, rain. The bottom of the Green Lift hangs from the old
// wet spot in the ceiling: ONE big leaf with ONE drop at its tip. Grandma
// waters it with her headphones on (she can't hear Kit: Peanut's toot code,
// D8/D9, S28–S30), gives everybody a job for Grandpa's party (S31, J1–J4),
// then Peanut stands UNDER the leaf with Grandpa and the capsule, Seven climbs
// ON it, and ONE drop makes Grandpa big again (F1); the present, page seven,
// NO MORE WATER! (F2a, F2b, F3) and the kitchen after the end. Every change is
// gated by `c4Started`, so chapters 1–3 play as before; this block keeps all
// of it together: the layers (`c4Layers`), the hotspots and their per-member
// table (`C4_HOTSPOTS`, `withC4`), the scenes, the turns and the ambients,
// and the hooks `c4.ts` calls (`c4Hooks.enter.kitchen`, `stageKitchen`,
// `wandaEntrance.kitchen`).

const inC4 = () => !!engine.state && c4(engine.state);
const inC5 = () => c5(engine.state);
const f4 = (s: GameState, k: string) => !!s.getFlag(k);

/** Seven's spot at the leaf's foot: the end of every climb, and his parking spot (§2.6). */
const LEAF_FOOT = P(645, 440);
/** Seven ON the leaf (his feet). Never a stored position: every climb ends at `LEAF_FOOT`. */
const LEAF_SEAT = P(690, 104);
/** The pipe's top, where Seven steps over onto the leaf. */
const PIPE_TOP = P(656, 116);
/** Where the Green Lift lets Seven out: the shoot's top, at the ceiling. */
const SHOOT_START = P(679, 30);
/** Grandma under the leaf, her watering can held up (before she knows). */
const GRANDMA_UNDER = P(700, 370);
/** Where Peanut stops while Grandma stands under the leaf (outside its 36 px,
 *  and right of the party box, which would hide him). */
const BESIDE_GRANDMA = P(664, 402);
/**
 * Where a member talks to Grandma (or looks at her can) while she stands
 * under the leaf (not `BESIDE_GRANDMA`, whose line is the leaf's): the
 * animals to the right of the party box, clear of it; Kit, who would hide
 * the can there, in front of the box (its baseline is 406).
 */
const GRANDMA_TALK = P(664, 414);
const GRANDMA_TALK_KIT = P(624, 412);
const grandmaTalkSpot = (): Vec2 => (engine.state?.activeChar === KIT ? GRANDMA_TALK_KIT : GRANDMA_TALK);
/** Big Grandpa in front of the table (after F1), and in his armchair (after the end). */
const BIG_GRANDPA = P(760, 426);
const GRANDPA_SEAT = P(965, 370);
/** Where F1's big Grandpa appears (in the third puff), under the leaf. */
const PUFF_AT = P(690, 374);
const CHAIR_SPOT = P(960, 372);
/** Chapter 4: right of Grandpa's chair, for the things behind it: their own
 *  spots are hidden by the chair, and in front of it Kit would cover Grandpa. */
const BY_GCHAIR = P(1040, 372);
const BEHIND_GCHAIR = new Set(['grandmachair', 'sampler', 'trophy']);
const BOX_SPOT = P(600, 410);
/** Peanut at the box: beside it, so that it stays free for Seven, whose job it is (and not under the leaf). */
const BOX_SPOT_PEANUT = P(680, 412);
/** Kit lays the table from its front. */
const TABLE_LAY = P(726, 432);
/** The banister slide (S27): Peanut's feet at the handrail's top, at the newel, and down on the floor. */
const SLIDE_TOP = P(40, 150);
const SLIDE_NEWEL = P(156, 252);
const SLIDE_END = P(240, 400);
/** The drop layer's anchor (origin (0.5, 0.2) of `DROP_BOX`): where it hangs. */
const DROP_HANG = P(DROP_BOX.x + DROP_BOX.w / 2, DROP_BOX.y + DROP_BOX.h * 0.2);

/** Each member's own job (step 15): after it, that member's exits refuse until the end. */
const OWN_JOB: Record<string, string> = { player: 'c4Table', peanut: 'c4Chair', numberseven: 'c4Napkins' };

// The staging state of a visit (not saved; reset on every entry).
/** The scene a toot dialog asked for once it closes (S28 after D8, S29 after D9). */
let tootNext: 'S28' | 'S29' | null = null;
/** D9: the question Grandma asks now (0–4), and whether the dialog should close. */
let tootQ = 0;
let tootEnd = false;
/** UL: Peanut stood under the leaf at the last poll (once per arrival), and where he stood. */
let underWas = false;
let peanutLast: Vec2 | null = null;
/** Peanut's line beside Grandma (before she knows): said once per arrival there. */
let besideWas = false;
/** The fallen drop forms again at this game time (the rain). */
let dropBackAt = 0;
/** J1: Kit still carries the plates (`c4Table` is set, but the table is laid only when she is there). */
let platesInHand = false;

const KITCHEN_ENTRY_STAIRS = P(130, 410);

// ---- shared chapter-4 lines (each English line once, with its one German) -------------------

const L4 = {
  partyKit: t("Not now! Grandpa's party!", 'Jetzt nicht! Opas Party!'),
  partyPeanut: t('Toot! (Not now! The party!)', 'Töröö! (Jetzt nicht! Die Party!)'),
  partySeven: t('Squeak! (Not now! The party!)', 'Piep! (Jetzt nicht! Die Party!)'),
  // The front door after the end: the way on is the stairs (chapter 5).
  bedKit: t("Not now. It's late. To bed! Up the stairs!", 'Jetzt nicht. Es ist spät. Ab ins Bett! Die Treppe hoch!'),
  bedPeanut: t("Toot. (It's late. The bed is up the stairs!)", 'Töröö. (Es ist spät. Das Bett ist die Treppe hoch!)'),
  bedSeven: t("Squeak. (It's late. The bed is up the stairs!)", 'Piep. (Es ist spät. Das Bett ist die Treppe hoch!)'),
  tooHighPeanut: t("Toot! (Too high! … I can stand UNDER it.)", 'Töröö! (Zu hoch! … Ich kann mich DRUNTER stellen.)'),
  roomPeanut: t('Toot. (Big kitchen. Small me.)', 'Töröö. (Große Küche. Kleiner Elefant.)'),
  roomSeven: t('Squeak! (A kitchen! Crumbs everywhere!)', 'Piep! (Eine Küche! Überall Krümel!)'),
  platesPeanut: t('Toot. (Plates? No hands! KIT can!)', 'Töröö. (Teller? Keine Hände! KIT kann das!)'),
  platesSeven: t('Squeak! (Plates? TOO heavy! Kit!)', 'Piep! (Teller? ZU schwer! Kit!)'),
  napkinsPeanut: t("Toot. (Napkins. The mouse's job.)", 'Töröö. (Servietten. Die Aufgabe der Maus.)'),
  cheeseSigh: t('Squeak! (Cheese! … Not mine. Sigh.)', 'Piep! (Käse! … Nicht meiner. Seufz.)'),
  underSeven: t("Squeak? (UNDER? No: ON the leaf! UP the pipe!)", 'Piep? (DRUNTER? Nein: AUF das Blatt! Das Rohr HOCH!)'),
  besideGrandma: t('Toot? (Grandma is UNDER it. With WATER!)', 'Töröö? (Oma ist DRUNTER. Mit WASSER!)'),
  wipeFeet: t('Seven! Wipe your feet! … All FOUR, please!', 'Sieben! Füße abtreten! … Alle VIER, bitte!'),
  achoo: t('ACHOO!', 'HATSCHI!'),
  oops: t('… Oops.', '… Ups.'),
  tbcCard: t('TO BE CONTINUED…', 'FORTSETZUNG FOLGT …'),
};

// ---- small staging helpers ---------------------------------------------------------------------

/** The top of an actor's drawing (its head, or a rider's hat): where a drop lands. */
function topOf(ctx: ScriptContext, id: string): number {
  const a = ctx.actor(id);
  return a.y - (a.sprite.displayHeight - (a.def.headroom ?? 0) * a.sprite.scaleY);
}

/**
 * Hold an actor's look (its texture set and stance) as it is now, while a
 * scene has already set the flags that change it ("Sets first", §6.0): the
 * look changes when the scene's row says so, by calling the returned release
 * (then repaint). Staging only: the registry's def is put back.
 */
function holdLook(ctx: ScriptContext, id: string): () => void {
  if (!hasActor(ctx, id)) return () => {};
  const a = ctx.actor(id);
  const real = a.def;
  const set = real.textureSet;
  const stance = real.stance?.(ctx.state);
  a.def = Object.create(real, { textureSet: { value: set }, stance: { value: () => stance } });
  return () => {
    a.def = real;
  };
}

/** A staging layer at (x, y), shown. */
function stage4(ctx: ScriptContext, id: string, x: number, y: number) {
  return ctx.layerObj(id).setPosition(x, y).setAlpha(1).setAngle(0).setScale(1);
}

/** Tiny Grandpa's line from Peanut's back while the flags already say he is big (F1 rows 4–7). */
async function riderSay(ctx: ScriptContext, line: string): Promise<void> {
  if (!memberHere(ctx.state, PEANUT) || !hasActor(ctx, PEANUT) || !hasActor(ctx, 'grandpavoice')) return;
  const v = ctx.actor('grandpavoice');
  ctx.place('grandpavoice', ctx.actor(PEANUT).x, topOf(ctx, PEANUT) + 120 * v.sprite.scaleY);
  try {
    await say4(ctx, 'grandpavoice', line);
  } finally {
    if (hasActor(ctx, 'grandpavoice')) ctx.place('grandpavoice', AWAY.x, AWAY.y);
  }
}

/** EVERYBODY says it (F2b, F3): the voice in the middle of the picture. */
async function everybodySay(ctx: ScriptContext, line: string): Promise<void> {
  if (!hasActor(ctx, 'everybody')) return;
  const v = ctx.scene.cameras.main.worldView;
  ctx.place('everybody', v.centerX, 300);
  try {
    await say4(ctx, 'everybody', line);
  } finally {
    if (hasActor(ctx, 'everybody')) ctx.place('everybody', AWAY.x, AWAY.y);
  }
}

/** Grandma's spot by state: under the leaf with her can, else at the table. */
function placeGrandma4(ctx: ScriptContext): void {
  if (!hasActor(ctx, 'grandma')) return;
  const s = ctx.state;
  if (!f4(s, 'c4GrandmaKnows')) ctx.place('grandma', GRANDMA_UNDER.x, GRANDMA_UNDER.y, 'left');
  else ctx.place('grandma', GRANDMA_CHAIR.x, GRANDMA_CHAIR.y, 'left');
}

/** F3's staging: Grandma holds her big can out under the leaf (whatever her pose but walking). */
let grandmaCanOut = false;

/** A frame texture of an actor set: `<set>-<view>-<pose>-<n>`. */
const FRAME_KEY = /-(side|front|back)-([a-z]+)-(\d+)$/;

/** Grandma's live actor while she holds her BIG watering can, seen from the side (`water` pose or stance); else null. */
function grandmaWithCan(ctx: ScriptContext | null): { g: Actor; pose: string; frame: number } | null {
  const g = engine.roomScene?.actors.get('grandma');
  if (!g || g.x <= -100 || !g.sprite.visible || !inC4()) return null;
  const m = FRAME_KEY.exec(g.sprite.texture.key);
  if (!m || m[1] !== 'side') return null;
  const stance = g.def.stance?.(ctx?.state ?? engine.state);
  if (m[2] !== 'water' && (m[2] === 'walk' || (stance !== 'water' && !grandmaCanOut))) return null;
  return { g, pose: m[2], frame: Number(m[3]) };
}

/**
 * Grandma's BIG watering can (§2.6): the kitchen draws it in front of her
 * (her own little can hides behind it) whenever she holds it, and moves,
 * mirrors and scales it with her; its spray only while her `water` pose
 * plays, frame by frame with it (while she talks she holds it still). Run
 * by an ambient every frame. Staging only: it follows her live actor, which
 * the flags place.
 */
function syncGrandmaCan(ctx: ScriptContext): void {
  const can = ctx.layerObj('gcan4');
  const sprays = [ctx.layerObj('gspray40'), ctx.layerObj('gspray41')];
  const w = grandmaWithCan(ctx);
  if (!w) {
    for (const o of [can, ...sprays]) if (o.alpha) o.setAlpha(0);
    return;
  }
  const { g } = w;
  const sc = g.sprite.scaleY / GCAN.scale;
  // The can is drawn facing left; her side frames face right, flipped when she faces left.
  const dir = g.sprite.flipX ? 1 : -1;
  for (const o of [can, ...sprays]) o.setOrigin(GCAN.fx / GCAN.w, GCAN.fy / GCAN.h).setPosition(g.x, g.y).setScale(dir * sc, sc).setDepth(g.y + 0.5);
  can.setAlpha(1);
  sprays.forEach((o, k) => o.setAlpha(w.pose === 'water' && w.frame % 2 === k ? 1 : 0));
}

/** Where Grandma's big can is drawn (room px, a point of `GCAN`'s frame from her feet), or null. */
function grandmaCanPoint(ctx: ScriptContext | null, p: { x: number; y: number }): Vec2 | null {
  const w = grandmaWithCan(ctx);
  if (!w) return null;
  const sc = w.g.sprite.scaleY / GCAN.scale;
  return P(w.g.x + (w.g.sprite.flipX ? 1 : -1) * p.x * sc, w.g.y + p.y * sc);
}

/** The `wateringcan` hotspot: the drawn can (spout and rose included), or nowhere. */
function grandmaCanRect(): Rect | null {
  const a = grandmaCanPoint(null, P(GCAN_HIT.x, GCAN_HIT.y));
  const b = grandmaCanPoint(null, P(GCAN_HIT.x + GCAN_HIT.w, GCAN_HIT.y + GCAN_HIT.h));
  return a && b ? R(Math.min(a.x, b.x), a.y, Math.abs(b.x - a.x), b.y - a.y) : null;
}

/** Big Grandpa's spot by state (after F1): in front of the table, or in his armchair after the end. */
function placeGrandpa4(ctx: ScriptContext): void {
  if (!hasActor(ctx, 'grandpa')) return;
  const s = ctx.state;
  if (!f4(s, 'c4Grown')) ctx.place('grandpa', AWAY.x, AWAY.y);
  else if (f4(s, 'chapter4Done')) ctx.place('grandpa', GRANDPA_SEAT.x, GRANDPA_SEAT.y, 'down');
  else ctx.place('grandpa', BIG_GRANDPA.x, BIG_GRANDPA.y, 'left');
}

/** Where a click on the leaf, the drop or the shiny spot walks to: under the leaf, or beside Grandma while she stands there. */
function underSpot(): Vec2 {
  return engine.state && !f4(engine.state, 'c4GrandmaKnows') ? BESIDE_GRANDMA : UNDER;
}

/** … and which way it faces: Peanut under the leaf looks away from the table (its left chair would hide his trunk). */
function underFacing(): Facing {
  const s = engine.state;
  return s && s.activeChar === PEANUT && f4(s, 'c4GrandmaKnows') ? 'left' : 'up';
}

/** A layer of the leaf's staging: the leaf and the drop pivot round their anchors. */
function resetLeaf4(ctx: ScriptContext): void {
  const leaf = ctx.layerObj('leaf4');
  leaf.setOrigin((SHOOT_JOINT.x - LEAF_BOX.x) / LEAF_BOX.w, (SHOOT_JOINT.y - LEAF_BOX.y) / LEAF_BOX.h).setPosition(SHOOT_JOINT.x, SHOOT_JOINT.y).setAngle(0).setScale(1);
  ctx.layerObj('drop4').setOrigin(0.5, 0.2).setPosition(DROP_HANG.x, DROP_HANG.y).setScale(1).setAngle(0).setAlpha(1);
  ctx.layerObj('shine4').setAlpha(1);
  c4Stage.dropFalling = false;
}

/**
 * The leaf bends under Seven, the drop wobbles (§6.31: 1.0 s). No wobble
 * while the drop is falling or down (it would fight the fall's tween, and
 * nobody sees it); the bend alone takes the same time then.
 */
async function bendLeaf(ctx: ScriptContext): Promise<void> {
  const leaf = ctx.layerObj('leaf4');
  const d = ctx.layerObj('drop4');
  void ctx.tween(leaf, { angle: 7, scaleY: 0.94, ease: 'Sine.easeOut' }, 400);
  if (c4Stage.dropFalling) return ctx.wait(1000);
  await ctx.tween(d, { scaleX: 1.25, scaleY: 0.82, y: DROP_HANG.y + 4 }, 250);
  await ctx.tween(d, { scaleX: 0.86, scaleY: 1.16 }, 250);
  await ctx.tween(d, { scaleX: 1, scaleY: 1, ease: 'Back.easeOut' }, 500);
}

/** The leaf springs back (Seven is off it). */
function unbendLeaf(ctx: ScriptContext): void {
  void ctx.tween(ctx.layerObj('leaf4'), { angle: 0, scaleY: 1, ease: 'Back.easeOut' }, 500, { skippable: false });
}

/** The drop falls onto `to` (plink) and forms again 5 s later (the `dropBack` ambient). */
async function dropFall(ctx: ScriptContext, to: Vec2): Promise<void> {
  const d = ctx.layerObj('drop4');
  // Whatever still moves it stops half-way (the twinkle, `dropBack`'s growing): the whole drop falls.
  ctx.scene.tweens.killTweensOf(d);
  d.setScale(1).setAlpha(1);
  c4Stage.dropFalling = true;
  dropBackAt = ctx.gameTime + 5000;
  await ctx.tween(d, { x: to.x, y: to.y, ease: 'Quad.easeIn' }, 450);
  d.setAlpha(0);
  ctx.layerObj('shine4').setAlpha(0);
  ctx.sfx('pickup');
  const sp = stage4(ctx, 'splash4', to.x - SPLASH_BOX.w / 2, to.y - SPLASH_BOX.h + 4);
  void ctx.tween(sp, { alpha: 0, y: sp.y - 6 }, 700, { skippable: false });
}

/** The drop forms again (a quick scale-up). */
function dropBack(ctx: ScriptContext): void {
  c4Stage.dropFalling = false;
  ctx.scene.tweens.killTweensOf(ctx.layerObj('drop4'));
  const d = ctx.layerObj('drop4').setPosition(DROP_HANG.x, DROP_HANG.y).setScale(0.15).setAlpha(1);
  void ctx.tween(d, { scaleX: 1, scaleY: 1, ease: 'Back.easeOut' }, 450, { skippable: false });
  void ctx.tween(ctx.layerObj('shine4'), { alpha: 1 }, 450, { skippable: false });
}


// ---- arrivals (from `arrival` only, §9.7): the stairs, the banister slide, the Green Lift ------

/** Down the stairs from the bedroom: Kit walks, Seven scurries (behind the banister). */
async function downStairs4(ctx: ScriptContext, id: string): Promise<void> {
  const a = ctx.actor(id);
  a.setPosition(STAIRS_TOP.x, STAIRS_TOP.y);
  ctx.face(id, 'right');
  await ctx.roomShown();
  void ctx.animate(id, 'walk');
  try {
    await ctx.tween(a.sprite, { x: STAIRS_SPOT.x, y: STAIRS_SPOT.y }, id === SEVEN ? 600 : 800);
  } finally {
    if (a.sprite.active) {
      a.setPosition(STAIRS_SPOT.x, STAIRS_SPOT.y);
      ctx.animate(id, null);
    }
  }
  await ctx.walkTo(id, KITCHEN_ENTRY_STAIRS.x + 20, KITCHEN_ENTRY_STAIRS.y - 10);
}

/** S27 (§6.23): Peanut slides down the banister (2.5 s); the first time with Grandpa, his four lines. */
async function banisterSlide(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  const p = ctx.actor(PEANUT);
  const ban = ctx.layerObj('banister');
  const depth = ban.depth;
  // On the handrail he is in front of it (his depth is his feet's y, above the banister's baseline).
  ban.setDepth(SLIDE_TOP.y - 40);
  p.setPosition(SLIDE_TOP.x, SLIDE_TOP.y);
  ctx.face(PEANUT, 'right');
  await ctx.roomShown();
  if (ctx.scene.anims.exists(`${p.def.textureSet}-slide-side`)) void ctx.animate(PEANUT, 'slide');
  try {
    await ctx.tween(p.sprite, { x: SLIDE_NEWEL.x, y: SLIDE_NEWEL.y, ease: 'Quad.easeIn' }, 1600);
    await ctx.tween(p.sprite, { x: SLIDE_END.x, y: SLIDE_END.y, ease: 'Quad.easeOut' }, 900);
  } finally {
    if (p.sprite.active) {
      p.setPosition(SLIDE_END.x, SLIDE_END.y);
      ctx.animate(PEANUT, null);
      ctx.face(PEANUT, 'right');
    }
    ban.setDepth(depth);
  }
  if (!grandpaRides(s)) return peanutSay4(ctx, t('Toot! (Wheee!)', 'Töröö! (Juhuuu!)'));
  await ctx.once('c4Slide', async () => {
    await grandpaSay(ctx, t('Wheee! … Again! AGAIN!', 'Juhuuu! … Nochmal! NOCHMAL!'));
    await grandpaSay(ctx, t('Look! The plant! In the KITCHEN!', 'Schau! Die Pflanze! In der KÜCHE!'));
    await grandpaSay(ctx, t('And ONE drop on the leaf. Perfect!', 'Und EIN Tropfen auf dem Blatt. Perfekt!'));
    await grandpaSay(ctx, t('Oh no! Grandma and her BIG watering can!', 'Oh nein! Oma und ihre GROSSE Gießkanne!'));
    await easy4(ctx);
  });
}

/** The Green Lift (§2.6): Seven slides down the shoot ON the leaf (3.5 s), then the climb's outcome. */
async function liftLanding(ctx: ScriptContext): Promise<void> {
  const a = ctx.actor(SEVEN);
  const row = climbRow(ctx);
  a.setPosition(SHOOT_START.x, SHOOT_START.y);
  ctx.face(SEVEN, 'right');
  await ctx.roomShown();
  const climbPose = poseExists(ctx, SEVEN, 'climb');
  if (climbPose) void ctx.animate(SEVEN, 'climb');
  try {
    await ctx.tween(a.sprite, { x: SHOOT_JOINT.x - 2, y: SHOOT_JOINT.y - 2, ease: 'Sine.easeIn' }, 1800);
    await ctx.tween(a.sprite, { x: LEAF_SEAT.x, y: LEAF_SEAT.y, ease: 'Sine.easeOut' }, 1700);
  } finally {
    if (a.sprite.active) {
      a.setPosition(LEAF_SEAT.x, LEAF_SEAT.y);
      if (climbPose) ctx.animate(SEVEN, null);
      ctx.face(SEVEN, 'right');
    }
  }
  // Unreachable today: with all three jobs done Seven can't leave the kitchen
  // (§6.30). A net should he ever arrive with row 5 due.
  if (row === 5) return f1(ctx, true);
  await leafOutcome(ctx, row === 1 ? 9 : row);
}

// ---- the climb (§6.31) ---------------------------------------------------------------------------

/** The first matching row of §6.31's table, decided at the click. */
function climbRow(ctx: ScriptContext): number {
  const s = ctx.state;
  if (holds(s, 'xxl', SEVEN)) return 1;
  if (f4(s, 'c4Grown')) return 2;
  if (!f4(s, 'c4GrandmaKnows')) return 3;
  const under = peanutUnderLeaf(ctx);
  if (under && holds(s, 'xxl', PEANUT)) return jobsDone(s) ? 5 : 4;
  if (under && grandpaRides(s)) return 6;
  if (under && !f4(s, 'c4GrandpaFound')) return 7;
  const k = memberHere(s, KIT) ? memberPos(ctx, KIT) : null;
  if (k && Math.hypot(k.x - UNDER.x, k.y - UNDER.y) <= 36) return 8;
  return 9;
}

/** Seven climbs the pipe from `PIPE_SPOT` (3.0 s) and walks out ON the leaf (0.5 s). */
async function climbUp(ctx: ScriptContext): Promise<void> {
  const a = ctx.actor(SEVEN);
  const climbPose = poseExists(ctx, SEVEN, 'climb');
  if (climbPose) void ctx.animate(SEVEN, 'climb');
  try {
    await ctx.tween(a.sprite, { x: PIPE_TOP.x, y: PIPE_TOP.y }, 3000);
    if (climbPose) ctx.animate(SEVEN, null);
    ctx.face(SEVEN, 'right');
    void ctx.animate(SEVEN, 'walk');
    await ctx.tween(a.sprite, { x: LEAF_SEAT.x, y: LEAF_SEAT.y }, 500);
  } finally {
    if (a.sprite.active) {
      a.setPosition(LEAF_SEAT.x, LEAF_SEAT.y);
      ctx.animate(SEVEN, null);
      ctx.face(SEVEN, 'right');
    }
  }
}

/** Seven climbs down to `LEAF_FOOT` (1.5 s): the end of every climb, Esc included. */
async function climbDown(ctx: ScriptContext): Promise<void> {
  if (!hasActor(ctx, SEVEN)) return;
  const a = ctx.actor(SEVEN);
  unbendLeaf(ctx);
  const climbPose = poseExists(ctx, SEVEN, 'climb');
  if (climbPose) void ctx.animate(SEVEN, 'climb');
  try {
    await ctx.tween(a.sprite, { x: PIPE_TOP.x, y: PIPE_TOP.y }, 300);
    await ctx.tween(a.sprite, { x: PIPE_SPOT.x - 10, y: 350 }, 900);
    await ctx.tween(a.sprite, { x: LEAF_FOOT.x, y: LEAF_FOOT.y }, 300);
  } finally {
    if (a.sprite.active) {
      a.setPosition(LEAF_FOOT.x, LEAF_FOOT.y);
      ctx.animate(SEVEN, null);
      ctx.face(SEVEN, 'right');
    }
  }
}

/** §6.31 row 1, §3: the capsule never goes up the pipe with Seven. */
const NO_PAWS = t('Squeak! (With a capsule? I need my paws!)', 'Piep! (Mit einer Kapsel? Ich brauche meine Pfoten!)');

/** Seven Uses (or walks to) the pipe or the leaf: the climb, by §6.31's first matching row. */
async function sevenClimb(ctx: ScriptContext): Promise<void> {
  const row = climbRow(ctx);
  if (row === 1) return sevenSay4(ctx, NO_PAWS);
  if (row === 5) return f1(ctx, false);
  await climbUp(ctx);
  await leafOutcome(ctx, row);
}

/** On the leaf: the bend, the row's outcome, and always down to `LEAF_FOOT`. */
async function leafOutcome(ctx: ScriptContext, row: number): Promise<void> {
  const s = ctx.state;
  try {
    await bendLeaf(ctx);
    if (c4Stage.dropFalling) dropBack(ctx);
    switch (row) {
      case 2:
        await sevenSay4(ctx, t('Squeak! (Nice view! … Down again.)', 'Piep! (Schöne Aussicht! … Wieder runter.)'));
        break;
      case 3: {
        // Into her BIG can's filler hole (by her head, if she isn't holding it up just now).
        const g = ctx.actor('grandma');
        await dropFall(ctx, grandmaCanPoint(ctx, P(GCAN_MOUTH[0], GCAN_MOUTH[1])) ?? P(g.x - 18, topOf(ctx, 'grandma') + 14));
        await say4(ctx, 'grandma', t('Oh! The plant is watering MY watering can! How sweet!', 'Oh! Die Pflanze gießt MEINE Gießkanne! Wie süß!'));
        break;
      }
      case 4:
        // Grandpa holds up a hand; the drop stays.
        await grandpaSay(ctx, t("STOP, Seven! Not yet! Grandma's party first!", 'STOPP, Sieben! Noch nicht! Erst Omas Party!'));
        break;
      case 6:
        await dropFall(ctx, P(ctx.actor(PEANUT).x, topOf(ctx, PEANUT) + 4));
        await grandpaSay(ctx, t('Ooh, cold! … Am I big? … No. No capsule!', 'Huch, kalt! … Bin ich groß? … Nein. Keine Kapsel!'));
        break;
      case 7:
        await dropFall(ctx, P(ctx.actor(PEANUT).x, topOf(ctx, PEANUT) + 4));
        await peanutSay4(ctx, t('Toot! (Cold! On my head!)', 'Töröö! (Kalt! Auf meinem Kopf!)'));
        break;
      case 8:
        await dropFall(ctx, P(ctx.actor(KIT).x, topOf(ctx, KIT) + 6));
        await kitSay(ctx, t('Cold! … On my head. Not on the capsule.', 'Kalt! … Auf meinem Kopf. Nicht auf der Kapsel.'));
        break;
      default:
        await dropFall(ctx, P(UNDER.x, UNDER.y + 8));
        if (grandpaRides(s) && memberHere(s, PEANUT)) await grandpaSay(ctx, t("The drop! … It's OK. A new drop is coming!", 'Der Tropfen! … Macht nichts. Ein neuer Tropfen kommt!'));
        else await sevenSay4(ctx, t('Squeak! (Oops! … A new drop is coming.)', 'Piep! (Hoppla! … Ein neuer Tropfen kommt.)'));
    }
  } finally {
    await climbDown(ctx);
  }
  // Rows 4, 6, 7: Peanut under the leaf has had his answer — UL does not follow.
  if (row === 4 || row === 6 || row === 7) underWas = true;
  if (row !== 2) await easy4(ctx);
}

// ---- F1: ONE drop (§6.30) -----------------------------------------------------------------------

/** F1: Seven ON the leaf, Peanut UNDER it with Grandpa and the capsule, all three jobs done. */
async function f1(ctx: ScriptContext, onLeaf: boolean): Promise<void> {
  const s = ctx.state;
  // Sets first: c4Grown, the capsule gone, Peanut's set plain `peanut` (shown at the first puff), `party`.
  const peanutLook = holdLook(ctx, PEANUT);
  ctx.setFlag('c4Grown');
  if (holds(s, 'xxl', PEANUT)) ctx.removeItem('xxl', PEANUT);
  if (hasActor(ctx, 'grandpa')) ctx.place('grandpa', AWAY.x, AWAY.y, 'left');
  engine.events.emit('party');
  const park = parkSpot('kitchen', PEANUT) ?? P(440, 436);
  void kitAside(ctx);
  // His trunk clear of the table's left chair.
  if (hasActor(ctx, PEANUT)) ctx.face(PEANUT, 'left');
  try {
    // 1–2. Up the pipe and out ON the leaf; the camera on the leaf, the table and the stairs' foot. The leaf bends.
    if (!onLeaf) await climbUp(ctx);
    await Promise.all([ctx.panCamera(690, undefined, 800), bendLeaf(ctx)]);
    if (c4Stage.dropFalling) dropBack(ctx);
    // 3–4.
    await peanutSay4(ctx, t('Toot?! (A MOUSE! On the leaf!)', 'Töröö?! (Eine MAUS! Auf dem Blatt!)'), 'panic');
    await riderSay(ctx, t('Stay, Peanut! Be brave!', 'Bleib, Peanut! Sei mutig!'));
    // 5. Plink on the capsule: PING.
    const capsule = hasActor(ctx, PEANUT) ? P(ctx.actor(PEANUT).x, topOf(ctx, PEANUT) + 6) : PUFF_AT;
    await dropFall(ctx, capsule);
    ctx.sfx('zap');
    const star = stage4(ctx, 'star4', capsule.x - STAR_BOX.w / 2, capsule.y - STAR_BOX.h / 2).setScale(0.4);
    await ctx.tween(star, { scaleX: 1.3, scaleY: 1.3, alpha: 0, ease: 'Quad.easeOut' }, 550);
    // 6–7.
    await riderSay(ctx, t('ONE drop! Perfect!', 'EIN Tropfen! Perfekt!'));
    await riderSay(ctx, t('Er… Peanut? RUN!', 'Äh … Peanut? LAUF!'));
    // 8. Peanut gallops out (panic) while three purple puffs go up: POP! POP! POP! In the third, big Grandpa.
    const run = moveMate(ctx, PEANUT, park, 'right', { ms: 1500, pose: 'panic' });
    for (let k = 0; k < 3; k++) {
      const id = `puff4${k}`;
      const pf = stage4(ctx, id, PUFF_AT.x - PUFF_BOX.w / 2 + (k - 1) * 14, PUFF_AT.y - PUFF_BOX.h + 10 - k * 10).setScale(0.3);
      ctx.sfx('open');
      void ctx.tween(pf, { scaleX: 1.15, scaleY: 1.15, ease: 'Back.easeOut' }, 400).then(() => ctx.tween(pf, { alpha: 0, y: pf.y - 30 }, 900, { skippable: false }));
      if (k === 0) {
        peanutLook();
        await ctx.repaint();
        engine.events.emit('party');
      }
      if (k === 2 && hasActor(ctx, 'grandpa')) {
        ctx.place('grandpa', PUFF_AT.x, PUFF_AT.y, 'left');
        // The hat flies while he says "Ta-daaa!"; then he holds it in his hand until row 12.
        if (poseExists(ctx, 'grandpa', 'tada')) void ctx.animate('grandpa', 'tada', { talk: 'tada' });
      }
      await ctx.wait(450);
    }
    await run;
    // 9–11. The finale's music; the bald gag's payoff.
    ctx.playMusic('c4-finale');
    await grandpaSay(ctx, t('Ta-daaa! Grandpa. Normal size!', 'Ta-daaa! Opa. Normalgröße!'));
    if (hasActor(ctx, 'grandpa') && poseExists(ctx, 'grandpa', 'bald')) void ctx.animate('grandpa', 'bald', { talk: 'bald' });
    await grandpaSay(ctx, t('… OK. A LITTLE bald. Ha ha!', '… Okay. Ein BISSCHEN Glatze. Ha ha!'));
    if (hasActor(ctx, 'grandpa')) ctx.face('grandpa', 'right');
    await say4(ctx, 'grandma', t('Welcome home, dear!', 'Willkommen zu Hause, Schätzchen!'));
    // 12. The hat back on, a step to the table; Seven hops down.
    if (hasActor(ctx, 'grandpa') && poseExists(ctx, 'grandpa', 'hat')) void ctx.animate('grandpa', 'hat', 500);
    await Promise.all([
      hasActor(ctx, 'grandpa') ? ctx.tween(ctx.actor('grandpa').sprite, { x: BIG_GRANDPA.x, y: BIG_GRANDPA.y }, 1000) : Promise.resolve(),
      climbDown(ctx),
    ]);
  } finally {
    peanutLook();
    for (const k of [0, 1, 2]) ctx.layerObj(`puff4${k}`).setAlpha(0);
    ctx.layerObj('star4').setAlpha(0);
    if (hasActor(ctx, 'grandpa')) ctx.animate('grandpa', null);
    placeGrandpa4(ctx);
    if (hasActor(ctx, SEVEN) && ctx.actor(SEVEN).y < 300) await climbDown(ctx);
    await ctx.repaint();
    engine.events.emit('party');
  }
  giveTurn(ctx, 'c4PresentCall');
}


// ---- the toot code: D8, S28, D9, S29, S30 (§5.5, §6.24, §6.25) ---------------------------------

const TOOT_YES = t('Toot! (Yes.)', 'Töröö! (Ja.)');
const TOOT_NO = t('Toot toot! (No.)', 'Töröö töröö! (Nein.)');
const TOOT_LATER = t('Toot. (Later.)', 'Töröö. (Später.)');
const OTHER_ONE = t('Peanut! The OTHER one!', 'Peanut! Das ANDERE!');

/** D9's five questions: the right answer, Grandma's reply to the wrong one (and Grandpa's, for the fourth). */
const TOOT_QS: { q: string; yes: boolean; wrong: string; grandpa?: string; look?: boolean }[] = [
  { q: t('Is it about Kit?', 'Geht es um Kit?'), yes: false, wrong: t('Kit! Is she hungry? I can make sandwiches!', 'Kit! Hat sie Hunger? Ich kann Brote machen!') },
  { q: t('Is it about… Grandpa?', 'Geht es um … Opa?'), yes: true, wrong: t('Not Grandpa? … The goldfish? Is Bubbles OK?', 'Nicht Opa? … Der Goldfisch? Geht es Bubbles gut?') },
  { q: t('Is Grandpa in India?', 'Ist Opa in Indien?'), yes: false, wrong: t('In India. I know, dear. Then why are you TOOTING?', 'In Indien. Ich weiß, Schätzchen. Warum TRÖTEST du dann?') },
  {
    q: t('Is he… HERE?', 'Ist er … HIER?'),
    yes: true,
    wrong: t('Not here. … Oh, I miss him.', 'Nicht hier. … Ach, ich vermisse ihn.'),
    grandpa: t("I'm HERE, love! … She can't hear me.", 'Ich bin HIER, Schatz! … Sie hört mich nicht.'),
  },
  { q: t('Is he… ON you?!', 'Ist er … AUF dir?!'), yes: true, wrong: t('Not ON you. UNDER you? … No. BEHIND you? … No.', 'Nicht AUF dir. UNTER dir? … Nein. HINTER dir? … Nein.'), look: true },
];

/** Peanut toots (the pose and the sound), `n` times. */
async function toots(ctx: ScriptContext, n: number): Promise<void> {
  for (let k = 0; k < n; k++) {
    ctx.sfx('toot');
    if (poseExists(ctx, PEANUT, 'toot')) await ctx.animate(PEANUT, 'toot', 350);
    else await ctx.wait(350);
  }
}

/** A nod (yes) or a shake (no) of an actor: a quick staging tween. */
async function nod(ctx: ScriptContext, id: string, yes: boolean): Promise<void> {
  const sp = ctx.actor(id).sprite;
  const x = sp.x;
  const y = sp.y;
  try {
    if (yes) {
      await ctx.tween(sp, { y: y + 4 }, 120);
      await ctx.tween(sp, { y }, 130);
    } else {
      await ctx.tween(sp, { x: x - 4 }, 90);
      await ctx.tween(sp, { x: x + 4 }, 110);
      await ctx.tween(sp, { x }, 90);
    }
  } finally {
    if (sp.active) sp.setPosition(x, y);
  }
}

/** One D8 choice: Peanut's toot and Grandma's guess (rows 1–2 of S28). */
function tootGuess(line: string, reply: string) {
  return {
    text: line,
    say: false,
    end: true,
    script: async (ctx: ScriptContext) => {
      await peanutSay4(ctx, line);
      await say4(ctx, 'grandma', reply);
      tootNext = 'S28';
    },
  };
}

/** A D9 answer: right — Grandma nods and asks the next question (the fifth YES: S29); wrong — her reply, Grandpa, the question again. */
async function tootAnswer(ctx: ScriptContext, yes: boolean): Promise<void> {
  await peanutSay4(ctx, yes ? TOOT_YES : TOOT_NO);
  const q = TOOT_QS[tootQ];
  if (q.yes === yes) {
    await nod(ctx, 'grandma', true);
    if (tootQ === TOOT_QS.length - 1) {
      tootNext = 'S29';
      tootEnd = true;
      return;
    }
    tootQ++;
    await say4(ctx, 'grandma', TOOT_QS[tootQ].q);
    return;
  }
  await say4(ctx, 'grandma', q.wrong);
  if (q.look) await grandmaLooks(ctx);
  if (q.grandpa) await grandpaSay(ctx, q.grandpa);
  await grandpaSay(ctx, OTHER_ONE);
  await say4(ctx, 'grandma', q.q);
}

/** Grandma bends and looks under and behind Peanut (1.0 s). */
async function grandmaLooks(ctx: ScriptContext): Promise<void> {
  const g = ctx.actor('grandma').sprite;
  const y = g.y;
  try {
    await ctx.tween(g, { angle: -12 }, 250);
    await ctx.tween(g, { angle: 12 }, 450);
    await ctx.tween(g, { angle: 0 }, 300);
  } finally {
    if (g.active) g.setAngle(0).setY(y);
  }
}

/** D8 and D9 (§5.5). */
const DIALOGS4: Record<string, DialogDef> = {
  c4Toot1: {
    id: 'c4Toot1',
    start: 'menu',
    nodes: {
      menu: {
        choices: [
          tootGuess(t('Toot! (Grandma! Grandpa is here!)', 'Töröö! (Oma! Opa ist da!)'), t('Toot? … You want TEA! Of course, dear!', 'Töröö? … Du willst TEE! Natürlich, Schätzchen!')),
          tootGuess(t('Toot toot! (Look! On my back!)', 'Töröö töröö! (Schau! Auf meinem Rücken!)'), t('Toot toot? A TRAIN! Choo choo!', 'Töröö töröö? Ein ZUG! Tschu-tschu!')),
          tootGuess(t('TOOOOOT! (GRANDMA! LOOK!)', 'TÖRÖÖÖÖÖ! (OMA! SCHAU!)'), t('Ooh! You want to DANCE! La la la!', 'Oh! Du willst TANZEN! La la la!')),
        ],
      },
    },
  },
  c4Toot2: {
    id: 'c4Toot2',
    start: 'q',
    nodes: {
      q: {
        choices: [
          {
            text: TOOT_YES,
            say: false,
            script: (ctx) => tootAnswer(ctx, true),
            get end() {
              return tootEnd;
            },
          },
          {
            text: TOOT_NO,
            say: false,
            script: (ctx) => tootAnswer(ctx, false),
            get end() {
              return tootEnd;
            },
          },
          { text: TOOT_LATER, say: false, end: true, script: (ctx) => peanutSay4(ctx, TOOT_LATER) },
        ],
      },
    },
  },
};

/** D9 from the question Grandma has just asked; the fifth YES runs S29. */
async function tootCode(ctx: ScriptContext): Promise<void> {
  tootEnd = false;
  tootNext = null;
  await ctx.dialog('c4Toot2');
  if (tootNext === 'S29') {
    tootNext = null;
    await grandmaSees(ctx);
  }
}

/** S28 rows 3–7 (§6.24), after D8's choice: the code. Then D9. */
async function theCode(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4CodeOn');
  await grandpaSay(ctx, t('No, Peanut! A CODE!', 'Nein, Peanut! Ein CODE!'));
  await grandpaSay(ctx, t('ONE toot: YES. TWO toots: NO.', 'EIN Töröö: JA. ZWEI Töröös: NEIN.'));
  await toots(ctx, 1);
  await nod(ctx, PEANUT, true);
  await toots(ctx, 2);
  await nod(ctx, PEANUT, false);
  await say4(ctx, 'grandma', t('ONE toot… TWO toots… YES and NO? A game! I LOVE games!', 'EIN Töröö … ZWEI Töröös … JA und NEIN? Ein Spiel! Ich LIEBE Spiele!'));
  tootQ = 0;
  await say4(ctx, 'grandma', TOOT_QS[0].q);
  await tootCode(ctx);
}

/** S29 (§6.25) rows 2–6, after the fifth `Toot! (Yes.)`: Grandma sees Grandpa. Ends with the turn `c4Reunion`. */
async function grandmaSees(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4GrandmaSaw');
  // 2. The headphones into her cardigan pocket, the glasses out of her bun.
  await ctx.wait(700);
  await ctx.repaint();
  await ctx.wait(800);
  await say4(ctx, 'grandma', t("GRANDPA?! You're TINY!", 'OPA?! Du bist WINZIG!'));
  await grandpaSay(ctx, t("Hello, love! I'm your present, too!", 'Hallo, Schatz! Ich bin auch dein Geschenk!'));
  await say4(ctx, 'grandma', t("You're as small as a mouse!", 'Du bist so klein wie eine Maus!'));
  await peanutSay4(ctx, t('Toot?! (A MOUSE?! Where?!)', 'Töröö?! (Eine MAUS?! Wo?!)'), 'panic');
  giveTurn(ctx, 'c4Reunion');
}

/** S30 (§6.25): Grandma steps aside — the rest of `c4Reunion`. Ends with the turn `c4JobsCall`. */
async function grandmaAside(ctx: ScriptContext): Promise<void> {
  const look = holdLook(ctx, 'grandma');
  ctx.setFlag('c4GrandmaKnows');
  try {
    await grandpaSay(ctx, t('We need ONE drop. From that leaf!', 'Wir brauchen EINEN Tropfen. Von dem Blatt da!'));
    await say4(ctx, 'grandma', t('ONE drop? Not my watering can?', 'EINEN Tropfen? Nicht meine Gießkanne?'));
    await grandpaSay(ctx, t('NO! Just ONE!', 'NEIN! Nur EINEN!'));
    await say4(ctx, 'grandma', t('But first: a party! Grandpa is HOME!', 'Aber zuerst: eine Party! Opa ist ZU HAUSE!'));
    look();
    await ctx.repaint();
    await grandmaDash(ctx, GRANDMA_CHAIR.x, GRANDMA_CHAIR.y);
  } finally {
    look();
    if (hasActor(ctx, 'grandma')) placeGrandma4(ctx);
    await ctx.repaint();
  }
  giveTurn(ctx, 'c4JobsCall');
}

/** Peanut talks to Grandma (§2.6): D8 the first time, then D9; after she knows, her pat on the head. */
async function peanutTalksToGrandma(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (f4(s, 'c4GrandmaSaw')) {
    await say4(ctx, 'grandma', t('Good boy, Peanut! My very small elephant!', 'Braver Junge, Peanut! Mein sehr kleiner Elefant!'));
    await peanutSay4(ctx, t("Toot! (HEY! I'm a MEDIUM small elephant!)", 'Töröö! (HEY! Ich bin ein MITTELkleiner Elefant!)'));
    return;
  }
  if (!grandpaRides(s)) {
    await peanutSay4(ctx, t('Toot!', 'Töröö!'));
    await say4(ctx, 'grandma', t('La la la… Oh! Hello, Peanut!', 'La la la … Oh! Hallo, Peanut!'));
    return;
  }
  // Kit often still stands where she talked to Grandma: out of Peanut's picture.
  const k = memberHere(s, KIT) ? memberPos(ctx, KIT) : null;
  if (k && Math.hypot(k.x - GRANDMA_TALK.x, k.y - GRANDMA_TALK.y) < 90) void kitHome(ctx);
  if (!f4(s, 'c4CodeOn')) {
    tootNext = null;
    await ctx.dialog('c4Toot1');
    if (tootNext === 'S28') {
      tootNext = null;
      await theCode(ctx);
    }
    return;
  }
  // The code is known: D9 again, always from question 1.
  tootQ = 0;
  await say4(ctx, 'grandma', TOOT_QS[0].q);
  await tootCode(ctx);
}

// ---- Grandma's jobs: S31, J1–J4 (§6.26, §6.27) ---------------------------------------------------

/**
 * The kitchen's `stageKitchen` (§6.0): speakers outside x 340–940 walk to
 * their parking spots. The scene goes on at once; the promise ends with the
 * walks, for a scene that needs them standing (a close-up, its end).
 */
function stageKitchen(ctx: ScriptContext, speakers: string[]): Promise<void> {
  const walks: Promise<unknown>[] = [];
  for (const id of speakers) {
    if (!hasActor(ctx, id)) continue;
    const a = ctx.actor(id);
    if (a.x <= -100 || (a.x >= 340 && a.x <= 940)) continue;
    if (id === 'wanda') {
      walks.push(ctx.walkTo('wanda', WANDA_KITCHEN.x, WANDA_KITCHEN.y).then(() => hasActor(ctx, 'wanda') && ctx.face('wanda', 'right')));
      continue;
    }
    const spot = parkSpot('kitchen', id);
    if (spot && memberHere(ctx.state, id)) walks.push(moveMate(ctx, id, spot, 'right'));
  }
  return Promise.all(walks).then(() => undefined);
}

/** Kit walks to her parking spot. */
const kitHome = (ctx: ScriptContext, facing: Facing = 'right'): Promise<void> => moveMate(ctx, KIT, parkSpot('kitchen', KIT) ?? P(525, 425), facing);

/**
 * The finale's picture (F1–F3): Kit stands in front of the leaf, the table,
 * big Grandpa and Grandma when the player has walked her there: home with
 * her. Never awaited by F1 (its 42.9 s are the chapter's longest).
 */
function kitAside(ctx: ScriptContext): Promise<void> {
  const k = memberHere(ctx.state, KIT) ? memberPos(ctx, KIT) : null;
  return k && k.x > 620 && k.x <= 940 ? kitHome(ctx) : Promise.resolve();
}

/** The staging of F2a and F3: Kit and Peanut in the picture (`stageKitchen`), Kit not in front of it. */
const stageFinale = (ctx: ScriptContext): Promise<unknown> => Promise.all([stageKitchen(ctx, [KIT, PEANUT]), kitAside(ctx)]);

/** S31 (§6.26): Grandma's jobs — the rest of `c4JobsCall` with `c4MatchWon`. */
async function grandmasJobs(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4Jobs');
  await ctx.repaint();
  await say4(ctx, 'grandma', t('Kit, the table, please!', 'Kit, den Tisch, bitte!'));
  await say4(ctx, 'grandma', t("Peanut, blow the dust off Grandpa's chair!", 'Peanut, puste den Staub von Opas Sessel!'));
  await say4(ctx, 'grandma', t('Seven, the napkins… not the CHEESE, Seven!', 'Sieben, die Servietten … nicht den KÄSE, Sieben!'));
  c4Toast(ctx, t("Grandma's jobs: Kit – the table. Peanut – the chair. Seven – the napkins.", 'Omas Aufgaben: Kit – der Tisch. Peanut – der Sessel. Sieben – die Servietten.'));
}

/** J4 (§6.27), after whichever job is the third. */
async function everybodyHere(ctx: ScriptContext): Promise<void> {
  if (!jobsDone(ctx.state)) return;
  const staged = stageKitchen(ctx, [PEANUT]);
  await say4(ctx, 'grandma', t('Everybody is here! Now: the drop!', 'Alle sind da! Jetzt: der Tropfen!'));
  if (holds(ctx.state, 'xxl', PEANUT)) await grandpaSay(ctx, t('Peanut, UNDER the leaf! Seven, ON the leaf!', 'Peanut, UNTER das Blatt! Sieben, AUF das Blatt!'));
  else await grandpaSay(ctx, t('My capsule, please! Then: UNDER and ON!', 'Meine Kapsel, bitte! Dann: UNTER und AUF!'));
  // Peanut's way to his spot may pass under the leaf: control (and `underLeafPoll`) only once he stands there.
  await staged;
  await easy4(ctx);
}

/** J1 (§6.27): Kit lays the table. */
async function kitsJob(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  ctx.setFlag('c4Table');
  platesInHand = true;
  stageKitchen(ctx, [PEANUT]);
  // 2. She carries the stack to the table (on her head) and lays it.
  await ctx.repaint();
  const carry = ctx.layerObj('carry4').setAlpha(1);
  let walking = true;
  const walk = ctx.walkTo(KIT, TABLE_LAY.x, TABLE_LAY.y).then(() => (walking = false));
  try {
    while (walking && carry.active && hasActor(ctx, KIT)) {
      const k = ctx.actor(KIT);
      carry.setPosition(k.x - PLATES_BOX.w / 2 + (k.facing === 'left' ? -10 : 10), k.y - 150 * k.sprite.scaleY);
      await pause(ctx, 30);
    }
    await walk;
  } finally {
    carry.setAlpha(0);
    platesInHand = false;
  }
  ctx.face(KIT, 'up');
  await ctx.repaint();
  await ctx.wait(300);
  await kitSay(ctx, t('Plates. Cups. And a VERY small cup!', 'Teller. Tassen. Und eine SEHR kleine Tasse!'));
  // 4. The answer; meanwhile she goes back to her spot, out of the finale's picture.
  const home = kitHome(ctx);
  if (grandpaRides(s) && memberHere(s, PEANUT)) await grandpaSay(ctx, t('Not for long!', 'Nicht mehr lange!'));
  else await say4(ctx, 'grandma', t('For Grandpa. For now!', 'Für Opa. Erst mal!'));
  await home;
  await everybodyHere(ctx);
}

/** J2 (§6.27): Peanut blows the dust off Grandpa's chair. */
async function peanutsJob(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4Chair');
  await peanutSay4(ctx, t('Toot! (One, two, three…)', 'Töröö! (Eins, zwei, drei …)'));
  // 2. A deep breath.
  const p = ctx.actor(PEANUT).sprite;
  const sx = p.scaleX;
  const sy = p.scaleY;
  try {
    await ctx.tween(p, { scaleX: sx * 1.14, scaleY: sy * 1.1, ease: 'Sine.easeIn' }, 900);
  } finally {
    if (p.active) p.setScale(sx, sy);
  }
  await peanutSay4(ctx, t('A-a-a-TOOT! (Dust!)', 'Ha-ha-ha-TÖRÖÖ! (Staub!)'), 'sneeze');
  // 4. A grey cloud: the chair is clean; the cloud drifts to Grandma.
  ctx.sfx('toot');
  const cloud = stage4(ctx, 'cloud4', GCHAIR_BOX.x - 6, GCHAIR_BOX.y + 10).setScale(0.6);
  await ctx.repaint();
  const g = hasActor(ctx, 'grandma') ? ctx.actor('grandma') : null;
  await ctx.tween(cloud, { scaleX: 1, scaleY: 1, x: (g?.x ?? 880) - CLOUD_BOX.w / 2, y: (g ? topOf(ctx, 'grandma') : 260) - 10 }, 1000);
  void ctx.tween(cloud, { alpha: 0 }, 900, { skippable: false });
  await say4(ctx, 'grandma', L4.achoo);
  await peanutSay4(ctx, t('Toot! (Bless you!)', 'Töröö! (Gesundheit!)'));
  await say4(ctx, 'grandma', t('Thank you, Peanut. … I think.', 'Danke, Peanut. … Glaube ich.'));
  await everybodyHere(ctx);
}

/** J3 (§6.27): Seven's napkins — and the cheese. */
async function sevensJob(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4Napkins');
  await sevenSay4(ctx, t('Squeak! (Napkins… napkins… CHEESE!)', 'Piep! (Servietten … Servietten … KÄSE!)'));
  await say4(ctx, 'grandma', t('Not the CHEESE, Seven! … Oh, all right. ONE piece.', 'Nicht den KÄSE, Sieben! … Na gut. EIN Stück.'));
  // 3. He rolls a WHOLE round cheese out of the box, bigger than himself.
  const ch = ctx.layerObj('cheese4');
  const half = CHEESE_BOX.w / 2;
  ch.setOrigin(0.5).setPosition(620, 360).setAlpha(1).setAngle(0).setScale(0.5);
  const sv = ctx.actor(SEVEN);
  try {
    await ctx.tween(ch, { x: sv.x - 40, y: 410 - half + 4, scaleX: 1, scaleY: 1, angle: -540, ease: 'Quad.easeOut' }, 1100);
    ctx.face(SEVEN, 'left');
    await sevenSay4(ctx, t('Squeak! (ONE piece!)', 'Piep! (EIN Stück!)'));
    await say4(ctx, 'grandma', t('… Yes. That IS one piece.', '… Ja. Das IST ein Stück.'));
    // 6. The cheese back into the box; the napkins to the table, folded into little hats.
    await ctx.tween(ch, { x: 620, y: 360, scaleX: 0.5, scaleY: 0.5, angle: 0, ease: 'Quad.easeIn' }, 450);
  } finally {
    ch.setAlpha(0);
  }
  await ctx.repaint();
  // Seven goes back to the leaf's foot while J4 is said (when this was the
  // third job), so the stretch J3 + J4 keeps under 45 s (§6.32).
  const back = (async () => {
    await ctx.walkTo(SEVEN, 690, 432);
    await ctx.walkTo(SEVEN, LEAF_FOOT.x, LEAF_FOOT.y);
    ctx.face(SEVEN, 'right');
  })();
  try {
    await everybodyHere(ctx);
  } finally {
    await back;
  }
}

// ---- S32: big bald (§6.28), UL: under the leaf (§6.29) -----------------------------------------

/** S32, once (`once:wordBald`). */
async function bigBald(ctx: ScriptContext): Promise<void> {
  stageKitchen(ctx, [KIT, PEANUT, 'wanda']);
  await say4(ctx, 'wanda', t('Kit! Is your grandpa bald big?', 'Kit! Ist dein Opa bald groß?'));
  await grandpaSay(ctx, t("BALD?! … I've got a HAT!", 'GLATZE?! … Ich hab einen HUT!'));
  await kitSay(ctx, t('In English, "bald" means NO HAIR, Wanda.', 'Auf Englisch heißt „bald“: KEINE HAARE, Wanda.'));
  await say4(ctx, 'wanda', t('Oh. Sorry, Grandpa!', 'Oh. Entschuldigung, Opa!'));
}

/** UL (§6.29): Peanut has arrived under the leaf with Grandpa. */
async function underTheLeaf(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4UnderLeaf');
  ctx.face(PEANUT, 'left');
  if (holds(ctx.state, 'xxl', PEANUT)) await grandpaSay(ctx, t('Now we need… somebody ON the leaf!', 'Jetzt brauchen wir … jemanden AUF dem Blatt!'));
  else await grandpaSay(ctx, t('Good! But where is my capsule?', 'Gut! Aber wo ist meine Kapsel?'));
  await easy4(ctx);
}


// ---- F2a, F2b, F3 (§6.30) --------------------------------------------------------------------------

/** Big Grandpa holds the present up, its cover to us (from the side it is edge-on), while he talks, too. */
function holdPresent(ctx: ScriptContext): void {
  if (!hasActor(ctx, 'grandpa') || !poseExists(ctx, 'grandpa', 'present')) return;
  ctx.face('grandpa', 'down');
  void ctx.animate('grandpa', 'present', { talk: 'present' });
}

/** F2a: the present — the rest of `c4PresentCall`. Ends with the turn `c4Book`. */
async function thePresent(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  ctx.setFlag('c4Present');
  void stageFinale(ctx);
  await grandpaSay(ctx, t('First: YOUR taxi money, Peanut!', 'Erst mal: DEIN Taxigeld, Peanut!'));
  // 3. A whole bag of peanuts, from Grandpa's hand to Peanut.
  if (memberHere(s, PEANUT) && hasActor(ctx, PEANUT) && hasActor(ctx, 'grandpa')) {
    const g = ctx.actor('grandpa');
    const p = ctx.actor(PEANUT);
    const bag = stage4(ctx, 'bag4', g.x - 40, g.y - 120);
    try {
      await ctx.tween(bag, { x: p.x - BAG_BOX.w / 2, y: topOf(ctx, PEANUT) - 6, ease: 'Sine.easeInOut' }, 700);
      await ctx.tween(bag, { alpha: 0 }, 300);
    } finally {
      bag.setAlpha(0);
    }
    await peanutSay4(ctx, t('Toot! (Yum! … The BEST taxi!)', 'Töröö! (Lecker! … Das BESTE Taxi!)'));
  }
  await grandpaSay(ctx, t('And now: your present, Kit!', 'Und jetzt: dein Geschenk, Kit!'));
  // 6. He holds up a book: a grey cover with a gold elephant.
  holdPresent(ctx);
  await ctx.wait(1000);
  await kitSay(ctx, t('English for… ELEPHANTS?', 'Englisch für … ELEFANTEN?'));
  giveTurn(ctx, 'c4Book');
}

/** Page seven's close-up: the camera's zoom. */
const CLOSE_ZOOM = 2;
/** The open book on the floor at Peanut's feet: squashed to lie flat (its height, of `BOOK_BOX`). */
const BOOK_FLAT = 0.5;
/** The open book's bottom edge: at `CLOSE_ZOOM` the whole page is in the picture, clear of its bottom edge. */
const BOOK_BOTTOM = 421;
/** Where Peanut reads: free of the table, right behind the open book. */
const PAGE_SPOT = P(440, BOOK_BOTTOM - BOOK_BOX.h * BOOK_FLAT - 4);

/**
 * The camera's scroll at `zoom` for a view on the floor at `PAGE_SPOT`,
 * inside the room: Peanut, the book and the line above his head all in the
 * picture. The scroll is the camera's (unzoomed) one: its world view is it
 * plus half of what the zoom takes away.
 */
function closeUpScroll(ctx: ScriptContext, zoom: number): Vec2 {
  const cam = ctx.scene.cameras.main;
  const vw = cam.width / zoom;
  const vh = cam.height / zoom;
  const vx = Math.max(0, Math.min(KI.w - vw, PAGE_SPOT.x - vw / 2));
  return P(vx - (cam.width - vw) / 2, KI.h - vh - (cam.height - vh) / 2);
}

/**
 * F2b's close-up on the book at Peanut's feet: zoom and scroll in one tween,
 * so the room's camera bounds (kept on) never hold the view at the top of the
 * room — a pan computed at zoom 1 can't go down at all. The camera is taken
 * off the player first (a pan to where it is); the scene's end gives it back.
 */
async function closeUp(ctx: ScriptContext): Promise<void> {
  const cam = ctx.scene.cameras.main;
  await ctx.panCamera(cam.midPoint.x, cam.midPoint.y, 1);
  const to = closeUpScroll(ctx, CLOSE_ZOOM);
  await ctx.tween(cam, { zoom: CLOSE_ZOOM, scrollX: to.x, scrollY: to.y, ease: 'Sine.easeInOut' }, 900);
}

/** Back out of the close-up to 1:1, over the same spot (inside the room). */
async function closeUpEnd(ctx: ScriptContext): Promise<void> {
  const to = closeUpScroll(ctx, 1);
  await ctx.tween(ctx.scene.cameras.main, { zoom: 1, scrollX: to.x, scrollY: to.y, ease: 'Sine.easeInOut' }, 900);
}

/** F2b: page seven — the rest of `c4Book`. Ends with the turn `c4Hook`. */
async function pageSeven(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  ctx.setFlag('c4BookShown');
  // One picture, wherever the player has left them: Peanut on his spot, with
  // neither the table nor Kit or Seven in front of him and the book.
  const staged = Promise.all([
    moveMate(ctx, PEANUT, PAGE_SPOT, 'right'),
    kitHome(ctx, 'left'),
    moveMate(ctx, SEVEN, parkSpot('kitchen', SEVEN) ?? P(645, 440), 'left'),
  ]);
  holdPresent(ctx);
  await grandpaSay(ctx, t("It's for Peanut!", 'Es ist für Peanut!'));
  await grandpaSay(ctx, t('Peanut! Open your book at page seven!', 'Peanut! Öffne dein Buch auf Seite sieben!'));
  if (hasActor(ctx, 'grandpa')) {
    ctx.animate('grandpa', null);
    ctx.face('grandpa', 'left');
  }
  // The close-up is on Peanut's feet: he must stand on his spot first (§9.10.6).
  await staged;
  const p = memberHere(s, PEANUT) && hasActor(ctx, PEANUT);
  const book = ctx.layerObj('book4');
  try {
    // 4. The book at Peanut's feet; he turns the giant pages with his trunk. The camera on the book.
    if (p) ctx.face(PEANUT, 'down');
    const zoom = closeUp(ctx);
    book.setOrigin(0.5, 1).setPosition(PAGE_SPOT.x, BOOK_BOTTOM).setScale(0.85, 0.1).setAlpha(1);
    void ctx.tween(book, { scaleY: BOOK_FLAT, ease: 'Back.easeOut' }, 400);
    if (p && poseExists(ctx, PEANUT, 'sniff')) void ctx.animate(PEANUT, 'sniff', 1800);
    await zoom;
    for (let k = 0; k < 2; k++) {
      await ctx.tween(book, { scaleX: -0.85 }, 250);
      await ctx.tween(book, { scaleX: 0.85 }, 250);
    }
    // 5. Page seven.
    c4Toast(ctx, t('Page seven: TOOT.', 'Seite sieben: TÖRÖÖ.'));
    await ctx.wait(3000);
    // 6. He reads it aloud, at full volume.
    ctx.sfx('toot');
    await peanutSay4(ctx, C4_LINES.TOOOOT, 'toot');
    // 7. The camera zooms back out; hair blows back, the napkin hats fly off the table.
    ctx.shake(500, 0.012);
    const hats = stage4(ctx, 'hatsfly4', KI.table.cx - HATSFLY_BOX.w / 2, KI.table.cy - 40);
    await ctx.repaint();
    void ctx.tween(hats, { y: hats.y - 120, x: hats.x + 60, angle: 25, alpha: 0, ease: 'Quad.easeOut' }, 1300, { skippable: false });
    await closeUpEnd(ctx);
    await ctx.followPlayer(400);
  } finally {
    book.setAlpha(0);
    ctx.scene.cameras.main.setZoom(1);
  }
  await peanutSay4(ctx, t('Toot! (I can READ! At ONE WEEK old!)', 'Töröö! (Ich kann LESEN! Mit EINER WOCHE!)'));
  await everybodySay(ctx, t('… Very good, Peanut.', '… Sehr gut, Peanut.'));
  giveTurn(ctx, 'c4Hook');
}

/** Everybody who is in the kitchen (but Grandpa) turns to `x`. */
function allTurnTo(ctx: ScriptContext, x: number): void {
  for (const id of [KIT, PEANUT, SEVEN, 'grandma', 'wanda']) {
    if (hasActor(ctx, id) && ctx.actor(id).x > -100 && (!ctx.state.party.includes(id) || memberHere(ctx.state, id))) ctx.face(id, ctx.actor(id).x < x ? 'right' : 'left');
  }
}

/** F3: NO MORE WATER! — the rest of `c4Hook`. Ends with control; the house stays playable. */
async function noMoreWater(ctx: ScriptContext): Promise<void> {
  const grandpaLook = holdLook(ctx, 'grandpa');
  ctx.setFlag('chapter4Done');
  void stageFinale(ctx);
  try {
    // 1–2. Grandma skates under the leaf with her can.
    await grandmaDash(ctx, GRANDMA_UNDER.x, GRANDMA_UNDER.y);
    allTurnTo(ctx, GRANDMA_UNDER.x); // from the book (`pageSeven`)
    ctx.face('grandma', 'left');
    grandmaCanOut = true;
    await say4(ctx, 'grandma', t('And now: the poor plant! So thirsty!', 'Und jetzt: die arme Pflanze! So durstig!'));
    // 3.
    await everybodySay(ctx, t('NO MORE WATER!', 'KEIN WASSER MEHR!'));
    // 4. Too late: SPLOSH.
    if (poseExists(ctx, 'grandma', 'water')) void ctx.animate('grandma', 'water', 1000);
    const sp = stage4(ctx, 'splosh4', SPLOSH_BOX.x, SPLOSH_BOX.y).setAlpha(0);
    ctx.sfx('thunder');
    void ctx.tween(sp, { alpha: 1 }, 200);
    if (!c4Stage.dropFalling) void dropFall(ctx, P(UNDER.x, UNDER.y + 8));
    void bendLeaf(ctx);
    await ctx.wait(1000);
    void ctx.tween(sp, { alpha: 0 }, 600, { skippable: false });
    unbendLeaf(ctx);
    // 5–7.
    await say4(ctx, 'grandma', L4.oops);
    grandmaCanOut = false;
    await grandpaSay(ctx, t('ONE drop: BIG. THREE drops: OH NO.', 'EIN Tropfen: GROSS. DREI Tropfen: OH NEIN.'));
    await kitSay(ctx, t('And a THOUSAND drops?', 'Und TAUSEND Tropfen?'));
    // 8. Creak: the tendril opens one big green eye; POP! a leaf out of the toaster; the vines grow.
    ctx.sfx('step');
    await ctx.repaint();
    const tl = ctx.layerObj('toastleaf4');
    tl.setY(TOASTLEAF_BOX.y + 30);
    ctx.sfx('open');
    void ctx.tween(tl, { y: TOASTLEAF_BOX.y, ease: 'Back.easeOut' }, 400);
    const v = ctx.layerObj('vines4').setAlpha(0);
    await ctx.tween(v, { alpha: 1 }, 1100);
    // 9–10. Everybody turns and looks at Grandpa.
    await everybodySay(ctx, t('OH NO.', 'OH NEIN.'));
    if (hasActor(ctx, 'grandpa')) allTurnTo(ctx, ctx.actor('grandpa').x);
    await grandpaSay(ctx, t('… All part of my plan?', '… Alles nach Plan?'));
    // 11. TO BE CONTINUED…; meanwhile Grandpa sits down in his clean armchair, Grandma at the table.
    const card = ctx.showTitle(L4.tbcCard, 6000);
    await ctx.wait(700);
    grandpaLook();
    placeGrandpa4(ctx);
    placeGrandma4(ctx);
    await ctx.repaint();
    await card;
  } finally {
    grandmaCanOut = false;
    grandpaLook();
    ctx.layerObj('splosh4').setAlpha(0);
    ctx.layerObj('vines4').setAlpha(1);
    ctx.layerObj('toastleaf4').setY(TOASTLEAF_BOX.y);
    placeGrandpa4(ctx);
    placeGrandma4(ctx);
    await ctx.repaint();
  }
}

// ---- exits (§2.6) ------------------------------------------------------------------------------------

/** The refusal of a member whose own job is done (step 15), before the end; else null. */
function partyRefusal(s: GameState): string | null {
  const id = s.activeChar;
  if (f4(s, 'chapter4Done') || !f4(s, OWN_JOB[id] ?? '')) return null;
  return id === PEANUT ? L4.partyPeanut : id === SEVEN ? L4.partySeven : L4.partyKit;
}

/** Up the stairs to the bedroom, for every member (the bedroom stages the arrival). */
async function stairsUp4(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  // After the end, whoever goes to bed: night, and chapter 5.
  if (f4(s, 'chapter4Done')) return startChapter5(ctx);
  const no = partyRefusal(s);
  if (no) return activeSays(ctx, no);
  const id = s.activeChar;
  wandaFollows(ctx, 'bedroom', STAIRS_SPOT);
  ctx.face(id, 'left');
  void ctx.animate(id, 'walk');
  await ctx.tween(ctx.player.sprite, { x: STAIRS_TOP.x, y: STAIRS_TOP.y }, id === SEVEN ? 700 : id === PEANUT ? 1100 : 900);
  ctx.animate(id, null);
  setArrival(id, 'stairs');
  await ctx.goToRoom('bedroom', 'door', { ownScene: true });
}

/** The front door: not now (Grandpa is tiny; it rains), the party, or — after the end — to be continued. */
async function frontDoor4(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  const id = s.activeChar;
  if (f4(s, 'chapter4Done')) return activeSays(ctx, id === PEANUT ? L4.bedPeanut : id === SEVEN ? L4.bedSeven : L4.bedKit);
  const no = partyRefusal(s);
  if (no) return activeSays(ctx, no);
  if (id === PEANUT) return activeSays(ctx, t('Toot. (Outside? In the RAIN?)', 'Töröö. (Raus? In den REGEN?)'));
  if (id === SEVEN) return activeSays(ctx, t('Squeak! (Rain! No, thank you.)', 'Piep! (Regen! Nein, danke.)'));
  // Kit may come down before she opens the parcel: nobody is tiny yet.
  if (!f4(s, 'c4ParcelOpen')) return void (await kitSay(ctx, t('Not now. The parcel!', 'Jetzt nicht. Das Paket!')));
  await kitSay(ctx, t('Not now. Grandpa is TINY!', 'Jetzt nicht. Opa ist WINZIG!'));
}

// ---- the hotspots and their table (§2.6) ---------------------------------------------------------

const asSeven = () => engine.state?.activeChar === SEVEN;
const asPeanut = () => engine.state?.activeChar === PEANUT;

const LEAF4: HotspotDef = {
  id: 'leaf4',
  name: t('leaf', 'Blatt'),
  rect: R(640, 55, 90, 65),
  get walkTo() {
    return asSeven() ? PIPE_SPOT : underSpot();
  },
  get facing() {
    return underFacing();
  },
  get defaultVerb() {
    return asSeven() ? ('use' as const) : undefined;
  },
};
const DROP4: HotspotDef = {
  id: 'drop4',
  name: t('drop', 'Tropfen'),
  rect: R(676, 108, 28, 26),
  get walkTo() {
    return asSeven() ? PIPE_SPOT : underSpot();
  },
  get facing() {
    return underFacing();
  },
  visible: () => !c4Stage.dropFalling,
};
const SHOOT4: HotspotDef = { id: 'shoot4', name: t('green shoot', 'grüne Ranke'), rect: R(660, 20, 40, 45), walkTo: PIPE_SPOT, facing: 'up' };
const PIPE4: HotspotDef = {
  id: 'pipe4',
  name: t('pipe', 'Rohr'),
  rect: R(644, 30, 22, 320),
  walkTo: PIPE_SPOT,
  facing: 'up',
  get defaultVerb() {
    return asSeven() ? ('use' as const) : undefined;
  },
};
const PLATES4: HotspotDef = {
  id: 'plates4',
  name: t('plates', 'Teller'),
  rect: R(PLATES_BOX.x, PLATES_BOX.y, PLATES_BOX.w, PLATES_BOX.h),
  walkTo: BOWL_SPOT,
  facing: 'up',
  visible: (s) => f4(s, 'c4Jobs') && !f4(s, 'c4Table'),
};
/** Hidden from `chapter4Done` on: Grandpa sits in it then, and his own hotspot covers it. */
const GCHAIR: HotspotDef = { id: 'gchair', name: t("Grandpa's chair", 'Opas Sessel'), rect: R(920, 270, 90, 95), walkTo: CHAIR_SPOT, facing: 'up', visible: (s) => !f4(s, 'chapter4Done') };
const PARTYBOX: HotspotDef = {
  id: 'partybox',
  name: t('party box', 'Partykiste'),
  rect: R(570, 360, 70, 45),
  get walkTo() {
    return asPeanut() ? BOX_SPOT_PEANUT : BOX_SPOT;
  },
  get facing(): Facing {
    return asPeanut() ? 'left' : 'up';
  },
};
const DROPSHINE: HotspotDef = {
  id: 'dropshine',
  name: t('shiny spot', 'glänzender Fleck'),
  rect: R(650, 356, 80, 40),
  // Seven beside it: the spot is Peanut's, whose click he would cover.
  get walkTo() {
    return asSeven() ? PIPE_SPOT : underSpot();
  },
  get facing() {
    return underFacing();
  },
  visible: () => !c4Stage.dropFalling,
  get defaultVerb() {
    return asSeven() ? ('use' as const) : undefined;
  },
};

/** Grandma's own rect (not actor-bound: her can is its own hotspot, above her body). */
function grandmaBounds(): Rect | null {
  const g = engine.roomScene?.actors.get('grandma');
  if (!g || g.x < -100) return null;
  const b = g.sprite.getBounds();
  return R(b.x, b.y, b.width, b.height);
}
const NOWHERE: Rect = R(-500, -500, 1, 1);
const GRANDMA4: HotspotDef = {
  id: 'grandma',
  name: t('Grandma', 'Oma'),
  get rect() {
    const b = grandmaBounds();
    return b ? R(b.x + b.w * 0.18, b.y + b.h * 0.12, b.w * 0.64, b.h * 0.88) : NOWHERE;
  },
  get walkTo() {
    const g = engine.roomScene?.actors.get('grandma');
    if (!g) return undefined;
    if (!f4(engine.state, 'c4GrandmaKnows')) return grandmaTalkSpot();
    return P(g.x - 70, Math.max(g.y, 420));
  },
  facing: 'right',
  defaultVerb: 'talkto',
};
const WATERINGCAN4: HotspotDef = {
  id: 'wateringcan',
  name: t('watering can', 'Gießkanne'),
  get rect() {
    return grandmaCanRect() ?? NOWHERE;
  },
  get walkTo() {
    return grandmaTalkSpot();
  },
  facing: 'right',
  visible: (s) => !f4(s, 'c4GrandmaKnows'),
};
const GRANDPA4: HotspotDef = {
  id: 'grandpa',
  name: t('Grandpa', 'Opa'),
  actor: 'grandpa',
  visible: (s) => f4(s, 'c4Grown'),
  defaultVerb: 'talkto',
};
const TOASTLEAF4: HotspotDef = {
  id: 'toastleaf',
  name: t('leaf', 'Blatt'),
  rect: R(TOASTLEAF_BOX.x + 12, TOASTLEAF_BOX.y + 8, 34, 38),
  walkTo: P(770, 432),
  facing: 'up',
  visible: (s) => f4(s, 'chapter4Done'),
};

const LEAF_LOOK_KIT = t('A leaf! And ONE drop on it. ONE!', 'Ein Blatt! Und EIN Tropfen drauf. EINER!');
const GRANDMA_LOOK_KIT = t('Grandma. Headphones on. Glasses in her HAIR.', 'Oma. Kopfhörer auf. Brille in den HAAREN.');

/** Kit says a line (as a hotspot script). */
const kitLine = async (ctx: ScriptContext, line: string): Promise<void> => {
  await kitSay(ctx, line);
};

/** Peanut at the party box: before the jobs, while the napkins are the mouse's job (a wrong try ends with the easy line), and after them. */
async function peanutBox(ctx: ScriptContext, kind: 'look' | 'try'): Promise<void> {
  if (f4(ctx.state, 'c4Napkins')) return peanutSay4(ctx, t('Toot. (A cheese. And one hungry mouse.)', 'Töröö. (Ein Käse. Und eine hungrige Maus.)'));
  if (!f4(ctx.state, 'c4Jobs')) return peanutSay4(ctx, t('Toot? (A party? For who?)', 'Töröö? (Eine Party? Für wen?)'));
  if (kind === 'look') return peanutSay4(ctx, L4.napkinsPeanut);
  await wrong4(L4.napkinsPeanut, 15)(ctx);
}

/** Grandma has given the jobs, and Kit's is still to do. */
const kitsTurn = (s: GameState): boolean => f4(s, 'c4Jobs') && !f4(s, 'c4Table');

/** §2.6's table: every hotspot, per member. */
const C4_TABLE: C4Table = {
  '*': { peanut: { lookat: L4.roomPeanut }, numberseven: { lookat: L4.roomSeven } },
  window: {
    player: { lookat: t('Rain, rain, rain. No garden today.', 'Regen, Regen, Regen. Heute kein Garten.') },
    peanut: { lookat: (ctx) => peanutWater(ctx, 'look') },
    numberseven: { lookat: (ctx) => sevenWater(ctx) },
  },
  calendar: { player: { lookat: t('Monday. No talk today. Phew!', 'Montag. Heute kein Vortrag. Puh!') } },
  clock: { player: { lookat: t("Five o'clock. Teatime!", 'Fünf Uhr. Teezeit!') } },
  coats: { player: { lookat: t("Coats. It's raining today.", 'Jacken. Heute regnet es.') } },
  shoes: { player: { lookat: t('Shoes. No skates: Grandma has got them on.', 'Schuhe. Keine Inliner: Oma hat sie an.') } },
  photos: { player: { lookat: t('This is my family. Mum, Dad, Grandma, Grandpa and me.', 'Das ist meine Familie. Mama, Papa, Oma, Opa und ich.') } },
  oven: { player: { lookat: t("Our oven. It's very old.", 'Unser Ofen. Er ist sehr alt.') } },
  toaster: { player: { lookat: t("Grandpa's Turbo-Toaster. It's from India.", 'Opas Turbo-Toaster. Er ist aus Indien.') } },
  grandmachair: { player: { lookat: t("Grandma's chair. She never sits down.", 'Omas Sessel. Sie setzt sich nie hin.') } },
  stairs: { player: { use: stairsUp4, open: stairsUp4 }, peanut: { use: stairsUp4 }, numberseven: { use: stairsUp4 } },
  frontdoor: {
    player: { lookat: t('The front door. The market is out there.', 'Die Haustür. Da draußen ist der Markt.'), use: frontDoor4, open: frontDoor4 },
    peanut: { use: frontDoor4, open: frontDoor4 },
    numberseven: { use: frontDoor4, open: frontDoor4 },
  },
  leaf4: {
    player: {
      lookat: LEAF_LOOK_KIT,
      ...Object.fromEntries((['pickup', 'push', 'pull', 'use'] as const).map((v) => [v, t("Too high. And Grandma's rule: no standing on chairs!", 'Zu hoch. Und Omas Regel: Nicht auf Stühle steigen!')])),
      onItem: { use: { xxl: t('No! Grandpa must HOLD the capsule. Then ONE drop on it!', 'Nein! Opa muss die Kapsel HALTEN. Dann EIN Tropfen drauf!') } },
    },
    peanut: { lookat: t('Toot. (A leaf. And ONE drop. Shiny!)', 'Töröö. (Ein Blatt. Und EIN Tropfen. Glänzend!)'), push: L4.tooHighPeanut, use: L4.tooHighPeanut, pickup: L4.tooHighPeanut },
    numberseven: { lookat: t("Squeak. (A leaf. UP the pipe, and I'm ON it!)", 'Piep. (Ein Blatt. Das Rohr HOCH, und ich bin DRAUF!)'), use: sevenClimb, push: sevenClimb, onItem: { use: { xxl: NO_PAWS } } },
  },
  drop4: {
    player: {
      lookat: (ctx) => {
        if (f4(ctx.state, 'c4Grown')) return kitLine(ctx, t('ONE drop. NO more water!', 'EIN Tropfen. KEIN Wasser mehr!'));
        return kitLine(ctx, f4(ctx.state, 'c4ParcelOpen') ? t('ONE drop. Just right for Grandpa!', 'EIN Tropfen. Genau richtig für Opa!') : LEAF_LOOK_KIT);
      },
    },
    peanut: {
      lookat: async (ctx) => {
        await peanutWater(ctx, 'look');
        if (f4(ctx.state, 'c4Grown')) await peanutSay4(ctx, t('Toot. (Grandpa is big. No more drops!)', 'Töröö. (Opa ist groß. Keine Tropfen mehr!)'));
        else await peanutSay4(ctx, t("Toot. (No! It's for Grandpa.)", 'Töröö. (Nein! Der ist für Opa.)'));
      },
      pickup: L4.tooHighPeanut,
      use: L4.tooHighPeanut,
    },
    numberseven: { lookat: t('Squeak. (A drop. Shiny. Not cheese.)', 'Piep. (Ein Tropfen. Glänzend. Kein Käse.)') },
  },
  shoot4: {
    player: { lookat: t('The plant is in the kitchen! Through the ceiling!', 'Die Pflanze ist in der Küche! Durch die Decke!') },
    peanut: { lookat: t('Toot? (The plant! In the KITCHEN!)', 'Töröö? (Die Pflanze! In der KÜCHE!)') },
    numberseven: { lookat: t('Squeak! (The Green Lift! It ends here!)', 'Piep! (Der Grüne Lift! Er endet hier!)'), use: t("Squeak? (UP? It's a DOWN lift!)", 'Piep? (HOCH? Das ist ein RUNTER-Lift!)') },
  },
  pipe4: {
    player: { lookat: t('A pipe. Up to the ceiling.', 'Ein Rohr. Bis zur Decke.') },
    // Only Seven climbs (§4.2's wrong try): every hands-on verb gets the Look's line.
    peanut: Object.fromEntries((['lookat', 'use', 'push', 'pickup', 'pull'] as const).map((v) => [v, t("Toot. (A pipe. Elephants can't climb.)", 'Töröö. (Ein Rohr. Elefanten können nicht klettern.)')])),
    numberseven: { lookat: t('Squeak! (A pipe! Mice LOVE pipes!)', 'Piep! (Ein Rohr! Mäuse LIEBEN Rohre!)'), use: sevenClimb, onItem: { use: { xxl: NO_PAWS } } },
  },
  grandma: {
    player: {
      lookat: (ctx) => kitLine(ctx, f4(ctx.state, 'c4GrandmaSaw') ? t('Grandma. Happy. VERY happy.', 'Oma. Froh. SEHR froh.') : GRANDMA_LOOK_KIT),
      talkto: async (ctx) => {
        if (!f4(ctx.state, 'c4GrandmaSaw')) {
          await kitSay(ctx, t('Grandma! … GRANDMA!', 'Oma! … OMA!'));
          await kitSay(ctx, t("She can't hear me. Headphones.", 'Sie hört mich nicht. Kopfhörer.'));
          return wrongEasy4(ctx, 14);
        }
        if (f4(ctx.state, 'c4Grown')) {
          await kitSay(ctx, t('Grandma! Grandpa is BIG again!', 'Oma! Opa ist wieder GROSS!'));
          await say4(ctx, 'grandma', t('Yes, dear! Tea?', 'Ja, Schätzchen! Tee?'));
          if (f4(ctx.state, 'chapter4Done')) await say4(ctx, 'grandma', t('And then: to bed! Up the stairs!', 'Und dann: ab ins Bett! Die Treppe hoch!'));
          return;
        }
        await kitSay(ctx, t('Grandma! Grandpa is TINY!', 'Oma! Opa ist WINZIG!'));
        if (kitsTurn(ctx.state)) return say4(ctx, 'grandma', t('I know, dear. First the table, please! The plates!', 'Ich weiß, Schätzchen. Erst den Tisch, bitte! Die Teller!'));
        await say4(ctx, 'grandma', t('I know, dear. ONE drop!', 'Ich weiß, Schätzchen. EIN Tropfen!'));
      },
      ...Object.fromEntries(
        (['pull', 'pickup'] as const).map((v) => [
          v,
          (ctx: ScriptContext) =>
            f4(ctx.state, 'c4GrandmaSaw') ? kitLine(ctx, engine.strings.defaultResponses[v]) : wrong4(t('Take her headphones? No! She LOVES the Singing Vikings.', 'Ihre Kopfhörer wegnehmen? Nein! Sie LIEBT die Singenden Wikinger.'), 14)(ctx),
        ])
      ),
    },
    peanut: {
      lookat: (ctx) =>
        peanutSay4(ctx, f4(ctx.state, 'c4GrandmaSaw') ? t('Toot. (Grandma can hear me now!)', 'Töröö. (Oma hört mich jetzt!)') : t("Toot. (Grandma can't hear Kit. But a TOOT…)", 'Töröö. (Oma hört Kit nicht. Aber ein TÖRÖÖ …)')),
      talkto: peanutTalksToGrandma,
    },
    numberseven: {
      lookat: (ctx) =>
        sevenSay4(ctx, f4(ctx.state, 'c4GrandmaSaw') ? t('Squeak. (Grandma. No more dancing.)', 'Piep. (Oma. Kein Tanzen mehr.)') : t('Squeak. (Grandma is dancing. With WATER!)', 'Piep. (Oma tanzt. Mit WASSER!)')),
      talkto: async (ctx) => {
        if (f4(ctx.state, 'c4Jobs')) return say4(ctx, 'grandma', t('Hello, Seven! Not the CHEESE!', 'Hallo, Sieben! Nicht den KÄSE!'));
        await say4(ctx, 'grandma', t('La la la… Oh! Hello, little mouse!', 'La la la … Oh! Hallo, kleine Maus!'));
      },
    },
  },
  wateringcan: {
    player: { lookat: t("Grandma's watering can. That's a THOUSAND drops!", 'Omas Gießkanne. Das sind TAUSEND Tropfen!') },
    peanut: { lookat: t('Toot. (Water! … MUCH too much.)', 'Töröö. (Wasser! … VIEL zu viel.)'), use: (ctx) => peanutWater(ctx, 'use'), pickup: (ctx) => peanutWater(ctx, 'use') },
    numberseven: { lookat: t('Squeak! (A pool for a hundred mice!)', 'Piep! (Ein Schwimmbad für hundert Mäuse!)'), use: (ctx) => sevenWater(ctx), pickup: (ctx) => sevenWater(ctx) },
  },
  plates4: {
    player: { lookat: t("Plates and cups. For Grandpa's party.", 'Teller und Tassen. Für Opas Party.'), pickup: kitsJob, use: kitsJob },
    peanut: { lookat: L4.platesPeanut, pickup: wrong4(L4.platesPeanut, 15), use: wrong4(L4.platesPeanut, 15) },
    numberseven: { lookat: L4.platesSeven, pickup: wrong4(L4.platesSeven, 15), use: wrong4(L4.platesSeven, 15) },
  },
  gchair: {
    player: {
      lookat: (ctx) => kitLine(ctx, f4(ctx.state, 'c4Chair') ? t("Grandpa's chair. Clean!", 'Opas Sessel. Sauber!') : t("Grandpa's old chair. Dusty! A year of dust.", 'Opas alter Sessel. Staubig! Ein Jahr Staub.')),
      ...Object.fromEntries(
        (['use', 'push'] as const).map((v) => [
          v,
          (ctx: ScriptContext) => {
            if (f4(ctx.state, 'c4Chair')) return kitLine(ctx, engine.strings.defaultResponses[v]);
            // Before Grandma gives the jobs nobody has one.
            if (!f4(ctx.state, 'c4Jobs')) return kitLine(ctx, t('Too dusty for my school skirt!', 'Zu staubig für meinen Schulrock!'));
            return wrong4(t("Dust? That's Peanut's job. His trunk!", 'Staub? Das ist Peanuts Aufgabe. Sein Rüssel!'), 15)(ctx);
          },
        ])
      ),
    },
    peanut: {
      lookat: (ctx) => {
        if (f4(ctx.state, 'c4Chair')) return peanutSay4(ctx, L4.roomPeanut);
        return peanutSay4(ctx, f4(ctx.state, 'c4Jobs') ? t('Toot. (Dusty! … My job!)', 'Töröö. (Staubig! … Meine Aufgabe!)') : t('Toot. (Dusty! A VERY old chair.)', 'Töröö. (Staubig! Ein SEHR alter Sessel.)'));
      },
      ...Object.fromEntries(
        (['use', 'push', 'talkto'] as const).map((v) => [
          v,
          (ctx: ScriptContext) => {
            const s = ctx.state;
            if (f4(s, 'c4Chair')) return peanutSay4(ctx, engine.strings.defaultResponses[v]);
            if (!f4(s, 'c4Jobs')) return peanutSay4(ctx, t('Toot. (Dust. Later.)', 'Töröö. (Staub. Später.)'));
            return peanutsJob(ctx);
          },
        ])
      ),
    },
    numberseven: {
      lookat: (ctx) => sevenSay4(ctx, f4(ctx.state, 'c4Chair') ? L4.roomSeven : t('Squeak! (Dust! A dust bed!)', 'Piep! (Staub! Ein Staubbett!)')),
      use: (ctx) => (f4(ctx.state, 'c4Chair') ? sevenSay4(ctx, engine.strings.defaultResponses.use) : wrong4(t('Squeak. (Peanut can blow it away!)', 'Piep. (Peanut kann das wegpusten!)'), 15)(ctx)),
    },
  },
  // Before the jobs nobody knows whose party it is; after J3 only the cheese is left in it.
  partybox: {
    player: {
      lookat: (ctx) => kitLine(ctx, f4(ctx.state, 'c4Napkins') ? t('A cheese. A very LONELY cheese.', 'Ein Käse. Ein sehr EINSAMER Käse.') : t('Napkins. And a cheese!', 'Servietten. Und ein Käse!')),
      pickup: (ctx) => {
        if (f4(ctx.state, 'c4Napkins')) return kitLine(ctx, t('No. Seven is looking at me.', 'Nein. Sieben guckt mich an.'));
        if (!f4(ctx.state, 'c4Jobs')) return kitLine(ctx, t('Not now. This is for a party.', 'Jetzt nicht. Das ist für eine Party.'));
        return wrong4(t("Napkins are Seven's job. Grandma's rules!", 'Servietten sind Siebens Aufgabe. Omas Regeln!'), 15)(ctx);
      },
    },
    peanut: { lookat: (ctx) => peanutBox(ctx, 'look'), pickup: (ctx) => peanutBox(ctx, 'try'), use: (ctx) => peanutBox(ctx, 'try') },
    numberseven: {
      lookat: (ctx) => sevenSay4(ctx, f4(ctx.state, 'c4Napkins') ? L4.cheeseSigh : t('Squeak!! (CHEESE! … And napkins.)', 'Piep!! (KÄSE! … Und Servietten.)')),
      ...Object.fromEntries(
        (['pickup', 'use'] as const).map((v) => [v, (ctx: ScriptContext) => (f4(ctx.state, 'c4Jobs') && !f4(ctx.state, 'c4Napkins') ? sevensJob(ctx) : sevenSay4(ctx, L4.cheeseSigh))])
      ),
    },
  },
  table: {
    player: {
      lookat: (ctx) => {
        if (kitsTurn(ctx.state)) return kitLine(ctx, t('My job: the table. The plates!', 'Meine Aufgabe: der Tisch. Die Teller!'));
        return kitLine(ctx, f4(ctx.state, 'c4Table') ? t("A table for Grandpa's party!", 'Ein Tisch für Opas Party!') : t('Our kitchen table. The toaster is on it.', 'Unser Küchentisch. Der Toaster steht darauf.'));
      },
      use: (ctx) => (kitsTurn(ctx.state) ? kitsJob(ctx) : kitLine(ctx, engine.strings.defaultResponses.use)),
    },
  },
  dropshine: {
    player: { lookat: t('A shiny spot. Right UNDER the drop.', 'Ein glänzender Fleck. Genau UNTER dem Tropfen.') },
    peanut: { lookat: t('Toot! (Shiny! I can stand UNDER the leaf here.)', 'Töröö! (Glänzend! Hier kann ich UNTER dem Blatt stehen.)'), use: async () => {} },
    numberseven: { lookat: L4.underSeven, use: L4.underSeven },
  },
  goldfish: {
    player: { lookat: t('Our goldfish. His name is Bubbles.', 'Unser Goldfisch. Er heißt Bubbles.') },
    peanut: { lookat: t('Toot? (A fish! In WATER! … Lots of water.)', 'Töröö? (Ein Fisch! Im WASSER! … Viel Wasser.)'), use: t("Toot! (Drink Bubbles' water? NO!)", 'Töröö! (Bubbles\' Wasser trinken? NEIN!)') },
    numberseven: { lookat: t("Squeak?! (A fish! … Mice can't swim.)", 'Piep?! (Ein Fisch! … Mäuse können nicht schwimmen.)'), use: (ctx) => sevenWater(ctx) },
  },
  teapot: { player: { lookat: t("Grandma's teapot. A LOT of drops. Hot ones!", 'Omas Teekanne. VIELE Tropfen. Heiße!') } },
  tendril: {
    player: {
      lookat: (ctx) =>
        kitLine(ctx, f4(ctx.state, 'chapter4Done') ? t("It's AWAKE. And it's looking at ME.", 'Sie ist WACH. Und sie guckt MICH an.') : t("The plant's other arm. Asleep. Shhh!", 'Der andere Arm der Pflanze. Er schläft. Pssst!')),
    },
    peanut: { lookat: (ctx) => peanutSay4(ctx, f4(ctx.state, 'chapter4Done') ? t("Toot?! (It's looking at me!)", 'Töröö?! (Sie guckt mich an!)') : L4.roomPeanut) },
    numberseven: {
      lookat: async (ctx) => {
        if (!f4(ctx.state, 'chapter4Done')) return sevenSay4(ctx, L4.roomSeven);
        await sevenSay4(ctx, t('Squeak! (A plant with an EYE! It winks!)', 'Piep! (Eine Pflanze mit einem AUGE! Sie zwinkert!)'));
        // The eye winks (0.5 s).
        const lid = ctx.layerObj('tendrillid4');
        await ctx.tween(lid, { alpha: 1 }, 80);
        await ctx.wait(340);
        await ctx.tween(lid, { alpha: 0 }, 80);
      },
    },
  },
  grandpa: {
    player: { lookat: t('Grandpa. Normal size. Phew!', 'Opa. Normalgröße. Puh!'), talkto: talkToGrandpa4 },
    peanut: {
      lookat: t('Toot! (Grandpa! BIG again!)', 'Töröö! (Opa! Wieder GROSS!)'),
      talkto: async (ctx) => {
        await grandpaSay(ctx, t('Good boy, Peanut!', 'Braver Junge, Peanut!'));
      },
    },
    numberseven: {
      lookat: t('Squeak. (Grandpa. VERY big now!)', 'Piep. (Opa. Jetzt SEHR groß!)'),
      talkto: async (ctx) => {
        await grandpaSay(ctx, t('Thank you, Number Seven!', 'Danke, Nummer Sieben!'));
      },
    },
  },
  toastleaf: {
    player: { lookat: t('A leaf. In the TOASTER.', 'Ein Blatt. Im TOASTER.') },
    peanut: { lookat: t('Toot? (Toast with leaves?)', 'Töröö? (Toast mit Blättern?)') },
    numberseven: { lookat: t('Squeak. (Green toast. No, thank you.)', 'Piep. (Grüner Toast. Nein, danke.)') },
  },
};

/** The hotspots chapter 4 hides (Dad's things, the bucket, the toast and the plate, the chapter-3 boiler and Grandma's ch1–3 hotspot). */
const C4_HIDDEN = new Set(['bucket', 'dad', 'dadp', 'hotswitch', 'toast', 'plate', 'behindoven', 'scarf', 'grandma']);
/** Where a new hotspot goes: right after this one (later ones win the hit test). */
const C4_AFTER: Record<string, HotspotDef[]> = {
  window: [SHOOT4, PIPE4],
  tendril: [],
  goldfish: [PLATES4],
  grandmachair: [GCHAIR],
  toaster: [PARTYBOX, DROPSHINE, TOASTLEAF4],
  frontdoor: [GRANDMA4, WATERINGCAN4, GRANDPA4, LEAF4, DROP4],
};

let c4HotspotList: HotspotDef[] | null = null;
/** The chapter-4 hotspots: chapter 1's kept ones (the little door shown again), the new ones, Wanda, the party; all through `withC4`. */
function c4Hotspots(): HotspotDef[] {
  if (c4HotspotList) return c4HotspotList;
  const list: HotspotDef[] = [];
  for (const h of HOTSPOTS) {
    if (C4_HIDDEN.has(h.id)) continue;
    if (h.id === 'wanda') continue;
    if (h.id === 'stairdoor') {
      // Chapter 3's boiler is shut again: the little door is back.
      const d = Object.getOwnPropertyDescriptors(h);
      delete d.visible;
      list.push(Object.defineProperties({}, d) as HotspotDef);
    } else if (BEHIND_GCHAIR.has(h.id)) {
      const d = Object.getOwnPropertyDescriptors(h);
      list.push(Object.defineProperties({}, { ...d, walkTo: { value: BY_GCHAIR, enumerable: true } }) as HotspotDef);
    } else list.push(h);
    list.push(...(C4_AFTER[h.id] ?? []));
  }
  c4HotspotList = [...withC4('kitchen', [...list, wandaHotspot()], C4_TABLE), ...c4PartyHotspots()];
  return c4HotspotList;
}


// ---- the ambients (§2.6 ambient life, §6.33's scene starters) ------------------------------------

/** An actor of this room stands on screen (not at `AWAY`). */
const placedHere = (ctx: ScriptContext, id: string): boolean => hasActor(ctx, id) && ctx.actor(id).x > -100;

/** The rests of the kitchen's turns (§6.33): each needs its speakers in the room, else it does nothing (the turn comes back on a later entry). */
const kitchenTurns: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s)) return;
    if (turnTaken(ctx, 'c4Reunion')) {
      if (memberHere(s, PEANUT) && hasActor(ctx, PEANUT) && grandpaRides(s) && placedHere(ctx, 'grandma') && !f4(s, 'c4GrandmaKnows')) await ctx.cutscene(() => grandmaAside(ctx));
      return;
    }
    if (turnTaken(ctx, 'c4JobsCall')) {
      if (f4(s, 'c4MatchWon') && !f4(s, 'c4Jobs') && placedHere(ctx, 'grandma')) await ctx.cutscene(() => grandmasJobs(ctx));
      return;
    }
    if (turnTaken(ctx, 'c4PresentCall')) {
      if (memberHere(s, KIT) && placedHere(ctx, 'grandpa') && !f4(s, 'c4Present')) await ctx.cutscene(() => thePresent(ctx));
      return;
    }
    if (turnTaken(ctx, 'c4Book')) {
      if (memberHere(s, PEANUT) && placedHere(ctx, 'grandpa') && !f4(s, 'c4BookShown')) await ctx.cutscene(() => pageSeven(ctx));
      return;
    }
    if (turnTaken(ctx, 'c4Hook')) {
      if (memberHere(s, KIT) && memberHere(s, PEANUT) && placedHere(ctx, 'grandpa') && placedHere(ctx, 'grandma') && !f4(s, 'chapter4Done')) await ctx.cutscene(() => noMoreWater(ctx));
    }
  },
};

/** The turns of this room and the shared ones that hold back a word gag. */
const KITCHEN_TURNS = ['c4Reunion', 'c4JobsCall', 'c4PresentCall', 'c4Book', 'c4Hook', 'c4Kind', 'c4Arrive'];

/** S32's start (§6.28): Kit, Wanda and Peanut with Grandpa in one view, after S14. */
const baldMeet: AmbientDef = {
  every: [400, 400],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s) || !idle(ctx) || f4(s, 'once:wordBald') || !f4(s, 'once:wordKind') || f4(s, 'c4Grown')) return;
    if (!f4(s, 'c4SevenFree') || c4Stage.sevenOnWanda || !grandpaRides(s)) return;
    if (!memberHere(s, KIT) || !memberHere(s, PEANUT) || !placedHere(ctx, 'wanda')) return;
    if (KITCHEN_TURNS.some((k) => turnOpen(ctx, k))) return;
    if (!inView4(ctx, KIT) || !inView4(ctx, PEANUT) || !wandaInView4(ctx)) return;
    await ctx.cutscene(async () => {
      await ctx.once('wordBald', () => bigBald(ctx));
    });
  },
};

/** UL's start (§6.29), the mirror of `c4UnderLeaf`, and Peanut stopping beside Grandma while she stands under the leaf. */
const underLeafPoll: AmbientDef = {
  every: [300, 300],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s)) return;
    const under = peanutUnderLeaf(ctx);
    if (f4(s, 'c4UnderLeaf') !== under && idle(ctx)) ctx.setFlag('c4UnderLeaf', under);
    const pos = memberPos(ctx, PEANUT);
    const still = !!pos && !!peanutLast && Math.hypot(pos.x - peanutLast.x, pos.y - peanutLast.y) < 1;
    peanutLast = pos;
    const beside = besideSpot(pos);
    if (!under) underWas = false;
    if (!under && !beside) besideWas = false;
    if (!still || !idle(ctx)) return;
    if (!f4(s, 'c4GrandmaKnows') && placedHere(ctx, 'grandma')) {
      // Grandma stands there with her can: Peanut stops beside her.
      if ((!under && !beside) || besideWas || s.activeChar !== PEANUT) return;
      besideWas = true;
      await ctx.cutscene(async () => {
        if (under) await ctx.walkTo(PEANUT, BESIDE_GRANDMA.x, BESIDE_GRANDMA.y);
        ctx.face(PEANUT, 'right');
        await peanutSay4(ctx, L4.besideGrandma);
      });
      return;
    }
    if (!under || underWas) return;
    underWas = true;
    if (grandpaRides(s)) await ctx.cutscene(() => underTheLeaf(ctx));
  },
};

/** Peanut stands at `BESIDE_GRANDMA` (where a click under the leaf takes him while Grandma is there). */
const besideSpot = (pos: Vec2 | null): boolean => !!pos && Math.hypot(pos.x - BESIDE_GRANDMA.x, pos.y - BESIDE_GRANDMA.y) <= 10;

/** The chapter-4 kitchen's ambients: the shared ones, the scene starters, then its life. */
const C4_KITCHEN_AMBIENTS: AmbientDef[] = [
  ...C4_AMBIENTS,
  kitchenTurns,
  baldMeet,
  underLeafPoll,
  {
    // Grandma's BIG watering can goes where she goes (every frame).
    every: [0, 0],
    run: async (ctx) => syncGrandmaCan(ctx),
  },
  {
    // The rain runs down behind the glass.
    every: [0, 0],
    run: async (ctx) => {
      const r = ctx.layerObj('rain4s').setY(STREAK_BOX.y);
      await ctx.tween(r, { y: STREAK_BOX.y + RAIN_BOX.h, ease: 'Linear' }, 900, { skippable: false });
    },
  },
  {
    // The drop twinkles (1.2 s).
    every: [200, 600],
    run: async (ctx) => {
      if (c4Stage.dropFalling) return;
      await ctx.tween(ctx.layerObj('drop4'), { alpha: 0.55, yoyo: true }, 600, { skippable: false });
    },
  },
  {
    // A fallen drop forms again (the rain), 5 s after it fell — once no
    // scene runs: `dropBack` kills the drop's tweens, never a scene's.
    every: [250, 250],
    run: async (ctx) => {
      if (c4Stage.dropFalling && ctx.gameTime >= dropBackAt && idle(ctx)) dropBack(ctx);
    },
  },
  {
    // Before Grandma sees Grandpa: tinny music from her headphones…
    every: [900, 1700],
    run: async (ctx) => {
      if (f4(ctx.state, 'c4GrandmaSaw') || !placedHere(ctx, 'grandma')) return;
      const g = ctx.actor('grandma');
      const n = ctx.layerObj('notes4').setPosition(g.x - 26 + Math.random() * 20, topOf(ctx, 'grandma') - 4).setAlpha(1).setAngle(0).setScale(1);
      await ctx.tween(n, { y: n.y - 34, x: n.x + 8, alpha: 0, ease: 'Sine.easeOut' }, 1500, { skippable: false });
    },
  },
  {
    // … and she bobs to it.
    every: [500, 900],
    run: async (ctx) => {
      if (f4(ctx.state, 'c4GrandmaSaw') || !placedHere(ctx, 'grandma') || !idle(ctx)) return;
      const g = ctx.actor('grandma').sprite;
      await ctx.tween(g, { angle: 3 }, 280, { skippable: false });
      await ctx.tween(g, { angle: 0 }, 280, { skippable: false });
    },
  },
  {
    // Now and then she sings along.
    every: [16000, 28000],
    run: async (ctx) => {
      if (f4(ctx.state, 'c4GrandmaSaw') || !placedHere(ctx, 'grandma') || !idle(ctx) || !inView4(ctx, 'grandma')) return;
      await ctx.say('grandma', t('La la la!', 'La la la!'));
    },
  },
  {
    // After the end: the tendril's big green eye blinks, slowly.
    every: [4000, 7000],
    run: async (ctx) => {
      if (!f4(ctx.state, 'chapter4Done')) return;
      const lid = ctx.layerObj('tendrillid4');
      await ctx.tween(lid, { alpha: 1 }, 220, { skippable: false });
      await pause(ctx, 200);
      await ctx.tween(lid, { alpha: 0 }, 260, { skippable: false });
    },
  },
  {
    // Steam curls up from the teapot.
    every: [300, 900],
    run: async (ctx) => {
      const s = ctx.layerObj('steam');
      s.setPosition(KI.teapot.x - 42, 204).setAlpha(0);
      await ctx.tween(s, { y: 190, alpha: 0.8, ease: 'Sine.easeOut' }, 1300, { skippable: false });
      await ctx.tween(s, { y: 172, alpha: 0, ease: 'Sine.easeIn' }, 1300, { skippable: false });
    },
  },
  {
    // Bubbles swims from one side of his bowl to the other.
    every: [1200, 3200],
    run: async (ctx) => {
      const f = ctx.layerObj('bubbles');
      const to = FISH_X - 9 + Math.random() * 18;
      f.setFlipX(to < f.x);
      await ctx.tween(f, { x: to, y: FISH_Y - 3 + Math.random() * 7, ease: 'Sine.easeInOut' }, 1600, { skippable: false });
    },
  },
  {
    // The clock's minute hand jumps.
    every: [5000, 11000],
    run: async (ctx) => {
      const h = ctx.layerObj('clockhand');
      await ctx.tween(h, { angle: 7 }, 80, { skippable: false });
      await ctx.tween(h, { angle: 0, ease: 'Back.easeOut' }, 420, { skippable: false });
    },
  },
];

// ---- the hooks `c4.ts` calls ---------------------------------------------------------------------

/** The kitchen's own part of `c4Enter` (§9.7): the staging state, the arrival, the turns of §6.33. */
async function enterKitchen4(ctx: ScriptContext, arr: C4Arrival | null): Promise<void> {
  const s = ctx.state;
  tootNext = null;
  tootQ = 0;
  tootEnd = false;
  resetLeaf4(ctx);
  ctx.layerObj('tendrillid4').setAlpha(0);
  ctx.layerObj('rain4s').setY(STREAK_BOX.y);
  placeGrandma4(ctx);
  placeGrandpa4(ctx);
  underWas = peanutUnderLeaf(ctx);
  peanutLast = memberPos(ctx, PEANUT);
  besideWas = underWas || besideSpot(peanutLast);
  // The arrival (never from a position): only the member who came in is staged.
  if (arr && arr.char === s.activeChar && hasActor(ctx, arr.char)) {
    if (arr.via === 'lift' && arr.char === SEVEN) await liftLanding(ctx);
    else if (arr.via === 'stairs' && arr.char === PEANUT) await banisterSlide(ctx);
    else if (arr.via === 'stairs') await downStairs4(ctx, arr.char);
  }
  if (arr?.char === SEVEN && f4(s, 'c4Jobs') && placedHere(ctx, 'grandma')) await ctx.once('c4WipeFeet', () => say4(ctx, 'grandma', L4.wipeFeet));
  // The turns that come back on entry (§6.33).
  if (f4(s, 'c4GrandmaSaw') && !f4(s, 'c4GrandmaKnows') && memberHere(s, PEANUT)) giveTurn(ctx, 'c4Reunion');
  if (f4(s, 'c4GrandmaKnows') && f4(s, 'c4MatchWon') && !f4(s, 'c4Jobs')) giveTurn(ctx, 'c4JobsCall');
  if (f4(s, 'c4Grown') && !f4(s, 'c4Present')) giveTurn(ctx, 'c4PresentCall');
  if (f4(s, 'c4Present') && !f4(s, 'c4BookShown')) giveTurn(ctx, 'c4Book');
  if (f4(s, 'c4BookShown') && !f4(s, 'chapter4Done')) giveTurn(ctx, 'c4Hook');
}

/** The kitchen's own part of `c4Exit`: the visit's staging state (never the active member, §9.9). */
function exitKitchen4(): void {
  tootNext = null;
  tootQ = 0;
  tootEnd = false;
  underWas = false;
  besideWas = false;
  peanutLast = null;
  platesInHand = false;
}

/** S13 row 2 in the kitchen: Wanda hurries in through the front door with Seven on her head (2.0 s), to her spot. */
async function wandaEntrance4(ctx: ScriptContext): Promise<void> {
  if (!hasActor(ctx, 'wanda')) return;
  const spot = WANDA_KITCHEN;
  const view = ctx.scene.cameras.main.worldView;
  const door = ctx.layerObj('dooropen');
  const atDoor = view.right >= DOOR_SPOT.x;
  const from = atDoor ? P(DOOR_SPOT.x + 20, 412) : P(view.right + 40, 414);
  ctx.sfx('open');
  if (atDoor) await ctx.tween(door, { alpha: 1 }, 200);
  ctx.place('wanda', from.x, from.y, 'left');
  void ctx.animate('wanda', 'walk');
  try {
    await ctx.tween(ctx.actor('wanda').sprite, { x: spot.x, y: spot.y }, 2000);
  } finally {
    if (hasActor(ctx, 'wanda')) {
      ctx.place('wanda', spot.x, spot.y, 'right');
      ctx.animate('wanda', null);
    }
    door.setAlpha(0);
  }
}

c4Hooks.enter.kitchen = enterKitchen4;
c4Hooks.exit.kitchen = exitKitchen4;
c4Hooks.stageKitchen = stageKitchen;
c4Hooks.wandaEntrance.kitchen = wandaEntrance4;

// ---- the layers ------------------------------------------------------------------------------------

const box = (b: Rect): Rect => R(b.x, b.y, b.w, b.h);
/** A transient staging layer drawn in its own frame (alpha 0 until a scene shows it). */
const stageLayer = (id: string, depth: number, w: number, h: number, svg: string): LayerDef => ({ id, depth, x: 0, y: 0, w, h, svg, alpha: 0 });

let c4LayerList: LayerDef[] | null = null;
/** The kitchen at five o'clock in the rain (§2.6): chapter 1's backdrop and furniture, the shoot, the leaf and the drop, the party things. */
function c4Layers(): LayerDef[] {
  if (c4LayerList) return c4LayerList;
  const T = TENDRIL_BOX;
  c4LayerList = [
    // The rainy garden behind the window, the rain on it, the plant's sleeping arm; then the backdrop.
    roomLayer('rain4', Layer.BEHIND, box(RAIN_BOX), rainGarden()),
    roomLayer('rain4s', Layer.BEHIND, box(STREAK_BOX), rainStreaks()),
    { id: 'tendril4', depth: Layer.BEHIND, x: T.x, y: T.y, w: T.w, h: T.h, svg: (s) => tendrilSleep(f4(s, 'chapter4Done')) },
    { id: 'tendrillid4', depth: Layer.BEHIND, x: T.x, y: T.y, w: T.w, h: T.h, svg: tendrilLid(), alpha: 0 },
    { id: 'bg', depth: Layer.BEHIND, x: 0, y: 0, w: KI.w, h: KI.h, svg: kitchenBg(true) },
    roomLayer('glass4', Layer.BEHIND, R(WIN.x, WIN.y, WIN.w, WIN.h), glassDrops()),
    roomLayer('vines4', Layer.BEHIND, box(VINES_BOX), vines4(), { visible: (s) => f4(s, 'chapter4Done') }),
    roomLayer('shine4', Layer.BEHIND, box(SHINE_BOX), dropShine()),
    roomLayer('hatsfloor4', Layer.BEHIND, R(640, 414, 310, 36), hatsFloor(), { visible: (s) => f4(s, 'c4BookShown') }),
    { id: 'bubbles', depth: Layer.BEHIND, x: FISH_X, y: FISH_Y, anim: 'kitchen-bubbles' },
    roomLayer('bowlglass', Layer.BEHIND, R(KI.bowl.x - 34, KI.bowl.y - 16, 68, 50), bowlGlass()),
    { id: 'steam', depth: Layer.BEHIND, x: KI.teapot.x - 42, y: 200, w: 40, h: 50, svg: steam(), alpha: 0 },
    roomLayer('cups', Layer.BEHIND, R(KI.cupboard.x, KI.cupboard.y + KI.cupboard.h, KI.cupboard.w, 32), cups()),
    { id: 'clockhand', depth: Layer.BEHIND, x: HAND_BOX.x, y: HAND_BOX.y, w: HAND_BOX.w, h: HAND_BOX.h, svg: minuteHand(0) },
    { id: 'lamp', depth: Layer.BEHIND, x: KI.lamp.x - LAMP_BOX.w / 2, y: 0, w: LAMP_BOX.w, h: LAMP_BOX.h, svg: lamp() },
    roomLayer('basket', Layer.BEHIND, R(BASKET_BOX.x, BASKET_BOX.y, BASKET_BOX.w, BASKET_BOX.h), (s) => basket(!!s.getFlag('scarfTaken'))),
    roomLayer('knitting', Layer.BEHIND, R(KNIT_BOX.x, KNIT_BOX.y, KNIT_BOX.w, KNIT_BOX.h), knitting()),
    roomLayer('plates4', Layer.BEHIND, box(PLATES_BOX), plates4(), { visible: (s) => f4(s, 'c4Jobs') && !f4(s, 'c4Table') }),
    // The Green Lift's end and its leaf, high under the ceiling (Seven on the leaf is in front of them).
    roomLayer('shoot4', 60, box(SHOOT_BOX), shoot4()),
    roomLayer('leaf4', 60, box(LEAF_BOX), leaf4()),
    // Occluders: the oven's corner, the banister, Grandpa's armchair, the party box, the table.
    roomLayer('ovenside', KI.oven.front + 1, R(422, 262, 28, 98), ovenSlice()),
    roomLayer('banister', KI.base + 10, R(-24, 40, 204, 312), banister()),
    { id: 'dust', depth: DUST_DEPTH, x: DUST.x - 45, y: DUST.y - 35, w: 90, h: 70, svg: dustPuff(), visible: () => false },
    roomLayer('gchair', GCHAIR_BOX.y + 104, box(GCHAIR_BOX), grandpaChair()),
    roomLayer('chairdust', GCHAIR_BOX.y + 105, box(GCHAIR_BOX), chairDust(), { visible: (s) => !f4(s, 'c4Chair') }),
    roomLayer('partybox', BOX_BOX.y + 54, box(BOX_BOX), (s) => partyBox(!f4(s, 'c4Napkins'))),
    roomLayer('table', KI.table.feet + 2, R(680, 270, 220, 145), (s) =>
      table(false, false, false, { laid: f4(s, 'c4Table') && !platesInHand, hats: f4(s, 'c4Napkins') && !f4(s, 'c4BookShown') })
    ),
    roomLayer('toastleaf4', KI.table.feet + 3, box(TOASTLEAF_BOX), toastLeaf(), { visible: (s) => f4(s, 'chapter4Done') }),
    roomLayer('dooropen', 340, R(DOOROPEN_BOX.x, DOOROPEN_BOX.y, DOOROPEN_BOX.w, DOOROPEN_BOX.h), doorOpen(), { alpha: 0 }),
    // Staging (alpha 0 until a scene shows it), in front of the people.
    roomLayer('splosh4', 380, box(SPLOSH_BOX), splosh4(), { alpha: 0 }),
    // Grandma's BIG watering can and its spray: `syncGrandmaCan` puts them in front of her.
    stageLayer('gcan4', 371, GCAN.w, GCAN.h, bigCan()),
    ...[0, 1].map((k) => stageLayer(`gspray4${k}`, 371, GCAN.w, GCAN.h, bigCanSpray(k))),
    stageLayer('carry4', 449, PLATES_BOX.w, PLATES_BOX.h, group(plates4(), `translate(${-PLATES_BOX.x} ${-PLATES_BOX.y})`)),
    stageLayer('cheese4', 445, CHEESE_BOX.w, CHEESE_BOX.h, cheese4()),
    ...[0, 1, 2].map((k) => stageLayer(`puff4${k}`, 449, PUFF_BOX.w, PUFF_BOX.h + 4, purplePuff(k))),
    stageLayer('star4', 449, STAR_BOX.w, STAR_BOX.h, pingStar()),
    stageLayer('cloud4', 449, CLOUD_BOX.w + 10, CLOUD_BOX.h, dustCloud()),
    stageLayer('bag4', 449, BAG_BOX.w, BAG_BOX.h, peanutBag()),
    stageLayer('book4', 448, BOOK_BOX.w, BOOK_BOX.h, bookOpen()),
    stageLayer('hatsfly4', 449, HATSFLY_BOX.w, HATSFLY_BOX.h, hatsFly()),
    stageLayer('splash4', 449, SPLASH_BOX.w, SPLASH_BOX.h, splash4()),
    stageLayer('notes4', 449, NOTES_BOX.w, NOTES_BOX.h, musicNotes()),
    // The drop, in front of everything it can fall on.
    roomLayer('drop4', 449, box(DROP_BOX), drop4()),
    // A dark, rainy five o'clock: the dusk on everything, and the ceiling lamp's warm light.
    { id: 'dusk4', depth: Layer.FRONT, x: 0, y: 0, w: KI.w, h: KI.h, svg: `<rect width="${KI.w}" height="${KI.h}" fill="#3a4a6a"/>`, alpha: 0.14 },
    roomLayer('lampglow4', Layer.FRONT, R(KI.lamp.x - 270, 0, 540, KI.h), lampGlow()),
  ];
  return c4LayerList;
}

// ---- the room ----------------------------------------------------------------------------------

const toastIn = (s: GameState) => !s.getFlag('toastUp') && !s.getFlag('breakfastDone');
const WIN = KI.window;

const ASSETS: AssetManifest = {
  // The chapter-3 frames load in every chapter: their anim layers exist in all.
  svgImages: [...FISH_FRAMES, ...FISH_EARS_FRAMES, ...TENDRIL_FRAMES],
  anims: [
    { key: 'kitchen-bubbles', textures: FISH_FRAMES.map((f) => f.key), frameRate: 3 },
    { key: 'kitchen-bubbles3', textures: FISH_EARS_FRAMES.map((f) => f.key), frameRate: 3 },
    { key: 'kitchen-tendril', textures: TENDRIL_FRAMES.map((f) => f.key), frameRate: 3 },
  ],
};
/** Chapter 3 adds Dad (both his texture sets). */
const ASSETS3: AssetManifest = { ...ASSETS, svgActors: DAD_CAST };
/** Chapter 4 adds (besides its cast, `withC4Casts`) Grandma's `water` pose
 *  with her glasses on: she waters on after she sees Grandpa until she knows
 *  (S29, S30) and once more in F3 (a playthrough has it from chapter 3's roof). */
const ASSETS4: AssetManifest = { ...ASSETS, svgActors: GRANDMA_WATER_CAST.filter((a) => a.key === 'grandma-glasses') };

const ACTORS: RoomActorPlacement[] = [
  { id: 'grandma', x: LOOP[2].x, y: LOOP[2].y, facing: 'left' },
  // Dad's voice comes from the pipe, up at the ceiling.
  { id: 'dadvoice', x: KI.pipe.x, y: 150 },
  { id: 'peanut', x: -300, y: 400 },
  { id: 'peanutonkit', x: -300, y: 400 },
];
/** Chapter 3 adds Dad himself and the plant's voice (placed in `onEnter`). */
const ACTORS3: RoomActorPlacement[] = [...ACTORS, { id: 'dad', x: AWAY.x, y: AWAY.y }, { id: 'sprout', x: SPROUT_SPOT.x, y: SPROUT_SPOT.y }];

const FISH_X = KI.bowl.x - FISH.w / 2;
const FISH_Y = KI.bowl.y - 4;

/** The kitchen's layers in chapters 1–3. */
const LAYERS: LayerDef[] = [
  // The garden behind the window, a bird crossing it, then the backdrop.
  roomLayer('garden', Layer.BEHIND, R(WIN.x - 12, WIN.y - 12, WIN.w + 24, WIN.h + 24), garden()),
  // Chapter 3: a garden hose on the lawn, and the plant's tendril singing at the window.
  roomLayer('gardenhose', Layer.BEHIND, R(HOSE_BOX.x, HOSE_BOX.y, HOSE_BOX.w, HOSE_BOX.h), gardenHose(), { visible: c3 }),
  { id: 'tendril', depth: Layer.BEHIND, x: TENDRIL_BOX.x, y: TENDRIL_BOX.y, anim: 'kitchen-tendril', visible: c3 },
  { id: 'bird', depth: Layer.BEHIND, x: WIN.x + WIN.w + 20, y: WIN.y + 50, w: 30, h: 16, svg: bird(), alpha: 0 },
  { id: 'bg', depth: Layer.BEHIND, x: 0, y: 0, w: KI.w, h: KI.h, svg: kitchenBg() },
  // Chapter 3: the calendar shows Saturday.
  roomLayer('calendar3', Layer.BEHIND, R(CALENDAR_BOX.x, CALENDAR_BOX.y, CALENDAR_BOX.w, CALENDAR_BOX.h), calendarSaturday(), { visible: c3 }),
  roomLayer('fridgeopen', Layer.BEHIND, R(130, 236, 170, 110), fridgeOpen(), { visible: () => false }),
  roomLayer('coin', Layer.BEHIND, R(440, 312, 30, 26), coinGlint(), { visible: (s) => !!s.getFlag('coinLost') && !s.getFlag('moneyFound') }),
  // Bubbles in his bowl (the glass's shine goes over him).
  { id: 'bubbles', depth: Layer.BEHIND, x: FISH_X, y: FISH_Y, anim: 'kitchen-bubbles', visible: (s) => !c3(s) },
  // Chapter 3: his fins over his ears.
  { id: 'bubbles3', depth: Layer.BEHIND, x: FISH_X, y: FISH_Y, anim: 'kitchen-bubbles3', visible: c3 },
  roomLayer('bowlglass', Layer.BEHIND, R(KI.bowl.x - 34, KI.bowl.y - 16, 68, 50), bowlGlass()),
  { id: 'steam', depth: Layer.BEHIND, x: KI.teapot.x - 42, y: 200, w: 40, h: 50, svg: steam(), alpha: 0 },
  roomLayer('cups', Layer.BEHIND, R(KI.cupboard.x, KI.cupboard.y + KI.cupboard.h, KI.cupboard.w, 32), cups()),
  { id: 'clockhand', depth: Layer.BEHIND, x: HAND_BOX.x, y: HAND_BOX.y, w: HAND_BOX.w, h: HAND_BOX.h, svg: minuteHand() },
  { id: 'drop', depth: Layer.BEHIND, x: KI.drip.x - 4, y: KI.drip.y, w: 8, h: 12, svg: drop(), alpha: 0 },
  { id: 'lamp', depth: Layer.BEHIND, x: KI.lamp.x - LAMP_BOX.w / 2, y: 0, w: LAMP_BOX.w, h: LAMP_BOX.h, svg: lamp() },
  roomLayer('toastceiling', Layer.BEHIND, R(TOAST_BOX.x, TOAST_BOX.y, TOAST_BOX.w, TOAST_BOX.h), toastOnCeiling(), { visible: (s) => !!s.getFlag('toastUp') }),
  roomLayer('basket', Layer.BEHIND, R(BASKET_BOX.x, BASKET_BOX.y, BASKET_BOX.w, BASKET_BOX.h), (s) => basket(!!s.getFlag('scarfTaken'))),
  // Chapter 2: Grandma is at school; her knitting waits on her chair.
  roomLayer('knitting', Layer.BEHIND, R(KNIT_BOX.x, KNIT_BOX.y, KNIT_BOX.w, KNIT_BOX.h), knitting(), { visible: c2 }),
  // Chapter 3: Grandma's watering can on her chair (until Kit has it), and
  // the little door under the stairs open on the boiler.
  roomLayer('canchair', Layer.BEHIND, R(CAN_BOX.x, CAN_BOX.y, CAN_BOX.w, CAN_BOX.h), canOnChair(), { visible: (s) => c3(s) && !on3(s, 'c3CanTaken') }),
  roomLayer('boileropen', Layer.BEHIND, R(BOILER_BOX.x, BOILER_BOX.y, BOILER_BOX.w, BOILER_BOX.h), (s) => boilerOpen(on3(s, 'c3DadOut')), {
    visible: (s) => c3(s) && on3(s, 'c3BoilerSeen'),
  }),
  { id: 'rollcoin', depth: Layer.BEHIND, x: 0, y: 0, w: 14, h: 14, svg: rollingCoin(), visible: () => false },
  // Occluders: the oven's front corner (Peanut goes behind it into the
  // slit), the banister (Kit climbs behind it), the table and its chairs.
  roomLayer('ovenside', KI.oven.front + 1, R(422, 262, 28, 98), ovenSlice()),
  roomLayer('banister', KI.base + 10, R(-24, 40, 204, 312), banister()),
  { id: 'dust', depth: DUST_DEPTH, x: DUST.x - 45, y: DUST.y - 35, w: 90, h: 70, svg: dustPuff(), visible: () => false },
  // The table (with the toaster, and Kit's plate in front of it).
  roomLayer('table', KI.table.feet + 2, R(680, 270, 220, 145), (s) => table(toastIn(s), !!s.getFlag('plateOnTable'), !!s.getFlag('breakfastDone'))),
  { id: 'flytoast', depth: KI.table.feet + 3, x: 0, y: 0, w: FLY_BOX.w, h: FLY_BOX.h, svg: flyingToast(), visible: () => false },
  // Chapter 3's staging (alpha 0 until a scene shows them): the front door
  // open (Wanda comes in, in front of everything but the people), and what
  // the people hold and throw.
  roomLayer('dooropen', 340, R(DOOROPEN_BOX.x, DOOROPEN_BOX.y, DOOROPEN_BOX.w, DOOROPEN_BOX.h), doorOpen(), { alpha: 0 }),
  { id: 'canhand', depth: 400, x: 0, y: 0, w: CANHAND.w, h: CANHAND.h, svg: canInHand(), alpha: 0 },
  { id: 'soap', depth: 400, x: 0, y: 0, w: SOAP_BOX.w, h: SOAP_BOX.h, svg: soapBar(), alpha: 0 },
  { id: 'knitfly', depth: 400, x: 0, y: 0, w: KNITFLY_BOX.w, h: KNITFLY_BOX.h, svg: knitFly(), alpha: 0 },
  { id: 'woolly', depth: 400, x: 0, y: 0, w: WOOLLY_BOX.w, h: WOOLLY_BOX.h, svg: woollyTrousers(), alpha: 0 },
  { id: 'beard', depth: 400, x: 0, y: 0, w: BEARD_BOX.w, h: BEARD_BOX.h, svg: woollyBeard(), alpha: 0 },
  { id: 'flask', depth: 400, x: 0, y: 0, w: FLASK_BOX.w, h: FLASK_BOX.h, svg: flaskOpen(), alpha: 0 },
  // The morning sun through the window, and its warmth on everything.
  roomLayer('sunbeam', Layer.FRONT, R(520, 96, 390, 354), sunbeam(), { alpha: 0.36 }),
  { id: 'light', depth: Layer.FRONT, x: 0, y: 0, w: KI.w, h: KI.h, svg: `<rect width="${KI.w}" height="${KI.h}" fill="#fff0c0"/>`, alpha: 0.05 },
];

// ---- chapter 5 (chapter5-spec.md §2, A1–A3): the frame; its scenes come in through `c5Hooks` ----

const c5Spots = lazy5(() => c5Hotspots({ old: c4Hotspots(), hide: KITCHEN5_HIDE, own: KITCHEN5_SPOTS, table: KITCHEN5_TABLE }));
/** Chapter 4's kitchen as its end left it, without the evening's rain and the
 *  tendril (the plant has grown: kitchen5.ts); black behind the title cards. */
const c5Layers = lazy5((): LayerDef[] => [
  LAYERS.find((l) => l.id === 'garden')!,
  ...KITCHEN5_GARDEN,
  ...c4Layers().filter((l) => !['rain4', 'rain4s', 'glass4', 'dusk4', 'lampglow4', 'tendril4', 'tendrillid4', 'drop4', 'shine4', 'clockhand'].includes(l.id)),
  ...KITCHEN5_LAYERS,
  ...LAYERS.filter((l) => l.id === 'sunbeam' || l.id === 'light'),
  { id: 'night5', depth: Layer.FRONT, x: 0, y: 0, w: KI.w, h: KI.h, svg: `<rect width="${KI.w}" height="${KI.h}" fill="#000000"/>`, visible: () => c5Night() },
]);

const C5_ROOM_AMBIENTS: AmbientDef[] = [...C5_AMBIENTS, ...KITCHEN5_AMBIENTS];

const room: RoomDef = {
  id: 'kitchen',
  name: t('the kitchen', 'die Küche'),
  size: { w: KI.w, h: KI.h },

  // Chapter 4: the kitchen at five o'clock in the rain (`c4Layers`).
  get layers() {
    if (inC5()) return c5Layers();
    return inC4() ? c4Layers() : LAYERS;
  },

  walkArea: [P(18, 346), P(296, 346), P(296, 362), P(452, 362), P(452, 346), P(1262, 346), P(1268, 444), P(12, 444)],
  holes: [TABLE_HOLE],
  scaling: { yTop: 345, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },

  // Chapter 4: the rain, then (from F1) the finale's music.
  get music() {
    if (inC5()) return c5Music(engine.state, 'kitchen');
    return inC4() ? (c4Music(engine.state, 'kitchen') ?? 'home') : 'home';
  },

  // Chapter 2 adds Wanda's casts and Kit's phone poses, and its actors;
  // chapter 3 Dad and the plant's voice; chapter 4 the party's sets, big
  // Grandpa and Grandma with her headphones (and no Dad).
  get assets() {
    if (inC5()) return withC5Casts(withC4Casts(ASSETS4, 'kitchen'), 'kitchen');
    if (inC4()) return withC4Casts(ASSETS4, 'kitchen');
    if (inC3()) return withC2Casts(ASSETS3);
    return inC2() ? withC2Casts(ASSETS) : ASSETS;
  },

  entries: {
    stairs: { x: 130, y: 410, facing: 'right' },
    frontdoor: { x: 1180, y: 410, facing: 'left' },
    // Chapter 4: where the Green Lift puts Seven before his landing on the leaf is staged.
    lift: { x: 665, y: 380, facing: 'right' },
  },

  get actors() {
    if (inC5()) return withC5Actors(ACTORS);
    if (inC4()) return withC4Actors([...ACTORS, { id: 'everybody', x: AWAY.x, y: AWAY.y }], 'kitchen');
    if (inC3()) return withC2Actors(ACTORS3);
    return inC2() ? withC2Actors(ACTORS) : ACTORS;
  },

  async onEnter(ctx) {
    leg = 3;
    checkedOnce = false;
    pointerOffAt = performance.now();
    // The lamp swings round its cord, the minute hand round the clock's centre.
    ctx.layerObj('lamp').setOrigin(0.5, 0).setPosition(KI.lamp.x, 0);
    ctx.layerObj('clockhand').setOrigin(0.5).setPosition(KI.clock.x, KI.clock.y);
    ctx.layerObj('dust').setOrigin(0.5).setPosition(DUST.x, DUST.y);
    // Chapter 2: Grandma is at school, Wanda came in with Kit (placed while
    // Kit still stands at the entry she came in by).
    // Chapter 3: home on a Saturday — Grandma skates again, Dad sings.
    dropTurn();
    dadGoing = null;
    if (c5(ctx.state)) return c5Enter(ctx, 'kitchen');
    if (c4(ctx.state)) return c4Enter(ctx, 'kitchen');
    const ch2 = ctx.flag('c2Started');
    const ch3 = c3(ctx.state);
    const byFrontDoor = Math.hypot(ctx.player.x - room.entries.frontdoor.x, ctx.player.y - room.entries.frontdoor.y) < 4;
    if (ch2 && !ch3) ctx.place('grandma', -300, 410);
    if (ch2) placeWanda(ctx);
    if (ch3) placeC3(ctx);
    if (ch3) {
      // The first time, Grandma greets Kit while she is still on the stairs.
      const down = byFrontDoor ? stepIn(ctx, DOORSTEP, room.entries.frontdoor) : downStairs(ctx);
      if (on3(ctx.state, 'once:c3Kitchen')) await down;
      return startC3(ctx, down);
    }
    await downStairs(ctx);
    if (byFrontDoor) await stepIn(ctx, DOORSTEP, room.entries.frontdoor);
    // The intro loses the coin: without it there is no K1 (and the dev
    // scenes of the bedroom mark every intro as seen).
    if (!ctx.flag('coinLost')) ctx.setFlag('once:kitchenIntro', false);
    await ctx.once('kitchenIntro', intro);
    if (ch2) await ctx.once('c2Kitchen', (c) => c2Arrival(c, byFrontDoor));
  },

  onExit: async (ctx) => {
    dropTurn();
    dadGoing = null;
    if (c5(ctx.state)) return c5Exit(ctx, 'kitchen');
    if (c4(ctx.state)) return c4Exit(ctx, 'kitchen');
  },

  // Chapter 4 has its own (`C4_KITCHEN_AMBIENTS`): no skating loops, no Dad, no drip.
  get ambients() {
    if (inC5()) return C5_ROOM_AMBIENTS;
    return inC4() ? C4_KITCHEN_AMBIENTS : AMBIENTS;
  },

  // Chapter 4: `withC4` over the kept ones, the new ones and the party's (§2.6).
  get hotspots() {
    if (inC5()) return c5Spots();
    return inC4() ? c4Hotspots() : HOTSPOTS;
  },
};

const AMBIENTS: AmbientDef[] = [
  {
    // Grandma skates her loops round the table, knitting as she goes — and
    // waits while the player points at her.
    every: [400, 1400],
    run: async (ctx) => {
      // Chapter 2: at school. Chapter 3: by her chair until Kit has her can.
      if (inC3() ? !ctx.flag('c3CanTaken') : inC2()) return;
      if (sceneRunning(ctx) || pointedAt()) return;
      const g = ctx.actor('grandma');
      // While Dad stands by the bowl she skates round him, not through him.
      const target = leg === 3 && dadIn(ctx.state) ? LOOP_DAD : LOOP[leg];
      let over = false;
      void ctx.walkTo('grandma', target.x, target.y).then(() => (over = true));
      // Behind the table (where her hotspot is off) she's quick: Wheee!
      if (leg === 1) g.sprint = true;
      while (!over) {
        await pause(ctx, 120);
        if (!g.sprite.scene) return; // the room changed under her
        if (!over && (sceneRunning(ctx) || pointedAt())) g.stop();
      }
      if (Math.hypot(g.x - target.x, g.y - target.y) < 4) leg = (leg + 1) % LOOP.length;
    },
  },
  {
    // Now and then she enjoys it out loud.
    every: [18000, 32000],
    run: async (ctx) => {
      if (ctx.busy || (inC2() && !inC3())) return;
      // Chapter 3: only where she can be seen saying it.
      if (inC3() && (!ctx.flag('c3CanTaken') || !inView(ctx, ctx.actor('grandma').x))) return;
      await ctx.say('grandma', pick([t('Wheee!', 'Juhuuu!'), t('Click, click, click…', 'Klick, klick, klick …')]));
    },
  },
  {
    // Dad sings in the shower: the lamp swings, the cups rattle.
    every: [25000, 40000],
    run: async (ctx) => {
      // (Chapter 3 has its duet with the plant.)
      if (ctx.busy || inC3()) return;
      void houseShakes(ctx, 4, false);
      await ctx.say('dadvoice', t('La la la… la la la!', 'La la la … la la la!'));
    },
  },
  {
    // Steam curls up from the teapot.
    every: [300, 900],
    run: async (ctx) => {
      const s = ctx.layerObj('steam');
      s.setPosition(KI.teapot.x - 42, 204).setAlpha(0);
      await ctx.tween(s, { y: 190, alpha: 0.8, ease: 'Sine.easeOut' }, 1300, { skippable: false });
      await ctx.tween(s, { y: 172, alpha: 0, ease: 'Sine.easeIn' }, 1300, { skippable: false });
    },
  },
  {
    // Bubbles swims from one side of his bowl to the other.
    every: [1200, 3200],
    run: async (ctx) => {
      const f = ctx.layerObj('bubbles');
      const f3 = ctx.layerObj('bubbles3');
      const to = FISH_X - 9 + Math.random() * 18;
      f.setFlipX(to < f.x);
      f3.setFlipX(to < f.x);
      await ctx.tween([f, f3], { x: to, y: FISH_Y - 3 + Math.random() * 7, ease: 'Sine.easeInOut' }, 1600, { skippable: false });
    },
  },
  {
    // The clock's minute hand jumps.
    every: [5000, 11000],
    run: async (ctx) => {
      const h = ctx.layerObj('clockhand');
      await ctx.tween(h, { angle: 7 }, 80, { skippable: false });
      await ctx.tween(h, { angle: 0, ease: 'Back.easeOut' }, 420, { skippable: false });
    },
  },
  {
    // A drop from the wet ceiling, into the bucket.
    every: [1600, 3400],
    run: async (ctx) => {
      const d = ctx.layerObj('drop');
      d.setPosition(KI.drip.x - 4, KI.drip.y).setAlpha(1);
      await ctx.tween(d, { y: KI.drip.to - 12, ease: 'Quad.easeIn' }, 650, { skippable: false });
      d.setAlpha(0);
    },
  },
  {
    // The coin glints in the slit.
    every: [700, 2000],
    run: async (ctx) => {
      if (!ctx.flag('coinLost') || ctx.flag('moneyFound')) return;
      const c = ctx.layerObj('coin');
      await ctx.tween(c, { alpha: 0.25 }, 260, { skippable: false });
      await ctx.tween(c, { alpha: 1 }, 260, { skippable: false });
    },
  },
  { every: [14000, 26000], run: (ctx) => flyBird(ctx) },
  ...C3_AMBIENTS,
];

export const KITCHEN: RoomModule = {
  room,
  items: {
    fiftypence: {
      id: 'fiftypence',
      name: t('fifty pence', 'fünfzig Pence'),
      icon: 'icon-fiftypence',
      lookAt: t('Fifty pence. For a banana. Or…?', 'Fünfzig Pence. Für eine Banane. Oder …?'),
      combine: { peanut: t('No, Peanut. The money is for the market.', 'Nein, Peanut. Das Geld ist für den Markt.') },
    },
    scarf: {
      id: 'scarf',
      name: t('scarf', 'Schal'),
      icon: 'icon-scarf',
      lookAt: t('My new school scarf. Red and yellow, like my tie.', 'Mein neuer Schulschal. Rot und gelb, wie meine Krawatte.'),
      useNow: true,
      use: async (ctx) => {
        ctx.removeItem('scarf');
        ctx.setFlag('scarfOn');
        await ctx.repaint();
        await ctx.playerSay(SCARF_ON);
      },
      combine: { peanut: t('Peanut in a scarf? Funny. But no.', 'Peanut mit Schal? Lustig. Aber nein.') },
    },
    plate: {
      id: 'plate',
      name: t('plate', 'Teller'),
      icon: 'icon-plate',
      lookAt: t('A plate. A white plate.', 'Ein Teller. Ein weißer Teller.'),
      combine: { peanut: t("Peanut on a plate? He isn't breakfast!", 'Peanut auf einem Teller? Er ist doch kein Frühstück!') },
    },
  },
  dialogs: { ...DIALOGS, ...DIALOGS3, ...DIALOGS4 },
  icons: KITCHEN_ICONS,
  devScenes: [
    devScene('kitchen', 'Kitchen · first visit', 'kitchen', 'stairs', { ...BEDROOM_DONE, 'once:kitchenIntro': false }, ['phone', 'peanut', 'pencilcase']),
    devScene('kitchen-coin', 'Kitchen · coin behind the oven', 'kitchen', 'stairs', { ...BEDROOM_DONE, coinLost: true }, ['phone', 'peanut', 'pencilcase']),
    devScene('kitchen-toast', 'Kitchen · toast on the ceiling', 'kitchen', 'stairs', { ...BEDROOM_DONE, coinLost: true, toastUp: true }, ['phone', 'peanut', 'pencilcase', 'plate']),
    devScene(
      'kitchen-done',
      'Kitchen · ready to leave',
      'kitchen',
      'frontdoor',
      { ...BEDROOM_DONE, coinLost: true, moneyFound: true, grandmaGlasses: true, scarfTaken: true, scarfOn: true, breakfastDone: true, plateOnTable: true },
      ['phone', 'peanut', 'pencilcase', 'fiftypence']
    ),
    devScene('c2-kitchen', 'Ch2 · kitchen (Dad in the shower)', 'kitchen', 'frontdoor', { ...C2_SCHOOL, 'once:c2Kitchen': false }, I2),
    devScene('c3-kitchen', 'Ch3 · kitchen arrival (Grandma, the can)', 'kitchen', 'stairs', { ...C3_ATTIC, 'once:c3Kitchen': false }, I3A),
    devScene('c3-kitchen-wanda', 'Ch3 · Wanda here, Dad in the shower', 'kitchen', 'stairs', { ...C3_KITCHEN, 'once:c3Bubbles': false }, I3K),
    devScene('c3-dad-out', 'Ch3 · Dad out of the shower (a raisin)', 'kitchen', 'stairs', C3_DAD, [...I3K, 'soap']),
    devScene('c3-ripped', 'Ch3 · the trousers ripped', 'kitchen', 'stairs', { ...C3_DAD, c3TrousersRipped: true }, [...IEND, 'rippedtrousers', 'bandphoto', 'turbohair', 'wateringcan', 'soap']),
    devScene('c3-viking', 'Ch3 · THE VIKING comes down', 'kitchen', 'stairs', { ...C3_DAD, c3TrousersRipped: true, c3TrousersWoolly: true, 'once:wordHose': false }, I3D),
    devScene('c3-flask', 'Ch3 · the flask at the front door', 'kitchen', 'frontdoor', { ...C3_DADREADY, 'once:wordBecome': false }, I3D),
  ],
};
