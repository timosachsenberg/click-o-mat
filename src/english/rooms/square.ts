import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import type { AmbientDef, AssetManifest, HotspotDef, LayerDef, RoomDef, Vec2 } from '../../engine/types';
import { Layer } from '../../engine/types';
import { BELLOWS_HAIR_ACTOR } from '../art/cast/bellows';
import { DAD_C5_CAST } from '../art/cast/dad';
import { GOLDDUST } from '../art/flower';
import {
  BELLOWS_FEET,
  BUD,
  BUD_NECK,
  BUMP,
  CLOUD,
  CUCKOO,
  DUSTER,
  GIANT,
  HANDS,
  LEAF,
  NOSE_JOINT,
  NOSE_VINE,
  NOSEVINE,
  PIGEON5,
  SQ,
  SQUARE_ANIMS,
  SQUARE_IMAGES,
  STEVE,
  STEVE_AT,
  STEVE_BOX,
  ZZZ,
  bench,
  bigBen,
  bump,
  cuckooInHorn,
  dusterArt,
  hands,
  looseLeaf,
  noseVine,
  openDial,
  peanutStall,
  speaker,
  squareCity,
  squareCloud,
  squareSky,
  squareVignette,
  stallFront,
  steve,
  steveBox,
  towerDoor,
  zzz,
} from '../art/square';
import { dropTurn, giveTurn } from '../c2';
import {
  C5_AMBIENTS,
  C5_LINES,
  C5_PARK,
  C5_WANDA,
  type C5Reactions,
  type C5Table,
  DAD,
  KIT,
  PEANUT,
  TWIGG,
  activeSays5,
  c5AskHelper,
  c5Enter,
  c5Exit,
  c5Go,
  c5Hooks,
  c5Hotspots,
  c5Music,
  c5Row,
  c5Thought,
  easy5,
  flowerPair,
  hasActor,
  lazy5,
  mindOf,
  move5,
  say5,
  swap,
  swapped,
  tickle,
  voiceAt,
  whoKey,
  withC5Actors,
  withC5Casts,
} from '../c5';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { hopTo } from '../moves';

/**
 * Big Ben's square at noon (chapter5-spec.md §2, §6):
 *
 * - C1 `arrive` (the guard's rule) and `refuse` (Mrs Twigg: never again).
 * - C2 to C4 `guardTalk`: Peanut in Mrs Twigg says what he HEARD last
 *   (`c5Heard`), so the guard hears a pigeon, Mr Bellows, the cuckoo or the
 *   silver man; with all three `lesson`s of the real Mrs Twigg he hears a
 *   teacher, and the door opens (`c5In`).
 * - E2 `sniff`: the vine's nose takes Peanut in, and a bump runs up the
 *   tower. It ends with `c5Go(ctx, 'clockroom', 'door', { via: 'vine' })`.
 * - E4 `lastSneeze`: on any arrival with `c5CapsuleOut`. It ends with
 *   `c5Go(ctx, 'canal', 'steps', { via: 'evening' })`.
 *
 * The animated layers show what the flags say after `dress(ctx)`; what a
 * scene shows for a moment is in `stage`.
 */
const on = (s: GameState, k: string) => !!s.getFlag(k);
const P = (x: number, y: number) => ({ x, y });
const box = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x, y: b.y, w: b.w, h: b.h });
const noseHere = (s: GameState) => on(s, 'c5NoseSeen') && !on(s, 'c5Sniffed');
const LESSONS = ['c5Lesson1', 'c5Lesson2', 'c5Lesson3'] as const;
const known = (s: GameState) => LESSONS.filter((k) => on(s, k)).length;

// ---- layers --------------------------------------------------------------------------------

/** What a scene shows for a moment (everything else follows the flags). */
type Prop = 'duster5' | 'cuckoo5' | 'bump5' | 'dust5' | 'dustA' | 'dustB' | 'dustC' | 'leaf5' | 'zzz5';
const stage = { shown: new Set<Prop>(), steveIsGuard: false };
const prop = (id: Prop) => ({ id, visible: () => stage.shown.has(id) });
function show(ctx: ScriptContext, id: Prop, shown: boolean): void {
  if (shown) stage.shown.add(id);
  else stage.shown.delete(id);
  ctx.layerObj(id).setVisible(shown);
}

/** The pigeon who stays (it has lines and sits down for a teacher), and two who only walk about. */
const PIGEON_HOME = P(716, 436);
const ON_COUNTER = P(118, 292);
/** How far Mr Bellows goes down behind it when he pecks like a pigeon (E4). */
const DUCK = 78;
const pigeonAt = (p: Vec2) => ({ x: p.x - 22, y: p.y - PIGEON5.foot });
const LEAVES = [
  { id: 'sway1', x: 492, y: 118, a: -28 },
  { id: 'sway2', x: 700, y: 226, a: 12 },
  { id: 'sway3', x: 500, y: 268, a: 160 },
];
const BIG = 2.4;

const time = (s: GameState): [number, number] => (on(s, 'c5CapsuleOut') ? [12, 5] : on(s, 'c5LeverDone') ? [11, 58] : on(s, 'c5In') ? [11, 50] : [11, 40]);

const LAYERS: LayerDef[] = [
  { id: 'sky5', depth: Layer.BEHIND, w: SQ.w, h: SQ.h, svg: squareSky() },
  { id: 'cloud1', depth: Layer.BEHIND, x: 190, y: 22, ...CLOUD, svg: squareCloud(0) },
  { id: 'cloud2', depth: Layer.BEHIND, x: 800, y: 118, ...CLOUD, svg: squareCloud(1) },
  { id: 'city5', depth: Layer.BEHIND, w: SQ.w, h: SQ.h, svg: squareCity() },
  { id: 'bus5', depth: Layer.BEHIND, x: SQ.w + 20, y: 178, image: 'sq-bus' },
  { id: 'tower5', depth: Layer.BEHIND, ...box(SQ.tower), svg: bigBen() },
  { id: 'hands5', depth: Layer.BEHIND, ...HANDS, svg: (s) => (on(s, 'c5LeverDone') ? openDial(...time(s)) : hands(...time(s))) },
  { id: 'door5', depth: Layer.BEHIND, ...box(SQ.door), svg: (s) => towerDoor(on(s, 'c5In')) },
  ...LEAVES.map(({ id, x, y }): LayerDef => ({ id, depth: Layer.BEHIND, x, y, ...LEAF, svg: looseLeaf() })),
  { ...prop('leaf5'), depth: Layer.BEHIND, ...LEAF, svg: looseLeaf() },
  { id: 'nosevine5', depth: Layer.BEHIND, ...NOSEVINE, svg: noseVine(), visible: noseHere },
  { ...prop('bump5'), depth: Layer.BEHIND, ...BUMP, svg: bump() },
  { id: 'giant5', depth: Layer.BEHIND, ...GIANT, anim: 'sq-giant-awake' },
  { ...prop('zzz5'), depth: Layer.BEHIND, ...ZZZ, svg: zzz() },
  { ...prop('cuckoo5'), depth: Layer.BEHIND, ...CUCKOO, svg: cuckooInHorn() },
  { id: 'speaker5', depth: Layer.BEHIND, ...box(SQ.speaker), svg: speaker() },
  { id: 'stevebox5', depth: Layer.BEHIND, ...STEVE_BOX, svg: steveBox() },
  { id: 'steve5', depth: Layer.BEHIND, ...STEVE, svg: () => steve(stage.steveIsGuard) },
  { id: 'bench5', depth: Layer.BEHIND, ...box(SQ.bench), svg: bench() },
  { id: 'classmates5', depth: Layer.BEHIND, x: SQ.classmates.x, y: SQ.classmates.y, anim: 'sq-class-stand' },
  { id: 'bud5', depth: Layer.BEHIND, ...BUD, anim: 'sq-bud-asleep' },
  { id: 'stall5', depth: Layer.BEHIND, ...box(SQ.stall), svg: peanutStall() },
  // Mr Bellows (feet at 347) stands between his stall and its front.
  { id: 'counter5', depth: 352, ...box(SQ.counter), svg: stallFront() },
  { id: 'nose5', depth: 354, x: SQ.nose.x, y: SQ.nose.y, anim: 'sq-nose', visible: noseHere },
  { id: 'pigeon5', depth: 353, ...pigeonAt(PIGEON_HOME), anim: 'sq-pigeon' },
  { id: 'pigeonA', depth: 353, ...pigeonAt(P(560, 438)), anim: 'sq-pigeon' },
  { id: 'pigeonB', depth: 353, ...pigeonAt(P(196, 384)), anim: 'sq-pigeon' },
  { ...prop('duster5'), depth: 445, ...DUSTER, svg: dusterArt() },
  { ...prop('dust5'), depth: 446, x: SQ.bud.x - GOLDDUST.cx, y: SQ.bud.y - GOLDDUST.cy, anim: 'sq-dust' },
  ...([['dustA', 60, 60], ['dustB', 330, 20], ['dustC', 540, 70]] as Array<[Prop, number, number]>).map(
    ([id, x, y]): LayerDef => ({ ...prop(id), depth: 447, x, y, w: GOLDDUST.w * BIG * 0.8, h: GOLDDUST.h * BIG * 0.8, anim: 'sq-dust' })
  ),
  { id: 'vignette5', depth: Layer.FRONT, w: SQ.w, h: SQ.h, svg: squareVignette() },
];

type Spr = Phaser.GameObjects.Sprite;
const spr = (ctx: ScriptContext, id: string) => ctx.layerObj(id) as Spr;
const play = (ctx: ScriptContext, id: string, key: string) => {
  const o = spr(ctx, id);
  if (o.active) o.play(key, true);
};

/** Turn a layer about a point of it (box coordinates), without moving it. */
function pivot(ctx: ScriptContext, id: string, x: number, y: number): void {
  const o = ctx.layerObj(id);
  const d = o.getData('layer') as LayerDef;
  o.setOrigin(x / o.displayWidth, y / o.displayHeight).setPosition((d.x ?? 0) + x, (d.y ?? 0) + y);
}

