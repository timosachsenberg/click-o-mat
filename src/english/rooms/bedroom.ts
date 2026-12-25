import { Layer, type AmbientDef, type AssetManifest, type DialogDef, type Facing, type HotspotDef, type ItemDef, type LayerDef, type Rect, type RoomActorPlacement, type RoomDef, type ScriptOrLine, type Vec2, type VerbId } from '../../engine/types';
import type { ScriptContext } from '../../engine/ScriptContext';
import type { GameState } from '../../engine/GameState';
import { engine } from '../../engine/Engine';
import { EASY, c2Hooks, closeTurn, dropTurn, easy, giveTurn, phoneUse, placeWanda, talkToDad, turnTaken, wandaHotspot, withC2Actors, withC2Casts, wordGag } from '../c2';
import {
  C4_AMBIENTS,
  C4_LINES,
  KIT,
  NEXT_TOASTS,
  PEANUT,
  SEVEN,
  TUTOR,
  type C4Arrival,
  type C4Table,
  c4,
  c4Enter,
  c4Exit,
  c4Hooks,
  c4Items,
  c4PartyHotspots,
  c4Row,
  charRoom,
  helperFor,
  c4Stage,
  c4Toast,
  easy4,
  entryOf,
  grandpaRides,
  grandpaSay,
  hasActor,
  holds,
  idle,
  kitPos,
  kitSay,
  memberHere,
  moveMate,
  parkSpot,
  peanutSay4,
  peanutWater,
  placeWanda4,
  poseExists,
  say4,
  setArrival,
  sevenSay4,
  sevenWater,
  voiceAt,
  wandaSpot4,
  withC4,
  withC4Actors,
  withC4Casts,
  wrong4,
  wrongEasy4,
} from '../c4';
import { C5_AMBIENTS, c5, c5Enter, c5Exit, c5Hotspots, c5Music, lazy5, withC5Actors, withC5Casts } from '../c5';
import { c3, c3Items, giveRoofTurn, roofStarter } from '../c3';
import { t } from '../lang';
import { type Ladder, crawlIn, crawlOut, ladderDown, ladderUp, wandaFollows } from '../moves';
import type { RoomModule } from '../module';
import { BEDROOM_DONE, C2_SCHOOL, C3_ATTIC, I1, I2, I3A, devScene } from '../dev';
import {
  BAG_BOX,
  BEDROOM_ICONS,
  BOOKS_BOX,
  BR,
  CALENDAR3_BOX,
  CHAIR_BOX,
  CHOCOLATE_BOX,
  CLOCKHAND_FRAMES,
  CLOCK_BOX,
  CORD_BOX,
  DADPEEK_BOX,
  DOOR_BOX,
  FOOTPRINTS_BOX,
  GLINT,
  HATCH,
  HATCHDUST_BOX,
  HATCH_BOX,
  type HatchState,
  LADDER_BOX,
  LAMPGLOW_BOX,
  LAMP_BOX,
  LAMP_FOOT,
  PEANUT_BOX,
  PEANUT_FRAMES,
  PIGEON,
  POSTER_BOX,
  RING_BOX,
  SHELFBOOKS_BOX,
  SKY,
  TENDRIL3_BOX,
  TENDRIL3_PIVOT,
  TIE_BOX,
  TOYS,
  CABLE_BOX,
  DUVET_BOX,
  FLOORLAMP_BOX,
  HOLEDUST4_BOX,
  LIGHTCONE_BOX,
  MARBLE4_BOX,
  PARCEL_BOX,
  PARCEL_FRONT_DEPTH,
  PARCEL_TOP,
  RAIN4_FRAMES,
  SHADOW4_BOX,
  SHOOT4_BOX,
  SHOOT4_PIVOT,
  SKID_BOX,
  STRAW_BOX,
  UNDERDARK_BOX,
  THOUGHT,
  THOUGHT_CAPSULE,
  THOUGHT_GLASS,
  alarmClock,
  arrow4,
  arrow4Box,
  bedroomBg,
  cable4,
  duvetLump4,
  floorLamp4,
  holeDust4,
  lightCone4,
  marble4,
  parcel4,
  parcelFront4,
  rainTint4,
  sevenShadow4,
  shoot4,
  skid4,
  straw4,
  underDark4,
  calendar3,
  chair,
  chocolate,
  clockC2,
  cord,
  dadPeek,
  doorClosed,
  doorOpen,
  dust,
  floorBooks,
  footprints,
  glint,
  hatch,
  hatchDust,
  ladder,
  lamp,
  lampGlow,
  pigeon,
  poster,
  ringText,
  schoolBag,
  shelfBooks,
  sky,
  sunbeam,
  thoughtCapsule,
  thoughtCloud,
  thoughtGlass,
  tieEnd,
  tendril3,
} from '../art/bedroom';

// ---- Kit's bedroom (spec 2.1; steps B1–B3) ------------------------------------------------------
// Monday, 7:50. Kit wakes up; Grandpa's Grow-a-Pet capsule has hatched in
// her glass of water overnight. B1: count the elephants on the shelf — six,
// but Kit has only five — and meet Peanut (dialog `peanutMeet`). B2: the
// chocolate from under the bed buys the tie back from the mouse; Peanut sees
// the mouse and TOOOOTS (`tootSeen`: books fall, the poster hangs crooked).
// B3: Grandma says the bag is behind the door — close the door and there it
// is. The door is the only exit, gated until Peanut is found.

const P = (x: number, y: number): Vec2 => ({ x, y });
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const OFF = -300;
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const NOSKIP = { skippable: false };

function at(id: string, name: string, r: Rect, walkTo: Vec2, facing: Facing, rest: Partial<HotspotDef>): HotspotDef {
  return { id, name, rect: r, walkTo, facing, ...rest };
}

const kit = (ctx: ScriptContext, en: string, de: string) => ctx.playerSay(t(en, de));
const flag = (s: GameState, k: string) => !!s.getFlag(k);

// Where Kit stands for things.
const BED_SPOT = P(150, 412);
const HOLE_SPOT = P(308, 352);
const POSTER_SPOT = P(340, 354);
const DESK_L = P(406, 362);
const DESK_R = P(562, 362);
const CHAIR_SPOT = P(420, 384);
const PHOTO_SPOT = P(612, 352);
const SHELF_SPOT = P(712, 356);
/** Left of Peanut on the lowest board, so she can face him (her hair would hide him from the front). */
const PEANUT_SPOT = P(716, 358);
const CUPBOARD_SPOT = P(822, 356);
const DOOR_SPOT = P(892, 376);
const BAG_SPOT = P(904, 384);
/** Into the doorway, on the way out. */
const DOORWAY = P(878, 350);
/** The mouse, sitting in its hole. */
const MOUSE_AT = P(BR.hole.x, BR.hole.y + 3);
/** Peanut's hop into Kit's hair: where his feet are in the shelf drawing (a
 *  fraction of its box), where he sits in Kit's frame (from the cast: Kit's
 *  84×150 frame has her hair top at y 44, and Peanut sinks 6.5 px into the
 *  curls), and how big `peanutonkit` draws him next to the shelf drawing. */
const PEANUT_FEET = (BR.peanut.y - PEANUT_BOX.y) / PEANUT_BOX.h;
const KIT_SEAT = (44 + 6.5) / 150;
const ONKIT_SIZE = 1.12; // × Kit's sprite scale

// ---- lines used more than once ----------------------------------------------------------------

const SQUEAK = t('Squeak!', 'Piep!');
// Peanut's sounds: the same German spelling as in the other rooms (Töröö!).
const TOOT = t('Toot!', 'Töröö!');
const TOOT_SMALL = t('toot…', 'töröö …');
const TOOOOT = t('TOOOOT!', 'TÖRÖÖÖÖ!');
const LATE_LINE = t("Seven fifty! School starts at eight forty. I'm late!", 'Sieben Uhr fünfzig! Die Schule fängt um acht Uhr vierzig an. Ich bin spät dran!');
const NOT_TOYS = t("That's a toy. Where's the real one?", 'Das ist ein Spielzeug. Wo ist der echte?');
const NOT_TOYS_AFTER = t("That's a toy. The real one is in my hair.", 'Das ist ein Spielzeug. Der echte ist in meinen Haaren.');
const FOR_MOUSE = t("It's for the mouse.", 'Die ist für die Maus.');
const DOOR_CLOSED_NOW = t('The door is closed now.', 'Die Tür ist jetzt zu.');
const NO_BOOKS = t('No time for books!', 'Keine Zeit für Bücher!');
const NOT_WANTED = t('Nobody wants that here.', 'Das will hier keiner.');

// ---- module state (staging and cosmetics only; the story lives in flags) ---------------------

/** The desk lamp: purely cosmetic, so not a flag. */
let lampOn = false;
/** The shelf Peanut's frame is held by a scene (the toot): no blinking. */
let shelfLocked = false;
/** The mouse's "Sniff, sniff." hint, not too often. */
let lastSniff = 0;
/** When the room was last seen busy (a walk, a scene, a dialog) — sampled by
 *  an ambient — and whether an ambient voice is talking right now. */
let lastBusy = 0;
let ambientTalking = false;
/** Grandma has called up where the school bag is, on this visit: her first
 *  call names it (the bag hides behind the open door, so the bedroom gives no
 *  other clue), and Kit only quotes her once she has heard it. */
let bagCalled = false;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Nothing has run for a moment: the player is looking, not clicking. Talking
 *  ambients start only then, so a call rarely begins just as Kit starts a line. */
const calmFor = (ctx: ScriptContext, ms: number) => !ctx.busy && Date.now() - lastBusy > ms;

/** Wait (up to a minute) until no scene runs; false if the room changed meanwhile. */
async function calmAgain(ctx: ScriptContext): Promise<boolean> {
  for (let k = 0; k < 400 && ctx.busy; k++) await sleep(150);
  return !ctx.busy && ctx.state.currentRoom === 'bedroom';
}

/** An ambient voice (Grandma, Dad, the mouse): one at a time, and only in a
 *  calm room — it waits up to `patienceMs` for one, else it lets this turn go. */
async function callOut(ctx: ScriptContext, calmMs: number, patienceMs: number, lines: () => Promise<void>): Promise<void> {
  const ready = () => !ambientTalking && calmFor(ctx, calmMs);
  for (let waited = 0; waited < patienceMs && !ready(); waited += 500) await sleep(500);
  if (!ready() || ctx.state.currentRoom !== 'bedroom') return;
  ambientTalking = true;
  try {
    await lines();
  } finally {
    ambientTalking = false;
  }
}

/** Is the mouse asleep in its hole (wrapped in the gold paper)? After B2 —
 *  until it stows away in Kit's school bag (spec: after `tieFound && bagTaken`
 *  the hole is empty; the bag wiggles in class). */
const mouseHome = (s: GameState) => flag(s, 'tieFound') && !flag(s, 'bagTaken');

/** Put the mouse where the flags say: asleep in its hole (wrapped in the gold
 *  paper), or out of sight. Every scene that moves the mouse ends with it, so
 *  an ambient that was showing the mouse can never leave it in the wrong place. */
async function restMouse(ctx: ScriptContext): Promise<void> {
  if (mouseHome(ctx.state)) {
    ctx.place('mouse', MOUSE_AT.x, MOUSE_AT.y, 'right');
    await ctx.animate('mouse', 'wrapped');
  } else {
    await ctx.animate('mouse', null);
    ctx.place('mouse', OFF, MOUSE_AT.y);
  }
}

const shelfSprite = (ctx: ScriptContext) => ctx.layerObj('peanutshelf') as Phaser.GameObjects.Sprite;

// ---- staging helpers ------------------------------------------------------------------------

/** Peanut (still on the shelf) says something; he blinks or flaps an ear. */
async function shelfPeanutSays(ctx: ScriptContext, line: string, anim: 'blink' | 'flap' = 'flap'): Promise<void> {
  if (!shelfLocked && !ctx.flag('peanutFound')) shelfSprite(ctx).play(`bedroom-peanut${anim}`);
  await ctx.say('peanutvoice', line);
}

/** Peanut, riding on Kit's hair, says something (and goes again). */
async function peanutOnKitSays(ctx: ScriptContext, line: string, pose?: string): Promise<void> {
  ctx.face('player', 'down');
  const p = ctx.player;
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
  if (pose) await ctx.animate('peanutonkit', pose);
  await ctx.say('peanutonkit', line);
  await ctx.animate('peanutonkit', null);
  ctx.place('peanutonkit', OFF, p.y);
}

/** Kit says something about Peanut in her hair — and he shows there while she does. */
async function kitWithPeanut(ctx: ScriptContext, line: string): Promise<void> {
  if (!ctx.hasItem('peanut') || !inRoom(ctx, 'peanutonkit')) return ctx.playerSay(line);
  ctx.face('player', 'down');
  const p = ctx.player;
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
  await ctx.playerSay(line);
  ctx.place('peanutonkit', OFF, p.y);
}

/** An ambient voice (the mouse's sniff) is still talking: let it finish first,
 *  so Kit's line never shares the screen with it (at most ~1.5 s). */
async function ambientDone(): Promise<void> {
  for (let k = 0; k < 30 && ambientTalking; k++) await sleep(100);
}

/** The mouse pokes its head out: "Squeak!" — then back to where it was. */
async function mouseSqueak(ctx: ScriptContext, line = SQUEAK): Promise<void> {
  ctx.place('mouse', MOUSE_AT.x, MOUSE_AT.y, 'right');
  await ctx.animate('mouse', 'peek');
  await ctx.say('mouse', line);
  await restMouse(ctx);
}

/** The lamp swings (a big swing after the toot, a little wobble later). */
async function swingLamp(ctx: ScriptContext, big: boolean): Promise<void> {
  const o = ctx.layerObj('lamp');
  const angles = big ? [16, -12, 9, -6, 3, 0] : [3, -2, 1, 0];
  for (const a of angles) await ctx.tween(o, { angle: a, ease: 'Sine.easeInOut' }, big ? 150 : 240, { skippable: big });
}

/** Is this actor in the current room? (`ctx.actor` throws when it is not.) */
function inRoom(ctx: ScriptContext, id: string): boolean {
  try {
    ctx.actor(id);
    return true;
  } catch {
    return false;
  }
}

// ---- the opening scene ------------------------------------------------------------------------

async function intro(ctx: ScriptContext): Promise<void> {
  const black = ctx.layerObj('blackout');
  const ring = ctx.layerObj('ring');
  const clock = [ctx.layerObj('alarmclock'), ctx.layerObj('clockhand')];
  black.setAlpha(1).setVisible(true);
  ctx.face('player', 'down');
  await ctx.wait(900);
  // RRRING! The alarm clock shakes on the desk.
  ring.setVisible(true);
  const shake = (async () => {
    for (let k = 0; k < 14; k++) {
      if (k % 2 === 0) ctx.sfx('zap');
      await Promise.all(clock.map((o) => ctx.tween(o, { x: CLOCK_BOX.x + (k % 2 ? -3 : 3) }, 60)));
    }
    await Promise.all(clock.map((o) => ctx.tween(o, { x: CLOCK_BOX.x }, 60)));
  })();
  await ctx.wait(700);
  await ctx.tween(black, { alpha: 0 }, 900);
  await shake;
  ring.setVisible(false);
  await ctx.repaint(); // the black screen is gone for good
  await kit(ctx, 'Yaaawn…', 'Gääähn …');
  await ctx.showTitle(t('JUST ADD WATER!\nChapter 1: A Very Small Problem', 'Kapitel 1: Ein sehr kleines Problem'), 3400);
  await ctx.playerSay(LATE_LINE);
  await kit(ctx, `And today is my English talk. "My favourite animal. Bring a photo." I haven't got a photo!`, 'Und heute ist mein Englisch-Vortrag. „Mein Lieblingstier. Bring ein Foto mit.“ Ich habe kein Foto!');
  // The player's turn; the rest is `introGlass` (in one piece the opening
  // would run about a minute and a half without a click).
}

/** The player's turn in the opening (c2.ts giveTurn): what is in the glass
 *  plays after their next click, or after TURN_MS without one. */
const INTRO_TURN = 'introGlass';

/** The rest is still to come (given again after a load). */
const introRestDue = (s: GameState): boolean => flag(s, 'once:intro') && !flag(s, 'once:introGlass') && !flag(s, 'peanutFound');

/** Kit thinks of last night: a cloud beside her head with Grandpa's capsule,
 *  which then drops into her glass of water; in the morning it is empty. */
async function thinkOfCapsule(ctx: ScriptContext): Promise<void> {
  const cloud = ctx.layerObj('thoughtcloud');
  const capsule = ctx.layerObj('thoughtcapsule');
  const water = ctx.layerObj('thoughtwater');
  const empty = ctx.layerObj('thoughtempty');
  const size = capsule.scaleX;
  const p = ctx.player;
  // Beside her head, to the right; near the room's right side, to the left (mirrored).
  const left = p.x > 640;
  const x = left ? p.x - 60 - THOUGHT.w : p.x + 60;
  const y = Math.max(8, p.y - p.sprite.displayHeight * 0.8 - THOUGHT.h - 68);
  (cloud as Phaser.GameObjects.Image).setFlipX(left);
  cloud.setPosition(x, y);
  // The mirrored cloud's middle lies a little further left.
  const inX = x + (left ? -22 : 0);
  capsule.setPosition(inX + THOUGHT_CAPSULE.x, y + THOUGHT_CAPSULE.y);
  for (const g of [water, empty]) g.setPosition(inX + THOUGHT_GLASS.x, y + THOUGHT_GLASS.y);
  ctx.face('player', left ? 'left' : 'right');
  await Promise.all([ctx.tween(cloud, { alpha: 1 }, 250), ctx.tween(capsule, { alpha: 1 }, 250)]);
  await kit(ctx, 'Hmm. A present from Grandpa: a magic capsule! "Just add water!"', 'Hm. Ein Geschenk von Opa: eine Zauberkapsel! „Einfach Wasser dazugeben!“');
  await Promise.all([
    (async () => {
      await Promise.all([ctx.tween(water, { alpha: 1 }, 300), ctx.tween(capsule, { y: y + 4, scale: size / 2, x: inX + THOUGHT_CAPSULE.x + 21 }, 400)]);
      await ctx.wait(700);
      await ctx.tween(capsule, { y: y + 62, ease: 'Quad.easeIn' }, 450);
      ctx.sfx('pickup');
      await ctx.tween(capsule, { alpha: 0 }, 700);
      await ctx.wait(2600);
      await Promise.all([ctx.tween(water, { alpha: 0 }, 400), ctx.tween(empty, { alpha: 1 }, 400)]);
    })(),
    kit(ctx, 'Last night I put it in my glass of water. And now the glass is empty!', 'Gestern Abend habe ich sie in mein Glas Wasser gelegt. Und jetzt ist das Glas leer!'),
  ]);
  await Promise.all([ctx.tween(cloud, { alpha: 0 }, 250), ctx.tween(empty, { alpha: 0 }, 250)]);
  for (const o of [cloud, capsule, water, empty]) o.setAlpha(0);
  capsule.setScale(size);
}

/** The opening after the player's turn. */
async function introRest(ctx: ScriptContext): Promise<void> {
  await thinkOfCapsule(ctx);
  ctx.face('player', 'down');
  await kit(ctx, 'And there are small wet footprints on my carpet…', 'Und auf meinem Teppich sind kleine nasse Fußspuren …');
  await ctx.wait(500);
  await shelfPeanutSays(ctx, t('toot!', 'töröö!'), 'flap');
  ctx.face('player', 'right');
  await kit(ctx, "What's that noise?", 'Was ist das für ein Geräusch?');
  await ctx.say('grandmavoice', t("KIT! It's late! Come down for breakfast!", 'KIT! Es ist spät! Komm runter zum Frühstück!'));
}

/** A click in the turn on what the rest is about (the glass, its box, the
 *  sixth elephant) plays the rest itself. True if it played. */
async function introFirst(ctx: ScriptContext): Promise<boolean> {
  if (!introRestDue(ctx.state)) return false;
  closeTurn(ctx, INTRO_TURN);
  return ctx.once('introGlass', introRest);
}

// ---- B1: find Peanut --------------------------------------------------------------------------

/** Easy mode: on the first look at the carpet or the shelf. */
async function countHint(ctx: ScriptContext): Promise<void> {
  if (!ctx.easyMode || ctx.flag('peanutFound')) return;
  if (!(await ctx.once('bedroomCountHint'))) return;
  await kit(ctx, "I've got five elephants. Let's count them on the shelf!", 'Ich habe fünf Elefanten. Lass sie uns im Regal zählen!');
}

async function meetPeanut(ctx: ScriptContext): Promise<void> {
  if (await introFirst(ctx)) return;
  // B2 came first: the big toot came from the shelf.
  if (ctx.flag('tootSeen')) {
    await kit(ctx, "You don't like the mouse, right?", 'Du magst die Maus nicht, oder?');
    await shelfPeanutSays(ctx, TOOT_SMALL, 'blink');
  }
  await kit(ctx, "A real elephant! From Grandpa's capsule! It IS magic!", 'Ein echter Elefant! Aus Opas Kapsel! Das IST eine Zauberkapsel!');
  await ctx.dialog('peanutMeet');
}

/** End of `peanutMeet`: Peanut hops from the shelf into Kit's hair. The hop
 *  is the shelf Peanut's picture on a FRONT layer, so he lands on top of
 *  Kit's head rather than behind it. */
async function hopIntoHair(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('peanutFound');
  await ctx.repaint(); // the shelf Peanut and the footprints go
  ctx.face('player', 'down');
  const p = ctx.player;
  const hop = ctx.layerObj('hop') as Phaser.GameObjects.Sprite;
  // The hop sprite is positioned by Peanut's feet; it lands where `peanutonkit`
  // draws him in Kit's curls, and shrinks to that drawing's size on the way.
  hop.setOrigin(0.5, PEANUT_FEET).setPosition(BR.peanut.x, BR.peanut.y).setScale(1).setVisible(true);
  const to = { x: p.x, y: p.y - p.sprite.displayHeight * (1 - KIT_SEAT), scale: ONKIT_SIZE * p.sprite.scale };
  ctx.sfx('pickup');
  await ctx.tween(hop, { x: (BR.peanut.x + to.x) / 2, y: Math.min(BR.peanut.y, to.y) - 36, scale: (1 + to.scale) / 2, ease: 'Quad.easeOut' }, 300);
  await ctx.tween(hop, { x: to.x, y: to.y, scale: to.scale, ease: 'Quad.easeIn' }, 300);
  hop.setVisible(false);
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
  ctx.addItem('peanut');
  await kit(ctx, "Let's go, Peanut!", "Los geht's, Peanut!");
  ctx.place('peanutonkit', OFF, p.y);
}

