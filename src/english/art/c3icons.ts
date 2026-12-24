import type { SvgImageAsset } from '../../engine/types';
import { INK, circle, ellipse, group, inked, path, text } from '../../game/art/toon';

/**
 * The inventory icons of chapter 3's eight new items (spec chapter3-spec.md
 * §3), 64×48 like the chapter-1 and chapter-2 icons: wobbly ink, cel
 * shading, a highlight, the soft shadow at y 42. Registered in `index.ts`
 * (`C3_ICONS`, re-exported by `c3.ts`); the item ids are in `c3.ts`.
 */

const shadow = (cx: number, rx: number) => ellipse(cx, 42, rx, 3.2, { fill: '#000000', opacity: 0.28 });

/** A little four-point sparkle at (x, y). */
const sparkle = (x: number, y: number, r: number, fill = '#ffffff') =>
  path(`M${x} ${y - r}q${r * 0.25} ${r * 0.75} ${r} ${r}q${-r * 0.75} ${r * 0.25} ${-r} ${r}q${-r * 0.25} ${-r * 0.75} ${-r} ${-r}q${r * 0.75} ${-r * 0.25} ${r} ${-r}z`, { fill });

const GOLD = '#f2c230';
const GOLD_DARK = '#c8901a';
const GOLD_LIGHT = '#fff0a0';

/** The band photo, folded once and half open like a card: the front half
 *  shows a young Viking with tiny gold horns (Bellows' guitar neck pokes out
 *  at the crease), the other half is folded back and shows the old paper of
 *  its back, shaded darker by the crease; two corners are bent. */
function iconBandPhoto(): string {
  const PAPER = '#f6eedb';
  const BACK = '#e6d8b4';
  const BACK_SHADE = '#c9b78e';
  return [
    shadow(31, 19),
    group([
      // The back half, folded away behind the crease (x 7): the paper's back,
      // receding, a darker cel band along the crease, and its bent far corner
      // (bottom) showing a sliver of the picture side.
      inked('M7 -15L20 -12.4V8.2L15.2 13.4L7 15Z', BACK, 2),
      path('M7 -15L11.6 -14.1V14.1L7 15Z', { fill: BACK_SHADE }),
      path('M14 -10.4h4M14 -7.6h3', { stroke: '#b8a47c', sw: 0.9 }),
      inked('M20 8.2L15.2 13.4L14.8 7.6Z', '#4a3a5a', 1.1),
      // The front half: the white border (its top left corner bent over).
      inked('M-11 -15H7V15H-17V-9Z', PAPER, 2.2),
      // The picture, cut off by the crease: the garage, its light.
      path('M-14 -12H7V7H-14Z', { fill: '#4a3a5a' }),
      path('M-14 0H7V7H-14Z', { fill: '#3a2c48' }),
      ellipse(-3, -5, 8, 5, { fill: '#7a5a8a', opacity: 0.7 }),
      // Mr Bellows' guitar neck from the hidden half.
      path('M7 -2.4L1.4 1.6', { stroke: '#8a5a2a', sw: 1.8 }),
      path('M7 -2.4L1.4 1.6', { stroke: INK, sw: 0.5, opacity: 0.6 }),
      // The Viking: a mullet, the helmet, the tiny gold horns.
      group([
        path('M-5.4 1.4q-1 4.6 -3 5.6h16.8q-2 -1 -3 -5.6z', { fill: '#3a6ac8', stroke: INK, sw: 0.9 }),
        path('M-4.6 -2q-1.4 6 -3 7l3 -1z', { fill: '#7a4a2a' }),
        circle(0, -2, 4.4, { fill: '#f2c8a0', stroke: INK, sw: 1 }),
        path('M-4.8 -3q4.8 -6.6 9.6 0z', { fill: '#a8b0bc', stroke: INK, sw: 0.9 }),
        path('M-4.4 -3.8q-5 -1 -4.8 -7.6q2.2 3.6 5.4 4.6', { fill: GOLD, stroke: INK, sw: 0.8 }),
        path('M4.4 -3.8q5 -1 4.8 -7.6q-2.2 3.6 -5.4 4.6', { fill: GOLD, stroke: INK, sw: 0.8 }),
        path('M-5.6 -6.2q-1 -1.8 -1.2 -3.6M6.4 -5.6q1 -1.8 1.4 -3.8', { stroke: GOLD_LIGHT, sw: 0.7 }),
        circle(-1.6, -1.6, 0.6, { fill: INK }),
        circle(1.6, -1.6, 0.6, { fill: INK }),
        path('M-1.4 0.6q1.4 1.2 2.8 0', { stroke: INK, sw: 0.7 }),
      ], 'translate(-4 0)'),
      // The bent top left corner: its back shows, with a shadow under it.
      path('M-11 -15L-17 -9L-10 -8Z', { fill: '#000000', opacity: 0.25 }),
      inked('M-11 -15L-17 -9L-11 -9Z', BACK, 1.2),
      // The crease: a dark fold line, a light edge on the front half.
      path('M7 -15V15', { stroke: INK, sw: 1.8 }),
      path('M5.6 -14V14', { stroke: '#ffffff', sw: 0.9, opacity: 0.7 }),
      // A scribble on the bottom border.
      path('M-13 10.6q3 -1.4 6 0t6 0', { stroke: '#6a5a7a', sw: 0.9 }),
    ], 'translate(30 25) rotate(-6)'),
  ].join('');
}

