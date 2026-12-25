import { INK, circle, ellipse, group, inked, line, linear, defs, path, rect, text } from '../../game/art/toon';
import { flowerArt, FLOWERS, vine, vineLeaf } from './flower';
import { KI } from './kitchen';

/**
 * The kitchen on Tuesday morning (chapter 5): the plant has grown all over
 * the garden and in through the window; an old TV stands on the party box and
 * shows Big Ben with the giant flower; Grandma's pink feather duster hangs on
 * its hook between the shelf and the cupboard. Room coordinates where a
 * function has a `…_BOX`, else its own frame.
 */

const HAND = "'Comic Sans MS', 'Segoe Print', 'Trebuchet MS', cursive";
const RED = '#d8352a';
const n1 = (v: number) => Math.round(v * 10) / 10;

// ---- the vines ----------------------------------------------------------------------------

/** Behind the glass: fat vines all over the garden, a sleeping bud on the fence. */
export const JUNGLE_BOX = { x: 680, y: 88, w: 222, h: 164 };
export function jungle(): string {
  const { x, y, w, h } = JUNGLE_BOX;
  const bud = FLOWERS.small;
  return [
    vine([[x - 10, y + h - 20], [x + 50, y + 100], [x + 96, y + 130], [x + 150, y + 74], [x + w + 14, y + 96]], { w: 15, leaf: 30, every: 44, seed: 3, open: 'both' }),
    vine([[x + 30, y + h + 10], [x + 20, y + 90], [x + 52, y + 40], [x + 34, y - 14]], { w: 11, leaf: 24, every: 40, seed: 9, open: 'both' }),
    vine([[x + w - 30, y + h + 10], [x + w - 16, y + 110], [x + w - 48, y + 52], [x + w - 28, y - 14]], { w: 12, leaf: 26, every: 42, seed: 12, open: 'both' }),
    group(flowerArt('small', 'asleep', { z: false }), `translate(${x + 118} ${y + 84}) scale(0.56) rotate(-8 ${bud.cx} ${bud.cy})`),
  ].join('');
}

/** Inside: in through the open window, along the wall and the ceiling, round
 *  the pipe, over the cupboard, down the stairs and into the hall. */
export const VINES5_BOX = { x: 0, y: 0, w: 1280, h: 372 };
export function vines5(): string {
  const s: string[] = [];
  // Along the ceiling, from the stairs to the front door.
  s.push(vine([[-10, 30], [120, 12], [250, 32], [390, 12], [520, 30], [660, 12], [800, 24], [930, 10], [1060, 30], [1180, 12], [1294, 32]], { w: 14, leaf: 30, every: 60, seed: 21, open: 'both' }));
  // In over the window sill and down the wall behind the table.
  s.push(vine([[722, 236], [708, 252], [700, 282], [712, 318], [704, 348]], { w: 11, wEnd: 7, leaf: 22, every: 38, seed: 5, open: 'start' }));
  s.push(vine([[866, 238], [900, 250], [922, 236], [924, 200], [916, 160], [928, 118]], { w: 10, wEnd: 5, leaf: 22, every: 38, seed: 14, open: 'start' }));
  // Down from the ceiling: beside the cupboard and by the sampler.
  s.push(vine([[446, 18], [440, 60], [452, 92], [444, 126]], { w: 9, wEnd: 4, leaf: 20, every: 34, seed: 31, open: 'start' }));
  s.push(vine([[1108, 20], [1100, 60], [1112, 96], [1104, 132]], { w: 9, wEnd: 4, leaf: 20, every: 34, seed: 33, open: 'start' }));
  // Round the pipe, up to the ceiling.
  for (const y of [84, 132, 176]) s.push(vine([[636, y + 16], [654, y + 4], [674, y - 6]], { w: 8, leaf: 16, every: 18, seed: y, curls: false }));
  // Over the cupboard's top, a leaf on the clock.
  s.push(vine([[462, 90], [510, 80], [560, 90], [606, 80], [644, 92]], { w: 9, wEnd: 6, leaf: 19, every: 36, seed: 40 }));
  s.push(vineLeaf(988, 92, 22, 200), vineLeaf(1012, 94, 18, -20));
  // Down the stairs' wall.
  s.push(vine([[24, 18], [36, 60], [24, 104], [40, 146]], { w: 9, wEnd: 4, leaf: 20, every: 34, seed: 44, open: 'start' }));
  return s.join('');
}

