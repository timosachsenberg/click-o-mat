import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { evaluateSafe, makeSettle, tabLimit, untilClickMayAct } from './helpers.mjs';

// "Just Add Water!", chapter 3 (chapter3-spec.md §9.8, items 1–11; item 12,
// chapters 1 and 2 unchanged, is verify-english.mjs and verify-chapter2.mjs):
// the seam from the evening attic (the hatch, the 25 s nudge, Esc); the
// whole chapter through the real UI twice — in the spec's order with the
// German help on, and with the canal before the market, Esc in every scene
// of §6; the wrong tries and the falling score of the song; "What now?" in
// every room and state (an independent model of §4.4 over every reachable
// state, and the dialog itself); every turn of §6.0 given again after a quick
// save and load; the timing of every scene of §6.27 at the normal text
// speed; every speaker on screen for their lines; every chapter-3 developer
// scene; the stretches across scenes that need a click; the phone, every
// contact in every part of the chapter (§5.11).
//
// As verify-chapter2.mjs: the jobs below run side by side, each in a tab of
// its own (a new browser context: no saves, no settings, easy mode off);
// as many at a time as the memory holds (`tabLimit` in helpers.mjs;
// C3_PARALLEL=<n> runs at most n), C3_JOBS=<names> only the jobs named
// (see JOBS at the end). What has to land at a moment of the game (a
// click in a player's turn, F5/F9, Esc) is done in the page (pageLib, its
// `window.__t`), and so is every click on the room (a hotspot or the floor,
// its point found and clicked in one go: Grandma skates onto a point found a
// round trip earlier); what a check reads afterwards comes from the page's
// notes. A scene's time is measured on the game clock (`engine.gameTime`);
// the stopwatch time is printed next to it.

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

// ---- in the page: the recorder and the timed input -----------------------------------------
// What has to happen at a moment of the game (the player's turn is 6 s of
// game time) is done in the page, in the frame the game reaches it, never
// across a round trip to the browser (one took 8–13 s with every tab busy on
// a 4-core machine): `pageLib` is installed into every page of a tab before
// the game's own scripts run (page.addInitScript). It records, from the
// frame the room scene comes up, every line, the scene clock and its notes
// (the recorder below), and offers `window.__t`: input dispatched as the browser
// would (mouse events on the canvas at a game point, keys on the window,
// which Phaser reads the same way), the suite's waits in game time, and
// the steps of a jump, a quick save and load, a click on a verb, a slot, a
// hotspot, the floor or a dialog choice. A check runs its timed steps in one
// `page.evaluate` with these; what it checks afterwards is read from the
// notes (which hold the order things happened in), not from the game's
// state at the time the check gets round to reading it.

/** Installed into every page of a tab (see above). Self-contained. */
function pageLib() {
  const E = () => window.__engine;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));

  // ---- the recorder ----
  // Every line spoken, and the scene clock: the room scene's own Phaser event
  // for each new text object — only listened to — notes the line as it
  // appears (the German under it, the italic gloss, apart, with its room),
  // and when it goes; a per-frame hook sums the game's frame times and notes
  // when a scene starts and ends, when the room changes, when a watched flag
  // flips and when an input of the player's turn changes (the engine's count
  // of the player's actions, the sentence being built, the options menu, a
  // dialog), each with the game time and the stopwatch time. Installed in the
  // frame the room scene comes up.
  const install = () => {
    const e = E(), rs = e?.roomScene;
    if (!rs || window.__heard) return !!window.__heard;
    window.__heard = [];
    window.__glossed = [];
    window.__rec = [];
    const R = { t: 0, busy: null, scene: null, room: null, flags: {}, act: null, sel: null, menu: null, dialog: null, choices: null };
    const push = (x) => window.__rec.push({ ...x, t: R.t, w: performance.now() });
    // The suite notes its own timed clicks (`stamp`) and reads the clock.
    window.__stamp = () => push({ k: 'click' });
    window.__clock = () => R.t;
    window.__speakerLines = [];
    const PICTURED = { [e.actors.wanda.talkColor]: 'wanda', [e.actors.player.talkColor]: 'kit' };
    rs.sys.events.on('addedtoscene', (o) => {
      if (o.type !== 'Text' || !o.text) return;
      if (o.style?.fontStyle === 'italic') {
        window.__glossed.push({ text: o.text, room: e.state.currentRoom });
        return;
      }
      window.__heard.push(o.text);
      push({ k: 'text', text: o.text });
      const text = o.text;
      o.once('destroy', () => push({ k: 'gone', text }));
      if (text === '▼') return;
      // Every line's speaker (the actor holding it as its `speech` once
      // `add.text` has returned, so looked for a moment later) and where it
      // stands in the picture once two frames have been drawn with the line
      // (a line said as a room comes up appears before the camera has moved
      // to the new room): its x on screen, and whether the line was still up
      // then (a skipped line can be gone). `voice`: Kit's or Wanda's colour.
      const voice = PICTURED[o.style?.color] ?? null;
      const room = e.state.currentRoom, inScene = !!e.busy && !e.interruptible;
      queueMicrotask(() => {
        const a = [...rs.actors.values()].find((x) => x.speech === o);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const v = rs.cameras.main.worldView;
            window.__speakerLines.push({
              voice, text, room, inScene, who: a?.def.id ?? null, x: a ? Math.round(a.x - v.x) : null, view: Math.round(v.width), alive: o.active,
              pan: !!rs.cameraReleased, roomNow: e.state.currentRoom,
            });
          })
        );
      });
    });
    const WATCH = [
      'c3Started', 'c3CardRead', 'c3BoxOpened', 'c3BandKnown', 'c3HairTaken', 'c3Ticklish', 'c3HatchFree', 'c3CanTaken', 'c3WandaHere', 'c3BoilerSeen', 'c3DadOut', 'c3TrousersRipped',
      'c3TrousersWoolly', 'c3DadReady', 'c3FlaskTaken', 'c3BellowsWhisper', 'c3BellowsPhoto', 'c3BellowsVoice', 'c3CapsuleOn', 'c3BellowsHair', 'c3TwiggSeen', 'c3ChalkTaken',
      'c3TwiggStopped', 'c3TwiggPhoto', 'c3TwiggWords', 'c3DrumKnown', 'c3TwiggJoined', 'c3RoofArrived', 'c3BellowsOut', 'c3StageFright', 'c3DadWatered', 'c3SongSung',
      'c3HighNoteFailed', 'c3PlantAsleep', 'c3Tagged', 'chapter3Done',
      ...['c3Cuckoo', 'c3Bedroom', 'c3Kitchen', 'c3Market', 'c3Canal', 'c3TwiggMouse', 'c3Stuck', 'c3Shy', 'c3Again', 'c3Ten', 'c3Rain'].map((k) => `once:${k}`),
    ];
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
      // A dialog's choices up: the player can click (where a stretch ends).
      if (e.choicesShowing !== R.choices) push({ k: 'choices', v: (R.choices = e.choicesShowing) });
    });
    return true;
  };
  const poll = () => {
    try {
      if (install()) return;
    } catch {
      /* the game is still coming up */
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);

  // ---- the timed input ----
  const T = {
    frame: raf,
    /** The game clock (Engine.gameTime): the one the turn and the ambients run on. */
    now: () => E().gameTime,
    idle: () => !E().busy && !E().dialogMode,
    /** As helpers.mjs settle() returns: nothing runs (or, `choices`, a
     *  dialog waits for a choice), and a real click would act. */
    settled: (choices = false) => {
      const e = E();
      return ((!e.busy && !e.dialogMode) || (choices && e.choicesShowing)) && e.clickMayAct;
    },
    heard: () => window.__heard ?? [],
    said: (line, since = 0) => T.heard().slice(since).includes(line),
    count: (line, since = 0) => T.heard().slice(since).filter((l) => l === line).length,
    lastSkip: 0,
    /** Skip the showing line (as helpers.mjs skipLine), at most every 150 ms. */
    skip() {
      const e = E();
      if (e.busy && !e.interruptible && performance.now() - T.lastSkip >= 150) {
        T.lastSkip = performance.now();
        e.events.emit('skipLine');
      }
    },
    /** Every frame until `pred()` holds (true), or `ms` of game time went by
     *  (false; a wall-clock limit too, in case the game stops); `skip`:
     *  skip lines meanwhile. */
    async until(pred, { ms = 60000, skip = false } = {}) {
      const t0 = T.now(), w0 = performance.now();
      for (;;) {
        if (pred()) return true;
        if (T.now() - t0 > ms || performance.now() - w0 > ms * 6 + 30000) return false;
        if (skip) T.skip();
        await raf();
      }
    },
    async must(pred, what, opts) {
      if (!(await T.until(pred, opts))) throw new Error(what);
    },
    /** Until the player has had control for `ms` of game time, nothing
     *  running (lines not skipped): where a timed stretch ends (`measure`'s
     *  CONTROL), so a click now starts the next one. */
    async control(ms = 1000) {
      let since = null;
      const held = () => {
        if (!T.idle()) since = null;
        else if (since === null) since = T.now();
        return since !== null && T.now() - since >= ms;
      };
      await T.must(held, 'the player never had control again', { ms: 300000 });
    },
    /** `ms` of game time. */
    async wait(ms) {
      const t0 = T.now();
      await T.until(() => T.now() - t0 >= ms, { ms: ms + 1000 });
    },
    /** A mouse click at a game point (960×600), dispatched on the canvas as
     *  the browser does for a real one (Phaser reads the mouse events and
     *  maps them through the canvas's box as for a real click). */
    tap(x, y) {
      const c = document.querySelector('canvas'), b = c.getBoundingClientRect();
      const cx = b.left + (x / 960) * b.width, cy = b.top + (y / 600) * b.height;
      const o = { clientX: cx, clientY: cy, screenX: cx, screenY: cy, bubbles: true, cancelable: true, composed: true, view: window, button: 0 };
      c.dispatchEvent(new MouseEvent('mousemove', { ...o, buttons: 0 }));
      c.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }));
      c.dispatchEvent(new MouseEvent('mouseup', { ...o, buttons: 0 }));
    },
    /** A key press (F5, F9, Escape) on the window, where Phaser's keyboard
     *  listens; Phaser handles it at once in its keydown handler, as a real one. */
    key(name) {
      const code = { F5: 116, F9: 120, Escape: 27 }[name];
      for (const type of ['keydown', 'keyup']) {
        const ev = new KeyboardEvent(type, { key: name, code: name, keyCode: code, which: code, bubbles: true, cancelable: true });
        if (ev.keyCode !== code) Object.defineProperty(ev, 'keyCode', { get: () => code });
        window.dispatchEvent(ev);
      }
    },
    stamp: () => window.__stamp?.(),
    /** Where to click a hotspot now: a point where the room's own hit test
     *  finds it, on screen if possible, clear of the characters, near its
     *  middle. Null if the hotspot isn't there. */
    spot(id) {
      const e = E(), rs = e.roomScene, c = rs.cameras.main;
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
    },
    /** Free floor on screen near a room point (no hotspot there), at least
     *  50 px clear of the characters with a hotspot if there is such a point
     *  (Grandma skates her loop: a plain click on her talks to her). */
    floorNear(x, y) {
      const e = E(), rs = e.roomScene, c = rs.cameras.main;
      const shown = (h) => !h.visible || h.visible(e.state);
      const others = rs.roomDef.hotspots
        .filter((h) => h.actor && shown(h))
        .map((h) => rs.actors.get(h.actor)?.sprite.getBounds())
        .filter(Boolean);
      let best = null, near = null;
      for (let dy = -90; dy <= 90; dy += 6) {
        for (let dx = -150; dx <= 150; dx += 10) {
          const p = { x: x + dx, y: y + dy };
          const sx = p.x - c.scrollX, sy = p.y - c.scrollY;
          if (sx < 20 || sx > 940 || sy < 20 || sy > 444) continue;
          if (!rs.walkArea.contains(p) || rs.hotspotAt(p)) continue;
          const d = Math.hypot(dx, dy);
          const clear = Math.min(80, ...others.map((b) => Math.max(b.x - p.x, p.x - b.right, b.y - p.y, p.y - b.bottom)));
          const q = { x: p.x, y: p.y, sx, sy, d };
          if (clear >= 50) {
            if (!best || d < best.d) best = q;
          } else if (!near || d < near.d) near = q;
        }
      }
      return best ?? near;
    },
    /** Click the room at `point()` once a click would act there, and make
     *  sure the room took it (`stamp`: note it as the suite's timed click). */
    async room(point, label, { stamp = false } = {}) {
      for (let k = 0; k < 4; k++) {
        await T.must(() => T.idle() && !E().choicesShowing && E().clickMayAct, `no moment to click (${label})`, { ms: 60000 });
        const p = point();
        if (!p) throw new Error(`nothing to click (${label}) in the ${E().state.currentRoom}`);
        if (p.onScreen === false) throw new Error(`not on screen (${label})`);
        const s0 = E().roomScene.interactionSeq;
        if (stamp) T.stamp();
        T.tap(p.sx, p.sy);
        if (await T.until(() => E().roomScene.interactionSeq !== s0, { ms: 1500 })) return p;
      }
      throw new Error(`the room never took the click (${label})`);
    },
    hotspot: (id, opts) => T.room(() => T.spot(id), id, opts),
    floor: (x, y, opts) => T.room(() => T.floorNear(x, y), `floor near ${x},${y}`, opts),
    /** Walk the player to a room point the picture may not show yet, as a
     *  player crosses a scrolling room: a click on the floor as far towards
     *  it as the picture shows, and another (taken while walking, as the
     *  engine does) each time the camera, following, shows 120 px more of
     *  the way; the last one near the point itself. */
    async walkFar(x, y) {
      const e = E(), rs = e.roomScene;
      const toward = () => {
        const c = rs.cameras.main;
        return Math.min(Math.max(x, c.scrollX + 40), c.scrollX + 920);
      };
      let goal = toward();
      await T.floor(goal, y);
      for (let n = 0; goal !== x; n++) {
        if (n > 300) throw new Error(`the walk towards ${x},${y} got stuck at ${Math.round(goal)}`);
        await T.wait(100);
        const want = toward();
        if (want !== x && Math.abs(want - goal) < 120) continue;
        const p = T.floorNear(want, y);
        if (!p || !(e.busy ? e.interruptible : !e.dialogMode) || !e.clickMayAct) continue;
        const s0 = rs.interactionSeq;
        T.tap(p.sx, p.sy);
        if (await T.until(() => rs.interactionSeq !== s0, { ms: 1000 })) goal = want;
      }
    },
    /** Pick a verb from the grid. */
    async verb(id) {
      for (let k = 0; k < 4; k++) {
        if (E().selectedVerb === id) return;
        await T.must(() => T.idle() && E().clickMayAct, `no moment to pick the verb ${id}`, { ms: 60000 });
        const b = E().uiScene.verbTexts.get(id).getBounds();
        T.tap(b.centerX, b.centerY);
        if (await T.until(() => E().selectedVerb === id, { ms: 1500 })) return;
      }
      throw new Error(`could not select the verb ${id}`);
    },
    /** Click an item's inventory slot (leafing through the pages). */
    async slot(id) {
      for (let k = 0; k < 8; k++) {
        const e = E(), ui = e.uiScene, n = ui.invSlots.length, i = e.state.inventory.indexOf(id);
        if (i < 0) throw new Error(`no ${id} in the inventory: ${e.state.inventory.join(',')}`);
        await T.must(() => E().clickMayAct, 'clickMayAct', { ms: 3000 });
        const onPage = Math.floor(i / n);
        if (onPage !== ui.invPage) {
          const b = (onPage > ui.invPage ? ui.invNext : ui.invPrev).getBounds();
          T.tap(b.centerX, b.centerY);
          await T.wait(250);
          continue;
        }
        const s = ui.invSlots[i % n];
        if (s.itemId !== id) {
          await T.wait(250);
          continue;
        }
        const b = s.bg.getBounds();
        T.tap(b.centerX, b.centerY);
        if (await T.until(() => e.pendingItem === id || e.busy || e.dialogMode || !e.state.inventory.includes(id), { ms: 1500 })) return;
      }
      throw new Error(`the slot of ${id} took no click`);
    },
    /** Pick a dialog choice by its text (leafing through the pages; `stamp`:
     *  note the click as the suite's timed click). */
    async pick(text, { stamp = false } = {}) {
      await T.must(() => E().choicesShowing, `no choices for "${text}"`, { ms: 30000 });
      const seen = new Set();
      for (let p = 0; p < 6; p++) {
        await T.must(() => E().clickMayAct, 'clickMayAct', { ms: 3000 });
        const list = E().uiScene.choiceContainer.list;
        const shown = list.filter((o) => o.type === 'Text' && o.visible && o.text.startsWith('● '));
        shown.forEach((o) => seen.add(o.text.slice(2)));
        const c = shown.find((o) => o.text === '● ' + text);
        if (c) {
          list.forEach((o) => (o.__picked = true));
          const b = c.getBounds();
          if (stamp) T.stamp();
          T.tap(b.centerX, b.centerY);
          if (await T.until(() => !E().choicesShowing || !E().uiScene.choiceContainer.list.some((o) => o.__picked && o.visible), { ms: 2500 })) return;
          continue;
        }
        const nav = list.find((o) => o.type === 'Text' && o.visible && o.style?.fontStyle === 'bold');
        if (!nav) break;
        const b = nav.getBounds();
        T.tap(b.centerX, b.centerY);
        await T.wait(200);
      }
      throw new Error(`no choice "${text}" in: ${[...seen].join(' | ')}`);
    },
    /** Wait until the game is up: the first room built, the recorder in. */
    async started(ms = 180000) {
      const w0 = performance.now();
      while (!(E()?.roomScene?.roomDef && window.__heard)) {
        if (performance.now() - w0 > ms) throw new Error('the game never started');
        await raf();
      }
    },
    /** The game state brings a scene of its own a moment after its room is
     *  up (a room ambient starts it): the evening attic's card and sting
     *  (chapter 2); the song, resumed on the roof after a load inside it
     *  (until its words are up). */
    selfStarting() {
      const e = E(), s = e.state, f = (k) => !!s.getFlag(k);
      if (s.currentRoom === 'attic' && f('peanutSmall') && !f('chapter2Done')) return true;
      return s.currentRoom === 'roof' && f('c3DadWatered') && !f('c3SongSung') && !e.choicesShowing;
    },
    /** A developer scene: one of the game's (by id), or one built here from
     *  dev.ts — `{ id, room, entry, flags, items }`, its flags a list of
     *  dev.ts constants by name and objects, its items a list or a dev.ts
     *  list by name (for states the game's scenes don't offer). */
    async scene(def) {
      if (typeof def === 'string') return E().devScenes.find((x) => x.id === def) ?? null;
      const dev = await import('/src/english/dev.ts');
      const flags = Object.assign({}, ...def.flags.map((p) => (typeof p === 'string' ? dev[p] : p)));
      const items = typeof def.items === 'string' ? dev[def.items] : def.items ?? [];
      return dev.devScene(def.id, def.id, def.room, def.entry, flags, items);
    },
    /** Jump to a developer scene (its party replaces the inventory with
     *  exactly the scene's items), then let what it starts play out, lines skipped,
     *  until nothing runs: the frame a turn its room gives on entry opens
     *  (or the song's words are up). */
    async jump(def) {
      const e = E();
      const sc = await T.scene(def);
      const id = sc?.id ?? def;
      if (!sc) throw new Error(`no developer scene ${id}`);
      await T.must(() => T.settled(), `the jump to ${id}: the scene before never ended`, { ms: 90000, skip: true });
      if (!(await e.devJump(sc))) throw new Error(`the jump to ${id} was refused`);
      await T.must(() => e.roomScene?.roomDef?.id === sc.room && e.state.currentRoom === sc.room, `the jump to ${id} never arrived`, { ms: 15000 });
      await T.must(() => T.settled(true) && !T.selfStarting(), `the scene of ${id} never ended`, { ms: 120000, skip: true });
      return sc;
    },
    /** Esc through what runs now: Esc each time a scene shows (a cutscene,
     *  not a walk the player may still cancel, not a dialog — the engine
     *  refuses those), a dialog's lines skipped, until nothing has run for
     *  1.5 s of game time or a dialog offers its choices. Returns how many
     *  times Esc was pressed. */
    async escThrough(ms = 120000) {
      let n = 0, since = null;
      const t0 = T.now();
      for (;;) {
        const e = E();
        if (e.choicesShowing) return n;
        if (e.busy && !e.interruptible && !e.dialogMode && !e.skipping && !e.menuOpen) {
          T.key('Escape');
          n++;
          since = null;
        } else if (e.dialogMode) {
          T.skip();
          since = null;
        } else if (!e.busy) {
          if (since === null) since = T.now();
          else if (T.now() - since > 1500) return n;
        } else since = null;
        if (T.now() - t0 > ms) throw new Error('Esc: the scene never ended');
        await raf();
      }
    },
    /** Whether the player's turn `key` is open (c2.ts turnOpen). */
    async turnOpen(key) {
      const c2 = await import('/src/english/c2.ts');
      return c2.turnOpen(E().makeContext(), key);
    },
    /** Skip lines until `line` has been said since `since`, then until
     *  nothing runs (a click would act): the frame the turn handed over at
     *  the end of that scene opens. Returns how many lines and notes there
     *  are then (marks for what comes after). */
    async turnAfter(line, since = 0) {
      await T.must(() => T.said(line, since), `"${line}" was never said`, { ms: 120000, skip: true });
      await T.must(() => T.settled(), `the scene after "${line}" never ended`, { ms: 120000, skip: true });
      return { heard: T.heard().length, rec: window.__rec.length };
    },
    /** Quick save (F5) and quick load (F9) as the player does it, here and
     *  now: throws unless both took effect — F5 wrote the quick slot anew
     *  (its time changed), F9 put a new game state in place and rebuilt the
     *  room (a new player actor). */
    async saveLoad() {
      const e = E();
      const when = () => e.listSaves()[0]?.when ?? null;
      const when0 = when();
      if (!e.canSaveOrLoadNow) throw new Error('F5: a scene runs (the turn was over)');
      T.key('F5');
      await T.must(() => when() !== when0, 'F5 saved nothing (the quick slot is unchanged)', { ms: 3000 });
      await T.wait(600);
      if (!e.canSaveOrLoadNow) throw new Error('F9: a scene runs (the turn was over)');
      const pre = { state: e.state, player: e.roomScene.actors.get(e.state.activeChar) };
      T.key('F9');
      await T.must(() => {
        const player = e.roomScene.actors.get(e.state.activeChar);
        return e.state !== pre.state && !!player && player !== pre.player;
      }, 'F9 loaded nothing (the game state and the room are the old ones)', { ms: 15000 });
    },
    /** Open (true) or close (false) the options menu with the gear. */
    async menu(open) {
      const b = E().uiScene.optionsButton.getBounds();
      T.tap(b.centerX, b.centerY);
      await T.must(() => E().menuOpen === open, `the options menu did not ${open ? 'open' : 'close'}`, { ms: 3000 });
    },
    /** Flags (each true or false) and line counts since `since`, now. */
    snap(flags = [], lines = [], since = 0) {
      const e = E();
      return {
        flags: Object.fromEntries(flags.map((k) => [k, !!e.state.getFlag(k)])),
        said: Object.fromEntries(lines.map((l) => [l, T.count(l, since)])),
        busy: e.busy, room: e.state.currentRoom, choices: e.choicesShowing, sel: `${e.selectedVerb ?? ''}|${e.pendingItem ?? ''}`,
      };
    },
  };
  window.__t = T;
}

