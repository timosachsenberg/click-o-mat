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
import type { RoomModule } from '../module';
import { CANTEEN_DONE, MARKET_DONE, devScene } from '../dev';
import {
  BUS,
  CANTEEN_ICONS,
  CT,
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
/** Beside the rules poster, where she paints rule number five. */
const POSTER_SPOT = P(358, 364);
/** Where she lands when she climbs down from the bench. */
const HOP_DOWN = P(904, 420);
/** Where Kit stands to talk to her, on the bench or at the counter. */
const KIT_AT_BENCH = P(790, 414);
const KIT_AT_COUNTER = P(322, 400);
/** Across the long table from Wanda. */
const KIT_AT_WANDA = P(590, 420);
/** In front of the classroom door. */
const DOOR_SPOT = P(904, 412);

const onBench = (s: GameState): boolean => !!s.getFlag('dollopScared') && !s.getFlag('dollopDown');
const down = (s: GameState): boolean => !!s.getFlag('dollopDown');
const wandaHere = (s: GameState): boolean => !s.getFlag('strawTaken');

// ---- walk area -------------------------------------------------------------------------
// The floor in front of the counter and the wall; the long table is a hole
// (Wanda's stool behind it too, while she sits there). Right of x 812 the
// bench stands in front of the door: the floor starts in front of it.

const WALK: Vec2[] = [
  P(12, 352), P(118, 352), P(124, 357), P(386, 357), P(392, 350), P(812, 350),
  P(812, 403), P(948, 403), P(948, 445), P(12, 445),
];
const TABLE_HOLE: Vec2[] = [P(400, 375), P(700, 375), P(700, 405), P(400, 405)];
const TABLE_HOLE_WANDA: Vec2[] = [P(400, 375), P(538, 375), P(538, 356), P(584, 356), P(584, 375), P(700, 375), P(700, 405), P(400, 405)];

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
  canIHaveStraw: () => t('Can I have your straw, please?', 'Kann ich deinen Strohhalm haben, bitte?'),
  wandaHungry: () => t("My straw? Well… OK. But I'm hungry. I don't like beans.", 'Meinen Strohhalm? Tja … okay. Aber ich habe Hunger. Ich mag keine Bohnen.'),
  noWater: () => t('NO! No water, Peanut!', 'NEIN! Kein Wasser, Peanut!'),
  forPeanut: () => t("Not now. It's for Peanut.", 'Jetzt nicht. Der ist für Peanut.'),
  notHere: () => t('Not now. In class, on my desk!', 'Jetzt nicht. In der Klasse, auf meinem Tisch!'),
  trunk: () => t("Peanut has got a trunk. He doesn't need a straw!", 'Peanut hat einen Rüssel. Er braucht keinen Strohhalm!'),
  dontRun: () => t("DON'T RUN!", 'NICHT RENNEN!'),
  bigSmall: () => t("She's big. I'm small.", 'Sie ist groß. Ich bin klein.'),
  inFront: () => t('Mrs Dollop is in front of the door.', 'Frau Dollop steht vor der Tür.'),
};

// ---- scenes -----------------------------------------------------------------------------

/** First entry, off bus 30: Mum's bus leaves, Mrs Dollop sees "a mouse". */
async function intro(ctx: ScriptContext): Promise<void> {
  // Through the glass, Mum's bus drives off.
  ctx.face('player', 'left');
  const b = ctx.layerObj('bus');
  b.setPosition(BUS.x, BUS.y).setVisible(true);
  await ctx.wait(300);
  await ctx.tween(b, { x: BUS.x - 130, ease: 'Sine.easeIn' }, 2600);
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
  await ctx.say('dollop', t("And rule number five: DON'T BRING MICE TO MY CANTEEN!", 'Und Regel Nummer fünf: BRING KEINE MÄUSE IN MEINE KANTINE!'));
  peanutAway(ctx);
  await ctx.playerSay(t("There's no rule number five.", 'Es gibt keine Regel Nummer fünf.'));
  await ctx.say('dollop', t('There is NOW!', 'JETZT schon!'));
}

