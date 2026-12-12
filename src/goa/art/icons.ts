import type { SvgImageAsset } from '../../engine/types';
import { INK, circle, ellipse, group, path, rect, text } from '../../game/art/toon';
import { miniSpiral } from './turm';

/** Inventory icons (64×48), in the demo's inked, cel-shaded style. */

const shadow = (cx: number, rx: number) => ellipse(cx, 42, rx, 3.2, { fill: '#000000', opacity: 0.28 });

/** The two-euro coin: silver ring, golden core, a big friendly 2. */
function euro(): string {
  return [
    shadow(32, 17),
    group(
      [
        circle(0, 0, 17, { fill: '#c9ccd4', stroke: INK, sw: 2.4 }),
        circle(0, 0, 15.5, { stroke: '#eef0f4', sw: 1.2, opacity: 0.8 }),
        circle(0, 0, 11, { fill: '#e2b84a', stroke: INK, sw: 1.8 }),
        path('M-7 -5A8.5 8.5 0 0 1 2 -9', { stroke: '#fff1b8', sw: 1.8 }),
        text(-0.5, 6.5, '2', { size: 17, fill: '#7a5a14' }),
        text(9.5, -10, '€', { size: 7, fill: '#5a5e68', weight: 700 }),
        ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = (i / 8) * Math.PI * 2;
          return circle(Math.cos(a) * 13.6, Math.sin(a) * 13.6, 0.9, { fill: '#8a8e98' });
        }),
      ],
      'translate(32 23) rotate(-12)'
    ),
  ].join('');
}

/** A can of Magic Woman: purple, sparkly, suspiciously cheerful. */
function magicWoman(): string {
  return [
    shadow(32, 12),
    group(
      [
        rect(-10, -19, 20, 38, { fill: '#7a3aa8', stroke: INK, sw: 2.4 }, 4),
        rect(4, -18, 5, 36, { fill: '#5a2680' }, 2),
        path('M-10 -15H10M-10 15H10', { stroke: '#c8ccd4', sw: 3 }),
        rect(-10, -19, 20, 38, { stroke: INK, sw: 2.4 }, 4),
        rect(-7, -22, 14, 4, { fill: '#c8ccd4', stroke: INK, sw: 1.6 }, 1.5),
        path('M0 -9L1.6 -5.4L5.4 -5L2.5 -2.6L3.4 1.2L0 -0.8L-3.4 1.2L-2.5 -2.6L-5.4 -5L-1.6 -5.4Z', {
          fill: '#ffd34a',
          stroke: INK,
          sw: 1,
        }),
        text(0, 7.5, 'MAGIC', { size: 5.5, fill: '#ffe6f4', spacing: 0.2 }),
        text(0, 12.5, 'WOMAN', { size: 5.5, fill: '#ff8ad0', spacing: 0.2 }),
        path('M-7 -12V10', { stroke: '#ffffff', sw: 1.6, opacity: 0.45 }),
      ],
      'translate(32 22) rotate(8)'
    ),
  ].join('');
}

/** The empty can, a little crumpled. */
function emptyCan(): string {
  return [
    shadow(32, 13),
    group(
      [
        path('M-10 -17L10 -19L11 -4L7 2L11 8L10 17L-10 18L-11 6L-7 0L-11 -6Z', { fill: '#6a3a90', stroke: INK, sw: 2.4 }),
        path('M3 -18L9 -19L10 -4L6 2L10 8L9 17L4 17Z', { fill: '#4a2468' }),
        path('M-10 -14H10M-10 14H10', { stroke: '#a8acb4', sw: 2.6 }),
        path('M-7 -1L7 1', { stroke: INK, sw: 1.4 }),
        text(0, -4, 'MAGIC', { size: 5, fill: '#ffe6f4' }),
        ellipse(0, -19, 9, 2.5, { fill: '#a8acb4', stroke: INK, sw: 1.4 }),
      ],
      'translate(32 23) rotate(-14)'
    ),
  ].join('');
}

/** The 25-cent coin (which doesn't exist — and yet, here it is). */
function cent25(): string {
  return [
    shadow(32, 13),
    group(
      [
        circle(0, 0, 13, { fill: '#d8a040', stroke: INK, sw: 2.4 }),
        circle(0, 0, 10.5, { stroke: '#a87420', sw: 1.2 }),
        path('M-6 -5A7 7 0 0 1 2 -8', { stroke: '#fff1b8', sw: 1.6 }),
        text(0, 4.5, '25', { size: 11, fill: '#6a4410' }),
        text(0, 10.5, 'CENT', { size: 4, fill: '#6a4410', weight: 700 }),
      ],
      'translate(32 24) rotate(10)'
    ),
  ].join('');
}