const peanutMeet: DialogDef = {
  id: 'peanutMeet',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: t("Hello! What's your name?", 'Hallo! Wie heißt du?'),
          once: true,
          script: async (ctx) => {
            await shelfPeanutSays(ctx, t('Toot.', 'Töröö.'));
            await kit(ctx, "Toot? That's a funny name.", 'Töröö? Das ist ein lustiger Name.');
          },
        },
        {
          text: t('Where are you from?', 'Woher kommst du?'),
          once: true,
          script: async (ctx) => {
            await shelfPeanutSays(ctx, t('Toot.', 'Töröö.'), 'blink');
            await kit(ctx, "Grandpa is in India. So you're from India!", 'Opa ist in Indien. Also kommst du aus Indien!');
          },
        },
        {
          text: t('How old are you?', 'Wie alt bist du?'),
          once: true,
          script: async (ctx) => {
            await shelfPeanutSays(ctx, t('Toot.', 'Töröö.'));
            await kit(ctx, "You're new. One day old!", 'Du bist neu. Einen Tag alt!');
          },
        },
        {
          text: t('I like elephants. Do you like me?', 'Ich mag Elefanten. Magst du mich?'),
          once: true,
          script: async (ctx) => {
            await shelfPeanutSays(ctx, TOOT);
            await kit(ctx, 'I like you too!', 'Ich mag dich auch!');
          },
        },
        {
          text: t("You're very small. Like a peanut! Your name is Peanut. OK?", 'Du bist sehr klein. Wie eine Erdnuss! Du heißt Peanut. OK?'),
          end: true,
          script: async (ctx) => {
            await shelfPeanutSays(ctx, t('Toot toot!', 'Töröö töröö!'));
            await hopIntoHair(ctx);
          },
        },
      ],
    },
  },
};

// ---- B2: the tie from the mouse ---------------------------------------------------------------

async function lookUnderBed(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('chocolateTaken')) {
    await kit(ctx, "It's dark under the bed. I can see a shoe, a football… and chocolate!", 'Unter dem Bett ist es dunkel. Ich sehe einen Schuh, einen Fußball … und Schokolade!');
  } else {
    await kit(ctx, 'A shoe and a football. Only one shoe? Oh. The other one is on my foot.', 'Ein Schuh und ein Fußball. Nur ein Schuh? Ach so. Der andere ist an meinem Fuß.');
  }
}

async function takeChocolate(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('chocolateTaken')) {
    await kit(ctx, "A shoe and a football. I don't need them now.", 'Ein Schuh und ein Fußball. Die brauche ich jetzt nicht.');
    return;
  }
  ctx.setFlag('chocolateTaken');
  await ctx.repaint();
  ctx.addItem('chocolate');
  await kit(ctx, "Chocolate! It's old. From Christmas. But it's chocolate!", 'Schokolade! Sie ist alt. Von Weihnachten. Aber es ist Schokolade!');
}

async function lookHole(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('tieFound')) {
    await ctx.once('bedroomTieSeen');
    await kit(ctx, "A mouse hole. There's a red and yellow thing in it… My tie! The mouse has got my tie!", 'Ein Mauseloch. Da ist ein rot-gelbes Ding drin … Meine Krawatte! Die Maus hat meine Krawatte!');
    if (ctx.easyMode) {
      if (ctx.hasItem('chocolate')) await kit(ctx, 'Give the chocolate to the mouse!', 'Gib der Maus die Schokolade!');
      else if (ctx.flag('once:bedroomTug')) await kit(ctx, 'Mice like chocolate. Is there chocolate in my room?', 'Mäuse mögen Schokolade. Gibt es Schokolade in meinem Zimmer?');
    }
  } else if (mouseHome(ctx.state)) {
    await kit(ctx, 'The mouse is asleep in my chocolate paper. Cute.', 'Die Maus schläft in meinem Schokoladenpapier. Süß.');
  } else {
    await kit(ctx, "The mouse isn't in its hole. Where is it?", 'Die Maus ist nicht in ihrem Loch. Wo ist sie?');
  }
}

/** Pull the tie: a tug of war, and the mouse wins. */
async function tugTie(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('tieFound')) {
    if (mouseHome(ctx.state)) await kit(ctx, 'Shhh! The mouse is asleep.', 'Psst! Die Maus schläft.');
    else await kit(ctx, 'The hole is empty.', 'Das Loch ist leer.');
    return;
  }
  await ctx.once('bedroomTieSeen');
  await ctx.once('bedroomTug');
  const tie = ctx.layerObj('tie');
  const p = ctx.player.sprite;
  const home = { x: p.x, y: p.y };
  // Kit leans back and pulls: the tie comes out a bit, and a bit more…
  ctx.sfx('step');
  await Promise.all([ctx.tween(tie, { x: TIE_BOX.x + 7 }, 260), ctx.tween(p, { angle: 7 }, 260)]);
  await Promise.all([ctx.tween(tie, { x: TIE_BOX.x + 3 }, 140), ctx.tween(p, { angle: 3 }, 140)]);
  await Promise.all([ctx.tween(tie, { x: TIE_BOX.x + 10 }, 220), ctx.tween(p, { angle: 10 }, 220)]);
  // …then the mouse pulls back: the tie snaps into the hole, and Kit falls
  // over backwards — bump! — onto the floor, her feet towards the hole. (The
  // cast has no sitting pose: she tips over round her feet, which slide a bit
  // towards the viewer, and stays down for her line.)
  ctx.sfx('deny');
  await Promise.all([
    ctx.tween(tie, { x: TIE_BOX.x - 3 }, 110),
    ctx.tween(p, { x: home.x - 4, y: home.y + 10, angle: 62, ease: 'Quad.easeIn' }, 230),
  ]);
  ctx.sfx('step');
  ctx.shake(260, 0.008);
  await Promise.all([ctx.tween(tie, { x: TIE_BOX.x }, 120), ctx.tween(p, { angle: 54, ease: 'Quad.easeOut' }, 120)]);
  await ctx.tween(p, { angle: 62, ease: 'Bounce.easeOut' }, 220);
  await kit(ctx, "The mouse pulls back! It's a very strong mouse.", 'Die Maus zieht zurück! Das ist eine sehr starke Maus.');
  // Up again.
  await ctx.tween(p, { x: home.x, y: home.y, angle: 0, ease: 'Back.easeOut' }, 320);
  await mouseSqueak(ctx);
}

async function talkHole(ctx: ScriptContext): Promise<void> {
  await ambientDone();
  if (!ctx.flag('tieFound')) {
    await ctx.once('bedroomTieSeen');
    await kit(ctx, 'Hello, mouse! Can I have my tie, please?', 'Hallo, Maus! Kann ich bitte meine Krawatte haben?');
    await mouseSqueak(ctx);
  } else if (mouseHome(ctx.state)) {
    await kit(ctx, 'Thank you for my tie, mouse!', 'Danke für meine Krawatte, Maus!');
    await mouseSqueak(ctx);
  } else {
    await kit(ctx, 'Hello? Mouse? Where are you?', 'Hallo? Maus? Wo bist du?');
  }
}

/** Use/Give the chocolate to the mouse: the tie for the chocolate — and the toot. */
async function chocolateToMouse(ctx: ScriptContext): Promise<void> {
  await ambientDone();
  await kit(ctx, 'Here, mouse. Chocolate!', 'Hier, Maus. Schokolade!');
  ctx.removeItem('chocolate');
  ctx.place('mouse', MOUSE_AT.x, MOUSE_AT.y, 'right');
  await ctx.animate('mouse', 'peek');
  await ctx.say('mouse', SQUEAK);
  // It grabs the chocolate and lets go of the tie.
  ctx.setFlag('tieFound');
  await ctx.repaint();
  ctx.addItem('tie');
  await kit(ctx, 'My tie! Thank you, mouse!', 'Meine Krawatte! Danke, Maus!');
  // The mouse wraps itself up in the gold paper.
  await ctx.animate('mouse', 'wrapped');
  await ctx.wait(700);
  await bigToot(ctx);
  await restMouse(ctx);
}

/** Peanut sees the mouse and panics: TOOOOT! (from Kit's hair, or from the shelf). */
async function bigToot(ctx: ScriptContext): Promise<void> {
  const onKit = !!ctx.flag('peanutFound');
  const p = ctx.player;
  if (onKit) {
    ctx.face('player', 'down');
    ctx.place('peanutonkit', p.x, p.y + 1, 'down');
    await ctx.animate('peanutonkit', 'sniff', 900);
    await ctx.animate('peanutonkit', 'toot');
  } else {
    shelfLocked = true;
    const sp = shelfSprite(ctx);
    sp.stop();
    sp.setTexture('bedroom-peanut-3'); // trunk straight up
  }
  ctx.sfx('toot');
  ctx.shake(1000, 0.02);
  await ctx.say(onKit ? 'peanutonkit' : 'peanutvoice', TOOOOT);
  // Books fall off the shelf, the poster tilts, the lamp swings.
  ctx.setFlag('tootSeen');
  await ctx.repaint();
  const books = ctx.layerObj('books');
  books.setY(BOOKS_BOX.y - 34).setAlpha(0.4);
  await Promise.all([ctx.tween(books, { y: BOOKS_BOX.y, alpha: 1, ease: 'Bounce.easeOut' }, 650), swingLamp(ctx, true)]);
  if (onKit) {
    await ctx.animate('peanutonkit', null);
  } else {
    shelfSprite(ctx).play('bedroom-peanutshelf');
    shelfLocked = false;
  }
  // Kit has already taken her bag (no picture shows it): the frightened mouse
  // scurries over to her and vanishes — into the bag. Kit doesn't notice
  // (the bag wiggles in class).
  if (ctx.flag('bagTaken')) await mouseIntoBag(ctx);
  await ctx.say('dadvoice', t("Who's playing the trumpet up there?", 'Wer spielt denn da oben Trompete?'));
  if (onKit) {
    await kit(ctx, "Are you OK, Peanut? Wow. That's a big noise for a small elephant!", 'Alles in Ordnung, Peanut? Wow. Das ist ein großer Krach für einen kleinen Elefanten!');
    await ctx.say('peanutonkit', TOOT_SMALL);
    await kit(ctx, "Oh! You don't like mice!", 'Oh! Du magst keine Mäuse!');
    ctx.place('peanutonkit', OFF, p.y);
  } else {
    ctx.face('player', 'right');
    await kit(ctx, 'The noise is from the shelf!', 'Das Geräusch kommt aus dem Regal!');
  }
}

async function mouseIntoBag(ctx: ScriptContext): Promise<void> {
  const p = ctx.player;
  const m = ctx.actor('mouse');
  await ctx.animate('mouse', null);
  ctx.face('mouse', 'right');
  await ctx.tween(m.sprite, { x: p.x - 6, y: p.y - 3 }, 420);
  ctx.place('mouse', OFF, MOUSE_AT.y);
}

async function peanutAtHole(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('tootSeen')) {
    await kit(ctx, "No. Peanut doesn't like mice.", 'Nein. Peanut mag keine Mäuse.');
    return;
  }
  await kit(ctx, 'Peanut, can you get my tie?', 'Peanut, kannst du meine Krawatte holen?');
  await peanutOnKitSays(ctx, TOOT_SMALL, 'sniff');
  await kit(ctx, 'Hmm. No.', 'Hm. Nein.');
}

/** Chocolate offered to anybody but the mouse. */
async function chocolateElsewhere(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(ctx.flag('once:bedroomTieSeen') ? FOR_MOUSE : NOT_WANTED);
}

// ---- B3: the school bag behind the door -------------------------------------------------------

async function lookDoor(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('doorClosed')) {
    await ctx.playerSay(DOOR_CLOSED_NOW);
    return;
  }
  await kit(ctx, 'The door. The stairs go down to the kitchen.', 'Die Tür. Die Treppe geht runter in die Küche.');
  if (ctx.easyMode && !ctx.flag('bagTaken')) await kit(ctx, "Behind the door? The door is open. Let's close it!", 'Hinter der Tür? Die Tür ist offen. Lass sie uns zumachen!');
}

async function closeDoor(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('doorClosed')) {
    await kit(ctx, "It's closed.", 'Sie ist schon zu.');
    return;
  }
  ctx.sfx('open');
  ctx.setFlag('doorClosed');
  await ctx.repaint();
  ctx.shake(120, 0.003);
  if (!ctx.flag('bagTaken')) {
    if (bagCalled) await kit(ctx, 'Grandma says: "Your school bag is behind the door." … There it is!', 'Oma sagt: „Deine Schultasche ist hinter der Tür.“ … Da ist sie!');
    else await kit(ctx, "Oh! There's my school bag!", 'Oh! Da ist meine Schultasche!');
  } else {
    await ctx.playerSay(DOOR_CLOSED_NOW);
  }
}

/** The way out: gated until Peanut is found; a closed door opens first. */
async function leave(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('peanutFound')) {
    await kit(ctx, "Wait! There's a small animal in my room. Let's find it first!", 'Moment! In meinem Zimmer ist ein kleines Tier. Lass es uns zuerst finden!');
    return;
  }
  if (ctx.flag('doorClosed')) {
    ctx.setFlag('doorClosed', false);
    ctx.sfx('open');
    await ctx.repaint();
  }
  wandaFollows(ctx, 'kitchen', DOORWAY);
  await ctx.walkTo('player', DOORWAY.x, DOORWAY.y);
  await ctx.goToRoom('kitchen', 'stairs', { ownScene: true });
}

/** Coming up the stairs from the kitchen: Kit steps in through the doorway. */
async function upStairs(ctx: ScriptContext): Promise<void> {
  const p = ctx.player;
  const entry = room.entries.door;
  if (Math.abs(p.x - entry.x) > 2 || Math.abs(p.y - entry.y) > 2) return;
  ctx.place('player', DOORWAY.x, DOORWAY.y);
  await ctx.roomShown();
  await ctx.walkTo('player', entry.x, entry.y);
  ctx.face('player', 'left');
}

async function takeBag(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('bagTaken');
  await ctx.repaint();
  // While Kit is busy with the bag, the mouse slips out of its hole (it rides
  // along to school in the bag; spec: after tieFound && bagTaken the hole is empty).
  await restMouse(ctx);
  await kit(ctx, 'My school bag!', 'Meine Schultasche!');
  await kit(ctx, 'My pencil case is in it.', 'Mein Mäppchen ist drin.');
  // Last, so the room is complete even if the item could not be shown:
  // `pencilcase` is the canteen module's item.
  ctx.addItem('pencilcase');
}

// ---- small things ---------------------------------------------------------------------------

async function toggleLamp(ctx: ScriptContext): Promise<void> {
  const from = lampOn;
  const said = ctx.playerSay(from ? t('Off. On. Off.', 'Aus. An. Aus.') : t('On. Off. On.', 'An. Aus. An.'));
  for (const v of [!from, from, !from]) {
    lampOn = v;
    ctx.sfx('step');
    await ctx.repaint();
    await ctx.wait(380);
  }
  await said;
}

async function lookShelf(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('peanutFound')) {
    await kitWithPeanut(ctx, t('Five elephants. And one is in my hair.', 'Fünf Elefanten. Und einer ist in meinen Haaren.'));
    return;
  }
  await countHint(ctx);
  await kit(ctx, 'My shelf: books, a football and my elephants.', 'Mein Regal: Bücher, ein Fußball und meine Elefanten.');
  await kit(ctx, "One, two, three, four, five… six? I've only got FIVE elephants!", 'Eins, zwei, drei, vier, fünf … sechs? Ich habe nur FÜNF Elefanten!');
}

async function lookCarpet(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('peanutFound')) {
    await kit(ctx, 'My elephant carpet.', 'Mein Elefantenteppich.');
    return;
  }
  await kit(ctx, 'There are small wet footprints on my carpet. They go to the shelf!', 'Auf meinem Teppich sind kleine nasse Fußspuren. Sie führen zum Regal!');
  await countHint(ctx);
}

async function waterGlass(ctx: ScriptContext): Promise<void> {
  ctx.face('player', 'down');
  const p = ctx.player;
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
  await ctx.animate('peanutonkit', 'sniff', 900);
  ctx.place('peanutonkit', OFF, p.y);
  await kit(ctx, 'No! No more water!', 'Nein! Nicht noch mehr Wasser!');
}

/** Peanut meets the toy elephants. */
async function peanutAndToys(ctx: ScriptContext): Promise<void> {
  await kit(ctx, 'Look, Peanut! Your family!', 'Schau, Peanut! Deine Familie!');
  await peanutOnKitSays(ctx, t('Toot?', 'Töröö?'), 'sniff');
}

const pickToy: ScriptOrLine = async (ctx) => {
  if (ctx.flag('peanutFound')) await kitWithPeanut(ctx, NOT_TOYS_AFTER);
  else await ctx.playerSay(NOT_TOYS);
};

function toy(id: string, name: string, r: Rect, look: string, extra: Partial<HotspotDef['on']> = {}): HotspotDef {
  return at(id, name, r, SHELF_SPOT, 'up', {
    on: { lookat: look, pickup: pickToy, ...extra },
    onItem: { use: { peanut: peanutAndToys, chocolate: chocolateElsewhere }, give: { chocolate: chocolateElsewhere } },
  });
}

/** A rough ellipse as a polygon (the carpet). */
function ellipsePoly(cx: number, cy: number, rx: number, ry: number, n = 16): Vec2[] {
  return Array.from({ length: n }, (_, i) => P(cx + Math.cos((i / n) * Math.PI * 2) * rx, cy + Math.sin((i / n) * Math.PI * 2) * ry));
}

// ---- hotspots ---------------------------------------------------------------------------------

const HOTSPOTS: HotspotDef[] = [
  at('window', t('window', 'Fenster'), R(400, 52, 160, 162), P(430, 360), 'up', {
    on: {
      lookat: t("It's sunny. Pigeons come to my window.", 'Es ist sonnig. Tauben kommen an mein Fenster.'),
      open: t("Brr! No. It's cold.", 'Brr! Nein. Es ist kalt.'),
    },
  }),
  at('poster', t('poster', 'Poster'), R(294, 134, 90, 118), POSTER_SPOT, 'up', {
    on: { lookat: t('"ELEPHANTS ARE MY FAVOURITE ANIMALS." Yes, they are!', '„ELEFANTEN SIND MEINE LIEBLINGSTIERE.“ Ja, das sind sie!') },
  }),
  at('photo', t('photo', 'Foto'), R(584, 132, 62, 80), PHOTO_SPOT, 'up', {
    on: { lookat: t("This is my grandpa. He's always on holiday. Now he's in India.", 'Das ist mein Opa. Er ist immer im Urlaub. Jetzt ist er in Indien.') },
  }),
  at('bed', t('bed', 'Bett'), R(0, 278, 250, 82), BED_SPOT, 'up', {
    on: {
      lookat: t("My bed. Very messy. I sleep in my school uniform. It's faster!", 'Mein Bett. Sehr unordentlich. Ich schlafe in meiner Schuluniform. Das geht schneller!'),
      push: t("It's too heavy.", 'Das ist zu schwer.'),
      pickup: t('A bed? Ha!', 'Ein Bett? Ha!'),
      use: t("No! I'm late!", 'Nein! Ich bin spät dran!'),
    },
  }),
  at('underbed', t('under the bed', 'unter dem Bett'), R(12, 360, 218, 34), BED_SPOT, 'up', {
    on: { lookat: lookUnderBed, pickup: takeChocolate },
  }),
  at('mousehole', t('mouse hole', 'Mauseloch'), R(256, 304, 62, 42), HOLE_SPOT, 'left', {
    on: { lookat: lookHole, pull: tugTie, pickup: tugTie, talkto: talkHole },
    onItem: {
      use: { chocolate: chocolateToMouse, peanut: peanutAtHole },
      give: { chocolate: chocolateToMouse, peanut: peanutAtHole },
    },
  }),
  {
    id: 'carpet',
    name: t('carpet', 'Teppich'),
    polygon: ellipsePoly(BR.carpet.cx, BR.carpet.cy, BR.carpet.rx, BR.carpet.ry),
    // No walkTo: the carpet is in the middle of the floor, and a plain click
    // on it has to walk Kit to the spot clicked.
    on: { lookat: lookCarpet, pull: t('Nothing under the carpet.', 'Nichts unter dem Teppich.') },
  },
  {
    id: 'floorbooks',
    name: t('books', 'Bücher'),
    rect: R(606, 338, 190, 44),
    // On the floor where Kit walks: no walkTo, like the carpet.
    visible: (s) => flag(s, 'tootSeen'),
    on: { lookat: t('My books are on the floor now. What a big toot!', 'Meine Bücher liegen jetzt auf dem Boden. Was für ein lautes Töröö!'), pickup: NO_BOOKS },
  },
  at('desk', t('desk', 'Schreibtisch'), R(360, 292, 244, 62), DESK_R, 'up', {
    on: { lookat: t('My desk. My homework is on it.', 'Mein Schreibtisch. Meine Hausaufgabe liegt darauf.') },
  }),
  {
    id: 'lamp',
    name: t('lamp', 'Lampe'),
    // The elephant and its shade, but not the poster's corner above its back.
    polygon: [P(362, 252), P(400, 252), P(402, 234), P(432, 236), P(432, 304), P(362, 304)],
    walkTo: DESK_L,
    facing: 'up',
    on: {
      lookat: async (ctx) => {
        await kit(ctx, 'My elephant lamp. I love it.', 'Meine Elefantenlampe. Ich liebe sie.');
        if (ctx.flag('tootSeen')) await kit(ctx, "It's still moving!", 'Sie wackelt immer noch!');
      },
      use: toggleLamp,
      push: toggleLamp,
    },
  },
  at('glass', t('glass', 'Glas'), R(420, 266, 24, 38), DESK_L, 'up', {
    on: {
      lookat: async (ctx) => {
        if (await introFirst(ctx)) return;
        await kit(ctx, "Last night I put Grandpa's capsule in my glass of water. Now the glass is empty!", 'Gestern Abend habe ich Opas Kapsel in mein Glas Wasser gelegt. Jetzt ist das Glas leer!');
      },
      pickup: t("It's empty. I don't need it.", 'Es ist leer. Ich brauche es nicht.'),
    },
    onItem: { use: { peanut: waterGlass }, give: { peanut: waterGlass } },
  }),
  at('box', t('box', 'Schachtel'), R(444, 250, 64, 54), DESK_L, 'up', {
    on: {
      lookat: async (ctx) => {
        if (await introFirst(ctx)) return;
        await kit(ctx, `GROW-A-PET. "One magic capsule. Just add water. Don't add MORE water!"`, 'GROW-A-PET. „Eine Zauberkapsel. Einfach Wasser dazugeben. Gib nicht MEHR Wasser dazu!“');
      },
      open: t("It's empty.", 'Sie ist leer.'),
      pickup: t("It's empty.", 'Sie ist leer.'),
    },
  }),
  at('postcard', t('postcard', 'Postkarte'), R(500, 268, 38, 36), DESK_R, 'up', {
    on: {
      lookat: async (ctx) => {
        await kit(ctx, `From Grandpa: "Hello from India! Here's a present for you: a magic capsule!`, 'Von Opa: „Hallo aus Indien! Hier ist ein Geschenk für dich: eine Zauberkapsel!');
        await kit(ctx, 'Put it in a glass of water. Only a little bit of water! Love, Grandpa."', 'Leg sie in ein Glas Wasser. Nur ein kleines bisschen Wasser! Liebe Grüße, Opa.“');
      },
      pickup: t("It's from Grandpa. It stays on my desk.", 'Sie ist von Opa. Sie bleibt auf meinem Schreibtisch.'),
    },
  }),
  at('homework', t('homework', 'Hausaufgabe'), R(536, 290, 44, 24), DESK_R, 'up', {
    on: {
      lookat: async (ctx) => {
        if (!ctx.flag('peanutFound')) {
          await kit(ctx, `English homework: "My favourite animal. Talk in class. Bring a photo." I haven't got a photo!`, 'Englisch-Hausaufgabe: „Mein Lieblingstier. Erzähl in der Klasse davon. Bring ein Foto mit.“ Ich habe kein Foto!');
        } else {
          await kit(ctx, "No photo… but I've got a REAL elephant!", 'Kein Foto … aber ich habe einen ECHTEN Elefanten!');
        }
      },
      pickup: t("It's my talk. It's in my head now.", 'Das ist mein Vortrag. Den habe ich jetzt im Kopf.'),
    },
  }),
  at('clock', t('clock', 'Uhr'), R(566, 258, 40, 46), DESK_R, 'up', {
    on: { lookat: LATE_LINE, pickup: t("No, thank you. It's noisy.", 'Nein, danke. Sie ist laut.') },
  }),
  at('chair', t('chair', 'Stuhl'), R(444, 302, 80, 86), CHAIR_SPOT, 'right', {
    on: {
      lookat: t('My chair.', 'Mein Stuhl.'),
      use: t("No time to sit down. I'm late!", 'Keine Zeit zum Hinsetzen. Ich bin spät dran!'),
    },
  }),
  at('shelf', t('shelf', 'Regal'), R(632, 106, 166, 232), SHELF_SPOT, 'up', {
    on: { lookat: lookShelf },
  }),
  at('books', t('books', 'Bücher'), R(648, 120, 136, 38), SHELF_SPOT, 'up', {
    on: { lookat: t('Ten books about elephants. One book about football.', 'Zehn Bücher über Elefanten. Ein Buch über Fußball.'), pickup: NO_BOOKS },
  }),
  at('football', t('football', 'Fußball'), R(682, 188, 42, 40), SHELF_SPOT, 'up', {
    on: { lookat: t('My football.', 'Mein Fußball.'), pickup: t('Not today. Today is school.', 'Heute nicht. Heute ist Schule.') },
  }),
  toy('toy1', t('wooden elephant', 'Holzelefant'), R(TOYS[0] - 14, 276, 26, 26), t('A wooden elephant. From Grandpa.', 'Ein Holzelefant. Von Opa.')),
  toy('toy2', t('pink elephant', 'rosa Elefant'), R(TOYS[1] - 10, 276, 22, 26), t('A pink elephant. From the zoo.', 'Ein rosa Elefant. Aus dem Zoo.')),
  toy('toy3', t('elephant with a hat', 'Elefant mit Hut'), R(TOYS[2] - 10, 270, 22, 32), t('A plastic elephant with a hat. Very funny.', 'Ein Plastikelefant mit Hut. Sehr lustig.')),
  toy('toy4', t('Mr Wobble', 'Herr Wobble'), R(TOYS[3] - 13, 262, 31, 40), t('A big soft elephant. His name is Mr Wobble.', 'Ein großer weicher Elefant. Er heißt Herr Wobble.'), {
    talkto: t('Hi, Mr Wobble!', 'Hallo, Herr Wobble!'),
  }),
  toy('toy5', t('blue elephant', 'blauer Elefant'), R(TOYS[4] - 10, 279, 20, 24), t("A small blue elephant. It's a rubber!", 'Ein kleiner blauer Elefant. Das ist ein Radiergummi!')),
  at('greyelephant', t('small grey elephant', 'kleiner grauer Elefant'), R(758, 266, 28, 36), PEANUT_SPOT, 'right', {
    visible: (s) => !flag(s, 'peanutFound'),
    on: {
      lookat: t("A small grey elephant. It's… breathing! And it's wet!", 'Ein kleiner grauer Elefant. Er … atmet! Und er ist nass!'),
      pickup: meetPeanut,
      talkto: meetPeanut,
    },
    onItem: { use: { chocolate: chocolateElsewhere }, give: { chocolate: chocolateElsewhere } },
  }),
  at('cupboard', t('cupboard', 'Schrank'), R(794, 196, 58, 142), CUPBOARD_SPOT, 'up', {
    on: {
      lookat: t('My cupboard.', 'Mein Schrank.'),
      open: t('My clothes: a uniform, a uniform and… another uniform.', 'Meine Kleider: eine Uniform, eine Uniform und … noch eine Uniform.'),
      close: t('OK.', 'OK.'),
    },
  }),
  at('door', t('door', 'Tür'), R(852, 204, 48, 150), DOOR_SPOT, 'right', {
    defaultVerb: 'use',
    on: { lookat: lookDoor, close: closeDoor, use: leave, open: leave },
  }),
  at('doorleaf', t('door', 'Tür'), R(900, 200, 58, 170), DOOR_SPOT, 'right', {
    visible: (s) => !flag(s, 'doorClosed'),
    defaultVerb: 'use',
    on: { lookat: lookDoor, close: closeDoor, use: leave, open: leave },
  }),
  at('schoolbag', t('school bag', 'Schultasche'), R(902, 264, 48, 62), BAG_SPOT, 'right', {
    visible: (s) => flag(s, 'doorClosed') && !flag(s, 'bagTaken'),
    on: {
      lookat: t("My school bag! It's behind the door.", 'Meine Schultasche! Sie ist hinter der Tür.'),
      pickup: takeBag,
      use: takeBag,
    },
  }),
];

