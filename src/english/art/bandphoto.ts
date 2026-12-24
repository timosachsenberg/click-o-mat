import { INK, blob, circle, defs, ellipse, grainDefs, group, linear, path, puff, radial, rect, rng, type Pt } from '../../game/art/toon';
import { moustache } from './cast/bellows';
import { DAD_SKIN, helmet as dadHelmet } from './cast/dad';
import { OUT, P, fist, limb, mitt, r1, shaded } from './cast/people';
import { catEyes } from './cast/twigg';

/**
 * The band photo close-up `photoclose` (chapter 3, §6.4b): 1999, THE SINGING
 * VIKINGS in a garage — Dad at sixteen with his mullet, the red guitar and
 * the horned helmet (as on the chapter-2 album photo); Mr Bellows, a tall
 * teenager with long ginger hair AND his big moustache, a brown guitar and a
 * helmet with gold horns; young Miss Twigg at the drums, spiky pink hair,
 * ONE pencil, her green cat-eye glasses. Under it, handwritten in drawn
 * letters: "THE SINGING VIKINGS" (left half) and "Words: Miss Twigg" (right
 * half). An old print: a warm faded tint, grain, a light leak, the orange
 * '99 date stamp.
 *
 * Two states: folded (only the left half, Dad, shows — the right half is
 * folded behind it and the tip of Mr Bellows' gold horn peeks out at the
 * fold) and open (the whole photo, a faint crease down the middle). The left
 * half is the same in both, so the right half can unfold from the crease.
 */

export const PHOTO_W = 520;
export const PHOTO_H = 340;
/** The crease: the folded photo is the part left of it. */
export const PHOTO_FOLD_X = 260;

/** The paper, and the picture on it (the bottom border is the wide one). */
const PX0 = 8;
const PX1 = 512;
const PY0 = 6;
const PY1 = 330;
const IX0 = 20;
const IX1 = 500;
const IY0 = 18;
const IY1 = 270;

const PAPER_BACK = '#e9dfc8';
const PEN = '#2a3a8a';
const RED = '#e2403a';
const RED_SH = '#b02a2a';
const YELLOW = '#f2c43a';
const YELLOW_SH = '#c4941c';
const GOLD = '#ecc040';
const GOLD_SH = '#b8862a';
const GOLD_HI = '#fff0a8';

// ---- handwriting -------------------------------------------------------------------

/** A tiny single-stroke hand: cap height 10, baseline 0, x-height 6.6. */
const GLYPHS: Record<string, { w: number; d: string }> = {
  T: { w: 7, d: 'M-0.2 -10Q3.5 -10.4 7.2 -9.8M3.6 -10V0' },
  H: { w: 7, d: 'M0 -10V0M7 -10.2V0M0 -5.2Q3.5 -5.6 7 -5.2' },
  E: { w: 6, d: 'M6.2 -10H0V0H6.2M0 -5.2H4.8' },
  S: { w: 6.4, d: 'M6 -8.6C5.4 -10.6 0.6 -10.6 0.6 -7.6C0.6 -4.8 6 -5.8 6 -2.6C6 0.6 0.6 0.6 0 -1.4' },
  I: { w: 1.4, d: 'M0.7 -10V0' },
  N: { w: 7, d: 'M0 0V-10L7 0V-10.2' },
  G: { w: 7.6, d: 'M7 -8.4C5.8 -10.8 0.2 -10.8 0.2 -5C0.2 0.8 6.6 0.8 7.2 -2.4V-4.6H4.2' },
  V: { w: 7.2, d: 'M0 -10L3.6 0L7.2 -10.2' },
  K: { w: 6.6, d: 'M0 -10V0M6.4 -10L0.2 -4.2M2.2 -6L6.8 0' },
  W: { w: 10.4, d: 'M0 -10L2.6 0L5.2 -7.4L7.8 0L10.4 -10.2' },
  M: { w: 8.6, d: 'M0 0V-10L4.3 -4.2L8.6 -10V0' },
  o: { w: 5.8, d: 'M2.9 -6.6C-0.6 -6.6 -0.6 0.1 2.9 0.1C6.4 0.1 6.4 -6.6 2.9 -6.6Z' },
  r: { w: 4.4, d: 'M0.2 -6.6V0M0.2 -3.8C1 -6.2 3 -6.8 4.4 -6' },
  d: { w: 5.8, d: 'M5.4 -10.4V0M5.4 -4.8C4.6 -7.2 0 -7.4 0 -3.2C0 0.8 4.6 0.8 5.4 -1.8' },
  s: { w: 4.6, d: 'M4.4 -5.6C3.6 -7.2 0.4 -7 0.4 -5C0.4 -3.2 4.4 -3.6 4.4 -1.6C4.4 0.6 1 0.6 0 -0.8' },
  i: { w: 1.4, d: 'M0.7 -6.4V0M0.7 -9.4v0.3' },
  w: { w: 8, d: 'M0 -6.6L2 0L4 -5L6 0L8 -6.6' },
  g: { w: 5.6, d: 'M5.2 -6.6V2.4C5.2 5 1 5.2 0.2 3.2M5.2 -4.6C4.4 -7.2 0 -7.2 0 -3.4C0 0 4.4 0.2 5.2 -2.2' },
  ':': { w: 1.4, d: 'M0.7 -5.8v0.3M0.7 -0.8v0.3' },
  ' ': { w: 3.4, d: '' },
};

/** Handwriting centred on (x, y) (the baseline), `size` px cap height: each
 *  letter a little tilted and off the line, the same every time (`seed`). */
function scrawl(str: string, x: number, y: number, size: number, seed: number, slope = 0): string {
  const k = size / 10;
  const gap = 1.7;
  let total = -gap;
  for (const ch of str) total += (GLYPHS[ch]?.w ?? 4) + gap;
  const r = rng(seed);
  let cx = -total / 2;
  const s: string[] = [];
  for (const ch of str) {
    const g = GLYPHS[ch] ?? { w: 4, d: '' };
    const tilt = (r() - 0.5) * 9;
    const dy = (r() - 0.5) * 1.4;
    if (g.d) s.push(`<path d="${g.d}" transform="translate(${r1(cx)} ${r1(dy)}) rotate(${r1(tilt)} ${r1(g.w / 2)} -5)"/>`);
    cx += g.w + gap;
  }
  return `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${slope}) scale(${r1(k)})" fill="none" stroke="${PEN}" stroke-width="${r1(1.7 / k)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.88">${s.join('')}</g>`;
}

