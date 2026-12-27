import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import {
  Layer,
  type DialogDef,
  type DialogNode,
  type Facing,
  type HotspotDef,
  type ItemDef,
  type Rect,
  type RoomDef,
  type Vec2,
} from '../../engine/types';
import { t } from '../lang';
import { stepIn } from '../moves';
import type { RoomModule } from '../module';
import { CANTEEN_DONE, MARKET_DONE, devScene } from '../dev';
import { DOLLOP_CAST } from '../art/cast/dollop';
import { WANDA_CAST } from '../art/cast/wanda';
import {
  BUS,
  CANTEEN_ICONS,
  CT,
  DOOR_OPEN,
  JUICE,
  KID_HEAD,
  PAPER_FLAP,
  RULE5,
  SECOND_HAND,
  STEAM,
  TABLE_LAYER,
  THINGS,
  animalPaper,
  bus,
  canteenBg,
  doorOpenArt,
  juiceBox,
  kidHead,
  nearTable,
  pencilThings,
  rule5,
  secondHand,
  steam,
  tinTower,
  warmLight,
  yardView,
} from '../art/canteen';

// ---- the canteen ---------------------------------------------------------------------
// Bus 30 drops Kit at the schoolyard door; it's twenty to nine, the Breakfast
// Club is on. Mrs Dollop, the dinner lady, takes Peanut for a mouse and jumps
// onto the bench in front of the classroom door (intro, `dollopScared`).
//
//  C1  Peanut goes into the elephant pencil case (`peanut` + `pencilcase` →
//      `peanutcase`, `peanutHidden`); told so ("It's in my pencil case." in
//      her dialog, or given the case), she climbs down, paints rule number five
//      on the poster and goes back to her counter (`dollopDown`): the door to
//      the classroom is free.
//  C2  Wanda, the new girl, sits alone at the long table. Ask her how she is,
//      be her friend (`wandaFriend`), then trade some peanuts for the straw
//      of her juice box (`strawTaken`, +`straw`); she goes to class.
//
// C1 and C2 come in any order; C2 can wait until Kit comes back from the
// classroom during her talk. The straw + the water jug makes `strawwater`
// (the classroom's fish tank and vase do the same).

const P = (x: number, y: number): Vec2 => ({ x, y });
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

function at(id: string, name: string, r: Rect, walkTo: Vec2 | undefined, facing: Facing | undefined, rest: Partial<HotspotDef>): HotspotDef {
  return { id, name, rect: r, walkTo, facing, ...rest };
}

/** Mrs Dollop: on the bench in front of the classroom door, or at her counter. */
const BENCH_SPOT = P(882, 371);
const COUNTER_SPOT = P(252, 362);
/** In front of the long table, under the rules poster: she paints rule
 *  number five from here (a big, strong woman reaches over a table). */
const POSTER_SPOT = P(428, 416);
/** Where she lands when she climbs down from the bench. */
const HOP_DOWN = P(904, 420);
/** Where Kit stands to talk to her, on the bench or at the counter. */
const KIT_AT_BENCH = P(790, 414);
const KIT_AT_COUNTER = P(372, 412);
/** In front of the long table, well to Wanda's right: Kit faces her in
 *  profile, and her lines stay clear of Wanda's face. */
const KIT_AT_WANDA = P(CT.wanda.x + 170, 424);
/** In front of the classroom door. */
const DOOR_SPOT = P(904, 412);
/** Where Kit comes in: past the bench out of the classroom, and in front of the yard's door. */
const DOOR_STEP = P(916, 403);
const YARD_STEP = P(62, 354);
/** Where Wanda steps out from her seat, at the left end of the long table. */
const WANDA_OUT = P(388, 380);

const onBench = (s: GameState): boolean => !!s.getFlag('dollopScared') && !s.getFlag('dollopDown');
const down = (s: GameState): boolean => !!s.getFlag('dollopDown');
const wandaHere = (s: GameState): boolean => !s.getFlag('strawTaken');
/** Kit has told Wanda her name: the dialog's first choice ("Hi! My name is
 *  Kit…", `once`) is used up — or they are friends already (dev scenes). */
const WANDA_HI = 'wanda:main:0';
const introduced = (s: GameState): boolean => s.usedChoices.includes(WANDA_HI) || !!s.getFlag('wandaFriend');

// ---- walk area -------------------------------------------------------------------------
// The floor in front of the counter and the wall. The long table stands from
// the wall out to its front feet (y 405): Kit walks round it in front, never
// behind it (that is Wanda's seat). Right of x 812 the bench stands in front
// of the door: the floor starts in front of it.

const WALK: Vec2[] = [
  P(12, 352), P(118, 352), P(124, 357), P(392, 357), P(392, 409), P(708, 409), P(708, 350),
  P(812, 350), P(812, 403), P(948, 403), P(948, 445), P(12, 445),
];

// ---- staging helpers --------------------------------------------------------------------

/** Put the people where the story has them (also done on entry). */
function placeNpcs(ctx: ScriptContext): void {
  const d = onBench(ctx.state) ? BENCH_SPOT : COUNTER_SPOT;
  ctx.place('dollop', d.x, d.y, 'down');
  if (wandaHere(ctx.state)) ctx.place('wanda', CT.wanda.x, CT.wanda.y, 'left');
  else ctx.place('wanda', -300, CT.wanda.y);
  ctx.place('peanutonkit', -300, 420);
}

/** Peanut peeks out of Kit's hair (the `peanutonkit` frame at her feet). */
async function peanutPeek(ctx: ScriptContext, pose = 'sniff', ms = 1300): Promise<void> {
  const p = ctx.player;
  ctx.face('player', 'down');
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
  await ctx.animate('peanutonkit', pose, ms);
}

/** Peanut out in the open while Mrs Dollop is on her bench: she sees "the mouse". */
async function dollopSeesPeanut(ctx: ScriptContext): Promise<void> {
  if (onBench(ctx.state)) await ctx.say('dollop', L.eekNear());
}

function peanutAway(ctx: ScriptContext): void {
  ctx.place('peanutonkit', -300, 420);
}

/** One big cartoon jump in an arc (tweens; Esc lands it at once). */
async function jump(ctx: ScriptContext, id: string, to: Vec2, height: number, ms: number): Promise<void> {
  const s = ctx.actor(id).sprite;
  const peak = Math.min(s.y, to.y) - height;
  await Promise.all([
    ctx.tween(s, { x: to.x, ease: 'Linear' }, ms),
    (async () => {
      await ctx.tween(s, { y: peak, ease: 'Quad.easeOut' }, ms / 2);
      await ctx.tween(s, { y: to.y, ease: 'Quad.easeIn' }, ms / 2);
    })(),
  ]);
  ctx.place(id, to.x, to.y);
}

// ---- lines used in more than one place ------------------------------------------------

