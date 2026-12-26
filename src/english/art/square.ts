import type { AnimAsset, SvgImageAsset } from '../../engine/types';
import {
  INK,
  circle,
  crookedRect,
  defs,
  ellipse,
  glow,
  grainDefs,
  grainOverlay,
  group,
  inked,
  line,
  linear,
  path,
  poly,
  puff,
  rect,
  rng,
  text,
  vignette,
  type Pt,
} from '../../game/art/toon';
import { CUCKOO3_BOX, cuckoo3 } from './attic';
import { FLOWERS, GOLDDUST, VINENOSE, flowerArt, goldDust, vine, vineLeaf, vineNose, type FlowerState } from './flower';
import { MK, STATUE, STATUE_BOX, busArt, cut, statueBox, statueStanding } from './market';

/**
 * Big Ben's square at noon (chapter5-spec.md §2), 960×450. The tower stands
 * in front of a street (houses and the far wheel on the left, Parliament on
 * the right), green from top to bottom: vines all over it, the giant flower
 * high up beside the clock and its little bud by the door. In front, left to
 * right: Mr Bellows' peanut stall, the class, a lamppost with loudspeakers
 * (the cuckoo talks from it), a bench, the tower door, and the silver man on
 * his box.
 *
 * `SQ` is the room's one plan: hotspots, spots and art all read it.
 * Everything is drawn in room coordinates; `at()` moves a piece into its
 * layer's box. What changes or moves is a small layer of its own, most of
 * them animations (`SQUARE_IMAGES`, `SQUARE_ANIMS`).
 */

export const SQ = {
  w: 960,
  h: 450,
  /** Top of the paving. */
  floor: 344,
  /** The houses' feet, and the road in front of them. */
  street: 302,
  /** The tower's layer. */
  tower: { x: 446, y: 0, w: 344, h: 362 },
  /** The clock's face: centre and radius. */
  dial: { x: 607, y: 104, r: 43 },
  door: { x: 566, y: 208, w: 82, h: 138 },
  /** The giant flower high up beside the clock: its face's centre, and how big it is drawn. */
  giant: { x: 712, y: 92, k: 0.45 },
  /** The bud by the door, the one Kit reaches: its face's centre. */
  bud: { x: 531, y: 268 },
  flower: { x: 486, y: 214, w: 88, h: 128 },
  /** The sniffing nose at the vine's end: its layer, and the tip. */
  nose: { x: 744, y: 270, w: 116, h: 91 },
  noseTip: { x: 764, y: 320 },
  /** The lamppost with the two loudspeakers. */
  speaker: { x: 306, y: 108, w: 84, h: 248 },
  statue: { x: 848, y: 156, w: 112, h: 206 },
  stall: { x: 0, y: 104, w: 208, h: 256 },
  /** The stall's front, over Mr Bellows. */
  counter: { x: 0, y: 260, w: 186, h: 102 },
  classmates: { x: 180, y: 242, w: 166, h: 122 },
  bench: { x: 366, y: 286, w: 118, h: 72 },
} as const;

const at = (b: { x: number; y: number }, svg: string) => `<g transform="translate(${-b.x} ${-b.y})">${svg}</g>`;
const n1 = (v: number) => Math.round(v * 10) / 10;

// ---- palette ----------------------------------------------------------------------

const STONE = '#e3bd74';
const STONE_HI = '#f6dca0';
const STONE_SH = '#bf9450';
const STONE_DK = '#8f6a36';
const GOLD = '#ffcf3e';
const GOLD_SH = '#d99a1c';
const BLUE = '#2c5b9c';
const IRON = '#5a6478';
const TRIM = '#f8f2e4';
const GLASS = '#5a7ea8';
const RED = '#d8322a';

const shadow = (x: number, y: number, rx: number, ry = 5, o = 0.24) => ellipse(x + rx * 0.2, y, rx, ry, { fill: '#2a1c30', opacity: o });

// ---- the backdrop: sky, the street, the paving -------------------------------------------

/** Sky and sun (the clouds drift over it, behind the houses). */
export function squareSky(): string {
  return (
    defs(linear('sqSky', 0, 0, 0, SQ.floor, [[0, '#43a6ea'], [0.7, '#a9dcfa'], [1, '#e8f6ee']])) +
    rect(0, 0, SQ.w, SQ.floor + 6, { fill: 'url(#sqSky)' }) +
    glow('sqSun', 840, 30, 260, '#fff6c8', 0.75, 190)
  );
}

export const CLOUD = { w: 176, h: 62 };
export function squareCloud(k: number): string {
  const d = k ? 'M14 48A22 20 0 0 1 40 24A30 26 0 0 1 92 14A26 24 0 0 1 134 26A20 18 0 0 1 164 48Q88 56 14 48Z' : 'M12 48A20 18 0 0 1 44 32A26 22 0 0 1 84 22A32 28 0 0 1 140 30A18 16 0 0 1 162 48Q90 56 12 48Z';
  return path(d, { fill: '#d6eaf8' }) + group(path(d, { fill: '#ffffff' }), 'translate(5 0) scale(0.95)') + path(d, { stroke: INK, sw: 2.2 }) + path('M48 32q14 -12 30 -10', { stroke: '#ffffff', sw: 3 });
}

const brickPattern = (id: string, base: string, mortar: string, dark: string) =>
  `<pattern id="${id}" width="24" height="12" patternUnits="userSpaceOnUse">` +
  rect(0, 0, 24, 12, { fill: base }) +
  path('M0 0.6H24M0 6.6H24M0 0V6M12 6V12M24 0V6', { stroke: mortar, sw: 1.1 }) +
  rect(1, 1.2, 10, 4.8, { fill: dark, opacity: 0.18 }) +
  '</pattern>';

function sash(x: number, y: number, w: number, h: number, curtain?: string): string {
  return (
    rect(x - 3, y - 3, w + 6, h + 6, { fill: TRIM, stroke: INK, sw: 1.8 }, 2) +
    rect(x, y, w, h, { fill: GLASS, stroke: INK, sw: 1.4 }) +
    path(poly([[x, y], [x + w, y], [x + w, y + h * 0.35], [x, y + h * 0.7]]), { fill: '#8ab4dc', opacity: 0.6 }) +
    (curtain ? path(`M${x + 1} ${y + 1}h${w * 0.32}q-3 ${h * 0.5} ${-w * 0.3} ${h - 2}zM${x + w - 1} ${y + 1}h${-w * 0.32}q3 ${h * 0.5} ${w * 0.3} ${h - 2}z`, { fill: curtain, stroke: INK, sw: 0.9 }) : '') +
    path(`M${x} ${y + h / 2}H${x + w}M${x + w / 2} ${y}V${y + h}`, { stroke: TRIM, sw: 2.4 }) +
    rect(x - 5, y + h + 2, w + 10, 4, { fill: TRIM, stroke: INK, sw: 1.4 })
  );
}

function chimney(x: number, y: number, pots: number): string {
  const s = [inked(poly([[x, y], [x, y - 20], [x + pots * 11 + 4, y - 20], [x + pots * 11 + 4, y]]), '#a85a48', 2)];
  for (let i = 0; i < pots; i++) s.push(inked(`M${x + 4 + i * 11} ${y - 20}l1 -11h6l1 11z`, '#e09060', 1.6));
  return s.join('');
}