// ---- chapter 2: the hatch to the old attic (spec §2.6; steps B1–B2) -----------------------------
// 9:45, the same day. Kit and Wanda (Number Seven on her head) come up for
// Grandpa's SMALL-AGAIN capsule: it is in the old attic, behind the hatch in
// the right ceiling slope. B1: the cord is too high — hook the ring with Mrs
// Twigg's pointer (`hatchHooked`: the hatch opens a crack and sticks, the
// pointer stuck in its ring). B2: Dad's high note (phone, or "DAD!" through
// the door) shakes it loose: `highNote` in c2.ts sets `hatchOpen` and gives
// the pointer back, and `c2Hooks.hatchDrops` below stages the drop. The
// folding ladder goes up to the attic. Everything here is gated by
// `c2Started`, except the hatch itself: chapter 1 draws it too and gives it
// two Look-only lines.

const c2 = (s: GameState) => flag(s, 'c2Started');
/** B1 done, B2 not yet: the hatch is open a crack and stuck. */
const hatchStuck = (s: GameState) => flag(s, 'hatchHooked') && !flag(s, 'hatchOpen');
const hatchState = (s: GameState): HatchState => (flag(s, 'hatchOpen') ? 'open' : flag(s, 'hatchHooked') ? 'cracked' : 'shut');

/** Under the hatch's ring, where Kit reaches up (B1); the ladder's foot;
 *  how high she climbs before she is gone (feet y); the ladder's occluder
 *  baseline. */
const UNDER_HATCH = P(798, 404);
const LADDER_FOOT = P(806, 362);
/** The ladder leans: its top (Kit's head is through the hatch there) and foot. */
const LADDER: Ladder = { foot: LADDER_FOOT, top: P(792, 100) };
const LADDER_DEPTH = 352;
/** Feet above this are on its rungs (the floor behind its foot begins lower). */
const LADDER_CLEAR_Y = 343;
/** The ladder's depth while Kit is on it: she climbs on its front side. */
const LADDER_CLIMB_DEPTH = 90;
/** Dad in chapter 2: in the shower downstairs. His voice stands low in the
 *  middle of the room, below the floor's front edge: his lines show low over
 *  the carpet, as if from downstairs — not on Kit's head at the door (where
 *  her own lines show), nor at the hatch up at the top right. */
const DAD_C2 = P(480, 560);
/** Where Wanda steps to when Kit goes under the hatch: her door spot
 *  (790, 412) is right in front of the hatch and the ladder's foot. */
const WANDA_ASIDE = P(700, 414);
/** Where Kit stands to look at the hatch, its cord or the ladder: right of
 *  Wanda at her door spot, not in her. What needs Kit right under the hatch
 *  (a hop, the pointer, the climb) walks her on with `stepUnder`. */
const BY_HATCH = P(866, 404);

/** Wanda makes room under the hatch (staging: she is placed per entry). */
async function wandaAside(ctx: ScriptContext): Promise<void> {
  if (!c2(ctx.state)) return; // chapter 1 has no Wanda here
  const w = ctx.actor('wanda');
  if (Math.abs(w.x - UNDER_HATCH.x) > 70 || w.y < 380) return; // not there, or out of the way
  await ctx.walkTo('wanda', WANDA_ASIDE.x, WANDA_ASIDE.y);
  ctx.face('wanda', 'right');
}

/** Kit steps from BY_HATCH to `to` (under the hatch, the ladder's foot) as
 *  Wanda makes room: both walk left, so Kit never stands in her. */
async function stepUnder(ctx: ScriptContext, to: Vec2): Promise<void> {
  await Promise.all([wandaAside(ctx), ctx.walkTo('player', to.x, to.y)]);
  ctx.face('player', 'up');
}

const LA_LA = t('La la la…', 'La la la …');
const STUCK = t("Hnnng! It's stuck. Very stuck.", 'Hnnng! Sie klemmt. Und wie.');
const TOO_HIGH = t("I can't reach it. It's too high!", 'Ich komme nicht dran. Sie ist zu hoch!');
const TOO_SHORT = t('Too short.', 'Zu kurz.');
const NOT_NOW = t('Not now. Peanut first!', 'Nicht jetzt. Zuerst Peanut!');

/** Run a hotspot reaction: a line Kit says, or a script. */
const run = (ctx: ScriptContext, s: ScriptOrLine) => (typeof s === 'string' ? ctx.playerSay(s) : s(ctx));

/** "Don't…" — the house rules, B1's wrong tries (spec §4.2 B1). */
const MUMS_RULE = t("My chair has got wheels. Mum's rule: Don't stand on chairs with wheels!", 'Mein Stuhl hat Rollen. Mamas Regel: Nicht auf Stühle mit Rollen stellen!');
const GRANDMAS_RULE = t("Climb the shelf? Grandma's rule: Don't climb the shelf!", 'Aufs Regal klettern? Omas Regel: Nicht aufs Regal klettern!');
const DADS_RULE = t("Kick the football at the cord? Dad's rule: Don't play football in the house!", 'Den Fußball an die Schnur schießen? Papas Regel: Kein Fußball im Haus!');
const kickBall: ScriptOrLine = async (ctx) => run(ctx, ctx.flag('hatchOpen') ? NOT_NOW : DADS_RULE);
const TOY_C2 = t("That's a toy. The real one is in the canal!", 'Das ist ein Spielzeug. Der echte ist im Kanal!');

/** Chapter-2 reactions over chapter-1 hotspots (spec §2.6 table): while
 *  `c2Started`, a verb listed here answers instead of the chapter-1
 *  reaction (or the engine's default line). Chapter 1 sees no difference. */
const C2_VERBS: Record<string, Partial<Record<VerbId, ScriptOrLine>>> = {
  window: { lookat: t('London. Somewhere out there is a very big elephant.', 'London. Irgendwo da draußen ist ein sehr großer Elefant.') },
  bed: { use: t('No time for bed. Peanut is in the canal!', 'Keine Zeit fürs Bett. Peanut ist im Kanal!') },
  mousehole: {
    lookat: async (ctx) => {
      await kit(ctx, "The mouse hole. Number Seven's old home!", 'Das Mauseloch. Das alte Zuhause von Nummer Sieben!');
      // Once: it plants the mice in the attic (chapter 3: only once Wanda is here).
      if (ctx.flag('c3Started') && !ctx.flag('c3WandaHere')) return;
      await ctx.once('mouseholeWanda', async () => {
        await ctx.say('wanda', t('Is this his home?', 'Ist das sein Zuhause?'));
        await kit(ctx, 'Yes. But at night I hear mice up there. Over my head.', 'Ja. Aber nachts höre ich da oben Mäuse. Über meinem Kopf.');
      });
    },
    talkto: t("Hello? … Nobody's home. Number Seven lives with Wanda now.", 'Hallo? … Keiner zu Hause. Nummer Sieben wohnt jetzt bei Wanda.'),
  },
  floorbooks: { use: NOT_NOW, pickup: NOT_NOW },
  books: { use: NOT_NOW, pickup: NOT_NOW },
  glass: { lookat: t('An empty glass. Good.', 'Ein leeres Glas. Gut so.') },
  box: { lookat: t(`"GROW-A-PET. Just add water." Yes, yes. And DON'T add MORE water!`, '„GROW-A-PET. Einfach Wasser dazugeben.“ Ja, ja. Und gib NICHT MEHR Wasser dazu!') },
  clock: {
    lookat: async (ctx) => {
      if (!ctx.flag('capsuleTraded')) await kit(ctx, 'Nine forty-five. No school, no talk… only a very big elephant.', 'Neun Uhr fünfundvierzig. Keine Schule, kein Vortrag … nur ein sehr großer Elefant.');
      else await kit(ctx, 'Eleven forty-five! Peanut is still in the canal!', 'Elf Uhr fünfundvierzig! Peanut ist immer noch im Kanal!');
    },
  },
  chair: { use: MUMS_RULE, push: MUMS_RULE, pull: MUMS_RULE },
  shelf: {
    lookat: t('Five elephants. And the real one is in the canal!', 'Fünf Elefanten. Und der echte ist im Kanal!'),
    use: GRANDMAS_RULE,
    push: GRANDMAS_RULE,
    pull: GRANDMAS_RULE,
  },
  football: { use: kickBall, pickup: kickBall },
  ...Object.fromEntries(['toy1', 'toy2', 'toy3', 'toy4', 'toy5'].map((id) => [id, { pickup: TOY_C2 }])),
  door: {
    lookat: t('My door. Downstairs to the kitchen.', 'Meine Tür. Runter in die Küche.'),
    talkto: async (ctx) => {
      await kit(ctx, 'DAD!', 'PAPA!');
      await talkToDad(ctx);
    },
  },
};
C2_VERBS.doorleaf = C2_VERBS.door;

/** A chapter-1 hotspot with its chapter-2 reactions (C2_VERBS) laid over. */
function withC2(hs: HotspotDef): HotspotDef {
  const verbs = C2_VERBS[hs.id];
  if (!verbs) return hs;
  const on: HotspotDef['on'] = { ...hs.on };
  for (const [verb, line] of Object.entries(verbs) as Array<[VerbId, ScriptOrLine]>) {
    const ch1 = hs.on?.[verb];
    on[verb] = async (ctx) => run(ctx, c2(ctx.state) ? line : (ch1 ?? engine.strings.defaultResponses[verb]));
  }
  return { ...hs, on };
}

// -- chapter 3: the transit (chapter3-spec.md §2.4) --

const NOT_NOW_PLANT = t('Not now. The plant first!', 'Nicht jetzt. Zuerst die Pflanze!');
const TOY_C3 = t("That's a toy. The real one is on my head!", 'Das ist ein Spielzeug. Der echte ist auf meinem Kopf!');
const DOOR_TALK_C3 = t('DAD! … No. Shhh. Mum is sleeping.', 'PAPA! … Nein. Pssst. Mama schläft.');
/** The plant's voice under the hatch (its lines pop up just below the hatch),
 *  and Mum's behind the door, in her room next door. */
const SPROUT_C3 = P(786, 200);
const MUM_C3 = P(900, 300);

/** Chapter-3 reactions over the chapter-1/2 ones (spec §2.4 table): while
 *  `c3Started`, a verb listed here answers instead. */
const C3_VERBS: Record<string, Partial<Record<VerbId, ScriptOrLine>>> = {
  bed: {
    lookat: t("My bed. Saturday… and I'm NOT in it.", 'Mein Bett. Samstag … und ich liege NICHT drin.'),
    use: t('Sleep? With that plant? Ha!', 'Schlafen? Mit dieser Pflanze? Ha!'),
  },
  hatch: { lookat: t("The hatch. The plant is up there. And it's STILL singing.", 'Die Dachluke. Da oben ist die Pflanze. Und sie singt IMMER NOCH.') },
  photo: { lookat: t("Grandpa. In India. He can't hear the plant. Lucky Grandpa.", "Opa. In Indien. Er kann die Pflanze nicht hören. Opa hat's gut!") },
  window: { lookat: t('London. And on our roof: a VERY big plant.', 'London. Und auf unserem Dach: eine SEHR große Pflanze.') },
  clock: { lookat: t('Half past seven. On a SATURDAY!', 'Halb acht. An einem SAMSTAG!') },
  shelf: { lookat: t('Five elephants. And the real one is on my head!', 'Fünf Elefanten. Und der echte ist auf meinem Kopf!') },
  ...Object.fromEntries(['toy1', 'toy2', 'toy3', 'toy4', 'toy5'].map((id) => [id, { pickup: TOY_C3 }])),
  floorbooks: { use: NOT_NOW_PLANT, pickup: NOT_NOW_PLANT },
  books: { use: NOT_NOW_PLANT, pickup: NOT_NOW_PLANT },
  football: { use: NOT_NOW_PLANT, pickup: NOT_NOW_PLANT },
  door: { talkto: DOOR_TALK_C3 },
  doorleaf: { talkto: DOOR_TALK_C3 },
};

/** A hotspot with its chapter-3 reactions (C3_VERBS) laid over the
 *  chapter-1/2 ones. Chapters 1 and 2 see no difference. */
function withC3(hs: HotspotDef): HotspotDef {
  const verbs = C3_VERBS[hs.id];
  if (!verbs) return hs;
  const on: HotspotDef['on'] = { ...hs.on };
  for (const [verb, line] of Object.entries(verbs) as Array<[VerbId, ScriptOrLine]>) {
    const before = hs.on?.[verb];
    on[verb] = async (ctx) => run(ctx, c3(ctx.state) ? line : (before ?? engine.strings.defaultResponses[verb]));
  }
  return { ...hs, on };
}

/** The shoot through the hatch (a new hotspot in chapter 3). */
const TENDRIL3_SPOT: HotspotDef = at('tendril3', t('singing plant', 'singende Pflanze'), R(732, 34, 46, 156), P(740, 380), 'up', {
  visible: c3,
  on: {
    lookat: t('The plant is in my room too. Good morning, plant.', 'Die Pflanze ist auch in meinem Zimmer. Guten Morgen, Pflanze.'),
    pull: t('No! The whole plant comes down. Into my room!', 'Nein! Dann kommt die ganze Pflanze runter. In mein Zimmer!'),
    // Quiet, please… and it sings louder.
    talkto: async (ctx) => {
      await ctx.playerSay(t('Shhh! Mum is sleeping!', 'Pssst! Mama schläft!'));
      await Promise.all([ctx.say('sprout', t('La la LAAAA!', 'La la LAAAA!')), swayTendril(ctx, 2)]);
    },
  },
});

/** The first chapter-3 visit (spec §2.4): Mum is asleep next door. */
async function c3FirstEntry(ctx: ScriptContext): Promise<void> {
  const p = ctx.player;
  ctx.face('player', 'down');
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
  await ctx.playerSay(t('Shhh, Peanut. Mum is sleeping. Next door.', 'Pssst, Peanut. Mama schläft. Nebenan.'));
  ctx.place('peanutonkit', OFF, 400);
  await Promise.all([ctx.say('sprout', t('La la LAAAA!', 'La la LAAAA!')), swayTendril(ctx, 2)]);
  ctx.face('player', 'right');
  ctx.place('mumvoice', MUM_C3.x, MUM_C3.y);
  await ctx.say('mumvoice', t('Mmmmf…', 'Mmmmpf …'));
  ctx.place('mumvoice', OFF, 400);
  ctx.face('player', 'down');
  await ctx.playerSay(t('… Sort of.', '… So halb.'));
}

/** The shoot sways round the hatch's edge (`n` swings). */
async function swayTendril(ctx: ScriptContext, n: number, opts = {}): Promise<void> {
  const o = ctx.layerObj('tendril3');
  for (let k = 0; k < n; k++) {
    await ctx.tween(o, { angle: 3, ease: 'Sine.easeInOut' }, 1000, opts);
    await ctx.tween(o, { angle: -3, ease: 'Sine.easeInOut' }, 1000, opts);
  }
}

// -- B1: the pointer and the cord --

/** Pull the cord (or the hatch): Kit hops — too high; once hooked, stuck. */
async function hopForCord(ctx: ScriptContext): Promise<void> {
  await stepUnder(ctx, UNDER_HATCH);
  const p = ctx.player.sprite;
  const y = p.y;
  ctx.sfx('step');
  const reach = ctx.animate('player', 'reach', 420);
  await ctx.tween(p, { y: y - 14, yoyo: true, ease: 'Quad.easeOut' }, 190);
  p.y = y;
  await reach;
  if (hatchStuck(ctx.state)) {
    await ctx.playerSay(STUCK);
    await easy(ctx, EASY.B2);
    return;
  }
  await kit(ctx, "Hup! … I can't reach it. It's too high!", 'Hopp! … Ich komme nicht dran. Sie ist zu hoch!');
  await easy(ctx, EASY.B1);
}

/** B1: the pointer hooks the ring — the hatch opens a crack and sticks. */
async function hookHatch(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('hatchOpen')) {
    await kit(ctx, 'The hatch is open. Up we go!', "Die Luke ist offen. Rauf geht's!");
    return;
  }
  await stepUnder(ctx, UNDER_HATCH);
  await ctx.animate('player', 'reach', 300);
  ctx.sfx('open');
  // The item and the flag together, before any line (Esc-safe).
  ctx.removeItem('pointer');
  ctx.setFlag('hatchHooked');
  await ctx.repaint();
  ctx.shake(160, 0.003);
  await kit(ctx, "It's open! … A little bit. It's stuck! And the pointer is stuck too!", 'Sie ist offen! … Ein bisschen. Sie klemmt! Und der Zeigestock steckt auch fest!');
}

/** Items on the cord: the pointer is B1, everything else is too short. */
const CORD_ITEMS: Record<string, ScriptOrLine> = {
  pointer: hookHatch,
  ...Object.fromEntries(['peanuts', 'peanut', 'goldball', 'fairylights', 'longlights', 'smallagain', 'peanutcapsule', 'numberseven'].map((id) => [id, TOO_SHORT])),
};

// -- B2: the high note shakes the hatch loose (staged for `highNote`) --

/** The dust puff round the hatch. */
async function puffDust(ctx: ScriptContext, alpha: number, ms: number, skippable = true): Promise<void> {
  const d = ctx.layerObj('hatchdust');
  const opts = { skippable };
  d.setPosition(HATCHDUST_BOX.x, HATCHDUST_BOX.y).setAlpha(0);
  await ctx.tween(d, { alpha }, 160, opts);
  await ctx.tween(d, { alpha: 0, y: HATCHDUST_BOX.y + 24, ease: 'Sine.easeOut' }, ms, opts);
  d.setPosition(HATCHDUST_BOX.x, HATCHDUST_BOX.y);
}

/** `c2Hooks.hatchDrops`: the hatch swings open, the ladder unfolds down to
 *  the floor, dust, and the lamp swings (`hatchOpen` and the pointer are
 *  already set by `highNote`). */
async function hatchDrop(ctx: ScriptContext): Promise<void> {
  await ctx.repaint();
  const lad = ctx.layerObj('ladder');
  lad.setScale(1, 0.12);
  await Promise.all([
    swingLamp(ctx, true),
    puffDust(ctx, 1, 1600),
    (async () => {
      await ctx.tween(lad, { scaleY: 1, ease: 'Bounce.easeOut' }, 900);
      ctx.sfx('step');
    })(),
  ]);
  lad.setScale(1);
}

