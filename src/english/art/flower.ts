import { INK, blob, circle, defs, ellipse, group, inked, path, poly, radial, rng, text, type Pt } from '../../game/art/toon';

/**
 * The flower of chapter 5: the plant from the roof (chapter 3) grown up and
 * all over London. The same face — a yellow disc in a ring of seeds, pink
 * cheeks, the nightcap of folded petals when it sleeps — with bigger, golden
 * petals, its green eyes open at last, and a soft round nose that tickles.
 *
 * One drawing in three sizes (`FLOWERS`): `small` (a bud over a table, ~90 px
 * across), `wall` (~160 px) and `giant` (~420 px, for the clock room and the
 * tower: the room lets most of it hang out of the picture). `flowerArt(size,
 * state, opts)` returns markup in the size's own box; the face's centre is the
 * box's (cx, cy). The stem is the room's: a `vine()` ending behind the centre,
 * drawn first.
 *
 * States, each with frames f = 0, 1:
 *  - `asleep` folded up, eyes shut (breathing); the giant only droops;
 *  - `awake`  sleepy and pleased (petals swaying); `blink`: the same, eyes shut;
 *  - `inhale` a-a-a…: the nose wide open, looking down at it, petals pulled in;
 *  - `achoo`  0 the blast, 1 dizzy, petals all over the place.
 *
 * `nose` overrides the nose (`shut`, `half`, `open`): on the giant the open
 * nostril is a hole as wide as Kit's arm (`FLOWERS.giant.nostril`).
 */

export type FlowerState = 'asleep' | 'awake' | 'blink' | 'inhale' | 'achoo';
export type FlowerSize = 'small' | 'wall' | 'giant';
export type NoseState = 'shut' | 'half' | 'open';
export interface FlowerOpts {
  /** The frame, 0 or 1. */
  f?: number;
  /** Awake with one eye only (the other still asleep), or with both (default). */
  eyes?: 1 | 2;
  nose?: NoseState;
  /** Something small and shiny deep in the open nose (the last capsule). */
  capsule?: boolean;
  /** Asleep: the little z z (default true). */
  z?: boolean;
  /** Where the pupils look, -1..1 (awake). */
  look?: Pt;
}

interface FlowerBox {
  /** The box. */
  w: number;
  h: number;
  /** The face's centre in it. */
  cx: number;
  cy: number;
  /** The petals' reach and the face's radius. */
  R: number;
  r: number;
  /** The nose's centre (tickle here; the dust comes out here). */
  nose: { x: number; y: number };
  /** The bigger nostril's centre and half-widths, open. */
  nostril: { x: number; y: number; rx: number; ry: number };
}

const NOSE_Y = 0.12;
function boxOf(R: number, top: number): FlowerBox {
  const r = Math.round(R * 0.54);
  const cx = Math.round(R * 1.17);
  const cy = Math.round(R * top);
  return {
    w: cx * 2,
    h: Math.round(R * (top + 1.17)),
    cx,
    cy,
    R,
    r,
    nose: { x: cx, y: Math.round(cy + r * NOSE_Y) },
    nostril: { x: Math.round(cx - r * 0.19), y: Math.round(cy + r * (NOSE_Y + 0.12)), rx: Math.round(r * 0.19), ry: Math.round(r * 0.18) },
  };
}

export const FLOWERS: Record<FlowerSize, FlowerBox> = {
  small: boxOf(42, 1.72),
  wall: boxOf(76, 1.72),
  giant: boxOf(205, 1.17),
};

const PETAL_Y = '#ffc62e';
const PETAL_Y_SH = '#e09a16';
const PETAL_O = '#ff9a2a';
const PETAL_O_SH = '#d86a12';
const FACE = '#ffe27a';
const FACE_SH = '#f0b648';
const SEED = '#c07a2a';
const SEED_DK = '#8a4e1a';
const CHEEK = '#ff8aa0';
const MOUTH = '#8a2234';
const TONGUE = '#ff7a96';
const NOSE = '#ff8f42';
const NOSE_SH = '#d9622a';
const NOSE_HI = '#ffd9a8';
const EYE = '#4ab84a';
const PLANT = '#4aa84a';
const PLANT_SH = '#2f7a36';
const PLANT_HI = '#8ee07a';
const LEAF = '#5ac85a';
const LEAF_SH = '#3a9a44';

const n1 = (v: number): string => String(Math.round(v * 10) / 10);
/** Outline width at a flower of reach R. */
const inkOf = (R: number): number => Math.round((1.25 + R * 0.0115) * 10) / 10;

// ---- petals -----------------------------------------------------------------------------

/** One petal pointing up from (0, 0): `l` long, `w` to each side, its tip bent by `bend`. */
function petal(l: number, w: number, fill: string, shade: string, sw: number, bend = 0): string {
  const d = `M0 0C${n1(-w * 1.1)} ${n1(-l * 0.22)} ${n1(-w * 1.15 + bend * 0.4)} ${n1(-l * 0.72)} ${n1(bend)} ${n1(-l)}C${n1(w * 1.15 + bend * 0.4)} ${n1(-l * 0.72)} ${n1(w * 1.1)} ${n1(-l * 0.22)} 0 0Z`;
  return (
    path(d, { fill }) +
    path(`M${n1(bend)} ${n1(-l)}C${n1(w * 1.15 + bend * 0.4)} ${n1(-l * 0.72)} ${n1(w * 1.1)} ${n1(-l * 0.22)} 0 0Q${n1(w * 0.5)} ${n1(-l * 0.5)} ${n1(bend)} ${n1(-l)}Z`, { fill: shade, opacity: 0.85 }) +
    path(`M0 ${n1(-l * 0.2)}Q${n1(bend * 0.1)} ${n1(-l * 0.5)} ${n1(bend * 0.6)} ${n1(-l * 0.78)}`, { stroke: shade, sw: sw * 0.6 }) +
    path(d, { stroke: INK, sw }) +
    path(`M${n1(-w * 0.52)} ${n1(-l * 0.4)}Q${n1(-w * 0.56)} ${n1(-l * 0.62)} ${n1(-w * 0.22 + bend * 0.5)} ${n1(-l * 0.8)}`, { stroke: '#ffffff', sw: sw * 0.85, opacity: 0.6 })
  );
}