/** The outline of Dad's flared trousers (centred, waist at the top). */
const TROUSERS = 'M-10 -16H10L11 -10L17 14Q17.4 17 15 17H4L0 -2L-4 17H-15Q-17.4 17 -17 14L-11 -10Z';

/** The gold trousers: cel shading in their clip, the waistband, sparkles. */
function trousers(id: string, extra: string[] = []): string {
  return group([
    `<clipPath id="${id}"><path d="${TROUSERS}"/></clipPath>`,
    path(TROUSERS, { fill: GOLD }),
    group([
      // The shade on the right side of each leg, a shine on the left.
      path('M4 -16h8l7 34h-11z', { fill: GOLD_DARK }),
      path('M-6 -6l-4 24h-4l5 -24z', { fill: GOLD_DARK, opacity: 0.55 }),
      path('M-9 -9l-5 24', { stroke: GOLD_LIGHT, sw: 2.2, opacity: 0.9 }),
      path('M7 -8l4 20', { stroke: GOLD_LIGHT, sw: 1.2, opacity: 0.6 }),
    ], undefined, `clip-path="url(#${id})"`),
    path(TROUSERS, { stroke: INK, sw: 2.2 }),
    path('M-10.6 -12H10.6', { stroke: INK, sw: 1.4 }),
    path('M0 -12v6', { stroke: INK, sw: 1 }),
    ...extra,
  ], 'translate(32 23) rotate(-6)');
}

/** The gold trousers: shiny, flared, with sparkles. */
function iconGoldTrousers(): string {
  return [
    shadow(32, 20),
    trousers('c3GoldTrousersClip', [sparkle(-12, 4, 3.2), sparkle(9, -2, 2.4), sparkle(13, 11, 2.8, GOLD_LIGHT)]),
    sparkle(52, 10, 3, GOLD_LIGHT),
  ].join('');
}

/** The same trousers with a huge zigzag hole at the back (RRRIP). */
function iconRippedTrousers(): string {
  const hole = 'M-8 -9l3 3l2 -4l2 4l3 -3l2 4l3 -2l-1 5l2 3l-4 0l-1 4l-3 -3l-2 4l-2 -4l-3 2l0 -4l-3 -1l3 -3z';
  return [
    shadow(32, 20),
    trousers('c3RippedTrousersClip', [
      path(hole, { fill: '#3a2438', stroke: INK, sw: 1.6 }),
      path('M-6 -4q3 2 7 0', { stroke: '#5a3a58', sw: 1.4 }),
      // Loose threads at the hole's edge.
      path('M-8 -9q-2 -1 -2 -3M9 0q3 1 3 3M-2 6q0 3 -2 4', { stroke: GOLD_DARK, sw: 1 }),
      sparkle(-13, 8, 2.4),
    ]),
  ].join('');
}