/** Ali's ouzo, in its little glass. */
function ouzo(): string {
  return [
    shadow(32, 10),
    group(
      [
        path('M-8 -16H8L6 16H-6Z', { fill: '#e8f4f8', stroke: INK, sw: 2.2, opacity: 0.95 }),
        path('M-7 -6H7L5.6 14H-5.6Z', { fill: '#f8f6ea' }),
        path('M-5 -13L-4 12', { stroke: '#ffffff', sw: 1.6 }),
      ],
      'translate(32 24)'
    ),
  ].join('');
}

/** The worm-eaten chair leg: turned wood, full of holes, one worm peeking out. */
function stuhlbein(): string {
  return [
    shadow(32, 22),
    group(
      [
        path('M-24 -3Q-26 -7 -22 -8L-14 -6Q-11 -9 -8 -6L18 -4Q24 -6 26 -2Q27 3 22 4L-8 6Q-11 9 -14 6L-22 8Q-26 7 -24 3Z', {
          fill: '#b07a3a',
          stroke: INK,
          sw: 2.2,
        }),
        path('M-20 -5L-14 -4M-6 -3L20 -1', { stroke: '#e0a862', sw: 1.8 }),
        path('M-8 5L20 3', { stroke: '#7a4a1e', sw: 1.6 }),
        ...[[-18, 1], [-4, -1], [3, 2], [9, -1], [15, 1], [21, 0]].map(([x, y]) => circle(x, y, 1.3, { fill: '#2a140a' })),
        path('M4 2Q6 -6 10 -7Q13 -7 13 -4', { stroke: INK, sw: 4 }),
        path('M4 2Q6 -6 10 -7Q13 -7 13 -4', { stroke: '#f0a0b8', sw: 2.4 }),
        circle(11.5, -6.2, 0.8, { fill: INK }),
      ],
      'translate(32 24) rotate(-18)'
    ),
  ].join('');
}

/** The Burschenschaftler's cap: green, with the colours round the band. */
function muetze(): string {
  return [
    shadow(32, 18),
    group(
      [
        path('M-17 6L-15 -10H15L17 6Z', { fill: '#2f7a3a', stroke: INK, sw: 2.4 }),
        path('M-16.5 2H16.5', { stroke: '#ffffff', sw: 2.4 }),
        path('M-16 -1.5H16', { stroke: '#c43a2a', sw: 2.4 }),
        path('M5 -10L14 -10L16 4L8 4Z', { fill: '#000000', opacity: 0.18 }),
        ellipse(0, -10, 15, 4, { fill: '#3e9a4a', stroke: INK, sw: 2 }),
        path('M-8 -11Q0 -14 8 -11', { stroke: '#8ad08a', sw: 1.6 }),
        path('M2 6Q16 5 20 11H2Z', { fill: '#1a1a1a', stroke: INK, sw: 1.8 }),
        path('M-12 7Q-10 12 -6 12', { stroke: '#7ad0e8', sw: 1.6, opacity: 0.8 }),
      ],
      'translate(31 25) rotate(-8)'
    ),
  ].join('');
}

/** The portable hole: a black disc, thin as a pancake, one edge curling up. */
function loch(): string {
  return [
    shadow(32, 20),
    group(
      [
        ellipse(0, 0, 21, 9, { fill: '#000000', stroke: INK, sw: 2.4 }),
        ellipse(-2, 1, 15, 5.5, { fill: '#1a0a2a' }),
        path('M10 -7Q20 -16 24 -4Q17 -2 10 -7Z', { fill: '#3a3048', stroke: INK, sw: 1.8 }),
        path('M14 -10Q19 -12 21 -8', { stroke: '#ffffff', sw: 1.4, opacity: 0.8 }),
        circle(-8, 0, 0.9, { fill: '#e8d0ff' }),
        circle(3, 2, 0.7, { fill: '#e8d0ff' }),
      ],
      'translate(30 28) rotate(-6)'
    ),
  ].join('');
}

/** The pocket attractor: the Rössler spiral on a little brass foot. */
function taschenattraktor(): string {
  return [
    shadow(32, 14),
    path('M22 41H42L39 36H25Z', { fill: '#c8964a', stroke: INK, sw: 2 }),
    path('M32 36V30', { stroke: INK, sw: 2.4 }),
    miniSpiral(),
  ].join('');
}

