import { Layer, type DialogDef, type Facing, type HotspotDef, type ItemDef, type LayerDef, type RoomDef, type ScriptOrLine, type Vec2 } from '../../engine/types';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import * as A from '../art/attic';
import { AWAY, EASY, c2Hooks, dropTurn, easy, finaleItems, giveTurn, placeWanda, sevenSay, turnTaken, wandaHotspot, withC2Actors, withC2Casts, wordGag } from '../c2';
import { C2_CANAL, C2_HOUSE, C2_LIT, I2, IEND, devScene } from '../dev';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * Grandpa's old attic (chapter 2, spec §2.7): the heart of the chapter. A
 * long scrolling room under the roof, cosy and a little spooky: lit from the
 * round gable window on the left, dark right of the chimney until the fairy
 * lights go on. The puzzles A1–A4 (spec §4.2) find the SMALL-AGAIN capsule:
 *
 * - A1, light: the CHRISTMAS box gives a knot of fairy lights, Wanda and
 *   Number Seven untangle them (`c2Hooks.untangle`), and the long lights go
 *   into the old socket by the hatch (`lightsOn`: the eaves are lit and
 *   walkable).
 * - A2, Grandpa's age: the PHOTOS album (dialog `album`) or Grandpa on the
 *   phone (`knowsAge`).
 * - A3, Grandpa's box: sheet B hides his travel trunk (`trunkFound`), its
 *   number lock wants his age (dialog `lock`, `trunkOpen`), the capsule tin
 *   inside wants "the daughter of my son" (dialog `tinlock`, `trayOpen`): the
 *   SMALL-AGAIN slot is empty, and mouse footprints lead to the corner.
 * - A4, mouse football: the mice play with the capsule. Number Seven fetches
 *   the small, round, gold ball from the tree (dialog `fetch`,
 *   `c2Hooks.fetch`), and the mice swap it for the capsule
 *   (`capsuleTraded`).
 *
 * In the evening (`peanutSmall`) the room is blue, Wanda has gone home, and
 * an ambient shows the "That evening…" card (`eveningCard`); after the
 * player's turn (c2.ts `giveTurn`) another starts the sting (`sting`, spec
 * §6.3) that ends the chapter (`chapter2Done`: the singing plant in the drip
 * bucket).
 *
 * Durable state is flags only (spec §4.5); the module variables below are
 * staging. Lines spoken by Wanda go through `wanda()`, which is silent in the
 * evening.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (s: GameState, k: string): boolean => !!s.getFlag(k);
const NOSKIP = { skippable: false };
const FULL: A.Box = { x: 0, y: 0, w: A.AT.w, h: A.AT.h };

const lit = (s: GameState) => on(s, 'lightsOn');
const dark = (s: GameState) => !on(s, 'lightsOn');
const evening = (s: GameState) => on(s, 'peanutSmall');

const HATCH_SPOT = P(316, 404);
const SOCKET_SPOT = P(326, 390);
const MICE_SPOT = P(1240, 404);
const TREE_SPOT = P(1157, 380);
const TRUNK_SPOT = P(1060, 390);
/** Where Kit and Wanda step forward to on the first entry, while the camera
 *  looks into the dark half (it then shows x 480–1440): into the picture,
 *  Kit on the left, Wanda apart on her right, so each line sits over its
 *  speaker. Short of the dark (x 790). */
const KIT_PEEK = P(560, 412);
const WANDA_PEEK = P(690, 400);
/** Where Kit steps to when the lights come on, while the camera shows the
 *  mice: into the same picture. */
const KIT_LIT_LOOK = P(620, 410);
/** Where the voices of the room stand: their lines start 120 px above. */
const MICE_VOICE = P(1350, 300);
const SPROUT_VOICE = P(794, 330);
/** Dad, downstairs: low by the floor, left of the hatch (Kit stands right
 *  of it), so his lines don't read as Kit's: in the sting (camera centred
 *  on STING_VIEW) the line sits at the hatch's height, clear of Kit. */
const DAD_VOICE = P(140, 520);
/** The camera (centre x) on the bucket and sprout in the sting, with the
 *  hatch, where Dad's voice comes up, still in view at the left. */
const STING_VIEW = 520;
const CUCKOO_VOICE = P(44, 214);

// ---- lines used more than once ------------------------------------------------------------

const SQUEAK = t('Squeak!', 'Piep!');
const TOOT = t('Toot!', 'Töröö!');
const EEK = t('Eek!', 'Iiih!');
const CLICK = t('Click.', 'Klick.');
const NOT_IN_DARK = t("Not in the dark. I can't see the floor!", 'Nicht im Dunkeln. Ich sehe den Boden nicht!');
const NO_WATER = t("NO! DON'T add water!", 'NEIN! KEIN Wasser dazugeben!');
const SMALL_ALREADY = t("No! They're small already!", 'Nein! Die sind schon klein!');
const FOR_LIGHT = t("They're for the light!", 'Die sind fürs Licht!');
const TRUNK_LINES = [
  t('A box! Grandpa\'s travel box! India, Egypt, Peru… the Moon?!', 'Eine Kiste! Opas Reisekiste! Indien, Ägypten, Peru … der Mond?!'),
  t('And a label: "My number? How old am I? – Grandpa".', 'Und ein Schild: „Meine Zahl? Wie alt bin ich? – Opa“.'),
];
const TIN_LINES = [
  t('A sun hat, a snow globe and a book: "GERMAN FOR GRANDPAS. Page seven: Hallo!" … And a tin.', 'Ein Sonnenhut, eine Schneekugel und ein Buch: „DEUTSCH FÜR OPAS. Seite sieben: Hallo!“ … Und eine Dose.'),
  t('"CAPSULES. DON\'T TOUCH! PASSWORD: the daughter of my son."', '„KAPSELN. NICHT ANFASSEN! PASSWORT: die Tochter meines Sohnes.“'),
];
const MORE_WORDS = t('More words, Kit!', 'Mehr Wörter, Kit!');
/** Grandpa's card, in two lines (one block of five steps was too much to read at once). */
const CARD = [
  t(
    `The SMALL-AGAIN capsule! Grandpa's card: "1. Take your pet's favourite food. 2. Put the capsule in it."`,
    'Die WIEDER-KLEIN-Kapsel! Opas Karte: „1. Nimm das Lieblingsessen deines Tiers. 2. Steck die Kapsel hinein.“'
  ),
  t(`"3. Give it to your pet. 4. Wait. 5. DON'T add water!"`, '„3. Gib es deinem Tier. 4. Warte. 5. Gib KEIN Wasser dazu!“'),
];

// ---- small helpers --------------------------------------------------------------------------

const kit = (ctx: ScriptContext, line: string) => ctx.playerSay(line);
/** Wanda's line; silent in the evening, when she has gone home. */
async function wanda(ctx: ScriptContext, line: string): Promise<void> {
  if (!evening(ctx.state)) await ctx.say('wanda', line);
}
const mice = (ctx: ScriptContext, line: string) => ctx.say('micevoice', line);
const reach = (ctx: ScriptContext) => ctx.animate('player', 'reach', 300);
const layer = (ctx: ScriptContext, id: string) => ctx.layerObj(id);

/** Word gag (b) of `wordSheet` (spec §1.8): before the first sheet Look in
 *  the lit attic, if the ghosts never taught the word. */
async function sheetGag(ctx: ScriptContext): Promise<void> {
  if (evening(ctx.state)) return;
  await wordGag(ctx, 'wordSheet', t('What\'s "Laken" in English?', 'Was heißt „Laken“ auf Englisch?'), t('"Sheet"! A white sheet.', '„Sheet“! Ein weißes Laken.'));
}

/** A sheet's Look: the gag first, then the line, then (easy, while the
 *  trunk is still hidden) Mum's note. */
function sheetLook(line: string) {
  return async (ctx: ScriptContext) => {
    await sheetGag(ctx);
    await kit(ctx, line);
    if (!on(ctx.state, 'trunkFound')) await easy(ctx, EASY.A3_SHEET);
  };
}

/** A sheet slides off its shape: Kit tugs, the layer slips down and fades. */
async function pullSheet(ctx: ScriptContext, id: string, flag: string): Promise<void> {
  ctx.face('player', 'up');
  await reach(ctx);
  ctx.sfx('step');
  const o = layer(ctx, id);
  await ctx.tween(o, { y: o.y + 34, alpha: 0, ease: 'Quad.easeIn' }, 600);
  ctx.setFlag(flag);
  await ctx.repaint();
}

// ---- the dark half (A1) ------------------------------------------------------------------

/** The `darkedge` line, once per visit (reset in `onEnter`). */
let darkSaid = false;

async function darkLook(ctx: ScriptContext): Promise<void> {
  await kit(ctx, t("It's very dark over there. I can't see the floor.", 'Da drüben ist es sehr dunkel. Ich sehe den Boden nicht.'));
  await easy(ctx, EASY.A1_LIGHTS);
}

/** Two pairs of eyes blink in the dark (staging). */
async function blink(ctx: ScriptContext, ids: number[], opts = {}): Promise<void> {
  await Promise.all(
    ids.map(async (i, k) => {
      const o = layer(ctx, `eyes${i}`);
      if (k) await ctx.wait(140);
      await ctx.tween(o, { scaleY: 0.1 }, 70, opts);
      await ctx.tween(o, { scaleY: 1 }, 110, opts);
    })
  );
}

/** First entry (spec §2.7): the dark, the eyes, the mice. */
async function firstEntry(ctx: ScriptContext): Promise<void> {
  await kit(ctx, t("Wow. Grandpa's old attic!", 'Wow. Opas alter Dachboden!'));
  await wanda(ctx, t("It's very dark over there.", 'Da drüben ist es sehr dunkel.'));
  // The camera looks into the dark, and Kit and Wanda step forward with it,
  // into the picture (its left edge is then at x 480): Kit's EEK sits over
  // Kit, and Wanda's greeting (she likes mice) over Wanda.
  const w = ctx.actor('wanda');
  const home = { x: w.x, y: w.y };
  const forward = Promise.all([ctx.walkTo('player', KIT_PEEK.x, KIT_PEEK.y), ctx.walkTo('wanda', WANDA_PEEK.x, WANDA_PEEK.y)]);
  await ctx.panCamera(960, undefined, 1400);
  await ctx.wait(300);
  const door = layer(ctx, 'doorglow');
  await Promise.all([blink(ctx, [0, 2]), ctx.tween(door, { alpha: 1 }, 300)]);
  await ctx.wait(250);
  await blink(ctx, [5]);
  await forward;
  ctx.face('player', 'right');
  ctx.face('wanda', 'right');
  await kit(ctx, EEK);
  await wanda(ctx, t('Mice! Hello, mice!', 'Mäuse! Hallo, Mäuse!'));
  await mice(ctx, SQUEAK);
  await ctx.tween(door, { alpha: 0.75 }, 300);
  // Back to Kit while Wanda goes back to her spot (Kit stays at the edge of
  // the dark).
  const back = ctx.walkTo('wanda', home.x, home.y);
  await ctx.followPlayer(1200);
  await kit(ctx, t("Mice. Phew. But I can't see the floor over there. Not in the dark!", 'Mäuse. Puh. Aber da drüben sehe ich den Boden nicht. Nicht im Dunkeln!'));
  await back;
  ctx.face('wanda', ctx.player.x < home.x ? 'left' : 'right');
  await easy(ctx, EASY.A1_LIGHTS);
}

