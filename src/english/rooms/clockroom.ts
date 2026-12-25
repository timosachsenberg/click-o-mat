import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import type { AmbientDef, DialogDef, HotspotDef, LayerDef, RoomDef, Script, Vec2 } from '../../engine/types';
import { Layer } from '../../engine/types';
import {
  BEAM_BOX,
  type Box,
  bud,
  BUD_BOX,
  budVine,
  BUDVINE_BOX,
  bump,
  BUMP_SIZE,
  BUMP_WAY,
  capsule,
  CAPSULE_SIZE,
  cheeseBite,
  cheeseStick,
  CK,
  clockBg,
  clockFace,
  clockFaceOpen,
  eyes,
  FACE_BOX,
  FACEOPEN_BOX,
  gearLayer,
  GEARS,
  giant,
  GIANT_BOX,
  inCheese,
  INCHEESE_SIZE,
  INMICE_BOX,
  INSET,
  INSET_SPOT,
  insetBg,
  insetMice,
  insetSeven,
  INSEVEN_BOX,
  lamp,
  LAMP_BOX,
  LEVER_BOX,
  LEVERDOWN_BOX,
  leverDown,
  leverMid,
  LEVERMID_BOX,
  leverUp,
  mote,
  noseRim,
  NOSERIM_BOX,
  NOSTRIL,
  notes,
  pendulum,
  PENDULUM_BOX,
  pigeon,
  shards,
  SHARDS_BOX,
  sill,
  SILL_BOX,
  sound,
  SOUND_SIZE,
  stars,
  STICK_BOX,
  sunbeam,
  sunPool,
  SUNPOOL_BOX,
  vineEnd,
  VINEEND_BOX,
  vineIn,
  VINEIN_BOX,
} from '../art/clockroom';
import { GOLDDUST, goldDust } from '../art/flower';
import { closeTurn, dropTurn, giveTurn } from '../c2';
import {
  C5_AMBIENTS,
  C5_FLOWER_SPOTS,
  C5_PARK,
  type C5Table,
  c5Enter,
  c5Exit,
  c5Go,
  c5Hooks,
  c5Hotspots,
  c5Music,
  c5Party,
  DAD,
  flowerPair,
  hasActor,
  KIT,
  lazy5,
  memberHere,
  move5,
  PEANUT,
  say5,
  setSwap,
  SEVEN,
  swap,
  swapped,
  tickle,
  TWIGG,
  voiceAt,
  withC5Actors,
  withC5Casts,
  wrong5,
} from '../c5';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { hopTo } from '../moves';

/**
 * Behind Big Ben's clock face (chapter5-spec.md §2, D1–E3): the flower by the
 * door swaps Dad and Number Seven, the clock mice know what is wrong with the
 * giant flower, the lever opens the face, and Peanut's trunk pulls the last
 * capsule out of its nose.
 *
 * What a layer shows comes from the flags; while a scene is on, `stage` holds
 * back what the flags already say (the lever still up, the capsule still in).
 */
const on = (s: GameState, k: string) => !!s.getFlag(k);
const P = (x: number, y: number): Vec2 => ({ x, y });
const box = (b: Box) => ({ x: b.x, y: b.y, w: b.w, h: b.h });
const PARK = C5_PARK.clockroom;
const AWAY = P(-300, 430);

const L = {
  // D1
  WHERE: t('Kit Plum. Where am I?', 'Kit Plum. Wo bin ich?'),
  UP: t('… Up.', '… Oben.'),
  HOW_MUCH: t('How MUCH up?', 'WIE weit oben?'),
  SING: t("Don't look down, Mrs Twigg! Sing with me!", 'Nicht runterschauen, Frau Twigg! Singen Sie mit mir!'),
  PLEASE_DONT: t("Please don't.", 'Bitte nicht.'),
  // D2
  CHEESE: t('CHEESE!', 'KÄSE!'),
  SMALL_VIKING: t("Squeak! (I'm a VERY small Viking!)", 'Piep! (Ich bin ein SEHR kleiner Wikinger!)'),
  IS_THAT_YOU: t('Dad? Is that you? … Sing something!', 'Papa? Bist du das? … Sing etwas!'),
  THATS_DAD: t("Yes. That's Dad.", 'Ja. Das ist Papa.'),
  // D3
  LIKE_CHEESE: t('Hello! Do you like cheese?', 'Hallo! Magst du Käse?'),
  LIKE_TEA: t('I like tea. Why does the flower sneeze?', 'Ich mag Tee. Warum niest die Blume?'),
  IN_ITS_NOSE: t("There's something in its nose!", 'Da ist etwas in ihrer Nase!'),
  AT_TWELVE: t('And at twelve it sneezes VERY big. Bye-bye, London!', 'Und um zwölf niest sie GANZ groß. Tschüss, London!'),
  FOR_THE_SINGER: t('Here! Cheese for the singer!', 'Hier! Käse für den Sänger!'),
  // D4
  SQUEAKS: t('Squeak! Squeak, squeak! (Something is in its NOSE!)', 'Piep! Piep, piep! (Etwas ist in ihrer NASE!)'),
  NO_MOUSE: t("I can't speak Mouse, Dad. Let's change back!", 'Ich kann kein Mäusisch, Papa. Lass uns zurücktauschen!'),
  // D5
  NEWS: t("It's got something in its nose! At twelve it sneezes VERY big!", 'Sie hat etwas in der Nase! Um zwölf niest sie GANZ groß!'),
  NICE_MICE: t('The mice are very nice. And very rude about cats.', 'Die Mäuse sind sehr nett. Und sehr unhöflich über Katzen.'),
  BIG_LEVER: t('The flower is outside. The big lever opens the window.', 'Die Blume ist draußen. Der große Hebel öffnet das Fenster.'),
  I_CANT: t("I can reach it. But all London is looking at me! I… I can't.", 'Ich komme dran. Aber ganz London schaut mich an! Ich … ich kann nicht.'),
  ONLY_SHORT: t("Squeak! (I'm not afraid! I'm only SHORT!)", 'Piep! (Ich habe keine Angst! Ich bin nur KLEIN!)'),
  // D6
  MY_ARMS: t('Squeak! (Those are MY arms! Be careful!)', 'Piep! (Das sind MEINE Arme! Sei vorsichtig!)'),
  YOU_DID_IT: t('Dad! You did it!', 'Papa! Du hast es geschafft!'),
  ARMS_DID_IT: t('… Your arms did it!', '… Deine Arme haben es geschafft!'),
  WHY_CHEESE: t('Why is there cheese in my mouth?', 'Warum habe ich Käse im Mund?'),
  // E1
  TOO_SHORT: t('I can see it! But my arm is too short. AGAIN.', 'Ich kann es sehen! Aber mein Arm ist zu kurz. SCHON WIEDER.'),
  LIKE_A_TRUNK: t('We need something long. Like a trunk!', 'Wir brauchen etwas Langes. Wie einen Rüssel!'),
  NO_ANIMALS: t('Peanut! But the guard says: no animals.', 'Peanut! Aber der Wächter sagt: keine Tiere.'),
  // E2
  MORNING: t('Good morning, Peanut.', 'Guten Morgen, Peanut.'),
  // E3
  THREE: t('One… two… three!', 'Eins … zwei … drei!'),
  A_CAPSULE: t("A capsule! And it hasn't got a name.", 'Eine Kapsel! Und sie hat keinen Namen.'),
  SHUT: t("Toot. (It's shut.)", 'Töröö. (Sie ist zu.)'),
  STUCK: t("Toot. (Too small! I'm stuck!)", 'Töröö. (Zu klein! Ich stecke fest!)'),
  WAIT: t('Wait!', 'Warte!'),
  PULL: t('Pull!', 'Zieh!'),
  HALF: t('It opens! But not wide…', 'Sie geht auf! Aber nicht weit …'),
  WIDE: t('Now! It is WIDE open!', 'Jetzt! Sie ist WEIT offen!'),
  SHUT_AGAIN: t('Shut again. Wait for the next BONG!', 'Wieder zu. Warte auf den nächsten BONG!'),
  UP_YOU_GO: t('Up you go, Peanut! Trunk in!', 'Hoch mit dir, Peanut! Rüssel rein!'),
  // the wrong tries
  FOOTBALL: t('Hello! Do you like football?', 'Hallo! Magst du Fußball?'),
  FOOTBALL_YES: t("Squeak! (Football? I'm the STAR of Mice United!)", 'Piep! (Fußball? Ich bin der STAR von Mice United!)'),
  FOOTBALL_KIT: t('They talk and talk. But not about the flower!', 'Sie reden und reden. Aber nicht über die Blume!'),
  GIANT_MOUTH: t('Help! A giant! And he wants our cheese!', 'Hilfe! Ein Riese! Und er will unseren Käse!'),
  NOT_A_CHEESE: t("That's a clock. Not a cheese.", 'Das ist eine Uhr. Kein Käse.'),
  ONLY_FOR_CHEESE: t('He only runs for cheese!', 'Er rennt nur für Käse!'),
  DAD_NO_CHEESE: t('Cheese? No, thank you, Kit. I want tea.', 'Käse? Nein, danke, Kit. Ich will Tee.'),
  SEVEN_TOO_HIGH: t("Squeak! (CHEESE! … It's too high for me!)", 'Piep! (KÄSE! … Er ist zu hoch für mich!)'),
};

/** Said after a sneeze that changes nothing in the story, in turn. */
const HOME_AGAIN = [
  t("I'm big again! Hello, my long arms!", 'Ich bin wieder groß! Hallo, meine langen Arme!'),
  t('My own nose! It is not very good. But it is MINE.', 'Meine eigene Nase! Sie ist nicht sehr gut. Aber sie ist MEINE.'),
  t("Where's my tail? … Oh. Right. No tail.", 'Wo ist mein Schwanz? … Oh. Stimmt. Kein Schwanz.'),
];
const MOUSE_AGAIN = [
  t('Squeak! (A mouse! AGAIN! I love this job!)', 'Piep! (Eine Maus! SCHON WIEDER! Ich liebe diesen Job!)'),
  t('Squeak! (Hello, little feet!)', 'Piep! (Hallo, kleine Füße!)'),
  t('Squeak! (Kit! You are SO big!)', 'Piep! (Kit! Du bist SO groß!)'),
];
let sneezes = 0;

// ---- the stage ------------------------------------------------------------------------------------

type BudPic = 'asleep0' | 'asleep1' | 'awake0' | 'awake1' | 'blink' | 'inhale' | 'achoo';
type GiantPic = 'awake0' | 'awake1' | 'blink' | 'shut' | 'half' | 'open';
const BUDS: BudPic[] = ['asleep0', 'asleep1', 'awake0', 'awake1', 'blink', 'inhale', 'achoo'];
const GIANTS: GiantPic[] = ['awake0', 'awake1', 'blink', 'shut', 'half', 'open'];

const fresh = () => ({
  bud: null as BudPic | null,
  giant: null as GiantPic | null,
  /** The lever and the face are as they were, whatever `c5LeverDone` says. */
  shut: false,
  /** The lever on its way. */
  mid: false,
  /** The giant flower, its vine and the sun are not in yet. */
  noGiant: false,
  noVine: false,
  /** The capsule is still in the nose. */
  capsuleIn: false,
  /** The lamp is still whole. */
  whole: false,
  /** The face is swinging open. */
  swing: false,
  /** The vine's nose is still to come. */
  noEnd: false,
  /** Staged layers that are up now (`up`, `gone`). */
  up: new Set<string>(),
  vineEnd: null as 'idle' | 'gulp' | 'full' | null,
  breath: 0,
});
let stage = fresh();

const open = (s: GameState) => on(s, 'c5LeverDone') && !stage.shut;
const giantIn = (s: GameState) => on(s, 'c5LeverDone') && !stage.noGiant;
const vineHere = (s: GameState) => on(s, 'c5LeverDone') && !stage.noVine;
const broken = (s: GameState) => on(s, 'c5DadSwap') && !stage.whole;
/** The flower by the door: asleep once the lever is down. */
const budPic = (s: GameState): BudPic => stage.bud ?? `${on(s, 'c5LeverDone') ? 'asleep' : 'awake'}${stage.breath as 0 | 1}`;
const giantPic = (): GiantPic => stage.giant ?? `awake${stage.breath as 0 | 1}`;
const endPic = () => stage.vineEnd ?? 'idle';

/** Every layer's visibility from flags and stage, at once (no repaint). */
function show(ctx: ScriptContext): void {
  const s = ctx.state;
  for (const l of LAYERS) if (l.visible) ctx.layerObj(l.id).setVisible(!!l.visible(s));
}