/** The camera's orange date stamp: '99 in seven-segment digits. */
function dateStamp(x: number, y: number): string {
  // Segments of a 9 (5 wide, 9 tall): a, b, c, d, f, g.
  const nine = 'M0.4 0H4.6M5 0.4V4.1M5 4.9V8.6M0.4 9H4.6M0 0.4V4.1M0.4 4.5H4.6';
  const digits = group([path('M-2.6 -0.4L-3.2 2.2', {}), group(path(nine, {}), 'translate(0 0)'), group(path(nine, {}), 'translate(8 0)')], `translate(${x} ${y}) skewX(-8) scale(1.3)`);
  return (
    `<g fill="none" stroke="#ff7a1a" stroke-width="3.6" stroke-linecap="round" opacity="0.35">${digits}</g>` +
    `<g fill="none" stroke="#ffb050" stroke-width="1.6" stroke-linecap="round" opacity="0.95">${digits}</g>`
  );
}

// ---- the garage --------------------------------------------------------------------

function garage(): string {
  const s: string[] = [];
  // Breeze-block wall.
  s.push(rect(IX0, IY0, IX1 - IX0, 190, { fill: '#cdb894' }));
  for (let k = 0; k < 12; k++) {
    const y = IY0 + 6 + k * 17;
    s.push(path(`M${IX0} ${y}H${IX1}`, { stroke: '#ab9772', sw: 1.1 }));
    for (let x = IX0 + (k % 2 ? 0 : 17); x < IX1; x += 34) s.push(path(`M${x} ${y}v17`, { stroke: '#ab9772', sw: 1.1 }));
  }
  // The roll-up garage door at the back, in its wooden frame.
  s.push(rect(226, 26, 252, 182, { fill: '#8f7a58', stroke: INK, sw: 2 }));
  s.push(rect(234, 34, 236, 174, { fill: '#b4bfbe', stroke: INK, sw: 1.8 }));
  for (let y = 46; y < 206; y += 13) {
    s.push(path(`M234 ${y}H470`, { stroke: '#8d9a9a', sw: 1.6 }));
    s.push(path(`M234 ${y + 2}H470`, { stroke: '#d4dcdb', sw: 1 }));
  }
  s.push(rect(340, 186, 26, 6, { fill: '#6e7878', stroke: INK, sw: 1.2 }, 2));
  // The band's banner, an old sheet taped to the door: a painted longship.
  s.push(path('M302 46Q386 54 468 44L466 110Q384 116 304 108Z', { fill: '#f3ecd8', stroke: INK, sw: 1.8 }));
  s.push(path('M318 90Q386 104 452 90Q446 100 384 103Q326 102 318 90Z', { fill: '#8a5a2a', stroke: INK, sw: 1.4 }));
  s.push(path('M318 90Q306 80 312 68Q318 62 322 68Q318 72 322 76Q326 82 324 88', { stroke: '#8a5a2a', sw: 3 }) + path('M452 90Q462 82 458 72', { stroke: '#8a5a2a', sw: 3 }));
  s.push(path('M384 92V56', { stroke: '#5a3418', sw: 2 }));
  s.push(path('M360 60H408L404 86H364Z', { fill: RED, stroke: INK, sw: 1.2 }) + path('M372 60L370 86M384 60V86M396 60L398 86', { stroke: '#ffffff', sw: 2.6 }));
  for (let i = 0; i < 6; i++) s.push(circle(336 + i * 20, 95, 3.4, { fill: i % 2 ? YELLOW : '#4a7ab0', stroke: INK, sw: 0.9 }));
  s.push(path('M326 106q6 -4 12 0t12 0M400 108q6 -4 12 0t12 0', { stroke: '#4a7ab0', sw: 1.4 }));
  for (const [x, y, a] of [[300, 46, -30], [462, 42, 30], [302, 106, 30], [462, 108, -30]] as Array<[number, number, number]>) {
    s.push(rect(x, y - 3, 12, 6, { fill: '#e8e0c0', opacity: 0.85, extra: `transform="rotate(${a} ${x + 6} ${y})"` }));
  }
  // Pegboard with tools, and a shelf of paint tins.
  s.push(rect(30, 38, 88, 80, { fill: '#b08a5c', stroke: INK, sw: 1.8 }));
  for (let y = 44; y < 116; y += 8) for (let x = 36; x < 116; x += 8) s.push(circle(x, y, 0.9, { fill: '#6a5032' }));
  s.push(path('M48 52V96', { stroke: '#7a4a24', sw: 4 }) + path('M40 50H56V58H40Z', { fill: '#8a9098', stroke: INK, sw: 1.2 }));
  s.push(path('M72 50L84 100', { stroke: '#9aa0a8', sw: 3.6 }) + circle(71, 48, 4.4, { fill: 'none', stroke: '#9aa0a8', sw: 2.6 }));
  s.push(ellipse(102, 74, 9, 12, { fill: 'none', stroke: '#c8a060', sw: 3 }) + ellipse(102, 74, 5, 8, { fill: 'none', stroke: '#c8a060', sw: 2 }));
  s.push(rect(24, 140, 84, 5, { fill: '#8a6a44', stroke: INK, sw: 1.2 }));
  s.push(rect(30, 124, 16, 16, { fill: '#4a7ab0', stroke: INK, sw: 1.2 }) + rect(50, 128, 14, 12, { fill: '#f2eee4', stroke: INK, sw: 1.2 }) + rect(70, 122, 18, 18, { fill: RED, stroke: INK, sw: 1.2 }));
  s.push(path('M74 140v4M82 140v6', { stroke: RED, sw: 1.6 }));
  // The bare bulb and its warm light.
  s.push(defs(radial('bpBulb', 196, 54, 90, [[0, '#fff2b0', 0.7], [0.4, '#ffe08a', 0.25], [1, '#ffe08a', 0]])));
  s.push(rect(IX0, IY0, IX1 - IX0, 200, { fill: 'url(#bpBulb)' }));
  s.push(path('M196 18V46', { stroke: INK, sw: 1.4 }) + rect(192, 44, 8, 5, { fill: '#8a9098', stroke: INK, sw: 1 }) + circle(196, 55, 6.4, { fill: '#fff8d0', stroke: INK, sw: 1.4 }));
  // Concrete floor, an old rug under the band.
  s.push(rect(IX0, 206, IX1 - IX0, IY1 - 206, { fill: '#a69c8c' }));
  s.push(path(`M${IX0} 206H${IX1}`, { stroke: '#6e6456', sw: 2 }));
  s.push(ellipse(78, 260, 26, 5, { fill: '#7a7266', opacity: 0.45 }));
  s.push(ellipse(300, 256, 206, 20, { fill: '#a8463a', stroke: INK, sw: 1.6 }) + ellipse(300, 256, 190, 14, { fill: 'none', stroke: '#d8a050', sw: 2.4 }));
  // The amp, with the guitar lead snaking to Dad.
  s.push(rect(28, 166, 60, 72, { fill: '#2e2c30', stroke: INK, sw: 2 }, 3));
  s.push(rect(34, 186, 48, 46, { fill: '#46444c', stroke: INK, sw: 1.2 }));
  for (let i = 0; i < 6; i++) s.push(path(`M${34 + i * 8} 186l14 46M${82 - i * 8} 186l-14 46`, { stroke: '#5c5a64', sw: 0.8 }));
  for (const x of [38, 48, 58, 68, 78]) s.push(circle(x, 175, 2.4, { fill: '#d8d4c8', stroke: INK, sw: 0.8 }));
  s.push(path('M84 226C100 236 96 252 120 250C140 248 116 214 128 206', { stroke: INK, sw: 2.4 }));
  return s.join('');
}

