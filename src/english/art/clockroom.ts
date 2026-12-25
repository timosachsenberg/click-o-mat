import { circle, crookedRect, defs, ellipse, glow, grainDefs, grainOverlay, INK, inked, linear, path, poly, rect, vignette } from '../../game/art/toon';

/**
 * The clock room behind Big Ben's face (chapter5-spec.md §2): placeholder art,
 * complete but plain. `CK` is the room's one plan: hotspots, spots and art all
 * read it.
 */
type Box = { x: number; y: number; w: number; h: number };

export const CK = {
  w: 960,
  h: 450,
  floor: 344,
  door: { x: 14, y: 190, w: 82, h: 156 },
  flower: { x: 104, y: 236, w: 66, h: 110 },
  stairs: { x: 180, y: 222, w: 142, h: 124 },
  mice: { x: 352, y: 302, w: 56, h: 42 },
  /** The clock face from behind; the giant flower's nose comes in through its window. */
  face: { x: 424, y: 48, w: 264, h: 256 },
  nose: { x: 494, y: 116, w: 124, h: 124 },
  /** The lever hangs at y 150: Dad reaches it, Kit and the mouse don't. */
  lever: { x: 732, y: 104, w: 54, h: 92 },
} as const;

const at = (b: Box, svg: string) => `<g transform="translate(${-b.x} ${-b.y})">${svg}</g>`;

