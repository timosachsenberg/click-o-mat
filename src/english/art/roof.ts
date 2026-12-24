import type { SvgImageAsset } from '../../engine/types';
import {
  INK,
  blob,
  circle,
  curve,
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
  puff,
  radial,
  rect,
  rng,
  text,
  wobble,
  type Pt,
} from '../../game/art/toon';
import { moustache } from './cast/bellows';

/**
 * The roof (chapter 3, scene 5; chapter3-spec.md §2.8): the flat lead
 * terrace on top of Kit's house at twelve o'clock. On the left the attic's
 * brick gable with the round window (the attic's, seen from outside) and the
 * crate under it; the attic's slate roof runs on to the right behind the
 * terrace, with its chimney (and its pigeon) and the hole the plant grew out
 * of. The plant's flower head, as big as a car, towers over everything in
 * the middle and sings. Behind: London at noon — the Shard, Big Ben, the BT
 * Tower, Tower Bridge, St Paul's, the London Eye — and the neighbours' roofs
 * with a man in pyjamas and a cat who cannot stand the noise. On the right,
 * the sloping roof of Mum and Dad's bedroom with its skylight. At the front
 * a low parapet, and over it the heads and phones of the street below.
 *
 * Everything is drawn in room coordinates; `cut()` moves a piece into a
 * layer of its own. The frame sets (the plant, Mr Bellows in the window, the
 * pyjama man, the crowd, the rain) are `SvgImageAsset`s for the room's
 * `assets.svgImages`.
 */

export const W = 960;
export const H = 450;

const n1 = (v: number) => Math.round(v * 10) / 10;
const P = (p: Pt) => `${n1(p[0])} ${n1(p[1])}`;

/** A layer's box in room coordinates. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const B = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

/** The roof's plan (room coordinates). */
export const RF = {
  /** The terrace's back edge (the attic roof's gutter above it). */
  back: 348,
  gable: { x1: 205, eave: 118, peak: [102, 26] as Pt },
  window: { cx: 112, cy: 262, r: 46 },
  crate: B(80, 334, 70, 38),
  /** The attic's slate roof behind the terrace. */
  roof: { x0: 196, x1: 664, ridge: 206, gutter: 340 },
  chimney: { x0: 282, x1: 322, coping: 160, base: 262 },
  /** Where the plant comes out of the attic roof. */
  hole: [578, 312] as Pt,
  /** The flower head's centre and its petals' reach. */
  head: [585, 152] as Pt,
  /** The washing line: tied to the plant's stem, and to a pole on Mum's roof. */
  lineA: [594, 262] as Pt,
  lineB: [826, 246] as Pt,
  lineSag: [712, 300] as Pt,
  mumroof: { x0: 796, x1: 960, front: 376, top: 294 },
  skylight: B(820, 318, 80, 48),
  pots: B(160, 352, 96, 48),
};

// ---- palette ---------------------------------------------------------------------

const SKY_TOP = '#3d98e4';
const SKY_MID = '#7cc4f4';
const SKY_LOW = '#d2ecfb';
const FAR = '#a9c3dc';
const FAR_SH = '#90abc8';
const FAR_HI = '#c6d9ec';
const FAR_INK = '#7a98b8';
const SLATE = '#5e6b82';
const SLATE_SH = '#465166';
const SLATE_HI = '#7d8ba2';
const SLATE_LT = '#9aa7bc';
const NSLATE = '#6f7c92';
const NSLATE_SH = '#56627a';
const BRICK = '#b85c46';
const BRICK_SH = '#8c3e30';
const BRICK2 = '#c87a52';
const TRIM = '#f6f1e6';
const TRIM_SH = '#cdc4b2';
const WOOD = '#8a5a3a';
const WOOD_SH = '#5f3b24';
const WOOD_HI = '#b47c50';
const LEAD = '#8e98a6';
const LEAD_SH = '#6c7584';
const LEAD_HI = '#b2bac6';
const POT = '#d2733e';
const POT_SH = '#a4512a';
const POT_HI = '#eb9a64';
const LEAF = '#4aa84a';
const LEAF_SH = '#2f7a34';
const LEAF_HI = '#86d062';
const STEM = '#4c9a3e';
const STEM_SH = '#2f6e2a';
const STEM_HI = '#7cc456';
const TOMATO = '#e8322a';
const TOMATO_SH = '#b01e1a';
const PETAL_Y = '#ffd23a';
const PETAL_Y_SH = '#e8a417';
const PETAL_O = '#ff9a2a';
const PETAL_O_SH = '#d86a12';
const FACE = '#ffe27a';
const FACE_SH = '#f0b648';
const SEED = '#c07a2a';
const CHEEK = '#ff8aa0';
const MOUTH = '#8a2234';
const TONGUE = '#ff7a96';
const PIGEON = '#a3a9b8';
const PIGEON_SH = '#7b8294';
const PIGEON_NECK = '#7fb59a';
const TOWEL_G = '#e8b84a';
const TOWEL_P = '#ff8ab8';
const TOY_BLUE = '#5a9ae8';
const TOY_SH = '#3f78c4';
const SKIN = '#f4c09a';
const SKIN_SH = '#d48f6a';
const MANE = '#d9762b';
const MANE_SH = '#a8521a';
const MANE_HI = '#f4a05a';
const WATER = '#6cc4ff';
const WATER_HI = '#e6f6ff';

/** Move room-coordinate art into a layer at (x, y). */
export function cut(x: number, y: number, art: string): string {
  return group(art, `translate(${-x} ${-y})`);
}

const clipDef = (id: string, d: string) => `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
const clipped = (id: string, body: string | string[]) => group(body, undefined, `clip-path="url(#${id})"`);

/** A brick-course pattern (id) for walls. */
function bricks(id: string, base: string, mortar: string, dark: string, w = 22, h = 11): string {
  const hw = w / 2;
  const hh = h / 2;
  return (
    `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">` +
    rect(0, 0, w, h, { fill: base }) +
    path(`M0 0.6H${w}M0 ${hh + 0.6}H${w}M0 0V${hh}M${hw} ${hh}V${h}M${w} 0V${hh}`, { stroke: mortar, sw: 1.2 }) +
    rect(1, 1.4, hw - 2, hh - 1.4, { fill: dark, opacity: 0.2 }) +
    rect(hw + 1, hh + 1.4, hw * 0.45, hh - 2, { fill: '#ffffff', opacity: 0.09 }) +
    `</pattern>`
  );
}

/** A slate-course pattern (id): staggered rows of slates. */
function slates(id: string, base: string, edge: string, light: string, w = 24, h = 11): string {
  const hw = w / 2;
  return (
    `<pattern id="${id}" width="${w}" height="${h * 2}" patternUnits="userSpaceOnUse">` +
    rect(0, 0, w, h * 2, { fill: base }) +
    rect(0, h - 2.2, w, 2.2, { fill: edge, opacity: 0.85 }) +
    rect(0, h * 2 - 2.2, w, 2.2, { fill: edge, opacity: 0.85 }) +
    path(`M0.6 0V${h}M${hw + 0.6} ${h}V${h * 2}`, { stroke: edge, sw: 1.1 }) +
    rect(1.6, 0.8, hw - 4, 1.6, { fill: light, opacity: 0.5 }) +
    rect(hw + 1.6, h + 0.8, hw - 5, 1.6, { fill: light, opacity: 0.5 }) +
    `</pattern>`
  );
}

/** A few slates a shade lighter or darker, for life (inside a clip). */
function slateNoise(x0: number, y0: number, x1: number, y1: number, seed: number, w = 24, h = 11): string {
  const r = rng(seed);
  const s: string[] = [];
  for (let k = 0; k < ((x1 - x0) * (y1 - y0)) / 900; k++) {
    const row = Math.floor((y0 + r() * (y1 - y0)) / h);
    const off = row % 2 ? w / 2 : 0;
    const col = Math.floor((x0 + r() * (x1 - x0) - off) / w);
    const x = col * w + off + 1.4;
    const y = row * h;
    s.push(rect(x, y, w - 2, h - 2.4, { fill: r() < 0.5 ? '#ffffff' : '#1e2436', opacity: 0.06 + r() * 0.08 }));
  }
  return s.join('');
}

/** A fat cartoon cloud (`dark`: the rain cloud). */
function cloud(cx: number, cy: number, rx: number, ry: number, seed: number, dark = false): string {
  const r = rng(seed);
  const n = 4 + (seed % 2);
  const base = cy + ry * 0.55;
  const x0 = cx - rx;
  const ws = Array.from({ length: n }, (_, i) => 0.7 + r() * 0.5 + (i > 0 && i < n - 1 ? 0.5 : 0));
  const sum = ws.reduce((a, b) => a + b, 0);
  let x = x0;
  let d = `M${n1(x0)} ${n1(base)}`;
  for (const w of ws) {
    const chord = (w / sum) * rx * 2;
    const rad = chord * (0.5 + r() * 0.08);
    x += chord;
    d += `A${n1(rad)} ${n1(Math.min(rad, ry * 1.5))} 0 0 1 ${n1(x)} ${n1(base)}`;
  }
  d += `Q${n1(cx)} ${n1(base + ry * 0.35)} ${n1(x0)} ${n1(base)}Z`;
  const [sh, body, hi] = dark ? ['#4f586a', '#6c778a', '#8d98aa'] : ['#d2e6f6', '#ffffff', '#ffffff'];
  return (
    path(d, { fill: sh }) +
    group([path(d, { fill: body })], `translate(${n1(cx * 0.06)} ${n1(-ry * 0.22 + base * 0.06)}) scale(0.94)`) +
    path(d, { stroke: INK, sw: 2.2 }) +
    path(`M${n1(cx - rx * 0.55)} ${n1(base - ry * 0.55)}q${n1(rx * 0.2)} -${n1(ry * 0.5)} ${n1(rx * 0.45)} -${n1(ry * 0.25)}`, { stroke: hi, sw: 3, opacity: dark ? 0.6 : 0.9 })
  );
}

// ---- the sky ---------------------------------------------------------------------

/** The noon sky: the sun, two white clouds and the grey one that waits at
 *  the right edge (the rain of the ending). */
export function skyArt(): string {
  const s: string[] = [];
  s.push(defs(linear('rfSky', 0, 0, 0, 300, [[0, SKY_TOP], [0.55, SKY_MID], [1, SKY_LOW]])));
  s.push(rect(0, 0, W, H, { fill: 'url(#rfSky)' }));
  s.push(glow('rfSun', 250, 0, 300, '#fff6c8', 0.7, 210));
  s.push(circle(250, -14, 42, { fill: '#ffe680', stroke: INK, sw: 2.4 }));
  s.push(circle(243, -20, 28, { fill: '#fff4b8', opacity: 0.8 }));
  for (let k = 0; k < 7; k++) {
    const a = Math.PI * (0.08 + k * 0.14);
    s.push(path(`M${n1(250 + Math.cos(a) * 52)} ${n1(-14 + Math.sin(a) * 52)}L${n1(250 + Math.cos(a) * 72)} ${n1(-14 + Math.sin(a) * 72)}`, { stroke: '#ffd84a', sw: 4, opacity: 0.8 }));
  }
  s.push(cloud(452, 30, 76, 18, 4));
  s.push(cloud(770, 96, 50, 14, 9));
  s.push(cloud(338, 128, 34, 10, 7));
  s.push(cloud(930, 52, 84, 24, 11, true));
  return s.join('');
}

/** The sky in the rain (it fades in over the noon sky at the end). */
export function skyRainArt(): string {
  return defs(linear('rfSkyR', 0, 0, 0, 300, [[0, '#6f7f96'], [0.6, '#9aa8ba'], [1, '#c6d0dc']])) + rect(0, 0, W, H, { fill: 'url(#rfSkyR)' });
}

/** The rain cloud over the roof at the end (it drifts in from the right). */
export function rainCloudArt(): string {
  const s: string[] = [];
  s.push(cloud(760, 40, 220, 46, 13, true));
  s.push(cloud(470, 30, 170, 38, 15, true));
  s.push(cloud(220, 18, 150, 30, 17, true));
  s.push(cloud(880, 96, 110, 26, 19, true));
  return s.join('');
}

// ---- London ----------------------------------------------------------------------

/** London far away, pale and wobbly: the Shard, Big Ben, the BT Tower,
 *  Tower Bridge, St Paul's and the London Eye, over a haze of roofs. */
export function skylineArt(): string {
  const s: string[] = [];
  const st = { fill: FAR, stroke: FAR_INK, sw: 1.4 };
  // A haze of far roofs and towers along the horizon.
  const r = rng(23);
  let hz = 'M196 262';
  for (let x = 196; x < 960; x += 14 + r() * 18) {
    const h = 222 + r() * 26;
    hz += `V${n1(h)}H${n1(x + 10 + r() * 16)}`;
  }
  hz += 'V262Z';
  s.push(path(hz, { fill: FAR_HI, opacity: 0.9 }));
  // The Shard: a tall glass splinter.
  s.push(path(wobble([[234, 214], [251, 40], [255, 44], [272, 214]], { seed: 3, wobble: 1 }), st));
  s.push(path('M251 48L246 210M253 56L262 210M249 90L258 92M247 130L262 132M245 170L266 172', { stroke: FAR_HI, sw: 1.2 }));
  s.push(path('M255 44l8 -10M251 40l-3 -9', { stroke: FAR_INK, sw: 1.2 }));
  // Big Ben (the Elizabeth Tower).
  s.push(path(wobble([[397, 214], [397, 110], [421, 110], [421, 214]], { seed: 5, wobble: 0.8 }), st));
  s.push(path(wobble([[392, 110], [392, 76], [426, 76], [426, 110]], { seed: 6, wobble: 0.6 }), st));
  s.push(circle(409, 93, 11, { fill: '#e8f0f8', stroke: FAR_INK, sw: 1.4 }));
  s.push(path('M409 93V86M409 93l5 3', { stroke: FAR_INK, sw: 1.4 }));
  s.push(path(wobble([[395, 76], [395, 62], [423, 62], [423, 76]], { seed: 7, wobble: 0.5 }), st));
  s.push(path('M393 62L409 20L425 62Z', st));
  s.push(path('M409 20V10', { stroke: FAR_INK, sw: 1.6 }));
  for (const x of [392, 426]) s.push(path(`M${x - 3} 76l3 -10l3 10z`, st));
  for (let y = 120; y < 210; y += 14) s.push(path(`M401 ${y}h4v8h-4zM413 ${y}h4v8h-4z`, { fill: FAR_SH }));
  s.push(path('M399 110V214', { stroke: FAR_HI, sw: 1.6 }));
  // The BT Tower: a thin stick with rings.
  s.push(path(wobble([[454, 214], [454, 96], [466, 96], [466, 214]], { seed: 9, wobble: 0.5 }), st));
  for (const y of [100, 110, 124]) s.push(rect(450, y, 20, 6, st, 2));
  s.push(path('M460 96V70', { stroke: FAR_INK, sw: 2 }));
  // Tower Bridge: two gothic towers and the walkway between them.
  for (const x of [700, 760]) {
    s.push(path(wobble([[x - 10, 262], [x - 10, 196], [x + 10, 196], [x + 10, 262]], { seed: x, wobble: 0.6 }), st));
    s.push(path(`M${x - 11} 196L${x} 176L${x + 11} 196Z`, st));
    for (const dx of [-10, 10]) s.push(path(`M${x + dx - 2} 196l2 -9l2 9z`, st));
    s.push(path(`M${x - 4} 206h8v10h-8z`, { fill: FAR_SH }));
  }
  s.push(rect(710, 202, 40, 6, st));
  s.push(path('M690 222Q672 236 652 246M770 222Q790 236 812 246', { stroke: FAR_INK, sw: 1.6 }));
  // St Paul's: the dome and its lantern.
  s.push(path(wobble([[796, 232], [796, 200], [836, 200], [836, 232]], { seed: 31, wobble: 0.5 }), st));
  s.push(path('M792 202Q792 168 816 164Q840 168 840 202Z', st));
  s.push(path('M800 196Q802 176 816 170', { stroke: FAR_HI, sw: 1.6 }));
  s.push(path('M812 164v-10h8v10z', st));
  s.push(path('M816 154v-10', { stroke: FAR_INK, sw: 1.6 }) + circle(816, 142, 2.4, { fill: FAR, stroke: FAR_INK, sw: 1 }));
  for (let x = 800; x < 834; x += 6) s.push(path(`M${x} 204V230`, { stroke: FAR_SH, sw: 1.4 }));
  // The London Eye, half off the right edge.
  const cx = 914;
  const cy = 152;
  const er = 60;
  s.push(path(`M${cx - 30} 262L${cx} ${cy}L${cx + 24} 262`, { stroke: FAR_INK, sw: 3 }));
  s.push(circle(cx, cy, er, { stroke: FAR_INK, sw: 3.2 }));
  s.push(circle(cx, cy, er, { stroke: FAR, sw: 1.6 }));
  s.push(circle(cx, cy, er * 0.92, { stroke: FAR_SH, sw: 1 }));
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    s.push(line([cx, cy], [cx + Math.cos(a) * er, cy + Math.sin(a) * er], FAR_SH, 0.9));
    s.push(ellipse(cx + Math.cos(a) * (er + 3), cy + Math.sin(a) * (er + 3), 3.4, 2.6, { fill: FAR_HI, stroke: FAR_INK, sw: 0.9 }));
  }
  s.push(circle(cx, cy, 5, { fill: FAR, stroke: FAR_INK, sw: 1.4 }));
  // A crane over the haze, between the towers.
  s.push(path('M352 230V142M330 146H392M352 142l-20 4M386 146v14', { stroke: FAR_INK, sw: 1.6 }));
  return s.join('');
}

