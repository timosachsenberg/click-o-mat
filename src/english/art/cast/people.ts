import type { ActorVariant } from '../../../engine/types';
import { INK, ellipse, group, path, type Pt } from '../../../game/art/toon';
import { OUT, mix, step } from '../../../game/art/characters';

/**
 * Drawing kit for the grown-ups (and Wanda) of "Just Add Water!": the demo
 * rig's style — fat inked limbs, cel-shaded shapes, DOTT heads — but with
 * every character's own proportions, so Grandma is round, Mrs Twigg a twig
 * and Mr Bellows a barrel. Each character file poses its joints with these
 * helpers and draws its own head, clothes and props.
 *
 * Markup must stay reusable inside room art (the finale draws Mrs Twigg on
 * Peanut's head with `TWIGG_ACTOR.draw()` in a `<g transform>`): clip paths
 * get ids from `idsFor`, unique per texture set, variant, pose and frame, and
 * never a fixed id.
 */

export { OUT, mix, step };
export type { Pt };

/** Round to 0.1 px for compact, stable markup. */
export const r1 = (v: number): number => Math.round(v * 10) / 10;
/** "x y" of a point, rounded. */
export const P = (p: Pt): string => `${r1(p[0])} ${r1(p[1])}`;
export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
export const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const deg = (rad: number): number => (rad * 180) / Math.PI;
/** Direction angle (radians, screen space) from a to b. */
export const dirOf = (a: Pt, b: Pt): number => Math.atan2(b[1] - a[1], b[0] - a[0]);
/** The point `len` px from p in screen direction `ang` (radians). */
export const toward = (p: Pt, ang: number, len: number): Pt => [p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len];
/** Shift a list of points. */
export const sh = (list: Pt[], dx: number, dy: number): Pt[] => list.map(([x, y]) => [x + dx, y + dy] as Pt);
/** Mirror a list of points about x = cx. */
export const mirror = (list: Pt[], cx: number): Pt[] => list.map(([x, y]) => [2 * cx - x, y] as Pt);

/** Per-frame id maker: `idsFor('twigg', 'side', 'idle', 0)('skirt')` →
 *  `twigg-side-idle-0-skirt`. Deterministic (texture caches keep hitting)
 *  and unique across frames, so several frames can share one document. */
export function idsFor(key: string, variant: ActorVariant | string, pose: string, f: number): (name: string) => string {
  const base = `${key}-${variant}-${pose}-${f}-`;
  return (name: string) => base + name;
}

/** Two-bone IK: the middle joint (knee/elbow) for a limb from `a` reaching
 *  for `c`, and where the end actually lands (clamped to the limb's reach).
 *  `bend` +1/-1 picks the side the joint bends to (screen space: for a limb
 *  pointing down, +1 bends the joint towards +x, -1 towards -x). */
