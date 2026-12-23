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
  type Pt,
} from '../../game/art/toon';

/**
 * The Plums' kitchen at 21 Crumpet Street, eight ten on a sunny Monday —
 * wider than a screen, so it scrolls. Left to right: the stairs down from
 * Kit's attic (red runner, a banister in front), the cream fridge covered in
 * family photos, the old black-and-cream oven pulled away from the wall (a
 * dark slit behind its right end), the mint counter with Bubbles' bowl and
 * the teapot under the plate cupboard, Dad's dripping pipe, the back window
 * onto the garden behind the round table with Grandpa's Turbo-Toaster,
 * Grandma's corner (armchair, knitting basket, the clock) and the hall with
 * the coats, the shoe rack and the green front door.
 *
 * The garden is its own layer under the backdrop (a bird can fly past
 * behind the window frame). Everything that changes or moves — the basket,
 * the toast, the plate, the lamp, the cups, the clock's minute hand, the
 * fish — is a small layer of its own. All functions draw in room
 * coordinates (1280×450) and return SVG markup.
 */

export const KI = {
  w: 1280,
  h: 450,
  /** Where the back wall meets the floor. */
  base: 334,
  /** The ceiling's lower edge at the back wall. */
  ceil: 22,
  /** The stairs climb to the left from the floor at x1; one step is run × rise. */
  stairs: { x1: 172, rise: 22, run: 20 },
  /** The banister's newel post (centre) and the handrail's height over the treads. */
  newel: { x: 166, top: 258 },
  fridge: { x: 180, y: 188, w: 112 },
  /** Pulled forward: its front stands at y `front`, the counter's at `base`. */
  oven: { x: 300, x1: 440, front: 356 },
  /** The dark slit between the oven's right side and the counter. */
  slit: { x: 446, x1: 462 },
  coin: { x: 454, y: 329 },
  counter: { x0: 462, x1: 640, top: 278 },
  bowl: { x: 506, y: 250, r: 27 },
  teapot: { x: 594, y: 262 },
  cupboard: { x: 470, y: 96, w: 162, h: 104 },
  pipe: { x: 654 },
  /** The drip falls from the wet spot into the bucket. */
  drip: { x: 678, y: 26, to: 318 },
  bucket: { x: 678, y: 338 },
  /** The glass of the back window. */
  window: { x: 692, y: 100, w: 198, h: 140 },
  /** The ceiling lamp: where its cord hangs from, and the shade's bottom. */
  lamp: { x: 778, y: 94 },
  /** Left of the lamp: clear of the DE / options / sound buttons at the top right. */
  toast: { x: 732, y: 14 },
  table: { cx: 785, cy: 334, rx: 86, ry: 15, feet: 410 },
  /** The toaster on the table: centre x, standing on y. */
  toaster: { x: 768, y: 336 },
  /** On the table's front edge, in front of the toaster, between the near chairs. */
  plate: { x: 788, y: 342 },
  basket: { x: 1024, y: 342 },
  clock: { x: 1000, y: 116, r: 24 },
  hall: { x: 1062 },
  door: { x: 1160, y: 150, w: 90 },
};

const n1 = (v: number) => Math.round(v * 10) / 10;
const { base: BASE, ceil: CEIL } = KI;

// ---- palette ------------------------------------------------------------------------

const TILE = '#f2c94c';
const MINT = '#8fd3b6';
const MINT_SHADE = '#5fae92';
const MINT_LIGHT = '#bdeed8';
const CREAM = '#f4ead0';
const CREAM_SHADE = '#d8c69c';
const WOOD = '#c98b4a';
const WOOD_SHADE = '#97602e';
const WOOD_LIGHT = '#e6ad6c';
const RED = '#d8352a';
const RED_SHADE = '#a32a22';
const CHROME = '#d4d9e2';
const CHROME_SHADE = '#9aa2b0';
const GREEN = '#3f8f4f';
const GREEN_SHADE = '#2b6a39';
const GREEN_LIGHT = '#66b475';
const SKIN = '#f6cba2';
/** Water in the air (Grandma's big can). */
const WATER_BLUE = '#8fd8ff';
const HAND = "'Comic Sans MS', 'Trebuchet MS', sans-serif";

/** Where the back window's garden shows through the backdrop. */
const WIN = KI.window;
const SEE_THROUGH = `M${WIN.x} ${WIN.y}V${WIN.y + WIN.h}H${WIN.x + WIN.w}V${WIN.y}Z`;

// ---- wall, ceiling, floor ------------------------------------------------------------------

/** The yellow tiles (a pattern), a red-and-white border, the light on them. */
function wall(): string {
  const s: string[] = [];
  const x1 = KI.hall.x;
  s.push(rect(176, CEIL, x1 - 176, BASE - CEIL, { fill: 'url(#kiTile)' }));
  // The border row: red and white tiles, like the floor.
  for (let x = 176, k = 0; x < x1; x += 13, k++) s.push(rect(x, 196, 13, 13, { fill: k % 2 ? '#f7efe2' : '#d84a3a' }));
  s.push(path(`M176 196H${x1}M176 209H${x1}`, { stroke: '#a8302a', sw: 1.6 }));
  // Morning sun round the window, shadow in the corners.
  s.push(glow('kiSunWall', 790, 170, 330, '#fff6c8', 0.55, 200));
  s.push(rect(176, CEIL, x1 - 176, BASE - CEIL, { fill: 'url(#kiWallShade)' }));
  // The skirting board.
  s.push(rect(176, BASE - 7, x1 - 176, 7, { fill: '#c98b4a', stroke: INK, sw: 1.6 }));
  return s.join('');
}

/** The stairwell's wall: cream wallpaper with little flowers. */
function stairWall(): string {
  const s: string[] = [rect(0, 0, 178, BASE, { fill: '#f3dfa6' })];
  const r = rng(3);
  for (let y = 12; y < BASE; y += 22) {
    for (let x = (y / 22) % 2 ? 6 : 17; x < 176; x += 22) {
      const col = r() < 0.5 ? '#e0705a' : '#6aae7a';
      s.push(circle(x, y, 2.4, { fill: col, opacity: 0.75 }) + circle(x, y, 0.9, { fill: '#fff6d8' }));
    }
  }
  s.push(rect(0, 0, 178, BASE, { fill: 'url(#kiWallShade)' }));
  // A trim where the wallpaper meets the tiles.
  s.push(inked(`M172 ${CEIL}h8V${BASE}h-8z`, '#e8d7a8', 1.8));
  return s.join('');
}

function ceiling(): string {
  const s: string[] = [];
  s.push(inked(poly([[-10, -10], [1290, -10], [1290, CEIL], [-10, CEIL]]), '#fbf3df', 2.4));
  s.push(path(`M0 ${CEIL - 6}H1290`, { stroke: '#e6d6b2', sw: 4, opacity: 0.8 }));
  s.push(path(`M0 ${CEIL + 2}H1290`, { stroke: '#b98a3a', sw: 3, opacity: 0.35 }));
  // The stairwell up to the attic: a dark hole in the ceiling.
  s.push(defs(linear('kiWell', 0, 0, 0, 90, [[0, '#1a1022'], [1, '#5a3a3a']])));
  s.push(inked(`M-10 -10H74L56 ${CEIL + 30}L-10 ${CEIL + 64}Z`, 'url(#kiWell)', 2.4));
  // Dad's shower is upstairs: a wet stain round the pipe, a crack.
  s.push(path(blob([[612, 2], [668, -2], [722, 4], [716, 20], [690, 24], [650, 23], [618, 18]]), { fill: '#a8b8c0', opacity: 0.55 }));
  s.push(path(blob([[630, 6], [668, 4], [704, 8], [696, 18], [660, 19], [636, 15]]), { fill: '#8a9ca8', opacity: 0.5 }));
  s.push(path('M560 6l14 4l8 -3l12 6', { stroke: '#c8b48a', sw: 1.2 }));
  return s.join('');
}

/** Red-and-white checks running back to the wall. */
function floor(): string {
  const s: string[] = [];
  const VX = 640;
  const VY = -1300;
  const xAt = (x: number, y: number) => VX + ((x - VX) * (y - VY)) / (BASE - VY);
  const rows = [BASE, 344, 356, 370, 386, 405, 426, 450, 478];
  for (let i = 0; i < rows.length - 1; i++) {
    for (let x = -460, j = 0; x < 1740; x += 44, j++) {
      const q: Pt[] = [
        [xAt(x, rows[i]), rows[i]],
        [xAt(x + 44, rows[i]), rows[i]],
        [xAt(x + 44, rows[i + 1]), rows[i + 1]],
        [xAt(x, rows[i + 1]), rows[i + 1]],
      ];
      s.push(path(poly(q), { fill: (i + j) % 2 ? '#f7efe2' : '#d84a3a' }));
    }
  }
  // Grout lines.
  for (const y of rows) s.push(path(`M0 ${y}H1280`, { stroke: '#8a2a24', sw: 0.8, opacity: 0.35 }));
  s.push(rect(0, BASE, 1280, 120, { fill: 'url(#kiFloorShade)' }));
  // A soft shine where the window light hits the tiles.
  s.push(glow('kiFloorSun', 760, 420, 260, '#fff6d0', 0.3, 40));
  return group(s, undefined, 'clip-path="url(#kiFloorClip)"');
}

// ---- the stairs ----------------------------------------------------------------------------

/** The stairs, side on against the wall: wooden steps under a red runner
 *  with brass rods, the stringer, panelling with a little cupboard door
 *  below. (The banister in front is a layer of its own.) */
function stairs(): string {
  const { x1, rise, run } = KI.stairs;
  const s: string[] = [];
  const steps = 12;
  const nose = (k: number): Pt => [x1 - run * (k - 1), BASE - rise * k];
  // The underside: panelling from the floor up to the stringer.
  const slope = rise / run;
  const under: Pt[] = [[x1, BASE], [x1 - 6, BASE - 26]];
  under.push([-10, BASE - 26 - (x1 - 6 + 10) * slope], [-10, BASE]);
  s.push(inked(poly(under), '#dcb070', 2.4));
  for (let x = 20; x < x1 - 10; x += 26) {
    const top = BASE - 30 - (x1 - x - 6) * slope;
    s.push(path(`M${x} ${BASE - 8}V${n1(top + 6)}`, { stroke: '#b98a4a', sw: 1.4 }));
  }
  // The under-stairs cupboard door, with a heart.
  s.push(inked(`M60 ${BASE - 2}V250h50V${BASE - 2}z`, '#e2b878', 2));
  s.push(rect(66, 258, 38, 70, { stroke: '#b98a4a', sw: 1.4 }, 2));
  s.push(path('M85 276q-6 -7 -10 -2q-3 5 10 13q13 -8 10 -13q-4 -5 -10 2z', { fill: '#7a4a2a', stroke: INK, sw: 1 }));
  s.push(circle(100, 296, 2.6, { fill: '#c8a040', stroke: INK, sw: 1 }));
  // The stringer.
  s.push(inked(poly([[x1 + 2, BASE], [-10, BASE - (x1 + 12) * slope], [-10, BASE - (x1 + 12) * slope - 28], [x1 + 2, BASE - 28]]), WOOD, 2.4));
  s.push(path(`M${x1} ${BASE - 24}L-10 ${n1(BASE - 24 - (x1 + 10) * slope)}`, { stroke: WOOD_LIGHT, sw: 2, opacity: 0.8 }));
  // The steps: sawtooth profile, each tread with a red runner and a brass rod.
  for (let k = 1; k <= steps; k++) {
    const [nx, ny] = nose(k);
    s.push(inked(`M${nx} ${ny + rise}V${ny}H${nx - run}V${ny + rise + 4}Z`, WOOD, 1.8));
    s.push(path(`M${nx + 1} ${ny - 1}H${nx - run}`, { stroke: WOOD_LIGHT, sw: 2 }));
    // The runner over the nose and down the riser.
    s.push(inked(`M${nx - run + 2} ${ny - 2}H${nx + 2}V${ny + rise - 2}H${nx - 3}V${ny + 3}H${nx - run + 2}Z`, RED, 1.4));
    s.push(path(`M${nx - 2} ${ny + 4}V${ny + rise - 3}`, { stroke: RED_SHADE, sw: 2 }));
    s.push(path(`M${nx - run + 3} ${ny}H${nx}`, { stroke: '#f06a50', sw: 1.4 }));
    s.push(path(`M${nx - 5} ${ny + rise - 2}h8`, { stroke: '#e8c050', sw: 2.4 }) + circle(nx + 3, ny + rise - 2, 1.4, { fill: '#f8e08a' }));
  }
  // Pictures up the stairs: the sea, a bus, an elephant (who drew that?).
  const frames: Array<[number, number, string]> = [[118, 190, 'sea'], [76, 150, 'bus'], [34, 110, 'ele']];
  for (const [fx, fy, what] of frames) {
    const inner: string[] = [inked('M-15 -12h30v24h-30z', '#c8964a', 1.6), rect(-12, -9, 24, 18, { fill: '#fdf6e4' })];
    if (what === 'sea') inner.push(rect(-12, -2, 24, 11, { fill: '#5aa8d8' }), circle(5, -4, 3, { fill: '#ffd34a' }), path('M-10 2q3 -2 6 0t6 0t6 0', { stroke: '#ffffff', sw: 1 }));
    if (what === 'bus') inner.push(rect(-9, -5, 18, 10, { fill: RED, stroke: INK, sw: 0.8 }, 2), rect(-7, -3, 4, 3, { fill: '#cfe8f4' }), rect(-1, -3, 4, 3, { fill: '#cfe8f4' }), circle(-5, 6, 1.6, { fill: INK }), circle(5, 6, 1.6, { fill: INK }));
    if (what === 'ele') inner.push(path('M-7 4q-2 -10 6 -10q8 0 7 8q4 0 4 4h-3q0 -3 -2 -2v4h-3v-3h-5v3h-3z', { fill: '#9aa3ad', stroke: INK, sw: 0.8 }), circle(1, -3, 0.9, { fill: INK }));
    s.push(group(inner, `translate(${fx} ${fy}) rotate(${what === 'bus' ? 3 : -3})`));
  }
  return s.join('');
}

/** The banister in front of the stairs: newel post, handrail, spindles. */
export function banister(): string {
  const { x1, rise, run } = KI.stairs;
  const slope = rise / run;
  const { x: px, top } = KI.newel;
  const s: string[] = [];
  const railAt = (x: number) => top + 4 - (px - x) * slope;
  const treadAt = (x: number) => {
    const k = Math.max(1, Math.ceil((x1 - x) / run));
    return BASE - rise * k;
  };
  // Spindles: one on every tread.
  for (let x = px - 12; x > -12; x -= run / 2 + 0.01) {
    const t = treadAt(x);
    const r = railAt(x);
    s.push(inked(`M${n1(x - 2)} ${n1(r)}V${t}h4V${n1(r)}z`, '#f4ead0', 1.2));
    s.push(path(`M${n1(x - 2.6)} ${n1(t - 6)}h5.2M${n1(x - 2.6)} ${n1(r + 5)}h5.2`, { stroke: INK, sw: 1 }));
  }
  // The handrail: dark polished wood.
  const a: Pt = [px, top + 2];
  const b: Pt = [-20, railAt(-20)];
  s.push(path(`M${a[0]} ${a[1]}L${n1(b[0])} ${n1(b[1])}`, { stroke: INK, sw: 10 }) + path(`M${a[0]} ${a[1]}L${n1(b[0])} ${n1(b[1])}`, { stroke: '#8a4a22', sw: 7 }));
  s.push(path(`M${a[0]} ${a[1] - 2}L${n1(b[0])} ${n1(b[1] - 2)}`, { stroke: '#c87a44', sw: 2 }));
  // The newel post with its ball.
  s.push(inked(`M${px - 8} ${BASE + 10}V${top + 14}h16V${BASE + 10}z`, '#8a4a22', 2.2));
  s.push(path(`M${px + 3} ${top + 16}V${BASE + 6}`, { stroke: '#c87a44', sw: 2.4 }));
  s.push(inked(`M${px - 10} ${top + 14}h20v-6h-20z`, '#7a3e1a', 1.8));
  s.push(inked(`M${px - 10} ${BASE + 4}h20v8h-20z`, '#7a3e1a', 1.8));
  s.push(circle(px, top, 9, { fill: '#8a4a22', stroke: INK, sw: 2 }) + circle(px - 3, top - 3, 3, { fill: '#d88a52', opacity: 0.8 }));
  return s.join('');
}

// ---- left: fridge, oven -----------------------------------------------------------------------

/** A tiny photo on the fridge (frame w×h, picture drawn by `inner`). */
function photo(x: number, y: number, w: number, h: number, rot: number, bg: string, inner: string[]): string {
  return group(
    [
      path(`M1 2h${w}v${h}h${-w}z`, { fill: '#000000', opacity: 0.2 }),
      inked(`M0 0h${w}v${h}h${-w}z`, '#fbf8f0', 1.2),
      rect(2, 2, w - 4, h - 7, { fill: bg }),
      group(inner, undefined, `clip-path="url(#kiPh${Math.round(x)})"`),
      `<clipPath id="kiPh${Math.round(x)}"><rect x="2" y="2" width="${w - 4}" height="${h - 7}"/></clipPath>`,
    ],
    `translate(${x} ${y}) rotate(${rot})`
  );
}

function magnet(x: number, y: number, kind: 'apple' | 'lemon' | 'pear' | 'cherry' | 'straw'): string {
  switch (kind) {
    case 'apple':
      return circle(x, y, 4, { fill: RED, stroke: INK, sw: 1 }) + path(`M${x} ${y - 4}l1 -3`, { stroke: '#5a3a1a', sw: 1 }) + ellipse(x + 2, y - 6, 2, 1, { fill: '#5aa83a' });
    case 'lemon':
      return ellipse(x, y, 5, 3.6, { fill: '#ffe04a', stroke: INK, sw: 1 });
    case 'pear':
      return path(`M${x} ${y - 5}q-2 3 -4 6q-1 4 4 4q5 0 4 -4q-2 -3 -4 -6z`, { fill: '#a8d04a', stroke: INK, sw: 1 });
    case 'cherry':
      return circle(x - 2, y + 2, 2.4, { fill: RED, stroke: INK, sw: 0.8 }) + circle(x + 3, y + 2, 2.4, { fill: RED, stroke: INK, sw: 0.8 }) + path(`M${x - 2} ${y}q2 -5 5 -5M${x + 3} ${y}l0 -5`, { stroke: '#3a7a2a', sw: 0.8 });
    default:
      return path(`M${x - 4} ${y - 2}q4 -3 8 0q0 6 -4 8q-4 -2 -4 -8z`, { fill: '#e8404a', stroke: INK, sw: 1 }) + path(`M${x - 3} ${y - 3}l3 -2l3 2`, { stroke: '#3a8a2a', sw: 1.2 });
  }
}

/** The family on the fridge door: Mum and her bus 30, Dad singing in a
 *  shower cap, Grandma on skates, Grandpa on a camel, baby Kit. */
function photos(): string {
  const s: string[] = [];
  // Mum, in her bus driver's cap, in front of a red bus with a big 30.
  s.push(
    photo(196, 246, 44, 34, -4, '#a8d8f0', [
      inked('M6 8h40v20h-40z', RED, 1),
      rect(8, 10, 8, 6, { fill: '#d8eef8' }),
      rect(18, 10, 8, 6, { fill: '#d8eef8' }),
      rect(28, 10, 8, 6, { fill: '#d8eef8' }),
      text(38, 17, '30', { size: 8, fill: '#ffe066', stroke: INK, sw: 1 }),
      circle(14, 27, 2.6, { fill: INK }),
      circle(34, 27, 2.6, { fill: INK }),
      path('M8 34q0 -10 6 -12h4q6 2 6 12z', { fill: '#2b3a67', stroke: INK, sw: 0.8 }),
      circle(16, 16, 4.6, { fill: SKIN, stroke: INK, sw: 0.8 }),
      path('M10.6 14.4q5.4 -6 10.8 0z', { fill: '#2b3a67', stroke: INK, sw: 0.8 }),
      path('M10 14.4h12', { stroke: '#ffd34a', sw: 1.2 }),
      path('M14 18q2 2 4 0', { stroke: INK, sw: 0.8 }),
    ])
  );
  // Dad with a shower cap and a microphone, singing.
  s.push(
    photo(246, 244, 28, 34, 5, '#bfe2f2', [
      circle(8, 8, 2, { stroke: '#ffffff', sw: 0.8 }),
      circle(22, 12, 1.6, { stroke: '#ffffff', sw: 0.8 }),
      path('M5 34q0 -9 9 -10q9 1 9 10z', { fill: '#f0f0f4', stroke: INK, sw: 0.8 }),
      circle(14, 15, 6, { fill: SKIN, stroke: INK, sw: 0.8 }),
      path('M7.6 13q0 -8 6.4 -8q6.4 0 6.4 8q-6.4 -2.4 -12.8 0z', { fill: '#f08ab8', stroke: INK, sw: 0.8 }),
      circle(10.4, 8, 0.9, { fill: '#ffffff' }) + circle(16, 7, 0.9, { fill: '#ffffff' }),
      ellipse(14, 18.4, 2.4, 2, { fill: '#7a2a2a', stroke: INK, sw: 0.6 }),
      path('M22 22l-3 -4', { stroke: INK, sw: 1.6 }) + circle(22.6, 22.4, 1.8, { fill: '#5a5a62', stroke: INK, sw: 0.6 }),
      text(23, 9, '♪', { size: 7, fill: INK, weight: 700 }),
    ])
  );
  // Grandma on skates, arms out.
  s.push(
    photo(198, 284, 28, 34, 3, '#c8ecb0', [
      path('M3 22h22', { stroke: '#8ac070', sw: 6 }),
      path('M8 12l-5 -3M20 12l5 -3', { stroke: '#f28bb8', sw: 2.2 }),
      path('M9 11h10l1 9h-12z', { fill: '#f28bb8', stroke: INK, sw: 0.8 }),
      path('M11 20l-2 5M17 20l2 5', { stroke: '#f28bb8', sw: 2.4 }),
      path('M6 26h6M16 26h6', { stroke: '#f08a2c', sw: 2 }),
      circle(7, 28, 1, { fill: INK }) + circle(11, 28, 1, { fill: INK }) + circle(17, 28, 1, { fill: INK }) + circle(21, 28, 1, { fill: INK }),
      circle(14, 7, 3.8, { fill: SKIN, stroke: INK, sw: 0.8 }),
      circle(14, 2.4, 3, { fill: '#f2f2f2', stroke: INK, sw: 0.8 }),
      // her red glasses, pushed up on the bun
      circle(12.5, 3.2, 1.3, { stroke: '#e2302a', sw: 0.8 }) + circle(15.5, 3.2, 1.3, { stroke: '#e2302a', sw: 0.8 }),
      path('M1 14h4M0 18h4', { stroke: '#ffffff', sw: 0.8 }),
    ])
  );
  // Grandpa in a sun hat on a camel.
  s.push(
    photo(228, 288, 34, 28, -3, '#ffe2a0', [
      circle(28, 6, 3.4, { fill: '#ffb030' }),
      path('M2 22q6 -2 30 0v6h-30z', { fill: '#f0c070' }),
      path('M6 20q0 -8 5 -8q3 -6 6 0q3 -6 6 0q4 0 4 6l4 -6l2 1l-3 9h-2v6h-2v-5h-14v5h-2z', { fill: '#c8904a', stroke: INK, sw: 0.7 }),
      path('M15 8h4l1 4h-6z', { fill: '#3a8ad8', stroke: INK, sw: 0.6 }),
      circle(17, 6, 2.4, { fill: SKIN, stroke: INK, sw: 0.6 }),
      path('M13 5h8M15 5q2 -4 4 0', { fill: '#f4e2a0', stroke: INK, sw: 0.7 }),
    ])
  );
  // Baby Kit: one orange curl.
  s.push(
    photo(262, 282, 22, 28, 6, '#ffc8d8', [
      circle(11, 13, 7, { fill: SKIN, stroke: INK, sw: 0.8 }),
      path('M9 6q2 -5 5 -2q-3 0 -2 3', { fill: '#f08a2c', stroke: '#c45f14', sw: 0.8 }),
      circle(8.6, 12, 0.9, { fill: INK }) + circle(13.4, 12, 0.9, { fill: INK }),
      path('M8.4 15.4q2.6 2.6 5.2 0', { stroke: INK, sw: 0.8 }),
      circle(6.6, 14.6, 1.4, { fill: '#f28bb8', opacity: 0.6 }) + circle(15.4, 14.6, 1.4, { fill: '#f28bb8', opacity: 0.6 }),
    ])
  );
  s.push(magnet(214, 247, 'apple'), magnet(260, 245, 'lemon'), magnet(202, 286, 'cherry'), magnet(246, 290, 'pear'), magnet(272, 284, 'straw'));
  return s.join('');
}

