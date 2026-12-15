import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { makeSettle, untilClickMayAct } from './helpers.mjs';

// "Just Add Water!", chapter 2 (spec §9.7, items 2–8 and 10; item 9, chapter 1
// unchanged, is verify-english.mjs): every chapter-2 developer scene; the
// handover from chapter 1 (its card, an old save from the end of chapter 1,
// New Game untouched, Esc at both chapter seams); the whole chapter played
// through the real UI from `classroom-end` to `chapter2Done` with the German
// help on, in the spec's order, with the refusals that guard its dead ends on
// the way; the order variants; the phone in every chapter-2 room; chapter 1's
// market, then chapter 2's market, kitchen and bedroom in one page with no
// texture missing; how long the long scenes take at the normal text speed;
// and greps of the chapter's text.
//
// The jobs below run side by side, each in a tab of its own (a new browser
// context: no saves, no settings): the timing jobs mostly wait for scenes to
// play at their real speed, so they run next to the playthrough instead of
// after it. C2_PARALLEL=<n> runs at most n at a time, C2_JOBS=<names> only
// the jobs named (see JOBS at the end). A scene's time is
// measured on the game clock (the sum of the frame times the scene's timers
// and tweens run on), so a busy machine does not stretch it; the stopwatch
// time is printed next to it.

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOT = process.env.SHOT_DIR ?? '.';
const SRC = fileURLToPath(new URL('../src/english/', import.meta.url));
const withGame = (id, params = {}) => {
  const u = new URL(BASE);
  u.searchParams.set('game', id);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
};

const suiteT0 = Date.now();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
  if (!ok) process.exitCode = 1;
};
/** Every text shown without its German while the help was on, over all tabs. */
const misses = new Set();

/** The long stretches without a click, at the normal text speed and the
 *  English game's reading pace (`readingPace: 3`), German help off (spec
 *  §9.7.8): each from the player's click (or the start of a scene that
 *  comes after the player's turn) to the moment the player has control
 *  again, and each under 60 s. The times measured when the scenes were cut
 *  and split to fit (s), for comparison. */
const SPEC_LIMIT = 60;
const TIMING = {
  'the handover (the last pick of chapter 1 to the turn)': 40.9,
  'the opening (after the turn)': 42.1,
  'the opening (Talk to Wanda after the class has gone)': 37.0,
  'classLeaves (the last word to the turn)': 52.5,
  'wandaJoins (the door in the turn)': 38.7,
  'the market arrival (the door to the turn)': 53.3,
  'the market arrival (after the turn)': 28.1,
  'makeWay ("Steve can watch your stall!" to control)': 52.4,
  'the canal arrival (the steps to control)': 47.1,
  'the school call (its last answer to the turn)': 39.0,
  'clubArrives (Mrs Twigg still up)': 44.4,
  'clubArrives (Mrs Twigg down: with twiggClass)': 53.3,
  'twiggSlides (no club)': 47.5,
  'twiggSlides (club here: with twiggClass)': 52.4,
  mouseScare: 55.3,
  'the mice trade (the gold ball to control)': 52.7,
  'shrink and the HOORAY (to the pointer question)': 52.8,
  'finale (the pointer to the evening card, to the turn)': 54.0,
  'sting (after the turn)': 41.7,
};
const timings = [];

// ---- a tab and its helpers (as in verify-english.mjs) ---------------------------------------

