import { Layer, type DialogChoice, type DialogDef, type Facing, type HotspotDef, type ItemDef, type RoomDef, type Vec2 } from '../../engine/types';
import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import {
  BOAT_BOX,
  BUS,
  CANAL_FRAMES,
  CANAL_ICONS,
  CLASSFAR,
  CLASSFAR_FRAMES,
  CLASSNEAR,
  CLASSNEAR_FRAMES,
  CN,
  CRATE_BOX,
  DOGUP,
  FOUNTAIN,
  FOUNTAIN_FRAMES,
  GIANT,
  GIANTCRATE,
  HAT,
  LEFTOVERS,
  LOCKCALM_FRAMES,
  LOCKWATER,
  LOCKWATER_FRAMES,
  NUT,
  POLAROID,
  PUFF,
  ROPEPULL,
  ROPE_BOX,
  ROPE_ENDS,
  SIGN_BOX,
  SKATERING,
  SKATERING_FRAMES,
  SLIDE,
  SLIDE_SEAT,
  SPLASH,
  TRUNK_TIP,
  TWIGG_HEAD,
  TWIGG_ON_HEAD,
  bgArt,
  boatArt,
  busBridgeArt,
  crateArt,
  cut,
  dogUpArt,
  farArt,
  giantCrateArt,
  giantLockArt,
  hatArt,
  leftoversArt,
  lightArt,
  nutArt,
  polaroidArt,
  puffArt,
  ropeArt,
  ropePullArt,
  signArt,
  slideArt,
  splashArt,
  twiggHeadArt,
} from '../art/canal';
import { BELLOWS_ACTOR } from '../art/cast/bellows';
import { DOLLOP_CAST } from '../art/cast/dollop';
import { KIT_HAIR_TOP, KIT_REACH_HAND } from '../art/cast/kit';
import { PEANUT_CAT } from '../art/cast/peanut';
import { TWIGG_ACTOR, TWIGG_BARE_ACTOR } from '../art/cast/twigg';
import {
  AWAY,
  CLUB_TURN,
  EASY,
  easy,
  finaleItems,
  giveTurn,
  goalLines,
  mouseBack,
  placeWanda,
  sevenSay,
  turnTaken,
  wandaHotspot,
  withC2Actors,
  withC2Casts,
  wordGag,
} from '../c2';
import { C2_CANAL, I2, I3, I4, devScene } from '../dev';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * Scene 5 of chapter 2: the canal lock below Crumpet Street (spec §2.8, §4.2
 * C and F1–F4, §5.11, §5.12, §6.1, §6.2). A sunny London towpath, 1400 px
 * wide: the steps and the bridge on the left, the narrowboat BETTY, the lock
 * with giant Peanut sitting in it (Mrs Twigg on his head under her red
 * umbrella), and the back of the Underground station with its clock and the
 * seven fruit crates on the right.
 *
 * The puzzles: phone the school (F1, `school2`; after the player's turn
 * `clubArrives`), tell Mrs
 * Twigg the time and pull BETTY under the trunk (F2, `twiggTop` →
 * `twiggSlides`), show Peanut a mouse (F3, `mouseScare`), give him the
 * capsule peanut (F4, `shrink`) — then the towpath finale (§6.2), which ends
 * in the attic (§6.1: the evening sting is the attic's own cutscene).
 *
 * Durable state is flags + repaint only. The staging layers (splash, POP,
 * bus, photo, the rope being pulled, Mrs Twigg sliding, the dog waking) are
 * transient: they start at alpha 0 and every scene that shows one hides it
 * again before it ends (Esc runs a scene to its end).
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const W = CN.w;
const H = CN.h;
const on = (k: string): boolean => !!engine.state?.getFlag(k);

// ---- spots ---------------------------------------------------------------------------------

const STEPS_SPOT = P(200, 404);
/** Kit in front of the lock / the crate (the giant's walk-to spots). */
const LOCK_SPOT = P(760, 404);
const CRATE_SPOT = P(1110, 410);
/** Kit at the bollard, pulling BETTY's rope. */
const ROPE_SPOT = P(548, 404);
/** The club's spots (spec §2.8 "Who"), and Mrs Twigg's once she is down.
 *  Grandma stands 12 px left of the spec's (480, 410): there her sprite
 *  covered BETTY's rope and the bollard, and a click on the rope reached her. */
const GRANDMA_SPOT = P(468, 410);
const DOLLOP_SPOT = P(400, 418);
const BELLOWS_SPOT = P(330, 410);
const TWIGG_SPOT = P(680, 404);
/** Mrs Dollop on the iron bollard (F3), Mr Bellows behind Grandma. */
const BOLLARD_TOP = P(CN.bollard.x, CN.bollard.top + 2);
const BELLOWS_HIDE = P(458, 392);
/** Round the crate for F4 and the finale: everybody comes to watch. */
const GATHER: Record<string, Vec2> = {
  twigg: P(1030, 410),
  wanda: P(966, 416),
  grandma: P(1290, 420),
  dollop: P(892, 422),
  bellows: P(810, 412),
};
const FINALE_SPOT = P(1150, 410);
/** Where Kit gives Mrs Twigg her pointer back (spec §6.2 row 8): right of
 *  her, clear of Wanda on her left. */
const POINTER_SPOT = P(1100, 410);
/** The crate's top (Peanut's feet, small and cat-sized), and where the giant
 *  layer is anchored while it shrinks (the top of the crate stays put). */
const CRATE_TOP = P(1206, 318);
/** The camera in the mouse scare (centre x): on the giant landing on the
 *  crate; on the bollard end (Mrs Dollop, Mr Bellows, Grandma, Wanda, Kit);
 *  on the ring round the crate with the club and Kit still in view. */
const SCARE_CRATE = 900;
const SCARE_BOLLARD = 620;
const SCARE_RING = 820;
/** The camera (centre x) on the steps end: the club coming down, Mrs Twigg on his head. */
const STEPS_VIEW = 480;

/** The scaling band of the room (spec §2.8). */
function scaleAt(y: number): number {
  const k = Math.min(1, Math.max(0, (y - 356) / (444 - 356)));
  return 1 + 0.1 * k;
}

/** A voice actor's feet for a speech line whose bottom is at `bottom` (the
 *  blank voice frame is 120 high and scales with the room's band). */
function vy(bottom: number): number {
  if (bottom + 124 <= 356) return bottom + 124;
  const y = (bottom + 124 - (12 * 356) / 88) / (1 - 12 / 88);
  return y <= 444 ? y : bottom + 136;
}

/** Where the voices stand (their lines appear above). Lines near the top of
 *  the room stay clear of the DE / options / sound buttons at the top right
 *  of the screen (x ≥ 790, y < 50): Peanut on the crate speaks from over his
 *  left ear, which is never that far right at the scroll positions his lines
 *  are said at (the scare's ring view, centred at SCARE_RING, is the furthest
 *  left), and Mrs Twigg on his head see `twiggSays`. */
const V = {
  peanutLock: P(700, 210),
  peanutCrate: P(1070, vy(60)),
  twiggTop: P(TWIGG_ON_HEAD.x, vy(50)),
  twiggTopLow: P(TWIGG_ON_HEAD.x, vy(150)),
  classFar: P(430, vy(186)),
  classRing: P(1232, vy(276)),
  everybodyLock: P(700, 300),
  everybodyCrate: P(1180, vy(200)),
  echo: P(120, 160),
  dog: P(CN.cushion.x + CN.cushion.w / 2, vy(196)),
  dogMoved: P(CN.cushion.x + CN.cushion.w / 2 + CN.boat.moved, vy(196)),
  mum: P(150, 40),
};

/** The giant's hotspot on the crate: his body and the crate column. */
const CRATE_POLY: Vec2[] = [P(1060, 30), P(1396, 30), P(1396, 300), P(1250, 300), P(1250, 358), P(1168, 358), P(1168, 300), P(1060, 300)];

const onCrateState = (s: GameState): boolean => !!s.getFlag('peanutOut') && !s.getFlag('peanutSmall');
const onCrate = (): boolean => !!engine.state && onCrateState(engine.state);

// ---- lines used more than once -------------------------------------------------------------

const TOOT = t('Toot!', 'Töröö!');
const TOOT_DOT = t('Toot.', 'Töröö.');
const TOOT_Q = t('Toot?', 'Töröö?');
const TOOT_UNSURE = t('Toot…?', 'Töröö …?');
const TOOOOT = t('TOOOOT!', 'TÖRÖÖÖÖ!');
const NO_WATER = t('No, Peanut! NO WATER!', 'Nein, Peanut! KEIN WASSER!');
const DRINK = t("DON'T drink the canal, Peanut!", 'Trink NICHT den Kanal leer, Peanut!');
const FAVOURITE = t('No! Elephants are my favourite animals!', 'Nein! Elefanten sind meine Lieblingstiere!');
const WHEEE = t('Wheee!', 'Juhuuu!');
const YES = t('Yes!', 'Ja!');
const NOT_NICE = t("No. That isn't nice!", 'Nein. Das ist nicht nett!');
const NO_ADD_WATER = t("NO! DON'T add water!", 'NEIN! KEIN Wasser dazugeben!');
const MOUSE_NICE = t("It's OK, Peanut. The mouse is nice.", 'Alles gut, Peanut. Die Maus ist nett.');
const CLUB_CATCH = t('My club and I can catch an elephant!', 'Mein Klub und ich können einen Elefanten fangen!');
const STATION_CLOSED = t('The station is closed.', 'Die Station ist geschlossen.');
const HEAVY_GATES = t("They're very heavy. I can't push them.", 'Die sind sehr schwer. Die kann ich nicht schieben.');
const VERY_BIG = t("He's very big. I'm very small.", 'Er ist sehr groß. Ich bin sehr klein.');
const SMALL_AGAIN = t("Peanut! You're small again!", 'Peanut! Du bist wieder klein!');
const IS_THAT_MY_POINTER = t('Kit! Is that my pointer?', 'Kit! Ist das mein Zeigestock?');
/** On the towpath between the HOORAY and the pointer going back (`smallAgain`). */
const pointerDueState = (s: GameState): boolean => !!s.getFlag('peanutSmall') && s.inventory.includes('pointer');
const pointerDue = (ctx: ScriptContext): boolean => pointerDueState(ctx.state);

// ---- small helpers -------------------------------------------------------------------------

/** Nobody is busy: no scene, no dialog, no menu (for the ambients). */
const idle = (ctx: ScriptContext): boolean => !ctx.busy && !engine.dialogMode && !engine.menuOpen;

/** Is room x `x` on screen (with a margin)? */
function onScreen(ctx: ScriptContext, x: number, margin = 40): boolean {
  const v = ctx.scene.cameras.main.worldView;
  return x >= v.x + margin && x <= v.right - margin;
}

/** Mrs Twigg speaks: her puppet once she is down, else the voice on the
 *  giant's head. That voice's lines appear just above her, unless she is on
 *  the right of the screen: there a long line (two lines and the German
 *  under them) would reach up under the buttons at the top right, so it
 *  appears a little lower, over her. */
async function twiggSays(ctx: ScriptContext, line: string): Promise<void> {
  if (ctx.flag('twiggDown')) return ctx.say('twigg', line);
  const high = TWIGG_ON_HEAD.x - ctx.scene.cameras.main.scrollX <= 560;
  const p = high ? V.twiggTop : V.twiggTopLow;
  ctx.place('twiggvoice', p.x, p.y);
  return ctx.say('twiggvoice', line);
}

/** The next easy line of "What now?" (spec §4.4), in easy mode. */
async function nextEasy(ctx: ScriptContext): Promise<void> {
  const line = goalLines(ctx.state, 'canal').kit;
  if (line) await easy(ctx, line);
}

/** Put the voices and puppets where the flags say (room entry, and after
 *  the scenes that change it). */
function placeVoices(ctx: ScriptContext): void {
  const out = ctx.flag('peanutOut');
  const pv = out ? V.peanutCrate : V.peanutLock;
  ctx.place('peanutvoice', pv.x, pv.y);
  const tv = ctx.flag('twiggDown') ? AWAY : V.twiggTop;
  ctx.place('twiggvoice', tv.x, tv.y);
  const cv = !ctx.flag('clubHere') ? AWAY : out ? V.classRing : V.classFar;
  ctx.place('classvoice', cv.x, cv.y);
  const ev = out ? V.everybodyCrate : V.everybodyLock;
  ctx.place('everybody', ev.x, ev.y);
  const dv = ctx.flag('boatMoved') ? V.dogMoved : V.dog;
  ctx.place('dog', dv.x, dv.y);
  ctx.place('echovoice', V.echo.x, V.echo.y);
}

function placeCast(ctx: ScriptContext): void {
  for (const id of ['peanut', 'peanutcat', 'peanutonkit', 'mouse']) ctx.place(id, AWAY.x, AWAY.y);
  if (ctx.flag('peanutSmall')) {
    // Round the crate, as the POPs left them (the towpath before the pointer goes back).
    for (const [id, p] of Object.entries(GATHER)) ctx.place(id, p.x, p.y, id === 'grandma' ? 'left' : 'right');
    return;
  }
  const club = ctx.flag('clubHere');
  const spot = (id: string, p: Vec2, f: Facing) => (club ? ctx.place(id, p.x, p.y, f) : ctx.place(id, AWAY.x, AWAY.y));
  spot('grandma', GRANDMA_SPOT, 'right');
  spot('dollop', DOLLOP_SPOT, 'right');
  spot('bellows', BELLOWS_SPOT, 'right');
  if (ctx.flag('twiggDown')) ctx.place('twigg', TWIGG_SPOT.x, TWIGG_SPOT.y, 'left');
  else ctx.place('twigg', AWAY.x, AWAY.y);
}

/** Tween a puppet through the air (a hop), keeping its sprite in step. */
async function hop(ctx: ScriptContext, id: string, to: Vec2, height = 36, ms = 360): Promise<void> {
  const s = ctx.actor(id).sprite;
  const from = P(s.x, s.y);
  const k = { v: 0 };
  const put = () => s.setPosition(from.x + (to.x - from.x) * k.v, from.y + (to.y - from.y) * k.v - Math.sin(Math.PI * k.v) * height);
  await ctx.tween(k, { v: 1, ease: 'Linear', onUpdate: put }, ms);
  s.setPosition(to.x, to.y);
}

/** A splash of canal water: the burst rises and falls at (x, bottom). */
async function splash(ctx: ScriptContext, x: number, bottom: number, layer = 'splash'): Promise<void> {
  const o = ctx.layerObj(layer);
  const skippable = layer === 'splash';
  o.setPosition(x - SPLASH.w / 2, bottom - SPLASH.h + 20).setAlpha(1).setScale(1, 0.5);
  await ctx.tween(o, { y: bottom - SPLASH.h, scaleY: 1, ease: 'Back.easeOut' }, 260, { skippable });
  await ctx.tween(o, { y: bottom - SPLASH.h + 26, alpha: 0, ease: 'Quad.easeIn' }, 520, { skippable });
  o.setAlpha(0).setScale(1);
}

/** POP! A white cloud with a star at (x, y), centred. `swap` runs at its peak. */
async function pop(ctx: ScriptContext, x: number, y: number, swap: () => Promise<void> | void): Promise<void> {
  const o = ctx.layerObj('puff');
  o.setPosition(x - (PUFF.w * 0.4) / 2, y - (PUFF.h * 0.4) / 2).setScale(0.4).setAlpha(1);
  ctx.sfx('zap');
  ctx.shake(120, 0.004);
  await ctx.tween(o, { scale: 1.1, x: x - (PUFF.w * 1.1) / 2, y: y - (PUFF.h * 1.1) / 2, ease: 'Back.easeOut' }, 260);
  await swap();
  await ctx.wait(260);
  await ctx.tween(o, { alpha: 0, scale: 1.3, x: x - (PUFF.w * 1.3) / 2, y: y - (PUFF.h * 1.3) / 2 }, 320);
  o.setAlpha(0).setScale(1);
}

// ---- Number Seven on Kit's hand, tiny Peanut on her hair --------------------------------------

/** The variant Kit is drawn in for a facing. */
const variantOf = (f: Facing) => (f === 'up' ? 'back' : f === 'down' ? 'front' : 'side');

/** Number Seven sits on Kit's raised hand (she holds `reach`): the `mouse`
 *  puppet sorts just in front of her, its feet lifted to the hand. */
function mouseOnHand(ctx: ScriptContext): void {
  const p = ctx.player;
  const [hx0, hy0] = KIT_REACH_HAND[variantOf(p.facing)];
  const k = p.sprite.scaleY;
  const hx = p.x + (p.facing === 'left' ? -hx0 : hx0) * k;
  const hy = p.y + hy0 * k;
  const depth = p.y + 1;
  ctx.place('mouse', hx, depth, p.facing === 'left' ? 'left' : 'right');
  const m = ctx.actor('mouse').sprite;
  m.setOrigin(0.5, 1 + (depth - hy) / (m.height * scaleAt(depth)));
}

function mouseOff(ctx: ScriptContext): void {
  ctx.actor('mouse').sprite.setOrigin(0.5, 1);
  ctx.place('mouse', AWAY.x, AWAY.y);
}

/** Tiny Peanut in Kit's hair (chapter 1's pattern: placed at her feet while she stands still). */
function peanutOnKit(ctx: ScriptContext): void {
  const p = ctx.player;
  ctx.face('player', 'down');
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
}

function peanutOffKit(ctx: ScriptContext): void {
  ctx.place('peanutonkit', AWAY.x, AWAY.y);
}

/** Tiny Peanut hops from the crate into Kit's hair. */
async function peanutHopsToKit(ctx: ScriptContext): Promise<void> {
  const pe = ctx.actor('peanut');
  const s = pe.sprite;
  const p = ctx.player;
  const depth = p.y + 2;
  const feetTo = p.y + KIT_HAIR_TOP.front[1] * p.sprite.scaleY + 8;
  const a = { x: s.x, feet: s.y };
  const put = () => {
    s.setPosition(a.x, depth);
    s.setOrigin(0.5, 1 + (depth - a.feet) / (s.height * scaleAt(depth)));
  };
  put();
  ctx.sfx('step');
  await Promise.all([
    ctx.tween(a, { x: p.x, onUpdate: put }, 520),
    (async () => {
      await ctx.tween(a, { feet: Math.min(a.feet, feetTo) - 40, ease: 'Quad.easeOut', onUpdate: put }, 260);
      await ctx.tween(a, { feet: feetTo, ease: 'Quad.easeIn', onUpdate: put }, 260);
    })(),
  ]);
  s.setOrigin(0.5, 1);
  ctx.place('peanut', AWAY.x, AWAY.y);
  peanutOnKit(ctx);
}

// ---- the first entry (spec §2.8) ------------------------------------------------------------

async function firstEntry(ctx: ScriptContext): Promise<void> {
  await ctx.wait(300);
  ctx.sfx('toot');
  const p = ctx.player;
  void splash(ctx, p.x, p.y - 110);
  await ctx.say('peanutvoice', TOOOOT);
  await ctx.playerSay(NO_WATER);
  await twiggSays(ctx, t("Kit Plum! Your elephant is VERY big. … DON'T drink the canal, Peanut!", 'Kit Plum! Dein Elefant ist SEHR groß. … Trink NICHT den Kanal leer, Peanut!'));
  await ctx.playerSay(t('Mrs Twigg! Please come down!', 'Frau Twigg! Bitte kommen Sie runter!'));
  await twiggSays(ctx, FAVOURITE);
  await wordGag(
    ctx,
    'wordTowpath',
    t(`What's "Treidelpfad" in English? … Is that even a German word?`, 'Was heißt „Treidelpfad“ auf Englisch? … Ist das überhaupt ein deutsches Wort?'),
    t(`"Towpath"! The path next to the canal.`, '„Towpath“! Der Weg neben dem Kanal.')
  );
  await ctx.playerSay(t("Grandma's plan: When you need help, phone the school!", 'Omas Plan: Wenn du Hilfe brauchst, ruf in der Schule an!'));
  await easy(ctx, EASY.CANAL);
}

// ---- F1: the club arrives (spec §5.11) ------------------------------------------------------

async function clubArrives(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('clubHere');
  ctx.playMusic('finale');
  await ctx.showTitle(t('Ten minutes later…', 'Zehn Minuten später …'), 1500);
  // Over to the steps end (Kit is mostly by the station when the call ends):
  // the club comes down the steps there, and Mrs Twigg is still in view.
  await ctx.panCamera(STEPS_VIEW, undefined, 1000);
  ctx.place('classvoice', V.classFar.x, V.classFar.y);
  // The class rolls up along the far bank, shouting while it comes;
  // Grandma, Mrs Dollop and Mr Bellows come down the steps.
  const far = ctx.layerObj('classfar');
  far.setAlpha(0);
  await ctx.repaint();
  const walks: Promise<void>[] = [ctx.tween(far, { alpha: 1 }, 900), ctx.say('classvoice', WHEEE)];
  for (const [id, spot] of [['grandma', GRANDMA_SPOT], ['dollop', DOLLOP_SPOT], ['bellows', BELLOWS_SPOT]] as Array<[string, Vec2]>) {
    ctx.place(id, STEPS_SPOT.x, STEPS_SPOT.y, 'right');
    const s = ctx.actor(id).sprite;
    s.setAlpha(0);
    await ctx.tween(s, { alpha: 1 }, 300);
    walks.push(ctx.walkTo(id, spot.x, spot.y).then(() => ctx.face(id, 'right')));
    await ctx.wait(350);
  }
  await Promise.all(walks);
  for (const id of ['grandma', 'dollop', 'bellows']) ctx.actor(id).sprite.setAlpha(1);
  far.setAlpha(1);
  await ctx.say('grandma', t("Sorry, we're late!", 'Entschuldigung, dass wir zu spät kommen!'));
  await twiggSays(ctx, t("That's OK… DON'T RUN!", 'Schon in Ordnung … NICHT RENNEN!'));
  // (Spec §5.11's lines are cut short for time at the learners' reading pace,
  // spec §9.7.8: the class's "We aren't running. We're SKATING!" and Peanut's
  // "TOOT!" line go, Mrs Dollop's and Grandma's lines are shorter; he still
  // toots at his best customer.)
  await ctx.say('dollop', t("I'm here too, dear!", 'Ich bin auch da, Schätzchen!'));
  await ctx.say('bellows', t("WHERE'S MY BEST CUSTOMER?", 'WO IST MEIN BESTER KUNDE?'));
  ctx.sfx('toot');
  await ctx.say('grandma', t('The In-line Skating Club is ready, Kit!', 'Der Inliner-Klub ist bereit, Kit!'));
  if (!ctx.flag('twiggDown')) {
    await twiggSays(ctx, t("My class?! Why aren't you at school?", 'Meine Klasse?! Warum seid ihr nicht in der Schule?'));
    await ctx.say('classvoice', t('Hello, Mrs Twigg!', 'Hallo, Frau Twigg!'));
  } else {
    await twiggClass(ctx);
  }
  await ctx.repaint();
  await ctx.followPlayer(800);
  await nextEasy(ctx);
}

/** Mrs Twigg's class has come to her (spec §5.11): once, at the end of
 *  whichever of `clubArrives` / `twiggSlides` brings the two together.
 *  Shorter than the spec's six lines (the books are cut, for time at the
 *  reading pace): her "Sorry, I'm late." and their "Sit down, please!", the
 *  other way round from chapter 1. */
async function twiggClass(ctx: ScriptContext): Promise<void> {
  await ctx.once('twiggClass', async () => {
    ctx.face('twigg', 'up');
    await ctx.say('twigg', t("Sorry, I'm late.", 'Entschuldigung, dass ich zu spät komme.'));
    await ctx.say('classvoice', t("That's OK, Mrs Twigg! Sit down, please!", 'Schon in Ordnung, Frau Twigg! Setzen Sie sich bitte!'));
    await ctx.say('twigg', t("… Let's watch the elephant.", '… Schauen wir dem Elefanten zu.'));
    await ctx.say('classvoice', YES);
    ctx.face('twigg', 'left');
  });
}

// ---- F2b: Mrs Twigg slides down (spec §4.2 F2) ------------------------------------------------

/** The rope as Kit pulls: from the bollard to the bow, `k` of the way from
 *  the boat's old place to its new one. */
function putRope(ctx: ScriptContext, k: number): void {
  const { at, from, to } = ROPE_ENDS;
  const bx = from.x + (to.x - from.x) * k;
  const by = from.y + (to.y - from.y) * k;
  const len = Math.hypot(bx - at.x, by - at.y);
  ctx.layerObj('ropepull')
    .setOrigin(0, 0.5)
    .setPosition(at.x, at.y)
    .setAngle((Math.atan2(by - at.y, bx - at.x) * 180) / Math.PI)
    .setScale(len / ROPEPULL.w, 1);
}

async function twiggSlides(ctx: ScriptContext): Promise<void> {
  await ctx.walkTo('player', ROPE_SPOT.x, ROPE_SPOT.y);
  ctx.face('player', 'left');
  const boat = ctx.layerObj('boat');
  if (!ctx.flag('boatMoved')) {
    // Kit pulls twice: BETTY glides along the towpath, the cushion under his trunk.
    const rope = ctx.layerObj('rope');
    const pull = ctx.layerObj('ropepull');
    const k = { v: 0 };
    putRope(ctx, 0);
    rope.setAlpha(0);
    pull.setAlpha(1);
    await ctx.animate('player', 'reach', 300);
    await ctx.wait(120);
    ctx.sfx('step');
    const glide = Promise.all([
      ctx.tween(boat, { x: BOAT_BOX.x + CN.boat.moved, ease: 'Sine.easeInOut' }, 1500),
      ctx.tween(k, { v: 1, ease: 'Sine.easeInOut', onUpdate: () => putRope(ctx, k.v) }, 1500),
    ]);
    await ctx.animate('player', 'reach', 300);
    await glide;
    putRope(ctx, 1);
    ctx.place('dog', V.dogMoved.x, V.dogMoved.y);
  }
  await ctx.playerSay(t('Like the plate under my toast!', 'Wie der Teller unter meinem Toast!'));
  await wordGag(ctx, 'wordCushion', t(`What's "Kissen" in English?`, 'Was heißt „Kissen“ auf Englisch?'), t(`"Cushion"! A big soft cushion.`, '„Cushion“! Ein großes weiches Kissen.'));
  await twiggSays(ctx, t('Peanut, put me down, please!', 'Peanut, setz mich bitte ab!'));
  ctx.sfx('toot');
  await ctx.say('peanutvoice', TOOT);
  // Down the trunk she goes, onto the cushion.
  const head = ctx.layerObj('twigghead');
  const slide = ctx.layerObj('twiggslide');
  const cushion = P(CN.cushion.x + CN.cushion.w / 2 + CN.boat.moved, CN.cushion.y + 2);
  const hat = ctx.layerObj('hat');
  slide.setPosition(TWIGG_ON_HEAD.x - SLIDE_SEAT.x, TWIGG_ON_HEAD.y - SLIDE_SEAT.y).setAlpha(1);
  head.setAlpha(0);
  // Her umbrella stays on his head, like a hat.
  hat.setAlpha(1).setY(HAT.y - 24);
  void ctx.tween(hat, { y: HAT.y, ease: 'Bounce.easeOut' }, 500);
  ctx.place('twiggvoice', cushion.x, vy(150));
  void ctx.say('twiggvoice', WHEEE);
  ctx.sfx('open');
  await Promise.all([
    ctx.tween(slide, { x: cushion.x - SLIDE_SEAT.x, ease: 'Sine.easeIn' }, 1200),
    (async () => {
      await ctx.tween(slide, { y: 150 - SLIDE_SEAT.y, ease: 'Sine.easeOut' }, 500);
      await ctx.tween(slide, { y: cushion.y - SLIDE_SEAT.y, ease: 'Quad.easeIn' }, 700);
    })(),
  ]);
  // Plop. The dog wakes up.
  ctx.sfx('step');
  ctx.shake(120, 0.003);
  const dog = ctx.layerObj('dogup');
  dog.setAlpha(1);
  await ctx.wait(500);
  await ctx.say('dog', t('Woof?', 'Wuff?'));
  // She climbs off the boat onto the towpath.
  slide.setAlpha(0);
  ctx.setFlag('boatMoved');
  ctx.setFlag('twiggDown');
  ctx.place('twigg', cushion.x, 404, 'left');
  await ctx.repaint();
  boat.setX(BOAT_BOX.x);
  head.setAlpha(1);
  hat.setAlpha(0).setY(HAT.y);
  ctx.layerObj('rope').setAlpha(1);
  ctx.layerObj('ropepull').setAlpha(0);
  placeVoices(ctx);
  void ctx.tween(dog, { alpha: 0 }, 900);
  // Off to school at a trot… "DON'T RUN!"
  void ctx.walkTo('twigg', 300, 404);
  await ctx.wait(700);
  await ctx.playerSay(t("Mrs Twigg! DON'T RUN!", 'Frau Twigg! NICHT RENNEN!'));
  const tw = ctx.actor('twigg');
  ctx.place('twigg', tw.x, tw.y, 'right');
  await ctx.say('twigg', t('… Rules are rules!', '… Regeln sind Regeln!'));
  await ctx.walkTo('twigg', TWIGG_SPOT.x, TWIGG_SPOT.y);
  ctx.face('twigg', 'left');
  dog.setAlpha(0);
  if (!ctx.flag('clubHere')) {
    await ctx.say('twigg', t("My class isn't here. But Peanut is in my class now. I stay with him!", 'Meine Klasse ist nicht hier. Aber Peanut ist jetzt in meiner Klasse. Ich bleibe bei ihm!'));
  } else {
    await twiggClass(ctx);
  }
  await nextEasy(ctx);
}

// ---- F3: a mouse! (spec §4.2 F3) --------------------------------------------------------------

async function mouseScare(ctx: ScriptContext): Promise<void> {
  await ctx.walkTo('player', LOCK_SPOT.x, LOCK_SPOT.y);
  ctx.face('player', 'left');
  // The line first: above her head it would hide Number Seven on her raised hand.
  await ctx.playerSay(t('Peanut… look! A MOUSE!', 'Peanut … schau! Eine MAUS!'));
  void ctx.animate('player', 'reach');
  await ctx.wait(120);
  mouseOnHand(ctx);
  await ctx.wait(700);
  ctx.sfx('toot');
  ctx.shake(300);
  // The TOOT blows a burst of water out of his trunk.
  void splash(ctx, TRUNK_TIP.x, TRUNK_TIP.y + 20);
  await ctx.say('peanutvoice', t('TOOOOOOOOT!', 'TÖRÖÖÖÖÖÖÖ!'));
  // Out of the water in one jump, onto the crate.
  const far = ctx.layerObj('classfar');
  await ctx.tween(far, { alpha: 0 }, 250);
  const crate = ctx.layerObj('giantcrate');
  const ring = ctx.layerObj('skatering');
  crate.setAlpha(0).setY(GIANTCRATE.y - 70);
  ring.setAlpha(0);
  ctx.setFlag('peanutOut');
  await ctx.repaint();
  far.setAlpha(1);
  placeVoices(ctx);
  ctx.sfx('thunder');
  await Promise.all([
    ctx.tween(crate, { alpha: 1 }, 160),
    ctx.tween(crate, { y: GIANTCRATE.y, ease: 'Bounce.easeOut' }, 600),
    // The camera follows him to the crate.
    ctx.panCamera(SCARE_CRATE, undefined, 700),
  ]);
  ctx.shake(250, 0.008);
  ctx.face('player', 'right');
  mouseOnHand(ctx);
  await ctx.wait(700);
  // Over to the bollard (Kit and Wanda in view): Mrs Dollop hops up onto it,
  // Mr Bellows hides behind little Grandma.
  await ctx.panCamera(SCARE_BOLLARD, undefined, 800);
  ctx.face('dollop', 'right');
  await ctx.say('dollop', t('Is that… a MOUSE? EEEEEK!', 'Ist das … eine MAUS? IIIIIIH!'));
  const hide = ctx.walkTo('bellows', BELLOWS_HIDE.x, BELLOWS_HIDE.y);
  const dollopAt = ctx.actor('dollop');
  const mid = P((dollopAt.x + BOLLARD_TOP.x) / 2, (dollopAt.y + BOLLARD_TOP.y) / 2 + 6);
  await hop(ctx, 'dollop', mid, 34, 340);
  await hop(ctx, 'dollop', BOLLARD_TOP, 40, 380);
  await hide;
  ctx.face('bellows', 'right');
  await ctx.say('bellows', t('(quietly) Help.', '(leise) Hilfe.'));
  await ctx.playerSay(t('Sorry, Number Seven!', 'Entschuldigung, Nummer Sieben!'));
  await ctx.animate('player', null);
  mouseOff(ctx);
  if (ctx.hasItem('numberseven')) ctx.removeItem('numberseven');
  ctx.setFlag('mouseOff', false);
  await ctx.repaint();
  await ctx.say('wanda', t('My brave mouse!', 'Meine mutige Maus!'));
  await sevenSay(ctx);
  await ctx.say('grandma', t('Club! Make a circle!', 'Klub! Macht einen Kreis!'));
  // Back to the crate (Grandma still in view): the club skates round him,
  // shouting under Grandma's line (the class at the ring, she at the bollard
  // end: side by side).
  await Promise.all([ctx.panCamera(SCARE_RING, undefined, 800), ctx.tween(ring, { alpha: 1 }, 800)]);
  const cheer = ctx.say('classvoice', WHEEE);
  await ctx.say('grandma', CLUB_CATCH);
  await cheer;
  await ctx.playerSay(MOUSE_NICE);
  await ctx.say('peanutvoice', TOOT_UNSURE);
  // Everybody calms down; the camera goes back to Kit.
  const cam = ctx.followPlayer(900);
  const back = ctx.walkTo('bellows', BELLOWS_SPOT.x, BELLOWS_SPOT.y);
  await hop(ctx, 'dollop', P(470, 384), 30, 340);
  await hop(ctx, 'dollop', DOLLOP_SPOT, 26, 340);
  await back;
  await cam;
  ctx.face('dollop', 'right');
  ctx.face('bellows', 'right');
  ring.setAlpha(1);
  crate.setAlpha(1).setY(GIANTCRATE.y);
  await nextEasy(ctx);
}

// ---- F4: POP! POP! POP! and the finale (spec §4.2 F4, §6.2) -----------------------------------

async function shrink(ctx: ScriptContext): Promise<void> {
  // Everybody comes over to watch.
  const gather = Object.entries(GATHER).map(([id, p]) => ctx.walkTo(id, p.x, p.y));
  await ctx.walkTo('player', CRATE_SPOT.x, CRATE_SPOT.y);
  ctx.face('player', 'right');
  await ctx.playerSay(t('Peanut! Look: a peanut. Your favourite!', 'Peanut! Schau: eine Erdnuss. Deine Lieblingsnuss!'));
  if (ctx.hasItem('peanutcapsule')) ctx.removeItem('peanutcapsule');
  // He takes it in his trunk… and doesn't eat it.
  const nut = ctx.layerObj('nut');
  nut.setPosition(ctx.player.x + 20, 318).setAlpha(1);
  await ctx.tween(nut, { x: 1082, y: 156, ease: 'Sine.easeInOut' }, 700);
  await ctx.say('peanutvoice', TOOT_Q);
  await Promise.all(gather);
  for (const id of ['twigg', 'wanda', 'dollop', 'bellows']) ctx.face(id, 'right');
  ctx.face('grandma', 'left');
  // (Spec §4.2 F4 is cut short for time at the learners' reading pace, spec
  // §9.7.8: the shrink and the HOORAY are one stretch without a click. Kit's
  // "Eat it, Peanut! Please!", Wanda's "He's afraid…", the class's "There's
  // no rule number six!" with Mrs Twigg's "There is NOW!", Kit's "Now: wait.
  // And DON'T add water!" and Grandma's "No water for Peanut!" go.)
  await ctx.say('twigg', t('Rule number six: EAT THE PEANUT!', 'Regel Nummer sechs: ISS DIE ERDNUSS!'));
  await ctx.say('everybody', t('EAT THE PEANUT! EAT THE PEANUT!', 'ISS DIE ERDNUSS! ISS DIE ERDNUSS!'));
  await ctx.tween(nut, { x: 1104, y: 196, alpha: 0, ease: 'Quad.easeIn' }, 300);
  nut.setAlpha(0);
  await ctx.say('peanutvoice', t('Crunch!', 'Knack!'));
  await ctx.say('everybody', t('Five… four… three… two… one…', 'Fünf … vier … drei … zwei … eins …'));
  // From here on the finale is Esc-safe (spec §6.1).
  ctx.setFlag('peanutSmall');
  const crate = ctx.layerObj('giantcrate');
  const anchor = P(CRATE_TOP.x - GIANTCRATE.x, CRATE_TOP.y - GIANTCRATE.y);
  // The club stops skating (the ring goes with the giant layers at the repaint).
  const ring = ctx.layerObj('skatering');
  void ctx.tween(ring, { alpha: 0 }, 500);
  await pop(ctx, CRATE_TOP.x, 200, () =>
    ctx.tween(crate, { scale: 0.5, x: CRATE_TOP.x - anchor.x * 0.5, y: CRATE_TOP.y - anchor.y * 0.5, ease: 'Back.easeIn' }, 300)
  );
  await ctx.wait(350);
  await pop(ctx, CRATE_TOP.x, 270, async () => {
    const near = ctx.layerObj('classnear');
    near.setAlpha(0);
    await ctx.repaint();
    crate.setScale(1).setPosition(GIANTCRATE.x, GIANTCRATE.y);
    ring.setAlpha(1);
    void ctx.tween(near, { alpha: 1 }, 600);
    ctx.place('peanutcat', CRATE_TOP.x, CRATE_TOP.y, 'left');
  });
  await ctx.wait(450);
  await pop(ctx, CRATE_TOP.x, 290, () => {
    ctx.place('peanutcat', AWAY.x, AWAY.y);
    ctx.place('peanut', CRATE_TOP.x, CRATE_TOP.y, 'left');
  });
  ctx.place('peanutvoice', AWAY.x, AWAY.y);
  // (His "Toot!" is the one in Kit's hair, under the HOORAY: smallAgain.)
}

/** Peanut is small again (spec §6.2 rows 1–3): into Kit's hair, HOORAY. Then
 *  the player has control again: the pointer goes back to Mrs Twigg with a
 *  click of theirs (`finale`), so the end of the chapter is not one long
 *  stretch without a click, and an Esc in the POPs cannot skip her lines. */
async function smallAgain(ctx: ScriptContext): Promise<void> {
  await ctx.walkTo('player', FINALE_SPOT.x, FINALE_SPOT.y);
  ctx.face('player', 'right');
  await ctx.playerSay(SMALL_AGAIN);
  ctx.face('player', 'down');
  await peanutHopsToKit(ctx);
  // He toots, and everybody cheers with him.
  void ctx.say('peanutonkit', TOOT);
  await ctx.wait(300);
  await ctx.say('everybody', t('HOORAY!', 'HURRA!'));
  // Tiny Peanut is in her hair now (the item); he shows there when he speaks.
  peanutOffKit(ctx);
  finaleItems(ctx, true);
  ctx.face('twigg', 'right');
  await ctx.say('twigg', IS_THAT_MY_POINTER);
  await nextEasy(ctx);
}

/** The pointer back to Mrs Twigg (spec §6.2 rows 8–18; Mum's bus, rows 4–7,
 *  comes after her lines): the photo, then the evening attic. Run by giving
 *  or using the pointer on her once Peanut is small. */
async function finale(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('Mrs Twigg! Your pointer.', 'Frau Twigg! Ihr Zeigestock.'));
  if (ctx.hasItem('pointer')) ctx.removeItem('pointer');
  ctx.sfx('pickup');
  // She has her pointer again (her texture set follows the inventory).
  await ctx.repaint();
  peanutOnKit(ctx);
  void ctx.animate('twigg', 'point', 900);
  await ctx.say('twigg', t('Thank you, Kit. Tap tap. Good elephant.', 'Danke, Kit. Tapp tapp. Braver Elefant.'));
  await ctx.say('twigg', t('Your talk: ten out of ten. Very… exciting.', 'Dein Vortrag: zehn von zehn Punkten. Sehr … aufregend.'));
  // (Spec §6.2 rows 11–14 — rule number four, "Maybe on Fridays", "We can
  // hear you" — are cut for time at the learners' reading pace, spec §9.7.8:
  // the towpath finale and the "That evening…" card are one stretch without
  // a click, and must stay under 60 s.)
  // Bus thirty on the bridge: Mum. The camera goes over while the bus glides in.
  const bus = ctx.layerObj('bus');
  bus.setPosition(-BUS.w, BUS.y).setAlpha(1);
  ctx.place('mumvoice', V.mum.x, V.mum.y);
  const busIn = ctx.tween(bus, { x: 46, ease: 'Sine.easeOut' }, 2500);
  await ctx.panCamera(480, undefined, 1000);
  await ctx.wait(400);
  await ctx.say('mumvoice', t('… Is that a mouse in your hair?', '… Ist das eine Maus in deinen Haaren?'));
  await busIn;
  // Back to Kit for her answer.
  await ctx.followPlayer(800);
  await ctx.playerSay(t("No, Mum. It's an elephant.", 'Nein, Mama. Das ist ein Elefant.'));
  // He toots under her "Beep beep!" (side by side: he in Kit's hair, she at
  // the left edge). Both end before the bus drives on, out of the picture (a
  // line left running would outlive the bus where lines wait for a click).
  ctx.sfx('toot');
  const toot = ctx.say('peanutonkit', TOOT);
  await ctx.say('mumvoice', t('Beep beep!', 'Hup hup!'));
  await toot;
  await ctx.tween(bus, { x: 150, alpha: 0, ease: 'Sine.easeIn' }, 1400);
  bus.setAlpha(0);
  ctx.place('mumvoice', AWAY.x, AWAY.y);
  // (Spec §6.2 rows 15–16, Mr Bellows' free peanuts, are the cut list's
  // first cut, for time.)
  await ctx.say('dollop', t('Everybody! Say BEANS!', 'Alle zusammen! Sagt BOHNEN!'));
  await ctx.say('everybody', t('BEANS!', 'BOHNEN!'));
  // Click! The group photo.
  ctx.sfx('open');
  ctx.flash();
  const photo = ctx.layerObj('polaroid');
  const cam = ctx.scene.cameras.main;
  photo.setPosition(cam.scrollX + (960 - POLAROID.w) / 2, 70).setAngle(-3).setAlpha(0);
  await ctx.tween(photo, { alpha: 1, y: 60 }, 400);
  await ctx.wait(1600);
  await ctx.tween(photo, { alpha: 0 }, 400);
  photo.setAlpha(0);
  peanutOffKit(ctx);
  finaleItems(ctx);
  await ctx.goToRoom('attic', 'hatch');
}