const L = {
  eekNear: () => t("EEEK! Don't come near me!", 'IIIH! Komm mir nicht zu nahe!'),
  whyMice: () => t("I'm big. I'm strong. I was in a circus! But mice are small. And FAST. Eek!", 'Ich bin groß. Ich bin stark. Ich war im Zirkus! Aber Mäuse sind klein. Und SCHNELL. Iiih!'),
  inCase: () => t("It's in my pencil case.", 'Sie ist in meinem Mäppchen.'),
  thisIsPeanut: () => t("This is Peanut. He's my elephant.", 'Das ist Peanut. Er ist mein Elefant.'),
  wandaPeanut: () => t('An elephant! So small! I like elephants. But mice are my favourite animals.', 'Ein Elefant! So klein! Ich mag Elefanten. Aber Mäuse sind meine Lieblingstiere.'),
  canIHaveStraw: () => t('Can I have your straw, please?', 'Kann ich bitte deinen Strohhalm haben?'),
  wandaHungry: () => t("My straw? Well… OK. But I'm hungry. I don't like beans.", 'Meinen Strohhalm? Na ja … okay. Aber ich habe Hunger. Ich mag keine Bohnen.'),
  noWater: () => t('NO! No water, Peanut!', 'NEIN! Kein Wasser, Peanut!'),
  forPeanut: () => t("Not now. It's for Peanut.", 'Jetzt nicht. Der ist für Peanut.'),
  notHere: () => t('Not yet. Later, on my desk!', 'Noch nicht. Später, auf meinem Tisch!'),
  trunk: () => t("Peanut has got a trunk. He doesn't need a straw!", 'Peanut hat einen Rüssel. Er braucht keinen Strohhalm!'),
  dontRun: () => t("DON'T RUN!", 'NICHT RENNEN!'),
  bigSmall: () => t("She's big. I'm small.", 'Sie ist groß. Ich bin klein.'),
  inFront: () => t('Mrs Dollop is in front of the door.', 'Frau Dollop steht vor der Tür.'),
  notNice: () => t("No. That isn't nice!", 'Nein. Das ist nicht nett!'),
  talkToHer: () => t("Let's talk to her.", 'Lass uns mit ihr reden.'),
  busyBeans: () => t("They're busy with their beans.", 'Sie sind mit ihren Bohnen beschäftigt.'),
  canIGo: () => t('Can I go to my classroom, please?', 'Darf ich bitte in mein Klassenzimmer gehen?'),
};

// ---- scenes -----------------------------------------------------------------------------

/** First entry, off bus 30: Mum's bus leaves, Mrs Dollop sees "a mouse". */
async function intro(ctx: ScriptContext): Promise<void> {
  // Through the window, Mum's bus waits at the stop; Mum waves, and off it goes.
  ctx.face('player', 'left');
  const b = ctx.layerObj('bus');
  b.setPosition(BUS.x, BUS.y).setVisible(true);
  await ctx.wait(500);
  await ctx.playerSay(t('Bye, Mum!', 'Tschüss, Mama!'));
  await ctx.tween(b, { x: BUS.x - 150, ease: 'Sine.easeIn' }, 2200);
  b.setVisible(false);
  ctx.face('player', 'right');
  await ctx.say('dollop', t('Good morning! BEANS! Beans for breakfast!', 'Guten Morgen! BOHNEN! Bohnen zum Frühstück!'));
  // Peanut peeks out of Kit's hair and sniffs at the beans.
  await peanutPeek(ctx, 'sniff', 1600);
  await ctx.say('dollop', t('Is that… a MOUSE? EEEEEK!', 'Ist das … eine MAUS? IIIIIIH!'));
  // One big jump: onto the bench in front of the classroom door.
  ctx.setFlag('dollopScared');
  await ctx.repaint();
  ctx.face('dollop', 'right');
  await jump(ctx, 'dollop', BENCH_SPOT, 170, 1100);
  ctx.sfx('step');
  ctx.shake(260, 0.008);
  ctx.face('dollop', 'down');
  await ctx.say('dollop', t("I'm NOT coming down! Rule number three: don't bring animals to school!", 'Ich komme NICHT runter! Regel Nummer drei: Bring keine Tiere mit in die Schule!'));
  await ctx.say('dollop', t("And rule number five: DON'T BRING MICE TO MY CANTEEN!", 'Und Regel Nummer fünf: BRING KEINE MÄUSE IN MEINE MENSA!'));
  peanutAway(ctx);
  await ctx.playerSay(t("There's no rule number five.", 'Es gibt keine Regel Nummer fünf.'));
  await ctx.say('dollop', t('There is NOW!', 'JETZT schon!'));
}

/** C1, part one: Peanut moves into the elephant pencil case. */
async function hidePeanut(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('dollopScared')) {
    await ctx.playerSay(t('Why? Peanut is happy in my hair.', 'Warum? Peanut fühlt sich in meinen Haaren wohl.'));
    return;
  }
  await peanutPeek(ctx, 'sniff', 700);
  await dollopSeesPeanut(ctx);
  await ctx.playerSay(t('Peanut, look! An elephant house!', 'Peanut, schau! Ein Elefantenhaus!'));
  // Out come the pencil case's things: they tumble onto the floor beside
  // Kit (below her lines, on the side with more room), then into her bag.
  const p = ctx.player;
  const th = ctx.layerObj('things');
  const right = p.x < CT.w / 2;
  const x = Math.max(0, Math.min(CT.w - THINGS.w, right ? p.x + 26 : p.x - 26 - THINGS.w));
  const floorY = p.y - THINGS.h + 4;
  th.setPosition(x, floorY - 46).setAlpha(0).setVisible(true);
  ctx.sfx('pickup');
  await ctx.tween(th, { alpha: 1, y: floorY - 58, ease: 'Quad.easeOut' }, 220);
  await ctx.tween(th, { y: floorY, ease: 'Bounce.easeOut' }, 620);
  await ctx.playerSay(t('My pen, my rubber, my ruler…', 'Mein Stift, mein Radiergummi, mein Lineal …'));
  await ctx.playerSay(t('…my pencil sharpener, my felt tips, my glue and my scissors.', '… mein Spitzer, meine Filzstifte, mein Kleber und meine Schere.'));
  await ctx.tween(th, { alpha: 0, y: floorY - 20, ease: 'Sine.easeIn' }, 380);
  th.setVisible(false);
  await ctx.playerSay(t('Into my school bag… Now the pencil case is empty.', 'Ab in die Schultasche … Jetzt ist das Mäppchen leer.'));
  // Peanut climbs in; a happy toot through the zip.
  await ctx.animate('peanutonkit', 'toot', 900);
  peanutAway(ctx);
  ctx.setFlag('peanutHidden');
  ctx.removeItem('peanut');
  ctx.removeItem('pencilcase');
  ctx.addItem('peanutcase');
  await ctx.playerSay(t('Shhh, Peanut!', 'Pssst, Peanut!'));
  if (ctx.easyMode && !ctx.flag('dollopDown')) await ctx.playerSay(t("Now let's tell Mrs Dollop!", 'Jetzt sagen wir es Frau Dollop!'));
}

