import { circle, crookedRect, defs, ellipse, glow, grainDefs, grainOverlay, group, INK, inked, linear, path, poly, puff, radial, rect, rng, text, vignette, type Pt } from '../../game/art/toon';
import { SEVEN_BIG_ACTOR } from './cast/mouse';
import { FLOWERS, type FlowerOpts, type FlowerState, flowerArt, vine, VINENOSE, vineNose } from './flower';

/**
 * The clock room behind Big Ben's face (chapter5-spec.md §2, D1–E3): brick and
 * iron, brass gears, and the big round face from behind with London showing
 * through. `CK` is the room's one plan: hotspots, spots and art all read it.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const B = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
const n1 = (v: number) => Math.round(v * 10) / 10;

export const CK = {
  w: 960,
  h: 450,
  floor: 344,
  door: B(6, 184, 78, 162),
  /** The small flower's face, on the vine beside the door. */
  bud: { x: 138, y: 224, k: 0.72 },
  flower: B(84, 164, 108, 118),
  /** The flight of steps; Mrs Twigg sits on the first. */
  stairs: B(192, 236, 178, 110),
  /** Where she sits: her feet, and the step's top. */
  seat: { x: 217, y: 356, top: 321 },
  mice: B(352, 306, 48, 38),
  /** The clock face from behind; it opens on a hinge at its left. */
  face: { cx: 556, cy: 180, r: 150 },
  /** The stone sill under it: one can stand on it. */
  sill: B(398, 326, 318, 18),
  /** The giant flower's face in the open window. */
  giant: { x: 556, y: 250, k: 0.7 },
  /** The ledge along the wall, on two crates, and the lever at its end: the
   *  bar hangs at y 150. Dad reaches it, Kit and the mouse don't. */
  ledge: B(716, 306, 76, 38),
  lever: { pivot: { x: 868, y: 188 }, up: { x: 812, y: 150 }, down: { x: 812, y: 226 } },
  leverSpot: B(786, 128, 104, 122),
  lamp: { x: 744, y: 92 },
  pendulum: { x: 926, y: 128, len: 162, r: 19 },
  sign: B(20, 142, 64, 32),
} as const;

const F = CK.face;
const at = (b: Box, svg: string | string[]) => group(svg, `translate(${-b.x} ${-b.y})`);

const BRASS = '#d9a23c';
const BRASS_SH = '#9a6420';
const BRASS_HI = '#ffe08a';
const IRON = '#5d6478';
const IRON_SH = '#3c4256';
const IRON_HI = '#929cb4';
const WOOD = '#b07644';
const WOOD_SH = '#7c4c2a';
const WOOD_HI = '#d49a62';

// ---- the gears ------------------------------------------------------------------------------

/** One brass wheel, centred at (0, 0), `r` px to its teeth. */
function gear(r: number, teeth: number, fill: string, shade: string, hi: string, spokes: number): string {
  let d = '';
  for (let i = 0; i < teeth * 4; i++) {
    const a = ((i + 0.5) / (teeth * 4)) * Math.PI * 2;
    const k = i % 4 < 2 ? r : r * 0.86;
    d += `${i ? 'L' : 'M'}${n1(Math.cos(a) * k)} ${n1(Math.sin(a) * k)}`;
  }
  const inner = r * 0.62;
  const s: string[] = [`<path d="${d}Z M${n1(inner)} 0A${n1(inner)} ${n1(inner)} 0 1 0 ${n1(-inner)} 0A${n1(inner)} ${n1(inner)} 0 1 0 ${n1(inner)} 0Z" fill="${fill}" fill-rule="evenodd" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`];
  s.push(circle(0, 0, r * 0.75, { stroke: shade, sw: 3 }), circle(0, 0, r * 0.69, { stroke: hi, sw: 1.6, opacity: 0.8 }));
  for (let i = 0; i < spokes; i++) {
    const w = r * 0.085;
    s.push(group(path(`M${n1(-w * 1.4)} ${n1(-r * 0.16)}L${n1(-w)} ${n1(-r * 0.4)}L${n1(-w * 1.7)} ${n1(-r * 0.64)}H${n1(w * 1.7)}L${n1(w)} ${n1(-r * 0.4)}L${n1(w * 1.4)} ${n1(-r * 0.16)}Z`, { fill, stroke: INK, sw: 2.4 }) + path(`M${n1(-w * 0.4)} ${n1(-r * 0.24)}V${n1(-r * 0.56)}`, { stroke: hi, sw: 1.4, opacity: 0.8 }), `rotate(${n1((i / spokes) * 360)})`));
  }
  // The rim over the spokes' ends.
  s.push(circle(0, 0, inner + 1, { stroke: INK, sw: 2.4 }), circle(0, 0, inner + r * 0.05, { stroke: fill, sw: r * 0.05 }));
  for (let i = 0; i < teeth; i += 2) {
    const a = (i / teeth) * Math.PI * 2 + 0.2;
    s.push(circle(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 1.7, { fill: shade }));
  }
  s.push(circle(0, 0, r * 0.2, { fill, stroke: INK, sw: 2.8 }), circle(0, 0, r * 0.1, { fill: shade, stroke: INK, sw: 1.8 }), path(`M${n1(-r * 0.06)} 0H${n1(r * 0.06)}`, { stroke: INK, sw: 1.6 }));
  return s.join('');
}
/** The turning gears: centre, size, and which way. */
export const GEARS = [
  { id: 'gear1', x: 254, y: 92, r: 64, teeth: 16, turn: 1, spokes: 5 },
  { id: 'gear2', x: 350, y: 146, r: 44, teeth: 11, turn: -1, spokes: 4 },
  { id: 'gear3', x: 902, y: 84, r: 56, teeth: 14, turn: -1, spokes: 5 },
] as const;
const GEAR_COL: Record<string, [string, string, string]> = {
  gear1: [BRASS, BRASS_SH, BRASS_HI],
  gear2: ['#c98452', '#87502c', '#f2b98a'],
  gear3: ['#b9a26a', '#7a6a40', '#e6d6a4'],
};
export const gearLayer = (g: (typeof GEARS)[number]): string => group(gear(g.r, g.teeth, ...GEAR_COL[g.id], g.spokes), `translate(${g.r + 4} ${g.r + 4})`);

// ---- London, through the window ------------------------------------------------------------------

const inFace = (id: string, r: number) => `<clipPath id="${id}"><circle cx="${F.cx}" cy="${F.cy}" r="${r}"/></clipPath>`;