async function newDriver(name) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || (m.type() === 'warning' && m.text().startsWith('lang.ts'))) errors.push(m.text());
  });
  page.on('crash', () => {
    console.log(`FAIL  [${name}] the browser tab did not crash  (out of memory?)`);
    process.exit(1);
  });
  const settle = makeSettle(page, { stopAtChoices: true, interval: 200 });
  const settleAll = makeSettle(page, { interval: 200 });
  const ok = (label, good, extra = '') => check(`[${name}] ${label}`, good, extra);

  let box;
  const gx = (x) => box.x + (x / 960) * box.width;
  const gy = (y) => box.y + (y / 600) * box.height;
  const click = (x, y) => page.mouse.click(gx(x), gy(y));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const until = async (fn, ms = 10000, every = 150) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(every)) if (await fn()) return true;
    return !!(await fn());
  };
  const gatherMisses = async () => {
    for (const m of (await ev(() => [...(window.__engine?.glossMisses ?? [])]).catch(() => [])) ?? []) misses.add(m);
  };
  /** Kit's and Wanda's lines of the pages this tab has left (see `listen`),
   *  and of the page it shows: each with where its speaker stood in the
   *  picture. */
  const speakerLinesBefore = [];
  const speakerLines = async () => [...speakerLinesBefore, ...((await ev(() => window.__speakerLines ?? []).catch(() => [])) ?? [])];
  const gatherPage = async () => {
    await gatherMisses();
    speakerLinesBefore.push(...((await ev(() => window.__speakerLines ?? []).catch(() => [])) ?? []));
  };
  const flag = (k) => ev((k) => window.__engine.state.getFlag(k), k);
  const inv = () => ev(() => [...window.__engine.state.inventory]);
  const has = async (id) => (await inv()).includes(id);
  const room = () => ev(() => window.__engine.state.currentRoom);
  const roomUp = () => ev(() => !!window.__engine?.roomScene?.roomDef && !!window.__engine.state.currentRoom);

  /**
   * Every line spoken, and the scene clock. The room scene's own Phaser event
   * for each new text object — only listened to — notes the line as it
   * appears (the German under it, the italic gloss, apart, with its room); a
   * per-frame hook sums the game's frame times and notes when a scene starts
   * and ends, when the room changes, when a watched flag flips and when an
   * input of the player's turn changes (the engine's count of the player's
   * actions, the sentence being built, the options menu, a dialog), each with
   * the game time and the stopwatch time. Installed in the frame the room
   * scene comes up.
   */
  const listen = () =>
    page.waitForFunction(
      () => {
        const e = window.__engine;
        const rs = e?.roomScene;
        if (!rs) return false;
        if (!window.__heard) {
          window.__heard = [];
          window.__glossed = [];
          window.__rec = [];
          const R = { t: 0, busy: null, scene: null, room: null, flags: {}, act: null, sel: null, menu: null, dialog: null };
          const push = (x) => window.__rec.push({ ...x, t: R.t, w: performance.now() });
          // The suite notes its own timed clicks (`stamp`) and reads the clock.
          window.__stamp = () => push({ k: 'click' });
          window.__clock = () => R.t;
          window.__speakerLines = [];
          const PICTURED = { [e.actors.wanda.talkColor]: 'wanda', [e.actors.player.talkColor]: 'kit' };
          rs.sys.events.on('addedtoscene', (o) => {
            if (o.type !== 'Text' || !o.text) return;
            if (o.style?.fontStyle === 'italic') window.__glossed.push({ text: o.text, room: e.state.currentRoom });
            else {
              window.__heard.push(o.text);
              push({ k: 'text', text: o.text });
              // A line of Kit's or Wanda's (their colours: Kit, the actor
              // `wanda` or, in chapter 1's classroom, Wanda's voice over the
              // drawn class; not the ▼ of a held line): where its speaker
              // stands in the picture as it shows. The speaker holds the text
              // as its `speech` once `add.text` has returned, so look for it a
              // moment later; and read the picture once a frame has been
              // drawn with the line (a line said as a room comes up appears
              // before the camera has moved to the new room).
              const voice = PICTURED[o.style?.color];
              if (voice && o.text !== '▼') {
                const room = e.state.currentRoom, pan = !!rs.cameraReleased;
                queueMicrotask(() => {
                  const a = [...rs.actors.values()].find((x) => x.speech === o);
                  requestAnimationFrame(() =>
                    requestAnimationFrame(() => {
                      const v = rs.cameras.main.worldView;
                      window.__speakerLines.push({ voice, text: o.text, room, who: a?.def.id ?? null, x: a ? Math.round(a.x - v.x) : null, view: Math.round(v.width), pan });
                    })
                  );
                });
              }
            }
          });
          const WATCH = ['c2Started', 'chapterDone', 'classQuiet', 'clubHere', 'twiggDown', 'peanutOut', 'peanutSmall', 'chapter2Done'];
          rs.game.events.on('step', (_time, delta) => {
            R.t += delta;
            const busy = e.busy;
            const scene = e.busy && !e.interruptible;
            const r = e.state.currentRoom;
            if (busy !== R.busy) push({ k: (R.busy = busy) ? 'busy' : 'idle' });
            if (scene !== R.scene) push({ k: (R.scene = scene) ? 'scene' : 'noscene' });
            if (r !== R.room) push({ k: 'room', room: (R.room = r) });
            for (const f of WATCH) {
              const v = !!e.state.getFlag(f);
              if (v !== !!R.flags[f]) push({ k: 'flag', f, v: (R.flags[f] = v) });
            }
            const sel = `${e.selectedVerb ?? ''}|${e.pendingItem ?? ''}`;
            if (e.playerActs !== R.act) push({ k: 'act', v: (R.act = e.playerActs) });
            if (sel !== R.sel) push({ k: 'sel', v: (R.sel = sel) });
            if (e.menuOpen !== R.menu) push({ k: 'menu', v: (R.menu = e.menuOpen) });
            if (e.dialogMode !== R.dialog) push({ k: 'dialog', v: (R.dialog = e.dialogMode) });
          });
        }
        return true;
      },
      null,
      { polling: 'raf', timeout: 30000 }
    );
  const heard = () => ev(() => window.__heard ?? []);
  const mark = async () => (await heard()).length;
  const said = async (line, since = 0) => (await heard()).slice(since).some((l) => (typeof line === 'string' ? l === line : line.test(l)));
  const count = async (line, since = 0) => (await heard()).slice(since).filter((l) => l === line).length;
  const glossedLines = () => ev(() => window.__glossed ?? []);
  const glossedAs = async (line) => {
    const de = await ev((l) => window.__engine.glossOf(l), line);
    return !!de && (await glossedLines()).some((g) => g.text === de);
  };
  const lastLines = async (n = 5) => (await heard().catch(() => [])).slice(-n).join(' | ');
  const rec = () => ev(() => window.__rec ?? []);
  const recMark = async () => (await rec()).length;
  /** The game clock (ms), and a wait on it: a busy machine does not shorten it. */
  const clock = () => ev(() => window.__clock?.() ?? 0);
  const gameWait = async (ms) => {
    const t0 = await clock();
    await until(async () => (await clock()) - t0 >= ms, ms * 4 + 10000, 100);
  };
  /** Wait until `fn()` holds, for at most `ms` of game time (a busy machine
   *  slows the game clock as much as the game: a wall-clock limit would run
   *  out first there); `skip`: skip lines meanwhile. */
  const untilGame = async (fn, ms, { skip = false } = {}) => {
    const t0 = await clock();
    const wallEnd = Date.now() + ms * 6 + 30000; // in case the clock stops
    while (Date.now() < wallEnd) {
      if (await fn()) return true;
      if ((await clock()) - t0 >= ms) break;
      if (skip) await ev(() => window.__engine.busy && !window.__engine.interruptible && window.__engine.events.emit('skipLine'));
      await wait(100);
    }
    return !!(await fn());
  };

  /** Open the game at `url` and start it from the title (with no save to
   *  continue, a click off the game picker is NEW GAME, or the `?dev` scene). */
  const start = async (url) => {
    await gatherPage();
    for (let k = 0; k < 3; k++) {
      await page.goto(url, { timeout: 90000 }); // a busy machine can take a while to serve the dev build
      // The canvas comes once the game's chunk is in: with every tab busy and
      // a fresh dev server, that took more than half a minute once.
      const t0 = Date.now();
      if (!(await page.waitForSelector('canvas', { timeout: 90000 }).catch(() => null))) continue;
      if (Date.now() - t0 > 20000) console.log(`  (note: [${name}] the canvas took ${Math.round((Date.now() - t0) / 1000)} s at ${url})`);
      await wait(2500);
      box = await page.locator('canvas').boundingBox();
      for (let i = 0; i < 8 && !(await roomUp()); i++) {
        await click(480, 300);
        await listen().catch(() => {});
        await until(roomUp, 5000);
      }
      if (await roomUp()) {
        await listen();
        return;
      }
    }
    throw new Error(`the game never started at ${url}`);
  };

  const seq = () => ev(() => window.__engine.roomScene.interactionSeq);
  const camX = () => ev(() => window.__engine.roomScene.cameras.main.scrollX);
  const camSettle = async () => {
    let last = await camX();
    for (let i = 0; i < 40; i++) {
      await wait(100);
      const x = await camX();
      if (Math.abs(x - last) < 0.5) return;
      last = x;
    }
  };
  /** Where to click a hotspot now (see verify-english.mjs): a point where
   *  the room's own hit test finds it, on screen if possible, clear of the
   *  characters, near its middle. Null if the hotspot isn't there. */
  const spot = (id) =>
    ev((id) => {
      const e = window.__engine, rs = e.roomScene, c = rs.cameras.main;
      const shown = (h) => !h.visible || h.visible(e.state);
      const hs = rs.roomDef.hotspots.find((h) => h.id === id && shown(h));
      if (!hs) return null;
      let bx, mid;
      if (hs.actor) {
        const a = rs.actors.get(hs.actor);
        if (!a) return null;
        const b = a.sprite.getBounds();
        bx = { x: b.x, y: b.y, w: b.width, h: b.height };
        mid = { x: a.x, y: a.y - a.sprite.displayHeight * 0.55 };
      } else if (hs.rect) {
        bx = { ...hs.rect };
        mid = { x: bx.x + bx.w / 2, y: bx.y + bx.h / 2 };
      } else if (hs.polygon) {
        const xs = hs.polygon.map((p) => p.x), ys = hs.polygon.map((p) => p.y);
        bx = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
        mid = { x: bx.x + bx.w / 2, y: bx.y + bx.h / 2 };
      } else return null;
      const others = rs.roomDef.hotspots
        .filter((h) => h.actor && h.id !== id && shown(h))
        .map((h) => rs.actors.get(h.actor)?.sprite.getBounds())
        .filter(Boolean);
      const step = Math.max(2, Math.min(bx.w, bx.h) / 14);
      let best = null;
      for (let y = bx.y + 1; y < bx.y + bx.h; y += step) {
        for (let x = bx.x + 1; x < bx.x + bx.w; x += step) {
          if (rs.hotspotAt({ x, y })?.id !== id) continue;
          const sx = x - c.scrollX, sy = y - c.scrollY;
          const onScreen = sx > 6 && sx < 954 && sy > 6 && sy < 444 && !(sx > 790 && sy < 50);
          const clear = Math.min(80, ...others.map((b) => Math.max(b.x - x, x - b.right, b.y - y, y - b.bottom)));
          const score = (onScreen ? 0 : 1e6) - clear * 100 + Math.hypot(x - mid.x, y - mid.y);
          if (!best || score < best.score) best = { x, y, sx, sy, onScreen, score };
        }
      }
      return best;
    }, id);
  const floorNear = (x, y) =>
    ev(({ x, y }) => {
      const rs = window.__engine.roomScene, c = rs.cameras.main;
      let best = null;
      for (let dy = -90; dy <= 90; dy += 6) {
        for (let dx = -150; dx <= 150; dx += 10) {
          const p = { x: x + dx, y: y + dy };
          const sx = p.x - c.scrollX, sy = p.y - c.scrollY;
          if (sx < 20 || sx > 940 || sy < 20 || sy > 444) continue;
          if (!rs.walkArea.contains(p) || rs.hotspotAt(p)) continue;
          const d = Math.hypot(dx, dy);
          if (!best || d < best.d) best = { x: p.x, y: p.y, sx, sy, d };
        }
      }
      return best;
    }, { x, y });
  /** Click a screen point in the room and make sure the room acted on it.
   *  `timed`: don't wait for (and skip the lines of) what it started. */
  const clickRoom = async (point, label, before = async () => {}, { timed = false } = {}) => {
    for (let k = 0; k < 4; k++) {
      await settle();
      if (await ev(() => window.__engine.choicesShowing)) throw new Error(`a dialog waits for a choice (${label})`);
      await before();
      await camSettle();
      const p = await point();
      const s0 = await seq();
      if (timed) await ev(() => window.__stamp?.());
      await click(p.sx, p.sy);
      if (await until(async () => (await seq()) !== s0, 4000, 100)) {
        if (timed) return;
        await wait(60);
        await settle();
        return;
      }
    }
    throw new Error(`the room never took the click (${label})`);
  };
  const walkTo = (x, y, label = `walk to ${x},${y}`) =>
    clickRoom(async () => {
      const p = await floorNear(x, y);
      if (!p) throw new Error(`no free floor near ${x},${y} (${label})`);
      return p;
    }, label);
  const bringOnScreen = async (tx) => {
    for (let i = 0; i < 8; i++) {
      await camSettle();
      const cx = await camX();
      if (tx - cx > 40 && tx - cx < 900) return;
      const ky = await ev(() => window.__engine.roomScene.actors.get(window.__engine.state.activeChar).y);
      await walkTo(tx > cx + 480 ? cx + 900 : cx + 60, ky, `towards x ${Math.round(tx)}`);
    }
    throw new Error(`could not bring x ${tx} on screen`);
  };
  /** A scene that started by itself (the rest after a player's turn, c2.ts
   *  giveTurn) takes clicks on verbs and slots as line skips: wait it out. */
  const settleIfScene = async () => {
    if (await ev(() => window.__engine.busy && !window.__engine.interruptible)) await settle();
  };
  const selectVerb = async (id) => {
    for (let k = 0; k < 4; k++) {
      if (await ev((id) => window.__engine.selectedVerb === id, id)) return;
      await settleIfScene();
      const p = await ev((id) => {
        const b = window.__engine.uiScene.verbTexts.get(id).getBounds();
        return { x: b.centerX, y: b.centerY };
      }, id);
      await untilClickMayAct(page);
      await click(p.x, p.y);
      if (await until(() => ev((id) => window.__engine.selectedVerb === id, id), 2500, 100)) return;
    }
    throw new Error(`could not select the verb ${id}`);
  };
  const slotPoint = async (id) => {
    for (let k = 0; k < 6; k++) {
      const r = await ev((id) => {
        const e = window.__engine, ui = e.uiScene, n = ui.invSlots.length;
        const i = e.state.inventory.indexOf(id);
        if (i < 0) return { missing: true };
        const onPage = Math.floor(i / n);
        if (onPage !== ui.invPage) {
          const b = (onPage > ui.invPage ? ui.invNext : ui.invPrev).getBounds();
          return { arrow: { x: b.centerX, y: b.centerY } };
        }
        const slot = ui.invSlots[i % n], b = slot.bg.getBounds();
        return { x: b.centerX, y: b.centerY, shows: slot.itemId };
      }, id);
      if (r.missing) throw new Error(`no ${id} in the inventory: ${(await inv()).join(',')}`);
      if (r.arrow) await click(r.arrow.x, r.arrow.y);
      else if (r.shows === id) return r;
      await wait(250);
    }
    throw new Error(`no slot shows ${id}`);
  };
  const inHand = (verbId, id) => ev(({ verbId, id }) => window.__engine.pendingItem === id && window.__engine.pendingItemVerb === verbId, { verbId, id });
  const takeInHand = async (verbId, id) => {
    for (let k = 0; k < 4; k++) {
      if (await inHand(verbId, id)) return;
      await selectVerb(verbId);
      await settleIfScene();
      const p = await slotPoint(id);
      await untilClickMayAct(page);
      await click(p.x, p.y);
      if (await until(() => inHand(verbId, id), 2500, 100)) return;
    }
    throw new Error(`could not take ${id} in hand (${verbId})`);
  };
  const onHotspot = async (id, before, label, opts) => {
    const p0 = await spot(id);
    if (!p0) throw new Error(`no hotspot "${id}" in the ${await room()} now (${label})`);
    if (!p0.onScreen) await bringOnScreen(p0.x);
    await clickRoom(
      async () => {
        const p = await spot(id);
        if (!p?.onScreen) throw new Error(`hotspot "${id}" isn't on screen (${label})`);
        return p;
      },
      label,
      before,
      opts
    );
  };
  const doVerb = (verbId, id, opts) => onHotspot(id, () => selectVerb(verbId), `${verbId} ${id}`, opts);
  const useOn = (item, id, opts) => onHotspot(id, () => takeInHand('use', item), `use ${item} with ${id}`, opts);
  const giveTo = (item, id, opts) => onHotspot(id, () => takeInHand('give', item), `give ${item} to ${id}`, opts);
  /** Use + an item that acts at once (the phone). */
  const useItem = async (id) => {
    await settle();
    await selectVerb('use');
    await settleIfScene();
    const p = await slotPoint(id);
    await untilClickMayAct(page);
    await click(p.x, p.y);
    if (!(await until(() => ev((id) => window.__engine.busy || !window.__engine.state.inventory.includes(id), id), 4000, 100))) throw new Error(`using ${id} did nothing`);
    await settle();
  };
  const combine = async (a, b) => {
    await settle();
    await takeInHand('use', a);
    const p = await slotPoint(b);
    await untilClickMayAct(page);
    await click(p.x, p.y);
    if (!(await until(() => ev(() => window.__engine.busy || !window.__engine.pendingItem), 4000, 100))) throw new Error(`${a} + ${b} did nothing`);
    await settle();
  };
  const choiceList = () =>
    ev(() =>
      window.__engine.uiScene.choiceContainer.list
        .filter((o) => o.type === 'Text' && o.visible && o.text.startsWith('● '))
        .map((o) => {
          const b = o.getBounds();
          return { text: o.text.slice(2), x: b.centerX, y: b.centerY };
        })
    );
  /** Every choice text of the dialog on screen (all its pages). */
  const allChoices = async () => {
    const seen = [];
    for (let p = 0; p < 5; p++) {
      for (const c of await choiceList()) if (!seen.includes(c.text)) seen.push(c.text);
      const nav = await ev(() => {
        const n = window.__engine.uiScene.choiceContainer.list.find((o) => o.type === 'Text' && o.visible && o.style?.fontStyle === 'bold');
        if (!n) return null;
        const b = n.getBounds();
        return { x: b.centerX, y: b.centerY, text: n.text };
      });
      if (!nav) break;
      await untilClickMayAct(page);
      await click(nav.x, nav.y);
      await wait(200);
    }
    return seen;
  };
  /** Pick a dialog choice by its text (leafing through the pages), then let
   *  the dialog go on to its next choices or its end (`timed`: don't wait). */
  const pick = async (text, { timed = false } = {}) => {
    if (!(await until(() => ev(() => window.__engine.choicesShowing), 15000))) throw new Error(`no choices for "${text}"`);
    let c = null;
    const seen = new Set();
    for (let p = 0; p < 5 && !c; p++) {
      const list = await choiceList();
      list.forEach((l) => seen.add(l.text));
      c = list.find((l) => l.text === text);
      if (c) break;
      const nav = await ev(() => {
        const n = window.__engine.uiScene.choiceContainer.list.find((o) => o.type === 'Text' && o.visible && o.style?.fontStyle === 'bold');
        if (!n) return null;
        const b = n.getBounds();
        return { x: b.centerX, y: b.centerY };
      });
      if (!nav) break;
      await untilClickMayAct(page);
      await click(nav.x, nav.y);
      await wait(200);
    }
    if (!c) throw new Error(`no choice "${text}" in: ${[...seen].join(' | ')}`);
    await ev(() => window.__engine.uiScene.choiceContainer.list.forEach((o) => (o.__picked = true)));
    const gone = () => ev(() => !window.__engine.choicesShowing || !window.__engine.uiScene.choiceContainer.list.some((o) => o.__picked && o.visible));
    for (let k = 0; k < 3 && !(await gone()); k++) {
      // Fresh choices (or a page just turned) take no click in their first
      // 0.3 s, and a refused click starts that wait again.
      await untilClickMayAct(page);
      if (timed) await ev(() => window.__stamp?.());
      await click(c.x, c.y);
      await until(gone, 2500, 100);
    }
    if (!(await gone())) throw new Error(`the choice "${text}" wasn't taken`);
    if (!timed) await settle();
  };
  const choicesShowing = () => ev(() => window.__engine.choicesShowing);
  const choicesGlossed = () =>
    ev(() => {
      const e = window.__engine, list = e.uiScene.choiceContainer.list;
      const shown = list.filter((o) => o.type === 'Text' && o.visible && o.text.startsWith('● '));
      return shown.length > 0 && shown.every((o) => {
        const g = list[list.indexOf(o) + 1];
        return !!g && g.visible && g.style?.fontStyle === 'italic' && g.text === e.glossOf(o.text.slice(2)) && g.y > o.y;
      });
    });
  const deButton = () =>
    ev(() => {
      const b = window.__engine.uiScene.glossButton.getBounds();
      return { x: b.centerX, y: b.centerY };
    });

  /** Skip lines until `line` (a string: word for word) has been spoken since `since`. */
  const skipUntilLine = async (line, since = 0, ms = 60000) => {
    const found = await until(
      () =>
        ev(
          ({ line, since }) => {
            const e = window.__engine;
            if ((window.__heard ?? []).slice(since).includes(line)) return true;
            if (e.busy && !e.interruptible) e.events.emit('skipLine');
            return false;
          },
          { line, since }
        ),
      ms,
      150
    );
    if (!found) throw new Error(`"${line}" was never said (last lines: ${await lastLines()})`);
  };
  /** Wait (lines not skipped) until nothing runs. */
  const waitIdle = async (ms = 240000) => {
    if (!(await until(() => ev(() => !window.__engine.busy && !window.__engine.dialogMode), ms, 250))) throw new Error('the scene never ended');
  };
  /** Time a stretch from the clock notes since `since`: from the first note
   *  `from` matches (CLICK: the suite's last timed click before the first
   *  line after it) to the first one after it that `to` matches (CONTROL:
   *  the player has control again — nothing runs, and nothing starts within
   *  a second; a scene an ambient starts at once, like the evening card
   *  after the towpath finale, is part of the stretch). Waits, lines not
   *  skipped, until both are there. */
  const measure = async (name, since, from, to, ms = 300000) => {
    let span = null;
    await until(
      async () => {
        const evs = (await rec()).slice(since);
        const now = await ev(() => window.__clock?.() ?? 0);
        let i = evs.findIndex(from === CLICK ? is('click') : from);
        if (i >= 0 && from === CLICK) {
          const line = evs.findIndex((x, k) => k > i && x.k === 'text');
          for (let k = i + 1; k < evs.length && (line < 0 || k < line); k++) if (evs[k].k === 'click') i = k;
        }
        let j = -1;
        for (let k = i + 1; i >= 0 && k < evs.length && j < 0; k++) {
          if (to !== CONTROL) {
            if (to(evs[k])) j = k;
            continue;
          }
          if (evs[k].k !== 'idle') continue;
          const b = evs.findIndex((x, n) => n > k && x.k === 'busy');
          if (b >= 0 ? evs[b].t - evs[k].t >= 1000 : now - evs[k].t >= 1000) j = k;
        }
        if (j >= 0) span = { game: (evs[j].t - evs[i].t) / 1000, wall: (evs[j].w - evs[i].w) / 1000 };
        return !!span;
      },
      ms,
      250
    );
    const ref = TIMING[name];
    timings.push({ name, ...(span ?? {}), ref });
    ok(`timing: ${name} under ${SPEC_LIMIT} s`, !!span && span.game < SPEC_LIMIT, span ? `(${span.game.toFixed(1)} s on the game clock, ${span.wall.toFixed(1)} s by the stopwatch; measured before: ${ref ?? '–'} s)` : '(never ended)');
    return span;
  };

  /** Actors and layers drawn with Phaser's missing texture. */
  const missingTextures = () =>
    ev(() => {
      const rs = window.__engine.roomScene;
      const bad = [];
      for (const [id, a] of rs.actors) if (a.sprite.texture.key === '__MISSING') bad.push(`actor ${id}`);
      for (const [id, o] of rs.layerObjs) if (o.texture?.key === '__MISSING') bad.push(`layer ${id}`);
      return bad;
    });
  const kitPose = () =>
    ev(() => {
      const e = window.__engine, a = e.roomScene.actors.get(e.state.activeChar);
      return { pose: a.pose, override: a.override, texture: a.sprite.texture.key };
    });
  const selfStarting = () =>
    ev(() => {
      const s = window.__engine.state;
      return (!!s.getFlag('chapterDone') && !s.getFlag('c2Started')) || (!!s.getFlag('peanutSmall') && !s.getFlag('chapter2Done'));
    });
  /** Jump to a developer scene with an empty inventory (a jump only adds
   *  the scene's items) and let what it starts play out, lines skipped. */
  const jump = async (id) => {
    await settleAll();
    await ev(() => {
      window.__engine.state.inventory = [];
      window.__engine.events.emit('ui');
    });
    const sc = await ev((id) => window.__engine.devScenes.find((x) => x.id === id), id);
    if (!sc) throw new Error(`no developer scene ${id}`);
    // A jump is refused while a scene runs: the rest after a player's turn
    // (c2.ts giveTurn) may just have started by itself.
    let done = false;
    for (let k = 0; k < 6 && !done; k++) {
      if (k) await settleAll();
      done = await ev((id) => window.__engine.devJump(window.__engine.devScenes.find((x) => x.id === id)), id);
    }
    if (!done) throw new Error(`the jump to ${id} was refused`);
    await until(() => ev((r) => window.__engine.roomScene?.roomDef?.id === r && window.__engine.state.currentRoom === r, sc.room), 15000);
    await wait(400);
    await settle();
    if (await selfStarting()) {
      await until(async () => {
        await settle();
        return !(await selfStarting());
      }, 90000);
      await settle();
    }
    return sc;
  };
  const shot = (n) => page.screenshot({ path: `${SHOT}/chapter2-${name}-${n}.png` }).catch(() => {});
  const close = async () => {
    await gatherMisses();
    // A line of Kit's or Wanda's while the camera does not show its speaker
    // has no speaker on screen: it is drawn at the screen's edge, over
    // whoever stands there (the camera panned away from Kit, Wanda left on
    // her spot).
    const lines = await speakerLines();
    const off = (voice) => lines.filter((l) => l.voice === voice && (l.x === null || l.x < 0 || l.x > l.view));
    const show = (ls) => ls.slice(0, 6).map((l) => `${l.room}, ${l.who}: "${l.text.slice(0, 40)}" at screen x ${l.x}${l.pan ? ' (camera panned)' : ''}`).join(' | ');
    const offWanda = off('wanda'), offKit = off('kit');
    ok('Wanda is in the picture for every line of hers', offWanda.length === 0, show(offWanda));
    ok('Kit is in the picture for every line of hers', offKit.length === 0, show(offKit));
    ok('no page errors', errors.length === 0, errors.slice(0, 6).join(' | '));
    await page.close();
  };

  return {
    name, page, errors, ok, settle, settleAll, ev, wait, until, flag, inv, has, room, click, start, listen, heard, mark, said, count, glossedAs,
    glossedLines, lastLines, rec, recMark, clock, gameWait, untilGame, spot, floorNear, clickRoom, walkTo, selectVerb, takeInHand, doVerb, useOn, giveTo, useItem, combine, choiceList, allChoices, pick,
    choicesShowing, choicesGlossed, deButton, skipUntilLine, waitIdle, measure, missingTextures, kitPose, jump, shot, close, gatherMisses, speakerLines,
  };
}

