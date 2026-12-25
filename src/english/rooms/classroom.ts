import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { Layer, type LayerDef, type AmbientDef, type AssetManifest, type DialogDef, type Facing, type HotspotDef, type ItemDef, type Rect, type RoomActorPlacement, type RoomDef, type Script, type ScriptOrLine, type Vec2, type VerbId } from '../../engine/types';
import { t } from '../lang';
import { stepIn } from '../moves';
import type { RoomModule } from '../module';
import { CLASSROOM5_AMBIENTS, CLASSROOM5_DIALOGS, CLASSROOM5_HIDE, CLASSROOM5_SPOTS, CLASSROOM5_TABLE, classroom5Layers } from './classroom5';
import { C2, C2_FRESH, CANTEEN_DONE, I1, I2, devScene } from '../dev';
import { EASY, closeTurn, dropTurn, easy, giveTurn, placeWanda, sevenSay, talkToWanda, turnTaken, wandaHotspot, withC2Actors, withC2Casts, wordGag } from '../c2';
import { C5_AMBIENTS, c5, c5Enter, c5Exit, c5Hotspots, c5Music, lazy5, withC5Actors, withC5Casts } from '../c5';
import { KIT_PHONE_CAST } from '../art/cast/kit';
import { PEANUT_CAT } from '../art/cast/peanut';
import { TWIGG_ACTOR } from '../art/cast/twigg';
import {
  BAG_BOX,
  BOBBING,
  BUBBLES,
  CL,
  CLASSDOOR,
  CLASSDOOR_FRAMES,
  CLOCK9_BOX,
  FISHJUMP,
  HEAD_BOX,
  MUG_BOX,
  PENCILCASE,
  PIGEON,
  POINTER_BOX,
  RING_BOX,
  TWIGG_FLY,
  TWIGG_SEAT,
  WANDA_BOX,
  WINDOW_EARS,
  WINDOW_EARS_FRAMES,
  WINDOW_ELEPHANT,
  bobbingHead,
  boardChalk,
  bubbles,
  classroomBg,
  clock9,
  desksPushed,
  dust,
  fishJump,
  frontChairs,
  frontPupil,
  kitDesk,
  local,
  mug,
  paperBall,
  peanutGiant,
  pencilCase,
  pigeon,
  pointerIcon,
  pointerUnderDesk,
  popStar,
  ringRing,
  rows,
  schoolBag,
  sunbeams,
  tankWater,
  twiggFlying,
  wandaDesk,
  wandaInRoom,
  wandaSeat,
  windowElephant,
} from '../art/classroom';

// ---- Mrs Twigg's classroom (spec 2.5; steps R1–R3 and the finale) ----------------------
//
// R1: on the first entry Mrs Twigg wants "Sorry, I'm late." (dialog twiggLate,
//     flag lateSaid).
// R2: Use "my desk" starts the talk (talkStarted): Peanut climbs out of the
//     pencil case onto the desk — too small for anyone to see. One drop of
//     water: the straw (from Wanda in the canteen) filled at the fish tank or
//     the vase, used on Peanut (peanutBig: cat size). Until then the door to the
//     canteen is open, for the straw.
// R3: the talk, seven questions (dialog talk); every right answer goes on the
//     board (boardFacts 1–7). In the rounds about Peanut, "Er… one moment,
//     please." steps out of the talk, so Peanut can be looked at (his facts);
//     Talk to Mrs Twigg or Use my desk goes on. Then talkDone and the finale: Peanut drinks the
//     fish tank, grows giant, takes Mrs Twigg out through the door; Grandpa
//     phones; the dialog title; chapterDone.
//
// The finale's steps are staged with the module variable `stage` (a room load
// starts at 0); its end state is the flag chapterDone, so an Esc or a reload
// never leaves the room half-way: talkDone without chapterDone replays it.

const P = (x: number, y: number): Vec2 => ({ x, y });
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

function at(id: string, name: string, r: Rect, walkTo: Vec2 | undefined, facing: Facing | undefined, rest: Partial<HotspotDef>): HotspotDef {
  return { id, name, rect: r, walkTo, facing, ...rest };
}

const on = (s: GameState, k: string) => !!s.getFlag(k);
const factsOf = (s: GameState) => Number(s.getFlag('boardFacts') ?? 0);

/** Finale staging (transient): which step of the finale the room shows. */
const ST = { DRUNK: 1, MUG: 2, GIANT: 3, MOUSE: 4, LIFT: 5, OUT: 6, WANDA: 7, WINDOW: 9 };
let stage = 0;
/** The step the room shows: after the chapter, all of it. */
const st = (s: GameState) => (on(s, 'chapterDone') ? 99 : stage);

const TWIGG_SPOT = P(300, 400);
const KIT_SPOT = P(CL.kitSpot.x, CL.kitSpot.y);
const PEANUT_SPOT = P(CL.peanut.x, CL.peanut.y);
const TANK_SPOT = P(828, 372);
const WINDOW_SPOT = P(872, 392);
/** Grandma after the finale: in front of Mrs Twigg's desk, clear of the mug and the vase. */
const GRANDMA_SPOT = P(268, 428);
const AWAY = P(-300, 430);
/** Where the voices sit: speech appears just above them. */
const CLASS_VOICE = P(560, 396);
const WANDA_VOICE = P(CL.wandaDesk, 440);
/** Mrs Twigg's voice on the giant elephant's head (her actor, unseen): low
 *  and to the left of the drawn figure, so the line sits beside her. */
const TWIGG_ON_HEAD = P(690, 236);
const GIANT_VOICE = P(800, 250);
/** How long the closing card stays before it fades: the game goes on under
 *  it (Kit's chapterDone lines), so it must not stay for good. */
const END_CARD_MS = 6000;

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

// ---- shared lines -----------------------------------------------------------------------

const L = {
  toot: () => t('Toot!', 'Töröö!'),
  sitDown: () => t('Sit down, please, Kit!', 'Setz dich bitte, Kit!'),
  notNow: () => t("Not now. It's for Peanut.", 'Jetzt nicht. Der ist für Peanut.'),
  tooMuch: () => t('No! Too much water!', 'Nein! Zu viel Wasser!'),
  twiggs: () => t("That's Mrs Twigg's.", 'Das gehört Frau Twigg.'),
};

/** Who asks Kit in class: Wanda from her desk, once she is there. */
const asker = (ctx: ScriptContext) => (ctx.flag('strawTaken') ? 'wandaclass' : 'classvoice');

/** Put everybody where the story has them (on every entry). */
function placeActors(ctx: ScriptContext): void {
  const s = ctx.state;
  const away = (id: string) => ctx.place(id, AWAY.x, AWAY.y);
  if (on(s, 'chapterDone')) {
    away('twigg');
    // Chapter 2: Grandma keeps the class until it goes skating with her.
    if (on(s, 'c2Started') && on(s, 'classQuiet')) away('grandma');
    else ctx.place('grandma', GRANDMA_SPOT.x, GRANDMA_SPOT.y, 'right');
  } else {
    ctx.place('twigg', TWIGG_SPOT.x, TWIGG_SPOT.y, 'down');
    away('grandma');
  }
  if (on(s, 'talkStarted') && !on(s, 'peanutBig')) ctx.place('peanut', PEANUT_SPOT.x, PEANUT_SPOT.y, 'down');
  else away('peanut');
  if (on(s, 'peanutBig') && !on(s, 'chapterDone')) ctx.place('peanutcat', PEANUT_SPOT.x, PEANUT_SPOT.y, 'down');
  else away('peanutcat');
  away('mouse');
  away('grandpavoice');
  away('peanutvoice');
  ctx.place('classvoice', CLASS_VOICE.x, CLASS_VOICE.y);
  if (on(s, 'c2Started')) placeActorsC2(ctx);
  else ctx.place('wandaclass', WANDA_VOICE.x, WANDA_VOICE.y);
}

// ---- R1: "Sorry, I'm late." ---------------------------------------------------------------

/** In front of the door from the corridor, where Kit comes in. */
const IN_DOOR = { x: 58, y: 324 };

async function arrival(ctx: ScriptContext): Promise<void> {
  await ctx.once('classroomIntro');
  ctx.face('twigg', 'left');
  await ctx.walkTo('player', 170, 420);
  ctx.face('player', 'right');
  void ctx.animate('twigg', 'point', 1400);
  await ctx.say('twigg', t("Kit Plum! It's eight fifty!", 'Kit Plum! Es ist acht Uhr fünfzig!'));
  await ctx.dialog('twiggLate');
}

/** A wrong answer to Mrs Twigg: her reply, then a nudge. */
const lateWrong =
  (reply: () => string, nudged = false): Script =>
  async (ctx) => {
    await ctx.say('twigg', reply());
    if (ctx.easyMode) {
      await ctx.say('twigg', t("When you're late, you say: \"Sorry, I'm…\"", "Wenn man zu spät kommt, sagt man: „Sorry, I'm …“"));
    } else if (!nudged) {
      // She taps her watch.
      void ctx.animate('twigg', 'point', 1200);
      await ctx.say('twigg', t('And what do you say?', 'Und was sagt man da?'));
    }
  };

const twiggLate: DialogDef = {
  id: 'twiggLate',
  start: 'main',
  nodes: {
    main: {
      choices: [
        { text: t('Hi, Mrs Twigg!', 'Hallo, Frau Twigg!'), once: true, script: lateWrong(() => t("Hi? HI? You're late, Kit!", 'Hallo? HALLO? Du kommst zu spät, Kit!')) },
        { text: t("It's Grandma's fault.", 'Oma ist schuld.'), once: true, script: lateWrong(() => t('Hmm. And what do you say?', 'Hm. Und was sagt man da?'), true) },
        {
          text: t("Sorry, I'm late.", 'Entschuldigung, dass ich zu spät komme.'),
          end: true,
          script: async (ctx) => {
            await ctx.say('twigg', t("…That's OK. Sit down, please.", '… Schon gut. Setz dich bitte.'));
            ctx.setFlag('lateSaid');
            ctx.face('twigg', 'down');
            await ctx.say('twigg', t("Let's start. Open your books at page seven.", 'Fangen wir an. Schlagt eure Bücher auf Seite sieben auf.'));
            if (ctx.easyMode) await ctx.playerSay(t("My desk is next to Wanda's desk. Let's sit down!", 'Mein Tisch ist neben Wandas Tisch. Setzen wir uns!'));
          },
        },
        { text: t("Where's my chair?", 'Wo ist mein Stuhl?'), once: true, script: lateWrong(() => t("Next to Wanda's desk. But first…?", 'Neben Wandas Tisch. Aber zuerst …?'), true) },
        { text: t('Elephants are my favourite animals.', 'Elefanten sind meine Lieblingstiere.'), once: true, script: lateWrong(() => t("…What? You're LATE, Kit!", '… Wie bitte? Du kommst ZU SPÄT, Kit!')) },
      ],
    },
  },
};

// ---- R2: one drop of water ---------------------------------------------------------------

/** What Kit thinks about the one drop, by what she has got. */
async function dropHint(ctx: ScriptContext): Promise<void> {
  if (ctx.hasItem('strawwater')) {
    await ctx.playerSay(t('My straw has got one drop of water in it. For Peanut!', 'In meinem Strohhalm ist ein Tropfen Wasser. Für Peanut!'));
  } else if (ctx.hasItem('straw')) {
    if (ctx.easyMode) await ctx.playerSay(t("One drop! A straw can carry one drop. Let's use the straw with the fish tank!", 'Ein Tropfen! Ein Strohhalm kann einen Tropfen tragen. Benutzen wir den Strohhalm mit dem Aquarium!'));
    else await ctx.playerSay(t('One drop… but how?', 'Ein Tropfen … aber wie?'));
  } else if (ctx.easyMode) {
    await ctx.playerSay(t("Wanda's straw! A straw can carry one drop. Wanda is in the canteen.", 'Wandas Strohhalm! Ein Strohhalm kann einen Tropfen tragen. Wanda ist in der Mensa.'));
  } else {
    await ctx.playerSay(t('One drop… but how? I need something small and thin.', 'Ein Tropfen … aber wie? Ich brauche etwas Kleines und Dünnes.'));
  }
}

/** Use my desk: Kit sits down, and the talk begins. */
async function startTalk(ctx: ScriptContext): Promise<void> {
  ctx.face('player', 'right');
  ctx.sfx('step');
  ctx.setFlag('talkStarted');
  await ctx.repaint();
  // The pencil case is still in her hand (the inventory) until Peanut comes out.
  ctx.layerObj('pencilcase').setAlpha(0);
  ctx.face('twigg', 'right');
  const tie = !!ctx.flag('tieOn');
  const scarf = !!ctx.flag('scarfOn');
  await ctx.say(
    'twigg',
    tie && scarf
      ? t('Tie: yes. Scarf: yes. Good.', 'Krawatte: ja. Schal: ja. Gut.')
      : t(`Tie: ${tie ? 'yes' : 'no'}. Scarf: ${scarf ? 'yes' : 'no'}. Hmm.`, `Krawatte: ${tie ? 'ja' : 'nein'}. Schal: ${scarf ? 'ja' : 'nein'}. Hm.`)
  );
  await ctx.say('twigg', t("Now, Kit. Your talk: \"My favourite animal.\" Where's your photo?", 'So, Kit. Dein Vortrag: „Mein Lieblingstier“. Wo ist dein Foto?'));
  await ctx.playerSay(t("I haven't got a photo. I've got something better!", 'Ich habe kein Foto. Ich habe etwas Besseres!'));
  // The pencil case goes on the desk and opens, and Peanut climbs out of it.
  ctx.removeItem('peanutcase');
  ctx.layerObj('pencilcase').setAlpha(1);
  ctx.sfx('open');
  ctx.place('peanut', PENCILCASE.mouth.x, PEANUT_SPOT.y, 'right');
  await ctx.animate('peanut', 'walk');
  await ctx.tween(ctx.actor('peanut').sprite, { x: PEANUT_SPOT.x }, 700);
  await ctx.animate('peanut', null);
  ctx.face('peanut', 'down');
  await ctx.say('peanut', t('toot', 'töröö'));
  await ctx.say('classvoice', t('A MOUSE!', 'EINE MAUS!'));
  await ctx.say('twigg', t("A mouse? Rule number four: don't bring animals to school!", 'Eine Maus? Regel Nummer vier: Bring keine Tiere mit in die Schule!'));
  await ctx.playerSay(t("He isn't a mouse! He's an elephant!", 'Er ist keine Maus! Er ist ein Elefant!'));
  await ctx.say('classvoice', t("An elephant? We can't see! He's very small!", 'Ein Elefant? Wir können nichts sehen! Er ist sehr klein!'));
  await ctx.say('twigg', t('Well, Kit?', 'Na, Kit?'));
  await ctx.playerSay(t("Hmm. Peanut is too small. But he's from a magic capsule. \"Just add water!\" Only a little bit… One drop!", 'Hm. Peanut ist zu klein. Aber er kommt aus einer Zauberkapsel. „Einfach Wasser dazugeben!“ Nur ein bisschen … Ein Tropfen!'));
  await dropHint(ctx);
}