/** The roofs of London from high up, as one silhouette over `y`: St Paul's, the wheel, spires. */
function skyline(y: number): string {
  const r = rng(77);
  let d = `M400 340V${y + 16}`;
  for (let x = 400; x < 712; ) {
    const w = 14 + r() * 16;
    const h = y + 4 + r() * 16;
    const kind = r();
    d += `L${n1(x)} ${n1(h)}`;
    if (kind < 0.35) d += `L${n1(x + w / 2)} ${n1(h - 9)}L${n1(x + w)} ${n1(h)}`;
    else if (kind < 0.5) d += `H${n1(x + w * 0.3)}V${n1(h - 8)}H${n1(x + w * 0.5)}V${n1(h)}H${n1(x + w)}`;
    else d += `H${n1(x + w)}`;
    x += w;
  }
  return `${d}V340Z`;
}
/** St Paul's dome, standing at (x, y). */
const paul = (x: number, y: number) => `M${x - 26} ${y}V${y - 18}H${x - 18}V${y - 28}Q${x - 17} ${y - 48} ${x - 3} ${y - 51}V${y - 58}H${x - 1}V${y - 66}H${x + 1}V${y - 58}H${x + 3}V${y - 51}Q${x + 17} ${y - 48} ${x + 18} ${y - 28}V${y - 18}H${x + 26}V${y}Z`;

function wheel(cx: number, cy: number, r: number, col: string, pods: string): string {
  const s = [circle(cx, cy, r, { stroke: col, sw: 3 }), circle(cx, cy, r - 4, { stroke: col, sw: 1 }), path(`M${cx - 14} ${cy + r + 16}L${cx} ${cy}L${cx + 14} ${cy + r + 16}`, { stroke: col, sw: 2.6 })];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.push(path(`M${cx} ${cy}L${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}`, { stroke: col, sw: 0.8 }), ellipse(cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3), 3.2, 2.4, { fill: pods, stroke: col, sw: 1 }));
  }
  return s.join('');
}

/** The noon sky and the town in the round opening. */
function london(): string {
  const r = rng(31);
  const windows = Array.from({ length: 46 }, () => rect(412 + r() * 290, 262 + r() * 50, 3.2, 4.4, { fill: '#ffe9a8', opacity: 0.8 })).join('');
  return group(
    [
      rect(F.cx - F.r, F.cy - F.r, F.r * 2, F.r * 2, { fill: 'url(#ckSky)' }),
      circle(622, 86, 60, { fill: 'url(#ckSun)' }),
      circle(622, 86, 20, { fill: '#fff6b8', stroke: '#ffd23c', sw: 3 }),
      path(puff(474, 118, 34, 11, 7, 4), { fill: '#ffffff', opacity: 0.92 }),
      path(puff(596, 150, 26, 8, 6, 9), { fill: '#ffffff', opacity: 0.85 }),
      path(skyline(212), { fill: '#a9b6d6' }),
      path(paul(486, 236), { fill: '#8b9cc6', stroke: '#6a7ba8', sw: 1.6 }),
      wheel(640, 196, 28, '#7486b2', '#e8f0ff'),
      path(skyline(238), { fill: '#7f8dbb' }),
      path('M400 270Q470 256 560 268T712 262V300H400Z', { fill: '#7cc0dc', stroke: '#5a94b4', sw: 1.6 }),
      path('M420 276h26M480 272h18M600 276h30M660 272h16', { stroke: '#d8f2fa', sw: 2 }),
      path(skyline(286), { fill: '#c07a5e', stroke: '#8a4c3a', sw: 1.6 }),
      windows,
    ],
    undefined,
    'clip-path="url(#ckIn)"'
  );
}

// ---- the room itself ------------------------------------------------------------------------------

function bricks(): string {
  const r = rng(19);
  const s: string[] = [];
  const cols = ['#a8654c', '#b06c50', '#9c5b46', '#b87658', '#a5604a'];
  for (let row = 0; row < 17; row++) {
    const y = row * 20 + 4;
    for (let x = row % 2 ? -22 : 0; x < 960; x += 44) {
      if (r() < 0.16) continue;
      s.push(rect(x + 1.5, y + 1.5, 41, 17, { fill: cols[Math.floor(r() * cols.length)], opacity: 0.55 + r() * 0.4 }, 3));
      if (r() < 0.3) s.push(path(`M${x + 5} ${y + 4}h${n1(10 + r() * 22)}`, { stroke: '#e0a080', sw: 1.4, opacity: 0.6 }));
    }
  }
  return s.join('');
}

function floorBoards(): string {
  const r = rng(5);
  const s = [rect(0, CK.floor, CK.w, CK.h - CK.floor, { fill: 'url(#ckFloor)' })];
  for (const y of [366, 390, 418]) s.push(path(`M0 ${y}Q480 ${y + 2} 960 ${y}`, { stroke: '#6a4228', sw: 2.4 }));
  for (const [y0, y1] of [[344, 366], [366, 390], [390, 418], [418, 450]]) {
    for (let x = 40 + r() * 120; x < 960; x += 130 + r() * 120) {
      const k = (x - 480) * 0.0011;
      s.push(path(`M${n1(x)} ${y0}L${n1(x + (y1 - y0) * k)} ${y1}`, { stroke: '#6a4228', sw: 2 }), circle(x - 6, y0 + 6, 1.3, { fill: '#5a3420' }), circle(x + 7, y0 + 6, 1.3, { fill: '#5a3420' }));
    }
    for (let i = 0; i < 9; i++) {
      const x = r() * 940;
      s.push(path(`M${n1(x)} ${n1(y0 + 5 + r() * (y1 - y0 - 9))}q${n1(18 + r() * 20)} ${n1(-2 + r() * 4)} ${n1(40 + r() * 30)} 0`, { stroke: '#e0a870', sw: 1.2, opacity: 0.4 }));
    }
  }
  return s.join('');
}

/** An iron girder with rivets. */
function girder(x: number, y: number, w: number, h: number): string {
  const s = [rect(x, y, w, h, { fill: IRON, stroke: INK, sw: 3 }), rect(x + 3, y + 3, w - 6, 4, { fill: IRON_HI, opacity: 0.7 })];
  if (w > h) {
    s.push(rect(x, y + h - 7, w, 5, { fill: IRON_SH }));
    for (let i = x + 14; i < x + w; i += 38) s.push(circle(i, y + h / 2, 2.8, { fill: IRON_HI, stroke: INK, sw: 1.4 }));
  } else {
    s.push(rect(x + w - 7, y, 5, h, { fill: IRON_SH }));
    for (let i = y + 16; i < y + h; i += 38) s.push(circle(x + w / 2, i, 2.8, { fill: IRON_HI, stroke: INK, sw: 1.4 }));
  }
  return s.join('');
}