/** A1a: the CHRISTMAS box. */
async function openChristmas(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'lightsTaken')) return kit(ctx, t('Only Christmas paper now.', 'Jetzt nur noch Geschenkpapier.'));
  await reach(ctx);
  ctx.sfx('pickup');
  ctx.setFlag('lightsTaken');
  ctx.addItem('fairylights');
  await kit(ctx, t('Christmas paper… and fairy lights! One big knot.', 'Geschenkpapier … und eine Lichterkette! Ein einziger großer Knoten.'));
  await wordGag(ctx, 'wordLights', t('What\'s "Lichterkette" in English?', 'Was heißt „Lichterkette“ auf Englisch?'), t('"Fairy lights"!', '„Fairy lights“!'));
}

/** Number Seven's head: how far above Wanda's feet he sits (room px). */
function headLift(ctx: ScriptContext): number {
  const w = ctx.actor('wanda');
  return w.sprite.displayHeight - 6 * w.sprite.scaleY;
}

/** Number Seven hops off Wanda's head to the floor beside her (staging:
 *  the `mouse` puppet; `mouseOff` until `mouseUp`). His feet stay at the
 *  floor, in front of Wanda, so the hop lifts only his picture. */
async function mouseDown(ctx: ScriptContext, side: 1 | -1): Promise<void> {
  const w = ctx.actor('wanda');
  ctx.setFlag('mouseOff');
  await ctx.repaint();
  const lift = headLift(ctx);
  ctx.place('mouse', w.x + side * 14, w.y + 2, side > 0 ? 'right' : 'left');
  const m = ctx.actor('mouse').sprite;
  m.setOrigin(0.5, 1 + lift / m.scaleY / m.height);
  await ctx.tween(m, { originY: 1, ease: 'Quad.easeIn', onUpdate: () => m.updateDisplayOrigin() }, 320);
  m.setOrigin(0.5, 1);
}

/** He hops back up onto Wanda's head and the puppet goes away. */
async function mouseUp(ctx: ScriptContext): Promise<void> {
  const w = ctx.actor('wanda');
  const mouse = ctx.actor('mouse');
  const side = mouse.x < w.x ? -1 : 1;
  await mouseRun(ctx, w.x + side * 14, w.y + 2, 260);
  const m = mouse.sprite;
  await ctx.tween(m, { originY: 1 + headLift(ctx) / m.scaleY / m.height, ease: 'Quad.easeOut', onUpdate: () => m.updateDisplayOrigin() }, 300);
  m.setOrigin(0.5, 1);
  ctx.place('mouse', AWAY.x, AWAY.y);
  ctx.setFlag('mouseOff', false);
  await ctx.repaint();
}

/** The puppet scurries to (x, y) in `ms` (a straight run, walk pose). */
async function mouseRun(ctx: ScriptContext, x: number, y: number, ms: number, prop?: string, fade = false): Promise<void> {
  const mouse = ctx.actor('mouse');
  if (Math.abs(x - mouse.x) > 1) ctx.face('mouse', x < mouse.x ? 'left' : 'right');
  void ctx.animate('mouse', 'walk');
  const moves = [ctx.tween(mouse.sprite, { x, y }, ms)];
  if (prop) {
    const o = layer(ctx, prop);
    moves.push(ctx.tween(o, { x: o.x + x - mouse.x, y: o.y + y - mouse.y, ...(fade ? { alpha: 0 } : {}) }, ms));
  }
  await Promise.all(moves);
  await ctx.animate('mouse', null);
}

/** A1b (`c2Hooks.untangle`): Wanda, Kit and Number Seven untangle the knot. */
async function untangle(ctx: ScriptContext): Promise<void> {
  const w = ctx.actor('wanda');
  const wx = w.x;
  const kx = Math.min(wx + 112, 760);
  await ctx.walkTo('player', kx, 404);
  ctx.face('player', 'left');
  ctx.face('wanda', 'right');
  await ctx.say('wanda', t('Give me one end, Kit. Now… under… over… through…', 'Gib mir ein Ende, Kit. Jetzt … drunter … drüber … durch …'));
  const mid = (wx + kx) / 2;
  const knot = layer(ctx, 'knot');
  knot.setPosition(mid - A.KNOT_SIZE.w / 2, 330 - A.KNOT_SIZE.h / 2).setAlpha(0);
  await ctx.tween(knot, { alpha: 1 }, 250);
  await Promise.all([ctx.walkTo('player', kx - 30, 404), ctx.walkTo('wanda', wx + 30, 404)]);
  ctx.face('player', 'left');
  ctx.face('wanda', 'right');
  await kit(ctx, t('Er… Wanda? Now WE are in the knot!', 'Äh … Wanda? Jetzt stecken WIR im Knoten!'));
  // Number Seven to the rescue: down from Wanda's head, up the string to
  // the knot, three times round it.
  await mouseDown(ctx, 1);
  const m = ctx.actor('mouse');
  await mouseRun(ctx, mid, 340, 260);
  const loops = async () => {
    void ctx.animate('mouse', 'walk');
    for (let k = 0; k < 3; k++) {
      for (const [dx, dy] of [[18, -8], [0, -22], [-18, -8], [0, 4]]) {
        ctx.face('mouse', dx >= 0 && dy <= -8 ? 'left' : 'right');
        await ctx.tween(m.sprite, { x: mid + dx, y: 340 + dy }, 150);
      }
    }
    await ctx.animate('mouse', null);
  };
  await Promise.all([loops(), ctx.say('mouse', t('Squeak! Squeak! Squeak!', 'Piep! Piep! Piep!'))]);
  await ctx.tween(knot, { alpha: 0 }, 400);
  await mouseUp(ctx);
  await ctx.say('wanda', t('Mice are good at knots!', 'Mäuse können super Knoten lösen!'));
  ctx.removeItem('fairylights');
  ctx.addItem('longlights');
  ctx.setFlag('lightsUntangled');
  await kit(ctx, t('Long fairy lights. Now: a socket!', 'Eine lange Lichterkette. Jetzt: eine Steckdose!'));
}

/** The knot in the socket (a wrong try): a ball of light on the floor. */
async function knotInSocket(ctx: ScriptContext): Promise<void> {
  await reach(ctx);
  ctx.sfx('open');
  const g = layer(ctx, 'knotglow');
  await ctx.tween(g, { alpha: 1 }, 500);
  await kit(ctx, t("Pretty! A ball of light. But over there it's still dark.", 'Hübsch! Ein Lichterball. Aber da drüben ist es immer noch dunkel.'));
  await ctx.tween(g, { alpha: 0 }, 400);
  await kit(ctx, t('I need LONG fairy lights. No knot.', 'Ich brauche eine LANGE Lichterkette. Ohne Knoten.'));
}

/** A1c: the long lights into the socket. */
async function lightsOnScene(ctx: ScriptContext): Promise<void> {
  await ctx.walkTo('player', SOCKET_SPOT.x, SOCKET_SPOT.y);
  ctx.face('player', 'up');
  await reach(ctx);
  ctx.sfx('open');
  await kit(ctx, CLICK);
  ctx.setFlag('lightsOn');
  ctx.removeItem('longlights');
  const gone = ['dark', 'doorglow', ...A.EYES.map((_, i) => `eyes${i}`)].map((id) => layer(ctx, id));
  await ctx.tween(gone, { alpha: 0 }, 800);
  const fl = layer(ctx, 'fairylights');
  const glow = layer(ctx, 'lightsglow');
  fl.setAlpha(0);
  glow.setAlpha(0);
  await ctx.repaint();
  await Promise.all([ctx.tween(fl, { alpha: 1 }, 400), ctx.tween(glow, { alpha: 0.18 }, 600)]);
  // Wanda walks to her lit spot while the camera shows the mice, and Kit
  // steps into that picture (its left edge is then at x 480), so her line
  // sits over her.
  const walk = ctx.walkTo('wanda', 884, 404);
  const look = ctx.walkTo('player', KIT_LIT_LOOK.x, KIT_LIT_LOOK.y);
  await ctx.panCamera(960, undefined, 1400);
  await look;
  ctx.face('player', 'right');
  await kit(ctx, t('Light! … And look: mice! Lots of mice!', 'Licht! … Und schau: Mäuse! Viele Mäuse!'));
  await walk;
  ctx.face('wanda', 'right');
  await ctx.say('wanda', t("Number Seven's family!", 'Die Familie von Nummer Sieben!'));
  await sevenSay(ctx);
  await mice(ctx, SQUEAK);
  await ctx.followPlayer(1200);
}

// ---- A2: the album ----------------------------------------------------------------------

async function openAlbum(ctx: ScriptContext): Promise<void> {
  const o = layer(ctx, 'album');
  o.setAlpha(0);
  await ctx.tween(o, { alpha: 1 }, 400);
  await kit(ctx, t('Our family album!', 'Unser Familienalbum!'));
  if (evening(ctx.state)) {
    // Wanda has gone home: Kit only looks.
    await ctx.wait(1800);
  } else {
    await ctx.say('wanda', t("Who's this?", 'Wer ist das?'));
    await ctx.dialog('album');
  }
  await ctx.tween(o, { alpha: 0 }, 400);
}

// ---- A3: the trunk, the lock, the tin -----------------------------------------------------

/** A3a: sheet B comes off: Grandpa's travel box. */
async function findTrunk(ctx: ScriptContext): Promise<void> {
  await pullSheet(ctx, 'sheetb', 'trunkFound');
  for (const line of TRUNK_LINES) await kit(ctx, line);
  await wordGag(ctx, 'wordLock', t('What\'s "Schloss" in English?', 'Was heißt „Schloss“ auf Englisch?'), t('"Lock"! A number lock.', '„Lock“! Ein Zahlenschloss.'));
  await wanda(ctx, t("Ghosts aren't real. You see?", 'Gespenster gibt es nicht. Siehst du?'));
}

async function openTrunk(ctx: ScriptContext): Promise<void> {
  if (!on(ctx.state, 'knowsAge')) {
    await kit(ctx, t('I need the number. How old is Grandpa?', 'Ich brauche die Zahl. Wie alt ist Opa?'));
    await easy(ctx, EASY.A2);
    return;
  }
  await kit(ctx, t("A number lock. Grandpa's age.", 'Ein Zahlenschloss. Opas Alter.'));
  await easy(ctx, EASY.A3_LOCK);
  await ctx.dialog('lock');
}

/** Set by `tinlock`'s K-I-T choice: the labels scene runs after the dialog. */
let tinOpened = false;

async function openTin(ctx: ScriptContext): Promise<void> {
  tinOpened = false;
  await kit(ctx, t('Three letters. "PASSWORD: the daughter of my son."', 'Drei Buchstaben. „PASSWORT: die Tochter meines Sohnes.“'));
  await easy(ctx, EASY.A3_TIN);
  await ctx.dialog('tinlock');
  if (!tinOpened) return;
  tinOpened = false;
  await readLabels(ctx);
}