/** Run `body` with a new tab; anything it throws is one FAIL, with where it was. */
async function job(name, body) {
  const d = await newDriver(name);
  try {
    await body(d);
  } catch (err) {
    await d.shot('failed');
    d.ok('ran to the end', false, `${err.message} — in the ${await d.room().catch(() => '?')}; last lines: ${await d.lastLines()}`);
  }
  await d.close().catch(() => {});
}

// Clock-note matchers for `measure`.
const CLICK = 'click';
const CONTROL = 'control';
const is = (k) => (x) => x.k === k;
const isText = (text) => (x) => x.k === 'text' && x.text === text;
const isFlag = (f) => (x) => x.k === 'flag' && x.f === f && x.v;
const isRoom = (r) => (x) => x.k === 'room' && x.room === r;

const CH2_CARD = 'JUST ADD WATER!\nChapter 2: A Very Big Problem';
const OPENING_LINE = 'ELEPHANT! ELEPHANT! ELEPHANT!';
const ATTIC_PLAN = "Grandpa's capsule is in our attic. But my room IS the attic!";
const SMALL_AGAIN = "Peanut! You're small again!";
const IS_THAT_MY_POINTER = 'Kit! Is that my pointer?';
const TWIGG_LATE = "Sorry, I'm late.";

// ---- the playthrough ----------------------------------------------------------------------------
// From `classroom-end` (chapter 1 done) to `chapter2Done`, in the spec's
// order (CL1, CL2, M1, M2, B1, B2, A1a–c, A2, A3a–c, A4a–b, C at the market,
// F2 before F1, F3, F4, the finale, the sting), through the real UI: verbs
// from the grid, items from their slots, hotspots where the room's hit test
// finds them, choices by their text. Lines are skipped (helpers.mjs). The
// German help goes on with the DE button at the start. Every step is checked
// by flags, items and room; a line word for word where it is the only sign of
// what happened (the refusals).

async function playthrough(d) {
  const { ok, flag, has, inv, room, said, mark, count, pick, doVerb, useOn, giveTo, useItem, combine, spot, until, settle, settleAll, ev } = d;
  const step = async (label, good, extra = '') => ok(`chapter: ${label}`, good, good ? extra : extra || `in the ${await room()} with ${(await inv()).join(',')}; last lines: ${await d.lastLines()}`);
  const noMissing = async (where) => {
    const bad = await d.missingTextures();
    ok(`no missing textures in the ${where}`, bad.length === 0, bad.join(', '));
  };
  const t0 = Date.now();
  await d.start(withGame('english', { dev: 'classroom-end' }));
  const de = await d.deButton();
  await d.click(de.x, de.y);
  await step('the DE button: German help on', await until(() => ev(() => window.__engine.glossOn), 3000));

  // --- (a) the handover: the chapter-2 card, then c2Started and the opening
  await until(() => flag('c2Started'), 20000);
  await step('(a) the handover: the chapter-2 card, then c2Started', (await said(CH2_CARD)) && (await flag('c2Started')) === true);
  await settle();
  await step('… and the opening: the class at the door shouts for the elephant', (await said(OPENING_LINE)) && !!(await spot('classdoor')));
  await noMissing('classroom');

  // --- refusal: the classroom door before classQuiet (the click in the
  // opening's turn: Kit's plan follows once it has played out)
  let m = await mark();
  await doVerb('use', 'door');
  await step('refusal: the door while the class crowds it', (await said('The class is in front of the door!', m)) && (await room()) === 'classroom');
  await d.skipUntilLine(ATTIC_PLAN, 0, 30000);
  await settle();
  await step('… then, after that click, Kit\'s plan for the attic, once (once:c2Opening)', (await count(ATTIC_PLAN)) === 1 && (await flag('once:c2Opening')) === true);

  // --- CL1: the pointer under Mrs Twigg's desk
  await doVerb('pickup', 'pointer');
  await step('CL1 the pointer (+pointer, pointerTaken)', (await flag('pointerTaken')) === true && (await has('pointer')) && !(await spot('pointer')));

  // --- CL2: TAP TAP, and Mrs Twigg's words
  await useOn('pointer', 'board');
  await step('CL2 TAP TAP: what does Mrs Twigg say? (every choice with its German)', (await d.choicesShowing()) && (await d.choicesGlossed()));
  m = await mark();
  await pick('Be quiet, please!');
  await step('CL2 "Be quiet, please!" is wrong: WE ARE QUIET!', (await said('WE ARE QUIET!', m)) && !(await flag('classQuiet')));
  await useOn('pointer', 'board');
  const mCL2 = await mark();
  await pick('Open your books at page seven.');
  await step('CL2 "Open your books at page seven.": the class goes skating with Grandma (classQuiet); then the player has a turn, Wanda and the fish still to come', (await flag('classQuiet')) === true && !(await spot('classdoor')) && !(await spot('grandmaclass')) && (await has('pointer')) && !(await said('Wait! Fish and Chips!', mCL2)));

  // --- to the market by Mum's bus: the door in the turn plays Wanda's part
  // (the turn may have run out first: then it has played already), the next
  // click on the door leaves.
  const joinedFirst = await flag('wandaJoined');
  await doVerb('use', 'door');
  await step('… Wanda puts the fish back and comes along before Kit leaves (wandaJoins), Kit still in the classroom', (await said('Plop! Plop!', mCL2)) && (await said('Yes! Of course!', mCL2)) && (joinedFirst || (await room()) === 'classroom'));
  if ((await room()) === 'classroom') await doVerb('use', 'door');
  await until(async () => (await room()) === 'market', 20000);
  await until(() => flag('once:c2Market'), 20000);
  await settle();
  await step('by bus 30 to the market: Mum sees the giant (once:c2Market)', (await room()) === 'market' && (await flag('once:c2Market')) === true);
  await noMissing('market');
  m = await mark();
  await doVerb('use', 'steps');
  await step('refusal: the towpath steps while the people stand on them', (await said("The people are on the steps. I can't go down.", m)) && (await room()) === 'market');
  // (the click in the arrival's turn: Mrs Twigg on the giant follows)
  await d.skipUntilLine(GREEN_DOOR, mCL2, 30000);
  await settle();
  await step('… then, after that click, Mrs Twigg on the giant and the green door, once (once:c2MarketTwigg)', (await count(GREEN_DOOR, mCL2)) === 1 && (await flag('once:c2MarketTwigg')) === true);

  // --- M1: cheer up Steve
  await doVerb('talkto', 'statueSit');
  await pick('Are you OK?');
  await step('M1 Steve is sad (steveSadTold)', (await flag('steveSadTold')) === true && !(await flag('steveHappy')));
  await pick("You're the best statue in London!");
  await step('M1 "You\'re the best statue in London!": back on his box (steveHappy)', (await flag('steveHappy')) === true && !!(await spot('statue')) && !(await spot('statueSit')));

  // --- M2: make way
  await doVerb('talkto', 'bellows');
  await pick('Can you help me, please?');
  await step('M2 Mr Bellows: but who watches my stall? (bellowsAsked)', (await flag('bellowsAsked')) === true);
  await pick('Steve can watch your stall!');
  await step('M2 MAKE WAY! The steps are free (stepsFree), Steve at the stall', (await flag('stepsFree')) === true && !(await spot('crowdsteps')) && !!(await spot('stevestall')));
  m = await mark();
  await doVerb('use', 'steps');
  await step('refusal: the steps without the capsule', (await said("First: the capsule! It's in our attic.", m)) && (await room()) === 'market');

  // --- home: the kitchen, the bedroom
  await doVerb('use', 'frontdoor');
  await until(async () => (await room()) === 'kitchen', 20000);
  await until(() => flag('once:c2Kitchen'), 20000);
  await settle();
  await step('home through the green door: the kitchen, Dad in the shower, Grandma away (once:c2Kitchen)', (await room()) === 'kitchen' && (await ev(() => window.__engine.roomScene.actors.get('grandma').x < 0)));
  await noMissing('kitchen');
  await doVerb('use', 'stairs');
  await until(async () => (await room()) === 'bedroom', 20000);
  await until(() => flag('once:c2Bedroom'), 20000);
  await settle();
  await step('up the stairs to the bedroom: the hatch (once:c2Bedroom)', (await room()) === 'bedroom' && !!(await spot('hatch')));
  await noMissing('bedroom');

  // --- B1, B2: the pointer on the cord; Dad's high note
  await useOn('pointer', 'cord');
  await step('B1 the pointer hooks the hatch: stuck, the pointer too (hatchHooked, −pointer)', (await flag('hatchHooked')) === true && !(await has('pointer')) && !(await flag('hatchOpen')));
  await doVerb('talkto', 'door');
  await step('B2 "DAD!" through the door: dad2', await d.choicesShowing());
  await pick('Dad, can you sing the high note, please?');
  await step('B2 LA LA LAAAAAA: the hatch drops open, the pointer back (hatchOpen, +pointer)', (await flag('hatchOpen')) === true && (await has('pointer')) && !!(await spot('ladder')));

  // --- the attic
  await doVerb('use', 'ladder');
  await until(async () => (await room()) === 'attic', 20000);
  await until(() => flag('once:c2Attic'), 20000);
  await settle();
  await step('up the ladder: the old attic, dark on the right (once:c2Attic)', (await room()) === 'attic' && !!(await spot('dark')));
  await noMissing('attic');
  await doVerb('open', 'boxxmas');
  await step('A1a the CHRISTMAS box: fairy lights in one big knot (+fairylights)', (await flag('lightsTaken')) === true && (await has('fairylights')));
  m = await mark();
  await useOn('fairylights', 'socket');
  await step('the knot in the socket: a ball of light, and the knot stays', (await said(/ball of light/i, m)) && (await has('fairylights')) && !(await flag('lightsOn')));
  await giveTo('fairylights', 'wanda');
  await step('A1b Wanda and Number Seven untangle the knot (+longlights −fairylights)', (await flag('lightsUntangled')) === true && (await has('longlights')) && !(await has('fairylights')) && !(await flag('mouseOff')));
  await useOn('longlights', 'socket');
  await step('A1c light! (lightsOn, −longlights): the dark is gone, the mice are there', (await flag('lightsOn')) === true && !(await has('longlights')) && !(await spot('dark')) && !!(await spot('mice')));
  await doVerb('open', 'boxphotos');
  await pick('This is my grandpa. And his birthday cake!');
  await step('A2 the album: Grandpa\'s birthday cake, eight and zero (knowsAge)', (await flag('knowsAge')) === true);
  await pick('Close the album.');
  await doVerb('pull', 'sheetb');
  await step('A3a sheet B: Grandpa\'s travel box (trunkFound)', (await flag('trunkFound')) === true && !!(await spot('trunk')));
  await doVerb('open', 'trunk');
  m = await mark();
  await pick('Eighteen.');
  await step('A3b "Eighteen." is wrong: the lock stays shut', !(await flag('trunkOpen')) && (await d.choicesShowing()) && (await said(/FEELS eighteen/, m)));
  await pick('Eighty.');
  await step('A3b "Eighty.": CLACK (trunkOpen)', (await flag('trunkOpen')) === true && !!(await spot('tin')));
  await doVerb('open', 'tin');
  await pick('Z-O-O.');
  await step('A3c "Z-O-O." is wrong', !(await flag('trayOpen')) && (await d.choicesShowing()));
  await pick('K-I-T.');
  await step('A3c "K-I-T.": the tin opens, SMALL-AGAIN is empty, mouse footprints (trayOpen)', (await flag('trayOpen')) === true && !!(await spot('mousetracks')));
  await doVerb('pickup', 'tree');
  m = await mark();
  await pick('Can you bring the yellow thing, please?');
  await step('A4a "the yellow thing": Dad\'s rubber duck, not the ball — and again', !(await flag('ballTaken')) && (await d.choicesShowing()));
  await pick('Can you bring the small, round, gold thing, please?');
  await step('A4a "the small, round, gold thing": the gold ball (+goldball)', (await flag('ballTaken')) === true && (await has('goldball')));
  await giveTo('goldball', 'mice');
  await step('A4b a fair trade: the SMALL-AGAIN capsule (+smallagain −goldball)', (await flag('capsuleTraded')) === true && (await has('smallagain')) && !(await has('goldball')));
  m = await mark();
  await useOn('smallagain', 'bucket');
  await step('refusal: the capsule in the bucket — NO! DON\'T add water! (it stays)', (await said("NO! DON'T add water!", m)) && (await has('smallagain')));

  // --- back down and out to the market; C there
  await doVerb('use', 'hatch');
  await until(async () => (await room()) === 'bedroom', 20000);
  await settle();
  await doVerb('use', 'door');
  await until(async () => (await room()) === 'kitchen', 20000);
  await settle();
  await doVerb('use', 'frontdoor');
  await until(async () => (await room()) === 'market', 20000);
  await until(() => flag('once:c2MarketBack'), 20000);
  await settle();
  await step('down the ladder, through the kitchen, out to the market (once:c2MarketBack)', (await room()) === 'market' && (await flag('once:c2MarketBack')) === true);
  await combine('smallagain', 'peanuts');
  await step('C the capsule into a peanut (+peanutcapsule −smallagain; the peanuts stay)', (await flag('capsuleReady')) === true && (await has('peanutcapsule')) && !(await has('smallagain')) && (await has('peanuts')));

  // --- the canal
  await doVerb('use', 'steps');
  await until(async () => (await room()) === 'canal', 20000);
  await until(() => flag('once:c2Canal'), 20000);
  await settle();
  await step('down the towpath steps: the canal lock (canalSeen, once:c2Canal)', (await room()) === 'canal' && (await flag('canalSeen')) === true);
  await noMissing('canal');
  await doVerb('talkto', 'wanda');
  const arrival = await d.allChoices();
  await step('on the arrival Wanda does not offer her mouse yet (it would give F3 away)', !arrival.includes('Can I have your mouse, please?'), arrival.join(' | '));
  await pick(arrival[arrival.length - 1]);
  await settleAll();
  m = await mark();
  await useOn('peanutcapsule', 'giant');
  await step('refusal: the capsule peanut while he sits in the water (it stays)', (await said("Not in the water! He drinks and drinks. DON'T add water!", m)) && (await has('peanutcapsule')));

  // --- F2 before F1: Mrs Twigg comes down
  await doVerb('talkto', 'twiggtop');
  await pick('Look at the clock, Mrs Twigg!');
  m = await mark();
  await pick("It's twenty o'clock.");
  await step('F2a "It\'s twenty o\'clock." is wrong', !(await flag('twiggWants')) && (await d.choicesShowing()) && (await said("Twenty o'clock? We don't say that in English, Kit!", m)));
  await pick("It's twelve o'clock.");
  await step('F2a "It\'s twelve o\'clock.": her English lesson! (twiggWants)', (await flag('twiggWants')) === true);
  await doVerb('pull', 'rope');
  await step('F2b the rope: BETTY under his trunk, Mrs Twigg slides down (boatMoved, twiggDown)', (await flag('boatMoved')) === true && (await flag('twiggDown')) === true && !(await spot('twiggtop')));
  await doVerb('talkto', 'wanda');
  await pick('Can I have your mouse, please?');
  await step('Mrs Twigg down: Wanda lends Kit Number Seven (+numberseven, mouseOff)', (await has('numberseven')) && (await flag('mouseOff')) === true);
  m = await mark();
  await useOn('numberseven', 'giant');
  await step('refusal: the mouse before the club is here', (await said("Wait. When he jumps out, he can run away. Into London! I need Grandma's club first.", m)) && !(await flag('peanutOut')));
  m = await mark();
  await doVerb('use', 'steps');
  await until(async () => (await room()) === 'market', 20000);
  await settle();
  await step('refusal: leaving the canal with Number Seven — he goes back to Wanda', (await said('My mouse, please!', m)) && !(await has('numberseven')) && !(await flag('mouseOff')) && (await room()) === 'market');
  await doVerb('use', 'steps');
  await until(async () => (await room()) === 'canal', 20000);
  await settle();
  await doVerb('talkto', 'wanda');
  await pick('Can I have your mouse, please?');

  // --- F1: phone the school
  await useItem('phone');
  await pick('Hilltop School');
  await pick('Can I speak to Grandma Plum, please?');
  m = await mark();
  await pick('At the zoo.');
  await step('F1 "At the zoo." is wrong: where are you, dear?', (await said('The zoo? The bus for the zoo is bus thirteen, dear.', m)) && (await d.choicesShowing()));
  await pick('At the canal, next to the Underground station.');
  m = await mark();
  await pick("There's an elephant in the canal.");
  await step('F1 the school is called (clubCalled), Wanda\'s "Shhh!" — then the player has a turn before the club comes', (await flag('clubCalled')) === true && !(await flag('clubHere')) && (await said('Shhh!', m)) && !(await ev(() => window.__engine.busy)));
  await until(async () => {
    await settle();
    return !!(await flag('clubHere')) && !(await ev(() => window.__engine.busy));
  }, 90000);
  await step('F1 after the turn the club arrives (clubHere), and Mrs Twigg\'s class comes to her once (twiggClass)', (await flag('clubCalled')) === true && (await flag('clubHere')) === true && (await said('Ten minutes later…', m)) && (await count(TWIGG_LATE, m)) === 1 && (await flag('once:twiggClass')) === true);

  // --- F3, F4
  await useOn('numberseven', 'giant');
  await step('F3 a MOUSE! Peanut jumps out onto the crate (peanutOut); Number Seven back with Wanda', (await flag('peanutOut')) === true && !(await has('numberseven')) && !(await flag('mouseOff')));
  m = await mark();
  await useOn('peanutcapsule', 'giant');
  await until(async () => {
    await settle();
    return !!(await flag('peanutSmall')) && !(await ev(() => window.__engine.busy));
  }, 180000);
  await settle();
  await step('F4 POP! POP! POP!, HOORAY — and the player has control on the towpath, the pointer still in hand (peanutSmall, +peanut)', (await flag('peanutSmall')) === true && !(await flag('chapter2Done')) && (await room()) === 'canal' && (await said(SMALL_AGAIN, m)) && (await said(IS_THAT_MY_POINTER, m)) && (await has('pointer')) && (await has('peanut')) && !(await has('peanutcapsule')));
  let m2 = await mark();
  await doVerb('use', 'steps');
  await step('refusal: the steps before the pointer is back', (await said("Wait! First Mrs Twigg's pointer.", m2)) && (await room()) === 'canal');
  m2 = await mark();
  await doVerb('talkto', 'wanda');
  await pick('What now, Wanda?');
  await step('"What now, Wanda?" on the towpath: the pointer', await said("Mrs Twigg's pointer! Give it back, Kit.", m2));
  if (await d.choicesShowing()) {
    const left = await d.allChoices();
    await pick(left[left.length - 1]);
  }
  await settleAll();
  await giveTo('pointer', 'twigg');
  await until(async () => {
    await settle();
    return !!(await flag('chapter2Done'));
  }, 180000);
  await settleAll();
  await step('the pointer back to Mrs Twigg: the towpath finale, the evening sting in the attic (chapter2Done)', (await flag('peanutSmall')) === true && (await flag('chapter2Done')) === true && (await room()) === 'attic' && (await said('Thank you, Kit. Tap tap. Good elephant.', m)) && (await said('That evening…', m)));
  const end = await inv();
  await step('… with Peanut (small) back, and the pointer back with Mrs Twigg', end.includes('peanut') && end.includes('peanuts') && end.includes('phone') && !end.includes('pointer') && !end.includes('peanutcapsule') && !end.includes('numberseven'), end.join(','));
  await step('… TO BE CONTINUED… (and its German)', (await said('TO BE CONTINUED…', m)) && (await d.glossedAs('TO BE CONTINUED…')));
  m = await mark();
  await doVerb('use', 'hatch');
  await step('after it, the evening attic: the hatch is "chapter three"', (await said("That's chapter three. Not now!", m)) && (await room()) === 'attic');
  const rooms = new Set((await d.glossedLines()).map((g) => g.room));
  const all = ['classroom', 'market', 'kitchen', 'bedroom', 'attic', 'canal'];
  await step('the German help stayed on: German under the lines in every room', (await ev(() => window.__engine.glossOn)) && all.every((r) => rooms.has(r)), `German under lines in: ${[...rooms].join(', ')}`);
  await d.gatherMisses();
  await step('no text without its German (the whole chapter)', (await ev(() => window.__engine.glossMisses.size)) === 0, [...(await ev(() => [...window.__engine.glossMisses]))].slice(0, 6).join(' | '));
  await d.shot('end');
  console.log(`  (the chapter-2 playthrough took ${Math.round((Date.now() - t0) / 1000)} s)`);
}

