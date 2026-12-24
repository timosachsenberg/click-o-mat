import type { ActorPose, ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, circle, ellipse, group, path, poly, rect, rng, type Pt } from '../../../game/art/toon';
import { OUT, limb, mix, step } from '../../../game/art/characters';

/**
 * Kit Plum, 11 — the player. A kid on her own rig (the demo's puppet rig
 * scaled to a child: shorter limbs, a bigger round head), drawn in the
 * house style: fat inked strokes, cel shading, light from the upper left.
 * Her silhouette is the hair: a huge scalloped cloud of orange curls, wider
 * than her shoulders. Navy blazer one size too big (the sleeves swallow half
 * her hands), grey pleated skirt, one red and one yellow knee sock, big red
 * trainers. Tie and scarf (red and yellow, diagonal stripes) are options of
 * the one drawing, so the four texture sets always match.
 *
 * The frame is 84×150: the feet stand at the bottom centre, and the top
 * ~40 px above the hair are empty — room for Peanut riding on her curls
 * (`peanutonkit` uses the same frame; `KIT_HAIR_TOP` says where he sits,
 * `KIT_HAIR` gives the colours of the curls he sits in) —
 * so the player's ActorDef has `headroom` for the speech.
 *
 * Every frame is its own SVG document here (Kit is never drawn into room
 * art), so the fixed ids of the stripe pattern and the clip paths are fine.
 */

export const KIT_W = 84;
export const KIT_H = 150;
/** Kit's ActorDef.baseScale — and `peanutonkit`'s, which must match it (its
 *  tiny Peanut is drawn 1/KIT_BASE_SCALE as big): actors.ts reads it here. */
export const KIT_BASE_SCALE = 0.86;
const CX = KIT_W / 2;
const GY = KIT_H - 3; // the soles
const ANK = GY - 5;
const THIGH = 12.5;
const SHIN = 12.5;
const UARM = 11;
const FARM = 10.5;

const C = {
  skin: '#f6cba2',
  skinShade: '#d99a72',
  hair: '#f08a2c',
  hairShade: '#c45f14',
  hairLight: '#ffb565',
  hairDark: '#9a440c',
  blazer: '#2b3a67',
  blazerShade: '#1c2748',
  blazerLight: '#3e5089',
  shirt: '#f7f4ec',
  shirtShade: '#d5d0c4',
  skirt: '#8a8f98',
  skirtShade: '#686d77',
  red: '#d8352a',
  redShade: '#a5231b',
  yellow: '#f6c632',
  yellowShade: '#cf9a1c',
  gold: '#e8b93c',
  freckle: '#c26a36',
  cheek: '#ef7676',
  mouth: '#6a1e2a',
  tongue: '#e8687e',
  iris: '#4a2a18',
};

export interface KitOpts {
  tie: boolean;
  scarf: boolean;
}

type KitMouth = 'grin' | 'ee' | 'a' | 'o';
/** The rig's poses: the engine's three, `reach`, `crouch` and `elephant`. */
type KitPose = ActorPose | 'reach' | 'crouch' | 'elephant';

/** An arm: shoulder, elbow, and the sleeve's end (`hand`). Raised high
 *  (`reach`), the big sleeve slides back down the arm: `wrist` is then the
 *  end of the bare forearm beyond the shirt cuff, and `grip` the hand. */
interface KitArm {
  shoulder: Pt;
  elbow: Pt;
  hand: Pt;
  wrist?: Pt;
  grip?: 'open' | 'fist';
}

interface KitRig {
  hipY: number;
  /** [far, near] in the side view, [left, right] (screen) from the front. */
  /** `crouch`: `kneel` — the knee on the floor (from the front its shoe is
   *  hidden behind it); `over` — the knee up in front of the skirt (drawn
   *  after it, from halfway down the thigh). */
  legs: Array<{ hip: Pt; knee: Pt; ankle: Pt; footRot: number; lift: number; kneel?: boolean; over?: boolean }>;
  arms: KitArm[];
  headDy: number;
  /** Side view: the head this far forward (reaching, she cranes her neck). */
  headDx?: number;
  tilt: number;
  breath: number;
  mouth: KitMouth;
  blink: boolean;
  /** Pupils sideways, -1..1. */
  look: number;
  /** Pupils (and brows) up, 0..1: looking up at what she reaches for. */
  lookUp: number;
  /** On tiptoe: the heels this many px off the floor. */
  tiptoe: number;
  /** The hair cloud lags the head on every bounce. */
  hairDy: number;
  /** Skirt hem and scarf ends swing, -1..1. */
  sway: number;
  /** `elephant`: the raised arm is a trunk in front of her face, and her eyes
   *  are bigger than ever. */
  trunk?: boolean;
}

export const KIT_POSES = {
  idle: { frames: 8, frameRate: 4 }, // breathing, a glance (3–4), a blink (6)
  walk: { frames: 8, frameRate: 13 }, // quick and bouncy
  talk: { frames: 4, frameRate: 8 },
  // On tiptoe, her right arm stretched up above her curls: the hand open
  // (0), then closed, holding on (1); nothing else changes, so a held loop
  // (F3) only opens and closes the hand. 6 fps: `animate(..., 300)` shows
  // open, then closed. Always played with a duration but for F3.
  reach: { frames: 2, frameRate: 6 },
  // Chapter 4: down on one knee (her left), her right arm reaching to the
  // floor beside her foot: the hand open (0), then closed on what it picks
  // up (1).
  crouch: { frames: 2, frameRate: 6 },
};

/** Kit on the phone (Grandpa's call in the finale): listening (`phone`:
 *  the idle frames 0, 2, 4 and 6 — breathing and a blink) and talking
 *  (`phonetalk`: the talk frames), the phone at her ear. Only the classroom
 *  needs them, so they come with it (`KIT_PHONE_CAST`), not at boot. */
const KIT_PHONE_POSES = {
  phone: { frames: 4, frameRate: 2 },
  phonetalk: { frames: 4, frameRate: 8 },
};

const TAU = Math.PI * 2;
const BREATH = [0, 0, 1, 1, 1, 1, 0, 0];
const TALK_MOUTH: KitMouth[] = ['a', 'ee', 'o', 'grin'];

// ---- rigs -----------------------------------------------------------------------------

/** Turn a lifted shoe no further than keeps its sole above the floor (the
 *  sole's corners in shoeSide's units, ankle at 0 0, the floor 5 below). */
function fitShoe(rot: number, lift: number): number {
  let a = rot;
  for (let i = 0; i < 12; i++) {
    if ([[-6.2, 5], [12.8, 5], [12.6, 1]].every(([x, y]) => x * Math.sin(a) + y * Math.cos(a) <= 5 + lift + 0.3)) return a;
    a *= 0.8;
  }
  return 0;
}

function sideRig(pose: KitPose, f: number): KitRig {
  if (pose === 'reach') return reachSideRig(f);
  if (pose === 'crouch') return crouchSideRig(f);
  if (pose === 'elephant') return elephantRig('side', f);
  const walking = pose === 'walk';
  const ph = (f / 8) * TAU;
  const leg = (p: number) => (walking ? { th: 0.56 * Math.sin(p), k: 1.0 * Math.max(0, Math.cos(p)) ** 1.3 } : { th: 0.03, k: 0.04 });
  const far = leg(ph + Math.PI);
  const near = leg(ph);
  const rel = (l: { th: number; k: number }): Pt => step(step([0, 0], THIGH, l.th), SHIN, l.th - l.k);
  // The lowest foot stands on the ground: that alone makes the bounce.
  const hipY = ANK - Math.max(rel(far)[1], rel(near)[1]);
  const legs = [far, near].map((l, i) => {
    const hip: Pt = [CX + (i === 0 ? -1.5 : 1), hipY];
    const knee = step(hip, THIGH, l.th);
    const ankle = step(knee, SHIN, l.th - l.k);
    const lift = ANK - ankle[1];
    const footRot = lift > 0.6 ? fitShoe(Math.max(-0.5, Math.min(0.75, -(l.th - l.k) * 0.95)), lift) : 0;
    return { hip, knee, ankle, footRot, lift };
  });
  const breath = pose === 'idle' ? BREATH[f] : 0;
  const sy = hipY - 24 - breath * 0.7;
  const arm = (sh: Pt, a: number, b: number) => {
    const elbow = step(sh, UARM, a);
    return { shoulder: sh, elbow, hand: step(elbow, FARM, a + b) };
  };
  let arms;
  if (walking) {
    // Pumping from the elbows, as kids do: the upper arm stays at her side,
    // which leaves the tie in view.
    const s = Math.sin(ph);
    arms = [arm([CX - 1, sy + 1.5], 0.42 * s, 0.28 + 0.62 * Math.max(0, s)), arm([CX + 1, sy + 1.5], -0.42 * s, 0.28 + 0.62 * Math.max(0, -s))];
  } else if (pose === 'talk') {
    // She talks with the far (upstage) hand: it comes up in front of her,
    // palm out, bobbing with the words, and covers neither her face nor the
    // tie; the near arm hangs relaxed.
    arms = [arm([CX - 1, sy + 1.5], 0.62 + (f % 2) * 0.1, 1.75 - (f % 2) * 0.12), arm([CX + 1, sy + 1.5], 0.08, 0.3)];
  } else {
    arms = [arm([CX - 1, sy + 1.5], 0.06, 0.2), arm([CX + 1, sy + 1.5], 0.03, 0.22 + breath * 0.05)];
  }
  return {
    hipY,
    legs,
    arms,
    headDy: pose === 'talk' ? -(f % 2) : -breath * 0.6,
    tilt: pose === 'talk' ? [3, -1, 4, 0][f] : walking ? -2 : 0,
    breath,
    mouth: pose === 'talk' ? TALK_MOUTH[f] : 'grin',
    blink: pose === 'idle' && f === 6,
    look: 0,
    lookUp: 0,
    tiptoe: 0,
    hairDy: walking ? 1.1 * Math.sin(ph * 2 - 1.1) : pose === 'talk' ? (f % 2) * 0.5 : breath * 0.3,
    sway: walking ? Math.sin(ph) : 0,
  };
}