/** After the tin (spec §4.2 A3c): Kit reads the slots; the footprints. */
async function readLabels(ctx: ScriptContext): Promise<void> {
  await kit(ctx, t("GROW-A-PET: empty. That's Peanut!", 'GROW-A-PET: leer. Das ist Peanut!'));
  await kit(ctx, t('GROW-A-PET XXL: "Add MORE water!" … NO, thank you!', 'GROW-A-PET XXL: „Gib MEHR Wasser dazu!“ … NEIN, danke!'));
  await kit(ctx, t('SINGING PLANT. TURBO HAIR. … No, thank you!', 'SINGENDE PFLANZE. TURBO-HAARE. … Nein, danke!'));
  await kit(ctx, t('TALK-A-LOT: empty. Hmm.', 'QUASSEL-VIEL: leer. Hm.'));
  await kit(ctx, t('And SMALL-AGAIN… EMPTY!', 'Und WIEDER-KLEIN … LEER!'));
  await ctx.say('wanda', t('Look! A little hole in the tin. And tiny footprints!', 'Schau! Ein kleines Loch in der Dose. Und winzige Fußspuren!'));
  await kit(ctx, t('Mouse footprints. To the corner!', 'Mausspuren. Bis in die Ecke!'));
  await easy(ctx, EASY.A3_TRAY);
}

// ---- A4: the gold ball and the trade ------------------------------------------------------

type FetchPick = 'duck' | 'glasses' | 'paper' | 'ball';
/** Set by a `fetch` choice: the staging runs after the dialog has closed. */
let fetchPick: FetchPick | null = null;

/** `c2Hooks.fetch`: the `fetch` dialog, its staging after each choice, and
 *  the dialog again until the ball comes down or Kit says "later". */
async function fetchLoop(ctx: ScriptContext): Promise<void> {
  await easy(ctx, EASY.A4_FETCH);
  for (;;) {
    fetchPick = null;
    await ctx.dialog('fetch');
    const pick = fetchPick;
    fetchPick = null;
    if (!pick) return;
    if (pick === 'ball') return fetchBall(ctx);
    await fetchWrong(ctx, pick);
  }
}

const FETCH: Record<Exclude<FetchPick, 'ball'>, { layer: string; from: number; lines: Array<[string, string]> }> = {
  duck: {
    layer: 'fetchduck',
    from: 428,
    lines: [
      ['mouse', SQUEAK],
      ['player', t("Dad's rubber duck! Yellow, yes. But not the ball.", 'Papas Quietscheente! Gelb, ja. Aber nicht die Kugel.')],
      ['wanda', MORE_WORDS],
    ],
  },
  glasses: {
    layer: 'fetchglasses',
    from: 518,
    lines: [
      ['player', t("Grandma's old glasses! Round, yes. But not the ball.", 'Omas alte Brille! Rund, ja. Aber nicht die Kugel.')],
      ['wanda', MORE_WORDS],
    ],
  },
  paper: {
    layer: 'fetchpaper',
    from: 1350,
    lines: [
      ['player', t('Gold chocolate paper! Mice love chocolate. Like Number Seven!', 'Goldenes Schokoladenpapier! Mäuse lieben Schokolade. Wie Nummer Sieben!')],
      ['mouse', SQUEAK],
      ['wanda', MORE_WORDS],
    ],
  },
};

/** A wrong `fetch` choice: Number Seven brings the wrong thing (spec §5.10). */
async function fetchWrong(ctx: ScriptContext, pick: Exclude<FetchPick, 'ball'>): Promise<void> {
  const f = FETCH[pick];
  const w = ctx.actor('wanda');
  const kx = ctx.player.x;
  const dir = f.from < w.x ? -1 : 1;
  await mouseDown(ctx, kx < w.x ? -1 : 1);
  // Off he runs, towards the box (or the mouse town)…
  const offX = w.x + dir * 300;
  await mouseRun(ctx, offX, 398, 800);
  await ctx.wait(350);
  // …and back, pushing the thing to Kit (it rolls in front of him).
  const stop = (kx + w.x) / 2 + (kx < w.x ? 20 : -20);
  const ahead = -dir * 18;
  const o = layer(ctx, f.layer);
  o.setPosition(offX + ahead - A.FETCH_SIZE.w / 2, 402 - A.FETCH_SIZE.h).setAlpha(1);
  await mouseRun(ctx, stop - ahead, 402, 900, f.layer);
  for (const [who, line] of f.lines) {
    if (who === 'player') await kit(ctx, line);
    else await ctx.say(who, line);
  }
  // He takes it back.
  await mouseRun(ctx, offX, 402, 800, f.layer, true);
  await ctx.wait(250);
  await mouseUp(ctx);
}

/** "…the small, round, gold thing, please?": up the tree he goes. */
async function fetchBall(ctx: ScriptContext): Promise<void> {
  // Kit steps aside, so the tree's trunk is in sight.
  await ctx.walkTo('player', TREE_SPOT.x - 48, TREE_SPOT.y + 12);
  ctx.face('player', 'right');
  const w = ctx.actor('wanda');
  await mouseDown(ctx, 1);
  await mouseRun(ctx, A.AT.tree.x + 4, 374, Math.max(300, Math.abs(A.AT.tree.x - w.x) * 2.4));
  // Up the trunk.
  const m = ctx.actor('mouse');
  ctx.face('mouse', 'right');
  void ctx.animate('mouse', 'walk');
  await ctx.tween(m.sprite, { y: A.AT.ball.y + 14 }, 900);
  await ctx.animate('mouse', null);
  ctx.sfx('pickup');
  const ball = layer(ctx, 'treeball');
  await ctx.tween(ball, { y: 300, ease: 'Quad.easeIn' }, 400);
  await ctx.tween(ball, { alpha: 0 }, 150);
  ctx.setFlag('ballTaken');
  ctx.addItem('goldball');
  await ctx.repaint();
  // Down again.
  void ctx.animate('mouse', 'walk');
  await ctx.tween(m.sprite, { y: 374 }, 600);
  await ctx.animate('mouse', null);
  await ctx.say('mouse', SQUEAK);
  await kit(ctx, t('The gold ball! Thank you, Number Seven!', 'Die goldene Kugel! Danke, Nummer Sieben!'));
  await mouseUp(ctx);
}

/** The tree: too high, so Number Seven climbs it (spec §2.7). */
async function treeTake(ctx: ScriptContext): Promise<void> {
  await kit(ctx, t("It's at the top. Too high! And the tree is very old. Don't climb the Christmas tree!", 'Sie hängt ganz oben. Zu hoch! Und der Baum ist sehr alt. Nicht auf den Weihnachtsbaum klettern!'));
  await ctx.say('wanda', t('Number Seven can climb! Tell him which thing. In English!', 'Nummer Sieben kann klettern! Sag ihm, welches Ding. Auf Englisch!'));
  await fetchLoop(ctx);
}

/** Pick up the capsule on the pitch: a mouse kicks it away (spec §4.2 A4). */
async function kickAway(ctx: ScriptContext): Promise<void> {
  ctx.face('player', 'right');
  await reach(ctx);
  const o = layer(ctx, 'miceball');
  ctx.sfx('step');
  await ctx.tween(o, { x: A.MICE_BOX.x + 30 }, 180);
  await ctx.tween(o, { x: A.MICE_BOX.x }, 320);
  await wanda(ctx, t(`She says: "It's OUR ball!"`, 'Sie sagt: „Das ist UNSER Ball!“'));
  await easy(ctx, EASY.A4);
}

/** A4b: the gold ball for the capsule. */
async function trade(ctx: ScriptContext): Promise<void> {
  if (!on(ctx.state, 'trayOpen')) {
    await mice(ctx, t('Squeak?', 'Piep?'));
    await kit(ctx, t("Wait. They've got a ball. Why do they want my ball?", 'Moment. Sie haben doch einen Ball. Warum wollen sie meinen?'));
    return;
  }
  await ctx.walkTo('player', MICE_SPOT.x, MICE_SPOT.y);
  ctx.face('player', 'right');
  await reach(ctx);
  const b = layer(ctx, 'ballroll');
  const h = A.BALLROLL_SIZE / 2;
  b.setOrigin(0.5).setPosition(1262, 384).setAlpha(1);
  ctx.removeItem('goldball');
  await ctx.tween(b, { x: 1350, y: 360, angle: 540, ease: 'Quad.easeOut' }, 900);
  await mice(ctx, t('Squeak?', 'Piep?'));
  await mice(ctx, t('Ooooh!', 'Ooooh!'));
  ctx.setFlag('capsuleTraded');
  ctx.addItem('smallagain');
  await ctx.tween(b, { alpha: 0 }, 200);
  b.setOrigin(0).setAngle(0).setPosition(1350 - h, 360 - h);
  await ctx.repaint();
  await kit(ctx, t('The SMALL-AGAIN capsule! Got it!', 'Die WIEDER-KLEIN-Kapsel! Hab sie!'));
  await wanda(ctx, t('A fair trade!', 'Ein fairer Tausch!'));
  for (const line of CARD) await kit(ctx, line);
  await kit(ctx, t('Now: to the canal!', 'Jetzt: zum Kanal!'));
}

// ---- the cuckoo, the horse ---------------------------------------------------------------

async function cuckoo(ctx: ScriptContext): Promise<void> {
  ctx.face('player', 'left');
  await reach(ctx);
  const o = layer(ctx, 'cuckoobird');
  o.setPosition(A.CUCKOO_BOX.x, A.CUCKOO_BOX.y).setAlpha(0);
  await ctx.tween(o, { alpha: 1, x: A.CUCKOO_BOX.x - 8, ease: 'Back.easeOut' }, 400);
  ctx.place('echovoice', CUCKOO_VOICE.x, CUCKOO_VOICE.y);
  await ctx.say('echovoice', t('CUCKOO!', 'KUCKUCK!'));
  ctx.place('echovoice', AWAY.x, AWAY.y);
  await ctx.tween(o, { alpha: 0, x: A.CUCKOO_BOX.x }, 300);
  await kit(ctx, t('… And now it\'s sleeping again.', '… Und jetzt schläft sie wieder.'));
}

async function rockHorse(ctx: ScriptContext): Promise<void> {
  await reach(ctx);
  const o = layer(ctx, 'horse');
  const rock = async () => {
    for (let k = 0; k < 3; k++) {
      await ctx.tween(o, { angle: 6, ease: 'Sine.easeInOut' }, 260);
      await ctx.tween(o, { angle: -6, ease: 'Sine.easeInOut' }, 260);
    }
    await ctx.tween(o, { angle: 0, ease: 'Sine.easeOut' }, 220);
  };
  await Promise.all([rock(), kit(ctx, t('Wheee!', 'Juhuuu!'))]);
}

// ---- the sting (spec §6.3) ----------------------------------------------------------------

/** The turn between the "That evening…" card and the sting. */
const STING_TURN = 'sting';
/** The card has been shown this visit (staging, reset in `onEnter`). */
let eveningShown = false;

/** "That evening…": the first moment of the evening, started by an attic
 *  ambient right after the towpath finale (spec §6.1). Then the player has a
 *  turn in the evening attic before the sting: the finale, the card and the
 *  sting in one piece would run over two minutes without a click at the
 *  learners' reading pace (spec §9.7.8). */
async function eveningCard(ctx: ScriptContext): Promise<void> {
  eveningShown = true;
  await ctx.showTitle(t('That evening…', 'Am Abend …'), 2000);
  finaleItems(ctx);
  giveTurn(ctx, STING_TURN);
}

/** The sting (spec §6.3), after the player's turn: Kit goes back to the
 *  hatch (she has been looking round the evening attic, or has just walked
 *  there) and says good night, then one of Grandpa's capsules rolls into the
 *  drip bucket. */
