import { INK, blob, circle, defs, ellipse, group, inked, linear, path, poly, radial, type Pt } from '../../../game/art/toon';
import { clipped, far, r1 } from './people';

/**
 * Peanut's mum (chapter 5): a big, gentle Indian elephant in Peanut's greys,
 * with his round pink ears, his shiny black eyes with the two highlights (hers
 * have lashes), his pink cheeks and his tuft of dark hair — but a mother's
 * double-domed forehead, a long trunk and a broad, round back.
 *
 * Room-layer markup, like giant Peanut: every function returns the drawing in
 * the coordinates of its own box (`MAMA_BOX`, `MAMA_ABOARD_BOX`; 0,0 is the top
 * left corner), facing LEFT. All feet stand on `MAMA_BOX.feet`. Ids are per
 * pose and frame, so several frames can share one document.
 *
 *  - `mamaIdle(f)`   2 slow breathing frames; `mamaBlink()` the blink;
 *  - `mamaTalk(f)`   3 frames: mouth shut, half open, open;
 *  - `mamaHug(f)`    2 frames: her head bowed, eyes shut, the trunk laid round
 *                    whoever stands at `MAMA_PEANUT`; `mamaHugTip(f)` is the
 *                    piece of the trunk in FRONT of him (same box, a layer above
 *                    his depth);
 *  - `mamaWalk(f)`   4 frames;
 *  - `mamaAboard(f)` 2 frames, sitting (on a deck, or behind a gunwale), with
 *                    `wave` her trunk up: goodbye.
 */

/** Her standing box; `feet` is the ground line in it. */
export const MAMA_BOX = { w: 440, h: 334, feet: 328 };
/** Her mouth in the standing box, and the top of her head: speech goes above `top`. */
export const MAMA_HEAD = { x: 122, y: 104, top: 20 };
/** Where Peanut stands at her front feet (his feet), facing right, up at her. */
export const MAMA_PEANUT = { x: 104, y: 327 };
/** The sitting box; `seat` is the line she sits on (deck or gunwale). */
export const MAMA_ABOARD_BOX = { w: 340, h: 304, seat: 300 };
/** Her head in the sitting box. */
export const MAMA_ABOARD_HEAD = { x: 152, y: 104, top: 20 };
/** Peanut's places aboard (his feet): on the deck between her trunk and her
 *  feet, or up on her head, where a far-away red scarf shows best. */
export const MAMA_ABOARD_PEANUT = { x: 102, y: 299 };
export const MAMA_ABOARD_TOP = { x: 184, y: 40 };

const GREY = '#9aa3ad';
const GREY_SH = '#6f7882';
const GREY_HI = '#c5ccd4';
const SHINE = '#eef2f6';
const EAR = '#f4a6b8';
const EAR_SH = '#d9809a';
const TUFT = '#3a3142';
const NAIL = '#f2e6cc';
const CHEEK = '#f58ea5';

type TPt = [x: number, y: number, w: number];
type MEyes = 'open' | 'blink' | 'happy';

interface MamaPose {
  id: string;
  /** Chest and back lifted by the breath (px). */
  breath: number;
  /** The head's centre and its tilt (degrees; negative = bowed). */
  head: Pt;
  tilt: number;
  /** Ear flap (degrees). */
  ear: number;
  eyes: MEyes;
  mouth: 0 | 1 | 2;
  /** The trunk below its root, in box coordinates: [x, y, width]. */
  trunk: TPt[];
  /** Leg swing (degrees, + = forwards) and lift: [far front, far hind, near front, near hind]. */
  legs: Array<[number, number]>;
  tail: number;
}

// ---- parts --------------------------------------------------------------------------

/** Catmull-Rom samples through [x, y, width] points. */
function sample(pts: TPt[], per = 6): TPt[] {
  const out: TPt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      out.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)) as TPt);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** The trunk through its centre points: open at the root (no ink across the
 *  face), shaded along its lower side, ringed with wrinkles, the "finger" of
 *  an Indian elephant and two nostrils at the tip. */
