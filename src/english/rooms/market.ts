import { engine } from '../../engine/Engine';
import type { ScriptContext } from '../../engine/ScriptContext';
import { Layer, type AssetManifest, type DialogDef, type DialogNode, type HotspotDef, type ItemDef, type LayerDef, type RoomActorPlacement, type RoomDef } from '../../engine/types';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { C2_CAPSULE, C2_SCHOOL, C2_STEPS, I2, I3, KITCHEN_DONE, devScene } from '../dev';
import { AWAY, EASY, dropTurn, easy, giveTurn, goalLines, placeWanda, turnTaken, wandaHotspot, wandaSay, withC2Actors, withC2Casts, wordGag } from '../c2';
import { KIT_HAIR_TOP } from '../art/cast/kit';
import { BELLOWS_ACTOR } from '../art/cast/bellows';
import {
  BAG50,
  BAG50_FRAMES,
  BLINK,
  BLINK_SIT,
  BOAT,
  BRIDGE_PEOPLE,
  BUNTING,
  BUNTING_FRAMES,
  CLOCK_FACE,
  COUNTER,
  CROWD_STEPS,
  CROWD_STEPS_FRAMES,
  CROWD_L,
  CROWD_R,
  DUCKS,
  FOOTPRINTS,
  GIANT,
  GIANT_FRAMES,
  MARKET_ICONS,
  MK,
  PIGEON,
  PIGEON_FRAMES,
  SIT_FEET,
  SOLDOUT,
  STATUE,
  STATUE_BOX,
  STATUE_SIT,
  STEPS,
  STEVE_STALL,
  STEVE_STALL_FEET,
  TOY_WINDOW,
  bag50Art,
  blinkArt,
  boatArt,
  busArt,
  clockFaceArt,
  counterArt,
  crowdBridgeArt,
  crowdFrames,
  cut,
  ducksArt,
  farLayer,
  footprintsArt,
  lightArt,
  soldoutArt,
  statueBox,
  statueSitting,
  statueStanding,
  stepsArt,
  steveStallArt,
  streetLayer,
  toyEmptyArt,
} from '../art/market';

/**
 * Crumpet Street Market, 8:20 (spec 2.3; puzzle steps M1–M3). Kit comes out
 * of the green front door of number 21 with Peanut in her hair and fifty
 * pence in her pocket — and has to get onto Mum's bus, number 30.
 *
 * - The escape (region from x 380, once): Peanut smells the peanuts, toots
 *   and dives into the "50" bag (`peanutEscaped`; −peanut).
 * - M1: Mr Bellows sells the "50" bag — if Kit says FIFTY, not fifteen
 *   (`peanutBought`; −fiftypence, +peanut, +peanuts).
 * - M2: the crowd around the silver man blocks the pavement; Peanut, shown
 *   a "mouse", toots it apart (`crowdParted`: they all run to the canal to
 *   look for the elephant, and the walk area opens to the bus stop).
 * - M3: buses 13 and 30 take turns at the stop (an ambient loop, module
 *   state, not flags); bus 30 takes Kit to school (`busTaken` → canteen).
 *
 * Chapter 2 (spec 2.4; steps M1–M2), the same market at 9:30: Peanut, as big
 * as a house, sits in the canal behind the Underground station with Mrs
 * Twigg on his head; the peanuts are sold out, and eight people with phones
 * block the towpath steps. M1: Steve is sad, Kit cheers him up (`steve2`:
 * `steveSadTold`, `steveHappy`). M2: quiet Mr Bellows can move the crowd, but
 * who watches his stall? Steve can (`bellows2`: `bellowsAsked`, then
 * `makeWay`: `stepsFree`). The steps lead to the canal once Kit has the
 * capsule (`capsuleTraded`). Every chapter-2 change is gated by `c2Started`:
 * the chapter-2 scenes, dialogs, hotspots, layers and verbs are grouped below
 * (`enterC2`, `firstArrival`, `makeWay`, `C2_DIALOGS_MARKET`, `C2_HOTSPOTS`,
 * `C2_STREET_LAYERS`, `withC2Verbs`).
 *
 * Peanut jumping from Kit's hair into the bag and back is the tiny `peanut`
 * actor. Its feet give its depth and size, so in the air it keeps them low
 * (in front of the counter, then just behind the "50" bag, which sorts at the
 * counter's front) and is drawn higher up by moving the sprite's origin.
 */

const W = MK.w;
const OFF = -300;

// ---- where things are ------------------------------------------------------------------

/** Where Kit stands to talk to Mr Bellows: at the left end of the counter,
 *  just outside the escape region (so "Give Peanut to Mr Bellows" can happen). */
const BELLOWS_SPOT = { x: 364, y: 394 };
/** In front of the peanut bags. */
const BAGS_SPOT = { x: 626, y: 384 };
/** The edge of the crowd. */
const CROWD_SPOT = { x: 776, y: 400 };
/** At the bus stop, just left of a stopped bus's front. */
const BUS_SPOT = { x: 1338, y: 392 };
/** The bus layers wait off the right edge. */
const BUS_OFF = 1640;
/** The boat layer starts hidden behind the toy shop and ends behind the newsagent. */
const BOAT_X0 = 886;
const BOAT_X1 = 1356;

/** The room's scaling band (also used to size Peanut in the air). */
const SCALING = { yTop: 350, scaleTop: 0.9, yBottom: 445, scaleBottom: 1.1 };
const scaleAt = (y: number): number =>
  SCALING.scaleTop + (SCALING.scaleBottom - SCALING.scaleTop) * Math.min(1, Math.max(0, (y - SCALING.yTop) / (SCALING.yBottom - SCALING.yTop)));

/** Where tiny Peanut's feet rest on Kit's hair: frame px from the top of her
 *  frame (the top of her hair cloud facing front, where `peanutonkit` sits,
 *  plus how deep he sinks into the curls). */
const KIT_SEAT = KIT_HAIR_TOP.front[1] + 6;
/** The "50" bag's open top (Peanut's feet when he sits in it) and how deep he
 *  goes to vanish inside it. */
const BAG_RIM = 233;
const BAG_DEEP = 270;
/** Peanut's depth in the air: in front of the counter (it sorts at 349), and
 *  behind the "50" bag (also 349) but in front of Mr Bellows (346). */
const FRONT_OF_COUNTER = 352;
const IN_BAG = 348;

/** A voice actor's feet for a speech line ending at `bottom` (the blank voice
 *  frame is 120 high; its scale follows the room's scaling band). */
function vy(bottom: number): number {
  if (bottom + 112 <= 350) return bottom + 112;
  const y = (bottom + 112 - (24 * 350) / 95) / (1 - 24 / 95);
  return y <= 445 ? y : bottom + 136;
}

type FlagState = { getFlag: (k: string) => unknown };
/** Chapter 2 has started (every chapter-2 change hangs on it). */
const c2 = (s: FlagState | undefined = engine.state): boolean => !!s?.getFlag('c2Started');
const on = (s: FlagState, k: string): boolean => !!s.getFlag(k);
/** Chapter 2: Steve stands proudly on his box (M1 done, the steps not free yet). */
const steveOnBox = (s: FlagState): boolean => c2(s) && on(s, 'steveHappy') && !on(s, 'stepsFree');
/** Chapter 2: where Mr Bellows is: his stall, the top of the steps, or away (at the canal). */
const bellowsAt = (s: FlagState): 'stall' | 'steps' | 'away' =>
  !c2(s) || !on(s, 'stepsFree') ? 'stall' : on(s, 'clubHere') ? 'away' : 'steps';

// ---- module state (staging only: never saved, reset on every visit) ---------------------

type BusPhase = 'none' | 'arriving' | 'stopped' | 'leaving';
const bus = {
  /** Bumped on room entry: a loop from an earlier visit stops. */
  visit: 0,
  /** The bus at the stop, arriving or leaving (0: none). */
  here: 0 as 0 | 13 | 30,
  phase: 'none' as BusPhase,
  /** Kit is getting on: the loop leaves the bus to the boarding scene. */
  boarding: false,
  /** A scene talks to the bus: it waits. */
  hold: 0,
  next: 13 as 13 | 30,
  /** Mum has called "Kit? KIT?" this visit. */
  mumCalled: false,
};

/** Is a bus standing at the stop right now (0: none)? */
const busStopped = (): 0 | 13 | 30 => (bus.phase === 'stopped' ? bus.here : 0);

/** The boat layer while it passes (its hotspot follows it). */
let boatObj: { x: number } | null = null;
/** The crowd is being staged (M2): the sway leaves it alone. */
let crowdStaged = false;
let shout = 0;

interface Pigeon {
  id: string;
  x: number;
  y: number;
  away: boolean;
}
const PIGEONS: Pigeon[] = [
  { id: 'pigeon1', x: 330, y: 432, away: false },
  { id: 'pigeon2', x: 712, y: 420, away: false },
  { id: 'pigeon3', x: 1236, y: 384, away: false },
];

// ---- texts used more than once ---------------------------------------------------------

const TOOT = () => t('Toot!', 'Töröö!');
const MONEY_FIRST = () => t('HEY! MONEY FIRST!', 'HEY! ERST DAS GELD!');
const NO_WATER = () => t('No, Peanut! No water!', 'Nein, Peanut! Kein Wasser!');
const HOW_MANY = () => t('HOW MANY?', 'WIE VIELE?');
const NOT_FOR_BIRDS = () => t('No. These are for Peanut.', 'Nein. Die sind für Peanut.');
const PAY_BELLOWS = t('I must pay Mr Bellows.', 'Ich muss Herrn Bellows bezahlen.');
const STATION_CLOSED = t('The station is closed.', 'Die Station ist geschlossen.');
// Chapter 2.
const MY_MOBILE = () => t("I've got my mobile phone.", 'Ich hab doch mein Handy.');
const NO_TIME_CANAL = () => t('No time. Peanut is in the canal!', 'Keine Zeit. Peanut ist im Kanal!');
const NOT_NOW = () => t('Not now. Peanut first!', 'Nicht jetzt. Zuerst Peanut!');
const NOT_NICE = () => t("No. That isn't nice!", 'Nein. Das ist nicht nett!');
const NOT_ON_BRIDGE = () => t("Peanut isn't on the bridge. He's in the canal. I need the steps.", 'Peanut ist nicht auf der Brücke. Er ist im Kanal. Ich brauche die Treppe.');
const BUS_NO = () => t('Bus thirty goes to school. But Peanut is HERE!', 'Der Bus dreißig fährt zur Schule. Aber Peanut ist HIER!');
const WATCHING_ELEPHANT = () => t("Shhh! We're watching an elephant!", 'Pssst! Wir schauen einem Elefanten zu!');

// ---- staging helpers -------------------------------------------------------------------

/** May an ambient speak or start a scene? Not during a scene or dialog, and
 *  not behind the options menu or the dev picker (they cover the room). */
const idle = (ctx: ScriptContext): boolean => !ctx.busy && !engine.dialogMode && !engine.menuOpen;

/** Is room x `x` on screen (with a margin), so a line said there is seen
 *  coming from its speaker? */
function onScreen(ctx: ScriptContext, x: number, margin = 40): boolean {
  const v = ctx.scene.cameras.main.worldView;
  return x >= v.x + margin && x <= v.right - margin;
}

/** A pause that Esc doesn't cut short (for ambients). */
function pause(ctx: ScriptContext, ms: number): Promise<void> {
  return new Promise((resolve) => ctx.scene.time.delayedCall(ms, resolve));
}

/** Peanut peeks out of Kit's hair (Kit faces the player). */
function peanutOnKit(ctx: ScriptContext): void {
  const p = ctx.player;
  ctx.face('player', 'down');
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
}

function peanutAway(ctx: ScriptContext): void {
  ctx.animate('peanutonkit', null);
  ctx.place('peanutonkit', OFF, 400, 'down');
}

/** Tiny Peanut in the air: the `peanut` actor with its feet — its depth and
 *  size — at `depth`, but drawn with the feet at `feet`. */
interface Air {
  x: number;
  feet: number;
  depth: number;
}

function putAir(ctx: ScriptContext, a: Air): void {
  const s = ctx.actor('peanut').sprite;
  s.setPosition(a.x, a.depth);
  s.setOrigin(0.5, 1 + (a.depth - a.feet) / (s.height * scaleAt(a.depth)));
}

/** Tween Peanut through the air: x and depth straight, his feet up to `apex`
 *  and down again. */
async function fly(ctx: ScriptContext, a: Air, to: Air, apex: number, ms: number): Promise<void> {
  const onUpdate = () => putAir(ctx, a);
  await Promise.all([
    ctx.tween(a, { x: to.x, depth: to.depth, onUpdate }, ms),
    (async () => {
      await ctx.tween(a, { feet: apex, ease: 'Quad.easeOut', onUpdate }, ms * 0.5);
      await ctx.tween(a, { feet: to.feet, ease: 'Quad.easeIn', onUpdate }, ms * 0.5);
    })(),
  ]);
  putAir(ctx, a);
}

/** Where Peanut sits on Kit's hair, as an Air position. */
function kitSeat(ctx: ScriptContext): Air {
  const p = ctx.player;
  return { x: p.x, depth: p.y + 1, feet: p.y + 1 - (p.sprite.height - KIT_SEAT) * p.sprite.scaleY };
}

/** Peanut leaves Kit's hair: `peanutonkit` goes, the tiny `peanut` takes his place. */
function launchFromKit(ctx: ScriptContext, facing: 'left' | 'right'): Air {
  const a = kitSeat(ctx);
  peanutAway(ctx);
  ctx.place('peanut', a.x, a.depth, facing);
  putAir(ctx, a);
  ctx.animate('peanut', 'walk');
  return a;
}

/** The tiny `peanut` off the stage again, its origin back at its feet. */
function peanutGone(ctx: ScriptContext): void {
  const pe = ctx.actor('peanut');
  ctx.animate('peanut', null);
  pe.sprite.setOrigin(0.5, 1);
  ctx.place('peanut', OFF, 400, 'down');
}

/** Put the voices where their speakers are drawn, by state. */
function placeVoices(ctx: ScriptContext): void {
  if (c2(ctx.state)) {
    placeVoicesC2(ctx);
    return;
  }
  const parted = !!ctx.flag('crowdParted');
  ctx.place('statue', parted ? SIT_FEET.x : MK.statue.x, vy(parted ? 268 : 162), 'down');
  ctx.place('crowdvoice', parted ? 1226 : 944, vy(parted ? 194 : 262), 'down');
  ctx.place('peanutvoice', MK.bags.b50.x, vy(226), 'down');
  ctx.place('mumvoice', MK.bus.x + 60, vy(180), 'down');
  ctx.place('drivervoice', MK.bus.x + 60, vy(180), 'down');
}

