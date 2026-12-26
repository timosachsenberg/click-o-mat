/**
 * No picture of the English game is cut off at the edge of its layer: a
 * layer shows its markup in a box of exactly its size, so whatever is drawn
 * past it ends in a straight line, without a warning.
 *
 * Every svg, image and animation layer of every room is collected in the
 * state of every developer scene, and (in the scene's own room) with each
 * flag its layers read flipped. Each distinct picture is drawn once more
 * with a margin round it, and what lands in the margin counts. Nothing is
 * played: the pictures come from the content itself.
 *
 *   CLIP_LIST=1 node tests/run-all.mjs verify-clipping   # list the allowed ones, too
 */
import { chromium } from 'playwright';

const url = new URL(process.env.BASE_URL ?? 'http://localhost:5173');
url.searchParams.set('game', 'english');
url.searchParams.set('dev', '');

/** Cut this far (px) over this long an edge (px), a picture counts as cut:
 *  less is the rim of an outline or a soft shadow. */
const MIN_DEPTH = 3;
const MIN_EDGE = 3;

/** Cuts that nobody sees, or that are meant: 'room/layer' → its sides and why. */
const ALLOWED = {
  'bedroom/sky': { sides: 'left right top', why: 'behind the window frame' },
  'bedroom/sky5': { sides: 'left right top', why: 'behind the window frame' },
  'bedroom/rain4': { sides: 'left right top bottom', why: 'behind the window frame' },
  'bedroom/shelfbooks': { sides: 'right', why: 'behind the ladder' },
  'bedroom/shoot4': { sides: 'top', why: 'the shoot comes out of the crack in the ceiling there' },
  'kitchen/garden': { sides: 'left right top bottom', why: 'behind the window frame' },
  'kitchen/rain4': { sides: 'left right top', why: 'behind the window frame' },
  'kitchen/rain4s': { sides: 'left bottom', why: 'behind the window frame' },
  'kitchen/tendril': { sides: 'top', why: 'behind the lamp' },
  'kitchen/tendril4': { sides: 'top', why: 'behind the lamp' },
  'kitchen/fridgeopen': { sides: 'top', why: 'only the faint glow of the fridge\'s light' },
  'kitchen/jungle5': { sides: 'left right top bottom', why: 'behind the window frame' },
  'market/giantfar': { sides: 'bottom', why: 'behind the roofs' },
  'market/ducks': { sides: 'bottom', why: 'behind the towpath\'s edge' },
  'market/boat': { sides: 'left top', why: 'behind the bridge: only the arch shows it' },
  'market/toyempty': { sides: 'left right bottom', why: 'behind the shop window\'s frame' },
  'market/counter': { sides: 'right', why: 'the faint end of its floor shadow, behind the flower stall' },
  'canteen/yard': { sides: 'right bottom', why: 'behind the window frame' },
  'canal/giant': { sides: 'bottom', why: 'behind the quay' },
  'roof/plantroof': { sides: 'left', why: 'the tip of a leaf, dark on dark slates' },
};