function trunkArt(pts: TPt[], id: string): string {
  const c = sample(pts);
  const n = c.length;
  const nor = c.map((_, i) => {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as Pt;
  });
  const at = (i: number, k: number): Pt => [c[i][0] + nor[i][0] * c[i][2] * k, c[i][1] + nor[i][1] * c[i][2] * k];
  const left = c.map((_, i) => at(i, 0.5));
  const right = c.map((_, i) => at(i, -0.5));
  const [nx, ny] = nor[n - 1];
  const [tx, ty, tw] = c[n - 1];
  // Forwards from the tip.
  const [fx, fy] = [ny, -nx];
  const tip = (k: number, f: number): Pt => [tx + nx * tw * k + fx * tw * f, ty + ny * tw * k + fy * tw * f];
  const outline = [...left, tip(0.46, 0.22), tip(0.2, 0.3), tip(-0.1, 0.34), tip(-0.34, tw < 10 ? 0.3 : 0.62), tip(-0.56, tw < 10 ? 0.1 : 0.4), ...right.reverse()];
  const d = poly(outline);
  const s: string[] = [`<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`, path(d, { fill: GREY })];
  const inner: string[] = [];
  inner.push(path(poly(c.slice(5).map((_, i) => at(i + 5, -0.36)), false), { stroke: GREY_SH, sw: r1(pts[0][2] * 0.24), opacity: 0.8 }));
  inner.push(path(poly(c.slice(8, -2).map((_, i) => at(i + 8, 0.24)), false), { stroke: GREY_HI, sw: r1(pts[0][2] * 0.12), opacity: 0.85 }));
  s.push(clipped(id, inner.join('')));
  for (let i = 7; i < n - 2; i += 4) {
    const [a, b] = [at(i, 0.4), at(i, -0.4)];
    const [ax, ay] = [c[Math.min(n - 1, i + 1)][0] - c[i][0], c[Math.min(n - 1, i + 1)][1] - c[i][1]];
    const l = Math.hypot(ax, ay) || 1;
    s.push(path(`M${r1(a[0])} ${r1(a[1])}Q${r1(c[i][0] + (ax / l) * 5)} ${r1(c[i][1] + (ay / l) * 5)} ${r1(b[0])} ${r1(b[1])}`, { stroke: INK, sw: 1.5, opacity: 0.42 }));
  }
  s.push(path(poly(outline.slice(5, -4), false), { stroke: INK, sw: tw < 10 ? 2.6 : 3.2 }));
  for (const k of tw < 10 ? [0] : [0.16, -0.18]) {
    const q = tip(k, 0.06);
    s.push(circle(q[0], q[1], Math.max(1.4, tw * 0.09), { fill: INK }));
  }
  return s.join('');
}

/** A leg like a pillar: straight, a flared foot, knee wrinkles, toenails;
 *  swung about its top. */
function leg(x: number, top: number, w: number, foot: number, isFar: boolean, swing: number, lift: number): string {
  const f = foot - lift;
  const col = isFar ? GREY_SH : GREY;
  const shade = isFar ? '#545c66' : GREY_SH;
  const m = x + w / 2;
  const s: string[] = [];
  s.push(inked(`M${x} ${top}C${x - 1} ${top + 40} ${x + 3} ${f - 40} ${x - 4} ${f - 8}Q${x - 5} ${f} ${x + 6} ${f}H${x + w - 6}Q${x + w + 5} ${f} ${x + w + 4} ${f - 8}C${x + w - 3} ${f - 40} ${x + w + 1} ${top + 40} ${x + w} ${top}Z`, col, 3.2));
  s.push(path(`M${x + w - 14} ${top + 6}C${x + w - 11} ${top + 40} ${x + w - 14} ${f - 40} ${x + w - 9} ${f - 2}H${x + w - 6}Q${x + w + 3} ${f - 2} ${x + w + 2} ${f - 8}C${x + w - 5} ${f - 40} ${x + w - 1} ${top + 40} ${x + w - 2} ${top + 6}Z`, { fill: shade, opacity: 0.6 }));
  if (!isFar) s.push(path(`M${x + 8} ${top + 30}C${x + 7} ${top + 60} ${x + 9} ${f - 46} ${x + 5} ${f - 22}`, { stroke: GREY_HI, sw: 4.4, opacity: 0.6 }));
  const k = top + (f - top) * 0.62;
  s.push(path(`M${x + 9} ${r1(k)}q${r1(w / 2 - 9)} 5 ${w - 18} 0M${x + 13} ${r1(k + 7)}q${r1(w / 2 - 13)} 4 ${w - 26} 0`, { stroke: INK, sw: 1.6, opacity: 0.4 }));
  // Toenails, at the front of the foot.
  for (let i = 0; i < 3; i++) {
    const tx = m - w * 0.38 + i * w * 0.27;
    const r = w * 0.115;
    s.push(path(`M${r1(tx - r)} ${f - 1}q0 -${r1(r * 1.7)} ${r1(r)} -${r1(r * 1.7)}q${r1(r)} 0 ${r1(r)} ${r1(r * 1.7)}z`, { fill: isFar ? far(NAIL) : NAIL, stroke: INK, sw: 1.4 }));
  }
  return swing ? group(s, `rotate(${r1(swing)} ${r1(m)} ${top})`) : s.join('');
}

