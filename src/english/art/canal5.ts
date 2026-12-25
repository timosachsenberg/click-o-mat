import type { SvgImageAsset } from '../../engine/types';
import { INK, circle, defs, ellipse, glow, group, inked, linear, path, radial, rect, rng, text } from '../../game/art/toon';
import { CN, bgArt, boatArt, cushionDog, farArt } from './canal';
import { KIT_CAST, KIT_H, KIT_W } from './cast/kit';
import { MAMA_ABOARD_BOX, MAMA_BOX, mamaAboard, mamaBlink, mamaHug, mamaHugTip, mamaIdle, mamaTalk, mamaWalk } from './cast/mama';
import { PEANUT_SCARF } from './cast/peanut';
import { FLOWERS, GOLDDUST, flowerArt, goldDust, vine } from './flower';
import { peanutShelf } from './bedroom';

/**
 * The canal in chapter 5: the same towpath (`art/canal.ts`) in the evening
 * sun, BETTY moored in the lock, the last little flower on the lock gate,
 * Peanut's mum (`art/cast/mama.ts`) and the goodbye.
 *
 * `farEvening` and `bgEvening` are chapter 2's drawings with an evening sky,
 * lit windows and gold water, warmed up and darkened as a whole (`dusk`).
 */

const W = CN.w;
const H = CN.h;
const f1 = (v: number): string => String(Math.round(v * 10) / 10);

/** Evening on a piece of daylight art: less green and blue, a little darker. */
export function dusk(id: string, art: string, k = 1): string {
  const m = (a: number, b: number) => f3(a + (b - a) * k);
  return (
    `<defs><filter id="${id}" x="-4%" y="-6%" width="108%" height="112%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="` +
    `${m(1, 0.94)} 0 0 0 ${m(0, 0.045)} 0 ${m(1, 0.78)} 0 0 ${m(0, 0.01)} 0 0 ${m(1, 0.74)} 0 ${m(0, 0.06)} 0 0 0 1 0"/></filter></defs>` +
    `<g filter="url(#${id})">${art}</g>`
  );
}
/** A billowy shape (cloud, tree, hedge, curls): round billows on an ellipse, one outline round them all. */
export function billow(cx: number, cy: number, rx: number, ry: number, n: number, seed: number, fill: string, o: { sw?: number; ink?: string; size?: number } = {}): string {
  const r = rng(seed);
  const b = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * (3 / n);
    return [cx + Math.cos(a) * rx * 0.74, cy + Math.sin(a) * ry * 0.66, Math.min(rx * 0.5, ry * 0.62) * (o.size ?? 1) * (0.82 + r() * 0.36)] as const;
  });
  const all = (dr: number, c: string) => ellipse(cx, cy, rx * 0.8 + dr, ry * 0.74 + dr, { fill: c }) + b.map(([x, y, q]) => circle(+f1(x), +f1(y), +f1(q + dr), { fill: c })).join('');
  return (o.sw === 0 ? '' : all(o.sw ?? 2.2, o.ink ?? INK)) + all(0, fill);
}
const f3 = (v: number): string => String(Math.round(v * 1000) / 1000);

// ---- the evening sky and town ---------------------------------------------------------------

/** The low sun: half behind the roofs, right over the place where the last capsule goes. */
export const SUN5 = { x: 852, y: 92, r: 33 };

function eveningCloud(cx: number, cy: number, w: number, seed: number): string {
  return (
    billow(cx + 4, cy + 4, w, w * 0.15, 11, seed, '#a8609a', { sw: 0 }) +
    billow(cx, cy, w * 0.94, w * 0.13, 11, seed, '#ff9e7e', { sw: 0 }) +
    path(`M${f1(cx - w * 0.72)} ${f1(cy + w * 0.09)}Q${cx} ${f1(cy + w * 0.17)} ${f1(cx + w * 0.72)} ${f1(cy + w * 0.09)}`, { stroke: '#ffe0a0', sw: 2.6, opacity: 0.85 })
  );
}

function eveningSky(): string {
  const s: string[] = [];
  s.push(defs(linear('cn5Sky', 0, 0, 0, 230, [[0, '#51479a'], [0.28, '#b2649c'], [0.58, '#ff9468'], [0.85, '#ffd27a'], [1, '#ffe6a6']])));
  s.push(rect(0, 0, W, H, { fill: 'url(#cn5Sky)' }));
  s.push(glow('cn5Sun', SUN5.x, SUN5.y, 330, '#fff0b0', 0.95, 190));
  s.push(circle(SUN5.x, SUN5.y, SUN5.r + 9, { fill: '#ffe08a', opacity: 0.55 }));
  s.push(circle(SUN5.x, SUN5.y, SUN5.r, { fill: '#fff3b8', stroke: '#ffb84a', sw: 2.4 }));
  s.push(eveningCloud(420, 34, 96, 4) + eveningCloud(690, 22, 74, 9) + eveningCloud(985, 40, 82, 7) + eveningCloud(1250, 24, 110, 11));
  // The first stars, high up.
  for (const [x, y, r] of [[300, 14, 1.5], [560, 9, 1.2], [1120, 12, 1.6], [1360, 34, 1.2]]) s.push(circle(x, y, r, { fill: '#fff8dc', opacity: 0.85 }));
  return s.join('');
}

