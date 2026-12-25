import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { type AmbientDef, type HotspotDef, Layer, type LayerDef, type Rect, type Script, type Vec2 } from '../../engine/types';
import { group } from '../../game/art/toon';
import { KIT_REACH_HAND } from '../art/cast/kit';
import {
  CAL5_BOX, CLOCK5_BOX, DUSTER, DUSTER_BOX, JUNGLE_BOX, TV_BOX, TV_VOICE, VINES5_BOX,
  calendarTuesday, clockEight, duster, dusterHanging, jungle, tv, vines5,
} from '../art/kitchen5';
import { HAND_BOX, KI, minuteHand } from '../art/kitchen';
import { type C5Table, C5_LINES, C5_PARK, KIT, PEANUT, TWIGG, c5AskHelper, c5Go, c5Hooks, c5Party, easy5, flowerPair, hasActor, holds, idle, move5, say5, swap, tickle, voiceAt } from '../c5';
import { giveTurn } from '../c2';
import { t } from '../lang';
import { handLayer, hangingFlower, holdAt, hop } from './flower5';
import { TOOT5, inTurn, playful, plays, skips, strictSays, tootSays, verbs } from './play5';

/**
 * Chapter 5 in the kitchen (chapter5-spec.md A1–A3): Tuesday, eight o'clock,
 * the plant is everywhere. The first sneeze swaps Mrs Twigg and Peanut; the
 * duster swaps them back — and once more. `kitchen.ts` wires this in: the
 * layers, the ambients, the hotspots and their table; the scenes go into
 * `c5Hooks`.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (s: GameState, k: string): boolean => !!s.getFlag(k);
const box = (b: Rect): Rect => ({ x: b.x, y: b.y, w: b.w, h: b.h });
const local = (b: Rect, art: string): string => group(art, `translate(${-b.x} ${-b.y})`);

/** Behind the banister, at the top (kitchen.ts's `STAIRS_TOP` and `STAIRS_SPOT`). */
const STAIRS_TOP = P(60, 206);
const STAIRS_FOOT = P(188, 352);
const DOORSTEP = P(1205, 350);
/** Kit under the flower, her duster at its nose. */
const TICKLE_SPOT = P(680, 430);
/** Tiny Peanut on the table's edge, and Mrs Twigg in front of him. */
const TABLE_TOP = P(790, 347);
const SHAKE_SPOT = P(853, 404);
/** Grandma in front of the TV (A1), then by the coats. */
const GRANDMA_TV = P(712, 434);
const GRANDMA_PARK = P(1106, 432);

const flower = hangingFlower({
  size: 'small',
  at: P(730, 178),
  depth: 70,
  stem: 270,
  awake: (s) => flowerPair(s) !== null,
  dust: P(790, 300),
  dustScale: 1.5,
  letters: P(590, 60),
});

const dusterHangs = (s: GameState): boolean => !s.party.some((id) => holds(s, 'duster', id)) && !on(s, 'c5Goodbye');

// ---- layers ------------------------------------------------------------------------------------

/** Under the backdrop, behind the window's glass. */
export const KITCHEN5_GARDEN: LayerDef[] = [{ id: 'jungle5', depth: Layer.BEHIND, ...box(JUNGLE_BOX), svg: local(JUNGLE_BOX, jungle()) }];
/** On the backdrop and in the room. */
export const KITCHEN5_LAYERS: LayerDef[] = [
  { id: 'calendar5', depth: Layer.BEHIND, ...box(CAL5_BOX), svg: local(CAL5_BOX, calendarTuesday()) },
  { id: 'clock5', depth: Layer.BEHIND, ...box(CLOCK5_BOX), svg: local(CLOCK5_BOX, clockEight()) },
  // The room's minute hand (kitchen.ts turns and ticks it), over the new face and on the hour.
  { id: 'clockhand', depth: Layer.BEHIND, ...box(HAND_BOX), svg: minuteHand(0) },
  { id: 'vines5', depth: Layer.BEHIND, ...box(VINES5_BOX), svg: vines5() },
  { id: 'duster5', depth: Layer.BEHIND, ...box(DUSTER_BOX), svg: local(DUSTER_BOX, dusterHanging()), visible: dusterHangs },
  { id: 'tv50', depth: 407, ...box(TV_BOX), svg: local(TV_BOX, tv(0, false)) },
  { id: 'tv51', depth: 407.1, ...box(TV_BOX), svg: local(TV_BOX, tv(1, false)), alpha: 0 },
  { id: 'tv5t', depth: 407.2, ...box(TV_BOX), svg: local(TV_BOX, tv(0, true)), alpha: 0 },
  ...flower.layers,
  handLayer('dusterhand50', DUSTER.w, DUSTER.h, duster(0)),
  handLayer('dusterhand51', DUSTER.w, DUSTER.h, duster(1)),
];

// ---- staging -------------------------------------------------------------------------------------

const lowerDuster = (ctx: ScriptContext): void => {
  for (const f of [0, 1]) ctx.layerObj(`dusterhand5${f}`).setAlpha(0);
};

/** Kit on tiptoe with the duster; the flower bends down to it, and it tickles. */
async function tickles(ctx: ScriptContext, times: number): Promise<void> {
  ctx.face(KIT, 'right');
  void ctx.animate(KIT, 'reach');
  const k = ctx.player.sprite.scaleY;
  const hand = P(ctx.player.x + KIT_REACH_HAND.side[0] * k, ctx.player.y + KIT_REACH_HAND.side[1] * k);
  await flower.bend(ctx, 62, 500);
  for (let i = 0; i < times; i++) {
    lowerDuster(ctx);
    holdAt(ctx, `dusterhand5${i % 2}`, hand, i % 2 ? 24 : 4, DUSTER.grip);
    flower.show(ctx, i % 2 ? 'blink' : 'awake', i % 2);
    if (i % 2 === 0) ctx.sfx('step');
    await ctx.wait(170);
  }
}

c5Hooks.sneeze.kitchen = async (ctx) => {
  await flower.sneeze(ctx);
  lowerDuster(ctx);
  ctx.animate(KIT, null);
  await flower.bend(ctx, 0, 300);
};

/** The camera goes to `at` and to `zoom` in one move (after a pan, which has let go of the player). */
async function closeUp(ctx: ScriptContext, at: Vec2, zoom: number, ms: number): Promise<void> {
  const cam = ctx.scene.cameras.main;
  const from = { x: cam.midPoint.x, y: cam.midPoint.y, z: cam.zoom };
  const k = { v: 0 };
  const put = () => {
    cam.setZoom(from.z + (zoom - from.z) * k.v);
    cam.centerOn(from.x + (at.x - from.x) * k.v, from.y + (at.y - from.y) * k.v);
  };
  await ctx.tween(k, { v: 1, ease: 'Sine.easeInOut', onUpdate: put }, ms);
  k.v = 1;
  put();
}

/** The two of them on their spots under the flower. */
const pairToFlower = async (ctx: ScriptContext): Promise<void> => {
  await Promise.all([move5(ctx, TWIGG, C5_PARK.kitchen.twigg!, 'left'), move5(ctx, PEANUT, P(778, 436), 'right')]);
};

