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
  poly,
  puff,
  rect,
  rng,
  text,
  vignette,
  wobble,
  type Pt,
} from '../../game/art/toon';
import { firefighter, raverClimbing, raverLying, raverSitting } from './cast';

/**
 * The communal kitchen of a student hall of residence up on Waldhäuser Ost,
 * the afternoon after a kitchen party — wider than a screen, so it scrolls.
 * Left to right: the door to the corridor (its handle gone), the kitchen sofa
 * under a garland for somebody called Jörg, the fridge with its iced-up
 * freezer, the counter (coffee machine, toaster, a sink buried in dishes
 * under the window), the stove, the broom cupboard with the cleaning rota,
 * the empties corner and the kitchen table, still set for beer pong; then
 * the outer wall, cut through, with the balcony door, and the balcony high
 * above Tübingen — the view, a drying rack, a dead tomato plant.
 *
 * The view (and the kitchen window's) is its own layer under the backdrop,
 * in two lights: the afternoon and, after the nap, the sunset. Everything
 * that changes — the freezer, the oven, the pots, the smoke, the ladder, the
 * firefighter — is a small layer of its own. All functions draw in room
 * coordinates (1680×450) and return SVG markup.
 */

export const KU = {
  w: 1680,
  h: 450,
  /** Where the back wall meets the floor. */
  base: 316,
  door: { x: 22, y: 112, w: 82 },
  sofa: { x0: 126, x1: 394, seat: 290 },
  fridge: { x: 414, y: 170, w: 88 },
  freezer: { x: 418, y: 176, w: 80, h: 42 },
  machine: { x: 512, y: 192, w: 56 },
  /** The coffee pot on the machine's warming plate (top-left). */
  pot: { x: 516, y: 216 },
  window: { x: 636, y: 92, w: 112, h: 128 },
  sink: { x: 644, w: 96 },
  stove: { x: 772, w: 92 },
  /** The oven's temperature knob. */
  knob: { x: 848, y: 264 },
  closet: { x: 868, y: 108, w: 66 },
  table: { x0: 930, x1: 1112, top: 344, feet: 410 },
  clock: { x: 1072, y: 86 },
  /** The outer wall, cut through: the balcony door below its lintel. */
  wall: { x0: 1160, x1: 1214, lintel: 146 },
  balcony: { x0: 1214, x1: 1612, back: 322, rail: 248 },
  /** The turntable ladder's tip, leaning on the balcony's corner. */
  ladder: { x: 1626, y: 226 },
};

const n1 = (v: number) => Math.round(v * 10) / 10;

// ---- palette ------------------------------------------------------------------------

const WALL = '#bccc98';
const WOOD = '#c89a5a';
const CREAM = '#ece4c8';
const ENAMEL = '#f0ece2';
const CORD = '#b8642e';
const CORD_SHADE = '#8a4420';
const CORD_LIGHT = '#d8844a';
const RAIL = '#4a7a5a';
const RAIL_LIGHT = '#7aaa82';
const CONCRETE = '#b8b2a6';
/** Handwriting on notes (SVG-as-image can't load web fonts: never fall back to a serif). */
const HAND = "'Comic Sans MS', 'Trebuchet MS', sans-serif";

/** The parts of the backdrop you can see through: the kitchen window, the
 *  balcony's open side (railing aside) and the air off its corner. */
const SEE_THROUGH =
  `M636 92V220H748V92Z` +
  `M1214 30V${KU.balcony.back}H1680V30Z` +
  `M1618 ${KU.balcony.back}V450H1680V${KU.balcony.back}Z`;

// ---- the kitchen ------------------------------------------------------------------------

function ceilingAndWall(): string {
  const s: string[] = [];
  s.push(rect(0, 0, 1162, KU.base + 4, { fill: 'url(#kuWall)' }));
  // Raufaser: the dorm's woodchip wallpaper, in specks.
  const r = rng(5);
  for (let k = 0; k < 900; k++) {
    const x = r() * 1160;
    const y = 30 + r() * 286;
    s.push(circle(x, y, 0.5 + r() * 0.9, { fill: r() < 0.5 ? '#dce6bc' : '#8a9c6c', opacity: 0.45 }));
  }
  s.push(glow('kuNeonWall', 640, 40, 460, '#fffbe0', 0.32, 150));
  // Grubby patches: where heads lean, where hands reach for the switch.
  s.push(ellipse(260, 238, 120, 16, { fill: '#7a8a5a', opacity: 0.18 }));
  s.push(ellipse(118, 220, 12, 18, { fill: '#7a8a5a', opacity: 0.25 }));
  // The skirting board.
  s.push(rect(0, KU.base - 8, 1162, 8, { fill: '#8a6a4a', stroke: INK, sw: 1.6 }));
  // The ceiling and the neon tube.
  s.push(inked(poly([[-10, -10], [1164, -10], [1164, 28], [-10, 40]]), '#e8e2d0', 2.6));
  s.push(path('M-10 46L1164 34', { stroke: '#6a7a4a', sw: 8, opacity: 0.35 }));
  s.push(inked('M560 30h150v9h-150z', '#d8d4c8', 2));
  s.push(rect(566, 38, 138, 5, { fill: '#fdfdf0', stroke: INK, sw: 1.4 }, 2.5));
  return s.join('');
}

/** The door to the corridor: no handle, just the square hole for the spindle. */
function door(): string {
  const { x, y, w } = KU.door;
  const s: string[] = [];
  s.push(inked(`M${x - 8} ${KU.base}V${y - 8}H${x + w + 8}V${KU.base}H${x + w}V${y}H${x}V${KU.base}Z`, '#f0ece0', 2.4));
  s.push(inked(`M${x} ${KU.base}V${y}H${x + w}V${KU.base}Z`, '#d6ac74', 2.6));
  // Laminate grain, two panels.
  const r = rng(11);
  for (let k = 0; k < 9; k++) {
    const gx = x + 6 + r() * (w - 12);
    s.push(path(`M${n1(gx)} ${y + 4}q${n1((r() - 0.5) * 6)} ${(KU.base - y) / 2} 0 ${KU.base - y - 8}`, { stroke: '#b88a52', sw: 1, opacity: 0.6 }));
  }
  s.push(rect(x + 10, y + 12, w - 20, 74, { stroke: '#a87a44', sw: 2 }, 3));
  s.push(rect(x + 10, y + 108, w - 20, 80, { stroke: '#a87a44', sw: 2 }, 3));
  // The rosette, the bare spindle hole, the keyhole; scratches where the handle was.
  const hx = x + w - 13;
  s.push(inked(`M${hx - 5} 214h10v34h-10z`, '#c8c8d0', 1.6));
  s.push(rect(hx - 2.4, 220, 4.8, 4.8, { fill: '#1a1420' }));
  s.push(path(`M${hx} 238a2 2 0 1 1 0.1 0l1.4 5h-3z`, { fill: '#1a1420' }));
  s.push(path(`M${hx - 12} 218l-5 3M${hx - 13} 226l-6 1M${hx - 10} 232l-4 3`, { stroke: '#8a6a44', sw: 1 }));
  // The note: where IS the handle?
  s.push(
    group(
      [
        inked('M-16 -14h32v28h-32z', '#ffe866', 1.2),
        text(0, -4, 'WO IST', { size: 6.5, fill: '#2a2030', family: HAND, weight: 700 }),
        text(0, 4, 'DER GRIFF', { size: 6.5, fill: '#2a2030', family: HAND, weight: 700 }),
        text(0, 11.5, '?!?', { size: 7, fill: '#d8322a', family: HAND, weight: 700 }),
      ],
      `translate(${x + 30} ${y + 140}) rotate(-6)`
    )
  );
  // The light switch.
  s.push(inked('M112 206h12v16h-12z', '#f4f0e4', 1.4) + rect(115.5, 210, 5, 8, { fill: '#d8d4c8', stroke: INK, sw: 0.8 }));
  return s.join('');
}

/** A garland of pennants, one letter each, sagging across the wall. */
function garland(): string {
  const s: string[] = [];
  const word = 'HAPPY BIRTHDAY JÖRG';
  const x0 = 112;
  const x1 = 404;
  const yAt = (x: number) => 62 + Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 26;
  s.push(path(curve([[x0 - 6, 58], [x0 + 70, 80], [(x0 + x1) / 2, 88], [x1 - 70, 80], [x1 + 8, 60]]), { stroke: '#f4efe4', sw: 1.4 }));
  const cols = ['#d8322a', '#ffd34a', '#3a8ad8', '#5aa83a', '#e85a9a', '#f08a2a'];
  [...word].forEach((ch, i) => {
    const cx = x0 + 8 + i * 15.4;
    const top = yAt(cx);
    // The second Y has come undone and hangs by one corner.
    const tilt = i === 13 ? 38 : (i % 2 ? 4 : -4);
    s.push(
      group(
        inked('M-7 0H7L0 17Z', ch === ' ' ? '#f4efe4' : cols[i % cols.length], 1.2) +
          (ch === ' ' ? '' : text(0, 8.5, ch, { size: 7.5, fill: '#ffffff', stroke: INK, sw: 1.4 })),
        `translate(${n1(cx)} ${n1(top)}) rotate(${tilt})`
      )
    );
  });
  // Tape and a balloon gone soft, stuck to the wall.
  s.push(inked('M414 66q12 -20 22 0q-6 18 -11 20q-5 -2 -11 -20z', '#e85a9a', 1.6));
  s.push(path('M425 86q-3 10 2 20', { stroke: '#f4efe4', sw: 1 }));
  return s.join('');
}

/** A Röhrender Hirsch over the sofa, in a gilt frame — with a party hat. */
function stag(): string {
  const s: string[] = [];
  const x = 204;
  const y = 126;
  const w = 116;
  const h = 80;
  s.push(defs(linear('kuStagSky', 0, y, 0, y + h, [[0, '#f0a858'], [0.6, '#f8dca0'], [1, '#8aa860']])));
  s.push(inked(`M${x} ${y}h${w}v${h}h${-w}z`, '#d8a83a', 2.4));
  s.push(rect(x + 7, y + 7, w - 14, h - 14, { fill: 'url(#kuStagSky)', stroke: INK, sw: 1.6 }));
  s.push(path(`M${x + 7} ${y + 52}l18 -20l14 12l20 -22l22 20l14 -8l14 12V${y + h - 7}H${x + 7}Z`, { fill: '#6a7a9a', opacity: 0.7 }));
  s.push(path(`M${x + 7} ${y + 62}q30 -10 60 -2t42 -4V${y + h - 7}H${x + 7}Z`, { fill: '#4a6a32' }));
  // The stag, roaring at the sunset.
  const sx = x + 58;
  const sy = y + 54;
  s.push(inked(`M${sx - 16} ${sy}q2 -10 16 -10q10 0 12 -8l6 -10l4 2l-4 12q-2 8 -6 14q2 10 -2 12h-4l-1 -8h-14l-2 8h-4q-2 -6 0 -12z`, '#7a4a22', 1.4));
  s.push(path(`M${sx + 18} ${sy - 18}l-4 -10l-6 -2M${sx + 14} ${sy - 28}l4 -6M${sx + 20} ${sy - 18}l8 -8l2 -6M${sx + 26} ${sy - 24}l6 0`, { stroke: '#5a3418', sw: 1.6 }));
  s.push(path(`M${sx + 24} ${sy - 12}q6 -4 10 -2`, { stroke: '#fff4d8', sw: 1, opacity: 0.8 }));
  // The party hat on the antlers.
  s.push(inked(`M${sx + 24} ${sy - 30}l7 -16l5 15z`, '#3a8ad8', 1.2));
  s.push(path(`M${sx + 26} ${sy - 34}l7 -1M${sx + 28} ${sy - 40}l5 -1`, { stroke: '#ffd34a', sw: 1.4 }));
  s.push(circle(sx + 31, sy - 47, 2, { fill: '#ffd34a', stroke: INK, sw: 0.8 }));
  // Gilt ornaments in the corners.
  for (const [cx, cy] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as Pt[]) s.push(circle(cx, cy, 5, { fill: '#e8c050', stroke: INK, sw: 1.4 }));
  return s.join('');
}