const staged = (id: string, size: { w: number; h: number }, svg: string, depth: number = Layer.FRONT): LayerDef => ({ id, depth, x: 0, y: 0, w: size.w, h: size.h, svg, visible: () => stage.up.has(id) });
const MOTES = [0, 1, 2, 3, 4, 5, 6];

const LAYERS: LayerDef[] = [
  { id: 'bg', depth: Layer.BEHIND, w: CK.w, h: CK.h, svg: clockBg() },
  { id: 'eyes5', depth: Layer.BEHIND, x: 365, y: 323, w: 22, h: 12, svg: eyes() },
  ...GEARS.map((g): LayerDef => ({ id: g.id, depth: Layer.BEHIND, x: g.x - g.r - 4, y: g.y - g.r - 4, w: 2 * g.r + 8, h: 2 * g.r + 8, svg: gearLayer(g) })),
  { id: 'pendulum', depth: Layer.BEHIND, ...box(PENDULUM_BOX), svg: pendulum() },
  { id: 'faceopen', depth: Layer.BEHIND, ...box(FACEOPEN_BOX), svg: clockFaceOpen(), visible: (s) => open(s) && !stage.swing },
  { id: 'vinein', depth: Layer.BEHIND, ...box(VINEIN_BOX), svg: vineIn(), visible: vineHere },
  ...GIANTS.map(
    (g): LayerDef => ({
      id: `giant-${g}`,
      depth: Layer.BEHIND,
      ...box(GIANT_BOX),
      svg: (s) => {
        const capsule = !on(s, 'c5CapsuleOut') || stage.capsuleIn;
        if (g === 'open') return giant('inhale', { f: 1, nose: 'open', capsule });
        if (g === 'half') return giant('inhale', { f: 0, nose: 'half', capsule });
        if (g === 'shut') return giant('awake', { f: 0, nose: 'shut', look: [-0.4, 0.6] });
        const nose = capsule ? 'half' : 'shut';
        return g === 'blink' ? giant('blink', { nose, capsule }) : giant('awake', { f: g === 'awake1' ? 1 : 0, nose, capsule, look: g === 'awake1' ? [0.5, 0.5] : [-0.2, 0.5] });
      },
      visible: (s) => giantIn(s) && giantPic() === g,
    })
  ),
  { id: 'sill', depth: Layer.BEHIND, ...box(SILL_BOX), svg: sill() },
  { id: 'face', depth: Layer.BEHIND, ...box(FACE_BOX), svg: clockFace(), visible: (s) => !open(s) || stage.swing },
  { id: 'sunpool', depth: Layer.BEHIND, ...box(SUNPOOL_BOX), svg: sunPool(), visible: (s) => open(s) && giantIn(s) },
  { id: 'pigeon0', depth: Layer.BEHIND, x: 0, y: 0, w: 50, h: 40, svg: pigeon(true), visible: () => false },
  { id: 'pigeon1', depth: Layer.BEHIND, x: 0, y: 0, w: 50, h: 40, svg: pigeon(false), visible: () => false },
  { id: 'leverup', depth: Layer.BEHIND, ...box(LEVER_BOX), svg: leverUp(), visible: (s) => !open(s) && !stage.mid },
  { id: 'levermid', depth: Layer.BEHIND, ...box(LEVERMID_BOX), svg: leverMid(), visible: () => stage.mid },
  { id: 'leverdown', depth: Layer.BEHIND, ...box(LEVERDOWN_BOX), svg: leverDown(), visible: (s) => open(s) && !stage.mid },
  { id: 'lamp', depth: Layer.BEHIND, ...box(LAMP_BOX), svg: lamp(false), visible: (s) => !broken(s) },
  { id: 'lampbroken', depth: Layer.BEHIND, ...box(LAMP_BOX), svg: lamp(true), visible: broken },
  { id: 'shards', depth: Layer.BEHIND, ...box(SHARDS_BOX), svg: shards(), visible: broken },
  { id: 'budvine', depth: Layer.BEHIND, ...box(BUDVINE_BOX), svg: budVine() },
  ...BUDS.map(
    (b): LayerDef => ({
      id: `bud-${b}`,
      depth: Layer.BEHIND,
      ...box(BUD_BOX),
      svg: b === 'blink' || b === 'inhale' || b === 'achoo' ? bud(b, 1) : bud(b.slice(0, -1) as 'asleep' | 'awake', Number(b.slice(-1))),
      visible: (s) => budPic(s) === b,
    })
  ),
  { id: 'bump', depth: Layer.BEHIND, x: 0, y: 0, ...BUMP_SIZE, svg: bump(), visible: () => stage.up.has('bump') },
  ...(['idle', 'gulp', 'full'] as const).map((e): LayerDef => ({ id: `vineend-${e}`, depth: Layer.BEHIND, ...box(VINEEND_BOX), svg: vineEnd(e), visible: (s) => vineHere(s) && !stage.noEnd && endPic() === e })),
  // Over whoever has an arm (or a trunk) in the nose.
  { id: 'noserim', depth: 341, ...box(NOSERIM_BOX), svg: noseRim(), visible: () => stage.up.has('noserim') },
  { id: 'stick', depth: 389, ...box(STICK_BOX), svg: cheeseStick(), visible: () => stage.up.has('stick') },
  { id: 'stickbare', depth: 389, ...box(STICK_BOX), svg: cheeseStick(false), visible: () => stage.up.has('stickbare') },
  staged('bite', { w: 30, h: 24 }, cheeseBite()),
  staged('capsule', CAPSULE_SIZE, capsule(), 430),
  { id: 'beam', depth: Layer.FRONT, ...box(BEAM_BOX), svg: sunbeam(), visible: (s) => open(s) && giantIn(s) },
  ...MOTES.map((i): LayerDef => ({ id: `mote${i}`, depth: Layer.FRONT, x: 0, y: 0, w: 10, h: 10, svg: mote(), alpha: 0 })),
  ...[0, 1, 2, 3].map((i) => staged(`dust${i}`, GOLDDUST, goldDust(i))),
  staged('notes', { w: 100, h: 60 }, notes()),
  staged('stars', { w: 116, h: 40 }, stars()),
  staged('bong', SOUND_SIZE, sound('BONG!', '#d8452e', 58)),
  staged('clonk', SOUND_SIZE, sound('CLONK!', '#3f7fc8', 50)),
  staged('plop', SOUND_SIZE, sound('PLOP!', '#4a9c4a', 56)),
  // The close-up of the mice's hole.
  staged('inset', INSET, insetBg()),
  ...['mice-idle', 'mice-0', 'mice-1'].map((id, i) => staged(id, INMICE_BOX, insetMice(i > 0, i > 1 ? 2 : 0))),
  ...['in7-idle', 'in7-0', 'in7-1'].map((id, i) => staged(id, INSEVEN_BOX, insetSeven(i > 0, i > 1 ? 2 : 0))),
  staged('incheese', INCHEESE_SIZE, inCheese()),
];

/** Show a waiting layer, and take it away again (kept through a repaint). */
function up(ctx: ScriptContext, id: string) {
  stage.up.add(id);
  return ctx.layerObj(id).setVisible(true);
}
function gone(ctx: ScriptContext, ...ids: string[]): void {
  for (const id of ids) {
    stage.up.delete(id);
    ctx.layerObj(id).setVisible(false);
  }
}

/** Put a waiting layer at (x, y) (its centre) and show it. */
function lay(ctx: ScriptContext, id: string, x: number, y: number) {
  return up(ctx, id).setOrigin(0.5).setPosition(x, y).setScale(1).setAngle(0).setAlpha(1);
}

// ---- staging helpers --------------------------------------------------------------------------------

/** A sound written into the air at (x, y): it jumps out and is gone. */
async function noise(ctx: ScriptContext, id: 'bong' | 'clonk' | 'plop', x: number, y: number, ms = 750): Promise<void> {
  const o = lay(ctx, id, x, y).setScale(0.3);
  ctx.sfx(id === 'plop' ? 'step' : 'thunder');
  ctx.shake(id === 'plop' ? 180 : 420, id === 'plop' ? 0.004 : 0.008);
  await ctx.tween(o, { scale: 1, ease: 'Back.easeOut' }, 200);
  await ctx.wait(ms);
  await ctx.tween(o, { alpha: 0 }, 200);
  gone(ctx, id);
}

/** `id` rides on `host`, `up` px over its feet, `dx` beside its middle. */
function rideOn(ctx: ScriptContext, id: string, at: Vec2, up: number): void {
  ctx.place(id, at.x, at.y + 1);
  const sp = ctx.actor(id).sprite;
  sp.setOrigin(0.5, 1 + up / sp.displayHeight);
}
const getOff = (ctx: ScriptContext, id: string) => ctx.actor(id).sprite.setOrigin(0.5, 1).setAngle(0).setAlpha(1);

/** The sprite itself to `to`, off the floor (`hopTo`'s arc, then it stays there). */
const jump = (ctx: ScriptContext, id: string, to: Vec2, ms: number, high: number) => hopTo(ctx, id, to, ms, high);

/** Mrs Twigg on the stairs, eyes shut (until the room is left). */
function sit(ctx: ScriptContext): void {
  if (!hasActor(ctx, TWIGG)) return;
  ctx.place(TWIGG, CK.seat.x, CK.seat.y, 'down');
  void ctx.animate(TWIGG, 'sit', { talk: 'sittalk' });
}

/** Where Number Seven sits on Wanda's head (his feet). */
const onWanda = (ctx: ScriptContext): Vec2 => {
  const w = ctx.actor('wanda');
  return P(w.x, w.y - 120 * w.sprite.scaleY);
};
/** Number Seven hops down from Wanda's head. */
async function sevenDown(ctx: ScriptContext, to: Vec2): Promise<void> {
  const from = onWanda(ctx);
  getOff(ctx, SEVEN);
  ctx.place(SEVEN, from.x, from.y, to.x < from.x ? 'left' : 'right');
  await ctx.repaint(); // (Wanda without him)
  await jump(ctx, SEVEN, to, 420, 26);
}
/** … and back up: from here on he is part of her picture again. */
async function sevenUp(ctx: ScriptContext): Promise<void> {
  const w = ctx.actor('wanda');
  await ctx.walkTo(SEVEN, w.x - 26, Math.min(w.y + 6, 440));
  await jump(ctx, SEVEN, onWanda(ctx), 420, 24);
  ctx.place(SEVEN, AWAY.x, AWAY.y);
  await ctx.repaint();
}

/** The flower by the door: a-a-a… ACHOO, gold dust. `to`: the dust blows
 *  across the room to a pair who isn't standing under the flower. */
async function budSneeze(ctx: ScriptContext, to?: Vec2): Promise<void> {
  stage.bud = 'inhale';
  show(ctx);
  const o = ctx.layerObj('bud-inhale');
  const y = o.y;
  await ctx.tween(o, { y: y - 5, yoyo: true, repeat: 1 }, 230);
  o.y = y;
  await ctx.wait(200);
  stage.bud = 'achoo';
  show(ctx);
  ctx.sfx('toot');
  ctx.shake(260, 0.005);
  if (!ctx.skipping) ctx.scene.cameras.main.flash(420, 255, 217, 74);
  const at = P(CK.bud.x + 6, CK.bud.y + 50);
  for (let i = 0; i < 4; i++) {
    lay(ctx, `dust${i}`, at.x, at.y + i * 8).setScale(1.25);
    if (i) gone(ctx, `dust${i - 1}`);
    if (i === 1) {
      stage.bud = 'blink';
      show(ctx);
    }
    await ctx.wait(190);
  }
  const last = ctx.layerObj('dust3');
  if (to) {
    await ctx.tween(last, { x: to.x, y: to.y - 40, scale: 1.7, ease: 'Sine.easeInOut' }, 1100);
    await ctx.tween(last, { y: to.y }, 260);
  }
  await ctx.tween(last, { alpha: 0, y: last.y + 14 }, 260);
  gone(ctx, 'dust3');
  stage.bud = null;
  show(ctx);
}

/** `fn` while the two frames `ids` alternate; `rest` before and after. */
async function moving(ctx: ScriptContext, rest: string, ids: [string, string], fn: () => Promise<void>): Promise<void> {
  let busy = true;
  const all = [rest, ...ids];
  const only = (id: string) => (gone(ctx, ...all), up(ctx, id));
  const loop = async () => {
    for (let i = 0; busy && !ctx.skipping; i++) {
      only(ids[i % 2]);
      await ctx.wait(150);
    }
  };
  const run = loop();
  try {
    await fn();
  } finally {
    busy = false;
    await run;
    only(rest);
  }
}

// ---- D1: Where am I? ----------------------------------------------------------------------------------