/** The ring of petals round (0, 0). */
function petals(R: number, state: FlowerState, f: number, sw: number, giant: boolean): string {
  const s: string[] = [];
  const r = rng(state === 'achoo' ? 41 + f : 7);
  const n = 13;
  const root = R * 0.4;
  const len = R - root;
  const ring = (back: boolean) => {
    for (let k = 0; k < n; k++) {
      let a = (k / n) * 360 + (back ? 180 / n : 0);
      let l = len * (back ? 1 : 0.94);
      let w = R * 0.155;
      let bend = 0;
      const jig = r() * 2 - 1;
      if (state === 'awake' || state === 'blink') {
        a += (f ? 3 : 0) + jig * 2;
        l *= 1 + jig * 0.03;
      } else if (state === 'inhale') {
        // Pulled in and up, like shoulders.
        a -= Math.sin((a * Math.PI) / 180) * (f ? 9 : 5);
        l *= f ? 0.86 : 0.93;
        w *= f ? 0.9 : 0.95;
        bend = -Math.sin((a * Math.PI) / 180) * R * (f ? 0.09 : 0.05);
      } else if (state === 'achoo') {
        a += f ? jig * 13 : jig * 4;
        l *= f ? 0.9 + r() * 0.1 : 1.13 + jig * 0.05;
        w *= f ? 1 : 0.86;
        bend = f ? jig * R * 0.09 : 0;
      } else if (giant) {
        // Asleep: they hang.
        const sn = Math.sin((a * Math.PI) / 180);
        a += sn * 13;
        l *= 0.94;
        bend = sn * R * (f ? 0.075 : 0.06);
      }
      const odd = k % 2 === (back ? 0 : 1);
      s.push(group(petal(l, w, back ? (odd ? '#f0851c' : '#f2ac22') : odd ? PETAL_O : PETAL_Y, odd ? PETAL_O_SH : PETAL_Y_SH, sw, bend), `rotate(${n1(a)}) translate(0 ${n1(-root)})`));
    }
  };
  ring(true);
  ring(false);
  return s.join('');
}

/** Asleep: the petals folded over the head like a nightcap (chapter 3's), a
 *  few hanging round its chin. The face goes on top. */
function nightcap(r: number, sw: number, f: number): string {
  const u = r / 40;
  const s: string[] = [];
  const tip: Pt = [(34 + f * 2) * u, (-104 + f * 2) * u];
  for (let k = 0; k < 7; k++) {
    const t = k / 6;
    const bx = (-42 + t * 72) * u;
    const lean = (t - 0.5) * 24 * u;
    const o = k % 2 === 1;
    s.push(inked(`M${n1(bx)} ${n1(-14 * u)}Q${n1(bx - 11 * u + lean)} ${n1(-68 * u)} ${n1(tip[0] + (t - 0.6) * 10 * u)} ${n1(tip[1])}Q${n1(bx + 20 * u + lean)} ${n1(-62 * u)} ${n1(bx + 15 * u)} ${n1(-14 * u)}Z`, o ? PETAL_O : PETAL_Y, sw));
    s.push(path(`M${n1(bx + 10 * u)} ${n1(-22 * u)}Q${n1(bx + 13 * u + lean)} ${n1(-58 * u)} ${n1(tip[0] + (t - 0.5) * 8 * u)} ${n1(tip[1] + 9 * u)}`, { stroke: o ? PETAL_O_SH : PETAL_Y_SH, sw: 3.4 * u, opacity: 0.75 }));
  }
  s.push(path(`M${n1(-37 * u)} ${n1(-40 * u)}Q${n1(-32 * u)} ${n1(-66 * u)} ${n1(-10 * u)} ${n1(-82 * u)}`, { stroke: '#ffffff', sw: 2.4 * u, opacity: 0.55 }));
  // The pompom: two petal tips flopping over.
  s.push(group(petal(25 * u, 9 * u, PETAL_O, PETAL_O_SH, sw), `translate(${n1(tip[0] - 2 * u)} ${n1(tip[1] + 3 * u)}) rotate(${64 + f * 5})`));
  s.push(group(petal(23 * u, 8 * u, PETAL_Y, PETAL_Y_SH, sw), `translate(${n1(tip[0] - 2 * u)} ${n1(tip[1] + 3 * u)}) rotate(${118 + f * 6})`));
  for (let k = 0; k < 7; k++) {
    const a = 108 + k * 24;
    const o = k % 2 === 1;
    s.push(group(petal(27 * u, 10 * u, o ? PETAL_O : PETAL_Y, o ? PETAL_O_SH : PETAL_Y_SH, sw), `rotate(${a}) translate(0 ${n1(-39 * u)})`));
  }
  return s.join('');
}

// ---- the face ---------------------------------------------------------------------------