function frontRig(pose: KitPose, f: number, back = false): KitRig {
  if (pose === 'reach') return reachFrontRig(f, back);
  if (pose === 'crouch') return crouchFrontRig(f, back);
  if (pose === 'elephant') return elephantRig(back ? 'back' : 'front', f);
  const walking = pose === 'walk';
  const ph = (f / 8) * TAU;
  const hipY = ANK - THIGH - SHIN + 0.6 - (walking ? 2.4 * Math.abs(Math.sin(ph)) : 0);
  const legs = [-1, 1].map((side) => {
    const lift = walking ? 6.5 * Math.max(0, Math.sin(ph + (side < 0 ? 0 : Math.PI))) : 0;
    const hip: Pt = [CX + side * 4.5, hipY];
    const ankle: Pt = [CX + side * 5.2, ANK - lift];
    const knee: Pt = [(hip[0] + ankle[0]) / 2 + side * (0.4 + lift * 0.3), (hip[1] + ankle[1]) / 2 - lift * 0.15];
    return { hip, knee, ankle, footRot: 0, lift };
  });
  const breath = pose === 'idle' ? BREATH[f] : 0;
  const sy = hipY - 24 - breath * 0.7;
  const arms = [-1, 1].map((side) => {
    const shoulder: Pt = [CX + side * 12.2, sy + 2];
    if (pose === 'talk' && side > 0) {
      const elbow: Pt = [shoulder[0] + 6, shoulder[1] + 8.5];
      return { shoulder, elbow, hand: [shoulder[0] + 8.5 - (f % 2), shoulder[1] - 1.5 + (f % 2) * 2] as Pt };
    }
    const sw = walking ? Math.sin(ph + (side < 0 ? Math.PI : 0)) : 0;
    const elbow: Pt = [shoulder[0] + side * 2.6, shoulder[1] + 10.5 - Math.max(0, sw) * 2];
    const hand: Pt = [elbow[0] + side * 0.4 - side * Math.max(0, sw) * 3, elbow[1] + 9.8 - sw * 4];
    return { shoulder, elbow, hand };
  });
  return {
    hipY,
    legs,
    arms,
    headDy: pose === 'talk' ? -(f % 2) : -breath * 0.6,
    tilt: pose === 'talk' ? [3, -1, 2, 0][f] : walking ? Math.sin(ph) * 2.5 : 0,
    breath,
    mouth: pose === 'talk' ? TALK_MOUTH[f] : 'grin',
    blink: pose === 'idle' && f === 6,
    look: pose === 'idle' ? [0, 0, 0, -1, -1, 0, 0, 0][f] : 0,
    lookUp: 0,
    tiptoe: 0,
    hairDy: walking ? 1.2 * Math.sin(ph * 2 - 1.2) : pose === 'talk' ? (f % 2) * 0.5 : breath * 0.3,
    sway: walking ? Math.sin(ph) : 0,
  };
}

// ---- reach: on tiptoe, her right arm up ---------------------------------------------------

/** Heels off the floor on tiptoe (px). */
const TIPTOE = 3.4;
/** Raised high, the too-big sleeve slides back: the blazer's forearm is
 *  this much shorter, and shirt cuff and bare forearm show beyond it — a
 *  cartoon stretch, long enough to put the hand above her curls. */
const REACH_SLEEVE = 8.6;
const REACH_WRIST = 27;

/** The arm from the shoulder at angles from straight down (`step`): upper
 *  arm `a`, forearm `b`; the sleeve ends REACH_SLEEVE along the forearm, the
 *  bare forearm goes on REACH_WRIST beyond it. */
function raisedArm(shoulder: Pt, a: number, b: number, grip: 'open' | 'fist'): KitArm {
  const elbow = step(shoulder, UARM, a);
  const hand = step(elbow, REACH_SLEEVE, b);
  return { shoulder, elbow, hand, wrist: step(hand, REACH_WRIST, b), grip };
}

/** The other arm, hanging at her side, a little out for balance. */
function balanceArm(shoulder: Pt, side: number): KitArm {
  const elbow: Pt = [shoulder[0] + side * 3, shoulder[1] + 10.4];
  return { shoulder, elbow, hand: [elbow[0] + side * 1.4, elbow[1] + 9.7] };
}

/** From the front (and back): stretched up on tiptoe, looking up, her right
 *  arm (screen left from the front, screen right from behind) up past her
 *  curls — the elbow out to clear her face, the forearm straight up, the
 *  hand open, then closed on what it reaches. The left arm hangs. */
function reachFrontRig(f: number, back: boolean): KitRig {
  const hipY = ANK - TIPTOE - THIGH - SHIN + 0.3;
  const legs = [-1, 1].map((side) => {
    const hip: Pt = [CX + side * 4.3, hipY];
    const ankle: Pt = [CX + side * 4.7, ANK - TIPTOE];
    const knee: Pt = [(hip[0] + ankle[0]) / 2 + side * 0.2, (hip[1] + ankle[1]) / 2];
    return { hip, knee, ankle, footRot: 0, lift: 0 };
  });
  const sy = hipY - 24;
  const up = back ? 1 : -1; // the raised arm's screen side
  const grip = f ? 'fist' : 'open';
  const arms = [-1, 1].map((side) =>
    side === up
      ? // The shoulder hunched up towards the ear.
        raisedArm([CX + side * 11.8, sy - 2.6], Math.PI - side * 0.5, Math.PI - side * 0.1, grip)
      : balanceArm([CX + side * 12.2, sy + 2], side)
  );
  return { hipY, legs, arms, headDy: 0.6, tilt: -up * 2, breath: 0, mouth: 'o', blink: false, look: 0, lookUp: 1, tiptoe: TIPTOE, hairDy: 0, sway: 0 };
}

/** In profile: on tiptoe, craning her neck and looking up; the near arm
 *  straight up past her ear (behind her eye) and a little forward, the hand
 *  above her curls; the far arm hangs behind her. */
function reachSideRig(f: number): KitRig {
  const lift = TIPTOE;
  const hipY = ANK - lift - THIGH - SHIN + 0.4;
  // The toe stays on the floor: turn the shoe until its tip (12.6, 5) touches it.
  const R = Math.hypot(12.6, 5);
  const toe = Math.asin(Math.min(1, (5 + lift) / R)) - Math.atan2(5, 12.6);
  const legs = [-1.5, 1].map((dx) => {
    const hip: Pt = [CX + dx, hipY];
    const ankle: Pt = [CX + dx + 0.6, ANK - lift];
    const knee: Pt = [(hip[0] + ankle[0]) / 2 + 0.5, (hip[1] + ankle[1]) / 2];
    return { hip, knee, ankle, footRot: toe, lift };
  });
  const sy = hipY - 24;
  const grip = f ? 'fist' : 'open';
  const far: Pt = [CX - 1, sy + 1.5];
  const farElbow = step(far, UARM, 0.08);
  const arms: KitArm[] = [
    { shoulder: far, elbow: farElbow, hand: step(farElbow, FARM, 0.22) },
    raisedArm([CX + 1, sy - 2.6], Math.PI - 0.06, Math.PI - 0.16, grip),
  ];
  return { hipY, legs, arms, headDy: 0.6, headDx: 2, tilt: -8, breath: 0, mouth: 'o', blink: false, look: 0, lookUp: 1, tiptoe: lift, hairDy: 0, sway: 0 };
}

// ---- crouch: down on one knee, her right hand to the floor --------------------------------

/** Kneeling: the hips this far above the soles' line. */
const KNEEL_HIP = GY - 15.4;

/** The arm reaching down to the floor: the big sleeve slides back a little,
 *  so the wrist and the whole hand show (open, then closed). */
function floorArm(shoulder: Pt, a: number, b: number, grip: 'open' | 'fist'): KitArm {
  const elbow = step(shoulder, UARM, a);
  const hand = step(elbow, 8.6, b);
  return { shoulder, elbow, hand, wrist: step(hand, 7, b), grip };
}

/** From the front (and back): down on her left knee, the right foot planted
 *  with its knee up, the right hand reaching to the floor outside that foot
 *  (screen left from the front, screen right from behind), the left hand on
 *  her left thigh; she looks down at what she picks up. */
function crouchFrontRig(f: number, back: boolean): KitRig {
  const hipY = KNEEL_HIP;
  const r = back ? 1 : -1; // her right side on the screen
  const legs = [-1, 1].map((side) => {
    const hip: Pt = [CX + side * 4.5, hipY];
    if (side === r) {
      // The planted foot out to the side: the thigh up and out to the
      // raised knee, the shin straight down to the flat foot.
      const ankle: Pt = [CX + side * 11, ANK];
      return { hip, knee: [CX + side * 11.8, ANK - SHIN - 1.2] as Pt, ankle, footRot: 0, lift: 0, over: true };
    }
    // The knee on the floor under her hip, the shin going away from us
    // behind it.
    return { hip, knee: [CX + side * 4.2, GY - 4.4] as Pt, ankle: [CX + side * 4.4, GY - 3.4] as Pt, footRot: 0, lift: 0, kneel: true };
  });
  const sy = hipY - 24;
  const grip = f ? 'fist' : 'open';
  const arms = [-1, 1].map((side) =>
    side === r
      ? floorArm([CX + side * 12.2, sy + 2], side * 0.3, side * 0.12, grip)
      : { shoulder: [CX + side * 12.2, sy + 2] as Pt, elbow: [CX + side * 15.6, sy + 11.4] as Pt, hand: [CX + side * 11.6, sy + 19.6] as Pt }
  );
  return { hipY, legs, arms, headDy: 1.4, tilt: r * 7, breath: 0, mouth: f ? 'grin' : 'o', blink: false, look: r * 0.6, lookUp: -0.7, tiptoe: 0, hairDy: 0.4, sway: 0 };
}

/** In profile (facing right, her right side towards us): the far (left)
 *  knee on the floor, its toes tucked under; the near foot planted forward
 *  with the knee up; the near hand reaching down to the floor in front of
 *  her; the head bent to look at it. */
function crouchSideRig(f: number): KitRig {
  const hipY = KNEEL_HIP;
  const legs = [
    // Far: knee down, the shin back along the floor, the shoe lying on its
    // top behind her, the sole up.
    { hip: [CX - 1.5, hipY] as Pt, knee: [CX + 1, GY - 4.4] as Pt, ankle: [CX - 10.4, GY - 5.6] as Pt, footRot: Math.PI, lift: 0 },
    // Near: the foot planted forward, the knee up in front of the skirt.
    { hip: [CX + 1, hipY] as Pt, knee: [CX + 11.6, ANK - SHIN] as Pt, ankle: [CX + 12.2, ANK] as Pt, footRot: 0, lift: 0, over: true },
  ];
  const sy = hipY - 24;
  const grip = f ? 'fist' : 'open';
  const far: Pt = [CX - 1, sy + 1.5];
  const farElbow = step(far, UARM, -0.1);
  const arms: KitArm[] = [{ shoulder: far, elbow: farElbow, hand: step(farElbow, FARM, 0.3) }, floorArm([CX + 1, sy + 1.5], 0.45, 0.55, grip)];
  return { hipY, legs, arms, headDy: 1.6, headDx: 2.4, tilt: 10, breath: 0, mouth: f ? 'grin' : 'o', blink: false, look: 0.4, lookUp: -0.8, tiptoe: 0, hairDy: 0.4, sway: 0 };
}

