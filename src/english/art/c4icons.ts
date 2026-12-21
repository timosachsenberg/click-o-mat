import type { SvgImageAsset } from '../../engine/types';
import { INK, circle, ellipse, group, inked, path, radial, text } from '../../game/art/toon';

/**
 * The inventory icons of chapter 4's three new items (spec chapter4-spec.md
 * §3), 64×48 like the icons of chapters 1–3: wobbly ink, cel shading, a
 * highlight, the soft shadow at y 42. Registered in `index.ts` (`C4_ICONS`,
 * re-exported by `c4.ts`); the item ids are in `c4.ts` (`C4_ITEMS`).
 */

const shadow = (cx: number, rx: number) => ellipse(cx, 42, rx, 3.2, { fill: '#000000', opacity: 0.28 });

/** A little four-point sparkle at (x, y). */
const sparkle = (x: number, y: number, r: number, fill = '#ffffff') =>
  path(`M${x} ${y - r}q${r * 0.25} ${r * 0.75} ${r} ${r}q${-r * 0.75} ${r * 0.25} ${-r} ${r}q${-r * 0.25} ${-r * 0.75} ${-r} ${-r}q${r * 0.75} ${-r * 0.25} ${r} ${-r}z`, { fill });

/** Kit's elephant desk lamp: a small green elephant sitting on a round foot,
 *  its trunk raised and curled forward as the lamp arm, a yellow glow at the
 *  trunk's end, and a curly black cable trailing from the foot. */
function iconLamp(): string {
  const GREEN = '#5fbf5a';
  const GREEN_DARK = '#3a8a3e';
  const GREEN_LIGHT = '#a6e58e';
  return [
    `<defs>${radial('c4LampGlow', 47, 13, 13, [[0, '#fff6b0', 0.95], [0.45, '#ffd94a', 0.6], [1, '#ffd94a', 0]])}</defs>`,
    shadow(28, 20),
    // The curly cable, from the foot out to the left.
    path('M14 39q-6 1 -7 -3q-1 -4 3 -4q3 0 2 3q-1 3 -5 3q-4 0 -5 -3', { stroke: INK, sw: 1.8 }),
    // The round foot.
    inked('M12 40q0 -5 16 -5t16 5q0 2 -16 2t-16 -2z', GREEN_DARK, 2),
    path('M15 39q13 -3 26 0', { stroke: GREEN, sw: 1.4 }),
    // The body: a round elephant back, sitting.
    inked('M17 37q-3 -14 9 -18q9 -3 13 4q3 6 1 14z', GREEN, 2.2),
    path('M19 35q-1 -9 5 -13', { stroke: GREEN_LIGHT, sw: 2, opacity: 0.9 }),
    path('M37 24q3 6 1 13h3q2 -8 -2 -13z', { fill: GREEN_DARK, opacity: 0.55 }),
    // The ear: a big flap on the side of the head.
    inked('M23 23q-6 -2 -6 5q0 6 6 5q3 -1 3 -5q0 -4 -3 -5z', '#7ad06e', 1.6),
    path('M21 26q-2 2 0 5', { stroke: GREEN_DARK, sw: 1 }),
    // The eye, closed happily.
    path('M31 22.6q1.4 1.2 2.8 0', { stroke: INK, sw: 1.1 }),
    // The trunk: up and curled forward, ending in the little lamp shade.
    inked('M36 24q6 -3 7 -10q1 -5 3 -6l3 2q-2 1 -2 5q-1 9 -9 13z', GREEN, 2),
    path('M38 23q4 -3 5 -9', { stroke: GREEN_LIGHT, sw: 1.2, opacity: 0.9 }),
    path('M40 25q4 -3 5 -8', { stroke: GREEN_DARK, sw: 1, opacity: 0.6 }),
    // The glow at the trunk's end, and the bulb in its little cup.
    circle(47, 13, 13, { fill: 'url(#c4LampGlow)' }),
    inked('M43 7q4 -4 9 0l-2 5q-3 2 -6 0z', '#ffe066', 1.6),
    ellipse(47.2, 9.4, 2.2, 1.4, { fill: '#ffffff', opacity: 0.9 }),
    sparkle(55, 6, 2.4, '#fff6b0'),
  ].join('');
}

