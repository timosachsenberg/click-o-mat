import { circle, crookedRect, defs, ellipse, grainDefs, grainOverlay, INK, inked, linear, path, poly, puff, rect, text, vignette } from '../../game/art/toon';

/**
 * Big Ben's square (chapter5-spec.md §2): placeholder art, complete but
 * plain. `SQ` is the room's one plan: hotspots, spots and art all read it.
 */
type Box = { x: number; y: number; w: number; h: number };

export const SQ = {
  w: 960,
  h: 450,
  /** Top of the paving. */
  floor: 344,
  tower: { x: 500, y: 0, w: 250, h: 346 },
  door: { x: 590, y: 196, w: 78, h: 148 },
  /** The giant flower, high up beside the clock (its small bud by the door is the one Kit reaches). */
  giant: { x: 500, y: 6, w: 250, h: 104 },
  flower: { x: 508, y: 236, w: 66, h: 106 },
  nose: { x: 690, y: 226, w: 60, h: 100 },
  speaker: { x: 770, y: 96, w: 44, h: 246 },
  statue: { x: 838, y: 206, w: 96, h: 140 },
  stall: { x: 14, y: 194, w: 150, h: 152 },
  classmates: { x: 186, y: 240, w: 166, h: 106 },
  bench: { x: 372, y: 290, w: 112, h: 58 },
} as const;

const at = (b: Box, svg: string) => `<g transform="translate(${-b.x} ${-b.y})">${svg}</g>`;

/** Sky, houses, tower, door, paving. */
export function squareBg(): string {
  const t = SQ.tower;
  const d = SQ.door;
  const houses = [0, 1, 2, 3, 4].map((i) => {
    const x = i * 104 - 14;
    const y = 128 + ((i * 37) % 44);
    const win = [0, 1].flatMap((r) => [0, 1].map((c) => rect(x + 20 + c * 40, y + 22 + r * 46, 20, 28, { fill: '#8fa8c8', stroke: INK, sw: 2 })));
    return inked(poly(crookedRect(x, y, 102, 344 - y, i % 2 ? 4 : -4, 2)), ['#c98a78', '#d8b08a', '#b87a6a', '#cfa07c', '#b98d84'][i], 3) + win.join('');
  });
  const slabs = [370, 402].map((y) => path(`M0 ${y}Q480 ${y + 6} 960 ${y}`, { stroke: '#8d8a9a', sw: 2 })).join('');
  const joints = [60, 190, 330, 470, 600, 740, 880].map((x) => path(`M${x} 344L${x + (x - 480) * 0.35} 450`, { stroke: '#8d8a9a', sw: 2 })).join('');
  const vines = [514, 560, 700, 738]
    .map((x, i) => {
      const side = i % 2 ? 1 : -1;
      const leaves = [60, 130, 200, 280].map((y) => ellipse(x + side * 13, y + i * 9, 13, 8, { fill: '#5cb45a', stroke: INK, sw: 2 }));
      return path(`M${x} 344Q${x + side * 26} 250 ${x} 170T${x + side * 6} 4`, { stroke: INK, sw: 13 }) + path(`M${x} 344Q${x + side * 26} 250 ${x} 170T${x + side * 6} 4`, { stroke: '#3f8f46', sw: 8 }) + leaves.join('');
    })
    .join('');
  return (
    defs(grainDefs(51), linear('sq-sky', 0, 0, 0, 344, [[0, '#8fd0f2'], [1, '#e4f4f0']]), linear('sq-floor', 0, 344, 0, 450, [[0, '#b3b0be'], [1, '#918ea0']])) +
    rect(0, 0, SQ.w, SQ.h, { fill: 'url(#sq-sky)' }) +
    path(puff(250, 66, 70, 20, 7, 4), { fill: '#ffffff', opacity: 0.85 }) +
    path(puff(850, 50, 60, 18, 6, 9), { fill: '#ffffff', opacity: 0.85 }) +
    houses.join('') +
    rect(0, SQ.floor, SQ.w, SQ.h - SQ.floor, { fill: 'url(#sq-floor)' }) +
    slabs +
    joints +
    path('M0 344H960', { stroke: INK, sw: 3 }) +
    inked(poly([[t.x, -6], [t.x + t.w, -6], [t.x + t.w + 6, 345], [t.x - 6, 345]]), '#d9bd84', 4) +
    [556, 694].map((x) => path(`M${x} 0V344`, { stroke: '#b3955c', sw: 5 })).join('') +
    path(`M${t.x - 2} 172H${t.x + t.w + 2}`, { stroke: '#b3955c', sw: 7 }) +
    inked(`M${d.x} ${d.y + d.h}V${d.y + 40}Q${d.x + d.w / 2} ${d.y - 14} ${d.x + d.w} ${d.y + 40}V${d.y + d.h}Z`, '#4a3040', 4) +
    vines +
    grainOverlay(SQ.w, SQ.h) +
    vignette('sq-vig', SQ.w, SQ.h, 0.3)
  );
}