/** The wormhole: a black hole with the pocket attractor circling it, glowing. */
function wurmloch(): string {
  return [
    shadow(32, 20),
    ellipse(32, 24, 22, 14, { fill: '#b06aff', opacity: 0.35 }),
    ellipse(32, 24, 17, 10, { fill: '#120a24', stroke: INK, sw: 2.4 }),
    ellipse(32, 24, 11, 6, { fill: '#000000' }),
    path('M14 24Q20 10 34 13Q50 16 48 26Q46 36 30 35Q18 34 22 26Q26 19 36 21Q44 23 40 28', { stroke: '#4ae8ff', sw: 2.2 }),
    path('M16 22Q22 12 34 15', { stroke: '#ff5ab4', sw: 1.6 }),
    circle(40, 28, 1.8, { fill: '#ffd34a', stroke: INK, sw: 0.8 }),
  ].join('');
}

/** The cap, upside down and heaped with pretzel crumbs. */
function muetzeKruemel(): string {
  const crumbs: Array<[number, number]> = [[22, 18], [27, 15], [33, 14], [39, 15], [44, 18], [25, 20], [31, 18], [37, 19], [42, 21], [29, 22], [35, 22]];
  return [
    shadow(32, 18),
    path('M14 22L17 38H47L50 22Z', { fill: '#2f7a3a', stroke: INK, sw: 2.4 }),
    path('M15.5 28H48.5', { stroke: '#ffffff', sw: 2.4 }),
    path('M16 32H48', { stroke: '#c43a2a', sw: 2.4 }),
    path('M38 22H49L47 38H40Z', { fill: '#000000', opacity: 0.18 }),
    path(`M15 23Q20 10 32 11Q44 10 49 23Z`, { fill: '#c8803a', stroke: INK, sw: 2 }),
    ...crumbs.map(([x, y], i) => (i % 3 ? circle(x, y, 2.2, { fill: '#a85a22', stroke: INK, sw: 0.8 }) : path(`M${x - 3} ${y}q1.5 -3 3 0q1.5 -3 3 0`, { stroke: '#7a3a12', sw: 1.6 }))),
    ...([[24, 15], [35, 12], [41, 17], [30, 19]] as Array<[number, number]>).map(([x, y]) => rect(x - 0.8, y - 0.8, 1.6, 1.6, { fill: '#ffffff' })),
  ].join('');
}

/** A pogo stick: spring, foot pegs, handlebar. */
function pogostick(): string {
  return [
    shadow(32, 12),
    group(
      [
        path('M0 -22V20', { stroke: INK, sw: 5 }),
        path('M0 -22V20', { stroke: '#3aa8c8', sw: 3 }),
        path('M-12 -22H12', { stroke: INK, sw: 5 }),
        path('M-12 -22H12', { stroke: '#d8322a', sw: 3 }),
        path('M-4 6q8 2 0 4t0 4t0 4', { stroke: '#c8c8d0', sw: 2.4 }),
        path('M-9 2H9', { stroke: INK, sw: 4 }),
        circle(0, 21, 3, { fill: '#2a2a2a' }),
      ],
      'translate(32 23) rotate(16)'
    ),
  ].join('');
}

/** A helium balloon on its string, heart-shaped and pink. */
function ballon(): string {
  return [
    path('M34 32Q30 38 36 44', { stroke: '#e8e2d8', sw: 1.6 }),
    path('M32 31C14 18 20 4 32 12C44 4 50 18 32 31Z', { fill: '#ff5ab4', stroke: INK, sw: 2.2 }),
    path('M24 12Q26 9 29 11', { stroke: '#ffffff', sw: 2, opacity: 0.8 }),
    path('M31 31l2 3l2 -3z', { fill: '#ff5ab4', stroke: INK, sw: 1 }),
  ].join('');
}

/** The full stamp card: ten little döner stamps. */
function stempelkarte(): string {
  const s: string[] = [shadow(32, 20)];
  s.push(group([
    rect(-20, -13, 40, 26, { fill: '#f6efe0', stroke: INK, sw: 2 }, 2),
    rect(-20, -13, 40, 7, { fill: '#d8322a' }, 2),
    text(0, -7.5, 'NECKAR-KEBAP', { size: 4.6, fill: '#ffd34a', weight: 900 }),
    ...[0, 1, 2, 3, 4].flatMap((k) => [circle(-15 + k * 7.5, 0, 2.6, { fill: '#c43a8a', opacity: 0.85 }), circle(-15 + k * 7.5, 7, 2.6, { fill: '#c43a8a', opacity: 0.85 })]),
  ], 'translate(32 23) rotate(-8)'));
  return s.join('');
}