/** Chapter 2's voices: Steve where he is drawn (on the pavement, on his box,
 *  at the stall), the crowd on the steps, and the far voices at the giant. */
function placeVoicesC2(ctx: ScriptContext): void {
  const s = ctx.state;
  if (on(s, 'stepsFree')) ctx.place('statue', STEVE_STALL_FEET.x, vy(198), 'down');
  else if (on(s, 'steveHappy')) ctx.place('statue', MK.statue.x, vy(162), 'down');
  else ctx.place('statue', SIT_FEET.x, vy(268), 'down');
  ctx.place('crowdvoice', 1120, vy(284), 'down');
  ctx.place('peanutvoice', 1290, vy(40), 'down');
  ctx.place('twiggvoice', 1250, vy(56), 'down');
  ctx.place('mumvoice', MK.bus.x + 60, vy(180), 'down');
  ctx.place('drivervoice', MK.bus.x + 60, vy(180), 'down');
}

/** Steve standing on his box: chapter 1 before the crowd parts; chapter 2
 *  once he is happy again, until he minds the stall. */
const statueVisible = (s: FlagState): boolean => !on(s, 'crowdParted') || steveOnBox(s);
/** Steve sitting on the pavement, "BACK IN FIVE MINUTES": chapter 1 after the
 *  crowd parts; chapter 2 until he is happy again. */
const statueSitVisible = (s: FlagState): boolean => on(s, 'crowdParted') && !(c2(s) && on(s, 'steveHappy'));

/** The silver man blinks (a two-frame flash of his lids). Not while he
 *  minds the stall (chapter 2). */
async function blink(ctx: ScriptContext, skippable: boolean): Promise<void> {
  if (c2(ctx.state) && ctx.flag('stepsFree')) return;
  const o = ctx.layerObj(statueVisible(ctx.state) ? 'blink' : 'blinkSit');
  o.setAlpha(1);
  if (skippable) await ctx.wait(170);
  else await pause(ctx, 150);
  o.setAlpha(0);
}

// ---- the escape ----------------------------------------------------------------------

async function escapeScene(ctx: ScriptContext): Promise<void> {
  peanutOnKit(ctx);
  await ctx.wait(300);
  await ctx.animate('peanutonkit', 'sniff');
  await ctx.say('peanutonkit', t('Sniff, sniff…', 'Schnupper, schnupper …'));
  await ctx.animate('peanutonkit', 'toot');
  await ctx.say('peanutonkit', t('TOOT!', 'TÖRÖÖ!'));
  // Out of her hair, over the counter, head first into the "50" bag.
  const bx = MK.bags.b50.x;
  const dir = ctx.player.x < bx ? 'right' : 'left';
  const a = launchFromKit(ctx, dir);
  const turn = (async () => {
    await ctx.wait(160);
    ctx.face('player', dir);
  })();
  await fly(ctx, a, { x: bx, feet: BAG_RIM, depth: FRONT_OF_COUNTER }, Math.min(a.feet, BAG_RIM) - 30, 950);
  await turn;
  // In he goes: behind the bag's front, and down.
  a.depth = IN_BAG;
  putAir(ctx, a);
  await ctx.tween(a, { feet: BAG_DEEP, ease: 'Quad.easeIn', onUpdate: () => putAir(ctx, a) }, 280);
  peanutGone(ctx);
  ctx.removeItem('peanut');
  ctx.setFlag('peanutEscaped');
  await ctx.repaint();
  await ctx.playerSay(t('Peanut! Come back!', 'Peanut! Komm zurück!'));
  await ctx.say('peanutvoice', t('toot!', 'töröö!'));
}

// ---- M1: fifty, not fifteen ------------------------------------------------------------

async function buyScene(ctx: ScriptContext): Promise<void> {
  await ctx.say('bellows', t('AH! FIFTY! FIFTY P, PLEASE!', 'AH! FÜNFZIG! FÜNFZIG PENCE, BITTE!'));
  ctx.removeItem('fiftypence');
  ctx.sfx('pickup');
  await ctx.wait(300);
  // The bag opens — out pops Peanut, cheeks full of peanuts.
  const bx = MK.bags.b50.x;
  const p = ctx.player;
  ctx.face('player', p.x < bx ? 'right' : 'left');
  const a: Air = { x: bx, depth: IN_BAG, feet: BAG_DEEP };
  ctx.place('peanut', bx, IN_BAG, p.x < bx ? 'left' : 'right');
  putAir(ctx, a);
  await ctx.tween(a, { feet: BAG_RIM - 4, ease: 'Back.easeOut', onUpdate: () => putAir(ctx, a) }, 380);
  putAir(ctx, a);
  ctx.place('peanutvoice', bx, vy(BAG_RIM - 34), 'down');
  await ctx.animate('peanut', 'toot');
  await ctx.say('peanutvoice', TOOT());
  ctx.place('peanutvoice', bx, vy(226), 'down');
  // Back onto Kit's hair.
  ctx.animate('peanut', 'walk');
  ctx.face('player', 'down');
  a.depth = FRONT_OF_COUNTER;
  putAir(ctx, a);
  const seat = kitSeat(ctx);
  await fly(ctx, a, seat, Math.min(seat.feet, BAG_RIM) - 30, 950);
  peanutGone(ctx);
  peanutOnKit(ctx);
  ctx.addItem('peanut', { silent: true });
  ctx.addItem('peanuts');
  ctx.setFlag('peanutBought');
  await ctx.repaint();
  await ctx.playerSay(t('Peanut! You like peanuts!', 'Peanut! Du magst Erdnüsse!'));
  peanutAway(ctx);
}

// ---- M2: the big noise ----------------------------------------------------------------

async function crowdScene(ctx: ScriptContext): Promise<void> {
  peanutOnKit(ctx);
  await ctx.wait(200);
  await ctx.playerSay(t('Peanut… look! A MOUSE!', 'Peanut … schau! Eine MAUS!'));
  // The crowd stops swaying: a sway tween still running would pull the
  // halves back while they part.
  crowdStaged = true;
  const l = ctx.layerObj('crowdL');
  const r = ctx.layerObj('crowdR');
  for (const o of [l, r]) for (const tw of ctx.scene.tweens.getTweensOf(o)) tw.complete();
  l.setPosition(CROWD_L.x, CROWD_L.y);
  r.setPosition(CROWD_R.x, CROWD_R.y);
  const st = ctx.layerObj('statue');
  const sit = ctx.layerObj('statueSit');
  await ctx.animate('peanutonkit', 'toot');
  ctx.shake(1500, 0.02);
  ctx.sfx('toot');
  // The crowd jumps apart like a curtain; the silver man topples off his box
  // (turning round his feet).
  st.setOrigin((MK.statue.x - STATUE.x) / STATUE.w, (MK.statue.box - STATUE.y) / STATUE.h).setPosition(MK.statue.x, MK.statue.box);
  const parting = Promise.all([
    ctx.tween(l, { x: CROWD_L.x - 26, ease: 'Back.easeOut' }, 460),
    ctx.tween(r, { x: CROWD_R.x + 64, ease: 'Back.easeOut' }, 460),
    ctx.tween(l, { y: CROWD_L.y - 16, ease: 'Quad.easeOut', yoyo: true }, 200),
    ctx.tween(r, { y: CROWD_R.y - 16, ease: 'Quad.easeOut', yoyo: true }, 200),
    (async () => {
      await ctx.tween(st, { angle: 16, x: MK.statue.x + 14, y: MK.statue.box + 10, ease: 'Quad.easeIn' }, 320);
      sit.setVisible(true).setAlpha(0);
      await Promise.all([ctx.tween(st, { alpha: 0 }, 160), ctx.tween(sit, { alpha: 1 }, 160)]);
    })(),
  ]);
  await ctx.say('peanutonkit', t('TOOOOOOT!', 'TÖRÖÖÖÖÖÖ!'));
  await parting;
  await ctx.animate('peanutonkit', null);
  ctx.place('statue', SIT_FEET.x, vy(268), 'down');
  await ctx.say('statue', t('I moved! Oh no, I moved!', 'Ich hab mich bewegt! Oh nein, ich hab mich bewegt!'));
  await ctx.say('crowdvoice', t('An elephant?! Where?', 'Ein Elefant?! Wo?'));
  await ctx.say('crowdvoice', t('In the canal!', 'Im Kanal!'));
  // Off they run, to the bridge: right, out of the picture, then they are
  // on the bridge (`crowdbridge`).
  const right = ctx.scene.cameras.main.worldView.right;
  const hop = (o: typeof l, y: number) => ctx.tween(o, { y: y - 8, ease: 'Sine.easeOut', yoyo: true, repeat: 3 }, 150);
  await Promise.all([
    ctx.tween(l, { x: Math.max(CROWD_L.x + 420, right + 10), ease: 'Quad.easeIn' }, 1250),
    ctx.tween(r, { x: Math.max(CROWD_R.x + 300, right + 10), ease: 'Quad.easeIn' }, 1050),
    hop(l, CROWD_L.y),
    hop(r, CROWD_R.y),
  ]);
  ctx.setFlag('crowdParted');
  ctx.layerObj('crowdbridge').setAlpha(0);
  await ctx.repaint();
  l.setPosition(CROWD_L.x, CROWD_L.y);
  r.setPosition(CROWD_R.x, CROWD_R.y);
  crowdStaged = false;
  await ctx.tween(ctx.layerObj('crowdbridge'), { alpha: 1 }, 500);
  placeVoices(ctx);
  ctx.face('player', 'down');
  if (ctx.hasItem('peanuts')) {
    await ctx.playerSay(t('Sorry, Peanut. No mouse. Here, a peanut for you.', 'Tut mir leid, Peanut. Keine Maus. Hier, eine Erdnuss für dich.'));
  } else {
    await ctx.playerSay(t('Sorry, Peanut. No mouse.', 'Tut mir leid, Peanut. Keine Maus.'));
  }
  await ctx.say('peanutonkit', TOOT());
  peanutAway(ctx);
}

// ---- M3: the buses -------------------------------------------------------------------

const busLayer = (n: 13 | 30): string => (n === 13 ? 'bus13' : 'bus30');

/** Off it goes: left along the road, then down round the bend. */
async function busLeave(ctx: ScriptContext, n: 13 | 30, skippable: boolean): Promise<void> {
  const o = ctx.layerObj(busLayer(n));
  bus.phase = 'leaving';
  await ctx.tween(o, { x: MK.bus.x - 150, ease: 'Quad.easeIn' }, 1100, { skippable });
  await ctx.tween(o, { x: MK.bus.x - 340, y: MK.bus.y + 250, ease: 'Sine.easeIn' }, 850, { skippable });
  o.setPosition(BUS_OFF, MK.bus.y);
}

/** One bus: in, eight seconds at the stop (longer while Kit is busy at it or
 *  on her way to it), out. */
async function busCycle(ctx: ScriptContext): Promise<void> {
  const visit = bus.visit;
  const alive = () => visit === bus.visit && ctx.state.currentRoom === 'market';
  if (bus.here || bus.boarding) return;
  const n = bus.next;
  const o = ctx.layerObj(busLayer(n));
  o.setPosition(BUS_OFF, MK.bus.y);
  bus.here = n;
  bus.phase = 'arriving';
  if (n === 30 && !bus.mumCalled && !ctx.flag('crowdParted') && idle(ctx)) {
    // Mum looks for Kit at the stop — and can't see her behind the crowd.
    bus.mumCalled = true;
    await ctx.cutscene(async (c) => {
      c.player.stop();
      await Promise.all([c.panCamera(1300, undefined, 1500), c.tween(o, { x: MK.bus.x, ease: 'Quad.easeOut' }, 2200)]);
      bus.phase = 'stopped';
      await c.say('mumvoice', t('Kit? KIT?', 'Kit? KIT?'));
      await c.wait(400);
      await c.say('mumvoice', t('… No Kit. Bye!', '… Kein Kit. Tschüss!'));
      // Back to Kit while the bus pulls away: she shouts where she can be seen.
      await Promise.all([
        busLeave(c, 30, true),
        (async () => {
          await c.followPlayer();
          await c.playerSay(t('Mum! MUM!', 'Mama! MAMA!'));
        })(),
      ]);
      bus.here = 0;
      bus.phase = 'none';
      await c.playerSay(t("… She can't see me. The crowd!", '… Sie sieht mich nicht. Die Menschenmenge!'));
    });
    if (alive()) bus.next = 13;
    return;
  }
  await ctx.tween(o, { x: MK.bus.x, ease: 'Quad.easeOut' }, 2200, { skippable: false });
  if (!alive()) return;
  bus.phase = 'stopped';
  // It waits while Kit is busy at the stop, or busy walking towards it.
  let waited = 0;
  let lastX = ctx.player.x;
  for (;;) {
    const x = ctx.player.x;
    const coming = ctx.busy && !!ctx.flag('crowdParted') && (x > 1100 || x > lastX + 0.5);
    lastX = x;
    if (waited >= 8000 && bus.hold === 0 && !coming) break;
    await pause(ctx, 250);
    waited += 250;
    if (!alive() || bus.boarding) return;
  }
  await busLeave(ctx, n, false);
  if (!alive()) return;
  bus.here = 0;
  bus.phase = 'none';
  bus.next = n === 13 ? 30 : 13;
}

async function useBus(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('crowdParted')) {
    await ctx.playerSay(t("I can't get past the crowd.", 'Ich komme nicht an der Menschenmenge vorbei.'));
    return;
  }
  if (bus.phase === 'arriving') {
    // It's pulling in: Kit waits for it to stop.
    await ctx.playerSay(t("Wait! It's coming.", 'Warte! Er kommt gleich.'));
    for (let i = 0; i < 20 && bus.phase === 'arriving'; i++) await pause(ctx, 150);
  }
  if (bus.phase === 'leaving') {
    await ctx.playerSay(t("Too late. It's leaving.", 'Zu spät. Er fährt weg.'));
    return;
  }
  const n = busStopped();
  if (n === 0) {
    await ctx.playerSay(t('No bus. Let\'s wait.', 'Kein Bus. Lass uns warten.'));
    return;
  }
  if (n === 13) {
    bus.hold++;
    try {
      await ctx.say('drivervoice', t('Bus thirteen to the zoo! Get on!', 'Bus dreizehn zum Zoo! Steig ein!'));
      peanutOnKit(ctx);
      await ctx.animate('peanutonkit', 'toot');
      await ctx.say('peanutonkit', t('TOOT TOOT!', 'TÖRÖÖ TÖRÖÖ!'));
      await ctx.animate('peanutonkit', null);
      await ctx.playerSay(t('The zoo? No, Peanut. School!', 'Zum Zoo? Nein, Peanut. Zur Schule!'));
      peanutAway(ctx);
    } finally {
      bus.hold--;
    }
    return;
  }
  // Bus 30: Mum.
  bus.boarding = true;
  await ctx.say('mumvoice', t("Kit?! You're late! Get on!", 'Kit?! Du bist spät dran! Steig ein!'));
  // Peanut peeks out of her hair (Kit still faces the bus).
  ctx.face('player', 'right');
  ctx.place('peanutonkit', ctx.player.x, ctx.player.y + 1, 'right');
  await ctx.say('mumvoice', t('… Is that a mouse in your hair?', '… Ist das eine Maus in deinen Haaren?'));
  await ctx.playerSay(t("No, Mum. It's an elephant.", 'Nein, Mama. Das ist ein Elefant.'));
  await ctx.say('mumvoice', t('Ha ha! Very funny. Sit down, please!', 'Haha! Sehr lustig. Setz dich bitte hin!'));
  peanutAway(ctx);
  // In through the door, behind the bus's front.
  await ctx.walkTo('player', MK.bus.x + 70, 390);
  ctx.player.sprite.setAlpha(0);
  ctx.setFlag('busTaken');
  await ctx.wait(400);
  await busLeave(ctx, 30, true);
  await ctx.goToRoom('canteen', 'yard');
}