/** Every animated layer as the flags say (after a scene, a load, Esc). */
function dress(ctx: ScriptContext): void {
  const s = ctx.state;
  play(ctx, 'giant5', on(s, 'c5Sneezed') ? 'sq-giant-asleep' : 'sq-giant-awake');
  show(ctx, 'zzz5', on(s, 'c5Sneezed'));
  play(ctx, 'bud5', flowerPair(s) ? 'sq-bud-awake' : 'sq-bud-asleep');
  play(ctx, 'classmates5', on(s, 'c5In') ? 'sq-class-sit' : 'sq-class-stand');
  play(ctx, 'nose5', 'sq-nose');
  ctx.layerObj('nose5').setAngle(0);
  play(ctx, 'pigeon5', on(s, 'c5In') && !on(s, 'c5CapsuleOut') ? 'sq-pigeon-sit' : 'sq-pigeon');
  ctx.layerObj('bud5').setAngle(0).setScale(1);
  ctx.layerObj('giant5').setAngle(0);
  spr(ctx, 'pigeon5').setPosition(PIGEON_HOME.x, PIGEON_HOME.y).setFlipX(true).setDepth(PIGEON_HOME.y);
}

/** The layers' pivots, once per entry (`onEnter`, before anything moves). */
function setUp(ctx: ScriptContext): void {
  stage.shown.clear();
  stage.steveIsGuard = false;
  pivot(ctx, 'bud5', BUD_NECK.x, BUD_NECK.y);
  pivot(ctx, 'giant5', GIANT.w / 2, GIANT.h / 2);
  for (const l of LEAVES) {
    pivot(ctx, l.id, 3, 16);
    ctx.layerObj(l.id).setAngle(l.a);
  }
  for (const id of ['pigeon5', 'pigeonA', 'pigeonB']) pivot(ctx, id, 22, PIGEON5.foot);
  pivot(ctx, 'nose5', NOSE_JOINT.x, NOSE_JOINT.y);
  pivot(ctx, 'bump5', BUMP.w / 2, BUMP.h / 2);
  pivot(ctx, 'leaf5', LEAF.w / 2, LEAF.h / 2);
  pivot(ctx, 'duster5', DUSTER.hand.x, DUSTER.hand.y);
  dress(ctx);
}

// ---- small helpers ----------------------------------------------------------------------------

const GUARD = 'benguard';
const TOOT = t('Toot!', 'Töröö!');
const TOOT_Q = t('Toot?', 'Töröö?');
const NO = t('No.', 'Nein.');
/** Where a talker to the guard stands, left of him. */
const BY_GUARD = P(622, 402);
const BY_DOOR = P(607, 364);
/** Kit stands nearer to us, so that her lines aren't over Mrs Twigg's face. */
const KIT_BY_GUARD = P(640, 434);
const KIT_WAITS = P(356, 434);

/** `who` says `line` in `pose` with its talking twin (`ctx.animate`'s `talk`). */
async function sayPosed(ctx: ScriptContext, who: string, pose: string, talk: string, line: string): Promise<void> {
  await ctx.animate(who, pose, { talk });
  try {
    await say5(ctx, who, line);
  } finally {
    if (hasActor(ctx, who)) await ctx.animate(who, null);
  }
}
/** Peanut in Mrs Twigg's body toots: her lips are a trumpet. */
const tootTwigg = (ctx: ScriptContext, line: string) => sayPosed(ctx, TWIGG, 'tootface', 'tootface', line);
/** The real Mrs Twigg gives an order (or Peanut, who has learnt how). */
const order = (ctx: ScriptContext, line: string) => sayPosed(ctx, TWIGG, 'straight', 'straighttalk', line);
const guardSays = (ctx: ScriptContext, line: string) => say5(ctx, GUARD, line);

/** `ctx.face`, for whoever is here and not the active one's business. */
const look = (ctx: ScriptContext, id: string, facing: 'left' | 'right' | 'up' | 'down') => {
  if (hasActor(ctx, id) && ctx.actor(id).x > -100) ctx.face(id, facing);
};
const kitHere = (ctx: ScriptContext) => ctx.state.chars[KIT]?.room === 'square';

/** The pigeon struts from where it is to `to` (a scene's beat). */
async function strut(ctx: ScriptContext, id: string, to: Vec2, ms: number, skippable = true): Promise<void> {
  const o = spr(ctx, id);
  o.setFlipX(to.x < o.x);
  o.play('sq-pigeon-walk', true);
  await ctx.tween(o, { x: to.x, y: to.y, ease: 'Linear' }, ms, { skippable });
  if (!o.active) return;
  o.setDepth(to.y);
}

// ---- C1: never again! --------------------------------------------------------------------------

const RULE = t('Stop. Teachers first. Then the class. No animals.', 'Halt. Zuerst die Lehrer. Dann die Klasse. Keine Tiere.');

/** A leaf flies up into the giant flower's nose: it is that strong. */
async function breathesIn(ctx: ScriptContext, from: Vec2, skippable = true): Promise<void> {
  play(ctx, 'giant5', 'sq-giant-inhale');
  const leaf = ctx.layerObj('leaf5').setPosition(from.x, from.y).setAlpha(1).setScale(1).setAngle(0);
  show(ctx, 'leaf5', true);
  await Promise.all([
    ctx.tween(leaf, { x: SQ.giant.x, y: SQ.giant.y + 8, angle: 620, scale: 0.4, ease: 'Quad.easeIn' }, 1500, { skippable }),
    ctx.tween(ctx.layerObj('giant5'), { angle: 5, yoyo: true, ease: 'Sine.easeInOut' }, 750, { skippable }),
  ]);
  if (leaf.active) show(ctx, 'leaf5', false);
}

/** The class gets off the bus. The guard has only one rule. */
async function arrive(ctx: ScriptContext): Promise<void> {
  await ctx.once('c5Square');
  const bus = ctx.layerObj('bus5').setX(330);
  const spot = C5_PARK.square.player!;
  const walks = ctx.player.x < 200;
  await ctx.roomShown();
  await Promise.all([
    ctx.tween(bus, { x: -200, ease: 'Quad.easeIn' }, 2200),
    walks ? move5(ctx, KIT, spot, 'up') : undefined,
    (async () => {
      await ctx.wait(700);
      for (const id of [PEANUT, TWIGG, KIT]) if (id !== KIT || !walks) look(ctx, id, 'up');
      await breathesIn(ctx, P(470, 330));
    })(),
  ]);
  dress(ctx);
  if (bus.active) bus.setX(SQ.w + 20);
  for (const id of [KIT, PEANUT, TWIGG]) look(ctx, id, 'right');
  await sayPosed(ctx, GUARD, 'attention', 'attentiontalk', RULE);
}

/** Mrs Twigg's answer. From here on the little flower is awake. */
async function refuse(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5Refused');
  look(ctx, KIT, 'right');
  look(ctx, TWIGG, 'up');
  await ctx.wait(900);
  look(ctx, TWIGG, 'left');
  await say5(ctx, TWIGG, t('Up THERE? No. No, no, no. Never again!', 'DA hoch? Nein. Nein, nein, nein. Nie wieder!'), { pose: 'point' });
  await say5(ctx, TWIGG, t('I was on your ELEPHANT, Kit! On his HEAD!', 'Ich war auf deinem ELEFANTEN, Kit! Auf seinem KOPF!'), { pose: 'hanky' });
  await say5(ctx, 'wanda', t('We need a teacher who likes high places.', 'Wir brauchen eine Lehrerin, die hohe Orte mag.'));
  // The bud opens its eyes, and looks at him.
  await ctx.repaint();
  dress(ctx);
  ctx.sfx('pickup');
  await ctx.tween(ctx.layerObj('bud5'), { angle: -14, yoyo: true, ease: 'Sine.easeInOut' }, 420);
  look(ctx, PEANUT, 'right');
  look(ctx, KIT, 'left');
  await say5(ctx, PEANUT, TOOT_Q);
}

// ---- the little flower: tickle and sneeze -----------------------------------------------------------

/** A-a-a… ACHOO! The bud leans back, and gold dust flies over the two. */
c5Hooks.sneeze.square = async (ctx) => {
  const bud = ctx.layerObj('bud5');
  play(ctx, 'bud5', 'sq-bud-inhale');
  await ctx.tween(bud, { angle: -16, scale: 1.12, ease: 'Sine.easeOut' }, 900);
  if (!bud.active) return;
  play(ctx, 'bud5', 'sq-bud-achoo');
  ctx.sfx('toot');
  ctx.shake(260, 0.006);
  if (!engine.skipping) ctx.flash(0xffe08a, 260);
  show(ctx, 'dust5', true);
  spr(ctx, 'dust5').play('sq-dust');
  await ctx.tween(bud, { angle: 20, scale: 1, ease: 'Back.easeOut' }, 180);
  await ctx.wait(520);
  if (!bud.active) return;
  show(ctx, 'dust5', false);
  play(ctx, 'bud5', 'sq-bud-dizzy');
  await ctx.tween(bud, { angle: 0, ease: 'Sine.easeInOut' }, 300);
};

/** Kit tickles the bud; the two at its feet change, or change back. */
c5Hooks.tickle.square = async (ctx, pair) => {
  const k = ctx.actor(KIT);
  look(ctx, KIT, 'right');
  const d = ctx.layerObj('duster5').setPosition(k.x + 14, k.y - 74).setAngle(4);
  show(ctx, 'duster5', true);
  for (let i = 0; i < 3; i++) {
    await ctx.tween(d, { angle: i % 2 ? 4 : 24, ease: 'Sine.easeInOut' }, 200);
    await ctx.tween(ctx.layerObj('bud5'), { angle: i % 2 ? 5 : -6 }, 90);
  }
  show(ctx, 'duster5', false);
  await swap(ctx, pair);
  dress(ctx);
  ctx.sfx('zap');
  await ctx.wait(350);
  if (swapped(ctx.state)) {
    await tootTwigg(ctx, TOOT);
    if (await ctx.once('c5SquareSwap')) await say5(ctx, PEANUT, t('Toot! (An elephant? AGAIN?!)', 'Töröö! (Ein Elefant? SCHON WIEDER?!)'), { pose: 'strict' });
    return;
  }
  await say5(ctx, TWIGG, known(ctx.state) < 3 ? t("I'm back! … Where is my hanky?", 'Ich bin wieder da! … Wo ist mein Taschentuch?') : t("Don't do that again, Kit!", 'Mach das nicht noch einmal, Kit!'));
};

// ---- C2 to C4: what does a teacher say? -----------------------------------------------------------------