/** Where something held up in `reach` sits (the top of the closed hand,
 *  frame 1): px from her feet (the frame's bottom centre) at scale 1, per
 *  variant — the raised hand: screen left from the front, screen right from
 *  behind, in profile the near one. Multiply by the sprite's scale, and
 *  mirror x when she faces left (e.g. Number Seven on her hand in F3). */
export const KIT_REACH_HAND: Record<ActorVariant, Pt> = (() => {
  const top = (a: KitArm): Pt => {
    const w = a.wrist ?? a.hand;
    const l = Math.hypot(w[0] - a.hand[0], w[1] - a.hand[1]) || 1;
    const k = 2.6 + 4.6;
    return [Math.round((w[0] + ((w[0] - a.hand[0]) / l) * k - KIT_W / 2) * 10) / 10, Math.round((w[1] + ((w[1] - a.hand[1]) / l) * k - KIT_H) * 10) / 10];
  };
  const raised = (r: KitRig) => r.arms.find((a) => a.wrist)!;
  return { front: top(raised(reachFrontRig(1, false))), back: top(raised(reachFrontRig(1, true))), side: top(raised(reachSideRig(1))) };
})();

// ---- elephant: Peanut's mind in her (chapter 5) -------------------------------------------

/** Her idle, but one arm is a trunk: the elbow at her nose, the forearm
 *  swinging up and out (4 frames: up, higher, up, low). Her left arm (screen
 *  right) from the front, the near one in profile; from behind it is mostly
 *  hidden by her curls. */
function elephantRig(view: ActorVariant, f: number): KitRig {
  const r = view === 'side' ? sideRig('idle', [0, 2, 4, 7][f]) : frontRig('idle', [0, 2, 5, 7][f], view === 'back');
  const T = r.hipY - 24 - r.breath * 0.7;
  const up = [0.5, 1, 0.6, 0][f];
  const a = view === 'side' ? 0.15 + up * 0.65 : 0.12 + up * 0.5; // above the horizontal
  const sg = view === 'back' ? -1 : 1;
  const shoulder: Pt = view === 'side' ? [CX + 1, T + 1] : [CX + sg * 12, T + 1];
  const elbow: Pt = view === 'side' ? [CX + 14, T - 9 - up] : [CX + sg * 3.4, T - 9.4 - up];
  const on = (p: Pt, len: number, ang: number): Pt => [p[0] + sg * Math.cos(ang) * len, p[1] - Math.sin(ang) * len];
  const hand = on(elbow, view === 'side' ? 13 : 15, a);
  const trunk: KitArm = { shoulder, elbow, hand };
  r.arms[view === 'back' ? 0 : 1] = trunk;
  return { ...r, trunk: true, blink: false, look: 0, lookUp: 0.5, mouth: 'grin', tilt: view === 'back' ? 0 : view === 'side' ? -3 - up * 4 : -2 - up * 4, headDy: r.headDy - up };
}

// ---- the hair cloud ---------------------------------------------------------------------

interface Cloud {
  d: string;
  /** Bump tips (outward), for the curl echoes inside. */
  tips: Array<{ a: Pt; c: Pt; b: Pt }>;
  top: number;
}

/** A scalloped cloud: `n` round curls around an ellipse, meeting in sharp
 *  little notches — curly hair rather than a smooth puff. */
function scallop(cx: number, cy: number, rx: number, ry: number, n: number, seed: number, bulge = 0.62): Cloud {
  const r = rng(seed);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * TAU + (r() - 0.5) * 0.22;
    const k = 1 + (r() - 0.5) * 0.07;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  const f = (v: number) => (Math.round(v * 10) / 10).toString();
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  const tips: Cloud['tips'] = [];
  let top = Infinity;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const ox = (mx - cx) / rx;
    const oy = (my - cy) / ry;
    const ol = Math.hypot(ox, oy) || 1;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const h = len * bulge * (0.85 + r() * 0.35);
    const c: Pt = [mx + (ox / ol) * h, my + (oy / ol) * h];
    d += `Q${f(c[0])} ${f(c[1])} ${f(b[0])} ${f(b[1])}`;
    tips.push({ a, c, b });
    top = Math.min(top, 0.25 * a[1] + 0.5 * c[1] + 0.25 * b[1]);
  }
  return { d: d + 'Z', tips, top };
}

/** Scale about a point (cel-shading by a shrunken, offset copy). */
const about = (x: number, y: number, k: number): string => `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k}) translate(${(-x).toFixed(1)} ${(-y).toFixed(1)})`;

// Cloud geometry relative to the head centre, per view.
const CLOUD_FRONT = { dx: 0, dy: -7, rx: 26.5, ry: 21.5, n: 15, seed: 11 };
const CLOUD_SIDE = { dx: -8.5, dy: -8.5, rx: 24, ry: 21, n: 14, seed: 12 };
const CLOUD_BACK = { dx: 0, dy: -5.5, rx: 26.5, ry: 23, n: 15, seed: 13 };

function hairCloud(hx: number, hy: number, g: typeof CLOUD_FRONT, back = false): string {
  const cx = hx + g.dx;
  const cy = hy + g.dy;
  const cl = scallop(cx, cy, g.rx, g.ry, g.n, g.seed);
  const lx = cx - g.rx * 0.32;
  const ly = cy - g.ry * 0.4;
  const s: string[] = [path(cl.d, { fill: C.hairShade }), group(path(cl.d, { fill: C.hair }), about(lx, ly, 0.84))];
  // Curl echoes: an inner arc in a few bumps, shade on the lit side.
  cl.tips.forEach(({ a, c, b }, i) => {
    if (i % 2 === (back ? 0 : 1)) return;
    const k = 0.55;
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const ia: Pt = [m[0] + (a[0] - m[0]) * k + (cx - m[0]) * 0.12, m[1] + (a[1] - m[1]) * k + (cy - m[1]) * 0.12];
    const ib: Pt = [m[0] + (b[0] - m[0]) * k + (cx - m[0]) * 0.12, m[1] + (b[1] - m[1]) * k + (cy - m[1]) * 0.12];
    const ic: Pt = [m[0] + (c[0] - m[0]) * 0.7 + (cx - m[0]) * 0.12, m[1] + (c[1] - m[1]) * 0.7 + (cy - m[1]) * 0.12];
    const lit = (m[0] - cx) / g.rx + (m[1] - cy) / g.ry < 0.35;
    s.push(path(`M${ia[0].toFixed(1)} ${ia[1].toFixed(1)}Q${ic[0].toFixed(1)} ${ic[1].toFixed(1)} ${ib[0].toFixed(1)} ${ib[1].toFixed(1)}`, { stroke: lit ? C.hairShade : C.hairDark, sw: 1.3 }));
  });
  // Inner curls: little spirals scattered over the cloud.
  const r = rng(g.seed * 7);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU;
    const d = 0.25 + r() * 0.5;
    const x = cx + Math.cos(a) * g.rx * d;
    const y = cy + Math.sin(a) * g.ry * d;
    if (!back && Math.abs(x - hx) < 14 && y > hy - 18) continue; // not on the face
    const lit = (x - cx) / g.rx + (y - cy) / g.ry < 0.3;
    const rr = 2 + r() * 1.2;
    s.push(path(`M${(x - rr).toFixed(1)} ${y.toFixed(1)}a${rr} ${rr} 0 1 1 ${(rr * 1.2).toFixed(1)} ${(rr * 0.9).toFixed(1)}`, { stroke: lit ? C.hairShade : C.hairDark, sw: 1.1 }));
  }
  // A shine on the upper left.
  s.push(path(`M${(cx - g.rx * 0.62).toFixed(1)} ${(cy - g.ry * 0.25).toFixed(1)}Q${(cx - g.rx * 0.55).toFixed(1)} ${(cy - g.ry * 0.72).toFixed(1)} ${(cx - g.rx * 0.12).toFixed(1)} ${(cy - g.ry * 0.82).toFixed(1)}`, { stroke: C.hairLight, sw: 2, opacity: 0.85 }));
  s.push(path(cl.d, { stroke: INK, sw: OUT }));
  return s.join('');
}

/** Where Peanut sits on Kit's hair (frame px, idle frame 0), per variant. */
export const KIT_HAIR_TOP: Record<ActorVariant, Pt> = (() => {
  const fr = frontRig('idle', 0);
  const sr = sideRig('idle', 0);
  const hyF = fr.hipY - 24 - 18.5;
  const hyS = sr.hipY - 24 - 18.5;
  const top = (hx: number, hy: number, g: typeof CLOUD_FRONT): Pt => [hx + g.dx, scallop(hx + g.dx, hy + g.dy, g.rx, g.ry, g.n, g.seed).top];
  return { front: top(CX, hyF, CLOUD_FRONT), side: top(CX + 1, hyS, CLOUD_SIDE), back: top(CX, hyF, CLOUD_BACK) };
})();

/** Kit's hair colours (`peanutonkit` draws the curls he sits in). */
export const KIT_HAIR = { hair: C.hair, shade: C.hairShade, light: C.hairLight, dark: C.hairDark };

// ---- the face ---------------------------------------------------------------------------

const FACE: Pt[] = [
  [0, -16.5],
  [9.5, -14.8],
  [14.5, -6.5],
  [15, 2.5],
  [12.2, 10.5],
  [6.5, 15.6],
  [0, 17],
  [-6.5, 15.6],
  [-12.2, 10.5],
  [-15, 2.5],
  [-14.5, -6.5],
  [-9.5, -14.8],
];

function smoothClosed(p: Pt[]): string {
  // Catmull-Rom through the points (closed), like toon's blob().
  const m = p.length;
  const f = (v: number) => (Math.round(v * 10) / 10).toString();
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < m; i++) {
    const p0 = p[(i - 1 + m) % m];
    const p1 = p[i];
    const p2 = p[(i + 1) % m];
    const p3 = p[(i + 2) % m];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}

/** Skin with a cel-shaded crescent away from the light. */
function skinShape(pts: Pt[], ax: number, ay: number, k = 0.9): string {
  const d = smoothClosed(pts);
  return path(d, { fill: C.skinShade }) + group(path(d, { fill: C.skin }), about(ax, ay, k)) + path(d, { stroke: INK, sw: OUT });
}