function door(): string {
  const d = CK.door;
  const [x, y, w, h] = [d.x + 6, d.y + 8, d.w - 12, d.h - 10];
  const arch = (i: number) => `M${x - i} ${y + h}V${y + 26 - i}Q${x - i} ${y - i} ${x + w / 2} ${y - 6 - i}Q${x + w + i} ${y - i} ${x + w + i} ${y + 26 - i}V${y + h}Z`;
  return (
    inked(arch(6), '#cbb8a4', 3.4) +
    inked(arch(0), '#8a5432', 3.4) +
    [1, 2, 3].map((i) => path(`M${x + (w / 4) * i} ${y + 2}V${y + h - 3}`, { stroke: '#5e3620', sw: 2 })).join('') +
    [34, 112].map((k) => path(`M${x + 2} ${y + k}h40q6 0 8 -5M${x + 42} ${y + k}q6 0 8 5`, { stroke: INK, sw: 7 }) + path(`M${x + 2} ${y + k}h40`, { stroke: IRON, sw: 4 })).join('') +
    circle(x + w - 12, y + 78, 6, { stroke: INK, sw: 5.6 }) +
    circle(x + w - 12, y + 78, 6, { stroke: BRASS, sw: 3 }) +
    path(`M${x + 6} ${y + 18}Q${x + 10} ${y + 6} ${x + 24} ${y + 2}`, { stroke: WOOD_HI, sw: 2.4, opacity: 0.8 })
  );
}

function sign(): string {
  const s = CK.sign;
  return group(
    inked(poly(crookedRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4, 1, 1)), '#f2e4bc', 2.6) +
      text(s.x + s.w / 2, s.y + 14, 'BIG BEN', { size: 9, fill: '#a8322a' }) +
      text(s.x + s.w / 2, s.y + 24, "DON'T TOUCH!", { size: 6.6, fill: INK }),
    `rotate(-3 ${s.x + 32} ${s.y + 16})`
  );
}

/** Four wooden steps up to a small landing under the gears, an oil can on it. */
function stairs(): string {
  const s: string[] = [];
  const steps = [[192, 321], [232, 297], [270, 273], [308, 249]];
  const right = 368;
  s.push(ellipse(284, 348, 104, 7, { fill: '#2a120c', opacity: 0.35 }));
  steps.forEach(([x, y], i) => {
    s.push(inked(poly([[x + 2, 346], [x + 2, y + 5], [right, y + 5], [right, 346]]), ['#96603a', '#a06a40', '#aa7346', '#b47c4c'][i], 3));
    const next = steps[i + 1]?.[0] ?? right;
    s.push(path(`M${x + 9} ${y + 18}h${next - x - 16}M${x + 14} ${y + 34}h${next - x - 26}`, { stroke: WOOD_SH, sw: 1.6, opacity: 0.8 }));
    s.push(inked(poly([[x - 3, y], [next + (i < 3 ? 4 : 3), y], [next + (i < 3 ? 4 : 3), y + 7], [x - 3, y + 7]]), WOOD_HI, 2.6), path(`M${x + 1} ${y + 2.4}h${next - x - 4}`, { stroke: '#f2c48c', sw: 1.8 }));
  });
  // The open side of the landing: posts and a handrail.
  for (const x of [312, 338, 362]) s.push(inked(poly([[x - 2.6, 249], [x - 2.6, 216], [x + 2.6, 216], [x + 2.6, 249]]), IRON, 2), circle(x, 214, 4, { fill: BRASS, stroke: INK, sw: 2 }));
  s.push(path('M312 222H364', { stroke: INK, sw: 6 }), path('M312 222H364', { stroke: IRON_HI, sw: 2.6 }));
  // The oil can.
  s.push(inked('M320 248V238Q320 232 327 232Q334 232 334 238V248Z', '#c8463c', 2.2), path('M327 232l-3 -6M330 234q9 -2 10 -10', { stroke: INK, sw: 2.4 }), path('M323 240v5', { stroke: '#f0948a', sw: 2 }));
  return s.join('');
}

/** The mice's front door in the wall, with a sign and a step made of a clock hand. */
function mouseHole(): string {
  const m = CK.mice;
  const cx = m.x + m.w / 2;
  const d = `M${cx - 17} 344V${m.y + 22}Q${cx - 16} ${m.y + 5} ${cx} ${m.y + 4}Q${cx + 16} ${m.y + 5} ${cx + 17} ${m.y + 22}V344Z`;
  return (
    inked(`M${cx - 23} 345V${m.y + 21}Q${cx - 21} ${m.y - 1} ${cx} ${m.y - 2}Q${cx + 21} ${m.y - 1} ${cx + 23} ${m.y + 21}V345Z`, BRASS, 2.6) +
    [-150, -120, -90, -60, -30].map((a) => circle(cx + Math.cos((a * Math.PI) / 180) * 20, m.y + 21 + Math.sin((a * Math.PI) / 180) * 20, 1.5, { fill: BRASS_SH })).join('') +
    path(d, { fill: 'url(#ckHole)', stroke: INK, sw: 2.4 }) +
    path(`M${cx - 20} 347h40`, { stroke: INK, sw: 6 }) +
    path(`M${cx - 19} 346.6h38`, { stroke: '#c8c8d8', sw: 2.8 })
  );
}

/** Two crates and the ledge along the wall to the lever. */
function ledge(): string {
  const l = CK.ledge;
  const crate = (x: number, w: number, y: number, label: string) =>
    inked(poly(crookedRect(x, y, w, 345 - y, 1, 0)), WOOD, 3) +
    path(`M${x + 2} ${y + 10}H${x + w - 2}M${x + 2} ${y + 22}H${x + w - 2}`, { stroke: WOOD_SH, sw: 1.8 }) +
    rect(x + 4, y + 11.6, w - 8, 9, { fill: '#e8cfa0', opacity: 0.85 }) +
    text(x + w / 2, y + 19, label, { size: 7.4, fill: '#7a2c22' });
  return (
    ellipse(l.x + 38, 347, 46, 5, { fill: '#2a120c', opacity: 0.35 }) +
    crate(l.x + 3, 34, 318, 'BONGS') +
    crate(l.x + 39, 32, 318, 'TEA') +
    inked(poly(crookedRect(l.x, l.y, l.w, 11, 0, 1)), WOOD_HI, 3) +
    path(`M${l.x + 5} ${l.y + 3.4}h${l.w - 12}`, { stroke: '#f2c48c', sw: 2 })
  );
}

/** The iron plate the lever turns on: OPEN is down. */
function leverPlate(): string {
  const p = CK.lever.pivot;
  return (
    inked(poly(crookedRect(p.x - 17, p.y - 52, 36, 106, 0, 1)), IRON, 3) +
    path(`M${p.x - 12} ${p.y - 47}h24`, { stroke: IRON_HI, sw: 2.4 }) +
    [[-12, -44], [13, -44], [-12, 48], [13, 48]].map(([x, y]) => circle(p.x + x, p.y + y, 2, { fill: IRON_HI, stroke: INK, sw: 1.2 })).join('') +
    text(p.x + 1, p.y - 31, 'SHUT', { size: 9, fill: '#ffd9d0' }) +
    text(p.x + 1, p.y + 38, 'OPEN', { size: 9, fill: '#c8f2b0' })
  );
}

