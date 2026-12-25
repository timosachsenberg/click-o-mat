import { engine } from '../../engine/Engine';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { type AmbientDef, type AssetManifest, type DialogDef, type HotspotDef, Layer, type LayerDef, type Script, type Vec2 } from '../../engine/types';
import {
  ABOARD5, ABOARD_K, AWAY5, BIRDS5, BOAT5, CAN5, CANAL5_ANIMS, CANAL5_FRAMES, CAP5, DAWN5, DAYONE, DROP5, DUCKS5, DUSTHAND5, FARBOAT, FLOWER5, GLITTER5, HANKY5, HEART5, MAMA5, NUT5, POUR5, RIBBON5,
  ROOF5, ROPE5, TOOT5, VINE5, WATCH, WAVE5, awayArt, beams5, bgEvening, birds5, boat5, can5Art, cap5Art, dawn5, dayOne, drop5, dustHand5, farBoat, farEvening, glitter5, hanky5, heart5, light5, nut5, pour5,
  ribbon5, rope5, toot5, vine5, watchArt, wave5,
} from '../art/canal5';
import { CN } from '../art/canal';
import { KIT_REACH_HAND } from '../art/cast/kit';
import { GOLDDUST } from '../art/flower';
import { MAMA_ABOARD_TOP } from '../art/cast/mama';
import {
  C5_AMBIENTS, C5_EXTRAS, C5_FLOWER_SPOTS, C5_PARK, C5_WANDA, type C5Reactions, type C5Table, KIT, PEANUT, TWIGG, type WhoKey, activeSays5, c5AskHelper, c5Go, c5Hooks, c5Hotspots, c5Items, c5Music, c5Party, easy5,
  hasActor, holds, lazy5, move5, say5, setSwap, swap, tickle, voiceAt, wrong5,
} from '../c5';
import { giveTurn } from '../c2';
import { t } from '../lang';
import { hopTo } from '../moves';

/**
 * The canal in chapter 5 (chapter5-spec.md F1–G3): the evening of the last
 * capsule, Peanut's mum, and the goodbye. The room itself (walk area, scaling,
 * entry) is `rooms/canal.ts`; everything chapter 5 shows and says is here, and
 * the scenes go in through `c5Hooks`.
 *
 * Where things are, by flag: the capsule in Kit's hand → on the towpath
 * (`c5CapsuleDown`) → Mum on the towpath (`c5Mum`) → she sits on BETTY's roof
 * (`c5Back`) → Peanut beside her with the scarf (`c5Scarf`) → no boat any more
 * (`c5Goodbye`): a last, quiet turn (`c5Monday`), and the room hands over to the
 * classroom.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (s: GameState, k: string): boolean => !!s.getFlag(k);
const W = CN.w;
const H = CN.h;

/** Peanut's place in his mum's trunk (feet). */
const HUG = P(844, 427);
/** The talk (F5, F6): Peanut's body in front of Mum's trunk, clear of it, Kit's body away from the flower. */
const TALK = { peanut: P(726, 420), kit: P(572, 410) };
/** The last achoo (G1): Kit down on one knee, his trunk in her hand, in front of Mum's trunk. */
const HOLD = { kit: P(692, 418), peanut: P(724, 426) };
/** Kit in front of the capsule. */
const AT_CAPSULE = P(818, 412);
/** Kit's own place in the evening. */
const KIT_AT = P(648, 415);
/** Where Peanut turns round once more (G1), his jump onto BETTY's roof, and his seat: up on his mum's head (G2). */
const LAST_LOOK = P(776, 420);
const ON_ROOF = P(772, ROOF5.y + 2);
const ON_MUM = P(ABOARD5.x + MAMA_ABOARD_TOP.x * ABOARD_K + 4, ABOARD5.y + MAMA_ABOARD_TOP.y * ABOARD_K + 6);
/** Peanut's feet when he sits on the tip of her trunk, held up, on the boat. */
const TRUNK_UP = P(ABOARD5.x + 40 * ABOARD_K, ABOARD5.y + 22 * ABOARD_K);
/** Mrs Twigg beside Kit after the goodbye (G3). */
const TWIGG_COMES = P(706, 412);
const MAMA_VOICE = P(MAMA5.x + 122, 236);

// ---- who stands where (c5.ts's rows for the canal) ---------------------------------------------

// The tall two stand well to the left: Grandma's and Grandpa's lines run over their own heads only.
C5_PARK.canal = { player: KIT_AT, peanut: P(730, 425), twigg: P(222, 408), dad: P(268, 420) };
C5_WANDA.canal = P(516, 404);
C5_FLOWER_SPOTS.canal = [P(608, 410), P(646, 422)];
C5_EXTRAS.canal = (s) =>
  on(s, 'chapter5Done')
    ? []
    : [
        { id: TWIGG, ...(on(s, 'c5Goodbye') ? TWIGG_COMES : C5_PARK.canal.twigg!), facing: 'right' },
        { id: 'dad', ...C5_PARK.canal.dad!, facing: 'right' },
        { id: 'grandma', x: 412, y: 424, facing: 'right' },
        { id: 'grandpa', x: 466, y: 408, facing: 'right' },
        ...(on(s, 'c5Goodbye') ? [] : on(s, 'c5Scarf') ? [{ id: PEANUT, ...ON_MUM, facing: 'down' as const }] : on(s, 'c5Back') ? [{ id: PEANUT, ...LAST_LOOK, facing: 'left' as const }] : []),
      ];

// ---- transient staging (never saved: every entry starts it anew) -------------------------------

const stage = {
  /** G1: Mum is still on her way to the boat although `c5Back` is set. */
  boarding: false,
  /** Where the gold dust of a sneeze blows to. */
  dust: P(0, 0),
  /** F5/F6: which choices are used. */
  said: new Set<string>(),
};
const DUST_AT_FLOWER = P(600, 350);
const reset = (): void => {
  stage.boarding = false;
  stage.dust = DUST_AT_FLOWER;
  stage.said.clear();
};
reset();

const mumHere = (s: GameState): boolean => on(s, 'c5Mum') && (!on(s, 'c5Back') || stage.boarding);
const mumAboard = (s: GameState): boolean => on(s, 'c5Back') && !stage.boarding;
const flowerAwake = (s: GameState): boolean => on(s, 'c5Mum') && on(s, 'once:c5MumAsks') && !on(s, 'c5Back');

// ---- art ---------------------------------------------------------------------------------------

export const CANAL5_ASSETS: AssetManifest = { svgImages: CANAL5_FRAMES, anims: CANAL5_ANIMS };

const B = Layer.BEHIND;
const F = Layer.FRONT;
const hidden = { alpha: 0 } as const;

export const canal5Layers = lazy5((): LayerDef[] => [
  { id: 'far5', depth: B, w: W, h: H, svg: farEvening() },
  { id: 'birds5', depth: B, x: 1010, y: 40, ...BIRDS5, svg: birds5(), ...hidden },
  { id: 'bg5', depth: B, w: W, h: H, svg: bgEvening() },
  { id: 'glitterA5', depth: B, ...GLITTER5, svg: glitter5(0) },
  { id: 'glitterB5', depth: B, ...GLITTER5, svg: glitter5(1), alpha: 0.3 },
  { id: 'ducks5', depth: B, x: 306, y: 288, w: DUCKS5.w, h: DUCKS5.h, anim: 'canal5-ducks' },
  { id: 'boatempty5', depth: B, ...BOAT5, svg: boat5(false), visible: (s) => !on(s, 'c5Back') },
  { id: 'boat5', depth: B, ...BOAT5, svg: boat5(true), visible: (s) => on(s, 'c5Back') && !on(s, 'c5Goodbye') },
  { id: 'mamasit5', depth: B, ...ABOARD5, anim: 'canal5-mama-sit', visible: (s) => mumAboard(s) && !on(s, 'c5Goodbye') },
  { id: 'wave5', depth: B, ...WAVE5, svg: wave5(), ...hidden },
  { id: 'rope5', depth: B, ...ROPE5, svg: rope5(), visible: (s) => !on(s, 'c5Goodbye') },
  { id: 'vine5', depth: B, ...VINE5, svg: vine5() },
  { id: 'flower5', depth: B, ...FLOWER5, anim: 'canal5-flower-asleep' },
  { id: 'can5', depth: CAN5.y + 34, ...CAN5, svg: can5Art(), visible: (s) => !holds(s, 'can5', KIT) },
  { id: 'capsule5', depth: 396, ...CAP5, svg: cap5Art(), visible: (s) => on(s, 'c5CapsuleDown') && !on(s, 'c5Mum') },
  { id: 'mama5', depth: 422, ...MAMA5, anim: 'canal5-mama-idle', visible: mumHere },
  { id: 'mamatip5', depth: 436, ...MAMA5, anim: 'canal5-mama-hugtip', visible: mumHere, ...hidden },
  { id: 'drop5', depth: 437, x: 0, y: 0, ...DROP5, svg: drop5(), ...hidden },
  { id: 'pour5', depth: 437, x: 0, y: 0, ...POUR5, svg: pour5(), ...hidden },
  { id: 'nut5', depth: 437, x: 0, y: 0, ...NUT5, svg: nut5(), ...hidden },
  { id: 'caphand5', depth: 437, x: 0, y: 0, w: CAP5.w, h: CAP5.h, svg: cap5Art(true), ...hidden },
  ...[0, 1].map((f): LayerDef => ({ id: `dusthand5${f}`, depth: 437, x: 0, y: 0, ...DUSTHAND5, svg: dustHand5(f), ...hidden })),
  { id: 'toot5', depth: 438, x: 0, y: 0, ...TOOT5, svg: toot5(), ...hidden },
  { id: 'hanky5', depth: 437, x: 0, y: 0, ...HANKY5, svg: hanky5(), ...hidden },
  { id: 'ribbon5', depth: 437, x: 0, y: 0, ...RIBBON5, svg: ribbon5(0), ...hidden },
  { id: 'dust5', depth: 438, x: 0, y: 0, ...{ w: GOLDDUST.w, h: GOLDDUST.h }, anim: 'canal5-dust', ...hidden },
  { id: 'beams5', depth: F, w: W, h: H, svg: beams5(), alpha: 0.5 },
  { id: 'light5', depth: F, w: W, h: H, svg: light5() },
  { id: 'dawn5', depth: F, ...DAWN5, svg: dawn5(), ...hidden },
  { id: 'heart5', depth: F, x: 0, y: 0, ...HEART5, svg: heart5(), ...hidden },
  { id: 'dayone5', depth: F, x: 0, y: 0, ...DAYONE, svg: dayOne(), ...hidden },
  // G3: the picture of the boat going, over the whole room.
  { id: 'away5', depth: F, parallax: 0, w: AWAY5.w, h: AWAY5.h, svg: awayArt(), ...hidden },
  { id: 'farboatA5', depth: F, parallax: 0, w: FARBOAT.w, h: FARBOAT.h, svg: farBoat(0), ...hidden },
  { id: 'farboatB5', depth: F, parallax: 0, w: FARBOAT.w, h: FARBOAT.h, svg: farBoat(1), ...hidden },
  { id: 'watch5', depth: F, parallax: 0, x: 70, y: 116, ...WATCH, svg: watchArt(), ...hidden },
  { id: 'black5', depth: F, parallax: 0, w: AWAY5.w, h: AWAY5.h, svg: `<rect width="${AWAY5.w}" height="${AWAY5.h}" fill="#0a0614"/>`, ...hidden },
]);

/** While Peanut's mum stands on the towpath, nobody walks through her. */
export const canal5Walk = (s: GameState): Vec2[] =>
  mumHere(s) ? [P(200, 356), P(770, 356), P(796, 406), P(872, 416), P(872, 444), P(200, 444)] : [P(200, 356), P(1392, 356), P(1392, 444), P(200, 444)];

// ---- small stage hands -----------------------------------------------------------------------------

type Spr = Phaser.GameObjects.Sprite;
const layer = (ctx: ScriptContext, id: string) => ctx.layerObj(id);
const spr = (ctx: ScriptContext, id: string): Spr => ctx.layerObj(id) as Spr;