// ---- chapter 2: the bus 30 arrival, Steve, Mr Bellows, the steps ---------------------

/** Mr Bellows behind his counter (chapter 1's placement). */
const BELLOWS_STALL = { x: 520, y: 346 };
/** Where Wanda waits when she comes up the steps with Kit while Mr Bellows
 *  stands at the top (her steps spot is his): right of the steps, so she
 *  hides neither their hotspot nor the TOWPATH post. */
const WANDA_BY_BELLOWS = { x: 1230, y: 390 };

/** Set in a `bellows2` choice; the scene runs after the dialog has closed. */
let makeWayNext = false;

/** The room entry nearest to Kit: on entering, the one she came in by. */
function entryOf(ctx: ScriptContext): string {
  let best = '';
  let bestD = Infinity;
  for (const [id, e] of Object.entries(room.entries ?? {})) {
    const d = Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y);
    if (d < bestD) [best, bestD] = [id, d];
  }
  return best;
}

/** Chapter 2's part of `onEnter`: Mr Bellows and Wanda on their spots, then
 *  the first arrival by bus 30, or the return with the capsule. */
async function enterC2(ctx: ScriptContext): Promise<void> {
  const where = bellowsAt(ctx.state);
  if (where === 'stall') ctx.place('bellows', BELLOWS_STALL.x, BELLOWS_STALL.y, 'down');
  else if (where === 'steps') ctx.place('bellows', BELLOWS_STEPS.x, BELLOWS_STEPS.y, 'down');
  else ctx.place('bellows', AWAY.x, AWAY.y);
  const entry = entryOf(ctx);
  placeWanda(ctx, entry);
  if (entry === 'steps' && where === 'steps' && !ctx.flag('peanutSmall')) {
    ctx.place('wanda', WANDA_BY_BELLOWS.x, WANDA_BY_BELLOWS.y, 'left');
  }
  // The rest of the first arrival after the player's turn (turns aren't
  // saved): given again when Kit comes up at the bus stop (a reload there);
  // anywhere else (the turn's click took her away), it is dropped.
  dropTurn();
  if (ctx.flag('once:c2Market') && !ctx.flag('once:c2MarketTwigg')) {
    if (entry === 'bus') giveTurn(ctx, ARRIVAL_TURN);
    else ctx.setFlag('once:c2MarketTwigg');
  }
  if (entry === 'bus') await ctx.once('c2Market', firstArrival);
  else if (entry === 'home' && ctx.flag('capsuleTraded')) await ctx.once('c2MarketBack', backWithCapsule);
}

/** The turn between Mum's bus (`firstArrival`) and Peanut's TOOT (`arrivalRest`). */
const ARRIVAL_TURN = 'c2MarketTwigg';
/** The camera's centre for the station with the giant behind it, seen from
 *  the bus stop (the room's right edge stops it at x 640–1600). */
const STATION_VIEW = 1270;
/** What the arrival's rest needs in the picture: Mrs Twigg's and Peanut's
 *  voices above the station (x 1250, 1290) and Wanda at the bus stop
 *  (x 1352), each with some room. */
const STATION_SHOWN = { x0: 1200, x1: 1402 };
/** Kit stands by the house (its green door at x 112–176): the turn's click
 *  may have walked her all the way home, and she names it without "over
 *  there" (`arrivalRest`). */
const NEAR_HOME_X = 400;

/** Bus 30 brings Kit and Wanda from school, and Mum sees the giant. Then the
 *  player has a turn at the bus stop before Peanut toots and Kit names the
 *  green door (`arrivalRest`, from the room's ambient): in one piece the two
 *  would run well over a minute without a click at the learners' reading
 *  pace (spec §9.7.8). */
async function firstArrival(ctx: ScriptContext): Promise<void> {
  const kitId = ctx.state.activeChar;
  const kit = ctx.player.sprite;
  const wanda = ctx.actor('wanda').sprite;
  // The bus loop's own state, so the `busCycle` ambient leaves it alone.
  bus.here = 30;
  bus.phase = 'arriving';
  const o = ctx.layerObj('bus30');
  o.setPosition(BUS_OFF, MK.bus.y);
  kit.setAlpha(0);
  wanda.setAlpha(0);
  ctx.place(kitId, 1430, 388, 'left');
  ctx.place('wanda', 1452, 388, 'left');
  await ctx.tween(o, { x: MK.bus.x, ease: 'Quad.easeOut' }, 2200);
  bus.phase = 'stopped';
  // Out of the door and a step to the left.
  await Promise.all([ctx.tween(kit, { alpha: 1 }, 250), ctx.tween(wanda, { alpha: 1 }, 250)]);
  await Promise.all([
    ctx.walkTo(kitId, 1312, 390),
    (async () => {
      await ctx.wait(300);
      await ctx.walkTo('wanda', 1352, 390);
    })(),
  ]);
  ctx.face(kitId, 'right');
  ctx.face('wanda', 'right');
  await ctx.say('mumvoice', t("Kit?! Why aren't you at school?", 'Kit?! Warum bist du nicht in der Schule?'));
  await ctx.playerSay(t('Elephant problem, Mum!', 'Elefantenproblem, Mama!'));
  await ctx.say('mumvoice', t('An elephant? Ha ha! Very funny, Kit!', 'Ein Elefant? Ha ha! Sehr lustig, Kit!'));
  // The giant behind the station.
  await ctx.panCamera(STATION_VIEW, undefined, 1200);
  await ctx.say('mumvoice', t('… Is that an elephant behind the station?', '… Ist das ein Elefant hinter der Station?'));
  await ctx.playerSay(t("Yes, Mum. That's Peanut.", 'Ja, Mama. Das ist Peanut.'));
  await ctx.say('mumvoice', t("Who's Peanut?", 'Wer ist Peanut?'));
  await ctx.playerSay(t('Er… long story. Bye!', 'Äh … lange Geschichte. Tschüss!'));
  await ctx.say('mumvoice', t('Beep beep!', 'Hup hup!'));
  await busLeave(ctx, 30, true);
  bus.here = 0;
  bus.phase = 'none';
  bus.next = 13;
  kit.setAlpha(1);
  wanda.setAlpha(1);
  await ctx.followPlayer();
  giveTurn(ctx, ARRIVAL_TURN);
}

/** After the player's turn at the bus stop: Peanut toots behind the station,
 *  Mrs Twigg shouts, and Kit names the green door (once: `c2MarketTwigg`).
 *  The turn's click may have walked Kit off (the market lies to the left):
 *  the camera then goes back to the station and Wanda for their lines, and
 *  back to Kit for hers (by the house, if she walked all the way home). */
async function arrivalRest(ctx: ScriptContext): Promise<void> {
  const kitId = ctx.state.activeChar;
  const v = ctx.scene.cameras.main.worldView;
  const away = v.x > STATION_SHOWN.x0 || v.right < STATION_SHOWN.x1;
  if (away) await ctx.panCamera(STATION_VIEW, undefined, 1000);
  ctx.face(kitId, 'up');
  ctx.face('wanda', 'up');
  ctx.sfx('toot');
  await ctx.say('peanutvoice', t('TOOT!', 'TÖRÖÖ!'));
  await ctx.say('twiggvoice', t("DON'T drink the canal, Peanut!", 'Trink NICHT den Kanal leer, Peanut!'));
  ctx.face('wanda', 'left');
  await ctx.say('wanda', t('Mrs Twigg is on his head!', 'Frau Twigg sitzt auf seinem Kopf!'));
  ctx.face(kitId, 'left');
  if (away) await ctx.followPlayer(1000);
  if (ctx.player.x < NEAR_HOME_X) await ctx.playerSay(t('The capsule is in our attic. And this is our house! The green door!', 'Die Kapsel ist auf unserem Dachboden. Und das ist unser Haus! Die grüne Tür!'));
  else await ctx.playerSay(t('The capsule is in our attic. Our house is over there! The green door!', 'Die Kapsel ist auf unserem Dachboden. Unser Haus ist da drüben! Die grüne Tür!'));
}

/** Back out of the green door with the capsule. */
async function backWithCapsule(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('Got the capsule! Now: to the canal! The steps!', 'Ich hab die Kapsel! Jetzt: zum Kanal! Die Treppe!'));
  if (!ctx.flag('stepsFree')) await ctx.say('wanda', t('But the people are on the steps.', 'Aber die Leute stehen auf der Treppe.'));
}

/** Statues don't talk: Steve nods (y +4) or shakes his head (x ±4). The
 *  layer he is drawn on goes back to its place afterwards. */
async function steveMoves(ctx: ScriptContext, kind: 'nod' | 'shake', times = kind === 'nod' ? 2 : 3, ms = kind === 'nod' ? 150 : 90): Promise<void> {
  const atStall = !!ctx.flag('stepsFree');
  const o = ctx.layerObj(atStall ? 'stevestall' : 'statue');
  const home = atStall ? STEVE_STALL : STATUE;
  if (kind === 'nod') {
    await ctx.tween(o, { y: home.y + 4, ease: 'Sine.easeInOut', yoyo: true, repeat: times - 1 }, ms);
  } else {
    await ctx.tween(o, { x: home.x - 4 }, ms / 2);
    await ctx.tween(o, { x: home.x + 4, ease: 'Sine.easeInOut', yoyo: true, repeat: times - 1 }, ms);
    await ctx.tween(o, { x: home.x }, ms / 2);
  }
  o.setPosition(home.x, home.y);
}

/** Talk to Steve on the pavement (M1). */
async function talkToSteve(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('steveSadTold') && !ctx.flag('steveHappy')) await easy(ctx, EASY.M1_NICE);
  await ctx.say('statue', t('(whispers) Hello, Elephant Girl.', '(flüstert) Hallo, Elefantenmädchen.'));
  await ctx.dialog('steve2');
}

/** Talk to Steve the statue again (on his box, or at the stall): he only nods
 *  or shakes his head, so Kit asks yes/no questions. */
async function talkToStatue(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('Yes or no, Steve?', 'Ja oder nein, Steve?'));
  await ctx.dialog('steveNod');
}

/** Talk to Mr Bellows (M2): his opening, `bellows2`, then `makeWay` once
 *  the dialog has closed with "Steve can watch your stall!". */
async function talkToBellows(ctx: ScriptContext): Promise<void> {
  makeWayNext = false;
  if (ctx.flag('stepsFree')) await ctx.say('bellows', t("I'M WATCHING MY FAVOURITE ELEPHANT!", 'ICH SCHAUE MEINEM LIEBLINGSELEFANTEN ZU!'));
  else await ctx.say('bellows', t('(quietly) Hello, Kit. No peanuts today. Not one bag. Your elephant…', '(leise) Hallo, Kit. Heute keine Erdnüsse. Keine einzige Tüte. Dein Elefant …'));
  await ctx.dialog('bellows2');
  if (!makeWayNext) return;
  makeWayNext = false;
  await makeWay(ctx);
}

/** Steve minds the stall, and Mr Bellows clears the steps (under a minute
 *  at the learners' reading pace, spec §9.7.8: Steve's, Mr Bellows' and
 *  Kit's lines are shorter than the spec's). */
async function makeWay(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('stepsFree');
  const kitId = ctx.state.activeChar;
  const statue = ctx.layerObj('statue');
  const stall = ctx.layerObj('stevestall');
  const crowd = ctx.layerObj('crowdsteps');
  stall.setAlpha(0).setVisible(true);
  await Promise.all([ctx.tween(statue, { alpha: 0 }, 600), ctx.tween(stall, { alpha: 1 }, 600)]);
  placeVoices(ctx);
  await ctx.say('statue', t('(whispers) I can stand here and watch. All day.', '(flüstert) Ich kann hier stehen und aufpassen. Den ganzen Tag.'));
  await ctx.say('bellows', t('(quietly) A statue? … A STATUE AT MY STALL!', '(leise) Eine Statue? … EINE STATUE AN MEINEM STAND!'));
  // Out from behind the counter, and off to the steps. Kit follows him there
  // while he walks and shouts (awaited before she answers him).
  const b = ctx.actor('bellows');
  ctx.face('bellows', 'right');
  void ctx.animate('bellows', 'walk');
  const kitFollows = (async () => {
    await ctx.wait(500);
    await ctx.walkTo(kitId, BELLOWS_STEPS_SPOT.x, BELLOWS_STEPS_SPOT.y);
  })();
  await ctx.tween(b.sprite, { x: MK.stall.x1 + 28 }, 800);
  await ctx.animate('bellows', null);
  ctx.place('bellows', MK.stall.x1 + 28, 354, 'right');
  await Promise.all([ctx.walkTo('bellows', BELLOWS_STEPS.x, BELLOWS_STEPS.y), ctx.panCamera(800, undefined, 1000)]);
  ctx.face('bellows', 'right');
  await ctx.say('bellows', t('MAKE WAY! MAKE WAY FOR THE ELEPHANT GIRL!', 'PLATZ DA! PLATZ DA FÜR DAS ELEFANTENMÄDCHEN!'));
  // The people scream as they run.
  await Promise.all([
    ctx.say('crowdvoice', t('Aaah!', 'Aaah!')),
    ctx.tween(crowd, { x: CROWD_STEPS.x - 200, alpha: 0, ease: 'Quad.easeIn' }, 900),
  ]);
  await kitFollows;
  ctx.face(kitId, 'right');
  ctx.face('bellows', 'left');
  await ctx.say('bellows', t('THE STEPS ARE FREE, KIT!', 'DIE TREPPE IST FREI, KIT!'));
  await ctx.playerSay(t('Thank you, Mr Bellows!', 'Danke, Herr Bellows!'));
  if (!ctx.flag('capsuleTraded')) {
    await ctx.playerSay(t('But first: the capsule!', 'Aber zuerst: die Kapsel!'));
  }
  ctx.place('bellows', BELLOWS_STEPS.x, BELLOWS_STEPS.y, 'down');
  await ctx.repaint();
  statue.setAlpha(1);
  crowd.setPosition(CROWD_STEPS.x, CROWD_STEPS.y).setAlpha(1);
  placeVoices(ctx);
  await ctx.followPlayer();
}