/** TURBO HAIR: an orange capsule with a little drawn flame of hair. */
function iconTurboHair(): string {
  return [
    shadow(30, 17),
    // The flame of hair rising from the capsule.
    group([
      inked('M0 0q-9 -5 -5 -15q1 5 4 5q-2 -7 4 -12q0 6 3 8q3 -4 1 -8q7 5 4 13q-2 6 -11 9z', '#e8602a', 1.8),
      path('M1 -2q-4 -4 -2 -10q1 3 3 3q0 -4 2 -6q1 5 2 6q2 4 -5 7z', { fill: '#ffb050' }),
      path('M-2 -9q-1 -3 0 -5', { stroke: '#fff0c0', sw: 1.2, opacity: 0.85 }),
    ], 'translate(27 26) scale(0.85) rotate(-6)'),
    group([
      ellipse(0, 0, 15, 7.4, { fill: '#f2902a', stroke: INK, sw: 2 }),
      path('M0 -7.4v14.8', { stroke: '#b85a10', sw: 1.4 }),
      path('M1 -7.2a15 7.4 0 0 1 14 7.2a15 7.4 0 0 1 -14 7.2z', { fill: '#c86a18', opacity: 0.55 }),
      path('M-10 -3h7', { stroke: '#ffffff', sw: 2, opacity: 0.85 }),
      text(-7, 2.6, 'TURBO', { size: 4.6, fill: '#fff4dc' }),
    ], 'translate(28 30) rotate(-14)'),
  ].join('');
}

/** Grandma's watering can: pink with white dots and a long spout. */
function iconWateringCan(): string {
  const PINK = '#f27aa8';
  return [
    shadow(30, 22),
    group([
      // The long spout and its rose.
      path('M6 6L24 -12', { stroke: INK, sw: 5.4 }),
      path('M6 6L24 -12', { stroke: PINK, sw: 3 }),
      inked('M21 -15l6 -3l3 6l-5 2z', '#d0588a', 1.4),
      path('M27.6 -16.4l1.6 3', { stroke: '#fbd0e0', sw: 1 }),
      // The handle over the top.
      path('M-12 -6q4 -16 18 -6', { stroke: INK, sw: 5.4 }),
      path('M-12 -6q4 -16 18 -6', { stroke: PINK, sw: 3 }),
      // The body, cel shaded, with white dots.
      inked('M-15 -6h22l2 21q0 3 -3 3h-20q-3 0 -3 -3z', PINK, 2.2),
      path('M1 -6h6l2 21q0 3 -3 3h-4z', { fill: '#d0588a', opacity: 0.7 }),
      path('M-15 -6h22', { stroke: INK, sw: 2.2 }),
      ellipse(-4, -6, 11, 2.2, { fill: '#fbd0e0', stroke: INK, sw: 1.2 }),
      ...[[-10, 2], [-3, 6], [3, 1], [-9, 11], [-1, 13], [5, 9]].map(([x, y]) => circle(x, y, 1.7, { fill: '#ffffff' })),
      path('M-12 -2v14', { stroke: '#ffffff', sw: 1.4, opacity: 0.5 }),
    ], 'translate(28 22)'),
  ].join('');
}

/** Dad's lemon soap: a yellow oval with a lemon on it, and a bubble. */
function iconSoap(): string {
  return [
    shadow(32, 19),
    group([
      // The soap's side, then its top.
      ellipse(0, 4, 18, 9, { fill: '#e0b020', stroke: INK, sw: 2.2 }),
      ellipse(0, 0, 18, 9, { fill: '#ffe066', stroke: INK, sw: 2.2 }),
      path('M-12 -4q8 -5 18 -3', { stroke: '#fff8c8', sw: 2, opacity: 0.9 }),
      // The lemon pressed into the top.
      group([
        inked('M-6 0q0 -4 6 -4q6 0 6 4q0 4 -6 4q-6 0 -6 -4z', '#f8d020', 1.2),
        path('M-6 0l-1.6 0M6 0l1.6 0', { stroke: INK, sw: 1.2 }),
        path('M1 -4q3 -4 6 -2q-3 2 -6 2z', { fill: '#5ab83a', stroke: INK, sw: 0.8 }),
        path('M-3 -1.6q2 -1 4 -1', { stroke: '#fff8c8', sw: 1, opacity: 0.9 }),
      ], 'translate(1 1) rotate(-8)'),
    ], 'translate(31 27) rotate(-6)'),
    // The bubbles.
    circle(47, 12, 5.4, { fill: '#e8f6ff', stroke: '#7ab8e0', sw: 1.2, opacity: 0.85 }),
    path('M44.6 9.6q1.4 -1.6 3.4 -1.4', { stroke: '#ffffff', sw: 1.2 }),
    circle(40, 6, 2.6, { fill: '#e8f6ff', stroke: '#7ab8e0', sw: 1, opacity: 0.85 }),
  ].join('');
}