async function sting(ctx: ScriptContext): Promise<void> {
  finaleItems(ctx);
  if (Math.hypot(ctx.player.x - HATCH_SPOT.x, ctx.player.y - HATCH_SPOT.y) > 4) await ctx.walkTo('player', HATCH_SPOT.x, HATCH_SPOT.y);
  ctx.face('player', 'right');
  ctx.place('peanutonkit', HATCH_SPOT.x, HATCH_SPOT.y + 1, 'right');
  await kit(ctx, t('What a day! Good night, attic!', 'Was für ein Tag! Gute Nacht, Dachboden!'));
  await ctx.say('peanutonkit', TOOT);
  // The gold ball rolls off the pitch and bonks the trunk.
  await ctx.panCamera(960, undefined, 1100);
  const b = layer(ctx, 'ballroll');
  b.setOrigin(0.5).setAngle(0).setPosition(1350, 360).setAlpha(1);
  await ctx.tween(b, { x: 1076, y: 334, angle: -720, ease: 'Sine.easeIn' }, 1200);
  ctx.sfx('deny');
  const tray = layer(ctx, 'tray');
  const tx = tray.x;
  await Promise.all([
    ctx.tween(b, { x: 1100, y: 340, angle: -800, alpha: 0, ease: 'Quad.easeOut' }, 500),
    (async () => {
      for (let k = 0; k < 3; k++) {
        await ctx.tween(tray, { x: tx + 2 }, 50);
        await ctx.tween(tray, { x: tx - 2 }, 50);
      }
      await ctx.tween(tray, { x: tx }, 40);
    })(),
  ]);
  b.setOrigin(0).setAngle(0);
  // One green capsule rolls out of the tray, along the floor, into the bucket.
  const c = layer(ctx, 'capsuleroll');
  c.setOrigin(0.5).setAngle(0).setPosition(1060, 300).setAlpha(1);
  await ctx.tween(c, { y: 352, ease: 'Bounce.easeOut' }, 500);
  await Promise.all([
    ctx.tween(c, { x: 812, y: 356, angle: -720 }, 1800),
    ctx.panCamera(STING_VIEW, undefined, 1800),
  ]);
  await ctx.tween(c, { x: A.AT.bucket.x, y: A.AT.bucket.top - 18, angle: -800, ease: 'Quad.easeOut' }, 220);
  await ctx.tween(c, { y: A.AT.bucket.top + 6, alpha: 0, ease: 'Quad.easeIn' }, 220);
  c.setOrigin(0).setAngle(0);
  await kit(ctx, t('… Plop?', '… Plopp?'));
  // The sprout's art is the grown plant (the evening attic keeps it); until
  // the drop it shows smaller, scaled from its bottom.
  const sp = layer(ctx, 'sprout');
  const spBottom = P(A.SPROUT_BOX.x + A.SPROUT_BOX.w / 2, A.SPROUT_BOX.y + A.SPROUT_BOX.h);
  sp.setOrigin(0.5, 1).setPosition(spBottom.x, spBottom.y).setScale(1, 1 / A.SPROUT_GROW);
  ctx.setFlag('chapter2Done');
  await ctx.repaint();
  await ctx.say('sprout', t('La la LAAAA!', 'La la LAAAA!'));
  await ctx.say('peanutonkit', t('Toot?!', 'Töröö?!'));
  await ctx.say('dadvoice', t("Who's singing up there?", 'Wer singt denn da oben?'));
  ctx.face('player', 'right');
  await kit(ctx, t("Oh no… DON'T add MORE water!", 'Oh nein … Gib NICHT MEHR Wasser dazu!'));
  // One more drop: the plant grows.
  const d = layer(ctx, 'drop');
  d.setPosition(A.AT.drip.x - A.DROP_SIZE.w / 2, A.AT.drip.y).setAlpha(1);
  await ctx.tween(d, { y: A.AT.drip.to - A.DROP_SIZE.h, ease: 'Quad.easeIn' }, 520);
  d.setAlpha(0);
  await ctx.tween(sp, { scaleY: 1, ease: 'Back.easeOut' }, 600);
  // Back to the layer's own place: the grown plant is its durable art.
  sp.setOrigin(0).setScale(1).setPosition(A.SPROUT_BOX.x, A.SPROUT_BOX.y);
  ctx.sfx('win');
  await ctx.showTitle(t('TO BE CONTINUED…', 'FORTSETZUNG FOLGT …'), END_CARD_MS);
  ctx.place('peanutonkit', AWAY.x, AWAY.y);
}

/** The chapter-1 end card's time (classroom.ts keeps its own copy). */
const END_CARD_MS = 6000;

/** `c2Hooks.atticDust`: Dad's high note shakes dust off the beams. */
async function atticDust(ctx: ScriptContext): Promise<void> {
  const o = layer(ctx, 'beamdust');
  o.setPosition(0, -24).setAlpha(0);
  await ctx.tween(o, { alpha: 1, y: 0 }, 350);
  await ctx.tween(o, { alpha: 0, y: 40, ease: 'Sine.easeIn' }, 1200);
  o.setPosition(0, 0);
}

c2Hooks.untangle = untangle;
c2Hooks.fetch = fetchLoop;
c2Hooks.atticDust = atticDust;

// ---- layers ---------------------------------------------------------------------------------

function svgLayer(id: string, depth: number, b: A.Box, svg: LayerDef['svg'], visible?: (s: GameState) => boolean, alpha?: number): LayerDef {
  return { id, depth, x: b.x, y: b.y, w: b.w, h: b.h, svg, visible, alpha };
}
/** A staging layer: alpha 0 and no `visible`, so a repaint never hides it
 *  in the middle of a scene. */
const stage = (id: string, w: number, h: number, svg: string): LayerDef => ({ id, depth: Layer.FRONT, x: 0, y: 0, w, h, svg, alpha: 0 });

const LAYERS: LayerDef[] = [
  svgLayer('bg', Layer.BEHIND, FULL, A.atticBg()),
  svgLayer('sheeta', Layer.BEHIND, A.SHEETA_BOX, A.sheetA(), (s) => !on(s, 'vikingFound')),
  svgLayer('viking', Layer.BEHIND, A.SHEETA_BOX, A.viking(), (s) => on(s, 'vikingFound')),
  svgLayer('horse', Layer.BEHIND, A.HORSE_BOX, A.horse()),
  svgLayer('sheetb', Layer.BEHIND, A.SHEETB_BOX, A.sheetB(), (s) => !on(s, 'trunkFound')),
  svgLayer('trunk', Layer.BEHIND, A.TRUNK_BOX, A.trunk(), (s) => on(s, 'trunkFound') && !on(s, 'trunkOpen')),
  svgLayer('trunkopen', Layer.BEHIND, A.TRUNK_BOX, A.trunkOpen(), (s) => on(s, 'trunkOpen') && !on(s, 'trayOpen')),
  svgLayer('tray', Layer.BEHIND, A.TRUNK_BOX, (s) => A.tray(!on(s, 'chapter2Done')), (s) => on(s, 'trayOpen')),
  svgLayer('sheetc', Layer.BEHIND, A.SHEETC_BOX, A.sheetC(), (s) => !on(s, 'pramFound')),
  svgLayer('pram', Layer.BEHIND, A.SHEETC_BOX, A.pram(), (s) => on(s, 'pramFound')),
  svgLayer('treeball', Layer.BEHIND, A.BALL_BOX, A.treeBall(), (s) => !on(s, 'ballTaken')),
  svgLayer('mousetracks', Layer.BEHIND, A.TRACKS_BOX, A.mouseTracks(), (s) => on(s, 'trayOpen')),
  svgLayer('fairylights', Layer.BEHIND, FULL, A.fairyLights(), lit),
  ...A.TWINKLES.map(([x, y], i) =>
    svgLayer(`twinkle${i}`, Layer.BEHIND, { x: x - A.TWINKLE_SIZE / 2, y: y - A.TWINKLE_SIZE / 2, w: A.TWINKLE_SIZE, h: A.TWINKLE_SIZE }, A.twinkle(i), lit, 0)
  ),
  // The ladder's top rails stick up out of the hatch: Kit passes behind them
  // only when her feet are above the hole's back edge.
  svgLayer('rails', 372, A.RAILS_BOX, A.ladderRails()),
  { id: 'sprout', depth: 372, ...A.SPROUT_BOX, anim: 'attic-sprout', visible: (s) => on(s, 'chapter2Done') },
  { id: 'miceball', depth: 390, ...A.MICE_BOX, anim: 'attic-miceball', visible: (s) => lit(s) && !on(s, 'capsuleTraded') },
  { id: 'micegold', depth: 390, ...A.MICE_BOX, anim: 'attic-micegold', visible: (s) => on(s, 'capsuleTraded') },
  svgLayer('sunbeam', Layer.FRONT, FULL, A.sunbeam(), (s) => !evening(s), 0.25),
  svgLayer('specks', Layer.FRONT, FULL, A.specks(), (s) => !evening(s), 0.9),
  svgLayer('lightsglow', Layer.FRONT, FULL, A.lightsGlow(), lit, 0.18),
  svgLayer('dark', Layer.FRONT, A.DARK_BOX, A.darkness(), dark),
  ...A.EYES.map(([x, y], i) =>
    svgLayer(`eyes${i}`, Layer.FRONT, { x: x - A.EYE_SIZE.w / 2, y: y - A.EYE_SIZE.h / 2, w: A.EYE_SIZE.w, h: A.EYE_SIZE.h }, A.eyePair(), dark)
  ),
  svgLayer('doorglow', Layer.FRONT, A.DOORGLOW_BOX, A.doorGlow(), dark, 0.75),
  svgLayer('evening', Layer.FRONT, FULL, A.evening(), evening),
  stage('beamdust', A.AT.w, A.AT.h, A.beamDust()),
  stage('drop', A.DROP_SIZE.w, A.DROP_SIZE.h, A.drop()),
  stage('cuckoobird', A.CUCKOO_BOX.w, A.CUCKOO_BOX.h, A.cuckooBird()),
  stage('knot', A.KNOT_SIZE.w, A.KNOT_SIZE.h, A.knot()),
  { ...stage('knotglow', A.KNOTGLOW_BOX.w, A.KNOTGLOW_BOX.h, A.knotGlow()), x: A.KNOTGLOW_BOX.x, y: A.KNOTGLOW_BOX.y },
  { ...stage('album', A.ALBUM_BOX.w, A.ALBUM_BOX.h, A.album()), x: A.ALBUM_BOX.x, y: A.ALBUM_BOX.y },
  stage('fetchduck', A.FETCH_SIZE.w, A.FETCH_SIZE.h, A.fetchDuck()),
  stage('fetchglasses', A.FETCH_SIZE.w, A.FETCH_SIZE.h, A.fetchGlasses()),
  stage('fetchpaper', A.FETCH_SIZE.w, A.FETCH_SIZE.h, A.fetchPaper()),
  stage('ballroll', A.BALLROLL_SIZE, A.BALLROLL_SIZE, A.ballRoll()),
  stage('capsuleroll', A.CAPSULE_SIZE.w, A.CAPSULE_SIZE.h, A.capsuleRoll()),
];

// ---- hotspots -----------------------------------------------------------------------------

/** A hotspot with its stand spot (spec §2.7 "Stand spots"). */
function spot(id: string, name: string, r: [number, number, number, number], walk: Vec2, facing: Facing, rest: Partial<HotspotDef> = {}): HotspotDef {
  return { id, name, rect: { x: r[0], y: r[1], w: r[2], h: r[3] }, walkTo: walk, facing, ...rest };
}

