import type { SvgActorAsset } from '../../engine/types';
import { KIT_CAST } from './cast/kit';
import { PEANUT_CAST } from './cast/peanut';
import { MOUSE_ACTOR } from './cast/mouse';
import { GRANDMA_CAST } from './cast/grandma';
import { BELLOWS_ACTOR } from './cast/bellows';
import { DOLLOP_CAST } from './cast/dollop';
import { WANDA_CAST } from './cast/wanda';
import { TWIGG_ACTOR } from './cast/twigg';

/** The blank texture set of the bodiless voices (see `actors.ts`). */
export const VOICE_ACTOR: SvgActorAsset = {
  key: 'voice',
  width: 64,
  height: 120,
  poses: {
    idle: { frames: 1, frameRate: 1 },
    walk: { frames: 1, frameRate: 1 },
    talk: { frames: 1, frameRate: 1 },
  },
  draw: () => '',
};

/** Everybody's art, loaded at boot (people travel between rooms). */
export const EN_CAST: SvgActorAsset[] = [
  ...KIT_CAST,
  ...PEANUT_CAST,
  MOUSE_ACTOR,
  ...GRANDMA_CAST,
  BELLOWS_ACTOR,
  ...DOLLOP_CAST,
  ...WANDA_CAST,
  TWIGG_ACTOR,
  VOICE_ACTOR,
];