/** Some windows are lit, the others hold the sky. */
function litWindows(art: string): string {
  let k = 0;
  return art
    .replaceAll('#5a7ea8', () => (['#ffe48c', '#7a6a9c', '#8a72a4', '#ffd870', '#7a6a9c'] as const)[k++ % 5])
    .replaceAll('#8ab4dc', '#ffc49a');
}

export function farEvening(): string {
  const far = farArt('<!--sky-->')
    .replaceAll('#a4cae6', '#d79aa6')
    .replaceAll('#98c0de', '#cb8d9e')
    .replaceAll('#b4d4ec', '#ffd9a0');
  return eveningSky() + dusk('cn5Far', litWindows(far));
}

export function bgEvening(): string {
  const bg = bgArt()
    .replaceAll('#62aea4', '#ffb272')
    .replaceAll('#3f8e88', '#b8708a')
    .replaceAll('#235c58', '#4c4a80')
    .replaceAll('#d8f4f0', '#ffe9ae')
    .replaceAll('#2a5a4a', '#7a4a5c');
  return dusk('cn5Bg', litWindows(bg));
}

/** The sun's road on the water: two takes of glints, faded in turn. */
export const GLITTER5 = { x: 600, y: 282, w: 430, h: 60 };
export function glitter5(k: number): string {
  const r = rng(300 + k);
  const s: string[] = [];
  const cx = SUN5.x - GLITTER5.x;
  for (let i = 0; i < 34; i++) {
    const y = 5 + r() * 48;
    const spread = 26 + y * 1.5;
    const x = cx + (r() * 2 - 1) * spread;
    const w = 7 + r() * 22;
    s.push(path(`M${f1(x - w / 2)} ${f1(y)}q${f1(w / 2)} ${r() < 0.5 ? -2.4 : 2.4} ${f1(w)} 0`, { stroke: r() < 0.5 ? '#fff6c4' : '#ffd070', sw: 1.6 + r() * 1.6, opacity: 0.55 + r() * 0.45 }));
  }
  return s.join('');
}

/** Everything (the actors too) in the evening's light: gold from the sun, violet at the edges. */
export function light5(): string {
  return (
    defs(
      linear('cn5Lt', 0, 0, 0, H, [[0, '#7a4aa0', 0.1], [0.45, '#ff8a3a', 0.13], [1, '#5a3088', 0.2]]),
      radial('cn5Lr', SUN5.x, 210, 620, [[0, '#ffd060', 0.13], [0.45, '#ffae50', 0.07], [1, '#ffae50', 0]], 330)
    ) +
    rect(0, 0, W, H, { fill: 'url(#cn5Lt)' }) +
    rect(0, 0, W, H, { fill: 'url(#cn5Lr)' })
  );
}

/** Long soft beams from the sun, over everything (their alpha breathes). */
export function beams5(): string {
  const s: string[] = [defs(linear('cn5Bm', 0, 80, 0, 440, [[0, '#fff0b0', 0.55], [1, '#ffd070', 0]]))];
  const beam = (a: number, b: number) => path(`M${SUN5.x - 8} ${SUN5.y}L${a} 440H${b}L${SUN5.x + 8} ${SUN5.y}Z`, { fill: 'url(#cn5Bm)', opacity: 0.34 });
  s.push(beam(470, 560), beam(660, 770), beam(880, 950), beam(1080, 1210));
  return s.join('');
}

// ---- BETTY in the lock ------------------------------------------------------------------------

/** How big BETTY is in the lock, and where her stern and waterline are. */
const BK = 1.25;
const BO = { x: 672 - 234 * BK, y: 333 - 330 * BK };
export const BOAT5 = { x: 654, y: 126, w: 376, h: 226 };
/** The roof she carries Peanut and his mum on. */
export const ROOF5 = { y: BO.y + 252 * BK, x0: BO.x + 262 * BK, x1: BO.x + 466 * BK };

/** `loaded`: the roof is clear for Peanut's mum, the dog sits wide awake at the bow, and the boat lies lower. */
export function boat5(loaded: boolean): string {
  const s = group(dusk(loaded ? 'cn5Boat1' : 'cn5Boat0', group(boatArt(false, loaded) + (loaded ? group(cushionDog(483, 282, true), 'translate(0 0)') : ''), `scale(${BK})`), 0.8), `translate(${f1(BO.x - BOAT5.x)} ${f1(BO.y - BOAT5.y)})`);
  return s;
}

/** BETTY's mooring rope to the bollard on the towpath. */
export const ROPE5 = { x: 630, y: 292, w: 68, h: 66 };
export function rope5(): string {
  const d = 'M44 8Q30 46 8 50';
  return group(
    inked('M1 62V48Q1 43 8 43Q15 43 15 48V62Z', '#4a4450', 2) + path('M-1 48H17', { stroke: INK, sw: 4 }) + path('M1 48H15', { stroke: '#7a7282', sw: 1.8 }) +
    path(d, { stroke: INK, sw: 4.6 }) + path(d, { stroke: '#e0b070', sw: 2.6 }) + path(d, { stroke: '#a8783a', sw: 2.6, extra: 'stroke-dasharray="2 3"' }) +
    ellipse(8, 52, 7, 2.8, { stroke: INK, sw: 3.8 }) + ellipse(8, 52, 7, 2.8, { stroke: '#e0b070', sw: 2 }),
    'translate(6 0)'
  );
}