/** The tall cream fridge: rounded top, chrome handles, Kit's drawing and a
 *  shopping list on the freezer door, the photos below; an elephant biscuit
 *  jar and a plant on top. */
function fridge(): string {
  const { x, y, w } = KI.fridge;
  const s: string[] = [];
  s.push(ellipse(x + w / 2, BASE + 3, w / 2 + 6, 5, { fill: '#5a2020', opacity: 0.3 }));
  s.push(inked(`M${x} ${BASE + 1}V${y + 18}Q${x} ${y} ${x + 18} ${y}H${x + w - 18}Q${x + w} ${y} ${x + w} ${y + 18}V${BASE + 1}Z`, CREAM, 3));
  // Cel shade down the right, a highlight down the left.
  s.push(path(`M${x + w - 14} ${y + 6}Q${x + w - 3} ${y + 8} ${x + w - 3} ${y + 20}V${BASE - 2}H${x + w - 14}Z`, { fill: CREAM_SHADE, opacity: 0.8 }));
  s.push(path(`M${x + 8} ${y + 22}V${BASE - 10}`, { stroke: '#fffbef', sw: 4, opacity: 0.8 }));
  // The seam between freezer and fridge door; the doors' edges.
  s.push(path(`M${x + 3} 240H${x + w - 3}`, { stroke: INK, sw: 2.4 }));
  s.push(path(`M${x + 4} 244H${x + w - 4}`, { stroke: '#fffbef', sw: 1.6, opacity: 0.8 }));
  // Chrome handles (hinges on the left).
  for (const [hy, hh] of [[204, 26], [252, 44]] as Pt[]) {
    s.push(inked(`M${x + w - 12} ${hy}h6v${hh}h-6z`, CHROME, 1.6));
    s.push(path(`M${x + w - 10} ${hy + 3}v${hh - 6}`, { stroke: '#ffffff', sw: 1.4 }));
  }
  s.push(rect(x + 2, BASE - 7, w - 4, 6, { fill: '#6a5a50', stroke: INK, sw: 1.2 }));
  for (let gx = x + 8; gx < x + w - 8; gx += 6) s.push(line([gx, BASE - 6], [gx, BASE - 2], '#3a2a2a', 1));
  // The badge.
  s.push(group([rect(-14, -4, 28, 8, { fill: CHROME, stroke: INK, sw: 1 }, 3), text(0, 2.6, 'FROSTY', { size: 5.6, fill: '#4a5a8a' })], `translate(${x + 30} 232)`));
  // Kit's crayon elephant ("I LOVE ELEPHANTS") and the shopping list.
  s.push(
    group(
      [
        inked('M0 0h40v32h-40z', '#ffffff', 1.2),
        path('M8 22q-2 -12 10 -12q12 0 12 10q6 0 6 6h-4q0 -4 -3 -3v5h-4v-4h-8v4h-4z', { fill: '#9ad0f0', stroke: '#3a6ab8', sw: 1.2 }),
        path('M30 20q4 4 2 8', { stroke: '#3a6ab8', sw: 1.4 }),
        circle(24, 14, 1.2, { fill: INK }),
        path('M4 6l2 -2l2 2l2 -2', { stroke: '#e8404a', sw: 1 }),
        text(20, 8, 'I ♥ ELEPHANTS', { size: 4.6, fill: '#e8404a', family: HAND, weight: 700 }),
      ],
      `translate(${x + 14} 198) rotate(-5)`
    )
  );
  s.push(magnet(x + 34, 197, 'apple'));
  s.push(
    group(
      [inked('M0 0h22v28h-22z', '#fff8c8', 1), text(11, 6, 'MILK', { size: 4.4, fill: '#3a3a8a', family: HAND, weight: 700 }), text(11, 12, 'TEA', { size: 4.4, fill: '#3a3a8a', family: HAND, weight: 700 }), text(11, 18, 'EGGS', { size: 4.4, fill: '#3a3a8a', family: HAND, weight: 700 }), path('M4 22h14', { stroke: '#3a3a8a', sw: 0.8 })],
      `translate(${x + 62} 202) rotate(4)`
    )
  );
  s.push(magnet(x + 73, 203, 'lemon'));
  s.push(photos());
  // On top: an elephant biscuit jar (of course) and a trailing plant.
  const tx = x + 28;
  // Big flappy ears, pink inside, behind the jar's head.
  s.push(inked(`M${tx - 12} ${y - 22}q-16 -6 -18 6q0 12 12 14z`, '#9aa3ad', 1.8) + path(`M${tx - 13} ${y - 18}q-10 -2 -10 6q1 5 6 7`, { fill: '#f4a6b8' }));
  s.push(inked(`M${tx + 12} ${y - 22}q16 -6 18 6q0 12 -12 14z`, '#9aa3ad', 1.8) + path(`M${tx + 13} ${y - 18}q10 -2 10 6q-1 5 -6 7`, { fill: '#f4a6b8' }));
  s.push(inked(`M${tx - 16} ${y}q-2 -22 16 -24q18 2 16 24z`, '#9aa3ad', 2));
  s.push(path(`M${tx + 10} ${y - 18}q4 8 2 16`, { stroke: '#7a838d', sw: 3, opacity: 0.6 }));
  // The lid's knob, the eyes, and the trunk curling up at the front.
  s.push(inked(`M${tx - 8} ${y - 24}h16v-4h-16z`, '#c8ccd4', 1.2));
  s.push(circle(tx - 6, y - 15, 1.8, { fill: INK }) + circle(tx + 6, y - 15, 1.8, { fill: INK }));
  const trunk = `M${tx} ${y - 12}q-1 9 3 11q5 2 7 -4`;
  s.push(path(trunk, { stroke: INK, sw: 6.4 }) + path(trunk, { stroke: '#9aa3ad', sw: 3.4 }));
  s.push(path(`M${tx - 10} ${y - 3}q4 2 8 1`, { stroke: '#6f7882', sw: 1.2 }));
  s.push(circle(tx - 10, y - 10, 2.2, { fill: '#f4a6b8', opacity: 0.7 }) + circle(tx + 10, y - 10, 2.2, { fill: '#f4a6b8', opacity: 0.7 }));
  const px = x + 82;
  s.push(inked(`M${px - 10} ${y}l2 -14h16l2 14z`, '#d8703a', 1.6));
  for (const [dx, dy, ex] of [[-6, -14, -20], [0, -16, 2], [6, -14, 22], [-2, -14, -12], [4, -15, 14]] as Array<[number, number, number]>) {
    s.push(path(`M${px + dx} ${y + dy}q${ex / 2} -14 ${ex} -6`, { stroke: '#3a8a3a', sw: 3 }) + path(`M${px + dx} ${y + dy}q${ex / 2} -14 ${ex} -6`, { stroke: '#6ac05a', sw: 1.4 }));
  }
  s.push(path(`M${px + 6} ${y - 6}q14 20 8 46`, { stroke: '#3a8a3a', sw: 2.4 }) + path(`M${px + 14} ${y + 30}l6 2M${px + 12} ${y + 18}l-5 3`, { stroke: '#6ac05a', sw: 2 }));
  return s.join('');
}

/** The old oven, black and cream, pulled away from the wall; a kettle on
 *  it, the slit behind its right end, the shelf and the utensils above. */
function oven(): string {
  const { x, x1, front } = KI.oven;
  const w = x1 - x;
  const s: string[] = [];
  // The slit: dark, a shadow on the floor.
  s.push(defs(linear('kiSlit', 0, 250, 0, BASE, [[0, '#3a2a30'], [1, '#100a12']])));
  s.push(rect(KI.slit.x - 4, 262, KI.slit.x1 - KI.slit.x + 4, BASE - 262 + 2, { fill: 'url(#kiSlit)' }));
  s.push(ellipse(x + w / 2 + 6, front + 2, w / 2 + 14, 5, { fill: '#5a2020', opacity: 0.32 }));
  s.push(path(`M${KI.slit.x} ${BASE}L${KI.slit.x1} ${BASE}L${KI.slit.x1 - 6} ${front - 2}H${KI.slit.x}Z`, { fill: '#1e1218', opacity: 0.5 }));
  s.push(ovenBody());
  return s.join('');
}

/** The oven's front right corner, cut out as an occluder: Peanut and Kit
 *  standing at the slit are behind the oven's front. */
export function ovenSlice(): string {
  const { x1, front } = KI.oven;
  return defs(`<clipPath id="kiOvenSlice"><path d="M${x1 - 18} 262H${x1 + 8}V${front + 4}H${x1 - 18}Z"/></clipPath>`) + group(ovenBody(), undefined, 'clip-path="url(#kiOvenSlice)"');
}

function ovenBody(): string {
  const { x, x1, front } = KI.oven;
  const w = x1 - x;
  const s: string[] = [];
  // Its right side, seen because it stands forward.
  s.push(inked(`M${x1} 270L${x1 + 7} 262V${BASE + 2}L${x1} ${front}Z`, CREAM_SHADE, 2));
  // The back panel with knobs.
  s.push(inked(`M${x + 2} 270V244Q${x + 2} 238 ${x + 8} 238H${x1 - 8}Q${x1 - 2} 238 ${x1 - 2} 244V270Z`, CREAM, 2.4));
  s.push(rect(x + 8, 246, w - 16, 16, { fill: '#2a2430', stroke: INK, sw: 1.4 }, 3));
  for (const kx of [x + 22, x + 44, x + 96, x + 118]) {
    s.push(circle(kx, 254, 5.4, { fill: CREAM, stroke: INK, sw: 1.4 }) + line([kx, 249.6], [kx, 252.6], INK, 1.6));
  }
  s.push(circle(x + 70, 254, 6.4, { fill: '#f8f2e0', stroke: INK, sw: 1.4 }));
  s.push(line([x + 70, 254], [x + 70, 249.6], INK, 1.2) + line([x + 70, 254], [x + 73, 254], INK, 1.2));
  // The cooktop: black enamel, two burners, a chrome edge.
  s.push(inked(`M${x - 2} 270H${x1 + 2}L${x1 + 4} 282H${x - 4}Z`, '#2a2430', 2.2));
  s.push(ellipse(x + 40, 275, 20, 3.4, { stroke: '#6a6070', sw: 1.6 }) + ellipse(x + 100, 275, 20, 3.4, { stroke: '#6a6070', sw: 1.6 }));
  s.push(path(`M${x - 4} 282H${x1 + 4}`, { stroke: CHROME, sw: 3 }));
  // The body: cream, a black door with a window and a chrome handle.
  s.push(inked(`M${x - 2} 282H${x1 + 2}V${front - 6}H${x - 2}Z`, CREAM, 2.6));
  s.push(path(`M${x1 - 10} 288V${front - 10}`, { stroke: CREAM_SHADE, sw: 8, opacity: 0.7 }));
  s.push(inked(`M${x + 10} 292H${x1 - 10}V${front - 14}H${x + 10}Z`, '#26202c', 2.2));
  s.push(rect(x + 22, 306, w - 44, 24, { fill: '#3a3440', stroke: '#6a6070', sw: 1.4 }, 3));
  s.push(path(`M${x + 28} 326l12 -16M${x + 44} 326l8 -12`, { stroke: '#ffffff', sw: 2, opacity: 0.25 }));
  s.push(path(`M${x + 18} 297H${x1 - 18}`, { stroke: INK, sw: 6 }) + path(`M${x + 18} 297H${x1 - 18}`, { stroke: CHROME, sw: 3.6 }) + path(`M${x + 20} 296H${x1 - 20}`, { stroke: '#ffffff', sw: 1, opacity: 0.8 }));
  s.push(text(x + w / 2, front - 18, 'ROYAL', { size: 6.6, fill: '#e8c060', spacing: 1 }));
  s.push(inked(`M${x - 2} ${front - 6}H${x1 + 2}V${front}H${x - 2}Z`, '#1e1824', 1.8));
  for (const fx of [x + 6, x1 - 12]) s.push(inked(`M${fx} ${front}h6v3h-6z`, '#1e1824', 1));
  // A red kettle on the back burner.
  const kx = x + 104;
  s.push(inked(`M${kx - 18} 272q-2 -16 18 -18q20 2 18 18z`, RED, 2));
  s.push(path(`M${kx - 12} 268q2 -8 8 -10`, { stroke: '#ff8a7a', sw: 2, opacity: 0.8 }));
  s.push(inked(`M${kx + 14} 262l14 -10l2 3l-12 10z`, RED_SHADE, 1.4));
  s.push(path(`M${kx - 12} 252q12 -14 24 0`, { stroke: INK, sw: 4.4 }) + path(`M${kx - 12} 252q12 -14 24 0`, { stroke: '#2a2430', sw: 2.4 }));
  s.push(circle(kx, 253, 3, { fill: '#2a2430', stroke: INK, sw: 1 }));
  // The shelf above: tea, sugar, a cookbook, a cactus.
  s.push(inked(`M${x + 2} 166h${w - 4}v6h${-w + 4}z`, WOOD, 1.8));
  for (const bx of [x + 14, x1 - 18]) s.push(inked(`M${bx} 172h4l-4 12z`, WOOD_SHADE, 1.2));
  const jar = (jx: number, label: string, col: string) =>
    inked(`M${jx - 11} 166v-22q0 -3 3 -3h16q3 0 3 3v22z`, '#f4f4f0', 1.6) +
    inked(`M${jx - 9} 141v-5h18v5z`, col, 1.2) +
    rect(jx - 10, 150, 20, 9, { fill: col, stroke: INK, sw: 0.8 }) +
    text(jx, 157, label, { size: 5.4, fill: '#ffffff' });
  s.push(jar(x + 22, 'TEA', '#3a8a5a'), jar(x + 48, 'SUGAR', '#3a6ab8'));
  s.push(inked(`M${x + 66} 166v-26h8v26z`, '#e8404a', 1.4) + inked(`M${x + 74} 166v-30h9v30z`, '#3a8ad8', 1.4) + inked(`M${x + 83} 166l4 -24l7 1l-4 23z`, '#f2c230', 1.4));
  s.push(inked(`M${x + 106} 166l2 -10h14l2 10z`, '#d8703a', 1.4) + inked(`M${x + 110} 156q-2 -16 5 -18q7 2 5 18z`, '#5aa84a', 1.4));
  // The utensil rail: ladle, whisk, spatula, a little pan.
  s.push(path(`M${x + 8} 200H${x1 - 8}`, { stroke: INK, sw: 4 }) + path(`M${x + 8} 200H${x1 - 8}`, { stroke: CHROME, sw: 2 }));
  const hook = (hx: number) => path(`M${hx} 200v4q0 3 -3 3`, { stroke: INK, sw: 1.2 });
  s.push(hook(x + 24) + path(`M${x + 21} 207v18`, { stroke: INK, sw: 3 }) + path(`M${x + 21} 207v18`, { stroke: CHROME, sw: 1.4 }) + inked(`M${x + 14} 225q7 10 14 0z`, CHROME, 1.4));
  s.push(hook(x + 50) + path(`M${x + 47} 207v8`, { stroke: INK, sw: 2.4 }) + inked(`M${x + 47} 214q-8 10 0 20q8 -10 0 -20z`, '#f4f4f8', 1.2) + path(`M${x + 47} 216v16M${x + 43} 220q4 12 4 12q4 -12 4 -12`, { stroke: '#9aa2b0', sw: 0.8 }));
  s.push(hook(x + 74) + path(`M${x + 71} 207v14`, { stroke: INK, sw: 3 }) + path(`M${x + 71} 207v14`, { stroke: WOOD, sw: 1.6 }) + inked(`M${x + 65} 221h12v12h-12z`, '#2a2430', 1.2));
  s.push(hook(x + 104) + path(`M${x + 101} 207l0 10`, { stroke: INK, sw: 3 }) + inked(`M${x + 88} 217h26q0 14 -13 14q-13 0 -13 -14z`, '#c87a3a', 1.6) + path(`M${x + 92} 221q9 6 18 0`, { stroke: '#e8a060', sw: 1.4 }));
  return s.join('');
}

/** The wall calendar over the oven: today is circled. */
function calendar(): string {
  return group(
    [
      path('M1 2h56v66h-56z', { fill: '#000000', opacity: 0.18 }),
      inked('M0 0h56v66h-56z', '#fbf8f0', 1.6),
      rect(0, 0, 56, 26, { fill: '#5aa8d8', stroke: INK, sw: 1.2 }),
      path('M6 22q8 -14 14 -6q6 -10 12 -2q6 -8 14 2q4 -2 6 4h-46z', { fill: '#3a8a4a' }),
      circle(44, 8, 4, { fill: '#ffd34a' }),
      text(28, 35, 'MONDAY', { size: 7, fill: RED }),
      ...[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => rect(4 + c * 7, 39 + r * 6.4, 5.4, 4.6, { fill: '#e8e0d0' }))),
      ellipse(11, 41.4, 6, 4.4, { stroke: RED, sw: 1.4 }),
      text(30, 64, 'MY TALK!', { size: 5, fill: RED, family: HAND, weight: 700 }),
      circle(28, -2, 2, { fill: '#5a5a62', stroke: INK, sw: 0.8 }),
    ],
    'translate(340 72) rotate(2)'
  );
}

/** Chapter 3: the same calendar page on Saturday, drawn over the backdrop's
 *  (Monday to Friday crossed off, Saturday circled, the talk ticked off).
 *  Room coordinates; it covers the page in `CALENDAR_BOX`. */
export const CALENDAR_BOX = { x: 330, y: 64, w: 74, h: 84 };
export function calendarSaturday(): string {
  const cell = (c: number, r: number) => ({ x: 4 + c * 7, y: 39 + r * 6.4 });
  const crosses = [1, 2, 3, 4, 5].map((c) => {
    const { x, y } = cell(c, 0);
    return path(`M${n1(x)} ${n1(y)}l5.4 4.6M${n1(x + 5.4)} ${n1(y)}l-5.4 4.6`, { stroke: RED, sw: 0.9 });
  });
  const sat = cell(6, 0);
  return group(
    [
      inked('M0 0h56v66h-56z', '#fbf8f0', 1.6),
      rect(0, 0, 56, 26, { fill: '#5aa8d8', stroke: INK, sw: 1.2 }),
      path('M6 22q8 -14 14 -6q6 -10 12 -2q6 -8 14 2q4 -2 6 4h-46z', { fill: '#3a8a4a' }),
      circle(44, 8, 4, { fill: '#ffd34a' }),
      text(28, 35, 'SATURDAY', { size: 6.4, fill: RED }),
      ...[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => rect(4 + c * 7, 39 + r * 6.4, 5.4, 4.6, { fill: '#e8e0d0' }))),
      ...crosses,
      ellipse(sat.x + 2.7, sat.y + 2.3, 5.2, 4.2, { stroke: RED, sw: 1.4 }),
      text(27, 64, 'MY TALK!', { size: 5, fill: RED, family: HAND, weight: 700 }),
      path('M42 60.4l1.8 2.4l4 -5.2', { stroke: '#2f8a3a', sw: 1.6 }),
      circle(28, -2, 2, { fill: '#5a5a62', stroke: INK, sw: 0.8 }),
    ],
    'translate(340 72) rotate(2)'
  );
}

// ---- the middle: counter, cupboard, pipe, window -----------------------------------------------

/** The mint counter and its worktop; what stands on it (but not the fish). */
function counter(): string {
  const { x0, x1, top } = KI.counter;
  const s: string[] = [];
  s.push(inked(`M${x0} ${top + 8}H${x1}V${BASE}H${x0}Z`, MINT, 2.6));
  // Drawers, doors, knobs, cel shade.
  for (let k = 0; k < 3; k++) {
    const dx = x0 + 4 + k * 58;
    s.push(inked(`M${dx} ${top + 12}h54v12h-54z`, MINT_LIGHT, 1.4) + inked(`M${dx + 21} ${top + 16}h12v3h-12z`, '#e8c050', 1));
  }
  for (const [dx, dw] of [[x0 + 4, 84], [x0 + 92, 82]] as Pt[]) {
    s.push(inked(`M${dx} ${top + 28}h${dw}v${BASE - top - 36}h${-dw}z`, MINT, 1.6));
    s.push(rect(dx + 6, top + 34, dw - 12, BASE - top - 48, { stroke: MINT_SHADE, sw: 1.6 }, 2));
    s.push(circle(dk(dx, dw), top + 40, 2.8, { fill: '#e8c050', stroke: INK, sw: 1 }));
  }
  s.push(path(`M${x1 - 8} ${top + 12}V${BASE - 6}`, { stroke: MINT_SHADE, sw: 6, opacity: 0.5 }));
  s.push(rect(x0, BASE - 6, x1 - x0, 6, { fill: MINT_SHADE, stroke: INK, sw: 1.4 }));
  // The worktop.
  s.push(inked(`M${x0 - 4} ${top}H${x1 + 4}V${top + 9}H${x0 - 4}Z`, WOOD, 2.4));
  s.push(path(`M${x0 - 2} ${top + 2}H${x1 + 2}`, { stroke: WOOD_LIGHT, sw: 2 }));
  // The doily under the fishbowl.
  s.push(ellipse(KI.bowl.x, top, 34, 4, { fill: '#fbf8f0', stroke: INK, sw: 1.2 }));
  for (let a = 0; a < 12; a++) s.push(circle(KI.bowl.x + Math.cos((a / 12) * Math.PI * 2) * 30, top + Math.sin((a / 12) * Math.PI * 2) * 3.4, 1.4, { fill: '#e8e0d0' }));
  // A jar of wooden spoons.
  const jx = 552;
  s.push(inked(`M${jx - 9} ${top}v-20h18v20z`, '#5a9ad8', 1.6));
  for (const [dx, h] of [[-5, 34], [0, 40], [5, 30]] as Pt[]) s.push(path(`M${jx + dx} ${top - 18}l${dx / 2} ${-h + 18}`, { stroke: INK, sw: 3 }) + path(`M${jx + dx} ${top - 18}l${dx / 2} ${-h + 18}`, { stroke: WOOD_LIGHT, sw: 1.6 }));
  s.push(ellipse(jx - 1, top - 40, 4, 6, { fill: WOOD_LIGHT, stroke: INK, sw: 1.2 }));
  // The teapot (red, white spots), on a mat.
  const { x: tx, y: ty } = KI.teapot;
  s.push(ellipse(tx, top, 24, 3, { fill: '#e8404a', opacity: 0.6 }));
  s.push(path(`M${tx + 16} ${ty - 6}q14 -2 12 10q-2 8 -12 6`, { stroke: INK, sw: 5 }) + path(`M${tx + 16} ${ty - 6}q14 -2 12 10q-2 8 -12 6`, { stroke: RED, sw: 2.6 }));
  s.push(inked(`M${tx - 18} ${ty - 2}q-10 -6 -14 -16l4 -2q6 8 14 10z`, RED, 1.6));
  s.push(inked(`M${tx - 20} ${top}q-6 -22 20 -26q26 4 20 26z`, RED, 2.2));
  s.push(path(`M${tx - 12} ${ty - 12}q6 -6 14 -6`, { stroke: '#ff8a7a', sw: 2.4, opacity: 0.9 }));
  for (const [sx, sy] of [[-10, -4], [2, -10], [10, 2], [-2, 6], [12, -8]] as Pt[]) s.push(circle(tx + sx, ty + sy, 1.8, { fill: '#fbf2e8' }));
  s.push(inked(`M${tx - 10} ${ty - 22}q10 -6 20 0z`, RED_SHADE, 1.4) + circle(tx, ty - 26, 2.8, { fill: RED, stroke: INK, sw: 1 }));
  // A bowl of apples and oranges at the end.
  const fx = 622;
  s.push(circle(fx - 8, top - 10, 6, { fill: '#f0902a', stroke: INK, sw: 1.2 }) + circle(fx + 4, top - 12, 6, { fill: RED, stroke: INK, sw: 1.2 }) + circle(fx - 2, top - 18, 5.4, { fill: '#8ac83a', stroke: INK, sw: 1.2 }));
  s.push(path(`M${fx + 4} ${top - 18}l1 -4`, { stroke: '#5a3a1a', sw: 1.2 }) + circle(fx + 2, top - 14, 1.4, { fill: '#ffffff', opacity: 0.6 }));
  s.push(inked(`M${fx - 18} ${top - 8}q18 14 36 0z`, '#f4f0e4', 1.6) + path(`M${fx - 14} ${top - 5}q14 8 28 0`, { stroke: '#3a8ad8', sw: 1.2 }));
  return s.join('');
}

