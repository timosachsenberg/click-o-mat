import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { Layer, type DialogChoice, type DialogDef, type Facing, type HotspotDef, type LayerDef, type RoomDef, type Vec2 } from '../../engine/types';
import { BELLOWS_HAIR_ACTOR } from '../art/cast/bellows';
import { DAD_CAST } from '../art/cast/dad';
import { GRANDMA_WATER_CAST, GRANDMA_WATER_ROSE } from '../art/cast/grandma';
import { TWIGG_ROOF_CAST } from '../art/cast/twigg';
import {
  BIGDROP_BOX,
  BLAST_BOX,
  CROWD_BOX,
  CROWD_FRAMES,
  CUCKOO_BOX,
  CROWDSTILL_FRAMES,
  FLAT_BOX,
  FLAT_FACE,
  DRUM_BOX,
  FOAM_BOX,
  H,
  LID_BOX,
  MANE_BOX,
  MANE_FACE,
  MUM_BOX,
  NOTES_BOX,
  PARAPET_BOX,
  PEANUTIN_BOX,
  PENCIL_BOX,
  PIGEONS_BOX,
  PIGEON_BOX,
  PLANTSLEEP_BOX,
  PLANT_BOX,
  PLANT_FRAMES,
  PLANT_GROW,
  POTSFRONT_BOX,
  PYJAMA_BOX,
  PYJAMA_FRAMES,
  RAIN_FRAMES,
  RF,
  SPLAT_BOX,
  STUCK_BOX,
  STUCK_FRAMES,
  TILES_BOX,
  TOMATOES_BOX,
  W,
  WATER_BOX,
  ZZZ_BOX,
  bigDropArt,
  blastArt,
  cuckooArt,
  drumArt,
  gableArt,
  grainArt,
  lightArt,
  manePuffArt,
  maneFlatArt,
  mumHeadArt,
  notesArt,
  parapetArt,
  peanutInArt,
  pencilArt,
  pigeonArt,
  pigeonsArt,
  plantSleepArt,
  potsFrontArt,
  rainCloudArt,
  rooftopsArt,
  skyArt,
  skyRainArt,
  skylightLidArt,
  skylineArt,
  soapFoamArt,
  splatArt,
  terraceArt,
  tilesArt,
  tomatoesArt,
  waterArcArt,
  zzzArt,
  type Box,
  TWINKLE_BOX,
  blackoutArt,
  windowTwinkleArt,
} from '../art/roof';
import { AWAY, call, closeTurn, dropTurn, easy, giveTurn, placeWanda, sevenSay, turnTaken, wandaHotspot, withC2Actors, withC2Casts } from '../c2';
import { C3_EASY, PHOTO_SEEN, c3Hooks, c3Items, peanutSay } from '../c3';
import { C4_LINES, c4, windowNow } from '../c4';
import { C3_ROOF, C3_ROOF_OUT, C3_ROOF_SUNG, C4_FRESH, CH3_DONE, I3END, I3R, devScene } from '../dev';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * The roof (chapter 3, scene 5; chapter3-spec.md §2.8, §4.2 steps 13–16,
 * §5.10, §6.17–§6.26): the flat roof terrace on top of Kit's house at noon,
 * one screen, the chapter's last room. Art in `art/roof.ts`.
 *
 * The finale in the order it plays:
 * - `roofArrival` (§6.17, `c3Hooks.startRoof`): the trip up, Kit hops down
 *   from the window's crate, Mr Bellows is stuck in the round window with
 *   his new mane (the cuckoo pops out of it);
 * - `splooop` (§6.18, step 13): the soap (or Peanut's tickle) on him, he
 *   shoots into Grandma's tomatoes; Mrs Twigg jogs out with the drum held
 *   over her head, Grandma skates out spinning → turn `c3RoofOut`;
 * - `stageFright` (§6.19): the count-in, QUIET PLEEEASE, Mum in the
 *   skylight, Dad's stage fright;
 * - `atLast` (§6.20, step 14): the watering can to Grandma, the shower, the
 *   splash on Mr Bellows' mane, then the song (§6.21, dialog `vikingsong`,
 *   `songLoop`) with its falling score → turn `c3HighNote`;
 * - `achoo` (§6.22): the high note fails;
 * - `toot` (§6.23, step 16): Peanut in the toy elephant → turn `c3Tag`;
 * - `tagA` (§6.24) → turn `c3Phone` → `tagB` (§6.25): Grandpa's call, the
 *   rain, TO BE CONTINUED…; after it the roof stays playable in the rain.
 *
 * Durable state is flags + repaint (every state variant is a layer of its
 * own with a static picture, so a repaint swaps it in the same frame); the
 * staging layers (alpha 0, no `visible`) are transient and every scene
 * leaves them as it found them. Turns as §6.0: `onEnter` gives them again
 * from the flags (a load), and the song resumes at verse `c3Verse + 1`.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (k: string): boolean => !!engine.state?.getFlag(k);
const flag = (s: GameState, k: string): boolean => !!s.getFlag(k);

// ---- the plan (spec §2.2, §2.8) ------------------------------------------------------

/** Where Kit stands at the round window (the entry). */
const WINDOW_SPOT = P(190, 404);
/** The top of the crate under the window: Kit, Mrs Twigg and Grandma come out there. */
const CRATE_TOP = P(130, 330);
/** The band's spots (feet). */
const SPOT = {
  bellows: P(205, 396),
  dad: P(330, 396),
  twigg: P(440, 380),
  grandma: P(620, 410),
};
/** Kit's stands (spec §2.8, the layout table). */
const STAND = {
  pots: P(208, 410),
  bellows: P(270, 432),
  dad: P(380, 432),
  twigg: P(410, 432),
  drum: P(560, 404),
  grandma: P(566, 424),
  skyline: P(388, 388), // between Dad and Mrs Twigg, not in front of her
  skyline2: P(780, 410),
  skylight: P(780, 410),
  chimney: P(272, 386), // beside Dad, not behind him
  plant: P(560, 390),
  street: P(770, 432), // beside Wanda, not in front of her
  /** Out of Mr Bellows' way once he has landed in the pots (and clear of
   *  Grandma's tomato pots before it). */
  aside: P(278, 432),
  /** Beside the drum, a step behind it: the drum, its hole (and Peanut in
   *  it) stay in view, for the TOOT and the picture after it. */
  toot: P(578, 376),
};
/** The voices (spec §2.2): the window, the flower, the skylight, the street. */
const VOICE: Record<string, Vec2> = {
  cuckoo: P(112, 330),
  bellowsvoice: P(112, 330),
  twiggvoice: P(112, 330),
  grandmavoice: P(112, 330),
  sprout: P(585, 160),
  mumvoice: P(860, 420),
  crowdvoice: P(760, 540),
  classvoice: P(620, 540),
  statue: P(900, 540),
  dollopvoice: P(680, 540),
  everybody: P(450, 430),
};
/** Peanut on the jammed guitar's body, his trunk up at Mr Bellows'
 *  moustache (step 13, the Peanut way). */
const GUITAR = P(130, 292);
/** Peanut's voice in the toy elephant (step 16). */
const PEANUT_DRUM = P(524, 360);

// ---- the state --------------------------------------------------------------------------

const arrived = (s: GameState) => flag(s, 'c3RoofArrived');
const out = (s: GameState) => flag(s, 'c3BellowsOut');
const asleep = (s: GameState) => flag(s, 'c3PlantAsleep');
/** The chapter's end picture: the rain has come (the rest after the turn
 *  `c3Rain` marks it; `chapter3Done` itself is set as the call begins). */
const done = (s: GameState) => flag(s, 'chapter3Done') && flag(s, 'once:c3Rain');
/** Step 16 is open: the ACHOO is over and the plant still sings. */
const endNeeded = (ctx: ScriptContext) => !!ctx.flag('c3HighNoteFailed') && !ctx.flag('c3PlantAsleep');
/** The verse the song is at (right words so far, 0–4). */
const verseOf = (s: GameState): number => Number(s.getFlag('c3Verse') ?? 0) || 0;

/** Nobody is busy: no scene, no dialog, no menu (for the ambients). */
const idle = (ctx: ScriptContext): boolean => !ctx.busy && !engine.dialogMode && !engine.menuOpen;

/**
 * The player's turns (spec §6.0). Five scenes would run over 45 s in one
 * piece at the default text speed (a line stays up 1.225 × the spec's
 * §6.27 time there), so each is split by a turn of its own, and the rest is
 * a scene of its own, marked played by the once key of the same name (in
 * `C3_ONCE_KEYS`): `stuck` (§6.17's stuck-hair gag), `shy` (§6.19's stage
 * fright), `again` (§6.22: the plant sings on), `ten` (§6.24: ten out of
 * ten, MORE) and `rain` (§6.25: the rain, TO BE CONTINUED…). A click that
 * plays the next step itself (the soap in `stuck`, the can in `shy`, Peanut
 * in `again`) closes the turn and marks its rest played.
 */
const TURN = {
  stuck: 'c3Stuck',
  out: 'c3RoofOut',
  shy: 'c3Shy',
  high: 'c3HighNote',
  again: 'c3Again',
  tag: 'c3Tag',
  ten: 'c3Ten',
  phone: 'c3Phone',
  rain: 'c3Rain',
} as const;

/** The rest of a split scene will never play now: its turn closes and its once key is set. */
function restDone(ctx: ScriptContext, key: string): void {
  closeTurn(ctx, key);
  ctx.setFlag(`once:${key}`, true);
}

// ---- lines used in more than one place --------------------------------------------------

const TOOT = t('Toot!', 'Töröö!');
const TOOT_Q = t('Toot?', 'Töröö?');
const LA_LA = t('La la LAAAA!', 'La la LAAAA!');
const SQUEAK = t('Squeak!', 'Piep!');
const ZZZ = t('Zzz…', 'Zzz …');
/** Dad's first line of the song; the plant sings it again and again after the ACHOO. */
const VIKINGS = t('We are Vikings, big and strong!', 'Wir sind Wikinger, groß und stark!');
const DONT_RUN = t("DON'T RUN!", 'NICHT RENNEN!');
const NO_MORE_WATER = t('NO! No MORE water!', 'NEIN! Kein Wasser MEHR!');
const SOLD_OUT = t('MY BEST CUSTOMER! … SORRY. SOLD OUT!', 'MEIN BESTER KUNDE! … TUT MIR LEID. AUSVERKAUFT!');
const RULE_NINE = t("Rule number nine: DON'T wake Kit's mum.", 'Regel Nummer neun: NICHT Kits Mama wecken.');
const DAD_LALA = t('LA LA LAAA!', 'LA LA LAAA!');
const SING_PLEASE = t('Mr Plum! Sing!', 'Herr Plum! Singen Sie!');
const SHHH = t('Shhh!', 'Pssst!');

// ---- small staging helpers --------------------------------------------------------------

type Obj = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | Phaser.GameObjects.TileSprite;
const layer = (ctx: ScriptContext, id: string): Obj => ctx.layerObj(id);
const sprite = (ctx: ScriptContext, id: string) => ctx.layerObj(id) as Phaser.GameObjects.Sprite;

/** Tween a dummy from 0 to 1, calling `step(k)` on every frame — and once
 *  with 1 at the end (also when the scene is fast-forwarded). */
async function run(ctx: ScriptContext, ms: number, step: (k: number) => void, ease = 'Linear'): Promise<void> {
  const o = { k: 0 };
  await ctx.tween(o, { k: 1, ease, onUpdate: () => step(o.k) }, ms);
  step(1);
}

/** An actor jumps from `a` to `b` in an arc `high` px high. */
async function hop(ctx: ScriptContext, id: string, a: Vec2, b: Vec2, ms: number, high: number, facing?: Facing): Promise<void> {
  const act = ctx.actor(id);
  ctx.place(id, a.x, a.y, facing);
  await run(ctx, ms, (k) => {
    act.sprite.x = a.x + (b.x - a.x) * k;
    act.sprite.y = a.y + (b.y - a.y) * k - Math.sin(Math.PI * k) * high;
  });
  ctx.place(id, b.x, b.y, facing);
}

/** A staging layer pops in (alpha 0 → 1), or out. */
const fadeIn = (ctx: ScriptContext, id: string, ms = 250, to = 1) => ctx.tween(layer(ctx, id), { alpha: to }, ms);
const fadeOut = (ctx: ScriptContext, id: string, ms = 250) => ctx.tween(layer(ctx, id), { alpha: 0 }, ms);

/** Every staging layer back to how the room built it (end of a scene; Esc). */
function resetStaging(ctx: ScriptContext): void {
  for (const id of STAGING) {
    const o = layer(ctx, id);
    const def = o.getData('layer') as LayerDef;
    o.setAlpha(0).setScale(1).setAngle(0).setOrigin(0).setPosition(def.x ?? 0, def.y ?? 0);
  }
  layer(ctx, 'drum').setAlpha(1).setPosition(DRUM_BOX.x, DRUM_BOX.y).setDepth(DRUM_DEPTH);
  layer(ctx, 'pigeon').setAlpha(1);
  layer(ctx, 'bellowsstuck').setAlpha(1);
  const d = ctx.actor('dad').sprite;
  if (d.active) d.setAngle(0);
  for (const id of ['streetcrowd', 'streetcrowdstill']) {
    const c = sprite(ctx, id);
    if (c.active) {
      c.y = CROWD_BOX.y;
      c.anims.timeScale = 1;
    }
  }
}