/** A ripple round the hull when somebody big sits down. */
export const WAVE5 = { x: 640, y: 306, w: 396, h: 44 };
export function wave5(): string {
  const s: string[] = [];
  for (const [y, o] of [[25, 1], [32, 0.7]] as const) {
    let d = `M4 ${y}`;
    for (let x = 4; x < 386; x += 28) d += `q7 -8 14 0t14 0`;
    s.push(path(d, { stroke: '#fff2c8', sw: 3, opacity: o }));
  }
  for (const x of [12, 34, 366, 384]) s.push(path(`M${x} 14q-4 6 0 8q4 -2 0 -8z`, { fill: '#ffe6b0', stroke: INK, sw: 1 }));
  return s.join('');
}

// ---- Peanut's mum -------------------------------------------------------------------------------

/** Her layer on the towpath: feet at y 430, her trunk's place for Peanut at (844, 429). */
export const MAMA5 = { x: 740, y: 430 - MAMA_BOX.feet, ...{ w: MAMA_BOX.w, h: MAMA_BOX.h } };
/** Aboard: how big, and her box's place on BETTY's roof. */
export const ABOARD_K = 0.62;
export const ABOARD5 = { x: 778, y: ROOF5.y + 2 - MAMA_ABOARD_BOX.seat * ABOARD_K, w: MAMA_ABOARD_BOX.w * ABOARD_K, h: MAMA_ABOARD_BOX.h * ABOARD_K };

const DUCKS_W = 84;
const DUCKS_H = 34;

const mamaFrames = (key: string, arts: string[], box: { w: number; h: number } = MAMA_BOX): SvgImageAsset[] => arts.map((svg, f) => ({ key: `canal5-mama-${key}-${f}`, width: box.w, height: box.h, svg: dusk(`cn5M-${key}-${f}`, svg, 0.6) }));

const flowerFrame = (key: string, svg: string): SvgImageAsset => ({ key: `canal5-flower-${key}`, width: FLOWERS.small.w, height: FLOWERS.small.h, svg });

export const CANAL5_FRAMES: SvgImageAsset[] = [
  ...mamaFrames('idle', [mamaIdle(0), mamaIdle(1), mamaBlink()]),
  ...mamaFrames('talk', [0, 1, 2].map(mamaTalk)),
  ...mamaFrames('hug', [0, 1].map(mamaHug)),
  ...mamaFrames('hugtip', [0, 1].map(mamaHugTip)),
  ...mamaFrames('walk', [0, 1, 2, 3].map(mamaWalk)),
  ...mamaFrames('sit', [mamaAboard(0), mamaAboard(1)], MAMA_ABOARD_BOX),
  ...mamaFrames('wave', [mamaAboard(0, true), mamaAboard(1, true)], MAMA_ABOARD_BOX),
  ...[0, 1].map((f) => flowerFrame(`asleep-${f}`, flowerArt('small', 'asleep', { f }))),
  ...[0, 1].map((f) => flowerFrame(`awake-${f}`, flowerArt('small', 'awake', { f, look: [0.6, 0.5] }))),
  flowerFrame('one', flowerArt('small', 'awake', { eyes: 1, look: [0.6, 0.5] })),
  flowerFrame('blink', flowerArt('small', 'blink')),
  ...[0, 1].map((f) => flowerFrame(`inhale-${f}`, flowerArt('small', 'inhale', { f }))),
  ...[0, 1].map((f) => flowerFrame(`achoo-${f}`, flowerArt('small', 'achoo', { f }))),
  ...[0, 1, 2, 3].map((f) => ({ key: `canal5-dust-${f}`, width: GOLDDUST.w, height: GOLDDUST.h, svg: goldDust(f) })),
  ...[0, 1].map((f) => ({ key: `canal5-duck-${f}`, width: DUCKS_W, height: DUCKS_H, svg: ducks5(f) })),
];

const seq = (name: string, list: Array<string | number>) => list.map((f) => `canal5-${name}-${f}`);
export const CANAL5_ANIMS = [
  { key: 'canal5-mama-idle', frameRate: 1.6, textures: seq('mama-idle', [0, 0, 1, 1, 0, 0, 1, 1, 0, 2]) },
  { key: 'canal5-mama-talk', frameRate: 6, textures: seq('mama-talk', [0, 1, 2, 1]) },
  { key: 'canal5-mama-hug', frameRate: 1.4, textures: seq('mama-hug', [0, 1]) },
  { key: 'canal5-mama-hugtip', frameRate: 1.4, textures: seq('mama-hugtip', [0, 1]) },
  { key: 'canal5-mama-walk', frameRate: 4, textures: seq('mama-walk', [0, 1, 2, 3]) },
  { key: 'canal5-mama-sit', frameRate: 1.4, textures: seq('mama-sit', [0, 1]) },
  { key: 'canal5-mama-wave', frameRate: 2.6, textures: seq('mama-wave', [0, 1]) },
  { key: 'canal5-flower-asleep', frameRate: 1.4, textures: seq('flower-asleep', [0, 1]) },
  { key: 'canal5-flower-awake', frameRate: 1.8, textures: seq('flower-awake', [0, 1, 0, 1, 0]).concat('canal5-flower-blink') },
  { key: 'canal5-flower-one', frameRate: 1, textures: ['canal5-flower-one'] },
  { key: 'canal5-flower-inhale', frameRate: 4, textures: seq('flower-inhale', [0, 1]) },
  { key: 'canal5-flower-achoo', frameRate: 5, repeat: 0, textures: seq('flower-achoo', [0, 0, 1, 1, 1]) },
  { key: 'canal5-dust', frameRate: 5, repeat: 0, textures: seq('dust', [0, 1, 2, 3]) },
  { key: 'canal5-ducks', frameRate: 2, textures: seq('duck', [0, 1]) },
];