// ---- dialogs ---------------------------------------------------------------------------

const bellowsSays = (en: string, de: string) => async (ctx: ScriptContext) => {
  await ctx.say('bellows', t(en, de));
};

const escapedNotBought = (s: { getFlag: (k: string) => unknown }) => !!s.getFlag('peanutEscaped') && !s.getFlag('peanutBought');

const BELLOWS_NODES: Record<string, DialogNode> = {
  main: {
    choices: [
      { text: t('Hello!', 'Hallo!'), script: bellowsSays('HELLO! PEANUTS! APPLES! BANANAS!', 'HALLO! ERDNÜSSE! ÄPFEL! BANANEN!') },
      {
        text: t('My elephant is in your peanuts!', 'Mein Elefant ist in Ihren Erdnüssen!'),
        if: escapedNotBought,
        script: bellowsSays('AN ELEPHANT? IN MY PEANUTS? HA HA HA! VERY FUNNY!', 'EIN ELEFANT? IN MEINEN ERDNÜSSEN? HA HA HA! SEHR LUSTIG!'),
      },
      {
        text: t('How many peanuts are in the bags?', 'Wie viele Erdnüsse sind in den Tüten?'),
        script: bellowsSays('TWENTY! FIFTY! ONE HUNDRED!', 'ZWANZIG! FÜNFZIG! HUNDERT!'),
      },
      {
        text: t('Why are you so loud?', 'Warum sind Sie so laut?'),
        script: bellowsSays("LOUD? ME? I'M NOT LOUD! I'M HAPPY!", 'LAUT? ICH? ICH BIN NICHT LAUT! ICH BIN FRÖHLICH!'),
      },
      {
        text: t('Peanuts, please!', 'Erdnüsse, bitte!'),
        if: (s) => escapedNotBought(s) && !s.hasItem('fiftypence'),
        script: bellowsSays('NO MONEY, NO PEANUTS!', 'KEIN GELD, KEINE ERDNÜSSE!'),
      },
      {
        text: t('Peanuts, please!', 'Erdnüsse, bitte!'),
        if: (s) => escapedNotBought(s) && s.hasItem('fiftypence'),
        script: async (ctx) => {
          await ctx.say('bellows', HOW_MANY());
        },
        next: 'howMany',
      },
      { text: t('Bye!', 'Tschüss!'), script: bellowsSays('BYE! PEANUTS! COME BACK!', 'TSCHÜSS! ERDNÜSSE! KOMM WIEDER!'), end: true },
    ],
  },
  howMany: {
    choices: [
      {
        text: t('Twenty, please.', 'Zwanzig, bitte.'),
        script: async (ctx) => {
          await ctx.playerSay(t("No, wait. That bag isn't moving.", 'Nein, Moment. Die Tüte bewegt sich nicht.'));
          await ctx.say('bellows', HOW_MANY());
        },
      },
      {
        text: t('Fifty, please.', 'Fünfzig, bitte.'),
        script: async (ctx) => {
          await ctx.say('bellows', t('FIFTEEN?', 'FÜNFZEHN?'));
          if (ctx.easyMode) {
            await ctx.playerSay(t('Fifteen is one-five. Fifty is five-zero!', '„Fifteen“ ist eins-fünf. „Fifty“ ist fünf-null!'));
          }
        },
        next: 'fifteen',
      },
      {
        text: t('One hundred, please.', 'Hundert, bitte.'),
        script: async (ctx) => {
          await ctx.say('bellows', t('ONE HUNDRED! ONE POUND, PLEASE!', 'HUNDERT! EIN PFUND, BITTE!'));
          await ctx.playerSay(t("I've only got fifty pence.", 'Ich hab nur fünfzig Pence.'));
          await ctx.say('bellows', HOW_MANY());
        },
      },
      { text: t('Bye!', 'Tschüss!'), script: bellowsSays('BYE! PEANUTS! COME BACK!', 'TSCHÜSS! ERDNÜSSE! KOMM WIEDER!'), end: true },
    ],
  },
  fifteen: {
    choices: [
      { text: t('No! FIFTY! Five, zero!', 'Nein! FIFTY – fünfzig! Fünf, null!'), script: buyScene, end: true },
      {
        text: t('Yes, fifteen.', 'Ja, fünfzehn.'),
        script: async (ctx) => {
          await ctx.say('bellows', t("FIFTEEN? I HAVEN'T GOT A FIFTEEN BAG!", 'FÜNFZEHN? ICH HAB KEINE FÜNFZEHNER-TÜTE!'));
          await ctx.say('bellows', HOW_MANY());
        },
        next: 'howMany',
      },
    ],
  },
};

const statueWhispers = (en: string, de: string) => async (ctx: ScriptContext) => {
  await ctx.say('statue', t(en, de));
};

const DIALOGS: Record<string, DialogDef> = {
  bellows: { id: 'bellows', start: 'main', nodes: BELLOWS_NODES },
  /** "Give fifty pence to Mr Bellows": straight to "HOW MANY?". */
  bellowsPay: { id: 'bellowsPay', start: 'howMany', nodes: BELLOWS_NODES },
  statue: {
    id: 'statue',
    start: 'main',
    nodes: {
      main: {
        choices: [
          {
            text: t('Hello?', 'Hallo?'),
            script: async (ctx) => {
              await blink(ctx, true);
              await ctx.say('statue', t('…', '…'));
            },
          },
          { text: t('Are you OK?', 'Alles in Ordnung?'), script: statueWhispers("(whispers) Shhh! I'm a statue. Statues don't talk.", '(flüstert) Pssst! Ich bin eine Statue. Statuen reden nicht.') },
          // Kit says Sie to grown-ups she doesn't know, but this is the class
          // phrase, and its German stays the one in the class's word list
          // (vocabulary.md: „Wie heißt du?“).
          { text: t("What's your name?", 'Wie heißt du?'), script: statueWhispers("(whispers) …Steve. Now go away, please. I'm working.", '(flüstert) … Steve. Und jetzt geh bitte weg. Ich arbeite.') },
          {
            text: t('Bye!', 'Tschüss!'),
            script: async (ctx) => {
              await ctx.say('statue', t('(whispers) Bye!', '(flüstert) Tschüss!'));
              await ctx.wait(500);
              await ctx.say('statue', t('… Oops.', '… Ups.'));
            },
            end: true,
          },
        ],
      },
    },
  },
};

/** Chapter 2's dialogs (spec §5.6, §5.7). */
const C2_DIALOGS_MARKET: Record<string, DialogDef> = {
  steve2: {
    id: 'steve2',
    start: 'main',
    nodes: {
      main: {
        choices: [
          {
            text: t('Are you OK?', 'Alles in Ordnung?'),
            script: async (ctx) => {
              await ctx.say('statue', t(`(sadly) No. People say: "The silver man moves!" A statue doesn't move!`, '(traurig) Nein. Die Leute sagen: „Der Silbermann bewegt sich!“ Eine Statue bewegt sich nicht!'));
              await ctx.say('statue', t("I'm a bad statue.", 'Ich bin eine schlechte Statue.'));
              ctx.setFlag('steveSadTold');
              await ctx.playerSay(t('Poor Steve. He needs a nice word.', 'Armer Steve. Er braucht ein nettes Wort.'));
              // Wanda may be far off by the green door: the camera shows her.
              await wandaSay(ctx, t("He's sad. Say something nice, Kit!", 'Er ist traurig. Sag was Nettes, Kit!'));
              await easy(ctx, EASY.M1_NICE);
            },
          },
          {
            text: t("You're the best statue in London!", 'Sie sind die beste Statue in London!'),
            if: (s) => on(s, 'steveSadTold'),
            script: async (ctx) => {
              await ctx.say('statue', t('The BEST? … In LONDON?', 'Die BESTE? … In LONDON?'));
              ctx.setFlag('steveHappy');
              await ctx.repaint();
              placeVoices(ctx);
              await ctx.say('statue', t('(whispers) Thank you, Elephant Girl.', '(flüstert) Danke, Elefantenmädchen.'));
            },
            end: true,
          },
          {
            text: t("Five minutes? It's nine thirty!", 'Fünf Minuten? Es ist neun Uhr dreißig!'),
            if: (s) => !on(s, 'capsuleTraded'),
            script: statueWhispers("I know. I'm sad. Sad statues sit.", 'Ich weiß. Ich bin traurig. Traurige Statuen sitzen.'),
          },
          { text: t("What's your name?", 'Wie heißt du?'), script: statueWhispers('(whispers) Steve. You know that.', '(flüstert) Steve. Das weißt du doch.') },
          {
            text: t("Everybody moves when there's an elephant.", 'Alle bewegen sich, wenn ein Elefant da ist.'),
            if: (s) => on(s, 'steveSadTold'),
            script: statueWhispers('Not statues.', 'Statuen nicht.'),
          },
          {
            text: t("You're a bad statue.", 'Sie sind eine schlechte Statue.'),
            if: (s) => on(s, 'steveSadTold'),
            script: async (ctx) => {
              await ctx.say('statue', t('(sobs) I KNOW!', '(schluchzt) ICH WEISS!'));
              await ctx.playerSay(t("Sorry! It's a joke. A bad joke.", 'Entschuldigung! Das ist ein Witz. Ein schlechter Witz.'));
            },
          },
          { text: t('Bye!', 'Tschüss!'), script: statueWhispers('(whispers) Bye!', '(flüstert) Tschüss!'), end: true },
        ],
      },
    },
  },
  steveNod: {
    id: 'steveNod',
    start: 'main',
    nodes: {
      main: {
        choices: [
          {
            text: t('Are you happy now?', 'Sind Sie jetzt glücklich?'),
            script: async (ctx) => {
              await steveMoves(ctx, 'nod');
              await ctx.playerSay(t("Yes! He's happy!", 'Ja! Er ist glücklich!'));
            },
          },
          {
            text: t('Are you a statue?', 'Sind Sie eine Statue?'),
            script: async (ctx) => {
              await steveMoves(ctx, 'nod');
              await ctx.playerSay(t('Yes. A very good statue.', 'Ja. Eine sehr gute Statue.'));
            },
          },
          {
            text: t('Can you talk?', 'Können Sie reden?'),
            script: async (ctx) => {
              await steveMoves(ctx, 'shake');
              await ctx.say('statue', t('(whispers) No.', '(flüstert) Nein.'));
              await ctx.playerSay(t('Ha! You CAN talk!', 'Ha! Sie KÖNNEN ja reden!'));
              await steveMoves(ctx, 'shake', 5, 55);
            },
          },
          {
            text: t('Is Peanut in the canal?', 'Ist Peanut im Kanal?'),
            script: async (ctx) => {
              await steveMoves(ctx, 'nod');
              await ctx.playerSay(t('Yes. Thank you, Steve.', 'Ja. Danke, Steve.'));
            },
          },
          {
            text: t('Are you hungry?', 'Haben Sie Hunger?'),
            script: async (ctx) => {
              await steveMoves(ctx, 'shake');
              await ctx.playerSay(t("No. Statues don't eat.", 'Nein. Statuen essen nicht.'));
            },
          },
          {
            text: t('Do you like the stall?', 'Gefällt Ihnen der Stand?'),
            if: (s) => on(s, 'stepsFree'),
            script: async (ctx) => steveMoves(ctx, 'nod', 3),
          },
          { text: t('Bye!', 'Tschüss!'), script: async (ctx) => steveMoves(ctx, 'nod'), end: true },
        ],
      },
    },
  },
  bellows2: {
    id: 'bellows2',
    start: 'main',
    nodes: {
      main: {
        choices: [
          {
            text: t('Can you help me, please?', 'Können Sie mir bitte helfen?'),
            if: (s) => !on(s, 'bellowsAsked'),
            script: async (ctx) => {
              await ctx.say('bellows', t('(quietly) Help? How?', '(leise) Helfen? Wie?'));
              await ctx.playerSay(t('I want to go down to the canal. But the people are on the steps.', 'Ich will runter zum Kanal. Aber die Leute stehen auf der Treppe.'));
              await ctx.say('bellows', t("(quietly) People? I can move people. I'm the loudest man in London.", '(leise) Leute? Leute kann ich bewegen. Ich bin der lauteste Mann in London.'));
              await ctx.say('bellows', t('(quietly) But who watches my stall?', '(leise) Aber wer passt auf meinen Stand auf?'));
              ctx.setFlag('bellowsAsked');
              await ctx.playerSay(t('Who can stand still and watch a stall all day?', 'Wer kann den ganzen Tag stillstehen und auf einen Stand aufpassen?'));
              await easy(ctx, EASY.M2_SHORT);
            },
          },
          {
            text: t('Steve can watch your stall!', 'Steve kann auf Ihren Stand aufpassen!'),
            if: (s) => on(s, 'bellowsAsked') && !on(s, 'stepsFree') && !on(s, 'steveHappy'),
            script: async (ctx) => {
              await ctx.say('statue', t("(whispers) No. I'm sad. Please go away.", '(flüstert) Nein. Ich bin traurig. Geh bitte weg.'));
              await ctx.say('bellows', t("(quietly) He's sad, Kit.", '(leise) Er ist traurig, Kit.'));
            },
          },
          {
            text: t('Steve can watch your stall!', 'Steve kann auf Ihren Stand aufpassen!'),
            if: (s) => on(s, 'bellowsAsked') && !on(s, 'stepsFree') && on(s, 'steveHappy'),
            // `makeWay` runs once the dialog has closed (talkToBellows).
            script: async () => {
              makeWayNext = true;
            },
            end: true,
          },
          {
            text: t("Sorry! He's my elephant.", 'Entschuldigung! Er ist mein Elefant.'),
            if: (s) => !on(s, 'stepsFree'),
            script: bellowsSays('(quietly) Your elephant? … Well. He likes my peanuts. I like him.', '(leise) Dein Elefant? … Na ja. Er mag meine Erdnüsse. Ich mag ihn.'),
          },
          {
            text: t('Why are you so quiet?', 'Warum sind Sie so leise?'),
            if: (s) => !on(s, 'stepsFree'),
            script: bellowsSays('(quietly) No peanuts, no shouting.', '(leise) Keine Erdnüsse, kein Geschrei.'),
          },
          {
            text: t('Why are you so loud?', 'Warum sind Sie so laut?'),
            if: (s) => on(s, 'stepsFree'),
            script: bellowsSays('LOUD? THIS IS MY QUIET VOICE!', 'LAUT? DAS IST MEINE LEISE STIMME!'),
          },
          {
            text: t('Bye!', 'Tschüss!'),
            script: async (ctx) => {
              if (ctx.flag('stepsFree')) await ctx.say('bellows', t("BYE! DON'T FALL IN THE CANAL!", 'TSCHÜSS! FALL NICHT IN DEN KANAL!'));
              else await ctx.say('bellows', t('(quietly) Bye, Kit.', '(leise) Tschüss, Kit.'));
            },
            end: true,
          },
        ],
      },
    },
  },
};