// ---- the neighbours' roofs -----------------------------------------------------

/** The dormer the pyjama man leans out of (room). */
export const DORMER = B(686, 248, 52, 60);
/** The pyjama man's layer (two frames: the pillow down, shaken up). */
export const PYJAMA_BOX = B(680, 226, 64, 84);
/** The cat on the far ridge. */
const CAT: Pt = [896, 214];

/** The neighbours' roofs: two slate roofs, chimney stacks with pots,
 *  crooked TV aerials, the dormer (empty: the pyjama man is a layer of his
 *  own while awake), and the cat with its paws on its ears — or, `asleep`,
 *  curled up, with the pyjama man asleep on his pillow. */
export function rooftopsArt(asleep: boolean): string {
  const s: string[] = [];
  s.push(defs(slates('rfNSlate', NSLATE, NSLATE_SH, '#9aa6ba', 20, 9), slates('rfNSlate2', '#7b879c', '#5f6a80', '#a8b3c4', 18, 8), bricks('rfNBrick', BRICK2, '#eab08c', '#9a5434', 16, 8)));
  // Roof B (behind, higher): x 780–960.
  const rb = 'M780 300L800 214H960V300Z';
  s.push(path(rb, { fill: 'url(#rfNSlate2)' }));
  s.push(path('M800 214H960V222H798Z', { fill: '#5a6478' }));
  s.push(path(rb, { stroke: INK, sw: 2 }));
  // Its chimney stack and pots, a wisp of smoke.
  s.push(rect(846, 182, 26, 34, { fill: 'url(#rfNBrick)', stroke: INK, sw: 1.8 }));
  s.push(inked('M843 182h32v-5h-32z', TRIM, 1.3));
  for (const px of [851, 860, 869]) s.push(inked(`M${px - 3} 177l1 -8h4l1 8z`, POT, 1.1));
  s.push(path('M861 166q-6 -10 2 -18q8 -8 0 -18', { stroke: '#ffffff', sw: 4, opacity: 0.5 }));
  // A crooked aerial on roof B.
  s.push(path('M934 214L930 168M914 176L948 168M918 186L944 180M922 196L940 192', { stroke: INK, sw: 2 }));
  // The cat on the ridge.
  s.push(asleep ? catAsleep(CAT) : catEars(CAT));
  // Roof A (nearer): x 640–806, ridge 236, eaves 326.
  const ra = 'M640 326L656 236H806L822 326Z';
  s.push(path(ra, { fill: 'url(#rfNSlate)' }));
  s.push(defs(clipDef('rfRoofA', ra)));
  s.push(clipped('rfRoofA', [slateNoise(640, 236, 822, 326, 41, 20, 9), rect(640, 236, 200, 18, { fill: '#ffffff', opacity: 0.12 }), path('M760 236L822 326H800Z', { fill: '#1e2436', opacity: 0.12 })]));
  s.push(path('M656 236H806L808 244H654Z', { fill: '#4e586c', stroke: INK, sw: 1.6 }));
  for (let x = 660; x < 806; x += 12) s.push(path(`M${x} 244q6 -9 12 0`, { fill: '#5e687c', stroke: INK, sw: 1 }));
  s.push(path(ra, { stroke: INK, sw: 2.2 }));
  // Roof A's gutter.
  s.push(rect(636, 324, 190, 6, { fill: '#9aa3ad', stroke: INK, sw: 1.6 }, 3));
  // Its chimney stack: three pots, a TV aerial bent by the noise.
  s.push(rect(762, 202, 28, 36, { fill: 'url(#rfNBrick)', stroke: INK, sw: 1.8 }));
  s.push(inked('M759 202h34v-6h-34z', TRIM, 1.3));
  for (const px of [767, 776, 785]) s.push(inked(`M${px - 3.5} 196l1 -9h5l1 9z`, POT, 1.1));
  s.push(path('M724 238L722 186M708 194Q722 190 738 196M712 204L734 206M716 214L730 214', { stroke: INK, sw: 2 }));
  s.push(path('M738 196l6 6', { stroke: INK, sw: 2 }));
  // The dormer: a little gable with a window, open, dark inside.
  const d = DORMER;
  s.push(inked(`M${d.x - 4} ${d.y + 16}L${d.x + d.w / 2} ${d.y - 4}L${d.x + d.w + 4} ${d.y + 16}Z`, '#56627a', 1.8));
  s.push(rect(d.x, d.y + 14, d.w, d.h - 14, { fill: TRIM, stroke: INK, sw: 1.8 }));
  s.push(rect(d.x + 6, d.y + 20, d.w - 12, d.h - 26, { fill: '#2a2236', stroke: INK, sw: 1.4 }));
  s.push(rect(d.x + 6, d.y + 20, d.w - 12, 6, { fill: '#000000', opacity: 0.3 }));
  // The open casements, swung out to the sides.
  s.push(inked(`M${d.x + 6} ${d.y + 20}l-10 -4v${d.h - 22}l10 -2z`, '#c8dcea', 1.4));
  s.push(inked(`M${d.x + d.w - 6} ${d.y + 20}l10 -4v${d.h - 22}l-10 -2z`, '#c8dcea', 1.4));
  if (asleep) s.push(pyjamaSleep());
  return s.join('');
}

/** The cat with its paws on its ears, eyes squeezed shut (feet at `at`). */
function catEars(at: Pt): string {
  const [x, y] = at;
  const s: string[] = [];
  const fur = '#5a5560';
  const fur2 = '#e8e2d6';
  s.push(path(`M${x + 8} ${y - 2}q14 -2 12 -14q-1 -6 -5 -5`, { stroke: INK, sw: 4.4 }) + path(`M${x + 8} ${y - 2}q14 -2 12 -14q-1 -6 -5 -5`, { stroke: fur, sw: 2.4 }));
  s.push(inked(`M${x - 9} ${y}Q${x - 11} ${y - 16} ${x} ${y - 18}Q${x + 11} ${y - 16} ${x + 9} ${y}Z`, fur, 1.6));
  s.push(path(`M${x - 4} ${y - 1}q4 -10 8 0`, { fill: fur2 }));
  // Head with ears; both front paws pressed on the ears.
  s.push(inked(`M${x - 9} ${y - 28}l-1 -9l6 5zM${x + 9} ${y - 28}l1 -9l-6 5z`, fur, 1.4));
  s.push(circle(x, y - 24, 8.4, { fill: fur, stroke: INK, sw: 1.6 }));
  s.push(path(`M${x - 6} ${y - 25}l3 1.4l-3 1M${x + 6} ${y - 25}l-3 1.4l3 1`, { stroke: '#f2e8b0', sw: 1.4 }));
  s.push(path(`M${x - 2} ${y - 20}q2 2 4 0`, { stroke: INK, sw: 1 }));
  s.push(inked(`M${x - 6} ${y - 14}q-8 -6 -6 -16q3 -2 5 1q0 8 4 12z`, fur, 1.3));
  s.push(inked(`M${x + 6} ${y - 14}q8 -6 6 -16q-3 -2 -5 1q0 8 -4 12z`, fur, 1.3));
  s.push(ellipse(x - 11, y - 30, 3, 2.6, { fill: fur2, stroke: INK, sw: 1 }) + ellipse(x + 11, y - 30, 3, 2.6, { fill: fur2, stroke: INK, sw: 1 }));
  return s.join('');
}

/** The cat asleep, curled up on the ridge. */
function catAsleep(at: Pt): string {
  const [x, y] = at;
  const fur = '#5a5560';
  return (
    inked(`M${x - 13} ${y}Q${x - 14} ${y - 13} ${x} ${y - 14}Q${x + 14} ${y - 13} ${x + 13} ${y}Z`, fur, 1.6) +
    path(`M${x + 12} ${y - 2}q2 6 -10 4`, { stroke: INK, sw: 4 }) +
    path(`M${x + 12} ${y - 2}q2 6 -10 4`, { stroke: fur, sw: 2.2 }) +
    inked(`M${x - 13} ${y - 14}l-1 -7l5 4zM${x - 3} ${y - 15}l2 -7l3 6z`, fur, 1.3) +
    path(`M${x - 11} ${y - 8}q2 1.6 4 0M${x - 5} ${y - 8}q2 1.6 4 0`, { stroke: '#f2e8b0', sw: 1.2 }) +
    text(x + 10, y - 20, 'z', { size: 9, fill: '#ffffff', stroke: INK, sw: 2 })
  );
}

/** The pyjama man in his dormer: pillow over his head (frame 0), or shaken
 *  at the plant (frame 1). Layer `PYJAMA_BOX`. */
function pyjamaFrame(f: number): string {
  const s: string[] = [];
  const cx = DORMER.x + DORMER.w / 2;
  const sill = DORMER.y + DORMER.h - 4;
  const stripes = 'url(#rfPyj)';
  s.push(defs(`<pattern id="rfPyj" width="6" height="6" patternUnits="userSpaceOnUse">${rect(0, 0, 6, 6, { fill: '#d8e8ff' })}${rect(0, 0, 3, 6, { fill: '#6a8ee0' })}</pattern>`));
  // Shoulders in the window, leaning on the sill.
  s.push(inked(`M${cx - 18} ${sill}Q${cx - 18} ${sill - 18} ${cx} ${sill - 20}Q${cx + 18} ${sill - 18} ${cx + 18} ${sill}Z`, stripes, 1.6));
  // Head: messy hair, face screwed up.
  const hy = sill - 28 - (f ? 1 : 0);
  s.push(circle(cx, hy, 10, { fill: SKIN, stroke: INK, sw: 1.6 }));
  s.push(path(`M${cx - 10} ${hy - 3}q2 -9 10 -9q9 0 10 9q-4 -4 -6 -2q-2 -4 -4 -1q-3 -3 -5 0q-3 -2 -5 3z`, { fill: '#6a4a2a', stroke: INK, sw: 1.2 }));
  s.push(path(`M${cx - 6} ${hy}l4 1M${cx + 6} ${hy}l-4 1`, { stroke: INK, sw: 1.4 }));
  s.push(f ? ellipse(cx, hy + 5, 3, 2.4, { fill: MOUTH, stroke: INK, sw: 1 }) : path(`M${cx - 3} ${hy + 5}q3 -2 6 0`, { stroke: INK, sw: 1.2 }));
  // Arms up, holding the pillow.
  const py = f ? hy - 24 : hy - 14;
  const rot = f ? -14 : 0;
  s.push(path(`M${cx - 14} ${sill - 14}Q${cx - 20} ${hy - 4} ${cx - 14} ${py + 4}M${cx + 14} ${sill - 14}Q${cx + 20} ${hy - 4} ${cx + 14} ${py + 4}`, { stroke: INK, sw: 6 }));
  s.push(path(`M${cx - 14} ${sill - 14}Q${cx - 20} ${hy - 4} ${cx - 14} ${py + 4}M${cx + 14} ${sill - 14}Q${cx + 20} ${hy - 4} ${cx + 14} ${py + 4}`, { stroke: '#a8c4f0', sw: 3.6 }));
  s.push(group([inked(`M-20 -6Q-22 -10 -14 -9Q0 -12 14 -9Q22 -10 20 -6Q22 2 20 6Q22 10 14 9Q0 12 -14 9Q-22 10 -20 6Q-22 2 -20 -6Z`, '#ffffff', 1.6), path('M-12 -2q12 3 24 0', { stroke: '#c8d0dc', sw: 1.4 })], `translate(${cx} ${py}) rotate(${rot})`));
  if (f) s.push(path(`M${cx - 26} ${py - 6}l-5 -3M${cx + 26} ${py - 10}l5 -4M${cx + 27} ${py - 2}l6 0`, { stroke: INK, sw: 1.4 }));
  return cut(PYJAMA_BOX.x, PYJAMA_BOX.y, s.join(''));
}

/** The pyjama man asleep on his pillow on the sill (in `rooftopsArt`). */
function pyjamaSleep(): string {
  const cx = DORMER.x + DORMER.w / 2;
  const sill = DORMER.y + DORMER.h - 4;
  const s: string[] = [];
  s.push(defs(`<pattern id="rfPyjS" width="6" height="6" patternUnits="userSpaceOnUse">${rect(0, 0, 6, 6, { fill: '#d8e8ff' })}${rect(0, 0, 3, 6, { fill: '#6a8ee0' })}</pattern>`));
  s.push(inked(`M${cx - 18} ${sill}Q${cx - 18} ${sill - 14} ${cx} ${sill - 16}Q${cx + 18} ${sill - 14} ${cx + 18} ${sill}Z`, 'url(#rfPyjS)', 1.6));
  s.push(inked(`M${cx - 20} ${sill - 2}Q${cx - 20} ${sill - 14} ${cx} ${sill - 14}Q${cx + 20} ${sill - 14} ${cx + 20} ${sill - 2}Z`, '#ffffff', 1.6));
  s.push(circle(cx + 2, sill - 18, 9, { fill: SKIN, stroke: INK, sw: 1.6 }));
  s.push(path(`M${cx - 6} ${sill - 22}q4 -8 12 -4q-2 -4 -8 -3`, { fill: '#6a4a2a', stroke: INK, sw: 1.2 }));
  s.push(path(`M${cx - 3} ${sill - 19}q2 1.4 4 0M${cx + 4} ${sill - 19}q2 1.4 4 0`, { stroke: INK, sw: 1.2 }));
  s.push(text(cx + 16, sill - 30, 'z', { size: 10, fill: '#ffffff', stroke: INK, sw: 2 }));
  return s.join('');
}

export const PYJAMA_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `roof-pyjama-${f}`, width: PYJAMA_BOX.w, height: PYJAMA_BOX.h, svg: pyjamaFrame(f) }));

// ---- the attic: gable, round window, slate roof, chimney ---------------------------

/** The attic's gable with the round window and the crate under it, the
 *  attic's slate roof behind the terrace (with the hole the plant grew out
 *  of), its chimney, and the party wall at its right end. */