/** The tower's door: shut until the guard lets them in (`c5In`). */
export function towerDoor(open: boolean): string {
  const d = SQ.door;
  if (open) return at(d, inked(`M${d.x + 4} ${d.y + d.h - 2}V${d.y + 44}L${d.x + 24} ${d.y + 30}V${d.y + d.h - 10}Z`, '#8a5230', 3));
  return at(
    d,
    inked(`M${d.x + 5} ${d.y + d.h - 2}V${d.y + 43}Q${d.x + d.w / 2} ${d.y - 6} ${d.x + d.w - 5} ${d.y + 43}V${d.y + d.h - 2}Z`, '#a5683a', 3) +
      path(`M${d.x + d.w / 2} ${d.y + 20}V${d.y + d.h - 3}M${d.x + 8} ${d.y + 66}H${d.x + d.w - 8}M${d.x + 8} ${d.y + 116}H${d.x + d.w - 8}`, { stroke: INK, sw: 2.5 }) +
      circle(d.x + d.w / 2 - 9, d.y + 92, 3.5, { fill: '#ffd23c', stroke: INK, sw: 2 })
  );
}

const petals = (cx: number, cy: number, r: number, n: number, fill: string) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, r * 0.56, r * 0.5, { fill, stroke: INK, sw: 2.5 });
  }).join('');

/** The giant flower high up on the tower. */
export function giantFlower(): string {
  const b = SQ.giant;
  const cx = b.x + b.w / 2;
  const cy = b.y + 52;
  return at(b, petals(cx, cy, 40, 9, '#f2a03c') + ellipse(cx, cy, 34, 28, { fill: '#ffe08a', stroke: INK, sw: 3 }) + path(`M${cx - 18} ${cy - 6}q6 6 12 0M${cx + 6} ${cy - 6}q6 6 12 0`, { stroke: INK, sw: 3 }) + ellipse(cx, cy + 10, 9, 7, { fill: '#e8804a', stroke: INK, sw: 2.5 }));
}

/** The bud by the door: awake (eyes open) or asleep. */
export function budFlower(awake: boolean): string {
  const b = SQ.flower;
  const cx = b.x + b.w / 2;
  const cy = b.y + 32;
  const eyes = awake
    ? circle(cx - 8, cy - 4, 4, { fill: '#ffffff', stroke: INK, sw: 2 }) + circle(cx + 8, cy - 4, 4, { fill: '#ffffff', stroke: INK, sw: 2 }) + circle(cx - 7, cy - 4, 1.6, { fill: INK }) + circle(cx + 9, cy - 4, 1.6, { fill: INK })
    : path(`M${cx - 12} ${cy - 4}q4 4 8 0M${cx + 4} ${cy - 4}q4 4 8 0`, { stroke: INK, sw: 2.5 });
  return at(
    b,
    path(`M${cx} ${b.y + 100}Q${cx - 12} ${b.y + 76} ${cx} ${cy + 14}`, { stroke: INK, sw: 9 }) +
      path(`M${cx} ${b.y + 100}Q${cx - 12} ${b.y + 76} ${cx} ${cy + 14}`, { stroke: '#3f8f46', sw: 5 }) +
      petals(cx, cy, 18, 7, '#f2a03c') +
      circle(cx, cy, 16, { fill: '#ffe08a', stroke: INK, sw: 2.5 }) +
      eyes +
      ellipse(cx, cy + 5, 4.5, 3.5, { fill: '#e8804a', stroke: INK, sw: 2 })
  );
}

/** The vine's end with a small flower nose (E2). */
export function vineNose(): string {
  const b = SQ.nose;
  return at(
    b,
    path(`M${b.x + 48} ${b.y + 6}Q${b.x + 50} ${b.y + 60} ${b.x + 30} ${b.y + 70}`, { stroke: INK, sw: 13 }) +
      path(`M${b.x + 48} ${b.y + 6}Q${b.x + 50} ${b.y + 60} ${b.x + 30} ${b.y + 70}`, { stroke: '#3f8f46', sw: 8 }) +
      ellipse(b.x + 26, b.y + 76, 21, 16, { fill: '#f2a03c', stroke: INK, sw: 3 }) +
      ellipse(b.x + 19, b.y + 80, 4, 5, { fill: '#7a3420' }) +
      ellipse(b.x + 33, b.y + 80, 4, 5, { fill: '#7a3420' })
  );
}

export function speaker(): string {
  const b = SQ.speaker;
  const cx = b.x + b.w / 2;
  return at(b, rect(cx - 4, b.y + 40, 8, b.h - 42, { fill: '#5a5a6e', stroke: INK, sw: 2.5 }) + inked(poly([[b.x + 4, b.y + 6], [b.x + b.w - 4, b.y + 2], [b.x + b.w - 4, b.y + 46], [b.x + 4, b.y + 42]]), '#8a8aa0', 3) + circle(cx, b.y + 24, 11, { fill: '#3a3a4a', stroke: INK, sw: 2.5 }));
}

