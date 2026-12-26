import type { SvgImageAsset } from '../../engine/types';
import { circle, ellipse, group, INK, inked, path, text } from '../../game/art/toon';

/**
 * The inventory icons of chapter 5's items (chapter5-spec.md §3), 64×48 like
 * all icons: dark outline, a light highlight, the soft shadow at y 42.
 * Registered in `index.ts` (`C5_ICONS`, re-exported by `c5.ts`).
 */

const shadow = (cx: number, rx: number) => ellipse(cx, 42, rx, 3.2, { fill: '#000000', opacity: 0.28 });

const duster = () =>
  shadow(32, 22) +
  path('M10 40L34 22', { stroke: INK, sw: 7 }) +
  path('M10 40L34 22', { stroke: '#a8693a', sw: 3.5 }) +
  inked('M30 26Q26 16 34 15Q32 6 42 9Q46 2 51 9Q60 8 57 17Q62 24 53 25Q52 33 44 29Q37 34 30 26Z', '#f08ab8', 2.5) +
  path('M38 22L48 13M42 25L53 18', { stroke: '#ffd2e4', sw: 2 });

const ticket = () =>
  shadow(32, 20) +
  group(
    inked('M10 14H54V20A4 4 0 0 0 54 28V36H10V28A4 4 0 0 0 10 20Z', '#ffe9a8', 2.5) +
      path('M42 16V34', { stroke: '#b98a3a', sw: 2, extra: 'stroke-dasharray="3 3"' }) +
      text(26, 23, 'BIG', { size: 9, fill: '#8a3a2a' }) +
      text(26, 33, 'BEN', { size: 9, fill: '#8a3a2a' }),
    'rotate(-8 32 25)'
  );

const stick = path('M10 38L54 10', { stroke: INK, sw: 6.5 }) + path('M10 38L54 10', { stroke: '#c98a4a', sw: 3.2 }) + circle(54, 10, 3.6, { fill: '#e8433a', stroke: INK, sw: 2 });
const cheese = (at: string) =>
  group(
    inked('M2 18L20 4Q27 7 27 18Z', '#ffd23c', 2.4) + inked('M2 18H27V27H2Z', '#f5b82a', 2.4) + circle(10, 22.5, 2.2, { fill: '#c98a1a' }) + circle(20, 21.5, 1.7, { fill: '#c98a1a' }) + circle(19, 12, 1.8, { fill: '#d99a1e' }),
    at
  );

const capsule = () =>
  shadow(32, 17) +
  group(
    inked('M18 15H46A10 10 0 0 1 46 35H18A10 10 0 0 1 18 15Z', '#b9a4e8', 2.6) +
      path('M32 15.5H46A9.5 9.5 0 0 1 46 34.5H32Z', { fill: '#f4ecff' }) +
      path('M32 15V35', { stroke: INK, sw: 2 }) +
      path('M16 20Q18 18.5 26 18.5', { stroke: '#ffffff', sw: 2.4, opacity: 0.8 }),
    'rotate(-12 32 25)'
  );

const can = () =>
  shadow(31, 19) +
  path('M42 20Q56 12 53 32', { stroke: INK, sw: 6 }) +
  path('M42 20Q56 12 53 32', { stroke: '#6db56a', sw: 2.6 }) +
  inked('M20 26L8 15L5 18L19 35Z', '#5aa257', 2.4) +
  inked('M19 17H44L46 39H18Z', '#7cc878', 2.6) +
  inked('M2 14L10 10L11 17L5 21Z', '#a8dca4', 2.2) +
  path('M6 26Q3 31 6 32Q9 31 6 26Z', { fill: '#6ec6f0', stroke: INK, sw: 1.6 });

const scarf = () =>
  shadow(32, 20) +
  inked('M12 16Q32 6 52 16Q54 26 42 27Q32 22 22 27Q10 26 12 16Z', '#d8433f', 2.6) +
  inked('M36 24L48 26L45 41L33 39Z', '#d8433f', 2.6) +
  path('M20 13L18 25M32 11V23M44 13L46 25M35.5 29L47 31M34.5 34L46 36', { stroke: '#ffd23c', sw: 3 });

export const C5_ICONS: SvgImageAsset[] = (
  [
    ['duster', duster()],
    ['ticket', ticket()],
    ['pointer5', shadow(32, 20) + stick],
    ['cheese5', shadow(32, 15) + cheese('translate(15 11) scale(1.15)')],
    ['cheesepointer', shadow(32, 20) + stick + cheese('translate(34 1) scale(.9)')],
    ['capsule5', capsule()],
    ['can5', can()],
    ['scarf5', scarf()],
  ] as const
).map(([id, svg]) => ({ key: `icon-${id}`, width: 64, height: 48, svg }));