/** The straw into the fish tank or the vase: one drop. */
const fillStraw: Script = async (ctx) => {
  await ctx.playerSay(t('I put the straw in the water. My finger is on top. One drop!', 'Ich stecke den Strohhalm ins Wasser. Mein Finger ist obendrauf. Ein Tropfen!'));
  ctx.removeItem('straw');
  ctx.addItem('strawwater');
  if (ctx.flag('talkStarted') && ctx.easyMode) await ctx.playerSay(t("Now let's use the straw with Peanut!", 'Jetzt benutzen wir den Strohhalm mit Peanut!'));
};

/** The drop lands on Peanut: plip… POP! As big as a cat. */
async function growPeanut(ctx: ScriptContext): Promise<void> {
  ctx.face('player', 'right');
  await ctx.playerSay(t('One drop for you, Peanut…', 'Ein Tropfen für dich, Peanut …'));
  ctx.removeItem('strawwater');
  ctx.sfx('step');
  await ctx.wait(700);
  ctx.sfx('zap');
  ctx.flash(0xffffff, 300);
  ctx.shake(400, 0.008);
  // The POP! star bursts from its centre. It is shown by alpha (no `visible`
  // condition), so the repaint below leaves it alone.
  const pop = ctx.layerObj('pop');
  const [sx, sy] = [pop.scaleX, pop.scaleY];
  pop.setOrigin(0.5).setPosition(POP_BOX.x + POP_BOX.w / 2, POP_BOX.y + POP_BOX.h / 2).setScale(sx * 0.4, sy * 0.4).setAlpha(1);
  void ctx.tween(pop, { scaleX: sx, scaleY: sy, ease: 'Back.Out' }, 300);
  ctx.setFlag('peanutBig');
  ctx.place('peanut', AWAY.x, AWAY.y);
  ctx.place('peanutcat', PEANUT_SPOT.x, PEANUT_SPOT.y, 'down');
  await ctx.repaint();
  await ctx.wait(700);
  await ctx.tween(pop, { alpha: 0 }, 250);
  pop.setAlpha(0).setScale(sx, sy).setOrigin(0).setPosition(POP_BOX.x, POP_BOX.y);
  await ctx.say('peanutcat', L.toot());
  await ctx.say('classvoice', t('WOOOW!', 'WOOOW!'));
  ctx.face('twigg', 'right');
  await ctx.say('twigg', t('An elephant… a real elephant!', 'Ein Elefant … ein echter Elefant!'));
  await ctx.say('twigg', t('Elephants are my favourite animals.', 'Elefanten sind meine Lieblingstiere.'));
  await runTalk(ctx);
}

// ---- R3: the talk -------------------------------------------------------------------------

/** Easy mode: Kit looks at Peanut before she answers a question about him. */
const GLANCE: Record<number, () => string> = {
  3: () => t('Hmm, his name… Peanut!', 'Hm, sein Name … Peanut!'),
  4: () => t('Hmm, Peanut… India?', 'Hm, Peanut … Indien?'),
  5: () => t('Hmm, Peanut… one day?', 'Hm, Peanut … ein Tag?'),
  6: () => t('Hmm, Peanut… peanuts?', 'Hm, Peanut … Erdnüsse?'),
  7: () => t('Hmm, Peanut… mice?', 'Hm, Peanut … Mäuse?'),
};

/** Ask the question of a round (again, after a wrong answer). */
async function ask(ctx: ScriptContext, n: number, again = false): Promise<void> {
  switch (n) {
    case 1:
      if (again) await ctx.say('twigg', t('Tell us about yourself, Kit.', 'Erzähl uns von dir, Kit.'));
      else await ctx.say('twigg', t('Kit, tell us about yourself. Then tell us about your elephant.', 'Kit, erzähl uns von dir. Dann erzähl uns von deinem Elefanten.'));
      break;
    case 2:
      await ctx.say(asker(ctx), t('How old are you?', 'Wie alt bist du?'));
      break;
    case 3:
      await ctx.say('twigg', t("Now tell us about your elephant. What's his name?", 'Jetzt erzähl uns von deinem Elefanten. Wie heißt er?'));
      if (ctx.easyMode && !again) await ctx.say('twigg', t('Look at Peanut, Kit. What do you know about him?', 'Schau Peanut an, Kit. Was weißt du über ihn?'));
      break;
    case 4:
      await ctx.say(asker(ctx), t('Where is he from?', 'Woher kommt er?'));
      break;
    case 5:
      await ctx.say('classvoice', t('How old is he?', 'Wie alt ist er?'));
      break;
    case 6:
      await ctx.say('classvoice', t('What does he like?', 'Was mag er?'));
      break;
    case 7:
      await ctx.say('twigg', t("And what doesn't he like?", 'Und was mag er nicht?'));
      break;
  }
  if (ctx.easyMode && GLANCE[n]) {
    ctx.face('player', 'right');
    await ctx.playerSay(GLANCE[n]());
  }
}

/** A right answer: Mrs Twigg writes it on the board (`extra`: what is said
 *  about it before she asks Kit to go on). */
const right =
  (n: number, extra?: Script): Script =>
  async (ctx) => {
    ctx.face('twigg', 'up');
    ctx.sfx('step');
    ctx.setFlag('boardFacts', n);
    await ctx.repaint();
    await ctx.wait(350);
    ctx.sfx('step');
    ctx.face('twigg', 'right');
    if (extra) await extra(ctx);
    if (n < 7) {
      await ctx.say('twigg', t('Good! Please go on.', 'Gut! Bitte mach weiter.'));
      await ask(ctx, n + 1);
    } else {
      await ctx.say('twigg', t('Fantastic, Kit! Ten out of ten!', 'Fantastisch, Kit! Zehn von zehn Punkten!'));
      ctx.setFlag('talkDone');
    }
  };

/** Round 4: India, and out of a capsule. */
const capsuleFact: Script = async (ctx) => {
  await ctx.playerSay(t("And he's from a magic capsule. From my grandpa!", 'Und er kommt aus einer Zauberkapsel. Von meinem Opa!'));
  await ctx.say('twigg', t("A magic capsule? Hmm. I haven't got a rule for that.", 'Eine Zauberkapsel? Hm. Dafür habe ich keine Regel.'));
};

/** A wrong answer: a laugh or a toot, then the same question again. */
const wrong =
  (n: number, react: Script): Script =>
  async (ctx) => {
    await react(ctx);
    await ask(ctx, n, true);
  };

/** In the rounds about Peanut, Kit may stop to think: the dialog ends, and she
 *  can look at Peanut (his Look line lists the facts — the normal-mode hint)
 *  before Talk to Mrs Twigg (or her desk) goes on with the talk. */
const pause = () => ({
  text: t('Er… one moment, please.', 'Äh … einen Moment, bitte.'),
  end: true,
  script: async (ctx: ScriptContext) => {
    await ctx.say('twigg', t("OK, Kit. We're waiting.", 'Okay, Kit. Wir warten.'));
    if (ctx.easyMode) await ctx.playerSay(t("What do I know about Peanut? Let's look at him!", 'Was weiß ich über Peanut? Schauen wir ihn uns an!'));
  },
});

const classLaughs = (line: () => string): Script => async (ctx) => ctx.say('classvoice', line());
const haha = () => t('Ha ha ha!', 'Ha ha ha!');