/** The silver man, on his box, very still. */
export function silverMan(): string {
  const b = SQ.statue;
  const cx = b.x + b.w / 2;
  return at(
    b,
    inked(poly(crookedRect(b.x + 14, b.y + 112, b.w - 28, 26, 0, 1)), '#7a6a8a', 3) +
      inked(`M${cx - 18} ${b.y + 112}L${cx - 14} ${b.y + 46}H${cx + 14}L${cx + 18} ${b.y + 112}Z`, '#c4ccd6', 3) +
      path(`M${cx - 14} ${b.y + 54}L${cx - 30} ${b.y + 82}M${cx + 14} ${b.y + 54}L${cx + 32} ${b.y + 34}`, { stroke: INK, sw: 11 }) +
      path(`M${cx - 14} ${b.y + 54}L${cx - 30} ${b.y + 82}M${cx + 14} ${b.y + 54}L${cx + 32} ${b.y + 34}`, { stroke: '#c4ccd6', sw: 6 }) +
      circle(cx, b.y + 32, 14, { fill: '#d8dee6', stroke: INK, sw: 3 }) +
      inked(poly([[cx - 17, b.y + 22], [cx - 11, b.y + 22], [cx - 10, b.y + 4], [cx + 10, b.y + 4], [cx + 11, b.y + 22], [cx + 17, b.y + 22]]), '#aab4c0', 2.5) +
      path(`M${cx - 6} ${b.y + 31}h3M${cx + 4} ${b.y + 31}h3M${cx - 4} ${b.y + 39}h8`, { stroke: INK, sw: 2.2 })
  );
}

/** Mr Bellows's stall. */
export function peanutStall(): string {
  const b = SQ.stall;
  const stripes = [0, 1, 2, 3, 4, 5].map((i) => inked(poly([[b.x + 6 + i * 23, b.y + 6], [b.x + 29 + i * 23, b.y + 6], [b.x + 29 + i * 23, b.y + 38], [b.x + 6 + i * 23, b.y + 38]]), i % 2 ? '#fff4e0' : '#d8433f', 2.5));
  return at(
    b,
    rect(b.x + 14, b.y + 36, 7, 112, { fill: '#8a5a34', stroke: INK, sw: 2.5 }) +
      rect(b.x + b.w - 24, b.y + 36, 7, 112, { fill: '#8a5a34', stroke: INK, sw: 2.5 }) +
      stripes.join('') +
      inked(poly(crookedRect(b.x + 6, b.y + 92, b.w - 14, 56, 0, 1)), '#b87a44', 3) +
      [0, 1, 2, 3, 4].map((i) => ellipse(b.x + 34 + i * 19, b.y + 88, 9, 6, { fill: '#e0b070', stroke: INK, sw: 2 })).join('') +
      text(b.x + b.w / 2 - 2, b.y + 126, 'PEANUTS', { size: 18, fill: '#fff4e0' })
  );
}

/** Five of the class, in a crooked row. */
export function classRow(): string {
  const b = SQ.classmates;
  const kids = [0, 1, 2, 3, 4].map((i) => {
    const x = b.x + 18 + i * 32;
    const top = b.y + 16 + ((i * 7) % 3) * 6;
    const hair = ['#5a3a24', '#e8b04a', '#2a2030', '#b8542e', '#7a4a2a'][i];
    return (
      inked(poly([[x - 11, b.y + 102], [x - 9, top + 24], [x + 9, top + 24], [x + 11, b.y + 102]]), ['#4a6ab8', '#b84a6a', '#4a9a7a', '#d8903a', '#7a5ab0'][i], 2.5) +
      circle(x, top + 12, 12, { fill: ['#f2c6a0', '#e0a878', '#9a6444', '#f6d2b4', '#c68a60'][i], stroke: INK, sw: 2.5 }) +
      path(`M${x - 12} ${top + 10}Q${x} ${top - 8} ${x + 12} ${top + 10}Q${x} ${top + 2} ${x - 12} ${top + 10}Z`, { fill: hair, stroke: INK, sw: 2 }) +
      path(`M${x - 5} ${top + 13}h1M${x + 4} ${top + 13}h1M${x - 3} ${top + 18}q3 2 6 0`, { stroke: INK, sw: 2.2 })
    );
  });
  return at(b, kids.join(''));
}

export function bench(): string {
  const b = SQ.bench;
  return at(
    b,
    [b.x + 12, b.x + b.w - 20].map((x) => rect(x, b.y + 22, 8, 32, { fill: '#4a4a5c', stroke: INK, sw: 2.5 })).join('') +
      inked(poly(crookedRect(b.x + 4, b.y + 4, b.w - 8, 11, 0, 1)), '#4f8a55', 2.5) +
      inked(poly(crookedRect(b.x + 4, b.y + 24, b.w - 8, 11, 0, 1)), '#5c9c62', 2.5)
  );
}