/** Put a hidden prop at `at` (its middle) and show it. */
function show(ctx: ScriptContext, id: string, at: Vec2, scale = 1): void {
  layer(ctx, id).setOrigin(0.5).setPosition(at.x, at.y).setAngle(0).setAlpha(1).setData('k', scale);
}
const fade = (ctx: ScriptContext, id: string, alpha: number, ms: number): Promise<void> => ctx.tween(layer(ctx, id), { alpha }, ms);

/** The camera to the world point `x, y` at `zoom`, both at once (Phaser would clamp the way at the old zoom). */
async function camTo(ctx: ScriptContext, x: number, y: number, zoom: number, ms: number): Promise<void> {
  const cam = ctx.scene.cameras.main;
  engine.roomScene.releaseCamera();
  const [w, h] = [cam.width / zoom / 2, cam.height / zoom / 2];
  const cx = Math.min(W - w, Math.max(w, x));
  const cy = Math.min(H - h, Math.max(h, y));
  await ctx.tween(cam, { zoom, scrollX: cx - cam.width / 2, scrollY: cy - cam.height / 2, ease: 'Sine.easeInOut' }, ms);
  engine.roomScene.syncView();
}

type MamaPose = 'idle' | 'talk' | 'hug' | 'walk';
function mamaPose(ctx: ScriptContext, pose: MamaPose): void {
  const m = spr(ctx, 'mama5');
  if (m.anims.currentAnim?.key !== `canal5-mama-${pose}`) m.play(`canal5-mama-${pose}`);
  layer(ctx, 'mamatip5').setAlpha(pose === 'hug' ? 1 : 0);
}
/** Peanut's body stands in the curl of her trunk. */
const cuddled = (ctx: ScriptContext): boolean => hasActor(ctx, PEANUT) && Math.hypot(ctx.actor(PEANUT).x - HUG.x, ctx.actor(PEANUT).y - HUG.y) < 14;
const restPose = (ctx: ScriptContext): void => mamaPose(ctx, cuddled(ctx) ? 'hug' : 'idle');

/** Peanut's mum says `line` (on the towpath her mouth moves; aboard she is a voice over her head). */
async function mumSays(ctx: ScriptContext, line: string): Promise<void> {
  if (!mumHere(ctx.state)) return voiceAt(ctx, 'mama', P(ABOARD5.x + 76, ABOARD5.y + 122), line);
  mamaPose(ctx, 'talk');
  try {
    await voiceAt(ctx, 'mama', MAMA_VOICE, line);
  } finally {
    if (ctx.state.currentRoom === 'canal' && ctx.state === engine.state) restPose(ctx);
  }
}

function flowerPose(ctx: ScriptContext, pose: 'asleep' | 'awake' | 'one' | 'inhale' | 'achoo'): void {
  const f = spr(ctx, 'flower5');
  if (f.anims.currentAnim?.key !== `canal5-flower-${pose}`) f.play(`canal5-flower-${pose}`);
}
const flowerRest = (ctx: ScriptContext): void => flowerPose(ctx, flowerAwake(ctx.state) ? 'awake' : 'asleep');

const facingAll = (ctx: ScriptContext, dir: 'left' | 'right'): void => {
  for (const id of ['dad', TWIGG, 'grandma', 'grandpa', 'wanda']) if (hasActor(ctx, id)) ctx.face(id, dir);
};

/** A little heart goes up from `at`. */
async function heart(ctx: ScriptContext, at: Vec2): Promise<void> {
  show(ctx, 'heart5', at);
  await ctx.tween(layer(ctx, 'heart5'), { y: at.y - 46, alpha: 0, ease: 'Sine.easeOut' }, 1300);
}

// ---- arriving, and every load --------------------------------------------------------------------------

const L = {
  WHAT: t("Grandpa? What's in it?", 'Opa? Was ist da drin?'),
  TWOS: t('I… Oh. OH. They come in TWOS. I forgot!', 'Ich … Oh. OH. Es gibt sie immer ZU ZWEIT. Das habe ich vergessen!'),
  TWO_WHAT: t('Two WHAT?', 'Zwei WAS?'),
  ONE_DROP: t('One drop, Kit. ONE.', 'Ein Tropfen, Kit. EINER.'),
  MUM: t('… Toot? (… Mum?)', '… Töröö? (… Mama?)'),
  HRRRM: t('Hrrrm. Hrrrrrm?', 'Hrrrm. Hrrrrrm?'),
};

c5Hooks.enter.canal = async (ctx, via) => {
  reset();
  const s = ctx.state;
  if (on(s, 'c5Goodbye')) {
    // The boat has gone: the last turn here comes back by itself (`C5_TURNS`).
    if (on(s, 'chapter5Done')) await c5Go(ctx, 'bedroom', 'door');
    else flowerRest(ctx);
    return;
  }
  layer(ctx, 'mamatip5').setAlpha(0);
  flowerRest(ctx);
  if (on(s, 'c5Mum') && !on(s, 'c5KitSwap') && !on(s, 'once:c5MumAsks') && hasActor(ctx, PEANUT)) ctx.place(PEANUT, HUG.x, HUG.y, 'right');
  if (mumHere(s)) restPose(ctx);
  await ctx.repaint();
  // F1 comes after a turn of the player's (`c5Evening`): the last sneeze has just played.
  if (via && lastCapsuleDue(s)) await ctx.cutscene(comesIn);
};

/** F1 is still to come (the turn `c5Evening`, `C5_TURNS`). */
const lastCapsuleDue = (s: GameState): boolean => !on(s, 'c5CapsuleDown') && !on(s, 'c5Mum') && !on(s, 'once:c5Canal');

/** Evening: Kit walks up to the others. */
const comesIn: Script = async (ctx) => {
  ctx.place(KIT, 372, 436, 'right');
  await ctx.roomShown();
  facingAll(ctx, 'right');
  await move5(ctx, KIT, KIT_AT, 'left');
};

/** F1: everybody is there, the capsule in Kit's hand. */
const lastCapsule: Script = async (ctx) => {
  ctx.setFlag('once:c5Canal');
  facingAll(ctx, 'right');
  await move5(ctx, KIT, KIT_AT, 'left');
  // The capsule on her open hand.
  show(ctx, 'caphand5', P(KIT_AT.x - 25, KIT_AT.y - 47));
  await ctx.wait(700);
  await say5(ctx, KIT, L.WHAT);
  await say5(ctx, 'grandpa', L.TWOS);
  await say5(ctx, KIT, L.TWO_WHAT);
  await say5(ctx, 'grandpa', L.ONE_DROP);
  await fade(ctx, 'caphand5', 0, 300);
};

c5Hooks.turns.c5Evening = lastCapsule;

// ---- F2: the capsule, the can, the one drop ----------------------------------------------------------------

const putCapsule: Script = async (ctx) => {
  await ctx.cutscene(async () => {
    // First Grandpa says what it is.
    if (lastCapsuleDue(ctx.state)) await lastCapsule(ctx);
    ctx.setFlag('c5CapsuleDown');
    await move5(ctx, KIT, AT_CAPSULE, 'right');
    void ctx.animate(KIT, 'crouch');
    await ctx.wait(500);
    c5Items(ctx);
    ctx.sfx('step');
    await ctx.repaint();
    await ctx.wait(500);
    void ctx.animate(KIT, null);
    await say5(ctx, KIT, t('There. And now one drop. Only ONE.', 'So. Und jetzt ein Tropfen. Nur EINER.'));
  });
};

const takeCan: Script = async (ctx) => {
  await ctx.cutscene(async () => {
    ctx.addItem('can5', { char: KIT });
    await ctx.repaint();
    await say5(ctx, 'grandma', t("Careful, Kit. That's the last drop!", 'Vorsichtig, Kit. Das ist der letzte Tropfen!'));
  });
};

/** F2: silent. One drop, a long soft light, and somebody very big. */
const oneDrop: Script = async (ctx) => {
  await ctx.cutscene(async () => {
    const capsule = P(CAP5.x + 22, CAP5.y + 10);
    await move5(ctx, KIT, AT_CAPSULE, 'right');
    ctx.setFlag('c5Mum');
    ctx.stopMusic();
    facingAll(ctx, 'right');
    // The can over the capsule. Nobody breathes.
    show(ctx, 'pour5', P(AT_CAPSULE.x + 46, 362));
    (layer(ctx, 'pour5') as Spr).setFlipX(true);
    await ctx.tween(layer(ctx, 'pour5'), { angle: 14 }, 900);
    await ctx.wait(700);
    const spout = P(capsule.x + 1, 384);
    show(ctx, 'drop5', spout);
    const drop = layer(ctx, 'drop5');
    drop.setScale(drop.scaleX * 0.3, drop.scaleY * 0.3);
    await ctx.tween(drop, { scaleX: drop.scaleX / 0.3, scaleY: drop.scaleY / 0.3 }, 900);
    await ctx.wait(400);
    await ctx.tween(drop, { y: capsule.y - 4, ease: 'Quad.easeIn' }, 420);
    drop.setAlpha(0);
    ctx.sfx('step'); // plip
    await ctx.wait(900);
    // No POP. A light.
    const dawn = layer(ctx, 'dawn5');
    const light = ctx.tween(dawn, { alpha: 1, ease: 'Sine.easeInOut' }, 2600);
    await ctx.wait(700);
    layer(ctx, 'pour5').setAlpha(0);
    c5Items(ctx);
    await Promise.all([light, move5(ctx, KIT, KIT_AT, 'right')]);
    await ctx.repaint();
    mamaPose(ctx, 'idle');
    await ctx.wait(500);
    await ctx.tween(dawn, { alpha: 0, ease: 'Sine.easeInOut' }, 2600);
    await ctx.wait(1500);
    // Peanut forgets the best peanut of the day.
    const p = ctx.actor(PEANUT);
    ctx.face(PEANUT, 'right');
    show(ctx, 'nut5', P(p.x + 16, p.y - 30));
    const nut = layer(ctx, 'nut5');
    await ctx.wait(500);
    await ctx.tween(nut, { y: p.y - 2, angle: 160, ease: 'Bounce.easeOut' }, 700);
    ctx.sfx('step');
    await ctx.wait(700);
    await say5(ctx, PEANUT, L.MUM);
    await Promise.all([move5(ctx, PEANUT, HUG, 'right'), fade(ctx, 'nut5', 0, 900)]);
    mamaPose(ctx, 'hug');
    try {
      await camTo(ctx, 790, 300, 1.5, 2000);
      await ctx.wait(700);
      await heart(ctx, P(HUG.x - 6, 372));
      await ctx.wait(900);
      await camTo(ctx, KIT_AT.x, 225, 1, 1300);
    } finally {
      home(ctx);
    }
    giveTurn(ctx, 'c5Mum');
  });
};

/** The camera as it is outside scenes. */
function home(ctx: ScriptContext): void {
  if (ctx.state !== engine.state || ctx.state.currentRoom !== 'canal') return;
  ctx.scene.cameras.main.setZoom(1);
  engine.roomScene.syncView();
  engine.roomScene.followPlayerCamera();
}

// ---- F3: she wants to know something -------------------------------------------------------------------------

const mumAsks: Script = async (ctx) => {
  ctx.setFlag('once:c5MumAsks');
  ctx.playMusic(c5Music(ctx.state, 'canal'));
  await mumSays(ctx, L.HRRRM);
  await say5(ctx, KIT, t('She wants to know something. But what?', 'Sie will etwas wissen. Aber was?'));
  await say5(ctx, 'wanda', t("We can't speak Elephant.", 'Wir können kein Elefantisch.'));
  // The last little flower has heard "Elephant".
  flowerPose(ctx, 'one');
  await ctx.wait(1500);
  flowerRest(ctx);
  await ctx.wait(500);
  await say5(ctx, KIT, t('No. But PEANUT can.', 'Nein. Aber PEANUT kann es.'));
};
c5Hooks.turns.c5Mum = mumAsks;

// ---- F4: Kit in Peanut ----------------------------------------------------------------------------------------