// ---- Dad at sixteen ------------------------------------------------------------------

const D_HAIR = '#7a4a24';
const D_HAIR_SH = '#55321a';
const D_HAIR_HI = '#a8703c';
const D_SKIN_SH = '#dea486';
const D_SHIRT = '#3a3a3a';
const D_SHIRT_SH = '#262626';
const FUR = '#8a5a30';
const FUR_SH = '#5e3a1e';
const FUR_HI = '#b07a44';

/** Dad's face (the puppet's, without the stubble: he's sixteen). */
const D_FACE: Pt[] = [[0, -16.4], [10.6, -14.6], [15.8, -7], [17, 2], [15.2, 10.4], [9.6, 15.8], [0, 17.6], [-9.6, 15.8], [-15.2, 10.4], [-17, 2], [-15.8, -7], [-10.6, -14.6]];

function dadHead(): string {
  const s: string[] = [];
  // The mullet: short under the helmet, long down to the shoulders.
  const mullet = 'M-16 -8C-19 4 -18 16 -22 27C-18 29 -15 28 -12 25C-10 30 -4 31 0 30C4 31 10 30 12 25C15 28 18 29 22 27C18 16 19 4 16 -8Z';
  s.push(path(mullet, { fill: D_HAIR, stroke: INK, sw: OUT }));
  s.push(path('M-17 6Q-18 16 -20 24M-13 10Q-13 18 -14 24M17 6Q18 16 20 24M13 10Q13 18 14 24', { stroke: D_HAIR_SH, sw: 1.2 }) + path('M-15 2Q-16 10 -17 16M15 2Q16 10 17 16', { stroke: D_HAIR_HI, sw: 1 }));
  for (const x of [-16.6, 16.6]) s.push(ellipse(x, 2, 3.4, 5, { fill: DAD_SKIN, stroke: INK, sw: OUT }));
  s.push(shaded(blob(D_FACE), DAD_SKIN, D_SKIN_SH, 'bpDadFace', 3.4, 1.2));
  for (const sg of [-1, 1]) s.push(ellipse(sg * 10.4, 6.6, 4.2, 3, { fill: '#f58e92', opacity: 0.42 }));
  // Eyes up to the ceiling with the joy of the song, soft brown brows up.
  for (const x of [-6.4, 6.4]) {
    s.push(ellipse(x, 0.4, 2.7, 3.1, { fill: '#ffffff', stroke: INK, sw: 1.3 }));
    s.push(circle(x + 0.3, -0.7, 1.7, { fill: '#4a2e1a' }) + circle(x + 0.9, -1.4, 0.55, { fill: '#ffffff' }));
  }
  s.push(path('M-10 -5.4Q-6.6 -8.6 -3 -7M10 -5.4Q6.6 -8.6 3 -7', { stroke: D_HAIR, sw: 2 }));
  // Singing: a big round open mouth.
  s.push(path('M-6.4 9.4Q0 8.4 6.4 9.4Q6 17.4 0 18Q-6 17.4 -6.4 9.4Z', { fill: '#7a2a2a', stroke: INK, sw: 1.4 }));
  s.push(path('M-5.4 9.9Q0 9.2 5.4 9.9L5 11.4Q0 10.8 -5 11.4Z', { fill: '#ffffff' }) + ellipse(0, 15.6, 3, 1.4, { fill: '#e8607a' }));
  // The big round nose.
  s.push(ellipse(0.4, 4.4, 4.4, 3.8, { fill: '#f6b8a0', stroke: INK, sw: 1.6 }) + circle(-1.2, 3.2, 1.2, { fill: '#ffffff', opacity: 0.7 }));
  // A fringe under the helmet's rim.
  s.push(path('M-15.6 -9.6Q-12 -3 -8 -7.6Q-5 -3.4 -1.6 -7.8Q1.6 -3.4 5 -7.6Q8.4 -3 12 -7.6Q14 -4 15.6 -9.6Z', { fill: D_HAIR, stroke: INK, sw: 1.3 }));
  s.push(dadHelmet(-9.8, false, 'bpDadHelm'));
  return s.join('');
}