async function whereAmI(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  // Peanut's body stays down in the square (a member in another room has no
  // actor here); his mind has come up in hers.
  if (s.chars[PEANUT]) s.chars[PEANUT].room = 'square';
  if (hasActor(ctx, PEANUT)) ctx.place(PEANUT, AWAY.x, AWAY.y);
  if (!swapped(s)) await setSwap(ctx, 'twigg');
  ctx.place(KIT, 56, 372, 'right');
  ctx.place(TWIGG, 70, 392, 'right');
  await ctx.roomShown();
  // She skips in like a child.
  const skips = (async () => {
    await ctx.animate(TWIGG, 'skip');
    await ctx.tween(ctx.actor(TWIGG).sprite, { x: 296, y: 398 }, 1500);
    await ctx.animate(TWIGG, null);
    ctx.face(TWIGG, 'left');
  })();
  await Promise.all([skips, (async () => (await ctx.wait(500), await ctx.walkTo(KIT, 112, 424)))()]);
  ctx.face(KIT, 'right');
  await budSneeze(ctx);
  await setSwap(ctx, null);
  c5Party(ctx);
  await say5(ctx, TWIGG, L.WHERE);
  await say5(ctx, KIT, L.UP);
  await say5(ctx, TWIGG, L.HOW_MUCH);
  await noise(ctx, 'bong', 480, 170);
  await move5(ctx, TWIGG, P(217, 372));
  sit(ctx);
  void ctx.animate(DAD, 'sing', { talk: 'sing' });
  ctx.face(DAD, 'left');
  await say5(ctx, DAD, L.SING);
  await ctx.animate(DAD, null);
  await say5(ctx, TWIGG, L.PLEASE_DONT);
}

// ---- D2: Dad is a mouse ---------------------------------------------------------------------------------

/** The song: high notes, then glass. */
async function squeakSong(ctx: ScriptContext): Promise<void> {
  const sp = ctx.actor(SEVEN).sprite;
  const cheer = ctx.animate(SEVEN, 'cheer');
  for (let i = 0; i < 3; i++) {
    const n = lay(ctx, 'notes', sp.x + 24 + i * 12, sp.y - 66).setAlpha(0.7).setScale(0.6).setAngle(i % 2 ? 8 : -8);
    ctx.sfx(i < 2 ? 'pickup' : 'win');
    await ctx.tween(n, { y: n.y - 50, scale: 1.3, alpha: 1 }, 460);
    // The last and highest ones fly over to the lamp.
    if (i > 1) await ctx.tween(n, { x: CK.lamp.x - 70, y: CK.lamp.y - 10, ease: 'Quad.easeIn' }, 620);
  }
  gone(ctx, 'notes');
  await cheer;
  // The lamp is the glass that breaks.
  const l = ctx.layerObj('lamp');
  const x = l.x;
  await ctx.tween(l, { x: x + 3, yoyo: true, repeat: 5 }, 40);
  l.x = x;
  stage.whole = false;
  show(ctx);
  ctx.sfx('zap');
  ctx.shake(160, 0.004);
  const sh = ctx.layerObj('shards');
  const y = sh.y;
  sh.y = CK.lamp.y + 20;
  await ctx.tween(sh, { y, ease: 'Bounce.easeOut' }, 420);
  sh.y = y;
  await ctx.animate(SEVEN, null);
}

async function dadIsAMouse(ctx: ScriptContext): Promise<void> {
  closeTurn(ctx, 'c5DadSneeze');
  stage.whole = true;
  ctx.setFlag('c5DadSwap');
  const [dadAt, sevenAt] = C5_FLOWER_SPOTS.clockroom;
  if (ctx.player.x < 420) await move5(ctx, KIT, P(448, 414), 'left'); // (her lines clear of Mrs Twigg, and she of the mouse hole)
  const goes = move5(ctx, DAD, dadAt, 'right');
  await sevenDown(ctx, P(596, 437));
  await Promise.all([goes, ctx.walkTo(SEVEN, 128, 432)]);
  // Up on Dad's shoulder, to see the flower.
  await jump(ctx, SEVEN, P(dadAt.x + 16, dadAt.y - 96), 420, 26);
  rideOn(ctx, SEVEN, P(dadAt.x + 16, dadAt.y), 97);
  ctx.face(SEVEN, 'right');
  await ctx.wait(300);
  await budSneeze(ctx);
  // It blows him off the shoulder; on the floor the badges come up.
  getOff(ctx, SEVEN);
  ctx.place(SEVEN, dadAt.x + 16, dadAt.y - 96);
  await jump(ctx, SEVEN, sevenAt, 380, 16);
  c5Party(ctx);
  await setSwap(ctx, 'dad');
  await say5(ctx, DAD, L.CHEESE);
  await say5(ctx, SEVEN, L.SMALL_VIKING);
  ctx.face(KIT, 'left');
  await say5(ctx, KIT, L.IS_THAT_YOU);
  await squeakSong(ctx);
  await say5(ctx, KIT, L.THATS_DAD);
  ctx.place(SEVEN, sevenAt.x, sevenAt.y, 'right');
}

// ---- D3 and D4: the clock mice --------------------------------------------------------------------------------

async function clockMice(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5MiceTold');
  await jump(ctx, SEVEN, P(376, 352), 260, 8);
  const seven = ctx.actor(SEVEN).sprite;
  await ctx.tween(seven, { alpha: 0 }, 160);
  // The close-up: he is in there; his words come from there.
  const parts = ['inset', 'mice-idle', 'in7-idle'];
  const boxes = { inset: INSET, 'mice-idle': INMICE_BOX, 'mice-0': INMICE_BOX, 'mice-1': INMICE_BOX, 'in7-idle': INSEVEN_BOX, 'in7-0': INSEVEN_BOX, 'in7-1': INSEVEN_BOX };
  for (const [id, b] of Object.entries(boxes)) ctx.layerObj(id).setPosition(b.x, b.y).setAlpha(1);
  parts.forEach((id) => up(ctx, id).setAlpha(0));
  await Promise.all(parts.map((id) => ctx.tween(ctx.layerObj(id), { alpha: 1 }, 260)));
  ctx.place(SEVEN, INSET_SPOT.seven.x, INSET_SPOT.seven.y);
  const mice = (line: string) => moving(ctx, 'mice-idle', ['mice-0', 'mice-1'], () => voiceAt(ctx, 'micevoice', INSET_SPOT.mice, line));
  await mice(L.LIKE_CHEESE);
  await moving(ctx, 'in7-idle', ['in7-0', 'in7-1'], () => say5(ctx, SEVEN, L.LIKE_TEA, { free: true }));
  await mice(L.IN_ITS_NOSE);
  await mice(L.AT_TWELVE);
  // The present goes over the floor to him.
  const gift = lay(ctx, 'incheese', INMICE_BOX.x + 30, INSET.y + 238).setScale(0.4);
  await Promise.all([mice(L.FOR_THE_SINGER), (async () => (await ctx.tween(gift, { scale: 1, ease: 'Back.easeOut' }, 260), await ctx.tween(gift, { x: INSEVEN_BOX.x + 170, ease: 'Quad.easeOut' }, 700)))()]);
  parts.push('incheese');
  await Promise.all(parts.map((id) => ctx.tween(ctx.layerObj(id), { alpha: 0 }, 220)));
  gone(ctx, ...Object.keys(boxes), 'incheese');
  ctx.place(SEVEN, 376, 352, 'down');
  seven.setAlpha(1);
  await jump(ctx, SEVEN, P(388, 376), 260, 10);
  c5Party(ctx); // the cheese
  ctx.sfx('pickup');
  giveTurn(ctx, 'c5Squeak');
}

async function onlySqueaks(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('once:c5Squeaks');
  const sp = ctx.actor(SEVEN).sprite;
  const at = P(sp.x, sp.y);
  // (Kit steps out from under his line.)
  const kit = hasActor(ctx, KIT) && ctx.actor(KIT).x < 640 ? move5(ctx, KIT, P(676, 416), 'left') : null;
  for (let i = 0; i < 3; i++) await jump(ctx, SEVEN, at, 260, 18);
  await kit;
  await say5(ctx, SEVEN, L.SQUEAKS, { pose: 'wave' });
  if (hasActor(ctx, KIT)) ctx.face(KIT, sp.x < ctx.actor(KIT).x ? 'left' : 'right');
  await say5(ctx, KIT, L.NO_MOUSE);
}

// ---- D5 and D5b: the news, the lever -----------------------------------------------------------------------------

/** The mice have told Dad, and he hasn't told Kit yet. */
const newsDue = (s: GameState): boolean => on(s, 'c5MiceTold') && !on(s, 'c5Told') && !on(s, 'c5LeverDone');

async function tellNews(ctx: ScriptContext): Promise<void> {
  closeTurn(ctx, 'c5Squeak');
  ctx.setFlag('c5Told');
  if (swapped(ctx.state)) await swap(ctx, 'dad');
  // Out into the room with it.
  await Promise.all([move5(ctx, DAD, P(430, 416), 'left'), move5(ctx, KIT, P(318, 414), 'right')]);
  await say5(ctx, DAD, L.NEWS);
  await say5(ctx, DAD, L.NICE_MICE);
  giveTurn(ctx, 'c5Lever');
}

async function lookAtLever(ctx: ScriptContext): Promise<void> {
  closeTurn(ctx, 'c5Lever');
  ctx.setFlag('once:c5LeverTold');
  // Everybody under the lever, whoever is who.
  await Promise.all([move5(ctx, KIT, P(510, 398), 'right'), move5(ctx, DAD, P(800, 384), 'down'), move5(ctx, SEVEN, P(868, 440), 'left')]); // (low, so his line runs under Wanda's face)
  await say5(ctx, KIT, L.BIG_LEVER);
  if (swapped(ctx.state)) return; // (the player was quick: they have changed again)
  await say5(ctx, DAD, L.I_CANT);
  await say5(ctx, SEVEN, L.ONLY_SHORT);
}

// ---- D6: long arms, brave mouse -------------------------------------------------------------------------------------

/** Dad's mouth over his feet, by pose. */
const [HANGS, CROUCHES, STANDS] = [95, 62, 93];

/** Kit under the lever, the cheese on the pointer (or just the pointer) high over it. */
async function holdUp(ctx: ScriptContext, id: 'stick' | 'stickbare'): Promise<void> {
  await move5(ctx, KIT, P(870, 390), 'left');
  await ctx.animate(KIT, 'reach');
  await ctx.tween(up(ctx, id).setY(STICK_BOX.y + 60), { y: STICK_BOX.y }, 420);
}
/** … and down again; she steps forward for what she says. */
async function holdDown(ctx: ScriptContext, id: 'stick' | 'stickbare'): Promise<void> {
  await ctx.tween(ctx.layerObj(id), { y: STICK_BOX.y + 60 }, 240);
  gone(ctx, id);
  await ctx.animate(KIT, null);
  await move5(ctx, KIT, P(880, 432), 'left');
}