/** Kit's old blue marble: blue glass with a darker swirl, a white highlight,
 *  a light spot where the light comes through on the other side. */
function iconMarble(): string {
  return [
    `<defs>${radial('c4MarbleBody', 28, 20, 17, [[0, '#9fd8ff'], [0.55, '#3a8ae0'], [1, '#1e4aa0']])}</defs>`,
    shadow(32, 15),
    circle(32, 26, 15, { fill: 'url(#c4MarbleBody)', stroke: INK, sw: 2.2 }),
    // The swirl inside the glass.
    path('M20 30q4 -10 12 -8q8 2 6 9q-2 6 -9 4q-5 -2 -3 -6q2 -3 5 -1', { stroke: '#1a3a8a', sw: 2.6, opacity: 0.85 }),
    path('M22 30q4 -8 10 -6', { stroke: '#7ac4ff', sw: 1.2, opacity: 0.8 }),
    // The light through the glass (lower right) and the cel shade.
    path('M37 34q5 -3 6 -10q2 8 -4 12q-5 3 -10 2q4 0 8 -4z', { fill: '#bfe6ff', opacity: 0.55 }),
    path('M18 30q2 9 12 11q-9 1 -12 -6z', { fill: '#0e2a6a', opacity: 0.35 }),
    // The highlight.
    ellipse(25.6, 18.6, 4.6, 3, { fill: '#ffffff', opacity: 0.95, extra: 'transform="rotate(-30 25.6 18.6)"' }),
    circle(31, 15.6, 1.2, { fill: '#ffffff', opacity: 0.85 }),
    sparkle(46, 12, 2.6),
  ].join('');
}

/** Grandpa's GROW-A-PET XXL capsule: fat and purple, the two halves in two
 *  shades, "XXL" in white letters, and one tiny dent from the football. */
function iconXxl(): string {
  const PURPLE = '#8a4ad0';
  const PURPLE_DARK = '#5a2a96';
  const PURPLE_LIGHT = '#c49af0';
  const BODY = 'M-20 -9h40q9 0 9 9t-9 9h-40q-9 0 -9 -9t9 -9z';
  return [
    shadow(32, 24),
    group(
      [
        `<clipPath id="c4XxlClip"><path d="${BODY}"/></clipPath>`,
        group(
          [
            path(BODY, { fill: PURPLE }),
            // The right half a shade darker; the seam between the halves.
            path('M2 -10h30v20h-30z', { fill: PURPLE_DARK, opacity: 0.55 }),
            // The cel shade along the bottom, the highlight along the top.
            path('M-30 4q30 6 60 0v8h-60z', { fill: '#3a1a6a', opacity: 0.4 }),
            path('M-21 -5.6q20 -2.4 40 0', { stroke: PURPLE_LIGHT, sw: 2.6, opacity: 0.9 }),
            // The tiny dent from the football (top right), with its shade.
            path('M14 -9q3 3.4 7 0', { fill: '#3a1a6a', opacity: 0.55 }),
            path('M14.6 -8.4q2.6 2.2 5.6 0', { stroke: PURPLE_LIGHT, sw: 0.8, opacity: 0.8 }),
          ],
          undefined,
          'clip-path="url(#c4XxlClip)"'
        ),
        path(BODY, { stroke: INK, sw: 2.4 }),
        path('M2 -9v18', { stroke: INK, sw: 1.6 }),
        text(-1, 4.6, 'XXL', { size: 12.6, fill: '#ffffff', stroke: INK, sw: 2.4, spacing: 0.4 }),
      ],
      'translate(32 25) rotate(-8)'
    ),
    sparkle(10, 13, 2.6),
    sparkle(55, 10, 2),
  ].join('');
}

export const C4_ICONS: SvgImageAsset[] = [
  { key: 'icon-lamp', width: 64, height: 48, svg: iconLamp() },
  { key: 'icon-marble', width: 64, height: 48, svg: iconMarble() },
  { key: 'icon-xxl', width: 64, height: 48, svg: iconXxl() },
];
