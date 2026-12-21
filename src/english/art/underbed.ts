import {
  INK,
  blob,
  circle,
  defs,
  ellipse,
  grainDefs,
  grainOverlay,
  group,
  inked,
  line,
  linear,
  path,
  poly,
  puff,
  radial,
  rect,
  rng,
  text,
  vignette,
  type Pt,
} from '../../game/art/toon';

/**
 * Under Kit's bed (chapter4-spec.md §2.3), from Peanut's eye height, looking
 * from the bed's open side to the wall: the slats and the sagging mattress
 * above, the bedroom wallpaper in deep shadow with the mouse hole and its
 * sign, the planks with the lost things, the bright strip of the bedroom
 * carpet at the front, and Kit's giant eye peeking in on the left.
 *
 * Every drawing takes `lit`: the dark palette before Kit's lamp (blue-grey,
 * the teddy, sock, slipper and marble mere grey shapes) and the light one
 * after (warm, full colours, long soft shadows to the right). All functions
 * draw in room coordinates (960×450); small layers translate themselves to
 * their own box.
 */

export const UB = { w: 960, h: 450, wallTop: 120, base: 300, carpet: 432 };

// ---- helpers ----------------------------------------------------------------------------

const n1 = (v: number) => Math.round(v * 10) / 10;
/** Room-coordinate markup for a layer whose box starts at (x, y). */
const box = (x: number, y: number, body: string) => group(body, `translate(${-x} ${-y})`);

interface Pal {
  wall: string;
  wallDot: string;
  skirt: string;
  skirtTop: string;
  floor: string;
  plank: string;
  floorDust: string;
  slat: string;
  slatEdge: string;
  cloth: string;
  stripe: string;
  carpet: string;
  carpetEdge: string;
  hole: string;
  sign: string;
  signInk: string;
  red: string;
  mat: string;
  teddy: string;
  teddyShade: string;
  teddyMuzzle: string;
  slipper: string;
  slipperFluff: string;
  sock: string;
  sockShade: string;
  paper: string;
  gold: string;
  dust: string;
  pen: string;
  lego: string;
  legoShade: string;
  shell: string;
  phone: string;
  shadow: string;
  shadowOpacity: number;
  matchbox: string;
}

const LIGHT: Pal = {
  wall: '#2f6c69',
  wallDot: '#c2a63a',
  skirt: '#c9b68e',
  skirtTop: '#efe2c2',
  floor: '#b87a42',
  plank: '#7a4a22',
  floorDust: '#d8c8b0',
  slat: '#c08a52',
  slatEdge: '#8e5a32',
  cloth: '#eef2f8',
  stripe: '#6f8fd0',
  carpet: '#f0c260',
  carpetEdge: '#c9902c',
  hole: '#1a100c',
  sign: '#f4e7c4',
  signInk: '#3a2414',
  red: '#d8352a',
  mat: '#8a5a2e',
  teddy: '#3f7fd8',
  teddyShade: '#2a5aa8',
  teddyMuzzle: '#9cc4f2',
  slipper: '#d8352a',
  slipperFluff: '#ff8a7a',
  sock: '#3aa84a',
  sockShade: '#24803a',
  paper: '#fbf6ea',
  gold: '#f2c230',
  dust: '#b9b0a6',
  pen: '#2f6fd8',
  lego: '#f6c632',
  legoShade: '#cf9a1c',
  shell: '#d9a868',
  phone: '#232733',
  shadow: '#3a1e0a',
  shadowOpacity: 0.35,
  matchbox: '#d8433a',
};

const DARK: Pal = {
  wall: '#262d3a',
  wallDot: '#3a4252',
  skirt: '#3a404c',
  skirtTop: '#4a5160',
  floor: '#3a4150',
  plank: '#262b36',
  floorDust: '#4c5262',
  slat: '#3b4250',
  slatEdge: '#272c37',
  cloth: '#525a68',
  stripe: '#454c5a',
  carpet: '#9a8c70',
  carpetEdge: '#6c6250',
  hole: '#0c0e13',
  sign: '#5a6070',
  signInk: '#2a2e38',
  red: '#5a5462',
  mat: '#3a3e48',
  teddy: '#596070',
  teddyShade: '#444a58',
  teddyMuzzle: '#6a7282',
  slipper: '#565c6a',
  slipperFluff: '#646a78',
  sock: '#545c62',
  sockShade: '#454c54',
  paper: '#6c7282',
  gold: '#666c78',
  dust: '#5a6070',
  pen: '#4c5464',
  lego: '#6a6e78',
  legoShade: '#565a64',
  shell: '#666a72',
  phone: '#1c2028',
  shadow: '#0c0e14',
  shadowOpacity: 0.25,
  matchbox: '#4a4e58',
};