// ---- the calendar and the clock --------------------------------------------------------------

/** The same calendar page on Tuesday: Monday crossed off, today circled. */
export const CAL5_BOX = { x: 330, y: 64, w: 74, h: 84 };
export function calendarTuesday(): string {
  // It ends where the backdrop's jars and books stand in front of it, and
  // goes down between them: Monday's page must not show there.
  const clip = '<clipPath id="ki5Cal"><path d="M330 64h74v71.6h-74zM357.8 134h16.2v6h-14.4zM384.4 134h18v6h-18z"/></clipPath>';
  const page = group(
    [
      inked('M0 0h56v66h-56z', '#fbf8f0', 1.6),
      rect(0, 0, 56, 26, { fill: '#5aa8d8', stroke: INK, sw: 1.2 }),
      path('M6 22q8 -14 14 -6q6 -10 12 -2q6 -8 14 2q4 -2 6 4h-46z', { fill: '#3a8a4a' }),
      circle(44, 8, 4, { fill: '#ffd34a' }),
      text(28, 35, 'TUESDAY', { size: 7, fill: RED }),
      ...[0, 1].flatMap((r) => [0, 1, 2, 3, 4, 5, 6].map((c) => rect(4 + c * 7, 38 + r * 6.4, 5.4, 4.6, { fill: '#e8e0d0' }))),
      path('M5 45.2l3.4 3M8.4 45.2l-3.4 3', { stroke: RED, sw: 1 }),
      ellipse(13.7, 46.7, 4.2, 3.8, { stroke: RED, sw: 1.2 }),
      // (Below this the jars and books on the shelf stand in front of it.)
      text(28, 57.6, 'CLASS TRIP!', { size: 7.4, fill: RED, family: HAND, weight: 700 }),
      circle(28, -2, 2, { fill: '#5a5a62', stroke: INK, sw: 0.8 }),
    ],
    'translate(340 72) rotate(2)'
  );
  return clip + group(page, undefined, 'clip-path="url(#ki5Cal)"');
}

/** The wall clock at eight (the minute hand is the room's own layer). */
export const CLOCK5_BOX = { x: KI.clock.x - 20, y: KI.clock.y - 20, w: 40, h: 40 };
export function clockEight(): string {
  const { x: cx, y: cy, r } = KI.clock;
  const s = [circle(cx, cy, r - 5, { fill: '#fdf8ea', stroke: INK, sw: 1.6 })];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const r0 = k % 3 ? r - 9 : r - 11;
    s.push(line([n1(cx + Math.sin(a) * r0), n1(cy - Math.cos(a) * r0)], [n1(cx + Math.sin(a) * (r - 7)), n1(cy - Math.cos(a) * (r - 7))], INK, k % 3 ? 1 : 2));
  }
  const a = (8 / 12) * Math.PI * 2;
  s.push(line([cx, cy], [n1(cx + Math.sin(a) * 10), n1(cy - Math.cos(a) * 10)], INK, 3));
  return s.join('');
}

// ---- the TV -----------------------------------------------------------------------------------

/** The old TV on the party box: Big Ben, green all over, the giant flower on
 *  top, and the cuckoo with a microphone (`f` 0/1; `talk`: his beak is open). */