function mouthFront(m: KitMouth): string {
  const tooth = (y0: number, y1: number, w: number) =>
    path(`M${-w} ${y0}Q0 ${y0 + 1.4} ${w} ${y0}L${w - 0.5} ${y1}Q0 ${y1 + 1.2} ${-w + 0.5} ${y1}Z`, { fill: '#ffffff' }) +
    // The gap between her front teeth.
    path(`M0 ${y0 + 0.4}V${y1 + 1}`, { stroke: C.mouth, sw: 1.1 });
  if (m === 'grin') {
    return (
      path('M-5.8 9Q0 10.6 5.8 9Q4.2 14.2 0 14.4Q-4.2 14.2 -5.8 9Z', { fill: C.mouth }) +
      ellipse(0, 13, 2.4, 1, { fill: C.tongue }) +
      tooth(9.6, 11.4, 4.8) +
      path('M-5.8 9Q0 10.6 5.8 9Q4.2 14.2 0 14.4Q-4.2 14.2 -5.8 9Z', { stroke: INK, sw: 1.4 }) +
      path('M-7.2 8.4Q-6.6 9.8 -5.4 9.6M7.2 8.4Q6.6 9.8 5.4 9.6', { stroke: INK, sw: 1 })
    );
  }
  if (m === 'ee') {
    return (
      path('M-5.6 9.2Q0 10.6 5.6 9.2Q4 13.2 0 13.4Q-4 13.2 -5.6 9.2Z', { fill: C.mouth }) +
      tooth(9.8, 11.6, 4.8) +
      path('M-5.6 9.2Q0 10.6 5.6 9.2Q4 13.2 0 13.4Q-4 13.2 -5.6 9.2Z', { stroke: INK, sw: 1.4 })
    );
  }
  if (m === 'a') {
    return (
      path('M-5 8.8Q0 10 5 8.8Q4.4 16 0 16.2Q-4.4 16 -5 8.8Z', { fill: C.mouth }) +
      ellipse(0, 14.4, 2.6, 1.4, { fill: C.tongue }) +
      tooth(9.3, 11, 4.2) +
      path('M-5 8.8Q0 10 5 8.8Q4.4 16 0 16.2Q-4.4 16 -5 8.8Z', { stroke: INK, sw: 1.4 })
    );
  }
  return ellipse(0, 12.2, 2.6, 3.1, { fill: C.mouth, stroke: INK, sw: 1.4 }) + ellipse(0, 13.6, 1.5, 0.9, { fill: C.tongue });
}

/** An open line of round scallops through the notch points, each bump
 *  bulging towards `toward` (a point inside the face). */
function scallopLine(pts: Pt[], toward: Pt, bulge: number): string {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = -(b[1] - a[1]) / len;
    let ny = (b[0] - a[0]) / len;
    if (nx * (toward[0] - m[0]) + ny * (toward[1] - m[1]) < 0) {
      nx = -nx;
      ny = -ny;
    }
    d += `Q${(m[0] + nx * len * bulge).toFixed(1)} ${(m[1] + ny * len * bulge).toFixed(1)} ${b[0]} ${b[1]}`;
  }
  return d;
}

/** An enormous shiny happy eye (`elephant`): a wide iris, two highlights. */
function joyEye(x: number, y: number, rx: number, ry: number): string {
  return (
    ellipse(x, y, rx, ry, { fill: '#ffffff', stroke: INK, sw: 1.5 }) +
    ellipse(x, y + 0.4, rx * 0.78, ry * 0.8, { fill: C.iris }) +
    ellipse(x, y + 0.2, rx * 0.46, ry * 0.5, { fill: INK }) +
    circle(x + rx * 0.3, y - ry * 0.36, rx * 0.32, { fill: '#ffffff' }) +
    circle(x - rx * 0.34, y + ry * 0.36, rx * 0.18, { fill: '#ffffff' })
  );
}

