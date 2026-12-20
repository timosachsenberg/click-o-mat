import type { SvgActorAsset, SvgImageAsset } from '../../engine/types';
import { KIT_CAST } from './cast/kit';
import { PEANUT_CAST, PEANUT_RIDER_CAST } from './cast/peanut';
import { MOUSE_ACTOR, SEVEN_CAST } from './cast/mouse';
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

/** Chapter 4's party sets: Peanut with Grandpa riding (`peanut-rider`, with the
 *  capsule `peanut-rider-cap`) and Number Seven (`seven`, `seven-big`). They go
 *  into the assets of the chapter-4 rooms (behind `c4Started`), not into
 *  `EN_CAST`: rasterized at boot they made the title screen wait 9 s instead of
 *  3.6 s and a test tab take 0.7-1.1 GB more memory. */
export const C4_PARTY_CAST: SvgActorAsset[] = [...PEANUT_RIDER_CAST, ...SEVEN_CAST];

/** Their portraits (`<set>-front-idle-0`, the frame the party strip shows),
 *  rasterized at boot so the strip has them in every room, even before a
 *  room's assets are in. A room that loads the whole set keeps these: the
 *  engine skips textures that exist, and the markup is the same.
 *
 *  So for these four sets `textures.exists('<set>-front-idle-0')` (the
 *  `loaded()` guard of `actors.ts`) is true in every room, loaded or not: a
 *  getter that switches an actor to one of them must test `setReady()`. */
export const C4_PORTRAITS: SvgImageAsset[] = C4_PARTY_CAST.map((a) => ({
  key: `${a.key}-front-idle-0`,
  width: a.width,
  height: a.height,
  svg: a.draw('front', 'idle', 0),
}));

/** Whether a texture set is loaded as a whole: the engine registers a set's
 *  animations only once all its frames are in, so its idle animation stands
 *  for the set. The guard for every getter that switches an actor to a
 *  chapter-4 set (`setReady(engine.roomScene, 'peanut-rider')`); an actor on
 *  a set without animations shows Phaser's missing-texture box as soon as it
 *  walks or plays a pose. */
export function setReady(scene: { anims: { exists(key: string): boolean } } | null | undefined, set: string): boolean {
  return !!scene?.anims.exists(`${set}-idle-front`);
}
