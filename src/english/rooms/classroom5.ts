import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { type AmbientDef, type DialogDef, type HotspotDef, Layer, type LayerDef, type Rect, type Script, type Vec2 } from '../../engine/types';
import { KIT_REACH_HAND } from '../art/cast/kit';
import {
  BOBBING, BUBBLES, CHEER_BOX, CHEER_FRONT_BOX, CL, CLOCK9_BOX, HEAD_BOX, MUG_BOX, PIGEON, bobbingHead, bubbles, classCheers, classroomBg, clock9, dust, frontChairs, frontCheers, frontPupil,
  kitDesk, local, mug, paperBall, pigeon, rows, sunbeams, tankWater, wandaDesk,
} from '../art/classroom';
import {
  BIGTICKET_BOX, BOARD5_BOX, CHALK_BOX, CLAP, CLOUD, DESKNUT_BOX, DRAWER_BOX, FAR_BOX, PENHAND, POINTER5_BOX, PUDDLE5_BOX, RUBBERS_BOX, RULE8_BOX, SPLASH5_BOX, SUMS, SUM_BOX, VINES5C_BOX,
  bigTicket, boardMonday, boardTuesday, chalkBox, chalkCloud, clap, classVines, deskNut, drawer, farBigBen, penHand, pointer5, puddle5, rubbersOnLedge, rule8, splash5, sum,
} from '../art/classroom5';
import { giveTurn } from '../c2';
import { type C5Table, C5_EXTRAS, C5_FLOWER_SPOTS, C5_LINES, C5_PARK, KIT, PEANUT, TWIGG, c5AskHelper, c5Go, c5Hooks, c5Party, easy5, hasActor, holds, idle, mindOf, move5, say5, swap, voiceAt, wrong5 } from '../c5';
import { t } from '../lang';
import { handLayer, hangingFlower, holdAt, hop } from './flower5';
import { TOOT5, inTurn, plays, skips, strictSays, tootSays, verbs } from './play5';

/**
 * Chapter 5 in the classroom (chapter5-spec.md B1–B4, H1): Mrs Twigg's body
 * splashes in the fish tank, Mrs Twigg herself writes with a trunk, the
 * drawer wants four numbers, the sleeping flower wants chalk dust — and on
 * the next Monday there is a new rule. `classroom.ts` wires this in; the
 * class sits at its desks as in chapter 1.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (s: GameState, k: string): boolean => !!s.getFlag(k);
const box = (b: Rect): Rect => ({ x: b.x, y: b.y, w: b.w, h: b.h });
const own = (b: Rect, art: string): string => local(b.x, b.y, art);

const monday = (s: GameState): boolean => on(s, 'c5Goodbye');
const trip = (s: GameState): boolean => !monday(s);
const pointerHere = (s: GameState): boolean => trip(s) && !s.party.some((id) => holds(s, 'pointer5', id) || holds(s, 'cheesepointer', id));

/** The door's inside, Kit's spot by the drawer, where the class's voice comes from (over the back row). */
const DRAWER_SPOT = P(358, 424);
const CLASS = P(560, 370);
/** Kit under the flower, on tiptoe. */
const DUST_SPOT = P(334, 398);
/** Peanut's way up to the board: the floor, the desk, the exercise books, the ledge. */
const UP = [P(232, 330), P(258, 288), P(420, 232)];
const CLOUD_AT = P(DUST_SPOT.x + 24 - CLOUD.w / 2, 334 - CLOUD.h);
const RULE_SPOT = P(352, 428);
/** Then she makes room for Kit, who comes in and reads (their lines don't cover a face). */
const AFTER_RULE = C5_EXTRAS.classroom;

const flower = hangingFlower({
  size: 'wall',
  at: P(340, 108),
  depth: 70,
  stem: 190,
  swing: 10,
  awake: () => false,
  visible: trip,
  dust: P(410, 320),
  dustScale: 1.6,
  letters: P(400, 66),
});

/** The next Monday's card is still to come (H1: black until the room's hook has shown it). */
let cardDue = true;

// ---- layers ------------------------------------------------------------------------------------

const B = Layer.BEHIND;
const desk = (id: string, depth: number, b: Rect, art: string): LayerDef => ({ id, depth, ...box(b), svg: own(b, art) });
const KITDESK = { x: CL.kitDesk - 44, y: 350, w: 88, h: 62 };
const FRONT = { x: CL.otherDesk - 44, y: 300, w: 88, h: 116 };
const WANDADESK = { x: CL.wandaDesk - 44, y: 350, w: 88, h: 62 };
const CHAIRS = { x: CL.kitDesk - 40, y: 370, w: CL.wandaDesk - CL.kitDesk + 70, h: 46 };

export const classroom5Layers = (): LayerDef[] => [
  { id: 'bg', depth: B, svg: classroomBg() },
  { id: 'farben5', depth: B, ...box(FAR_BOX), svg: own(FAR_BOX, farBigBen()), visible: trip },
  { id: 'clock9', depth: B, ...box(CLOCK9_BOX), svg: clock9() },
  { id: 'board5', depth: B, ...box(BOARD5_BOX), svg: (s) => own(BOARD5_BOX, monday(s) ? boardMonday() : boardTuesday()) },
  ...SUMS.map((_, k): LayerDef => ({ id: `sum5${k}`, depth: B, ...box(SUM_BOX(k)), svg: own(SUM_BOX(k), sum(k)), visible: (s) => on(s, 'c5Board') && trip(s) })),
  ...[0, 1].map((k): LayerDef => ({ id: `rule8${k}`, depth: B, ...box(RULE8_BOX), svg: own(RULE8_BOX, rule8(k)), visible: monday })),
  { id: 'chalk5', depth: B, ...box(CHALK_BOX), svg: own(CHALK_BOX, chalkBox()) },
  { id: 'rubbers5', depth: B, ...box(RUBBERS_BOX), svg: own(RUBBERS_BOX, rubbersOnLedge()) },
  { id: 'drawer5', depth: B, ...box(DRAWER_BOX), svg: (s) => own(DRAWER_BOX, drawer(monday(s) ? 'photo' : on(s, 'c5Drawer') ? 'empty' : 'locked')) },
  // While somebody turns the wheels.
  ...['1234', '0000', '7777'].map((n): LayerDef => ({ id: `wheels5${n}`, depth: B, ...box(DRAWER_BOX), svg: own(DRAWER_BOX, drawer('locked', n)), alpha: 0 })),
  { id: 'pointer5', depth: B, ...box(POINTER5_BOX), svg: own(POINTER5_BOX, pointer5()), visible: pointerHere },
  { id: 'draweropen5', depth: B, ...box(DRAWER_BOX), svg: own(DRAWER_BOX, drawer('open')), alpha: 0 },
  { id: 'desknut5', depth: B, ...box(DESKNUT_BOX), svg: own(DESKNUT_BOX, deskNut()), visible: monday },
  { id: 'tankwater', depth: B, ...box(CL.tank), svg: tankWater() },
  { id: 'bubbles', depth: B, ...box(BUBBLES), svg: bubbles(), alpha: 0 },
  { id: 'mug', depth: B, ...box(MUG_BOX), svg: mug(false) },
  { id: 'pigeon', depth: B, ...box(PIGEON), svg: pigeon(), alpha: 0 },
  { id: 'vines5', depth: B, ...box(VINES5C_BOX), svg: classVines(), visible: trip },
  { id: 'puddle5', depth: B, ...box(PUDDLE5_BOX), svg: own(PUDDLE5_BOX, puddle5()), visible: trip },
  // The class at its desks, as in chapter 1.
  { id: 'rows', depth: B, svg: rows() },
  ...BOBBING.map((b): LayerDef => ({ id: b.id, depth: B, ...HEAD_BOX(b), svg: bobbingHead(b) })),
  ...[0, 1].map((f): LayerDef => ({ id: `cheer5${f}`, depth: B, ...box(CHEER_BOX), svg: own(CHEER_BOX, classCheers(f)), alpha: 0 })),
  { id: 'paperball', depth: B, x: 0, y: 0, w: 16, h: 16, svg: paperBall(), alpha: 0 },
  desk('kitdesk', 365, KITDESK, kitDesk()),
  desk('frontpupil', 410, FRONT, frontPupil()),
  ...[0, 1].map((f): LayerDef => ({ id: `cheerf5${f}`, depth: 410.1, ...box(CHEER_FRONT_BOX), svg: own(CHEER_FRONT_BOX, frontCheers(f)), alpha: 0 })),
  desk('wandadesk', 410, WANDADESK, wandaDesk()),
  desk('frontchairs', 410, CHAIRS, frontChairs()),
  ...flower.layers,
  ...[0, 1].map((f): LayerDef => ({ id: `splash5${f}`, depth: 398, ...box(SPLASH5_BOX), svg: own(SPLASH5_BOX, splash5(f)), alpha: 0 })),
  // Staging, alpha 0 until a scene shows it.
  ...[0, 1].map((f) => handLayer(`clap5${f}`, CLAP.w, CLAP.h, clap(f))),
  ...[0, 1, 2].map((f): LayerDef => ({ id: `cloud5${f}`, depth: 392, ...CLOUD_AT, w: CLOUD.w, h: CLOUD.h, svg: chalkCloud(f), alpha: 0 })),
  ...[0, 1, 2, 3, 4].map((k): LayerDef => ({ id: `bigticket5${k}`, depth: 447, ...box(BIGTICKET_BOX), svg: bigTicket(k), alpha: 0 })),
  { id: 'penhand5', depth: 448, x: 0, y: 0, w: PENHAND.w, h: PENHAND.h, svg: penHand(), alpha: 0 },
  { id: 'sun', depth: Layer.FRONT, svg: sunbeams(), alpha: 0.2 },
  { id: 'dust', depth: Layer.FRONT, svg: dust(), alpha: 0.5 },
  { id: 'light', depth: Layer.FRONT, svg: `<rect width="${CL.w}" height="${CL.h}" fill="#fff0c0"/>`, alpha: 0.05 },
  { id: 'night5', depth: Layer.FRONT, svg: `<rect width="${CL.w}" height="${CL.h}" fill="#000000"/>`, visible: (s) => monday(s) && !on(s, 'chapter5Done') && cardDue },
];