function disc(r: number, sw: number, id: string): string {
  const s: string[] = [];
  const rim = r * 0.13;
  s.push(circle(0, 0, r + rim, { fill: SEED, stroke: INK, sw }));
  const seeds = r > 60 ? 46 : 30;
  for (let k = 0; k < seeds; k++) {
    const a = (k / seeds) * Math.PI * 2;
    s.push(circle(Math.cos(a) * (r + rim * 0.46), Math.sin(a) * (r + rim * 0.46), r * 0.036, { fill: SEED_DK }));
  }
  s.push(circle(0, 0, r, { fill: `url(#${id})` }));
  s.push(path(`M${n1(r * 0.2)} ${n1(-r * 0.98)}A${n1(r)} ${n1(r)} 0 0 1 ${n1(r * 0.2)} ${n1(r * 0.98)}A${n1(r * 1.3)} ${n1(r * 1.3)} 0 0 0 ${n1(r * 0.2)} ${n1(-r * 0.98)}Z`, { fill: FACE_SH, opacity: 0.55 }));
  s.push(path(`M${n1(-r * 0.76)} ${n1(-r * 0.42)}A${n1(r * 0.87)} ${n1(r * 0.87)} 0 0 1 ${n1(-r * 0.2)} ${n1(-r * 0.84)}`, { stroke: '#fff6c8', sw: r * 0.07, opacity: 0.9 }));
  s.push(circle(0, 0, r, { stroke: INK, sw: sw * 0.9 }));
  return s.join('');
}

type EyeKind = 'open' | 'half' | 'shut' | 'squeeze' | 'dizzy';

/** One eye at (x, y), `e` its half-width; m = -1 left, 1 right. */
function eye(x: number, y: number, e: number, kind: EyeKind, m: number, look: Pt, sw: number): string {
  if (kind === 'shut') return path(`M${n1(x - e)} ${n1(y)}Q${n1(x)} ${n1(y + e * 0.9)} ${n1(x + e)} ${n1(y)}`, { stroke: INK, sw: sw * 1.35 }) + path(`M${n1(x + m * e)} ${n1(y + e * 0.06)}l${n1(m * e * 0.34)} ${n1(e * 0.26)}M${n1(x + m * e * 0.62)} ${n1(y + e * 0.36)}l${n1(m * e * 0.26)} ${n1(e * 0.36)}`, { stroke: INK, sw: sw * 0.8 });
  if (kind === 'squeeze') return path(`M${n1(x + m * e)} ${n1(y - e * 0.66)}L${n1(x - m * e * 0.75)} ${n1(y)}L${n1(x + m * e)} ${n1(y + e * 0.6)}`, { stroke: INK, sw: sw * 1.5 });
  const ry = e * 1.06;
  const s: string[] = [ellipse(x, y, e, ry, { fill: '#ffffff', stroke: INK, sw })];
  const ir = e * 0.62;
  const px = x + look[0] * e * 0.3;
  const py = y + e * 0.16 + look[1] * e * 0.24;
  s.push(circle(px, py, ir, { fill: EYE, stroke: INK, sw: sw * 0.7 }));
  if (kind === 'dizzy') {
    // A spiral where the pupil was.
    s.push(path(`M${n1(px)} ${n1(py)}q${n1(ir * 0.3)} ${n1(-ir * 0.3)} ${n1(ir * 0.36)} ${n1(ir * 0.1)}q${n1(-ir * 0.2)} ${n1(ir * 0.6)} ${n1(-ir * 0.72)} ${n1(ir * 0.12)}q${n1(-ir * 0.24)} ${n1(-ir * 0.9)} ${n1(ir * 0.62)} ${n1(-ir * 0.86)}`, { stroke: INK, sw: sw * 0.75 }));
  } else {
    s.push(path(`M${n1(px - ir * 0.7)} ${n1(py + ir * 0.4)}Q${n1(px)} ${n1(py + ir * 1.1)} ${n1(px + ir * 0.7)} ${n1(py + ir * 0.4)}`, { stroke: '#a8f08a', sw: ir * 0.24, opacity: 0.9 }));
    s.push(circle(px, py, ir * 0.5, { fill: '#10201a' }), circle(px - ir * 0.34, py - ir * 0.36, ir * 0.27, { fill: '#ffffff' }));
  }
  // The heavy upper lid, never quite up.
  const ly = kind === 'half' ? y - e * 0.22 : y - e * 0.52;
  const lx = Math.sqrt(Math.max(0, 1 - ((ly - y) / ry) ** 2)) * e + sw * 0.4;
  s.push(path(`M${n1(x - lx)} ${n1(ly)}C${n1(x - e * 0.92)} ${n1(y - ry * 1.36)} ${n1(x + e * 0.92)} ${n1(y - ry * 1.36)} ${n1(x + lx)} ${n1(ly)}Q${n1(x)} ${n1(ly - e * 0.16)} ${n1(x - lx)} ${n1(ly)}Z`, { fill: '#ffca5a', stroke: INK, sw: sw * 0.9 }));
  s.push(path(`M${n1(x + m * lx)} ${n1(ly)}l${n1(m * e * 0.3)} ${n1(-e * 0.16)}`, { stroke: INK, sw: sw * 0.9 }));
  return s.join('');
}

/** The soft round nose at (0, y): a bulb, a little wider below, the
 *  nostrils low on it (a nose, not a snout). Open, the left one is the big one. */