/** The kitchen sofa: brown corduroy from the bulky-waste collection, a
 *  crocheted granny-square blanket over the back, things underneath. */
function sofa(): string {
  const s: string[] = [];
  const { x0, x1, seat } = KU.sofa;
  s.push(ellipse((x0 + x1) / 2, 338, (x1 - x0) / 2 + 6, 7, { fill: '#2a2030', opacity: 0.35 }));
  // Back.
  s.push(inked(wobble([[x0 + 10, seat + 4], [x0 + 10, 236], [x1 - 10, 236], [x1 - 10, seat + 4]], { seed: 21, wobble: 1.4 }), CORD, 2.8));
  for (let k = 0; k < 3; k++) {
    const cx0 = x0 + 16 + k * ((x1 - x0 - 32) / 3);
    const cw = (x1 - x0 - 32) / 3;
    s.push(inked(`M${n1(cx0 + 2)} ${seat}V248Q${n1(cx0 + cw / 2)} 230 ${n1(cx0 + cw - 2)} 248V${seat}Z`, k === 1 ? CORD_LIGHT : CORD, 2));
    for (let rx = cx0 + 8; rx < cx0 + cw - 4; rx += 5) s.push(line([rx, 250], [rx, seat - 2], CORD_SHADE, 1, 0.5));
    s.push(path(`M${n1(cx0 + 10)} 250q${n1(cw / 2 - 10)} -8 ${n1(cw - 20)} 0`, { stroke: '#f0a870', sw: 1.6, opacity: 0.5 }));
  }
  // The granny-square blanket over the back's right end.
  const sq = ['#e85a8a', '#f2c230', '#3aa8a0', '#8a5ad8', '#f08a2a', '#5aa83a'];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const bx = x1 - 96 + col * 15 + row * 1.5;
      const by = 228 + row * 13 + (col % 2) * 1.5;
      s.push(rect(bx, by, 14, 12, { fill: sq[(row * 5 + col) % sq.length], stroke: INK, sw: 1 }));
      s.push(rect(bx + 4, by + 3.5, 6, 5, { fill: '#f4efe4', opacity: 0.85 }));
    }
  }
  s.push(path(`M${x1 - 96} 267l3 8l4 -6l4 9l4 -7l5 8l3 -6`, { stroke: '#e85a8a', sw: 2 }));
  // Armrests.
  for (const ax of [x0, x1 - 26]) {
    s.push(inked(`M${ax} 334V262Q${ax} 248 ${ax + 13} 248Q${ax + 26} 248 ${ax + 26} 262V334Z`, CORD, 2.6));
    s.push(path(`M${ax + 5} 258q8 -6 16 0`, { stroke: CORD_LIGHT, sw: 2.4, opacity: 0.8 }));
  }
  // Seat cushions and the front.
  s.push(inked(`M${x0 + 24} ${seat + 14}V${seat - 2}Q${x0 + 24} ${seat - 6} ${x0 + 30} ${seat - 6}H${x1 - 30}Q${x1 - 24} ${seat - 6} ${x1 - 24} ${seat - 2}V${seat + 14}Z`, CORD_LIGHT, 2.2));
  s.push(line([(x0 + x1) / 2, seat - 5], [(x0 + x1) / 2, seat + 13], INK, 1.6));
  s.push(inked(`M${x0 + 24} ${seat + 14}H${x1 - 24}V330H${x0 + 24}Z`, CORD, 2.4));
  for (let rx = x0 + 30; rx < x1 - 26; rx += 5) s.push(line([rx, seat + 17], [rx, 327], CORD_SHADE, 1, 0.45));
  s.push(rect(x0 + 24, 324, x1 - x0 - 48, 6, { fill: CORD_SHADE, opacity: 0.6 }));
  // Wooden feet.
  for (const fx of [x0 + 8, x1 - 18]) s.push(inked(`M${fx} 333h10l-2 7h-6z`, '#6a3a1e', 1.4));
  // A cushion at the left armrest — where a head goes.
  s.push(inked(blob([[x0 + 22, 262], [x0 + 52, 258], [x0 + 58, 284], [x0 + 24, 290]]), '#f2c230', 2));
  s.push(path(`M${x0 + 30} 268l20 16M${x0 + 50} 266l-18 18`, { stroke: '#d89a1a', sw: 1.4 }));
  return s.join('');
}

/** The fridge: off-white, a little yellowed; the freezer at the top is its own layer. */
function fridge(): string {
  const { x, y, w } = KU.fridge;
  const s: string[] = [];
  s.push(inked(`M${x} ${KU.base + 2}V${y + 8}Q${x} ${y} ${x + 8} ${y}H${x + w - 8}Q${x + w} ${y} ${x + w} ${y + 8}V${KU.base + 2}Z`, '#ece6d2', 2.8));
  s.push(path(`M${x + w - 12} ${y + 4}V${KU.base}`, { stroke: '#c8bea2', sw: 9, opacity: 0.6 }));
  // The fridge door below the freezer, with its handle.
  s.push(inked(`M${x + 4} 222H${x + w - 4}V312H${x + 4}Z`, '#f2ecda', 2));
  s.push(inked(`M${x + w - 14} 230h6v34h-6z`, '#c8ccd4', 1.6));
  s.push(rect(x + 2, 312, w - 4, 4, { fill: '#5a5a62' }));
  // On top: the empties, and a cactus in a party hat.
  for (const [bx, col, h] of [[x + 10, '#5a3a1a', 22], [x + 22, '#2f6a3a', 26], [x + 34, '#5a3a1a', 20]] as Array<[number, string, number]>) {
    s.push(inked(`M${bx} ${y}v${-h + 9}q0 -4 3 -6v-3h4v3q3 2 3 6v${h - 9}z`, col, 1.4));
    s.push(rect(bx + 1, y - h + 12, 8, 6, { fill: '#e8dcc0' }));
  }
  s.push(inked(`M${x + 58} ${y}l2 -10h16l2 10z`, '#c8602a', 1.4));
  s.push(inked(`M${x + 62} ${y - 10}q-2 -18 6 -20q8 2 6 20z`, '#5a9a4a', 1.4));
  s.push(path(`M${x + 64} ${y - 20}l-3 -1M${x + 72} ${y - 16}l3 -1M${x + 66} ${y - 26}l-2 -2`, { stroke: '#f4efe4', sw: 0.8 }));
  s.push(inked(`M${x + 63} ${y - 29}l5 -13l5 12z`, '#e85a9a', 1.1));
  // Magnets, the Goa flyer, a note about Jörg's yoghurt.
  s.push(goaFlyer(x + 10, 230));
  s.push(group([inked('M-14 -10h28v20h-28z', '#f4f0e4', 1.1), text(0, -2, 'MEIN', { size: 5.5, fill: '#d8322a', family: HAND, weight: 700 }), text(0, 5, 'JOGHURT!', { size: 5.5, fill: '#d8322a', family: HAND, weight: 700 }), text(0, 10, '— Jörg', { size: 3.6, fill: '#3a3040', family: HAND })], `translate(${x + 66} 282) rotate(5)`));
  for (const [mx, my, col] of [[x + 30, 230, '#d8322a'], [x + 66, 271, '#3a8ad8'], [x + 20, 296, '#ffd34a'], [x + 46, 300, '#5aa83a']] as Array<[number, number, string]>) s.push(circle(mx, my, 3, { fill: col, stroke: INK, sw: 1 }));
  return s.join('');
}

/** The Goa flyer on the fridge: the same one as in the Picasso. */
function goaFlyer(x: number, y: number): string {
  return group(
    [
      inked('M0 0h40v52h-40z', '#1e1838', 1.4),
      path('M4 38l8 -14l6 8l6 -12l8 14l4 -6v12h-32z', { fill: '#2a6a3a' }),
      circle(20, 20, 9, { fill: '#ffd34a', opacity: 0.85 }),
      path('M20 11v-4M29 20h4M11 20h-4M26 14l3 -3M14 14l-3 -3', { stroke: '#ffd34a', sw: 1.2 }),
      text(20, 10, 'GOA', { size: 9, fill: '#ff5ab4', stroke: '#1e1838', sw: 1.6 }),
      text(20, 45, 'heute Nacht', { size: 4.6, fill: '#ffffff', weight: 700 }),
      text(20, 50, 'Ort: ???', { size: 4.6, fill: '#5ae0ff', weight: 700 }),
    ],
    `translate(${x} ${y}) rotate(-3)`
  );
}