/** Peanut shakes his head: no! */
async function peanutNo(ctx: ScriptContext, line: string): Promise<void> {
  const sprite = ctx.actor('peanutcat').sprite;
  const x = sprite.x;
  void ctx.tween(sprite, { x: x + 3, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' }, 90);
  await ctx.say('peanutcat', line);
  sprite.x = x;
}

/** "He doesn't like Mrs Twigg." Peanut hugs her arm with his trunk. */
async function trunkHug(ctx: ScriptContext): Promise<void> {
  await ctx.walkTo('twigg', 520, 420);
  ctx.face('twigg', 'right');
  ctx.face('peanutcat', 'left');
  await ctx.animate('peanutcat', 'toot', 1200);
  await ctx.say('twigg', t('Oh! I like him too.', 'Oh! Ich mag ihn auch.'));
  ctx.face('peanutcat', 'down');
  await ctx.walkTo('twigg', TWIGG_SPOT.x, TWIGG_SPOT.y);
  ctx.face('twigg', 'right');
}

const talk: DialogDef = {
  id: 'talk',
  // A talk interrupted (a reload) goes on where the board left off.
  get start() {
    return `r${Math.min(7, factsOf(engine.state) + 1)}`;
  },
  nodes: {
    r1: {
      choices: [
        {
          text: t('Hi, my name is Peanut.', 'Hallo, ich heiße Peanut.'),
          script: wrong(1, async (ctx) => {
            await ctx.say('peanutcat', t('Toot?!', 'Töröö?!'));
            await ctx.say('classvoice', haha());
          }),
        },
        { text: t('Hi, my name is Kit Plum.', 'Hallo, ich heiße Kit Plum.'), script: right(1), next: 'r2' },
        {
          text: t('Hi, my name is Mrs Twigg.', 'Hallo, ich heiße Frau Twigg.'),
          script: wrong(1, async (ctx) => {
            await ctx.say('twigg', t('Excuse me?!', 'Wie bitte?!'));
            await ctx.say('classvoice', haha());
          }),
        },
      ],
    },
    r2: {
      choices: [
        { text: t("We're twelve.", 'Wir sind zwölf.'), script: wrong(2, async (ctx) => ctx.say('twigg', t('We? You and Peanut?', 'Wir? Du und Peanut?'))) },
        { text: t("I'm one hundred.", 'Ich bin hundert.'), script: wrong(2, async (ctx) => ctx.say('twigg', t('You look very good for one hundred!', 'Für hundert siehst du sehr gut aus!'))) },
        { text: t("I'm eleven.", 'Ich bin elf.'), script: right(2), next: 'r3' },
      ],
    },
    r3: {
      choices: [
        { text: t('His name is Peanut.', 'Er heißt Peanut.'), script: right(3), next: 'r4' },
        { text: t('His name is Football.', 'Er heißt Fußball.'), script: wrong(3, async (ctx) => peanutNo(ctx, L.toot())) },
        { text: t('His name is Mr Wobble.', 'Er heißt Herr Wobble.'), script: wrong(3, async (ctx) => ctx.playerSay(t('No, wait. Mr Wobble is a toy.', 'Nein, Moment. Herr Wobble ist ein Spielzeug.'))) },
        pause(),
      ],
    },
    r4: {
      choices: [
        { text: t("He's from the fridge.", 'Er kommt aus dem Kühlschrank.'), script: wrong(4, classLaughs(haha)) },
        { text: t("He's from India.", 'Er kommt aus Indien.'), script: right(4, capsuleFact), next: 'r5' },
        { text: t("He's from Crumpet Street.", 'Er kommt aus der Crumpet Street.'), script: wrong(4, async (ctx) => ctx.playerSay(t('Well… now, yes. But no.', 'Na ja … jetzt schon. Aber nein.'))) },
        pause(),
      ],
    },
    r5: {
      choices: [
        { text: t("He's ninety.", 'Er ist neunzig.'), script: wrong(5, async (ctx) => peanutNo(ctx, L.toot())) },
        { text: t("He's eleven. Like me.", 'Er ist elf. Wie ich.'), script: wrong(5, classLaughs(() => t('Ha ha!', 'Ha ha!'))) },
        { text: t("He's one day old.", 'Er ist einen Tag alt.'), script: right(5), next: 'r6' },
        pause(),
      ],
    },
    r6: {
      choices: [
        { text: t('He likes peanuts.', 'Er mag Erdnüsse.'), script: right(6), next: 'r7' },
        { text: t('He likes homework.', 'Er mag Hausaufgaben.'), script: wrong(6, classLaughs(() => t('Booo!', 'Buuuh!'))) },
        { text: t('He likes water. A lot of water!', 'Er mag Wasser. Viel Wasser!'), script: wrong(6, async (ctx) => ctx.playerSay(t('No! NO! Not a lot of water!', 'Nein! NEIN! Nicht viel Wasser!'))) },
        pause(),
      ],
    },
    r7: {
      choices: [
        { text: t("He doesn't like peanuts.", 'Er mag keine Erdnüsse.'), script: wrong(7, async (ctx) => peanutNo(ctx, t('TOOT!', 'TÖRÖÖ!'))) },
        { text: t("He doesn't like mice.", 'Er mag keine Mäuse.'), script: right(7), end: true },
        { text: t("He doesn't like Mrs Twigg.", 'Er mag Frau Twigg nicht.'), script: wrong(7, trunkHug) },
        pause(),
      ],
    },
  },
};

/** The talk, from the round the board has reached; then the finale. */
async function runTalk(ctx: ScriptContext, resume = false): Promise<void> {
  if (resume) {
    await ctx.walkTo('player', KIT_SPOT.x, KIT_SPOT.y);
    ctx.face('player', 'right');
    ctx.face('twigg', 'right');
  }
  const n = factsOf(ctx.state) + 1;
  if (resume && n > 1) await ctx.say('twigg', t('Please go on, Kit.', 'Bitte mach weiter, Kit.'));
  await ask(ctx, n);
  await ctx.dialog('talk');
  if (ctx.flag('talkDone')) await finale(ctx);
}

// ---- the finale ----------------------------------------------------------------------------

async function show(ctx: ScriptContext, step: number): Promise<void> {
  stage = step;
  await ctx.repaint();
}

/** Fish and Chips fly out of the tank in a long arc, into the elephant mug. */
async function fishFly(ctx: ScriptContext): Promise<void> {
  const fj = ctx.layerObj('fishjump');
  const from = P(CL.tank.x + 26, CL.tank.y - 1);
  const to = P(MUG_BOX.x + 2, MUG_BOX.y + 3);
  fj.setPosition(from.x, from.y).setAlpha(1);
  await Promise.all([
    ctx.tween(fj, { x: to.x }, 1500),
    (async () => {
      await ctx.tween(fj, { y: 25, ease: 'Sine.easeOut' }, 750);
      await ctx.tween(fj, { y: to.y, ease: 'Sine.easeIn' }, 750);
    })(),
  ]);
  fj.setAlpha(0);
}

/** Cat-size Peanut hops down from Kit's desk to the floor. */
async function hopDown(ctx: ScriptContext): Promise<void> {
  const sprite = ctx.actor('peanutcat').sprite;
  const to = P(PEANUT_SPOT.x + 36, 424);
  ctx.face('peanutcat', 'right');
  ctx.sfx('step');
  await Promise.all([
    ctx.tween(sprite, { x: to.x }, 420),
    (async () => {
      await ctx.tween(sprite, { y: PEANUT_SPOT.y - 22, ease: 'Sine.easeOut' }, 160);
      await ctx.tween(sprite, { y: to.y, ease: 'Quad.easeIn' }, 260);
    })(),
  ]);
  ctx.place('peanutcat', to.x, to.y, 'right');
  ctx.sfx('step');
  ctx.shake(120, 0.003);
}

/** Up she goes: Mrs Twigg is whisked through the air onto the giant's head. */
async function liftTwigg(ctx: ScriptContext): Promise<void> {
  const twigg = ctx.actor('twigg');
  const fly = ctx.layerObj('twiggfly');
  const seat = TWIGG_FLY.seat;
  fly.setPosition(twigg.x - seat.x, twigg.y - (seat.y + 42)).setAlpha(1);
  twigg.sprite.setAlpha(0);
  ctx.sfx('open');
  const giant = ctx.layerObj('peanutgiant');
  void ctx.tween(giant, { y: CL.giant.y + 8, yoyo: true, ease: 'Sine.easeInOut' }, 450);
  await Promise.all([
    ctx.tween(fly, { x: TWIGG_SEAT.x - seat.x, ease: 'Sine.easeInOut' }, 1000),
    (async () => {
      // The top of the arc keeps her head (and raised arms) on screen.
      await ctx.tween(fly, { y: 2 - TWIGG_FLY.top, ease: 'Sine.easeOut' }, 600);
      await ctx.tween(fly, { y: TWIGG_SEAT.y - seat.y, ease: 'Quad.easeIn' }, 400);
    })(),
  ]);
  giant.y = CL.giant.y;
  ctx.place('twigg', TWIGG_ON_HEAD.x, TWIGG_ON_HEAD.y);
  await show(ctx, ST.LIFT);
  fly.setAlpha(0);
}

/** Kit's phone rings in her pocket: RING! RING! */
async function phoneRings(ctx: ScriptContext): Promise<void> {
  const ring = ctx.layerObj('ring');
  const x = ctx.player.x - RING_BOX.w / 2 + 6;
  ring.setPosition(x, ctx.player.y - 132).setAlpha(1);
  for (let k = 0; k < 2; k++) {
    for (let b = 0; b < 3; b++) {
      ctx.sfx('pickup');
      await ctx.tween(ring, { x: x + 3, yoyo: true }, 60);
      ring.x = x;
    }
    await ctx.wait(350);
  }
}

/** Kit speaks into her phone (the phone poses come with the room, see
 *  KIT_PHONE_CAST), then listens again: 'phone' with 'phonetalk' as its
 *  talking variant, so the engine stops her mouth once the line is said. */
async function intoPhone(ctx: ScriptContext, line: string): Promise<void> {
  await ctx.animate('player', 'phone', { talk: 'phonetalk' });
  await ctx.playerSay(line);
}

async function finale(ctx: ScriptContext): Promise<void> {
  stage = 0;
  ctx.place('peanutcat', PEANUT_SPOT.x, PEANUT_SPOT.y, 'down');
  await ctx.walkTo('player', KIT_SPOT.x, KIT_SPOT.y);
  ctx.face('player', 'right');
  // 1. The class claps.
  ctx.sfx('win');
  await ctx.say('classvoice', t('Clap, clap, clap!', 'Klatsch, klatsch, klatsch!'));
  // 2. All those peanuts: Peanut is thirsty. He trots to the fish tank.
  await ctx.say('peanutcat', t('toot?', 'töröö?'));
  await hopDown(ctx);
  await ctx.walkTo('peanutcat', TANK_SPOT.x, TANK_SPOT.y);
  ctx.face('peanutcat', 'up');
  await ctx.playerSay(t('No, Peanut! NO WATER!', 'Nein, Peanut! KEIN WASSER!'));
  void ctx.animate('peanutcat', 'drink', 1600);
  await ctx.say('peanutcat', t('SLUUURP!', 'SCHLUUURF!'));
  await show(ctx, ST.DRUNK);
  await fishFly(ctx);
  ctx.sfx('pickup');
  await show(ctx, ST.MUG);
  await ctx.wait(250);
  ctx.sfx('pickup');
  await ctx.say('classvoice', t('Plop! Plop!', 'Plopp! Plopp!'));
  // 3. Peanut grows… and grows.
  await ctx.walkTo('player', 380, 432);
  ctx.face('player', 'right');
  ctx.face('peanutcat', 'left');
  for (const k of [0, 1]) {
    ctx.flash(0xffffff, 250);
    ctx.shake(350, 0.006 + k * 0.006);
    ctx.sfx('zap');
    await ctx.wait(450);
  }
  ctx.sfx('thunder');
  ctx.shake(800, 0.02);
  ctx.place('peanutcat', AWAY.x, AWAY.y);
  ctx.playMusic('finale');
  await show(ctx, ST.GIANT);
  await ctx.say('classvoice', t('WOOOOOW!', 'WOOOOOW!'));
  // 4. Kit's school bag wiggles: the mouse climbs out.
  const bag = ctx.layerObj('bagbydesk');
  await ctx.tween(bag, { x: BAG_BOX.x + 3, yoyo: true, repeat: 3 }, 80);
  bag.x = BAG_BOX.x;
  await show(ctx, ST.MOUSE);
  ctx.place('mouse', CL.bag.x, CL.bag.y - 2, 'left');
  await ctx.say('mouse', t('Squeak!', 'Piep!'));
  await ctx.walkTo('mouse', 462, 440);
  ctx.face('mouse', 'right');
  // 5. TOOOOOOOOT! He wants out — and takes Mrs Twigg along.
  ctx.place('peanutvoice', GIANT_VOICE.x, GIANT_VOICE.y);
  ctx.sfx('toot');
  ctx.sfx('thunder');
  ctx.shake(1200, 0.025);
  await ctx.say('peanutvoice', t('TOOOOOOOOT!', 'TÖRÖÖÖÖÖÖÖ!'));
  ctx.face('twigg', 'right');
  await ctx.say('twigg', t('Oh! Oh my!', 'Oh! Du meine Güte!'));
  const twigg = ctx.actor('twigg');
  await liftTwigg(ctx);
  await ctx.say('twigg', t('…Wheee!', '… Juhuuu!'));
  // 6. He squeezes out through the door. From the corridor: DON'T RUN!
  const giant = ctx.layerObj('peanutgianttwigg');
  giant.setFlipX(true);
  await ctx.wait(400);
  ctx.sfx('thunder');
  ctx.shake(1400, 0.012);
  await ctx.tween(giant, { x: -CL.giant.w - 40, ease: 'Sine.easeIn' }, 1700);
  await show(ctx, ST.OUT);
  giant.setFlipX(false).setX(CL.giant.x);
  ctx.place('twigg', AWAY.x, AWAY.y);
  twigg.sprite.setAlpha(1);
  ctx.place('peanutvoice', AWAY.x, AWAY.y);
  ctx.shake(500, 0.006);
  await ctx.say('twigg', t("DON'T RUUUUUN!", 'NICHT RENNEEEEEN!'));
  // 7. Wanda calmly picks up the mouse.
  ctx.face('player', 'right');
  if (ctx.flag('strawTaken')) {
    await ctx.walkTo('mouse', CL.wandaDesk - 22, 436);
    ctx.place('mouse', AWAY.x, AWAY.y);
    await show(ctx, ST.WANDA);
    await ctx.say('wandaclass', t('A mouse! Mice are my favourite animals.', 'Eine Maus! Mäuse sind meine Lieblingstiere.'));
  } else {
    await ctx.walkTo('mouse', 980, 440);
    ctx.place('mouse', AWAY.x, AWAY.y);
  }
  // 8. Grandma skates in.
  ctx.place('grandma', 60, 322, 'down');
  await ctx.walkTo('grandma', GRANDMA_SPOT.x, GRANDMA_SPOT.y);
  ctx.face('grandma', 'right');
  ctx.face('player', 'left');
  await ctx.say('grandma', t("Kit! Your lunch! You haven't got a banana!", 'Kit! Dein Mittagessen! Du hast keine Banane!'));
  await ctx.say('grandma', t('…Was that an elephant?', '… War das ein Elefant?'));
  await ctx.playerSay(t('Er… yes, Grandma.', 'Äh … ja, Oma.'));
  // 9. Kit's phone rings: Grandpa.
  await phoneRings(ctx);
  await ctx.say(asker(ctx), t("Your phone! Mrs Twigg isn't here. Answer it!", 'Dein Handy! Frau Twigg ist nicht da. Geh ran!'));
  ctx.layerObj('ring').setAlpha(0);
  ctx.face('player', 'down');
  ctx.place('grandpavoice', ctx.player.x + 34, ctx.player.y);
  await intoPhone(ctx, t('Hello?', 'Hallo?'));
  await ctx.say('grandpavoice', t("Hello, Kit! It's Grandpa! Do you like my present?", 'Hallo, Kit! Hier ist Opa! Gefällt dir mein Geschenk?'));
  await ctx.say('grandpavoice', t("Remember: only a little bit of water, OK? Don't add MORE water!", 'Denk dran: nur ein bisschen Wasser, ja? Gib nicht MEHR Wasser dazu!'));
  // There is no walk with the phone: she lowers it on the way to the window.
  await ctx.animate('player', null);
  await ctx.walkTo('player', WINDOW_SPOT.x, WINDOW_SPOT.y);
  ctx.face('player', 'up');
  await ctx.animate('player', 'phone');
  await show(ctx, ST.WINDOW);
  await ctx.wait(900);
  ctx.place('grandpavoice', ctx.player.x - 34, ctx.player.y);
  await intoPhone(ctx, t("Well… Grandpa? We've got a problem.", 'Tja … Opa? Wir haben ein Problem.'));
  await ctx.say('grandpavoice', t("Oh dear. Er… I've got a capsule for that! SMALL-AGAIN! In my old box. In your attic.", 'Oje. Äh … dafür habe ich eine Kapsel! WIEDER-KLEIN! In meiner alten Kiste. Auf deinem Dachboden.'));
  await ctx.say('grandpavoice', t('Somewhere! Bye!', 'Irgendwo! Tschüss!'));
  ctx.sfx('deny');
  await ctx.say('grandpavoice', t('Click.', 'Klick.'));
  await ctx.animate('player', null);
  ctx.place('grandpavoice', AWAY.x, AWAY.y);
  // 10. The board's own exercise: the best title for the phone call.
  ctx.face('player', 'down');
  await ctx.playerSay(t('Choose the best title for the phone call.', 'Wähle den besten Titel für das Telefonat.'));
  await ctx.dialog('title');
  // 11. To be continued.
  ctx.setFlag('chapterDone');
  stage = 0;
  await ctx.repaint();
  ctx.sfx('win');
  await ctx.showTitle(t('TO BE CONTINUED…', 'FORTSETZUNG FOLGT …'), END_CARD_MS);
}

const title: DialogDef = {
  id: 'title',
  start: 'main',
  nodes: {
    main: {
      choices: [
        { text: t('A small problem.', 'Ein kleines Problem.'), script: async (ctx) => ctx.playerSay(t('Small? Look out of the window!', 'Klein? Schau mal aus dem Fenster!')) },
        { text: t('A big problem.', 'Ein großes Problem.'), script: async (ctx) => ctx.playerSay(t('Big? No. BIGGER!', 'Groß? Nein. GRÖSSER!')) },
        { text: t('A VERY BIG problem.', 'Ein SEHR GROSSES Problem.'), end: true, script: async (ctx) => ctx.playerSay(t('Yes! A VERY BIG problem!', 'Ja! Ein SEHR GROSSES Problem!')) },
      ],
    },
  },
};

// ---- hotspot scripts ---------------------------------------------------------------------

async function useDoor(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('c2Started')) {
    if (!ctx.flag('classQuiet')) return ctx.playerSay(t('The class is in front of the door!', 'Die Klasse steht vor der Tür!'));
    if (!ctx.flag('pointerTaken')) return ctx.playerSay(t("Wait! Mrs Twigg's pointer. I can bring it back to her.", 'Moment! Frau Twiggs Zeigestock. Ich kann ihn ihr zurückbringen.'));
    // Straight to the door after the class has gone: "Wait! Fish and Chips!"
    // Wanda's part is this click's scene (Kit's plan first, if it is still
    // to come); the next click on the door leaves.
    if (!ctx.flag('wandaJoined')) {
      if (await planFirst(ctx)) return;
      closeTurn(ctx, WANDA_TURN);
      return wandaJoins(ctx);
    }
    await ctx.playerSay(EASY.BUS);
    ctx.sfx('open');
    return ctx.goToRoom('market', 'bus');
  }
  if (ctx.flag('chapterDone')) return ctx.playerSay(t("Peanut is out in London now. But that's chapter two!", 'Peanut ist jetzt draußen in London. Aber das ist Kapitel zwei!'));
  if (ctx.flag('peanutBig')) return ctx.playerSay(t('Not now! My talk!', 'Nicht jetzt! Mein Vortrag!'));
  if (!ctx.flag('talkStarted')) {
    ctx.face('twigg', 'left');
    return ctx.say('twigg', L.sitDown());
  }
  await ctx.playerSay(t('Can I go to the canteen, please?', 'Darf ich bitte in die Mensa gehen?'));
  ctx.face('twigg', 'left');
  await ctx.say('twigg', t("Quickly! And DON'T RUN!", 'Schnell! Und NICHT RENNEN!'));
  ctx.sfx('open');
  await ctx.goToRoom('canteen', 'corridor', { ownScene: true });
}

async function talkToTwigg(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (!on(s, 'lateSaid')) {
    await ctx.dialog('twiggLate');
  } else if (!on(s, 'talkStarted')) {
    await ctx.playerSay(t('Mrs Twigg?', 'Frau Twigg?'));
    await ctx.say('twigg', L.sitDown());
    if (ctx.easyMode) await ctx.say('twigg', t("Your desk is next to Wanda's desk.", 'Dein Tisch ist neben Wandas Tisch.'));
  } else if (!on(s, 'peanutBig')) {
    await ctx.say('twigg', t("We're waiting, Kit! We can't see your elephant!", 'Wir warten, Kit! Wir können deinen Elefanten nicht sehen!'));
    await dropHint(ctx);
  } else {
    await runTalk(ctx, true);
  }
}

/** The pencil case shown to Mrs Twigg: "Did it move?" "No!" */
const showPencilCase: Script = async (ctx) => {
  await ctx.say('twigg', t('An elephant pencil case. Very nice. Now sit down, please.', 'Ein Elefanten-Mäppchen. Sehr hübsch. Jetzt setz dich bitte.'));
  ctx.sfx('step');
  await ctx.wait(500);
  await ctx.say('twigg', t('Did it move?', 'Hat es sich bewegt?'));
  await ctx.playerSay(t('No!', 'Nein!'));
};

/** One peanut for Peanut — on the desk or as big as a cat. */
const feedPeanut =
  (actor: 'peanut' | 'peanutcat'): Script =>
  async (ctx) => {
    await ctx.playerSay(t('Here, Peanut. A peanut for you!', 'Hier, Peanut. Eine Erdnuss für dich!'));
    await ctx.say(actor, L.toot());
  };

/** What Kit knows about Peanut (the facts of the talk). */
function peanutFacts(ctx: ScriptContext): string {
  const en = ["His name is Peanut. He's from India. He's one day old."];
  const de = ['Er heißt Peanut. Er kommt aus Indien. Er ist einen Tag alt.'];
  if (ctx.flag('peanutBought')) {
    en.push('He likes peanuts.');
    de.push('Er mag Erdnüsse.');
  }
  if (ctx.flag('tootSeen')) {
    en.push("He doesn't like mice.");
    de.push('Er mag keine Mäuse.');
  }
  return t(en.join(' '), de.join(' '));
}

const FACTS: Array<[string, string]> = [
  ['KIT PLUM', 'KIT PLUM'],
  ['eleven', 'elf'],
  ['PEANUT', 'PEANUT'],
  ['India', 'Indien'],
  ['one day old', 'einen Tag alt'],
  ['he likes peanuts', 'er mag Erdnüsse'],
  ["he doesn't like mice", 'er mag keine Mäuse'],
];

async function readBoard(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('"Monday. English. Open your books at page seven."', '„Montag. Englisch. Schlagt eure Bücher auf Seite sieben auf.“'));
  await ctx.playerSay(t('"Exercise two: Choose the best title for the phone call."', '„Übung zwei: Wähle den besten Titel für das Telefonat.“'));
  const n = factsOf(ctx.state);
  if (n === 0) {
    await ctx.playerSay(t("\"Then: Kit's talk. My favourite animal.\" That's me!", '„Dann: Kits Vortrag. Mein Lieblingstier.“ Das bin ich!'));
    return;
  }
  const facts = FACTS.slice(0, n);
  await ctx.playerSay(t(`And my talk: ${facts.map((f) => f[0]).join(', ')}.`, `Und mein Vortrag: ${facts.map((f) => f[1]).join(', ')}.`));
}