async function pullLever(ctx: ScriptContext): Promise<void> {
  closeTurn(ctx, 'c5Lever');
  Object.assign(stage, { shut: true, noGiant: true, noVine: true, noEnd: true });
  ctx.setFlag('c5LeverDone');
  ctx.setFlag('once:c5LeverTold');
  ctx.removeItem('cheesepointer', KIT);
  stage.bud = 'awake0';
  show(ctx);
  const aside = move5(ctx, SEVEN, P(780, 437), 'right');
  await holdUp(ctx, 'stick');
  await say5(ctx, DAD, L.CHEESE);
  // Along the ledge.
  await move5(ctx, DAD, P(734, 372), 'right');
  await jump(ctx, DAD, P(738, 307), 380, 26);
  const dad = ctx.actor(DAD);
  await aside;
  await say5(ctx, SEVEN, L.MY_ARMS);
  ctx.face(DAD, 'right');
  await ctx.tween(dad.sprite, { x: 784 }, 380);
  // He grabs the cheese and hangs on the lever.
  const bar = CK.lever.up;
  await jump(ctx, DAD, P(bar.x, 304), 300, 18);
  await ctx.animate(DAD, 'reach');
  ctx.face(DAD, 'down');
  gone(ctx, 'stick');
  ctx.sfx('pickup');
  // The cheese is in his mouth from here to the end (`high`: its height over his feet).
  const bite = lay(ctx, 'bite', 0, 0);
  const chew = (high: number) => dad.sprite.active && bite.setPosition(dad.sprite.x, dad.sprite.y - high * dad.sprite.scaleY);
  const swings = async (to: Record<string, unknown>, ms: number) => {
    await ctx.tween(dad.sprite, { ...to, onUpdate: () => chew(HANGS) }, ms);
    chew(HANGS);
  };
  chew(HANGS);
  await ctx.animate(KIT, null);
  await swings({ x: bar.x + 4, yoyo: true, repeat: 2 }, 130);
  dad.sprite.x = bar.x;
  stage.mid = true;
  show(ctx);
  await swings({ x: 800, y: 342, ease: 'Quad.easeIn' }, 160);
  stage.mid = false;
  stage.shut = false;
  stage.swing = true; // (the face is still there for a moment)
  show(ctx);
  const face = ctx.layerObj('face');
  await swings({ x: bar.x, y: 380, ease: 'Bounce.easeOut' }, 240);
  await noise(ctx, 'clonk', 640, 130, 420);
  const sun = ['beam', 'sunpool'].map((id) => ctx.layerObj(id).setAlpha(0));
  const swing = ctx.tween(face, { scaleX: 0.08, ease: 'Sine.easeInOut' }, 1000);
  await ctx.wait(260);
  stage.noGiant = false;
  show(ctx);
  for (const b of sun) void ctx.tween(b, { alpha: 1 }, 900);
  await swing;
  stage.swing = false;
  face.setScale(1);
  show(ctx);
  ctx.sfx('open');
  await ctx.animate(DAD, null);
  ctx.place(DAD, 790, 386, 'down');
  chew(CROUCHES);
  await growVine(ctx);
  await ctx.walkTo(KIT, 896, 396);
  ctx.face(KIT, 'left');
  // (Two short lines beside his head, not one long one over it.)
  await say5(ctx, KIT, L.YOU_DID_IT);
  await say5(ctx, KIT, L.ARMS_DID_IT);
  // The flower by the door has the last word: changed back.
  await budSneeze(ctx, P(784, 380));
  await setSwap(ctx, null);
  ctx.face(DAD, 'down');
  chew(STANDS);
  await say5(ctx, DAD, L.WHY_CHEESE);
  gone(ctx, 'bite');
  await Promise.all([sevenUp(ctx), move5(ctx, DAD, PARK.dad!, 'left'), move5(ctx, KIT, P(500, 412), 'left')]);
  c5Party(ctx);
  await ctx.repaint();
  giveTurn(ctx, 'c5Nose');
}

/** The vine comes in through the window, over the gears, down to a little nose. */
async function growVine(ctx: ScriptContext): Promise<void> {
  const v = ctx.layerObj('vinein') as Phaser.GameObjects.Image;
  const end = ctx.layerObj('vineend-idle');
  const o = { k: 0 };
  const { w, h } = VINEIN_BOX;
  v.setCrop(w, 0, 0, h);
  stage.noVine = false;
  stage.noEnd = true;
  show(ctx);
  await ctx.tween(o, { k: 1, onUpdate: () => v.active && v.setCrop(w * (1 - o.k), 0, w * o.k, h) }, 900);
  v.setCrop();
  stage.noEnd = false;
  end.setScale(1, 0.1);
  show(ctx);
  await ctx.tween(end, { scaleY: 1, ease: 'Back.easeOut' }, 320);
  end.setScale(1);
}

// ---- E1: a nose for a trunk --------------------------------------------------------------------------------------------

/** Where one stands on the sill to reach into the nose. */
const KIT_AT_NOSE = P(Math.round(NOSTRIL.x) - 34, 335);