// ---- items on the giant (spec §4.2 C, F3, F4) --------------------------------------------------

async function bareCapsule(ctx: ScriptContext): Promise<void> {
  ctx.shake(200, 0.004);
  await ctx.say('peanutvoice', t('PFFFF!', 'PFFFF!'));
  ctx.sfx('pickup');
  await ctx.playerSay(
    t(`It smells like medicine. … Grandpa's card: "Take your pet's favourite food."`, 'Sie riecht nach Medizin. … Opas Karte: „Nimm das Lieblingsessen deines Tiers.“')
  );
  await easy(ctx, EASY.C);
}

async function mouseOnGiant(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('twiggDown')) {
    await ctx.playerSay(t('Not now! Mrs Twigg is on his head. She can fall into the water!', 'Jetzt nicht! Frau Twigg sitzt auf seinem Kopf. Sie kann ins Wasser fallen!'));
  } else if (!ctx.flag('clubHere')) {
    await ctx.playerSay(
      t("Wait. When he jumps out, he can run away. Into London! I need Grandma's club first.", 'Moment. Wenn er rausspringt, kann er weglaufen. Mitten in London! Ich brauche zuerst Omas Klub.')
    );
  } else if (!ctx.flag('peanutOut')) {
    await mouseScare(ctx);
  } else {
    await ctx.playerSay(MOUSE_NICE);
    await mouseBack(ctx);
  }
}