function tailArt(x: number, y: number, wag: number): string {
  const tip: Pt = [x + 17 + wag * 9, y + 74 - Math.abs(wag) * 3];
  const d = `M${x} ${y}Q${r1(x + 24 + wag * 4)} ${y + 26} ${r1(tip[0])} ${r1(tip[1])}`;
  return (
    path(d, { stroke: INK, sw: 11 }) +
    path(d, { stroke: GREY, sw: 5.4 }) +
    path(blob([[tip[0] - 5, tip[1] - 3], [tip[0] + 5, tip[1] - 3], [tip[0] + 7, tip[1] + 9], [tip[0] + 1, tip[1] + 20], [tip[0] - 6, tip[1] + 9]]), { fill: TUFT, stroke: INK, sw: 2.4 })
  );
}

// ---- head ----------------------------------------------------------------------------

/** Peanut's side ear (art/cast/peanut.ts, EAR_SIDE), mirrored: it hangs to the right. */
const EAR_PTS: Pt[] = [[-0.5, -11.5], [6.5, -15.5], [15, -11.5], [19, -1.5], [15.5, 9], [7.5, 13.5], [0.5, 10.5], [-1.4, 0]];
const EAR_K = 4.3;

function ear(id: string, turn: number): string {
  const pts = (k: number, dx = 0, dy = 0) => blob(EAR_PTS.map(([x, y]) => [(8.5 + (x - 8.5) * k) * EAR_K + dx, (-1 + (y + 1) * k) * EAR_K + dy] as Pt));
  const s = [
    inked(pts(1), GREY, 3.4),
    path(`M${r1(16.6 * EAR_K)} ${r1(5 * EAR_K)}Q${r1(13 * EAR_K)} ${r1(12.6 * EAR_K)} ${r1(6.4 * EAR_K)} ${r1(12 * EAR_K)}`, { stroke: GREY_SH, sw: 7, opacity: 0.7 }),
    path(pts(0.72, 2, 3), { fill: EAR_SH }),
    path(pts(0.66, -1, -1), { fill: `url(#${id}-ear)` }),
    // Veins, and the pale freckles of an Indian elephant's ear.
    path(`M${r1(4 * EAR_K)} ${r1(-6 * EAR_K)}q18 16 20 44M${r1(8 * EAR_K)} ${r1(-7.6 * EAR_K)}q18 14 18 38`, { stroke: EAR_SH, sw: 2.6, opacity: 0.55 }),
    path(`M${r1(6 * EAR_K)} ${r1(-10 * EAR_K)}q14 -4 22 6`, { stroke: '#ffe0e8', sw: 4.4, opacity: 0.8 }),
    ...([[14.4, -5], [15.2, -1.4], [12.8, 4.6], [14.6, 2.2], [10.4, 7.6]] as Pt[]).map(([x, y], i) => circle(x * EAR_K, y * EAR_K, 1.5 + (i % 2) * 0.7, { fill: '#ffe9ee', opacity: 0.85 })),
  ];
  return group(s, `translate(16 4) rotate(${r1(turn)} 0 -10)`);
}

/** Peanut's eye, grown up: black and shiny with two highlights, under a soft
 *  lid with three lashes. */