/** Counter, tiles, upper cabinets, coffee machine (without its pot), toaster. */
function counter(): string {
  const s: string[] = [];
  const x0 = 502;
  const x1 = 772;
  // 70s tiles: orange, with a brown flower.
  s.push(rect(x0, 222, 366, 32, { fill: '#e8903a' }));
  for (let tx = x0; tx < 868; tx += 13) {
    for (let ty = 222; ty < 252; ty += 13) {
      s.push(rect(tx, ty, 13, 13, { stroke: '#f4d0a0', sw: 0.8 }));
      s.push(circle(tx + 6.5, ty + 6.5, 3.4, { fill: '#8a4a1e', opacity: 0.85 }) + circle(tx + 6.5, ty + 6.5, 1.3, { fill: '#f4d0a0' }));
    }
  }
  s.push(path(`M${x0} 222H868`, { stroke: INK, sw: 1.6 }));
  // Upper cabinets, one door hanging open (and empty).
  s.push(inked('M506 76h120v72h-120z', CREAM, 2.4));
  s.push(inked('M568 80h54v64h-54z', CREAM, 1.8) + inked('M580 108h3v12h-3z', '#8a6a4a', 1));
  s.push(inked('M510 80h56v64h-56z', '#2a2430', 1.8));
  s.push(path('M512 112h52', { stroke: '#5a5060', sw: 2 }));
  s.push(inked('M534 112v-10h10v10z', '#e8dcc8', 1) + path('M544 104q4 0 4 4', { stroke: INK, sw: 1.2 }));
  s.push(inked('M510 80l-22 6v66l22 -4z', '#ddd2b4', 1.8));
  s.push(inked('M494 112h3v14h-3z', '#8a6a4a', 1));
  // Base cabinets, the kick plate, the worktop.
  s.push(inked(`M${x0} 262H${x1}V${KU.base}H${x0}Z`, CREAM, 2.4));
  for (const [dx, dw] of [[x0 + 4, 86], [x0 + 92, 86], [x0 + 180, 86]] as Pt[]) {
    s.push(rect(dx, 266, dw, 40, { stroke: '#b8a878', sw: 1.6 }, 2));
    s.push(inked(`M${dx + dw / 2 - 8} 270h16v3h-16z`, '#8a6a4a', 1));
  }
  // The sink cabinet's door has come off its top hinge.
  s.push(inked('M594 266l84 4l-2 40l-84 -2z', '#e4dab8', 1.8));
  s.push(rect(x0, 306, x1 - x0, 10, { fill: '#5a5060', stroke: INK, sw: 1.4 }));
  s.push(inked(`M${x0 - 4} 248H${x1 + 2}V262H${x0 - 4}Z`, WOOD, 2.4));
  s.push(path(`M${x0 - 2} 254H${x1}`, { stroke: '#e8c080', sw: 1.6, opacity: 0.8 }));
  // The coffee machine: black plastic tower, filter arm, warming plate.
  const m = KU.machine;
  s.push(inked(`M${m.x} 240h${m.w}v8h${-m.w}z`, '#2a2a30', 2));
  s.push(inked(`M${m.x + 30} 248V${m.y}h26v56z`, '#2e2e36', 2.2));
  s.push(rect(m.x + 46, m.y + 12, 5, 30, { fill: '#9ac8e8', stroke: INK, sw: 1 }, 2));
  s.push(rect(m.x + 47, m.y + 34, 3, 7, { fill: '#5a8ac8' }));
  s.push(inked(`M${m.x} ${m.y}h56v16h-56z`, '#3a3a44', 2.2));
  s.push(inked(`M${m.x + 4} ${m.y + 16}h26l-4 8h-18z`, '#2a2a30', 1.6));
  s.push(ellipse(m.x + 18, 243, 15, 2.6, { fill: '#5a5a62', stroke: INK, sw: 1.2 }));
  s.push(circle(m.x + 42, 236, 2.4, { fill: '#5a1a1a', stroke: INK, sw: 0.8 }));
  s.push(text(m.x + 18, m.y + 11, 'AROMA 2000', { size: 5, fill: '#c8c8d0', weight: 700 }));
  // The coffee tin (scraped out down to one last load), the toaster.
  s.push(inked('M572 226h18v22h-18z', '#d8322a', 1.6) + inked('M571 222h20v5h-20z', '#e8e4dc', 1.2));
  s.push(text(581, 239, 'KAFFEE', { size: 3.8, fill: '#ffe6a0', weight: 900 }));
  s.push(inked('M598 248v-16q0 -4 4 -4h22q4 0 4 4v16z', '#c8ccd4', 2));
  s.push(path('M602 232h22', { stroke: '#f4f4f8', sw: 1.4, opacity: 0.8 }));
  s.push(inked('M606 228l1 -8h10l1 8z', '#2a1e18', 1.4));
  s.push(path('M609 221q3 -4 6 0', { stroke: '#8a8a8a', sw: 1, opacity: 0.6 }));
  return s.join('');
}

/** The window over the sink (the view behind it is the sky layer). */
function windowFrame(): string {
  const { x, y, w, h } = KU.window;
  const s: string[] = [];
  s.push(path(`M${x - 6} ${y - 6}H${x + w + 6}V${y + h + 2}H${x - 6}Z M${x} ${y}V${y + h}H${x + w}V${y}Z`, { fill: '#f0ece0', stroke: INK, sw: 2.4, extra: 'fill-rule="evenodd"' }));
  s.push(rect(x + w / 2 - 3, y, 6, h, { fill: '#f0ece0', stroke: INK, sw: 1.6 }));
  s.push(rect(x, y + 50, w, 5, { fill: '#f0ece0', stroke: INK, sw: 1.4 }));
  s.push(path(`M${x + 8} ${y + 40}l18 -30M${x + 66} ${y + 44}l12 -20`, { stroke: '#ffffff', sw: 3, opacity: 0.3 }));
  // The sill: a dead basil plant, the party's speaker.
  s.push(inked(`M${x - 10} ${y + h}H${x + w + 10}v7H${x - 10}z`, '#f4f0e4', 2));
  s.push(inked(`M${x + 2} ${y + h}l2 -12h14l2 12z`, '#c8602a', 1.4));
  s.push(path(`M${x + 11} ${y + h - 12}q-6 -10 -10 -6M${x + 11} ${y + h - 12}q4 -12 9 -8M${x + 11} ${y + h - 12}v-10`, { stroke: '#8a7a3a', sw: 1.6 }));
  s.push(inked(`M${x + 84} ${y + h}v-14q0 -3 3 -3h16q3 0 3 3v14z`, '#2a2a34', 1.6));
  for (const gy of [y + h - 13, y + h - 9, y + h - 5]) s.push(path(`M${x + 88} ${gy}h14`, { stroke: '#5a5a6a', sw: 1 }));
  // A flowery curtain, bunched to one side.
  s.push(inked(`M${x - 4} ${y - 2}h20q-6 40 2 80q-10 30 -6 50h-16z`, '#f08a2a', 1.8));
  for (const [fx, fy] of [[x + 4, y + 14], [x + 8, y + 48], [x + 2, y + 82], [x + 6, y + 114]] as Pt[]) s.push(circle(fx, fy, 3, { fill: '#ffd34a', stroke: '#b85a1a', sw: 1 }));
  s.push(path(`M${x - 10} ${y - 4}H${x + w + 10}`, { stroke: '#8a8a94', sw: 2.4 }));
  return s.join('');
}

/** The sink: a mountain of dishes from the party, and the semester before. */
function sinkDishes(): string {
  const s: string[] = [];
  const cx = KU.sink.x + KU.sink.w / 2;
  s.push(ellipse(cx, 251, 44, 3, { fill: '#3a3a44', stroke: INK, sw: 1.6 }));
  // The tap.
  s.push(path(`M738 250V222q0 -8 -8 -8h-8`, { stroke: INK, sw: 5 }) + path(`M738 250V222q0 -8 -8 -8h-8`, { stroke: '#d8dce4', sw: 2.6 }));
  // A leaning stack of plates, pots, a pan, mugs on top, a pizza tray.
  s.push(inked('M654 250l6 -54l14 2l-6 52z', '#d8d8e0', 1.6));
  s.push(path('M656 214l12 2M658 230l12 2', { stroke: '#a8a8b8', sw: 1 }));
  for (let k = 0; k < 7; k++) {
    const py = 246 - k * 6;
    s.push(ellipse(cx + 4 + (k % 2 ? 3 : -2), py, 26 - k, 4, { fill: k % 3 === 1 ? '#e8d8b0' : '#f4f2ec', stroke: INK, sw: 1.4 }));
  }
  s.push(ellipse(cx + 4, 206, 16, 3, { fill: '#d8c070', opacity: 0.8 }));
  s.push(inked(`M${cx - 18} 206v-16h26v16z`, '#8a8a94', 1.8));
  s.push(path(`M${cx - 20} 194h-6M${cx + 8} 194h6`, { stroke: INK, sw: 2.4 }));
  s.push(inked(`M${cx - 6} 190l20 -22l4 3l-18 22z`, '#5a5a62', 1.4));
  s.push(ellipse(cx + 12, 186, 12, 4, { fill: '#2a2a30', stroke: INK, sw: 1.4 }));
  s.push(path(`M${cx + 20} 184l18 -12`, { stroke: INK, sw: 4 }) + path(`M${cx + 20} 184l18 -12`, { stroke: '#3a3a44', sw: 2 }));
  for (const [mx, my, col] of [[cx - 30, 222, '#3a8ad8'], [cx + 22, 230, '#e85a9a'], [cx - 10, 182, '#ffd34a']] as Array<[number, number, string]>) {
    s.push(inked(`M${mx - 6} ${my}v-12h12v12z`, col, 1.4) + path(`M${mx + 6} ${my - 9}q5 0 5 4t-5 4`, { stroke: INK, sw: 1.4 }));
  }
  // A glass with a straw, a ladle sticking out of it all.
  s.push(inked(`M${cx + 30} 246l-2 -18h10l-2 18z`, '#cfe8f0', 1.2) + path(`M${cx + 34} 230l6 -14`, { stroke: '#e85a9a', sw: 1.6 }));
  return s.join('');
}

/** The stove and its hood; the oven's window and knob are a layer. */
function stove(): string {
  const s: string[] = [];
  const x = KU.stove.x;
  const w = KU.stove.w;
  // The hood with its chimney, greasy.
  s.push(inked(`M${x + 32} 26h28v124h-28z`, '#c8ccd4', 2));
  s.push(inked(`M${x + 4} 186L${x + 18} 148H${x + 74} L${x + 88} 186Z`, '#d8dce4', 2.4));
  s.push(path(`M${x + 6} 184H${x + 86}`, { stroke: '#8a8a94', sw: 3 }));
  s.push(path(`M${x + 30} 186q1 6 0 9`, { stroke: '#b89a3a', sw: 2.4, opacity: 0.8 }));
  s.push(circle(x + 30, 197, 1.6, { fill: '#b89a3a', opacity: 0.8 }));
  // Body, cooktop, burners, a pan with yesterday's scrambled eggs.
  s.push(inked(`M${x} 256H${x + w}V${KU.base}H${x}Z`, ENAMEL, 2.6));
  s.push(inked(`M${x - 2} 248H${x + w + 2}V257H${x - 2}Z`, '#2a2a30', 2));
  for (const bx of [x + 22, x + 66]) s.push(ellipse(bx, 252, 13, 2.6, { stroke: '#5a5a66', sw: 1.4 }));
  s.push(inked(`M${x + 8} 250q14 6 28 0l-2 -6h-24z`, '#3a3a44', 1.6));
  s.push(ellipse(x + 22, 245, 12, 2.4, { fill: '#f2d050', stroke: INK, sw: 1 }));
  s.push(path(`M${x + 36} 246l18 -6`, { stroke: INK, sw: 3.6 }) + path(`M${x + 36} 246l18 -6`, { stroke: '#2a2a30', sw: 1.6 }));
  // The knob panel: four small knobs (the oven's is the layer's).
  s.push(rect(x + 2, 258, w - 4, 14, { fill: '#e4e0d4', stroke: INK, sw: 1.2 }));
  for (const kx of [x + 12, x + 26, x + 40, x + 54]) s.push(circle(kx, 265, 4, { fill: '#2a2a30', stroke: INK, sw: 1 }) + line([kx, 262], [kx, 264], '#f4f4f8', 1.2));
  // The oven door's frame and handle (its window is the layer's).
  s.push(inked(`M${x + 4} 274H${x + w - 4}V312H${x + 4}Z`, ENAMEL, 2));
  s.push(path(`M${x + 12} 278H${x + w - 12}`, { stroke: INK, sw: 4 }) + path(`M${x + 12} 278H${x + w - 12}`, { stroke: '#c8ccd4', sw: 2 }));
  s.push(rect(x, 312, w, 4, { fill: '#5a5060' }));
  return s.join('');
}

