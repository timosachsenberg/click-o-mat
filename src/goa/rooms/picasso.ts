import { Layer, type Facing, type HotspotDef, type LayerDef, type Rect, type RoomDef, type SvgImageAsset, type Vec2 } from '../../engine/types';
import type { ScriptContext } from '../../engine/ScriptContext';
import { musicFile } from '../music';
import { INK, circle, defs, ellipse, glow, grainDefs, grainOverlay, group, inked, line, linear, path, poly, rect, vignette } from '../../game/art/toon';
import {
  PAL,
  acUnit,
  aliCoaster,
  brokenStool,
  column,
  discoBall,
  djBooth,
  duct,
  exitDoor,
  flyer,
  heartStool,
  highTable,
  jukebox,
  metalShelf,
  navyStool,
  ouzoGlass,
  neonSign,
  overheadRack,
  picassoPainting,
  refrainBanner,
  slotMachine,
  tileFloor,
  wallClock,
  wcDoor,
  whiteboard,
} from '../art/props';
import { resetJukebox, turnCop } from '../jukebox';

// ---- layout ----------------------------------------------------------------------
// The Picasso, a basement bar (after the concept art in issue #5). Left: the
// toilet door up two steps, the DJ booth under a disco ball, the stairs out,
// the jukebox. Centre: a row of slot machines. Right: the counter runs
// diagonally from the back left into the room, with Ali behind it in front
// of the lit back bar (his ouzo on its coaster at his side), and the
// Partykiller on a bar stool in front of it, his back to us.
//
// Depth: the counter is one occluder (baseline 375) — Ali stands behind it
// at y=362, everybody else stays in front of its diagonal face (the walk
// area follows it). The bar stools, the front column and the front table
// are occluders at their feet.

const SCALING = { yTop: 300, scaleTop: 0.9, yBottom: 445, scaleBottom: 1.22 };
const scaleAt = (y: number) =>
  SCALING.scaleTop +
  (SCALING.scaleBottom - SCALING.scaleTop) * Math.max(0, Math.min(1, (y - SCALING.yTop) / (SCALING.yBottom - SCALING.yTop)));
/** Bar stools are sized so the Partykiller's seated hips meet the seat. */
const stoolScale = (y: number) => 0.647 * scaleAt(y);

/** The toilet landing: up two steps, so the player keeps the size they had
 *  at the bottom step instead of shrinking into the distance. */
const WC = { x0: 14, x1: 110, sill: 276, floor: 330 };
const onSteps = (x: number, y: number) => x < WC.x1 && y < WC.floor;

/** A layer whose art is drawn in room coordinates (translated into place). */
function roomLayer(id: string, depth: number, x: number, y: number, w: number, h: number, art: string): LayerDef {
  return { id, depth, x, y, w, h, svg: group(art, `translate(${-x} ${-y})`) };
}

function picassoBg(): string {
  const s: string[] = [];
  s.push(
    defs(
      grainDefs(41),
      linear('pcWall', 0, 30, 0, 300, [
        [0, '#9a4e2a'],
        [0.35, PAL.wall1],
        [0.8, '#eaa444'],
        [1, '#b8642a'],
      ]),
      linear('pcCeil', 0, 0, 0, 50, [
        [0, PAL.ceil0],
        [1, PAL.ceil1],
      ])
    )
  );
  s.push(rect(0, 0, 960, 304, { fill: 'url(#pcWall)' }));
  s.push(glow('pcWallHot', 520, 190, 360, '#ffe08a', 0.35, 140));
  s.push(inked(poly([[-10, -10], [970, -10], [970, 36], [-10, 54]]), 'url(#pcCeil)', 3));
  s.push(path('M-10 60L970 42', { stroke: PAL.wallShade, sw: 10, opacity: 0.5 }));
  s.push(tileFloor(300, 450, 960, 31));
  s.push(rect(0, 294, 960, 10, { fill: '#3a1e3a', stroke: INK, sw: 2 }));

  // Left: clock, toilet up two steps, DJ booth under the disco ball, flyer.
  s.push(wallClock(60, 90, 17));
  s.push(wcDoor(26, 68, 134, WC.sill, WC.floor));
  s.push(flyer(170, 128, 48, 60));
  s.push(djBooth(138, 112, 300));
  s.push(discoBall(194, 52, 82, 14));
  // Back column, the stairs out (the jukebox is its own layer), the air
  // conditioner, the drinks board.
  s.push(column(264, 46, 302, 20));
  s.push(exitDoor(284, 148, 54, 152));
  // The neon over the way out.
  s.push(neonSign(324, 104, 20));
  s.push(acUnit(402, 54, 98, 26));
  s.push(whiteboard(398, 150, 116, 70));
  // The genuine Picasso. (The slot machines are their own animated layer.)
  s.push(picassoPainting(528, 108, 44, 50));
  // Photos of the regulars, under the drinks board: decades of Stammgäste.
  ([[426, 232, -3, '#e8b890'], [456, 228, 2, '#c88a5e'], [486, 234, -2, '#f2c8a4']] as Array<[number, number, number, string]>).forEach(([px, py, rot, skin]) => {
    s.push(`<g transform="rotate(${rot} ${px + 11} ${py + 13})">` + rect(px, py, 22, 26, { fill: '#f4efe4', stroke: INK, sw: 1.4 }) + rect(px + 3, py + 3, 16, 15, { fill: '#5a4a6a' }) + `<circle cx="${px + 11}" cy="${py + 10}" r="4" fill="${skin}"/>` + path(`M${px + 5} ${py + 18}q6 -6 12 0`, { fill: '#2a2a3a' }) + `</g>`);
  });
  s.push(metalShelf(764, 70, 192, 228, 7));
  // The overhead rack above the counter.
  const ceil = (x: number) => 54 - ((x + 10) * 18) / 980;
  s.push(overheadRack(586, 980, ceil));
  // The duct leaves the back wall right of the vanishing point and runs
  // forward under the ceiling, out of the top right of the picture.
  s.push(duct([622, 62], [930, -60], 12, 38));

  s.push(glow('pcFloorPool', 560, 380, 300, '#ffc070', 0.22, 60));
  s.push(glow('pcDjPool', 194, 310, 110, '#4ae8ff', 0.18, 30));
  s.push(vignette('pcVig', 960, 450, 0.5, '#1e1040'));
  s.push(grainOverlay(960, 450));
  return s.join('');
}