function noseArt(r: number, y: number, kind: NoseState, sw: number, squash: number, capsule: boolean): string {
  const k = { shut: 0.3, half: 0.35, open: 0.44 }[kind] * r;
  const kx = k * (1 + squash * 0.2);
  const ky = k * (1 - squash * 0.2);
  const at = (l: Pt[]): Pt[] => l.map(([a, b]) => [a * kx, b * ky + y] as Pt);
  const wing = kind === 'open' ? 1.1 : 1;
  const d = blob(at([[0, -0.98], [0.56, -0.8], [0.86, -0.28], [wing, 0.22], [wing * 0.92, 0.66], [0.5, 0.9], [0, 0.95], [-0.5, 0.9], [-wing * 0.92, 0.66], [-wing, 0.22], [-0.86, -0.28], [-0.56, -0.8]]));
  const s: string[] = [path(d, { fill: NOSE })];
  const [a1, a2, a3, a4, a5] = at([[0.62, -0.7], [1.02, 0.3], [0.1, 0.92], [0.7, 0.56], [0.6, -0.1]]);
  s.push(path(`M${a1.map(n1).join(' ')}Q${n1(a1[0] + kx * 0.12)} ${n1(a1[1] + ky * 0.5)} ${a2.map(n1).join(' ')}Q${n1(a2[0] - kx * 0.06)} ${n1(a3[1])} ${a3.map(n1).join(' ')}Q${a4.map(n1).join(' ')} ${a5.map(n1).join(' ')}Z`, { fill: NOSE_SH, opacity: 0.55 }));
  s.push(path(d, { stroke: INK, sw }));
  s.push(ellipse(-kx * 0.3, y - ky * 0.5, kx * 0.2, ky * 0.24, { fill: NOSE_HI, opacity: 0.95, extra: `transform="rotate(30 ${n1(-kx * 0.3)} ${n1(y - ky * 0.5)})"` }));
  if (kind === 'shut') {
    for (const m of [-1, 1]) s.push(path(`M${n1(m * kx * 0.7)} ${n1(y + ky * 0.66)}Q${n1(m * kx * 0.46)} ${n1(y + ky * 0.4)} ${n1(m * kx * 0.24)} ${n1(y + ky * 0.7)}`, { stroke: '#7a2a1c', sw: sw * 1.2 }));
    return s.join('');
  }
  for (const m of [-1, 1]) {
    const big = kind === 'open' && m < 0;
    const nr = r * (big ? 0.19 : kind === 'half' ? 0.1 : 0.115);
    const nh = r * (big ? 0.18 : kind === 'half' ? 0.062 : 0.085);
    const nx = r * (big ? -0.19 : m * (kind === 'half' ? 0.165 : 0.24));
    const ny = y + r * (big ? 0.12 : kind === 'half' ? 0.17 : 0.2);
    const tilt = `transform="rotate(${m * 24} ${n1(nx)} ${n1(ny)})"`;
    s.push(ellipse(nx, ny, nr, nh, { fill: '#6a1e20', stroke: INK, sw: sw * 0.8, extra: tilt }));
    s.push(ellipse(nx - m * nr * 0.06, ny - nh * 0.16, nr * 0.72, nh * 0.66, { fill: '#2e0c16', extra: tilt }));
    if (m < 0 && capsule) {
      const c = nr * 0.5;
      s.push(ellipse(nx + c * 0.1, ny + nh * 0.12, c, c * 0.72, { fill: '#c9b6f2', stroke: INK, sw: sw * 0.6 }), path(`M${n1(nx - c * 0.5)} ${n1(ny)}q${n1(c * 0.4)} ${n1(-c * 0.4)} ${n1(c * 0.8)} ${n1(-c * 0.2)}`, { stroke: '#ffffff', sw: sw * 0.6 }));
    }
  }
  return s.join('');
}

function face(state: FlowerState, f: number, r: number, sw: number, o: FlowerOpts): string {
  const s: string[] = [];
  const e = r * 0.25;
  const ex = r * 0.43;
  const ey = -r * 0.3;
  const nose: NoseState = o.nose ?? (state === 'inhale' ? (f ? 'open' : 'half') : state === 'achoo' && !f ? 'half' : 'shut');
  const cheek = (dy: number, k = 1) => {
    for (const m of [-1, 1]) s.push(ellipse(m * r * 0.66, r * (0.2 + dy), r * 0.18 * k, r * 0.12 * k, { fill: CHEEK, opacity: 0.75 }));
  };
  const brows = (dy: number, tilt: number) =>
    s.push(path([-1, 1].map((m) => `M${n1(m * (ex + e))} ${n1(ey - e * (1.35 + dy))}Q${n1(m * ex)} ${n1(ey - e * (1.9 + dy + tilt * 0.3))} ${n1(m * (ex - e * 0.8))} ${n1(ey - e * (1.4 + dy + tilt))}`).join(''), { stroke: SEED_DK, sw: sw * 1.3 }));
  const my = r * (nose === 'open' ? 0.74 : 0.64);
  switch (state) {
    case 'asleep':
      cheek(0);
      for (const m of [-1, 1]) s.push(eye(m * ex, ey + e * 0.3, e, 'shut', m, [0, 0], sw));
      s.push(ellipse(r * 0.02, my, r * (f ? 0.1 : 0.075), r * (f ? 0.095 : 0.06), { fill: MOUTH, stroke: INK, sw: sw * 0.9 }));
      break;
    case 'inhale':
      cheek(0.04);
      brows(f ? 0.5 : 0.2, 0.4);
      // Both eyes on the tip of its own nose.
      for (const m of [-1, 1]) s.push(eye(m * ex, ey, e * (f ? 1.06 : 1), f ? 'open' : 'half', m, [-m * 0.9, 0.9], sw));
      s.push(ellipse(0, my + r * 0.02, r * (f ? 0.13 : 0.09), r * (f ? 0.14 : 0.08), { fill: MOUTH, stroke: INK, sw }));
      break;
    case 'achoo':
      if (!f) {
        cheek(0.02, 1.15);
        for (const m of [-1, 1]) s.push(eye(m * ex, ey + e * 0.1, e * 1.05, 'squeeze', m, [0, 0], sw));
        // The blast: a mouth as wide as the face.
        const mw = r * 0.46;
        s.push(inked(`M${n1(-mw)} ${n1(r * 0.48)}Q0 ${n1(r * 0.36)} ${n1(mw)} ${n1(r * 0.48)}Q${n1(mw * 0.96)} ${n1(r * 0.92)} 0 ${n1(r * 0.92)}Q${n1(-mw * 0.96)} ${n1(r * 0.92)} ${n1(-mw)} ${n1(r * 0.48)}Z`, MOUTH, sw * 1.1));
        s.push(ellipse(0, r * 0.8, mw * 0.56, r * 0.09, { fill: TONGUE }));
      } else {
        cheek(0);
        brows(0.1, -0.4);
        s.push(eye(-ex, ey, e, 'dizzy', -1, [0, 0], sw), eye(ex, ey, e, 'dizzy', 1, [0, 0], sw));
        s.push(path(`M${n1(-r * 0.2)} ${n1(my)}q${n1(r * 0.07)} ${n1(-r * 0.08)} ${n1(r * 0.13)} 0t${n1(r * 0.13)} 0t${n1(r * 0.13)} 0`, { stroke: INK, sw: sw * 1.2 }));
      }
      break;
    default: {
      cheek(0);
      const look = o.look ?? [0.15, 0.1];
      const shut = state === 'blink';
      if (!shut) brows(o.eyes === 1 ? -0.1 : 0.05, 0.25);
      s.push(eye(-ex, ey, e, shut ? 'shut' : 'open', -1, look, sw));
      s.push(eye(ex, ey + (o.eyes === 1 ? e * 0.2 : 0), e, shut || o.eyes === 1 ? 'shut' : 'half', 1, look, sw));
      // One lid a little lower than the other, and a wide, sleepy smile.
      s.push(path(`M${n1(-r * 0.36)} ${n1(my - r * 0.1)}Q0 ${n1(my + r * 0.3)} ${n1(r * 0.36)} ${n1(my - r * 0.1)}`, { stroke: INK, sw: sw * 1.25 }));
      for (const m of [-1, 1]) s.push(path(`M${n1(m * r * 0.41)} ${n1(my - r * 0.08)}q${n1(-m * r * 0.06)} ${n1(-r * 0.05)} ${n1(-m * r * 0.09)} ${n1(-r * 0.06)}`, { stroke: INK, sw: sw * 0.9 }));
    }
  }
  s.push(noseArt(r, r * NOSE_Y, nose, sw, state === 'achoo' && !f ? 1 : 0, !!o.capsule));
  return s.join('');
}