/** A door's knob position (right of the middle of the left door, left of the right one). */
function dk(dx: number, dw: number): number {
  return dx < KI.counter.x0 + 50 ? dx + dw - 10 : dx + 10;
}

/** The fishbowl's water, pebbles and plant (the fish and the glass's shine
 *  are layers on top). */
function bowlWater(): string {
  const { x, y, r } = KI.bowl;
  const s: string[] = [];
  s.push(defs(radial('kiWater', x - 6, y - 6, r + 4, [[0, '#d8f4ff'], [0.7, '#8ad0ec'], [1, '#5aaed4']])));
  s.push(path(`M${x - r + 3} ${y - 8}A${r} ${r} 0 1 0 ${x + r - 3} ${y - 8}Z`, { fill: 'url(#kiWater)' }));
  s.push(ellipse(x, y - 8, r - 3, 3, { fill: '#c8f0ff', stroke: '#5aaed4', sw: 1 }));
  const rr = rng(13);
  for (let k = 0; k < 16; k++) s.push(circle(x - 16 + rr() * 32, y + r - 6 - rr() * 4, 2 + rr() * 1.6, { fill: ['#e8a05a', '#d8d0c0', '#5a9ad8', '#e85a7a'][k % 4], stroke: INK, sw: 0.5 }));
  s.push(path(`M${x + 10} ${y + r - 8}q-6 -14 2 -26M${x + 12} ${y + r - 8}q8 -10 2 -22`, { stroke: '#3a9a4a', sw: 2.4 }));
  s.push(path(`M${x - r} ${y - 8}A${r} ${r} 0 1 0 ${x + r} ${y - 8}`, { stroke: INK, sw: 2.4 }));
  return s.join('');
}

/** The fishbowl's glass over the fish: rim, shine, a bubble. */
export function bowlGlass(): string {
  const { x, y, r } = KI.bowl;
  return [
    path(`M${x - r} ${y - 8}A${r} ${r} 0 1 0 ${x + r} ${y - 8}`, { stroke: INK, sw: 2.6 }),
    ellipse(x, y - 8, r, 4.4, { stroke: INK, sw: 2, fill: '#e8f8ff', opacity: 0.35 }),
    path(`M${x - r + 7} ${y - 2}q-2 16 8 24`, { stroke: '#ffffff', sw: 3.4, opacity: 0.7 }),
    path(`M${x + r - 9} ${y + 2}q2 6 -1 10`, { stroke: '#ffffff', sw: 2, opacity: 0.5 }),
  ].join('');
}

/** Bubbles, the goldfish: two frames of a tail flap (frame 40×28, facing right). */
function goldfish(f: number): string {
  const tail = f ? 'M10 14L1 6L3 14L1 22Z' : 'M10 14L2 9L4 14L2 19Z';
  return [
    inked(tail, '#f08a2c', 1.4),
    inked('M9 14q4 -9 14 -9q10 0 13 9q-3 9 -13 9q-10 0 -14 -9z', '#ff9a2a', 1.6),
    path('M16 8q6 -6 10 -2', { fill: '#f2701a', stroke: INK, sw: 1.2 }),
    path('M18 21q4 4 8 2', { fill: '#f2701a', stroke: INK, sw: 1 }),
    path('M14 11q6 -4 12 -3', { stroke: '#ffd08a', sw: 1.6 }),
    circle(29, 12, 2.8, { fill: '#ffffff', stroke: INK, sw: 1 }),
    circle(29.8, 12, 1.4, { fill: INK }),
    path('M34 16q1.4 1 0 2', { stroke: INK, sw: 1 }),
    f ? circle(38, 8, 1.6, { stroke: '#ffffff', sw: 0.8 }) : '',
  ].join('');
}

export const FISH = { w: 40, h: 28 };
export const FISH_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `kitchen-bubbles-${f}`, width: FISH.w, height: FISH.h, svg: goldfish(f) }));

/** The plate cupboard over the counter: mint, glass doors, white plates. */
function plateCupboard(): string {
  const { x, y, w, h } = KI.cupboard;
  const s: string[] = [];
  s.push(path(`M${x + 4} ${y + 6}h${w}v${h}h${-w}z`, { fill: '#7a5a1a', opacity: 0.2 }));
  s.push(inked(`M${x} ${y}h${w}v${h}h${-w}z`, MINT, 2.6));
  s.push(inked(`M${x - 6} ${y - 8}h${w + 12}v9h${-w - 12}z`, MINT_LIGHT, 2));
  s.push(inked(`M${x - 3} ${y + h - 2}h${w + 6}v6h${-w - 6}z`, MINT_SHADE, 1.6));
  const doorW = (w - 12) / 2;
  for (const dx of [x + 4, x + 8 + doorW]) {
    s.push(inked(`M${dx} ${y + 5}h${doorW}v${h - 10}h${-doorW}z`, MINT, 1.8));
    // The glass, the shelves and plates behind it.
    const gx = dx + 6;
    const gw = doorW - 12;
    const gy = y + 11;
    const gh = h - 22;
    s.push(rect(gx, gy, gw, gh, { fill: '#e4f2ec', stroke: INK, sw: 1.4 }));
    s.push(path(`M${gx} ${gy + 38}h${gw}M${gx} ${gy + gh - 2}h${gw}`, { stroke: '#b8d0c8', sw: 2 }));
    for (let px = gx + 5; px < gx + gw - 4; px += 6) s.push(ellipse(px, gy + 24, 2.4, 13, { fill: '#ffffff', stroke: '#8a9ca8', sw: 1 }));
    for (let k = 0; k < 4; k++) s.push(ellipse(gx + gw / 2 - 10, gy + 76 - k * 3.4, 12, 2.6, { fill: '#ffffff', stroke: '#8a9ca8', sw: 0.9 }));
    s.push(inked(`M${gx + gw - 22} ${gy + 76}v-12h12v12z`, dx === x + 4 ? '#3a8ad8' : '#e8404a', 1) + path(`M${gx + gw - 10} ${gy + 67}q4 0 4 4t-4 4`, { stroke: INK, sw: 1 }));
    s.push(path(`M${gx + 4} ${gy + gh - 8}l${gw - 14} ${-gh + 16}M${gx + 14} ${gy + gh - 4}l${gw - 18} ${-gh + 20}`, { stroke: '#ffffff', sw: 3, opacity: 0.55 }));
    s.push(circle(dx === x + 4 ? dx + doorW - 4 : dx + 4, y + h / 2 + 6, 2.6, { fill: '#e8c050', stroke: INK, sw: 1 }));
  }
  // On top: a striped jug with daisies, a little pot.
  const jx = x + 34;
  s.push(inked(`M${jx - 10} ${y - 8}q-4 -18 2 -24h16q6 6 2 24z`, '#fbf8f0', 1.6));
  for (const sy of [y - 26, y - 18]) s.push(path(`M${jx - 11} ${sy}h22`, { stroke: '#3a6ab8', sw: 2 }));
  for (const [dx, dy] of [[-8, -46], [0, -52], [8, -44]] as Pt[]) {
    s.push(path(`M${jx} ${y - 32}L${jx + dx} ${y + dy + 4}`, { stroke: '#3a8a3a', sw: 1.4 }));
    s.push(circle(jx + dx, y + dy, 5, { fill: '#ffffff', stroke: INK, sw: 1 }) + circle(jx + dx, y + dy, 2, { fill: '#ffd34a' }));
  }
  s.push(inked(`M${x + 120} ${y - 8}l2 -12h18l2 12z`, '#3a8ad8', 1.4) + path(`M${x + 124} ${y - 14}h14`, { stroke: '#ffffff', sw: 1.4 }));
  return s.join('');
}

/** The cups on their hooks under the cupboard (they rattle when Dad sings). */
export function cups(): string {
  const { x, y, h } = KI.cupboard;
  const yb = y + h + 4;
  const s: string[] = [path(`M${x + 8} ${yb}h146`, { stroke: INK, sw: 3 }) + path(`M${x + 8} ${yb}h146`, { stroke: WOOD, sw: 1.6 })];
  const cols = ['#e8404a', '#3a8ad8', '#ffd34a', '#5aa86a', '#f28bb8'];
  cols.forEach((col, k) => {
    const cx = x + 22 + k * 30;
    s.push(path(`M${cx} ${yb}v4`, { stroke: INK, sw: 1.4 }));
    s.push(inked(`M${cx - 8} ${yb + 6}h16l-2 16h-12z`, col, 1.6));
    s.push(path(`M${cx + 7} ${yb + 9}q6 0 5 5t-6 4`, { stroke: INK, sw: 1.6 }));
    s.push(path(`M${cx - 5} ${yb + 9}v9`, { stroke: '#ffffff', sw: 1.6, opacity: 0.55 }));
  });
  return s.join('');
}

/** Dad's pipe: from the floor up into the ceiling, brackets, a leaky joint,
 *  a bucket under the drip. */
function pipe(bucket = true): string {
  const px = KI.pipe.x;
  const s: string[] = [];
  s.push(path(`M${px + 3} ${CEIL}V${BASE}`, { stroke: '#b8902a', sw: 6, opacity: 0.25 }));
  s.push(path(`M${px} ${-4}V${BASE}`, { stroke: INK, sw: 12 }) + path(`M${px} ${-4}V${BASE}`, { stroke: '#c8783a', sw: 8.6 }));
  s.push(path(`M${px - 2} -4V${BASE}`, { stroke: '#f0a868', sw: 2.4 }) + path(`M${px + 3} -4V${BASE}`, { stroke: '#8a4a22', sw: 2 }));
  for (const by of [70, 160, 250]) s.push(inked(`M${px - 8} ${by}h16v6h-16z`, CHROME, 1.4));
  // The joint near the ceiling: wet.
  s.push(inked(`M${px - 8} 34h16v10h-16z`, '#b8682a', 1.6));
  s.push(path(`M${px - 6} 46q-2 8 0 14M${px + 5} 46q2 6 0 10`, { stroke: '#8ac8e8', sw: 1.6, opacity: 0.9 }));
  s.push(path(blob([[px + 8, 30], [px + 40, 26], [px + 46, 44], [px + 30, 62], [px + 10, 56]]), { fill: '#b8a050', opacity: 0.22 }));
  if (!bucket) return s.join('');
  // The bucket.
  const { x: bx, y: by } = KI.bucket;
  s.push(ellipse(bx, by + 1, 18, 3, { fill: '#5a2020', opacity: 0.3 }));
  s.push(inked(`M${bx - 14} ${by - 22}h28l-3 22h-22z`, '#8a9ab0', 2));
  s.push(ellipse(bx, by - 22, 14, 3.4, { fill: '#5a7ab0', stroke: INK, sw: 1.6 }));
  s.push(ellipse(bx, by - 21.4, 10, 2, { fill: '#9ad0ec' }));
  s.push(path(`M${bx - 14} ${by - 20}q14 -18 28 0`, { stroke: INK, sw: 1.4 }));
  s.push(path(`M${bx - 10} ${by - 16}v12`, { stroke: '#ffffff', sw: 2, opacity: 0.5 }));
  return s.join('');
}

/** The back window: white frame, the left casement swung open into the
 *  garden, blue curtains, a sill with a pot of herbs. */
function windowFrame(): string {
  const { x, y, w, h } = WIN;
  const s: string[] = [];
  // The open casement, outside, nearly edge-on.
  s.push(inked(`M${x} ${y + 2}L${x + 30} ${y + 14}V${y + h - 12}L${x} ${y + h - 2}Z`, '#f4f4ee', 1.8));
  s.push(path(`M${x + 6} ${y + 10}L${x + 24} ${y + 18}V${y + h - 16}L${x + 6} ${y + h - 10}Z`, { fill: '#cfe8f4', opacity: 0.5, stroke: INK, sw: 1 }));
  // The frame.
  s.push(path(`M${x - 10} ${y - 10}H${x + w + 10}V${y + h + 4}H${x - 10}Z M${x} ${y}V${y + h}H${x + w}V${y}Z`, { fill: '#f8f6ee', stroke: INK, sw: 2.6, extra: 'fill-rule="evenodd"' }));
  s.push(path(`M${x - 6} ${y - 6}H${x + w + 6}`, { stroke: '#ffffff', sw: 2 }));
  // The closed right casement: mullion, transom, glass.
  const mx = x + w / 2;
  s.push(rect(mx - 4, y, 8, h, { fill: '#f8f6ee', stroke: INK, sw: 1.8 }));
  s.push(rect(mx + 4, y + 52, w / 2 - 4, 6, { fill: '#f8f6ee', stroke: INK, sw: 1.4 }));
  s.push(rect(mx + 4, y, w / 2 - 4, h, { fill: '#e8f6ff', opacity: 0.22 }));
  s.push(path(`M${mx + 14} ${y + 44}l22 -36M${mx + 28} ${y + 48}l14 -22M${mx + 20} ${y + h - 10}l30 -50`, { stroke: '#ffffff', sw: 3, opacity: 0.4 }));
  s.push(path(`M${mx + 4} ${y + 2}v${h - 4}`, { stroke: INK, sw: 1.4 }));
  s.push(inked(`M${mx + 10} ${y + 84}h4v14h-4z`, CHROME, 1));
  // The sill and the herbs.
  s.push(inked(`M${x - 16} ${y + h + 2}H${x + w + 16}v9H${x - 16}z`, '#fbf8f0', 2));
  s.push(path(`M${x - 14} ${y + h + 4}H${x + w + 14}`, { stroke: '#ffffff', sw: 1.6 }));
  s.push(inked(`M${x + w - 46} ${y + h + 2}l2 -16h22l2 16z`, '#d8703a', 1.6));
  for (const [dx, ex] of [[-4, -10], [0, 0], [4, 10], [-2, -4], [2, 6]] as Pt[]) {
    s.push(path(`M${x + w - 35 + dx} ${y + h - 14}q${ex} -10 ${ex * 1.4} -18`, { stroke: '#3a8a3a', sw: 2 }) + circle(x + w - 35 + dx + ex * 1.4, y + h - 32, 3, { fill: '#5ab84a', stroke: INK, sw: 0.8 }));
  }
  // The curtains: cornflower blue, white dots, tied back.
  const curtain = (cx: number, dir: 1 | -1) => {
    const out = cx - dir * 4;
    const d = `M${out} ${y - 16}h${dir * 30}q${dir * -10} 50 ${dir * -18} 70q${dir * 4} 40 ${dir * -6} 80h${dir * -10}q${dir * -6} -70 0 -150z`;
    const dots: string[] = [];
    const r = rng(cx);
    for (let k = 0; k < 18; k++) dots.push(circle(out + dir * (4 + r() * 18), y - 8 + r() * 150, 1.8, { fill: '#ffffff', opacity: 0.85 }));
    return inked(d, '#5a86d8', 2) + group(dots, undefined, `clip-path="url(#kiCurtain${cx})"`) + `<clipPath id="kiCurtain${cx}"><path d="${d}"/></clipPath>` + path(`M${out + dir * 8} ${y + 56}q${dir * 8} 4 ${dir * 16} 0`, { stroke: '#ffd34a', sw: 3.6 });
  };
  s.push(curtain(x - 10, 1), curtain(x + w + 10, -1));
  s.push(path(`M${x - 26} ${y - 18}H${x + w + 26}`, { stroke: INK, sw: 5 }) + path(`M${x - 26} ${y - 18}H${x + w + 26}`, { stroke: WOOD, sw: 3 }));
  s.push(circle(x - 28, y - 18, 4, { fill: WOOD, stroke: INK, sw: 1.4 }) + circle(x + w + 28, y - 18, 4, { fill: WOOD, stroke: INK, sw: 1.4 }));
  return s.join('');
}

// ---- right: Grandma's corner, the hall --------------------------------------------------------

/** Grandma's corner: her armchair (she never sits in it), a sampler, a
 *  shelf with her skating trophy and a radio, the clock's face. */