/** The stretches without a click (spec §6.27, §9.8.7), at the normal text
 *  speed and the English game's reading pace, German help off: each from the
 *  player's click (or the start of a scene that comes after a player's turn)
 *  to the next moment the player can click — control, a turn or a dialog's
 *  choices. Warn above 45 s (the spec's target), fail above 60 s. Each with
 *  the spec's total (its lines at the spec's 2.4 s / 0.165 s per character;
 *  the game's lines take about 1.2 times that) and the suite's own baseline:
 *  the time it measured last (a full run on c3-int with the review's minor
 *  fixes in), which `measure` holds each scene to within ±15 %. A scene
 *  changed on purpose gets its new time here. */
const SPEC_TARGET = 45;
const SPEC_LIMIT = 60;
/** §9.8.7: a scene's time against what it is expected to take — the
 *  suite's own measured baseline (TIMING's second number), else the spec's
 *  total × 1.225 (a line stays up 1.225 × the spec's time at the default
 *  speed): a warning outside ±15 %, a failure when it is more than 30 % and
 *  at least 5 s shorter (beats lost: an early return, a line not said). */
const BAND = 0.15;
const LOST = { part: 0.3, s: 5 };
const expectedOf = (name) => {
  const [spec, before] = TIMING[name] ?? [null, null];
  return before ?? (spec == null ? null : spec * 1.225);
};
const TIMING = {
  '6.1 the seam and the opening (the hatch to the turn)': [42.7, 44.4],
  '6.2 the cuckoo wakes (after the turn)': [22.3, 29.1],
  '6.3 the card': [38.3, 42.7],
  "6.4a Dad's box": [21.1, 14.5],
  '6.4b the photo unfolds': [38.5, 43.7],
  'TURBO HAIR (step 2b)': [null, 6.8],
  'the leaf, first push (step 3)': [null, 17.9],
  '6.5 the tickle': [25.3, 28.2],
  'the hatch to the bedroom (first entry)': [null, 23.5],
  '6.6a kitchen arrival (the bedroom door to the turn)': [42.1, 39.6],
  '6.6b Wanda (after the turn)': [33.6, 41.6],
  '6.7 AAAAH! COLD!': [41.1, 42.6],
  '6.8 RRRIP': [35.0, 43.5],
  '6.9a Grandma knits (to the turn)': [36.3, 40.2],
  '6.9b THE VIKING (after the turn)': [43.7, 43.4],
  '6.10 the flask (the front door)': [38.2, 40.9],
  '6.11 market arrival (the front door again)': [20.5, 26.9],
  '6.12a Mr Bellows whispers (Talk to the choices)': [16.9, 20.0],
  "What's wrong, Mr Bellows?": [null, 30.8],
  '6.12b the photo for Mr Bellows': [30.4, 37.9],
  '6.12d TURBO HAIR for Mr Bellows': [19.9, 22.1],
  '6.12e one drop': [28.2, 33.8],
  '6.12c HELLO, LONDON!!! (the last to join: to the turn)': [34.4, 41.6],
  '6.13 canal arrival': [22.7, 31.0],
  '6.14b wrong rule: PLEASE STOP!': [29.3, 22.4],
  '6.14c wrong rule: PLEASE RUN!': [24.8, 16.6],
  "6.14d wrong rule: DON'T SING!": [25.9, 24.1],
  '6.14a rule number seven': [34.1, 37.6],
  'the toy elephant (a knock)': [null, 10.2],
  '6.15a an elephant in your hair? (Talk to the choice)': [24.7, 25.8],
  '6.15b the photo (to the choice)': [43.2, 42.0],
  'the plant sings "la la la" too (to the choices)': [null, 15.4],
  'a wrong argument (back to the choices)': [null, 9.7],
  '6.15c the right argument (to the turn)': [32.1, 39.4],
  '6.16 the elephant drum (after the turn)': [31.2, 32.0],
  '6.17 to the roof (after the turn)': [43.5, 26.8],
  'the stuck rest (after the turn)': [null, 27.1],
  '6.18 SPLOOOP (to the turn)': [42.0, 43.2],
  '6.19 stage fright (after the turn)': [42.7, 37.2],
  'the shy rest (after the turn)': [null, 16.2],
  '6.20 At LAST! (to the first word)': [36.1, 43.1],
  '6.21d a wrong word: SOCKS (back to the words)': [32.7, 35.6],
  '6.21a the right word: SONG': [24.8, 34.7],
  'the right word: FUN': [null, 24.9],
  '6.21b the right word: MICE': [23.7, 33.6],
  '6.21c the last word: BED (to the turn)': [9.0, 15.2],
  '6.22 ACHOO (after the turn)': [44.4, 35.0],
  'the again rest (after the turn)': [null, 20.0],
  '6.23 TOOOOOOOOT (to the turn)': [43.3, 36.4],
  '6.24 tag a (after the turn)': [39.8, 36.3],
  'the ten rest (after the turn)': [null, 24.2],
  '6.25 tag b (after the turn)': [44.4, 32.6],
  'the rain rest (after the turn)': [null, 19.7],
};
const timings = [];

// ---- a tab and its helpers (as in verify-english.mjs) ---------------------------------------

async function newDriver(name) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  await page.addInitScript(pageLib);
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
  const ev = (fn, arg) => evaluateSafe(page, fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const until = async (fn, ms = 10000, every = 150) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(every)) if (await fn()) return true;
    return !!(await fn());
  };
  const gatherMisses = async () => {
    for (const m of (await ev(() => [...(window.__engine?.glossMisses ?? [])]).catch(() => [])) ?? []) misses.add(m);
  };
  /** The lines of the pages this tab has left and of the page it shows
   *  (pageLib's recorder): each with its speaker, where the speaker and Kit
   *  stood and what the camera showed, a moment after it came up. */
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

  /** Wait until the page's recorder (pageLib) is in: it notes every line
   *  and the scene clock from the frame the room scene comes up. */
  const listen = () => page.waitForFunction(() => !!window.__heard, null, { polling: 'raf', timeout: 30000 });
  /** Run `fn(arg)` in the page, with `window.__t` (pageLib): the timed steps
   *  of a check, in the frames the game reaches them. */
  const inPage = (fn, arg) => evaluateSafe(page, fn, arg);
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
  /** The page's notes, read after the game's next frame: the recorder notes
   *  the busy count, the room and the watched flags once a frame, so what a
   *  read before (a settle that saw the scene end) has just seen may not be
   *  noted yet — the frame is long on a busy machine. (Two animation frames:
   *  the game's own frame comes in one of them, after this call.) */
  const rec = () => ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.__rec ?? [])))));
  const recMark = async () => (await rec()).length;
  /** What the clock notes from index `from` to `to` (included) say, read
   *  after the fact: whether a line was said in them, a watched flag (see
   *  the recorder's WATCH) and the room at their end. */
  const between = async (from, to) => {
    const all = await rec();
    const upTo = all.slice(0, to + 1), evs = upTo.slice(from);
    const last = (pred, get, none) => upTo.filter(pred).map(get).pop() ?? none;
    return {
      said: (line) => evs.some(isText(line)),
      flag: (f) => last((x) => x.k === 'flag' && x.f === f, (x) => x.v, false),
      room: () => last((x) => x.k === 'room', (x) => x.room, null),
    };
  };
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
   *  continue, a click off the game picker is NEW GAME, or the `?dev` scene).
   *  `plan(arg)`: a check's timed steps, run in the page (see pageLib) from
   *  before the start click on — it begins with `await window.__t.started()`
   *  — so they see the game from its first frame; its result is returned. */
  const start = async (url, plan, arg) => {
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
      const planned = plan ? inPage(plan, arg).then((v) => ({ v }), (err) => ({ err })) : null;
      for (let i = 0; i < 8 && !(await roomUp()); i++) {
        await click(480, 300);
        await until(roomUp, 5000);
      }
      if (await roomUp()) {
        await listen();
        if (!planned) return;
        const r = await planned;
        if (r.err) throw r.err;
        return r.v;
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
  /** Where to click a hotspot now (pageLib `spot`), null if it isn't there. */
  const spot = (id) => ev((id) => window.__t.spot(id), id);
  /** Free floor on screen near a room point (pageLib `floorNear`). */
  const floorNear = (x, y) => ev(({ x, y }) => window.__t.floorNear(x, y), { x, y });
  /** Click the room and make sure it acted on the click: `target` a hotspot
   *  (`{ id }`) or free floor near a room point (`{ floor: [x, y] }`). The
   *  point is found and clicked in the page in one go (pageLib `room`): a
   *  point found in one round trip to the page and clicked in a later one can
   *  have Grandma, skating her loop, on it by then — with every tab busy a
   *  round trip takes seconds — and a plain click on her talks to her.
   *  `timed`: don't wait for (and skip the lines of) what it started. */
  const clickRoom = async (target, label, before = async () => {}, { timed = false } = {}) => {
    await settle();
    if (await ev(() => window.__engine.choicesShowing)) throw new Error(`a dialog waits for a choice (${label})`);
    await before();
    await camSettle();
    await inPage(
      async ({ target, label, timed }) => {
        const T = window.__t;
        const point = target.id ? () => T.spot(target.id) : () => T.floorNear(target.floor[0], target.floor[1]);
        // An actor on the move (Grandma on her skates) can pass behind
        // another one for a moment: wait for her as a player would.
        if (target.id) await T.until(() => !!T.spot(target.id)?.onScreen, { ms: 5000 });
        await T.room(point, label, { stamp: timed });
      },
      { target, label, timed }
    );
    if (timed) return;
    await wait(60);
    await settle();
  };
  const walkTo = (x, y, label = `walk to ${x},${y}`) => clickRoom({ floor: [x, y] }, label);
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
    // Whether the hotspot is on screen is read once the camera has caught up
    // with the last walk: with every tab busy it can still be gliding after
    // settle(), show the hotspot for now and scroll it away before the click.
    await settle();
    await camSettle();
    // An actor on the move (Grandma on her skates) can pass behind another
    // one for a moment: wait for her as a player would.
    let p0 = await spot(id);
    for (let k = 0; !p0 && k < 40; k++) {
      await wait(250);
      p0 = await spot(id);
    }
    if (!p0) throw new Error(`no hotspot "${id}" in the ${await room()} now (${label})`);
    if (!p0.onScreen) await bringOnScreen(p0.x);
    await clickRoom({ id }, label, before, opts);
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
   *  skipped, until both are there. Returns the stretch (null if it never
   *  ended) with where it starts and ends in the notes (`start`, `end`): a
   *  check of what held when it ended reads the notes up to `end`
   *  (`between`), and a stretch that follows it is looked for from there. */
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
          if (evs[k].k === 'choices' && evs[k].v) {
            j = k;
            continue;
          }
          if (evs[k].k !== 'idle') continue;
          const b = evs.findIndex((x, n) => n > k && x.k === 'busy');
          if (b >= 0 ? evs[b].t - evs[k].t >= 1000 : now - evs[k].t >= 1000) j = k;
        }
        if (j >= 0) span = { game: (evs[j].t - evs[i].t) / 1000, wall: (evs[j].w - evs[i].w) / 1000, start: since + i, end: since + j };
        return !!span;
      },
      ms,
      250
    );
    const [spec, before] = TIMING[name] ?? [null, null];
    const exp = expectedOf(name);
    const off = !!span && exp != null && Math.abs(span.game / exp - 1) > BAND;
    const lost = !!span && exp != null && span.game < exp * (1 - LOST.part) && exp - span.game >= LOST.s;
    timings.push({ name, game: span?.game, wall: span?.wall, exp, off });
    const warn = (!!span && span.game > SPEC_TARGET ? ` WARN: over the ${SPEC_TARGET} s target` : '') + (off ? ` WARN: ${Math.round((span.game / exp) * 100)} % of the expected ${exp.toFixed(1)} s` : '');
    ok(`timing: ${name} under ${SPEC_LIMIT} s`, !!span && span.game < SPEC_LIMIT, span ? `(${span.game.toFixed(1)} s on the game clock, ${span.wall.toFixed(1)} s by the stopwatch; spec ${spec ?? '–'} s, baseline ${before ?? '–'} s)${warn}` : '(never ended)');
    if (lost) ok(`timing: ${name} not ${Math.round(LOST.part * 100)} % shorter than expected (beats lost?)`, false, `(${span.game.toFixed(1)} s, expected ${exp.toFixed(1)} s)`);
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
  /** Jump to a developer scene (pageLib `jump`: with an empty inventory,
   *  in the frame nothing runs; then what it starts plays out, lines
   *  skipped) and return it. */
  const jump = (id) => inPage((id) => window.__t.jump(id), id);
  const shot = (n) => page.screenshot({ path: `${SHOT}/chapter3-${name}-${n}.png` }).catch(() => {});
  const close = async () => {
    await gatherMisses();
    // Every line's speaker in the picture (spec §6.0, §9.8.8): the actor
    // holding the line stands inside the camera's view while the line is up
    // (voices too). A line skipped before the picture was read is left out.
    const lines = await speakerLines();
    const off = lines.filter((l) => l.who && l.alive && l.roomNow === l.room && (l.x < 0 || l.x > l.view));
    const show = (ls) => ls.slice(0, 6).map((l) => `${l.room}, ${l.who}: "${l.text.slice(0, 40)}" at screen x ${l.x}${l.pan ? ' (camera panned)' : ''}${l.inScene ? '' : ' (no scene)'}`).join(' | ');
    ok(`every speaker is in the picture for their lines (${lines.filter((l) => l.who && l.alive).length} lines)`, off.length === 0, show(off));
    ok('no page errors', errors.length === 0, errors.slice(0, 6).join(' | '));
    await page.close();
  };

  return {
    name, page, errors, ok, settle, settleAll, ev, inPage, wait, until, flag, inv, has, room, click, start, listen, heard, mark, said, count, glossedAs,
    glossedLines, lastLines, rec, recMark, between, clock, gameWait, untilGame, spot, floorNear, clickRoom, walkTo, selectVerb, takeInHand, doVerb, useOn, giveTo, useItem, combine, choiceList, allChoices, pick,
    choicesShowing, choicesGlossed, deButton, skipUntilLine, waitIdle, measure, missingTextures, kitPose, jump, shot, close, gatherMisses, speakerLines,
  };
}