/** C1, the end: she climbs down, paints rule five, goes back to her counter. */
async function dollopClimbsDown(ctx: ScriptContext): Promise<void> {
  await ctx.say('dollop', t('In your pencil case? Is it closed? … Good! Phew!', 'In deinem Mäppchen? Ist es zu? … Gut! Puh!'));
  ctx.setFlag('dollopDown');
  await ctx.repaint();
  // (The new rule waits for her brush.)
  const r5 = ctx.layerObj('rule5');
  r5.setAlpha(0);
  ctx.face('dollop', 'right');
  await jump(ctx, 'dollop', HOP_DOWN, 36, 520);
  ctx.sfx('step');
  ctx.shake(160, 0.004);
  // In front of Kit, along the tables, to the rules poster.
  await ctx.walkTo('dollop', 720, 438);
  await ctx.walkTo('dollop', POSTER_SPOT.x, POSTER_SPOT.y);
  ctx.face('dollop', 'up');
  ctx.face('player', 'left');
  // Big brush strokes: she sways with each one while the paint appears.
  const d = ctx.actor('dollop').sprite;
  const strokes = (async () => {
    for (const a of [5, -4, 5, -4, 4, -3, 0]) {
      ctx.sfx('step');
      await ctx.tween(d, { angle: a, ease: 'Sine.easeInOut' }, 170);
    }
  })();
  await ctx.tween(r5, { alpha: 1 }, 1200);
  await strokes;
  d.setAngle(0);
  // Back to her pots; from there the new rule is in full view.
  await ctx.walkTo('dollop', COUNTER_SPOT.x, COUNTER_SPOT.y);
  ctx.face('dollop', 'right');
  await ctx.say('dollop', t('And THAT is rule number five!', 'Und DAS ist Regel Nummer fünf!'));
  ctx.face('dollop', 'down');
  await ctx.say('dollop', t("Off you go! And DON'T RUN!", 'Ab mit dir! Und NICHT RENNEN!'));
}

/** The classroom door opens for a moment (transient staging: the `dooropen`
 *  layer is hidden again on every room load). */
function doorOpen(ctx: ScriptContext, open: boolean): void {
  ctx.layerObj('dooropen').setVisible(open);
}

/** Kit comes in: from the schoolyard, or out of the classroom past the bench
 *  (not after a load elsewhere in the room). */
async function comeIn(ctx: ScriptContext): Promise<void> {
  const { yard, corridor } = room.entries;
  await stepIn(ctx, YARD_STEP, yard);
  if (Math.hypot(ctx.player.x - corridor.x, ctx.player.y - corridor.y) > 4) return;
  doorOpen(ctx, true);
  await stepIn(ctx, DOOR_STEP, corridor, true);
  doorOpen(ctx, false);
}

/** C2, the end: peanuts for the straw; Wanda goes to class. */
async function wandaTrade(ctx: ScriptContext): Promise<void> {
  await ctx.say('wanda', t('Peanuts! Yes, please!', 'Erdnüsse! Ja, bitte!'));
  ctx.sfx('pickup');
  await ctx.say('wanda', t("Here's my straw. See you in class, Kit!", 'Hier ist mein Strohhalm. Bis gleich in der Klasse, Kit!'));
  ctx.setFlag('strawTaken');
  ctx.addItem('straw');
  await ctx.repaint();
  // She gets up, steps out at the end of the table, walks round in front of
  // it and out through the classroom door.
  const w = ctx.actor('wanda').sprite;
  ctx.face('wanda', 'left');
  await ctx.tween(w, { x: WANDA_OUT.x, y: WANDA_OUT.y }, 520);
  ctx.place('wanda', WANDA_OUT.x, WANDA_OUT.y);
  await ctx.walkTo('wanda', DOOR_SPOT.x, DOOR_SPOT.y);
  ctx.face('wanda', 'up');
  // (On her bench, Mrs Dollop lets a girl without a mouse squeeze past.)
  if (onBench(ctx.state)) await ctx.say('dollop', t("No mouse? Good. In you go! DON'T RUN!", 'Keine Maus? Gut. Rein mit dir! NICHT RENNEN!'));
  else await ctx.say('dollop', L.dontRun());
  ctx.sfx('open');
  doorOpen(ctx, true);
  await ctx.tween(w, { alpha: 0, y: DOOR_SPOT.y - 10 }, 450);
  ctx.place('wanda', -300, CT.wanda.y);
  w.setAlpha(1);
  await ctx.wait(250);
  doorOpen(ctx, false);
  ctx.sfx('step');
}

/** Peanut's trunk creeps towards the water. */
async function waterGag(ctx: ScriptContext): Promise<void> {
  await peanutPeek(ctx, 'sniff', 1100);
  await ctx.playerSay(L.noWater());
  await dollopSeesPeanut(ctx);
  peanutAway(ctx);
}

async function fillStraw(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('I put the straw in the water. My finger is on top. One drop!', 'Ich stecke den Strohhalm ins Wasser. Mein Finger ist obendrauf. Ein Tropfen!'));
  ctx.removeItem('straw');
  ctx.addItem('strawwater');
}

/** A scene a dialog choice asked for: it runs once the dialog has closed, as
 *  an ordinary cutscene (Esc can't fast-forward inside a dialog). */
type Scene = (ctx: ScriptContext) => Promise<void>;
let afterDialog: Scene | null = null;

function takeAfterDialog(): Scene | null {
  const scene = afterDialog;
  afterDialog = null;
  return scene;
}

async function talk(ctx: ScriptContext, dialogId: string): Promise<void> {
  takeAfterDialog();
  await ctx.dialog(dialogId);
  const scene = takeAfterDialog();
  if (scene) await scene(ctx);
}

async function talkToWandaWithPeanuts(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('wandaFriend')) {
    await ctx.playerSay(L.canIHaveStraw());
    await ctx.say('wanda', L.wandaHungry());
    await talk(ctx, 'wandaStraw');
  } else {
    if (introduced(ctx.state)) await ctx.say('wanda', t('For me? Er… thank you.', 'Für mich? Äh … danke.'));
    else await ctx.say('wanda', t('For me? Er… thank you. But who are you?', 'Für mich? Äh … danke. Aber wer bist du?'));
    await talk(ctx, 'wanda');
  }
}

async function showPeanutToWanda(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(L.thisIsPeanut());
  await wandaMeetsPeanut(ctx);
}

/** Wanda sees Peanut; the first time she asks about him. */
async function wandaMeetsPeanut(ctx: ScriptContext): Promise<void> {
  await ctx.say('wanda', L.wandaPeanut());
  await ctx.once('wandaCapsule', async () => {
    await ctx.say('wanda', t('Why is he so small?', 'Warum ist er so klein?'));
    await ctx.playerSay(t("He's from a magic capsule! From my grandpa.", 'Er kommt aus einer Zauberkapsel! Von meinem Opa.'));
    await ctx.say('wanda', t('Has he got a mouse capsule too?', 'Hat er auch eine Mäuse-Kapsel?'));
  });
}

async function toClassroom(ctx: ScriptContext): Promise<void> {
  if (!down(ctx.state)) {
    await ctx.playerSay(L.inFront());
    return;
  }
  ctx.sfx('open');
  doorOpen(ctx, true);
  await ctx.wait(300);
  await ctx.goToRoom('classroom', 'door', { ownScene: true });
}

// ---- hotspots ---------------------------------------------------------------------------