// ---- who says it ------------------------------------------------------------------------

/** Dad says (or, `sing`, sings) a line: in pose `sing` for the song, knees
 *  knocking (`shy`/`shytalk`) while he has stage fright. */
async function dadSay(ctx: ScriptContext, line: string, sing = false): Promise<void> {
  const set = ctx.actor('dad').def.textureSet;
  const has = (pose: string) => ctx.scene.anims.exists(`${set}-${pose}-front`);
  if (sing && has('sing')) {
    await ctx.animate('dad', 'sing', { talk: 'sing' });
    await ctx.say('dad', line);
    await ctx.animate('dad', null);
    return;
  }
  if (ctx.flag('c3DadReady') && !ctx.flag('c3DadWatered') && has('shy')) {
    await ctx.animate('dad', 'shy', { talk: has('shytalk') ? 'shytalk' : 'shy' });
    await ctx.say('dad', line);
    await ctx.animate('dad', null);
    return;
  }
  await ctx.say('dad', line);
}

/** Mrs Twigg says a line: drumming on along (`drum`/`drumtalk`) while the band plays. */
async function twiggSay(ctx: ScriptContext, line: string): Promise<void> {
  const drumming = ctx.flag('c3StageFright') && !ctx.flag('c3PlantAsleep') && ctx.scene.anims.exists('twigg-sit-drumtalk-front');
  if (!drumming) return ctx.say('twigg', line);
  await ctx.animate('twigg', 'drum', { talk: 'drumtalk' });
  await ctx.say('twigg', line);
  await ctx.animate('twigg', null);
}

/** Mr Bellows, stuck in the window, says a line: his arms flap (the
 *  `bellowsstuck` and `bellowsflap` frames swap) while it shows. */
async function stuckSay(ctx: ScriptContext, line: string): Promise<void> {
  const down = layer(ctx, 'bellowsstuck');
  const up = layer(ctx, 'bellowsflap');
  if (!down.visible) return ctx.say('bellowsvoice', line);
  let f = 0;
  const flap = () => {
    f ^= 1;
    up.setAlpha(f);
    down.setAlpha(1 - f);
  };
  flap();
  const ev = ctx.scene.time.addEvent({ delay: 230, loop: true, callback: flap });
  try {
    await ctx.say('bellowsvoice', line);
  } finally {
    ev.remove();
    if (up.active) {
      up.setAlpha(0);
      down.setAlpha(1);
    }
  }
}

/** Kit holds the phone to her ear (or puts it down), as `phonePose` in c2.ts. */
async function phonePose(ctx: ScriptContext, up: boolean): Promise<void> {
  const has = (pose: string) => ctx.scene.anims.exists(`${ctx.player.def.textureSet}-${pose}-front`);
  if (!up || !has('phone')) return ctx.animate('player', null);
  await ctx.animate('player', 'phone', has('phonetalk') ? { talk: 'phonetalk' } : undefined);
}

/** Everybody on the roof looks one way (the "pointing" at Mr Bellows). */
function everybodyFaces(ctx: ScriptContext, f: Facing): void {
  for (const id of ['player', 'dad', 'twigg', 'grandma', 'wanda']) {
    if (ctx.actor(id).x > 0) ctx.face(id, f);
  }
}

/** §6.19 row 10: everybody turns to Mr Bellows and points — Kit's arm
 *  shoots up, Dad flings his arms out (his `sing` frames) — for a beat. */
async function pointAtBellows(ctx: ScriptContext): Promise<void> {
  everybodyFaces(ctx, 'left');
  ctx.face('bellows', 'right');
  const dadSet = ctx.actor('dad').def.textureSet;
  const jobs: Array<Promise<void>> = [ctx.animate('player', 'reach', 700), ctx.wait(700)];
  if (ctx.scene.anims.exists(`${dadSet}-sing-side`)) jobs.push(ctx.animate('dad', 'sing', 700));
  await Promise.all(jobs);
}

/** An actor jolts up in shock (a 12 px jump) while `line` plays. */
async function jolt(ctx: ScriptContext, id: string, line: () => Promise<void>): Promise<void> {
  const s = ctx.actor(id).sprite;
  const y = s.y;
  const up = async () => {
    if (ctx.skipping) return;
    await ctx.tween(s, { y: y - 12, ease: 'Quad.easeOut' }, 130);
    await ctx.tween(s, { y, ease: 'Bounce.easeOut' }, 260);
  };
  await Promise.all([line(), up()]);
  if (s.active) s.y = y;
}

/** The band faces the front again. */
function bandFront(ctx: ScriptContext): void {
  ctx.face('dad', 'down');
  if (ctx.flag('c3BellowsOut')) {
    ctx.face('bellows', 'down');
    ctx.face('twigg', 'down');
    ctx.face('grandma', 'left');
  }
}

// ---- staging pieces ---------------------------------------------------------------------

/** BOOM: the drum jumps 4 px. */
async function boom(ctx: ScriptContext): Promise<void> {
  ctx.sfx('step');
  const d = layer(ctx, 'drum');
  await ctx.tween(d, { y: DRUM_BOX.y - 4, ease: 'Quad.easeOut' }, 80);
  await ctx.tween(d, { y: DRUM_BOX.y, ease: 'Bounce.easeOut' }, 170);
  d.y = DRUM_BOX.y;
}

/** A drum roll on the toy elephant (§6.22). */
async function drumRoll(ctx: ScriptContext, ms: number): Promise<void> {
  const d = layer(ctx, 'drum');
  const n = Math.round(ms / 100);
  for (let i = 0; i < n && !ctx.skipping; i++) {
    if (i % 2 === 0) ctx.sfx('step');
    d.y = DRUM_BOX.y - (i % 2 ? 0 : 2);
    await ctx.wait(100);
  }
  d.y = DRUM_BOX.y;
}

/** The cuckoo pops up at (x, bottom) and says its lines, then goes back in. */
async function cuckooSays(ctx: ScriptContext, x: number, bottom: number, lines: Array<[string, string]>): Promise<void> {
  const c = layer(ctx, 'cuckoopop');
  c.setOrigin(0.5, 1).setPosition(x, bottom + 26).setAlpha(0);
  ctx.sfx('open');
  await ctx.tween(c, { y: bottom, alpha: 1, ease: 'Back.easeOut' }, 400);
  for (const [who, line] of lines) await ctx.say(who, line);
  await ctx.tween(c, { y: bottom + 26, alpha: 0, ease: 'Quad.easeIn' }, 250);
  c.setAlpha(0);
}

/** The skylight opens and Mum's head comes up (`calm`: her mask over her eyes). */
async function skylightUp(ctx: ScriptContext, calm: boolean): Promise<void> {
  const lid = layer(ctx, 'skylightlid');
  const head = layer(ctx, calm ? 'mumcalm' : 'mumhead');
  ctx.sfx('open');
  await ctx.tween(lid, { alpha: 1 }, 150);
  head.setY(MUM_BOX.y + 22);
  await ctx.tween(head, { alpha: 1, y: MUM_BOX.y, ease: 'Back.easeOut' }, 450);
}

/** …and she goes back down, the lid shuts. */
async function skylightDown(ctx: ScriptContext): Promise<void> {
  const lid = layer(ctx, 'skylightlid');
  const heads = [layer(ctx, 'mumhead'), layer(ctx, 'mumcalm')];
  await ctx.tween(heads, { y: MUM_BOX.y + 22, alpha: 0, ease: 'Quad.easeIn' }, 350);
  ctx.sfx('step');
  await ctx.tween(lid, { alpha: 0 }, 200);
  for (const h of heads) h.setPosition(MUM_BOX.x, MUM_BOX.y);
}

/** The roof tiles hop (QUIET PLEEEASE, the TOOT). */
async function hopTiles(ctx: ScriptContext): Promise<void> {
  const a = layer(ctx, 'tiles');
  const b = layer(ctx, 'tiles2');
  a.setAlpha(1);
  b.setAlpha(1);
  for (let i = 0; i < 3 && !ctx.skipping; i++) {
    await Promise.all([
      ctx.tween(a, { y: TILES_BOX.y - 9, angle: i % 2 ? 3 : -3, ease: 'Quad.easeOut' }, 110),
      ctx.tween(b, { y: TILES_BOX.y - 4, ease: 'Quad.easeOut' }, 110),
    ]);
    await Promise.all([ctx.tween(a, { y: TILES_BOX.y, angle: 0, ease: 'Quad.easeIn' }, 110), ctx.tween(b, { y: TILES_BOX.y - 10, ease: 'Quad.easeIn' }, 110)]);
    await ctx.tween(b, { y: TILES_BOX.y, ease: 'Quad.easeIn' }, 90);
  }
  for (const o of [a, b]) o.setAlpha(0).setAngle(0).setY(TILES_BOX.y);
}

/** Four pigeons burst up off the roofs, the one on the chimney with them;
 *  it is back on its chimney a moment later. */
async function pigeonsUp(ctx: ScriptContext): Promise<void> {
  const flock = layer(ctx, 'pigeonsroof');
  const own = layer(ctx, 'pigeon');
  flock.setPosition(PIGEONS_BOX.x, PIGEONS_BOX.y + 40).setAlpha(1);
  own.setAlpha(0);
  await ctx.tween(flock, { y: PIGEONS_BOX.y - 70, ease: 'Quad.easeOut' }, 900);
  await ctx.tween(flock, { alpha: 0 }, 250);
  flock.setPosition(PIGEONS_BOX.x, PIGEONS_BOX.y);
  await ctx.tween(own, { alpha: 1 }, 300);
}

/** Dad wobbles on his feet, his helmet with him. */
async function wobbleDad(ctx: ScriptContext): Promise<void> {
  const s = ctx.actor('dad').sprite;
  if (!ctx.skipping) await ctx.tween(s, { angle: 9, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }, 100);
  s.setAngle(0);
}

/** The street crowd's layers: dancing, and still once the plant sleeps (one shows). */
const crowdLayers = (ctx: ScriptContext) => ['streetcrowd', 'streetcrowdstill'].map((id) => sprite(ctx, id));
/** The crowd moves up (`dy` < 0: heads over the wall) or back down to rest (0). */
const crowdTo = (ctx: ScriptContext, dy: number, ms: number, ease: string) =>
  Promise.all(crowdLayers(ctx).map((c) => ctx.tween(c, { y: CROWD_BOX.y + dy, ease }, ms)));
/** How fast the phones sway and the heads bob (1: as at rest). */
const crowdSway = (ctx: ScriptContext, k: number) => crowdLayers(ctx).forEach((c) => c.active && (c.anims.timeScale = k));
/** "MORE! MORE!": the crowd jumps up over the wall on the first MORE, dips
 *  and jumps again on the second, and stays up (resetStaging puts it back). */
async function crowdChant(ctx: ScriptContext): Promise<void> {
  await crowdTo(ctx, -12, 200, 'Back.easeOut');
  await ctx.wait(550);
  await crowdTo(ctx, -2, 160, 'Sine.easeIn');
  await crowdTo(ctx, -14, 200, 'Back.easeOut');
}

/** Mrs Twigg's three pencils fly up out of her hair and drop back one by one. */
async function pencils(ctx: ScriptContext): Promise<void> {
  const b = ctx.actor('twigg').sprite.getBounds();
  const x0 = b.centerX + 6;
  const y0 = b.top + 26;
  const jobs = [0, 1, 2].map(async (k) => {
    const p = layer(ctx, `pencil${k}`);
    p.setOrigin(0.5).setPosition(x0 + (k - 1) * 8, y0).setAlpha(1).setAngle(0);
    await ctx.tween(p, { x: x0 + (k - 1) * 46, y: y0 - 110 - k * 14, angle: 540 + k * 180, ease: 'Quad.easeOut' }, 420);
    await ctx.wait(k * 260);
    await ctx.tween(p, { x: x0 + (k - 1) * 8, y: y0, angle: 1080, ease: 'Quad.easeIn' }, 380);
    p.setAlpha(0).setAngle(0);
  });
  await Promise.all(jobs);
}

/** Where the mane ring goes: its hole (MANE_FACE) on Mr Bellows' face,
 *  measured on his front view at his spot in the pots (he faces the front
 *  whenever it puffs). */
function maneAt(ctx: ScriptContext): { x: number; y: number; s: number } {
  const a = ctx.actor('bellows');
  const k = a.sprite.scaleY / BELLOWS_SCALE;
  return { x: a.x - 2, y: a.y - (110 + MANE_FACE[1] - MANE_BOX.h / 2) * k, s: k };
}
/** His sprite's scale at his spot (205, 396): baseScale 1.1 × the room's scaling there. */
const BELLOWS_SCALE = 1.1 * (0.96 + ((396 - 372) / 72) * 0.1);

/** His mane puffs up (the big drop): a lion's mane, held while `hold` runs, then gone. */
async function manePuff(ctx: ScriptContext, hold: () => Promise<void>): Promise<void> {
  const m = layer(ctx, 'mane');
  const at = maneAt(ctx);
  // From the size of his own mane (0.85) to a lion's (1.2), and back.
  m.setOrigin(0.5).setPosition(at.x, at.y).setScale(at.s * 0.85).setAlpha(1);
  ctx.sfx('zap');
  await ctx.tween(m, { scale: at.s * 1.2, y: at.y - 6 * at.s, ease: 'Back.easeOut' }, 280);
  await hold();
  await ctx.tween(m, { scale: at.s * 0.85, y: at.y, ease: 'Quad.easeIn' }, 260);
  // It fades while the scene goes on.
  void ctx.tween(m, { alpha: 0 }, 200).then(() => m.setScale(1));
}

