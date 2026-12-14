import { Layer, type DialogDef, type Facing, type HotspotDef, type ItemDef, type Rect, type RoomDef, type ScriptOrLine, type Vec2 } from '../../engine/types';
import type { ScriptContext } from '../../engine/ScriptContext';
import type { GameState } from '../../engine/GameState';
import { engine } from '../../engine/Engine';
import { phoneUse } from '../c2';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { BEDROOM_DONE, devScene } from '../dev';
import {
  BAG_BOX,
  BEDROOM_ICONS,
  BOOKS_BOX,
  BR,
  CHAIR_BOX,
  CHOCOLATE_BOX,
  CLOCKHAND_FRAMES,
  CLOCK_BOX,
  DOOR_BOX,
  FOOTPRINTS_BOX,
  GLINT,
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
  TIE_BOX,
  TOYS,
  alarmClock,
  bedroomBg,
  chair,
  chocolate,
  doorClosed,
  doorOpen,
  dust,
  floorBooks,
  footprints,
  glint,
  lamp,
  lampGlow,
  pigeon,
  poster,
  ringText,
  schoolBag,
  shelfBooks,
  sky,
  sunbeam,
  tieEnd,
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
  ctx.face('player', 'right');
  await kit(ctx, "Hmm. Last night I put Grandpa's present in my glass of water. And now the glass is empty!", 'Hm. Gestern Abend habe ich Opas Geschenk in mein Glas Wasser gelegt. Und jetzt ist das Glas leer!');
  ctx.face('player', 'down');
  await kit(ctx, 'And there are small wet footprints on my carpet…', 'Und auf meinem Teppich sind kleine nasse Fußspuren …');
  await ctx.wait(500);
  await shelfPeanutSays(ctx, t('toot!', 'töröö!'), 'flap');
  ctx.face('player', 'right');
  await kit(ctx, "What's that noise?", 'Was ist das für ein Geräusch?');
  await ctx.say('grandmavoice', t("KIT! It's late! Come down for breakfast!", 'KIT! Es ist spät! Komm runter zum Frühstück!'));
}

// ---- B1: find Peanut --------------------------------------------------------------------------

/** Easy mode: on the first look at the carpet or the shelf. */
async function countHint(ctx: ScriptContext): Promise<void> {
  if (!ctx.easyMode || ctx.flag('peanutFound')) return;
  if (!(await ctx.once('bedroomCountHint'))) return;
  await kit(ctx, "I've got five elephants. Let's count them on the shelf!", 'Ich habe fünf Elefanten. Lass sie uns im Regal zählen!');
}

async function meetPeanut(ctx: ScriptContext): Promise<void> {
  // B2 came first: the big toot came from the shelf.
  if (ctx.flag('tootSeen')) {
    await kit(ctx, "You don't like the mouse, right?", 'Du magst die Maus nicht, oder?');
    await shelfPeanutSays(ctx, TOOT_SMALL, 'blink');
  }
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
  await ctx.walkTo('player', DOORWAY.x, DOORWAY.y);
  await ctx.goToRoom('kitchen', 'stairs');
}