/** Grandma's flask of tea with honey: red tartan, a curl of steam. */
function iconFlask(): string {
  const BODY = 'M-9 -9q0 -2 2 -2h14q2 0 2 2v22q0 4 -4 4h-10q-4 0 -4 -4z';
  return [
    shadow(30, 14),
    group([
      `<clipPath id="c3FlaskClip"><path d="${BODY}"/></clipPath>`,
      path(BODY, { fill: '#d8352a' }),
      group([
        // The tartan: dark bands, thin yellow lines, then the shade.
        path('M-12 -4h24M-12 8h24', { stroke: '#1e3a5a', sw: 3.4, opacity: 0.75 }),
        path('M-4 -14v32M5 -14v32', { stroke: '#1e3a5a', sw: 3.4, opacity: 0.6 }),
        path('M-12 1h24M-12 13h24M0 -14v32', { stroke: '#ffd34a', sw: 0.9, opacity: 0.85 }),
        path('M3 -12h8v32h-8z', { fill: '#7a1a1a', opacity: 0.35 }),
        path('M-6.6 -8v20', { stroke: '#ffffff', sw: 1.6, opacity: 0.5 }),
      ], undefined, 'clip-path="url(#c3FlaskClip)"'),
      path(BODY, { stroke: INK, sw: 2.2 }),
      // The cup on top.
      inked('M-8 -17h16v6h-16z', '#3a3a4a', 2),
      path('M-6 -15.6h5', { stroke: '#8a8a9a', sw: 1.2 }),
    ], 'translate(30 25)'),
    // The curl of steam.
    path('M30 6.5q-3 -1.5 0 -2.8t0 -2.4', { stroke: '#ffffff', sw: 2, opacity: 0.8 }),
    path('M35 7q-3 -2 0 -4', { stroke: '#ffffff', sw: 1.4, opacity: 0.6 }),
  ].join('');
}

/** A piece of chalk: a white stick, one end used, a little dust. */
function iconChalk(): string {
  return [
    // The shadow lies along the stick, just under it.
    ellipse(0, 0, 19, 3.4, { fill: '#000000', opacity: 0.28, extra: 'transform="translate(32.3 32.1) rotate(-18)"' }),
    group([
      inked('M-16 -4h27q4 0 6 2q1 2 0 4q-2 2 -6 2h-27q-2 0 -2 -4q0 -4 2 -4z', '#f6f4ee', 2.2),
      path('M-16 1.6h28q3 0 4 -1', { fill: 'none', stroke: '#d6d2c8', sw: 2.4 }),
      // The used end, worn flat and greyish.
      path('M13 -3.6q3 1 3.6 3.6q-0.6 2.6 -3.6 3.6z', { fill: '#e2ded4' }),
      path('M-14 -2.4h20', { stroke: '#ffffff', sw: 1.4, opacity: 0.9 }),
      path('M-17.4 -2q-0.6 2 0 4', { stroke: '#d6d2c8', sw: 1 }),
    ], 'translate(30 25) rotate(-18)'),
    // Chalk dust by the used end.
    ...[[49, 21, 1.2], [52, 24, 0.9], [47, 26, 0.8], [53, 19, 0.7]].map(([x, y, r]) => circle(x, y, r, { fill: '#f6f4ee', opacity: 0.8 })),
  ].join('');
}

export const C3_ICONS: SvgImageAsset[] = [
  { key: 'icon-bandphoto', width: 64, height: 48, svg: iconBandPhoto() },
  { key: 'icon-goldtrousers', width: 64, height: 48, svg: iconGoldTrousers() },
  { key: 'icon-rippedtrousers', width: 64, height: 48, svg: iconRippedTrousers() },
  { key: 'icon-turbohair', width: 64, height: 48, svg: iconTurboHair() },
  { key: 'icon-wateringcan', width: 64, height: 48, svg: iconWateringCan() },
  { key: 'icon-soap', width: 64, height: 48, svg: iconSoap() },
  { key: 'icon-flask', width: 64, height: 48, svg: iconFlask() },
  { key: 'icon-chalk', width: 64, height: 48, svg: iconChalk() },
];