function grandmaCorner(hour = 8 + 10 / 60): string {
  const s: string[] = [];
  // The armchair: pink with roses.
  const ax = 930;
  s.push(ellipse(ax + 36, BASE + 4, 44, 5, { fill: '#5a2020', opacity: 0.3 }));
  s.push(inked(`M${ax + 6} ${BASE - 40}V250q0 -18 30 -20q30 2 30 20V${BASE - 40}z`, '#e87aa8', 2.4));
  s.push(path(`M${ax + 14} 256q22 -14 44 0`, { stroke: '#f8a8c8', sw: 3, opacity: 0.8 }));
  for (const [rx, ry] of [[ax + 22, 262], [ax + 48, 270], [ax + 34, 284]] as Pt[]) s.push(circle(rx, ry, 4, { fill: '#d8405a', stroke: INK, sw: 0.8 }) + path(`M${rx - 2} ${ry}q2 -3 4 0`, { stroke: '#ffb0c0', sw: 0.8 }));
  s.push(inked(`M${ax} ${BASE - 6}V280q0 -8 8 -8q8 0 8 8V${BASE - 6}z`, '#d8608e', 2));
  s.push(inked(`M${ax + 56} ${BASE - 6}V280q0 -8 8 -8q8 0 8 8V${BASE - 6}z`, '#d8608e', 2));
  s.push(inked(`M${ax + 14} ${BASE - 8}V296q0 -4 4 -4h36q4 0 4 4V${BASE - 8}z`, '#f08ab8', 2));
  s.push(rect(ax + 2, BASE - 8, 68, 6, { fill: '#c04a7a', stroke: INK, sw: 1.4 }));
  for (const fx of [ax + 4, ax + 62]) s.push(inked(`M${fx} ${BASE - 2}h6l-1 6h-4z`, WOOD_SHADE, 1));
  // A crocheted cushion.
  s.push(inked(blob([[ax + 22, 280], [ax + 50, 276], [ax + 54, 294], [ax + 20, 296]]), '#ffd34a', 1.6));
  s.push(path(`M${ax + 28} 286h20M${ax + 38} 280v14`, { stroke: '#e8a02a', sw: 1.4 }));
  // The sampler: HOME SWEET HOME.
  s.push(group([inked('M0 0h48v36h-48z', WOOD, 2), rect(4, 4, 40, 28, { fill: '#fbf6e4' }), text(24, 15, 'HOME', { size: 7, fill: RED }), text(24, 23, 'SWEET', { size: 5.6, fill: '#3a8a5a' }), text(24, 30, 'HOME', { size: 7, fill: RED }), path('M8 8l3 3l3 -3M34 8l3 3l3 -3', { stroke: '#3a6ab8', sw: 1 })], `translate(${ax + 12} 172) rotate(-2)`));
  // The shelf: a trophy (CLUB No. 1), a radio.
  s.push(inked('M1022 198h74v6h-74z', WOOD, 1.8) + inked('M1030 204h4l-4 10z', WOOD_SHADE, 1) + inked('M1084 204h4l-4 10z', WOOD_SHADE, 1));
  s.push(inked('M1034 198l2 -6h12l2 6z', '#8a5a2a', 1.2) + inked('M1036 192q-4 -16 6 -18q10 2 6 18z', '#f2c230', 1.6));
  s.push(path('M1036 178q-6 0 -6 5t6 4M1048 178q6 0 6 5t-6 4', { stroke: INK, sw: 1.6 }));
  s.push(text(1042, 186, '1', { size: 7, fill: '#8a5a1a' }));
  s.push(inked('M1058 198v-18q0 -3 3 -3h28q3 0 3 3v18z', '#3a8ad8', 1.6));
  s.push(rect(1062, 182, 14, 12, { fill: '#2a2430', stroke: INK, sw: 1 }, 2));
  for (let gy = 184; gy < 194; gy += 3) s.push(line([1063, gy], [1075, gy], '#5a5060', 1));
  s.push(circle(1083, 186, 3, { fill: '#f4f0e4', stroke: INK, sw: 1 }) + circle(1083, 193, 2, { fill: '#f4f0e4', stroke: INK, sw: 1 }));
  s.push(path('M1088 177l8 -14', { stroke: INK, sw: 1.4 }));
  // The clock: red rim, cream face, the hour hand (the minute hand is a layer).
  const { x: cx, y: cy, r } = KI.clock;
  s.push(circle(cx + 2, cy + 3, r + 2, { fill: '#7a3a1a', opacity: 0.25 }));
  s.push(circle(cx, cy, r, { fill: RED, stroke: INK, sw: 2.6 }));
  s.push(circle(cx, cy, r - 5, { fill: '#fdf8ea', stroke: INK, sw: 1.6 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const r0 = k % 3 ? r - 9 : r - 11;
    s.push(line([n1(cx + Math.sin(a) * r0), n1(cy - Math.cos(a) * r0)], [n1(cx + Math.sin(a) * (r - 7)), n1(cy - Math.cos(a) * (r - 7))], INK, k % 3 ? 1 : 2));
  }
  const hA = (hour / 12) * Math.PI * 2;
  s.push(line([cx, cy], [n1(cx + Math.sin(hA) * 10), n1(cy - Math.cos(hA) * 10)], INK, 3));
  s.push(path(`M${cx - 8} ${cy - r + 4}q8 -4 16 0`, { stroke: '#ff8a7a', sw: 2, opacity: 0.8 }));
  return s.join('');
}

/** The clock's minute hand, at ten past (its own layer: it jumps). */
export const HAND_BOX = { x: KI.clock.x - 20, y: KI.clock.y - 20, w: 40, h: 40 };
export function minuteHand(min = 10): string {
  const a = (min / 60) * Math.PI * 2;
  const c = 20;
  return line([c, c], [n1(c + Math.sin(a) * 15), n1(c - Math.cos(a) * 15)], INK, 2) + circle(c, c, 2.2, { fill: RED, stroke: INK, sw: 1 });
}

/** The hall: an archway, wallpaper, coats, the shoe rack, the green front
 *  door with its letterbox and fanlight, the doormat. */
function hall(): string {
  const hx = KI.hall.x;
  const { x: dx, y: dy, w: dw } = KI.door;
  const s: string[] = [];
  // Wallpaper: teal stripes; white panelling below.
  s.push(rect(hx, 0, 1290 - hx, BASE, { fill: '#5aa6a0' }));
  for (let x = hx + 6; x < 1290; x += 18) s.push(rect(x, 0, 7, BASE, { fill: '#78bcb4' }));
  for (let x = hx + 15; x < 1290; x += 18) s.push(path(`M${x} 0V${BASE}`, { stroke: '#ffe8a8', sw: 1, opacity: 0.5 }));
  s.push(rect(hx, 0, 1290 - hx, BASE, { fill: 'url(#kiWallShade)' }));
  s.push(inked(`M${hx} 262H1290V${BASE}H${hx}Z`, '#f4f0e4', 2));
  for (let x = hx + 10; x < 1280; x += 40) s.push(rect(x, 270, 30, 56, { stroke: '#c8c0a8', sw: 1.4 }, 2));
  s.push(path(`M${hx} 262H1290`, { stroke: '#c8c0a8', sw: 3 }));
  // The coats on their hooks: Mum's bus driver jacket, Dad's long coat,
  // Grandma's pink jacket, Kit's yellow raincoat.
  s.push(inked(`M${hx + 10} 160h${dx - hx - 20}v8h${-(dx - hx - 20)}z`, WOOD, 1.8));
  const coat = (cx: number, len: number, col: string, shade: string, extra = '') =>
    path(`M${cx} 168v4`, { stroke: INK, sw: 2 }) +
    inked(`M${cx - 6} 172q-14 4 -16 ${len * 0.5}l-2 ${len * 0.5}h36l-2 ${-len * 0.5}q-2 ${-len * 0.5 + 4} -16 ${-len * 0.5 - 4}z`, col, 2) +
    path(`M${cx} 174v${len - 4}`, { stroke: shade, sw: 2 }) +
    path(`M${cx - 6} 172l6 10l6 -10`, { stroke: INK, sw: 1.4, fill: shade }) +
    extra;
  s.push(coat(hx + 26, 96, '#7a5a3a', '#5a3e24'));
  s.push(coat(hx + 52, 80, '#2b3a67', '#1c2748', path(`M${hx + 36} 214h32`, { stroke: '#ffd34a', sw: 3 })));
  s.push(coat(hx + 78, 62, '#f28bb8', '#cf6596'));
  // Mum's driver's cap on the last hook, Kit's raincoat.
  s.push(inked(`M${hx + 66} 156q12 -12 24 0z`, '#2b3a67', 1.6) + path(`M${hx + 66} 156h26`, { stroke: '#ffd34a', sw: 2 }) + inked(`M${hx + 88} 156h8l-2 3h-6z`, '#1c2748', 1));
  // The shoe rack: Dad's, Mum's, Kit's wellies and Grandma's spare skates.
  s.push(inked(`M${hx + 8} 300h82v4h-82zM${hx + 8} 328h82v4h-82z`, WOOD, 1.6));
  s.push(inked(`M${hx + 8} 300h4v36h-4zM${hx + 86} 300h4v36h-4z`, WOOD_SHADE, 1.4));
  s.push(inked(`M${hx + 14} 300q0 -10 8 -10h6q4 0 6 6h4v4z`, '#5a3a24', 1.4) + inked(`M${hx + 38} 300q0 -9 6 -9h4q4 0 6 6h2v3z`, RED, 1.4));
  // The skates: pink boots, orange flames, four wheels.
  for (const sx of [hx + 60, hx + 72]) {
    s.push(inked(`M${sx} 298v-16q0 -4 4 -4h4v12q6 0 8 6v2z`, '#f28bb8', 1.4));
    s.push(path(`M${sx + 2} 292q3 -4 4 0q2 -5 4 0`, { stroke: '#f08a2c', sw: 1.6 }));
  }
  for (const wx of [hx + 62, hx + 68, hx + 74, hx + 80, hx + 86]) s.push(circle(wx, 299, 1.8, { fill: '#ffd34a', stroke: INK, sw: 0.8 }));
  s.push(inked(`M${hx + 16} 328v-16h8v12h8v4z`, '#ffd34a', 1.4) + inked(`M${hx + 34} 328v-16h8v12h8v4z`, '#ffd34a', 1.4));
  s.push(inked(`M${hx + 56} 328q0 -8 8 -8h10q4 0 6 5h4v3z`, '#3a3a44', 1.4));
  // The front door: a deep green, panels, brass, a fanlight, number 21.
  s.push(inked(`M${dx - 10} ${BASE}V${dy - 40}H${dx + dw + 10}V${BASE}H${dx + dw}V${dy}H${dx}V${BASE}Z`, '#f8f6ee', 2.4));
  s.push(path(`M${dx} ${dy - 4}a${dw / 2} 34 0 0 1 ${dw} 0Z`, { fill: '#ffeaa0', stroke: INK, sw: 2 }));
  for (let k = 1; k < 6; k++) {
    const a = Math.PI - (k / 6) * Math.PI;
    s.push(line([dx + dw / 2, dy - 4], [n1(dx + dw / 2 + Math.cos(a) * dw / 2), n1(dy - 4 - Math.sin(a) * 34)], INK, 1.4));
  }
  s.push(glow('kiFanlight', dx + dw / 2, dy - 10, 60, '#fff6c8', 0.4, 30));
  s.push(inked(`M${dx} ${BASE}V${dy}H${dx + dw}V${BASE}Z`, GREEN, 2.8));
  s.push(path(`M${dx + dw - 8} ${dy + 4}V${BASE - 4}`, { stroke: GREEN_SHADE, sw: 8, opacity: 0.7 }));
  s.push(path(`M${dx + 6} ${dy + 6}V${BASE - 6}`, { stroke: GREEN_LIGHT, sw: 3, opacity: 0.6 }));
  for (const [py, ph] of [[dy + 12, 66], [dy + 104, 70]] as Pt[]) {
    s.push(rect(dx + 12, py, 28, ph, { stroke: GREEN_SHADE, sw: 2.4 }, 3) + rect(dx + 50, py, 28, ph, { stroke: GREEN_SHADE, sw: 2.4 }, 3));
    s.push(path(`M${dx + 14} ${py + 2}h24M${dx + 52} ${py + 2}h24`, { stroke: GREEN_LIGHT, sw: 1.4 }));
  }
  s.push(group([circle(0, 0, 9, { fill: '#e8c050', stroke: INK, sw: 1.4 }), text(0, 3.4, '21', { size: 9, fill: '#6a4a10' })], `translate(${dx + dw / 2} ${dy + 92})`));
  s.push(inked(`M${dx + 24} 260h42v10h-42z`, '#e8c050', 1.8) + rect(dx + 28, 263, 34, 4, { fill: '#5a3a10' }));
  s.push(circle(dx + dw - 12, 236, 5, { fill: '#e8c050', stroke: INK, sw: 1.6 }) + circle(dx + dw - 13.6, 234.4, 1.6, { fill: '#fff4b8' }));
  s.push(path(`M${dx + dw - 12} 246v6`, { stroke: INK, sw: 2.6 }));
  // The doormat.
  s.push(inked(`M${dx - 4} ${BASE + 6}h${dw + 8}l6 14h${-dw - 20}z`, '#b88a4a', 1.8));
  s.push(text(dx + dw / 2, BASE + 17, 'HELLO', { size: 8, fill: '#6a4a24' }));
  // The archway between kitchen and hall.
  s.push(inked(`M${hx - 8} ${BASE + 2}V${CEIL - 4}h14V${BASE + 2}z`, '#f4f0e4', 2.2));
  s.push(path(`M${hx + 3} ${CEIL}V${BASE}`, { stroke: '#d8d0b8', sw: 3 }));
  // A light switch and a little brass lamp on the hall wall.
  s.push(inked(`M${dx - 22} 220h10v14h-10z`, '#f8f6ee', 1.2) + rect(dx - 19, 223, 4, 8, { fill: '#d8d0c0', stroke: INK, sw: 0.6 }));
  s.push(inked(`M${dx + dw + 14} 196q-6 -16 6 -20q12 4 6 20z`, '#ffe8a0', 1.6) + glow('kiSconce', dx + dw + 20, 186, 40, '#fff0b0', 0.5));
  return s.join('');
}

// ---- the garden behind the window -----------------------------------------------------------

/** The garden on a sunny morning: sky, the neighbours' roofs, the fence,
 *  the lawn, flowers and the apple tree. Under the backdrop. */
export function garden(): string {
  const { x, y, w, h } = WIN;
  const s: string[] = [];
  s.push(defs(linear('kiSky', 0, y, 0, y + h, [[0, '#5ab4ec'], [0.6, '#a8dcf4'], [1, '#e8f4d8']])));
  s.push(rect(x - 12, y - 12, w + 24, h + 24, { fill: 'url(#kiSky)' }));
  s.push(glow('kiSun', x + w - 30, y + 18, 50, '#fffbe0', 0.7) + circle(x + w - 30, y + 18, 11, { fill: '#fff6c0' }));
  s.push(path(puff(x + 54, y + 24, 22, 7, 5, 4), { fill: '#ffffff', opacity: 0.9 }));
  s.push(path(puff(x + 130, y + 36, 16, 5, 4, 9), { fill: '#ffffff', opacity: 0.8 }));
  // The neighbours' roofs and chimneys.
  s.push(inked(`M${x - 10} ${y + 92}l30 -26l30 26z`, '#c8604a', 1.4) + inked(`M${x + 6} ${y + 92}v-10h28v10z`, '#e8d4b0', 1));
  s.push(inked(`M${x + 120} ${y + 90}l38 -30l40 30z`, '#b8503a', 1.4) + inked(`M${x + 168} ${y + 72}v-14h8v20z`, '#a8402a', 1.2));
  s.push(rect(x + 24, y + 70, 6, 10, { fill: '#a8402a', stroke: INK, sw: 1 }));
  // The far hedge, the fence, the lawn.
  s.push(path(puff(x + w / 2, y + 96, w / 2 + 20, 10, 9, 21), { fill: '#3f8a3a', stroke: INK, sw: 1.2 }));
  s.push(rect(x - 12, y + 98, w + 24, 60, { fill: '#7ac850' }));
  s.push(rect(x - 12, y + 98, w + 24, 6, { fill: '#5aa83a', opacity: 0.6 }));
  for (let fx = x - 8; fx < x + w + 10; fx += 11) s.push(inked(`M${fx} ${y + 106}v-18l4 -4l4 4v18z`, '#f4ead0', 1));
  s.push(path(`M${x - 12} ${y + 94}H${x + w + 12}M${x - 12} ${y + 102}H${x + w + 12}`, { stroke: '#d8c49a', sw: 2 }));
  // A washing line with a spare school shirt and two socks (one red, one yellow).
  s.push(path(`M${x + 20} ${y + 72}q60 10 120 0`, { stroke: '#f4f4ee', sw: 1 }));
  s.push(inked(`M${x + 50} ${y + 76}h18l2 10h-4v12h-14v-12h-4z`, '#ffffff', 1));
  s.push(inked(`M${x + 84} ${y + 78}h6v10l4 4h-8z`, RED, 1) + inked(`M${x + 100} ${y + 78}h6v10l4 4h-8z`, '#ffd34a', 1));
  // Flowers along the bottom.
  const r = rng(29);
  for (let k = 0; k < 18; k++) {
    const fx = x + 4 + r() * (w - 8);
    const fy = y + h - 6 - r() * 18;
    s.push(path(`M${n1(fx)} ${n1(fy)}v8`, { stroke: '#3a8a3a', sw: 1.2 }) + circle(fx, fy, 2.6, { fill: ['#ff6a8a', '#ffd34a', '#ffffff', '#b06aff'][k % 4], stroke: INK, sw: 0.6 }));
  }
  // The apple tree.
  const tx = x + 128;
  s.push(inked(`M${tx - 7} ${y + h + 4}q2 -40 -2 -60l8 -2q2 20 6 62z`, '#8a5a2a', 1.6));
  s.push(path(`M${tx - 2} ${y + 90}l-18 -16M${tx + 2} ${y + 84}l16 -18`, { stroke: '#8a5a2a', sw: 4 }));
  s.push(path(puff(tx, y + 54, 50, 36, 9, 33, 0.18), { fill: '#3f9a3a', stroke: INK, sw: 1.8 }));
  s.push(path(puff(tx - 12, y + 44, 30, 20, 7, 35, 0.2), { fill: '#5ab84a' }));
  s.push(path(puff(tx + 18, y + 38, 16, 10, 5, 37, 0.2), { fill: '#7ad05a', opacity: 0.8 }));
  for (const [ax, ay] of [[-30, 50], [-14, 30], [6, 58], [22, 36], [36, 60], [-24, 72], [14, 76], [-2, 40]] as Pt[]) s.push(circle(tx + ax, y + ay, 4, { fill: '#e83a2a', stroke: INK, sw: 1 }) + circle(tx + ax - 1.2, y + ay - 1.4, 1.2, { fill: '#ffffff', opacity: 0.7 }));
  s.push(circle(tx + 40, y + h - 4, 4, { fill: '#e83a2a', stroke: INK, sw: 1 }));
  return s.join('');
}

/** A small bird crossing the garden (frame 30×16). */
export function bird(): string {
  return [
    path('M4 9q6 -8 11 -1q5 -7 11 1', { fill: 'none', stroke: INK, sw: 2.4 }),
    ellipse(15, 9, 4, 2.6, { fill: '#5a4a6a', stroke: INK, sw: 1 }),
    path('M19 8l3 1l-3 1', { fill: '#f0a02a' }),
  ].join('');
}

// ---- the backdrop -------------------------------------------------------------------------------

/** The window's light lying on the floor, slanting forward and left, with
 *  the shadow of its cross bar in it. */
function sunPatch(): string {
  const { x, w } = WIN;
  const top = BASE + 6;
  const bot = 448;
  const sl = (yy: number) => ((yy - top) / (bot - top)) * 110; // how far left it has slid
  const at = (fx: number, yy: number) => n1(x + 10 + fx * (w - 20) * (0.86 + ((yy - top) / (bot - top)) * 0.3) - sl(yy));
  const quad = (f0: number, f1: number, y0: number, y1: number) => `M${at(f0, y0)} ${y0}L${at(f1, y0)} ${y0}L${at(f1, y1)} ${y1}L${at(f0, y1)} ${y1}Z`;
  const mid = top + (bot - top) * 0.55;
  return group(
    [
      defs(linear('kiSunFloor', 0, top, 0, bot, [[0, '#fffbe6', 0.62], [1, '#fff4c0', 0.3]])),
      path(quad(0, 0.47, top, mid - 3), { fill: 'url(#kiSunFloor)' }),
      path(quad(0.53, 1, top, mid - 3), { fill: 'url(#kiSunFloor)' }),
      path(quad(0, 0.47, mid + 3, bot), { fill: 'url(#kiSunFloor)' }),
      path(quad(0.53, 1, mid + 3, bot), { fill: 'url(#kiSunFloor)' }),
    ],
    undefined,
    'style="mix-blend-mode:screen"'
  );
}

/** The backdrop; `rainy` is chapter 4's five o'clock in the rain: no sun on
 *  the floor, no bucket under the (stopped) drip, the clock's hour hand at five. */
export function kitchenBg(rainy = false): string {
  return [
    defs(
      grainDefs(31),
      linear('kiWallShade', 0, CEIL, 0, BASE, [[0, '#7a4a10', 0.16], [0.35, '#7a4a10', 0], [0.85, '#7a4a10', 0.04], [1, '#5a2a10', 0.2]]),
      linear('kiFloorShade', 0, BASE, 0, 450, [[0, '#3a1010', 0.32], [0.25, '#3a1010', 0.08], [1, '#2a0a10', 0.22]]),
      `<pattern id="kiTile" width="26" height="26" patternUnits="userSpaceOnUse" x="0" y="${BASE % 26}">` +
        `<rect width="26" height="26" fill="${TILE}"/>` +
        `<path d="M3 23V3H23" fill="none" stroke="#fbe092" stroke-width="1.6"/>` +
        `<path d="M23 4V23H4" fill="none" stroke="#d9a832" stroke-width="1.2"/>` +
        `<path d="M0 0.5H26M0.5 0V26" fill="none" stroke="#fff3cc" stroke-width="1.6"/></pattern>`,
      `<clipPath id="kiFloorClip"><path d="M-10 ${BASE}H1290V460H-10Z"/></clipPath>`,
      `<clipPath id="kiOpaque"><path clip-rule="evenodd" d="M0 0H1280V450H0Z ${SEE_THROUGH}"/></clipPath>`
    ),
    group([stairWall(), wall(), ceiling(), floor()], undefined, 'clip-path="url(#kiOpaque)"'),
    calendar(),
    stairs(),
    fridge(),
    oven(),
    counter(),
    bowlWater(),
    plateCupboard(),
    pipe(!rainy),
    windowFrame(),
    rainy ? grandmaCorner(5) : grandmaCorner(),
    hall(),
    // The sunlight on the floor under the window, shadows under the table.
    rainy ? '' : sunPatch(),
    ellipse(KI.table.cx, KI.table.feet - 2, 110, 12, { fill: '#5a1a1a', opacity: 0.28 }),
    group([vignette('kiVig', KI.w, KI.h, 0.32, '#3a1a10'), grainOverlay(KI.w, KI.h, 0.3, 0.2)], undefined, 'clip-path="url(#kiOpaque)"'),
  ].join('');
}

// ---- layers ------------------------------------------------------------------------------------

/** The fridge open: milk, cheese, jam, eggs… and Grandma's OLD skates. */
export function fridgeOpen(): string {
  const { x, w } = KI.fridge;
  const s: string[] = [];
  // Over the top edge of the closed door (its magnets and papers).
  s.push(rect(x + 6, 238, w - 12, 10, { fill: CREAM }));
  // The inside.
  s.push(inked(`M${x + 6} 246H${x + w - 6}V${BASE - 8}H${x + 6}Z`, '#f8fbff', 2));
  s.push(glow('kiFridgeLight', x + w / 2, 256, 70, '#e8f8ff', 0.8, 40));
  for (const sy of [276, 304]) s.push(path(`M${x + 8} ${sy}H${x + w - 8}`, { stroke: '#a8c8d8', sw: 2.4 }));
  // Top shelf: milk, cheese.
  s.push(inked(`M${x + 16} 274v-18q0 -4 4 -6v-4h8v4q4 2 4 6v18z`, '#ffffff', 1.4) + rect(x + 16, 260, 16, 8, { fill: '#3a8ad8' }));
  s.push(inked(`M${x + 44} 274l30 -2l-6 -14z`, '#ffd34a', 1.6) + circle(x + 56, 268, 2, { fill: '#e8b830' }) + circle(x + 64, 270, 1.6, { fill: '#e8b830' }));
  s.push(inked(`M${x + 82} 274v-12h12v12z`, '#e8404a', 1.2) + inked(`M${x + 81} 262h14v-3h-14z`, '#ffffff', 1));
  // Middle shelf: eggs.
  for (let k = 0; k < 5; k++) s.push(ellipse(x + 24 + k * 12, 297, 5, 6.4, { fill: '#f8ecd8', stroke: INK, sw: 1 }));
  // Bottom: Grandma's old skates.
  for (const sx of [x + 22, x + 56]) {
    s.push(inked(`M${sx} 326v-14q0 -4 4 -4h8v10q10 0 12 6v2z`, '#a8a0d8', 1.4));
    for (const wx of [sx + 4, sx + 12, sx + 20]) s.push(circle(wx, 328, 2.2, { fill: '#5a5a62', stroke: INK, sw: 0.8 }));
  }
  // The door, swung open to the left.
  s.push(inked(`M${x + 4} 240L${x - 44} 252V${BASE + 6}L${x + 4} ${BASE - 4}Z`, CREAM, 2.4));
  s.push(path(`M${x - 4} 252L${x - 36} 260V${BASE - 2}L${x - 4} ${BASE - 8}Z`, { fill: '#f8fbff', stroke: INK, sw: 1.4 }));
  for (const sy of [276, 306]) s.push(path(`M${x - 34} ${sy + 4}L${x - 6} ${sy}`, { stroke: '#a8c8d8', sw: 3 }));
  s.push(inked(`M${x - 28} 278v-14h6v14z`, '#5aa86a', 1) + inked(`M${x - 18} 276v-16h6v16z`, '#ffffff', 1));
  return s.join('');
}

/** A 50p coin glinting in the dark slit behind the oven. */
export function coinGlint(): string {
  const { x, y } = KI.coin;
  return [
    ellipse(x, y + 2, 6, 2.4, { fill: '#c8ccd4', stroke: INK, sw: 1 }),
    path(`M${x - 3} ${y + 1}h4`, { stroke: '#ffffff', sw: 1 }),
    path(`M${x + 4} ${y - 8}v8M${x} ${y - 4}h8M${x + 1.4} ${y - 6.6}l5.2 5.2M${x + 6.6} ${y - 6.6}l-5.2 5.2`, { stroke: '#ffffff', sw: 1.4 }),
    glow('kiGlint', x + 4, y - 4, 9, '#ffffff', 0.9),
  ].join('');
}

/** The 50p for the roll across the floor: a seven-sided silver coin, on edge (frame 14×14). */
export function rollingCoin(): string {
  return circle(7, 7, 6, { fill: '#d4d9e2', stroke: INK, sw: 1.4 }) + path('M4 5q3 -3 6 0', { stroke: '#ffffff', sw: 1.2 }) + text(7, 9.6, '50', { size: 5, fill: '#5a5e68' });
}

/** A dust cloud out of the slit (frame 90×70). */
export function dustPuff(): string {
  // A cartoon cloud of old dust: round lobes inked as one outline (all the
  // rims first, then all the fills over them), a darker belly, a lighter
  // top, flying specks.
  const lobes: [number, number, number][] = [
    [22, 42, 13], [36, 31, 16], [55, 28, 15], [70, 40, 13], [47, 47, 16], [29, 52, 10], [63, 52, 11],
  ];
  return [
    ...lobes.map(([x, y, r]) => circle(x, y, r + 1.8, { fill: INK })),
    ...lobes.map(([x, y, r]) => circle(x, y, r, { fill: '#958a80' })),
    ellipse(47, 52, 24, 7, { fill: '#6e655d', opacity: 0.55 }),
    circle(36, 27, 9, { fill: '#b3aaa0' }),
    circle(55, 24, 8, { fill: '#b3aaa0' }),
    path('M26 30q5 -7 13 -7M49 21q5 -5 12 -2', { stroke: '#e8e2da', sw: 2, opacity: 0.85 }),
    circle(8, 16, 2.4, { fill: '#6a6058', stroke: INK, sw: 1 }),
    circle(82, 12, 3, { fill: '#8a8078', stroke: INK, sw: 1 }),
    circle(84, 58, 2, { fill: '#6a6058', stroke: INK, sw: 1 }),
    circle(5, 56, 1.8, { fill: '#8a8078', stroke: INK, sw: 1 }),
  ].join('');
}

/** Steam curling up from the teapot's spout (frame 40×50). */
export function steam(): string {
  return [
    path('M10 48q-6 -8 0 -16t0 -16q-4 -6 2 -12', { stroke: '#ffffff', sw: 3.4, opacity: 0.75 }),
    path('M24 46q6 -8 0 -16t2 -14', { stroke: '#ffffff', sw: 2.6, opacity: 0.6 }),
  ].join('');
}

/** A drop of water from the wet ceiling (frame 8×12). */
export function drop(): string {
  return path('M4 1q-4 6 -3 8q1 3 3 3q2 0 3 -3q1 -2 -3 -8z', { fill: '#9ad4f0', stroke: '#3a7ab8', sw: 1 });
}

/** The ceiling lamp: cord, a red enamel shade, the bulb's glow. Frame
 *  80×120, cord at its top centre (the layer swings round that point). */
export const LAMP_BOX = { w: 80, h: 124 };
export function lamp(): string {
  const cx = LAMP_BOX.w / 2;
  const bottom = KI.lamp.y;
  return [
    glow('kiLampGlow', cx, bottom + 4, 38, '#fff2b0', 0.6, 22),
    path(`M${cx} 0V${bottom - 34}`, { stroke: INK, sw: 2 }),
    inked(`M${cx - 5} ${bottom - 36}h10v8h-10z`, '#c8ccd4', 1.4),
    inked(`M${cx - 32} ${bottom}Q${cx - 30} ${bottom - 30} ${cx} ${bottom - 30}Q${cx + 30} ${bottom - 30} ${cx + 32} ${bottom}Z`, RED, 2.4),
    path(`M${cx - 18} ${bottom - 22}q8 -6 16 -6`, { stroke: '#ff8a7a', sw: 3, opacity: 0.9 }),
    ellipse(cx, bottom, 32, 5, { fill: '#fff4d8', stroke: INK, sw: 2 }),
    circle(cx, bottom + 3, 7, { fill: '#fffbe0', stroke: INK, sw: 1.4 }),
  ].join('');
}

/** The toast, stuck to the ceiling next to the lamp, seen from below. */
export const TOAST_BOX = { x: KI.toast.x - 40, y: 0, w: 82, h: 54 };
export function toastOnCeiling(): string {
  const { x, y } = KI.toast;
  return group(
    [
      path('M-22 -6q0 -10 10 -10q6 -6 12 -2q6 -6 14 0q8 0 8 10v16h-44z', { fill: '#7a4a1a', opacity: 0.3 }),
      inked('M-24 -10q0 -10 10 -10q6 -6 12 -2q6 -6 14 0q8 0 8 10v18h-44z', '#c8783a', 2),
      path('M-20 -8q0 -7 7 -7q5 -4 10 -1q5 -4 10 0q6 0 6 7v13h-33z', { fill: '#f0c070' }),
      path('M-14 -4q8 4 18 -2', { stroke: '#ffe8a0', sw: 2.4, opacity: 0.9 }),
      path('M-28 -16l-6 -6M26 -18l6 -6M-30 4l-8 2M30 6l8 2', { stroke: INK, sw: 1.6 }),
      circle(-6, 18, 1.6, { fill: '#c8783a' }),
      circle(6, 24, 1.2, { fill: '#c8783a' }),
    ],
    `translate(${x} ${y + 10}) scale(1 0.7) rotate(-8)`
  );
}

/** A toast slice, flying (frame 36×32; spins round its centre). */
export const FLY_BOX = { w: 36, h: 32 };
export function flyingToast(): string {
  return [
    inked('M4 28V12q0 -10 10 -10q4 -2 8 0q10 0 10 10v16z', '#c8783a', 2),
    path('M8 25V13q0 -6 7 -7q3 -1 6 0q7 1 7 7v12z', { fill: '#f0c070' }),
    path('M11 12q6 -3 12 0', { stroke: '#ffe8a0', sw: 2, opacity: 0.9 }),
  ].join('');
}

/** The kitchen table with four chairs and the Turbo-Toaster (toast in its
 *  slots while there is some), Kit's plate in front of it (crumbs on it
 *  after breakfast): an occluder at the near chairs' feet. */
export function table(toastIn: boolean, plateOn = false, crumbsOn = false, c4: { laid?: boolean; hats?: boolean } = {}): string {
  const { cx, cy, rx, ry, feet } = KI.table;
  const s: string[] = [];
  const chairBack = (x: number, yTop: number, flip: boolean) => {
    const d = flip ? -1 : 1;
    return (
      inked(`M${x - 18} ${yTop + 38}V${yTop + 8}q0 -8 8 -8h20q8 0 8 8V${yTop + 38}`, WOOD, 2.2) +
      path(`M${x - 8} ${yTop + 8}V${yTop + 38}M${x} ${yTop + 6}V${yTop + 38}M${x + 8} ${yTop + 8}V${yTop + 38}`, { stroke: WOOD_SHADE, sw: 2.4 }) +
      path(`M${x - 14 * d} ${yTop + 4}q${12 * d} -4 ${24 * d} 0`, { stroke: WOOD_LIGHT, sw: 2 })
    );
  };
  // The far chairs: their backs show over the table.
  s.push(chairBack(cx - 46, 290, false), chairBack(cx + 50, 290, true));
  // The pedestal and its feet.
  s.push(inked(`M${cx - 9} ${cy + 18}h18v${feet - cy - 34}h-18z`, WOOD_SHADE, 2));
  s.push(inked(`M${cx - 40} ${feet - 6}q40 -14 80 0v6h-80z`, WOOD_SHADE, 2));
  // The top: honey wood, a lace runner, the edge.
  s.push(inked(`M${cx - rx} ${cy}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}V${cy + 7}A${rx} ${ry} 0 0 1 ${cx - rx} ${cy + 7}Z`, WOOD_SHADE, 2.4));
  s.push(ellipse(cx, cy, rx, ry, { fill: WOOD, stroke: INK, sw: 2.4 }));
  s.push(path(`M${cx - rx + 14} ${cy - 6}q${rx - 14} -10 ${rx * 1.4} -4`, { stroke: WOOD_LIGHT, sw: 3, opacity: 0.8 }));
  s.push(ellipse(cx - 6, cy + 1, 52, 8, { fill: '#fbf8f0', stroke: '#c8b898', sw: 1.2 }));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    s.push(circle(cx - 6 + Math.cos(a) * 52, cy + 1 + Math.sin(a) * 8, 1.4, { fill: '#fbf8f0', stroke: '#c8b898', sw: 0.6 }));
  }
  // The Turbo-Toaster: chrome, red rocket fins, a big red button.
  const { x: tx, y: ty } = KI.toaster;
  s.push(ellipse(tx, ty, 30, 4, { fill: '#5a2a1a', opacity: 0.35 }));
  s.push(inked(`M${tx - 30} ${ty - 2}q-6 -4 -6 -20l8 8z`, RED, 1.8));
  s.push(inked(`M${tx + 30} ${ty - 2}q6 -4 6 -20l-8 8z`, RED, 1.8));
  if (toastIn) {
    s.push(inked(`M${tx - 15} ${ty - 34}q0 -8 7 -8q7 0 7 8v4h-14z`, '#e8a860', 1.4));
    s.push(inked(`M${tx + 1} ${ty - 34}q0 -8 7 -8q7 0 7 8v4h-14z`, '#e8a860', 1.4));
  }
  s.push(inked(`M${tx - 26} ${ty}V${ty - 26}q0 -10 12 -10h28q12 0 12 10V${ty}Z`, CHROME, 2.4));
  s.push(path(`M${tx + 16} ${ty - 32}q8 2 8 10V${ty - 2}`, { stroke: CHROME_SHADE, sw: 5, opacity: 0.8 }));
  s.push(path(`M${tx - 20} ${ty - 30}q2 -2 8 -2`, { stroke: '#ffffff', sw: 2.4 }));
  s.push(path(`M${tx - 16} ${ty - 34}h14M${tx + 2} ${ty - 34}h14`, { stroke: INK, sw: 3.4 }));
  s.push(path(`M${tx - 26} ${ty - 14}H${tx + 26}`, { stroke: RED, sw: 3 }));
  s.push(text(tx - 4, ty - 18, 'TURBO', { size: 6.4, fill: RED, stroke: '#ffffff', sw: 1.4 }));
  s.push(path(`M${tx - 24} ${ty - 6}l4 -3l4 3l4 -3`, { stroke: '#f08a2c', sw: 1.4 }));
  s.push(circle(tx + 15, ty - 7, 5.4, { fill: '#ff3a2a', stroke: INK, sw: 1.8 }) + circle(tx + 13.6, ty - 8.6, 1.8, { fill: '#ffb0a0' }));
  // Chapter 4: laid for Grandpa's party, the napkins folded into little hats.
  if (c4.laid) s.push(tableLaid());
  if (c4.hats) s.push(napkinHats());
  // Kit's plate on the front edge (the near chairs are left and right of it).
  if (plateOn) s.push(plate());
  if (plateOn && crumbsOn) s.push(crumbs());
  // The near chairs, their backs to us.
  const nearChair = (x: number) =>
    inked(`M${x - 16} ${feet}V${cy + 8}`, 'none', 2) +
    path(`M${x - 15} ${feet}V${cy + 22}M${x + 15} ${feet}V${cy + 22}`, { stroke: INK, sw: 6 }) +
    path(`M${x - 15} ${feet}V${cy + 22}M${x + 15} ${feet}V${cy + 22}`, { stroke: WOOD, sw: 3.4 }) +
    inked(`M${x - 18} ${cy + 26}V${cy - 4}q0 -9 9 -9h18q9 0 9 9V${cy + 26}Z`, WOOD, 2.4) +
    rect(x - 12, cy + 2, 24, 18, { stroke: WOOD_SHADE, sw: 2 }, 3) +
    path(`M${x - 13} ${cy - 8}q13 -4 26 0`, { stroke: WOOD_LIGHT, sw: 2.4 }) +
    inked(`M${x - 22} ${cy + 26}h44v6h-44z`, WOOD_SHADE, 2);
  s.push(nearChair(cx - 58), nearChair(cx + 62));
  return s.join('');
}

/** A white plate with a blue rim, on the table. */
function plate(): string {
  const { x, y } = KI.plate;
  return (
    ellipse(x + 1, y + 1.6, 20, 5.4, { fill: '#5a2a1a', opacity: 0.3 }) +
    ellipse(x, y, 19, 5.2, { fill: '#ffffff', stroke: INK, sw: 1.8 }) +
    ellipse(x, y + 0.4, 12, 3, { fill: '#eef2f8', stroke: '#5a86d8', sw: 1.4 }) +
    path(`M${x - 14} ${y - 2}q6 -3 12 -3`, { stroke: '#ffffff', sw: 1.4 })
  );
}

/** Crumbs on the plate (after breakfast). */
function crumbs(): string {
  const { x, y } = KI.plate;
  return [[-6, -0.6], [-2, 1], [3, -1], [7, 0.6], [0, -1.4], [-9, 1], [5, 1.6]].map(([dx, dy]) => circle(x + dx, y + dy, 1.3, { fill: '#c8783a', stroke: '#7a4a1a', sw: 0.4 })).join('');
}

/** The knitting basket: the long red-and-yellow scarf (its end trailing
 *  over the rim, needles in it) — or, once it's Kit's, only balls of wool. */
export const BASKET_BOX = { x: 968, y: 262, w: 144, h: 118 };
export function basket(scarfTaken: boolean): string {
  const { x, y } = KI.basket;
  const s: string[] = [];
  s.push(ellipse(x, y + 2, 34, 5, { fill: '#5a2020', opacity: 0.3 }));
  // Its back half, then what's in it, then its front.
  s.push(inked(`M${x - 30} ${y - 30}q30 -10 60 0z`, '#8a5a2a', 1.6));
  /** A knitted band along a path: ink, red, yellow stripes across it. */
  const band = (d: string, w: number) =>
    path(d, { stroke: INK, sw: w + 3.4 }) +
    path(d, { stroke: RED, sw: w }) +
    `<path d="${d}" fill="none" stroke="#ffd34a" stroke-width="${w}" stroke-dasharray="5 7"/>` +
    path(d, { stroke: '#ffffff', sw: 1.2, opacity: 0.35, extra: `transform="translate(-${n1(w / 4)} -${n1(w / 4)})"` });
  if (!scarfTaken) {
    // The pile of scarf in the basket: loops on loops.
    s.push(band(`M${x - 22} ${y - 30}q6 -14 20 -8q14 -10 24 4`, 11));
    s.push(band(`M${x - 18} ${y - 34}q14 -12 30 -2`, 10));
    // …and its long end, over the rim, down to the floor and away along it.
    const end = `M${x + 8} ${y - 36}C${x + 32} ${y - 44} ${x + 42} ${y - 30} ${x + 37} ${y - 12}S${x + 36} ${y + 14} ${x + 56} ${y + 15}S${x + 82} ${y + 8} ${x + 72} ${y + 22}`;
    s.push(ellipse(x + 58, y + 22, 24, 4, { fill: '#5a2020', opacity: 0.25 }));
    s.push(band(end, 12));
    // The fringe at its end.
    const fx = x + 72;
    const fy = y + 22;
    s.push(path(`M${fx - 5} ${fy + 4}l-2 6M${fx - 1} ${fy + 5}l0 7M${fx + 3} ${fy + 5}l2 6M${fx + 7} ${fy + 3}l3 5`, { stroke: INK, sw: 3.4}));
    s.push(path(`M${fx - 5} ${fy + 4}l-2 6M${fx - 1} ${fy + 5}l0 7M${fx + 3} ${fy + 5}l2 6M${fx + 7} ${fy + 3}l3 5`, { stroke: '#ffd34a', sw: 1.8}));
  } else {
    s.push(circle(x - 12, y - 30, 10, { fill: RED, stroke: INK, sw: 1.6 }) + path(`M${x - 20} ${y - 32}q8 -6 16 2M${x - 18} ${y - 26}q8 -4 14 0`, { stroke: '#a32a22', sw: 1.2 }));
    s.push(circle(x + 10, y - 28, 9, { fill: '#ffd34a', stroke: INK, sw: 1.6 }) + path(`M${x + 3} ${y - 30}q7 -6 14 2M${x + 4} ${y - 24}q6 -4 12 0`, { stroke: '#d8a82a', sw: 1.2 }));
  }
  // The needles.
  s.push(path(`M${x - 4} ${y - 30}l-14 -26M${x + 4} ${y - 30}l10 -28`, { stroke: INK, sw: 3 }) + path(`M${x - 4} ${y - 30}l-14 -26M${x + 4} ${y - 30}l10 -28`, { stroke: '#c8ccd4', sw: 1.4 }));
  s.push(circle(x - 18, y - 56, 2.4, { fill: '#f28bb8', stroke: INK, sw: 1 }) + circle(x + 14, y - 58, 2.4, { fill: '#f28bb8', stroke: INK, sw: 1 }));
  // The basket's front: wicker.
  s.push(inked(`M${x - 32} ${y - 30}q32 10 64 0l-6 30q-26 6 -52 0z`, '#c8904a', 2.2));
  for (let k = 0; k < 4; k++) s.push(path(`M${x - 30 + k} ${y - 22 + k * 7}q${30 - k} ${8 - k} ${60 - k * 2} 0`, { stroke: '#8a5a2a', sw: 1.4 }));
  for (let wx = x - 24; wx < x + 26; wx += 8) s.push(path(`M${wx} ${y - 24}v24`, { stroke: '#e0b070', sw: 1.2, opacity: 0.8 }));
  if (!scarfTaken) {
    // Where the end hangs over the front rim, it's in front of the wicker.
    s.push(band(`M${x + 30} ${y - 30}C${x + 40} ${y - 26} ${x + 38} ${y - 18} ${x + 37} ${y - 12}`, 12));
  }
  return s.join('');
}

/** Chapter 2: Grandma's knitting, left on her armchair's cushion (she is at
 *  school with Kit's class). Drawn in room coordinates. */
export const KNIT_BOX = { x: 944, y: 266, w: 58, h: 50 };
export function knitting(): string {
  const s: string[] = [];
  // A knitted piece, green with white stripes, over the front of the seat.
  s.push(inked('M952 282q15 -5 30 0l-1 24q-14 4 -28 0z', '#5ab86a', 1.6));
  for (const y of [289, 295, 301]) s.push(path(`M955 ${y}q12 -2 25 0`, { stroke: '#e8f4e0', sw: 2 }));
  // Its two needles, crossed, with pink knobs.
  const needles = 'M950 278l40 10M951 290l40 -16';
  s.push(path(needles, { stroke: INK, sw: 3 }) + path(needles, { stroke: '#c8ccd4', sw: 1.4 }));
  s.push(circle(990, 288, 2.4, { fill: '#f28bb8', stroke: INK, sw: 1 }) + circle(991, 274, 2.4, { fill: '#f28bb8', stroke: INK, sw: 1 }));
  // A ball of wool, its thread to the knitting.
  s.push(path('M982 300q6 6 8 0', { stroke: '#3a8a4a', sw: 1.4 }));
  s.push(circle(992, 302, 8, { fill: '#5ab86a', stroke: INK, sw: 1.6 }) + path('M986 298q6 -4 12 2M985 304q7 -3 13 2M990 295q-3 7 1 14', { stroke: '#3a8a4a', sw: 1.2 }));
  return s.join('');
}

/** The morning sun through the window: a soft beam onto the floor (FRONT). */
export function sunbeam(): string {
  const { x, y, w, h } = WIN;
  return (
    defs(linear('kiBeam', 0, y, 0, 450, [[0, '#fff6c8', 0.9], [0.6, '#fff0b0', 0.55], [1, '#fff0b0', 0]])) +
    path(`M${x + 6} ${y + 4}L${x + w - 6} ${y + 4}L${x + w - 70} 450L${x - 150} 450Z`, { fill: 'url(#kiBeam)' }) +
    path(`M${x + 4} ${y + h}L${x + w - 4} ${y + h}L${x + w - 54} 420L${x - 110} 420Z`, { fill: '#fff6c8', opacity: 0.25 })
  );
}

// ---- chapter 3: Saturday breakfast (chapter3-spec.md §2.5) ------------------------------------
// Eight o'clock on a Saturday: the plant has grown through the roof and one
// of its tendrils sings at the back window; Grandma's pink watering can waits
// on her chair; the little door under the stairs opens onto the boiler. The
// rest are staging layers for the scenes (the soap, the knitting whirl, the
// woolly trousers and beard, the front door open, the flask).

const PINK = '#f27aa8';
const PINK_SHADE = '#d0588a';
const PINK_LIGHT = '#fbd0e0';
const GOLD = '#f2c230';
const GOLD_SHADE = '#c8901a';
const GOLD_LIGHT = '#ffe680';
const LEAF = '#5ab84a';
const LEAF_LIGHT = '#8ad05a';
const LEAF_SHADE = '#3a7a2a';

/** The plant's tendril at the back window (the frames of the anim
 *  `kitchen-tendril`): it hangs down from above the window, outside, in
 *  front of the garden, and ends in a small yellow flower with a face — a
 *  little copy of the big one on the roof — whose mouth opens and shuts.
 *  The layer lies under the backdrop, so only what is behind the glass
 *  shows. Frame `TENDRIL_BOX`, at its room position. */
export const TENDRIL_BOX = { x: 700, y: 60, w: 150, h: 140 };
/** Where the tendril hangs from, in its frame: it sways round that point. */
export const TENDRIL_PIVOT = { x: 60, y: 0 };
/** The flower's face, in room coordinates. */
export const TENDRIL_FACE = { x: TENDRIL_BOX.x + 58, y: TENDRIL_BOX.y + 112 };

/** A leaf pointing right from its stalk at (0, 0), as long as `k` × 26. */
function plantLeaf(x: number, y: number, rot: number, k: number): string {
  return group(
    [
      inked('M0 0C6 -11 20 -13 27 0C20 11 6 11 0 0Z', LEAF, 1.8),
      path('M2 -1C8 -8 18 -9 24 -1Z', { fill: LEAF_LIGHT, opacity: 0.8 }),
      path('M2 0H23M9 0l4 -4M15 0l4 -4M9 0l4 4M15 0l4 4', { stroke: LEAF_SHADE, sw: 1.1 }),
    ],
    `translate(${x} ${y}) rotate(${rot}) scale(${k})`
  );
}

/** A music note (for the singing flower). */
function note(x: number, y: number, rot: number): string {
  return group(
    [
      path('M3 0V-14l9 -3V-3', { stroke: INK, sw: 1.8 }),
      ellipse(0, 0, 3.6, 2.6, { fill: INK, extra: 'transform="rotate(-20)"' }),
      ellipse(9, -3, 3.6, 2.6, { fill: INK, extra: 'transform="rotate(-20 9 -3)"' }),
    ],
    `translate(${x} ${y}) rotate(${rot})`
  );
}

function tendril(f: number): string {
  const s: string[] = [];
  const cx = 58;
  const cy = 112;
  // The shoot: fat, green, lit from the left, curling down from above.
  const shoot = 'M60 -6C50 20 47 40 57 62S70 90 59 102';
  s.push(path(shoot, { stroke: INK, sw: 15 }), path(shoot, { stroke: LEAF, sw: 11 }));
  s.push(path('M55 -6C45 20 43 40 53 62S65 88 55 100', { stroke: LEAF_LIGHT, sw: 3, opacity: 0.85 }));
  s.push(path('M64 0C54 24 52 44 62 62', { stroke: LEAF_SHADE, sw: 2.4, opacity: 0.6 }));
  // Its leaves and a curly little tendril.
  s.push(plantLeaf(60, 52, -28, 1.1), plantLeaf(54, 70, 200, 1), plantLeaf(64, 86, 18, 0.8));
  const curl = 'M62 78q16 -2 18 8q2 10 -8 10q-6 0 -5 -6q1 -4 5 -3';
  s.push(path(curl, { stroke: INK, sw: 3.6 }), path(curl, { stroke: LEAF_LIGHT, sw: 1.6 }));
  // The flower: yellow petals round an orange face.
  const petals: string[] = [];
  for (let k = 0; k < 10; k++) {
    const a = k * 36 + (f ? 6 : 0);
    petals.push(ellipse(cx, cy - 17, 6.4, 11, { fill: k % 2 ? '#ffd34a' : '#ffe066', stroke: INK, sw: 1.6, extra: `transform="rotate(${a} ${cx} ${cy})"` }));
  }
  s.push(group(petals));
  s.push(circle(cx, cy, 13, { fill: '#f8a23a', stroke: INK, sw: 2 }));
  s.push(path(`M${cx - 9} ${cy - 5}q5 -7 12 -6`, { stroke: '#ffd08a', sw: 2.2, opacity: 0.9 }));
  // The face: eyes shut (it sings with feeling), pink cheeks, the mouth.
  s.push(path(`M${cx - 8} ${cy - 3}q2.6 -3 5.2 0M${cx + 2.8} ${cy - 3}q2.6 -3 5.2 0`, { stroke: INK, sw: 1.6 }));
  s.push(circle(cx - 8, cy + 2, 2.2, { fill: '#ff7a7a', opacity: 0.7 }), circle(cx + 8, cy + 2, 2.2, { fill: '#ff7a7a', opacity: 0.7 }));
  if (f) {
    s.push(ellipse(cx, cy + 5, 4.6, 5.4, { fill: '#8a1a2a', stroke: INK, sw: 1.4 }), ellipse(cx, cy + 8, 2.6, 1.6, { fill: '#ff8aa0' }));
    s.push(note(cx - 36, cy - 30, -12), note(cx - 24, cy - 52, 8));
  } else {
    s.push(ellipse(cx, cy + 4, 2.6, 2, { fill: '#8a1a2a', stroke: INK, sw: 1.2 }));
    s.push(note(cx - 30, cy - 40, 6));
  }
  return s.join('');
}

export const TENDRIL_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `kitchen-tendril-${f}`, width: TENDRIL_BOX.w, height: TENDRIL_BOX.h, svg: tendril(f) }));