/** The TOOT blows his mane flat (§6.23 row 6): a swept-back mane laid over
 *  his head, streaming away from the drum, while the blast lasts. */
function maneFlat(ctx: ScriptContext): Obj {
  const m = layer(ctx, 'maneflat');
  const a = ctx.actor('bellows');
  const k = a.sprite.scaleY / BELLOWS_SCALE;
  // His face: 110 px over his feet at his spot (as the mane puff's ring).
  m.setOrigin(FLAT_FACE[0] / FLAT_BOX.w, FLAT_FACE[1] / FLAT_BOX.h)
    .setPosition(a.x - 2, a.y - 110 * k)
    .setScale(k * 0.9, k)
    .setAlpha(1);
  void ctx.tween(m, { scaleX: k * 1.08, ease: 'Sine.easeInOut', yoyo: true, repeat: 3 }, 140);
  return m;
}

/** Music notes float up from the flower: `notes` and `notes2` (right and
 *  left) are the ambient's, `notes3` (over the middle) the scenes' own, so
 *  two tweens never drive one layer at once. */
async function notesUp(ctx: ScriptContext, id: 'notes' | 'notes2' | 'notes3', skippable: boolean): Promise<void> {
  const n = layer(ctx, id);
  const dx = { notes: 34, notes2: -70, notes3: -18 }[id];
  const drift = { notes: 30, notes2: -30, notes3: 10 }[id];
  const x = RF.head[0] + dx;
  const y = RF.head[1] + (id === 'notes3' ? -60 : 10);
  n.setOrigin(0.5).setPosition(x, y).setAlpha(0).setScale(0.8);
  await ctx.tween(n, { alpha: 1, y: y - 20, scale: 1 }, 400, { skippable });
  await ctx.tween(n, { alpha: 0, y: y - 80, x: x + drift }, 1300, { skippable });
}

/** "Z z z" rises from the sleeping flower (ambient). */
async function zzzUp(ctx: ScriptContext): Promise<void> {
  const z = layer(ctx, 'zzz');
  const x = RF.head[0] + 44;
  const y = RF.head[1] - 40;
  z.setOrigin(0.5).setPosition(x, y).setAlpha(0).setScale(0.7);
  await ctx.tween(z, { alpha: 1, y: y - 16, scale: 1 }, 600, { skippable: false });
  await ctx.tween(z, { alpha: 0, y: y - 70, x: x + 24 }, 1800, { skippable: false });
}

/** The singing plant holds its yawning mouth (frame 0), or sings on. */
function plantMouth(ctx: ScriptContext, hold: boolean): void {
  const p = sprite(ctx, 'plantroof');
  if (!p.active) return;
  if (hold) {
    p.anims.pause();
    p.setTexture(PLANT_FRAMES[0].key);
  } else if (!p.anims.isPlaying) {
    p.play('roof-plant');
  }
}

// ---- §6.17 to the roof, and the roof arrival (`c3Hooks.startRoof`) ----------------------

/** Set while `roofArrival` takes Kit up: the roof's `onEnter` puts her on the crate. */
let arriving = false;

async function roofArrival(ctx: ScriptContext): Promise<void> {
  // c3RoofArrived is set by startRoof (c3.ts).
  await ctx.playerSay(t("That's everybody! The band is back!", 'Das sind alle! Die Band ist wieder da!'));
  ctx.stopMusic();
  await ctx.showTitle(t("Twelve o'clock…", 'Zwölf Uhr …'), 2500);
  arriving = true;
  try {
    await ctx.goToRoom('roof', 'window');
  } finally {
    arriving = false;
  }
  // Kit hops down from the crate under the window, and steps out of
  // Grandma's tomato pots while the plant sings.
  await hop(ctx, 'player', CRATE_TOP, WINDOW_SPOT, 500, 26, 'right');
  await Promise.all([ctx.walkTo('player', STAND.aside.x, STAND.aside.y), ctx.say('sprout', LA_LA)]);
  ctx.face('player', 'left');
  // The cuckoo shouts from the attic behind him — out of his mane.
  await cuckooSays(ctx, RF.window.cx + 4, STUCK_BOX.y + 22, [
    ['cuckoo', t("CUCKOO! Twelve o'clock! You're ALL late!", 'KUCKUCK! Zwölf Uhr! Ihr seid ALLE spät dran!')],
  ]);
  await ctx.say('twiggvoice', t('I am NEVER late!', 'Ich komme NIE zu spät!'));
  resetStaging(ctx);
  giveTurn(ctx, TURN.stuck);
}

/** §6.17 rows 8–12, after the turn `c3Stuck`: Mr Bellows is stuck in the
 *  window, and it's his hair. Gone if the player has freed him already. */
async function stuckHair(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('c3BellowsOut') || !(await ctx.once(TURN.stuck))) return;
  ctx.face('player', 'left');
  await stuckSay(ctx, t("HELP! I'M STUCK!", 'HILFE! ICH STECKE FEST!'));
  await ctx.say('twiggvoice', t("Rule number eight: DON'T get stuck in windows!", 'Regel Nummer acht: NICHT in Fenstern stecken bleiben!'));
  await stuckSay(ctx, t("IT'S MY HAIR! IT'S TOO BIG!", 'DAS SIND MEINE HAARE! DIE SIND ZU GROSS!'));
  await ctx.say('wanda', t('Your hair is HUGE, Mr Bellows!', 'Ihre Haare sind RIESIG, Herr Bellows!'));
  await stuckSay(ctx, t('THANK YOU!', 'DANKE!'));
  resetStaging(ctx);
}

// ---- §6.18 SPLOOOP (step 13) ------------------------------------------------------------

/** Mr Bellows shoots out of the window in an arc into the tomato pots. */
async function flyOut(ctx: ScriptContext): Promise<void> {
  layer(ctx, 'bellowsstuck').setVisible(false);
  layer(ctx, 'bellowsflap').setAlpha(0);
  void fadeOut(ctx, 'soapfoam', 400);
  const from = P(RF.window.cx, RF.window.cy + 60);
  ctx.place('bellows', from.x, from.y, 'down');
  await ctx.animate('bellows', 'shout');
  ctx.sfx('zap');
  await hop(ctx, 'bellows', from, SPOT.bellows, 800, 110, 'down');
  ctx.sfx('deny');
  ctx.shake(250, 0.006);
  // The landing: the tomatoes squashed, the pots in front of him (a repaint
  // with c3BellowsOut swaps both, and shows the drum — still hidden until
  // Mrs Twigg brings it).
  layer(ctx, 'drum').setAlpha(0);
  await ctx.repaint();
  const splat = layer(ctx, 'splat');
  splat.setAlpha(1);
  void ctx.tween(splat, { alpha: 0 }, 900);
  await ctx.animate('bellows', null);
}

/** Mrs Twigg bursts out of the window with the drum held up over her head
 *  and jogs to her flower pot; `during` plays while she jogs (the street
 *  shouts her own rule at her); the drum drops into place beside it. */
async function twiggOut(ctx: ScriptContext, during: () => Promise<void>): Promise<void> {
  const tw = ctx.actor('twigg');
  const drum = layer(ctx, 'drum');
  drum.setDepth(Layer.FRONT - 1).setAlpha(1);
  const carry = () => {
    if (!tw.sprite.active || !drum.active) return;
    const b = tw.sprite.getBounds();
    drum.setPosition(b.centerX - DRUM_BOX.w / 2, b.top - DRUM_BOX.h + 10);
  };
  ctx.scene.events.on('update', carry);
  try {
    const shout = ctx.wait(200).then(during);
    await hop(ctx, 'twigg', CRATE_TOP, P(186, 384), 420, 40, 'right');
    await Promise.all([ctx.walkTo('twigg', SPOT.twigg.x, SPOT.twigg.y), shout]);
  } finally {
    ctx.scene.events.off('update', carry);
  }
  ctx.place('twigg', SPOT.twigg.x, SPOT.twigg.y, 'down');
  carry();
  await ctx.tween(drum, { x: DRUM_BOX.x, y: DRUM_BOX.y, ease: 'Bounce.easeOut' }, 320);
  drum.setPosition(DRUM_BOX.x, DRUM_BOX.y).setDepth(DRUM_DEPTH);
  ctx.sfx('step');
}

/** Grandma skates out of the window, spinning, to her spot. */
async function grandmaOut(ctx: ScriptContext): Promise<void> {
  const turns: Facing[] = ['right', 'down', 'left', 'up'];
  let i = 0;
  const spin = ctx.scene.time.addEvent({
    delay: 140,
    loop: true,
    callback: () => {
      const g = ctx.actor('grandma');
      if (g.sprite.active) g.setFacing(turns[i++ % 4]);
    },
  });
  try {
    await hop(ctx, 'grandma', CRATE_TOP, P(190, 412), 420, 34, 'right');
    await ctx.walkTo('grandma', SPOT.grandma.x, SPOT.grandma.y);
  } finally {
    spin.remove();
  }
  ctx.place('grandma', SPOT.grandma.x, SPOT.grandma.y, 'left');
}

async function splooop(ctx: ScriptContext, viaPeanut: boolean): Promise<void> {
  ctx.setFlag('c3BellowsOut');
  c3Items(ctx); // the soap goes in both variants: it has no other use
  restDone(ctx, TURN.stuck); // freed in the arrival's turn: no stuck-hair gag any more
  ctx.face('player', 'left');
  if (viaPeanut) {
    await ctx.playerSay(t('Peanut! Tickle him!', 'Peanut! Kitzle ihn!'));
    // Peanut hops from Kit's hair onto the jammed guitar and puts his trunk
    // up to the moustache: Mr Bellows laughs (arms up) as soon as it gets
    // him, and Peanut hops back into Kit's hair while he does.
    const hair = P(ctx.player.x, ctx.player.y - 106 * ctx.player.sprite.scaleY);
    await hop(ctx, 'peanut', hair, GUITAR, 420, 30, 'left');
    const sniff = ctx.animate('peanut', 'sniff', 1000).then(async () => {
      await hop(ctx, 'peanut', GUITAR, hair, 420, 30, 'right');
      ctx.place('peanut', AWAY.x, AWAY.y);
    });
    await Promise.all([sniff, ctx.wait(300).then(() => stuckSay(ctx, t('HA HA HA! NOT MY NOSE!', 'HA HA HA! NICHT MEINE NASE!')))]);
  } else {
    // Rub-rub while she says it: soap bubbles round the window.
    const rub = ctx.wait(500).then(() => Promise.all([ctx.animate('player', 'reach', 800), fadeIn(ctx, 'soapfoam', 700)]));
    await Promise.all([rub, ctx.playerSay(t("Dad's soap! Sorry, Mr Bellows!", 'Papas Seife! Entschuldigung, Herr Bellows!'))]);
    await dadSay(ctx, t('My lemon soap!', 'Meine Zitronenseife!'));
  }
  // SPLOOOP! (the flight is inside the line)
  await Promise.all([ctx.say('bellowsvoice', t('SPLOOOP!', 'FLUTSCH!')), flyOut(ctx)]);
  ctx.place('bellows', SPOT.bellows.x, SPOT.bellows.y, 'down');
  // Kit steps out of his way while he shouts.
  const aside = ctx.walkTo('player', STAND.aside.x, STAND.aside.y).then(() => ctx.face('player', 'left'));
  await Promise.all([aside, ctx.say('bellows', t("I'M OUT! … AND I SMELL OF LEMONS!", 'ICH BIN DRAUSSEN! … UND ICH RIECHE NACH ZITRONE!'))]);
  // Mrs Twigg jogs out, and the street shouts her own rule at her.
  ctx.face('player', 'right');
  await twiggOut(ctx, () => ctx.say('classvoice', DONT_RUN));
  await twiggSay(ctx, t("Sorry, I'm late!", 'Entschuldigung, dass ich zu spät komme!'));
  // Chapter 1's classroom the other way round: the pupil forgives the teacher.
  ctx.face('player', 'right');
  await ctx.playerSay(t("That's OK.", 'Schon in Ordnung.'));
  await Promise.all([grandmaOut(ctx), ctx.wait(100).then(() => ctx.say('grandma', t('Wheee!', 'Juhuuu!')))]);
  await ctx.say('grandma', t('What a BIG plant! Can I water it, dear?', 'Was für eine GROSSE Pflanze! Darf ich sie gießen, Schätzchen?'));
  await ctx.say('everybody', t('NO, GRANDMA!', 'NEIN, OMA!'));
  placeCast(ctx);
  resetStaging(ctx);
  giveTurn(ctx, TURN.out);
}

// ---- §6.19 too loud, QUIET PLEASE, stage fright -----------------------------------------

