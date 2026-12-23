import type { SvgImageAsset } from '../../engine/types';
import {
  INK,
  blob,
  circle,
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
  radial,
  rect,
  rng,
  text,
  vignette,
  wobble,
  type Pt,
} from '../../game/art/toon';
import { PHOTO_FOLD_X, PHOTO_H, PHOTO_W, photoClose } from './bandphoto';
import { MOUSE_ACTOR } from './cast/mouse';

/**
 * Grandpa's old attic at 21 Crumpet Street (chapter 2), wider than a screen:
 * a long room under the roof, seen from the front. The back of the room is
 * the underside of the roof — warm pine boards, rafters, a purlin, the ridge
 * beam along the top — over a low knee wall; the floor's back edge is at
 * y 330. Left to right: the brick gable with the round window (London and,
 * far away, the canal with a grey dot: Peanut), the cuckoo clock and
 * Grandpa's telescope; the hatch in the floor with the leaning mirror and the
 * roof post with the old socket; the family boxes, the dead bulb and the
 * spider; the brick chimney with the drip bucket; then the eaves, where the
 * hip of the roof comes down: three white sheets, Biscuit the rocking horse,
 * the bald Christmas tree and the mouse town with its chalk football pitch.
 *
 * Everything that changes or moves is a small layer of its own (sheets,
 * trunk, tray, pram, the gold ball, the lights, the dark, the eyes, the
 * evening, the staging props). All functions draw in room coordinates
 * (1440×450) and return SVG markup; a layer's art is shifted to its own box
 * with `box()`. No randomness at run time: every scatter uses `rng(seed)`.
 */

export const AT = {
  w: 1440,
  h: 450,
  /** The floor's back edge (where the knee wall stands). */
  base: 330,
  /** The bottom of the ridge beam. */
  ridge: 26,
  /** The top of the knee wall. */
  knee: 284,
  /** The purlin (the long beam half-way up the roof). */
  purlin: { y: 132, h: 16 },
  /** The brick gable's right edge. */
  gable: 206,
  window: { cx: 120, cy: 130, r: 60, glass: 46 },
  cuckoo: { x: 32, y: 136 },
  post: { x0: 306, x1: 346 },
  socket: { x: 326, y: 227 },
  hole: { x0: 214, x1: 300, y0: 372, y1: 416 },
  bulb: { x: 560, y: 108 },
  chimney: { x0: 760, x1: 830, s0: 772, s1: 818, shoulder: 178 },
  /** Where the drop forms, and where it lands in the bucket. */
  drip: { x: 792, y: 160, to: 344 },
  bucket: { x: 792, top: 338, bottom: 370 },
  /** The hip rafter: the roof comes down towards the mouse corner. */
  hip: { x0: 960, y0: -10, x1: 1440, y1: 236 },
  horse: { x: 955, y: 330 },
  tree: { x: 1157, top: 106, base: 332 },
  ball: { x: 1158, y: 132, r: 8 },
  /** The SMALL-AGAIN tin on the trunk (the tray's middle). */
  tin: { x: 1060, y: 246 },
};

/** The hip line's y at x (the roof's underside right of x 960). */
export const hipY = (x: number) => AT.hip.y0 + ((AT.hip.y1 - AT.hip.y0) * (x - AT.hip.x0)) / (AT.hip.x1 - AT.hip.x0);

const n1 = (v: number) => Math.round(v * 10) / 10;

/** Wrap room-coordinate markup for a layer whose box starts at (x, y). */
const box = (x: number, y: number, body: string | string[]) => group(body, `translate(${-x} ${-y})`);

/** A layer's box: room coordinates. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const B = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

const HAND = "'Comic Sans MS', 'Chalkboard SE', 'Trebuchet MS', sans-serif";

/** Felt-tip lettering, squeezed into `width` when given. */
function marker(x: number, y: number, str: string, size: number, fill = '#2a2030', width?: number, rot = 0): string {
  const esc = str.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const fit = width ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : '';
  const tr = rot ? ` transform="rotate(${rot} ${x} ${y})"` : '';
  return `<text x="${x}" y="${y}" font-family="${HAND}" font-size="${size}" font-weight="700" fill="${fill}" text-anchor="middle"${fit}${tr}>${esc}</text>`;
}