// ---- the long scenes, at their real speed -----------------------------------------------------
// German help off, the normal text speed (a new profile), nothing skipped
// while a stretch is timed. A scene that comes after the player's turn
// (c2.ts giveTurn) starts by itself here, TURN_MS after control came back.

/** classLeaves, the turn, wandaJoins (the door in the turn); the market
 *  arrival (the door, the turn, the rest); the school call, the turn,
 *  clubArrives with Mrs Twigg still up; twiggSlides with the club here. */
async function timingClassAndClub(d) {
  await d.start(withGame('english', { dev: 'c2-classroom-pointer' }));
  await d.settleAll();
  d.ok('timing tab: normal text speed, German help off', await d.ev(() => window.__engine.textSpeed === 0.35 && !window.__engine.glossOn));
  await d.useOn('pointer', 'board');
  let m = await d.recMark();
  let h = await d.mark();
  await d.pick('Open your books at page seven.', { timed: true });
  await d.measure('classLeaves (the last word to the turn)', m, CLICK, CONTROL);
  d.ok('… then the player has a turn: the class has gone, Wanda and the fish still to come', (await d.flag('classQuiet')) === true && !(await d.said('Wait! Fish and Chips!', h)));
  // Straight to the door in the turn: this click plays Wanda's part, the next one leaves.
  m = await d.recMark();
  await d.doVerb('use', 'door', { timed: true });
  await d.measure('wandaJoins (the door in the turn)', m, CLICK, CONTROL);
  await d.waitIdle();
  d.ok('… the door in the turn: Wanda puts the fish back and comes along, Kit still in the classroom', (await d.said('Plop! Plop!', h)) && (await d.said('Yes! Of course!', h)) && (await d.room()) === 'classroom' && (await d.flag('wandaJoined')) === true);
  m = await d.recMark();
  h = await d.mark();
  await d.doVerb('use', 'door', { timed: true });
  await d.measure('the market arrival (the door to the turn)', m, CLICK, CONTROL);
  d.ok('… by bus to the market, then the player has a turn before Mrs Twigg is seen', (await d.room()) === 'market' && (await d.flag('once:c2Market')) === true && !(await d.flag('once:c2MarketTwigg')) && !(await d.said(GREEN_DOOR, h)));
  m = await d.recMark();
  await d.measure('the market arrival (after the turn)', m, is('scene'), CONTROL);
  await d.waitIdle();
  d.ok('… after the turn: Mrs Twigg on the giant, the green door', (await d.flag('once:c2MarketTwigg')) === true && (await d.count(GREEN_DOOR, h)) === 1);
  // F1 first: the club comes while Mrs Twigg is still on his head. The scene
  // (spec §9.4) leaves twiggClass seen, as BASE does every once key it does not
  // name; this test wants to see it, so it switches it back on.
  await d.jump('c2-canal');
  await d.ev(() => window.__engine.state.setFlag('once:twiggClass', false));
  await d.useItem('phone');
  await d.pick('Hilltop School');
  await d.pick('Can I speak to Grandma Plum, please?');
  await d.pick('At the canal, next to the Underground station.');
  m = await d.recMark();
  h = await d.mark();
  await d.pick("There's an elephant in the canal.", { timed: true });
  await d.measure('the school call (its last answer to the turn)', m, CLICK, CONTROL);
  d.ok('… then the player has a turn: the club is called, not here yet', (await d.flag('clubCalled')) === true && !(await d.flag('clubHere')) && (await d.said('Shhh!', h)));
  m = await d.recMark();
  await d.measure('clubArrives (Mrs Twigg still up)', m, isText('Ten minutes later…'), CONTROL);
  await d.waitIdle();
  d.ok('… the club is here, Mrs Twigg still up: no twiggClass yet', (await d.flag('clubHere')) === true && (await d.count(TWIGG_LATE, h)) === 0 && !(await d.flag('once:twiggClass')));
  // Then F2: she slides down to her class.
  await d.doVerb('talkto', 'twiggtop');
  await d.pick('Look at the clock, Mrs Twigg!');
  await d.pick("It's twelve o'clock.");
  m = await d.recMark();
  h = await d.mark();
  await d.doVerb('pull', 'rope', { timed: true });
  await d.measure('twiggSlides (club here: with twiggClass)', m, CLICK, CONTROL);
  await d.waitIdle();
  d.ok('… Mrs Twigg is down, and twiggClass plays once', (await d.flag('twiggDown')) === true && (await d.count(TWIGG_LATE, h)) === 1 && (await d.flag('once:twiggClass')) === true);
}

/** makeWay; the canal arrival; order variant 1 (c2-canal-twigg → the rope → phone the school):
 *  twiggSlides without the club; clubArrives with twiggClass; mouseScare. */