/** C1, part one: Peanut moves into the elephant pencil case. */
async function hidePeanut(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('dollopScared')) {
    await ctx.playerSay(t('Why? Peanut is happy in my hair.', 'Warum? Peanut ist glücklich in meinen Haaren.'));
    return;
  }
  await peanutPeek(ctx, 'sniff', 700);
  await ctx.playerSay(t('Peanut, look! An elephant house!', 'Peanut, schau! Ein Elefantenhaus!'));
  // Out come the pencil case's things, over Kit's head, and into her bag.
  const p = ctx.player;
  const th = ctx.layerObj('things');
  const x = Math.max(0, Math.min(960 - THINGS.w, p.x - THINGS.w / 2));
  th.setPosition(x, p.y - 150).setAlpha(0).setVisible(true);
  await ctx.tween(th, { alpha: 1, y: p.y - 172, ease: 'Back.easeOut' }, 450);
  await ctx.playerSay(t('My pen, my rubber, my ruler…', 'Mein Stift, mein Radiergummi, mein Lineal …'));
  await ctx.playerSay(t('…my pencil sharpener, my felt tips, my glue and my scissors.', '… mein Spitzer, meine Filzstifte, mein Kleber und meine Schere.'));
  await ctx.tween(th, { alpha: 0, y: p.y - 90, ease: 'Sine.easeIn' }, 450);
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
  await ctx.walkTo('dollop', POSTER_SPOT.x, POSTER_SPOT.y);
  ctx.face('dollop', 'up');
  ctx.face('player', 'left');
  for (let k = 0; k < 3; k++) {
    ctx.sfx('step');
    await ctx.wait(240);
  }
  await ctx.tween(r5, { alpha: 1 }, 900);
  ctx.face('dollop', 'down');
  await ctx.say('dollop', t('And THAT is rule number five!', 'Und DAS ist Regel Nummer fünf!'));
  await ctx.walkTo('dollop', COUNTER_SPOT.x, COUNTER_SPOT.y);
  ctx.face('dollop', 'down');
  await ctx.say('dollop', t("Off you go! And DON'T RUN!", 'Ab mit dir! Und NICHT RENNEN!'));
}

/** C2, the end: peanuts for the straw; Wanda goes to class. */
async function wandaTrade(ctx: ScriptContext): Promise<void> {
  await ctx.say('wanda', t('Peanuts! Yes, please!', 'Erdnüsse! Ja, bitte!'));
  ctx.sfx('pickup');
  await ctx.say('wanda', t("Here's my straw. See you in class, Kit!", 'Hier ist mein Strohhalm. Bis gleich in der Klasse, Kit!'));
  ctx.setFlag('strawTaken');
  ctx.addItem('straw');
  await ctx.repaint();
  // She gets up, walks round the table and out through the classroom door.
  await ctx.walkTo('wanda', DOOR_SPOT.x, DOOR_SPOT.y);
  ctx.face('wanda', 'up');
  // (On her bench, Mrs Dollop lets a girl without a mouse squeeze past.)
  if (onBench(ctx.state)) await ctx.say('dollop', t("No mouse? Good. In you go! DON'T RUN!", 'Keine Maus? Gut. Rein mit dir! NICHT RENNEN!'));
  else await ctx.say('dollop', L.dontRun());
  ctx.sfx('open');
  const w = ctx.actor('wanda').sprite;
  await ctx.tween(w, { alpha: 0 }, 400);
  ctx.place('wanda', -300, CT.wanda.y);
  w.setAlpha(1);
}

/** Peanut's trunk creeps towards the water. */
async function waterGag(ctx: ScriptContext): Promise<void> {
  await peanutPeek(ctx, 'sniff', 1100);
  await ctx.playerSay(L.noWater());
  peanutAway(ctx);
}