async function capsulePeanut(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('peanutOut')) {
    await ctx.playerSay(t("Not in the water! He drinks and drinks. DON'T add water!", 'Nicht im Wasser! Er trinkt und trinkt. KEIN Wasser dazugeben!'));
    return;
  }
  await shrink(ctx);
  await smallAgain(ctx);
}

async function talkToGiant(ctx: ScriptContext): Promise<void> {
  if (onCrate()) {
    await ctx.playerSay(MOUSE_NICE);
    await ctx.say('peanutvoice', TOOT_UNSURE);
    return;
  }
  await ctx.playerSay(t('Peanut! Come out, please!', 'Peanut! Komm bitte raus!'));
  ctx.sfx('toot');
  void splash(ctx, ctx.player.x, ctx.player.y - 110);
  await ctx.say('peanutvoice', TOOOOT);
  await ctx.playerSay(NO_WATER);
  if (ctx.flag('clubHere') && ctx.flag('twiggDown')) await easy(ctx, EASY.F3);
}

// ---- Mrs Twigg on his head: `twiggTop` (spec §5.12) --------------------------------------------

const twiggReply = (line: string) => async (ctx: ScriptContext) => twiggSays(ctx, line);

const twiggTop: DialogDef = {
  id: 'twiggTop',
  start: 'main',
  nodes: {
    main: {
      choices: [
        { text: t('Please come down, Mrs Twigg!', 'Bitte kommen Sie runter, Frau Twigg!'), if: (s) => !s.getFlag('twiggWants'), script: twiggReply(FAVOURITE) },
        {
          text: t('Look at the clock, Mrs Twigg!', 'Schauen Sie auf die Uhr, Frau Twigg!'),
          if: (s) => !s.getFlag('twiggWants'),
          script: twiggReply(t('The clock? Well, Kit… what time is it?', 'Die Uhr? Nun, Kit … wie spät ist es?')),
          next: 'time',
        },
        {
          text: t("Look at the sign: Don't swim in the canal!", 'Schauen Sie auf das Schild: Nicht im Kanal schwimmen!'),
          script: twiggReply(t("He isn't swimming, Kit. He's sitting. Rules are rules.", 'Er schwimmt nicht, Kit. Er sitzt. Regeln sind Regeln.')),
        },
        {
          text: t("Rule number four: Don't bring animals to school!", 'Regel Nummer vier: Bring keine Tiere mit in die Schule!'),
          script: twiggReply(t("This isn't school, Kit. This is a canal.", 'Das hier ist keine Schule, Kit. Das ist ein Kanal.')),
        },
        {
          text: t("Wait, Mrs Twigg! I've got an idea.", 'Warten Sie, Frau Twigg! Ich habe eine Idee.'),
          if: (s) => !!s.getFlag('twiggWants'),
          script: async (ctx) => {
            await twiggSays(ctx, t("An idea? Good. I DON'T jump!", 'Eine Idee? Gut. Ich springe NICHT!'));
            await easy(ctx, EASY.F2_BOAT);
          },
        },
        { text: t('Bye!', 'Tschüss!'), script: twiggReply(t("Bye, Kit. And DON'T RUN!", 'Tschüss, Kit. Und NICHT RENNEN!')), end: true },
      ],
    },
    time: {
      choices: [
        {
          text: t("It's twelve o'clock.", 'Es ist zwölf Uhr.'),
          script: async (ctx) => {
            await twiggSays(ctx, t("Twelve o'clock? My English lesson! I'm LATE!", 'Zwölf Uhr? Meine Englischstunde! Ich bin SPÄT DRAN!'));
            await twiggSays(ctx, t("But how do I get down? It's very high. And I DON'T jump!", 'Aber wie komme ich runter? Es ist sehr hoch. Und ich springe NICHT!'));
            ctx.setFlag('twiggWants');
            await ctx.playerSay(t('Something soft… Hmm.', 'Etwas Weiches … Hm.'));
            await easy(ctx, EASY.F2_BOAT);
          },
          end: true,
        },
        { text: t("It's two o'clock.", 'Es ist zwei Uhr.'), script: twiggReply(t('Two? Look again, Kit.', 'Zwei? Schau noch mal hin, Kit.')) },
        { text: t("It's twenty o'clock.", 'Es ist zwanzig Uhr.'), script: twiggReply(t("Twenty o'clock? We don't say that in English, Kit!", 'Zwanzig Uhr? Das sagt man auf Englisch nicht, Kit!')) },
      ],
    },
  },
};