/** The houses left of the tower, with their shops, and the wheel far away in the gap. */
function houses(): string {
  const s: string[] = [];
  const f = SQ.street;
  // Far away in the gap before the tower: the big wheel over the river, trees.
  const far = '#8fbfe2';
  const [wx, wy, wr] = [456, 178, 66];
  s.push(circle(wx, wy, wr, { stroke: far, sw: 4 }), circle(wx, wy, wr * 0.92, { stroke: far, sw: 1.4 }));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const [px, py] = [wx + Math.cos(a) * wr, wy + Math.sin(a) * wr];
    s.push(line([wx, wy], [px, py], far, 1.1), ellipse(px, py, 5, 4, { fill: '#c8e2f4', stroke: far, sw: 1.4 }));
  }
  s.push(path(`M${wx - 34} ${f}L${wx} ${wy}L${wx + 34} ${f}`, { stroke: far, sw: 4 }));
  s.push(inked(puff(420, 292, 44, 20, 7, 5), '#6fb36a', 2.2), inked(puff(486, 288, 40, 22, 7, 8), '#5da35c', 2.2));
  s.push(path('M396 286q8 -8 16 -4M470 280q8 -8 16 -4', { stroke: '#a6d88e', sw: 2.4 }));
  // 1: red brick, a tea shop.
  s.push(chimney(30, 104, 3), inked(poly([[-6, 104], [126, 98], [126, f], [-6, f]]), 'url(#sqRed)', 2.6), rect(-6, 96, 136, 9, { fill: TRIM, stroke: INK, sw: 2 }));
  for (const y of [116, 176]) for (const x of [10, 54, 96]) s.push(sash(x, y, 20, 34, y === 116 ? '#f4c8a0' : undefined));
  // 2: a cream house with a gable, a bookshop.
  s.push(inked(poly([[128, 128], [181, 84], [236, 128], [236, f], [128, f]]), '#f3e2bd', 2.6), path('M122 131L181 81L242 131', { stroke: INK, sw: 9 }), path('M122 131L181 81L242 131', { stroke: '#8a5a48', sw: 5 }));
  s.push(circle(181, 116, 10, { fill: GLASS, stroke: INK, sw: 2 }), path('M171 116h20M181 106v20', { stroke: TRIM, sw: 2 }));
  for (const x of [144, 196]) s.push(sash(x, 142, 24, 40, '#e88a9a'));
  s.push(rect(128, 212, 108, 20, { fill: '#2f6f5a', stroke: INK, sw: 2 }), text(205, 227, 'BOOKS', { size: 10.5, fill: '#ffe9a8', spacing: 1 }));
  s.push(rect(138, 238, 52, 48, { fill: '#ffe9b8', stroke: INK, sw: 2 }));
  ['#d8433f', '#3f7fc0', '#ffc23a', '#5a9a52', '#a05ab0', '#e8804a'].forEach((c, i) => s.push(rect(142 + i * 8, 262 - (i % 3) * 4, 7, 22 + (i % 3) * 4, { fill: c, stroke: INK, sw: 1.2 })));
  s.push(inked(`M200 ${f}V240h28V${f}z`, '#2f6f5a', 2), rect(205, 245, 18, 26, { fill: GLASS, stroke: INK, sw: 1.4 }), circle(223, 278, 2, { fill: GOLD }));
  // 3: yellow brick, a corner café.
  s.push(chimney(332, 116, 2), inked(poly([[238, 116], [378, 122], [378, f], [238, f]]), 'url(#sqStock)', 2.6), rect(234, 110, 150, 9, { fill: TRIM, stroke: INK, sw: 2 }));
  for (const y of [132, 184]) for (const x of [252, 298, 344]) s.push(sash(x, y, 20, y === 132 ? 32 : 26, y === 184 ? '#9ac8e8' : undefined));
  s.push(rect(238, 226, 140, 18, { fill: '#b0453c', stroke: INK, sw: 2 }), text(290, 239, 'TEA & CAKES', { size: 10.5, fill: '#fff0cc', spacing: 0.6 }));
  s.push(rect(248, 250, 72, 36, { fill: '#fff0c8', stroke: INK, sw: 2 }), path('M284 250v36', { stroke: INK, sw: 1.6 }));
  for (const x of [262, 302]) s.push(inked(`M${x - 9} 284l2 -12h14l2 12z`, '#f0a0b8', 1.4), circle(x, 269, 3, { fill: '#e8323a', stroke: INK, sw: 1 }));
  s.push(inked(`M334 ${f}V250h30V${f}z`, '#7a3a34', 2), rect(339, 255, 20, 24, { fill: GLASS, stroke: INK, sw: 1.4 }));
  // The plant is everywhere: thin vines up the houses.
  s.push(vine([[122, f], [134, 250], [120, 196], [130, 140], [120, 112]], { w: 6, wEnd: 4, leaf: 18, every: 38, seed: 3 }));
  s.push(vine([[372, f], [384, 246], [370, 190], [382, 140], [366, 104], [330, 98]], { w: 6, wEnd: 4, leaf: 18, every: 40, seed: 6 }));
  s.push(vine([[238, 250], [230, 206], [244, 170], [262, 164]], { w: 5, wEnd: 3, leaf: 15, every: 34, seed: 9 }));
  return s.join('');
}

/** Parliament, right of the tower: the same stone, long windows, spikes. */
function parliament(): string {
  const s: string[] = [];
  const f = SQ.street;
  const spike = (x: number, y: number, h: number) => inked(`M${x - 5} ${y}L${x - 4} ${y - h * 0.4}L${x} ${y - h}L${x + 4} ${y - h * 0.4}L${x + 5} ${y}z`, STONE, 1.8) + circle(x, y - h, 2, { fill: GOLD, stroke: INK, sw: 1 });
  // The far tower with the flag.
  s.push(line([930, 116], [930, 62], INK, 3.4), path('M931 64q12 -5 22 0t20 0v15q-10 5 -20 0t-22 0z', { fill: '#2a4f9a', stroke: INK, sw: 1.6 }), path('M931 71h40M944 63v16M931 65l38 14M931 79l38 -14', { stroke: '#ffffff', sw: 3 }), path('M931 71h40M944 63v16', { stroke: RED, sw: 1.6 }));
  s.push(inked(poly([[898, 118], [968, 118], [968, f], [898, f]]), STONE_SH, 2.4));
  for (const x of [900, 922, 944]) s.push(spike(x, 119, 26));
  for (const x of [909, 932, 954]) for (const y of [132, 178]) s.push(inked(`M${x - 6} ${y + 34}V${y + 8}Q${x} ${y - 4} ${x + 6} ${y + 8}V${y + 34}z`, '#6d7f9a', 1.6));
  // The long front.
  s.push(inked(poly([[700, 206], [900, 206], [900, f], [700, f]]), STONE, 2.6), rect(700, 200, 204, 8, { fill: STONE_HI, stroke: INK, sw: 1.8 }), rect(700, 250, 204, 6, { fill: STONE_HI, stroke: INK, sw: 1.4 }));
  for (let x = 716; x < 900; x += 26) {
    s.push(spike(x + 13, 201, 30), rect(x + 10.5, 208, 5, f - 208, { fill: STONE_SH, stroke: INK, sw: 1.2 }));
    for (const y of [214, 262]) s.push(inked(`M${x - 7} ${y + 30}V${y + 7}Q${x} ${y - 5} ${x + 7} ${y + 7}V${y + 30}z`, GLASS, 1.6), path(`M${x} ${y + 1}V${y + 30}M${x - 7} ${y + 16}h14`, { stroke: STONE_HI, sw: 1.8 }));
  }
  s.push(vine([[890, f], [900, 262], [884, 226], [896, 186], [880, 168]], { w: 6, wEnd: 4, leaf: 18, every: 36, seed: 14 }));
  return s.join('');
}

function paving(): string {
  const s: string[] = [];
  const f = SQ.floor;
  // The road behind the square, with its kerbs.
  s.push(rect(-4, SQ.street, SQ.w + 8, 7, { fill: '#cfc9c0', stroke: INK, sw: 1.8 }));
  s.push(rect(-4, SQ.street + 7, SQ.w + 8, f - SQ.street - 7, { fill: 'url(#sqRoad)' }));
  for (let x = 10; x < SQ.w; x += 74) s.push(rect(x, 322, 38, 3.4, { fill: '#f4f0e0', opacity: 0.85 }));
  s.push(rect(-4, f - 7, SQ.w + 8, 9, { fill: '#dcd6cc', stroke: INK, sw: 2 }));
  // Big slabs, wider towards us.
  s.push(rect(-4, f + 2, SQ.w + 8, SQ.h - f + 4, { fill: 'url(#sqPave)' }));
  const rows = [f + 2, 362, 385, 414, 454];
  const r = rng(77);
  for (let i = 0; i + 1 < rows.length; i++) {
    const [y0, y1] = [rows[i], rows[i + 1]];
    s.push(path(`M-4 ${y1}H${SQ.w + 4}`, { stroke: '#8d8494', sw: 1.6 }));
    const fan = (x: number, y: number) => 480 + (x - 480) * (0.8 + ((y - f) / 106) * 0.42);
    for (let x = -300 + (i % 2) * 46; x < 1260; x += 92) {
      const q: Pt[] = [[fan(x, y0), y0], [fan(x + 92, y0), y0], [fan(x + 92, y1), y1], [fan(x, y1), y1]];
      if (q[1][0] < -4 || q[0][0] > SQ.w + 4) continue;
      const k = r();
      if (k < 0.3) s.push(path(poly(q), { fill: k < 0.15 ? '#a29aac' : '#dcd8e0', opacity: 0.35 }));
      s.push(line(q[0], q[3], '#8d8494', 1.4));
      if (r() < 0.16) s.push(path(`M${n1(q[0][0] + 14)} ${n1(y0 + 5)}l8 4l3 7l9 3`, { stroke: '#8d8494', sw: 1.1 }));
    }
  }
  // The vines go on over the ground; petals and gold dust lie about.
  s.push(vine([[484, 356], [420, 362], [356, 354], [300, 361]], { w: 8, wEnd: 4, leaf: 17, every: 40, seed: 21 }));
  s.push(vine([[738, 355], [790, 363], [842, 355]], { w: 8, wEnd: 4, leaf: 17, every: 38, seed: 23 }));
  for (let i = 0; i < 18; i++) {
    const [x, y] = [r() * 940 + 10, 372 + r() * 72];
    s.push(group(path('M0 0q6 -6 13 0q-6 5 -13 0z', { fill: i % 2 ? '#ffb52e' : '#ff8f2a', stroke: INK, sw: 1 }), `translate(${n1(x)} ${n1(y)}) rotate(${Math.floor(r() * 180)})`));
  }
  s.push(glow('sqPaveSun', 480, 430, 460, '#fff2c0', 0.4, 60));
  return s.join('');
}