export function gableArt(): string {
  const s: string[] = [];
  const { roof, chimney: ch, gable: g, window: win, crate } = RF;
  s.push(defs(
    slates('rfSlate', SLATE, SLATE_SH, SLATE_LT),
    slates('rfGSlate', '#56627a', '#3e475a', '#8a97ac', 20, 9),
    bricks('rfBrick', BRICK, '#e8a690', BRICK_SH),
    bricks('rfChBrick', BRICK2, '#f0bc9a', '#9a5434', 16, 8),
    linear('rfRoofShade', 0, roof.ridge, 0, roof.gutter, [[0, '#ffffff', 0.16], [0.5, '#ffffff', 0], [1, '#1e2436', 0.22]]),
    radial('rfWinDark', win.cx, win.cy, win.r, [[0, '#4a3a50'], [1, '#1a1222']]),
  ));
  // The slate roof behind the terrace.
  const rp = `M${roof.x0} ${roof.gutter}L${roof.x0} ${roof.ridge}H${roof.x1}V${roof.gutter}Z`;
  s.push(defs(clipDef('rfRoof', rp)));
  s.push(path(rp, { fill: 'url(#rfSlate)' }));
  s.push(clipped('rfRoof', [
    slateNoise(roof.x0, roof.ridge, roof.x1, roof.gutter, 17),
    rect(roof.x0, roof.ridge, roof.x1 - roof.x0, roof.gutter - roof.ridge, { fill: 'url(#rfRoofShade)' }),
    // The chimney's shadow, down and to the right of it.
    path(`M${ch.x1} ${ch.base - 70}L${ch.x1 + 30} ${ch.base - 56}L${ch.x1 + 30} ${ch.base + 18}L${ch.x1} ${ch.base}Z`, { fill: '#1e2436', opacity: 0.22 }),
    // Moss on old slates, a patch of new ones.
    ...[[236, 300], [420, 262], [520, 320], [640, 280]].map(([x, y]) => path(puff(x, y, 9, 4, 5, x, 0.3), { fill: '#7a9a4a', opacity: 0.7 })),
    rect(456, 228, 46, 20, { fill: '#7d8ba2', opacity: 0.35 }),
  ]));
  // The hole the plant grew out of: broken slates round a dark gap.
  const [hx, hy] = RF.hole;
  s.push(ellipse(hx, hy, 34, 12, { fill: '#1a1424', stroke: INK, sw: 2 }));
  for (const [dx, dy, a] of [[-34, -4, -30], [-24, -12, -12], [26, -10, 18], [34, -2, 34], [-8, -14, 6], [12, -14, -8]]) {
    s.push(group(inked('M-6 2l2 -10l9 1l1 9z', SLATE_HI, 1.2), `translate(${hx + dx} ${hy + dy}) rotate(${a})`));
  }
  // Two loose slates slid down the roof.
  s.push(group(inked('M-11 -5h22v10h-22z', SLATE_HI, 1.3), `translate(${hx - 70} ${hy + 18}) rotate(-12)`));
  s.push(group(inked('M-11 -5h22v10h-22z', SLATE, 1.3), `translate(${hx + 52} ${hy + 22}) rotate(16)`));
  // Ridge tiles along the top.
  s.push(path(`M${roof.x0} ${roof.ridge - 6}H${roof.x1}V${roof.ridge + 4}H${roof.x0}Z`, { fill: '#4e586c' }));
  for (let x = roof.x0 + 2; x < roof.x1; x += 14) s.push(path(`M${x} ${roof.ridge + 2}q7 -12 14 0`, { fill: '#6a7488', stroke: INK, sw: 1.2 }));
  s.push(path(`M${roof.x0} ${roof.ridge - 4}H${roof.x1}`, { stroke: '#9aa6ba', sw: 1.4, opacity: 0.8 }));
  s.push(path(rp, { stroke: INK, sw: 2.4 }));
  // The gutter along its foot.
  s.push(rect(roof.x0 - 4, roof.gutter - 3, roof.x1 - roof.x0 + 8, 8, { fill: '#a2aab4', stroke: INK, sw: 1.8 }, 4));
  s.push(path(`M${roof.x0} ${roof.gutter - 1}H${roof.x1}`, { stroke: '#dfe4ea', sw: 1.4 }));
  // The party wall at its right end: a brick upstand with coping.
  s.push(path(`M${roof.x1 - 6} ${roof.gutter + 8}V${roof.ridge - 14}H${roof.x1 + 8}V${roof.gutter + 8}Z`, { fill: 'url(#rfBrick)', stroke: INK, sw: 2 }));
  s.push(inked(`M${roof.x1 - 9} ${roof.ridge - 14}h20v-6h-20z`, TRIM, 1.4));
  s.push(path(`M${roof.x1 + 4} ${roof.ridge - 8}V${roof.gutter + 6}`, { stroke: '#000000', sw: 4, opacity: 0.18 }));
  // The chimney (pots on top; the pigeon is a layer of its own).
  s.push(path(`M${ch.x0} ${ch.base}V${ch.coping + 8}H${ch.x1}V${ch.base}Z`, { fill: 'url(#rfChBrick)', stroke: INK, sw: 2 }));
  s.push(rect(ch.x1 - 10, ch.coping + 8, 10, ch.base - ch.coping - 8, { fill: '#000000', opacity: 0.16 }));
  s.push(rect(ch.x0 + 2, ch.coping + 8, 6, ch.base - ch.coping - 8, { fill: '#ffffff', opacity: 0.14 }));
  s.push(inked(`M${ch.x0 - 4} ${ch.coping + 8}h${ch.x1 - ch.x0 + 8}v-8h-${ch.x1 - ch.x0 + 8}z`, TRIM, 1.6));
  s.push(path(`M${ch.x0 - 2} ${ch.coping + 2}h${ch.x1 - ch.x0 + 4}`, { stroke: '#ffffff', sw: 1.4 }));
  for (const px of [289, 302]) {
    s.push(inked(`M${px - 5} ${ch.coping}l1.6 -14h7l1.6 14z`, POT, 1.4));
    s.push(inked(`M${px - 5.6} ${ch.coping - 14}h11.2v-3h-11.2z`, POT_HI, 1.2));
    s.push(path(`M${px + 2.6} ${ch.coping - 13}v12`, { stroke: POT_SH, sw: 2 }));
  }
  // The lead flashing where it meets the slates.
  s.push(inked(`M${ch.x0 - 5} ${ch.base}h${ch.x1 - ch.x0 + 10}l4 8h-${ch.x1 - ch.x0 + 18}z`, LEAD, 1.6));
  // The gable: a steep slate roof over a brick wall.
  const gp = `M0 ${RF.back + 4}V${g.eave}L${g.peak[0]} ${g.peak[1]}L${g.x1 + 6} ${g.eave + 4}V${RF.back + 4}Z`;
  s.push(defs(clipDef('rfGable', gp)));
  s.push(path(gp, { fill: 'url(#rfBrick)' }));
  s.push(clipped('rfGable', [
    slateNoise(0, g.eave, g.x1, RF.back, 5),
    // Sunlit on the left, shade on the right side and under the eaves.
    rect(g.x1 - 26, 0, 40, H, { fill: '#000000', opacity: 0.16 }),
    path(`M0 ${g.eave}L${g.peak[0]} ${g.peak[1]}L${g.x1 + 6} ${g.eave + 4}V${g.eave + 24}L${g.peak[0]} ${g.peak[1] + 24}L0 ${g.eave + 20}Z`, { fill: '#000000', opacity: 0.18 }),
    rect(0, g.eave, 20, H, { fill: '#ffffff', opacity: 0.1 }),
  ]));
  s.push(path(gp, { stroke: INK, sw: 2.4 }));
  // Slates on the gable's two slopes, and the white bargeboards.
  s.push(inked(`M-14 ${g.eave + 10}L${g.peak[0]} ${g.peak[1] - 10}L${g.x1 + 20} ${g.eave + 14}L${g.x1 + 8} ${g.eave + 20}L${g.peak[0]} ${g.peak[1] + 6}L-4 ${g.eave + 16}Z`, 'url(#rfGSlate)', 2.2));
  s.push(path(`M-8 ${g.eave + 13}L${g.peak[0]} ${g.peak[1] - 2}L${g.x1 + 14} ${g.eave + 17}`, { stroke: INK, sw: 7 }));
  s.push(path(`M-8 ${g.eave + 13}L${g.peak[0]} ${g.peak[1] - 2}L${g.x1 + 14} ${g.eave + 17}`, { stroke: TRIM, sw: 4.4 }));
  s.push(path(`M-8 ${g.eave + 15}L${g.peak[0]} ${g.peak[1]}`, { stroke: TRIM_SH, sw: 1.2 }));
  // The weathervane on the peak: a cockerel.
  const [px, py] = g.peak;
  s.push(path(`M${px} ${py - 8}V${py - 40}M${px - 12} ${py - 22}H${px + 12}`, { stroke: INK, sw: 2 }));
  s.push(text(px - 15, py - 19, 'W', { size: 7, fill: INK }) + text(px + 15, py - 19, 'E', { size: 7, fill: INK }));
  s.push(inked(`M${px - 10} ${py - 40}q4 -10 12 -8q4 -6 8 -2l-3 3q2 6 -4 8q-8 2 -13 -1z`, '#3a3a44', 1.2));
  // A drainpipe down the gable's right edge.
  s.push(path(`M${g.x1 - 4} ${g.eave + 10}V${RF.back}`, { stroke: INK, sw: 5.4 }) + path(`M${g.x1 - 4} ${g.eave + 10}V${RF.back}`, { stroke: '#6a7484', sw: 3 }));
  for (const y of [180, 250, 320]) s.push(rect(g.x1 - 8, y, 8, 4, { fill: '#4a5262', stroke: INK, sw: 1 }));
  // The round window: a brick arch, the wooden ring, open, dark inside.
  s.push(circle(win.cx, win.cy, win.r + 10, { fill: BRICK2, stroke: INK, sw: 2 }));
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    s.push(line([win.cx + Math.cos(a) * win.r, win.cy + Math.sin(a) * win.r], [win.cx + Math.cos(a) * (win.r + 10), win.cy + Math.sin(a) * (win.r + 10)], '#e8b49a', 1.2));
  }
  s.push(circle(win.cx, win.cy, win.r, { fill: 'url(#rfWinDark)' }));
  // Inside: the attic's beam and the glint of a box.
  s.push(path(`M${win.cx - 40} ${win.cy - 20}L${win.cx + 40} ${win.cy - 30}`, { stroke: '#3a2a30', sw: 8 }));
  s.push(rect(win.cx + 8, win.cy + 14, 22, 16, { fill: '#5a4030', opacity: 0.7 }));
  s.push(circle(win.cx, win.cy, win.r, { stroke: INK, sw: 9 }));
  s.push(circle(win.cx, win.cy, win.r, { stroke: WOOD, sw: 6 }));
  s.push(path(`M${win.cx - win.r * 0.7} ${win.cy - win.r * 0.7}A${win.r} ${win.r} 0 0 1 ${win.cx + win.r * 0.5} ${win.cy - win.r * 0.86}`, { stroke: WOOD_HI, sw: 2 }));
  // The window's sash, swung open to the left (seen nearly edge-on).
  const sx = win.cx - win.r - 14;
  s.push(ellipse(sx, win.cy + 4, 12, win.r, { fill: '#cfe6f4', stroke: INK, sw: 2 }));
  s.push(ellipse(sx, win.cy + 4, 8, win.r - 6, { fill: '#9ccbe8' }));
  s.push(path(`M${sx} ${win.cy + 4 - win.r + 6}V${win.cy + 4 + win.r - 6}M${sx - 9} ${win.cy + 4}H${sx + 9}`, { stroke: WOOD, sw: 2.6 }));
  s.push(path(`M${sx - 4} ${win.cy - 24}q2 -10 6 -14`, { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  // The upturned crate under it (the step out).
  s.push(inked(`M${crate.x} ${crate.y + crate.h}V${crate.y + 4}L${crate.x + 4} ${crate.y}H${crate.x + crate.w - 2}L${crate.x + crate.w} ${crate.y + 4}V${crate.y + crate.h}Z`, WOOD_HI, 2));
  for (let k = 1; k < 4; k++) s.push(line([crate.x + 2, crate.y + (k * crate.h) / 4], [crate.x + crate.w - 2, crate.y + (k * crate.h) / 4], WOOD_SH, 1.6));
  s.push(path(`M${crate.x + 10} ${crate.y + 4}V${crate.y + crate.h}M${crate.x + crate.w - 10} ${crate.y + 4}V${crate.y + crate.h}`, { stroke: WOOD_SH, sw: 3 }));
  s.push(rect(crate.x + 2, crate.y + 2, crate.w - 4, 4, { fill: '#ffffff', opacity: 0.25 }));
  s.push(text(crate.x + crate.w / 2, crate.y + crate.h - 6, 'APPLES', { size: 8, fill: WOOD_SH, family: "'Comic Sans MS', 'Trebuchet MS', sans-serif" }));
  return s.join('');
}

/** The pigeon on the chimney: wings over its ears, or `asleep`. */
export const PIGEON_BOX = B(304, 128, 34, 34);
export function pigeonArt(asleep: boolean): string {
  const s: string[] = [];
  const x = 321;
  const y = RF.chimney.coping;
  s.push(path(`M${x - 3} ${y}v-3M${x + 3} ${y}v-3`, { stroke: '#e06a5a', sw: 1.6 }));
  if (asleep) {
    s.push(inked(`M${x - 12} ${y - 3}Q${x - 14} ${y - 20} ${x} ${y - 20}Q${x + 13} ${y - 18} ${x + 11} ${y - 3}Z`, PIGEON, 1.4));
    s.push(path(`M${x - 8} ${y - 12}q8 6 16 0`, { stroke: PIGEON_SH, sw: 1.6 }));
    s.push(circle(x - 3, y - 18, 6, { fill: PIGEON_NECK, stroke: INK, sw: 1.3 }));
    s.push(path(`M${x - 6} ${y - 18}q2 1.4 4 0`, { stroke: INK, sw: 1 }));
    s.push(text(x + 10, y - 22, 'z', { size: 8, fill: '#ffffff', stroke: INK, sw: 1.8 }));
    return cut(PIGEON_BOX.x, PIGEON_BOX.y, s.join(''));
  }
  s.push(inked(`M${x - 9} ${y - 3}Q${x - 11} ${y - 18} ${x} ${y - 19}Q${x + 10} ${y - 18} ${x + 9} ${y - 3}Z`, PIGEON, 1.4));
  s.push(path(`M${x + 6} ${y - 6}l7 2l-6 2z`, { fill: PIGEON_SH, stroke: INK, sw: 1 }));
  s.push(circle(x, y - 22, 6.4, { fill: PIGEON_NECK, stroke: INK, sw: 1.3 }));
  s.push(path(`M${x - 3} ${y - 23}l2.4 1l-2.4 1M${x + 3} ${y - 23}l-2.4 1l2.4 1`, { stroke: INK, sw: 1.1 }));
  s.push(path(`M${x - 1.4} ${y - 19}l1.4 2.6l1.4 -2.6z`, { fill: '#e8b04a', stroke: INK, sw: 0.8 }));
  // Both wings up over its head, the tips on its ears.
  s.push(inked(`M${x - 7} ${y - 12}Q${x - 16} ${y - 22} ${x - 6} ${y - 30}Q${x - 4} ${y - 24} ${x - 6} ${y - 20}Z`, PIGEON_SH, 1.2));
  s.push(inked(`M${x + 7} ${y - 12}Q${x + 16} ${y - 22} ${x + 6} ${y - 30}Q${x + 4} ${y - 24} ${x + 6} ${y - 20}Z`, PIGEON_SH, 1.2));
  return cut(PIGEON_BOX.x, PIGEON_BOX.y, s.join(''));
}

// ---- the plant ---------------------------------------------------------------------

/** The singing plant's layer (three mouth frames, 3 fps). */
export const PLANT_BOX = B(470, 40, 230, 330);
/** The sleeping plant's layer: wider and taller, so it can grow a little in
 *  the rain (`PLANT_GROW`, from the hole). */
export const PLANTSLEEP_BOX = B(450, 10, 270, 360);
export const PLANT_GROW = 1.06;

/** One petal (pointing up from 0,0, length `l`). */
function petal(l: number, w: number, fill: string, shade: string): string {
  const d = `M0 0Q${-w} ${-l * 0.45} 0 ${-l}Q${w} ${-l * 0.45} 0 0Z`;
  return path(d, { fill }) + path(`M0 ${-l}Q${w} ${-l * 0.45} 0 0Q${w * 0.3} ${-l * 0.5} 0 ${-l}Z`, { fill: shade, opacity: 0.8 }) + path(d, { stroke: INK, sw: 1.8 }) + path(`M${-w * 0.35} ${-l * 0.3}Q${-w * 0.45} ${-l * 0.55} ${-w * 0.1} ${-l * 0.8}`, { stroke: '#ffffff', sw: 1.6, opacity: 0.55 });
}

/** The stem out of the hole, the umbrella leaves (`droop`: hanging limp),
 *  and the broken slates in front of the stem's foot (room coordinates). */
function stemAndLeaves(droop: boolean, sway: number): string {
  const s: string[] = [];
  const [hx, hy] = RF.hole;
  const [cx, cy] = RF.head;
  const top: Pt = [cx + sway, cy + 50];
  const stem = curve([[hx, hy + 2], [hx - 10, hy - 40], [hx + 8, hy - 92], [top[0], top[1]]]);
  s.push(path(stem, { stroke: INK, sw: 26 }));
  s.push(path(stem, { stroke: STEM, sw: 21 }));
  s.push(group(path(stem, { stroke: STEM_SH, sw: 8 }), 'translate(6 0)'));
  s.push(group(path(stem, { stroke: STEM_HI, sw: 4, opacity: 0.8 }), 'translate(-6 0)'));
  // Little nodes on the stem.
  for (const y of [hy - 30, hy - 70, hy - 110]) s.push(path(`M${hx - 10} ${y}q10 4 20 0`, { stroke: STEM_SH, sw: 1.6 }));
  // The umbrella leaves: a broad canopy each side, ribbed, hanging over the terrace.
  const leaf = (ax: number, ay: number, dir: number, len: number, drop: number) => {
    const tip: Pt = [ax + dir * len, ay + drop];
    const mid: Pt = [ax + dir * len * 0.5, ay - (droop ? 2 : 22)];
    const up = `M${ax} ${ay}Q${mid[0]} ${mid[1] - 18} ${tip[0]} ${tip[1]}`;
    const rim = `Q${n1(ax + dir * len * 0.72)} ${n1(ay + drop + 22)} ${n1(ax + dir * len * 0.42)} ${n1(ay + 18 + drop * 0.5)}Q${n1(ax + dir * len * 0.2)} ${n1(ay + 22)} ${ax} ${ay + 6}Z`;
    const out: string[] = [];
    out.push(path(`${up}${rim}`, { fill: LEAF_SH, stroke: INK, sw: 2 }));
    out.push(path(`${up}Q${n1(ax + dir * len * 0.66)} ${n1(ay + drop + 6)} ${n1(ax + dir * len * 0.4)} ${n1(ay + 8 + drop * 0.4)}Q${n1(ax + dir * len * 0.2)} ${n1(ay + 10)} ${ax} ${ay + 4}Z`, { fill: LEAF }));
    out.push(path(`M${ax} ${ay + 2}Q${mid[0]} ${mid[1] - 4} ${tip[0]} ${tip[1]}`, { stroke: LEAF_SH, sw: 2 }));
    for (const k of [0.3, 0.55, 0.8]) {
      const bx = ax + dir * len * k;
      const by = ay - (droop ? 0 : 10) * Math.sin(Math.PI * k) + drop * k * 0.6;
      out.push(path(`M${n1(bx)} ${n1(by)}q${n1(-dir * 6)} 10 ${n1(-dir * 14)} 16`, { stroke: LEAF_SH, sw: 1.4 }));
    }
    out.push(path(`M${ax + dir * 10} ${ay - 2}Q${n1(mid[0] - dir * 10)} ${n1(mid[1] - 8)} ${n1(ax + dir * len * 0.6)} ${n1(ay - (droop ? 0 : 6) + drop * 0.3)}`, { stroke: LEAF_HI, sw: 2.6, opacity: 0.8 }));
    out.push(path(`${up}${rim}`, { stroke: INK, sw: 2 }));
    return out.join('');
  };
  s.push(leaf(hx - 6, hy - 52, -1, 104, droop ? 70 : 34));
  s.push(leaf(hx + 6, hy - 40, 1, 110, droop ? 74 : 40));
  s.push(leaf(hx - 2, hy - 108, 1, 70, droop ? 52 : 18));
  // The broken slates in front of the stem's foot.
  for (const [dx, a] of [[-22, -18], [-8, 8], [10, -6], [24, 20]]) {
    s.push(group(inked('M-7 3l2 -11l10 1l2 10z', SLATE_HI, 1.2), `translate(${hx + dx} ${hy + 10}) rotate(${a})`));
  }
  return s.join('');
}

/** The face disc with a ring of seeds (room coordinates, centre `c`). */
function faceDisc(c: Pt, r: number): string {
  const s: string[] = [];
  s.push(circle(c[0], c[1], r + 6, { fill: SEED, stroke: INK, sw: 2.2 }));
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2 + (k % 2) * 0.08;
    s.push(circle(c[0] + Math.cos(a) * (r + 2.6), c[1] + Math.sin(a) * (r + 2.6), 1.6, { fill: '#8a4e1a' }));
  }
  s.push(circle(c[0], c[1], r, { fill: FACE }));
  s.push(path(`M${c[0] + r * 0.2} ${c[1] - r * 0.98}A${r} ${r} 0 0 1 ${c[0] + r * 0.2} ${c[1] + r * 0.98}A${r * 1.3} ${r * 1.3} 0 0 0 ${c[0] + r * 0.2} ${c[1] - r * 0.98}Z`, { fill: FACE_SH, opacity: 0.6 }));
  s.push(path(`M${c[0] - r * 0.7} ${c[1] - r * 0.45}A${r * 0.85} ${r * 0.85} 0 0 1 ${c[0] - r * 0.1} ${c[1] - r * 0.82}`, { stroke: '#fff6c8', sw: 3, opacity: 0.9 }));
  s.push(circle(c[0], c[1], r, { stroke: INK, sw: 2 }));
  return s.join('');
}

/** The singing head: petals, the face, eyes shut, cheeks, and the mouth of
 *  frame `f` (0: half open, 1: open, 2: a round "O"). Room coordinates. */
function singingHead(f: number): string {
  const s: string[] = [];
  const [cx0, cy0] = RF.head;
  const bob = [0, -3, -1][f];
  const cx = cx0;
  const cy = cy0 + bob;
  const turn = [0, 3, -3][f];
  // Back ring of petals (darker), then the front ring.
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * 360 + 11 + turn;
    s.push(group(petal(56, 15, k % 2 ? PETAL_O_SH : PETAL_Y_SH, PETAL_O_SH), `translate(${cx} ${cy}) rotate(${n1(a)}) translate(0 -46)`));
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * 360 + turn;
    s.push(group(petal(52, 14, k % 2 ? PETAL_O : PETAL_Y, k % 2 ? PETAL_O_SH : PETAL_Y_SH), `translate(${cx} ${cy}) rotate(${n1(a)}) translate(0 -44)`));
  }
  const r = 44;
  s.push(faceDisc([cx, cy], r));
  // Eyes shut, singing: two happy arcs, brows up.
  const ey = cy - 12;
  s.push(path(`M${cx - 26} ${ey + 4}Q${cx - 17} ${ey - 8} ${cx - 8} ${ey + 4}M${cx + 8} ${ey + 4}Q${cx + 17} ${ey - 8} ${cx + 26} ${ey + 4}`, { stroke: INK, sw: 3.2 }));
  s.push(path(`M${cx - 27} ${ey - 10}q9 -8 18 -3M${cx + 9} ${ey - 13}q9 -5 18 3`, { stroke: '#8a4e1a', sw: 2.6 }));
  s.push(ellipse(cx - 28, cy + 6, 8, 5.4, { fill: CHEEK, opacity: 0.75 }) + ellipse(cx + 28, cy + 6, 8, 5.4, { fill: CHEEK, opacity: 0.75 }));
  s.push(path(`M${cx - 31} ${cy + 4}l3 -2M${cx + 26} ${cy + 3}l3 -2`, { stroke: '#ffffff', sw: 1.6, opacity: 0.8 }));
  // The mouth.
  const my = cy + 18;
  const [mw, mh] = [[11, 7], [15, 14], [10, 15]][f];
  s.push(ellipse(cx, my, mw, mh, { fill: MOUTH, stroke: INK, sw: 2.2 }));
  s.push(ellipse(cx, my + mh * 0.45, mw * 0.6, mh * 0.35, { fill: TONGUE }));
  if (f === 1) s.push(path(`M${cx - 10} ${my - 9}Q${cx} ${my - 12} ${cx + 10} ${my - 9}`, { stroke: '#ffffff', sw: 3 }));
  return s.join('');
}

