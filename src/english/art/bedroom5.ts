import { INK, circle, defs, ellipse, glow, grainOverlay, group, inked, linear, path, poly, rect, rng, text, vignette, type Pt } from '../../game/art/toon';
import { BR, sky } from './bedroom';
import { billow, dusk } from './canal5';
import { MAMA_BOX, mamaIdle } from './cast/mama';
import { peanutScarfBig } from './cast/peanut';

/**
 * Kit's room in the last scene of chapter 5: the next Monday, evening, tidy,
 * without Peanut. The postcard from India, on the desk and close up, and the
 * game's last picture: homework on the beach.
 */

const f1 = (v: number): string => String(Math.round(v * 10) / 10);

/** The round window in the evening. */
export function skyEvening(): string {
  return dusk(
    'br5Sky',
    sky().replaceAll('#6cb8ea', '#7a5cb0').replaceAll('#d4f0fc', '#ffc08a').replaceAll('#93b2cd', '#a07aa4').replaceAll('#6e90b0', '#7a5a8a').replaceAll('#86a6c4', '#9a78a8').replaceAll('#e2eef8', '#ffe48c').replaceAll('#e8f2fa', '#ffe48c'),
    0.5
  );
}

/** The evening on everything but the lamp's corner. */
export function eve5(): string {
  return (
    defs(linear('br5Ev', 0, 0, BR.w, BR.h, [[0, '#3a2a78', 0.26], [0.5, '#8a4a70', 0.1], [1, '#2a1c5c', 0.3]])) +
    rect(0, 0, BR.w, BR.h, { fill: 'url(#br5Ev)' }) + glow('br5Lamp', 440, 280, 230, '#ffd88a', 0.3, 170)
  );
}

// ---- the postcard -----------------------------------------------------------------------------

/** The print of a trunk: a round, wrinkly O with two holes (his stamp). */
function trunkPrint(x: number, y: number, k: number): string {
  const s: string[] = [ellipse(0, 0, 19, 21, { stroke: '#4a5a9a', sw: 7, opacity: 0.8 }), ellipse(-1, 1, 10.5, 12, { stroke: '#4a5a9a', sw: 1.6, opacity: 0.5, extra: 'stroke-dasharray="5 3"' })];
  s.push(ellipse(-6, 1, 3, 4.6, { fill: '#4a5a9a', opacity: 0.85 }) + ellipse(6, 1, 3, 4.6, { fill: '#4a5a9a', opacity: 0.85 }));
  s.push(path('M-5 -19Q0 -30 6 -20', { stroke: '#4a5a9a', sw: 5, opacity: 0.8 }));
  for (const [dx, dy, r] of [[27, 14, 2.4], [31, 5, 1.5], [-28, -13, 2], [24, 24, 1.4]]) s.push(circle(dx, dy, r, { fill: '#4a5a9a', opacity: 0.7 }));
  return group(s, `translate(${x} ${y}) rotate(-12) scale(${k})`);
}

/** On the desk, against the empty glass. */
export const CARD5 = { x: 446, y: 256, w: 62, h: 46 };
export function card5(): string {
  return (
    ellipse(32, 42, 27, 3, { fill: '#2a1c30', opacity: 0.3 }) +
    group(inked('M3 4H55V38H3Z', '#fff6e0', 2) + path('M31 9V33', { stroke: '#c8b49a', sw: 1.2 }) + inked('M42 7H51V17H42Z', '#ff9a5a', 1.2) + path('M36 23H51M36 28H49M36 33H47', { stroke: '#6a5a7a', sw: 1.4 }) + trunkPrint(17, 14, 0.36) + path('M9 29h4M11 29v6M16 30q3 -2 3 2t-3 2zM22 30q3 -2 3 2t-3 2zM27 29v6', { stroke: '#e0342c', sw: 1.8 }), 'rotate(-5 29 21)')
  );
}