/** Houses, Parliament, the road and the paving. */
export function squareCity(): string {
  return (
    defs(
      grainDefs(51),
      brickPattern('sqRed', '#cd6a58', '#eab0a0', '#9a3c34'),
      brickPattern('sqStock', '#dcb878', '#f2deb6', '#b08a54'),
      linear('sqRoad', 0, SQ.street, 0, SQ.floor, [[0, '#6e6a78'], [1, '#5c5866']]),
      linear('sqPave', 0, SQ.floor, 0, SQ.h, [[0, '#aea6b6'], [0.4, '#c2bcc8'], [1, '#d2ccd4']]),
      `<clipPath id="sqGround"><rect x="0" y="${SQ.street}" width="${SQ.w}" height="${SQ.h}"/></clipPath>`
    ) +
    houses() +
    parliament() +
    paving() +
    group(grainOverlay(SQ.w, SQ.h, 0.3, 0.18), undefined, 'clip-path="url(#sqGround)"')
  );
}

/** The last layer: darker corners, all over the picture. */
export const squareVignette = (): string => vignette('sqVig', SQ.w, SQ.h, 0.26, '#1e1a3a');

// ---- the tower --------------------------------------------------------------------------

const lancet = (x: number, y: number, w: number, h: number, fill: string, sw = 1.8) => inked(`M${x - w} ${y + h}V${y + w}Q${x - w} ${y} ${x} ${y - w * 0.9}Q${x + w} ${y} ${x + w} ${y + w}V${y + h}z`, fill, sw);

/** The vines on the tower that the bump of E2 runs up (from the nose, past the clock, to the giant flower). */
export const NOSE_VINE: Pt[] = [[854, 312], [884, 304], [888, 268], [862, 212], [806, 176], [748, 166], [690, 172], [628, 164], [566, 156], [546, 112], [566, 62], [612, 46], [660, 58], [692, 80]];
/** Of these, the first six hang free: the nose's own layer draws them (and one more, over the tower vine's end). */
const FREE = 6;

/** Big Ben, with its vines. No sky: the bus passes behind it. */
export function bigBen(): string {
  const s: string[] = [];
  const d = SQ.dial;
  const o = SQ.door;
  // The shaft, a little wider at the foot.
  s.push(shadow(610, 350, 146, 6, 0.32));
  s.push(inked(poly([[504, 158], [710, 158], [726, 346], [488, 346]]), 'url(#bbStone)', 3.4));
  s.push(path(poly([[676, 158], [710, 158], [726, 346], [688, 346]]), { fill: STONE_SH, opacity: 0.55 }));
  // Its stone ribs and tall blind windows.
  for (const [k, a] of [[0, 0.02], [1, 0.17], [2, 0.32], [3, 0.68], [4, 0.83], [5, 0.98]] as Array<[number, number]>) {
    const [xt, xb] = [504 + 206 * a, 488 + 238 * a];
    s.push(path(poly([[xt - 4, 162], [xt + 4, 162], [xb + 5, 344], [xb - 5, 344]]), { fill: k > 3 ? STONE : STONE_HI, stroke: INK, sw: 1.6 }));
  }
  for (const [x, y] of [[524, 184], [555, 184], [660, 184], [692, 184], [660, 262], [698, 262]]) s.push(lancet(x + (y > 200 ? 4 : 0), y, 6, 44, STONE_DK, 1.6), lancet(x + 1.4 + (y > 200 ? 4 : 0), y + 5, 3.4, 37, '#5a4630', 0.8));
  for (const x of [592, 622]) s.push(lancet(x, 176, 5, 18, STONE_DK, 1.6));
  s.push(rect(494, 240, 226, 7, { fill: STONE_HI, stroke: INK, sw: 1.8 }));
  // The door's porch: a pointed arch, gold studs.
  s.push(inked(`M${o.x - 12} 346V${o.y + 38}Q${o.x + 6} ${o.y - 4} ${o.x + o.w / 2} ${o.y - 18}Q${o.x + o.w - 6} ${o.y - 4} ${o.x + o.w + 12} ${o.y + 38}V346z`, STONE_HI, 3));
  s.push(inked(`M${o.x} 346V${o.y + 40}Q${o.x + 14} ${o.y + 8} ${o.x + o.w / 2} ${o.y - 3}Q${o.x + o.w - 14} ${o.y + 8} ${o.x + o.w} ${o.y + 40}V346z`, '#34202c', 3));
  s.push(circle(o.x + o.w / 2, o.y - 26, 7, { fill: GOLD, stroke: INK, sw: 2 }), path(`M${o.x + o.w / 2 - 3} ${o.y - 27}q3 -3 6 0q-1 5 -3 6q-2 -1 -3 -6`, { fill: RED, stroke: INK, sw: 1 }));
  s.push(rect(482, 336, 250, 11, { fill: STONE, stroke: INK, sw: 2.2 }), rect(o.x, 337, o.w, 10, { fill: '#4a303a' }));
  // The clock stage: it juts out, gold and blue.
  s.push(inked(poly([[498, 162], [716, 162], [708, 152], [506, 152]]), STONE_SH, 2.4));
  for (let x = 508; x < 708; x += 14) s.push(inked(`M${x} 153v7q5 5 10 0v-7z`, STONE_HI, 1.4));
  s.push(inked(poly([[504, 48], [710, 48], [710, 153], [504, 153]]), 'url(#bbStone)', 3));
  for (const x of [511, 703]) s.push(rect(x - 7, 46, 14, 108, { fill: x < 600 ? STONE_HI : STONE_SH, stroke: INK, sw: 2 }), path(`M${x - 7} 72h14M${x - 7} 100h14M${x - 7} 128h14`, { stroke: INK, sw: 1.2 }));
  for (const x of [533, 681]) for (const y of [62, 108]) s.push(lancet(x, y, 9, 34, BLUE, 1.8), path(`M${x} ${y + 2}V${y + 32}M${x - 8} ${y + 18}h16`, { stroke: GOLD, sw: 1.8 }));
  const q = 51;
  s.push(rect(d.x - q, d.y - q, q * 2, q * 2, { fill: BLUE, stroke: INK, sw: 2.6 }), rect(d.x - q + 3, d.y - q + 3, q * 2 - 6, q * 2 - 6, { stroke: GOLD, sw: 2.2 }));
  for (const [mx, my] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.push(circle(d.x + mx * 41, d.y + my * 41, 5.4, { fill: GOLD, stroke: INK, sw: 1.6 }), path(`M${d.x + mx * 47} ${d.y + my * 33}Q${d.x + mx * 42} ${d.y + my * 34} ${d.x + mx * 35} ${d.y + my * 46}`, { stroke: GOLD_SH, sw: 2 }));
  // The dial.
  s.push(circle(d.x, d.y, d.r + 3, { fill: GOLD, stroke: INK, sw: 2.6 }), circle(d.x, d.y, d.r - 1, { fill: 'url(#bbDial)', stroke: INK, sw: 1.8 }));
  s.push(circle(d.x, d.y, d.r - 13, { stroke: '#2b4a78', sw: 1.3 }));
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((num, i) => {
    const a = i * 30;
    s.push(group(text(0, -d.r + 11.6, num, { size: 8.4, fill: '#1f3558', family: "Georgia, 'Times New Roman', serif", weight: 700 }), `translate(${d.x} ${d.y}) rotate(${a})`));
  });
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    s.push(line([d.x + Math.cos(a) * (d.r - 2.5), d.y + Math.sin(a) * (d.r - 2.5)], [d.x + Math.cos(a) * (d.r - (i % 5 ? 4.4 : 6)), d.y + Math.sin(a) * (d.r - (i % 5 ? 4.4 : 6))], '#1f3558', i % 5 ? 0.8 : 1.8));
  }
  // The bells' arches, the iron roof, going up out of the picture.
  s.push(inked(poly([[498, 48], [716, 48], [710, 38], [504, 38]]), STONE_HI, 2.4));
  s.push(inked(poly([[512, 38], [702, 38], [702, 12], [512, 12]]), STONE, 2.4));
  for (let x = 526; x < 700; x += 18) s.push(lancet(x, 20, 6, 17, '#3a2a34', 1.4));
  s.push(inked(poly([[504, 13], [710, 13], [672, -20], [542, -20]]), IRON, 2.8), path('M520 4H694M532 -5H682', { stroke: '#7f8aa2', sw: 1.6 }));
  for (const x of [566, 607, 648]) s.push(inked(`M${x - 8} 12V2L${x} -8L${x + 8} 2V12z`, GOLD, 1.8), rect(x - 3, 2, 6, 9, { fill: '#3a2a34', stroke: INK, sw: 1 }));
  for (const x of [507, 707]) s.push(inked(`M${x - 6} 13L${x} -14L${x + 6} 13z`, STONE_HI, 2));
  // Green from top to bottom.
  s.push(vine([[706, 346], [722, 300], [702, 252], [716, 206], [698, 168], [712, 120], [696, 74]], { w: 13, wEnd: 10, leaf: 27, every: 44, seed: 5 }));
  s.push(vine([[494, 346], [478, 300], [500, 250], [484, 200], [502, 152], [488, 96], [508, 46], [498, -10]], { w: 14, wEnd: 8, leaf: 28, every: 44, seed: 2 }));
  s.push(vine([[486, 226], [520, 210], [552, 222], [568, 194], [600, 206]], { w: 7, wEnd: 4, leaf: 18, every: 36, seed: 12 }));
  s.push(vine(NOSE_VINE.slice(FREE), { w: 13, wEnd: 12, leaf: 25, every: 47, seed: 8, open: 'end' }));
  // The bud's own stem.
  s.push(vine([[490, 338], [508, 322], [500, 298], [SQ.bud.x - 4, SQ.bud.y + 8]], { w: 8, wEnd: 7, leaf: 19, every: 26, seed: 4, curls: false }));
  return at(
    SQ.tower,
    defs(
      grainDefs(63),
      linear('bbStone', 490, 0, 726, 0, [[0, STONE_HI], [0.35, STONE], [1, '#d2a75e']]),
      `<radialGradient id="bbDial" cx="0.42" cy="0.36" r="0.75"><stop offset="0" stop-color="#fffdf0"/><stop offset="1" stop-color="#eee0b4"/></radialGradient>`,
      `<clipPath id="bbShape"><path d="M504 158L488 346H726L710 158V12L672 -20H542L504 12Z"/></clipPath>`
    ) +
      s.join('') +
      group(rect(446, 0, 328, 352, { fill: 'url(#grain)', opacity: 0.32 }), undefined, 'clip-path="url(#bbShape)"')
  );
}