/** Run `body` with a new tab; anything it throws is one FAIL, with where it was. */
async function job(name, body) {
  const d = await newDriver(name);
  Object.assign(d, c3Tools(d));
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


const CH3_CARD = 'JUST ADD WATER!\nChapter 3: A Very Loud Problem';
const NUDGE = 'Bedtime, Kit. The hatch!';
const HEY_DOOR = 'Hey! My door!';
const CUCKOO_LATE = "CUCKOO! Seven o'clock! You're LATE!";
const TO_BE_CONTINUED = 'TO BE CONTINUED…';
const PLANT_SINGS = 'The plant sings "la la la" too! All day!';
const RIGHT_ARGUMENT = 'The plant needs your words!';
const DRUM_KNOWN = "A drum? I know where there's one!";
const LISTEN = 'Listen to the end of the line!';
const SCORE = { three: '… Three out of ten, Mr Plum!', two: '… Two out of ten, Mr Plum!', zero: '… ZERO out of ten, Mr Plum!' };
/** The turn's length (c2.ts), read from the source. */
const TURN_MS = Number(/export const TURN_MS = (\d+);/.exec(readFileSync(join(SRC, 'c2.ts'), 'utf8'))?.[1]);

/** Chapter 3's eight items, each held exactly while its flags say so (spec
 *  §3, written out here; the game mends the inventory to it on entry). */
const C3_ITEM_IDS = ['goldtrousers', 'bandphoto', 'rippedtrousers', 'turbohair', 'wateringcan', 'soap', 'flask', 'chalk'];
const heldModel = (f) =>
  C3_ITEM_IDS.filter(
    (id) =>
      ({
        goldtrousers: f.c3BoxOpened && !f.c3TrousersRipped,
        bandphoto: f.c3BoxOpened,
        rippedtrousers: f.c3TrousersRipped && !f.c3TrousersWoolly,
        turbohair: f.c3HairTaken && !f.c3CapsuleOn,
        wateringcan: f.c3CanTaken && !f.c3DadWatered,
        soap: f.c3DadOut && !f.c3BellowsOut,
        flask: f.c3FlaskTaken && !f.c3BellowsVoice,
        chalk: f.c3ChalkTaken && !f.c3TwiggStopped,
      })[id]
  );
const C3_FLAGS = [
  'c3Started', 'c3CardRead', 'c3BoxOpened', 'dadBoxSeen', 'c3BandKnown', 'c3HairTaken', 'c3Ticklish', 'c3HatchFree', 'c3CanTaken', 'c3WandaHere', 'c3BoilerSeen', 'c3DadOut',
  'c3TrousersRipped', 'c3TrousersWoolly', 'c3DadReady', 'c3FlaskTaken', 'c3BellowsWhisper', 'c3BellowsPhoto', 'c3BellowsVoice', 'c3CapsuleOn', 'c3BellowsHair', 'c3TwiggSeen',
  'c3ChalkTaken', 'c3TwiggStopped', 'c3TwiggPhoto', 'c3TwiggWords', 'c3DrumKnown', 'c3TwiggJoined', 'c3RoofArrived', 'c3BellowsOut', 'c3StageFright', 'c3DadWatered', 'c3Verse',
  'c3SongSung', 'c3HighNoteFailed', 'c3PlantAsleep', 'c3Tagged', 'chapter3Done',
  ...['c3Cuckoo', 'c3Bedroom', 'c3Kitchen', 'c3Market', 'c3Canal', 'c3Bubbles', 'c3TwiggMouse', 'c3Stuck', 'c3Shy', 'c3Again', 'c3Ten', 'c3Rain'].map((k) => `once:${k}`),
];

// ---- "What now?" (spec §4.4), written out from the spec ---------------------------------------
// The rows in their order: id, room, when (unmet), the normal line. Row 9
// as corrected at the integration (any later Bellows step counts, §4.4).
const ROWS = [
  ['1', 'attic', (f) => !f.c3CardRead, "Grandpa's capsules have got cards. Read the card!"],
  ['2', 'attic', (f) => !f.c3BoxOpened, "Dad's old band… Is there a photo in the attic?"],
  ['3', 'attic', (f) => !f.c3BandKnown, 'Look at the photo. The WHOLE photo!'],
  ['4', 'attic', (f) => !f.c3HairTaken, "Mr Bellows with hair… Grandpa's capsules can do that!"],
  ['5a', 'attic', (f) => !f.c3Ticklish && !f.c3HatchFree, 'That leaf is on your hatch. Push it, Kit!'],
  ['5b', 'attic', (f) => !f.c3HatchFree, "The leaf giggles. It's ticklish! Who can tickle it?"],
  ['6', 'kitchen', (f) => !f.c3DadOut, 'Your dad is ALWAYS in the shower. How do you get him out?'],
  ['7', 'kitchen', (f) => !f.c3TrousersRipped, '"A Viking needs his gold trousers!" Where are they?'],
  ['8', 'kitchen', (f) => !f.c3TrousersWoolly, 'A big hole! Who can fix trousers?'],
  ['8b', 'kitchen', (f) => !f.c3DadReady, 'Your dad has got his trousers. Is he ready?'],
  ['9', 'market', (f) => !f.c3BellowsWhisper && !f.c3BellowsPhoto && !f.c3BellowsVoice, 'Mr Bellows plays the guitar. Talk to him!'],
  ['10', 'market', (f) => !f.c3BellowsVoice, "He's got no voice. What's good for a voice?"],
  ['11', 'market', (f) => !f.c3BellowsPhoto, 'Show him the band photo!'],
  ['12', 'market', (f) => !f.c3CapsuleOn, "Mr Bellows wants his hair back. Grandpa's capsules!"],
  ['13', 'market', (f) => !f.c3BellowsHair, 'TURBO HAIR needs water. ONE drop!'],
  ['14', 'canal', (f) => !f.c3TwiggSeen, null],
  ['15', 'market', (f) => !f.c3ChalkTaken && f.c3TwiggSeen, 'Chalk for the blackboard! Ask Mr Bellows!'],
  ['15b', 'canal', (f) => !f.c3ChalkTaken, 'She follows rules. ALWAYS. Write one! On the blackboard!'],
  ['16', 'canal', (f) => !f.c3TwiggStopped, 'Write a rule. She MUST stop!'],
  ['17', 'canal', (f) => !f.c3TwiggPhoto, 'Show her the band photo!'],
  ['18', 'canal', (f) => !f.c3TwiggWords, "They're HER words. Who needs her words?"],
  ['19', 'canal', (f) => !f.c3TwiggJoined, 'A drummer needs a drum. Something big and empty?'],
  ['20', 'roof', (f) => !f.c3BellowsOut, "He's stuck. Something slippery?"],
  ['21', 'roof', (f) => !f.c3DadWatered, 'Your dad only sings in the shower. A shower… on the roof?'],
  ['21b', 'roof', (f) => !f.c3HighNoteFailed, 'Now the high note! Dad can do it!'],
  ['22', 'roof', (f) => !f.c3PlantAsleep, 'A BIG, LOUD end! Who can toot? And what is big and EMPTY?'],
];
const GO = {
  attic: 'The capsule tin! Back to the attic!',
  kitchen: 'Your dad! Back to your house, Kit!',
  market: "Mr Bellows! Let's go to the market!",
  canal: "Somebody is running at the canal. In green! Let's go!",
  roof: 'The band is ready! Everybody to the roof!',
};
/** The kitchen's go line inside the house (bedroom, attic): Kit is at home
 *  already (the foundation's decision; §4.4 has one line). */
const GO_KITCHEN_DOWN = 'Your dad! Down to the kitchen, Kit!';
const HOORAY = 'Hooray! The plant is asleep!';
/** Once the rain has come (chapter 4 waits behind the window): the way in. */
const RAIN_IN = "It's raining! Go in, Kit! The round window!";
/** §4.4's two-pass search: the first unmet row of this room, else the go
 *  line of the first unmet row, else Hooray — in the rain, the way in. */
const modelHint = (f, here) => {
  for (const [, room, when, normal] of ROWS) if (room === here && normal && when(f)) return normal;
  for (const [, room, when] of ROWS) {
    if (when(f)) return room === 'kitchen' && (here === 'bedroom' || here === 'attic') ? GO_KITCHEN_DOWN : GO[room];
  }
  return f.chapter3Done && f['once:c3Rain'] ? RAIN_IN : HOORAY;
};
const bandComplete = (f) => f.c3DadReady && f.c3BellowsVoice && f.c3BellowsHair && f.c3TwiggJoined;

/** Every state the chapter can reach (spec §4.1's dependencies, written out):
 *  each step with what it needs; the roof's beats one after the other. */
function reachableStates() {
  const atticDone = (f) => f.c3CardRead && f.c3BoxOpened && f.c3BandKnown && f.c3HairTaken && f.c3HatchFree;
  const out = (f) => f.c3FlaskTaken; // the market and the canal: through the front door
  const steps = [
    [{ c3CardRead: true }, (f) => !f.c3CanTaken],
    [{ c3BoxOpened: true, dadBoxSeen: true }, (f) => !f.c3CanTaken],
    [{ c3BandKnown: true }, (f) => f.c3BoxOpened && !f.c3CanTaken],
    [{ c3HairTaken: true }, (f) => f.c3BandKnown && !f.c3CanTaken],
    [{ c3Ticklish: true }, (f) => !f.c3HatchFree],
    [{ c3HatchFree: true }, (f) => !f.c3CanTaken],
    [{ c3CanTaken: true }, atticDone],
    [{ c3WandaHere: true }, (f) => f.c3CanTaken],
    [{ c3BoilerSeen: true }, (f) => f.c3WandaHere],
    [{ c3DadOut: true }, (f) => f.c3BoilerSeen],
    [{ c3TrousersRipped: true }, (f) => f.c3DadOut],
    [{ c3TrousersWoolly: true }, (f) => f.c3TrousersRipped],
    [{ c3DadReady: true }, (f) => f.c3TrousersWoolly],
    [{ c3FlaskTaken: true }, (f) => f.c3WandaHere],
    [{ c3BellowsWhisper: true }, out],
    [{ c3BellowsPhoto: true }, out],
    [{ c3BellowsVoice: true }, out],
    [{ c3CapsuleOn: true }, (f) => f.c3BellowsPhoto],
    [{ c3BellowsHair: true }, (f) => f.c3CapsuleOn],
    [{ c3TwiggSeen: true }, out],
    [{ c3DrumKnown: true }, (f) => f.c3TwiggSeen],
    [{ c3ChalkTaken: true }, (f) => f.c3TwiggSeen],
    [{ c3TwiggStopped: true }, (f) => f.c3ChalkTaken],
    [{ c3TwiggPhoto: true }, (f) => f.c3TwiggStopped],
    [{ c3TwiggWords: true }, (f) => f.c3TwiggPhoto],
    [{ c3TwiggJoined: true, c3DrumKnown: true }, (f) => f.c3TwiggWords],
    [{ c3RoofArrived: true }, bandComplete],
    [{ c3BellowsOut: true }, (f) => f.c3RoofArrived],
    [{ c3StageFright: true }, (f) => f.c3BellowsOut],
    [{ c3DadWatered: true }, (f) => f.c3StageFright],
    ...[1, 2, 3, 4].map((v) => [{ c3Verse: v, ...(v === 4 ? { c3SongSung: true } : {}) }, (f) => f.c3DadWatered && f.c3Verse === v - 1]),
    [{ c3HighNoteFailed: true }, (f) => f.c3SongSung],
    [{ c3PlantAsleep: true }, (f) => f.c3HighNoteFailed],
    [{ c3Tagged: true }, (f) => f.c3PlantAsleep],
    [{ chapter3Done: true }, (f) => f.c3Tagged],
    [{ 'once:c3Rain': true }, (f) => f.chapter3Done],
  ];
  const start = { c3Started: true, c3Verse: 0, 'once:c3Rain': false };
  const key = (f) => JSON.stringify(Object.keys(f).sort().map((k) => [k, f[k]]));
  const seen = new Map([[key(start), start]]);
  const queue = [start];
  while (queue.length) {
    const f = queue.shift();
    for (const [set, needs] of steps) {
      if (!needs(f) || Object.entries(set).every(([k, v]) => f[k] === v)) continue;
      const g = { ...f, ...set };
      const k = key(g);
      if (!seen.has(k)) {
        seen.set(k, g);
        queue.push(g);
      }
    }
  }
  return [...seen.values()];
}

// ---- helpers over a tab -------------------------------------------------------------------------

/** The chapter's helpers on a driver: its state, a step's check, an item's
 *  Look in the inventory, the in-page Esc through a scene. */
function c3Tools(d) {
  const { ok, ev, page } = d;
  const state = () =>
    ev((keys) => {
      const e = window.__engine;
      return { flags: Object.fromEntries(keys.map((k) => [k, k === 'c3Verse' ? e.state.getFlag(k) ?? 0 : !!e.state.getFlag(k)])), inv: [...e.state.inventory], room: e.state.currentRoom };
    }, C3_FLAGS);
  /** A step of a playthrough: the flags in `want` hold, and the inventory
   *  holds exactly the chapter's items the flags call for (with Peanut and
   *  the phone). */
  const expect = async (label, want, extra = {}) => {
    const st = await state();
    const bad = Object.entries(want).filter(([k, v]) => st.flags[k] !== v).map(([k, v]) => `${k}=${st.flags[k]} (want ${v})`);
    const held = st.inv.filter((i) => C3_ITEM_IDS.includes(i)).sort();
    const model = heldModel(st.flags).sort();
    const items = held.join() === model.join() && st.inv.includes('peanut') && st.inv.includes('phone');
    const room = !extra.room || st.room === extra.room;
    ok(label, !bad.length && items && room, bad.length || !items || !room ? `${bad.join(' ')} items ${st.inv.join(',')} (want ${model.join(',')}) room ${st.room}; last lines: ${await d.lastLines()}` : '');
    return st;
  };
  /** Look at an inventory item (verb, then its slot); `timed`: stamp the click. */
  const lookItem = async (id, { timed = false } = {}) => {
    await d.settle();
    await d.selectVerb('lookat');
    const p = await ev((id) => {
      const e = window.__engine, ui = e.uiScene, n = ui.invSlots.length, i = e.state.inventory.indexOf(id);
      if (i < 0 || Math.floor(i / n) !== ui.invPage) return null;
      const b = ui.invSlots[i % n].bg.getBounds();
      return { x: b.centerX, y: b.centerY };
    }, id);
    if (!p) throw new Error(`no slot shows ${id}`);
    await untilClickMayAct(page);
    if (timed) await ev(() => window.__stamp?.());
    await d.click(p.x, p.y);
    if (!(await d.until(() => ev(() => window.__engine.busy), 4000, 100))) throw new Error(`Look at ${id} did nothing`);
    if (!timed) await d.settle();
  };
  /** Esc through what runs now (in the page: Esc each time a scene shows,
   *  dialog lines skipped) until nothing has run for 1.5 s or a dialog
   *  offers choices; returns how many times Esc was pressed. */
  const esc = (ms = 120000) => d.inPage((ms) => window.__t.escThrough(ms), ms);
  /** Whether the turn `key` is open now (c2.ts turnOpen). */
  const turnOpen = (key) => d.inPage((key) => window.__t.turnOpen(key), key);
  /** Wait (lines skipped) until `flag` is set, at most `ms` of game time. */
  const flagSoon = async (flag, ms = 30000) => {
    const okay = await d.untilGame(() => d.flag(flag), ms, { skip: true });
    await d.settleAll();
    return okay;
  };
  return { state, expect, lookItem, esc, turnOpen, flagSoon };
}

/** A scene not in the game's list, built in the page from dev.ts (its
 *  constants by name, or flags given) — for states the dev scenes don't
 *  offer, chiefly with the once keys switched back on. */
const adhoc = (id, room, entry, flags, items) => ({ id, room, entry, flags, items });

// ---- the long scenes, at their real speed (§9.8.7, §9.8.8, §9.8.11) --------------------------
// German help off, the normal text speed (a new profile), nothing skipped
// while a stretch is timed. A scene that comes after the player's turn
// starts by itself, TURN_MS after control came back.

/** The seam and the attic: 6.1, the turn, 6.2, 6.3, 6.4a, 6.4b, the TURBO
 *  HAIR, the first push, 6.5, and down the hatch to the bedroom. */
async function timingAttic(d) {
  const { ok, between, measure } = d;
  await d.start(withGame('english', { dev: 'c2-end' }));
  await d.settleAll();
  ok('timing tab: normal text speed, German help off, easy mode off', await d.ev(() => window.__engine.textSpeed === 0.35 && !window.__engine.glossOn && !window.__engine.easyMode && !window.__engine.holdLines));
  let m = await d.recMark();
  await d.doVerb('use', 'hatch', { timed: true });
  let s = await measure('6.1 the seam and the opening (the hatch to the turn)', m, CLICK, CONTROL);
  let n = s && (await between(m, s.end));
  ok('… the seam: the card, then c3Started, the opening up to "Hey! My door!", then a turn — the cuckoo still to come', !!s && n.said(CH3_CARD) && n.flag('c3Started') && n.said(HEY_DOOR) && !n.said(CUCKOO_LATE));
  s = await measure('6.2 the cuckoo wakes (after the turn)', s?.end ?? m, is('scene'), CONTROL);
  n = s && (await between(m, s.end));
  ok('… then the cuckoo wakes by itself (no click in the turn)', !!s && n.said(CUCKOO_LATE) && n.flag('once:c3Cuckoo'));
  // The morning attic (§9.8.1): no evening, no drips, the leaf on the hatch.
  const look = await d.ev(() => {
    const rs = window.__engine.roomScene;
    const shown = (id) => {
      try {
        const o = rs.layerObj(id);
        return o.visible && o.alpha > 0;
      } catch {
        return false;
      }
    };
    return { evening: shown('evening'), blackout: shown('blackout'), leaf: shown('leaf'), sprout: shown('sprout'), wanda: rs.actors.has('wanda') && (() => { const w = rs.actors.get('wanda'), v = rs.cameras.main.worldView; return w.x > v.x && w.x < v.right; })() };
  });
  ok('… the morning attic: no evening layer, no blackout, the leaf on the hatch, the chapter-2 sprout gone, no Wanda', !look.evening && !look.blackout && look.leaf && !look.sprout && !look.wanda, JSON.stringify(look));
  // The drip comes every 2.5–3.5 s in chapter 2; the bucket holds the plant now.
  const drop = await d.ev(async () => {
    const o = window.__engine.roomScene.layerObj('drop');
    let most = 0;
    for (const end = performance.now() + 4500; performance.now() < end; await new Promise((r) => setTimeout(r, 50))) most = Math.max(most, o.visible ? o.alpha : 0);
    return most;
  });
  ok('… and no drips (4.5 s watched)', drop === 0, `(the drop's alpha at most ${drop})`);
  const steps = [
    ['6.3 the card', () => d.doVerb('lookat', 'tray', { timed: true }), 'c3CardRead'],
    ["6.4a Dad's box", () => d.doVerb('open', 'boxdad', { timed: true }), 'c3BoxOpened'],
    ['6.4b the photo unfolds', () => d.lookItem('bandphoto', { timed: true }), 'c3BandKnown'],
    ['TURBO HAIR (step 2b)', () => d.doVerb('pickup', 'tray', { timed: true }), 'c3HairTaken'],
    ['the leaf, first push (step 3)', () => d.doVerb('push', 'leaf', { timed: true }), 'c3Ticklish'],
    ['6.5 the tickle', () => d.useOn('peanut', 'leaf', { timed: true }), 'c3HatchFree'],
  ];
  for (const [name, act, flag] of steps) {
    m = await d.recMark();
    await act();
    s = await measure(name, m, CLICK, CONTROL);
    n = s && (await between(m, s.end));
    ok(`… ${name}: ${flag}`, !!s && n.flag(flag));
  }
  m = await d.recMark();
  await d.doVerb('use', 'hatch', { timed: true });
  s = await measure('the hatch to the bedroom (first entry)', m, CLICK, CONTROL);
  n = s && (await between(m, s.end));
  ok('… down the hatch: the bedroom, Mum sleeping next door (once:c3Bedroom)', !!s && n.room() === 'bedroom' && n.flag('once:c3Bedroom') && n.said('Shhh, Peanut. Mum is sleeping. Next door.'));
}

/** The kitchen: 6.6a, the turn, 6.6b, 6.7, 6.8, 6.9a, the turn, 6.9b. */
async function timingKitchen(d) {
  const { ok, between, measure } = d;
  await d.start(withGame('english', { dev: 'c3-bedroom' }));
  await d.jump(adhoc('bedroom-fresh', 'bedroom', 'ladder', ['C3_ATTIC', 'C3_FRESH', { 'once:c3Bedroom': true }], 'I3A'));
  let m = await d.recMark();
  await d.doVerb('use', 'door', { timed: true });
  let s = await measure('6.6a kitchen arrival (the bedroom door to the turn)', m, CLICK, CONTROL);
  let n = s && (await between(m, s.end));
  ok('… the kitchen: Grandma\'s can taken (c3CanTaken), Mum shouts, then a turn — Wanda still to come', !!s && n.room() === 'kitchen' && n.flag('c3CanTaken') && n.said('Sorry, Mum!') && !n.flag('c3WandaHere'));
  s = await measure('6.6b Wanda (after the turn)', s?.end ?? m, is('scene'), CONTROL);
  n = s && (await between(m, s.end));
  ok('… then Wanda rings and comes in by herself (c3WandaHere)', !!s && n.flag('c3WandaHere') && n.said('Hello, Kit! Your house is SINGING!'));
  await d.doVerb('open', 'stairdoor');
  const steps = [
    ['6.7 AAAAH! COLD!', () => d.doVerb('push', 'hotswitch', { timed: true }), 'c3DadOut', 'AAAAH! COLD! COLD! COLD!'],
    ['6.8 RRRIP', () => d.giveTo('goldtrousers', 'dadp', { timed: true }), 'c3TrousersRipped', 'Dad. It\'s a HOLE.'],
    ['6.9a Grandma knits (to the turn)', () => d.giveTo('rippedtrousers', 'grandma', { timed: true }), 'c3TrousersWoolly', null],
  ];
  for (const [name, act, flag, line] of steps) {
    m = await d.recMark();
    await act();
    s = await measure(name, m, CLICK, CONTROL);
    n = s && (await between(m, s.end));
    ok(`… ${name}: ${flag}${line ? ` ("${line}")` : ''}`, !!s && n.flag(flag) && (!line || n.said(line)));
  }
  ok('… after Grandma knits the player has a turn: THE VIKING still to come', !!s && !n.flag('c3DadReady'));
  s = await measure('6.9b THE VIKING (after the turn)', s?.end ?? m, is('scene'), CONTROL);
  n = s && (await between(m, s.end));
  ok('… then THE VIKING by himself (c3DadReady), with Wanda\'s "Hose" gag', !!s && n.flag('c3DadReady') && n.said('THE SINGING VIKINGS ARE BACK!') && n.said('I like your gold "Hose", Mr Plum!'));
}

/** The flask and the market: 6.10, 6.11 (a click of its own, §9.8.11),
 *  6.12a, "What's wrong", 6.12b, 6.12d, 6.12e. */
async function timingMarket(d) {
  const { ok, between, measure } = d;
  await d.start(withGame('english', { dev: 'c3-flask' }));
  await d.jump(adhoc('flask-fresh', 'kitchen', 'frontdoor', ['C3_DADREADY', { 'once:wordBecome': false, 'once:c3Market': false, 'once:wordGift': false, 'once:wordFive': false }], 'I3D'));
  let m = await d.recMark();
  await d.doVerb('use', 'frontdoor', { timed: true });
  let s = await measure('6.10 the flask (the front door)', m, CLICK, CONTROL);
  let n = s && (await between(m, s.end));
  ok('… the flask (c3FlaskTaken), and the stretch ends in the kitchen: the market needs a click of its own (§9.8.11)', !!s && n.flag('c3FlaskTaken') && n.room() === 'kitchen' && n.said('Tea with honey. Hot!'));
  await d.gameWait(TURN_MS + 1500);
  ok('… and nothing takes Kit out by itself', (await d.room()) === 'kitchen');
  m = await d.recMark();
  await d.doVerb('use', 'frontdoor', { timed: true });
  s = await measure('6.11 market arrival (the front door again)', m, CLICK, CONTROL);
  n = s && (await between(m, s.end));
  ok('… the market (once:c3Market)', !!s && n.room() === 'market' && n.flag('once:c3Market'));
  m = await d.recMark();
  await d.doVerb('talkto', 'bellows', { timed: true });
  s = await measure('6.12a Mr Bellows whispers (Talk to the choices)', m, CLICK, CONTROL);
  n = s && (await between(m, s.end));
  ok('… he whispers: no voice (c3BellowsWhisper), his choices up', !!s && n.flag('c3BellowsWhisper') && (await d.choicesShowing()));
  for (const [name, choice, flag] of [
    ["What's wrong, Mr Bellows?", "What's wrong, Mr Bellows?", null],
    ['6.12b the photo for Mr Bellows', 'Mr Bellows! Is this you?', 'c3BellowsPhoto'],
  ]) {
    m = await d.recMark();
    await d.pick(choice, { timed: true });
    s = await measure(name, m, CLICK, CONTROL);
    n = s && (await between(m, s.end));
    if (flag) ok(`… ${name}: ${flag}`, !!s && n.flag(flag));
  }
  for (const [name, act, flag] of [
    ['6.12d TURBO HAIR for Mr Bellows', () => d.giveTo('turbohair', 'bellows', { timed: true }), 'c3CapsuleOn'],
    ['6.12e one drop', () => d.useOn('wateringcan', 'bellows', { timed: true }), 'c3BellowsHair'],
  ]) {
    m = await d.recMark();
    await act();
    s = await measure(name, m, CLICK, CONTROL);
    n = s && (await between(m, s.end));
    ok(`… ${name}: ${flag}`, !!s && n.flag(flag));
  }
  await d.expect('… after one drop: Kit keeps the can, the TURBO HAIR gone', { c3BellowsHair: true, c3CapsuleOn: true });
}

/** The canal: 6.13, the three wrong rules, 6.14a, a knock, 6.15a, 6.15b,
 *  the plant, a wrong argument, 6.15c (the drum known: a turn), 6.16. */
async function timingCanal(d) {
  const { ok, between, measure, ev } = d;
  await d.start(withGame('english', { dev: 'c3-market' }));
  await d.jump(adhoc('market-canal', 'market', 'home', ['C3_FLASK', { 'once:c3Canal': false, 'once:c3TwiggMouse': false }], 'I3F'));
  let m = await d.recMark();
  await d.doVerb('use', 'steps', { timed: true });
  let s = await measure('6.13 canal arrival', m, CLICK, CONTROL);
  let n = s && (await between(m, s.end));
  ok('… the canal: Mrs Twigg jogging (c3TwiggSeen)', !!s && n.room() === 'canal' && n.flag('c3TwiggSeen') && n.flag('once:c3Canal'));
  // The chalk, as if asked for at the market.
  await ev(() => {
    const e = window.__engine;
    e.state.setFlag('c3ChalkTaken', true);
    e.state.inventory.push('chalk');
    e.events.emit('ui');
  });
  for (const [name, rule, stop] of [
    ['6.14b wrong rule: PLEASE STOP!', 'PLEASE STOP!', false],
    ['6.14c wrong rule: PLEASE RUN!', 'PLEASE RUN!', false],
    ["6.14d wrong rule: DON'T SING!", "DON'T SING!", false],
    ['6.14a rule number seven', "DON'T RUN!", true],
  ]) {
    await d.useOn('chalk', 'notices');
    m = await d.recMark();
    await d.pick(rule, { timed: true });
    s = await measure(name, m, CLICK, CONTROL);
    n = s && (await between(m, s.end));
    ok(`… ${rule}: ${stop ? 'she stops (c3TwiggStopped), the chalk used up' : 'she runs on, the chalk kept'}`, !!s && n.flag('c3TwiggStopped') === stop && (await d.has('chalk')) === !stop);
  }
  m = await d.recMark();
  await d.doVerb('push', 'toyelephant', { timed: true });
  s = await measure('the toy elephant (a knock)', m, CLICK, CONTROL);
  n = s && (await between(m, s.end));
  ok('… a knock: "BOOM! … It\'s empty inside. Like a drum!" (c3DrumKnown)', !!s && n.flag('c3DrumKnown') && n.said("BOOM! … It's empty inside. Like a drum!"));
  m = await d.recMark();
  await d.doVerb('talkto', 'twigg', { timed: true });
  s = await measure('6.15a an elephant in your hair? (Talk to the choice)', m, CLICK, CONTROL);
  for (const [name, choice] of [
    ['6.15b the photo (to the choice)', 'Mrs Twigg, is this you?'],
    ['the plant sings "la la la" too (to the choices)', PLANT_SINGS],
    ['a wrong argument (back to the choices)', 'Dad needs you!'],
  ]) {
    m = await d.recMark();
    await d.pick(choice, { timed: true });
    s = await measure(name, m, CLICK, CONTROL);
  }
  const back = await d.allChoices();
  ok('… a wrong argument goes back to the argument\'s choices', back.includes(RIGHT_ARGUMENT) && back.includes('Please play with us!'), back.join(' | '));
  m = await d.recMark();
  await d.pick(RIGHT_ARGUMENT, { timed: true });
  s = await measure('6.15c the right argument (to the turn)', m, CLICK, CONTROL);
  n = s && (await between(m, s.end));
  ok('… her words (c3TwiggWords); the drum known: "A drum? I know where there\'s one!", then a turn', !!s && n.flag('c3TwiggWords') && n.said(DRUM_KNOWN) && !n.flag('c3TwiggJoined'));
  s = await measure('6.16 the elephant drum (after the turn)', s?.end ?? m, is('scene'), CONTROL);
  n = s && (await between(m, s.end));
  ok('… then the drum by itself: she joins (c3TwiggJoined)', !!s && n.flag('c3TwiggJoined'));
}

/** The last to join and the roof: 6.12c (the band complete: a turn), 6.17,
 *  the stuck rest, 6.18, 6.19, the shy rest, 6.20. */
async function timingRoof(d) {
  const { ok, between, measure } = d;
  await d.start(withGame('english', { dev: 'c3-bellows-hair' }));
  await d.jump(adhoc('market-last', 'market', 'home', ['C3_FLASK', 'C3_TWIGG', { c3BellowsWhisper: true, c3BellowsPhoto: true, c3CapsuleOn: true, c3BellowsHair: true, 'once:c3Stuck': false, 'once:c3Shy': false }], 'I3F'));
  let m = await d.recMark();
  await d.giveTo('flask', 'bellows', { timed: true });
  let s = await measure('6.12c HELLO, LONDON!!! (the last to join: to the turn)', m, CLICK, CONTROL);
  let n = s && (await between(m, s.end));
  ok('… HELLO, LONDON!!! (c3BellowsVoice): the band is complete, then a turn — still at the market', !!s && n.flag('c3BellowsVoice') && n.said('HELLO, LONDON!!!') && n.room() === 'market' && !n.flag('c3RoofArrived'));
  const chain = [
    ['6.17 to the roof (after the turn)', 'c3RoofArrived', (n) => n.room() === 'roof'],
    ['the stuck rest (after the turn)', 'once:c3Stuck', () => true],
  ];
  for (const [name, flag, more] of chain) {
    s = await measure(name, s?.end ?? m, is('scene'), CONTROL);
    n = s && (await between(m, s.end));
    ok(`… ${name}: ${flag}`, !!s && n.flag(flag) && more(n));
  }
  m = await d.recMark();
  await d.useOn('soap', 'bellowsstuck', { timed: true });
  s = await measure('6.18 SPLOOOP (to the turn)', m, CLICK, CONTROL);
  n = s && (await between(m, s.end));
  ok('… SPLOOOP (c3BellowsOut), then a turn: the stage fright still to come', !!s && n.flag('c3BellowsOut') && !n.flag('c3StageFright'));
  for (const [name, flag] of [
    ['6.19 stage fright (after the turn)', 'c3StageFright'],
    ['the shy rest (after the turn)', 'once:c3Shy'],
  ]) {
    s = await measure(name, s?.end ?? m, is('scene'), CONTROL);
    n = s && (await between(m, s.end));
    ok(`… ${name}: ${flag}`, !!s && n.flag(flag));
  }
  m = await d.recMark();
  await d.useOn('wateringcan', 'grandma', { timed: true });
  s = await measure('6.20 At LAST! (to the first word)', m, CLICK, CONTROL);
  n = s && (await between(m, s.end));
  ok('… At LAST! (c3DadWatered), the can given, the song\'s first round up', !!s && n.flag('c3DadWatered') && n.said('At LAST!') && (await d.choicesShowing()) && !(await d.has('wateringcan')));
}

/** The song from its first round: a wrong word (the longest, with the
 *  hint), SONG, FUN, MICE, BED (a turn: ACHOO needs its own start,
 *  §9.8.11), 6.22, the again rest. */
async function timingSong(d) {
  const { ok, between, measure } = d;
  await d.start(withGame('english', { dev: 'c3-roof-out' }));
  await d.jump(adhoc('song-1', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, c3DadWatered: true, c3Verse: 0, 'once:c3Again': false }], ['phone', 'peanuts', 'peanut', 'bandphoto']));
  ok('the song resumes at its first round after the jump (no turn): the words SAUSAGE, SONG, SOCKS', (await d.allChoices()).join() === 'SAUSAGE!,SONG!,SOCKS!');
  const rounds = [
    ['6.21d a wrong word: SOCKS (back to the words)', 'SOCKS!', 0],
    ['6.21a the right word: SONG', 'SONG!', 1],
    ['the right word: FUN', 'FUN!', 2],
    ['6.21b the right word: MICE', 'MICE!', 3],
  ];
  for (const [name, word, verse] of rounds) {
    const h = await d.mark();
    const m = await d.recMark();
    await d.pick(word, { timed: true });
    const s = await measure(name, m, CLICK, CONTROL);
    ok(`… ${word}: verse ${verse}, the next words up`, !!s && (await d.flag('c3Verse')) === verse && (await d.choicesShowing()) && (word !== 'SOCKS!' || ((await d.said(SCORE.three, h)) && (await d.said(LISTEN, h)))));
  }
  let m = await d.recMark();
  await d.pick('BED!', { timed: true });
  let s = await measure('6.21c the last word: BED (to the turn)', m, CLICK, CONTROL);
  let n = s && (await between(m, s.end));
  ok('… BED: the song is sung (c3SongSung), then a turn — no ACHOO in the same stretch (§9.8.11)', !!s && n.flag('c3SongSung') && !n.flag('c3HighNoteFailed') && !n.said('For you? Of course! LA LA LAAAAAA!'));
  for (const [name, flag] of [
    ['6.22 ACHOO (after the turn)', 'c3HighNoteFailed'],
    ['the again rest (after the turn)', 'once:c3Again'],
  ]) {
    s = await measure(name, s?.end ?? m, is('scene'), CONTROL);
    n = s && (await between(m, s.end));
    ok(`… ${name}: ${flag}`, !!s && n.flag(flag));
  }
}