async function talkToTwiggTop(ctx: ScriptContext): Promise<void> {
  await twiggSays(ctx, t("Yes, Kit? … DON'T drink the canal, Peanut!", 'Ja, Kit? … Trink NICHT den Kanal leer, Peanut!'));
  await ctx.say('peanutvoice', TOOT_DOT);
  await ctx.dialog('twiggTop');
  if (!ctx.flag('twiggWants')) await easy(ctx, EASY.F2_CLOCK);
  if (!ctx.flag('clubCalled')) await easy(ctx, EASY.F1);
}

// ---- the rope -------------------------------------------------------------------------------

async function pullRope(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('twiggWants')) {
    await ctx.playerSay(t("Pull the boat? Why? Mrs Twigg doesn't want to come down.", 'Das Boot ziehen? Warum? Frau Twigg will ja gar nicht runterkommen.'));
  } else if (!ctx.flag('twiggDown')) {
    await twiggSlides(ctx);
  } else {
    await ctx.playerSay(t('The boat is in the right place now.', 'Das Boot ist jetzt an der richtigen Stelle.'));
  }
}

// ---- the room ---------------------------------------------------------------------------------

/** A layer at its box (room coordinates in, layer coordinates out). */
const boxed = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x, y: b.y, w: b.w, h: b.h });