/** The clock's hands: the time by the story (`h` 0–12, `m` 0–59). */
export const HANDS = { x: SQ.dial.x - 44, y: SQ.dial.y - 44, w: 88, h: 88 };
export function hands(h: number, m: number): string {
  const [mx, my] = [44, 44];
  const hand = (deg: number, len: number, w: number) => group(inked(`M${-w} 6L${-w * 0.7} ${-len * 0.7}L0 ${-len}L${w * 0.7} ${-len * 0.7}L${w} 6z`, '#1f3558', 1.4), `translate(${mx} ${my}) rotate(${n1(deg)})`);
  return hand((h % 12) * 30 + m / 2, 22, 3) + hand(m * 6, 34, 2.2) + circle(mx, my, 3.8, { fill: GOLD, stroke: INK, sw: 1.5 });
}

/** The clock's face pushed open (`c5LeverDone`): it hangs inwards on its right
 *  edge, half turned, the hands still on it, and the clock room shows. */
export function openDial(h: number, m: number): string {
  const r = SQ.dial.r - 1;
  const c = 44;
  const k = 0.46;
  const s = [
    defs(`<radialGradient id="sqRoom" cx="0.4" cy="0.62" r="0.7"><stop offset="0" stop-color="#c97b3c"/><stop offset="1" stop-color="#4a2430"/></radialGradient>`, `<clipPath id="sqRoomClip"><circle cx="${c}" cy="${c}" r="${r}"/></clipPath>`),
    circle(c, c, r, { fill: 'url(#sqRoom)', stroke: INK, sw: 1.8 }),
  ];
  // A big wheel and a beam in there.
  const teeth = Array.from({ length: 10 }, (_, i) => rect(-3, -19, 6, 7, { fill: GOLD_SH, stroke: INK, sw: 1.2 }).replace('/>', ` transform="rotate(${i * 36})"/>`)).join('');
  s.push(group(line([0, 66], [88, 62], '#34202c', 5) + group(teeth + circle(0, 0, 14, { fill: GOLD_SH, stroke: INK, sw: 1.6 }) + circle(0, 0, 6, { fill: '#5a2c30', stroke: INK, sw: 1.4 }), 'translate(20 42)'), undefined, 'clip-path="url(#sqRoomClip)"'));
  const face = [circle(0, 0, r, { fill: '#f3e8c4', stroke: INK, sw: 2 }), circle(0, 0, r - 12, { stroke: '#2b4a78', sw: 1.6 })];
  for (let i = 0; i < 12; i++) face.push(line([Math.sin((i * Math.PI) / 6) * (r - 9), -Math.cos((i * Math.PI) / 6) * (r - 9)], [Math.sin((i * Math.PI) / 6) * (r - 3), -Math.cos((i * Math.PI) / 6) * (r - 3)], '#1f3558', 2.6));
  s.push(group(face.join('') + group(hands(h, m), `translate(${-c} ${-c})`), `translate(${n1(c + r * (1 - k))} ${c}) scale(${k} 1)`));
  return s.join('');
}

/** The tower's door: shut until the guard lets them in (`c5In`), then a
 *  leaf stands open and stairs go up into the warm light. */
export function towerDoor(open: boolean): string {
  const d = SQ.door;
  const mid = d.x + d.w / 2;
  const hole = `M${d.x + 2} 338V${d.y + 41}Q${d.x + 15} ${d.y + 10} ${mid} ${d.y}Q${d.x + d.w - 15} ${d.y + 10} ${d.x + d.w - 2} ${d.y + 41}V338z`;
  if (open) {
    const s = [defs(linear('sqIn', 0, d.y, 0, 340, [[0, '#ffdf8a'], [0.6, '#d98a3a'], [1, '#7a4428']]), `<clipPath id="sqHole"><path d="${hole}"/></clipPath>`), path(hole, { fill: 'url(#sqIn)' })];
    const steps: string[] = [];
    for (let i = 0; i < 9; i++) steps.push(inked(poly([[d.x + 8 + i * 4, 338 - i * 10], [d.x + d.w, 338 - i * 10], [d.x + d.w, 328 - i * 10], [d.x + 8 + i * 4, 328 - i * 10]]), i % 2 ? '#d8a868' : '#e8bd80', 1.6));
    steps.push(path(`M${d.x + 14} 306Q${d.x + 30} 262 ${d.x + 48} 226`, { stroke: INK, sw: 4.6 }), path(`M${d.x + 14} 306Q${d.x + 30} 262 ${d.x + 48} 226`, { stroke: '#8a5230', sw: 2 }));
    s.push(group(steps, undefined, 'clip-path="url(#sqHole)"'));
    // The open leaf, seen from the side, and the light on the step.
    s.push(inked(`M${d.x + 3} 338V${d.y + 41}Q${d.x + 8} ${d.y + 24} ${d.x + 17} ${d.y + 17}V330z`, '#8a5230', 2.6), path(`M${d.x + 10} ${d.y + 32}V333`, { stroke: '#5a3018', sw: 1.6 }));
    return at(d, s.join(''));
  }
  const s = [inked(hole, '#a8683a', 2.6)];
  for (const k of [-24, -12, 0, 12, 24]) s.push(line([mid + k, d.y + (Math.abs(k) > 20 ? 24 : Math.abs(k) > 6 ? 9 : 2)], [mid + k, 337], '#6a3a1c', k ? 1.6 : 2.6));
  for (const y of [262, 312]) for (const m of [-1, 1]) s.push(path(`M${mid + m * 38} ${y}h${-m * 26}q${-m * 6} 0 ${-m * 6} -5M${mid + m * 12} ${y}q${-m * 6} 0 ${-m * 6} 5`, { stroke: INK, sw: 4.6 }), path(`M${mid + m * 38} ${y}h${-m * 26}`, { stroke: '#6b7488', sw: 2 }));
  for (const m of [-1, 1]) s.push(circle(mid + m * 7, 290, 4.6, { stroke: INK, sw: 4 }), circle(mid + m * 7, 290, 4.6, { stroke: GOLD, sw: 1.8 }));
  s.push(path(`M${d.x + 8} 330V${d.y + 44}`, { stroke: '#d89a62', sw: 2, opacity: 0.7 }));
  // A little hatch at eye height.
  s.push(rect(mid - 9, 234, 18, 13, { fill: '#3a2430', stroke: INK, sw: 1.8 }, 2), path(`M${mid - 3} 234v13M${mid + 3} 234v13`, { stroke: '#8a92a4', sw: 1.6 }));
  return at(d, s.join(''));
}

// ---- the flowers ------------------------------------------------------------------------