function roman(): string {
  const names = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  // Seen from behind: the hours run the other way, and every numeral is a mirror picture.
  return names
    .map((s, i) => {
      const a = -Math.PI / 2 - (i / 12) * Math.PI * 2;
      const [x, y] = [F.cx + Math.cos(a) * 114, F.cy + Math.sin(a) * 114];
      return group(text(0, 9, s, { size: 25, fill: '#54404e', family: "Georgia, 'Times New Roman', serif", weight: 700 }), `translate(${n1(x)} ${n1(y)}) rotate(${n1((a * 180) / Math.PI + 90)}) scale(-1 1)`);
    })
    .join('');
}

export const FACE_BOX = B(F.cx - F.r - 4, F.cy - F.r - 4, F.r * 2 + 8, F.r * 2 + 8);
/** The milky glass face with its iron bars; the town and the sun show through. */
export function clockFace(): string {
  const { cx, cy, r } = F;
  const s: string[] = [defs(inFace('ckGl', r), radial('ckMilk', cx + 40, cy - 60, r * 1.5, [[0, '#fffbe2'], [0.6, '#fbe9b4'], [1, '#eccb84']]))];
  s.push(circle(cx, cy, r, { fill: 'url(#ckMilk)', opacity: 0.93 }));
  // London as shadows on the glass.
  s.push(group([path(paul(486, 236), { fill: '#c0a070' }), wheel(640, 196, 28, '#c0a070', '#c0a070'), path(skyline(236), { fill: '#c9a872' }), path(skyline(272), { fill: '#b08e5e' })], undefined, 'clip-path="url(#ckGl)" opacity="0.75"'));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    s.push(path(`M${n1(cx + Math.cos(a) * 30)} ${n1(cy + Math.sin(a) * 30)}L${n1(cx + Math.cos(a) * 94)} ${n1(cy + Math.sin(a) * 94)}`, { stroke: '#7a5c5c', sw: i % 2 ? 1.6 : 2.6, opacity: 0.75 }));
  }
  s.push(circle(cx, cy, 94, { stroke: '#7a5c5c', sw: 3 }), circle(cx, cy, 64, { stroke: '#7a5c5c', sw: 1.8, opacity: 0.8 }), circle(cx, cy, 134, { stroke: '#7a5c5c', sw: 2.6 }));
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    s.push(path(`M${n1(cx + Math.cos(a) * 136)} ${n1(cy + Math.sin(a) * 136)}L${n1(cx + Math.cos(a) * 143)} ${n1(cy + Math.sin(a) * 143)}`, { stroke: '#5c4450', sw: i % 5 ? 1.6 : 4 }));
  }
  s.push(roman());
  // Five minutes to twelve, from behind.
  const hand = (deg: number, len: number, w: number) => group(path(`M${-w} 16L${-w * 0.7} ${-len * 0.7}L0 ${-len}L${w * 0.7} ${-len * 0.7}L${w} 16Q0 24 ${-w} 16Z`, { fill: '#54404e', stroke: INK, sw: 2.4 }), `translate(${cx} ${cy}) rotate(${deg})`);
  s.push(hand(2.5, 78, 8), hand(30, 126, 5.5));
  s.push(circle(cx, cy, 13, { fill: BRASS, stroke: INK, sw: 3 }), circle(cx, cy, 5, { fill: BRASS_SH, stroke: INK, sw: 1.6 }));
  s.push(circle(cx, cy, r - 1.5, { stroke: INK, sw: 6 }), circle(cx, cy, r - 1.5, { stroke: BRASS, sw: 2.6 }));
  s.push(path(`M${cx - 104} ${cy - 84}Q${cx - 74} ${cy - 122} ${cx - 34} ${cy - 134}`, { stroke: '#ffffff', sw: 7, opacity: 0.45 }));
  return at(FACE_BOX, s);
}

export const FACEOPEN_BOX = B(F.cx - F.r - 60, F.cy - F.r - 6, 68, F.r * 2 + 12);
/** The face swung open to the left, almost edge on. */
export function clockFaceOpen(): string {
  const [x, cy, r] = [F.cx - F.r, F.cy - 10, F.r - 12];
  const cx = x - 26;
  const s = [ellipse(cx + 5, cy, 27, r, { fill: BRASS_SH, stroke: INK, sw: 3 }), ellipse(cx, cy, 26, r - 1, { fill: '#fbe9b4', stroke: INK, sw: 3 }), ellipse(cx, cy, 23, r - 14, { stroke: '#7a5c5c', sw: 2 }), ellipse(cx, cy, 15, 94, { stroke: '#7a5c5c', sw: 2 })];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.push(path(`M${n1(cx + Math.cos(a) * 5)} ${n1(cy + Math.sin(a) * 30)}L${n1(cx + Math.cos(a) * 15)} ${n1(cy + Math.sin(a) * 94)}`, { stroke: '#7a5c5c', sw: 1.6 }), path(`M${n1(cx + Math.cos(a) * 18)} ${n1(cy + Math.sin(a) * 104)}L${n1(cx + Math.cos(a) * 20.5)} ${n1(cy + Math.sin(a) * 119)}`, { stroke: '#54404e', sw: 5 }));
  }
  s.push(path(`M${cx} ${cy}L${cx - 5} ${cy - 118}M${cx} ${cy}V${cy - 76}`, { stroke: '#54404e', sw: 5 }), ellipse(cx, cy, 4, 12, { fill: BRASS, stroke: INK, sw: 2 }));
  // The hinges.
  for (const y of [cy - 40, cy + 40]) s.push(inked(poly(crookedRect(x - 6, y - 8, 12, 16)), IRON, 2.4));
  return at(FACEOPEN_BOX, s);
}

/** The stone ring round the opening. */
function ring(): string {
  const s: string[] = [circle(F.cx, F.cy, F.r + 9, { stroke: INK, sw: 24 }), circle(F.cx, F.cy, F.r + 9, { stroke: '#cbb394', sw: 18 })];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    s.push(path(`M${n1(F.cx + Math.cos(a) * (F.r + 1))} ${n1(F.cy + Math.sin(a) * (F.r + 1))}L${n1(F.cx + Math.cos(a) * (F.r + 18))} ${n1(F.cy + Math.sin(a) * (F.r + 18))}`, { stroke: '#8d7862', sw: 2 }));
  }
  s.push(`<path d="M${n1(F.cx - 128)} ${n1(F.cy - 86)}A${F.r + 5} ${F.r + 5} 0 0 1 ${n1(F.cx - 40)} ${n1(F.cy - 149)}" fill="none" stroke="#f2dfc0" stroke-width="4" stroke-linecap="round"/>`);
  return s.join('');
}

