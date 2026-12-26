import type { SvgActorAsset, SvgImageAsset } from '../../engine/types';
import { KIT_CAST } from './cast/kit';
import { PEANUT_BIG, PEANUT_CAST, PEANUT_RIDER_CAST } from './cast/peanut';
import { MOUSE_ACTOR, SEVEN_BIG_ACTOR, SEVEN_CAST } from './cast/mouse';
import { GRANDMA_CAST } from './cast/grandma';
import { DAD_DAY_ACTOR } from './cast/dad';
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

/** A head for the party's portrait strip: `view` is the part (x y w h) of the
 *  figure's front idle frame that it shows. */
const head = (key: string, figure: SvgActorAsset, view: string): SvgImageAsset => ({
  key,
  width: 84,
  height: 84,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="84" height="84" viewBox="${view}">${figure.draw('front', 'idle', 0)}</svg>`,
});

/** The party's portraits (`ActorDef.portrait`), at boot, so the strip has them
 *  in every room: the whole figures were too small to tell apart in its 46 px
 *  boxes. Kit as chapter 4 shows her, with tie and scarf; the animals from
 *  their biggest drawings. */
export const C4_PORTRAITS: SvgImageAsset[] = [
  head('portrait-kit', KIT_CAST.find((a) => a.key === 'kit-tie-scarf')!, '13 42 59 59'),
  head('portrait-peanut', PEANUT_BIG, '57 48 94 94'),
  head('portrait-seven', SEVEN_BIG_ACTOR, '57 20 58 58'),
  // Chapter 5's: Mrs Twigg and Dad, dressed for the class trip.
  head('portrait-twigg', TWIGG_ACTOR, '20 10 56 56'),
  head('portrait-dad', DAD_DAY_ACTOR, '24 31 52 52'),
];

/** Whether a texture set is loaded as a whole: the engine registers a set's
 *  animations only once all its frames are in, so its idle animation stands
 *  for the set. The guard for every getter that switches an actor to a
 *  chapter-4 set (`setReady(engine.roomScene, 'peanut-rider')`); an actor on
 *  a set without animations shows Phaser's missing-texture box as soon as it
 *  walks or plays a pose. */
export function setReady(scene: { anims: { exists(key: string): boolean } } | null | undefined, set: string): boolean {
  return !!scene?.anims.exists(`${set}-idle-front`);
}