// ---- items ----------------------------------------------------------------------------

const feedPeanut = t("Peanut eats a peanut. Toot! He's happy.", 'Peanut frisst eine Erdnuss. Töröö! Er ist glücklich.');

const ITEMS: Record<string, ItemDef> = {
  peanuts: {
    id: 'peanuts',
    name: t('peanuts', 'Erdnüsse'),
    icon: 'icon-peanuts',
    // Chapter 2: one of them carries the SMALL-AGAIN capsule (step C).
    lookAt: async (ctx) => {
      if (ctx.flag('capsuleReady')) await ctx.playerSay(t('Forty-eight peanuts now. One peanut has got the capsule!', 'Jetzt achtundvierzig Erdnüsse. Eine Erdnuss hat die Kapsel!'));
      else await ctx.playerSay(t('Fifty peanuts. Well… forty-nine.', 'Fünfzig Erdnüsse. Na ja … neunundvierzig.'));
    },
    use: t("They're for Peanut. Not for me!", 'Die sind für Peanut. Nicht für mich!'),
    combine: { peanut: feedPeanut, peanutcase: feedPeanut },
  },
};

// ---- hotspots -------------------------------------------------------------------------

const sayBellows = (en: string, de: string) => async (ctx: ScriptContext) => {
  await ctx.say('bellows', t(en, de));
};

const moneyFirst = async (ctx: ScriptContext) => {
  await ctx.say('bellows', MONEY_FIRST());
};

/** Peanut leans out of Kit's hair towards something: one line from him, one from Kit. */
const peanutAt = (peanutLine: () => string, kitEn: string, kitDe: string) => async (ctx: ScriptContext) => {
  peanutOnKit(ctx);
  await ctx.animate('peanutonkit', 'sniff');
  await ctx.say('peanutonkit', peanutLine());
  await ctx.animate('peanutonkit', null);
  await ctx.playerSay(t(kitEn, kitDe));
  peanutAway(ctx);
};

const noWater = async (ctx: ScriptContext) => {
  peanutOnKit(ctx);
  await ctx.animate('peanutonkit', 'sniff');
  await ctx.wait(500);
  await ctx.playerSay(NO_WATER());
  peanutAway(ctx);
};

function pigeonHotspot(pg: Pigeon): HotspotDef {
  return {
    id: pg.id,
    name: t('pigeon', 'Taube'),
    rect: { x: pg.x - 17, y: pg.y - 24, w: 34, h: 28 },
    visible: () => !pg.away,
    on: {
      lookat: t('A pigeon. Coo, coo!', 'Eine Taube. Gurr, gurr!'),
      pickup: t("It's too fast for me.", 'Die ist zu schnell für mich.'),
      talkto: t('Hello, pigeon!', 'Hallo, Taube!'),
    },
    onItem: {
      give: { peanuts: NOT_FOR_BIRDS() },
      use: {
        peanut: peanutAt(() => t('Toot?', 'Töröö?'), "It's a pigeon, Peanut. Not a mouse!", 'Das ist eine Taube, Peanut. Keine Maus!'),
      },
    },
  };
}

/** Coins and peanut bags: Mr Bellows sells them, Kit doesn't just take them. */
const payFirst = { use: { fiftypence: PAY_BELLOWS }, give: { fiftypence: PAY_BELLOWS } };

/** Mr Bellows' body above the counter (he never moves: a rect, so the apples
 *  in front of him stay clickable). */
const BELLOWS_RECT = { x: 482, y: 222, w: 84, h: 74 };

/** Chapter 2: Mr Bellows at the top of the steps, where Kit talks to him. */
const BELLOWS_STEPS = { x: 1040, y: 396 };
const BELLOWS_STEPS_RECT = { x: 1008, y: 262, w: 66, h: 134 };
const BELLOWS_STEPS_SPOT = { x: 948, y: 404 };

/**
 * A chapter-1 hotspot that answers some verbs (and items) differently in
 * chapter 2: `on`/`onItem` become getters, chapter 1's maps until
 * `c2Started`, then those maps with chapter 2's entries over them.
 */
function withC2Verbs(h: HotspotDef, more: Pick<HotspotDef, 'on' | 'onItem'>): HotspotDef {
  const on1 = h.on;
  const item1 = h.onItem;
  const item2 = { use: { ...item1?.use, ...more.onItem?.use }, give: { ...item1?.give, ...more.onItem?.give } };
  const on2 = { ...on1, ...more.on };
  Object.defineProperty(h, 'on', { get: () => (c2() ? on2 : on1), enumerable: true, configurable: true });
  Object.defineProperty(h, 'onItem', { get: () => (c2() ? item2 : item1), enumerable: true, configurable: true });
  return h;
}

/** One line for Kit, by chapter-2 state. */
const kitSays = (line: (s: FlagState) => string) => async (ctx: ScriptContext) => {
  await ctx.playerSay(line(ctx.state));
};

/**
 * Chapter 2's own hotspots (spec 2.4). The footprints go first in the room's
 * list (under everything), the others last (on top).
 */
const C2_FOOTPRINTS: HotspotDef = {
  id: 'footprints',
  name: t('footprints', 'Fußspuren'),
  rect: { x: 520, y: 350, w: 560, h: 60 },
  visible: (s) => c2(s),
  on: {
    lookat: t('Footprints. VERY big footprints. From the stall to the canal.', 'Fußspuren. SEHR große Fußspuren. Vom Stand bis zum Kanal.'),
  },
};

const TOO_FAR = () => t("He's too far away.", 'Er ist zu weit weg.');
const STEPS_BLOCKED = () => t("The people are on the steps. I can't go down.", 'Die Leute stehen auf der Treppe. Ich komme nicht runter.');

/** Look at the towpath steps: the sign, and Wanda's word gag about it (the
 *  first time she is in the picture: not from her spot by the green door):
 *  she asks about the English word, Kit explains it in English, and Wanda
 *  finds the German one — so rare that even she wonders. */
async function lookAtSteps(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('Steps down to the canal. "TOWPATH."', 'Eine Treppe runter zum Kanal. „TOWPATH“.'));
  if (await wordGag(ctx, 'wordTowpath', t(`"Towpath"? What's a towpath?`, '„Towpath“? Was ist ein „Towpath“?'), t('The path next to the canal!', 'Der Weg neben dem Kanal!'))) {
    await ctx.say('wanda', t('Ah: "Treidelpfad"! … Is that even a German word?', 'Ah: „Treidelpfad“! … Ist das überhaupt ein deutsches Wort?'));
  }
}

/** The towpath steps: down to the canal once they are free and Kit has the capsule. */
async function useSteps(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('stepsFree')) await ctx.playerSay(STEPS_BLOCKED());
  else if (!ctx.flag('capsuleTraded')) await ctx.playerSay(t("First: the capsule! It's in our attic.", 'Zuerst: die Kapsel! Sie ist auf unserem Dachboden.'));
  else await ctx.goToRoom('canal', 'steps');
}

/** The crowd on the steps: Kit's line, and in easy mode the next step. */
async function tooManyPeople(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('There are too many people. I need a VERY loud voice.', 'Das sind zu viele Leute. Ich brauche eine SEHR laute Stimme.'));
  const kit = goalLines(ctx.state, 'market').kit;
  if (kit) await easy(ctx, kit);
}

const C2_HOTSPOTS: HotspotDef[] = [
  {
    id: 'giantfar',
    name: t('Peanut', 'Peanut'),
    rect: { x: 1180, y: 20, w: 180, h: 160 },
    walkTo: { x: 1270, y: 368 },
    facing: 'up',
    visible: (s) => c2(s) && !on(s, 'peanutSmall'),
    on: {
      lookat: t('Peanut! Behind the station. In the canal. And Mrs Twigg is on his head!', 'Peanut! Hinter der Station. Im Kanal. Und Frau Twigg sitzt auf seinem Kopf!'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('PEANUT!', 'PEANUT!'));
        await ctx.wait(300);
        ctx.sfx('toot');
        await ctx.say('peanutvoice', TOOT());
      },
    },
    // Any item: he's far away, behind the station.
    get onItem() {
      const all = Object.fromEntries(Object.keys(engine.items).map((id) => [id, TOO_FAR()]));
      return { give: all, use: all };
    },
  },
  {
    id: 'stevestall',
    name: t('silver man', 'Silbermann'),
    // His body above the counter (not the sign above him).
    rect: { x: STEVE_STALL_FEET.x - 26, y: 220, w: 52, h: MK.stall.counter - 220 },
    walkTo: { x: 640, y: 384 },
    facing: 'up',
    visible: (s) => c2(s) && on(s, 'stepsFree'),
    on: {
      lookat: t("Steve is watching the stall. He's very good at it.", 'Steve passt auf den Stand auf. Darin ist er sehr gut.'),
      talkto: talkToStatue,
      pickup: t("No. He's a man, not a toy!", 'Nein. Er ist ein Mann, kein Spielzeug!'),
      push: NOT_NICE(),
    },
    onItem: { give: { peanuts: t("He doesn't eat. He's silver!", 'Er isst nicht. Er ist silbern!') } },
  },
  {
    id: 'crowdsteps',
    name: t('people', 'Leute'),
    rect: { x: CROWD_STEPS.x, y: CROWD_STEPS.y, w: CROWD_STEPS.w, h: CROWD_STEPS.h },
    walkTo: { x: 1004, y: 404 },
    facing: 'right',
    visible: (s) => c2(s) && !on(s, 'stepsFree'),
    on: {
      lookat: t("Lots of people. They're watching Peanut. And they're on the steps!", 'Viele Leute. Sie schauen Peanut zu. Und sie stehen auf der Treppe!'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Excuse me…', 'Entschuldigung …'));
        await ctx.say('crowdvoice', WATCHING_ELEPHANT());
        await tooManyPeople(ctx);
      },
      push: tooManyPeople,
      pull: tooManyPeople,
    },
    onItem: { give: { peanuts: NOT_FOR_BIRDS() } },
  },
  {
    id: 'steps',
    name: t('steps', 'Treppe'),
    rect: { x: STEPS.x + 4, y: 280, w: 70, h: 70 },
    walkTo: { x: 1120, y: 396 },
    facing: 'right',
    defaultVerb: 'use',
    visible: (s) => c2(s),
    on: {
      lookat: lookAtSteps,
      use: useSteps,
      open: useSteps,
    },
  },
  wandaHotspot(),
];