/** Everything that never changes. */
export function clockBg(): string {
  const cob = 'M716 18Q738 30 742 58M716 18Q728 40 722 66M716 36q12 -2 20 -8M718 54q10 -2 24 -8';
  return (
    defs(
      grainDefs(52),
      linear('ckWall', 0, 0, 0, 344, [[0, '#7c4a42'], [0.6, '#a87058'], [1, '#8c5746']]),
      linear('ckFloor', 0, 344, 0, 450, [[0, '#a06a42'], [1, '#c48a58']]),
      linear('ckSky', 0, 30, 0, 330, [[0, '#5cb8f2'], [0.7, '#c4ebf8'], [1, '#fdf2cc']]),
      radial('ckSun', 622, 86, 60, [[0, '#fff6b0', 0.95], [1, '#fff6b0', 0]]),
      radial('ckHole', CK.mice.x + 24, 342, 34, [[0, '#ffb84a'], [0.45, '#8a4a20'], [1, '#2a1418']]),
      linear('ckTop', 0, 0, 0, 120, [[0, '#2a0c1c', 0.5], [1, '#2a0c1c', 0]]),
      linear('ckBase', 0, 314, 0, 372, [[0, '#2a0c10', 0], [0.5, '#2a0c10', 0.34], [1, '#2a0c10', 0]]),
      inFace('ckIn', F.r)
    ) +
    rect(0, 0, CK.w, CK.floor, { fill: 'url(#ckWall)' }) +
    bricks() +
    path(cob, { stroke: '#f0e4e4', sw: 1.2, opacity: 0.6 }) +
    girder(170, 0, 20, 344) +
    girder(822, 0, 20, 344) +
    girder(-6, -8, 972, 26) +
    // The shaft from the gears to the clock's middle, and the one to the pendulum.
    path('M350 146H410', { stroke: INK, sw: 13 }) +
    path('M350 146H410', { stroke: IRON_HI, sw: 7 }) +
    path('M350 144H410', { stroke: '#d4dcec', sw: 2 }) +
    inked('M912 116h28v16h-28z', IRON, 2.6) +
    london() +
    ring() +
    floorBoards() +
    rect(0, 314, CK.w, 58, { fill: 'url(#ckBase)' }) +
    path(`M0 ${CK.floor}H960`, { stroke: INK, sw: 3 }) +
    door() +
    sign() +
    stairs() +
    mouseHole() +
    ledge() +
    leverPlate() +
    rect(0, 0, CK.w, 120, { fill: 'url(#ckTop)' }) +
    // The warm pool under the lamp and the clock's light on the boards.
    glow('ck-lamp', CK.lamp.x, CK.lamp.y + 14, 130, '#ffd890', 0.45) +
    glow('ck-glow', F.cx, F.cy, 270, '#fff0b0', 0.4) +
    glow('ck-pool', F.cx - 30, 414, 260, '#ffe9a8', 0.42, 40) +
    vignette('ck-vig', CK.w, CK.h, 0.34, '#2a1018') +
    grainOverlay(CK.w, CK.h, 0.3, 0.2)
  );
}

export const SILL_BOX = B(CK.sill.x - 4, CK.sill.y - 4, CK.sill.w + 8, CK.sill.h + 8);
/** The stone sill in front of the window: it hides the giant flower's chin. */
export function sill(): string {
  const s = CK.sill;
  return at(SILL_BOX, inked(poly(crookedRect(s.x, s.y, s.w, s.h, 0, 1)), '#d8c2a2', 3) + path(`M${s.x + 6} ${s.y + 4}h${s.w - 14}`, { stroke: '#f6e8cc', sw: 2.6 }) + [70, 150, 236].map((k) => path(`M${s.x + k} ${s.y + 7}v10`, { stroke: '#9a856a', sw: 2 })).join('') + path(`M${s.x + 5} ${s.y + 15}h${s.w - 10}`, { stroke: '#a89072', sw: 2.4 }));
}

// ---- lamp, pendulum, lever --------------------------------------------------------------------------

/** Hung at its top (the layer turns about it). */
export const LAMP_BOX = B(CK.lamp.x - 30, 14, 60, 112);
export function lamp(broken: boolean): string {
  const { x, y } = CK.lamp;
  const glass = `M${x - 14} ${y}Q${x - 20} ${y + 26} ${x} ${y + 28}Q${x + 20} ${y + 26} ${x + 14} ${y}Z`;
  const hole = `M${x - 14} ${y}Q${x - 19} ${y + 20} ${x - 8} ${y + 26}L${x - 3} ${y + 14}L${x + 3} ${y + 20}L${x + 7} ${y + 9}L${x + 17} ${y + 14}Q${x + 17} ${y + 8} ${x + 14} ${y}Z`;
  return at(LAMP_BOX, [
    path(`M${x} 16V${y - 16}`, { stroke: INK, sw: 4 }),
    circle(x, y + 10, 26, { fill: '#ffe890', opacity: 0.35 }),
    circle(x, y + 9, 7.5, { fill: '#fffbd0', stroke: '#ffc83c', sw: 2.4 }),
    path(broken ? hole : glass, { fill: '#e8f6ff', opacity: 0.45 }),
    path(broken ? hole : glass, { stroke: INK, sw: 2.4 }),
    path(`M${x - 11} ${y + 5}q-3 10 3 16`, { stroke: '#ffffff', sw: 2.4, opacity: 0.9 }),
    inked(`M${x - 22} ${y + 2}Q${x - 14} ${y - 17} ${x} ${y - 17}Q${x + 14} ${y - 17} ${x + 22} ${y + 2}Z`, '#3f8f7c', 2.8),
    path(`M${x - 13} ${y - 5}q4 -7 10 -8`, { stroke: '#a4e0cc', sw: 2.4 }),
  ]);
}
/** What fell off it, on the boards. */
export const SHARDS_BOX = B(748, 396, 66, 18);
export const shards = (): string => at(SHARDS_BOX, [[756, 406, 7], [770, 402, 5], [784, 408, 8], [798, 403, 6]].map(([x, y, r]) => path(`M${x - r} ${y + 2}L${x} ${y - r * 0.6}L${x + r} ${y + 1}L${x + r * 0.2} ${y + r * 0.6}Z`, { fill: '#e2f4ff', stroke: INK, sw: 1.8 })).join(''));