export const TV_BOX = { x: 552, y: 256, w: 104, h: 112 };
/** Where the cuckoo's line comes from (over the set). */
export const TV_VOICE = { x: 604, y: 388 };
export function tv(f: number, talk: boolean): string {
  const x = 562;
  const y = 288;
  const w = 84;
  const h = 70;
  const s: string[] = [];
  // The aerial: a coat hanger, a leaf on it.
  s.push(path(`M${x + 42} ${y}L${x + 22} ${y - 26}M${x + 42} ${y}L${x + 66} ${y - 24}`, { stroke: INK, sw: 4 }) + path(`M${x + 42} ${y}L${x + 22} ${y - 26}M${x + 42} ${y}L${x + 66} ${y - 24}`, { stroke: '#c8ced6', sw: 1.8 }));
  s.push(circle(x + 22, y - 26, 2.6, { fill: '#c8ced6', stroke: INK, sw: 1.2 }), circle(x + 66, y - 24, 2.6, { fill: '#c8ced6', stroke: INK, sw: 1.2 }));
  s.push(vineLeaf(x + 58, y - 15, 15, 30));
  s.push(ellipse(x + w / 2, y + h + 5, 46, 4, { fill: '#5a2a1a', opacity: 0.35 }));
  for (const fx of [x + 10, x + w - 18]) s.push(inked(`M${fx} ${y + h - 2}h8l-1 8h-6z`, '#7a4a24', 1.4));
  s.push(inked(`M${x} ${y + 6}q0 -6 6 -6h${w - 12}q6 0 6 6v${h - 12}q0 6 -6 6h${12 - w}q-6 0 -6 -6z`, '#b8703a', 2.4));
  s.push(path(`M${x + 5} ${y + 4}h${w - 14}`, { stroke: '#e0a468', sw: 2 }), path(`M${x + 6} ${y + h - 4}h${w - 12}`, { stroke: '#8a4e22', sw: 3, opacity: 0.7 }));
  // The knobs and the loudspeaker.
  s.push(circle(x + w - 10, y + 16, 4, { fill: '#f2e4c0', stroke: INK, sw: 1.4 }), line([x + w - 10, y + 16], [x + w - 8, y + 13], INK, 1.4), circle(x + w - 10, y + 28, 4, { fill: '#f2e4c0', stroke: INK, sw: 1.4 }));
  s.push(path(`M${x + w - 14} ${y + 40}h8M${x + w - 14} ${y + 45}h8M${x + w - 14} ${y + 50}h8M${x + w - 14} ${y + 55}h8`, { stroke: '#5a3014', sw: 1.6 }));
  // The picture.
  const px = x + 7;
  const py = y + 7;
  const pw = 58;
  const ph = 54;
  const clip = `ki5Tv${f}${talk ? 't' : ''}`;
  s.push(defs(linear(`${clip}g`, 0, py, 0, py + ph, [[0, '#5ab4ec'], [1, '#d8f0ff']])) + `<clipPath id="${clip}"><rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="7"/></clipPath>`);
  const p: string[] = [rect(px, py, pw, ph, { fill: `url(#${clip}g)` })];
  const tx = px + 41;
  p.push(inked(`M${tx - 9} ${py + ph + 4}V${py + 22}h18V${py + ph + 4}z`, '#d8b878', 1.4));
  p.push(circle(tx, py + 31, 5.6, { fill: '#ffffff', stroke: INK, sw: 1.1 }), path(`M${tx} ${py + 31}v-4M${tx} ${py + 31}l3 1`, { stroke: INK, sw: 1 }));
  p.push(vine([[tx - 14, py + ph + 6], [tx + 10, py + 46], [tx - 10, py + 38], [tx + 9, py + 24], [tx, py + 14]], { w: 4, leaf: 9, every: 13, curls: false, seed: 4, open: 'both' }));
  p.push(group(flowerArt('small', f ? 'blink' : 'awake', { f }), `translate(${tx - 17} ${py - 8}) scale(0.35)`));
  // The cuckoo, our man at Big Ben.
  const by = py + 36 + (f ? 1 : 0);
  p.push(inked(`M${px + 4} ${py + ph + 4}q-2 -${ph - 34} 11 -${ph - 34}q13 0 11 ${ph - 34}z`, '#3a7ac8', 1.4));
  p.push(circle(px + 15, by, 8, { fill: '#5a9ae0', stroke: INK, sw: 1.4 }), circle(px + 17, by - 2, 2.8, { fill: '#ffffff', stroke: INK, sw: 0.8 }), circle(px + 18, by - 2, 1.2, { fill: INK }));
  p.push(talk ? inked(`M${px + 22} ${by - 1}l8 -4l-6 5l6 5z`, '#ffb03a', 1.1) : inked(`M${px + 22} ${by - 2}l8 2l-8 3z`, '#ffb03a', 1.1));
  p.push(path(`M${px + 11} ${by - 8}l-1 -5M${px + 14} ${by - 8}l1 -5`, { stroke: INK, sw: 1.4 }));
  p.push(path(`M${px + 27} ${py + ph}l3 -9`, { stroke: INK, sw: 2.6 }), circle(px + 31, py + ph - 11, 3, { fill: '#4a4a56', stroke: INK, sw: 1 }));
  p.push(rect(px, py + ph - 9, pw, 9, { fill: RED }), text(px + 14, py + ph - 2, 'NEWS', { size: 7, fill: '#ffffff' }));
  p.push(path(`M${px + 4} ${py + 14}q2 -9 12 -10`, { stroke: '#ffffff', sw: 3, opacity: 0.6 }));
  s.push(group(p, undefined, `clip-path="url(#${clip})"`), `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="7" fill="none" stroke="${INK}" stroke-width="2.2"/>`);
  return s.join('');
}

