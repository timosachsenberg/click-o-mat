import { ROOM_H } from '../../engine/constants';
import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { Layer, type AssetManifest, type DialogDef, type HotspotDef, type LayerDef, type Rect, type RoomActorPlacement, type RoomDef, type ScriptOrLine, type Vec2 } from '../../engine/types';
import { group } from '../../game/art/toon';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { BEDROOM_DONE, C2_SCHOOL, I2, devScene } from '../dev';
import { placeWanda, talkToDad as talkToDad2, wandaHotspot, wandaInView, withC2Actors, withC2Casts } from '../c2';
import {
  BASKET_BOX,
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
    walkTo: P(110, 352),
    facing: 'left',
    on: {
      lookat: t('A little door under the stairs.', 'Eine kleine Tür unter der Treppe.'),
      open: t('A mop and an old ball. Nothing for school.', 'Ein Wischmopp und ein alter Ball. Nichts für die Schule.'),
    },
  },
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
      if (c2(s)) return false;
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
}

// ---- the room ----------------------------------------------------------------------------------

const toastIn = (s: GameState) => !s.getFlag('toastUp') && !s.getFlag('breakfastDone');
const WIN = KI.window;

const ASSETS: AssetManifest = {
  svgImages: FISH_FRAMES,
  anims: [{ key: 'kitchen-bubbles', textures: FISH_FRAMES.map((f) => f.key), frameRate: 3 }],
};

const ACTORS: RoomActorPlacement[] = [
  { id: 'grandma', x: LOOP[2].x, y: LOOP[2].y, facing: 'left' },
  // Dad's voice comes from the pipe, up at the ceiling.
  { id: 'dadvoice', x: KI.pipe.x, y: 150 },
  { id: 'peanut', x: -300, y: 400 },
  { id: 'peanutonkit', x: -300, y: 400 },
];

const FISH_X = KI.bowl.x - FISH.w / 2;
const FISH_Y = KI.bowl.y - 4;

const room: RoomDef = {
  id: 'kitchen',
  name: t('the kitchen', 'die Küche'),
  size: { w: KI.w, h: KI.h },

  layers: [
    // The garden behind the window, a bird crossing it, then the backdrop.
    roomLayer('garden', Layer.BEHIND, R(WIN.x - 12, WIN.y - 12, WIN.w + 24, WIN.h + 24), garden()),
    { id: 'bird', depth: Layer.BEHIND, x: WIN.x + WIN.w + 20, y: WIN.y + 50, w: 30, h: 16, svg: bird(), alpha: 0 },
    { id: 'bg', depth: Layer.BEHIND, x: 0, y: 0, w: KI.w, h: KI.h, svg: kitchenBg() },
    roomLayer('fridgeopen', Layer.BEHIND, R(130, 236, 170, 110), fridgeOpen(), { visible: () => false }),
    roomLayer('coin', Layer.BEHIND, R(440, 312, 30, 26), coinGlint(), { visible: (s) => !!s.getFlag('coinLost') && !s.getFlag('moneyFound') }),
    // Bubbles in his bowl (the glass's shine goes over him).
    { id: 'bubbles', depth: Layer.BEHIND, x: FISH_X, y: FISH_Y, anim: 'kitchen-bubbles' },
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
    { id: 'rollcoin', depth: Layer.BEHIND, x: 0, y: 0, w: 14, h: 14, svg: rollingCoin(), visible: () => false },
    // Occluders: the oven's front corner (Peanut goes behind it into the
    // slit), the banister (Kit climbs behind it), the table and its chairs.
    roomLayer('ovenside', KI.oven.front + 1, R(422, 262, 28, 98), ovenSlice()),
    roomLayer('banister', KI.base + 10, R(-24, 40, 204, 312), banister()),
    { id: 'dust', depth: DUST_DEPTH, x: DUST.x - 45, y: DUST.y - 35, w: 90, h: 70, svg: dustPuff(), visible: () => false },
    // The table (with the toaster, and Kit's plate in front of it).
    roomLayer('table', KI.table.feet + 2, R(680, 270, 220, 145), (s) => table(toastIn(s), !!s.getFlag('plateOnTable'), !!s.getFlag('breakfastDone'))),
    { id: 'flytoast', depth: KI.table.feet + 3, x: 0, y: 0, w: FLY_BOX.w, h: FLY_BOX.h, svg: flyingToast(), visible: () => false },
    // The morning sun through the window, and its warmth on everything.
    roomLayer('sunbeam', Layer.FRONT, R(520, 96, 390, 354), sunbeam(), { alpha: 0.36 }),
    { id: 'light', depth: Layer.FRONT, x: 0, y: 0, w: KI.w, h: KI.h, svg: `<rect width="${KI.w}" height="${KI.h}" fill="#fff0c0"/>`, alpha: 0.05 },
  ],

  walkArea: [P(18, 346), P(296, 346), P(296, 362), P(452, 362), P(452, 346), P(1262, 346), P(1268, 444), P(12, 444)],
  holes: [TABLE_HOLE],
  scaling: { yTop: 345, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },

  music: 'home',

  // Chapter 2 adds Wanda's casts and Kit's phone poses, and its actors.
  get assets() {
    return inC2() ? withC2Casts(ASSETS) : ASSETS;
  },

  entries: {
    stairs: { x: 130, y: 410, facing: 'right' },
    frontdoor: { x: 1180, y: 410, facing: 'left' },
  },

  get actors() {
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
    const ch2 = ctx.flag('c2Started');
    const byFrontDoor = Math.hypot(ctx.player.x - room.entries.frontdoor.x, ctx.player.y - room.entries.frontdoor.y) < 4;
    if (ch2) {
      ctx.place('grandma', -300, 410);
      placeWanda(ctx);
    }
    await downStairs(ctx);
    // The intro loses the coin: without it there is no K1 (and the dev
    // scenes of the bedroom mark every intro as seen).
    if (!ctx.flag('coinLost')) ctx.setFlag('once:kitchenIntro', false);
    await ctx.once('kitchenIntro', intro);
    if (ch2) await ctx.once('c2Kitchen', (c) => c2Arrival(c, byFrontDoor));
  },

  ambients: [
    {
      // Grandma skates her loops round the table, knitting as she goes — and
      // waits while the player points at her.
      every: [400, 1400],
      run: async (ctx) => {
        if (inC2() || sceneRunning(ctx) || pointedAt()) return;
        const g = ctx.actor('grandma');
        const target = LOOP[leg];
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
        if (ctx.busy || inC2()) return;
        await ctx.say('grandma', pick([t('Wheee!', 'Juhuuu!'), t('Click, click, click…', 'Klick, klick, klick …')]));
      },
    },
    {
      // Dad sings in the shower: the lamp swings, the cups rattle.
      every: [25000, 40000],
      run: async (ctx) => {
        if (ctx.busy) return;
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
  dialogs: DIALOGS,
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
  ],
};