/** Bubbles in chapter 3: the same two frames, but with his fins pressed to
 *  his head (over his ears: the plant sings ALL the time) and his eyes
 *  squeezed shut. */
function goldfishEars(f: number): string {
  const tail = f ? 'M10 14L1 6L3 14L1 22Z' : 'M10 14L2 9L4 14L2 19Z';
  return [
    inked(tail, '#f08a2c', 1.4),
    // The far fin, up over the top of his head.
    inked('M26 6q3 -6 8 -4q-2 4 -7 6z', '#e2601a', 1),
    inked('M9 14q4 -9 14 -9q10 0 13 9q-3 9 -13 9q-10 0 -14 -9z', '#ff9a2a', 1.6),
    path('M14 8q4 -5 8 -3', { fill: '#f2701a', stroke: INK, sw: 1.2 }),
    path('M14 11q6 -4 10 -3', { stroke: '#ffd08a', sw: 1.6 }),
    // Squeezed-shut eyes and a wobbly mouth.
    path('M27.4 10.4l3 1.8l-3 1.8', { stroke: INK, sw: 1.4 }),
    path(f ? 'M32.6 17q1.2 -1 2.4 0' : 'M32.6 17.4q1.2 1 2.4 0', { stroke: INK, sw: 1 }),
    // The near fin, pressed to where his ear would be.
    inked('M19 19q-1 -9 4 -14q4 2 2 9q-2 4 -6 5z', '#f2701a', 1.2),
    path('M21 16q0 -5 2.4 -8', { stroke: '#ffd08a', sw: 0.9 }),
    f ? circle(38, 7, 1.6, { stroke: '#ffffff', sw: 0.8 }) : '',
  ].join('');
}