const hotspots: HotspotDef[] = [
  C2_FOOTPRINTS,
  // -- left: home --
  {
    id: 'frontdoor',
    name: t('front door', 'Haustür'),
    rect: { x: MK.door.x - 4, y: MK.door.y - 6, w: MK.door.w + 8, h: MK.door.h + 10 },
    walkTo: { x: 146, y: 360 },
    facing: 'up',
    defaultVerb: 'use',
    on: {
      lookat: t('Our house. Number twenty-one, Crumpet Street.', 'Unser Haus. Nummer einundzwanzig, Crumpet Street.'),
      use: async (ctx) => goHome(ctx),
      open: async (ctx) => goHome(ctx),
    },
  },
  withC2Verbs({
    id: 'phonebox',
    name: t('phone box', 'Telefonzelle'),
    rect: { x: MK.phone.x - 4, y: MK.phone.y - 30, w: MK.phone.w + 8, h: MK.pave - MK.phone.y + 32 },
    walkTo: { x: 226, y: 364 },
    facing: 'up',
    on: {
      lookat: t("A red phone box. Very London! But I've got a mobile phone.", 'Eine rote Telefonzelle. Typisch London! Aber ich hab ein Handy.'),
      use: t('Who can I phone? Grandpa is in India.', 'Wen kann ich anrufen? Opa ist in Indien.'),
      open: t('Who can I phone? Grandpa is in India.', 'Wen kann ich anrufen? Opa ist in Indien.'),
    },
  }, { on: { use: MY_MOBILE(), open: MY_MOBILE() } }),
  {
    id: 'clock',
    name: t('clock', 'Uhr'),
    rect: { x: MK.clock.x - 22, y: MK.clock.y - 26, w: 44, h: 50 },
    on: {
      lookat: kitSays((s) =>
        !c2(s)
          ? t("Eight twenty! I'm late!", 'Acht Uhr zwanzig! Ich bin spät dran!')
          : on(s, 'capsuleTraded')
            ? t('Eleven fifty! Two hours in the attic!', 'Elf Uhr fünfzig! Zwei Stunden auf dem Dachboden!')
            : t("Nine thirty! I'm la… No. Not today.", 'Neun Uhr dreißig! Ich bin spä… Nein. Heute nicht.')
      ),
    },
  },
  // -- Mr Bellows' stall --
  withC2Verbs({
    id: 'stall',
    name: t('stall', 'Marktstand'),
    rect: { x: MK.stall.x0, y: MK.stall.top, w: MK.stall.x1 - MK.stall.x0, h: MK.stall.front - MK.stall.top },
    walkTo: { x: 500, y: 380 },
    facing: 'up',
    on: {
      lookat: t("Mr Bellows' stall. Apples, bananas and peanuts.", 'Der Stand von Herrn Bellows. Äpfel, Bananen und Erdnüsse.'),
      pickup: moneyFirst,
    },
    onItem: payFirst,
  }, {
    on: {
      lookat: kitSays((s) =>
        on(s, 'stepsFree')
          ? t('Steve is watching the stall. Nobody takes an apple!', 'Steve passt auf den Stand auf. Keiner nimmt einen Apfel!')
          : t(`Mr Bellows' stall. No peanuts. "SOLD OUT!"`, 'Der Stand von Herrn Bellows. Keine Erdnüsse. „AUSVERKAUFT!“')
      ),
      pickup: NO_TIME_CANAL(),
    },
  }),
  withC2Verbs({
    id: 'bellows',
    name: t('Mr Bellows', 'Herr Bellows'),
    // Chapter 2: at the top of the steps from `stepsFree` (bound to his actor
    // there, so he is on top of the toy shop behind him), at the canal from `clubHere`.
    get rect() {
      return bellowsAt(engine.state) === 'steps' ? BELLOWS_STEPS_RECT : BELLOWS_RECT;
    },
    get actor() {
      return bellowsAt(engine.state) === 'steps' ? 'bellows' : undefined;
    },
    get walkTo() {
      return bellowsAt(engine.state) === 'steps' ? BELLOWS_STEPS_SPOT : BELLOWS_SPOT;
    },
    visible: (s) => bellowsAt(s) !== 'away',
    facing: 'right',
    defaultVerb: 'talkto',
    on: {
      lookat: t("Mr Bellows. He sells fruit and peanuts. And he's VERY loud.", 'Herr Bellows. Er verkauft Obst und Erdnüsse. Und er ist SEHR laut.'),
      talkto: async (ctx) => ctx.dialog('bellows'),
    },
    onItem: {
      give: {
        fiftypence: async (ctx) => {
          if (escapedNotBought(ctx.state)) {
            await ctx.say('bellows', HOW_MANY());
            await ctx.dialog('bellowsPay');
            return;
          }
          await ctx.say('bellows', t('FIFTY P? WHAT FOR?', 'FÜNFZIG PENCE? WOFÜR?'));
          await ctx.playerSay(t('Er… no, thank you. Not now.', 'Äh … nein, danke. Jetzt nicht.'));
        },
        peanut: async (ctx) => {
          peanutOnKit(ctx);
          await ctx.wait(300);
          await ctx.say('bellows', t('A MOUSE? NO MICE AT MY STALL!', 'EINE MAUS? KEINE MÄUSE AN MEINEM STAND!'));
          await ctx.playerSay(t("He's an elephant!", 'Er ist ein Elefant!'));
          await ctx.say('bellows', t('HA HA HA!', 'HA HA HA!'));
          peanutAway(ctx);
        },
        peanuts: sayBellows("NO, NO! THEY'RE YOURS NOW!", 'NEIN, NEIN! DIE GEHÖREN JETZT DIR!'),
      },
    },
  }, {
    on: {
      lookat: kitSays((s) =>
        on(s, 'stepsFree')
          ? t('Mr Bellows. LOUD again. Good!', 'Herr Bellows. Wieder LAUT. Gut so!')
          : t("Mr Bellows. He's very quiet today. That isn't normal.", 'Herr Bellows. Er ist heute sehr leise. Das ist nicht normal.')
      ),
      talkto: talkToBellows,
    },
    onItem: {
      give: {
        peanuts: async (ctx) => {
          if (ctx.flag('stepsFree')) await ctx.say('bellows', t('MY OWN PEANUTS? NO, THANK YOU!', 'MEINE EIGENEN ERDNÜSSE? NEIN, DANKE!'));
          else await ctx.say('bellows', t('(quietly) My own peanuts? No, thank you.', '(leise) Meine eigenen Erdnüsse? Nein, danke.'));
        },
      },
    },
  }),
  withC2Verbs({
    id: 'bananas',
    name: t('bananas', 'Bananen'),
    rect: { x: MK.bananas.x, y: MK.bananas.y, w: MK.bananas.w, h: MK.bananas.h },
    walkTo: { x: 352, y: 384 },
    facing: 'up',
    on: {
      lookat: t('Bananas. A banana for my lunch?', 'Bananen. Eine Banane fürs Mittagessen?'),
      pickup: moneyFirst,
    },
    onItem: payFirst,
  }, { on: { pickup: NO_TIME_CANAL(), use: NO_TIME_CANAL() } }),
  withC2Verbs({
    id: 'apples',
    name: t('apples', 'Äpfel'),
    rect: { x: MK.apples.x, y: MK.apples.y, w: MK.apples.w, h: MK.apples.h },
    walkTo: { x: 444, y: 384 },
    facing: 'up',
    on: {
      lookat: t('Red apples. Fifty p.', 'Rote Äpfel. Fünfzig Pence.'),
      pickup: moneyFirst,
    },
    onItem: payFirst,
  }, { on: { pickup: NO_TIME_CANAL(), use: NO_TIME_CANAL() } }),
  withC2Verbs({
    id: 'sign',
    name: t('sign', 'Schild'),
    rect: { x: MK.sign.x, y: MK.sign.y, w: MK.sign.w, h: MK.sign.h },
    on: {
      lookat: t('"PEANUTS: twenty p, fifty p, one pound."', '„ERDNÜSSE: zwanzig Pence, fünfzig Pence, ein Pfund.“'),
    },
  }, { on: { lookat: t('"PEANUTS: SOLD OUT!"', '„ERDNÜSSE: AUSVERKAUFT!“') } }),
  {
    id: 'bag20',
    name: t('bag "20"', 'Tüte „20“'),
    rect: { x: MK.bags.b20.x - 22, y: MK.stall.counter - 8 - MK.bags.b20.h - 4, w: 44, h: MK.bags.b20.h + 8 },
    walkTo: BAGS_SPOT,
    facing: 'up',
    visible: (s) => !c2(s),
    on: {
      lookat: t('A small bag. "Twenty peanuts. Twenty p."', 'Eine kleine Tüte. „Zwanzig Erdnüsse. Zwanzig Pence.“'),
      pickup: moneyFirst,
      open: moneyFirst,
    },
    onItem: payFirst,
  },
  {
    id: 'bag50',
    name: t('bag "50"', 'Tüte „50“'),
    rect: { x: MK.bags.b50.x - 24, y: MK.stall.counter - 8 - MK.bags.b50.h - 6, w: 48, h: MK.bags.b50.h + 10 },
    walkTo: BAGS_SPOT,
    facing: 'up',
    visible: (s) => !s.getFlag('peanutBought') && !c2(s),
    on: {
      lookat: async (ctx) => {
        if (!ctx.flag('peanutEscaped')) {
          await ctx.playerSay(t('"Fifty peanuts. Fifty p."', '„Fünfzig Erdnüsse. Fünfzig Pence.“'));
          return;
        }
        await ctx.playerSay(t(`"Fifty peanuts." It's moving! And it says "toot"!`, '„Fünfzig Erdnüsse.“ Sie bewegt sich! Und sie macht „töröö“!'));
        if (ctx.easyMode) {
          await ctx.playerSay(t(`Peanut is in there! It's bag fifty. Let's say "fifty" to Mr Bellows!`, 'Peanut ist da drin! Das ist die Tüte fünfzig. Lass uns zu Herrn Bellows „fifty“ sagen!'));
        }
      },
      pickup: moneyFirst,
      open: moneyFirst,
      talkto: async (ctx) => {
        if (!ctx.flag('peanutEscaped')) {
          await ctx.playerSay(t("It's a bag. Bags don't talk.", 'Das ist eine Tüte. Tüten reden nicht.'));
          return;
        }
        await ctx.playerSay(t('Peanut? Are you in there?', 'Peanut? Bist du da drin?'));
        await ctx.say('peanutvoice', TOOT());
      },
    },
    onItem: payFirst,
  },
  {
    id: 'bag100',
    name: t('bag "100"', 'Tüte „100“'),
    rect: { x: MK.bags.b100.x - 27, y: MK.stall.counter - 8 - MK.bags.b100.h - 6, w: 54, h: MK.bags.b100.h + 10 },
    walkTo: BAGS_SPOT,
    facing: 'up',
    visible: (s) => !c2(s),
    on: {
      lookat: t('A big bag. "One hundred peanuts. One pound."', 'Eine große Tüte. „Hundert Erdnüsse. Ein Pfund.“'),
      pickup: moneyFirst,
      open: moneyFirst,
    },
    onItem: payFirst,
  },
  {
    id: 'flowers',
    name: t('flowers', 'Blumen'),
    rect: { x: MK.flowers.x0, y: 262, w: MK.flowers.x1 - MK.flowers.x0, h: MK.pave - 262 + 12 },
    walkTo: { x: 748, y: 372 },
    facing: 'up',
    on: {
      lookat: t('Flowers. Very nice.', 'Blumen. Sehr schön.'),
      pickup: t("They aren't mine.", 'Die gehören mir nicht.'),
    },
    onItem: {
      use: { peanut: peanutAt(TOOT, 'Yes, Peanut. They smell nice.', 'Ja, Peanut. Die riechen gut.') },
    },
  },
  // -- the toy shop, the crowd, the silver man --
  withC2Verbs({
    id: 'toyshop',
    name: t('toy shop', 'Spielzeugladen'),
    rect: { x: MK.toyshop.x0, y: 96, w: MK.toyshop.x1 - MK.toyshop.x0, h: MK.pave - 96 },
    walkTo: { x: 774, y: 368 },
    facing: 'up',
    on: {
      lookat: t("A toy shop. There's a big toy elephant in the window.", 'Ein Spielzeugladen. Im Schaufenster steht ein großer Spielzeugelefant.'),
      use: t("No time. I'm late!", 'Keine Zeit. Ich bin spät dran!'),
      open: t("No time. I'm late!", 'Keine Zeit. Ich bin spät dran!'),
    },
    onItem: {
      use: { peanut: peanutAt(() => t('Toot?', 'Töröö?'), "No, Peanut. It's a toy.", 'Nein, Peanut. Das ist ein Spielzeug.') },
    },
  }, {
    on: {
      lookat: t("The big toy elephant isn't in the window! Where is it?", 'Der große Spielzeugelefant ist nicht mehr im Schaufenster! Wo ist er?'),
      use: NOT_NOW(),
      open: NOT_NOW(),
    },
  }),
  {
    id: 'crowd',
    name: t('crowd', 'Menschenmenge'),
    rect: { x: 782, y: 262, w: 328, h: 186 },
    walkTo: CROWD_SPOT,
    facing: 'right',
    visible: (s) => !s.getFlag('crowdParted'),
    on: {
      lookat: t("A big crowd. They're watching the silver man. I can't get past!", 'Eine große Menschenmenge. Sie schauen dem Silbermann zu. Ich komme nicht vorbei!'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Excuse me!', 'Entschuldigung!'));
        await ctx.say('crowdvoice', t("Shhh! We're watching!", 'Pssst! Wir schauen zu!'));
        await ctx.playerSay(t("They don't listen. I need a big noise. A REALLY big noise…", 'Die hören nicht zu. Ich brauche einen lauten Krach. Einen RICHTIG lauten Krach …'));
        if (ctx.easyMode) {
          await ctx.playerSay(t("A big noise… Peanut's toot! And Peanut doesn't like mice…", 'Ein lauter Krach … Peanuts Töröö! Und Peanut mag keine Mäuse …'));
        }
      },
      push: t("They're big. I'm small.", 'Die sind groß. Ich bin klein.'),
      pull: t("They're big. I'm small.", 'Die sind groß. Ich bin klein.'),
    },
    onItem: {
      use: { peanut: crowdScene },
      give: {
        fiftypence: async (ctx) => {
          await ctx.say('crowdvoice', t("Shhh! We're watching!", 'Pssst! Wir schauen zu!'));
        },
        peanuts: NOT_FOR_BIRDS(),
      },
    },
  },
  withC2Verbs({
    id: 'statue',
    name: t('silver man', 'Silbermann'),
    rect: { x: MK.statue.x - 24, y: STATUE.y + 16, w: 48, h: MK.statue.box - STATUE.y - 16 },
    // Chapter 2: no crowd in the way, so Kit goes right up to his box.
    get walkTo() {
      return c2() ? { x: 872, y: 398 } : CROWD_SPOT;
    },
    facing: 'right',
    visible: statueVisible,
    on: {
      lookat: t("A silver man. He doesn't move. Is he real?", 'Ein Silbermann. Er bewegt sich nicht. Ist er echt?'),
      talkto: async (ctx) => ctx.dialog('statue'),
      pickup: t("No. He's a man, not a toy!", 'Nein. Er ist ein Mann, kein Spielzeug!'),
      push: t("I can't get past the crowd.", 'Ich komme nicht an der Menschenmenge vorbei.'),
    },
    onItem: {
      give: {
        fiftypence: statueWhispers('(whispers) No, keep it. Buy something nice.', '(flüstert) Nein, behalt es. Kauf dir was Schönes.'),
        peanuts: t("He doesn't eat. He's silver!", 'Er isst nicht. Er ist silbern!'),
      },
      use: { peanut: peanutAt(() => t('Toot?', 'Töröö?'), "Shhh, Peanut! He's working.", 'Pssst, Peanut! Er arbeitet.') },
    },
  }, {
    on: {
      lookat: t('Steve is a statue again. A very happy statue.', 'Steve ist wieder eine Statue. Eine sehr glückliche Statue.'),
      talkto: talkToStatue,
      push: NOT_NICE(),
    },
  }),
  withC2Verbs({
    id: 'statueSit',
    name: t('silver man', 'Silbermann'),
    rect: { x: 842, y: 276, w: 166, h: 80 },
    // Right of his legs and cane, so Kit doesn't hide him (or his sign);
    // chapter 2: a bit lower, in front of the people on the steps.
    get walkTo() {
      return c2() ? { x: 1022, y: 402 } : { x: 1034, y: 388 };
    },
    facing: 'left',
    visible: statueSitVisible,
    on: {
      lookat: t(`He's on the floor now. "BACK IN FIVE MINUTES."`, 'Jetzt sitzt er auf dem Boden. „BIN IN FÜNF MINUTEN ZURÜCK.“'),
      talkto: statueWhispers("I'm on a break. Back in five minutes!", 'Ich mache Pause. Bin in fünf Minuten zurück!'),
      pickup: t("No. He's a man, not a toy!", 'Nein. Er ist ein Mann, kein Spielzeug!'),
    },
    onItem: {
      give: {
        fiftypence: statueWhispers('(whispers) No, keep it. Buy something nice.', '(flüstert) Nein, behalt es. Kauf dir was Schönes.'),
        peanuts: t("He doesn't eat. He's silver!", 'Er isst nicht. Er ist silbern!'),
      },
      use: { peanut: peanutAt(() => t('Toot?', 'Töröö?'), "Shhh, Peanut! He's on a break.", 'Pssst, Peanut! Er macht Pause.') },
    },
  }, {
    on: {
      lookat: kitSays((s) =>
        on(s, 'capsuleTraded')
          ? t(`Steve, the silver man. "BACK IN FIVE MINUTES." Five minutes? It's eleven fifty!`, 'Steve, der Silbermann. „BIN IN FÜNF MINUTEN ZURÜCK.“ Fünf Minuten? Es ist elf Uhr fünfzig!')
          : t(`Steve, the silver man. "BACK IN FIVE MINUTES." Five minutes? It's nine thirty!`, 'Steve, der Silbermann. „BIN IN FÜNF MINUTEN ZURÜCK.“ Fünf Minuten? Es ist neun Uhr dreißig!')
      ),
      talkto: talkToSteve,
    },
  }),
  // -- the canal --
  {
    id: 'underground',
    name: t('Underground station', 'U-Bahn-Station'),
    rect: { x: MK.station.x, y: MK.station.y, w: MK.station.w, h: 74 },
    walkTo: { x: 1270, y: 368 },
    facing: 'up',
    on: {
      lookat: t('The Underground station. "Closed today. Sorry!" Well… next time.', 'Die U-Bahn-Station. „Heute geschlossen. Tut uns leid!“ Na ja … nächstes Mal.'),
      open: STATION_CLOSED,
      use: STATION_CLOSED,
    },
  },
  withC2Verbs({
    id: 'canal',
    name: t('canal', 'Kanal'),
    rect: { x: MK.gap.x0, y: 290, w: MK.gap.x1 - MK.gap.x0, h: MK.water.near + 8 - 290 },
    walkTo: { x: 1226, y: 366 },
    facing: 'up',
    on: {
      lookat: t('The canal. A boat and some ducks.', 'Der Kanal. Ein Boot und ein paar Enten.'),
    },
    onItem: { use: { peanut: noWater } },
  }, { on: { lookat: t('The canal. Peanut is in it. Behind the station!', 'Der Kanal. Peanut ist drin. Hinter der Station!') } }),
  withC2Verbs({
    id: 'bridge',
    name: t('bridge', 'Brücke'),
    rect: { x: MK.bridge.x0, y: MK.bridge.crown - 4, w: MK.bridge.x1 - MK.bridge.x0, h: 290 - MK.bridge.crown + 4 },
    walkTo: { x: 1226, y: 366 },
    facing: 'up',
    on: {
      lookat: t('An old bridge over the canal.', 'Eine alte Brücke über den Kanal.'),
      use: t("No time. I'm late!", 'Keine Zeit. Ich bin spät dran!'),
    },
  }, { on: { use: NOT_ON_BRIDGE() } }),
  withC2Verbs({
    id: 'people',
    name: t('people', 'Leute'),
    // The main group, left of the station's door (the two on the right are
    // just part of the bridge).
    rect: { x: BRIDGE_PEOPLE.x + 8, y: 212, w: 140, h: 52 },
    walkTo: { x: 1180, y: 366 },
    facing: 'up',
    visible: (s) => !!s.getFlag('crowdParted'),
    on: {
      lookat: t("They're looking for an elephant in the canal. Ha!", 'Sie suchen einen Elefanten im Kanal. Ha!'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Excuse me…', 'Entschuldigung …'));
        await ctx.say('crowdvoice', t("Shhh! We're looking for an elephant!", 'Pssst! Wir suchen einen Elefanten!'));
      },
      // They stand on the bridge's walkway: "Use" there means the bridge.
      use: t("No time. I'm late!", 'Keine Zeit. Ich bin spät dran!'),
    },
    onItem: { give: { peanuts: NOT_FOR_BIRDS() } },
  }, {
    on: {
      lookat: t("They're watching Peanut. Now there IS an elephant in the canal!", 'Sie schauen Peanut zu. Jetzt IST ein Elefant im Kanal!'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Excuse me…', 'Entschuldigung …'));
        await ctx.say('crowdvoice', WATCHING_ELEPHANT());
      },
      use: NOT_ON_BRIDGE(),
    },
  }),
  withC2Verbs({
    // Before the boat: it passes in front of the ducks, and its hotspot wins.
    id: 'ducks',
    name: t('ducks', 'Enten'),
    rect: { x: DUCKS.x + 2, y: DUCKS.y - 4, w: DUCKS.w - 6, h: DUCKS.h + 6 },
    walkTo: { x: 1226, y: 366 },
    facing: 'up',
    on: {
      lookat: t('Ducks.', 'Enten.'),
      talkto: async (ctx) => {
        await ctx.playerSay(t("Sorry, I'm late!", 'Entschuldigung, dass ich zu spät komme!'));
        await ctx.wait(400);
        await ctx.playerSay(t('"Quack."', '„Quak.“'));
      },
    },
    onItem: {
      give: { peanuts: NOT_FOR_BIRDS() },
      use: { peanut: noWater },
    },
  }, {
    on: {
      talkto: async (ctx) => {
        await ctx.playerSay(t('Hello, ducks! Have you got a VERY big friend?', 'Hallo, Enten! Habt ihr einen SEHR großen Freund?'));
        await ctx.wait(400);
        await ctx.playerSay(t('"Quack."', '„Quak.“'));
      },
    },
  }),
  {
    id: 'boat',
    name: t('boat', 'Boot'),
    get rect() {
      const x = boatObj?.x ?? -999;
      const x0 = Math.max(x + 4, MK.gap.x0);
      const x1 = Math.min(x + BOAT.w - 4, MK.gap.x1);
      return { x: x0, y: BOAT.y + 6, w: Math.max(0, x1 - x0), h: BOAT.h - 10 };
    },
    walkTo: { x: 1226, y: 366 },
    facing: 'up',
    // Chapter 2: BETTY is moored at the lock (no boat ambient).
    visible: (s) => {
      if (c2(s)) return false;
      const x = boatObj?.x;
      return x !== undefined && x + BOAT.w - 30 > MK.gap.x0 && x + 30 < MK.gap.x1;
    },
    on: {
      lookat: t('A long boat. A dog is asleep on it.', 'Ein langes Boot. Darauf schläft ein Hund.'),
      talkto: t("Hello, dog! … He's asleep.", 'Hallo, Hund! … Er schläft.'),
    },
    onItem: { use: { peanut: noWater } },
  },
  // -- the bus stop --
  withC2Verbs({
    id: 'shelter',
    name: t('bus stop', 'Bushaltestelle'),
    rect: { x: MK.stop.shelter.x, y: 190, w: MK.stop.shelter.w, h: MK.pave - 190 + 4 },
    walkTo: BUS_SPOT,
    facing: 'right',
    on: { lookat: async (ctx) => lookBusStop(ctx) },
  }, { on: { use: BUS_NO() } }),
  withC2Verbs({
    id: 'busstop',
    name: t('bus stop', 'Bushaltestelle'),
    rect: { x: MK.stop.pole - 22, y: 150, w: 44, h: MK.pave - 150 + 4 },
    walkTo: BUS_SPOT,
    facing: 'up',
    on: { lookat: async (ctx) => lookBusStop(ctx) },
  }, { on: { use: BUS_NO() } }),
  withC2Verbs({
    // Always there: the road at the stop, and the whole bus while one is at the
    // stop (it covers the shelter then).
    id: 'bus',
    name: t('bus', 'Bus'),
    get rect() {
      return bus.here ? { x: 1380, y: 180, w: 220, h: 240 } : { x: 1380, y: MK.kerb + 2, w: 220, h: 44 };
    },
    walkTo: BUS_SPOT,
    facing: 'right',
    // A plain click gets on a bus; with no bus it only walks to the stop.
    get defaultVerb() {
      return bus.here ? ('use' as const) : undefined;
    },
    on: {
      lookat: async (ctx) => {
        const n = bus.phase === 'leaving' ? 0 : bus.here;
        if (n === 13) await ctx.playerSay(t('Bus number thirteen.', 'Bus Nummer dreizehn.'));
        else if (n === 30) await ctx.playerSay(t("Bus number thirty! That's Mum's bus!", 'Bus Nummer dreißig! Das ist Mamas Bus!'));
        else if (bus.phase === 'leaving') await ctx.playerSay(t("Too late. It's leaving.", 'Zu spät. Er fährt weg.'));
        else await ctx.playerSay(t("No bus now. Let's wait.", 'Gerade kein Bus. Lass uns warten.'));
      },
      use: useBus,
      open: useBus,
      talkto: useBus,
    },
  }, { on: { use: BUS_NO(), open: BUS_NO(), talkto: BUS_NO() } }),
  ...PIGEONS.map(pigeonHotspot),
  ...C2_HOTSPOTS,
];