const hotspots: HotspotDef[] = [
  {
    id: 'water',
    name: t('canal', 'Kanal'),
    rect: { x: 220, y: 282, w: 840, h: 58 },
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('peanutOut')
            ? t('The canal. No elephant in it now!', 'Der Kanal. Jetzt ist kein Elefant mehr drin!')
            : t("The canal. There's an elephant in it. A VERY big elephant.", 'Der Kanal. Da ist ein Elefant drin. Ein SEHR großer Elefant.')
        ),
    },
    onItem: { use: { smallagain: NO_ADD_WATER, peanutcapsule: NO_ADD_WATER } },
  },
  {
    id: 'steps',
    name: t('steps', 'Treppe'),
    rect: { x: 0, y: 90, w: 200, h: 266 },
    walkTo: P(210, 400),
    facing: 'left',
    defaultVerb: 'use',
    on: {
      lookat: t('The steps up to the market.', 'Die Treppe hoch zum Markt.'),
      use: async (ctx) => {
        if (pointerDue(ctx)) {
          await ctx.playerSay(t("Wait! First Mrs Twigg's pointer.", 'Moment! Zuerst Frau Twiggs Zeigestock.'));
          return;
        }
        if (ctx.hasItem('numberseven')) {
          await ctx.say('wanda', t('My mouse, please!', 'Meine Maus, bitte!'));
          await mouseBack(ctx);
        }
        await ctx.goToRoom('market', 'steps');
      },
    },
  },
  {
    id: 'bridge',
    name: t('bridge', 'Brücke'),
    rect: { x: 0, y: 0, w: 260, h: 140 },
    walkTo: P(214, 398),
    facing: 'left',
    on: {
      lookat: t("Under the bridge. It's dark and cold.", 'Unter der Brücke. Es ist dunkel und kalt.'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Hello!', 'Hallo!'));
        await ctx.say('echovoice', t('…hello… hello…', '… hallo … hallo …'));
      },
    },
  },
  {
    id: 'sign',
    name: t('sign', 'Schild'),
    rect: { x: 186, y: 264, w: 58, h: 90 },
    walkTo: P(236, 400),
    facing: 'left',
    on: { lookat: t(`"DON'T SWIM IN THE CANAL." … Peanut can't read.`, '„NICHT IM KANAL SCHWIMMEN.“ … Peanut kann nicht lesen.') },
  },
  {
    id: 'boat',
    name: t('boat', 'Boot'),
    get rect() {
      return { x: 236 + (on('boatMoved') ? CN.boat.moved : 0), y: 236, w: 268, h: 100 };
    },
    get walkTo() {
      return P(380 + (on('boatMoved') ? CN.boat.moved : 0), 400);
    },
    facing: 'up',
    on: {
      lookat: t(
        'A long boat. Its name is BETTY. A dog is asleep on it. On a big soft cushion.',
        'Ein langes Boot. Es heißt BETTY. Darauf schläft ein Hund. Auf einem großen weichen Kissen.'
      ),
      open: t("It isn't my boat.", 'Das ist nicht mein Boot.'),
      // Moving the boat is the right idea (F2b): Use and Pull move it (with
      // its rope), the other answers point to the rope.
      use: pullRope,
      pull: pullRope,
      pickup: t("It's too heavy. But look: it's on a rope!", 'Das ist zu schwer. Aber guck: Es hängt an einem Seil!'),
      push: t("It's too heavy to push. But it's on a rope…", 'Das ist zu schwer zum Schieben. Aber es hängt an einem Seil …'),
      talkto: t("Hello, dog! … He's asleep. Lucky dog.", "Hallo, Hund! … Er schläft. Der hat's gut!"),
    },
  },
  {
    id: 'rope',
    name: t('rope', 'Seil'),
    get rect() {
      return on('boatMoved') ? { x: 504, y: 290, w: 56, h: 84 } : { x: 494, y: 290, w: 44, h: 84 };
    },
    walkTo: ROPE_SPOT,
    facing: 'left',
    on: {
      lookat: t('A rope. From the boat to a post.', 'Ein Seil. Vom Boot zu einem Pfosten.'),
      pull: pullRope,
      use: pullRope,
      pickup: pullRope,
    },
  },
  {
    id: 'classfar',
    name: t('classmates', 'Klassenkameraden'),
    rect: { x: 256, y: 190, w: 368, h: 46 },
    visible: (s) => !!s.getFlag('clubHere') && !s.getFlag('peanutOut'),
    walkTo: P(440, 400),
    facing: 'up',
    on: {
      lookat: t('My class! On skates!', 'Meine Klasse! Auf Inlinern!'),
      talkto: async (ctx) => ctx.say('classvoice', t('Hello, Kit!', 'Hallo, Kit!')),
    },
  },
  ...[
    { id: 'gates', rect: { x: 556, y: 206, w: 44, h: 144 }, walkTo: P(600, 400) },
    { id: 'gatesright', rect: { x: 1020, y: 206, w: 44, h: 144 }, walkTo: P(1030, 400) },
  ].map(
    (g): HotspotDef => ({
      ...g,
      name: t('lock gates', 'Schleusentore'),
      facing: 'up',
      on: {
        lookat: async (ctx) => {
          await ctx.playerSay(
            ctx.flag('peanutOut')
              ? t('Big wooden gates. No elephant between them now!', 'Große Holztore. Jetzt sitzt kein Elefant mehr dazwischen!')
              : t('Big wooden gates. Peanut sits between them. Like in a paddling pool!', 'Große Holztore. Peanut sitzt zwischen ihnen. Wie in einem Planschbecken!')
          );
          if (await wordGag(ctx, 'wordLock2', t(`A "lock"? Like on Grandpa's box?`, 'Ein „Lock“? Wie an Opas Kiste?'), t('No! A canal lock.', 'Nein! Eine Schleuse.'))) {
            await ctx.say('wanda', t(`Ah, a "Schleuse"! Same English word as on Grandpa's box. Funny!`, 'Ah, eine „Schleuse“! Auf Englisch dasselbe Wort wie bei Opas Kiste. Lustig!'));
          }
        },
        push: HEAVY_GATES,
        open: HEAVY_GATES,
        pull: HEAVY_GATES,
      },
    })
  ),
  {
    id: 'station',
    name: t('Underground station', 'U-Bahn-Station'),
    rect: { x: 1060, y: 150, w: 340, h: 190 },
    walkTo: P(1170, 400),
    facing: 'up',
    on: {
      lookat: t(
        `The back of the Underground station. "CLOSED TODAY. SORRY!" Still closed.`,
        'Die Rückseite der U-Bahn-Station. „HEUTE GESCHLOSSEN. TUT UNS LEID!“ Immer noch zu.'
      ),
      open: STATION_CLOSED,
      use: STATION_CLOSED,
    },
  },
  {
    id: 'crates',
    name: t('crates', 'Kisten'),
    rect: { x: 1306, y: 262, w: 90, h: 86 },
    walkTo: P(1340, 404),
    facing: 'up',
    on: {
      lookat: t('Old fruit crates. Empty.', 'Alte Obstkisten. Leer.'),
      pickup: t('Too big for my bag.', 'Zu groß für meine Tasche.'),
    },
  },
  {
    id: 'crate',
    name: t('crate', 'Kiste'),
    rect: { x: 1172, y: 314, w: 68, h: 46 },
    visible: (s) => !s.getFlag('peanutOut'),
    walkTo: P(1206, 400),
    facing: 'up',
    on: {
      lookat: t('One fruit crate. All alone.', 'Eine Obstkiste. Ganz allein.'),
      push: t("It's OK there.", 'Die steht da gut.'),
      pickup: t('Too big for my bag.', 'Zu groß für meine Tasche.'),
    },
  },
  // Over the station and the crates (the skaters are in front of them), under the giant.
  {
    id: 'skatering',
    name: t('classmates', 'Klassenkameraden'),
    rect: { x: 1078, y: 288, w: 310, h: 64 },
    visible: onCrateState,
    walkTo: CRATE_SPOT,
    facing: 'right',
    on: {
      lookat: t(
        "My class. They're skating round Peanut. Nobody gets away from Grandma's club!",
        'Meine Klasse. Alle fahren auf Inlinern im Kreis um Peanut. Vor Omas Klub läuft keiner weg!'
      ),
    },
  },
  {
    id: 'giant',
    name: t('Peanut', 'Peanut'),
    get rect() {
      return onCrate() ? undefined : { x: 580, y: 8, w: 450, h: 282 };
    },
    get polygon() {
      return onCrate() ? CRATE_POLY : undefined;
    },
    get walkTo() {
      return onCrate() ? CRATE_SPOT : LOCK_SPOT;
    },
    get facing(): Facing {
      return onCrate() ? 'right' : 'left';
    },
    visible: (s) => !s.getFlag('peanutSmall'),
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          onCrate()
            ? t('Peanut. On a box. Afraid of a mouse. And as big as a bus!', 'Peanut. Auf einer Kiste. Angst vor einer Maus. Und so groß wie ein Bus!')
            : t(
                "Peanut! As big as a bus. He's sitting in the canal. And he's drinking it! He's got the toy elephant from the shop, too.",
                'Peanut! So groß wie ein Bus. Er sitzt im Kanal. Und er trinkt ihn aus! Und er hat den Spielzeugelefanten aus dem Laden.'
              )
        ),
      talkto: talkToGiant,
      push: VERY_BIG,
      pull: VERY_BIG,
    },
    onItem: {
      use: {
        smallagain: bareCapsule,
        peanutcapsule: capsulePeanut,
        numberseven: mouseOnGiant,
        peanuts: async (ctx) =>
          ctx.playerSay(
            onCrate()
              ? t("Crunch! Yum. But he's still very big.", 'Knack! Lecker. Aber er ist immer noch sehr groß.')
              : t('Crunch! He likes them. But he stays in the water.', 'Knack! Die mag er. Aber er bleibt im Wasser.')
          ),
        pointer: t("Tap tap? He isn't my class!", 'Tapp tapp? Er ist nicht meine Klasse!'),
      },
    },
  },
  {
    id: 'twiggtop',
    name: t('Mrs Twigg', 'Frau Twigg'),
    rect: { x: 680, y: 0, w: 120, h: 150 },
    visible: (s) => !s.getFlag('twiggDown'),
    walkTo: P(740, 404),
    facing: 'up',
    defaultVerb: 'talkto',
    on: {
      lookat: t('Mrs Twigg. On Peanut\'s head. Under an umbrella.', 'Frau Twigg. Auf Peanuts Kopf. Unter einem Regenschirm.'),
      talkto: talkToTwiggTop,
    },
    onItem: { use: { pointer: async (ctx) => twiggSays(ctx, t("Not now, Kit. I'm busy.", 'Jetzt nicht, Kit. Ich habe zu tun.')) } },
  },
  {
    id: 'clock',
    name: t('station clock', 'Uhr an der Station'),
    rect: { x: 1060, y: 92, w: 54, h: 50 },
    visible: (s) => !s.getFlag('peanutOut') || !!s.getFlag('peanutSmall'),
    walkTo: P(1096, 400),
    facing: 'up',
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t("The station clock. Twelve o'clock. Lunchtime!", 'Die Uhr an der Station. Zwölf Uhr. Mittagszeit!'));
        if (!ctx.flag('twiggWants')) await easy(ctx, EASY.F2_CLOCK);
      },
    },
  },
  // ---- the puppets (spec §5.11), from `clubHere` / `twiggDown` ----
  {
    id: 'grandma',
    name: t('Grandma', 'Oma'),
    actor: 'grandma',
    defaultVerb: 'talkto',
    visible: (s) => !!s.getFlag('clubHere'),
    on: {
      lookat: t('Grandma. On skates, of course.', 'Oma. Auf Inlinern, natürlich.'),
      talkto: async (ctx) =>
        ctx.say('grandma', ctx.flag('peanutOut') ? t('Nobody gets away from my club!', 'Vor meinem Klub läuft keiner weg!') : t('My club is ready, Kit!', 'Mein Klub ist bereit, Kit!')),
    },
    onItem: { use: { peanuts: async (ctx) => ctx.say('grandma', t('Peanuts? Not now, dear!', 'Erdnüsse? Jetzt nicht, Schätzchen!')) } },
  },
  {
    id: 'dollop',
    name: t('Mrs Dollop', 'Frau Dollop'),
    actor: 'dollop',
    defaultVerb: 'talkto',
    visible: (s) => !!s.getFlag('clubHere'),
    on: {
      lookat: t("Mrs Dollop. She's very excited.", 'Frau Dollop. Sie ist sehr aufgeregt.'),
      talkto: async (ctx) =>
        ctx.say(
          'dollop',
          ctx.flag('peanutOut')
            ? t("(trembling) Where's the mouse?", '(zitternd) Wo ist die Maus?')
            : t('I LOVE elephants. Elephants eat beans, right?', 'Ich LIEBE Elefanten. Elefanten essen doch Bohnen, oder?')
        ),
    },
    onItem: {
      use: {
        peanuts: async (ctx) => ctx.say('dollop', t("Peanuts? I've got beans!", 'Erdnüsse? Ich hab Bohnen!')),
        numberseven: NOT_NICE,
      },
    },
  },
  {
    id: 'bellows',
    name: t('Mr Bellows', 'Herr Bellows'),
    actor: 'bellows',
    defaultVerb: 'talkto',
    visible: (s) => !!s.getFlag('clubHere'),
    on: {
      lookat: t('Mr Bellows. LOUD again. Good!', 'Herr Bellows. Wieder LAUT. Gut so!'),
      talkto: async (ctx) => ctx.say('bellows', t("THAT'S MY BEST CUSTOMER! … HE EATS ONE HUNDRED BAGS A DAY!", 'DAS IST MEIN BESTER KUNDE! … ER FRISST HUNDERT TÜTEN AM TAG!')),
    },
    onItem: {
      use: {
        peanuts: async (ctx) => ctx.say('bellows', t('MY OWN PEANUTS? NO, THANK YOU!', 'MEINE EIGENEN ERDNÜSSE? NEIN, DANKE!')),
        numberseven: NOT_NICE,
      },
    },
  },
  {
    id: 'twigg',
    name: t('Mrs Twigg', 'Frau Twigg'),
    actor: 'twigg',
    // On the towpath after the HOORAY Kit goes round to her right side (Wanda
    // stands on her left); else beside her, on Kit's side.
    get walkTo() {
      return engine.state && pointerDueState(engine.state) ? POINTER_SPOT : undefined;
    },
    defaultVerb: 'talkto',
    visible: (s) => !!s.getFlag('twiggDown'),
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          pointerDue(ctx)
            ? t("Mrs Twigg. Her hat is wet. And I've got her pointer!", 'Frau Twigg. Ihr Hut ist nass. Und ich habe ihren Zeigestock!')
            : t('Mrs Twigg. Her hat is wet. Her umbrella is on Peanut.', 'Frau Twigg. Ihr Hut ist nass. Ihr Regenschirm ist auf Peanut.')
        ),
      talkto: async (ctx) => {
        if (pointerDue(ctx)) {
          await ctx.say('twigg', IS_THAT_MY_POINTER);
          await nextEasy(ctx);
          return;
        }
        await ctx.say('twigg', t('Kit, your elephant is… very exciting.', 'Kit, dein Elefant ist … sehr aufregend.'));
        if (!ctx.flag('clubCalled')) await easy(ctx, EASY.F1);
      },
    },
    onItem: {
      use: {
        peanuts: async (ctx) => ctx.say('twigg', t("DON'T eat in class! … Oh. This isn't class.", 'Iss NICHT im Unterricht! … Ach. Das hier ist ja kein Unterricht.')),
        // Once Peanut is small again, the pointer goes back: the finale.
        pointer: async (ctx) =>
          ctx.flag('peanutSmall') ? finale(ctx) : ctx.say('twigg', t("Keep it for now, Kit. You're a good teacher!", 'Behalte ihn erst mal, Kit. Du bist eine gute Lehrerin!')),
      },
    },
  },
  wandaHotspot(),
];