/** Kit on tiptoe with the duster under the flower's chin. */
async function dusts(ctx: ScriptContext): Promise<void> {
  const kit = ctx.actor(KIT);
  ctx.face(KIT, 'right');
  void ctx.animate(KIT, 'reach');
  const k = kit.sprite.scaleY;
  const hand = P(kit.x + KIT_REACH_HAND.side[0] * k, kit.y + KIT_REACH_HAND.side[1] * k);
  for (let i = 0; i < 8; i++) {
    for (const j of [0, 1])
      layer(ctx, `dusthand5${j}`)
        .setOrigin(0.5, DUSTHAND5.grip)
        .setPosition(hand.x, hand.y)
        .setAngle(j ? 14 : -8)
        .setAlpha(i % 2 === j ? 1 : 0);
    if (i % 2 === 0) ctx.sfx('step');
    await ctx.wait(190);
  }
  for (const j of [0, 1]) layer(ctx, `dusthand5${j}`).setAlpha(0);
  void ctx.animate(KIT, null);
}

/** a… a… achoo: a very small one, and gold dust. */
c5Hooks.sneeze.canal = async (ctx) => {
  const f = P(FLOWER5.x + FLOWER5.w / 2, FLOWER5.y + FLOWER5.h / 2);
  if (!stage.boarding) await dusts(ctx);
  flowerPose(ctx, 'inhale');
  await ctx.wait(1100);
  flowerPose(ctx, 'achoo');
  ctx.sfx('open');
  show(ctx, 'dust5', f);
  const dust = spr(ctx, 'dust5');
  dust.play('canal5-dust');
  await ctx.tween(dust, { x: stage.dust.x + 40, y: stage.dust.y, ease: 'Sine.easeOut' }, 800);
  await fade(ctx, 'dust5', 0, 500);
};

c5Hooks.tickle.canal = async (ctx, pair) => {
  const s = ctx.state;
  if (!on(s, 'once:c5MumAsks')) return mumAsks(ctx);
  if (on(s, 'c5KitSwap')) return activeSays5(ctx, t('Toot?', 'Töröö?'));
  ctx.setFlag('c5KitSwap');
  stage.dust = P(600, 370);
  mamaPose(ctx, 'idle');
  await swap(ctx, pair);
  flowerRest(ctx);
  try {
    // First the three of them, and who is who now; Peanut (in Kit) steps out of the petals.
    await move5(ctx, KIT, TALK.kit, 'right');
    await ctx.wait(1300);
    // The world is big and golden: up along his mum, from her feet to her eyes.
    ctx.face(PEANUT, 'right');
    await camTo(ctx, 660, 380, 1.9, 1400);
    await ctx.wait(400);
    await camTo(ctx, 870, 215, 1.9, 2800);
    await ctx.wait(700);
    await camTo(ctx, 790, 260, 1.2, 1000);
    await say5(ctx, PEANUT, t("I'm… oh. I've got a TRUNK!", 'Ich bin … oh. Ich habe einen RÜSSEL!'), { free: true });
    await mumSays(ctx, t('Little one. Where was my son?', 'Kleines. Wo war mein Sohn?'));
    await camTo(ctx, ctx.actor(PEANUT).x, 225, 1, 800);
  } finally {
    home(ctx);
  }
};

// ---- F5 and F6: the talk -----------------------------------------------------------------------------------------

const asPeanut = (ctx: ScriptContext, line: string): Promise<void> => say5(ctx, PEANUT, line, { free: true });

const talkToMum: Script = async (ctx) => {
  await ctx.cutscene(async () => {
    try {
      await Promise.all([move5(ctx, PEANUT, TALK.peanut, 'right'), move5(ctx, KIT, TALK.kit, 'right')]);
      await camTo(ctx, 755, 262, 1.2, 900);
      await asPeanut(ctx, t('At school. In a canal. On a roof.', 'In der Schule. In einem Kanal. Auf einem Dach.'));
      await mumSays(ctx, t('On a ROOF?', 'Auf einem DACH?'));
      stage.said.clear();
      await ctx.dialog('c5His');
      if (gone(ctx)) return;
      await mumSays(ctx, t('And who are YOU?', 'Und wer bist DU?'));
      await ctx.dialog('c5Who');
      if (gone(ctx)) return;
      await dayOneScene(ctx);
      await camTo(ctx, TALK.peanut.x, 225, 1, 800);
    } finally {
      home(ctx);
    }
    if (on(ctx.state, 'c5Friend')) giveTurn(ctx, 'c5Back');
  });
};
const gone = (ctx: ScriptContext): boolean => ctx.state !== engine.state || ctx.state.currentRoom !== 'canal';

/** F5: each of the three once, in any order. */
const tell = (id: string, text: string, line: string, answer: string) => ({
  text,
  say: false,
  if: () => !stage.said.has(id),
  script: async (ctx: ScriptContext) => {
    stage.said.add(id);
    await asPeanut(ctx, line);
    await mumSays(ctx, answer);
  },
});
const HAPPY = t("He's happy.", 'Er ist glücklich.');
const STRONG = t("He's strong.", 'Er ist stark.');

const friend = (text: string, also: boolean) => ({
  text,
  say: false,
  end: true,
  script: async (ctx: ScriptContext) => {
    ctx.setFlag('c5Friend');
    await asPeanut(ctx, text);
    if (also) await mumSays(ctx, t('And his friend.', 'Und seine Freundin.'));
    await mumSays(ctx, t('Yes. He says that too. All the time.', 'Ja. Das sagt er auch. Die ganze Zeit.'));
  },
});

export const CANAL5_DIALOGS: Record<string, DialogDef> = {
  c5His: {
    id: 'c5His',
    start: 'a',
    nodes: {
      a: {
        choices: [
          tell('happy', HAPPY, HAPPY, t('Good. I can see that.', 'Gut. Das sehe ich.')),
          tell('strong', STRONG, STRONG, t('Of course. Like his mum.', 'Natürlich. Wie seine Mama.')),
          tell('read', t('He can read.', 'Er kann lesen.'), t('He can read page seven.', 'Er kann Seite sieben lesen.'), t("Page seven? … What's a page?", 'Seite sieben? … Was ist eine Seite?')),
        ],
      },
    },
  },
  c5Who: {
    id: 'c5Who',
    start: 'a',
    nodes: {
      a: {
        choices: [
          friend(t("I'm his friend.", 'Ich bin seine Freundin.'), false),
          friend(t("I'm his family.", 'Ich bin seine Familie.'), true),
          friend(t("I'm his teacher.", 'Ich bin seine Lehrerin.'), true),
        ],
      },
    },
  },
  c5Bye: {
    id: 'c5Bye',
    start: 'a',
    nodes: {
      a: {
        choices: [
          notThat('bye', t('Bye, Peanut!', 'Tschüss, Peanut!'), t("Bye, P… No. I can't.", 'Tschüss, P… Nein. Ich kann nicht.')),
          notThat('see', t('See you soon!', 'Bis bald!'), t('See you… No.', 'Bis bald … Nein.')),
          { text: t('Toot.', 'Töröö.'), say: false, if: () => stage.said.has('bye') && stage.said.has('see'), end: true, script: lastWord },
        ],
      },
    },
  },
};

/** F6, the end: her word for "Toot.", and day one. */
async function dayOneScene(ctx: ScriptContext): Promise<void> {
  await asPeanut(ctx, t('What does he say?', 'Was sagt er?'));
  await mumSays(ctx, t('"Toot." It\'s his word for you.', '„Töröö.“ Das ist sein Wort für dich.'));
  await mumSays(ctx, t('It means: my friend.', 'Es bedeutet: meine Freundin.'));
  const p = ctx.actor(PEANUT);
  const bubble = layer(ctx, 'dayone5');
  bubble.setOrigin(1, 1).setPosition(p.x - 14, 312);
  await ctx.tween(bubble, { alpha: 1 }, 700);
  await ctx.wait(3200);
  await ctx.tween(bubble, { alpha: 0 }, 600);
  await asPeanut(ctx, t("And I said: that's a funny name.", 'Und ich habe gesagt: Das ist ein lustiger Name.'));
  // Why he leaves. Now, while Kit still understands her.
  await mumSays(ctx, t('We go home now. To India.', 'Wir fahren jetzt nach Hause. Nach Indien.'));
}

// ---- G1: everybody is home ----------------------------------------------------------------------------------------------

c5Hooks.turns.c5Back = async (ctx) => {
  ctx.setFlag('c5Back');
  stage.boarding = true;
  try {
    ctx.playMusic(c5Music(ctx.state, 'canal'));
    await Promise.all([move5(ctx, PEANUT, HOLD.peanut, 'left'), move5(ctx, KIT, HOLD.kit, 'right')]);
    mamaPose(ctx, 'idle');
    stage.dust = P(668, 380);
    await c5Hooks.sneeze.canal!(ctx);
    await setSwap(ctx, null);
    c5Party(ctx);
    flowerRest(ctx);
    ctx.face(KIT, 'right');
    ctx.face(PEANUT, 'left');
    // Kit is Kit. She keeps holding his trunk.
    void ctx.animate(KIT, 'crouch');
    await camTo(ctx, 716, 340, 1.9, 1200);
    await heart(ctx, P(718, 366));
    await ctx.wait(1100);
    await camTo(ctx, HOLD.kit.x, 225, 1, 1000);
    home(ctx);
    await say5(ctx, 'grandpa', t('BETTY is ready. Left, left, and then India!', 'Die BETTY ist bereit. Links, links und dann Indien!'));
    void ctx.animate(KIT, null);
    ctx.face(PEANUT, 'right');
    await mumBoards(ctx);
    await boatDips(ctx);
    // Peanut walks after her. He stops. He looks back.
    await move5(ctx, PEANUT, LAST_LOOK, 'up');
    await ctx.wait(1000);
    ctx.face(PEANUT, 'left');
    await ctx.wait(1500);
    await say5(ctx, KIT, t("It's OK, Peanut. She's your mum.", 'Ist schon gut, Peanut. Sie ist deine Mama.'));
  } finally {
    stage.boarding = false;
    if (!gone(ctx)) {
      home(ctx);
      layer(ctx, 'black5').setAlpha(0);
      layer(ctx, 'mama5').setPosition(MAMA5.x, MAMA5.y);
      void ctx.animate(KIT, null);
      ctx.place(PEANUT, LAST_LOOK.x, LAST_LOOK.y, 'left');
      void ctx.repaint();
    }
  }
};

/** Mum walks to the edge; the step onto BETTY happens in the dark (a big
 *  splash), and when it is light again she sits on the roof. */
async function mumBoards(ctx: ScriptContext): Promise<void> {
  mamaPose(ctx, 'walk');
  await ctx.tween(layer(ctx, 'mama5'), { y: MAMA5.y - 22, ease: 'Sine.easeInOut' }, 1700);
  await fade(ctx, 'black5', 1, 450);
  stage.boarding = false;
  await ctx.repaint();
  layer(ctx, 'mama5').setPosition(MAMA5.x, MAMA5.y);
  ctx.sfx('thunder');
  await ctx.wait(500);
  await fade(ctx, 'black5', 0, 450);
}