function eyeArt(e: MEyes): string {
  const [x, y, rx, ry] = [-27, -7, 13.4, 17];
  const lashes = (up: boolean) =>
    up ? `M${x - 12} ${y - 9}l-7 -5M${x - 7} ${y - 15}l-4.6 -7.4M${x + 1} ${y - 18}l-1 -8` : `M${x - 13} ${y + 3}l-6 4M${x - 7} ${y + 8}l-3.6 6M${x + 1} ${y + 10}l0.4 6.6`;
  if (e === 'happy') return path(`M${x - rx} ${y + 6}Q${x} ${y - 15} ${x + rx} ${y + 6}`, { stroke: INK, sw: 4 }) + path(`M${x - 13} ${y + 3}l-6.4 -2.4M${x - 9} ${y - 2.4}l-5 -5.4`, { stroke: INK, sw: 2.6 });
  if (e === 'blink') return path(`M${x - rx} ${y + 1}Q${x} ${y + 14} ${x + rx} ${y + 1}`, { stroke: INK, sw: 4 }) + path(lashes(false), { stroke: INK, sw: 2.6 });
  return (
    path(lashes(true), { stroke: INK, sw: 2.8 }) +
    ellipse(x, y, rx, ry, { fill: '#1a1321', stroke: INK, sw: 2.6 }) +
    path(`M${x - rx * 0.7} ${y + ry * 0.35}Q${x} ${y + ry * 1.02} ${x + rx * 0.7} ${y + ry * 0.35}Q${x} ${y + ry * 0.72} ${x - rx * 0.7} ${y + ry * 0.35}Z`, { fill: '#5b4a68' }) +
    ellipse(x - 4.4, y - 6.4, 4.9, 5.2, { fill: '#ffffff' }) +
    circle(x + 5, y + 3, 2.4, { fill: '#ffffff' }) +
    // The lid: a mother's calm look.
    path(`M${x - rx - 1} ${y - 7}Q${x} ${y - 22} ${x + rx + 1.4} ${y - 5}Q${x + 2} ${y - 15} ${x - rx - 1} ${y - 7}Z`, { fill: GREY_SH, stroke: INK, sw: 2.2 })
  );
}

/** Her head round (0, 0), without the trunk: the face's front is left. */
function headArt(p: MamaPose): string {
  const s: string[] = [];
  const d = blob([[-66, 6], [-61, -32], [-40, -60], [-14, -70], [8, -64], [28, -69], [54, -50], [66, -12], [60, 32], [32, 60], [-10, 65], [-46, 47]]);
  s.push(`<defs><clipPath id="${p.id}-hc"><path d="${d}"/></clipPath></defs>`);
  // The lower lip, under the head: it drops when she speaks.
  const drop = [0, 9, 18][p.mouth];
  if (drop) {
    s.push(inked(`M-46 40Q-44 ${62 + drop} -22 ${66 + drop}Q4 ${66 + drop} 8 48Z`, GREY, 3));
    s.push(inked(`M-42 44Q-38 ${56 + drop} -20 ${59 + drop}Q-2 ${59 + drop} 2 48Z`, '#5a1a2c', 2), ellipse(-18, 55 + drop * 0.86, 12, 3 + drop * 0.18, { fill: '#ef6f88' }));
  }
  // The tuft on top: Peanut's.
  const tuft = 'M-4 -64Q-14 -82 -24 -82M1 -64Q0 -86 12 -90M6 -64Q14 -80 25 -78';
  s.push(path(tuft, { stroke: INK, sw: 9 }), path(tuft, { stroke: TUFT, sw: 4 }));
  s.push(path(d, { fill: `url(#${p.id}-head)` }));
  s.push(clipped(`${p.id}-hc`, path('M-60 50Q-10 78 40 58Q74 30 70 -20L90 60L0 90Z', { fill: GREY_SH, opacity: 0.55 }) + path('M-50 -34Q-40 -54 -18 -61', { stroke: SHINE, sw: 7, opacity: 0.8 }) + path('M22 -61Q36 -61 46 -48', { stroke: SHINE, sw: 5, opacity: 0.5 })));
  s.push(path(d, { stroke: INK, sw: 3.4 }));
  // The dip between the two domes, and kind little wrinkles by the eye.
  s.push(path('M8 -62Q4 -50 8 -40', { stroke: INK, sw: 2, opacity: 0.4 }));
  s.push(path('M-8 -4q6 3 9 0M-9 3q6 5 10 3', { stroke: INK, sw: 1.8, opacity: 0.45 }));
  s.push(path(p.eyes === 'open' ? 'M-42 -36Q-28 -47 -12 -37' : 'M-42 -32Q-28 -42 -12 -33', { stroke: INK, sw: 3.4 }));
  s.push(ellipse(-20, 23, 13, 8, { fill: CHEEK, opacity: 0.55 }));
  if (!drop) s.push(path('M-36 46Q-20 60 2 44', { stroke: INK, sw: 3 }) + path('M0 40q5 3 4 8', { stroke: INK, sw: 2.4 }));
  else s.push(path('M2 40q8 4 6 10', { stroke: INK, sw: 2.4 }));
  s.push(ear(p.id, p.ear));
  return s.join('');
}