// ---- the last flower, on the lock gate ------------------------------------------------------------

/** The flower's face, and its vine up the gate. */
export const FLOWER5 = { x: 628 - FLOWERS.small.cx, y: 240 - FLOWERS.small.cy, w: FLOWERS.small.w, h: FLOWERS.small.h };
export const VINE5 = { x: 540, y: 196, w: 116, h: 164 };
export function vine5(): string {
  return vine([[14, 160], [30, 128], [22, 96], [42, 50], [62, 38], [78, 58], [88, 46]], { w: 7, wEnd: 5, leaf: 19, every: 38, seed: 5 });
}

// ---- small things ------------------------------------------------------------------------------------

/** Grandma's green watering can on the towpath. */
export const CAN5 = { x: 434, y: 398, w: 58, h: 42 };
export function can5Art(): string {
  return (
    ellipse(32, 37, 20, 4, { fill: '#2a1c30', opacity: 0.25 }) +
    path('M39 14Q56 8 51 30', { stroke: INK, sw: 6 }) + path('M39 14Q56 8 51 30', { stroke: '#6db56a', sw: 2.8 }) +
    inked('M18 24L7 11L3 14L17 32Z', '#5aa257', 2) +
    inked('M17 12H40L42 37H16Z', '#7cc878', 2.2) +
    path('M37 15L38 34', { stroke: '#4e9a50', sw: 3.4, opacity: 0.7 }) + path('M20 16V32', { stroke: '#c0f0b4', sw: 2.4, opacity: 0.8 }) +
    inked('M1 12L9 7L10 14L4 18Z', '#a8dca4', 1.8) +
    path('M20 12Q28 2 38 12', { stroke: INK, sw: 4 }) + path('M20 12Q28 2 38 12', { stroke: '#6db56a', sw: 1.8 })
  );
}

/** The can in Kit's hand, tipped over the capsule (its spout at the box's bottom left). */
export const POUR5 = { w: 70, h: 66 };
export function pour5(): string {
  return group(can5Art().replace(/^<ellipse[^>]*>/, ''), 'translate(6 18) rotate(-24 32 24)');
}

/** The capsule on the towpath. */
export const CAP5 = { x: 872, y: 408, w: 44, h: 28 };
export function cap5Art(inHand = false): string {
  return (
    (inHand ? '' : ellipse(23, 23, 17, 3.6, { fill: '#2a1c30', opacity: 0.28 })) +
    group(
      inked('M10 5H32A8 8 0 0 1 32 21H10A8 8 0 0 1 10 5Z', '#b9a4e8', 2) + path('M21 6H32A7 7 0 0 1 32 20H21Z', { fill: '#f4ecff' }) + path('M21 5V21', { stroke: INK, sw: 1.6 }) + path('M9 9Q12 7.6 18 7.6', { stroke: '#ffffff', sw: 2, opacity: 0.85 }),
      inHand ? 'translate(21 13) rotate(-8) scale(0.5) translate(-21 -13)' : 'rotate(-8 21 13)'
    )
  );
}

/** THE drop. */
export const DROP5 = { w: 16, h: 22 };
export function drop5(): string {
  return path('M8 1Q0 11 2.4 16Q8 23.4 13.6 16Q16 11 8 1Z', { fill: '#8edcff', stroke: INK, sw: 1.6 }) + path('M5.4 12Q4.6 16 7.6 17.6', { stroke: '#ffffff', sw: 1.8 });
}

/** The long, soft light she comes in. */
export const DAWN5 = { x: 560, y: -90, w: 760, h: 620 };
export function dawn5(): string {
  return defs(radial('cn5Dawn', 360, 330, 360, [[0, '#ffffff', 1], [0.3, '#fffbe6', 0.95], [0.6, '#ffeeb4', 0.5], [1, '#ffe49a', 0]], 290)) + ellipse(360, 330, 360, 290, { fill: 'url(#cn5Dawn)' });
}

/** The nut Peanut lets fall. */
export const NUT5 = { w: 20, h: 14 };
export function nut5(): string {
  return inked('M3 7Q3 2 7.5 3Q10 5 12.5 3Q17 2 17 7Q17 12 12.5 11Q10 9 7.5 11Q3 12 3 7Z', '#dca35a', 1.5) + path('M6 5l1 1M13 5l1 1M6 9l1 -1', { stroke: '#8a5a2a', sw: 1 });
}