export const PENDULUM_BOX = B(CK.pendulum.x - 26, CK.pendulum.y - 6, 52, CK.pendulum.len + CK.pendulum.r + 14);
export function pendulum(): string {
  const { x, y, len, r } = CK.pendulum;
  return at(PENDULUM_BOX, [
    path(`M${x} ${y}V${y + len}`, { stroke: INK, sw: 7 }),
    path(`M${x} ${y}V${y + len}`, { stroke: BRASS, sw: 3.4 }),
    circle(x, y + len, r, { fill: BRASS, stroke: INK, sw: 3 }),
    circle(x, y + len, r - 5, { stroke: BRASS_SH, sw: 2 }),
    path(`M${x - 11} ${y + len - 5}q3 -8 11 -9`, { stroke: BRASS_HI, sw: 3.4 }),
    circle(x, y, 4, { fill: IRON_HI, stroke: INK, sw: 2 }),
  ]);
}

/** The lever, drawn UP; its layer turns about `LEVER_PIVOT`. */
export const LEVER_BOX = B(784, 134, 100, 70);
const LV = CK.lever;
/** Degrees from up to down (counter-clockwise on the screen: the bar swings down on the left). */
export const LEVER_TURN = (Math.atan2(LV.down.y - LV.pivot.y, LV.down.x - LV.pivot.x) - Math.atan2(LV.up.y - LV.pivot.y, LV.up.x - LV.pivot.x)) * (180 / Math.PI);
/** `down`: drawn at its lower end, the bar level again. */
function leverArm(end: Pt): string {
  const p = LV.pivot;
  const [x, y] = end;
  return (
    path(`M${p.x} ${p.y}L${x + 10} ${y}`, { stroke: INK, sw: 14 }) +
    path(`M${p.x} ${p.y}L${x + 10} ${y}`, { stroke: '#c43c30', sw: 8 }) +
    path(`M${p.x - 6} ${p.y - 3}L${x + 14} ${y - 2}`, { stroke: '#f48a78', sw: 2 }) +
    path(`M${x - 23} ${y}H${x + 23}`, { stroke: INK, sw: 13 }) +
    path(`M${x - 23} ${y}H${x + 23}`, { stroke: '#e6e9f2', sw: 7.4 }) +
    path(`M${x - 21} ${y - 1.6}H${x + 21}`, { stroke: '#ffffff', sw: 2 }) +
    circle(p.x, p.y, 10, { fill: BRASS, stroke: INK, sw: 3 }) +
    circle(p.x, p.y, 3.6, { fill: BRASS_SH, stroke: INK, sw: 1.4 })
  );
}
export const leverUp = (): string => at(LEVER_BOX, leverArm([LV.up.x, LV.up.y]));
export const LEVERMID_BOX = B(772, 172, 112, 34);
export const leverMid = (): string => at(LEVERMID_BOX, leverArm([800, 188]));
export const LEVERDOWN_BOX = B(784, 174, 100, 66);
export const leverDown = (): string => at(LEVERDOWN_BOX, leverArm([LV.down.x, LV.down.y]));

/** The cheese on the end of the pointer, as Kit holds it up from her hand at `STICK.hand`. */
export const STICK = { hand: { x: 863, y: 291 }, tip: { x: 836, y: 122 } };
export const STICK_BOX = B(812, 100, 64, 224);
export function cheeseStick(cheese = true): string {
  const { hand: h, tip: e } = STICK;
  return at(STICK_BOX, [
    path(`M${h.x + 3} ${h.y + 24}L${e.x} ${e.y}`, { stroke: INK, sw: 6.4 }),
    path(`M${h.x + 3} ${h.y + 24}L${e.x} ${e.y}`, { stroke: '#d79a54', sw: 3 }),
    ...(cheese ? [] : [circle(e.x, e.y, 5, { fill: '#e2302a', stroke: INK, sw: 2.2 })]),
    ...(!cheese ? [] : [inked(`M${e.x - 17} ${e.y + 5}L${e.x + 14} ${e.y - 13}Q${e.x + 20} ${e.y - 6} ${e.x + 17} ${e.y + 6}Z`, '#ffd84a', 2.6),
    path(`M${e.x - 15} ${e.y + 5}h31v4q0 3 -4 3h-24q-3 0 -3 -4Z`, { fill: '#f2b632', stroke: INK, sw: 2.4 }),
    circle(e.x + 5, e.y - 1, 3, { fill: '#e09a1c' }),
    circle(e.x + 12, e.y - 6, 2, { fill: '#e09a1c' }),
    circle(e.x - 4, e.y + 2, 1.6, { fill: '#e09a1c' })]),
  ]);
}

// ---- flowers ------------------------------------------------------------------------------------------

const W = FLOWERS.wall;
/** The small flower beside the door, in its states. */
export const BUD_BOX = B(Math.round(CK.bud.x - W.cx * CK.bud.k), Math.round(CK.bud.y - W.cy * CK.bud.k), Math.ceil(W.w * CK.bud.k), Math.ceil(W.h * CK.bud.k));
export const bud = (state: FlowerState, f: number): string => group(flowerArt('wall', state, { f, look: [0.5, 0.5] }), `scale(${CK.bud.k})`);

export const BUDVINE_BOX = B(74, -6, 104, 250);
/** The vine it hangs on, down from the roof beside the door. */
export const budVine = (): string => at(BUDVINE_BOX, vine([[132, -4], [116, 40], [150, 84], [128, 132], [138, 214]], { w: 11, leaf: 24, every: 52, seed: 8, open: 'start' }));

const G = FLOWERS.giant;
const GK = CK.giant.k;
/** The giant flower looks in: cut off behind the sill. */
export const GIANT_BOX = B(Math.round(CK.giant.x - G.cx * GK), Math.round(CK.giant.y - G.cy * GK), Math.ceil(G.w * GK), CK.sill.y + 14 - Math.round(CK.giant.y - G.cy * GK));
/** The middle of its big open nostril, in the room. */
export const NOSTRIL = { x: CK.giant.x + (G.nostril.x - G.cx) * GK, y: CK.giant.y + (G.nostril.y - G.cy) * GK - G.R * 0.03 * GK };
export function giant(state: FlowerState, opts: FlowerOpts = {}): string {
  const h = CK.sill.y + 8 - GIANT_BOX.y;
  return `<defs><clipPath id="gClip"><rect x="0" y="0" width="${GIANT_BOX.w}" height="${h}"/></clipPath></defs>` + group(group(flowerArt('giant', state, opts), `scale(${GK})`), undefined, 'clip-path="url(#gClip)"');
}
/** The open nose's near side again, over an arm or a trunk that is in it. */
export const NOSERIM_BOX = B(Math.round(NOSTRIL.x) - 2, Math.round(NOSTRIL.y) - 40, 64, 72);
export function noseRim(): string {
  const [dx, dy] = [NOSERIM_BOX.x - GIANT_BOX.x, NOSERIM_BOX.y - GIANT_BOX.y];
  const q = NOSERIM_BOX;
  const [nx, ny] = [NOSTRIL.x - q.x, NOSTRIL.y - q.y];
  // From the middle of the nostril to the right, no further than the nose itself.
  const clip = `M${n1(nx)} ${n1(ny - 11)}Q${n1(nx + 13)} ${n1(ny - 13)} ${n1(nx + 34)} ${n1(ny - 14)}V${n1(ny + 10)}Q${n1(nx + 14)} ${n1(ny + 16)} ${n1(nx)} ${n1(ny + 11)}Z`;
  return `<defs><clipPath id="nClip"><path d="${clip}"/></clipPath></defs>` + group(group(flowerArt('giant', 'inhale', { f: 1, nose: 'open' }), `translate(${-dx} ${-dy}) scale(${GK})`), undefined, 'clip-path="url(#nClip)"');
}