/** A head-local point in box coordinates. */
function headAt(p: MamaPose, x: number, y: number): Pt {
  const a = (p.tilt * Math.PI) / 180;
  return [p.head[0] + x * Math.cos(a) - y * Math.sin(a), p.head[1] + x * Math.sin(a) + y * Math.cos(a)];
}

/** The trunk from its root in the face (between the eyes) out to the pose's points. */
function trunkOf(p: MamaPose): TPt[] {
  return [[...headAt(p, -40, 12), 26], [...headAt(p, -56, 36), 42], ...p.trunk] as TPt[];
}

function headAndTrunk(p: MamaPose): string {
  const place = `translate(${r1(p.head[0])} ${r1(p.head[1])}) rotate(${r1(p.tilt)})`;
  return group(headArt(p), place) + trunkArt(trunkOf(p), `${p.id}-tr`) + group(eyeArt(p.eyes), place);
}

function paints(id: string, h: number): string {
  return defs(
    linear(`${id}-body`, 0, 30, 0, h * 0.84, [[0, '#bcc4cc'], [0.5, GREY], [1, GREY_SH]]),
    radial(`${id}-head`, -22, -26, 96, [[0, '#c0c8d0'], [0.62, GREY], [1, '#828b96']]),
    radial(`${id}-ear`, 8 * EAR_K, -2 * EAR_K, 12 * EAR_K, [[0, '#fbc6d1'], [0.75, EAR], [1, '#ea93a8']])
  );
}

// ---- the standing figure ------------------------------------------------------------------

const F = MAMA_BOX.feet;

function standing(p: MamaPose): string {
  const s: string[] = [paints(p.id, MAMA_BOX.h)];
  const b = p.breath;
  const [ff, fh, nf, nh] = p.legs;
  s.push(leg(164, 206, 50, F - 5, true, ff[0], ff[1]), leg(310, 206, 52, F - 5, true, fh[0], fh[1]));
  s.push(tailArt(400, 122 - b, p.tail));
  const body = blob([[146, 150], [160, 92 - b], [212, 52 - b], [290, 40 - b], [360, 58 - b], [402, 110 - b], [410, 176], [394, 236], [340, 262 + b * 0.5], [250, 268 + b], [180, 254], [148, 206]]);
  s.push(`<defs><clipPath id="${p.id}-bc"><path d="${body}"/></clipPath></defs>`);
  s.push(path(body, { fill: `url(#${p.id}-body)` }));
  s.push(
    clipped(
      `${p.id}-bc`,
      path('M150 236Q240 262 330 244Q396 220 404 130L440 160L420 290H140Z', { fill: GREY_SH, opacity: 0.55 }) +
        path(`M222 ${66 - b}Q286 ${46 - b} 346 ${70 - b}`, { stroke: SHINE, sw: 9, opacity: 0.55 })
    )
  );
  s.push(path(body, { stroke: INK, sw: 3.4 }));
  // Wrinkles on her side and her bottom, a few freckles.
  s.push(path('M388 138q-12 8 -12 24M384 172q-12 6 -12 20M286 232q14 8 32 5M268 246q14 6 28 4', { stroke: INK, sw: 2, opacity: 0.4 }));
  for (const [x, y] of [[300, 120], [334, 154], [288, 176], [350, 108]] as Pt[]) s.push(circle(x, y, 2.4, { fill: GREY_SH, opacity: 0.5 }));
  s.push(leg(332, 200, 60, F, false, nh[0], nh[1]), leg(192, 204, 58, F, false, nf[0], nf[1]));
  // The legs melt into the body: no ink across their tops.
  s.push(path(blob([[328, 196], [362, 180], [390, 190], [388, 218], [362, 226], [334, 218]]), { fill: `url(#${p.id}-body)` }), path(blob([[188, 200], [221, 184], [254, 200], [248, 222], [221, 230], [194, 222]]), { fill: `url(#${p.id}-body)` }));
  s.push(headAndTrunk(p));
  return s.join('');
}