function dad(): string {
  const s: string[] = [];
  // Gold trousers, flared, and white trainers.
  const leg = (sg: number): string => {
    const m = (p: Pt): Pt => [sg < 0 ? p[0] : 284 - p[0], p[1]];
    const pts = ([[124, 168], [116, 212], [102, 252], [126, 255], [130, 214], [141, 172]] as Pt[]).map(m);
    const d = `M${pts.map(P).join('L')}Z`;
    return path(d, { fill: GOLD, stroke: INK, sw: OUT }) +
      path(`M${P(m([130, 176]))}L${P(m([124, 214]))}L${P(m([118, 250]))}`, { stroke: GOLD_HI, sw: 2.2 }) +
      path(`M${P(m([138, 178]))}L${P(m([128, 216]))}`, { stroke: GOLD_SH, sw: 2 });
  };
  s.push(leg(-1), leg(1));
  for (const [x, sg] of [[110, -1], [174, 1]] as Array<[number, number]>) {
    s.push(path(`M${x - 13} 260Q${x - 14} 250 ${x - 4} 250H${x + 6}Q${x + 15} 252 ${x + 14} 261Z`, { fill: '#f2f2f2', stroke: INK, sw: 1.8 }));
    s.push(path(`M${x - 6 * sg} 253l${8 * sg} 5`, { stroke: RED, sw: 1.8 }));
  }
  // T-shirt with a lightning bolt.
  const shirt = blob([[116, 124], [126, 114], [158, 114], [168, 124], [170, 150], [166, 176], [118, 176], [114, 150]]);
  s.push(shaded(shirt, D_SHIRT, D_SHIRT_SH, 'bpDadShirt', -4, 0));
  s.push(path('M146 126L136 142H144L138 158L154 138H146L152 126Z', { fill: YELLOW, stroke: INK, sw: 1.2 }));
  s.push(rect(116, 170, 52, 7, { fill: '#5a3418', stroke: INK, sw: 1.3 }) + rect(136, 168, 12, 11, { fill: GOLD, stroke: INK, sw: 1.2 }, 2));
  s.push(path('M128 116Q142 124 156 116', { stroke: D_SHIRT_SH, sw: 2.4 }));
  s.push(path('M168 118L120 196', { stroke: '#2a1a10', sw: 5 }));
  // The VERY big fur from the attic box: a shaggy pelt on each shoulder.
  for (const sg of [-1, 1]) {
    s.push(path(puff(142 + sg * 27, 125, 17, 14, 9, sg < 0 ? 3 : 8, 0.2), { fill: FUR, stroke: INK, sw: OUT }));
    const r = rng(sg < 0 ? 31 : 37);
    for (let k = 0; k < 9; k++) {
      const fx = 142 + sg * 27 + (r() - 0.5) * 24;
      const fy = 119 + r() * 14;
      s.push(path(`M${r1(fx)} ${r1(fy)}q${r1(sg * 1.6)} 3.4 0 6.8`, { stroke: k % 2 ? FUR_HI : FUR_SH, sw: 1.4 }));
    }
  }
  // The neck, the head on top (the fur collar hides where they meet).
  s.push(path('M134 102H150V118H134Z', { fill: DAD_SKIN, stroke: INK, sw: OUT }));
  s.push(group(dadHead(), 'translate(142 88) scale(1.3)'));
  // The red guitar with its yellow neck (his left hand on the neck, the
  // right one strumming).
  s.push(limb([[166, 124], [184, 150]], [11], [D_SHIRT], [D_SHIRT_SH], 1));
  s.push(limb([[184, 150], [203, 154]], [9], [DAD_SKIN], [D_SKIN_SH], 1));
  s.push(group(guitarRed(), 'translate(142 186) rotate(-28)'));
  s.push(mitt([205, 151], -0.2, 5.6, DAD_SKIN, D_SKIN_SH, -1));
  s.push(limb([[118, 124], [110, 158]], [11], [D_SHIRT], [D_SHIRT_SH], -1));
  s.push(limb([[110, 158], [128, 186]], [9], [DAD_SKIN], [D_SKIN_SH], -1));
  s.push(fist([130, 188], 0.9, 5.4, DAD_SKIN, D_SKIN_SH) + path('M134 192l7 -3', { stroke: '#f2f2f2', sw: 2 }));
  // The microphone on its stand, at his mouth.
  s.push(path('M90 262H104M97 262V146L118 112', { stroke: '#2a2a2e', sw: 2.6 }));
  s.push(path('M90 262H104M97 262V146L118 112', { stroke: '#6a6a72', sw: 1 }));
  s.push(group(ellipse(0, 0, 7, 5, { fill: '#5a5a62', stroke: INK, sw: 1.4 }) + path('M-4 -2h8M-4 1h8', { stroke: '#8a8a92', sw: 0.8 }) + rect(-12, -2, 6, 4, { fill: '#2a2a2e', stroke: INK, sw: 1 }), 'translate(124 108) rotate(-30)'));
  return s.join('');
}

/** Dad's red electric guitar, its body at 0 0 and the neck along +x. */
function guitarRed(): string {
  const s: string[] = [];
  const body = blob([[-30, -6], [-26, -19], [-14, -18], [-4, -13], [8, -19], [16, -16], [11, -5], [15, 6], [8, 17], [-6, 15], [-20, 21], [-33, 11]]);
  s.push(path('M12 -3.4H90V3.4H12Z', { fill: YELLOW, stroke: INK, sw: 1.6 }));
  for (let x = 20; x < 90; x += 9) s.push(path(`M${x} -3.4V3.4`, { stroke: YELLOW_SH, sw: 0.9 }));
  s.push(path('M88 -4.6L104 -7L106 6L88 4.6Z', { fill: YELLOW, stroke: INK, sw: 1.5 }));
  for (const x of [93, 98, 103]) s.push(circle(x, -6.6, 1.3, { fill: '#e8e8f0', stroke: INK, sw: 0.7 }) + circle(x, 6.4, 1.3, { fill: '#e8e8f0', stroke: INK, sw: 0.7 }));
  s.push(shaded(body, RED, RED_SH, 'bpGtrRed', -3, -2));
  s.push(path('M-18 -10Q-6 -14 4 -8L6 6Q-6 12 -18 8Z', { fill: '#f6f2ea', stroke: INK, sw: 1.1 }));
  s.push(rect(-12, -6, 4, 12, { fill: '#1e1424' }) + rect(-2, -6, 4, 12, { fill: '#1e1424' }));
  s.push(rect(-24, -5, 3, 10, { fill: '#c8c8d0', stroke: INK, sw: 0.8 }));
  for (const [x, y] of [[-20, 12], [-12, 13], [-28, 4]] as Pt[]) s.push(circle(x, y, 2, { fill: '#f2f2f2', stroke: INK, sw: 0.8 }));
  for (const y of [-2.2, -0.8, 0.8, 2.2]) s.push(path(`M-23 ${y}H100`, { stroke: '#e8e8f0', sw: 0.5 }));
  s.push(path('M-24 -15Q-16 -18 -10 -16', { stroke: '#ff8a80', sw: 1.6 }));
  return s.join('');
}

// ---- Mr Bellows at sixteen -------------------------------------------------------------

const B_SKIN = '#f4c09a';
const B_SKIN_SH = '#d48f6a';
const GINGER = '#d9762b';
const GINGER_SH = '#a8521a';
const GINGER_HI = '#f4a05a';
const B_SHIRT = '#3f9a52';
const B_SHIRT_SH = '#2c7a3e';
const JEANS = '#4a6a9a';
const JEANS_SH = '#33507a';
const LEATHER = '#7a5232';
const LEATHER_SH = '#553820';

const B_HEAD: Pt[] = [[0, -21], [12, -18.4], [17.4, -8], [17.8, 4], [14, 14], [7, 20], [0, 21.6], [-7, 20], [-14, 14], [-17.8, 4], [-17.4, -8], [-12, -18.4]];

/** A gold horn out of the helmet's side (`sg` = which side). */
function goldHorn(sg: number): string {
  const pts: Pt[] = [[sg * 15, -16], [sg * 29, -19], [sg * 42, -24], [sg * 50, -33], [sg * 42, -28.6], [sg * 30, -25.4], [sg * 16, -22.6]];
  return path(blob(pts), { fill: GOLD, stroke: INK, sw: 1.8 }) +
    path(`M${P(pts[1])}Q${P(pts[2])} ${P(pts[3])}`, { stroke: GOLD_SH, sw: 1.8 }) +
    path(`M${P([sg * 22, -19.6])}Q${P([sg * 36, -23.4])} ${P([sg * 45, -29.4])}`, { stroke: GOLD_HI, sw: 1.2 });
}