/** The row of slot machines, as animation frames: screens shuffling,
 *  bulbs and buttons blinking. Rasterized with the room's assets. */
const SLOTS = { x: 490, y: 170, w: 290, h: 134 };
const SLOT_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({
  key: `picasso-slots-${f}`,
  width: SLOTS.w,
  height: SLOTS.h,
  svg: group(
    (
      [
        ['#5a2a9a', '#ff5ab4'],
        ['#d8602a', '#ffd34a'],
        ['#1e7a6a', '#5ae0a0'],
        ['#a82a3a', '#5ab4ff'],
      ] as Array<[string, string]>
    )
      .map(([body, trim], i) => slotMachine(520 + i * 58, 186, 54, 114, body, trim, 3 + i * 2, f))
      .join(''),
    `translate(${-SLOTS.x} ${-SLOTS.y})`
  ),
}));

/** The Wilde Hilde dances in front of the DJ booth; come too close and she grabs. */
const HILDE = { x: 190, y: 440 };
let lastGrab = -Infinity;

async function hildeGrabs(ctx: ScriptContext): Promise<void> {
  // A grab every so often is funny; every time would be a wall.
  if (Date.now() - lastGrab < 25000) return;
  lastGrab = Date.now();
  const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  ctx.sfx('deny');
  void ctx.animate('hilde', 'grab', 1600);
  await ctx.say('hilde', pick(['Na, Jungchen! Ein Tänzchen?', 'Hiergeblieben, Schnuckelchen!', 'So jung kommen wir nicht mehr zusammen!', 'Ich beiß nicht. Meistens.']));
  await ctx.playerSay('Hey, nicht angrapschen!');
  // Back out of reach.
  const p = ctx.player;
  await ctx.walkTo(ctx.activeCharId, p.x < HILDE.x ? 120 : 270, 392);
}

/** The counter, running from the back left to the front right. */
function picassoCounter(): string {
  const s: string[] = [];
  s.push(defs(linear('pcTop', 0, 304, 0, 360, [[0, '#e08a3a'], [1, '#a8501e']])));
  // End face (left), the planked front, the glossy top.
  s.push(inked(poly([[408, 318], [430, 304], [433, 358], [412, 372]]), PAL.woodDark, 2.5));
  s.push(inked(poly([[408, 318], [960, 360], [960, 446], [412, 372]]), '#9a5226', 3));
  for (let x = 412, i = 0; x <= 960; x += 26, i++) {
    const yb = 372 + ((x - 412) / 548) * 68;
    const yt = 318 + ((x - 408) / 552) * 42 + 6;
    if (i % 2) s.push(path(poly([[x, yt], [x + 26, yt + 2], [x + 26, yb + 3], [x, yb]]), { fill: '#b4642c' }));
    s.push(line([x, yt], [x, yb], '#4e2612', 1.6));
  }
  s.push(path('M412 362L960 432L960 446L412 372Z', { fill: '#2a1020', opacity: 0.55 }));
  s.push(inked('M402 316Q406 304 430 302L962 330L962 362L408 324Q400 322 402 316Z', 'url(#pcTop)', 3));
  s.push(path('M420 310L940 338', { stroke: '#ffd08a', sw: 3, opacity: 0.6 }));
  s.push(glow('pcCounterGlow', 690, 330, 220, '#ffe0a0', 0.3, 22));
  // On the counter: glasses, a bottle (the bowl of old pretzels is its own layer).
  for (const [x, y] of [[860, 344], [874, 346], [888, 347]] as Array<[number, number]>) {
    s.push(inked(`M${x - 4} ${y - 14}h8l-1 14h-6z`, '#d8eef4', 1.4));
  }
  s.push(inked('M926 350V322h8V312h4V322h8V350z', '#8a2a1a', 1.6));
  s.push(rect(927, 330, 18, 8, { fill: '#f4f0e6', stroke: INK, sw: 1 }));
  s.push(ellipse(560, 328, 13, 4, { fill: '#e8dcc0', stroke: INK, sw: 1.4 }));
  s.push(ellipse(560, 326.5, 9, 2.2, { fill: '#a8988a' }));
  // Bar clutter: an ashtray, a dice cup, a stack of beer mats.
  s.push(ellipse(478, 316, 10, 3.4, { fill: '#c8c8d0', stroke: INK, sw: 1.4 }) + ellipse(478, 315, 6, 1.8, { fill: '#5a5a6a' }) + path('M474 313l8 -3', { stroke: '#f4efe4', sw: 1.6 }));
  s.push(inked('M604 330l2 -14h10l2 14z', '#6a3a1e', 1.6) + circle(624, 329, 2.4, { fill: '#f4efe4', stroke: INK, sw: 0.8 }) + circle(630, 331, 2.4, { fill: '#f4efe4', stroke: INK, sw: 0.8 }));
  for (let k = 0; k < 4; k++) s.push(inked(`M812 ${346 - k * 2.2}l14 1l-1 3l-14 -1z`, k % 2 ? '#f4efe4' : '#d8322a', 1));
  s.push(aliCoaster(OUZO.coaster.x, OUZO.coaster.y));
  return s.join('');
}

/** Yesterday's pretzels, crumbled to bits in the bowl on the counter. */
function pretzelBits(): string {
  const s: string[] = [];
  for (const [x, y, r] of [[553, 324, -20], [560, 322, 15], [567, 325, 40], [557, 326, 70]] as Array<[number, number, number]>) {
    s.push(`<g transform="rotate(${r} ${x} ${y})">` + path(`M${x - 4} ${y}q2 -4 4 0q2 -4 4 0`, { stroke: INK, sw: 3.4 }) + path(`M${x - 4} ${y}q2 -4 4 0q2 -4 4 0`, { stroke: '#a85a22', sw: 2 }) + `</g>`);
  }
  for (const [x, y] of [[554, 322.5], [561, 320.6], [566, 323.5]] as Array<[number, number]>) s.push(circle(x, y, 0.6, { fill: '#ffffff' }));
  for (const [x, y] of [[550, 326], [556, 324.5], [563, 326.5], [569, 324], [552, 323.5], [565, 322]] as Array<[number, number]>) s.push(circle(x, y, 1, { fill: '#c8803a' }));
  return s.join('');
}