/** A döner in its paper, sauce dripping. */
function doener(): string {
  return [
    shadow(32, 18),
    group([
      path('M-18 -6Q0 -20 18 -6L12 14H-12Z', { fill: '#e8c890', stroke: INK, sw: 2.2 }),
      path('M-14 -6Q0 -14 14 -6', { fill: 'none', stroke: '#a85a2a', sw: 5 }),
      path('M-10 -9l3 -4M-2 -12l2 -4M6 -11l3 -3', { stroke: '#3a8a3a', sw: 2.4 }),
      path('M-6 -10l2 -3M3 -11l1 -3', { stroke: '#d8322a', sw: 2.4 }),
      path('M-13 2H13L11 14H-11Z', { fill: '#f4efe4', stroke: INK, sw: 1.8 }),
      path('M8 -4q2 6 0 9', { stroke: '#ffffff', sw: 2.2 }),
    ], 'translate(32 26)'),
  ].join('');
}

/** The Put-Put pigeon, sitting pretty. */
function taube(): string {
  return [
    shadow(32, 14),
    path('M18 30L8 36L18 37Z', { fill: '#6e6e86', stroke: INK, sw: 1.6 }),
    path('M17 28L3 25L16 32Z', { fill: '#e8323a', stroke: INK, sw: 1.2 }) + path('M17 31L2 33L16 35Z', { fill: '#ffd23a', stroke: INK, sw: 1.2 }) + path('M17 34L4 41L17 37.6Z', { fill: '#2a8ae8', stroke: INK, sw: 1.2 }),
    ellipse(30, 30, 15, 10, { fill: '#9a9aae', stroke: INK, sw: 2 }),
    path('M18 29Q28 19 41 28Q31 37 18 33Z', { fill: '#6e6e86', stroke: INK, sw: 1.6 }),
    path('M38 23Q40 15 44 13L48 15Q46 22 42 27Z', { fill: '#4a9a8a', stroke: INK, sw: 1.6 }),
    path('M42 9q-3 -6 2 -7q-1 3.4 1 5.4zM45 8q0 -6 4.6 -6q-2.4 3 -1.4 5.6z', { fill: '#ffd23a', stroke: INK, sw: 1 }),
    circle(46, 13, 5.6, { fill: '#5a6a80', stroke: INK, sw: 1.8 }),
    path('M51 12l6 2l-6 2z', { fill: '#f0b040', stroke: INK, sw: 1 }),
    circle(47.5, 12, 1.6, { fill: '#ff8a3a', stroke: INK, sw: 0.8 }),
    path('M26 39v4h4M33 39v4h4', { stroke: '#f08a8a', sw: 2 }),
    text(56, 8, 'put!', { size: 8, fill: '#ffffff', stroke: INK, sw: 2.4 }),
  ].join('');
}

/** The coffee machine's glass pot, filled with `fill` (or empty). */
function kanne(fill: 'bowle' | 'kaffee' | null): string {
  const level = fill === 'bowle' ? -2 : -4;
  return [
    shadow(32, 16),
    group(
      [
        // handle
        path('M13 -8Q22 -8 21 2Q20 10 12 10', { stroke: INK, sw: 6 }),
        path('M13 -8Q22 -8 21 2Q20 10 12 10', { stroke: '#2a2a30', sw: 3 }),
        // glass
        path('M-15 -10Q-18 4 -14 14H14Q18 4 15 -10Z', { fill: '#dcecf2', stroke: INK, sw: 2.2, opacity: 0.92 }),
        fill
          ? path(`M${-16.5 + (level + 10) * 0.12} ${level}Q-17 8 -13.6 13H13.6Q17 8 ${16.5 - (level + 10) * 0.12} ${level}Z`, {
              fill: fill === 'bowle' ? '#e2486a' : '#4a2410',
              opacity: 0.94,
            })
          : '',
        fill === 'bowle'
          ? [circle(-6, 4, 2.6, { fill: '#ffb03a', stroke: INK, sw: 0.8 }), circle(3, 8, 2.2, { fill: '#ff6a3a', stroke: INK, sw: 0.8 }), path('M6 1l3 -3l2 3z', { fill: '#ffe066', stroke: INK, sw: 0.8 })].join('')
          : '',
        fill === 'kaffee' ? path('M-14 -3.4Q0 -1 14 -3.4', { stroke: '#a86a3a', sw: 1.6 }) : '',
        path('M-10 -8Q-12 2 -9 11', { stroke: '#ffffff', sw: 2, opacity: 0.8 }),
        // black collar and lid
        path('M-16 -16H16L15 -9H-15Z', { fill: '#2a2a30', stroke: INK, sw: 2 }),
        path('M-16 -16L-21 -13L-15 -11', { fill: '#2a2a30', stroke: INK, sw: 1.6 }),
        ellipse(0, -17, 10, 2.4, { fill: '#3a3a44', stroke: INK, sw: 1.4 }),
        fill === 'kaffee'
          ? path('M-5 -22q-3 -5 0 -9q3 -4 0 -8M3 -21q-3 -5 0 -9', { stroke: '#ffffff', sw: 2, opacity: 0.75 })
          : '',
      ],
      'translate(30 27)'
    ),
  ].join('');
}