/** The vine that comes in with the giant flower: over the gears to a nose above the stairs. */
const VINE_IN: Pt[] = [[474, 226], [456, 130], [428, 44], [360, 30], [300, 34], [252, 26], [222, 40], [217, 62]];
export const VINEIN_BOX = B(182, 4, 318, 232);
export const vineIn = (): string => at(VINEIN_BOX, vine(VINE_IN, { w: 14, leaf: 24, every: 56, seed: 14, open: 'end' }));
/** The way of the bump along it (from the window to the nose). */
export const BUMP_WAY: Pt[] = VINE_IN;
export const BUMP_SIZE = { w: 46, h: 40 };
export const bump = (): string => inked('M3 20Q6 4 23 3Q40 4 43 20Q40 36 23 37Q6 36 3 20Z', '#4aa84a', 2.8) + path('M11 13Q16 8 24 8', { stroke: '#8ee07a', sw: 3.4 }) + path('M34 30Q26 34 16 32', { stroke: '#2f7a36', sw: 3 });
/** Its end: the vine's nose, hanging down. */
export const VINEEND_BOX = B(217 - 47, 54, 102, 134);
export const vineEnd = (state: 'idle' | 'full' | 'gulp', f = 0): string => group(vineNose(state, f), `translate(${217 - VINEEND_BOX.x - VINENOSE.joint.y} ${6 + VINENOSE.joint.x}) rotate(-90)`);
/** Where its nostril is, in the room. */
export const VINEEND_TIP = { x: 217 - VINENOSE.joint.y + VINENOSE.tip.y, y: 60 + VINENOSE.joint.x - VINENOSE.tip.x };

/** The noon sun through the open window: a patch on the boards (behind everybody) … */
export const SUNPOOL_BOX = B(250, 346, 500, 96);
export const sunPool = (): string => at(SUNPOOL_BOX, defs(radial('ckPool', 500, 394, 246, [[0, '#fff6c0', 0.62], [0.7, '#fff2b0', 0.36], [1, '#fff2b0', 0]], 46)) + ellipse(500, 394, 246, 46, { fill: 'url(#ckPool)' }));
/** … and a soft shine over them. */
export const BEAM_BOX = B(150, 170, 660, 280);
export const sunbeam = (): string => at(BEAM_BOX, defs(radial('ckBeam', 480, 310, 320, [[0, '#fff2a8', 0.16], [0.6, '#fff2a8', 0.07], [1, '#fff2a8', 0]], 138)) + ellipse(480, 310, 320, 138, { fill: 'url(#ckBeam)' }));

// ---- small moving things -----------------------------------------------------------------------------

export const mote = (): string => circle(5, 5, 4.4, { fill: '#fff4c0', opacity: 0.4 }) + circle(5, 5, 2, { fill: '#fffbe0' });
export const eyes = (): string => [6, 16].map((x) => ellipse(x, 6, 3.6, 4.2, { fill: '#ffffff', stroke: INK, sw: 1.2 }) + circle(x + 0.6, 6.6, 1.7, { fill: INK })).join('');
/** A pigeon's shadow behind the glass. */
export const pigeon = (up: boolean): string => path(up ? 'M4 22Q14 18 20 20Q14 6 24 4Q32 12 30 20Q42 18 46 24Q34 28 26 26Q14 28 4 22Z' : 'M4 16Q14 13 20 15Q30 14 46 19Q36 22 32 22Q30 34 20 36Q18 26 20 22Q10 22 4 16Z', { fill: '#7a5c50', opacity: 0.55 });
export const notes = (): string => ['#ffffff', '#ffe08a', '#bfe8ff'].map((c, i) => group(path('M0 0V-18L10 -21V-3', { stroke: INK, sw: 5 }) + path('M0 0V-18L10 -21V-3', { stroke: c, sw: 2.4 }) + ellipse(-3, 0, 4.6, 3.4, { fill: c, stroke: INK, sw: 1.6 }) + ellipse(7, -3, 4.6, 3.4, { fill: c, stroke: INK, sw: 1.6 }), `translate(${16 + i * 26} ${44 - i * 9}) rotate(${-8 + i * 9})`)).join('');
export const CAPSULE_SIZE = { w: 34, h: 22 };
/** The last capsule: blank, no name on it (the colours of its icon and of the towpath's). */
export const capsule = (): string => inked('M12 3H22A8 8 0 0 1 22 19H12A8 8 0 0 1 12 3Z', '#b9a4e8', 2.4) + path('M17 3H22A8 8 0 0 1 22 19H17Z', { fill: '#f4ecff', stroke: INK, sw: 2.2 }) + path('M9 7.4h12', { stroke: '#ffffff', sw: 2, opacity: 0.9 });
/** What is left of the cheese, in Dad's mouth (30×24). */
export const cheeseBite = (): string => inked('M3 16L23 4Q28 9 27 16Z', '#ffd84a', 2.2) + path('M3 16h24v3q0 2 -3 2h-18q-3 0 -3 -2Z', { fill: '#f2b632', stroke: INK, sw: 2 }) + circle(19, 11, 2.2, { fill: '#e09a1c' });
export const stars = (): string => [[14, 22], [44, 8], [76, 18], [102, 10]].map(([x, y], i) => path(`M${x} ${y - 9}l2.6 6l6.4 .6l-4.8 4.2l1.4 6.2l-5.6 -3.4l-5.6 3.4l1.4 -6.2l-4.8 -4.2l6.4 -.6Z`, { fill: i % 2 ? '#fff6b0' : '#ffd23c', stroke: INK, sw: 1.8 })).join('');

function burst(cx: number, cy: number, rx: number, ry: number, n: number): Pt[] {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * Math.PI * 2;
    const k = i % 2 ? 0.76 : 1;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
}
/** A sound, written into the air. */
export const SOUND_SIZE = { w: 270, h: 116 };
export const sound = (word: string, fill: string, size: number): string => group(inked(poly(burst(135, 58, 130, 54, 15)), fill, 4) + path(poly(burst(135, 58, 116, 45, 15)), { stroke: '#ffffff', sw: 2.4, opacity: 0.6 }) + text(135, 58 + size * 0.35, word, { size, fill: '#ffffff', stroke: INK, sw: 8 }), 'rotate(-3 135 58)');