const G = FLOWERS.giant;
const GK = SQ.giant.k;
/** The giant flower's box: its face's centre is at `SQ.giant`. */
export const GIANT = { x: Math.round(SQ.giant.x - G.cx * GK), y: Math.round(SQ.giant.y - G.cy * GK), w: Math.round(G.w * GK), h: Math.round(G.h * GK) };
const BK = 0.98;
const B = FLOWERS.small;
/** The bud's box, and its neck (it bends there). */
export const BUD = { x: Math.round(SQ.bud.x - B.cx * BK), y: Math.round(SQ.bud.y - B.cy * BK), w: Math.round(B.w * BK), h: Math.round(B.h * BK) };
export const BUD_NECK = { x: B.cx * BK, y: (B.cy + B.R) * BK };

const FACES: Array<[name: string, state: FlowerState, f: number]> = [
  ['asleep-0', 'asleep', 0],
  ['asleep-1', 'asleep', 1],
  ['awake-0', 'awake', 0],
  ['awake-1', 'awake', 1],
  ['blink-0', 'blink', 0],
  ['inhale-0', 'inhale', 0],
  ['inhale-1', 'inhale', 1],
  ['achoo-0', 'achoo', 0],
  ['achoo-1', 'achoo', 1],
];
const flowerFrames = (key: string, size: 'giant' | 'small', w: number, h: number, k: number): SvgImageAsset[] => FACES.map(([n, state, f]) => ({ key: `${key}-${n}`, width: w, height: h, svg: group(flowerArt(size, state, { f, z: size === 'small' }), `scale(${k})`) }));
const flowerAnims = (key: string): AnimAsset[] => {
  const a = (name: string, frameRate: number, frames: string[]): AnimAsset => ({ key: `${key}-${name}`, frameRate, textures: frames.map((f) => `${key}-${f}`) });
  return [
    a('asleep', 1.4, ['asleep-0', 'asleep-1']),
    a('awake', 2, ['awake-0', 'awake-0', 'awake-1', 'awake-1', 'awake-0', 'blink-0', 'awake-0', 'awake-1', 'awake-1']),
    a('inhale', 6, ['inhale-0', 'inhale-1']),
    a('achoo', 1, ['achoo-0']),
    a('dizzy', 1, ['achoo-1']),
  ];
};

/** Its Zzz (beside it: over it there is no room). */
export const ZZZ = { x: 800, y: 40, w: 60, h: 62 };
export const zzz = (): string => [[10, 54, 22], [27, 38, 18], [42, 24, 14]].map(([x, y, size]) => text(x, y, 'z', { size, fill: '#ffffff', stroke: INK, sw: 4 })).join('');

// ---- the nose at the vine's end (E2) ----------------------------------------------------------

const NK = SQ.nose.w / VINENOSE.w;
/** Where the nose hangs on the vine, in its own box: it turns there. */
export const NOSE_JOINT = { x: VINENOSE.joint.x * NK, y: VINENOSE.joint.y * NK };
export const NOSEVINE = { x: 680, y: 134, w: 226, h: 198 };
/** The vine from the tower down to the nose. */
export const noseVine = (): string => at(NOSEVINE, vine(NOSE_VINE.slice(0, FREE + 1), { w: VINENOSE.stem * NK, wEnd: 13, leaf: 23, every: 46, seed: 17, open: 'both' }));

/** The bump that runs up the vine to the right: a small elephant under the green
 *  skin, seen from above (so it is right on every bend), ears out, trunk first. */
export const BUMP = { w: 84, h: 72 };
export function bump(): string {
  const m = 36;
  const ear = (k: number) =>
    inked(`M46 ${m + k * 10}Q50 ${m + k * 32} 32 ${m + k * 33}Q14 ${m + k * 32} 17 ${m + k * 20}Q20 ${m + k * 10} 34 ${m + k * 9}Z`, '#5fbd55', 2.6) +
    path(`M39 ${m + k * 15}Q41 ${m + k * 26} 31 ${m + k * 27}Q23 ${m + k * 26} 24 ${m + k * 20}`, { stroke: '#2f7a36', sw: 2.2 });
  return (
    ear(-1) +
    ear(1) +
    // The trunk pushes on ahead; the rest of him comes after.
    inked(`M4 ${m}Q8 ${m - 9} 18 ${m - 14}Q34 ${m - 21} 49 ${m - 14}Q56 ${m - 10} 60 ${m - 8}Q72 ${m - 8} 79 ${m}Q72 ${m + 8} 60 ${m + 8}Q56 ${m + 10} 49 ${m + 14}Q34 ${m + 21} 18 ${m + 14}Q8 ${m + 9} 4 ${m}Z`, '#4aa84a', 2.6) +
    path(`M12 ${m + 9}Q30 ${m + 18} 48 ${m + 9}Q58 ${m + 4} 72 ${m + 4}`, { stroke: '#2f7a36', sw: 3.4, opacity: 0.7 }) +
    path(`M16 ${m - 9}Q30 ${m - 16} 44 ${m - 11}`, { stroke: '#8ee07a', sw: 3.2 }) +
    path(`M62 ${m - 6}q3 6 0 12M68 ${m - 5}q3 5 0 10`, { stroke: '#2f7a36', sw: 1.8 }) +
    // His eyes, shut tight: wheeeee!
    path(`M47 ${m - 9}l6 3l-7 2M47 ${m + 9}l6 -3l-7 -2`, { stroke: INK, sw: 2.2 })
  );
}

// ---- lamppost, loudspeakers and the cuckoo -----------------------------------------------------

const LAMP_X = 348;
export function speaker(): string {
  const x = LAMP_X;
  const s: string[] = [shadow(x, 353, 20, 4, 0.3)];
  s.push(inked(`M${x - 13} 354L${x - 9} 340H${x + 9}L${x + 13} 354z`, '#2f5a4a', 2.4), inked(`M${x - 6} 341L${x - 3.6} 164H${x + 3.6}L${x + 6} 341z`, '#3a6e5a', 2.4), rect(x - 8, 300, 16, 6, { fill: GOLD, stroke: INK, sw: 1.6 }, 2), rect(x - 7, 168, 14, 5, { fill: GOLD, stroke: INK, sw: 1.6 }, 2));
  s.push(path(`M${x - 2} 336V178`, { stroke: '#7fb89c', sw: 1.8 }));
  // The lantern.
  s.push(inked(`M${x - 11} 166L${x - 8} 158H${x + 8}L${x + 11} 166z`, '#2f5a4a', 2), inked(`M${x - 9} 158L${x - 14} 134H${x + 14}L${x + 9} 158z`, '#fff2b8', 2.2), path(`M${x} 134V158`, { stroke: INK, sw: 1.4 }), inked(`M${x - 17} 134Q${x} 112 ${x + 17} 134z`, '#2f5a4a', 2.2), circle(x, 119, 3.4, { fill: GOLD, stroke: INK, sw: 1.5 }));
  // Two horns on an arm.
  const horn = (m: number) => group(inked('M4 -4L14 -8V8L4 4z', '#8a92a4', 1.8) + inked('M14 -8L32 -16V16L14 8z', '#c2c8d4', 2.2) + ellipse(32, 0, 6, 16, { fill: '#3a3a4a', stroke: INK, sw: 2.2 }) + ellipse(31, 0, 2.6, 8, { fill: '#8a92a4', stroke: INK, sw: 1.2 }) + path('M17 -5L28 -10', { stroke: '#ffffff', sw: 2, opacity: 0.7 }), `translate(${x} 190) scale(${m} 1)`);
  s.push(horn(-1), horn(1), rect(x - 6, 183, 12, 14, { fill: '#2f5a4a', stroke: INK, sw: 2 }, 3));
  s.push(vine([[x + 8, 350], [x - 8, 314], [x + 9, 276], [x - 8, 238], [x + 8, 212]], { w: 5, wEnd: 3, leaf: 15, every: 32, seed: 31 }));
  return at(SQ.speaker, s.join(''));
}
/** The cuckoo in the left horn while it talks (the attic's bird). */
const CK = 0.61;
export const CUCKOO = { x: LAMP_X - 74, y: 172, w: Math.ceil(CUCKOO3_BOX.w * CK), h: Math.ceil(CUCKOO3_BOX.h * CK) };
export const cuckooInHorn = (): string => group(cuckoo3(), `translate(${CUCKOO.w} 0) scale(${-CK} ${CK})`);

// ---- the silver man ------------------------------------------------------------------------------