export const FISH_EARS_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `kitchen-bubbles3-${f}`, width: FISH.w, height: FISH.h, svg: goldfishEars(f) }));

/** A green garden hose, coiled on the lawn behind the window (for Wanda's
 *  "Hose", §6.9b: Grandma can see it). Room coordinates. */
export const HOSE_BOX = { x: 724, y: 206, w: 70, h: 34 };
export function gardenHose(): string {
  const s: string[] = [];
  const cx = 750;
  const cy = 226;
  s.push(ellipse(cx + 2, cy + 6, 22, 5, { fill: '#2a6a1a', opacity: 0.35 }));
  // The coils, the outer one first, inked as one hose.
  const coils: [number, number][] = [
    [19, 8],
    [14, 6],
    [9, 4],
  ];
  for (const [rx, ry] of coils) s.push(ellipse(cx, cy, rx, ry, { stroke: INK, sw: 5.6 }));
  for (const [rx, ry] of coils) s.push(ellipse(cx, cy, rx, ry, { stroke: '#3fae4a', sw: 3.2 }));
  for (const [rx, ry] of coils) s.push(path(`M${cx - rx + 2} ${cy - 2}q${rx - 2} ${-ry} ${rx * 1.6} ${-ry * 0.6}`, { stroke: '#a8f0a0', sw: 1, opacity: 0.8 }));
  // The end: out of the coil, across the grass, with a brass nozzle.
  const tail = `M${cx + 18} ${cy + 3}q10 4 18 -2`;
  s.push(path(tail, { stroke: INK, sw: 5.6 }), path(tail, { stroke: '#3fae4a', sw: 3.2 }));
  s.push(inked(`M${cx + 35} ${cy - 2}l6 -3l2 4l-6 3z`, '#e8c050', 1.2));
  return s.join('');
}

/** Grandma's pink watering can with white dots: base centre at (0, 0), the
 *  long spout up to the left, the handle over the top (about 50 × 40). */
function wateringCan(): string {
  return [
    path('M-10 -8L-29 -29', { stroke: INK, sw: 6 }),
    path('M-10 -8L-29 -29', { stroke: PINK, sw: 3.4 }),
    path('M-12 -10L-28 -27', { stroke: PINK_LIGHT, sw: 1, opacity: 0.8 }),
    inked('M-35 -33l7 -4l5 7l-7 4z', PINK_SHADE, 1.6),
    path('M-31.4 -35l4.4 6.4', { stroke: PINK_LIGHT, sw: 1 }),
    path('M-12 -21q5 -19 22 -7', { stroke: INK, sw: 6 }),
    path('M-12 -21q5 -19 22 -7', { stroke: PINK, sw: 3.4 }),
    inked('M-14 -22h24l2 20q0 3 -3 3h-22q-3 0 -3 -3z', PINK, 2.2),
    path('M3 -22h7l2 20q0 3 -3 3h-5z', { fill: PINK_SHADE, opacity: 0.7 }),
    ellipse(-2, -22, 12, 2.6, { fill: PINK_LIGHT, stroke: INK, sw: 1.4 }),
    ...[[-9, -15], [-2, -11], [5, -16], [-9, -6], [-1, -3], [6, -7]].map(([x, y]) => circle(x, y, 2, { fill: '#ffffff' })),
    path('M-11 -18v14', { stroke: '#ffffff', sw: 1.6, opacity: 0.5 }),
  ].join('');
}

/** The can on Grandma's chair, in front of her knitting (until Kit has it). Room coordinates. */
export const CAN_BOX = { x: 914, y: 262, w: 78, h: 54 };
export function canOnChair(): string {
  return ellipse(958, 311, 15, 3, { fill: '#7a2040', opacity: 0.3 }) + group(wateringCan(), 'translate(958 310) scale(0.95)');
}

/** The can in Grandma's hand (arrival staging; the frame's origin is the handle). */
export const CANHAND = { w: 62, h: 48, ox: 37, oy: 12 };
export function canInHand(): string {
  return group(wateringCan(), 'translate(36 45)');
}

/**
 * Chapter 4: Grandma's BIG watering can, held up in both hands towards the
 * leaf while she waters (her `water` pose, whose own little can it covers).
 * The kitchen draws it in front of her and moves it with her. Its frame is
 * set by her feet: they sit at (`fx`, `fy`) of it (outside it, below), and
 * it is drawn facing left at her size under the leaf (`scale`); the room
 * mirrors it when she faces right and scales it with her.
 */
export const GCAN = { w: 104, h: 124, fx: 90, fy: 146, scale: 0.8245 };
/** Its bottom centre from her feet, how far it is tipped up (deg) and its size. */
const GCAN_AT: Pt = [-40, -36];
const GCAN_TIP = 27;
const GCAN_K = 1.22;
/** A point of `wateringCan()` (its own units) from her feet (frame px at `GCAN.scale`). */
function gcanPt(q: Pt): Pt {
  const a = (GCAN_TIP * Math.PI) / 180;
  const x = q[0] * GCAN_K;
  const y = q[1] * GCAN_K;
  return [GCAN_AT[0] + x * Math.cos(a) - y * Math.sin(a), GCAN_AT[1] + x * Math.sin(a) + y * Math.cos(a)];
}
/** From her feet: the face of the rose (the water comes out up here) and the filler hole (a drop falls in). */
export const GCAN_ROSE = gcanPt([-31.5, -33]);
export const GCAN_MOUTH = gcanPt([-2, -22]);
/** From her feet: the can, spout and rose included (the `wateringcan` hotspot). */
export const GCAN_HIT = { x: -64, y: -96, w: 48, h: 68 };
const gcanAt = (p: Pt) => `translate(${n1(p[0] + GCAN.fx)} ${n1(p[1] + GCAN.fy)})`;

export function bigCan(): string {
  const s: string[] = [];
  s.push(group(wateringCan(), `${gcanAt(GCAN_AT)} rotate(${GCAN_TIP}) scale(${GCAN_K})`));
  // Her two hands on it: on the handle, and under its back.
  const hand = (p: Pt) => group(inked('M-3.6 -1.4q0 -3.6 3.6 -3.6q4.4 0 4.4 3.8q0 3.6 -4 3.6q-4 0 -4 -3.8z', SKIN, 1.3) + path('M-1.4 -3.4v3', { stroke: '#d89a78', sw: 0.9 }), gcanAt(p));
  s.push(hand(gcanPt([3, -32])), hand(gcanPt([12, -6])));
  return s.join('');
}

/** The water out of the big can's rose, up at the leaf: a fan and a fountain of drops (2 frames). */
export function bigCanSpray(f: number): string {
  const s: string[] = [];
  const [rx, ry] = GCAN_ROSE;
  const o = (x: number, y: number) => `${n1(rx + x + GCAN.fx)} ${n1(ry + y + GCAN.fy)}`;
  for (const [dx, dy] of [[-7, -12], [1, -15], [8, -12]] as Pt[]) {
    const k = f ? 1.2 : 1;
    s.push(path(`M${o(dx * 0.2, dy * 0.2)}L${o(dx * k, dy * k)}`, { stroke: WATER_BLUE, sw: 2.4 }), path(`M${o(dx * 0.3, dy * 0.3)}L${o(dx * k * 0.8, dy * k * 0.8)}`, { stroke: '#ffffff', sw: 0.9, opacity: 0.8 }));
  }
  const drop = 'M0 -4.4C1.4 -2.2 2.8 -0.6 2.8 1.2A2.8 2.8 0 0 1 -2.8 1.2C-2.8 -0.6 -1.4 -2.2 0 -4.4Z';
  const drops: Pt[] = f ? [[-12, -34], [6, -26], [14, -40], [-4, -48]] : [[-8, -24], [10, -34], [-14, -42], [4, -44]];
  for (const [dx, dy] of drops) s.push(group(path(drop, { fill: WATER_BLUE, stroke: INK, sw: 1 }) + circle(-0.9, 0.4, 0.8, { fill: '#ffffff' }), `translate(${o(dx, dy)}) rotate(${dx * 2})`));
  return s.join('');
}

/** The little door under the stairs open, the boiler at the back: an old
 *  white boiler with a big red switch, HOT WATER: ON (OFF from `c3DadOut`).
 *  In front, the mop and the old ball. Room coordinates. */
export const BOILER_BOX = { x: 26, y: 236, w: 108, h: 108 };
export function boilerOpen(off: boolean): string {
  const s: string[] = [];
  s.push(defs(linear('kiCupboard', 0, 250, 0, 332, [[0, '#4a3020'], [1, '#1e120c']]), radial('kiPilot', 81, 267, 9, [[0, '#fff2a0', 1], [1, '#ff9a20', 0]])));
  // The dark inside, its planks, a cobweb.
  s.push(inked('M60 333V250h50V333z', 'url(#kiCupboard)', 2));
  s.push(path('M60 272H110M60 296H110', { stroke: '#120a06', sw: 1, opacity: 0.6 }));
  s.push(path('M110 251l-12 9M110 251l-5 14M110 251l-16 2M100 252q2 4 6 3M103 258q-3 2 -2 6', { stroke: '#ffffff', sw: 0.7, opacity: 0.55 }));
  // The boiler: white enamel, copper pipes up into the stairs, a gauge.
  s.push(path('M80 256V246M96 256V246', { stroke: INK, sw: 5 }) + path('M80 256V246M96 256V246', { stroke: '#d0783a', sw: 3 }));
  s.push(inked('M70 322V264q0 -8 8 -8h20q8 0 8 8V322z', '#f4f2ea', 2));
  s.push(path('M96 258q8 0 8 8V320h-8z', { fill: '#c8c4b8', opacity: 0.8 }));
  s.push(path('M74 266V316', { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  s.push(circle(81, 267, 4.6, { fill: off ? '#2a3a5a' : '#5a2a0a', stroke: INK, sw: 1.4 }));
  if (!off) s.push(circle(81, 267, 9, { fill: 'url(#kiPilot)' }), path('M81 270q-3 -3 0 -7q3 4 0 7z', { fill: '#ffd040', stroke: '#e86a10', sw: 0.8 }));
  s.push(circle(97, 267, 5, { fill: '#ffffff', stroke: INK, sw: 1.4 }) + line([97, 267], off ? [94, 270] : [100, 263], RED, 1.4));
  // The switch: HOT WATER, a big red lever, ON or OFF.
  s.push(inked('M71 277h34v31h-34z', '#fbf8ee', 1.6));
  s.push(rect(71, 277, 34, 9, { fill: RED, stroke: INK, sw: 1.2 }));
  s.push(text(88, 284, 'HOT WATER', { size: 5.2, fill: '#ffffff' }));
  const tip: Pt = off ? [80, 305] : [80, 289];
  s.push(circle(80, 297, 4.4, { fill: '#3a3a44', stroke: INK, sw: 1.2 }));
  s.push(line([80, 297], tip, INK, 3.6) + line([80, 297], tip, CHROME, 1.6));
  s.push(circle(tip[0], tip[1], 3.8, { fill: RED, stroke: INK, sw: 1.2 }) + circle(tip[0] - 1, tip[1] - 1.2, 1.2, { fill: '#ff9a8a' }));
  s.push(text(off ? 95.6 : 95, 300.6, off ? 'OFF' : 'ON', { size: off ? 6.2 : 7.6, fill: off ? RED : '#2a9a3a' }));
  // The mop, leaning; the old ball (a bit flat).
  s.push(path('M64 258L72 324', { stroke: INK, sw: 4.4 }) + path('M64 258L72 324', { stroke: WOOD_LIGHT, sw: 2.4 }));
  s.push(inked(blob([[62, 324], [74, 318], [84, 326], [80, 333], [64, 333]]), '#c8c0b0', 1.6));
  s.push(path('M66 326l-2 7M70 325l0 8M74 324l2 9M78 326l2 7', { stroke: '#8a8070', sw: 1.2 }));
  s.push(ellipse(99, 326, 9, 7.4, { fill: '#e84a3a', stroke: INK, sw: 1.6 }));
  s.push(path('M91 325q8 -5 16 0M95 320q4 6 3 13', { stroke: '#ffffff', sw: 2.2 }));
  s.push(circle(96, 322, 1.6, { fill: '#ffb0a0' }));
  // The door, swung open towards us on its hinges at the left.
  s.push(ellipse(46, 340, 16, 3, { fill: '#5a2020', opacity: 0.25 }));
  s.push(inked('M60 250L36 242V341L60 334Z', '#e2b878', 2));
  s.push(path('M56 258L40 253V331L56 327Z', { stroke: '#b98a4a', sw: 1.4 }));
  s.push(path('M48 279q-3 -6 -6 -2q-2 5 6 12q7 -6 6 -11q-2 -5 -6 1z', { fill: '#7a4a2a', stroke: INK, sw: 1 }));
  s.push(circle(40, 296, 2.4, { fill: '#c8a040', stroke: INK, sw: 1 }));
  return s.join('');
}

/** Dad's lemon soap, sliding (frame 34×26, centre at its middle). */
export const SOAP_BOX = { w: 34, h: 26 };
export function soapBar(): string {
  return [
    ellipse(17, 19, 13, 5.6, { fill: '#e0b020', stroke: INK, sw: 1.8 }),
    ellipse(17, 16, 13, 5.6, { fill: '#ffe066', stroke: INK, sw: 1.8 }),
    path('M8 14q6 -3 13 -2', { stroke: '#fff8c8', sw: 1.6 }),
    inked('M13 16q0 -3 4.4 -3q4.4 0 4.4 3q0 3 -4.4 3q-4.4 0 -4.4 -3z', '#f8d020', 1),
    path('M18 13q2 -3 4.4 -1.6q-2 1.6 -4.4 1.6z', { fill: '#5ab83a', stroke: INK, sw: 0.6 }),
    circle(28, 6, 4, { fill: '#e8f6ff', stroke: '#7ab8e0', sw: 1, opacity: 0.85 }),
    path('M26.4 4.4q1 -1.2 2.6 -1', { stroke: '#ffffff', sw: 1 }),
  ].join('');
}

/** Gold wool loops flying round Grandma as she knits (frame 150×130, centre at its middle; it spins). */
export const KNITFLY_BOX = { w: 150, h: 130 };
export function knitFly(): string {
  const s: string[] = [];
  const cx = KNITFLY_BOX.w / 2;
  const cy = KNITFLY_BOX.h / 2;
  const r = rng(77);
  const loop = 'M0 0q7 -12 14 -3q4 9 -7 9q-7 -2 -2 -9q5 -6 12 0';
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + r() * 0.3;
    const rad = k % 2 ? 50 : 40;
    const x = n1(cx + Math.cos(a) * rad);
    const y = n1(cy + Math.sin(a) * rad * 0.8);
    const rot = Math.round((a * 180) / Math.PI + 90);
    s.push(group([path(loop, { stroke: INK, sw: 5 }), path(loop, { stroke: k % 3 ? GOLD : GOLD_LIGHT, sw: 2.8 })], `translate(${x} ${y}) rotate(${rot})`));
  }
  // Speed lines and sparkles.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.4;
    const x0 = cx + Math.cos(a) * 58;
    const y0 = cy + Math.sin(a) * 46;
    const x1 = cx + Math.cos(a + 0.5) * 62;
    const y1 = cy + Math.sin(a + 0.5) * 50;
    s.push(path(`M${n1(x0)} ${n1(y0)}Q${n1(cx + Math.cos(a + 0.25) * 66)} ${n1(cy + Math.sin(a + 0.25) * 54)} ${n1(x1)} ${n1(y1)}`, { stroke: '#ffffff', sw: 2, opacity: 0.8 }));
  }
  for (const [x, y] of [[cx - 30, cy - 46], [cx + 44, cy - 20], [cx - 50, cy + 24], [cx + 20, cy + 46]] as Pt[]) {
    s.push(path(`M${x} ${y - 6}l1.6 4.4l4.4 1.6l-4.4 1.6l-1.6 4.4l-1.6 -4.4l-4.4 -1.6l4.4 -1.6z`, { fill: GOLD_LIGHT, stroke: INK, sw: 0.8 }));
  }
  return s.join('');
}

/** The woolly gold trousers (frame 56×56, centre at its middle): knitted,
 *  with a pink patch where the hole was. */
export const WOOLLY_BOX = { w: 56, h: 56 };
export function woollyTrousers(): string {
  const legs = 'M12 12L7 52h16l5 -25l5 25h16l-5 -40z';
  const s: string[] = [inked(legs, GOLD, 2.2)];
  s.push(`<clipPath id="kiWool"><path d="${legs}"/></clipPath>`);
  const stitch: string[] = [];
  for (let y = 16; y < 54; y += 5) for (let x = 7; x < 50; x += 5) stitch.push(`M${x} ${y}l2.5 3l2.5 -3`);
  s.push(group([path(stitch.join(''), { stroke: GOLD_SHADE, sw: 1 }), path('M30 12h20v42h-20z', { fill: GOLD_SHADE, opacity: 0.35 })], undefined, 'clip-path="url(#kiWool)"'));
  s.push(path(legs, { stroke: INK, sw: 2.2 }));
  s.push(inked('M10 6h36v8h-36z', GOLD_SHADE, 2));
  for (let x = 13; x < 45; x += 4) s.push(path(`M${x} 7v6`, { stroke: GOLD_LIGHT, sw: 1 }));
  s.push(inked('M22 26q6 -6 12 0q2 7 -6 9q-8 -2 -6 -9z', '#f28bb8', 1.4));
  s.push(path('M24 28l8 4M32 27l-7 5', { stroke: '#cf6596', sw: 0.9 }));
  s.push(path('M13 18l-3 28', { stroke: GOLD_LIGHT, sw: 1.6, opacity: 0.8 }));
  return s.join('');
}

/** Grandma's woolly gold beard with its two ear loops (frame 50×46, centre at its middle). */
export const BEARD_BOX = { w: 50, h: 46 };
export function woollyBeard(): string {
  const beard = 'M6 10q0 28 19 33q19 -5 19 -33q-6 9 -19 9q-13 0 -19 -9z';
  const s: string[] = [];
  s.push(path('M7 10q-5 -10 3 -9M43 10q5 -10 -3 -9', { stroke: INK, sw: 3.4 }) + path('M7 10q-5 -10 3 -9M43 10q5 -10 -3 -9', { stroke: GOLD, sw: 1.6 }));
  s.push(inked(beard, GOLD, 2.2));
  const r = rng(41);
  for (let k = 0; k < 9; k++) {
    const x = 11 + r() * 28;
    const y = 18 + r() * 18;
    s.push(path(`M${n1(x)} ${n1(y)}q3 -3 5 0q1 3 -2 3`, { stroke: GOLD_SHADE, sw: 1.2 }));
  }
  s.push(path('M28 22q6 6 4 16', { fill: 'none', stroke: GOLD_SHADE, sw: 3, opacity: 0.5 }));
  s.push(path('M12 16q4 4 10 4', { stroke: GOLD_LIGHT, sw: 1.6 }));
  return s.join('');
}

/** The front door open: the sunny street outside and the door swung in
 *  towards us (Wanda rings, §6.6b). Room coordinates. */
export const DOOROPEN_BOX = { x: 1108, y: 136, w: 160, h: 230 };
export function doorOpen(): string {
  const { x: dx, y: dy, w: dw } = KI.door;
  const s: string[] = [];
  s.push(defs(linear('kiStreet', 0, dy, 0, BASE, [[0, '#6ac0f0'], [0.55, '#c8ecff'], [1, '#e8f4e8']])));
  s.push(`<clipPath id="kiDoorway"><path d="M${dx} ${dy}H${dx + dw}V${BASE}H${dx}Z"/></clipPath>`);
  const out: string[] = [];
  out.push(rect(dx, dy, dw, BASE - dy, { fill: 'url(#kiStreet)' }));
  out.push(path(puff(dx + 30, dy + 22, 16, 5, 4, 51), { fill: '#ffffff', opacity: 0.9 }));
  // The house across the street: red bricks, a white window, a blue door.
  out.push(inked(`M${dx - 4} 206H${dx + dw + 4}V300H${dx - 4}Z`, '#c8604a', 1.6));
  for (let y = 214; y < 300; y += 8) out.push(path(`M${dx} ${y}H${dx + dw}`, { stroke: '#a8402a', sw: 1, opacity: 0.6 }));
  out.push(inked(`M${dx + 12} 222h28v26h-28z`, '#cfe8f4', 1.6) + path(`M${dx + 26} 222v26M${dx + 12} 235h28`, { stroke: '#ffffff', sw: 2 }));
  out.push(inked(`M${dx + 54} 246h24v54h-24z`, '#3a6ab8', 1.6) + circle(dx + 74, 274, 1.6, { fill: '#e8c050' }));
  out.push(inked(`M${dx - 4} 198H${dx + dw + 4}V206H${dx - 4}Z`, '#5a3a3a', 1.4));
  // The pavement, the kerb, the sun on it.
  out.push(rect(dx, 300, dw, BASE - 300, { fill: '#c8c4bc' }));
  out.push(path(`M${dx} 312H${dx + dw}`, { stroke: '#8a867e', sw: 2 }));
  out.push(path(`M${dx + 30} 300l-8 34M${dx + 64} 300l-4 34`, { stroke: '#a8a49c', sw: 1.2 }));
  out.push(rect(dx, dy, dw, BASE - dy, { fill: '#fff4c0', opacity: 0.18 }));
  s.push(group(out, undefined, 'clip-path="url(#kiDoorway)"'));
  // The sunlight falling in across the doormat.
  s.push(path(`M${dx} ${BASE}H${dx + dw}L${dx + dw + 14} 362H${dx - 18}Z`, { fill: '#fff6c8', opacity: 0.45 }));
  // The door, open towards us on its hinges at the left: its inside face.
  const leaf = `M${dx} ${dy}L${dx - 42} ${dy - 12}V${BASE + 12}L${dx} ${BASE}Z`;
  s.push(inked(leaf, GREEN, 2.6));
  s.push(path(`M${dx - 6} ${dy + 10}L${dx - 34} ${dy + 2}V${dy + 84}L${dx - 6} ${dy + 88}ZM${dx - 6} ${dy + 104}L${dx - 34} ${dy + 100}V${dy + 178}L${dx - 6} ${dy + 178}Z`, { stroke: GREEN_SHADE, sw: 2.2 }));
  s.push(path(`M${dx - 38} ${dy - 4}V${BASE + 6}`, { stroke: GREEN_LIGHT, sw: 2.4, opacity: 0.7 }));
  s.push(circle(dx - 34, 238, 4, { fill: '#e8c050', stroke: INK, sw: 1.4 }));
  s.push(inked(`M${dx - 30} 258l18 2v8l-18 -2z`, '#e8c050', 1.4));
  return s.join('');
}

/** Grandma's tartan flask, open (frame 36×56, centre at its middle): the
 *  tea with honey steams out of it. */
export const FLASK_BOX = { w: 36, h: 56 };
export function flaskOpen(): string {
  const BODY = 'M6 20q0 -3 3 -3h18q3 0 3 3v28q0 5 -5 5h-14q-5 0 -5 -5z';
  return [
    `<clipPath id="kiFlask"><path d="${BODY}"/></clipPath>`,
    path(BODY, { fill: RED }),
    group(
      [
        path('M2 26h32M2 41h32', { stroke: '#1e3a5a', sw: 4, opacity: 0.75 }),
        path('M13 14v42M23 14v42', { stroke: '#1e3a5a', sw: 4, opacity: 0.6 }),
        path('M2 32h32M2 47h32M18 14v42', { stroke: '#ffd34a', sw: 1, opacity: 0.85 }),
        path('M23 15h9v42h-9z', { fill: '#7a1a1a', opacity: 0.35 }),
        path('M10 21v26', { stroke: '#ffffff', sw: 2, opacity: 0.5 }),
      ],
      undefined,
      'clip-path="url(#kiFlask)"'
    ),
    path(BODY, { stroke: INK, sw: 2.2 }),
    // The open neck: a silver ring, the dark tea inside, the steam.
    inked('M10 12h16v6h-16z', CHROME, 1.8),
    ellipse(18, 12, 8, 2.4, { fill: '#5a3a1a', stroke: INK, sw: 1.4 }),
    path('M14 9q-3 -4 1 -7M21 9q3 -3 0 -7', { stroke: '#ffffff', sw: 2, opacity: 0.8 }),
  ].join('');
}

// ---- inventory icons (64×48) -------------------------------------------------------------------

const shadow = (cx: number, rx: number) => ellipse(cx, 42, rx, 3.2, { fill: '#000000', opacity: 0.28 });

/** Fifty pence: the seven-sided silver coin, a big 50. */
function iconFiftyPence(): string {
  const pts: Pt[] = [];
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI / 2 + (k / 7) * Math.PI * 2;
    pts.push([Math.cos(a) * 17, Math.sin(a) * 17]);
  }
  // Curved sides: each edge bows out a little.
  let d = `M${n1(pts[0][0])} ${n1(pts[0][1])}`;
  for (let k = 0; k < 7; k++) {
    const a = pts[k];
    const b = pts[(k + 1) % 7];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    d += `Q${n1(mx * 1.12)} ${n1(my * 1.12)} ${n1(b[0])} ${n1(b[1])}`;
  }
  return [
    shadow(32, 17),
    group(
      [
        path(d + 'Z', { fill: '#cfd4dc', stroke: INK, sw: 2.4 }),
        path(d + 'Z', { stroke: '#eef0f4', sw: 1, extra: 'transform="scale(0.86)"' }),
        path('M-9 -8A12 12 0 0 1 4 -13', { stroke: '#ffffff', sw: 2 }),
        text(0, 6.5, '50', { size: 16, fill: '#5a5e68' }),
        text(0, 13, 'PENCE', { size: 4.4, fill: '#7a7e88' }),
      ],
      'translate(32 23) rotate(-10)'
    ),
  ].join('');
}