/** Mrs Twigg's second hanky, with a small green T on it. */
export const HANKY5 = { w: 30, h: 24 };
export function hanky5(): string {
  return inked('M3 5Q9 2 15 5T27 4L25 13Q27 18 22 21Q15 18 9 21Q4 20 5 13Z', '#ffffff', 1.7) + path('M8 8Q15 6 23 8M8 16Q14 14 21 16', { stroke: '#c8d4e4', sw: 1.4 }) + path('M12 10h6M15 10v5', { stroke: '#4a8a4a', sw: 1.8 });
}

/** Grandma's duster in Kit's hand (two frames): the feathers at the top, her grip at `grip`. */
export const DUSTHAND5 = { w: 36, h: 62, grip: 0.92 };
export function dustHand5(f: number): string {
  const s: string[] = [path('M18 24V60', { stroke: INK, sw: 5.6 }) + path('M18 24V60', { stroke: '#a8693a', sw: 3 })];
  for (const [a, l, c] of [[-62, 13, '#e0559a'], [62, 13, '#e0559a'], [-38, 19, '#f08ab8'], [38, 19, '#f08ab8'], [-15, 23, '#ffa8d0'], [15, 23, '#ffa8d0']] as Array<[number, number, string]>)
    s.push(group(inked(`M0 0Q${-l * 0.3} ${-l * 0.6} 0 ${-l}Q${l * 0.3} ${-l * 0.6} 0 0Z`, c, 1.5) + path(`M0 -3V${-l * 0.7}`, { stroke: '#b83a7a', sw: 0.8 }), `translate(18 27) rotate(${a + (f ? 8 : -8)})`));
  s.push(inked('M14.5 25h7v5h-7z', '#ffd34a', 1.2));
  return s.join('');
}

/** Mrs Twigg's nose, in cartoon letters. */
export const TOOT5 = { w: 190, h: 74 };
export function toot5(): string {
  return path('M14 44l-9 5M16 30l-11 -2M170 22l11 -7M174 38l10 1', { stroke: '#ffffff', sw: 3 }) + text(94, 50, 'TOOOOT!', { size: 36, fill: '#ffe066', stroke: INK, sw: 6, rotate: -7 });
}

/** A little red heart. */
export const HEART5 = { w: 26, h: 24 };
export function heart5(): string {
  return inked('M13 21Q1 12 3 6.4Q6 0.6 13 7Q20 0.6 23 6.4Q25 12 13 21Z', '#f0485a', 1.8) + path('M7 8Q8 5.6 10 6.4', { stroke: '#ffd0d4', sw: 2 });
}

/** A duck and her duckling: they come in twos. */
export const DUCKS5 = { w: DUCKS_W, h: DUCKS_H };
function ducks5(f: number): string {
  const duck = (x: number, y: number, k: number, body: string, wing: string, head: string) =>
    group(
      ellipse(20, 23, 21, 2.6, { fill: '#fff0c0', opacity: 0.55 }) +
        inked('M1 14Q4 20 10 22H28Q36 20 35 12Q28 10 22 13Q10 13 1 9Z', body, 1.7 / k) +
        path('M9 14Q16 21 25 15Q18 12 9 14Z', { fill: wing, stroke: INK, sw: 1.1 / k }) +
        inked('M29 13Q28 9 28.6 6.4Q30 1 35 1.4Q40 2 39.6 7Q39 11 35 12.6Z', head, 1.6 / k) +
        inked('M39 5.4L45.6 7.2L39.2 9Z', '#ffb03a', 1.1 / k) +
        circle(35.6, 5.6, 1.2 / Math.sqrt(k), { fill: INK }),
      `translate(${x} ${y}) scale(${k})`
    );
  return duck(34, 6 + f, 1, '#c89a6a', '#9a6a40', '#a87a4c') + duck(4, 16 + (1 - f) * 1.4, 0.56, '#ffd84a', '#f0b02a', '#ffd84a');
}

/** Two swallows, high up. */
export const BIRDS5 = { w: 70, h: 30 };
export function birds5(): string {
  const b = (x: number, y: number, k: number) => path(`M${x - 11 * k} ${y - 4 * k}Q${x - 4 * k} ${y - 6 * k} ${x} ${y}Q${x + 4 * k} ${y - 6 * k} ${x + 11 * k} ${y - 4 * k}Q${x + 4 * k} ${y - 2 * k} ${x} ${y + 3.4 * k}Q${x - 4 * k} ${y - 2 * k} ${x - 11 * k} ${y - 4 * k}Z`, { fill: '#3a2850' });
  return b(20, 14, 1.2) + b(50, 20, 0.85);
}

// ---- F6: the thought bubble, day one -------------------------------------------------------------------