function enter(ctx: ScriptContext): void {
  flower.reset(ctx);
  lowerDuster(ctx);
}
c5Hooks.enter.kitchen = enter;

// ---- A1: good morning, plant -----------------------------------------------------------------------

c5Hooks.opening = async (ctx) => {
  enter(ctx);
  ctx.place(TWIGG, -300, 430);
  ctx.place('grandma', GRANDMA_TV.x, GRANDMA_TV.y, 'left');
  const kit = ctx.actor(KIT);
  kit.setPosition(STAIRS_TOP.x, STAIRS_TOP.y);
  ctx.face(KIT, 'right');
  const arrive = async () => {
    await ctx.wait(1500);
    void ctx.animate(KIT, 'walk');
    await ctx.tween(kit.sprite, { x: STAIRS_FOOT.x, y: STAIRS_FOOT.y }, 900);
    kit.setPosition(STAIRS_FOOT.x, STAIRS_FOOT.y);
    ctx.animate(KIT, null);
    await ctx.walkTo(KIT, C5_PARK.kitchen.player!.x, C5_PARK.kitchen.player!.y);
    ctx.face(KIT, 'right');
  };
  ctx.toast(C5_LINES.TUESDAY);
  const kitComes = arrive();
  // From the green window to the table and the TV.
  await ctx.panCamera(1000, undefined, 10);
  // (The caption first, then the talk: one text at a time.)
  await ctx.wait(1100);
  engine.uiScene.dropToast(C5_LINES.TUESDAY);
  await Promise.all([ctx.panCamera(790, undefined, 1900), say5(ctx, 'grandpa', t("It's in the garden. It's in the street…", 'Sie ist im Garten. Sie ist auf der Straße …'))]);
  await say5(ctx, 'grandma', t("It's on TV! Look! It's at Big Ben!", 'Sie ist im Fernsehen! Schaut! Sie ist am Big Ben!'));
  const beak = ctx.layerObj('tv5t');
  tvTalks = true;
  await voiceAt(ctx, 'cuckoo', TV_VOICE, t('Cuckoo! London has got a BIG flower!', 'Kuckuck! London hat eine RIESIGE Blume!'));
  tvTalks = false;
  beak.setAlpha(0);
  await kitComes;
  const knock = t('Knock, knock!', 'Klopf, klopf!');
  ctx.toast(knock);
  for (let k = 0; k < 2; k++) {
    ctx.sfx('step');
    ctx.shake(90, 0.002);
    await ctx.wait(260);
  }
  // Grandma skates to the door.
  const grandma = ctx.walkTo('grandma', GRANDMA_PARK.x, GRANDMA_PARK.y);
  ctx.sfx('open');
  const door = ctx.layerObj('dooropen').setAlpha(1);
  ctx.place(TWIGG, DOORSTEP.x, DOORSTEP.y, 'left');
  ctx.face('grandpa', 'right');
  await ctx.panCamera(900, undefined, 600);
  engine.uiScene.dropToast(knock);
  // She comes in as she talks, and the camera with her.
  await Promise.all([
    say5(ctx, TWIGG, t("Kit Plum! You're late! Today is our class trip!", 'Kit Plum! Du bist zu spät! Heute ist unser Klassenausflug!')),
    ctx.walkTo(TWIGG, C5_PARK.kitchen.twigg!.x + 60, C5_PARK.kitchen.twigg!.y),
    ctx.panCamera(700, undefined, 2600),
    grandma,
  ]);
  door.setAlpha(0);
  ctx.face('grandpa', 'left');
  ctx.face(TWIGG, 'left');
  ctx.face('grandma', 'left');
};

// ---- A2: the first sneeze ----------------------------------------------------------------------------

c5Hooks.turns.c5Trip = async (ctx) => {
  ctx.setFlag('c5Swapped');
  flower.show(ctx, 'asleep', 0);
  const table = ctx.layerObj('table');
  const leaf = ctx.layerObj('toastleaf4');
  const depth = [table.depth, leaf.depth];
  const cam = ctx.scene.cameras.main;
  // Kit steps out of the way meanwhile.
  const kitAside = ctx.walkTo(KIT, 610, 430).then(() => hasActor(ctx, KIT) && ctx.face(KIT, 'right'));
  try {
    await Promise.all([ctx.panCamera(730, undefined, 700), move5(ctx, TWIGG, SHAKE_SPOT, 'left'), ctx.walkTo(PEANUT, 778, 432)]);
    // He hops onto the table: now his trunk is as high as her hand.
    table.setDepth(343);
    leaf.setDepth(343.1);
    await Promise.all([hop(ctx, PEANUT, TABLE_TOP, 34, 520), closeUp(ctx, P(816, 292), 1.7, 700)]);
    ctx.face(PEANUT, 'right');
    void ctx.animate(PEANUT, 'trunkwave');
    ctx.sfx('toot');
    void ctx.animate(TWIGG, 'shake', { talk: 'shake' });
    void ctx.tween(ctx.actor(TWIGG).sprite, { angle: -9 }, 300);
    await say5(ctx, TWIGG, t('Good morning, Peanut. Very friendly.', 'Guten Morgen, Peanut. Sehr freundlich.'));
    flower.show(ctx, 'awake', 0);
    await closeUp(ctx, P(730, 225), 1, 450);
    await swap(ctx, 'twigg', { walk: false });
    ctx.actor(TWIGG).sprite.setAngle(0);
    ctx.animate(TWIGG, null);
    ctx.animate(PEANUT, null);
    c5Party(ctx);
    await ctx.wait(200);
    await kitAside;
    // Down on the floor she sees how small she is.
    await Promise.all([tootSays(ctx), ctx.wait(900).then(() => hop(ctx, PEANUT, P(778, 436), 24, 420))]);
    ctx.face(PEANUT, 'left');
    await strictSays(ctx, t('Toot! (Kit Plum! Why am I SO SMALL?)', 'Töröö! (Kit Plum! Warum bin ich SO KLEIN?)'));
    await say5(ctx, KIT, t("Oh no. She's in the elephant. And the elephant is in HER!", 'Oh nein. Sie ist im Elefanten. Und der Elefant ist in IHR!'));
    // (The two go to the flower meanwhile.)
    await Promise.all([say5(ctx, 'wanda', t('This is the best Tuesday of my life.', 'Das ist der beste Dienstag meines Lebens.')), pairToFlower(ctx)]);
  } finally {
    if (hasActor(ctx, TWIGG)) ctx.actor(TWIGG).sprite.setAngle(0);
    cam.setZoom(1);
    if (table.active) table.setDepth(depth[0]);
    if (leaf.active) leaf.setDepth(depth[1]);
  }
  flower.free(ctx);
  giveTurn(ctx, 'c5Rule');
};

// ---- A3: tickle! ----------------------------------------------------------------------------------------