// ---- staging --------------------------------------------------------------------------------------

const classSays = (ctx: ScriptContext, line: string): Promise<void> => voiceAt(ctx, 'classvoice', CLASS, line);

/** While true, the class has its arms in the air (an ambient waves them). */
let cheering = false;
/** The class shouts `line`, arms up. */
async function classShouts(ctx: ScriptContext, line: string): Promise<void> {
  cheering = true;
  try {
    await classSays(ctx, line);
  } finally {
    cheering = false;
  }
}

/** The wheels turn to `n`, click by click, and stay there until the finally of the scene. */
const WHEELS = ['1234', '0000', '7777'];
const showWheels = (ctx: ScriptContext, n: string | null): void => {
  for (const w of WHEELS) ctx.layerObj(`wheels5${w}`).setAlpha(w === n ? 1 : 0);
};

/** While true, water flies out of the tank. */
let splashing = false;
async function splashes(ctx: ScriptContext, ms: number): Promise<void> {
  splashing = true;
  ctx.face(TWIGG, 'right');
  try {
    await ctx.animate(TWIGG, 'tootface', ms);
  } finally {
    splashing = false;
  }
}

const TICKETS = [0, 1, 2, 3, 4];
const showTicket = (ctx: ScriptContext, k: number | null): void => {
  for (const i of TICKETS) ctx.layerObj(`bigticket5${i}`).setAlpha(i === k ? 1 : 0);
  if (k === null) ctx.layerObj('penhand5').setAlpha(0);
};
/** The pen draws along `pts` (in the ticket's own frame). */
async function draws(ctx: ScriptContext, pts: Vec2[], ms: number): Promise<void> {
  const pen = ctx.layerObj('penhand5');
  const at = (p: Vec2) => ({ x: BIGTICKET_BOX.x + p.x - PENHAND.tip.x, y: BIGTICKET_BOX.y + p.y - PENHAND.tip.y });
  pen.setPosition(at(pts[0]).x, at(pts[0]).y).setAlpha(1);
  for (const p of pts.slice(1)) await ctx.tween(pen, { ...at(p), ease: 'Sine.easeInOut' }, ms / (pts.length - 1));
}

const noClap = (ctx: ScriptContext): void => {
  for (const id of ['clap50', 'clap51', 'cloud50', 'cloud51', 'cloud52']) ctx.layerObj(id).setAlpha(0);
  ctx.layerObj('rubbers5').setAlpha(1);
};

function reset(ctx: ScriptContext): void {
  splashing = false;
  cheering = false;
  showWheels(ctx, null);
  flower.reset(ctx);
  noClap(ctx);
  showTicket(ctx, null);
}

c5Hooks.sneeze.classroom = async (ctx) => {
  await flower.sneeze(ctx);
  noClap(ctx);
  ctx.animate(KIT, null);
};

// ---- B1: where is the ticket? ------------------------------------------------------------------------

c5Hooks.enter.classroom = async (ctx, via) => {
  reset(ctx);
  mondays = 0;
  actsBefore = ctx.playerActs;
  // (Also when the tab was closed in the middle of it: the save is from the door.)
  if (monday(ctx.state)) return ruleEight(ctx, (await ctx.once('c5RuleEight')) || !!via);
  cardDue = true;
  await ctx.once('c5Class', arrival);
};
c5Hooks.exit.classroom = () => {
  splashing = false;
  cheering = false;
  cardDue = true;
};

async function arrival(ctx: ScriptContext): Promise<void> {
  ctx.face(TWIGG, 'right');
  splashing = true;
  void ctx.animate(TWIGG, 'tootface', { talk: 'tootface' });
  await ctx.roomShown();
  const kit = ctx.walkTo(KIT, DRAWER_SPOT.x, DRAWER_SPOT.y);
  await ctx.wait(900);
  await classShouts(ctx, t('Good morning, Mrs Twigg!', 'Guten Morgen, Frau Twigg!'));
  ctx.sfx('toot');
  await say5(ctx, TWIGG, TOOT5);
  await classShouts(ctx, t("She's GREAT today!", 'Sie ist heute TOLL!'));
  splashing = false;
  ctx.animate(TWIGG, null);
  await kit;
  ctx.face(KIT, 'left');
  await strictSays(ctx, t('Toot! (My class! My desk! My TICKET is in there!)', 'Töröö! (Meine Klasse! Mein Pult! Da drin ist meine EINTRITTSKARTE!)'));
  ctx.sfx('deny');
  await ctx.wait(400);
  await say5(ctx, KIT, t("It's locked. Four numbers. Only Mrs Twigg knows them.", 'Es ist abgeschlossen. Vier Zahlen. Nur Frau Twigg kennt sie.'));
  await say5(ctx, 'wanda', t("And Mrs Twigg can't talk. She can only toot.", 'Und Frau Twigg kann nicht reden. Sie kann nur tröten.'));
}

// ---- B2: chalk and trunk --------------------------------------------------------------------------------

const writes: Script = async (ctx) => {
  if (on(ctx.state, 'c5Board')) return strictSays(ctx, t('Toot! (It is all on the board. Now YOU work!)', 'Töröö! (Es steht alles an der Tafel. Jetzt arbeitest DU!)'));
  await ctx.cutscene(async (c) => {
    const sums = SUMS.map((_, k) => c.layerObj(`sum5${k}`).setAlpha(0));
    c.setFlag('c5Board');
    try {
      await c.repaint();
      const a = c.actor(PEANUT);
      await c.walkTo(PEANUT, 236, 434);
      await hop(c, PEANUT, UP[0], 30, 420);
      await hop(c, PEANUT, UP[1], 22, 320);
      await hop(c, PEANUT, P(300, 232), 24, 380);
      for (const k of [0, 1, 3, 2]) {
        const from = SUMS[k].x + (k === 2 ? 46 : -2);
        const to = SUMS[k].x + (k === 2 ? -2 : 46);
        c.face(PEANUT, from < a.x ? 'left' : 'right');
        void c.animate(PEANUT, 'walk');
        await c.tween(a.sprite, { x: from }, k === 0 ? 480 : 260);
        c.face(PEANUT, 'up');
        void c.animate(PEANUT, 'chalk');
        c.sfx('step');
        await Promise.all([c.tween(a.sprite, { x: to, ease: 'Linear' }, 620), c.tween(sums[k], { alpha: 1 }, 620)]);
      }
      c.animate(PEANUT, null);
      c.face(PEANUT, 'left');
      void c.animate(PEANUT, 'walk');
      await c.tween(a.sprite, { x: 300 }, 420);
      c.animate(PEANUT, null);
      await hop(c, PEANUT, UP[0], 26, 460);
    } finally {
      sums.forEach((o) => o.active && o.setAlpha(1));
      if (hasActor(c, PEANUT)) {
        c.animate(PEANUT, null);
        c.actor(PEANUT).setPosition(UP[0].x, UP[0].y);
      }
    }
    await hop(c, PEANUT, P(236, 434), 20, 380);
    await move5(c, PEANUT, C5_PARK.classroom.peanut!, 'right');
    await strictSays(c, t('Toot! (Do the exercise, Kit!)', 'Töröö! (Mach die Aufgabe, Kit!)'));
    await say5(c, 'wanda', t("She's an elephant. And she STILL gives us homework!", 'Sie ist ein Elefant. Und sie gibt uns IMMER NOCH Hausaufgaben!'));
  });
};

// ---- B3: seven, seven, seven, seven -----------------------------------------------------------------------

let picked = '';
const code = (n: string): DialogDef['nodes'][string]['choices'][number] => ({
  text: t(n, n),
  say: false,
  end: true,
  script: async () => {
    picked = n;
  },
});
export const CLASSROOM5_DIALOGS: Record<string, DialogDef> = {
  drawer5: {
    id: 'drawer5',
    start: 'start',
    nodes: {
      start: {
        choices: [code('1-2-3-4'), code('0-0-0-0'), { ...code('7-7-7-7'), if: (s) => on(s, 'c5Board') }, { text: t('Leave it.', 'Lass es.'), say: false, end: true }],
      },
    },
  },
};

const tryDrawer: Script = async (ctx) => {
  const s = ctx.state;
  if (monday(s)) return say5(ctx, KIT, t("It's open. There's a photo of Peanut in it.", 'Sie ist offen. Da ist ein Foto von Peanut drin.'));
  if (on(s, 'c5Drawer')) return say5(ctx, KIT, t("Empty. I've got the ticket.", 'Leer. Ich habe die Eintrittskarte.'));
  picked = '';
  await ctx.dialog('drawer5');
  if (picked === '7-7-7-7') return ctx.cutscene(drawerOpens);
  if (!picked) return;
  showWheels(ctx, picked.replaceAll('-', ''));
  for (let k = 0; k < 4; k++) {
    ctx.sfx('step');
    await ctx.wait(140);
  }
  ctx.sfx('deny');
  await wrong5(picked === '1-2-3-4' ? t('Click. No. That is too easy for Mrs Twigg.', 'Klick. Nein. Das ist zu leicht für Frau Twigg.') : t('Click. No. Zero is what I get in her tests.', 'Klick. Nein. Null, das kriege ich in ihren Tests.'), 2)(ctx);
  showWheels(ctx, null);
};