/** The flower in one of its sizes and states, in that size's box (`FLOWERS`). */
export function flowerArt(size: FlowerSize, state: FlowerState, opts: FlowerOpts = {}): string {
  const B = FLOWERS[size];
  const f = (opts.f ?? 0) % 2;
  const sw = inkOf(B.R);
  const id = `flower-${size}-${state}-${f}`;
  const giant = size === 'giant';
  const folded = state === 'asleep' && !giant;
  const s: string[] = [folded ? nightcap(B.r, sw, f) : petals(B.R, state, f, sw, giant)];
  s.push(disc(B.r, sw, id), face(state, f, B.r, sw, opts));
  if (state === 'asleep' && opts.z !== false) {
    const z = giant ? 34 : 9 + B.r * 0.09;
    const [zx, zy] = giant ? [B.r * 1.38, -B.r * 1.45] : [-B.r * 1.0, -B.r * 1.35];
    const dir = giant ? 1 : -1;
    s.push(text(zx, zy, 'z', { size: z, fill: '#ffffff', stroke: INK, sw: sw * 1.6 }), text(zx + dir * z * 0.9, zy - z * 0.95 - f * 2, 'z', { size: Math.round(z * 0.74), fill: '#ffffff', stroke: INK, sw: sw * 1.4 }));
  }
  const tilt = folded ? -5 + f * 1.5 : state === 'asleep' ? 4 : state === 'awake' || state === 'blink' ? (f ? 1.5 : -1.5) : state === 'inhale' ? 0 : f ? 5 : 0;
  const dy = state === 'inhale' ? -B.R * (f ? 0.04 : 0.02) : state === 'achoo' && !f ? B.R * 0.02 : 0;
  return defs(radial(id, -B.r * 0.25, -B.r * 0.3, B.r * 1.3, [[0, '#fff0a0'], [0.6, FACE], [1, '#f8cc5c']])) + group(s, `translate(${B.cx} ${n1(B.cy + dy)}) rotate(${tilt})`);
}

// ---- vines --------------------------------------------------------------------------------

/** Points along a smooth line through `pts`, a few px apart, with normals. */
function along(pts: Pt[]): Array<{ p: Pt; n: Pt; ang: number; d: number }> {
  const c: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, e, g] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    const steps = Math.max(4, Math.round(Math.hypot(e[0] - b[0], e[1] - b[1]) / 4));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      c.push([0, 1].map((k) => 0.5 * (2 * b[k] + (e[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * e[k] - g[k]) * t * t + (3 * b[k] - a[k] - 3 * e[k] + g[k]) * t ** 3)) as Pt);
    }
  }
  c.push(pts[pts.length - 1]);
  let d = 0;
  return c.map((p, i) => {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(c.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i) d += Math.hypot(p[0] - a[0], p[1] - a[1]);
    return { p, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as Pt, ang: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, d };
  });
}