/** Peanut's things for the guard, by what he heard last (`c5Heard`). */
type Heard = 'coo' | 'price' | 'cuckoo' | 'statue' | (typeof LESSONS)[number];
const COO = t('Coo!', 'Gurr!');
const PRICE = t('Two peanuts, one pound!', 'Zwei Erdnüsse, ein Pfund!');
const ONE = [t("DON'T RUN!", 'NICHT RENNEN!'), t('SIT DOWN!', 'HINSETZEN!'), t('OPEN YOUR BOOKS AT PAGE SEVEN!', 'ÖFFNET EURE BÜCHER AUF SEITE SIEBEN!')];
const MORE = t('Good! … But a teacher says MORE.', 'Gut! … Aber eine Lehrerin sagt MEHR.');
const HEARD: Record<Heard, [says: string, guard: string]> = {
  coo: [COO, t("No. That's a pigeon.", 'Nein. Das ist eine Taube.')],
  price: [PRICE, t("No. … But that's a good price.", 'Nein. … Aber das ist ein guter Preis.')],
  cuckoo: [t('Cuckoo!', 'Kuckuck!'), t("No. That's a clock.", 'Nein. Das ist eine Uhr.')],
  statue: [C5_LINES.QUIET, t('No. … But very quiet. I like that.', 'Nein. … Aber sehr leise. Das mag ich.')],
  c5Lesson1: [ONE[0], MORE],
  c5Lesson2: [ONE[1], MORE],
  c5Lesson3: [ONE[2], MORE],
};

/** Mrs Twigg's body goes to the guard (Peanut skips). */
async function toGuard(ctx: ScriptContext): Promise<void> {
  const a = ctx.actor(TWIGG);
  const far = Math.hypot(a.x - BY_GUARD.x, a.y - BY_GUARD.y);
  if (far > 30) await move5(ctx, TWIGG, BY_GUARD, 'right', mindOf(ctx.state, TWIGG) === PEANUT ? { pose: 'skip', ms: Math.max(500, far * 6) } : {});
  look(ctx, TWIGG, 'right');
}

/** He says the last thing he heard, and the guard (once he has asked) knows what that was. */
async function sayHeard(ctx: ScriptContext, toGuards = true): Promise<void> {
  const h = ctx.state.getFlag('c5Heard') as Heard | false;
  const [says, guard] = h && HEARD[h] ? HEARD[h] : [t('… Toot?', '… Töröö?'), NO];
  if (h && h.startsWith('c5Lesson')) await order(ctx, says);
  else await say5(ctx, TWIGG, says);
  if (toGuards) await guardSays(ctx, guard);
}

/** A sound of the square that Peanut hears: in Mrs Twigg's body he says it at once, and the guard answers (C3). */
async function hears(ctx: ScriptContext, h: Heard): Promise<void> {
  if (on(ctx.state, 'c5In')) return;
  ctx.setFlag('c5Heard', h);
  if (mindOf(ctx.state, TWIGG) === PEANUT) await sayHeard(ctx, on(ctx.state, 'c5GuardAsked'));
}

const LESSON_TOAST = [
  '',
  t('Peanut knows ONE of three things!', 'Peanut weiß EINE von drei Sachen!'),
  t('Peanut knows TWO of three things!', 'Peanut weiß ZWEI von drei Sachen!'),
  t('Peanut knows all THREE things!', 'Peanut weiß alle DREI Sachen!'),
];

/** C2: the guard asks. */
async function guardAsks(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5GuardAsked');
  ctx.setFlag('c5Heard', 'coo');
  await toGuard(ctx);
  // (Beside Peanut's body, not in front of it.)
  void move5(ctx, KIT, KIT_WAITS, 'right');
  look(ctx, GUARD, 'left');
  await guardSays(ctx, t('Are you a teacher? What does a teacher say?', 'Sind Sie Lehrerin? Was sagt eine Lehrerin?'));
  await tootTwigg(ctx, t('… Toot?', '… Töröö?'));
  await guardSays(ctx, NO);
  await strut(ctx, 'pigeon5', P(660, 432), 1300);
  play(ctx, 'pigeon5', 'sq-pigeon-proud');
  look(ctx, TWIGG, 'down');
  await voiceAt(ctx, 'pigeonvoice', P(660, 502), COO);
  look(ctx, TWIGG, 'right');
  await say5(ctx, TWIGG, COO);
  void strut(ctx, 'pigeon5', PIGEON_HOME, 1700).then(() => ctx.state.currentRoom === 'square' && spr(ctx, 'pigeon5').active && dress(ctx));
  look(ctx, KIT, 'right');
  // (Two bubbles: in one, with the German under it, it covers the faces behind her.)
  await say5(ctx, KIT, t('Peanut says what he HEARS!', 'Peanut sagt, was er HÖRT!'));
  await say5(ctx, KIT, t("He needs a teacher's words!", 'Er braucht die Wörter einer Lehrerin!'));
  if (known(ctx.state)) ctx.toast(LESSON_TOAST[known(ctx.state)]);
}

/** C4: all three at once. The guard went to school, too. */
async function teacherLesson(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5In');
  await toGuard(ctx);
  look(ctx, GUARD, 'left');
  await ctx.animate(TWIGG, 'straight', { talk: 'straighttalk' });
  await ctx.wait(1200);
  await say5(ctx, TWIGG, t("DON'T RUN! SIT DOWN! OPEN YOUR BOOKS AT PAGE SEVEN!", 'NICHT RENNEN! HINSETZEN! ÖFFNET EURE BÜCHER AUF SEITE SIEBEN!'));
  await ctx.animate(GUARD, 'attention', { talk: 'attentiontalk' });
  ctx.shake(200, 0.004);
  ctx.sfx('step');
  // The class sits and reads, the pigeon sits, and the little flower thinks it is bedtime.
  dress(ctx);
  await ctx.wait(1400);
  await guardSays(ctx, t('Yes, Miss! Sorry, Miss!', 'Ja, Frau Lehrerin! Entschuldigung, Frau Lehrerin!'));
  await ctx.repaint();
  dress(ctx);
  ctx.sfx('open');
  await ctx.wait(900);
  await ctx.animate(TWIGG, null);
  look(ctx, PEANUT, 'right');
  await ctx.animate(PEANUT, 'strict', { talk: 'stricttalk' });
  await guardSays(ctx, t('But the elephant waits here. He looks… very strict.', 'Aber der Elefant wartet hier. Er sieht … sehr streng aus.'));
  await ctx.animate(PEANUT, null);
  await ctx.animate(GUARD, null);
  giveTurn(ctx, 'c5In');
}
c5Hooks.turns.c5In = (ctx) => c5AskHelper(ctx, 'wanda');

/** Whoever talks to the guard (or tries his door). */
async function guardTalk(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  const open = on(s, 'c5In');
  look(ctx, GUARD, 'left');
  switch (whoKey(s, s.activeChar)) {
    case 'peanut@twigg':
      if (open) return guardSays(ctx, t("Please go up, Miss! I don't run, Miss!", 'Bitte gehen Sie hoch, Frau Lehrerin! Ich renne nicht, Frau Lehrerin!'));
      if (known(s) >= 3) return teacherLesson(ctx);
      if (!on(s, 'c5GuardAsked')) return guardAsks(ctx);
      await toGuard(ctx);
      await guardSays(ctx, t('What does a teacher say?', 'Was sagt eine Lehrerin?'));
      await sayHeard(ctx);
      return easy5(ctx);
    case 'twigg':
      if (!on(s, 'c5Refused')) return refuse(ctx);
      await guardSays(ctx, t('After you, Miss.', 'Nach Ihnen, Frau Lehrerin.'));
      return say5(ctx, TWIGG, t('No. It is very nice down HERE.', 'Nein. Es ist sehr schön hier UNTEN.'));
    case 'twigg@peanut':
      await say5(ctx, PEANUT, t('Toot! (Young man! I am a TEACHER!)', 'Töröö! (Junger Mann! Ich bin LEHRERIN!)'), { pose: 'strict' });
      return guardSays(ctx, t('No animals. … Is he angry with me?', 'Keine Tiere. … Ist er böse auf mich?'));
    case 'peanut':
      await guardSays(ctx, t('No animals.', 'Keine Tiere.'));
      return say5(ctx, PEANUT, on(s, 'c5LeverDone') ? t('Toot! (But my friends are up there!)', 'Töröö! (Aber meine Freunde sind da oben!)') : t("Toot? (Animals? Where? I'm Peanut!)", 'Töröö? (Tiere? Wo? Ich bin Peanut!)'));
    default:
      if (open) return guardSays(ctx, t("Go up, please. And don't run!", 'Geht bitte hoch. Und nicht rennen!'));
      if (!on(s, 'c5Refused')) {
        await guardSays(ctx, RULE);
        return c5AskHelper(ctx, 'wanda');
      }
      await say5(ctx, KIT, t("I'm a teacher!", 'Ich bin Lehrerin!'));
      await guardSays(ctx, t('Ha ha!', 'Ha ha!'));
      await say5(ctx, KIT, t("He laughs. I'm not a teacher.", 'Er lacht. Ich bin keine Lehrerin.'));
      return easy5(ctx);
  }
}

// ---- the three lessons ---------------------------------------------------------------------------------

/**
 * One of the three teacher's sentences: `before` is Kit's (or Wanda's) little
 * crime, `after` what everybody does then. Peanut listens. Only the real Mrs
 * Twigg can say them: in Peanut she only toots.
 */
async function lesson(ctx: ScriptContext, n: 1 | 2 | 3, before: () => Promise<void>, after: () => Promise<void>): Promise<void> {
  const s = ctx.state;
  const key = LESSONS[n - 1];
  const counts = !swapped(s) && !on(s, key);
  const real = !swapped(s);
  if (counts) ctx.setFlag(key);
  if (real) ctx.setFlag('c5Heard', key);
  await before();
  if (!real) {
    look(ctx, PEANUT, 'left');
    await say5(ctx, PEANUT, [t("Toot! (DON'T RUN!)", 'Töröö! (NICHT RENNEN!)'), t('Toot! (SIT DOWN!)', 'Töröö! (HINSETZEN!)'), t('Toot! (Page SEVEN!)', 'Töröö! (Seite SIEBEN!)')][n - 1], { pose: 'strict' });
    await say5(ctx, 'wanda', t('She needs her own mouth for that!', 'Dafür braucht sie ihren eigenen Mund!'));
    await after();
    return easy5(ctx);
  }
  look(ctx, TWIGG, ctx.actor(KIT).x < ctx.actor(TWIGG).x ? 'left' : 'right');
  await order(ctx, ONE[n - 1]);
  ctx.shake(160, 0.003);
  await after();
  if (!counts) return;
  look(ctx, PEANUT, 'right');
  if (on(s, 'c5GuardAsked')) {
    ctx.sfx('win');
    ctx.toast(LESSON_TOAST[known(s)]);
  }
  await say5(ctx, PEANUT, known(s) < 3 ? t('Toot! (Ooh! I can say that, too!)', 'Töröö! (Oh! Das kann ich auch sagen!)') : t("Toot! (I'm a teacher now!)", 'Töröö! (Jetzt bin ich Lehrer!)'));
}