/** One frame of the singing plant (layer `PLANT_BOX`). */
function plantFrame(f: number): string {
  return cut(PLANT_BOX.x, PLANT_BOX.y, stemAndLeaves(false, [0, -2, 2][f]) + singingHead(f));
}

export const PLANT_FRAMES: SvgImageAsset[] = [0, 1, 2].map((f) => ({ key: `roof-plant-${f}`, width: PLANT_BOX.w, height: PLANT_BOX.h, svg: plantFrame(f) }));

/** The plant asleep: the petals folded shut over its head like a nightcap,
 *  the face calm, the mouth a little open, the leaves drooping. `grown`:
 *  a little bigger after the rain (chapter3Done). Layer `PLANTSLEEP_BOX`. */
export function plantSleepArt(grown: boolean): string {
  const s: string[] = [];
  const [cx, cy0] = RF.head;
  const cy = cy0 + 8;
  s.push(stemAndLeaves(true, -4));
  const head: string[] = [];
  // The nightcap of folded petals: a tall, leaning cone, a pompom petal on top.
  const tip: Pt = [cx + 38, cy - 118];
  for (let k = 0; k < 9; k++) {
    const t = k / 8;
    const bx = cx - 44 + t * 88;
    const lean = (t - 0.5) * 18;
    const col = k % 2 ? PETAL_O : PETAL_Y;
    const sh = k % 2 ? PETAL_O_SH : PETAL_Y_SH;
    head.push(inked(`M${n1(bx)} ${cy - 18}Q${n1(bx - 10 + lean)} ${n1(cy - 70)} ${n1(tip[0] - 6 + t * 10)} ${n1(tip[1] + 8)}Q${n1(bx + 14 + lean)} ${n1(cy - 64)} ${n1(bx + 12)} ${cy - 18}Z`, col, 1.8));
    head.push(path(`M${n1(bx + 8)} ${cy - 22}Q${n1(bx + 10 + lean)} ${n1(cy - 60)} ${n1(tip[0] - 2 + t * 8)} ${n1(tip[1] + 14)}`, { stroke: sh, sw: 3, opacity: 0.7 }));
  }
  head.push(group(petal(26, 12, PETAL_O, PETAL_O_SH), `translate(${tip[0]} ${tip[1] + 10}) rotate(62)`));
  head.push(group(petal(24, 11, PETAL_Y, PETAL_Y_SH), `translate(${tip[0]} ${tip[1] + 10}) rotate(130)`));
  // Petals hanging round the face's lower rim.
  for (let k = 0; k < 7; k++) {
    const a = 120 + k * 20;
    head.push(group(petal(26, 10, k % 2 ? PETAL_O : PETAL_Y, k % 2 ? PETAL_O_SH : PETAL_Y_SH), `translate(${cx} ${cy}) rotate(${a}) translate(0 -40)`));
  }
  head.push(faceDisc([cx, cy], 40));
  // Calm, closed eyes; a small open mouth; cheeks.
  const ey = cy - 8;
  head.push(path(`M${cx - 24} ${ey}Q${cx - 16} ${ey + 7} ${cx - 8} ${ey}M${cx + 8} ${ey}Q${cx + 16} ${ey + 7} ${cx + 24} ${ey}`, { stroke: INK, sw: 3 }));
  head.push(path(`M${cx - 24} ${ey + 2}l-3 3M${cx + 24} ${ey + 2}l3 3`, { stroke: INK, sw: 1.6 }));
  head.push(ellipse(cx - 26, cy + 8, 7.4, 5, { fill: CHEEK, opacity: 0.7 }) + ellipse(cx + 26, cy + 8, 7.4, 5, { fill: CHEEK, opacity: 0.7 }));
  head.push(ellipse(cx, cy + 18, 5, 4.4, { fill: MOUTH, stroke: INK, sw: 1.8 }));
  s.push(group(head, `rotate(-6 ${cx} ${cy + 40})`));
  const art = s.join('');
  const [hx, hy] = RF.hole;
  const body = grown ? group(art, `translate(${hx} ${hy}) scale(${PLANT_GROW}) translate(${-hx} ${-hy})`) : art;
  return cut(PLANTSLEEP_BOX.x, PLANTSLEEP_BOX.y, body);
}

// ---- the terrace -------------------------------------------------------------------

/** A point on the washing line's curve at parameter `t`. */
function lineAt(t: number): Pt {
  const [a, c, b] = [RF.lineA, RF.lineSag, RF.lineB];
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
}

/** The roof floor (grey lead sheets, puddles), the terrace's back wall on
 *  the right, the washing line with Dad's gold-and-pink towel (and Viking
 *  socks), and Mum and Dad's sloping roof with its skylight (shut). */