const HOTSPOTS: HotspotDef[] = [
  at('tables', t('tables', 'Tische'), R(396, 326, 312, 80), P(520, 420), 'up', {
    on: { lookat: t('The Breakfast Club tables.', 'Die Tische vom Frühstücksklub.') },
  }),
  at('banner', t('banner', 'Banner'), R(484, 40, 242, 56), P(600, 420), 'up', {
    on: { lookat: t('"Breakfast Club." Breakfast at school. With beans, of course.', '„Breakfast Club“. Frühstück in der Schule. Natürlich mit Bohnen.') },
  }),
  at('pictures', t('pictures', 'Bilder'), R(488, 104, 198, 46), P(600, 420), 'up', {
    on: { lookat: t('Pictures by the children. A sun, a rainbow… and beans. And an elephant!', 'Bilder von den Kindern. Eine Sonne, ein Regenbogen … und Bohnen. Und ein Elefant!') },
  }),
  at('children', t('children', 'Kinder'), R(CT.kids.x0, 262, CT.kids.x1 - CT.kids.x0, 66), P(652, 422), 'up', {
    on: {
      lookat: t("Children at the Breakfast Club. They're eating beans. Again.", 'Kinder beim Frühstücksklub. Sie essen Bohnen. Schon wieder.'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Hi!', 'Hallo!'));
        await ctx.wait(700);
        await ctx.playerSay(L.busyBeans());
      },
      push: L.notNice(),
      pull: L.notNice(),
      use: L.busyBeans(),
      open: L.busyBeans(),
      close: L.busyBeans(),
      pickup: L.busyBeans(),
    },
    onItem: { give: { peanuts: L.busyBeans(), straw: L.busyBeans() } },
  }),
  at('window', t('window', 'Fenster'), R(4, 32, 122, 116), P(96, 392), 'up', {
    on: {
      lookat: t("The playground. Mum's bus is gone.", 'Der Schulhof. Mamas Bus ist weg.'),
      open: t("No. It doesn't open.", 'Nein. Das geht nicht auf.'),
    },
  }),
  at('yarddoor', t('door', 'Tür'), R(14, 158, 98, 184), P(66, 400), 'left', {
    defaultVerb: 'use',
    on: {
      lookat: t('The playground. The bus stop is out there.', 'Der Schulhof. Da draußen ist die Bushaltestelle.'),
      use: t('The bus is gone. School now!', 'Der Bus ist weg. Jetzt ist Schule!'),
      open: t('The bus is gone. School now!', 'Der Bus ist weg. Jetzt ist Schule!'),
      push: t('The bus is gone. School now!', 'Der Bus ist weg. Jetzt ist Schule!'),
    },
  }),
  at('menu', t('menu', 'Speiseplan'), R(144, 68, 202, 108), P(240, 380), 'up', {
    on: { lookat: t('"Monday: beans. Tuesday: beans. Wednesday: beans and more beans."', '„Montag: Bohnen. Dienstag: Bohnen. Mittwoch: Bohnen und noch mehr Bohnen.“') },
  }),
  at('beans', t('beans', 'Bohnen'), R(122, 236, 108, 54), P(184, 372), 'up', {
    on: {
      lookat: t('A pot of beans. A very big pot of beans.', 'Ein Topf Bohnen. Ein sehr großer Topf Bohnen.'),
      pickup: t('Hot! No, thank you.', 'Heiß! Nein, danke.'),
      use: t('Hot! No, thank you.', 'Heiß! Nein, danke.'),
    },
    onItem: {
      use: {
        peanut: async (ctx) => {
          await peanutPeek(ctx, 'sniff', 1100);
          await ctx.playerSay(t('No, Peanut. Beans are for children.', 'Nein, Peanut. Bohnen sind für Kinder.'));
          await dollopSeesPeanut(ctx);
          peanutAway(ctx);
        },
        straw: t('Beans with a straw? No!', 'Bohnen mit einem Strohhalm? Nein!'),
      },
    },
  }),
  at('tins', t('tins', 'Dosen'), R(300, 174, 100, 180), P(366, 400), 'up', {
    on: {
      lookat: t('A tower of bean tins. How many? Eighty? Ninety? One hundred?', 'Ein Turm aus Bohnendosen. Wie viele? Achtzig? Neunzig? Hundert?'),
      push: tinsTouched,
      pull: tinsTouched,
      pickup: tinsTouched,
    },
  }),
  at('rules', t('rules', 'Regeln'), R(380, 90, 94, 166), P(372, 368), 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t("SCHOOL RULES. One: don't run. Two: don't shout.", 'SCHULREGELN. Eins: Nicht rennen. Zwei: Nicht schreien.'));
        await ctx.playerSay(t("Three: don't bring animals to school. Four: don't be late.", 'Drei: Bring keine Tiere mit in die Schule. Vier: Komm nicht zu spät.'));
        if (ctx.flag('dollopDown')) await ctx.playerSay(t("Five: don't bring mice to the canteen!", 'Fünf: Bring keine Mäuse in die Mensa!'));
        await ctx.playerSay(t('Oops. Number three and number four.', 'Hoppla. Nummer drei und Nummer vier.'));
      },
    },
  }),
  at('jug', t('water', 'Wasser'), R(702, 252, 40, 48), P(726, 366), 'up', {
    on: {
      lookat: t('A jug of water.', 'Ein Krug mit Wasser.'),
      pickup: t("No. It's for the Breakfast Club.", 'Nein. Der ist für den Frühstücksklub.'),
    },
    onItem: {
      use: {
        peanut: waterGag,
        peanutcase: t('No! No water!', 'Nein! Kein Wasser!'),
        straw: fillStraw,
      },
    },
  }),
  at('noticeboard', t('noticeboard', 'Pinnwand'), R(748, 102, 92, 116), P(790, 370), 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay(t('CLUBS. Football Club: Monday. In-line Skating Club: Tuesday, with Grandma Plum!', 'KLUBS. Fußballklub: Montag. Inliner-Klub: Dienstag, mit Oma Plum!'));
        await ctx.playerSay(t('Animal Club: Wednesday.', 'Tierklub: Mittwoch.'));
        await ctx.playerSay(t('Grandma? At MY school?', 'Oma? An MEINER Schule?'));
      },
    },
  }),
  at('lostproperty', t('lost property', 'Fundkiste'), R(752, 290, 74, 62), P(790, 370), 'up', {
    on: {
      lookat: t('Lost things: one shoe, three scarves and a ruler.', 'Verlorene Sachen: ein Schuh, drei Schals und ein Lineal.'),
      pickup: t("They aren't mine.", 'Die gehören mir nicht.'),
      open: t('Lost things: one shoe, three scarves and a ruler.', 'Verlorene Sachen: ein Schuh, drei Schals und ein Lineal.'),
    },
    // The box beside Mrs Dollop is what a child tries first after "In a box!":
    // it gets an answer, and in easy mode a nudge towards Kit's own things.
    onItem: {
      use: {
        peanut: async (ctx) => {
          await ctx.playerSay(t("No! Peanut isn't lost property. He's MINE!", 'Nein! Peanut ist doch keine Fundsache. Er gehört MIR!'));
          if (ctx.easyMode && onBench(ctx.state)) await ctx.playerSay(t('Something small… something of MY things?', 'Etwas Kleines … etwas von MEINEN Sachen?'));
        },
      },
    },
  }),
  at('clock', t('clock', 'Uhr'), R(766, 42, 56, 56), undefined, undefined, {
    on: { lookat: t('Eight forty! The lesson starts now!', 'Acht Uhr vierzig! Der Unterricht fängt jetzt an!') },
  }),
  at('classroomdoor', t('classroom door', 'Klassenzimmertür'), R(856, 130, 96, 212), DOOR_SPOT, 'up', {
    defaultVerb: 'use',
    on: {
      lookat: t('The door to my classroom.', 'Die Tür zu meinem Klassenzimmer.'),
      use: toClassroom,
      open: toClassroom,
      push: async (ctx) => {
        if (down(ctx.state)) await toClassroom(ctx);
        else await ctx.playerSay(L.bigSmall());
      },
    },
  }),
  at('bench', t('bench', 'Bank'), R(816, 354, 132, 46), P(880, 414), 'up', {
    visible: down,
    on: {
      lookat: t("A bench. Mrs Dollop's bench.", 'Eine Bank. Frau Dollops Bank.'),
      use: t('No time to sit down!', 'Keine Zeit zum Hinsetzen!'),
    },
  }),
  at('juice', t('juice', 'Saft'), R(JUICE.x, JUICE.y, JUICE.w, JUICE.h - 4), KIT_AT_WANDA, 'left', {
    on: {
      lookat: (ctx) => ctx.playerSay(ctx.flag('strawTaken') ? t('No straw now.', 'Jetzt ohne Strohhalm.') : t("Wanda's juice. With a straw.", 'Wandas Saft. Mit einem Strohhalm.')),
      pickup: t("That's Wanda's.", 'Der gehört Wanda.'),
    },
    onItem: { use: { straw: t('No. The juice box is empty.', 'Nein. Der Saftkarton ist leer.') } },
  }),
  // ---- the people ----
  {
    id: 'wanda',
    name: t('Wanda', 'Wanda'),
    actor: 'wanda',
    walkTo: KIT_AT_WANDA,
    facing: 'left',
    defaultVerb: 'talkto',
    visible: wandaHere,
    on: {
      lookat: async (ctx) => {
        if (ctx.flag('wandaFriend')) {
          await ctx.playerSay(t('Wanda. My new friend.', 'Wanda. Meine neue Freundin.'));
          return;
        }
        await ctx.playerSay(t("A girl. I don't know her. She's alone. She looks lonely.", 'Ein Mädchen. Ich kenne sie nicht. Sie ist allein. Sie sieht einsam aus.'));
        if (ctx.easyMode) await ctx.playerSay(t("She's lonely. Let's talk to her!", 'Sie ist einsam. Lass uns mit ihr reden!'));
      },
      talkto: (ctx) => talk(ctx, 'wanda'),
      pickup: t('Ha! No.', 'Ha! Nein.'),
      push: L.notNice(),
      pull: L.notNice(),
      use: L.talkToHer(),
      open: L.talkToHer(),
      close: L.talkToHer(),
    },
    onItem: {
      give: {
        peanuts: talkToWandaWithPeanuts,
        peanut: showPeanutToWanda,
        peanutcase: showPeanutToWanda,
        pencilcase: (ctx) => ctx.say('wanda', t('An elephant pencil case! Cool!', 'Ein Elefanten-Mäppchen! Cool!')),
      },
    },
  },
  {
    id: 'dollop',
    name: t('Mrs Dollop', 'Frau Dollop'),
    actor: 'dollop',
    get walkTo() {
      return onBench(engine.state) ? KIT_AT_BENCH : KIT_AT_COUNTER;
    },
    get facing(): Facing {
      return onBench(engine.state) ? 'right' : 'left';
    },
    defaultVerb: 'talkto',
    on: {
      lookat: async (ctx) => {
        if (onBench(ctx.state)) {
          await ctx.playerSay(t("Mrs Dollop, the dinner lady. She's very big and very strong.", 'Frau Dollop, die Mensafrau. Sie ist sehr groß und sehr stark.'));
          await ctx.playerSay(t("But she doesn't like mice. Not at all!", 'Aber sie mag keine Mäuse. Überhaupt nicht!'));
        } else {
          await ctx.playerSay(t("Mrs Dollop. She was in a circus! She's very strong.", 'Frau Dollop. Sie war im Zirkus! Sie ist sehr stark.'));
        }
      },
      talkto: (ctx) => talk(ctx, 'dollop'),
      push: (ctx) => ctx.playerSay(onBench(ctx.state) ? L.bigSmall() : t('No. She was in a circus!', 'Nein. Sie war im Zirkus!')),
      pull: (ctx) => ctx.playerSay(onBench(ctx.state) ? L.bigSmall() : t('No. She was in a circus!', 'Nein. Sie war im Zirkus!')),
      pickup: t('Ha! She is VERY big.', 'Ha! Sie ist SEHR groß.'),
      // On the bench she covers most of the classroom door: a click meant for
      // the door lands on her, so she answers for it.
      use: dollopOrDoor,
      open: dollopOrDoor,
      close: dollopOrDoor,
    },
    onItem: {
      give: {
        peanut: (ctx) => ctx.say('dollop', L.eekNear()),
        peanutcase: async (ctx) => {
          if (onBench(ctx.state)) {
            await ctx.playerSay(L.inCase());
            await dollopClimbsDown(ctx);
          } else {
            await ctx.say('dollop', t('Is it closed? Good! Keep it closed!', 'Ist es zu? Gut! Lass es zu!'));
          }
        },
        pencilcase: (ctx) => ctx.say('dollop', t("A pencil case? Very nice. But where's the MOUSE? Eek!", 'Ein Mäppchen? Sehr schön. Aber wo ist die MAUS? Iiih!')),
        peanuts: (ctx) => ctx.say('dollop', t("Peanuts? No, thank you. I've got BEANS!", 'Erdnüsse? Nein, danke. Ich habe BOHNEN!')),
        straw: (ctx) => ctx.say('dollop', t('A straw? For BEANS? HA!', 'Ein Strohhalm? Für BOHNEN? HA!')),
      },
    },
  },
];