/** The frozen pizza in its iced-up cardboard box. */
function pizza(): string {
  return [
    shadow(32, 24),
    group(
      [
        path('M-24 -11L22 -14L25 11L-22 13Z', { fill: '#e83a2a', stroke: INK, sw: 2.2 }),
        path('M-24 -11L22 -14L23 -7L-23 -4Z', { fill: '#fff4dc', stroke: INK, sw: 1.4 }),
        text(-1, -6.6, 'STEINOFEN', { size: 5.4, fill: '#1a6a2a', weight: 700 }),
        circle(-6, 4, 7, { fill: '#f0c060', stroke: INK, sw: 1.4 }),
        circle(-6, 4, 5.2, { fill: '#d8402a' }),
        ...[[-8, 2], [-4, 6], [-5, 1.6]].map(([x, y]) => circle(x, y, 1.1, { fill: '#7a1a10' })),
        text(12, 6, 'DIAVOLO', { size: 4.4, fill: '#fff4dc', weight: 700 }),
        // ice crust
        path('M-24 -11L-12 -12L-13 -8L-17 -9L-20 -6L-23 -7Z', { fill: '#eaf8ff', stroke: '#9ad0ea', sw: 1, opacity: 0.95 }),
        path('M16 -13L22 -14L24 2L20 -2L18 4L15 -4Z', { fill: '#eaf8ff', stroke: '#9ad0ea', sw: 1, opacity: 0.95 }),
        path('M-21 13L-10 12.4L-12 8L-16 10L-19 7Z', { fill: '#eaf8ff', stroke: '#9ad0ea', sw: 1, opacity: 0.9 }),
        path('M-16 -10l2 3M19 -8l1 4', { stroke: '#ffffff', sw: 1.4 }),
      ],
      'translate(32 26) rotate(-6)'
    ),
  ].join('');
}

export const GOA_ICONS: SvgImageAsset[] = [
  { key: 'icon-bowlekanne', width: 64, height: 48, svg: kanne('bowle') },
  { key: 'icon-kanne', width: 64, height: 48, svg: kanne(null) },
  { key: 'icon-kaffee', width: 64, height: 48, svg: kanne('kaffee') },
  { key: 'icon-pizza', width: 64, height: 48, svg: pizza() },
  { key: 'icon-loch', width: 64, height: 48, svg: loch() },
  { key: 'icon-taschenattraktor', width: 64, height: 48, svg: taschenattraktor() },
  { key: 'icon-wurmloch', width: 64, height: 48, svg: wurmloch() },
  { key: 'icon-muetzekruemel', width: 64, height: 48, svg: muetzeKruemel() },
  { key: 'icon-taube', width: 64, height: 48, svg: taube() },
  { key: 'icon-stempelkarte', width: 64, height: 48, svg: stempelkarte() },
  { key: 'icon-doener', width: 64, height: 48, svg: doener() },
  { key: 'icon-pogostick', width: 64, height: 48, svg: pogostick() },
  { key: 'icon-ballon', width: 64, height: 48, svg: ballon() },
  { key: 'icon-dose', width: 64, height: 48, svg: emptyCan() },
  { key: 'icon-cent25', width: 64, height: 48, svg: cent25() },
  { key: 'icon-ouzo', width: 64, height: 48, svg: ouzo() },
  { key: 'icon-euro', width: 64, height: 48, svg: euro() },
  { key: 'icon-magicwoman', width: 64, height: 48, svg: magicWoman() },
  { key: 'icon-stuhlbein', width: 64, height: 48, svg: stuhlbein() },
  { key: 'icon-muetze', width: 64, height: 48, svg: muetze() },
];