const room: RoomDef = {
  id: 'canal',
  name: t('the canal', 'der Kanal'),
  size: { w: W, h: H },
  get music() {
    return engine.state?.getFlag('clubHere') ? 'finale' : 'market';
  },
  assets: withC2Casts({
    svgActors: [TWIGG_ACTOR, TWIGG_BARE_ACTOR, ...DOLLOP_CAST, BELLOWS_ACTOR, PEANUT_CAT],
    svgImages: CANAL_FRAMES,
    anims: [
      { key: 'canal-fountain', frameRate: 3, textures: FOUNTAIN_FRAMES.map((f) => f.key) },
      { key: 'canal-lockwater', frameRate: 2, textures: LOCKWATER_FRAMES.map((f) => f.key) },
      { key: 'canal-lockcalm', frameRate: 2, textures: LOCKCALM_FRAMES.map((f) => f.key) },
      { key: 'canal-classfar', frameRate: 3, textures: [0, 1, 0, 1, 1, 0].map((f) => CLASSFAR_FRAMES[f].key) },
      { key: 'canal-skatering', frameRate: 6, textures: SKATERING_FRAMES.map((f) => f.key) },
      { key: 'canal-classnear', frameRate: 3, textures: [0, 1, 0, 1, 1, 0].map((f) => CLASSNEAR_FRAMES[f].key) },
    ],
  }),
  layers: [
    { id: 'far', depth: Layer.BEHIND, w: W, h: H, svg: farArt() },
    // Bus thirty on the bridge (the finale): behind the parapet.
    { id: 'bus', depth: Layer.BEHIND, x: -BUS.w, y: BUS.y, w: BUS.w, h: BUS.h, svg: busBridgeArt(), alpha: 0 },
    { id: 'bg', depth: Layer.BEHIND, w: W, h: H, svg: bgArt() },
    { id: 'classfar', depth: Layer.BEHIND, x: CLASSFAR.x, y: CLASSFAR.y, anim: 'canal-classfar', visible: (s) => !!s.getFlag('clubHere') && !s.getFlag('peanutOut') },
    // BETTY: two places (before and after F2b).
    { id: 'boat', depth: Layer.BEHIND, ...boxed(BOAT_BOX), svg: cut(BOAT_BOX.x, BOAT_BOX.y, boatArt()), visible: (s) => !s.getFlag('boatMoved') },
    {
      id: 'boat2',
      depth: Layer.BEHIND,
      ...boxed({ ...BOAT_BOX, x: BOAT_BOX.x + CN.boat.moved }),
      svg: cut(BOAT_BOX.x, BOAT_BOX.y, boatArt()),
      visible: (s) => !!s.getFlag('boatMoved'),
    },
    { id: 'dogup', depth: Layer.BEHIND, ...boxed(DOGUP), svg: dogUpArt(), alpha: 0 },
    { id: 'rope', depth: Layer.BEHIND, ...boxed(ROPE_BOX), svg: ropeArt(false), visible: (s) => !s.getFlag('boatMoved') },
    { id: 'rope2', depth: Layer.BEHIND, ...boxed(ROPE_BOX), svg: ropeArt(true), visible: (s) => !!s.getFlag('boatMoved') },
    { id: 'ropepull', depth: Layer.BEHIND, x: ROPE_ENDS.at.x, y: ROPE_ENDS.at.y, w: ROPEPULL.w, h: ROPEPULL.h, svg: ropePullArt(), alpha: 0 },
    { id: 'sign', depth: Layer.BEHIND, ...boxed(SIGN_BOX), svg: signArt() },
    // The lone crate (tiny Peanut stands on it after the POPs).
    { id: 'crate', depth: Layer.BEHIND, ...boxed(CRATE_BOX), svg: crateArt() },
    // Giant Peanut in the lock, Mrs Twigg on his head, his fountain, the lock's water.
    { id: 'giant', depth: Layer.BEHIND, ...boxed(GIANT), svg: (s) => giantLockArt(!!s.getFlag('twiggDown')), visible: (s) => !s.getFlag('peanutOut') },
    { id: 'hat', depth: Layer.BEHIND, ...boxed(HAT), svg: hatArt(), alpha: 0 },
    { id: 'twigghead', depth: Layer.BEHIND, ...boxed(TWIGG_HEAD), svg: twiggHeadArt(), visible: (s) => !s.getFlag('twiggDown') && !s.getFlag('peanutOut') },
    { id: 'fountain', depth: Layer.BEHIND, x: FOUNTAIN.x, y: FOUNTAIN.y, anim: 'canal-fountain', visible: (s) => !s.getFlag('peanutOut') },
    { id: 'lockwater', depth: Layer.BEHIND, x: LOCKWATER.x, y: LOCKWATER.y, anim: 'canal-lockwater', visible: (s) => !s.getFlag('peanutOut') },
    { id: 'lockcalm', depth: Layer.BEHIND, x: LOCKWATER.x, y: LOCKWATER.y, anim: 'canal-lockcalm', visible: (s) => !!s.getFlag('peanutOut') },
    // After the POPs: his umbrella and toy on the towpath, in front of the class waving round the crate.
    { id: 'classnear', depth: 352, x: CLASSNEAR.x, y: CLASSNEAR.y, anim: 'canal-classnear', visible: (s) => !!s.getFlag('peanutSmall') },
    { id: 'leftovers', depth: 355, ...boxed(LEFTOVERS), svg: leftoversArt(), visible: (s) => !!s.getFlag('peanutSmall') },
    // On the crate (F3–F4): the club skating round him (the far half of the
    // ring, behind the crate), the crate again in front of them, and Peanut.
    { id: 'skatering', depth: 352, x: SKATERING.x, y: SKATERING.y, anim: 'canal-skatering', visible: onCrateState },
    { id: 'cratefront', depth: 354, ...boxed(CRATE_BOX), svg: crateArt(), visible: onCrateState },
    { id: 'giantcrate', depth: 356, ...boxed(GIANTCRATE), svg: giantCrateArt(), visible: onCrateState },
    { id: 'nut', depth: 357, x: 0, y: 0, w: NUT.w, h: NUT.h, svg: nutArt(), alpha: 0 },
    { id: 'light', depth: Layer.FRONT, w: W, h: H, svg: lightArt(), alpha: 0.08 },
    // Staging (transient: alpha 0 between scenes).
    { id: 'twiggslide', depth: Layer.FRONT, x: 0, y: 0, w: SLIDE.w, h: SLIDE.h, svg: slideArt(), alpha: 0 },
    { id: 'splash', depth: Layer.FRONT, x: 0, y: 0, w: SPLASH.w, h: SPLASH.h, svg: splashArt(), alpha: 0 },
    { id: 'splashamb', depth: Layer.FRONT, x: 0, y: 0, w: SPLASH.w, h: SPLASH.h, svg: splashArt(), alpha: 0 },
    { id: 'puff', depth: Layer.FRONT, x: 0, y: 0, w: PUFF.w, h: PUFF.h, svg: puffArt(), alpha: 0 },
    { id: 'polaroid', depth: Layer.FRONT, x: 0, y: 0, w: POLAROID.w, h: POLAROID.h, svg: polaroidArt(), alpha: 0 },
  ],
  walkArea: [P(200, 356), P(1392, 356), P(1392, 444), P(200, 444)],
  holes: (s) => {
    const holes: Vec2[][] = [[P(508, 358), P(532, 358), P(532, 372), P(508, 372)]];
    if (s.getFlag('peanutOut') && !s.getFlag('peanutSmall')) holes.push([P(1168, 358), P(1246, 358), P(1246, 370), P(1168, 370)]);
    return holes;
  },
  scaling: { yTop: 356, scaleTop: 1.0, yBottom: 444, scaleBottom: 1.1 },
  actors: withC2Actors([
    ...['twigg', 'grandma', 'dollop', 'bellows', 'peanutcat', 'peanut'].map((id) => ({ id, x: AWAY.x, y: AWAY.y })),
    { id: 'classvoice', x: AWAY.x, y: AWAY.y },
    { id: 'twiggvoice', x: V.twiggTop.x, y: V.twiggTop.y },
    { id: 'everybody', x: V.everybodyLock.x, y: V.everybodyLock.y },
    { id: 'echovoice', x: V.echo.x, y: V.echo.y },
    { id: 'dog', x: V.dog.x, y: V.dog.y },
  ]),
  entries: { steps: { x: STEPS_SPOT.x, y: STEPS_SPOT.y, facing: 'right' } },
  hotspots,
  ambients: [
    {
      // Peanut toots and splashes the boat.
      every: [20000, 30000],
      run: async (ctx) => {
        if (ctx.flag('peanutOut') || !idle(ctx) || !onScreen(ctx, 640)) return;
        ctx.sfx('toot');
        void splash(ctx, 540, 250, 'splashamb');
        await ctx.say('peanutvoice', TOOT);
      },
    },
    {
      // The club comes after the school call, once the player has had a turn
      // (c2.ts giveTurn; the call hands it over): a cutscene of its own.
      every: [200, 200],
      run: async (ctx) => {
        if (ctx.flag('clubCalled') && !ctx.flag('clubHere') && turnTaken(ctx, CLUB_TURN)) await ctx.cutscene((c) => clubArrives(c));
      },
    },
    {
      // Mrs Twigg, up on his head.
      every: [25000, 40000],
      run: async (ctx) => {
        if (ctx.flag('twiggDown') || ctx.flag('peanutOut') || !idle(ctx) || !onScreen(ctx, TWIGG_ON_HEAD.x)) return;
        await twiggSays(ctx, DRINK);
      },
    },
  ],
  onEnter: async (ctx) => {
    ctx.setFlag('canalSeen');
    placeWanda(ctx, 'steps');
    placeCast(ctx);
    placeVoices(ctx);
    // Reload cases (spec §2.8, §6.1). Peanut small with the pointer still in
    // hand: the towpath after the HOORAY (or a reload in the POPs), where the
    // player gives the pointer back. Without it, the finale was under way:
    // on to the evening.
    if (ctx.flag('peanutSmall') && !ctx.flag('chapter2Done')) {
      if (ctx.hasItem('pointer')) {
        finaleItems(ctx, true);
        return;
      }
      finaleItems(ctx);
      await ctx.goToRoom('attic', 'hatch');
      return;
    }
    // Called, but the club not here yet (a reload, or back from the market):
    // a new turn, then the club.
    if (ctx.flag('clubCalled') && !ctx.flag('clubHere')) giveTurn(ctx, CLUB_TURN);
    await ctx.once('c2Canal', firstEntry);
  },
};

