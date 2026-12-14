import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, circle, ellipse, group, path, poly, rng, type Pt } from '../../../game/art/toon';

/**
 * The bedroom mouse ("Squeak!"), later a stowaway in Kit's school bag: a
 * small brown mouse with big round pink ears, a long pink tail, whiskers and
 * two buck teeth, cel-shaded like Peanut.
 *
 * Drawn in design units with the ground at y 0 (about 44 units tall to the
 * ear tips) and scaled by K into a 64×34 frame — about 22 px tall at scale 1.
 * The markup has no ids, so a room may reuse `MOUSE_ACTOR.draw(...)` inside a
 * `<g transform>` of its own (e.g. Wanda holding the mouse).
 *
 * Poses: idle, walk (a scurry), talk, `peek` (head and front paws only, as if
 * looking out of a mouse hole at floor level: place the actor on the hole's
 * floor line) and `wrapped` (asleep in the gold chocolate paper, chocolate
 * on its face).
 *
 * `mouseRider()` is the same mouse as Number Seven, riding on Wanda's head
 * (her `wanda-mouse` texture set in wanda.ts).
 */

const M = {
  fur: '#8a5a3c',
  shade: '#66402a',
  light: '#a87250',
  belly: '#d9b28c',
  ear: '#f4a6b8',
  earShade: '#d9809a',
  nose: '#ec7590',
  pink: '#f2a7b3',
  pinkShade: '#d07f8f',
  eye: '#1a1321',
  cheek: '#f58ea5',
  tooth: '#fffaf0',
  choc: '#4a2412',
  chocLight: '#8a4f2c',
  gold: '#f2c84b',
  goldShade: '#c99124',
  goldLight: '#fff2ae',
  goldDark: '#8f6212',
  foilFold: '#a35d14',
  foilShine: '#fff8d6',
  foilBack: '#ffe9a0',
};

const K = 0.5;
/** The ink line width factor of every stroke. `mouseRider()` thickens it
 *  while it draws (he is drawn smaller on Wanda's head), then resets it. */
const LW_BASE = 1.15;
let LW = LW_BASE;
const W = 64;
const H = 34;
const GY = 32;

type View = 'front' | 'side' | 'back';
type Eyes = 'open' | 'blink' | 'half' | 'shut';
type Mouth = 'none' | 'smile' | 'open' | 'o';

interface MouseFrame {
  bob: number;
  head: { dx: number; dy: number; tilt: number };
  ear: number;
  eyes: Eyes;
  look: number;
  mouth: Mouth;
  /** Nose twitch (head units forward/up). */
  nose: number;
  /** Whisker angle offset (degrees). */
  whisk: number;
  /** Feet: near hind, near front, far hind, far front — x swing and lift. */
  feet: { x: number; lift: number }[];
  /** Tail wave phase (radians). */
  tail: number;
  /** Only the head and the front paws (looking out of the hole). */
  peek: boolean;
  /** Wrapped in the gold chocolate paper. */
  wrapped: boolean;
  /** Scurrying on all fours (front and back views; the side view always is). */
  scurry?: boolean;
  /** Chocolate smeared round the mouth and on a cheek. */
  choc?: boolean;
  breath: number;
  extra?: string;
}

const f1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const about = (x: number, y: number, k: number): string => `translate(${f1(x)} ${f1(y)}) scale(${k}) translate(${f1(-x)} ${f1(-y)})`;
const rot = (deg: number, x: number, y: number): string => `rotate(${f1(deg)} ${f1(x)} ${f1(y)})`;