/** Dad's cameo round the door frame, mouth moving while he sings. */
let dadPeeking = false;
async function dadPeekCameo(ctx: ScriptContext, show: boolean): Promise<void> {
  const shut = ctx.layerObj('dadpeek');
  const open = ctx.layerObj('dadpeektalk');
  if (!show) {
    dadPeeking = false;
    open.setAlpha(0);
    await ctx.tween(shut, { alpha: 0 }, 250);
    return;
  }
  if (ctx.flag('doorClosed')) return; // no peeking round a closed door
  await ctx.tween(shut, { alpha: 1 }, 300);
  dadPeeking = true;
  void (async () => {
    // Real time, not ctx.wait: a fast-forward must not spin this loop.
    for (let k = 0; dadPeeking && k < 60 && shut.active; k++) {
      open.setAlpha(k % 2 ? 0 : 1);
      await sleep(170);
    }
    if (open.active) open.setAlpha(0);
  })();
}

c2Hooks.hatchDrops = hatchDrop;
c2Hooks.dadPeek = dadPeekCameo;

/** Dad sings and the stuck hatch rattles (the c2 ambient's picture). */
async function rattleHatch(ctx: ScriptContext): Promise<void> {
  const h = ctx.layerObj('hatch');
  const puff = puffDust(ctx, 0.4, 1400, false);
  for (let k = 0; k < 6; k++) {
    await ctx.tween(h, { x: HATCH_BOX.x + 2 }, 60, NOSKIP);
    await ctx.tween(h, { x: HATCH_BOX.x - 2 }, 60, NOSKIP);
  }
  await ctx.tween(h, { x: HATCH_BOX.x }, 60, NOSKIP);
  await puff;
}

// -- the ladder --

/** Up the ladder to the attic: on its front side, then gone through the hatch. */
async function climbLadder(ctx: ScriptContext): Promise<void> {
  await stepUnder(ctx, LADDER_FOOT);
  wandaFollows(ctx, 'attic', LADDER_FOOT);
  ctx.sfx('step');
  await ladderUp(ctx, 'player', LADDER);
  await ctx.goToRoom('attic', 'hatch', { ownScene: true });
}

/** Whoever climbs the ladder is in front of it, whoever walks past its foot
 *  behind it — in every frame, since Wanda may still be on it when Kit is
 *  down (every room entry with the ladder). */
function watchLadder(ctx: ScriptContext): void {
  const lad = ctx.layerObj('ladder');
  const { events } = ctx.scene;
  const each = () => {
    if (!lad.active) return void events.off('postupdate', each);
    const climbing = ['player', 'wanda', SEVEN].some((id) => {
      const a = engine.roomScene.actors.get(id);
      return !!a && a.y < LADDER_CLEAR_Y && Math.abs(a.x - LADDER_FOOT.x) < 30;
    });
    lad.setDepth(climbing ? LADDER_CLIMB_DEPTH : LADDER_DEPTH);
  };
  events.on('postupdate', each);
}

/** Down the ladder from the attic (entry `ladder`; not after loading a save). */
async function downLadder(ctx: ScriptContext): Promise<void> {
  const e = room.entries.ladder;
  if (Math.hypot(ctx.player.x - e.x, ctx.player.y - e.y) > 4) return;
  await ladderDown(ctx, 'player', LADDER);
  await ctx.walkTo('player', e.x, e.y);
  ctx.face('player', 'down');
}

/** The ladder needs the open hatch. */
const upTheLadder: ScriptOrLine = async (ctx) => {
  if (!ctx.flag('hatchOpen')) return run(ctx, TOO_HIGH);
  await climbLadder(ctx);
};

// -- the hotspots and layers --

const C2_HOTSPOTS: HotspotDef[] = [
  // The hatch is in both chapters (chapter 1: Look-only lines, no puzzle).
  {
    id: 'hatch',
    name: t('hatch', 'Dachluke'),
    polygon: HATCH.map(([x, y]) => P(x, y)),
    walkTo: BY_HATCH,
    facing: 'up',
    on: {
      lookat: async (ctx) => {
        if (!c2(ctx.state)) return kit(ctx, "A hatch to the old attic. Grandpa's old things are up there.", 'Eine Luke zum alten Dachboden. Da oben sind Opas alte Sachen.');
        const st = hatchState(ctx.state);
        if (st === 'shut') await kit(ctx, 'A hatch! The old attic is up there.', 'Eine Dachluke! Da oben ist der alte Dachboden.');
        else if (st === 'cracked') await kit(ctx, "It's open a little bit. But it's stuck. And Mrs Twigg's pointer is in the ring!", 'Sie ist ein bisschen offen. Aber sie klemmt. Und Frau Twiggs Zeigestock steckt im Ring!');
        else await kit(ctx, 'The hatch is open. Up we go!', "Die Luke ist offen. Rauf geht's!");
      },
      ...Object.fromEntries(
        (['open', 'pull', 'push'] as const).map((verb) => [
          verb,
          async (ctx: ScriptContext) => {
            if (!c2(ctx.state)) return kit(ctx, "It's too high. And I've got school today!", 'Die ist zu hoch. Und ich hab heute Schule!');
            const st = hatchState(ctx.state);
            if (st === 'open') return climbLadder(ctx);
            if (st === 'cracked') return hopForCord(ctx);
            await ctx.playerSay(TOO_HIGH);
          },
        ]),
      ),
    },
    onItem: { use: { pointer: hookHatch } },
  },
  at('cord', t('cord', 'Schnur'), R(786, 56, 34, 82), BY_HATCH, 'up', {
    visible: (s) => c2(s) && !flag(s, 'hatchOpen'),
    on: {
      lookat: t("A cord with a wooden elephant on it. It opens the hatch. But it's too high for me.", 'Eine Schnur mit einem Holzelefanten dran. Damit geht die Luke auf. Aber sie ist zu hoch für mich.'),
      pull: hopForCord,
      pickup: hopForCord,
    },
    onItem: { use: CORD_ITEMS },
  }),
  at('ladder', t('ladder', 'Leiter'), R(776, 56, 64, 296), BY_HATCH, 'up', {
    visible: (s) => c2(s) && flag(s, 'hatchOpen'),
    defaultVerb: 'use',
    on: { lookat: t('The ladder to the old attic.', 'Die Leiter zum alten Dachboden.'), use: upTheLadder, open: upTheLadder },
  }),
  wandaHotspot(),
];

/** The chapter-2 layers (the hatch is drawn in chapter 1 too). */
function c2Layers(): LayerDef[] {
  return [
    { id: 'hatch', depth: Layer.BEHIND, ...HATCH_BOX, svg: (s) => hatch(hatchState(s)) },
    { id: 'cord', depth: Layer.BEHIND, ...CORD_BOX, svg: cord(), visible: (s) => c2(s) && !flag(s, 'hatchOpen') },
    // Dad round the door frame (B2's cameo, shown by the scene only).
    { id: 'dadpeek', depth: 300, ...DADPEEK_BOX, svg: dadPeek(false), alpha: 0 },
    { id: 'dadpeektalk', depth: 300, ...DADPEEK_BOX, svg: dadPeek(true), alpha: 0 },
    // The folding ladder: Kit walks behind its foot.
    { id: 'ladder', depth: LADDER_DEPTH, ...LADDER_BOX, svg: ladder(), visible: (s) => c2(s) && flag(s, 'hatchOpen') },
    { id: 'hatchdust', depth: Layer.FRONT, ...HATCHDUST_BOX, svg: hatchDust(), alpha: 0 },
    // Chapter 3: the plant's shoot through the open hatch (it stays in chapter 4); Saturday on the
    // calendar (chapter 4 is a Monday again: the backdrop's own).
    { id: 'tendril3', depth: Layer.BEHIND, ...TENDRIL3_BOX, svg: tendril3(), visible: c3 },
    { id: 'calendar3', depth: Layer.BEHIND, ...CALENDAR3_BOX, svg: calendar3(), visible: (s) => c3(s) && !c4(s) },
  ];
}

/** The alarm clock in chapter 2: 9:45, then 11:45 after the attic. */
const C2_CLOCK: LayerDef = {
  id: 'clockc2',
  depth: Layer.BEHIND,
  ...CLOCK_BOX,
  svg: (s) => (c3(s) ? clockC2(7, 30) : flag(s, 'capsuleTraded') ? clockC2(11, 45) : clockC2(9, 45)),
  visible: c2,
};

/** Entering in chapter 2: Dad by the door, Wanda on her spot, Kit down the ladder. */
async function c2Enter(ctx: ScriptContext): Promise<void> {
  ctx.place('dadvoice', DAD_C2.x, DAD_C2.y);
  watchLadder(ctx);
  placeWanda(ctx);
  await downLadder(ctx);
}

/** The first chapter-2 visit (spec §2.6). */
async function c2FirstEntry(ctx: ScriptContext): Promise<void> {
  await ctx.say('wanda', t('Look, Kit. A little door up there!', 'Schau, Kit. Da oben ist eine kleine Tür!'));
  await wordGag(ctx, 'wordHatch', t('What\'s "Dachluke" in English?', 'Was heißt „Dachluke“ auf Englisch?'), t('"Hatch"!', '„Hatch“!'));
  // The box from chapter 1 still stands on the desk.
  ctx.face('wanda', ctx.actor('wanda').x < DESK_L.x ? 'right' : 'left');
  await ctx.say('wanda', t('"GROW-A-PET"! Is that from the magic capsule?', '„GROW-A-PET“! Ist die von der Zauberkapsel?'));
  await kit(ctx, 'Yes. A bit of water and… POP! An elephant!', 'Ja. Ein bisschen Wasser und … PLOPP! Ein Elefant!');
  await kit(ctx, "The old attic is up there. Grandpa's things! But the hatch is very high.", 'Da oben ist der alte Dachboden. Opas Sachen! Aber die Luke ist sehr hoch.');
}

/** Dad sings, and the stuck hatch rattles (spec §2.6 "Dad's ambient"); the
 *  first time Kit notices it (a scene of its own: ambients set no flags). */
async function c2HatchAmbient(ctx: ScriptContext): Promise<void> {
  if (!hatchStuck(ctx.state) || ctx.busy) return;
  let sang = false;
  await callOut(ctx, 1500, 8000, async () => {
    if (!hatchStuck(ctx.state)) return;
    sang = true;
    await Promise.all([ctx.say('dadvoice', LA_LA), rattleHatch(ctx)]);
  });
  if (!sang || ctx.busy || ctx.flag('once:hatchShakes') || !hatchStuck(ctx.state) || ctx.state.currentRoom !== 'bedroom') return;
  await ctx.cutscene(async (c) => {
    await c.once('hatchShakes', async () => {
      await kit(c, "Dad's singing… and the hatch shakes a bit!", 'Papa singt … und die Luke wackelt ein bisschen!');
      await easy(c, EASY.B2);
    });
  });
}

// ---- chapter 4: Monday, four o'clock, rain (chapter4-spec.md §2.2, §6.1–§6.9) -------------------
// Grandpa comes home from India in a parcel, tiny (FLY-SMALL!), jumps off the
// desk and gets lost under the bed; Peanut hops down from Kit's hair and is
// playable from then on (the party), and Kit lays her elephant lamp on the
// floor so that he can see under there. Number Seven comes and goes through
// the mouse hole, the door and the hatch. Everything here is gated by
// `c4Started` (`c4(s)`): the room's getters hand out the chapter-4 layers,
// hotspots, actors, assets, music and ambients, and its `onEnter`/`onExit`
// hand over to `c4Enter`/`c4Exit` (c4.ts) right after `dropTurn()`. The
// room's own part of every entry (arrivals, layer resets, the turn `c4Jump`)
// is `c4Hooks.enter.bedroom`, below.

const c4s = (s: GameState | null | undefined): boolean => !!s && c4(s);
const on4 = (s: GameState, k: string): boolean => !!s.getFlag(k);
/** Grandpa is lost under the bed (S3 … S7). */
const grandpaLost = (s: GameState): boolean => on4(s, 'c4GrandpaLost') && !on4(s, 'c4GrandpaFound');
/** The elephant lamp still stands on the desk. */
const deskLamp = (s: GameState): boolean => !on4(s, 'c4Lamp') && !holds(s, 'lamp', KIT);

/** Tiny Grandpa stands in the open parcel (S2, the turn `c4Jump`). */
const grandpaInParcel = (s: GameState): boolean => on4(s, 'c4ParcelOpen') && !on4(s, 'c4GrandpaLost');

/** Spots (feet): the parcel; the parking spots of §2.2 (c4.ts's `C4_PARK`:
 *  Kit stands right of the chair, so her frame, headroom and all, leaves the
 *  desk lamp, the parcel, the gap and the mouse hole free); where Kit lays the
 *  lamp down; the floor lamp; the gap under the bed (the `underbed` entry),
 *  and the voice of who is under there; where Seven squeezes under the door
 *  leaf; the mouse hole's mouth; the mice's voice (its line sits right above
 *  the hole); the bed's duvet. */
const PARCEL_SPOT = P(520, 400);
const KIT_PARK = P(600, 440);
const PEANUT_PARK = P(330, 436);
const SEVEN_PARK = P(500, 436);
const LAMP_DOWN = P(300, 420);
const FLOOR_LAMP = P(236, 420);
const GAP = P(150, 420);
const GAP_VOICE = P(120, 384);
const UNDER_DOOR = P(926, 372);
const HOLE_MOUTH = P(284, 348);
const MICE_AT = P(287, 420);
const DUVET_SPOT = P(62, 326);
/** Peanut's voice in the duvet lump (D1 IN): its line sits above the lump. */
const LUMP_VOICE = P(64, 418);
/** S33: Seven walks into the floor lamp's cone; his shadow rises above the bed. */
const SHADOW_SPOT = P(180, 426);
/** The parcel's close-up (S2, S3): the camera. High enough that
 *  Grandpa's line and its German row fit in over his hat; Kit's curls stay in
 *  at the bottom. It holds during the turn `c4Jump`: until he has jumped,
 *  Kit's walks to a hotspot end inside `CLOSE_X` (the view less the edge
 *  `say4` keeps), so that neither she nor the camera leaves the picture. */
const CLOSE_UP = { zoom: 2.5, scrollX: 20, scrollY: 0 };
const CLOSE_X = { min: 360, max: 640 };