async function drawerOpens(ctx: ScriptContext): Promise<void> {
  const open = ctx.layerObj('draweropen5');
  ctx.setFlag('c5Drawer');
  c5Party(ctx);
  try {
    showWheels(ctx, '7777');
    for (let k = 0; k < 4; k++) {
      ctx.sfx('step');
      await ctx.wait(170);
    }
    ctx.sfx('open');
    showWheels(ctx, null);
    open.setAlpha(1);
    await ctx.repaint();
    ctx.face(KIT, 'right');
    await say5(ctx, KIT, t("Seven, seven, seven, seven! It's open!", 'Sieben, sieben, sieben, sieben! Es ist offen!'));
    open.setAlpha(0);
    ctx.sfx('pickup');
    showTicket(ctx, 0);
    await say5(ctx, KIT, t('"BIG BEN. One class. The teacher signs here."', '„BIG BEN. Eine Klasse. Die Lehrerin unterschreibt hier.“'));
    // (Only now: Kit's line would cover her face.)
    await move5(ctx, TWIGG, P(448, 430), 'left', { pose: 'skip' });
    // Peanut takes the pen in her hand.
    await draws(ctx, [P(158, 98), P(162, 124), P(180, 136)], 700);
    showTicket(ctx, 1);
    ctx.layerObj('penhand5').setAlpha(1);
    await draws(ctx, [P(180, 136), P(204, 116), P(200, 90), P(164, 86), P(206, 92)], 1100);
    showTicket(ctx, 2);
    ctx.sfx('toot');
    await ctx.wait(500);
    await say5(ctx, KIT, t("That's a foot.", 'Das ist ein Fuß.'));
    await strictSays(ctx, t("Toot! (I know my name! But I haven't got a HAND!)", 'Töröö! (Ich kenne meinen Namen! Aber ich habe keine HAND!)'));
  } finally {
    if (open.active) {
      open.setAlpha(0);
      showWheels(ctx, null);
      showTicket(ctx, null);
    }
  }
}

// ---- B4: chalk dust ----------------------------------------------------------------------------------------

const chalkDust: Script = async (ctx) => {
  const s = ctx.state;
  if (monday(s)) return say5(ctx, KIT, t('No dust today. Nobody sneezes any more.', 'Heute kein Staub. Es niest keiner mehr.'));
  if (on(s, 'c5Signed')) return say5(ctx, KIT, t('No more dust! Mrs Twigg has got her hands back.', 'Kein Staub mehr! Frau Twigg hat ihre Hände wieder.'));
  if (!on(s, 'c5Drawer')) {
    await ctx.cutscene(async (c) => {
      await move5(c, PEANUT, P(276, 430), 'right');
      await strictSays(c, t('Toot! (Kit Plum! First the ticket! Then the dust!)', 'Töröö! (Kit Plum! Erst die Eintrittskarte! Dann der Staub!)'));
    });
    return easy5(ctx);
  }
  await ctx.cutscene(dustScene);
};

async function dustScene(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c5Signed');
  const [a, b] = C5_FLOWER_SPOTS.classroom;
  try {
    await Promise.all([ctx.walkTo(KIT, DUST_SPOT.x, DUST_SPOT.y), move5(ctx, TWIGG, a, 'left'), move5(ctx, PEANUT, b, 'right')]);
    ctx.face(KIT, 'right');
    ctx.layerObj('rubbers5').setAlpha(0);
    void ctx.animate(KIT, 'reach');
    const k = ctx.player.sprite.scaleY;
    const hand = P(ctx.player.x + KIT_REACH_HAND.side[0] * k, ctx.player.y + KIT_REACH_HAND.side[1] * k);
    for (let i = 0; i < 6; i++) {
      for (const f of [0, 1]) ctx.layerObj(`clap5${f}`).setAlpha(0);
      holdAt(ctx, `clap5${i % 2}`, hand, 0, CLAP.grip.y / CLAP.h);
      if (i % 2) {
        ctx.sfx('step');
        for (const c of [0, 1, 2]) ctx.layerObj(`cloud5${c}`).setAlpha(c === (i - 1) / 2 ? 1 : 0);
      }
      flower.show(ctx, 'asleep', i % 2);
      await ctx.wait(230);
    }
    flower.show(ctx, 'blink', 0);
    await ctx.wait(400);
    flower.show(ctx, 'awake', 0);
    await swap(ctx, 'twigg', { walk: false });
    c5Party(ctx);
    // She holds one out and looks at it.
    ctx.face(TWIGG, 'left');
    await ctx.animate(TWIGG, 'shake', 900);
    void ctx.animate(TWIGG, 'straight', { talk: 'straighttalk' });
    ctx.face(TWIGG, 'down');
    await say5(ctx, TWIGG, t('My hands! My beautiful hands!', 'Meine Hände! Meine schönen Hände!'));
    // She signs, rubs the foot out — and looks at it once more.
    showTicket(ctx, 2);
    await draws(ctx, [P(128, 130), P(142, 116), P(156, 128), P(178, 124), P(200, 118), P(228, 116)], 1100);
    showTicket(ctx, 3);
    ctx.layerObj('penhand5').setAlpha(1);
    await draws(ctx, [P(184, 92), P(214, 104), P(180, 112), P(210, 122), P(190, 84)], 900);
    showTicket(ctx, 4);
    await ctx.wait(1300);
    showTicket(ctx, null);
    flower.show(ctx, 'blink', 0);
    await say5(ctx, TWIGG, t('And now, class: to Big Ben! Kit, bring my pointer.', 'Und jetzt, Klasse: zum Big Ben! Kit, bring meinen Zeigestock mit.'));
    ctx.animate(TWIGG, null);
    flower.free(ctx);
    await classSays(ctx, t('Aww. The other Mrs Twigg was funny.', 'Ooh. Die andere Frau Twigg war lustig.'));
  } finally {
    if (hasActor(ctx, TWIGG)) {
      ctx.animate(TWIGG, null);
      reset(ctx);
    }
  }
}

const takePointer: Script = async (ctx) => {
  if (!on(ctx.state, 'c5Signed')) {
    await say5(ctx, KIT, t("Mrs Twigg's pointer. She never gives it to me. NEVER.", 'Frau Twiggs Zeigestock. Den gibt sie mir nie. NIE.'));
    return easy5(ctx);
  }
  ctx.addItem('pointer5');
  ctx.sfx('pickup');
  await ctx.repaint();
  await say5(ctx, KIT, t("I've got the pointer! It's as long as an elephant's nose.", 'Ich habe den Zeigestock! Er ist so lang wie eine Elefantennase.'));
  giveTurn(ctx, 'c5ToBen');
};

/** The whole class goes: the bus to Big Ben. */
async function toBigBen(ctx: ScriptContext): Promise<void> {
  await ctx.cutscene(async (c) => {
    c.sfx('open');
    await classShouts(c, t('Class trip! Hooray!', 'Klassenausflug! Hurra!'));
    await c5Go(c, 'square', 'bus', { via: 'bus' });
  });
}
c5Hooks.turns.c5ToBen = toBigBen;

const door: Script = async (ctx) => {
  const s = ctx.state;
  if (monday(s)) return goesHome(ctx);
  if (on(s, 'c5Signed') && holds(s, 'pointer5', KIT)) return toBigBen(ctx);
  if (on(s, 'c5Signed')) await say5(ctx, KIT, t('Wait! Mrs Twigg wants her pointer.', 'Warte! Frau Twigg will ihren Zeigestock.'));
  else if (on(s, 'c5Drawer')) await say5(ctx, KIT, t('A foot is not a name. Mrs Twigg must sign the ticket!', 'Ein Fuß ist kein Name. Frau Twigg muss die Eintrittskarte unterschreiben!'));
  else await say5(ctx, KIT, t('No ticket, no trip. We stay here.', 'Keine Eintrittskarte, kein Ausflug. Wir bleiben hier.'));
  await easy5(ctx);
};

// ---- H1: rule number eight -----------------------------------------------------------------------------------

async function ruleEight(ctx: ScriptContext, card: boolean): Promise<void> {
  const strokes = [0, 1].map((k) => ctx.layerObj(`rule8${k}`));
  // After a load or a jump only the picture: she has written it already.
  if (!card) {
    cardDue = false;
    strokes.forEach((o) => o.setAlpha(1));
    return ctx.repaint();
  }
  strokes.forEach((o) => o.setAlpha(0));
  ctx.place(TWIGG, RULE_SPOT.x, RULE_SPOT.y, 'down');
  await ctx.roomShown();
  await ctx.showTitle(t('The next Monday', 'Am nächsten Montag'), 2200);
  cardDue = false;
  ctx.face(TWIGG, 'up');
  const night = ctx.layerObj('night5');
  await ctx.tween(night, { alpha: 0 }, 500);
  await ctx.repaint();
  night.setAlpha(1);
  const kit = ctx.walkTo(KIT, 206, 424);
  void ctx.animate(TWIGG, 'point');
  for (const o of strokes) {
    ctx.sfx('step');
    await ctx.tween(o, { alpha: 1 }, 750);
  }
  ctx.animate(TWIGG, null);
  const stands = AFTER_RULE(ctx.state)[0];
  await Promise.all([ctx.walkTo(TWIGG, stands.x, stands.y), kit]);
  ctx.face(KIT, 'right');
  ctx.face(TWIGG, 'down');
  await say5(ctx, TWIGG, t('Rule number eight: BRING YOUR FRIENDS.', 'Regel Nummer acht: BRINGT EURE FREUNDE MIT.'));
  ctx.face(TWIGG, 'left');
  await say5(ctx, KIT, t("Rule number eight? There's no rule number eight!", 'Regel Nummer acht? Es gibt keine Regel Nummer acht!'));
  await say5(ctx, TWIGG, t('There is NOW!', 'JETZT schon!'));
}
async function goesHome(ctx: ScriptContext): Promise<void> {
  await ctx.cutscene(async (c) => {
    // The end is reached: Esc from here on lands in the open bedroom.
    c.setFlag('chapter5Done');
    c.sfx('open');
    await c5Go(c, 'bedroom', 'door', { via: 'home' });
  });
}
/** On the last Monday the player may do a few things before the day is over. */
const MONDAY_ACTS = 3;
let actsBefore = 0;
let mondays = 0;
c5Hooks.turns.c5Home = async (ctx) => {
  const acts = ctx.playerActs;
  if (acts === actsBefore || ++mondays >= MONDAY_ACTS) return goesHome(ctx);
  actsBefore = acts;
  giveTurn(ctx, 'c5Home');
};