/** Bold print lettering (stickers, signs, tins), squeezed into `width` when given. */
function print(x: number, y: number, str: string, size: number, fill: string, width?: number): string {
  const esc = str.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const fit = width ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text x="${x}" y="${y}" font-family="'Arial Black', 'Trebuchet MS', Verdana, sans-serif" font-size="${size}" font-weight="900" fill="${fill}" text-anchor="middle"${fit}>${esc}</text>`;
}

const shadow = (cx: number, cy: number, rx: number, ry = 4, o = 0.32) => ellipse(cx, cy, rx, ry, { fill: '#24100c', opacity: o });

// ---- palette ----------------------------------------------------------------------------

const BOARD = '#c08a52';
const BOARD_SEAM = '#7e5130';
const BEAM = '#8a5630';
const BEAM_LIGHT = '#b67844';
const BEAM_DARK = '#5e3620';
const KNEE = '#9a6438';
const BRICK = '#b8573c';
const FLOOR = '#b98250';
const FLOOR_LINE = '#6e4224';
const CARD = '#d9a865';
const CARD_SHADE = '#b5823f';
const CARD_LIGHT = '#efc888';
const TAPE = '#efe1b0';
const SHEET = '#f4f1ea';
const SHEET_SHADE = '#c8c3d4';
const GOLD = '#f2c43a';
const GOLD_SHADE = '#c08a18';
const GOLD_LIGHT = '#fff2a8';
const SKIN = '#f6cba2';
const KIT_HAIR = '#f08a2c';
const RED = '#d8352a';
const PEN = '#2a2030';

// ---- the roof ---------------------------------------------------------------------------

/** Rafter centres on the back slope (those right of the hip start at the hip line). */
const RAFTERS = [430, 652, 884, 1064, 1232, 1376];

/** The underside of the back roof slope: pine boards, bay by bay. */
function boards(): string {
  const s: string[] = [];
  const r = rng(11);
  const edges = [AT.gable, ...RAFTERS, AT.w];
  for (let b = 0; b < edges.length - 1; b++) {
    const x0 = edges[b];
    const x1 = edges[b + 1];
    for (let y = 0; y < AT.knee; y += 20) {
      const tone = r();
      const fill = tone < 0.3 ? '#b9824c' : tone < 0.7 ? BOARD : '#c9945a';
      s.push(rect(x0, y, x1 - x0, 20, { fill }));
      // The seam under each board, and the light catching its lower edge.
      s.push(line([x0, y + 19.5], [x1, y + 19.5], BOARD_SEAM, 1.5, 0.85));
      s.push(line([x0, y + 17.6], [x1, y + 17.6], '#e2b078', 1, 0.35));
      // Grain: a couple of long wavy strokes, a knot now and then.
      const gy = y + 6 + r() * 8;
      s.push(path(`M${x0 + 4} ${n1(gy)}q${n1((x1 - x0) / 4)} ${n1(-2 + r() * 4)} ${n1((x1 - x0) / 2)} 0t${n1((x1 - x0) / 2 - 8)} 0`, { stroke: '#a06c3c', sw: 0.8, opacity: 0.6 }));
      if (r() < 0.35) {
        const kx = x0 + 20 + r() * (x1 - x0 - 40);
        s.push(ellipse(kx, y + 10, 4 + r() * 2, 2.2, { fill: '#8e5a30', stroke: '#6a4020', sw: 0.8, opacity: 0.85 }));
        s.push(path(`M${n1(kx - 12)} ${y + 8}q12 -5 24 0M${n1(kx - 12)} ${y + 12.5}q12 5 24 0`, { stroke: '#a06c3c', sw: 0.7, opacity: 0.6 }));
      }
      // Board ends meet in some bays (a butt joint, staggered).
      if (r() < 0.25 && x1 - x0 > 80) {
        const jx = n1(x0 + 30 + r() * (x1 - x0 - 60));
        s.push(line([jx, y + 1], [jx, y + 19], BOARD_SEAM, 1.2, 0.8));
      }
    }
  }
  return s.join('');
}

/** The hip of the roof (top right): darker boards running along the hip. */
function hipSlope(): string {
  const { x0, y0, x1, y1 } = AT.hip;
  const area: Pt[] = [[x0, y0], [x1, y1], [x1, -20], [x0, -20]];
  const s: string[] = [];
  s.push(defs(`<clipPath id="atHipClip"><path d="${poly(area)}"/></clipPath>`));
  const inner: string[] = [path(poly(area), { fill: '#9c6a3e' })];
  const r = rng(12);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const nx = dy / len;
  const ny = -dx / len;
  for (let k = 0; k < 16; k++) {
    const o = 6 + k * 19;
    const a: Pt = [x0 + nx * o - 60, y0 + ny * o - (60 * dy) / dx];
    const b: Pt = [x1 + nx * o + 60, y1 + ny * o + (60 * dy) / dx];
    inner.push(line(a, b, BOARD_SEAM, 1.5, 0.8));
    inner.push(line([a[0], a[1] - 2], [b[0], b[1] - 2], '#c8945e', 1, 0.3 + r() * 0.2));
  }
  // The hip is in shadow (the window's light does not reach it).
  inner.push(path(poly(area), { fill: '#2a1020', opacity: 0.28 }));
  s.push(group(inner, undefined, 'clip-path="url(#atHipClip)"'));
  return s.join('');
}

/** A beam with a lit left face and a shaded right one, inked. */
function beamV(x0: number, x1: number, top: number, bottom: number, seed: number, topY1 = top): string {
  const s: string[] = [];
  s.push(inked(poly([[x0, top], [x1, topY1], [x1, bottom], [x0, bottom]]), BEAM, 2.2));
  s.push(path(poly([[x0 + 2, top + 2], [x0 + 6, top + 2], [x0 + 6, bottom - 2], [x0 + 2, bottom - 2]]), { fill: BEAM_LIGHT, opacity: 0.8 }));
  s.push(path(poly([[x1 - 6, topY1 + 2], [x1 - 1.5, topY1 + 2], [x1 - 1.5, bottom - 2], [x1 - 6, bottom - 2]]), { fill: BEAM_DARK, opacity: 0.55 }));
  const r = rng(seed);
  for (let k = 0; k < 3; k++) {
    const gx = x0 + 7 + r() * (x1 - x0 - 14);
    s.push(path(`M${n1(gx)} ${Math.max(top, topY1) + 6}q${n1(-2 + r() * 4)} ${n1((bottom - top) / 3)} 0 ${n1((bottom - top) * 0.6)}t0 ${n1((bottom - top) * 0.3)}`, { stroke: '#6e4024', sw: 0.8, opacity: 0.55 }));
  }
  return s.join('');
}

/** Rafters, the corner post at the gable, the purlin and the hip rafter. */
function frame(): string {
  const s: string[] = [];
  RAFTERS.forEach((x, k) => {
    const top = x > AT.hip.x0 ? hipY(x - 10) : AT.ridge - 2;
    const top1 = x > AT.hip.x0 ? hipY(x + 10) : AT.ridge - 2;
    s.push(beamV(x - 10, x + 10, n1(top), AT.knee, 40 + k, n1(top1)));
  });
  // The corner post where the gable meets the roof.
  s.push(beamV(AT.gable - 8, AT.gable + 8, 0, AT.base, 33));
  // The purlin, either side of the chimney, up to the hip rafter.
  const { y, h } = AT.purlin;
  const purlinX1 = AT.hip.x0 + ((y - AT.hip.y0) * (AT.hip.x1 - AT.hip.x0)) / (AT.hip.y1 - AT.hip.y0);
  for (const [x0, x1] of [[AT.gable + 8, AT.chimney.s0], [AT.chimney.s1, purlinX1]]) {
    s.push(inked(`M${x0} ${y}H${n1(x1)}V${y + h}H${x0}Z`, BEAM, 2.2));
    s.push(rect(x0 + 2, y + 2, n1(x1 - x0 - 4), 3, { fill: BEAM_LIGHT, opacity: 0.75 }));
    s.push(rect(x0 + 2, y + h - 4, n1(x1 - x0 - 4), 3, { fill: BEAM_DARK, opacity: 0.5 }));
    // Its shadow on the boards under it.
    s.push(rect(x0, y + h + 1, n1(x1 - x0), 7, { fill: '#3a1a10', opacity: 0.16 }));
  }
  // Iron straps where the rafters cross the purlin.
  for (const x of RAFTERS.filter((rx) => rx < purlinX1 - 10)) {
    s.push(rect(x - 11, y + 4, 22, 7, { fill: '#4a4048', stroke: INK, sw: 1 }));
    s.push(circle(x - 6, y + 7.5, 1.3, { fill: '#a8a0a8' }) + circle(x + 6, y + 7.5, 1.3, { fill: '#a8a0a8' }));
  }
  // The hip rafter: a thick diagonal beam down to the mouse corner.
  const { x0, y0, x1, y1 } = AT.hip;
  s.push(inked(poly([[x0 - 14, y0 - 4], [x1 + 4, y1 - 12], [x1 + 4, y1 + 10], [x0 - 14, y0 + 16]]), BEAM, 2.4));
  s.push(path(`M${x0 - 10} ${y0 + 1}L${x1} ${y1 - 7}`, { stroke: BEAM_LIGHT, sw: 3, opacity: 0.7 }));
  s.push(path(`M${x0 - 10} ${y0 + 13}L${x1} ${y1 + 6}`, { stroke: BEAM_DARK, sw: 3, opacity: 0.5 }));
  return s.join('');
}

/** The ridge beam along the top, with its shadow and a few nails. */
function ridge(): string {
  const s: string[] = [];
  const x1 = AT.hip.x0 + 12;
  s.push(rect(AT.gable - 10, AT.ridge, x1 - AT.gable + 10, 12, { fill: '#2a1010', opacity: 0.22 }));
  s.push(inked(`M${AT.gable - 10} -4H${x1}V${AT.ridge}H${AT.gable - 10}Z`, BEAM, 2.4));
  s.push(rect(AT.gable - 6, 2, x1 - AT.gable, 4, { fill: BEAM_LIGHT, opacity: 0.7 }));
  s.push(rect(AT.gable - 6, AT.ridge - 6, x1 - AT.gable, 4, { fill: BEAM_DARK, opacity: 0.5 }));
  const r = rng(14);
  for (let x = AT.gable + 30; x < x1 - 20; x += 70 + r() * 60) {
    s.push(path(`M${n1(x)} 10q30 ${n1(-2 + r() * 4)} 60 0`, { stroke: '#6e4024', sw: 0.9, opacity: 0.6 }));
  }
  return s.join('');
}

/** The knee wall under the roof's foot: dark vertical boards, a plate on top. */
function kneeWall(): string {
  const s: string[] = [];
  const r = rng(15);
  s.push(rect(AT.gable, AT.knee, AT.w - AT.gable, AT.base - AT.knee, { fill: KNEE }));
  for (let x = AT.gable + 4; x < AT.w; x += 15 + Math.floor(r() * 6)) {
    s.push(line([x, AT.knee + 6], [x, AT.base], '#6e4426', 1.3, 0.85));
    s.push(line([x + 2, AT.knee + 6], [x + 2, AT.base], '#b47a46', 0.8, 0.45));
  }
  s.push(inked(`M${AT.gable} ${AT.knee - 4}H${AT.w + 4}V${AT.knee + 6}H${AT.gable}Z`, BEAM, 2));
  s.push(rect(AT.gable + 2, AT.knee - 2, AT.w - AT.gable, 2.5, { fill: BEAM_LIGHT, opacity: 0.7 }));
  // Darker low down, where the floor meets it.
  s.push(rect(AT.gable, AT.base - 22, AT.w - AT.gable, 22, { fill: 'url(#atKneeShade)' }));
  return s.join('');
}

// ---- the gable --------------------------------------------------------------------------

/** The brick gable: the window's light on it, a few odd bricks, an arch. */
function gable(): string {
  const s: string[] = [];
  s.push(rect(-4, -4, AT.gable + 4, AT.base + 4, { fill: 'url(#atBrick)' }));
  // Odd bricks: some darker, some paler, one missing a corner.
  const r = rng(21);
  for (let k = 0; k < 46; k++) {
    const row = Math.floor(r() * 21);
    const col = Math.floor(r() * 6);
    const bx = col * 40 + (row % 2 ? 20 : 0) + 1;
    const by = row * 16 + 1;
    const c = r() < 0.5 ? '#9c4430' : '#cf7656';
    s.push(rect(bx, by, 37, 6.6, { fill: c, opacity: 0.55 }, 1));
  }
  s.push(glow('atGableLight', AT.window.cx + 10, AT.window.cy + 30, 190, '#ffd89a', 0.55, 200));
  s.push(rect(-4, -4, AT.gable + 4, AT.base + 4, { fill: 'url(#atGableShade)' }));
  return s.join('');
}

/** The view through the round window: London, and the canal far away. */
function windowView(evening: boolean): string {
  const { cx, cy, glass } = AT.window;
  const s: string[] = [];
  if (evening) {
    s.push(circle(cx, cy, glass + 1, { fill: 'url(#atNightSky)' }));
    const r = rng(23);
    for (let k = 0; k < 16; k++) s.push(circle(cx - 40 + r() * 80, cy - 44 + r() * 46, 0.6 + r() * 0.9, { fill: '#fff8d8', opacity: 0.7 + r() * 0.3 }));
    // The moon, round and friendly.
    s.push(circle(cx + 18, cy - 20, 11, { fill: '#fff4c4', stroke: '#e8d48a', sw: 1 }));
    s.push(circle(cx + 14, cy - 23, 2.4, { fill: '#ecdca0' }) + circle(cx + 22, cy - 15, 1.7, { fill: '#ecdca0' }));
    s.push(circle(cx + 18, cy - 20, 18, { fill: '#fff4c4', opacity: 0.18 }));
  } else {
    s.push(circle(cx, cy, glass + 1, { fill: 'url(#atDaySky)' }));
    s.push(circle(cx - 24, cy - 26, 20, { fill: '#fffbe0', opacity: 0.55 }));
    s.push(inked(puff(cx + 14, cy - 22, 16, 6, 6, 4), '#ffffff', 1));
    s.push(path(puff(cx - 22, cy - 8, 10, 4, 5, 5), { fill: '#ffffff', opacity: 0.85 }));
  }
  // Far roofs and towers, then nearer roofs with chimney pots.
  const far = evening ? '#2c3460' : '#8ea6c4';
  const near = evening ? '#1c2040' : '#6a7a96';
  const roofs = evening ? '#262a4a' : '#9c5a4a';
  s.push(path(`M${cx - 50} ${cy + 16}h14v-8h6v-12h4v12h8v-6q6 -14 12 0v6h10v-20l3 -6l3 6v20h8v-4h10v-6h8v10h14v40h-100z`, { fill: far }));
  // A dome (St Paul's, a bit squashed) and a clock tower.
  s.push(path(`M${cx - 30} ${cy + 4}q0 -12 10 -12q10 0 10 12z`, { fill: far }) + rect(cx - 21, cy - 12, 2, 5, { fill: far }));
  s.push(path(`M${cx + 30} ${cy + 8}v-22l3 -5l3 5v22z`, { fill: far }));
  if (!evening) s.push(circle(cx + 33, cy - 8, 1.6, { fill: '#f4f0d8' }));
  // The canal, far away below the skyline: a clear blue band between a sunlit
  // far bank and a green towpath, with glints.
  const bankTop = `M${cx - 50} ${cy + 15}q26 -3 50 0t50 -1`;
  s.push(path(`${bankTop}v10q-26 3 -50 0t-50 1z`, { fill: evening ? '#4a5a3a' : '#7a9a52' }));
  s.push(path(`${bankTop}v7q-26 3 -50 0t-50 1z`, { fill: evening ? '#22346a' : '#3a78b4', stroke: evening ? '#121a3a' : '#24507e', sw: 0.9 }));
  s.push(path(bankTop, { stroke: evening ? '#6a7cb0' : '#dcf0fa', sw: 1.3 }));
  if (!evening) {
    s.push(path(`M${cx - 38} ${cy + 18.6}h7M${cx - 14} ${cy + 19}h5M${cx + 30} ${cy + 18.4}h6`, { stroke: '#cfe8f6', sw: 0.9, opacity: 0.9 }));
    // Peanut, giant in the lock, but far away: a grey elephant blob with a
    // dark outline, an ear and his trunk in the water, and a ripple.
    const px = cx + 12;
    const py = cy + 18;
    s.push(ellipse(px + 0.6, py + 3.4, 7, 1.3, { fill: 'none', stroke: '#e8f6ff', sw: 0.8, opacity: 0.9 }));
    s.push(path(`M${px - 4.4} ${py + 1.6}q-2.6 1 -2 3.6`, { stroke: INK, sw: 1.9 }));
    s.push(path(`M${px - 4.4} ${py + 1.6}q-2.6 1 -2 3.6`, { stroke: '#a4adb8', sw: 0.8 }));
    s.push(path(`M${px - 4} ${py + 3}q-0.6 -6 4.4 -6.6q5.6 0 6 6.6z`, { fill: '#a4adb8', stroke: INK, sw: 1.1 }));
    s.push(path(`M${px - 1.6} ${py - 1.8}q1.8 -1.2 2.8 0.4q0 2.6 -2 3q-1.4 -1 -0.8 -3.4z`, { fill: '#c8ced6', stroke: INK, sw: 0.6 }));
    s.push(circle(px - 2.4, py - 0.6, 0.5, { fill: INK }));
  } else {
    s.push(path(`M${cx + 10} ${cy + 19}h16M${cx + 14} ${cy + 21}h9`, { stroke: '#fff4c4', sw: 1, opacity: 0.6 }));
  }
  // The near roofs, lower down, with chimney pots.
  s.push(path(`M${cx - 50} ${cy + 42}l10 -8h18l6 -6h16l6 5h14l8 -7h12l8 7h12v30h-110z`, { fill: roofs }));
  s.push(path(`M${cx - 50} ${cy + 50}h110v20h-110z`, { fill: near }));
  for (const [px, py] of [[cx - 30, cy + 32], [cx + 28, cy + 31]] as Pt[]) {
    s.push(rect(px, py, 8, 10, { fill: evening ? '#1a1c34' : '#7a4a3a', stroke: INK, sw: 0.7 }));
    s.push(rect(px + 1, py - 4, 2.4, 4, { fill: evening ? '#1a1c34' : '#b86a4a' }) + rect(px + 4.6, py - 3, 2.4, 3, { fill: evening ? '#1a1c34' : '#b86a4a' }));
  }
  if (evening) {
    const r = rng(29);
    for (let k = 0; k < 14; k++) s.push(rect(cx - 46 + r() * 90, cy + 33 + r() * 20, 2.2, 2.6, { fill: '#ffd860', opacity: 0.85 }));
  }
  return s.join('');
}

/** The round window: a brick arch, the wooden frame, the cross bars, the sill. */
function roundWindow(view: string): string {
  const { cx, cy, r, glass } = AT.window;
  const s: string[] = [];
  // Wedge-shaped bricks round the opening.
  for (let k = 0; k < 20; k++) {
    const a0 = (k / 20) * Math.PI * 2;
    const a1 = ((k + 1) / 20) * Math.PI * 2 - 0.03;
    const p = (a: number, rr: number): Pt => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    s.push(inked(poly([p(a0, r + 1), p(a0, r + 12), p(a1, r + 12), p(a1, r + 1)]), k % 2 ? '#c4664a' : '#a84c36', 1.2));
  }
  s.push(defs(`<clipPath id="atGlass"><circle cx="${cx}" cy="${cy}" r="${glass}"/></clipPath>`));
  s.push(circle(cx, cy, r, { fill: '#7a4a2a', stroke: INK, sw: 2.6 }));
  s.push(circle(cx, cy, r - 4, { fill: 'none', stroke: '#b07a48', sw: 3 }));
  s.push(group(view, undefined, 'clip-path="url(#atGlass)"'));
  // Reflections on the old glass.
  s.push(group([path(`M${cx - 30} ${cy - 10}l22 -26M${cx - 22} ${cy - 2}l12 -14M${cx + 26} ${cy + 36}l14 -16`, { stroke: '#ffffff', sw: 3, opacity: 0.35 })], undefined, 'clip-path="url(#atGlass)"'));
  s.push(circle(cx, cy, glass, { fill: 'none', stroke: INK, sw: 2.2 }));
  // The cross bars.
  s.push(inked(`M${cx - 3} ${cy - glass}h6v${glass * 2}h-6z`, '#8a5630', 1.6));
  s.push(inked(`M${cx - glass} ${cy - 3}h${glass * 2}v6h${-glass * 2}z`, '#8a5630', 1.6));
  s.push(circle(cx, cy, 4.5, { fill: '#b07a48', stroke: INK, sw: 1.4 }));
  // The sill, with a dead fly and a little cobweb.
  s.push(inked(`M${cx - 52} ${cy + 58}h104l4 7h-112z`, '#a8703e', 2));
  s.push(path(`M${cx - 54} ${cy + 64.4}h108`, { stroke: '#6e4226', sw: 1.4 }));
  s.push(path(`M${cx + 30} ${cy + 57}l3 -2l3 2`, { stroke: INK, sw: 1 }));
  return s.join('');
}

/** The cuckoo clock: carved, with a little roof, its hands stopped at three. */
function cuckooClock(): string {
  const { x, y } = AT.cuckoo;
  const s: string[] = [];
  // Chains and pine-cone weights.
  for (const [wx, wy] of [[x - 7, 196], [x + 7, 186]] as Pt[]) {
    s.push(path(`M${wx} ${y + 26}V${wy - 10}`, { stroke: '#d8b050', sw: 1, extra: 'stroke-dasharray="1.6 1.2"' }));
    s.push(inked(`M${wx - 3.6} ${wy - 10}h7.2l-1 14q-2.6 4 -5.2 0z`, '#7a4a24', 1.2));
    s.push(path(`M${wx - 3} ${wy - 6}l6 2M${wx - 3} ${wy - 2}l6 2M${wx - 2.6} ${wy + 2}l5 1.6`, { stroke: '#4a2a14', sw: 0.8 }));
  }
  s.push(shadow(x + 3, y + 36, 18, 3, 0.25));
  // The house: body, carved leaves at the bottom, the roof with its eaves.
  s.push(inked(`M${x - 18} ${y - 18}h36v40h-36z`, '#8a5228', 2));
  s.push(rect(x - 16, y - 16, 5, 36, { fill: '#a86a36', opacity: 0.8 }));
  s.push(rect(x + 11, y - 16, 5, 36, { fill: '#5e3418', opacity: 0.55 }));
  s.push(inked(`M${x - 20} ${y + 22}q4 8 10 4q4 6 10 0q6 6 10 0q6 4 10 -4z`, '#7a4622', 1.6));
  s.push(inked(`M${x - 25} ${y - 16}L${x} ${y - 36}L${x + 25} ${y - 16}l-3 4L${x} ${y - 31}L${x - 22} ${y - 12}z`, '#6a3a1c', 2));
  s.push(path(`M${x - 18} ${y - 18}l-3 3M${x - 12} ${y - 23}l-3 3M${x - 6} ${y - 28}l-3 3M${x + 6} ${y - 28}l3 3M${x + 12} ${y - 23}l3 3M${x + 18} ${y - 18}l3 3`, { stroke: '#a86a36', sw: 1.4 }));
  // A carved bird on the roof top, and leaves.
  s.push(inked(`M${x - 4} ${y - 36}q4 -7 9 -3l3 -2l-1 4q-4 4 -11 1z`, '#7a4622', 1.2));
  s.push(inked(`M${x - 14} ${y + 26}q-6 6 -2 10q4 -2 2 -10zM${x + 14} ${y + 26}q6 6 2 10q-4 -2 -2 -10z`, '#6a8a3a', 1.2));
  // The little doors the bird lives behind (shut: it's asleep).
  s.push(inked(`M${x - 6} ${y - 14}h12v9h-12z`, '#5e3418', 1.4));
  s.push(path(`M${x} ${y - 14}v9`, { stroke: INK, sw: 1 }));
  s.push(circle(x - 1.6, y - 9.6, 0.8, { fill: '#e8c050' }) + circle(x + 1.6, y - 9.6, 0.8, { fill: '#e8c050' }));
  // The face at three o'clock.
  s.push(circle(x, y + 7, 10.5, { fill: '#f6ecd2', stroke: INK, sw: 1.6 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(circle(x + Math.sin(a) * 8, y + 7 - Math.cos(a) * 8, k % 3 ? 0.5 : 0.9, { fill: INK }));
  }
  s.push(line([x, y + 7], [x + 5.4, y + 7], INK, 1.8));
  s.push(line([x, y + 7], [x, y - 0.6], INK, 1.3));
  s.push(circle(x, y + 7, 1.2, { fill: '#c8902a' }));
  return s.join('');
}

/** Grandpa's brass telescope on its wooden tripod, pointing at the window. */
function telescope(): string {
  const s: string[] = [];
  s.push(shadow(122, 330, 30, 3.5));
  const hub: Pt = [122, 254];
  for (const [fx, fy, c] of [[124, 324, '#6e4226'], [96, 330, '#8a5630'], [148, 330, '#8a5630']] as Array<[number, number, string]>) {
    s.push(inked(poly([[hub[0] - 2.2, hub[1]], [hub[0] + 2.2, hub[1]], [fx + 2.4, fy], [fx - 2.4, fy]]), c, 1.6));
    s.push(line([hub[0] - 0.6, hub[1] + 6], [fx - 0.6, fy - 6], '#c08a52', 0.9, 0.7));
    s.push(rect(fx - 3, fy - 3, 6, 3, { fill: '#c8a040', stroke: INK, sw: 0.8 }));
  }
  s.push(inked(`M${hub[0] - 6} ${hub[1] - 3}h12v6h-12z`, '#c8a040', 1.4));
  // The tube: brass, with rings, the big end up towards the window.
  const tube: string[] = [];
  tube.push(inked('M-30 -8.5L28 -5.4L28 5.4L-30 8.5Z', 'url(#atBrass)', 1.8));
  tube.push(path('M-28 -6L26 -3.4', { stroke: GOLD_LIGHT, sw: 1.6, opacity: 0.8 }));
  for (const rx of [-22, -4, 16]) tube.push(inked(`M${rx} -8.6h4v17.2h-4z`, '#d8a83a', 1.2));
  tube.push(inked('M28 -4h12v8h-12z', '#c8a040', 1.4));
  tube.push(inked('M40 -3h5v6h-5z', '#4a3a2a', 1.2));
  tube.push(ellipse(-30, 0, 3, 8.5, { fill: '#2a3050', stroke: INK, sw: 1.4 }));
  tube.push(ellipse(-30.6, -2.6, 1, 2.6, { fill: '#a8c8f0', opacity: 0.8 }));
  s.push(group(tube, `translate(121 236) rotate(-38)`));
  s.push(inked(`M${hub[0] - 2} ${hub[1] - 4}l-1 -14h6l-1 14z`, '#c8a040', 1.2));
  return s.join('');
}

// ---- the floor --------------------------------------------------------------------------

/** Wide old floorboards running along the room, nearer ones wider. */
function floor(): string {
  const s: string[] = [];
  s.push(rect(0, AT.base, AT.w, AT.h - AT.base + 4, { fill: FLOOR }));
  const ys = [AT.base, 336, 343, 351, 360, 370, 381, 393, 406, 420, 435, 451];
  const r = rng(31);
  for (let i = 0; i < ys.length - 1; i++) {
    const y0 = ys[i];
    const y1 = ys[i + 1];
    const tone = r();
    if (tone < 0.35) s.push(rect(0, y0, AT.w, y1 - y0, { fill: '#a87242', opacity: 0.55 }));
    else if (tone > 0.75) s.push(rect(0, y0, AT.w, y1 - y0, { fill: '#cf9a62', opacity: 0.45 }));
    s.push(line([0, y1], [AT.w, y1], FLOOR_LINE, 1.6, 0.9));
    s.push(line([0, y1 - 1.6], [AT.w, y1 - 1.6], '#e2b07a', 1, 0.3));
    // Butt joints with two nails each, staggered.
    for (let x = r() * 160; x < AT.w; x += 140 + r() * 180) {
      s.push(line([n1(x), y0 + 1], [n1(x - (x - 720) * 0.04), y1 - 1], FLOOR_LINE, 1.3, 0.8));
      const h = y1 - y0;
      s.push(circle(x - 5, y0 + h * 0.35, 0.9 + h * 0.03, { fill: '#4a3030' }) + circle(x - 5, y0 + h * 0.7, 0.9 + h * 0.03, { fill: '#4a3030' }));
    }
    // Grain.
    for (let k = 0; k < 4; k++) {
      const gx = r() * AT.w;
      const gy = y0 + (y1 - y0) * (0.3 + r() * 0.4);
      s.push(path(`M${n1(gx)} ${n1(gy)}q40 ${n1(-1 + r() * 2)} 80 0t80 0`, { stroke: '#8e5a32', sw: 0.8, opacity: 0.45 }));
    }
  }
  // Dust in the corners and fluff along the knee wall.
  for (let k = 0; k < 18; k++) {
    const x = 220 + r() * 1200;
    s.push(path(puff(x, AT.base + 4 + r() * 6, 5 + r() * 6, 2, 5, 60 + k), { fill: '#d8c8b0', opacity: 0.35 }));
  }
  s.push(rect(0, AT.base, AT.w, 30, { fill: 'url(#atFloorBack)' }));
  return s.join('');
}

/** The hatch in the floor: the frame, the bedroom's warm light far below. */
function floorHatch(): string {
  const { x0, x1, y0, y1 } = AT.hole;
  const s: string[] = [];
  s.push(inked(`M${x0 - 6} ${y0 - 5}H${x1 + 6}V${y1 + 6}H${x0 - 6}Z`, '#a06a3a', 2.2));
  s.push(rect(x0 - 4, y0 - 3, x1 - x0 + 8, 2.4, { fill: '#d39a62', opacity: 0.8 }));
  s.push(path(`M${x0} ${y0}H${x1}V${y1}H${x0}Z`, { fill: 'url(#atHoleLight)', stroke: INK, sw: 2 }));
  // Down there: a corner of Kit's floor and her elephant carpet.
  s.push(defs(`<clipPath id="atHoleClip"><path d="M${x0} ${y0}H${x1}V${y1}H${x0}Z"/></clipPath>`));
  const down: string[] = [];
  for (let k = 0; k < 4; k++) down.push(line([x0, y0 + 20 + k * 6], [x1, y0 + 22 + k * 6], '#a86a32', 1, 0.6));
  down.push(ellipse(x1 - 10, y1 + 6, 34, 12, { fill: '#3a64b0', opacity: 0.75 }));
  down.push(ellipse(x1 - 10, y1 + 6, 28, 9, { fill: 'none', stroke: '#8ab0f0', sw: 1, opacity: 0.7 }));
  // The joist under the near edge: a dark band at the top of the hole.
  down.push(rect(x0, y0, x1 - x0, 10, { fill: '#2a160c', opacity: 0.85 }));
  // Rungs of the ladder going down.
  for (const ry of [y0 + 18, y0 + 32]) down.push(inked(`M${x0 + 16} ${ry}h${x1 - x0 - 32}v4h${-(x1 - x0 - 32)}z`, '#b07840', 1.2));
  s.push(group(down, undefined, 'clip-path="url(#atHoleClip)"'));
  s.push(glow('atHoleGlow', (x0 + x1) / 2, y0 - 10, 70, '#ffc870', 0.3, 30));
  return s.join('');
}

/** The ladder's top rails, sticking up out of the hatch (an occluder layer). */
export const RAILS_BOX = B(220, 342, 76, 50);
export function ladderRails(): string {
  const { x0, x1, y0 } = AT.hole;
  const s: string[] = [];
  for (const rx of [x0 + 12, x1 - 20]) {
    s.push(inked(`M${rx} ${y0 + 12}V${y0 - 22}q0 -5 4 -5q4 0 4 5V${y0 + 12}z`, '#b07840', 1.8));
    s.push(line([rx + 2, y0 - 22], [rx + 2, y0 + 8], '#e2b07a', 1.2, 0.8));
  }
  s.push(inked(`M${x0 + 18} ${y0 - 14}h${x1 - x0 - 36}v4h${-(x1 - x0 - 36)}z`, '#a06a36', 1.2));
  return box(RAILS_BOX.x, RAILS_BOX.y, s.join(''));
}

// ---- the hatch zone: mirror, post, socket ------------------------------------------------

/** The tall old mirror, leaning on the roof post: dusty, with one crack. */
function mirror(): string {
  const s: string[] = [];
  const outer: Pt[] = [[236, 322], [286, 324], [302, 196], [252, 192]];
  const inner: Pt[] = [[243, 315], [280, 317], [294, 203], [257, 199]];
  s.push(shadow(262, 323, 30, 3.5));
  s.push(path(poly([[286, 324], [302, 196], [306, 198], [292, 326]]), { fill: '#2a1408', opacity: 0.3 }));
  s.push(inked(wobble(outer, { seed: 5, wobble: 0.8 }), 'url(#atGilt)', 2.4));
  s.push(defs(`<clipPath id="atMirrorClip"><path d="${poly(inner)}"/></clipPath>`));
  const g: string[] = [path(poly(inner), { fill: 'url(#atMirrorGlass)' })];
  // The window's light, and the room, reflected faintly.
  g.push(ellipse(264, 222, 18, 26, { fill: '#fff6d8', opacity: 0.35 }));
  g.push(path('M244 300l50 -44v12l-50 44z', { fill: '#ffffff', opacity: 0.18 }));
  g.push(path('M250 268l44 -40v6l-44 40z', { fill: '#ffffff', opacity: 0.14 }));
  // Dust: soft grey smears, and a smiley somebody drew in it with a finger.
  const r = rng(51);
  for (let k = 0; k < 10; k++) g.push(ellipse(248 + r() * 44, 206 + r() * 106, 6 + r() * 8, 3 + r() * 4, { fill: '#d8d0c4', opacity: 0.3 }));
  g.push(circle(272, 282, 9, { fill: 'none', stroke: '#8a9aac', sw: 1.4, opacity: 0.6 }));
  g.push(circle(269, 279, 1, { fill: '#8a9aac', opacity: 0.7 }) + circle(275, 279, 1, { fill: '#8a9aac', opacity: 0.7 }));
  g.push(path('M268 285q4 3 8 0', { stroke: '#8a9aac', sw: 1.2, opacity: 0.7 }));
  // The crack.
  g.push(path('M262 202l6 18l-4 10l10 16l-2 12M268 220l10 -4M264 230l-8 6', { stroke: '#f8fbff', sw: 1.4, opacity: 0.9 }));
  g.push(path('M262 202l6 18l-4 10l10 16l-2 12', { stroke: '#3a4458', sw: 0.6, opacity: 0.6 }));
  s.push(group(g, undefined, 'clip-path="url(#atMirrorClip)"'));
  s.push(path(poly(inner), { fill: 'none', stroke: INK, sw: 1.4 }));
  // Gilt curls on the frame.
  s.push(path('M258 194q-6 -8 2 -10q6 2 0 8M296 198q8 -6 6 2', { fill: GOLD, stroke: INK, sw: 1.2 }));
  s.push(path('M247 304q-8 4 -5 9M282 318q6 4 8 -2', { stroke: GOLD_LIGHT, sw: 1.4 }));
  return s.join('');
}

/** The roof post (its brace to the purlin) and the old brown Bakelite socket. */
function post(): string {
  const { x0, x1 } = AT.post;
  const s: string[] = [];
  s.push(beamV(x0, x1, AT.ridge - 2, AT.base, 61));
  // The brace: from the post up to the purlin.
  s.push(inked(poly([[x1 - 1, 188], [x1 - 1, 204], [414, AT.purlin.y + AT.purlin.h], [396, AT.purlin.y + AT.purlin.h]]), BEAM, 2));
  s.push(path(`M${x1 + 2} 190L398 ${AT.purlin.y + AT.purlin.h + 1}`, { stroke: BEAM_LIGHT, sw: 2, opacity: 0.7 }));
  // An iron foot plate.
  s.push(inked(`M${x0 - 4} ${AT.base - 8}h${x1 - x0 + 8}v8h${-(x1 - x0 + 8)}z`, '#4a4048', 1.4));
  // The cloth-covered cable from the socket up the post into the roof.
  const { x, y } = AT.socket;
  s.push(path(`M${x + 6} ${y - 14}V${AT.ridge + 2}`, { stroke: '#5a3a24', sw: 3.2 }));
  s.push(path(`M${x + 6} ${y - 14}V${AT.ridge + 2}`, { stroke: '#8a6a4a', sw: 1.4, extra: 'stroke-dasharray="2 2.4"' }));
  for (let cy = y - 40; cy > AT.ridge + 10; cy -= 46) s.push(inked(`M${x + 2} ${cy}h8v3h-8z`, '#a8a0a8', 0.8));
  // The socket: round, brown, two holes and a screw.
  s.push(circle(x + 1.5, y + 2, 14, { fill: '#2a1408', opacity: 0.35 }));
  s.push(inked(`M${x - 14} ${y - 13}h28v26h-28z`, '#5a3420', 1.6));
  s.push(circle(x, y, 11.5, { fill: 'url(#atBakelite)', stroke: INK, sw: 1.8 }));
  s.push(path(`M${x - 7} ${y - 6}q4 -5 10 -4`, { stroke: '#c8905a', sw: 1.6, opacity: 0.8 }));
  s.push(circle(x - 4.2, y + 1, 2, { fill: '#1a0c08' }) + circle(x + 4.2, y + 1, 2, { fill: '#1a0c08' }));
  s.push(circle(x, y - 6.4, 1.6, { fill: '#c8b090', stroke: INK, sw: 0.6 }) + line([x - 1.2, y - 6.4], [x + 1.2, y - 6.4], INK, 0.6));
  return s.join('');
}

// ---- the family boxes -----------------------------------------------------------------------

interface BoxOpts {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  seed: number;
  /** How much of the top shows (px). */
  top?: number;
  flaps?: 'closed' | 'open';
  tint?: string;
}

/** A cardboard box seen from the front, its top a little from above. */
function cardBox(o: BoxOpts): string {
  const { x0, x1, y0, y1, seed } = o;
  const top = o.top ?? 7;
  const s: string[] = [];
  const front = wobble([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { seed, wobble: 0.9 });
  s.push(inked(front, o.tint ?? CARD, 2.2));
  // Cel shading: the right part of the front in shade, a lighter left edge.
  s.push(path(`M${x1 - (x1 - x0) * 0.22} ${y0 + 2}H${x1 - 1.5}V${y1 - 1.5}H${x1 - (x1 - x0) * 0.22}Z`, { fill: CARD_SHADE, opacity: 0.55 }));
  s.push(path(`M${x0 + 2} ${y0 + 3}V${y1 - 3}`, { stroke: CARD_LIGHT, sw: 2, opacity: 0.8 }));
  // Corrugation dents and scuffs.
  const r = rng(seed);
  for (let k = 0; k < 3; k++) {
    const sx = x0 + 6 + r() * (x1 - x0 - 12);
    const sy = y0 + 6 + r() * (y1 - y0 - 12);
    s.push(path(`M${n1(sx)} ${n1(sy)}l${n1(4 + r() * 6)} ${n1(-1 + r() * 2)}`, { stroke: '#a8783a', sw: 0.9, opacity: 0.7 }));
  }
  // The top: a thin lighter strip with the flaps' seam.
  if (top > 0) {
    s.push(inked(poly([[x0, y0], [x0 + 4, y0 - top], [x1 - 4, y0 - top], [x1, y0]]), CARD_LIGHT, 1.8));
    if (o.flaps !== 'open') s.push(line([(x0 + x1) / 2, y0 - top + 1], [(x0 + x1) / 2, y0 - 1], '#a8783a', 1.2));
  }
  return s.join('');
}

/** A strip of tape (cream, a little shiny). */
function tape(pts: Pt[], w = 7): string {
  return path(`M${pts.map((p) => `${n1(p[0])} ${n1(p[1])}`).join('L')}`, { stroke: TAPE, sw: w, opacity: 0.88 }) + path(`M${pts.map((p) => `${n1(p[0])} ${n1(p[1] - w * 0.25)}`).join('L')}`, { stroke: '#fffbe6', sw: 1.2, opacity: 0.7 });
}

/** Grandma's red club jacket ("No. 1") on a dressmaker's dummy. */
function dummy(): string {
  const s: string[] = [];
  const cx = 362;
  s.push(shadow(cx, 322, 22, 3.5));
  // The stand: three legs, a pole.
  s.push(path(`M${cx} 296L${cx - 16} 322M${cx} 296L${cx + 16} 322M${cx} 296L${cx + 2} 318`, { stroke: INK, sw: 4.4 }));
  s.push(path(`M${cx} 296L${cx - 16} 322M${cx} 296L${cx + 16} 322M${cx} 296L${cx + 2} 318`, { stroke: '#8a5630', sw: 2.4 }));
  s.push(inked(`M${cx - 2.4} 256h4.8v42h-4.8z`, '#8a5630', 1.4));
  // The form's neck and knob.
  s.push(inked(`M${cx - 6} 170q6 -4 12 0v14h-12z`, '#e8d8b8', 1.6));
  s.push(inked(`M${cx - 3} 164h6v6h-6z`, '#8a5630', 1.2));
  // The jacket: red, white stripes down the sleeves, a white collar.
  s.push(inked(`M${cx - 20} 186q-3 34 2 76h36q5 -42 2 -76q-10 -6 -20 -6q-10 0 -20 6z`, RED, 2.2));
  s.push(path(`M${cx + 8} 184q6 36 4 76h6q3 -40 0 -74z`, { fill: '#a32a22', opacity: 0.7 }));
  s.push(inked(`M${cx - 20} 186q-8 30 -6 62l6 1q0 -30 4 -56zM${cx + 20} 186q8 30 6 62l-6 1q0 -30 -4 -56z`, '#c82e26', 1.8));
  s.push(path(`M${cx - 24} 194q-5 26 -4 52M${cx + 24} 194q5 26 4 52`, { stroke: '#ffffff', sw: 2.2 }));
  s.push(inked(`M${cx - 9} 182l9 12l9 -12q-9 -4 -18 0z`, '#f4f0e8', 1.4));
  s.push(path(`M${cx} 194V260`, { stroke: '#e8c050', sw: 1.4, extra: 'stroke-dasharray="2 1.6"' }));
  // The badge: No. 1 in a white circle.
  s.push(circle(cx + 9, 214, 9.5, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
  s.push(text(cx + 9, 210, 'No.', { size: 5, fill: RED }));
  s.push(text(cx + 9, 220.5, '1', { size: 11, fill: RED }));
  // A tiny skate patch on the left sleeve.
  s.push(inked(`M${cx - 27} 228h8v5h-8z`, '#f2c230', 0.9) + circle(cx - 25, 235, 1.2, { fill: INK }) + circle(cx - 21, 235, 1.2, { fill: INK }));
  return s.join('');
}

/** All the boxes, the labels in big felt-tip letters (at least 14 px). */
function familyBoxes(): string {
  const s: string[] = [];
  s.push(shadow(424, 322, 46, 4) + shadow(518, 322, 46, 4) + shadow(604, 322, 44, 4) + shadow(698, 322, 52, 4));
  // MUM, with a heart; DAD on top, taped shut many, many times.
  s.push(cardBox({ x0: 384, x1: 462, y0: 252, y1: 322, seed: 71, top: 0 }));
  s.push(marker(423, 296, 'MUM', 26, PEN));
  s.push(path('M446 306q-4 -5 -7 -1q-3 4 7 9q10 -5 7 -9q-3 -4 -7 1z', { fill: '#e8404a', stroke: INK, sw: 1 }));
  s.push(cardBox({ x0: 384, x1: 472, y0: 192, y1: 252, seed: 72, top: 5, tint: '#d4a05c' }));
  s.push(tape([[384, 200], [472, 244]], 8) + tape([[386, 246], [470, 196]], 8) + tape([[428, 188], [428, 252]], 9) + tape([[384, 222], [472, 224]], 7));
  s.push(marker(428, 218, 'DAD', 20, PEN));
  s.push(marker(428, 240, "DON'T OPEN!", 14, '#c0201a', 80));
  // GRANDMA, with a skate doodle; PHOTOS on top.
  s.push(cardBox({ x0: 478, x1: 558, y0: 244, y1: 322, seed: 73, top: 0 }));
  s.push(marker(518, 284, 'GRANDMA', 16, PEN, 70));
  s.push(path('M504 302h18l3 -6h-6v-6h-12z', { fill: '#f28bb8', stroke: INK, sw: 1 }) + circle(507, 305, 2, { fill: INK }) + circle(519, 305, 2, { fill: INK }));
  s.push(cardBox({ x0: 484, x1: 552, y0: 196, y1: 244, seed: 74, top: 6 }));
  s.push(tape([[518, 190], [518, 212]], 7));
  s.push(marker(518, 230, 'PHOTOS', 16, PEN, 58));
  // KIT – BABY THINGS; OLD BOXES on top.
  s.push(cardBox({ x0: 566, x1: 642, y0: 262, y1: 322, seed: 75, top: 0, tint: '#e0b070' }));
  s.push(marker(604, 280, 'KIT –', 15, PEN));
  s.push(marker(604, 296, 'BABY', 15, PEN));
  s.push(marker(604, 313, 'THINGS', 15, PEN, 58));
  s.push(cardBox({ x0: 562, x1: 640, y0: 214, y1: 262, seed: 76, top: 6 }));
  s.push(marker(601, 236, 'OLD', 16, PEN));
  s.push(marker(601, 255, 'BOXES', 16, PEN, 58));
  // CHRISTMAS: flaps open, tinsel spilling out, a red bauble.
  s.push(cardBox({ x0: 650, x1: 746, y0: 232, y1: 322, seed: 77, top: 8, flaps: 'open' }));
  s.push(inked('M650 232l-14 -16l6 -4l14 14z', CARD_LIGHT, 1.6));
  s.push(inked('M746 232l12 -18l6 3l-12 19z', CARD, 1.6));
  s.push(inked(puff(678, 226, 14, 6, 6, 78), '#2f8a4a', 1.2));
  s.push(path('M672 224q2 -3 4 0q2 3 4 0M686 222q2 -3 4 0', { stroke: '#ffffff', sw: 1.2 }));
  const r = rng(79);
  for (let k = 0; k < 9; k++) {
    const x = 660 + k * 9 + r() * 4;
    const c = [GOLD, '#d8dce8', '#e8404a'][k % 3];
    s.push(path(`M${n1(x)} 230q${n1(-4 + r() * 8)} -10 ${n1(-2 + r() * 4)} -18q${n1(-3 + r() * 6)} 6 ${n1(-6 + r() * 12)} 14`, { stroke: c, sw: 2.2 }));
    s.push(circle(x + 1, 216 + r() * 8, 1.2, { fill: '#ffffff', opacity: 0.9 }));
  }
  s.push(path('M736 232q8 10 2 24q-4 8 4 16', { stroke: GOLD, sw: 2.4 }));
  s.push(path('M736 232q8 10 2 24q-4 8 4 16', { stroke: GOLD_LIGHT, sw: 0.8, extra: 'stroke-dasharray="1 3"' }));
  s.push(circle(714, 222, 8, { fill: '#e8404a', stroke: INK, sw: 1.6 }) + rect(711, 212, 6, 4, { fill: '#e8c050', stroke: INK, sw: 0.8 }) + circle(711, 219, 2.2, { fill: '#ffffff', opacity: 0.7 }));
  s.push(marker(698, 284, 'CHRISTMAS', 17, PEN, 84));
  s.push(path('M690 302l4 -9l4 9l-9 -5h10z', { fill: GOLD, stroke: INK, sw: 0.9 }));
  return s.join('');
}

/** The dead light bulb on its flex from the ridge, with a pull cord and a bead. */
function bulb(): string {
  const { x, y } = AT.bulb;
  const s: string[] = [];
  s.push(path(`M${x} ${AT.ridge}q-3 28 0 ${y - AT.ridge - 22}`, { stroke: INK, sw: 2.2 }));
  s.push(inked(`M${x - 6} ${y - 24}h12v10h-12z`, '#3a2a24', 1.4));
  s.push(rect(x - 4.5, y - 22, 2.4, 6, { fill: '#7a6a64' }));
  s.push(inked(`M${x - 6} ${y - 14}q-8 8 -6 16q2 8 12 8q10 0 12 -8q2 -8 -6 -16z`, '#ece8dc', 1.8));
  s.push(path(`M${x - 4} ${y - 4}l2 -4l2 4M${x + 4} ${y - 2}l-1 -3`, { stroke: '#6a5a50', sw: 0.9 }));
  s.push(path(`M${x - 5} ${y - 8}q-3 6 0 10`, { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  s.push(path(`M${x - 4} ${y + 8}q4 2 8 0`, { stroke: '#b8b0a4', sw: 1.2 }));
  // The pull cord and its wooden bead.
  s.push(path(`M${x + 6} ${y - 18}q3 30 0 ${170 - y + 10}`, { stroke: '#e8dcc0', sw: 1.2 }));
  s.push(inked(`M${x + 6} ${162}q5 0 5 5q0 6 -5 6q-5 0 -5 -6q0 -5 5 -5z`, '#b0703a', 1.2));
  return s.join('');
}

/** The spider in her web in the roof corner: big round eyes, a smile. */
function spider(): string {
  const s: string[] = [];
  const c: Pt = [642, AT.ridge];
  const ends: Pt[] = [[590, 27], [594, 42], [604, 58], [622, 66], [641, 66]];
  for (const e of ends) s.push(line(c, e, '#f6f2ff', 0.8, 0.7));
  for (const f of [0.3, 0.5, 0.7, 0.9]) {
    const pts = ends.map((e): Pt => [c[0] + (e[0] - c[0]) * f, c[1] + (e[1] - c[1]) * f]);
    s.push(path(`M${pts.map((p) => `${n1(p[0])} ${n1(p[1])}`).join('L')}`, { stroke: '#f6f2ff', sw: 0.7, opacity: 0.65 }));
  }
  const [sx, sy] = [612, 48];
  s.push(line([sx, AT.ridge], [sx, sy - 8], '#f6f2ff', 0.8, 0.8));
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const ly = sy - 3 + k * 3.4;
      s.push(path(`M${sx} ${n1(ly)}q${side * 8} ${-5 + k * 2} ${side * 12} ${2 + k * 3}`, { stroke: INK, sw: 1.4 }));
    }
  }
  s.push(circle(sx, sy + 4, 7.4, { fill: '#4a3460', stroke: INK, sw: 1.4 }));
  s.push(path(`M${sx - 3} ${sy + 3}q3 4 6 0`, { stroke: '#8a6ab0', sw: 1.4 }));
  s.push(circle(sx, sy - 4.4, 5.6, { fill: '#5a4074', stroke: INK, sw: 1.4 }));
  for (const ex of [sx - 2.6, sx + 2.6]) {
    s.push(circle(ex, sy - 5.6, 2.6, { fill: '#ffffff', stroke: INK, sw: 0.7 }));
    s.push(circle(ex + 0.4, sy - 5.2, 1.3, { fill: INK }));
    s.push(circle(ex - 0.2, sy - 6.2, 0.5, { fill: '#ffffff' }));
  }
  s.push(path(`M${sx - 2} ${sy - 1.6}q2 1.6 4 0`, { stroke: '#ffd0e0', sw: 0.9 }));
  return s.join('');
}

// ---- the chimney ------------------------------------------------------------------------

/** The brick chimney breast and stack, its damp spot, the soot door, the bucket. */
function chimney(): string {
  const { x0, x1, s0, s1, shoulder } = AT.chimney;
  const s: string[] = [];
  s.push(rect(x1, AT.knee - 40, 16, AT.base - AT.knee + 40, { fill: '#2a1010', opacity: 0.18 }));
  s.push(inked(`M${s0} -4H${s1}V${shoulder}H${s0}Z`, 'url(#atBrickWarm)', 2.2));
  s.push(inked(`M${x0} ${shoulder + 8}L${s0} ${shoulder - 2}H${s1}L${x1} ${shoulder + 8}V${AT.base}H${x0}Z`, 'url(#atBrickWarm)', 2.2));
  // The lead flashing where it goes through the roof, and the shoulder's cap.
  s.push(inked(`M${s0 - 6} ${AT.ridge + 4}h${s1 - s0 + 12}v8h${-(s1 - s0 + 12)}z`, '#7a7a88', 1.4));
  s.push(inked(`M${x0 - 3} ${shoulder + 8}L${s0} ${shoulder - 3}H${s1}L${x1 + 3} ${shoulder + 8}l-2 4H${x0 - 1}z`, '#c8a07a', 1.6));
  // Warm light on its left side, shade on its right.
  s.push(rect(x0 + 2, shoulder + 12, 8, AT.base - shoulder - 14, { fill: '#ffd8a0', opacity: 0.25 }));
  s.push(rect(x1 - 12, shoulder + 12, 10, AT.base - shoulder - 14, { fill: '#3a1010', opacity: 0.25 }));
  s.push(rect(s1 - 9, 6, 7, shoulder - 8, { fill: '#3a1010', opacity: 0.25 }));
  // The damp spot, and a drop hanging from it.
  s.push(path(blob([[782, 140], [796, 134], [806, 144], [802, 156], [792, 162], [780, 154]]), { fill: '#4a2a3a', opacity: 0.45 }));
  s.push(path(blob([[786, 144], [796, 140], [802, 148], [796, 156], [788, 154]]), { fill: '#3a1a2a', opacity: 0.4 }));
  s.push(path(`M${AT.drip.x} ${AT.drip.y - 4}q-3 5 0 6q3 -1 0 -6z`, { fill: '#a8d8f0', stroke: '#3a6a8a', sw: 0.8 }));
  // The soot door near the floor.
  s.push(inked('M782 296h22v20h-22z', '#3a3438', 1.6));
  s.push(rect(784, 298, 18, 3, { fill: '#6a6470' }) + circle(799, 306, 1.6, { fill: '#a8a0a8', stroke: INK, sw: 0.6 }));
  return s.join('');
}

/** The old tin bucket under the drip, a little water in it. */
function bucket(): string {
  const { x, top, bottom } = AT.bucket;
  const s: string[] = [];
  s.push(shadow(x, bottom, 22, 3.5));
  s.push(inked(`M${x - 20} ${top}L${x - 16} ${bottom}q16 4 32 0L${x + 20} ${top}z`, 'url(#atTin)', 2));
  s.push(path(`M${x - 19} ${top + 10}q19 4 38 0M${x - 18} ${top + 22}q18 4 36 0`, { stroke: '#6a7480', sw: 1.4 }));
  s.push(path(`M${x + 6} ${top + 12}l4 6l-3 5`, { stroke: '#5a6470', sw: 1.2 }));
  s.push(ellipse(x, top, 20, 4.4, { fill: '#5a6470', stroke: INK, sw: 1.8 }));
  s.push(ellipse(x, top + 1, 16, 3, { fill: '#5a9ac8' }));
  s.push(ellipse(x, top + 1, 8, 1.4, { fill: 'none', stroke: '#c8e8f8', sw: 0.8 }));
  s.push(path(`M${x - 20} ${top}q-6 14 4 22M${x + 20} ${top}q6 14 -4 22`, { stroke: '#4a5058', sw: 1.4 }));
  return s.join('');
}

// ---- the eaves: the tree and the mouse corner ------------------------------------------

/** The old artificial Christmas tree in its red stand, a bit bald. */
function christmasTree(): string {
  const { x, top, base } = AT.tree;
  const s: string[] = [];
  s.push(shadow(x, base, 30, 4));
  s.push(inked(`M${x - 3} ${top + 6}h6V${base - 20}h-6z`, '#5a4a30', 1.2));
  // Tiers of needles, widest at the bottom; a few tufts are missing.
  const tiers = 9;
  const r = rng(91);
  for (let k = tiers - 1; k >= 0; k--) {
    const y = top + 18 + (k * (base - 48 - top)) / (tiers - 1);
    const half = 6 + k * 4.4;
    const pts: Pt[] = [];
    const n = 5 + Math.floor(k / 2);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const px = x - half + u * half * 2;
      pts.push([px, y + 10 + Math.sin(u * Math.PI) * 3]);
      if (i < n) pts.push([px + half / n, y + 18 + r() * 3]);
    }
    const shape: Pt[] = [[x, y - 8], ...pts.slice().reverse().map((p): Pt => [p[0], p[1]])];
    if (k % 3 === 1) {
      // A bald tier: two tufts, the wire between them.
      s.push(path(`M${x - half} ${y + 10}L${x + half} ${y + 10}`, { stroke: '#5a4a30', sw: 1.6 }));
      s.push(inked(poly([[x - half - 2, y + 12], [x - half * 0.4, y + 4], [x - half * 0.3, y + 16]]), '#2f6a3a', 1.2));
      s.push(inked(poly([[x + half + 2, y + 12], [x + half * 0.5, y + 4], [x + half * 0.3, y + 16]]), '#2f6a3a', 1.2));
      continue;
    }
    s.push(inked(poly(shape), '#2f6a3a', 1.6));
    s.push(path(poly([[x - 2, y - 6], [x - half * 0.8, y + 12], [x - half * 0.3, y + 10]]), { fill: '#4f9a4a', opacity: 0.85 }));
    for (let i = 0; i < 4; i++) {
      const nx = x - half * 0.8 + r() * half * 1.6;
      s.push(path(`M${n1(nx)} ${n1(y + 4)}l${n1(-2 + r() * 4)} 6`, { stroke: '#6ab860', sw: 1, opacity: 0.8 }));
    }
  }
  // A bent tip, and the hook where the gold ball hangs.
  s.push(inked(`M${x - 2} ${top + 12}q0 -6 6 -6l1 3q-4 0 -4 4z`, '#2f6a3a', 1.2));
  s.push(path(`M${AT.ball.x} ${AT.ball.y - 12}v4`, { stroke: '#c8c8c8', sw: 1.2 }));
  // Old tinsel, nearly all gone.
  s.push(path(`M${x - 24} ${top + 150}q20 10 40 -2`, { stroke: '#d8dce8', sw: 1.6, extra: 'stroke-dasharray="2 2"' }));
  // The red stand.
  s.push(inked(`M${x - 18} ${base - 22}h36l-4 16h-28z`, '#c8302a', 2));
  s.push(path(`M${x - 14} ${base - 6}l-8 6M${x + 14} ${base - 6}l8 6M${x} ${base - 6}v6`, { stroke: INK, sw: 2.4 }));
  s.push(rect(x - 16, base - 20, 30, 3, { fill: '#f07060', opacity: 0.7 }));
  return s.join('');
}

/** The mouse town: matchbox houses, a cotton-reel table, a thimble, a sock bed. */
function mouseTown(): string {
  const s: string[] = [];
  // A tiny painted matchbox house.
  const house = (x: number, y: number, w: number, h: number, label: string, door: string, seed: number) => {
    const out: string[] = [];
    out.push(inked(wobble([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { seed, wobble: 0.4 }), '#f2e6c8', 1.4));
    out.push(rect(x + 1, y + 2, w - 2, 5, { fill: label }));
    out.push(rect(x + 1, y + 2, w - 2, 1.4, { fill: '#ffffff', opacity: 0.6 }));
    out.push(inked(`M${x - 2} ${y + 1}L${x + w / 2} ${y - 7}L${x + w + 2} ${y + 1}z`, '#c84a3a', 1.2));
    out.push(inked(`M${x + 4} ${y + h}v-7q3 -3 6 0v7z`, door, 1));
    out.push(circle(x + 8.6, y + h - 3, 0.6, { fill: GOLD }));
    out.push(inked(`M${x + w - 10} ${y + 10}h6v5h-6z`, '#ffe8a0', 0.9));
    out.push(path(`M${x + w - 7} ${y + 10}v5M${x + w - 10} ${y + 12.5}h6`, { stroke: INK, sw: 0.6 }));
    return out.join('');
  };
  s.push(shadow(1356, 326, 80, 4, 0.25));
  s.push(house(1284, 300, 26, 24, '#3a6ab8', '#c84a3a', 1));
  s.push(house(1314, 306, 22, 18, '#d8a020', '#3a8a4a', 2));
  s.push(house(1290, 274, 22, 22, '#c84a3a', '#3a6ab8', 3));
  s.push(house(1404, 302, 24, 22, '#3a8a4a', '#d8a020', 4));
  s.push(house(1408, 278, 20, 20, '#7a4ab0', '#c84a3a', 5));
  // A matchstick ladder up to the top house.
  s.push(path('M1314 300l-6 -26M1320 300l-6 -26M1309 294h8M1307 287h8M1306 280h8', { stroke: '#e8c890', sw: 1.4 }));
  s.push(circle(1308, 273, 1.6, { fill: '#d8402a' }));
  // The cotton-reel table with thimble cups and a crumb of cheese.
  s.push(inked('M1346 302h22v4h-22zM1350 306h14v14h-14zM1346 320h22v4h-22z', '#e8c890', 1.2));
  s.push(rect(1350, 308, 14, 10, { fill: '#e85a8a' }));
  s.push(path('M1350 310h14M1350 313h14M1350 316h14', { stroke: '#c03a6a', sw: 0.6 }));
  s.push(inked('M1350 296h6l-1 6h-4z', '#c8c8d0', 0.9) + inked('M1360 297h5l-1 5h-3z', '#c8c8d0', 0.9));
  s.push(inked('M1366 298l5 -3l1 6h-6z', '#ffd860', 0.8));
  // The sock: a striped sleeping bag, a button pillow, a sleepy mouse tail.
  s.push(inked('M1374 324q-2 -14 10 -14h18q8 0 8 7q0 7 -8 7z', '#e85a5a', 1.4));
  s.push(path('M1384 311v13M1390 311v13M1396 311v13', { stroke: '#ffffff', sw: 2.2 }));
  s.push(inked('M1402 310q8 0 8 7q0 7 -8 7z', '#f2f2f2', 1.2));
  s.push(circle(1379, 314, 3.4, { fill: '#5a9ad8', stroke: INK, sw: 0.8 }) + circle(1378, 313.4, 0.5, { fill: INK }) + circle(1380, 314.6, 0.5, { fill: INK }));
  // A bottle-cap paddling pool and a postage-stamp picture.
  s.push(ellipse(1338, 324, 8, 2.6, { fill: '#c8c8d0', stroke: INK, sw: 1 }) + ellipse(1338, 323.4, 6, 1.6, { fill: '#7ac0e8' }));
  s.push(inked('M1384 282h14v12h-14z', '#ffffff', 0.9) + rect(1386, 284, 10, 8, { fill: '#7ac0e8' }) + circle(1391, 289, 2.4, { fill: '#f2c43a' }));
  // Bunting from house to house.
  s.push(path('M1296 268q30 12 60 6q30 -6 58 8', { stroke: '#6a4a3a', sw: 0.8 }));
  const r = rng(95);
  for (let k = 0; k < 9; k++) {
    const u = k / 8;
    const bx = 1298 + u * 114;
    const by = 270 + Math.sin(u * Math.PI) * 6 - u * 2;
    s.push(path(`M${n1(bx - 3)} ${n1(by)}h6l-3 5z`, { fill: ['#e8404a', '#f2c43a', '#3a8ad8'][k % 3], stroke: INK, sw: 0.5, opacity: 0.9 + r() * 0.1 }));
  }
  return s.join('');
}

/** The chalk football pitch on the floorboards, with two matchbox goals. */
function chalkPitch(): string {
  const s: string[] = [];
  const chalk = { stroke: '#f6f2ea', sw: 1.6, opacity: 0.85 };
  s.push(path('M1286 338H1426L1434 388H1278Z', chalk));
  s.push(path('M1356 338V388', chalk));
  s.push(ellipse(1356, 363, 16, 7, { fill: 'none', ...chalk }));
  s.push(path('M1282 350h16l2 26h-20M1430 350h-16l-2 26h20', chalk));
  s.push(circle(1356, 363, 1.4, { fill: '#f6f2ea' }));
  // The goals: matchbox drawers on their sides, cotton nets.
  for (const [gx, flip] of [[1276, 1], [1436, -1]] as Array<[number, number]>) {
    s.push(group([
      inked('M0 354h10v20h-10z', '#f2e6c8', 1.2),
      rect(1, 356, 8, 16, { fill: '#3a6ab8', opacity: 0.6 }),
      path('M2 356l6 4M2 362l6 4M2 368l6 4M8 356l-6 4M8 362l-6 4', { stroke: '#ffffff', sw: 0.6, opacity: 0.8 }),
    ], `translate(${gx} 0) scale(${flip} 1)`));
  }
  // Chalk smudges.
  s.push(path('M1300 384q10 2 18 0M1392 342q8 -2 14 0', { stroke: '#f6f2ea', sw: 3, opacity: 0.25 }));
  return s.join('');
}

// ---- light ------------------------------------------------------------------------------

/** The sunlight from the window on the floor, and the room's overall shading. */
function lighting(): string {
  return [
    ellipse(250, 418, 130, 28, { fill: 'url(#atSunFloor)' }),
    // Warmer on the left, darker towards the eaves and up under the ridge.
    rect(0, 0, AT.w, AT.h, { fill: 'url(#atRoomShade)' }),
    rect(0, 0, AT.w, 140, { fill: 'url(#atTopShade)' }),
    rect(0, 400, AT.w, 50, { fill: 'url(#atFrontShade)' }),
  ].join('');
}

function bgDefs(): string {
  return defs(
    grainDefs(37),
    `<pattern id="atBrick" width="40" height="16" patternUnits="userSpaceOnUse">` +
      `<rect width="40" height="16" fill="#dcb294"/>` +
      `<rect x="1" y="1" width="37" height="6.6" rx="1" fill="${BRICK}"/>` +
      `<rect x="-19" y="9" width="37" height="6.6" rx="1" fill="#ad4f36"/>` +
      `<rect x="21" y="9" width="37" height="6.6" rx="1" fill="#ad4f36"/>` +
      `<path d="M1.5 2H37.5M21.5 10H39M0 10H17" stroke="#d87a5a" stroke-width="1" opacity="0.7"/>` +
      `<path d="M1.5 7.2H37.5M21.5 15.2H39M0 15.2H17" stroke="#7a3020" stroke-width="1" opacity="0.6"/></pattern>`,
    `<pattern id="atBrickWarm" width="34" height="14" patternUnits="userSpaceOnUse" x="760">` +
      `<rect width="34" height="14" fill="#e0b090"/>` +
      `<rect x="1" y="1" width="31" height="5.6" rx="1" fill="#c8643e"/>` +
      `<rect x="-16" y="8" width="31" height="5.6" rx="1" fill="#b85a38"/>` +
      `<rect x="18" y="8" width="31" height="5.6" rx="1" fill="#b85a38"/>` +
      `<path d="M1.5 2H31.5M18.5 9H34" stroke="#e8885e" stroke-width="1" opacity="0.7"/></pattern>`,
    linear('atGableShade', 0, 0, 0, AT.base, [[0, '#2a0c10', 0.4], [0.35, '#2a0c10', 0.05], [0.85, '#2a0c10', 0.1], [1, '#2a0c10', 0.3]]),
    linear('atKneeShade', 0, AT.base - 22, 0, AT.base, [[0, '#1a0808', 0], [1, '#1a0808', 0.35]]),
    linear('atFloorBack', 0, AT.base, 0, AT.base + 30, [[0, '#2a1008', 0.4], [1, '#2a1008', 0]]),
    linear('atDaySky', 0, 70, 0, 180, [[0, '#7ec4f0'], [0.6, '#b8e0f4'], [1, '#f4ecd0']]),
    linear('atNightSky', 0, 70, 0, 180, [[0, '#0c1440'], [0.7, '#1e2c68'], [1, '#34407a']]),
    linear('atBrass', -30, -9, -30, 9, [[0, '#fff0a0'], [0.35, '#e8b83a'], [1, '#9a6a14']]),
    linear('atGilt', 236, 196, 302, 324, [[0, '#f8dc78'], [0.5, '#c8962a'], [1, '#8a5a14']]),
    linear('atMirrorGlass', 250, 200, 290, 320, [[0, '#c8d8e4'], [0.5, '#9cb0c0'], [1, '#71869a']]),
    radial('atBakelite', 322, 223, 14, [[0, '#9a6438'], [0.6, '#6a3e22'], [1, '#3e2414']]),
    linear('atTin', 772, 0, 812, 0, [[0, '#a8b4c0'], [0.3, '#d8e0e8'], [0.7, '#8a96a4'], [1, '#5a6470']]),
    radial('atHoleLight', 257, 420, 60, [[0, '#ffe0a0'], [0.5, '#e89a48'], [1, '#5a2e14']], 40),
    radial('atSunFloor', 250, 418, 130, [[0, '#fff2c0', 0.55], [1, '#fff2c0', 0]], 28),
    linear('atRoomShade', 0, 0, AT.w, 0, [[0, '#fff0c8', 0.06], [0.2, '#2a1020', 0], [0.55, '#2a1020', 0.1], [1, '#2a1020', 0.3]]),
    linear('atTopShade', 0, 0, 0, 140, [[0, '#1a0810', 0.42], [1, '#1a0810', 0]]),
    linear('atFrontShade', 0, 400, 0, 450, [[0, '#1a0810', 0], [1, '#1a0810', 0.3]])
  );
}

/** The static attic (everything that never changes or moves). */
export function atticBg(): string {
  return [
    bgDefs(),
    gable(),
    boards(),
    hipSlope(),
    frame(),
    ridge(),
    kneeWall(),
    roundWindow(windowView(false)),
    cuckooClock(),
    floor(),
    floorHatch(),
    telescope(),
    post(),
    mirror(),
    dummy(),
    familyBoxes(),
    bulb(),
    spider(),
    chimney(),
    bucket(),
    christmasTree(),
    mouseTown(),
    chalkPitch(),
    lighting(),
    vignette('atVig', AT.w, AT.h, 0.28, '#2a1018'),
    grainOverlay(AT.w, AT.h, 0.3, 0.22),
  ].join('');
}

// ---- the sheets and what is under them ----------------------------------------------------

const sheetDefs = (id: string, x0: number, x1: number) => defs(linear(id, x0, 0, x1, 0, [[0, '#ffffff'], [0.55, SHEET], [1, SHEET_SHADE]]));

/** Sheet A: a tall shape under a white sheet, two horns poking through. */
export const SHEETA_BOX = B(826, 172, 92, 166);
export function sheetA(): string {
  const s: string[] = [sheetDefs('atSheetA', 836, 908)];
  s.push(shadow(872, 331, 40, 4));
  // The horns first (the sheet is pulled tight round them).
  s.push(inked('M856 204q-12 -6 -10 -22q6 8 16 14z', '#f2ecd8', 1.6));
  s.push(inked('M888 204q12 -6 10 -22q-6 8 -16 14z', '#f2ecd8', 1.6));
  s.push(inked('M872 192q-18 0 -20 22q-2 24 -8 50q-8 40 -10 64q20 6 38 4q18 2 38 -4q-2 -24 -10 -64q-6 -26 -8 -50q-2 -22 -20 -22z', 'url(#atSheetA)', 2.2));
  s.push(path('M858 230q-4 40 -14 94M872 236q0 44 -2 92M886 230q4 40 12 94', { stroke: SHEET_SHADE, sw: 1.6 }));
  s.push(path('M836 328q6 -4 12 0t12 0t12 0t12 0t12 0t12 0', { stroke: '#b8b2c4', sw: 1.4 }));
  s.push(path('M862 204q10 -8 20 0', { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  return box(SHEETA_BOX.x, SHEETA_BOX.y, s.join(''));
}

/** Dad's Viking costume on a coat stand, the sheet crumpled at its foot. */
export function viking(helmet = true): string {
  const s: string[] = [defs(linear('atSteel', 856, 194, 888, 214, [[0, '#f0f2f8'], [0.5, '#b8bcc8'], [1, '#7a7e8a']]))];
  s.push(shadow(872, 331, 40, 4));
  // The coat stand.
  s.push(inked('M869 206h6v118h-6z', '#7a4a26', 1.4));
  s.push(path('M872 318l-18 12M872 318l18 12M872 318v12', { stroke: INK, sw: 3.4 }));
  s.push(path('M872 318l-18 12M872 318l18 12', { stroke: '#7a4a26', sw: 1.8 }));
  // The huge fake fur.
  s.push(inked('M848 226q-8 30 -6 70q12 8 30 6q18 2 30 -6q2 -40 -6 -70q-24 -8 -48 0z', '#8a5a30', 2));
  const r = rng(101);
  for (let k = 0; k < 22; k++) {
    const fx = 846 + r() * 52;
    const fy = 230 + r() * 66;
    s.push(path(`M${n1(fx)} ${n1(fy)}q2 4 0 8`, { stroke: k % 2 ? '#b07a44' : '#5e3a1e', sw: 1.6 }));
  }
  s.push(path('M846 296q6 6 12 0q6 6 12 0q6 6 12 0q6 6 12 0q6 6 10 0', { stroke: INK, sw: 1.6 }));
  // The helmet with its horns (chapter 3: Dad has taken it, only the
  // stand's knob is left).
  if (helmet) {
    s.push(inked('M856 206q-14 -4 -12 -22q6 8 16 12z', '#f2ecd8', 1.6));
    s.push(inked('M888 206q14 -4 12 -22q-6 8 -16 12z', '#f2ecd8', 1.6));
    s.push(inked('M856 214q0 -20 16 -20q16 0 16 20z', 'url(#atSteel)', 2));
    s.push(inked('M854 212h36v6h-36z', '#c8a040', 1.4));
    s.push(circle(860, 215, 1.2, { fill: '#7a5a14' }) + circle(872, 215, 1.2, { fill: '#7a5a14' }) + circle(884, 215, 1.2, { fill: '#7a5a14' }));
    s.push(path('M862 200q4 -4 10 -4', { stroke: '#ffffff', sw: 1.8, opacity: 0.8 }));
  } else {
    s.push(inked('M866 206q0 -8 6 -8q6 0 6 8z', '#9a6a3a', 1.4));
    s.push(path('M869 202q2 -2 4 -2', { stroke: '#d8a868', sw: 1.2 }));
  }
  // The plastic guitar, leaning on the stand.
  s.push(group([
    inked('M-8 0q-4 -10 4 -14q6 -2 8 4q4 -6 10 -2q6 6 -2 14q-4 6 -10 4q-6 0 -10 -6z', RED, 1.6),
    circle(1, -3, 2.6, { fill: '#1a1a1a' }),
    inked('M2 -12l4 -42h4l-2 42z', '#f2c43a', 1.2),
    inked('M4 -54l-2 -8h10l-2 8z', '#1a1a1a', 1),
    path('M3 -10l5 -44M5 -10l4 -44', { stroke: '#e8e8e8', sw: 0.5 }),
  ], 'translate(900 318) rotate(14)'));
  // The cardboard sign.
  s.push(inked('M838 254l-2 -26l38 -4l2 26z', '#e8c890', 1.6));
  s.push(print(856, 239, 'THE SINGING', 6, '#1a3a8a', 34));
  s.push(print(856, 248, 'VIKINGS', 7.4, RED, 30));
  // The sheet, crumpled on the floor.
  s.push(inked('M890 332q-6 -12 6 -16q8 -6 16 2q10 2 6 14z', SHEET, 1.6));
  s.push(path('M896 322q6 -2 10 2M900 328q4 -3 10 0', { stroke: SHEET_SHADE, sw: 1.2 }));
  return box(SHEETA_BOX.x, SHEETA_BOX.y, s.join(''));
}

/** Biscuit, Dad's old rocking horse (it rocks round the rockers' middle). */
export const HORSE_BOX = B(904, 222, 102, 114);
export function horse(): string {
  const s: string[] = [];
  // The rockers.
  s.push(inked('M908 318q47 22 94 0l2 5q-49 22 -98 0z', '#8a4a26', 2));
  s.push(path('M912 320q43 18 86 0', { stroke: '#c07a44', sw: 1.2 }));
  // Legs.
  for (const [lx, ty] of [[926, 290], [938, 292], [968, 292], [982, 290]] as Pt[]) {
    s.push(inked(`M${lx - 3} ${ty}l-2 ${326 - ty - 6}h6l1 ${-(326 - ty - 6)}z`, '#e8d0a8', 1.4));
  }
  // The body: cream with brown dapples, a red saddle.
  s.push(inked('M920 270q0 -16 20 -18h34q18 2 18 18q0 22 -20 24h-32q-20 -2 -20 -24z', '#efdcb6', 2));
  for (const [dx, dy, rr] of [[934, 278, 4], [952, 266, 3], [972, 280, 4.4], [944, 286, 2.6]] as Array<[number, number, number]>) {
    s.push(circle(dx, dy, rr, { fill: '#c89a62', opacity: 0.7 }));
  }
  s.push(inked('M944 252q12 -4 24 0l2 12q-14 4 -28 0z', '#c8302a', 1.6));
  s.push(path('M956 264v14', { stroke: '#e8c050', sw: 1.4 }));
  // The tail: wool.
  s.push(path('M990 262q12 4 10 20M990 264q10 8 6 22M992 260q14 0 12 14', { stroke: '#c8743a', sw: 2.4 }));
  // Neck and head (looking left, towards the window).
  s.push(inked('M924 262q-4 -20 -4 -28q-10 -2 -14 -8q-2 -6 4 -8l14 -6q10 -2 14 10q4 14 6 34z', '#efdcb6', 2));
  s.push(inked('M926 214l2 -9l5 9z', '#efdcb6', 1.2));
  s.push(circle(920, 222, 2.6, { fill: INK }) + circle(919.2, 221.2, 0.8, { fill: '#ffffff' }));
  s.push(path('M909 226q3 2 6 0', { stroke: INK, sw: 1.2 }));
  s.push(circle(908, 220, 0.9, { fill: INK }));
  s.push(path('M915 230q4 2 8 -1', { stroke: '#c8302a', sw: 1.4 }));
  // The wool mane.
  for (let k = 0; k < 7; k++) {
    const my = 214 + k * 6;
    s.push(path(`M${930 + k * 1.2} ${my}q8 2 6 8`, { stroke: '#c8743a', sw: 2.6 }));
    s.push(path(`M${930 + k * 1.2} ${my}q8 2 6 8`, { stroke: '#e8a060', sw: 0.9 }));
  }
  return box(HORSE_BOX.x, HORSE_BOX.y, s.join(''));
}

/** Sheet B: a white sheet over a wide, low box shape. */
export const SHEETB_BOX = B(998, 226, 124, 112);
export function sheetB(): string {
  const s: string[] = [sheetDefs('atSheetB', 1004, 1116)];
  s.push(shadow(1060, 331, 58, 4));
  s.push(inked('M1014 246q2 -10 14 -10h64q12 0 14 10l8 82q-54 6 -108 0z', 'url(#atSheetB)', 2.2));
  s.push(path('M1014 250q46 8 92 0', { stroke: SHEET_SHADE, sw: 1.6 }));
  s.push(path('M1024 256q-4 40 -10 70M1060 258q0 40 -2 70M1096 256q4 40 10 70', { stroke: SHEET_SHADE, sw: 1.4 }));
  s.push(path('M1006 328q8 -4 16 0t16 0t16 0t16 0t16 0t16 0t14 0', { stroke: '#b8b2c4', sw: 1.4 }));
  s.push(path('M1030 240h56', { stroke: '#ffffff', sw: 2.4, opacity: 0.8 }));
  return box(SHEETB_BOX.x, SHEETB_BOX.y, s.join(''));
}

/** Grandpa's travel trunk: brass corners, stickers, the two-wheel number lock. */
function trunkBody(): string {
  const s: string[] = [];
  s.push(shadow(1060, 332, 56, 4));
  s.push(inked('M1012 262h96v68h-96z', '#7a4422', 2.4));
  s.push(rect(1014, 264, 92, 6, { fill: '#a0603a', opacity: 0.8 }));
  for (const sx of [1032, 1088]) s.push(inked(`M${sx - 4} 262h8v68h-8z`, '#5a3018', 1.4));
  // Stickers: INDIA, EGYPT, PERU, THE MOON.
  const sticker = (x: number, y: number, w: number, h: number, bg: string, fg: string, label: string, rot: number) =>
    group([inked(`M0 0h${w}v${h}h${-w}z`, bg, 1), print(w / 2, h / 2 + 2.6, label, 7, fg, w - 4)], `translate(${x} ${y}) rotate(${rot})`);
  s.push(sticker(1040, 272, 26, 12, '#f28a2a', '#ffffff', 'INDIA', -6));
  s.push(sticker(1068, 300, 28, 12, '#f2d060', '#7a4a14', 'EGYPT', 5));
  s.push(sticker(1014, 300, 22, 12, '#3a9a5a', '#ffffff', 'PERU', -3));
  s.push(group([circle(0, 0, 9, { fill: '#1e2a5a', stroke: INK, sw: 1 }), circle(3, -2, 4, { fill: '#fff4c4' }), print(0, 6.6, 'THE MOON', 3.4, '#fff4c4', 15)], 'translate(1094 280) rotate(8)'));
  // Brass corners and the lock.
  for (const [cx, cy, fx, fy] of [[1012, 262, 1, 1], [1108, 262, -1, 1], [1012, 330, 1, -1], [1108, 330, -1, -1]] as Array<[number, number, number, number]>) {
    s.push(inked(`M${cx} ${cy}h${fx * 10}l${-fx * 10} ${fy * 10}z`, '#d8a83a', 1.2));
  }
  s.push(inked('M1050 286h20v18h-20z', '#d8a83a', 1.6));
  s.push(rect(1053, 290, 6, 10, { fill: '#f6ecd2', stroke: INK, sw: 0.8 }) + rect(1061, 290, 6, 10, { fill: '#f6ecd2', stroke: INK, sw: 0.8 }));
  s.push(text(1056, 298, '0', { size: 7, fill: INK }) + text(1064, 298, '0', { size: 7, fill: INK }));
  // The side handle and the paper label on its string.
  s.push(path('M1108 282q8 0 8 10q0 10 -8 10', { stroke: INK, sw: 3 }));
  s.push(path('M1114 296q4 6 -2 12', { stroke: '#e8dcc0', sw: 1 }));
  s.push(group([inked('M0 0h14l3 5l-3 5h-14z', '#f6f0dc', 1), path('M2 3.4h9M2 6.6h7', { stroke: '#4a4a8a', sw: 0.8 }), text(14, 7.8, '?', { size: 6, fill: '#c0201a' })], 'translate(1104 306) rotate(10)'));
  return s.join('');
}

/** Grandpa's trunk, shut (found under sheet B). */
export const TRUNK_BOX = B(996, 186, 130, 152);
export function trunk(): string {
  const s: string[] = [trunkBody()];
  // The curved lid.
  s.push(inked('M1012 262q0 -14 14 -14h68q14 0 14 14z', '#8a4c26', 2.2));
  s.push(path('M1018 256q42 -10 84 0', { stroke: '#b07040', sw: 1.6 }));
  // The sheet crumpled beside it.
  s.push(inked('M998 334q-4 -14 8 -16q6 -6 12 0q8 4 2 16z', SHEET, 1.6));
  s.push(path('M1004 324q6 -2 10 2', { stroke: SHEET_SHADE, sw: 1.2 }));
  return box(TRUNK_BOX.x, TRUNK_BOX.y, s.join(''));
}

/** The red capsule tin: shut with its three letter wheels, or open with its tray. */
function capsuleTin(open: boolean, singing: boolean): string {
  const { x, y } = AT.tin;
  const s: string[] = [];
  if (!open) {
    s.push(inked(`M${x - 26} ${y - 12}h52v24h-52z`, RED, 2));
    s.push(ellipse(x, y - 12, 26, 4, { fill: '#e84a3a', stroke: INK, sw: 1.6 }));
    s.push(path(`M${x - 22} ${y - 6}v14`, { stroke: '#ff8a6a', sw: 2, opacity: 0.7 }));
    s.push(rect(x - 22, y - 7, 44, 9, { fill: '#f6ecd2' }));
    s.push(print(x, y + 0.6, 'CAPSULES', 6.6, RED, 40));
    s.push(path(`M${x - 18} ${y + 4.5}h36M${x - 14} ${y + 7}h28`, { stroke: '#f6ecd2', sw: 1 }));
    // The three letter wheels.
    for (const wx of [x - 7, x, x + 7]) s.push(rect(wx - 2.6, y + 8.4, 5.2, 4, { fill: '#d8a83a', stroke: INK, sw: 0.6 }));
    return s.join('');
  }
  // The lid stands open behind; a tray of six slots, a nibbled hole.
  s.push(inked(`M${x - 26} ${y - 14}q26 -14 52 0l-2 -12q-24 -12 -48 0z`, '#e84a3a', 1.6));
  s.push(rect(x - 20, y - 24, 40, 5, { fill: '#f6ecd2', opacity: 0.85 }));
  s.push(inked(`M${x - 28} ${y - 12}h56v24h-56z`, RED, 2));
  s.push(inked(`M${x - 26} ${y - 12}h52l-3 6h-46z`, '#f6ecd2', 1.2));
  const slots: Array<[string | null, string]> = [
    [null, 'GROW-A-PET'],
    ['#9a5ad8', 'XXL'],
    [singing ? '#5ac85a' : null, 'PLANT'],
    ['#f2902a', 'TURBO HAIR'],
    [null, 'TALK-A-LOT'],
    [null, 'SMALL-AGAIN'],
  ];
  slots.forEach(([cap, label], k) => {
    const sx = x - 24 + (k % 3) * 16;
    const sy = y - 4 + Math.floor(k / 3) * 8;
    s.push(rect(sx, sy, 14, 6.4, { fill: '#5a1a14', stroke: INK, sw: 0.5 }));
    if (cap) s.push(ellipse(sx + 7, sy + 3.2, 5, 2.2, { fill: cap, stroke: INK, sw: 0.6 }) + path(`M${sx + 4} ${sy + 2.4}h3`, { stroke: '#ffffff', sw: 0.7, opacity: 0.8 }));
    s.push(print(sx + 7, sy - 0.4, label, 2.2, '#f6ecd2', 12));
  });
  // The nibbled hole in the corner.
  s.push(path(`M${x + 28} ${y + 4}q-4 0 -5 3q1 3 -1 5h6z`, { fill: '#1a0c08', stroke: INK, sw: 0.8 }));
  return s.join('');
}

/** The open tin, close up (chapter 2): six slots, each with its name, a little
 *  picture of what the capsule does, and the capsule itself, or none. */
export const TIN_CLOSE = { w: 384, h: 226 };
export function tinClose(): string {
  const s: string[] = [];
  const mini = (x: number, y: number, k: number) =>
    group(
      [
        inked('M-13 10q-2 -20 14 -20q16 0 15 20h-6v-5h-14v5z', '#8a9ab4', 1.6 / Math.sqrt(k)),
        path('M-11 -3q-11 0 -10 12', { stroke: '#6a7a94', sw: 4 }),
        path('M-6 -7q10 -4 10 6t-10 3z', { fill: '#b8c4d8', stroke: INK, sw: 1.2 }),
        circle(-10, -4, 1.3, { fill: INK }),
      ],
      `translate(${x} ${y}) scale(${k})`
    );
  const pictures: string[] = [
    // A small elephant.
    mini(0, 3, 0.62),
    // A HUGE one.
    mini(2, 0, 1.3),
    // A flower that sings.
    path('M0 16v-12', { stroke: '#3a8a3a', sw: 3 }) +
      [0, 72, 144, 216, 288].map((a) => group([ellipse(0, -8, 4.6, 6.4, { fill: '#f08ac0', stroke: INK, sw: 1 })], `translate(0 -3) rotate(${a})`)).join('') +
      circle(0, -3, 5, { fill: '#f8d848', stroke: INK, sw: 1.2 }) +
      ellipse(0, -2, 1.8, 2.4, { fill: '#7a1a14' }) +
      path('M17 4v-13l8 -2v12M17 4a3 2.4 0 1 1 -0.1 -1M25 1a3 2.4 0 1 1 -0.1 -1', { stroke: INK, sw: 1.8, fill: 'none' }),
    // A head with a lot of hair.
    inked('M-15 10q-10 -16 -2 -20q-2 -8 7 -7q4 -7 10 -2q8 -5 10 3q9 0 6 9q6 5 0 17z', '#f2902a', 1.6) +
      circle(0, 5, 8.6, { fill: '#f6cfa8', stroke: INK, sw: 1.4 }) + circle(-3, 4, 1, { fill: INK }) + circle(3, 4, 1, { fill: INK }) + path('M-3 8q3 3 6 0', { stroke: INK, sw: 1.2 }),
    // Somebody talks and talks.
    inked('M-20 -12h40v20h-24l-8 8v-8h-8z', '#ffffff', 1.6) + print(0, 2, 'BLA BLA', 8, INK, 32),
    // A big elephant gets small.
    mini(-9, 0, 0.95) + path('M8 0h9M13 -4l4 4l-4 4', { stroke: '#c8302a', sw: 2 }) + mini(26, 6, 0.36),
  ];
  const slots: Array<[string, string | null]> = [
    ['GROW-A-PET', null],
    ['GROW-A-PET XXL', '#9a5ad8'],
    ['SINGING PLANT', '#5ac85a'],
    ['TURBO HAIR', '#f2902a'],
    ['TALK-A-LOT', null],
    ['SMALL-AGAIN', null],
  ];
  s.push(inked('M10 40q182 -44 364 0v170q0 12 -12 12h-340q-12 0 -12 -12z', RED, 3));
  s.push(path('M20 48v156', { stroke: '#ff8a6a', sw: 4, opacity: 0.6 }));
  s.push(rect(92, 14, 200, 24, { fill: '#f6ecd2', stroke: INK, sw: 2 }) + print(192, 32, 'CAPSULES', 17, RED, 150));
  slots.forEach(([label, cap], k) => {
    const x = 26 + (k % 3) * 113;
    const y = 48 + Math.floor(k / 3) * 84;
    // The label with its picture, and the slot under it.
    s.push(rect(x, y, 106, 46, { fill: '#fffaf0', stroke: INK, sw: 1.4 }));
    s.push(group([pictures[k]], `translate(${x + 50} ${y + 17})`));
    s.push(print(x + 53, y + 43, label, 9.4, '#8a1a14', Math.min(98, label.length * 7.6)));
    s.push(rect(x, y + 47, 106, 28, { fill: '#5a1a14', stroke: INK, sw: 1.8 }));
    if (cap) {
      const w = k === 1 ? 44 : 34;
      const h = k === 1 ? 11 : 9;
      const cy = y + 61;
      s.push(inked(`M${x + 53 - w + h} ${cy - h}h${2 * (w - h)}q${h} 0 ${h} ${h}t${-h} ${h}h${-2 * (w - h)}q${-h} 0 ${-h} ${-h}t${h} ${-h}z`, cap, 1.8));
      s.push(path(`M${x + 53 - w + h} ${cy - h + 4}h${w - h}`, { stroke: '#ffffff', sw: 2.6, opacity: 0.8 }) + path(`M${x + 53} ${cy - h + 1}v${2 * h - 2}`, { stroke: INK, sw: 1.2, opacity: 0.5 }));
    } else if (k !== 5) {
      s.push(path(`M${x + 30} ${y + 61}h46`, { stroke: '#8a4a40', sw: 2, extra: 'stroke-dasharray="5 5"' }));
    }
  });
  // The mouse's hole, in the SMALL-AGAIN slot.
  s.push(path('M338 218q-2 -18 10 -20q14 -2 16 10q2 6 -2 12z', { fill: '#1a0c08', stroke: INK, sw: 1.6 }));
  return s.join('');
}

/** The trunk open: sun hat, snow globe, the German book — and the tin on top. */
function trunkOpenArt(tin: string): string {
  const s: string[] = [];
  // The lid, standing up behind, lined with old travel paper.
  s.push(inked('M1014 262l-4 -66h100l-4 66z', '#8a4c26', 2.2));
  s.push(inked('M1020 258l-3 -56h86l-3 56z', '#e8d8b0', 1.4));
  const r = rng(111);
  for (let k = 0; k < 6; k++) s.push(path(`M${n1(1024 + r() * 70)} ${n1(208 + r() * 40)}l6 -2`, { stroke: '#8a6a4a', sw: 1, opacity: 0.6 }));
  s.push(trunkBody());
  // The things inside, peeking out.
  s.push(inked('M1016 264q4 -10 22 -10q18 0 22 10z', '#f2d890', 1.6));
  s.push(ellipse(1038, 262, 26, 4, { fill: '#e8c870', stroke: INK, sw: 1.4 }));
  s.push(path('M1018 260q20 -4 40 0', { stroke: '#c8302a', sw: 2 }));
  s.push(circle(1094, 254, 8, { fill: '#c8e8f8', stroke: INK, sw: 1.4, opacity: 0.95 }));
  s.push(path('M1090 256l4 -6l4 6z', { fill: '#3a8a4a' }) + circle(1092, 251, 0.7, { fill: '#ffffff' }) + circle(1097, 250, 0.7, { fill: '#ffffff' }));
  s.push(inked('M1088 262h12v-2h-12z', '#7a4a26', 1));
  s.push(group([inked('M0 0h22v28h-22z', '#3a6ab8', 1.4), rect(2, 4, 18, 8, { fill: '#f6ecd2' }), print(11, 8.6, 'GERMAN', 3.6, '#1a3a8a', 16), print(11, 11.6, 'FOR GRANDPAS', 2.4, '#1a3a8a', 16)], 'translate(1064 242) rotate(-14)'));
  s.push(tin);
  return s.join('');
}

export function trunkOpen(): string {
  return box(TRUNK_BOX.x, TRUNK_BOX.y, trunkOpenArt(capsuleTin(false, true)));
}

export function tray(singing: boolean): string {
  return box(TRUNK_BOX.x, TRUNK_BOX.y, trunkOpenArt(capsuleTin(true, singing)));
}

/** Sheet C: a white sheet over a round hood, one pram wheel peeking out. */
export const SHEETC_BOX = B(1190, 234, 80, 104);
export function sheetC(): string {
  const s: string[] = [sheetDefs('atSheetC', 1196, 1264)];
  s.push(shadow(1230, 331, 36, 4));
  // The wheel peeking out.
  s.push(circle(1254, 320, 10, { fill: 'none', stroke: INK, sw: 3 }));
  s.push(circle(1254, 320, 10, { fill: 'none', stroke: '#c8c8d0', sw: 1.4 }));
  s.push(path('M1254 310v20M1244 320h20M1247 313l14 14M1261 313l-14 14', { stroke: '#a8a8b0', sw: 0.8 }));
  s.push(inked('M1200 328q-6 -40 4 -64q10 -22 30 -22q22 0 28 26q4 20 2 60q-32 6 -64 0z', 'url(#atSheetC)', 2.2));
  s.push(path('M1214 262q-8 30 -6 64M1236 256q2 36 0 72M1252 270q4 30 4 56', { stroke: SHEET_SHADE, sw: 1.4 }));
  s.push(path('M1200 328q6 -4 12 0t12 0t12 0t12 0t12 0', { stroke: '#b8b2c4', sw: 1.4 }));
  s.push(path('M1214 254q14 -10 30 -2', { stroke: '#ffffff', sw: 2.2, opacity: 0.8 }));
  return box(SHEETC_BOX.x, SHEETC_BOX.y, s.join(''));
}

/** Kit's old baby pram, a toy elephant in it; the sheet crumpled at its foot. */
export function pram(): string {
  const s: string[] = [];
  s.push(shadow(1230, 331, 36, 4));
  for (const wx of [1208, 1252]) {
    s.push(circle(wx, 320, 10, { fill: 'none', stroke: INK, sw: 3 }));
    s.push(circle(wx, 320, 10, { fill: 'none', stroke: '#c8c8d0', sw: 1.4 }));
    s.push(path(`M${wx} 310v20M${wx - 10} 320h20M${wx - 7} 313l14 14M${wx + 7} 313l-14 14`, { stroke: '#a8a8b0', sw: 0.8 }));
    s.push(circle(wx, 320, 2, { fill: '#c8c8d0', stroke: INK, sw: 0.8 }));
  }
  s.push(path('M1212 304l-4 16M1248 304l4 16', { stroke: INK, sw: 2.4 }));
  // The body and the hood (pink, with white stripes).
  s.push(inked('M1202 274h56q2 30 -28 32q-30 -2 -28 -32z', '#f2a6c0', 2));
  s.push(path('M1206 284q24 6 48 0', { stroke: '#ffffff', sw: 2 }));
  s.push(inked('M1202 276q0 -32 30 -34q8 0 14 4l-12 30z', '#e888aa', 2));
  s.push(path('M1212 262l18 12M1222 250l12 22M1236 246l-2 26', { stroke: '#ffffff', sw: 2.4, opacity: 0.9 }));
  // The handle.
  s.push(path('M1256 276l10 -24h-4', { stroke: INK, sw: 3 }));
  s.push(path('M1256 276l10 -24h-4', { stroke: '#c8c8d0', sw: 1.4 }));
  // The toy elephant, peeking out.
  s.push(inked('M1236 274q0 -14 10 -14q10 0 10 14z', '#9ab0d8', 1.4));
  s.push(inked('M1240 262q-6 -6 -2 -10q6 0 6 8z', '#f4a6b8', 1));
  s.push(path('M1250 270q8 2 6 -6', { stroke: INK, sw: 3.6 }) + path('M1250 270q8 2 6 -6', { stroke: '#9ab0d8', sw: 2 }));
  s.push(circle(1246, 266, 1.2, { fill: INK }));
  // The sheet on the floor.
  s.push(inked('M1194 334q-4 -12 8 -14q8 -6 14 2q6 2 4 12z', SHEET, 1.6));
  return box(SHEETC_BOX.x, SHEETC_BOX.y, s.join(''));
}

/** The small gold ball near the top of the tree. */
export const BALL_BOX = B(AT.ball.x - 12, AT.ball.y - 12, 24, 24);
function goldBall(cx: number, cy: number, rr: number): string {
  return [
    circle(cx, cy, rr, { fill: 'url(#atGold)', stroke: INK, sw: 1.4 }),
    rect(cx - 2.4, cy - rr - 3, 4.8, 3.4, { fill: '#c8c8c8', stroke: INK, sw: 0.7 }),
    circle(cx - rr * 0.35, cy - rr * 0.35, rr * 0.28, { fill: '#ffffff', opacity: 0.85 }),
    path(`M${cx - rr * 0.8} ${cy + rr * 0.2}q${rr * 0.8} ${rr * 0.5} ${rr * 1.6} 0`, { stroke: GOLD_SHADE, sw: 0.8 }),
  ].join('');
}
const goldDefs = (id = 'atGold') => defs(radial(id, 0, 0, 1, [[0, GOLD_LIGHT], [0.5, GOLD], [1, GOLD_SHADE]]).replace('gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1"', 'cx="0.38" cy="0.35" r="0.7"'));
export function treeBall(): string {
  return goldDefs() + box(BALL_BOX.x, BALL_BOX.y, goldBall(AT.ball.x, AT.ball.y, AT.ball.r));
}

/** Tiny mouse footprints in the dust, from the trunk to the pitch. */
export const TRACKS_BOX = B(1060, 326, 230, 44);
export function mouseTracks(): string {
  const s: string[] = [];
  for (let k = 0; k < 16; k++) {
    const u = k / 15;
    const x = 1072 + u * 206;
    const y = 340 + Math.sin(u * Math.PI * 1.5) * 8 + u * 12;
    const side = k % 2 ? 2.4 : -2.4;
    s.push(ellipse(x, y + side, 1.6, 1.1, { fill: '#6a4a3a', opacity: 0.55 }));
    s.push(circle(x + 1.6, y + side - 0.8, 0.5, { fill: '#6a4a3a', opacity: 0.55 }) + circle(x + 1.6, y + side + 0.8, 0.5, { fill: '#6a4a3a', opacity: 0.55 }));
  }
  return box(TRACKS_BOX.x, TRACKS_BOX.y, s.join(''));
}

// ---- the lights -----------------------------------------------------------------------

const BULB_COLORS = ['#ff4a4a', '#ffd23a', '#4ad85a', '#4aa8ff'];

/** The wire's anchors: up the post from the socket, zigzagging between the
 *  purlin and the rafters' tops, down along the hip into the mouse corner. */
const WIRE: Pt[] = [
  [326, 214],
  [326, 150],
  [430, 62],
  [540, 150],
  [652, 62],
  [766, 150],
  [824, 150],
  [884, 62],
  [990, 150],
  [1064, 70],
  [1150, 150],
  [1232, 132],
  [1300, 176],
  [1376, 214],
  [1420, 262],
];

/** Every bulb on the wire (with its colour index), along the sagging swags. */
const BULBS: Array<[number, number, number]> = (() => {
  const out: Array<[number, number, number]> = [];
  let c = 0;
  for (let i = 0; i < WIRE.length - 1; i++) {
    const [ax, ay] = WIRE[i];
    const [bx, by] = WIRE[i + 1];
    const sag = i === 0 ? 0 : 16;
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / 26));
    for (let k = 1; k <= n; k++) {
      const u = k / (n + 1);
      const x = ax + (bx - ax) * u;
      const y = ay + (by - ay) * u + sag * 4 * u * (1 - u);
      out.push([n1(x), n1(y), c++ % 4]);
    }
  }
  return out;
})();

/** Where the twinkling glows sit (a few of the bulbs). */
export const TWINKLES: Pt[] = [3, 9, 15, 22, 28, 34, 40].filter((i) => i < BULBS.length).map((i): Pt => [BULBS[i][0], BULBS[i][1]]);
export const TWINKLE_SIZE = 28;

function wirePath(): string {
  let d = `M${WIRE[0][0]} ${WIRE[0][1]}`;
  for (let i = 1; i < WIRE.length; i++) {
    const [ax, ay] = WIRE[i - 1];
    const [bx, by] = WIRE[i];
    const sag = i === 1 ? 0 : 32;
    d += `Q${n1((ax + bx) / 2)} ${n1((ay + by) / 2 + sag)} ${bx} ${by}`;
  }
  return d;
}

function bulbDefs(): string {
  return defs(...BULB_COLORS.map((c, i) => radial(`atHalo${i}`, 0, 0, 1, [[0, c, 0.7], [0.4, c, 0.28], [1, c, 0]]).replace('gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1"', 'cx="0.5" cy="0.5" r="0.5"')));
}

/** One bulb: a halo, a little green cap, the coloured glass with a shine. */
function fairyBulb(x: number, y: number, c: number, halo = true): string {
  const col = BULB_COLORS[c];
  return [
    halo ? circle(x, y + 4, 11, { fill: `url(#atHalo${c})` }) : '',
    rect(x - 1.6, y - 1, 3.2, 3, { fill: '#2f6a3a', stroke: INK, sw: 0.6 }),
    path(`M${x - 2.6} ${y + 2}q-1 5 2.6 7q3.6 -2 2.6 -7z`, { fill: col, stroke: INK, sw: 0.8 }),
    circle(x - 0.8, y + 4, 0.9, { fill: '#ffffff', opacity: 0.85 }),
  ].join('');
}