/** By hand it's hopeless: the crumbs trickle through your fingers. */
async function takeCrumbs(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('kruemelVersucht');
  await ctx.playerSay('Ich greif rein ... und die Krümel rieseln mir durch die Finger.');
  await ctx.playerSay('Ich bräuchte irgendwas zum Reinfüllen. Eine Tüte, einen Hut, irgendwas.');
  // The beanie on the player's own head is the obvious idea — and why not.
  if (!ctx.hasItem('muetze')) {
    await ctx.once('eigeneMuetze', async () => {
      await ctx.playerSay('Meine eigene Mütze? Die ist gestrickt. Da rieseln die Krümel unten gleich wieder raus.');
      await ctx.playerSay('Und mit Brezelsalz in den Haaren geh ich nicht auf eine Goa.');
    });
  }
  if (!ctx.hasItem('muetze')) await ctx.say('ali', 'Eine Tüte hab ich nicht, mein Lieber. Wir sind hier kein Bäcker.');
}

/** The cap makes a fine crumb bag. */
async function fillCap(ctx: ScriptContext): Promise<void> {
  ctx.removeItem('muetze');
  ctx.addItem('muetzekruemel');
  ctx.setFlag('brezelTaken');
  await ctx.repaint();
  await ctx.playerSay('Krümel rein in die Mütze. Die Burschis haben sie mit weniger gefüllt.');
  await ctx.say('ali', 'Die Brezeln von der Silvesterparty? Nimm ruhig mit, mein Lieber. Härter ist nur der Partykiller.');
}

/** A pogo stick leaning against the back column (room coordinates). */
function pogoArt(): string {
  return [
    path('M236 304L254 232', { stroke: INK, sw: 5 }),
    path('M236 304L254 232', { stroke: '#3aa8c8', sw: 3 }),
    path('M244 234L264 238', { stroke: INK, sw: 5 }),
    path('M244 234L264 238', { stroke: '#d8322a', sw: 3 }),
    path('M236 288l9 2M238 280q6 2 4 4t3 4t3 4', { stroke: '#c8c8d0', sw: 2.2 }),
    path('M233 282L247 285', { stroke: INK, sw: 4 }),
    circle(236, 305, 3, { fill: '#2a2a2a' }),
  ].join('');
}

/** In goes the 25-cent coin — and stays stuck, the credit with it. */
async function insertCoin(ctx: ScriptContext): Promise<void> {
  ctx.removeItem('cent25');
  ctx.setFlag('jukeboxCredit');
  ctx.sfx('deny');
  await ctx.playerSay('Ich werf die 25 Cent ein ... und die Münze steckt fest.');
  await ctx.say('ali', 'Dann hast du jetzt nen Musikabo, mein Lieber.');
  await ctx.dialog('jukebox');
}

/** Spots of light the disco ball throws round the DJ corner (a layer an ambient moves). */
function discoLights(): string {
  const cols = ['#4ae8ff', '#ff5ab4', '#ffe23a', '#8aff5a'];
  let s = '';
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 22; i++) {
    const x = 90 + r() * 300;
    const y = 60 + r() * 250;
    const c = cols[i % 4];
    s += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${(4 + r() * 4).toFixed(1)}" ry="${(3 + r() * 3).toFixed(1)}" fill="${c}" opacity="0.5"/>`;
  }
  return s;
}

/** Ribbons on the air conditioner's vent, fluttering: two frames. */
const AC_RIBBONS: SvgImageAsset[] = [0, 1].map((f) => ({
  key: `picasso-ribbons-${f}`,
  width: 70,
  height: 22,
  svg: [10, 26, 42, 58].map((x, i) => `<path d="M${x} 0q${(i + f) % 2 ? 5 : -5} 7 0 12t${(i + f) % 2 ? -3 : 3} 8" fill="none" stroke="${i % 2 ? '#ff5ab4' : '#4ae8ff'}" stroke-width="2" stroke-linecap="round"/>`).join(''),
}));

/** Where Ali's ouzo stands: on his coaster, or in front of the Partykiller. */
const OUZO = { coaster: { x: 772, y: 338 }, cop: { x: 684, y: 332 } };

// ---- scripts ---------------------------------------------------------------------

/** "Ich zeig das an": the Partykiller turns round to object — while awake. */
async function anzeige(ctx: ScriptContext, line: string): Promise<boolean> {
  if (ctx.flag('copAsleep')) return false;
  turnCop(ctx, true);
  await ctx.say('cop', line);
  turnCop(ctx, false);
  return true;
}

/** Hands off Ali's ouzo — unless the refrain has everybody's eyes shut. */
async function takeOuzo(ctx: ScriptContext): Promise<void> {
  if (ctx.flag('ouzoEmpty')) {
    await ctx.playerSay('Leer. Ali füllt den bestimmt gleich wieder auf.');
    return;
  }
  if (!ctx.flag('refrain')) {
    if (await anzeige(ctx, 'Zugriff auf fremdes Anisgetränk. Hab ich gesehen. Ist notiert.')) {
      await ctx.say('ali', 'Der bleibt hier.');
    } else {
      await ctx.say('ali', 'Der bleibt hier, mein Lieber.');
    }
    return;
  }
  ctx.setFlag('ouzoAt', 'player');
  ctx.addItem('ouzo');
  await ctx.repaint();
}

/** Put the ouzo down on the counter right in front of the Partykiller. */
async function serveOuzo(ctx: ScriptContext): Promise<void> {
  ctx.removeItem('ouzo');
  if (!ctx.flag('refrain')) {
    ctx.setFlag('ouzoAt', 'coaster');
    await ctx.repaint();
    await ctx.say('ali', 'Der bleibt hier.');
    return;
  }
  ctx.setFlag('ouzoAt', 'cop');
  ctx.sfx('open');
  await ctx.repaint();
  await ctx.playerSay('Direkt vor die Nase. Wer kann da widerstehen...');
}