// ---- the hotspots ------------------------------------------------------------------------------------------------

/** Chapter 2's things that aren't there: the class is back at its desks. */
export const CLASSROOM5_HIDE = ['classmates', 'mydesk', 'wandadesk', 'wandaseat', 'classdoor', 'wandachair', 'bagbydesk', 'pointer'];

const kitWrites: Script = async (ctx) => {
  if (monday(ctx.state)) return say5(ctx, KIT, t('Mrs Twigg has got the chalk today.', 'Heute hat Frau Twigg die Kreide.'));
  if (on(ctx.state, 'c5Board')) return say5(ctx, KIT, t('5 + 2, 10 – 3, 14 : 2, 3 + 4. I do it in my head!', '5 + 2, 10 – 3, 14 : 2, 3 + 4. Das rechne ich im Kopf!'));
  await say5(ctx, KIT, t("I can write. But I don't know the numbers. SHE knows them!", 'Ich kann schreiben. Aber ich kenne die Zahlen nicht. SIE kennt sie!'));
  await easy5(ctx);
};

/** Peanut in Mrs Twigg claps the rubbers under her own nose. */
async function dustyFace(ctx: ScriptContext): Promise<void> {
  const a = ctx.actor(TWIGG);
  const cloud = ctx.layerObj('cloud50');
  ctx.sfx('step');
  cloud.setPosition(a.x - CLOUD.w / 2, a.y - CLOUD.h - 110).setAlpha(1);
  try {
    await ctx.wait(500);
    await ctx.tween(cloud, { alpha: 0 }, 700);
  } finally {
    if (cloud.active) cloud.setAlpha(0).setPosition(CLOUD_AT.x, CLOUD_AT.y);
  }
}

const eatsChalk = plays(t('Crunch! TOOT!', 'Knack! TÖRÖÖ!'), KIT, t('Peanut! Chalk is not a biscuit!', 'Peanut! Kreide ist kein Keks!'));

export const CLASSROOM5_SPOTS: HotspotDef[] = [
  { id: 'vines5', name: t('plant', 'Pflanze'), rect: { x: 634, y: 36, w: 24, h: 200 }, visible: trip },
  { id: 'classmates5', name: t('classmates', 'Klassenkameraden'), rect: { x: 356, y: 250, w: 414, h: 116 }, defaultVerb: 'talkto' },
  { id: 'mydesk5', name: t('my desk', 'mein Tisch'), rect: { x: 518, y: 350, w: 84, h: 62 }, walkTo: P(500, 432), facing: 'up' },
  { id: 'flower5', name: t('flower', 'Blume'), rect: { x: 276, y: 34, w: 130, h: 156 }, walkTo: DUST_SPOT, facing: 'up', visible: trip },
  { id: 'chalk5', name: t('chalk', 'Kreide'), rect: { x: 280, y: 204, w: 58, h: 38 }, walkTo: P(316, 396), facing: 'up' },
  { id: 'rubbers5', name: t('board rubbers', 'Tafelschwämme'), rect: { x: 342, y: 208, w: 74, h: 34 }, walkTo: DUST_SPOT, facing: 'up', defaultVerb: 'use' },
  { id: 'drawer5', name: t('drawer', 'Schublade'), rect: { x: 250, y: 330, w: 84, h: 48 }, walkTo: DRAWER_SPOT, facing: 'left', defaultVerb: 'open' },
  { id: 'pointer5', name: t('pointer', 'Zeigestock'), rect: { x: 150, y: 374, w: 94, h: 32 }, walkTo: P(262, 414), facing: 'left', defaultVerb: 'pickup', visible: pointerHere },
];

const TP = 'twigg@peanut';
const PT = 'peanut@twigg';
const LATE = t("You're late!", 'Du bist zu spät!');
const FRIENDLY = t('Very friendly!', 'Sehr freundlich!');
const NOT_TEACHER = t("I'm not the teacher.", 'Ich bin nicht die Lehrerin.');

/** Kit's line on the trip's Tuesday, and on the next Monday; `signed`: on Tuesday once Mrs Twigg is herself again. */
const byDay = (tuesday: string, mondays: string, signed = tuesday): Script => (ctx) => say5(ctx, KIT, monday(ctx.state) ? mondays : on(ctx.state, 'c5Signed') ? signed : tuesday);
/** Kit's line on the drawer: locked, open (`c5Drawer`), and on the next Monday. */
const byDrawer = (locked: string, open: string, mondays: string): Script => (ctx) => say5(ctx, KIT, monday(ctx.state) ? mondays : on(ctx.state, 'c5Drawer') ? open : locked);
/** The same for the other two: `locked` until the ticket is found. */
const ifOpen = (locked: Script, open: Script): Script => (ctx) => (on(ctx.state, 'c5Drawer') ? open(ctx) : locked(ctx));
const strict = (line: string): Script => (ctx) => strictSays(ctx, line);

/** Peanut in Mrs Twigg at the tank: in goes an arm, out comes the water. */
const tankFun = (who: string, line: string): Script => async (ctx) => {
  await ctx.cutscene(async (c) => {
    c.sfx('pickup');
    await splashes(c, 1100);
    await tootSays(c);
    if (who === 'class') await classShouts(c, line);
    else await say5(c, who, line);
  });
};