async function boatDips(ctx: ScriptContext): Promise<void> {
  const all = ['boat5', 'mamasit5'].map((id) => layer(ctx, id));
  ctx.sfx('step');
  const wave = layer(ctx, 'wave5').setAlpha(1);
  const from = all.map((o) => o.y);
  try {
    await Promise.all([...all.map((o) => ctx.tween(o, { y: o.y + 9, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' }, 420)), ctx.tween(wave, { alpha: 0 }, 1700)]);
  } finally {
    all.forEach((o, i) => o.active && (o.y = from[i]));
  }
}

// ---- G2: something from Kit ------------------------------------------------------------------------------------------------

const giveScarf: Script = async (ctx) => {
  await ctx.cutscene(async () => {
    ctx.setFlag('c5Scarf');
    const p = ctx.actor(PEANUT);
    if (p.x < 740 || p.y < 380) ctx.place(PEANUT, LAST_LOOK.x, LAST_LOOK.y, 'down');
    await move5(ctx, KIT, P(LAST_LOOK.x - 37, LAST_LOOK.y - 3), 'right');
    c5Items(ctx);
    void ctx.animate(KIT, 'crouch');
    // Round once, twice, three times, four times.
    await camTo(ctx, LAST_LOOK.x - 14, 380, 2.7, 1100);
    const neck = P(p.x, p.y - 8);
    const r = layer(ctx, 'ribbon5');
    show(ctx, 'ribbon5', P(neck.x - 18, neck.y - 14));
    const [w, h] = [r.scaleX, r.scaleY];
    r.setScale(w * 0.62, h * 0.4);
    ctx.sfx('pickup');
    await ctx.tween(r, { x: neck.x, y: neck.y }, 600);
    ctx.face(PEANUT, 'down');
    for (let k = 0; k < 4; k++) {
      await ctx.tween(r, { scaleX: -w * (0.52 - k * 0.06), y: neck.y - 2, ease: 'Sine.easeInOut' }, 420);
      await ctx.tween(r, { scaleX: w * (0.5 - k * 0.06), scaleY: h * (0.42 + k * 0.05), y: neck.y, ease: 'Sine.easeInOut' }, 420);
      ctx.sfx('step');
    }
    await ctx.repaint();
    r.setAlpha(0).setScale(w, h);
    await heart(ctx, P(neck.x, neck.y - 30));
    void ctx.animate(KIT, null);
    await camTo(ctx, ctx.actor(KIT).x, 225, 1, 900);
    home(ctx);
    await say5(ctx, 'grandpa', t("A scarf? It's hot in India, Kit.", 'Ein Schal? In Indien ist es heiß, Kit.'));
    await say5(ctx, KIT, t("I know. It isn't for the cold.", 'Ich weiß. Er ist nicht gegen die Kälte.'));
    // On board: a small run, and a big jump.
    ctx.face(PEANUT, 'right');
    const sprite = ctx.actor(PEANUT).sprite;
    await ctx.tween(sprite, { x: 800, y: 372, ease: 'Sine.easeInOut' }, 900);
    ctx.face(PEANUT, 'left');
    await Promise.all([ctx.tween(sprite, { x: ON_ROOF.x }, 800), ctx.tween(sprite, { y: ON_ROOF.y - 26, ease: 'Quad.easeOut' }, 640)]);
    ctx.place(PEANUT, ON_ROOF.x, ON_ROOF.y, 'right');
    await boatDips(ctx);
    // His mum lifts him up onto her head: the best place on the boat.
    const mumSprite = spr(ctx, 'mamasit5');
    mumSprite.play('canal5-mama-wave');
    await ctx.tween(sprite, { x: TRUNK_UP.x, y: TRUNK_UP.y, ease: 'Sine.easeOut' }, 500);
    await ctx.wait(500);
    await hopTo(ctx, PEANUT, ON_MUM, 520, 26);
    ctx.place(PEANUT, ON_MUM.x, ON_MUM.y, 'down');
    await ctx.wait(700);
    mumSprite.play('canal5-mama-sit');
    giveTurn(ctx, 'c5Bye');
  });
};

// ---- G3: the last word --------------------------------------------------------------------------------------------------------

function notThat(id: string, text: string, line: string) {
  return {
    text,
    say: false,
    if: () => !stage.said.has(id),
    script: async (ctx: ScriptContext) => {
      stage.said.add(id);
      await say5(ctx, KIT, line);
    },
  };
}

c5Hooks.turns.c5Bye = async (ctx) => {
  stage.said.clear();
  await move5(ctx, KIT, P(724, 410), 'right');
  await ctx.dialog('c5Bye');
  if (gone(ctx)) return;
  if (!on(ctx.state, 'c5Goodbye')) return giveTurn(ctx, 'c5Bye');
  giveTurn(ctx, 'c5Monday');
};

/** The water is empty, everybody is quiet: after one more look the next Monday comes. */
c5Hooks.turns.c5Monday = (ctx) => c5Go(ctx, 'classroom', 'door', { via: 'monday' });

async function lastWord(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5Goodbye');
  await say5(ctx, KIT, t('Toot.', 'Töröö.'));
  // She looks up at the two of them; so do we.
  ctx.face(KIT, 'up');
  try {
    await ctx.wait(500);
    await camTo(ctx, ON_MUM.x - 20, ON_MUM.y + 52, 1.7, 1700);
    await say5(ctx, PEANUT, t('… Toot.', '… Töröö.'));
    await ctx.wait(900);
    // The boat goes: a picture of its own.
    await fade(ctx, 'black5', 1, 700);
  } finally {
    home(ctx);
  }
  const boats = ['farboatA5', 'farboatB5'].map((id) => layer(ctx, id).setOrigin(FARBOAT.x / FARBOAT.w, FARBOAT.wl / FARBOAT.h).setPosition(AWAY5.from.x, AWAY5.from.y));
  const size = boats[0].scaleX;
  for (const id of ['away5', 'watch5', 'farboatA5']) layer(ctx, id).setAlpha(1);
  c5Items(ctx);
  ctx.place(PEANUT, -300, 430);
  ctx.place(TWIGG, TWIGG_COMES.x, TWIGG_COMES.y, 'right');
  ctx.place(KIT, 782, 410, 'right');
  await ctx.repaint();
  await fade(ctx, 'black5', 0, 900);
  const wave = ctx.scene.time.addEvent({
    delay: 380,
    loop: true,
    callback: () => boats.forEach((b, i) => b.active && b.setAlpha((Math.floor(ctx.scene.time.now / 380) + i) % 2)),
  });
  try {
    await ctx.tween(boats, { x: AWAY5.to.x, y: AWAY5.to.y, scaleX: size * AWAY5.to.k, scaleY: size * AWAY5.to.k, ease: 'Quad.easeOut' }, 8000);
  } finally {
    wave.remove();
  }
  await ctx.wait(500);
  await fade(ctx, 'black5', 1, 700);
  for (const id of ['away5', 'watch5', 'farboatA5', 'farboatB5']) layer(ctx, id).setAlpha(0);
  await fade(ctx, 'black5', 0, 700);
  // Mrs Twigg has got two hankies: one for Kit, one for herself.
  await ctx.wait(500);
  show(ctx, 'hanky5', P(734, 330));
  await ctx.tween(layer(ctx, 'hanky5'), { x: 766, y: 368, ease: 'Sine.easeInOut' }, 700);
  ctx.face(KIT, 'left');
  await ctx.wait(500);
  if (ctx.scene.anims.exists('twigg-bare-hanky-side')) await ctx.animate(TWIGG, 'hanky');
  await ctx.wait(700);
  ctx.sfx('toot');
  ctx.shake(350, 0.006);
  const loud = layer(ctx, 'toot5');
  show(ctx, 'toot5', P(806, 262));
  const [lw, lh] = [loud.scaleX, loud.scaleY];
  loud.setScale(lw * 0.3, lh * 0.3);
  await ctx.tween(loud, { scaleX: lw, scaleY: lh, ease: 'Back.easeOut' }, 320);
  await ctx.wait(1200);
  await fade(ctx, 'toot5', 0, 300);
  await ctx.animate(TWIGG, null);
  await say5(ctx, TWIGG, t('… Sorry.', '… Entschuldigung.'));
  await fade(ctx, 'hanky5', 0, 400);
}

// ---- the hotspots ------------------------------------------------------------------------------------------------------------------

/** Walk targets behind Peanut's mum are out of reach while she stands there: as near as it goes. */
const reach = (x: number, y: number): Vec2 => (mumHere(engine.state) ? P(Math.min(x, 770), y) : P(x, y));

/** The boat has gone. */
const away = (s: GameState): boolean => on(s, 'c5Goodbye');

const spots: HotspotDef[] = [
  { id: 'path5', name: t('towpath', 'Treidelpfad'), rect: { x: 780, y: 380, w: 240, h: 64 }, get walkTo() { return reach(AT_CAPSULE.x, AT_CAPSULE.y); }, visible: (s) => !on(s, 'c5Mum'), on: {} },
  { id: 'sun5', name: t('evening sun', 'Abendsonne'), rect: { x: 806, y: 46, w: 92, h: 86 }, get walkTo() { return reach(800, 404); }, visible: (s) => !on(s, 'c5Mum') || away(s), on: {} },
  { id: 'water5', name: t('canal', 'Kanal'), rect: { x: 220, y: 282, w: 338, h: 58 }, walkTo: P(400, 400), on: {} },
  { id: 'steps5', name: t('steps', 'Treppe'), rect: { x: 0, y: 90, w: 200, h: 266 }, walkTo: P(214, 402), on: {} },
  { id: 'bridge5', name: t('bridge', 'Brücke'), rect: { x: 0, y: 0, w: 260, h: 90 }, walkTo: P(222, 402), on: {} },
  { id: 'sign5', name: t('sign', 'Schild'), rect: { x: 186, y: 222, w: 62, h: 134 }, walkTo: P(240, 402), on: {} },
  { id: 'ducks5', name: t('ducks', 'Enten'), rect: { x: 296, y: 280, w: 100, h: 46 }, walkTo: P(346, 392), on: {} },
  { id: 'gates5', name: t('lock gates', 'Schleusentore'), rect: { x: 556, y: 180, w: 44, h: 170 }, walkTo: P(590, 400), on: {} },
  { id: 'gatesright5', name: t('lock gates', 'Schleusentore'), rect: { x: 1020, y: 180, w: 44, h: 170 }, get walkTo() { return reach(1010, 400); }, on: {} },
  { id: 'boatspot5', name: t('boat', 'Boot'), rect: { x: 674, y: 232, w: 344, h: 106 }, get walkTo() { return reach(740, 402); }, visible: (s) => !on(s, 'c5Goodbye'), on: {} },
  { id: 'dog5', name: t('dog', 'Hund'), rect: { x: 948, y: 226, w: 72, h: 74 }, get walkTo() { return reach(960, 400); }, visible: (s) => on(s, 'c5Back') && !on(s, 'c5Goodbye'), on: {} },
  { id: 'station5', name: t('Underground station', 'U-Bahn-Station'), rect: { x: 1064, y: 150, w: 336, h: 190 }, get walkTo() { return reach(1170, 400); }, on: {} },
  { id: 'clock5', name: t('station clock', 'Uhr an der Station'), rect: { x: 1058, y: 90, w: 56, h: 52 }, get walkTo() { return reach(1096, 400); }, on: {} },
  { id: 'crates5', name: t('crates', 'Kisten'), rect: { x: 1306, y: 262, w: 90, h: 86 }, get walkTo() { return reach(1340, 404); }, on: {} },
  { id: 'flower5', name: t('flower', 'Blume'), rect: { x: 580, y: 192, w: 96, h: 100 }, walkTo: P(630, 404), on: {} },
  { id: 'can5', name: t('empty watering can', 'leere Gießkanne'), rect: { x: CAN5.x - 2, y: CAN5.y - 2, w: CAN5.w + 4, h: CAN5.h + 4 }, walkTo: P(336, 438), facing: 'right', visible: (s) => !holds(s, 'can5', KIT), on: {} },
  { id: 'capsule5', name: t('capsule', 'Kapsel'), rect: { x: CAP5.x - 8, y: CAP5.y - 10, w: 62, h: 44 }, walkTo: AT_CAPSULE, visible: (s) => on(s, 'c5CapsuleDown') && !on(s, 'c5Mum'), on: {} },
  { id: 'mama5', name: t("Peanut's mum", 'Peanuts Mama'), rect: { x: 752, y: 118, w: 378, h: 300 }, get walkTo() { return engine.state.activeChar === PEANUT ? TALK.peanut : P(726, 414); }, visible: mumHere, on: {} },
  { id: 'mamaboat5', name: t("Peanut's mum", 'Peanuts Mama'), rect: { x: ABOARD5.x + 4, y: ABOARD5.y + 24, w: 200, h: ROOF5.y - ABOARD5.y - 24 }, walkTo: P(790, 402), visible: (s) => mumAboard(s) && !on(s, 'c5Goodbye'), on: {} },
  { id: 'grandma5', name: t('Grandma', 'Oma'), actor: 'grandma', on: {} },
];

// ---- what everything answers -------------------------------------------------------------------------------------------------------

/** Kit's line by how far the evening is. */
const by = (f: (s: GameState) => string): Script => (ctx) => activeSays5(ctx, f(ctx.state));
const bye = (s: GameState): boolean => on(s, 'c5Back');
const mum = (s: GameState): boolean => on(s, 'c5Mum');
const LAST_DROP = t("Not yet! It's the LAST drop!", 'Noch nicht! Es ist der LETZTE Tropfen!');
const FROM_ME = t('No. Something from ME.', 'Nein. Etwas von MIR.');
const FOR_PEANUT = t('No. The scarf is for Peanut.', 'Nein. Der Schal ist für Peanut.');

const answers = (who: string, f: (s: GameState) => string): Script => (ctx) => say5(ctx, who, f(ctx.state));

export const canal5Spots = lazy5(() => c5Hotspots({ own: spots.map(whoShows), table: both(TABLE, MORE) }));

/** Two tables as one (`more`'s answers are added to `table`'s rows). */
function both(table: C5Table, more: C5Table): C5Table {
  const out: C5Table = { ...table };
  for (const [id, rows] of Object.entries(more)) {
    out[id] = { ...out[id] };
    for (const [who, r] of Object.entries(rows) as Array<[WhoKey, C5Reactions]>) out[id][who] = { ...r, ...out[id][who] };
  }
  return out;
}
/** Grandma's own hotspot is there only while she is in the picture. */
function whoShows(h: HotspotDef): HotspotDef {
  return h.id === 'grandma5' ? { ...h, visible: () => (engine.roomScene?.actors.get('grandma')?.x ?? -300) > -100 } : h;
}

/** India is news to Kit until Grandpa says so (G1). */
const noTrain = by((s) => (bye(s) ? t('Closed. And there is no train to India.', 'Geschlossen. Und nach Indien fährt keine Bahn.') : t('Closed. The Underground sleeps, too.', 'Geschlossen. Die U-Bahn schläft auch.')));
/** Kit in Peanut: before the talk, and after it (the flower's last sneeze is still to come). */
const notNow = (before: string): Script => by((s) => (on(s, 'c5Friend') ? t("Toot. (One more sneeze. Then I'm Kit again.)", 'Töröö. (Noch ein Nieser. Dann bin ich wieder Kit.)') : before));
const MUM_WAITS = notNow(t('Toot. (Not now. A mum is waiting.)', 'Töröö. (Jetzt nicht. Eine Mama wartet.)'));

const NOT_AGAIN = t("Not into the water! I know what THAT does!", 'Nicht ins Wasser! Ich weiß, was DANN passiert!');

const TABLE: C5Table = {
  path5: {
    player: {
      lookat: by((s) => (on(s, 'c5CapsuleDown') ? t('One small capsule on a big towpath.', 'Eine kleine Kapsel auf einem großen Treidelpfad.') : t('The towpath. A lot of room here!', 'Der Treidelpfad. Hier ist viel Platz!'))),
      use: t('A good place for something big.', 'Ein guter Platz für etwas Großes.'),
      onItem: { use: { capsule5: putCapsule, can5: wrong5(LAST_DROP, 10) } },
    },
    peanut: { lookat: t('Toot? (Is there a peanut here?)', 'Töröö? (Ist hier eine Erdnuss?)'), use: t('Toot! (Warm feet! Nice!)', 'Töröö! (Warme Füße! Schön!)') },
  },
  capsule5: {
    player: {
      lookat: t('It has got no name. But Grandpa knows it.', 'Sie hat keinen Namen. Aber Opa kennt sie.'),
      talkto: t('Hello? Who are you?', 'Hallo? Wer bist du?'),
      pickup: t("No, it's in a good place now.", 'Nein, sie liegt jetzt an einem guten Platz.'),
      open: t("It opens with water. Everybody knows that!", 'Sie geht mit Wasser auf. Das weiß doch jeder!'),
      use: wrong5(t('It needs one drop. Only one!', 'Sie braucht einen Tropfen. Nur einen!'), 10),
      push: t("No! It isn't a football!", 'Nein! Sie ist kein Fußball!'),
      onItem: { use: { can5: oneDrop, duster: t('It can\'t sneeze. It has got no nose!', 'Sie kann nicht niesen. Sie hat keine Nase!') } },
    },
    peanut: {
      lookat: t('Toot? (It smells… good. I know this smell.)', 'Töröö? (Sie riecht … gut. Ich kenne diesen Geruch.)'),
      talkto: t('Toot? (Hello in there?)', 'Töröö? (Hallo, du da drin?)'),
      use: t('Toot! (Kit must do that!)', 'Töröö! (Das muss Kit machen!)'),
      pickup: t('Toot. (No. This one is special.)', 'Töröö. (Nein. Die hier ist besonders.)'),
    },
  },
  can5: {
    player: {
      lookat: by((s) => (mum(s) ? t('Now it is REALLY empty.', 'Jetzt ist sie WIRKLICH leer.') : t("Grandma's watering can. There's ONE drop in it.", 'Omas Gießkanne. Da ist EIN Tropfen drin.'))),
      pickup: async (ctx) => (mum(ctx.state) ? activeSays5(ctx, t('No, thanks. No more water!', 'Nein, danke. Kein Wasser mehr!')) : takeCan(ctx)),
      use: async (ctx) => (mum(ctx.state) ? activeSays5(ctx, t('No, thanks. No more water!', 'Nein, danke. Kein Wasser mehr!')) : takeCan(ctx)),
      push: t('Careful! The drop!', 'Vorsicht! Der Tropfen!'),
    },
    peanut: { lookat: t('Toot! (Water! I love water!)', 'Töröö! (Wasser! Ich liebe Wasser!)'), use: t('Toot. (Kit says: no more water.)', 'Töröö. (Kit sagt: kein Wasser mehr.)'), pickup: t('Toot. (Kit says: no more water.)', 'Töröö. (Kit sagt: kein Wasser mehr.)') },
  },
  flower5: {
    player: {
      lookat: by((s) =>
        bye(s)
          ? t("It's asleep. Good night, flower.", 'Sie schläft. Gute Nacht, Blume.')
          : flowerAwake(s)
            ? t('The last little flower. It looks at Peanut!', 'Die letzte kleine Blume. Sie schaut Peanut an!')
            : t('The last little flower. It sleeps in the sun.', 'Die letzte kleine Blume. Sie schläft in der Sonne.')
      ),
      talkto: by((s) => (flowerAwake(s) ? t('Can you help us? One small sneeze?', 'Kannst du uns helfen? Ein kleiner Nieser?') : t('Shhh. It dreams.', 'Pssst. Sie träumt.'))),
      use: async (ctx) => (flowerAwake(ctx.state) ? wrong5(t('My hand? No. The duster!', 'Meine Hand? Nein. Der Staubwedel!'), 11)(ctx) : activeSays5(ctx, t('Shhh. It dreams.', 'Pssst. Sie träumt.'))),
      pickup: t('No. It lives here now.', 'Nein. Sie wohnt jetzt hier.'),
      pull: t('No. It lives here now.', 'Nein. Sie wohnt jetzt hier.'),
      push: t('No. It lives here now.', 'Nein. Sie wohnt jetzt hier.'),
      onItem: { use: { duster: tickle, can5: wrong5(t('No! No giant flower! Not today!', 'Nein! Keine Riesenblume! Nicht heute!'), 10), scarf5: FOR_PEANUT } },
    },
    peanut: {
      lookat: t('Toot! (A flower! Can I eat it?)', 'Töröö! (Eine Blume! Kann ich die essen?)'),
      talkto: t('Toot? (Do you like my mum, too?)', 'Töröö? (Magst du meine Mama auch?)'),
      use: t('Toot. (My trunk tickles only me.)', 'Töröö. (Mein Rüssel kitzelt nur mich.)'),
    },
    'player@peanut': {
      lookat: t('Toot! (The flower smiles at me.)', 'Töröö! (Die Blume lächelt mich an.)'),
      talkto: t('Toot! (Thank you, flower!)', 'Töröö! (Danke, Blume!)'),
      use: notNow(t('Toot. (Not yet. First I must talk to his mum.)', 'Töröö. (Noch nicht. Zuerst muss ich mit seiner Mama reden.)')),
    },
  },
  mama5: {
    player: {
      lookat: by((s) => (on(s, 'c5KitSwap') ? t("She's so big. And so nice.", 'Sie ist so groß. Und so nett.') : t("Peanut's mum. She has got his eyes!", 'Peanuts Mama. Sie hat seine Augen!'))),
      talkto: async (ctx) => {
        await say5(ctx, KIT, t("Hello! I'm Kit!", 'Hallo! Ich bin Kit!'));
        await mumSays(ctx, L.HRRRM);
        await say5(ctx, KIT, t("I can't understand her. Peanut can!", 'Ich kann sie nicht verstehen. Peanut kann es!'));
        await easy5(ctx);
      },
      use: t("You don't USE a mum!", 'Eine Mama BENUTZT man nicht!'),
      pickup: t('Ha ha! She can pick ME up!', 'Haha! Sie kann MICH hochheben!'),
      push: t('I push. She thinks it is a fly.', 'Ich schiebe. Sie denkt, das ist eine Fliege.'),
      pull: t('I pull. She thinks it is a fly.', 'Ich ziehe. Sie denkt, das ist eine Fliege.'),
      onItem: {
        use: { duster: async (ctx) => mumSays(ctx, t('Hrrm! Hrrm! Hrrm!', 'Hrrm! Hrrm! Hrrm!')).then(() => activeSays5(ctx, t('She laughs! The floor shakes!', 'Sie lacht! Der Boden wackelt!'))) },
        give: { duster: t("She doesn't clean. She's an elephant.", 'Sie putzt nicht. Sie ist ein Elefant.') },
      },
    },
    peanut: {
      lookat: t('Toot. (Mum. My mum. She is so BIG!)', 'Töröö. (Mama. Meine Mama. Sie ist so GROSS!)'),
      talkto: async (ctx) => {
        await say5(ctx, PEANUT, t('Toot! Toot! Toot! (Mum! Mum! Mum!)', 'Töröö! Töröö! Töröö! (Mama! Mama! Mama!)'));
        await mumSays(ctx, t('Hrrrm!', 'Hrrrm!'));
      },
      use: cuddle,
      pull: cuddle,
      push: cuddle,
      pickup: t('Toot! (I am small. She is NOT.)', 'Töröö! (Ich bin klein. Sie ist es NICHT.)'),
    },
    'player@peanut': {
      lookat: t('Toot. (Her eyes are like his eyes.)', 'Töröö. (Ihre Augen sind wie seine Augen.)'),
      talkto: async (ctx) => (on(ctx.state, 'c5Friend') ? mumSays(ctx, t('My friend, too.', 'Auch meine Freundin.')) : talkToMum(ctx)),
      use: async (ctx) => (on(ctx.state, 'c5Friend') ? mumSays(ctx, t('My friend, too.', 'Auch meine Freundin.')) : talkToMum(ctx)),
      push: t('Toot! (Push a wall? No!)', 'Töröö! (Eine Mauer schieben? Nein!)'),
      pickup: t('Toot! (I am small. She is NOT.)', 'Töröö! (Ich bin klein. Sie ist es NICHT.)'),
    },
    'peanut@player': {
      lookat: t('Toot!', 'Töröö!'),
      talkto: async (ctx) => {
        await say5(ctx, KIT, t('TOOT!', 'TÖRÖÖ!'));
        await mumSays(ctx, t('Hrrrm!', 'Hrrrm!'));
      },
    },
  },
  mamaboat5: {
    player: {
      lookat: t("She's waiting. Mums wait.", 'Sie wartet. Mamas warten.'),
      talkto: async (ctx) => {
        await say5(ctx, KIT, t('Look after him. Please.', 'Pass auf ihn auf. Bitte.'));
        await mumSays(ctx, t('Hrrrm.', 'Hrrrm.'));
      },
      use: t("You don't USE a mum!", 'Eine Mama BENUTZT man nicht!'),
      onItem: { give: { scarf5: t("It's very small for her.", 'Er ist sehr klein für sie.') }, use: { scarf5: t("It's very small for her.", 'Er ist sehr klein für sie.') } },
    },
  },
  dog5: {
    player: {
      lookat: t("The dog is awake! That's new.", 'Der Hund ist wach! Das ist neu.'),
      talkto: t('Good dog. Look after the two!', 'Guter Hund. Pass auf die zwei auf!'),
      use: t('He looks at the big elephant. Only at her.', 'Er schaut den großen Elefanten an. Nur sie.'),
    },
  },
  water5: {
    player: {
      lookat: by((s) => (bye(s) ? t('The water goes to India. Really!', 'Das Wasser fließt nach Indien. Wirklich!') : t('The canal is gold this evening.', 'Der Kanal ist heute Abend golden.'))),
      talkto: t('The water says nothing. It is a quiet evening.', 'Das Wasser sagt nichts. Es ist ein stiller Abend.'),
      use: t('No swimming today. No giants, please!', 'Heute wird nicht geschwommen. Keine Riesen, bitte!'),
      onItem: { use: { capsule5: wrong5(NOT_AGAIN, 10), can5: wrong5(LAST_DROP, 10) } },
    },
    peanut: { lookat: t('Toot! (My old pool! Hello, pool!)', 'Töröö! (Mein altes Schwimmbecken! Hallo, Becken!)'), use: t('Toot. (No swimming now. I must see this!)', 'Töröö. (Jetzt nicht schwimmen. Das muss ich sehen!)') },
    'player@peanut': { lookat: t('Toot. (I can see a very small elephant. Me!)', 'Töröö. (Ich sehe einen sehr kleinen Elefanten. Mich!)') },
  },
  boatspot5: {
    player: {
      lookat: by((s) => (bye(s) ? t('BETTY. Next stop: India!', 'Die BETTY. Nächster Halt: Indien!') : t('BETTY. The dog on the roof is asleep.', 'Die BETTY. Der Hund auf dem Dach schläft.'))),
      talkto: by((s) => (bye(s) ? t('Slowly, BETTY. Please go very slowly.', 'Langsam, BETTY. Bitte fahr ganz langsam.') : t('Hello, BETTY!', 'Hallo, BETTY!'))),
      use: by((s) => (bye(s) ? t("No. I must stay here. That's hard.", 'Nein. Ich muss hierbleiben. Das ist schwer.') : t('Not now. Grandpa wants to show me something.', 'Jetzt nicht. Opa will mir etwas zeigen.'))),
      pull: t('She is MUCH too big for me!', 'Sie ist VIEL zu groß für mich!'),
      push: t('She is MUCH too big for me!', 'Sie ist VIEL zu groß für mich!'),
      onItem: { use: { capsule5: wrong5(t('Something big on a small boat? No!', 'Etwas Großes auf einem kleinen Boot? Nein!'), 10) } },
    },
    peanut: { lookat: t('Toot! (A boat! With a dog!)', 'Töröö! (Ein Boot! Mit einem Hund!)'), use: t('Toot. (Not without Kit.)', 'Töröö. (Nicht ohne Kit.)') },
  },
  ducks5: {
    player: {
      lookat: t('A big duck and a small duck. They come in twos!', 'Eine große Ente und eine kleine Ente. Es gibt sie zu zweit!'),
      talkto: t('Quack! … They are not in my class.', 'Quak! … Sie sind nicht in meiner Klasse.'),
      pickup: t('No. The small one needs its mum.', 'Nein. Die kleine braucht ihre Mama.'),
      use: t('No. The small one needs its mum.', 'Nein. Die kleine braucht ihre Mama.'),
    },
    peanut: { lookat: t('Toot. (The small one has got a mum.)', 'Töröö. (Die Kleine hat eine Mama.)'), talkto: t('Toot! (Hello, small duck!)', 'Töröö! (Hallo, kleine Ente!)') },
    'player@peanut': { lookat: t('Toot. (From here they are VERY big ducks.)', 'Töröö. (Von hier sind das SEHR große Enten.)'), talkto: t('Toot! (Hello, small duck!)', 'Töröö! (Hallo, kleine Ente!)') },
  },
  sun5: {
    player: { lookat: t('The sun goes to bed. I want it to wait.', 'Die Sonne geht ins Bett. Sie soll noch warten.'), talkto: t('Five more minutes, sun!', 'Noch fünf Minuten, Sonne!') },
    peanut: { lookat: t('Toot. (A big orange!)', 'Töröö. (Eine große Orange!)') },
  },
  steps5: {
    player: { lookat: t('The steps to the market.', 'Die Treppe zum Markt.'), use: by((s) => (away(s) ? t('Soon. Only one more minute.', 'Gleich. Nur noch eine Minute.') : bye(s) ? t("I'm not going. Not before the boat.", 'Ich gehe nicht. Nicht vor dem Boot.') : t('Not now. This is important!', 'Jetzt nicht. Das hier ist wichtig!'))) },
    peanut: { lookat: t('Toot. (A lot of steps for four legs.)', 'Töröö. (Viele Stufen für vier Beine.)'), use: t('Toot. (Not without Kit.)', 'Töröö. (Nicht ohne Kit.)') },
    'player@peanut': { use: t('Toot. (Home? As an elephant? Mum screams!)', 'Töröö. (Nach Hause? Als Elefant? Mama schreit!)') },
  },
  bridge5: { player: { lookat: t('Bus thirty stops up there. It waits for us.', 'Da oben hält Bus dreißig. Er wartet auf uns.'), use: t("It's too high for me.", 'Das ist zu hoch für mich.') } },
  sign5: {
    player: { lookat: t("DON'T SWIM. Peanut can read that now!", 'NICHT SCHWIMMEN. Das kann Peanut jetzt lesen!'), use: t('Mrs Twigg loves this sign.', 'Frau Twigg liebt dieses Schild.') },
    peanut: { lookat: t('Toot… toot… swim! (I can read that!)', 'Töröö … töröö … schwimmen! (Das kann ich lesen!)') },
    'player@peanut': { lookat: t("Toot. (DON'T SWIM. An elephant can read. Funny!)", 'Töröö. (NICHT SCHWIMMEN. Ein Elefant kann lesen. Lustig!)') },
  },
  gates5: { player: gates() },
  gatesright5: { player: gates() },
  station5: {
    player: { lookat: t('Closed. The Underground sleeps, too.', 'Geschlossen. Die U-Bahn schläft auch.'), open: noTrain, use: noTrain },
    peanut: { lookat: t('Toot! (A house for trains!)', 'Töröö! (Ein Haus für Züge!)') },
  },
  clock5: {
    player: { lookat: by((s) => (away(s) ? t('One minute. It is a very long minute.', 'Eine Minute. Es ist eine sehr lange Minute.') : bye(s) ? t("Please stop, clock. … It doesn't stop.", 'Bitte bleib stehen, Uhr. … Sie bleibt nicht stehen.') : t("Twelve o'clock. This clock is always wrong.", 'Zwölf Uhr. Diese Uhr geht immer falsch.'))), talkto: t("It isn't Big Ben. It never says a word.", 'Sie ist nicht der Big Ben. Sie sagt nie ein Wort.') },
    peanut: { lookat: t('Toot. (No mice in this clock.)', 'Töröö. (Keine Mäuse in dieser Uhr.)') },
  },
  crates5: {
    player: { lookat: t('Crumpets for Monday. A LOT of crumpets.', 'Crumpets für Montag. SEHR viele Crumpets.'), use: t('Not my crumpets. Hands off!', 'Nicht meine Crumpets. Finger weg!'), pickup: t('Not my crumpets. Hands off!', 'Nicht meine Crumpets. Finger weg!') },
    peanut: { lookat: t('Toot! (I can smell crumpets!)', 'Töröö! (Ich rieche Crumpets!)'), use: t('Toot. (Only one? … No. Kit is looking.)', 'Töröö. (Nur einen? … Nein. Kit schaut zu.)') },
  },
  // ---- people ----
  grandma5: {
    player: {
      lookat: by((s) => (mum(s) ? t('Grandma. Her can is empty, her eyes are wet.', 'Oma. Ihre Kanne ist leer, ihre Augen sind nass.') : t('Grandma. She has got water for every problem.', 'Oma. Sie hat Wasser für jedes Problem.'))),
      talkto: answers('grandma', (s) =>
        bye(s)
          ? t('Take your time, my love.', 'Lass dir Zeit, mein Schatz.')
          : mum(s)
            ? t('What a big, beautiful lady!', 'Was für eine große, schöne Dame!')
            : t('My can is over there. One drop, my love!', 'Meine Kanne steht da drüben. Ein Tropfen, mein Schatz!')
      ),
      onItem: { give: { can5: t('She says: use it, Kit!', 'Sie sagt: Benutze sie, Kit!'), scarf5: FOR_PEANUT } },
    },
    '*': { talkto: answers('grandma', (s) => (mum(s) ? t('What a big, beautiful lady!', 'Was für eine große, schöne Dame!') : t('Hello, my little one!', 'Hallo, mein Kleiner!'))) },
  },
  c5grandpa: {
    player: {
      lookat: by((s) => (bye(s) ? t('Grandpa looks at the water. He says nothing.', 'Opa schaut aufs Wasser. Er sagt nichts.') : t('Grandpa. He can hardly wait!', 'Opa. Er kann es kaum erwarten!'))),
      talkto: async (ctx) => (bye(ctx.state) ? say5(ctx, 'grandpa', away(ctx.state) ? t('BETTY is slow. But she always comes back.', 'Die BETTY ist langsam. Aber sie kommt immer zurück.') : on(ctx.state, 'c5Scarf') ? t("There's no hurry, Kit.", 'Keine Eile, Kit.') : t("He isn't going yet. He's looking at you.", 'Er geht noch nicht. Er schaut dich an.')) : c5AskHelper(ctx, 'grandpa')),
      onItem: {
        give: { capsule5: wrong5(t('He only looks at it. His hands shake.', 'Er schaut sie nur an. Seine Hände zittern.'), 10), scarf5: FOR_PEANUT },
        use: { can5: wrong5(LAST_DROP, 10) },
      },
    },
  },
  c5twigg: {
    player: {
      lookat: by((s) => (away(s) ? t('Mrs Twigg has got a very loud nose.', 'Frau Twigg hat eine sehr laute Nase.') : bye(s) ? t('Mrs Twigg looks for her hanky.', 'Frau Twigg sucht ihr Taschentuch.') : t('Mrs Twigg. She stands very straight.', 'Frau Twigg. Sie steht sehr gerade.'))),
      talkto: answers(TWIGG, (s) =>
        bye(s)
          ? t('I am NOT crying. I am a teacher.', 'Ich weine NICHT. Ich bin Lehrerin.')
          : mum(s)
            ? t('I need a bigger classroom.', 'Ich brauche ein größeres Klassenzimmer.')
            : t('And homework is still for tomorrow, Kit Plum.', 'Und die Hausaufgaben sind trotzdem für morgen, Kit Plum.')
      ),
      onItem: { give: { scarf5: FOR_PEANUT, duster: t('She has got enough dust at school.', 'Sie hat genug Staub in der Schule.') } },
    },
    '*': { talkto: answers(TWIGG, (s) => (mum(s) ? t('I need a bigger classroom.', 'Ich brauche ein größeres Klassenzimmer.') : t('Good evening, Peanut. Stand straight!', 'Guten Abend, Peanut. Steh gerade!'))) },
  },
  c5dad: {
    player: {
      lookat: by((s) => (bye(s) ? t("Dad isn't singing. That's how sad it is.", 'Papa singt nicht. So traurig ist es.') : t('Dad. He holds his breath.', 'Papa. Er hält die Luft an.'))),
      talkto: answers('dad', (s) =>
        bye(s)
          ? t('I have got a song for this. But not now.', 'Ich habe ein Lied dafür. Aber nicht jetzt.')
          : mum(s)
            ? t('She has got a fantastic voice. So deep!', 'Sie hat eine fantastische Stimme. So tief!')
            : t('Shall I sing? … No? OK.', 'Soll ich singen? … Nein? Okay.')
      ),
      onItem: { give: { scarf5: FOR_PEANUT } },
    },
    '*': { talkto: answers('dad', (s) => (mum(s) ? t('She has got a fantastic voice. So deep!', 'Sie hat eine fantastische Stimme. So tief!') : t('Hello, my friend!', 'Hallo, mein Freund!'))) },
  },
  wanda: {
    player: {
      lookat: by((s) => (bye(s) ? t('Wanda is quiet. Number Seven is quiet, too.', 'Wanda ist still. Nummer Sieben ist auch still.') : t('Wanda. She always comes with me.', 'Wanda. Sie kommt immer mit.'))),
      talkto: async (ctx) => (bye(ctx.state) ? say5(ctx, 'wanda', t("I'm here, Kit.", 'Ich bin da, Kit.')) : c5AskHelper(ctx, 'wanda')),
      onItem: { give: { scarf5: FOR_PEANUT } },
    },
  },
  c5peanut: {
    player: {
      lookat: by((s) =>
        on(s, 'c5Scarf')
          ? t('My scarf. His trunk. My best friend.', 'Mein Schal. Sein Rüssel. Mein bester Freund.')
          : bye(s)
            ? t('He looks at me. He looks at his mum. He looks at me.', 'Er schaut mich an. Er schaut seine Mama an. Er schaut mich an.')
            : mum(s)
              ? t('He has got a mum! Look at him!', 'Er hat eine Mama! Schau ihn dir an!')
              : t('He smells the capsule. Again and again.', 'Er riecht an der Kapsel. Immer wieder.')
      ),
      talkto: async (ctx) => {
        const s = ctx.state;
        if (on(s, 'c5Scarf')) return say5(ctx, PEANUT, t('Toot.', 'Töröö.'));
        if (bye(s)) {
          await say5(ctx, KIT, t("I don't know what to say.", 'Ich weiß nicht, was ich sagen soll.'));
          await say5(ctx, PEANUT, t('Toot. (You can GIVE me something.)', 'Töröö. (Du kannst mir etwas GEBEN.)'));
          return;
        }
        await say5(ctx, PEANUT, mum(s) ? t('Toot! (Kit! That is my MUM!)', 'Töröö! (Kit! Das ist meine MAMA!)') : t('Toot? (What is in it? What is in it?)', 'Töröö? (Was ist da drin? Was ist da drin?)'));
      },
      use: by((s) => (bye(s) ? t('One more hug? … He does not let go.', 'Noch eine Umarmung? … Er lässt nicht los.') : t('I tickle his ear. Hee hee!', 'Ich kitzle ihn am Ohr. Hihi!'))),
      pickup: by((s) => (bye(s) ? t('No. Now somebody else carries him.', 'Nein. Jetzt trägt ihn jemand anders.') : t("He's too excited. He can't stand still!", 'Er ist zu aufgeregt. Er kann nicht stillstehen!'))),
      push: by((s) => (bye(s) ? t("I can't push him away.", 'Ich kann ihn nicht wegschieben.') : t("He's too excited. He can't stand still!", 'Er ist zu aufgeregt. Er kann nicht stillstehen!'))),
      pull: by((s) => (bye(s) ? t("I can't pull him back.", 'Ich kann ihn nicht zurückziehen.') : t("He's too excited. He can't stand still!", 'Er ist zu aufgeregt. Er kann nicht stillstehen!'))),
      onItem: {
        give: { scarf5: giveScarf, duster: async (ctx) => activeSays5(ctx, bye(ctx.state) ? FROM_ME : t('He sneezes. But he stays Peanut.', 'Er niest. Aber er bleibt Peanut.')), can5: wrong5(t('Peanut and water? NO!', 'Peanut und Wasser? NEIN!'), 10), capsule5: wrong5(t('He wants to eat it. No, Peanut!', 'Er will sie fressen. Nein, Peanut!'), 10) },
        use: { scarf5: giveScarf, duster: async (ctx) => activeSays5(ctx, bye(ctx.state) ? FROM_ME : t('He sneezes. But he stays Peanut.', 'Er niest. Aber er bleibt Peanut.')), can5: wrong5(t('Peanut and water? NO!', 'Peanut und Wasser? NEIN!'), 10), capsule5: wrong5(t('He wants to eat it. No, Peanut!', 'Er will sie fressen. Nein, Peanut!'), 10) },
      },
    },
    'peanut@player': { lookat: t('Toot?', 'Töröö?') },
  },
  c5player: {
    peanut: { lookat: t('Toot. (My Kit.)', 'Töröö. (Meine Kit.)') },
    'player@peanut': {
      lookat: t('Toot! (My arm is his trunk! Hee hee!)', 'Töröö! (Mein Arm ist sein Rüssel! Hihi!)'),
      use: t('Toot. (I pull my own hair. Ouch!)', 'Töröö. (Ich ziehe an meinen eigenen Haaren. Aua!)'),
    },
  },
  '*': {
    player: {
      lookat: by((s) => (away(s) ? t('It is very quiet here now.', 'Hier ist es jetzt sehr still.') : bye(s) ? t('I only see Peanut.', 'Ich sehe nur Peanut.') : t('It is a beautiful evening.', 'Es ist ein schöner Abend.'))),
      onItem: {
        use: { capsule5: wrong5(t("Not there. It needs a lot of room!", 'Nicht dort. Sie braucht viel Platz!'), 10), can5: wrong5(LAST_DROP, 10), scarf5: FOR_PEANUT, duster: async (ctx) => activeSays5(ctx, bye(ctx.state) ? FROM_ME : t('Only flowers sneeze.', 'Nur Blumen niesen.')) },
        give: { capsule5: wrong5(t("Not there. It needs a lot of room!", 'Nicht dort. Sie braucht viel Platz!'), 10), can5: wrong5(LAST_DROP, 10), scarf5: FOR_PEANUT, duster: async (ctx) => activeSays5(ctx, bye(ctx.state) ? FROM_ME : t('No, thanks. The duster stays with me.', 'Nein, danke. Der Staubwedel bleibt bei mir.')) },
      },
    },
  },
};

const TOOT = t('Toot!', 'Töröö!');
const TOOT_Q = t('Toot?', 'Töröö?');
const TOO_HIGH = t('Toot. (Too high for a small elephant.)', 'Töröö. (Zu hoch für einen kleinen Elefanten.)');

/** The rest of the answers: Kit's chats with things, and the elephants' (Peanut, Kit in Peanut, Peanut in Kit). */
const MORE: C5Table = {
  path5: { player: { talkto: t('Hello, towpath. Get ready!', 'Hallo, Treidelpfad. Mach dich bereit!') }, peanut: { talkto: t('Toot? (Hello, floor? Are you ready?)', 'Töröö? (Hallo, Boden? Bist du bereit?)') } },
  sun5: { player: { use: t("Nobody can stop the sun. Not even Mrs Twigg.", 'Niemand kann die Sonne anhalten. Nicht mal Frau Twigg.') }, peanut: { talkto: t('Toot! (Good night, orange!)', 'Töröö! (Gute Nacht, Orange!)'), use: TOO_HIGH } },
  steps5: {
    player: { talkto: t('Twenty steps. I know every one.', 'Zwanzig Stufen. Ich kenne jede.') },
    peanut: { talkto: t('Toot. (Steps never answer.)', 'Töröö. (Treppen antworten nie.)') },
    'player@peanut': { lookat: t('Toot. (Every step is a mountain now!)', 'Töröö. (Jetzt ist jede Stufe ein Berg!)'), talkto: t('Toot. (Steps never answer.)', 'Töröö. (Treppen antworten nie.)') },
  },
  bridge5: {
    player: { talkto: t('HELLO! … Hello, hello, hello. I love that.', 'HALLO! … Hallo, hallo, hallo. Das liebe ich.') },
    peanut: { lookat: t('Toot! (I can be bigger than that!)', 'Töröö! (Ich kann größer sein als die!)'), talkto: t('TOOT! (Toot, toot, toot! It answers!)', 'TÖRÖÖ! (Töröö, töröö, töröö! Sie antwortet!)'), use: TOO_HIGH },
    'player@peanut': { lookat: t('Toot. (I cannot see the top from here.)', 'Töröö. (Von hier sehe ich nicht bis oben.)'), talkto: t('TOOT! (Toot, toot, toot! It answers!)', 'TÖRÖÖ! (Töröö, töröö, töröö! Sie antwortet!)'), use: TOO_HIGH },
  },
  sign5: {
    player: { talkto: t('We are NOT swimming today. See?', 'Heute schwimmen wir NICHT. Siehst du?') },
    peanut: { talkto: t('Toot! (I am dry, sign!)', 'Töröö! (Ich bin trocken, Schild!)'), use: t('Toot. (It has got words. Not nuts.)', 'Töröö. (Da sind Wörter dran. Keine Nüsse.)') },
    'player@peanut': { talkto: t('Toot! (I am dry, sign!)', 'Töröö! (Ich bin trocken, Schild!)'), use: t('Toot. (My trunk is on the board. Ha! It writes!)', 'Töröö. (Mein Rüssel ist an der Tafel. Ha! Er schreibt!)') },
  },
  gates5: gateElephants(),
  gatesright5: gateElephants(),
  station5: {
    player: { talkto: t('Hello? … Only an echo. And a mouse.', 'Hallo? … Nur ein Echo. Und eine Maus.') },
    peanut: { talkto: t('Toot! (Trains! Wake up!)', 'Töröö! (Züge! Aufwachen!)'), use: t('Toot. (Closed. No train for elephants.)', 'Töröö. (Zu. Keine Bahn für Elefanten.)') },
    'player@peanut': { lookat: t('Toot. (I could go UNDER that gate now!)', 'Töröö. (Jetzt würde ich UNTER dem Gitter durchpassen!)'), talkto: t('Toot! (Trains! Wake up!)', 'Töröö! (Züge! Aufwachen!)'), use: MUM_WAITS },
  },
  clock5: {
    player: { use: t('I want more time. But not from this clock.', 'Ich will mehr Zeit. Aber nicht von dieser Uhr.') },
    peanut: { talkto: t('Toot? (Tick? Tock?)', 'Töröö? (Tick? Tack?)'), use: TOO_HIGH },
    'player@peanut': { lookat: t('Toot. (Still twelve. Even for elephants.)', 'Töröö. (Immer noch zwölf. Auch für Elefanten.)'), talkto: t('Toot? (Tick? Tock?)', 'Töröö? (Tick? Tack?)'), use: TOO_HIGH },
  },
  crates5: {
    player: { talkto: t('Good evening, crumpets!', 'Guten Abend, Crumpets!') },
    peanut: { talkto: t('Toot! (Good evening, crumpets! I love you!)', 'Töröö! (Guten Abend, Crumpets! Ich liebe euch!)') },
    'player@peanut': { lookat: t('Toot! (I can smell every single crumpet!)', 'Töröö! (Ich rieche jeden einzelnen Crumpet!)'), talkto: t('Toot. (Stop it, nose. Not now.)', 'Töröö. (Hör auf, Nase. Nicht jetzt.)'), use: t('Toot. (Stop it, nose. Not now.)', 'Töröö. (Hör auf, Nase. Nicht jetzt.)') },
  },
  can5: {
    player: { talkto: t('Thank you, can. Good job!', 'Danke, Kanne. Gut gemacht!') },
    peanut: { talkto: t('Toot! (I am afraid of you. A bit.)', 'Töröö! (Ich habe Angst vor dir. Ein bisschen.)') },
    'player@peanut': { lookat: t('Toot. (It is as big as me!)', 'Töröö. (Sie ist so groß wie ich!)'), talkto: t('Toot! (I am afraid of you. A bit.)', 'Töröö! (Ich habe Angst vor dir. Ein bisschen.)'), use: t('Toot. (No more giants, please.)', 'Töröö. (Keine Riesen mehr, bitte.)') },
  },
  water5: {
    peanut: { talkto: t('Toot, toot! (Hello, wet friend!)', 'Töröö, töröö! (Hallo, nasser Freund!)') },
    'player@peanut': { talkto: t('Toot, toot! (Hello, wet friend!)', 'Töröö, töröö! (Hallo, nasser Freund!)'), use: t('Toot! (Trunk in … slurp … PFFFT! Oh, that is FUN!)', 'Töröö! (Rüssel rein … schlürf … PFFFT! Oh, das macht SPASS!)') },
  },
  boatspot5: {
    peanut: { talkto: t('Toot! (Wake up, dog!)', 'Töröö! (Wach auf, Hund!)') },
    'player@peanut': { lookat: t('Toot. (BETTY is a very, very long boat.)', 'Töröö. (Die BETTY ist ein sehr, sehr langes Boot.)'), talkto: t('Toot! (Wake up, dog!)', 'Töröö! (Wach auf, Hund!)'), use: MUM_WAITS },
  },
  ducks5: { peanut: { use: t('Toot. (No. They are having a family evening.)', 'Töröö. (Nein. Die haben Familienabend.)') }, 'player@peanut': { use: t('Toot. (No. They are having a family evening.)', 'Töröö. (Nein. Die haben Familienabend.)') }, 'peanut@player': { talkto: t('Toot, toot!', 'Töröö, töröö!') } },
  mama5: { 'peanut@player': { use: async (ctx) => { await heart(ctx, P(ctx.player.x + 14, ctx.player.y - 60)); await say5(ctx, KIT, TOOT); } } },
  flower5: { 'peanut@player': { talkto: t('Toot, toot!', 'Töröö, töröö!') } },
  // ---- people ----
  grandma5: {
    player: { use: t('A quick hug. She smells like tea.', 'Eine kurze Umarmung. Sie riecht nach Tee.') },
    peanut: { lookat: t('Toot. (She has always got something for me.)', 'Töröö. (Sie hat immer etwas für mich.)'), use: t('Toot! (My trunk is in her pocket! Biscuits!)', 'Töröö! (Mein Rüssel ist in ihrer Tasche! Kekse!)') },
    'player@peanut': { lookat: t('Toot. (Grandma is a giant! A very small giant.)', 'Töröö. (Oma ist eine Riesin! Eine sehr kleine Riesin.)'), use: t('Toot! (My trunk is in her pocket! Biscuits!)', 'Töröö! (Mein Rüssel ist in ihrer Tasche! Kekse!)') },
  },
  c5grandpa: {
    player: { use: t('He takes my hand. His hand is warm.', 'Er nimmt meine Hand. Seine Hand ist warm.') },
    peanut: { lookat: t('Toot. (Grandpa. He smells like the jungle.)', 'Töröö. (Opa. Er riecht nach Dschungel.)'), use: t('Toot! (I want that feather!)', 'Töröö! (Ich will diese Feder!)') },
    'player@peanut': { lookat: t('Toot! (I can see up his nose!)', 'Töröö! (Ich kann ihm in die Nase schauen!)'), use: t('Toot! (I want that feather! … No. That is Peanut in me.)', 'Töröö! (Ich will diese Feder! … Nein. Das ist der Peanut in mir.)') },
  },
  c5twigg: {
    player: { use: t('Nobody USES Mrs Twigg.', 'Frau Twigg BENUTZT niemand.') },
    peanut: { lookat: t('Toot. (Sometimes I am her. Funny!)', 'Töröö. (Manchmal bin ich sie. Lustig!)'), use: t('Toot. (No, thanks. Never again.)', 'Töröö. (Nein, danke. Nie wieder.)') },
    'player@peanut': { lookat: t('Toot. (She is even taller from down here.)', 'Töröö. (Von hier unten ist sie noch größer.)'), use: t('Toot. (My trunk is near her nose. … No. Too brave.)', 'Töröö. (Mein Rüssel ist nah an ihrer Nase. … Nein. Zu mutig.)') },
  },
  c5dad: {
    player: { use: t('He gives me a big Viking hug.', 'Er drückt mich ganz fest. Wie ein Wikinger.') },
    peanut: { lookat: t('Toot! (The loud man! I like him!)', 'Töröö! (Der laute Mann! Ich mag ihn!)'), use: t('Toot! (Sing, loud man! Sing!)', 'Töröö! (Sing, lauter Mann! Sing!)') },
    'player@peanut': { lookat: t('Toot. (He has got a hole in his sock.)', 'Töröö. (Er hat ein Loch in der Socke.)'), use: t("Toot! (Dad! It's me! … He strokes my ears. Nice!)", 'Töröö! (Papa! Ich bin es! … Er streichelt meine Ohren. Schön!)') },
  },
  wanda: {
    player: { use: t('Wanda takes my hand.', 'Wanda nimmt meine Hand.') },
    peanut: { lookat: t('Toot. (She has got a mouse on her head. Clever.)', 'Töröö. (Sie hat eine Maus auf dem Kopf. Schlau.)'), use: t('Toot. (I say hello to the mouse. And the mouse says: squeak!)', 'Töröö. (Ich sage der Maus Hallo. Und die Maus sagt: Piep!)') },
    'player@peanut': { lookat: t('Toot! (She waves at me. She knows!)', 'Töröö! (Sie winkt mir. Sie weiß es!)'), use: t('Toot. (I hold her finger with my trunk.)', 'Töröö. (Ich halte ihren Finger mit dem Rüssel.)') },
  },
  c5player: { peanut: { use: t('Toot! (Up! Up! I want to see!)', 'Töröö! (Hoch! Hoch! Ich will etwas sehen!)') } },
  c5peanut: { 'peanut@player': { use: TOOT_Q } },
  '*': {
    'peanut@player': { onItem: { use: { duster: TOOT_Q }, give: { duster: TOOT_Q } } },
  },
};

/** Peanut in Kit's body: her mouth, but no English — he only repeats what he has heard today. */
const HEARD: Record<string, string> = {
  water5: t('Toot! SPLASH!', 'Töröö! PLATSCH!'),
  steps5: t('Toot, toot, toot… SEVEN!', 'Töröö, töröö, töröö … SIEBEN!'),
  bridge5: t('TOOT! … Toot? … Toot!', 'TÖRÖÖ! … Töröö? … Töröö!'),
  sign5: t('PAGE SEVEN!', 'SEITE SIEBEN!'),
  ducks5: t('TWOS! TWOS!', 'ZU ZWEIT! ZU ZWEIT!'),
  gates5: t('TWOS! TWOS!', 'ZU ZWEIT! ZU ZWEIT!'),
  gatesright5: t('TWOS! TWOS!', 'ZU ZWEIT! ZU ZWEIT!'),
  boatspot5: t('BETTY! Toot!', 'BETTY! Töröö!'),
  station5: t('Toot? … SORRY!', 'Töröö? … ENTSCHULDIGUNG!'),
  clock5: t('Toot, toot, toot, toot, toot…', 'Töröö, töröö, töröö, töröö, töröö …'),
  crates5: t('Toot! Toot! CRUMPETS!', 'Töröö! Töröö! CRUMPETS!'),
  can5: t('ONE! ONE!', 'EINER! EINER!'),
  flower5: t('A-a-a… Toot!', 'Ha-a-a … Töröö!'),
};
/** What the people say to Kit's body with a trunk for an arm. */
const TO_HIM: Record<string, [string, string]> = {
  grandma5: ['grandma', t('No biscuits for elephants! … OK. One.', 'Keine Kekse für Elefanten! … Na gut. Einen.')],
  c5grandpa: ['grandpa', t('You have got hands now, Peanut! Do you like them?', 'Jetzt hast du Hände, Peanut! Magst du sie?')],
  c5twigg: [TWIGG, t('Kit Plum! Not so loud! … Oh. Hello, Peanut.', 'Kit Plum! Nicht so laut! … Oh. Hallo, Peanut.')],
  c5dad: ['dad', t('What a voice, my girl! … My elephant!', 'Was für eine Stimme, mein Mädchen! … Mein Elefant!')],
  wanda: ['wanda', t("Peanut, that is Kit's arm. It is not a trunk!", 'Peanut, das ist Kits Arm. Das ist kein Rüssel!')],
};
for (const [id, line] of Object.entries(HEARD)) MORE[id] = { ...MORE[id], 'peanut@player': { lookat: line, use: line, ...MORE[id]?.['peanut@player'] } };
for (const [id, [who, line]] of Object.entries(TO_HIM)) {
  const chat: Script = async (ctx) => {
    await say5(ctx, KIT, TOOT);
    await say5(ctx, who, line);
  };
  MORE[id] = { ...MORE[id], 'peanut@player': { lookat: TOOT_Q, talkto: chat, use: chat } };
}

function gateElephants(): C5Table[string] {
  const push = t('Toot! (Hnnng! … That is a job for a BIG elephant.)', 'Töröö! (Hmmpf! … Das ist ein Job für einen GROSSEN Elefanten.)');
  return {
    player: { talkto: t('Open slowly, please. Very slowly.', 'Geht bitte langsam auf. Ganz langsam.') },
    peanut: { lookat: t('Toot! (The doors of my pool! A very nice pool!)', 'Töröö! (Die Türen von meinem Schwimmbecken! Ein sehr schönes Becken!)'), talkto: t('Toot! (Hello, pool!)', 'Töröö! (Hallo, Schwimmbecken!)'), use: push, push },
    'player@peanut': { lookat: t('Toot. (From here they are as high as a house!)', 'Töröö. (Von hier sind sie so hoch wie ein Haus!)'), talkto: t('Toot! (Open! … No. Good.)', 'Töröö! (Geht auf! … Nein. Gut.)'), use: MUM_WAITS },
  };
}

function gates() {
  return {
    lookat: by((s: GameState) => (away(s) ? t('BETTY is behind them now. Left, left…', 'Dahinter ist jetzt die BETTY. Links, links …') : bye(s) ? t('The gates open for BETTY soon. Too soon.', 'Bald gehen die Tore für die BETTY auf. Zu bald.') : t('The gates of the lock. For a giant elephant it is a VERY small pool.', 'Die Schleusentore. Für einen Riesenelefanten ist das ein SEHR kleines Schwimmbecken.'))),
    push: t('Grandpa does that. He knows boats.', 'Das macht Opa. Er kennt sich mit Booten aus.'),
    open: t('Grandpa does that. He knows boats.', 'Das macht Opa. Er kennt sich mit Booten aus.'),
    use: t('Grandpa does that. He knows boats.', 'Das macht Opa. Er kennt sich mit Booten aus.'),
  };
}

/** Peanut and his mum, once more. */
async function cuddle(ctx: ScriptContext): Promise<void> {
  await move5(ctx, PEANUT, HUG, 'right');
  mamaPose(ctx, 'hug');
  await heart(ctx, P(HUG.x - 6, 372));
  await say5(ctx, PEANUT, t('Toot. (Warm.)', 'Töröö. (Warm.)'));
}

// ---- the evening's life -----------------------------------------------------------------------------------------------------------------

const quiet = { skippable: false };
export const CANAL5_AMBIENTS: AmbientDef[] = [
  ...C5_AMBIENTS,
  {
    // Mum's trunk is round Peanut while he stands with her.
    every: [300, 300],
    run: async (ctx) => {
      if (!engine.busy && mumHere(ctx.state)) restPose(ctx);
    },
  },
  {
    every: [100, 300],
    run: async (ctx) => {
      const [a, b] = [layer(ctx, 'glitterA5'), layer(ctx, 'glitterB5')];
      await Promise.all([ctx.tween(a, { alpha: 0.25 }, 1500, quiet), ctx.tween(b, { alpha: 1 }, 1500, quiet)]);
      await Promise.all([ctx.tween(a, { alpha: 1 }, 1500, quiet), ctx.tween(b, { alpha: 0.25 }, 1500, quiet)]);
    },
  },
  {
    every: [100, 200],
    run: async (ctx) => {
      const b = layer(ctx, 'beams5');
      await ctx.tween(b, { alpha: 0.85, ease: 'Sine.easeInOut' }, 3600, quiet);
      await ctx.tween(b, { alpha: 0.4, ease: 'Sine.easeInOut' }, 3600, quiet);
    },
  },
  {
    // The duck and her duckling rest on the open water between Dad and Grandma, and drift a little.
    every: [1500, 4000],
    run: async (ctx) => {
      const d = layer(ctx, 'ducks5');
      await ctx.tween(d, { x: d.x < 300 ? 308 : 292, ease: 'Sine.easeInOut' }, 5000, quiet);
    },
  },
  {
    every: [6000, 14000],
    run: async (ctx) => {
      const b = layer(ctx, 'birds5');
      const y = 26 + Math.random() * 40;
      b.setPosition(1180, y).setAlpha(1);
      await ctx.tween(b, { x: 240, y: y + 24 }, 11000, quiet);
      b.setAlpha(0);
    },
  },
  {
    // BETTY breathes on the water.
    every: [100, 200],
    run: async (ctx) => {
      if (engine.busy) return;
      const o = layer(ctx, 'boatempty5');
      if (!o.visible) return;
      await ctx.tween(o, { y: BOAT5.y + 2, yoyo: true, ease: 'Sine.easeInOut' }, 1800, quiet);
    },
  },
];
