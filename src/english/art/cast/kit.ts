import type { SvgActorAsset } from '../../../engine/types';
import { placeholder } from './placeholder';

/** Kit Plum, the player: four texture sets from one drawing — plain, with the
 *  tie, with the scarf, with both (`ACTORS.player.textureSet` picks one). */
export const KIT_CAST: SvgActorAsset[] = [
  placeholder('kit', 64, 120, '#2b3a67'),
  placeholder('kit-tie', 64, 120, '#2b3a67'),
  placeholder('kit-scarf', 64, 120, '#2b3a67'),
  placeholder('kit-tie-scarf', 64, 120, '#2b3a67'),
];