// ---- chapter 2: the class at the door (spec §1.3, §1.4, §2.3, §4.2 CL1–CL2, §5.2, §5.3) --------
//
// Once chapter 1 has ended (chapterDone), the starter ambient runs
// startChapter2: the card, c2Started, the opening. The class crowds the door,
// and Grandma can't cope. CL1: Mrs Twigg's pointer under her desk
// (pointerTaken). CL2: the pointer on the board, then Mrs Twigg's words
// (dialog teacherKit); the right ones start classLeaves (classQuiet): Grandma
// takes the class skating, Wanda puts the fish back and comes along. Then the
// door leads to Mum's bus (market, entry bus).

const c2 = (s: GameState) => on(s, 'c2Started');
/** Chapter 2, while the class still crowds the door. */
const classAtDoor = (s: GameState) => c2(s) && !on(s, 'classQuiet');
/** Staging (never saved; set again on every entry from the flags): from
 *  classQuiet until Wanda's "Plop! Plop!" (wandaJoined), the fish stay in
 *  the mug. */
let fishStaged = false;
/** Staging, like `fishStaged`: in classLeaves the class along the back wall
 *  stays until it has followed Grandma out. */
let kidsStaged = false;
/** Fish and Chips are back in their tank (chapter 2, after classLeaves). */
const fishHome = (s: GameState) => c2(s) && on(s, 'classQuiet') && !fishStaged;
/** The class along the back wall has gone skating. */
const classGone = (s: GameState) => c2(s) && on(s, 'classQuiet') && !kidsStaged;
const C2_CLASS_FIRST = t('Not now. The class first!', 'Nicht jetzt. Zuerst die Klasse!');
const C2_POOR_FISH = t('Poor Fish and Chips. First the class. Then the fish.', 'Arme Fish und Chips. Zuerst die Klasse. Dann die Fische.');
/** The class's shouts take turns (staging). */
let shoutWant = true;
/** Talks to the class this visit (staging): the easy hint grows with them. */
let classTalks = 0;

/** Kit at the crowd's edge (the door is behind the class), beside Grandma. */
const CROWD_EDGE = P(326, 412);
/** The class's voice from the crowd at the door. */
const DOOR_VOICE = P(118, 352);
/** Where Grandma skates out of the room. */
const GRANDMA_DOOR = P(62, 330);

/** Hotspot entries (verbs, items) that exist only while `when` holds (a
 *  chapter-2 state): otherwise there is no such key, so chapter 1 keeps its
 *  default replies exactly. */
function whenOnly(rec: Record<string, ScriptOrLine>, when: (s: GameState) => boolean, extra: Record<string, ScriptOrLine>): Record<string, ScriptOrLine> {
  for (const [k, v] of Object.entries(extra)) {
    Object.defineProperty(rec, k, { get: () => (engine.state && when(engine.state) ? v : undefined), enumerable: true, configurable: true });
  }
  return rec;
}

/** Turn `id` towards `other`. */
function faceTo(ctx: ScriptContext, id: string, other: string): void {
  ctx.face(id, ctx.actor(other).x < ctx.actor(id).x ? 'left' : 'right');
}

/** placeActors, chapter 2: Wanda is up (the `wanda` actor, no longer the
 *  seated `wandaclass`), and Kit is never inside the crowd at the door. */
function placeActorsC2(ctx: ScriptContext): void {
  ctx.place('wandaclass', AWAY.x, AWAY.y);
  if (classAtDoor(ctx.state) && ctx.player.x < CROWD_EDGE.x - 10) ctx.place('player', CROWD_EDGE.x, CROWD_EDGE.y, 'right');
  placeWanda(ctx, 'door');
}

/** The class shouts: from the middle of the room, or from the crowd at the door. */
async function classSay(ctx: ScriptContext, line: string, atDoor = false): Promise<void> {
  if (atDoor) ctx.place('classvoice', DOOR_VOICE.x, DOOR_VOICE.y);
  await ctx.say('classvoice', line);
  if (atDoor) ctx.place('classvoice', CLASS_VOICE.x, CLASS_VOICE.y);
}

/** The handover to chapter 2 (spec §1.3): run by the starter ambient, in its
 *  own cutscene, once nothing else runs. */
export async function startChapter2(ctx: ScriptContext): Promise<void> {
  // A save from the end of chapter 1 may sit here: everything is re-derived.
  await ctx.showTitle(t('JUST ADD WATER!\nChapter 2: A Very Big Problem', 'Kapitel 2: Ein sehr großes Problem'), 3500);
  ctx.setFlag('c2Started');
  if (!ctx.hasItem('peanuts')) ctx.addItem('peanuts');
  placeActors(ctx);
  ctx.playMusic('school');
  await ctx.repaint();
  await opening(ctx);
}

/** The player's turn in the opening (c2.ts giveTurn): Grandma's "Kit, help
 *  me!" hands over control, and Kit's plan for the attic (openingRest, its
 *  once key) plays after the player's next click, or after TURN_MS without
 *  one. Turns aren't saved: a reload before the rest gives it again
 *  (onEnter). Wanda's turn, if the class leaves in this one, waits behind
 *  it: the plan always comes before she joins. */
const OPENING_TURN = 'c2Opening';

/** The opening (spec §1.4), up to the player's turn: it sets no flags. */
async function opening(ctx: ScriptContext): Promise<void> {
  await classSay(ctx, t('ELEPHANT! ELEPHANT! ELEPHANT!', 'ELEFANT! ELEFANT! ELEFANT!'));
  await classSay(ctx, t("He's in the canal! We want to see him!", 'Er ist im Kanal! Wir wollen ihn sehen!'), true);
  faceTo(ctx, 'player', 'grandma');
  faceTo(ctx, 'grandma', 'player');
  await ctx.say('grandma', t('Twenty-five children and no teacher! Kit, help me!', 'Fünfundzwanzig Kinder und keine Lehrerin! Kit, hilf mir!'));
  giveTurn(ctx, OPENING_TURN);
}

/** The opening after the player's turn: Kit's plan for the attic. The click
 *  in the turn may have picked up the pointer already (the hint follows), or
 *  even sent the class skating (CL2 in the turn: classLeaves' turn for Wanda
 *  waits behind this one): then the plan ends before the class at the door. */
async function openingRest(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t("Grandpa's capsule is in our attic. But my room IS the attic!", 'Opas Kapsel ist auf unserem Dachboden. Aber mein Zimmer IST der Dachboden!'));
  faceTo(ctx, 'wanda', 'player');
  await ctx.say('wanda', t('Is there an attic over your attic?', 'Gibt es einen Dachboden über deinem Dachboden?'));
  faceTo(ctx, 'player', 'wanda');
  await ctx.playerSay(t("Yes! There's a little door in my ceiling. Grandpa's old things are up there!", 'Ja! In meiner Zimmerdecke ist eine kleine Tür. Da oben sind Opas alte Sachen!'));
  if (ctx.flag('classQuiet')) return;
  ctx.face('player', 'left');
  await ctx.playerSay(t('But the class is in front of the door.', 'Aber die Klasse steht vor der Tür.'));
  await easy(ctx, ctx.flag('pointerTaken') ? EASY.CL2 : EASY.CL1_OPEN);
}

/** A click in the turn after the class has gone that plays Wanda's part
 *  itself (the door, Talk to Wanda): Kit's plan first, if it is still to
 *  come — the opening's turn is open until then, and Wanda's waits behind
 *  it. True if the plan played (this click's scene; Wanda's turn is handed
 *  over after it). */
async function planFirst(ctx: ScriptContext): Promise<boolean> {
  if (ctx.flag('once:c2Opening')) return false;
  closeTurn(ctx, OPENING_TURN);
  return ctx.once('c2Opening', openingRest);
}

/** Talk to the class (at the door or along the back wall). */
async function talkToClass(ctx: ScriptContext, atDoor: boolean): Promise<void> {
  await ctx.playerSay(t('Excuse me…', 'Entschuldigung …'));
  await classSay(ctx, t('ELEPHANT! ELEPHANT!', 'ELEFANT! ELEFANT!'), atDoor);
  if (ctx.flag('pointerTaken')) await easy(ctx, EASY.CL2);
  else await easy(ctx, classTalks++ === 0 ? EASY.CL1_OPEN : EASY.CL1);
}

/** What the class says to the wrong tries (the door crowd and the back wall alike). */
const CLASS_ON = (atDoor: boolean): Partial<Record<VerbId, ScriptOrLine>> => ({
  talkto: (ctx) => talkToClass(ctx, atDoor),
  push: t("Twenty-five children? I can't push them.", 'Fünfundzwanzig Kinder? Die kann ich nicht schieben.'),
});
const CLASS_POINTER = t("Poke them? No. That isn't nice.", 'Die Kinder pieksen? Nein. Das ist nicht nett.');
const CLASS_PEANUTS = t('Forty-nine peanuts for twenty-five children? No.', 'Neunundvierzig Erdnüsse für fünfundzwanzig Kinder? Nein.');

/** CL1: the pointer under Mrs Twigg's desk. */
async function takePointer(ctx: ScriptContext): Promise<void> {
  await ctx.animate('player', 'reach', 300);
  ctx.addItem('pointer');
  ctx.setFlag('pointerTaken');
  await ctx.repaint();
  await ctx.playerSay(t("Mrs Twigg's pointer! TAP TAP, and everybody listens.", 'Frau Twiggs Zeigestock! TAPP TAPP, und alle hören zu.'));
  await wordGag(ctx, 'wordPointer', t('Kit, what\'s "Zeigestock" in English?', 'Kit, was heißt „Zeigestock“ auf Englisch?'), t('"Pointer"! A teacher\'s pointer.', '„Pointer“! Ein Zeigestock.'));
}

/** Set by teacherKit's right choice; classLeaves runs once the dialog has closed. */
let teacherDone = false;