const pal = (lit: boolean): Pal => (lit ? LIGHT : DARK);

/** A soft shadow to the right of a thing standing at (x, y) (light palette only). */
function castShadow(p: Pal, lit: boolean, x: number, y: number, w: number): string {
  if (!lit) return ellipse(x, y + 2, w * 0.55, 4, { fill: p.shadow, opacity: p.shadowOpacity });
  return path(`M${n1(x - w * 0.4)} ${y}L${n1(x + w * 1.4)} ${y - 3}L${n1(x + w * 1.5)} ${y + 5}L${n1(x - w * 0.3)} ${y + 6}Z`, { fill: p.shadow, opacity: p.shadowOpacity });
}

// ---- the backdrop -----------------------------------------------------------------------

/** The bed's underside: slats in perspective, the striped mattress cloth sagging between them, a spring, the sock. */
function ceiling(p: Pal): string {
  const s: string[] = [];
  s.push(defs(linear('ubCloth', 0, 0, 0, 120, [[0, p.cloth], [1, p.stripe]])));
  s.push(rect(0, 0, UB.w, 122, { fill: 'url(#ubCloth)' }));
  // The cloth's stripes, running towards the back (and sagging a little).
  for (let x = -40; x < 1020; x += 36) {
    const xb = n1(480 + (x - 480) * 0.78);
    s.push(path(`M${x} 0Q${n1((x + xb) / 2)} 70 ${xb} 120`, { stroke: p.stripe, sw: 9, opacity: 0.55 }));
  }
  // Five slats: wide at the front (top), narrower at the back.
  for (let k = 0; k < 5; k++) {
    const xf = 30 + k * 196;
    const wf = 84;
    const xb = n1(480 + (xf - 480) * 0.78);
    const wb = n1(wf * 0.78);
    s.push(inked(poly([[xf, -4], [xf + wf, -4], [xb + wb, 122], [xb, 122]]), p.slat, 2.4));
    s.push(path(`M${xf + 6} 0L${n1(xb + 5)} 120`, { stroke: p.slatEdge, sw: 2, opacity: 0.7 }));
    s.push(path(`M${xf + wf - 8} 0L${n1(xb + wb - 6)} 120`, { stroke: '#fff4dc', sw: 1.2, opacity: 0.25 }));
  }
  // The back edge of the frame.
  s.push(inked('M0 112H960V126H0Z', p.slatEdge, 2.2));
  // One spring pokes out of the cloth.
  s.push(path('M372 64c10 0 10 8 0 8c-10 0 -10 8 0 8c10 0 10 8 0 8c-10 0 -10 8 0 8', { stroke: '#8a8f98', sw: 2.6 }));
  s.push(path('M372 64c10 0 10 8 0 8c-10 0 -10 8 0 8c10 0 10 8 0 8c-10 0 -10 8 0 8', { stroke: INK, sw: 0.8, opacity: 0.6 }));
  // A lost striped sock, stuck between two slats.
  s.push(inked('M592 18l18 -4l6 26l14 8q6 10 -4 14l-22 -6q-8 -4 -6 -12z', p.paper, 1.8));
  for (const y of [24, 32]) s.push(line([596, y], [612, y - 3], p.red, 3));
  return s.join('');
}

/** The back wall in deep shadow: the bedroom wallpaper (teal with painted stars), the skirting board. */
function wall(p: Pal, lit: boolean): string {
  const s: string[] = [];
  s.push(rect(0, UB.wallTop, UB.w, UB.base - UB.wallTop, { fill: p.wall }));
  const r = rng(53);
  for (let y = 142; y < 272; y += 34) {
    for (let x = 20 + ((y / 34) % 2) * 22; x < 960; x += 46) {
      s.push(path(starPath(x + r() * 6, y + r() * 6, 5), { fill: p.wallDot, opacity: 0.55 }));
    }
  }
  // Deep shadow at the top, where the mattress hangs over.
  s.push(defs(linear('ubWallShade', 0, 120, 0, 300, [[0, '#000000', lit ? 0.45 : 0.55], [0.6, '#000000', lit ? 0.12 : 0.3], [1, '#000000', 0]])));
  s.push(rect(0, 120, UB.w, 180, { fill: 'url(#ubWallShade)' }));
  // Skirting board.
  s.push(inked('M0 280H960V300H0Z', p.skirt, 2));
  s.push(line([0, 283], [960, 283], p.skirtTop, 2, 0.8));
  return s.join('');
}

function starPath(cx: number, cy: number, r: number): string {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push([n1(cx + Math.cos(a) * rr), n1(cy + Math.sin(a) * rr)]);
  }
  return poly(pts);
}