function faceFront(r: KitRig): string {
  const s: string[] = [skinShape(FACE, -5, -6)];
  // Eyes: big and bright, with a lash flick at the outer corner.
  for (const x of [-5.7, 5.7]) {
    const o = Math.sign(x);
    if (r.trunk) {
      s.push(joyEye(x, -1.8, 4.6, 5.8));
      continue;
    }
    if (r.blink) {
      s.push(path(`M${x - 3.4} -1Q${x} 2 ${x + 3.4} -1`, { stroke: INK, sw: 1.6 }));
      continue;
    }
    s.push(ellipse(x, -1.4, 3.6, 4.6, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
    const px = x - o * 0.2 + r.look * 1.1;
    const py = -0.6 - r.lookUp * 1.5;
    s.push(circle(px, py, 2.75, { fill: C.iris }));
    s.push(circle(px, py, 1.35, { fill: INK }));
    s.push(circle(px + 1, py - 1.2, 0.95, { fill: '#ffffff' }));
    s.push(circle(px - 0.9, py + 1.2, 0.45, { fill: '#ffffff' }));
    s.push(path(`M${x + o * 2.8} -4.6L${x + o * 4.6} -6.2`, { stroke: INK, sw: 1.2 }));
  }
  // Brows: up and happy (higher still when she looks up).
  s.push(group(path('M-9.2 -8Q-5.8 -10.6 -2.4 -8.6M2.4 -8.6Q5.8 -10.6 9.2 -8', { stroke: C.hairDark, sw: 1.7 }), r.lookUp ? `translate(0 ${-r.lookUp})` : undefined));
  // Rosy cheeks and a splash of freckles over the nose.
  s.push(ellipse(-9.8, 7, 3, 1.8, { fill: C.cheek, opacity: 0.42 }));
  s.push(ellipse(9.8, 7, 3, 1.8, { fill: C.cheek, opacity: 0.42 }));
  for (const [x, y] of [[-9.6, 4.2], [-7.4, 5.4], [-10.6, 6.4], [-8.2, 3.2], [-3.2, 3.2], [-6.2, 7], [9.6, 4.2], [7.4, 5.4], [10.6, 6.4], [8.2, 3.2], [3.2, 3.2], [6.2, 7]]) {
    s.push(circle(x, y, 0.55, { fill: C.freckle }));
  }
  // A small button nose.
  s.push(ellipse(0.3, 4.4, 2.6, 2, { fill: C.skinShade, opacity: 0.55 }));
  s.push(path('M-2.2 4.6Q-1.6 6.6 0.3 6.4Q2.2 6.6 2.8 4.6', { stroke: INK, sw: 1.3 }));
  s.push(circle(-0.6, 3.4, 0.75, { fill: '#ffffff', opacity: 0.8 }));
  s.push(mouthFront(r.mouth));
  // Curls tumbling over the forehead: round scallops bulging down onto
  // the face; the fill reaches up into the (lit) cloud, only the edge is inked.
  const edge = scallopLine([[-15.6, -2], [-12.6, -10.4], [-6.6, -12.6], [0, -13.2], [6.6, -12.6], [12.6, -10.4], [15.6, -2]], [0, 0], 0.42);
  s.push(path(`${edge}L15 -13L9 -17.5L0 -19L-9 -17.5L-15 -13Z`, { fill: C.hair }));
  s.push(path(edge, { stroke: INK, sw: 1.6 }));
  s.push(path('M-10 -14.5Q-8 -16.5 -5.5 -15.5M-1.5 -16.2Q1 -18 3.5 -16.5', { stroke: C.hairShade, sw: 1.1 }));
  return s.join('');
}

const FACE_SIDE: Pt[] = [
  [0.5, -15.5],
  [8, -15],
  [13, -8.5],
  [14.6, -1],
  [13.8, 7],
  [10.5, 13],
  [4.5, 16.5],
  [-2.5, 16],
  [-6.5, 11],
  [-5.5, 4],
  [-4, -4],
  [-2.5, -11],
];

function mouthSide(m: KitMouth): string {
  if (m === 'o') return ellipse(11.4, 11.6, 1.8, 2.5, { fill: C.mouth, stroke: INK, sw: 1.3 });
  const open = m === 'a' ? 15.4 : m === 'grin' ? 13.6 : 12.4;
  const d = `M7.4 8.8Q11 9.8 13.6 8.4Q13.2 ${open} 10.2 ${open}Q8 ${open - 0.4} 7.4 8.8Z`;
  return (
    path(d, { fill: C.mouth }) +
    path(`M8 9.3Q11 10.2 13.2 9L12.9 10.7Q10.8 11.8 8.4 10.9Z`, { fill: '#ffffff' }) +
    (m === 'ee' ? '' : ellipse(10.6, open - 1.2, 1.6, 0.8, { fill: C.tongue })) +
    path(d, { stroke: INK, sw: 1.3 }) +
    path('M6.4 8Q6.6 9.4 7.8 9.4', { stroke: INK, sw: 1 })
  );
}

function faceSide(r: KitRig): string {
  const s: string[] = [skinShape(FACE_SIDE, 6, -6, 0.88)];
  // Ear, half buried in curls.
  s.push(ellipse(-3.6, 2.5, 2.8, 3.8, { fill: C.skin, stroke: INK, sw: 1.6 }));
  s.push(path('M-4 1Q-2.4 2.6 -4 4.2', { stroke: C.skinShade, sw: 1.1 }));
  if (r.trunk) {
    s.push(joyEye(8.6, -1.8, 3.9, 5.6));
  } else if (r.blink) {
    s.push(path('M5.8 -1Q8.6 1.6 11.4 -1', { stroke: INK, sw: 1.5 }));
  } else {
    s.push(ellipse(8.6, -1.4, 3, 4.4, { fill: '#ffffff', stroke: INK, sw: 1.4 }));
    const py = -0.7 - r.lookUp * 1.6;
    s.push(circle(9.7, py, 2.3, { fill: C.iris }));
    s.push(circle(10, py, 1.15, { fill: INK }));
    s.push(circle(10.6, py - 1.2, 0.8, { fill: '#ffffff' }));
    s.push(path('M10.4 -4.8L12.2 -6.4', { stroke: INK, sw: 1.2 }));
  }
  s.push(path(`M5 ${-8.4 - r.lookUp}Q8.4 ${-10.6 - r.lookUp} 11.6 ${-8.6 - r.lookUp}`, { stroke: C.hairDark, sw: 1.6 }));
  s.push(ellipse(5.4, 7, 2.8, 1.8, { fill: C.cheek, opacity: 0.42 }));
  for (const [x, y] of [[4.4, 4.2], [6.4, 5.2], [3.8, 6.2], [7.6, 3.6], [12.4, 3]]) s.push(circle(x, y, 0.55, { fill: C.freckle }));
  // Button nose, a little upturned.
  s.push(path(smoothClosed([[13.2, 0], [16.6, 1.2], [17.4, 3.8], [15, 5.4], [12.8, 4.4]]), { fill: C.skin, stroke: INK, sw: 1.4 }));
  s.push(circle(15.2, 2, 0.6, { fill: '#ffffff', opacity: 0.75 }));
  s.push(mouthSide(r.mouth));
  // Curls over the forehead and in front of the ear.
  const edge = scallopLine([[-6, -2], [-3.6, -9.6], [1.4, -12.6], [6.6, -12.6], [11.4, -10], [15.4, -6.6]], [4, 4], 0.55);
  s.push(path(`${edge}L16 -12L10 -19L0 -21.5L-8 -17Z`, { fill: C.hair }));
  s.push(path(edge, { stroke: INK, sw: 1.6 }));
  s.push(path('M0 -16Q2.5 -18 5 -16.5M7 -15.5Q9.5 -16.5 11.5 -14', { stroke: C.hairShade, sw: 1.1 }));
  return s.join('');
}

// ---- clothes ----------------------------------------------------------------------------

const STRIPES = '#kitStripes';
const stripeDefs = (): string =>
  `<pattern id="kitStripes" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(-40)">` +
  `<rect width="5" height="5" fill="${C.red}"/><rect width="2.4" height="5" fill="${C.yellow}"/></pattern>`;

/** Big red trainers, seen from the front. On tiptoe (`tip` px) the heel is
 *  up: the shoe stands steeper, taller, its toe still on the floor. */
function shoeFront(ankle: Pt, lift: number, side: number, back = false, tip = 0): string {
  const k = 1 + lift * 0.025;
  if (tip) return shoeTiptoe(ankle, side, back, tip);
  const shape: Pt[] = [[-5.2, -2.6], [5.2, -2.6], [7.4, 1.2], [7, 5], [-7, 5], [-7.4, 1.2]];
  if (back) {
    // From behind: the heel with its white tab.
    return group(
      [
        path(smoothClosed(shape), { fill: C.red, stroke: INK, sw: OUT }),
        path('M-6.8 3.9H6.8', { stroke: '#ffffff', sw: 2.2 }),
        path('M-7 5H7', { stroke: INK, sw: 1.2 }),
        path('M-1.6 -2.4V2.2H1.6V-2.4', { fill: '#ffffff', stroke: INK, sw: 0.9 }),
      ],
      `translate(${ankle[0].toFixed(1)} ${ankle[1].toFixed(1)}) scale(${k.toFixed(3)})`
    );
  }
  return group(
    [
      path(smoothClosed(shape), { fill: C.red, stroke: INK, sw: OUT }),
      path(`M${side < 0 ? 2 : -2} -2.2Q${side < 0 ? 6.5 : -6.5} -1 ${side < 0 ? 6.6 : -6.6} 3`, { stroke: C.redShade, sw: 1.6 }),
      ellipse(0, 2.2, 3.8, 1.9, { fill: '#ffffff', stroke: INK, sw: 1 }),
      path('M-6.8 3.9H6.8', { stroke: '#ffffff', sw: 2.2 }),
      path('M-7 5H7', { stroke: INK, sw: 1.2 }),
      path('M-1.8 -1.6H1.8M-1.6 -0.2H1.6', { stroke: '#ffffff', sw: 0.9 }),
    ],
    `translate(${ankle[0].toFixed(1)} ${ankle[1].toFixed(1)}) scale(${k.toFixed(3)})`
  );
}

/** A trainer on tiptoe, from the front or (heel up, its sole showing) from
 *  behind; the floor is `tip` px further below the ankle than usual. */
function shoeTiptoe(ankle: Pt, side: number, back: boolean, tip: number): string {
  const b = 5 + tip;
  const shape: Pt[] = [[-4.6, -2.6], [4.6, -2.6], [6.6, 1.2 + tip * 0.6], [6.6, b], [-6.6, b], [-6.6, 1.2 + tip * 0.6]];
  const parts = back
    ? [
        path(smoothClosed(shape), { fill: C.red, stroke: INK, sw: OUT }),
        // The raised heel shows the sole: a white tread under the heel tab.
        path(smoothClosed([[-5.6, b - 4.4], [5.6, b - 4.4], [6, b - 1.2], [-6, b - 1.2]]), { fill: '#ffffff', stroke: INK, sw: 1 }),
        path(`M-3.8 ${b - 2.8}h7.6`, { stroke: '#cfcac0', sw: 0.9 }),
        path('M-1.6 -2.4V1.4H1.6V-2.4', { fill: '#ffffff', stroke: INK, sw: 0.9 }),
        path(`M-6.6 ${b}H6.6`, { stroke: INK, sw: 1.2 }),
      ]
    : [
        path(smoothClosed(shape), { fill: C.red, stroke: INK, sw: OUT }),
        path(`M${side < 0 ? 2 : -2} -2.2Q${side < 0 ? 6 : -6} 0 ${side < 0 ? 6.2 : -6.2} ${b - 2}`, { stroke: C.redShade, sw: 1.6 }),
        ellipse(0, b - 2.6, 3.6, 2, { fill: '#ffffff', stroke: INK, sw: 1 }),
        path(`M-6.4 ${b - 0.9}H6.4`, { stroke: '#ffffff', sw: 1.8 }),
        path(`M-6.6 ${b}H6.6`, { stroke: INK, sw: 1.2 }),
        path('M-1.8 -1.4H1.8M-1.6 0.2H1.6M-1.4 1.8H1.4', { stroke: '#ffffff', sw: 0.9 }),
      ];
  return group(parts, `translate(${ankle[0].toFixed(1)} ${ankle[1].toFixed(1)})`);
}

/** A trainer in profile, toe to the right. */
function shoeSide(ankle: Pt, rot: number, dark: boolean): string {
  const fill = dark ? mix(C.red, INK, 0.25) : C.red;
  const shape: Pt[] = [[-5.8, -3.2], [1.5, -4.4], [7.5, -2.6], [12.6, 1], [12.8, 5], [-6.2, 5]];
  return group(
    [
      path(smoothClosed(shape), { fill, stroke: INK, sw: OUT }),
      path('M7.6 -1.2Q11.6 0.4 12.2 3.4L8 3.4Z', { fill: dark ? '#cfcac0' : '#ffffff' }),
      path('M-6 3.7H12.6', { stroke: dark ? '#cfcac0' : '#ffffff', sw: 2.2 }),
      path('M-6.2 5H12.8', { stroke: INK, sw: 1.2 }),
      path('M0.5 -3L2.2 0M3 -3.2L4.6 -0.4', { stroke: dark ? '#cfcac0' : '#ffffff', sw: 1 }),
      path('M-5.4 -2.4Q-3.6 0 -5.6 3', { stroke: dark ? '#cfcac0' : '#ffffff', sw: 1.4 }),
    ],
    `translate(${ankle[0].toFixed(1)} ${ankle[1].toFixed(1)}) rotate(${((rot * 180) / Math.PI).toFixed(1)})`
  );
}

/** A flat-ended band from a to b, `w` wide (a stripe across a limb). */
function band2(a: Pt, b: Pt, w: number, fill: string): string {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2);
  const ny = (dx / len) * (w / 2);
  return path(poly([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]), { fill });
}

/** A leg: bare knee under the skirt, then the knee sock — straight-topped,
 *  just under the knee, with a contrasting cuff. */
function leg(l: KitRig['legs'][number], sock: string, cuff: string, dark = false): string {
  const dk = (c: string) => (dark ? mix(c, INK, 0.22) : c);
  const at = (t: number): Pt => [l.knee[0] + (l.ankle[0] - l.knee[0]) * t, l.knee[1] + (l.ankle[1] - l.knee[1]) * t];
  const top = at(0.08);
  const cuffEnd = at(0.08 + 2.6 / SHIN);
  const ux = (l.ankle[0] - l.knee[0]) / SHIN;
  const uy = (l.ankle[1] - l.knee[1]) / SHIN;
  // A line across the shin, `h` either side of the bone (3.9 reaches the
  // leg's ink outline).
  const across = (p: Pt, h: number) => `M${(p[0] + uy * h).toFixed(1)} ${(p[1] - ux * h).toFixed(1)}L${(p[0] - uy * h).toFixed(1)} ${(p[1] + ux * h).toFixed(1)}`;
  return (
    limb([l.hip, l.knee, l.ankle], 5.6, [dk(C.skin), dk(C.skin)]) +
    band2(top, l.ankle, 5.6, dk(sock)) +
    band2(top, cuffEnd, 5.6, dk(cuff)) +
    path(across(cuffEnd, 2.7), { stroke: mix(dk(sock), INK, 0.4), sw: 0.7 }) +
    path(across(top, 3.9), { stroke: INK, sw: 1.3 })
  );
}

/** Rotate local hand coordinates (x along the forearm, towards the
 *  fingertips) into the frame at `c`. */
function handGroup(c: Pt, ux: number, uy: number, inner: string): string {
  const a = (Math.atan2(uy, ux) * 180) / Math.PI;
  return group(inner, `translate(${c[0].toFixed(1)} ${c[1].toFixed(1)}) rotate(${a.toFixed(1)})`);
}

/** A skin shape with its cel shade: the lit copy shrinks towards the
 *  frame's upper left, whatever way the hand is turned. */
function handSkin(pts: Pt[], ux: number, uy: number, dk: (c: string) => string, sw: number): string {
  const d = smoothClosed(pts);
  // The frame's upper left (-1, -1.2) in hand-local coordinates.
  const lx = -1 * ux + -1.2 * uy;
  const ly = uy - 1.2 * ux;
  return path(d, { fill: dk(C.skinShade) }) + group(path(d, { fill: dk(C.skin) }), about(lx, ly, 0.78)) + path(d, { stroke: INK, sw });
}

/** A little mitten of a hand peeking out of the big sleeve. */
function mitten(c: Pt, ux: number, uy: number, dk: (c: string) => string): string {
  const pts: Pt[] = [[-3.2, -2.7], [0.6, -3], [2.9, -2.1], [3.7, 0.2], [2.9, 2.4], [0.4, 3.1], [-3.2, 2.7]];
  return handGroup(c, ux, uy, handSkin(pts, ux, uy, dk, 1.7) + path('M2.4 -0.9L3.6 -0.8M2.4 1L3.5 1.1', { stroke: dk(C.skinShade), sw: 0.75 }));
}

/** The open palm of the talking hand: one simple mitten with a thumb. */
function palm(c: Pt, ux: number, uy: number, dk: (c: string) => string): string {
  const pts: Pt[] = [[0, -2.7], [1.6, -3.1], [2.6, -5.5], [4.3, -5.6], [4.7, -3.4], [6.8, -2.8], [7.8, -0.5], [7.4, 2], [5.8, 3.2], [2.6, 3.2], [0, 2.7]];
  return handGroup(c, ux, uy, handSkin(pts, ux, uy, dk, OUT) + path('M7.5 -1.2L5.7 -1.1M7.5 0.9L5.7 0.9', { stroke: dk(C.skinShade), sw: 0.85 }));
}

/** A hand closed round something (a cord, a rope): knuckles and a thumb
 *  wrapped over the fingers. */
function fist(c: Pt, ux: number, uy: number, dk: (c: string) => string): string {
  const pts: Pt[] = [[-2.8, -3.2], [1.2, -3.6], [3.8, -2.4], [4.6, 0.2], [3.8, 2.8], [1, 3.6], [-2.8, 3.2]];
  return handGroup(
    c,
    ux,
    uy,
    handSkin(pts, ux, uy, dk, OUT) +
      path('M2.2 -3.1Q3.4 -1.6 2.6 0.1M2.6 0.1Q3.6 1.4 2.4 3.1', { stroke: dk(C.skinShade), sw: 0.85 }) +
      path('M-1.4 -3.3Q1.6 -2.2 1.2 0.8', { stroke: INK, sw: 1.1 })
  );
}

/** A sleeve one size too big: it swallows half the hand — unless the arm is
 *  raised high (`wrist`): then the sleeve slides back, and shirt cuff, bare
 *  wrist and the whole hand show beyond it. */
function arm(a: KitArm, dark = false, wave = false): string {
  const dk = (c: string) => (dark ? mix(c, INK, 0.22) : c);
  const dx = a.hand[0] - a.elbow[0];
  const dy = a.hand[1] - a.elbow[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  let s = '';
  if (a.wrist) {
    const w = a.wrist;
    const wl = Math.hypot(w[0] - a.hand[0], w[1] - a.hand[1]) || 1;
    const vx = (w[0] - a.hand[0]) / wl;
    const vy = (w[1] - a.hand[1]) / wl;
    s += a.grip === 'fist' ? fist([w[0] + vx * 2.6, w[1] + vy * 2.6], vx, vy, dk) : palm([w[0] - vx * 0.6, w[1] - vy * 0.6], vx, vy, dk);
    s += limb([a.hand, w], 4.4, [dk(C.skin)]);
    s += path(`M${(a.hand[0] + vx * 2 + vy * 1.1).toFixed(1)} ${(a.hand[1] + vy * 2 - vx * 1.1).toFixed(1)}l${(vx * (wl - 3)).toFixed(1)} ${(vy * (wl - 3)).toFixed(1)}`, { stroke: dk(C.skinShade), sw: 1 });
    s += limb([a.hand, [a.hand[0] + vx * 2.6, a.hand[1] + vy * 2.6]], 5.2, [dk(C.shirt)]);
  } else {
    // The hand first: the cuff covers its root.
    s += wave ? palm([a.hand[0] + ux * 3.2, a.hand[1] + uy * 3.2], ux, uy, dk) : mitten([a.hand[0] + ux * 4.9, a.hand[1] + uy * 4.9], ux, uy, dk);
  }
  s += limb([a.shoulder, a.elbow, a.hand], 7, [dk(C.blazer), dk(C.blazer)]);
  // The cuff: a slightly wider, lighter band at the sleeve's end.
  const cuff: Pt = [a.hand[0] - (dx / len) * 1.6, a.hand[1] - (dy / len) * 1.6];
  s += band2(cuff, a.hand, 7, dk(C.blazerLight));
  return s;
}

function skirtFront(r: KitRig): string {
  const y0 = r.hipY - 3;
  const y1 = r.hipY + 9.5;
  const sw = r.sway * 1.2;
  const hem: Pt[] = [];
  for (let i = 0; i <= 6; i++) {
    const x = -13.5 + (27 * i) / 6;
    hem.push([CX + x + sw, y1 + (i % 2 ? 0.8 : -0.4)]);
  }
  const shape: Pt[] = [[CX - 10, y0], [CX + 10, y0], ...hem.reverse()];
  const s: string[] = [path(poly(shape), { fill: C.skirt })];
  s.push(path(poly([[CX + 4, y0], [CX + 10, y0], hem[0], [CX + 6 + sw, y1]]), { fill: C.skirtShade }));
  for (const x of [-6.5, -2, 2.5, 7]) s.push(path(`M${CX + x * 0.75} ${y0 + 2}L${(CX + x + sw).toFixed(1)} ${y1}`, { stroke: C.skirtShade, sw: 1.1 }));
  s.push(path(poly(shape), { stroke: INK, sw: OUT }));
  return s.join('');
}

function skirtSide(r: KitRig): string {
  const y0 = r.hipY - 3;
  const y1 = r.hipY + 9.5;
  const xs = r.legs.map((l) => l.hip[0] + (l.knee[0] - l.hip[0]) * 0.75);
  const front = Math.max(CX + 8.5, ...xs.map((x) => x + 5.5));
  const back = Math.min(CX - 9.5, ...xs.map((x) => x - 5.5));
  const shape: Pt[] = [[CX - 7.5, y0], [CX + 6.5, y0], [front, y1], [(front + back) / 2, y1 + 0.8], [back, y1]];
  return (
    path(poly(shape), { fill: C.skirt }) +
    path(poly([[CX - 7.5, y0], [CX - 3, y0], [(front + back) / 2 - 2, y1 + 0.6], [back, y1]]), { fill: C.skirtShade }) +
    path(`M${CX} ${y0 + 2}L${((front + back) / 2 + 2).toFixed(1)} ${y1}M${CX + 3.5} ${y0 + 2}L${(front - 3).toFixed(1)} ${y1}`, { stroke: C.skirtShade, sw: 1.1 }) +
    path(poly(shape), { stroke: INK, sw: OUT })
  );
}

/** The blazer from the front (or back): boxy and long, collar and badge. */
function blazerFront(o: KitOpts, r: KitRig, back: boolean): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  const body: Pt[] = [[CX - 12.5, T + 0.8], [CX - 6, T - 1.6], [CX + 6, T - 1.6], [CX + 12.5, T + 0.8], [CX + 14.2, T + 6], [CX + 13.8, T + 25.5], [CX - 13.8, T + 25.5], [CX - 14.2, T + 6]];
  const id = back ? 'kitBlzB' : 'kitBlzF';
  const s: string[] = [`<defs><clipPath id="${id}"><path d="${poly(body)}"/></clipPath></defs>`];
  s.push(path(poly(body), { fill: C.blazer }));
  s.push(group(path(poly([[CX + 7, T - 3], [CX + 16, T - 3], [CX + 16, T + 27], [CX + 8.5, T + 27]]), { fill: C.blazerShade }), undefined, `clip-path="url(#${id})"`));
  if (back) {
    s.push(path(`M${CX} ${T + 3}V${T + 25.5}`, { stroke: C.blazerShade, sw: 1.3 }));
    s.push(path(`M${CX} ${T + 20}L${CX + 2} ${T + 25.5}`, { stroke: INK, sw: 1 }));
    // Collar band at the neck.
    s.push(path(`M${CX - 7} ${T - 0.5}Q${CX} ${T + 3} ${CX + 7} ${T - 0.5}`, { stroke: C.blazerLight, sw: 2.4 }));
    s.push(path(poly(body), { stroke: INK, sw: OUT }));
    return s.join('');
  }
  // Shirt in the V, then the tie (clipped to the V).
  const vee: Pt[] = [[CX - 6, T - 1.6], [CX + 6, T - 1.6], [CX + 3.4, T + 10.5], [CX, T + 16], [CX - 3.4, T + 10.5]];
  s.push(path(poly(vee), { fill: C.shirt }));
  s.push(path(poly([[CX + 1, T - 1.6], [CX + 6, T - 1.6], [CX + 3.4, T + 10.5], [CX, T + 16]]), { fill: C.shirtShade, opacity: 0.6 }));
  if (o.tie) {
    // A proper school tie: a fat knot and a wide striped blade.
    s.push(`<defs><clipPath id="kitVee"><path d="${poly(vee)}"/></clipPath></defs>`);
    s.push(
      group(
        path(poly([[CX - 1.9, T + 3.6], [CX + 1.9, T + 3.6], [CX + 3.2, T + 13.6], [CX, T + 17], [CX - 3.2, T + 13.6]]), { fill: `url(${STRIPES})`, stroke: INK, sw: 1.3 }),
        undefined,
        'clip-path="url(#kitVee)"'
      )
    );
    s.push(path(poly([[CX - 2.9, T - 0.2], [CX + 2.9, T - 0.2], [CX + 2, T + 4.4], [CX - 2, T + 4.4]]), { fill: C.red, stroke: INK, sw: 1.3 }));
    s.push(path(`M${CX - 1.4} ${T + 0.8}L${CX + 1} ${T + 3.6}`, { stroke: C.yellow, sw: 1.1 }));
  } else {
    // An open collar: a sliver of neck in the shadow of the chin, a button.
    s.push(path(poly([[CX - 2.6, T - 1.6], [CX + 2.6, T - 1.6], [CX, T + 2.4]]), { fill: C.skinShade }));
    s.push(path(`M${CX - 2.6} ${T - 1.6}L${CX} ${T + 2.4}L${CX + 2.6} ${T - 1.6}`, { stroke: INK, sw: 0.8 }));
    s.push(circle(CX, T + 4.4, 0.65, { fill: '#b9b2a4' }));
  }
  // Lapels, notched.
  s.push(path(poly([[CX - 6, T - 1.6], [CX - 10, T + 1.2], [CX - 7.6, T + 4.6], [CX - 9.2, T + 6.8], [CX - 0.6, T + 15.8], [CX - 3.4, T + 10.5]]), { fill: C.blazerLight, stroke: INK, sw: 1.3 }));
  s.push(path(poly([[CX + 6, T - 1.6], [CX + 10, T + 1.2], [CX + 7.6, T + 4.6], [CX + 9.2, T + 6.8], [CX + 0.6, T + 15.8], [CX + 3.4, T + 10.5]]), { fill: mix(C.blazerLight, C.blazerShade, 0.5), stroke: INK, sw: 1.3 }));
  // White collar points over the lapels, open at the throat (or round the knot).
  const gap = o.tie ? 2.6 : 2.2;
  s.push(path(poly([[CX - gap, T - 1.2], [CX - 6.4, T - 2.6], [CX - 4.2, T + 4]]), { fill: C.shirt, stroke: INK, sw: 1 }));
  s.push(path(poly([[CX + gap, T - 1.2], [CX + 6.4, T - 2.6], [CX + 4.2, T + 4]]), { fill: C.shirtShade, stroke: INK, sw: 1 }));
  // Buttons, pockets and the school badge: a yellow sun on a red shield.
  for (const y of [18, 22.5]) s.push(circle(CX + 0.6, T + y, 1.1, { fill: C.gold, stroke: INK, sw: 0.7 }));
  s.push(path(`M${CX - 12} ${T + 19.5}h6.5M${CX + 6} ${T + 19.5}h6`, { stroke: INK, sw: 1.1 }));
  s.push(path(`M${CX + 3.6} ${T + 16}h7`, { stroke: INK, sw: 1 }));
  s.push(
    group(
      [
        path('M-3.2 -3.6H3.2V0Q3.2 3.2 0 4.4Q-3.2 3.2 -3.2 0Z', { fill: C.red, stroke: INK, sw: 1 }),
        circle(0, -0.2, 1.5, { fill: C.yellow }),
        path('M0 -2.8V-2.1M-2.3 -0.2H-1.6M1.6 -0.2H2.3M-1.6 -1.9L-1.1 -1.4M1.6 -1.9L1.1 -1.4M-1.6 1.5L-1.1 1M1.6 1.5L1.1 1', { stroke: C.yellow, sw: 0.7 }),
      ],
      `translate(${CX + 6.9} ${(T + 12).toFixed(1)})`
    )
  );
  s.push(path(poly(body), { stroke: INK, sw: OUT }));
  return s.join('');
}

function blazerSide(o: KitOpts, r: KitRig): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  const body: Pt[] = [[CX - 6.5, T + 0.5], [CX + 2, T - 1.8], [CX + 7.6, T + 1.6], [CX + 9.4, T + 12], [CX + 9, T + 25.5], [CX - 8.6, T + 25.5], [CX - 9, T + 12]];
  const s: string[] = [`<defs><clipPath id="kitBlzS"><path d="${poly(body)}"/></clipPath></defs>`];
  s.push(path(poly(body), { fill: C.blazer }));
  s.push(group(path(poly([[CX - 12, T - 3], [CX - 3, T - 3], [CX - 4, T + 27], [CX - 12, T + 27]]), { fill: C.blazerShade }), undefined, 'clip-path="url(#kitBlzS)"'));
  // Shirt front at the chest (the tie hangs in front of it: tieSide).
  s.push(path(poly([[CX + 4, T - 1], [CX + 7.6, T + 1.6], [CX + 8.6, T + 10], [CX + 6.4, T + 9]]), { fill: C.shirt, stroke: INK, sw: 1 }));
  if (!o.tie) {
    // Open collar: a notch of neck in the chin's shadow.
    s.push(path(poly([[CX + 5.4, T - 1.4], [CX + 8.2, T - 0.6], [CX + 6.8, T + 3]]), { fill: C.skinShade, stroke: INK, sw: 0.8 }));
  }
  s.push(path(poly([[CX + 3, T - 1.2], [CX + 7, T + 1.4], [CX + 5, T + 4]]), { fill: C.shirt, stroke: INK, sw: 1 }));
  s.push(path(`M${CX + 4.4} ${T + 4}L${CX + 6.6} ${T + 13}`, { stroke: INK, sw: 1.1 }));
  s.push(path(`M${CX + 1} ${T + 19.5}h7`, { stroke: INK, sw: 1.1 }));
  s.push(path(poly(body), { stroke: INK, sw: OUT }));
  return s.join('');
}