/** CL2: TAP TAP on the board, then Mrs Twigg's words. */
async function tapBoard(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('classQuiet')) return ctx.playerSay(t("Tap tap. Nobody's here.", 'Tapp tapp. Niemand ist da.'));
  await ctx.walkTo('player', 330, 400);
  ctx.face('player', 'up');
  const board = ctx.layerObj('board');
  for (let k = 0; k < 3; k++) {
    ctx.sfx('open');
    await Promise.all([
      ctx.animate('player', 'reach', 300),
      (async () => {
        await ctx.tween(board, { x: CL.board.x + 2, yoyo: true }, 50);
        await ctx.tween(board, { x: CL.board.x - 2, yoyo: true }, 50);
        board.x = CL.board.x;
      })(),
    ]);
  }
  await ctx.playerSay(t('TAP! TAP! TAP!', 'TAPP! TAPP! TAPP!'));
  await ctx.wait(900);
  await ctx.playerSay(t('Now… what does Mrs Twigg say?', 'Und jetzt … was sagt Frau Twigg?'));
  teacherDone = false;
  await ctx.dialog('teacherKit');
  if (!teacherDone) return;
  teacherDone = false;
  await classLeaves(ctx);
}

/** How the crowd at the door runs round in circles ("Don't run!"): laps of
 *  an ellipse to the left of where it stands (along the front to the left,
 *  back along the door), with a hop on every stride. */
const RUN = { laps: 3, halfMs: 340, rx: 24, ry: 9, hop: 6, strides: 3 };

/** "Don't run!": the crowd at the door runs round in circles, shouting. Staging
 *  only: the layer ends where it stands, so an Esc leaves it clean. */
async function runInCircles(ctx: ScriptContext): Promise<void> {
  const crowd = ctx.layerObj('classdoor');
  const anims = 'anims' in crowd ? crowd.anims : null;
  const lap = { a: 0 };
  const place = () => {
    const { rx, ry, hop, strides } = RUN;
    crowd.setPosition(CLASSDOOR.x - rx + rx * Math.cos(lap.a), CLASSDOOR.y + ry * Math.sin(lap.a) - hop * Math.abs(Math.sin(lap.a * strides)));
  };
  // The jumpers jump three times as fast while they run.
  if (anims) anims.timeScale = 3;
  const shout = classSay(ctx, t('Wheee!', 'Juhuuu!'), true);
  for (let half = 1; half <= RUN.laps * 2; half++) {
    ctx.sfx('step');
    await ctx.tween(lap, { a: half * Math.PI, onUpdate: place }, RUN.halfMs);
  }
  if (anims) anims.timeScale = 1;
  crowd.setPosition(CLASSDOOR.x, CLASSDOOR.y);
  await shout;
  await ctx.playerSay(t("Now they're running. Great.", 'Jetzt rennen sie. Super.'));
}

const teacherKit: DialogDef = {
  id: 'teacherKit',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: t("Let's go and see the elephant!", 'Lasst uns den Elefanten anschauen!'),
          end: true,
          script: async (ctx) => {
            await classSay(ctx, t('YAAAAY! ELEPHANT!', 'JAAAA! ELEFANT!'));
            await ctx.playerSay(t('Oops. Wrong words.', 'Ups. Die falschen Worte.'));
          },
        },
        { text: t("Don't run!", 'Nicht rennen!'), end: true, script: runInCircles },
        {
          text: t('Open your books at page seven.', 'Schlagt eure Bücher auf Seite sieben auf.'),
          end: true,
          script: async () => {
            teacherDone = true;
          },
        },
        {
          text: t('Be quiet, please!', 'Seid bitte leise!'),
          end: true,
          script: async (ctx) => {
            await classSay(ctx, t('WE ARE QUIET!', 'WIR SIND LEISE!'));
            await ctx.playerSay(t('Hmm. Not really.', 'Hm. Nicht wirklich.'));
          },
        },
      ],
    },
  },
};

/** Say a line and walk at the same time; the walk starts after the line, so
 *  the walker keeps walking (not talking) while the line shows. */
async function sayWalking(ctx: ScriptContext, id: string, line: string, to: Vec2): Promise<void> {
  const said = ctx.say(id, line);
  await Promise.all([said, ctx.walkTo(id, to.x, to.y)]);
}

/** The turn between `classLeaves` and `wandaJoins`. */
const WANDA_TURN = 'wandaJoins';

/** The class goes skating with Grandma (spec §5.2, with shorter lines). The
 *  movement runs under the lines, the class's cheer under Grandma's next
 *  line. Then the player has a turn in the empty classroom before Wanda puts
 *  the fish back and comes along (`wandaJoins`, from the room's ambient, or
 *  at once on a click on her or on the door): in one piece the two would run
 *  about 90 s without a click at the learners' reading pace (spec §9.7.8).
 *  A reload in the turn gives it again (`onEnter`: classQuiet without
 *  wandaJoined). If the opening's turn is still open (CL1 and CL2 played in
 *  it), Wanda's waits behind it: first Kit's plan, then a turn, then Wanda. */
async function classLeaves(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('classQuiet');
  fishStaged = true;
  kidsStaged = true;
  // The crowd at the door goes back to the desks while it groans: the door is free.
  const crowd = ctx.layerObj('classdoor');
  await Promise.all([classSay(ctx, t('Ohhh… English.', 'Ohhh … Englisch.')), ctx.tween(crowd, { alpha: 0 }, 800)]);
  await ctx.repaint();
  crowd.setAlpha(1);
  faceTo(ctx, 'grandma', 'player');
  faceTo(ctx, 'player', 'grandma');
  await ctx.say('grandma', t("Kit! You're a teacher!", 'Kit! Du bist ja eine Lehrerin!'));
  await ctx.playerSay(t("No, Grandma. I'm a girl with a very big problem.", 'Nein, Oma. Ich bin ein Mädchen mit einem sehr großen Problem.'));
  ctx.face('grandma', 'up');
  await ctx.say('grandma', t("OK, children! You're my skating club now!", 'Okay, Kinder! Ihr seid jetzt mein Inliner-Klub!'));
  // The class cheers while she turns back to Kit (the cheer at the desks,
  // her line over her head: side by side).
  const cheer = ctx.say('classvoice', t('YAAAAY!', 'JAAAA!'));
  faceTo(ctx, 'grandma', 'player');
  await ctx.say('grandma', t('Kit, find the capsule. Then go to the canal and phone the school!', 'Kit, such die Kapsel. Dann geh zum Kanal und ruf in der Schule an!'));
  await cheer;
  // She skates to the door as she says it; the class follows her out.
  await sayWalking(ctx, 'grandma', t('My club and I can catch an elephant!', 'Mein Klub und ich können einen Elefanten fangen!'), GRANDMA_DOOR);
  ctx.sfx('open');
  const g = ctx.actor('grandma').sprite;
  const kids = ctx.layerObj('deskspushed');
  ctx.layerObj('deskspushedempty').setVisible(true);
  ctx.face('grandma', 'up');
  await Promise.all([ctx.say('classvoice', t('Wheee!', 'Juhuuu!')), ctx.tween(g, { alpha: 0 }, 700), ctx.tween(kids, { alpha: 0 }, 1000)]);
  ctx.place('grandma', AWAY.x, AWAY.y);
  g.setAlpha(1);
  kidsStaged = false;
  await ctx.repaint();
  kids.setAlpha(1);
  giveTurn(ctx, WANDA_TURN);
}

/** Wanda puts the fish back and comes along (spec §5.2, the end of the
 *  class's exit): the vase's water into the tank, then the fish from the
 *  mug, her mouse, "Can I come with you, Kit?". The fish stay in the mug
 *  (`fishStaged`) until her "Plop! Plop!". Sets `wandaJoined` first, so an
 *  Esc or a door click never plays it twice. */
async function wandaJoins(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('wandaJoined');
  faceTo(ctx, 'wanda', 'player');
  await sayWalking(ctx, 'wanda', t('Wait! Fish and Chips!', 'Moment! Fish und Chips!'), P(156, 398));
  ctx.face('wanda', 'up');
  ctx.sfx('pickup');
  await sayWalking(ctx, 'wanda', t("Flower water. But it's water!", 'Blumenwasser. Aber es ist Wasser!'), P(780, 404));
  ctx.face('wanda', 'up');
  ctx.sfx('zap');
  await ctx.wait(300);
  ctx.sfx('pickup');
  await ctx.say('wanda', t('Plop! Plop!', 'Plopp! Plopp!'));
  fishStaged = false;
  await ctx.repaint();
  faceTo(ctx, 'wanda', 'player');
  faceTo(ctx, 'player', 'wanda');
  await ctx.say('wanda', t('This is my mouse, Number Seven. Seven is my favourite number.', 'Das ist meine Maus, Nummer Sieben. Sieben ist meine Lieblingszahl.'));
  await sevenSay(ctx);
  await ctx.say('wanda', t('Can I come with you, Kit?', 'Kann ich mitkommen, Kit?'));
  await ctx.playerSay(t('Yes! Of course!', 'Ja! Na klar!'));
}

const grandmaSays =
  (line: string): Script =>
  async (ctx) =>
    ctx.say('grandma', line);

const grandma2: DialogDef = {
  id: 'grandma2',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: t('What can I do, Grandma?', 'Was kann ich tun, Oma?'),
          script: async (ctx) => {
            await ctx.say('grandma', t("They don't listen to me. They only listen to Mrs Twigg.", 'Auf mich hören sie nicht. Sie hören nur auf Frau Twigg.'));
            await easy(ctx, ctx.flag('pointerTaken') ? EASY.CL2 : EASY.CL1);
          },
        },
        { text: t("Where's Mrs Twigg?", 'Wo ist Frau Twigg?'), script: grandmaSays(t('On your elephant, dear! In the canal, I think.', 'Auf deinem Elefanten, Schätzchen! Im Kanal, glaube ich.')) },
        {
          text: t('Can you take the class, please?', 'Kannst du bitte die Klasse übernehmen?'),
          script: grandmaSays(t("Twenty-five children? Only when they're quiet, dear!", 'Fünfundzwanzig Kinder? Nur wenn sie still sind, Schätzchen!')),
        },
        { text: t('Bye!', 'Tschüss!'), end: true, script: grandmaSays(t('Bye, dear!', 'Tschüss, Schätzchen!')) },
      ],
    },
  },
};

const TEACHER_DESK = t("teacher's desk", 'Lehrerpult');
/** Mrs Twigg's desk, chapter 1's verbs with the chapter-2 lines. */
const TEACHER_DESK_ON: Partial<Record<VerbId, ScriptOrLine>> = {
  lookat: async (ctx) =>
    ctx.playerSay(
      !ctx.flag('c2Started')
        ? t("Mrs Twigg's desk. Very tidy.", 'Frau Twiggs Pult. Sehr ordentlich.')
        : ctx.flag('pointerTaken')
        ? t("Mrs Twigg's desk. No Mrs Twigg.", 'Frau Twiggs Pult. Keine Frau Twigg.')
        : t("Mrs Twigg's desk. No Mrs Twigg. But there's something under it!", 'Frau Twiggs Pult. Keine Frau Twigg. Aber darunter liegt etwas!')
    ),
  open: t("That's Mrs Twigg's desk!", 'Das ist Frau Twiggs Pult!'),
};

/** The chapter-2 hotspots, appended to the room's (so they win where they
 *  overlap the chapter-1 ones). */
const C2_HOTSPOTS: HotspotDef[] = [
  {
    // The crowd's outline: the door corner, and the floor in front of the
    // teacher's desk below its top (the mug and the vase stay clickable).
    id: 'classdoor',
    name: t('classmates', 'Klassenkameraden'),
    polygon: [P(0, 228), P(122, 228), P(122, 316), P(236, 316), P(236, 426), P(0, 426)],
    walkTo: CROWD_EDGE,
    facing: 'left',
    visible: classAtDoor,
    on: {
      lookat: t("My classmates. They want to see the elephant. And they're in front of the door!", 'Meine Klassenkameraden. Sie wollen den Elefanten sehen. Und sie stehen vor der Tür!'),
      ...CLASS_ON(true),
    },
    onItem: { use: { pointer: CLASS_POINTER }, give: { peanuts: CLASS_PEANUTS } },
  },
  // The teacher's desk while the class is at the door: the crowd and Grandma
  // stand in front of it, so it is its top (the books and the pencil pot,
  // above their heads) and its right end, after the crowd (it wins there).
  at('teacherdesk', TEACHER_DESK, R(236, 278, 104, 104), CROWD_EDGE, 'up', {
    visible: classAtDoor,
    on: TEACHER_DESK_ON,
  }),
  at('pointer', t('pointer', 'Zeigestock'), R(312, 356, 88, 34), P(360, 410), 'left', {
    visible: (s) => c2(s) && !on(s, 'pointerTaken'),
    on: { lookat: t("Mrs Twigg's pointer! It's under her desk.", 'Frau Twiggs Zeigestock! Er liegt unter ihrem Pult.'), pickup: takePointer },
  }),
  at('wandachair', t('chair', 'Stuhl'), R(CL.wandaDesk - 40, 316, 80, 108), P(712, 432), 'left', {
    visible: c2,
    on: {
      lookat: t("Wanda's chair. Empty. She's with me now!", 'Wandas Stuhl. Leer. Sie ist jetzt bei mir!'),
      use: t('No time to sit down. Peanut first!', 'Keine Zeit zum Hinsetzen. Zuerst Peanut!'),
    },
  }),
  {
    id: 'grandmaclass',
    name: t('Grandma', 'Oma'),
    actor: 'grandma',
    visible: classAtDoor,
    defaultVerb: 'talkto',
    on: {
      lookat: t('Grandma. Twenty-five children are too many for her.', 'Oma. Fünfundzwanzig Kinder sind zu viele für sie.'),
      talkto: async (ctx) => {
        await ctx.say('grandma', t('Kit! Help!', 'Kit! Hilfe!'));
        await ctx.dialog('grandma2');
      },
    },
    onItem: {
      give: {
        peanuts: grandmaSays(t('Peanuts? Not now, dear!', 'Erdnüsse? Jetzt nicht, Schätzchen!')),
        pointer: grandmaSays(t('No, dear. YOU tap the board!', 'Nein, Schätzchen. DU klopfst an die Tafel!')),
      },
    },
  },
  // In the player's turn after the class has gone, Talk to Wanda is her
  // part at once (Kit's plan first, if it is still to come): she has not
  // joined Kit (nor named her mouse) yet.
  wandaHotspot({
    on: {
      talkto: async (ctx) => {
        if (!ctx.flag('classQuiet') || ctx.flag('wandaJoined')) return talkToWanda(ctx);
        if (await planFirst(ctx)) return;
        closeTurn(ctx, WANDA_TURN);
        await wandaJoins(ctx);
      },
    },
  }),
];