/** The mouse hole (820–910 × 200–300), its sign on a matchstick and the WELCOME mat. */
function mouseHole(p: Pal, lit: boolean): string {
  const s: string[] = [];
  const arch = 'M820 300V246Q820 200 865 200Q910 200 910 246V300Z';
  s.push(inked(arch, p.hole, 3));
  s.push(path('M828 300V248Q828 210 865 208', { stroke: lit ? '#5a3a24' : '#22262e', sw: 3, opacity: 0.7 }));
  // A faint light far inside: Mouse Town.
  s.push(ellipse(872, 282, 16, 9, { fill: lit ? '#ffcf6a' : '#5a6070', opacity: lit ? 0.35 : 0.2 }));
  // The matchstick and the sign.
  s.push(inked('M813 190h5v98h-5z', lit ? '#e8c890' : '#555b68', 1.4));
  s.push(inked('M811 288h9v4h-9z', lit ? '#c8a070' : '#4a505c', 1));
  s.push(inked(poly([[780, 132], [850, 129], [851, 176], [781, 178]]), p.sign, 2));
  s.push(text(815, 145, 'MOUSE TOWN →', { size: 7, fill: p.signInk, spacing: -0.3 }));
  s.push(text(815, 157, 'MICE ONLY!', { size: 8, fill: p.red }));
  // Two little pictures, crossed out: a cat and an elephant.
  const noSign = (cx: number, body: string) =>
    group([body, circle(cx, 168, 7, { stroke: p.red, sw: 1.6 }), line([cx - 5, 163], [cx + 5, 173], p.red, 1.6)]);
  s.push(noSign(800, path('M796 171l1 -6l2 2h2l2 -2l1 6q-4 3 -8 0z', { fill: p.signInk })));
  s.push(noSign(830, path('M825 171q0 -6 5 -6q5 0 5 4l2 3h-2l-1 -2v3h-2v-2h-3v2h-2z', { fill: p.signInk })));
  // The doormat (840, 292, 50, 14).
  s.push(inked('M842 293h46l2 12h-50z', p.mat, 1.4));
  s.push(text(865, 303, 'WELCOME', { size: 7, fill: lit ? '#f4e7c4' : '#666c78' }));
  return s.join('');
}

/** The planks in perspective, dust, and the carpet strip at the front. */
function floor(p: Pal): string {
  const s: string[] = [];
  s.push(rect(0, UB.base, UB.w, UB.carpet - UB.base + 2, { fill: p.floor }));
  for (let k = -12; k <= 24; k++) {
    const xb = 480 + k * 44;
    const xf = n1(480 + (xb - 480) * 1.9);
    s.push(line([xb, 300], [xf, 432], p.plank, 1.6, 0.75));
  }
  for (const y of [318, 346, 384]) s.push(line([0, y], [960, y], p.plank, 1, 0.35));
  const r = rng(71);
  for (let i = 0; i < 70; i++) s.push(circle(n1(220 + r() * 730), n1(304 + r() * 124), n1(0.8 + r() * 1.6), { fill: p.floorDust, opacity: 0.6 }));
  // The carpet strip: the bedroom, bright.
  s.push(rect(0, 430, UB.w, 20, { fill: p.carpet }));
  s.push(line([0, 431], [960, 431], p.carpetEdge, 3));
  for (let x = 6; x < 960; x += 9) s.push(line([x, 433], [x + 3, 449], p.carpetEdge, 1.4, 0.5));
  return s.join('');
}