/** The smoke detector on the ceiling: lid open, battery gone (it went into the party speaker). */
function smokeDetector(): string {
  const cx = 818;
  return [
    ellipse(cx, 33, 13, 4, { fill: '#f4f2ec', stroke: INK, sw: 1.6 }),
    path(`M${cx - 5} 36q-2 8 2 12M${cx + 1} 36q4 6 0 10`, { stroke: '#d8322a', sw: 1 }),
    group(ellipse(0, 0, 12, 3.6, { fill: '#e8e4dc', stroke: INK, sw: 1.4 }) + circle(-4, 0, 1, { fill: '#5a5a62' }), `translate(${cx + 9} 46) rotate(58)`),
    path(`M${cx - 7} 36l-4 10`, { stroke: '#f4f2ec', sw: 2 }),
  ].join('');
}

/** The broom cupboard, with the cleaning rota nobody has ticked since October. */
function closet(): string {
  const { x, y, w } = KU.closet;
  const s: string[] = [];
  s.push(inked(`M${x} ${KU.base}V${y}H${x + w}V${KU.base}Z`, '#ddd0b0', 2.6));
  s.push(rect(x + 5, y + 6, w - 10, KU.base - y - 14, { stroke: '#b8a878', sw: 1.6 }, 2));
  s.push(circle(x + w - 10, 222, 3, { fill: '#8a6a4a', stroke: INK, sw: 1 }));
  // The rota.
  const px = x + 9;
  const py = y + 22;
  s.push(inked(`M${px} ${py}h48v66h-48z`, '#f8f6ee', 1.2));
  s.push(text(px + 24, py + 8, 'PUTZPLAN', { size: 6, fill: '#2a2030' }));
  const names = ['Jörg', 'Lena', 'Tim', 'Aylin'];
  names.forEach((nm, i) => s.push(text(px + 3, py + 18 + i * 8, nm, { size: 4.4, fill: '#3a3040', anchor: 'start', weight: 700 })));
  for (let c = 0; c < 4; c++) s.push(line([px + 20 + c * 7, py + 12], [px + 20 + c * 7, py + 44], '#a8a8b8', 0.6));
  for (let r = 0; r < 5; r++) s.push(line([px + 2, py + 12 + r * 8], [px + 46, py + 12 + r * 8], '#a8a8b8', 0.6));
  s.push(path(`M${px + 22} ${py + 15}l2 2l3 -4`, { stroke: '#3a8a4a', sw: 1 }));
  s.push(text(px + 24, py + 52, 'Gefrierfach', { size: 4.6, fill: '#d8322a', weight: 900 }));
  s.push(text(px + 24, py + 58, 'ABTAUEN!!!', { size: 5, fill: '#d8322a', weight: 900 }));
  s.push(text(px + 24, py + 64, '(nächste Woche)', { size: 3.4, fill: '#5a5060', family: HAND }));
  s.push(circle(px + 24, py + 1, 1.6, { fill: '#d8322a', stroke: INK, sw: 0.6 }));
  return s.join('');
}

/** The empties: a yellow bag about to burst, a crate, a whole army of bottles. */
function empties(): string {
  const s: string[] = [];
  s.push(inked(blob([[942, 318], [940, 286], [948, 268], [958, 262], [972, 266], [980, 286], [982, 318]]), '#f2d84a', 2.2));
  s.push(path('M952 262l4 -8l4 8M958 258l6 -4', { stroke: INK, sw: 1.4 }));
  for (const [bx, by] of [[950, 290], [962, 282], [970, 300], [955, 304]] as Pt[]) s.push(rect(bx, by, 6, 12, { fill: '#c8a83a', opacity: 0.8 }));
  s.push(path('M946 280q10 -4 30 2', { stroke: '#fff4a0', sw: 2, opacity: 0.7 }));
  s.push(inked('M986 322v-32h40v32z', '#2f7a3a', 2));
  s.push(rect(990, 296, 32, 8, { fill: '#1e5a2a', stroke: INK, sw: 1 }));
  for (let k = 0; k < 4; k++) s.push(inked(`M${990 + k * 8} 290v-12q0 -3 2 -4v-4h3v4q2 1 2 4v12z`, '#5a3a1a', 1));
  // The bottle army along the wall.
  const r = rng(17);
  for (let bx = 1030; bx < 1150; bx += 6.5) {
    const h = 20 + r() * 6;
    const col = r() < 0.6 ? '#5a3a1a' : r() < 0.5 ? '#2f6a3a' : '#c8d8d0';
    s.push(inked(`M${n1(bx)} 318v${n1(-h + 8)}q0 -3 2 -4v-4h3v4q2 1 2 4v${n1(h - 8)}z`, col, 1));
  }
  return s.join('');
}

/** The pinboard, the radiator with a sock drying on it. */
function pinboardAndRadiator(): string {
  const s: string[] = [];
  s.push(inked('M1024 130h96v76h-96z', '#c8965a', 2.4));
  s.push(rect(1028, 134, 88, 68, { fill: '#b8864a', opacity: 0.6 }));
  const r = rng(23);
  for (let k = 0; k < 80; k++) s.push(circle(1028 + r() * 88, 134 + r() * 68, 0.8, { fill: '#8a5a2a', opacity: 0.5 }));
  // Polaroids from yesterday, a flyer, the house rules.
  for (const [px, py, rot, col] of [[1032, 140, -6, '#e85a9a'], [1054, 144, 4, '#3a8ad8'], [1036, 170, 3, '#ffd34a']] as Array<[number, number, number, string]>) {
    s.push(group([inked('M0 0h20v24h-20z', '#f8f6ee', 1), rect(2, 2, 16, 16, { fill: '#3a2a4a' }), circle(10, 10, 4, { fill: col, opacity: 0.8 }), circle(6, 7, 1.6, { fill: '#ffffff', opacity: 0.6 })], `translate(${px} ${py}) rotate(${rot})`));
  }
  s.push(group([inked('M0 0h30v40h-30z', '#f4f0e4', 1), text(15, 8, 'WG-REGELN', { size: 4.2, fill: '#2a2030' }), ...[0, 1, 2, 3, 4].map((i) => line([4, 14 + i * 5], [26 - (i % 2) * 6, 14 + i * 5], '#8a8a94', 1))], 'translate(1080 140) rotate(2)'));
  for (const [tx, ty, col] of [[1042, 141, '#d8322a'], [1064, 145, '#3a8ad8'], [1046, 171, '#5aa83a'], [1095, 141, '#ffd34a']] as Array<[number, number, string]>) s.push(circle(tx, ty, 1.8, { fill: col, stroke: INK, sw: 0.6 }));
  // The radiator.
  s.push(inked('M1036 226h82v62h-82z', '#ece8dc', 2));
  for (let rx = 1042; rx < 1116; rx += 7) s.push(line([rx, 230], [rx, 284], '#b8b4a8', 2));
  s.push(inked('M1112 288v10h6v-10z', '#c8c4b8', 1));
  s.push(inked('M1060 224q2 16 -2 26l8 4q6 -14 2 -30z', '#e85a5a', 1.4));
  s.push(path('M1058 236h10M1060 244h8', { stroke: '#ffffff', sw: 1.6 }));
  return s.join('');
}

/** The outer wall, cut through (concrete, hatched), with the balcony door's frame. */
function wallCut(): string {
  const { x0, x1, lintel } = KU.wall;
  const s: string[] = [];
  s.push(inked(`M${x0} -10H${x1}V${lintel}H${x0}Z`, '#a8a29a', 2.6));
  // The cut through the concrete, hatched.
  const hatch: string[] = [];
  for (let k = -24; k < 8; k++) hatch.push(line([x0 + k * 9, -10], [x0 + k * 9 + 120, lintel], '#7a746c', 1.2, 0.7));
  s.push(defs(`<clipPath id="kuCut"><rect x="${x0 + 1}" y="-10" width="${x1 - x0 - 2}" height="${lintel + 9}"/></clipPath>`));
  s.push(group(hatch.join(''), undefined, 'clip-path="url(#kuCut)"'));
  // Through the doorway: the far jamb, lit from the balcony side.
  s.push(defs(linear('kuJamb', x0, 0, x1, 0, [[0, '#b8b0a0'], [1, '#e4ddcc']])));
  s.push(inked(`M${x0 + 6} ${lintel + 6}H${x1 - 6}V${KU.base + 2}H${x0 + 6}Z`, 'url(#kuJamb)', 1.6));
  s.push(inked(`M${x0 + 18} ${lintel + 14}H${x1 - 18}V${KU.base - 4}H${x0 + 18}Z`, '#f0ece4', 1.2));
  s.push(path(`M${x0 + 22} ${lintel + 18}V${KU.base - 8}`, { stroke: '#c8c0b0', sw: 2 }));
  // The wall's footprint on the floor, from the door to the cut: grey
  // terrazzo, walked over to get out on the balcony.
  s.push(inked(`M${x0 - 2} ${KU.base + 2}L${x1} ${KU.balcony.back}V452H${x0 - 2}Z`, '#aca69c', 2));
  const tr = rng(77);
  for (let k = 0; k < 90; k++) s.push(circle(x0 + tr() * (x1 - x0), KU.base + 10 + tr() * 130, 0.6 + tr() * 0.9, { fill: tr() < 0.5 ? '#7a746a' : '#e2dccf', opacity: 0.7 }));
  for (const y of [362, 410]) s.push(path(`M${x0} ${y}H${x1}`, { stroke: '#7a746a', sw: 1.4 }));
  s.push(rect(x0 - 2, 440, x1 - x0 + 2, 12, { fill: '#8a847a', stroke: INK, sw: 2 }));
  // The door frame and the threshold.
  s.push(inked(`M${x0} ${lintel}H${x1}V${lintel + 8}H${x0}Z`, '#f0ece4', 1.8));
  s.push(inked(`M${x0} ${lintel}h8V${KU.base + 6}h-8z`, '#f0ece4', 1.8));
  s.push(inked(`M${x1 - 8} ${lintel}h8V${KU.balcony.back}h-8z`, '#f0ece4', 1.8));
  s.push(inked(`M${x0 - 4} ${KU.base + 2}L${x1 + 6} ${KU.balcony.back - 2}L${x1 + 12} 334L${x0 - 2} 330Z`, '#b8bcc4', 1.8));
  return s.join('');
}