/** One leaf from its stalk at (x, y), `len` long, pointing at `deg` (0 = right, 90 = down). */
export function vineLeaf(x: number, y: number, len: number, deg: number): string {
  const L = len;
  const w = len * 0.42;
  const sw = Math.min(2.4, 1.1 + len * 0.026);
  const d = `M0 0C${n1(L * 0.2)} ${n1(-w * 1.1)} ${n1(L * 0.7)} ${n1(-w)} ${n1(L)} ${n1(w * 0.16)}C${n1(L * 0.7)} ${n1(w * 0.95)} ${n1(L * 0.24)} ${n1(w * 1.05)} 0 0Z`;
  const veins = [0.3, 0.5, 0.7].map((k) => `M${n1(L * k)} ${n1(w * 0.1 * k)}l${n1(L * 0.11)} ${n1(-w * 0.42)}M${n1(L * k)} ${n1(w * 0.1 * k)}l${n1(L * 0.1)} ${n1(w * 0.42)}`).join('');
  return group(
    path(d, { fill: LEAF }) +
      path(`M0 0Q${n1(L * 0.5)} ${n1(w * 0.12)} ${n1(L)} ${n1(w * 0.16)}C${n1(L * 0.7)} ${n1(w * 0.95)} ${n1(L * 0.24)} ${n1(w * 1.05)} 0 0Z`, { fill: LEAF_SH, opacity: 0.6 }) +
      path(`M${n1(L * 0.03)} 0Q${n1(L * 0.5)} ${n1(w * 0.12)} ${n1(L * 0.93)} ${n1(w * 0.15)}`, { stroke: PLANT_SH, sw: sw * 0.7 }) +
      (len > 18 ? path(veins, { stroke: PLANT_SH, sw: sw * 0.5, opacity: 0.8 }) : '') +
      path(d, { stroke: INK, sw }) +
      path(`M${n1(L * 0.16)} ${n1(-w * 0.52)}Q${n1(L * 0.42)} ${n1(-w * 0.8)} ${n1(L * 0.68)} ${n1(-w * 0.56)}`, { stroke: PLANT_HI, sw: sw * 0.9, opacity: 0.9 }),
    `translate(${n1(x)} ${n1(y)}) rotate(${n1(deg)})`
  );
}

const BUTT = 'style="stroke-linecap:butt"';

export interface VineOpts {
  /** The stem's width without its outline (default 10). */
  w?: number;
  /** Its width at the last point (default: the same). */
  wEnd?: number;
  /** Leaf length (default 26; 0: none) and the distance from one to the next (default 62). */
  leaf?: number;
  every?: number;
  /** Curly little tendrils between the leaves (default true). */
  curls?: boolean;
  seed?: number;
  /** Ends left open, without ink across, where another vine goes on. */
  open?: 'start' | 'end' | 'both';
}

/** A vine through the points `pts` (room or box coordinates): a fat inked
 *  stem, lit from above, leaves left and right in turn, curls between them.
 *  Give it a few points in a slack zigzag: it draws the waves. */
export function vine(pts: Pt[], opts: VineOpts = {}): string {
  const { w = 10, leaf = 26, every = 62, curls = true, seed = 1 } = opts;
  const wEnd = opts.wEnd ?? w;
  const r = rng(seed);
  const c = along(pts);
  const len = c[c.length - 1].d || 1;
  const W = (i: number) => w + (wEnd - w) * (c[i].d / len);
  const s: string[] = [];
  // Leaves and curls behind the stem.
  if (leaf > 0) {
    let k = 0;
    for (let d = every * 0.5; d < len - leaf * 0.3; d += every * (0.82 + r() * 0.36), k++) {
      const q = c.find((v) => v.d >= d);
      if (!q) break;
      const m = k % 2 ? 1 : -1;
      if (curls && k % 3 === 1) {
        const o: Pt = [q.p[0] - q.n[0] * m * w * 0.3, q.p[1] - q.n[1] * m * w * 0.3];
        const cd = 'M0 0C6 -10 18 -10 18 -1C18 6 9 6 9 0C9 -3 13 -3 13 0';
        s.push(group(path(cd, { stroke: INK, sw: 4 }) + path(cd, { stroke: PLANT_HI, sw: 1.7 }), `translate(${n1(o[0])} ${n1(o[1])}) rotate(${n1(q.ang - m * 50)}) scale(${n1(0.8 + w * 0.02)} ${m})`));
      }
      s.push(vineLeaf(q.p[0] + q.n[0] * m * w * 0.3, q.p[1] + q.n[1] * m * w * 0.3, leaf * (0.82 + r() * 0.36), q.ang + m * (48 + r() * 22)));
    }
  }
  const edge = (k: number) => c.map((v, i) => [v.p[0] + v.n[0] * W(i) * k, v.p[1] + v.n[1] * W(i) * k] as Pt);
  const outline = poly([...edge(0.5), ...edge(-0.5).reverse()]);
  // Which side is the shady one: the lower right.
  const sh = c.reduce((a, v) => a + v.n[0] * 0.5 + v.n[1], 0) >= 0 ? 1 : -1;
  const cap = (q: Pt, d: number) => circle(q[0], q[1], d / 2, { fill: PLANT, stroke: INK, sw: 2.2 });
  if (opts.open !== 'start' && opts.open !== 'both') s.push(cap(c[0].p, w));
  if (opts.open !== 'end' && opts.open !== 'both') s.push(cap(c[c.length - 1].p, wEnd));
  for (const k of [0.5, -0.5]) s.push(path(poly(edge(k), false), { stroke: INK, sw: 4.4, extra: BUTT }));
  s.push(path(outline, { fill: PLANT }));
  s.push(path(poly(edge(0.3 * sh), false), { stroke: PLANT_SH, sw: Math.max(1.6, w * 0.32), opacity: 0.8, extra: BUTT }));
  s.push(path(poly(edge(-0.24 * sh), false), { stroke: PLANT_HI, sw: Math.max(1.4, w * 0.15), opacity: 0.85, extra: BUTT }));
  // Knots across the stem.
  for (let i = 13; i < c.length - 6; i += 20) {
    const a = edge(0.42)[i];
    const b = edge(-0.42)[i];
    s.push(path(`M${n1(a[0])} ${n1(a[1])}Q${n1(c[i + 2].p[0])} ${n1(c[i + 2].p[1])} ${n1(b[0])} ${n1(b[1])}`, { stroke: PLANT_SH, sw: 1.3 }));
  }
  return s.join('');
}