export function terraceArt(): string {
  const s: string[] = [];
  const { back, mumroof: mr, skylight: sk } = RF;
  s.push(defs(
    linear('rfLead', 0, back, 0, H, [[0, '#7d8796'], [0.4, LEAD], [1, '#a3acb8']]),
    bricks('rfWall', BRICK, '#e8a690', BRICK_SH, 18, 9),
    slates('rfMSlate', '#677489', '#4c566a', '#97a3b8', 20, 9),
    linear('rfGlass', 0, sk.y, 0, sk.y + sk.h, [[0, '#d8f0ff'], [1, '#7cb8e4']]),
  ));
  // The terrace's back wall on the right (behind it, the neighbours' roofs).
  s.push(path(`M${RF.roof.x1 + 8} ${back + 4}V324H${mr.x0 + 6}V${back + 4}Z`, { fill: 'url(#rfWall)', stroke: INK, sw: 2 }));
  s.push(inked(`M${RF.roof.x1 + 6} 324h${mr.x0 - RF.roof.x1 + 2}v-6h-${mr.x0 - RF.roof.x1 + 2}z`, TRIM, 1.6));
  // The lead floor: sheets with rolls, lighter towards the front.
  s.push(rect(0, back, W, H - back, { fill: 'url(#rfLead)' }));
  for (let k = 0; k < 13; k++) {
    const xb = -40 + k * 84;
    const xt = 60 + k * 66;
    s.push(path(`M${n1(xt)} ${back}L${n1(xb)} ${H}`, { stroke: LEAD_SH, sw: 3.4 }));
    s.push(path(`M${n1(xt + 2)} ${back}L${n1(xb + 3)} ${H}`, { stroke: LEAD_HI, sw: 1.4 }));
  }
  for (const y of [376, 410]) s.push(path(`M0 ${y}H${W}`, { stroke: LEAD_SH, sw: 1.2, opacity: 0.6 }));
  // The upstand where the floor meets the attic roof's gutter.
  s.push(rect(0, back - 2, W, 6, { fill: LEAD_SH }));
  s.push(path(`M0 ${back + 4}H${W}`, { stroke: INK, sw: 1.6 }));
  // Soft shadows: under the gable (to the right of it), under the back wall.
  s.push(path(`M${RF.gable.x1} ${back + 4}L${RF.gable.x1 + 60} ${back + 4}L${RF.gable.x1 + 26} ${back + 30}L${RF.gable.x1} ${back + 30}Z`, { fill: '#1e2436', opacity: 0.18 }));
  s.push(rect(0, back + 4, W, 8, { fill: '#1e2436', opacity: 0.14 }));
  // Puddles with the sky in them.
  for (const [x, y, rx, ry] of [[424, 424, 44, 7], [268, 436, 24, 4.4], [742, 398, 30, 5], [612, 440, 20, 3.6]]) {
    s.push(ellipse(x, y, rx, ry, { fill: '#9fcff2', stroke: '#5a6474', sw: 1.4 }));
    s.push(ellipse(x - rx * 0.2, y - ry * 0.15, rx * 0.6, ry * 0.45, { fill: '#d6efff' }));
    s.push(path(`M${n1(x - rx * 0.6)} ${n1(y - ry * 0.1)}h${n1(rx * 0.3)}`, { stroke: '#ffffff', sw: 1.6 }));
  }
  // Mum and Dad's sloping roof, with its skylight (shut).
  const mp = `M${mr.x0} ${mr.front}L${mr.x0 + 12} ${mr.top + 6}L${mr.x1} ${mr.top}V${mr.front}Z`;
  s.push(defs(clipDef('rfMum', mp)));
  s.push(path(mp, { fill: 'url(#rfMSlate)' }));
  s.push(clipped('rfMum', [slateNoise(mr.x0, mr.top, mr.x1, mr.front, 29, 20, 9), rect(mr.x0, mr.top, 160, 16, { fill: '#ffffff', opacity: 0.14 }), rect(mr.x0, mr.front - 14, 170, 14, { fill: '#1e2436', opacity: 0.16 })]));
  s.push(path(`M${mr.x0 + 12} ${mr.top + 6}L${mr.x1} ${mr.top}V${mr.top - 6}L${mr.x0 + 10} ${mr.top}Z`, { fill: '#4e586c', stroke: INK, sw: 1.6 }));
  s.push(path(mp, { stroke: INK, sw: 2.4 }));
  s.push(rect(mr.x0 - 4, mr.front - 2, mr.x1 - mr.x0 + 8, 7, { fill: '#a2aab4', stroke: INK, sw: 1.8 }, 3));
  s.push(skylightShut());
  // A potted geranium on Mum's roof's edge.
  s.push(inked(`M${mr.x0 + 132} ${mr.front - 2}l3 -18h20l3 18z`, POT, 1.6));
  s.push(path(puff(mr.x0 + 145, mr.front - 28, 16, 10, 6, 7, 0.3), { fill: LEAF, stroke: INK, sw: 1.6 }));
  for (const [dx, dy] of [[-6, -6], [6, -8], [0, -12], [10, -2]]) s.push(circle(mr.x0 + 145 + dx, mr.front - 28 + dy, 3.4, { fill: '#ff4a6a', stroke: INK, sw: 1 }));
  // The washing-line pole on Mum's roof.
  const [bx, by] = RF.lineB;
  s.push(path(`M${bx} ${mr.top + 8}V${by - 4}M${bx - 8} ${by - 2}H${bx + 8}`, { stroke: INK, sw: 4.4 }) + path(`M${bx} ${mr.top + 8}V${by - 4}M${bx - 8} ${by - 2}H${bx + 8}`, { stroke: WOOD, sw: 2.4 }));
  // The line, tied round the plant's stem.
  const [ax, ay] = RF.lineA;
  const [qx, qy] = RF.lineSag;
  s.push(path(`M${ax} ${ay}Q${qx} ${qy} ${bx} ${by}`, { stroke: INK, sw: 2.4 }) + path(`M${ax} ${ay}Q${qx} ${qy} ${bx} ${by}`, { stroke: '#f2f0e8', sw: 1 }));
  s.push(path(`M${ax - 14} ${ay - 2}q8 6 16 2`, { stroke: INK, sw: 2.2 }));
  // Dad's towel: gold with pink stripes.
  const t0 = lineAt(0.54);
  const t1 = lineAt(0.76);
  const towel = `M${P(t0)}Q${n1((t0[0] + t1[0]) / 2)} ${n1((t0[1] + t1[1]) / 2 + 3)} ${P(t1)}L${n1(t1[0] + 2)} ${n1(t1[1] + 48)}Q${n1((t0[0] + t1[0]) / 2)} ${n1((t0[1] + t1[1]) / 2 + 54)} ${n1(t0[0] - 1)} ${n1(t0[1] + 50)}Z`;
  s.push(defs(clipDef('rfTowel', towel)));
  s.push(path(towel, { fill: TOWEL_G }));
  s.push(clipped('rfTowel', [
    ...[14, 22, 38].map((dy) => rect(t0[0] - 4, t0[1] + dy, t1[0] - t0[0] + 8, 4, { fill: TOWEL_P })),
    path(`M${n1(t1[0] - 14)} ${n1(t1[1])}V${n1(t1[1] + 60)}`, { stroke: '#b88a2a', sw: 6, opacity: 0.4 }),
    rect(t0[0] - 4, t0[1] + 44, t1[0] - t0[0] + 8, 8, { fill: '#ffffff', opacity: 0.3 }),
  ]));
  s.push(path(towel, { stroke: INK, sw: 1.8 }));
  for (const pt of [t0, t1]) s.push(rect(pt[0] - 2, pt[1] - 5, 4, 9, { fill: '#ff6a8a', stroke: INK, sw: 1 }));
  // A pair of striped Viking socks.
  for (const tt of [0.86, 0.92]) {
    const p = lineAt(tt);
    s.push(inked(`M${n1(p[0] - 4)} ${n1(p[1])}v20q0 6 6 6h6v-6h-4v-20z`, '#f6f1e6', 1.4));
    s.push(path(`M${n1(p[0] - 4)} ${n1(p[1] + 6)}h8M${n1(p[0] - 4)} ${n1(p[1] + 12)}h8`, { stroke: '#d84a4a', sw: 2.4 }));
    s.push(rect(p[0] - 1.6, p[1] - 4, 3.2, 7, { fill: '#6aa8ff', stroke: INK, sw: 0.8 }));
  }
  return s.join('');
}

/** The skylight, shut: a cream frame, the glass with the sky in it. */
function skylightShut(): string {
  const sk = RF.skylight;
  const s: string[] = [];
  s.push(inked(`M${sk.x - 4} ${sk.y + sk.h + 4}L${sk.x} ${sk.y - 2}H${sk.x + sk.w}L${sk.x + sk.w + 4} ${sk.y + sk.h + 4}Z`, TRIM, 2));
  s.push(path(`M${sk.x + 6} ${sk.y + sk.h - 2}L${sk.x + 8} ${sk.y + 6}H${sk.x + sk.w - 8}L${sk.x + sk.w - 6} ${sk.y + sk.h - 2}Z`, { fill: 'url(#rfGlass)', stroke: INK, sw: 1.6 }));
  s.push(path(`M${sk.x + 18} ${sk.y + sk.h - 6}L${sk.x + 40} ${sk.y + 10}M${sk.x + 30} ${sk.y + sk.h - 6}L${sk.x + 50} ${sk.y + 12}`, { stroke: '#ffffff', sw: 3, opacity: 0.7 }));
  s.push(rect(sk.x + sk.w / 2 - 6, sk.y + sk.h - 1, 12, 4, { fill: '#7a8290', stroke: INK, sw: 1 }));
  s.push(path(`M${sk.x - 2} ${sk.y + sk.h + 3}H${sk.x + sk.w + 2}`, { stroke: TRIM_SH, sw: 2 }));
  return s.join('');
}

// ---- Grandma's tomatoes ----------------------------------------------------------

/** The tomatoes' layer (three pots; squashed after SPLOOOP). */
export const TOMATOES_BOX = B(140, 280, 146, 134);

/** Grandma's three tomato plants in their pots — or `flat`: Mr Bellows
 *  landed in them (the pots cracked, the plants splayed, tomato splats). */
export function tomatoesArt(flat: boolean): string {
  const s: string[] = [];
  const pots: Array<[number, number, number]> = [[178, 398, 16], [212, 400, 17], [244, 396, 14]];
  if (!flat) {
    for (const [x, y, r] of pots) {
      // Bamboo stake, the plant, the tomatoes.
      s.push(path(`M${x + 3} ${y - 32}V${y - 96}`, { stroke: INK, sw: 3.4 }) + path(`M${x + 3} ${y - 32}V${y - 96}`, { stroke: '#d8c070', sw: 1.8 }));
      for (let k = 0; k < 4; k++) {
        const ly = y - 44 - k * 14;
        const dir = k % 2 ? 1 : -1;
        s.push(inked(`M${x + 3} ${ly}q${dir * 10} -10 ${dir * 18} -2q${-dir * 6} 8 ${-dir * 18} 2z`, k % 2 ? LEAF : LEAF_HI, 1.2));
      }
      s.push(path(`M${x + 3} ${y - 34}q-4 -30 2 -56`, { stroke: LEAF_SH, sw: 2.4 }));
      for (const [dx, dy] of [[-8, -50], [9, -62], [-6, -76], [8, -84]].slice(0, 3 + (x % 2))) {
        s.push(circle(x + dx, y + dy, 5.2, { fill: TOMATO, stroke: INK, sw: 1.3 }));
        s.push(path(`M${x + dx + 4.6} ${y + dy - 1.8}a5 5 0 0 1 -6.4 6.6a4.4 4.4 0 0 0 6.4 -6.6z`, { fill: TOMATO_SH }));
        s.push(path(`M${x + dx - 2} ${y + dy - 5}l2 2l2 -2`, { stroke: LEAF_SH, sw: 1.2 }));
        s.push(circle(x + dx - 1.8, y + dy - 1.6, 1.4, { fill: '#ffffff', opacity: 0.7 }));
      }
      s.push(potShape(x, y, r));
    }
    s.push(group(inked('M0 0h44v12h-44z', '#f6f1e6', 1.2) + text(22, 9, 'TOMATOES', { size: 7, fill: '#c03a2a', family: "'Comic Sans MS', 'Trebuchet MS', sans-serif" }), 'translate(150 368) rotate(-8)'));
    return cut(TOMATOES_BOX.x, TOMATOES_BOX.y, s.join(''));
  }
  // Squashed: splats on the floor, plants flat, the pots cracked open.
  for (const [x, y] of [[160, 396], [252, 400], [196, 404], [232, 386], [270, 392]]) s.push(splat(x, y, 9, x));
  for (const [x, y] of pots) {
    s.push(inked(`M${x - 18} ${y}q6 -14 18 -10q12 -6 22 8q-20 6 -40 2z`, LEAF, 1.3));
    s.push(path(`M${x - 14} ${y - 4}l24 -2`, { stroke: '#d8c070', sw: 2.4 }));
  }
  s.push(potShard(178, 398, -12, 16) + potShard(244, 396, 14, 14));
  return cut(TOMATOES_BOX.x, TOMATOES_BOX.y, s.join(''));
}

/** The front of the squashed pots, in front of Mr Bellows' shins (depth 400). */
export const POTSFRONT_BOX = B(170, 366, 76, 40);
export function potsFrontArt(): string {
  const s: string[] = [];
  s.push(inked('M178 402l-4 -22l14 -8l10 6l10 -10l12 6l10 -4l6 10l-2 22z', POT, 1.8));
  s.push(path('M184 400l-2 -16M232 400l2 -16', { stroke: POT_SH, sw: 4 }));
  s.push(path('M180 384l14 -8l10 6l10 -10l12 6l10 -4', { stroke: POT_HI, sw: 2 }));
  s.push(path('M192 392l6 -4l4 6M220 394l6 -6', { stroke: INK, sw: 1.2 }));
  s.push(inked('M176 380q10 -8 18 -2q6 -10 16 -4q8 -8 18 0q8 -4 14 2q-30 10 -66 4z', LEAF, 1.2));
  s.push(splat(204, 378, 6, 3));
  return cut(POTSFRONT_BOX.x, POTSFRONT_BOX.y, s.join(''));
}

function potShape(x: number, y: number, r: number): string {
  return (
    inked(`M${x - r} ${y - 34}h${r * 2}l-3 34h-${r * 2 - 6}z`, POT, 1.8) +
    inked(`M${x - r - 3} ${y - 40}h${r * 2 + 6}v7h-${r * 2 + 6}z`, POT_HI, 1.6) +
    path(`M${x + r - 6} ${y - 30}l-2 28`, { stroke: POT_SH, sw: 4 }) +
    path(`M${x - r + 4} ${y - 30}l1 24`, { stroke: '#ffffff', sw: 1.6, opacity: 0.4 })
  );
}

function potShard(x: number, y: number, a: number, r: number): string {
  return group(inked(`M${-r} 0l2 -16l8 4l6 -8l8 6l${r - 12} -2l-2 16z`, POT, 1.6) + path(`M${-r + 4} -4h${r * 2 - 10}`, { stroke: POT_SH, sw: 2 }), `translate(${x} ${y}) rotate(${a})`);
}

/** A tomato splat star. */
function splat(x: number, y: number, r: number, seed: number): string {
  const rr = rng(seed);
  const pts: Pt[] = [];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const d = k % 2 ? r * (0.45 + rr() * 0.2) : r * (0.9 + rr() * 0.5);
    pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6]);
  }
  return path(blob(pts), { fill: TOMATO, stroke: INK, sw: 1.2 }) + ellipse(x - r * 0.2, y - r * 0.15, r * 0.3, r * 0.18, { fill: '#ff8a7a' }) + circle(x + r * 1.2, y - r * 0.6, 1.6, { fill: TOMATO });
}

// ---- Mr Bellows stuck in the round window -----------------------------------------

/** His layer (two frames: arms down, arms up). */
export const STUCK_BOX = B(30, 186, 164, 156);

// The mane is drawn like the `bellows-hair` puppet's (art/cast/bellows.ts):
// a cloud of round curl lobes, shade on its lower right, a highlight on its
// upper left, little C-shaped curls inside, a rolled quiff over his head.

/** A curly outline: round scallops (one per curl) round an ellipse, their
 *  size varied a little (deterministic); `tilt` turns where they start. */