async function lookBusStop(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('The bus stop. "Bus thirteen: zoo. Bus thirty: Hilltop School."', 'Die Bushaltestelle. „Bus dreizehn: Zoo. Bus dreißig: Hilltop School.“'));
  // Chapter 1's bus puzzle only: in chapter 2 Kit has just come off the 30.
  if (ctx.easyMode && !c2(ctx.state)) {
    await ctx.playerSay(t("Thirty: Hilltop School. Thirty is Mum's bus. Not thirteen!", 'Dreißig: Hilltop School. Die Dreißig ist Mamas Bus. Nicht die Dreizehn!'));
  }
}

async function goHome(ctx: ScriptContext): Promise<void> {
  if (escapedNotBought(ctx.state)) {
    await ctx.playerSay(t('Not without Peanut!', 'Nicht ohne Peanut!'));
    return;
  }
  await ctx.goToRoom('kitchen', 'frontdoor');
}

// ---- ambient life ---------------------------------------------------------------------

/** Chapter 2, before the steps are free: quiet, sad Mr Bellows at his stall. */
async function bellowsMutters(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('stepsFree') || !idle(ctx) || !onScreen(ctx, BELLOWS_STALL.x)) return;
  const lines = [
    // Fifty, as on the apples' tag (the spec's "twenty p" is the bananas' price).
    () => t('(quietly) Apples… fifty p… nobody\'s buying…', '(leise) Äpfel … fünfzig Pence … keiner kauft …'),
    () => t('(quietly) No peanuts. Not one.', '(leise) Keine Erdnüsse. Keine einzige.'),
  ];
  await ctx.say('bellows', lines[shout++ % lines.length]());
}

/** Chapter 2, once the steps are free: Mr Bellows keeps them free. */
async function bellowsAtSteps(ctx: ScriptContext): Promise<void> {
  if (bellowsAt(ctx.state) !== 'steps' || !idle(ctx) || !onScreen(ctx, BELLOWS_STEPS.x)) return;
  const lines = [() => t('MAKE WAY! MAKE WAY!', 'PLATZ DA! PLATZ DA!'), () => t('NO PUSHING ON MY STEPS!', 'NICHT DRÄNGELN AUF MEINER TREPPE!')];
  await ctx.say('bellows', lines[shout++ % lines.length]());
}

/** A pigeon flutters up when Kit comes near, and lands again later. */
async function scarePigeons(ctx: ScriptContext): Promise<void> {
  const p = ctx.player;
  const visit = bus.visit;
  for (const pg of PIGEONS) {
    if (pg.away || Math.hypot(p.x - pg.x, (p.y - pg.y) * 1.6) > 74) continue;
    pg.away = true;
    void (async () => {
      const o = ctx.layerObj(pg.id);
      const dir = p.x < pg.x ? 1 : -1;
      o.setFlipX(dir < 0);
      if ('play' in o) o.play('market-pigeon-fly');
      await ctx.tween(o, { x: o.x + dir * 90, y: o.y - 60, ease: 'Quad.easeOut' }, 500, { skippable: false });
      await ctx.tween(o, { x: o.x + dir * 260, y: -40, ease: 'Sine.easeIn' }, 1400, { skippable: false });
      await pause(ctx, 8000 + Math.random() * 6000);
      if (visit !== bus.visit) return;
      // Back down to its spot, from the other side.
      o.setPosition(pg.x - PIGEON.w / 2 - dir * 260, -40);
      o.setFlipX(dir > 0);
      await ctx.tween(o, { x: pg.x - PIGEON.w / 2, y: pg.y - 22, ease: 'Sine.easeOut' }, 1800, { skippable: false });
      if (visit !== bus.visit) return;
      if ('play' in o) o.play('market-pigeon');
      o.setFlipX(Math.random() < 0.5);
      pg.away = false;
    })().catch(() => {});
  }
}

const ambients: RoomDef['ambients'] = [
  // The buses take turns at the stop (and Mum can't see Kit behind the crowd).
  { every: [6000, 10000], run: busCycle },
  {
    // Mr Bellows shouts his prices: a numbers exercise.
    every: [15000, 25000],
    run: async (ctx) => {
      if (c2(ctx.state)) {
        await bellowsMutters(ctx);
        return;
      }
      if (!idle(ctx) || !onScreen(ctx, 520)) return;
      const lines = [
        () => t('BANANAS! TWENTY P!', 'BANANEN! ZWANZIG PENCE!'),
        () => t('APPLES! FIFTY P!', 'ÄPFEL! FÜNFZIG PENCE!'),
        () => t('PEANUTS! TWENTY! FIFTY! ONE HUNDRED!', 'ERDNÜSSE! ZWANZIG! FÜNFZIG! HUNDERT!'),
      ];
      await ctx.say('bellows', lines[shout++ % lines.length]());
    },
  },
  {
    // The "50" bag: toot!
    every: [7000, 12000],
    run: async (ctx) => {
      if (c2(ctx.state) || !escapedNotBought(ctx.state) || !idle(ctx) || !onScreen(ctx, MK.bags.b50.x)) return;
      await ctx.say('peanutvoice', t('toot!', 'töröö!'));
    },
  },
  // The silver man blinks.
  { every: [2500, 6500], run: async (ctx) => blink(ctx, false) },
  {
    // The crowd sways.
    every: [100, 500],
    run: async (ctx) => {
      if (ctx.flag('crowdParted') || crowdStaged) return;
      const l = ctx.layerObj('crowdL');
      const r = ctx.layerObj('crowdR');
      await Promise.all([
        ctx.tween(l, { y: CROWD_L.y - 2, x: CROWD_L.x + 1, ease: 'Sine.easeInOut', yoyo: true }, 650, { skippable: false }),
        ctx.tween(r, { y: CROWD_R.y - 3, x: CROWD_R.x - 1, ease: 'Sine.easeInOut', yoyo: true, delay: 180 }, 720, { skippable: false }),
      ]);
    },
  },
  {
    // The ducks bob and paddle.
    every: [50, 300],
    run: async (ctx) => {
      const d = ctx.layerObj('ducks');
      const dx = (Math.random() - 0.5) * 16;
      await ctx.tween(d, { x: DUCKS.x + dx, y: DUCKS.y - 1.5, ease: 'Sine.easeInOut', yoyo: true }, 1700, { skippable: false });
    },
  },
  {
    // The narrowboat glides past (every 35–50 s with its 20 s crossing).
    every: [15000, 30000],
    run: async (ctx) => {
      // Chapter 2: BETTY is moored at the lock.
      if (c2(ctx.state)) return;
      const visit = bus.visit;
      const b = ctx.layerObj('boat');
      b.setPosition(BOAT_X0, BOAT.y);
      boatObj = b;
      await ctx.tween(b, { x: BOAT_X1, ease: 'Linear' }, 21000, { skippable: false });
      if (visit === bus.visit) boatObj = null;
    },
  },
  // Pigeons flutter up when Kit comes near.
  { every: [200, 300], run: scarePigeons },
  // Chapter 2: Mr Bellows, LOUD again, at the top of the steps.
  { every: [12000, 20000], run: async (ctx) => bellowsAtSteps(ctx) },
  {
    // Chapter 2: the rest of the first arrival after the player's turn
    // (firstArrival hands it over): a cutscene of its own.
    every: [200, 200],
    run: async (ctx) => {
      if (!turnTaken(ctx, ARRIVAL_TURN)) return;
      await ctx.cutscene(async (c) => {
        await c.once('c2MarketTwigg', arrivalRest);
      });
    },
  },
];