/** Lesson 1: Kit and her classmates run. */
const letsRun = (ctx: ScriptContext) =>
  lesson(
    ctx,
    1,
    async () => {
      await say5(ctx, KIT, t("Let's run!", 'Lasst uns rennen!'));
      play(ctx, 'classmates5', 'sq-class-run');
      await voiceAt(ctx, 'classvoice', P(262, 372), t('HOORAY!', 'HURRA!'));
    },
    async () => dress(ctx)
  );

/** Lesson 2: Wanda stands on the bench. */
const onTheBench = (ctx: ScriptContext) => {
  const home = C5_WANDA.square;
  return lesson(
    ctx,
    2,
    async () => {
      await say5(ctx, KIT, t('Up, Wanda!', 'Hoch, Wanda!'));
      await move5(ctx, 'wanda', P(386, 366), 'right');
      await hopTo(ctx, 'wanda', P(400, 329), 380, 34, 'right');
      ctx.sfx('step');
      await say5(ctx, 'wanda', t('I can see my house!', 'Ich kann mein Haus sehen!'));
    },
    async () => {
      await hopTo(ctx, 'wanda', P(386, 366), 380, 26, 'left');
      void move5(ctx, 'wanda', home, 'right');
      await ctx.wait(300);
    }
  );
};

/** Lesson 3: Mrs Twigg loves this question. */
const whatPage = (ctx: ScriptContext) =>
  lesson(
    ctx,
    3,
    async () => {
      // At the front, beside her: the line is under everybody's faces, not over them.
      const x = ctx.actor(TWIGG).x;
      await move5(ctx, KIT, x > 440 ? P(x - 84, 438) : P(x + 90, 440), x > 440 ? 'right' : 'left');
      await say5(ctx, KIT, t('What page, please?', 'Welche Seite, bitte?'));
    },
    async () => {
      if (swapped(ctx.state)) return;
      play(ctx, 'classmates5', 'sq-class-sit');
      await ctx.wait(1200);
      dress(ctx);
    }
  );

/** Kit talks to Mrs Twigg's body. */
async function kitToTwigg(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (!on(s, 'c5Refused')) return refuse(ctx);
  const asked = on(s, 'c5GuardAsked') && !on(s, 'c5In');
  if (asked && known(s) < 3) return whatPage(ctx);
  if (swapped(s)) return c5Row(s)?.who === TWIGG ? tootTwigg(ctx, c5Thought(s, TWIGG)) : tootTwigg(ctx, TOOT);
  if (asked) return say5(ctx, TWIGG, t('You know ALL my words now, Kit!', 'Jetzt kennst du ALLE meine Wörter, Kit!'));
  await say5(ctx, TWIGG, t('I like the floor, Kit. The floor is my friend.', 'Ich mag den Boden, Kit. Der Boden ist mein Freund.'));
  await easy5(ctx);
}

// ---- up the tower (D1) ------------------------------------------------------------------------------------

/** Through the door: Kit and the teacher who likes high places. Mrs Twigg's mind stays, in Peanut. */
async function upTheTower(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (!on(s, 'c5In')) return guardTalk(ctx);
  void ctx.animate(GUARD, 'attention');
  const go = async (id: string, after: number, pose?: string) => {
    if (!hasActor(ctx, id) || ctx.actor(id).x < -100) return;
    await ctx.wait(after);
    await move5(ctx, id, BY_DOOR, 'up', pose ? { pose, ms: Math.max(400, Math.hypot(ctx.actor(id).x - BY_DOOR.x, ctx.actor(id).y - BY_DOOR.y) * 6) } : {});
    if (hasActor(ctx, id)) await ctx.tween(ctx.actor(id).sprite, { alpha: 0 }, 220);
  };
  await Promise.all([go(TWIGG, 0, mindOf(s, TWIGG) === PEANUT ? 'skip' : undefined), go(KIT, s.activeChar === KIT ? 0 : 500), go('wanda', 700)]);
  await c5Go(ctx, 'clockroom', 'door', { who: [TWIGG] });
}

// ---- E2: Sniff! ----------------------------------------------------------------------------------------------

/** The vine's nose takes Peanut in, and he runs up the tower as a bump. */
async function sniff(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5Sniffed');
  const nose = ctx.layerObj('nose5'); // (it turns about its joint with the vine, see `setUp`)
  const p = ctx.actor(PEANUT);
  look(ctx, PEANUT, 'up');
  play(ctx, 'nose5', 'sq-nose-sniff');
  for (const angle of [-7, -3, -11]) {
    await ctx.tween(nose, { angle, ease: 'Sine.easeInOut' }, 480);
    ctx.sfx('step');
  }
  await ctx.wait(300);
  if (!nose.active) return;
  // SNIIIFF! (His actor's size follows his feet: a picture of him flies.)
  const tip = P(SQ.noseTip.x, SQ.noseTip.y + 8);
  const fly = ctx.scene.add.image(p.x, p.y, p.sprite.texture.key, p.sprite.frame.name).setOrigin(p.sprite.originX, p.sprite.originY).setScale(p.sprite.scaleX, p.sprite.scaleY).setFlipX(p.sprite.flipX).setDepth(500);
  p.sprite.setAlpha(0);
  ctx.sfx('zap');
  await ctx.tween(fly, { x: tip.x, y: tip.y, scaleX: 0.12, scaleY: 0.3, angle: 200, ease: 'Quad.easeIn' }, 520);
  fly.destroy();
  play(ctx, 'nose5', 'sq-nose-gulp');
  await ctx.wait(350);
  play(ctx, 'nose5', 'sq-nose-full');
  ctx.sfx('toot');
  ctx.place(PEANUT, SQ.noseTip.x + 18, SQ.noseTip.y + 40);
  await say5(ctx, PEANUT, t('Toooooot! (Wheeeee!)', 'Törööööö! (Huiiiiii!)'));
  look(ctx, GUARD, 'left');
  await guardSays(ctx, t("I can't see an elephant. No, no.", 'Ich sehe keinen Elefanten. Nein, nein.'));
  // The bump, all the way up, past the clock.
  void ctx.tween(nose, { angle: 0, ease: 'Back.easeOut' }, 500);
  const b = ctx.layerObj('bump5').setPosition(NOSE_VINE[0][0], NOSE_VINE[0][1]);
  show(ctx, 'bump5', true);
  play(ctx, 'nose5', 'sq-nose');
  const len = NOSE_VINE.slice(1).map((q, i) => Math.hypot(q[0] - NOSE_VINE[i][0], q[1] - NOSE_VINE[i][1]));
  const all = len.reduce((a, v) => a + v, 0);
  let turn = Math.atan2(NOSE_VINE[1][1] - NOSE_VINE[0][1], NOSE_VINE[1][0] - NOSE_VINE[0][0]) * (180 / Math.PI);
  b.setAngle(turn);
  for (let i = 1; i < NOSE_VINE.length; i++) {
    const [q, r] = [NOSE_VINE[i], NOSE_VINE[Math.min(i + 1, NOSE_VINE.length - 1)]];
    const next = i + 1 < NOSE_VINE.length ? Math.atan2(r[1] - q[1], r[0] - q[0]) * (180 / Math.PI) : turn;
    // The short way round.
    turn += ((next - turn + 540) % 360) - 180;
    if (i % 2) ctx.sfx('step');
    await ctx.tween(b, { x: q[0], y: q[1], angle: turn, ease: 'Linear' }, (3300 * len[i - 1]) / all);
    if (!b.active) return;
  }
  show(ctx, 'bump5', false);
  ctx.sfx('open');
  await ctx.tween(ctx.layerObj('giant5'), { angle: 8, yoyo: true, repeat: 1 }, 160);
  await c5Go(ctx, 'clockroom', 'door', { via: 'vine', who: [PEANUT] });
}

// ---- E4: the last sneeze -----------------------------------------------------------------------------------------

/** Gold dust all over the square. */
async function bigSneeze(ctx: ScriptContext): Promise<void> {
  play(ctx, 'giant5', 'sq-giant-achoo');
  ctx.sfx('thunder');
  ctx.shake(700, 0.014);
  if (!engine.skipping) ctx.flash(0xffd94a, 420);
  const dust: Prop[] = ['dustB', 'dustC', 'dustA'];
  await ctx.tween(ctx.layerObj('giant5'), { angle: 14, yoyo: true, ease: 'Back.easeOut' }, 200);
  for (const id of dust) {
    show(ctx, id, true);
    spr(ctx, id).setAlpha(1).play('sq-dust');
    await ctx.wait(160);
  }
}
async function dustOff(ctx: ScriptContext): Promise<void> {
  await Promise.all((['dustA', 'dustB', 'dustC'] as Prop[]).map((id) => ctx.tween(ctx.layerObj(id), { alpha: 0 }, 500)));
  for (const id of ['dustA', 'dustB', 'dustC'] as Prop[]) show(ctx, id, false);
  // Nobody's face stays in an ACHOO.
  if (ctx.layerObj('giant5').active) play(ctx, 'giant5', 'sq-giant-awake');
}