async function stageFright(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3StageFright');
  void ctx.repaint(); // Mrs Twigg drums from now on
  await twiggSay(ctx, t('Places, everybody! One, two, three, four!', 'Auf die Plätze, alle! Eins, zwei, drei, vier!'));
  ctx.playMusic('vikings');
  await Promise.all([boom(ctx), notesUp(ctx, 'notes3', true)]);
  await ctx.say('sprout', t('LA LA LAAAA! LA LA LAAAA!', 'LA LA LAAAA! LA LA LAAAA!'));
  await ctx.playerSay(t('Stop! The plant is too LOUD!', 'Stopp! Die Pflanze ist zu LAUT!'));
  // Mr Bellows breathes in…
  await ctx.animate('bellows', 'shout');
  await ctx.wait(800);
  ctx.sfx('thunder');
  ctx.shake(800, 0.014);
  await Promise.all([
    ctx.say('bellows', t('QUIET, PLEEEASE!!!', 'RUHE, BIIITTE!!!')),
    pigeonsUp(ctx),
    hopTiles(ctx),
    wobbleDad(ctx),
  ]);
  await ctx.animate('bellows', null);
  plantMouth(ctx, true);
  await ctx.say('sprout', t('… la?', '… la?'));
  await skylightUp(ctx, false);
  await ctx.say('mumvoice', t('WHO is shouting?!', 'WER schreit hier so?!'));
  // Everybody points at Mr Bellows.
  await pointAtBellows(ctx);
  await ctx.say('bellows', t('(quietly) Sorry.', '(leise) Entschuldigung.'));
  await skylightDown(ctx);
  plantMouth(ctx, false);
  bandFront(ctx);
  ctx.face('player', 'right');
  resetStaging(ctx);
  giveTurn(ctx, TURN.shy);
}

/** §6.19 rows 13–15, after the turn `c3Shy`: Dad's stage fright. Gone if
 *  the player has watered him already. */
async function shyRest(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('c3DadWatered') || !(await ctx.once(TURN.shy))) return;
  await twiggSay(ctx, SING_PLEASE);
  await dadSay(ctx, t("I… I can't. Everybody is looking at me!", 'Ich … ich kann nicht. Alle schauen mich an!'));
  await dadSay(ctx, t('I only sing in the SHOWER!', 'Ich singe nur unter der DUSCHE!'));
  resetStaging(ctx);
}

// ---- §6.20 At LAST! (step 14) -----------------------------------------------------------

/** Grandma waters Dad; one big splash flies on to Mr Bellows' mane. */
async function shower(ctx: ScriptContext): Promise<void> {
  const g = ctx.actor('grandma');
  ctx.place('grandma', SPOT.grandma.x, SPOT.grandma.y, 'left');
  await ctx.animate('grandma', 'water');
  // The shower leaves the can's rose (frame 1, facing left: mirrored).
  const rose = GRANDMA_WATER_ROSE.side[1].at;
  const s = g.sprite.scaleY;
  const rx = g.x - (rose[0] - 38) * s;
  const ry = g.y - (130 - rose[1]) * s;
  const arc = layer(ctx, 'waterarc');
  arc.setPosition(Math.round(rx - 301), Math.round(ry - 200));
  await ctx.tween(arc, { alpha: 1 }, 200);
  await ctx.wait(300);
  // One big drop flies on past Dad…
  const drop = layer(ctx, 'bigdrop');
  const mn = maneAt(ctx);
  const m = P(mn.x, mn.y - 44 * mn.s); // the top of his mane
  const a = P(338, 236);
  drop.setOrigin(0.5).setPosition(a.x, a.y).setAlpha(1);
  await run(
    ctx,
    420,
    (k) => drop.setPosition(a.x + (m.x - a.x) * k, a.y + (m.y - a.y) * k - Math.sin(Math.PI * k) * 60),
    'Sine.easeIn'
  );
  drop.setAlpha(0);
  void ctx.tween(arc, { alpha: 0 }, 300);
}

async function atLast(ctx: ScriptContext, viaDad: boolean): Promise<void> {
  ctx.setFlag('c3DadWatered');
  c3Items(ctx); // the can goes to Grandma
  restDone(ctx, TURN.shy); // watered in the stage fright's turn: he is no longer shy
  wrongPicks = 0;
  ctx.face('bellows', 'down'); // the splash lands on his mane from the front
  // He shakes on until the water hits him (his stance ends with the flag).
  if (ctx.scene.anims.exists(`${ctx.actor('dad').def.textureSet}-shy-front`)) await ctx.animate('dad', 'shy');
  // Kit takes the can to Grandma; the asking is on the way.
  const toGrandma = ctx.walkTo('player', STAND.grandma.x, STAND.grandma.y).then(() => ctx.face('player', 'right'));
  if (viaDad) {
    // Grandma asks herself, so Kit only hands her the can.
    ctx.face('grandma', 'left');
    await Promise.all([toGrandma, ctx.say('grandma', t('Ooh! Can I? Can I water him, dear?', 'Oh! Darf ich? Darf ich ihn gießen, Schätzchen?'))]);
  } else {
    await Promise.all([toGrandma, ctx.playerSay(t('Grandma, can you water Dad, please?', 'Oma, kannst du bitte Papa gießen?'))]);
  }
  ctx.face('grandma', 'left');
  await ctx.say('grandma', t('At LAST!', 'ENDLICH!'));
  ctx.face('player', 'left');
  await shower(ctx);
  await ctx.animate('dad', null);
  void ctx.repaint(); // Dad is a happy wet Viking now
  await manePuff(ctx, () => ctx.say('bellows', t('HEY! ONLY ONE DROP!', 'HE! NUR EIN TROPFEN!')));
  await ctx.animate('grandma', null);
  await dadSay(ctx, t('A SHOWER! … VIKING style!', 'Eine DUSCHE! … WIKINGER-Stil!'));
  await dadSay(ctx, DAD_LALA, true);
  await countIn(ctx);
  await songLoop(ctx);
  resetStaging(ctx);
}

// ---- §6.21 the song (dialog `vikingsong`, §5.10) ----------------------------------------

interface Verse {
  /** Dad's first line, and the start of the second (`… er…`). */
  a: string;
  b: string;
  /** Between the two (verse 2: "DON'T RUN!"). */
  mid?: (ctx: ScriptContext) => Promise<void>;
  /** The full second line with the right word, and what follows it. */
  right: string;
  after: (ctx: ScriptContext) => Promise<void>;
  /** Wanda's easy rhyme hint. */
  rhyme: string;
}

const VERSES: Verse[] = [
  {
    a: VIKINGS,
    b: t("Let's all sing the Viking… er…", 'Lasst uns alle das Wikinger- … äh …'),
    right: t("Let's all sing the Viking SONG!", 'Lasst uns alle das Wikinger-LIED singen!'),
    after: (ctx) => ctx.say('sprout', t('The Viking SONG! La la!', 'Das Wikinger-LIED! La la!')),
    rhyme: C3_EASY.RHYME_SONG,
  },
  {
    a: t('We can jump and we can run…', 'Wir können springen und wir können rennen …'),
    mid: async (ctx) => {
      await twiggSay(ctx, DONT_RUN);
      await dadSay(ctx, t("It's a SONG, Miss Twigg!", 'Das ist ein LIED, Miss Twigg!'));
    },
    b: t('Viking life is lots of… er…', 'Wikingerleben ist jede Menge … äh …'),
    right: t('Viking life is lots of FUN!', 'Wikingerleben macht jede Menge SPASS!'),
    after: (ctx) => ctx.say('sprout', t('FUN! La la!', 'SPASS! La la!')),
    rhyme: C3_EASY.RHYME_FUN,
  },
  {
    a: t('Viking ships are big and nice…', 'Wikingerschiffe sind groß und schön …'),
    b: t('Every ship has got ten… er…', 'Jedes Schiff hat zehn … äh …'),
    right: t('Every ship has got ten MICE!', 'Jedes Schiff hat zehn MÄUSE!'),
    after: async (ctx) => {
      await sevenSay(ctx, SQUEAK);
      await peanutSay(ctx, t('Toot?!', 'Töröö?!'));
      await ctx.say('wanda', t('Sorry. He likes the song.', 'Entschuldigung. Er mag das Lied.'));
    },
    rhyme: C3_EASY.RHYME_MICE,
  },
  {
    a: t('Vikings like the colour red…', 'Wikinger mögen die Farbe Rot …'),
    b: t("Now it's late. Let's go to… er…", 'Jetzt ist es spät. Ab … äh …'),
    right: t("Now it's late. Let's go to BED!", 'Jetzt ist es spät. Ab ins BETT!'),
    after: async (ctx) => {
      // Yawning, eyes half shut.
      plantMouth(ctx, true);
      await ctx.say('sprout', t('Bed… la… la…', 'Bett … la … la …'));
    },
    rhyme: C3_EASY.RHYME_BED,
  },
];

/** The wrong words: Dad's wrong line and what it sets off. */
const WRONG: Record<string, { line: string; react: (ctx: ScriptContext) => Promise<void> }> = {
  sausage: {
    line: t("Let's all sing the Viking SAUSAGE!", 'Lasst uns alle die Wikinger-WURST singen!'),
    react: (ctx) => ctx.say('wanda', t('Mmm. Sausage.', 'Mmm. Wurst.')),
  },
  socks: {
    line: t("Let's all sing the Viking SOCKS!", 'Lasst uns alle die Wikinger-SOCKEN singen!'),
    react: (ctx) => ctx.say('bellows', t("SOCKS? I DON'T SELL SOCKS!", 'SOCKEN? ICH VERKAUFE KEINE SOCKEN!')),
  },
  homework: {
    line: t('Viking life is lots of HOMEWORK!', 'Wikingerleben ist jede Menge HAUSAUFGABEN!'),
    react: async (ctx) => {
      await twiggSay(ctx, t('Ooh! Nice.', 'Oh! Schön.'));
      await ctx.playerSay(t('Mrs Twigg!', 'Frau Twigg!'));
    },
  },
  rules: {
    line: t('Viking life is lots of RULES!', 'Wikingerleben ist jede Menge REGELN!'),
    react: (ctx) => twiggSay(ctx, t('Yes! … No.', 'Ja! … Nein.')),
  },
  elephants: {
    line: t('Every ship has got ten ELEPHANTS!', 'Jedes Schiff hat zehn ELEFANTEN!'),
    // Proud.
    react: (ctx) => peanutSay(ctx, TOOT, 'toot'),
  },
  bananas: {
    line: t('Every ship has got ten BANANAS!', 'Jedes Schiff hat zehn BANANEN!'),
    react: (ctx) => ctx.say('bellows', t('BANANAS! TWENTY P!', 'BANANEN! ZWANZIG PENCE!')),
  },
  school: {
    line: t("Now it's late. Let's go to SCHOOL!", 'Jetzt ist es spät. Ab in die SCHULE!'),
    react: (ctx) => ctx.say('wanda', t('On a SATURDAY?!', 'An einem SAMSTAG?!')),
  },
  canteen: {
    line: t("Now it's late. Let's go to THE CANTEEN!", 'Jetzt ist es spät. Ab in die MENSA!'),
    // From the street.
    react: (ctx) => ctx.say('dollopvoice', t('BEANS!', 'BOHNEN!')),
  },
};

/** The falling score (§5.10): three, two, then zero out of ten. */
const SCORES: Array<[string, string]> = [
  [t('… Three out of ten, Mr Plum!', '… Drei von zehn Punkten, Herr Plum!'), t('THREE?!', 'DREI?!')],
  [t('… Two out of ten, Mr Plum!', '… Zwei von zehn Punkten, Herr Plum!'), t('TWO?!', 'ZWEI?!')],
  [t('… ZERO out of ten, Mr Plum!', '… NULL von zehn Punkten, Herr Plum!'), t('ZERO?! … Is that good?', 'NULL?! … Ist das gut?')],
];

/** The pick of the last `vikingsong` round ('right' or a wrong word's key);
 *  the choice only sets it, the scene plays it after the dialog has closed. */
let songPick: string | null = null;
/** Wrong words in the whole song (not saved, §4.5): the falling score. */
let wrongPicks = 0;
/** Wrong words in this round: the rhyme hint comes after the first. */
let roundWrong = 0;

/** Dad's two lines of verse `v` (1–4), up to the missing word. */
async function verseLines(ctx: ScriptContext, v: number): Promise<void> {
  const vs = VERSES[v - 1];
  await dadSay(ctx, vs.a, true);
  if (vs.mid) await vs.mid(ctx);
  await dadSay(ctx, vs.b, true);
}

/** "Now: one, two, three, four!" and the verse the song is at (§6.20 rows
 *  6–8; and the song resuming after a load, §6.0). */
async function countIn(ctx: ScriptContext): Promise<void> {
  ctx.playMusic('vikings');
  bandFront(ctx);
  await twiggSay(ctx, t('Now: one, two, three, four!', 'Und jetzt: eins, zwei, drei, vier!'));
  void boom(ctx);
  roundWrong = 0;
  await verseLines(ctx, Math.min(4, verseOf(ctx.state) + 1));
}

/** The rounds: the dialog, then the right or the wrong word, until the song is sung. */
async function songLoop(ctx: ScriptContext): Promise<void> {
  while (!ctx.flag('c3SongSung')) {
    songPick = null;
    await ctx.dialog('vikingsong');
    const pick = songPick as string | null;
    if (!pick) return; // the dialog was closed without a pick (a load)
    const v = verseOf(ctx.state) + 1;
    if (pick === 'right') await rightWord(ctx, v);
    else await wrongWord(ctx, v, pick);
  }
}