/** The balcony door, swung open: glass in a white frame, nearly edge-on. */
function balconyDoorLeaf(): string {
  const x = KU.wall.x1;
  return [
    inked(`M${x} ${KU.wall.lintel + 4}L${x + 30} ${KU.wall.lintel - 8}L${x + 30} 342L${x} ${KU.balcony.back}Z`, '#f0ece4', 2),
    path(`M${x + 5} ${KU.wall.lintel + 10}L${x + 25} ${KU.wall.lintel + 2}L${x + 25} 330L${x + 5} 316Z`, { fill: '#a8d0e8', opacity: 0.45, stroke: INK, sw: 1.2 }),
    path(`M${x + 9} ${KU.wall.lintel + 30}l12 -6M${x + 9} ${KU.wall.lintel + 50}l8 -4`, { stroke: '#ffffff', sw: 2, opacity: 0.6 }),
    inked(`M${x + 24} 236h4v18h-4z`, '#d8dce4', 1),
  ].join('');
}

function linoleum(): string {
  const s: string[] = [];
  const VX = 840;
  const VY = -1500;
  const xAt = (x: number, y: number) => VX + ((x - VX) * (y - VY)) / (KU.base - VY);
  const rows = [KU.base, 327, 340, 355, 372, 392, 415, 441, 470];
  const cols: number[] = [];
  for (let x = -120; x <= 1240; x += 34) cols.push(x);
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < cols.length - 1; j++) {
      const q: Pt[] = [
        [xAt(cols[j], rows[i]), rows[i]],
        [xAt(cols[j + 1], rows[i]), rows[i]],
        [xAt(cols[j + 1], rows[i + 1]), rows[i + 1]],
        [xAt(cols[j], rows[i + 1]), rows[i + 1]],
      ];
      s.push(path(poly(q), { fill: (i + j) % 2 ? '#a88e64' : '#d6c49a' }));
    }
  }
  s.push(rect(-10, KU.base, 1180, 160, { fill: 'url(#kuFloorShade)' }));
  return group(s, undefined, 'clip-path="url(#kuKitchenFloor)"');
}

/** What the party left on the floor. */
function floorMess(): string {
  const s: string[] = [];
  const r = rng(31);
  const conf = ['#e85a9a', '#ffd34a', '#3a8ad8', '#5aa83a', '#f08a2a'];
  for (let k = 0; k < 120; k++) {
    const x = 20 + r() * 1130;
    const y = KU.base + 6 + r() * 128;
    s.push(rect(x, y, 2.4, 1.6, { fill: conf[k % conf.length], opacity: 0.9, extra: `transform="rotate(${Math.round(r() * 90)} ${n1(x)} ${n1(y)})"` }));
  }
  // An empty pizza box by the sofa, a beer puddle, bottle caps.
  s.push(inked('M176 352l54 -4l6 18l-56 4z', '#f4ecd8', 1.6));
  s.push(inked('M176 352l54 -4l-4 -16l-48 6z', '#e8d8b8', 1.4));
  s.push(ellipse(206, 359, 16, 3.4, { fill: '#c88a4a', opacity: 0.5 }));
  s.push(text(204, 347, 'PIZZA', { size: 6, fill: '#d8322a', rotate: -4 }));
  s.push(ellipse(330, 372, 26, 5, { fill: '#e8b84a', opacity: 0.4 }));
  s.push(ellipse(326, 371, 12, 2, { fill: '#fff4c0', opacity: 0.5 }));
  for (const [cx, cy] of [[420, 352], [446, 400], [610, 380], [700, 426], [806, 360], [880, 430]] as Pt[]) s.push(ellipse(cx, cy, 3, 1.4, { fill: '#c8c8d0', stroke: INK, sw: 0.8 }));
  // A party hat, flattened; a lone sock; a bottle rolled under the sofa.
  s.push(inked('M520 366l20 -8l-4 14z', '#5aa83a', 1.2) + circle(522, 366, 2, { fill: '#ffd34a', stroke: INK, sw: 0.6 }));
  s.push(inked('M760 404q10 -4 16 2q4 6 -4 8l-12 0z', '#3a8ad8', 1.2));
  s.push(inked('M290 336l26 4l0 5l-26 -4z', '#2f6a3a', 1.2));
  return s.join('');
}

/** The balcony: the slab above, the floor, the railing, what lives out there. */
function balcony(): string {
  const s: string[] = [];
  const { x0, x1, back, rail } = KU.balcony;
  // The next floor's balcony overhead.
  s.push(inked(`M${x0} -10H1690V20L${x0} 28Z`, '#c4beb2', 2.4));
  s.push(inked(`M${x0} 20H1690V32H${x0}Z`, '#9a948a', 2));
  s.push(path(`M1418 32v12`, { stroke: INK, sw: 1.4 }) + circle(1418, 50, 6, { fill: '#f4f0d8', stroke: INK, sw: 1.4 }));
  // The floor: washed-concrete slabs.
  const VX = 1400;
  const VY = -1500;
  const xAt = (x: number, y: number) => VX + ((x - VX) * (y - VY)) / (back - VY);
  s.push(path(poly([[x0, back], [x1, back], [xAt(x1, 444), 444], [x0, 444]]), { fill: CONCRETE }));
  const r = rng(41);
  for (let k = 0; k < 400; k++) s.push(circle(x0 + r() * (x1 - x0), back + r() * 122, 0.7 + r() * 0.8, { fill: r() < 0.5 ? '#8a8478' : '#d8d2c4', opacity: 0.6 }));
  for (const y of [350, 386, 430]) s.push(path(`M${x0} ${y}H${n1(xAt(x1, y))}`, { stroke: '#8a8478', sw: 1.6 }));
  for (let x = x0 + 60; x < x1; x += 70) s.push(path(`M${n1(x)} ${back}L${n1(xAt(x, 444))} 444`, { stroke: '#8a8478', sw: 1.6 }));
  s.push(rect(x0 - 2, 440, xAt(x1, 450) - x0 + 4, 12, { fill: '#8a847a', stroke: INK, sw: 2 }));
  s.push(path(`M${x0} ${back}H${x1}`, { stroke: INK, sw: 2 }));
  // Back railing: green-painted steel, bars, a handrail.
  for (let x = x0 + 4; x < x1; x += 10) s.push(line([x, rail + 4], [x, back - 2], RAIL, 2.2));
  s.push(path(`M${x0} ${back - 6}H${x1}`, { stroke: INK, sw: 5 }) + path(`M${x0} ${back - 6}H${x1}`, { stroke: RAIL, sw: 3 }));
  for (let x = x0 + 26; x < x1; x += 76) s.push(inked(`M${x - 3} ${rail}h6V${back}h-6z`, RAIL, 1.4));
  s.push(path(`M${x0} ${rail}H${x1 + 2}`, { stroke: INK, sw: 8 }) + path(`M${x0} ${rail}H${x1 + 2}`, { stroke: RAIL, sw: 5.4 }) + path(`M${x0} ${rail - 1.4}H${x1}`, { stroke: RAIL_LIGHT, sw: 1.6 }));
  // The side railing at the corner, edge-on: it runs towards us.
  for (let t = 0; t <= 1.001; t += 0.1) {
    const x = x1 + t * 6;
    s.push(line([x, rail + t * 126 + 4], [x, back + t * 118], RAIL, 2));
  }
  s.push(path(`M${x1} ${rail}L${x1 + 6} ${rail + 126}`, { stroke: INK, sw: 8 }) + path(`M${x1} ${rail}L${x1 + 6} ${rail + 126}`, { stroke: RAIL, sw: 5 }));
  s.push(inked(`M${x1 - 3} ${rail}h7V${back + 2}h-7z`, RAIL, 1.4));
  s.push(inked(`M${x1 + 3} ${rail + 126}h7V444h-7z`, RAIL, 1.4));
  // Fairy lights along the handrail.
  const bulbs = ['#ffd34a', '#e85a9a', '#5ad8ff', '#8aff5a'];
  let bi = 0;
  for (let x = x0 + 40; x < x1 - 10; x += 18, bi++) {
    const sag = 4 + Math.sin(((x - x0) / 36) * Math.PI) * 3;
    s.push(path(`M${x} ${rail + 2}q9 ${n1(sag * 2)} 18 0`, { stroke: '#2a2a30', sw: 0.9 }));
    s.push(ellipse(x + 9, rail + 3 + sag, 2, 2.8, { fill: bulbs[bi % 4], stroke: INK, sw: 0.7 }));
  }
  // Crates of empties against the railing.
  for (const [cx, cy, col] of [[1262, 296, '#d8322a'], [1264, 270, '#2f6a3a'], [1306, 296, '#d8322a']] as Array<[number, number, string]>) {
    s.push(inked(`M${cx} ${cy + 26}v-26h40v26z`, col, 2));
    s.push(rect(cx + 4, cy + 6, 32, 8, { fill: '#000000', opacity: 0.25 }));
    for (let k = 0; k < 4; k++) s.push(inked(`M${cx + 5 + k * 8} ${cy}v-8q0 -3 2 -4v-3h3v3q2 1 2 4v8z`, '#5a3a1a', 0.9));
  }
  // A camping chair.
  s.push(path('M1360 324l22 -40M1394 324l-22 -40M1358 296h38', { stroke: INK, sw: 3.6 }) + path('M1360 324l22 -40M1394 324l-22 -40M1358 296h38', { stroke: '#c8ccd4', sw: 1.8 }));
  s.push(inked('M1356 296q20 10 42 0l4 -42q-24 -6 -48 0z', '#2a6ad8', 2));
  s.push(path('M1360 266q18 -4 38 0', { stroke: '#5a9af8', sw: 2 }));
  // The ashtray jar on the handrail.
  s.push(inked('M1342 248v-12q0 -2 2 -2h12q2 0 2 2v12z', '#cfe4ec', 1.2));
  s.push(rect(1344, 240, 12, 7, { fill: '#8a7a6a', opacity: 0.7 }) + path('M1346 238l3 -6M1352 239l4 -5', { stroke: '#f4efe4', sw: 1.6 }));
  // Jörg's tomato plant, long dead.
  s.push(inked('M1428 322l-3 -22h30l-3 22z', '#c8602a', 1.8));
  s.push(path('M1440 300V232', { stroke: '#a88a5a', sw: 2 }));
  s.push(path('M1440 296q-12 -14 -8 -30M1440 282q10 -10 12 -26M1440 262q-8 -6 -10 -18', { stroke: '#8a7a3a', sw: 2 }));
  for (const [lx, ly] of [[1432, 266], [1452, 256], [1430, 244], [1446, 280]] as Pt[]) s.push(path(`M${lx} ${ly}q-4 6 -2 10`, { stroke: '#7a6a2a', sw: 2.4 }));
  s.push(group([inked('M-12 -5.5h24v11h-24z', '#f4f0e4', 0.9), text(0, 2.2, 'JÖRGS', { size: 6, fill: '#2a2030' })], 'translate(1441 311) rotate(-4)'));
  // A disposable barbecue, cold.
  s.push(inked('M1470 312h44l-4 8h-36z', '#c8ccd4', 1.6) + path('M1476 320l-4 6M1508 320l4 6', { stroke: INK, sw: 1.6 }));
  s.push(path('M1474 312l6 -3l6 3l6 -3l6 3l6 -3l6 3', { stroke: '#3a3a44', sw: 1.6 }));
  // The drying rack with somebody's party shirt.
  s.push(path('M1528 324l40 -56M1588 324l-40 -56M1524 296h68M1530 286h56M1536 276h44', { stroke: INK, sw: 3 }) + path('M1528 324l40 -56M1588 324l-40 -56M1524 296h68M1530 286h56M1536 276h44', { stroke: '#e8e8ec', sw: 1.4 }));
  s.push(inked('M1540 276h22l3 24h-8l-2 -10h-8l-2 10h-8z', '#ff5ab4', 1.4));
  s.push(text(1551, 290, '★', { size: 9, fill: '#ffd34a' }));
  s.push(inked('M1570 286q4 18 -2 24h6q6 -10 2 -24z', '#f4f0e4', 1.2));
  return s.join('');
}