const STILL: Array<[number, number]> = [[0, 0], [0, 0], [0, 0], [0, 0]];

/** Relaxed: down in front of her feet, the tip curled up. */
const HANG: TPt[] = [[42, 184, 36], [32, 232, 30], [34, 276, 25], [50, 304, 21], [66, 300, 17], [70, 286, 14]];

function idlePose(f: number): MamaPose {
  const b = f % 2;
  return {
    id: `mama-idle-${f}`,
    breath: b * 2.6,
    head: [122, 104 - b * 2],
    tilt: 0,
    ear: b * 3,
    eyes: 'open',
    mouth: 0,
    trunk: HANG.map(([x, y, w], i) => [x - b * (i > 2 ? 2.4 : 0.8), y - b * (i > 3 ? 2 : 0), w] as TPt),
    legs: STILL,
    tail: b ? 0.5 : -0.2,
  };
}

/** Standing still, breathing: 2 slow frames (about one a second). */
export function mamaIdle(f: number): string {
  return standing(idlePose(f));
}

/** A blink, for now and then (instead of idle frame 0). */
export function mamaBlink(): string {
  return standing({ ...idlePose(0), id: 'mama-blink', eyes: 'blink' });
}

/** Talking (3 frames): the lip opens, the trunk swings a little. */
export function mamaTalk(f: number): string {
  const p = idlePose(0);
  const k = f % 3;
  const sway = [0, -3, -6][k];
  return standing({
    ...p,
    id: `mama-talk-${f}`,
    head: [122, 104 - k],
    tilt: [0, 1, 2][k],
    ear: [0, 2, 5][k],
    mouth: k as 0 | 1 | 2,
    trunk: HANG.map(([x, y, w], i) => [x + (sway * i) / 5, y - (i > 2 ? k * 2 : 0), w] as TPt),
  });
}

/** The hug's trunk is in front of him from this point of its list on. */
const HUG_BEND = 5;

function hugPose(f: number): MamaPose {
  const b = f % 2;
  return {
    ...idlePose(0),
    id: `mama-hug-${f}`,
    breath: b * 2,
    head: [118, 142 + b * 1.6],
    tilt: -11,
    ear: -4 + b * 3,
    eyes: 'happy',
    // Down behind his back, once round him, and up in front to his cheek.
    trunk: [[42, 218, 35], [34, 250, 29], [42, 278, 23], [72, 292, 19], [112, 290, 16], [142, 299, 13], [140, 317, 10.4], [112, 323.4, 8.6], [84, 319 - b, 8], [75, 306 - b * 2, 7.6]],
    tail: b ? 0.9 : 0.3,
  };
}

/** The hug (2 frames): her trunk round whoever stands at `MAMA_PEANUT`. */
export function mamaHug(f: number): string {
  return standing(hugPose(f));
}

/** The hug's trunk from the bend on, for a layer in front of Peanut (same box). */
export function mamaHugTip(f: number): string {
  return trunkArt(hugPose(f).trunk.slice(HUG_BEND).map(([x, y, w], i) => [x, y, i ? w : w * 0.5] as TPt), `mama-hugtip-${f}`);
}

/** Walking on (4 frames, facing left): slow and heavy, a nod with each step. */
export function mamaWalk(f: number): string {
  const k = f % 4;
  // Swing + = forwards (left on screen); the lifted foot is the one coming forwards.
  const L: Array<Array<[number, number]>> = [
    [[-9, 0], [10, 0], [11, 0], [-10, 0]],
    [[0, 10], [2, 0], [1, 0], [0, 10]],
    [[11, 0], [-10, 0], [-9, 0], [10, 0]],
    [[1, 0], [0, 10], [0, 10], [2, 0]],
  ];
  const up = k % 2;
  const sw = [1, 0, -1, 0][k];
  return standing({
    ...idlePose(0),
    id: `mama-walk-${f}`,
    breath: up * 3,
    head: [118, 106 - up * 4],
    tilt: up ? 1.5 : -2,
    ear: up ? 6 : -2,
    trunk: HANG.map(([x, y, w], i) => [x - 2 + sw * i * 2.6, y - up * 3, w] as TPt),
    legs: L[k],
    tail: sw,
  });
}