async function rightWord(ctx: ScriptContext, v: number): Promise<void> {
  ctx.setFlag('c3Verse', v);
  if (v === 4) ctx.setFlag('c3SongSung');
  roundWrong = 0;
  const vs = VERSES[v - 1];
  await dadSay(ctx, vs.right, true);
  ctx.sfx('win');
  await Promise.all([boom(ctx), notesUp(ctx, 'notes3', true)]);
  await vs.after(ctx);
  if (v < 4) {
    await verseLines(ctx, v + 1);
    return;
  }
  // A beat: everybody holds their breath.
  await ctx.wait(1000);
  giveTurn(ctx, TURN.high);
}

async function wrongWord(ctx: ScriptContext, v: number, pick: string): Promise<void> {
  wrongPicks++;
  roundWrong++;
  const w = WRONG[pick];
  await dadSay(ctx, w.line, true);
  await w.react(ctx);
  const [score, answer] = SCORES[Math.min(wrongPicks, 3) - 1];
  await twiggSay(ctx, score);
  // THREE?! — he jumps.
  await jolt(ctx, 'dad', () => dadSay(ctx, answer));
  if (roundWrong === 1) {
    await ctx.say('wanda', t('Listen to the end of the line!', 'Hör auf das Ende der Zeile!'));
    if (ctx.easyMode) await ctx.say('wanda', VERSES[v - 1].rhyme);
  }
  await dadSay(ctx, VERSES[v - 1].b, true);
}

/** One choice of `vikingsong`: offered in round `v`, sets `songPick`. */
function word(v: number, pick: string, en: string, de: string): DialogChoice {
  return {
    text: t(en, de),
    if: (s) => verseOf(s) === v - 1,
    end: true,
    script: async () => {
      songPick = pick;
    },
  };
}

/** The song's rounds: three words each, in a fixed order on screen (§5.10). */
const vikingsong: DialogDef = {
  id: 'vikingsong',
  start: 'main',
  nodes: {
    main: {
      choices: [
        word(1, 'sausage', 'SAUSAGE!', 'WURST!'),
        word(1, 'right', 'SONG!', 'LIED!'),
        word(1, 'socks', 'SOCKS!', 'SOCKEN!'),
        word(2, 'homework', 'HOMEWORK!', 'HAUSAUFGABEN!'),
        word(2, 'rules', 'RULES!', 'REGELN!'),
        word(2, 'right', 'FUN!', 'SPASS!'),
        word(3, 'elephants', 'ELEPHANTS!', 'ELEFANTEN!'),
        word(3, 'right', 'MICE!', 'MÄUSE!'),
        word(3, 'bananas', 'BANANAS!', 'BANANEN!'),
        word(4, 'school', 'SCHOOL!', 'IN DIE SCHULE!'),
        word(4, 'canteen', 'THE CANTEEN!', 'IN DIE MENSA!'),
        word(4, 'right', 'BED!', 'INS BETT!'),
      ],
    },
  },
};

/** The song resumes after a load inside it (§6.0: no turn). */
async function resumeSong(ctx: ScriptContext): Promise<void> {
  await countIn(ctx);
  await songLoop(ctx);
  resetStaging(ctx);
}

// ---- §6.22 the high note: ACHOO ---------------------------------------------------------

async function achoo(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3HighNoteFailed');
  await twiggSay(ctx, t('And now: the end! The high note!', 'Und jetzt: das Ende! Der hohe Ton!'));
  await ctx.playerSay(t('Dad, can you sing the high note, please?', 'Papa, kannst du bitte den hohen Ton singen?'));
  await drumRoll(ctx, 1200);
  await dadSay(ctx, t('For you? Of course! LA LA LAAAAAA!', 'Für dich? Na klar! LA LA LAAAAAA!'), true);
  // Ah… ah… (a line of its own: nobody reads it before it happens): his
  // head goes back, comes forward, goes back further — the big breath (the
  // pose's first frame: at 2 fps its sneeze frame comes 500 ms later, as
  // the line does) — and ACHOO!
  const d = ctx.actor('dad').sprite;
  const y0 = d.y;
  const sneeze = ctx.scene.anims.exists(`${ctx.actor('dad').def.textureSet}-achoo-front`);
  await ctx.tween(d, { angle: -4, y: y0 - 4, ease: 'Sine.easeOut' }, 350);
  await ctx.tween(d, { angle: 0, y: y0, ease: 'Sine.easeIn' }, 150);
  if (sneeze) await ctx.animate('dad', 'achoo', { talk: 'achoo' });
  await ctx.tween(d, { angle: -7, y: y0 - 8, ease: 'Sine.easeOut' }, 450);
  await ctx.wait(50);
  ctx.sfx('zap');
  ctx.shake(250, 0.006);
  void ctx.tween(d, { angle: 0, y: y0, ease: 'Back.easeOut' }, 120);
  await ctx.say('dad', t('ACHOO!', 'HATSCHI!'));
  if (d.active) d.setAngle(0).setY(y0);
  await ctx.animate('dad', null);
  await ctx.playerSay(t('Bless you!', 'Gesundheit!'));
  await dadSay(ctx, t('My voice! All that water!', 'Meine Stimme! Das ganze Wasser!'));
  resetStaging(ctx);
  giveTurn(ctx, TURN.again);
}

/** §6.22 rows 7–9, after the turn `c3Again`: no end, so the plant starts
 *  again. Gone if the player has played the TOOT already. */
async function againRest(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('c3PlantAsleep') || !(await ctx.once(TURN.again))) return;
  plantMouth(ctx, false);
  void notesUp(ctx, 'notes3', true);
  await ctx.say('sprout', VIKINGS);
  await ctx.say('wanda', t('Oh no! It starts AGAIN!', 'Oh nein! Sie fängt WIEDER an!'));
  await twiggSay(ctx, t('No end, no sleep. We need an END! A LOUD one!', 'Kein Ende, kein Schlaf. Wir brauchen ein ENDE! Ein LAUTES!'));
  resetStaging(ctx);
}

// ---- §6.23 TOOOOOOOOT (step 16) ---------------------------------------------------------

/** Peanut hops from Kit's hair into the hole in the drum's back. */
async function peanutIn(ctx: ScriptContext): Promise<void> {
  ctx.face('player', 'down');
  ctx.place('peanutonkit', ctx.player.x, ctx.player.y + 1, 'down');
  await ctx.wait(300);
  ctx.place('peanutonkit', AWAY.x, AWAY.y);
  const p = layer(ctx, 'peanutin');
  p.setPosition(PEANUTIN_BOX.x + 30, PEANUTIN_BOX.y - 60).setAlpha(1);
  await ctx.tween(p, { x: PEANUTIN_BOX.x, y: PEANUTIN_BOX.y, ease: 'Quad.easeIn' }, 350);
  p.setPosition(PEANUTIN_BOX.x, PEANUTIN_BOX.y);
}

/** The petals fold: `plantroof` cross-fades into `plantsleep`. */
async function foldPlant(ctx: ScriptContext): Promise<void> {
  const awake = layer(ctx, 'plantroof');
  const sleep = layer(ctx, 'plantsleep');
  sleep.setVisible(true).setAlpha(0);
  await Promise.all([ctx.tween(sleep, { alpha: 1 }, 1500), ctx.tween(awake, { alpha: 0 }, 1500)]);
  ctx.sfx('win');
  await ctx.repaint(); // the plant, the pigeon, the pyjama man and the cat asleep
  awake.setAlpha(1);
  sleep.setAlpha(1);
}

/** Peanut hops out of the drum and climbs back onto Kit. */
async function peanutBack(ctx: ScriptContext): Promise<void> {
  const p = layer(ctx, 'peanutin');
  if (p.alpha > 0) await ctx.tween(p, { x: PEANUTIN_BOX.x + 24, y: PEANUTIN_BOX.y - 40, alpha: 0, ease: 'Quad.easeOut' }, 300);
  p.setAlpha(0);
  ctx.face('player', 'down');
  ctx.place('peanutonkit', ctx.player.x, ctx.player.y + 1, 'down');
  await ctx.wait(600);
  ctx.place('peanutonkit', AWAY.x, AWAY.y);
  ctx.face('player', 'left');
}

async function toot(ctx: ScriptContext, viaTwigg: boolean): Promise<void> {
  ctx.setFlag('c3PlantAsleep');
  restDone(ctx, TURN.again); // played in the ACHOO's turn: the plant's "again" is over
  // She drums on until the music stops (her stance ends with the flag).
  if (ctx.scene.anims.exists('twigg-sit-drum-front')) await ctx.animate('twigg', 'drum', { talk: 'drumtalk' });
  if (viaTwigg) {
    // Kit is off to the drum while she says it.
    await Promise.all([
      ctx.say('twigg', t('My DRUM, Kit! Not me!', 'Meine TROMMEL, Kit! Nicht ich!')),
      ctx.wait(600).then(() => ctx.walkTo('player', STAND.drum.x, STAND.drum.y)),
    ]);
  }
  ctx.face('player', 'left');
  await ctx.playerSay(t('Peanut! In you go!', 'Peanut! Rein mit dir!'));
  await peanutIn(ctx);
  // Kit steps round to the drum's side, a step behind it: the drum, the
  // hole and Peanut in it stay in view (and in the picture after it).
  await ctx.walkTo('player', STAND.toot.x, STAND.toot.y);
  ctx.face('player', 'left');
  await ctx.playerSay(t('Peanut, can you sing the high note, please?', 'Peanut, kannst du bitte den hohen Ton singen?'));
  ctx.place('peanutvoice', PEANUT_DRUM.x, PEANUT_DRUM.y);
  ctx.sfx('toot');
  const blast = layer(ctx, 'tootblast');
  blast.setAlpha(1);
  ctx.shake(900, 0.016);
  // Mr Bellows' mane is blown flat.
  await ctx.animate('bellows', 'shout');
  const flat = maneFlat(ctx);
  await Promise.all([
    ctx.say('peanutvoice', t('TOOOOOOOOT!', 'TÖRÖÖÖÖÖÖÖ!')),
    hopTiles(ctx),
    pigeonsUp(ctx),
    pencils(ctx),
    wobbleDad(ctx),
    ctx.wait(1200).then(() => Promise.all([fadeOut(ctx, 'tootblast', 400), ctx.tween(flat, { alpha: 0 }, 400)])),
  ]);
  blast.setAlpha(0);
  flat.setAlpha(0);
  await ctx.animate('bellows', null);
  ctx.place('peanutvoice', AWAY.x, AWAY.y);
  // The street jumps up to see, heads over the wall and the phones waving
  // fast… and sinks back down: it's only a toy.
  crowdSway(ctx, 3);
  await Promise.all([crowdTo(ctx, -10, 200, 'Back.easeOut'), ctx.say('crowdvoice', t('The BIG elephant is BACK!', 'Der GROSSE Elefant ist ZURÜCK!'))]);
  crowdSway(ctx, 0.4);
  await crowdTo(ctx, 14, 500, 'Sine.easeIn');
  ctx.sfx('deny');
  await ctx.say('crowdvoice', t("… Oh. It's a toy.", '… Ach. Das ist ein Spielzeug.'));
  crowdSway(ctx, 1);
  void crowdTo(ctx, 0, 700, 'Sine.easeOut');
  ctx.stopMusic();
  await ctx.animate('twigg', null);
  await ctx.wait(700);
  await ctx.say('sprout', t('… The… END?', '… Das … ENDE?'));
  // It yawns, and its petals fold while it does.
  plantMouth(ctx, true);
  await Promise.all([ctx.say('sprout', t('Yaaawn…', 'Gääähn …')), ctx.wait(700).then(() => foldPlant(ctx))]);
  await ctx.say('sprout', ZZZ);
  await peanutBack(ctx);
  resetStaging(ctx);
  giveTurn(ctx, TURN.tag);
}

// ---- §6.24 tag a: Mum, ten out of ten, MORE ---------------------------------------------

/** After the turn `c3Tag`: the whispered hooray (§6.23 rows 16–18, moved
 *  here behind the turn, so that the HOORAY wakes Mum at once), Mum, rule
 *  nine and the cuckoo (§6.24 rows 1–4c) → turn `c3Ten`. */
async function tagA(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3Tagged');
  await peanutBack(ctx); // a load in the turn: he is on Kit already
  await ctx.say('wanda', t("(quietly) It's sleeping!", '(leise) Sie schläft!'));
  await ctx.say('everybody', t('hooray…', 'hurra …'));
  await ctx.animate('bellows', 'shout');
  ctx.shake(300, 0.006);
  await ctx.say('bellows', t('PSST! HOORAY!!!', 'PSSST! HURRA!!!'));
  await ctx.animate('bellows', null);
  await skylightUp(ctx, true);
  await ctx.say('mumvoice', t('… Thank you, Kit. Now… SLEEP.', '… Danke, Kit. Und jetzt … SCHLAFEN.'));
  await skylightDown(ctx);
  await twiggSay(ctx, RULE_NINE);
  // The cuckoo pops up in the round window.
  await cuckooSays(ctx, RF.window.cx, RF.window.cy + 26, [
    ['cuckoo', t('CUCKOO!', 'KUCKUCK!')],
    ['everybody', SHHH],
    ['cuckoo', t('… cuckoo.', '… kuckuck.')],
  ]);
  resetStaging(ctx);
  giveTurn(ctx, TURN.ten);
}