/** After the ACHOO: Peanut on each of the band and the plant (§9.8.3, each
 *  under 25 s), then 6.23, 6.24, the ten rest, 6.25, the rain rest. */
async function timingEnd(d) {
  const { ok, between, measure } = d;
  await d.start(withGame('english', { dev: 'c3-roof-highnote' }));
  await d.jump(adhoc('end-fresh', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, c3DadWatered: true, c3Verse: 4, c3SongSung: true, c3HighNoteFailed: true, 'once:c3Ten': false, 'once:c3Rain': false }], ['phone', 'peanuts', 'peanut', 'bandphoto']));
  const PEANUT_ON = {
    plantroof: 'A tiny trumpet… Hmm. Empty things are LOUD!',
    dad: 'A duet? With an elephant? … My voice is gone, Kit!',
    bellows: 'MY BEST CUSTOMER! … SORRY. SOLD OUT!',
    grandma: "NO! He's a GROW-A-PET!",
    wanda: 'A toot! In something BIG and EMPTY!',
  };
  for (const [id, line] of Object.entries(PEANUT_ON)) {
    const h = await d.mark();
    const m = await d.recMark();
    await d.useOn('peanut', id, { timed: true });
    const s = await d.measure(`Peanut on the ${id}`, m, CLICK, CONTROL);
    ok(`wrong try: Peanut on the ${id} — "${line}", under 25 s, the plant still awake`, !!s && s.game < 25 && (await d.said(line, h)) && !(await d.flag('c3PlantAsleep')), s ? `(${s.game.toFixed(1)} s)` : '');
  }
  let m = await d.recMark();
  await d.useOn('peanut', 'drum', { timed: true });
  let s = await measure('6.23 TOOOOOOOOT (to the turn)', m, CLICK, CONTROL);
  let n = s && (await between(m, s.end));
  ok('… TOOOOOOOOT: the plant is asleep (c3PlantAsleep), then a turn', !!s && n.flag('c3PlantAsleep') && !n.flag('c3Tagged'));
  for (const [name, flag] of [
    ['6.24 tag a (after the turn)', 'c3Tagged'],
    ['the ten rest (after the turn)', 'once:c3Ten'],
    ['6.25 tag b (after the turn)', 'chapter3Done'],
    ['the rain rest (after the turn)', 'once:c3Rain'],
  ]) {
    s = await measure(name, s?.end ?? m, is('scene'), CONTROL);
    n = s && (await between(m, s.end));
    ok(`… ${name}: ${flag}`, !!s && n.flag(flag));
  }
  const end = await d.ev(() => {
    const o = window.__engine.roomScene.layerObj('rain');
    return { rain: o.visible && o.alpha > 0 };
  });
  ok('… the end: TO BE CONTINUED…, the rain layer, the roof still playable', (await d.said(TO_BE_CONTINUED)) && end.rain && (await d.room()) === 'roof' && !(await d.ev(() => window.__engine.busy)), JSON.stringify(end));
}