/** The tie in profile: a cartoon tie stands off the chest — a fat red knot
 *  under the chin and a wide striped blade hanging in front of the blazer's
 *  front edge, kicking forward on every bounce of the walk. Drawn after the
 *  blazer and the scarf, before the near arm. */
function tieSide(r: KitRig): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  // A forward kick on the walk's bounce, flapping out further while the near
  // arm swings forward across her chest.
  const k = Math.abs(r.sway) * 1.1 + Math.max(0, -r.sway) * 1.8;
  const blade: Pt[] = [
    [CX + 7.6, T + 2.4],
    [CX + 11.6, T + 2],
    [CX + 16.3 + k, T + 12.4],
    [CX + 14.7 + k, T + 15.9],
    [CX + 11.4 + k * 0.8, T + 13.5],
  ];
  return (
    path(poly(blade), { fill: `url(${STRIPES})`, stroke: INK, sw: 1.3 }) +
    // The knot: red, a yellow stripe across it.
    path(smoothClosed([[CX + 6.6, T - 0.9], [CX + 10.8, T - 1.2], [CX + 11.4, T + 1.4], [CX + 10.2, T + 3.8], [CX + 7.6, T + 3.6]]), { fill: C.red, stroke: INK, sw: 1.3 }) +
    path(`M${CX + 7.6} ${T + 0.2}L${CX + 10.4} ${T + 2.8}`, { stroke: C.yellow, sw: 1.2 })
  );
}