/** From Crumpet Street to here (he stands on his own box). */
const MOVE = { x: 904 - MK.statue.x, y: 356 - MK.pave };
export const STEVE = { x: STATUE.x + MOVE.x, y: STATUE.y + MOVE.y, w: STATUE.w, h: STATUE.h };
export const STEVE_BOX = { x: STATUE_BOX.x + MOVE.x, y: STATUE_BOX.y + MOVE.y, w: STATUE_BOX.w, h: STATUE_BOX.h };
export const steveBox = (): string => cut(STATUE_BOX.x, STATUE_BOX.y, statueBox());
/** His feet's centre and his head's, for lines and dust. */
export const STEVE_AT = { x: MK.statue.x + MOVE.x, head: MK.statue.box + MOVE.y - 100 };
/** `normal`, or `guard`: with the guard's mind in him he salutes, chin up, very stern (E4). */
export function steve(guard: boolean): string {
  const [x, b] = [MK.statue.x, MK.statue.box];
  const salute = guard
    ? group(
        path(`M${x - 15} ${b - 97}L${x - 37} ${b - 104}L${x - 13} ${b - 125}`, { stroke: INK, sw: 12 }) +
          path(`M${x - 15} ${b - 97}L${x - 37} ${b - 104}L${x - 13} ${b - 125}`, { stroke: '#c9ced6', sw: 8 }) +
          inked(`M${x - 16} ${b - 129}l12 -3q3 2 0 4l-10 5z`, '#f4f6fa', 1.6) +
          inked(`M${x - 9} ${b - 115}q4 -5 9 -1q5 -4 9 1q-4 4 -9 1q-5 3 -9 -1z`, '#8e96a4', 1.3) +
          path(`M${x - 10} ${b - 128}l8 3M${x + 10} ${b - 128}l-8 3`, { stroke: INK, sw: 2 }),
        `translate(${x} ${b}) scale(0.8) translate(${-x} ${-b})`
      )
    : '';
  return cut(STATUE.x, STATUE.y, statueStanding() + salute);
}

// ---- Mr Bellows' stall -----------------------------------------------------------------------------

const ST = { x0: 12, x1: 172, top: 116, val: 158, desk: 296, front: 356 };
export const BELLOWS_FEET = { x: 88, y: 347 };
export function peanutStall(): string {
  const s: string[] = [shadow(92, 355, 92, 6, 0.3)];
  // Shade inside, a shelf with jars of nuts.
  s.push(rect(ST.x0 + 4, ST.val - 6, ST.x1 - ST.x0 - 8, ST.front - ST.val, { fill: '#5a3a44', stroke: INK, sw: 2 }), rect(ST.x0 + 4, ST.val - 6, ST.x1 - ST.x0 - 8, 22, { fill: '#2a1c30', opacity: 0.35 }));
  for (const px of [ST.x0 + 4, ST.x1 - 4]) s.push(inked(`M${px - 5} ${ST.front}V${ST.val - 6}h10V${ST.front}z`, '#a8743c', 2));
  s.push(rect(ST.x0 + 8, 218, ST.x1 - ST.x0 - 16, 6, { fill: '#c89458', stroke: INK, sw: 1.6 }));
  for (const [x, c] of [[26, '#e0b070'], [44, '#c98a4a'], [128, '#f0cc90'], [147, '#b87a44']] as Array<[number, string]>) s.push(inked(`M${x - 8} 218v-19q0 -4 4 -5h8q4 1 4 5v19z`, '#dcecf2', 1.6), rect(x - 6.6, 203, 13.2, 14, { fill: c }), rect(x - 6, 189, 12, 6, { fill: RED, stroke: INK, sw: 1.4 }, 2), path(`M${x - 5} 200v14`, { stroke: '#ffffff', sw: 1.8, opacity: 0.8 }));
  // The awning, red and cream.
  const n = 8;
  const w = (ST.x1 - ST.x0 + 16) / n;
  for (let k = 0; k < n; k++) {
    const a = ST.x0 - 8 + k * w;
    const fill = k % 2 ? '#fff4e0' : RED;
    s.push(path(poly([[a + 7, ST.top], [a + w + 7 - (k === n - 1 ? 8 : 0), ST.top], [a + w, ST.val - 12], [a, ST.val - 12]]), { fill }), path(`M${n1(a)} ${ST.val - 12}h${n1(w)}v7q${n1(-w / 2)} 11 ${n1(-w)} 0z`, { fill, stroke: INK, sw: 1.7 }));
  }
  s.push(path(poly([[ST.x0 - 1, ST.top], [ST.x1 + 7, ST.top], [ST.x1 + 8, ST.val - 12], [ST.x0 - 8, ST.val - 12]]), { stroke: INK, sw: 2.6 }), path(poly([[ST.x0 - 1, ST.top], [ST.x1 + 7, ST.top], [ST.x1 + 7, ST.top + 12], [ST.x0 - 3, ST.top + 12]]), { fill: '#ffffff', opacity: 0.28 }));
  // His name on top.
  s.push(inked(poly(crookedRect(38, 107, 112, 20, 1, 1)), '#ffd34a', 2.4), text(94, 122, 'PEANUTS', { size: 14, fill: '#8a2a20', spacing: 2 }));
  return at(SQ.stall, s.join(''));
}

const nut = (x: number, y: number, a: number, k = 1) => group(inked('M-8 0q0 -5 5 -5q3 0 4 2q1 -2 4 -2q5 0 5 5q0 5 -5 5q-3 0 -4 -2q-1 2 -4 2q-5 0 -5 -5z', '#e6b878', 1.5) + path('M-5 -1h2M3 1h3', { stroke: '#b07a3e', sw: 1 }), `translate(${x} ${y}) rotate(${a}) scale(${k})`);
/** The stall's front, over Mr Bellows' legs: the price, a heap of nuts, paper cones. */
export function stallFront(): string {
  const s: string[] = [];
  const y = ST.desk;
  // The heap in its tray.
  s.push(inked(`M52 ${y}l4 -9h78l4 9z`, '#8a5a30', 1.8));
  const r = rng(9);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row * 2; i++) s.push(nut(64 + row * 11 + i * 12.4, y - 9 - row * 6, (r() - 0.5) * 70, 0.9));
  for (const x of [30, 158]) s.push(inked(`M${x} ${y}l-9 -22h18z`, '#fff4dc', 1.6), path(`M${x - 6} ${y - 15}h12M${x - 4} ${y - 9}h8`, { stroke: RED, sw: 2 }), nut(x - 4, y - 24, 20, 0.62), nut(x + 4, y - 25, -30, 0.62));
  s.push(rect(ST.x0 - 6, y - 1, ST.x1 - ST.x0 + 12, 8, { fill: '#e0ae6a', stroke: INK, sw: 2.2 }, 2));
  s.push(inked(poly([[ST.x0, y + 7], [ST.x1, y + 7], [ST.x1, ST.front], [ST.x0, ST.front]]), '#b87a44', 2.6));
  for (let yy = y + 20; yy < ST.front; yy += 13) s.push(line([ST.x0 + 2, yy], [ST.x1 - 2, yy], '#8a5228', 1.4));
  // The price board.
  s.push(inked(poly(crookedRect(36, 309, 112, 36, 1, -1)), '#2f4a42', 2.4), rect(40, 312, 104, 30, { stroke: '#c89458', sw: 2 }), nut(56, 328, -18, 0.9), nut(74, 326, 24, 0.9), text(114, 334, '= £1', { size: 18, fill: '#fff8e0' }));
  return at(SQ.counter, s.join(''));
}

// ---- the bench ------------------------------------------------------------------------------------

export function bench(): string {
  const b = SQ.bench;
  const s: string[] = [shadow(b.x + 52, 354, 50, 4, 0.28)];
  for (const x of [b.x + 14, b.x + b.w - 14]) s.push(path(`M${x} 292V354M${x} 326q10 -2 10 12`, { stroke: INK, sw: 6.6 }), path(`M${x} 292V354`, { stroke: '#4a5468', sw: 3 }), path(`M${x - 7} 354h14`, { stroke: INK, sw: 4 }));
  for (const [y, c] of [[290, '#c88a4a'], [302, '#b87838'], [325, '#d89a58']] as Array<[number, string]>) s.push(inked(poly(crookedRect(b.x + 4, y, b.w - 8, 9, 0, 0.6)), c, 2.2), path(`M${b.x + 12} ${y + 3}h${b.w - 34}`, { stroke: '#f4cc94', sw: 1.4 }));
  s.push(rect(b.x + 40, 292, 24, 6, { fill: GOLD, stroke: INK, sw: 1.2 }, 1));
  return at(b, s.join(''));
}

// ---- the class ----------------------------------------------------------------------------------------

interface KidLook {
  hair: string;
  style: 'afro' | 'pony' | 'plaits' | 'spiky' | 'bob';
  skin: string;
  skirt?: boolean;
}
const KIDS: Array<KidLook & { x: number; y: number }> = [
  { x: 22, y: 112, hair: '#1e1424', style: 'afro', skin: '#8a5530' },
  { x: 53, y: 106, hair: '#f1d36b', style: 'pony', skin: '#f6cba2', skirt: true },
  { x: 83, y: 113, hair: '#8a4a22', style: 'spiky', skin: '#f2c9a0' },
  { x: 113, y: 106, hair: '#2a1a14', style: 'plaits', skin: '#c48658', skirt: true },
  { x: 142, y: 112, hair: '#c45f14', style: 'bob', skin: '#eab48a', skirt: true },
];
type KidPose = 'stand' | 'run' | 'sit';