// ---- the vine's end: a small sniffing nose -------------------------------------------------

/** The sniffing vine's end, pointing LEFT: the box, the joint where the room's
 *  `vine()` goes on (`w: VINENOSE.stem, open: 'start'`; it leaves the box level, to the right), and the tip of the nose. */
export const VINENOSE = { w: 128, h: 100, joint: { x: 124, y: 46 }, stem: 15, tip: { x: 22, y: 54 } };

/** `idle` f 0/1 (hanging about, bobbing), `sniff` f 0/1 (sniff… sniff…), `gulp`
 *  (SNIIIFF: one opening as big as tiny Peanut), `full` (cheeks round, very
 *  pleased, just after). */
export function vineNose(state: 'idle' | 'sniff' | 'gulp' | 'full', f = 0): string {
  const b = f % 2;
  const J = VINENOSE.joint;
  const open = state === 'gulp';
  const [nx, ny] = state === 'idle' ? [44, 56 - b * 3] : state === 'sniff' ? [38 + b * 4, 53 - b * 4] : open ? [50, 52] : [48, 56];
  const s: string[] = [];
  s.push(vine([[J.x + 0.5, J.y], [111, J.y - 0.6], [94, J.y - 4], [78, J.y + 2], [nx + 14, ny - 1]], { w: VINENOSE.stem, wEnd: 13, leaf: 0, open: 'start' }));
  s.push(vineLeaf(102, 38, 24, -118 + b * 5), vineLeaf(92, 49, 21, 66 - b * 5));
  // A collar of petals behind the nose: blown forwards when it sniffs.
  const R = open ? 25 : state === 'full' ? 22 : 19 + (state === 'sniff' ? b * 2 : 0);
  const fan = state === 'sniff' ? (b ? 16 : 6) : open ? 24 : 0;
  for (let k = 0; k < 9; k++) {
    // From straight up over the back to straight down.
    const a = -28 + (k / 8) * 236 + (k < 4.5 ? -1 : 1) * fan * Math.abs(k - 4) * 0.2;
    s.push(group(petal(17 + (k % 2) * 2, 6.6, k % 2 ? PETAL_O : PETAL_Y, k % 2 ? PETAL_O_SH : PETAL_Y_SH, 1.8), `translate(${nx + 4} ${ny}) rotate(${n1(a)}) translate(0 ${n1(-R * 0.72)})`));
  }
  // The nose.
  const rx = R * (open ? 1.12 : 1.08);
  const ry = R * (open ? 1.1 : state === 'sniff' && b ? 0.98 : 0.92);
  const d = blob([[-rx, 0], [-rx * 0.7, -ry * 0.72], [0, -ry], [rx * 0.7, -ry * 0.72], [rx, 0], [rx * 0.7, ry * 0.76], [0, ry * 0.96], [-rx * 0.7, ry * 0.76]].map(([x, y]) => [x + nx, y + ny] as Pt));
  s.push(path(d, { fill: NOSE }), path(`M${n1(nx + rx * 0.94)} ${n1(ny)}Q${n1(nx + rx * 0.7)} ${n1(ny + ry * 0.9)} ${n1(nx - rx * 0.1)} ${n1(ny + ry * 0.9)}Q${n1(nx + rx * 0.5)} ${n1(ny + ry * 0.5)} ${n1(nx + rx * 0.94)} ${n1(ny)}Z`, { fill: NOSE_SH, opacity: 0.6 }), path(d, { stroke: INK, sw: 2.2 }));
  s.push(ellipse(nx - rx * 0.02, ny - ry * 0.66, rx * 0.28, ry * 0.13, { fill: NOSE_HI, extra: `transform="rotate(-6 ${n1(nx)} ${n1(ny - ry * 0.66)})"` }));
  if (open) {
    s.push(ellipse(nx - rx * 0.2, ny + 2, rx * 0.72, ry * 0.7, { fill: '#5a1a22', stroke: INK, sw: 2 }), ellipse(nx - rx * 0.12, ny + 4, rx * 0.5, ry * 0.48, { fill: '#2e0c16' }));
    s.push(path(`M${n1(nx - rx * 0.8)} ${n1(ny + ry * 0.36)}Q${n1(nx - rx * 0.3)} ${n1(ny + ry * 0.94)} ${n1(nx + rx * 0.34)} ${n1(ny + ry * 0.54)}`, { stroke: NOSE_HI, sw: 1.8, opacity: 0.7 }));
  } else if (state === 'full') {
    // Mouth shut, corners up: mmm.
    s.push(path(`M${n1(nx - rx * 0.6)} ${n1(ny + ry * 0.1)}q3 5 7 1M${n1(nx - rx * 0.02)} ${n1(ny + ry * 0.12)}q3 5 7 1`, { stroke: '#7a2a1c', sw: 2.2 }));
    for (const x of [-0.72, 0.6]) s.push(ellipse(nx + rx * x, ny + ry * 0.34, 4.4, 3, { fill: CHEEK, opacity: 0.9 }));
  } else {
    // Nostrils low and close together (further apart they would be eyes).
    const x0 = nx - rx * 0.3;
    const y0 = ny + ry * 0.5;
    for (const m of [-1, 1]) {
      if (state === 'idle') s.push(path(`M${n1(x0 + m * 4.6 - 2.8)} ${n1(y0 + 1.6)}q2.8 -5 5.6 0`, { stroke: '#7a2a1c', sw: 2.2 }));
      else s.push(ellipse(x0 + m * (b ? 5 : 4.4), y0 - b * 0.6, b ? 4.4 : 3.1, b ? 4.6 : 3, { fill: '#5a1a22', stroke: INK, sw: 1.3 }));
    }
  }
  if (state === 'sniff' || open) {
    // Air going in.
    const k = open ? 1.3 : b ? 1 : 0.7;
    s.push(path(`M${n1(nx - rx - 12 * k)} ${n1(ny - 12)}q${n1(6 * k)} 1 ${n1(8 * k)} 6M${n1(nx - rx - 14 * k)} ${n1(ny + 4)}h${n1(8 * k)}M${n1(nx - rx - 11 * k)} ${n1(ny + 20)}q${n1(6 * k)} -1 ${n1(8 * k)} -6`, { stroke: '#ffffff', sw: 4 }) + path(`M${n1(nx - rx - 12 * k)} ${n1(ny - 12)}q${n1(6 * k)} 1 ${n1(8 * k)} 6M${n1(nx - rx - 14 * k)} ${n1(ny + 4)}h${n1(8 * k)}M${n1(nx - rx - 11 * k)} ${n1(ny + 20)}q${n1(6 * k)} -1 ${n1(8 * k)} -6`, { stroke: INK, sw: 1.5 }));
  }
  return s.join('');
}

