import type { ActorVariant, SvgActorAsset } from '../../../engine/types';
import { INK, blob, circle, ellipse, group, path, puff, type Pt } from '../../../game/art/toon';
import { OUT, P, clipped, dirOf, far, idsFor, ik, limb, r1, seg, shaded, toward, walkFront, walkSide, type LegJ } from './people';

/**
 * Dad (Mr Plum), about 43: tall and soft, a round tummy, a kind round face
 * with a little stubble, a big shy smile, a big round nose and messy brown
 * hair (only tufts of it show under his pink frilled shower cap). The same
 * man as the chapter-2 cameo in the bedroom doorway (`dadPeek`) and the
 * fridge photo: the same skin (`DAD_SKIN`), the same cap and bathrobe.
 *  - `dad` (the kitchen): a white fluffy bathrobe, its belt tied in a bow;
 *    the pink frilled shower cap; white foam on his ears and a blob on his
 *    nose; bare, hairy shins and pink fluffy slippers; the chrome shower
 *    head in his hand like a microphone. Two hours of hot shower: his face
 *    is pink and puffy, and his big fingers are VERY wrinkly (clear lines
 *    across every finger: Wanda's raisins).
 *  - `dad-viking` (the kitchen after the Viking scene, the roof): the
 *    bathrobe thrown over his shoulders as a cloak, held at the neck by its
 *    belt, over a white vest; Grandma's woolly gold trousers (chunky knit,
 *    baggy, a pink knitted patch on the seat where the hole was); her woolly
 *    gold beard hooked over his ears; the attic's horned helmet sitting on
 *    top of the shower cap, whose frills show all round under it; the
 *    microphone and the slippers.
 *
 * Poses (front and side; the back view is real for idle and walk, and the
 * other poses turn the same body round). Both sets: `idle` (2, breathing),
 * `walk` (4), `talk` (2), `sing` (2: chin up, eyes shut, the microphone up
 * beside his chin, the free arm out wide), `achoo` (2: the big breath with
 * the head back, then forward into a sneeze cloud in front of his nose; the
 * helmet jumps up 6 px — at 2 fps a 1000 ms `animate` plays breath, then
 * sneeze).
 *  - `dad` only: `trousers` (2), `trouserstalk` (2) and `trouserswalk` (4):
 *    his ripped gold trousers held up in front of him by their
 *    waistband (§6.8 RRRIP row 9: `animate('dad', 'trouserswalk')` while he comes
 *    down, then `animate('dad', 'trousers', { talk: 'trouserstalk' })`
 *    for rows 10–12, and `animate('dad', null)` when he hands them over).
 *  - `dad-viking` only: `shy` (2: stage fright — knees knocking, hunched,
 *    the microphone clutched across his chest; the actor's `stance` picks
 *    it while `c3DadReady && !c3DadWatered`) and `shytalk` (2: the same,
 *    talking: `animate('dad', 'shy', { talk: 'shytalk' })` keeps him shaking
 *    while he speaks).
 *
 * Each set is drawn in a `DAD_W` × `DAD_H` (100 × 172) frame and cropped to
 * its own height (`DAD_SET_H`: 142 and 160), at base scale 1.0 — at most
 * 100 px wide, horns included, so on the roof his actor hotspot stays
 * between Mr Bellows' and Mrs Twigg's (spec §2.8). The feet stand at the
 * bottom centre. The markup has no fixed ids (all ids are per frame).
 */

export const DAD_W = 100;
/** The frame he is drawn in; each set is cropped to its own height. */
export const DAD_H = 172;
/** Each set's frame height: `dad` up to the shower cap (and its little jump
 *  in `achoo`), `dad-viking` up to the horns (and the helmet's 6 px jump). */
export const DAD_SET_H: Record<'dad' | 'dad-viking', number> = { dad: 142, 'dad-viking': 160 };
/** The empty frame above his head in idle, per texture set, for the actor's
 *  `headroom` (his lines start just above the cap, or the horns). */
export const DAD_HEADROOM: Record<string, number> = { dad: 3, 'dad-viking': 6 };

const W = DAD_W;
const H = DAD_H;
const CX = W / 2;
const SOLE = H - 2;
const ANKLE = SOLE - 6;
const THIGH = 20;
const SHIN = 19;
const UPPER = 17;
const FORE = 16;
const TORSO = 44;

/** Dad's skin, as in the cameo (`art/bedroom.ts`). */
export const DAD_SKIN = '#f8d2b4';
const SKIN_SH = '#dea486';
const FLUSH = '#f58e92';
const STUBBLE = '#a8806a';
const HAIR = '#7a4a24';
const HAIR_SH = '#55321a';
const HAIR_HI = '#a8703c';
const CAP = '#f08ab8';
const CAP_SH = '#cc6596';
const FRILL = '#f6a6cc';
const ROBE = '#f4f4f8';
const ROBE_SH = '#c8ccd8';
const ROBE_DK = '#a8adbd';
const LOOP = '#b9c4d2';
/** The robe's cool cel shadow (away from the light: his left in the
 *  front view, his back in the side view; under the arms and the belt,
 *  the hem's inner fold) and its highlight (the shoulder, the front). */
const ROBE_CEL = '#c8d2df';
const ROBE_HI = '#ffffff';
const SLIPPER = '#f590c0';
const SLIPPER_SH = '#cf6a9c';
const SLIPPER_HI = '#ffd0e6';
const CHROME = '#c8c8d0';
const CHROME_SH = '#8e8e9a';
const CHROME_HI = '#f4f4fa';
const FOAM_LINE = '#9ab4c8';
/** Two hours of hot shower (`dad` only): his hands are pinker, a little
 *  purple, and VERY wrinkly — bold dark creases across every finger, so
 *  they read at game size (Wanda: "Your fingers look like raisins!"). */
const RAISIN = '#ee9fb6';
const WRINKLE = '#6a2c3a';
const VEST = '#fbfaf4';
const VEST_SH = '#d8d4c4';
const WOOL = '#f0bc30';
const WOOL_SH = '#c48a1c';
const WOOL_DK = '#9a6612';
const WOOL_HI = '#ffe07a';
const PATCH = '#f28bb8';
const PATCH_SH = '#c8608e';
const METAL = '#a6aeb8';
const METAL_SH = '#6e7682';
const METAL_HI = '#e4e8ee';
const HORN = '#f2ecd8';
const HORN_SH = '#cdbf98';
/** His old gold trousers (the foundation's item icons use the same golds). */
const GOLD = '#f2c230';
const GOLD_DARK = '#c8901a';
const GOLD_LIGHT = '#fff0a0';
const HOLE = '#3a2438';

type View = 'front' | 'back' | 'side';
type DMouth = 'smile' | 'a' | 'e' | 'o' | 'wide' | 'shy' | 'ah' | 'choo';
type DEyes = 'open' | 'shut' | 'squeeze' | 'wide';
type Free = 'hang' | 'open' | 'wide' | 'clutch' | 'up' | 'grip';

interface Look {
  viking: boolean;
}

interface DPose {
  hip: Pt;
  legs: [LegJ, LegJ];
  breath: number;
  /** Side: [far, near]; front/back: [screen-left, screen-right]. The near
   *  (side) or screen-right (front) hand holds the microphone. */
  hands: [Pt, Pt];
  /** The free hand: hanging open, open palm out, flung out wide, clutched
   *  to the chest, thrown up (the sneeze's breath), or gripping (the ripped
   *  trousers' waistband). */
  free: Free;
  /** The free open hand's fingers point this way (radians), palm to us —
   *  else they follow the arm. */
  freeAng?: number;
  /** Holding up the ripped gold trousers in both hands (`dad` only). */
  trousers?: boolean;
  /** Direction of the microphone's handle from the fist (radians). */
  micAng: number;
  mouth: DMouth;
  eyes: DEyes;
  /** Pupils sideways / up, -1..1. */
  look: Pt;
  brows: number;
  tilt: number;
  headDy: number;
  /** Side view: the head this far forward. */
  headDx: number;
  /** The helmet (or cap) lifted off his head (the sneeze). */
  hatDy: number;
  /** Shy: the knees knock together, by this much. */
  knock: number;
  cloud: boolean;
  /** The robe's hem swings toward the stepping leg (walk). */
  hemSway: number;
  /** Shoulders hunched up (shy). */
  hunch: number;
}

// ---- props --------------------------------------------------------------------------

/** The unscrewed chrome shower head, held like a microphone: the handle from
 *  `g` along `ang`, the round head (holes facing the way he sings) at its end. */
function showerHead(g: Pt, ang: number, isFar = false): string {
  const c = isFar ? far(CHROME) : CHROME;
  const butt = toward(g, ang + Math.PI, 5);
  const neck = toward(g, ang, 11);
  const head = toward(g, ang, 15);
  const deg = (ang * 180) / Math.PI;
  return (
    seg(butt, neck, INK, 5.4) +
    seg(butt, neck, c, 3.2) +
    seg(toward(butt, ang - Math.PI / 2, 0.8), toward(neck, ang - Math.PI / 2, 0.8), CHROME_HI, 0.9) +
    // The hose thread at the butt end.
    seg(toward(butt, ang, 0.6), toward(butt, ang, 2.4), CHROME_SH, 3.4, 'butt') +
    // The head: a disc seen a little from the side, its holes.
    ellipse(head[0], head[1], 6.6, 4.4, { fill: c, stroke: INK, sw: 1.5, extra: `transform="rotate(${r1(deg + 90)} ${P(head)})"` }) +
    ellipse(head[0], head[1], 4.6, 2.8, { fill: CHROME_SH, extra: `transform="rotate(${r1(deg + 90)} ${P(head)})"` }) +
    [[-2.2, 0], [0, -1], [2.2, 0], [0, 1], [0, 0]].map(([u, v]) => {
      const q = toward(toward(head, ang + Math.PI / 2, u), ang, v * 0.8);
      return circle(q[0], q[1], 0.45, { fill: INK });
    }).join('') +
    ellipse(head[0], head[1], 2.4, 1.2, { fill: CHROME_HI, opacity: 0.8, extra: `transform="rotate(${r1(deg + 90)} ${P(toward(head, ang + Math.PI / 2, -2.4))})"` })
  );
}

/** A finger: a fat round stroke from `a` to `b`, with three bold raisin
 *  creases across it when `raisin`. */
function finger(a: Pt, b: Pt, w: number, skin: string, raisin: boolean): string {
  let s = seg(a, b, INK, w + OUT * 1.6) + seg(a, b, skin, w);
  if (raisin) {
    const ang = dirOf(a, b);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = ang + Math.PI / 2;
    for (const t of [0.3, 0.56, 0.82]) {
      const c = toward(a, ang, len * t);
      // A bent crease right across the finger.
      const l = toward(c, n, w * 0.5);
      const r = toward(c, n, -w * 0.5);
      const m = toward(c, ang, w * 0.34);
      s += path(`M${P(l)}Q${P(m)} ${P(r)}`, { stroke: WRINKLE, sw: 1.3 });
    }
  }
  return s;
}

/** His big hand, open, fingers fanning out along `ang` (the thumb on side
 *  `thumb`). Raisin hands (`dad`) are bigger, with fat sausage fingers
 *  spread wide, so every crease shows. */
function bigHand(p: Pt, ang: number, r: number, skin: string, raisin: boolean, thumb = 1): string {
  let s = '';
  // Raisin fingers: longer and fatter, fanned wide so each one shows apart.
  const spread = raisin ? [-0.8, -0.27, 0.27, 0.8] : [-0.5, -0.17, 0.17, 0.5];
  const fw = r * (raisin ? 0.76 : 0.72);
  const reach = raisin ? 2.4 : 2.05;
  const pr = raisin ? 0.86 : 1;
  const fingers = spread.map((da) => {
    const a = ang + da;
    return [toward(p, a, r * (raisin ? 0.7 : 0.5)), toward(p, a, r * (reach - Math.abs(da) * 0.5))] as [Pt, Pt];
  });
  const th: [Pt, Pt] = raisin ? [toward(p, ang + thumb * 1.4, r * 0.6), toward(p, ang + thumb * 1.5, r * 1.55)] : [toward(p, ang + thumb * 1.15, r * 0.5), toward(p, ang + thumb * 1.3, r * 1.45)];
  // Ink under all fingers first, so they merge into the palm.
  for (const [a, b] of [...fingers, th]) s += seg(a, b, INK, fw + OUT * 1.6);
  s += ellipse(p[0], p[1], r * pr, r * 0.92 * pr, { fill: skin, stroke: INK, sw: OUT, extra: `transform="rotate(${r1((ang * 180) / Math.PI)} ${P(p)})"` });
  for (const [a, b] of [...fingers, th]) s += finger(a, b, fw, skin, raisin);
  s += ellipse(p[0], p[1], r * 0.78 * pr, r * 0.7 * pr, { fill: skin, extra: `transform="rotate(${r1((ang * 180) / Math.PI)} ${P(p)})"` });
  if (raisin) {
    // The palm is wrinkly too.
    for (const k of [-0.25, 0.2]) {
      s += path(`M${P(toward(toward(p, ang, r * k), ang + Math.PI / 2, -r * 0.55))}Q${P(toward(p, ang, r * (k + 0.3)))} ${P(toward(toward(p, ang, r * k), ang + Math.PI / 2, r * 0.55))}`, { stroke: WRINKLE, sw: 1.2, opacity: 0.85 });
    }
  }
  return s;
}

/** His big fist round the microphone's handle (`ang` = the handle's
 *  direction): four fingers wrapped round it, each wrinkled. */