/** Four of them change minds at once: two you can see, and two you can't. Then the flower sleeps. */
async function lastSneeze(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5Sneezed');
  const crowd = [KIT, PEANUT, TWIGG, DAD, 'wanda'];
  const all = (f: 'left' | 'right' | 'up' | 'down') => crowd.forEach((id) => look(ctx, id, f));
  play(ctx, 'giant5', 'sq-giant-awake');
  await ctx.roomShown();
  if (hasActor(ctx, KIT) && ctx.actor(KIT).x > 560) await move5(ctx, KIT, C5_PARK.square.player!, 'up');
  all('up');
  await ctx.wait(500);
  await breathesIn(ctx, P(560, 330));
  await bigSneeze(ctx);
  // Who is who? The pigeon sells, Mr Bellows pecks.
  const pigeon = spr(ctx, 'pigeon5').setPosition(ON_COUNTER.x, ON_COUNTER.y).setDepth(353).setFlipX(false);
  pigeon.play('sq-pigeon-proud');
  stage.steveIsGuard = true;
  await Promise.all([ctx.repaint(), ctx.animate(GUARD, 'silver')]);
  await dustOff(ctx);
  all('left');
  const bellows = ctx.actor('bellows');
  const peck = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await ctx.tween(bellows.sprite, { angle: 16, yoyo: true, ease: 'Sine.easeInOut' }, 170);
      ctx.sfx('step');
    }
    if (bellows.sprite.active) bellows.sprite.setAngle(0);
  };
  await peck(2);
  await say5(ctx, 'bellows', t('Coo! Coo!', 'Gurr! Gurr!'));
  // He pecks down there now: only his hair looks over the counter, and the bubble stands over the pigeon alone.
  const foot = bellows.sprite.originY;
  const down = { v: 0 };
  const { width, height } = bellows.sprite.frame;
  const duck = (v: number, ms: number) => ctx.tween(down, { v, ease: 'Sine.easeInOut', onUpdate: () => bellows.sprite.active && bellows.sprite.setOrigin(bellows.sprite.originX, foot - down.v).setCrop(0, 0, width, height * (1 - down.v)) }, ms); // (cut at his feet: the stall's front ends there)
  await duck(DUCK / bellows.sprite.displayHeight, 420);
  void ctx.tween(pigeon, { y: ON_COUNTER.y - 9, yoyo: true, repeat: 3, ease: 'Quad.easeOut' }, 170);
  await voiceAt(ctx, 'pigeonvoice', P(ON_COUNTER.x, ON_COUNTER.y + 88), PRICE);
  if (pigeon.active) pigeon.setPosition(ON_COUNTER.x, ON_COUNTER.y);
  await duck(0, 350);
  if (bellows.sprite.active) bellows.sprite.setOrigin(bellows.sprite.originX, foot).setCrop();
  // The guard and the silver man have changed, too. Nobody can see it.
  all('right');
  await ctx.wait(2400);
  all('up');
  play(ctx, 'giant5', 'sq-giant-inhale');
  await ctx.wait(600);
  await bigSneeze(ctx);
  stage.steveIsGuard = false;
  if (pigeon.active) pigeon.play('sq-pigeon-fly');
  await Promise.all([ctx.repaint(), ctx.animate(GUARD, null), dustOff(ctx), ctx.tween(pigeon, { x: PIGEON_HOME.x, y: PIGEON_HOME.y, ease: 'Sine.easeInOut' }, 1100)]);
  play(ctx, 'pigeon5', 'sq-pigeon');
  look(ctx, GUARD, 'down');
  await guardSays(ctx, t('… I was silver.', '… Ich war silbern.'));
  all('up');
  dress(ctx);
  await ctx.wait(2200);
  await c5Go(ctx, 'canal', 'steps', { via: 'evening' });
}

// ---- the others of the square ---------------------------------------------------------------------------------------

/** Mr Bellows calls (C3, and as often as you like). */
async function bellowsCalls(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  await say5(ctx, 'bellows', PRICE);
  if (mindOf(s, TWIGG) === PEANUT && !on(s, 'c5In')) return hears(ctx, 'price');
  await hears(ctx, 'price');
  await activeSays5(ctx, BUYS[whoKey(s, s.activeChar)] ?? TOOT);
}
const BUYS: Partial<Record<string, string>> = {
  player: t("No, thank you. I haven't got a pound.", 'Nein, danke. Ich habe kein Pfund.'),
  twigg: t('One pound for TWO? That is a bad price!', 'Ein Pfund für ZWEI? Das ist ein schlechter Preis!'),
  peanut: t('Toot! (Two? I want ALL of them!)', 'Töröö! (Zwei? Ich will ALLE!)'),
  'twigg@peanut': t('Toot. (Mmm. … No! I am a teacher. Teachers eat lunch.)', 'Töröö. (Mmm. … Nein! Ich bin Lehrerin. Lehrer essen Mittagessen.)'),
  'peanut@twigg': TOOT,
};

/** The cuckoo has got a new job. */
async function cuckooCalls(ctx: ScriptContext): Promise<void> {
  const o = ctx.layerObj('cuckoo5').setPosition(CUCKOO.x + 30, CUCKOO.y);
  show(ctx, 'cuckoo5', true);
  ctx.sfx('open');
  await ctx.tween(o, { x: CUCKOO.x, ease: 'Back.easeOut' }, 260);
  const first = await ctx.once('c5CuckooJob');
  await voiceAt(ctx, 'cuckoo', P(CUCKOO.x + 26, CUCKOO.y + 122), first ? t("CUCKOO! I'm working at Big Ben now! You're LATE!", 'KUCKUCK! Ich arbeite jetzt beim Big Ben! Ihr seid SPÄT dran!') : t('CUCKOO! Late! Late!', 'KUCKUCK! Spät! Spät!'));
  await ctx.tween(o, { x: CUCKOO.x + 30, ease: 'Back.easeIn' }, 220);
  if (o.active) show(ctx, 'cuckoo5', false);
  await hears(ctx, 'cuckoo');
}

/** Steve is at work: he says nothing. Very well. */
async function steveTalk(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  await activeSays5(ctx, STEVE_HI[whoKey(s, s.activeChar)] ?? TOOT);
  await ctx.wait(500);
  await voiceAt(ctx, 'statue', P(STEVE_AT.x, STEVE_AT.head + 122), C5_LINES.QUIET);
  await hears(ctx, 'statue');
}
const STEVE_HI: Partial<Record<string, string>> = {
  player: t('Hello, Steve! Are you the statue of a guard?', 'Hallo, Steve! Bist du die Statue eines Wächters?'),
  twigg: t('Good morning! … What a quiet man. Very good!', 'Guten Morgen! … Was für ein leiser Mann. Sehr gut!'),
  peanut: t('Toot? (Hello? Are you asleep?)', 'Töröö? (Hallo? Schläfst du?)'),
  'twigg@peanut': t('Toot! (Look at him, class! THAT is quiet!)', 'Töröö! (Seht ihn euch an, Kinder! DAS ist leise!)'),
};

/** The pigeon knows one word. */
async function pigeonTalk(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  await activeSays5(ctx, PIGEON_HI[whoKey(s, s.activeChar)] ?? TOOT);
  play(ctx, 'pigeon5', 'sq-pigeon-proud');
  await voiceAt(ctx, 'pigeonvoice', P(PIGEON_HOME.x + 8, PIGEON_HOME.y + 80), on(s, 'c5In') ? t('Coo… (quietly)', 'Gurr … (leise)') : COO);
  dress(ctx);
  await hears(ctx, 'coo');
}
const PIGEON_HI: Partial<Record<string, string>> = {
  player: t('Hello, pigeon!', 'Hallo, Taube!'),
  twigg: t("Don't walk on my shoes, please.", 'Lauf bitte nicht über meine Schuhe.'),
  peanut: t('Toot! (Hello, small grey friend!)', 'Töröö! (Hallo, kleiner grauer Freund!)'),
  'twigg@peanut': t('Toot! (Stand up straight!)', 'Töröö! (Steh gerade!)'),
};

// ---- hotspots -------------------------------------------------------------------------------------------------------------

const OWN: HotspotDef[] = [
  { id: 'clock5', name: t('Big Ben', 'Big Ben'), rect: { x: 504, y: 0, w: 206, h: 206 } },
  { id: 'giantflower5', name: t('giant flower', 'Riesenblume'), rect: { x: SQ.giant.x - 92, y: 0, w: 184, h: 186 } },
  { id: 'stall5', name: t('peanut stall', 'Erdnussstand'), rect: { x: 4, y: 108, w: 178, h: 250 }, walkTo: P(184, 384), facing: 'left' },
  { id: 'classmates5', name: t('classmates', 'Klassenkameraden'), rect: { x: 184, y: 254, w: 158, h: 108 }, walkTo: P(392, 398), facing: 'left', defaultVerb: 'talkto' },
  { id: 'bench', name: t('bench', 'Bank'), rect: { x: 366, y: 284, w: 104, h: 74 }, walkTo: P(440, 382), facing: 'up' },
  {
    id: 'gate',
    name: t('tower door', 'Turmtür'),
    rect: { x: 562, y: 200, w: 90, h: 148 },
    get walkTo() {
      return on(engine.state, 'c5In') ? undefined : P(607, 372);
    },
    facing: 'up',
    defaultVerb: 'open',
  },
  { id: 'flower5', name: t('flower', 'Blume'), rect: { x: 488, y: 226, w: 86, h: 116 }, walkTo: P(476, 374), facing: 'right' },
  { id: 'vinenose', name: t('little nose', 'kleine Nase'), rect: { x: 744, y: 268, w: 116, h: 92 }, walkTo: P(770, 402), facing: 'up', visible: noseHere, defaultVerb: 'use' },
  { id: 'speaker5', name: t('loudspeaker', 'Lautsprecher'), rect: { x: 308, y: 112, w: 80, h: 142 }, walkTo: P(394, 390), facing: 'left' },
  { id: 'statue5', name: t('silver man', 'Silbermann'), rect: { x: 866, y: 182, w: 76, h: 176 }, walkTo: P(866, 386), facing: 'right', defaultVerb: 'talkto' },
  { id: 'pigeon5', name: t('pigeon', 'Taube'), rect: { x: PIGEON_HOME.x - 26, y: PIGEON_HOME.y - 38, w: 50, h: 44 }, walkTo: P(660, 434), facing: 'right' },
  { id: 'bellows5', name: t('Mr Bellows', 'Herr Bellows'), actor: 'bellows', walkTo: P(184, 384), facing: 'left', defaultVerb: 'talkto' },
  {
    id: 'guard',
    name: t('guard', 'Wächter'),
    actor: GUARD,
    /** Peanut in Mrs Twigg doesn't walk to him: he skips (`toGuard`). */
    get walkTo() {
      const who = whoKey(engine.state, engine.state.activeChar);
      return who === 'peanut@twigg' ? undefined : who === KIT ? KIT_BY_GUARD : BY_GUARD;
    },
    facing: 'right',
    defaultVerb: 'talkto',
  },
];

const say = (id: string, line: string) => (ctx: ScriptContext) => say5(ctx, id, line);
/** Kit's hand: the flower isn't impressed. */
const HAND = t("My hand doesn't tickle. The duster tickles!", 'Meine Hand kitzelt nicht. Der Staubwedel kitzelt!');
const NOT_ME = t("It doesn't like MY smell.", 'Sie mag MEINEN Geruch nicht.');
const HIGH = t("It's too high!", 'Das ist zu hoch oben!');
const byState = (f: (s: GameState) => string) => (ctx: ScriptContext) => activeSays5(ctx, f(ctx.state));
const clockLook = (s: GameState) => (on(s, 'c5In') ? t("Big Ben! It's eleven fifty. Ten more minutes!", 'Big Ben! Es ist elf Uhr fünfzig. Noch zehn Minuten!') : t("Big Ben! It's eleven forty.", 'Big Ben! Es ist elf Uhr vierzig.'));
const door = (line: string): C5Reactions => ({ lookat: line, use: upTheTower, open: upTheTower, talkto: guardTalk, push: guardTalk, pull: guardTalk, close: guardTalk });
/** Kit's ticket, for the guard or at his door. */
const showTicket = (ctx: ScriptContext) => guardSays(ctx, on(ctx.state, 'c5In') ? t('Thank you. Up, please!', 'Danke. Bitte nach oben!') : t('A good ticket. But a teacher goes first.', 'Eine gute Karte. Aber eine Lehrerin geht zuerst.'));
const guardRow = (line: string): C5Reactions => ({ lookat: line, talkto: guardTalk, use: guardTalk });