const ITEMS: Record<string, ItemDef> = {
  numberseven: {
    id: 'numberseven',
    name: t('Number Seven', 'Nummer Sieben'),
    icon: 'icon-numberseven',
    lookAt: t('Number Seven. Small, soft and very brave.', 'Nummer Sieben. Klein, weich und sehr mutig.'),
    use: async (ctx) => {
      await ctx.playerSay(t('Hello, Number Seven!', 'Hallo, Nummer Sieben!'));
      await sevenSay(ctx);
    },
  },
};

// ---- the phone call to the school (spec §5.11) ----------------------------------------------

const dollop = (line: string) => async (ctx: ScriptContext) => ctx.say('dollopvoice', line);
/** Dollop's opening line of a node (spec §5.11, node `where`). A DialogNode
 *  has no line of its own, so `ask` says it after the reply of every choice
 *  that leads into the node: the first entry and each wrong answer looping
 *  back ask the question again. */
const NODE_LINE: Record<string, string> = {
  where: t('Where are you, dear?', 'Wo bist du, Schätzchen?'),
};
/** A choice Kit says into the phone: Dollop replies, then says the opening
 *  line of the node it leads to, if that node has one. */
const ask = (text: string, reply: string, next?: string, extra: Partial<DialogChoice> = {}): DialogChoice => ({
  text,
  script: async (ctx) => {
    await dollop(reply)(ctx);
    const line = next && NODE_LINE[next];
    if (line) await dollop(line)(ctx);
  },
  next,
  ...extra,
});