/** Chapter 4's lines in this room (spec §2.2, §5.5 D1, §6.2–§6.6, S17, S18, S21, S33). */
const L4 = {
  // the parcel
  PARCEL_LOOK: t('A parcel from India. "THIS WAY UP. AIR HOLES."', 'Ein Paket aus Indien. „DIESE SEITE OBEN. LUFTLÖCHER.“'),
  PARCEL_GRANDPA: t('Grandpa. In a box. With a deckchair.', 'Opa. In einer Kiste. Mit einem Liegestuhl.'),
  PARCEL_EMPTY: t('An empty box. Straw. And a tiny deckchair!', 'Eine leere Kiste. Stroh. Und ein winziger Liegestuhl!'),
  PARCEL_OPEN: t("It's open. And empty.", 'Es ist offen. Und leer.'),
  HELLO_PARCEL: t('Hello, parcel?', 'Hallo, Paket?'),
  MMMF: t('Mmmf!', 'Mmmf!'),
  SAYS_MMMF: t('The parcel says "Mmmf"!', 'Das Paket sagt „Mmmf“!'),
  LATER_BED: t('Later, Kit! First: the BED!', 'Später, Kit! Erst: das BETT!'),
  THIS_WAY_UP: t('No! "THIS WAY UP"!', 'Nein! „DIESE SEITE OBEN“!'),
  HEAVY_MMMF: t(`It's heavy. And it says "Mmmf".`, 'Es ist schwer. Und es sagt „Mmmf“.'),
  P_PARCEL: t('Toot! (A tiny chair! For a tiny Grandpa!)', 'Töröö! (Ein winziger Stuhl! Für einen winzigen Opa!)'),
  S_PARCEL: t('Squeak! (A box with holes! A mouse house!)', 'Piep! (Eine Kiste mit Löchern! Ein Mäusehaus!)'),
  // S2
  SURPRISE: t("SURPRISE! I'm your present!", 'ÜBERRASCHUNG! Ich bin dein Geschenk!'),
  GRANDPA_Q: t('… Grandpa?!', '… Opa?!'),
  HELLO_KRRR: t('Hello, Kit! Krrr… India… krrr…', 'Hallo, Kit! Krrr … Indien … krrr …'),
  NO_KRRR: t("Grandpa. You're HERE. No krrr.", 'Opa. Du bist HIER. Kein Krrr.'),
  SORRY_KRRR: t('Oh! Sorry! … krrr.', 'Oh! Entschuldigung! … krrr.'),
  BUT_SMALL: t("But you're… SMALL!", 'Aber du bist … KLEIN!'),
  FLY_SMALL: t('My new capsule: FLY-SMALL!', 'Meine neue Kapsel: FLIEG-KLEIN!'),
  FLY_FREE: t('Small people fly for FREE!', 'Kleine Leute fliegen UMSONST!'),
  // S3
  WHEEE: t('And now… the BED! Wheee!', 'Und jetzt … das BETT! Juhuuu!'),
  MY_PLAN: t("I'm OK! … All part of my plan!", "Mir geht's gut! … Alles nach Plan!"),
  MY_PHONE: t("My PHONE! … It's under the bed too.", 'Mein HANDY! … Es ist auch unter dem Bett.'),
  AT_BACK: t("Kit! I'm at the BACK! It's DARK!", 'Kit! Ich bin ganz HINTEN! Es ist DUNKEL!'),
  ARM_SHORT: t('My arm is too short…', 'Mein Arm ist zu kurz …'),
  // D1
  NOT_NOW_PARCEL: t('Not now, Peanut. First: the PARCEL!', 'Jetzt nicht, Peanut. Zuerst: das PAKET!'),
  CAN_YOU_HELP: t("Peanut, you're small. Can you help?", 'Peanut, du bist klein. Kannst du helfen?'),
  GO_ON: t('Peanut, go ON the bed!', 'Peanut, geh AUF das Bett!'),
  GO_IN: t('Peanut, go IN the bed!', 'Peanut, geh IN das Bett!'),
  GO_NEXT: t('Peanut, go NEXT TO the bed!', 'Peanut, geh NEBEN das Bett!'),
  GO_UNDER: t('Peanut, go UNDER the bed! Please?', 'Peanut, geh UNTER das Bett! Bitte?'),
  WAIT: t('Wait. Not now.', 'Warte. Nicht jetzt.'),
  TOOT3: t('Toot! Toot! Toot!', 'Töröö! Töröö! Töröö!'),
  NOT_ON: t("Not ON the bed! I'm not up there!", 'Nicht AUF das Bett! Da oben bin ich nicht!'),
  NOT_IN: t("Not IN the bed! It isn't bedtime!", 'Nicht IN das Bett! Es ist keine Schlafenszeit!'),
  NOT_NEXT: t('… OK. Not NEXT TO the bed.', '… Okay. Nicht NEBEN das Bett.'),
  // S4
  HELLO_NOW: t('Toot! (Hello! Now you can understand me!)', 'Töröö! (Hallo! Jetzt kannst du mich verstehen!)'),
  TOOT_TO_YOU: t('Toot to you too, Peanut.', 'Dir auch ein Töröö, Peanut.'),
  SHE_CANT: t("Toot. (SHE can't.)", 'Töröö. (SIE nicht.)'),
  // the lamp, S6
  LAMP_LOOK: t('My elephant lamp. Its cable is VERY long.', 'Meine Elefantenlampe. Ihr Kabel ist SEHR lang.'),
  LAMP_TAKE: t('My elephant lamp. Light for an elephant!', 'Meine Elefantenlampe. Licht für einen Elefanten!'),
  NOT_NOW_K: t('Not now. The parcel!', 'Jetzt nicht. Das Paket!'),
  LAMP_ON_OFF: t("On. Off. On. … But it isn't dark HERE!", 'An. Aus. An. … Aber HIER ist es gar nicht dunkel!'),
  P_LAMP: t('Toot! (An ELEPHANT lamp! Like me!)', 'Töröö! (Eine ELEFANTEN-Lampe! Wie ich!)'),
  S_LAMP: t('Squeak! (Warm light! Too high for a mouse bed.)', 'Piep! (Warmes Licht! Zu hoch für ein Mäusebett.)'),
  LIGHT_PEANUT: t('Light under the bed! Peanut, can you see?', 'Licht unter dem Bett! Peanut, kannst du was sehen?'),
  LIGHT_DUST: t('Light under the bed! Now I can see… dust.', 'Licht unter dem Bett! Jetzt sehe ich … Staub.'),
  COLOURS: t('Colours! Thank you, Kit!', 'Farben! Danke, Kit!'),
  FLOOR_LOOK: t('My lamp. On the floor. Light for Peanut!', 'Meine Lampe. Auf dem Boden. Licht für Peanut!'),
  FLOOR_TAKE: t('No. Peanut needs the light.', 'Nein. Peanut braucht das Licht.'),
  FLOOR_STAYS: t('It can stay there. Peanut likes it.', 'Sie kann da stehen bleiben. Peanut mag sie.'),
  P_FLOOR: t('Toot! (Light! Thank you, Kit!)', 'Töröö! (Licht! Danke, Kit!)'),
  S_FLOOR: t('Squeak. (A sun on the floor.)', 'Piep. (Eine Sonne auf dem Boden.)'),
  // the bed and under it
  BED_LOST: t('My bed. And Grandpa is UNDER it. Somewhere.', 'Mein Bett. Und Opa ist DRUNTER. Irgendwo.'),
  ARE_YOU_OK: t('Grandpa? Are you OK?', 'Opa? Alles in Ordnung?'),
  FINE_DARK: t("I'm fine! But it's DARK here!", "Mir geht's gut! Aber hier ist es DUNKEL!"),
  FINE_LIGHT: t("I'm fine! And now I can SEE! Thank you for the light!", "Mir geht's gut! Und jetzt SEHE ich was! Danke für das Licht!"),
  COME_OUT: t('Peanut! Grandpa! Come out to me!', 'Peanut! Opa! Kommt raus zu mir!'),
  OUT_TO_KIT: t('Peanut! Out to Kit! Go, go, go!', 'Peanut! Raus zu Kit! Los, los, los!'),
  BED_HEAVY: t("It's heavy. And Grandpa is under it!", 'Es ist schwer. Und Opa ist drunter!'),
  BED_HEAVY_1: t("It's heavy. I can't push it.", 'Es ist schwer. Ich kann es nicht schieben.'),
  P_BED: t("Toot. (Kit's bed. MY bed is her HAIR.)", 'Töröö. (Kits Bett. MEIN Bett sind ihre HAARE.)'),
  P_BED_PUSH: t('Toot! (Hnnng! … A bed is BIG.)', 'Töröö! (Hmmpf! … Ein Bett ist GROSS.)'),
  S_BED: t('Squeak! (A sock bed for BIG mice!)', 'Piep! (Ein Sockenbett für GROSSE Mäuse!)'),
  LOW_BATTERY: t('My phone has got a light! … Oh. Low battery. Of course.', 'Mein Handy hat ein Licht! … Oh. Akku fast leer. Natürlich.'),
  UNDER_LOOK: t('Under my bed. Dark and dusty.', 'Unter meinem Bett. Dunkel und staubig.'),
  UNDER_DARK: t("It's dark. Grandpa is at the BACK. My arm is too short.", 'Es ist dunkel. Opa ist ganz HINTEN. Mein Arm ist zu kurz.'),
  UNDER_LIGHT: t('Light under the bed. Good.', 'Licht unter dem Bett. Gut.'),
  ARM_TOO_SHORT: t("My arm is too short. And I'm too big.", 'Mein Arm ist zu kurz. Und ich bin zu groß.'),
  TOO_DUSTY: t("I'm too big. And it's DUSTY under there.", 'Ich bin zu groß. Und da unten ist es STAUBIG.'),
  P_UNDER_DARK: t('Toot? (Under the bed. Dark. Grandpa?)', 'Töröö? (Unter dem Bett. Dunkel. Opa?)'),
  P_UNDER_LIGHT: t('Toot! (Under the bed. Light now!)', 'Töröö! (Unter dem Bett. Jetzt hell!)'),
  S_UNDER: t('Squeak. (Dark. Dusty. Cosy!)', 'Piep. (Dunkel. Staubig. Gemütlich!)'),
  // the mouse hole, S17, S18, S21
  HOLE_LOOK: t('The mouse hole. Mice only.', 'Das Mauseloch. Nur für Mäuse.'),
  HOLE_NO_KIT: t("It's a mouse hole. I'm not a mouse.", 'Das ist ein Mauseloch. Ich bin keine Maus.'),
  HOLE_PEANUT: t("Peanut? In a MOUSE hole? He's afraid of mice!", 'Peanut? In ein MAUSEloch? Er hat Angst vor Mäusen!'),
  NOT_BLUE: t('Peanuts? Small… round… but not BLUE.', 'Erdnüsse? Klein … rund … aber nicht BLAU.'),
  HELLO_MICE: t('Hello, mice? … Nobody.', 'Hallo, Mäuse? … Keiner da.'),
  HELLO_MICE_LOUD: t('HELLO, MICE! … Nothing. A TOOT is louder.', 'HALLO, MÄUSE! … Nichts. Ein TÖRÖÖ ist lauter.'),
  WHY_MARBLE: t('Roll my marble into a mouse hole? Why?', 'Meine Murmel in ein Mauseloch rollen? Warum?'),
  FOR_COACH: t('For the coach! A blue ball!', 'Für den Trainer! Ein blauer Ball!'),
  P_HOLE: t('Toot?! (A mouse hole! MICE live there!)', 'Töröö?! (Ein Mauseloch! Da wohnen MÄUSE!)'),
  P_HOLE_NO: t('Toot?! (A MOUSE hole! No, no, no!)', 'Töröö?! (Ein MAUSEloch! Nein, nein, nein!)'),
  P_HOLE_NOTHING: t('Toot? (Hello, mice?) … (Nothing.)', 'Töröö? (Hallo, Mäuse?) … (Nichts.)'),
  P_HOLE_SHHH: t("Toot. (Shhh. They're playing.)", 'Töröö. (Pssst. Die spielen.)'),
  P_WHY_MARBLE: t('Toot? (Roll it IN? Why? … No.)', 'Töröö? (Sie REINrollen? Warum? … Nein.)'),
  S_HOLE: t('Squeak! (My old home! Mouse Town is in there.)', 'Piep! (Mein altes Zuhause! Da drin ist die Mäusestadt.)'),
  HELLO_MICE_P: t('Toot? (Hello, mice?)', 'Töröö? (Hallo, Mäuse?)'),
  GOAL_NO_YES: t('GOAL! … No! … YES! … NO!', 'TOR! … Nein! … DOCH! … NEIN!'),
  FOOTBALL_WALL: t('Toot? (Football? In the wall?)', 'Töröö? (Fußball? In der Wand?)'),
  NOT_GOING_IN: t("Toot. (Mice in there. I'm not going IN.)", 'Töröö. (Da drin sind Mäuse. Ich geh nicht REIN.)'),
  TOOT_IN: t('Toot! (But I can toot IN!)', 'Töröö! (Aber ich kann REINtröten!)'),
  REFEREE: t('The REFEREE!', 'Der SCHIEDSRICHTER!'),
  SORRY_REF: t('Sorry, referee!', 'Entschuldigung, Schiedsrichter!'),
  IM_REF: t("Toot! (I'm a referee! Seven, GO!)", 'Töröö! (Ich bin Schiedsrichter! Sieben, LOS!)'),
  QUICK: t('Toot! (Quick! Before a mouse comes!)', 'Töröö! (Schnell! Bevor eine Maus kommt!)'),
  BLUE_BALL: t('A BLUE BALL!', 'EIN BLAUER BALL!'),
  // S33
  GIANT: t('Squeak! (A GIANT MOUSE! … I am NOT afraid!)', 'Piep! (Eine RIESENMAUS! … Ich hab KEINE Angst!)'),
  BIT_AFRAID: t('Squeak! (… I am a BIT afraid.)', 'Piep! (… Ich hab ein BISSCHEN Angst.)'),
  THATS_ME: t("Squeak! (… Oh. That's me.)", 'Piep! (… Ach. Das bin ich.)'),
  NEVER_AFRAID: t('Toot. (… Afraid? ME? Never.)', 'Töröö. (… Angst? ICH? Nie.)'),
  // the stairs, the window, the door, the ladder, the shelf, the plant, the clock
  STAIRS: t('Toot, toot, toot… (Seventeen stairs! Phew!)', 'Töröö, töröö, töröö … (Siebzehn Stufen! Puh!)'),
  WINDOW: t("Rain. And… the plant! It's growing DOWN the house!", 'Regen. Und … die Pflanze! Sie wächst am Haus RUNTER!'),
  WINDOW_OPEN: t('No! Then the rain comes in. A HUNDRED drops!', 'Nein! Dann kommt der Regen rein. HUNDERT Tropfen!'),
  S_WINDOW: t('Squeak. (Rain. Mice HATE rain.)', 'Piep. (Regen. Mäuse HASSEN Regen.)'),
  P_DOOR: t('Toot. (A door. A BIG door.)', 'Töröö. (Eine Tür. Eine GROSSE Tür.)'),
  S_DOOR: t('Squeak. (I can go UNDER it!)', 'Piep. (Ich kann DRUNTER durch!)'),
  S_DOOR_OPEN: t("Squeak. (I can't open it. I go UNDER it!)", 'Piep. (Ich kann sie nicht öffnen. Ich geh DRUNTER durch!)'),
  P_LADDER: t("Toot. (Ladders? I'm ONE WEEK old!)", 'Töröö. (Leitern? Ich bin EINE WOCHE alt!)'),
  P_SHELF: t("Toot! (My friends! … They don't talk.)", 'Töröö! (Meine Freunde! … Sie reden nicht.)'),
  P_SHELF_TALK: t('Toot? … (Still nothing.)', 'Töröö? … (Immer noch nichts.)'),
  S_SHELF: t('Squeak. (Plastic elephants. Peanut is REAL.)', 'Piep. (Plastikelefanten. Peanut ist ECHT.)'),
  PLANT: t('The plant. Asleep. Shhh!', 'Die Pflanze. Sie schläft. Pssst!'),
  P_PLANT: t('Toot. (The plant. It snores. Like Kit!)', 'Töröö. (Die Pflanze. Sie schnarcht. Wie Kit!)'),
  S_PLANT: t('Squeak. (A big green thing. Snoring.)', 'Piep. (Ein großes grünes Ding. Es schnarcht.)'),
  CLOCK: t("Four o'clock. Monday.", 'Vier Uhr. Montag.'),
  CLOCK_LATE: t('Twenty past four. Quick, Kit!', 'Zwanzig nach vier. Schnell, Kit!'),
  CLOCK_FIVE: t("Five o'clock. Teatime!", 'Fünf Uhr. Teezeit!'),
  P_ROOM: t("Toot. (Kit's room. Everything is BIG.)", 'Töröö. (Kits Zimmer. Alles ist GROSS.)'),
  S_ROOM: t("Squeak. (Kit's room. No cheese here.)", "Piep. (Kits Zimmer. Hier gibt's keinen Käse.)"),
  // Kit's own looks where the chapter-1 line is not true any more, or is a script
  PHOTO_1: t("This is my grandpa. He's always on holiday. Now he's in India.", 'Das ist mein Opa. Er ist immer im Urlaub. Jetzt ist er in Indien.'),
  PHOTO_4: t('Grandpa in the photo: BIG. Grandpa here: SMALL!', 'Opa auf dem Foto: GROSS. Opa hier: KLEIN!'),
  PHOTO_BIG: t('Grandpa in the photo: BIG. Grandpa here: BIG. Phew!', 'Opa auf dem Foto: GROSS. Opa hier: GROSS. Puh!'),
  GLASS: t('An empty glass. Good.', 'Ein leeres Glas. Gut so.'),
  GLASS_DROP: t('Empty. The kitchen! It drips there!', 'Leer. Die Küche! Da tropft es doch!'),
  HOMEWORK: t('My English homework. Done!', 'Meine Englisch-Hausaufgabe. Fertig!'),
  CARPET: t('My elephant carpet.', 'Mein Elefantenteppich.'),
  SHELF: t('My shelf: books, a football and my elephants.', 'Mein Regal: Bücher, ein Fußball und meine Elefanten.'),
  DOOR: t('The door. The stairs go down to the kitchen.', 'Die Tür. Die Treppe geht runter in die Küche.'),
  HATCH: t('The hatch is open. Up we go!', "Die Luke ist offen. Rauf geht's!"),
};

// -- module state (staging only; the story lives in flags) --

/** When this visit began (game clock): `shadowPoll` waits a moment after it. */
let enteredAt = 0;
/** D1's last choice, acted on after the dialog (never a cutscene inside a dialog). */
let d1Pick: 'under' | null = null;

/** A layer's live object, or null where the room has none (staging only). */
function layer4(ctx: ScriptContext, id: string): ReturnType<ScriptContext['layerObj']> | null {
  try {
    return ctx.layerObj(id) ?? null;
  } catch {
    return null;
  }
}

/** Where a figure on Kit's head would be (beside her hair, a little to the left). */
function besideHead(ctx: ScriptContext): Vec2 {
  const k = ctx.actor(KIT);
  return P(k.x - 44, Math.round(k.y - k.sprite.displayHeight * 0.6));
}

/** An arc of actor `id`'s sprite from where it is to `to` (`up` px above the higher end). */
async function arc(ctx: ScriptContext, id: string, to: Vec2, ms: number, up = 30): Promise<void> {
  const sp = ctx.actor(id).sprite;
  const top = Math.min(sp.y, to.y) - up;
  if (to.x !== sp.x) ctx.face(id, to.x < sp.x ? 'left' : 'right');
  await Promise.all([
    ctx.tween(sp, { x: to.x, ease: 'Linear' }, ms),
    (async () => {
      await ctx.tween(sp, { y: top, ease: 'Quad.easeOut' }, ms * 0.4);
      await ctx.tween(sp, { y: to.y, ease: 'Quad.easeIn' }, ms * 0.6);
    })(),
  ]);
}

// -- the parcel: S1's hop, S2, S3 --

/** S1 row 8 (`c4Hooks.parcelHop`): the parcel hops once, and its straw rustles. */
async function parcelHop(ctx: ScriptContext): Promise<void> {
  const o = layer4(ctx, 'parcel4');
  if (!o) return;
  const foot = PARCEL_BOX.y + PARCEL_BOX.h - 6;
  ctx.sfx('step');
  await ctx.tween(o, { y: foot - 14, scaleY: 1.06, ease: 'Quad.easeOut' }, 230);
  await ctx.tween(o, { y: foot, scaleY: 1, ease: 'Quad.easeIn' }, 200);
  ctx.sfx('step');
  await ctx.tween(o, { scaleY: 0.9, angle: -3, ease: 'Sine.easeOut' }, 120);
  await ctx.tween(o, { scaleY: 1, angle: 2.5, ease: 'Sine.easeInOut' }, 170);
  await ctx.tween(o, { angle: -1.5, ease: 'Sine.easeInOut' }, 140);
  await ctx.tween(o, { angle: 0, ease: 'Sine.easeOut' }, 140);
  o.setAngle(0).setScale(1).setY(foot);
}

/** S2 — SURPRISE! (Kit: Open the closed parcel). */
async function openParcel(ctx: ScriptContext): Promise<void> {
  closeTurn(ctx, 'c4Open');
  ctx.setFlag('c4ParcelOpen');
  await ctx.cutscene(async () => {
    ctx.face(KIT, 'up');
    await ctx.wait(400);
    // RIP! The flaps fly up, straw puffs; the camera on the parcel.
    ctx.sfx('zap');
    await ctx.repaint();
    ctx.place('tinygrandpa', PARCEL_TOP.x, PARCEL_TOP.y, 'down');
    const straw = layer4(ctx, 'straw4');
    const cam = ctx.scene.cameras.main;
    cam.stopFollow();
    await Promise.all([
      straw ? (async () => {
        straw.setAlpha(1).setY(STRAW_BOX.y);
        await ctx.tween(straw, { y: STRAW_BOX.y - 18, alpha: 0, ease: 'Quad.easeOut' }, 1000);
      })() : Promise.resolve(),
      ctx.tween(cam, { ...CLOSE_UP, ease: 'Sine.easeInOut' }, 900),
    ]);
    // He waves for a moment before he speaks: first the child sees him.
    await ctx.animate('tinygrandpa', 'wave');
    await ctx.wait(700);
    await grandpaSay(ctx, L4.SURPRISE);
    await ctx.animate('tinygrandpa', null);
    await kitSay(ctx, L4.GRANDPA_Q);
    await grandpaSay(ctx, L4.HELLO_KRRR);
    await kitSay(ctx, L4.NO_KRRR);
    await grandpaSay(ctx, L4.SORRY_KRRR);
    await kitSay(ctx, L4.BUT_SMALL);
    await grandpaSay(ctx, L4.FLY_SMALL);
    await grandpaSay(ctx, L4.FLY_FREE);
  });
  giveTurn(ctx, 'c4Jump');
}

/** S3 — Wheee! (the rest of the turn `c4Jump`): Grandpa jumps off the desk,
 *  over the bed, and is lost behind it; Kit's phone skids under the bed. The
 *  view opens before he leaps: the child sees where he goes. */
async function wheee(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4GrandpaLost');
  c4Items(ctx); // the phone is lost now (spec §3.1)
  const g = hasActor(ctx, 'tinygrandpa') ? ctx.actor('tinygrandpa') : null;
  const cam = ctx.scene.cameras.main;
  // The parcel is in the picture, whatever the turn's click did (`say4` looks at x only).
  const off = Math.hypot(cam.scrollX - CLOSE_UP.scrollX, cam.scrollY - CLOSE_UP.scrollY);
  if (cam.zoom > 1 && off > 4) await ctx.panCamera(CLOSE_UP.scrollX + cam.width / 2, CLOSE_UP.scrollY + cam.height / 2, 400);
  // Line 1 is still the live Grandpa in the parcel (the speaker table already says "lost").
  if (g && g.x > -100) await say4(ctx, 'tinygrandpa', L4.WHEEE);
  else await grandpaSay(ctx, L4.WHEEE);
  if (cam.zoom > 1) await ctx.tween(cam, { zoom: 1, scrollX: 0, scrollY: 0, ease: 'Sine.easeInOut' }, 700);
  await ctx.followPlayer(0);
  const jump = async () => {
    if (!g || g.x <= -100) return;
    const sp = g.sprite;
    await ctx.animate('tinygrandpa', 'jump');
    ctx.sfx('step');
    const hops: Array<[Vec2, number, number]> = [
      [P(210, 322), 700, 80],
      [P(140, 322), 380, 46],
      [P(80, 322), 360, 40],
    ];
    for (const [to, ms, up] of hops) {
      await arc(ctx, 'tinygrandpa', to, ms, up);
      ctx.sfx('step');
    }
    // Over the far edge: up, and down behind the mattress.
    await Promise.all([
      ctx.tween(sp, { x: 48, ease: 'Linear' }, 420),
      (async () => {
        await ctx.tween(sp, { y: 280, ease: 'Quad.easeOut' }, 200);
        await ctx.tween(sp, { y: 330, alpha: 0, ease: 'Quad.easeIn' }, 220);
      })(),
    ]);
    await ctx.animate('tinygrandpa', null);
    ctx.place('tinygrandpa', OFF, 400);
    sp.setAlpha(1);
  };
  const dive = async () => {
    await ctx.wait(500);
    const k = ctx.actor(KIT);
    const skid = layer4(ctx, 'skid4');
    if (poseExists(ctx, KIT, 'crouch')) void ctx.animate(KIT, 'crouch', 1400);
    if (skid) {
      // From Kit's pocket (top left of the 34×16 layer = feet − (17, 10)) to the gap.
      skid.setPosition(k.x - 17, k.y - 40).setAlpha(1);
      await ctx.tween(skid, { x: 120 - 17, y: 378 - 10, ease: 'Quad.easeOut' }, 1100);
      await ctx.tween(skid, { alpha: 0 }, 250);
    }
  };
  await Promise.all([jump(), dive()]);
  await grandpaSay(ctx, L4.MY_PLAN);
  await kitSay(ctx, L4.MY_PHONE);
  // He calls; Kit runs to the gap, gets down and reaches in.
  const reach = async () => {
    await ctx.walkTo(KIT, GAP.x, GAP.y);
    ctx.face(KIT, 'left');
    if (poseExists(ctx, KIT, 'crouch')) await ctx.animate(KIT, 'crouch');
  };
  await Promise.all([grandpaSay(ctx, L4.AT_BACK), reach()]);
  await kitSay(ctx, L4.ARM_SHORT);
  await ctx.animate(KIT, null);
  await easy4(ctx);
}

// -- D1, S4, T0a: Peanut hops down --

/** Peanut (the NPC, before he is a member) appears beside Kit's head. */
function peanutFromHead(ctx: ScriptContext) {
  const h = besideHead(ctx);
  ctx.place('peanut', h.x, h.y, 'left');
  const sp = ctx.actor('peanut').sprite;
  sp.setAlpha(0);
  return sp;
}

/** …and back onto her head, and away. */
async function peanutToHead(ctx: ScriptContext, ms = 1000): Promise<void> {
  await arc(ctx, 'peanut', besideHead(ctx), ms * 0.8, 50);
  const sp = ctx.actor('peanut').sprite;
  await ctx.tween(sp, { alpha: 0 }, ms * 0.2);
  ctx.place('peanut', OFF, BR.peanut.y);
  sp.setAlpha(1);
}

/** D1 ON: he bounces on the duvet. */
async function d1On(ctx: ScriptContext): Promise<void> {
  const sp = peanutFromHead(ctx);
  await ctx.tween(sp, { alpha: 1 }, 150);
  await arc(ctx, 'peanut', DUVET_SPOT, 600, 40);
  for (let k = 0; k < 3; k++) {
    ctx.sfx('step');
    await ctx.tween(sp, { y: DUVET_SPOT.y - 26, ease: 'Quad.easeOut' }, 150);
    await ctx.tween(sp, { y: DUVET_SPOT.y, ease: 'Quad.easeIn' }, 150);
  }
  await say4(ctx, 'peanut', L4.TOOT3);
  await grandpaSay(ctx, L4.NOT_ON);
  await peanutToHead(ctx);
}

/** D1 IN: a lump under the duvet. */
async function d1In(ctx: ScriptContext): Promise<void> {
  const sp = peanutFromHead(ctx);
  await ctx.tween(sp, { alpha: 1 }, 150);
  await arc(ctx, 'peanut', DUVET_SPOT, 500, 40);
  ctx.place('peanut', OFF, BR.peanut.y);
  const lump = layer4(ctx, 'duvetlump4');
  if (lump) {
    lump.setAlpha(1);
    await ctx.tween(lump, { scaleY: 1.1, y: DUVET_BOX.y - 4, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' }, 380);
    lump.setScale(1).setY(DUVET_BOX.y);
  }
  await voiceAt(ctx, 'peanutvoice', LUMP_VOICE, C4_LINES.ZZZ);
  await kitSay(ctx, L4.NOT_IN);
  if (lump) lump.setAlpha(0);
  ctx.place('peanut', DUVET_SPOT.x, DUVET_SPOT.y, 'right');
  await peanutToHead(ctx);
}

/** D1 NEXT TO: proud, right in front of the mouse hole… */
async function d1Next(ctx: ScriptContext): Promise<void> {
  const sp = peanutFromHead(ctx);
  await ctx.tween(sp, { alpha: 1 }, 150);
  await arc(ctx, 'peanut', P(HOLE_SPOT.x - 18, HOLE_SPOT.y + 2), 700, 36);
  ctx.face('peanut', 'right');
  await ctx.wait(700);
  ctx.face('peanut', 'left');
  await ctx.wait(400);
  ctx.sfx('toot');
  ctx.shake(250, 0.004);
  await ctx.animate('peanut', 'panic');
  await say4(ctx, 'peanut', C4_LINES.TOOOOT);
  await peanutToHead(ctx, 800);
  await ctx.animate('peanut', null);
  await kitSay(ctx, L4.NOT_NEXT);
}

const c4Where: DialogDef = {
  id: 'c4Where',
  start: 'main',
  nodes: {
    main: {
      // The German help shows three a page: UNDER is third, or the first page would hold wrong ones only.
      choices: [
        { text: L4.GO_ON, script: d1On },
        { text: L4.GO_IN, script: d1In },
        {
          text: L4.GO_UNDER,
          end: true,
          script: async () => {
            d1Pick = 'under';
          },
        },
        { text: L4.GO_NEXT, script: d1Next },
        { text: L4.WAIT, end: true },
      ],
    },
  },
};

/** D1 (Kit: Use or Give `peanut` with `bed` or `underbed`). */
async function whereToGo(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('c4GrandpaLost')) return void (await kitSay(ctx, L4.NOT_NOW_PARCEL));
  if (ctx.flag('c4PeanutFree')) return;
  d1Pick = null;
  await kitSay(ctx, L4.CAN_YOU_HELP);
  await peanutSay4(ctx, C4_LINES.TOOT, 'sniff');
  await ctx.dialog('c4Where');
  if (d1Pick === 'under') {
    d1Pick = null;
    await hopDown(ctx);
  }
}

/** S4 — Peanut hops down (step 2): the party begins. */
async function hopDown(ctx: ScriptContext): Promise<void> {
  c4Stage.hopPending = true;
  if (holds(ctx.state, 'peanut', KIT)) ctx.removeItem('peanut', KIT);
  ctx.setFlag('c4PeanutFree');
  const k = ctx.actor(KIT);
  // §1.6.4 step 3: beside Kit (kit.x − 38, 404), facing left.
  const to = P(Math.max(40, Math.round(k.x - 38)), 404);
  ctx.place('peanut', to.x, to.y, 'left');
  ctx.actor('peanut').sprite.setAlpha(0);
  await ctx.cutscene(async () => {
    try {
      await peanutSay4(ctx, C4_LINES.TOOT);
      // He hops down from her hair to the floor.
      const onKit = ctx.actor('peanutonkit').sprite;
      ctx.place('peanutonkit', k.x, k.y + 1, 'down');
      onKit.setAlpha(1);
      const sp = peanutFromHead(ctx);
      ctx.sfx('step');
      await Promise.all([ctx.tween(onKit, { alpha: 0 }, 220), ctx.tween(sp, { alpha: 1 }, 220)]);
      await arc(ctx, 'peanut', to, 1100, 34);
      ctx.sfx('step');
      ctx.place('peanutonkit', OFF, 400);
      onKit.setAlpha(1);
    } finally {
      ctx.actor('peanut').sprite.setAlpha(1);
      ctx.place('peanut', to.x, to.y, 'left');
      c4Stage.hopPending = false;
      if (!ctx.state.party.includes(PEANUT)) ctx.addToParty(PEANUT);
      engine.events.emit('party');
    }
    await peanutSay4(ctx, L4.HELLO_NOW);
    await kitSay(ctx, L4.TOOT_TO_YOU);
    await peanutSay4(ctx, L4.SHE_CANT);
    // To the camera, behind Kit's back.
    ctx.face(PEANUT, 'down');
    await peanutSay4(ctx, TUTOR.T0, 'trunkwave');
    // Row 8: Kit steps back to her parking spot, Peanut to his (§2.2, §4.5:
    // his landing spot covers the gap's centre, which Kit and the room's
    // parking rule need); moveMate stores his place and facing (a save in
    // the turn keeps them).
    await Promise.all([ctx.walkTo(KIT, KIT_PARK.x, KIT_PARK.y), moveMate(ctx, PEANUT, PEANUT_PARK, 'down')]);
    ctx.face(KIT, 'left');
    await ctx.repaint();
    c4Toast(ctx, TUTOR.T0_TOAST);
  });
  giveTurn(ctx, 'c4Switch');
}

/** T0a — the switch nudge (the rest of `c4Switch` while Kit is still active). */
async function switchNudge(ctx: ScriptContext): Promise<void> {
  if (!hasActor(ctx, PEANUT)) return;
  const sp = ctx.actor(PEANUT).sprite;
  ctx.face(PEANUT, 'down');
  const y = sp.y;
  ctx.sfx('step');
  await ctx.tween(sp, { y: y - 14, ease: 'Quad.easeOut' }, 160);
  await ctx.tween(sp, { y, ease: 'Quad.easeIn' }, 160);
  await peanutSay4(ctx, TUTOR.T0A, 'trunkwave');
}

// -- the lamp, S6 --

async function lampLook(ctx: ScriptContext): Promise<void> {
  await kitSay(ctx, L4.LAMP_LOOK);
}

async function lampTake(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('c4GrandpaLost')) return void (await kitSay(ctx, L4.NOT_NOW_K));
  c4Items(ctx);
  if (!holds(ctx.state, 'lamp', KIT)) ctx.addItem('lamp', { char: KIT });
  await ctx.repaint();
  await kitSay(ctx, L4.LAMP_TAKE);
}