/** The scarf, folded into a loop with both ends hanging down: red with
 *  yellow diagonal stripes (like the tie), a fringe on each end. Each piece
 *  is filled, striped (clipped) and shaded first, inked last. */
function iconScarf(): string {
  const YEL = '#ffd34a';
  const stripes = Array.from({ length: 13 }, (_, k) => path(`M${-20 + k * 7} 0l22 48`, { stroke: YEL, sw: 3 })).join('');
  const piece = (d: string, id: string, fill: string, shade: string) =>
    path(d, { fill, extra: 'fill-rule="evenodd"' }) +
    `<clipPath id="${id}"><path d="${d}" clip-rule="evenodd"/></clipPath>` +
    group([stripes, shade], undefined, `clip-path="url(#${id})"`) +
    path(d, { stroke: INK, sw: 2.2, extra: 'fill-rule="evenodd"' });
  /** A fringe of short tassels below the edge from (x0,y) to (x1,y). */
  const fringe = (x0: number, x1: number, y: number) => {
    const xs = [0, 1, 2, 3].map((k) => x0 + ((x1 - x0) * (k + 0.5)) / 4);
    const d = xs.map((x) => `M${n1(x)} ${y}v4.4`).join('');
    return path(d, { stroke: INK, sw: 3.6 }) + xs.map((x, k) => path(`M${n1(x)} ${y}v4.4`, { stroke: k % 2 ? YEL : RED, sw: 1.8 })).join('');
  };
  // The loop: its inside (dark), then the front of the loop over it.
  const back = 'M12 15a20 8.4 0 1 0 40 0a20 8.4 0 1 0 -40 0Z';
  const front = 'M12 15A20 8.4 0 0 0 52 15L43 13.2A11 4 0 0 1 21 13.2Z';
  // The two ends: the left one hangs behind, the right one crosses over it.
  const endL = 'M17 19Q23 22 29 22.6Q28.4 31 28.6 37.6L16.4 37.6Q15.6 28 17 19Z';
  const endR = 'M28 21.6Q35 21.6 41 19.6Q43.4 28.6 48.4 35.6L37.6 39.2Q34.6 29.6 28 21.6Z';
  return [
    shadow(32, 21),
    path(back, { fill: RED_SHADE, stroke: INK, sw: 2.2 }),
    ellipse(32, 13.2, 11, 4, { fill: '#5a1410' }),
    piece(front, 'icScF', RED, path('M14 18q18 9 36 0V26H14Z', { fill: '#7a1e18', opacity: 0.28 })),
    fringe(16.4, 28.6, 37.6),
    piece(endL, 'icScL', RED, path('M24 20V40H32V20Z', { fill: '#7a1e18', opacity: 0.3 })),
    group(fringe(0, 11, 0), 'translate(37.6 39.2) rotate(-18)'),
    piece(endR, 'icScR', RED, path('M42 18L52 38H44L37 20Z', { fill: '#7a1e18', opacity: 0.3 })),
    path('M15.6 17.8q3 2.4 6.4 3.4M19 25.6v8', { stroke: '#ff9a8a', sw: 1.6, opacity: 0.9 }),
    path('M31 24.4q2.6 3.6 4.4 8', { stroke: '#ff9a8a', sw: 1.6, opacity: 0.9 }),
  ].join('');
}

/** A white plate with a blue rim. */
function iconPlate(): string {
  return [
    shadow(32, 22),
    ellipse(32, 26, 24, 13, { fill: '#ffffff', stroke: INK, sw: 2.4 }),
    ellipse(32, 26, 16, 8, { stroke: '#5a86d8', sw: 1.8 }),
    ellipse(32, 26.6, 15, 7.4, { fill: '#f0f4f8' }),
    path('M14 22q6 -6 16 -7', { stroke: '#ffffff', sw: 2, opacity: 0.9 }),
  ].join('');
}

export const KITCHEN_ICONS: SvgImageAsset[] = [
  { key: 'icon-fiftypence', width: 64, height: 48, svg: iconFiftyPence() },
  { key: 'icon-scarf', width: 64, height: 48, svg: iconScarf() },
  { key: 'icon-plate', width: 64, height: 48, svg: iconPlate() },
];


// ---- chapter 4: One Drop, five o'clock in the rain (chapter4-spec.md §2.6) ------------------
// The chapter-3 kitchen at five on a rainy Monday: a grey garden behind the
// streaming glass, the plant's tendril asleep at the window, and the bottom of
// the Green Lift — a fresh green shoot out of the old wet spot in the
// ceiling, ending in one big heart-shaped leaf with ONE drop at its tip.
// Grandpa's party things (plates, the party box, his dusty old armchair),
// the finale's staging (purple puffs, a star, the book, the splosh) and the
// greener kitchen after the end. Everything in room coordinates.

const WET = '#9ad0ec';
const WET_LIGHT = '#e4f6ff';
const DUST_GREY = '#a8a49c';
const DUST_DARK = '#7e7a72';
const PURPLE = '#9a5ad8';
const PURPLE_LIGHT = '#d0a8f8';
const PURPLE_SHADE = '#6a3aa8';

/** The garden in the rain, behind the glass (in place of the sunny one). */
export const RAIN_BOX = { x: WIN.x - 12, y: WIN.y - 12, w: WIN.w + 24, h: WIN.h + 24 };
export function rainGarden(): string {
  const { x, y, w, h } = RAIN_BOX;
  const s: string[] = [];
  s.push(defs(linear('kiRainSky', 0, y, 0, y + h, [[0, '#5e6c86'], [0.55, '#8a98ae'], [1, '#6c7a74']])));
  s.push(rect(x, y, w, h, { fill: 'url(#kiRainSky)' }));
  // Low clouds, the neighbours' roofs, a wet hedge, the apple tree, a puddle.
  s.push(path(puff(x + 60, y + 18, 70, 18, 7, 41), { fill: '#4e5a70', opacity: 0.7 }));
  s.push(path(puff(x + 170, y + 26, 80, 16, 7, 43), { fill: '#56627a', opacity: 0.6 }));
  s.push(inked(`M${x} ${y + 92}l30 -18l34 18v30h-64z`, '#6a5a6a', 1.6) + inked(`M${x + 150} ${y + 96}l26 -16l30 16v26h-56z`, '#5a5068', 1.6));
  s.push(rect(x + 10, y + 100, 10, 10, { fill: '#e8d070', opacity: 0.8 }) + rect(x + 166, y + 102, 9, 9, { fill: '#e8d070', opacity: 0.7 }));
  s.push(path(puff(x + 110, y + 112, 140, 20, 12, 47), { fill: '#3e5a46', stroke: INK, sw: 1.6 }));
  s.push(rect(x, y + 118, w, h - 118, { fill: '#4e6a4a' }));
  s.push(inked(`M${x + 128} ${y + 132}V${y + 80}q-4 -10 -14 -16M${x + 128} ${y + 92}q10 -8 20 -10`, 'none', 4));
  s.push(path(puff(x + 132, y + 58, 40, 28, 9, 53), { fill: '#46684a', stroke: INK, sw: 2 }));
  s.push(path(puff(x + 126, y + 50, 26, 16, 7, 59), { fill: '#5a7c5a', opacity: 0.8 }));
  s.push(ellipse(x + 70, y + 140, 34, 5, { fill: '#8aa0b8', stroke: '#3a4a5a', sw: 1 }) + path(`M${x + 50} ${y + 139}q10 -3 22 0`, { stroke: WET_LIGHT, sw: 1.2, opacity: 0.8 }));
  return s.join('');
}

/** Rain streaks behind the glass: twice as tall as the window, an ambient slides them down. */
export const STREAK_BOX = { x: RAIN_BOX.x, y: RAIN_BOX.y - RAIN_BOX.h, w: RAIN_BOX.w, h: RAIN_BOX.h * 2 };
export function rainStreaks(): string {
  const r = rng(61);
  const { x, y, w, h } = STREAK_BOX;
  const s: string[] = [];
  for (let k = 0; k < 90; k++) {
    const sx = x + r() * w;
    const sy = y + r() * h;
    const len = 10 + r() * 14;
    s.push(line([n1(sx), n1(sy)], [n1(sx - len * 0.22), n1(sy + len)], k % 3 ? '#dce8f4' : '#ffffff', k % 4 ? 1 : 1.6, 0.55 + r() * 0.3));
  }
  return s.join('');
}

/** Drops and trickles on the glass itself (over the backdrop, inside the window). */
export function glassDrops(): string {
  const r = rng(67);
  const s: string[] = [];
  for (let k = 0; k < 22; k++) {
    const dx = WIN.x + 8 + r() * (WIN.w - 16);
    const dy = WIN.y + 8 + r() * (WIN.h - 20);
    const rr = 1.4 + r() * 2.2;
    if (k % 4 === 0) s.push(path(`M${n1(dx)} ${n1(dy)}q${n1(r() * 4 - 2)} 12 0 ${n1(18 + r() * 16)}`, { stroke: WET_LIGHT, sw: 1.4, opacity: 0.5 }));
    s.push(ellipse(dx, dy, rr, rr * 1.2, { fill: WET, stroke: '#5a7a9a', sw: 0.6, opacity: 0.8 }) + circle(dx - rr * 0.3, dy - rr * 0.4, rr * 0.35, { fill: '#ffffff', opacity: 0.9 }));
  }
  return s.join('');
}

/** The tendril at the window, asleep (chapter 4): it hangs limp, its leaves
 *  droop, the flower nods with its eyes shut and a little "z". Awake (after
 *  the end): the same, but in its face one big green eye, sleepy and
 *  half-lidded. Frame `TENDRIL_BOX`, at its room position (as `tendril`). */
export function tendrilSleep(awake: boolean): string {
  const s: string[] = [];
  const cx = 58;
  const cy = 112;
  const shoot = 'M60 -6C52 22 50 44 58 66S64 92 58 100';
  s.push(path(shoot, { stroke: INK, sw: 15 }), path(shoot, { stroke: LEAF, sw: 11 }));
  s.push(path('M55 -6C47 22 45 44 53 66S59 90 53 98', { stroke: LEAF_LIGHT, sw: 3, opacity: 0.8 }));
  s.push(path('M64 0C56 24 54 46 62 66', { stroke: LEAF_SHADE, sw: 2.4, opacity: 0.6 }));
  // Its leaves hang straight down: asleep.
  s.push(plantLeaf(60, 50, 72, 1.05), plantLeaf(54, 66, 110, 0.95), plantLeaf(63, 84, 80, 0.8));
  const curl = 'M62 80q10 6 8 16q-2 8 -8 4q-3 -3 1 -6';
  s.push(path(curl, { stroke: INK, sw: 3.6 }), path(curl, { stroke: LEAF_LIGHT, sw: 1.6 }));
  // The flower nods a little (tilted), its petals drooping.
  const petals: string[] = [];
  for (let k = 0; k < 10; k++) {
    const a = k * 36 + 14;
    petals.push(ellipse(cx, cy - 16, 6, 11.4, { fill: k % 2 ? '#f2c84a' : '#f8d860', stroke: INK, sw: 1.6, extra: `transform="rotate(${a} ${cx} ${cy})"` }));
  }
  const face: string[] = [group(petals), circle(cx, cy, 13, { fill: '#f0983a', stroke: INK, sw: 2 })];
  face.push(path(`M${cx - 9} ${cy - 5}q5 -7 12 -6`, { stroke: '#ffd08a', sw: 2.2, opacity: 0.8 }));
  if (awake) {
    // One big green eye, half-lidded: sleepy, never staring.
    face.push(ellipse(cx, cy + 1, 9.6, 8.4, { fill: '#ffffff', stroke: INK, sw: 1.8 }));
    face.push(circle(cx + 1, cy + 3, 5.2, { fill: '#4ab84a', stroke: INK, sw: 1.2 }) + circle(cx + 1, cy + 3, 2.4, { fill: '#10201a' }) + circle(cx - 0.6, cy + 1.6, 1.1, { fill: '#ffffff' }));
    face.push(inked(`M${cx - 10.4} ${cy + 1}C${cx - 9} ${cy - 10} ${cx + 9} ${cy - 10} ${cx + 10.4} ${cy + 1}C${cx + 5} ${cy - 1.4} ${cx - 5} ${cy - 1.4} ${cx - 10.4} ${cy + 1}Z`, '#e88a30', 1.6));
    face.push(path(`M${cx - 8} ${cy - 1}l-3 -3M${cx} ${cy - 2}v-4M${cx + 8} ${cy - 1}l3 -3`, { stroke: INK, sw: 1.2 }));
  } else {
    face.push(path(`M${cx - 8} ${cy - 1}q2.6 2.4 5.2 0M${cx + 2.8} ${cy - 1}q2.6 2.4 5.2 0`, { stroke: INK, sw: 1.6 }));
    face.push(circle(cx - 8, cy + 3, 2.2, { fill: '#ff7a7a', opacity: 0.6 }), circle(cx + 8, cy + 3, 2.2, { fill: '#ff7a7a', opacity: 0.6 }));
    face.push(ellipse(cx, cy + 6, 2.2, 1.4, { fill: '#8a1a2a', stroke: INK, sw: 1 }));
    face.push(text(cx - 26, cy - 22, 'z', { size: 10, fill: '#ffffff', stroke: INK, sw: 2.4 }) + text(cx - 36, cy - 34, 'z', { size: 7, fill: '#ffffff', stroke: INK, sw: 2 }));
  }
  s.push(group(face, `rotate(14 ${cx} ${cy - 14})`));
  return s.join('');
}

/** The eye shut (a blink, a wink): over the awake tendril's eye, same frame and tilt. */
export function tendrilLid(): string {
  const cx = 58;
  const cy = 112;
  return group(
    [
      inked(`M${cx - 10.4} ${cy + 1}C${cx - 9} ${cy - 10} ${cx + 9} ${cy - 10} ${cx + 10.4} ${cy + 1}C${cx + 9} ${cy + 10} ${cx - 9} ${cy + 10} ${cx - 10.4} ${cy + 1}Z`, '#e88a30', 1.6),
      path(`M${cx - 9} ${cy + 3}q9 6 18 0`, { stroke: INK, sw: 1.6 }),
      path(`M${cx - 6} ${cy + 5}l-2 3M${cx} ${cy + 6}v3M${cx + 6} ${cy + 5}l2 3`, { stroke: INK, sw: 1.1 }),
    ],
    `rotate(14 ${cx} ${cy - 14})`
  );
}

/** Where the shoot comes out of the old wet spot, and where its leaf hangs from. */
export const SHOOT_JOINT = { x: 674, y: 70 };
export const SHOOT_BOX = { x: 648, y: 0, w: 60, h: 80 };
/** The Green Lift's bottom end: out of a crack in the ceiling, down to y 70. */
export function shoot4(): string {
  const s: string[] = [];
  // The crack and the old water stain round it.
  s.push(path(blob([[662, 16], [696, 14], [702, 26], [686, 34], [664, 30]]), { fill: '#8a7a4a', opacity: 0.25 }));
  s.push(path('M664 22l6 -4l5 5l6 -6l6 5l8 -3', { stroke: INK, sw: 1.6 }));
  const stem = `M678 16C686 32 666 48 ${SHOOT_JOINT.x} ${SHOOT_JOINT.y}`;
  s.push(path(stem, { stroke: INK, sw: 13 }), path(stem, { stroke: LEAF, sw: 9 }));
  s.push(path('M675 18C682 32 663 47 671 66', { stroke: LEAF_LIGHT, sw: 2.6, opacity: 0.9 }));
  s.push(path('M682 20C688 34 670 50 678 66', { stroke: LEAF_SHADE, sw: 2, opacity: 0.6 }));
  // Plaster crumbs round the stem, and a little curly side tendril.
  s.push(circle(668, 26, 1.6, { fill: '#f4ead0', stroke: INK, sw: 0.8 }) + circle(690, 28, 1.2, { fill: '#f4ead0', stroke: INK, sw: 0.8 }));
  const curl = 'M680 38q14 -2 14 8q0 8 -7 6q-4 -2 -1 -5';
  s.push(path(curl, { stroke: INK, sw: 3.4 }), path(curl, { stroke: LEAF_LIGHT, sw: 1.4 }));
  return s.join('');
}

/** The leaf's frame: the joint is its pivot (the bend while somebody sits on it). */
export const LEAF_BOX = { x: 640, y: 50, w: 96, h: 72 };
/** ONE big heart-shaped leaf (650–720, 60–110), its tip at (690, 112). */
export function leaf4(): string {
  const { x: jx, y: jy } = SHOOT_JOINT;
  const heart = `M${jx} ${jy}C${jx - 10} ${jy - 14} ${jx - 30} ${jy - 6} ${jx - 24} ${jy + 12}C${jx - 18} ${jy + 28} ${jx + 4} ${jy + 36} ${jx + 16} ${jy + 42}C${jx + 26} ${jy + 32} ${jx + 48} ${jy + 20} ${jx + 44} ${jy + 2}C${jx + 40} ${jy - 12} ${jx + 14} ${jy - 12} ${jx} ${jy}Z`;
  const s: string[] = [];
  s.push(path(heart, { fill: LEAF_SHADE, extra: 'transform="translate(2 3)"', opacity: 0.35 }));
  s.push(inked(heart, LEAF, 2.6));
  // The lit upper half (it faces the lamp), the midrib and its veins.
  s.push(path(`M${jx - 2} ${jy + 2}C${jx - 14} ${jy - 8} ${jx - 26} ${jy} ${jx - 20} ${jy + 12}C${jx - 14} ${jy + 22} ${jx} ${jy + 28} ${jx + 12} ${jy + 34}C${jx + 22} ${jy + 22} ${jx + 40} ${jy + 14} ${jx + 38} ${jy + 2}C${jx + 32} ${jy - 8} ${jx + 12} ${jy - 6} ${jx - 2} ${jy + 2}Z`, { fill: LEAF_LIGHT, opacity: 0.55 }));
  s.push(path(`M${jx} ${jy + 1}Q${jx + 6} ${jy + 22} ${jx + 16} ${jy + 41}`, { stroke: LEAF_SHADE, sw: 2.2 }));
  for (const [a, b, c2, d] of [[3, 10, -14, 6], [6, 18, -12, 20], [9, 26, -2, 30], [4, 12, 26, 6], [8, 20, 30, 14], [11, 28, 24, 26]] as number[][]) {
    s.push(path(`M${jx + a} ${jy + b}q${c2 / 2} -3 ${c2} ${d - b}`, { stroke: LEAF_SHADE, sw: 1.2, opacity: 0.8 }));
  }
  s.push(path(`M${jx - 20} ${jy - 2}q6 -6 14 -4`, { stroke: '#ffffff', sw: 2, opacity: 0.6 }));
  return s.join('');
}