c5Hooks.tickle.kitchen = async (ctx) => {
  ctx.setFlag('c5Rule');
  ctx.setFlag('c5KitchenAsleep');
  flower.show(ctx, 'awake', 0);
  await Promise.all([pairToFlower(ctx), ctx.walkTo(KIT, TICKLE_SPOT.x, TICKLE_SPOT.y), ctx.panCamera(720, undefined, 700)]);
  await tickles(ctx, 5);
  await swap(ctx, 'twigg', { walk: false });
  await say5(ctx, TWIGG, t("I'm me! I'm ME! Do NOT tickle that plant again!", 'Ich bin ich! Ich bin ICH! Kitzle diese Pflanze NICHT noch einmal!'));
  // Peanut is glad too: he hugs her leg.
  await move5(ctx, PEANUT, P(816, 432), 'right');
  void ctx.animate(PEANUT, 'trunkwave');
  await say5(ctx, 'wanda', t('So… you tickle it, and they change?', 'Also … du kitzelst sie, und sie tauschen?'));
  // Kit shows her how. Oh.
  await tickles(ctx, 3);
  ctx.animate(PEANUT, null);
  await swap(ctx, 'twigg', { walk: false });
  await tootSays(ctx);
  await say5(ctx, KIT, t('… Oops.', '… Ups.'));
  flower.show(ctx, 'blink', 0);
  await ctx.wait(400);
  flower.show(ctx, 'asleep', 0);
  // (Further to the right: her line stands over her, not over Grandpa.)
  await ctx.panCamera(800, undefined, 500);
  await say5(ctx, 'grandma', t('And now the flower sleeps. Shhh!', 'Und jetzt schläft die Blume. Pssst!'));
  flower.free(ctx);
  ctx.sfx('toot');
  ctx.shake(200, 0.002);
  ctx.toast(t('Beep, beep! The school bus!', 'Tuut, tuut! Der Schulbus!'));
  await move5(ctx, PEANUT, P(770, 436), 'left');
  giveTurn(ctx, 'c5Bus');
};

/** Out of the front door, everybody: to school. */
async function toSchool(ctx: ScriptContext): Promise<void> {
  await ctx.cutscene(async (c) => {
    c.sfx('open');
    c.layerObj('dooropen').setAlpha(1);
    await c.wait(350);
    await c5Go(c, 'classroom', 'door', { via: 'bus' });
  });
}
c5Hooks.turns.c5Bus = toSchool;

const frontDoor: Script = async (ctx) => {
  const s = ctx.state;
  if (on(s, 'c5KitchenAsleep')) return toSchool(ctx);
  if (!on(s, 'c5Swapped')) return say5(ctx, KIT, t("Not without Mrs Twigg. She's got the bus.", 'Nicht ohne Frau Twigg. Sie hat den Bus.'));
  if (ctx.player.def.id === PEANUT) return strictSays(ctx, t("Toot! (Like THIS? The bus driver knows me!)", 'Töröö! (SO? Der Busfahrer kennt mich!)'));
  if (ctx.player.def.id === TWIGG) return plays(TOOT5, KIT, t('Stop, Peanut! First we change you back!', 'Halt, Peanut! Erst tauschen wir euch zurück!'))(ctx);
  await say5(ctx, KIT, t('An elephant teacher on a bus? No! First we need that flower.', 'Eine Elefanten-Lehrerin im Bus? Nein! Erst brauchen wir die Blume.'));
  await easy5(ctx);
};

// ---- the duster and the flower -----------------------------------------------------------------------------

const takeDuster: Script = async (ctx) => {
  ctx.addItem('duster');
  ctx.sfx('pickup');
  await ctx.repaint();
  await say5(ctx, KIT, t("Grandma's feather duster. Hee hee! It tickles my nose!", 'Omas Staubwedel. Hihi! Er kitzelt mich an der Nase!'));
};

const handOnFlower: Script = async (ctx) => {
  if (!flowerPair(ctx.state)) {
    await say5(ctx, KIT, on(ctx.state, 'c5KitchenAsleep') ? t("Shhh! It's asleep again. And the bus is here!", 'Pssst! Sie schläft wieder. Und der Bus ist da!') : C5_LINES.ASLEEP);
    return;
  }
  await say5(ctx, KIT, t("It isn't afraid of my hand.", 'Sie hat keine Angst vor meiner Hand.'));
  await easy5(ctx);
};

const asleepNow = (s: GameState) => flowerPair(s) === null;

// ---- the hotspots --------------------------------------------------------------------------------------------

/** Chapter 4's that are gone or grown over. */
export const KITCHEN5_HIDE = ['shoot4', 'tendril', 'dropshine', 'leaf4', 'drop4', 'grandma', 'gchair', 'wateringcan', 'plates4'];

export const KITCHEN5_SPOTS: HotspotDef[] = [
  { id: 'vines5', name: t('plant', 'Pflanze'), rect: { x: 330, y: 2, w: 700, h: 36 }, walkTo: P(690, 372), facing: 'up' },
  { id: 'duster5', name: t('duster', 'Staubwedel'), rect: { x: 384, y: 146, w: 44, h: 98 }, walkTo: P(404, 372), facing: 'up', defaultVerb: 'pickup', visible: dusterHangs },
  { id: 'tv5', name: t('TV', 'Fernseher'), rect: { x: 560, y: 262, w: 90, h: 96 }, walkTo: P(610, 424), facing: 'up' },
  { id: 'flower5', name: t('flower', 'Blume'), rect: { x: 688, y: 104, w: 86, h: 120 }, walkTo: P(690, 372), facing: 'up' },
  { id: 'grandma5', name: t('Grandma', 'Oma'), actor: 'grandma', defaultVerb: 'talkto' },
];

const TWIGG_IN_P = 'twigg@peanut';
const PEANUT_IN_T = 'peanut@twigg';
/** What Peanut has heard people say today. */
const LATE = t("You're late!", 'Du bist zu spät!');
const FRIENDLY = t('Very friendly!', 'Sehr freundlich!');
/** Kit's line before the first sneeze, and once the two are mixed up. */
const bySwap = (before: string, after: string): Script => (ctx) => say5(ctx, KIT, on(ctx.state, 'c5Swapped') ? after : before);