/** The fairy lights along the beams (on: `lightsOn`). */
export function fairyLights(): string {
  return [
    bulbDefs(),
    path(wirePath(), { stroke: '#1e4a26', sw: 2.2 }),
    path(wirePath(), { stroke: '#4a9a4a', sw: 0.8, opacity: 0.8 }),
    // The plug in the socket.
    inked(`M${AT.socket.x - 5} ${AT.socket.y - 6}h10v10h-10z`, '#f2f2ec', 1.2),
    ...BULBS.map(([x, y, c]) => fairyBulb(x, y, c)),
  ].join('');
}

/** One bulb flaring up (a twinkle). */
export function twinkle(i: number): string {
  const c = [0, 2, 1, 3, 0, 2, 1][i % 7];
  const col = BULB_COLORS[c];
  const h = TWINKLE_SIZE / 2;
  return defs(radial('atTw', h, h, h, [[0, '#ffffff', 0.95], [0.25, col, 0.6], [1, col, 0]])) + circle(h, h, h, { fill: 'url(#atTw)' });
}

/** The warm wash of the lights over the eaves (FRONT, faint). */
export function lightsGlow(): string {
  return [
    defs(linear('atWash', 300, 0, 420, 0, [[0, '#ffc870', 0], [1, '#ffc870', 1]])),
    rect(300, 0, AT.w - 300, AT.h, { fill: 'url(#atWash)' }),
  ].join('');
}