export const DAYONE = { w: 330, h: 212 };
export function dayOne(): string {
  const s: string[] = [];
  s.push(billow(168, 88, 156, 80, 14, 77, '#fffaf0', { sw: 3, size: 0.8 }));
  s.push(circle(272, 174, 11, { fill: '#fffaf0', stroke: INK, sw: 2.4 }) + circle(296, 194, 6.4, { fill: '#fffaf0', stroke: INK, sw: 2 }));
  s.push(`<defs><clipPath id="d1Clip"><rect x="38" y="30" width="262" height="118" rx="46"/></clipPath></defs>`);
  const room: string[] = [];
  room.push(rect(20, 10, 300, 150, { fill: '#bfe0ee' }));
  for (let x = 32; x < 320; x += 24) room.push(path(`M${x} 10V130`, { stroke: '#a8d0e2', sw: 7, opacity: 0.6 }));
  // The shelf, the books, the toys; and Peanut, one day old.
  room.push(inked('M150 114H310V123H150Z', '#c88a4e', 2.2) + path('M154 117H306', { stroke: '#e8b478', sw: 2 }));
  for (const [x, w, h, c] of [[268, 10, 42, '#e8433a'], [279, 9, 36, '#3f8ad8'], [289, 11, 45, '#58b058']] as Array<[number, number, number, string]>) room.push(inked(`M${x} 114V${114 - h}h${w}V114Z`, c, 1.8));
  room.push(group(peanutShelf(0), 'translate(176 45) scale(1.62)'));
  // Kit in front of the shelf, all eyes.
  const kit = KIT_CAST.find((c) => c.key === 'kit') ?? KIT_CAST[0];
  room.push(group(kit.draw('side', 'idle', 0), `translate(${92 - (KIT_W * 1.5) / 2} -14) scale(1.5)`));
  s.push(`<g clip-path="url(#d1Clip)">${room.join('')}</g>`);
  // What they say.
  s.push(inked('M40 26Q38 18 48 18H166Q176 18 175 27V44Q175 53 166 52H112L104 66L100 52H48Q39 52 40 44Z', '#ffffff', 2.2));
  s.push(text(107, 40.5, "What's your name?", { size: 12.6, fill: '#2a1a34' }));
  s.push(inked('M184 26Q184 18 193 18H232Q241 18 241 27V38Q241 46 232 46H214L206 58L204 46H193Q184 46 184 38Z', '#ffffff', 2.2));
  s.push(text(212, 37, 'Toot.', { size: 13.5, fill: '#2a1a34' }));
  return group(s.join(''), 'translate(0 6)');
}

// ---- G3: the boat goes (a picture over the whole room) ------------------------------------------------------

/** Where the canal meets the sky, and the boat's way to it (waterline points). */
export const AWAY5 = { w: 960, h: 450, horizon: 196, vx: 560, from: { x: 520, y: 372, k: 1 }, to: { x: 560, y: 204, k: 0.07 } };

