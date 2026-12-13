import type { SvgActorAsset } from '../../../engine/types';
import { placeholder } from './placeholder';

/** Wanda Winter, the new girl from Hamburg: standing (`wanda`) and seated at
 *  the canteen table (`wanda-sit`: idle swings her legs, talk seated). */
export const WANDA_CAST: SvgActorAsset[] = [
  placeholder('wanda', 64, 120, '#2b3a67'),
  placeholder('wanda-sit', 64, 120, '#3b4a77'),
];