const HOTSPOTS: HotspotDef[] = [
  spot('window', t('round window', 'rundes Fenster'), [60, 70, 120, 120], P(120, 404), 'up', {
    on: {
      lookat: async (ctx) =>
        kit(ctx, evening(ctx.state) ? t('The moon. And the lights of London.', 'Der Mond. Und die Lichter von London.') : t('A little round window. I can see London… and the canal!', 'Ein kleines rundes Fenster. Ich kann London sehen … und den Kanal!')),
    },
  }),
  spot('telescope', t('telescope', 'Fernrohr'), [88, 196, 66, 134], P(130, 400), 'up', {
    defaultVerb: 'use',
    on: {
      lookat: t("Grandpa's old telescope.", 'Opas altes Fernrohr.'),
      use: async (ctx) => {
        await reach(ctx);
        await kit(ctx, evening(ctx.state) ? t("It's dark. I can see the moon.", 'Es ist dunkel. Ich sehe den Mond.') : t("There's the canal… and Peanut! Mrs Twigg is reading him a book.", 'Da ist der Kanal … und Peanut! Frau Twigg liest ihm ein Buch vor.'));
      },
      pickup: t("It's too big. And it's Grandpa's.", 'Das ist zu groß. Und es gehört Opa.'),
    },
  }),
  spot('cuckoo', t('cuckoo clock', 'Kuckucksuhr'), [8, 100, 50, 74], P(70, 400), 'left', {
    on: {
      lookat: t(`Three o'clock? … No. It's sleeping. At last! This clock doesn't say "late"!`, 'Drei Uhr? … Nein. Sie schläft. Endlich! Diese Uhr sagt nicht „spät“!'),
      pull: cuckoo,
      push: cuckoo,
    },
  }),
  spot('hatch', t('hatch', 'Dachluke'), [208, 366, 98, 54], HATCH_SPOT, 'left', {
    defaultVerb: 'use',
    on: {
      lookat: t('The hatch. My room is down there.', 'Die Dachluke. Da unten ist mein Zimmer.'),
      use: leave,
      open: leave,
    },
  }),
  spot('mirror', t('mirror', 'Spiegel'), [234, 194, 62, 126], P(196, 384), 'right', {
    on: {
      lookat: async (ctx) => {
        if (await ctx.once('mirror')) await kit(ctx, t("Eek! A grey girl! … Oh. It's me. With dust in my hair.", 'Iiih! Ein graues Mädchen! … Ach. Das bin ich. Mit Staub in den Haaren.'));
        else await kit(ctx, t('An old mirror. Dusty me.', 'Ein alter Spiegel. Ich bin ganz staubig!'));
      },
      pickup: t("It's too heavy.", 'Das ist zu schwer.'),
    },
  }),
  spot('socket', t('socket', 'Steckdose'), [306, 202, 42, 46], SOCKET_SPOT, 'up', {
    on: {
      lookat: async (ctx) =>
        kit(ctx, lit(ctx.state) ? t('The fairy lights are in it. Pretty!', 'Die Lichterkette steckt drin. Schön!') : t('An old socket. Very old. Does it work?', 'Eine alte Steckdose. Sehr alt. Geht die noch?')),
    },
    onItem: { use: { fairylights: knotInSocket, longlights: lightsOnScene } },
  }),
  spot('bulb', t('light bulb', 'Glühbirne'), [538, 40, 44, 132], P(560, 390), 'up', {
    on: {
      lookat: t('A light bulb. With a cord.', 'Eine Glühbirne. Mit einer Schnur.'),
      pull: pullBulb,
      use: pullBulb,
    },
    onItem: {
      use: {
        fairylights: t('Fairy lights on a light bulb? No. They need a socket.', 'Eine Lichterkette an eine Glühbirne? Nein. Sie braucht eine Steckdose.'),
        longlights: t('Fairy lights on a light bulb? No. They need a socket.', 'Eine Lichterkette an eine Glühbirne? Nein. Sie braucht eine Steckdose.'),
      },
    },
  }),
  spot('dummy', t("Grandma's jacket", 'Omas Jacke'), [340, 162, 44, 162], P(362, 380), 'up', {
    on: {
      lookat: t(`Grandma's old club jacket. "In-line Skating Club. Number one."`, 'Omas alte Klubjacke. „Inliner-Klub. Nummer eins.“'),
      talkto: t("Hello, Grandma! … Oh. It's not Grandma.", 'Hallo, Oma! … Ach. Das ist ja gar nicht Oma.'),
      pickup: t("That's Grandma's jacket. Her club is her life!", 'Das ist Omas Jacke. Ihr Klub ist ihr Leben!'),
    },
  }),
  box('boxmum', t('box "MUM"', 'Kiste „MUM“'), [384, 252, 78, 70], P(424, 380), t('A box. "MUM."', 'Eine Kiste. „MUM“ – Mama.'), {
    open: t('Mum\'s old things. A bus driver\'s hat. And a trophy: "BEST BUS DRIVER". Beep beep!', 'Mamas alte Sachen. Eine Busfahrermütze. Und ein Pokal: „BESTE BUSFAHRERIN“. Hup hup!'),
    pickup: t("It's Mum's. And it's heavy.", 'Die gehört Mama. Und sie ist schwer.'),
  }),
  box('boxdad', t('box "DAD"', 'Kiste „DAD“'), [384, 192, 88, 60], P(428, 380), t(`"DAD. DON'T OPEN!"`, '„DAD. NICHT ÖFFNEN!“ – Papa.'), {
    open: openDadBox,
    pickup: t("Dad's gold trousers? Never!", 'Papas goldene Hose? Niemals!'),
  }),
  box('boxgrandma', t('box "GRANDMA"', 'Kiste „GRANDMA“'), [478, 244, 80, 78], P(518, 380), t('"GRANDMA."', '„GRANDMA“ – Oma.'), {
    open: t(`Grandma's first skates. Four wheels, very old. And a trophy: "NUMBER ONE".`, 'Omas erste Rollschuhe. Vier Räder, sehr alt. Und ein Pokal: „NUMMER EINS“.'),
  }),
  box('boxphotos', t('box "PHOTOS"', 'Kiste „PHOTOS“'), [484, 196, 68, 48], P(518, 380), t('"PHOTOS." Our family photos!', '„PHOTOS“. Unsere Familienfotos!'), { open: openAlbum }),
  box('boxbaby', t('box "KIT – BABY THINGS"', 'Kiste „KIT – BABY THINGS“'), [566, 262, 76, 60], P(604, 380), t(`"KIT – BABY THINGS." That's me!`, '„KIT – BABY THINGS“. Babysachen. Das bin ich!'), {
    open: async (ctx) => {
      await kit(ctx, t('My first shoes! And a toy elephant.', 'Meine ersten Schuhe! Und ein Spielzeugelefant.'));
      if (evening(ctx.state)) return;
      await ctx.say('wanda', t("Your first shoes? They're tiny!", 'Deine ersten Schuhe? Die sind winzig!'));
      await kit(ctx, t('Like Peanut! Well… like Peanut this morning.', 'Wie Peanut! Na ja … wie Peanut heute Morgen.'));
    },
  }),
  box('boxold', t('box "OLD BOXES"', 'Kiste „OLD BOXES“'), [562, 214, 78, 48], P(600, 380), t('"OLD BOXES."', '„OLD BOXES“ – alte Kisten.'), {
    open: async (ctx) => {
      await kit(ctx, t('Old boxes. In a box. Very funny, Dad.', 'Alte Kisten. In einer Kiste. Sehr lustig, Papa.'));
      await kit(ctx, t(`And a note from Mum: "Grandpa's box is between the Christmas tree and the rocking horse."`, 'Und ein Zettel von Mama: „Opas Kiste steht zwischen dem Weihnachtsbaum und dem Schaukelpferd.“'));
      if (lit(ctx.state) && !on(ctx.state, 'trunkFound')) await easy(ctx, t('Between the tree and the horse. Under a sheet!', 'Zwischen dem Baum und dem Pferd. Unter einem Laken!'));
    },
  }),
  box('boxxmas', t('box "CHRISTMAS"', 'Kiste „CHRISTMAS“'), [650, 232, 96, 90], P(698, 380), t('"CHRISTMAS."', '„CHRISTMAS“ – Weihnachten.'), { open: openChristmas }),
  spot('bucket', t('bucket', 'Eimer'), [766, 324, 52, 50], P(780, 380), 'up', {
    on: {
      lookat: t('An old bucket. Drip… drip… The roof is old.', 'Ein alter Eimer. Tropf … tropf … Das Dach ist alt.'),
      pickup: t('A bucket of water? Near an elephant? Never again!', 'Ein Eimer Wasser? Neben einem Elefanten? Nie wieder!'),
    },
    onItem: { use: { smallagain: NO_WATER, peanutcapsule: NO_WATER } },
  }),
  spot('spider', t('spider', 'Spinne'), [588, 8, 58, 58], P(616, 390), 'up', {
    on: {
      lookat: t('A spider. Hello, spider!', 'Eine Spinne. Hallo, Spinne!'),
      talkto: t("Hello! … She doesn't talk. Good.", 'Hallo! … Sie redet nicht. Gut.'),
    },
  }),
  spot('chimney', t('chimney', 'Schornstein'), [760, 0, 70, 322], P(780, 390), 'up', {
    on: {
      lookat: async (ctx) =>
        kit(ctx, lit(ctx.state) ? t("The chimney. It's warm.", 'Der Schornstein. Er ist warm.') : t("The chimney. It's warm. Over there, it's dark.", 'Der Schornstein. Er ist warm. Da drüben ist es dunkel.')),
    },
  }),
  spot('dark', t('darkness', 'Dunkelheit'), [830, 40, 610, 300], P(780, 404), 'right', {
    visible: dark,
    on: { lookat: darkLook },
    onItem: {
      use: {
        phone: t("My phone's light is VERY small. I can see one spider. That's all.", 'Das Licht von meinem Handy ist SEHR klein. Ich sehe eine Spinne. Das ist alles.'),
      },
    },
  }),
  spot('ghosts', t('ghosts', 'Gespenster'), [836, 186, 430, 146], P(780, 404), 'right', {
    visible: dark,
    on: {
      lookat: async (ctx) => {
        await kit(ctx, t('Three ghosts! … No. Three white sheets. Over old things. Phew!', 'Drei Gespenster! … Nein. Drei weiße Laken. Über alten Sachen. Puh!'));
        await ctx.once('ghostsWanda', async () => {
          await wordGag(ctx, 'wordSheet', t('"Sheets"? Ah: "Laken"!', '„Sheets“? Ah: „Laken“!'));
          await ctx.say('wanda', t("Ghosts aren't real, Kit. Mice are real!", 'Gespenster gibt es nicht, Kit. Mäuse schon!'));
        });
      },
      pull: NOT_IN_DARK,
      pickup: NOT_IN_DARK,
    },
  }),
  spot('eyes', t('eyes', 'Augen'), [1140, 250, 296, 90], P(780, 404), 'right', {
    visible: dark,
    on: {
      lookat: async (ctx) => {
        await kit(ctx, t('Small round eyes. Lots of small round eyes. Mice!', 'Kleine runde Augen. Viele kleine runde Augen. Mäuse!'));
        await ctx.say('wanda', t("Hello, mice! We're friends!", 'Hallo, Mäuse! Wir sind Freunde!'));
      },
      talkto: async (ctx) => {
        await kit(ctx, t('Hello?', 'Hallo?'));
        await blink(ctx, [4, 5]);
        await mice(ctx, SQUEAK);
      },
    },
  }),
  spot('sheeta', t('sheet', 'Laken'), [836, 186, 72, 146], P(872, 380), 'up', {
    visible: (s) => lit(s) && !on(s, 'vikingFound'),
    on: {
      lookat: sheetLook(t('A white sheet. With horns!', 'Ein weißes Laken. Mit Hörnern!')),
      pull: findViking,
      pickup: findViking,
    },
  }),
  spot('viking', t('Viking costume', 'Wikingerkostüm'), [836, 186, 72, 146], P(872, 380), 'up', {
    visible: (s) => on(s, 'vikingFound'),
    on: {
      lookat: t("Dad's Viking costume. A helmet with horns and a VERY big fur. Very… Dad.", 'Papas Wikingerkostüm. Ein Helm mit Hörnern und ein SEHR großes Fell. Sehr … Papa.'),
      pickup: t("I'm not a Viking. I'm an elephant girl!", 'Ich bin kein Wikinger. Ich bin ein Elefantenmädchen!'),
    },
  }),
  spot('horse', t('rocking horse', 'Schaukelpferd'), [910, 232, 90, 100], P(955, 380), 'up', {
    visible: lit,
    on: {
      lookat: t("Dad's old rocking horse. His name is Biscuit.", 'Papas altes Schaukelpferd. Es heißt Biscuit.'),
      push: rockHorse,
      use: rockHorse,
    },
  }),
  spot('sheetb', t('sheet', 'Laken'), [1004, 232, 112, 100], TRUNK_SPOT, 'up', {
    visible: (s) => lit(s) && !on(s, 'trunkFound'),
    on: {
      lookat: sheetLook(t('A white sheet. On a box. A big box!', 'Ein weißes Laken. Über einer Kiste. Einer großen Kiste!')),
      pull: findTrunk,
      pickup: findTrunk,
    },
  }),
  spot('trunk', t("Grandpa's box", 'Opas Kiste'), [1004, 232, 112, 100], TRUNK_SPOT, 'up', {
    visible: (s) => on(s, 'trunkFound') && !on(s, 'trunkOpen'),
    defaultVerb: 'open',
    on: {
      lookat: async (ctx) => {
        for (const line of TRUNK_LINES) await kit(ctx, line);
      },
      open: openTrunk,
      use: openTrunk,
      pickup: t("It's VERY heavy. Grandpa's whole life is in it.", 'Die ist SEHR schwer. Opas ganzes Leben ist da drin.'),
    },
  }),
  spot('tin', t('capsule tin', 'Kapseldose'), [1004, 232, 112, 100], TRUNK_SPOT, 'up', {
    visible: (s) => on(s, 'trunkOpen') && !on(s, 'trayOpen'),
    defaultVerb: 'open',
    on: {
      lookat: async (ctx) => {
        for (const line of TIN_LINES) await kit(ctx, line);
      },
      open: openTin,
      use: openTin,
      pickup: openTin,
    },
  }),
  spot('tray', t('capsule tin', 'Kapseldose'), [1004, 232, 112, 100], TRUNK_SPOT, 'up', {
    visible: (s) => on(s, 'trayOpen'),
    on: {
      lookat: async (ctx) =>
        kit(
          ctx,
          on(ctx.state, 'chapter2Done')
            ? t('The SINGING PLANT slot is empty now. Oh dear.', 'Das Fach SINGENDE PFLANZE ist jetzt leer. Oje.')
            : t("Grandpa's capsules. And the SMALL-AGAIN slot is empty!", 'Opas Kapseln. Und das WIEDER-KLEIN-Fach ist leer!')
        ),
      pickup: t("No, thank you! Grandpa's capsules are crazy.", 'Nein, danke! Opas Kapseln sind verrückt.'),
    },
  }),
  spot('mousetracks', t('footprints', 'Fußspuren'), [1070, 334, 200, 30], P(1160, 404), 'up', {
    visible: (s) => on(s, 'trayOpen'),
    on: { lookat: t('Tiny footprints in the dust. Mouse footprints! To the corner.', 'Winzige Fußspuren im Staub. Mausspuren! Bis in die Ecke.') },
  }),
  spot('tree', t('Christmas tree', 'Weihnachtsbaum'), [1118, 106, 78, 226], TREE_SPOT, 'up', {
    visible: lit,
    on: {
      lookat: async (ctx) =>
        kit(
          ctx,
          on(ctx.state, 'ballTaken')
            ? t('The old Christmas tree. Very bald.', 'Der alte Weihnachtsbaum. Ganz schön kahl.')
            : t('The old Christmas tree. One small, round, gold ball is still on it. At the top.', 'Der alte Weihnachtsbaum. Eine kleine, runde, goldene Kugel hängt noch dran. Ganz oben.')
        ),
      pickup: treeTry,
      pull: treeTry,
    },
    onItem: { use: { pointer: treePointer } },
  }),
  spot('sheetc', t('sheet', 'Laken'), [1196, 242, 68, 90], P(1230, 380), 'up', {
    visible: (s) => lit(s) && !on(s, 'pramFound'),
    on: {
      lookat: sheetLook(t('A white sheet. On something round. With a wheel!', 'Ein weißes Laken. Über etwas Rundem. Mit einem Rad!')),
      pull: findPram,
      pickup: findPram,
    },
  }),
  spot('pram', t('pram', 'Kinderwagen'), [1196, 242, 68, 90], P(1230, 380), 'up', {
    visible: (s) => on(s, 'pramFound'),
    on: {
      lookat: t('My old baby pram. With a toy elephant.', 'Mein alter Kinderwagen. Mit einem Spielzeugelefanten.'),
      push: t("Brrrm! … No. I'm too big for prams.", 'Brrrm! … Nein. Für Kinderwagen bin ich zu groß.'),
    },
  }),
  spot('mousetown', t('mouse town', 'Mäusestadt'), [1280, 256, 152, 44], P(1250, 400), 'right', {
    visible: lit,
    on: {
      lookat: t("Matchbox houses. A sock bed. A little table. It's a mouse town!", 'Streichholzschachtel-Häuser. Ein Sockenbett. Ein kleiner Tisch. Das ist eine Mäusestadt!'),
      pickup: t("That's their home. No!", 'Das ist ihr Zuhause. Nein!'),
    },
  }),
  spot('mice', t('mice', 'Mäuse'), [1272, 300, 164, 92], MICE_SPOT, 'right', {
    visible: lit,
    defaultVerb: 'talkto',
    on: {
      lookat: miceLook,
      talkto: async (ctx) => ctx.dialog('mice'),
      pickup: async (ctx) => {
        const s = ctx.state;
        if (on(s, 'capsuleTraded')) return kit(ctx, t("No. It's their game now.", 'Nein. Das ist jetzt ihr Spiel.'));
        if (on(s, 'trayOpen')) return kickAway(ctx);
        await kit(ctx, t("Pick up mice? No. They're playing.", 'Mäuse hochheben? Nein. Sie spielen gerade.'));
      },
    },
    onItem: {
      use: {
        goldball: trade,
        peanuts: t('They sniff the peanut… and kick it back. They want a ball, not food!', 'Sie schnüffeln an der Erdnuss … und kicken sie zurück. Sie wollen einen Ball, kein Essen!'),
        pointer: t('A stick? They want a ball.', 'Ein Stock? Sie wollen einen Ball.'),
        phone: t('A phone for mice? No.', 'Ein Handy für Mäuse? Nein.'),
        fairylights: FOR_LIGHT,
        longlights: FOR_LIGHT,
        smallagain: SMALL_ALREADY,
        peanutcapsule: SMALL_ALREADY,
      },
    },
  }),
  spot('sprout', t('singing plant', 'singende Pflanze'), [762, 232, 60, 142], P(780, 380), 'up', {
    visible: (s) => on(s, 'chapter2Done'),
    on: {
      lookat: t('A singing plant. In our attic!', 'Eine singende Pflanze. Auf unserem Dachboden!'),
      talkto: async (ctx) => ctx.say('sprout', t('La la LAAA!', 'La la LAAA!')),
      pickup: t('No! It sings. And it grows.', 'Nein! Sie singt. Und sie wächst.'),
    },
  }),
  wandaHotspot(),
];