export function kuecheBg(): string {
  return [
    defs(
      grainDefs(57),
      linear('kuWall', 0, 30, 0, KU.base, [[0, '#9aae7e'], [0.35, WALL], [1, '#aabb88']]),
      linear('kuFloorShade', 0, KU.base, 0, 450, [[0, '#3a2a3a', 0.25], [0.3, '#3a2a3a', 0], [1, '#2a1a2a', 0.18]]),
      `<clipPath id="kuWallClip"><path clip-rule="evenodd" d="M0 0H1162V${KU.base + 4}H0Z M636 92V220H748V92Z"/></clipPath>`,
      `<clipPath id="kuKitchenFloor"><path d="M-10 ${KU.base}H${KU.wall.x0 + 2}V460H-10Z"/></clipPath>`,
      `<clipPath id="kuOpaque"><path clip-rule="evenodd" d="M0 0H1680V450H0Z ${SEE_THROUGH}"/></clipPath>`
    ),
    group(ceilingAndWall(), undefined, 'clip-path="url(#kuWallClip)"'),
    linoleum(),
    door(),
    garland(),
    stag(),
    sofa(),
    fridge(),
    counter(),
    windowFrame(),
    sinkDishes(),
    stove(),
    smokeDetector(),
    closet(),
    empties(),
    pinboardAndRadiator(),
    floorMess(),
    balcony(),
    wallCut(),
    balconyDoorLeaf(),
    // The neon's light on the floor.
    glow('kuFloorPool', 640, 380, 420, '#fffbe0', 0.16, 60),
    group([vignette('kuVig', KU.w, KU.h, 0.35, '#1e1630'), grainOverlay(KU.w, KU.h, 0.3, 0.22)], undefined, 'clip-path="url(#kuOpaque)"'),
  ].join('');
}

// ---- the view: Waldhäuser Ost, Tübingen below, the Alb on the horizon -------------------

/** The sky and what's under it, for the kitchen window and the balcony, in
 *  the afternoon or (after the nap) at sunset. Drawn under the backdrop. */
export function view(evening: boolean): string {
  const s: string[] = [];
  const sky: Array<[number, string]> = evening
    ? [[0, '#2e2c74'], [0.35, '#7a4a94'], [0.62, '#e2607a'], [0.82, '#ff9a52'], [1, '#ffd88a']]
    : [[0, '#7ab4e0'], [0.5, '#b8d8ec'], [0.85, '#eaeccc'], [1, '#f4e8b8']];
  s.push(defs(linear('kuSky', 0, 0, 0, 260, sky)));
  // --- the kitchen window: the neighbouring tower blocks
  const w = KU.window;
  s.push(`<clipPath id="kuWin"><rect x="${w.x}" y="${w.y}" width="${w.w}" height="${w.h}"/></clipPath>`);
  const win: string[] = [rect(w.x, w.y, w.w, w.h, { fill: 'url(#kuSky)' })];
  if (!evening) win.push(puff(700, 112, 26, 8, 5, 3), puff(660, 130, 14, 5, 4, 8));
  else win.push(glow('kuWinSun', 748, 200, 80, '#ffb050', 0.5, 40));
  const blocks: Array<[number, number, number, string]> = [[646, 132, 44, '#9a9cac'], [700, 150, 56, '#8a8c9c']];
  const r = rng(61);
  for (const [bx, by, bw, col] of blocks) {
    win.push(inked(`M${bx} ${w.y + w.h + 4}V${by}h${bw}V${w.y + w.h + 4}z`, evening ? '#5a4a6a' : col, 1.6));
    for (let wy = by + 6; wy < w.y + w.h; wy += 9) {
      for (let wx = bx + 4; wx < bx + bw - 4; wx += 8) {
        const lit = evening && r() < 0.45;
        win.push(rect(wx, wy, 5, 5, { fill: lit ? '#ffd870' : evening ? '#2e2448' : '#6a6c7c' }));
      }
      win.push(line([bx, wy + 7], [bx + bw, wy + 7], evening ? '#3a2e4a' : '#7a7c8c', 1));
    }
  }
  s.push(group(win, undefined, 'clip-path="url(#kuWin)"'));
  if (evening) s.push(glow('kuWinGlow', w.x + w.w / 2, w.y + w.h, 110, '#ff9a52', 0.25, 50));

  // --- the balcony's view
  const x0 = KU.balcony.x0;
  const out: string[] = [rect(x0, 0, 1680 - x0, 450, { fill: 'url(#kuSky)' })];
  if (evening) {
    out.push(glow('kuSun', 1500, 200, 220, '#ffd27a', 0.6, 120));
    out.push(circle(1500, 196, 22, { fill: '#ffe6a0', opacity: 0.95 }));
    out.push(path(`M${x0} 96q120 -14 240 -4t230 -6`, { stroke: '#ffb0a0', sw: 6, opacity: 0.4 }));
    out.push(path(`M${x0 + 40} 130q140 -8 260 4t160 -10`, { stroke: '#ff9a7a', sw: 4, opacity: 0.4 }));
  } else {
    out.push(circle(1330, 70, 18, { fill: '#fffbe0', opacity: 0.9 }));
    out.push(glow('kuSunDay', 1330, 70, 90, '#fffbe0', 0.4));
    out.push(path(puff(1480, 82, 40, 12, 6, 5), { fill: '#ffffff', opacity: 0.85 }));
    out.push(path(puff(1580, 118, 30, 9, 5, 9), { fill: '#ffffff', opacity: 0.75 }));
    out.push(path(puff(1260, 120, 22, 7, 4, 2), { fill: '#ffffff', opacity: 0.7 }));
  }
  // The Swabian Alb, blue on the horizon.
  out.push(path(`M${x0} 176` + 'q40 -14 80 -6t70 -16t90 8t60 -10t80 12t90 -4V260H' + x0 + 'Z', { fill: evening ? '#6a4a84' : '#8aa0c0', opacity: 0.9 }));
  // The Schönbuch: dark forest hills (somewhere in there: the Goa).
  out.push(path(`M${x0} 206` + 'q30 -12 60 -8t50 -10t70 6t60 -4t80 10t60 -6t90 4V300H' + x0 + 'Z', { fill: evening ? '#2e3a3e' : '#4a7040' }));
  for (let tx = x0 + 4; tx < 1680; tx += 11) out.push(circle(tx, 200 + Math.sin(tx * 0.13) * 6, 6, { fill: evening ? '#2a3438' : '#45683a' }));
  if (evening) out.push(glow('kuGoaHint', 1560, 206, 30, '#b06aff', 0.45, 14));
  // Tübingen far below: roofs, the Stiftskirche, the Schloss on its ridge.
  out.push(path(`M${x0} 236q60 -8 120 -2t100 -6t120 4t140 -2V330H${x0}Z`, { fill: evening ? '#4a3a4a' : '#8a9a6a' }));
  out.push(inked(`M${x0 + 150} 232h56v-8h6v-6h6v6h26v8h12v6h-106z`, evening ? '#6a5a6a' : '#e8dcc0', 1.2));
  out.push(path(`M${x0 + 150} 238h106`, { stroke: evening ? '#4a3a4a' : '#c86a4a', sw: 3 }));
  const rr = rng(67);
  for (let k = 0; k < 46; k++) {
    const hx = x0 + 10 + rr() * 440;
    const hy = 250 + rr() * 60;
    const hw = 8 + rr() * 8;
    out.push(path(`M${n1(hx)} ${n1(hy)}l${n1(hw / 2)} -6l${n1(hw / 2)} 6v6h${n1(-hw)}z`, { fill: evening ? (rr() < 0.5 ? '#5a3a4a' : '#6a4a5a') : rr() < 0.5 ? '#c86a4a' : '#b85a3a', stroke: evening ? '#2a1a2a' : '#7a3a2a', sw: 0.6 }));
    if (evening && rr() < 0.4) out.push(circle(hx + hw / 2, hy + 3, 1.1, { fill: '#ffd870' }));
  }
  out.push(inked(`M${x0 + 300} 262v-34l4 -14l4 14v34z`, evening ? '#5a4a5a' : '#d8c8a0', 1.2));
  out.push(path(`M${x0 + 296} 270q60 -4 150 8`, { stroke: evening ? '#ff9a7a' : '#a8d0e8', sw: 3, opacity: 0.7 }));
  // A neighbouring tower block on the left.
  out.push(inked(`M${x0 + 16} 340V58h74V340Z`, evening ? '#4a3e5e' : '#a8a8b4', 2));
  for (let wy = 66; wy < 330; wy += 16) {
    out.push(path(`M${x0 + 16} ${wy + 12}h74`, { stroke: evening ? '#2a2238' : '#8a8a98', sw: 2.4 }));
    for (let wx = x0 + 22; wx < x0 + 86; wx += 14) out.push(rect(wx, wy, 8, 8, { fill: evening && rr() < 0.4 ? '#ffd870' : evening ? '#2e2448' : '#7a7c8c' }));
  }
  // Under the balcony's corner: treetops and the street, far down.
  out.push(rect(1610, 330, 70, 120, { fill: evening ? '#2a2838' : '#6a8a5a' }));
  for (const [tx, ty] of [[1630, 360], [1668, 380], [1640, 420], [1676, 440]] as Pt[]) out.push(path(puff(tx, ty, 22, 16, 5, tx), { fill: evening ? '#24323a' : '#3f6a3a', stroke: INK, sw: 1.4 }));
  s.push(group(out, undefined, `clip-path="url(#kuViewClip)"`));
  s.push(`<clipPath id="kuViewClip"><path d="M${x0} 0H1680V450H${x0}Z"/></clipPath>`);
  return s.join('');
}

// ---- state layers ---------------------------------------------------------------------

/** The freezer: iced shut (the pizza's corner frozen into it), or thawed and
 *  open — with or without the pizza, a brown puddle below (it was coffee). */