/** `school2`: `phoneUse` (c2.ts) says the hello (Dollop's and Kit's) before
 *  it, and runs `afterSchoolCall` after it; the club comes after the
 *  player's turn (`clubArrives`, from the room's ambient). */
const school2: DialogDef = {
  id: 'school2',
  start: 'main',
  nodes: {
    main: {
      choices: [
        ask(
          t('Can I speak to Grandma Plum, please?', 'Kann ich bitte mit Oma Plum sprechen?'),
          t(
            "Grandma Plum? She's in the playground. With twenty-five children on skates! Can I take a message, dear?",
            'Oma Plum? Sie ist auf dem Schulhof. Mit fünfundzwanzig Kindern auf Inlinern! Soll ich ihr etwas ausrichten, Schätzchen?'
          ),
          'where'
        ),
        ask(t('Beans? No, thank you.', 'Bohnen? Nein, danke.'), t('No beans? … Then why are you phoning, dear?', 'Keine Bohnen? … Warum rufst du dann an, Schätzchen?')),
        ask(t('Bye!', 'Tschüss!'), t('Bye, dear!', 'Tschüss, Schätzchen!'), undefined, { end: true }),
      ],
    },
    where: {
      choices: [
        ask(t('At the canteen.', 'In der Mensa.'), t("At the CANTEEN? I'm in the canteen! I can't see you, dear.", 'In der MENSA? Ich bin doch in der Mensa! Ich sehe dich nicht, Schätzchen.'), 'where'),
        ask(
          t('At the canal, next to the Underground station.', 'Am Kanal, neben der U-Bahn-Station.'),
          t('The canal, next to the Underground station. OK! And why, dear?', 'Am Kanal, neben der U-Bahn-Station. Gut! Und warum, Schätzchen?'),
          'why'
        ),
        ask(t('In the canal.', 'Im Kanal.'), t("IN the canal? Don't swim in the canal, dear!", 'IM Kanal? Schwimm nicht im Kanal, Schätzchen!'), 'where'),
        ask(t('At the zoo.', 'Im Zoo.'), t('The zoo? The bus for the zoo is bus thirteen, dear.', 'Im Zoo? Zum Zoo fährt der Bus dreizehn, Schätzchen.'), 'where'),
      ],
    },
    why: {
      choices: [
        ask(t("I'm hungry.", 'Ich habe Hunger.'), t('Hungry? Come to the canteen! Beans!', 'Hunger? Komm in die Mensa! Bohnen!'), 'why'),
        {
          text: t("There's an elephant in the canal.", 'Im Kanal ist ein Elefant.'),
          script: async (ctx) => {
            await ctx.say(
              'dollopvoice',
              t('An ELEPHANT? Oh, I LOVE elephants! I can tell Grandma Plum. Bye, dear!', 'Ein ELEFANT? Oh, ich LIEBE Elefanten! Ich sage es Oma Plum. Tschüss, Schätzchen!')
            );
            ctx.setFlag('clubCalled');
          },
          end: true,
        },
      ],
    },
  },
};

// ---- dev scenes (spec §9.4) -------------------------------------------------------------------

const CANAL_ON = { ...C2_CANAL, canalSeen: true, capsuleReady: true };
const CANAL_DOWN = { ...CANAL_ON, clubCalled: true, clubHere: true, twiggWants: true, boatMoved: true, twiggDown: true };

export const CANAL: RoomModule = {
  room,
  items: ITEMS,
  dialogs: { school2, twiggTop },
  icons: CANAL_ICONS,
  devScenes: [
    devScene('c2-canal', 'Ch2 · canal arrival', 'canal', 'steps', { ...C2_CANAL, 'once:c2Canal': false, 'once:wordTowpath': false }, I3),
    devScene('c2-canal-club', 'Ch2 · club here, Mrs Twigg still up', 'canal', 'steps', { ...CANAL_ON, clubCalled: true, clubHere: true, 'once:twiggClass': false }, I4),
    devScene('c2-canal-twigg', 'Ch2 · Mrs Twigg wants down, no club', 'canal', 'steps', { ...CANAL_ON, twiggWants: true, 'once:twiggClass': false }, I4),
    devScene('c2-canal-down', 'Ch2 · club here, Mrs Twigg down', 'canal', 'steps', CANAL_DOWN, I4),
    devScene('c2-canal-out', 'Ch2 · Peanut on the crate', 'canal', 'steps', { ...CANAL_DOWN, peanutOut: true }, I4),
    devScene('c2-canal-small', 'Ch2 · Peanut small, the pointer to give back', 'canal', 'steps', { ...CANAL_DOWN, peanutOut: true, peanutSmall: true }, [...I2, 'peanut']),
  ],
};