/** The pointer (spec §3): Mrs Twigg's, from under her desk. */
const ITEMS: Record<string, ItemDef> = {
  pointer: {
    id: 'pointer',
    name: t('pointer', 'Zeigestock'),
    icon: 'icon-pointer',
    lookAt: t("Mrs Twigg's pointer. Long and thin. TAP TAP, and everybody listens!", 'Frau Twiggs Zeigestock. Lang und dünn. TAPP TAPP, und alle hören zu!'),
    use: t('Tap tap. Nothing.', 'Tapp tapp. Nichts.'),
  },
};

// ---- hotspots ----------------------------------------------------------------------------

const HOTSPOTS: HotspotDef[] = [
  at('board', t('board', 'Tafel'), R(CL.board.x, CL.board.y, CL.board.w, CL.board.h), undefined, undefined, {
    on: { lookat: readBoard, use: t("That's Mrs Twigg's board.", 'Das ist Frau Twiggs Tafel.') },
    onItem: { use: { pointer: tapBoard } },
  }),
  at('drawings', t('drawings', 'Bilder'), R(112, 42, 132, 158), undefined, undefined, {
    on: {
      lookat: t('"My favourite animal." A dog, a cat, a rabbit and a horse. No elephants!', '„Mein Lieblingstier.“ Ein Hund, eine Katze, ein Hase und ein Pferd. Keine Elefanten!'),
      pickup: t("They aren't mine.", 'Die gehören mir nicht.'),
    },
  }),
  at('rules', t('rules', 'Regeln'), R(CL.rules.x, CL.rules.y, CL.rules.w, CL.rules.h), undefined, undefined, {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t("CLASS RULES. One: don't talk in class. Two: don't eat in class.", 'KLASSENREGELN. Eins: Rede nicht im Unterricht. Zwei: Iss nicht im Unterricht.'));
        await ctx.playerSay(t("Three: don't run. Four: don't bring animals to school.", 'Drei: Nicht rennen. Vier: Bring keine Tiere mit in die Schule.'));
        await ctx.playerSay(t('Rule number four. Oops.', 'Regel Nummer vier. Ups.'));
      },
    },
  }),
  at('clock', t('clock', 'Uhr'), R(CL.clock.x - 24, CL.clock.y - 24, 48, 48), undefined, undefined, {
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('c2Started')
            ? t("Nine o'clock. And I'm not late! … There's no teacher.", 'Neun Uhr. Und ich bin nicht spät dran! … Es ist keine Lehrerin da.')
            : t("Eight fifty. I'm very late.", 'Acht Uhr fünfzig. Ich bin sehr spät dran.')
        ),
      pickup: t("It's on the wall. Up high.", 'Die hängt an der Wand. Ganz oben.'),
    },
  }),
  at('window', t('window', 'Fenster'), R(CL.window.x - 10, CL.window.y - 10, CL.window.w + 20, CL.window.h + 14), undefined, undefined, {
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('c2Started')
            ? t('Peanut is in the canal now. I can see his ears from here!', 'Peanut ist jetzt im Kanal. Von hier sehe ich seine Ohren!')
            : ctx.flag('chapterDone')
            ? t("There's Peanut! And Mrs Twigg! They're going to the canal.", 'Da ist Peanut! Und Frau Twigg! Sie gehen zum Kanal.')
            : t('The roofs of London. And a pigeon.', 'Die Dächer von London. Und eine Taube.')
        ),
      open: t('Brr! No.', 'Brr! Nein.'),
    },
  }),
  at('shelf', t('shelf', 'Regal'), R(CL.shelf.x0 - 2, CL.shelf.top - 6, CL.shelf.x1 - CL.shelf.x0 + 4, CL.shelf.feet - CL.shelf.top + 6), undefined, undefined, {
    on: { lookat: t('School books. Many, many school books.', 'Schulbücher. Viele, viele Schulbücher.'), pickup: t('No, thank you. My school bag is heavy.', 'Nein, danke. Meine Schultasche ist schwer.') },
  }),
  at('fishtank', t('fish tank', 'Aquarium'), R(CL.tank.x - 4, CL.tank.y - 6, CL.tank.w + 8, CL.tank.h + 12), TANK_SPOT, 'up', {
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          fishHome(ctx.state)
            ? t('Fish and Chips are home again.', 'Fish und Chips sind wieder zu Hause.')
            : st(ctx.state) >= ST.DRUNK
            ? t("The fish tank is empty. Fish and Chips are in Mrs Twigg's mug!", 'Das Aquarium ist leer. Fish und Chips sind in Frau Twiggs Becher!')
            : t('The class fish tank. Two goldfish. Their names are Fish and Chips.', 'Das Aquarium der Klasse. Zwei Goldfische. Sie heißen Fish und Chips.')
        ),
      pickup: t("It's too heavy.", 'Das ist zu schwer.'),
      talkto: t('Hello, Fish! Hello, Chips!', 'Hallo, Fish! Hallo, Chips!'),
    },
    onItem: {
      use: {
        straw: fillStraw,
        peanutcase: L.tooMuch(),
        peanut: L.tooMuch(),
        peanuts: t('Peanuts for goldfish? No.', 'Erdnüsse für Goldfische? Nein.'),
        pointer: t('Tap tap. Hello, fish tank.', 'Tapp tapp. Hallo, Aquarium.'),
      },
    },
  }),
  at('teacherdesk', TEACHER_DESK, R(CL.tdesk.x0 - 4, CL.tdesk.top - 10, CL.tdesk.x1 - CL.tdesk.x0 + 8, CL.tdesk.feet - CL.tdesk.top + 12), undefined, undefined, {
    // Chapter 2: while the class crowds the door, C2_HOTSPOTS' teacherdesk takes over.
    visible: (s) => !classAtDoor(s),
    on: TEACHER_DESK_ON,
  }),
  at('vase', t('vase', 'Vase'), R(CL.vase.x - 22, CL.vase.y - 74, 44, 76), P(156, 398), 'up', {
    on: whenOnly(
      {
        lookat: async (ctx) =>
          ctx.playerSay(fishHome(ctx.state) ? t('Flowers. Their water is in the fish tank now.', 'Blumen. Ihr Wasser ist jetzt im Aquarium.') : t('Flowers in water.', 'Blumen im Wasser.')),
        pickup: async (ctx) => ctx.playerSay(classAtDoor(ctx.state) ? C2_CLASS_FIRST : L.twiggs()),
      },
      classAtDoor,
      { use: C2_CLASS_FIRST }
    ),
    onItem: { use: { straw: fillStraw, peanutcase: L.tooMuch(), peanut: L.tooMuch() } },
  }),
  at('mug', t('mug', 'Becher'), R(CL.mug.x - 16, CL.mug.y - 34, 40, 36), P(214, 398), 'up', {
    on: whenOnly(
      whenOnly(
        {
          lookat: async (ctx) =>
            ctx.playerSay(
              fishHome(ctx.state)
                ? t("Mrs Twigg's mug. Empty.", 'Frau Twiggs Becher. Leer.')
                : st(ctx.state) >= ST.MUG
                ? t("Mrs Twigg's mug. Fish and Chips are in it now!", 'Frau Twiggs Becher. Jetzt sind Fish und Chips darin!')
                : t("Mrs Twigg's mug. There's an elephant on it! Hmm!", 'Frau Twiggs Becher. Da ist ein Elefant drauf! Hm!')
            ),
          pickup: async (ctx) => ctx.playerSay(classAtDoor(ctx.state) ? C2_POOR_FISH : L.twiggs()),
        },
        classAtDoor,
        { use: C2_POOR_FISH }
      ),
      // Chapter 2, while the fish are in it.
      (s) => c2(s) && !fishHome(s),
      {
        talkto: async (ctx) => {
          await ctx.playerSay(t('Hello, Fish! Hello, Chips!', 'Hallo, Fish! Hallo, Chips!'));
          await ctx.wait(500);
          await ctx.playerSay(t('… Blub.', '… Blubb.'));
        },
      }
    ),
    onItem: { use: { straw: t("That's Mrs Twigg's tea!", 'Das ist Frau Twiggs Tee!') } },
  }),
  {
    id: 'door',
    name: t('door', 'Tür'),
    rect: R(0, 104, 110, 210),
    // Chapter 2: while the class crowds the door, Kit gets to the crowd's edge.
    get walkTo() {
      return classAtDoor(engine.state) ? CROWD_EDGE : P(62, 322);
    },
    get facing(): Facing {
      return classAtDoor(engine.state) ? 'left' : 'up';
    },
    defaultVerb: 'use',
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(ctx.flag('c2Started') ? t("The door. Mum's bus stops behind the school.", 'Die Tür. Hinter der Schule hält Mamas Bus.') : t('The door. The canteen is down there.', 'Die Tür. Da unten ist die Mensa.')),
      use: useDoor,
      open: useDoor,
      close: t('The door is closed.', 'Die Tür ist zu.'),
    },
    onItem: { use: { pointer: useDoor } },
  },
  at('classmates', t('classmates', 'Klassenkameraden'), R(350, 236, 420, 134), undefined, undefined, {
    // Chapter 2: gone skating from classQuiet on.
    visible: (s) => !(c2(s) && on(s, 'classQuiet')),
    on: whenOnly(
      {
        lookat: async (ctx) =>
          ctx.playerSay(
            ctx.flag('c2Started')
              ? t("My class. They're very excited. And VERY loud.", 'Meine Klasse. Alle sind sehr aufgeregt. Und SEHR laut.')
              : st(ctx.state) >= ST.GIANT
              ? t('My classmates. They are very excited!', 'Meine Klassenkameraden. Sie sind sehr aufgeregt!')
              : t('My classmates. Twenty-five children.', 'Meine Klassenkameraden. Fünfundzwanzig Kinder.')
          ),
        talkto: async (ctx) => {
          if (ctx.flag('c2Started')) return talkToClass(ctx, false);
          await ctx.playerSay(t('Hi!', 'Hallo!'));
          await ctx.say('classvoice', t("Shhh! Don't talk in class!", 'Pssst! Rede nicht im Unterricht!'));
        },
      },
      c2,
      { push: CLASS_ON(false).push! }
    ),
    onItem: { use: whenOnly({}, c2, { pointer: CLASS_POINTER }), give: whenOnly({}, c2, { peanuts: CLASS_PEANUTS }) },
  }),
  at('mydesk', t('my desk', 'mein Tisch'), R(CL.kitDesk - 44, 350, 88, 62), KIT_SPOT, 'right', {
    visible: (s) => st(s) < ST.GIANT,
    defaultVerb: 'use',
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(ctx.flag('talkStarted') ? t("My desk. Peanut is on it.", 'Mein Tisch. Peanut ist darauf.') : t("My desk. It's next to Wanda's desk.", 'Mein Tisch. Er ist neben Wandas Tisch.')),
      use: async (ctx) => {
        if (!ctx.flag('lateSaid')) return ctx.dialog('twiggLate');
        if (!ctx.flag('talkStarted')) return startTalk(ctx);
        if (ctx.flag('peanutBig') && !ctx.flag('talkDone')) return runTalk(ctx, true);
        await ctx.playerSay(t("I'm at my desk. Now: my talk!", 'Ich bin an meinem Tisch. Jetzt: mein Vortrag!'));
      },
      push: t("No. It's my desk.", 'Nein. Das ist mein Tisch.'),
      pull: t("No. It's my desk.", 'Nein. Das ist mein Tisch.'),
    },
    // "Put Peanut on my desk": the pencil case on the desk starts the talk too.
    onItem: {
      use: {
        peanutcase: async (ctx) => {
          if (!ctx.flag('lateSaid')) return ctx.dialog('twiggLate');
          if (!ctx.flag('talkStarted')) return startTalk(ctx);
        },
        // Peanut sits on the desk and covers only a third of it: the drop
        // aimed at the desk is aimed at him.
        strawwater: (ctx) => (ctx.flag('talkStarted') && !ctx.flag('peanutBig') ? growPeanut(ctx) : ctx.playerSay(L.notNow())),
      },
    },
  }),
  // Before C2 Wanda is still in the canteen: her desk is empty.
  at('wandadesk', t("Wanda's desk", 'Wandas Tisch'), R(CL.wandaDesk - 44, 346, 88, 66), P(CL.wandaDesk - 30, 432), 'up', {
    visible: (s) => !on(s, 'strawTaken') && st(s) < ST.GIANT,
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t("Wanda's desk. Wanda isn't here.", 'Wandas Tisch. Wanda ist nicht da.'));
        if (ctx.easyMode) await ctx.playerSay(t("She's in the canteen.", 'Sie ist in der Mensa.'));
      },
      pickup: t("It's Wanda's desk.", 'Das ist Wandas Tisch.'),
    },
  }),
  {
    id: 'wandaseat',
    name: t('Wanda', 'Wanda'),
    rect: R(CL.wandaDesk - 40, 316, 80, 108),
    // At her desk Kit stands behind her; after the chapter Wanda sits in the
    // middle of the floor, and Kit stands beside her chair (level with it),
    // not in front of it.
    get walkTo() {
      return engine.state.getFlag('chapterDone') ? P(CL.wandaDesk - 58, 424) : P(CL.wandaDesk - 30, 432);
    },
    get facing(): Facing {
      return engine.state.getFlag('chapterDone') ? 'right' : 'up';
    },
    // Chapter 2: Wanda is up (the `wanda` actor); her empty chair is `wandachair`.
    visible: (s) => on(s, 'strawTaken') && !c2(s),
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(st(ctx.state) >= ST.WANDA ? t("Wanda and the mouse. She's very happy.", 'Wanda und die Maus. Sie ist sehr glücklich.') : t('Wanda. My new friend.', 'Wanda. Meine neue Freundin.')),
      talkto: async (ctx) =>
        ctx.say('wandaclass', st(ctx.state) >= ST.WANDA ? t('Look, Kit! My new friend!', 'Schau, Kit! Mein neuer Freund!') : t('Good luck, Kit!', 'Viel Glück, Kit!')),
    },
    onItem: {
      give: {
        peanuts: async (ctx) => ctx.say('wandaclass', t("Thank you! But not now. Don't eat in class!", 'Danke! Aber nicht jetzt. Iss nicht im Unterricht!')),
        peanutcase: async (ctx) => ctx.say('wandaclass', t('Shhh! Is Peanut in there?', 'Pssst! Ist Peanut da drin?')),
      },
    },
  },
  at('bagbydesk', t('school bag', 'Schultasche'), R(BAG_BOX.x + 6, BAG_BOX.y + 4, BAG_BOX.w - 12, BAG_BOX.h - 4), KIT_SPOT, 'right', {
    visible: (s) => on(s, 'talkStarted'),
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(st(ctx.state) >= ST.MOUSE ? t("My school bag. It isn't moving now.", 'Meine Schultasche. Jetzt bewegt sie sich nicht mehr.') : t("My school bag. It's… moving? Hmm.", 'Meine Schultasche. Sie … bewegt sich? Hm.')),
      open: async (ctx) =>
        ctx.playerSay(
          st(ctx.state) >= ST.MOUSE
            ? t("My school things. And chocolate paper. The mouse! It's from my bag!", 'Meine Schulsachen. Und Schokoladenpapier. Die Maus! Sie kommt aus meiner Tasche!')
            : t('My school things. And… chocolate paper? Hmm.', 'Meine Schulsachen. Und … Schokoladenpapier? Hm.')
        ),
      pickup: t('It stays by my desk now.', 'Die bleibt jetzt neben meinem Tisch.'),
    },
  }),
  {
    id: 'peanutdesk',
    name: t('Peanut', 'Peanut'),
    actor: 'peanut',
    walkTo: KIT_SPOT,
    facing: 'right',
    visible: (s) => on(s, 'talkStarted') && !on(s, 'peanutBig'),
    on: {
      lookat: t("Peanut. He's very small. Too small for my talk.", 'Peanut. Er ist sehr klein. Zu klein für meinen Vortrag.'),
      talkto: async (ctx) => ctx.say('peanut', L.toot()),
      pickup: t('No. He stays on my desk now.', 'Nein. Er bleibt jetzt auf meinem Tisch.'),
    },
    onItem: {
      use: {
        strawwater: growPeanut,
        straw: t('The straw is empty. I need one drop of water first.', 'Der Strohhalm ist leer. Ich brauche zuerst einen Tropfen Wasser.'),
        peanuts: feedPeanut('peanut'),
      },
    },
  },
  {
    id: 'peanutbig',
    name: t('Peanut', 'Peanut'),
    actor: 'peanutcat',
    walkTo: KIT_SPOT,
    facing: 'right',
    visible: (s) => on(s, 'peanutBig') && !on(s, 'talkDone'),
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t("Peanut. Now he's as big as a cat!", 'Peanut. Jetzt ist er so groß wie eine Katze!'));
        await ctx.playerSay(peanutFacts(ctx));
      },
      talkto: async (ctx) => ctx.say('peanutcat', L.toot()),
      pickup: t("He's too big now!", 'Er ist jetzt zu groß!'),
    },
    onItem: { use: { peanuts: feedPeanut('peanutcat') } },
  },
  {
    id: 'twigg',
    name: t('Mrs Twigg', 'Frau Twigg'),
    actor: 'twigg',
    // Kit goes up to her from the side she comes from: in front of her desk,
    // or in the aisle in front of the first row (not inside its desks).
    get walkTo() {
      const kit = engine.roomScene?.actors.get('player');
      return kit && kit.x < TWIGG_SPOT.x ? P(226, 412) : P(372, 430);
    },
    visible: (s) => !on(s, 'chapterDone'),
    defaultVerb: 'talkto',
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('peanutBig')
            ? t('Mrs Twigg. She likes elephants! Wow!', 'Frau Twigg. Sie mag Elefanten! Wow!')
            : t('Mrs Twigg, my English teacher. Very tall. Very strict.', 'Frau Twigg, meine Englischlehrerin. Sehr groß. Sehr streng.')
        ),
      talkto: talkToTwigg,
      pickup: t('Mrs Twigg? No!', 'Frau Twigg? Nein!'),
    },
    onItem: {
      give: {
        peanutcase: showPencilCase,
        peanuts: async (ctx) => ctx.say('twigg', t("No, thank you. Rule number two: don't eat in class!", 'Nein, danke. Regel Nummer zwei: Iss nicht im Unterricht!')),
        phone: async (ctx) => ctx.say('twigg', t('No phones in class, Kit!', 'Keine Handys im Unterricht, Kit!')),
        straw: async (ctx) => ctx.say('twigg', t('A straw? No, thank you.', 'Ein Strohhalm? Nein, danke.')),
      },
    },
  },
  {
    id: 'grandma',
    name: t('Grandma', 'Oma'),
    actor: 'grandma',
    // Chapter 2 has its own Grandma: `grandmaclass`.
    visible: (s) => on(s, 'chapterDone') && !c2(s),
    defaultVerb: 'talkto',
    on: {
      lookat: t('Grandma! In my classroom!', 'Oma! In meinem Klassenzimmer!'),
      talkto: async (ctx) => {
        await ctx.say('grandma', t('A giant elephant, dear! Grandpa sends crazy things.', 'Ein Riesenelefant, Schätzchen! Opa schickt verrückte Sachen.'));
        await ctx.playerSay(t('Yes, Grandma. Very crazy things.', 'Ja, Oma. Sehr verrückte Sachen.'));
      },
    },
  },
  ...C2_HOTSPOTS,
];