/** Out of the door, any time: the password only matters at the forest. */
async function leave(ctx: ScriptContext): Promise<void> {
  ctx.sfx('open');
  if (ctx.flag('password')) {
    await ctx.once('leftPicasso', async () => {
      await ctx.playerSay('Folge dem Bass. Chakabunga. Los geht’s!');
    });
  }
  await ctx.goToRoom('doener', 'picasso');
}

/** The Zocker-Hocker: the rickety stool at the counter, right in front of
 *  the slot machines. Sit on it and it collapses; among the debris lies its
 *  worm-eaten leg. */
const RICKETY = { x: 522, floor: 398 };

async function sitDown(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay('Einmal Probesitzen auf dem Zocker-Hocker. Vielleicht bringt er Glück.');
  ctx.place(ctx.activeCharId, RICKETY.x, RICKETY.floor + 8, 'up');
  await ctx.wait(500);
  ctx.setFlag('stoolBroken');
  ctx.sfx('deny');
  ctx.shake(350, 0.012);
  await ctx.repaint();
  await ctx.playerSay('*KRACH!*');
  await ctx.playerSay('Autsch. Mein Steißbein. So viel zum Glück.');
  await ctx.walkTo(ctx.activeCharId, RICKETY.x - 58, 412);
  ctx.face(ctx.activeCharId, 'right');
  if (!(await anzeige(ctx, 'Sachbeschädigung! Und Ruhestörung! Verdacht auf Linksextremismus. Ist notiert!'))) {
    await ctx.playerSay('Gut, dass der Partykiller schläft.');
  }
  await ctx.say('ali', 'Der Zocker-Hocker! Auf dem hat eh noch nie einer gewonnen, mein Lieber. Ist verflucht und hat Würmer.');
  await ctx.playerSay('Eins der Beine ist ganz durchlöchert. Man hört die Holzwürmer knuspern.');
}

async function takeLeg(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('legTaken');
  ctx.addItem('stuhlbein');
  await ctx.repaint();
  await ctx.playerSay('Ein wurmstichiges Stuhlbein. Die Holzwürmer darin haben Hunger. Großen Hunger.');
}

// ---- hotspots --------------------------------------------------------------------

function at(id: string, name: string, r: Rect, walkTo: Vec2, facing: Facing, rest: Partial<HotspotDef>): HotspotDef {
  return { id, name, rect: r, walkTo, facing, ...rest };
}

const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const P = (x: number, y: number): Vec2 => ({ x, y });