export const CLASSROOM5_TABLE: C5Table = {
  '*': {
    player: {
      talkto: byDay(t('Psst! … It keeps quiet. Rule number one!', 'Psst! … Es bleibt still. Regel Nummer eins!'), t('Good morning! … Everything is normal again. Nearly.', 'Guten Morgen! … Alles ist wieder normal. Fast.')),
      ...verbs(['push', 'pull'], t('Better not. Mrs Twigg sees everything. In EVERY body.', 'Lieber nicht. Frau Twigg sieht alles. In JEDEM Körper.')),
      ...verbs(['use', 'open', 'close', 'pickup'], inTurn(
        byDay(t('No time for that. The bus is waiting!', 'Dafür ist keine Zeit. Der Bus wartet!'), t('Not today. Today I follow ALL the rules. All EIGHT.', 'Heute nicht. Heute halte ich ALLE Regeln ein. Alle ACHT.')),
        t("That isn't mine. And Mrs Twigg is looking.", 'Das gehört mir nicht. Und Frau Twigg guckt.'),
        t('I leave it here. My bag is full of peanuts.', 'Das lasse ich hier. Meine Tasche ist voller Erdnüsse.')
      )),
    },
    [TP]: {
      ...verbs(['use', 'open', 'close', 'pickup'], inTurn(
        t('Toot! (Without hands I am only half a teacher!)', 'Töröö! (Ohne Hände bin ich nur eine halbe Lehrerin!)'),
        t('Toot! (It is slippery! Or is that MY NOSE?)', 'Töröö! (Es ist rutschig! Oder ist das MEINE NASE?)'),
        t('Toot. (I can hold ONE thing. It must be small and white.)', 'Töröö. (Ich kann EIN Ding halten. Es muss klein und weiß sein.)')
      )),
      talkto: inTurn(t('Toot! (Stand up when I toot!)', 'Töröö! (Steh auf, wenn ich tröte!)'), t('Toot! (Good. It listens. Better than Class 5T.)', 'Töröö! (Gut. Es hört zu. Besser als die 5T.)')),
      ...verbs(['push', 'pull'], t('Toot! (I push, and I fall over. Nobody saw that!)', 'Töröö! (Ich schiebe und falle um. Das hat keiner gesehen!)')),
    },
    [PT]: {
      ...verbs(['use', 'push', 'pull', 'open', 'close'], inTurn(
        plays(TOOT5, 'wanda', t('Mrs Twigg plays! In a LESSON!', 'Frau Twigg spielt! Im UNTERRICHT!'), (c) => skips(c, 700)),
        plays(TOOT5, KIT, t('He tries it with his nose. Then with his foot.', 'Er versucht es mit der Nase. Dann mit dem Fuß.')),
        plays(LATE, 'wanda', t('He has got two hands, and he uses his elbows!', 'Er hat zwei Hände, und er nimmt die Ellbogen!'))
      )),
      talkto: plays(LATE, KIT, t('He says it to EVERYTHING now.', 'Das sagt er jetzt zu ALLEM.')),
      pickup: plays(TOOT5, KIT, t('Put it back, Peanut! With your HAND! The thing on your arm!', 'Leg es zurück, Peanut! Mit der HAND! Das Ding an deinem Arm!')),
      lookat: plays(TOOT5, KIT, t('Those are her glasses, Peanut. Now you can see!', 'Das ist ihre Brille, Peanut. Jetzt siehst du gut!')),
    },
    twigg: {
      lookat: t('Tidy. As it must be.', 'Ordentlich. So muss es sein.'),
      talkto: t('I do not talk to things. … Any more.', 'Ich rede nicht mit Dingen. … Nicht mehr.'),
      ...verbs(['use', 'open', 'close', 'push', 'pull', 'pickup'], t('With my own hands! … Later. First the bus.', 'Mit meinen eigenen Händen! … Später. Erst der Bus.')),
    },
    peanut: {
      lookat: t('Toot. (It smells of chalk. And of Mrs Twigg.)', 'Töröö. (Es riecht nach Kreide. Und nach Frau Twigg.)'),
      talkto: t('Toot? … (It has got no trunk. It cannot answer.)', 'Töröö? … (Es hat keinen Rüssel. Es kann nicht antworten.)'),
      ...verbs(['use', 'pickup', 'push', 'pull', 'open', 'close'], t('Toot! (Trunk! I have got my TRUNK back!)', 'Töröö! (Rüssel! Ich habe meinen RÜSSEL wieder!)')),
    },
  },
  flower5: {
    player: {
      lookat: t('A big bud over the board. It snores. In a lesson!', 'Eine große Knospe über der Tafel. Sie schnarcht. Im Unterricht!'),
      talkto: t('Wake up! … Zzz. Like me on Mondays.', 'Aufwachen! … Zzz. Wie ich am Montag.'),
      ...verbs(['use', 'pickup', 'push', 'pull', 'open'], async (ctx) => {
        await say5(ctx, KIT, t('My hand is not enough. It sleeps very deep.', 'Meine Hand reicht nicht. Sie schläft sehr tief.'));
        await easy5(ctx);
      }),
      onItem: {
        use: {
          duster: async (ctx) => {
            if (on(ctx.state, 'c5Signed')) return say5(ctx, KIT, C5_LINES.ASLEEP);
            await say5(ctx, KIT, t('It sleeps. It needs MORE dust!', 'Sie schläft. Sie braucht MEHR Staub!'));
            await easy5(ctx);
          },
        },
      },
    },
    [TP]: {
      lookat: t('Toot! (Nobody sleeps in my lesson! NOBODY!)', 'Töröö! (In meinem Unterricht schläft niemand! NIEMAND!)'),
      talkto: t('Toot! (Wake up and stand up!)', 'Töröö! (Wach auf und steh auf!)'),
      use: t('Toot. (She doesn\'t listen. Just like Class 5T.)', 'Töröö. (Sie hört nicht zu. Genau wie die 5T.)'),
    },
    [PT]: { lookat: plays(TOOT5, 'wanda', t('Louder, Peanut! … No. It snores on.', 'Lauter, Peanut! … Nein. Sie schnarcht weiter.')), use: plays(TOOT5, KIT, t("He wants to climb up! In Mrs Twigg's SHOES!", 'Er will hochklettern! In Frau Twiggs SCHUHEN!')) },
    twigg: { lookat: t('Sleep well. And stay asleep!', 'Schlaf gut. Und schlaf weiter!') },
    peanut: { lookat: t('Toot. (Night night, big flower.)', 'Töröö. (Schlaf schön, große Blume.)') },
  },
  chalk5: {
    player: { lookat: t('Chalk. White, yellow, pink and blue.', 'Kreide. Weiß, gelb, rosa und blau.'), ...verbs(['use', 'pickup', 'pull'], kitWrites) },
    [TP]: { lookat: t('Toot! (My chalk! A trunk can hold THAT!)', 'Töröö! (Meine Kreide! DIE kann ein Rüssel halten!)'), ...verbs(['use', 'pickup', 'pull', 'push'], writes) },
    [PT]: { ...verbs(['use', 'pickup', 'lookat'], eatsChalk) },
    twigg: { ...verbs(['use', 'pickup', 'lookat'], t('My chalk. Somebody has BITTEN it.', 'Meine Kreide. Jemand hat REINGEBISSEN.')) },
    peanut: { ...verbs(['use', 'pickup', 'lookat'], t('Toot. (Not a biscuit. I know that now.)', 'Töröö. (Kein Keks. Das weiß ich jetzt.)')) },
  },
  rubbers5: {
    player: { lookat: byDay(t('Two board rubbers. Full of white DUST.', 'Zwei Tafelschwämme. Voll mit weißem STAUB.'), t('The rubbers are clean. She washed them herself.', 'Die Schwämme sind sauber. Sie hat sie selbst gewaschen.')), ...verbs(['use', 'pickup', 'push', 'open', 'close', 'pull'], chalkDust), talkto: byDay(t('Hello, you two! You are very dusty.', 'Hallo, ihr zwei! Ihr seid sehr staubig.'), t('Thank you, you two. That was a good cloud!', 'Danke, ihr zwei. Das war eine gute Wolke!')) },
    [TP]: { lookat: t('Toot. (Dirty! Who cleans them? Always me!)', 'Töröö. (Schmutzig! Wer macht sie sauber? Immer ich!)'), ...verbs(['use', 'pickup'], t('Toot! (Two rubbers, one trunk. Kit must do that!)', 'Töröö! (Zwei Schwämme, ein Rüssel. Das muss Kit machen!)')) },
    [PT]: { ...verbs(['use', 'pickup', 'lookat'], plays(TOOT5, KIT, t("Now her face is white. She looks like a ghost. A happy ghost.", 'Jetzt ist ihr Gesicht weiß. Sie sieht aus wie ein Gespenst. Ein fröhliches Gespenst.'), dustyFace)) },
    twigg: { ...verbs(['use', 'pickup', 'lookat'], t('Nobody touches those! NOBODY! That was a very long morning.', 'Die fasst niemand an! NIEMAND! Das war ein sehr langer Morgen.')) },
    peanut: { ...verbs(['use', 'pickup', 'lookat'], t('Toot! (Dust goes up my trunk! No, thank you!)', 'Töröö! (Staub geht mir in den Rüssel! Nein, danke!)')) },
  },
  drawer5: {
    player: {
      lookat: byDrawer(t("Mrs Twigg's drawer. Four little wheels with numbers.", 'Frau Twiggs Schublade. Vier kleine Räder mit Zahlen.'), t("It's open. And it's empty. I've got the ticket.", 'Sie ist offen. Und sie ist leer. Ich habe die Eintrittskarte.'), t('The drawer is always open now. Rule number eight!', 'Die Schublade ist jetzt immer offen. Regel Nummer acht!')),
      ...verbs(['use', 'open', 'pull', 'push', 'pickup'], tryDrawer),
      close: byDrawer(t('It is always closed. That is the problem.', 'Sie ist immer zu. Das ist ja das Problem.'), t("No. Now it's open!", 'Nein. Jetzt ist sie offen!'), t('No! He must see the class.', 'Nein! Er muss doch die Klasse sehen.')),
      talkto: byDrawer(t('Open, Sesame! … No. Numbers, please.', 'Sesam, öffne dich! … Nein. Zahlen, bitte.'), t('Thank you, drawer! I like seven now.', 'Danke, Schublade! Jetzt mag ich die Sieben.'), t('Hello, little Peanut in the photo!', 'Hallo, kleiner Peanut auf dem Foto!')),
    },
    [TP]: {
      lookat: ifOpen(strict(t('Toot! (Four numbers. I know them. And I CANNOT SAY them!)', 'Töröö! (Vier Zahlen. Ich kenne sie. Und ich kann sie NICHT SAGEN!)')), strict(t('Toot! (Seven, seven, seven, seven. Now they ALL know!)', 'Töröö! (Sieben, sieben, sieben, sieben. Jetzt wissen es ALLE!)'))),
      ...verbs(['use', 'open', 'pull', 'push'], ifOpen(strict(t('Toot! (My trunk is too fat for these little wheels!)', 'Töröö! (Mein Rüssel ist zu dick für diese kleinen Räder!)')), strict(t('Toot! (It is open now! Good. And now my HANDS!)', 'Töröö! (Jetzt ist sie offen! Gut. Und jetzt meine HÄNDE!)')))),
    },
    [PT]: { ...verbs(['use', 'open', 'pull', 'push', 'lookat'], ifOpen(plays(TOOT5, KIT, t('He is very strong now. But the drawer is stronger.', 'Er ist jetzt sehr stark. Aber die Schublade ist stärker.')), plays(TOOT5, KIT, t('No biscuits in there, Peanut.', 'Da sind keine Kekse drin, Peanut.')))) },
    twigg: { ...verbs(['use', 'open', 'lookat', 'close'], t('I need a new number. Everybody knows seven now.', 'Ich brauche eine neue Zahl. Jetzt kennt jeder die Sieben.')) },
    peanut: { ...verbs(['use', 'open', 'lookat'], t('Toot. (No biscuits in there. I looked.)', 'Töröö. (Da sind keine Kekse drin. Ich habe nachgesehen.)')) },
  },
  pointer5: {
    player: { lookat: t("Mrs Twigg's pointer. It is under her desk, as always.", 'Frau Twiggs Zeigestock. Er liegt wie immer unter ihrem Pult.'), ...verbs(['pickup', 'use', 'pull', 'push'], takePointer) },
    [TP]: { lookat: t('Toot! (My pointer! Hands off! … I mean: trunks off!)', 'Töröö! (Mein Zeigestock! Hände weg! … Ich meine: Rüssel weg!)'), ...verbs(['pickup', 'use'], t('Toot! (Now it is longer than I am!)', 'Töröö! (Jetzt ist er länger als ich!)')) },
    [PT]: { ...verbs(['pickup', 'use', 'lookat'], plays(TOOT5, KIT, t('He wants a new trunk. That is a stick, Peanut!', 'Er will einen neuen Rüssel. Das ist ein Stock, Peanut!'))) },
    twigg: { ...verbs(['pickup', 'use', 'lookat'], t('Kit brings it. I must count the class.', 'Kit bringt ihn mit. Ich muss die Klasse zählen.')) },
    peanut: { ...verbs(['pickup', 'use', 'lookat'], t('Toot. (Kit can take it. She has got hands.)', 'Töröö. (Kit kann ihn nehmen. Sie hat Hände.)')) },
  },
  board: {
    player: {
      lookat: async (ctx) => {
        const s = ctx.state;
        await say5(ctx, KIT, monday(s) ? t('"BRING YOUR FRIENDS." That is the best rule of all.', '„BRINGT EURE FREUNDE MIT.“ Das ist die beste Regel von allen.') : on(s, 'c5Board') ? t('5 + 2, 10 – 3, 14 : 2, 3 + 4… It is always the same number!', '5 + 2, 10 – 3, 14 : 2, 3 + 4 … Es ist immer dieselbe Zahl!') : t('"Open your books at page 7." Always page seven!', '„Öffnet eure Bücher auf Seite 7.“ Immer Seite sieben!'));
      },
      use: kitWrites,
    },
    [TP]: { lookat: t('Toot. (My handwriting. It was so beautiful. With a HAND.)', 'Töröö. (Meine Handschrift. Sie war so schön. Mit einer HAND.)'), use: writes },
    [PT]: { lookat: plays(TOOT5, KIT, t('He looks for the elephant on the board. Chapter one, Peanut!', 'Er sucht den Elefanten an der Tafel. Kapitel eins, Peanut!')), use: eatsChalk },
    twigg: { lookat: t('Who wrote that? … Oh. I did. With a trunk. Not bad!', 'Wer hat das geschrieben? … Oh. Ich. Mit einem Rüssel. Nicht schlecht!') },
    peanut: { lookat: t('Toot. (Numbers. Where is the picture of me?)', 'Töröö. (Zahlen. Wo ist das Bild von mir?)') },
  },
  drawings: {
    player: { lookat: t('Our favourite animals. A dog, a cat, a rabbit, a horse. And mine is REAL.', 'Unsere Lieblingstiere. Ein Hund, eine Katze, ein Kaninchen, ein Pferd. Und meins ist ECHT.') },
    [TP]: { lookat: t('Toot! (Is there no elephant? … Why am I sad about that?)', 'Töröö! (Gibt es keinen Elefanten? … Warum macht mich das traurig?)') },
    [PT]: { lookat: plays(TOOT5, 'wanda', t('He says hello to the horse.', 'Er begrüßt das Pferd.')) },
    twigg: { lookat: t('The rabbit gets an A. The horse needs a leg.', 'Das Kaninchen bekommt eine Eins. Dem Pferd fehlt ein Bein.') },
  },
  rules: {
    player: { lookat: byDay(t('"No animals." And the teacher IS one!', '„Keine Tiere.“ Und die Lehrerin IST eins!'), t('Four rules on the wall. And number eight on the board!', 'Vier Regeln an der Wand. Und Nummer acht an der Tafel!'), t('"No animals." Peanut can\'t read that.', '„Keine Tiere.“ Das kann Peanut nicht lesen.')) },
    [TP]: { lookat: t('Toot! (Rule four: no animals. … I must leave this room!)', 'Töröö! (Regel vier: keine Tiere. … Ich muss diesen Raum verlassen!)') },
    [PT]: { lookat: plays(TOOT5, KIT, t("Don't talk, don't run, don't eat. He did all three!", 'Nicht reden, nicht rennen, nicht essen. Er hat alles drei gemacht!')) },
    twigg: { lookat: t('Four good rules. Today I broke them all.', 'Vier gute Regeln. Heute habe ich alle gebrochen.') },
  },
  clock: {
    player: { lookat: byDay(t("Nine o'clock. The bus to Big Ben is waiting!", 'Neun Uhr. Der Bus zum Big Ben wartet!'), t("Nine o'clock. And I'm NOT late!", 'Neun Uhr. Und ich bin NICHT zu spät!')) },
    [TP]: { lookat: ifOpen(strict(t('Toot! (Tick, tock! And where is my ticket?)', 'Töröö! (Tick, tack! Und wo ist meine Eintrittskarte?)')), strict(t('Toot! (Tick, tock! First my body!)', 'Töröö! (Tick, tack! Erst mein Körper!)'))) },
    [PT]: { lookat: plays(LATE, KIT, t('We ARE late, Peanut. For once you are right.', 'Wir SIND zu spät, Peanut. Ausnahmsweise hast du recht.')) },
    twigg: { lookat: t('Quick, quick! Big Ben does not wait!', 'Schnell, schnell! Big Ben wartet nicht!') },
  },
  window: {
    player: { lookat: byDay(t("Big Ben! There's a flower on it as big as a house!", 'Big Ben! Da ist eine Blume drauf, so groß wie ein Haus!'), t('No plant. No flower. And no elephant ears.', 'Keine Pflanze. Keine Blume. Und keine Elefantenohren.')), ...verbs(['open', 'use'], byDay(t('Then the whole plant comes in!', 'Dann kommt die ganze Pflanze rein!'), t("I listen. No toot. India is far away.", 'Ich lausche. Kein Töröö. Indien ist weit weg.'))) },
    [TP]: { lookat: t('Toot! (Up THERE? Today? I feel sick.)', 'Töröö! (Da HOCH? Heute? Mir wird schlecht.)') },
    [PT]: { lookat: plays(TOOT5, KIT, t("He isn't afraid. Peanut LOVES high places.", 'Er hat keine Angst. Peanut LIEBT hohe Orte.')) },
    twigg: { lookat: t("It's very high. I look at the bus. Only at the bus.", 'Das ist sehr hoch. Ich schaue auf den Bus. Nur auf den Bus.') },
  },
  shelf: {
    player: { lookat: t('Books, books, books. "How to Be a Teacher" is upside down.', 'Bücher, Bücher, Bücher. „Wie werde ich Lehrerin“ steht auf dem Kopf.'), ...verbs(['use', 'pickup', 'open'], byDay(t('No book helps today. I looked under E for Elephant.', 'Heute hilft kein Buch. Ich habe unter E wie Elefant nachgesehen.'), t('E for Elephant. I like that page.', 'E wie Elefant. Die Seite mag ich.'))) },
    [TP]: { lookat: t('Toot! (My books! I can only read the lowest ones.)', 'Töröö! (Meine Bücher! Ich kann nur die untersten lesen.)') },
    [PT]: { ...verbs(['use', 'pickup', 'lookat'], plays(TOOT5, KIT, t('Not with your teeth, Peanut! Books are for reading!', 'Nicht mit den Zähnen, Peanut! Bücher sind zum Lesen da!'))) },
  },
  fishtank: {
    player: { lookat: byDay(t('Fish and Chips. They look at Mrs Twigg. Mrs Twigg looks at them.', 'Fish und Chips. Sie schauen Frau Twigg an. Frau Twigg schaut sie an.'), t('Fish and Chips. Dry floor, happy fish.', 'Fish und Chips. Trockener Boden, glückliche Fische.'), t('Fish and Chips. Now the water is quiet again.', 'Fish und Chips. Jetzt ist das Wasser wieder ruhig.')), talkto: byDay(t('Sorry, Fish! Sorry, Chips! He only wants to play.', 'Entschuldigung, Fish! Entschuldigung, Chips! Er will nur spielen.'), t('Hello, you two! Do you miss the splashing, too?', 'Hallo, ihr zwei! Fehlt euch das Planschen auch?'), t('Sorry, Fish! Sorry, Chips! He only wanted to play.', 'Entschuldigung, Fish! Entschuldigung, Chips! Er wollte nur spielen.')), ...verbs(['use', 'pickup', 'push'], byDay(t('One splashing person is enough.', 'Einer, der planscht, reicht.'), t('One little splash. For Peanut.', 'Ein kleiner Platscher. Für Peanut.'), t('No more splashing today!', 'Heute wird nicht mehr geplanscht!'))) },
    [TP]: { lookat: t('Toot! (Get MY hands out of that water!)', 'Töröö! (Nimm MEINE Hände aus dem Wasser!)'), use: t('Toot. (I am not thirsty. … Slurp. … Nobody saw that.)', 'Töröö. (Ich habe keinen Durst. … Schlürf. … Das hat keiner gesehen.)') },
    [PT]: { ...verbs(['use', 'push', 'pull', 'pickup'], tankFun('class', t('AGAIN! AGAIN!', 'NOCH MAL! NOCH MAL!'))), ...verbs(['lookat', 'talkto'], tankFun(KIT, t('Peanut! The fish LIVE in there!', 'Peanut! Da WOHNEN die Fische drin!'))) },
    twigg: { lookat: t('Why is my sleeve wet? No. I do not want to know.', 'Warum ist mein Ärmel nass? Nein. Ich will es nicht wissen.') },
    peanut: { ...verbs(['use', 'lookat', 'talkto'], t('Toot! (Splash! … Too high now. Pity.)', 'Töröö! (Platsch! … Jetzt zu hoch. Schade.)')) },
  },
  teacherdesk: {
    player: { lookat: byDrawer(t("Mrs Twigg's desk. The drawer on the right is locked.", 'Frau Twiggs Pult. Die Schublade rechts ist abgeschlossen.'), t("Mrs Twigg's desk. The drawer is open now.", 'Frau Twiggs Pult. Die Schublade ist jetzt offen.'), t("Mrs Twigg's desk. There's a peanut on it. Who is it for?", 'Frau Twiggs Pult. Da liegt eine Erdnuss drauf. Für wen?')), use: byDay(t("I'm not the teacher. Today that's a good job for an elephant.", 'Ich bin nicht die Lehrerin. Heute ist das ein guter Beruf für einen Elefanten.'), NOT_TEACHER, NOT_TEACHER) },
    [TP]: { lookat: t('Toot! (My desk! From below! There is CHEWING GUM!)', 'Töröö! (Mein Pult! Von unten! Da klebt KAUGUMMI!)') },
    [PT]: { ...verbs(['use', 'lookat'], plays(LATE, 'wanda', t('He stands there like a real teacher!', 'Er steht da wie eine echte Lehrerin!'))) },
    twigg: { lookat: t('My desk. At the RIGHT height again.', 'Mein Pult. Wieder in der RICHTIGEN Höhe.') },
  },
  vase: {
    player: { lookat: t('Yellow flowers. Small ones. They do NOT sneeze.', 'Gelbe Blumen. Kleine. Sie niesen NICHT.'), ...verbs(['use', 'pickup'], t('Achoo! … That was ME.', 'Hatschi! … Das war ICH.')) },
    [TP]: { lookat: t('Toot. (They smell of… lunch? No! Stop it, trunk!)', 'Töröö. (Sie riechen nach … Mittagessen? Nein! Hör auf, Rüssel!)') },
    [PT]: { ...verbs(['use', 'pickup', 'lookat'], plays(TOOT5, KIT, t("No, Peanut! Those are for Mrs Twigg! … Oh. That's you.", 'Nein, Peanut! Die sind für Frau Twigg! … Oh. Das bist ja du.'))) },
    twigg: { lookat: t('Flowers that do not sneeze. GOOD flowers.', 'Blumen, die nicht niesen. BRAVE Blumen.') },
  },
  mug: {
    player: { lookat: t('A mug with an elephant on it. She always liked them!', 'Eine Tasse mit einem Elefanten drauf. Sie mochte sie schon immer!'), ...verbs(['use', 'pickup'], t('Cold tea. No, thank you.', 'Kalter Tee. Nein, danke.')) },
    [TP]: { lookat: t('Toot. (My mug. With me on it. How did it KNOW?)', 'Töröö. (Meine Tasse. Mit mir drauf. Woher WUSSTE sie das?)') },
    [PT]: { ...verbs(['use', 'pickup', 'lookat'], plays(TOOT5, KIT, t('He drinks with his NOSE. It doesn\'t work any more.', 'Er trinkt mit der NASE. Das klappt nicht mehr.'))) },
  },
  door: {
    player: { lookat: byDay(t('Out there: the school bus. And Big Ben!', 'Da draußen: der Schulbus. Und Big Ben!'), t('Home. My room is very quiet now.', 'Nach Hause. In meinem Zimmer ist es jetzt sehr still.')) },
    [TP]: { lookat: t('Toot! (Close the door! Nobody must see me like this!)', 'Töröö! (Macht die Tür zu! So darf mich keiner sehen!)') },
    [PT]: { lookat: ifOpen(plays(TOOT5, KIT, t('Not yet, Peanut. First the ticket.', 'Noch nicht, Peanut. Erst die Eintrittskarte.')), plays(TOOT5, KIT, t('Not yet, Peanut. First you two change back.', 'Noch nicht, Peanut. Erst tauscht ihr zurück.'))) },
    '*': { ...verbs(['use', 'open'], door), onItem: { use: { ticket: door }, give: { ticket: door } } },
  },
  classmates5: {
    player: {
      lookat: byDay(t('Class 5T. They love the new Mrs Twigg.', 'Die 5T. Sie lieben die neue Frau Twigg.'), t('Class 5T. They all look at me and smile.', 'Die 5T. Alle schauen mich an und lächeln.'), t('Class 5T. They want to go to Big Ben!', 'Die 5T. Sie wollen zum Big Ben!')),
      talkto: async (ctx) => {
        const s = ctx.state;
        await classSays(ctx, monday(s) ? t('Is Peanut coming back, Kit?', 'Kommt Peanut wieder, Kit?') : on(s, 'c5Signed') ? t('To the bus! To the bus!', 'Zum Bus! Zum Bus!') : t('No homework, Mrs Twigg toots, and there is an elephant! BEST DAY!', 'Keine Hausaufgaben, Frau Twigg trötet, und es gibt einen Elefanten! BESTER TAG!'));
        if (monday(s)) await say5(ctx, KIT, t('One day. He said: Toot.', 'Eines Tages. Er hat gesagt: Töröö.'));
      },
      use: t('They are all sitting. For the first time ever!', 'Sie sitzen alle. Zum ersten Mal überhaupt!'),
    },
    [TP]: {
      lookat: t('Toot! (Sit straight! All of you! … They are waving at me!)', 'Töröö! (Sitzt gerade! Alle! … Sie winken mir!)'),
      talkto: async (ctx) => {
        await strictSays(ctx, t('Toot! (Good morning, class!)', 'Töröö! (Guten Morgen, Klasse!)'));
        await classSays(ctx, t('Aww! He says good morning!', 'Ooh! Er sagt Guten Morgen!'));
      },
    },
    [PT]: {
      ...verbs(['talkto', 'use', 'lookat'], async (ctx) => {
        await ctx.cutscene(async (c) => {
          await tootSays(c);
          await classSays(c, t('TOOT, Mrs Twigg! Is this English?', 'TÖRÖÖ, Frau Twigg! Ist das Englisch?'));
        });
      }),
    },
    twigg: { ...verbs(['talkto', 'lookat', 'use'], async (ctx) => {
      await say5(ctx, TWIGG, t('Coats on! In twos! And NO tooting!', 'Mäntel an! In Zweierreihen! Und KEIN Tröten!'));
      await classSays(ctx, t('Toot…', 'Töröö …'));
    }) },
    peanut: { ...verbs(['talkto', 'lookat'], async (ctx) => {
      await say5(ctx, PEANUT, t('Toot! (Hello, friends!)', 'Töröö! (Hallo, Freunde!)'));
      await classSays(ctx, t('Hello, Peanut!', 'Hallo, Peanut!'));
    }) },
  },
  mydesk5: {
    player: { lookat: byDay(t('My desk. Peanut was as small as a pencil on it. Long ago: last week.', 'Mein Tisch. Darauf war Peanut mal so klein wie ein Stift. Lange her: letzte Woche.'), t('My desk. There is so much room on it now.', 'Mein Tisch. Jetzt ist so viel Platz darauf.')), use: byDay(t("I can't sit down now. I've got an elephant to save!", 'Ich kann mich jetzt nicht setzen. Ich muss einen Elefanten retten!'), t('In a minute. First: rule number eight!', 'Gleich. Erst mal: Regel Nummer acht!'), t('Not now. Big Ben is waiting!', 'Jetzt nicht. Big Ben wartet!')) },
    [TP]: { lookat: t("Toot! (Kit's desk. Crumbs. Peanut crumbs!)", 'Töröö! (Kits Tisch. Krümel. Erdnusskrümel!)') },
    [PT]: { ...verbs(['use', 'lookat'], plays(TOOT5, KIT, t('Your old place! But now you are too big for it.', 'Dein alter Platz! Aber jetzt bist du zu groß dafür.'))) },
    twigg: { lookat: t("Kit's desk. Very tidy. Is she ill?", 'Kits Tisch. Sehr ordentlich. Ist sie krank?') },
  },
  vines5: {
    player: { lookat: t('The plant goes to school now, too.', 'Die Pflanze geht jetzt auch zur Schule.'), ...verbs(['use', 'pull', 'pickup'], t('It holds the wall. Better not!', 'Sie hält die Wand fest. Lieber nicht!')) },
    [TP]: { lookat: t('Toot! (Leaves on my wall! That was a WHITE wall!)', 'Töröö! (Blätter an meiner Wand! Das war eine WEISSE Wand!)') },
    [PT]: { lookat: plays(TOOT5, KIT, t("Don't eat the plant! It's bigger than you!", 'Iss die Pflanze nicht! Sie ist größer als du!')) },
  },
  c5twigg: {
    player: {
      onItem: {
        give: {
          ticket: async (ctx) => {
            if (on(ctx.state, 'c5Signed')) return say5(ctx, TWIGG, t('It is signed. Put it in your bag, Kit Plum!', 'Sie ist unterschrieben. Steck sie in deine Tasche, Kit Plum!'));
            await say5(ctx, KIT, t('No, Peanut. One foot is enough!', 'Nein, Peanut. Ein Fuß reicht!'));
          },
          pointer5: async (ctx) => say5(ctx, TWIGG, t('You carry it, Kit. I carry the class.', 'Du trägst ihn, Kit. Ich trage die Verantwortung.')),
        },
      },
      talkto: async (ctx) => {
        const s = ctx.state;
        if (monday(s)) {
          // (A step back: her question doesn't cover Mrs Twigg's face.)
          await ctx.walkTo(KIT, 330, 428);
          ctx.face(KIT, 'right');
          await say5(ctx, KIT, t('Do you miss him, too?', 'Vermissen Sie ihn auch?'));
          return say5(ctx, TWIGG, t('Teachers do not miss elephants. … A bit.', 'Lehrerinnen vermissen keine Elefanten. … Ein bisschen.'));
        }
        if (on(s, 'c5Signed')) {
          await say5(ctx, TWIGG, holds(s, 'pointer5', KIT) ? t('To the bus, Kit Plum!', 'Zum Bus, Kit Plum!') : t('My pointer, Kit! It is under my desk.', 'Mein Zeigestock, Kit! Er liegt unter meinem Pult.'));
          return easy5(ctx);
        }
        await say5(ctx, KIT, t('What are the four numbers, Mrs Twigg?', 'Wie sind die vier Zahlen, Frau Twigg?'));
        await tootSays(ctx);
        await say5(ctx, KIT, t('Oh. Right. Wrong Mrs Twigg.', 'Oh. Stimmt. Falsche Frau Twigg.'));
      },
      ...verbs(['use', 'push', 'pull', 'pickup'], byDay(t('He gives me a wet hug. The sleeve is full of water!', 'Er umarmt mich ganz nass. Der Ärmel ist voller Wasser!'), t("I hug her. Rule number nine, I think.", 'Ich umarme sie. Regel Nummer neun, glaube ich.'), t("She's my TEACHER!", 'Sie ist meine LEHRERIN!'))),
    },
    [TP]: { lookat: t('Toot! (My poor hair! My poor GREEN SUIT!)', 'Töröö! (Mein armes Haar! Mein armes GRÜNES KOSTÜM!)'), talkto: async (ctx) => {
      await strictSays(ctx, t('Toot! (Out of the water! At once!)', 'Töröö! (Raus aus dem Wasser! Sofort!)'));
      await tootSays(ctx, FRIENDLY);
    } },
  },
  c5peanut: {
    player: {
      talkto: async (ctx) => {
        const s = ctx.state;
        if (on(s, 'c5Signed')) {
          await say5(ctx, KIT, t('Are you OK, Peanut?', 'Alles in Ordnung, Peanut?'));
          return say5(ctx, PEANUT, t('Toot! (I had HANDS! They are for water!)', 'Töröö! (Ich hatte HÄNDE! Die sind für Wasser!)'));
        }
        if (!on(s, 'c5Board')) {
          await say5(ctx, KIT, t('What are the four numbers, Mrs Twigg?', 'Wie sind die vier Zahlen, Frau Twigg?'));
          await strictSays(ctx, t("Toot! (I can't talk. But I can write! Chalk, please!)", 'Töröö! (Ich kann nicht reden. Aber ich kann schreiben! Kreide, bitte!)'));
          return easy5(ctx);
        }
        await strictSays(ctx, on(s, 'c5Drawer') ? t('Toot! (I want my hands! And the flower sleeps! Dust!)', 'Töröö! (Ich will meine Hände! Und die Blume schläft! Staub!)') : t('Toot! (Look at the board, Kit Plum! What is the answer?)', 'Töröö! (Schau an die Tafel, Kit Plum! Was ist die Antwort?)'));
        await easy5(ctx);
      },
      ...verbs(['use', 'push', 'pull', 'pickup'], async (ctx) => (on(ctx.state, 'c5Signed') ? say5(ctx, KIT, t('Hello, YOU. The real you!', 'Hallo, DU. Der echte Du!')) : strictSays(ctx, t('Toot! (I am NOT a pencil case, Kit Plum!)', 'Töröö! (Ich bin KEIN Mäppchen, Kit Plum!)')))),
      onItem: { give: { ticket: async (ctx) => (on(ctx.state, 'c5Signed') ? say5(ctx, KIT, t('No, Peanut. You eat paper.', 'Nein, Peanut. Du frisst Papier.')) : strictSays(ctx, t('Toot! (I need a HAND for that!)', 'Töröö! (Dafür brauche ich eine HAND!)'))) } },
    },
    [PT]: { ...verbs(['lookat', 'use', 'talkto', 'pickup'], async (ctx) => {
      await ctx.cutscene(async (c) => {
        await tootSays(c, FRIENDLY);
        await strictSays(c, t('Toot! (Do you know what you look like? Like ME!)', 'Töröö! (Weißt du, wie du aussiehst? Wie ICH!)'));
      });
    }) },
  },
  c5player: {
    [TP]: { lookat: t('Toot. (Kit Plum. Late, loud… and she is helping me.)', 'Töröö. (Kit Plum. Zu spät, zu laut … und sie hilft mir.)') },
    [PT]: { ...verbs(['lookat', 'use'], plays(TOOT5, KIT, t('Yes, Peanut, I love you too. You are standing on my foot.', 'Ja, Peanut, ich hab dich auch lieb. Du stehst auf meinem Fuß.'), (c) => skips(c, 700))) },
    twigg: { lookat: t('Kit Plum. … Thank you. That was only one time!', 'Kit Plum. … Danke. Das sage ich nur ein Mal!') },
  },
  wanda: {
    player: { talkto: (ctx) => (monday(ctx.state) ? say5(ctx, 'wanda', t('The peanut on her desk? Number Seven put it there. For Peanut.', 'Die Erdnuss auf ihrem Pult? Die hat Nummer Sieben hingelegt. Für Peanut.')) : c5AskHelper(ctx, 'wanda')), lookat: byDay(t('Wanda writes everything down. "For my book!"', 'Wanda schreibt alles auf. „Für mein Buch!“'), t('Wanda. She sits next to me now. Always.', 'Wanda. Sie sitzt jetzt neben mir. Immer.')) },
    [TP]: { lookat: t('Toot! (Wanda! Put that phone away!)', 'Töröö! (Wanda! Steck das Handy weg!)') },
    [PT]: { ...verbs(['lookat', 'use'], plays(TOOT5, 'wanda', t('An A for me? Thank you, Mrs Twigg!', 'Eine Eins für mich? Danke, Frau Twigg!'))) },
    twigg: { lookat: t('Wanda is laughing. I know why.', 'Wanda lacht. Ich weiß, warum.') },
  },
};