export function freezer(thawed: boolean, pizzaInside: boolean): string {
  const { x, y, w, h } = KU.freezer;
  const s: string[] = [];
  if (!thawed) {
    s.push(inked(`M${x} ${y}h${w}v${h}h${-w}z`, '#f2ecda', 2));
    // The ice: bulging out of every seam, icicles over the fridge door.
    s.push(path(blob([[x - 6, y + 4], [x + 10, y - 6], [x + 40, y - 4], [x + 70, y - 7], [x + w + 6, y + 2], [x + w + 8, y + 24], [x + w + 4, y + h + 6], [x + 50, y + h + 9], [x + 16, y + h + 7], [x - 7, y + h + 2], [x - 8, y + 20]]), { fill: '#d8f0fa', stroke: '#5a8ab8', sw: 2.2, opacity: 0.95 }));
    s.push(path(blob([[x + 8, y + 6], [x + 40, y + 2], [x + 72, y + 8], [x + 70, y + h - 6], [x + 36, y + h - 2], [x + 10, y + h - 8]]), { fill: '#bfe4f4', opacity: 0.8 }));
    // The pizza box, frozen into the ice — a corner shows.
    s.push(group([inked('M0 0h30v12h-30z', '#d8322a', 1.4), text(15, 9, 'PIZZA', { size: 7, fill: '#ffd34a' })], `translate(${x + 14} ${y + 14}) rotate(-8)`));
    s.push(path(blob([[x + 10, y + 10], [x + 48, y + 8], [x + 50, y + 30], [x + 12, y + 32]]), { fill: '#e8f8ff', opacity: 0.55 }));
    for (const [ix, ih] of [[x + 6, 12], [x + 18, 18], [x + 30, 9], [x + 46, 15], [x + 58, 22], [x + 72, 11], [x + 82, 14]] as Pt[]) {
      s.push(path(`M${ix - 3} ${y + h + 4}l3 ${ih}l3 ${-ih}z`, { fill: '#e0f4fc', stroke: '#5a8ab8', sw: 1 }));
    }
    for (const [sx, sy] of [[x + 62, y + 10], [x + 28, y + 30], [x + 80, y + 30]] as Pt[]) s.push(path(`M${sx - 4} ${sy}h8M${sx} ${sy - 4}v8M${sx - 3} ${sy - 3}l6 6M${sx + 3} ${sy - 3}l-6 6`, { stroke: '#ffffff', sw: 1.2 }));
    s.push(path(`M${x + 4} ${y + 6}q20 -6 34 -2`, { stroke: '#ffffff', sw: 2.4, opacity: 0.8 }));
    return s.join('');
  }
  // Thawed: the compartment, open; its door hangs down on its hinge.
  s.push(inked(`M${x} ${y}h${w}v${h}h${-w}z`, '#2a3448', 2));
  s.push(path(`M${x + 4} ${y + h - 4}h${w - 8}`, { stroke: '#8aa8c8', sw: 2 }));
  s.push(path(blob([[x + 4, y + 4], [x + 20, y + 2], [x + 16, y + 8], [x + 6, y + 9]]), { fill: '#d8f0fa', opacity: 0.8 }));
  s.push(inked(`M${x + 60} ${y + h - 4}v-10h14v10z`, '#5aa83a', 1.2));
  if (pizzaInside) {
    s.push(inked(`M${x + 6} ${y + h - 4}l4 -16h40l-2 16z`, '#d8322a', 1.6));
    s.push(text(x + 28, y + h - 8, 'PIZZA', { size: 8, fill: '#ffd34a' }));
  }
  s.push(inked(`M${x} ${y + h}l-4 4v${h - 6}l4 2v${-h}`, '#f2ecda', 1.8));
  s.push(inked(`M${x - 4} ${y + h + 4}h${w}l-2 ${h - 10}h${-w + 2}z`, '#f2ecda', 2));
  s.push(path(`M${x + 2} ${y + h + 10}h${w - 12}`, { stroke: '#c8bea2', sw: 1.6 }));
  // Drips, and the puddle on the floor.
  for (const dx of [x + 14, x + 40, x + 66]) s.push(path(`M${dx} ${y + 2 * h + 2}v8`, { stroke: '#8ab4d8', sw: 1.6 }) + circle(dx, y + 2 * h + 13, 1.6, { fill: '#8ab4d8' }));
  s.push(ellipse(x + w / 2, KU.base + 14, 48, 6, { fill: '#7a5030', opacity: 0.45 }));
  s.push(ellipse(x + w / 2 - 10, KU.base + 13, 18, 2, { fill: '#e8c8a0', opacity: 0.5 }));
  return s.join('');
}

export type OvenState = 'aus' | 'backt' | 'kohle';

/** The oven's window and temperature knob: off; on full with the pizza in;
 *  or, after the nap, off again with a lump of charcoal inside and soot above. */
export function oven(st: OvenState): string {
  const x = KU.stove.x;
  const s: string[] = [];
  const wx = x + 12;
  const wy = 282;
  const ww = KU.stove.w - 24;
  const wh = 24;
  if (st === 'backt') {
    s.push(defs(linear('kuOvenHot', 0, wy, 0, wy + wh, [[0, '#ffdc7a'], [1, '#e8602a']])));
    s.push(rect(wx, wy, ww, wh, { fill: 'url(#kuOvenHot)', stroke: INK, sw: 1.6 }, 2));
    s.push(path(`M${wx + 4} ${wy + 3}h${ww - 8}`, { stroke: '#ff3a1a', sw: 2 }));
    s.push(ellipse(wx + ww / 2, wy + 17, 22, 3.6, { fill: '#d89a4a', stroke: INK, sw: 1.2 }));
    for (const dx of [-12, -2, 8, 14]) s.push(circle(wx + ww / 2 + dx, wy + 16.4, 1.6, { fill: '#c8322a' }));
    s.push(glow('kuOvenGlow', wx + ww / 2, wy + wh / 2, 60, '#ffb050', 0.45, 26));
  } else if (st === 'kohle') {
    s.push(rect(wx, wy, ww, wh, { fill: '#1a1418', stroke: INK, sw: 1.6 }, 2));
    s.push(ellipse(wx + ww / 2, wy + 17, 22, 3.6, { fill: '#0e0a0c', stroke: '#3a2a2a', sw: 1.2 }));
    s.push(path(`M${wx + 8} ${wy + 8}q10 -6 20 0t20 0`, { stroke: '#5a5058', sw: 2.4, opacity: 0.7 }));
    // Soot: up the oven door and the front of the cooktop.
    s.push(path(blob([[x + 14, 276], [x + 30, 262], [x + 50, 268], [x + 70, 260], [x + 82, 276], [x + 60, 280], [x + 30, 280]]), { fill: '#2a2024', opacity: 0.55 }));
    s.push(path(blob([[x + 20, 248], [x + 44, 226], [x + 70, 236], [x + 78, 250]]), { fill: '#2a2024', opacity: 0.3 }));
  } else {
    s.push(rect(wx, wy, ww, wh, { fill: '#2a2430', stroke: INK, sw: 1.6 }, 2));
    s.push(path(`M${wx + 4} ${wy + 16}h${ww - 8}`, { stroke: '#5a5060', sw: 1.4 }));
    s.push(path(`M${wx + 6} ${wy + 4}l10 12M${wx + 22} ${wy + 4}l6 8`, { stroke: '#ffffff', sw: 1.4, opacity: 0.25 }));
  }
  // The knob: off is pointing up, full is turned all the way round.
  const k = KU.knob;
  const ang = st === 'backt' ? 240 : 0;
  s.push(circle(k.x, k.y, 6, { fill: '#2a2a30', stroke: INK, sw: 1.2 }));
  for (let m = 0; m <= 240; m += 40) {
    const a = ((m - 90) * Math.PI) / 180;
    s.push(circle(k.x + Math.cos(a) * 8.6, k.y + Math.sin(a) * 8.6, 0.8, { fill: m === 240 ? '#d8322a' : '#5a5060' }));
  }
  const a = ((ang - 90) * Math.PI) / 180;
  s.push(line([k.x, k.y], [n1(k.x + Math.cos(a) * 5), n1(k.y + Math.sin(a) * 5)], '#f4f4f8', 1.8));
  if (st === 'backt') s.push(circle(x + 76, 265, 1.8, { fill: '#ff5a2a' }) + glow('kuOvenLamp', x + 76, 265, 6, '#ff5a2a', 0.8));
  return s.join('');
}