async function dollopOrDoor(ctx: ScriptContext): Promise<void> {
  if (!onBench(ctx.state)) {
    await ctx.playerSay(L.talkToHer());
    return;
  }
  await ctx.playerSay(L.inFront());
  if (ctx.easyMode) await ctx.playerSay(L.talkToHer());
}

async function tinsTouched(ctx: ScriptContext): Promise<void> {
  const tw = ctx.layerObj('tins');
  swayOrigin(tw);
  const shake = (async () => {
    for (const a of [3, -3, 2, -1.5, 0]) await ctx.tween(tw, { angle: a, ease: 'Sine.easeInOut' }, 110);
  })();
  await ctx.say('dollop', t("DON'T touch my tower!", 'Fass meinen Turm NICHT an!'));
  await shake;
}

/** The tower sways about its feet (the layer's origin moved there). */
function swayOrigin(o: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | Phaser.GameObjects.TileSprite): void {
  if (o.originY === 1) return;
  o.setOrigin(0.5, 1).setPosition(CT.tins.x + CT.tins.w / 2, CT.tins.y + CT.tins.h);
}

/** "Use strawwater" on anything here: it is for Peanut, in class. */
for (const h of HOTSPOTS) {
  h.onItem = { ...h.onItem, use: { strawwater: L.forPeanut(), ...h.onItem?.use } };
}

// ---- dialogs ----------------------------------------------------------------------------