function micFist(p: Pt, ang: number, r: number, skin: string, raisin: boolean, toward_: number): string {
  // The fingers lie across the handle, stacked along it; `toward_` (+1/-1)
  // is the side they wrap round to (the viewer's side). All ink goes under
  // all skin, so the fist stays skin-coloured with thin gaps between fingers.
  const n = ang + Math.PI / 2;
  const rot = `transform="rotate(${r1((ang * 180) / Math.PI)} ${P(p)})"`;
  let s = ellipse(p[0], p[1], r * 1.05, r * 1.15, { fill: skin, stroke: INK, sw: OUT, extra: rot });
  const fw = r * (raisin ? 0.56 : 0.5);
  const segs: Array<[Pt, Pt]> = [];
  for (let i = 0; i < 4; i++) {
    const c = toward(p, ang, r * (0.66 - i * 0.44));
    segs.push([toward(c, n, -toward_ * r * 0.1), toward(c, n, toward_ * r * (raisin ? 1.15 : 1.0))]);
  }
  for (const [a, b] of segs) s += seg(a, b, INK, fw + 2.2);
  for (const [a, b] of segs) s += seg(a, b, skin, fw);
  for (let i = 0; i < 3; i++) {
    const c = toward(p, ang, r * (0.44 - i * 0.44));
    s += seg(toward(c, n, toward_ * r * 0.25), toward(c, n, toward_ * r * 1.05), INK, 0.7);
  }
  if (raisin) {
    for (const [a, b] of segs) {
      for (const t of [0.42, 0.68, 0.92]) {
        const q = toward(a, dirOf(a, b), Math.hypot(b[0] - a[0], b[1] - a[1]) * t);
        s += seg(toward(q, ang, -fw * 0.5), toward(q, ang, fw * 0.5), WRINKLE, 1.2);
      }
    }
  }
  return s;
}

/** The ripped gold trousers held up by their waistband (`dad`, §6.8): the
 *  seat toward us with a big zigzag hole in it, loose threads, a sparkle.
 *  `l`/`r`: the waistband's ends (in his fists); `k` squeezes them
 *  sideways (seen from the side); `sway` swings the legs. */
function rippedTrousers(l: Pt, r: Pt, k: number, sway: number, id: string): string {
  const c: Pt = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
  const sc = 1.35;
  // The icon's shape (art/c3icons.ts): waist ±10 at y -16, the legs apart
  // from the crotch at y -2, hems ±17 at y 17.
  const at = ([x, y]: Pt): Pt => [c[0] + (x + (y > -2 ? sway * (y + 2) / 19 : 0)) * sc * k, c[1] + (y + 16) * sc];
  const outline: Pt[] = [[-10, -16], [10, -16], [11, -10], [17, 14], [15.6, 17], [4, 17], [0, -2], [-4, 17], [-15.6, 17], [-17, 14], [-11, -10]];
  const d = `M${outline.map((q) => P(at(q))).join('L')}Z`;
  const s: string[] = [];
  s.push(`<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: GOLD }));
  s.push(
    clipped(
      id,
      path(`M${P(at([4, -16]))}L${P(at([12, -16]))}L${P(at([19, 18]))}L${P(at([8, 18]))}Z`, { fill: GOLD_DARK }) +
        path(`M${P(at([-9, -9]))}L${P(at([-14, 15]))}`, { stroke: GOLD_LIGHT, sw: 2.2, opacity: 0.9 }) +
        path(`M${P(at([7, -8]))}L${P(at([11, 12]))}`, { stroke: GOLD_LIGHT, sw: 1.2, opacity: 0.6 })
    )
  );
  s.push(path(d, { stroke: INK, sw: OUT }));
  // The waistband and the hems.
  s.push(path(`M${P(at([-10, -16]))}L${P(at([10, -16]))}L${P(at([10.4, -13.6]))}L${P(at([-10.4, -13.6]))}Z`, { fill: GOLD_DARK, stroke: INK, sw: 1.2 }));
  // RRRIP: the zigzag hole in the seat, dark inside, threads at its edge.
  const hole: Pt[] = [[-7.4, -10.4], [-4.6, -7.8], [-2.8, -11.4], [-1, -7.6], [1.8, -10.6], [3.6, -6.8], [6.6, -8.8], [5.6, -4.4], [7.6, -1.6], [3.8, -1.6], [2.8, 2], [0, -0.8], [-2, 2.8], [-3.8, -0.8], [-6.6, 1], [-6.6, -2.6], [-9.2, -3.6], [-6.4, -6.2]];
  s.push(path(`M${hole.map((q) => P(at(q))).join('L')}Z`, { fill: HOLE, stroke: INK, sw: 1.3 }));
  s.push(path(`M${P(at([-5, -5.4]))}Q${P(at([-1, -3.4]))} ${P(at([3, -5.6]))}`, { stroke: '#5a3a58', sw: 1.2 }));
  s.push(path(`M${P(at([-7.4, -10.4]))}q${r1(-1.6 * k)} -1 ${r1(-1.8 * k)} -3M${P(at([7.6, -1.6]))}q${r1(2.4 * k)} 0.8 ${r1(2.6 * k)} 2.8M${P(at([-2, 2.8]))}q0 2.6 ${r1(-1.8 * k)} 3.6`, { stroke: GOLD_DARK, sw: 1 }));
  // A sparkle on the shiny gold.
  const sp = at([-12, 9]);
  s.push(path(`M${r1(sp[0])} ${r1(sp[1] - 2.6)}L${r1(sp[0] + 0.7)} ${r1(sp[1] - 0.7)}L${r1(sp[0] + 2.6)} ${r1(sp[1])}L${r1(sp[0] + 0.7)} ${r1(sp[1] + 0.7)}L${r1(sp[0])} ${r1(sp[1] + 2.6)}L${r1(sp[0] - 0.7)} ${r1(sp[1] + 0.7)}L${r1(sp[0] - 2.6)} ${r1(sp[1])}L${r1(sp[0] - 0.7)} ${r1(sp[1] - 0.7)}Z`, { fill: '#ffffff' }));
  return s.join('');
}

// ---- head ---------------------------------------------------------------------------

const FACE: Pt[] = [
  [0, -16.4],
  [10.6, -14.6],
  [15.8, -7],
  [17, 2],
  [15.2, 10.4],
  [9.6, 15.8],
  [0, 17.6],
  [-9.6, 15.8],
  [-15.2, 10.4],
  [-17, 2],
  [-15.8, -7],
  [-10.6, -14.6],
];

interface HeadP {
  mouth: DMouth;
  eyes: DEyes;
  look: Pt;
  brows: number;
  hatDy: number;
}

/** A messy brown tuft of hair (a few pointed locks) at `x, y`, flicking out
 *  along `ang`. */
function tuft(x: number, y: number, ang: number, size: number): string {
  const pts: Pt[] = [];
  const locks = 3;
  for (let i = 0; i <= locks * 2; i++) {
    const t = i / (locks * 2);
    const a = ang - 0.9 + t * 1.8;
    const rr = i % 2 ? size * 0.45 : size;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  const d = `M${r1(x)} ${r1(y)}L${pts.map(P).join('L')}Z`;
  return path(d, { fill: HAIR, stroke: INK, sw: 1.2 }) + path(`M${r1(x)} ${r1(y)}L${P(pts[2])}`, { stroke: HAIR_HI, sw: 0.8 });
}

/** The pink shower cap: a puffy elastic dome, gathered into a frilled
 *  edge at `edge` (head-local y). `w` = half-width at the edge. */
function capArt(edge: number, w: number, top: number, id: string, back = false): string {
  const d = blob([
    [-w, edge],
    [-w - 1.6, edge - 7],
    [-w + 1, edge - 14],
    [-w * 0.55, top + 2.4],
    [0, top],
    [w * 0.55, top + 2.4],
    [w - 1, edge - 14],
    [w + 1.6, edge - 7],
    [w, edge],
  ]);
  let s = `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`;
  s += path(d, { fill: CAP });
  s += clipped(
    id,
    ellipse(w * 0.55, edge - 6, w * 0.6, 14, { fill: CAP_SH }) +
      // Gathers of the elastic plastic.
      path(`M${r1(-w * 0.7)} ${r1(edge - 3)}Q${r1(-w * 0.5)} ${r1(edge - 10)} ${r1(-w * 0.2)} ${r1(edge - 14)}M${r1(-w * 0.1)} ${r1(edge - 2)}Q${r1(0)} ${r1(edge - 9)} ${r1(w * 0.18)} ${r1(edge - 15)}M${r1(w * 0.45)} ${r1(edge - 2)}Q${r1(w * 0.52)} ${r1(edge - 8)} ${r1(w * 0.62)} ${r1(edge - 12)}`, { stroke: CAP_SH, sw: 1 })
  );
  s += path(d, { stroke: INK, sw: OUT });
  if (!back) {
    // Shine, like the cameo's.
    s += circle(-w * 0.42, top + 6, 1.7, { fill: '#ffffff', opacity: 0.85 });
    s += ellipse(-w * 0.2, top + 4, 3.4, 1.4, { fill: '#ffffff', opacity: 0.45, extra: `transform="rotate(-14 ${r1(-w * 0.2)} ${r1(top + 4)})"` });
  }
  // The frill: scallops along the edge.
  const n = 7;
  let f = `M${r1(-w - 1)} ${r1(edge - 1.4)}`;
  for (let i = 0; i < n; i++) {
    const x0 = -w - 1 + ((2 * w + 2) * i) / n;
    const x1 = -w - 1 + ((2 * w + 2) * (i + 1)) / n;
    f += `Q${r1((x0 + x1) / 2)} ${r1(edge + 4.2)} ${r1(x1)} ${r1(edge - 1.4)}`;
  }
  f += `Q${r1(0)} ${r1(edge - 3.4)} ${r1(-w - 1)} ${r1(edge - 1.4)}Z`;
  s += path(f, { fill: FRILL, stroke: INK, sw: 1.3 });
  return s;
}

/** The horned helmet, sitting on the cap: its rim at `rim`, the dome up to
 *  `rim - 17`; side view when `side` (the horns point forward and back). */
export function helmet(rim: number, side: boolean, id: string): string {
  const s: string[] = [];
  const top = rim - 16.6;
  const hornFront = (sg: number, isFar: boolean): string => {
    // A cream horn out of the helmet's side, curving out and up to a point.
    const base: Pt = [sg * 13.6, rim - 6];
    const pts: Pt[] = side
      ? sg > 0
        ? [[8, rim - 9.4], [15.4, rim - 14.6], [19.6, rim - 24.6], [17.6, rim - 31.4], [15.4, rim - 23.6], [11, rim - 16], [6.6, rim - 13.4]]
        : [[-7, rim - 11], [-14, rim - 16.6], [-17.6, rim - 26], [-15.4, rim - 31], [-13, rim - 23.4], [-9, rim - 18.6], [-5.6, rim - 15.4]]
      : [
          [base[0], base[1] + 3.4],
          [sg * 21, rim - 9],
          [sg * 25.6, rim - 19],
          [sg * 24, rim - 28.6],
          [sg * 21.4, rim - 19.4],
          [sg * 17, rim - 13],
          [sg * 12.4, rim - 11.6],
        ];
    const d = blob(pts);
    return path(d, { fill: isFar ? far(HORN) : HORN, stroke: INK, sw: 1.6 }) +
      path(`M${P(pts[1])}Q${P(pts[2])} ${P(pts[3])}`, { stroke: isFar ? far(HORN_SH) : HORN_SH, sw: 1.6 }) +
      // Ribs round the horn.
      path(`M${P(lerpP(pts[1], pts[5], 0.1))}L${P(lerpP(pts[1], pts[5], 0.9))}M${P(lerpP(pts[2], pts[4], 0.15))}L${P(lerpP(pts[2], pts[4], 0.85))}`, { stroke: HORN_SH, sw: 0.8 });
  };
  if (side) s.push(hornFront(-1, true));
  const d = side
    ? blob([[-14.6, rim], [-15.4, rim - 8], [-10, top + 2], [0, top], [10, top + 2.4], [15.6, rim - 7], [14.6, rim]])
    : blob([[-16.4, rim], [-16.6, rim - 8], [-11, top + 2], [0, top], [11, top + 2], [16.6, rim - 8], [16.4, rim]]);
  s.push(`<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: METAL }));
  s.push(clipped(id, ellipse(9, rim - 6, 9, 14, { fill: METAL_SH }) + ellipse(-6, top + 5, 5, 3, { fill: METAL_HI, opacity: 0.8 }) + path(`M0 ${r1(top)}V${r1(rim)}`, { stroke: METAL_SH, sw: 2.4 })));
  s.push(path(d, { stroke: INK, sw: OUT }));
  // The rim band with its rivets.
  const bw = side ? 15.6 : 17.2;
  s.push(path(`M${r1(-bw)} ${r1(rim - 3.4)}Q0 ${r1(rim - 5.4)} ${r1(bw)} ${r1(rim - 3.4)}L${r1(bw - 0.4)} ${r1(rim + 1.2)}Q0 ${r1(rim - 0.8)} ${r1(-bw + 0.4)} ${r1(rim + 1.2)}Z`, { fill: METAL_SH, stroke: INK, sw: 1.4 }));
  for (const x of side ? [-10, -3, 4, 11] : [-12, -6, 0, 6, 12]) s.push(circle(x, rim - 1.4 - (Math.abs(x) < 7 ? 0.5 : 0), 0.9, { fill: METAL_HI, stroke: INK, sw: 0.6 }));
  if (side) s.push(hornFront(1, false));
  else s.push(hornFront(-1, false), hornFront(1, false));
  return s.join('');
}

const lerpP = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** White shower foam: a cluster of round bubbles (one big, two small),
 *  drawn as one inked outline over a white fill so it reads as soap. */
function foam(x: number, y: number, rx: number, ry: number, seed: number): string {
  const k = seed % 2 ? 1 : -1;
  const bubbles: Array<[number, number, number]> = [
    [x, y, Math.min(rx, ry) * 0.92],
    [x + k * rx * 0.62, y - ry * 0.5, Math.min(rx, ry) * 0.55],
    [x - k * rx * 0.5, y + ry * 0.62, Math.min(rx, ry) * 0.5],
  ];
  const s: string[] = [];
  for (const [bx, by, br] of bubbles) s.push(circle(bx, by, br + 0.5, { fill: FOAM_LINE }));
  for (const [bx, by, br] of bubbles) s.push(circle(bx, by, br - 0.3, { fill: '#ffffff' }));
  s.push(circle(x - rx * 0.28, y - ry * 0.3, Math.min(rx, ry) * 0.28, { fill: '#e2f0fc' }));
  return s.join('');
}