/** Grandma's very, very long scarf: wrapped round the neck like a rolled
 *  collar and knotted on Kit's right; one fringed end hangs down her front,
 *  the other is flung over her left shoulder and hangs down her back. So the
 *  tie still shows in the V (`kit-tie-scarf`), the school badge stays clear,
 *  and the scarf reads from behind and in profile too. */
const SCARF = `url(${STRIPES})`;

function fringe(x0: number, x1: number, y: number, n = 4): string {
  return [...Array(n).keys()]
    .map((i) => {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
      return path(`M${x.toFixed(1)} ${y.toFixed(1)}v2.6`, { stroke: i % 2 ? C.yellow : C.red, sw: 1.2 });
    })
    .join('');
}

/** A straight scarf end from `top` (centre of its upper edge) at angle `a`
 *  (0 = straight down, as `step`), `w` wide and `len` long, fringed. */
function scarfEnd(top: Pt, a: number, w: number, len: number): string {
  const tip = step(top, len, a);
  const n = [(Math.cos(a) * w) / 2, (-Math.sin(a) * w) / 2];
  const end: Pt[] = [[top[0] - n[0], top[1] - n[1]], [top[0] + n[0], top[1] + n[1]], [tip[0] + n[0], tip[1] + n[1]], [tip[0] - n[0], tip[1] - n[1]]];
  const fr = [0, 1, 2].map((i) => {
    const k = (i + 0.5) / 3 - 0.5;
    const x = tip[0] + n[0] * 2 * k;
    const y = tip[1] + n[1] * 2 * k;
    const e = step([x, y], 2.6, a);
    return path(`M${x.toFixed(1)} ${y.toFixed(1)}L${e[0].toFixed(1)} ${e[1].toFixed(1)}`, { stroke: i % 2 ? C.yellow : C.red, sw: 1.2 });
  });
  return fr.join('') + path(poly(end), { fill: SCARF, stroke: INK, sw: 1.4 });
}

/** The scarf under the arms (front and back views). */
function scarfFront(r: KitRig, back: boolean): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  if (back) {
    // A thick roll below the hair, gathered towards the knot on her right.
    return (
      path(smoothClosed([[CX - 11.5, T - 3.2], [CX, T - 2.2], [CX + 11.5, T - 3.2], [CX + 13.4, T + 1.6], [CX + 9, T + 4.6], [CX, T + 5.6], [CX - 12.4, T + 2.4]]), { fill: SCARF, stroke: INK, sw: 1.6 }) +
      path(`M${CX + 4} ${T + 4.8}Q${CX + 8} ${T + 2.8} ${CX + 11.4} ${T - 1.6}`, { stroke: INK, sw: 1 })
    );
  }
  const sw = r.sway * 1.4;
  return (
    // The front end hangs from the knot, between her arm and the tie.
    fringe(CX - 9.6 + sw, CX - 4.4 + sw, T + 22.6) +
    path(poly([[CX - 8.4, T + 2], [CX - 3.4, T + 2], [CX - 4.3 + sw, T + 22.8], [CX - 9.7 + sw, T + 22.4]]), { fill: SCARF, stroke: INK, sw: 1.4 }) +
    // The roll round the neck, tucked under her chin.
    path(smoothClosed([[CX - 10.5, T - 4.2], [CX - 4, T - 3.6], [CX + 4, T - 3.6], [CX + 10.5, T - 4.2], [CX + 11.2, T - 0.2], [CX + 5, T + 1.2], [CX - 5, T + 1.2], [CX - 11.2, T - 0.2]]), { fill: SCARF, stroke: INK, sw: 1.6 }) +
    path(`M${CX + 5.5} ${T - 3.4}Q${CX + 7.4} ${T - 1.6} ${CX + 6.6} ${T + 0.8}`, { stroke: INK, sw: 0.9 }) +
    // The knot.
    path(smoothClosed([[CX - 9.6, T - 1.6], [CX - 4, T - 2], [CX - 3, T + 2.6], [CX - 8.8, T + 3.8]]), { fill: SCARF, stroke: INK, sw: 1.4 })
  );
}

/** The other end, flung over her left shoulder: drawn over the arms. */
function scarfOver(r: KitRig, back: boolean): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  if (!back) {
    // From the front only the bit lying on the shoulder shows.
    return (
      path(smoothClosed([[CX + 8, T - 4.6], [CX + 12.6, T - 5.2], [CX + 16.8, T - 3], [CX + 18, T + 0.8], [CX + 15.2, T + 0.2], [CX + 12.2, T - 1.2], [CX + 8.4, T - 0.8]]), { fill: SCARF, stroke: INK, sw: 1.4 }) +
      path(`M${CX + 15.4} ${T - 3.4}Q${CX + 15.6} ${T - 1.2} ${CX + 15.2} ${T + 0.2}`, { stroke: INK, sw: 0.9 })
    );
  }
  // From behind: over the shoulder and all the way down her back,
  // swinging as she walks.
  const sw = r.sway * 1.8;
  return (
    fringe(CX - 9.4 + sw, CX - 3.8 + sw, T + 23.4) +
    path(
      `M${CX - 16.6} ${T + 0.4}Q${CX - 15.6} ${T - 4.2} ${CX - 10.4} ${T - 3.4}L${(CX - 3.6 + sw).toFixed(1)} ${T + 23.6}L${(CX - 9.6 + sw).toFixed(1)} ${T + 23.8}Z`,
      { fill: SCARF, stroke: INK, sw: 1.4 }
    ) +
    path(`M${CX - 15.8} ${T + 1.2}Q${CX - 13.6} ${T - 1} ${CX - 10.8} ${T - 0.8}`, { stroke: INK, sw: 0.9 })
  );
}

/** Profile (facing right, her right side towards us): the end down her back
 *  sticks out behind the blazer — drawn before it. */
function scarfSideBack(r: KitRig): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  const a = -0.14 - (r.sway !== 0 ? 0.1 + 0.08 * r.sway : 0);
  return scarfEnd([CX - 7.4, T - 0.4], a, 4.8, 21.5);
}

function scarfSide(r: KitRig): string {
  const T = r.hipY - 24 - r.breath * 0.7;
  // The front end hangs on her near side, behind the tie's edge; it trails
  // a little when she runs.
  const a = -r.sway * 0.1 - (r.sway !== 0 ? 0.1 : 0);
  return (
    scarfEnd([CX + 5.2, T + 2], a, 4.4, 18.5) +
    path(smoothClosed([[CX - 6.8, T - 3], [CX + 2, T - 4], [CX + 8.8, T - 1.6], [CX + 8.4, T + 2.4], [CX - 1, T + 3.2], [CX - 7.2, T + 2]]), { fill: SCARF, stroke: INK, sw: 1.6 }) +
    path(smoothClosed([[CX + 2.2, T - 0.8], [CX + 6.6, T - 1], [CX + 7, T + 3.2], [CX + 2.8, T + 3.8]]), { fill: SCARF, stroke: INK, sw: 1.4 })
  );
}