// ---- the dark ---------------------------------------------------------------------------

export const DARK_BOX = B(790, 0, 650, 450);

/** Right of the chimney before the lights: deep blue-black, the sheets and
 *  the tree as pale "ghosts" in it. */
export function darkness(): string {
  const s: string[] = [];
  s.push(defs(linear('atDarkEdge', 790, 0, 850, 0, [[0, '#0a0a1e', 0], [1, '#0a0a1e', 0.85]])));
  s.push(rect(790, 0, 60, AT.h, { fill: 'url(#atDarkEdge)' }));
  s.push(rect(850, 0, AT.w - 850, AT.h, { fill: '#0a0a1e', opacity: 0.85 }));
  const ghost = { fill: '#e8ecff', opacity: 0.2 };
  // Sheet A with its horns, sheet B, the tree, sheet C.
  s.push(path('M856 204q-12 -6 -10 -22q6 8 16 14zM888 204q12 -6 10 -22q-6 8 -16 14zM872 192q-18 0 -20 22q-2 24 -8 50q-8 40 -10 64q20 6 38 4q18 2 38 -4q-2 -24 -10 -64q-6 -26 -8 -50q-2 -22 -20 -22z', ghost));
  s.push(path('M1014 246q2 -10 14 -10h64q12 0 14 10l8 82q-54 6 -108 0z', ghost));
  s.push(path(`M1157 110l-10 30l6 -2l-14 40l8 -2l-20 50l10 -2l-24 60h88l-24 -60l10 2l-20 -50l8 2l-14 -40l6 2z`, { fill: '#c8e0d0', opacity: 0.1 }));
  s.push(path('M1200 328q-6 -40 4 -64q10 -22 30 -22q22 0 28 26q4 20 2 60q-32 6 -64 0z', ghost));
  s.push(path('M862 204q10 -8 20 0M1030 240h56M1214 254q14 -10 30 -2', { stroke: '#ffffff', sw: 2, opacity: 0.2 }));
  return box(DARK_BOX.x, DARK_BOX.y, s.join(''));
}