/** A family box (Look, Open and Use, the same reaction). */
function box(id: string, name: string, r: [number, number, number, number], walk: Vec2, look: string, verbs: { open: ScriptOrLine; pickup?: string }): HotspotDef {
  return spot(id, name, r, walk, 'up', {
    defaultVerb: 'open',
    on: { lookat: look, open: verbs.open, use: verbs.open, ...(verbs.pickup ? { pickup: verbs.pickup } : {}) },
  });
}

async function leave(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'chapter2Done')) return kit(ctx, t("That's chapter three. Not now!", 'Das ist Kapitel drei. Nicht jetzt!'));
  // The evening before the sting: not down yet. The click is the player's
  // turn (c2.ts counts it, also where Kit already stands at the hatch and it
  // is over at once), and the sting follows.
  if (evening(ctx.state)) return;
  // Down she goes: the reverse of the rise-in.
  const p = ctx.player.sprite;
  await ctx.tween(p, { x: 300, y: 430, alpha: 0, ease: 'Sine.easeIn' }, 500);
  await ctx.goToRoom('bedroom', 'ladder');
}

async function pullBulb(ctx: ScriptContext): Promise<void> {
  await reach(ctx);
  ctx.sfx('step');
  await kit(ctx, t('Click. Click. … Nothing. The bulb is dead.', 'Klick. Klick. … Nichts. Die Birne ist kaputt.'));
}

async function openDadBox(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'dadBoxSeen')) return kit(ctx, t('No. Once is enough.', 'Nein. Einmal reicht.'));
  await kit(ctx, t(`It says: "DON'T OPEN!" … OK. Just a little bit.`, 'Da steht: „NICHT ÖFFNEN!“ … Na gut. Nur ein bisschen.'));
  await reach(ctx);
  ctx.setFlag('dadBoxSeen');
  await kit(ctx, t(`Gold trousers! And a photo: Dad, sixteen, with a guitar and a helmet with horns. "THE SINGING VIKINGS"!`, 'Eine goldene Hose! Und ein Foto: Papa, sechzehn, mit Gitarre und einem Helm mit Hörnern. „DIE SINGENDEN WIKINGER“!'));
  await kit(ctx, t(`And his school report: "English: four out of ten." Ha! … I close it again. Fast.`, 'Und sein Zeugnis: „Englisch: vier von zehn Punkten.“ Ha! … Ich mache sie wieder zu. Schnell.'));
}

async function findViking(ctx: ScriptContext): Promise<void> {
  await pullSheet(ctx, 'sheeta', 'vikingFound');
  await kit(ctx, t(`Horns… and a helmet! And a sign: "THE SINGING VIKINGS". That's Dad's band!`, 'Hörner … und ein Helm! Und ein Schild: „DIE SINGENDEN WIKINGER“. Das ist Papas Band!'));
  if (evening(ctx.state)) return;
  await ctx.say('wanda', t('Your dad is a Viking?', 'Dein Papa ist ein Wikinger?'));
  await kit(ctx, t('A SINGING Viking. Long, long ago.', 'Ein SINGENDER Wikinger. Vor langer, langer Zeit.'));
}

async function findPram(ctx: ScriptContext): Promise<void> {
  await pullSheet(ctx, 'sheetc', 'pramFound');
  await kit(ctx, t('My old pram! With a toy elephant in it.', 'Mein alter Kinderwagen! Mit einem Spielzeugelefanten drin.'));
  await wanda(ctx, t('Elephants. Always elephants!', 'Elefanten. Immer Elefanten!'));
  await kit(ctx, t('Elephants are my favourite animals.', 'Elefanten sind meine Lieblingstiere.'));
}