async function tooShort(ctx: ScriptContext): Promise<void> {
  closeTurn(ctx, 'c5Nose');
  ctx.setFlag('c5NoseSeen');
  await move5(ctx, KIT, P(KIT_AT_NOSE.x, 364), 'up');
  stage.giant = 'open';
  show(ctx);
  await jump(ctx, KIT, P(KIT_AT_NOSE.x, KIT_AT_NOSE.y), 320, 16);
  ctx.face(KIT, 'right');
  await ctx.animate(KIT, 'elephant', { talk: 'elephant' });
  up(ctx, 'noserim');
  const sp = ctx.actor(KIT).sprite;
  await ctx.tween(sp, { x: sp.x + 9, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' }, 260);
  await say5(ctx, KIT, L.TOO_SHORT);
  gone(ctx, 'noserim');
  await ctx.animate(KIT, null);
  stage.giant = null;
  show(ctx);
  await jump(ctx, KIT, P(KIT_AT_NOSE.x, 372), 300, 16);
  await move5(ctx, KIT, P(440, 414), 'right');
  ctx.face('wanda', 'left');
  await say5(ctx, 'wanda', L.LIKE_A_TRUNK);
  await say5(ctx, KIT, L.NO_ANIMALS);
}

// ---- E2, up here: PLOP ----------------------------------------------------------------------------------------------------

/** Mrs Twigg's knees over her feet, in the room. */
const KNEES = 33;
/** The top of her hair over her feet. */
const HAIR = 130;

async function plop(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5Sniffed');
  const at = P(CK.seat.x, CK.seat.y);
  const land = P(300, 414);
  ctx.place(PEANUT, at.x, at.y);
  const sp = ctx.actor(PEANUT).sprite.setAlpha(0);
  await ctx.roomShown();
  // The bump: up from the square past the giant flower, along the vine.
  const way = BUMP_WAY;
  const b = lay(ctx, 'bump', 0, 0);
  const pts = way.map(([x, y]) => P(x, y));
  for (let i = 0; i < pts.length; i++) {
    if (!i) b.setPosition(pts[0].x, pts[0].y).setScale(0.6);
    else {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      await ctx.tween(b, { x: pts[i].x, y: pts[i].y, scaleX: i % 2 ? 1.15 : 0.95, scaleY: i % 2 ? 0.9 : 1.1 }, d * 6);
    }
  }
  gone(ctx, 'bump');
  stage.vineEnd = 'full';
  show(ctx);
  await ctx.wait(420);
  stage.vineEnd = 'gulp';
  show(ctx);
  rideOn(ctx, PEANUT, at, 130);
  sp.setAlpha(1);
  ctx.face(PEANUT, 'down');
  const o = { up: 130 };
  const put = () => sp.active && sp.setOrigin(0.5, 1 + o.up / sp.displayHeight);
  await ctx.tween(o, { up: KNEES, onUpdate: put, ease: 'Bounce.easeOut' }, 520);
  put();
  await noise(ctx, 'plop', 360, 190, 450);
  stage.vineEnd = null;
  show(ctx);
  await say5(ctx, TWIGG, L.MORNING);
  getOff(ctx, PEANUT);
  ctx.place(PEANUT, at.x, at.y - KNEES);
  await jump(ctx, PEANUT, land, 420, 14);
  ctx.place(PEANUT, land.x, land.y, 'right');
}

// ---- E3: twelve o'clock -----------------------------------------------------------------------------------------------------

/** Peanut in Kit's hands, his trunk in the nose. */
const PEANUT_AT_NOSE = P(Math.round(NOSTRIL.x) - 17, Math.round(NOSTRIL.y) + 19);
const KIT_HOLDS = P(PEANUT_AT_NOSE.x - 44, 336);
const NOSES: GiantPic[] = ['shut', 'half', 'open'];
let nose = 0;
let pulled = false;

/** Kit lifts Peanut up to the nose, then the clock strikes (`nosepull`). */
async function upToTheNose(ctx: ScriptContext): Promise<void> {
  await ctx.cutscene(async () => {
    nose = 0;
    pulled = false;
    // (Beside the big face, not in front of it, for her line.)
    await Promise.all([ctx.walkTo(KIT, 380, 408), ctx.walkTo(PEANUT, 426, 416)]);
    ctx.face(KIT, 'right');
    ctx.face(PEANUT, 'left');
    await say5(ctx, KIT, L.UP_YOU_GO);
    await Promise.all([ctx.walkTo(KIT, KIT_HOLDS.x, 366), ctx.walkTo(PEANUT, KIT_HOLDS.x + 44, 372)]);
    await jump(ctx, KIT, KIT_HOLDS, 300, 14);
    ctx.face(KIT, 'right');
    await ctx.animate(KIT, 'elephant', { talk: 'elephant' });
    ctx.face(PEANUT, 'right');
    await jump(ctx, PEANUT, PEANUT_AT_NOSE, 420, 26);
    ctx.face(PEANUT, 'right');
    await bong(ctx, 0);
  });
  await ctx.dialog('nosepull');
  if (pulled) await ctx.cutscene(() => everybodyPulls(ctx));
}

/** The clock strikes; the nose does what it does. */
async function bong(ctx: ScriptContext, to: number): Promise<void> {
  await noise(ctx, 'bong', 300, 110, 260);
  nose = to;
  stage.giant = NOSES[to];
  show(ctx);
  gone(ctx, 'noserim');
  await ctx.wait(200);
}

const waits: Script = async (ctx) => {
  await bong(ctx, (nose + 1) % 3);
  if (nose === 1) await say5(ctx, KIT, L.HALF);
  else if (nose === 2) await say5(ctx, 'wanda', L.WIDE);
  else await say5(ctx, KIT, L.SHUT_AGAIN);
};
const pullsShut: Script = async (ctx) => {
  await ctx.animate(PEANUT, 'pull', { ms: 500 });
  await say5(ctx, PEANUT, nose === 1 ? L.STUCK : L.SHUT);
  await bong(ctx, (nose + 1) % 3);
};

/** Now! What comes then plays after the dialog, so that Esc can skip it. */
const pull: Script = async () => {
  pulled = true;
};

const NOSEPULL: DialogDef = {
  id: 'nosepull',
  start: 'bong',
  nodes: {
    bong: {
      choices: [
        { text: L.WAIT, say: false, script: waits },
        { text: L.PULL, say: false, if: () => nose !== 2, script: pullsShut },
        { text: L.PULL, say: false, if: () => nose === 2, script: pull, end: true },
      ],
    },
  },
};

async function everybodyPulls(ctx: ScriptContext): Promise<void> {
  stage.capsuleIn = true;
  ctx.setFlag('c5CapsuleOut');
  const row = [
    { id: DAD, at: P(KIT_HOLDS.x - 40, 362) },
    { id: SEVEN, at: P(KIT_HOLDS.x - 88, 372) },
  ];
  await ctx.animate(PEANUT, 'pull');
  up(ctx, 'noserim');
  await Promise.all([ctx.walkTo(DAD, row[0].at.x, row[0].at.y), (async () => (await sevenDown(ctx, P(596, 437)), await ctx.walkTo(SEVEN, row[1].at.x, row[1].at.y)))()]);
  ctx.face(DAD, 'right');
  ctx.face(SEVEN, 'right');
  const line = [PEANUT, KIT, DAD, SEVEN];
  const x0 = line.map((id) => ctx.actor(id).x);
  const tug = async (by: number, ms: number) => {
    await Promise.all(line.map((id, i) => ctx.tween(ctx.actor(id).sprite, { x: x0[i] - by * (1 + i * 0.35), yoyo: true, ease: 'Sine.easeInOut' }, ms)));
  };
  const tugs = (async () => {
    for (const by of [5, 8, 11]) await tug(by, 420);
  })();
  await voiceAt(ctx, 'everybody', P(420, 330), L.THREE);
  await tugs;
  // PLOPP: out it comes, and down they go.
  stage.capsuleIn = false;
  stage.giant = 'shut';
  show(ctx);
  gone(ctx, 'noserim');
  const cap = lay(ctx, 'capsule', NOSTRIL.x, NOSTRIL.y);
  const fly = ctx.tween(cap, { x: 610, y: 150, angle: 400, ease: 'Quad.easeOut' }, 420);
  void ctx.animate(KIT, null);
  void ctx.animate(PEANUT, null);
  // All on Mrs Twigg: Dad over her feet, Kit on top of him (`on`: her body
  // over the floor, px), Peanut on the knees again, Number Seven in her hair.
  const heap = [
    { id: DAD, to: P(330, 394), angle: -84, on: 0, up: P(334, 398) },
    { id: KIT, to: P(318, 402), angle: -80, on: 34, up: P(412, 416) },
  ];
  const falls = heap.map(async ({ id, to, angle, on: lift }) => {
    const sp = ctx.actor(id).sprite;
    void ctx.tween(sp, { angle, originX: 0.5 - lift / sp.displayWidth }, 480);
    await jump(ctx, id, to, 500, 60);
  });
  const inHair = (async () => {
    await jump(ctx, SEVEN, P(CK.seat.x, CK.seat.y - HAIR), 540, 110);
    rideOn(ctx, SEVEN, P(CK.seat.x, CK.seat.y), HAIR);
  })();
  const onKnees = (async () => {
    await jump(ctx, PEANUT, P(CK.seat.x, CK.seat.y - KNEES), 500, 70);
    rideOn(ctx, PEANUT, CK.seat, KNEES);
  })();
  await Promise.all([fly, ...falls, onKnees, inHair]);
  const st = lay(ctx, 'stars', CK.seat.x, 196);
  await Promise.all([noise(ctx, 'plop', 420, 130, 500), ctx.tween(st, { angle: 12, yoyo: true, repeat: 1 }, 300), ctx.tween(cap, { x: 560, y: 404, angle: 800, ease: 'Bounce.easeOut' }, 700)]);
  gone(ctx, 'stars');
  // It rolls to Kit; everybody gets up.
  const rolls = ctx.tween(cap, { x: 516, y: 426, angle: 0, ease: 'Quad.easeOut' }, 1100);
  await Promise.all(
    heap.map(async ({ id, up: at }) => {
      await ctx.tween(ctx.actor(id).sprite, { angle: 0, originX: 0.5, x: at.x, y: at.y }, 380);
      getOff(ctx, id);
      ctx.place(id, at.x, at.y, 'right');
    })
  );
  getOff(ctx, PEANUT);
  ctx.place(PEANUT, CK.seat.x, CK.seat.y - KNEES, 'right');
  getOff(ctx, SEVEN);
  ctx.place(SEVEN, CK.seat.x, CK.seat.y - HAIR, 'right');
  await Promise.all([jump(ctx, PEANUT, P(214, 420), 380, 14), jump(ctx, SEVEN, P(150, 430), 520, 20)]);
  await rolls;
  await move5(ctx, KIT, P(484, 416), 'right'); // (her line clear of Dad's face)
  await say5(ctx, KIT, L.A_CAPSULE);
  gone(ctx, 'capsule');
  stage.giant = null;
  await Promise.all([sevenUp(ctx), move5(ctx, DAD, PARK.dad!, 'left')]);
  c5Party(ctx); // the capsule is Kit's
  ctx.sfx('pickup');
  await ctx.repaint();
  giveTurn(ctx, 'c5Last');
}

/** E4 is down in the square. */
async function lastSneeze(ctx: ScriptContext): Promise<void> {
  closeTurn(ctx, 'c5Last');
  await ctx.cutscene(() => c5Go(ctx, 'square', 'gate', { via: 'last' }));
}

// ---- the flower, the small scenes ----------------------------------------------------------------------------------------------

c5Hooks.sneeze.clockroom = budSneeze;
c5Hooks.tickle.clockroom = async (ctx, pair) => {
  const s = ctx.state;
  if (swapped(s) && newsDue(s)) return tellNews(ctx);
  await swap(ctx, pair);
  const n = sneezes++ % HOME_AGAIN.length;
  if (!swapped(s)) {
    await move5(ctx, DAD, P(400, 420), 'down');
    return say5(ctx, DAD, HOME_AGAIN[n]);
  }
  await say5(ctx, DAD, L.CHEESE);
  await say5(ctx, SEVEN, MOUSE_AGAIN[n]);
};
c5Hooks.turns.c5DadSneeze = dadIsAMouse;
c5Hooks.turns.c5Squeak = onlySqueaks;
c5Hooks.turns.c5Lever = lookAtLever;
c5Hooks.turns.c5Nose = tooShort;
c5Hooks.turns.c5Last = lastSneeze;

c5Hooks.enter.clockroom = async (ctx, via) => {
  const s = ctx.state;
  if (!on(s, 'c5In')) return;
  if (hasActor(ctx, 'wanda')) ctx.face('wanda', 'left');
  if (!on(s, 'c5DadSwap') && !on(s, 'once:c5UpHere')) {
    ctx.setFlag('once:c5UpHere');
    await ctx.cutscene(() => whereAmI(ctx));
    return;
  }
  sit(ctx);
  if (via === 'vine' && memberHere(s, PEANUT)) await ctx.cutscene(() => plop(ctx));
};
c5Hooks.exit.clockroom = () => {
  stage = fresh();
};

/** `scene`, as the player's own action. */
const plays = (scene: (ctx: ScriptContext) => Promise<void>): Script => (ctx) => ctx.cutscene(() => scene(ctx));

/** Kit and the flower by the door: before D2 she only has to come near. */
const nearFlower = (line: string): Script => async (ctx) => {
  if (on(ctx.state, 'c5DadSwap')) return say5(ctx, KIT, line);
  await ctx.cutscene(() => dadIsAMouse(ctx));
};
const FLOWER_LOOK = {
  awake: t('It is awake. It looks at my duster.', 'Sie ist wach. Sie schaut meinen Staubwedel an.'),
  asleep: t('Now it is tired. Good night, little flower.', 'Jetzt ist sie müde. Gute Nacht, kleine Blume.'),
};
const FLOWER_TALK = {
  awake: t('Hello, flower! Please sneeze on time.', 'Hallo, Blume! Bitte nies pünktlich.'),
  asleep: t('Sleep well. You are a great help!', 'Schlaf gut. Du bist eine große Hilfe!'),
};
const budLine = (awake: string, asleep: string): Script => async (ctx) => say5(ctx, ctx.state.activeChar, flowerPair(ctx.state) ? awake : asleep);

/** The mice talk football to a real mouse. */
const football: Script = plays(async (ctx) => {
  await voiceAt(ctx, 'micevoice', P(376, 420), L.FOOTBALL);
  await say5(ctx, SEVEN, L.FOOTBALL_YES);
  await say5(ctx, KIT, L.FOOTBALL_KIT);
});
const giantAtTheHole: Script = plays(async (ctx) => {
  await say5(ctx, DAD, L.CHEESE);
  await voiceAt(ctx, 'micevoice', P(376, 420), L.GIANT_MOUTH);
});
const biteTheClock: Script = plays(async (ctx) => {
  await say5(ctx, DAD, L.CHEESE);
  await say5(ctx, KIT, L.NOT_A_CHEESE);
});

/** The cheese goes up over the lever: it works on one head only. */
const cheeseUp: Script = async (ctx) => {
  // First the news of the mice: without it nobody knows what the lever is for.
  if (newsDue(ctx.state)) return ctx.cutscene(() => tellNews(ctx));
  if (swapped(ctx.state) === 'dad') return ctx.cutscene(() => pullLever(ctx));
  await ctx.cutscene(async () => {
    await Promise.all([move5(ctx, DAD, P(752, 384), 'right'), move5(ctx, SEVEN, P(780, 437), 'right'), holdUp(ctx, 'stick')]);
    await say5(ctx, DAD, L.DAD_NO_CHEESE);
    const sp = ctx.actor(SEVEN).sprite;
    for (let i = 0; i < 2; i++) await jump(ctx, SEVEN, P(sp.x, sp.y), 260, 24);
    await say5(ctx, SEVEN, L.SEVEN_TOO_HIGH);
    await holdDown(ctx, 'stick');
  });
  await wrong5(t('The mouse wants it. But Dad has got the arms!', 'Die Maus will ihn. Aber Papa hat die Arme!'), 7)(ctx);
};
const noInterest: Script = async (ctx) => {
  await say5(ctx, DAD, t('Cheese?', 'Käse?'));
  await say5(ctx, KIT, L.ONLY_FOR_CHEESE);
};

// ---- who says what -----------------------------------------------------------------------------------------------------------------

const DOWN = t('The lever is down. Good lever!', 'Der Hebel ist unten. Guter Hebel!');
const say = (line: string): Script => (ctx) => say5(ctx, ctx.state.activeChar, line);
const byLever = (up: Script, down: string): Script => async (ctx) => (on(ctx.state, 'c5LeverDone') ? say5(ctx, ctx.state.activeChar, down) : up(ctx));

const KIT_NEEDS_IT = wrong5(t('Squeak! (No! He eats it, and then he sleeps. Kit needs it!)', 'Piep! (Nein! Er isst ihn, und dann schläft er. Kit braucht ihn!)'), 6, 7);

/** Kit holds the cheese up to the flower: it smells it, but only the duster makes it sneeze. */
const NO_CHEESE_FLOWER = t('It smells the cheese. But only the duster tickles!', 'Sie riecht den Käse. Aber nur der Staubwedel kitzelt!');

const C5_TABLE: C5Table = {
  flower5: {
    player: {
      lookat: async (ctx) => nearFlower(flowerPair(ctx.state) ? FLOWER_LOOK.awake : FLOWER_LOOK.asleep)(ctx),
      talkto: async (ctx) => nearFlower(flowerPair(ctx.state) ? FLOWER_TALK.awake : FLOWER_TALK.asleep)(ctx),
      use: nearFlower(t("My fingers don't tickle. The duster does!", 'Meine Finger kitzeln nicht. Der Staubwedel schon!')),
      push: nearFlower(t("No. It's friendly to me. I'm friendly to it.", 'Nein. Sie ist freundlich zu mir. Ich bin freundlich zu ihr.')),
      pickup: nearFlower(t("No! It doesn't want to live in a vase. It's free here.", 'Nein! Sie will nicht in einer Vase wohnen. Hier ist sie frei.')),
      onItem: { use: { duster: async (ctx) => (on(ctx.state, 'c5DadSwap') ? tickle(ctx) : nearFlower('')(ctx)), cheesepointer: nearFlower(NO_CHEESE_FLOWER), cheese5: nearFlower(NO_CHEESE_FLOWER) } },
    },
    dad: {
      lookat: t('What a face! It can sing, I know it.', 'Was für ein Gesicht! Sie kann singen, das weiß ich.'),
      talkto: budLine(t('La la la? … Look! It likes me!', 'La la la? … Schau! Sie mag mich!'), t('Shhh. I sing it a quiet song. In my head.', 'Pssst. Ich singe ihr ein leises Lied. Im Kopf.')),
      use: t('Kit has got the duster. I have got the voice.', 'Kit hat den Staubwedel. Ich habe die Stimme.'),
    },
    numberseven: {
      lookat: t('Squeak. (One ACHOO and I have got long legs!)', 'Piep. (Ein HATSCHI und ich habe lange Beine!)'),
      talkto: t('Squeak! (Hey, flower! Sneeze! I want to be BIG!)', 'Piep! (He, Blume! Nies! Ich will GROSS sein!)'),
      use: t("Squeak! (My tail tickles nobody. Where's the duster?)", 'Piep! (Mein Schwanz kitzelt keinen. Wo ist der Staubwedel?)'),
    },
    'dad@numberseven': {
      lookat: t('Squeak! (It has got my body! Give it back!)', 'Piep! (Sie hat meinen Körper! Gib ihn zurück!)'),
      talkto: t('Squeak! (Please, flower! I want my big shoes back!)', 'Piep! (Bitte, Blume! Ich will meine großen Schuhe zurück!)'),
      use: t("Squeak! (I'm too small to tickle it. Kit!)", 'Piep! (Ich bin zu klein und kann sie nicht kitzeln. Kit!)'),
    },
    peanut: {
      lookat: t("Toot. (Zzz. It's asleep. It has got a small nose. Like me!)", 'Töröö. (Zzz. Sie schläft. Sie hat eine kleine Nase. Wie ich!)'),
      talkto: t('Toot. (Good night. I say it very quietly.)', 'Töröö. (Gute Nacht. Ich sage es ganz leise.)'),
      use: t('Toot. (No, no. It must sleep now.)', 'Töröö. (Nein, nein. Sie muss jetzt schlafen.)'),
    },
  },
  door5: {
    player: {
      lookat: t('The tower door. Behind it: stairs, stairs and stairs.', 'Die Turmtür. Dahinter: Treppen, Treppen und Treppen.'),
      open: t("No! Now we're up here. Let's stay up here!", 'Nein! Jetzt sind wir hier oben. Lasst uns oben bleiben!'),
      use: t("No! Now we're up here. Let's stay up here!", 'Nein! Jetzt sind wir hier oben. Lasst uns oben bleiben!'),
      talkto: t("Knock, knock! … Nobody. They're all at Mr Bellows's stall.", 'Klopf, klopf! … Keiner da. Die sind alle an Herrn Bellows’ Stand.'),
      close: t("It's shut. Mrs Twigg can sleep well.", 'Sie ist zu. Frau Twigg kann ruhig schlafen.'),
    },
    dad: {
      lookat: t('So many stairs! I have a song for every one.', 'So viele Treppen! Ich habe für jede ein Lied.'),
      use: t('Down? And who sings for Mrs Twigg?', 'Runter? Und wer singt dann für Frau Twigg?'),
      open: t('Down? And who sings for Mrs Twigg?', 'Runter? Und wer singt dann für Frau Twigg?'),
    },
    numberseven: {
      lookat: t('Squeak. (A door for giants.)', 'Piep. (Eine Tür für Riesen.)'),
      use: t('Squeak! (Go home? A hero never goes home before twelve!)', 'Piep! (Nach Hause? Ein Held geht nie vor zwölf nach Hause!)'),
    },
    'dad@numberseven': {
      lookat: t('Squeak! (This door is as big as a house!)', 'Piep! (Diese Tür ist so groß wie ein Haus!)'),
      use: t('Squeak! (So many stairs. With THESE legs? Never!)', 'Piep! (So viele Treppen. Mit DIESEN Beinen? Niemals!)'),
    },
    peanut: {
      lookat: t('Toot. (Stairs? No, no. I travel by nose!)', 'Töröö. (Treppen? Nein, nein. Ich reise mit der Nase!)'),
      use: t('Toot! (The guard is down there. He says: no animals. Shhh!)', 'Töröö! (Der Wächter ist da unten. Er sagt: keine Tiere. Pssst!)'),
    },
  },
  sign5: {
    player: { lookat: t('"Don\'t touch!" Mrs Twigg loves this sign.', '„Nicht anfassen!“ Frau Twigg liebt dieses Schild.'), use: t("It says: don't touch. So I don't touch it.", 'Da steht: nicht anfassen. Also fasse ich es nicht an.') },
    dad: { lookat: t('"Don\'t touch!" It says nothing about singing!', '„Nicht anfassen!“ Da steht nichts über Singen!') },
    numberseven: { lookat: t("Squeak. (I can't read. But I like the red bit.)", 'Piep. (Ich kann nicht lesen. Aber ich mag das Rote.)') },
    'dad@numberseven': { lookat: t('Squeak! (Such big letters! No, wait. I am small.)', 'Piep! (So große Buchstaben! Nein, warte. Ich bin klein.)') },
    peanut: { lookat: t('Toot? (Can I eat it? … No.)', 'Töröö? (Kann ich das essen? … Nein.)') },
  },
  stairs: {
    player: {
      lookat: t('Mrs Twigg sits there. She holds the stairs, and the stairs hold her.', 'Da sitzt Frau Twigg. Sie hält die Treppe fest, und die Treppe hält sie fest.'),
      use: t("I can't go up. A teacher is in the way.", 'Ich kann nicht hoch. Da ist eine Lehrerin im Weg.'),
    },
    dad: { lookat: t('A small stage! For Mrs Twigg and me!', 'Eine kleine Bühne! Für Frau Twigg und mich!'), use: t("Mrs Twigg doesn't want me next to her.", 'Frau Twigg will mich nicht neben sich haben.') },
    numberseven: { lookat: t('Squeak. (Four mountains. Easy!)', 'Piep. (Vier Berge. Leicht!)'), use: t('Squeak? (Over HER shoes? She has got very strict shoes.)', 'Piep? (Über IHRE Schuhe? Sie hat sehr strenge Schuhe.)') },
    'dad@numberseven': { lookat: t('Squeak. (One step is as big as my bed!)', 'Piep. (Eine Stufe ist so groß wie mein Bett!)') },
    peanut: { lookat: t('Toot. (Mrs Twigg sits there. She is soft. I know it now.)', 'Töröö. (Da sitzt Frau Twigg. Sie ist weich. Das weiß ich jetzt.)') },
  },
  clockmice: {
    player: {
      lookat: t('A mouse hole! I can hear small voices.', 'Ein Mauseloch! Ich höre kleine Stimmen.'),
      talkto: t("Hello, mice! … Squeak, squeak. I don't know that word.", 'Hallo, Mäuse! … Piep, piep. Das Wort kenne ich nicht.'),
      use: wrong5(t('My hand is too big. That is a job for a mouse.', 'Meine Hand ist zu groß. Das ist ein Job für eine Maus.'), 6),
      onItem: { use: { duster: t('They clean their own house, thank you.', 'Die putzen ihr Haus selbst, danke.'), pointer5: t("No! That's rude. I knock first.", 'Nein! Das ist unhöflich. Ich klopfe erst an.'), cheese5: t('It IS their cheese. I need it now.', 'Das IST ihr Käse. Ich brauche ihn jetzt.') } },
    },
    dad: {
      lookat: t('A little hole. And little voices! Are they singing?', 'Ein kleines Loch. Und kleine Stimmen! Singen sie?'),
      talkto: t('Hello in there! … They say Squeak. I say La la la.', 'Hallo da drin! … Sie sagen Piep. Ich sage La la la.'),
      use: wrong5(t("I'm too big. I need to be… a mouse!", 'Ich bin zu groß. Ich muss … eine Maus sein!'), 6),
    },
    numberseven: { lookat: t("Squeak! (Clock mice! Nice people. Bad at football.)", 'Piep! (Uhrenmäuse! Nette Leute. Schlecht im Fußball.)'), talkto: football, use: football },
    'dad@numberseven': {
      lookat: t('Squeak! (A door in my size! At last!)', 'Piep! (Eine Tür in meiner Größe! Endlich!)'),
      talkto: async (ctx) => goIn(ctx),
      use: async (ctx) => goIn(ctx),
    },
    'numberseven@dad': { lookat: t('Cheese…', 'Käse …'), talkto: giantAtTheHole, use: giantAtTheHole },
    peanut: {
      lookat: t('Toot? (Two eyes! Hello, eyes!)', 'Töröö? (Zwei Augen! Hallo, Augen!)'),
      talkto: t('Toot! (Hello, mice! I am in a clock!)', 'Töröö! (Hallo, Mäuse! Ich bin in einer Uhr!)'),
      use: t('Toot! (My trunk is NOT for mouse holes. Only for noses!)', 'Töröö! (Mein Rüssel ist NICHT für Mauselöcher. Nur für Nasen!)'),
    },
  },
  clockface: {
    player: {
      lookat: t("Big Ben from behind! It's five to twelve. Or five past… something.", 'Big Ben von hinten! Es ist fünf vor zwölf. Oder fünf nach … irgendwas.'),
      use: wrong5(t("It doesn't open with my hands. But there's a lever!", 'Mit meinen Händen geht sie nicht auf. Aber da ist ein Hebel!'), 7),
      open: wrong5(t("It doesn't open with my hands. But there's a lever!", 'Mit meinen Händen geht sie nicht auf. Aber da ist ein Hebel!'), 7),
      talkto: t('Hello, Big Ben! … BONG is all it says.', 'Hallo, Big Ben! … BONG ist alles, was er sagt.'),
      onItem: { use: { pointer5: t('No! Mrs Twigg points at clocks. She doesn\'t break them.', 'Nein! Frau Twigg zeigt auf Uhren. Sie macht sie nicht kaputt.') } },
    },
    dad: {
      lookat: t('Behind that glass is all London. ALL of it! Oh dear.', 'Hinter dem Glas ist ganz London. GANZ London! Oje.'),
      use: t("Open it? Then they can SEE me! … I'm fine here.", 'Aufmachen? Dann SEHEN sie mich ja! … Mir geht es hier gut.'),
    },
    numberseven: {
      lookat: t('Squeak! (Round and yellow. It is a CHEESE! … No. A clock.)', 'Piep! (Rund und gelb. Das ist ein KÄSE! … Nein. Eine Uhr.)'),
      use: t('Squeak! (I push and push. … It says BONG.)', 'Piep! (Ich drücke und drücke. … Sie sagt BONG.)'),
    },
    'dad@numberseven': {
      lookat: t("Squeak! (London can't see me now. I'm too small! Hooray!)", 'Piep! (Jetzt sieht mich London nicht. Ich bin zu klein! Hurra!)'),
      use: t('Squeak! (One small mouse, one big clock. No chance.)', 'Piep! (Eine kleine Maus, eine große Uhr. Keine Chance.)'),
    },
    'numberseven@dad': { lookat: biteTheClock, use: biteTheClock, talkto: biteTheClock },
  },
  view5: {
    player: {
      lookat: t('London! I can see our school! It looks nice from here.', 'London! Ich kann unsere Schule sehen! Von hier sieht sie nett aus.'),
      use: t("No, thank you. It's a long way down.", 'Nein, danke. Da geht es weit runter.'),
      close: t('Not now! The flower wants to look in.', 'Nicht jetzt! Die Blume will reinschauen.'),
      talkto: t('HELLO, LONDON! … Three pigeons say hello.', 'HALLO, LONDON! … Drei Tauben sagen Hallo.'),
    },
    peanut: {
      lookat: t('Toot! (Everything is so small! Now I am the BIG one!)', 'Töröö! (Alles ist so klein! Jetzt bin ich der GROSSE!)'),
      use: t("Toot. (Elephants can't fly. I know it.)", 'Töröö. (Elefanten können nicht fliegen. Das weiß ich.)'),
      talkto: t('TOOT! (Hello, London! It is me!)', 'TÖRÖÖ! (Hallo, London! Ich bin es!)'),
    },
  },
  lever: {
    player: {
      lookat: byLever(wrong5(t("A big lever! It's very high up.", 'Ein großer Hebel! Er ist sehr weit oben.'), 7), DOWN),
      use: byLever(wrong5(t("I can't reach it. My arms are too short!", 'Ich komme nicht dran. Meine Arme sind zu kurz!'), 7), DOWN),
      pull: byLever(wrong5(t("I can't reach it. My arms are too short!", 'Ich komme nicht dran. Meine Arme sind zu kurz!'), 7), DOWN),
      push: byLever(wrong5(t("I can't reach it. My arms are too short!", 'Ich komme nicht dran. Meine Arme sind zu kurz!'), 7), DOWN),
      talkto: byLever(say(t('Come down, lever! … It has got no ears.', 'Komm runter, Hebel! … Er hat keine Ohren.')), t('Thank you, lever! … It says nothing. It is tired.', 'Danke, Hebel! … Er sagt nichts. Er ist müde.')),
      onItem: {
        use: {
          cheesepointer: cheeseUp,
          pointer5: async (ctx) => {
            await ctx.cutscene(async () => {
              if (hasActor(ctx, DAD) && ctx.actor(DAD).x > 760) await move5(ctx, DAD, P(752, 384), 'right');
              await holdUp(ctx, 'stickbare');
              await ctx.wait(500);
              await holdDown(ctx, 'stickbare');
            });
            await wrong5(t("I can touch it with the pointer. But I can't PULL it.", 'Mit dem Zeigestock komme ich dran. Aber ich kann nicht ZIEHEN.'), 7)(ctx);
          },
          cheese5: wrong5(t("A lever doesn't eat cheese. But I know somebody who does…", 'Ein Hebel isst keinen Käse. Aber ich kenne jemanden, der Käse isst …'), 7),
          duster: t("It's a lever. It doesn't sneeze.", 'Das ist ein Hebel. Der niest nicht.'),
        },
      },
    },
    dad: { lookat: wrong5(L.I_CANT, 7), use: wrong5(L.I_CANT, 7), pull: wrong5(L.I_CANT, 7), push: wrong5(L.I_CANT, 7) },
    numberseven: { lookat: wrong5(L.ONLY_SHORT, 7), use: wrong5(L.ONLY_SHORT, 7), pull: wrong5(L.ONLY_SHORT, 7), push: wrong5(L.ONLY_SHORT, 7) },
    'dad@numberseven': {
      lookat: t('Squeak. (The lever is far, far up. Like a star.)', 'Piep. (Der Hebel ist weit, weit oben. Wie ein Stern.)'),
      use: wrong5(t("Squeak! (Now I'm afraid AND short! Wonderful.)", 'Piep! (Jetzt habe ich Angst UND bin klein! Wunderbar.)'), 7),
      pull: wrong5(t("Squeak! (Now I'm afraid AND short! Wonderful.)", 'Piep! (Jetzt habe ich Angst UND bin klein! Wunderbar.)'), 7),
    },
    'numberseven@dad': { lookat: noInterest, use: noInterest, pull: noInterest, push: noInterest },
    peanut: { lookat: t('Toot. (The lever is down. The window is open. Good.)', 'Töröö. (Der Hebel ist unten. Das Fenster ist offen. Gut.)'), use: t('Toot! (No! The window must stay open!)', 'Töröö! (Nein! Das Fenster muss offen bleiben!)') },
  },
  bignose: {
    player: {
      lookat: async (ctx) => {
        const s = ctx.state;
        if (on(s, 'c5CapsuleOut')) return lastSneeze(ctx);
        if (!on(s, 'c5NoseSeen')) return ctx.cutscene(() => tooShort(ctx));
        await say5(ctx, KIT, t('Something white is in there. Very deep!', 'Da ist etwas Weißes drin. Ganz tief!'));
      },
      use: async (ctx) => kitAtNose(ctx),
      pull: async (ctx) => kitAtNose(ctx),
      pickup: async (ctx) => kitAtNose(ctx),
      talkto: t('Hello, big flower! Please wait with your sneeze!', 'Hallo, große Blume! Bitte warte mit deinem Nieser!'),
      push: t('Never push a nose. Not a nose as big as THIS.', 'Eine Nase darf man nie schubsen. Nicht so eine GROSSE.'),
      onItem: { use: { duster: t('NO! Not THIS nose! Bye-bye, London!', 'NEIN! Nicht DIESE Nase! Tschüss, London!') } },
    },
    peanut: {
      lookat: t('Toot! (What a nose! It is my new hero.)', 'Töröö! (Was für eine Nase! Sie ist mein neuer Held.)'),
      talkto: t('Toot! (Hello, nose! From nose to nose!)', 'Töröö! (Hallo, Nase! Von Nase zu Nase!)'),
      use: async (ctx) => peanutAtNose(ctx),
      pull: async (ctx) => peanutAtNose(ctx),
      pickup: async (ctx) => peanutAtNose(ctx),
      push: t("Toot. (I don't push. I PULL!)", 'Töröö. (Ich schubse nicht. Ich ZIEHE!)'),
    },
  },
  vinenose5: {
    player: {
      lookat: t('A little nose on a long vine. It goes down to the square.', 'Eine kleine Nase an einer langen Ranke. Sie geht runter bis zum Platz.'),
      use: t('It smells my hand. … No. It wants something better.', 'Sie riecht an meiner Hand. … Nein. Sie will etwas Besseres.'),
      talkto: t('Sniff? I say it, too: Sniff!', 'Schnüff? Ich sage es auch: Schnüff!'),
      onItem: { use: { duster: t('One sneeze, and Mrs Twigg gets it all. No!', 'Ein Nieser, und Frau Twigg kriegt alles ab. Nein!') } },
    },
    peanut: {
      lookat: t('Toot! (That is my slide! It is the best slide in London!)', 'Töröö! (Das ist meine Rutsche! Die beste Rutsche in London!)'),
      use: t('Toot! (Again! Again! … Later. First the big nose!)', 'Töröö! (Noch mal! Noch mal! … Später. Erst die große Nase!)'),
      talkto: t('Toot! (Thank you, little nose! You are fun!)', 'Töröö! (Danke, kleine Nase! Du bist lustig!)'),
    },
  },
  gears5: {
    player: { lookat: t('Big wheels, small wheels. Tick, tock, all day long.', 'Große Räder, kleine Räder. Tick, tack, den ganzen Tag.'), use: t("No! My school tie is my favourite… No, it isn't. But no!", 'Nein! Meine Schulkrawatte ist mir … Nein, ist sie nicht. Aber nein!'), push: t('They turn without me. How nice!', 'Die drehen sich ohne mich. Wie nett!') },
    dad: { lookat: t('Tick, tock, tick, tock. That is my new drummer!', 'Tick, tack, tick, tack. Das ist mein neuer Schlagzeuger!'), use: t('My fingers play the guitar. I need them.', 'Meine Finger spielen Gitarre. Ich brauche sie.') },
    numberseven: { lookat: t('Squeak! (A running wheel! And what a big one!)', 'Piep! (Ein Laufrad! Und so ein großes!)'), use: t('Squeak! (Run, run, run! … I am still here.)', 'Piep! (Lauf, lauf, lauf! … Ich bin immer noch hier.)') },
    'dad@numberseven': { lookat: t('Squeak! (One wrong step and I am a very flat Viking!)', 'Piep! (Ein falscher Schritt und ich bin ein sehr flacher Wikinger!)') },
    'numberseven@dad': { lookat: biteTheClock, use: biteTheClock },
    peanut: { lookat: t('Toot. (Round and round and round. … I must sit down.)', 'Töröö. (Rundherum und rundherum. … Ich muss mich hinsetzen.)'), use: t('Toot! (My trunk is no toy!)', 'Töröö! (Mein Rüssel ist kein Spielzeug!)') },
  },
  pendulum5: {
    player: { lookat: t('Tick. Tock. Left. Right. It is never bored.', 'Tick. Tack. Links. Rechts. Ihm ist nie langweilig.'), use: t('No! Then all London is late for lunch.', 'Nein! Dann kommt ganz London zu spät zum Mittagessen.'), push: t('No! Then all London is late for lunch.', 'Nein! Dann kommt ganz London zu spät zum Mittagessen.') },
    dad: { lookat: t('Left, right, left, right. It dances better than me!', 'Links, rechts, links, rechts. Es tanzt besser als ich!') },
    numberseven: { lookat: t('Squeak. (Left. Right. Left. … I am so tired…)', 'Piep. (Links. Rechts. Links. … Ich bin so müde …)'), use: t("Squeak! (A football that hangs! That's not fair!)", 'Piep! (Ein Fußball, der hängt! Das ist unfair!)') },
    'dad@numberseven': { lookat: t('Squeak! (A golden moon! It comes! … It goes!)', 'Piep! (Ein goldener Mond! Er kommt! … Er geht!)') },
    peanut: { lookat: t('Toot. (Bye. Hello. Bye. Hello. Bye.)', 'Töröö. (Tschüss. Hallo. Tschüss. Hallo. Tschüss.)') },
  },
  lamp5: {
    player: {
      lookat: async (ctx) => say5(ctx, KIT, broken(ctx.state) ? t("It's broken. Lamps don't like Dad's high notes.", 'Sie ist kaputt. Lampen mögen Papas hohe Töne nicht.') : t('An old lamp. I hope nobody sings very high.', 'Eine alte Lampe. Hoffentlich singt keiner sehr hoch.')),
      use: async (ctx) => say5(ctx, KIT, broken(ctx.state) ? t("It's hot. And it has got sharp teeth now.", 'Sie ist heiß. Und jetzt hat sie scharfe Zähne.') : t("It's hot. I don't touch it.", 'Sie ist heiß. Die fasse ich nicht an.')),
    },
    dad: { lookat: t('Oops. My voice is TOO good.', 'Ups. Meine Stimme ist ZU gut.') },
    numberseven: { lookat: t('Squeak! (Not me! I only sing football songs!)', 'Piep! (Ich war das nicht! Ich singe nur Fußballlieder!)') },
    'dad@numberseven': { lookat: t('Squeak! (I can break a lamp with a SONG!)', 'Piep! (Ich kann mit einem LIED eine Lampe kaputt machen!)') },
    peanut: { lookat: t("Toot? (It's broken. It isn't my fault!)", 'Töröö? (Sie ist kaputt. Ich bin nicht schuld!)') },
  },
  boxes5: {
    player: { lookat: t('Two boxes: BONGS and TEA. Big Ben likes a break, too.', 'Zwei Kisten: BONGS und TEE. Big Ben mag auch mal eine Pause.'), open: t('One BONG at a time is enough, thank you.', 'Ein BONG auf einmal reicht, danke.'), use: byLever(wrong5(t('I climb up… and I am STILL too short for the lever!', 'Ich klettere hoch … und bin IMMER NOCH zu klein für den Hebel!'), 7), t('I climb up… and I am as tall as Dad!', 'Ich klettere hoch … und bin so groß wie Papa!')) },
    dad: { lookat: t('Tea! I like this clock more and more.', 'Tee! Diese Uhr gefällt mir immer besser.'), use: t('From here I can reach the lever. … And London can see me. No!', 'Von hier komme ich an den Hebel. … Und London sieht mich. Nein!') },
    numberseven: { lookat: t('Squeak. (No box with CHEESE on it. Boring.)', 'Piep. (Keine Kiste, auf der KÄSE steht. Langweilig.)') },
    'dad@numberseven': { lookat: t('Squeak! (A box of tea as big as a bus! I am in heaven!)', 'Piep! (Eine Kiste Tee, so groß wie ein Bus! Ich bin im Himmel!)') },
    peanut: { lookat: t('Toot? (No peanuts? … Not one?)', 'Töröö? (Keine Erdnüsse? … Nicht eine?)') },
  },
  c5twigg: {
    player: {
      lookat: t("Her eyes are shut. She isn't here, she says.", 'Ihre Augen sind zu. Sie ist gar nicht da, sagt sie.'),
      talkto: async (ctx) => twiggSays(ctx),
      push: t('I want to be twelve one day. So: no.', 'Ich will mal zwölf werden. Also: nein.'),
      onItem: { use: { duster: async (ctx) => say5(ctx, TWIGG, t('Kit Plum. I can FEEL that.', 'Kit Plum. Ich SPÜRE das.')), pointer5: async (ctx) => say5(ctx, TWIGG, t('Not now. This hand is for the stairs. And this hand is for my eyes.', 'Jetzt nicht. Diese Hand ist für die Treppe. Und diese Hand ist für meine Augen.')) } },
    },
    dad: { lookat: t('She sits there so quietly. She needs a song!', 'Sie sitzt da so still. Sie braucht ein Lied!'), talkto: async (ctx) => say5(ctx, TWIGG, t('No song. No. Thank you.', 'Kein Lied. Nein. Danke.')) },
    numberseven: { lookat: t('Squeak. (She is not afraid of ME. Good.)', 'Piep. (Vor MIR hat sie keine Angst. Gut.)'), talkto: async (ctx) => say5(ctx, TWIGG, t('I can hear a mouse. I can NOT see a mouse. Good.', 'Ich höre eine Maus. Ich SEHE keine Maus. Gut.')) },
    'dad@numberseven': { lookat: t('Squeak! (From here she is as big as Big Ben!)', 'Piep! (Von hier ist sie so groß wie Big Ben!)'), talkto: async (ctx) => say5(ctx, TWIGG, t('That mouse sings like Mr Plum. This is a bad dream.', 'Diese Maus singt wie Herr Plum. Das ist ein böser Traum.')) },
    'numberseven@dad': { talkto: async (ctx) => say5(ctx, TWIGG, t('No cheese here, Mr Plum. Sit down.', 'Hier gibt es keinen Käse, Herr Plum. Setzen Sie sich.')) },
    peanut: { lookat: t('Toot. (She has got very good knees.)', 'Töröö. (Sie hat sehr gute Knie.)'), talkto: async (ctx) => say5(ctx, TWIGG, t('Yes, Peanut. You can sit here again. Later.', 'Ja, Peanut. Du darfst wieder hier sitzen. Später.')) },
  },
  c5dad: {
    player: {
      talkto: async (ctx) => {
        const s = ctx.state;
        // (a state without the scene: he still has to tell it)
        if (newsDue(s) && !swapped(s)) return ctx.cutscene(() => tellNews(ctx));
        if (swapped(s) === 'dad') return say5(ctx, DAD, L.CHEESE);
        if (on(s, 'c5LeverDone')) return say5(ctx, DAD, t('My arms are heroes! And I am only their dad.', 'Meine Arme sind Helden! Und ich bin nur ihr Papa.'));
        if (on(s, 'c5Told')) return say5(ctx, DAD, t('My arms can do it. But my knees say no!', 'Meine Arme können es. Aber meine Knie sagen nein!'));
        return say5(ctx, DAD, t('I can talk to anybody. But not to mice. Not like THIS.', 'Ich kann mit jedem reden. Aber nicht mit Mäusen. SO nicht.'));
      },
      onItem: {
        use: { cheese5: async (ctx) => cheeseForDad(ctx), cheesepointer: async (ctx) => cheeseForDad(ctx), duster: t('He laughs. But he is not a flower.', 'Er lacht. Aber er ist keine Blume.') },
        give: { cheese5: async (ctx) => cheeseForDad(ctx), cheesepointer: async (ctx) => cheeseForDad(ctx) },
      },
    },
    'dad@numberseven': {
      lookat: t('Squeak! (Is that my hair? From behind it is worse!)', 'Piep! (Sind das meine Haare? Von hinten ist es schlimmer!)'),
      onItem: { use: { cheese5: KIT_NEEDS_IT }, give: { cheese5: KIT_NEEDS_IT } },
    },
    numberseven: { lookat: t('Squeak. (Such long arms. I want some, too!)', 'Piep. (So lange Arme. Solche will ich auch!)') },
  },
  c5player: {
    dad: { lookat: t('My girl! She stops a giant flower with a duster!', 'Mein Mädchen! Sie hält eine Riesenblume mit einem Staubwedel auf!'), talkto: async (ctx) => say5(ctx, KIT, t('Sing later, Dad. I must think first!', 'Sing später, Papa. Ich muss erst nachdenken!')) },
    numberseven: { lookat: t('Squeak. (So much hair! I can live in there!)', 'Piep. (So viele Haare! Da kann ich drin wohnen!)'), talkto: async (ctx) => say5(ctx, KIT, t('Squeak? … I must learn Mouse one day.', 'Piep? … Ich muss mal Mäusisch lernen.')) },
    'dad@numberseven': { lookat: t('Squeak! (Kit! You are so TALL today!)', 'Piep! (Kit! Du bist heute so GROSS!)'), talkto: async (ctx) => say5(ctx, KIT, t("Dad? Is that you in there? … You're so cute!", 'Papa? Bist du das da drin? … Du bist so süß!')) },
    'numberseven@dad': { talkto: async (ctx) => say5(ctx, KIT, t("No, Dad. I'm not a cheese.", 'Nein, Papa. Ich bin kein Käse.')) },
    peanut: { lookat: t('Toot! (That is my Kit! The best Kit in London!)', 'Töröö! (Das ist meine Kit! Die beste Kit in London!)'), talkto: async (ctx) => say5(ctx, KIT, t('Hello, my little hero! Can you see that big nose?', 'Hallo, mein kleiner Held! Siehst du die große Nase da?')) },
  },
  wanda: {
    dad: { lookat: t('Wanda sees everything. She always has a plan!', 'Wanda sieht alles. Sie hat immer einen Plan!') },
    numberseven: { lookat: t('Squeak! (My Wanda! Her head is my sofa.)', 'Piep! (Meine Wanda! Ihr Kopf ist mein Sofa.)') },
    'dad@numberseven': { lookat: t('Squeak! (Wanda, please look down! I am here!)', 'Piep! (Wanda, bitte schau runter! Ich bin hier!)') },
    peanut: { lookat: t('Toot. (Wanda! Has she got peanuts? … No.)', 'Töröö. (Wanda! Hat sie Erdnüsse? … Nein.)') },
  },
  c5numberseven: {
    dad: { lookat: t('What a small Viking! He needs a small helmet.', 'Was für ein kleiner Wikinger! Er braucht einen kleinen Helm.') },
    'numberseven@dad': { lookat: t('Cheese!', 'Käse!') },
  },
};

function goIn(ctx: ScriptContext): Promise<void> {
  if (!on(ctx.state, 'c5MiceTold')) return ctx.cutscene(() => clockMice(ctx));
  return say5(ctx, SEVEN, t('Squeak! (They want three more songs. Not now!)', 'Piep! (Sie wollen noch drei Lieder. Jetzt nicht!)'));
}
function kitAtNose(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (on(s, 'c5CapsuleOut')) return lastSneeze(ctx);
  if (!on(s, 'c5NoseSeen')) return ctx.cutscene(() => tooShort(ctx));
  return Promise.resolve(wrong5(t('My arm is too short. This is a job for a trunk!', 'Mein Arm ist zu kurz. Das ist ein Job für einen Rüssel!'), 8, 9)(ctx)) as Promise<void>;
}
function peanutAtNose(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'c5CapsuleOut')) return lastSneeze(ctx);
  return upToTheNose(ctx);
}
/** The cheese right in front of him: too easy, and nobody pulls the lever then. */
async function cheeseForDad(ctx: ScriptContext): Promise<void> {
  if (swapped(ctx.state) !== 'dad') return say5(ctx, DAD, L.DAD_NO_CHEESE);
  await say5(ctx, DAD, L.CHEESE);
  await wrong5(t('No, not here! UP there!', 'Nein, nicht hier! Da OBEN!'), 7)(ctx);
}
const TWIGG_LINES = [
  t('Shhh. I am in my garden. It is on the GROUND.', 'Pssst. Ich bin in meinem Garten. Der ist auf dem BODEN.'),
  t('Is it Wednesday? No? Then ask me on Wednesday.', 'Ist es Mittwoch? Nein? Dann frag mich am Mittwoch.'),
  t('Seven times seven is forty-nine. Numbers help me.', 'Sieben mal sieben ist neunundvierzig. Zahlen helfen mir.'),
];
let twiggLine = 0;
const twiggSays = (ctx: ScriptContext) => say5(ctx, TWIGG, TWIGG_LINES[twiggLine++ % TWIGG_LINES.length]);