/** Seven pairs of round, cute eyes in the dark (each pair its own layer, so
 *  they blink one by one); the last is the matchbox door's warm light. */
export const EYES: Pt[] = [
  [1298, 288],
  [1332, 318],
  [1372, 278],
  [1412, 312],
  [952, 318],
  [1150, 318],
  [1230, 292],
];
export const EYE_SIZE = { w: 22, h: 12 };
export function eyePair(): string {
  const s: string[] = [];
  for (const ex of [5.5, 16.5]) {
    s.push(circle(ex, 6, 4.6, { fill: '#ffe04a', stroke: '#2a2a10', sw: 0.8 }));
    s.push(circle(ex + 0.4, 6.4, 2.6, { fill: '#1a1424' }));
    s.push(circle(ex - 1.2, 4.6, 1.1, { fill: '#ffffff' }));
  }
  return s.join('');
}
export const DOORGLOW_BOX = B(1292, 288, 26, 28);
export function doorGlow(): string {
  return [
    defs(radial('atDoor', 13, 14, 13, [[0, '#ffd27a', 0.9], [1, '#ffd27a', 0]])),
    circle(13, 14, 13, { fill: 'url(#atDoor)' }),
    inked('M8 20v-10q5 -5 10 0v10z', '#ffe8a0', 0.8),
    rect(9.6, 12, 6.8, 7, { fill: '#fff4c8' }),
  ].join('');
}

// ---- the evening -----------------------------------------------------------------------

/** That evening: a blue night wash, the window with the moon, the bulbs
 *  bright on top (FRONT; the wash is 35 %, the window and bulbs are not). */
export function evening(): string {
  const { cx, cy, glass } = AT.window;
  return [
    defs(
      linear('atNightSky', 0, 70, 0, 180, [[0, '#0c1440'], [0.7, '#1e2c68'], [1, '#34407a']]),
      `<clipPath id="atEveGlass"><circle cx="${cx}" cy="${cy}" r="${glass}"/></clipPath>`
    ),
    rect(0, 0, AT.w, AT.h, { fill: '#101a4a', opacity: 0.35 }),
    group(windowView(true), undefined, 'clip-path="url(#atEveGlass)"'),
    path(`M${cx - 3} ${cy - glass}h6v${glass * 2}h-6zM${cx - glass} ${cy - 3}h${glass * 2}v6h${-glass * 2}z`, { fill: '#5a3a20', stroke: INK, sw: 1.4 }),
    circle(cx, cy, 4.5, { fill: '#7a5230', stroke: INK, sw: 1.4 }),
    circle(cx, cy, glass, { fill: 'none', stroke: INK, sw: 2.2 }),
    bulbDefs(),
    ...BULBS.map(([x, y, c]) => fairyBulb(x, y, c)),
  ].join('');
}

// ---- the sunbeam --------------------------------------------------------------------------

/** The window's sunbeam, falling to the floor (FRONT, faint). */
export function sunbeam(): string {
  return [
    defs(
      linear('atBeam', 120, 120, 300, 440, [[0, '#fff0b0', 0.95], [0.6, '#ffd870', 0.75], [1, '#ffc050', 0.35]]),
      `<filter id="atBeamBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>`
    ),
    path('M80 110L170 92L380 440L170 450Z', { fill: 'url(#atBeam)', extra: 'filter="url(#atBeamBlur)"' }),
    path('M110 120L150 110L310 432L220 444Z', { fill: '#fff8d8', opacity: 0.5, extra: 'filter="url(#atBeamBlur)"' }),
  ].join('');
}

/** Dust specks floating in the sunbeam (an ambient lets them drift). */
export function specks(): string {
  const r = rng(131);
  const s: string[] = [];
  for (let k = 0; k < 40; k++) {
    const u = r();
    const t = r();
    const top: Pt = [80 + 90 * u, 110 - 18 * u];
    const bot: Pt = [170 + 210 * u, 450 - 10 * u];
    s.push(circle(top[0] + (bot[0] - top[0]) * t, top[1] + (bot[1] - top[1]) * t, 0.8 + r() * 1.4, { fill: '#fffbe0', opacity: 0.5 + r() * 0.5 }));
  }
  return s.join('');
}

/** Dust falling from the beams when Dad's high note shakes the house. */
export function beamDust(): string {
  const r = rng(141);
  const s: string[] = [];
  for (let k = 0; k < 70; k++) {
    const x = 200 + r() * 600;
    const y = 30 + r() * 220;
    s.push(circle(x, y, 0.8 + r() * 1.6, { fill: '#e8dcc4', opacity: 0.5 + r() * 0.5 }));
  }
  for (const [x, y] of [[300, 40], [430, 150], [540, 40], [650, 150], [470, 40]] as Pt[]) s.push(path(puff(x, y + 6, 20, 6, 6, x), { fill: '#e8dcc4', opacity: 0.45 }));
  return s.join('');
}

// ---- the mice (animation frames) ----------------------------------------------------------

export const MICE_BOX = B(1276, 296, 160, 96);

/** One of the mice: the cast's own mouse puppet, feet at (x, y). */
function miceMouse(x: number, y: number, pose: string, f: number, left: boolean, variant: 'side' | 'front' = 'side'): string {
  const art = MOUSE_ACTOR.draw(variant, pose, f);
  return left ? group(art, `translate(${n1(x + 32)} ${n1(y - 32)}) scale(-1 1)`) : group(art, `translate(${n1(x - 32)} ${n1(y - 32)})`);
}

/** Mouse football: four mice kick the ball across the pitch, two cheer. */
function miceFrame(f: number, gold: boolean): string {
  const s: string[] = [];
  if (gold) s.push(goldDefs('atGoldM'));
  // Two fans on the matchbox houses' doorsteps, hopping.
  const hop = [0, -3, 0, -2][f];
  s.push(miceMouse(54, 30 + hop, 'talk', f, false, 'front'));
  s.push(miceMouse(118, 30 - hop, 'talk', (f + 2) % 4, false, 'front'));
  // The ball shuttles between the two kickers.
  const bx = [34, 60, 96, 66][f];
  const by = [86, 80, 84, 78][f];
  // A goalie, a chaser, two kickers.
  s.push(miceMouse(146, 70, 'idle', f * 2, true));
  s.push(miceMouse(46 + f * 9, 66, 'walk', f, f > 1));
  s.push(miceMouse(22, 90, 'walk', (f + 1) % 4, false));
  s.push(miceMouse(110, 90, 'walk', (f + 3) % 4, true));
  if (gold) s.push(goldBall(bx, by - 5, 5).replace(/atGold/g, 'atGoldM'));
  else {
    s.push(group([ellipse(0, 0, 6, 3.2, { fill: '#4aa0f0', stroke: INK, sw: 1 }), path('M-3 -1h3', { stroke: '#ffffff', sw: 0.9 }), path('M0 -3.2v6.4', { stroke: '#2a6ab0', sw: 0.8 })], `translate(${bx} ${by - 4}) rotate(${f * 45})`));
  }
  // Speed lines behind the ball.
  s.push(path(`M${bx + (f < 2 ? -14 : 14)} ${by - 5}h${f < 2 ? 6 : -6}M${bx + (f < 2 ? -13 : 13)} ${by - 1}h${f < 2 ? 5 : -5}`, { stroke: '#ffffff', sw: 1, opacity: 0.7 }));
  return s.join('');
}