/** On. Off. On. … in daylight. */
async function lampOnOff(ctx: ScriptContext): Promise<void> {
  for (const v of [true, false, true]) {
    lampOn = v;
    ctx.sfx('step');
    await ctx.repaint();
    await ctx.wait(260);
  }
  await kitSay(ctx, L4.LAMP_ON_OFF);
  lampOn = false;
  await ctx.repaint();
}

/** S6 — The lamp (Kit: Use `lamp` with `bed`, `underbed` or the floor lamp). */
async function layLamp(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4Lamp');
  c4Items(ctx);
  await ctx.cutscene(async () => {
    await ctx.walkTo(KIT, LAMP_DOWN.x, LAMP_DOWN.y);
    ctx.face(KIT, 'left');
    if (poseExists(ctx, KIT, 'crouch')) await ctx.animate(KIT, 'crouch', 900);
    else await ctx.wait(600);
    ctx.sfx('open');
    await ctx.repaint();
    await ctx.wait(400);
    await kitSay(ctx, ctx.flag('c4PeanutFree') && charRoom(ctx.state, PEANUT) === 'underbed' ? L4.LIGHT_PEANUT : L4.LIGHT_DUST);
    await grandpaSay(ctx, L4.COLOURS);
    await ctx.walkTo(KIT, KIT_PARK.x, KIT_PARK.y);
    ctx.face(KIT, 'left');
  });
}

// -- the bed --

/** Grandpa, on Peanut, is under the bed, and Kit wants him out here: for the
 *  plan (R7), or for the capsule in her hand (R23). */
const wantedOut = (s: GameState): boolean => grandpaRides(s) && charRoom(s, PEANUT) === 'underbed' && (!on4(s, 'c4PlanKnown') || holds(s, 'xxl', KIT));

/** Kit calls the two out from under the bed (R7's lines); the toast says who does it. */
async function callOutPeanut(ctx: ScriptContext): Promise<void> {
  await kitSay(ctx, L4.COME_OUT);
  await voiceAt(ctx, 'grandpavoice', GAP_VOICE, L4.OUT_TO_KIT);
  c4Toast(ctx, NEXT_TOASTS.peanut.underbed);
}

/** What Kit can use with, or give to, the bed and the gap under it. The
 *  capsule is for Grandpa under there; else the default line answers. */
const BED_ITEMS: Record<string, ScriptOrLine> = {
  peanut: whereToGo,
  lamp: layLamp,
  phone: phoneTorch,
  get xxl() {
    return (wantedOut(engine.state) ? callOutPeanut : undefined) as ScriptOrLine;
  },
};

/** Kit: Talk to the bed, or to the gap under it. */
async function bedTalk(ctx: ScriptContext): Promise<void> {
  if (wantedOut(ctx.state)) return callOutPeanut(ctx);
  if (!grandpaLost(ctx.state)) return void (await kitSay(ctx, engine.strings.defaultResponses.talkto));
  await kitSay(ctx, L4.ARE_YOU_OK);
  await grandpaSay(ctx, ctx.flag('c4Lamp') ? L4.FINE_LIGHT : L4.FINE_DARK);
  await grandpaSay(ctx, helperFor(ctx.state, c4Row(ctx.state), 'grandpa'));
  // §1.6.9 "Easy mode": after the helper line, the row's easy line.
  await easy4(ctx);
}

/** Kit's phone as a torch: only once it is hers again, before the lamp. */
async function phoneTorch(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('c4PhoneFound') && !ctx.flag('c4Lamp')) {
    await kitSay(ctx, L4.LOW_BATTERY);
    return wrongEasy4(ctx, 3);
  }
  await kitSay(ctx, engine.strings.noEffect);
}

/** Under the bed with bare hands (Kit). */
async function underHands(ctx: ScriptContext): Promise<void> {
  if (!grandpaLost(ctx.state)) return void (await kitSay(ctx, L4.TOO_DUSTY));
  await kitSay(ctx, L4.ARM_TOO_SHORT);
  await wrongEasy4(ctx, 2);
}

// -- the exits and the arrivals --

/** Peanut or Seven crawls in under the bed. */
async function intoGap(ctx: ScriptContext): Promise<void> {
  const id = ctx.state.activeChar;
  ctx.face(id, 'up');
  await crawlOut(ctx, id, -20);
  setArrival(id, 'gap');
  await ctx.goToRoom('underbed', entryOf('underbed', 'front'));
}

/** Kit or Peanut out of the door and down the stairs; Seven under the door. */
async function c4Door(ctx: ScriptContext): Promise<void> {
  const id = ctx.state.activeChar;
  if (ctx.flag('doorClosed')) {
    ctx.setFlag('doorClosed', false);
    ctx.sfx('open');
    await ctx.repaint();
  }
  if (id === SEVEN) {
    await ctx.walkTo(SEVEN, UNDER_DOOR.x, UNDER_DOOR.y);
    const sp = ctx.actor(SEVEN).sprite;
    await ctx.tween(sp, { scaleY: sp.scaleY * 0.35, alpha: 0, ease: 'Quad.easeIn' }, 380);
  } else {
    wandaFollows(ctx, 'kitchen', DOORWAY);
    await ctx.walkTo(id, DOORWAY.x, DOORWAY.y);
  }
  setArrival(id, 'stairs');
  await ctx.goToRoom('kitchen', entryOf('kitchen', 'stairs'), { ownScene: true });
}

/** Kit or Seven up the ladder to the attic; Peanut won't. */
async function c4Ladder(ctx: ScriptContext): Promise<void> {
  const id = ctx.state.activeChar;
  if (id === PEANUT) return wrong4(L4.P_LADDER, 6)(ctx);
  await ctx.walkTo(id, LADDER_FOOT.x, LADDER_FOOT.y);
  ctx.face(id, 'up');
  wandaFollows(ctx, 'attic', LADDER_FOOT);
  ctx.sfx('step');
  const sp = ctx.actor(id).sprite;
  if (id === SEVEN) {
    await ctx.animate(SEVEN, 'climb');
    await ctx.tween(sp, { y: 150, ease: 'Linear' }, 1700);
    await ctx.tween(sp, { y: 128, alpha: 0 }, 300);
  } else {
    await ladderUp(ctx, KIT, LADDER);
  }
  setArrival(id, 'hatch');
  await ctx.goToRoom('attic', entryOf('attic', 'hatch'), { ownScene: true });
}

/** Seven into the mouse hole, to Mouse Town. */
async function intoHole(ctx: ScriptContext): Promise<void> {
  await ctx.walkTo(SEVEN, HOLE_MOUTH.x, HOLE_MOUTH.y);
  ctx.face(SEVEN, 'up');
  await crawlOut(ctx, SEVEN, -8, 450);
  setArrival(SEVEN, 'hole');
  await ctx.goToRoom('mousetown', entryOf('mousetown', 'tunnel'));
}

/** The room's own part of every chapter-4 entry: arrival staging from
 *  `arrival` (never from positions), then the turn `c4Jump` again. */
async function arriveBedroom(ctx: ScriptContext, arr: C4Arrival): Promise<void> {
  const id = arr.char;
  if (id !== ctx.state.activeChar || !hasActor(ctx, id)) return;
  const sp = ctx.actor(id).sprite;
  if (arr.via === 'stairs') {
    const e = room.entries.door;
    if (id === SEVEN) {
      ctx.place(SEVEN, UNDER_DOOR.x, UNDER_DOOR.y, 'left');
      const sy = sp.scaleY;
      sp.setAlpha(0).setScale(sp.scaleX, sy * 0.35);
      await ctx.roomShown();
      await ctx.tween(sp, { scaleY: sy, alpha: 1, ease: 'Back.easeOut' }, 380);
    } else {
      ctx.place(id, DOORWAY.x, DOORWAY.y, 'down');
      await ctx.roomShown();
      if (id === PEANUT && !ctx.flag('once:c4Stairs')) {
        await ctx.once('c4Stairs', async () => {
          // He has climbed seventeen stairs. Puff, puff.
          await ctx.wait(500);
          const y = sp.y;
          const puff = (async () => {
            for (let k = 0; k < 6; k++) {
              await ctx.tween(sp, { y: y - 3, ease: 'Sine.easeOut' }, 260);
              await ctx.tween(sp, { y, ease: 'Sine.easeIn' }, 260);
            }
          })();
          await peanutSay4(ctx, L4.STAIRS);
          await puff;
        });
      }
    }
    await ctx.walkTo(id, e.x, e.y);
    ctx.face(id, 'left');
  } else if (arr.via === 'hatch') {
    const e = room.entries.ladder;
    if (id === SEVEN) {
      ctx.place(id, LADDER_FOOT.x, 140, 'up');
      sp.setAlpha(0);
      await ctx.roomShown();
      await ctx.animate(SEVEN, 'climb');
      await ctx.tween(sp, { alpha: 1 }, 250);
      await ctx.tween(sp, { y: LADDER_FOOT.y, ease: 'Linear' }, 1750);
      sp.setAlpha(1);
      await ctx.animate(id, null);
    } else await ladderDown(ctx, KIT, LADDER);
    await ctx.walkTo(id, e.x, e.y);
    ctx.face(id, 'down');
  } else if (arr.via === 'gap') {
    await crawlIn(ctx, id, P(GAP.x, GAP.y - 22), GAP, 'down');
  } else if (arr.via === 'tunnel' && id === SEVEN) {
    await crawlIn(ctx, SEVEN, P(HOLE_MOUTH.x, HOLE_MOUTH.y - 8), HOLE_MOUTH, 'down', 450);
    if (ctx.flag('c4Lamp') && !ctx.flag('once:c4Shadow')) await ctx.once('c4Shadow', () => giantShadow(ctx));
    await ctx.walkTo(SEVEN, SEVEN_PARK.x, SEVEN_PARK.y);
    ctx.face(SEVEN, 'left');
  }
}

// -- S17, S18, S21 at the mouse hole; S33 --

/** S17 — the clue toot (Peanut: Talk to the hole before `c4RefNeeded`); after it, nothing. */
async function clueToot(ctx: ScriptContext, miceAt: Vec2): Promise<void> {
  if (c4Stage.clueThisVisit) return peanutSay4(ctx, L4.P_HOLE_NOTHING);
  c4Stage.clueThisVisit = true;
  await ctx.cutscene(async () => {
    await peanutSay4(ctx, L4.HELLO_MICE_P);
    await voiceAt(ctx, 'micevoice', miceAt, L4.GOAL_NO_YES);
    await peanutSay4(ctx, L4.FOOTBALL_WALL);
    await clearHole(ctx, PEANUT);
  });
}

/** S17, S18 and S21 end with the member back on its parking spot: at the hole it
 *  would cover it, and a click there by Seven, whose way it is, would switch
 *  back to that member (§4.5). */
async function clearHole(ctx: ScriptContext, id: string): Promise<void> {
  const to = parkSpot('bedroom', id);
  if (!to) return;
  await ctx.walkTo(id, to.x, to.y);
  ctx.face(id, id === KIT ? 'left' : 'right');
}

/** S18 — the referee: Peanut toots IN (sets `c4Whistle`). `dust` puffs out of the hole. */
async function refereeToot(ctx: ScriptContext, miceAt: Vec2, dust: string): Promise<void> {
  ctx.setFlag('c4Whistle');
  await ctx.cutscene(async () => {
    await peanutSay4(ctx, L4.NOT_GOING_IN);
    await peanutSay4(ctx, L4.TOOT_IN);
    await ctx.animate(PEANUT, 'toot', 1000);
    ctx.sfx('toot');
    const puff = layer4(ctx, dust);
    const big = (async () => {
      ctx.shake(400, 0.006);
      if (!puff) return;
      puff.setAlpha(1).setScale(0.6);
      await ctx.tween(puff, { scale: 1.1, alpha: 0, ease: 'Quad.easeOut' }, 1000);
      puff.setScale(1);
    })();
    await peanutSay4(ctx, C4_LINES.TOOOOT, 'toot');
    await big;
    await voiceAt(ctx, 'micevoice', miceAt, L4.REFEREE);
    await voiceAt(ctx, 'micevoice', miceAt, L4.SORRY_REF);
    await peanutSay4(ctx, L4.IM_REF);
    await clearHole(ctx, PEANUT);
  });
}

/** S21 — the marble rolls in (Peanut or Kit: Use `marble` with the hole; `c4MarbleIn`). */
async function marbleIn(ctx: ScriptContext, miceAt: Vec2, marble: string, into: Vec2): Promise<void> {
  const who = ctx.state.activeChar;
  ctx.setFlag('c4MarbleIn');
  c4Items(ctx);
  engine.events.emit('party');
  await ctx.cutscene(async () => {
    const m = layer4(ctx, marble);
    if (who === KIT && poseExists(ctx, KIT, 'crouch')) await ctx.animate(KIT, 'crouch', 700);
    else await ctx.wait(500);
    const x0 = m?.x ?? 0;
    const y0 = m?.y ?? 0;
    m?.setAlpha(1);
    if (who === KIT) await kitSay(ctx, L4.FOR_COACH);
    else await peanutSay4(ctx, L4.QUICK);
    if (m) {
      for (let k = 0; k < 3; k++) {
        ctx.sfx('step');
        await ctx.tween(m, { x: x0 + ((into.x - x0) * (k + 1)) / 3, y: y0 + ((into.y - y0) * (k + 1)) / 3, angle: (k + 1) * -120, ease: 'Quad.easeOut' }, 520);
      }
      await ctx.tween(m, { alpha: 0 }, 200);
      m.setPosition(x0, y0).setAngle(0);
    }
    await voiceAt(ctx, 'micevoice', miceAt, L4.BLUE_BALL);
    await clearHole(ctx, who);
  });
}

/** S33 (the bedroom's version) — the giant shadow on the wall above the bed. */
async function giantShadow(ctx: ScriptContext): Promise<void> {
  if (!hasActor(ctx, SEVEN)) return;
  await ctx.walkTo(SEVEN, SHADOW_SPOT.x, SHADOW_SPOT.y);
  ctx.face(SEVEN, 'left');
  const sh = layer4(ctx, 'sevenshadow4');
  const wave = layer4(ctx, 'sevenshadow4w');
  if (sh) {
    sh.setOrigin(0.5, 1).setPosition(SHADOW4_BOX.x + SHADOW4_BOX.w / 2, SHADOW4_BOX.y + SHADOW4_BOX.h).setScale(1, 0.25).setAlpha(0);
    await ctx.tween(sh, { scaleY: 1, alpha: 0.85, ease: 'Back.easeOut' }, 900);
  }
  await sevenSay4(ctx, L4.GIANT);
  const peanutHere = memberHere(ctx.state, PEANUT) && hasActor(ctx, PEANUT);
  if (peanutHere) {
    ctx.sfx('toot');
    await peanutSay4(ctx, C4_LINES.TOOOOT, 'panic');
  }
  await sevenSay4(ctx, L4.BIT_AFRAID);
  // He waves; the shadow waves.
  if (wave) wave.setOrigin(0.5, 1).setPosition(SHADOW4_BOX.x + SHADOW4_BOX.w / 2, SHADOW4_BOX.y + SHADOW4_BOX.h);
  if (poseExists(ctx, SEVEN, 'wave')) void ctx.animate(SEVEN, 'wave', 1200);
  for (let k = 0; k < 2; k++) {
    sh?.setAlpha(0);
    wave?.setAlpha(0.85);
    await ctx.wait(300);
    wave?.setAlpha(0);
    sh?.setAlpha(0.85);
    await ctx.wait(300);
  }
  await sevenSay4(ctx, L4.THATS_ME);
  if (peanutHere) await peanutSay4(ctx, L4.NEVER_AFRAID);
  if (sh) await ctx.tween(sh, { alpha: 0 }, 400);
}

/** `shadowPoll`: S33's bedroom start — Seven active by the hole or the floor lamp. */
const shadowPoll: AmbientDef = {
  every: [250, 250],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4s(s) || s.currentRoom !== 'bedroom' || s.activeChar !== SEVEN || !on4(s, 'c4Lamp') || on4(s, 'once:c4Shadow')) return;
    if (!idle(ctx) || ctx.gameTime - enteredAt < 1000 || !hasActor(ctx, SEVEN)) return;
    const p = ctx.actor(SEVEN);
    const near = (q: Vec2) => Math.hypot(p.x - q.x, p.y - q.y) <= 40;
    if (!near(HOLE_SPOT) && !near(FLOOR_LAMP)) return;
    await ctx.cutscene(async (c) => void (await c.once('c4Shadow', () => giantShadow(c))));
  },
};

/** The turns' rests: `c4Open` (none), `c4Jump` (S3), `c4Switch` (T0a). */
const starter4: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4s(s) || s.currentRoom !== 'bedroom') return;
    if (turnTaken(ctx, 'c4Open')) return;
    if (turnTaken(ctx, 'c4Jump')) {
      if (memberHere(s, KIT) && hasActor(ctx, KIT) && on4(s, 'c4ParcelOpen') && !on4(s, 'c4GrandpaLost')) await ctx.cutscene(() => wheee(ctx));
      return;
    }
    if (turnTaken(ctx, 'c4Switch')) {
      if (s.activeChar === KIT && memberHere(s, PEANUT) && hasActor(ctx, PEANUT)) await ctx.cutscene(async (c) => void (await c.once('c4SwitchNudge', () => switchNudge(c))));
    }
  },
};

/** The tutorial's arrow under Peanut's picture (T0): shown while it is wanted. */
const arrowWanted = (s: GameState): boolean =>
  on4(s, 'c4PeanutFree') && !on4(s, 'once:c4Switched') && s.activeChar === KIT && s.party.length >= 2 && s.currentRoom === 'bedroom';

const arrowBob: AmbientDef = {
  every: [600, 600],
  run: async (ctx) => {
    if (!c4s(ctx.state)) return;
    const o = layer4(ctx, 'arrow4');
    if (!o) return;
    const want = arrowWanted(ctx.state);
    o.setVisible(want);
    if (!want) return;
    await ctx.tween(o, { y: arrow4Box(87).y + 8, ease: 'Sine.easeInOut' }, 300, NOSKIP);
    await ctx.tween(o, { y: arrow4Box(87).y, ease: 'Sine.easeInOut' }, 300, NOSKIP);
  },
};

/** The roof plant's shoot sways outside the window (±3°, 4 s). */
const shootSway: AmbientDef = {
  every: [4000, 4000],
  run: async (ctx) => {
    if (!c4s(ctx.state)) return;
    const o = layer4(ctx, 'shoot4');
    if (!o) return;
    await ctx.tween(o, { angle: 3, ease: 'Sine.easeInOut' }, 1000, NOSKIP);
    await ctx.tween(o, { angle: -3, ease: 'Sine.easeInOut' }, 2000, NOSKIP);
    await ctx.tween(o, { angle: 0, ease: 'Sine.easeInOut' }, 1000, NOSKIP);
  },
};

// -- the hooks the shared chapter-4 code calls (c4.ts) --

c4Hooks.parcelHop = parcelHop;

c4Hooks.enter.bedroom = async (ctx, arr) => {
  d1Pick = null;
  lampOn = false;
  enteredAt = ctx.gameTime;
  // Staging layers back to rest (pivots, alphas).
  const parcel = layer4(ctx, 'parcel4');
  parcel?.setOrigin((PARCEL_TOP.x - PARCEL_BOX.x) / PARCEL_BOX.w, (PARCEL_BOX.h - 6) / PARCEL_BOX.h).setPosition(PARCEL_TOP.x, PARCEL_BOX.y + PARCEL_BOX.h - 6).setAngle(0).setScale(1);
  const shoot = layer4(ctx, 'shoot4');
  shoot?.setOrigin((SHOOT4_PIVOT.x - SHOOT4_BOX.x) / SHOOT4_BOX.w, (SHOOT4_PIVOT.y - SHOOT4_BOX.y) / SHOOT4_BOX.h).setPosition(SHOOT4_PIVOT.x, SHOOT4_PIVOT.y).setAngle(0);
  for (const id of ['straw4', 'skid4', 'sevenshadow4', 'sevenshadow4w', 'duvetlump4', 'holedust4', 'marble4']) layer4(ctx, id)?.setAlpha(0);
  layer4(ctx, 'arrow4')?.setVisible(arrowWanted(ctx.state));
  if (layer4(ctx, 'ladder')) watchLadder(ctx);
  if (arr) await arriveBedroom(ctx, arr);
  if (on4(ctx.state, 'c4ParcelOpen') && !on4(ctx.state, 'c4GrandpaLost') && memberHere(ctx.state, KIT)) giveTurn(ctx, 'c4Jump');
};

c4Hooks.exit.bedroom = () => {
  d1Pick = null;
  lampOn = false;
};