/** One gear, centred at (0, 0), `r` px to its teeth. */
export function gear(r: number, teeth: number, fill: string): string {
  let d = '';
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const k = i % 4 < 2 ? r : r * 0.84;
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * k).toFixed(1)} ${(Math.sin(a) * k).toFixed(1)}`;
  }
  return inked(d + 'Z', fill, 3) + circle(0, 0, r * 0.56, { fill: '#4a3a44', stroke: INK, sw: 2.5 }) + path(`M${-r * 0.6} 0H${r * 0.6}M0 ${-r * 0.6}V${r * 0.6}`, { stroke: fill, sw: r * 0.16 }) + circle(0, 0, r * 0.16, { fill, stroke: INK, sw: 2.5 });
}
/** The turning gears: centre, size, and which way. */
export const GEARS = [
  { id: 'gear1', x: 250, y: 104, r: 66, teeth: 14, fill: '#b98a4a', turn: 1 },
  { id: 'gear2', x: 354, y: 164, r: 46, teeth: 10, fill: '#a0743c', turn: -1 },
  { id: 'gear3', x: 868, y: 122, r: 70, teeth: 15, fill: '#a87c42', turn: -1 },
] as const;
export const gearLayer = (g: (typeof GEARS)[number]): string => `<g transform="translate(${g.r + 4} ${g.r + 4})">${gear(g.r, g.teeth, g.fill)}</g>`;

export function clockBg(): string {
  const f = CK.face;
  const cx = f.x + f.w / 2;
  const cy = f.y + f.h / 2;
  const r = f.w / 2 - 4;
  const bricks = Array.from({ length: 9 }, (_, i) => path(`M0 ${20 + i * 38}H960`, { stroke: '#6a5058', sw: 2, opacity: 0.6 })).join('');
  const hours = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return path(`M${(cx + Math.cos(a) * r * 0.8).toFixed(1)} ${(cy + Math.sin(a) * r * 0.8).toFixed(1)}L${(cx + Math.cos(a) * r * 0.93).toFixed(1)} ${(cy + Math.sin(a) * r * 0.93).toFixed(1)}`, { stroke: '#5a4a50', sw: i % 3 ? 5 : 9 });
  }).join('');
  const s = CK.stairs;
  const steps = [0, 1, 2, 3].map((i) => inked(poly([[s.x + 2 + i * 34, s.y + 122], [s.x + 2 + i * 34, s.y + 94 - i * 28], [s.x + s.w - 2, s.y + 94 - i * 28], [s.x + s.w - 2, s.y + 122]]), ['#9a6a44', '#a87650', '#b5825a', '#c28e64'][i], 3)).join('');
  const d = CK.door;
  const m = CK.mice;
  return (
    defs(grainDefs(52), linear('ck-wall', 0, 0, 0, 344, [[0, '#5c444e'], [1, '#85656a']]), linear('ck-floor', 0, 344, 0, 450, [[0, '#8a5e42'], [1, '#6a4634']])) +
    rect(0, 0, CK.w, CK.h, { fill: 'url(#ck-wall)' }) +
    bricks +
    rect(0, CK.floor, CK.w, CK.h - CK.floor, { fill: 'url(#ck-floor)' }) +
    [374, 408].map((y) => path(`M0 ${y}H960`, { stroke: '#573a2c', sw: 2.5 })).join('') +
    path('M0 344H960', { stroke: INK, sw: 3 }) +
    circle(cx, cy, r, { fill: '#fdf3cf', stroke: INK, sw: 5 }) +
    circle(cx, cy, r * 0.97, { stroke: '#b98a4a', sw: 7 }) +
    hours +
    path(`M${cx} ${cy}L${cx - 14} ${cy - r * 0.8}`, { stroke: '#5a4a50', sw: 7 }) +
    path(`M${cx} ${cy}L${cx - 22} ${cy - r * 0.5}`, { stroke: '#5a4a50', sw: 11 }) +
    glow('ck-glow', cx, cy, 230, '#fff0b0', 0.35) +
    inked(poly(crookedRect(d.x + 2, d.y + 2, d.w - 4, d.h - 3, 2, 1)), '#7a4a30', 4) +
    circle(d.x + d.w - 16, d.y + 84, 4.5, { fill: '#ffd23c', stroke: INK, sw: 2 }) +
    steps +
    inked(`M${m.x + 8} ${m.y + 41}V${m.y + 24}Q${m.x + 28} ${m.y - 6} ${m.x + 48} ${m.y + 24}V${m.y + 41}Z`, '#2a1c24', 3) +
    grainOverlay(CK.w, CK.h) +
    vignette('ck-vig', CK.w, CK.h, 0.45)
  );
}

/** The big lever: up, or down (`c5LeverDone`). */
export function lever(down: boolean): string {
  const b = CK.lever;
  const [x, y] = [b.x + 16, b.y + 46];
  const [hx, hy] = down ? [b.x + 42, b.y + 80] : [b.x + 42, b.y + 12];
  return at(b, inked(poly(crookedRect(b.x + 4, b.y + 20, 24, 52, 0, 1)), '#6a6a80', 3) + path(`M${x} ${y}L${hx} ${hy}`, { stroke: INK, sw: 10 }) + path(`M${x} ${y}L${hx} ${hy}`, { stroke: '#c8c8d8', sw: 5 }) + circle(hx, hy, 8, { fill: '#e8433a', stroke: INK, sw: 3 }));
}

/** The giant flower's nose in the open face (after D6). */
export function bigNose(): string {
  const b = CK.nose;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const leaf = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return ellipse(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42, 17, 16, { fill: '#f2a03c', stroke: INK, sw: 2.5 });
  }).join('');
  return at(b, leaf + circle(cx, cy, 42, { fill: '#ffc46a', stroke: INK, sw: 3 }) + ellipse(cx - 16, cy + 6, 10, 14, { fill: '#7a3420', stroke: INK, sw: 2.5 }) + ellipse(cx + 16, cy + 6, 10, 14, { fill: '#7a3420', stroke: INK, sw: 2.5 }));
}

/** The little flower by the door: awake or asleep. */
export function doorFlower(awake: boolean): string {
  const b = CK.flower;
  const cx = b.x + b.w / 2;
  const cy = b.y + 34;
  const petals = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2;
    return ellipse(cx + Math.cos(a) * 19, cy + Math.sin(a) * 17, 11, 10, { fill: '#f2a03c', stroke: INK, sw: 2.5 });
  }).join('');
  const eyes = awake
    ? circle(cx - 7, cy - 4, 4, { fill: '#ffffff', stroke: INK, sw: 2 }) + circle(cx + 7, cy - 4, 4, { fill: '#ffffff', stroke: INK, sw: 2 }) + circle(cx - 6, cy - 4, 1.6, { fill: INK }) + circle(cx + 8, cy - 4, 1.6, { fill: INK })
    : path(`M${cx - 11} ${cy - 4}q4 4 8 0M${cx + 3} ${cy - 4}q4 4 8 0`, { stroke: INK, sw: 2.5 });
  const stem = `M${cx} ${b.y + 107}Q${cx + 14} ${b.y + 80} ${cx} ${cy + 14}`;
  return at(b, path(stem, { stroke: INK, sw: 9 }) + path(stem, { stroke: '#3f8f46', sw: 5 }) + petals + circle(cx, cy, 16, { fill: '#ffe08a', stroke: INK, sw: 2.5 }) + eyes + ellipse(cx, cy + 5, 4.5, 3.5, { fill: '#e8804a', stroke: INK, sw: 2 }));
}