/** Close up, in Kit's hand (screen coordinates). */
export const BIGCARD = { w: 480, h: 320 };
export function bigCard(): string {
  const s: string[] = [];
  s.push(rect(18, 22, 448, 286, { fill: '#1a1030', opacity: 0.35 }, 8));
  s.push(inked('M10 12Q240 6 468 11Q471 150 467 298Q240 303 11 299Q7 150 10 12Z', '#fff6e0', 3.4));
  s.push(path('M244 30V282', { stroke: '#d0bc9c', sw: 2.4 }));
  // The print and the word, in very big, very proud letters.
  s.push(trunkPrint(128, 96, 1.75));
  s.push(group(text(128, 232, 'TOOT.', { size: 62, fill: '#e0342c', stroke: INK, sw: 3, spacing: 2 }), 'rotate(-4 128 214)'));
  s.push(path('M54 250Q120 262 200 243', { stroke: '#e0342c', sw: 5 }));
  // The stamp: the Taj Mahal and the sun; the postmark.
  s.push(inked('M372 30H450V112H372Z', '#ffd9a0', 2.4) + path('M372 30H450V112H372Z', { stroke: '#fff6e0', sw: 3, extra: 'stroke-dasharray="4 5"' }));
  s.push(circle(436, 46, 8, { fill: '#ff8a4a' }) + rect(376, 94, 70, 14, { fill: '#58a868' }));
  s.push(inked('M386 96V76H398V70Q399 60 411 54Q423 60 424 70V76H436V96Z', '#ffffff', 1.8) + inked('M405 96V82Q411 74 417 82V96Z', '#c8d8ee', 1.4) + path('M382 96V64M440 96V64', { stroke: INK, sw: 4 }) + path('M382 95V65M440 95V65', { stroke: '#ffffff', sw: 2 }));
  s.push(text(411, 107, 'INDIA', { size: 10, fill: '#ffffff', stroke: INK, sw: 1.6 }));
  s.push(circle(356, 76, 27, { stroke: '#5a4a7a', sw: 2.4, opacity: 0.65 }) + path('M384 62q10 -7 20 0t20 0M384 76q10 -7 20 0t20 0M384 90q10 -7 20 0t20 0', { stroke: '#5a4a7a', sw: 2.4, opacity: 0.5 }));
  // The address.
  for (const [i, line] of ['Kit Plum', 'The room under the attic', 'Crumpet Street', 'LONDON'].entries()) s.push(text(354, 164 + i * 34, line, { size: i === 1 ? 16 : 20, fill: '#3a3068' }) + path(`M262 ${172 + i * 34}H448`, { stroke: '#d0bc9c', sw: 1.6 }));
  // Sand, and a muddy little foot.
  const r = rng(12);
  for (let k = 0; k < 26; k++) s.push(circle(+f1(20 + r() * 210), +f1(262 + r() * 30), 1 + r() * 0.9, { fill: '#d8a860' }));
  s.push(ellipse(448, 280, 9, 8, { fill: '#a87a4a', opacity: 0.55 }) + [-7, 0, 7].map((d) => ellipse(448 + d, 269, 2.6, 2.2, { fill: '#a87a4a', opacity: 0.55 })).join(''));
  return s.join('');
}

// ---- the last picture ----------------------------------------------------------------------------