const OWN: HotspotDef[] = [
  { id: 'gears5', name: t('gears', 'Zahnräder'), rect: { x: 190, y: 28, w: 204, h: 162 }, walkTo: P(330, 366), facing: 'up' },
  { id: 'lamp5', name: t('lamp', 'Lampe'), rect: { x: 722, y: 66, w: 46, h: 62 }, walkTo: P(744, 380), facing: 'up' },
  { id: 'sign5', name: t('sign', 'Schild'), rect: box(CK.sign), walkTo: P(66, 372), facing: 'up' },
  { id: 'door5', name: t('door', 'Tür'), rect: box(CK.door), walkTo: P(56, 368), facing: 'up' },
  { id: 'flower5', name: t('flower', 'Blume'), rect: box(CK.flower), walkTo: P(168, 372), facing: 'left' },
  { id: 'stairs', name: t('stairs', 'Treppe'), rect: box(CK.stairs), walkTo: P(300, 372), facing: 'left' },
  { id: 'clockface', name: t('clock', 'Uhr'), rect: { x: CK.face.cx - 150, y: CK.face.cy - 150, w: 300, h: 296 }, walkTo: P(520, 366), facing: 'up', visible: (s) => !on(s, 'c5LeverDone') },
  { id: 'clockmice', name: t('mouse hole', 'Mauseloch'), rect: box(CK.mice), walkTo: P(380, 362), facing: 'up' },
  { id: 'view5', name: t('window', 'Fenster'), rect: { x: 410, y: 30, w: 296, h: 90 }, walkTo: P(640, 366), facing: 'up', visible: (s) => on(s, 'c5LeverDone') },
  { id: 'bignose', name: t('big nose', 'große Nase'), rect: { x: 440, y: 120, w: 240, h: 206 }, walkTo: P(KIT_AT_NOSE.x, 366), facing: 'up', visible: (s) => on(s, 'c5LeverDone') && !on(s, 'c5Sneezed'), defaultVerb: 'use' },
  { id: 'vinenose5', name: t('little nose', 'kleine Nase'), rect: { x: 176, y: 100, w: 92, h: 92 }, walkTo: P(276, 372), facing: 'left', visible: (s) => on(s, 'c5LeverDone') },
  { id: 'boxes5', name: t('boxes', 'Kisten'), rect: box(CK.ledge), walkTo: P(752, 370), facing: 'up' },
  { id: 'pendulum5', name: t('pendulum', 'Pendel'), rect: { x: 896, y: 140, w: 60, h: 172 }, walkTo: P(918, 372), facing: 'up' },
  { id: 'lever', name: t('lever', 'Hebel'), rect: box(CK.leverSpot), walkTo: P(812, 372), facing: 'up' },
];