function bellowsHead(): string {
  const s: string[] = [];
  for (const x of [-18.4, 18.4]) s.push(ellipse(x, 2, 3.6, 5.4, { fill: B_SKIN, stroke: INK, sw: OUT }));
  s.push(shaded(blob(B_HEAD), B_SKIN, B_SKIN_SH, 'bpBelHead', 3.6, 1.2));
  for (const sg of [-1, 1]) s.push(ellipse(sg * 12.4, 3, 5, 4, { fill: '#ea4a44', opacity: 0.5 }));
  // Small jolly eyes, bushy ginger brows.
  for (const x of [-7.2, 7.2]) {
    s.push(ellipse(x, -2.4, 2.6, 3, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
    s.push(circle(x + 0.4, -2, 1.6, { fill: INK }) + circle(x + 0.9, -2.6, 0.5, { fill: '#ffffff' }));
  }
  s.push(path('M-12 -6Q-7.4 -10 -2.6 -7.2L-2.8 -5.2Q-7.4 -7.6 -11.6 -4.2Z', { fill: GINGER, stroke: INK, sw: 1.2 }));
  s.push(path('M12 -6Q7.4 -10 2.6 -7.2L2.8 -5.2Q7.4 -7.6 11.6 -4.2Z', { fill: GINGER, stroke: INK, sw: 1.2 }));
  // A big happy open grin under THE moustache (already this big at sixteen).
  s.push(path('M-7 10Q0 12 7 10Q6 16.4 0 17Q-6 16.4 -7 10Z', { fill: '#5a1420', stroke: INK, sw: 1.6 }) + path('M-6 10.6Q0 12.2 6 10.6L5.6 12Q0 13.4 -5.6 12Z', { fill: '#ffffff' }));
  s.push(moustache(false));
  s.push(ellipse(0, 3, 5.4, 5, { fill: '#f0a080', stroke: INK, sw: 1.8 }) + circle(-1.8, 1.4, 1.4, { fill: '#ffffff', opacity: 0.7 }));
  // The hair in front: parted in the middle, straight down over his ears.
  for (const sg of [-1, 1]) {
    const d = `M0 -21C${sg * -14} -21.6 ${sg * -21} -13 ${sg * -21.4} -1C${sg * -21.6} 14 ${sg * -22} 30 ${sg * -25} 46L${sg * -17} 46C${sg * -16.4} 30 ${sg * -15.6} 12 ${sg * -15.4} -2C${sg * -14} -12 ${sg * -8} -16 0 -16.4Z`;
    s.push(path(d, { fill: GINGER, stroke: INK, sw: OUT }));
    s.push(path(`M${sg * -11} -15Q${sg * -18} -6 ${sg * -18.6} 10Q${sg * -19} 26 ${sg * -21} 40M${sg * -17.4} 4Q${sg * -18} 24 ${sg * -19} 42`, { stroke: GINGER_SH, sw: 1.1 }));
    s.push(path(`M${sg * -6} -18Q${sg * -14} -15 ${sg * -17} -4`, { stroke: GINGER_HI, sw: 1.3 }));
  }
  // The helmet: brown leather, and long GOLD horns.
  s.push(goldHorn(-1), goldHorn(1));
  const dome = blob([[-17.4, -13], [-17, -21], [-11, -28.6], [0, -30.6], [11, -28.6], [17, -21], [17.4, -13]]);
  s.push(shaded(dome, LEATHER, LEATHER_SH, 'bpBelHelm', -3, 1.4));
  s.push(path('M-18 -16Q0 -19.6 18 -16L17.6 -12Q0 -15.6 -17.6 -12Z', { fill: LEATHER_SH, stroke: INK, sw: 1.3 }));
  for (const x of [-13, -6.5, 0, 6.5, 13]) s.push(circle(x, -14.4 - (Math.abs(x) < 7 ? 0.6 : 0), 1, { fill: GOLD, stroke: INK, sw: 0.6 }));
  s.push(ellipse(-6, -24.6, 4, 2.2, { fill: '#ffffff', opacity: 0.35 }));
  return s.join('');
}

const BELLOWS_HEAD = 'translate(300 66) rotate(-6) scale(1.15)';

function bellows(): string {
  const s: string[] = [];
  // Long legs in jeans, big boots.
  s.push(limb([[292, 166], [288, 210], [285, 250]], [14, 13], [JEANS, JEANS], [JEANS_SH, JEANS_SH], -1));
  s.push(limb([[312, 166], [316, 210], [320, 250]], [14, 13], [JEANS, JEANS], [JEANS_SH, JEANS_SH], 1));
  s.push(ellipse(316, 210, 4, 3, { fill: '#e4ecf6', stroke: JEANS_SH, sw: 0.8 }));
  for (const [x, sg] of [[282, -1], [323, 1]] as Array<[number, number]>) s.push(path(`M${x - 9 + sg * 2} 262Q${x - 10 + sg * 2} 250 ${x} 248Q${x + 10 + sg * 2} 250 ${x + 10 + sg * 3} 262Z`, { fill: '#3c2818', stroke: INK, sw: 1.8 }));
  // His long hair down his back first, then a long green T-shirt with a
  // carrot on it.
  s.push(group(path('M-19 -12C-25 8 -27 30 -26 46L26 46C27 30 25 8 19 -12Z', { fill: GINGER_SH, stroke: INK, sw: OUT }), BELLOWS_HEAD));
  const shirt = blob([[282, 110], [292, 102], [310, 102], [320, 110], [322, 142], [318, 172], [286, 172], [280, 142]]);
  s.push(shaded(shirt, B_SHIRT, B_SHIRT_SH, 'bpBelShirt', -4, 0));
  s.push(path('M300 130L306 154L312 130Z', { fill: '#f08a2c', stroke: INK, sw: 1.1 }) + path('M306 130l-4 -6M306 130l0 -7M306 130l4 -6', { stroke: '#3f9a52', sw: 1.6 }));
  s.push(path('M294 102H308V110H294Z', { fill: B_SKIN, stroke: INK, sw: 1.4 }));
  s.push(group(bellowsHead(), BELLOWS_HEAD));
  // The brown guitar, strummed with his right hand, the left one on its neck.
  s.push(limb([[318, 112], [336, 138]], [10], [B_SHIRT], [B_SHIRT_SH], 1));
  s.push(limb([[336, 138], [342, 152]], [8.4], [B_SKIN], [B_SKIN_SH], 1));
  s.push(group(guitarBrown(), 'translate(304 178) rotate(-32)'));
  s.push(mitt([343, 153], -0.5, 5, B_SKIN, B_SKIN_SH, -1));
  s.push(limb([[284, 112], [276, 148]], [10], [B_SHIRT], [B_SHIRT_SH], -1));
  s.push(limb([[276, 148], [296, 176]], [8.4], [B_SKIN], [B_SKIN_SH], -1));
  s.push(fist([298, 178], 0.9, 5, B_SKIN, B_SKIN_SH));
  return s.join('');
}

/** Mr Bellows' brown guitar, its body at 0 0 and the neck along +x. */
function guitarBrown(): string {
  const s: string[] = [];
  s.push(path('M22 -3H70V3H22Z', { fill: '#6a3e1c', stroke: INK, sw: 1.5 }));
  for (let x = 30; x < 70; x += 8) s.push(path(`M${x} -3V3`, { stroke: '#c8a070', sw: 0.8 }));
  s.push(path('M68 -4.2L82 -5.6L83 5.6L68 4.2Z', { fill: '#6a3e1c', stroke: INK, sw: 1.4 }));
  for (const x of [72, 77]) s.push(circle(x, -5.6, 1.2, { fill: '#e8e8f0', stroke: INK, sw: 0.6 }) + circle(x, 5.6, 1.2, { fill: '#e8e8f0', stroke: INK, sw: 0.6 }));
  const body = 'M-24 0C-24 -14 -14 -19 -4 -15C2 -13 6 -14 10 -13C18 -12 22 -6 22 0C22 6 18 12 10 13C6 14 2 13 -4 15C-14 19 -24 14 -24 0Z';
  s.push(shaded(body, '#b06a2c', '#82481a', 'bpGtrBrown', -2.6, -2));
  s.push(circle(4, 0, 5.4, { fill: '#3a2410', stroke: INK, sw: 1.2 }) + circle(4, 0, 7.2, { fill: 'none', stroke: '#d89050', sw: 1 }));
  s.push(rect(-16, -6, 4, 12, { fill: '#5a3418', stroke: INK, sw: 0.9 }));
  for (const y of [-1.8, -0.6, 0.6, 1.8]) s.push(path(`M-14 ${y}H80`, { stroke: '#e8e8f0', sw: 0.5 }));
  return s.join('');
}

// ---- Miss Twigg at sixteen, on the drums ------------------------------------------------

const T_SKIN = '#f3d3bd';
const T_SKIN_SH = '#d6a88e';
const PINK = '#ff5fb0';
const PINK_SH = '#d43a8a';
const PINK_HI = '#ffa6d6';
const T_TOP = '#7a4aa8';
const T_TOP_SH = '#5a3488';
const SHELL = '#c8303a';
const SHELL_SH = '#8e1e28';
const SKIN_DRUM = '#f2ece0';
const CYMBAL = '#e0b840';

const T_FACE: Pt[] = [[0, -15.4], [8.6, -13], [11.6, -5], [11.2, 4], [8.4, 11], [4, 15], [0, 16], [-4, 15], [-8.4, 11], [-11.2, 4], [-11.6, -5], [-8.6, -13]];

function twiggHead(): string {
  const s: string[] = [];
  // Spiky pink hair, all round the top of her head.
  const spikes: Pt[] = [];
  const n = 13;
  for (let i = 0; i <= n * 2; i++) {
    const a = Math.PI * (0.96 + (i / (n * 2)) * 1.08);
    const rr = i % 2 ? 13 : 24 + (i % 4 === 0 ? 2.4 : -1);
    spikes.push([Math.cos(a) * rr * 0.95, -4 + Math.sin(a) * rr]);
  }
  const hair = `M${P(spikes[0])}L${spikes.slice(1).map(P).join('L')}Q0 -2 ${P(spikes[0])}Z`;
  s.push(path(hair, { fill: PINK, stroke: INK, sw: OUT }));
  for (let i = 2; i < spikes.length - 1; i += 4) s.push(path(`M${r1(spikes[i][0] * 0.45)} ${r1(-4 + (spikes[i][1] + 4) * 0.45)}L${P(spikes[i])}`, { stroke: PINK_SH, sw: 1.1 }));
  // Two little horns on a band through the spikes.
  for (const sg of [-1, 1]) {
    const pts: Pt[] = [[sg * 10, -13], [sg * 19, -18], [sg * 25, -31], [sg * 19.4, -22.4], [sg * 11, -17.6]];
    s.push(path(blob(pts), { fill: '#f2ecd8', stroke: INK, sw: 1.4 }) + path(`M${sg * 14} -15.6Q${sg * 20} -19 ${sg * 23} -27`, { stroke: '#cdbf98', sw: 1.1 }));
  }
  for (const x of [-10.4, 10.4]) s.push(ellipse(x, 1.6, 2.4, 3.6, { fill: T_SKIN, stroke: INK, sw: 1.4 }) + circle(x, 6, 1.3, { fill: PINK, stroke: INK, sw: 0.7 }));
  s.push(shaded(blob(T_FACE), T_SKIN, T_SKIN_SH, 'bpTwiFace', 2.4, 1));
  // A fringe of spikes over the forehead.
  s.push(path('M-11.6 -6L-8 -16L-6 -8L-2 -17L0 -8.6L3.4 -17L5.6 -8L9 -16L11.6 -6Q0 -12 -11.6 -6Z', { fill: PINK, stroke: INK, sw: 1.3 }));
  s.push(path('M-6 -10L-3 -15M3 -10L5.4 -14', { stroke: PINK_HI, sw: 1 }));
  // Eyes wide with the beat, brows arched high, the green cat-eye glasses.
  for (const x of [-4.8, 4.8]) {
    s.push(ellipse(x, 0, 2.4, 2.8, { fill: '#ffffff', stroke: INK, sw: 1.1 }));
    s.push(circle(x + 0.3, 0.4, 1.3, { fill: INK }) + circle(x + 0.8, -0.1, 0.4, { fill: '#ffffff' }));
  }
  s.push(path('M-8 -6Q-5 -9.4 -2 -6.6M8 -6Q5 -9.4 2 -6.6', { stroke: '#5a3a4a', sw: 1.5 }));
  s.push(catEyes([-4.8, 4.8], 0.4, false));
  s.push(path('M-0.6 0.8L0 0.4L0.6 0.8', { stroke: INK, sw: 1.6 }));
  // The long thin nose, and a big excited open mouth.
  s.push(path('M0.4 1.4Q1.6 6 2 7.6Q0.8 8.8 -1 8', { stroke: INK, sw: 1.4 }));
  s.push(path('M-5.2 9.4Q0 10.4 5.2 9.4Q4.2 13.6 0 13.8Q-4.2 13.6 -5.2 9.4Z', { fill: '#6a2430', stroke: INK, sw: 1.1 }) + path('M-4.4 9.9Q0 10.8 4.4 9.9L4 11Q0 11.8 -4 11Z', { fill: '#ffffff' }) + ellipse(0, 12.6, 2.4, 1, { fill: '#e8607a' }));
  // ONE pencil, stuck in the spikes.
  s.push(group(
    path('M0 -1.8H16V1.8H0Z', { fill: '#f6c624', stroke: INK, sw: 1.1 }) +
    path('M16 -1.8L21 0L16 1.8Z', { fill: '#f6dcb0', stroke: INK, sw: 1 }) + path('M19.6 -0.5L21 0L19.6 0.5Z', { fill: INK }) +
    path('M-4 -1.8H0V1.8H-4Z', { fill: '#f08aa0', stroke: INK, sw: 1 }) + path('M1 -0.2H15', { stroke: '#d8a018', sw: 0.8 }),
    'translate(-24 -27) rotate(40)'));
  return s.join('');
}

function drumCyl(cx: number, top: number, rx: number, ry: number, h: number): string {
  return (
    path(`M${cx - rx} ${top}V${top + h}A${rx} ${ry} 0 0 0 ${cx + rx} ${top + h}V${top}Z`, { fill: SHELL, stroke: INK, sw: 1.6 }) +
    path(`M${cx - rx * 0.4} ${top + ry * 0.9}V${top + h + ry * 0.9}`, { stroke: '#ff8a90', sw: 2, opacity: 0.6 }) +
    path(`M${cx + rx * 0.6} ${top + ry * 0.8}V${top + h + ry * 0.8}`, { stroke: SHELL_SH, sw: 3, opacity: 0.6 }) +
    ellipse(cx, top, rx, ry, { fill: SKIN_DRUM, stroke: INK, sw: 1.6 })
  );
}

function twigg(): string {
  const s: string[] = [];
  // The cymbal on its stand, at the back.
  s.push(path('M486 262L488 148', { stroke: '#8a9098', sw: 2 }) + path('M478 262l8 -10l8 10', { stroke: '#8a9098', sw: 1.6 }));
  s.push(group(ellipse(0, 0, 20, 4.4, { fill: CYMBAL, stroke: INK, sw: 1.4 }) + ellipse(0, -0.6, 3, 1.4, { fill: '#c8982a' }) + path('M-14 -1Q0 -3.4 14 -1', { stroke: '#fff0a0', sw: 1 }), 'translate(488 146) rotate(-12)'));
  // Her purple top, her head.
  const top = blob([[428, 132], [436, 124], [456, 124], [464, 132], [468, 170], [424, 170]]);
  s.push(shaded(top, T_TOP, T_TOP_SH, 'bpTwiTop', -3, 0));
  s.push(path('M440 140l6 -6l6 6l-6 8Z', { fill: '#ffe04a', stroke: INK, sw: 1 }));
  s.push(path('M439 114H453V126H439Z', { fill: T_SKIN, stroke: INK, sw: 1.4 }));
  s.push(group(twiggHead(), 'translate(446 98) rotate(6) scale(1.15)'));
  // The kit: bass drum (with a horned helmet painted on it), tom, snare.
  s.push(path('M430 182L436 196', { stroke: '#8a9098', sw: 2.6 }));
  s.push(drumCyl(428, 166, 15, 5, 12));
  s.push(path('M394 262L400 204M386 262L396 206M402 262L398 206', { stroke: '#8a9098', sw: 1.6 }));
  s.push(drumCyl(394, 196, 20, 5.4, 10));
  s.push(circle(446, 226, 38, { fill: SHELL, stroke: INK, sw: 2 }));
  s.push(circle(446, 226, 32, { fill: SKIN_DRUM, stroke: INK, sw: 1.6 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    s.push(circle(446 + Math.cos(a) * 35, 226 + Math.sin(a) * 35, 1.4, { fill: '#e8e8f0', stroke: INK, sw: 0.6 }));
  }
  s.push(path('M430 232Q430 214 446 214Q462 214 462 232Z', { fill: '#a6aeb8', stroke: INK, sw: 1.4 }) + path('M428 232H464', { stroke: INK, sw: 2.4 }));
  s.push(path('M432 222Q422 216 422 204Q428 214 434 216ZM460 222Q470 216 470 204Q464 214 458 216Z', { fill: '#f2ecd8', stroke: INK, sw: 1.2 }));
  // Her arms and sticks: one coming down on the snare, one up high.
  s.push(limb([[430, 134], [412, 156]], [9], [T_TOP], [T_TOP_SH], -1));
  s.push(limb([[412, 156], [400, 174]], [7.6], [T_SKIN], [T_SKIN_SH], -1));
  s.push(path('M402 172L386 192', { stroke: INK, sw: 4 }) + path('M402 172L386 192', { stroke: '#e8c890', sw: 2.2 }));
  s.push(fist([401, 173], 2.2, 4.4, T_SKIN, T_SKIN_SH));
  s.push(limb([[462, 134], [482, 124]], [9], [T_TOP], [T_TOP_SH], 1));
  s.push(limb([[482, 124], [478, 100]], [7.6], [T_SKIN], [T_SKIN_SH], 1));
  s.push(path('M476 102L490 72', { stroke: INK, sw: 4 }) + path('M476 102L490 72', { stroke: '#e8c890', sw: 2.2 }));
  s.push(fist([478, 100], -1.4, 4.4, T_SKIN, T_SKIN_SH));
  // Motion marks: BOOM.
  s.push(path('M376 186l-6 -4M378 180l-4 -6M384 178l0 -7', { stroke: '#fff4c0', sw: 1.6 }));
  return s.join('');
}

// ---- the print -------------------------------------------------------------------------

/** The picture, clipped to the image area (left of `x1`), with the faded
 *  look of a 1999 print. */
function picture(x1: number): string {
  const s: string[] = [];
  s.push(`<defs><clipPath id="bpImg"><rect x="${IX0}" y="${IY0}" width="${x1 - IX0}" height="${IY1 - IY0}"/></clipPath>${grainDefs(19)}</defs>`);
  const inner: string[] = [garage(), twigg(), group(bellows(), 'translate(-4 0)'), dad()];
  // Faded and warm: a cream haze, a warm wash, darker corners, a light leak.
  inner.push(rect(IX0, IY0, IX1 - IX0, IY1 - IY0, { fill: '#fff2dc', opacity: 0.16 }));
  inner.push(rect(IX0, IY0, IX1 - IX0, IY1 - IY0, { fill: '#ff9a3a', opacity: 0.1 }));
  inner.push(defs(radial('bpVig', 260, 140, 300, [[0.55, '#3a1a0a', 0], [1, '#3a1a0a', 0.38]], 200)));
  inner.push(rect(IX0, IY0, IX1 - IX0, IY1 - IY0, { fill: 'url(#bpVig)' }));
  inner.push(defs(linear('bpLeak', 500, 0, 420, 0, [[0, '#ff7a3a', 0.4], [1, '#ff7a3a', 0]])));
  inner.push(rect(400, IY0, 100, IY1 - IY0, { fill: 'url(#bpLeak)' }));
  inner.push(rect(IX0, IY0, IX1 - IX0, IY1 - IY0, { fill: 'url(#grain)', opacity: 0.32 }));
  inner.push(dateStamp(462, 252));
  s.push(group(inner, undefined, 'clip-path="url(#bpImg)"'));
  s.push(rect(IX0, IY0, x1 - IX0, IY1 - IY0, { fill: 'none', stroke: '#b8ac94', sw: 1 }));
  return s.join('');
}

/** The band photo close-up (520×340, transparent round it). `open`: the
 *  whole photo; else folded — only its left half, with Dad. */
export function photoClose(open: boolean): string {
  const s: string[] = [];
  const x1 = open ? PX1 : PHOTO_FOLD_X;
  // Drop shadow, the paper, slightly yellowed.
  s.push(rect(PX0 + 4, PY0 + 5, x1 - PX0, PY1 - PY0, { fill: '#000000', opacity: 0.3 }, 3));
  s.push(defs(linear('bpPaper', 0, PY0, 0, PY1, [[0, '#fbf7ec'], [1, '#efe4cc']])));
  s.push(rect(PX0, PY0, x1 - PX0, PY1 - PY0, { fill: 'url(#bpPaper)' }));
  s.push(picture(open ? IX1 : PHOTO_FOLD_X));
  // The caption, handwritten in blue ballpoint.
  s.push(scrawl('THE SINGING VIKINGS', 136, 308, 15, 41, -1.5));
  if (open) s.push(scrawl('Words: Miss Twigg', 388, 306, 15, 77, -2.5));
  // The paper's edge; a bent corner (top left, and bottom right when open).
  s.push(rect(PX0, PY0, x1 - PX0, PY1 - PY0, { fill: 'none', stroke: INK, sw: 1.6 }));
  s.push(path(`M${PX0} ${PY0 + 18}L${PX0 + 15} ${PY0 + 15}L${PX0 + 18} ${PY0}Z`, { fill: PAPER_BACK, stroke: INK, sw: 1.2 }));
  s.push(path(`M${PX0 - 1} ${PY0 + 19}L${PX0 + 19} ${PY0 - 1}`, { stroke: '#000000', sw: 2, opacity: 0.08 }));
  if (open) {
    s.push(path(`M${PX1} ${PY1 - 16}L${PX1 - 13} ${PY1 - 13}L${PX1 - 16} ${PY1}Z`, { fill: PAPER_BACK, stroke: INK, sw: 1.2 }));
    // The crease where it was folded.
    s.push(defs(linear('bpCrease', PHOTO_FOLD_X - 12, 0, PHOTO_FOLD_X + 12, 0, [[0, '#000000', 0], [0.48, '#000000', 0.14], [0.52, '#ffffff', 0.3], [1, '#ffffff', 0]])));
    s.push(rect(PHOTO_FOLD_X - 12, PY0, 24, PY1 - PY0, { fill: 'url(#bpCrease)' }));
    s.push(path(`M${PHOTO_FOLD_X} ${PY0}V${PY1}`, { stroke: '#ffffff', sw: 1, opacity: 0.5 }));
  } else {
    // Folded: the paper curls away into the fold.
    s.push(defs(linear('bpFold', PHOTO_FOLD_X - 26, 0, PHOTO_FOLD_X, 0, [[0, '#000000', 0], [1, '#000000', 0.22]])));
    s.push(rect(PHOTO_FOLD_X - 26, PY0, 26, PY1 - PY0, { fill: 'url(#bpFold)' }));
    s.push(path(`M${PHOTO_FOLD_X} ${PY0}V${PY1}`, { stroke: INK, sw: 2.2 }));
  }
  return s.join('');
}

// ---- the lens (§6.15b: "And look: ONE pencil!") ---------------------------------------

/** The magnifying glass's layer (transparent round it). */
export const LENS_W = 156;
export const LENS_H = 156;
/** The lens's centre in its layer. */
export const LENS_C: Pt = [64, 64];
const LENS_R = 54;
/** Where in the photo (photo px) the lens is held: young Miss Twigg's head,
 *  her ONE pencil up in the spikes. */
export const PHOTO_LENS_AT: Pt = [440, 104];

/** A magnifying glass over young Miss Twigg's head in the photo: her head
 *  twice the photo's size under the glass (the print's warm tint on it), the
 *  ONE pencil in her spikes big and plain; the black rim, a shine on the
 *  glass, the handle down to the right. */
export function photoLens(): string {
  const [cx, cy] = LENS_C;
  const k = 1.8;
  const s: string[] = [];
  s.push(`<defs><clipPath id="bpLens"><circle cx="${cx}" cy="${cy}" r="${LENS_R}"/></clipPath></defs>`);
  const inner: string[] = [];
  // The garage's breeze-block wall behind her.
  inner.push(rect(cx - LENS_R, cy - LENS_R, LENS_R * 2, LENS_R * 2, { fill: '#cdb894' }));
  for (let r = 0; r < 4; r++) {
    const y = cy - LENS_R + 6 + r * 34;
    inner.push(path(`M${cx - LENS_R} ${y}H${cx + LENS_R}`, { stroke: '#ab9772', sw: 2 }));
    for (let x = cx - LENS_R + (r % 2 ? 0 : 34); x < cx + LENS_R; x += 68) inner.push(path(`M${x} ${y}v34`, { stroke: '#ab9772', sw: 2 }));
  }
  // Her head, the point (-10, -10) of it (between the pencil and her eyes) at
  // the centre; its lines no thicker than at the cast's size.
  inner.push(`<style>.bpLensHead *{vector-effect:non-scaling-stroke}</style>`);
  inner.push(group(twiggHead(), `translate(${cx} ${cy}) rotate(6) scale(${k}) translate(10 10)`, 'class="bpLensHead"'));
  inner.push(rect(cx - LENS_R, cy - LENS_R, LENS_R * 2, LENS_R * 2, { fill: '#fff2dc', opacity: 0.16 }));
  inner.push(rect(cx - LENS_R, cy - LENS_R, LENS_R * 2, LENS_R * 2, { fill: '#ff9a3a', opacity: 0.1 }));
  s.push(group(inner, undefined, 'clip-path="url(#bpLens)"'));
  // The shine on the glass.
  s.push(path(`M${cx - 38} ${cy - 14}A40 40 0 0 1 ${cx - 14} ${cy - 38}`, { stroke: '#ffffff', sw: 6, opacity: 0.55 }));
  s.push(path(`M${cx - 30} ${cy + 2}A32 32 0 0 1 ${cx - 28} ${cy - 8}`, { stroke: '#ffffff', sw: 4, opacity: 0.4 }));
  // The handle, then the rim over its end.
  const hx = cx + LENS_R * 0.72;
  const hy = cy + LENS_R * 0.72;
  s.push(path(`M${hx} ${hy}L${hx + 42} ${hy + 42}`, { stroke: INK, sw: 17 }) + path(`M${hx} ${hy}L${hx + 42} ${hy + 42}`, { stroke: '#8a4a2a', sw: 12 }));
  s.push(path(`M${hx + 6} ${hy + 3}L${hx + 40} ${hy + 37}`, { stroke: '#b86a3e', sw: 3.4 }));
  s.push(circle(cx, cy, LENS_R, { fill: 'none', stroke: INK, sw: 12 }));
  s.push(circle(cx, cy, LENS_R, { fill: 'none', stroke: '#4a4a56', sw: 7.4 }));
  s.push(path(`M${cx - 44} ${cy - 30}A54 54 0 0 1 ${cx - 6} ${cy - 54}`, { stroke: '#9a9aa8', sw: 2.4 }));
  return s.join('');
}