export const MICE_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({ key: `attic-miceball-${f}`, width: MICE_BOX.w, height: MICE_BOX.h, svg: miceFrame(f, false) }));
export const MICEGOLD_FRAMES: SvgImageAsset[] = [0, 1, 2, 3].map((f) => ({ key: `attic-micegold-${f}`, width: MICE_BOX.w, height: MICE_BOX.h, svg: miceFrame(f, true) }));

// ---- the singing plant (animation frames) --------------------------------------------------

/** The singing plant's frames: the plant as it is after the sting's last
 *  drop (`SPROUT_GROW` times as tall, from the frame's bottom), so the evening
 *  attic shows it the same after a reload. The sting shows it smaller until
 *  the drop (a transient scale, tweened back to 1). */
export const SPROUT_BOX = B(762, 230, 60, 144);
export const SPROUT_GROW = 1.15;

function sproutFrame(f: number): string {
  const grown = (x: string) => group(x, `translate(0 ${SPROUT_BOX.h}) scale(1 ${SPROUT_GROW}) translate(0 ${-SPROUT_BOX.h + 20})`);
  return grown(sproutDrawing(f));
}

/** The plant at its first size, in a 60×124 box. */
function sproutDrawing(f: number): string {
  const s: string[] = [];
  const cx = 30;
  // The stalk, curving up out of the bucket, two leaves.
  s.push(path(`M${cx} 94q-8 -24 2 -40q6 -10 -2 -22`, { stroke: INK, sw: 4.6 }));
  s.push(path(`M${cx} 94q-8 -24 2 -40q6 -10 -2 -22`, { stroke: '#4aa84a', sw: 2.6 }));
  s.push(inked(`M${cx - 2} 70q-18 -4 -22 -16q14 -2 22 10z`, '#5ac85a', 1.4));
  s.push(inked(`M${cx + 2} 58q16 -8 22 -2q-8 10 -22 6z`, '#5ac85a', 1.4));
  // Petals round a round face.
  const fy = 26 + (f ? -1 : 0);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + (f ? 0.12 : 0);
    s.push(group(inked('M0 -6q8 -10 0 -18q-8 8 0 18z', k % 2 ? '#ff8ab0' : '#ffd23a', 1.2), `translate(${n1(cx + Math.cos(a) * 8)} ${n1(fy + Math.sin(a) * 8)}) rotate(${n1((a * 180) / Math.PI + 90)})`));
  }
  s.push(circle(cx, fy, 10, { fill: '#ffe680', stroke: INK, sw: 1.6 }));
  s.push(path(`M${cx - 6} ${fy - 3}q2 -2 4 0M${cx + 2} ${fy - 3}q2 -2 4 0`, { stroke: INK, sw: 1.2 }));
  s.push(circle(cx - 6, fy + 2, 1.8, { fill: '#ff8ab0', opacity: 0.6 }) + circle(cx + 6, fy + 2, 1.8, { fill: '#ff8ab0', opacity: 0.6 }));
  if (f) s.push(ellipse(cx, fy + 4, 3, 3.4, { fill: '#8a2a3a', stroke: INK, sw: 1 }));
  else s.push(path(`M${cx - 3} ${fy + 3}q3 2 6 0`, { stroke: INK, sw: 1.2 }));
  // Two musical notes.
  const note = (x: number, y: number) => path(`M${x} ${y}v-9l6 -2v9`, { stroke: INK, sw: 1.2 }) + ellipse(x - 1.6, y, 2, 1.5, { fill: INK }) + ellipse(x + 4.4, y - 2, 2, 1.5, { fill: INK });
  s.push(f ? note(48, 14) + note(8, 8) : note(50, 18) + note(10, 12));
  return s.join('');
}

export const SPROUT_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `attic-sprout-${f}`, width: SPROUT_BOX.w, height: SPROUT_BOX.h, svg: sproutFrame(f) }));

// ---- staging props ------------------------------------------------------------------------

/** A drop of water (it falls from the damp spot into the bucket). */
export const DROP_SIZE = { w: 8, h: 12 };
export function drop(): string {
  return path('M4 1q-4 6 -3 8q1 2 3 2q2 0 3 -2q1 -2 -3 -8z', { fill: '#a8d8f0', stroke: '#3a6a8a', sw: 0.8 }) + circle(3, 7, 0.8, { fill: '#ffffff' });
}

/** The cuckoo, popping out of its little door. */
export const CUCKOO_BOX = B(AT.cuckoo.x - 10, AT.cuckoo.y - 22, 22, 18);
export function cuckooBird(): string {
  return [
    inked('M20 10h-6', '#7a4a24', 1.6),
    inked('M14 9q-2 -7 -8 -6q-4 2 -3 6q1 5 7 5q4 0 4 -5z', '#f2c43a', 1.2),
    inked('M3.4 6l-3.4 -1l3.4 3z', '#e8702a', 0.8),
    circle(6.4, 5.4, 0.9, { fill: INK }),
    path('M9 9q3 1 4 -2', { stroke: '#c8902a', sw: 1 }),
    path('M12 4q2 -3 4 -1', { stroke: '#e84a3a', sw: 1.4 }),
  ].join('');
}

/** A tangle of fairy lights (Kit and Wanda's knot). */
export const KNOT_SIZE = { w: 40, h: 30 };
function tangle(cx: number, cy: number, sc: number): string {
  const s: string[] = [];
  s.push(path(`M${cx - 14 * sc} ${cy}q${10 * sc} ${-16 * sc} ${20 * sc} ${-2 * sc}t${-12 * sc} ${10 * sc}t${16 * sc} ${-12 * sc}q${4 * sc} ${14 * sc} ${-14 * sc} ${12 * sc}t${-4 * sc} ${-14 * sc}`, { stroke: '#1e4a26', sw: 2 * sc }));
  s.push(path(`M${cx - 10 * sc} ${cy - 8 * sc}q${18 * sc} ${-6 * sc} ${16 * sc} ${14 * sc}q${-10 * sc} ${4 * sc} ${-18 * sc} ${-6 * sc}`, { stroke: '#2f6a3a', sw: 1.6 * sc }));
  const r = rng(151);
  for (let k = 0; k < 9; k++) {
    const bx = cx - 14 * sc + r() * 28 * sc;
    const by = cy - 11 * sc + r() * 20 * sc;
    s.push(group(fairyBulb(0, 0, k % 4, false), `translate(${n1(bx)} ${n1(by)}) rotate(${Math.floor(r() * 360)}) scale(${sc})`));
  }
  return s.join('');
}
export function knot(): string {
  return tangle(20, 16, 1);
}
export const KNOTGLOW_BOX = B(AT.socket.x - 48, 352, 96, 44);
export function knotGlow(): string {
  return [
    bulbDefs(),
    defs(radial('atKnotGlow', 48, 24, 48, [[0, '#fff0a0', 0.75], [0.5, '#ffb850', 0.35], [1, '#ffb850', 0]], 22)),
    ellipse(48, 24, 48, 22, { fill: 'url(#atKnotGlow)' }),
    ...[0, 1, 2, 3].map((c, k) => circle(36 + k * 8, 22 + (k % 2) * 4, 9, { fill: `url(#atHalo${c})` })),
    tangle(48, 24, 0.9),
  ].join('');
}

/** The album: the PHOTOS box's family photos, as a close-up (380×250,
 *  plus its drop shadow). */
export const ALBUM_BOX = B(300, 40, 390, 262);
function snap(x: number, y: number, w: number, h: number, rot: number, bg: string, inner: string[], caption: string, id: string): string {
  return group(
    [
      path(`M2 3h${w}v${h}h${-w}z`, { fill: '#000000', opacity: 0.22 }),
      inked(`M0 0h${w}v${h}h${-w}z`, '#fbf8f0', 1.4),
      `<clipPath id="${id}"><rect x="4" y="4" width="${w - 8}" height="${h - 22}"/></clipPath>`,
      rect(4, 4, w - 8, h - 22, { fill: bg }),
      group(inner, undefined, `clip-path="url(#${id})"`),
      rect(4, 4, w - 8, h - 22, { fill: 'none', stroke: '#c8c0b0', sw: 0.8 }),
      marker(w / 2, h - 6, caption, 12, '#2a2a6a'),
      // Photo corners.
      path(`M-2 8v-10h10zM${w + 2} 8v-10h-10zM-2 ${h - 8}v10h10zM${w + 2} ${h - 8}v10h-10z`, { fill: '#3a2a20' }),
    ],
    `translate(${x} ${y}) rotate(${rot})`
  );
}
function face(cx: number, cy: number, r: number, smile = true): string {
  return [
    circle(cx, cy, r, { fill: SKIN, stroke: INK, sw: 1.2 }),
    circle(cx - r * 0.35, cy - r * 0.1, r * 0.12, { fill: INK }),
    circle(cx + r * 0.35, cy - r * 0.1, r * 0.12, { fill: INK }),
    smile ? path(`M${cx - r * 0.35} ${cy + r * 0.3}q${r * 0.35} ${r * 0.3} ${r * 0.7} 0`, { stroke: INK, sw: 1 }) : '',
    circle(cx - r * 0.6, cy + r * 0.25, r * 0.16, { fill: '#f28bb8', opacity: 0.6 }),
    circle(cx + r * 0.6, cy + r * 0.25, r * 0.16, { fill: '#f28bb8', opacity: 0.6 }),
  ].join('');
}
export function album(): string {
  const s: string[] = [];
  s.push(goldDefs());
  s.push(path('M8 10h380v250h-380z', { fill: '#000000', opacity: 0.35 }));
  s.push(inked('M0 0h380v250h-380z', '#2f5a3a', 2.6));
  s.push(inked('M12 10h174v230h-174z', '#f4ecd6', 1.6));
  s.push(inked('M194 10h174v230h-174z', '#f4ecd6', 1.6));
  s.push(rect(176, 10, 28, 230, { fill: 'url(#atSpine)' }));
  s.push(defs(linear('atSpine', 176, 0, 204, 0, [[0, '#3a2a20', 0], [0.5, '#3a2a20', 0.4], [1, '#3a2a20', 0]])));
  // 1. Baby Kit with her toy elephant.
  s.push(snap(24, 20, 150, 104, -2, '#ffd0dc', [
    inked('M70 86q0 -22 28 -22q24 0 26 22z', '#9ab0d8', 1.4),
    inked('M88 66q-12 -10 -6 -18q10 2 10 14z', '#f4a6b8', 1.2),
    path('M118 76q16 4 12 -12', { stroke: INK, sw: 5 }) + path('M118 76q16 4 12 -12', { stroke: '#9ab0d8', sw: 3 }),
    circle(110, 70, 1.6, { fill: INK }),
    inked('M24 90q0 -24 22 -24q22 0 22 24z', '#ffffff', 1.4),
    face(46, 46, 20),
    path('M42 26q4 -10 10 -4q-6 0 -4 6', { fill: KIT_HAIR, stroke: '#c45f14', sw: 1 }),
    path('M64 78q8 -6 12 0', { stroke: SKIN, sw: 5 }),
  ], 'Kit, 1', 'atPh1'));
  // 2. Dad at sixteen, a Viking with a guitar.
  s.push(snap(26, 132, 148, 104, 2, '#2a2050', [
    path('M10 0l30 90M138 0l-30 90', { stroke: '#fff4a0', sw: 18, opacity: 0.25 }),
    inked('M50 90q0 -30 24 -30q24 0 24 30z', '#3a3a3a', 1.4),
    face(74, 46, 15),
    path('M59 44q-4 14 2 22M89 44q4 14 -2 22', { stroke: '#7a4a24', sw: 4 }),
    inked('M58 40q0 -18 16 -18q16 0 16 18z', '#c8ccd8', 1.4),
    inked('M58 36q-14 -4 -12 -20q6 8 14 12zM90 36q14 -4 12 -20q-6 8 -14 12z', '#f2ecd8', 1.2),
    group([inked('M-10 0q-4 -10 4 -14q6 -2 8 4q4 -6 10 -2q6 6 -2 14q-4 6 -10 4q-6 0 -10 -6z', RED, 1.4), inked('M2 -12l4 -30h4l-2 30z', '#f2c43a', 1)], 'translate(92 86) rotate(30)'),
    text(124, 30, '♪', { size: 16, fill: '#fff4a0', weight: 700 }),
  ], 'Dad, 16', 'atPh2'));
  // 3. Mum in her bus driver's cap, bus 30 behind her.
  s.push(snap(206, 18, 76, 96, 3, '#a8d8f0', [
    inked('M0 22h80v40h-80z', RED, 1.2),
    rect(4, 26, 14, 10, { fill: '#d8eef8' }) + rect(22, 26, 14, 10, { fill: '#d8eef8' }) + rect(56, 26, 14, 10, { fill: '#d8eef8' }),
    text(48, 34, '30', { size: 11, fill: '#ffe066', stroke: INK, sw: 1.2 }),
    inked('M16 80q0 -20 20 -20q20 0 20 20z', '#2b3a67', 1.2),
    face(36, 46, 12),
    inked('M24 40q12 -14 24 0z', '#2b3a67', 1.2),
    path('M22 40h28', { stroke: '#ffd34a', sw: 2 }),
  ], 'Mum', 'atPh3'));
  // 4. Grandma on skates with her trophy.
  s.push(snap(288, 22, 74, 92, -3, '#c8ecb0', [
    inked('M28 52h18l2 16h-22z', '#f28bb8', 1.2),
    path('M30 68l-3 8M44 68l3 8', { stroke: '#f28bb8', sw: 3.4 }),
    path('M20 78h12M40 78h12', { stroke: '#f08a2c', sw: 3 }),
    circle(23, 81, 1.6, { fill: INK }) + circle(29, 81, 1.6, { fill: INK }) + circle(43, 81, 1.6, { fill: INK }) + circle(49, 81, 1.6, { fill: INK }),
    face(37, 40, 10),
    circle(37, 28, 6, { fill: '#f2f2f2', stroke: INK, sw: 1 }),
    circle(34, 39, 3, { fill: 'none', stroke: '#e2302a', sw: 1 }) + circle(40, 39, 3, { fill: 'none', stroke: '#e2302a', sw: 1 }),
    path('M46 52l8 -12', { stroke: '#f28bb8', sw: 3.4 }),
    inked('M50 28h12q0 10 -6 12q-6 -2 -6 -12z', GOLD, 1.2) + inked('M54 40h4v4h-4zM52 44h8v3h-8z', GOLD, 1),
  ], 'Grandma', 'atPh4'));
  // 5. Grandpa in a party hat, his cake with the candles 8 and 0.
  s.push(snap(206, 124, 156, 112, 1, '#ffe2a0', [
    inked('M40 94q0 -28 30 -28q30 0 30 28z', '#3a8ad8', 1.4),
    face(70, 50, 16),
    path('M56 46q-6 -6 -2 -12M84 46q6 -6 2 -12', { stroke: '#f4f4f4', sw: 3 }),
    path('M62 56q8 4 16 0', { stroke: '#f4f4f4', sw: 3 }),
    circle(64, 47, 4, { fill: 'none', stroke: INK, sw: 1 }) + circle(76, 47, 4, { fill: 'none', stroke: INK, sw: 1 }),
    inked('M60 36l10 -26l10 26z', '#e8404a', 1.2),
    path('M64 26l10 4M62 32l14 2', { stroke: '#ffe04a', sw: 2 }),
    circle(70, 10, 2.6, { fill: '#ffe04a', stroke: INK, sw: 0.8 }),
    // The cake, in front of him.
    inked('M24 74h96v20h-96z', '#f6d0e0', 1.4),
    path('M24 78q8 6 16 0t16 0t16 0t16 0t16 0t16 0', { stroke: '#ffffff', sw: 3 }),
    inked('M52 74v-16h12v16zM80 74v-16h12v16z', '#ffffff', 1.2),
    text(58, 71, '8', { size: 13, fill: '#e8404a' }),
    text(86, 71, '0', { size: 13, fill: '#e8404a' }),
    path('M58 56q-3 -5 0 -9q3 4 0 9zM86 56q-3 -5 0 -9q3 4 0 9z', { fill: '#ffb030', stroke: '#e8702a', sw: 0.8 }),
  ], "Grandpa's birthday!", 'atPh5'));
  return s.join('');
}

/** What Number Seven brings: Dad's rubber duck, Grandma's old glasses, a gold chocolate paper. */
export const FETCH_SIZE = { w: 30, h: 24 };
export function fetchDuck(): string {
  return [
    inked('M6 22q-4 -10 4 -12q-2 -8 6 -9q8 0 7 8q6 -2 6 4q0 9 -10 9z', '#ffd23a', 1.4),
    inked('M22 8l6 1l-5 3z', '#f28a2a', 1),
    circle(19, 6, 1.2, { fill: INK }) + circle(18.6, 5.6, 0.4, { fill: '#ffffff' }),
    path('M8 16q5 3 10 0', { stroke: '#e8a020', sw: 1.2 }),
  ].join('');
}
export function fetchGlasses(): string {
  return [
    circle(9, 14, 7, { fill: '#e8f4ff', stroke: '#7a4a24', sw: 2.4, opacity: 0.95 }),
    circle(22, 14, 7, { fill: '#e8f4ff', stroke: '#7a4a24', sw: 2.4, opacity: 0.95 }),
    path('M15 13q1.5 -2 3 0M2 12l-2 -3M29 12l2 -3', { stroke: '#7a4a24', sw: 1.8 }),
    path('M6 11l3 -2M19 11l3 -2', { stroke: '#ffffff', sw: 1.2 }),
  ].join('');
}
export function fetchPaper(): string {
  return [
    inked('M4 14l4 -8l8 2l6 -4l5 8l-3 6l4 4l-8 2l-6 -2l-6 2z', GOLD, 1.2),
    path('M8 8l4 8l6 -6M14 18l6 -4', { stroke: GOLD_SHADE, sw: 0.9 }),
    path('M10 10l3 1M20 8l2 2', { stroke: GOLD_LIGHT, sw: 1.2 }),
  ].join('');
}

/** The gold ball rolling (A4b, the sting) and one green capsule rolling (the sting). */
export const BALLROLL_SIZE = 16;
export function ballRoll(): string {
  return goldDefs() + goldBall(8, 9, 6);
}
export const CAPSULE_SIZE = { w: 16, h: 10 };
export function capsuleRoll(): string {
  return [
    ellipse(8, 5, 7, 3.6, { fill: '#5ac85a', stroke: INK, sw: 1 }),
    path('M8 1.6v6.8', { stroke: '#2a8a3a', sw: 0.8 }),
    path('M4 3.6h3', { stroke: '#ffffff', sw: 1, opacity: 0.85 }),
  ].join('');
}

// ---- inventory icons (64×48, like the chapter-1 icons) ---------------------------------------

function iconFairyLights(): string {
  return [ellipse(32, 42, 20, 4, { fill: '#000000', opacity: 0.25 }), bulbDefs(), tangle(32, 24, 1.25)].join('');
}

function iconLongLights(): string {
  const s: string[] = [ellipse(32, 42, 24, 4, { fill: '#000000', opacity: 0.25 })];
  s.push(path('M8 30q10 -20 24 -6t24 -4q4 10 -6 14', { stroke: '#1e4a26', sw: 2.2 }));
  s.push(inked('M48 32h8v6h-8z', '#f2f2ec', 1.2) + path('M56 33.6h3M56 36.4h3', { stroke: '#c8c8c8', sw: 1.2 }));
  const pts: Pt[] = [[11, 25], [18, 17], [26, 18], [33, 25], [40, 24], [47, 19], [56, 22]];
  pts.forEach(([x, y], k) => s.push(fairyBulb(x, y, k % 4, false)));
  return s.join('');
}

function iconGoldBall(): string {
  return [ellipse(32, 42, 14, 3.4, { fill: '#000000', opacity: 0.25 }), goldDefs(), goldBall(32, 25, 13), path('M32 8q-4 -4 -1 -6', { stroke: '#c8c8c8', sw: 1.6 })].join('');
}

function iconSmallAgain(): string {
  return [
    ellipse(32, 42, 18, 3.4, { fill: '#000000', opacity: 0.25 }),
    group([ellipse(0, 0, 15, 7.6, { fill: '#4aa0f0', stroke: INK, sw: 2 }), path('M0 -7.6v15.2', { stroke: '#2a6ab0', sw: 1.4 }), path('M-9 -3h7', { stroke: '#ffffff', sw: 2, opacity: 0.85 })], 'translate(26 24) rotate(-18)'),
    path('M38 22q6 0 8 6', { stroke: '#e8dcc0', sw: 1.2 }),
    group([inked('M0 0h14v10h-14z', '#f6f0dc', 1.2), path('M2 3.4h9M2 6.6h6', { stroke: '#4a4a8a', sw: 0.9 })], 'translate(42 26) rotate(12)'),
  ].join('');
}

function iconPeanutCapsule(): string {
  return [
    ellipse(32, 42, 18, 3.4, { fill: '#000000', opacity: 0.25 }),
    group([
      inked('M-16 0q0 -9 8 -9q4 0 8 3q4 -3 8 -3q8 0 8 9q0 9 -8 9q-4 0 -8 -3q-4 3 -8 3q-8 0 -8 -9z', '#e8c98a', 2),
      path('M-10 -4q2 2 0 4M-4 4q2 -2 0 -4M6 -4q2 2 0 4M10 4q2 -2 0 -4', { stroke: '#b8925a', sw: 1.1 }),
      path('M-5 -5l10 10M5 -5l-10 10', { stroke: '#d02020', sw: 3 }),
    ], 'translate(32 24) rotate(-10)'),
  ].join('');
}

export const ATTIC_ICONS: SvgImageAsset[] = [
  { key: 'icon-fairylights', width: 64, height: 48, svg: iconFairyLights() },
  { key: 'icon-longlights', width: 64, height: 48, svg: iconLongLights() },
  { key: 'icon-goldball', width: 64, height: 48, svg: iconGoldBall() },
  { key: 'icon-smallagain', width: 64, height: 48, svg: iconSmallAgain() },
  { key: 'icon-peanutcapsule', width: 64, height: 48, svg: iconPeanutCapsule() },
];


// =====================================================================================
// Chapter 3 ("A Very Loud Problem", spec §2.3): Saturday morning. The plant
// from the drip bucket is a tree now — its stalk wraps the chimney like a
// scarf and goes out through a hole in the roof; one giant leaf lies on the
// hatch; the cuckoo clock talks. Every layer below is shown by `c3Started`
// (or a later chapter-3 flag) in `rooms/attic.ts`, so chapters 1 and 2 draw
// exactly as before.
// =====================================================================================

const PLANT = '#4aa84a';
const PLANT_DARK = '#2f7a36';
const PLANT_LIGHT = '#8ee07a';
const LEAF = '#5ac85a';
const LEAF_DARK = '#3a9a44';
const NOTE = '#ffd23a';

/** A thick, inked, cel-shaded stalk along a path (`w` px wide). */
function stalk(d: string, w: number, clip?: string): string {
  const c = clip ? `clip-path="url(#${clip})"` : undefined;
  return group(
    [
      path(d, { stroke: INK, sw: w + 4.4 }),
      path(d, { stroke: PLANT, sw: w }),
      group(path(d, { stroke: PLANT_DARK, sw: w * 0.34, opacity: 0.75 }), `translate(${n1(w * 0.3)} ${n1(w * 0.12)})`),
      group(path(d, { stroke: PLANT_LIGHT, sw: Math.max(2, w * 0.14), opacity: 0.8 }), `translate(${n1(-w * 0.26)} ${n1(-w * 0.06)})`),
    ],
    undefined,
    c
  );
}

