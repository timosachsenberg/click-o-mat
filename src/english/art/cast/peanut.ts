import type { SvgActorAsset } from '../../../engine/types';
import { placeholder } from './placeholder';

/** Peanut the baby elephant: tiny (`peanut`), riding on Kit's hair
 *  (`peanutonkit`: a frame as tall as Kit, Peanut at the very top) and as big
 *  as a cat (`peanutcat`). */
export const PEANUT_CAST: SvgActorAsset[] = [
  placeholder('peanut', 40, 34, '#9aa3ad', ['sniff', 'sneeze', 'dusty', 'coin', 'toot']),
  placeholder('peanutonkit', 64, 120, 'rgba(0,0,0,0)', ['sniff', 'toot']),
  placeholder('peanutcat', 96, 80, '#9aa3ad', ['toot', 'drink']),
];