/** The lost things that never move (the slipper, the gold paper, the PE sock, the homework, the dust balls, the pen, Grandpa's matchbox). */
function lostThings(p: Pal, lit: boolean): string {
  const s: string[] = [];
  // Grandpa's matchbox seat behind the teddy (he sits on it at (640, 318)).
  s.push(inked('M626 306h30v14h-30z', p.matchbox, 1.4));
  s.push(rect(630, 309, 22, 8, { fill: lit ? '#f2c230' : '#5a5e68' }));
  // The homework sheet (470, 270, 80, 30), leaning on the skirting board.
  s.push(castShadow(p, lit, 510, 300, 40));
  s.push(inked(poly([[474, 276], [548, 272], [550, 300], [472, 300]]), p.paper, 1.6));
  s.push(line([480, 282], [520, 281], lit ? '#3a4a8a' : '#4c5262', 1.4));
  s.push(line([480, 288], [512, 287], lit ? '#3a4a8a' : '#4c5262', 1));
  s.push(path('M526 294q2 -10 10 -10q8 0 8 8l-2 6h-2l-1 -3h-8l-1 3h-2zM528 290q-6 2 -5 7', { fill: lit ? '#9aa3ad' : '#5a6070', stroke: INK, sw: 0.8 }));
  // The gold paper (330, 290, 40, 20).
  s.push(castShadow(p, lit, 350, 308, 20));
  s.push(inked(blob([[332, 302], [340, 292], [352, 296], [366, 292], [368, 304], [356, 308], [340, 308]]), p.gold, 1.6));
  s.push(path('M340 298l8 4l10 -4M344 306l6 -4', { stroke: lit ? '#fff4b0' : '#7a808c', sw: 1.2 }));
  // The green PE sock (380, 300, 80, 30) with its stink lines.
  s.push(castShadow(p, lit, 420, 328, 40));
  s.push(inked('M384 310q4 -8 14 -6l40 4q16 2 18 12q0 10 -14 10l-22 -2q-8 6 -22 4q-12 -2 -14 -10z', p.sock, 2));
  s.push(path('M388 308q2 8 0 14M436 309q-2 8 0 16', { stroke: p.sockShade, sw: 4 }));
  if (lit) s.push(path('M404 300q-4 -6 0 -12q4 -6 0 -12M418 298q-4 -6 0 -12q4 -6 0 -12M432 300q-4 -6 0 -12q4 -6 0 -12', { stroke: '#7ad07a', sw: 2, opacity: 0.8 }));
  // The dust balls (240, 310) and (700, 310).
  for (const [x, y, seed] of [[260, 322, 3], [720, 322, 7]] as Array<[number, number, number]>) {
    s.push(path(puff(x, y, 18, 10, 8, seed, 0.35), { fill: p.dust, stroke: lit ? '#7a7068' : '#3a404c', sw: 1.2 }));
    s.push(path(`M${x - 10} ${y - 2}l-6 -4M${x + 8} ${y - 6}l5 -5M${x + 12} ${y + 4}l6 2`, { stroke: lit ? '#8a8078' : '#3a404c', sw: 1 }));
  }
  // The red slipper (230, 350, 100, 55), fluffy.
  s.push(castShadow(p, lit, 280, 402, 50));
  s.push(inked('M236 392q-6 -22 14 -34q22 -10 52 -4q26 6 26 26q0 16 -20 18l-56 2q-14 0 -16 -8z', p.slipper, 2.4));
  s.push(path(puff(262, 368, 22, 12, 9, 17, 0.32), { fill: p.slipperFluff, stroke: INK, sw: 1.4 }));
  s.push(path('M256 392q30 4 64 -6', { stroke: lit ? '#a5231b' : '#454a56', sw: 3, opacity: 0.7 }));
  // The blue felt tip (690, 352, 80, 16), without its cap.
  s.push(castShadow(p, lit, 730, 366, 40));
  s.push(inked('M694 358l64 -4l8 4l-8 4l-64 4z', p.pen, 1.6));
  s.push(inked('M758 354l8 4l-8 4z', lit ? '#1a3a8a' : '#3a404c', 1));
  s.push(line([700, 361], [740, 359], lit ? '#9cc4f2' : '#5c6474', 1.4, 0.7));
  return s.join('');
}

/** The whole backdrop under the bed. */
export function underBack(lit: boolean): string {
  const p = pal(lit);
  return [ceiling(p), wall(p, lit), mouseHole(p, lit), floor(p), lostThings(p, lit)].join('');
}

// ---- small layers -----------------------------------------------------------------------

/** Bob, the blue teddy, slumped against the wall (an occluder: his arm hides
 *  tiny Grandpa's feet on the matchbox). */