/** A leaf from its base, `len` long, pointing at `deg` (0 = right, 90 = down);
 *  `wide` is its half-width. The lower half in shade, veins, a light rim. */
function bigLeaf(x: number, y: number, len: number, deg: number, wide = 0.42, seed = 1): string {
  const L = len;
  const W = len * wide;
  const r = rng(seed);
  const tipDrop = W * (0.15 + r() * 0.2);
  const outline = `M0 0C${n1(L * 0.22)} ${n1(-W * 1.1)} ${n1(L * 0.72)} ${n1(-W * 1.0)} ${n1(L)} ${n1(tipDrop)}C${n1(L * 0.7)} ${n1(W * 0.95)} ${n1(L * 0.24)} ${n1(W * 1.05)} 0 0z`;
  const lower = `M0 0Q${n1(L * 0.5)} ${n1(W * 0.1)} ${n1(L)} ${n1(tipDrop)}C${n1(L * 0.7)} ${n1(W * 0.95)} ${n1(L * 0.24)} ${n1(W * 1.05)} 0 0z`;
  const s: string[] = [];
  s.push(inked(outline, LEAF, 2.2));
  s.push(path(lower, { fill: LEAF_DARK, opacity: 0.55 }));
  s.push(path(`M${n1(L * 0.04)} 0Q${n1(L * 0.5)} ${n1(W * 0.1)} ${n1(L * 0.94)} ${n1(tipDrop)}`, { stroke: PLANT_DARK, sw: 1.6 }));
  for (let k = 1; k <= 4; k++) {
    const vx = L * (0.16 + k * 0.17);
    const vy = W * 0.1 * (vx / L);
    s.push(path(`M${n1(vx)} ${n1(vy)}q${n1(L * 0.08)} ${n1(-W * 0.4)} ${n1(L * 0.16)} ${n1(-W * 0.62)}`, { stroke: PLANT_DARK, sw: 1, opacity: 0.7 }));
    s.push(path(`M${n1(vx)} ${n1(vy)}q${n1(L * 0.08)} ${n1(W * 0.4)} ${n1(L * 0.14)} ${n1(W * 0.6)}`, { stroke: '#226a2a', sw: 1, opacity: 0.6 }));
  }
  s.push(path(`M${n1(L * 0.12)} ${n1(-W * 0.55)}Q${n1(L * 0.42)} ${n1(-W * 0.98)} ${n1(L * 0.7)} ${n1(-W * 0.72)}`, { stroke: PLANT_LIGHT, sw: 2, opacity: 0.85 }));
  return group(s, `translate(${n1(x)} ${n1(y)}) rotate(${n1(deg)})`);
}

/** A small yellow music note (the plant's "leaves" that sing). */
function plantNote(x: number, y: number, sc = 1, rot = 0, double = false): string {
  const s: string[] = [];
  if (double) {
    s.push(inked('M-1 0v-12l12 -3v12', 'none', 2.4));
    s.push(path('M-1 0v-12l12 -3v12', { stroke: NOTE, sw: 1.2 }));
    s.push(inked('M-1 -12l12 -3v3l-12 3z', NOTE, 1.2));
    s.push(group(inked('M0 0m-4 0a4 3 0 1 0 8 0a4 3 0 1 0 -8 0', NOTE, 1.4), 'translate(-4 0) rotate(-20)'));
    s.push(group(inked('M0 0m-4 0a4 3 0 1 0 8 0a4 3 0 1 0 -8 0', NOTE, 1.4), 'translate(8 -3) rotate(-20)'));
  } else {
    s.push(inked('M0 0v-13q5 2 7 6q-3 -2 -5 -2v9', NOTE, 1.3));
    s.push(group(inked('M0 0m-4 0a4 3 0 1 0 8 0a4 3 0 1 0 -8 0', NOTE, 1.4), 'translate(-3 0) rotate(-20)'));
  }
  s.push(circle(-5, -1.4, 1, { fill: '#fff8c8' }));
  return group(s, `translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${sc})`);
}

/** The giant plant (BEHIND, chapter 3): out of the drip bucket, once round
 *  the chimney like a scarf, up through a new hole in the roof; leaves the
 *  size of umbrellas; the flower head is outside, on the roof. */
export const PLANT3_BOX = B(700, 0, 190, 380);
export function plant3(): string {
  const { s0, s1, x1 } = AT.chimney;
  const { x, top } = AT.bucket;
  const s: string[] = [
    defs(
      linear('p3Sky', 0, 0, 0, 80, [[0, '#4aa2e2'], [0.6, '#9ad2f4'], [1, '#d8eef8']]),
      linear('p3Tin', 772, 0, 812, 0, [[0, '#a8b4c0'], [0.3, '#d8e0e8'], [0.7, '#8a96a4'], [1, '#5a6470']]),
      `<clipPath id="p3Band"><rect x="0" y="0" width="${x1 - 1}" height="450"/></clipPath>`,
      `<clipPath id="p3Up"><rect x="0" y="0" width="${s0 + 1}" height="450"/></clipPath>`
    ),
  ];
  // The hole in the roof: broken boards on both sides of the stack, sky.
  // The left one, where the stalk goes out, is broken through the top beam
  // too, up out of the picture.
  const holeL = wobble([[719, 0], [771, 0], [771, 74], [758, 80], [744, 70], [730, 62], [726, 42], [716, 20]], { seed: 301, wobble: 1.6 });
  const holeR = wobble([[819, 28], [846, 26], [872, 32], [866, 52], [850, 62], [834, 58], [819, 66]], { seed: 302, wobble: 1.6 });
  for (const h of [holeL, holeR]) {
    s.push(path(h, { fill: '#e2ac6c', stroke: '#e2ac6c', sw: 9 }));
    s.push(inked(h, 'url(#p3Sky)', 2.2));
  }
  s.push(path(puff(852, 40, 12, 5, 5, 303), { fill: '#ffffff', opacity: 0.9 }));
  s.push(path(puff(740, 46, 9, 4, 4, 304), { fill: '#ffffff', opacity: 0.85 }));
  // Splinters and two broken tiles at the edges.
  s.push(path('M730 62l-8 6M744 72l-4 9M760 80l2 8M834 58l-4 8M852 62l2 8M866 52l8 4M717 20l-8 -3M721 6l-7 2M726 42l-8 1', { stroke: '#8a5630', sw: 2 }));
  s.push(inked('M748 28l10 -2l2 7l-10 3z', '#b8573c', 1.2) + inked('M842 27l12 0l-2 7l-10 -1z', '#a84a34', 1.2));
  s.push(glow('p3SunGlow', 748, 50, 40, '#fff4c0', 0.5));
  // The stalk: up the front of the chimney breast, round it (the band
  // across the front goes behind its right edge)…
  s.push(stalk(`M${x} ${top + 4}C788 318 780 296 786 272`, 30));
  s.push(stalk('M786 272C798 250 818 238 846 226', 26, 'p3Band'));
  s.push(path(`M${x1 - 10} 222q6 2 9 -2v26q-4 0 -9 -6z`, { fill: '#1e3a1e', opacity: 0.35 }));
  // …and out from behind the stack on its left, up into the hole.
  s.push(stalk('M790 178C770 168 752 150 747 120C742 96 742 70 749 40', 23, 'p3Up'));
  // Its top runs on through the hole and out of the picture, with a young
  // leaf on the way out.
  s.push(stalk('M748 46C751 24 751 8 755 -24', 20, 'p3Up'));
  s.push(bigLeaf(750, 22, 32, -128, 0.38, 317));
  // The stack's left edge, in front of the stalk where it comes out from behind.
  s.push(rect(s0, 92, 7, 88, { fill: BRICK }) + path(`M${s0 + 1} 100h6M${s0 + 1} 112h6M${s0 + 1} 124h6M${s0 + 1} 136h6M${s0 + 1} 148h6M${s0 + 1} 160h6M${s0 + 1} 172h6`, { stroke: '#e8b090', sw: 1, opacity: 0.7 }));
  s.push(path(`M${s0} 90V182`, { stroke: INK, sw: 2.2 }));
  // The leaves (umbrellas), and the scarf's loose end over the right edge.
  s.push(bigLeaf(786, 292, 70, 166, 0.4, 311));
  s.push(bigLeaf(x1 - 4, 226, 54, 70, 0.36, 312));
  s.push(bigLeaf(750, 132, 66, 196, 0.42, 313));
  s.push(bigLeaf(748, 86, 76, -12, 0.36, 314));
  s.push(bigLeaf(744, 196, 36, 150, 0.4, 315));
  s.push(bigLeaf(s1 - 8, 238, 30, -40, 0.42, 316));
  // Little tendrils.
  s.push(path('M770 252q-12 -4 -10 -14q2 -8 8 -4', { stroke: INK, sw: 3.4 }) + path('M770 252q-12 -4 -10 -14q2 -8 8 -4', { stroke: PLANT, sw: 1.8 }));
  s.push(path('M742 104q-10 2 -12 -6q0 -6 6 -4', { stroke: INK, sw: 3.4 }) + path('M742 104q-10 2 -12 -6q0 -6 6 -4', { stroke: PLANT, sw: 1.8 }));
  // The bucket is a flower pot now: earth, roots over the rim, its front rim
  // drawn again over the stalk.
  s.push(ellipse(x, top + 1, 16, 3.4, { fill: '#5a3a22' }));
  s.push(path(`M${x - 14} ${top + 1}q-6 6 -2 12M${x + 12} ${top + 2}q8 4 6 12M${x - 4} ${top + 3}q-2 6 2 10`, { stroke: INK, sw: 3.2 }));
  s.push(path(`M${x - 14} ${top + 1}q-6 6 -2 12M${x + 12} ${top + 2}q8 4 6 12M${x - 4} ${top + 3}q-2 6 2 10`, { stroke: '#7a9a3a', sw: 1.6 }));
  s.push(path(`M${x - 20} ${top}A20 4.4 0 0 0 ${x + 20} ${top}`, { stroke: INK, sw: 4.6 }) + path(`M${x - 20} ${top}A20 4.4 0 0 0 ${x + 20} ${top}`, { stroke: '#8a96a4', sw: 2.4 }));
  s.push(path(`M${x - 12} ${top + 3.6}q8 1.4 16 0.6`, { stroke: '#d8e0e8', sw: 1, opacity: 0.8 }));
  return box(PLANT3_BOX.x, PLANT3_BOX.y, s.join(''));
}

/** The plant's yellow notes, stuck to the stalk (an ambient bobs them). */
export function plantNotes(): string {
  const s = [
    plantNote(800, 300, 1, -8),
    plantNote(818, 252, 0.9, 10, true),
    plantNote(735, 160, 1, -14),
    plantNote(766, 108, 0.85, 8),
    plantNote(728, 78, 1, -6, true),
  ];
  return box(PLANT3_BOX.x, PLANT3_BOX.y, s.join(''));
}

/** The side shoot along the floor, from the bucket to the hatch (BEHIND). */
export const SHOOT_BOX = B(290, 334, 500, 36);
export function shoot(): string {
  const d = 'M776 342q-10 4 -14 14q-40 6 -90 2q-60 -6 -120 1q-70 6 -130 0q-60 -5 -114 3';
  const s: string[] = [path(d, { stroke: INK, sw: 7 }), path(d, { stroke: PLANT, sw: 4.4 }), path(d, { stroke: PLANT_LIGHT, sw: 1.2, opacity: 0.7 })];
  for (const [lx, ly, deg, len, seed] of [[690, 356, -150, 18, 321], [560, 357, -30, 16, 322], [440, 357, -160, 18, 323], [362, 358, -40, 14, 324]] as Array<[number, number, number, number, number]>) {
    s.push(bigLeaf(lx, ly, len, deg, 0.42, seed));
  }
  return box(SHOOT_BOX.x, SHOOT_BOX.y, s.join(''));
}

/** The giant leaf, lying on the hatch like a green blanket (depth 405). */
export const LEAF_BOX = B(196, 330, 128, 96);
export function leaf(): string {
  const s: string[] = [];
  s.push(ellipse(256, 421, 62, 6, { fill: '#24100c', opacity: 0.3 }));
  // Its stem from the floor shoot, then the leaf: the tip on the left, the
  // edges curling up a little.
  s.push(path('M306 360q8 6 8 16', { stroke: INK, sw: 7 }) + path('M306 360q8 6 8 16', { stroke: PLANT, sw: 4.4 }));
  const outline = 'M314 380C306 354 258 344 226 356C210 362 200 374 196 392C206 408 236 424 268 424C296 424 318 404 314 380Z';
  s.push(inked(outline, LEAF, 2.6));
  // The shaded lower half (below the midrib), and the lit upper rim.
  s.push(path('M314 380C318 404 296 424 268 424C236 424 206 408 196 392Q256 398 314 380Z', { fill: LEAF_DARK, opacity: 0.55 }));
  s.push(inked('M300 362C276 350 244 350 226 358C214 364 206 372 202 382C214 372 232 364 252 362C272 360 288 362 300 362Z', '#a8e890', 1.3));
  s.push(path('M204 404q18 14 52 18q-30 0 -48 -10z', { fill: '#a8e890', opacity: 0.7 }));
  // The midrib and the veins.
  s.push(path('M314 380Q258 392 198 392', { stroke: PLANT_DARK, sw: 2.2 }));
  for (const [vx, vy] of [[292, 385], [268, 389], [244, 391], [222, 392]] as Pt[]) {
    s.push(path(`M${vx} ${vy}q-6 -12 -14 -22`, { stroke: PLANT_DARK, sw: 1.2, opacity: 0.8 }));
    s.push(path(`M${vx} ${vy}q-6 12 -14 24`, { stroke: '#226a2a', sw: 1.2, opacity: 0.7 }));
  }
  s.push(path('M292 368q-26 -8 -56 -2', { stroke: PLANT_LIGHT, sw: 2.4, opacity: 0.9 }));
  // A drop of dew, and a note stuck on it.
  s.push(ellipse(236, 374, 3.4, 2.6, { fill: '#d8f4ff', stroke: '#3a8aa8', sw: 0.9 }) + circle(235, 373, 0.9, { fill: '#ffffff' }));
  s.push(plantNote(282, 404, 0.8, 14));
  return box(LEAF_BOX.x, LEAF_BOX.y, s.join(''));
}

/** The same leaf rolled up off the hatch, left of the mirror: a happy fern
 *  curl, the shoot running on along the floor to it (BEHIND, `c3HatchFree`). */
export const LEAFUP_BOX = B(150, 232, 162, 134);
export function leafUp(): string {
  const s: string[] = [];
  const d = 'M306 360q-50 -6 -104 0';
  s.push(path(d, { stroke: INK, sw: 7 }) + path(d, { stroke: PLANT, sw: 4.4 }));
  s.push(ellipse(196, 360, 16, 3.6, { fill: '#24100c', opacity: 0.3 }));
  // The stem up the knee wall, and the leaf rolled into a big spiral.
  s.push(stalk('M200 360C190 336 206 312 196 290', 8));
  s.push(inked('M196 292c-22 2 -36 -14 -32 -32c4 -20 30 -28 46 -16c14 10 10 32 -6 34c-12 2 -20 -10 -14 -18c4 -6 12 -4 12 2', LEAF, 2.6));
  s.push(path('M196 292c-22 2 -36 -14 -32 -32c4 -20 30 -28 46 -16c14 10 10 32 -6 34c-12 2 -20 -10 -14 -18c4 -6 12 -4 12 2', { stroke: LEAF_DARK, sw: 7, opacity: 0.35 }));
  s.push(path('M172 256c6 -12 22 -16 34 -8', { stroke: PLANT_LIGHT, sw: 2.2, opacity: 0.9 }));
  s.push(path('M168 268q-8 4 -10 12M222 266q8 4 8 12', { stroke: INK, sw: 3.2 }) + path('M168 268q-8 4 -10 12M222 266q8 4 8 12', { stroke: PLANT, sw: 1.6 }));
  s.push(plantNote(228, 248, 0.8, 12));
  return box(LEAFUP_BOX.x, LEAFUP_BOX.y, s.join(''));
}

/** The warm sunbeam from the roof hole onto the floor by the chimney (FRONT). */
export const ROOFBEAM_BOX = B(600, 20, 380, 430);
export function roofBeam(): string {
  return box(ROOFBEAM_BOX.x, ROOFBEAM_BOX.y, [
    defs(
      linear('p3Beam', 760, 40, 800, 440, [[0, '#fff2b8', 0.95], [0.6, '#ffd870', 0.7], [1, '#ffc050', 0.3]]),
      `<filter id="p3BeamBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter>`
    ),
    path('M726 40L770 36L930 440L660 446Z', { fill: 'url(#p3Beam)', extra: 'filter="url(#p3BeamBlur)"' }),
    path('M740 44L760 42L850 436L740 440Z', { fill: '#fff8d8', opacity: 0.5, extra: 'filter="url(#p3BeamBlur)"' }),
  ].join(''));
}

/** The chapter-3 capsule tin: six slots in a row — GROW-A-PET (Peanut's,
 *  empty), SMALL-AGAIN,
 *  SINGING PLANT (its card still in the slot), TALK-A-LOT (a pink ring where
 *  the pink-and-white capsule was), TURBO HAIR (orange, until taken),
 *  GROW-A-PET XXL (huge, purple). */
function capsuleTinC3(hair: boolean, xxl = true): string {
  const { x, y } = AT.tin;
  const s: string[] = [];
  const w = 80;
  const x0 = x - w / 2;
  // The lid stands open behind.
  s.push(inked(`M${x0 + 2} ${y - 14}q${w / 2 - 2} -16 ${w - 4} 0l-2 -13q${-w / 2 + 4} -14 ${-w + 8} 0z`, '#e84a3a', 1.6));
  s.push(rect(x0 + 10, y - 25, w - 20, 5, { fill: '#f6ecd2', opacity: 0.85 }));
  s.push(print(x, y - 21, 'CAPSULES', 4.4, RED, w - 26));
  s.push(inked(`M${x0} ${y - 12}h${w}v26h${-w}z`, RED, 2));
  s.push(path(`M${x0 + 4} ${y - 4}v16`, { stroke: '#ff8a6a', sw: 2, opacity: 0.6 }));
  s.push(inked(`M${x0 + 2} ${y - 12}h${w - 4}l-3 6h${-w + 10}z`, '#f6ecd2', 1.2));
  const slots: Array<{ label: string; cap?: string }> = [
    { label: 'GROW-A-PET' },
    { label: 'SMALL-AGAIN' },
    { label: 'PLANT' },
    { label: 'TALK-A-LOT' },
    { label: 'TURBO HAIR', cap: hair ? '#f2902a' : undefined },
    { label: 'XXL', cap: '#9a5ad8' },
  ];
  const sw = 11.8;
  slots.forEach((sl, k) => {
    const sx = x0 + 4 + k * (sw + 0.6);
    const sy = y - 4;
    s.push(rect(sx, sy, sw, 9, { fill: '#5a1a14', stroke: INK, sw: 0.6 }));
    s.push(print(sx + sw / 2, sy + 13.6, sl.label, 2.6, '#f6ecd2', sw - 2));
    if (k === 3) s.push(ellipse(sx + sw / 2, sy + 4.5, 4.6, 2.4, { fill: 'none', stroke: '#ff9ac8', sw: 0.9, opacity: 0.8 }));
  });
  const slotX = (k: number) => x0 + 4 + k * (sw + 0.6) + sw / 2;
  // The SINGING PLANT card, sticking up out of its slot.
  s.push(group([inked('M-5 0v-13h10v13z', '#fffaf0', 1), path('M-3 -10h6M-3 -7.4h6M-3 -4.8h4', { stroke: '#7a8aa8', sw: 0.6 }), path('M2 -3q-2 -3 0 -5q2 2 0 5z', { fill: PLANT })], `translate(${n1(slotX(2))} ${y - 1}) rotate(-8)`));
  if (hair) {
    const hx = slotX(4);
    s.push(ellipse(hx, y + 0.6, 5.2, 3, { fill: '#f2902a', stroke: INK, sw: 0.9 }) + path(`M${n1(hx - 3.4)} ${y - 0.6}h4`, { stroke: '#ffe0b0', sw: 0.9 }));
    s.push(path(`M${n1(hx + 2)} ${y - 1.6}q2 -4 0 -6M${n1(hx + 4)} ${y - 1}q3 -3 2 -6`, { stroke: '#e86a1a', sw: 0.9 }));
  }
  // GROW-A-PET XXL: too big for its slot. In chapter 4 (`xxl` false) the
  // slot is empty, and Grandpa's little white card with a purple elephant
  // stands in it.
  const gx = slotX(5);
  if (xxl) s.push(group([inked('M-9 -4q0 -5 5 -5h8q5 0 5 5v1q0 5 -5 5h-8q-5 0 -5 -5z', '#9a5ad8', 1.2), path('M-6 -6h6', { stroke: '#e8c8ff', sw: 1.2 }), path('M0 -9v11', { stroke: '#6a2aa8', sw: 0.8 })], `translate(${n1(gx)} ${y - 1}) rotate(-14)`));
  else s.push(xxlCard(gx, y));
  s.push(path(`M${x0 + w} ${y + 4}q-4 0 -5 3q1 3 -1 5h6z`, { fill: '#1a0c08', stroke: INK, sw: 0.8 }));
  return s.join('');
}

export function trayC3(hair: boolean): string {
  return box(TRUNK_BOX.x, TRUNK_BOX.y, trunkOpenArt(capsuleTinC3(hair)));
}

/** The box "DAD" open (`c3BoxOpened`): the cut tape hangs, the flaps are
 *  propped up, inside glints gold, Dad's school report sticks out. */
export const DADOPEN_BOX = B(370, 146, 116, 110);
export function dadOpen(): string {
  const s: string[] = [];
  // The flaps, standing up and back.
  s.push(inked('M386 192l-14 -30l30 -6l10 34z', CARD_LIGHT, 1.8));
  s.push(path('M378 168l24 -6', { stroke: '#a8783a', sw: 1, opacity: 0.7 }));
  s.push(inked('M470 192l12 -32l-30 -6l-8 36z', CARD, 1.8));
  s.push(path('M474 172l-24 -6', { stroke: '#a8783a', sw: 1, opacity: 0.7 }));
  // The dark inside.
  s.push(inked('M386 192l4 -8h76l4 8z', '#3a2010', 1.6));
  // Dad's school report, sticking out: "English: 4/10".
  s.push(group([inked('M0 0h26v-30h-26z', '#fffaf0', 1.2), path('M3 -25h20M3 -21h16M3 -17h20', { stroke: '#8a9ab8', sw: 0.8 }), print(13, -5, '4/10', 8, '#d02020', 20)], 'translate(434 192) rotate(8)'));
  // A gold glint.
  s.push(path('M404 180l2 -6l2 6l6 2l-6 2l-2 6l-2 -6l-6 -2z', { fill: GOLD_LIGHT, stroke: GOLD_SHADE, sw: 0.8 }));
  s.push(circle(414, 186, 1.4, { fill: GOLD_LIGHT }));
  // The cut tape, dangling.
  s.push(tape([[386, 194], [380, 208]], 7) + tape([[470, 196], [476, 210]], 7) + tape([[428, 186], [424, 172]], 8));
  return box(DADOPEN_BOX.x, DADOPEN_BOX.y, s.join(''));
}