const spots = lazy5(() => c5Hotspots({ own: OWN, table: C5_TABLE }));

// ---- life in the room --------------------------------------------------------------------------------------------------------------

/** The gears turn, tooth by tooth, on the music's beat. */
const gearsTurn: AmbientDef = {
  every: [500, 500],
  run: async (ctx) => {
    await Promise.all(
      GEARS.map((g) => {
        const o = ctx.layerObj(g.id);
        return ctx.tween(o, { angle: o.angle + (g.turn * 360) / g.teeth / 2, ease: 'Quad.easeOut' }, 200, { skippable: false });
      })
    );
  },
};
let side = 1;
/** Left, right: every second beat (it hangs behind the gear). */
const swings: AmbientDef = {
  every: [40, 40],
  run: async (ctx) => {
    side = -side;
    await ctx.tween(ctx.layerObj('pendulum'), { angle: side * 4.5, ease: 'Sine.easeInOut' }, 950, { skippable: false });
  },
};
/** Both flowers breathe, look round and blink. */
const breathes: AmbientDef = {
  every: [700, 1100],
  run: async (ctx) => {
    stage.breath = 1 - stage.breath;
    const r = Math.random();
    const s = ctx.state;
    if (!stage.bud && !stage.giant && r < 0.3) {
      if (on(s, 'c5LeverDone')) stage.giant = 'blink';
      else stage.bud = 'blink';
      show(ctx);
      const mine = stage;
      await new Promise((done) => ctx.scene.time.delayedCall(140, done));
      if (mine !== stage) return;
      if (stage.giant === 'blink') stage.giant = null;
      if (stage.bud === 'blink') stage.bud = null;
    }
    showFlowers(ctx);
  },
};
function showFlowers(ctx: ScriptContext): void {
  const s = ctx.state;
  for (const b of BUDS) ctx.layerObj(`bud-${b}`).setVisible(budPic(s) === b);
  for (const g of GIANTS) ctx.layerObj(`giant-${g}`).setVisible(giantIn(s) && giantPic() === g);
}
/** Dust in the light. */
const motes: AmbientDef[] = MOTES.map((i) => ({
  every: [600, 4200] as [number, number],
  run: async (ctx: ScriptContext) => {
    const o = ctx.layerObj(`mote${i}`);
    o.setPosition(330 + Math.random() * 420, 180 + Math.random() * 200).setAlpha(0);
    const [x, y] = [o.x - 20 - Math.random() * 50, o.y - 16 + Math.random() * 60];
    await ctx.tween(o, { x: (o.x + x) / 2, y: (o.y + y) / 2, alpha: 0.75 }, 1600, { skippable: false });
    await ctx.tween(o, { x, y, alpha: 0 }, 1600, { skippable: false });
  },
}));
/** The mice look out, blink, and are gone when somebody comes. */
const eyesBlink: AmbientDef = {
  every: [1800, 5200],
  run: async (ctx) => {
    const o = ctx.layerObj('eyes5');
    const near = Math.abs(ctx.player.x - 376) < 60;
    o.setVisible(!near && Math.random() < 0.75);
    if (!o.visible) return;
    await ctx.tween(o, { scaleY: 0.1, yoyo: true }, 70, { skippable: false });
    o.setScale(1);
  },
};
/** A pigeon's shadow flies past behind the glass. */
const pigeons: AmbientDef = {
  every: [6000, 13000],
  run: async (ctx) => {
    if (open(ctx.state)) return;
    const [a, b] = ['pigeon0', 'pigeon1'].map((id) => ctx.layerObj(id));
    const right = Math.random() < 0.5;
    const o = { k: 0 };
    const y = 110 + Math.random() * 90;
    // Only over the glass: the way ends at its rim.
    const half = Math.sqrt(118 ** 2 - (y - CK.face.cy) ** 2);
    const at = () => {
      if (!a.active) return;
      const x = CK.face.cx + (right ? 1 : -1) * (o.k * 2 - 1) * half;
      const up = Math.floor(o.k * 16) % 2 === 0;
      const shown = o.k > 0 && o.k < 1 && !open(engine.state);
      for (const [p, vis] of [[a, up], [b, !up]] as const) p.setOrigin(0.5).setFlipX(!right).setPosition(x, y - Math.sin(o.k * Math.PI) * 14).setAlpha(Math.min(1, o.k * 6, (1 - o.k) * 6)).setVisible(vis && shown);
    };
    await ctx.tween(o, { k: 1, onUpdate: at }, 2600, { skippable: false });
    a.setVisible(false);
    b.setVisible(false);
  },
};

