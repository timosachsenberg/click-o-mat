import { ROOM_H } from '../../engine/constants';
import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import {
  Layer,
  type AmbientDef,
  type AssetManifest,
  type DialogDef,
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
import type { RoomModule } from '../module';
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
import { C3_EASY, ROOF_TURN, c3, c3Items, giveRoofTurn, roofStarter } from '../c3';
import { c4, c4Enter } from '../c4';
import { DAD_CAST } from '../art/cast/dad';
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
  await ctx.walkTo('player', DOORSTEP.x, DOORSTEP.y);
  ctx.face('player', 'up');
  ctx.sfx('open');
  await ctx.goToRoom('market', 'home');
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
            script: (ctx) => grandma(ctx, t("In-line skating is my sport, dear! I'm in a club!", 'Inlineskaten ist mein Sport, Schätzchen! Ich bin in einem Verein!')),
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
  void ctx.animate('player', 'walk');
  await ctx.tween(p.sprite, { x: STAIRS_SPOT.x, y: STAIRS_SPOT.y }, 800);
  ctx.animate('player', null);
  await ctx.walkTo('player', entry.x + 20, entry.y - 10);
}

async function climbStairs(ctx: ScriptContext): Promise<void> {
  // Up the stairs, behind the banister.
  ctx.face('player', 'left');
  void ctx.animate('player', 'walk');
  await ctx.tween(ctx.player.sprite, { x: STAIRS_TOP.x, y: STAIRS_TOP.y }, 900);
  ctx.animate('player', null);
  await ctx.goToRoom('bedroom', 'door');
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

/** For any item at all (a hotspot's `onItem` table). */
const anyItem = (r: ScriptOrLine): Record<string, ScriptOrLine> => new Proxy({}, { get: (_o, k) => (typeof k === 'string' ? r : undefined) });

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
      lookat: t("Grandma's trophy. She's number one in her skating club!", 'Omas Pokal. Sie ist die Nummer eins in ihrem Inliner-Verein!'),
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

const room: RoomDef = {
  id: 'kitchen',
  name: t('the kitchen', 'die Küche'),
  size: { w: KI.w, h: KI.h },

  layers: [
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
  ],

  walkArea: [P(18, 346), P(296, 346), P(296, 362), P(452, 362), P(452, 346), P(1262, 346), P(1268, 444), P(12, 444)],
  holes: [TABLE_HOLE],
  scaling: { yTop: 345, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },

  music: 'home',

  // Chapter 2 adds Wanda's casts and Kit's phone poses, and its actors;
  // chapter 3 Dad and the plant's voice.
  get assets() {
    if (inC3()) return withC2Casts(ASSETS3);
    return inC2() ? withC2Casts(ASSETS) : ASSETS;
  },

  entries: {
    stairs: { x: 130, y: 410, facing: 'right' },
    frontdoor: { x: 1180, y: 410, facing: 'left' },
  },

  get actors() {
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
    if (c4(ctx.state)) return c4Enter(ctx, 'kitchen');
    const ch2 = ctx.flag('c2Started');
    const ch3 = c3(ctx.state);
    const byFrontDoor = Math.hypot(ctx.player.x - room.entries.frontdoor.x, ctx.player.y - room.entries.frontdoor.y) < 4;
    if (ch2 && !ch3) ctx.place('grandma', -300, 410);
    if (ch2) placeWanda(ctx);
    if (ch3) placeC3(ctx);
    if (ch3) {
      // The first time, Grandma greets Kit while she is still on the stairs.
      const down = downStairs(ctx);
      if (on3(ctx.state, 'once:c3Kitchen')) await down;
      return startC3(ctx, down);
    }
    await downStairs(ctx);
    // The intro loses the coin: without it there is no K1 (and the dev
    // scenes of the bedroom mark every intro as seen).
    if (!ctx.flag('coinLost')) ctx.setFlag('once:kitchenIntro', false);
    await ctx.once('kitchenIntro', intro);
    if (ch2) await ctx.once('c2Kitchen', (c) => c2Arrival(c, byFrontDoor));
  },

  onExit: async () => {
    dropTurn();
    dadGoing = null;
  },

  ambients: [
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
  ],

  hotspots: HOTSPOTS,
};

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
  dialogs: { ...DIALOGS, ...DIALOGS3 },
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