// The straw with its drop belongs to Peanut: everywhere else, "Not now."
for (const h of HOTSPOTS) {
  const use = (h.onItem ??= {}).use ?? (h.onItem.use = {});
  if (!use.strawwater) use.strawwater = L.notNow();
}

// ---- the room -----------------------------------------------------------------------------

const box = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x, y: b.y, w: b.w, h: b.h });
const KITDESK_BOX = { x: CL.kitDesk - 44, y: 350, w: 88, h: 62 };
const FRONT_BOX = { x: CL.otherDesk - 44, y: 300, w: 88, h: 116 };
const WANDADESK_BOX = { x: CL.wandaDesk - 44, y: 350, w: 88, h: 62 };
const WANDASEAT_BOX = { x: CL.wandaDesk - 32, y: 318, w: 64, h: 80 };
const CHAIRS_BOX = { x: CL.kitDesk - 40, y: 370, w: CL.wandaDesk - CL.kitDesk + 70, h: 46 };
const POP_BOX = { x: CL.peanut.x - 40, y: CL.peanut.y - 90, w: 80, h: 80 };

/** The room's chapter-1 actors, plus (all off-screen until then) chapter 2's
 *  shared ones: a static list, not a getter on c2Started, because the
 *  handover runs in a classroom loaded in chapter 1 (actors are spawned when
 *  a room loads). */
const ACTORS: RoomActorPlacement[] = withC2Actors([
  { id: 'twigg', x: TWIGG_SPOT.x, y: TWIGG_SPOT.y, facing: 'down' },
  { id: 'peanut', x: AWAY.x, y: AWAY.y },
  { id: 'peanutcat', x: AWAY.x, y: AWAY.y },
  { id: 'mouse', x: AWAY.x, y: AWAY.y },
  { id: 'grandma', x: AWAY.x, y: AWAY.y },
  { id: 'classvoice', x: CLASS_VOICE.x, y: CLASS_VOICE.y },
  { id: 'wandaclass', x: WANDA_VOICE.x, y: WANDA_VOICE.y },
  { id: 'grandpavoice', x: AWAY.x, y: AWAY.y },
  { id: 'peanutvoice', x: AWAY.x, y: AWAY.y },
]);

// Static, chapter 2 included: the handover happens in the classroom Kit is
// already in, so no room entry would load a chapter-2-only cast in time.
const ASSETS: AssetManifest = withC2Casts({
  svgActors: [TWIGG_ACTOR, PEANUT_CAT, ...KIT_PHONE_CAST],
  svgImages: [...CLASSDOOR_FRAMES, ...WINDOW_EARS_FRAMES],
  anims: [
    { key: 'classroom-classdoor', textures: CLASSDOOR_FRAMES.map((f) => f.key), frameRate: 4 },
    { key: 'classroom-windowears', textures: WINDOW_EARS_FRAMES.map((f) => f.key), frameRate: 2 },
  ],
});

// ---- chapter 5 (chapter5-spec.md B1–B4, H1): the frame; its scenes come in through `c5Hooks` ----

const c5Spots = lazy5(() => c5Hotspots({ old: HOTSPOTS, hide: CLASSROOM5_HIDE, own: CLASSROOM5_SPOTS, table: CLASSROOM5_TABLE }));
const c5Layers = lazy5(classroom5Layers);
const c5Ambients = [...C5_AMBIENTS, ...CLASSROOM5_AMBIENTS];
/** The floor while the class sits at its desks (chapters 1 and 5). */
const WALK_WITH_CLASS = [P(10, 318), P(112, 318), P(112, 386), P(338, 386), P(348, 418), P(712, 418), P(770, 362), P(950, 362), P(952, 446), P(8, 446)];

const LAYERS: LayerDef[] = [
  { id: 'bg', depth: Layer.BEHIND, svg: classroomBg() },
  // Chapter 2: nine o'clock.
  { id: 'clock9', depth: Layer.BEHIND, ...box(CLOCK9_BOX), svg: clock9(), visible: c2 },
  { id: 'board', depth: Layer.BEHIND, ...box(CL.board), svg: (s) => boardChalk(factsOf(s)) },
  // Chapter 2 puts the fish back (classLeaves).
  { id: 'tankwater', depth: Layer.BEHIND, ...box(CL.tank), svg: tankWater(), visible: (s) => st(s) < ST.DRUNK || fishHome(s) },
  { id: 'bubbles', depth: Layer.BEHIND, ...box(BUBBLES), svg: bubbles(), alpha: 0, visible: (s) => st(s) < ST.DRUNK || fishHome(s) },
  { id: 'mug', depth: Layer.BEHIND, ...box(MUG_BOX), svg: (s) => mug(st(s) >= ST.MUG && !fishHome(s)) },
  { id: 'windowelephant', depth: Layer.BEHIND, ...box(WINDOW_ELEPHANT), svg: windowElephant(), visible: (s) => st(s) >= ST.WINDOW && !c2(s) },
  // Chapter 2: far away over the roofs, Peanut's ears (he sits in the canal).
  { id: 'windowears', depth: Layer.BEHIND, ...box(WINDOW_EARS), anim: 'classroom-windowears', visible: c2 },
  { id: 'pigeon', depth: Layer.BEHIND, ...box(PIGEON), svg: pigeon(), alpha: 0 },
  { id: 'rows', depth: Layer.BEHIND, svg: rows(), visible: (s) => st(s) < ST.GIANT },
  ...BOBBING.map((b) => ({ id: b.id, depth: Layer.BEHIND, ...HEAD_BOX(b), svg: bobbingHead(b), visible: (s: GameState) => st(s) < ST.GIANT })),
  { id: 'deskspushed', depth: Layer.BEHIND, svg: desksPushed(), visible: (s) => st(s) >= ST.GIANT && !classGone(s) },
  // Chapter 2, once the class has gone skating: the heap of desks alone.
  { id: 'deskspushedempty', depth: Layer.BEHIND, svg: desksPushed(false), visible: classGone },
  { id: 'paperball', depth: Layer.BEHIND, x: 0, y: 0, w: 16, h: 16, svg: paperBall(), alpha: 0 },
  // Kit's desk sits lower in the depth order than the front row, so tiny
  // Peanut (feet on its top, y 371) stands on it.
  { id: 'kitdesk', depth: 365, ...KITDESK_BOX, svg: local(KITDESK_BOX.x, KITDESK_BOX.y, kitDesk()), visible: (s) => st(s) < ST.GIANT },
  // The open pencil case on it: in front of tiny Peanut, who climbs out of
  // it; behind him once he is as big as a cat.
  { id: 'pencilcase', depth: 372, ...box(PENCILCASE), svg: local(PENCILCASE.x, PENCILCASE.y, pencilCase()), visible: (s) => on(s, 'talkStarted') && !on(s, 'peanutBig') },
  { id: 'pencilcasebig', depth: 366, ...box(PENCILCASE), svg: local(PENCILCASE.x, PENCILCASE.y, pencilCase()), visible: (s) => on(s, 'peanutBig') && st(s) < ST.GIANT },
  { id: 'frontpupil', depth: 410, ...FRONT_BOX, svg: local(FRONT_BOX.x, FRONT_BOX.y, frontPupil()), visible: (s) => st(s) < ST.GIANT },
  { id: 'wandadesk', depth: 410, ...WANDADESK_BOX, svg: local(WANDADESK_BOX.x, WANDADESK_BOX.y, wandaDesk()), visible: (s) => st(s) < ST.GIANT },
  { id: 'wandaseat', depth: 410, ...WANDASEAT_BOX, svg: local(WANDASEAT_BOX.x, WANDASEAT_BOX.y, wandaSeat()), visible: (s) => on(s, 'strawTaken') && st(s) < ST.GIANT },
  { id: 'frontchairs', depth: 410, ...CHAIRS_BOX, svg: local(CHAIRS_BOX.x, CHAIRS_BOX.y, frontChairs()), visible: (s) => st(s) < ST.GIANT },
  // Wanda keeps her seat when the desks fly; then she picks up the mouse.
  { id: 'wandaroom', depth: 418, ...box(WANDA_BOX), svg: wandaInRoom('wanda'), visible: (s) => on(s, 'strawTaken') && st(s) >= ST.GIANT && st(s) < ST.WANDA && !c2(s) },
  { id: 'wandamouse', depth: 418, ...box(WANDA_BOX), svg: wandaInRoom('mouse'), visible: (s) => on(s, 'strawTaken') && st(s) >= ST.WANDA && !c2(s) },
  // Chapter 2: Wanda is up and about (the `wanda` actor); her chair stays.
  { id: 'wandachair', depth: 418, ...box(WANDA_BOX), svg: wandaInRoom('none'), visible: c2 },
  // Chapter 2: the class crowds the door (CL1–CL2), and Mrs Twigg's pointer under her desk.
  { id: 'classdoor', depth: 330, ...box(CLASSDOOR), anim: 'classroom-classdoor', visible: classAtDoor },
  { id: 'pointer', depth: 384, ...box(POINTER_BOX), svg: pointerUnderDesk(), visible: (s) => c2(s) && !on(s, 'pointerTaken') },
  { id: 'bagbydesk', depth: 413, ...box(BAG_BOX), svg: (s) => schoolBag(st(s) >= ST.MOUSE), visible: (s) => on(s, 'talkStarted') },
  { id: 'peanutgiant', depth: 415, ...box(CL.giant), svg: (s) => peanutGiant(false, st(s) >= ST.MOUSE), visible: (s) => st(s) >= ST.GIANT && st(s) < ST.LIFT },
  { id: 'peanutgianttwigg', depth: 415, ...box(CL.giant), svg: peanutGiant(true), visible: (s) => st(s) >= ST.LIFT && st(s) < ST.OUT },
  // Transient staging, shown by alpha only (a repaint must not hide them).
  { id: 'fishjump', depth: Layer.FRONT, x: 0, y: 0, ...FISHJUMP, svg: fishJump(), alpha: 0 },
  { id: 'pop', depth: Layer.FRONT, ...POP_BOX, svg: popStar(), alpha: 0 },
  { id: 'twiggfly', depth: Layer.FRONT, x: 0, y: 0, w: TWIGG_FLY.w, h: TWIGG_FLY.h, svg: twiggFlying(), alpha: 0 },
  { id: 'ring', depth: Layer.FRONT, x: 0, y: 0, ...RING_BOX, svg: ringRing(), alpha: 0 },
  { id: 'sun', depth: Layer.FRONT, svg: sunbeams(), alpha: 0.2 },
  { id: 'dust', depth: Layer.FRONT, svg: dust(), alpha: 0.5 },
  { id: 'light', depth: Layer.FRONT, svg: `<rect width="${CL.w}" height="${CL.h}" fill="#fff0c0"/>`, alpha: 0.05 },
];