const room: RoomDef = {
  id: 'clockroom',
  name: t('the clock room', 'das Uhrenzimmer'),
  size: { w: CK.w, h: CK.h },
  layers: LAYERS,
  walkArea: [P(10, 356), P(950, 356), P(954, 444), P(6, 444)],
  scaling: { yTop: 356, scaleTop: 0.96, yBottom: 444, scaleBottom: 1.12 },
  entries: { door: { x: 70, y: 400, facing: 'right' }, vine: { x: 300, y: 414, facing: 'right' } },
  get music() {
    return c5Music(engine.state, 'clockroom');
  },
  assets: withC5Casts({}, 'clockroom'),
  actors: withC5Actors([]),
  get hotspots() {
    return spots();
  },
  ambients: [...C5_AMBIENTS, gearsTurn, swings, breathes, eyesBlink, pigeons, ...motes],
  onEnter: async (ctx) => {
    dropTurn();
    stage = fresh();
    for (const g of GEARS) ctx.layerObj(g.id).setOrigin(0.5).setPosition(g.x, g.y);
    const p = PENDULUM_BOX;
    ctx.layerObj('pendulum').setOrigin(0.5, (CK.pendulum.y - p.y) / p.h).setPosition(CK.pendulum.x, CK.pendulum.y);
    show(ctx);
    await c5Enter(ctx, 'clockroom');
  },
  onExit: (ctx) => c5Exit(ctx, 'clockroom'),
};

export const CLOCKROOM: RoomModule = { room, dialogs: { nosepull: NOSEPULL } };