// ---- on the phone ----------------------------------------------------------------------

/** Her pink phone (the inventory's), upright at `c`, turned `deg` degrees. */
function phoneProp(c: Pt, deg: number, w: number, h: number): string {
  return group(
    [
      rect(-w / 2, -h / 2, w, h, { fill: '#f27aa8', stroke: INK, sw: 1.4 }, 2),
      path(`M${(-w / 2 + 1.6).toFixed(1)} ${(-h / 2 + 2).toFixed(1)}v${(h * 0.55).toFixed(1)}`, { stroke: '#ffffff', sw: 1, opacity: 0.55 }),
      circle(0, -h / 2 + 2.6, 0.9, { fill: '#2a3a5a' }),
    ],
    `translate(${c[0].toFixed(1)} ${c[1].toFixed(1)}) rotate(${deg})`
  );
}

/** The arm that holds the phone to her ear — from the front (and back) her
 *  screen-right arm, in the side view the near one — and where the phone
 *  is. The hand follows the head's bob; the sleeve swallows half of it, as
 *  always, so the phone shows above it. */
function phoneHold(r: KitRig, side: boolean): { arm: KitRig['arms'][number]; phone: Pt } {
  const T = r.hipY - 24 - r.breath * 0.7;
  const hy = T + r.headDy;
  if (side) {
    return { arm: { shoulder: [CX + 1, T + 1.5], elbow: [CX + 7.5, T + 7], hand: [CX + 0.5, hy - 6] }, phone: [CX - 2.2, hy - 15.5] };
  }
  return { arm: { shoulder: [CX + 12.2, T + 2], elbow: [CX + 21, T + 8], hand: [CX + 17.5, hy - 6] }, phone: [CX + 17, hy - 18] };
}

// ---- whole figure -----------------------------------------------------------------------

function kitFront(o: KitOpts, r: KitRig, back: boolean, phone = false): string {
  const s: string[] = [];
  const hold = phone ? phoneHold(r, false) : null;
  if (o.tie || o.scarf) s.push(`<defs>${stripeDefs()}</defs>`);
  const T = r.hipY - 24 - r.breath * 0.7;
  const hx = CX;
  const hy = T - 18.5 + r.headDy;
  const head = (inner: string) => group(inner, `translate(${hx} ${hy.toFixed(1)}) rotate(${r.tilt.toFixed(1)})`);
  if (!back) s.push(group(hairCloud(hx, hy + r.hairDy, CLOUD_FRONT), `rotate(${(r.tilt * 0.6).toFixed(1)} ${hx} ${hy.toFixed(1)})`));
  // Wearer's right sock red, left yellow (from behind they swap sides).
  const [lft, rgt] = r.legs;
  const legL = (l: typeof lft) => (back ? leg(l, C.yellow, C.red) : leg(l, C.red, C.yellow));
  const legR = (l: typeof lft) => (back ? leg(l, C.red, C.yellow) : leg(l, C.yellow, C.red));
  if (!lft.over) s.push(legL(lft));
  if (!rgt.over) s.push(legR(rgt));
  // A knee on the floor (`crouch`) hides its shoe behind it.
  for (const [l, side] of [[lft, -1], [rgt, 1]] as const) if (!l.kneel && !l.over) s.push(shoeFront(l.ankle, l.lift, side, back, r.tiptoe));
  s.push(skirtFront(r));
  // A knee up (`crouch`), from halfway down the thigh: the thigh comes
  // towards us, so from the front it is drawn over the skirt and the
  // blazer's hem; from behind it is hidden behind them.
  const kneesUp = ([[lft, -1], [rgt, 1]] as const)
    .filter(([l]) => l.over)
    .map(([l, side]) => {
      const t = { ...l, hip: [l.hip[0] + (l.knee[0] - l.hip[0]) * 0.5, l.hip[1] + (l.knee[1] - l.hip[1]) * 0.5] as Pt };
      return (side < 0 ? legL(t) : legR(t)) + shoeFront(l.ankle, l.lift, side, back, r.tiptoe);
    })
    .join('');
  if (back) s.push(kneesUp);
  // A short neck under the chin.
  s.push(limb([[CX, T - 4], [CX, T + 1]], 7, [back ? C.skin : C.skinShade]));
  s.push(blazerFront(o, r, back));
  if (o.scarf) s.push(scarfFront(r, back));
  if (!back) s.push(kneesUp);
  // An arm raised high (`reach`) goes up past her curls: from behind it is
  // drawn over the hair, so the hand shows; the hanging one goes under it.
  const raised = r.arms.find((a) => a.wrist);
  if (raised && back && !r.trunk) {
    for (const a of r.arms) if (a !== raised) s.push(arm(a));
    if (o.scarf) s.push(scarfOver(r, back));
    s.push(group(hairCloud(hx, hy + r.hairDy, CLOUD_BACK, true), `rotate(${(-r.tilt * 0.6).toFixed(1)} ${hx} ${hy.toFixed(1)})`));
    s.push(arm(raised));
    return s.join('');
  }
  s.push(arm(r.arms[0]));
  // From behind, the phone and her hand are hidden in her curls (only the
  // raised elbow shows); from the front they are drawn over her cheek.
  const held = hold ? phoneProp(hold.phone, 15, 7.4, 15) + arm(hold.arm) : '';
  if (hold && back) s.push(held);
  if (!hold && (back || !r.trunk)) s.push(arm(r.arms[1], false, !back && r.arms[1].hand[1] < r.arms[1].elbow[1]));
  if (o.scarf) s.push(scarfOver(r, back));
  if (back) {
    s.push(group(hairCloud(hx, hy + r.hairDy, CLOUD_BACK, true), `rotate(${(-r.tilt * 0.6).toFixed(1)} ${hx} ${hy.toFixed(1)})`));
  } else {
    s.push(head(faceFront(r)));
    if (hold) s.push(held);
    if (r.trunk) s.push(arm(r.arms[1], false, true));
  }
  return s.join('');
}

function kitSide(o: KitOpts, r: KitRig, phone = false): string {
  const s: string[] = [];
  const hold = phone ? phoneHold(r, true) : null;
  if (o.tie || o.scarf) s.push(`<defs>${stripeDefs()}</defs>`);
  const T = r.hipY - 24 - r.breath * 0.7;
  const [farArm, nearArm] = r.arms;
  const [farLeg, nearLeg] = r.legs;
  const hx = CX + 1 + (r.headDx ?? 0);
  const hy = T - 18.5 + r.headDy;
  s.push(group(hairCloud(hx, hy + r.hairDy, CLOUD_SIDE), `rotate(${(r.tilt * 0.6).toFixed(1)} ${hx} ${hy.toFixed(1)})`));
  s.push(arm(farArm, true, farArm.hand[1] < farArm.elbow[1]));
  s.push(leg(farLeg, C.red, C.yellow, true), shoeSide(farLeg.ankle, farLeg.footRot, true));
  const nearOver = () => {
    const l = { ...nearLeg, hip: [nearLeg.hip[0] + (nearLeg.knee[0] - nearLeg.hip[0]) * 0.55, nearLeg.hip[1] + (nearLeg.knee[1] - nearLeg.hip[1]) * 0.55] as Pt };
    return leg(l, C.yellow, C.red) + shoeSide(nearLeg.ankle, nearLeg.footRot, false);
  };
  if (!nearLeg.over) s.push(leg(nearLeg, C.yellow, C.red), shoeSide(nearLeg.ankle, nearLeg.footRot, false));
  s.push(skirtSide(r));
  // A knee up (`crouch`) in front of the skirt.
  if (nearLeg.over) s.push(nearOver());
  s.push(limb([[CX + 1, T - 4], [CX + 1, T + 1]], 7, [C.skinShade]));
  if (o.scarf) s.push(scarfSideBack(r));
  s.push(blazerSide(o, r));
  if (o.scarf) s.push(scarfSide(r));
  if (o.tie) s.push(tieSide(r));
  const raised = !!nearArm.wrist || !!r.trunk;
  if (!hold && !raised) s.push(arm(nearArm, false, nearArm.hand[1] < nearArm.elbow[1]));
  s.push(group(faceSide(r), `translate(${hx} ${hy.toFixed(1)}) rotate(${r.tilt.toFixed(1)})`));
  // Raised high (`reach`), the near arm goes up past her ear, behind her eye.
  if (raised) s.push(arm(nearArm));
  if (hold) s.push(phoneProp(hold.phone, -12, 5.4, 14), arm(hold.arm));
  return s.join('');
}

function kitDraw(o: KitOpts) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    const phone = pose in KIT_PHONE_POSES;
    const p: KitPose = pose === 'walk' || pose === 'talk' || pose === 'reach' || pose === 'crouch' || pose === 'elephant' ? pose : pose === 'phonetalk' ? 'talk' : 'idle';
    const fr = pose === 'phone' ? f * 2 : f;
    return variant === 'side' ? kitSide(o, sideRig(p, fr), phone) : kitFront(o, frontRig(p, fr, variant === 'back'), variant === 'back', phone);
  };
}

const kitAsset = (key: string, o: KitOpts): SvgActorAsset => ({ key, width: KIT_W, height: KIT_H, poses: KIT_POSES, draw: kitDraw(o) });

/** Kit Plum, the player: four texture sets from one drawing — plain, with the
 *  tie, with the scarf, with both (`ACTORS.player.textureSet` picks one). */
export const KIT_CAST: SvgActorAsset[] = [
  kitAsset('kit', { tie: false, scarf: false }),
  kitAsset('kit-tie', { tie: true, scarf: false }),
  kitAsset('kit-scarf', { tie: false, scarf: true }),
  kitAsset('kit-tie-scarf', { tie: true, scarf: true }),
];

/** The same four texture sets with the phone poses added, for a room's
 *  `assets.svgActors`: the loader skips the frames that exist already (her
 *  idle, walk and talk, from boot) and rasterizes only the new ones. */
export const KIT_PHONE_CAST: SvgActorAsset[] = KIT_CAST.map((a) => ({ ...a, poses: { ...KIT_POSES, ...KIT_PHONE_POSES } }));


/** Chapter 5: Peanut's mind in Kit's body holds one arm up as a trunk
 *  (`elephant`, 4). Only for the set she wears then (tie and scarf are on
 *  from chapter 1 on; the scarf goes to Peanut only after they have changed
 *  back). For the canal's `assets.svgActors`; `{ talk: 'elephant' }` keeps the
 *  arm up in a line. */
export const KIT_C5_CAST: SvgActorAsset[] = KIT_CAST.filter((a) => a.key === 'kit-tie-scarf').map((a) => ({ ...a, poses: { ...KIT_POSES, elephant: { frames: 4, frameRate: 5 } } }));