/** Grandma's woolly gold beard (front): a fluffy knitted mass round his jaw
 *  under the mouth, with yarn loops; strings go up and hook over his ears. */
function beardFront(open: number): string {
  const s: string[] = [];
  // The yarn up to the ears.
  s.push(path('M-14.4 9Q-17.2 4 -16.4 -1.6M14.4 9Q17.2 4 16.4 -1.6', { stroke: INK, sw: 2.6 }) + path('M-14.4 9Q-17.2 4 -16.4 -1.6M14.4 9Q17.2 4 16.4 -1.6', { stroke: WOOL, sw: 1.3 }));
  const pts: Pt[] = [
    [-15.4, 6.6],
    [-12, 12.6 + open * 0.3],
    [-6.4, 13.6 + open],
    [0, 13.8 + open],
    [6.4, 13.6 + open],
    [12, 12.6 + open * 0.3],
    [15.4, 6.6],
    [16.4, 13],
    [13.6, 21],
    [7, 26.4],
    [0, 28.4],
    [-7, 26.4],
    [-13.6, 21],
    [-16.4, 13],
  ];
  s.push(path(blob(pts), { fill: WOOL, stroke: INK, sw: OUT }));
  // Knitted loops: little curls all over it.
  for (const [x, y] of [[-12, 16], [-7, 19], [-2, 22], [3, 21], [8, 18], [12, 15], [-9, 23.6], [0, 26], [8, 24], [-4, 17.4], [5, 16.2]] as Pt[]) {
    s.push(path(`M${r1(x - 1.6)} ${r1(y + 0.6)}q1.6 -2.6 3.2 0`, { stroke: WOOL_SH, sw: 1 }));
  }
  s.push(path('M-11 14Q-8 16 -5 15.4', { stroke: WOOL_HI, sw: 1.1 }));
  return s.join('');
}

function mouthFront(m: DMouth, y: number): string {
  switch (m) {
    case 'a':
      return path(`M-6 ${y - 0.6}Q0 ${y + 1} 6 ${y - 0.6}Q5 ${y + 5.4} 0 ${y + 5.8}Q-5 ${y + 5.4} -6 ${y - 0.6}Z`, { fill: '#7a2a2a', stroke: INK, sw: 1.4 }) +
        path(`M-5 ${y}Q0 ${y + 1.4} 5 ${y}L4.6 ${y + 1.4}Q0 ${y + 2.6} -4.6 ${y + 1.4}Z`, { fill: '#ffffff' }) + ellipse(0, y + 4.2, 2.6, 1.1, { fill: '#e8607a' });
    case 'e':
      return path(`M-6.4 ${y - 0.4}Q0 ${y + 2.4} 6.4 ${y - 0.4}Q4.6 ${y + 3.6} 0 ${y + 3.8}Q-4.6 ${y + 3.6} -6.4 ${y - 0.4}Z`, { fill: '#ffffff', stroke: INK, sw: 1.3 }) + path(`M-4.4 ${y + 1.4}H4.4`, { stroke: '#c8bcae', sw: 0.7 });
    case 'o':
      return ellipse(0, y + 2.6, 3.6, 4.4, { fill: '#7a2a2a', stroke: INK, sw: 1.4 }) + ellipse(0, y + 4.6, 2, 1.1, { fill: '#e8607a' });
    case 'wide':
      return path(`M-6.4 ${y - 1}Q0 ${y - 2} 6.4 ${y - 1}Q6 ${y + 8} 0 ${y + 8.6}Q-6 ${y + 8} -6.4 ${y - 1}Z`, { fill: '#7a2a2a', stroke: INK, sw: 1.5 }) +
        path(`M-5.2 ${y - 0.6}Q0 ${y - 1.4} 5.2 ${y - 0.6}L4.8 ${y + 0.8}Q0 ${y} -4.8 ${y + 0.8}Z`, { fill: '#ffffff' }) + ellipse(0, y + 6.4, 3, 1.4, { fill: '#e8607a' });
    case 'shy':
      // A wobbly, nervous little smile.
      return path(`M-5 ${y + 1}q1.6 -1.4 3.3 0t3.4 0t3.3 0`, { stroke: INK, sw: 1.5 });
    case 'ah':
      return ellipse(0, y + 2, 4.2, 4, { fill: '#7a2a2a', stroke: INK, sw: 1.4 }) + path(`M-3 ${y + 0.6}H3`, { stroke: '#ffffff', sw: 1.2 });
    case 'choo':
      return path(`M-5 ${y + 1}Q0 ${y - 2} 5 ${y + 1}Q2 ${y + 3} 0 ${y + 2.4}Q-2 ${y + 3} -5 ${y + 1}Z`, { fill: '#7a2a2a', stroke: INK, sw: 1.4 });
    default:
      // The big shy smile.
      return path(`M-7 ${y - 1}Q0 ${y + 5.6} 7 ${y - 1}`, { stroke: INK, sw: 1.7 }) +
        path(`M-7.8 ${y - 2.2}Q-7 ${y - 0.6} -6.2 ${y - 0.4}M7.8 ${y - 2.2}Q7 ${y - 0.6} 6.2 ${y - 0.4}`, { stroke: INK, sw: 1.1 }) +
        path(`M-3.6 ${y + 2}Q0 ${y + 3.6} 3.6 ${y + 2}`, { stroke: '#c8506a', sw: 0.9, opacity: 0.6 });
  }
}

function eyesFront(h: HeadP): string {
  const s: string[] = [];
  for (const x of [-6.4, 6.4]) {
    if (h.eyes === 'shut') s.push(path(`M${x - 3} 1Q${x} -2.6 ${x + 3} 1`, { stroke: INK, sw: 1.6 }));
    else if (h.eyes === 'squeeze') s.push(path(`M${x - 3} -1.4L${x + 2.6 * Math.sign(-x)} 0.4L${x + 3} -1.4`, { stroke: INK, sw: 1.6 }));
    else {
      const big = h.eyes === 'wide' ? 1.25 : 1;
      s.push(ellipse(x, 0.4, 2.7 * big, 3.1 * big, { fill: '#ffffff', stroke: INK, sw: 1.3 }));
      const px = x + h.look[0] * 0.9;
      const py = 0.8 + h.look[1] * 0.9;
      s.push(circle(px, py, 1.7 * (h.eyes === 'wide' ? 0.8 : 1), { fill: '#4a2e1a' }));
      s.push(circle(px + 0.6, py - 0.7, 0.55, { fill: '#ffffff' }));
    }
  }
  // Soft brown brows: kind, and up in the middle when worried.
  const b = h.brows;
  s.push(path(`M-10 ${-4.6 - b * 0.4}Q-6.6 ${-7.2 - b} -3 ${-5.4 - b * 1.4}`, { stroke: HAIR, sw: 2 }));
  s.push(path(`M10 ${-4.6 - b * 0.4}Q6.6 ${-7.2 - b} 3 ${-5.4 - b * 1.4}`, { stroke: HAIR, sw: 2 }));
  return s.join('');
}

function stubble(dots: Pt[]): string {
  return dots.map(([x, y]) => circle(x, y, 0.45, { fill: STUBBLE, opacity: 0.75 })).join('');
}

const STUBBLE_FRONT: Pt[] = [
  [-12.6, 9], [-11.4, 12.4], [-9, 14.6], [-5.6, 16.2], [-2, 16.8], [2, 16.8], [5.6, 16.2], [9, 14.6], [11.4, 12.4], [12.6, 9],
  [-10.4, 10.6], [-7.6, 13.4], [7.6, 13.4], [10.4, 10.6], [-3.6, 15.2], [0, 15.6], [3.6, 15.2],
];

function headFront(h: HeadP, lk: Look, puffy: boolean, id: (n: string) => string): string {
  const s: string[] = [];
  // Hair tufts behind the ears (the cap can't hold it all).
  s.push(tuft(-15.6, 5.4, Math.PI * 0.8, 6), tuft(15.6, 5.4, Math.PI * 0.2, 6));
  for (const x of [-16.6, 16.6]) {
    s.push(ellipse(x, 2, 3.4, 5, { fill: DAD_SKIN, stroke: INK, sw: OUT }));
    s.push(path(`M${x * 0.98} 0Q${x * 1.05} 2 ${x * 0.98} 4.6`, { stroke: SKIN_SH, sw: 1.3 }));
  }
  s.push(shaded(blob(FACE), DAD_SKIN, SKIN_SH, id('face'), 3.4, 1.2));
  if (puffy) {
    // Pink and puffy from two hours of hot shower.
    s.push(clipped(id('face'), ellipse(0, 5, 17, 13, { fill: FLUSH, opacity: 0.26 })));
  }
  s.push(stubble(STUBBLE_FRONT));
  // Round cheeks.
  for (const sg of [-1, 1]) s.push(ellipse(sg * 10.4, 6.6, puffy ? 5 : 4.2, puffy ? 3.8 : 3, { fill: FLUSH, opacity: puffy ? 0.6 : 0.42 }));
  s.push(eyesFront(h));
  // Temple tufts, under the frill.
  s.push(tuft(-14.4, -6, Math.PI * 0.86, 5), tuft(14.4, -6, Math.PI * 0.14, 5));
  if (lk.viking) s.push(beardFront(h.mouth === 'wide' || h.mouth === 'a' || h.mouth === 'o' ? 1.6 : 0));
  s.push(mouthFront(h.mouth, 10.6));
  // The big round nose.
  s.push(ellipse(0.4, 4.4, 4.4, 3.8, { fill: '#f6b8a0', stroke: INK, sw: 1.6 }));
  s.push(circle(-1.2, 3.2, 1.2, { fill: '#ffffff', opacity: 0.7 }));
  if (!lk.viking) {
    s.push(foam(-17.2, 2.4, 5, 4.4, 3), foam(17.2, 2.4, 5, 4.4, 5));
    s.push(foam(1.6, 6.4, 2.4, 1.9, 7));
  }
  s.push(group(capArt(-7.2, 17.6, -27.6, id('cap')), h.hatDy && !lk.viking ? `translate(0 ${r1(-h.hatDy * 0.4)})` : undefined));
  if (lk.viking) s.push(group(helmet(-14.6, false, id('helm')), h.hatDy ? `translate(0 ${r1(-h.hatDy)})` : undefined));
  return s.join('');
}

function headBack(lk: Look, hatDy: number, id: (n: string) => string): string {
  const s: string[] = [];
  for (const x of [-16.6, 16.6]) s.push(ellipse(x, 2, 3.4, 5, { fill: DAD_SKIN, stroke: INK, sw: OUT }));
  if (lk.viking) {
    // The beard's edge shows on both sides of his jaw.
    s.push(path(blob([[-15.6, 6], [-13.6, 20], [-8, 24], [-11, 12]]), { fill: WOOL, stroke: INK, sw: 1.4 }));
    s.push(path(blob([[15.6, 6], [13.6, 20], [8, 24], [11, 12]]), { fill: WOOL, stroke: INK, sw: 1.4 }));
  }
  s.push(shaded(blob(FACE), DAD_SKIN, SKIN_SH, id('skull'), 3.4, 1.2));
  // The nape: messy brown hair under the cap.
  const hair = blob([[-15.6, -6], [-16.4, 3], [-13, 9.6], [-8, 12.6], [-4, 10.6], [0, 13.4], [4, 10.6], [8, 12.6], [13, 9.6], [16.4, 3], [15.6, -6]]);
  s.push(path(hair, { fill: HAIR, stroke: INK, sw: OUT }));
  s.push(path('M-10 4l-1.6 5M-4 5l-0.6 5.6M3 5l0.6 5.4M9.6 4l1.6 5', { stroke: HAIR_SH, sw: 1 }));
  s.push(path('M-12 -2Q-9 3 -6 4', { stroke: HAIR_HI, sw: 1 }));
  s.push(tuft(-15.6, 6, Math.PI * 0.8, 5.4), tuft(15.6, 6, Math.PI * 0.2, 5.4));
  if (lk.viking) s.push(path('M-16.6 9Q-18.4 3 -16.4 -2M16.6 9Q18.4 3 16.4 -2', { stroke: INK, sw: 2.6 }) + path('M-16.6 9Q-18.4 3 -16.4 -2M16.6 9Q18.4 3 16.4 -2', { stroke: WOOL, sw: 1.3 }));
  else s.push(foam(-17.6, 2.6, 4.4, 4, 3), foam(17.6, 2.6, 4.4, 4, 5));
  s.push(group(capArt(-4, 18, -27.6, id('cap'), true), hatDy && !lk.viking ? `translate(0 ${r1(-hatDy * 0.4)})` : undefined));
  if (lk.viking) s.push(group(helmet(-14.6, false, id('helm')), hatDy ? `translate(0 ${r1(-hatDy)})` : undefined));
  return s.join('');
}

const PROFILE: Pt[] = [
  [-14.6, -3],
  [-12.6, -12.4],
  [-4, -17],
  [7, -15.6],
  [13.6, -9],
  [16, 0],
  [17, 8],
  [14, 14.6],
  [5, 18],
  [-4, 16.6],
  [-11, 11],
];