export const BOB_BOX = { x: 548, y: 200, w: 156, h: 150 };
export function bob(lit: boolean): string {
  const p = pal(lit);
  const s: string[] = [];
  s.push(castShadow(p, lit, 600, 344, 60));
  // Legs, stuck out towards us.
  s.push(inked(blob([[566, 312], [590, 308], [598, 334], [586, 346], [562, 344], [556, 326]]), p.teddy, 2.4));
  s.push(ellipse(574, 336, 9, 7, { fill: p.teddyMuzzle, stroke: INK, sw: 1.2 }));
  // Body.
  s.push(inked(blob([[566, 254], [600, 244], [628, 258], [634, 296], [624, 326], [590, 332], [562, 322], [556, 288]]), p.teddy, 2.6));
  s.push(ellipse(594, 296, 18, 22, { fill: p.teddyMuzzle, opacity: 0.8 }));
  // Head, leaning to the left; one ear chewed.
  s.push(inked(blob([[566, 222], [588, 210], [612, 214], [624, 236], [614, 258], [586, 262], [566, 250]]), p.teddy, 2.6));
  s.push(inked('M566 222q-12 -4 -10 -14q4 -8 14 -4q4 4 2 12z', p.teddy, 2));
  s.push(inked('M612 214q8 -10 14 -6q4 6 -2 12l-3 -2l-2 3z', p.teddy, 2));
  s.push(ellipse(594, 244, 11, 8, { fill: p.teddyMuzzle, stroke: INK, sw: 1.4 }));
  s.push(path('M590 240q4 3 8 0M594 243v4', { stroke: INK, sw: 1.6 }));
  s.push(circle(582, 232, 3.4, { fill: INK }));
  // The button eye.
  s.push(circle(606, 231, 5, { fill: lit ? '#d8a040' : '#5a5e68', stroke: INK, sw: 1.4 }));
  s.push(path('M604 229l4 4M608 229l-4 4', { stroke: INK, sw: 1 }));
  // Left arm in his lap; the right arm flopped on the floor towards the matchbox.
  s.push(inked(blob([[566, 270], [582, 290], [586, 306], [574, 310], [560, 296]]), p.teddyShade, 2));
  s.push(inked(blob([[620, 290], [646, 314], [672, 322], [692, 326], [694, 338], [670, 340], [640, 334], [618, 316]]), p.teddy, 2.4));
  s.push(path('M630 300q12 12 30 22', { stroke: p.teddyShade, sw: 3, opacity: 0.8 }));
  return box(BOB_BOX.x, BOB_BOX.y, s.join(''));
}

/** Kit's phone on the floor (270, 405, 60, 20); `glow`: its screen lit (S9). */
export const PHONE4_BOX = { x: 262, y: 396, w: 76, h: 36 };
export function phone4(lit: boolean): string {
  const p = pal(lit);
  const s: string[] = [];
  s.push(castShadow(p, lit, 300, 424, 28));
  s.push(inked('M274 410l48 -4q6 0 6 5l1 10q0 5 -6 5l-48 4q-5 0 -5 -5l-1 -10q0 -5 5 -5z', p.phone, 2));
  s.push(path('M280 413l38 -3l1 9l-38 3z', { fill: lit ? '#3a4458' : '#262a34' }));
  s.push(path('M284 414l10 -1', { stroke: '#ffffff', sw: 1.2, opacity: 0.25 }));
  return box(PHONE4_BOX.x, PHONE4_BOX.y, s.join(''));
}
export function phoneGlow4(): string {
  const s: string[] = [];
  s.push(defs(radial('ubPhoneGlow', 300, 416, 40, [[0, '#bfe6ff', 0.75], [0.5, '#7fc4ff', 0.3], [1, '#7fc4ff', 0]], 22)));
  s.push(ellipse(300, 416, 38, 20, { fill: 'url(#ubPhoneGlow)' }));
  s.push(path('M280 413l38 -3l1 9l-38 3z', { fill: '#cfeeff' }));
  s.push(path('M262 404q-4 8 0 16M256 400q-6 12 0 24M338 404q4 8 0 16M344 400q6 12 0 24', { stroke: '#cfeeff', sw: 2 }));
  return box(PHONE4_BOX.x, PHONE4_BOX.y, s.join(''));
}

/** The yellow Lego brick: across the walk line (400, 396, 40, 26), or pushed to the front (`away`). */
export const LEGO_BOX = { x: 270, y: 386, w: 180, h: 64 };
export const LEGO_AT = { x: 400, y: 396 };
export const LEGO_AWAY = { x: 344, y: 422 };
export function lego(lit: boolean, away: boolean): string {
  const p = pal(lit);
  const { x, y } = away ? LEGO_AWAY : LEGO_AT;
  const s: string[] = [];
  s.push(castShadow(p, lit, x + 20, y + 24, 22));
  s.push(inked(`M${x + 2} ${y + 8}h36v16h-36z`, p.lego, 1.8));
  s.push(inked(`M${x + 2} ${y + 8}l6 -6h36l-6 6z`, p.legoShade, 1.4));
  s.push(inked(`M${x + 38} ${y + 8}l6 -6v16l-6 6z`, p.legoShade, 1.4));
  for (const dx of [10, 22, 34]) s.push(ellipse(x + dx, y + 5, 4, 2.2, { fill: p.lego, stroke: INK, sw: 1 }));
  return box(LEGO_BOX.x, LEGO_BOX.y, s.join(''));
}