export function ik(a: Pt, c: Pt, l1: number, l2: number, bend: number): { mid: Pt; end: Pt } {
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const raw = Math.hypot(dx, dy) || 0.001;
  const dist = Math.min(Math.max(raw, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const ang = Math.atan2(dy, dx);
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const A = Math.acos(Math.max(-1, Math.min(1, cosA)));
  const mid = toward(a, ang - bend * A, l1);
  const end = toward(a, ang, dist);
  return { mid, end };
}

/** A straight stroke from a to b. */
export function seg(a: Pt, b: Pt, color: string, w: number, cap: 'round' | 'butt' = 'round', opacity?: number): string {
  return `<path d="M${P(a)}L${P(b)}" fill="none" stroke="${color}" stroke-width="${r1(w)}" stroke-linecap="${cap}" stroke-linejoin="round"${opacity !== undefined ? ` opacity="${opacity}"` : ''}/>`;
}

/** A jointed limb of fat round strokes (one width and colour per segment),
 *  inked underneath so joints merge, with an optional cel-shade stripe along
 *  the side away from the light (`shadeSide` +1 = the +x/+y normal side). */
export function limb(joints: Pt[], widths: number[], colors: string[], shades?: string[], shadeSide = 1): string {
  let s = '';
  for (let i = 0; i < joints.length - 1; i++) s += seg(joints[i], joints[i + 1], INK, widths[Math.min(i, widths.length - 1)] + OUT * 2);
  for (let i = 0; i < joints.length - 1; i++) s += seg(joints[i], joints[i + 1], colors[Math.min(i, colors.length - 1)], widths[Math.min(i, widths.length - 1)]);
  if (shades) {
    for (let i = 0; i < joints.length - 1; i++) {
      const w = widths[Math.min(i, widths.length - 1)];
      const a = joints[i];
      const b = joints[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      // Normal pointing to the shaded side.
      let nx = -(b[1] - a[1]) / len;
      let ny = (b[0] - a[0]) / len;
      if (nx * shadeSide < 0 || (Math.abs(nx) < 0.2 && ny * shadeSide < 0)) {
        nx = -nx;
        ny = -ny;
      }
      const o = w * 0.27;
      const t = Math.min(0.35, (w * 0.25) / len);
      s += seg(lerp([a[0] + nx * o, a[1] + ny * o], [b[0] + nx * o, b[1] + ny * o], t), lerp([a[0] + nx * o, a[1] + ny * o], [b[0] + nx * o, b[1] + ny * o], 1 - t), shades[Math.min(i, shades.length - 1)], w * 0.42, 'butt');
    }
  }
  return s;
}

/** A filled shape with a cel-shaded crescent: the shade colour underneath,
 *  the light colour shifted by (-dx, -dy) and clipped to the shape, then the
 *  ink outline. */
export function shaded(d: string, light: string, shade: string, id: string, dx: number, dy: number, sw = OUT): string {
  return (
    `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: shade }) +
    `<g clip-path="url(#${id})"><path d="${d}" transform="translate(${r1(-dx)} ${r1(-dy)})" fill="${light}"/></g>` +
    path(d, { stroke: INK, sw })
  );
}

/** Clip children to a clip path id. */
export function clipped(id: string, children: string): string {
  return `<g clip-path="url(#${id})">${children}</g>`;
}

/** A mitten hand at `p`, its palm along direction `ang` (radians, the way
 *  the forearm points), with a thumb on side `thumb` (+1/-1). */
export function mitt(p: Pt, ang: number, r: number, skin: string, shade: string, thumb = 1): string {
  const a = deg(ang);
  const t = toward(p, ang + thumb * 1.35, r * 0.72);
  const tip = toward(t, ang - thumb * 0.2, r * 0.25);
  return (
    ellipse(tip[0], tip[1], r * 0.48, r * 0.34, { fill: skin, stroke: INK, sw: OUT * 0.8, extra: `transform="rotate(${r1(a - thumb * 30)} ${P(tip)})"` }) +
    ellipse(p[0], p[1], r * 1.08, r * 0.92, { fill: skin, stroke: INK, sw: OUT, extra: `transform="rotate(${r1(a)} ${r1(p[0])} ${r1(p[1])})"` }) +
    ellipse(p[0] + Math.cos(ang + thumb * -1.6) * r * 0.35, p[1] + Math.sin(ang + thumb * -1.6) * r * 0.35, r * 0.55, r * 0.32, {
      fill: shade,
      opacity: 0.55,
      extra: `transform="rotate(${r1(a)} ${r1(p[0] + Math.cos(ang + thumb * -1.6) * r * 0.35)} ${r1(p[1] + Math.sin(ang + thumb * -1.6) * r * 0.35)})"`,
    })
  );
}

/** A closed fist (holding something): a round hand with knuckle lines. */
export function fist(p: Pt, ang: number, r: number, skin: string, shade: string): string {
  const k1 = toward(p, ang - 0.9, r * 0.55);
  const k2 = toward(p, ang + 0.9, r * 0.55);
  return (
    ellipse(p[0], p[1], r * 1.05, r * 0.95, { fill: skin, stroke: INK, sw: OUT, extra: `transform="rotate(${r1(deg(ang))} ${r1(p[0])} ${r1(p[1])})"` }) +
    path(`M${P(k1)}Q${P(toward(p, ang, r * 0.9))} ${P(k2)}`, { stroke: shade, sw: 1.1 })
  );
}

/** The side-view walk: legs swing on a sine with knee bend on the swing,
 *  the lowest foot on the ground (that alone makes the bob). Returns
 *  [far, near] legs and the hip height. */
export interface LegJ {
  hip: Pt;
  knee: Pt;
  ankle: Pt;
  /** Foot rotation (radians, + = toe up in a right-facing side view). */
  rot: number;
  /** Height of the ankle above its standing height. */
  lift: number;
}

export function walkSide(
  cx: number,
  ankleY: number,
  thigh: number,
  shin: number,
  f: number,
  frames: number,
  stride = 0.46,
  bend = 0.8,
  hipGap = 1
): { legs: [LegJ, LegJ]; hipY: number; phase: number } {
  const phase = (f / frames) * Math.PI * 2;
  const leg = (ph: number) => ({ th: stride * Math.sin(ph), k: bend * Math.max(0, Math.cos(ph)) ** 1.4 });
  const far = leg(phase + Math.PI);
  const near = leg(phase);
  const rel = (l: { th: number; k: number }): Pt => step(step([0, 0], thigh, l.th), shin, l.th - l.k);
  const hipY = ankleY - Math.max(rel(far)[1], rel(near)[1]);
  const legs = [far, near].map((l, i) => {
    const hip: Pt = [cx + (i === 0 ? -hipGap : hipGap), hipY];
    const knee = step(hip, thigh, l.th);
    const ankle = step(knee, shin, l.th - l.k);
    const lift = ankleY - ankle[1];
    const rot = lift > 0.6 ? Math.max(-0.45, Math.min(0.7, -(l.th - l.k) * 0.9)) : 0;
    return { hip, knee, ankle, rot, lift };
  }) as [LegJ, LegJ];
  return { legs, hipY, phase };
}

/** The front-view walk: feet lift in turn, the hips bob. Legs are
 *  [screen-left, screen-right]. */
export function walkFront(
  cx: number,
  ankleY: number,
  legLen: number,
  hipHalf: number,
  f: number,
  frames: number,
  liftH = 5,
  bob = 1.6,
  footHalf = hipHalf + 0.5
): { legs: [LegJ, LegJ]; hipY: number; phase: number } {
  const phase = (f / frames) * Math.PI * 2;
  const hipY = ankleY - legLen - bob * Math.abs(Math.sin(phase));
  const legs = [-1, 1].map((side) => {
    const lift = liftH * Math.max(0, Math.sin(phase + (side < 0 ? 0 : Math.PI)));
    const hip: Pt = [cx + side * hipHalf, hipY];
    const ankle: Pt = [cx + side * footHalf, ankleY - lift];
    const knee: Pt = [(hip[0] + ankle[0]) / 2 + side * (0.6 + lift * 0.25), (hip[1] + ankle[1]) / 2];
    return { hip, knee, ankle, rot: 0, lift };
  }) as [LegJ, LegJ];
  return { legs, hipY, phase };
}

/** Rotate a group of markup about a point (degrees). */
export function rot(markup: string, angle: number, about: Pt): string {
  if (!angle) return markup;
  return group(markup, `rotate(${r1(angle)} ${r1(about[0])} ${r1(about[1])})`);
}

/** Rotate a point about another (degrees). */
export function rotPt(p: Pt, angle: number, about: Pt): Pt {
  const a = (angle * Math.PI) / 180;
  const dx = p[0] - about[0];
  const dy = p[1] - about[1];
  return [about[0] + dx * Math.cos(a) - dy * Math.sin(a), about[1] + dx * Math.sin(a) + dy * Math.cos(a)];
}

export function translate(markup: string, dx: number, dy: number): string {
  if (!dx && !dy) return markup;
  return group(markup, `translate(${r1(dx)} ${r1(dy)})`);
}

/** Blink-aware round cartoon eye (front view): white, pupil, catch-light. */
export function eye(x: number, y: number, rx: number, ry: number, blink: boolean, look: Pt = [0.4, 0.3], pupil = 0.55, iris?: string): string {
  if (blink) return path(`M${r1(x - rx)} ${r1(y + 0.3)}Q${r1(x)} ${r1(y + ry * 0.8)} ${r1(x + rx)} ${r1(y + 0.3)}`, { stroke: INK, sw: 1.5 });
  const pr = Math.min(rx, ry) * pupil;
  const px = x + look[0] * (rx - pr);
  const py = y + look[1] * (ry - pr);
  return (
    ellipse(x, y, rx, ry, { fill: '#ffffff', stroke: INK, sw: 1.4 }) +
    (iris ? ellipse(px, py, pr * 1.35, pr * 1.45, { fill: iris }) : '') +
    ellipse(px, py, pr, pr * 1.08, { fill: INK }) +
    ellipse(px + pr * 0.4, py - pr * 0.45, pr * 0.38, pr * 0.38, { fill: '#ffffff' })
  );
}

/** Darken for the far side of a side view. */
export const far = (c: string): string => mix(c, '#1e1424', 0.22);

/** A soft drop shadow ellipse on the ground. */
export function groundShadow(cx: number, y: number, rx: number): string {
  return ellipse(cx, y, rx, rx * 0.18, { fill: '#1e1424', opacity: 0.18 });
}

export const VARIANT_VIEWS: Record<ActorVariant, 'front' | 'back' | 'side'> = { front: 'front', back: 'back', side: 'side' };

/** An open hand with spread fingers (a wave, a shout, "STOP!"): the palm
 *  at `p`, fingers fanning out along `ang`. */
export function openHand(p: Pt, ang: number, r: number, skin: string, shade: string, thumb = 1): string {
  let s = '';
  const fingers = [-0.62, -0.2, 0.2, 0.6].map((da) => {
    const a = ang + da;
    const base = toward(p, a, r * 0.55);
    const tip = toward(p, a, r * (1.75 - Math.abs(da) * 0.5));
    return [base, tip] as [Pt, Pt];
  });
  const th = toward(p, ang + thumb * 1.25, r * 1.45);
  const thBase = toward(p, ang + thumb * 1.1, r * 0.5);
  for (const [b, t] of [...fingers, [thBase, th] as [Pt, Pt]]) s += seg(b, t, INK, r * 0.62 + OUT * 2);
  for (const [b, t] of [...fingers, [thBase, th] as [Pt, Pt]]) s += seg(b, t, skin, r * 0.62);
  s += ellipse(p[0], p[1], r, r * 0.92, { fill: skin, stroke: INK, sw: OUT, extra: `transform="rotate(${r1(deg(ang))} ${r1(p[0])} ${r1(p[1])})"` });
  // Re-cover the finger roots so the palm reads as one shape.
  s += ellipse(p[0], p[1], r * 0.82, r * 0.74, { fill: skin, extra: `transform="rotate(${r1(deg(ang))} ${r1(p[0])} ${r1(p[1])})"` });
  s += ellipse(p[0] - Math.cos(ang) * r * 0.2, p[1] - Math.sin(ang) * r * 0.2, r * 0.45, r * 0.3, { fill: shade, opacity: 0.45, extra: `transform="rotate(${r1(deg(ang))} ${r1(p[0] - Math.cos(ang) * r * 0.2)} ${r1(p[1] - Math.sin(ang) * r * 0.2)})"` });
  return s;
}