// ---- the close-up: inside the clock mice's hole ---------------------------------------------------------

/** The picture-in-picture (room box) and where everybody stands in it. */
export const INSET = B(200, 34, 500, 286);
export const INSET_SPOT = { seven: { x: 374, y: 226 }, mice: { x: 484, y: 292 } };

const FURS: Array<[string, string, string, string]> = [
  ['#c9b08a', '#9c8460', '#e6d2ae', '#f6ead0'],
  ['#8f96a8', '#697084', '#b4bccc', '#dfe4ec'],
  ['#d08a5a', '#a4643c', '#ecae80', '#f8dcc0'],
];
/** One of the clock mice: Number Seven's cousin in another fur, a cogwheel for a hat. */
function clockMouse(i: number, talk: boolean, f: number): string {
  const [fur, shade, light, belly] = FURS[i];
  const art = SEVEN_BIG_ACTOR.draw('front', talk ? 'talk' : 'idle', f % (talk ? 4 : 8));
  const col = art.split('#8a5a3c').join(fur).split('#66402a').join(shade).split('#a87250').join(light).split('#d9b28c').join(belly);
  // (ids inside the drawing are its own set's: one mouse per frame of one layer each has another suffix)
  const own = col.replace(/id="([^"]+)"/g, `id="$1-m${i}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-m${i})`);
  return own;
}

/** The room behind the wall: pipes, a cheese, a football poster; `talk`: the frame of the mice. */
export function insetBg(): string {
  const { w, h } = INSET;
  const s: string[] = [defs(linear('inWall', 0, 0, 0, h, [[0, '#5a3428'], [1, '#a4683c']]), radial('inLamp', 250, 60, 190, [[0, '#ffe39a', 0.75], [1, '#ffe39a', 0]]), `<clipPath id="inClip"><rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="22"/></clipPath>`)];
  s.push(rect(3, 3, w - 6, h - 6, { fill: '#fff6dc', stroke: INK, sw: 5 }, 26));
  const g: string[] = [rect(0, 0, w, h, { fill: 'url(#inWall)' })];
  const r = rng(12);
  for (let row = 0; row < 6; row++) for (let x = row % 2 ? -40 : 0; x < w; x += 86) if (r() > 0.2) g.push(rect(x + 3, row * 40 + 3, 80, 34, { fill: '#c07a52', opacity: 0.25 + r() * 0.3 }, 6));
  g.push(rect(0, 236, w, 60, { fill: '#c89058' }), path(`M0 236H${w}`, { stroke: INK, sw: 3 }), path(`M0 254H${w}`, { stroke: '#8a5a34', sw: 2 }));
  // A lamp made of a bottle cap, a shelf of cheese, a poster of a football mouse.
  g.push(path('M250 0V34', { stroke: INK, sw: 3 }), inked('M228 48Q232 32 250 32Q268 32 272 48Z', '#c8463c', 2.8), circle(250, 52, 7, { fill: '#fff8c0', stroke: INK, sw: 2 }), rect(0, 0, w, h, { fill: 'url(#inLamp)' }));
  g.push(inked('M352 110H480V120H352Z', '#8a5a34', 3));
  for (const [x, k] of [[362, 1], [402, 0.8], [438, 1.1]]) g.push(group(inked('M0 0L34 -20Q40 -10 38 0Z', '#ffd84a', 2.6) + circle(26, -6, 3, { fill: '#e09a1c' }) + circle(16, -4, 2, { fill: '#e09a1c' }), `translate(${x} 110) scale(${k})`));
  g.push(inked(poly(crookedRect(24, 40, 92, 74, 2, 1)), '#f6ecd0', 3), circle(70, 76, 17, { fill: '#ffffff', stroke: INK, sw: 2.6 }), path('M70 66l8 6l-3 9h-10l-3 -9Z', { fill: INK }), path('M70 59v7M86 71l-8 1M80 91l-5 -10M60 91l5 -10M54 71l8 1', { stroke: INK, sw: 2 }), text(70, 53, 'MICE UNITED', { size: 10, fill: '#a8322a' }), text(70, 108, '8 : 7', { size: 12, fill: INK }));
  // The hole's daylight on the left, the back of a gear.
  g.push(group(gear(46, 12, BRASS, BRASS_SH, BRASS_HI, 4), 'translate(488 192)'));
  g.push(inked('M-6 240V170Q20 146 38 176V240Z', '#ffe9a8', 3));
  s.push(group(g, undefined, 'clip-path="url(#inClip)"'));
  s.push(rect(8, 8, w - 16, h - 16, { stroke: INK, sw: 3 }, 22));
  return s.join('');
}
export const INMICE_BOX = B(INSET.x + 224, INSET.y + 136, 250, 134);
export function insetMice(talk: boolean, f: number): string {
  const put = (i: number, x: number, y: number, k: number, ff: number) => {
    const hat = group(gear(38, 9, BRASS, BRASS_SH, BRASS_HI, 3), `translate(${x} ${y - 79 * k}) scale(${0.42 * k} ${0.26 * k})`);
    return ellipse(x, y - 1, 26 * k, 5 * k, { fill: '#5a3018', opacity: 0.4 }) + `<svg x="${n1(x - 86 * k)}" y="${n1(y - 86 * k)}" width="${n1(172 * k)}" height="${n1(92 * k)}" viewBox="0 0 172 92">${clockMouse(i, talk, ff)}</svg>` + hat;
  };
  return put(1, 58, 114, 1.05, f + 1) + put(2, 194, 116, 1, f + 2) + put(0, 126, 124, 1.25, f);
}
/** The mice's present, as they push it over to him. */
export const INCHEESE_SIZE = { w: 48, h: 36 };
export const inCheese = (): string => inked('M4 24L34 5Q43 13 42 24Z', '#ffd84a', 2.8) + path('M4 24H42V29Q42 33 38 33H8Q4 33 4 29Z', { fill: '#f2b632', stroke: INK, sw: 2.6 }) + circle(30, 17, 3.4, { fill: '#e09a1c' }) + circle(20, 20, 2.2, { fill: '#e09a1c' }) + circle(35, 27, 2, { fill: '#c97f12' });
/** Number Seven, big, in there. */
export const INSEVEN_BOX = B(INSET.x + 44, INSET.y + 146, 180, 120);
export const insetSeven = (talk: boolean, f: number): string => ellipse(94, 113, 34, 6, { fill: '#5a3018', opacity: 0.4 }) + group(SEVEN_BIG_ACTOR.draw('side', talk ? 'talk' : 'idle', f), 'translate(-9 2) scale(1.28)');