/** Mr Bellows' old peanut in its shell (600, 410, 30, 20). */
export const OLDPEANUT_BOX = { x: 596, y: 404, w: 40, h: 28 };
export function oldPeanut(lit: boolean): string {
  const p = pal(lit);
  const s: string[] = [];
  s.push(castShadow(p, lit, 615, 426, 16));
  s.push(inked('M602 418q0 -8 8 -8q6 0 8 4q2 -4 8 -4q8 0 8 8q0 8 -8 8q-6 0 -8 -4q-2 4 -8 4q-8 0 -8 -8z', p.shell, 1.6));
  s.push(path('M606 414l2 2M610 420l2 2M622 414l2 2M626 420l2 2', { stroke: lit ? '#a8783e' : '#4a4e58', sw: 1.2 }));
  return box(OLDPEANUT_BOX.x, OLDPEANUT_BOX.y, s.join(''));
}

/** The blue marble (745, 380, 30, 30), feet (760, 395): grey in the dark. */
export const MARBLE_BOX = { x: 742, y: 376, w: 36, h: 36 };
export function marble(lit: boolean, id = 'ubMarble'): string {
  const p = pal(lit);
  const s: string[] = [castShadow(p, lit, 760, 406, 14)];
  if (lit) {
    s.push(defs(radial(id, 754, 388, 16, [[0, '#bfe6ff'], [0.35, '#3d8fe0'], [0.8, '#1a4fa8'], [1, '#0e2f70']])));
    s.push(circle(760, 394, 12, { fill: `url(#${id})`, stroke: INK, sw: 1.6 }));
    s.push(path('M754 396q6 6 13 1', { stroke: '#7fc4ff', sw: 1.4, opacity: 0.8 }));
    s.push(ellipse(755, 389, 3.4, 2.2, { fill: '#ffffff', opacity: 0.95 }));
  } else {
    s.push(circle(760, 394, 12, { fill: '#5c6272', stroke: INK, sw: 1.6 }));
    s.push(ellipse(755, 389, 3, 2, { fill: '#8a90a0', opacity: 0.7 }));
  }
  return box(MARBLE_BOX.x, MARBLE_BOX.y, s.join(''));
}

/** S21 under the bed: the marble rolling into the hole (transient; light palette). */
export const MARBLEGO_BOX = { x: 0, y: 0, w: 24, h: 24 };
export function marbleGo(): string {
  return [
    defs(radial('ubMarbleGo', 9, 8, 14, [[0, '#bfe6ff'], [0.35, '#3d8fe0'], [0.8, '#1a4fa8'], [1, '#0e2f70']])),
    circle(12, 12, 10, { fill: 'url(#ubMarbleGo)', stroke: INK, sw: 1.4 }),
    ellipse(8, 8, 3, 2, { fill: '#ffffff', opacity: 0.95 }),
  ].join('');
}

/** S18 under the bed: dust puffing out of the mouse hole (transient). */
export const UBDUST_BOX = { x: 800, y: 196, w: 130, h: 110 };
export function holeDust(): string {
  const s: string[] = [];
  s.push(path(puff(865, 262, 54, 28, 10, 61, 0.35), { fill: '#d9cfc2', stroke: '#8a7f74', sw: 1.4, opacity: 0.9 }));
  s.push(path(puff(834, 232, 20, 12, 6, 62, 0.3), { fill: '#e6ddd1', stroke: '#8a7f74', sw: 1.1, opacity: 0.85 }));
  s.push(path(puff(900, 226, 18, 10, 6, 63, 0.3), { fill: '#e6ddd1', stroke: '#8a7f74', sw: 1.1, opacity: 0.85 }));
  for (const [x, y] of [[812, 214], [918, 206], [880, 204], [822, 290], [914, 286]] as Pt[]) s.push(circle(x, y, 2.6, { fill: '#cfc4b6', stroke: '#8a7f74', sw: 0.8 }));
  return box(UBDUST_BOX.x, UBDUST_BOX.y, s.join(''));
}

/** Grandpa humming behind the teddy while lost: two little notes (an ambient floats them). */
export const HUM_BOX = { x: 640, y: 236, w: 40, h: 40 };
export function hum(): string {
  return box(HUM_BOX.x, HUM_BOX.y, [
    path('M652 266v-20l12 -4v18', { stroke: '#fff4b0', sw: 2 }),
    ellipse(649, 267, 4, 3, { fill: '#fff4b0' }),
    ellipse(661, 261, 4, 3, { fill: '#fff4b0' }),
    path('M672 252v-12', { stroke: '#fff4b0', sw: 1.6 }),
    ellipse(670, 253, 3, 2.2, { fill: '#fff4b0' }),
  ].join(''));
}

// ---- Kit's eye ---------------------------------------------------------------------------

const SKIN = '#f6cba2';
const SKIN_SHADE = '#d99a72';
const HAIR = '#f08a2c';
const HAIR_DARK = '#c45f14';