/** A classmate from the front, feet at (0, 0), 92 px: the navy blazer and the striped tie of Hilltop School. */
function kid(k: KidLook, pose: KidPose, f: number, seed: number): string {
  const s: string[] = [];
  const up = (f + seed) % 2;
  const navy = '#2c3d74';
  const sock = '#f2f2f6';
  let hip = -33;
  if (pose === 'sit') {
    // Cross-legged on the ground, a book in both hands.
    hip = -14;
    s.push(path('M-6 -10Q-20 -8 -15 -2H6M6 -10Q20 -8 15 -2H-4', { stroke: INK, sw: 9.6 }), path('M-6 -10Q-20 -8 -15 -2H6M6 -10Q20 -8 15 -2H-4', { stroke: k.skirt ? sock : '#5a6274', sw: 6 }));
  } else {
    const legs: Array<[number, number, number]> = pose === 'run' ? (up ? [[-5, -13, -9], [5, 6, -1]] : [[-5, -6, -1], [5, 13, -9]]) : [[-5, -6, 0], [5, 6, 0]];
    for (const [hx, fx, fy] of legs) {
      const mid = pose === 'run' && fy < -2 ? [hx + (fx > 0 ? 7 : -7), -20] : [(hx + fx) / 2, -17];
      const d = `M${hx} ${hip + 2}Q${mid[0]} ${mid[1]} ${fx} ${fy - 4}`;
      s.push(path(d, { stroke: INK, sw: 8.4 }), path(d, { stroke: k.skirt ? k.skin : '#5a6274', sw: 5 }), k.skirt ? path(`M${(fx + mid[0]) / 2} ${fy - 11}L${fx} ${fy - 5}`, { stroke: sock, sw: 5 }) : '');
      s.push(inked(`M${fx - 5} ${fy - 5}h10q3 3 1 6h-12q-2 -3 1 -6z`, '#3a2a2a', 1.6));
    }
  }
  const top = hip - 27 - (pose === 'stand' ? up * 0.8 : 0);
  if (k.skirt && pose !== 'sit') s.push(inked(`M-9 ${hip - 4}H9L13 ${hip + 11}Q0 ${hip + 14} -13 ${hip + 11}z`, '#6a7288', 1.8), path(`M-4 ${hip}l-2 11M4 ${hip}l2 11`, { stroke: INK, sw: 1 }));
  // Arms: down, up in the air, or round the book.
  const arms: Array<[Pt, Pt]> =
    pose === 'run'
      ? [[[-18, top - 2 - up * 5], [-19, top - 15 - up * 4]], [[18, top - 6 + up * 5], [19, top - 19 + up * 4]]]
      : pose === 'sit'
        ? [[[-16, top + 17], [-8, top + 21]], [[16, top + 17], [8, top + 21]]]
        : [[[-14, top + 14], [-12, top + 26]], [[14, top + 14], [12, top + 26]]];
  const armArt = arms.map(([e, h], i) => {
    const d = `M${i ? 9 : -9} ${top + 4}Q${e[0]} ${e[1]} ${h[0]} ${h[1]}`;
    return path(d, { stroke: INK, sw: 8.4 }) + path(d, { stroke: navy, sw: 5 }) + circle(h[0], h[1], 3.2, { fill: k.skin, stroke: INK, sw: 1.4 });
  });
  s.push(inked(`M-11 ${hip}L-12 ${top + 5}Q-9 ${top - 1} 0 ${top - 1}Q9 ${top - 1} 12 ${top + 5}L11 ${hip}z`, navy, 2));
  s.push(path(`M-5 ${top - 1}L0 ${top + 11}L5 ${top - 1}z`, { fill: '#ffffff', stroke: INK, sw: 1.1 }), inked(`M-1.8 ${top + 1}h3.6l1.4 13l-3.2 4l-3.2 -4z`, '#e8862a', 1), path(`M-2 ${top + 7}l4 -2M-2.4 ${top + 12}l5 -2`, { stroke: '#ffd84a', sw: 1.4 }), circle(7.4, top + 9, 2, { fill: GOLD, stroke: INK, sw: 0.8 }));
  if (pose === 'sit') {
    s.push(inked(`M0 ${top + 14}L-15 ${top + 11}V${top + 26}L0 ${top + 29}L15 ${top + 26}V${top + 11}z`, ['#d8433f', '#3f7fc0', '#ffc23a', '#5a9a52', '#a05ab0'][seed % 5], 1.8), line([0, top + 14], [0, top + 29], INK, 1.4), text(-7.4, top + 23, '7', { size: 9, fill: '#ffffff' }));
  }
  s.push(...armArt);
  // The head.
  const hy = top - 14;
  const h: string[] = [];
  if (k.style === 'afro') h.push(inked(puff(0, hy - 4, 18, 16, 9, 3, 0.13), k.hair, 1.8));
  if (k.style === 'plaits') for (const m of [-1, 1]) h.push(inked(`M${m * 10} ${hy}q${m * 9} 8 ${m * 6} 22l${-m * 5} 1q0 -10 ${-m * 5} -20z`, k.hair, 1.5), circle(m * 13.6, hy + 22, 2.6, { fill: '#e8503a', stroke: INK, sw: 1 }));
  if (k.style === 'pony') h.push(inked(`M10 ${hy - 10}q14 -2 10 20q-5 0 -7 -4q0 -8 -6 -10z`, k.hair, 1.6), circle(11, hy - 9, 2.8, { fill: '#e070a8', stroke: INK, sw: 1.1 }));
  if (k.style === 'bob') h.push(inked(`M-16 ${hy + 10}Q-19 ${hy - 16} 0 ${hy - 16}Q19 ${hy - 16} 16 ${hy + 10}Q8 ${hy + 13} 0 ${hy + 8}Q-8 ${hy + 13} -16 ${hy + 10}z`, k.hair, 1.8));
  h.push(circle(-13, hy + 2, 3.2, { fill: k.skin, stroke: INK, sw: 1.4 }), circle(13, hy + 2, 3.2, { fill: k.skin, stroke: INK, sw: 1.4 }), ellipse(0, hy, 13, 13.6, { fill: k.skin, stroke: INK, sw: 2 }));
  if (k.style === 'spiky') h.push(inked(`M-13 ${hy - 3}l-3 -9l6 2l0 -8l6 5l3 -8l5 7l6 -5l0 8l5 0l-3 8q-6 -5 -12 -4q-7 -1 -13 4z`, k.hair, 1.6));
  else if (k.style === 'bob') h.push(inked(`M-13.4 ${hy - 1}Q-13 ${hy - 14.4} 0 ${hy - 14.4}Q13 ${hy - 14.4} 13.4 ${hy - 1}Q6 ${hy - 6} 0 ${hy - 6}Q-6 ${hy - 6} -13.4 ${hy - 1}z`, k.hair, 1.5));
  else if (k.style === 'afro') h.push(path(`M-12 ${hy - 6}Q0 ${hy - 15} 12 ${hy - 6}`, { stroke: k.hair, sw: 6 }));
  else h.push(inked(`M-13.4 ${hy - 1}Q-13 ${hy - 14.4} 0 ${hy - 14.4}Q13 ${hy - 14.4} 13.4 ${hy - 1}Q9 ${hy - 9} 2 ${hy - 9}Q-7 ${hy - 8} -13.4 ${hy - 1}z`, k.hair, 1.5));
  const look = pose === 'sit' ? [0, 1.6] : [up ? 1 : -0.6, -0.4];
  for (const m of [-1, 1]) h.push(ellipse(m * 5, hy + 1, 3.6, 4.2, { fill: '#ffffff', stroke: INK, sw: 1.2 }), circle(m * 5 + look[0], hy + 1 + look[1], 1.6, { fill: INK }));
  h.push(circle(-8.6, hy + 6.4, 2.2, { fill: '#ff8a8a', opacity: 0.55 }), circle(8.6, hy + 6.4, 2.2, { fill: '#ff8a8a', opacity: 0.55 }));
  h.push(pose === 'run' ? path(`M-5 ${hy + 6}q5 9 10 0z`, { fill: '#8a2234', stroke: INK, sw: 1.4 }) : pose === 'sit' ? path(`M-2.6 ${hy + 9}h5`, { stroke: INK, sw: 1.6 }) : path(`M-4 ${hy + 7}q4 4 8 0`, { stroke: INK, sw: 1.6 }));
  s.push(group(h, pose === 'run' ? `rotate(${up ? 5 : -5} 0 ${hy + 12})` : pose === 'stand' ? `rotate(${up ? 1.6 : -1.2} 0 ${hy + 12})` : undefined));
  return s.join('');
}