// ---- the playthrough in the spec's order, German help on (§9.8.2, §9.8.9) --------------------------
// From `c2-end` to `chapter3Done` through the real UI: verbs from the grid,
// items from their slots, hotspots where the room's hit test finds them,
// choices by their text; lines skipped (helpers.mjs). Each step is checked
// by its flags and the items they call for. The turns are left to run out
// (their rests play by themselves). The song takes every wrong word on the
// way: each repeats its round, and the score falls three, two, ZERO and
// stays at ZERO.

async function playthroughSpec(d) {
  const { ok, said, mark, pick, doVerb, useOn, giveTo, until, ev } = d;
  const { expect, lookItem, flagSoon } = c3Tools(d);
  const t0 = Date.now();
  await d.start(withGame('english', { dev: 'c2-end' }));
  const de = await d.deButton();
  await d.click(de.x, de.y);
  ok('spec order: the DE button — German help on', await until(() => ev(() => window.__engine.glossOn), 3000));
  await d.settleAll();
  // --- the attic
  await doVerb('use', 'hatch');
  await flagSoon('once:c3Cuckoo', 30000);
  await expect('spec order: the hatch — chapter 3 (c3Started), the cuckoo wakes after the turn', { c3Started: true, 'once:c3Cuckoo': true }, { room: 'attic' });
  ok('… the chapter-3 card and the cuckoo, each with its German', (await said(CH3_CARD)) && (await d.glossedAs(CUCKOO_LATE)));
  await doVerb('lookat', 'tray');
  await expect('spec order: Look at the capsule tin — the card (step 1)', { c3CardRead: true });
  await doVerb('open', 'boxdad');
  await expect("spec order: Open Dad's box — the gold trousers and the band photo (step 2)", { c3BoxOpened: true, dadBoxSeen: true });
  await lookItem('bandphoto');
  await expect('spec order: Look at the photo — it unfolds: MORE Vikings (c3BandKnown)', { c3BandKnown: true });
  await doVerb('pickup', 'tray');
  await expect('spec order: Pick up the capsule tin — TURBO HAIR (step 2b)', { c3HairTaken: true });
  await doVerb('push', 'leaf');
  await expect('spec order: Push the leaf — it giggles (c3Ticklish)', { c3Ticklish: true, c3HatchFree: false });
  await useOn('peanut', 'leaf');
  await expect('spec order: Peanut on the leaf — the tickle, the hatch free (step 3)', { c3HatchFree: true });
  await doVerb('use', 'hatch');
  await until(async () => (await d.room()) === 'bedroom', 20000);
  await d.settleAll();
  await expect('spec order: the hatch — the bedroom (once:c3Bedroom)', { 'once:c3Bedroom': true }, { room: 'bedroom' });
  // --- the kitchen
  await doVerb('use', 'door');
  await until(async () => (await d.room()) === 'kitchen', 20000);
  await flagSoon('c3WandaHere', 40000);
  await expect('spec order: the kitchen — the can (c3CanTaken), and after the turn Wanda (c3WandaHere)', { c3CanTaken: true, c3WandaHere: true }, { room: 'kitchen' });
  ok('… a kitchen line with its German', await d.glossedAs('Sorry, Mum!'));
  await doVerb('open', 'stairdoor');
  await expect('spec order: the little door — the boiler (c3BoilerSeen)', { c3BoilerSeen: true });
  await doVerb('push', 'hotswitch');
  await expect('spec order: the switch — COLD, Dad out, his soap (step 4)', { c3DadOut: true });
  await giveTo('goldtrousers', 'dadp');
  await expect('spec order: the gold trousers to Dad — RRRIP (step 5)', { c3TrousersRipped: true });
  await giveTo('rippedtrousers', 'grandma');
  await flagSoon('c3DadReady', 40000);
  await expect('spec order: the trousers to Grandma — she knits, and after the turn THE VIKING (step 6)', { c3TrousersWoolly: true, c3DadReady: true });
  await doVerb('use', 'frontdoor');
  await expect('spec order: the front door — Grandma\'s flask, still in the kitchen', { c3FlaskTaken: true }, { room: 'kitchen' });
  await doVerb('use', 'frontdoor');
  await until(async () => (await d.room()) === 'market', 20000);
  await d.settleAll();
  // --- the market
  await expect('spec order: the front door again — the market (once:c3Market)', { 'once:c3Market': true }, { room: 'market' });
  await doVerb('talkto', 'bellows');
  await pick('Mr Bellows! Is this you?');
  await expect('spec order: Talk to Mr Bellows — he whispers; the photo: his band, his HAIR (step 7)', { c3BellowsWhisper: true, c3BellowsPhoto: true });
  ok('… a market line with its German', await d.glossedAs('Mr Bellows! Is this you?'));
  await giveTo('flask', 'bellows');
  await expect('spec order: the flask — HELLO, LONDON!!! (step 8)', { c3BellowsVoice: true });
  await giveTo('turbohair', 'bellows');
  await expect('spec order: the TURBO HAIR — under his cap (step 9a)', { c3CapsuleOn: true });
  await useOn('wateringcan', 'bellows');
  await expect('spec order: one drop — a rock star (step 9b), the band not complete yet', { c3BellowsHair: true, c3RoofArrived: false });
  // --- the canal (and the chalk from the market)
  await doVerb('use', 'steps');
  await until(async () => (await d.room()) === 'canal', 20000);
  await d.settleAll();
  await expect('spec order: the steps — the canal, Mrs Twigg running (c3TwiggSeen)', { c3TwiggSeen: true }, { room: 'canal' });
  await doVerb('use', 'steps');
  await until(async () => (await d.room()) === 'market', 20000);
  await d.settleAll();
  await doVerb('talkto', 'bellows');
  await pick('Can I have the chalk, please?');
  if (await d.choicesShowing()) await pick('Bye, Mr Bellows!');
  await expect('spec order: back at the market — the chalk from Mr Bellows', { c3ChalkTaken: true });
  await doVerb('use', 'steps');
  await until(async () => (await d.room()) === 'canal', 20000);
  await d.settleAll();
  await useOn('chalk', 'notices');
  await pick("DON'T RUN!");
  await expect('spec order: DON\'T RUN! on the blackboard — she stops (step 10)', { c3TwiggStopped: true });
  await doVerb('talkto', 'twigg');
  await pick('Mrs Twigg, is this you?');
  await pick(PLANT_SINGS);
  await pick(RIGHT_ARGUMENT);
  await expect('spec order: the photo and the right argument — her words (step 11)', { c3TwiggPhoto: true, c3TwiggWords: true });
  ok('… a canal line with its German', await d.glossedAs(RIGHT_ARGUMENT));
  await doVerb('push', 'toyelephant');
  await expect('spec order: the toy elephant — her drum: the band is complete (step 12)', { c3TwiggJoined: true, c3DrumKnown: true });
  // --- the roof (after the turn c3ToRoof)
  await flagSoon('once:c3Stuck', 60000);
  await expect('spec order: after the turn — the roof (c3RoofArrived), Mr Bellows stuck', { c3RoofArrived: true, c3BellowsOut: false, 'once:c3Stuck': true }, { room: 'roof' });
  await useOn('soap', 'bellowsstuck');
  await flagSoon('once:c3Shy', 60000);
  await expect('spec order: the soap — SPLOOOP (step 13); after the turns the stage fright', { c3BellowsOut: true, c3StageFright: true });
  await useOn('wateringcan', 'grandma');
  await expect('spec order: the can for Grandma — At LAST! (step 14), the song begins', { c3DadWatered: true });
  // The song: every word, the wrong ones first.
  const ROUNDS = [
    [['SAUSAGE!', 'SOCKS!'], 'SONG!'],
    [['HOMEWORK!', 'RULES!'], 'FUN!'],
    [['ELEPHANTS!', 'BANANAS!'], 'MICE!'],
    [['SCHOOL!', 'THE CANTEEN!'], 'BED!'],
  ];
  const scores = [];
  for (let v = 0; v < 4; v++) {
    const [wrongs, right] = ROUNDS[v];
    const words = await d.allChoices();
    for (const w of wrongs) {
      const h = await mark();
      await pick(w);
      const heard = (await d.heard()).slice(h);
      scores.push(heard.find((l) => Object.values(SCORE).includes(l)) ?? '?');
      const again = await d.allChoices();
      ok(`song: the wrong word ${w} — the same round again (verse ${v})${wrongs[0] === w ? ', and "Listen to the end of the line!"' : ''}`, (await d.flag('c3Verse')) === v && again.join() === words.join() && heard.includes(LISTEN) === (wrongs[0] === w), again.join(' '));
    }
    await pick(right);
    if (v < 3) ok(`song: the right word ${right} — verse ${v + 1}`, (await d.flag('c3Verse')) === v + 1);
  }
  const want = [SCORE.three, SCORE.two, SCORE.zero, SCORE.zero, SCORE.zero, SCORE.zero, SCORE.zero, SCORE.zero];
  ok('song: the score falls three, two, ZERO, and stays at ZERO', scores.join('|') === want.join('|'), scores.join(' | '));
  await flagSoon('once:c3Again', 60000);
  await expect('spec order: BED — the song sung; after the turn the ACHOO, after the next the plant sings on', { c3SongSung: true, c3HighNoteFailed: true, 'once:c3Again': true });
  await useOn('peanut', 'drum');
  await flagSoon('once:c3Rain', 120000);
  await expect('spec order: Peanut in the drum — TOOOOT (step 16); after the turns tag a, tag b, the rain: chapter3Done', { c3PlantAsleep: true, c3Tagged: true, chapter3Done: true, 'once:c3Rain': true }, { room: 'roof' });
  const rain = await ev(() => {
    const o = window.__engine.roomScene.layerObj('rain');
    return o.visible && o.alpha > 0;
  });
  ok('… TO BE CONTINUED… (with its German) and the rain', (await d.glossedAs(TO_BE_CONTINUED)) && rain);
  await d.gatherMisses();
  ok(`spec order: the whole chapter with the German help on, no text without its German (${Math.round((Date.now() - t0) / 1000)} s)`, misses.size === 0, [...misses].slice(0, 6).join(' | '));
}