function curlyCloud(cx: number, cy: number, rx: number, ry: number, n: number, seed: number, tilt = 0): string {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed * 0.37 + tilt;
    const h = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    const j = 0.93 + (h - Math.floor(h)) * 0.12;
    pts.push([cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j]);
  }
  let d = `M${P(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const q = pts[(i + 1) % n];
    const p = pts[i];
    const r = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.6;
    d += `A${n1(r)} ${n1(r)} 0 0 1 ${P(q)}`;
  }
  return d + 'Z';
}

/** Curls inside a mass of hair: C-shaped strokes in shade and light on a
 *  golden-angle spiral over an ellipse, `size` px big, none inside `skip`. */
function curls(cx: number, cy: number, rx: number, ry: number, n: number, size: number, skip?: (x: number, y: number) => boolean): string {
  let sh = '';
  let hi = '';
  for (let i = 1; i <= n; i++) {
    const a = i * 2.39996;
    const r = Math.sqrt(i / n) * 0.86;
    const x = cx + Math.cos(a) * rx * r;
    const y = cy + Math.sin(a) * ry * r;
    if (skip?.(x, y)) continue;
    const z = size * (0.8 + (i % 3) * 0.22);
    sh += `M${n1(x - z)} ${n1(y)}a${n1(z)} ${n1(z * 0.9)} 0 1 0 ${n1(z * 1.2)} ${n1(-z * 1.1)}`;
    if (i % 2) hi += `M${n1(x - z * 0.6)} ${n1(y - z * 0.9)}q${n1(z * 0.6)} ${n1(-z * 0.6)} ${n1(z * 1.3)} 0`;
  }
  return path(sh, { stroke: MANE_SH, sw: size * 0.42 }) + path(hi, { stroke: MANE_HI, sw: size * 0.36 });
}

/** A mass of mane: the curly cloud `d`, shade on its lower right, a light on
 *  its upper left, curls inside (clipped to it), the ink outline. */
function maneMass(id: string, d: string, cx: number, cy: number, rx: number, ry: number, n: number, size: number, skip?: (x: number, y: number) => boolean): string {
  return (
    defs(clipDef(id, d)) +
    path(d, { fill: MANE }) +
    clipped(id, [
      ellipse(cx + rx * 0.42, cy + ry * 0.46, rx * 0.78, ry * 0.74, { fill: MANE_SH, opacity: 0.5 }),
      ellipse(cx - rx * 0.38, cy - ry * 0.48, rx * 0.46, ry * 0.32, { fill: MANE_HI, opacity: 0.8 }),
      ellipse(cx - rx * 0.46, cy - ry * 0.56, rx * 0.2, ry * 0.12, { fill: '#ffd09a', opacity: 0.8 }),
      curls(cx, cy, rx, ry, n, size, skip),
    ]) +
    path(d, { stroke: INK, sw: 2.4 })
  );
}

/** His quiff: a big rolled wave over the top of his head (centre `c`, `k`
 *  times the puppet's size), so no bare dome shows under the mane. */
function quiff(c: Pt, k: number): string {
  const at = ([x, y]: Pt): Pt => [c[0] + x * k, c[1] + y * k];
  const pts = ([[-19, -9], [-21, -21], [-16, -33], [-5, -41], [7, -42], [17, -36], [21, -25], [19, -10], [12, -15], [3, -17], [-7, -14]] as Pt[]).map(at);
  const d = blob(pts);
  const w = at([4, -29]);
  return (
    path(d, { fill: MANE }) +
    path(`M${P(at([-15, -25]))}Q${P(at([-8, -39]))} ${P(at([6, -39]))}`, { stroke: MANE_HI, sw: 3 }) +
    path(`M${P(at([16, -32]))}Q${P(at([20, -21]))} ${P(at([14, -13]))}`, { stroke: MANE_SH, sw: 3 }) +
    // The big curl of the wave and two smaller ones.
    path(`M${n1(w[0] - 2 * k)} ${n1(w[1] + 7 * k)}C${n1(w[0] - 10 * k)} ${n1(w[1] + 3 * k)} ${n1(w[0] - 6 * k)} ${n1(w[1] - 8 * k)} ${n1(w[0] + 3 * k)} ${n1(w[1] - 6 * k)}C${n1(w[0] + 10 * k)} ${n1(w[1] - 4 * k)} ${n1(w[0] + 9 * k)} ${n1(w[1] + 5 * k)} ${n1(w[0] + 3 * k)} ${n1(w[1] + 4 * k)}`, { stroke: MANE_SH, sw: 1.8 }) +
    path(`M${P(at([-13, -18]))}q${n1(3 * k)} ${n1(-5 * k)} ${n1(8 * k)} ${n1(-6 * k)}M${P(at([10, -19]))}q${n1(2 * k)} ${n1(-3 * k)} ${n1(6 * k)} ${n1(-2 * k)}`, { stroke: MANE_SH, sw: 1.4 }) +
    path(d, { stroke: INK, sw: 2.2 })
  );
}

/** Mr Bellows' upper half out of the round window: the huge ginger mane of
 *  his new hair fills the whole ring like a lion's, a quiff high on his
 *  head and curly locks over his ears; the guitar is jammed across it, his
 *  arms down (frame 0) or flapping up (frame 1). */
function stuckFrame(f: number): string {
  const s: string[] = [];
  const { cx, cy } = RF.window;
  const fy = cy + 2;
  // The mane: a big cloud of round curls round the ring, bigger than the window.
  const mx = cx + 2;
  const my = cy - 8;
  const cloud = curlyCloud(mx, my, 63, 60, 17, 3, 0.1);
  const face = (x: number, y: number) => Math.hypot((x - cx) / 34, (y - fy) / 40) < 1;
  s.push(maneMass(`rfStuckMane${f}`, cloud, mx, my, 63, 60, 46, 5.2, face));
  // Inner rings of curls, squashed small inside the window's ring.
  s.push(path(curlyCloud(mx, my + 6, 38, 36, 12, 7, 0.3), { stroke: MANE_SH, sw: 1.6, opacity: 0.8 }));
  // His shirt and apron straps, squeezed in the ring.
  s.push(inked(`M${cx - 34} ${cy + 46}Q${cx - 30} ${cy + 22} ${cx} ${cy + 20}Q${cx + 30} ${cy + 22} ${cx + 34} ${cy + 46}Z`, '#f7f4ec', 2));
  s.push(path(`M${cx - 14} ${cy + 22}V${cy + 46}M${cx + 14} ${cy + 22}V${cy + 46}`, { stroke: '#3f9a52', sw: 5 }));
  // The face: big, red-cheeked, eyes wide, mouth open, the moustache.
  s.push(ellipse(cx, fy, 27, 29, { fill: SKIN, stroke: INK, sw: 2.2 }));
  s.push(path(`M${cx + 10} ${fy - 26}Q${cx + 30} ${fy - 6} ${cx + 18} ${fy + 22}Q${cx + 26} ${fy} ${cx + 10} ${fy - 26}Z`, { fill: SKIN_SH, opacity: 0.5 }));
  s.push(ellipse(cx - 17, fy + 6, 7, 5, { fill: '#ea4a44', opacity: 0.6 }) + ellipse(cx + 17, fy + 6, 7, 5, { fill: '#ea4a44', opacity: 0.6 }));
  // Curly locks over his ears, down to his cheeks.
  for (const sg of [-1, 1]) {
    const lx = cx + sg * 26;
    s.push(maneMass(`rfStuckLock${f}${sg > 0 ? 'r' : 'l'}`, curlyCloud(lx, fy - 2, 9, 19, 9, sg > 0 ? 11 : 13), lx, fy - 2, 9, 19, 5, 3.4));
  }
  // The quiff, high over his forehead and into the mane: no bare dome.
  s.push(quiff([cx, fy - 9], 1.18));
  // The window's wooden ring, round his head like a collar a size too
  // small: the hair bulges out past it on all sides, a cork in a bottle.
  const { r } = RF.window;
  s.push(circle(cx, cy, r, { stroke: INK, sw: 15 }));
  s.push(circle(cx, cy, r, { stroke: WOOD, sw: 10 }));
  const arc = (a0: number, a1: number, rr: number) => `M${n1(cx + Math.cos(a0) * rr)} ${n1(cy + Math.sin(a0) * rr)}A${rr} ${rr} 0 0 1 ${n1(cx + Math.cos(a1) * rr)} ${n1(cy + Math.sin(a1) * rr)}`;
  s.push(path(arc(-0.2, 2.2, r + 2.5), { stroke: WOOD_SH, sw: 3.6 }));
  s.push(path(arc(-2.7, -1.0, r - 2.4), { stroke: WOOD_HI, sw: 2.6 }));
  s.push(path(arc(2.4, 3.0, r), { stroke: WOOD_HI, sw: 1.6, opacity: 0.7 }));
  // Where the hair is squeezed through the ring: bent locks pushing out.
  for (const a of [-2.75, -2.15, -1.05, -0.4, 0.25, 2.9]) {
    const p0: Pt = [cx + Math.cos(a) * (r + 7), cy + Math.sin(a) * (r + 7)];
    const p1: Pt = [cx + Math.cos(a + 0.08) * (r + 15), cy + Math.sin(a + 0.08) * (r + 15)];
    const q: Pt = [cx + Math.cos(a - 0.12) * (r + 13), cy + Math.sin(a - 0.12) * (r + 13)];
    s.push(path(`M${P(p0)}Q${P(q)} ${P(p1)}`, { stroke: '#8a4012', sw: 2.4 }));
  }
  // Bushy brows up in panic, under the quiff; eyes wide.
  s.push(path(`M${cx - 19} ${fy - 13}q8 -7 15 -2M${cx + 4} ${fy - 15}q8 -5 15 2`, { stroke: MANE_SH, sw: 4.4 }));
  s.push(ellipse(cx - 10, fy - 5, 5.6, 6.4, { fill: '#ffffff', stroke: INK, sw: 1.6 }) + ellipse(cx + 10, fy - 5, 5.6, 6.4, { fill: '#ffffff', stroke: INK, sw: 1.6 }));
  s.push(circle(cx - 9 + f, fy - 4, 2.4, { fill: INK }) + circle(cx + 11 + f, fy - 4, 2.4, { fill: INK }));
  // Nose.
  s.push(ellipse(cx, fy + 3, 6, 5, { fill: '#f0a882', stroke: INK, sw: 1.6 }));
  // Mouth open in a shout, under the moustache.
  s.push(path(`M${cx - 10} ${fy + 12}Q${cx} ${fy + 14} ${cx + 10} ${fy + 12}Q${cx + 9} ${fy + 26} ${cx} ${fy + 27}Q${cx - 9} ${fy + 26} ${cx - 10} ${fy + 12}Z`, { fill: '#5a1420', stroke: INK, sw: 1.8 }));
  s.push(path(`M${cx - 5} ${fy + 24}Q${cx} ${fy + 20} ${cx + 5} ${fy + 24}`, { fill: '#e8607a' }));
  s.push(group(moustache(true), `translate(${cx} ${fy + 3}) scale(1.5)`));
  // Arms up, he sweats: drops by his temples.
  if (f) {
    for (const sg of [-1, 1]) {
      const dx = cx + sg * 24;
      const dy = fy - 20;
      s.push(path(`M${dx} ${dy - 5}Q${dx + sg * 4} ${dy + 1} ${dx} ${dy + 3}Q${dx - sg * 4} ${dy + 1} ${dx} ${dy - 5}Z`, { fill: '#bfe6ff', stroke: INK, sw: 1.2 }));
    }
  }
  // The guitar, jammed sideways across the ring.
  s.push(group(guitarFlat(), `translate(${cx + 6} ${cy + 40}) rotate(-6)`));
  // Arms: down on the guitar, or up and flapping.
  const arm = (side: number) => {
    const sh: Pt = [cx + side * 30, cy + 30];
    const hand: Pt = f ? [cx + side * 60, cy - 46 - (side > 0 ? 6 : 0)] : [cx + side * 66, cy + 34];
    const el: Pt = f ? [cx + side * 56, cy - 2] : [cx + side * 52, cy + 48];
    const d = `M${P(sh)}Q${P(el)} ${P(hand)}`;
    return path(d, { stroke: INK, sw: 13 }) + path(d, { stroke: '#f7f4ec', sw: 9.6 }) + circle(hand[0], hand[1], 7, { fill: SKIN, stroke: INK, sw: 1.8 }) + (f ? path(`M${hand[0] + side * 9} ${hand[1] - 8}l${side * 6} -5M${hand[0] + side * 11} ${hand[1]}l${side * 7} 0`, { stroke: INK, sw: 1.6 }) : '');
  };
  s.push(arm(-1) + arm(1));
  return cut(STUCK_BOX.x, STUCK_BOX.y, s.join(''));
}

/** His guitar, lying sideways (local: the body's centre at 0,0, the neck to the right). */
function guitarFlat(): string {
  const body = blob([[-22, -12], [-12, -16], [-4, -10], [4, -12], [14, -8], [14, 8], [4, 12], [-4, 10], [-12, 16], [-22, 12], [-28, 0]]);
  return (
    path('M10 -3H58V3H10Z', { fill: '#6a3e1c', stroke: INK, sw: 1.6 }) +
    inked('M56 -5h12l2 5l-2 5h-12z', '#5a3418', 1.4) +
    path(body, { fill: '#b06a2c', stroke: INK, sw: 2 }) +
    path('M-20 -8Q-26 0 -20 8', { stroke: '#d89050', sw: 2 }) +
    circle(-6, 0, 4.6, { fill: '#3a2010', stroke: INK, sw: 1.2 }) +
    path('M8 -1.4H58M8 1.4H58', { stroke: '#f0e6d0', sw: 0.6 })
  );
}

export const STUCK_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `roof-stuck-${f}`, width: STUCK_BOX.w, height: STUCK_BOX.h, svg: stuckFrame(f) }));

// ---- the drum, the parapet, the crowd, the rain, the light -------------------------

/** The drum's layer (depth 378: its feet). */
export const DRUM_BOX = B(472, 311, 90, 69);

/** Mrs Twigg's drum: the blue toy elephant from the towpath, sitting on its
 *  bottom and facing her, its trunk up, a hole in its back (towards Kit). */
export function drumArt(): string {
  const s: string[] = [];
  const by = 378;
  // Its shadow.
  s.push(ellipse(524, by - 1, 30, 4, { fill: '#1e2436', opacity: 0.25 }));
  // Body (sitting), legs out in front.
  s.push(inked(`M500 ${by - 2}Q494 ${by - 30} 514 ${by - 40}Q540 ${by - 46} 548 ${by - 24}Q552 ${by - 8} 544 ${by - 2}Z`, TOY_BLUE, 2));
  s.push(path(`M540 ${by - 38}Q552 ${by - 26} 546 ${by - 6}Q548 ${by - 22} 536 ${by - 36}Z`, { fill: TOY_SH, opacity: 0.8 }));
  s.push(path(`M506 ${by - 24}Q510 ${by - 36} 524 ${by - 40}`, { stroke: '#a8d0ff', sw: 3, opacity: 0.8 }));
  // The hole in its back, dark inside.
  s.push(ellipse(543, by - 22, 5, 7, { fill: '#14202e', stroke: INK, sw: 1.6 }));
  // Front legs and feet.
  s.push(inked(`M500 ${by}v-10h11v10zM514 ${by}v-8h10v8z`, '#4a86d4', 1.6));
  s.push(path(`M502 ${by - 2}h7M516 ${by - 2}h6`, { stroke: '#e8f0ff', sw: 1.4 }));
  // Head (the skin the pencils hit), ear, eye, trunk up.
  s.push(circle(500, by - 40, 15, { fill: TOY_BLUE, stroke: INK, sw: 2 }));
  s.push(path(`M494 ${by - 52}Q500 ${by - 56} 508 ${by - 52}`, { stroke: '#a8d0ff', sw: 2.4 }));
  s.push(inked(`M508 ${by - 48}q14 -8 16 8q-2 10 -14 8z`, '#ffb0c8', 1.6));
  s.push(path(`M489 ${by - 36}Q478 ${by - 40} 480 ${by - 54}Q482 ${by - 62} 488 ${by - 60}`, { stroke: INK, sw: 9 }) + path(`M489 ${by - 36}Q478 ${by - 40} 480 ${by - 54}Q482 ${by - 62} 488 ${by - 60}`, { stroke: TOY_BLUE, sw: 6 }));
  s.push(ellipse(488, by - 60, 3.4, 2.6, { fill: '#2a4a7a', stroke: INK, sw: 1.2 }));
  s.push(circle(496, by - 44, 2.4, { fill: INK }) + circle(496.8, by - 44.8, 0.8, { fill: '#ffffff' }));
  // The yellow diamond on its belly, from the toy shop.
  s.push(path(`M520 ${by - 18}l6 -6l6 6l-6 6z`, { fill: '#ffd84a', stroke: INK, sw: 1.2 }));
  return cut(DRUM_BOX.x, DRUM_BOX.y, s.join(''));
}

/** The low parapet along the front, with its gutter and two flower pots at
 *  the corners (depth 448). */
export const PARAPET_BOX = B(0, 364, 960, 86);
export function parapetArt(): string {
  const s: string[] = [];
  s.push(defs(bricks('rfPBrick', BRICK, '#e8a690', BRICK_SH, 18, 9)));
  // A low brick wall the full width of the roof's front edge, with a white
  // coping on top: the street crowd stays below it (only its phones come
  // up over it), so the wall is always seen between the band and the drop.
  s.push(rect(0, 434, W, 16, { fill: 'url(#rfPBrick)' }));
  s.push(rect(0, 434, W, 4, { fill: BRICK_SH, opacity: 0.55 }));
  s.push(path(`M0 434H${W}M0 449H${W}`, { stroke: INK, sw: 1.6 }));
  s.push(rect(0, 426, W, 8, { fill: TRIM, stroke: INK, sw: 1.8 }));
  s.push(path(`M0 427.6H${W}`, { stroke: '#ffffff', sw: 1.6 }));
  s.push(path(`M0 432.4H${W}`, { stroke: '#d6ccb8', sw: 1.6 }));
  for (let x = 40; x < W; x += 64) s.push(line([x, 426], [x, 434], INK, 1));
  // Flower pots on the corners (outside the walk area), on the coping.
  for (const [x, seed] of [[46, 3], [918, 9]]) {
    s.push(inked(`M${x - 18} 427l4 -26h28l4 26z`, POT, 1.8));
    s.push(inked(`M${x - 20} 403h40v-6h-40z`, POT_HI, 1.5));
    s.push(path(puff(x, 387, 22, 14, 7, seed, 0.3), { fill: LEAF, stroke: INK, sw: 1.8 }));
    for (let k = 0; k < 5; k++) s.push(circle(x - 14 + k * 7, 381 + ((k * 5) % 9), 3.8, { fill: k % 2 ? '#ffd23a' : '#ff6a8a', stroke: INK, sw: 1 }));
  }
  return cut(PARAPET_BOX.x, PARAPET_BOX.y, s.join(''));
}

/** The street crowd's layer (two frames: the phones sway). It reaches
 *  below the picture, so the crowd can jump up (the TOOT) without showing
 *  its cut edge. */
export const CROWD_BOX = B(552, 386, 408, 84);

/** Steve's silver face paint. */
const SILVER = '#c9ced6';
const SILVER_SH = '#8e96a4';
const SILVER_HI = '#f4f6fa';

/** Steve, the silver statue man, head and shoulders over the crowd, in Mr
 *  Bellows' flat cap: he dances (sways and waves) while the plant sings and
 *  stands still as a statue once it sleeps. */
function steve(x: number, y: number, f: number, still: boolean): string {
  const tilt = still ? 0 : f ? 9 : -9;
  const dx = still ? 0 : f ? 2 : -2;
  const s: string[] = [];
  s.push(inked('M-26 22Q-25 8 -9 6h18Q25 8 26 22Z', SILVER_SH, 1.6));
  if (!still) {
    // The waving arm, the other way from the head.
    const [hx, hy] = f ? [-26, -18] : [28, -16];
    const sx = f ? -18 : 18;
    s.push(path(`M${sx} 12L${hx} ${hy + 8}`, { stroke: INK, sw: 7.6 }) + path(`M${sx} 12L${hx} ${hy + 8}`, { stroke: SILVER_SH, sw: 4.8 }));
    s.push(circle(hx, hy + 4, 5.4, { fill: SILVER, stroke: INK, sw: 1.4 }));
  }
  s.push(ellipse(0, 0, 16, 15, { fill: SILVER, stroke: INK, sw: 1.8 }));
  s.push(ellipse(-6, -3, 6, 4, { fill: SILVER_HI, opacity: 0.85 }));
  s.push(ellipse(-6, 0, 3.6, 4.2, { fill: '#ffffff', stroke: INK, sw: 1.1 }) + ellipse(6, 0, 3.6, 4.2, { fill: '#ffffff', stroke: INK, sw: 1.1 }));
  s.push(circle(-5.4, 0.6, 1.9, { fill: INK }) + circle(6.6, 0.6, 1.9, { fill: INK }));
  s.push(path(still ? 'M-5 8h10' : 'M-6 7q6 5 12 0', { stroke: INK, sw: 1.5 }));
  // The flat cap.
  s.push(inked('M-17 -4Q-15 -21 2 -21Q16 -20 18 -9Q28 -7 23 -3Z', '#7a5232', 1.6));
  s.push(path('M-6 -16q8 -3 16 0', { stroke: '#a8805a', sw: 1.6 }));
  return group(s.join(''), `translate(${n1(x + dx)} ${n1(y)}) rotate(${tilt})`);
}

/** The tops of heads (below the parapet's coping) and the phones held up
 *  to film over it;
 *  Steve's silver head with Mr Bellows' flat cap among them (`still`: the
 *  plant asleep, Steve a statue again). */
function crowdFrame(f: number, still = false): string {
  const s: string[] = [];
  const hair = ['#3a2a1a', '#f0c060', '#7a4a24', '#1e1424', '#c85a2a', '#9a9aa4', '#5a3a2a', '#e8d8a0'];
  const r = rng(71);
  const heads: Pt[] = [];
  for (let x = 566; x < 960; x += 30 + r() * 10) heads.push([x, 451 + r() * 4]);
  let steveAt: Pt | null = null;
  heads.forEach(([x, y], i) => {
    const bob = f && i % 2 ? -2 : 0;
    const hy = y + bob;
    if (i === 10) {
      steveAt = [x, y - 12];
      return;
    }
    s.push(ellipse(x, hy, 14, 12, { fill: SKIN, stroke: INK, sw: 1.6 }));
    s.push(path(`M${x - 14} ${hy - 1}Q${x - 14} ${hy - 15} ${x} ${hy - 15}Q${x + 14} ${hy - 15} ${x + 14} ${hy - 1}Q${x + 6} ${hy - 8} ${x} ${hy - 6}Q${x - 6} ${hy - 9} ${x - 14} ${hy - 1}Z`, { fill: hair[i % hair.length], stroke: INK, sw: 1.4 }));
    if (i % 3 === 1) s.push(path(`M${x - 6} ${hy - 4}q2 -2 4 0M${x + 2} ${hy - 4}q2 -2 4 0`, { stroke: INK, sw: 1.2 }));
  });
  // Phones held up, screens lit, swaying.
  for (const [i, [x, y]] of heads.entries()) {
    if (i % 2 === 1 || i === 10) continue;
    const sway = (f ? 1 : -1) * (i % 4 === 0 ? 7 : -5);
    const px = x + 14;
    const py = y - 40;
    s.push(path(`M${px - 2} ${y - 4}L${px + sway * 0.4} ${py + 10}`, { stroke: INK, sw: 6 }) + path(`M${px - 2} ${y - 4}L${px + sway * 0.4} ${py + 10}`, { stroke: SKIN, sw: 3.6 }));
    s.push(group(inked('M-6 -10h12v20h-12z', '#2a2a34', 1.4) + rect(-4.4, -8.4, 8.8, 15, { fill: i % 4 ? '#9ad8ff' : '#ffe680' }) + circle(-1, -2, 2, { fill: '#ffffff', opacity: 0.7 }), `translate(${n1(px + sway * 0.5)} ${py}) rotate(${sway})`));
  }
  const at = steveAt as Pt | null;
  if (at) s.push(steve(at[0], at[1], f, still));
  return cut(CROWD_BOX.x, CROWD_BOX.y, s.join(''));
}

export const CROWD_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `roof-crowd-${f}`, width: CROWD_BOX.w, height: CROWD_BOX.h, svg: crowdFrame(f) }));
/** The crowd once the plant sleeps: Steve stands still. */
export const CROWDSTILL_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `roof-crowd-still-${f}`, width: CROWD_BOX.w, height: CROWD_BOX.h, svg: crowdFrame(f, true) }));

/** Fine blue cartoon rain over everything (three frames), with splashes on
 *  the terrace. */
function rainFrame(f: number): string {
  const s: string[] = [];
  const r = rng(101);
  const drops: string[] = [];
  for (let k = 0; k < 170; k++) {
    const x = r() * (W + 60) - 20;
    const y0 = r() * H;
    const y = ((y0 + f * 50) % (H + 30)) - 20;
    const len = 12 + r() * 10;
    drops.push(`M${n1(x)} ${n1(y)}l${n1(-len * 0.22)} ${n1(len)}`);
  }
  s.push(path(drops.join(''), { stroke: '#4a6a9a', sw: 2.6, opacity: 0.55 }));
  s.push(path(drops.join(''), { stroke: '#cfe6ff', sw: 1.2, opacity: 0.9 }));
  for (let k = 0; k < 18; k++) {
    const x = 20 + r() * (W - 40);
    const y = 360 + r() * 86;
    if ((k + f) % 3) continue;
    s.push(path(`M${n1(x - 5)} ${n1(y)}q5 -6 10 0M${n1(x - 2)} ${n1(y - 5)}l-2 -4M${n1(x + 2)} ${n1(y - 5)}l2 -4`, { stroke: '#e6f4ff', sw: 1.4, opacity: 0.9 }));
  }
  return s.join('');
}

export const RAIN_FRAMES: SvgImageAsset[] = [0, 1, 2].map((f) => ({ key: `roof-rain-${f}`, width: W, height: H, svg: rainFrame(f) }));

/** The light: a warm noon tint, or the grey-blue of the rain. */
export const lightArt = (rain: boolean) => rect(0, 0, W, H, { fill: rain ? '#8a9bb0' : '#fff0c0' });

/** Paper grain over the backdrop (BEHIND, last). */
export function grainArt(): string {
  return defs(grainDefs(61)) + grainOverlay(W, H, 0.26, 0.18);
}

// ---- staging (alpha 0 until a scene shows it) ----------------------------------------

/** The skylight open: the lid tilted up, the dark room below. */
export const LID_BOX = B(808, 276, 104, 96);
export function skylightLidArt(): string {
  const sk = RF.skylight;
  const s: string[] = [];
  s.push(inked(`M${sk.x - 4} ${sk.y + sk.h + 4}L${sk.x} ${sk.y - 2}H${sk.x + sk.w}L${sk.x + sk.w + 4} ${sk.y + sk.h + 4}Z`, TRIM, 2));
  s.push(path(`M${sk.x + 6} ${sk.y + sk.h - 2}L${sk.x + 8} ${sk.y + 6}H${sk.x + sk.w - 8}L${sk.x + sk.w - 6} ${sk.y + sk.h - 2}Z`, { fill: '#241a2e', stroke: INK, sw: 1.6 }));
  s.push(path(`M${sk.x + 8} ${sk.y + 6}H${sk.x + sk.w - 8}V${sk.y + 14}H${sk.x + 8}Z`, { fill: '#000000', opacity: 0.35 }));
  // The lid, hinged at the top, its foot lifted towards us.
  s.push(inked(`M${sk.x - 2} ${sk.y}L${sk.x + sk.w + 2} ${sk.y}L${sk.x + sk.w + 8} ${sk.y - 36}L${sk.x - 8} ${sk.y - 36}Z`, TRIM, 2));
  s.push(path(`M${sk.x + 6} ${sk.y - 4}L${sk.x + sk.w - 6} ${sk.y - 4}L${sk.x + sk.w} ${sk.y - 31}L${sk.x} ${sk.y - 31}Z`, { fill: '#a8d4f0', stroke: INK, sw: 1.4 }));
  s.push(path(`M${sk.x + 20} ${sk.y - 8}L${sk.x + 32} ${sk.y - 28}M${sk.x + 34} ${sk.y - 8}L${sk.x + 44} ${sk.y - 26}`, { stroke: '#ffffff', sw: 2.4, opacity: 0.7 }));
  return cut(LID_BOX.x, LID_BOX.y, s.join(''));
}

/** Mum's head in the open skylight: orange curls in curlers, the sleeping
 *  mask pushed up on her forehead, furious eyes (`calm`: the mask over her
 *  eyes, a tired little smile). */
export const MUM_BOX = B(826, 290, 70, 72);
export function mumHeadArt(calm: boolean): string {
  const s: string[] = [];
  const cx = 860;
  const cy = 334;
  s.push(defs(clipDef('rfSkyHole', `M${RF.skylight.x + 6} ${RF.skylight.y + RF.skylight.h - 2}L${RF.skylight.x + 8} 250H${RF.skylight.x + RF.skylight.w - 8}L${RF.skylight.x + RF.skylight.w - 6} ${RF.skylight.y + RF.skylight.h - 2}Z`)));
  const h: string[] = [];
  // Curls with pink curlers.
  h.push(path(puff(cx, cy - 6, 25, 22, 9, 5, 0.26), { fill: '#f08a2c', stroke: INK, sw: 1.8 }));
  for (const [dx, dy] of [[-18, -16], [0, -26], [18, -16], [-22, 2], [22, 2]]) h.push(rect(cx + dx - 5, cy + dy - 3, 10, 6, { fill: '#ff9ac8', stroke: INK, sw: 1.1 }, 3));
  h.push(ellipse(cx, cy + 4, 16, 18, { fill: '#f6cba2', stroke: INK, sw: 1.8 }));
  h.push(ellipse(cx - 9, cy + 10, 4, 3, { fill: '#ff9a8a', opacity: 0.6 }) + ellipse(cx + 9, cy + 10, 4, 3, { fill: '#ff9a8a', opacity: 0.6 }));
  if (calm) {
    h.push(path(`M${cx - 17} ${cy - 2}Q${cx} ${cy - 8} ${cx + 17} ${cy - 2}L${cx + 16} ${cy + 6}Q${cx} ${cy + 2} ${cx - 16} ${cy + 6}Z`, { fill: '#b06ad8', stroke: INK, sw: 1.4 }));
    h.push(path(`M${cx - 10} ${cy + 1}q3 2 6 0M${cx + 4} ${cy + 1}q3 2 6 0`, { stroke: '#f6e0ff', sw: 1.2 }));
    h.push(path(`M${cx - 4} ${cy + 14}q4 3 8 0`, { stroke: INK, sw: 1.4 }));
  } else {
    h.push(path(`M${cx - 17} ${cy - 10}Q${cx} ${cy - 16} ${cx + 17} ${cy - 10}L${cx + 16} ${cy - 4}Q${cx} ${cy - 8} ${cx - 16} ${cy - 4}Z`, { fill: '#b06ad8', stroke: INK, sw: 1.4 }));
    h.push(path(`M${cx - 12} ${cy - 1}l8 3M${cx + 12} ${cy - 1}l-8 3`, { stroke: INK, sw: 2.4 }));
    h.push(circle(cx - 6, cy + 4, 2.2, { fill: INK }) + circle(cx + 6, cy + 4, 2.2, { fill: INK }));
    h.push(path(`M${cx - 6} ${cy + 15}q6 -5 12 0`, { stroke: INK, sw: 1.8 }));
    h.push(path(`M${cx + 20} ${cy - 18}l6 -6M${cx + 22} ${cy - 10}l8 -2M${cx - 20} ${cy - 18}l-6 -6`, { stroke: INK, sw: 1.6 }));
  }
  s.push(clipped('rfSkyHole', h));
  return cut(MUM_BOX.x, MUM_BOX.y, s.join(''));
}

/** Soap bubbles round the window. */
export function soapFoamArt(): string {
  const { cx, cy } = RF.window;
  const s: string[] = [];
  const r = rng(81);
  for (let k = 0; k < 26; k++) {
    const a = r() * Math.PI * 2;
    const d = 44 + r() * 26;
    const br = 4 + r() * 9;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    s.push(circle(x, y, br, { fill: '#ffffff', stroke: '#6a8ab0', sw: 1.2, opacity: 0.9 }));
    s.push(path(`M${n1(x - br * 0.5)} ${n1(y - br * 0.2)}q${n1(br * 0.2)} ${n1(-br * 0.4)} ${n1(br * 0.55)} ${n1(-br * 0.45)}`, { stroke: '#b8e8ff', sw: 1.4 }));
  }
  return cut(STUCK_BOX.x - 20, STUCK_BOX.y - 20, s.join(''));
}
export const FOAM_BOX = B(STUCK_BOX.x - 20, STUCK_BOX.y - 20, STUCK_BOX.w + 40, STUCK_BOX.h + 40);

/** Tomato splat stars round the pots, as he lands. */
export const SPLAT_BOX = B(130, 300, 170, 110);
export function splatArt(): string {
  const s: string[] = [];
  for (const [x, y, r] of [[150, 340, 12], [262, 330, 14], [176, 316, 9], [284, 372, 10], [140, 388, 9], [236, 306, 8]]) s.push(splat(x, y, r, x + y));
  s.push(text(214, 322, 'SPLAT!', { size: 15, fill: '#ffe066', stroke: INK, sw: 3, rotate: -8 }));
  return cut(SPLAT_BOX.x, SPLAT_BOX.y, s.join(''));
}

/** The watering can's shower, from Grandma's rose (about 601, 352) over to
 *  Dad's head (about 330, 250). */
export const WATER_BOX = B(300, 150, 320, 220);
export function waterArcArt(): string {
  const s: string[] = [];
  const a: Pt = [601, 350];
  const c: Pt = [470, 120];
  const b: Pt = [338, 236];
  for (const dw of [-6, 0, 6]) {
    const d = `M${a[0]} ${a[1]}Q${c[0] + dw * 2} ${c[1] + dw} ${b[0] + dw} ${b[1]}`;
    s.push(path(d, { stroke: '#2a6aa8', sw: 5, opacity: 0.5 }));
    s.push(path(d, { stroke: WATER, sw: 3.4, opacity: 0.9 }));
    s.push(path(d, { stroke: WATER_HI, sw: 1.2, opacity: 0.9, extra: 'stroke-dasharray="6 10"' }));
  }
  const r = rng(91);
  for (let k = 0; k < 20; k++) {
    const t = r();
    const u = 1 - t;
    const x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0] + (r() - 0.5) * 22;
    const y = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1] + (r() - 0.5) * 18;
    s.push(path(`M${n1(x)} ${n1(y - 4)}q3 4 0 7q-3 -3 0 -7z`, { fill: WATER, stroke: '#2a6aa8', sw: 0.8 }));
  }
  // Splashes on Dad's helmet.
  s.push(path(`M${b[0] - 18} ${b[1] - 4}l-8 -8M${b[0] - 6} ${b[1] - 10}l-2 -10M${b[0] + 10} ${b[1] - 8}l6 -8M${b[0] + 18} ${b[1]}l9 -3`, { stroke: WATER, sw: 2.6 }));
  return cut(WATER_BOX.x, WATER_BOX.y, s.join(''));
}

/** One big splash drop (it flies on past Dad to Mr Bellows' mane). */
export const BIGDROP_BOX = B(0, 0, 26, 30);
export function bigDropArt(): string {
  return path('M13 2Q24 18 20 24Q13 30 6 24Q2 18 13 2Z', { fill: WATER, stroke: INK, sw: 1.8 }) + path('M9 14q-1 6 3 8', { stroke: '#ffffff', sw: 2 });
}

/** A puff of ginger mane, laid over his for the puff-up (centre at 50, 40). */
export const MANE_BOX = B(0, 0, 112, 108);
/** Where the ring's hole (his face) sits in the box; the scene puts it on his face. */
export const MANE_FACE: Pt = [56, 60];
/** Mr Bellows' mane puffing up (the big drop, §6.20): a ring of curls with
 *  a hole for his face, laid over his own mane and scaled up and back. */
export function manePuffArt(): string {
  const [fx, fy] = MANE_FACE;
  const cloud = curlyCloud(56, 54, 49, 48, 16, 5, 0.2);
  const hole = `M${fx - 23} ${fy}a23 27 0 1 0 46 0a23 27 0 1 0 -46 0z`;
  const ring = cloud + hole;
  const face = (x: number, y: number) => Math.hypot((x - fx) / 30, (y - fy) / 34) < 1;
  return (
    defs(`<clipPath id="rfPuffRing"><path d="${ring}" clip-rule="evenodd"/></clipPath>`) +
    path(ring, { fill: MANE, extra: 'fill-rule="evenodd"' }) +
    clipped('rfPuffRing', [
      ellipse(56 + 20, 54 + 22, 38, 36, { fill: MANE_SH, opacity: 0.5 }),
      ellipse(56 - 19, 54 - 23, 22, 15, { fill: MANE_HI, opacity: 0.5 }),
      curls(56, 54, 49, 48, 30, 3.6, face),
    ]) +
    path(ring, { stroke: INK, sw: 2.2, extra: 'fill-rule="evenodd"' })
  );
}

/** Mr Bellows' mane blown flat by the TOOT (§6.23): swept back away from
 *  the drum on his right, streaming out to the left in long locks, with a
 *  hole for his face (at FLAT_FACE) and wind lines on the drum's side. */
export const FLAT_BOX = B(0, 0, 214, 118);
export const FLAT_FACE: Pt = [130, 66];
export function maneFlatArt(): string {
  const [fx, fy] = FLAT_FACE;
  const s: string[] = [];
  // Locks streaming left out of the mass (their roots hidden under it).
  const locks: [number, number, number, number][] = [
    [-38, 58, 18, -8],
    [-22, 74, 20, -2],
    [-5, 66, 20, 5],
    [12, 54, 18, 10],
    [26, 36, 14, 12],
  ];
  const x0 = fx - 46;
  const lockPaths = locks.map(([dy, len, w, bend]) => {
    const y0 = fy + dy;
    const tx = x0 - len;
    const ty = y0 + bend;
    return {
      d: `M${x0} ${y0 - w / 2}Q${n1(x0 - len * 0.5)} ${n1(y0 - w / 2 - 7 + bend * 0.3)} ${tx} ${ty}Q${n1(x0 - len * 0.45)} ${n1(y0 + w / 2 - 1 + bend * 0.6)} ${x0} ${y0 + w / 2}Z`,
      lines:
        path(`M${x0 - 4} ${y0 - 1}Q${n1(x0 - len * 0.5)} ${n1(y0 - 4 + bend * 0.4)} ${n1(tx + 8)} ${n1(ty - 1)}`, { stroke: MANE_SH, sw: 1.5 }) +
        path(`M${x0 - 6} ${y0 - w / 2 + 3}Q${n1(x0 - len * 0.4)} ${n1(y0 - w / 2 - 2)} ${n1(x0 - len * 0.7)} ${n1(y0 - w / 2 + 1 + bend * 0.5)}`, { stroke: MANE_HI, sw: 1.6 }),
    };
  });
  // The swept mass round his head: round and sleek on the drum's side.
  const mass = blob([
    [fx + 54, fy + 4],
    [fx + 48, fy - 30],
    [fx + 24, fy - 50],
    [fx - 8, fy - 54],
    [fx - 36, fy - 48],
    [fx - 56, fy - 34],
    [fx - 62, fy - 10],
    [fx - 58, fy + 14],
    [fx - 42, fy + 30],
    [fx - 16, fy + 38],
    [fx + 16, fy + 38],
    [fx + 40, fy + 28],
  ]);
  const hole = `M${fx - 24} ${fy + 3}a24 30 0 1 0 48 0a24 30 0 1 0 -48 0z`;
  const shape = mass + hole;
  // One outline round mass and locks together: all the ink first, twice as
  // wide, then all the fills over it, so only its outer half stays.
  s.push(path(shape, { stroke: INK, sw: 4.4, extra: 'fill-rule="evenodd"' }));
  for (const l of lockPaths) s.push(path(l.d, { stroke: INK, sw: 4 }));
  for (const l of lockPaths) s.push(path(l.d, { fill: MANE }) + l.lines);
  s.push(defs(`<clipPath id="rfFlatMane"><path d="${shape}" clip-rule="evenodd"/></clipPath>`));
  s.push(path(shape, { fill: MANE, extra: 'fill-rule="evenodd"' }));
  // Shade underneath, a long light along the top, and the hair's lines
  // all streaming the same way.
  const lines: string[] = [];
  for (let k = 0; k < 8; k++) {
    const y = fy - 46 + k * 11;
    const xr = fx + 44 - Math.abs(k - 3) * 5;
    lines.push(`M${xr} ${y}Q${fx - 10} ${y - 7 + k} ${fx - 72} ${y + 2 + k}`);
  }
  s.push(
    clipped('rfFlatMane', [
      ellipse(fx - 20, fy + 30, 84, 20, { fill: MANE_SH, opacity: 0.5 }),
      path(lines.join(''), { stroke: MANE_SH, sw: 1.6 }),
      path(`M${fx + 38} ${fy - 30}Q${fx} ${fy - 54} ${fx - 64} ${fy - 38}`, { stroke: MANE_HI, sw: 8, opacity: 0.85 }),
      path(`M${fx + 24} ${fy - 42}Q${fx - 10} ${fy - 52} ${fx - 50} ${fy - 44}`, { stroke: '#ffd09a', sw: 3, opacity: 0.8 }),
    ])
  );
  // Wind lines on the drum's side.
  const wind = `M${fx + 60} ${fy - 32}h18M${fx + 64} ${fy - 12}h16M${fx + 60} ${fy + 10}h18`;
  s.push(path(wind, { stroke: '#ffffff', sw: 3.4 }) + path(wind, { stroke: INK, sw: 1.2, opacity: 0.5 }));
  return s.join('');
}

/** Six slates on the attic roof that hop (two layers: odd and even ones). */
export const TILES_BOX = B(340, 218, 160, 40);
export function tilesArt(odd: boolean): string {
  const s: string[] = [];
  for (let k = 0; k < 6; k++) {
    if ((k % 2 === 1) !== odd) continue;
    const x = 352 + k * 24;
    const y = 232 + (k % 3) * 4;
    s.push(group(inked('M-11 -5h22v10h-22z', SLATE_HI, 1.4) + path('M-9 -3h12', { stroke: SLATE_LT, sw: 1.4 }), `translate(${x} ${y}) rotate(${(k % 2 ? 1 : -1) * 6})`));
  }
  return cut(TILES_BOX.x, TILES_BOX.y, s.join(''));
}

/** One of Mrs Twigg's pencils (its own layer, for a spin). */
export const PENCIL_BOX = B(0, 0, 10, 34);
export function pencilArt(k: number): string {
  const col = ['#ffd23a', '#ff6a5a', '#5ac85a'][k % 3];
  return inked('M3 4h4v22l-2 6l-2 -6z', col, 1.2) + path('M3 26h4', { stroke: INK, sw: 1 }) + rect(3, 1, 4, 4, { fill: '#ff9ac8', stroke: INK, sw: 1 });
}

/** Three music notes (they float up from the flower). */
export const NOTES_BOX = B(0, 0, 70, 56);
export function notesArt(): string {
  const note = (x: number, y: number, c: string) => path(`M${x} ${y}v-16l10 -3v16`, { stroke: INK, sw: 2.6 }) + ellipse(x - 3, y, 4, 3, { fill: c, stroke: INK, sw: 1.4 }) + ellipse(x + 7, y - 3, 4, 3, { fill: c, stroke: INK, sw: 1.4 });
  return note(12, 48, '#ff8ab0') + note(40, 30, '#ffd23a') + path('M58 22v-16q6 2 8 8', { stroke: INK, sw: 2.4 }) + ellipse(55, 22, 4, 3, { fill: '#9be36b', stroke: INK, sw: 1.4 });
}

/** "Z z z" rising from the sleeping plant. */
export const ZZZ_BOX = B(0, 0, 70, 60);
export function zzzArt(): string {
  return text(14, 56, 'Z', { size: 22, fill: '#ffffff', stroke: INK, sw: 3 }) + text(36, 34, 'z', { size: 17, fill: '#ffffff', stroke: INK, sw: 3 }) + text(56, 16, 'z', { size: 13, fill: '#ffffff', stroke: INK, sw: 2.6 });
}

/** Four pigeons bursting up off the roofs. */
export const PIGEONS_BOX = B(250, 60, 520, 120);
export function pigeonsArt(): string {
  const s: string[] = [];
  const bird = (x: number, y: number, flip: number) =>
    group(
      inked('M-10 0Q-4 -6 4 -4Q10 -4 12 0Q6 4 -6 4Z', PIGEON, 1.4) +
        inked('M-2 -3Q-10 -18 -20 -14Q-12 -8 -4 -2Z', PIGEON_SH, 1.2) +
        inked('M2 -3Q6 -20 16 -20Q10 -10 4 -1Z', PIGEON, 1.2) +
        circle(10, -4, 3.4, { fill: PIGEON_NECK, stroke: INK, sw: 1 }) +
        path('M13 -4l3 1l-3 1', { fill: '#e8b04a', stroke: INK, sw: 0.6 }),
      `translate(${x} ${y}) scale(${flip} 1)`
    );
  s.push(bird(300, 140, -1) + bird(352, 104, 1) + bird(660, 120, 1) + bird(720, 88, -1));
  s.push(path('M290 156l-8 4M346 120l-6 6M670 136l6 6M730 104l8 4', { stroke: '#ffffff', sw: 2 }));
  return cut(PIGEONS_BOX.x, PIGEONS_BOX.y, s.join(''));
}

/** Peanut peeking out of the hole in the drum's back. */
export const PEANUTIN_BOX = B(532, 334, 30, 26);
export function peanutInArt(): string {
  const s: string[] = [];
  s.push(circle(548, 346, 7.4, { fill: '#c4ccd8', stroke: INK, sw: 1.4 }));
  s.push(inked('M553 341q6 -4 7 2q-1 5 -6 4z', '#f4a6b8', 1.1));
  s.push(path('M543 349q-4 4 -2 8', { stroke: INK, sw: 3.6 }) + path('M543 349q-4 4 -2 8', { stroke: '#c4ccd8', sw: 2 }));
  s.push(circle(546, 344, 1.4, { fill: INK }) + circle(551, 344, 1.4, { fill: INK }));
  return cut(PEANUTIN_BOX.x, PEANUTIN_BOX.y, s.join(''));
}

/** The TOOOOOOOOT blasting out of the toy elephant's trunk. */
export const BLAST_BOX = B(330, 180, 200, 170);
export function blastArt(): string {
  const s: string[] = [];
  const o: Pt = [488, 318];
  for (const [r, w] of [[30, 4], [60, 3.4], [92, 2.8], [126, 2.2]]) {
    s.push(path(`M${n1(o[0] - r * 0.95)} ${n1(o[1] - r * 0.1)}A${r} ${r} 0 0 1 ${n1(o[0] - r * 0.2)} ${n1(o[1] - r * 0.98)}`, { stroke: '#ffffff', sw: w + 2.4 }));
    s.push(path(`M${n1(o[0] - r * 0.95)} ${n1(o[1] - r * 0.1)}A${r} ${r} 0 0 1 ${n1(o[0] - r * 0.2)} ${n1(o[1] - r * 0.98)}`, { stroke: '#ffd84a', sw: w }));
  }
  s.push(text(410, 214, 'TOOOT!', { size: 22, fill: '#ffe066', stroke: INK, sw: 4, rotate: -24 }));
  return cut(BLAST_BOX.x, BLAST_BOX.y, s.join(''));
}

/** The cuckoo from the attic clock, on its spring (it pops up). */
export const CUCKOO_BOX = B(0, 0, 44, 56);
export function cuckooArt(): string {
  const s: string[] = [];
  s.push(path('M22 56l-6 -5l12 -5l-12 -5l12 -5l-6 -5', { stroke: INK, sw: 3 }) + path('M22 56l-6 -5l12 -5l-12 -5l12 -5l-6 -5', { stroke: '#d8d8d8', sw: 1.4 }));
  s.push(inked('M8 26Q6 10 20 8Q34 8 34 22Q32 32 20 32Q10 32 8 26Z', '#a8683a', 1.8));
  s.push(inked('M10 24q-8 -2 -8 -8q6 2 10 2z', '#7a4a24', 1.2));
  s.push(inked('M32 16l10 3l-10 3z', '#ffd23a', 1.4));
  s.push(path('M33 19h8', { stroke: INK, sw: 0.8 }));
  s.push(circle(26, 15, 4, { fill: '#ffffff', stroke: INK, sw: 1.2 }) + circle(27, 15, 2, { fill: INK }));
  s.push(path('M14 22q6 4 12 0', { stroke: '#d89a6a', sw: 2 }));
  return s.join('');
}

// ---- chapter 4's seam (chapter4-spec.md §1.3, §2.1) ------------------------------------

/** The soft yellow ring that twinkles round the round window (the nudge). */
export const TWINKLE_BOX: Box = B(RF.window.cx - 80, RF.window.cy - 80, 160, 160);

export function windowTwinkleArt(): string {
  const c = 80;
  const r = RF.window.r;
  const s: string[] = [];
  s.push(defs(radial('rfTwinkle', c, c, r + 30, [[0, '#fff2a8', 0], [0.62, '#fff2a8', 0], [0.8, '#ffe066', 0.75], [0.9, '#ffd23a', 0.35], [1, '#ffd23a', 0]])));
  s.push(circle(c, c, r + 30, { fill: 'url(#rfTwinkle)' }));
  s.push(circle(c, c, r + 3, { stroke: '#ffe680', sw: 7, opacity: 0.85 }));
  s.push(circle(c, c, r + 3, { stroke: '#fffbe6', sw: 2.2 }));
  // Four little stars on the ring.
  const star = (x: number, y: number, k: number) =>
    path(`M${x} ${y - k}Q${x + k * 0.18} ${y - k * 0.18} ${x + k} ${y}Q${x + k * 0.18} ${y + k * 0.18} ${x} ${y + k}Q${x - k * 0.18} ${y + k * 0.18} ${x - k} ${y}Q${x - k * 0.18} ${y - k * 0.18} ${x} ${y - k}Z`, { fill: '#fffbe6', stroke: '#ffd23a', sw: 1.4 });
  for (const [a, k] of [[-0.8, 11], [0.55, 8], [2.3, 10], [3.6, 7]] as const) {
    s.push(star(c + Math.cos(a) * (r + 5), c + Math.sin(a) * (r + 5), k));
  }
  return s.join('');
}

/** `startChapter4` fades this in before the title card (alpha 0 otherwise). */
export const blackoutArt = () => rect(0, 0, W, H, { fill: '#000000' });
