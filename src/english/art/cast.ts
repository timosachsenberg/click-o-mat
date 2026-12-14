import type { SvgActorAsset } from '../../engine/types';
import { KIT_CAST } from './cast/kit';
import { PEANUT_CAST } from './cast/peanut';
import { MOUSE_ACTOR } from './cast/mouse';
import { GRANDMA_CAST } from './cast/grandma';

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

/** The art of everybody seen in more than one room, loaded at boot. The
 *  people of one room only (Mr Bellows, Mrs Dollop, Wanda, Mrs Twigg, Peanut
 *  as big as a cat) are in that room's `assets.svgActors`: rasterizing them
 *  all at boot kept the title screen waiting for seconds. */
export const EN_CAST: SvgActorAsset[] = [...KIT_CAST, ...PEANUT_CAST, MOUSE_ACTOR, ...GRANDMA_CAST, VOICE_ACTOR];