/** A palm: a bent trunk and seven leaves. */
function palm(x: number, y: number, h: number, bend: number, k: number, flip = 1): string {
  const s: string[] = [];
  const tx = x + bend;
  const ty = y - h;
  const trunk = `M${x - 11 * k} ${y}Q${f1(x + bend * 0.1 - 8 * k)} ${f1(y - h * 0.6)} ${f1(tx - 6 * k)} ${f1(ty)}H${f1(tx + 6 * k)}Q${f1(x + bend * 0.1 + 12 * k)} ${f1(y - h * 0.55)} ${x + 13 * k} ${y}Z`;
  s.push(inked(trunk, '#b8804e', 2.8));
  for (let i = 1; i < 9; i++) {
    const q = i / 9;
    const cx = x + bend * q * q * 0.95 + (1 - q) * 2;
    const cy = y - h * q;
    const w = (12 - q * 5) * k;
    s.push(path(`M${f1(cx - w)} ${f1(cy)}Q${f1(cx)} ${f1(cy + 6 * k)} ${f1(cx + w)} ${f1(cy)}`, { stroke: '#7a4e2c', sw: 2.2 }));
  }
  const leaf = (deg: number, l: number, c: string) =>
    group(inked(`M0 0Q${l * 0.45} ${-l * 0.34} ${l} ${l * 0.16}Q${l * 0.86} ${l * 0.05} ${l * 0.78} ${l * 0.13}Q${l * 0.68} ${-l * 0.02} ${l * 0.58} ${l * 0.08}Q${l * 0.46} ${-l * 0.07} ${l * 0.38} ${l * 0.05}Q${l * 0.2} ${-l * 0.05} 0 0Z`, c, 2.4) + path(`M4 -1Q${l * 0.45} ${-l * 0.24} ${l * 0.92} ${l * 0.09}`, { stroke: '#b4e07a', sw: 1.8, opacity: 0.8 }), `translate(${f1(tx)} ${f1(ty)}) rotate(${deg})`);
  const L = 106 * k;
  const mirror = (deg: number, l: number, c: string) => group(leaf(deg, l, c), `translate(${f1(2 * tx)} 0) scale(-1 1)`);
  s.push(leaf(-62, L * 0.86, '#3a9a4a') + mirror(-58, L * 0.86, '#3a9a4a') + leaf(18, L, '#3a9a4a') + mirror(20, L, '#3a9a4a') + leaf(-22, L * 1.06, '#58b850') + mirror(-20, L * 1.04, '#58b850'));
  for (const [dx, dy] of [[-8, 9], [7, 11], [0, 16]] as Pt[]) s.push(circle(tx + dx * k * flip, ty + dy * k, 7.4 * k, { fill: '#8a5a34', stroke: INK, sw: 2 }));
  return s.join('');
}