/** The cuckoo clock's face at seven o'clock (chapter 3: the clock runs). */
export const CLOCK7_BOX = B(AT.cuckoo.x - 13, AT.cuckoo.y - 6, 26, 26);
export function clock7(): string {
  const { x } = AT.cuckoo;
  const y = AT.cuckoo.y + 7;
  const s: string[] = [circle(x, y, 10.5, { fill: '#f6ecd2', stroke: INK, sw: 1.6 })];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(circle(x + Math.sin(a) * 8, y - Math.cos(a) * 8, k % 3 ? 0.5 : 0.9, { fill: INK }));
  }
  const ha = (7 / 12) * Math.PI * 2;
  s.push(line([x, y], [x + Math.sin(ha) * 5.4, y - Math.cos(ha) * 5.4], INK, 1.8));
  s.push(line([x, y], [x, y - 7.6], INK, 1.3));
  s.push(circle(x, y, 1.2, { fill: '#c8902a' }));
  return box(CLOCK7_BOX.x, CLOCK7_BOX.y, s.join(''));
}

/** The cuckoo of chapter 3 (staging): a round wooden bird, painted orange
 *  and brown, a chipped beak, big surprised eyes, on its little stick. It
 *  springs out of the clock's door towards the viewer (the layer scales up
 *  round `CUCKOO3_PIVOT`, the door, and shifts by `CUCKOO3_OUT`), facing
 *  into the room, where Kit is; alpha 0 while it is in. */
export const CUCKOO3_BOX = B(0, 94, 72, 54);
export const CUCKOO3_PIVOT = { x: 32, y: 126 };
/** The bird's shift when out (it also grows from `CUCKOO3_IN` to 1). */
export const CUCKOO3_OUT = { x: 4, y: 1 };
export const CUCKOO3_IN = 0.3;
export function cuckoo3(): string {
  // Drawn small round (0, 0), facing right, then 1.5 times as big.
  const s: string[] = [];
  // The stick, back into the door.
  s.push(inked('M-16 1h12v3h-12z', '#7a4a24', 1));
  // The tail.
  s.push(inked('M-6 -4q-8 -6 -10 -2q2 4 10 6z', '#7a3a14', 1.2));
  s.push(circle(0, 0, 9, { fill: '#e8862a', stroke: INK, sw: 1.8 }));
  // The wing.
  s.push(path('M-1 1q-5 -2 -7 3q3 5 9 4q2 -4 -2 -7z', { fill: '#8a4a1e', stroke: INK, sw: 1 }));
  s.push(path('M-6 5q6 4 12 0', { stroke: '#b05a18', sw: 1.2, opacity: 0.8 }));
  s.push(path('M0 -7q2 -1 4 0', { stroke: '#ffc890', sw: 1.4, opacity: 0.9 }));
  // The chipped beak, open (it is always talking).
  s.push(inked('M8 -2l9 0.6l-2.6 1.6l2 1.2l-8.4 1.4z', '#f2c43a', 1.2));
  s.push(path('M9 0.6l5 0.3', { stroke: '#a8721a', sw: 0.8 }));
  // Big surprised eyes.
  for (const [ex, er] of [[4, 3.6], [-2.6, 3.2]] as Array<[number, number]>) {
    s.push(circle(ex, -3, er, { fill: '#ffffff', stroke: INK, sw: 1 }));
    s.push(circle(ex + 0.6, -3, er * 0.36, { fill: INK }));
    s.push(circle(ex + 1.2, -4, 0.6, { fill: '#ffffff' }));
  }
  s.push(path('M7 -8l-2 -2M-4 -8l-2 -2', { stroke: INK, sw: 1 }));
  return box(CUCKOO3_BOX.x, CUCKOO3_BOX.y, group(s, `translate(${CUCKOO3_PIVOT.x + 2} ${CUCKOO3_PIVOT.y - 4}) scale(1.5)`));
}

/** The clock's little doors, open (staging, while the bird is out). */
export const CUCKOODOORS_BOX = B(AT.cuckoo.x - 12, AT.cuckoo.y - 16, 24, 13);
export function cuckooDoors(): string {
  const { x } = AT.cuckoo;
  const y = AT.cuckoo.y;
  const s = [
    inked(`M${x - 6} ${y - 14}h12v9h-12z`, '#1e0e06', 1.2),
    inked(`M${x - 6} ${y - 14}l-5 -1v11l5 -1z`, '#7a4622', 1),
    inked(`M${x + 6} ${y - 14}l5 -1v11l-5 -1z`, '#6a3a1c', 1),
  ];
  return box(CUCKOODOORS_BOX.x, CUCKOODOORS_BOX.y, s.join(''));
}

/** A twinkle on the hatch: sparkles and a puff of dust (the idle nudge). */
export const HATCHTWINKLE_BOX = B(190, 326, 140, 104);
export function hatchTwinkle(): string {
  const s: string[] = [path(puff(258, 392, 46, 14, 7, 341), { fill: '#f4e8c8', opacity: 0.55 })];
  const star = (cx: number, cy: number, r: number) =>
    path(`M${cx} ${cy - r}L${cx + r * 0.28} ${cy - r * 0.28}L${cx + r} ${cy}L${cx + r * 0.28} ${cy + r * 0.28}L${cx} ${cy + r}L${cx - r * 0.28} ${cy + r * 0.28}L${cx - r} ${cy}L${cx - r * 0.28} ${cy - r * 0.28}Z`, { fill: '#fff6c0', stroke: '#e8b830', sw: 1 });
  for (const [cx, cy, r] of [[214, 366, 9], [300, 362, 7], [262, 352, 11], [228, 414, 6], [304, 410, 8], [246, 388, 5]] as Array<[number, number, number]>) s.push(star(cx, cy, r));
  return box(HATCHTWINKLE_BOX.x, HATCHTWINKLE_BOX.y, s.join(''));
}

/** The black over the whole attic during the chapter card (FRONT, last). */
export function blackout(): string {
  return rect(0, 0, AT.w, AT.h, { fill: '#000000' });
}

/** The band photo close-up (§6.4b, the cast's art in `bandphoto.ts`):
 *  folded (its left half), its right half alone (it unfolds from the crease:
 *  the layer scales out from its left edge), and open. FRONT staging layers,
 *  drawn at 0.8 of the cast's size: it fits in one half of the picture, so
 *  Kit stays in view beside it. */
const PHOTO_SCALE = 0.8;
export const PHOTO_CLOSE = { w: Math.round(PHOTO_W * PHOTO_SCALE), h: Math.round(PHOTO_H * PHOTO_SCALE), fold: Math.round(PHOTO_FOLD_X * PHOTO_SCALE) };
const photoScaled = (body: string): string => group(body, `scale(${PHOTO_SCALE})`);
export const photoFolded = (): string => photoScaled(photoClose(false));
export const photoOpen = (): string => photoScaled(photoClose(true));
export function photoRight(): string {
  return (
    defs(`<clipPath id="p3PhotoRight"><rect x="${PHOTO_FOLD_X}" y="0" width="${PHOTO_W - PHOTO_FOLD_X}" height="${PHOTO_H}"/></clipPath>`) +
    photoScaled(group(group(photoClose(true), undefined, 'clip-path="url(#p3PhotoRight)"'), `translate(${-PHOTO_FOLD_X} 0)`))
  );
}

// ---- chapter 4: the attic at 4.20 pm, in the rain (chapter4-spec.md §2.4) ----------------

/** Grandpa's little card in the empty XXL slot: white, with a purple elephant. */
function xxlCard(x: number, y: number): string {
  const s: string[] = [inked('M-6 1v-15h12v15z', '#fffaf0', 1)];
  // The purple elephant: a round body, a big ear, a curled trunk, two legs.
  s.push(inked('M-3.4 -4.6q0 -4.4 3.6 -4.4q3.4 0 3.4 3.6q0 2.4 -1.6 2.8h-4q-1.4 0 -1.4 -2z', '#9a5ad8', 0.6));
  s.push(path('M-3.2 -6.4q-2.6 0.2 -2.6 2.4q0 1.8 1.4 2.4', { stroke: '#6a2aa8', sw: 0.9 }));
  s.push(path('M-1 -6.6q1 -1.6 2.4 -0.6q0.6 1.6 -0.8 2.2z', { fill: '#c49ae8', stroke: '#6a2aa8', sw: 0.4 }));
  s.push(path('M-2.4 -2.4v1.8M1.6 -2.4v1.8', { stroke: '#6a2aa8', sw: 0.9 }));
  s.push(circle(-1.8, -6.2, 0.45, { fill: INK }));
  s.push(print(0, -10.6, 'XXL', 2.8, '#9a5ad8', 8));
  return group(s, `translate(${n1(x)} ${n1(y - 1)}) rotate(-7)`);
}

/** The tin in chapter 4 (`tin4`): open, the XXL slot empty, the card in it;
 *  TURBO HAIR is gone (chapter 3). The `tray` layer's chapter-4 state. */
export function trayC4(): string {
  return box(TRUNK_BOX.x, TRUNK_BOX.y, trunkOpenArt(capsuleTinC3(false, false)));
}
/** The card in the XXL slot (the `card4` hotspot's box). */
export const CARD4_BOX = B(1081, 226, 22, 24);

/** The cuckoo clock's face at twenty past four (chapter 4). */
export function clock420(): string {
  const { x } = AT.cuckoo;
  const y = AT.cuckoo.y + 7;
  const s: string[] = [circle(x, y, 10.5, { fill: '#f6ecd2', stroke: INK, sw: 1.6 })];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(circle(x + Math.sin(a) * 8, y - Math.cos(a) * 8, k % 3 ? 0.5 : 0.9, { fill: INK }));
  }
  const ha = ((4 + 20 / 60) / 12) * Math.PI * 2;
  const ma = (20 / 60) * Math.PI * 2;
  s.push(line([x, y], [x + Math.sin(ha) * 5.2, y - Math.cos(ha) * 5.2], INK, 1.8));
  s.push(line([x, y], [x + Math.sin(ma) * 7.6, y - Math.cos(ma) * 7.6], INK, 1.3));
  s.push(circle(x, y, 1.2, { fill: '#c8902a' }));
  return box(CLOCK7_BOX.x, CLOCK7_BOX.y, s.join(''));
}

/** Where the mice's floor door is (the Attic Stairs come up here). */
export const MOUSEDOOR = { x: 1304, y: 394 };

/** Fresh muddy mouse footprints (`prints`): from the trunk across the floor
 *  to the mouse corner's floor door, and beside them the faint purple smear
 *  of a capsule rolled along. */
export const PRINTS_BOX = B(1060, 326, 262, 78);
export function prints(): string {
  const s: string[] = [];
  const at = (u: number): Pt => [1072 + u * (MOUSEDOOR.x - 10 - 1072), 342 + Math.sin(u * Math.PI * 1.2) * 9 + u * u * (MOUSEDOOR.y - 2 - 342)];
  // The capsule's smear: a soft purple stripe that wobbles along.
  const smear: Pt[] = [];
  for (let k = 0; k <= 12; k++) {
    const [x, y] = at(k / 12);
    smear.push([x + 3, y + 7 + Math.sin(k * 1.7) * 1.4]);
  }
  s.push(path(poly(smear, false), { stroke: '#9a5ad8', sw: 3.4, opacity: 0.22 }));
  s.push(path(poly(smear, false), { stroke: '#c49ae8', sw: 1.2, opacity: 0.3 }));
  const r = rng(411);
  for (let k = 0; k < 26; k++) {
    const u = k / 25;
    const [x, y] = at(u);
    const side = k % 2 ? 2.8 : -2.8;
    const mud = { fill: '#2e1a0e', opacity: 0.78 + r() * 0.18 };
    s.push(ellipse(x, y + side, 2.6, 1.7, mud));
    s.push(circle(x + 2.8, y + side - 1.4, 0.8, mud) + circle(x + 3.2, y + side, 0.8, mud) + circle(x + 2.8, y + side + 1.4, 0.8, mud));
    s.push(ellipse(x - 0.4, y + side - 0.5, 1.2, 0.5, { fill: '#8a6040', opacity: 0.5 }));
    if (k % 4 === 2) s.push(ellipse(x - 3, y + side + 0.8, 2, 0.8, { fill: '#4a2e1c', opacity: 0.5 }));
  }
  return box(PRINTS_BOX.x, PRINTS_BOX.y, s.join(''));
}

/** The mice's sign (`micesign`, depth 396): a torn postage stamp on a
 *  matchstick, crooked mouse letters across it. */
export const MICESIGN_BOX = B(1246, 312, 48, 88);
export function miceSign(): string {
  const s: string[] = [shadow(1268, 396, 8, 2, 0.3)];
  // The matchstick, its red head down in the floor crack.
  s.push(inked('M1266.4 396v-58h3.2v58z', '#e8c890', 1.2));
  s.push(path('M1268.6 392v-52', { stroke: '#fff0c8', sw: 0.8, opacity: 0.7 }));
  s.push(ellipse(1268, 396, 3, 1.6, { fill: '#c83a2a', stroke: INK, sw: 0.8 }));
  // The stamp: perforated edges, one corner torn off.
  const x0 = 1250, y0 = 318, w = 38, h = 28;
  const edge: Pt[] = [];
  const perf = (ax: number, ay: number, bx: number, by: number, n: number) => {
    for (let k = 0; k < n; k++) {
      const u0 = k / n, u1 = (k + 0.5) / n;
      edge.push([ax + (bx - ax) * u0, ay + (by - ay) * u0]);
      const mx = ax + (bx - ax) * u1, my = ay + (by - ay) * u1;
      const nx = -(by - ay) / Math.hypot(bx - ax, by - ay), ny = (bx - ax) / Math.hypot(bx - ax, by - ay);
      edge.push([mx + nx * 1.1, my + ny * 1.1]);
    }
  };
  perf(x0 + 6, y0, x0 + w, y0, 8);
  perf(x0 + w, y0, x0 + w, y0 + h, 6);
  perf(x0 + w, y0 + h, x0, y0 + h, 9);
  perf(x0, y0 + h, x0, y0 + 7, 4);
  edge.push([x0 + 3, y0 + 3]);
  const st = group(
    [
      path(poly(edge), { fill: '#fbf3dc', stroke: INK, sw: 1.2 }),
      rect(x0 + 4, y0 + 4, w - 8, h - 8, { fill: 'none', stroke: '#c84a3a', sw: 1 }),
      // The stamp's old picture, faded under the letters: a little ship.
      path(`M${x0 + 10} ${y0 + 19}h18l-3 4h-12z`, { fill: '#7aa8d8', opacity: 0.5 }),
      path(`M${x0 + 19} ${y0 + 18}v-9l6 8z`, { fill: '#9ac0e8', opacity: 0.5 }),
      marker(x0 + w / 2, y0 + 12, 'CUP', 8.6, '#1e1424', 20, -4),
      marker(x0 + w / 2 + 1, y0 + 21.6, 'FINAL!', 7.4, '#c82a2a', 30, -6),
      path(`M${x0 + 30} ${y0 + 24}l3 2`, { stroke: '#1e1424', sw: 1 }),
    ],
    'rotate(-6 1268 332)'
  );
  s.push(st);
  // A blob of glue (porridge?) holding it to the matchstick.
  s.push(ellipse(1268, 334, 2.6, 2, { fill: '#f2e8c8', stroke: INK, sw: 0.6 }));
  return box(MICESIGN_BOX.x, MICESIGN_BOX.y, s.join(''));
}

/** The mice's floor door in the mouse corner (`mousedoor4`): a knot hole,
 *  warm light from below, the tops of the matchstick stairs poking up. */
export const MOUSEDOOR_BOX = B(1282, 374, 46, 30);
export function mouseDoor4(): string {
  const { x, y } = MOUSEDOOR;
  const s: string[] = [
    defs(radial('atDoorGlow', x, y, 14, [[0, '#ffd878', 0.95], [0.6, '#e89a3a', 0.7], [1, '#3a1a0a', 0.9]], 5)),
    ellipse(x, y + 0.6, 15, 6, { fill: '#6e4224', opacity: 0.55 }),
    ellipse(x, y, 13, 5, { fill: 'url(#atDoorGlow)', stroke: INK, sw: 1.6 }),
  ];
  // Matchstick tops (the stairs' handrail) and a tiny lantern glow.
  s.push(path(`M${x - 6} ${y + 1}l2 -12M${x - 1} ${y + 2}l1 -10`, { stroke: INK, sw: 3 }));
  s.push(path(`M${x - 6} ${y + 1}l2 -12M${x - 1} ${y + 2}l1 -10`, { stroke: '#e8c890', sw: 1.6 }));
  s.push(circle(x - 4, y - 11.6, 1.8, { fill: '#c83a2a', stroke: INK, sw: 0.6 }) + circle(x, y - 8.6, 1.8, { fill: '#c83a2a', stroke: INK, sw: 0.6 }));
  s.push(glow('atDoorHalo', x, y - 2, 20, '#ffd27a', 0.3, 10));
  return box(MOUSEDOOR_BOX.x, MOUSEDOOR_BOX.y, s.join(''));
}

/** The new pale shoot (`shoot4`): out of the bucket's side and down through
 *  a crack in the floorboards — the top of Mouse Town's Green Lift. */
export const SHOOT4_BOX = B(780, 322, 54, 70);
export function shoot4(): string {
  const PALE = '#a8e28a';
  const s: string[] = [];
  // The crack in the floorboards.
  s.push(path('M786 384l10 -1l8 2l12 -1', { stroke: '#2a160c', sw: 4.4 }));
  s.push(path('M788 385l8 -1l8 2l10 -1', { stroke: '#120804', sw: 2 }));
  const d = 'M812 348q10 4 8 16q-2 10 -12 14q-6 3 -6 7';
  s.push(path(d, { stroke: INK, sw: 6.4 }) + path(d, { stroke: PALE, sw: 4 }) + path(d, { stroke: '#e0fac8', sw: 1.2, opacity: 0.8 }));
  s.push(bigLeaf(818, 360, 13, -30, 0.44, 331));
  s.push(bigLeaf(808, 376, 10, 160, 0.44, 332));
  // A curly tendril, pointing down: "this way".
  s.push(path('M818 366q6 4 4 9q-2 3 -4 1', { stroke: INK, sw: 2.6 }) + path('M818 366q6 4 4 9q-2 3 -4 1', { stroke: PALE, sw: 1.2 }));
  return box(SHOOT4_BOX.x, SHOOT4_BOX.y, s.join(''));
}

/** Rain on the round window (the `rain4` anim): a grey wash over the view,
 *  streaks and drops running down the glass, in three frames. */
export const RAIN4_BOX = B(AT.window.cx - AT.window.glass, AT.window.cy - AT.window.glass, AT.window.glass * 2, AT.window.glass * 2);
function rain4Frame(f: number): string {
  const { cx, cy, glass } = AT.window;
  const s: string[] = [
    defs(`<clipPath id="atRain${f}"><circle cx="${cx}" cy="${cy}" r="${glass - 1}"/></clipPath>`, linear(`atRainSky${f}`, 0, cy - glass, 0, cy + glass, [[0, '#6a7688', 0.75], [1, '#8a96a8', 0.55]])),
  ];
  const r = rng(420 + f * 7);
  const inner: string[] = [rect(cx - glass, cy - glass, glass * 2, glass * 2, { fill: `url(#atRainSky${f})` })];
  for (let k = 0; k < 18; k++) {
    const x = cx - glass + r() * glass * 2;
    const y = cy - glass + ((r() * glass * 2 + f * 22) % (glass * 2));
    inner.push(line([x, y], [x - 4, y + 14], '#e8f0f8', 1, 0.55));
  }
  // Drops on the glass, sliding down a little each frame.
  const d = rng(431);
  for (let k = 0; k < 7; k++) {
    const x = cx - glass * 0.8 + d() * glass * 1.6;
    const y0 = cy - glass * 0.7 + d() * glass * 1.2;
    const y = y0 + f * 3 * (0.6 + d());
    inner.push(path(`M${n1(x)} ${n1(y0)}V${n1(y)}`, { stroke: '#dce8f4', sw: 1, opacity: 0.4 }));
    inner.push(circle(x, y, 1.8, { fill: '#eef6ff', stroke: '#8aa0b8', sw: 0.5, opacity: 0.85 }));
  }
  s.push(group(inner, undefined, `clip-path="url(#atRain${f})"`));
  return box(RAIN4_BOX.x, RAIN4_BOX.y, s.join(''));
}
export const RAIN4_FRAMES: SvgImageAsset[] = [0, 1, 2].map((f) => ({ key: `attic-rain4-${f}`, width: RAIN4_BOX.w, height: RAIN4_BOX.h, svg: rain4Frame(f) }));

/** The rain through the plant's roof holes (`roofrain`, over `plant3`): a
 *  grey sky over the blue one and streaks of rain. */
export const ROOFRAIN_BOX = B(700, 0, 190, 92);
export function roofRain(): string {
  const holeL = wobble([[719, 0], [771, 0], [771, 74], [758, 80], [744, 70], [730, 62], [726, 42], [716, 20]], { seed: 301, wobble: 1.6 });
  const holeR = wobble([[819, 28], [846, 26], [872, 32], [866, 52], [850, 62], [834, 58], [819, 66]], { seed: 302, wobble: 1.6 });
  // The rain falls behind the stalk and its young leaf: they are masked out.
  const stalks = ['M748 46C751 24 751 8 755 -24', 'M790 178C770 168 752 150 747 120C742 96 742 70 749 40'];
  const mask =
    `<mask id="atRoofRain" maskUnits="userSpaceOnUse" x="700" y="0" width="190" height="92">` +
    `<path d="${holeL}" fill="#ffffff"/><path d="${holeR}" fill="#ffffff"/>` +
    stalks.map((d) => `<path d="${d}" fill="none" stroke="#000000" stroke-width="27"/>`).join('') +
    `<path d="M750 22L728 -6" stroke="#000000" stroke-width="22" stroke-linecap="round"/></mask>`;
  const s: string[] = [defs(mask)];
  const inner: string[] = [rect(700, 0, 190, 92, { fill: '#5a6678', opacity: 0.62 })];
  const r = rng(441);
  for (let k = 0; k < 26; k++) {
    const x = 712 + r() * 170;
    const y = r() * 80;
    inner.push(line([x, y], [x - 3, y + 12], '#dfe8f2', 1.1, 0.7));
  }
  s.push(group(inner, undefined, 'mask="url(#atRoofRain)"'));
  // Drips hanging off the broken boards.
  for (const [x, y] of [[744, 72], [760, 82], [836, 60], [852, 64]] as Pt[]) {
    s.push(path(`M${x} ${y}q-2 4 0 6q2 -2 0 -6z`, { fill: '#cfe0f0', stroke: '#6a8098', sw: 0.6 }));
  }
  return box(ROOFRAIN_BOX.x, ROOFRAIN_BOX.y, s.join(''));
}

/** A rainy afternoon's cool tint over everything, the actors too (FRONT). */
export function rainLight(): string {
  return [
    defs(linear('atRainLight', 0, 0, 0, AT.h, [[0, '#3a4a68', 0.2], [1, '#4a5a78', 0.1]])),
    rect(0, 0, AT.w, AT.h, { fill: 'url(#atRainLight)' }),
  ].join('');
}

/** The sleeping plant's snore (staging): a soft green "Zzz". */
export const ZZZ4_SIZE = { w: 46, h: 40 };
export function zzz4(): string {
  const z = (x: number, y: number, size: number) => text(x, y, 'Z', { size, fill: '#9ae07a', stroke: '#2f7a36', sw: 2, family: HAND, weight: 700 });
  return [path(puff(18, 26, 14, 9, 6, 451), { fill: '#c8f0b0', opacity: 0.35 }), z(12, 34, 15), z(25, 22, 12), z(36, 11, 9)].join('');
}