/** §6.24 rows 5–9, after the turn `c3Ten`: ten out of ten, Steve, MORE → turn `c3Phone`. */
async function tenRest(ctx: ScriptContext): Promise<void> {
  if (!(await ctx.once(TURN.ten))) return;
  await twiggSay(ctx, t('Mr Plum… ten out of ten.', 'Herr Plum … zehn von zehn Punkten.'));
  await jolt(ctx, 'dad', () => dadSay(ctx, t('TEN?! … FANTASTIC!', 'ZEHN?! … FANTASTISCH!')));
  await ctx.say('statue', t('(whispers) At last! I can stand still!', '(flüstert) Endlich! Ich kann stillstehen!'));
  // The street jumps up over the wall, phones waving, on each MORE!
  crowdSway(ctx, 3);
  await Promise.all([crowdChant(ctx), ctx.say('crowdvoice', t('MORE! MORE!', 'MEHR! MEHR!'))]);
  crowdSway(ctx, 1);
  void crowdTo(ctx, 0, 500, 'Sine.easeOut');
  await ctx.playerSay(t('NO! No MORE! NEVER again!', 'NEIN! Nicht MEHR! Nie, NIE wieder!'));
  resetStaging(ctx);
  giveTurn(ctx, TURN.phone);
}

// ---- §6.25 tag b: Grandpa, the rain, TO BE CONTINUED… -----------------------------------

/** Plip: a drop on Kit's nose; the rain comes, the light turns grey, and the
 *  sleeping flower grows a little in its sleep. */
async function rainBegins(ctx: ScriptContext): Promise<void> {
  ctx.face('player', 'down');
  const kb = ctx.player.sprite.getBounds();
  const nose = P(kb.centerX, kb.top + kb.height * 0.47);
  const drop = layer(ctx, 'bigdrop');
  drop.setOrigin(0.5, 1).setPosition(nose.x, nose.y - 140).setAlpha(1).setScale(0.6);
  await ctx.tween(drop, { y: nose.y, ease: 'Quad.easeIn' }, 380);
  ctx.sfx('pickup');
  await ctx.tween(drop, { scaleX: 1.2, scaleY: 0.3, alpha: 0 }, 160);
  drop.setScale(1);
  // The rain fades in, the cloud drifts over, the light turns grey.
  const sky = layer(ctx, 'skyrain');
  const cloud = layer(ctx, 'raincloud');
  const rain = layer(ctx, 'rain');
  const grey = layer(ctx, 'lightrain');
  const warm = layer(ctx, 'light');
  for (const o of [sky, cloud, rain, grey]) o.setVisible(true).setAlpha(0);
  cloud.setX(330);
  // The flower grows a little, from the hole (the `plantgrown` picture is it,
  // grown).
  const pl = layer(ctx, 'plantsleep');
  const piv = P(RF.hole[0] - PLANTSLEEP_BOX.x, RF.hole[1] - PLANTSLEEP_BOX.y);
  const grow = async () => {
    await run(
      ctx,
      900,
      (k) => {
        const s = 1 + (PLANT_GROW - 1) * k;
        pl.setScale(s).setPosition(PLANTSLEEP_BOX.x + piv.x * (1 - s), PLANTSLEEP_BOX.y + piv.y * (1 - s));
      },
      'Back.easeOut'
    );
  };
  await Promise.all([
    ctx.tween(sky, { alpha: 1 }, 1600),
    ctx.tween(cloud, { alpha: 1, x: 0, ease: 'Sine.easeOut' }, 1600),
    ctx.tween(rain, { alpha: 1 }, 1200),
    ctx.tween(grey, { alpha: 0.18 }, 1600),
    ctx.tween(warm, { alpha: 0 }, 1600),
    ctx.wait(1100).then(grow),
  ]);
  void ctx.repaint(); // the rain, the grey light and the grown flower, for good
  pl.setScale(1).setPosition(PLANTSLEEP_BOX.x, PLANTSLEEP_BOX.y);
  cloud.setX(0);
  warm.setAlpha(LIGHT_ALPHA);
}

async function tagB(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('chapter3Done');
  // The phone rings.
  ctx.sfx('zap');
  await ctx.wait(250);
  ctx.sfx('zap');
  ctx.face('player', 'down');
  await phonePose(ctx, true);
  await call(ctx, 'grandpavoice', async () => {
    await ctx.say('grandpavoice', t("Hello, Kit! It's Grandpa! Krrr… India… krrr…", 'Hallo, Kit! Hier ist Opa! Krrr … Indien … krrr …'));
    await ctx.say('grandpavoice', t('Kit! They can hear your plant in INDIA!', 'Kit! Man kann eure Pflanze in INDIEN hören!'));
    await ctx.say('grandpavoice', t("I'm coming home on Monday! With a present!", 'Ich komme am Montag nach Hause! Mit einem Geschenk!'));
    await ctx.say('grandpavoice', t("Bye, Kit! And DON'T add MORE water!", 'Tschüss, Kit! Und gib NICHT MEHR Wasser dazu!'));
  });
  await phonePose(ctx, false);
  resetStaging(ctx);
  giveTurn(ctx, TURN.rain);
}

/** §6.25 rows 7–11, after the turn `c3Rain`: the rain, TO BE CONTINUED…. */
async function rainRest(ctx: ScriptContext): Promise<void> {
  if (!(await ctx.once(TURN.rain))) return;
  await rainBegins(ctx);
  await ctx.say('sprout', t('Zzz… ZZZ… ZZZZZZ!', 'Zzz … ZZZ … ZZZZZZ!'));
  await ctx.playerSay(t('… Too late, Grandpa.', '… Zu spät, Opa.'));
  await peanutSay(ctx, TOOT_Q);
  await ctx.showTitle(t('TO BE CONTINUED…', 'FORTSETZUNG FOLGT …'), 6000);
  resetStaging(ctx);
}

// ---- hotspots (spec §2.8) ---------------------------------------------------------------

/** The way back is refused. */
const refusal = async (ctx: ScriptContext) =>
  ctx.playerSay(
    ctx.flag('chapter3Done') ? t('No. The plant is asleep. Shhh!', 'Nein. Die Pflanze schläft. Pssst!') : t('Not now. The band is here!', 'Jetzt nicht. Die Band ist da!')
  );

/** Chapter 4 waits behind the round window (chapter4-spec.md §1.3). */
const seamOpen = (s: GameState) => done(s) && !c4(s);

/** The round window: chapter 4's seam once the rain has come, else the refusal. */
const windowOrRefusal = async (ctx: ScriptContext) => (seamOpen(ctx.state) ? windowNow(ctx) : refusal(ctx));

/** Peanut on a person outside step 16. */
const peanutQuery = (ctx: ScriptContext) => peanutSay(ctx, TOOT_Q);

const londonLook = async (ctx: ScriptContext) =>
  ctx.playerSay(
    ctx.flag('c3PlantAsleep')
      ? t('London. Quiet. Very, very quiet.', 'London. Ruhig. Sehr, sehr ruhig.')
      : t('London. And ALL of London can hear our plant.', 'London. Und GANZ London kann unsere Pflanze hören.')
  );