export const KITCHEN5_TABLE: C5Table = {
  '*': {
    player: {
      talkto: (ctx) => say5(ctx, KIT, on(ctx.state, 'c5Swapped') ? t("It doesn't answer. Good! Today EVERYTHING is mixed up.", 'Keine Antwort. Gut! Heute ist ALLES verdreht.') : t('Shhh! Mrs Twigg can hear me.', 'Pst! Frau Twigg kann mich hören.')),
      ...verbs(['use', 'open', 'close', 'pickup'], inTurn(
        (ctx) => say5(ctx, KIT, on(ctx.state, 'c5Swapped') ? t('Not now. There is an elephant in the wrong body!', 'Jetzt nicht. Da steckt ein Elefant im falschen Körper!') : t('Not now. My TEACHER is in our kitchen!', 'Jetzt nicht. Meine LEHRERIN steht in unserer Küche!')),
        bySwap(t("That stays here. It's Grandma's.", 'Das bleibt hier. Das gehört Oma.'), t('That stays here. I only take what tickles.', 'Das bleibt hier. Ich nehme nur, was kitzelt.'))
      )),
      ...verbs(['push', 'pull'], t('Grandma likes it where it is.', 'Oma mag es dort, wo es ist.')),
    },
    [TWIGG_IN_P]: {
      ...verbs(['use', 'open', 'close', 'pickup'], inTurn(
        t('Toot! (My HANDS! Where are my hands?)', 'Töröö! (Meine HÄNDE! Wo sind meine Hände?)'),
        t('Toot! (This nose does what it wants!)', 'Töröö! (Diese Nase macht, was sie will!)'),
        t('Toot. (I read books. I do not lift things with my FACE.)', 'Töröö. (Ich lese Bücher. Ich hebe keine Sachen mit dem GESICHT hoch.)')
      )),
      talkto: t('Toot! (Do not look at me like that!)', 'Töröö! (Schau mich nicht so an!)'),
      ...verbs(['push', 'pull'], t('Toot! (Hnnng! … I was so tall this morning!)', 'Töröö! (Hmmpf! … Heute Morgen war ich noch so groß!)')),
    },
    [PEANUT_IN_T]: {
      ...verbs(['use', 'push', 'pull', 'open', 'close'], inTurn(
        plays(TOOT5, 'grandma', t('Careful, Peanut! You have got LONG arms now!', 'Vorsicht, Peanut! Du hast jetzt LANGE Arme!')),
        plays(TOOT5, KIT, t('He is so happy. And Mrs Twigg is so… not.', 'Er ist so glücklich. Und Frau Twigg ist so … gar nicht.'))
      )),
      talkto: plays(FRIENDLY, KIT, t("He says what Mrs Twigg says. That's… scary.", 'Er sagt, was Frau Twigg sagt. Das ist … gruselig.')),
      lookat: plays(TOOT5, 'wanda', t('Everything is so small from up there!', 'Von da oben ist alles so klein!')),
      pickup: plays(TOOT5, KIT, t('He looks for his trunk. Peanut, use your HANDS!', 'Er sucht seinen Rüssel. Peanut, nimm deine HÄNDE!')),
    },
  },
  flower5: {
    player: {
      lookat: async (ctx) =>
        say5(ctx, KIT, asleepNow(ctx.state) ? t('A big, big bud. Zzz. It has got a nose!', 'Eine große, große Knospe. Zzz. Sie hat eine Nase!') : t("It's awake! And it's looking at me.", 'Sie ist wach! Und sie schaut mich an.')),
      talkto: async (ctx) => say5(ctx, KIT, asleepNow(ctx.state) ? C5_LINES.ASLEEP : t('Bless you! Please do that again!', 'Gesundheit! Mach das bitte noch einmal!')),
      ...verbs(['use', 'pickup', 'push', 'pull', 'open', 'close'], handOnFlower),
      onItem: { use: { duster: tickle } },
    },
    [TWIGG_IN_P]: {
      lookat: t('Toot! (That flower is NOT in my class!)', 'Töröö! (Diese Blume ist NICHT in meiner Klasse!)'),
      talkto: t('Toot! (Sneeze! Now! That is an EXERCISE!)', 'Töröö! (Niesen! Sofort! Das ist eine AUFGABE!)'),
      use: t('Toot! (Too high! I am as small as a shoe!)', 'Töröö! (Zu hoch! Ich bin so klein wie ein Schuh!)'),
    },
    [PEANUT_IN_T]: {
      lookat: plays(TOOT5, 'wanda', t('He likes it. It looks like his lunch.', 'Er mag sie. Sie sieht aus wie sein Mittagessen.')),
      use: plays(TOOT5, KIT, t("No, Peanut! We don't EAT the flower!", 'Nein, Peanut! Wir ESSEN die Blume nicht!')),
    },
  },
  duster5: {
    player: {
      lookat: t("Grandma's feather duster. Pink and very soft.", 'Omas Staubwedel. Rosa und ganz weich.'),
      ...verbs(['pickup', 'use', 'pull'], takeDuster),
      talkto: t('Hello, bird! … Oh. A duster.', 'Hallo, Vogel! … Oh. Ein Staubwedel.'),
    },
    [TWIGG_IN_P]: {
      lookat: t('Toot. (A duster! At last something tidy!)', 'Töröö. (Ein Staubwedel! Endlich etwas Ordentliches!)'),
      pickup: t('Toot! (Too high for this silly nose! Kit!)', 'Töröö! (Zu hoch für diese alberne Nase! Kit!)'),
    },
    [PEANUT_IN_T]: {
      lookat: plays(TOOT5, KIT, t("That's not a bird, Peanut.", 'Das ist kein Vogel, Peanut.')),
      ...verbs(['pickup', 'use'], plays(t('Hee hee! TOOT!', 'Hihi! TÖRÖÖ!'), KIT, t('He tickles his own nose! Peanut, I need that!', 'Er kitzelt sich selbst an der Nase! Peanut, das brauche ich!'))),
    },
  },
  tv5: {
    player: {
      lookat: t('The cuckoo is on TV! And Big Ben is GREEN!', 'Der Kuckuck ist im Fernsehen! Und Big Ben ist GRÜN!'),
      talkto: async (ctx) => {
        tvTalks = true;
        await voiceAt(ctx, 'cuckoo', TV_VOICE, t("Cuckoo! I'm a star!", 'Kuckuck! Ich bin ein Star!'));
        tvTalks = false;
      },
      ...verbs(['use', 'push', 'open', 'close'], t('There is only one programme today: the flower.', 'Heute gibt es nur eine Sendung: die Blume.')),
      pull: t('No! Then the cuckoo falls over!', 'Nein! Dann fällt der Kuckuck um!'),
    },
    [TWIGG_IN_P]: {
      lookat: t('Toot! (Big Ben! That is where we go today!)', 'Töröö! (Big Ben! Da wollen wir heute hin!)'),
      ...verbs(['use', 'close'], t('Toot! (No TV before school!)', 'Töröö! (Kein Fernsehen vor der Schule!)')),
    },
    [PEANUT_IN_T]: {
      lookat: plays(TOOT5, 'grandma', t('Not so near, Peanut! That is bad for your glasses.', 'Nicht so nah, Peanut! Das ist schlecht für deine Brille.')),
    },
  },
  vines5: {
    player: {
      lookat: t('One capsule in a bucket. And now: a jungle!', 'Eine Kapsel in einem Eimer. Und jetzt: ein Dschungel!'),
      ...verbs(['use', 'pull', 'pickup'], t("I pull, and it pulls back. It's strong!", 'Ich ziehe, und sie zieht zurück. Sie ist stark!')),
    },
    [TWIGG_IN_P]: { lookat: t('Toot! (Green! Everywhere! Who cleans this kitchen?)', 'Töröö! (Grün! Überall! Wer putzt diese Küche?)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, KIT, t('Yes, Peanut. You can climb it. But NOT in that skirt.', 'Ja, Peanut. Du kannst hochklettern. Aber NICHT in diesem Rock.')) },
  },
  window: {
    player: { lookat: t('Where is our garden? I only see plant.', 'Wo ist unser Garten? Ich sehe nur Pflanze.'), ...verbs(['close', 'push'], t("I can't close it. The plant is in the way.", 'Ich kann es nicht schließen. Die Pflanze ist im Weg.')), use: t('Too many leaves!', 'Zu viele Blätter!') },
    [TWIGG_IN_P]: { lookat: t("Toot! (I can't see the window. I can only see the TABLE.)", 'Töröö! (Ich sehe das Fenster nicht. Ich sehe nur den TISCH.)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, 'grandpa', t('A teacher who toots at trees! I like her!', 'Eine Lehrerin, die Bäume antrötet! Die mag ich!')) },
  },
  pipe4: {
    player: { lookat: t('Our pipe. Now it wears a green scarf.', 'Unser Rohr. Jetzt trägt es einen grünen Schal.') },
    [TWIGG_IN_P]: { lookat: t('Toot. (A pipe with leaves. This house is VERY strange.)', 'Töröö. (Ein Rohr mit Blättern. Dieses Haus ist SEHR seltsam.)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'push'], plays(TOOT5, 'grandpa', t('TOOT into the pipe! The whole street can hear you!', 'TÖRÖÖ ins Rohr! Das hört die ganze Straße!'))) },
  },
  stairs: {
    player: { lookat: t('My room is up there. My bed, too. Hmm…', 'Da oben ist mein Zimmer. Und mein Bett. Hmm …'), ...verbs(['use', 'open'], t('Not now. Today is our class trip!', 'Jetzt nicht. Heute ist unser Klassenausflug!')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (Fourteen stairs! With THESE legs?)', 'Töröö! (Vierzehn Stufen! Mit DIESEN Beinen?)'), use: t("Toot! (I don't go into Kit's bedroom!)", 'Töröö! (Ich gehe nicht in Kits Zimmer!)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'lookat'], plays(TOOT5, KIT, t("No, Peanut! Teachers don't slide down the stairs!", 'Nein, Peanut! Lehrerinnen rutschen nicht die Treppe runter!'))) },
  },
  stairdoor: {
    player: { lookat: t('Our cupboard under the stairs. There is a leaf in it, too.', 'Unser Schrank unter der Treppe. Da ist auch ein Blatt drin.'), ...verbs(['use', 'open'], t('Full of leaves! I close it again.', 'Voller Blätter! Ich mache sie wieder zu.')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (A door for my size! How nice. … No!)', 'Töröö! (Eine Tür in meiner Größe! Wie nett. … Nein!)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'open'], plays(TOOT5, 'grandma', t("You're too big for that door now, dear.", 'Für die Tür bist du jetzt zu groß, mein Lieber.'))) },
  },
  fridge: {
    player: { lookat: t('Photos, letters, and Peanut as a magnet.', 'Fotos, Briefe und Peanut als Magnet.'), ...verbs(['use', 'open'], t('Milk, cheese, and one green leaf. The plant likes milk!', 'Milch, Käse und ein grünes Blatt. Die Pflanze mag Milch!')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (Is that a picture of ME? With a big nose?)', 'Töröö! (Ist das ein Bild von MIR? Mit einer großen Nase?)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'open'], plays(TOOT5, KIT, t('He is hungry. He is ALWAYS hungry.', 'Er hat Hunger. Er hat IMMER Hunger.'))), lookat: plays(LATE, KIT, t('Peanut! You can\'t talk to the fridge like that!', 'Peanut! So kannst du nicht mit dem Kühlschrank reden!')) },
  },
  biscuitjar: {
    player: { lookat: t('An elephant for biscuits. He is empty. Hello, Peanut!', 'Ein Elefant für Kekse. Er ist leer. Hallo, Peanut!'), ...verbs(['use', 'open', 'pickup'], t('Only crumbs. Somebody with a trunk was here.', 'Nur Krümel. Jemand mit einem Rüssel war hier.')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (Another elephant! Good morning, my friend!)', 'Töröö! (Noch ein Elefant! Guten Morgen, mein Freund!)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'open', 'pickup', 'lookat'], plays(TOOT5, 'grandma', t('A biscuit for the teacher? First your homework!', 'Ein Keks für die Lehrerin? Erst deine Hausaufgaben!'))) },
  },
  calendar: {
    player: { lookat: t('Tuesday. CLASS TRIP! Oh… I forgot that.', 'Dienstag. KLASSENAUSFLUG! Oh … Das habe ich vergessen.') },
    [TWIGG_IN_P]: { lookat: t('Toot! (Class trip. Big Ben. Ten o\'clock. We are LATE!)', 'Töröö! (Klassenausflug. Big Ben. Zehn Uhr. Wir sind SPÄT dran!)') },
    [PEANUT_IN_T]: { lookat: plays(LATE, KIT, t('Yes, Peanut. We are.', 'Ja, Peanut. Das sind wir.')) },
  },
  photos: {
    player: { lookat: t('Mum in the bus. Dad with his Viking hat. And me with my first tooth.', 'Mama im Bus. Papa mit seinem Wikingerhelm. Und ich mit meinem ersten Zahn.') },
    [TWIGG_IN_P]: { lookat: t('Toot. (Hm! Kit as a baby. Late for lunch, I think.)', 'Töröö. (Hm! Kit als Baby. Zu spät zum Mittagessen, glaube ich.)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, KIT, t("That's ME, Peanut. Don't lick it!", 'Das bin ICH, Peanut. Nicht ablecken!')) },
  },
  oven: {
    player: { lookat: t('Cold. Nobody cooks in a jungle.', 'Kalt. Im Dschungel kocht keiner.'), ...verbs(['use', 'open'], t('No! There is a leaf in it. It is sleeping.', 'Nein! Da ist ein Blatt drin. Es schläft.')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (I look like a very small elephant in this door. Oh. I AM one.)', 'Töröö! (In dieser Scheibe sehe ich aus wie ein sehr kleiner Elefant. Oh. Ich BIN einer.)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, 'wanda', t('He says hello to the teacher in the door. How friendly!', 'Er grüßt die Lehrerin in der Scheibe. Wie freundlich!')) },
  },
  platecupboard: {
    player: { lookat: t('Plates, cups, and a vine that wants tea.', 'Teller, Tassen und eine Ranke, die Tee möchte.'), ...verbs(['use', 'open'], bySwap(t("I'm not hungry. My teacher is here!", 'Ich habe keinen Hunger. Meine Lehrerin ist da!'), t("I'm not hungry. I've got an elephant in a teacher!", 'Ich habe keinen Hunger. Ich habe einen Elefanten in einer Lehrerin!'))) },
    [TWIGG_IN_P]: { lookat: t('Toot. (So many plates. And nobody asks me for tea.)', 'Töröö. (So viele Teller. Und niemand bietet mir Tee an.)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'open'], plays(TOOT5, 'grandma', t('NOT the plates! Slowly, Peanut! … Phew.', 'NICHT die Teller! Langsam, Peanut! … Puh.'))) },
  },
  goldfish: {
    player: { lookat: t("Bubbles. He's the only normal one here.", 'Bubbles. Er ist hier der einzige Normale.'), talkto: t("Good morning, Bubbles! Don't sneeze, please.", 'Guten Morgen, Bubbles! Bitte nicht niesen.'), ...verbs(['use', 'pickup', 'push'], bySwap(t('No. Stay in your bowl. My teacher is looking!', 'Nein. Bleib im Glas. Meine Lehrerin guckt!'), t('No. Stay in your bowl. A swap with a FISH? Help!', 'Nein. Bleib im Glas. Ein Tausch mit einem FISCH? Hilfe!'))) },
    [TWIGG_IN_P]: { lookat: t('Toot? (Why is that fish as big as me?)', 'Töröö? (Warum ist dieser Fisch so groß wie ich?)'), talkto: t('Toot! (Sit up straight, fish!)', 'Töröö! (Sitz gerade, Fisch!)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'lookat', 'talkto', 'pickup'], plays(TOOT5, KIT, t("Don't drink that, Peanut! Somebody LIVES in there!", 'Trink das nicht, Peanut! Da WOHNT jemand drin!'))) },
  },
  teapot: {
    player: { lookat: bySwap(t('Tea for Mrs Twigg?', 'Tee für Frau Twigg?'), t('Tea for Mrs Twigg? Which Mrs Twigg?', 'Tee für Frau Twigg? Für welche Frau Twigg?')), ...verbs(['use', 'pickup'], t("It's hot. Elephants like cold water.", 'Er ist heiß. Elefanten mögen kaltes Wasser.')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (TEA! Oh, please! A very small cup!)', 'Töröö! (TEE! Oh, bitte! Eine sehr kleine Tasse!)'), use: t("Toot. (I can't hold a cup. This is the worst morning of my life.)", 'Töröö. (Ich kann keine Tasse halten. Das ist der schlimmste Morgen meines Lebens.)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'lookat', 'pickup'], plays(TOOT5, KIT, t('Hot, Peanut! … He looks for his trunk to blow.', 'Heiß, Peanut! … Er sucht seinen Rüssel zum Pusten.'))) },
  },
  lamp: {
    player: { lookat: t('The lamp and the flower are neighbours now.', 'Die Lampe und die Blume sind jetzt Nachbarn.') },
    [TWIGG_IN_P]: { lookat: t('Toot. (The lamp is on. And the sun is shining. Tsk!)', 'Töröö. (Die Lampe ist an. Und die Sonne scheint. Ts!)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, KIT, t('Yes, you can touch the lamp now. No, DON\'T!', 'Ja, du kommst jetzt an die Lampe ran. Nein, NICHT!')) },
  },
  table: {
    player: { lookat: t("Yesterday's party. Hats, cups, crumbs.", 'Die Party von gestern. Hüte, Tassen, Krümel.'), use: bySwap(t('Breakfast? Not now. My teacher is here!', 'Frühstück? Jetzt nicht. Meine Lehrerin ist da!'), t('Breakfast? Later. First: two mixed-up heads.', 'Frühstück? Später. Zuerst: zwei verdrehte Köpfe.')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (I stood ON a table! With my FEET! Shame on me!)', 'Töröö! (Ich stand AUF einem Tisch! Mit den FÜSSEN! Schäm dich, Twigg!)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'lookat'], plays(TOOT5, KIT, t("No, Peanut. You can't dance on the table. Not today.", 'Nein, Peanut. Du kannst nicht auf dem Tisch tanzen. Heute nicht.'))) },
  },
  toaster: {
    player: { lookat: t('The Turbo-Toaster. No toast. Only a leaf.', 'Der Turbo-Toaster. Kein Toast. Nur ein Blatt.'), ...verbs(['use', 'push'], t('PLING! … A warm leaf. No, thank you.', 'PLING! … Ein warmes Blatt. Nein, danke.')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (That machine looks at me. I look back.)', 'Töröö! (Diese Maschine schaut mich an. Ich schaue zurück.)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'push', 'lookat'], plays(TOOT5, 'grandpa', t('Push the red button! Push it! … No? Pity.', 'Drück den roten Knopf! Drück ihn! … Nein? Schade.'))) },
  },
  toastleaf: {
    player: { lookat: t('A leaf in the toaster. It likes it hot.', 'Ein Blatt im Toaster. Es mag es heiß.'), ...verbs(['pickup', 'pull'], t("It doesn't come out. And it's laughing.", 'Es kommt nicht raus. Und es lacht.')) },
    [TWIGG_IN_P]: { lookat: t('Toot. (Leaf on toast. No, thank you.)', 'Töröö. (Blatt auf Toast. Nein, danke.)') },
    [PEANUT_IN_T]: { ...verbs(['pickup', 'use', 'lookat'], plays(TOOT5, 'grandma', t("Don't eat that, Peanut! Teachers eat sandwiches.", 'Iss das nicht, Peanut! Lehrerinnen essen Sandwiches.'))) },
  },
  partybox: {
    player: { lookat: t('Our party box. Now it is a table for the TV.', 'Unsere Partykiste. Jetzt ist sie ein Tisch für den Fernseher.'), ...verbs(['open', 'use', 'push'], t('Not with the TV on it.', 'Nicht mit dem Fernseher drauf.')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (P-A-R-T-Y. No mistakes! At last!)', 'Töröö! (P-A-R-T-Y. Keine Fehler! Endlich!)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, KIT, t('The cheese? Number Seven has got it. All of it.', 'Der Käse? Den hat Nummer Sieben. Den ganzen.')) },
  },
  grandmachair: {
    player: { lookat: t("Grandpa's chair and Grandma's chair. Very, VERY near.", 'Opas Sessel und Omas Sessel. Sehr, SEHR nah.'), use: t('Grandpa is sitting there. And he is telling a story.', 'Da sitzt Opa. Und er erzählt eine Geschichte.') },
    [TWIGG_IN_P]: { lookat: t('Toot. (A chair. As high as a house.)', 'Töröö. (Ein Sessel. So hoch wie ein Haus.)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'lookat'], plays(TOOT5, 'grandpa', t('Not on my knees, Mrs Twigg! … Peanut! … Whoever you are!', 'Nicht auf meinen Schoß, Frau Twigg! … Peanut! … Wer auch immer!'))) },
  },
  sampler: {
    player: { lookat: t('"HOME SWEET HOME." With a lot of plant.', '„TRAUTES HEIM.“ Mit sehr viel Pflanze.') },
    [TWIGG_IN_P]: { lookat: t('Toot. (Three words. No mistakes. Well done, Grandma!)', 'Töröö. (Drei Wörter. Keine Fehler. Sehr gut, Oma!)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, KIT, t('He can\'t read it. But he likes the hearts.', 'Er kann es nicht lesen. Aber er mag die Herzen.')) },
  },
  trophy: {
    player: { lookat: t("Grandma's trophy. Number one at skating!", 'Omas Pokal. Nummer eins im Skaten!') },
    [TWIGG_IN_P]: { lookat: t('Toot. (I have got a trophy, too. For the quietest class.)', 'Töröö. (Ich habe auch einen Pokal. Für die leiseste Klasse.)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, 'grandma', t("You want it on your head? It isn't a hat, dear.", 'Du willst ihn auf den Kopf setzen? Das ist kein Hut, mein Lieber.')) },
  },
  clock: {
    player: { lookat: bySwap(t("Eight o'clock. School! And my teacher is HERE.", 'Acht Uhr. Schule! Und meine Lehrerin ist HIER.'), t("Eight o'clock. School! And my teacher is an elephant.", 'Acht Uhr. Schule! Und meine Lehrerin ist ein Elefant.')) },
    [TWIGG_IN_P]: { lookat: t("Toot! (Eight o'clock! I am NEVER late! Quick!)", 'Töröö! (Acht Uhr! Ich bin NIE zu spät! Schnell!)') },
    [PEANUT_IN_T]: { lookat: plays(LATE, 'wanda', t('Now he even LOOKS at the clock like her!', 'Jetzt SCHAUT er sogar auf die Uhr wie sie!')) },
  },
  coats: {
    player: { lookat: t("Grandpa's hat is back on its hook. That's nice.", 'Opas Hut hängt wieder am Haken. Das ist schön.'), ...verbs(['pickup', 'use'], t("It's warm today. No coat!", 'Heute ist es warm. Kein Mantel!')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (My green coat? No. I have got a GREY one now.)', 'Töröö! (Mein grüner Mantel? Nein. Ich habe jetzt einen GRAUEN.)') },
    [PEANUT_IN_T]: { ...verbs(['pickup', 'use', 'lookat'], plays(TOOT5, KIT, t('That\'s a coat, Peanut. It goes on your back, not on your nose.', 'Das ist ein Mantel, Peanut. Der gehört auf den Rücken, nicht auf die Nase.'))) },
  },
  shoes: {
    player: { lookat: t('Ten shoes. Elephants need four.', 'Zehn Schuhe. Elefanten brauchen vier.') },
    [TWIGG_IN_P]: { lookat: t('Toot! (I have got four feet and NO shoes. In front of Kit Plum!)', 'Töröö! (Ich habe vier Füße und KEINE Schuhe. Vor Kit Plum!)') },
    [PEANUT_IN_T]: { ...verbs(['use', 'lookat', 'pickup'], plays(TOOT5, KIT, t('He counts his feet. One, two… and where are the others?', 'Er zählt seine Füße. Eins, zwei … und wo sind die anderen?'))) },
  },
  frontdoor: {
    player: { lookat: async (ctx) => say5(ctx, KIT, on(ctx.state, 'c5KitchenAsleep') ? t('The school bus is waiting!', 'Der Schulbus wartet!') : t('Our front door. Everybody comes in here. EVERYBODY.', 'Unsere Haustür. Hier kommen alle rein. ALLE.')) },
    [TWIGG_IN_P]: { lookat: t("Toot! (The bus is out there. And I look like THIS!)", 'Töröö! (Da draußen ist der Bus. Und ich sehe SO aus!)') },
    [PEANUT_IN_T]: { lookat: plays(TOOT5, KIT, t('Yes, Peanut! A trip! With a BUS!', 'Ja, Peanut! Ein Ausflug! Mit dem BUS!')) },
    '*': { ...verbs(['use', 'open'], frontDoor) },
  },
  grandma5: {
    player: {
      lookat: t('Grandma. On skates at eight in the morning.', 'Oma. Um acht Uhr morgens auf Rollschuhen.'),
      talkto: async (ctx) => {
        const s = ctx.state;
        await say5(
          ctx,
          'grandma',
          !on(s, 'c5Swapped') ? t('Your teacher is here! Quick, wash your face!', 'Deine Lehrerin ist da! Schnell, wasch dir das Gesicht!')
          : on(s, 'c5KitchenAsleep') ? t('Shhh! The flower is asleep. And you must go to school!', 'Pssst! Die Blume schläft. Und du musst in die Schule!')
          : t('Dust makes ME sneeze. Every morning! Take my duster, if you like.', 'Von Staub muss ICH niesen. Jeden Morgen! Nimm ruhig meinen Staubwedel.')
        );
        if (!on(s, 'c5KitchenAsleep') && on(s, 'c5Swapped')) await easy5(ctx);
      },
      onItem: { give: { duster: async (ctx) => say5(ctx, 'grandma', t('No, no. You need it today, Kit.', 'Nein, nein. Du brauchst ihn heute, Kit.')) } },
    },
    [TWIGG_IN_P]: {
      lookat: t('Toot. (A grandma on skates. This family explains a lot.)', 'Töröö. (Eine Oma auf Rollschuhen. Diese Familie erklärt vieles.)'),
      talkto: async (ctx) => {
        await strictSays(ctx, t('Toot! (Mrs Plum! It is me! The teacher!)', 'Töröö! (Frau Plum! Ich bin es! Die Lehrerin!)'));
        await say5(ctx, 'grandma', t("Good boy, Peanut! … Oh! It's YOU, Mrs Twigg!", 'Braver Junge, Peanut! … Oh! SIE sind es, Frau Twigg!'));
      },
    },
    [PEANUT_IN_T]: { ...verbs(['talkto', 'lookat', 'use'], plays(TOOT5, 'grandma', t('Good morning, big Peanut! That green skirt is lovely on you.', 'Guten Morgen, großer Peanut! Der grüne Rock steht dir gut.'))) },
  },
  c5grandpa: {
    player: {
      talkto: async (ctx) => {
        const s = ctx.state;
        await say5(
          ctx,
          'grandpa',
          !on(s, 'c5Swapped') ? t('A teacher in our kitchen? Quick, Kit! Hide the plant!', 'Eine Lehrerin in unserer Küche? Schnell, Kit! Versteck die Pflanze!')
          : on(s, 'c5KitchenAsleep') ? t('To Big Ben, Kit! And bring me a hat!', 'Auf zum Big Ben, Kit! Und bring mir einen Hut mit!')
          : t('Oh, I know that flower! Its nose is very ticklish.', 'Oh, die Blume kenne ich! Ihre Nase ist sehr kitzlig.')
        );
        if (!on(s, 'c5KitchenAsleep') && on(s, 'c5Swapped')) await easy5(ctx);
      },
      use: t('He was small yesterday. Now he is big. Let him sit.', 'Gestern war er klein. Jetzt ist er groß. Lass ihn sitzen.'),
    },
    [TWIGG_IN_P]: {
      lookat: t('Toot. (He was as small as me. He is laughing. Hmpf!)', 'Töröö. (Er war so klein wie ich. Er lacht. Hmpf!)'),
      talkto: async (ctx) => {
        await strictSays(ctx, t('Toot! (How long does this take?)', 'Töröö! (Wie lange dauert das?)'));
        await say5(ctx, 'grandpa', t('I was very small for forty years. You get used to it!', 'Ich war vierzig Jahre lang sehr klein. Man gewöhnt sich daran!'));
      },
    },
    [PEANUT_IN_T]: { ...verbs(['talkto', 'lookat', 'use'], plays(TOOT5, 'grandpa', t("Ha! My old friend in a teacher! I can't look at you, Peanut!", 'Ha! Mein alter Freund in einer Lehrerin! Ich kann dich gar nicht ansehen, Peanut!'))) },
  },
  c5twigg: {
    player: {
      talkto: async (ctx) => {
        if (on(ctx.state, 'c5Swapped')) return plays(LATE, KIT, t('I know, Peanut. I know.', 'Ich weiß, Peanut. Ich weiß.'))(ctx);
        // (A step back: her line covers neither Mrs Twigg nor Grandpa.)
        await ctx.walkTo(KIT, 690, 430);
        ctx.face(KIT, 'right');
        await say5(ctx, KIT, t('Good morning, Mrs Twigg! Sorry! The plant…', 'Guten Morgen, Frau Twigg! Entschuldigung! Die Pflanze …'));
      },
      ...verbs(['use', 'push', 'pull', 'pickup'], async (ctx) => say5(ctx, KIT, on(ctx.state, 'c5Swapped') ? t('He holds my hand. That is nice. And very strange.', 'Er hält meine Hand. Das ist schön. Und sehr seltsam.') : t("She's my TEACHER!", 'Sie ist meine LEHRERIN!'))),
      onItem: { use: { duster: async (ctx) => say5(ctx, KIT, on(ctx.state, 'c5Swapped') ? t('Hee hee, he laughs! But only the FLOWER can change them.', 'Hihi, er lacht! Aber nur die BLUME kann sie tauschen.') : t("She's my TEACHER!", 'Sie ist meine LEHRERIN!')) } },
    },
    [TWIGG_IN_P]: {
      lookat: t('Toot! (That is ME! Stand up straight, me!)', 'Töröö! (Das bin ICH! Steh gerade, ich!)'),
      talkto: async (ctx) => {
        await strictSays(ctx, t('Toot! (Be careful with my body!)', 'Töröö! (Pass auf meinen Körper auf!)'));
        await tootSays(ctx, FRIENDLY);
      },
      use: t('Toot! (I can only reach my own SHOES!)', 'Töröö! (Ich komme nur an meine eigenen SCHUHE!)'),
    },
  },
  c5peanut: {
    player: {
      ...verbs(['use', 'push', 'pull', 'pickup'], async (ctx) =>
        on(ctx.state, 'c5Swapped') ? strictSays(ctx, t('Toot! (Put me DOWN, Kit Plum!)', 'Töröö! (Lass mich RUNTER, Kit Plum!)')) : say5(ctx, KIT, t('Good morning, Peanut! Is there a biscuit in your trunk?', 'Guten Morgen, Peanut! Hast du einen Keks im Rüssel?'))
      ),
      onItem: { use: { duster: async (ctx) => (on(ctx.state, 'c5Swapped') ? strictSays(ctx, t('Toot! (Stop that! Hee… I mean: STOP!)', 'Töröö! (Hör auf! Hi… Ich meine: STOPP!)')) : say5(ctx, KIT, t('Hee hee! He likes it!', 'Hihi! Das mag er!'))) } },
    },
    [PEANUT_IN_T]: {
      lookat: plays(TOOT5, 'wanda', t('He looks at himself. He likes what he sees.', 'Er schaut sich selbst an. Ihm gefällt, was er sieht.')),
      ...verbs(['use', 'pickup', 'talkto'], async (ctx) => {
        await ctx.cutscene(async (c) => {
          await tootSays(c, FRIENDLY);
          await strictSays(c, t('Toot! (Do NOT pat my head! … A bit more to the left.)', 'Töröö! (Tätschle NICHT meinen Kopf! … Etwas weiter links.)'));
        });
      }),
    },
  },
  c5player: {
    [TWIGG_IN_P]: { lookat: t('Toot! (Kit Plum. From down here she looks like a teacher.)', 'Töröö! (Kit Plum. Von hier unten sieht sie aus wie eine Lehrerin.)') },
    [PEANUT_IN_T]: { ...verbs(['lookat', 'use'], plays(TOOT5, KIT, t('Oof! Not so hard, Peanut! … A hug from Mrs Twigg!', 'Uff! Nicht so fest, Peanut! … Eine Umarmung von Frau Twigg!'), (c) => skips(c, 700))) },
  },
  wanda: {
    player: { talkto: (ctx) => c5AskHelper(ctx, 'wanda'), use: bySwap(t('Wanda is busy. She writes everything down.', 'Wanda hat zu tun. Sie schreibt alles auf.'), t('Wanda is busy. She is laughing.', 'Wanda hat zu tun. Sie lacht.')) },
    [TWIGG_IN_P]: { lookat: t('Toot! (Wanda! Stop laughing! That is my LAST word!)', 'Töröö! (Wanda! Hör auf zu lachen! Das ist mein LETZTES Wort!)') },
    [PEANUT_IN_T]: { ...verbs(['lookat', 'use'], plays(TOOT5, 'wanda', t('Good morning, Mrs Twigg! No homework today? Great!', 'Guten Morgen, Frau Twigg! Heute keine Hausaufgaben? Toll!'))) },
  },
};

// ---- ambient life ---------------------------------------------------------------------------------------------

let tvTalks = false;
const FISH_X = KI.bowl.x;
export const KITCHEN5_AMBIENTS: AmbientDef[] = [
  flower.ambient,
  playful,
  {
    // The news: Big Ben, the flower blinks, the cuckoo talks and talks.
    every: [260, 260],
    run: async (ctx) => {
      const k = Math.floor(ctx.gameTime / 260);
      ctx.layerObj('tv51').setAlpha(k % 7 < 3 ? 1 : 0);
      ctx.layerObj('tv5t').setAlpha(tvTalks ? k % 2 : 0);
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
      const to = FISH_X - f.displayWidth / 2 - 9 + Math.random() * 18;
      f.setFlipX(to < f.x);
      await ctx.tween(f, { x: to, y: KI.bowl.y - 7 + Math.random() * 7, ease: 'Sine.easeInOut' }, 1600, { skippable: false });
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
    // The lamp swings a little: the plant pushes it.
    every: [4000, 9000],
    run: async (ctx) => {
      const l = ctx.layerObj('lamp');
      for (const a of [4, -3, 2, 0]) await ctx.tween(l, { angle: a, ease: 'Sine.easeInOut' }, 700, { skippable: false });
    },
  },
  {
    // Before the sneeze and after: Grandma can't stand still on her skates.
    every: [5000, 9000],
    run: async (ctx) => {
      if (!idle(ctx) || !hasActor(ctx, 'grandma')) return;
      const g = ctx.actor('grandma').sprite;
      const x = g.x;
      await ctx.tween(g, { x: x + 14, ease: 'Sine.easeInOut' }, 500, { skippable: false });
      await ctx.tween(g, { x, ease: 'Sine.easeInOut' }, 500, { skippable: false });
    },
  },
];