// ---- the canal before the market, Esc in every scene (§9.8.2, §9.8.6, §9.8.1) --------------------
// The 25 s nudge first; then Esc in the seam and in every scene of §6 after
// it, each time checking that the scene's flags are set, its items moved and
// its turn given (c2.ts turnOpen) — and that the rest after the turn, left to
// run out, plays (Esc'd too). The order: attic, bedroom, kitchen, the canal's
// arrival, the chalk at the market, the canal's steps 10–12, the market's
// 7–9b (one drop last: it completes the band), the roof.

async function playthroughEsc(d) {
  const { ok, said, count, mark, pick, doVerb, useOn, giveTo, until } = d;
  const { expect, lookItem, esc, turnOpen } = c3Tools(d);
  await d.start(withGame('english', { dev: 'c2-end' }));
  await d.settleAll();
  // --- the nudge (§9.8.1): 25 s idle, once per visit. Counted over every
  // line since the room came up (a busy machine can be slow to get here).
  const t0 = await d.clock();
  await d.untilGame(() => said(NUDGE), 60000);
  const at = (await d.clock()) - t0;
  // How long nothing ran before it (the recorder's game time from the last
  // end of a scene, or the last action, to the line — its scene starts in
  // the frame of the line): 25 s, plus at most the ambient's 500 ms poll
  // and a frame or two.
  const r = await d.rec();
  const iLine = r.findIndex((x) => x.k === 'text' && x.text === NUDGE);
  const iCalm = r.findLastIndex((x, k) => k < iLine && (x.k === 'idle' || x.k === 'act'));
  const idle = iLine >= 0 && iCalm >= 0 ? r[iLine].t - r[iCalm].t : NaN;
  await d.gameWait(30000);
  const nudges = await count(NUDGE);
  ok(
    'the evening attic: 25 s idle — "Bedtime, Kit. The hatch!", and not again 30 s later',
    nudges === 1 && idle >= 24500 && idle < 27000,
    `(${nudges} times; ${(idle / 1000).toFixed(1)} s without a scene or a click before it; the first ${Math.round(at / 1000)} s after the room was up and settled)`
  );
  /** Esc through the scene a click started; then its flags, items and turn. */
  const escStep = async (label, act, want, turnKey, extra = {}) => {
    await act();
    const n = await esc();
    const st = await expect(`Esc: ${label}`, want, extra);
    if (turnKey) ok(`… the turn ${turnKey} is given`, await turnOpen(turnKey));
    // (A choice's own lines run inside its dialog, where Esc does not
    // apply: they are skipped.)
    if (!n && !extra.dialog) ok(`… (an Esc landed in ${label})`, false);
    return st;
  };
  /** The rest after a turn: left to run out, then Esc'd. */
  const escRest = async (label, flag, want = {}) => {
    await d.untilGame(() => d.ev(() => window.__engine.busy && !window.__engine.interruptible), TURN_MS + 4000);
    await esc();
    await expect(`Esc: ${label} (the rest after the turn, by itself)`, { [flag]: true, ...want });
  };
  await escStep('the seam (the hatch)', () => doVerb('use', 'hatch', { timed: true }), { c3Started: true, 'once:c3Cuckoo': false }, 'c3Cuckoo', { room: 'attic' });
  const look = await d.ev(() => {
    const rs = window.__engine.roomScene;
    const shown = (id) => rs.layerObj(id).visible && rs.layerObj(id).alpha > 0;
    return { evening: shown('evening'), blackout: shown('blackout'), leaf: shown('leaf') };
  });
  ok('… Esc in the seam lands on the Saturday morning: no evening, no blackout, the leaf on the hatch', !look.evening && !look.blackout && look.leaf, JSON.stringify(look));
  await escRest('6.2 the cuckoo wakes', 'once:c3Cuckoo');
  await escStep("6.4a Dad's box (before the card)", () => doVerb('open', 'boxdad', { timed: true }), { c3BoxOpened: true, dadBoxSeen: true, c3CardRead: false });
  await escStep('6.3 the card', () => doVerb('lookat', 'tray', { timed: true }), { c3CardRead: true });
  await escStep('6.4b the photo unfolds', () => lookItem('bandphoto', { timed: true }), { c3BandKnown: true });
  await doVerb('pickup', 'tray');
  await escStep('the leaf (step 3)', () => doVerb('push', 'leaf', { timed: true }), { c3Ticklish: true });
  await escStep('6.5 the tickle', () => useOn('peanut', 'leaf', { timed: true }), { c3HatchFree: true, c3HairTaken: true });
  await escStep('the hatch to the bedroom', () => doVerb('use', 'hatch', { timed: true }), { 'once:c3Bedroom': true }, null, { room: 'bedroom' });
  await escStep('6.6a the kitchen arrival', () => doVerb('use', 'door', { timed: true }), { c3CanTaken: true, c3WandaHere: false }, 'c3KitchenDoor', { room: 'kitchen' });
  await escRest('6.6b Wanda', 'c3WandaHere');
  await doVerb('open', 'stairdoor');
  await escStep('6.7 COLD', () => doVerb('push', 'hotswitch', { timed: true }), { c3BoilerSeen: true, c3DadOut: true });
  await escStep('6.8 RRRIP', () => giveTo('goldtrousers', 'dadp', { timed: true }), { c3TrousersRipped: true });
  await escStep('6.9a Grandma knits', () => giveTo('rippedtrousers', 'grandma', { timed: true }), { c3TrousersWoolly: true, c3DadReady: false }, 'c3Viking');
  await escRest('6.9b THE VIKING', 'c3DadReady');
  await escStep('6.10 the flask', () => doVerb('use', 'frontdoor', { timed: true }), { c3FlaskTaken: true }, null, { room: 'kitchen' });
  await escStep('6.11 the market arrival', () => doVerb('use', 'frontdoor', { timed: true }), { 'once:c3Market': true }, null, { room: 'market' });
  await escStep('6.13 the canal arrival', () => doVerb('use', 'steps', { timed: true }), { c3TwiggSeen: true, 'once:c3Canal': true }, null, { room: 'canal' });
  // The flask is still Kit's: Mrs Twigg running wants none either (later, stopped).
  await doVerb('use', 'steps');
  await until(async () => (await d.room()) === 'market', 20000);
  await d.settleAll();
  await escStep('6.12a Mr Bellows whispers', () => doVerb('talkto', 'bellows', { timed: true }), { c3BellowsWhisper: true });
  await pick('Can I have the chalk, please?', { timed: true });
  await esc();
  if (await d.choicesShowing()) await pick('Bye, Mr Bellows!');
  await expect('Esc: the chalk from Mr Bellows', { c3ChalkTaken: true });
  await doVerb('use', 'steps');
  await until(async () => (await d.room()) === 'canal', 20000);
  await d.settleAll();
  for (const [rule, label] of [['PLEASE STOP!', '6.14b'], ['PLEASE RUN!', '6.14c'], ["DON'T SING!", '6.14d'], ["DON'T RUN!", '6.14a']]) {
    await useOn('chalk', 'notices');
    await escStep(`${label} ${rule}`, () => pick(rule, { timed: true }), { c3TwiggStopped: rule === "DON'T RUN!" });
  }
  let h = await mark();
  await giveTo('flask', 'twigg');
  ok("wrong try: the flask to Mrs Twigg — \"Tea? Thank you, but no. I've got water.\"", await said("Tea? Thank you, but no. I've got water.", h));
  await escStep('the toy elephant (a knock)', () => doVerb('push', 'toyelephant', { timed: true }), { c3DrumKnown: true, c3TwiggJoined: false });
  await escStep('6.15a an elephant in your hair?', () => doVerb('talkto', 'twigg', { timed: true }), { 'once:c3TwiggMouse': true });
  await escStep('6.15b the photo', () => pick('Mrs Twigg, is this you?', { timed: true }), { c3TwiggPhoto: true }, null, { dialog: true });
  await pick(PLANT_SINGS);
  await escStep('6.15c the right argument (the drum known)', () => pick(RIGHT_ARGUMENT, { timed: true }), { c3TwiggWords: true, c3TwiggJoined: false }, 'c3Drum', { dialog: true });
  await escRest('6.16 the elephant drum', 'c3TwiggJoined', { c3RoofArrived: false });
  await doVerb('use', 'steps');
  await until(async () => (await d.room()) === 'market', 20000);
  await d.settleAll();
  await doVerb('talkto', 'bellows');
  await escStep('6.12b the photo for Mr Bellows', () => pick('Mr Bellows! Is this you?', { timed: true }), { c3BellowsPhoto: true });
  await escStep('6.12c HELLO, LONDON!!!', () => giveTo('flask', 'bellows', { timed: true }), { c3BellowsVoice: true });
  await escStep('6.12d TURBO HAIR', () => giveTo('turbohair', 'bellows', { timed: true }), { c3CapsuleOn: true });
  await escStep('6.12e one drop (the last to join)', () => useOn('wateringcan', 'bellows', { timed: true }), { c3BellowsHair: true, c3RoofArrived: false }, 'c3ToRoof');
  await escRest('6.17 to the roof', 'c3RoofArrived');
  ok('… the roof', (await d.room()) === 'roof');
  await escRest('the stuck rest', 'once:c3Stuck');
  await escStep('6.18 SPLOOOP', () => useOn('soap', 'bellowsstuck', { timed: true }), { c3BellowsOut: true }, 'c3RoofOut');
  await escRest('6.19 stage fright', 'c3StageFright');
  await escRest('the shy rest', 'once:c3Shy');
  await escStep('6.20 At LAST!', () => useOn('wateringcan', 'grandma', { timed: true }), { c3DadWatered: true });
  h = await mark();
  await escStep('6.21d a wrong word', () => pick('HOMEWORK!', { timed: false }).catch(() => pick('SAUSAGE!', { timed: true })), { c3Verse: 0 });
  for (const [word, v] of [['SONG!', 1], ['FUN!', 2], ['MICE!', 3]]) await escStep(`6.21 ${word}`, () => pick(word, { timed: true }), { c3Verse: v });
  await escStep('6.21c BED', () => pick('BED!', { timed: true }), { c3SongSung: true, c3HighNoteFailed: false }, 'c3HighNote');
  await escRest('6.22 ACHOO', 'c3HighNoteFailed');
  await escRest('the again rest', 'once:c3Again');
  await escStep('6.23 TOOOOT (Peanut on Mrs Twigg: the safety net)', () => useOn('peanut', 'twigg', { timed: true }), { c3PlantAsleep: true }, 'c3Tag');
  await escRest('6.24 tag a', 'c3Tagged');
  await escRest('the ten rest', 'once:c3Ten');
  await escRest('6.25 tag b', 'chapter3Done');
  await escRest('the rain rest', 'once:c3Rain');
  const end = await d.ev(() => {
    const e = window.__engine, o = e.roomScene.layerObj('rain');
    return { rain: o.visible && o.alpha > 0, room: e.state.currentRoom, busy: e.busy };
  });
  ok('canal before market, with Esc: chapter3Done on the roof, the rain falling, the roof playable', end.rain && end.room === 'roof' && !end.busy, JSON.stringify(end));
  h = await mark();
  await doVerb('talkto', 'plantroof');
  ok('… after the end the plant sleeps: "Good night, plant."', await said('Good night, plant.', h));
}

// ---- the turns (§6.0) after a quick save and load (§9.8.5) ---------------------------------------
// For every row of §6.0's table (and the roof's rests): jump to the state,
// F5 and F9 in the turn, then one click on the floor — the rest plays after
// that click (within a few seconds), not before it. Each in one page plan.

const TURN_ROWS = [
  ['attic: c3Cuckoo', adhoc('t-cuckoo', 'attic', 'hatch', ['C3', { 'once:c3Cuckoo': false }], 'IEND'), 'once:c3Cuckoo'],
  ['kitchen: c3KitchenDoor', adhoc('t-door', 'kitchen', 'stairs', ['C3_ATTIC', { c3CanTaken: true }], 'I3K'), 'c3WandaHere'],
  ['kitchen: c3Viking', 'c3-viking', 'c3DadReady'],
  ['canal: c3Drum', 'c3-canal-drum', 'c3TwiggJoined'],
  ...[
    ['attic', 'hatch'],
    ['bedroom', 'ladder'],
    ['kitchen', 'stairs'],
    ['market', 'home'],
    ['canal', 'steps'],
  ].map(([room, entry]) => [`${room}: c3ToRoof`, adhoc(`t-roof-${room}`, room, entry, ['C3_FLASK', 'C3_BELLOWS', 'C3_TWIGG'], 'I3R'), 'c3RoofArrived']),
  ['roof: c3Stuck (the stuck rest)', adhoc('t-stuck', 'roof', 'window', ['C3_ROOF', { 'once:c3Stuck': false }], 'I3R'), 'once:c3Stuck'],
  ['roof: c3RoofOut', adhoc('t-out', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true }], 'I3R'), 'c3StageFright'],
  ['roof: c3Shy (the shy rest)', adhoc('t-shy', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, 'once:c3Shy': false }], 'I3R'), 'once:c3Shy'],
  ['roof: c3HighNote', adhoc('t-high', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, c3DadWatered: true, c3Verse: 4, c3SongSung: true }], ['phone', 'peanuts', 'peanut', 'bandphoto']), 'c3HighNoteFailed'],
  ['roof: c3Again (the again rest)', adhoc('t-again', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, c3DadWatered: true, c3Verse: 4, c3SongSung: true, c3HighNoteFailed: true, 'once:c3Again': false }], ['phone', 'peanuts', 'peanut', 'bandphoto']), 'once:c3Again'],
  ['roof: c3Tag', adhoc('t-tag', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, c3DadWatered: true, c3Verse: 4, c3SongSung: true, c3HighNoteFailed: true, c3PlantAsleep: true }], ['phone', 'peanuts', 'peanut', 'bandphoto']), 'c3Tagged'],
  ['roof: c3Ten (the ten rest)', adhoc('t-ten', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, c3DadWatered: true, c3Verse: 4, c3SongSung: true, c3HighNoteFailed: true, c3PlantAsleep: true, c3Tagged: true, 'once:c3Ten': false }], ['phone', 'peanuts', 'peanut', 'bandphoto']), 'once:c3Ten'],
  ['roof: c3Phone', adhoc('t-phone', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, c3DadWatered: true, c3Verse: 4, c3SongSung: true, c3HighNoteFailed: true, c3PlantAsleep: true, c3Tagged: true }], ['phone', 'peanuts', 'peanut', 'bandphoto']), 'chapter3Done'],
  ['roof: c3Rain (the rain rest)', adhoc('t-rain', 'roof', 'window', ['C3_ROOF', { c3BellowsOut: true, c3StageFright: true, c3DadWatered: true, c3Verse: 4, c3SongSung: true, c3HighNoteFailed: true, c3PlantAsleep: true, c3Tagged: true, chapter3Done: true, 'once:c3Rain': false }], ['phone', 'peanuts', 'peanut', 'bandphoto']), 'once:c3Rain'],
];

