import type { SvgActorAsset, SvgImageAsset } from '../../engine/types';
import { INK } from '../../game/art/toon';
import { DAD_DAY_ACTOR } from './cast/dad';
import { KIT_CAST } from './cast/kit';
import { SEVEN_BIG_ACTOR } from './cast/mouse';
import { PEANUT_BIG } from './cast/peanut';
import { TWIGG_C5_CAST } from './cast/twigg';

/*
 * Chapter 5: whose mind is in whose body. A small bubble with the head of the
 * one inside, over the swapped figure (`ActorDef.badge`, 30 px high) and in
 * the corner of its portrait. A thick gold rim between two ink lines sets it
 * off from any background; each head is cropped close on its own tint, so the
 * five are told apart by colour alone: Kit sky blue, Peanut pink, Mrs Twigg
 * lilac, Dad light green, Number Seven cream.
 */

const SIZE = 84;
const R = 41;
const RIM = 6.4;

/** `view`: the square part (x y w h) of the figure's front idle frame that
 *  fills the bubble. */
const badge = (key: string, figure: SvgActorAsset, view: string, tint: string): SvgImageAsset => {
  const c = SIZE / 2;
  const inner = R - RIM - 1;
  const ring = (r: number, col: string, w: number) => `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
  return {
    key,
    width: SIZE,
    height: SIZE,
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">` +
      `<defs><clipPath id="bubble"><circle cx="${c}" cy="${c}" r="${inner}"/></clipPath></defs>` +
      `<circle cx="${c}" cy="${c}" r="${inner}" fill="${tint}"/>` +
      `<g clip-path="url(#bubble)"><svg x="${c - inner}" y="${c - inner}" width="${inner * 2}" height="${inner * 2}" viewBox="${view}">${figure.draw('front', 'idle', 0)}</svg></g>` +
      ring(R - 1.2, INK, 2.4) +
      ring(R - 1.2 - RIM / 2, '#f2b632', RIM - 1) +
      `<path d="M${c - 25} ${c - 27}A37 37 0 0 1 ${c + 6} ${c - 36.4}" fill="none" stroke="#ffe9a0" stroke-width="2.2" stroke-linecap="round"/>` +
      ring(inner, INK, 2.2) +
      `</svg>`,
  };
};

/** `badge-kit`, `badge-peanut`, `badge-twigg`, `badge-dad`, `badge-seven`
 *  (84×84, transparent outside the bubble). For `GameContent.assets.svgImages`
 *  or the canal's. */
export const C5_BADGES: SvgImageAsset[] = [
  badge('badge-kit', KIT_CAST.find((a) => a.key === 'kit-tie-scarf')!, '14 43 56 56', '#9fd8f2'),
  badge('badge-peanut', PEANUT_BIG, '61 53 86 86', '#ffc6d3'),
  badge('badge-twigg', TWIGG_C5_CAST[0], '24 14 48 48', '#d9c6f0'),
  badge('badge-dad', DAD_DAY_ACTOR, '26 33 48 48', '#c9e8a4'),
  badge('badge-seven', SEVEN_BIG_ACTOR, '59 21 54 54', '#fff0c2'),
];