// ---- aboard --------------------------------------------------------------------------------

/** Sitting on the boat (2 frames), facing left; everything ends on `seat`.
 *  `wave`: her trunk up in the air: goodbye. Bold and simple: it is seen at
 *  40 % too. */
export function mamaAboard(f: number, wave = false): string {
  const b = f % 2;
  // Drawn 30 px further left and 4 px higher than its box has it.
  const S = MAMA_ABOARD_BOX.seat - 4;
  const id = `mama-aboard-${wave ? 'w' : 's'}-${f}`;
  const p: MamaPose = {
    ...idlePose(0),
    id,
    head: [122, 100 - b * 2],
    tilt: wave ? 8 : -2,
    ear: b * 4,
    eyes: wave ? 'happy' : 'open',
    // Waving: up in an S, high over Peanut; else laid round his place.
    trunk: wave
      ? [[28, 132, 34], [14, 100, 28], [20, 64, 24], [(b ? 14 : 26), 36, 20], [b ? 30 : 46, 20, 17]]
      : [[36, 176, 34], [16, 220, 28], [8, 256, 23], [16, 280, 19], [32, 280, 15], [36, 266, 12.5]],
  };
  const s: string[] = [paints(id, MAMA_ABOARD_BOX.h)];
  // The tail, over the deck behind her.
  const td = `M268 ${S - 24}Q292 ${S - 16} 294 ${S - 44 - b * 4}`;
  s.push(path(td, { stroke: INK, sw: 11 }), path(td, { stroke: GREY, sw: 5.4 }), path(blob([[288, S - 46 - b * 4], [300, S - 46 - b * 4], [302, S - 58 - b * 4], [295, S - 68 - b * 4], [288, S - 58 - b * 4]]), { fill: TUFT, stroke: INK, sw: 2.4 }));
  s.push(leg(104, 180, 46, S, true, 0, 0));
  const body = blob([[118, 150], [140, 112 - b], [186, 100 - b], [232, 126 - b], [262, 176], [280, 236], [274, S - 6], [230, S - 1], [160, S - 1], [126, S - 16], [116, 210]]);
  s.push(`<defs><clipPath id="${id}-bc"><path d="${body}"/></clipPath></defs>`);
  s.push(path(body, { fill: `url(#${id}-body)` }));
  s.push(clipped(`${id}-bc`, path(`M250 140Q262 230 236 ${S}H300V120Z`, { fill: GREY_SH, opacity: 0.55 }) + path(`M196 ${112 - b}Q226 ${124 - b} 244 160`, { stroke: SHINE, sw: 8, opacity: 0.5 })));
  s.push(path(body, { stroke: INK, sw: 3.4 }));
  s.push(path('M252 190q-10 6 -12 18M256 214q-10 6 -11 16', { stroke: INK, sw: 2, opacity: 0.4 }));
  // The near front leg, propped; the hind leg folded, its foot towards us.
  s.push(leg(134, 176, 50, S, false, 0, 0), path(blob([[132, 172], [159, 160], [186, 172], [180, 198], [159, 204], [138, 198]]), { fill: '#929ba5' }));
  s.push(inked(blob([[196, S - 58], [232, S - 74], [262, S - 52], [266, S - 18], [240, S - 2], [200, S - 2], [186, S - 24]]), GREY, 3.2));
  s.push(path(`M254 ${S - 46}Q262 ${S - 20} 238 ${S - 8}`, { stroke: GREY_SH, sw: 8, opacity: 0.6 }), path(`M204 ${S - 54}Q216 ${S - 64} 230 ${S - 63}`, { stroke: GREY_HI, sw: 5, opacity: 0.7 }));
  s.push(ellipse(202, S - 17, 21, 16, { fill: GREY, stroke: INK, sw: 3.2 }), ellipse(202, S - 15, 13.4, 9.6, { fill: '#c7a9a4' }));
  for (const [x, y] of [[188, -26], [201, -31], [214, -27]] as Pt[]) s.push(circle(x, S + y, 4, { fill: NAIL, stroke: INK, sw: 1.4 }));
  s.push(headAndTrunk(p));
  return s[0] + group(s.slice(1), 'translate(30 4)');
}