/** Down the canal into the sunset, seen from the towpath. */
export function awayArt(): string {
  const { w, h, horizon: hy, vx } = AWAY5;
  const s: string[] = [];
  s.push(
    defs(
      linear('aw5Sky', 0, 0, 0, hy + 20, [[0, '#3f3a86'], [0.32, '#9a5a9c'], [0.66, '#ff8e66'], [0.9, '#ffd078'], [1, '#fff0b4']]),
      linear('aw5Water', 0, hy, 0, h, [[0, '#ffe7a0'], [0.16, '#ffb066'], [0.5, '#b8648c'], [1, '#41407c']]),
      linear('aw5Path', 0, hy, 0, h, [[0, '#e8a878'], [0.5, '#a87a78'], [1, '#6a5470']]),
      linear('aw5Bank', 0, hy, 0, h, [[0, '#d08a68'], [1, '#544068']])
    )
  );
  s.push(rect(0, 0, w, hy + 6, { fill: 'url(#aw5Sky)' }));
  s.push(glow('aw5Sun', vx, hy - 14, 380, '#fff2b4', 1, 210));
  s.push(circle(vx, hy - 14, 52, { fill: '#ffe08a', opacity: 0.55 }) + circle(vx, hy - 14, 41, { fill: '#fff6c8', stroke: '#ffbe54', sw: 2.6 }));
  const cloud = eveningCloud;
  s.push(cloud(200, 60, 120, 3) + cloud(790, 48, 130, 8) + cloud(430, 112, 74, 5) + cloud(724, 118, 66, 12));
  for (const [x, y, r] of [[60, 20, 1.6], [330, 16, 1.3], [520, 30, 1.7], [660, 12, 1.2], [900, 22, 1.8]]) s.push(circle(x, y, r, { fill: '#fff8dc', opacity: 0.9 }));
  // London, far away on both sides: roofs, chimneys, the big wheel, Big Ben with a small flower on top.
  const far = '#b8688c';
  s.push(circle(300, 150, 34, { stroke: far, sw: 3 }) + [0, 1, 2, 3].map((k) => path(`M${f1(300 - 34 * Math.cos((k * Math.PI) / 4))} ${f1(150 - 34 * Math.sin((k * Math.PI) / 4))}L${f1(300 + 34 * Math.cos((k * Math.PI) / 4))} ${f1(150 + 34 * Math.sin((k * Math.PI) / 4))}`, { stroke: far, sw: 1.2 })).join('') + path('M284 196L300 150L316 196', { stroke: far, sw: 2.6 }));
  s.push(path(`M676 ${hy + 4}V126h-3v-7h3l11 -25l11 25h3v7h-3V${hy + 4}Z`, { fill: far }) + circle(687, 135, 6.6, { fill: '#ffe9a8' }) + path('M687 135v-4M687 135l3 1', { stroke: '#7a3a64', sw: 1.2 }));
  const roofs = (x0: number, x1: number, seed: number, col: string, top: number) => {
    const r = rng(seed);
    let d = `M${x0} ${hy + 8}`;
    for (let x = x0; x < x1; ) {
      const bw = 26 + r() * 26;
      const t = top - r() * 22;
      d += `L${f1(x)} ${f1(t)}L${f1(x + bw / 2)} ${f1(t - 11)}L${f1(x + bw - 9)} ${f1(t)}V${f1(t - 13)}h6V${f1(t + 2)}`;
      x += bw;
    }
    return path(`${d}L${x1} ${hy + 8}Z`, { fill: col });
  };
  s.push(roofs(0, 470, 5, '#a05a80', 172) + roofs(650, 970, 6, '#a05a80', 172));
  s.push(roofs(0, 392, 9, '#7a4672', 168) + roofs(738, 990, 14, '#7a4672', 168));
  s.push(rect(0, hy + 4, w, h - hy, { fill: 'url(#aw5Path)' }));
  // The left bank with its hedge and the towpath, the right bank with its trees.
  s.push(path(`M0 ${hy + 4}H${vx - 8}L-60 ${h}H0Z`, { fill: 'url(#aw5Bank)' }) + path(`M${vx - 8} ${hy + 4}L-60 ${h}`, { stroke: INK, sw: 1.8, opacity: 0.6 }));
  s.push(path(`M${vx + 8} ${hy + 4}H${w}V${h}H${w + 40}Z`, { fill: 'url(#aw5Bank)' }));
  s.push(path(`M${vx - 6} ${hy + 5}L300 ${h}H838L${vx + 7} ${hy + 5}Z`, { fill: 'url(#aw5Water)', stroke: INK, sw: 2 }));
  // Coping stones on both edges.
  s.push(path(`M${vx - 6} ${hy + 5}L300 ${h}H272L${vx - 8} ${hy + 5}Z`, { fill: '#ecc09a', stroke: INK, sw: 1.8 }) + path(`M${vx + 7} ${hy + 5}L838 ${h}H864L${vx + 9} ${hy + 5}Z`, { fill: '#c8909a', stroke: INK, sw: 1.8 }));
  for (const y of [222, 238, 262, 296, 340, 398]) {
    const k = (y - hy - 5) / (h - hy - 5);
    s.push(path(`M${f1(vx - 8 + (272 - vx + 8) * k)} ${y}L${f1(vx - 6 + (300 - vx + 6) * k)} ${y}M${f1(vx + 7 + (838 - vx - 7) * k)} ${y}L${f1(vx + 9 + (864 - vx - 9) * k)} ${y}`, { stroke: INK, sw: 1.4 }));
  }
  // The sun's road on the water.
  const r = rng(44);
  for (let k = 0; k < 74; k++) {
    const q = r() ** 1.5;
    const y = hy + 10 + q * (h - hy - 14);
    const half = 6 + q * 120;
    const x = vx + 2 + (r() * 2 - 1) * half;
    const l = 5 + q * 42 * (0.4 + r());
    s.push(path(`M${f1(x - l / 2)} ${f1(y)}q${f1(l / 2)} ${r() < 0.5 ? -2 : 2} ${f1(l)} 0`, { stroke: r() < 0.6 ? '#fff4bc' : '#ffd078', sw: 1.2 + q * 2.4, opacity: 0.45 + r() * 0.5 }));
  }
  // Trees and a hedge, big near us, tiny at the sky.
  const tree = (x: number, y: number, k: number, seed: number, dark: string, light: string) =>
    path(`M${f1(x - 5 * k)} ${f1(y)}L${f1(x - 3 * k)} ${f1(y - 60 * k)}H${f1(x + 3 * k)}L${f1(x + 6 * k)} ${f1(y)}Z`, { fill: '#5a3a4c', stroke: INK, sw: Math.max(1, 2.4 * k) }) +
    billow(x, y - 90 * k, 46 * k, 48 * k, 10, seed, dark, { sw: Math.max(1, 2.4 * k) }) +
    group(billow(x - 14 * k, y - 104 * k, 22 * k, 20 * k, 8, seed + 1, light, { sw: 0 }), undefined, 'opacity="0.6"');
  s.push(tree(640, 214, 0.32, 3, '#6a5470', '#e09a70') + tree(684, 226, 0.5, 5, '#64506c', '#e09a70') + tree(752, 246, 0.82, 7, '#584868', '#d88a68') + tree(868, 292, 1.42, 9, '#4a4062', '#c87a64'));
  s.push(billow(430, 212, 38, 11, 12, 21, '#64506c', { sw: 1.4 }) + billow(330, 220, 74, 19, 15, 22, '#584868', { sw: 1.8 }) + billow(130, 238, 176, 36, 19, 23, '#4a4062', { sw: 2.4 }));
  s.push(group(billow(150, 222, 130, 14, 15, 24, '#c87a64', { sw: 0 }), undefined, 'opacity="0.4"'));
  // An old lamp on the towpath, just lit.
  s.push(glow('aw5Lamp', 238, 176, 60, '#ffe9a0', 0.8));
  s.push(path('M238 300V190', { stroke: INK, sw: 7 }) + path('M238 300V190', { stroke: '#4a4058', sw: 3.4 }) + inked('M226 190L230 166H246L250 190Z', '#ffeb9c', 2.2) + inked('M226 166H250L238 154Z', '#4a4058', 2) + inked('M230 300h16v7h-16z', '#4a4058', 2));
  return s.join('');
}