/** Kit's giant eye at the front edge (x 0–190, y 220–450): the white, the brow, the nose tip, a strand of hair. */
export const KITEYE_BOX = { x: 0, y: 220, w: 190, h: 230 };
export const EYE = { cx: 92, cy: 330, rx: 42, ry: 30 };
export function kitEye(): string {
  const s: string[] = [];
  // Her face beyond the edge: cheek and brow, lit by the bedroom.
  s.push(defs(radial('ubFace', 60, 340, 190, [[0, SKIN], [0.7, SKIN], [1, SKIN_SHADE]])));
  s.push(inked('M0 236Q70 226 132 262Q176 300 170 362Q168 404 140 440L136 450H0Z', 'url(#ubFace)', 2.6));
  // The eyebrow.
  s.push(path('M44 286Q92 262 140 290', { stroke: HAIR_DARK, sw: 9 }));
  s.push(path('M50 284Q92 266 132 286', { stroke: HAIR, sw: 4 }));
  // The eye white and the lashes.
  s.push(inked(`M${EYE.cx - EYE.rx} ${EYE.cy}Q${EYE.cx} ${EYE.cy - EYE.ry * 1.7} ${EYE.cx + EYE.rx} ${EYE.cy}Q${EYE.cx} ${EYE.cy + EYE.ry * 1.5} ${EYE.cx - EYE.rx} ${EYE.cy}Z`, '#ffffff', 2.6));
  s.push(path(`M${EYE.cx - EYE.rx} ${EYE.cy}Q${EYE.cx} ${EYE.cy - EYE.ry * 1.7} ${EYE.cx + EYE.rx} ${EYE.cy}`, { stroke: INK, sw: 4 }));
  s.push(path('M58 312l-8 -8M76 302l-4 -10M98 298l1 -11M120 304l5 -9', { stroke: INK, sw: 2.4 }));
  // The tip of her nose, and freckles.
  s.push(inked('M58 412Q92 392 122 412Q128 432 112 450H66Q50 430 58 412Z', SKIN, 2.4));
  s.push(path('M76 430q6 6 10 0M98 430q6 6 10 0', { stroke: SKIN_SHADE, sw: 2.4 }));
  for (const [x, y] of [[140, 360], [150, 372], [132, 378], [30, 380], [44, 390]] as Pt[]) s.push(circle(x, y, 2.2, { fill: '#c26a36', opacity: 0.8 }));
  // A strand of orange hair across the planks.
  s.push(path('M150 252Q200 300 176 360Q160 410 188 448', { stroke: HAIR_DARK, sw: 7 }));
  s.push(path('M150 252Q198 300 174 360Q158 410 186 448', { stroke: HAIR, sw: 3.4 }));
  return box(KITEYE_BOX.x, KITEYE_BOX.y, s.join(''));
}

/** The pupil (moved by an ambient towards the active member). */
export const PUPIL_BOX = { x: EYE.cx - 16, y: EYE.cy - 16, w: 32, h: 32 };
export function kitPupil(): string {
  return box(PUPIL_BOX.x, PUPIL_BOX.y, [
    circle(EYE.cx, EYE.cy, 14, { fill: '#3a8a5a', stroke: INK, sw: 1.6 }),
    circle(EYE.cx, EYE.cy, 7, { fill: INK }),
    circle(EYE.cx - 5, EYE.cy - 5, 3, { fill: '#ffffff' }),
  ].join(''));
}

/** The eyelid, shut (a blink shows it for a moment). */
export const LID_BOX = { x: EYE.cx - EYE.rx - 4, y: EYE.cy - EYE.ry - 22, w: EYE.rx * 2 + 8, h: EYE.ry * 2 + 34 };
export function kitLid(): string {
  return box(LID_BOX.x, LID_BOX.y, [
    inked(`M${EYE.cx - EYE.rx - 2} ${EYE.cy}Q${EYE.cx} ${EYE.cy - EYE.ry * 1.8} ${EYE.cx + EYE.rx + 2} ${EYE.cy}Q${EYE.cx} ${EYE.cy + EYE.ry * 1.6} ${EYE.cx - EYE.rx - 2} ${EYE.cy}Z`, SKIN, 2),
    path(`M${EYE.cx - EYE.rx} ${EYE.cy + 2}Q${EYE.cx} ${EYE.cy + 16} ${EYE.cx + EYE.rx} ${EYE.cy + 2}`, { stroke: INK, sw: 3.4 }),
    path(`M${EYE.cx - 26} ${EYE.cy + 12}l-4 8M${EYE.cx} ${EYE.cy + 15}v9M${EYE.cx + 26} ${EYE.cy + 12}l4 8`, { stroke: INK, sw: 2 }),
  ].join(''));
}