function classRow(pose: KidPose, f: number): string {
  return KIDS.map((k, i) => {
    const hop = pose === 'run' ? ((f + i) % 2 ? -7 : 0) : 0;
    return ellipse(k.x + 3, k.y + 1, 15, 4, { fill: '#2a1c30', opacity: 0.24 }) + group(kid(k, pose, f, i), `translate(${k.x} ${k.y + hop})`);
  }).join('');
}

// ---- pigeons ---------------------------------------------------------------------------------------------

/** A London pigeon, facing right; its feet at (22, 34) in the box. */
export const PIGEON5 = { w: 46, h: 38, foot: 35 };
type PigeonPose = 'stand' | 'peck' | 'walk0' | 'walk1' | 'sit' | 'proud' | 'fly0' | 'fly1';
export function pigeon5(p: PigeonPose): string {
  const fly = p === 'fly0' || p === 'fly1';
  const sit = p === 'sit';
  const dy = sit ? 7 : fly ? -3 : 0;
  const s: string[] = [];
  if (!fly) s.push(ellipse(22, 35, 13, 2.4, { fill: '#2a1c30', opacity: 0.25 }));
  if (!sit && !fly) {
    const [a, b] = p === 'walk0' ? [15, 27] : p === 'walk1' ? [23, 19] : [18, 24];
    s.push(path(`M19 26L${a} 34h4M23 26L${b} 34h4`, { stroke: INK, sw: 3.4 }), path(`M19 26L${a} 34h4M23 26L${b} 34h4`, { stroke: '#f0806a', sw: 1.6 }));
  }
  const g: string[] = [];
  if (fly) g.push(path(p === 'fly0' ? 'M18 17Q8 0 14 1Q24 4 26 16z' : 'M18 19Q8 34 14 33Q24 30 26 20z', { fill: '#7e88a8', stroke: INK, sw: 1.8 }));
  g.push(inked('M10 18L1 15L2 21L9 24z', '#7a84a4', 1.6));
  g.push(inked('M7 20Q9 12 21 12Q32 12 33 20Q31 29 20 29Q10 29 7 20z', '#a4acc6', 2));
  if (!fly) g.push(inked(p === 'proud' ? 'M17 16Q8 8 11 1Q20 3 25 17Q22 22 17 16z' : 'M10 19Q15 13 24 17Q24 25 15 26Q10 24 10 19z', '#8b94b4', 1.5), path(p === 'proud' ? 'M14 6l5 8' : 'M13 21q6 2 10 -1', { stroke: '#4f5876', sw: 1.6 }));
  else g.push(path(p === 'fly0' ? 'M21 17Q18 1 25 3Q31 9 29 18z' : 'M21 19Q20 34 27 32Q31 28 29 20z', { fill: '#8b94b4', stroke: INK, sw: 1.8 }));
  const [hx, hy] = p === 'peck' ? [37, 26] : p === 'proud' ? [32, 5] : p === 'walk1' ? [36, 9] : [33, 8];
  g.push(path(`M29 18Q${hx - 3} ${hy + 6} ${hx} ${hy}`, { stroke: INK, sw: 10 }), path(`M29 18Q${hx - 3} ${hy + 6} ${hx} ${hy}`, { stroke: '#58a08a', sw: 6.4 }), path(`M29 19Q${hx - 1} ${hy + 9} ${hx} ${hy + 5}`, { stroke: '#a068b0', sw: 2.6 }));
  g.push(circle(hx, hy, 5.2, { fill: '#8a94b4', stroke: INK, sw: 1.8 }), circle(hx + 1.6, hy - 1, 2.4, { fill: '#ffffff', stroke: INK, sw: 0.9 }), circle(hx + 2.2, hy - 0.8, 1.1, { fill: '#e8502a' }));
  g.push(p === 'proud' ? inked(`M${hx + 4} ${hy - 1}l6 -2l-4 4l4 2l-6 0z`, '#f2c43a', 1.1) : p === 'peck' ? inked(`M${hx + 2} ${hy + 3}l5 5l-1 -7z`, '#f2c43a', 1.1) : inked(`M${hx + 4.4} ${hy}l6 1.6l-6 2z`, '#f2c43a', 1.1));
  s.push(group(g, `translate(0 ${dy})`));
  return s.join('');
}

// ---- a feather duster in Kit's hand, the gold dust -----------------------------------------------------------

/** The duster, held out to the right: the hand at (6, 52). */
export const DUSTER = { w: 64, h: 60, hand: { x: 7, y: 51 } };
export const dusterArt = (): string =>
  path('M7 51L32 26', { stroke: INK, sw: 7.4 }) + path('M7 51L32 26', { stroke: '#a8693a', sw: 3.8 }) + inked('M27 31Q21 20 31 18Q29 8 41 10Q46 2 52 10Q62 9 59 20Q64 28 54 29Q52 38 43 34Q34 40 27 31Z', '#f08ab8', 2.5) + path('M36 26L49 14M40 30L54 21', { stroke: '#ffd2e4', sw: 2.2 });

const frames = <T,>(list: T[], key: (v: T, i: number) => string, w: number, h: number, art: (v: T, i: number) => string): SvgImageAsset[] => list.map((v, i) => ({ key: key(v, i), width: w, height: h, svg: art(v, i) }));
const PIGEON_POSES: PigeonPose[] = ['stand', 'peck', 'walk0', 'walk1', 'sit', 'proud', 'fly0', 'fly1'];
const CLASS_FRAMES: Array<[KidPose, number]> = [['stand', 0], ['stand', 1], ['run', 0], ['run', 1], ['sit', 0], ['sit', 1]];
const NOSE_FRAMES: Array<['idle' | 'sniff' | 'gulp' | 'full', number]> = [['idle', 0], ['idle', 1], ['sniff', 0], ['sniff', 1], ['gulp', 0], ['full', 0]];

export const SQUARE_IMAGES: SvgImageAsset[] = [
  ...flowerFrames('sq-giant', 'giant', GIANT.w, GIANT.h, GK),
  ...flowerFrames('sq-bud', 'small', BUD.w, BUD.h, BK),
  ...frames(CLASS_FRAMES, ([p, f]) => `sq-class-${p}-${f}`, SQ.classmates.w, SQ.classmates.h, ([p, f]) => classRow(p, f)),
  ...frames(PIGEON_POSES, (p) => `sq-pigeon-${p}`, PIGEON5.w, PIGEON5.h, (p) => pigeon5(p)),
  ...frames(NOSE_FRAMES, ([s, f]) => `sq-nose-${s}-${f}`, SQ.nose.w, SQ.nose.h, ([s, f]) => group(vineNose(s, f), `scale(${NK})`)),
  ...frames([0, 1, 2, 3], (f) => `sq-dust-${f}`, GOLDDUST.w, GOLDDUST.h, (f) => goldDust(f)),
  { key: 'sq-bus', width: 190, height: 158, svg: group(busArt(13), 'scale(0.6)') },
];

const anim = (key: string, frameRate: number, textures: string[]): AnimAsset => ({ key, frameRate, textures });
export const SQUARE_ANIMS: AnimAsset[] = [
  ...flowerAnims('sq-giant'),
  ...flowerAnims('sq-bud'),
  anim('sq-class-stand', 1.6, ['sq-class-stand-0', 'sq-class-stand-1']),
  anim('sq-class-run', 7, ['sq-class-run-0', 'sq-class-run-1']),
  anim('sq-class-sit', 0.9, ['sq-class-sit-0', 'sq-class-sit-1']),
  anim('sq-pigeon', 2.6, ['stand', 'stand', 'peck', 'stand', 'peck', 'peck', 'stand', 'stand', 'stand'].map((p) => `sq-pigeon-${p}`)),
  anim('sq-pigeon-walk', 7, ['walk0', 'walk1'].map((p) => `sq-pigeon-${p}`)),
  anim('sq-pigeon-sit', 1, ['sq-pigeon-sit']),
  anim('sq-pigeon-proud', 4, ['proud', 'stand'].map((p) => `sq-pigeon-${p}`)),
  anim('sq-pigeon-fly', 11, ['fly0', 'fly1'].map((p) => `sq-pigeon-${p}`)),
  anim('sq-nose', 2, ['sq-nose-idle-0', 'sq-nose-idle-1', 'sq-nose-idle-0', 'sq-nose-sniff-0', 'sq-nose-sniff-1', 'sq-nose-idle-1']),
  anim('sq-nose-sniff', 7, ['sq-nose-sniff-0', 'sq-nose-sniff-1']),
  anim('sq-nose-gulp', 1, ['sq-nose-gulp-0']),
  anim('sq-nose-full', 1, ['sq-nose-full-0']),
  anim('sq-dust', 6, ['sq-dust-0', 'sq-dust-1', 'sq-dust-2', 'sq-dust-3']),
];

/** A loose leaf: some sway on the tower by themselves, one flies into the big nose. */
export const LEAF = { w: 44, h: 34 };
export const looseLeaf = (): string => vineLeaf(3, 16, 38, 4);