async function fillStraw(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(t('I put the straw in the water. My finger is on top. One drop!', 'Ich stecke den Strohhalm ins Wasser. Mein Finger ist oben drauf. Ein Tropfen!'));
  ctx.removeItem('straw');
  ctx.addItem('strawwater');
}

async function talkToWandaWithPeanuts(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('wandaFriend')) {
    await ctx.playerSay(L.canIHaveStraw());
    await ctx.say('wanda', L.wandaHungry());
    await ctx.dialog('wandaStraw');
  } else {
    await ctx.say('wanda', t('For me? Er… thank you. But who are you?', 'Für mich? Äh … danke. Aber wer bist du?'));
    await ctx.dialog('wanda');
  }
}

async function showPeanutToWanda(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(L.thisIsPeanut());
  await ctx.say('wanda', L.wandaPeanut());
}

async function toClassroom(ctx: ScriptContext): Promise<void> {
  if (!down(ctx.state)) {
    await ctx.playerSay(L.inFront());
    return;
  }
  ctx.sfx('open');
  await ctx.goToRoom('classroom', 'door');
}

// ---- hotspots ---------------------------------------------------------------------------

const HOTSPOTS: HotspotDef[] = [
  at('tables', t('tables', 'Tische'), R(396, 326, 312, 80), P(520, 420), 'up', {
    on: { lookat: t('The Breakfast Club tables.', 'Die Tische vom Frühstücksklub.') },
  }),
  at('banner', t('banner', 'Banner'), R(484, 40, 242, 56), P(600, 420), 'up', {
    on: { lookat: t("'Breakfast Club.' Breakfast at school. With beans, of course.", '„Breakfast Club“. Frühstück in der Schule. Natürlich mit Bohnen.') },
  }),
  at('pictures', t('pictures', 'Bilder'), R(488, 104, 198, 46), P(600, 420), 'up', {
    on: { lookat: t('Pictures from the children. A sun, a rainbow… and beans. And an elephant!', 'Bilder von den Kindern. Eine Sonne, ein Regenbogen … und Bohnen. Und ein Elefant!') },
  }),
  at('children', t('children', 'Kinder'), R(586, 256, 120, 70), P(646, 362), 'up', {
    on: {
      lookat: t("Children at the Breakfast Club. They're eating beans. Again.", 'Kinder beim Frühstücksklub. Sie essen Bohnen. Schon wieder.'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Hi!', 'Hallo!'));
        await ctx.wait(700);
        await ctx.playerSay(t("They're busy with their beans.", 'Sie sind mit ihren Bohnen beschäftigt.'));
      },
    },
  }),
  at('window', t('window', 'Fenster'), R(4, 32, 122, 116), P(96, 392), 'up', {
    on: {
      lookat: t("The schoolyard. Mum's bus is gone.", 'Der Schulhof. Mamas Bus ist weg.'),
      open: t("No. It's a big window.", 'Nein. Das ist ein großes Fenster.'),
    },
  }),
  at('yarddoor', t('door', 'Tür'), R(14, 158, 98, 184), P(66, 400), 'left', {
    defaultVerb: 'use',
    on: {
      lookat: t('The schoolyard. The bus stop is out there.', 'Der Schulhof. Da draußen ist die Bushaltestelle.'),
      use: t('The bus is gone. School now!', 'Der Bus ist weg. Jetzt ist Schule!'),
      open: t('The bus is gone. School now!', 'Der Bus ist weg. Jetzt ist Schule!'),
      push: t('The bus is gone. School now!', 'Der Bus ist weg. Jetzt ist Schule!'),
    },
  }),
  at('menu', t('menu', 'Speiseplan'), R(144, 68, 202, 108), P(240, 380), 'up', {
    on: { lookat: t("'Monday: beans. Tuesday: beans. Wednesday: beans and more beans.'", '„Montag: Bohnen. Dienstag: Bohnen. Mittwoch: Bohnen und noch mehr Bohnen.“') },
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
        if (ctx.flag('dollopDown')) await ctx.playerSay(t("Five: don't bring mice to the canteen!", 'Fünf: Bring keine Mäuse in die Kantine!'));
        await ctx.playerSay(t('Oops. Number three and number four.', 'Hoppla. Nummer drei und Nummer vier.'));
      },
    },
  }),
  at('jug', t('water', 'Wasser'), R(702, 252, 40, 48), P(722, 362), 'up', {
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
        await ctx.playerSay(t('CLUBS. Football Club: Monday. In-line Skating Club: Tuesday, with Grandma Plum!', 'KLUBS. Fußballklub: Montag. Inlineskate-Klub: Dienstag, mit Oma Plum!'));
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
  }),
  at('clock', t('clock', 'Uhr'), R(766, 42, 56, 56), undefined, undefined, {
    on: { lookat: t('Eight forty! The lesson starts now!', 'Acht Uhr vierzig! Der Unterricht fängt jetzt an!') },
  }),
  at('classroomdoor', t('classroom door', 'Tür zum Klassenzimmer'), R(856, 130, 96, 212), DOOR_SPOT, 'up', {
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
  at('juice', t('juice', 'Saft'), R(588, 314, 26, 40), KIT_AT_WANDA, 'up', {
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
    facing: 'up',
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
      talkto: (ctx) => ctx.dialog('wanda'),
      pickup: t('Ha! No.', 'Ha! Nein.'),
    },
    onItem: {
      give: {
        peanuts: talkToWandaWithPeanuts,
        peanut: showPeanutToWanda,
        peanutcase: showPeanutToWanda,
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
          await ctx.playerSay(t("Mrs Dollop, the dinner lady. She's very big and very strong.", 'Frau Dollop, die Kantinenfrau. Sie ist sehr groß und sehr stark.'));
          await ctx.playerSay(t("But she doesn't like mice. Not at all!", 'Aber sie mag keine Mäuse. Überhaupt nicht!'));
        } else {
          await ctx.playerSay(t("Mrs Dollop. She was in a circus! She's very strong.", 'Frau Dollop. Sie war im Zirkus! Sie ist sehr stark.'));
        }
      },
      talkto: (ctx) => ctx.dialog('dollop'),
      push: (ctx) => ctx.playerSay(onBench(ctx.state) ? L.bigSmall() : t('No. She was in a circus!', 'Nein. Sie war im Zirkus!')),
      pull: (ctx) => ctx.playerSay(onBench(ctx.state) ? L.bigSmall() : t('No. She was in a circus!', 'Nein. Sie war im Zirkus!')),
      pickup: t('Ha! She is VERY big.', 'Ha! Sie ist SEHR groß.'),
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
      },
    },
  },
];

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
          text: t('Can I go to my classroom, please?', 'Darf ich in mein Klassenzimmer gehen, bitte?'),
          if: onBench,
          script: async (ctx) => {
            await ctx.say('dollop', t('Not with a MOUSE! Put it away! In a box! In a bag! Somewhere small!', 'Nicht mit einer MAUS! Pack sie weg! In eine Kiste! In eine Tasche! Irgendwo hin, wo es klein ist!'));
            if (ctx.easyMode && !ctx.flag('peanutHidden')) {
              await ctx.playerSay(t("Somewhere small… My elephant pencil case! Let's put Peanut in it!", 'Irgendwo, wo es klein ist … Mein Elefanten-Mäppchen! Stecken wir Peanut hinein!'));
            }
          },
        },
        {
          text: t('Thank you, Mrs Dollop!', 'Danke, Frau Dollop!'),
          if: down,
          script: async (ctx) => {
            await ctx.say('dollop', t('Beans?', 'Bohnen?'));
            await ctx.playerSay(t("No, thank you! I'm not hungry.", 'Nein, danke! Ich habe keinen Hunger.'));
          },
        },
        { text: t("Why don't you like mice?", 'Warum magst du keine Mäuse?'), script: (ctx) => ctx.say('dollop', L.whyMice()) },
        { text: t('Bye!', 'Tschüss!'), end: true, script: (ctx) => ctx.say('dollop', t("Bye! DON'T RUN!", 'Tschüss! NICHT RENNEN!')) },
      ],
    },
    where: {
      choices: [
        { text: t("It's in my hair.", 'Sie ist in meinen Haaren.'), if: (s) => !s.getFlag('peanutHidden'), script: (ctx) => ctx.say('dollop', L.eekNear()) },
        {
          text: t("It's under your bench.", 'Sie ist unter deiner Bank.'),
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
        { text: L.inCase(), if: (s) => !!s.getFlag('peanutHidden') && onBench(s), script: dollopClimbsDown, end: true },
        { text: t("I don't know.", 'Ich weiß nicht.'), script: (ctx) => ctx.say('dollop', t('Then FIND it! Eek!', 'Dann FINDE sie! Iiih!')), next: 'main' },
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
          text: t("Hi! My name is Kit. What's your name?", 'Hallo! Ich heiße Kit. Wie heißt du?'),
          once: true,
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
          text: t('Are you OK?', 'Alles in Ordnung?'),
          if: (s) => !s.getFlag('wandaFriend'),
          script: (ctx) => ctx.say('wanda', t("Well… I'm a bit lonely. I haven't got a friend here.", 'Tja … ich bin ein bisschen einsam. Ich habe hier keine Freunde.')),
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
          script: (ctx) => ctx.say('wanda', L.wandaPeanut()),
        },
        {
          text: L.canIHaveStraw(),
          if: (s) => !!s.getFlag('wandaFriend') && !s.getFlag('strawTaken'),
          script: (ctx) => ctx.say('wanda', L.wandaHungry()),
          next: 'straw',
        },
        { text: t('Bye!', 'Tschüss!'), end: true, script: (ctx) => ctx.say('wanda', t('Bye, Kit!', 'Tschüss, Kit!')) },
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
        { text: t('What about peanuts?', 'Was ist mit Erdnüssen?'), if: (s) => s.hasItem('peanuts', s.activeChar), script: wandaTrade, end: true },
        { text: t('What about beans?', 'Was ist mit Bohnen?'), script: (ctx) => ctx.say('wanda', t('Beans? No, thank you!', 'Bohnen? Nein, danke!')) },
        {
          text: t('What about chocolate?', 'Was ist mit Schokolade?'),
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
    use: t('Peanut is happy in there. Shhh!', 'Peanut ist glücklich da drin. Pssst!'),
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
    name: t('straw with water', 'Strohhalm mit Wasser'),
    icon: 'icon-strawwater',
    lookAt: t('My straw with a little bit of water. One drop! My finger is on top.', 'Mein Strohhalm mit ein bisschen Wasser. Ein Tropfen! Mein Finger ist oben drauf.'),
    use: L.forPeanut(),
    combine: { peanut: L.notHere(), peanutcase: L.notHere() },
  },
};

// ---- the room ---------------------------------------------------------------------------

const room: RoomDef = {
  id: 'canteen',
  name: t('the school canteen', 'die Schulkantine'),
  size: { w: CT.w, h: CT.h },

  layers: [
    // The schoolyard behind the glass, and Mum's bus in it (the intro).
    { id: 'yard', depth: Layer.BEHIND, x: 0, y: 0, w: 140, h: 340, svg: yardView() },
    { id: 'bus', depth: Layer.BEHIND, x: BUS.x, y: BUS.y, w: BUS.w, h: BUS.h, svg: bus(), visible: () => false },
    { id: 'bg', depth: Layer.BEHIND, x: 0, y: 0, w: CT.w, h: CT.h, svg: canteenBg() },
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
  holes: (s) => [wandaHere(s) ? TABLE_HOLE_WANDA : TABLE_HOLE],
  scaling: { yTop: 350, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },

  music: 'school',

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
    await ctx.once('canteenIntro', intro);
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
      every: [860, 860],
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
      // Wanda sips her juice: the box squeezes.
      every: [5000, 10000],
      run: async (ctx) => {
        if (!wandaHere(ctx.state)) return;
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