const DOLLOP: DialogDef = {
  id: 'dollop',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: t('Are you OK, Mrs Dollop?', 'Alles in Ordnung, Frau Dollop?'),
          if: onBench,
          script: (ctx) => ctx.say('dollop', t("NO! There's a MOUSE! Where's the mouse?", 'NEIN! Da ist eine MAUS! Wo ist die Maus?')),
          next: 'where',
        },
        {
          text: L.canIGo(),
          if: (s) => onBench(s) && !s.getFlag('peanutHidden'),
          script: async (ctx) => {
            await ctx.say('dollop', t('Not with a MOUSE! Put it away! In a box! In a bag! Somewhere small!', 'Nicht mit einer MAUS! Pack sie weg! In eine Kiste! In eine Tasche! In etwas Kleines!'));
            if (ctx.easyMode) {
              await ctx.playerSay(t("Somewhere small… My elephant pencil case! Let's put Peanut in it!", 'Etwas Kleines … Mein Elefanten-Mäppchen! Stecken wir Peanut hinein!'));
            }
          },
        },
        {
          // Peanut is put away now: she wants to know where.
          text: L.canIGo(),
          if: (s) => onBench(s) && !!s.getFlag('peanutHidden'),
          script: async (ctx) => {
            await ctx.say('dollop', t("And the MOUSE? Where's the mouse?", 'Und die MAUS? Wo ist die Maus?'));
            if (ctx.easyMode) await ctx.playerSay(t("Peanut is in my pencil case. Let's tell her!", 'Peanut ist in meinem Mäppchen. Sagen wir es ihr!'));
          },
          next: 'where',
        },
        {
          text: t('Thank you, Mrs Dollop!', 'Danke, Frau Dollop!'),
          if: down,
          script: async (ctx) => {
            await ctx.say('dollop', t('Beans?', 'Bohnen?'));
            await ctx.playerSay(t("No, thank you! I'm not hungry.", 'Nein, danke! Ich habe keinen Hunger.'));
          },
        },
        { text: t("Why don't you like mice?", 'Warum mögen Sie keine Mäuse?'), script: (ctx) => ctx.say('dollop', L.whyMice()) },
        { text: t('Bye!', 'Tschüss!'), end: true, script: (ctx) => ctx.say('dollop', t("Bye! DON'T RUN!", 'Tschüss! NICHT RENNEN!')) },
      ],
    },
    where: {
      choices: [
        { text: t("It's in my hair.", 'Sie ist in meinen Haaren.'), if: (s) => !s.getFlag('peanutHidden'), script: (ctx) => ctx.say('dollop', L.eekNear()) },
        {
          text: t("It's under your bench.", 'Sie ist unter Ihrer Bank.'),
          script: async (ctx) => {
            const d = ctx.actor('dollop').sprite;
            const wobble = (async () => {
              for (const a of [6, -6, 5, -4, 2, 0]) await ctx.tween(d, { angle: a }, 90);
            })();
            ctx.shake(400, 0.006);
            await ctx.say('dollop', t('EEEEEEK!', 'IIIIIIIH!'));
            await wobble;
            await ctx.playerSay(t("Sorry! It isn't. Really.", 'Entschuldigung! Ist sie nicht. Wirklich.'));
          },
        },
        {
          text: t("It isn't a mouse. It's an elephant.", 'Das ist keine Maus. Das ist ein Elefant.'),
          script: (ctx) => ctx.say('dollop', t("An elephant? HA! It's a mouse! A small grey mouse!", 'Ein Elefant? HA! Das ist eine Maus! Eine kleine graue Maus!')),
        },
        {
          text: L.inCase(),
          if: (s) => !!s.getFlag('peanutHidden') && onBench(s),
          // Her climb-down runs once the dialog has closed (Esc-skippable there).
          script: async () => {
            afterDialog = dollopClimbsDown;
          },
          end: true,
        },
        { text: t("I don't know.", 'Ich weiß nicht.'), script: (ctx) => ctx.say('dollop', t('Then FIND it! Eek!', 'Dann such sie! Iiih!')), next: 'main' },
      ],
    },
  },
};

/** Wanda's conversation. `back` is where the straw node's way out leads:
 *  the main menu, or (opened at the straw, by giving her peanuts) the end. */
function wandaNodes(back: 'main' | 'end'): Record<string, DialogNode> {
  return {
    main: {
      choices: [
        {
          // Keep it first: its used-choice key is WANDA_HI (`introduced`).
          text: t("Hi! My name is Kit. What's your name?", 'Hallo! Ich heiße Kit. Wie heißt du?'),
          once: true,
          if: (s) => !introduced(s),
          script: (ctx) => ctx.say('wanda', t("Hi. I'm Wanda. I'm new here.", 'Hallo. Ich bin Wanda. Ich bin neu hier.')),
        },
        {
          text: t('Where are you from?', 'Woher kommst du?'),
          script: async (ctx) => {
            await ctx.say('wanda', t("I'm from Hamburg. In Germany.", 'Ich komme aus Hamburg. In Deutschland.'));
            await ctx.playerSay(t('Germany! Cool!', 'Deutschland! Cool!'));
          },
        },
        {
          text: t('How old are you?', 'Wie alt bist du?'),
          script: async (ctx) => {
            await ctx.say('wanda', t("I'm eleven.", 'Ich bin elf.'));
            await ctx.playerSay(t('Me too!', 'Ich auch!'));
          },
        },
        {
          // Only once she knows who Kit is.
          text: t('Are you OK?', 'Alles in Ordnung?'),
          if: (s) => !s.getFlag('wandaFriend') && introduced(s),
          script: (ctx) => ctx.say('wanda', t("Well… I'm a bit lonely. I haven't got a friend here.", 'Na ja … ich bin ein bisschen einsam. Ich habe hier keine Freunde.')),
          next: 'lonely',
        },
        {
          text: t('Are you OK?', 'Alles in Ordnung?'),
          if: (s) => !!s.getFlag('wandaFriend'),
          script: (ctx) => ctx.say('wanda', t("Yes! I've got a friend now!", 'Ja! Jetzt habe ich eine Freundin!')),
        },
        {
          text: t("What's that?", 'Was ist das?'),
          script: (ctx) => ctx.say('wanda', t('My calculator. I like numbers.', 'Mein Taschenrechner. Ich mag Zahlen.')),
        },
        {
          text: L.thisIsPeanut(),
          if: (s) => s.hasItem('peanut', s.activeChar) || s.hasItem('peanutcase', s.activeChar),
          script: wandaMeetsPeanut,
        },
        {
          text: L.canIHaveStraw(),
          if: (s) => !!s.getFlag('wandaFriend') && !s.getFlag('strawTaken'),
          script: (ctx) => ctx.say('wanda', L.wandaHungry()),
          next: 'straw',
        },
        {
          text: t('Bye!', 'Tschüss!'),
          end: true,
          script: (ctx) => ctx.say('wanda', introduced(ctx.state) ? t('Bye, Kit!', 'Tschüss, Kit!') : t('Bye!', 'Tschüss!')),
        },
      ],
    },
    lonely: {
      choices: [
        {
          text: t("Let's be friends!", 'Lass uns Freundinnen sein!'),
          script: async (ctx) => {
            await ctx.say('wanda', t('Really? Oh, thank you, Kit!', 'Echt? Oh, danke, Kit!'));
            ctx.setFlag('wandaFriend');
            await ctx.say('wanda', t('My juice is finished. Only the straw is left.', 'Mein Saft ist alle. Nur der Strohhalm ist noch übrig.'));
          },
          next: 'main',
        },
        { text: t("Oh. I'm sorry.", 'Oh. Das tut mir leid.'), script: (ctx) => ctx.say('wanda', t("That's OK.", 'Schon in Ordnung.')), next: 'main' },
      ],
    },
    straw: {
      choices: [
        {
          text: t('What about peanuts?', "Wie wär's mit Erdnüssen?"),
          if: (s) => s.hasItem('peanuts', s.activeChar),
          // The trade and her walk out run once the dialog has closed.
          script: async () => {
            afterDialog = wandaTrade;
          },
          end: true,
        },
        { text: t('What about beans?', "Wie wär's mit Bohnen?"), script: (ctx) => ctx.say('wanda', t('Beans? No, thank you!', 'Bohnen? Nein, danke!')) },
        {
          text: t('What about chocolate?', "Wie wär's mit Schokolade?"),
          script: (ctx) => ctx.playerSay(t("Oh. I haven't got chocolate now. The mouse has got it.", 'Oh. Ich habe jetzt keine Schokolade. Die hat die Maus.')),
        },
        back === 'main'
          ? { text: t('Sorry. Not now.', 'Entschuldigung. Jetzt nicht.'), next: 'main' }
          : { text: t('Sorry. Not now.', 'Entschuldigung. Jetzt nicht.'), end: true },
      ],
    },
  };
}