/** S8 row 1: Kit, if she stands where Peanut is or where he goes, steps back
 *  to her parking spot; then the two face each other. From the gap Peanut
 *  walks on to his parking spot during her first line (not awaited): beside
 *  the floor lamp he and Grandpa would be hard to make out. Anywhere else he
 *  stays where he is until the plan is over. */
c4Hooks.planStage.bedroom = async (ctx) => {
  const s = ctx.state;
  if (!memberHere(s, PEANUT) || !hasActor(ctx, PEANUT)) return;
  const p = ctx.actor(PEANUT);
  const from = P(p.x, p.y);
  const to = p.x < PEANUT_PARK.x ? PEANUT_PARK : from;
  const k = memberHere(s, KIT) && hasActor(ctx, KIT) ? ctx.actor(KIT) : null;
  let kitFaces: Facing = 'left';
  if (k) {
    const inTheWay = [from, to].some((q) => Math.hypot(k.x - q.x, k.y - q.y) < 90);
    const kitAt = inTheWay ? KIT_PARK : P(k.x, k.y);
    kitFaces = kitAt.x < to.x ? 'right' : 'left';
    await moveMate(ctx, KIT, kitAt, kitFaces);
    if (!k.sprite.active) return;
  }
  void moveMate(ctx, PEANUT, to, kitFaces === 'left' ? 'right' : 'left');
};

/** S13 row 2 in the bedroom: Wanda (Seven on her head) comes in at the door. */
c4Hooks.wandaEntrance.bedroom = async (ctx) => {
  if (!hasActor(ctx, 'wanda')) return;
  const spot = wandaSpot4(ctx.state, 'bedroom', kitPos(ctx));
  if (!spot) return placeWanda4(ctx);
  ctx.place('wanda', DOORWAY.x, DOORWAY.y, 'left');
  const sp = ctx.actor('wanda').sprite;
  sp.setAlpha(0);
  await ctx.tween(sp, { alpha: 1 }, 300);
  await ctx.walkTo('wanda', spot.x, spot.y);
  const k = kitPos(ctx);
  ctx.face('wanda', k && k.x < spot.x ? 'left' : 'right');
};

// -- the hotspots (R1: every hotspot through withC4, with every member's column) --

/** The plan's drop of water is still to be found. */
const dropWanted = (s: GameState): boolean => on4(s, 'c4PlanKnown') && !on4(s, 'c4Grown');

const C4_TABLE: C4Table = {
  parcel: {
    player: {
      lookat: async (ctx) => {
        const s = ctx.state;
        await kitSay(ctx, !on4(s, 'c4ParcelOpen') ? L4.PARCEL_LOOK : !on4(s, 'c4GrandpaLost') ? L4.PARCEL_GRANDPA : L4.PARCEL_EMPTY);
      },
      open: async (ctx) => {
        const s = ctx.state;
        if (!on4(s, 'c4ParcelOpen')) return openParcel(ctx);
        await kitSay(ctx, !on4(s, 'c4GrandpaLost') ? L4.PARCEL_GRANDPA : L4.PARCEL_OPEN);
      },
      talkto: async (ctx) => {
        const s = ctx.state;
        if (!on4(s, 'c4ParcelOpen')) {
          await kitSay(ctx, L4.HELLO_PARCEL);
          await grandpaSay(ctx, L4.MMMF);
          await kitSay(ctx, L4.SAYS_MMMF);
        } else if (!on4(s, 'c4GrandpaLost')) await grandpaSay(ctx, L4.LATER_BED);
        else await kitSay(ctx, engine.strings.defaultResponses.talkto);
      },
      push: async (ctx) => void (await kitSay(ctx, !ctx.flag('c4ParcelOpen') ? L4.THIS_WAY_UP : engine.strings.defaultResponses.push)),
      pickup: async (ctx) => void (await kitSay(ctx, !ctx.flag('c4ParcelOpen') ? L4.HEAVY_MMMF : engine.strings.defaultResponses.pickup)),
    },
    peanut: { lookat: L4.P_PARCEL },
    numberseven: { lookat: L4.S_PARCEL },
  },
  bed: {
    player: {
      lookat: async (ctx) => {
        if (grandpaLost(ctx.state)) await kitSay(ctx, L4.BED_LOST);
        else await kitSay(ctx, t("My bed. Very messy. I sleep in my school uniform. It's faster!", 'Mein Bett. Sehr unordentlich. Ich schlafe in meiner Schuluniform. Das geht schneller!'));
      },
      talkto: bedTalk,
      push: async (ctx) => void (await kitSay(ctx, grandpaLost(ctx.state) ? L4.BED_HEAVY : L4.BED_HEAVY_1)),
      onItem: { use: BED_ITEMS, give: BED_ITEMS },
    },
    peanut: { lookat: L4.P_BED, push: L4.P_BED_PUSH },
    numberseven: { lookat: L4.S_BED },
  },
  underbed: {
    player: {
      lookat: async (ctx) => {
        const s = ctx.state;
        await kitSay(ctx, !on4(s, 'c4GrandpaLost') ? L4.UNDER_LOOK : on4(s, 'c4Lamp') ? L4.UNDER_LIGHT : L4.UNDER_DARK);
      },
      talkto: bedTalk,
      use: underHands,
      open: underHands,
      pickup: underHands,
      onItem: { use: BED_ITEMS, give: BED_ITEMS },
    },
    peanut: {
      lookat: async (ctx) => peanutSay4(ctx, ctx.flag('c4Lamp') ? L4.P_UNDER_LIGHT : L4.P_UNDER_DARK),
      use: intoGap,
      open: intoGap,
    },
    numberseven: { lookat: L4.S_UNDER, use: intoGap, open: intoGap },
  },
  lamp: {
    player: { lookat: lampLook, pickup: lampTake, use: lampOnOff, push: lampOnOff },
    peanut: { lookat: L4.P_LAMP },
    numberseven: { lookat: L4.S_LAMP },
  },
  floorlamp: {
    player: { lookat: L4.FLOOR_LOOK, pickup: async (ctx) => void (await kitSay(ctx, ctx.flag('c4Grown') ? L4.FLOOR_STAYS : L4.FLOOR_TAKE)) },
    peanut: { lookat: L4.P_FLOOR },
    numberseven: { lookat: L4.S_FLOOR },
  },
  mousehole: {
    player: {
      lookat: L4.HOLE_LOOK,
      use: wrong4(L4.HOLE_NO_KIT, 8),
      talkto: async (ctx) => {
        if (!ctx.flag('c4RefNeeded')) return void (await kitSay(ctx, L4.HELLO_MICE));
        await kitSay(ctx, L4.HELLO_MICE_LOUD);
        await wrongEasy4(ctx, 9);
      },
      onItem: {
        use: {
          marble: async (ctx) => (ctx.flag('c4BallWanted') && !ctx.flag('c4MarbleIn') ? marbleIn(ctx, MICE_AT, 'marble4', P(287, 330)) : void (await kitSay(ctx, L4.WHY_MARBLE))),
          peanut: wrong4(L4.HOLE_PEANUT, 2),
          peanuts: async (ctx) => void (await kitSay(ctx, ctx.flag('c4BallWanted') && !ctx.flag('c4MarbleIn') ? L4.NOT_BLUE : (engine.strings.noEffect))),
        },
      },
    },
    peanut: {
      lookat: L4.P_HOLE,
      use: async (ctx) => (ctx.flag('c4RefNeeded') && !ctx.flag('c4Whistle') ? refereeToot(ctx, MICE_AT, 'holedust4') : peanutSay4(ctx, L4.P_HOLE_NO)),
      talkto: async (ctx) => {
        const s = ctx.state;
        if (on4(s, 'c4Whistle')) return peanutSay4(ctx, L4.P_HOLE_SHHH);
        if (on4(s, 'c4RefNeeded')) return refereeToot(ctx, MICE_AT, 'holedust4');
        await clueToot(ctx, MICE_AT);
      },
      onItem: {
        use: {
          marble: async (ctx) => (ctx.flag('c4BallWanted') && !ctx.flag('c4MarbleIn') ? marbleIn(ctx, MICE_AT, 'marble4', P(287, 330)) : peanutSay4(ctx, L4.P_WHY_MARBLE)),
        },
      },
    },
    numberseven: { lookat: L4.S_HOLE, use: intoHole, open: intoHole },
  },
  window: {
    player: { lookat: L4.WINDOW, open: wrong4(L4.WINDOW_OPEN, 3) },
    // §1.6.6: the drink gag is Use or Pick up of water; Open is his default.
    peanut: { lookat: (ctx) => peanutWater(ctx, 'look'), use: (ctx) => peanutWater(ctx, 'use') },
    numberseven: { lookat: L4.S_WINDOW, use: (ctx) => sevenWater(ctx), open: (ctx) => sevenWater(ctx) },
  },
  door: {
    player: { lookat: L4.DOOR, use: c4Door, open: c4Door },
    peanut: { lookat: L4.P_DOOR, use: c4Door, open: c4Door },
    numberseven: {
      lookat: L4.S_DOOR,
      use: c4Door,
      open: async (ctx) => {
        await sevenSay4(ctx, L4.S_DOOR_OPEN);
        await c4Door(ctx);
      },
    },
  },
  ladder: {
    player: { use: c4Ladder, open: c4Ladder },
    peanut: { use: c4Ladder, open: c4Ladder },
    numberseven: { use: c4Ladder, open: c4Ladder },
  },
  hatch: {
    player: { lookat: L4.HATCH, use: c4Ladder, open: c4Ladder, pull: c4Ladder, push: c4Ladder },
    peanut: { use: c4Ladder, open: c4Ladder },
    numberseven: { use: c4Ladder, open: c4Ladder },
  },
  shelf: {
    player: { lookat: L4.SHELF },
    peanut: { lookat: L4.P_SHELF, talkto: L4.P_SHELF_TALK },
    numberseven: { lookat: L4.S_SHELF },
  },
  tendril3: {
    player: { lookat: L4.PLANT },
    peanut: { lookat: L4.P_PLANT },
    numberseven: { lookat: L4.S_PLANT },
  },
  clock: {
    player: { lookat: async (ctx) => void (await kitSay(ctx, ctx.flag('c4Grown') ? L4.CLOCK_FIVE : ctx.flag('c4PlanKnown') ? L4.CLOCK_LATE : L4.CLOCK)) },
  },
  photo: {
    player: { lookat: async (ctx) => void (await kitSay(ctx, ctx.flag('c4Grown') ? L4.PHOTO_BIG : ctx.flag('c4ParcelOpen') ? L4.PHOTO_4 : L4.PHOTO_1)) },
  },
  // From the plan on, until Grandpa is big: "ONE drop of water" — not in this glass.
  glass: {
    player: {
      lookat: async (ctx) => void (await kitSay(ctx, dropWanted(ctx.state) ? L4.GLASS_DROP : L4.GLASS)),
      get pickup() {
        return dropWanted(engine.state) ? L4.GLASS_DROP : undefined;
      },
      get use() {
        return dropWanted(engine.state) ? L4.GLASS_DROP : undefined;
      },
    },
  },
  homework: { player: { lookat: L4.HOMEWORK } },
  carpet: { player: { lookat: L4.CARPET } },
  '*': {
    peanut: { lookat: L4.P_ROOM },
    numberseven: { lookat: L4.S_ROOM },
  },
};
C4_TABLE.doorleaf = C4_TABLE.door;

/** The hotspots chapter 4 hides (the parcel covers the box and the postcard)
 *  or redefines (the desk lamp, the bed's gap, the mouse hole). */
const C4_DROP = new Set(['box', 'postcard', 'lamp', 'underbed', 'mousehole']);

/** The picture shows the parcel's close-up (after a load or a new entry in the
 *  turn `c4Jump` it shows the whole room). */
const closeUpOn = (s: GameState): boolean => grandpaInParcel(s) && (engine.roomScene?.cameras.main.zoom ?? 1) > 1;

/** In the parcel's close-up Kit walks to a hotspot no further than `CLOSE_X`. */
function inCloseUp(h: HotspotDef): HotspotDef {
  const { walkTo } = h;
  if (!walkTo || (walkTo.x >= CLOSE_X.min && walkTo.x <= CLOSE_X.max)) return h;
  const near = P(Math.max(CLOSE_X.min, Math.min(CLOSE_X.max, walkTo.x)), walkTo.y);
  return {
    ...h,
    get walkTo() {
      return closeUpOn(engine.state) ? near : walkTo;
    },
  };
}

/** The chapter-4 hotspots of this room: built once, on first use. */
let c4Spots: HotspotDef[] | null = null;
function c4Hotspots(): HotspotDef[] {
  if (c4Spots) return c4Spots;
  const ch1 = (id: string): HotspotDef => HOTSPOTS.find((h) => h.id === id)!;
  const own: HotspotDef[] = [
    { ...ch1('lamp'), visible: deskLamp },
    at('underbed', t('gap under the bed', 'Spalt unter dem Bett'), R(12, 360, 218, 34), BED_SPOT, 'down', { defaultVerb: 'use', on: {} }),
    at('mousehole', t('mouse hole', 'Mauseloch'), R(256, 304, 62, 42), HOLE_SPOT, 'left', { defaultVerb: 'use', on: {} }),
    at('floorlamp', t('lamp', 'Lampe'), R(206, 396, 60, 30), LAMP_DOWN, 'left', { visible: (s) => on4(s, 'c4Lamp'), on: {} }),
    at('parcel', t('parcel', 'Paket'), R(452, 226, 92, 78), PARCEL_SPOT, 'up', { on: {} }),
  ];
  const list = [...HOTSPOTS.filter((h) => !C4_DROP.has(h.id)), ...C2_HOTSPOTS, TENDRIL3_SPOT, ...own].map(inCloseUp);
  c4Spots = [...c4PartyHotspots(), ...withC4('bedroom', list, C4_TABLE)];
  return c4Spots;
}

/** The chapter-4 layers of this room (§2.2): built once. */
let c4LayerList: LayerDef[] | null = null;
function c4Layers(): LayerDef[] {
  if (c4LayerList) return c4LayerList;
  const lamp4 = (s: GameState) => deskLamp(s);
  c4LayerList = [
    // Rain through the round window, and the roof plant's shoot out there (both under the backdrop).
    { id: 'rain4', depth: Layer.BEHIND, x: SKY.x, y: SKY.y, anim: 'bedroom-rain4' },
    { id: 'shoot4', depth: Layer.BEHIND, ...SHOOT4_BOX, svg: shoot4() },
    { id: 'backdrop', depth: Layer.BEHIND, w: BR.w, h: BR.h, svg: bedroomBg(false) },
    // Under the bed: dark, or lit by the lamp on the floor; its cable.
    { id: 'underdark4', depth: Layer.BEHIND, ...UNDERDARK_BOX, svg: underDark4(), visible: (s) => !on4(s, 'c4Lamp') },
    { id: 'lightcone4', depth: Layer.BEHIND, ...LIGHTCONE_BOX, svg: lightCone4(), visible: (s) => on4(s, 'c4Lamp') },
    { id: 'cable4', depth: Layer.BEHIND, ...CABLE_BOX, svg: cable4(), visible: (s) => on4(s, 'c4Lamp') },
    { id: 'duvetlump4', depth: Layer.BEHIND, ...DUVET_BOX, svg: duvetLump4(), alpha: 0 },
    { id: 'poster', depth: Layer.BEHIND, ...POSTER_BOX, svg: (s) => poster(flag(s, 'tootSeen')) },
    { id: 'shelfbooks', depth: Layer.BEHIND, ...SHELFBOOKS_BOX, svg: (s) => shelfBooks(flag(s, 'tootSeen')) },
    { id: 'books', depth: Layer.BEHIND, ...BOOKS_BOX, svg: floorBooks(), visible: (s) => flag(s, 'tootSeen') },
    { id: 'lamp', depth: Layer.BEHIND, ...LAMP_BOX, svg: lamp(), visible: lamp4 },
    { id: 'lampglow', depth: Layer.BEHIND, ...LAMPGLOW_BOX, svg: lampGlow(), visible: (s) => lampOn && lamp4(s) },
    { id: 'alarmclock', depth: Layer.BEHIND, ...CLOCK_BOX, svg: alarmClock() },
    { id: 'clock4', depth: Layer.BEHIND, ...CLOCK_BOX, svg: (s) => (on4(s, 'c4Grown') ? clockC2(5, 0) : on4(s, 'c4PlanKnown') ? clockC2(4, 20) : clockC2(4, 0)) },
    { id: 'clockhand', depth: Layer.BEHIND, x: CLOCK_BOX.x, y: CLOCK_BOX.y, anim: 'bedroom-second' },
    // The parcel on the desk; once open, its front over tiny Grandpa's feet; the straw of S2.
    { id: 'parcel4', depth: Layer.BEHIND, ...PARCEL_BOX, svg: (s) => parcel4(on4(s, 'c4ParcelOpen')) },
    { id: 'parcelfront4', depth: PARCEL_FRONT_DEPTH, ...PARCEL_BOX, svg: parcelFront4(), visible: (s) => on4(s, 'c4ParcelOpen') },
    { id: 'straw4', depth: PARCEL_FRONT_DEPTH + 1, ...STRAW_BOX, svg: straw4(), alpha: 0 },
    { id: 'dooropen', depth: Layer.BEHIND, ...DOOR_BOX, svg: doorOpen(), visible: (s) => !flag(s, 'doorClosed') },
    { id: 'doorclosed', depth: Layer.BEHIND, ...DOOR_BOX, svg: doorClosed(), visible: (s) => flag(s, 'doorClosed') },
    ...c2Layers(),
    // S33: Seven's giant shadow on the wall above the bed, over what hangs there (shown by the scene only).
    { id: 'sevenshadow4', depth: Layer.BEHIND, ...SHADOW4_BOX, svg: sevenShadow4(false), alpha: 0 },
    { id: 'sevenshadow4w', depth: Layer.BEHIND, ...SHADOW4_BOX, svg: sevenShadow4(true), alpha: 0 },
    // S18, S21 at the mouse hole; S3's skidding phone (shown by the scenes only).
    { id: 'holedust4', depth: 360, ...HOLEDUST4_BOX, svg: holeDust4(), alpha: 0 },
    { id: 'marble4', depth: 345, ...MARBLE4_BOX, svg: marble4(), alpha: 0 },
    { id: 'skid4', depth: 441, ...SKID_BOX, svg: skid4(), alpha: 0 },
    { id: 'chair', depth: 385, ...CHAIR_BOX, svg: chair() },
    // The lamp on the floor at the foot of the bed (Kit walks behind it).
    { id: 'floorlamp4', depth: 421, ...FLOORLAMP_BOX, svg: floorLamp4(), visible: (s) => on4(s, 'c4Lamp') },
    // The rainy afternoon's light, on the actors too; the tutorial's arrow over it.
    { id: 'rain4tint', depth: Layer.FRONT, w: BR.w, h: BR.h, svg: rainTint4() },
    { id: 'arrow4', depth: Layer.FRONT, ...arrow4Box(87), svg: arrow4(87), visible: arrowWanted },
  ];
  return c4LayerList;
}

/** The chapter-4 assets: the rain frames on top of the room's own, and the casts (c4.ts). */
function c4Assets(): AssetManifest {
  return withC4Casts(
    {
      svgImages: [...(BASE_ASSETS.svgImages ?? []), ...RAIN4_FRAMES],
      anims: [...(BASE_ASSETS.anims ?? []), { key: 'bedroom-rain4', textures: RAIN4_FRAMES.map((f) => f.key), frameRate: 5 }],
    },
    'bedroom'
  );
}

/** The chapter-4 ambients: the shared ones (c4.ts) and this room's. */
const C4_BEDROOM_AMBIENTS: AmbientDef[] = [...C4_AMBIENTS, starter4, shadowPoll, arrowBob, shootSway];

// ---- the room -----------------------------------------------------------------------------------

const OWN_ACTORS: RoomActorPlacement[] = [
  { id: 'mouse', x: OFF, y: MOUSE_AT.y, facing: 'right' },
  { id: 'peanut', x: OFF, y: BR.peanut.y },
  { id: 'peanutonkit', x: OFF, y: 400 },
  // Voices: Peanut on the shelf (the speech sits just above him), Grandma
  // downstairs (through the door), Dad singing at the ceiling.
  { id: 'peanutvoice', x: BR.peanut.x, y: 388 },
  { id: 'grandmavoice', x: 878, y: 352 },
  { id: 'dadvoice', x: 480, y: 130 },
];

const BASE_ASSETS: AssetManifest = {
  svgImages: [...PEANUT_FRAMES, ...CLOCKHAND_FRAMES],
  anims: [
    { key: 'bedroom-peanutshelf', textures: ['bedroom-peanut-0'], frameRate: 1 },
    { key: 'bedroom-peanutblink', textures: ['bedroom-peanut-1', 'bedroom-peanut-0'], frameRate: 7, repeat: 0 },
    { key: 'bedroom-peanutflap', textures: ['bedroom-peanut-2', 'bedroom-peanut-0', 'bedroom-peanut-2', 'bedroom-peanut-0'], frameRate: 9, repeat: 0 },
    { key: 'bedroom-second', textures: CLOCKHAND_FRAMES.map((f) => f.key), frameRate: 1 },
  ],};