function headSide(h: HeadP, lk: Look, puffy: boolean, id: (n: string) => string): string {
  const s: string[] = [];
  s.push(tuft(-12.6, 8, Math.PI * 0.75, 6.4));
  s.push(shaded(blob(PROFILE), DAD_SKIN, SKIN_SH, id('face'), -3.4, 1.2));
  if (puffy) s.push(clipped(id('face'), ellipse(6, 6, 13, 12, { fill: FLUSH, opacity: 0.26 })));
  s.push(stubble([[3, 15.6], [6.6, 15.8], [10, 14.4], [12.6, 12.4], [4.4, 13], [8, 12.8], [0, 13.6], [-2.6, 11.6], [14, 9.6]]));
  s.push(ellipse(-2.6, 2, 3.4, 5, { fill: DAD_SKIN, stroke: INK, sw: OUT }));
  s.push(path('M-3.2 0Q-1 2 -3.2 4.6', { stroke: SKIN_SH, sw: 1.3 }));
  s.push(ellipse(6.4, 6.6, puffy ? 5 : 4.2, puffy ? 3.8 : 3, { fill: FLUSH, opacity: puffy ? 0.6 : 0.42 }));
  if (h.eyes === 'shut') s.push(path('M7.2 1Q9.8 -2.2 12.4 1', { stroke: INK, sw: 1.6 }));
  else if (h.eyes === 'squeeze') s.push(path('M7.2 -1.4L10.6 0.4L12.6 -1.6', { stroke: INK, sw: 1.6 }));
  else {
    const big = h.eyes === 'wide' ? 1.2 : 1;
    s.push(ellipse(9.8, 0.4, 2.3 * big, 3 * big, { fill: '#ffffff', stroke: INK, sw: 1.3 }));
    s.push(circle(10.8 + h.look[0] * 0.3, 0.8 + h.look[1] * 0.8, 1.5, { fill: '#4a2e1a' }));
    s.push(circle(11.3, 0.1, 0.5, { fill: '#ffffff' }));
  }
  s.push(path(`M5.6 ${-4.6 - h.brows * 0.4}Q9 ${-7.2 - h.brows} 13.4 ${-5.4 - h.brows * 1.2}`, { stroke: HAIR, sw: 2 }));
  s.push(tuft(-10.6, -6, Math.PI * 0.9, 5.4));
  if (lk.viking) {
    // The beard in profile, its yarn over the ear.
    s.push(path('M-1 8Q-4.4 3 -3 -2.6', { stroke: INK, sw: 2.6 }) + path('M-1 8Q-4.4 3 -3 -2.6', { stroke: WOOL, sw: 1.3 }));
    const open = h.mouth === 'wide' || h.mouth === 'a' || h.mouth === 'o' ? 1.6 : 0;
    const bp: Pt[] = [[-1.6, 7], [5, 12 + open * 0.4], [11, 13.4 + open], [16.6, 12.4 + open], [18.4, 17], [16, 24], [9, 28], [2, 26.4], [-3, 18]];
    s.push(path(blob(bp), { fill: WOOL, stroke: INK, sw: OUT }));
    for (const [x, y] of [[2, 18], [7, 21], [12, 19], [5, 25], [11, 24.6], [15, 16.6], [-0.4, 13]] as Pt[]) s.push(path(`M${r1(x - 1.6)} ${r1(y + 0.6)}q1.6 -2.6 3.2 0`, { stroke: WOOL_SH, sw: 1 }));
  }
  // The mouth.
  const my = 10.6;
  if (h.mouth === 'a' || h.mouth === 'ah') s.push(path(`M10 ${my}Q14 ${my + 0.4} 17 ${my - 0.6}Q16.4 ${my + 5} 13.4 ${my + 5.4}Q10.4 ${my + 4.4} 10 ${my}Z`, { fill: '#7a2a2a', stroke: INK, sw: 1.3 }));
  else if (h.mouth === 'o') s.push(ellipse(15, my + 2.4, 2.4, 3.8, { fill: '#7a2a2a', stroke: INK, sw: 1.3 }));
  else if (h.mouth === 'wide') s.push(path(`M9.4 ${my - 1}Q14 ${my - 1} 17.6 ${my - 2}Q17.8 ${my + 7} 13.4 ${my + 8}Q9.6 ${my + 6.4} 9.4 ${my - 1}Z`, { fill: '#7a2a2a', stroke: INK, sw: 1.4 }) + path(`M10 ${my - 0.4}Q14 ${my - 0.4} 17.2 ${my - 1.4}L17 ${my + 0.4}Q14 ${my + 1} 10.2 ${my + 1}Z`, { fill: '#ffffff' }));
  else if (h.mouth === 'e') s.push(path(`M10 ${my}Q14 ${my + 1.4} 17 ${my}Q16 ${my + 3.4} 13.4 ${my + 3.6}Q10.6 ${my + 3} 10 ${my}Z`, { fill: '#ffffff', stroke: INK, sw: 1.2 }));
  else if (h.mouth === 'shy') s.push(path(`M10.4 ${my + 1}q1.6 -1.2 3.2 0t3.2 0`, { stroke: INK, sw: 1.4 }));
  else if (h.mouth === 'choo') s.push(path(`M11 ${my + 1}Q14 ${my - 1.6} 17 ${my}Q15 ${my + 2.6} 11 ${my + 1}Z`, { fill: '#7a2a2a', stroke: INK, sw: 1.3 }));
  else s.push(path(`M9.6 ${my - 0.4}Q13.6 ${my + 4.4} 17 ${my - 1}`, { stroke: INK, sw: 1.6 }));
  // The big round nose, sticking out.
  s.push(ellipse(17.4, 3.6, 4.6, 4, { fill: '#f6b8a0', stroke: INK, sw: 1.6 }));
  s.push(circle(16.4, 2.2, 1.2, { fill: '#ffffff', opacity: 0.7 }));
  if (!lk.viking) {
    s.push(foam(-2.6, 2.6, 4.4, 4.2, 3));
    s.push(foam(20.6, 5.6, 2.4, 1.9, 7));
  }
  s.push(group(capArt(-7, 17.4, -27.6, id('cap')), h.hatDy && !lk.viking ? `translate(0 ${r1(-h.hatDy * 0.4)})` : undefined));
  if (lk.viking) s.push(group(helmet(-14.6, true, id('helm')), h.hatDy ? `translate(0 ${r1(-h.hatDy)})` : undefined));
  return s.join('');
}

/** The sneeze: a white cloud with spray, in front of the face (head-local). */
function sneezeCloud(side: boolean): string {
  const s: string[] = [];
  // In front of his nose and mouth (the eyes squeezed shut above it).
  const cx = side ? 25 : 0;
  const cy = side ? 10 : 10;
  if (side) {
    s.push(path(puff(cx, cy, 10, 8, 7, 11, 0.3), { fill: '#ffffff', stroke: FOAM_LINE, sw: 1.2, opacity: 0.95 }));
    s.push(path(puff(cx + 5, cy - 6, 4.6, 3.8, 5, 12, 0.3), { fill: '#ffffff', stroke: FOAM_LINE, sw: 1, opacity: 0.95 }));
  } else {
    s.push(path(puff(-9, cy + 1, 7, 5.4, 6, 11, 0.3), { fill: '#ffffff', stroke: FOAM_LINE, sw: 1.2, opacity: 0.95 }));
    s.push(path(puff(9, cy + 1, 7, 5.4, 6, 13, 0.3), { fill: '#ffffff', stroke: FOAM_LINE, sw: 1.2, opacity: 0.95 }));
    s.push(path(puff(0, cy + 3, 8, 5.6, 6, 12, 0.3), { fill: '#ffffff', stroke: FOAM_LINE, sw: 1.2, opacity: 0.95 }));
  }
  // Spray lines and drops flying out (sideways and down in front).
  const dirs = side ? [-0.6, -0.2, 0.2, 0.6] : [-2.5, -1.9, -1.2, -0.65, -0.1];
  for (const a of dirs) {
    const from = side ? toward([cx, cy], a, 10.4) : toward([0, cy + 2], a + Math.PI / 2, 12);
    const to = toward(from, side ? a : a + Math.PI / 2, side ? 4.6 : 5);
    s.push(seg(from, to, FOAM_LINE, 1.2));
    s.push(circle(to[0] + Math.cos(a) * 2, to[1] + Math.sin(a) * 2, 0.9, { fill: '#cfe6f6', stroke: FOAM_LINE, sw: 0.5 }));
  }
  return s.join('');
}

// ---- body ---------------------------------------------------------------------------

/** The front: soft shoulders, a round tummy, relative to the hip. */
const BODY: Pt[] = [
  [-16, -44.6],
  [-8, -47],
  [0, -47.4],
  [8, -47],
  [16, -44.6],
  [20.4, -38],
  [21.6, -28],
  [23.4, -17],
  [22.6, -6.4],
  [18.6, 1.4],
  [10, 5.2],
  [0, 6],
  [-10, 5.2],
  [-18.6, 1.4],
  [-22.6, -6.4],
  [-23.4, -17],
  [-21.6, -28],
  [-20.4, -38],
];

/** Terry-cloth loops, scattered inside a clip. */
function terry(id: string, x0: number, y0: number, x1: number, y1: number, seed: number): string {
  let s = '';
  for (let y = y0; y < y1; y += 4.2) {
    for (let x = x0; x < x1; x += 4.6) {
      const h = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
      const v = h - Math.floor(h);
      if (v < 0.5) s += `M${r1(x + v * 3)} ${r1(y + v * 2)}a0.9 0.9 0 1 1 0.1 0`;
    }
  }
  return clipped(id, path(s, { stroke: LOOP, sw: 0.8, opacity: 0.85 }));
}

/** Chunky knit: V stitches in rows inside a clip. */
function knit(id: string, x0: number, y0: number, x1: number, y1: number, col = WOOL_SH): string {
  let s = '';
  let row = 0;
  for (let y = y0; y < y1; y += 3.4) {
    for (let x = x0 + (row % 2) * 1.6; x < x1; x += 3.4) s += `M${r1(x - 1.4)} ${r1(y - 1)}L${r1(x)} ${r1(y + 0.8)}L${r1(x + 1.4)} ${r1(y - 1)}`;
    row++;
  }
  return clipped(id, path(s, { stroke: col, sw: 0.8, opacity: 0.8 }));
}

/** The robe's front: from the shoulders over the tummy to a hem below the
 *  knees (with the knees under it). */
function robeFrontPts(p: DPose): Pt[] {
  const [l, r] = p.legs;
  const hip = p.hip;
  const k = 1 + p.breath * 0.015;
  const lift = p.breath * 0.8;
  const hem = hip[1] + 26;
  const sw = p.hemSway;
  const at = (x: number, y: number): Pt => [hip[0] + x * (y < 2 ? k : 1), hip[1] + y - (y < -30 ? lift : 0)];
  return [
    at(-16.6, -45),
    at(-8, -47.4),
    at(8, -47.4),
    at(16.6, -45),
    at(21, -38),
    at(22.4, -28),
    at(24, -17),
    at(23.6, -6),
    at(21.6, 4),
    [Math.max(r.knee[0] + 7, hip[0] + 21.6) + sw, hem - 1 - Math.max(0, sw) * 0.6],
    [hip[0] + 8 + sw, hem + 1.2],
    [hip[0] - 8 + sw, hem + 1.2],
    [Math.min(l.knee[0] - 7, hip[0] - 21.6) + sw, hem - 1 - Math.max(0, -sw) * 0.6],
    at(-21.6, 4),
    at(-23.6, -6),
    at(-24, -17),
    at(-22.4, -28),
    at(-21, -38),
  ];
}