const browser = await chromium.launch();
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  await page.goto(url.toString(), { timeout: 90000 });
  await page.waitForFunction(() => window.__engine?.state && window.__engine.devScenes?.length > 0, null, { timeout: 90000 });
  const res = await page.evaluate(async () => {
    const PAD = 60;
    const ALPHA = 24;
    const e = window.__engine;
    const S = e.state;
    const base0 = { ...S.flags };
    const found = new Map();
    const problems = new Set();
    let reads = null;
    const getFlag = S.getFlag.bind(S);
    S.getFlag = (k) => {
      reads?.add(k);
      return getFlag(k);
    };

    const collect = (roomId, scene) => {
      const def = e.rooms[roomId];
      const size = def.size ?? { w: 960, h: 450 };
      const { layers, assets } = def;
      const images = new Map((assets?.svgImages ?? []).map((i) => [i.key, i]));
      const anims = new Map((assets?.anims ?? []).map((a) => [a.key, a]));
      const add = (l, w, h, markup) => {
        // A staged layer waits, invisible, at 0,0 until its scene places it:
        // the room's border says nothing about it.
        const staged = !(l.x || l.y) && l.alpha === 0;
        const key = [roomId, l.id, l.x ?? 0, l.y ?? 0, w, h, markup].join('|');
        if (!found.has(key)) found.set(key, { room: roomId, id: l.id, x: l.x ?? 0, y: l.y ?? 0, w, h, markup, staged, size, scene });
      };
      for (const l of layers) {
        if (l.svg !== undefined) add(l, l.w ?? size.w, l.h ?? size.h, typeof l.svg === 'function' ? l.svg(S) : l.svg);
        else if (l.anim || l.image) {
          const keys = l.anim ? anims.get(l.anim)?.textures : [l.image];
          if (!keys) problems.add(`${roomId}/${l.id}: no animation ${l.anim}`);
          for (const k of keys ?? []) {
            const i = images.get(k);
            if (i) add(l, i.width, i.height, i.svg);
            else problems.add(`${roomId}/${l.id}: no picture ${k}`);
          }
        }
      }
    };
    const others = (v) => (typeof v === 'number' ? [0, 1, 2, 3, 4, 5].filter((n) => n !== v) : typeof v === 'string' ? [undefined] : v ? [false] : [true, 1, 2, 3]);
    const rooms = Object.keys(e.rooms);
    for (const sc of [{ id: 'new game', room: rooms[0], flags: {} }, ...e.devScenes]) {
      const base = { ...base0, ...sc.flags };
      if (sc.items) S.inventory = [...sc.items];
      for (const room of rooms) {
        S.flags = { ...base };
        reads = room === sc.room ? new Set() : null;
        collect(room, sc.id);
        const flags = [...(reads ?? [])];
        reads = null;
        for (const k of flags) {
          for (const v of others(base[k])) {
            S.flags = { ...base, [k]: v };
            collect(room, `${sc.id}, ${k}=${v}`);
          }
        }
      }
    }

    // Draw each with a margin and look at the margin.
    const cuts = new Map();
    let drawn = 0;
    const one = async (f) => {
      const [w, h] = [f.w + 2 * PAD, f.h + 2 * PAD];
      const img = new Image();
      img.src = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${-PAD} ${-PAD} ${w} ${h}">${f.markup}</svg>`], { type: 'image/svg+xml' }));
      try {
        await img.decode();
      } catch {
        problems.add(`${f.room}/${f.id}: does not decode (${f.scene})`);
        return;
      } finally {
        URL.revokeObjectURL(img.src);
      }
      drawn++;
      const c = document.createElement('canvas');
      c.width = Math.ceil(w);
      c.height = Math.ceil(h);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      for (const side of ['left', 'right', 'top', 'bottom']) {
        const across = side === 'left' || side === 'right';
        let edge = 0;
        let depth = 0;
        for (let i = 0; i < Math.floor(across ? f.h : f.w); i++) {
          let cut = 0;
          for (let k = 0; k < PAD; k++) {
            const far = side === 'left' || side === 'top' ? PAD - 1 - k : PAD + Math.ceil(across ? f.w : f.h) + k;
            const [x, y] = across ? [far, PAD + i] : [PAD + i, far];
            if (x >= c.width || y >= c.height) break;
            if (!f.staged) {
              const [rx, ry] = [f.x + x - PAD, f.y + y - PAD];
              if (rx < 0 || ry < 0 || rx >= f.size.w || ry >= f.size.h) break; // out of the room anyway
            }
            if (d[(y * c.width + x) * 4 + 3] >= ALPHA) cut = k + 1;
          }
          if (cut) edge++;
          depth = Math.max(depth, cut);
        }
        const key = `${f.room}/${f.id} ${side}`;
        const was = cuts.get(key);
        if (depth && (!was || depth > was.depth)) cuts.set(key, { layer: `${f.room}/${f.id}`, side, depth, edge, scene: f.scene });
      }
    };
    // (Backdrops and close-ups fill the screen: their border is the screen's.)
    const todo = [...found.values()].filter((f) => !(f.w >= 960 && f.h >= 450));
    for (const f of todo) await one(f);
    return { rooms: rooms.length, names: [...new Set([...found.values()].map((f) => f.room))], layers: new Set([...found.values()].map((f) => `${f.room}/${f.id}`)).size, pictures: todo.length, drawn, cuts: [...cuts.values()], problems: [...problems] };
  });

  const missing = ['square', 'clockroom'].filter((r) => !res.names.includes(r));
  check("chapter 5's own rooms are among them", missing.length === 0, missing.join(', '));
  check('every room\'s pictures collected and drawn', res.rooms >= 10 && res.pictures > 300 && res.drawn === res.pictures && !res.problems.length, `${res.rooms} rooms, ${res.layers} layers, ${res.drawn} pictures${res.problems.length ? `: ${res.problems.join('; ')}` : ''}`);
  const real = res.cuts.filter((c) => c.depth >= MIN_DEPTH && c.edge >= MIN_EDGE);
  const say = (c) => `${c.layer}: ${c.depth} px missing ${{ left: 'on the left', right: 'on the right', top: 'at the top', bottom: 'at the bottom' }[c.side]}, over ${c.edge} px (${c.scene})`;
  const allowed = (c) => ALLOWED[c.layer]?.sides.split(' ').includes(c.side);
  const bad = real.filter((c) => !allowed(c));
  for (const c of bad) check(`cut off: ${say(c)}`, false);
  check('no picture is cut off at its layer\'s edge', bad.length === 0, `${real.length - bad.length} allowed`);
  if (process.env.CLIP_LIST) for (const c of real.filter(allowed)) console.log(`  allowed: ${say(c)}: ${ALLOWED[c.layer].why}`);
  // An entry nobody needs any more would hide the next fault.
  const stale = Object.entries(ALLOWED).flatMap(([layer, a]) => a.sides.split(' ').filter((side) => !real.some((c) => c.layer === layer && c.side === side)).map((side) => `${layer} ${side}`));
  check('every allowed cut is still there', stale.length === 0, stale.join(', '));
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} FAILED` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
