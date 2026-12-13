import type { SvgActorAsset } from '../../../engine/types';
import { INK, circle, ellipse, rect } from '../../../game/art/toon';

/**
 * A stand-in figure (a coloured blob with a head) until the real puppet is
 * drawn: feet at the bottom centre of the frame, legs that move in 'walk', a
 * mouth that opens in 'talk'. Replace every use of it.
 */
export function placeholder(key: string, w: number, h: number, color: string, extraPoses: string[] = []): SvgActorAsset {
  const poses: SvgActorAsset['poses'] = {
    idle: { frames: 1, frameRate: 1 },
    walk: { frames: 2, frameRate: 6 },
    talk: { frames: 2, frameRate: 6 },
  };
  for (const p of extraPoses) poses[p] = { frames: 1, frameRate: 1 };
  return {
    key,
    width: w,
    height: h,
    poses,
    draw: (_variant, pose, frame) => {
      const cx = w / 2;
      const head = Math.min(w, h) * 0.22;
      const leg = pose === 'walk' ? (frame ? 4 : -4) : 0;
      return (
        rect(cx - w * 0.18 + leg, h * 0.75, w * 0.12, h * 0.25 - 1, { fill: INK }) +
        rect(cx + w * 0.06 - leg, h * 0.75, w * 0.12, h * 0.25 - 1, { fill: INK }) +
        ellipse(cx, h * 0.6, w * 0.3, h * 0.2, { fill: color, stroke: INK, sw: 2 }) +
        circle(cx, h * 0.6 - h * 0.2 - head * 0.8, head, { fill: color, stroke: INK, sw: 2 }) +
        (pose === 'talk' && frame ? circle(cx, h * 0.6 - h * 0.2 - head * 0.5, head * 0.3, { fill: INK }) : '')
      );
    },
  };
}