function box(x0: number, y0: number, x1: number, y1: number): Vec2[] {
  return [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
}

const HOTSPOTS: HotspotDef[] = [
  at('wc', 'Klotür', R(20, 128, 80, 148), P(58, 282), 'up', {
    defaultVerb: 'open',
    on: {
      lookat: 'Das Picasso-Klo – hier durfte ich bereits ein ganz besonderes Naturschauspiel bestaunen: die legendären Picassokaskaden.',
      open: async (ctx) => {
        ctx.sfx('deny');
        await ctx.playerSay('Klemmt.');
        await ctx.say('ali', 'Kennst du meinen Cousin Ali Baba? Hat zu oft "Sesam, schliesse dich" gesagt.');
        await ctx.playerSay('Ich muss eh nicht.');
      },
      push: 'Ich muss eh nicht.',
      close: 'Ist zu. Ist auch besser so.',
    },
  }),
  at('steps', 'Stufen', R(8, 276, 108, 54), P(60, 338), 'up', {
    on: { lookat: 'Zwei Stufen. Der Höhepunkt jeder Nacht im Picasso.' },
  }),
  at('clock', 'Uhr', R(40, 70, 40, 40), P(60, 338), 'up', {
    on: { lookat: 'Kurz vor neun. Im Wald wummert es bestimmt schon.' },
  }),
  at('flyer', 'Flyer', R(166, 124, 56, 68), P(194, 326), 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('„GOA IM WALD – Vollmond“. Ort: drei Fragezeichen.');
        await ctx.playerSay('Wer’s wissen muss, weiß es. Ali weiß es.');
      },
      pickup: async (ctx) => {
        if (!(await anzeige(ctx, 'Wildes Plakatieren wird auch beim Abhängen bestraft!'))) {
          await ctx.playerSay('Der bleibt hängen. Für die Nächsten.');
        }
      },
    },
  }),
  at('discoball', 'Discokugel', R(176, 54, 36, 44), P(194, 326), 'up', {
    on: { lookat: 'Eine Discokugel. Für die wilde Hilde.' },
  }),
  at('pogo', 'Pogo-Stick', R(232, 226, 30, 80), P(240, 328), 'up', {
    defaultVerb: 'pickup',
    visible: (state) => !state.getFlag('pogoTaken'),
    on: {
      lookat: 'Ein Pogo-Stick, an die Säule gelehnt. Ein Überbleibsel der Neunziger-Party. Oder der Neunziger.',
      pickup: async (ctx) => {
        ctx.setFlag('pogoTaken');
        ctx.addItem('pogostick');
        await ctx.repaint();
        await ctx.say('ali', 'Nimm ihn mit, mein Lieber. Bevor Hilde wieder durchs Picasso springt.');
      },
      use: 'Hier drin? Ich würde mir den Kopf an der Lüftung stoßen.',
    },
  }),
  at('dj', 'DJ-Pult', R(136, 200, 116, 100), P(194, 326), 'up', {
    on: {
      lookat: 'Zwei CD Player. Hier legte der legendäre DJ Freddi auf. Kopfhörer und Mischpult waren nur Zierde.',
      use: async (ctx) => {
        if (!(await anzeige(ctx, 'Musik? Um diese Uhrzeit? Ruhestörung!'))) {
          await ctx.playerSay('Ohne DJ bleibt uns nur die Jukebox.');
        }
      },
      pickup: 'Die Goa hat bestimmt schon ne bessere Anlage.',
    },
  }),
  {
    id: 'hilde',
    name: 'Wilde Hilde',
    actor: 'hilde',
    walkTo: P(262, 430),
    facing: 'left',
    defaultVerb: 'talkto',
    on: {
      lookat: 'Die Wilde Hilde. Tanzt seit 1979 ununterbrochen. Die Musik ist dabei optional.',
      talkto: async (ctx) => {
        await ctx.playerSay('Guten Abend!');
        await ctx.say('hilde', 'Komm her, Jungchen, ich zeig dir den Discofox!');
        await ctx.playerSay(ctx.flag('wormholeUsed') ? 'Ich such eigentlich nur das Passwort für die Goa im Wald.' : 'Ich such eigentlich nur die Goa im Wald.');
        await ctx.say('hilde', 'Goa? Früher hieß das Dorfdisco.');
      },
      pickup: 'Sie würde es mögen. Genau deshalb nicht.',
      push: 'Die grabscht zurück. Ich hab’s gesehen.',
    },
    onItem: {
      give: {
        euro: async (ctx) => {
          await ctx.say('hilde', 'Für mich? Sehe ich aus wie ein leichtes Mädchen? Behalt dein Geld, Schnuckelchen. Ein Tanz reicht.');
        },
      },
    },
  },
  at('column', 'Säule', R(100, 0, 46, 410), P(160, 404), 'left', {
    on: {
      lookat: 'Eine Säule. Antikes Griechenland, sagt Ali.',
      push: 'Ich bin doch nicht lebensmüde!',
    },
  }),
  at('table', 'Stehtisch', R(0, 330, 96, 118), P(120, 404), 'left', {
    on: { lookat: 'Ein Stehtisch. Für Stammgäste bedeutet der mehr Ergonomie.' },
  }),
  at('door', 'Ausgang', R(280, 142, 62, 158), P(311, 322), 'up', {
    defaultVerb: 'open',
    on: {
      lookat: 'Raus auf die Straße. Da vorne die Dönerbude, dann das Epplehaus, dann der Neckar.',
      open: leave,
      use: leave,
      close: 'Die Tür oben ist zu. Ich bin ja noch hier unten.',
    },
  }),
  at('jukebox', 'Jukebox', R(348, 180, 60, 120), P(376, 324), 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Eine Jukebox. Draufgeklebt: „Ein Lied: 25 Cent.“');
        if (ctx.flag('jukeboxCredit')) await ctx.playerSay('Meine Münze steckt immer noch drin. Das Abo gehört mir.');
      },
      use: async (ctx) => {
        if (ctx.flag('jukeboxCredit')) {
          await ctx.dialog('jukebox');
        } else if (ctx.hasItem('cent25')) {
          await insertCoin(ctx);
        } else {
          await ctx.playerSay('Ein Lied: 25 Cent. Hab ich nicht.');
        }
      },
      push: 'Aua!',
    },
    onItem: {
      use: {
        cent25: insertCoin,
        euro: 'Die nimmt nur 25 Cent. Und die zwei Euro sind eh verplant.',
      },
    },
  }),
  at('ac', 'Klimaanlage', R(400, 52, 102, 72), P(402, 396), 'up', {
    on: {
      lookat: 'Eine Klimaanlage. Sie verwirbelt die warme, rauchige Luft.',
      use: async (ctx) => {
        if (!(await anzeige(ctx, 'Finger weg von der Haustechnik! Anzeige ist raus!'))) {
          await ctx.playerSay('Die macht eh, was sie will.');
        }
      },
    },
  }),
  at('board', 'Getränkekarte', R(396, 148, 120, 74), P(402, 396), 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Energydrinks, je zwei Euro inklusive Pfand:');
        await ctx.playerSay('Red Cow, Flying Pony und Magic Woman.');
        await ctx.playerSay('Die freie Getränkewahl. Herrlich.');
      },
      pickup: 'Die Karte gehört an die Wand. Sagt die Karte.',
    },
  }),
  at('fotos', 'Fotos', R(422, 224, 92, 42), P(402, 396), 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Fotos von Stammgästen. Dauerwellen, Schnurrbärte, Schulterpolster.');
        await ctx.playerSay('Auf einem: die junge Hilde. Auf einem anderen ein junger Polizist, der lächelt verschmitzt. Hat Handschellen in der Hand. Mehr will ich nicht wissen.');
      },
      pickup: 'Die hängen hier seit Jahrzehnten. Die Wand dahinter ist vermutlich noch weiss.',
    },
  }),
  at('painting', 'Gemälde', R(520, 100, 60, 66), P(520, 404), 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Ein Gesicht, von vorne und von der Seite gleichzeitig.');
        await ctx.say('ali', 'Ein echter Picasso, mein Lieber. Deshalb heißt der Laden so.');
        await ctx.playerSay('Signiert mit „P.“ in Kugelschreiber.');
      },
      pickup: async (ctx) => {
        if (!(await anzeige(ctx, 'Halt STOPP! Kunstraub!'))) {
          await ctx.playerSay('Quatsch - ich klau doch keinen Picasso. Nicht mal einen falschen.');
        }
      },
    },
  }),
  at('neon', 'Leuchtschrift', R(280, 82, 88, 32), P(311, 322), 'up', {
    on: { lookat: '„Picasso“. Das zweite S flackert seit Jahren. Niemand traut sich, es zu reparieren.' },
  }),
  at('slots', 'Spielautomaten', R(518, 184, 234, 116), P(600, 412), 'up', {
    on: {
      lookat: 'Vier Spielautomaten. Sie blinken mich an, als hätte ich Geld.',
      use: async (ctx) => {
        if (ctx.hasItem('euro')) await ctx.playerSay('Die wollen Geld. Ich hab nur die zwei Euro, und die sind verplant.');
        else await ctx.playerSay('Ohne Geld spielen die nicht mit mir.');
      },
      push: async (ctx) => {
        if (!(await anzeige(ctx, 'Sachbeschädigung! Anzeige ist raus!'))) {
          await ctx.playerSay('Sie geben nichts her. Typisch.');
        }
      },
    },
    onItem: {
      use: {
        euro: async (ctx) => {
          await ctx.playerSay('Nee. Die zwei Euro verzocke ich nicht.');
          await ctx.playerSay('Die sind für was Wichtiges.');
        },
      },
    },
  }),
  at('shelf', 'Regal', R(758, 62, 202, 238), P(760, 436), 'up', {
    on: {
      lookat: 'Flaschen, Gläser, Einmachgläser mit Unbekanntem. Und kein Energydrink außer Magic Woman.',
      pickup: 'Da komme ich nicht ran. Und das ist auch besser so.',
    },
  }),
  at('rack', 'Thekenüberbau', R(586, 92, 374, 66), P(700, 430), 'up', {
    on: {
      lookat: 'Ein Überbau voller Gläser. Und Bierkrüge, die seit der WM 2006 keiner mehr runtergeholt hat.',
      pickup: 'Zu hoch. Und Ali zählt die Gläser jeden Abend.',
    },
  }),
  at('counter', 'Tresen', R(408, 304, 552, 56), P(500, 404), 'up', {
    on: { lookat: 'Der Tresen. Klebt an genau den richtigen Stellen.' },
  }),
  at('brezel', 'Brezelkrümel', R(544, 314, 32, 18), P(560, 412), 'up', {
    defaultVerb: 'pickup',
    visible: (state) => !state.getFlag('brezelTaken'),
    on: {
      lookat: 'Eine Schale mit zerbröselten Brezeln. Von gestern? Oder von 1998. Bei Ali weiß man das nie.',
      pickup: takeCrumbs,
      use: 'Reinbeißen? Damit könnte man Nägel einschlagen.',
    },
    onItem: { use: { muetze: fillCap } },
  }),
  at('rickety', 'Zocker-Hocker', R(504, 334, 38, 66), P(492, 414), 'up', {
    defaultVerb: 'use',
    visible: (state) => !state.getFlag('stoolBroken'),
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Der Zocker-Hocker. Direkt vor den Spielautomaten, blank gesessen von Generationen von Pechvögeln.');
        await ctx.playerSay(ctx.easyMode ? 'Er wackelt schon, wenn man ihn nur anschaut. Und irgendwas knuspert darin.' : 'Er wackelt schon, wenn man ihn nur anschaut.');
      },
      use: sitDown,
      pickup: 'Den schlepp ich nicht rum. Der fällt ja schon beim Angucken auseinander.',
      push: 'Er schwankt bedenklich. Die Katze in mir würde ihn gerne umwerfen.',
    },
  }),
  at('debris', 'Hockertrümmer', R(494, 378, 62, 26), P(492, 414), 'up', {
    visible: (state) => !!state.getFlag('stoolBroken'),
    on: {
      lookat: 'Was vom Zocker-Hocker übrig ist. Ruhe in Spänen.',
      pickup: 'Brennholz brauch ich nicht. Nur das eine Bein.',
      use: 'Draufsetzen und nen Speissen im Po riskieren? Nicht mit mir.',
    },
  }),
  at('leg', 'wurmstichiges Stuhlbein', R(RICKETY.x + 2, RICKETY.floor - 6, 34, 16), P(RICKETY.x + 22, 414), 'up', {
    defaultVerb: 'pickup',
    visible: (state) => !!state.getFlag('stoolBroken') && !state.getFlag('legTaken'),
    on: {
      lookat: 'Das Bein vom Hocker. Löchrig wie ein Emmentaler. Drinnen knuspert es.',
      pickup: takeLeg,
    },
  }),
  at('ouzo', 'Alis Ouzo', R(758, 314, 28, 30), P(770, 436), 'up', {
    defaultVerb: 'pickup',
    visible: (state) => (state.getFlag<string>('ouzoAt') ?? 'coaster') === 'coaster',
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Alis persönlicher Ouzo. Der Untersetzer sagt: „ALI. FINGER WEG.“');
        if (ctx.flag('ouzoEmpty')) await ctx.playerSay('Gerade leer. Nicht mehr lange.');
      },
      pickup: takeOuzo,
      use: 'Anis? Nein danke. Außerdem gehört er Ali.',
    },
  }),
  at('copspot', 'Tresen vor dem Partykiller', R(668, 316, 34, 28), P(690, 430), 'up', {
    visible: (state) => !state.getFlag('copAsleep'),
    on: {
      lookat: async (ctx) => {
        if (ctx.flag('ouzoAt') === 'cop') await ctx.playerSay('Da steht Alis Ouzo. Direkt vor seiner Nase.');
        else await ctx.playerSay('Ein Stück Tresen direkt vor dem Partykiller. Leer.');
      },
    },
    onItem: { use: { ouzo: serveOuzo } },
  }),
  at('ali', 'Ali', R(696, 236, 50, 84), P(705, 428), 'up', {
    defaultVerb: 'talkto',
    on: {
      lookat: 'Ali. Wirt, Barmann, Seelsorger. Eine Legende.',
      talkto: async (ctx) => {
        await ctx.dialog('ali');
      },
      pickup: 'Ali gibt.',
    },
    onItem: {
      give: {
        euro: async (ctx) => {
          await ctx.say('ali', 'Wofür? Erst bestellen, mein Lieber.');
          await ctx.dialog('ali-order');
        },
        magicwoman: async (ctx) => {
          await ctx.say('ali', 'Ja, mein Lieber, trink aus, die Energie brauchst du später noch. Zwinker, zwinker.');
          ctx.face('ali', 'down');
          await ctx.animate('ali', 'wink', 1800);
        },
        dose: async (ctx) => {
          ctx.removeItem('dose');
          await ctx.say('ali', 'Leer? Sehr gut, mein Lieber. Pfand zurück.');
          ctx.addItem('cent25');
        },
        ouzo: async (ctx) => {
          ctx.removeItem('ouzo');
          ctx.setFlag('ouzoAt', 'coaster');
          await ctx.repaint();
          await ctx.say('ali', 'Na also. Der bleibt hier.');
        },
      },
    },
  }),
  at('cop', 'Partykiller', R(612, 280, 58, 132), P(566, 424), 'right', {
    defaultVerb: 'talkto',
    on: {
      lookat: async (ctx) => {
        if (ctx.flag('copAsleep')) {
          await ctx.playerSay('Er schläft. Arme verschränkt, Mütze auf. Schnarcht im Dienstton.');
          return;
        }
        if (ctx.flag('refrain')) {
          await ctx.playerSay('Augen zu, Hand ausgestreckt. Er wartet auf ein Glas.');
          return;
        }
        await ctx.playerSay('Der einzige andere Gast. Ein Polizist im Ruhestand, noch in Uniform.');
        if (ctx.flag('knowsPartykiller')) await ctx.playerSay('Der Partykiller. Er zeigt immer noch alles an.');
      },
      talkto: async (ctx) => {
        if (ctx.flag('copAsleep')) {
          await ctx.playerSay('Den weck ich bestimmt nicht.');
          return;
        }
        turnCop(ctx, true);
        await ctx.dialog('cop');
        turnCop(ctx, false);
      },
      push: async (ctx) => {
        if (!(await anzeige(ctx, 'Körperverletzung! Versuchte! Anzeige ist raus!'))) {
          await ctx.playerSay('Bloß nicht. Schlafende Polizisten soll man liegen lassen.');
        }
      },
      pull: async (ctx) => {
        if (!(await anzeige(ctx, 'Widerstand gegen ... äh ... mich!'))) {
          await ctx.playerSay('Bloß nicht. Schlafende Polizisten soll man liegen lassen.');
        }
      },
      pickup: async (ctx) => {
        // His cap would make a crumb bag too — but it's a cop's cap.
        if (ctx.flag('refrain') && !ctx.flag('copAsleep')) {
          await ctx.playerSay('Augen zu, Hand ausgestreckt. Aber an seine Dienstmütze geh ich trotzdem nicht. So was merkt der auch mit geschlossenen Augen.');
          return;
        }
        if (await anzeige(ctx, 'Finger weg von meiner Dienstmütze! Versuchter Diebstahl! Anzeige ist raus!')) {
          await ctx.playerSay('Ich wollte doch nur ... ach, vergiss es.');
          return;
        }
        await ctx.playerSay('Ihn mitnehmen? Der ist schwerer, als er aussieht. Und er sieht schwer aus.');
        await ctx.playerSay('Und seine Dienstmütze? Der schläft zwar, aber ich bin ja nicht lebensmüde!');
      },
    },
    onItem: {
      give: {
        euro: async (ctx) => {
          if (await anzeige(ctx, 'Bestechung eines Beamten? Ich zeig das an!')) {
            await ctx.playerSay('Er zeigt wirklich alles an.');
          } else {
            await ctx.playerSay('Der schläft. Die zwei Euro behalte ich.');
          }
        },
        magicwoman: async (ctx) => {
          if (!(await anzeige(ctx, 'Energydrinks? Im Dienst? Ich bin nie außer Dienst.'))) {
            await ctx.playerSay('Der schläft. Die Energie brauch ich selbst.');
          }
        },
        ouzo: serveOuzo,
      },
      use: { ouzo: serveOuzo },
    },
  }),
];