/** The room's layers in chapters 1–3. */
const BASE_LAYERS: LayerDef[] = [
  // The view through the round window, and a pigeon out there (both under the backdrop).
  { id: 'sky', depth: Layer.BEHIND, x: SKY.x, y: SKY.y, w: SKY.w, h: SKY.h, svg: sky() },
  { id: 'pigeon', depth: Layer.BEHIND, x: 600, y: 40, w: PIGEON.w, h: PIGEON.h, svg: pigeon() },
  { id: 'backdrop', depth: Layer.BEHIND, w: BR.w, h: BR.h, svg: bedroomBg() },
  { id: 'footprints', depth: Layer.BEHIND, ...FOOTPRINTS_BOX, svg: footprints(), visible: (s) => !flag(s, 'peanutFound') },
  { id: 'chocolate', depth: Layer.BEHIND, ...CHOCOLATE_BOX, svg: chocolate(), visible: (s) => !flag(s, 'chocolateTaken') },
  { id: 'chocoglint', depth: Layer.BEHIND, ...GLINT, svg: glint(), alpha: 0, visible: (s) => !flag(s, 'chocolateTaken') },
  { id: 'tie', depth: Layer.BEHIND, ...TIE_BOX, svg: tieEnd(), visible: (s) => !flag(s, 'tieFound') },
  { id: 'poster', depth: Layer.BEHIND, ...POSTER_BOX, svg: (s) => poster(flag(s, 'tootSeen')) },
  { id: 'shelfbooks', depth: Layer.BEHIND, ...SHELFBOOKS_BOX, svg: (s) => shelfBooks(flag(s, 'tootSeen')) },
  { id: 'peanutshelf', depth: Layer.BEHIND, x: PEANUT_BOX.x, y: PEANUT_BOX.y, anim: 'bedroom-peanutshelf', visible: (s) => !flag(s, 'peanutFound') },
  { id: 'books', depth: Layer.BEHIND, ...BOOKS_BOX, svg: floorBooks(), visible: (s) => flag(s, 'tootSeen') },
  { id: 'lamp', depth: Layer.BEHIND, ...LAMP_BOX, svg: lamp() },
  { id: 'lampglow', depth: Layer.BEHIND, ...LAMPGLOW_BOX, svg: lampGlow(), visible: () => lampOn },
  { id: 'alarmclock', depth: Layer.BEHIND, ...CLOCK_BOX, svg: alarmClock() },
  C2_CLOCK,
  { id: 'clockhand', depth: Layer.BEHIND, x: CLOCK_BOX.x, y: CLOCK_BOX.y, anim: 'bedroom-second' },
  { id: 'dooropen', depth: Layer.BEHIND, ...DOOR_BOX, svg: doorOpen(), visible: (s) => !flag(s, 'doorClosed') },
  { id: 'doorclosed', depth: Layer.BEHIND, ...DOOR_BOX, svg: doorClosed(), visible: (s) => flag(s, 'doorClosed') },
  { id: 'bag', depth: Layer.BEHIND, ...BAG_BOX, svg: schoolBag(), visible: (s) => flag(s, 'doorClosed') && !flag(s, 'bagTaken') },
  // Chapter 2: the hatch, its cord and ladder, Dad's cameo, the dust.
  ...c2Layers(),
  // The chair: Kit walks behind it.
  { id: 'chair', depth: 385, ...CHAIR_BOX, svg: chair() },
  // Peanut's hop from the shelf into Kit's hair (shown by the scene only).
  { id: 'hop', depth: Layer.FRONT, x: PEANUT_BOX.x, y: PEANUT_BOX.y, anim: 'bedroom-peanutshelf', visible: () => false },
  { id: 'sunbeam', depth: Layer.FRONT, w: BR.w, h: BR.h, svg: sunbeam(), alpha: 0.25 },
  { id: 'dust', depth: Layer.FRONT, w: BR.w, h: BR.h, svg: dust(), alpha: 0.9 },
  // Kit's thought bubble in the opening (placed and shown by the scene only).
  { id: 'thoughtcloud', depth: Layer.FRONT, x: 0, y: 0, w: THOUGHT.w, h: THOUGHT.h, svg: thoughtCloud(), alpha: 0 },
  { id: 'thoughtwater', depth: Layer.FRONT, x: 0, y: 0, w: THOUGHT_GLASS.w, h: THOUGHT_GLASS.h, svg: thoughtGlass(true), alpha: 0 },
  { id: 'thoughtempty', depth: Layer.FRONT, x: 0, y: 0, w: THOUGHT_GLASS.w, h: THOUGHT_GLASS.h, svg: thoughtGlass(false), alpha: 0 },
  { id: 'thoughtcapsule', depth: Layer.FRONT, x: 0, y: 0, w: THOUGHT_CAPSULE.w, h: THOUGHT_CAPSULE.h, svg: thoughtCapsule(), alpha: 0 },
  // The opening scene: a black screen, and the alarm's RRRING over it.
  { id: 'blackout', depth: Layer.FRONT, w: BR.w, h: BR.h, svg: `<rect width="${BR.w}" height="${BR.h}" fill="#000000"/>`, visible: (s) => !s.getFlag('once:intro') },
  { id: 'ring', depth: Layer.FRONT, ...RING_BOX, svg: ringText(), visible: () => false },
];

// ---- chapter 5 (chapter5-spec.md H2): the frame; its scene comes in through `c5Hooks` ----

const c5Spots = lazy5(() => c5Hotspots({ old: c4Hotspots(), table: {} }));
/** Chapter 4's room without the rain, the tutorial's arrow and the plant (it has said goodbye). */
const c5Layers = lazy5((): LayerDef[] => [
  { id: 'sky', depth: Layer.BEHIND, x: SKY.x, y: SKY.y, w: SKY.w, h: SKY.h, svg: sky() },
  ...c4Layers().filter((l) => !['rain4', 'rain4tint', 'shoot4', 'arrow4', 'tendril3'].includes(l.id)),
]);

const room: RoomDef = {
  id: 'bedroom',
  name: t("Kit's bedroom", 'Kits Zimmer'),
  size: { w: BR.w, h: BR.h },
  // Chapter 4 has its own layer list (§2.2); chapters 1–3 the one below.
  get layers() {
    if (c5(engine.state)) return c5Layers();
    return c4s(engine.state) ? c4Layers() : BASE_LAYERS;
  },

  walkArea: [
    P(258, 346), P(360, 346), P(362, 356), P(604, 356), P(606, 346), P(846, 346),
    P(860, 343), P(897, 354), P(958, 373), P(956, 445), P(8, 445), P(8, 402), P(246, 402),
  ],
  // The chair's legs.
  holes: [[P(450, 364), P(516, 364), P(516, 390), P(450, 390)]],
  // A little bigger than the spec's 0.92 → 1.12: Kit (a kid) next to kid-sized
  // furniture, and her head at about two thirds of the door.
  scaling: { yTop: 340, scaleTop: 1.01, yBottom: 445, scaleBottom: 1.23 },

  entries: {
    start: { x: 230, y: 405, facing: 'down' },
    door: { x: 880, y: 405, facing: 'left' },
    // Chapter 2: down the ladder from the attic.
    ladder: { x: 806, y: 404, facing: 'down' },
    // Chapter 4 (§2.2): at the parcel (the start), out from under the bed, out of the mouse hole.
    desk: { x: 470, y: 400, facing: 'up' },
    underbed: { x: 150, y: 420, facing: 'down' },
    hole: { x: 300, y: 362, facing: 'right' },
  },

  // Chapter 2 adds Wanda, Number Seven and the phone voices (spec §2.2).
  get actors() {
    // Chapter 4: the party, tiny Grandpa and the chapter's voices (c4.ts).
    if (c5(engine.state)) return withC5Actors(OWN_ACTORS);
    if (c4s(engine.state)) return withC4Actors(OWN_ACTORS, 'bedroom');
    if (!engine.state?.getFlag('c2Started')) return OWN_ACTORS;
    // Chapter 3: the plant's voice under the hatch.
    return withC2Actors(engine.state.getFlag('c3Started') ? [...OWN_ACTORS, { id: 'sprout', x: SPROUT_C3.x, y: SPROUT_C3.y }] : OWN_ACTORS);
  },

  // Chapter 4: the rain (c4.ts's `c4Music` starts it on entry too).
  get music() {
    if (c5(engine.state)) return c5Music(engine.state, 'bedroom');
    return c4s(engine.state) ? 'c4-rain' : 'home';
  },

  // Wanda's casts and Kit's phone poses only in chapter 2 (chapter 1 boots without them).
  get assets() {
    if (c5(engine.state)) return withC5Casts(c4Assets(), 'bedroom');
    if (c4s(engine.state)) return c4Assets();
    return engine.state?.getFlag('c2Started') ? withC2Casts(BASE_ASSETS) : BASE_ASSETS;
  },


  async onEnter(ctx) {
    dropTurn();
    if (c5(ctx.state)) return c5Enter(ctx, 'bedroom');
    if (c4(ctx.state)) {
      ctx.layerObj('tendril3')
        .setOrigin((TENDRIL3_PIVOT.x - TENDRIL3_BOX.x) / TENDRIL3_BOX.w, (TENDRIL3_PIVOT.y - TENDRIL3_BOX.y) / TENDRIL3_BOX.h)
        .setPosition(TENDRIL3_PIVOT.x, TENDRIL3_PIVOT.y)
        .setAngle(0);
      return c4Enter(ctx, 'bedroom');
    }
    c3Items(ctx);
    // The plant's shoot sways round the hatch's edge.
    ctx.layerObj('tendril3')
      .setOrigin((TENDRIL3_PIVOT.x - TENDRIL3_BOX.x) / TENDRIL3_BOX.w, (TENDRIL3_PIVOT.y - TENDRIL3_BOX.y) / TENDRIL3_BOX.h)
      .setPosition(TENDRIL3_PIVOT.x, TENDRIL3_PIVOT.y)
      .setAngle(0);
    // The lamp wobbles round its foot.
    ctx.layerObj('lamp')
      .setOrigin((LAMP_FOOT.x - LAMP_BOX.x) / LAMP_BOX.w, (LAMP_FOOT.y - LAMP_BOX.y) / LAMP_BOX.h)
      .setPosition(LAMP_FOOT.x, LAMP_FOOT.y);
    shelfLocked = false;
    bagCalled = false;
    lastBusy = Date.now();
    await restMouse(ctx);
    if (c2(ctx.state)) await c2Enter(ctx);
    await upStairs(ctx);
    if (c3(ctx.state)) {
      ctx.place('mumvoice', OFF, 400);
      await ctx.once('c3Bedroom', c3FirstEntry);
      giveRoofTurn(ctx);
      return;
    }
    if (!c2(ctx.state)) {
      await ctx.once('intro', intro);
      if (introRestDue(ctx.state)) giveTurn(ctx, INTRO_TURN);
    }
    else await ctx.once('c2Bedroom', c2FirstEntry);
  },

  async onExit(ctx) {
    dropTurn();
    // Leaving opens the door again.
    ctx.setFlag('doorClosed', false);
    if (c5(ctx.state)) return c5Exit(ctx, 'bedroom');
    if (c4(ctx.state)) await c4Exit(ctx, 'bedroom');
  },

  // Chapter 4 has its own ambients (the shared ones of c4.ts and this room's).
  get ambients() {
    if (c5(engine.state)) return C5_AMBIENTS;
    return c4s(engine.state) ? C4_BEDROOM_AMBIENTS : BASE_AMBIENTS;
  },

  // Chapter 4: every hotspot through withC4 (R1), with the party's own.
  get hotspots() {
    if (c5(engine.state)) return c5Spots();
    return c4s(engine.state) ? c4Hotspots() : BASE_HOTSPOTS;
  },
};

/** The room's ambients in chapters 1–3. */
const BASE_AMBIENTS: AmbientDef[] = [
    {
      // The opening's rest after the player's turn.
      every: [200, 200],
      run: async (ctx) => {
        if (!turnTaken(ctx, INTRO_TURN)) return;
        await ctx.cutscene(async (c) => {
          await c.once('introGlass', introRest);
        });
      },
    },
    {
      // Dust motes drift in the sunbeam.
      every: [50, 200],
      run: async (ctx) => {
        const o = ctx.layerObj('dust');
        await ctx.tween(o, { y: -12, alpha: 0.45, ease: 'Sine.easeInOut' }, 4200, NOSKIP);
        await ctx.tween(o, { y: 0, alpha: 0.95, ease: 'Sine.easeInOut' }, 4200, NOSKIP);
      },
    },
    {
      // A pigeon lands on the window ledge outside, looks in and flies off.
      every: [20000, 35000],
      run: async (ctx) => {
        const o = ctx.layerObj('pigeon');
        const ledgeY = 197 - PIGEON.h;
        o.setFlipX(true).setPosition(590, 60);
        await ctx.tween(o, { x: 540, y: 120, ease: 'Sine.easeIn' }, 700, NOSKIP);
        await ctx.tween(o, { x: 492, y: ledgeY, ease: 'Quad.easeOut' }, 600, NOSKIP);
        await ctx.tween(o, { y: ledgeY - 4, yoyo: true }, 120, NOSKIP);
        await ctx.wait(900);
        o.setFlipX(false);
        await ctx.tween(o, { x: 498 }, 300, NOSKIP);
        await ctx.wait(1200);
        o.setFlipX(true);
        await ctx.tween(o, { y: ledgeY - 4, yoyo: true }, 120, NOSKIP);
        await ctx.wait(1400);
        await ctx.tween(o, { x: 380, y: 50, ease: 'Sine.easeIn' }, 900, NOSKIP);
        o.setPosition(600, 40);
      },
    },
    {
      // The sixth elephant blinks and flaps an ear.
      every: [4000, 8000],
      run: async (ctx) => {
        if (ctx.flag('peanutFound') || shelfLocked) return;
        shelfSprite(ctx).play(Math.random() < 0.55 ? 'bedroom-peanutblink' : 'bedroom-peanutflap');
      },
    },
    {
      // The chocolate glints in the dark under the bed.
      every: [1600, 3400],
      run: async (ctx) => {
        if (ctx.flag('chocolateTaken')) return;
        const o = ctx.layerObj('chocoglint');
        await ctx.tween(o, { alpha: 1 }, 160, NOSKIP);
        await ctx.tween(o, { alpha: 0 }, 420, NOSKIP);
      },
    },
    {
      // The tie end jerks: the mouse is tugging at it.
      every: [2500, 6000],
      run: async (ctx) => {
        if (ctx.flag('tieFound') || ctx.busy) return;
        const o = ctx.layerObj('tie');
        for (let k = Math.random() < 0.5 ? 1 : 2; k > 0; k--) {
          await ctx.tween(o, { x: TIE_BOX.x - 5 }, 90, NOSKIP);
          await ctx.tween(o, { x: TIE_BOX.x }, 170, NOSKIP);
        }
      },
    },
    {
      // After B2 the mouse, wrapped in the gold paper, peeks out now and then.
      every: [7000, 14000],
      run: async (ctx) => {
        if (ctx.busy || !mouseHome(ctx.state)) return;
        await ctx.animate('mouse', 'peek');
        await ctx.wait(1700);
        if (mouseHome(ctx.state)) await ctx.animate('mouse', 'wrapped');
      },
    },
    {
      // Hint: with the chocolate in hand near the hole, the mouse's nose twitches.
      every: [1200, 1800],
      run: async (ctx) => {
        if (ctx.busy || ctx.flag('tieFound') || !ctx.hasItem('chocolate')) return;
        if (Date.now() - lastSniff < 15000) return;
        const p = ctx.player;
        if (p.x > 390 || p.y > 405) return;
        await callOut(ctx, 1000, 0, async () => {
          lastSniff = Date.now();
          ctx.place('mouse', MOUSE_AT.x, MOUSE_AT.y, 'right');
          await ctx.animate('mouse', 'peek');
          await ctx.say('mouse', t('Sniff, sniff.', 'Schnupper, schnupper.'));
        });
        // The sniff invites the trade: if Kit gave the chocolate meanwhile, that
        // scene owns the mouse. Back to the hole (or away) once the room is calm.
        if (await calmAgain(ctx)) await restMouse(ctx);
      },
    },
    {
      // After the toot the elephant lamp keeps wobbling.
      every: [2400, 4600],
      run: async (ctx) => {
        if (!ctx.flag('tootSeen') || ctx.busy) return;
        await swingLamp(ctx, false);
      },
    },
    {
      // Dad sings, faintly (while the hatch is stuck, the chapter-2 one below sings).
      every: [40000, 60000],
      run: async (ctx) => {
        if (introRestDue(ctx.state) || hatchStuck(ctx.state) || (c3(ctx.state) && ctx.flag('c3DadOut'))) return;
        await callOut(ctx, 2500, 15000, () => ctx.say('dadvoice', t('La la la…', 'La la la …')));
      },
    },
    {
      // Grandma calls from downstairs — whatever is still relevant; the bag
      // first (see bagCalled). Not in chapter 2: she is at school.
      every: [35000, 50000],
      run: async (ctx) => {
        if (c2(ctx.state) || introRestDue(ctx.state)) return;
        await callOut(ctx, 2500, 15000, async () => {
          const callBag = () => {
            bagCalled = true;
            return ctx.say('grandmavoice', t('Kit! Your school bag is behind the door!', 'Kit! Deine Schultasche ist hinter der Tür!'));
          };
          if (!ctx.flag('bagTaken') && !bagCalled) return callBag();
          const calls: Array<() => Promise<void>> = [];
          if (!ctx.flag('bagTaken')) calls.push(callBag);
          if (!ctx.flag('tieFound')) {
            calls.push(async () => {
              await ctx.say('grandmavoice', t("Kit! Where's your tie? Is it under the bed? Behind the cupboard? On the lamp?", 'Kit! Wo ist deine Krawatte? Ist sie unter dem Bett? Hinter dem Schrank? Auf der Lampe?'));
              // The hint only if the player is still listening (no click meanwhile).
              if (ctx.easyMode && calmFor(ctx, 500)) await ctx.say('grandmavoice', t('Is it in the mouse hole?', 'Ist sie im Mauseloch?'));
            });
          }
          calls.push(() => ctx.say('grandmavoice', t("Kit! It's late! Breakfast!", 'Kit! Es ist spät! Frühstück!')));
          await pick(calls)();
        });
      },
    },
    {
      // Chapter 2: Dad sings and the stuck hatch rattles (B2's hint).
      every: [15000, 25000],
      run: c2HatchAmbient,
    },
    {
      // Chapter 3: the plant's shoot sways in the hatch.
      every: [4000, 4000],
      run: async (ctx) => {
        if (!c3(ctx.state) || ctx.busy) return;
        await swayTendril(ctx, 1, NOSKIP);
      },
    },
    roofStarter,
    {
      // Notes when the room was last busy, for the talking ambients above.
      every: [200, 300],
      run: async (ctx) => {
        if (ctx.busy) lastBusy = Date.now();
      },
    },
];

/** The room's hotspots in chapters 1–3. */
const BASE_HOTSPOTS: HotspotDef[] = [...HOTSPOTS.map(withC2).map(withC3), ...C2_HOTSPOTS.map(withC3), TENDRIL3_SPOT];

// ---- items --------------------------------------------------------------------------------------

async function lookPeanut(ctx: ScriptContext): Promise<void> {
  const likes = !!ctx.flag('peanutBought');
  const mice = !!ctx.flag('tootSeen');
  const en = "This is Peanut. He's from India. He's one day old." + (likes ? ' He likes peanuts.' : '') + (mice ? " He doesn't like mice." : '');
  const de = 'Das ist Peanut. Er kommt aus Indien. Er ist einen Tag alt.' + (likes ? ' Er mag Erdnüsse.' : '') + (mice ? ' Er mag keine Mäuse.' : '');
  await ctx.playerSay(t(en, de));
}

/** Use Peanut: he toots (from Kit's hair, where the room has him). */
async function peanutToots(ctx: ScriptContext): Promise<void> {
  if (inRoom(ctx, 'peanutonkit')) await peanutOnKitSays(ctx, TOOT, 'toot');
  else await ctx.playerSay(t('Peanut says: "Toot!"', 'Peanut sagt: „Töröö!“'));
}

async function wearTie(ctx: ScriptContext): Promise<void> {
  ctx.removeItem('tie');
  ctx.setFlag('tieOn');
  await ctx.repaint();
  await kit(ctx, 'I put on my tie.', 'Ich ziehe meine Krawatte an.');
}


/** The phone's lines in chapter 1, and its Look in chapter 2. */
const PHONE_LOOK = t('My mobile phone. No calls. No messages.', 'Mein Handy. Keine Anrufe. Keine Nachrichten.');
const PHONE_USE = t('Who can I phone? Grandpa is in India.', 'Wen kann ich anrufen? Opa ist in Indien.');
const PHONE_LOOK_C2 = t('My mobile phone. I can phone Grandpa, Mum and Dad.', 'Mein Handy. Ich kann Opa, Mama und Papa anrufen.');
/** From the canal on the school is in the phone book. */
const PHONE_LOOK_CANAL = t('My mobile phone. I can phone Grandpa, Mum, Dad and the school.', 'Mein Handy. Ich kann Opa, Mama, Papa und die Schule anrufen.');

const ITEMS: Record<string, ItemDef> = {
  phone: {
    id: 'phone',
    name: t('mobile phone', 'Handy'),
    icon: 'icon-phone',
    // Chapter 2 (`c2Started`, spec §1.7): Kit can phone, and "Use" calls at once.
    // Chapter 4, in the bedroom once the phone is Kit's again and before the
    // lamp: "Use" takes it in hand, so that "Use phone with bed" (a torch?)
    // can be built (step 3's wrong try); a second click on it still phones.
    get useNow() {
      const s = engine.state;
      if (!s?.getFlag('c2Started')) return false;
      return !(c4s(s) && s.currentRoom === 'bedroom' && on4(s, 'c4PhoneFound') && !on4(s, 'c4Lamp'));
    },
    lookAt: async (ctx) => ctx.playerSay(!ctx.state.getFlag('c2Started') ? PHONE_LOOK : ctx.state.getFlag('canalSeen') ? PHONE_LOOK_CANAL : PHONE_LOOK_C2),
    use: async (ctx) => (ctx.state.getFlag('c2Started') ? phoneUse(ctx) : ctx.playerSay(PHONE_USE)),
  },
  peanut: {
    id: 'peanut',
    name: t('Peanut', 'Peanut'),
    icon: 'icon-peanut',
    lookAt: lookPeanut,
    // Chapter 4: Peanut toots from Kit's head (spec §3).
    use: async (ctx) => (c4(ctx.state) ? peanutSay4(ctx, C4_LINES.TOOT, 'toot') : peanutToots(ctx)),
    combine: {
      chocolate: t('No! Chocolate is for the mouse.', 'Nein! Die Schokolade ist für die Maus.'),
      tie: t('Peanut in a tie? Funny. But no.', 'Peanut mit Krawatte? Lustig. Aber nein.'),
    },
  },
  chocolate: {
    id: 'chocolate',
    name: t('chocolate', 'Schokolade'),
    icon: 'icon-chocolate',
    lookAt: t('Old chocolate in gold paper. From Christmas.', 'Alte Schokolade in Goldpapier. Von Weihnachten.'),
    use: t("It's very old. From Christmas. No, thank you.", 'Sie ist sehr alt. Von Weihnachten. Nein, danke.'),
  },
  tie: {
    id: 'tie',
    name: t('tie', 'Krawatte'),
    icon: 'icon-tie',
    lookAt: t('My school tie. Red and yellow.', 'Meine Schulkrawatte. Rot und gelb.'),
    useNow: true,
    use: wearTie,
  },
};

export const BEDROOM: RoomModule = {
  room,
  items: ITEMS,
  dialogs: { peanutMeet, c4Where },
  icons: BEDROOM_ICONS,
  devScenes: [
    devScene('bedroom', 'Bedroom · start', 'bedroom', 'start', {}, ['phone']),
    devScene('bedroom-intro', 'Bedroom · opening scene', 'bedroom', 'start', { 'once:intro': false, 'once:introGlass': false }, ['phone']),
    devScene('bedroom-chocolate', 'Bedroom · chocolate found, Peanut on the shelf', 'bedroom', 'start', { chocolateTaken: true }, ['phone', 'chocolate']),
    devScene('bedroom-peanut', 'Bedroom · Peanut found', 'bedroom', 'start', { peanutFound: true }, ['phone', 'peanut']),
    devScene('bedroom-door', 'Bedroom · door closed, bag on the hook', 'bedroom', 'start', { peanutFound: true, doorClosed: true }, ['phone', 'peanut']),
    devScene('bedroom-done', 'Bedroom · all done', 'bedroom', 'start', BEDROOM_DONE, ['phone', 'peanut', 'pencilcase']),
    // Chapter 2 (spec §9.4).
    devScene('c2-bedroom', 'Ch2 · bedroom, hatch shut', 'bedroom', 'door', { ...C2_SCHOOL, 'once:c2Bedroom': false, 'once:wordHatch': false }, I2),
    devScene('c2-bedroom-stuck', 'Ch2 · hatch hooked and stuck', 'bedroom', 'door', { ...C2_SCHOOL, hatchHooked: true, 'once:hatchShakes': false }, I1),
    // Chapter 3 (chapter3-spec.md §9.4).
    devScene('c3-bedroom', 'Ch3 · bedroom, Mum sleeping next door', 'bedroom', 'ladder', { ...C3_ATTIC, 'once:c3Bedroom': false }, I3A),
  ],
};