/** Pick up / Pull the tree: Number Seven's job until the ball is down. */
async function treeTry(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'ballTaken')) return kit(ctx, t('The old Christmas tree. Very bald.', 'Der alte Weihnachtsbaum. Ganz schön kahl.'));
  await treeTake(ctx);
}

async function treePointer(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'ballTaken')) return kit(ctx, t('The old Christmas tree. Very bald.', 'Der alte Weihnachtsbaum. Ganz schön kahl.'));
  await reach(ctx);
  const o = layer(ctx, 'treeball');
  const x = o.x;
  for (let k = 0; k < 2; k++) {
    await ctx.tween(o, { x: x + 3 }, 70);
    await ctx.tween(o, { x: x - 3 }, 70);
  }
  await ctx.tween(o, { x }, 60);
  await kit(ctx, t('Tap… the tree wobbles. Careful! The ball can break.', 'Tapp … der Baum wackelt. Vorsicht! Die Kugel kann kaputtgehen.'));
}

async function miceLook(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (on(s, 'capsuleTraded')) return kit(ctx, t('They love their new gold ball.', 'Sie lieben ihren neuen goldenen Ball.'));
  if (on(s, 'trayOpen')) return kit(ctx, t("Wait… that isn't a ball. That's the SMALL-AGAIN capsule!", 'Moment … das ist kein Ball. Das ist die WIEDER-KLEIN-Kapsel!'));
  await kit(ctx, t("Mice! They're playing football. With a little blue ball!", 'Mäuse! Sie spielen Fußball. Mit einem kleinen blauen Ball!'));
  if (evening(s)) return;
  await ctx.once('miceWanda', async () => {
    await ctx.say('wanda', t("That's Number Seven's family! One, two, three, four, five, six mice!", 'Das ist die Familie von Nummer Sieben! Eins, zwei, drei, vier, fünf, sechs Mäuse!'));
  });
}

// ---- dialogs ------------------------------------------------------------------------------

const kitReply = (line: string) => async (ctx: ScriptContext) => kit(ctx, line);

const album: DialogDef = {
  id: 'album',
  start: 'root',
  nodes: {
    root: {
      choices: [
        {
          text: t('This is me. And my toy elephant!', 'Das bin ich. Mit meinem Spielzeugelefanten!'),
          script: async (ctx) => {
            await ctx.say('wanda', t('Cute! How old are you there?', 'Süß! Wie alt bist du da?'));
            await kit(ctx, t('One!', 'Eins!'));
          },
        },
        {
          text: t("This is my dad. He's sixteen here.", 'Das ist mein Papa. Hier ist er sechzehn.'),
          script: async (ctx) => {
            await ctx.say('wanda', t('With horns?', 'Mit Hörnern?'));
            await kit(ctx, t('With horns.', 'Mit Hörnern.'));
          },
        },
        {
          text: t('This is my grandpa. And his birthday cake!', 'Das ist mein Opa. Mit seiner Geburtstagstorte!'),
          script: async (ctx) => {
            await ctx.say('wanda', t('Look at the candles: an eight and a zero!', 'Schau dir die Kerzen an: eine Acht und eine Null!'));
            await kit(ctx, t('Eight and zero… Grandpa is eighty!', 'Acht und null … Opa ist achtzig!'));
            ctx.setFlag('knowsAge');
            if (on(ctx.state, 'trunkFound') && !on(ctx.state, 'trunkOpen')) await kit(ctx, t('The number for his box!', 'Die Zahl für seine Kiste!'));
          },
        },
        {
          text: t('This is my mum. And her bus!', 'Das ist meine Mama. Mit ihrem Bus!'),
          script: async (ctx) => ctx.say('wanda', t('Beep beep!', 'Hup hup!')),
        },
        {
          text: t('This is my grandma. Number one!', 'Das ist meine Oma. Nummer eins!'),
          script: async (ctx) => ctx.say('wanda', t('On skates! Of course.', 'Auf Rollschuhen! Na klar.')),
        },
        { text: t('Close the album.', 'Album zumachen.'), say: false, end: true },
      ],
    },
  },
};

const LATER = t('Er… later.', 'Äh … später.');

const lock: DialogDef = {
  id: 'lock',
  start: 'root',
  nodes: {
    root: {
      choices: [
        { text: t('Eight.', 'Acht.'), script: kitReply(t("Click… no. Grandpa isn't eight!", 'Klick … nein. Opa ist doch nicht acht!')) },
        {
          text: t('Eighty.', 'Achtzig.'),
          end: true,
          script: async (ctx) => {
            ctx.sfx('open');
            await kit(ctx, t("Click… CLACK! It's open!", 'Klick … KLACK! Sie ist offen!'));
            ctx.setFlag('trunkOpen');
            await ctx.repaint();
            for (const line of TIN_LINES) await kit(ctx, line);
          },
        },
        { text: t('Eighteen.', 'Achtzehn.'), script: kitReply(t("Click… no. He FEELS eighteen. But he isn't!", 'Klick … nein. Er FÜHLT sich wie achtzehn. Aber er ist es nicht!')) },
        { text: t('Seventy-eight.', 'Achtundsiebzig.'), script: kitReply(t("No. That's Grandma's age! … Don't tell her I know.", 'Nein. Das ist Omas Alter! … Verrat ihr nicht, dass ich das weiß.')) },
        { text: LATER, end: true },
      ],
    },
  },
};

const tinlock: DialogDef = {
  id: 'tinlock',
  start: 'root',
  nodes: {
    root: {
      choices: [
        { text: t('M-U-M.', 'M-U-M. (Mama)'), script: kitReply(t("Click… no. Mum isn't the daughter of Grandpa's son.", 'Klick … nein. Mama ist nicht die Tochter von Opas Sohn.')) },
        {
          text: t('K-I-T.', 'K-I-T. (Kit)'),
          end: true,
          script: async (ctx) => {
            await kit(ctx, t("Grandpa's son is my dad. And the daughter of my dad is… me!", 'Opas Sohn ist mein Papa. Und die Tochter von meinem Papa bin … ich!'));
            ctx.sfx('open');
            await kit(ctx, t("Click! It's open!", 'Klick! Sie ist offen!'));
            ctx.setFlag('trayOpen');
            await ctx.repaint();
            tinOpened = true;
          },
        },
        { text: t('D-A-D.', 'D-A-D. (Papa)'), script: kitReply(t("Click… no. Dad is Grandpa's son. Not his daughter!", 'Klick … nein. Papa ist Opas Sohn. Nicht seine Tochter!')) },
        { text: t('Z-O-O.', 'Z-O-O. (Zoo)'), script: kitReply(t("Click… no. A zoo isn't a daughter!", 'Klick … nein. Ein Zoo ist keine Tochter!')) },
        { text: LATER, end: true },
      ],
    },
  },
};

const pick = (p: FetchPick) => async () => {
  fetchPick = p;
};

const fetchDialog: DialogDef = {
  id: 'fetch',
  start: 'root',
  nodes: {
    root: {
      choices: [
        { text: t('Can you bring the yellow thing, please?', 'Kannst du bitte das gelbe Ding holen?'), end: true, script: pick('duck') },
        { text: t('Can you bring the small, round, gold thing, please?', 'Kannst du bitte das kleine, runde, goldene Ding holen?'), end: true, script: pick('ball') },
        { text: t('Can you bring the round thing, please?', 'Kannst du bitte das runde Ding holen?'), end: true, script: pick('glasses') },
        { text: t('Can you bring the gold thing, please?', 'Kannst du bitte das goldene Ding holen?'), end: true, script: pick('paper') },
        { text: LATER, end: true },
      ],
    },
  },
};

const miceDialog: DialogDef = {
  id: 'mice',
  start: 'root',
  nodes: {
    root: {
      choices: [
        {
          text: t('Hello, mice!', 'Hallo, Mäuse!'),
          script: async (ctx) => {
            await mice(ctx, SQUEAK);
            await wanda(ctx, t('They say hello.', 'Sie sagen Hallo.'));
          },
        },
        {
          text: t('Can I play too?', 'Darf ich mitspielen?'),
          if: (s) => !on(s, 'capsuleTraded'),
          script: async (ctx) => {
            await mice(ctx, t('Squeak squeak!', 'Piep piep!'));
            await wanda(ctx, t(`They say: "You're too big. Sorry!"`, 'Sie sagen: „Du bist zu groß. Tut uns leid!“'));
            await kit(ctx, t('Too big? Me? Today EVERYBODY is too big!', 'Zu groß? Ich? Heute ist JEDER zu groß!'));
          },
        },
        {
          text: t('Can I have your ball, please?', 'Kann ich bitte euren Ball haben?'),
          if: (s) => on(s, 'trayOpen') && !on(s, 'capsuleTraded'),
          script: async (ctx) => {
            await mice(ctx, t('Squeak squeak!', 'Piep piep!'));
            await wanda(ctx, t(`They say: "No. It's our only ball."`, 'Sie sagen: „Nein. Das ist unser einziger Ball.“'));
            await kit(ctx, t('Their only ball… They need a new ball!', 'Ihr einziger Ball … Sie brauchen einen neuen Ball!'));
            await easy(ctx, EASY.A4);
          },
        },
        {
          text: t('Is that a capsule?', 'Ist das eine Kapsel?'),
          if: (s) => on(s, 'trayOpen') && !on(s, 'capsuleTraded'),
          script: async (ctx) => {
            await mice(ctx, t('Squeak?', 'Piep?'));
            await wanda(ctx, t(`They don't know the word "capsule".`, 'Das Wort „Kapsel“ kennen sie nicht.'));
          },
        },
        {
          text: t('Do you like your new ball?', 'Gefällt euch euer neuer Ball?'),
          if: (s) => on(s, 'capsuleTraded'),
          script: async (ctx) => {
            await mice(ctx, t('SQUEAK!', 'PIEP!'));
            await wanda(ctx, t("That's a big yes.", 'Das ist ein großes Ja.'));
          },
        },
        {
          text: t('Bye!', 'Tschüss!'),
          end: true,
          script: async (ctx) => mice(ctx, SQUEAK),
        },
      ],
    },
  },
};

// ---- the room -----------------------------------------------------------------------------