function smooth(p: Pt[]): string {
  const m = p.length;
  let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
  for (let i = 0; i < m; i++) {
    const p0 = p[(i - 1 + m) % m];
    const p1 = p[i];
    const p2 = p[(i + 1) % m];
    const p3 = p[(i + 2) % m];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d + 'Z';
}

const ellD = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${f1(cx - rx)} ${f1(cy)}A${f1(rx)} ${f1(ry)} 0 1 0 ${f1(cx + rx)} ${f1(cy)}A${f1(rx)} ${f1(ry)} 0 1 0 ${f1(cx - rx)} ${f1(cy)}Z`;

/** Shade fill, a lit copy shrunk towards the upper left, the ink line. */
function shaded(d: string, fill: string, shadeC: string, ax: number, ay: number, k: number, sw = 2.2): string {
  return path(d, { fill: shadeC }) + group(path(d, { fill }), about(ax, ay, k)) + path(d, { stroke: INK, sw: sw * LW });
}

function cr(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const t2 = t * t;
  const t3 = t2 * t;
  const c = (a: number, b: number, c2: number, d: number) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])];
}

function sample(pts: Pt[], per = 5): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) out.push(cr(p0, pts[i], pts[i + 1], p3, j / per));
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** The long pink tail: a tapering tube along a centre line, round tip. */
function tail(pts: Pt[], w0 = 3.6, w1 = 1.3): string {
  const c = sample(pts, 6);
  const n = c.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  const shadeL: Pt[] = [];
  let nx = 0;
  let ny = 0;
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    nx = -(b[1] - a[1]) / l;
    ny = (b[0] - a[0]) / l;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    left.push([c[i][0] + nx * w, c[i][1] + ny * w]);
    right.push([c[i][0] - nx * w, c[i][1] - ny * w]);
    // The shade on the lower side of the tube.
    const s = nx + ny * 2 > 0 ? 0.45 : -0.45;
    shadeL.push([c[i][0] + nx * w * s, c[i][1] + ny * w * s]);
  }
  const tip = c[n - 1];
  const cap: Pt[] = [];
  for (let k = 1; k < 5; k++) {
    const a = (k / 5) * Math.PI;
    cap.push([tip[0] + (nx * Math.cos(a) + ny * Math.sin(a)) * (w1 / 2), tip[1] + (ny * Math.cos(a) - nx * Math.sin(a)) * (w1 / 2)]);
  }
  const d = poly([...left, ...cap, ...right.reverse()]);
  return (
    path(d, { fill: M.pink }) +
    path(poly(shadeL.slice(0, n - 2), false), { stroke: M.pinkShade, sw: w1 * 0.7 }) +
    path(d, { stroke: INK, sw: 1.7 * LW })
  );
}

/** A foot or paw: a pink oval with two toe lines. */
function foot(x: number, y: number, rx: number, ry: number, dark = false, toes = true): string {
  const s = [ellipse(x, y, rx, ry, { fill: dark ? M.pinkShade : M.pink, stroke: INK, sw: 1.5 * LW })];
  if (toes && !dark) s.push(path(`M${f1(x + rx * 0.2)} ${f1(y - ry * 0.9)}v${f1(ry * 0.9)}M${f1(x + rx * 0.6)} ${f1(y - ry * 0.7)}v${f1(ry * 0.7)}`, { stroke: M.pinkShade, sw: 0.7 * LW }));
  return s.join('');
}

function eye(x: number, y: number, rx: number, ry: number, e: Eyes, look: number): string {
  if (e === 'blink' || e === 'shut') {
    // Shut: a happy, sleepy arc with a lash.
    return path(`M${f1(x - rx)} ${f1(y + 0.4)}Q${f1(x)} ${f1(y + ry * 0.9)} ${f1(x + rx)} ${f1(y + 0.4)}`, { stroke: INK, sw: 1.4 * LW });
  }
  const s = [ellipse(x, y, rx, ry, { fill: M.eye })];
  s.push(circle(x - rx * 0.28 + look * 0.5, y - ry * 0.35, rx * 0.42, { fill: '#fff' }));
  s.push(circle(x + rx * 0.35 + look * 0.5, y + ry * 0.35, rx * 0.18, { fill: '#fff' }));
  if (e === 'half') {
    // A heavy lid over the top half.
    s.push(path(`M${f1(x - rx * 1.15)} ${f1(y - ry * 0.05)}A${f1(rx * 1.15)} ${f1(ry * 1.15)} 0 0 1 ${f1(x + rx * 1.15)} ${f1(y - ry * 0.05)}Z`, { fill: M.fur }));
    s.push(path(`M${f1(x - rx * 1.1)} ${f1(y - ry * 0.05)}L${f1(x + rx * 1.1)} ${f1(y - ry * 0.05)}`, { stroke: INK, sw: 1.3 * LW }));
  }
  return s.join('');
}

/** A big round ear: fur rim, pink inside with a shade crescent. */
function ear(x: number, y: number, r: number, inX: number, inY: number, back: boolean, dark = false): string {
  const s = [circle(x, y, r, { fill: dark ? M.shade : M.fur })];
  if (back) {
    // From behind: fur, a lighter rim at the top.
    s.push(group(circle(x, y, r, { fill: M.light }), about(x - r * 0.3, y - r * 0.5, 0.55)));
  } else {
    s.push(circle(x + inX, y + inY, r * 0.7, { fill: dark ? M.earShade : M.ear }));
    s.push(path(`M${f1(x + inX - r * 0.5)} ${f1(y + inY + r * 0.42)}A${f1(r * 0.7)} ${f1(r * 0.7)} 0 0 0 ${f1(x + inX + r * 0.62)} ${f1(y + inY + r * 0.2)}`, { stroke: M.earShade, sw: 1.6 * LW }));
  }
  s.push(circle(x, y, r, { stroke: INK, sw: 1.8 * LW }));
  return s.join('');
}

function whiskers(x: number, y: number, dir: number, angle: number): string {
  const s: string[] = [];
  [-16, 0, 16].forEach((a, i) => {
    const t = ((a + angle) * Math.PI) / 180;
    const len = 9.5 - Math.abs(i - 1) * 1.2;
    const ex = x + dir * Math.cos(t) * len;
    const ey = y + Math.sin(t) * len;
    s.push(path(`M${f1(x)} ${f1(y)}Q${f1((x + ex) / 2 + dir * 0.4)} ${f1((y + ey) / 2 - 1)} ${f1(ex)} ${f1(ey)}`, { stroke: INK, sw: 0.75 * LW, opacity: 0.85 }));
  });
  return s.join('');
}

/** Mouth under the nose; the two buck teeth show whenever it is open. */
function mouth(x: number, y: number, m: Mouth, front: boolean): string {
  if (m === 'none') return '';
  if (m === 'smile') {
    return front
      ? path(`M${f1(x - 2.6)} ${f1(y)}q1.3 1.5 2.6 0q1.3 1.5 2.6 0`, { stroke: INK, sw: 1.1 * LW })
      : path(`M${f1(x - 2.4)} ${f1(y)}q1.6 1.4 3.2 -0.2`, { stroke: INK, sw: 1.1 * LW });
  }
  const rx = m === 'o' ? 1.6 : 2.3;
  const ry = m === 'o' ? 2 : 2.5;
  const cx = front ? x : x - 0.4;
  return (
    ellipse(cx, y + ry * 0.6, rx, ry, { fill: '#5a1f2a', stroke: INK, sw: 1.1 * LW }) +
    path(`M${f1(cx - 1.3)} ${f1(y - 0.2)}h2.6v2.1h-2.6Z`, { fill: M.tooth, stroke: INK, sw: 0.6 * LW }) +
    path(`M${f1(cx)} ${f1(y - 0.2)}v2.1`, { stroke: INK, sw: 0.5 * LW })
  );
}

/** A chocolate smear: a wobbly brown blob with a glint, `rx` × `ry`. */
function chocSmear(x: number, y: number, rx: number, ry: number, seed: number): string {
  const r = rng(seed);
  const pts: Pt[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const k = 0.75 + r() * 0.45;
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  return path(smooth(pts), { fill: M.choc, opacity: 0.92 }) + ellipse(x - rx * 0.35, y - ry * 0.35, rx * 0.28, ry * 0.2, { fill: M.chocLight });
}

function zees(x: number, y: number, f: number): string {
  const s: string[] = [];
  for (let i = 0; i < 2; i++) {
    const k = ((f + i * 2) % 4) / 4;
    const zx = x + k * 6 + i * 2;
    const zy = y - k * 9 - i * 2;
    const r = 1.6 + k * 1.4;
    s.push(path(`M${f1(zx - r)} ${f1(zy - r)}h${f1(r * 2)}l${f1(-r * 2)} ${f1(r * 2)}h${f1(r * 2)}`, { stroke: INK, sw: 1 * LW, opacity: Math.round((1 - k * 0.6) * 100) / 100 }));
  }
  return s.join('');
}

// ---- the gold paper ---------------------------------------------------------------------

/** A crinkled outline: every edge broken into little zig-zags. */
function crinkle(pts: Pt[], amp: number, seed: number): Pt[] {
  const r = rng(seed);
  const out: Pt[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = Math.max(1, Math.round(len / 2.8));
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const o = j === 0 ? 0 : (j % 2 ? 1 : -0.5) * amp * (0.6 + r() * 0.8);
      out.push([a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o]);
    }
  }
  return out;
}

/** Crumpled gold foil: a crinkled edge, cel-shaded, with creases — each a
 *  fold shadow beside a pale shine, the contrast that makes it metal. */
function foil(pts: Pt[], seed: number, light: Pt, creases: Pt[][], fill = M.gold): string {
  const d = poly(crinkle(pts, 1.2, seed));
  const s = [path(d, { fill: M.goldShade }), group(path(d, { fill }), about(light[0], light[1], 0.84))];
  for (const c of creases) {
    s.push(path(poly(c, false), { stroke: M.foilFold, sw: 1.1 * LW }));
    s.push(path(poly(c.map(([x, y]) => [x + 0.8, y - 0.7] as Pt), false), { stroke: M.foilShine, sw: 0.9 * LW }));
  }
  return s.join('') + path(d, { stroke: INK, sw: 1.8 * LW });
}

/** A turned-back corner: the paler reverse of the foil. */
function foilCorner(pts: Pt[]): string {
  return path(poly(pts), { fill: M.foilBack, stroke: INK, sw: 1.4 * LW }) + path(poly([pts[0], pts[2]], false), { stroke: M.goldShade, sw: 0.9 * LW });
}

function glints(pts: Pt[]): string {
  return pts.map(([x, y], i) => path(`M${f1(x)} ${f1(y - (i ? 1.8 : 2.6))}l0.6 ${i ? 1.2 : 1.8}l${i ? 1.2 : 1.8} 0.6l${i ? -1.2 : -1.8} 0.6l-0.6 ${i ? 1.2 : 1.8}l-0.6 ${i ? -1.2 : -1.8}l${i ? -1.2 : -1.8} -0.6l${i ? 1.2 : 1.8} -0.6Z`, { fill: M.goldLight })).join('');
}

// ---- side view (facing right) -----------------------------------------------------------

/** Heads a size too big: it is a cartoon mouse. */
const HEAD_K = 1.12;
const HEAD_SIDE: Pt = [10.5, -18.5];
const HEAD_SHAPE_SIDE: Pt[] = [[-8.5, -1], [-5, -8.5], [2, -9.5], [8, -6], [13.5, -1.6], [16.4, 1.2], [13, 4.4], [5, 6.4], [-3, 6.6], [-8, 4]];

function headSide(fr: MouseFrame): string {
  const s: string[] = [];
  // Far ear behind the head.
  s.push(group(ear(2.6, -12, 6.4, 0.6, 0.4, false, true), rot(fr.ear * 0.6, 2, -6)));
  s.push(shaded(smooth(HEAD_SHAPE_SIDE), M.fur, M.shade, -4, -7, 0.84));
  // A lighter muzzle and chin.
  s.push(path(`M5.5 5.6Q11 6 13.6 3.6Q15.4 1.8 15.6 1.2Q12 2.6 8 2.4Q5 3 5.5 5.6Z`, { fill: M.belly }));
  s.push(path(`M5 6.4Q10.5 6.2 13 4.4`, { stroke: INK, sw: 1.2 * LW }));
  // The near ear.
  s.push(group(ear(-2.6, -10.8, 7.9, 0.9, 0.7, false), rot(fr.ear, -3, -4)));
  s.push(ellipse(6.8, 2.6, 2.3, 1.3, { fill: M.cheek, opacity: 0.7 }));
  if (fr.choc) s.push(chocSmear(12, 4.6, 3.6, 2.3, 7), chocSmear(5.8, 2.6, 2.4, 1.6, 9));
  s.push(eye(5.6, -2.6, 2.9, 3.5, fr.eyes, fr.look));
  s.push(mouth(12.6, 4.2, fr.mouth, false));
  // The nose with its twitch, then the whiskers.
  const nx = 16.4 + fr.nose * 0.6;
  const ny = 0.6 - fr.nose * 0.4;
  s.push(circle(nx, ny, 2.3, { fill: M.nose, stroke: INK, sw: 1.3 * LW }));
  s.push(circle(nx - 0.6, ny - 0.8, 0.7, { fill: '#fff', opacity: 0.85 }));
  s.push(whiskers(12.6, 1.8, 1, fr.whisk));
  return group(s, `translate(${f1(HEAD_SIDE[0] + fr.head.dx)} ${f1(HEAD_SIDE[1] + fr.head.dy + fr.bob)}) rotate(${f1(fr.head.tilt)}) scale(${HEAD_K})`);
}

function tailSide(fr: MouseFrame): string {
  const w = Math.sin(fr.tail);
  const v = Math.cos(fr.tail);
  return tail([
    [-12.5, -6 + fr.bob],
    [-20, -4.5 + w],
    [-31, -6 + w * 2.4],
    [-38, -11 + v * 2],
    [-40, -18 + w * 1.6],
    [-36, -21 + v],
  ]);
}

function bodySide(fr: MouseFrame, withTail = true): string {
  const s: string[] = [];
  const [nh, nf, fh, ff] = fr.feet;
  const b = fr.bob;
  if (withTail) s.push(tailSide(fr));
  // Far feet, darker, behind the body.
  s.push(foot(-4.5 + fh.x, -1 - fh.lift, 4.2, 1.8, true, false));
  s.push(foot(12 + ff.x, -1 - ff.lift, 3, 1.6, true, false));
  const body = smooth([[-14, -9.5 + b], [-10.5, -17.5 + b], [-1.5, -21.5 + b], [7.5, -19 + b], [12.5, -12 + b], [10, -4 + b], [2, -1.6 + b], [-8.5, -1.8 + b], [-13.5, -4 + b]]);
  s.push(path(body, { fill: M.shade }), group(path(body, { fill: M.fur }), about(-8, -18 + b, 0.86)));
  // Belly and the haunch.
  s.push(path(`M-6 ${f1(-2 + b)}Q2 ${f1(-1.2 + b)} 10.5 ${f1(-5 + b)}Q8 ${f1(-9 + b)} 1 ${f1(-8 + b)}Q-4 ${f1(-6 + b)} -6 ${f1(-2 + b)}Z`, { fill: M.belly }));
  s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  s.push(path(`M-13 ${f1(-8.5 + b)}Q-9.5 ${f1(-15 + b)} -4 ${f1(-11 + b)}`, { stroke: M.shade, sw: 1.4 * LW }));
  // Near feet.
  s.push(foot(-7.5 + nh.x, -1.1 - nh.lift, 4.6, 2, false));
  // A short foreleg to the paw.
  s.push(path(`M${f1(8 + nf.x * 0.4)} ${f1(-8 + b)}Q${f1(10 + nf.x * 0.8)} ${f1(-4 - nf.lift)} ${f1(11 + nf.x)} ${f1(-2 - nf.lift)}`, { stroke: INK, sw: 4.6 * LW }));
  s.push(path(`M${f1(8 + nf.x * 0.4)} ${f1(-8 + b)}Q${f1(10 + nf.x * 0.8)} ${f1(-4 - nf.lift)} ${f1(11 + nf.x)} ${f1(-2 - nf.lift)}`, { stroke: M.fur, sw: 2.2 * LW }));
  s.push(foot(12.5 + nf.x, -1.1 - nf.lift, 3.2, 1.7, false));
  return s.join('');
}

function sideFigure(fr: MouseFrame): string {
  if (fr.peek) {
    // Out of the hole to the right: the head low, one paw on the floor.
    const s: string[] = [];
    s.push(foot(9, -1.2, 3.2, 1.7, true, false));
    s.push(headSide({ ...fr, bob: 0, head: { dx: fr.head.dx - 6, dy: fr.head.dy + 9, tilt: fr.head.tilt } }));
    s.push(foot(13.5, -1.2, 3.4, 1.8, false));
    return s.join('');
  }
  if (fr.wrapped) {
    // Tucked up in the crumpled chocolate paper like a blanket: the lump of
    // the body, the head on top, the hem pulled up under the chin with its
    // corner turned back, two paws holding it.
    const br = fr.breath;
    const b = (y: number) => y - br;
    const s: string[] = [];
    s.push(tail([[-12, -2], [-19, -0.6], [-25, -2.4], [-26, -7.4], [-22, -9]], 3.4, 1.4));
    s.push(
      foil(
        [[-14, 0.4], [-16.2, -6], [-14, b(-13)], [-7.5, b(-17)], [2, b(-17.4)], [10.5, b(-13)], [14.6, -7], [14, -1.6], [10, 0.6], [0, 1]],
        1,
        [-10, -14],
        [[[-11, -1.6], [-8.6, -6], [-10.6, -9.4]], [[2.6, -0.6], [5.6, -4.6], [9.6, -5.4]], [[-4, -2], [-1.6, -6.4]]],
      ),
    );
    s.push(group(headSide({ ...fr, bob: 0 }), `translate(-6 ${f1(4.5 - br)})`));
    s.push(foil([[-14, b(-15.6)], [-4, b(-14.2)], [6, b(-10)], [15.2, b(-6.8)], [15.6, b(-3.2)], [6, b(-5.8)], [-4, b(-10)], [-13.6, b(-11.2)]], 4, [-10, -15], [[[-8, b(-11.6)], [-5.6, b(-14.4)]], [[4, b(-7)], [6.6, b(-9.8)]]]));
    s.push(foilCorner([[14.6, b(-7)], [20.2, b(-1.4)], [13.2, b(-2.6)]]));
    // Paws clutching the hem.
    s.push(foot(10, b(-7.6), 2.4, 1.7, false, false), foot(4.2, b(-10), 2.4, 1.7, false, false));
    s.push(glints([[-7.5, -4], [11.5, -3]]));
    return s.join('');
  }
  return bodySide(fr) + headSide(fr);
}

// ---- front view -------------------------------------------------------------------------

const HEAD_FRONT: Pt = [0, -27];
const HEAD_SHAPE_FRONT: Pt[] = [[-11, -0.5], [-9, -7.5], [0, -10.5], [9, -7.5], [11, -0.5], [7.5, 5.6], [0, 8.4], [-7.5, 5.6]];

function headFront(fr: MouseFrame): string {
  const s: string[] = [];
  s.push(group(ear(-10.5, -9, 8, 0.8, 0.6, false), rot(-fr.ear, -7, -5)));
  s.push(group(ear(10.5, -9, 8, -0.8, 0.6, false), rot(fr.ear, 7, -5)));
  s.push(shaded(smooth(HEAD_SHAPE_FRONT), M.fur, M.shade, -4, -6, 0.86));
  s.push(path(`M-5.6 4.6Q0 9.8 5.6 4.6Q4 1.6 0 1.6Q-4 1.6 -5.6 4.6Z`, { fill: M.belly }));
  s.push(path(smooth(HEAD_SHAPE_FRONT), { stroke: INK, sw: 2.2 * LW }));
  s.push(ellipse(-7.2, 3, 2.2, 1.3, { fill: M.cheek, opacity: 0.7 }), ellipse(7.2, 3, 2.2, 1.3, { fill: M.cheek, opacity: 0.7 }));
  if (fr.choc) s.push(chocSmear(-0.6, 5.6, 4.4, 2.5, 7), chocSmear(7.4, 2.8, 2.5, 1.7, 9));
  s.push(eye(-4.6, -1.8, 2.6, 3.3, fr.eyes, fr.look), eye(4.6, -1.8, 2.6, 3.3, fr.eyes, fr.look));
  s.push(mouth(0, 4.6, fr.mouth, true));
  const ny = 2.4 - fr.nose * 0.6;
  s.push(ellipse(0, ny, 2.5, 2, { fill: M.nose, stroke: INK, sw: 1.3 * LW }));
  s.push(circle(-0.7, ny - 0.7, 0.7, { fill: '#fff', opacity: 0.85 }));
  s.push(whiskers(-4, 3.4, -1, fr.whisk), whiskers(4, 3.4, 1, fr.whisk));
  return group(s, `translate(${f1(HEAD_FRONT[0] + fr.head.dx)} ${f1(HEAD_FRONT[1] + fr.head.dy + fr.bob)}) rotate(${f1(fr.head.tilt)}) scale(${HEAD_K})`);
}

function tailFront(fr: MouseFrame): string {
  const w = Math.sin(fr.tail);
  return tail([
    [6, -4],
    [13, -2.5],
    [19.5, -5 + w],
    [21.5, -12 + w * 1.4],
    [18, -16.5 + w],
    [14.5, -14],
  ]);
}

function frontFigure(fr: MouseFrame): string {
  const s: string[] = [];
  const b = fr.bob;
  if (fr.peek) {
    // Only the head and the front paws, low over the floor.
    s.push(headFront({ ...fr, bob: 0, head: { dx: fr.head.dx, dy: fr.head.dy + 15.5, tilt: fr.head.tilt } }));
    s.push(foot(-6.5, -1.2, 3.4, 1.9, false), foot(6.5, -1.2, 3.4, 1.9, false));
    return s.join('');
  }
  if (fr.wrapped) {
    const br = fr.breath;
    const y = (v: number) => v - br;
    s.push(tail([[8, -2], [14, -1], [19, -3], [20, -8], [16.5, -9.5]], 3.4, 1.4));
    s.push(
      foil(
        [[-13.4, 0.8], [-15.4, -6.6], [-14, y(-14)], [-8, y(-19)], [0, y(-19.6)], [8, y(-19)], [14, y(-14)], [15.4, -6.6], [13.4, 0.8], [0, 1.2]],
        2,
        [-9, -16],
        [[[-10.4, -1.4], [-7.6, -5.6], [-9.6, -9]], [[3, -0.8], [6.6, -5], [10.6, -6.6]], [[-2.6, -1.6], [0, -6]]],
      ),
    );
    s.push(group(headFront({ ...fr, bob: 0 }), `translate(0 ${f1(4 - br)})`));
    s.push(foil([[-14, y(-14.6)], [0, y(-12.8)], [14, y(-14.6)], [14.4, y(-10.6)], [0, y(-8.8)], [-14.2, y(-10.6)]], 5, [-10, -15], [[[-7, y(-10)], [-5, y(-13)]], [[6, y(-10)], [8.4, y(-13.2)]]]));
    s.push(foilCorner([[-14.2, y(-14.8)], [-19.2, y(-7.6)], [-12.2, y(-9.4)]]));
    // Paws holding the hem up on both sides of the chin.
    s.push(foot(-7.4, y(-12.6), 2.3, 1.7, false, false), foot(7.4, y(-12.6), 2.3, 1.7, false, false));
    s.push(glints([[-6.5, -4], [9.5, -3]]));
    return s.join('');
  }
  if (fr.scurry) {
    // On all fours, coming towards us: the head low and forward over the
    // front paws, the haunches either side behind it, the tail waving up
    // behind — the same low scurry as in profile.
    const [nh, nf, fh, ff] = fr.feet;
    const w = Math.sin(fr.tail);
    s.push(tail([[6, -8 + b], [14, -9 + b], [20, -12 + w], [22.4, -18 + w * 1.4], [20, -22.4 + w], [17.2, -20.6]]));
    for (const [m, ft] of [[-1, nh], [1, fh]] as const) {
      s.push(shaded(ellD(m * 8.6, -6.4 + b - ft.lift * 0.5, 5.2, 5), M.fur, M.shade, m * 8.6 - 2, -9 + b, 0.8));
      s.push(foot(m * 10.2, -1.1 - ft.lift, 3.4, 1.7, true, false));
    }
    s.push(shaded(ellD(0, -10.5 + b, 9.6, 8.2), M.fur, M.shade, -4, -15 + b, 0.84));
    s.push(headFront({ ...fr, head: { dx: fr.head.dx, dy: fr.head.dy + 13.5, tilt: fr.head.tilt } }));
    s.push(foot(-5.4 + nf.x * 0.2, -1.2 - nf.lift, 3.3, 1.8, false), foot(5.4 + ff.x * 0.2, -1.2 - ff.lift, 3.3, 1.8, false));
    return s.join('');
  }
  s.push(tailFront(fr));
  const [l, r] = [fr.feet[0], fr.feet[1]];
  const body = smooth([[0, -22 + b], [8.5, -18.5 + b], [11.5, -9.5 + b], [9, -2 + b], [0, -0.8 + b], [-9, -2 + b], [-11.5, -9.5 + b], [-8.5, -18.5 + b]]);
  s.push(path(body, { fill: M.shade }), group(path(body, { fill: M.fur }), about(-5, -17 + b, 0.86)));
  s.push(ellipse(0, -8.5 + b, 6.4, 6.8, { fill: M.belly }));
  s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  s.push(foot(-5.5, -1.1 - l.lift, 3.8, 2, false), foot(5.5, -1.1 - r.lift, 3.8, 2, false));
  // Little arms, the pink hands held up at the chest.
  for (const m of [-1, 1]) {
    const arm = `M${f1(m * 8.2)} ${f1(-17 + b)}Q${f1(m * 7.4)} ${f1(-12.5 + b)} ${f1(m * 3.9)} ${f1(-12.6 + b)}`;
    s.push(path(arm, { stroke: INK, sw: 4.4 * LW }), path(arm, { stroke: M.fur, sw: 2.1 * LW }));
    s.push(circle(m * 3.4, -12.9 + b, 1.7, { fill: M.pink, stroke: INK, sw: 1.2 * LW }));
  }
  s.push(headFront(fr));
  return s.join('');
}

// ---- back view --------------------------------------------------------------------------

function headBack(fr: MouseFrame, dy = 0, whisk = true): string {
  const s: string[] = [];
  if (whisk) s.push(whiskers(-8, 2.4, -1, fr.whisk + 6), whiskers(8, 2.4, 1, fr.whisk + 6));
  const head = ellD(0, 0, 10.5, 9.4);
  s.push(shaded(head, M.fur, M.shade, -4, -5, 0.84));
  s.push(group(ear(-10, -9, 8, 0, 0, true), rot(-fr.ear, -7, -5)));
  s.push(group(ear(10, -9, 8, 0, 0, true), rot(fr.ear, 7, -5)));
  return group(s, `translate(${f1(fr.head.dx)} ${f1(HEAD_FRONT[1] + fr.head.dy + fr.bob + dy)}) rotate(${f1(fr.head.tilt)}) scale(${HEAD_K})`);
}

function backFigure(fr: MouseFrame): string {
  const s: string[] = [];
  const b = fr.bob;
  if (fr.peek) {
    // Turned away into the hole: the back of the head and the ears.
    s.push(foot(-6.5, -1.2, 3.4, 1.9, true, false), foot(6.5, -1.2, 3.4, 1.9, true, false));
    s.push(headBack({ ...fr, bob: 0 }, 15.5));
    return s.join('');
  }
  if (fr.wrapped) {
    const br = fr.breath;
    const y = (v: number) => v - br;
    s.push(
      foil(
        [[-13.4, 0.8], [-15.4, -6.6], [-14, y(-14)], [-8, y(-19)], [0, y(-19.6)], [8, y(-19)], [14, y(-14)], [15.4, -6.6], [13.4, 0.8], [0, 1.2]],
        3,
        [-9, -16],
        [[[-9.6, -1.4], [-6.6, -6], [-8.6, -10]], [[4, -0.8], [7.6, -5.4], [11, -7]]],
      ),
    );
    s.push(headBack({ ...fr, bob: 0 }, 4 - br));
    s.push(foil([[-14, y(-14.6)], [0, y(-13.4)], [14, y(-14.6)], [14.4, y(-10.6)], [0, y(-9.4)], [-14.2, y(-10.6)]], 6, [-10, -15], [[[-5, y(-10.4)], [-3, y(-13.4)]]]));
    s.push(glints([[7, -4]]));
    s.push(tail([[3, -2], [8, -0.4], [15, -1.2], [18.5, -5.4], [15.5, -8]], 3.4, 1.4));
    return s.join('');
  }
  if (fr.scurry) {
    // On all fours, running away: the head low beyond the round back (its
    // ears showing over it), the hind feet kicking, the tail trailing.
    const [nh, , fh] = fr.feet;
    s.push(headBack({ ...fr, bob: 0 }, 14 + b, false));
    s.push(foot(-7, -0.9 - nh.lift, 3.6, 1.8, true, false), foot(7, -0.9 - fh.lift, 3.6, 1.8, true, false));
    // The long back, foreshortened: the round rump nearest, the shoulders
    // narrowing away towards the head.
    const back = smooth([[0, -19.5 + b], [6.8, -17.6 + b], [11.4, -10 + b], [10.6, -3 + b], [0, -0.6 + b], [-10.6, -3 + b], [-11.4, -10 + b], [-6.8, -17.6 + b]]);
    s.push(shaded(back, M.fur, M.shade, -5, -15 + b, 0.84));
    s.push(path(`M0 ${f1(-17 + b)}Q-0.8 ${f1(-12 + b)} 0 ${f1(-7 + b)}`, { stroke: M.shade, sw: 1.2 * LW }));
    s.push(path(`M-6 ${f1(-3.4 + b)}Q0 ${f1(-1 + b)} 6 ${f1(-3.4 + b)}`, { stroke: M.shade, sw: 1.3 * LW }));
    const w = Math.sin(fr.tail);
    s.push(tail([[0, -4 + b], [1.4, -0.8], [7, 0.4], [14, -0.6 + w * 0.8], [18.5, -4.6 + w], [16, -8.6 + w]]));
    return s.join('');
  }
  const [l, r] = [fr.feet[0], fr.feet[1]];
  s.push(foot(-5.5, -0.9 - l.lift, 3.6, 1.7, true, false), foot(5.5, -0.9 - r.lift, 3.6, 1.7, true, false));
  const body = smooth([[0, -22 + b], [8.5, -18.5 + b], [11.5, -9.5 + b], [9, -2 + b], [0, -0.8 + b], [-9, -2 + b], [-11.5, -9.5 + b], [-8.5, -18.5 + b]]);
  s.push(shaded(body, M.fur, M.shade, -5, -17 + b, 0.86));
  s.push(headBack(fr));
  // The tail comes towards us and curls on the floor.
  const w = Math.sin(fr.tail);
  s.push(tail([[0, -6 + b], [1, -2.4], [7, -0.6], [14, -1.2 + w * 0.6], [18.5, -5.4 + w], [16, -9.2 + w]]));
  return s.join('');
}

function mouseFigure(view: View, fr: MouseFrame): string {
  return (view === 'side' ? sideFigure(fr) : view === 'back' ? backFigure(fr) : frontFigure(fr)) + (fr.extra ?? '');
}

// ---- poses ------------------------------------------------------------------------------

const still = () => [0, 1, 2, 3].map(() => ({ x: 0, lift: 0 }));

const base = (): MouseFrame => ({
  bob: 0,
  head: { dx: 0, dy: 0, tilt: 0 },
  ear: 0,
  eyes: 'open',
  look: 0,
  mouth: 'smile',
  nose: 0,
  whisk: 0,
  feet: still(),
  tail: 0,
  peek: false,
  wrapped: false,
  breath: 0,
});

function idleFrame(f: number): MouseFrame {
  const fr = base();
  fr.head.dy = [0, 0, -0.4, -0.6, -0.6, -0.4, 0, 0][f];
  // Sniff-sniff on 1–2 and 4–5, an ear flick on 3, a blink on 6.
  fr.nose = [0, 1, 0.3, 0, 1, 0.3, 0, 0][f];
  fr.whisk = [0, 8, 3, 0, 8, 3, 0, 0][f];
  fr.ear = [0, 0, 0, 14, 4, 0, 0, 0][f];
  fr.eyes = f === 6 ? 'blink' : 'open';
  fr.look = [0, 0, 0, 0, 0.8, 0.8, 0.8, 0][f];
  fr.tail = (f / 8) * Math.PI * 2;
  return fr;
}

function walkFrame(f: number): MouseFrame {
  const fr = base();
  const ph = (f / 4) * Math.PI * 2;
  const a = Math.sin(ph);
  fr.bob = -1.3 * Math.abs(Math.cos(ph));
  fr.head.dy = fr.bob * 0.3;
  fr.head.tilt = 2 * a;
  fr.feet = [
    { x: 4 * a, lift: Math.max(0, Math.cos(ph)) * 1.6 },
    { x: -4 * a, lift: Math.max(0, -Math.cos(ph)) * 1.6 },
    { x: -4 * a, lift: Math.max(0, -Math.cos(ph)) * 1.6 },
    { x: 4 * a, lift: Math.max(0, Math.cos(ph)) * 1.6 },
  ];
  fr.ear = -8 + 4 * a;
  fr.whisk = -6;
  fr.tail = ph * 1.5;
  fr.nose = 0.5;
  fr.scurry = true;
  return fr;
}

function talkFrame(f: number): MouseFrame {
  const fr = base();
  fr.mouth = (['open', 'smile', 'o', 'smile'] as Mouth[])[f];
  fr.head.tilt = [4, -2, 5, 0][f];
  fr.head.dy = -[1, 0, 1.2, 0][f];
  fr.ear = [10, 0, 12, 2][f];
  fr.whisk = [8, 0, 10, 2][f];
  fr.nose = [1, 0, 1, 0][f];
  fr.tail = f * 1.2;
  return fr;
}

function peekFrame(f: number): MouseFrame {
  const fr = base();
  fr.peek = true;
  // Looks left, sniffs, looks right, blinks.
  fr.look = [-0.9, -0.9, 0, 0.9, 0.9, 0][f];
  fr.head.dx = [-1, -1, 0, 1, 1, 0][f];
  fr.head.tilt = [-6, -6, 0, 6, 6, 0][f];
  fr.nose = [0, 1, 0, 0, 1, 0][f];
  fr.whisk = [0, 8, 0, 0, 8, 0][f];
  fr.ear = [0, 0, 8, 0, 0, 0][f];
  fr.eyes = f === 5 ? 'blink' : 'open';
  return fr;
}

function wrappedFrame(view: View, f: number): MouseFrame {
  const fr = base();
  fr.wrapped = true;
  fr.breath = [0, 0.6, 1, 0.6][f];
  // Fast asleep: relaxed closed eyes, a contented smile, chocolate round
  // the mouth and on a cheek, the "z"s rising.
  fr.eyes = 'shut';
  fr.mouth = 'smile';
  fr.choc = true;
  fr.head.tilt = view === 'back' ? -6 : view === 'side' ? -8 : -5;
  fr.ear = -6 + (f === 2 ? 3 : 0);
  fr.whisk = 6;
  fr.nose = f === 2 ? 0.5 : 0;
  fr.extra = zees(view === 'side' ? 14 : view === 'back' ? 9 : 10, view === 'back' ? -40 : -38, f);
  return fr;
}

// ---- Number Seven, riding on Wanda's head --------------------------------------------------

/** Which way his head is turned: at us (or ahead, in profile), or to the
 *  screen's left or right. */
type Turn = 'ahead' | 'left' | 'right';

/** The profile head (facing right) or, mirrored, facing left, centred where
 *  the front head would be (`at`, in figure units). */
function turnedHead(fr: MouseFrame, at: Pt, turn: 'left' | 'right'): string {
  const head = headSide({ ...fr, head: { dx: at[0] - HEAD_SIDE[0] - 3, dy: at[1] - HEAD_SIDE[1], tilt: fr.head.tilt } });
  return turn === 'right' ? head : group(head, `translate(${f1(2 * at[0])} 0) scale(-1 1)`);
}

/** His long tail, hanging from `root` and swinging: `dir` +1 hangs to the
 *  right, -1 to the left, 0 straight down; `w` the swing (-1..1). */
function hangingTail(root: Pt, dir: number, w: number): string {
  const [x, y] = root;
  return tail(
    [
      [x, y],
      [x + dir * 6, y + 1],
      [x + dir * 10.5 + w * 0.6, y + 6],
      [x + dir * 12 + w * 2.6, y + 14],
      [x + dir * 11 + w * 5.2, y + 22],
      [x + dir * 8 + w * 7, y + 27],
    ],
    5.4,
    2.6
  );
}

/** Sitting up on her hair, seen from the front: the hind feet splayed, the
 *  paws down at his sides holding on to her hair, the tail hanging over the
 *  side of her head. */
function riderFront(fr: MouseFrame, turn: Turn, w: number): string {
  const s: string[] = [];
  const b = fr.bob;
  s.push(hangingTail([7, -3 + b], 1, w));
  const body = smooth([[0, -21 + b], [8.4, -17.8 + b], [11.4, -9 + b], [9.4, -1.4], [0, -0.4], [-9.4, -1.4], [-11.4, -9 + b], [-8.4, -17.8 + b]]);
  s.push(path(body, { fill: M.shade }), group(path(body, { fill: M.fur }), about(-5, -16 + b, 0.86)));
  s.push(ellipse(0, -8.2 + b * 0.6, 6.2, 6.4, { fill: M.belly }));
  s.push(path(body, { stroke: INK, sw: 2.2 * LW }));
  // Hind feet sticking out in front of him, soles to us.
  s.push(foot(-6.4, -0.6, 3.6, 2.2, false), foot(6.4, -0.6, 3.6, 2.2, false));
  // Arms down to the paws gripping her hair either side.
  for (const m of [-1, 1]) {
    const arm = `M${f1(m * 8)} ${f1(-16 + b)}Q${f1(m * 12)} ${f1(-11 + b)} ${f1(m * 12.4)} ${f1(-4.4)}`;
    s.push(path(arm, { stroke: INK, sw: 4.4 * LW }), path(arm, { stroke: M.fur, sw: 2.1 * LW }));
    s.push(ellipse(m * 12.2, -3.4, 2.2, 1.7, { fill: M.pink, stroke: INK, sw: 1.2 * LW }));
    s.push(path(`M${f1(m * 11.4)} -4.4v1.6M${f1(m * 12.8)} -4.6v1.6`, { stroke: M.pinkShade, sw: 0.6 * LW }));
  }
  const at: Pt = [0, HEAD_FRONT[1] + 4 + b];
  s.push(turn === 'ahead' ? headFront({ ...fr, bob: 0, head: { ...fr.head, dy: fr.head.dy + 4 + b } }) : turnedHead({ ...fr, bob: 0 }, at, turn));
  return s.join('');
}

/** In profile, facing right: crouched on her hair, front paws holding on,
 *  the tail hanging down the back of her head. */
function riderSide(fr: MouseFrame, turn: Turn, w: number): string {
  const s: string[] = [];
  s.push(hangingTail([-12, -5 + fr.bob], -1, w));
  s.push(bodySide({ ...fr, feet: still() }, false));
  if (turn === 'ahead') s.push(headSide(fr));
  else if (turn === 'left') {
    // Turned round to us.
    s.push(headFront({ ...fr, head: { dx: fr.head.dx + HEAD_SIDE[0] - 1, dy: fr.head.dy + HEAD_SIDE[1] - HEAD_FRONT[1], tilt: fr.head.tilt } }));
  } else {
    // Looking back over his shoulder.
    s.push(group(headSide({ ...fr, head: { ...fr.head, dx: fr.head.dx - 6 } }), `translate(${f1(2 * (HEAD_SIDE[0] - 6) + 4)} 0) scale(-1 1)`));
  }
  return s.join('');
}

/** From behind: his round back, the tail hanging down the back of her head
 *  towards us; turning his head, he shows his profile. */
function riderBack(fr: MouseFrame, turn: Turn, w: number): string {
  const s: string[] = [];
  const b = fr.bob;
  s.push(foot(-6, -0.9, 3.4, 1.7, true, false), foot(6, -0.9, 3.4, 1.7, true, false));
  const body = smooth([[0, -21 + b], [8.4, -17.8 + b], [11.4, -9 + b], [9.4, -1.4], [0, -0.4], [-9.4, -1.4], [-11.4, -9 + b], [-8.4, -17.8 + b]]);
  s.push(shaded(body, M.fur, M.shade, -5, -16 + b, 0.86));
  const at: Pt = [0, HEAD_FRONT[1] + 4 + b];
  s.push(turn === 'ahead' ? headBack({ ...fr, bob: 0 }, 4 + b) : turnedHead({ ...fr, bob: 0 }, at, turn));
  s.push(hangingTail([0, -4 + b], 0, w));
  return s.join('');
}

/** Number Seven on Wanda's head, in her pose and frame (`wanda-mouse`):
 *  idle (8 frames) — his tail swings, he sniffs, flicks an ear, blinks;
 *  walk (8) — he bobs a beat behind her steps, ears flapping; talk (4) —
 *  he looks about, ahead and to both sides. The markup is in his own design
 *  units with his seat at 0 0 (scale and place it on her head); no ids.
 *  `lw` multiplies his ink lines: drawn smaller than the `mouse` actor, he
 *  needs bolder lines to match it (and Wanda's) on screen. */
export function mouseRider(variant: ActorVariant, pose: string, f: number, lw = 1): string {
  const fr = base();
  let turn: Turn = 'ahead';
  let w = 0;
  if (pose === 'walk') {
    const ph = (f / 8) * Math.PI * 2;
    // A beat behind her bounce: up as she lands, squashed on her push-off.
    fr.bob = -2.4 * Math.abs(Math.sin(ph - 0.9));
    fr.head.dy = fr.bob * 0.4;
    fr.head.tilt = 3 * Math.sin(ph);
    fr.ear = -6 + 9 * Math.sin(ph * 2 - 0.9);
    fr.whisk = -4 + 6 * Math.sin(ph * 2);
    fr.look = 0.4;
    w = Math.sin(ph * 2 - 1.6);
  } else if (pose === 'talk') {
    turn = (['ahead', 'ahead', 'left', 'right'] as Turn[])[f];
    fr.nose = [1, 0, 0.6, 0][f];
    fr.whisk = [8, 0, 4, 0][f];
    fr.ear = [0, 6, 10, 10][f];
    fr.look = turn === 'left' ? -0.8 : turn === 'right' ? 0.8 : 0;
    w = [0.5, 0.2, -0.3, -0.6][f];
  } else {
    // Idle: sniff-sniff, an ear flick, a blink (not when she blinks), and
    // the tail swinging like a pendulum.
    fr.head.dy = [0, 0, -0.4, -0.6, -0.6, -0.4, 0, 0][f];
    fr.nose = [0, 1, 0.3, 0, 1, 0.3, 0, 0][f];
    fr.whisk = [0, 8, 3, 0, 8, 3, 0, 0][f];
    fr.ear = [0, 0, 0, 14, 4, 0, 0, 0][f];
    fr.eyes = f === 2 ? 'blink' : 'open';
    fr.look = [0, 0, 0, 0, 0.8, 0.8, 0.8, 0][f];
    w = Math.sin((f / 8) * Math.PI * 2);
  }
  const v = viewOf(variant);
  LW = LW_BASE * lw;
  try {
    return v === 'side' ? riderSide(fr, turn, w) : v === 'back' ? riderBack(fr, turn, w) : riderFront(fr, turn, w);
  } finally {
    LW = LW_BASE;
  }
}

// ---- the asset --------------------------------------------------------------------------

const viewOf = (v: ActorVariant): View => (v === 'back' ? 'back' : v === 'side' ? 'side' : 'front');

export const MOUSE_ACTOR: SvgActorAsset = {
  key: 'mouse',
  width: W,
  height: H,
  poses: {
    idle: { frames: 8, frameRate: 5 },
    walk: { frames: 4, frameRate: 14 },
    talk: { frames: 4, frameRate: 8 },
    peek: { frames: 6, frameRate: 3 },
    wrapped: { frames: 4, frameRate: 2 },
  },
  draw: (variant, pose, f) => {
    const v = viewOf(variant);
    const fr =
      pose === 'walk' ? walkFrame(f) : pose === 'talk' ? talkFrame(f) : pose === 'peek' ? peekFrame(f) : pose === 'wrapped' ? wrappedFrame(v, f) : idleFrame(f);
    return group(mouseFigure(v, fr), `translate(${W / 2} ${GY}) scale(${K})`);
  },
};