// ---- the duster -------------------------------------------------------------------------------

/** Pink ostrich feathers on a stick: the feathers at the top, the hand's end below. Frame 44×92. */
export const DUSTER = { w: 44, h: 92, grip: 0.9 };
export function duster(f = 0): string {
  const s: string[] = [];
  const cx = 22;
  s.push(path(`M${cx} 40V88`, { stroke: INK, sw: 7 }), path(`M${cx} 40V88`, { stroke: '#a8622c', sw: 4 }), path(`M${cx - 1} 50V84`, { stroke: '#d89a58', sw: 1.2 }));
  const feathers: Array<[number, number, string]> = [[-46, 26, '#e0559a'], [46, 26, '#e0559a'], [-24, 34, '#f27ab8'], [24, 34, '#f27ab8'], [0, 38, '#ff9acb'], [-62, 18, '#f27ab8'], [62, 18, '#f27ab8']];
  for (const [a, l, c] of feathers) {
    const r = a + (f ? 7 : -7);
    s.push(group(inked(`M0 0C-9 ${-l * 0.35} -8 ${-l * 0.85} 0 ${-l}C8 ${-l * 0.85} 9 ${-l * 0.35} 0 0Z`, c, 1.7) + path(`M0 -3V${-l * 0.8}M0 ${-l * 0.35}l-4 -4M0 ${-l * 0.35}l4 -4M0 ${-l * 0.6}l-3 -4M0 ${-l * 0.6}l3 -4`, { stroke: '#b83a7a', sw: 0.9 }), `translate(${cx} 44) rotate(${r}) scale(0.94)`));
  }
  s.push(inked(`M${cx - 5} 42h10v7h-10z`, '#ffd34a', 1.4));
  return s.join('');
}

/** On its hook, feathers down. */
export const DUSTER_BOX = { x: 383, y: 144, w: 46, h: 100 };
export function dusterHanging(): string {
  const { x, y } = DUSTER_BOX;
  return (
    inked(`M${x + 17} ${y + 1}h12v7h-12z`, '#a8622c', 1.4) +
    path(`M${x + 23} ${y + 6}q7 1 5 7`, { stroke: INK, sw: 3 }) +
    group(duster(), `translate(${x + 45} ${y + 100}) rotate(180)`)
  );
}