const hotspots: HotspotDef[] = [
  { id: 'skyline', name: t('London', 'London'), rect: { x: 200, y: 0, w: 270, h: 150 }, walkTo: STAND.skyline, facing: 'up', on: { lookat: londonLook } },
  { id: 'skyline2', name: t('London', 'London'), rect: { x: 700, y: 0, w: 260, h: 290 }, walkTo: STAND.skyline2, facing: 'up', on: { lookat: londonLook } },
  {
    id: 'street',
    name: t('street', 'Straße'),
    rect: { x: 560, y: 420, w: 400, h: 30 },
    walkTo: STAND.street,
    facing: 'down',
    visible: arrived,
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('c3PlantAsleep')
            ? t('The street. Steve is standing still. At last!', 'Die Straße. Steve steht still. Endlich!')
            : t("The street. Lots of people. And Steve! He's dancing.", 'Die Straße. Viele Leute. Und Steve! Er tanzt.')
        ),
    },
  },
  {
    id: 'skylight',
    name: t("Mum's window", 'Mamas Fenster'),
    rect: { x: RF.skylight.x, y: RF.skylight.y, w: RF.skylight.w, h: RF.skylight.h },
    walkTo: STAND.skylight,
    facing: 'right',
    on: {
      lookat: t("Mum's window. Shhh! Mum is sleeping down there.", 'Mamas Fenster. Pssst! Mama schläft da unten.'),
      open: t('And wake Mum? NO!', 'Und Mama wecken? NEIN!'),
      push: t('Are you crazy, Kit?', 'Bist du verrückt, Kit?'),
    },
  },
  {
    id: 'chimney',
    name: t('chimney', 'Schornstein'),
    rect: { x: 282, y: 150, w: 40, h: 110 },
    walkTo: STAND.chimney,
    facing: 'up',
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('c3PlantAsleep')
            ? t('Our chimney. The pigeon is asleep. Like London.', 'Unser Schornstein. Die Taube schläft. Wie London.')
            : t("Our chimney. With a pigeon on it. It's got its wings on its ears.", 'Unser Schornstein. Mit einer Taube drauf. Sie hält sich die Flügel an die Ohren.')
        ),
    },
  },
  {
    id: 'plantroof',
    name: t('singing plant', 'singende Pflanze'),
    rect: { x: 470, y: 40, w: 230, h: 300 },
    walkTo: STAND.plant,
    facing: 'up',
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('c3PlantAsleep')
            ? t("It's sleeping. At last. Shhh!", 'Sie schläft. Endlich. Pssst!')
            : t("The plant. From up here it's even BIGGER.", 'Die Pflanze. Von hier oben ist sie noch GRÖSSER.')
        ),
      talkto: async (ctx) => {
        if (ctx.flag('c3PlantAsleep')) return ctx.playerSay(t('Good night, plant.', 'Gute Nacht, Pflanze.'));
        await ctx.say('sprout', LA_LA);
      },
    },
    onItem: {
      use: {
        peanut: async (ctx) => {
          if (!endNeeded(ctx)) return peanutQuery(ctx);
          await peanutSay(ctx, TOOT, 'toot');
          // Short: with the walk from the window the try stays under 25 s (spec §2.8).
          await ctx.playerSay(t('Too small! We need a BIG toot!', 'Zu klein! Wir brauchen ein GROSSES Töröö!'));
          await ctx.say('bellows', t('HA! A TINY TRUMPET!', 'HA! EINE MINI-TROMPETE!'));
          await ctx.playerSay(t('A tiny trumpet… Hmm. Empty things are LOUD!', 'Eine Mini-Trompete … Hm. Leere Sachen sind LAUT!'));
        },
        wateringcan: NO_MORE_WATER,
      },
    },
  },
  {
    id: 'tomatoes',
    name: t('tomatoes', 'Tomaten'),
    rect: { x: RF.pots.x, y: RF.pots.y, w: RF.pots.w, h: RF.pots.h },
    walkTo: STAND.pots,
    facing: 'up',
    visible: (s) => !out(s),
    on: { lookat: t("Grandma's tomatoes. On our roof!", 'Omas Tomaten. Auf unserem Dach!'), pickup: t("They're Grandma's.", 'Die gehören Oma.') },
  },
  {
    id: 'drum',
    name: t('drum', 'Trommel'),
    rect: { x: 500, y: 338, w: 48, h: 40 },
    walkTo: STAND.drum,
    facing: 'left',
    visible: out,
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('c3HighNoteFailed')
            ? t("Mrs Twigg's drum. Empty inside. EMPTY things are LOUD!", 'Frau Twiggs Trommel. Innen leer. LEERE Sachen sind LAUT!')
            : t("Mrs Twigg's drum. A blue elephant. BOOM!", 'Frau Twiggs Trommel. Ein blauer Elefant. BUMM!')
        ),
      push: async (ctx) => twiggSay(ctx, t('Hands off my drum, Kit Plum!', 'Finger weg von meiner Trommel, Kit Plum!')),
    },
    onItem: {
      use: {
        peanut: async (ctx) => {
          if (endNeeded(ctx)) return toot(ctx, false);
          await ctx.playerSay(ctx.flag('c3PlantAsleep') ? t('Shhh. No more BOOM.', 'Pssst. Kein BUMM mehr.') : t("Peanut, no! That's Mrs Twigg's drum.", 'Peanut, nein! Das ist Frau Twiggs Trommel.'));
        },
      },
    },
  },
  {
    id: 'roundwindow',
    name: t('round window', 'rundes Fenster'),
    rect: { x: 64, y: 214, w: 96, h: 96 },
    walkTo: WINDOW_SPOT,
    facing: 'left',
    visible: out,
    // Chapter 4's seam (chapter4-spec.md §1.3): from the end picture on,
    // the window is the way on, and a right-click uses it.
    get defaultVerb() {
      return seamOpen(engine.state) ? 'use' : undefined;
    },
    on: {
      lookat: t("The round window. Too small for Mr Bellows' hair!", "Das runde Fenster. Zu klein für Herrn Bellows' Haare!"),
      open: windowOrRefusal,
      use: windowOrRefusal,
    },
  },
  {
    id: 'bellowsstuck',
    name: t('Mr Bellows', 'Herr Bellows'),
    rect: { x: 40, y: 190, w: 150, h: 150 },
    walkTo: WINDOW_SPOT,
    facing: 'left',
    visible: (s) => arrived(s) && !out(s),
    on: {
      lookat: t('Mr Bellows. Stuck in our window. His hair is too BIG!', 'Herr Bellows. Er steckt in unserem Fenster fest. Seine Haare sind zu GROSS!'),
      talkto: async (ctx) => {
        await ctx.playerSay(t('Are you OK?', 'Alles in Ordnung?'));
        await stuckSay(ctx, t("NO! I'M STUCK! AND I'M A ROCK STAR!", 'NEIN! ICH STECKE FEST! UND ICH BIN EIN ROCKSTAR!'));
      },
      pull: async (ctx) => {
        await ctx.animate('player', 'reach', 700);
        await stuckSay(ctx, t('OW! MY HAIR! MY BEAUTIFUL HAIR!', 'AUA! MEINE HAARE! MEINE SCHÖNEN HAARE!'));
        await ctx.playerSay(t('The window is too small. I need something… slippery.', 'Das Fenster ist zu klein. Ich brauche etwas … Rutschiges.'));
      },
      push: async (ctx) => stuckSay(ctx, t('NOT BACK IN! OUT! OUT!', 'NICHT ZURÜCK! RAUS! RAUS!')),
    },
    onItem: {
      use: {
        soap: (ctx) => splooop(ctx, false),
        peanut: (ctx) => splooop(ctx, true),
        wateringcan: t('More water? Then his hair grows MORE!', 'Noch mehr Wasser? Dann wachsen seine Haare NOCH MEHR!'),
      },
    },
  },
  {
    id: 'bellows',
    name: t('Mr Bellows', 'Herr Bellows'),
    actor: 'bellows',
    walkTo: STAND.bellows,
    facing: 'left',
    visible: out,
    on: {
      lookat: t("Mr Bellows. In Grandma's tomatoes. He smells of lemons now.", 'Herr Bellows. In Omas Tomaten. Er riecht jetzt nach Zitrone.'),
      talkto: async (ctx) => {
        if (ctx.flag('c3PlantAsleep')) return ctx.say('bellows', t('(quietly) What a concert, Kit!', '(leise) Was für ein Konzert, Kit!'));
        if (ctx.flag('c3DadWatered')) return ctx.say('bellows', t('THE SONG NEEDS AN END! A BIG, LOUD END!', 'DAS LIED BRAUCHT EIN ENDE! EIN GROSSES, LAUTES ENDE!'));
        await ctx.say('bellows', t('CAN WE PLAY NOW? MY GUITAR IS READY!', 'KÖNNEN WIR JETZT SPIELEN? MEINE GITARRE IST BEREIT!'));
      },
    },
    onItem: {
      use: {
        peanut: async (ctx) => {
          await ctx.say('bellows', SOLD_OUT);
          await peanutSay(ctx, TOOT_Q);
          if (endNeeded(ctx)) await easy(ctx, C3_EASY.R22);
        },
        bandphoto: async (ctx) =>
          ctx.say('bellows', ctx.flag('c3PlantAsleep') ? t('(quietly) Look! Now we are ALL here!', '(leise) Schau! Jetzt sind wir ALLE da!') : t('LOOK! NOW WE ARE ALL HERE!', 'SCHAU! JETZT SIND WIR ALLE DA!')),
        wateringcan: async (ctx) => ctx.say('bellows', t("MORE HAIR? NO! IT'S PERFECT!", 'MEHR HAARE? NEIN! DIE SIND PERFEKT!')),
      },
    },
  },
  {
    id: 'dad',
    name: t('Dad', 'Papa'),
    actor: 'dad',
    walkTo: STAND.dad,
    facing: 'left',
    visible: arrived,
    on: {
      lookat: async (ctx) =>
        ctx.playerSay(
          ctx.flag('c3DadWatered')
            ? t('Dad. A wet Viking. A HAPPY wet Viking.', 'Papa. Ein nasser Wikinger. Ein GLÜCKLICHER nasser Wikinger.')
            : t("Dad. A Viking with a pink shower cap. He's shaking.", 'Papa. Ein Wikinger mit rosa Duschhaube. Er zittert.')
        ),
      talkto: async (ctx) => {
        if (ctx.flag('c3PlantAsleep')) return dadSay(ctx, t('What a day! La la la!', 'Was für ein Tag! La la la!'));
        if (ctx.flag('c3HighNoteFailed')) return dadSay(ctx, t('My voice is gone. Sorry, Kit!', 'Meine Stimme ist weg. Tut mir leid, Kit!'));
        if (ctx.flag('c3DadWatered')) return dadSay(ctx, DAD_LALA, true);
        if (ctx.flag('c3StageFright')) return dadSay(ctx, t('I only sing in the SHOWER, Kit!', 'Ich singe nur unter der DUSCHE, Kit!'));
        await dadSay(ctx, t("I'm ready! … I think.", 'Ich bin bereit! … Glaube ich.'));
      },
    },
    onItem: {
      use: {
        wateringcan: async (ctx) => {
          if (ctx.flag('c3StageFright')) return atLast(ctx, true);
          await dadSay(ctx, t("Not now, Kit! I'm dry. Good.", 'Jetzt nicht, Kit! Ich bin trocken. Gut.'));
        },
        bandphoto: async (ctx) => dadSay(ctx, PHOTO_SEEN.ALL_HERE),
        soap: async (ctx) => dadSay(ctx, t("My lemon soap! Keep it. I'm a Viking now.", 'Meine Zitronenseife! Behalt sie. Ich bin jetzt ein Wikinger.')),
        peanut: async (ctx) => {
          if (!endNeeded(ctx)) return peanutQuery(ctx);
          await dadSay(ctx, t('A duet? With an elephant? … My voice is gone, Kit!', 'Ein Duett? Mit einem Elefanten? … Meine Stimme ist weg, Kit!'));
          await easy(ctx, C3_EASY.R22);
        },
      },
    },
  },
  {
    id: 'twigg',
    name: t('Mrs Twigg', 'Frau Twigg'),
    actor: 'twigg',
    walkTo: STAND.twigg,
    facing: 'right',
    visible: out,
    on: {
      lookat: t('Mrs Twigg on the drums. In a tracksuit. With three pencils.', 'Frau Twigg am Schlagzeug. Im Trainingsanzug. Mit drei Bleistiften.'),
      talkto: async (ctx) => {
        if (ctx.flag('c3PlantAsleep')) return twiggSay(ctx, RULE_NINE);
        if (ctx.flag('c3HighNoteFailed')) return twiggSay(ctx, t('An END, Kit. A loud one! VERY loud.', 'Ein ENDE, Kit. Ein lautes! SEHR laut.'));
        if (ctx.flag('c3DadWatered')) return twiggSay(ctx, SING_PLEASE);
        if (ctx.flag('c3StageFright')) return twiggSay(ctx, t("Shy? Mr Plum, it's only London.", 'Schüchtern? Herr Plum, das ist doch nur London.'));
        await twiggSay(ctx, t('Places, everybody! … Please.', 'Auf die Plätze, alle! … Bitte.'));
      },
    },
    onItem: {
      use: {
        peanut: async (ctx) => {
          if (endNeeded(ctx)) return toot(ctx, true);
          await peanutQuery(ctx);
        },
        bandphoto: async (ctx) => twiggSay(ctx, PHOTO_SEEN.ALL_HERE),
        wateringcan: async (ctx) => twiggSay(ctx, t("Kit Plum. DON'T.", 'Kit Plum. NICHT.')),
      },
    },
  },
  {
    id: 'grandma',
    name: t('Grandma', 'Oma'),
    actor: 'grandma',
    walkTo: STAND.grandma,
    facing: 'right',
    visible: out,
    on: {
      lookat: t('Grandma. On skates. On a roof. Of course.', 'Oma. Auf Inlinern. Auf einem Dach. Natürlich.'),
      talkto: async (ctx) =>
        ctx.say(
          'grandma',
          ctx.flag('c3DadWatered') ? t('What a lovely concert!', 'Was für ein schönes Konzert!') : t('Can I water something, dear? ANYTHING?', 'Kann ich irgendwas gießen, Schätzchen? IRGENDWAS?')
        ),
    },
    onItem: {
      use: {
        wateringcan: async (ctx) => {
          if (ctx.flag('c3StageFright')) return atLast(ctx, false);
          await ctx.say('grandma', t('My can! … But no plants, Kit says.', 'Meine Kanne! … Aber keine Pflanzen, sagt Kit.'));
        },
        bandphoto: async (ctx) => ctx.say('grandma', PHOTO_SEEN.GRANDMA),
        peanut: async (ctx) => {
          if (!endNeeded(ctx)) return peanutQuery(ctx);
          await ctx.say('grandma', t('Peanut? Can I water him, dear? Elephants LOVE water!', 'Peanut? Darf ich ihn gießen, Schätzchen? Elefanten LIEBEN Wasser!'));
          await ctx.playerSay(t("NO! He's a GROW-A-PET!", 'NEIN! Er ist ein GROW-A-PET!'));
          await easy(ctx, C3_EASY.R22);
        },
      },
    },
  },
  wandaHotspot(),
];

// ---- layers (spec §2.8) -----------------------------------------------------------------

const DRUM_DEPTH = 378;
const LIGHT_ALPHA = 0.05;

/** An svg layer in its box. */
const boxed = (id: string, depth: number, b: Box, svg: string, visible?: (s: GameState) => boolean): LayerDef => ({
  id,
  depth,
  x: b.x,
  y: b.y,
  w: b.w,
  h: b.h,
  svg,
  ...(visible ? { visible } : {}),
});
/** A staging layer: alpha 0 until a scene shows it, no `visible`. */
const stage = (id: string, b: Box, svg: string, depth: number = Layer.FRONT): LayerDef => ({ id, depth, x: b.x, y: b.y, w: b.w, h: b.h, svg, alpha: 0 });
const FULL: Box = { x: 0, y: 0, w: W, h: H };

/** The staging layers (`resetStaging` puts them back). */
const STAGING = [
  'windowtwinkle',
  'tiles',
  'tiles2',
  'pigeonsroof',
  'skylightlid',
  'mumhead',
  'mumcalm',
  'bellowsflap',
  'soapfoam',
  'peanutin',
  'splat',
  'waterarc',
  'bigdrop',
  'mane',
  'maneflat',
  'pencil0',
  'pencil1',
  'pencil2',
  'tootblast',
  'cuckoopop',
];

const layers: LayerDef[] = [
  boxed('sky', Layer.BEHIND, FULL, skyArt()),
  boxed('skyrain', Layer.BEHIND, FULL, skyRainArt(), done),
  boxed('raincloud', Layer.BEHIND, FULL, rainCloudArt(), done),
  boxed('skyline', Layer.BEHIND, FULL, skylineArt()),
  boxed('rooftops', Layer.BEHIND, FULL, rooftopsArt(false), (s) => !asleep(s)),
  boxed('rooftopsasleep', Layer.BEHIND, FULL, rooftopsArt(true), asleep),
  // The man in pyjamas shakes his pillow at the plant (an ambient swaps the frames).
  { id: 'pyjama', depth: Layer.BEHIND, x: PYJAMA_BOX.x, y: PYJAMA_BOX.y, image: PYJAMA_FRAMES[0].key, visible: (s) => !asleep(s) },
  boxed('gable', Layer.BEHIND, FULL, gableArt()),
  boxed('pigeon', Layer.BEHIND, PIGEON_BOX, pigeonArt(false), (s) => !asleep(s)),
  boxed('pigeonasleep', Layer.BEHIND, PIGEON_BOX, pigeonArt(true), asleep),
  stage('tiles', TILES_BOX, tilesArt(false), Layer.BEHIND),
  stage('tiles2', TILES_BOX, tilesArt(true), Layer.BEHIND),
  { id: 'plantroof', depth: Layer.BEHIND, x: PLANT_BOX.x, y: PLANT_BOX.y, anim: 'roof-plant', visible: (s) => !asleep(s) },
  boxed('plantsleep', Layer.BEHIND, PLANTSLEEP_BOX, plantSleepArt(false), (s) => asleep(s) && !done(s)),
  boxed('plantgrown', Layer.BEHIND, PLANTSLEEP_BOX, plantSleepArt(true), done),
  stage('pigeonsroof', PIGEONS_BOX, pigeonsArt(), Layer.BEHIND),
  boxed('terrace', Layer.BEHIND, FULL, terraceArt()),
  stage('skylightlid', LID_BOX, skylightLidArt(), Layer.BEHIND),
  stage('mumhead', MUM_BOX, mumHeadArt(false), Layer.BEHIND),
  stage('mumcalm', MUM_BOX, mumHeadArt(true), Layer.BEHIND),
  boxed('tomatoes', Layer.BEHIND, TOMATOES_BOX, tomatoesArt(false), (s) => !out(s)),
  boxed('tomatoesflat', Layer.BEHIND, TOMATOES_BOX, tomatoesArt(true), out),
  // Mr Bellows stuck in the round window (two frames: arms down, arms up).
  { id: 'bellowsstuck', depth: Layer.BEHIND, x: STUCK_BOX.x, y: STUCK_BOX.y, image: STUCK_FRAMES[0].key, visible: (s) => arrived(s) && !out(s) },
  { id: 'bellowsflap', depth: Layer.BEHIND, x: STUCK_BOX.x, y: STUCK_BOX.y, image: STUCK_FRAMES[1].key, alpha: 0 },
  stage('soapfoam', FOAM_BOX, soapFoamArt(), Layer.BEHIND),
  boxed('grain', Layer.BEHIND, FULL, grainArt()),
  // The terrace's occluders: the toy elephant drum, Peanut in it, the
  // broken pots in front of Mr Bellows, the parapet.
  boxed('drum', DRUM_DEPTH, DRUM_BOX, drumArt(), out),
  stage('peanutin', PEANUTIN_BOX, peanutInArt(), DRUM_DEPTH + 1),
  boxed('potsfront', 400, POTSFRONT_BOX, potsFrontArt(), out),
  boxed('parapet', 448, PARAPET_BOX, parapetArt()),
  // In front: the street's heads and phones, the rain, the light.
  // Steve dances among them until the plant sleeps; then he stands still.
  { id: 'streetcrowd', depth: Layer.FRONT, x: CROWD_BOX.x, y: CROWD_BOX.y, anim: 'roof-crowd', visible: (s) => arrived(s) && !asleep(s) },
  { id: 'streetcrowdstill', depth: Layer.FRONT, x: CROWD_BOX.x, y: CROWD_BOX.y, anim: 'roof-crowd-still', visible: (s) => arrived(s) && asleep(s) },
  { id: 'rain', depth: Layer.FRONT, x: 0, y: 0, anim: 'roof-rain', visible: done },
  { ...boxed('light', Layer.FRONT, FULL, lightArt(false), (s) => !done(s)), alpha: LIGHT_ALPHA },
  { ...boxed('lightrain', Layer.FRONT, FULL, lightArt(true), done), alpha: 0.18 },
  // Chapter 4's seam: the round window twinkles (the nudge).
  stage('windowtwinkle', TWINKLE_BOX, windowTwinkleArt()),
  // Staging over everything.
  stage('splat', SPLAT_BOX, splatArt()),
  stage('waterarc', WATER_BOX, waterArcArt()),
  stage('bigdrop', BIGDROP_BOX, bigDropArt()),
  stage('mane', MANE_BOX, manePuffArt()),
  stage('maneflat', FLAT_BOX, maneFlatArt()),
  stage('pencil0', PENCIL_BOX, pencilArt(0)),
  stage('pencil1', PENCIL_BOX, pencilArt(1)),
  stage('pencil2', PENCIL_BOX, pencilArt(2)),
  stage('notes', NOTES_BOX, notesArt()),
  stage('notes2', NOTES_BOX, notesArt()),
  stage('notes3', NOTES_BOX, notesArt()),
  stage('zzz', ZZZ_BOX, zzzArt()),
  stage('tootblast', BLAST_BOX, blastArt()),
  stage('cuckoopop', CUCKOO_BOX, cuckooArt()),
  // `startChapter4` fades it in before the title card (chapter4-spec.md §2.1).
  stage('blackout', FULL, blackoutArt()),
];