async function turnsAndLoads(d) {
  const { ok } = d;
  await d.start(withGame('english', { dev: 'c3-opening' }));
  for (const [label, scene, flag] of TURN_ROWS) {
    const r = await d.inPage(
      async ({ scene, flag }) => {
        const T = window.__t, e = window.__engine;
        await T.jump(scene);
        const before = !!e.state.getFlag(flag);
        await T.saveLoad();
        await T.must(() => T.settled(), 'the loaded room never settled', { ms: 30000 });
        const loaded = !!e.state.getFlag(flag);
        const p = e.roomScene.actors.get(e.state.activeChar);
        await T.floor(p.x + (p.x > 600 ? -90 : 90), p.y, { stamp: true });
        const clickAt = T.now();
        await T.must(() => !!e.state.getFlag(flag), `the rest never set ${flag}`, { ms: 20000, skip: true });
        const after = T.now() - clickAt;
        await T.must(() => T.settled(true), 'the rest never ended', { ms: 120000, skip: true });
        return { before, loaded, after };
      },
      { scene, flag }
    );
    ok(`turn ${label}: F5 and F9 in the turn, then one click — the rest plays (${flag}) after it`, !r.before && !r.loaded && r.after < TURN_MS - 1000, JSON.stringify(r));
  }
  // The song: no turn — a game loaded inside it (c3DadWatered, the song not
  // sung) starts its round again by itself: the count-in, Dad's two lines,
  // the words. No save can be made while its dialog is open, so the save is
  // written as one from that moment would be (the stage-fright roof with the
  // song's flags), then loaded.
  const song = await d.inPage(async () => {
    const T = window.__t, e = window.__engine;
    await T.jump('c3-roof-out');
    const data = e.state.toSave();
    data.flags = { ...data.flags, c3DadWatered: true, c3Verse: 3 };
    const ch = data.chars[data.activeChar];
    ch.inventory = ch.inventory.filter((i) => i !== 'wateringcan');
    localStorage.setItem(e.slotKey(3), JSON.stringify({ v: 1, when: Date.now(), room: 'roof', data }));
    if (!e.canLoad(3)) return { loaded: false };
    void e.load(3);
    await T.must(() => e.choicesShowing && e.clickMayAct, 'the song never resumed', { ms: 90000, skip: true });
    const list = e.uiScene.choiceContainer.list.filter((o) => o.type === 'Text' && o.visible && o.text.startsWith('● ')).map((o) => o.text.slice(2));
    return { loaded: true, list, verse: e.state.getFlag('c3Verse'), counted: T.said('Now: one, two, three, four!') };
  });
  ok('roof, the song (no turn): a game loaded inside it at verse 3 resumes by itself — the count-in, then its last round\'s words SCHOOL, THE CANTEEN, BED', song.loaded && song.counted && song.verse === 3 && song.list.join() === 'SCHOOL!,THE CANTEEN!,BED!', JSON.stringify(song));
  await d.pick('BED!');
  // The roof turn after the last join (c3fix.mjs): no click → about TURN_MS;
  // a short walk → just after it; a long Look → a fresh turn after it.
  const probe = async (how) =>
    d.inPage(
      async ({ how }) => {
        const T = window.__t, e = window.__engine;
        await T.jump({ id: 't-probe', room: 'market', entry: 'home', flags: ['C3_FLASK', 'C3_BELLOWS', 'C3_TWIGG'], items: 'I3R' });
        const r0 = window.__rec.length;
        const t0 = T.now();
        if (how === 'walk') {
          const p = e.roomScene.actors.get(e.state.activeChar);
          await T.floor(p.x + 120, p.y);
        } else if (how === 'look') {
          await T.verb('lookat');
          await T.slot('bandphoto');
        }
        // The end of the player's action: the first frame nothing runs after it.
        await T.must(() => T.idle(), 'the action never ended', { ms: 120000 });
        const idleAt = T.now();
        await T.must(() => !!e.state.getFlag('c3RoofArrived'), 'startRoof never ran', { ms: 30000 });
        const arrived = T.now();
        void r0;
        return { action: Math.round(idleAt - t0), gap: Math.round(arrived - idleAt) };
      },
      { how }
    );
  const none = await probe('none');
  ok('roof turn: no click — the band goes up after about TURN_MS', none.gap > TURN_MS - 1500 && none.gap < TURN_MS + 2000, JSON.stringify(none));
  const walk = await probe('walk');
  ok('roof turn: a short walk in the turn — the band goes up just after it', walk.gap < 1500, JSON.stringify(walk));
  const look = await probe('look');
  ok('roof turn: a long Look (the photo) in the turn — a fresh turn after it: about TURN_MS more', look.action > TURN_MS && look.gap > TURN_MS - 400 && look.gap < TURN_MS + 2000, JSON.stringify(look));
}

// ---- dev scenes, hints, the wrong tries (§9.8.10, §9.8.4, §9.8.3) ----------------------------------

/** Each chapter-3 scene's music (spec §9.3, as integrated). */
const MUSIC = { attic: 'attic', bedroom: 'home', kitchen: 'home', market: 'market', canal: 'market' };
const ROOF_MUSIC = { 'c3-roof': null, 'c3-roof-out': 'vikings', 'c3-roof-song': 'vikings', 'c3-roof-highnote': 'vikings', 'c3-end': null };

async function devScenesAndHints(d) {
  const { ok, ev } = d;
  await d.start(withGame('english', { dev: 'c3-attic' }));
  await ev(() => window.__engine.setGloss(true));
  await d.settleAll();
  const scenes = await ev(() => window.__engine.devScenes.filter((s) => s.id.startsWith('c3-')).map((s) => s.id));
  const SCENES = [
    'c3-opening', 'c3-attic', 'c3-attic-known', 'c3-attic-photo', 'c3-attic-leaf', 'c3-bedroom', 'c3-kitchen', 'c3-kitchen-wanda', 'c3-dad-out', 'c3-ripped', 'c3-viking', 'c3-flask',
    'c3-market', 'c3-market-chalk', 'c3-bellows-voice', 'c3-bellows-capsule', 'c3-bellows-hair', 'c3-canal', 'c3-canal-chalk', 'c3-twigg-stopped', 'c3-twigg-words', 'c3-canal-drum',
    'c3-canal-last', 'c3-roof', 'c3-roof-out', 'c3-roof-song', 'c3-roof-highnote', 'c3-end',
  ];
  ok(`the chapter-3 developer scenes of §9.4 are all listed (${SCENES.length})`, SCENES.every((id) => scenes.includes(id)) && scenes.length === SCENES.length, scenes.join(' '));
  for (const id of scenes) {
    const before = d.errors.length;
    const live = await d.inPage(
      async ({ id, keys }) => {
        const e = window.__engine;
        let err = '';
        try {
          await window.__t.jump(id);
        } catch (x) {
          err = x.message;
        }
        const rs = e.roomScene, sc = e.devScenes.find((s) => s.id === id);
        const bad = [];
        for (const [aid, a] of rs.actors) if (a.sprite.texture.key === '__MISSING' && a.sprite.visible) bad.push(`actor ${aid}`);
        for (const [lid, o] of rs.layerObjs) if (o.texture?.key === '__MISSING' && o.visible) bad.push(`layer ${lid}`);
        const w = rs.actors.get('wanda');
        const c2 = await import('/src/english/c2.ts');
        return {
          err, bad, room: e.state.currentRoom, want: sc.room,
          flags: Object.fromEntries(keys.map((k) => [k, k === 'c3Verse' ? e.state.getFlag(k) ?? 0 : !!e.state.getFlag(k)])),
          inv: [...e.state.inventory], music: ((a) => (a.state === 'running' ? a.currentMusic : a.pending) ?? null)(window.__audio.debug()),
          wanda: w ? { x: Math.round(w.x), tex: w.sprite.texture.key, onScreen: w.x > rs.cameras.main.worldView.x && w.x < rs.cameras.main.worldView.right } : null,
          hint: c2.goalLines(e.state, e.state.currentRoom).wanda,
          misses: e.glossMisses.size,
        };
      },
      { id, keys: C3_FLAGS }
    );
    const f = live.flags;
    const held = live.inv.filter((i) => C3_ITEM_IDS.includes(i)).sort().join();
    const music = live.room === 'roof' ? ROOF_MUSIC[id] : MUSIC[live.room];
    const wandaOk = f.c3WandaHere ? !!live.wanda && live.wanda.x > 0 && live.wanda.tex.startsWith('wanda-mouse') : !live.wanda || live.wanda.x < 0;
    const problems = [
      live.err,
      live.room !== live.want && `room ${live.room}`,
      live.bad.length && `missing textures: ${live.bad.join(', ')}`,
      held !== heldModel(f).sort().join() && `items ${held} (want ${heldModel(f).sort().join()})`,
      !(live.inv.includes('peanut') && live.inv.includes('phone')) && 'no Peanut or phone',
      live.music !== music && `music ${live.music} (want ${music})`,
      !wandaOk && `Wanda ${JSON.stringify(live.wanda)}`,
      live.hint !== modelHint(f, live.room) && `hint "${live.hint}" (want "${modelHint(f, live.room)}")`,
      d.errors.length > before && `errors: ${d.errors.slice(before).join(' | ')}`,
    ].filter(Boolean);
    ok(`dev scene ${id}: the room in its state (items, music, Wanda, "What now?", no missing texture)`, problems.length === 0, problems.join('; '));
    // The song resumes in c3-roof-song: sing it to its end (no jump while its dialog is open).
    for (const w of ['MICE!', 'BED!']) if (id === 'c3-roof-song' && (await d.choicesShowing())) await d.pick(w);
  }
  await d.gatherMisses();
  ok('… the dev scenes with the German help on: no text without its German', misses.size === 0, [...misses].slice(0, 6).join(' | '));

  // --- the two variants of Dad's box (§6.4a)
  for (const [id, line] of [
    ['c3-attic', "Dad's box. GOLD trousers?! … And a photo!"],
    ['c3-attic-known', 'Once is enough… But this is for the PLANT!'],
  ]) {
    await d.jump(id);
    const h = await d.mark();
    await d.doVerb('open', 'boxdad');
    ok(`${id}: Dad's box — "${line}"`, await d.said(line, h));
  }

  // --- "What now?" over every reachable state (§4.4, §9.8.4): the game's
  // goalLines against the model above, in every chapter-3 room.
  const states = reachableStates();
  const rooms = ['attic', 'bedroom', 'kitchen', 'market', 'canal', 'roof'];
  const game = await ev(
    async ({ states, rooms }) => {
      const c2 = await import('/src/english/c2.ts');
      const dev = await import('/src/english/dev.ts');
      return states.map((f) => {
        const flags = { ...dev.BASE, ...f };
        const s = { getFlag: (k) => flags[k], hasItem: () => false, inventory: [] };
        return rooms.map((r) => c2.goalLines({ ...s, currentRoom: r }, r).wanda);
      });
    },
    { states, rooms }
  );
  const wrong = [];
  let hooray = 0, rainIn = 0, roofGo = 0;
  states.forEach((f, i) =>
    rooms.forEach((r, k) => {
      const got = game[i][k], want = modelHint(f, r);
      if (got !== want && wrong.length < 8) wrong.push(`${r} ${JSON.stringify(Object.keys(f).filter((x) => f[x] && x !== 'c3Started'))}: "${got}" (want "${want}")`);
      if ((got === HOORAY || got === RAIN_IN) && !f.c3PlantAsleep) wrong.push(`"${got}" without c3PlantAsleep in the ${r}`);
      if (got === HOORAY) hooray++;
      if (got === RAIN_IN) rainIn++;
      if (bandComplete(f) && !f.c3RoofArrived && r !== 'roof') {
        roofGo++;
        if (got !== GO.roof) wrong.push(`the band complete, not on the roof, in the ${r}: "${got}"`);
      }
    })
  );
  ok(`"What now?" in every room and reachable state (${states.length} states × ${rooms.length} rooms): the row of §4.4 by its two-pass search; Hooray only with c3PlantAsleep (${hooray}), then, in the rain, the way in (${rainIn}); the roof's line whenever the band is complete before the roof (${roofGo})`, wrong.length === 0 && hooray > 0 && rainIn > 0, wrong.slice(0, 8).join(' || '));

  // --- "What now, Wanda?" in the dialog itself, one state per room; the cuckoo's in the attic
  const WHAT_NOW = [
    ['c3-kitchen-wanda', 'kitchen'],
    ['c3-ripped', 'kitchen'],
    ['c3-market', 'market'],
    ['c3-bellows-voice', 'market'],
    ['c3-canal-chalk', 'canal'],
    ['c3-twigg-words', 'canal'],
    ['c3-roof', 'roof'],
    ['c3-roof-highnote', 'roof'],
    ['c3-end', 'roof'],
    [adhoc('h-bedroom', 'bedroom', 'ladder', ['C3_KITCHEN'], 'I3K'), 'bedroom'],
    [adhoc('h-attic', 'attic', 'hatch', ['C3_KITCHEN'], 'I3K'), 'attic'],
  ];
  const { state } = c3Tools(d);
  for (const [scene, room] of WHAT_NOW) {
    await d.jump(scene);
    const st = await state();
    const want = modelHint(st.flags, room);
    const h = await d.mark();
    await d.doVerb('talkto', 'wanda');
    await d.pick('What now, Wanda?');
    const heard = (await d.heard()).slice(h);
    if (await d.choicesShowing()) await d.pick("Let's go!").catch(() => {});
    ok(`"What now, Wanda?" (${typeof scene === 'string' ? scene : scene.id}, ${room}): "${want}"`, heard.includes(want), heard.slice(0, 4).join(' | '));
  }
  for (const scene of ['c3-attic', 'c3-attic-photo']) {
    await d.jump(scene);
    const st = await state();
    const want = modelHint(st.flags, 'attic');
    const h = await d.mark();
    await d.doVerb('talkto', 'cuckoo');
    await d.pick('What now?');
    const heard = (await d.heard()).slice(h);
    if (await d.choicesShowing()) await d.pick('Bye!');
    ok(`the cuckoo's "What now?" (${scene}, no Wanda yet): "${want}", then "LATE!"`, heard.includes(want) && heard.includes('LATE!') && !heard.includes('What now, Wanda?'), heard.slice(0, 5).join(' | '));
  }
}