/** Peanut in Mrs Twigg has no words, but he can copy what he sees and hears. */
const BONG = t('… Bong?', '… Bong?');
const ACHOO = t('A-a-a… TOOT!', 'Ha-a-a … TÖRÖÖ!');
const TOOTS = t('Toot toot TOOT!', 'Töröö töröö TÖRÖÖ!');

const DONT_PUSH_HIM = t("He's working. Don't push!", 'Er arbeitet. Nicht schubsen!');
const MY_FRIENDS = t("They're my friends. I don't push them.", 'Das sind meine Freunde. Ich schubse sie nicht.');
const NO_FALL = t("He doesn't fall. He's very good at this.", 'Er fällt nicht um. Er kann das sehr gut.');
const SHOO = t("Shoo! … It doesn't go. It lives here.", 'Husch! … Sie geht nicht weg. Sie wohnt hier.');
const SO_SMALL = t("I don't push him. He's so small!", 'Ich schubse ihn nicht. Er ist so klein!');
const PUSHES_BACK = t('No. She pushes back.', 'Nein. Sie schubst zurück.');
const NO_MOVE = byState((s) => (swapped(s) ? t("Come on, Peanut! … He's heavy now.", 'Komm, Peanut! … Er ist jetzt schwer.') : t("Teachers don't move. They say: MOVE!", 'Lehrer bewegen sich nicht. Sie sagen: BEWEGUNG!')));

/** The class answers `line`; once they read (`c5In`), everybody gets the same answer. */
const classSays = (ctx: ScriptContext, line: string) => (on(ctx.state, 'c5In') ? voiceAt(ctx, 'classvoice', P(262, 390), t("Shhh! We're reading!", 'Pssst! Wir lesen!')) : voiceAt(ctx, 'classvoice', P(262, 372), line));
const kitToClass = (ctx: ScriptContext) => (on(ctx.state, 'c5Refused') && !on(ctx.state, 'c5In') ? letsRun(ctx) : classSays(ctx, t('Can we go up? Please? Please?', 'Dürfen wir hoch? Bitte? Bitte?')));
const peanutToClass = async (ctx: ScriptContext) => {
  await say5(ctx, PEANUT, t('Toot! (Hello, friends!)', 'Töröö! (Hallo, Freunde!)'));
  await classSays(ctx, t('Aww! Hello, Peanut!', 'Ooh! Hallo, Peanut!'));
};
/** The pointer goes to the tower with Kit. */
const pointerToTwigg = async (ctx: ScriptContext) => {
  if (!swapped(ctx.state)) return say5(ctx, TWIGG, t('Later, Kit. You hold it. HIGH places need both my hands!', 'Später, Kit. Halt du ihn. An HOHEN Orten brauche ich beide Hände!'));
  await tootTwigg(ctx, TOOTS);
  await say5(ctx, KIT, t("No, Peanut. It isn't a trunk.", 'Nein, Peanut. Das ist kein Rüssel.'));
};