/** Coming up the stairs from the kitchen: Kit steps in through the doorway. */
async function upStairs(ctx: ScriptContext): Promise<void> {
  const p = ctx.player;
  const entry = room.entries.door;
  if (Math.abs(p.x - entry.x) > 2 || Math.abs(p.y - entry.y) > 2) return;
  p.setPosition(DOORWAY.x, DOORWAY.y);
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
      lookat: t("Last night I put Grandpa's present in my glass of water. Now the glass is empty!", 'Gestern Abend habe ich Opas Geschenk in mein Glas Wasser gelegt. Jetzt ist das Glas leer!'),
      pickup: t("It's empty. I don't need it.", 'Es ist leer. Ich brauche es nicht.'),
    },
    onItem: { use: { peanut: waterGlass }, give: { peanut: waterGlass } },
  }),
  at('box', t('box', 'Schachtel'), R(444, 250, 64, 54), DESK_L, 'up', {
    on: {
      lookat: t(`GROW-A-PET. "Just add water. Don't add MORE water!"`, 'GROW-A-PET. „Einfach Wasser dazugeben. Gib nicht MEHR Wasser dazu!“'),
      open: t("It's empty.", 'Sie ist leer.'),
      pickup: t("It's empty.", 'Sie ist leer.'),
    },
  }),
  at('postcard', t('postcard', 'Postkarte'), R(500, 268, 38, 36), DESK_R, 'up', {
    on: {
      lookat: async (ctx) => {
        await kit(ctx, `From Grandpa: "Hello from India! Here's a present for you.`, 'Von Opa: „Hallo aus Indien! Hier ist ein Geschenk für dich.');
        await kit(ctx, 'Put it in a glass of water. Only a little bit of water! Love, Grandpa."', 'Leg es in ein Glas Wasser. Nur ein kleines bisschen Wasser! Liebe Grüße, Opa.“');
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

// ---- the room -----------------------------------------------------------------------------------

const room: RoomDef = {
  id: 'bedroom',
  name: t("Kit's bedroom", 'Kits Zimmer'),
  size: { w: BR.w, h: BR.h },
  layers: [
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
    { id: 'clockhand', depth: Layer.BEHIND, x: CLOCK_BOX.x, y: CLOCK_BOX.y, anim: 'bedroom-second' },
    { id: 'dooropen', depth: Layer.BEHIND, ...DOOR_BOX, svg: doorOpen(), visible: (s) => !flag(s, 'doorClosed') },
    { id: 'doorclosed', depth: Layer.BEHIND, ...DOOR_BOX, svg: doorClosed(), visible: (s) => flag(s, 'doorClosed') },
    { id: 'bag', depth: Layer.BEHIND, ...BAG_BOX, svg: schoolBag(), visible: (s) => flag(s, 'doorClosed') && !flag(s, 'bagTaken') },
    // The chair: Kit walks behind it.
    { id: 'chair', depth: 385, ...CHAIR_BOX, svg: chair() },
    // Peanut's hop from the shelf into Kit's hair (shown by the scene only).
    { id: 'hop', depth: Layer.FRONT, x: PEANUT_BOX.x, y: PEANUT_BOX.y, anim: 'bedroom-peanutshelf', visible: () => false },
    { id: 'sunbeam', depth: Layer.FRONT, w: BR.w, h: BR.h, svg: sunbeam(), alpha: 0.25 },
    { id: 'dust', depth: Layer.FRONT, w: BR.w, h: BR.h, svg: dust(), alpha: 0.9 },
    // The opening scene: a black screen, and the alarm's RRRING over it.
    { id: 'blackout', depth: Layer.FRONT, w: BR.w, h: BR.h, svg: `<rect width="${BR.w}" height="${BR.h}" fill="#000000"/>`, visible: (s) => !s.getFlag('once:intro') },
    { id: 'ring', depth: Layer.FRONT, ...RING_BOX, svg: ringText(), visible: () => false },
  ],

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
  },

  actors: [
    { id: 'mouse', x: OFF, y: MOUSE_AT.y, facing: 'right' },
    { id: 'peanut', x: OFF, y: BR.peanut.y },
    { id: 'peanutonkit', x: OFF, y: 400 },
    // Voices: Peanut on the shelf (the speech sits just above him), Grandma
    // downstairs (through the door), Dad singing at the ceiling.
    { id: 'peanutvoice', x: BR.peanut.x, y: 388 },
    { id: 'grandmavoice', x: 878, y: 352 },
    { id: 'dadvoice', x: 480, y: 130 },
  ],

  music: 'home',

  assets: {
    svgImages: [...PEANUT_FRAMES, ...CLOCKHAND_FRAMES],
    anims: [
      { key: 'bedroom-peanutshelf', textures: ['bedroom-peanut-0'], frameRate: 1 },
      { key: 'bedroom-peanutblink', textures: ['bedroom-peanut-1', 'bedroom-peanut-0'], frameRate: 7, repeat: 0 },
      { key: 'bedroom-peanutflap', textures: ['bedroom-peanut-2', 'bedroom-peanut-0', 'bedroom-peanut-2', 'bedroom-peanut-0'], frameRate: 9, repeat: 0 },
      { key: 'bedroom-second', textures: CLOCKHAND_FRAMES.map((f) => f.key), frameRate: 1 },
    ],
  },

  async onEnter(ctx) {
    // The lamp wobbles round its foot.
    ctx.layerObj('lamp')
      .setOrigin((LAMP_FOOT.x - LAMP_BOX.x) / LAMP_BOX.w, (LAMP_FOOT.y - LAMP_BOX.y) / LAMP_BOX.h)
      .setPosition(LAMP_FOOT.x, LAMP_FOOT.y);
    shelfLocked = false;
    bagCalled = false;
    lastBusy = Date.now();
    await restMouse(ctx);
    await upStairs(ctx);
    await ctx.once('intro', intro);
  },

  async onExit(ctx) {
    // Leaving opens the door again.
    ctx.setFlag('doorClosed', false);
  },

  ambients: [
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
      // Dad sings, faintly.
      every: [40000, 60000],
      run: async (ctx) => {
        await callOut(ctx, 2500, 15000, () => ctx.say('dadvoice', t('La la la…', 'La la la …')));
      },
    },
    {
      // Grandma calls from downstairs — whatever is still relevant; the bag
      // first (see bagCalled).
      every: [35000, 50000],
      run: async (ctx) => {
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
      // Notes when the room was last busy, for the talking ambients above.
      every: [200, 300],
      run: async (ctx) => {
        if (ctx.busy) lastBusy = Date.now();
      },
    },
  ],

  hotspots: HOTSPOTS,
};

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
const PHONE_LOOK_C2 = t('My mobile phone. I can phone Grandpa, Mum, Dad and the school.', 'Mein Handy. Ich kann Opa, Mama, Papa und die Schule anrufen.');

const ITEMS: Record<string, ItemDef> = {
  phone: {
    id: 'phone',
    name: t('mobile phone', 'Handy'),
    icon: 'icon-phone',
    // Chapter 2 (`c2Started`, spec §1.7): Kit can phone, and "Use" calls at once.
    get useNow() {
      return !!engine.state?.getFlag('c2Started');
    },
    lookAt: async (ctx) => ctx.playerSay(ctx.state.getFlag('c2Started') ? PHONE_LOOK_C2 : PHONE_LOOK),
    use: async (ctx) => (ctx.state.getFlag('c2Started') ? phoneUse(ctx) : ctx.playerSay(PHONE_USE)),
  },
  peanut: {
    id: 'peanut',
    name: t('Peanut', 'Peanut'),
    icon: 'icon-peanut',
    lookAt: lookPeanut,
    use: peanutToots,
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
  dialogs: { peanutMeet },
  icons: BEDROOM_ICONS,
  devScenes: [
    devScene('bedroom', 'Bedroom · start', 'bedroom', 'start', {}, ['phone']),
    devScene('bedroom-intro', 'Bedroom · opening scene', 'bedroom', 'start', { 'once:intro': false }, ['phone']),
    devScene('bedroom-chocolate', 'Bedroom · chocolate found, Peanut on the shelf', 'bedroom', 'start', { chocolateTaken: true }, ['phone', 'chocolate']),
    devScene('bedroom-peanut', 'Bedroom · Peanut found', 'bedroom', 'start', { peanutFound: true }, ['phone', 'peanut']),
    devScene('bedroom-door', 'Bedroom · door closed, bag on the hook', 'bedroom', 'start', { peanutFound: true, doorClosed: true }, ['phone', 'peanut']),
    devScene('bedroom-done', 'Bedroom · all done', 'bedroom', 'start', BEDROOM_DONE, ['phone', 'peanut', 'pencilcase']),
  ],
};