const WANDA: DialogDef = { id: 'wanda', start: 'main', nodes: wandaNodes('main') };
/** The same conversation, opened at the straw (Kit holds out her peanuts). */
const WANDA_STRAW: DialogDef = { id: 'wandaStraw', start: 'straw', nodes: wandaNodes('end') };

/** A save from before the market made sure of it: Kit took the bus without
 *  buying the peanuts, and there is no way back to them. Peanut has got a
 *  bag, and Mr Bellows his fifty pence. */
async function mendPeanuts(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('peanutBought') || ctx.flag('strawTaken')) return;
  ctx.setFlag('peanutEscaped');
  ctx.setFlag('peanutBought');
  // The old bus also went while he sat in Mr Bellows' bag.
  if (!ctx.hasItem('peanut') && !ctx.hasItem('peanutcase') && !ctx.flag('peanutHidden')) ctx.addItem('peanut', { silent: true });
  if (ctx.hasItem('peanuts')) return;
  const money = ctx.hasItem('fiftypence');
  ctx.removeItem('fiftypence');
  ctx.addItem('peanuts');
  await ctx.playerSay(t('Peanuts? In my pocket? … Peanut! Is that YOUR bag?', 'Erdnüsse? In meiner Tasche? … Peanut! Ist das DEINE Tüte?'));
  if (money) await ctx.playerSay(t("And my fifty pence? Mr Bellows has got it now. That's OK.", 'Und meine fünfzig Pence? Die hat jetzt Herr Bellows. Das ist in Ordnung.'));
}

// ---- items ------------------------------------------------------------------------------

const ITEMS: Record<string, ItemDef> = {
  pencilcase: {
    id: 'pencilcase',
    name: t('pencil case', 'Mäppchen'),
    icon: 'icon-pencilcase',
    lookAt: t("My elephant pencil case. It's grey, and the zip is a trunk!", 'Mein Elefanten-Mäppchen. Es ist grau, und der Reißverschluss ist ein Rüssel!'),
    combine: { peanut: hidePeanut },
  },
  peanutcase: {
    id: 'peanutcase',
    name: t('Peanut in the pencil case', 'Peanut im Mäppchen'),
    icon: 'icon-peanutcase',
    lookAt: t('Peanut is in my pencil case. His trunk is out of the zip. Shhh!', 'Peanut ist in meinem Mäppchen. Sein Rüssel schaut aus dem Reißverschluss. Pssst!'),
    use: t('Peanut is happy in there. Shhh!', 'Peanut fühlt sich da drin wohl. Pssst!'),
    combine: { straw: L.trunk(), strawwater: L.notHere() },
  },
  straw: {
    id: 'straw',
    name: t('straw', 'Strohhalm'),
    icon: 'icon-straw',
    lookAt: t('A straw. I can drink with it. Or carry a little bit of water.', 'Ein Strohhalm. Damit kann ich trinken. Oder ein kleines bisschen Wasser tragen.'),
    combine: { peanut: L.trunk(), peanutcase: L.trunk() },
  },
  strawwater: {
    id: 'strawwater',
    name: t('water straw', 'Wasser-Strohhalm'),
    icon: 'icon-strawwater',
    lookAt: t('My straw with a little bit of water. One drop! My finger is on top.', 'Mein Strohhalm mit ein bisschen Wasser. Ein Tropfen! Mein Finger ist obendrauf.'),
    use: L.forPeanut(),
    combine: { peanut: L.notHere(), peanutcase: L.notHere() },
  },
};

// ---- the room ---------------------------------------------------------------------------