const room: RoomDef = {
  id: 'attic',
  name: t('the attic', 'der Dachboden'),
  size: { w: A.AT.w, h: A.AT.h },
  layers: LAYERS,
  walkArea: (s) =>
    lit(s)
      ? [P(40, 380), P(200, 366), P(1262, 366), P(1262, 442), P(40, 442)]
      : [P(40, 380), P(200, 366), P(790, 366), P(790, 442), P(40, 442)],
  holes: [[P(212, 370), P(302, 370), P(302, 418), P(212, 418)]],
  scaling: { yTop: 366, scaleTop: 1.0, yBottom: 442, scaleBottom: 1.1 },
  music: 'attic',
  actors: withC2Actors([
    { id: 'micevoice', x: MICE_VOICE.x, y: MICE_VOICE.y },
    { id: 'sprout', x: SPROUT_VOICE.x, y: SPROUT_VOICE.y },
    { id: 'echovoice', x: AWAY.x, y: AWAY.y },
  ]),
  assets: withC2Casts({
    svgImages: [...A.MICE_FRAMES, ...A.MICEGOLD_FRAMES, ...A.SPROUT_FRAMES],
    anims: [
      { key: 'attic-miceball', textures: A.MICE_FRAMES.map((f) => f.key), frameRate: 8 },
      { key: 'attic-micegold', textures: A.MICEGOLD_FRAMES.map((f) => f.key), frameRate: 8 },
      { key: 'attic-sprout', textures: A.SPROUT_FRAMES.map((f) => f.key), frameRate: 3 },
    ],
  }),
  entries: { hatch: { x: HATCH_SPOT.x, y: HATCH_SPOT.y, facing: 'right' } },
  hotspots: HOTSPOTS,
  regions: [
    {
      // Only the last strip before the dark (its walk area ends at x 790):
      // a floor click into the dark walks Kit in here, while the stand spots
      // at x 780 of the dark half's hotspots stay outside — a region Kit
      // walks into stops her walk, and with it any pending interaction.
      id: 'darkedge',
      rect: { x: 784, y: 366, w: 16, h: 76 },
      active: dark,
      onEnter: async (ctx) => {
        if (darkSaid) return;
        darkSaid = true;
        await kit(ctx, t("It's too dark over there. I can't see the floor!", 'Da drüben ist es zu dunkel. Ich sehe den Boden nicht!'));
        await easy(ctx, EASY.A1_LIGHTS);
      },
    },
  ],
  onExit: async () => dropTurn(),
  async onEnter(ctx) {
    // Turns aren't saved: the evening's comes again after its card.
    dropTurn();
    darkSaid = false;
    eveningShown = false;
    tinOpened = false;
    fetchPick = null;
    // Staging pivots: the horse rocks on its rockers, the eyes blink round
    // their middles.
    ctx.layerObj('horse')
      .setOrigin((A.AT.horse.x - A.HORSE_BOX.x) / A.HORSE_BOX.w, (A.AT.horse.y - A.HORSE_BOX.y) / A.HORSE_BOX.h)
      .setPosition(A.AT.horse.x, A.AT.horse.y);
    A.EYES.forEach(([x, y], i) => ctx.layerObj(`eyes${i}`).setOrigin(0.5).setPosition(x, y));
    // Dad, from below by the hatch (the high note's "Bless you!", the sting).
    ctx.place('dadvoice', DAD_VOICE.x, DAD_VOICE.y);
    placeWanda(ctx, 'hatch');
    // Kit rises in out of the hatch (not after loading a save elsewhere).
    if (Math.hypot(ctx.player.x - HATCH_SPOT.x, ctx.player.y - HATCH_SPOT.y) < 4) {
      ctx.place('player', 300, 430, 'right');
      const p = ctx.player.sprite;
      p.setAlpha(0);
      await ctx.tween(p, { x: HATCH_SPOT.x, y: HATCH_SPOT.y, alpha: 1, ease: 'Sine.easeOut' }, 600);
      p.setAlpha(1);
    }
    if (evening(ctx.state)) return; // the card and the sting starters take over (or just the evening room)
    await ctx.once('c2Attic', firstEntry);
  },
  ambients: [
    {
      // Dust specks drift in the sunbeam.
      every: [50, 200],
      run: async (ctx) => {
        const o = ctx.layerObj('specks');
        await ctx.tween(o, { x: 6, y: -10, alpha: 0.5, ease: 'Sine.easeInOut' }, 4200, NOSKIP);
        await ctx.tween(o, { x: 0, y: 0, alpha: 0.9, ease: 'Sine.easeInOut' }, 4200, NOSKIP);
      },
    },
    {
      // The drip from the damp spot into the bucket.
      every: [2500, 3500],
      run: async (ctx) => {
        if (ctx.busy && evening(ctx.state)) return; // the sting drops its own
        const o = ctx.layerObj('drop');
        o.setPosition(A.AT.drip.x - A.DROP_SIZE.w / 2, A.AT.drip.y).setAlpha(0);
        await ctx.tween(o, { alpha: 1 }, 400, NOSKIP);
        await ctx.tween(o, { y: A.AT.drip.to - A.DROP_SIZE.h, ease: 'Quad.easeIn' }, 520, NOSKIP);
        o.setAlpha(0);
      },
    },
    {
      // A pair or two of eyes blink in the dark; the matchbox door glows.
      every: [1800, 3600],
      run: async (ctx) => {
        if (lit(ctx.state)) return;
        const a = Math.floor(Math.random() * A.EYES.length);
        const ids = Math.random() < 0.4 ? [a, (a + 3) % A.EYES.length] : [a];
        await blink(ctx, ids, NOSKIP);
        if (Math.random() < 0.3) {
          const d = ctx.layerObj('doorglow');
          await ctx.tween(d, { alpha: 1 }, 400, NOSKIP);
          await ctx.tween(d, { alpha: 0.75 }, 600, NOSKIP);
        }
      },
    },
    {
      // Three or four bulbs of the fairy lights twinkle.
      every: [900, 1800],
      run: async (ctx) => {
        if (!lit(ctx.state)) return;
        const n = A.TWINKLES.length;
        const start = Math.floor(Math.random() * n);
        const ids = [0, 2, 4, 5].slice(0, 3 + Math.floor(Math.random() * 2)).map((k) => (start + k) % n);
        await Promise.all(
          ids.map(async (i, k) => {
            const o = ctx.layerObj(`twinkle${i}`);
            await ctx.wait(k * 160);
            await ctx.tween(o, { alpha: 1 }, 260, NOSKIP);
            await ctx.tween(o, { alpha: 0 }, 520, NOSKIP);
          })
        );
      },
    },
    {
      // From the end of the chapter, the singing plant sings.
      every: [12000, 18000],
      run: async (ctx) => {
        if (ctx.busy || !on(ctx.state, 'chapter2Done')) return;
        await ctx.say('sprout', t('La la la!', 'La la la!'));
      },
    },
    {
      // The evening's starters (spec §6.1), each a cutscene of its own: the
      // card right after the finale's, the sting after the player's turn.
      every: [200, 200],
      run: async (ctx) => {
        if (!on(ctx.state, 'peanutSmall') || on(ctx.state, 'chapter2Done')) return;
        if (!eveningShown) {
          if (!ctx.busy) await ctx.cutscene((c) => eveningCard(c));
        } else if (turnTaken(ctx, STING_TURN)) {
          await ctx.cutscene((c) => sting(c));
        }
      },
    },
  ],
};

// ---- items (spec §3) ------------------------------------------------------------------------

/** C (spec §4.2): the capsule into a peanut, either way round. */
async function capsuleIntoPeanut(ctx: ScriptContext): Promise<void> {
  await kit(
    ctx,
    t(
      'His favourite food? Peanuts, of course! … One peanut, open… capsule in… closed. And a red X!',
      'Sein Lieblingsessen? Erdnüsse, natürlich! … Eine Erdnuss auf … Kapsel rein … zu. Und ein rotes X!'
    )
  );
  ctx.removeItem('smallagain');
  ctx.addItem('peanutcapsule');
  ctx.setFlag('capsuleReady');
}

const KNOT_USE = t('I pull here… and the knot gets bigger. I need more hands.', 'Ich ziehe hier … und der Knoten wird größer. Ich brauche mehr Hände.');

const ITEMS: Record<string, ItemDef> = {
  fairylights: {
    id: 'fairylights',
    name: t('fairy lights', 'Lichterkette'),
    icon: 'icon-fairylights',
    lookAt: async (ctx) => {
      await kit(ctx, t('Fairy lights. One big knot!', 'Eine Lichterkette. Ein einziger großer Knoten!'));
      await easy(ctx, EASY.A1_KNOT);
    },
    use: async (ctx) => {
      await kit(ctx, KNOT_USE);
      await easy(ctx, EASY.A1_KNOT);
    },
  },
  longlights: {
    id: 'longlights',
    name: t('long fairy lights', 'lange Lichterkette'),
    icon: 'icon-longlights',
    lookAt: async (ctx) => {
      await kit(ctx, t('Long fairy lights. No knots. Thank you, Number Seven!', 'Eine lange Lichterkette. Keine Knoten. Danke, Nummer Sieben!'));
      await easy(ctx, EASY.A1_SOCKET);
    },
  },
  goldball: {
    id: 'goldball',
    name: t('gold ball', 'goldene Kugel'),
    icon: 'icon-goldball',
    lookAt: t('A small gold Christmas ball. Small, round and gold.', 'Eine kleine goldene Weihnachtskugel. Klein, rund und golden.'),
  },
  smallagain: {
    id: 'smallagain',
    name: t('SMALL-AGAIN capsule', 'WIEDER-KLEIN-Kapsel'),
    icon: 'icon-smallagain',
    lookAt: async (ctx) => {
      for (const line of CARD) await kit(ctx, line);
      await easy(ctx, EASY.C);
    },
    use: t("Me? I'm small already!", 'Ich? Ich bin schon klein!'),
    combine: { peanuts: capsuleIntoPeanut },
  },
  peanutcapsule: {
    id: 'peanutcapsule',
    name: t('capsule peanut', 'Kapsel-Erdnuss'),
    icon: 'icon-peanutcapsule',
    lookAt: t("A peanut with the capsule in it. With a red X. Don't eat it, Kit!", 'Eine Erdnuss mit der Kapsel drin. Mit einem roten X. Nicht aufessen, Kit!'),
    use: t("Eat it? Me? No! It's for Peanut.", 'Selbst essen? Ich? Nein! Die ist für Peanut.'),
  },
};

// ---- the module -----------------------------------------------------------------------------

const EVENING = { ...C2_CANAL, canalSeen: true, capsuleReady: true, clubCalled: true, clubHere: true, twiggWants: true, boatMoved: true, twiggDown: true, peanutOut: true, peanutSmall: true };
const TRUNK_OPEN = { ...C2_LIT, knowsAge: true, trunkFound: true, trunkOpen: true };

export const ATTIC: RoomModule = {
  room,
  items: ITEMS,
  dialogs: { album, lock, tinlock, fetch: fetchDialog, mice: miceDialog },
  icons: A.ATTIC_ICONS,
  devScenes: [
    devScene('c2-attic', 'Ch2 · attic, dark', 'attic', 'hatch', { ...C2_HOUSE, 'once:c2Attic': false }, I2),
    devScene('c2-attic-knot', 'Ch2 · tangled fairy lights', 'attic', 'hatch', { ...C2_HOUSE, lightsTaken: true }, [...I2, 'fairylights']),
    devScene('c2-attic-lit', 'Ch2 · lights on', 'attic', 'hatch', { ...C2_LIT, 'once:wordSheet': false }, I2),
    devScene('c2-attic-ghosts', 'Ch2 · sheets off, age unknown', 'attic', 'hatch', { ...C2_LIT, vikingFound: true, trunkFound: true, pramFound: true }, I2),
    devScene('c2-attic-trunk', 'Ch2 · trunk open, tin locked', 'attic', 'hatch', TRUNK_OPEN, I2),
    devScene('c2-attic-tray', 'Ch2 · capsule slot empty, mice playing', 'attic', 'hatch', { ...TRUNK_OPEN, trayOpen: true }, I2),
    devScene('c2-attic-ball', 'Ch2 · gold ball in hand', 'attic', 'hatch', { ...TRUNK_OPEN, trayOpen: true, ballTaken: true }, [...I2, 'goldball']),
    devScene('c2-evening', 'Ch2 · that evening (the sting)', 'attic', 'hatch', EVENING, IEND),
    devScene('c2-end', 'Ch2 · to be continued', 'attic', 'hatch', { ...EVENING, chapter2Done: true }, IEND),
  ],
};