// ---- ambient life ----------------------------------------------------------------------------------------------------

const TANK_SPOT = C5_PARK.classroom.twigg!;
let ballDue = 0;
export const CLASSROOM5_AMBIENTS: AmbientDef[] = [
  flower.ambient,
  {
    every: [130, 130],
    run: async (ctx) => {
      const k = Math.floor(ctx.gameTime / 260) % 2;
      for (const f of [0, 1]) for (const id of ['cheer5', 'cheerf5']) ctx.layerObj(`${id}${f}`).setAlpha(cheering && f === k ? 1 : 0);
      for (const f of [0, 1]) ctx.layerObj(`splash5${f}`).setAlpha(splashing && f === k ? 1 : 0);
    },
  },
  {
    // Peanut in Mrs Twigg: into the water, or a skip, whenever nobody looks.
    every: [3500, 7000],
    run: async (ctx) => {
      const s = ctx.state;
      if (mindOf(s, TWIGG) !== PEANUT || s.activeChar === TWIGG || !idle(ctx) || !hasActor(ctx, TWIGG)) return;
      const a = ctx.actor(TWIGG);
      const tank = Math.hypot(a.x - TANK_SPOT.x, a.y - TANK_SPOT.y) < 30;
      if (tank) ctx.face(TWIGG, 'right');
      splashing = tank;
      ctx.animate(TWIGG, tank || Math.random() < 0.5 ? 'tootface' : 'skip');
      for (let k = 0; k < 14 && idle(ctx); k++) await ctx.wait(100);
      splashing = false;
      ctx.animate(TWIGG, null);
    },
  },
  {
    // Bubbles rise in the fish tank.
    every: [900, 1800],
    run: async (ctx) => {
      const b = ctx.layerObj('bubbles');
      b.setPosition(BUBBLES.x, BUBBLES.y + 12).setAlpha(0);
      await ctx.tween(b, { y: BUBBLES.y - 6, alpha: 1, ease: 'Sine.easeOut' }, 700, { skippable: false });
      await ctx.tween(b, { y: BUBBLES.y - 14, alpha: 0 }, 500, { skippable: false });
    },
  },
  {
    // A few heads bob.
    every: [700, 2200],
    run: async (ctx) => {
      const b = BOBBING[Math.floor(Math.random() * BOBBING.length)];
      const h = ctx.layerObj(b.id);
      const y = HEAD_BOX(b).y;
      await ctx.tween(h, { y: y - 3, yoyo: true, repeat: Math.random() < 0.5 ? 1 : 0, ease: 'Sine.easeInOut' }, 180, { skippable: false });
      h.y = y;
    },
  },
  {
    // With this teacher paper balls fly all the time.
    every: [5000, 9000],
    run: async (ctx) => {
      if (mindOf(ctx.state, TWIGG) !== PEANUT || ctx.gameTime < ballDue) return;
      ballDue = ctx.gameTime + 3000;
      const ball = ctx.layerObj('paperball');
      const [x0, x1] = Math.random() < 0.5 ? [740, 420] : [420, 740];
      ball.setPosition(x0, 262).setAlpha(1);
      void ctx.tween(ball, { x: x1 }, 900, { skippable: false });
      await ctx.tween(ball, { y: 246, ease: 'Sine.easeOut' }, 450, { skippable: false });
      await ctx.tween(ball, { y: 268, ease: 'Sine.easeIn' }, 450, { skippable: false });
      ball.setAlpha(0);
    },
  },
  {
    // A pigeon on the window ledge outside.
    every: [12000, 24000],
    run: async (ctx) => {
      const p = ctx.layerObj('pigeon');
      p.setPosition(PIGEON.x + 14, PIGEON.y - 18).setAlpha(0);
      await ctx.tween(p, { x: PIGEON.x, y: PIGEON.y, alpha: 1, ease: 'Sine.easeOut' }, 700, { skippable: false });
      for (let k = 0; k < 3; k++) {
        await ctx.wait(500 + Math.random() * 700);
        await ctx.tween(p, { y: PIGEON.y + 2, yoyo: true }, 120, { skippable: false });
      }
      await ctx.tween(p, { x: PIGEON.x + 24, y: PIGEON.y - 22, alpha: 0, ease: 'Sine.easeIn' }, 600, { skippable: false });
    },
  },
];