/** The wall clock (16:20 in the afternoon, 19:45 after the nap). */
export function clock(evening: boolean): string {
  const { x, y } = KU.clock;
  const [hh, mm] = evening ? [19, 45] : [16, 20];
  const hA = (((hh % 12) + mm / 60) / 12) * Math.PI * 2;
  const mA = (mm / 60) * Math.PI * 2;
  const s: string[] = [];
  s.push(circle(x, y, 19, { fill: '#d8322a', stroke: INK, sw: 2.4 }));
  s.push(circle(x, y, 15, { fill: '#f8f6ee', stroke: INK, sw: 1.4 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    s.push(line([n1(x + Math.sin(a) * 12), n1(y - Math.cos(a) * 12)], [n1(x + Math.sin(a) * 14), n1(y - Math.cos(a) * 14)], INK, k % 3 ? 0.8 : 1.6));
  }
  s.push(line([x, y], [n1(x + Math.sin(hA) * 8), n1(y - Math.cos(hA) * 8)], INK, 2.4));
  s.push(line([x, y], [n1(x + Math.sin(mA) * 12), n1(y - Math.cos(mA) * 12)], INK, 1.6));
  s.push(circle(x, y, 1.6, { fill: '#d8322a' }));
  return s.join('');
}

/** The coffee pot: empty, with Bowle, or full of hot coffee (top-left at x,y). */
export function coffeePot(x: number, y: number, content: 'leer' | 'bowle' | 'kaffee'): string {
  const s: string[] = [];
  const body = `M${x + 4} ${y + 4}h22l2 6q4 8 2 16l-2 4h-24l-2 -4q-2 -8 2 -16z`;
  if (content !== 'leer') {
    const col = content === 'bowle' ? '#e86a7a' : '#3a2010';
    s.push(path(`M${x + 2.6} ${y + 14}h25.6q2 6 0 12l-2 4h-22l-2 -4q-1.6 -6 0.4 -12z`, { fill: col, opacity: 0.92 }));
    s.push(path(`M${x + 3} ${y + 14}h25`, { stroke: content === 'bowle' ? '#ffb0b8' : '#8a5a3a', sw: 1.4 }));
    if (content === 'bowle') {
      s.push(circle(x + 10, y + 20, 3.4, { fill: '#ffd34a', stroke: '#c89a1a', sw: 0.8 }) + path(`M${x + 10} ${y + 17}v6M${x + 7} ${y + 20}h6`, { stroke: '#c89a1a', sw: 0.6 }));
      s.push(path(`M${x + 18} ${y + 22}l7 -3`, { stroke: '#f4efe4', sw: 2 }) + path(`M${x + 24} ${y + 19.4}l1.6 -0.6`, { stroke: '#e8a03a', sw: 2 }));
      s.push(path(`M${x + 15} ${y + 14}l5 -18`, { stroke: '#5ad8ff', sw: 1.6 }));
    }
  }
  s.push(path(body, { fill: '#cfe8f0', opacity: 0.35, stroke: INK, sw: 1.6 }));
  s.push(inked(`M${x + 3} ${y}h24v5h-24z`, '#2a2a30', 1.4));
  s.push(path(`M${x + 28} ${y + 8}q8 0 8 8t-8 8`, { stroke: INK, sw: 4 }) + path(`M${x + 28} ${y + 8}q8 0 8 8t-8 8`, { stroke: '#2a2a30', sw: 2 }));
  s.push(path(`M${x + 7} ${y + 9}v14`, { stroke: '#ffffff', sw: 1.6, opacity: 0.6 }));
  return s.join('');
}

/** The kitchen table, set for beer pong (an occluder at its feet), with a
 *  chair behind it and one knocked over in front. */
export function table(): string {
  const { x0, x1, top, feet } = KU.table;
  const s: string[] = [];
  // The chair behind the table.
  s.push(inked(`M${x0 + 56} ${top + 2}V300q0 -6 6 -6h32q6 0 6 6V${top + 2}`, '#c8602a', 2));
  s.push(rect(x0 + 64, 302, 28, 18, { fill: '#e8803a', stroke: INK, sw: 1.2 }, 2));
  s.push(ellipse((x0 + x1) / 2, feet + 2, (x1 - x0) / 2, 5, { fill: '#2a2030', opacity: 0.3 }));
  // Legs, the top (Resopal, yellow), its edge.
  for (const [lx, ly] of [[x0 + 14, feet - 16], [x1 - 14, feet - 16]] as Pt[]) s.push(inked(`M${lx - 3} ${top + 14}h6V${ly}h-6z`, '#c8ccd4', 1.4));
  for (const lx of [x0 + 4, x1 - 4]) s.push(inked(`M${lx - 3.5} ${top + 16}h7V${feet}h-7z`, '#c8ccd4', 1.6));
  s.push(inked(`M${x0 + 4} ${top}H${x1 - 4}L${x1 + 2} ${top + 14}H${x0 - 2}Z`, '#f2d870', 2.4));
  s.push(inked(`M${x0 - 2} ${top + 14}H${x1 + 2}V${top + 20}H${x0 - 2}Z`, '#c8a83a', 2));
  // Beer pong: a triangle of red cups, a ping-pong ball.
  const cups: Pt[] = [[x0 + 20, top + 10], [x0 + 32, top + 10], [x0 + 44, top + 10], [x0 + 26, top + 4], [x0 + 38, top + 4], [x0 + 32, top - 2]];
  for (const [cx, cy] of cups) s.push(inked(`M${cx - 5} ${cy - 10}h10l-2 10h-6z`, '#d8322a', 1.2) + ellipse(cx, cy - 10, 5, 1.4, { fill: '#f4efe4', stroke: INK, sw: 0.8 }));
  s.push(circle(x0 + 60, top + 8, 2.4, { fill: '#ffffff', stroke: INK, sw: 0.8 }));
  // Bottles, a bowl of crisps, a pizza box.
  for (const [bx, h, col] of [[x0 + 74, 26, '#5a3a1a'], [x0 + 84, 22, '#2f6a3a'], [x0 + 92, 28, '#5a3a1a']] as Array<[number, number, string]>) {
    s.push(inked(`M${bx} ${top + 6}v${-h + 9}q0 -3 2 -4v-4h3v4q2 1 2 4v${h - 9}z`, col, 1.2));
  }
  s.push(inked(`M${x0 + 100} ${top + 8}l-2 -6h28l-2 6z`, '#f4efe4', 1.4) + inked(`M${x0 + 102} ${top + 2}h24l-2 -10h-20z`, '#f4ecd8', 1.4));
  s.push(path(`M${x0 + 140} ${top + 6}q10 6 22 0l-2 -6h-18z`, { fill: '#3a8ad8', stroke: INK, sw: 1.4 }) + path(`M${x0 + 143} ${top}q8 -6 16 0`, { fill: '#f2c230', stroke: INK, sw: 1 }));
  // The second chair, knocked over in front.
  s.push(inked(`M${x0 - 38} ${feet + 6}l34 -12l3 6l-34 12z`, '#c8602a', 1.8));
  s.push(path(`M${x0 - 34} ${feet + 4}l-6 -14M${x0 - 10} ${feet - 4}l-4 -16`, { stroke: INK, sw: 3 }) + path(`M${x0 - 34} ${feet + 4}l-6 -14M${x0 - 10} ${feet - 4}l-4 -16`, { stroke: '#8a4420', sw: 1.6 }));
  s.push(inked(`M${x0 - 4} ${feet - 6}l16 -4l2 22l-16 4z`, '#e8803a', 1.6));
  return s.join('');
}

/** Steam rising from the coffee machine while it brews. */
export function steam(): string {
  const x = KU.machine.x + 20;
  return [0, 1, 2].map((k) => path(`M${x + k * 6} 214q-5 -8 0 -16t0 -16`, { stroke: '#ffffff', sw: 2.6, opacity: 0.6 })).join('') + circle(KU.machine.x + 42, 236, 2.4, { fill: '#ff3a2a' });
}

/** Smoke out of the oven: puffs (an ambient lets them rise). */
export function smokePuffs(): string {
  const x = KU.stove.x + 46;
  return [
    path(puff(x - 8, 250, 18, 12, 5, 3), { fill: '#5a5058', opacity: 0.7 }),
    path(puff(x + 12, 226, 22, 15, 5, 7), { fill: '#6a6068', opacity: 0.6 }),
    path(puff(x - 2, 196, 28, 18, 6, 11), { fill: '#7a7078', opacity: 0.5 }),
  ].join('');
}

/** The smoke hanging in the kitchen, thickest under the ceiling. */
export function haze(): string {
  return (
    defs(linear('kuHaze', 0, 0, 0, 450, [[0, '#4a4048', 0.95], [0.45, '#6a6068', 0.6], [1, '#8a8088', 0.2]])) +
    rect(0, 0, KU.wall.x1, 450, { fill: 'url(#kuHaze)' }) +
    [[180, 80], [520, 110], [860, 70], [1040, 140]].map(([x, y], k) => path(puff(x, y, 120, 40, 6, k + 2), { fill: '#3a3238', opacity: 0.35 })).join('')
  );
}

/** Blue light from the fire engine far below, on the walls and the slab. */
export function blueLight(): string {
  return [
    glow('kuBlue1', 1650, 440, 140, '#3a6aff', 0.7, 90),
    glow('kuBlue2', 1480, 30, 240, '#3a6aff', 0.4, 50),
    glow('kuBlue3', KU.window.x + 56, 160, 90, '#3a6aff', 0.35, 80),
    glow('kuBlue4', 1190, 220, 70, '#3a6aff', 0.3, 160),
  ].join('');
}

/** The turntable ladder's top section, leaning on the balcony's corner. */
/** How far the ladder leans out: px to the right per px down. Whoever
 *  climbs it moves along this, not straight down. */
export const LADDER_SLANT = 30 / (470 - KU.ladder.y);

export function ladder(): string {
  const s: string[] = [];
  const { x, y } = KU.ladder;
  const bot: Pt = [x + LADDER_SLANT * (470 - y), 470];
  const dx = bot[0] - x;
  const dy = bot[1] - y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const half = 13;
  const at = (t: number, side: number): Pt => [x + ux * t * len + side * half * uy, y + uy * t * len - side * half * ux];
  // Rungs, then the two rails over them.
  for (let t = 0.04; t < 1; t += 0.06) s.push(line(at(t, -1), at(t, 1), INK, 4) + line(at(t, -1), at(t, 1), '#d8dce4', 2.2));
  for (const side of [-1, 1]) {
    const a = at(0, side);
    const b = at(1, side);
    s.push(line(a, b, INK, 8) + line(a, b, '#d8322a', 5.4) + line([a[0] - 1, a[1]], [b[0] - 1, b[1]], '#ff8a7a', 1.4));
  }
  // The hooks over the handrail.
  for (const side of [-1, 1]) {
    const [hx, hy] = at(0, side);
    s.push(path(`M${n1(hx)} ${n1(hy)}q-6 -2 -6 6`, { stroke: INK, sw: 4 }) + path(`M${n1(hx)} ${n1(hy)}q-6 -2 -6 6`, { stroke: '#c8ccd4', sw: 2 }));
  }
  return s.join('');
}

/** The firefighter on the ladder (frame-sized figure, room coordinates). */
export const FIREMAN = { x: 1612, y: 214, w: 64, h: 120 };
export function fireman(f: number): string {
  return group(firefighter(f), `translate(${FIREMAN.x} ${FIREMAN.y})`);
}

/** Z's rising off the sleeper. */
export function zzz(): string {
  return [
    text(0, 30, 'z', { size: 12, fill: '#f4f0ff', stroke: INK, sw: 2.4 }),
    text(12, 18, 'z', { size: 16, fill: '#f4f0ff', stroke: INK, sw: 2.6 }),
    text(26, 4, 'Z', { size: 20, fill: '#f4f0ff', stroke: INK, sw: 3 }),
  ].join('');
}

/** "Eine Stunde später …": a title card over a dark screen (one screen wide). */
export function timeCard(): string {
  return (
    rect(0, 0, 960, 450, { fill: '#140c1c', opacity: 0.92 }) +
    text(480, 220, 'Eine Stunde später …', { size: 40, fill: '#ffe066', stroke: '#1e1424', sw: 6 }) +
    text(480, 260, '(Die Pizza ist fertig. Sehr fertig.)', { size: 18, fill: '#f4f0e4', weight: 700 })
  );
}

/** The neon tube's light (an ambient lets it flicker). */
export function neonGlow(): string {
  return glow('kuNeon', 635, 46, 150, '#fffbe0', 0.55, 26) + rect(566, 38, 138, 5, { fill: '#ffffff' }, 2.5);
}

// ---- the player, drawn into the room ------------------------------------------------------

/** Where the sleeper's frame sits (its centre), on the sofa's seat. */
export const SLEEPER = { x: 210, y: 232, w: 150, h: 100 };
/** Frames of the player asleep on the sofa (breathing, a snore). */
export const SLEEP_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({
  key: `kueche-schlaf-${f}`,
  width: SLEEPER.w,
  height: SLEEPER.h,
  svg: group(raverLying(f), `translate(${SLEEPER.w / 2 - 32} ${SLEEPER.h / 2 - 60})`),
}));

/** The player sitting up on the sofa, rubbing their eyes (frame placement). */
export const SITTER = { x: 228, y: 210 };
export function sitter(f: number): string {
  return raverSitting(f);
}

/** The player climbing down the ladder (frame placement is tweened). */
export function climber(f: number): string {
  return raverClimbing(f);
}