// ---- placing everybody ------------------------------------------------------------------

/** The band and the voices on their spots (by the flags). */
function placeCast(ctx: ScriptContext): void {
  const isOut = !!ctx.flag('c3BellowsOut');
  ctx.place('dad', SPOT.dad.x, SPOT.dad.y, 'down');
  for (const id of ['bellows', 'twigg', 'grandma'] as const) {
    const at = isOut ? SPOT[id] : AWAY;
    ctx.place(id, at.x, at.y, id === 'grandma' ? 'left' : 'down');
  }
  for (const [id, at] of Object.entries(VOICE)) ctx.place(id, at.x, at.y);
  ctx.place('peanutvoice', AWAY.x, AWAY.y);
}

/** The seam's nudge (chapter4-spec.md §1.3): once per visit, after 25 s
 *  without a click. Reset by `onEnter`. */
let nudge = { done: false, acts: -1, since: 0 };

/** Brrr. Rain. … In, Kit. The window! — while the round window twinkles. */
const seamNudge = {
  every: [1000, 1000] as [number, number],
  run: async (ctx: ScriptContext) => {
    if (nudge.done || !seamOpen(ctx.state)) return;
    if (nudge.acts !== ctx.playerActs || !idle(ctx)) {
      nudge.acts = ctx.playerActs;
      nudge.since = ctx.gameTime;
      return;
    }
    if (ctx.gameTime - nudge.since < 25000) return;
    nudge.done = true;
    const ring = layer(ctx, 'windowtwinkle');
    await ctx.cutscene(async () => {
      await Promise.all([
        ctx.say('player', C4_LINES.ROOF_NUDGE),
        (async () => {
          await ctx.tween(ring, { alpha: 1 }, 500, { skippable: false });
          await ctx.tween(ring, { alpha: 0 }, 500, { skippable: false });
        })(),
      ]);
    });
  },
};

/** Set by `onEnter` on a load inside the song: the starter sings on. */
let songDue = false;

// ---- the room ---------------------------------------------------------------------------

const room: RoomDef = {
  id: 'roof',
  name: t('the roof', 'das Dach'),
  layers,
  walkArea: [P(150, 372), P(790, 372), P(930, 444), P(120, 444)],
  scaling: { yTop: 372, scaleTop: 0.96, yBottom: 444, scaleBottom: 1.06 },
  actors: withC2Actors([
    { id: 'dad', x: SPOT.dad.x, y: SPOT.dad.y },
    { id: 'bellows', x: AWAY.x, y: AWAY.y },
    { id: 'twigg', x: AWAY.x, y: AWAY.y },
    { id: 'grandma', x: AWAY.x, y: AWAY.y },
    { id: 'peanut', x: AWAY.x, y: AWAY.y },
    ...Object.entries(VOICE).map(([id, at]) => ({ id, x: at.x, y: at.y })),
  ]),
  assets: withC2Casts({
    svgActors: [...DAD_CAST, ...TWIGG_ROOF_CAST, BELLOWS_HAIR_ACTOR, ...GRANDMA_WATER_CAST],
    svgImages: [...PLANT_FRAMES, ...STUCK_FRAMES, ...PYJAMA_FRAMES, ...CROWD_FRAMES, ...CROWDSTILL_FRAMES, ...RAIN_FRAMES],
    anims: [
      { key: 'roof-plant', frameRate: 3, textures: PLANT_FRAMES.map((f) => f.key) },
      { key: 'roof-crowd', frameRate: 2, textures: CROWD_FRAMES.map((f) => f.key) },
      { key: 'roof-crowd-still', frameRate: 2, textures: CROWDSTILL_FRAMES.map((f) => f.key) },
      { key: 'roof-rain', frameRate: 8, textures: RAIN_FRAMES.map((f) => f.key) },
    ],
  }),
  entries: { window: { x: WINDOW_SPOT.x, y: WINDOW_SPOT.y, facing: 'right' } },
  hotspots,
  // From the count-in to the TOOT (spec §2.8, §9.3); before, the room keeps
  // no track (`startRoof` stops the previous one).
  get music() {
    return on('c3StageFright') && !on('c3PlantAsleep') ? 'vikings' : undefined;
  },
  ambients: [
    {
      // The starter (§6.0): the rest of each beat after the player's turn,
      // and the song after a load inside it.
      every: [200, 200],
      run: async (ctx) => {
        if (turnTaken(ctx, TURN.stuck)) return ctx.cutscene(stuckHair);
        if (turnTaken(ctx, TURN.out) && !ctx.flag('c3StageFright')) return ctx.cutscene(stageFright);
        if (turnTaken(ctx, TURN.shy)) return ctx.cutscene(shyRest);
        if (turnTaken(ctx, TURN.high) && !ctx.flag('c3HighNoteFailed')) return ctx.cutscene(achoo);
        if (turnTaken(ctx, TURN.again)) return ctx.cutscene(againRest);
        if (turnTaken(ctx, TURN.tag) && !ctx.flag('c3Tagged')) return ctx.cutscene(tagA);
        if (turnTaken(ctx, TURN.ten)) return ctx.cutscene(tenRest);
        if (turnTaken(ctx, TURN.phone) && !ctx.flag('chapter3Done')) return ctx.cutscene(tagB);
        if (turnTaken(ctx, TURN.rain)) return ctx.cutscene(rainRest);
        if (songDue && idle(ctx)) {
          songDue = false;
          if (ctx.flag('c3DadWatered') && !ctx.flag('c3SongSung')) await ctx.cutscene(resumeSong);
        }
      },
    },
    {
      // Music notes float up from the flower while it sings.
      every: [2600, 3600],
      run: async (ctx) => {
        if (ctx.flag('c3PlantAsleep')) return;
        await notesUp(ctx, ctx.gameTime % 2 < 1 ? 'notes' : 'notes2', false);
      },
    },
    {
      // The man in pyjamas shakes his pillow at the plant.
      every: [6000, 10000],
      run: async (ctx) => {
        if (ctx.flag('c3PlantAsleep')) return;
        const p = layer(ctx, 'pyjama') as Phaser.GameObjects.Image;
        let n = 0;
        ctx.scene.time.addEvent({
          delay: 180,
          repeat: 5,
          callback: () => {
            if (p.active) p.setTexture(PYJAMA_FRAMES[++n % 2].key);
          },
        });
      },
    },
    {
      // After the ACHOO (once it has started again) the plant sings its first
      // line again and again (the notes ambient goes on meanwhile).
      every: [12000, 18000],
      run: async (ctx) => {
        if (!endNeeded(ctx) || !ctx.flag(`once:${TURN.again}`) || !idle(ctx)) return;
        await ctx.say('sprout', VIKINGS);
      },
    },
    {
      // Asleep: Zzz rises, and the plant snores softly.
      every: [10000, 16000],
      run: async (ctx) => {
        if (!ctx.flag('c3PlantAsleep') || !idle(ctx)) return;
        void zzzUp(ctx);
        await ctx.say('sprout', ZZZ);
      },
    },
    seamNudge,
  ],
  onExit: async () => dropTurn(),
  onEnter: async (ctx) => {
    dropTurn(); // turns aren't saved: given again below
    songDue = false;
    nudge = { done: false, acts: -1, since: 0 };
    layer(ctx, 'blackout').setAlpha(0);
    c3Items(ctx);
    placeWanda(ctx, 'window');
    placeCast(ctx);
    // The room keeps no track before the count-in and after the TOOT: a load
    // or a jump must not carry one in (RoomScene plays `music` only when set).
    if (!(ctx.flag('c3StageFright') && !ctx.flag('c3PlantAsleep'))) ctx.stopMusic();
    if (arriving) {
      // §6.17: Kit comes out of the window onto the crate (roofArrival hops her down).
      ctx.place('player', CRATE_TOP.x, CRATE_TOP.y, 'right');
    } else if (Math.hypot(ctx.player.x - WINDOW_SPOT.x, ctx.player.y - WINDOW_SPOT.y) < 8) {
      // The entry (a jump) is in front of Grandma's tomato pots, where Mr
      // Bellows lands: Kit stands beside them.
      ctx.place('player', STAND.aside.x, STAND.aside.y, ctx.flag('c3BellowsOut') ? 'right' : 'left');
    }
    // The turns (§6.0, and the rests of the split scenes), from the flags.
    const f = (k: string) => !!ctx.flag(k);
    const played = (k: string) => f(`once:${k}`);
    if (f('c3RoofArrived') && !f('c3BellowsOut') && !played(TURN.stuck)) {
      if (!arriving) giveTurn(ctx, TURN.stuck); // else at the end of the arrival
    } else if (f('c3BellowsOut') && !f('c3StageFright')) giveTurn(ctx, TURN.out);
    else if (f('c3StageFright') && !f('c3DadWatered') && !played(TURN.shy)) giveTurn(ctx, TURN.shy);
    else if (f('c3DadWatered') && !f('c3SongSung')) songDue = true;
    else if (f('c3SongSung') && !f('c3HighNoteFailed')) giveTurn(ctx, TURN.high);
    else if (f('c3HighNoteFailed') && !f('c3PlantAsleep') && !played(TURN.again)) giveTurn(ctx, TURN.again);
    else if (f('c3PlantAsleep') && !f('c3Tagged')) giveTurn(ctx, TURN.tag);
    else if (f('c3Tagged') && !played(TURN.ten) && !f('chapter3Done')) giveTurn(ctx, TURN.ten);
    else if (f('c3Tagged') && !f('chapter3Done')) giveTurn(ctx, TURN.phone);
    else if (f('chapter3Done') && !played(TURN.rain)) giveTurn(ctx, TURN.rain);
  },
};

// The trip to the roof (spec §6.17), run by `startRoof` in c3.ts.
c3Hooks.startRoof = roofArrival;

/** The roof's dev scenes (spec §9.4), on the chapter-3 end constants of
 *  dev.ts (which chapter 4's scenes start from). */
export const ROOF: RoomModule = {
  room,
  dialogs: { vikingsong },
  devScenes: [
    devScene('c3-roof', 'Ch3 · roof, Mr Bellows stuck', 'roof', 'window', C3_ROOF, I3R),
    devScene('c3-roof-out', 'Ch3 · everybody out, stage fright', 'roof', 'window', C3_ROOF_OUT, [...I3END, 'wateringcan']),
    devScene('c3-roof-song', 'Ch3 · the song, verse 3', 'roof', 'window', { ...C3_ROOF_OUT, c3DadWatered: true, c3Verse: 2 }, I3END),
    devScene('c3-roof-highnote', 'Ch3 · after ACHOO, the plant sings on', 'roof', 'window', C3_ROOF_SUNG, I3END),
    // Chapter 4 starts from here: its once keys as fresh as in a playthrough.
    devScene('c3-end', 'Ch3 · to be continued (rain)', 'roof', 'window', { ...CH3_DONE, ...C4_FRESH }, I3END),
  ],
};