const TABLE: C5Table = {
  clock5: {
    player: { lookat: byState(clockLook), talkto: t('Hello, Ben! … He only says BONG.', 'Hallo, Ben! … Er sagt nur BONG.'), use: HIGH, pickup: t("Pick up Big Ben? It isn't my bag.", 'Big Ben mitnehmen? Er ist doch nicht meine Tasche.') },
    twigg: { lookat: t('A clock! I love clocks. From DOWN here.', 'Eine Uhr! Ich liebe Uhren. Von hier UNTEN.'), talkto: t("You're never late. Very good!", 'Du bist nie zu spät. Sehr gut!'), use: t('Up there? Never again!', 'Da hoch? Nie wieder!'), push: t('Nobody pushes Big Ben. Nobody!', 'Niemand schubst Big Ben. Niemand!') },
    peanut: { lookat: t('Toot! (A very, very big watch!)', 'Töröö! (Eine sehr, sehr große Armbanduhr!)'), talkto: t("Toot! (Bong! … It doesn't answer.)", 'Töröö! (Bong! … Sie antwortet nicht.)') },
    'twigg@peanut': { lookat: t('Toot. (Late. We are ALL late.)', 'Töröö. (Spät. Wir sind ALLE spät dran.)'), talkto: t('Toot! (Good morning, Ben!)', 'Töröö! (Guten Morgen, Ben!)') },
    'peanut@twigg': { lookat: BONG, talkto: BONG },
  },
  giantflower5: {
    player: {
      lookat: byState((s) => (on(s, 'c5In') ? t('The big flower. It breathes in… and in… and IN.', 'Die große Blume. Sie atmet ein … und ein … und EIN.') : t('A GIANT flower on Big Ben! When it sneezes, all of London is mixed up!', 'Eine RIESENBLUME am Big Ben! Wenn sie niest, ist ganz London vertauscht!'))),
      talkto: t("Please don't sneeze! … Please?", 'Bitte nicht niesen! … Bitte?'),
      use: HIGH,
      pickup: t('Pick it? With a ladder? From HERE?', 'Pflücken? Mit einer Leiter? Von HIER?'),
      pull: HIGH,
      push: HIGH,
      onItem: { use: { duster: t('Too high! And one flower is enough.', 'Zu hoch! Und eine Blume ist genug.'), pointer5: t("The pointer is long. But it isn't THAT long.", 'Der Zeigestock ist lang. Aber nicht SO lang.') } },
    },
    twigg: { lookat: t('A flower on a clock. Is that YOUR idea, Kit Plum?', 'Eine Blume auf einer Uhr. Ist das DEINE Idee, Kit Plum?'), talkto: t('Hands on the table! No sneezing!', 'Hände auf den Tisch! Nicht niesen!'), use: t('It is up THERE. I am down HERE. Good.', 'Sie ist da OBEN. Ich bin hier UNTEN. Gut.') },
    peanut: { lookat: t('Toot! (Its nose is as big as me!)', 'Töröö! (Ihre Nase ist so groß wie ich!)'), talkto: t('Toot! (Hello, big nose!)', 'Töröö! (Hallo, große Nase!)') },
    'twigg@peanut': { lookat: t('Toot! (That flower needs a hanky!)', 'Töröö! (Diese Blume braucht ein Taschentuch!)'), talkto: t('Toot! (You are Kit Plum\'s flower. I know it!)', 'Töröö! (Du bist Kit Plums Blume. Ich weiß es!)') },
    'peanut@twigg': { lookat: ACHOO, talkto: ACHOO },
  },
  stall5: {
    player: { lookat: t('Two peanuts, one pound?! On Crumpet Street I get a big bag!', 'Zwei Erdnüsse, ein Pfund?! In der Crumpet Street bekomme ich eine große Tüte!'), talkto: bellowsCalls, use: bellowsCalls, pickup: say('bellows', t('Hands off! First you pay.', 'Finger weg! Erst wird bezahlt.')), push: DONT_PUSH_HIM, pull: DONT_PUSH_HIM },
    twigg: { lookat: t('Peanuts before lunch? No, no.', 'Erdnüsse vor dem Mittagessen? Nein, nein.'), talkto: bellowsCalls, use: bellowsCalls, pickup: t("I don't take. I ASK. Then I pay.", 'Ich nehme nicht einfach. Ich FRAGE. Dann bezahle ich.') },
    peanut: { lookat: t('Toot! (Peanuts! The word is MY name!)', 'Töröö! (Peanuts! Das Wort ist MEIN Name!)'), talkto: bellowsCalls, use: bellowsCalls, pickup: t("Toot! (The stall is too high. That's not nice.)", 'Töröö! (Der Stand ist zu hoch. Das ist nicht nett.)') },
    'twigg@peanut': { lookat: t('Toot? (Why do they smell SO good today?)', 'Töröö? (Warum riechen die heute SO gut?)'), talkto: bellowsCalls, use: bellowsCalls },
    'peanut@twigg': { lookat: TOOTS, talkto: bellowsCalls, use: bellowsCalls, pickup: bellowsCalls },
  },
  bellows5: {
    player: { lookat: t('Mr Bellows. New place, big hair, small bags.', 'Herr Bellows. Neuer Ort, große Haare, kleine Tüten.'), talkto: bellowsCalls, use: bellowsCalls, push: DONT_PUSH_HIM, pull: DONT_PUSH_HIM },
    twigg: { lookat: t('He sings on your roof. VERY loud.', 'Er singt auf eurem Dach. SEHR laut.'), talkto: bellowsCalls, push: t('He is a big man. And I like his songs. A little.', 'Er ist ein großer Mann. Und ich mag seine Lieder. Ein bisschen.') },
    peanut: { lookat: t('Toot! (The peanut man! My favourite!)', 'Töröö! (Der Erdnussmann! Mein Liebling!)'), talkto: bellowsCalls },
    'twigg@peanut': { lookat: t('Toot. (This man needs a hairbrush.)', 'Töröö. (Dieser Mann braucht eine Haarbürste.)'), talkto: bellowsCalls },
    'peanut@twigg': { lookat: TOOTS, talkto: bellowsCalls },
  },
  classmates5: {
    player: {
      lookat: byState((s) => (on(s, 'c5In') ? t('Page seven. ALL of them. Peanut is a good teacher!', 'Seite sieben. ALLE. Peanut ist ein guter Lehrer!') : t("My classmates. They're waiting. They don't like waiting.", 'Meine Klassenkameraden. Sie warten. Sie warten nicht gern.'))),
      talkto: kitToClass,
      use: kitToClass,
      push: MY_FRIENDS,
      pull: MY_FRIENDS,
    },
    twigg: {
      push: t("We don't push. We stand in a LINE.", 'Wir schubsen nicht. Wir stehen in einer REIHE.'),
      lookat: t('One, two, three, four, five… Good. All here.', 'Eins, zwei, drei, vier, fünf … Gut. Alle da.'),
      talkto: async (ctx) => {
        await say5(ctx, TWIGG, t('Good morning, class!', 'Guten Morgen, Klasse!'));
        await classSays(ctx, t('Good morning, Mrs Twigg!', 'Guten Morgen, Frau Twigg!'));
      },
    },
    peanut: {
      lookat: t('Toot! (So many ties! And I have got no tie.)', 'Töröö! (So viele Krawatten! Und ich habe keine Krawatte.)'),
      talkto: peanutToClass,
      use: peanutToClass,
    },
    'twigg@peanut': {
      lookat: byState((s) => (on(s, 'c5In') ? t("Toot! (They're READING! All of them! Page seven!)", 'Töröö! (Sie LESEN! Alle! Seite sieben!)') : t("Toot! (They're not in a line! WHY are they not in a line?)", 'Töröö! (Sie stehen nicht in einer Reihe! WARUM stehen sie nicht in einer Reihe?)'))),
      talkto: async (ctx) => {
        await say5(ctx, PEANUT, t('Toot! (Hands out of your pockets!)', 'Töröö! (Hände aus den Taschen!)'), { pose: 'strict' });
        await classSays(ctx, t("Aww! He's so cute!", 'Ooh! Ist der süß!'));
      },
    },
    'peanut@twigg': {
      lookat: t('Hooray!', 'Hurra!'),
      talkto: async (ctx) => {
        await tootTwigg(ctx, TOOT);
        await classSays(ctx, t("Ha ha! She's funny today!", 'Ha ha! Sie ist heute lustig!'));
      },
    },
  },
  bench: {
    player: {
      lookat: t('A bench. You sit on it. Or you stand on it, like Wanda.', 'Eine Bank. Man sitzt darauf. Oder man steht darauf, wie Wanda.'),
      use: (ctx) => (on(ctx.state, 'c5In') || !on(ctx.state, 'c5Refused') ? activeSays5(ctx, t('No time! We want to go UP!', 'Keine Zeit! Wir wollen HOCH!')) : onTheBench(ctx)),
      talkto: t("It's a bench, not a friend.", 'Das ist eine Bank, kein Freund.'),
      push: t('Hnnng! … It likes this place.', 'Hmmpf! … Sie mag diesen Platz.'),
      pickup: t("It's too big for my bag.", 'Sie ist zu groß für meine Tasche.'),
    },
    twigg: { lookat: t('A bench. For SITTING.', 'Eine Bank. Zum SITZEN.'), use: t('I sit down after the lesson.', 'Ich setze mich nach der Stunde hin.'), push: t('The bench stays here. Benches are good at that.', 'Die Bank bleibt hier. Das können Bänke gut.') },
    peanut: { lookat: t('Toot. (A bed for birds.)', 'Töröö. (Ein Bett für Vögel.)'), use: t('Toot! (Too high for my bottom!)', 'Töröö! (Zu hoch für meinen Po!)') },
    'twigg@peanut': { lookat: t("Toot. (I want to sit. I've got FOUR tired legs.)", 'Töröö. (Ich will sitzen. Ich habe VIER müde Beine.)'), use: t('Toot! (I can\'t get up there! And everybody is looking!)', 'Töröö! (Ich komme da nicht hoch! Und alle gucken!)') },
  },
  gate: {
    player: { ...door(t('A very old door. And then stairs. MANY stairs.', 'Eine sehr alte Tür. Und dann Treppen. VIELE Treppen.')), onItem: { use: { ticket: showTicket }, give: { ticket: showTicket } } },
    twigg: door(t('Behind this door it goes UP. No, thank you.', 'Hinter dieser Tür geht es HOCH. Nein, danke.')),
    'peanut@twigg': door(TOOT_Q),
    peanut: { lookat: t('Toot? (Is there a flower behind it?)', 'Töröö? (Ist da eine Blume dahinter?)'), use: guardTalk, open: guardTalk, talkto: guardTalk, push: guardTalk, pull: guardTalk, close: guardTalk },
    'twigg@peanut': {
      lookat: t('Toot! (My legs want to go up. I DON\'T!)', 'Töröö! (Meine Beine wollen hoch. ICH NICHT!)'),
      use: (ctx) => (on(ctx.state, 'c5In') ? say5(ctx, PEANUT, t('Toot! (I wait HERE. With all four feet.)', 'Töröö! (Ich warte HIER. Mit allen vier Füßen.)')) : guardTalk(ctx)),
      open: guardTalk,
      talkto: guardTalk,
      push: guardTalk,
      pull: guardTalk,
      close: guardTalk,
    },
  },
  flower5: {
    player: {
      lookat: byState((s) => (flowerPair(s) ? t("A little flower. It looks at me. It's got a very red nose.", 'Eine kleine Blume. Sie sieht mich an. Sie hat eine sehr rote Nase.') : C5_LINES.ASLEEP)),
      talkto: byState((s) => (flowerPair(s) ? t('Hello, flower! Are you ticklish?', 'Hallo, Blume! Bist du kitzlig?') : C5_LINES.ASLEEP)),
      use: byState((s) => (flowerPair(s) ? HAND : C5_LINES.ASLEEP)),
      push: byState((s) => (flowerPair(s) ? HAND : C5_LINES.ASLEEP)),
      pull: byState((s) => (flowerPair(s) ? HAND : C5_LINES.ASLEEP)),
      pickup: t("No! It's got a face. I don't pick faces.", 'Nein! Sie hat ein Gesicht. Gesichter pflücke ich nicht.'),
      onItem: { use: { duster: tickle, pointer5: t("The pointer doesn't tickle. It goes: ouch!", 'Der Zeigestock kitzelt nicht. Der macht: aua!'), ticket: t('Flowers go in without a ticket.', 'Blumen kommen ohne Karte rein.') } },
    },
    twigg: { lookat: t('That flower sneezes at people. Very rude!', 'Diese Blume niest Leute an. Sehr unhöflich!'), talkto: t("Hand in front of your nose, please! … It hasn't got hands.", 'Bitte Hand vor die Nase! … Sie hat keine Hände.'), use: t("I don't touch it. NEVER AGAIN.", 'Ich fasse sie nicht an. NIE WIEDER.'), pickup: t('Do NOT pick the flowers!', 'Blumen pflücken verboten!') },
    peanut: { lookat: t('Toot. (It looks nice. But then: ACHOO!)', 'Töröö. (Sie sieht nett aus. Aber dann: HATSCHI!)'), talkto: t('Toot! (Hello, little nose!)', 'Töröö! (Hallo, kleine Nase!)'), use: t('Toot! (My trunk says hello. It isn\'t ticklish there.)', 'Töröö! (Mein Rüssel sagt Hallo. Da ist sie nicht kitzlig.)') },
    'twigg@peanut': { lookat: t('Toot! (YOU! This is all YOUR work!)', 'Töröö! (DU! Das ist alles DEIN Werk!)'), talkto: t('Toot! (Say sorry! NOW!)', 'Töröö! (Sag Entschuldigung! SOFORT!)'), use: t('Toot! (Sneeze! I want my hair back!)', 'Töröö! (Nies! Ich will meine Haare zurück!)') },
  },
  vinenose: {
    player: { lookat: NOT_ME, use: NOT_ME, talkto: NOT_ME },
    peanut: { lookat: t('Toot? (A nose! Hello, nose!)', 'Töröö? (Eine Nase! Hallo, Nase!)'), use: sniff, talkto: sniff, push: sniff, pull: sniff, open: sniff, pickup: sniff, give: sniff },
  },
  speaker5: {
    player: { lookat: t('Two loudspeakers. And in the left one… is that a CUCKOO?', 'Zwei Lautsprecher. Und im linken … ist das ein KUCKUCK?'), talkto: cuckooCalls, use: cuckooCalls, pull: cuckooCalls, push: cuckooCalls, pickup: t('No. One cuckoo at home is enough.', 'Nein. Ein Kuckuck zu Hause ist genug.') },
    twigg: { lookat: t('Loudspeakers! I need two for my class.', 'Lautsprecher! Davon brauche ich zwei für meine Klasse.'), talkto: cuckooCalls, use: cuckooCalls, push: t("It is LOUD. I'm louder.", 'Er ist LAUT. Ich bin lauter.') },
    peanut: { lookat: t('Toot! (Two metal trunks!)', 'Töröö! (Zwei Rüssel aus Metall!)'), talkto: cuckooCalls, use: cuckooCalls },
    'twigg@peanut': { lookat: t('Toot. (I am louder.)', 'Töröö. (Ich bin lauter.)'), talkto: cuckooCalls, use: cuckooCalls },
    'peanut@twigg': { lookat: t('Cuckoo?', 'Kuckuck?'), talkto: cuckooCalls, use: cuckooCalls },
  },
  statue5: {
    player: { lookat: t("Steve, the silver man! He doesn't move. He's good at his job again.", 'Steve, der Silbermann! Er bewegt sich nicht. Er ist wieder gut in seinem Beruf.'), talkto: steveTalk, use: steveTalk, push: NO_FALL, pull: NO_FALL, pickup: t('The hat is for coins. His coins.', 'Der Hut ist für Münzen. Für seine Münzen.'), onItem: { use: { duster: t('Hm! He is NOT ticklish. Wow!', 'Hm! Er ist NICHT kitzlig. Wow!') } } },
    twigg: { lookat: t('He stands very straight. Look, Kit!', 'Er steht sehr gerade. Schau, Kit!'), talkto: steveTalk, use: t('I can do that too: no word, for one hour. The class loves it.', 'Das kann ich auch: kein Wort, eine Stunde lang. Die Klasse liebt es.') },
    peanut: { lookat: t('Toot? (Is he a very big spoon?)', 'Töröö? (Ist das ein sehr großer Löffel?)'), talkto: steveTalk },
    'twigg@peanut': { lookat: t("Toot. (He's never late. He never GOES.)", 'Töröö. (Er ist nie zu spät. Er GEHT ja nie.)'), talkto: steveTalk },
    'peanut@twigg': { lookat: C5_LINES.QUIET, talkto: steveTalk },
  },
  pigeon5: {
    player: { lookat: byState((s) => (on(s, 'c5In') ? t('Even the pigeon sits down!', 'Sogar die Taube setzt sich hin!') : t('A London pigeon. It knows one word.', 'Eine Londoner Taube. Sie kennt ein Wort.'))), talkto: pigeonTalk, use: pigeonTalk, push: SHOO, pull: SHOO, pickup: t("It doesn't want to come with me.", 'Sie will nicht mit mir kommen.') },
    twigg: { lookat: t("A pigeon. It isn't in my class.", 'Eine Taube. Sie ist nicht in meiner Klasse.'), talkto: pigeonTalk, pickup: t("Birds sit on my hat. I don't carry them.", 'Vögel sitzen auf meinem Hut. Ich trage sie nicht.') },
    peanut: { lookat: t('Toot! (It flies! I want that, too!)', 'Töröö! (Sie fliegt! Das will ich auch!)'), talkto: pigeonTalk, pickup: t('Toot! (Come here! I only want to say hello!)', 'Töröö! (Komm her! Ich will nur Hallo sagen!)') },
    'twigg@peanut': { lookat: t('Toot! (It looks at me. I look back.)', 'Töröö! (Sie schaut mich an. Ich schaue zurück.)'), talkto: pigeonTalk },
    'peanut@twigg': { lookat: t('Coo?', 'Gurr?'), talkto: pigeonTalk },
  },
  guard: {
    player: {
      ...guardRow(t('A guard. Red coat, big hat, no smile.', 'Ein Wächter. Roter Mantel, großer Hut, kein Lächeln.')),
      pull: t("I pull. … He doesn't even blink.", 'Ich ziehe. … Er blinzelt nicht mal.'),
      push: t("Push a guard? I'm not crazy!", 'Einen Wächter schubsen? Ich bin doch nicht verrückt!'),
      pickup: t('I want his hat. … No, Kit!', 'Ich will seinen Hut. … Nein, Kit!'),
      onItem: {
        use: {
          duster: async (ctx) => {
            await say5(ctx, GUARD, t('Hee hee! … No. I\'m not laughing. Guards don\'t laugh.', 'Hihi! … Nein. Ich lache nicht. Wächter lachen nicht.'));
          },
          ticket: showTicket,
          pointer5: say(GUARD, t("A pointer isn't a teacher.", 'Ein Zeigestock ist keine Lehrerin.')),
        },
        give: { ticket: showTicket },
      },
    },
    twigg: guardRow(t('He stands straight and he is quiet. The best boy in London!', 'Er steht gerade und ist leise. Der beste Junge in London!')),
    peanut: guardRow(t('Toot? (Is that a cat on his head?)', 'Töröö? (Ist das eine Katze auf seinem Kopf?)')),
    'twigg@peanut': guardRow(t('Toot. (Good shoes. Very clean.)', 'Töröö. (Gute Schuhe. Sehr sauber.)')),
    'peanut@twigg': guardRow(TOOT_Q),
  },
  // ---- the party and Wanda ----
  c5player: {
    twigg: { lookat: t('Kit Plum. And the tie is not straight!', 'Kit Plum. Und die Krawatte sitzt schief!') },
    peanut: { lookat: t('Toot! (My Kit! She smells like home.)', 'Töröö! (Meine Kit! Sie riecht nach Zuhause.)') },
    'twigg@peanut': { lookat: t('Toot! (From down here I can see her dirty shoes!)', 'Töröö! (Von hier unten sehe ich ihre schmutzigen Schuhe!)') },
    'peanut@twigg': {
      lookat: async (ctx) => {
        await tootTwigg(ctx, t('TOOT TOOT!', 'TÖRÖÖ TÖRÖÖ!'));
        await say5(ctx, KIT, t('Not so loud, Peanut!', 'Nicht so laut, Peanut!'));
      },
    },
  },
  c5peanut: {
    player: {
      pickup: byState((s) => (swapped(s) ? t("Pick up a teacher? I don't want more homework!", 'Eine Lehrerin hochheben? Ich will nicht noch mehr Hausaufgaben!') : t('Up you go! … No. He wants to walk.', 'Hoch mit dir! … Nein. Er will laufen.'))),
      push: SO_SMALL,
      pull: SO_SMALL,
    },
    twigg: { lookat: t("Small, grey and friendly. … Don't tell him.", 'Klein, grau und freundlich. … Sagt es ihm nicht.') },
    'peanut@twigg': { lookat: t('Toot?! … TOOT!', 'Töröö?! … TÖRÖÖ!') },
  },
  c5twigg: {
    player: {
      talkto: kitToTwigg,
      push: NO_MOVE,
      pull: NO_MOVE,
      onItem: { give: { pointer5: pointerToTwigg }, use: { pointer5: pointerToTwigg, duster: (ctx) => (swapped(ctx.state) ? tootTwigg(ctx, TOOTS) : say5(ctx, TWIGG, t('Hee hee! … STOP that, Kit Plum!', 'Hihi! … Hör SOFORT auf, Kit Plum!'))) } },
    },
    peanut: { lookat: byState((s) => (on(s, 'c5Refused') ? t('Toot. (She is afraid. She can have one of my peanuts.)', 'Töröö. (Sie hat Angst. Sie darf eine von meinen Erdnüssen haben.)') : t('Toot. (She smells like chalk.)', 'Töröö. (Sie riecht nach Kreide.)'))) },
    'twigg@peanut': { lookat: t('Toot! (That is MY body! And he JUMPS with it!)', 'Töröö! (Das ist MEIN Körper! Und er HÜPFT damit!)') },
  },
  wanda: {
    player: { push: PUSHES_BACK, pull: PUSHES_BACK, onItem: { use: { duster: say('wanda', t("Hee hee! I'm not a flower!", 'Hihi! Ich bin doch keine Blume!')) } } },
    twigg: { lookat: t('Wanda. With a mouse on her head. I say nothing.', 'Wanda. Mit einer Maus auf dem Kopf. Ich sage nichts dazu.') },
    peanut: { lookat: t("Toot! (Her hat is a mouse! That's clever!)", 'Töröö! (Ihr Hut ist eine Maus! Das ist schlau!)') },
    'twigg@peanut': { lookat: t('Toot! (No mice in my class, Wanda!)', 'Töröö! (Keine Mäuse in meiner Klasse, Wanda!)') },
    'peanut@twigg': { lookat: t('Squeak?', 'Piep?') },
  },
};