const room: RoomDef = {
  id: 'canteen',
  name: t('the school canteen', 'die Schulmensa'),
  size: { w: CT.w, h: CT.h },

  layers: [
    // The schoolyard behind the glass, and Mum's bus in it (the intro).
    { id: 'yard', depth: Layer.BEHIND, x: 0, y: 0, w: 140, h: 340, svg: yardView() },
    { id: 'bus', depth: Layer.BEHIND, x: BUS.x, y: BUS.y, w: BUS.w, h: BUS.h, svg: bus(), visible: () => false },
    { id: 'bg', depth: Layer.BEHIND, x: 0, y: 0, w: CT.w, h: CT.h, svg: canteenBg() },
    // The classroom door, open for a moment (Wanda goes to class; Kit too).
    { id: 'dooropen', depth: Layer.BEHIND, x: DOOR_OPEN.x, y: DOOR_OPEN.y, w: DOOR_OPEN.w, h: DOOR_OPEN.h, svg: doorOpenArt(), visible: () => false },
    // Life on the wall: a child's bobbing head, a paper on its pin, the second hand.
    { id: 'kidhead', depth: Layer.BEHIND, x: KID_HEAD.x, y: KID_HEAD.y, w: KID_HEAD.w, h: KID_HEAD.h, svg: kidHead() },
    { id: 'paper', depth: Layer.BEHIND, x: PAPER_FLAP.x, y: PAPER_FLAP.y, w: PAPER_FLAP.w, h: PAPER_FLAP.h, svg: animalPaper() },
    { id: 'second', depth: Layer.BEHIND, x: SECOND_HAND.x, y: SECOND_HAND.y, w: SECOND_HAND.w, h: SECOND_HAND.h, svg: secondHand() },
    // Rule number five, in fresh paint, once she has climbed down.
    { id: 'rule5', depth: Layer.BEHIND, x: RULE5.x, y: RULE5.y, w: RULE5.w, h: RULE5.h, svg: rule5(), visible: down },
    // Steam off the pots, the tower of tins.
    { id: 'steam', depth: Layer.BEHIND, x: STEAM.x, y: STEAM.y, w: STEAM.w, h: STEAM.h, svg: steam(), alpha: 0 },
    { id: 'tins', depth: Layer.BEHIND, x: CT.tins.x, y: CT.tins.y, w: CT.tins.w, h: CT.tins.h, svg: tinTower() },
    // The long table (an occluder at its front feet) and Wanda's juice box on it.
    { id: 'table', depth: CT.table.feet, x: TABLE_LAYER.x, y: TABLE_LAYER.y, w: TABLE_LAYER.w, h: TABLE_LAYER.h, svg: nearTable() },
    { id: 'juice', depth: CT.table.feet, x: JUICE.x, y: JUICE.y, w: JUICE.w, h: JUICE.h, svg: (s) => juiceBox(!s.getFlag('strawTaken')) },
    // The pencil case's things, flying (C1).
    { id: 'things', depth: Layer.FRONT, x: 0, y: 0, w: THINGS.w, h: THINGS.h, svg: pencilThings(), visible: () => false },
    // The lamps' warm light, on everybody.
    { id: 'light', depth: Layer.FRONT, x: 0, y: 0, w: CT.w, h: CT.h, svg: warmLight(), alpha: 0.06 },
  ],

  walkArea: WALK,
  scaling: { yTop: 350, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },

  music: 'school',
  assets: { svgActors: [...DOLLOP_CAST, ...WANDA_CAST] },

  entries: {
    yard: { x: 90, y: 405, facing: 'right' },
    corridor: { x: 880, y: 410, facing: 'left' },
  },

  actors: [
    {
      id: 'dollop',
      get x() {
        return onBench(engine.state) ? BENCH_SPOT.x : COUNTER_SPOT.x;
      },
      get y() {
        return onBench(engine.state) ? BENCH_SPOT.y : COUNTER_SPOT.y;
      },
      facing: 'down',
    },
    {
      id: 'wanda',
      get x() {
        return wandaHere(engine.state) ? CT.wanda.x : -300;
      },
      y: CT.wanda.y,
      facing: 'left',
    },
    { id: 'peanutonkit', x: -300, y: 420 },
  ],

  async onEnter(ctx) {
    placeNpcs(ctx);
    await comeIn(ctx);
    await ctx.once('canteenIntro', intro);
    await mendPeanuts(ctx);
    // Back from the classroom for one drop of water, the straw still Wanda's.
    if (ctx.easyMode && ctx.flag('talkStarted') && !ctx.flag('strawTaken')) {
      await ctx.playerSay(t('Wanda has got a straw! A straw can carry one drop.', 'Wanda hat einen Strohhalm! Ein Strohhalm kann einen Tropfen tragen.'));
    }
  },

  ambients: [
    {
      // Steam curls up from the pots of beans.
      every: [150, 400],
      run: async (ctx) => {
        const s = ctx.layerObj('steam');
        s.setPosition(STEAM.x, STEAM.y + 10).setAlpha(0);
        await ctx.tween(s, { y: STEAM.y - 8, alpha: 0.85, ease: 'Sine.easeOut' }, 1300, { skippable: false });
        await ctx.tween(s, { y: STEAM.y - 28, alpha: 0, ease: 'Sine.easeIn' }, 1300, { skippable: false });
      },
    },
    {
      // The tower of tins sways, just a tiny bit.
      every: [2500, 6000],
      run: async (ctx) => {
        const tw = ctx.layerObj('tins');
        swayOrigin(tw);
        await ctx.tween(tw, { angle: 0.9, ease: 'Sine.easeInOut' }, 700, { skippable: false });
        await ctx.tween(tw, { angle: -0.7, ease: 'Sine.easeInOut' }, 1000, { skippable: false });
        await ctx.tween(tw, { angle: 0, ease: 'Sine.easeInOut' }, 700, { skippable: false });
      },
    },
    {
      // A paper flutters on the noticeboard.
      every: [3000, 7000],
      run: async (ctx) => {
        const p = ctx.layerObj('paper');
        if (p.originY !== 0.04) p.setOrigin(0.5, 0.04).setPosition(PAPER_FLAP.x + PAPER_FLAP.w / 2, PAPER_FLAP.y + PAPER_FLAP.h * 0.04);
        for (const a of [7, -4, 4, -2, 0]) await ctx.tween(p, { angle: a, ease: 'Sine.easeInOut' }, 170, { skippable: false });
      },
    },
    {
      // The clock's second hand.
      every: [1000, 1000],
      run: async (ctx) => {
        const h = ctx.layerObj('second');
        if (h.originX !== 0.5) h.setOrigin(0.5, 0.5).setPosition(SECOND_HAND.x + SECOND_HAND.w / 2, SECOND_HAND.y + SECOND_HAND.h / 2);
        await ctx.tween(h, { angle: '+=6', ease: 'Back.easeOut' }, 140, { skippable: false });
      },
    },
    {
      // At the far table, one head bobs along to a song only she can hear.
      every: [600, 2400],
      run: async (ctx) => {
        const k = ctx.layerObj('kidhead');
        for (let i = 0; i < 2; i++) {
          await ctx.tween(k, { y: KID_HEAD.y - 3, ease: 'Sine.easeOut' }, 200, { skippable: false });
          await ctx.tween(k, { y: KID_HEAD.y, ease: 'Sine.easeIn' }, 200, { skippable: false });
        }
      },
    },
    {
      // Wanda sips her juice: the box squeezes — until her juice is finished
      // (she says so when she becomes Kit's friend).
      every: [5000, 10000],
      run: async (ctx) => {
        if (!wandaHere(ctx.state) || ctx.flag('wandaFriend')) return;
        const j = ctx.layerObj('juice');
        if (j.originY !== 40 / 44) j.setOrigin(14 / 30, 40 / 44).setPosition(JUICE.x + 14, JUICE.y + 40);
        await ctx.tween(j, { scaleY: 0.88, scaleX: 1.08, ease: 'Sine.easeOut' }, 240, { skippable: false });
        await ctx.wait(300);
        await ctx.tween(j, { scaleY: 1, scaleX: 1, ease: 'Back.easeOut' }, 260, { skippable: false });
      },
    },
    {
      // Mrs Dollop on her bench wobbles and peers at the floor.
      every: [15000, 25000],
      run: async (ctx) => {
        if (!onBench(ctx.state) || ctx.busy) return;
        const d = ctx.actor('dollop').sprite;
        for (const a of [4, -4, 3, -2, 0]) await ctx.tween(d, { angle: a, ease: 'Sine.easeInOut' }, 130, { skippable: false });
        if (ctx.busy || !onBench(ctx.state)) return;
        await ctx.say('dollop', t('Eek!', 'Iiih!'));
      },
    },
  ],

  hotspots: HOTSPOTS,
};

// ---- dev scenes -------------------------------------------------------------------------

const CANTEEN_ITEMS = ['phone', 'peanut', 'pencilcase', 'peanuts'];

export const CANTEEN: RoomModule = {
  room,
  items: ITEMS,
  dialogs: { dollop: DOLLOP, wanda: WANDA, wandaStraw: WANDA_STRAW },
  icons: CANTEEN_ICONS,
  devScenes: [
    devScene('canteen-intro', 'Canteen · arrival (intro)', 'canteen', 'yard', { ...MARKET_DONE, 'once:canteenIntro': false }, CANTEEN_ITEMS),
    devScene('canteen', 'Canteen · Mrs Dollop scared', 'canteen', 'yard', { ...MARKET_DONE, dollopScared: true }, CANTEEN_ITEMS),
    devScene('canteen-hidden', 'Canteen · Peanut in the pencil case', 'canteen', 'yard', { ...MARKET_DONE, dollopScared: true, peanutHidden: true }, ['phone', 'peanutcase', 'peanuts']),
    devScene('canteen-friend', 'Canteen · Wanda is a friend', 'canteen', 'yard', { ...MARKET_DONE, dollopScared: true, peanutHidden: true, dollopDown: true, wandaFriend: true }, ['phone', 'peanutcase', 'peanuts']),
    devScene('canteen-back', 'Canteen · back from class for the straw', 'canteen', 'corridor', { ...MARKET_DONE, dollopScared: true, peanutHidden: true, dollopDown: true, lateSaid: true, talkStarted: true }, ['phone', 'peanuts']),
    devScene('canteen-done', 'Canteen · done', 'canteen', 'corridor', CANTEEN_DONE, ['phone', 'peanutcase', 'peanuts', 'straw']),
  ],
};