export const BEACH5 = { w: 960, h: 450 };
/** Peanut's place in the picture: his feet, and how much bigger than in the rooms. */
const PK = 6.2;
export function beachArt(): string {
  const w = 960;
  const h = 450;
  const s: string[] = [];
  s.push(
    defs(
      linear('bc5Sky', 0, 0, 0, 200, [[0, '#3fb0ea'], [0.7, '#a6e2f6'], [1, '#e6f8f2']]),
      linear('bc5Sea', 0, 176, 0, 290, [[0, '#2a90c8'], [0.55, '#3cc0cc'], [1, '#a4ecdc']]),
      linear('bc5Sand', 0, 262, 0, h, [[0, '#ffe9ae'], [1, '#f2be6e']])
    )
  );
  s.push(rect(0, 0, w, 210, { fill: 'url(#bc5Sky)' }));
  s.push(glow('bc5Sun', 700, 56, 230, '#fff6c0', 0.9) + circle(700, 56, 32, { fill: '#ffe45a', stroke: INK, sw: 2.8 }) + circle(693, 49, 18, { fill: '#fff4a8', opacity: 0.9 }));
  const cloud = (x: number, y: number, r: number, k: number) => billow(x, y, r, r * 0.27, 10, k, '#ffffff', { sw: 2.2 }) + path(`M${x - r * 0.7} ${f1(y + r * 0.14)}Q${x} ${f1(y + r * 0.22)} ${x + r * 0.7} ${f1(y + r * 0.14)}`, { stroke: '#cbe6f4', sw: 4 });
  s.push(cloud(300, 50, 62, 4) + cloud(500, 84, 40, 7) + cloud(860, 120, 46, 9));
  // The sea; far out the BETTY with her chimney.
  s.push(rect(0, 178, w, 120, { fill: 'url(#bc5Sea)' }) + path('M0 178H960', { stroke: INK, sw: 2 }));
  const r = rng(31);
  for (let k = 0; k < 34; k++) {
    const y = 188 + r() * 66;
    const x = r() * w;
    s.push(path(`M${f1(x)} ${f1(y)}q${f1(6 + (y - 180) * 0.12)} -4 ${f1(12 + (y - 180) * 0.24)} 0`, { stroke: '#ffffff', sw: 2, opacity: 0.55 }));
  }
  s.push(group(inked('M0 13H62L56 23H6Z', '#1e2430', 1.8) + inked('M-1 9H64V14H-1Z', '#d8322a', 1.4) + inked('M9 9V-3H50V9Z', '#2f7a4a', 1.6) + inked('M6 -3H53V-7H6Z', '#a8482e', 1.4) + inked('M14 -7V-17H19V-7Z', '#2a2a30', 1.3) + path('M17 -20q-6 -5 1 -9t-1 -9', { stroke: '#ffffff', sw: 2.6, opacity: 0.8 }), 'translate(424 170)'));
  // His mum stands in the sea.
  s.push(group(group(mamaIdle(0), 'scale(.56)'), 'translate(590 92)'));
  const wl = 92 + MAMA_BOX.feet * 0.56 - 42;
  s.push(path(`M574 ${wl + 4}Q600 ${wl - 4} 700 ${wl}T850 ${wl + 2}V298H574Z`, { fill: 'url(#bc5Sea)' }) + path(`M574 ${wl + 4}Q600 ${wl - 4} 700 ${wl}T850 ${wl + 2}M604 ${wl + 13}q14 -5 28 0t28 0M730 ${wl + 13}q14 -5 28 0t28 0`, { stroke: '#ffffff', sw: 3.2 }));
  // The beach with its wet edge.
  s.push(path(`M0 282Q140 262 300 274T620 280T960 262V${h}H0Z`, { fill: 'url(#bc5Sand)' }) + path('M0 282Q140 262 300 274T620 280T960 262', { stroke: '#ffffff', sw: 7 }) + path('M0 290Q140 270 300 282T620 288T960 270', { stroke: '#d8a45c', sw: 3, opacity: 0.6 }));
  for (let k = 0; k < 90; k++) s.push(circle(+f1(r() * w), +f1(300 + r() * 144), 1 + r() * 1.3, { fill: r() < 0.5 ? '#d8a050' : '#fff4cc', opacity: 0.8 }));
  s.push(palm(96, 414, 296, 58, 1.35) + palm(884, 372, 196, -34, 0.96, -1));
  // Four small footprints lead up from the water.
  for (let i = 0; i < 9; i++) s.push(ellipse(596 - i * 13, 296 + i * 9 + (i % 2) * 8, 5 + i * 0.3, 3 + i * 0.2, { fill: '#c88e48', opacity: 0.65 }));
  // The towel under him, and himself: scarf, sunglasses, homework.
  s.push(ellipse(450, 416, 190, 22, { fill: '#9a5c34', opacity: 0.3 }));
  s.push(inked('M274 396L584 390L634 432L246 438Z', '#4a9ae8', 3) + path('M330 395L312 437M392 394L384 436M456 393L460 435M520 392L538 434', { stroke: '#ffffff', sw: 12 }) + path('M274 396L584 390L634 432L246 438Z', { stroke: INK, sw: 3 }));
  const px = 386;
  const py = 424;
  s.push(ellipse(px, py - 2, 92, 10, { fill: '#1e3a6a', opacity: 0.35 }));
  s.push(group(peanutScarfBig(PK, 3.4), `translate(${px} ${f1(py + 10 - 2 * PK)})`));
  s.push(
    inked('M340 304H381Q384 322 376 331Q362 338 348 331Q339 322 340 304Z', '#2a2440', 3) + inked('M390 304H431Q432 322 423 331Q409 338 395 331Q387 322 390 304Z', '#2a2440', 3) +
      path('M380 308Q386 304 391 308M340 307L322 300M431 307L450 300', { stroke: INK, sw: 4.4 }) + path('M342 304H380M391 304H430', { stroke: '#ff5a8a', sw: 4 }) +
      path('M349 325L361 309M356 329L370 311M399 325L411 309M406 329L420 311', { stroke: '#9a8ae0', sw: 3, opacity: 0.9 })
  );
  // The exercise book at page seven, all in very round letters.
  s.push(
    group(
      inked('M0 8Q46 -8 92 6Q138 -10 184 4L198 74Q146 62 98 78Q50 64 -12 80Z', '#fffdf2', 3) + path('M92 6L98 78', { stroke: INK, sw: 2.4 }) + path('M12 41Q48 37 84 41M10 54Q48 50 86 54M8 67Q48 63 88 67', { stroke: '#8ab4dc', sw: 2 }) +
        text(47, 20, 'PAGE 7', { size: 14, fill: '#e0342c' }) + text(48, 37, 'toot toot', { size: 13, fill: '#3a3068' }) + text(48, 50, 'toot. toot', { size: 13, fill: '#3a3068' }) + text(44, 63, 'toot!', { size: 13, fill: '#3a3068' }) +
        path('M112 22H150M112 34H164M112 46H158', { stroke: '#8ab4dc', sw: 2 }) + path('M158 50l8 9l16 -24', { stroke: '#3aa84a', sw: 5 }),
      'translate(474 340)'
    )
  );
  // The ticket next to him, held down by a coconut.
  s.push(
    group(
      inked('M0 0H150V22A9 9 0 0 0 150 40V62H0V40A9 9 0 0 0 0 22Z', '#ffe08a', 3) + path('M112 4V58', { stroke: '#c08a3a', sw: 2.4, extra: 'stroke-dasharray="5 5"' }) +
        text(56, 20, 'TICKET TO', { size: 14, fill: '#8a3a2a' }) + text(56, 45, 'LONDON', { size: 24, fill: '#e0342c', stroke: INK, sw: 1.4 }) + inked('M120 34l18 -8l3 3l-7 6l2 9l-3 1l-5 -7l-6 2z', '#ffffff', 1.6),
      'translate(700 356) rotate(7)'
    )
  );
  s.push(circle(842, 374, 17, { fill: '#8a5a34', stroke: INK, sw: 2.8 }) + path('M832 366q8 -7 18 -3', { stroke: '#c8935e', sw: 3 }) + circle(838, 376, 2, { fill: INK }) + circle(846, 376, 2, { fill: INK }) + circle(842, 383, 2, { fill: INK }));
  // A cold drink, and a little crab who looks at the homework.
  s.push(inked('M250 352H288L283 404H255Z', '#ff9a4a', 2.6) + rect(254, 356, 30, 6, { fill: '#ffd9a0' }) + path('M274 352L288 326', { stroke: INK, sw: 6 }) + path('M274 352L288 326', { stroke: '#ffffff', sw: 3 }) + inked(poly([[246, 344], [268, 328], [270, 346]]), '#f0485a', 2));
  s.push(group(path('M-14 6l-10 6M-12 10l-8 8M14 6l10 6M12 10l8 8', { stroke: INK, sw: 3 }) + ellipse(0, 4, 17, 11, { fill: '#ff6a4a', stroke: INK, sw: 2.4 }) + path('M-5 -6V-13M5 -6V-13', { stroke: INK, sw: 2.4 }) + circle(-5, -15, 3.6, { fill: '#ffffff', stroke: INK, sw: 1.6 }) + circle(5, -15, 3.6, { fill: '#ffffff', stroke: INK, sw: 1.6 }) + circle(-6, -15, 1.5, { fill: INK }) + circle(4, -15, 1.5, { fill: INK }) + inked('M-18 0q-12 -4 -9 -14l5 5l4 -6q4 8 0 15z', '#ff6a4a', 2) + inked('M18 0q12 -4 9 -14l-5 5l-4 -6q-4 8 0 15z', '#ff6a4a', 2) + path('M-5 6q5 4 10 0', { stroke: INK, sw: 2 }), 'translate(706 326)'));
  s.push(grainOverlay(w, h) + vignette('bc5Vig', w, h, 0.32));
  return s.join('');
}