/** The `dad` torso: the bathrobe, front (or back). */
function robeFront(p: DPose, back: boolean, id: (n: string) => string): string {
  const hip = p.hip;
  const d = blob(robeFrontPts(p));
  const s: string[] = [];
  s.push(`<defs><clipPath id="${id('robe')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: ROBE }));
  s.push(
    clipped(
      id('robe'),
      // The cel shadow: down his left side (a band, then the darker edge),
      // under both arms, below the belt and along the hem.
      path(`M${r1(hip[0] + 11)} ${r1(hip[1] - 50)}Q${r1(hip[0] + 15)} ${r1(hip[1] - 14)} ${r1(hip[0] + 10)} ${r1(hip[1] + 30)}L${r1(hip[0] + 30)} ${r1(hip[1] + 30)}L${r1(hip[0] + 30)} ${r1(hip[1] - 50)}Z`, { fill: ROBE_CEL }) +
        ellipse(hip[0] + 22, hip[1] - 12, 9, 40, { fill: ROBE_SH }) +
        ellipse(hip[0] - 21, hip[1] - 30, 4, 9, { fill: ROBE_CEL }) +
        ellipse(hip[0] + 21, hip[1] - 30, 4, 9, { fill: ROBE_SH }) +
        path(`M${r1(hip[0] - 26)} ${r1(hip[1] - 2)}Q${r1(hip[0])} ${r1(hip[1] + 3)} ${r1(hip[0] + 26)} ${r1(hip[1] - 2)}L${r1(hip[0] + 26)} ${r1(hip[1] + 5)}Q${r1(hip[0])} ${r1(hip[1] + 9)} ${r1(hip[0] - 26)} ${r1(hip[1] + 5)}Z`, { fill: ROBE_CEL }) +
        path(`M${r1(hip[0] - 26)} ${r1(hip[1] + 18)}Q${r1(hip[0])} ${r1(hip[1] + 24)} ${r1(hip[0] + 26)} ${r1(hip[1] + 18)}L${r1(hip[0] + 26)} ${r1(hip[1] + 30)}L${r1(hip[0] - 26)} ${r1(hip[1] + 30)}Z`, { fill: ROBE_SH }) +
        // The light on his right shoulder and down the front of that side.
        ellipse(hip[0] - 13, hip[1] - 43, 6.4, 3, { fill: ROBE_HI }) +
        path(`M${r1(hip[0] - 19)} ${r1(hip[1] - 36)}Q${r1(hip[0] - 20)} ${r1(hip[1] - 20)} ${r1(hip[0] - 18)} ${r1(hip[1] - 10)}`, { stroke: ROBE_HI, sw: 2.2 }) +
        // Soft folds down the skirt of the robe.
        path(`M${r1(hip[0] - 12)} ${r1(hip[1] + 6)}Q${r1(hip[0] - 13 + p.hemSway)} ${r1(hip[1] + 16)} ${r1(hip[0] - 11 + p.hemSway)} ${r1(hip[1] + 26)}M${r1(hip[0] + 13)} ${r1(hip[1] + 6)}Q${r1(hip[0] + 14 + p.hemSway)} ${r1(hip[1] + 16)} ${r1(hip[0] + 13 + p.hemSway)} ${r1(hip[1] + 26)}`, { stroke: ROBE_SH, sw: 1.3 })
    ) + terry(id('robe'), hip[0] - 26, hip[1] - 52, hip[0] + 26, hip[1] + 30, 1)
  );
  s.push(path(d, { stroke: INK, sw: OUT }));
  const ny = hip[1] - 47.4 - p.breath * 0.8;
  if (back) {
    // The collar's roll round the back of the neck; the belt's back.
    s.push(path(`M${r1(hip[0] - 13)} ${r1(ny + 2)}Q${r1(hip[0])} ${r1(ny + 7)} ${r1(hip[0] + 13)} ${r1(ny + 2)}L${r1(hip[0] + 12)} ${r1(ny - 1)}Q${r1(hip[0])} ${r1(ny + 3)} ${r1(hip[0] - 12)} ${r1(ny - 1)}Z`, { fill: ROBE, stroke: INK, sw: 1.4 }));
    s.push(path(`M${r1(hip[0] - 23.6)} ${r1(hip[1] - 7)}Q${r1(hip[0])} ${r1(hip[1] - 3)} ${r1(hip[0] + 23.6)} ${r1(hip[1] - 7)}L${r1(hip[0] + 23.4)} ${r1(hip[1] - 2)}Q${r1(hip[0])} ${r1(hip[1] + 2)} ${r1(hip[0] - 23.4)} ${r1(hip[1] - 2)}Z`, { fill: ROBE, stroke: INK, sw: 1.3 }));
    s.push(path(`M${r1(hip[0] - 22)} ${r1(hip[1] - 4.6)}Q${r1(hip[0])} ${r1(hip[1] - 1)} ${r1(hip[0] + 22)} ${r1(hip[1] - 4.6)}`, { stroke: ROBE_SH, sw: 1 }));
    return s.join('');
  }
  // The V of the lapels: his chest (a few hairs), the thick shawl collar.
  s.push(path(`M${r1(hip[0] - 7)} ${r1(ny + 1)}L${r1(hip[0])} ${r1(hip[1] - 24)}L${r1(hip[0] + 7)} ${r1(ny + 1)}Z`, { fill: DAD_SKIN, stroke: INK, sw: 1.2 }));
  s.push(path(`M${r1(hip[0] - 2)} ${r1(ny + 8)}l0.8 1.6M${r1(hip[0] + 1.4)} ${r1(ny + 11)}l-0.6 1.8M${r1(hip[0] - 0.6)} ${r1(ny + 14)}l0.6 1.6`, { stroke: HAIR, sw: 0.9 }));
  for (const sg of [-1, 1]) {
    const lp: Pt[] = [
      [hip[0] + sg * 7.6, ny - 0.6],
      [hip[0] + sg * 13, ny + 0.6],
      [hip[0] + sg * 7, hip[1] - 20],
      [hip[0] + sg * 1.4, hip[1] - 9],
      [hip[0] - sg * 0.6, hip[1] - 12],
      [hip[0] + sg * 1.2, hip[1] - 22],
    ];
    s.push(path(blob(lp), { fill: ROBE, stroke: INK, sw: 1.5 }));
    s.push(path(`M${r1(hip[0] + sg * 10)} ${r1(ny + 3)}Q${r1(hip[0] + sg * 7)} ${r1(hip[1] - 26)} ${r1(hip[0] + sg * 2.4)} ${r1(hip[1] - 13)}`, { stroke: ROBE_SH, sw: 1.2 }));
  }
  // The belt round his middle, tied in a bow.
  const by = hip[1] - 6;
  s.push(path(`M${r1(hip[0] - 23.4)} ${r1(by - 2.6)}Q${r1(hip[0])} ${r1(by + 2)} ${r1(hip[0] + 23.4)} ${r1(by - 2.6)}L${r1(hip[0] + 23)} ${r1(by + 2.4)}Q${r1(hip[0])} ${r1(by + 6.6)} ${r1(hip[0] - 23)} ${r1(by + 2.4)}Z`, { fill: ROBE, stroke: INK, sw: 1.3 }));
  s.push(path(`M${r1(hip[0] - 22)} ${r1(by + 0.4)}Q${r1(hip[0])} ${r1(by + 4.6)} ${r1(hip[0] + 22)} ${r1(by + 0.4)}`, { stroke: ROBE_SH, sw: 0.9 }));
  const bx = hip[0] + 4;
  const bcy = by + 2.4;
  s.push(path(`M${r1(bx)} ${r1(bcy)}l-1.6 13.4l3.6 0.6zM${r1(bx)} ${r1(bcy)}l3.4 12.4l3.2 -1.2z`, { fill: ROBE, stroke: INK, sw: 1.2 }));
  s.push(path(blob([[bx, bcy], [bx - 7.4, bcy - 4.4], [bx - 8, bcy + 2.6], [bx - 1, bcy + 1.4]]), { fill: ROBE, stroke: INK, sw: 1.2 }));
  s.push(path(blob([[bx, bcy], [bx + 7.4, bcy - 4.4], [bx + 8, bcy + 2.6], [bx + 1, bcy + 1.4]]), { fill: ROBE, stroke: INK, sw: 1.2 }));
  s.push(ellipse(bx, bcy, 2.2, 2, { fill: ROBE_SH, stroke: INK, sw: 1.1 }));
  // The soap's bump in his pocket (it shoots out in §6.7).
  s.push(path(`M${r1(hip[0] - 20)} ${r1(hip[1] + 3)}Q${r1(hip[0] - 13)} ${r1(hip[1] + 1.6)} ${r1(hip[0] - 7)} ${r1(hip[1] + 3)}L${r1(hip[0] - 7.4)} ${r1(hip[1] + 13)}Q${r1(hip[0] - 13.4)} ${r1(hip[1] + 14.4)} ${r1(hip[0] - 19.6)} ${r1(hip[1] + 13)}Z`, { fill: ROBE, stroke: INK, sw: 1.2 }));
  s.push(path(`M${r1(hip[0] - 18.4)} ${r1(hip[1] + 3.4)}q2.6 -3.4 5.4 0`, { fill: '#f6e86a', stroke: INK, sw: 1 }));
  return s.join('');
}

/** The cloak (`dad-viking`): the robe hanging from his shoulders behind
 *  him, to his calves; front view: it shows round his sides and between
 *  his legs. */
function capeBehind(p: DPose, id: (n: string) => string): string {
  const hip = p.hip;
  const sw = p.hemSway;
  const d = blob([
    [hip[0] - 15, hip[1] - 46],
    [hip[0] + 15, hip[1] - 46],
    [hip[0] + 25, hip[1] - 36],
    [hip[0] + 27.4, hip[1] - 8],
    [hip[0] + 28 + sw, hip[1] + 24],
    [hip[0] + 14 + sw, hip[1] + 30],
    [hip[0] + sw, hip[1] + 28.4],
    [hip[0] - 14 + sw, hip[1] + 30],
    [hip[0] - 28 + sw, hip[1] + 24],
    [hip[0] - 27.4, hip[1] - 8],
    [hip[0] - 25, hip[1] - 36],
  ]);
  return (
    `<defs><clipPath id="${id('cape')}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: ROBE_SH }) +
    clipped(id('cape'), path(`M${r1(hip[0] - 18)} ${r1(hip[1] - 20)}Q${r1(hip[0] - 20)} ${r1(hip[1])} ${r1(hip[0] - 16 + sw)} ${r1(hip[1] + 30)}M${r1(hip[0] + 18)} ${r1(hip[1] - 20)}Q${r1(hip[0] + 20)} ${r1(hip[1])} ${r1(hip[0] + 16 + sw)} ${r1(hip[1] + 30)}`, { stroke: ROBE_DK, sw: 1.4 })) +
    path(d, { stroke: INK, sw: OUT })
  );
}