const spots = lazy5(() => c5Hotspots({ own: OWN, table: TABLE }));

// ---- ambient life -----------------------------------------------------------------------------------------------------------

const soft = { skippable: false };
/** A cloud drifts to the left edge and comes back in on the right. */
const cloud = (id: string, msPerPx: number): AmbientDef => ({
  every: [0, 60],
  run: async (ctx) => {
    const o = ctx.layerObj(id);
    await ctx.tween(o, { x: -CLOUD.w - 4, ease: 'Linear' }, (o.x + CLOUD.w + 4) * msPerPx, soft);
    if (o.active) o.setX(SQ.w + 4);
  },
});
/** A pigeon looks for crumbs. */
const crumbs = (id: string, [x0, x1]: [number, number], [y0, y1]: [number, number]): AmbientDef => ({
  every: [2200, 6500],
  run: async (ctx) => {
    if (on(ctx.state, 'c5In') && !on(ctx.state, 'c5CapsuleOut')) return play(ctx, id, 'sq-pigeon-sit');
    const o = spr(ctx, id);
    const to = P(x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0));
    await strut(ctx, id, to, 200 + Math.hypot(to.x - o.x, to.y - o.y) * 17, false);
    if (o.active) o.play('sq-pigeon');
  },
});

const AMBIENTS: AmbientDef[] = [
  ...C5_AMBIENTS,
  cloud('cloud1', 95),
  cloud('cloud2', 130),
  // A red bus, now and then, behind the tower.
  {
    every: [7000, 15000],
    run: async (ctx) => {
      const o = ctx.layerObj('bus5');
      if (o.x < SQ.w) return;
      await ctx.tween(o, { x: -200, ease: 'Linear' }, 9500, soft);
      if (o.active) o.setX(SQ.w + 20);
    },
  },
  crumbs('pigeonA', [470, 590], [428, 440]),
  crumbs('pigeonB', [180, 300], [376, 392]),
  // Leaves in the wind.
  ...LEAVES.map(
    (l, i): AmbientDef => ({
      every: [200, 900],
      run: (ctx) => ctx.tween(ctx.layerObj(l.id), { angle: l.a + (i % 2 ? 14 : -14), yoyo: true, ease: 'Sine.easeInOut' }, 1300 + i * 260, soft),
    })
  ),
  // The giant breathes in, and a leaf is gone.
  {
    every: [9000, 16000],
    run: async (ctx) => {
      if (engine.busy || on(ctx.state, 'c5CapsuleOut') || stage.shown.has('leaf5')) return;
      await breathesIn(ctx, P(480 + Math.random() * 60, 350), false);
      if (ctx.layerObj('giant5').active && !on(ctx.state, 'c5Sneezed')) play(ctx, 'giant5', 'sq-giant-awake');
    },
  },
];

c5Hooks.enter.square = async (ctx) => {
  setUp(ctx);
  const s = ctx.state;
  if (on(s, 'c5CapsuleOut')) {
    if (!on(s, 'c5Sneezed')) await lastSneeze(ctx);
    return;
  }
  if (!on(s, 'c5Refused') && !on(s, 'once:c5Square') && kitHere(ctx)) await arrive(ctx);
};

const ASSETS: AssetManifest = { svgImages: SQUARE_IMAGES, anims: SQUARE_ANIMS, svgActors: [BELLOWS_HAIR_ACTOR] };

const room: RoomDef = {
  id: 'square',
  name: t('Big Ben', 'Big Ben'),
  size: { w: SQ.w, h: SQ.h },
  layers: LAYERS,
  walkArea: [P(10, 370), P(560, 370), P(566, 360), P(650, 360), P(656, 370), P(950, 370), P(954, 444), P(6, 444)],
  scaling: { yTop: 356, scaleTop: 0.96, yBottom: 444, scaleBottom: 1.12 },
  entries: { bus: { x: 60, y: 415, facing: 'right' }, gate: { x: 607, y: 376, facing: 'down' } },
  get music() {
    return c5Music(engine.state, 'square');
  },
  /** Dad is only here for the last sneeze. */
  get assets() {
    const late = !!engine.state && on(engine.state, 'c5CapsuleOut');
    return withC5Casts(late ? { ...ASSETS, svgActors: [...ASSETS.svgActors!, ...DAD_C5_CAST] } : ASSETS, 'square');
  },
  actors: withC5Actors([{ id: 'bellows', x: BELLOWS_FEET.x, y: BELLOWS_FEET.y, facing: 'down' }, { id: GUARD, x: 692, y: 406, facing: 'down' }]),
  get hotspots() {
    return spots();
  },
  ambients: AMBIENTS,
  onEnter: async (ctx) => {
    dropTurn();
    await c5Enter(ctx, 'square');
  },
  onExit: (ctx) => c5Exit(ctx, 'square'),
};

export const SQUARE: RoomModule = { room };