/** §4.2's wrong tries, each with its line (lines skipped), state by state. */
const WRONGS = [
  [adhoc('w-attic', 'attic', 'hatch', ['C3', { vikingFound: true }], 'IEND'), [
    ['talkto', 'plant3', ['Please stop singing!', 'La la LAAA!']],
    ['pickup', 'tray', ["TURBO HAIR? I don't need hair. I've got LOTS of hair!"]],
    ['open', 'boxphotos', ['Our family album. No Vikings in it. … Only Dad with horns.']],
    ['lookat', 'viking', ["Dad's helmet with horns. Dad can get it."]],
    ['use:peanuts', 'leaf', ['Peanuts for a leaf? Peanut says NO!', 'Toot!']],
    // The phone calls at once on Use (useNow since chapter 2), so its line
    // on the leaf comes with Give (forgivingItems: give falls back to use).
    ['give:phone', 'leaf', ["Hello, leaf? … It doesn't answer. It sings."]],
    ['push', 'leaf', ['Hee hee hee!']],
    ['push', 'leaf', ["Hee hee! … It doesn't move. It only giggles."]],
    ['open', 'boxdad', ["Dad's box. GOLD trousers?! … And a photo!"]],
    ['lookat', 'tray', ["Dad's box! … I've got the photo. Good!"]],
  ]],
  // Wanda isn't in the attic before c3WandaHere: her lines there give their no-Wanda variants (§9.8.1).
  [adhoc('w-attic-alone', 'attic', 'hatch', ['C3'], 'IEND'), [
    ['open', 'boxbaby', ['My first shoes! And a toy elephant.']],
    ['pull', 'sheeta', ['Horns… and a helmet! And a sign: "THE SINGING VIKINGS". That\'s Dad\'s band!']],
  ]],
  [adhoc('w-attic-hair', 'attic', 'hatch', ['C3_ATTIC'], 'I3A'), [['pickup', 'tray', ['GROW-A-PET XXL? NO, thank you!']]]],
  // The capsule tin opened or used: its card, like a look at it.
  [adhoc('w-attic-tin', 'attic', 'hatch', ['C3'], 'IEND'), [['open', 'tray', ['"It sings ONE song. At the END, it sleeps."']], ['use', 'tray', ['TALK-A-LOT: empty. And the cuckoo talks… Hmm!']]]],
  // The telescope: who is still missing.
  [adhoc('w-scope-hair', 'attic', 'hatch', ['C3_ATTIC', { c3BellowsVoice: true, c3TwiggJoined: true }], 'I3A'), [['use', 'telescope', ["The market. Something is VERY shiny… Mr Bellows' head! No hair!"]]]],
  [adhoc('w-scope-dad', 'attic', 'hatch', ['C3_ATTIC', { c3BellowsVoice: true, c3CapsuleOn: true, c3BellowsHair: true, c3TwiggJoined: true }], 'I3A'), [['use', 'telescope', ["Everybody is on the way… No! Dad isn't ready!"]]]],
  // The hatch gates (§4.3.2): the hatch free, the attic not done — one gate after the other.
  [adhoc('w-gates', 'attic', 'hatch', ['C3', { c3Ticklish: true, c3HatchFree: true }], 'IEND'), [
    ['use', 'hatch', ["Wait. How do you stop a singing plant? … Grandpa's box! The capsule tin!"]],
    ['lookat', 'tray', []],
    ['use', 'hatch', ["The band photo first! It's in Dad's box."]],
    ['open', 'boxdad', []],
    ['use', 'hatch', ["The photo in my pocket is folded. Let's look at it!"]],
    ['look:bandphoto', null, []],
    ['use', 'hatch', ["Mr Bellows' old hair… Wait! Grandpa's TURBO HAIR!"]],
  ]],
  ['c3-kitchen-wanda', [
    ['push', 'dad', ['Knock, knock! Dad!']],
    ['pull', 'dad', ['No! Then the shower is in the kitchen!']],
    ['give:goldtrousers', 'dad', ['Dad is in the shower. Through the ceiling? No.']],
    ['use:wateringcan', 'tendril', ['NO! No MORE water!']],
    ['phone:Dad', null, ["Hello? Kit? Why are you phoning me? I'm in the shower!"]],
  ]],
  ['c3-dad-out', [
    ['give:bandphoto', 'dadp', ['The Singing Vikings! My band! … And look at my helmet!']],
    ['give:bandphoto', 'grandma', ["That's my boy! With horns! Lovely."]],
    ['give:soap', 'dadp', ["My soap! … No, keep it. I'm clean now."]],
    ['give:wateringcan', 'dadp', ["More water? No, thank you. I'm a raisin!"]],
  ]],
  ['c3-ripped', [
    ['give:rippedtrousers', 'dadp', ["They're no good, Kit. A Viking with a HOLE? No!"]],
    ['give:rippedtrousers', 'wanda', ['Your grandma can fix that. Grandmas can fix everything!']],
    ['use:rippedtrousers', 'table', ['No. A hole needs a grandma.']],
    ['use:rippedtrousers', 'oven', ['No. A hole needs a grandma.']],
  ]],
  [adhoc('w-flask', 'kitchen', 'frontdoor', ['C3_FLASK'], 'I3F'), [['give:flask', 'wanda', ["That's for the band, Kit!"]]]],
  ['c3-market', [
    ['give:turbohair', 'bellows', ['(quietly) Capsules? From Grandpa? NO, thank you.']],
    ['use:wateringcan', 'bellows', ["(quietly) Water? I'm not a plant, Kit."]],
    ['give:peanut', 'bellows', ['(quietly) My best customer! … Sorry. Sold out.', 'Toot?']],
    ['give:soap', 'bellows', ['(quietly) Soap? My head is shiny. No, thank you.']],
    ['pickup', 'chalkboard', ['Chalk. Mr Bellows writes his prices with it.']],
  ]],
  ['c3-bellows-voice', [['use:wateringcan', 'bellows', ["WATER? I'M NOT A PLANT, KIT!"]]]],
  // His hair back before his voice: still quietly.
  [adhoc('w-hair-first', 'market', 'home', ['C3_FLASK', { c3DadOut: true, c3BellowsWhisper: true, c3BellowsPhoto: true, c3CapsuleOn: true, c3BellowsHair: true, c3TwiggSeen: true, c3ChalkTaken: true, c3TwiggStopped: true }], 'I3R'), [
    ['give:soap', 'bellows', ['(quietly) Soap? For my hair? No, thank you.']],
    ['lookat', 'chalkboard', ["\"ORANGES 75p.\" No chalk now. It's all on Mrs Twigg's blackboard!"]],
  ]],
  ['c3-market-chalk', [['pickup', 'chalkboard', ["It's Mr Bellows' chalk. I can ask him."]]]],
  ['c3-canal-chalk', [
    ['use:chalk', 'twigg', ["She can't write AND run. … Hmm. The blackboard!"]],
    ['use:chalk', 'toyelephant', ['Write on it? Mrs Twigg is HERE!']],
    ['pickup', 'toyelephant', ["It's too heavy."]],
    ['use:wateringcan', 'toyelephant', ["It's a toy. It doesn't GROW. … I hope."]],
    ['use:peanut', 'toyelephant', ['Not now, Peanut. Later, maybe!']],
  ]],
  [adhoc('w-argue', 'canal', 'steps', ['C3_FLASK', { c3TwiggSeen: true, c3ChalkTaken: true, c3TwiggStopped: true, c3TwiggPhoto: true }], 'I3F'), [
    ['argue:Please play with us!', 'twigg', ["No, Kit. Now I'm a STRICT teacher. Strict teachers don't play the drums."]],
    ['argue:Dad needs you!', 'twigg', ['Mr Plum? Four out of ten. ALWAYS.']],
    ['argue:Mr Bellows is in the band too!', 'twigg', ["Mr Bellows? He's VERY loud. My ears!"]],
  ]],
  ['c3-roof', [
    ['pull', 'bellowsstuck', ['The window is too small. I need something… slippery.']],
    ['push', 'bellowsstuck', ['NOT BACK IN! OUT! OUT!']],
    ['use:wateringcan', 'bellowsstuck', ['More water? Then his hair grows MORE!']],
  ]],
  ['c3-roof-out', [
    ['use:wateringcan', 'plantroof', ['NO! No MORE water!']],
    ['give:bandphoto', 'dad', ['Look! Now we are ALL here!']],
    ['give:bandphoto', 'bellows', ['LOOK! NOW WE ARE ALL HERE!']],
    ['use:wateringcan', 'bellows', ["MORE HAIR? NO! IT'S PERFECT!"]],
    ['use:wateringcan', 'twigg', ["Kit Plum. DON'T."]],
  ]],
];

async function wrongTries(d) {
  const { ok, mark, said, doVerb, useOn, giveTo, pick } = d;
  await d.start(withGame('english', { dev: 'c3-attic' }));
  for (const [scene, tries] of WRONGS) {
    await d.jump(scene);
    const lines0 = (await d.speakerLines()).length;
    for (const [act, id, lines] of tries) {
      const h = await mark();
      const [kind, arg] = act.split(':');
      let after = '';
      if (kind === 'use' && arg) await useOn(arg, id);
      else if (kind === 'give') await giveTo(arg, id);
      else if (kind === 'phone') {
        await d.useItem('phone');
        await pick(arg);
      } else if (kind === 'argue') {
        await doVerb('talkto', 'twigg');
        await pick('About the band, Mrs Twigg…');
        await pick(arg);
        const back = await d.allChoices();
        after = back.includes(RIGHT_ARGUMENT) ? ', back to the argument' : ` — not back: ${back.join(' | ')}`;
        await pick('Er… later.');
      } else if (kind === 'look') await d.lookItem(arg);
      else await doVerb(kind, id);
      if (await d.choicesShowing()) {
        const list = await d.allChoices();
        const bye = list.find((c) => /^(Bye|Er… later)/.test(c));
        if (bye) await pick(bye);
      }
      const all = [];
      for (const l of lines) all.push(await said(l, h));
      if (!lines.length) continue; // a step on the way
      const label = `wrong try (${typeof scene === 'string' ? scene : scene.id}): ${act} ${id ?? ''} — "${lines.join('" / "')}"${after}`;
      ok(label, all.every(Boolean) && !after.includes('not back'), all.every(Boolean) ? after : `heard: ${(await d.heard()).slice(h, h + 5).join(' | ')}`);
    }
    if (scene.id?.startsWith('w-attic')) {
      const hers = (await d.speakerLines()).slice(lines0).filter((l) => l.voice === 'wanda');
      ok(`… (${scene.id}) no line of Wanda's in the attic before she comes (c3WandaHere)`, hers.length === 0, hers.map((l) => l.text).join(' | '));
    }
  }
  // The phone: one line from Dad, never the chapter-2 call.
  ok('… the phone to Dad in the shower: no chapter-2 dialog', !(await said('Dad, sing with me!')));
}

// ---- the phone (§5.11) ----------------------------------------------------------------------------

/** Each contact's chapter-3 answer (Dad's by where he is), and the
 *  chapter-2 calls' first lines, which must not come. */
const PHONE3 = {
  Grandpa: 'Krrr… beep. "Hello! This is Grandpa. I\'m in India. Bye!"',
  Mum: "Mmmf… Kit? I'm SLEEPING! Bye!",
  Grandma: "Grandma? She hasn't got a mobile phone. She's got skates!",
};
const DAD3 = {
  shower: "Hello? Kit? Why are you phoning me? I'm in the shower!",
  here: 'Dad is HERE. I can talk to him!',
  practising: "La la la! Kit? I'm practising! Bye!",
};
const PHONE2 = ["I'm in the shower, Kit! What is it?", "Hello, Kit! It's Grandpa! Krrr… India… krrr…", "Kit? I'm at a bus stop! Quick!", 'Dad, sing with me!'];
const PHONE_SCENES = [
  ['c3-attic', 'shower'],
  ['c3-kitchen-wanda', 'shower'],
  ['c3-dad-out', 'here'],
  ['c3-viking', 'practising'], // Dad upstairs in the turn (P1)
  ['c3-flask', 'practising'],
  ['c3-market', 'practising'],
  ['c3-canal', 'practising'],
];

async function phoneCalls(d) {
  const { ok, mark, said, pick } = d;
  await d.start(withGame('english', { dev: 'c3-attic' }));
  for (const [scene, dad] of PHONE_SCENES) {
    await d.jump(scene);
    for (const [who, line] of [...Object.entries(PHONE3), ['Dad', DAD3[dad]]]) {
      const h = await mark();
      await d.useItem('phone');
      await pick(who);
      await d.settleAll();
      const c2 = [];
      for (const l of PHONE2) if (await said(l, h)) c2.push(l);
      const open = await d.choicesShowing();
      const good = (await said(line, h)) && !c2.length && !open;
      ok(`the phone (${scene}): ${who} — "${line}", no chapter-2 call or dialog`, good, good ? '' : `heard: ${(await d.heard()).slice(h, h + 6).join(' | ')}${open ? ' — a dialog is open' : ''}`);
    }
  }
  for (const [scene, line] of [
    ['c3-roof', 'Not now! The concert!'],
    ['c3-end', 'Shhh. Not now.'],
  ]) {
    await d.jump(scene);
    const h = await mark();
    await d.useItem('phone');
    await d.settleAll();
    const good = (await said(line, h)) && !(await d.choicesShowing());
    ok(`the phone (${scene}): "${line}", no phone book`, good, good ? '' : `heard: ${(await d.heard()).slice(h, h + 4).join(' | ')}`);
  }
}

/** From the market's developer scene (the canal not yet seen): down the
 *  steps the canal's arrival plays (Mrs Twigg seen), and back up Mr Bellows
 *  offers the chalk — the arrival hangs on c3TwiggSeen, not on a once key
 *  the scene's BASE has set. */
async function marketCanal(d) {
  const { ok, doVerb, pick } = d;
  await d.start(withGame('english', { dev: 'c3-market' }));
  await d.settleAll();
  await doVerb('use', 'steps');
  await d.settleAll();
  ok('from c3-market down the steps: the canal arrival plays (c3TwiggSeen)', (await d.room()) === 'canal' && !!(await d.flag('c3TwiggSeen')) && (await d.said('No school rules on Saturdays, Kit!')));
  await doVerb('use', 'steps');
  await d.settleAll();
  await doVerb('talkto', 'bellows');
  const list = await d.allChoices();
  ok('… back up at the market, Mr Bellows has the chalk for her', list.includes('Can I have the chalk, please?'), list.join(' | '));
  const bye = list.find((c) => /^(Bye|Er… later)/.test(c));
  if (bye) await pick(bye);
}

// ---- the spec's static checks (§9.8.9) ----------------------------------------------------------

/** gloss-clash: every English text of the game has one German. */
function glossClash() {
  const files = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.ts$/.test(f)) files.push(p);
    }
  };
  walk(SRC);
  const re = /(?:\bt\(|\bkit\(ctx,)\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3\s*[,)]/gs;
  const de = new Map();
  for (const f of files) {
    for (const m of readFileSync(f, 'utf8').matchAll(re)) {
      if (m[1] === '`' && m[2].includes('${')) continue;
      const set = de.get(m[2]) ?? new Set();
      set.add(m[4]);
      de.set(m[2], set);
    }
  }
  const clash = [...de].filter(([, s]) => s.size > 1).map(([en, s]) => `"${en}" → ${[...s].map((x) => `"${x}"`).join(' / ')}`);
  check(`gloss: one German for every English text of the game (${de.size} texts)`, clash.length === 0, clash.slice(0, 5).join(' || '));
}

// ---- run ------------------------------------------------------------------------------------

glossClash();
// C3_JOBS=<name,…> runs only those jobs (while working on one part).
const only = process.env.C3_JOBS?.split(',').map((x) => x.trim()).filter(Boolean);
const JOBS = [
  ['timing-attic', timingAttic],
  ['timing-kitchen', timingKitchen],
  ['timing-roof', timingRoof],
  ['timing-song', timingSong],
  ['timing-end', timingEnd],
  ['timing-canal', timingCanal],
  ['timing-market', timingMarket],
  ['play-spec', playthroughSpec],
  ['play-esc', playthroughEsc],
  ['turns', turnsAndLoads],
  ['dev-hints', devScenesAndHints],
  ['wrongs', wrongTries],
  ['phone', phoneCalls],
  ['market-canal', marketCanal],
].filter(([name]) => !only?.length || only.includes(name));
const limit = tabLimit(JOBS.length, 'C3_PARALLEL');
let next = 0;
await Promise.all(
  Array.from({ length: limit }, async () => {
    while (next < JOBS.length) {
      const [name, body] = JOBS[next++];
      const t0 = Date.now();
      await job(name, body);
      console.log(`  (job ${name}: ${Math.round((Date.now() - t0) / 1000)} s)`);
    }
  })
);

console.log(`\nTIMING (normal text speed, German help off; game clock / stopwatch; warn above ${SPEC_TARGET} s or ±${BAND * 100} % off the expected time, fail above ${SPEC_LIMIT} s; the spec's total / the suite's baseline):`);
for (const t of timings) {
  const [spec, before] = TIMING[t.name] ?? [null, null];
  const flag =
    (t.game === undefined ? ' NEVER ENDED' : t.game > SPEC_LIMIT ? ' FAIL' : t.game > SPEC_TARGET ? ' WARN (over 45 s)' : '') +
    (t.off ? ` WARN (${Math.round((t.game / t.exp) * 100)} % of the expected ${t.exp.toFixed(1)} s)` : '');
  console.log(`  ${t.name.padEnd(58)} ${t.game?.toFixed(1) ?? '–'} s / ${t.wall?.toFixed(1) ?? '–'} s  (spec ${spec ?? '–'} s, baseline ${before ?? '–'} s)${flag}`);
}
const unmeasured = Object.keys(TIMING).filter((k) => !timings.some((t) => t.name === k));
if (!only?.length) check('TIMING: every scene of the table measured', unmeasured.length === 0, unmeasured.join(' | '));
check('no text without its German (all tabs)', misses.size === 0, [...misses].slice(0, 6).join(' | '));
console.log(`  (the suite took ${Math.round((Date.now() - suiteT0) / 1000)} s)`);
await browser.close();