/** The cloak from behind: all of his back, to the calves. */
function capeBack(p: DPose, id: (n: string) => string): string {
  const hip = p.hip;
  const sw = p.hemSway;
  const d = blob([
    [hip[0] - 15, hip[1] - 47],
    [hip[0] + 15, hip[1] - 47],
    [hip[0] + 24, hip[1] - 38],
    [hip[0] + 27, hip[1] - 10],
    [hip[0] + 27.4 + sw, hip[1] + 26],
    [hip[0] + 13 + sw, hip[1] + 31],
    [hip[0] + sw, hip[1] + 30],
    [hip[0] - 13 + sw, hip[1] + 31],
    [hip[0] - 27.4 + sw, hip[1] + 26],
    [hip[0] - 27, hip[1] - 10],
    [hip[0] - 24, hip[1] - 38],
  ]);
  return (
    `<defs><clipPath id="${id('capeb')}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: ROBE }) +
    clipped(
      id('capeb'),
      ellipse(hip[0] + 24, hip[1] - 8, 9, 44, { fill: ROBE_SH }) +
        path(`M${r1(hip[0] - 10)} ${r1(hip[1] - 30)}Q${r1(hip[0] - 12)} ${r1(hip[1])} ${r1(hip[0] - 9 + sw)} ${r1(hip[1] + 30)}M${r1(hip[0] + 10)} ${r1(hip[1] - 30)}Q${r1(hip[0] + 12)} ${r1(hip[1])} ${r1(hip[0] + 9 + sw)} ${r1(hip[1] + 30)}`, { stroke: ROBE_SH, sw: 1.4 })
    ) +
    terry(id('capeb'), hip[0] - 28, hip[1] - 50, hip[0] + 28, hip[1] + 32, 4) +
    path(d, { stroke: INK, sw: OUT }) +
    // The belt's bow at the neck, from behind: its knot.
    path(`M${r1(hip[0] - 12)} ${r1(hip[1] - 46)}Q${r1(hip[0])} ${r1(hip[1] - 42)} ${r1(hip[0] + 12)} ${r1(hip[1] - 46)}`, { stroke: ROBE_SH, sw: 1.4 })
  );
}

/** The vest and the top of the woolly trousers (`dad-viking`, front). */
function vikingFront(p: DPose, back: boolean, id: (n: string) => string): string {
  const hip = p.hip;
  const k = 1 + p.breath * 0.015;
  const lift = p.breath * 0.8;
  const body = BODY.map(([x, y]) => [hip[0] + x * k, hip[1] + y - (y < -30 ? lift : 0)] as Pt);
  const s: string[] = [];
  // The trousers' seat and waist (the legs are drawn as limbs).
  const tw = blob([[hip[0] - 21, hip[1] - 8], [hip[0] + 21, hip[1] - 8], [hip[0] + 21.6, hip[1] + 4], [hip[0] + 14, hip[1] + 12], [hip[0], hip[1] + 13], [hip[0] - 14, hip[1] + 12], [hip[0] - 21.6, hip[1] + 4]]);
  s.push(`<defs><clipPath id="${id('seat')}"><path d="${tw}"/></clipPath></defs>`);
  s.push(path(tw, { fill: WOOL }) + clipped(id('seat'), ellipse(hip[0] + 18, hip[1] + 2, 7, 12, { fill: WOOL_SH, opacity: 0.6 })) + knit(id('seat'), hip[0] - 24, hip[1] - 10, hip[0] + 24, hip[1] + 14));
  if (back) {
    // The pink knitted patch where the hole was.
    s.push(path(blob([[hip[0] - 9, hip[1] - 2], [hip[0] + 6, hip[1] - 3.4], [hip[0] + 9.6, hip[1] + 6], [hip[0] - 2, hip[1] + 10], [hip[0] - 10, hip[1] + 5]]), { fill: PATCH, stroke: INK, sw: 1.4 }));
    s.push(path(`M${r1(hip[0] - 7)} ${r1(hip[1] + 1)}l2 2l2 -2l2 2l2 -2l2 2M${r1(hip[0] - 6)} ${r1(hip[1] + 5)}l2 2l2 -2l2 2l2 -2`, { stroke: PATCH_SH, sw: 0.9 }));
    s.push(path(`M${r1(hip[0] - 9.4)} ${r1(hip[1] - 1)}l1.4 1.4M${r1(hip[0] + 8.6)} ${r1(hip[1] - 2)}l-1 1.6M${r1(hip[0] + 8.6)} ${r1(hip[1] + 6.4)}l-1.6 -0.6`, { stroke: INK, sw: 1 }));
  }
  s.push(path(tw, { stroke: INK, sw: OUT }));
  // The vest over the tummy, tucked in a little.
  const vest = body.filter(([, y]) => y < hip[1] + 3);
  const d = blob(vest);
  s.push(`<defs><clipPath id="${id('vest')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: VEST }));
  s.push(clipped(id('vest'), ellipse(hip[0] + 21, hip[1] - 18, 8, 30, { fill: VEST_SH }) + path(`M${r1(hip[0] - 26)} ${r1(hip[1] - 4)}Q${r1(hip[0])} ${r1(hip[1] + 2)} ${r1(hip[0] + 26)} ${r1(hip[1] - 4)}L${r1(hip[0] + 26)} ${r1(hip[1] + 6)}L${r1(hip[0] - 26)} ${r1(hip[1] + 6)}Z`, { fill: VEST_SH })));
  if (!back) {
    // The vest's deep scoop neck and arm holes: skin shows.
    const ny = hip[1] - 47.4 - lift;
    s.push(clipped(id('vest'), path(`M${r1(hip[0] - 9)} ${r1(ny - 2)}Q${r1(hip[0])} ${r1(ny + 12)} ${r1(hip[0] + 9)} ${r1(ny - 2)}Z`, { fill: DAD_SKIN, stroke: INK, sw: 1.2 }) +
      path(`M${r1(hip[0] - 22)} ${r1(ny + 2)}Q${r1(hip[0] - 15)} ${r1(ny + 10)} ${r1(hip[0] - 19)} ${r1(ny + 22)}L${r1(hip[0] - 26)} ${r1(ny + 22)}L${r1(hip[0] - 26)} ${r1(ny)}ZM${r1(hip[0] + 22)} ${r1(ny + 2)}Q${r1(hip[0] + 15)} ${r1(ny + 10)} ${r1(hip[0] + 19)} ${r1(ny + 22)}L${r1(hip[0] + 26)} ${r1(ny + 22)}L${r1(hip[0] + 26)} ${r1(ny)}Z`, { fill: DAD_SKIN, stroke: INK, sw: 1.2 })));
    s.push(path(`M${r1(hip[0] - 1.6)} ${r1(ny + 4)}l0.8 1.6M${r1(hip[0] + 1.4)} ${r1(ny + 5.6)}l-0.6 1.6`, { stroke: HAIR, sw: 0.9 }));
    // The tummy's round highlight.
    s.push(path(`M${r1(hip[0] - 17)} ${r1(hip[1] - 26)}Q${r1(hip[0] - 21)} ${r1(hip[1] - 15)} ${r1(hip[0] - 18)} ${r1(hip[1] - 6)}`, { stroke: '#ffffff', sw: 1.6, opacity: 0.8 }));
    s.push(path(`M${r1(hip[0] - 1.4)} ${r1(hip[1] - 10.6)}q1.4 1.4 2.8 0`, { stroke: VEST_SH, sw: 1 }));
  }
  s.push(path(d, { stroke: INK, sw: OUT }));
  // The ribbed waistband of the trousers over the vest's hem.
  s.push(path(`M${r1(hip[0] - 22.4)} ${r1(hip[1] - 4)}Q${r1(hip[0])} ${r1(hip[1])} ${r1(hip[0] + 22.4)} ${r1(hip[1] - 4)}L${r1(hip[0] + 22)} ${r1(hip[1] + 1.6)}Q${r1(hip[0])} ${r1(hip[1] + 5.6)} ${r1(hip[0] - 22)} ${r1(hip[1] + 1.6)}Z`, { fill: WOOL_SH, stroke: INK, sw: 1.3 }));
  s.push(path(Array.from({ length: 13 }, (_, i) => `M${r1(hip[0] - 20 + i * 3.3)} ${r1(hip[1] - 2.4 + Math.abs(i - 6) * 0.15 - 0.6)}v3.4`).join(''), { stroke: WOOL_DK, sw: 0.8 }));
  if (!back) {
    // The cloak's belt, round his neck in a bow.
    const ny = hip[1] - 47.4 - lift;
    s.push(path(`M${r1(hip[0] - 13)} ${r1(ny - 0.6)}Q${r1(hip[0])} ${r1(ny + 6)} ${r1(hip[0] + 13)} ${r1(ny - 0.6)}`, { stroke: INK, sw: 4.6 }) + path(`M${r1(hip[0] - 13)} ${r1(ny - 0.6)}Q${r1(hip[0])} ${r1(ny + 6)} ${r1(hip[0] + 13)} ${r1(ny - 0.6)}`, { stroke: ROBE, sw: 2.6 }));
    const bc: Pt = [hip[0] + 1, ny + 3.6];
    s.push(path(blob([bc, [bc[0] - 6.4, bc[1] - 3.6], [bc[0] - 6.8, bc[1] + 2.4], [bc[0] - 1, bc[1] + 1.2]]), { fill: ROBE, stroke: INK, sw: 1.1 }));
    s.push(path(blob([bc, [bc[0] + 6.4, bc[1] - 3.6], [bc[0] + 6.8, bc[1] + 2.4], [bc[0] + 1, bc[1] + 1.2]]), { fill: ROBE, stroke: INK, sw: 1.1 }));
    s.push(path(`M${P(bc)}l-2 9l3 0.4zM${P(bc)}l2.6 8.4l2.4 -1z`, { fill: ROBE, stroke: INK, sw: 1.1 }));
    s.push(ellipse(bc[0], bc[1], 1.9, 1.7, { fill: ROBE_SH, stroke: INK, sw: 1 }));
  }
  return s.join('');
}

/** Side: the robe from the shoulders to below the knees, over the tummy. */
const BODY_SIDE: Pt[] = [
  [-10, -45],
  [2, -48],
  [12, -45],
  [17.6, -37],
  [22.6, -25],
  [25.4, -13],
  [23.4, -2],
  [16, 4.4],
  [4, 6],
  [-8, 5],
  [-13, -2],
  [-13.4, -16],
  [-12.6, -32],
];

function robeSide(p: DPose, id: (n: string) => string): string {
  const hip = p.hip;
  const k = 1 + p.breath * 0.02;
  const lift = p.breath * 0.8;
  const [fl, nl] = p.legs;
  const front = Math.max(fl.knee[0], nl.knee[0]) + 7;
  const backX = Math.min(fl.knee[0], nl.knee[0]) - 7;
  const hem = hip[1] + 26;
  const pts: Pt[] = [
    ...BODY_SIDE.slice(0, 8).map(([x, y]) => [hip[0] + (x > 6 ? 6 + (x - 6) * k : x), hip[1] + y - (y < -30 ? lift : 0)] as Pt),
    [Math.max(front, hip[0] + 15), hem - 1],
    [(front + backX) / 2, hem + 1.2],
    [Math.min(backX, hip[0] - 13), hem - 1],
    [hip[0] - 14.6, hip[1] + 4],
    ...BODY_SIDE.slice(10).map(([x, y]) => [hip[0] + x, hip[1] + y - (y < -30 ? lift : 0)] as Pt),
  ];
  const d = blob(pts);
  const s: string[] = [];
  s.push(`<defs><clipPath id="${id('robe')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: ROBE }));
  s.push(
    clipped(
      id('robe'),
      // The cel shadow down his back, under the arm and the belt, and the
      // hem's fold; the light on the shoulder and down the tummy's front.
      path(`M${r1(hip[0] - 3)} ${r1(hip[1] - 52)}Q${r1(hip[0] + 1)} ${r1(hip[1] - 14)} ${r1(hip[0] - 4)} ${r1(hip[1] + 32)}L${r1(hip[0] - 22)} ${r1(hip[1] + 32)}L${r1(hip[0] - 22)} ${r1(hip[1] - 52)}Z`, { fill: ROBE_CEL }) +
        ellipse(hip[0] - 12, hip[1] - 14, 8, 40, { fill: ROBE_SH }) +
        ellipse(hip[0] + 4, hip[1] - 28, 5, 9, { fill: ROBE_CEL }) +
        path(`M${r1(hip[0] - 16)} ${r1(hip[1] - 2)}Q${r1(hip[0] + 6)} ${r1(hip[1] + 4)} ${r1(hip[0] + 26)} ${r1(hip[1] - 2)}L${r1(hip[0] + 26)} ${r1(hip[1] + 5)}Q${r1(hip[0] + 6)} ${r1(hip[1] + 10)} ${r1(hip[0] - 16)} ${r1(hip[1] + 5)}Z`, { fill: ROBE_CEL }) +
        path(`M${r1(hip[0] - 20)} ${r1(hip[1] + 4)}Q${r1(hip[0] + 6)} ${r1(hip[1] + 12)} ${r1(hip[0] + 28)} ${r1(hip[1] + 2)}L${r1(hip[0] + 28)} ${r1(hip[1] + 32)}L${r1(hip[0] - 20)} ${r1(hip[1] + 32)}Z`, { fill: ROBE_SH, opacity: 0.6 }) +
        ellipse(hip[0] + 6, hip[1] - 44 - lift, 6, 3, { fill: ROBE_HI }) +
        path(`M${r1(hip[0] + 16 * k)} ${r1(hip[1] - 34)}Q${r1(hip[0] + 21 * k)} ${r1(hip[1] - 22)} ${r1(hip[0] + 19 * k)} ${r1(hip[1] - 10)}`, { stroke: ROBE_HI, sw: 2 })
    ) + terry(id('robe'), hip[0] - 18, hip[1] - 52, hip[0] + 30, hip[1] + 30, 2)
  );
  s.push(path(d, { stroke: INK, sw: OUT }));
  // The collar's roll at the neck, the lapel's edge down the tummy.
  const ny = hip[1] - 47 - lift;
  s.push(path(`M${r1(hip[0] - 4)} ${r1(ny)}Q${r1(hip[0] + 6)} ${r1(ny - 2)} ${r1(hip[0] + 12)} ${r1(ny + 3)}L${r1(hip[0] + 9)} ${r1(ny + 7)}Q${r1(hip[0] + 4)} ${r1(ny + 3)} ${r1(hip[0] - 3)} ${r1(ny + 4)}Z`, { fill: ROBE, stroke: INK, sw: 1.4 }));
  s.push(path(`M${r1(hip[0] + 11)} ${r1(ny + 5)}Q${r1(hip[0] + 20 * k)} ${r1(hip[1] - 26)} ${r1(hip[0] + 21 * k)} ${r1(hip[1] - 8)}`, { stroke: ROBE_SH, sw: 1.3 }));
  // The belt, its bow at the front.
  const by = hip[1] - 6;
  s.push(path(`M${r1(hip[0] - 13.4)} ${r1(by - 1)}Q${r1(hip[0] + 6)} ${r1(by + 2.6)} ${r1(hip[0] + 23.6 * k)} ${r1(by - 2)}L${r1(hip[0] + 23 * k)} ${r1(by + 3)}Q${r1(hip[0] + 6)} ${r1(by + 7)} ${r1(hip[0] - 13)} ${r1(by + 4)}Z`, { fill: ROBE, stroke: INK, sw: 1.3 }));
  const bc: Pt = [hip[0] + 22 * k, by + 1];
  s.push(path(blob([bc, [bc[0] + 3, bc[1] - 5], [bc[0] + 5.4, bc[1] - 1], [bc[0] + 1, bc[1] + 1]]), { fill: ROBE, stroke: INK, sw: 1.1 }));
  s.push(path(`M${P(bc)}l1 11l3 -0.6z`, { fill: ROBE, stroke: INK, sw: 1.1 }));
  return s.join('');
}

function vikingSide(p: DPose, id: (n: string) => string): string {
  const hip = p.hip;
  const k = 1 + p.breath * 0.02;
  const lift = p.breath * 0.8;
  const s: string[] = [];
  // The seat of the woolly trousers with the pink patch at the back.
  const tw = blob([[hip[0] - 13.6, hip[1] - 8], [hip[0] + 22, hip[1] - 8], [hip[0] + 20, hip[1] + 6], [hip[0] + 8, hip[1] + 11], [hip[0] - 8, hip[1] + 11], [hip[0] - 15.6, hip[1] + 3]]);
  s.push(`<defs><clipPath id="${id('seat')}"><path d="${tw}"/></clipPath></defs>`);
  s.push(path(tw, { fill: WOOL }) + clipped(id('seat'), ellipse(hip[0] - 10, hip[1] + 2, 6, 10, { fill: WOOL_SH, opacity: 0.6 })) + knit(id('seat'), hip[0] - 16, hip[1] - 10, hip[0] + 24, hip[1] + 13));
  s.push(path(blob([[hip[0] - 15.4, hip[1] - 4], [hip[0] - 7, hip[1] - 5], [hip[0] - 5, hip[1] + 4], [hip[0] - 11, hip[1] + 8], [hip[0] - 15.6, hip[1] + 3]]), { fill: PATCH, stroke: INK, sw: 1.3 }));
  s.push(path(`M${r1(hip[0] - 13.6)} ${r1(hip[1] - 1)}l1.6 1.6l1.6 -1.6l1.6 1.6M${r1(hip[0] - 13)} ${r1(hip[1] + 3)}l1.6 1.6l1.6 -1.6l1.6 1.6`, { stroke: PATCH_SH, sw: 0.9 }));
  s.push(path(tw, { stroke: INK, sw: OUT }));
  // The vest over the tummy.
  const vest: Pt[] = BODY_SIDE.slice(0, 7).map(([x, y]) => [hip[0] + (x > 6 ? 6 + (x - 6) * k : x), hip[1] + y - (y < -30 ? lift : 0)] as Pt);
  vest.push([hip[0] + 20 * k, hip[1] - 2], [hip[0] + 6, hip[1] - 1], [hip[0] - 13, hip[1] - 2], ...BODY_SIDE.slice(11).map(([x, y]) => [hip[0] + x, hip[1] + y - (y < -30 ? lift : 0)] as Pt));
  const d = blob(vest);
  s.push(`<defs><clipPath id="${id('vest')}"><path d="${d}"/></clipPath></defs>`);
  s.push(path(d, { fill: VEST }) + clipped(id('vest'), ellipse(hip[0] - 12, hip[1] - 18, 7, 30, { fill: VEST_SH })));
  const ny = hip[1] - 47 - lift;
  s.push(clipped(id('vest'), path(`M${r1(hip[0] + 2)} ${r1(ny - 2)}Q${r1(hip[0] + 8)} ${r1(ny + 9)} ${r1(hip[0] + 16)} ${r1(ny + 1)}L${r1(hip[0] + 16)} ${r1(ny - 4)}Z`, { fill: DAD_SKIN, stroke: INK, sw: 1.2 })));
  s.push(path(`M${r1(hip[0] + 19 * k)} ${r1(hip[1] - 26)}Q${r1(hip[0] + 24 * k)} ${r1(hip[1] - 16)} ${r1(hip[0] + 21 * k)} ${r1(hip[1] - 7)}`, { stroke: '#ffffff', sw: 1.6, opacity: 0.8 }));
  s.push(path(d, { stroke: INK, sw: OUT }));
  s.push(path(`M${r1(hip[0] - 14)} ${r1(hip[1] - 4)}Q${r1(hip[0] + 4)} ${r1(hip[1])} ${r1(hip[0] + 21.6)} ${r1(hip[1] - 4)}L${r1(hip[0] + 21)} ${r1(hip[1] + 1.6)}Q${r1(hip[0] + 4)} ${r1(hip[1] + 5.6)} ${r1(hip[0] - 13.6)} ${r1(hip[1] + 1.6)}Z`, { fill: WOOL_SH, stroke: INK, sw: 1.3 }));
  return s.join('');
}

/** The cloak in profile: hanging behind his back, swinging when he walks. */
function capeSide(p: DPose, id: (n: string) => string): string {
  const hip = p.hip;
  const sw = p.hemSway;
  const d = blob([
    [hip[0] - 4, hip[1] - 48],
    [hip[0] + 6, hip[1] - 46],
    [hip[0] - 2, hip[1] - 30],
    [hip[0] - 10, hip[1] + 10],
    [hip[0] - 14 - sw, hip[1] + 30],
    [hip[0] - 26 - sw, hip[1] + 27],
    [hip[0] - 22, hip[1] - 4],
    [hip[0] - 16, hip[1] - 36],
  ]);
  return (
    `<defs><clipPath id="${id('cape')}"><path d="${d}"/></clipPath></defs>` +
    path(d, { fill: ROBE }) +
    clipped(id('cape'), ellipse(hip[0] - 22, hip[1] - 2, 6, 34, { fill: ROBE_SH }) + path(`M${r1(hip[0] - 12)} ${r1(hip[1] - 30)}Q${r1(hip[0] - 17)} ${r1(hip[1])} ${r1(hip[0] - 20 - sw)} ${r1(hip[1] + 28)}`, { stroke: ROBE_SH, sw: 1.3 })) +
    terry(id('cape'), hip[0] - 30, hip[1] - 50, hip[0] + 8, hip[1] + 32, 3) +
    path(d, { stroke: INK, sw: OUT })
  );
}

// ---- limbs --------------------------------------------------------------------------

/** A leg: bare and a bit hairy under the robe (`dad`), or in the baggy
 *  woolly gold trousers (`dad-viking`). */
function legArt(l: LegJ, isFar: boolean, shadeSide: number, viking: boolean, id: string): string {
  if (viking) {
    const c = isFar ? far(WOOL) : WOOL;
    const cs = isFar ? far(WOOL_SH) : WOOL_SH;
    let s = limb([l.hip, l.knee, l.ankle], [13.4, 12.4], [c, c], [cs, cs], shadeSide);
    // Knit rows across the leg, and the ribbed cuff at the ankle.
    const segs: Array<[Pt, Pt]> = [[l.hip, l.knee], [l.knee, l.ankle]];
    let st = '';
    for (const [a, b] of segs) {
      const ang = dirOf(a, b);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let t = 2; t < len - 1; t += 3.4) {
        for (const o of [-3.4, 0, 3.4]) {
          const c0 = toward(toward(a, ang, t), ang + Math.PI / 2, o);
          st += `M${P(toward(toward(c0, ang + Math.PI / 2, -1.3), ang, -1))}L${P(c0)}L${P(toward(toward(c0, ang + Math.PI / 2, 1.3), ang, -1))}`;
        }
      }
    }
    s += path(st, { stroke: isFar ? far(WOOL_DK) : WOOL_SH, sw: 0.8, opacity: 0.85 });
    const cuffA = toward(l.ankle, dirOf(l.ankle, l.knee), 4.6);
    s += seg(cuffA, toward(l.ankle, dirOf(l.ankle, l.knee), 0.6), INK, 15.6, 'butt') + seg(cuffA, toward(l.ankle, dirOf(l.ankle, l.knee), 1), isFar ? far(WOOL_SH) : WOOL_SH, 12.4, 'butt');
    void id;
    return s;
  }
  const c = isFar ? far(DAD_SKIN) : DAD_SKIN;
  let s = limb([l.hip, l.knee, l.ankle], [8.4, 7.6], [c, c], [SKIN_SH, SKIN_SH], shadeSide);
  // A few dark hairs on the shins.
  const ang = dirOf(l.knee, l.ankle);
  let hairs = '';
  for (const t of [0.25, 0.42, 0.58, 0.74]) {
    for (const o of [-1.6, 1.6]) {
      const q = toward(toward(l.knee, ang, SHIN * t), ang + Math.PI / 2, o + (t * 10) % 1.4 - 0.7);
      hairs += `M${P(q)}l${r1(Math.cos(ang + 0.6) * 1.8)} ${r1(Math.sin(ang + 0.6) * 1.8)}`;
    }
  }
  s += path(hairs, { stroke: HAIR, sw: 0.7, opacity: isFar ? 0.6 : 0.9 });
  return s;
}

function slipperFront(ankle: Pt, side: number, lift: number): string {
  const x = ankle[0] + side * 0.8;
  const y = ankle[1] + 3.4;
  return (
    path(puff(x, y, 7.4 + lift * 0.1, 4.6, 8, 21 + side, 0.12), { fill: SLIPPER, stroke: INK, sw: OUT }) +
    ellipse(x, y + 1.6, 6, 2.2, { fill: SLIPPER_SH, opacity: 0.7 }) +
    ellipse(x - 1.6, y - 1.6, 3.4, 1.4, { fill: SLIPPER_HI, opacity: 0.9 }) +
    // The fluff round the opening.
    path(puff(x, y - 2.6, 5, 1.8, 6, 31 + side, 0.25), { fill: SLIPPER_HI, stroke: SLIPPER_SH, sw: 0.8 })
  );
}

function slipperSide(ankle: Pt, rotRad: number, isFar: boolean): string {
  const c = isFar ? far(SLIPPER) : SLIPPER;
  return group(
    path(puff(3.4, 3.2, 10, 4.4, 8, 41, 0.1), { fill: c, stroke: INK, sw: OUT }) +
      ellipse(4, 5, 8, 1.8, { fill: SLIPPER_SH, opacity: 0.7 }) +
      path(puff(-1, 0, 5, 1.8, 5, 43, 0.25), { fill: isFar ? far(SLIPPER_HI) : SLIPPER_HI, stroke: SLIPPER_SH, sw: 0.8 }) +
      ellipse(8.6, 1.6, 3, 1.2, { fill: SLIPPER_HI, opacity: isFar ? 0.3 : 0.8 }),
    `translate(${P(ankle)}) rotate(${r1((rotRad * 180) / Math.PI)})`
  );
}

interface ArmOut {
  art: string;
  /** The hand alone (to draw again over a prop). */
  hand: string;
  end: Pt;
  dir: number;
}

/** An arm: a fat terry sleeve with a turned-back cuff (`dad`) or bare under
 *  the vest (`dad-viking`); the big hand at its end. */
function arm(shoulder: Pt, hand: Pt, bend: number, kind: 'mic' | Free, viking: boolean, isFar: boolean, shadeSide: number, micAng: number, thumb: number, freeAng?: number): ArmOut {
  const { mid, end } = ik(shoulder, hand, UPPER, FORE, bend);
  const sk = isFar ? far(DAD_SKIN) : DAD_SKIN;
  let s: string;
  if (viking) {
    s = limb([shoulder, mid, end], [9.6, 8.4], [sk, sk], [SKIN_SH, SKIN_SH], shadeSide);
    const fa = dirOf(mid, end);
    s += path([0.3, 0.5, 0.7].map((t) => { const q = toward(mid, fa, FORE * t); return `M${P(q)}l${r1(Math.cos(fa - 1.2) * 1.4)} ${r1(Math.sin(fa - 1.2) * 1.4)}`; }).join(''), { stroke: HAIR, sw: 0.7, opacity: 0.8 });
  } else {
    const c = isFar ? far(ROBE) : ROBE;
    const cs = isFar ? far(ROBE_SH) : ROBE_SH;
    s = limb([shoulder, mid, end], [12.6, 11.6], [c, c], [cs, cs], shadeSide);
    // The turned-back cuff.
    const fa = dirOf(mid, end);
    const c0 = toward(end, fa, -1);
    const c1 = toward(end, fa, -5.4);
    s += seg(c0, c1, INK, 15.4, 'butt') + seg(c0, c1, c, 13, 'butt') + seg(toward(c0, fa, -0.6), toward(c0, fa, -1.4), cs, 13, 'butt');
  }
  const dir = dirOf(mid, end);
  const hp = toward(end, dir, viking ? 3 : 2.4);
  let h: string;
  // Raisin hands (`dad`): pink, bigger, every finger creased.
  const raisin = !viking;
  const hs = raisin ? (isFar ? far(RAISIN) : RAISIN) : sk;
  const k = raisin ? 1.18 : 1;
  if (kind === 'mic') h = micFist(hp, micAng, 4.6 * k, hs, raisin, thumb);
  else if (kind === 'clutch') h = micFist(hp, dir + Math.PI / 2, 4.4 * k, hs, raisin, thumb);
  else if (kind === 'grip') h = micFist(hp, freeAng ?? dir + Math.PI / 2, 4.4 * k, hs, raisin, thumb);
  else h = bigHand(hp, freeAng ?? (kind === 'hang' ? dir : kind === 'up' ? -Math.PI / 2 + thumb * 0.3 : kind === 'wide' ? dir - thumb * 0.2 : dir - thumb * 0.5), 4.8 * k, hs, raisin, thumb);
  return { art: s + h, hand: h, end: hp, dir };
}

// ---- poses --------------------------------------------------------------------------

function standLegs(view: View, knock = 0): { hip: Pt; legs: [LegJ, LegJ] } {
  if (view === 'side') {
    const hipY = ANKLE - (THIGH + SHIN - 0.8);
    const legs = [-1, 1].map((sg) => {
      const h: Pt = [CX - 2 + sg * 1, hipY];
      const ankle: Pt = [CX - 3 + sg * 3.4, ANKLE];
      const kneeIk = ik(h, ankle, THIGH, SHIN, 1).mid;
      return { hip: h, knee: [kneeIk[0] + knock * 0.6 * (sg > 0 ? 1 : -0.4), kneeIk[1]] as Pt, ankle, rot: 0, lift: 0 };
    }) as [LegJ, LegJ];
    return { hip: [CX - 2, hipY], legs };
  }
  const hipY = ANKLE - (THIGH + SHIN - 0.6) + Math.abs(knock) * 0.3;
  const legs = [-1, 1].map((side) => {
    const h: Pt = [CX + side * 9, hipY];
    const ankle: Pt = [CX + side * (knock ? 10.4 : 9.6), ANKLE];
    // Knock-kneed: the knees pulled in to touch (one a little more).
    const kx = knock ? CX + side * 2.6 - (side > 0 ? knock : -knock) * 0.0 + (knock > 0 ? (side < 0 ? 1.4 : 0) : side > 0 ? -1.4 : 0) : (h[0] + ankle[0]) / 2 + side * 1.2;
    return { hip: h, knee: [kx, (h[1] + ankle[1]) / 2] as Pt, ankle, rot: 0, lift: 0 };
  }) as [LegJ, LegJ];
  return { hip: [CX, hipY], legs };
}

function base(view: View): DPose {
  const { hip, legs } = standLegs(view);
  const sy = hip[1] - TORSO;
  return {
    hip,
    legs,
    breath: 0,
    hands: view === 'side' ? [[hip[0] - 3, hip[1] - 2], [hip[0] + 18, sy + 22]] : [[hip[0] - 28, hip[1] - 4], [hip[0] + 22, sy + 24]],
    free: 'hang',
    micAng: view === 'side' ? -1.35 : -1.75,
    mouth: 'smile',
    eyes: 'open',
    look: [0, 0.2],
    brows: 0,
    tilt: 0,
    headDy: 0,
    headDx: 0,
    hatDy: 0,
    knock: 0,
    cloud: false,
    hemSway: 0,
    hunch: 0,
  };
}

function idlePose(view: View, f: number): DPose {
  const p = base(view);
  p.breath = f;
  p.headDy = -f * 0.8;
  const sy = p.hip[1] - TORSO;
  if (view === 'side') p.hands = [[p.hip[0] - 4, p.hip[1] - 1 - f * 0.4], [p.hip[0] + 18, sy + 22 - f * 0.6]];
  else {
    // The free hand a little away from the robe, palm to us, the fingers
    // spread down and out (the raisins on show).
    p.hands = [[p.hip[0] - 30, p.hip[1] - 9 - f * 0.6], [p.hip[0] + 22, sy + 24 - f * 0.6]];
    p.free = 'open';
    p.freeAng = Math.PI / 2 + 0.5 + f * 0.08;
  }
  p.look = f ? [0.3, 0.2] : [0, 0.2];
  return p;
}

function talkPose(view: View, f: number): DPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.breath = 1;
  p.mouth = f ? 'e' : 'a';
  p.brows = f ? 0.4 : 1.2;
  p.tilt = view === 'side' ? (f ? -2 : -4) : f ? 2 : -2;
  p.headDy = f ? 0 : -0.6;
  p.free = 'open';
  // The free hand out, palm to us, the fingers up (his raisins on show).
  if (view === 'side') {
    p.hands = [[p.hip[0] + 14, sy + 20 - f * 2], [p.hip[0] + 18, sy + 22]];
  } else {
    p.hands = [[p.hip[0] - 29, sy + 17 - f * 3], [p.hip[0] + 22, sy + 24]];
    p.freeAng = -Math.PI / 2 - 0.42 - f * 0.12;
  }
  return p;
}

function walkPose(view: View, f: number): DPose {
  const p = base(view);
  if (view === 'side') {
    const w = walkSide(CX - 2, ANKLE, THIGH, SHIN, f, 4, 0.42, 0.7, 1.6);
    p.hip = [CX - 2, w.hipY];
    p.legs = w.legs;
    const sy = p.hip[1] - TORSO;
    const sw = Math.sin(w.phase);
    p.hands = [toward([p.hip[0] - 2, sy + 2], Math.PI / 2 + sw * 0.45, 31), [p.hip[0] + 17, sy + 22 + sw * 1.4]];
    p.hemSway = -sw * 2.4;
    p.headDy = 0;
    p.tilt = -2;
    return p;
  }
  const w = walkFront(CX, ANKLE, THIGH + SHIN - 0.6, 9, f, 4, 5.4, 2, 9.6);
  p.hip = [CX, w.hipY];
  p.legs = w.legs;
  const sy = p.hip[1] - TORSO;
  const sw = Math.sin(w.phase);
  p.hands = [[p.hip[0] - 28, p.hip[1] - 4 - sw * 2.6], [p.hip[0] + 22, sy + 24 + sw * 1.2]];
  p.hemSway = -sw * 2.4;
  p.tilt = sw * 2;
  return p;
}

function singPose(view: View, f: number): DPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  p.breath = 1;
  p.mouth = f ? 'wide' : 'o';
  p.eyes = 'shut';
  p.brows = 1.6;
  p.free = 'wide';
  p.headDy = -1.4;
  if (view === 'side') {
    // Chin up, the microphone just in front of his mouth (its handle down
    // to his fist), the free arm out behind and up.
    p.tilt = -12 - f * 2;
    p.hands = [[p.hip[0] - 22, sy - 14 - f * 2], [p.hip[0] + 29, sy + 8]];
    p.micAng = -1.78;
    p.headDx = -1;
  } else {
    // The microphone at his chin beside his mouth (elbow out, fist under
    // it), so the mouth shows; the free arm flung out wide.
    p.tilt = f ? -4 : -7;
    p.hands = [[p.hip[0] - 30, sy - 12 - f * 3], [p.hip[0] + 18, sy + 16]];
    p.micAng = -1.98;
  }
  return p;
}

function achooPose(view: View, f: number): DPose {
  const p = base(view);
  const sy = p.hip[1] - TORSO;
  if (f === 0) {
    // The big breath: head back, eyes squeezed, chest up.
    p.breath = 1.6;
    p.mouth = 'ah';
    p.eyes = 'squeeze';
    p.brows = 2;
    p.headDy = -2.4;
    p.free = 'up';
    if (view === 'side') {
      p.tilt = -18;
      p.headDx = -2;
      p.hands = [[p.hip[0] - 14, sy - 16], [p.hip[0] + 16, sy + 12]];
    } else {
      p.tilt = -6;
      p.hands = [[p.hip[0] - 30, sy - 18], [p.hip[0] + 22, sy + 18]];
    }
    return p;
  }
  // ACHOO: forward into the cloud, the helmet jumps 6 px.
  p.breath = 0;
  p.mouth = 'choo';
  p.eyes = 'squeeze';
  p.brows = -0.6;
  p.headDy = 1.6;
  p.hatDy = 6;
  p.cloud = true;
  p.free = 'open';
  if (view === 'side') {
    p.tilt = 12;
    p.headDx = 3;
    p.hands = [[p.hip[0] + 10, sy + 20], [p.hip[0] + 20, sy + 24]];
  } else {
    p.tilt = 3;
    p.hands = [[p.hip[0] - 26, sy + 22], [p.hip[0] + 22, sy + 26]];
  }
  return p;
}

/** Stage fright: knock-kneed, hunched, the microphone clutched to his
 *  chest, big worried eyes; the knees knock (2 frames). */
function shyPose(view: View, f: number, talk: boolean): DPose {
  const p = base(view);
  const knock = f ? 1 : -1;
  const { hip, legs } = standLegs(view, knock);
  p.hip = hip;
  p.legs = legs;
  const sy = p.hip[1] - TORSO;
  p.hunch = 2;
  p.eyes = 'wide';
  p.brows = 2.2;
  p.look = view === 'side' ? [0.6, -0.2] : [f ? -0.5 : 0.5, 0];
  p.mouth = talk ? (f ? 'e' : 'a') : 'shy';
  p.free = 'clutch';
  p.knock = knock;
  p.headDy = 1.4;
  p.tilt = view === 'side' ? 4 : f ? 2 : -2;
  // The microphone clutched to his chest in both fists, its head off to
  // the side under his chin: his mouth shows when he talks.
  if (view === 'side') {
    p.hands = [[p.hip[0] + 10, sy + 21], [p.hip[0] + 13, sy + 19]];
    p.micAng = -1.15;
    p.headDx = -1;
  } else {
    p.hands = [[p.hip[0] - 4, sy + 22], [p.hip[0] + 5, sy + 20]];
    p.micAng = -0.62;
  }
  return p;
}

/** RRRIP (`dad` only): he holds the ripped gold trousers up in front of
 *  him by their waistband, a fist at each end (the microphone still in the
 *  right one); `trousers` (2, embarrassed), `trouserstalk` (2) and
 *  `trouserswalk` (4: walking with them). */
function trousersPose(view: View, f: number, mode: 'idle' | 'talk' | 'walk'): DPose {
  const p = mode === 'walk' ? walkPose(view, f) : base(view);
  const sy = p.hip[1] - TORSO;
  p.trousers = true;
  p.free = 'grip';
  p.brows = 1.8;
  p.look = view === 'side' ? [0.4, 0.3] : [0.2, 0.5];
  const lift = mode === 'talk' ? f * 2 : mode === 'idle' ? f * 0.6 : 0;
  if (mode === 'talk') {
    p.breath = 1;
    p.mouth = f ? 'e' : 'a';
    p.brows = f ? 1.2 : 2.2;
    p.tilt = view === 'side' ? (f ? -2 : -4) : f ? 3 : -2;
  } else if (mode === 'idle') {
    p.breath = f;
    p.headDy = -f * 0.8;
    p.mouth = 'shy';
    p.tilt = view === 'side' ? 3 : -3;
  }
  if (view === 'side') {
    p.hands = [[p.hip[0] + 24, sy + 18 - lift], [p.hip[0] + 28, sy + 17 - lift]];
    p.micAng = -1.5;
    p.freeAng = 0;
  } else {
    p.hands = [[p.hip[0] - 14, sy + 19 - lift], [p.hip[0] + 13, sy + 18 - lift]];
    p.micAng = -1.42;
    p.freeAng = 0;
  }
  return p;
}

// ---- assembly -----------------------------------------------------------------------

function drawFront(p: DPose, back: boolean, lk: Look, id: (n: string) => string): string {
  const s: string[] = [];
  const v = lk.viking;
  const [ll, rl] = p.legs;
  if (v && !back) s.push(capeBehind(p, id));
  s.push(legArt(ll, false, 1, v, id('ll')), legArt(rl, false, 1, v, id('rl')));
  s.push(slipperFront(ll.ankle, -1, ll.lift), slipperFront(rl.ankle, 1, rl.lift));
  const sy = p.hip[1] - TORSO - p.breath * 0.8 + 3 - p.hunch;
  const shL: Pt = [p.hip[0] - 17 + p.hunch * 0.6, sy];
  const shR: Pt = [p.hip[0] + 17 - p.hunch * 0.6, sy];
  // Front view: the screen-right hand holds the microphone; from behind
  // (mirrored) it is the screen-left one.
  const micL = back;
  const aL = arm(shL, p.hands[0], -1, micL ? 'mic' : p.free, v, false, 1, p.micAng, 1, p.freeAng);
  const aR = arm(shR, p.hands[1], 1, micL ? p.free : 'mic', v, false, 1, p.micAng, -1, p.freeAng);
  const micArm = micL ? aL : aR;
  const mic = showerHead(micArm.end, p.micAng);
  const torso = v ? vikingFront(p, back, id) : robeFront(p, back, id);
  const hc: Pt = [p.hip[0], sy - 19 + p.headDy + p.hunch * 1.4];
  const headM = back ? headBack(lk, p.hatDy, id) : headFront(p, lk, !v, id);
  const head = group(headM, `translate(${P(hc)}) rotate(${r1(p.tilt)})`);
  // The ripped trousers hang from his fists (their waistband through both).
  const trousers = p.trousers ? rippedTrousers(aL.end, aR.end, back ? -1 : 1, p.hemSway, id('trousers')) : '';
  if (back) {
    // From behind: the microphone, the hands and the trousers in front of
    // him, hidden.
    s.push(mic, aL.art, aR.art, trousers, torso);
    if (v) s.push(capeBack(p, id));
    s.push(head);
    // The upper arms over the back (the robe's sleeves / his shoulders).
    return s.join('');
  }
  s.push(torso);
  if (p.free === 'clutch' || p.mouth === 'o' || p.mouth === 'wide') {
    // Arms first, the head over them; the microphone in front of the chin.
    s.push(aL.art, aR.art, head, mic, micArm.hand);
  } else {
    // The arms, then the microphone over them and the fist round its handle.
    s.push(head, trousers, aL.art, aR.art, mic, micArm.hand);
  }
  if (p.cloud) s.push(group(sneezeCloud(false), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  return s.join('');
}

function drawSide(p: DPose, lk: Look, id: (n: string) => string): string {
  const s: string[] = [];
  const v = lk.viking;
  const [fl, nl] = p.legs;
  const sy = p.hip[1] - TORSO - p.breath * 0.8 + 3 - p.hunch;
  if (v) s.push(capeSide(p, id));
  const aF = arm([p.hip[0] - 3, sy + 1], p.hands[0], -1, p.free === 'clutch' ? 'open' : p.free, v, true, -1, p.micAng, 1, p.freeAng);
  s.push(aF.art);
  s.push(legArt(fl, true, -1, v, id('fl')), slipperSide(fl.ankle, fl.rot, true));
  s.push(legArt(nl, false, -1, v, id('nl')), slipperSide(nl.ankle, nl.rot, false));
  s.push(v ? vikingSide(p, id) : robeSide(p, id));
  const hc: Pt = [p.hip[0] + 5 + p.headDx, sy - 18 + p.headDy + p.hunch * 1.4];
  const head = group(headSide(p, lk, !v, id), `translate(${P(hc)}) rotate(${r1(p.tilt)})`);
  const aN = arm([p.hip[0] + 1, sy], p.hands[1], -1, 'mic', v, false, -1, p.micAng, -1);
  const mic = showerHead(aN.end, p.micAng);
  s.push(head);
  // Held out in front of his tummy, turned to show the hole; the far fist
  // over their waistband.
  if (p.trousers) s.push(rippedTrousers(aF.end, aN.end, 0.62, p.hemSway, id('trousers')), aF.hand);
  s.push(aN.art, mic, aN.hand);
  if (p.free === 'clutch') s.push(aF.hand);
  if (p.cloud) s.push(group(sneezeCloud(true), `translate(${P(hc)}) rotate(${r1(p.tilt)})`));
  return s.join('');
}

/** From behind, his microphone hand is on the screen's left. */
function mirrored(p: DPose): DPose {
  const m = (q: Pt): Pt => [2 * CX - q[0], q[1]];
  const leg = (l: LegJ): LegJ => ({ ...l, hip: m(l.hip), knee: m(l.knee), ankle: m(l.ankle) });
  return { ...p, hip: m(p.hip), legs: [leg(p.legs[1]), leg(p.legs[0])], hands: [m(p.hands[1]), m(p.hands[0])], micAng: Math.PI - p.micAng, freeAng: p.freeAng === undefined ? undefined : Math.PI - p.freeAng, tilt: -p.tilt, hemSway: -p.hemSway, cloud: false };
}

function poseFor(view: View, pose: string, f: number): DPose {
  switch (pose) {
    case 'walk':
      return walkPose(view, f);
    case 'talk':
      return talkPose(view, f);
    case 'sing':
      return singPose(view, f);
    case 'achoo':
      return achooPose(view, f);
    case 'shy':
      return shyPose(view, f, false);
    case 'shytalk':
      return shyPose(view, f, true);
    case 'trousers':
      return trousersPose(view, f, 'idle');
    case 'trouserstalk':
      return trousersPose(view, f, 'talk');
    case 'trouserswalk':
      return trousersPose(view, f, 'walk');
    default:
      return idlePose(view, f);
  }
}

/** Each set is drawn in the full DAD_H frame and cropped to its own height
 *  (the empty rows above the cap or the horns go), feet at the bottom. */
function figure(key: string, lk: Look, h: number) {
  return (variant: ActorVariant, pose: string, f: number): string => {
    const id = idsFor(key, variant, pose, f);
    const view: View = variant;
    const p = poseFor(view, pose, f);
    const art = view === 'back' ? drawFront(mirrored(p), true, lk, id) : view === 'side' ? drawSide(p, lk, id) : drawFront(p, false, lk, id);
    return group(art, `translate(0 ${h - H})`);
  };
}

const POSES = {
  idle: { frames: 2, frameRate: 2 },
  walk: { frames: 4, frameRate: 7 },
  talk: { frames: 2, frameRate: 5 },
  sing: { frames: 2, frameRate: 3 },
  achoo: { frames: 2, frameRate: 2 },
};

/** Both of Dad's texture sets, for the `assets.svgActors` of the rooms he is
 *  in (kitchen, roof): room-only, not loaded at boot. `dad` adds the ripped
 *  trousers (§6.8), `dad-viking` the stage fright (§6.19). */
export const DAD_CAST: SvgActorAsset[] = [
  {
    key: 'dad',
    width: W,
    height: DAD_SET_H.dad,
    poses: { ...POSES, trousers: { frames: 2, frameRate: 2 }, trouserstalk: { frames: 2, frameRate: 5 }, trouserswalk: { frames: 4, frameRate: 7 } },
    draw: figure('dad', { viking: false }, DAD_SET_H.dad),
  },
  {
    key: 'dad-viking',
    width: W,
    height: DAD_SET_H['dad-viking'],
    poses: { ...POSES, shy: { frames: 2, frameRate: 6 }, shytalk: { frames: 2, frameRate: 6 } },
    draw: figure('dad-viking', { viking: true }, DAD_SET_H['dad-viking']),
  },
];