async function timingCanal(d) {
  await d.start(withGame('english', { dev: 'c2-market-steve' }));
  await d.settleAll();
  await d.doVerb('talkto', 'bellows');
  let m = await d.recMark();
  await d.pick('Steve can watch your stall!', { timed: true });
  await d.measure('makeWay ("Steve can watch your stall!" to control)', m, CLICK, CONTROL);
  await d.waitIdle();
  d.ok('… the steps are free (stepsFree)', (await d.flag('stepsFree')) === true);
  // The canal arrival: down the towpath steps (the capsule as if fetched).
  await d.ev(() => {
    const s = window.__engine.state;
    s.setFlag('capsuleTraded', true);
    s.setFlag('once:c2Canal', false);
  });
  m = await d.recMark();
  await d.doVerb('use', 'steps', { timed: true });
  await d.measure('the canal arrival (the steps to control)', m, CLICK, CONTROL);
  await d.waitIdle();
  d.ok('… at the canal: Peanut in the lock (once:c2Canal)', (await d.room()) === 'canal' && (await d.flag('once:c2Canal')) === true);
  await d.jump('c2-canal-twigg');
  m = await d.recMark();
  let h = await d.mark();
  await d.doVerb('pull', 'rope', { timed: true });
  await d.measure('twiggSlides (no club)', m, CLICK, CONTROL);
  await d.waitIdle();
  d.ok('… Mrs Twigg is down; no class, so no twiggClass', (await d.flag('twiggDown')) === true && (await d.count(TWIGG_LATE, h)) === 0 && (await d.said(/^My class isn't here\./, h)));
  await d.doVerb('talkto', 'wanda');
  await d.pick('Can I have your mouse, please?');
  await d.useItem('phone');
  await d.pick('Hilltop School');
  await d.pick('Can I speak to Grandma Plum, please?');
  await d.pick('At the canal, next to the Underground station.');
  h = await d.mark();
  await d.pick("There's an elephant in the canal.", { timed: true });
  await d.skipUntilLine('Shhh!', h);
  m = await d.recMark();
  await d.measure('clubArrives (Mrs Twigg down: with twiggClass)', m, isText('Ten minutes later…'), CONTROL);
  await d.waitIdle();
  d.ok('variant c2-canal-twigg → rope → school: twiggClass plays once', (await d.flag('clubHere')) === true && (await d.count(TWIGG_LATE, h)) === 1 && (await d.flag('once:twiggClass')) === true);
  m = await d.recMark();
  await d.useOn('numberseven', 'giant', { timed: true });
  await d.measure('mouseScare', m, CLICK, CONTROL);
  await d.waitIdle();
  d.ok('… mouseScare: Peanut on the crate, Number Seven back with Wanda', (await d.flag('peanutOut')) === true && !(await d.has('numberseven')) && !(await d.flag('mouseOff')));
}

/** shrink and the HOORAY (to the player's control on the towpath); the
 *  towpath finale, from the pointer given back to the evening card in the
 *  attic; the player's turn there, then the evening sting. Then the mice
 *  trade, and the handover: the end of chapter 1, the turn, the opening's
 *  rest. */
async function timingFinale(d) {
  await d.start(withGame('english', { dev: 'c2-canal-out' }));
  await d.settleAll();
  let m = await d.recMark();
  let h = await d.mark();
  await d.useOn('peanutcapsule', 'giant', { timed: true });
  await d.measure('shrink and the HOORAY (to the pointer question)', m, CLICK, CONTROL);
  await d.waitIdle();
  d.ok('… after the HOORAY the player has control on the towpath, the pointer in hand', (await d.flag('peanutSmall')) === true && (await d.room()) === 'canal' && (await d.has('pointer')) && !(await d.flag('chapter2Done')) && (await d.said(SMALL_AGAIN, h)) && (await d.said(IS_THAT_MY_POINTER, h)));
  m = await d.recMark();
  await d.giveTo('pointer', 'twigg', { timed: true });
  await d.measure('finale (the pointer to the evening card, to the turn)', m, CLICK, CONTROL);
  d.ok('… then the player has a turn in the evening attic: the card shown, the sting still to come', (await d.room()) === 'attic' && (await d.said('That evening…', h)) && !(await d.flag('chapter2Done')));
  m = await d.recMark();
  await d.measure('sting (after the turn)', m, is('scene'), CONTROL);
  await d.waitIdle();
  d.ok('… the chapter is done in the evening attic', (await d.flag('chapter2Done')) === true && (await d.room()) === 'attic');
  // The mice trade in the attic: the gold ball for the capsule.
  await d.jump('c2-attic-ball');
  m = await d.recMark();
  await d.useOn('goldball', 'mice', { timed: true });
  await d.measure('the mice trade (the gold ball to control)', m, CLICK, CONTROL);
  await d.waitIdle();
  d.ok('… the mice trade: the capsule is Kit\'s (capsuleTraded)', (await d.flag('capsuleTraded')) === true);
  // The handover: the last pick of chapter 1 to the player's turn in the
  // opening ("Kit, help me!"), then Kit's plan for the attic.
  await d.start(withGame('english', { dev: 'classroom-finale' }));
  await d.settle(); // the finale, to its title question
  m = await d.recMark();
  h = await d.mark();
  await d.pick('A VERY BIG problem.', { timed: true });
  await d.measure('the handover (the last pick of chapter 1 to the turn)', m, CLICK, CONTROL);
  d.ok('… then the player has a turn: chapter 2 has started, Kit\'s plan still to come', (await d.flag('c2Started')) === true && (await d.said(CH2_CARD, h)) && !(await d.said(ATTIC_PLAN, h)));
  m = await d.recMark();
  await d.measure('the opening (after the turn)', m, is('scene'), CONTROL);
  await d.waitIdle();
  d.ok('… after the turn: Kit\'s plan for the attic, once', (await d.count(ATTIC_PLAN, h)) === 1 && (await d.flag('once:c2Opening')) === true);
}

// ---- the player's turns (c2.ts giveTurn / turnTaken) --------------------------------------------
// A long beat hands the player a turn, and its rest starts once their next
// click has played out (300 ms after it, polled every 200 ms) or after
// TURN_MS (6 s) of control without one; the click is the engine's count of
// the player's actions (`playerActs`), so one before the first poll, or an
// action over within one, counts too. A sentence half built (a verb, an item
// in hand) holds the rest back, an action of the player's that is a long
// scene itself gives a fresh turn, the options menu stops the clock, a turn
// given while another is open waits behind it, and a reload in a turn gives
// it again. Lines are skipped except where their length decides what
// happens. Every wait for a rest is on the game clock, and a check that reads
// what a rest sets waits for the rest itself first (it starts a moment after
// the click's own scene has ended, when a settle() has returned already).

const WANDA_WAIT = 'Wait! Fish and Chips!';
const EASY_BUS = "Let's go! Bus thirty!";
const SEVEN_INTRO = 'This is my mouse, Number Seven. Seven is my favourite number.';
const TEN_MINUTES = 'Ten minutes later…';
const SHHH = 'Shhh!';
const GREEN_DOOR = 'The capsule is in our attic. Our house is over there! The green door!';
const GOOD_NIGHT_ATTIC = 'What a day! Good night, attic!';
const HELP_ME = 'Twenty-five children and no teacher! Kit, help me!';
const CLASS_AT_DOOR = 'But the class is in front of the door.';
const JOINED = 'Yes! Of course!';

/** Helpers of the turn jobs. */
function turnTools(d) {
  const { ev, until } = d;
  return {
    /** The sentence being built: verb|item in hand. */
    sel: () => ev(() => `${window.__engine.selectedVerb ?? ''}|${window.__engine.pendingItem ?? ''}`),
    /** Before a timed click whose timing a check reads: let the room's
     *  ambient (it polls every 200 ms) see the turn first, so the check does
     *  not hang on whether the click came before its first poll (that case
     *  has a check of its own). */
    seen: () => d.gameWait(400),
    /** From the clock notes since `r`: the game time between the end of what
     *  ran before the scene that says `line` and that scene's start (null if
     *  the line was never said). The start is the first busy note after the
     *  last idle before the line, or the line itself if it comes first: the
     *  clock notes the busy count once per frame, before the frame's scripts
     *  run, so a scene that says the line at once has it noted a frame before
     *  its busy note — and a check that has just heard the line can read the
     *  notes before that busy note is there. */
    restGap: async (r, line) => {
      const evs = (await d.rec()).slice(r);
      const i = evs.findIndex(isText(line));
      if (i < 0) return null;
      let k = i;
      while (k > 0 && evs[k].k !== 'idle') k--;
      const b = evs.findIndex((x, n) => n > k && x.k === 'busy');
      return Math.min(evs[i].t, b < 0 ? Infinity : evs[b].t) - evs[k].t;
    },
    /** The clock notes since `r` in short, for a failing check: each note
     *  at its game time (s, from the first), the game time to now, and the
     *  stopwatch time over the notes. */
    notes: async (r) => {
      const evs = (await d.rec()).slice(r);
      if (!evs.length) return 'notes: none';
      const t0 = evs[0].t;
      const now = await d.clock();
      const what = (x) => (x.text !== undefined ? `"${x.text.slice(0, 28)}"` : x.f ? `:${x.f}=${x.v}` : x.room ? `:${x.room}` : x.v !== undefined ? `=${x.v}` : '');
      const list = evs.map((x) => `${x.k}${what(x)}@${((x.t - t0) / 1000).toFixed(1)}`).join(' ');
      return `notes: ${list} (game time to now ${((now - t0) / 1000).toFixed(1)} s; stopwatch over the notes ${((evs[evs.length - 1].w - evs[0].w) / 1000).toFixed(1)} s)`;
    },
    /** Quick save (F5) and quick load (F9), as a player does it; throws
     *  unless both took effect — F5 wrote the quick slot anew (its time
     *  changed: the tab may hold an older quick save, which an F9 after a
     *  refused F5 would load), F9 put a new game state in place and rebuilt
     *  the room (a new player actor). Without the load, a turn's rest would
     *  still come by itself, and a reload check would pass on nothing. */
    saveLoad: async () => {
      const quickWhen = () => ev(() => window.__engine.listSaves()[0]?.when ?? null);
      const when0 = await quickWhen();
      await d.page.keyboard.press('F5');
      if (!(await until(async () => (await quickWhen()) !== when0, 3000, 100))) throw new Error('F5 saved nothing (the quick slot is unchanged)');
      await d.wait(600);
      await ev(() => {
        const e = window.__engine;
        window.__preLoad = { state: e.state, player: e.roomScene.actors.get(e.state.activeChar) };
      });
      await d.page.keyboard.press('F9');
      const loaded = () =>
        ev(() => {
          const e = window.__engine, pre = window.__preLoad;
          const player = e.roomScene.actors.get(e.state.activeChar);
          return e.state !== pre.state && !!player && player !== pre.player;
        });
      if (!(await until(loaded, 15000, 100))) throw new Error('F9 loaded nothing (the game state and the room are the old ones)');
      await ev(() => delete window.__preLoad);
    },
    /** Open (true) or close (false) the options menu with the gear. */
    menu: async (open) => {
      const b = await ev(() => {
        const r = window.__engine.uiScene.optionsButton.getBounds();
        return { x: r.centerX, y: r.centerY };
      });
      await d.click(b.x, b.y);
      if (!(await until(() => ev((o) => window.__engine.menuOpen === o, open), 3000, 100))) throw new Error(`the options menu did not ${open ? 'open' : 'close'}`);
    },
    /** Wait, lines skipped, at most `ms` of game time, until `line` has been
     *  said since `since`; then until nothing runs. */
    playsOut: async (line, since, ms = 60000) => {
      if (!(await d.untilGame(() => d.said(line, since), ms, { skip: true }))) throw new Error(`"${line}" was never said (last lines: ${await d.lastLines()})`);
      await d.settleAll();
    },
    /** Wait (lines not skipped) at most `ms` of game time until `line` has
     *  been said since `since` — the rest after a turn has started. */
    restSaid: (line, since, ms = 20000) => d.untilGame(() => d.said(line, since), ms),
  };
}

/** The opening's turn (Kit's plan) and the classroom's (Wanda joins), in
 *  every order; the market's (after Mum's bus). */
async function turnsClassMarket(d) {
  const { ok, ev, flag, said, mark, count, settleAll } = d;
  const T = turnTools(d);
  /** Kit's plan since `since`: how often, and whether before Wanda's part. */
  const planOrder = async (since) => {
    const h = (await d.heard()).slice(since);
    const p = h.indexOf(ATTIC_PLAN), w = h.indexOf(WANDA_WAIT);
    return { plans: h.filter((l) => l === ATTIC_PLAN).length, before: p >= 0 && (w < 0 || p < w), wanda: h.filter((l) => l === WANDA_WAIT).length };
  };

  // --- the opening's turn: a reload in it gives it again, and with no click the plan comes by itself, once
  await d.start(withGame('english', { dev: 'classroom-end' }));
  await d.skipUntilLine(HELP_ME, 0, 90000);
  await settleAll();
  ok('turn (opening): after Grandma\'s "Kit, help me!" the player has a turn — Kit\'s plan still to come', (await flag('c2Started')) === true && !(await said(ATTIC_PLAN)) && !(await ev(() => window.__engine.busy)));
  await T.saveLoad();
  await T.playsOut(CLASS_AT_DOOR, 0, 30000);
  ok('… F5 and F9 in the turn, then no click: the plan plays once by itself, the class still at the door (once:c2Opening)', (await count(ATTIC_PLAN)) === 1 && (await flag('once:c2Opening')) === true && (await flag('classQuiet')) !== true);

  // --- the class sent skating in the opening's turn: Kit's plan still comes before Wanda, once
  await d.start(withGame('english', { dev: 'classroom-end' }));
  await d.skipUntilLine(HELP_ME, 0, 90000);
  await settleAll();
  await T.seen();
  await d.doVerb('pickup', 'pointer', { timed: true });
  await d.waitIdle(); // lines not skipped: the pointer and its word gag keep the player watching (about 25 s)
  ok('turn (opening): the pointer in the turn is a long scene of its own — a fresh turn after it, no plan yet', (await flag('pointerTaken')) === true && !(await said(ATTIC_PLAN)));
  await d.useOn('pointer', 'board');
  await d.pick('Open your books at page seven.');
  ok('… CL2 in that turn: the class goes skating (classQuiet), and Wanda\'s turn waits behind the opening\'s — no Wanda yet', (await flag('classQuiet')) === true && !(await said(WANDA_WAIT)));
  await T.playsOut(JOINED, 0, 60000);
  let o = await planOrder(0);
  ok('… then Kit\'s plan (without the class at the door), a turn, and Wanda: the plan once, before her (once:c2Opening, wandaJoined)', o.plans === 1 && o.before && o.wanda === 1 && !(await said(CLASS_AT_DOOR)) && (await flag('once:c2Opening')) === true && (await flag('wandaJoined')) === true, JSON.stringify(o));

  // --- the class gone, the plan still to come (as above): a reload gives both turns again, in order
  await d.jump('c2-classroom-quiet');
  await ev(() => window.__engine.state.setFlag('once:c2Opening', false));
  let h = await mark();
  await T.saveLoad();
  await T.playsOut(JOINED, h, 60000);
  o = await planOrder(h);
  ok('turn (class gone, plan to come): F5 and F9, then no click — the plan, a turn, then Wanda; each once, in that order', o.plans === 1 && o.before && o.wanda === 1 && (await flag('once:c2Opening')) === true && (await flag('wandaJoined')) === true, JSON.stringify(o));

  // --- … and Talk to Wanda there plays the plan, the door then Wanda's part, the door again leaves
  await d.jump('c2-classroom-quiet');
  await ev(() => window.__engine.state.setFlag('once:c2Opening', false));
  await T.saveLoad();
  h = await mark();
  let m = await d.recMark();
  await d.doVerb('talkto', 'wanda', { timed: true });
  await d.measure('the opening (Talk to Wanda after the class has gone)', m, CLICK, CONTROL);
  const talked = await d.choicesShowing();
  await settleAll();
  ok('turn (class gone, plan to come): Talk to Wanda — Kit\'s plan (this click\'s scene), no dialog, no Wanda yet', !talked && (await count(ATTIC_PLAN, h)) === 1 && !(await said(WANDA_WAIT, h)) && (await flag('wandaJoined')) !== true);
  await d.doVerb('use', 'door');
  ok('… then the door: Wanda\'s part, Kit still in the classroom', (await d.room()) === 'classroom' && (await count(WANDA_WAIT, h)) === 1 && (await flag('wandaJoined')) === true);
  await d.doVerb('use', 'door');
  await d.until(async () => (await d.room()) === 'market', 20000);
  await settleAll();
  o = await planOrder(h);
  ok('… the door again: the market; the plan and Wanda once each, in order', (await d.room()) === 'market' && o.plans === 1 && o.before && o.wanda === 1, JSON.stringify(o));

  // --- a sentence half built holds the rest back; a long action gives a fresh turn
  await d.jump('c2-classroom-quiet');
  h = await mark();
  let r = await d.recMark();
  await d.takeInHand('use', 'peanuts');
  await d.gameWait(8000);
  ok('turn (classroom): "Use peanuts with …" half built holds the rest back — no Wanda after 8 s, the sentence still there', !(await said(WANDA_WAIT, h)) && (await T.sel()) === '|peanuts');
  await d.useOn('peanuts', 'fishtank', { timed: true });
  await d.waitIdle();
  ok('… the action plays out first ("Peanuts for goldfish? No."), and Wanda has not cut in', (await said('Peanuts for goldfish? No.', h)) && !(await said(WANDA_WAIT, h)));
  await T.restSaid(WANDA_WAIT, h);
  let gap = await T.restGap(r, WANDA_WAIT);
  const good = gap !== null && gap > 4000 && gap < 9000;
  ok('… an action that kept the player watching longer than TURN_MS gives a fresh turn: Wanda starts about 6 s after it, not at once', good, `(${gap === null ? 'never' : (gap / 1000).toFixed(1) + ' s'} after the action)${good ? '' : ' ' + (await T.notes(r))}`);
  await T.playsOut(JOINED, h);
  ok('… then Wanda puts the fish back and joins once (wandaJoined), the sentence put away; Kit\'s plan (said before this scene) not again', (await count(SEVEN_INTRO, h)) === 1 && (await flag('wandaJoined')) === true && (await T.sel()) === '|' && !(await said(ATTIC_PLAN, h)));

  // --- a reload in the turn gives it again: the fish wait in the mug, Wanda joins once
  await d.jump('c2-classroom-quiet');
  await T.saveLoad();
  h = await mark();
  const mug = await ev(() => ({ tank: window.__engine.roomScene.layerObj('tankwater').visible, joined: !!window.__engine.state.getFlag('wandaJoined') }));
  await T.playsOut(JOINED, h, 30000);
  ok('turn (classroom): F5 and F9 in the turn — the fish still in the mug, then Wanda joins once by herself', !mug.tank && !mug.joined && (await count(SEVEN_INTRO, h)) === 1 && (await flag('wandaJoined')) === true, JSON.stringify(mug));

  // --- Talk to Wanda in the turn is her part, not her dialog; Look names no mouse
  await d.jump('c2-classroom-quiet');
  h = await mark();
  await d.doVerb('lookat', 'wanda', { timed: true });
  await d.until(() => said(/^Wanda/, h), 10000, 100);
  ok('turn (classroom): Look at Wanda before she has joined — "the mouse", not Number Seven', await said('Wanda. And the mouse is on her head!', h));
  // (the click in the turn: Wanda's part follows it)
  await T.playsOut(JOINED, h, 30000);
  await d.jump('c2-classroom-quiet');
  h = await mark();
  await d.doVerb('talkto', 'wanda');
  const choicesUp = await d.choicesShowing();
  await settleAll();
  ok('turn (classroom): Talk to Wanda in the turn — her part at once (fish, Number Seven, "Can I come with you, Kit?"), no dialog', !choicesUp && (await count(WANDA_WAIT, h)) === 1 && (await count(SEVEN_INTRO, h)) === 1 && !(await said('What now, Wanda?', h)) && (await flag('wandaJoined')) === true);
  await d.doVerb('talkto', 'wanda');
  const after = await d.allChoices();
  ok('… afterwards Talk to Wanda is her dialog, with "Is Number Seven OK?"', after.includes('Is Number Seven OK?') && after.includes('What now, Wanda?'), after.join(' | '));
  await d.pick("Let's go!");

  // --- the door in the turn: Wanda's part is that click's scene; the next click leaves
  await d.jump('c2-classroom-quiet');
  h = await mark();
  await d.doVerb('use', 'door');
  ok('turn (classroom): the door in the turn — "Wait! Fish and Chips!", Wanda joins, Kit still in the classroom', (await d.room()) === 'classroom' && (await count(WANDA_WAIT, h)) === 1 && (await flag('wandaJoined')) === true && !(await said(EASY_BUS, h)));
  await d.doVerb('use', 'door');
  await d.until(async () => (await d.room()) === 'market', 20000);
  await settleAll();
  ok('… the door again: "Let\'s go! Bus thirty!" and the market, Wanda\'s part not again', (await d.room()) === 'market' && (await count(WANDA_WAIT, h)) === 1 && (await said(EASY_BUS, h)));

  // --- the market: after Mum's bus the player has a turn; a reload gives it again
  await d.start(withGame('english', { dev: 'c2-market' }));
  h = await mark();
  await d.skipUntilLine('Beep beep!', h, 90000);
  await settleAll();
  ok('turn (market): after Mum\'s bus the player has a turn — Peanut\'s TOOT and the green door still to come', !(await said(GREEN_DOOR, h)) && !(await ev(() => window.__engine.busy)));
  await T.saveLoad();
  const h2 = await mark();
  await T.playsOut(GREEN_DOOR, h2, 30000);
  ok('… F5 and F9 in the turn: the rest plays once by itself (Mrs Twigg, "The green door!")', (await count(GREEN_DOOR, h)) === 1 && (await flag('once:c2MarketTwigg')) === true);

  // --- the turn's click walks Kit off to the left (towards the market): the
  // rest shows the station again for Peanut, Mrs Twigg and Wanda, and Kit for
  // her own line
  await d.start(withGame('english', { dev: 'c2-market' }));
  h = await mark();
  await d.skipUntilLine('Beep beep!', h, 90000);
  await settleAll();
  const w0 = (await d.speakerLines()).length;
  await d.walkTo(660, 400, 'the turn: a walk to the left');
  await T.restSaid('TOOT!', h);
  const view = await ev(() => {
    const e = window.__engine, v = e.roomScene.cameras.main.worldView, x = (id) => Math.round(e.roomScene.actors.get(id).x);
    return { x0: Math.round(v.x), x1: Math.round(v.right), kit: x(e.state.activeChar), wanda: x('wanda'), voices: [x('peanutvoice'), x('twiggvoice')] };
  });
  await T.playsOut(GREEN_DOOR, h, 30000);
  const lines = (await d.speakerLines()).slice(w0);
  const where = (line) => lines.find((l) => l.text === line) ?? null;
  const twiggTold = where('Mrs Twigg is on his head!'), door = where(GREEN_DOOR);
  const shows = (x) => x >= view.x0 && x <= view.x1;
  const shown = (l) => !!l && l.x !== null && l.x >= 0 && l.x <= l.view;
  ok('turn (market): a walk to the left in the turn — then the rest with the station in the picture (Peanut\'s and Mrs Twigg\'s voices, Wanda) and Kit on screen for "The green door!"', view.kit < 900 && shows(view.wanda) && view.voices.every(shows) && shown(twiggTold) && shown(door), JSON.stringify({ view, wanda: twiggTold?.x ?? null, kit: door?.x ?? null }));
}

/** The canal's turn (the club after the school call) and the evening attic's (the sting). */
async function turnsCanalAttic(d) {
  const { ok, ev, flag, said, mark, count, settleAll, pick } = d;
  const T = turnTools(d);
  /** Phone the school (its last answer `timed`: then don't wait for the call to end). */
  const callSchool = async ({ timed = false } = {}) => {
    await d.useItem('phone');
    await pick('Hilltop School');
    await pick('Can I speak to Grandma Plum, please?');
    await pick('At the canal, next to the Underground station.');
    await pick("There's an elephant in the canal.", { timed });
    if (!timed) await settleAll();
  };
  await d.start(withGame('english', { dev: 'c2-canal' }));
  await settleAll();

  // --- a walk clicked the moment the call has ended (most likely before the
  // turn's first poll has seen it end): it still counts, and the club comes
  // right after it
  await d.jump('c2-canal');
  let h = await mark();
  await callSchool({ timed: true });
  const kit = await ev(() => {
    const a = window.__engine.roomScene.actors.get(window.__engine.state.activeChar);
    return { x: a.x, y: a.y };
  });
  const floor = await d.floorNear(kit.x + 140, kit.y);
  if (!floor) throw new Error('no free floor right of Kit');
  await d.until(() => ev(() => {
    const e = window.__engine;
    if (e.busy && !e.interruptible) e.events.emit('skipLine');
    return !e.busy && !e.dialogMode;
  }), 60000, 50);
  await d.page.waitForFunction(() => !window.__engine.busy && !window.__engine.dialogMode && window.__engine.clickMayAct, null, { polling: 'raf', timeout: 5000 });
  const s0 = await ev(() => window.__engine.roomScene.interactionSeq);
  let r = await d.recMark();
  await d.click(floor.sx, floor.sy);
  const walked = await d.until(() => ev((s0) => window.__engine.roomScene.interactionSeq !== s0, s0), 3000, 50);
  ok('turn (canal): the school call — then the player has a turn (clubCalled, "Shhh!")', (await flag('clubCalled')) === true && (await said(SHHH, h)));
  await T.restSaid(TEN_MINUTES, h, 15000);
  let gap = await T.restGap(r, TEN_MINUTES);
  let good = walked && gap !== null && gap < 1000;
  ok('… a walk clicked in the frame the call ended: the club comes once it has played out (within a second), not TURN_MS later', good, `(${!walked ? 'the walk never started' : gap === null ? 'never' : Math.round(gap) + ' ms'} after the walk)${good ? '' : ' ' + (await T.notes(r))}`);
  await settleAll();

  // --- the options menu stops the clock
  await d.jump('c2-canal');
  h = await mark();
  await callSchool();
  await T.menu(true);
  await d.gameWait(9000);
  const during = await said(TEN_MINUTES, h);
  await T.menu(false);
  await T.restSaid(TEN_MINUTES, h, 15000);
  ok('turn (canal): the options menu stops the clock — no club in 9 s with it open, then the club', !during && (await said(TEN_MINUTES, h)));
  await settleAll();

  // --- a second school call in the turn: only "They're coming, dear!", the turn kept
  await d.jump('c2-canal');
  h = await mark();
  await callSchool();
  await d.useItem('phone');
  await pick('Hilltop School');
  await settleAll();
  // (the second call was the player's click in the turn: the club follows it)
  await T.restSaid(TEN_MINUTES, h, 15000);
  await settleAll();
  ok('turn (canal): a second school call in the turn — "They\'re coming, dear!" only, no second "Shhh!", then the club once', (await said("They're coming, dear!", h)) && (await count(SHHH, h)) === 1 && (await count(TEN_MINUTES, h)) === 1 && (await flag('clubHere')) === true);

  // --- a reload in the turn gives it again
  await d.jump('c2-canal');
  h = await mark();
  await callSchool();
  await T.saveLoad();
  await T.playsOut(TEN_MINUTES, h, 20000);
  ok('turn (canal): F5 and F9 in the turn — the club comes once by itself', (await count(TEN_MINUTES, h)) === 1 && (await flag('clubHere')) === true);

  // --- a long action in the turn (Mrs Twigg slides down): a fresh turn after it, never the club right after
  await d.jump('c2-canal-twigg');
  h = await mark();
  await callSchool();
  await T.seen();
  r = await d.recMark();
  await d.doVerb('pull', 'rope', { timed: true });
  await d.waitIdle();
  ok('… the rope in the turn: Mrs Twigg slides down first (twiggDown), the club not yet', (await flag('twiggDown')) === true && !(await said(TEN_MINUTES, h)));
  await T.restSaid(TEN_MINUTES, h, 20000);
  gap = await T.restGap(r, TEN_MINUTES);
  good = gap !== null && gap > 4000 && gap < 9000;
  ok('turn (canal): after a long scene of the player\'s own (the slide) a fresh turn — the club about 6 s later, not at once', good, `(${gap === null ? 'never' : (gap / 1000).toFixed(1) + ' s'} after the slide)${good ? '' : ' ' + (await T.notes(r))}`);
  await settleAll();

  // --- the evening attic: a click on the hatch in the turn (Kit stands on it:
  // over within one poll) still counts, and the sting follows at once
  await d.start(withGame('english', { dev: 'c2-evening' }));
  h = 0; // (a fresh page: the card may be up already)
  await d.skipUntilLine('That evening…', h, 60000);
  await settleAll();
  ok('turn (attic): after the "That evening…" card the player has a turn', !(await flag('chapter2Done')) && !(await said(GOOD_NIGHT_ATTIC, h)));
  await T.seen();
  r = await d.recMark();
  await d.doVerb('use', 'hatch', { timed: true });
  await T.restSaid(GOOD_NIGHT_ATTIC, h, 15000);
  const evs = (await d.rec()).slice(r);
  const iClick = evs.findIndex(is('click'));
  const iLine = evs.findIndex(isText(GOOD_NIGHT_ATTIC));
  const toLine = iClick >= 0 && iLine >= 0 ? evs[iLine].t - evs[iClick].t : null;
  good = toLine !== null && toLine < 2000;
  ok('… the hatch in the turn (Kit already on it, the click over at once): the sting starts within 2 s, not TURN_MS later', good, `(its first line ${toLine === null ? 'never' : (toLine / 1000).toFixed(1) + ' s'} after the click)${good ? '' : ' ' + (await T.notes(r))}`);
  await settleAll();
  ok('… and the chapter is done (chapter2Done), the card shown once', (await flag('chapter2Done')) === true && (await count('That evening…', h)) === 1);

  // --- a reload in the evening turn: the card again, then the sting once
  await d.start(withGame('english', { dev: 'c2-evening' }));
  h = 0; // (a fresh page: the card may be up already)
  await d.skipUntilLine('That evening…', h, 60000);
  await settleAll();
  await T.saveLoad();
  await d.untilGame(() => flag('chapter2Done'), 60000, { skip: true });
  await settleAll();
  ok('turn (attic): F5 and F9 in the evening turn — the card again, then the sting once', (await count('That evening…', h)) === 2 && (await count(GOOD_NIGHT_ATTIC, h)) === 1 && (await flag('chapter2Done')) === true);
}

// ---- dev scenes, the handover, the seams ----------------------------------------------------

/** Each scene's key layers: shown, or (with a "-") hidden. */
const KEY_LAYERS = {
  'classroom-end': ['classdoor', 'pointer'],
  'c2-classroom': ['classdoor', 'pointer'],
  'c2-classroom-pointer': ['classdoor', '-pointer'],
  'c2-classroom-quiet': ['-classdoor', '-pointer', '-tankwater'],
  'c2-market': ['giantfar', 'crowdsteps', 'statueSit', '-statue'],
  'c2-market-steve': ['giantfar', 'crowdsteps', 'statue', '-statueSit'],
  'c2-market-free': ['stevestall', '-crowdsteps', '-statue'],
  'c2-market-back': ['giantfar', 'crowdsteps'],
  'c2-kitchen': ['knitting'],
  'c2-bedroom': ['hatch', 'cord', '-ladder'],
  'c2-bedroom-stuck': ['hatch', 'cord', '-ladder'],
  'c2-attic': ['dark', '-fairylights'],
  'c2-attic-knot': ['dark', '-fairylights'],
  'c2-attic-lit': ['fairylights', 'lightsglow', '-dark'],
  'c2-attic-ghosts': ['viking', 'trunk', 'pram', '-sheetb'],
  'c2-attic-trunk': ['trunkopen', '-tray'],
  'c2-attic-tray': ['tray', 'mousetracks', 'miceball'],
  'c2-attic-ball': ['tray', '-treeball'],
  'c2-evening': ['evening', 'sprout', 'micegold'],
  'c2-end': ['evening', 'sprout'],
  'c2-canal': ['giant', 'twigghead', 'fountain', '-classfar'],
  'c2-canal-club': ['classfar', 'twigghead'],
  'c2-canal-twigg': ['twigghead', 'boat', '-classfar'],
  'c2-canal-down': ['boat2', 'classfar', '-twigghead'],
  'c2-canal-out': ['giantcrate', 'skatering', '-giant'],
  'c2-canal-small': ['-giantcrate', '-giant', '-skatering'],
};

/**
 * Each scene written out from the spec, not read from the game: the items
 * (§9.4, in order), key flags (§9.4 and §4.5), the start of Wanda's "What
 * now, Wanda?" line (§4.4: the row that holds, its Normal line in its room,
 * else its Go line), the music (§9.3) and Wanda's spot (§1.6, feet ±3 px;
 * null: she is away, in the evening attic). Where a scene's own staging
 * moves her, its end: in `c2-market` the arrival walks her from the bus door
 * to (1352, 390); in `c2-canal-small` she stands in the ring round the crate
 * where the POPs left everybody (966, 416). The kitchen's front-door spot is
 * (1036, 410), not the spec's (1108, 410): moved and checked in play at the
 * integration, clear of the door and Grandma's chair.
 */
const I1 = ['phone', 'peanuts'];
const I2 = [...I1, 'pointer'];
const I3 = [...I2, 'smallagain'];
const I4 = [...I2, 'peanutcapsule'];
const IEND = [...I1, 'peanut'];
const HINT = {
  r1: 'The class only listens to Mrs Twigg.',
  r2: 'Mrs Twigg taps the board.',
  r3: "The capsule! Let's go to your house, Kit!",
  m1: 'Who is very, very loud?',
  m4: 'Steve is happy now. Tell Mr Bellows!',
  goHomeMarket: 'The capsule is in your attic. Go home, Kit!',
  goHomeKitchen: 'The capsule is in your attic. To your room, Kit!',
  r4: 'You need something long, Kit.',
  r5: 'Your dad sings?',
  r6: 'We need light, Kit.',
  r7: 'One big knot!',
  r9: "Grandpa's old box…",
  r10: "The lock needs Grandpa's age.",
  r12: "Grandpa is your dad's dad.",
  r13: 'The mice need a new ball.',
  r14: 'A new ball for the mice!',
  r17: 'What does Peanut love?',
  r19: "Your grandma's club!",
  r20: 'Mrs Twigg loves rules.',
  r22: 'Elephants and mice…',
  r23: "He's out of the water.",
  pointer: "Mrs Twigg's pointer!",
};
const EXPECT = {
  'classroom-end': { items: I1, flags: { chapterDone: true, c2Started: true, pointerTaken: false }, hint: HINT.r1, music: 'school', wanda: [600, 430] },
  'c2-classroom': { items: I1, flags: { c2Started: true, pointerTaken: false }, hint: HINT.r1, music: 'school', wanda: [600, 430] },
  'c2-classroom-pointer': { items: I2, flags: { pointerTaken: true, classQuiet: false }, hint: HINT.r2, music: 'school', wanda: [600, 430] },
  // The player's turn before Wanda joins (given on entry): the fish in the mug.
  'c2-classroom-quiet': { items: I2, flags: { classQuiet: true, wandaJoined: false }, hint: HINT.r3, music: 'school', wanda: [600, 430] },
  'c2-market': { items: I2, flags: { classQuiet: true, steveSadTold: false, stepsFree: false, 'once:c2Market': true }, hint: HINT.m1, music: 'market', wanda: [1352, 390] },
  'c2-market-steve': { items: I2, flags: { steveHappy: true, bellowsAsked: true, stepsFree: false }, hint: HINT.m4, music: 'market', wanda: [226, 404] },
  'c2-market-free': { items: I2, flags: { stepsFree: true, hatchHooked: false, capsuleTraded: false }, hint: HINT.goHomeMarket, music: 'market', wanda: [226, 404] },
  'c2-kitchen': { items: I2, flags: { classQuiet: true, hatchHooked: false, 'once:c2Kitchen': true }, hint: HINT.goHomeKitchen, music: 'home', wanda: [1036, 410] },
  'c2-bedroom': { items: I2, flags: { hatchHooked: false, 'once:c2Bedroom': true }, hint: HINT.r4, music: 'home', wanda: [790, 412] },
  'c2-bedroom-stuck': { items: I1, flags: { hatchHooked: true, hatchOpen: false }, hint: HINT.r5, music: 'home', wanda: [790, 412] },
  'c2-attic': { items: I2, flags: { hatchOpen: true, lightsTaken: false, 'once:c2Attic': true }, hint: HINT.r6, music: 'attic', wanda: [392, 404] },
  'c2-attic-knot': { items: [...I2, 'fairylights'], flags: { lightsTaken: true, lightsUntangled: false }, hint: HINT.r7, music: 'attic', wanda: [392, 404] },
  'c2-attic-lit': { items: I2, flags: { lightsOn: true, trunkFound: false }, hint: HINT.r9, music: 'attic', wanda: [884, 404] },
  'c2-attic-ghosts': { items: I2, flags: { trunkFound: true, vikingFound: true, pramFound: true, knowsAge: false }, hint: HINT.r10, music: 'attic', wanda: [884, 404] },
  'c2-attic-trunk': { items: I2, flags: { knowsAge: true, trunkOpen: true, trayOpen: false }, hint: HINT.r12, music: 'attic', wanda: [884, 404] },
  'c2-attic-tray': { items: I2, flags: { trayOpen: true, ballTaken: false }, hint: HINT.r13, music: 'attic', wanda: [884, 404] },
  'c2-attic-ball': { items: [...I2, 'goldball'], flags: { ballTaken: true, capsuleTraded: false }, hint: HINT.r14, music: 'attic', wanda: [884, 404] },
  'c2-market-back': { items: I3, flags: { capsuleTraded: true, stepsFree: false, capsuleReady: false, 'once:c2MarketBack': true }, hint: HINT.m1, music: 'market', wanda: [226, 404] },
  'c2-canal': { items: I3, flags: { canalSeen: true, capsuleReady: false, clubCalled: false, 'once:c2Canal': true }, hint: HINT.r17, music: 'market', wanda: [262, 406] },
  'c2-canal-club': { items: I4, flags: { clubHere: true, twiggWants: false, twiggDown: false }, hint: HINT.r20, music: 'finale', wanda: [262, 406] },
  'c2-canal-twigg': { items: I4, flags: { twiggWants: true, clubCalled: false, twiggDown: false }, hint: HINT.r19, music: 'market', wanda: [262, 406] },
  'c2-canal-down': { items: I4, flags: { twiggDown: true, clubHere: true, peanutOut: false }, hint: HINT.r22, music: 'finale', wanda: [262, 406] },
  'c2-canal-out': { items: I4, flags: { peanutOut: true, peanutSmall: false }, hint: HINT.r23, music: 'finale', wanda: [262, 406] },
  'c2-canal-small': { items: [...I2, 'peanut'], flags: { peanutSmall: true, chapter2Done: false }, hint: HINT.pointer, music: 'finale', wanda: [966, 416] },
  'c2-evening': { items: IEND, flags: { peanutSmall: true, chapter2Done: true }, hint: null, music: 'attic', wanda: null },
  'c2-end': { items: IEND, flags: { chapter2Done: true }, hint: null, music: 'attic', wanda: null },
};

async function devAndSeams(d) {
  const { ok, ev, flag, room, until, said, mark, settle, settleAll, wait } = d;
  // --- (c) New Game: still chapter 1
  await d.start(withGame('english'));
  await d.skipUntilLine('JUST ADD WATER!\nChapter 1: A Very Small Problem', 0, 60000);
  const c2Keys = await ev(async () => {
    const dev = await import('/src/english/dev.ts');
    const keys = Object.keys(dev.BASE);
    return [...keys.slice(keys.indexOf('c2Started')), ...dev.C2_ONCE_KEYS.map((k) => `once:${k}`)];
  });
  const set = await ev((keys) => keys.filter((k) => !!window.__engine.state.getFlag(k)), c2Keys);
  ok('(c) New Game: the bedroom, the chapter-1 card, no chapter-2 flag set', (await room()) === 'bedroom' && (await said('JUST ADD WATER!\nChapter 1: A Very Small Problem')) && set.length === 0, set.join(','));
  await settleAll();

  // --- (b) an old save from the end of chapter 1 rolls into chapter 2
  const wrote = await ev(async () => {
    const dev = await import('/src/english/dev.ts');
    const e = window.__engine;
    const data = e.state.toSave();
    // A save from before chapter 2 existed: none of its flags, none of its once keys.
    const keys = Object.keys(dev.BASE);
    const c2 = new Set([...keys.slice(keys.indexOf('c2Started')), ...dev.C2_ONCE_KEYS.map((k) => `once:${k}`)]);
    data.flags = Object.fromEntries(Object.entries({ ...dev.BASE, ...dev.CH1_DONE }).filter(([k]) => !c2.has(k)));
    data.chars[data.activeChar] = { room: 'classroom', pos: { x: 872, y: 392 }, facing: 'left', inventory: [...dev.I1] };
    localStorage.setItem(e.slotKey(3), JSON.stringify({ v: 1, when: Date.now(), room: 'classroom', data }));
    return e.canLoad(3);
  });
  let m = await mark();
  if (wrote) await ev(() => void window.__engine.load(3));
  await until(async () => {
    await settle();
    return !!(await flag('c2Started'));
  }, 60000);
  await settleAll();
  const wanda = await ev(() => window.__engine.roomScene.actors.get('wanda')?.sprite.texture.key ?? null);
  ok('(b) an old save from the end of chapter 1: loaded, it rolls into chapter 2 (card, c2Started, Wanda with her mouse)', wrote && (await room()) === 'classroom' && (await said(CH2_CARD, m)) && (await flag('c2Started')) === true && !!wanda?.startsWith('wanda-mouse'), `wanda: ${wanda}`);

  // --- every chapter-2 developer scene
  await d.start(withGame('english', { dev: 'c2-classroom' }));
  await ev(() => window.__engine.setGloss(true));
  await settleAll();
  const scenes = await ev(() => window.__engine.devScenes.filter((s) => s.id.startsWith('c2-') || s.id === 'classroom-end').map((s) => ({ id: s.id, room: s.room, items: s.items ?? [] })));
  ok('the chapter-2 developer scenes are all listed', Object.keys(EXPECT).every((id) => scenes.some((s) => s.id === id)) && scenes.length === Object.keys(EXPECT).length, scenes.map((s) => s.id).join(' '));
  for (const s of scenes) {
    const before = d.errors.length;
    const missesBefore = await ev(() => window.__engine.glossMisses.size);
    let err = '';
    try {
      await d.jump(s.id);
    } catch (e) {
      err = e.message;
    }
    const layers = await ev((keys) => {
      const rs = window.__engine.roomScene;
      return keys.filter((k) => {
        const id = k.replace(/^-/, '');
        let o = null;
        try {
          o = rs.layerObj(id);
        } catch {
          return true;
        }
        const shown = o.visible && o.alpha > 0;
        return k.startsWith('-') ? shown : !shown;
      });
    }, KEY_LAYERS[s.id] ?? []);
    const bad = await d.missingTextures();
    const items = (await d.inv()).join(',');
    const extra = s.id === 'c2-kitchen' ? await ev(() => window.__engine.roomScene.actors.get('grandma').x < 0) : true;
    const newMisses = (await ev(() => window.__engine.glossMisses.size)) - missesBefore;
    const x = EXPECT[s.id] ?? {};
    const live = await ev(async (keys) => {
      const e = window.__engine, w = e.roomScene.actors.get('wanda'), a = window.__audio.debug();
      // "What now, Wanda?": the line her first choice says now (c2.ts goalLines).
      const c2 = await import('/src/english/c2.ts');
      return {
        flags: Object.fromEntries(keys.map((k) => [k, !!e.state.getFlag(k)])),
        hint: c2.goalLines(e.state, e.state.currentRoom).wanda,
        music: a.state === 'running' ? a.currentMusic : a.pending,
        wanda: w ? { x: w.x, y: w.y, tex: w.sprite.texture.key } : null,
      };
    }, Object.keys(x.flags ?? {}));
    const wrongFlags = Object.entries(x.flags ?? {}).filter(([k, v]) => live.flags[k] !== v).map(([k]) => k);
    const hintOk = x.hint === null || live.hint.startsWith(x.hint);
    const wandaOk = x.wanda === null
      ? !live.wanda || live.wanda.x < 0
      : !!live.wanda && Math.abs(live.wanda.x - x.wanda[0]) <= 3 && Math.abs(live.wanda.y - x.wanda[1]) <= 3 && /^wanda-mouse-/.test(live.wanda.tex);
    ok(
      `dev scene ${s.id}`,
      !err && (await room()) === s.room && d.errors.length === before && layers.length === 0 && bad.length === 0 && newMisses === 0 && items === (x.items ?? []).join(',') && extra &&
        wrongFlags.length === 0 && hintOk && live.music === x.music && wandaOk,
      [
        err,
        d.errors.slice(before).join(' | '),
        layers.length ? `layers wrong: ${layers.join(',')}` : '',
        bad.join(','),
        newMisses ? `${newMisses} texts without German` : '',
        items !== (x.items ?? []).join(',') ? `items ${items}` : '',
        wrongFlags.length ? `flags wrong: ${wrongFlags.join(',')}` : '',
        hintOk ? '' : `"What now?" says "${live.hint}", not "${x.hint}…"`,
        live.music === x.music ? '' : `music ${live.music}, not ${x.music}`,
        wandaOk ? '' : `Wanda ${JSON.stringify(live.wanda)}, not ${JSON.stringify(x.wanda)}`,
      ]
        .filter(Boolean)
        .join('; ')
    );
  }

  // --- (d) Esc at the first seam: the chapter-1 finale's last lines. Its
  // last spoken line, Kit's "Yes! A VERY BIG problem!", is said in the title
  // dialog, where Esc does nothing (dialogs are never fast-forwarded); the
  // scene's last moment after it is the TO BE CONTINUED card. Esc on both.
  await d.start(withGame('english', { dev: 'classroom-finale' }));
  await settle(); // the finale, to its title question
  m = await mark();
  await d.pick('A VERY BIG problem.', { timed: true });
  await until(() => said('Yes! A VERY BIG problem!', m), 20000, 50);
  let r0 = await d.recMark();
  await d.page.keyboard.press('Escape');
  await until(() => said('TO BE CONTINUED…', m), 30000, 100);
  await d.page.keyboard.press('Escape');
  const escAt = Date.now();
  await until(() => said(CH2_CARD, m), 20000, 100);
  const cardAfter = Date.now() - escAt;
  await wait(1000);
  const cardUp = await ev((text) => window.__engine.roomScene.children.list.some((o) => o.type === 'Text' && o.active && o.visible && o.text === text), CH2_CARD);
  let evs = (await d.rec()).slice(r0);
  let iCard = evs.findIndex(isText(CH2_CARD));
  let gap = evs.findIndex((x, k) => k < iCard && x.k === 'idle');
  const iEnd = evs.findIndex(isText('TO BE CONTINUED…'));
  await until(async () => {
    await settle();
    return said(OPENING_LINE, m);
  }, 60000);
  await settleAll();
  ok('(d) Esc on the chapter-1 finale\'s last line and on its card: chapter 2 still starts in a scene of its own (the card shown, the opening plays)', iEnd >= 0 && iCard > iEnd && gap >= 0 && cardUp && (await flag('c2Started')) === true && (await said(OPENING_LINE, m)), `(card ${cardAfter} ms after the second Esc; up 1 s later: ${cardUp})`);

  // --- (e) Esc at the second seam. Esc in the POPs plays the shrink to its
  // end: the HOORAY, then the player has control on the towpath (the pointer
  // to give back). Esc in the towpath finale (the pointer given back): the
  // attic, and the sting in a scene of its own.
  await d.jump('c2-canal-out');
  m = await mark();
  await d.useOn('peanutcapsule', 'giant', { timed: true });
  await d.skipUntilLine('Five… four… three… two… one…', m);
  await until(() => ev(() => window.__engine.busy && !window.__engine.interruptible && !window.__engine.dialogMode), 5000, 50);
  await d.page.keyboard.press('Escape');
  await until(async () => (await flag('peanutSmall')) && !(await ev(() => window.__engine.busy)), 30000, 100);
  await settle();
  const towpath = { room: await room(), inv: (await d.inv()).join(','), done: await flag('chapter2Done') };
  ok('(e) Esc in the POPs: the shrink ends on the towpath, the player has control, the pointer still to give back', towpath.room === 'canal' && towpath.inv.includes('pointer') && towpath.inv.includes('peanut') && !towpath.done, JSON.stringify(towpath));
  await d.giveTo('pointer', 'twigg', { timed: true });
  await until(() => said('Mrs Twigg! Your pointer.', m), 20000, 50);
  r0 = await d.recMark();
  await until(() => ev(() => window.__engine.busy && !window.__engine.interruptible && !window.__engine.dialogMode), 5000, 50);
  await d.page.keyboard.press('Escape');
  await until(async () => (await room()) === 'attic', 20000, 100);
  await until(() => said('That evening…', m), 20000, 100);
  await wait(800);
  const stingCard = await ev(() => ({
    up: window.__engine.roomScene.children.list.some((o) => o.type === 'Text' && o.active && o.visible && o.text === 'That evening…'),
    done: !!window.__engine.state.getFlag('chapter2Done'),
  }));
  evs = (await d.rec()).slice(r0);
  iCard = evs.findIndex(isText('That evening…'));
  gap = evs.findIndex((x, k) => k < iCard && x.k === 'idle');
  const iDone = evs.findIndex(isFlag('chapter2Done'));
  await until(async () => {
    await settle();
    return !!(await flag('chapter2Done'));
  }, 120000);
  await settleAll();
  const endInv = (await d.inv()).join(',');
  ok(
    '(e) Esc in the towpath finale: the attic, "That evening…" in a scene of its own, chapter2Done only after it has started',
    (await room()) === 'attic' && iCard >= 0 && gap >= 0 && stingCard.up && !stingCard.done && (iDone < 0 || iDone > iCard) && (await flag('chapter2Done')) === true && endInv === 'phone,peanuts,peanut',
    JSON.stringify({ stingCard, gap, iCard, iDone, endInv })
  );
}

// ---- the phone, textures, variants, the lines of the revisited rooms ---------------------------

const PHONE_BYE = { Grandpa: 'Bye, Grandpa!', Dad: 'Bye, Dad!' };

async function phoneAndMore(d) {
  const { ok, ev, flag, room, until, said, mark, settle, settleAll, pick } = d;
  // --- chapter 1's market, then chapter 2's market, kitchen and bedroom in one tab
  await d.start(withGame('english', { dev: 'market' }));
  await ev(() => window.__engine.setGloss(true));
  await settleAll();
  let bad = await d.missingTextures();
  ok('chapter 1\'s market: no missing textures', (await room()) === 'market' && bad.length === 0, bad.join(','));
  for (const id of ['c2-market-steve', 'c2-kitchen', 'c2-bedroom']) {
    const sc = await d.jump(id);
    bad = await d.missingTextures();
    ok(`… then ${id} in the same tab: no actor or layer drawn with the missing texture`, (await room()) === sc.room && bad.length === 0, bad.join(','));
  }

  // --- the phone in every chapter-2 room: every phone book entry once
  const phoneRoom = async (id, prep) => {
    await d.jump(id);
    if (prep) await prep();
    const before = d.errors.length;
    const canal = (await room()) === 'canal';
    await d.useItem('phone');
    const entries = await d.allChoices();
    const want = [...((await flag('canalSeen')) ? ['Hilltop School'] : []), 'Grandpa', 'Mum', 'Dad', 'Grandma', 'Nobody. Bye!'];
    await pick('Nobody. Bye!');
    const poses = [];
    for (const entry of want.filter((e) => e !== 'Nobody. Bye!')) {
      await d.useItem('phone');
      await pick(entry);
      if (PHONE_BYE[entry]) await pick(PHONE_BYE[entry]);
      if (entry === 'Hilltop School' && canal) await pick('Bye!');
      await settleAll();
      const p = await d.kitPose();
      if (p.pose !== 'idle' || p.override !== null || p.texture === '__MISSING') poses.push(`${entry}: ${JSON.stringify(p)}`);
    }
    ok(`the phone in the ${await room()} (${id}): every entry, every call with its Bye; Kit idle after each`, entries.join('|') === want.join('|') && poses.length === 0 && d.errors.length === before && !(await d.choicesShowing()), `${entries.join('|')} ${poses.join('; ')} ${d.errors.slice(before).join(' | ')}`);
  };
  await phoneRoom('c2-market-back', async () => {
    await ev(() => window.__engine.state.setFlag('canalSeen', true));
  });
  // The school entry outside the canal: Kit says she goes back first.
  let m = await mark();
  await d.useItem('phone');
  await pick('Hilltop School');
  await settleAll();
  ok('refusal: the school away from the canal — "First I go back to the canal", clubCalled stays false', (await said('Wait. First I go back to the canal. Then I phone the school.', m)) && !(await flag('clubCalled')));
  await phoneRoom('c2-classroom');
  await phoneRoom('c2-kitchen');
  // At the text speed's click stop, on a call: Kit's mouth moves while she
  // says her line into the phone ('phone' with 'phonetalk' as its talking
  // variant) and stops once it is said, while the line waits for a click.
  await ev(() => window.__engine.setTextSpeed(0));
  await d.useItem('phone');
  await pick('Dad', { timed: true });
  await until(async () => {
    await ev(() => window.__engine.events.emit('skipLine'));
    return d.choicesShowing();
  }, 30000, 300);
  m = await mark();
  await pick('Bye, Dad!', { timed: true });
  const kitAnim = () => ev(() => {
    const a = window.__engine.roomScene.actors.get(window.__engine.state.activeChar);
    return { anim: a.sprite.anims.currentAnim?.key ?? null, text: a.speech?.text ?? null };
  });
  await until(() => said('Bye, Dad!', m), 5000, 30);
  const talking = await kitAnim();
  await d.wait((await ev(() => window.__engine.lineTime('Bye, Dad!', null, 1))) + 500);
  const listening = await kitAnim();
  ok('the phone at the click stop: Kit talks into it while she says her line…', /-phonetalk-/.test(talking.anim ?? '') && talking.text === 'Bye, Dad!', JSON.stringify(talking));
  ok('… and listens once it is said, while the line waits for a click', /-phone-/.test(listening.anim ?? '') && listening.text === 'Bye, Dad!', JSON.stringify(listening));
  await ev(() => window.__engine.setTextSpeed(0.35));
  await settleAll();
  await phoneRoom('c2-bedroom');
  await phoneRoom('c2-attic');
  ok('… in the attic Kit walked to the round window for a signal', (await ev(() => window.__engine.roomScene.actors.get(window.__engine.state.activeChar).x)) <= 260);
  await phoneRoom('c2-canal');
  ok('… the school call ended with "Bye!" calls nobody: no clubCalled', !(await flag('clubCalled')));

  // --- order variant: c2-canal-club → twiggTop + the rope → twiggClass once
  await d.jump('c2-canal-club');
  await d.doVerb('talkto', 'wanda');
  await pick('Can I have your mouse, please?');
  m = await mark();
  await d.useOn('numberseven', 'giant');
  ok('refusal (c2-canal-club, Wanda lends her mouse once the club is here): the mouse while Mrs Twigg is on his head', (await said('Not now! Mrs Twigg is on his head. She can fall into the water!', m)) && !(await flag('peanutOut')) && (await d.has('numberseven')));
  m = await mark();
  await d.doVerb('talkto', 'twiggtop');
  await pick('Look at the clock, Mrs Twigg!');
  await pick("It's twelve o'clock.");
  await d.doVerb('pull', 'rope');
  ok('variant c2-canal-club → twiggTop + rope: twiggClass plays once', (await flag('twiggDown')) === true && (await d.count(TWIGG_LATE, m)) === 1 && (await flag('once:twiggClass')) === true);

  // --- order variant: c2-attic → the album before the lights → knowsAge
  await d.jump('c2-attic');
  await d.doVerb('open', 'boxphotos');
  await pick('This is my grandpa. And his birthday cake!');
  await pick('Close the album.');
  ok('variant c2-attic → the album in the dark: knowsAge', (await flag('knowsAge')) === true && !(await flag('lightsOn')));

  // --- the revisited rooms say nothing about school or being late out of turn
  // (spec §2.5): every Look at, and every plain-line verb, of every hotspot
  // there, and the items' Look at, in chapter-2 states.
  // Lines with "late" or "school" that belong in chapter 2 (spec §2.3–§2.6): the
  // chapter-2 lines themselves, and the chapter-1 lines the spec keeps because
  // they still hold (nothing in them says Kit is late or must go to school).
  const LEGIT = [
    /No school for me today/, // kitchen clock (§2.5)
    /aren't you at school\?/, // Dad, first chapter-2 kitchen entry (§2.5)
    /phone the school/i,
    /I can phone Grandpa, Mum, Dad and the school\./, // the phone's chapter-2 Look
    /Hilltop School/,
    /behind the school/, // classroom door (§2.3)
    /No school, no talk/,
    /And I'm not late! … There's no teacher\./, // classroom clock (§1 clocks table)
    /^Bus thirty goes to school\. But Peanut is HERE!$/, // market bus stop and bus (§2.4)
    /She's at school with my class!$/, // kitchen, Grandma's chair (§2.5)
    /Grandma's skates aren't here\. She's at school!$/, // kitchen, the shoes: the same news
    /^Three: don't run\. Four: don't bring animals to school\.$/, // classroom rules: chapter 1 kept (§2.3)
    /^School books\. Many, many school books\.$/, // classroom shelf: kept (§2.3)
    /^No, thank you\. My school bag is heavy\.$/,
    /^My school bag\. It isn't moving now\.$/, // Kit's bag by her desk: kept (§2.3)
    /I sleep in my school uniform\. It's faster!$/, // bedroom bed Look: chapter 1 kept (§2.6)
  ];
  const offTurn = [];
  for (const id of ['c2-classroom', 'c2-market-steve', 'c2-market-back', 'c2-kitchen', 'c2-bedroom']) {
    await d.jump(id);
    const h0 = await mark();
    const runs = await ev(() => {
      const e = window.__engine, rs = e.roomScene;
      const out = [];
      for (const h of rs.roomDef.hotspots) {
        if (h.visible && !h.visible(e.state)) continue;
        for (const [verb, s] of Object.entries(h.on ?? {})) if (verb === 'lookat' || typeof s === 'string') out.push({ id: h.id, verb });
      }
      for (const item of e.state.inventory) out.push({ item });
      return out;
    });
    for (const r of runs) {
      await settleAll();
      await ev((r) => {
        const e = window.__engine;
        if (r.item) void e.runScript(e.items[r.item].lookAt, '');
        else void e.runScript(e.roomScene.roomDef.hotspots.find((h) => h.id === r.id).on[r.verb], '');
      }, r);
      await until(() => ev(() => window.__engine.busy), 1000, 50);
      await settleAll();
      if ((await room()) !== (await ev((id) => window.__engine.devScenes.find((s) => s.id === id).room, id))) throw new Error(`${r.id ?? r.item} ${r.verb ?? 'lookat'} left the room`);
    }
    for (const line of (await d.heard()).slice(h0)) if (/\blate\b|school/i.test(line) && !LEGIT.some((re) => re.test(line))) offTurn.push(`${id}: ${line}`);
  }
  ok('no chapter-1 line about school or being late in the revisited rooms (every Look at, every plain line)', offTurn.length === 0, offTurn.join(' | '));

  // --- Wanda's word gags only with her in the picture; her other lines with Kit far from her spot
  await wordGagsInView(d);
  await wandaComesIntoPicture(d);
}

/** Wanda's lines that the player needs, said with Kit far from Wanda's spot
 *  in a scrolling room (c2.ts wandaSay): the camera shows her for the line,
 *  and Kit for her answer. The kitchen's goldfish gag, which nobody needs,
 *  waits for a moment with her in the picture. */
async function wandaComesIntoPicture(d) {
  const { ok, ev, said, mark, pick, settle, settleAll } = d;
  const MOUSE_HINT = "Mrs Dollop loves elephants. But she's afraid of mice. And I've got a mouse.";
  const STEVE_NICE = "He's sad. Say something nice, Kit!";
  const FISH = 'A goldfish! Like Fish and Chips!';
  const at = async (line, since) => (await d.speakerLines()).slice(since).find((l) => l.text === line) ?? null;
  const shown = (l) => !!l && l.x !== null && l.x >= 0 && l.x <= l.view;
  /** Wanda's feet in the picture (screen x), and whether she is in it. */
  const wandaNow = () =>
    ev(() => {
      const rs = window.__engine.roomScene, v = rs.cameras.main.worldView, x = Math.round(rs.actors.get('wanda').x - v.x);
      return { x, in: x >= 0 && x <= v.width };
    });

  // --- the school call from the canal's far end: the mouse hint
  await d.jump('c2-canal');
  await d.walkTo(1000, 400, 'the canal\'s far end');
  await settle();
  let before = await wandaNow();
  let w = (await d.speakerLines()).length;
  await d.useItem('phone');
  await pick('Hilltop School');
  await pick('Can I speak to Grandma Plum, please?');
  await pick('At the canal, next to the Underground station.');
  await pick("There's an elephant in the canal.");
  await settle();
  const hint = await at(MOUSE_HINT, w), shh = await at('Shhh!', w);
  ok('Wanda comes into the picture: the school call from the canal\'s far end — her mouse hint with her on screen, then Kit\'s "Shhh!" with Kit on screen', !before.in && shown(hint) && shown(shh), `(Wanda before at screen x ${before.x}; at her line ${hint?.x ?? '–'}; Kit at "Shhh!" ${shh?.x ?? '–'})`);

  // --- Steve, back from the house by the green door (Wanda by the door): his sad story
  await d.jump('c2-market-back');
  w = (await d.speakerLines()).length;
  await d.doVerb('talkto', 'statueSit');
  before = await wandaNow();
  await pick('Are you OK?');
  const nice = await at(STEVE_NICE, w);
  ok('… Steve after the house (Kit at his spot, Wanda by the green door): "He\'s sad. Say something nice, Kit!" with her on screen', !before.in && shown(nice), `(Wanda before at screen x ${before.x}; at her line ${nice?.x ?? '–'})`);
  await pick('Bye!');
  await settleAll();

  // --- the goldfish, come in by the front door (Wanda there): the gag waits
  await d.jump('c2-kitchen');
  const h = await mark();
  await d.doVerb('talkto', 'goldfish');
  before = await wandaNow();
  ok('… the goldfish in the kitchen, Wanda by the front door out of the picture: "Hi, Bubbles." and no gag of hers', !before.in && (await said('Hi, Bubbles.', h)) && !(await said(FISH, h)), `(Wanda at screen x ${before.x})`);
}

/** Wanda's word gags only while she is in the picture (c2.ts wandaInView):
 *  from her spot by the green door the market's steps are far out of the
 *  picture for her, and so is the canal's far lock gate from her spot by the
 *  steps. The word then waits — its once key unset — and comes when she is
 *  on screen. */
async function wordGagsInView(d) {
  const { ok, ev, flag, said, mark, room, until, settleAll } = d;
  const STEPS_LOOK = 'Steps down to the canal. "TOWPATH."';
  const TOWPATH_Q = '"Towpath"? What\'s a towpath?';
  const LOCK_Q = 'A "lock"? Like on Grandpa\'s box?';
  /** Where Wanda stood (screen x) when she said `line` since `since` (an
   *  index into d.speakerLines()); null if she did not say it. */
  const whereSaid = async (line, since) => (await d.speakerLines()).slice(since).find((l) => l.text === line)?.x ?? null;
  const inPicture = (x) => x !== null && x >= 0 && x <= 960;
  const unset = async (...keys) => ev((keys) => keys.forEach((k) => window.__engine.state.setFlag(k, false)), keys);

  // --- the market, come in by the green door: Wanda by the door, the steps far right
  await d.jump('c2-market-free');
  await unset('once:wordTowpath');
  let h = await mark();
  await d.doVerb('lookat', 'steps');
  ok('word gag (market, by the green door): Look at the steps — Kit\'s line, no towpath gag with Wanda out of the picture, once:wordTowpath still unset', (await said(STEPS_LOOK, h)) && !(await said(TOWPATH_Q, h)) && (await flag('once:wordTowpath')) !== true);

  // --- the canal: the far gate without her, the near one with her; then up the steps (Wanda at the top)
  await d.jump('c2-canal-down');
  await unset('once:wordLock2', 'once:wordTowpath');
  h = await mark();
  await d.doVerb('lookat', 'gatesright');
  ok('word gag (canal): Look at the far lock gate — no lock gag with Wanda out of the picture, once:wordLock2 still unset', (await said(/^Big wooden gates/, h)) && !(await said(LOCK_Q, h)) && (await flag('once:wordLock2')) !== true);
  let w = (await d.speakerLines()).length;
  await d.doVerb('lookat', 'gates');
  let x = await whereSaid(LOCK_Q, w);
  ok('… then the near gate: the lock gag, Wanda on screen as she asks (once:wordLock2)', inPicture(x) && (await flag('once:wordLock2')) === true, `(Wanda at screen x ${x})`);
  await d.doVerb('use', 'steps');
  await until(async () => (await room()) === 'market', 15000);
  await settleAll();
  w = (await d.speakerLines()).length;
  await d.doVerb('lookat', 'steps');
  x = await whereSaid(TOWPATH_Q, w);
  ok('… up the steps to the market: Look at the steps — the towpath gag now, Wanda on screen as she asks (once:wordTowpath)', (await room()) === 'market' && inPicture(x) && (await flag('once:wordTowpath')) === true, `(Wanda at screen x ${x})`);
}

// ---- greps over the chapter's text (spec §9.7.10) ------------------------------------------

function greps() {
  const files = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|md)$/.test(f)) files.push(p);
    }
  };
  walk(SRC);
  const hits = [];
  for (const f of files) {
    readFileSync(f, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (/\bbath(s|tub)?\b|badewanne/i.test(line)) hits.push(`${f.slice(SRC.length)}:${i + 1}`);
      });
  }
  check('greps: no "bath" / "Badewanne" in the English game', hits.length === 0, hits.join(' '));
}