const room: RoomDef = {
  id: 'classroom',
  name: t("Mrs Twigg's classroom", 'Frau Twiggs Klassenzimmer'),
  size: { w: CL.w, h: CL.h },
  get layers() {
    return c5(engine.state) ? c5Layers() : LAYERS;
  },

  // The aisle in front of the desks, the floor by the door and Mrs Twigg's
  // desk, and the corner by the fish tank; after the finale the middle of the
  // room is free.
  walkArea: (s) =>
    c5(s)
      ? WALK_WITH_CLASS
      : classAtDoor(s)
      ? [P(240, 386), P(338, 386), P(350, 362), P(770, 362), P(950, 362), P(952, 446), P(240, 446)]
      : on(s, 'chapterDone')
      ? [P(10, 318), P(112, 318), P(112, 386), P(338, 386), P(350, 362), P(770, 362), P(950, 362), P(952, 446), P(8, 446)]
      : WALK_WITH_CLASS,
  // After the chapter Wanda keeps her chair in the middle of the floor.
  holes: (s) => (!c5(s) && on(s, 'chapterDone') && on(s, 'strawTaken') ? [[P(626, 386), P(696, 386), P(696, 426), P(626, 426)]] : []),
  scaling: { yTop: 320, scaleTop: 0.94, yBottom: 445, scaleBottom: 1.1 },

  get music() {
    if (c5(engine.state)) return c5Music(engine.state, 'classroom');
    return engine.state?.getFlag('c2Started') ? 'school' : engine.state?.getFlag('chapterDone') ? 'finale' : 'school';
  },
  get assets() {
    return c5(engine.state) ? withC5Casts(ASSETS, 'classroom') : ASSETS;
  },

  entries: {
    door: { x: 70, y: 410, facing: 'right' },
  },

  get actors() {
    return c5(engine.state) ? withC5Actors(ACTORS) : ACTORS;
  },

  onExit: async (ctx) => {
    dropTurn();
    if (c5(ctx.state)) return c5Exit(ctx, 'classroom');
  },
  async onEnter(ctx) {
    const s = ctx.state;
    stage = 0;
    if (c5(s)) {
      dropTurn();
      return c5Enter(ctx, 'classroom');
    }
    // Turns aren't saved: back in one of chapter 2's (a reload), it is given
    // again, in order — the opening's while Kit's plan is still to come,
    // Wanda's (behind it) while she has not joined: the fish wait in the mug.
    dropTurn();
    fishStaged = c2(s) && on(s, 'classQuiet') && !on(s, 'wandaJoined');
    kidsStaged = false;
    classTalks = 0;
    placeActors(ctx);
    await ctx.repaint();
    if (c2(s) && !on(s, 'once:c2Opening') && !on(s, 'wandaJoined')) giveTurn(ctx, OPENING_TURN);
    if (fishStaged) giveTurn(ctx, WANDA_TURN);
    await stepIn(ctx, IN_DOOR, room.entries.door);
    if (!on(s, 'lateSaid')) return arrival(ctx);
    if (on(s, 'talkDone') && !on(s, 'chapterDone')) return finale(ctx);
    if (on(s, 'peanutBig') && !on(s, 'talkDone')) return runTalk(ctx, true);
    if (on(s, 'talkStarted') && !on(s, 'peanutBig')) {
      ctx.face('twigg', 'left');
      await ctx.say('twigg', t("Ah, Kit. We're waiting!", 'Ah, Kit. Wir warten!'));
      if (ctx.easyMode) await dropHint(ctx);
    }
  },
  get ambients() {
    return c5(engine.state) ? c5Ambients : AMBIENTS;
  },

  get hotspots() {
    return c5(engine.state) ? c5Spots() : HOTSPOTS;
  },
};

const AMBIENTS: AmbientDef[] = [
  {
    // Wanda and the fish after the player's turn (classLeaves hands it over).
    every: [200, 200],
    run: async (ctx) => {
      if (turnTaken(ctx, WANDA_TURN) && !ctx.flag('wandaJoined')) await ctx.cutscene((c) => wandaJoins(c));
    },
  },
  {
    // The chapter-2 starter (spec §1.3): once chapter 1 has ended and
    // nothing else runs, the handover in a cutscene of its own (so an Esc
    // in the finale never reaches it). It covers the end of the finale,
    // every save made after it, and the dev scene classroom-end.
    every: [200, 200],
    run: async (ctx) => {
      if (!ctx.busy && ctx.flag('chapterDone') && !ctx.flag('c2Started')) await ctx.cutscene((c) => startChapter2(c));
    },
  },
  {
    // The opening's rest after the player's turn (startChapter2 hands it over).
    every: [200, 200],
    run: async (ctx) => {
      if (!turnTaken(ctx, OPENING_TURN)) return;
      await ctx.cutscene(async (c) => {
        await c.once('c2Opening', openingRest);
      });
    },
  },
  {
    // Chapter 2: the class at the door shouts for the elephant.
    every: [6000, 9000],
    run: async (ctx) => {
      if (ctx.busy || !classAtDoor(ctx.state)) return;
      shoutWant = !shoutWant;
      await classSay(ctx, shoutWant ? t('We want the elephant!', 'Wir wollen den Elefanten!') : t('ELEPHANT!', 'ELEFANT!'));
    },
  },
  {
    // Bubbles rise in the fish tank.
    every: [900, 1800],
    run: async (ctx) => {
      if (st(ctx.state) >= ST.DRUNK && !fishHome(ctx.state)) return;
      const b = ctx.layerObj('bubbles');
      b.setPosition(BUBBLES.x, BUBBLES.y + 12).setAlpha(0);
      await ctx.tween(b, { y: BUBBLES.y - 6, alpha: 1, ease: 'Sine.easeOut' }, 700, { skippable: false });
      await ctx.tween(b, { y: BUBBLES.y - 14, alpha: 0 }, 500, { skippable: false });
    },
  },
  {
    // A pigeon lands on the window ledge outside, pecks, and leaves.
    every: [16000, 30000],
    run: async (ctx) => {
      const p = ctx.layerObj('pigeon');
      p.setPosition(PIGEON.x + 14, PIGEON.y - 18).setAlpha(0);
      await ctx.tween(p, { x: PIGEON.x, y: PIGEON.y, alpha: 1, ease: 'Sine.easeOut' }, 700, { skippable: false });
      for (let k = 0; k < 3; k++) {
        await ctx.wait(500 + Math.random() * 700);
        await ctx.tween(p, { y: PIGEON.y + 2, yoyo: true }, 120, { skippable: false });
      }
      await ctx.wait(900);
      await ctx.tween(p, { x: PIGEON.x + 24, y: PIGEON.y - 22, alpha: 0, ease: 'Sine.easeIn' }, 600, { skippable: false });
    },
  },
  {
    // A few heads bob.
    every: [1200, 3200],
    run: async (ctx) => {
      if (st(ctx.state) >= ST.GIANT) return;
      const b = pick(BOBBING);
      const h = ctx.layerObj(b.id);
      const y = HEAD_BOX(b).y;
      await ctx.tween(h, { y: y - 3, yoyo: true, repeat: Math.random() < 0.5 ? 1 : 0, ease: 'Sine.easeInOut' }, 180, { skippable: false });
      h.y = y;
    },
  },
  {
    // Before the talk: a paper ball across the back rows — and Mrs Twigg
    // spins round.
    every: [13000, 22000],
    run: async (ctx) => {
      const s = ctx.state;
      if (ctx.busy || !on(s, 'lateSaid') || on(s, 'talkStarted')) return;
      const ball = ctx.layerObj('paperball');
      const left = Math.random() < 0.5;
      const [x0, x1] = left ? [740, 400] : [400, 740];
      ball.setPosition(x0, 262).setAlpha(1);
      ctx.face('twigg', 'up');
      await Promise.all([
        ctx.tween(ball, { x: x1 }, 900, { skippable: false }),
        (async () => {
          await ctx.tween(ball, { y: 214, ease: 'Sine.easeOut' }, 450, { skippable: false });
          await ctx.tween(ball, { y: 266, ease: 'Sine.easeIn' }, 450, { skippable: false });
        })(),
      ]);
      ball.setAlpha(0);
      if (ctx.busy) {
        // Something started meanwhile: face the class again, unless that
        // scene has already turned her some other way.
        if (ctx.actor('twigg').facing === 'up') ctx.face('twigg', 'down');
        return;
      }
      ctx.face('twigg', 'down');
      await ctx.say('twigg', t("Don't throw things!", 'Nicht mit Sachen werfen!'));
    },
  },
  {
    // During the talk, Kit's school bag wiggles now and then (the mouse!).
    every: [5000, 11000],
    run: async (ctx) => {
      const s = ctx.state;
      if (!on(s, 'talkStarted') || st(s) >= ST.MOUSE) return;
      const bag = ctx.layerObj('bagbydesk');
      await ctx.tween(bag, { x: BAG_BOX.x + 2, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }, 70, { skippable: false });
      bag.x = BAG_BOX.x;
    },
  },
  {
    // Dust drifts in the sunbeam.
    every: [2500, 4500],
    run: async (ctx) => {
      const d = ctx.layerObj('dust');
      await ctx.tween(d, { y: 6, alpha: 0.8, ease: 'Sine.easeInOut' }, 2200, { skippable: false });
      await ctx.tween(d, { y: 0, alpha: 0.4, ease: 'Sine.easeInOut' }, 2200, { skippable: false });
    },
  },
];

const ARRIVAL = { ...CANTEEN_DONE };
const TALK = { ...ARRIVAL, lateSaid: true, talkStarted: true };
const BIG = { ...TALK, peanutBig: true };

export const CLASSROOM: RoomModule = {
  room,
  items: ITEMS,
  icons: [{ key: 'icon-pointer', width: 64, height: 48, svg: pointerIcon() }],
  dialogs: { twiggLate, talk, title, teacherKit, grandma2, ...CLASSROOM5_DIALOGS },
  devScenes: [
    devScene('classroom', 'Classroom · arrival', 'classroom', 'door', { ...ARRIVAL, 'once:classroomIntro': false }, ['phone', 'peanutcase', 'peanuts', 'straw']),
    devScene('classroom-talk', 'Classroom · Peanut too small', 'classroom', 'door', TALK, ['phone', 'peanuts', 'straw']),
    devScene('classroom-big', 'Classroom · the talk', 'classroom', 'door', BIG, ['phone', 'peanuts']),
    // (the finale runs on into chapter 2, so its intros are all still to come, as in a real game)
    devScene('classroom-finale', 'Classroom · the finale', 'classroom', 'door', { ...BIG, boardFacts: 7, talkDone: true, ...C2_FRESH }, ['phone', 'peanuts']),
    devScene('classroom-end', 'Classroom · to be continued', 'classroom', 'door', { ...BIG, boardFacts: 7, talkDone: true, chapterDone: true, ...C2_FRESH }, I1),
    devScene('c2-classroom', 'Ch2 · class at the door', 'classroom', 'door', { ...C2, ...C2_FRESH, 'once:c2Opening': true }, I1),
    devScene('c2-classroom-pointer', 'Ch2 · pointer in hand', 'classroom', 'door', { ...C2, pointerTaken: true, ...C2_FRESH, 'once:c2Opening': true }, I2),
    // The player's turn after the class has gone: Wanda and the fish still to come.
    devScene('c2-classroom-quiet', 'Ch2 · the class has gone', 'classroom', 'door', { ...C2, pointerTaken: true, classQuiet: true, ...C2_FRESH, 'once:c2Opening': true }, I2),
  ],
};