// ---- the room -------------------------------------------------------------------------

const walkBefore = [
  { x: 20, y: 350 },
  { x: 790, y: 350 },
  { x: 790, y: 445 },
  { x: 10, y: 445 },
];
const walkAfter = [
  { x: 20, y: 350 },
  { x: 1580, y: 350 },
  { x: 1580, y: MK.kerb - 2 },
  { x: 1180, y: MK.kerb - 2 },
  { x: 1112, y: 445 },
  { x: 10, y: 445 },
];

const pigeonLayer = (pg: Pigeon) => ({
  id: pg.id,
  depth: pg.y,
  anim: 'market-pigeon',
  x: pg.x - PIGEON.w / 2,
  y: pg.y - 22,
});

/** The room's own assets. Chapter 2's frames (the far giant, the crowd on
 *  the steps) are always in: an anim layer needs its animation even while
 *  hidden. The `assets` getter adds the chapter-2 casts. */
const BASE_ASSETS: AssetManifest = {
    svgActors: [BELLOWS_ACTOR],
    svgImages: [...BAG50_FRAMES, ...crowdFrames('L'), ...crowdFrames('R'), ...BUNTING_FRAMES, ...PIGEON_FRAMES, ...GIANT_FRAMES, ...CROWD_STEPS_FRAMES],
    anims: [
      // Peanut rummages in the bag: still, wiggle, still, wiggle the other way…
      { key: 'market-bag50-wiggle', frameRate: 9, textures: [0, 1, 0, 3, 0, 1, 0, 0, 0, 0, 3, 0, 1, 0, 0, 0, 0, 0].map((f) => BAG50_FRAMES[f].key) },
      { key: 'market-crowdL', frameRate: 2.4, textures: crowdFrames('L').map((f) => f.key) },
      { key: 'market-crowdR', frameRate: 2.6, textures: crowdFrames('R').map((f) => f.key) },
      { key: 'market-bunting', frameRate: 2.5, textures: BUNTING_FRAMES.map((f) => f.key) },
      { key: 'market-pigeon', frameRate: 3, textures: [0, 0, 1, 0, 1, 1, 0, 0, 0].map((f) => PIGEON_FRAMES[f].key) },
      { key: 'market-pigeon-fly', frameRate: 12, textures: [PIGEON_FRAMES[2].key, PIGEON_FRAMES[3].key] },
      // Chapter 2: the fountain spurts and the ears flap; the crowd on the steps sways.
      { key: 'market-giant', frameRate: 3, textures: GIANT_FRAMES.map((f) => f.key) },
      { key: 'market-crowdsteps', frameRate: 2.5, textures: CROWD_STEPS_FRAMES.map((f) => f.key) },
    ],
};

/** Chapter 1's actors; chapter 2 adds the shared ones and Mrs Twigg's far voice. */
const ACTORS: RoomActorPlacement[] = [
  { id: 'bellows', x: 520, y: 346, facing: 'down' },
  { id: 'peanutonkit', x: OFF, y: 400 },
  { id: 'peanut', x: OFF, y: 400 },
  { id: 'peanutvoice', x: MK.bags.b50.x, y: vy(226) },
  { id: 'statue', x: MK.statue.x, y: vy(132) },
  { id: 'crowdvoice', x: 944, y: vy(258) },
  { id: 'mumvoice', x: MK.bus.x + 60, y: vy(180) },
  { id: 'drivervoice', x: MK.bus.x + 60, y: vy(180) },
];
const ACTORS_C2: RoomActorPlacement[] = withC2Actors([...ACTORS, { id: 'twiggvoice', x: AWAY.x, y: AWAY.y }]);

/** Chapter 2's layers that sit right on the street (spec 2.4), all hidden in chapter 1
 *  except the steps (drawn in both chapters; their hotspot is chapter 2's). */
const C2_STREET_LAYERS: LayerDef[] = [
  {
    id: 'footprints',
    depth: Layer.BEHIND,
    x: FOOTPRINTS.x,
    y: FOOTPRINTS.y,
    w: FOOTPRINTS.w,
    h: FOOTPRINTS.h,
    svg: cut(FOOTPRINTS.x, FOOTPRINTS.y, footprintsArt()),
    visible: (s) => c2(s),
  },
  { id: 'toyempty', depth: Layer.BEHIND, x: TOY_WINDOW.x, y: TOY_WINDOW.y, w: TOY_WINDOW.w, h: TOY_WINDOW.h, svg: toyEmptyArt(), visible: (s) => c2(s) },
  {
    id: 'clockc2',
    depth: Layer.BEHIND,
    x: CLOCK_FACE.x,
    y: CLOCK_FACE.y,
    w: CLOCK_FACE.w,
    h: CLOCK_FACE.h,
    svg: (s) => (s.getFlag('capsuleTraded') ? clockFaceArt(11, 50) : clockFaceArt(9, 30)),
    visible: (s) => c2(s),
  },
  { id: 'steps', depth: Layer.BEHIND, x: STEPS.x, y: STEPS.y, w: STEPS.w, h: STEPS.h, svg: stepsArt() },
];

const room: RoomDef = {
  id: 'market',
  name: t('Crumpet Street Market', 'Crumpet-Street-Markt'),
  size: { w: W, h: 450 },
  music: 'market',
  get assets() {
    return c2() ? withC2Casts(BASE_ASSETS) : BASE_ASSETS;
  },
  layers: [
    { id: 'far', depth: Layer.BEHIND, w: W, h: 450, svg: farLayer() },
    // Chapter 2: giant Peanut in the canal behind the station, Mrs Twigg on his head.
    { id: 'giantfar', depth: Layer.BEHIND, x: GIANT.x, y: GIANT.y, anim: 'market-giant', visible: (s) => c2(s) && !s.getFlag('peanutSmall') },
    {
      id: 'crowdbridge',
      depth: Layer.BEHIND,
      x: BRIDGE_PEOPLE.x,
      y: BRIDGE_PEOPLE.y,
      w: BRIDGE_PEOPLE.w,
      h: BRIDGE_PEOPLE.h,
      svg: cut(BRIDGE_PEOPLE.x, BRIDGE_PEOPLE.y, crowdBridgeArt()),
      visible: (s) => !!s.getFlag('crowdParted'),
    },
    // The ducks (local art) bob near the far bank; the boat passes in front of them.
    { id: 'ducks', depth: Layer.BEHIND, x: DUCKS.x, y: DUCKS.y, w: DUCKS.w, h: DUCKS.h, svg: ducksArt() },
    { id: 'boat', depth: Layer.BEHIND, x: BOAT_X0, y: BOAT.y, w: BOAT.w, h: BOAT.h, svg: boatArt(), visible: (s) => !c2(s) },
    { id: 'street', depth: Layer.BEHIND, w: W, h: 450, svg: streetLayer() },
    ...C2_STREET_LAYERS,
    { id: 'bunting', depth: Layer.BEHIND, x: BUNTING.x, y: BUNTING.y, anim: 'market-bunting' },
    { id: 'statueBox', depth: Layer.BEHIND, x: STATUE_BOX.x, y: STATUE_BOX.y, w: STATUE_BOX.w, h: STATUE_BOX.h, svg: cut(STATUE_BOX.x, STATUE_BOX.y, statueBox()) },
    {
      id: 'statue',
      depth: Layer.BEHIND,
      x: STATUE.x,
      y: STATUE.y,
      w: STATUE.w,
      h: STATUE.h,
      svg: cut(STATUE.x, STATUE.y, statueStanding()),
      visible: statueVisible,
    },
    {
      id: 'blink',
      depth: Layer.BEHIND,
      x: BLINK.x,
      y: BLINK.y,
      w: BLINK.w,
      h: BLINK.h,
      svg: blinkArt(),
      alpha: 0,
      visible: statueVisible,
    },
    {
      id: 'statueSit',
      depth: 352,
      x: STATUE_SIT.x,
      y: STATUE_SIT.y,
      w: STATUE_SIT.w,
      h: STATUE_SIT.h,
      svg: cut(STATUE_SIT.x, STATUE_SIT.y, statueSitting()),
      visible: statueSitVisible,
    },
    {
      id: 'blinkSit',
      depth: 352,
      x: BLINK_SIT.x,
      y: BLINK_SIT.y,
      w: BLINK_SIT.w,
      h: BLINK_SIT.h,
      svg: blinkArt(),
      alpha: 0,
      visible: statueSitVisible,
    },
    ...PIGEONS.map(pigeonLayer),
    // Chapter 2: Steve minds the stall, frozen behind the counter.
    {
      id: 'stevestall',
      depth: 348,
      x: STEVE_STALL.x,
      y: STEVE_STALL.y,
      w: STEVE_STALL.w,
      h: STEVE_STALL.h,
      svg: steveStallArt(),
      visible: (s) => c2(s) && !!s.getFlag('stepsFree'),
    },
    // Chapter 2: the peanut bags are gone.
    { id: 'counter', depth: 349, x: COUNTER.x, y: COUNTER.y, w: COUNTER.w, h: COUNTER.h, svg: (s) => cut(COUNTER.x, COUNTER.y, counterArt(!c2(s))) },
    // Chapter 2: "SOLD OUT!", a crate on its side and shells. Just under 350, so
    // Kit at the top of the pavement (y 350) stays in front of it.
    { id: 'soldout', depth: 349.5, x: SOLDOUT.x, y: SOLDOUT.y, w: SOLDOUT.w, h: SOLDOUT.h, svg: soldoutArt(), visible: (s) => c2(s) },
    {
      id: 'bag50',
      depth: 349,
      x: BAG50.x,
      y: BAG50.y,
      w: BAG50.w,
      h: BAG50.h,
      svg: cut(BAG50.x, BAG50.y, bag50Art(0)),
      visible: (s) => !s.getFlag('peanutEscaped'),
    },
    {
      id: 'bag50wiggle',
      depth: 349,
      x: BAG50.x,
      y: BAG50.y,
      anim: 'market-bag50-wiggle',
      visible: (s) => escapedNotBought(s),
    },
    { id: 'crowdL', depth: 392, x: CROWD_L.x, y: CROWD_L.y, anim: 'market-crowdL', visible: (s) => !s.getFlag('crowdParted') },
    { id: 'crowdR', depth: 392, x: CROWD_R.x, y: CROWD_R.y, anim: 'market-crowdR', visible: (s) => !s.getFlag('crowdParted') },
    // Chapter 2: eight people with phones on the towpath steps.
    { id: 'crowdsteps', depth: 392, x: CROWD_STEPS.x, y: CROWD_STEPS.y, anim: 'market-crowdsteps', visible: (s) => c2(s) && !s.getFlag('stepsFree') },
    { id: 'bus13', depth: 447, x: BUS_OFF, y: MK.bus.y, w: MK.bus.w, h: MK.bus.h, svg: busArt(13) },
    { id: 'bus30', depth: 447, x: BUS_OFF, y: MK.bus.y, w: MK.bus.w, h: MK.bus.h, svg: busArt(30) },
    { id: 'light', depth: Layer.FRONT, w: W, h: 450, svg: lightArt(), alpha: 0.08 },
  ],
  walkArea: (s) => (s.getFlag('crowdParted') ? walkAfter : walkBefore),
  scaling: SCALING,
  entries: {
    home: { x: 170, y: 410, facing: 'right' },
    // Chapter 2: off bus 30, and up the towpath steps from the canal.
    bus: { x: 1420, y: 388, facing: 'left' },
    steps: { x: 1120, y: 396, facing: 'left' },
  },
  get actors() {
    return c2() ? ACTORS_C2 : ACTORS;
  },
  regions: [
    {
      // Peanut smells the peanuts (once: the flag is the story state, so a
      // game or dev scene that arrives with Peanut before the escape always
      // gets it, whatever once-keys it carries).
      id: 'escape',
      rect: { x: 380, y: 330, w: 1220, h: 130 },
      active: (s) => !s.getFlag('peanutEscaped') && s.hasItem('peanut'),
      onEnter: async (ctx) => {
        if (!ctx.flag('peanutEscaped')) await escapeScene(ctx);
      },
    },
  ],
  hotspots,
  ambients,
  onExit: async () => dropTurn(),
  async onEnter(ctx) {
    // A fresh visit: no bus at the stop, no boat on the canal, pigeons down.
    bus.visit++;
    bus.here = 0;
    bus.phase = 'none';
    bus.boarding = false;
    bus.hold = 0;
    bus.next = 13;
    bus.mumCalled = false;
    boatObj = null;
    crowdStaged = false;
    for (const pg of PIGEONS) pg.away = false;
    makeWayNext = false;
    placeVoices(ctx);
    ctx.place('peanutonkit', OFF, 400, 'down');
    ctx.place('peanut', OFF, 400, 'down');
    if (c2(ctx.state)) await enterC2(ctx);
  },
};

export const MARKET: RoomModule = {
  room,
  items: ITEMS,
  dialogs: { ...DIALOGS, ...C2_DIALOGS_MARKET },
  icons: MARKET_ICONS,
  devScenes: [
    devScene('market', 'Market · first visit', 'market', 'home', KITCHEN_DONE, ['phone', 'peanut', 'pencilcase', 'fiftypence']),
    devScene('market-bag', 'Market · Peanut in the bag', 'market', 'home', { ...KITCHEN_DONE, peanutEscaped: true }, ['phone', 'pencilcase', 'fiftypence']),
    devScene('market-paid', 'Market · peanuts bought', 'market', 'home', { ...KITCHEN_DONE, peanutEscaped: true, peanutBought: true }, ['phone', 'peanut', 'pencilcase', 'peanuts']),
    devScene('market-crowd', 'Market · crowd parted', 'market', 'home', { ...KITCHEN_DONE, peanutEscaped: true, peanutBought: true, crowdParted: true }, ['phone', 'peanut', 'pencilcase', 'peanuts']),
    // Chapter 2 (spec 9.4).
    devScene('c2-market', 'Ch2 · market, bus 30 arrives', 'market', 'bus', { ...C2_SCHOOL, 'once:c2Market': false, 'once:c2MarketTwigg': false, 'once:wordTowpath': false }, I2),
    devScene('c2-market-steve', 'Ch2 · Steve happy, Bellows asked', 'market', 'home', { ...C2_SCHOOL, steveSadTold: true, steveHappy: true, bellowsAsked: true }, I2),
    devScene('c2-market-free', 'Ch2 · steps free, no capsule yet', 'market', 'home', { ...C2_SCHOOL, ...C2_STEPS }, I2),
    devScene('c2-market-back', 'Ch2 · back at the market with the capsule', 'market', 'home', { ...C2_CAPSULE, 'once:c2MarketBack': false }, I3),
  ],
};