// ---- run ------------------------------------------------------------------------------------

greps();
// C2_JOBS=<name,…> runs only those jobs (while working on one part).
const only = process.env.C2_JOBS?.split(',').map((x) => x.trim()).filter(Boolean);
const JOBS = [
  ['timing-finale', timingFinale],
  ['timing-canal', timingCanal],
  ['timing-class', timingClassAndClub],
  ['playthrough', playthrough],
  ['dev-seams', devAndSeams],
  ['phone', phoneAndMore],
  ['turns-class', turnsClassMarket],
  ['turns-canal', turnsCanalAttic],
].filter(([name]) => !only?.length || only.includes(name));
const limit = Math.max(1, Number(process.env.C2_PARALLEL ?? JOBS.length));
let next = 0;
await Promise.all(
  Array.from({ length: limit }, async () => {
    while (next < JOBS.length) {
      const [name, body] = JOBS[next++];
      await job(name, body);
    }
  })
);

console.log(`\nTIMING (normal text speed, German help off; game clock / stopwatch; each under ${SPEC_LIMIT} s; measured before):`);
for (const t of timings) console.log(`  ${t.name.padEnd(56)} ${t.game?.toFixed(1) ?? '–'} s / ${t.wall?.toFixed(1) ?? '–'} s  (before ${t.ref ?? '–'} s)`);
check('no text without its German (dev scenes, playthrough, phone)', misses.size === 0, [...misses].slice(0, 6).join(' | '));
console.log(`  (the suite took ${Math.round((Date.now() - suiteT0) / 1000)} s)`);
await browser.close();