// ---- gold dust ----------------------------------------------------------------------------

/** The gold dust of a sneeze: 4 frames round the box's centre; scale it to the flower. */
export const GOLDDUST = { w: 220, h: 180, cx: 110, cy: 90 };

function glint(x: number, y: number, r: number, fill = '#fffbe0'): string {
  const q = r * 0.2;
  return path(`M${n1(x)} ${n1(y - r)}Q${n1(x + q)} ${n1(y - q)} ${n1(x + r)} ${n1(y)}Q${n1(x + q)} ${n1(y + q)} ${n1(x)} ${n1(y + r)}Q${n1(x - q)} ${n1(y + q)} ${n1(x - r)} ${n1(y)}Q${n1(x - q)} ${n1(y - q)} ${n1(x)} ${n1(y - r)}Z`, { fill, stroke: '#c8821a', sw: 0.9 });
}

/** 0 the bang, 1 the big cloud, 2 it breaks up, 3 glitter sinking. */
export function goldDust(f: number): string {
  const { cx, cy } = GOLDDUST;
  const k = Math.min(3, Math.max(0, f));
  const r = rng(90 + k);
  const s: string[] = [];
  // A cloud of round billows: one outline under them all, then the light.
  const cloud = (x: number, y: number, rx: number, ry: number, seed: number, op = 1) => {
    const q = rng(seed);
    const n = Math.max(6, Math.round(rx / 4.4));
    const b = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + q() * 0.3;
      return [x + Math.cos(a) * rx * 0.72, y + Math.sin(a) * ry * 0.7, Math.min(rx, ry) * (0.34 + q() * 0.12)] as const;
    });
    const all = (dr: number, dx: number, dy: number, fill: string, core: number) => ellipse(x + dx, y + dy, rx * core, ry * core, { fill }) + b.map(([bx, by, br]) => circle(bx + dx, by + dy, Math.max(1, br + dr), { fill })).join('');
    return group(all(2.2, 0, 0, '#8a5210', 0.8) + all(0, 0, 0, '#f2ae2e', 0.78) + all(-ry * 0.09, -rx * 0.04, -ry * 0.07, '#ffd34a', 0.72) + ellipse(x - rx * 0.2, y - ry * 0.24, rx * 0.46, ry * 0.36, { fill: '#fff0a0' }), undefined, op < 1 ? `opacity="${op}"` : undefined);
  };
  if (k === 0) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const l = 46 + r() * 16;
      s.push(path(`M${n1(cx + Math.cos(a) * 34)} ${n1(cy + Math.sin(a) * 30)}L${n1(cx + Math.cos(a) * l)} ${n1(cy + Math.sin(a) * l * 0.86)}`, { stroke: '#c8821a', sw: 4.6 }), path(`M${n1(cx + Math.cos(a) * 34)} ${n1(cy + Math.sin(a) * 30)}L${n1(cx + Math.cos(a) * l)} ${n1(cy + Math.sin(a) * l * 0.86)}`, { stroke: '#ffe680', sw: 2.4 }));
    }
    s.push(cloud(cx, cy, 34, 29, 5));
  } else if (k === 1) {
    s.push(cloud(cx - 42, cy + 16, 34, 28, 11), cloud(cx + 44, cy + 12, 34, 28, 13), cloud(cx + 4, cy - 14, 50, 42, 17), cloud(cx - 2, cy + 28, 38, 26, 19));
  } else if (k === 2) {
    for (const [x, y, q, i] of [[-62, 14, 20, 21], [-28, -40, 17, 22], [8, 12, 24, 23], [40, -34, 15, 24], [66, 10, 19, 25], [-12, 48, 14, 26], [38, 46, 12, 27]] as number[][]) s.push(cloud(cx + x, cy + y, q, q * 0.84, i, 0.88));
  }
  // The dust itself: specks and glints, sinking in the last frame.
  const spread = [58, 88, 98, 98][k];
  const count = [16, 30, 46, 40][k];
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * spread;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d * 0.74 + (k === 3 ? 10 : 0);
    if (i % 5 === 0) s.push(glint(x, y, 5 + r() * 3.4));
    else s.push(circle(x, y, 1.4 + r() * 1.6, { fill: i % 2 ? '#fff0a0' : '#ffc62e', stroke: '#b8741a', sw: 0.8 }));
  }
  return s.join('');
}