/** BETTY from behind with Peanut's mum on her roof, waving, and Peanut with the red scarf on her head.
 *  The box's anchor (0.5, 1) is the stern at the waterline. */
export const FARBOAT = { w: 330, h: 330, wl: 322, x: 165 };
export function farBoat(f: number): string {
  const s: string[] = [];
  const M = 0.72;
  const mx = 165 - 180 * M;
  const my = 224 - MAMA_ABOARD_BOX.seat * M;
  // The far end of the roof, then the two of them, then the stern.
  s.push(path('M92 318Q165 332 238 318L226 326Q165 336 104 326Z', { fill: '#33306a', opacity: 0.45 }));
  s.push(inked('M108 226L128 206H204L222 226Z', '#8a3a2a', 2.4));
  s.push(inked('M194 210V178H206V210Z', '#2a2a30', 2) + path('M194 184H206', { stroke: '#e8b84a', sw: 2.4 }));
  const px = mx + 184 * M;
  const py = my + 44 * M;
  // His scarf's ends fly in the wind.
  const flag = f % 2 ? 'M0 0Q18 -10 32 -2Q46 6 60 -3L62 7Q46 15 32 8Q18 1 2 9Z' : 'M0 0Q16 6 32 -2Q46 -10 60 -5L60 5Q46 2 32 8Q18 14 2 9Z';
  s.push(group(mamaAboard(f, true), `translate(${f1(mx)} ${f1(my)}) scale(${M})`));
  s.push(group(inked(flag, '#e0342c', 2.2) + path(f % 2 ? 'M16 -5L18 4M34 -1L34 8M50 0L52 10' : 'M16 3L18 11M34 -3L34 7M50 -6L52 4', { stroke: '#ffd23c', sw: 4 }), `translate(${f1(px + 6)} ${f1(py - 17)})`));
  s.push(group(PEANUT_SCARF.draw('front', f % 2 ? 'trunkwave' : 'idle', f % 2), `translate(${f1(px - (PEANUT_SCARF.width * 1.12) / 2)} ${f1(py + 4 - PEANUT_SCARF.height * 1.12)}) scale(1.12)`));
  // The stern: the cabin's back with its red doors, the deck, the rudder and the tiller.
  s.push(inked('M104 226H226L232 292H98Z', '#2f7a4a', 2.8));
  s.push(inked('M100 220H230V229H100Z', '#a8482e', 2.4));
  s.push(inked('M134 234H196V292H134Z', '#d8322a', 2.2) + path('M165 234V292', { stroke: INK, sw: 2 }) + circle(160, 264, 2.2, { fill: '#ffd23c' }) + circle(170, 264, 2.2, { fill: '#ffd23c' }));
  s.push(circle(118, 252, 7, { fill: '#ffe9a8', stroke: '#e8b84a', sw: 3 }) + circle(212, 252, 7, { fill: '#ffe9a8', stroke: '#e8b84a', sw: 3 }));
  s.push(inked('M88 290H242Q246 300 236 314Q204 326 165 326Q126 326 94 314Q84 300 88 290Z', '#1e2430', 2.8));
  s.push(inked('M86 286H244V297H86Z', '#d8322a', 2.2) + path('M90 292H240', { stroke: '#e8b84a', sw: 2 }));
  s.push(text(165, 312, 'BETTY', { size: 13, fill: '#f6d060', spacing: 2 }));
  s.push(path('M178 286Q188 262 204 270', { stroke: INK, sw: 6 }) + path('M178 286Q188 262 204 270', { stroke: '#e8b84a', sw: 3 }));
  s.push(path('M70 322q12 -6 24 0t24 0M212 324q12 -6 24 0t24 0', { stroke: '#fff2c0', sw: 2.6 }));
  return dusk(`fb5-${f}`, s.join(''), 0.75);
}

/** Kit from behind, watching (no scarf any more), with the sun on her curls. */
export const WATCH = { w: 210, h: 330 };
export function watchArt(): string {
  const kit = KIT_CAST.find((a) => a.key === 'kit-tie') ?? KIT_CAST[0];
  const k = 2.05;
  return ellipse(105, 312, 62, 9, { fill: '#2a1840', opacity: 0.4 }) + dusk('wt5', group(kit.draw('back', 'idle', 0), `translate(${f1(105 - (KIT_W * k) / 2)} ${f1(316 - KIT_H * k)}) scale(${k})`), 1.15);
}

/** The scarf that flies round and round Peanut's neck (G2). */
export const RIBBON5 = { w: 96, h: 34 };
export function ribbon5(k: number): string {
  const s: string[] = [];
  const front = `M6 14Q48 ${34 + k} 90 14L90 23Q48 ${43 + k} 6 23Z`;
  s.push(inked(front, '#d8433f', 2.2));
  for (let i = 0; i < 6; i++) {
    const x = 14 + i * 13.4;
    const y = 14 + 9.4 * (1 - ((x - 48) / 42) ** 2);
    s.push(path(`M${f1(x)} ${f1(y + 1)}V${f1(y + 9.4)}`, { stroke: '#ffd23c', sw: 5 }));
  }
  return `<g transform="translate(0 -6)">${s.join('')}</g>`;
}