/** ONE big glittering drop at the leaf's tip (its frame; the drop hangs at (690, 118)). */
export const DROP_BOX = { x: 678, y: 104, w: 24, h: 30 };
export function drop4(): string {
  const c = 690;
  const s: string[] = [];
  s.push(inked(`M${c} 110C${c + 3} 116 ${c + 8} 120 ${c + 8} 125C${c + 8} 130 ${c + 4} 132 ${c} 132C${c - 4} 132 ${c - 8} 130 ${c - 8} 125C${c - 8} 120 ${c - 3} 116 ${c} 110Z`, WET, 1.8));
  s.push(path(`M${c + 5} 124q1 4 -3 6`, { stroke: '#5a8ab0', sw: 1.6, opacity: 0.7 }));
  s.push(ellipse(c - 3, 122, 2, 3, { fill: '#ffffff', opacity: 0.95 }) + circle(c + 2, 128, 1, { fill: '#ffffff', opacity: 0.8 }));
  // A glint: a little four-point star.
  s.push(path(`M${c - 6} 113l1 3l3 1l-3 1l-1 3l-1 -3l-3 -1l3 -1z`, { fill: '#ffffff', stroke: '#8ac8e8', sw: 0.6 }));
  return s.join('');
}

/** A small splash (a falling drop lands): a crown of droplets round (0, 0), drawn in a 40×24 frame. */
export const SPLASH_BOX = { w: 40, h: 24 };
export function splash4(): string {
  const s: string[] = [];
  s.push(ellipse(20, 20, 12, 3, { fill: WET, stroke: '#5a8ab0', sw: 1, opacity: 0.85 }));
  for (const [dx, dy, r] of [[-12, -8, 2.2], [-6, -14, 1.8], [2, -16, 2], [9, -12, 1.8], [14, -6, 2.2]] as number[][]) {
    s.push(circle(20 + dx, 20 + dy, r, { fill: WET_LIGHT, stroke: '#5a8ab0', sw: 0.8 }));
  }
  return s.join('');
}

/** The shiny spot on the floor under the drop: right where "under the leaf" is. */
export const SHINE_BOX = { x: 654, y: 370, w: 72, h: 26 };
export function dropShine(): string {
  const s: string[] = [];
  s.push(ellipse(690, 382, 30, 7, { fill: '#ffffff', opacity: 0.22 }));
  s.push(ellipse(690, 382, 19, 4.4, { fill: '#e8f8ff', opacity: 0.55 }));
  s.push(ellipse(690, 382, 8, 2, { fill: '#ffffff', opacity: 0.9 }));
  s.push(path('M672 380l3 -1M704 383l4 1M684 386h4', { stroke: '#ffffff', sw: 1.6, opacity: 0.9 }));
  return s.join('');
}

/** A stack of plates and cups on the counter, beside the bowl (the party things). */
export const PLATES_BOX = { x: 526, y: 232, w: 46, h: 48 };
export function plates4(): string {
  const s: string[] = [];
  const top = KI.counter.top;
  s.push(ellipse(548, top + 1, 20, 3, { fill: '#5a2a1a', opacity: 0.3 }));
  for (let k = 0; k < 6; k++) {
    const y = top - 3 - k * 3.6;
    s.push(ellipse(548, y, 18, 3.6, { fill: k % 2 ? '#f4f8fc' : '#ffffff', stroke: INK, sw: 1.3 }) + path(`M532 ${n1(y + 0.8)}q16 4 32 0`, { stroke: '#5a86d8', sw: 1 }));
  }
  // Three cups on top, a fourth on its side.
  const cup = (x: number, y: number, c: string) => inked(`M${x - 5} ${y - 9}h10l-1 9h-8z`, c, 1.3) + path(`M${x + 5} ${y - 7}q4 0 3 4t-4 2`, { stroke: INK, sw: 1.3 });
  s.push(cup(539, top - 24, '#f27aa8') + cup(551, top - 24, '#8fd3b6') + cup(562, top - 23, '#f2c94c'));
  s.push(inked(`M541 ${top - 33}h9l-1 8h-7z`, '#ffffff', 1.2));
  return s.join('');
}

/** The party box on the floor by the counter: paper napkins and, on top, a
 *  round cheese in red wax (until Seven's job, the napkins). */
export const BOX_BOX = { x: 566, y: 352, w: 84, h: 56 };
export function partyBox(napkins: boolean): string {
  const s: string[] = [];
  const x = 574;
  const y = 372;
  s.push(ellipse(x + 32, y + 32, 38, 5, { fill: '#5a2a1a', opacity: 0.32 }));
  // The back flap, the contents, then the front.
  s.push(inked(`M${x + 2} ${y}l6 -12h50l6 12z`, '#b88a52', 1.6));
  if (napkins) {
    s.push(inked(`M${x + 8} ${y - 8}h24v14h-24z`, '#ffffff', 1.4) + path(`M${x + 10} ${y - 4}h20M${x + 10} ${y}h20`, { stroke: '#f27aa8', sw: 1.6 }));
    s.push(inked(`M${x + 6} ${y - 4}l6 -6h4l-5 8z`, '#fbd0e0', 1));
  }
  // The cheese: a whole round wheel in red wax, a slice of label.
  s.push(ellipse(x + 46, y - 4, 13, 5, { fill: RED_SHADE, stroke: INK, sw: 1.6 }));
  s.push(inked(`M${x + 33} ${y - 4}v-6a13 5 0 0 1 26 0v6a13 5 0 0 1 -26 0z`, RED, 1.6));
  s.push(ellipse(x + 46, y - 10, 13, 5, { fill: '#e8453a', stroke: INK, sw: 1.4 }) + ellipse(x + 46, y - 10, 5, 2, { fill: '#f4e8b0', stroke: INK, sw: 0.8 }));
  s.push(path(`M${x + 37} ${y - 12}q4 -2 8 -2`, { stroke: '#ffb0a0', sw: 1.4 }));
  s.push(inked(`M${x} ${y}h64v30h-64z`, '#d4a868', 2));
  s.push(path(`M${x} ${y + 6}h64`, { stroke: '#a87a42', sw: 1.4 }) + path(`M${x + 4} ${y + 26}h56`, { stroke: '#e8c48a', sw: 1.4, opacity: 0.7 }));
  s.push(text(x + 32, y + 21, 'PARTY', { size: 9, fill: '#d8352a', family: HAND, weight: 700 }));
  s.push(path(`M${x + 64} ${y}l8 -6v28l-8 8z`, { fill: '#b88a52', stroke: INK, sw: 1.6 }));
  return s.join('');
}

/** Grandpa's old armchair, carried down from the attic: in the corner by the
 *  clock, in front of Grandma's chair (feet at y 365). */
export const GCHAIR_BOX = { x: 912, y: 262, w: 114, h: 108 };
export function grandpaChair(): string {
  const s: string[] = [];
  const x = 922;
  const OL = '#7a8a3a';
  const OL_SHADE = '#56642a';
  const OL_LIGHT = '#a0b05a';
  s.push(ellipse(x + 44, 364, 50, 6, { fill: '#3a1a10', opacity: 0.34 }));
  // The back (tall, buttoned), the wings, the seat, the arms, the legs.
  s.push(inked(`M${x + 12} 330V284q0 -16 32 -18q32 2 32 18V330z`, OL, 2.4));
  for (const [bx, by] of [[x + 30, 286], [x + 44, 282], [x + 58, 286], [x + 37, 302], [x + 51, 302]] as Pt[]) s.push(circle(bx, by, 1.8, { fill: OL_SHADE, stroke: INK, sw: 0.8 }));
  s.push(path(`M${x + 22} 280q22 -12 44 0`, { stroke: OL_LIGHT, sw: 3, opacity: 0.8 }));
  s.push(inked(`M${x + 4} 352V312q0 -10 10 -10h62q10 0 10 10V352z`, OL, 2.4));
  s.push(inked(`M${x + 16} 330h58q4 0 4 4v8h-66v-8q0 -4 4 -4z`, OL_LIGHT, 2));
  s.push(inked(`M${x - 2} 356V320q0 -10 10 -10q10 0 10 10V356z`, OL, 2.2) + inked(`M${x + 72} 356V320q0 -10 10 -10q10 0 10 10V356z`, OL, 2.2));
  s.push(path(`M${x + 2} 318q6 -4 12 0M${x + 76} 318q6 -4 12 0`, { stroke: OL_LIGHT, sw: 2 }));
  s.push(inked(`M${x - 2} 352h94v6h-94z`, OL_SHADE, 1.6));
  for (const fx of [x + 2, x + 82]) s.push(inked(`M${fx} 358h6l-1 6h-4z`, WOOD_SHADE, 1));
  // A lace doily on the back, a worn patch on the arm.
  s.push(inked(`M${x + 30} 270q14 -6 28 0l-2 8h-24z`, '#fbf8f0', 1));
  s.push(ellipse(x + 83, 326, 4, 6, { fill: OL_SHADE, opacity: 0.6 }));
  return s.join('');
}

/** A year of dust on Grandpa's chair: a thick grey coat and a cobweb (gone after Peanut's job). */
export function chairDust(): string {
  const s: string[] = [];
  const x = 922;
  s.push(path(puff(x + 44, 292, 34, 22, 11, 71, 0.16), { fill: DUST_GREY, stroke: DUST_DARK, sw: 1.6, opacity: 0.92 }));
  s.push(path(puff(x + 44, 334, 46, 14, 12, 73, 0.18), { fill: DUST_GREY, stroke: DUST_DARK, sw: 1.6, opacity: 0.92 }));
  s.push(path(puff(x + 8, 324, 10, 14, 6, 79, 0.2), { fill: DUST_GREY, stroke: DUST_DARK, sw: 1.4, opacity: 0.9 }) + path(puff(x + 82, 324, 10, 14, 6, 83, 0.2), { fill: DUST_GREY, stroke: DUST_DARK, sw: 1.4, opacity: 0.9 }));
  // Fluff lumps and a cobweb from the back to the arm.
  for (const [dx, dy] of [[x + 26, 296], [x + 60, 288], [x + 40, 340], [x + 68, 338]] as Pt[]) s.push(path(`M${dx - 4} ${dy}q4 -4 8 0`, { stroke: '#cfcac0', sw: 1.6 }));
  s.push(path(`M${x + 76} 284L${x + 92} 312M${x + 76} 284L${x + 98} 298M${x + 80} 292q8 2 12 10M${x + 84} 288q6 4 8 12`, { stroke: '#e8e4dc', sw: 0.9, opacity: 0.9 }));
  return s.join('');
}

/**
 * Where the party is laid, in the parts of the tabletop that show from the
 * kitchen floor: two places on the near rim between the near chairs (in
 * front of the toaster's foot), one on the far side right of the toaster —
 * each a plate and a cup — and Grandpa's VERY small cup on its saucer in the
 * middle, next to a normal one.
 */
const LAID_PLATES: Pt[] = [[757, 344], [809, 345], [815, 327]];
const LAID_CUPS: [number, number, string][] = [[775, 340, '#f27aa8'], [826, 340, '#5fb7e8'], [831, 324, '#f2c94c']];
const TINY_CUP: Pt = [789, 347];

/** The table laid for the party: plates, cups and a VERY small cup (for tiny Grandpa). */
function tableLaid(): string {
  const s: string[] = [];
  const dish = ([x, y]: Pt) =>
    ellipse(x + 0.8, y + 1.6, 12.6, 3.6, { fill: '#5a2a1a', opacity: 0.28 }) +
    ellipse(x, y, 12.4, 3.8, { fill: '#ffffff', stroke: INK, sw: 1.5 }) +
    ellipse(x, y + 0.3, 7.4, 2, { fill: '#eef2f8', stroke: '#5a86d8', sw: 1.1 }) +
    path(`M${x - 9} ${y - 1.4}q4 -1.6 8 -1.8`, { stroke: '#ffffff', sw: 1.2 });
  const cup = (x: number, y: number, c: string) =>
    ellipse(x + 0.6, y + 0.6, 6.4, 1.6, { fill: '#5a2a1a', opacity: 0.25 }) +
    inked(`M${x - 5} ${y - 9.6}h10l-1.4 9.2q-0.2 0.8 -1 0.8h-5.2q-0.8 0 -1 -0.8z`, c, 1.4) +
    ellipse(x, y - 9.6, 5, 1.4, { fill: '#7a3a1a', stroke: INK, sw: 1.1 }) +
    path(`M${x + 4.6} ${y - 7.6}q4.2 0 3.4 3.4t-4.4 1.4`, { stroke: INK, sw: 1.4 }) +
    path(`M${x - 3.2} ${y - 7.6}v5`, { stroke: '#ffffff', sw: 1.1, opacity: 0.75 });
  for (const p of LAID_PLATES) s.push(dish(p));
  for (const [x, y, c] of LAID_CUPS) s.push(cup(x, y, c));
  // The VERY small cup, on its own little saucer, with a twinkle.
  const [tx, ty] = TINY_CUP;
  s.push(ellipse(tx, ty, 4.4, 1.4, { fill: '#ffffff', stroke: INK, sw: 1 }));
  s.push(inked(`M${tx - 1.8} ${ty - 3.6}h3.6l-0.6 3h-2.4z`, '#f27aa8', 0.9) + path(`M${tx + 1.6} ${ty - 3}q1.6 0 1.2 1.4t-1.6 0.6`, { stroke: INK, sw: 0.7 }));
  s.push(group(path('M0 -5L1.2 -1.2L5 0L1.2 1.2L0 5L-1.2 1.2L-5 0L-1.2 -1.2Z', { fill: '#fff6c0', stroke: '#c89a20', sw: 0.7 }), `translate(${tx + 6} ${ty - 9})`));
  return s.join('');
}

/** The napkins, folded into little paper hats on the plates — and a tiny one by Grandpa's cup. */
function napkinHats(): string {
  return [...LAID_PLATES.map(([x, y]) => [x, y - 1, 1.3]), [TINY_CUP[0] - 7, TINY_CUP[1] - 1, 0.55]]
    .map(([x, y, k], i) => napkinHat(x, y, k, i))
    .join('');
}

function napkinHat(x: number, y: number, k: number, i: number): string {
  const band = ['#f27aa8', '#5fb7e8', '#f2c94c', '#3fa860'][i % 4];
  return group(
    [
      inked('M-8 0L0 -12L8 0z', '#ffffff', 1.5),
      path('M0 -12L3.4 0', { stroke: '#d8dce8', sw: 1.4 }),
      path('M-7 -2.2h14', { stroke: band, sw: 2 }),
      circle(0, -12.4, 1.8, { fill: band, stroke: INK, sw: 0.8 }),
    ],
    `translate(${n1(x)} ${n1(y)}) scale(${k})`
  );
}

/** The four napkin hats in the air (page seven's TOOOOT blows them off the table). */
export const HATSFLY_BOX = { w: 200, h: 60 };
export function hatsFly(): string {
  return [[30, 40, -20], [80, 22, 15], [130, 34, -35], [170, 18, 30]].map(([x, y, r], i) => group(napkinHat(0, 0, 1.3, i), `translate(${x} ${y}) rotate(${r})`)).join('');
}

/** Where the hats landed: on the floor round the table (after page seven). */
export function hatsFloor(): string {
  return [[660, 436, -60], [714, 444, 80], [900, 430, 100], [930, 442, -20]].map(([x, y, r], i) => group(napkinHat(0, 0, 1.1, i), `translate(${x} ${y}) rotate(${r})`)).join('');
}

/** A WHOLE round cheese in red wax, bigger than Seven (J3, rolling: it turns round its centre). */
export const CHEESE_BOX = { w: 56, h: 56 };
export function cheese4(): string {
  return [
    circle(28, 28, 25, { fill: RED, stroke: INK, sw: 2.4 }),
    circle(28, 28, 18, { stroke: RED_SHADE, sw: 2 }),
    path('M12 18q8 -10 20 -10', { stroke: '#ff9a8a', sw: 3, opacity: 0.9 }),
    inked('M20 24h16v8h-16z', '#f4e8b0', 1.2),
    text(28, 31, 'CHEESE', { size: 4.6, fill: '#a32a22', weight: 700 }),
  ].join('');
}

/** A purple puff (POP! — the capsule grows Grandpa), seeded so the three differ. */
export const PUFF_BOX = { w: 142, h: 110 };
export function purplePuff(seed: number): string {
  return group([
    path(puff(65, 58, 52, 42, 9, seed, 0.26), { fill: PURPLE, stroke: INK, sw: 2.6 }),
    path(puff(56, 48, 34, 24, 7, seed + 3, 0.24), { fill: PURPLE_LIGHT, opacity: 0.8 }),
    path(puff(74, 74, 30, 14, 6, seed + 5, 0.2), { fill: PURPLE_SHADE, opacity: 0.5 }),
    circle(40, 38, 4, { fill: '#ffffff', opacity: 0.8 }),
  ].join(''), 'translate(6 0)');
}

/** PING! A white star where the drop hits the capsule. */
export const STAR_BOX = { w: 48, h: 48 };
export function pingStar(): string {
  const pts: Pt[] = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const r = k % 2 ? 9 : 22;
    pts.push([24 + Math.cos(a) * r, 24 + Math.sin(a) * r]);
  }
  return path(poly(pts), { fill: '#ffffff', stroke: '#8ac8e8', sw: 2 }) + circle(24, 24, 6, { fill: '#fffbe0' });
}

/** A grey dust cloud (Peanut's A-a-a-TOOT! off the chair), drifting to Grandma. */
export const CLOUD_BOX = { w: 110, h: 80 };
export function dustCloud(): string {
  return [
    path(puff(55, 42, 46, 30, 10, 89, 0.24), { fill: DUST_GREY, stroke: DUST_DARK, sw: 2, opacity: 0.95 }),
    path(puff(46, 34, 26, 16, 7, 97, 0.22), { fill: '#cfcac0', opacity: 0.8 }),
    circle(84, 20, 5, { fill: DUST_GREY, stroke: DUST_DARK, sw: 1.2 }),
    circle(18, 62, 4, { fill: DUST_GREY, stroke: DUST_DARK, sw: 1.2 }),
  ].join('');
}

/** Grandpa's taxi money: a whole bag of peanuts. */
export const BAG_BOX = { w: 34, h: 40 };
export function peanutBag(): string {
  return [
    inked('M5 12L9 38h18l4 -26z', '#d8b07a', 2),
    inked('M4 12l4 -8l4 4l4 -6l4 6l4 -4l4 6l3 -2v4z', '#c89a62', 1.4),
    text(18, 26, 'PEA-', { size: 6, fill: '#8a4a1a', weight: 900 }),
    text(18, 33, 'NUTS', { size: 6, fill: '#8a4a1a', weight: 900 }),
    ellipse(28, 6, 4, 2.6, { fill: '#e8c48a', stroke: INK, sw: 1 }),
  ].join('');
}

/** Peanut's book, open at page seven: one huge word and an elephant. */
export const BOOK_BOX = { w: 124, h: 74 };
export function bookOpen(): string {
  const s: string[] = [];
  s.push(ellipse(62, 70, 58, 5, { fill: '#3a1a10', opacity: 0.3 }));
  s.push(inked('M4 10L62 16L120 10V66L62 70L4 66Z', '#8a8a92', 2.2));
  s.push(inked('M8 8L62 13V67L8 62Z', '#fbf6e4', 1.6) + inked('M116 8L62 13V67L116 62Z', '#fffaf0', 1.6));
  s.push(path('M62 13V67', { stroke: '#c8b898', sw: 2 }));
  // Left page: an elephant tooting (a little cousin of Peanut), the toot and all.
  s.push(
    group(
      [
        ellipse(34, 44, 15, 10, { fill: '#b8c4d8', stroke: INK, sw: 1.4 }) + circle(22, 36, 8, { fill: '#b8c4d8', stroke: INK, sw: 1.4 }),
        path('M15 38q-6 -2 -6 -10q0 -4 3 -6', { stroke: INK, sw: 4.6 }) + path('M15 38q-6 -2 -6 -10q0 -4 3 -6', { stroke: '#b8c4d8', sw: 2.6 }),
        circle(21, 34, 1.2, { fill: INK }) + path('M26 52v6M42 52v6', { stroke: INK, sw: 3 }),
        path('M6 18l-4 -4M8 24h-6M10 14l-2 -6', { stroke: '#d8352a', sw: 1.4 }),
      ],
      'translate(9 0)'
    )
  );
  // Right page: TOOT, and the page number.
  s.push(text(89, 47, 'TOOT', { size: 17, fill: '#d8352a', stroke: INK, sw: 1, rotate: -4 }));
  s.push(text(102, 62, '7', { size: 8, fill: INK, weight: 700, family: HAND }));
  return s.join('');
}

/** SPLOSH: the whole watering can onto the leaf (a big sheet of water from below). */
export const SPLOSH_BOX = { x: 626, y: 44, w: 144, h: 250 };
export function splosh4(): string {
  const s: string[] = [];
  // Out of the big can's rose (Grandma under the leaf: about (644, 281)) up onto the leaf.
  s.push(path('M642 284C634 232 644 172 664 124C674 98 700 82 724 92C746 104 742 150 720 186C700 216 664 240 652 284Z', { fill: WET, stroke: '#3a6a9a', sw: 2.4, opacity: 0.9 }));
  s.push(path('M648 266C646 216 658 168 680 128', { stroke: WET_LIGHT, sw: 4, opacity: 0.9 }));
  for (const [x, y, r] of [[650, 90, 6], [668, 62, 5], [700, 54, 7], [736, 66, 5], [756, 96, 6], [640, 130, 4], [760, 140, 4]] as number[][]) {
    s.push(circle(x, y, r, { fill: WET_LIGHT, stroke: '#3a6a9a', sw: 1.2 }));
  }
  s.push(text(700, 112, 'SPLOSH!', { size: 18, fill: '#ffffff', stroke: '#1a3a6a', sw: 3.4, rotate: -8 }));
  return s.join('');
}

/** After the end: a green leaf out of the Turbo-Toaster's slot. */
export const TOASTLEAF_BOX = { x: 740, y: 250, w: 54, h: 58 };
export function toastLeaf(): string {
  const { x: tx, y: ty } = KI.toaster;
  return [
    path(`M${tx - 8} ${ty - 33}q2 -12 6 -18`, { stroke: INK, sw: 5 }) + path(`M${tx - 8} ${ty - 33}q2 -12 6 -18`, { stroke: LEAF, sw: 2.6 }),
    plantLeaf(tx - 2, ty - 51, -62, 1.2),
    plantLeaf(tx - 5, ty - 44, 210, 0.8),
  ].join('');
}

/** After the end: the kitchen a little greener — three new leaves along the ceiling. */
export const VINES_BOX = { x: 560, y: 0, w: 360, h: 70 };
export function vines4(): string {
  const v = 'M680 22C650 30 620 26 590 34M684 22C720 32 760 24 800 34C830 42 860 30 900 36';
  return [path(v, { stroke: INK, sw: 7 }), path(v, { stroke: LEAF, sw: 4 }), plantLeaf(600, 32, 110, 1), plantLeaf(770, 28, 70, 1.1), plantLeaf(880, 36, 100, 0.9)].join('');
}

/** Tinny music from Grandma's headphones: two little notes. */
export const NOTES_BOX = { w: 46, h: 34 };
export function musicNotes(): string {
  return note(10, 26, -10) + note(26, 18, 14);
}

/** The ceiling lamp is on (a dark, rainy five o'clock): its warm pool of light. */
export function lampGlow(): string {
  return glow('kiLamp4', KI.lamp.x, 220, 260, '#ffd890', 0.22, 210);
}