// ---- room ------------------------------------------------------------------------

export const picassoRoom: RoomDef = {
  id: 'picasso',
  name: 'Picasso',

  layers: [
    { id: 'bg', depth: Layer.BEHIND, svg: picassoBg() },
    { id: 'slots', depth: Layer.BEHIND, x: SLOTS.x, y: SLOTS.y, anim: 'picasso-slots' },
    // The disco ball's light spots, the AC's ribbons, the neon's bad contact.
    { id: 'disco', depth: Layer.BEHIND, x: 0, y: 0, w: 960, h: 450, svg: discoLights(), alpha: 0.7 },
    { id: 'ribbons', depth: Layer.BEHIND, x: 416, y: 80, anim: 'picasso-ribbons' },
    { id: 'neonDim', depth: Layer.BEHIND, x: 284, y: 84, w: 82, h: 30, svg: '<rect width="82" height="30" rx="6" fill="#3a1e3a"/>', alpha: 0 },
    roomLayer('counter', 375, 396, 296, 566, 154, picassoCounter()),
    { id: 'brezel', depth: 375, x: 540, y: 310, w: 40, h: 22, svg: group(pretzelBits(), 'translate(-540 -310)'), visible: (state) => !state.getFlag('brezelTaken') },
    // Ali's ouzo: on its coaster (full or empty), or in front of the guest.
    {
      id: 'ouzoCoaster',
      depth: 375,
      x: OUZO.coaster.x - 10,
      y: OUZO.coaster.y - 20,
      w: 20,
      h: 22,
      svg: (state) => ouzoGlass(10, 18, !state.getFlag('ouzoEmpty')),
      visible: (state) => (state.getFlag<string>('ouzoAt') ?? 'coaster') === 'coaster',
    },
    {
      id: 'ouzoCop',
      depth: 375,
      x: OUZO.cop.x - 10,
      y: OUZO.cop.y - 20,
      w: 20,
      h: 22,
      svg: ouzoGlass(10, 18, true),
      visible: (state) => state.getFlag('ouzoAt') === 'cop',
    },
    // The jukebox (lit while a song plays) and the refrain's lyrics.
    { id: 'jukebox', depth: Layer.BEHIND, x: 340, y: 176, w: 76, h: 130, svg: (state) => group(jukebox(352, 52, 300, !!state.getFlag('song')), 'translate(-340 -176)') },
    {
      id: 'refrain',
      depth: Layer.FRONT,
      x: 220,
      y: 8,
      w: 520,
      h: 74,
      svg: group(refrainBanner(480, 14), 'translate(-220 -8)'),
      visible: (state) => !!state.getFlag('refrain'),
    },
    { id: 'pogo', depth: Layer.BEHIND, x: 226, y: 220, w: 44, h: 92, svg: group(pogoArt(), 'translate(-226 -220)'), visible: (state) => !state.getFlag('pogoTaken') },
    // The Zocker-Hocker in front of the slot machines — whole, or collapsed.
    {
      id: 'rickety',
      depth: 399,
      x: 486,
      y: 300,
      w: 72,
      h: 108,
      svg: (state) =>
        group(
          state.getFlag('stoolBroken')
            ? brokenStool(RICKETY.x, RICKETY.floor, stoolScale(RICKETY.floor), !state.getFlag('legTaken'))
            : heartStool(RICKETY.x, RICKETY.floor, stoolScale(RICKETY.floor), true, true),
          'translate(-486 -300)'
        ),
    },

    // He sits facing the counter, so his stool's backrest is in front of him.
    roomLayer('copStool', 414, 600, 300, 82, 118, heartStool(640, 413, stoolScale(413), true)),
    roomLayer('stool3', 441, 766, 326, 86, 120, heartStool(808, 440, stoolScale(440), true)),
    roomLayer('stool4', 450, 886, 330, 74, 120, heartStool(930, 449, stoolScale(449), true)),
    roomLayer('frontColumn', 428, 66, -6, 116, 438, column(122, -4, 428, 40)),
    roomLayer('frontTable', 447, -16, 330, 150, 120, highTable(40, 447, 352, 48) + navyStool(100, 449, 0.86)),
  ],

  walkArea: [
    { x: 14, y: 330 },
    { x: 18, y: WC.sill + 2 },
    { x: 98, y: WC.sill + 2 },
    { x: 108, y: 316 },
    // Clear of the counter's end: it is one occluder (baseline 375), so
    // nobody may overlap it from the side until they are in front of it.
    { x: 380, y: 316 },
    { x: 380, y: 378 },
    { x: 396, y: 386 },
    { x: 940, y: 446 },
    { x: 14, y: 446 },
  ],
  holes: [
    box(100, 414, 144, 430), // front column
    box(14, 434, 126, 446), // front table + stool
    box(504, 390, 540, 404), // stools at the counter (the first is the Zocker-Hocker, later its debris)
    box(618, 402, 662, 420),
    box(788, 428, 828, 446),
    box(HILDE.x - 20, HILDE.y - 8, HILDE.x + 20, HILDE.y + 6), // Hilde
  ],
  // Perspective, except on the toilet steps: there the player climbs rather
  // than walks away from us, so they keep their size.
  scaling: (x, y) => scaleAt(onSteps(x, y) ? WC.floor : y),

  music: 'pub-theme',

  // The slot machines' animation frames.
  assets: {
    audio: [musicFile('pub-theme')],
    svgImages: [...SLOT_FRAMES, ...AC_RIBBONS],
    anims: [
      { key: 'picasso-slots', textures: SLOT_FRAMES.map((f) => f.key), frameRate: 4 },
      { key: 'picasso-ribbons', textures: AC_RIBBONS.map((f) => f.key), frameRate: 5 },
    ],
  },

  // Too close to Hilde and she grabs.
  regions: [
    {
      id: 'hilde',
      polygon: [
        P(HILDE.x - 46, HILDE.y - 4),
        P(HILDE.x - 30, HILDE.y - 20),
        P(HILDE.x + 30, HILDE.y - 20),
        P(HILDE.x + 46, HILDE.y - 4),
        P(HILDE.x + 46, HILDE.y + 10),
        P(HILDE.x - 46, HILDE.y + 10),
      ],
      onEnter: hildeGrabs,
    },
  ],

  entries: {
    door: { x: 362, y: 326, facing: 'down' },
  },

  actors: [
    { id: 'ali', x: 720, y: 362, facing: 'down' },
    { id: 'cop', x: 640, y: 413, facing: 'up' },
    { id: 'hilde', x: HILDE.x, y: HILDE.y, facing: 'down' },
  ],

  // Nobody walks off with Ali's ouzo: leaving mid-refrain puts it back.
  async onExit(ctx) {
    if (ctx.hasItem('ouzo')) ctx.removeItem('ouzo');
    if (ctx.flag('ouzoAt') !== 'coaster') ctx.setFlag('ouzoAt', 'coaster');
    ctx.setFlag('refrain', false);
  },

  async onEnter(ctx) {
    await resetJukebox(ctx);
    if (ctx.flag('introDone')) return;
    ctx.setFlag('introDone');
    await ctx.wait(400);
    await ctx.playerSay('Das Picasso. Bar, Institution, lebendes Kunstwerk.');
    await ctx.playerSay('Zwei Euro hab ich noch. Das muss reichen.');
  },

  ambients: [
    {
      // The disco ball's spots wander across the wall.
      every: [50, 150],
      run: async (ctx) => {
        const d = ctx.layerObj('disco');
        await ctx.tween(d, { x: 46, y: 6, alpha: 0.85, ease: 'Sine.easeInOut' }, 4200, { skippable: false });
        await ctx.tween(d, { x: -30, y: -4, alpha: 0.5, ease: 'Sine.easeInOut' }, 4600, { skippable: false });
      },
    },
    {
      // The neon sign's second S has a loose contact.
      every: [2500, 7000],
      run: async (ctx) => {
        const n = ctx.layerObj('neonDim');
        for (const a of [0.6, 0, 0.45, 0]) await ctx.tween(n, { alpha: a }, 80, { skippable: false });
      },
    },
    {
      // The Partykiller keeps a running commentary on everybody's misdeeds.
      every: [9000, 16000],
      run: async (ctx) => {
        if (ctx.busy || ctx.flag('copAsleep') || ctx.flag('song')) return;
        const lines = [
          'Ruhestörung. Schon vor 22 Uhr. Protokolliert mit Datum und Uhrzeit.',
          'Die Automaten da hängen nicht ordnungsgemäß.',
          'Falsch geparkt, draußen. Ich hab’s im Gefühl.',
          'Ich hab mehr Partys beendet, als ihr besucht habt.',
        ];
        await ctx.say('cop', lines[Math.floor(Math.random() * lines.length)]);
      },
    },
    {
      // Hilde, mid-dance.
      every: [14000, 26000],
      run: async (ctx) => {
        if (ctx.busy) return;
        const lines = ['Hossa!', 'Und eins, und zwei, und Cha-Cha-Cha!', 'Früher war hier jeden Abend Disco!', 'Ali! Mach mal was Flottes!'];
        await ctx.say('hilde', lines[Math.floor(Math.random() * lines.length)]);
      },
    },
  ],

  hotspots: HOTSPOTS,
};