/** S9b: Kit's hand reaching in under the eye (transient; slides in from the left). */
export const KITHAND_BOX = { x: 0, y: 380, w: 300, h: 60 };
export function kitHand(): string {
  return box(KITHAND_BOX.x, KITHAND_BOX.y, [
    // Her blazer sleeve, the shirt cuff, the hand.
    inked('M0 396H178Q190 398 190 412Q190 426 178 428H0Z', '#2b3a67', 2.4),
    inked('M172 398h16q8 2 8 14q0 12 -8 14h-16z', '#f7f4ec', 2),
    inked('M194 400Q228 392 252 400Q276 404 280 412Q276 420 258 418Q262 426 244 428Q220 432 196 424Z', SKIN, 2.2),
    path('M258 418q-14 -2 -24 2M244 428q-10 -2 -18 0', { stroke: SKIN_SHADE, sw: 1.8 }),
  ].join(''));
}

// ---- tints over everything ---------------------------------------------------------------

/** Before the lamp: dark blue-grey over everything (the actors too), only the
 *  front strip lit by the bedroom; the corners near black, and a deep shadow
 *  in the gap behind the teddy, where tiny Grandpa sits (drawn in shadow,
 *  spec §6.5: Peanut has to find him by his words, not by his yellow hat). */
export function darkShade(): string {
  return [
    defs(
      radial('ubDark', 120, 470, 760, [[0, '#0b0e16', 0.06], [0.22, '#0b0e16', 0.24], [0.55, '#0b0e16', 0.5], [1, '#04060b', 0.74]], 520),
      radial('ubHide', 646, 300, 70, [[0, '#04060b', 0.78], [0.45, '#04060b', 0.66], [1, '#04060b', 0]], 84),
    ),
    rect(0, 0, UB.w, UB.h, { fill: 'url(#ubDark)' }),
    rect(0, 0, UB.w, UB.h, { fill: '#2a3a5a', opacity: 0.12 }),
    ellipse(646, 300, 70, 84, { fill: 'url(#ubHide)' }),
    vignette('ubDarkVig', UB.w, UB.h, 0.55, '#020308'),
  ].join('');
}

/** After the lamp: Kit's elephant lamp lies outside the front left and
 *  shines in — a warm beam fanning out to the back wall, a hot pool on the
 *  planks, dust specks floating in it, and the far corners left in shadow. */
export function lampLight(): string {
  const r = rng(53);
  const motes: string[] = [];
  for (let k = 0; k < 26; k++) {
    // Specks inside the beam: along it (t) and across it (u).
    const t = 0.12 + r() * 0.8;
    const u = r() * 2 - 1;
    const x = 70 + t * 820 + u * 30;
    const y = 450 - t * 230 + u * (40 + t * 120);
    const big = r() < 0.25;
    motes.push(circle(n1(x), n1(y), big ? 2.2 : 1.3, { fill: '#fff6d8', opacity: n1(0.35 + r() * 0.4) }));
  }
  return [
    defs(
      linear('ubBeam', 60, 450, 900, 200, [[0, '#ffe7a8', 0.5], [0.35, '#ffd98a', 0.27], [0.75, '#ffcf70', 0.09], [1, '#ffcf70', 0]]),
      radial('ubPool', 250, 410, 280, [[0, '#fff0c0', 0.4], [0.5, '#ffdf98', 0.16], [1, '#ffd890', 0]], 70),
      radial('ubSource', 40, 460, 190, [[0, '#fff6d8', 0.55], [0.5, '#ffe7a8', 0.2], [1, '#ffe7a8', 0]], 150),
      radial('ubFar', 120, 470, 900, [[0, '#140a10', 0], [0.55, '#140a10', 0.04], [0.85, '#140a10', 0.22], [1, '#0c0608', 0.45]], 560),
    ),
    '<defs><filter id="ubSoft" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="18"/></filter></defs>',
    rect(0, 0, UB.w, UB.h, { fill: 'url(#ubFar)' }),
    // The beam: from the lamp's shade at the front left, wide over the planks and up the wall.
    `<g filter="url(#ubSoft)">${path('M-20 396L120 470L980 470L980 140L560 112Z', { fill: 'url(#ubBeam)' })}</g>`,
    ellipse(250, 410, 280, 70, { fill: 'url(#ubPool)' }),
    ellipse(40, 460, 190, 150, { fill: 'url(#ubSource)' }),
    motes.join(''),
    vignette('ubVig', UB.w, UB.h, 0.4, '#140a10'),
  ].join('');
}

/** Paper grain over the backdrop and the things on the floor (BEHIND, last). */
export function grainArt(): string {
  return defs(grainDefs(83)) + grainOverlay(UB.w, UB.h, 0.26, 0.18);
}
