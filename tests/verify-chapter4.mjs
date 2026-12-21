import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync, mkdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { makeSettle, tabLimit, untilClickMayAct } from './helpers.mjs';

// "Just Add Water!", chapter 4, "A Very Small Grandpa" (chapter4-spec.md
// §9.10, items 1–16): the party of three — Kit, Peanut and Number Seven —
// switched by the portrait strip and the number keys.
//
// What it checks, by §9.10 item (in brackets the region of this file that
// owns the jobs): 1 the seam from chapter 3, 2 the playthrough through the
// real UI and the allowed orders, 3 the party after each join and the
// strip's pictures, and of 12 every sign a t() toast [play]; 4 the TIMING
// of every scene and dialog stretch, and of 6 the kitchen's speakers with
// the camera at both ends of its range [timing]; 7 every hotspot with every
// character, 9 each verb's default per character [sweep]; 8 the hints:
// HINT_ROWS, the portrait click, Wanda, Grandpa, easy mode [hints]; 10 no
// dead ends, 11 saves at every turn and in every dev scene, 14 the parking
// spots, 15 switches across rooms, 16 no staging without an arrival [party].
// The harness itself checks, at the end, over every line and toast of every
// tab of every job (the post-checks): 5 every animal line starts with its
// sound and its bracket has at most 41 characters; 6 every line said while
// `c4Started` in a chapter-4 room had its speaker (voices too: chapter 4
// places them where their line belongs) inside the camera's view when it
// came up; 12 no text without its German (`engine.glossMisses` of every
// tab, and the recorder's own lookup of every line and toast, so with the
// German help off too); 13 no past form in a line heard while `c4Started`.
// Its static jobs (node only, no browser): 12 the gloss clash (one English,
// one German) over the whole English game; 13 the present-tense scan of the
// chapter-4 sources. Each job closes with: no page errors, and no line
// lost (a chapter-4 helper that warned it had nobody to say a line).
//
// How it runs (as verify-chapter3.mjs): every job runs in a tab of its own
// — a new browser context: no saves, no settings, easy mode off, German help
// off unless the job switches it on — as many side by side as the memory
// holds (`tabLimit` in helpers.mjs). What has to land at a moment of the
// game (a click in a player's turn, a key, F5/F9, Esc) is done in the page
// (`pageLib`, its `window.__t`); what a check reads afterwards comes from the
// page's notes. A scene's time is measured on the game clock; the stopwatch
// time is printed next to it. A job that throws is one FAIL with its name
// and a screenshot; a tab that crashed is reported as such.
//
// Environment: BASE_URL (the dev server; the suite adds ?game=english&dev
// itself), SHOT_DIR (failure screenshots, default tests/screenshots),
// C4_JOBS=<substring,…> (only the jobs whose name contains one of them),
// C4_PARALLEL=<n> (at most n tabs at once), C4_JOB_MS=<ms> (a job's time
// limit, default 30 minutes).
//
// ---- for the writers of the regions (the API: window.__t in the page, the
// `tab` a job gets in node) -------------------------------------------------
// A job is `{ name, run: async (tab) => … }`, its name starting with its
// region's prefix (`play-`, `timing-`, `sweep-`, `hints-`, `party-`). The
// harness opens nothing for it: start with `await tab.start('<dev scene
// id>')` (or `tab.start()` for the title's New Game). Timed steps go into
// one `tab.inPage(async (arg) => { const T = window.__t; … }, arg)` — the
// function is serialized into the page: no closures over node variables.
// A region may push self-contained functions onto PAGE_EXT (installed into
// every page after pageLib, in order: extend `window.__t` there), define
// node-side helpers and its job array; it never edits the harness or another
// region. Top-level names of the harness are taken (see HARNESS NAMES at
// the end of this comment): prefix a region's own top-level names with the
// region (PLAY_…, playX) or keep them inside its job functions.
//
// HARNESS NAMES: chromium, readFileSync, readdirSync, statSync, mkdirSync,
// join, fileURLToPath, makeSettle, tabLimit, untilClickMayAct,
// BASE, SHOT, SRC, ROOT, gameUrl, readSrc, englishFiles, suiteT0, check,
// warn, WARNINGS, ALL_LINES, ALL_TOASTS, MISSES, TAB_NAMES, MEASURED,
// TIME_LIMIT, TIME_WARN, TURN_MS, MEMBER_SPOT, C4_ROOMS, ANIMAL_SOUNDS,
// ANIMALS, ANIMALS_C4, animalProblem, PAST_ALLOW, pastWords, tTexts,
// glossClash, presentScan, PRESENT_FILES, pageLib, PAGE_EXT, CLICK, CONTROL,
// is, isText, isFlag, isRoom, near, newTab, staticTab, browser, LOST_LINE,
// HARNESS_JOBS, STATIC_JOBS, PLAY_JOBS, TIMING_JOBS, SWEEP_JOBS, HINT_JOBS,
// PARTY_JOBS, JOBS, runJob, postChecks, PREFIX, badNames, only, chosen,
// tabJobs. (TIMING is free: the timing region keeps §6.32's table under it.)

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC = join(ROOT, 'src/english/');
const SHOT = process.env.SHOT_DIR ?? join(ROOT, 'tests/screenshots');
mkdirSync(SHOT, { recursive: true });
/** The English game's URL, in developer mode: `dev` a scene id (the game
 *  starts in it after the title's click), or none (New Game); `params` more
 *  query parameters. */
const gameUrl = (dev = null, params = {}) => {
  const u = new URL(BASE);
  u.searchParams.set('game', 'english');
  u.searchParams.set('dev', dev ?? '');
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
};
/** A source file of the English game (path relative to src/english/). */
const readSrc = (rel) => readFileSync(join(SRC, rel), 'utf8');
/** Every .ts file of the English game. */
const englishFiles = () => {
  const out = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.ts$/.test(f)) out.push(p);
    }
  };
  walk(SRC);
  return out;
};

const suiteT0 = Date.now();
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
  if (!ok) process.exitCode = 1;
};
const WARNINGS = [];
const warn = (label, extra = '') => {
  WARNINGS.push(label);
  console.log(`WARN  ${label}${extra ? '  ' + extra : ''}`);
};

/** What every tab heard (the post-checks read these): each line and toast
 *  record of pageLib's recorder with `job` added; the texts each tab's
 *  engine had no German for; the tabs that ran; the stretches measured. */
const ALL_LINES = [];
const ALL_TOASTS = [];
const MISSES = [];
const TAB_NAMES = [];
const MEASURED = [];
/** §9.10.4: a stretch fails above 45 s; warns above 110 % of its table entry. */
const TIME_LIMIT = 45;
const TIME_WARN = 1.1;
/** The player's turn (c2.ts), read from the source. */
const TURN_MS = Number(/export const TURN_MS = (\d+);/.exec(readSrc('c2.ts'))?.[1]);
/** Each member's party hotspot (c4.ts c4PartyHotspots): the target of a
 *  Give, a Look or a Talk to that member. */
const MEMBER_SPOT = { player: 'c4kit', peanut: 'c4peanut', numberseven: 'c4seven' };
/** The rooms of chapter 4. */
const C4_ROOMS = ['roof', 'bedroom', 'underbed', 'attic', 'mousetown', 'kitchen'];
/** A chapter-4 helper's warning that it had nobody to say a line (c4.ts say4, voiceAt, …). */
const LOST_LINE = /^(say4|voiceAt|peanutSay4|sevenSay4|grandpaSay|kitSay):/;

// ---- §9.10.5: the animal lines --------------------------------------------------------------
const ANIMAL_SOUNDS = ['Toot', 'TOOT', 'TOOO', 'Squeak', 'SQUEAK', 'Zzz', 'A-a-a'];
/** The actors whose every line is an animal's (§1.6.5)… */
const ANIMALS = ['peanut', 'peanutonkit', 'numberseven'];
/** …and, while `c4Started`, Peanut's and Seven's voices (bedroom.ts
 *  `peanutvoice`, chapter 2's `seven` on Wanda's head): §1.6.5 has no
 *  exceptions. */
const ANIMALS_C4 = ['peanutvoice', 'seven'];
/** What is wrong with an animal line, or null. */
const animalProblem = (text) => {
  if (!ANIMAL_SOUNDS.some((p) => text.startsWith(p))) return `does not start with ${ANIMAL_SOUNDS.join('/')}`;
  for (const m of text.matchAll(/\(([^)]*)\)?/g)) if (m[1].length > 41) return `a bracket of ${m[1].length} characters (at most 41)`;
  return null;
};

// ---- §9.10.13: past forms ----------------------------------------------------------------------
/** Words that end in -ed but are no past form, each with why (built from
 *  what the game says in chapter 4: the static scan of PRESENT_FILES and the
 *  chapter-4 parts of the revisited rooms). */
const PAST_ALLOW = new Map([
  ['bed', 'a noun: "under the bed"'],
  ['red', 'a colour'],
  ['need', 'the present of "need"'],
  ['hundred', 'a number: "A pool for a hundred mice!" (kitchen)'],
  ['united', 'a name: the scoreboard\'s "MICE UNITED" (mousetown)'],
  ['worried', 'an adjective after "is": "He\'s worried about Grandpa" (c4.ts)'],
  ['closed', 'an adjective after "is": "The fridge is closed." (kitchen), "The door is closed now." (bedroom)'],
  ['tired', 'an adjective after "am": "I\'m SO tired!" (kitchen)'],
  ['continued', 'the fixed formula "To be continued!" at the end of the chapter (kitchen)'],
]);
/** The past forms in an English text: was, were, did, had (and their n't),
 *  and -ed words outside PAST_ALLOW. */
const pastWords = (text) =>
  (text.match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g) ?? []).filter((w) => {
    const lw = w.toLowerCase();
    if (/^(was|were|did|had)(n['’]t)?$/.test(lw)) return true;
    return /ed$/.test(lw) && !PAST_ALLOW.has(lw);
  });
/** The texts of the English game's t() and kit(ctx, …) calls in `file`: [english, german, line]. */
const tTexts = (file, { templates = false } = {}) => {
  const src = readFileSync(file, 'utf8');
  const re = /(?:\bt\(|\bkit\(ctx,)\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3\s*[,)]/gs;
  const out = [];
  for (const m of src.matchAll(re)) {
    if (m[1] === '`' && m[2].includes('${') && !templates) continue;
    out.push([m[2].replace(/\$\{[^}]*\}/g, ' '), m[4], src.slice(0, m.index).split('\n').length]);
  }
  return out;
};
/** §9.10.12: gloss-clash — every English text of the game has one German. */
function glossClash(tab) {
  const de = new Map();
  for (const f of englishFiles()) {
    for (const [en, g] of tTexts(f)) {
      const set = de.get(en) ?? new Set();
      set.add(g);
      de.set(en, set);
    }
  }
  const clash = [...de].filter(([, s]) => s.size > 1);
  for (const [en, s] of clash) console.log(`    "${en}" → ${[...s].map((x) => `"${x}"`).join(' / ')}`);
  tab.ok(`§9.10.12 gloss: one German for every English text of the game (${de.size} texts)`, clash.length === 0, `${clash.length} with more than one`);
}
/** The chapter-4 sources the present-tense scan reads (§9.10.13). */
const PRESENT_FILES = ['c4.ts', 'rooms/underbed.ts', 'rooms/mousetown.ts', 'art/underbed.ts', 'art/mousetown.ts'];
function presentScan(tab) {
  const hits = [];
  let n = 0;
  for (const rel of PRESENT_FILES) {
    for (const [en, , line] of tTexts(join(SRC, rel), { templates: true })) {
      n++;
      const w = pastWords(en);
      if (w.length) hits.push(`src/english/${rel}:${line}: ${w.join(', ')} in "${en}"`);
    }
  }
  for (const h of hits) console.log(`    ${h}`);
  tab.ok(`§9.10.13 present tense: no past form in the ${n} English texts of ${PRESENT_FILES.join(', ')}`, hits.length === 0, `${hits.length} hits`);
}

// ---- in the page: the recorder and the timed input -----------------------------------------
// What has to happen at a moment of the game (a player's turn is 6 s of
// game time) is done in the page, in the frame the game reaches it, never
// across a round trip to the browser (one can take seconds with every tab
// busy on a 4-core machine): `pageLib` is installed into every page of a tab
// before the game's own scripts run (page.addInitScript). From the frame the
// room scene comes up it records every line (with its German, its speaker
// and where the speaker stood in the picture), every toast, the scene clock
// and its notes; and it offers `window.__t`: input dispatched as the browser
// would (mouse events on the canvas at a game point, keys on the window,
// which Phaser reads the same way), waits on the game clock, and the steps
// of a jump, a switch, a verb on a hotspot, a give, a quick save and load.
// A check runs its timed steps in one `page.evaluate` with these, and reads
// what happened from the notes afterwards.

/** Installed into every page of a tab (see above). Self-contained. */
function pageLib() {
  const E = () => window.__engine;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  /** Flags noted when they change: chapter 4's. */
  const WATCH = /^(c4|chapter4Done$|once:c4|once:word)/;

  // ---- the recorder ----
  // Lines: the room scene's own Phaser event for each new text object (only
  // listened to). Each line record: { i, text, de (its German, null for none
  // needed), noGerman (the game has no German for it), room, active, c4
  // (c4Started then), scene (a scene ran), t (game ms), w (stopwatch ms),
  // frame (the game frame) } and,
  // once its speaker is known (the actor holding it as its `speech`) and two
  // frames have been drawn with it: { who, voice (a bodiless voice actor),
  // seen, x, y (the speaker's feet in the view), view {w, h}, box {top,
  // bottom} (its sprite in the view), inView, alive (the line still up),
  // pan (the camera taken by a scene), zoom, roomNow }. Toasts: the UI
  // scene's toast(), wrapped (it still shows them): { i, text, de, noGerman,
  // room, active, c4, t, w }. Notes (`window.__rec`, each with t and w):
  // busy/idle, scene/noscene, room (currentRoom), built (the room scene's
  // room), active (the active member), party (its order), state (a new
  // game state: a load), flag {f, v} (chapter 4's flags), act (the player's
  // actions), sel (verb|item), menu, dialog, choices, text {text, i}, gone
  // {text, i}, toast {text}, click (the suite's own stamp).
  const install = () => {
    if (window.__lines) return true;
    const e = E(), rs = e?.roomScene, ui = e?.uiScene;
    if (!rs?.sys?.events || !ui || !e.state) return false;
    const L = (window.__lines = []);
    window.__heard = [];
    window.__glossed = [];
    window.__toasts = [];
    window.__rec = [];
    const R = { t: 0, frame: 0, busy: null, scene: null, room: null, built: null, active: null, party: null, state: null, flags: {}, seeded: false, act: null, sel: null, menu: null, dialog: null, choices: null };
    const push = (x) => window.__rec.push({ ...x, t: R.t, w: performance.now() });
    window.__stamp = () => push({ k: 'click' });
    window.__clock = () => R.t;
    window.__frame = () => R.frame;
    const german = (text) => {
      try {
        return e.glossLookup ? e.glossLookup(text) : null;
      } catch {
        return undefined;
      }
    };
    rs.sys.events.on('addedtoscene', (o) => {
      if (o.type !== 'Text' || !o.text) return;
      const s = e.state;
      if (o.style?.fontStyle === 'italic') {
        window.__glossed.push({ text: o.text, room: s.currentRoom });
        return;
      }
      const text = o.text;
      const g = text === '▼' ? null : german(text);
      const l = {
        i: L.length, text, de: g ?? null, noGerman: g === undefined, room: s.currentRoom, active: s.activeChar, c4: !!s.getFlag('c4Started'),
        scene: !!e.busy && !e.interruptible, t: R.t, w: performance.now(), frame: R.frame, who: null, voice: false, seen: false,
      };
      // The speaker: the actor holding the line as its `speech` (assigned once
      // `add.text` has returned, so looked for a moment later — or, if the
      // line goes at once, as it goes: dismissSpeech destroys it before it
      // lets go of it).
      const speaker = () => [...rs.actors.values()].find((x) => x.speech === o) ?? null;
      const name = (a) => {
        if (!a || l.who) return;
        l.who = a.def.id;
        l.voice = a.def.textureSet === 'voice';
      };
      L.push(l);
      window.__heard.push(text);
      push({ k: 'text', text, i: l.i });
      o.once('destroy', () => {
        if (text !== '▼') name(speaker());
        push({ k: 'gone', text, i: l.i });
      });
      if (text === '▼') return;
      queueMicrotask(() => {
        const a = speaker();
        if (!a) return;
        name(a);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const cam = rs.cameras.main, v = cam.worldView, b = a.sprite.getBounds();
            l.seen = true;
            l.x = Math.round(a.x - v.x);
            l.y = Math.round(a.y - v.y);
            l.view = { w: Math.round(v.width), h: Math.round(v.height) };
            l.box = { top: Math.round(b.y - v.y), bottom: Math.round(b.bottom - v.y) };
            l.inView = l.x >= 0 && l.x <= l.view.w && l.box.bottom > 0 && l.box.top < l.view.h;
            l.alive = !!o.active;
            l.pan = !!rs.cameraReleased;
            l.zoom = cam.zoom;
            l.roomNow = e.state.currentRoom;
          })
        );
      });
    });
    const orig = ui.toast;
    ui.toast = function (message) {
      try {
        const s = e.state, g = german(message);
        window.__toasts.push({ i: window.__toasts.length, text: message, de: g ?? null, noGerman: g === undefined, room: s.currentRoom, active: s.activeChar, c4: !!s.getFlag('c4Started'), t: R.t, w: performance.now() });
        push({ k: 'toast', text: message });
      } catch {
        /* the recorder never stops a toast */
      }
      return orig.call(this, message);
    };
    rs.game.events.on('step', (_time, delta) => {
      R.t += delta;
      R.frame++;
      const s = e.state;
      if (s !== R.state) {
        if (R.state) push({ k: 'state' });
        R.state = s;
      }
      const busy = e.busy, scene = e.busy && !e.interruptible, r = s.currentRoom, built = rs.roomDef?.id ?? null;
      if (busy !== R.busy) push({ k: (R.busy = busy) ? 'busy' : 'idle' });
      if (scene !== R.scene) push({ k: (R.scene = scene) ? 'scene' : 'noscene' });
      if (r !== R.room) push({ k: 'room', room: (R.room = r) });
      if (built !== R.built) push({ k: 'built', room: (R.built = built) });
      if (s.activeChar !== R.active) push({ k: 'active', id: (R.active = s.activeChar) });
      const party = s.party.join(',');
      if (party !== R.party) push({ k: 'party', v: (R.party = party) });
      const fl = s.flags;
      for (const k in fl) {
        if (!WATCH.test(k) || fl[k] === R.flags[k]) continue;
        if (R.seeded) push({ k: 'flag', f: k, v: fl[k] });
        R.flags[k] = fl[k];
      }
      for (const k in R.flags) {
        if (k in fl || R.flags[k] === undefined) continue;
        push({ k: 'flag', f: k, v: undefined });
        R.flags[k] = undefined;
      }
      R.seeded = true;
      const sel = `${e.selectedVerb ?? ''}|${e.pendingItem ?? ''}`;
      if (e.playerActs !== R.act) push({ k: 'act', v: (R.act = e.playerActs) });
      if (sel !== R.sel) push({ k: 'sel', v: (R.sel = sel) });
      if (e.menuOpen !== R.menu) push({ k: 'menu', v: (R.menu = e.menuOpen) });
      if (e.dialogMode !== R.dialog) push({ k: 'dialog', v: (R.dialog = e.dialogMode) });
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
    /** Each member's party hotspot (c4.ts c4PartyHotspots). */
    MEMBER_SPOT: { player: 'c4kit', peanut: 'c4peanut', numberseven: 'c4seven' },
    frame: raf,
    /** The game clock (Engine.gameTime): the one turns and ambients run on. */
    now: () => E().gameTime,
    idle: () => !E().busy && !E().dialogMode,
    /** Nothing runs (or, `choices`, a dialog waits for a choice), and a real click would act. */
    settled: (choices = false) => {
      const e = E();
      return ((!e.busy && !e.dialogMode) || (choices && e.choicesShowing)) && e.clickMayAct;
    },
    /** A room fade runs (a cross-room switch, a jump, a door). */
    fading: () => {
      const f = E()?.roomScene?.fadeRect;
      return !!f && f.alpha > 0.001;
    },
    heard: () => window.__heard ?? [],
    said: (line, since = 0) => T.heard().slice(since).some((l) => (typeof line === 'string' ? l === line : line.test(l))),
    count: (line, since = 0) => T.heard().slice(since).filter((l) => (typeof line === 'string' ? l === line : line.test(l))).length,
    lines: (since = 0) => (window.__lines ?? []).slice(since),
    toasts: (since = 0) => (window.__toasts ?? []).slice(since),
    notes: (since = 0) => (window.__rec ?? []).slice(since),
    /** Where the records are now: pass to `since`. */
    mark: () => ({ lines: (window.__lines ?? []).length, toasts: (window.__toasts ?? []).length, notes: (window.__rec ?? []).length }),
    /** The lines, toasts and notes since `mark`. */
    since: (m) => ({ lines: T.lines(m.lines), toasts: T.toasts(m.toasts), notes: T.notes(m.notes) }),
    lastSkip: 0,
    /** Skip the showing line (as helpers.mjs skipLine), at most every 150 ms,
     *  and never one that has not been drawn for three frames yet (its
     *  speaker's place is read two frames after it came up). */
    skip() {
      const e = E(), last = window.__lines?.[window.__lines.length - 1];
      if (last && (window.__frame?.() ?? 0) - last.frame < 3) return;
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
     *  running (lines not skipped). */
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
    /** Until nothing has run for `ms` of game time (no scene, no dialog, no
     *  fade, a click would act), playing out whatever starts meanwhile (its
     *  lines skipped with `skip`); returns at once when a dialog offers its
     *  choices. Throws after `max` ms of game time. */
    async quiet(ms = 1500, { skip = true, max = 180000 } = {}) {
      let since = null;
      await T.must(
        () => {
          const e = E();
          if (e.choicesShowing && e.clickMayAct) return true;
          if (!T.settled() || T.fading()) {
            since = null;
            if (skip) T.skip();
            return false;
          }
          if (since === null) since = T.now();
          return T.now() - since >= ms;
        },
        `it never got quiet (${Math.round(max / 1000)} s of game time): ${E().state.currentRoom}, busy ${E().busy}`,
        { ms: max }
      );
    },
    /** A mouse click at a game point (960×600), dispatched on the canvas as
     *  the browser does for a real one. */
    tap(x, y) {
      const c = document.querySelector('canvas'), b = c.getBoundingClientRect();
      const cx = b.left + (x / 960) * b.width, cy = b.top + (y / 600) * b.height;
      const o = { clientX: cx, clientY: cy, screenX: cx, screenY: cy, bubbles: true, cancelable: true, composed: true, view: window, button: 0 };
      c.dispatchEvent(new MouseEvent('mousemove', { ...o, buttons: 0 }));
      c.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }));
      c.dispatchEvent(new MouseEvent('mouseup', { ...o, buttons: 0 }));
    },
    /** A key press on the window, where Phaser's keyboard listens: F1, F2,
     *  F4, F5, F9, Escape, Tab, Space, '.', a digit '1'…'9' (the party's
     *  keys) or a letter (the verbs' keys, G for the German help). */
    key(name) {
      const KC = { F1: 112, F2: 113, F4: 115, F5: 116, F9: 120, Escape: 27, Tab: 9, Space: 32, ' ': 32, '.': 190 };
      const digit = /^[0-9]$/.test(name), letter = /^[a-z]$/i.test(name);
      const code = KC[name] ?? (digit ? 48 + Number(name) : letter ? name.toUpperCase().charCodeAt(0) : null);
      if (code == null) throw new Error(`no key "${name}"`);
      const codeName = digit ? `Digit${name}` : letter ? `Key${name.toUpperCase()}` : name === ' ' || name === 'Space' ? 'Space' : name === '.' ? 'Period' : name;
      const key = name === 'Space' ? ' ' : name;
      for (const type of ['keydown', 'keyup']) {
        const ev = new KeyboardEvent(type, { key, code: codeName, keyCode: code, which: code, bubbles: true, cancelable: true });
        if (ev.keyCode !== code) Object.defineProperty(ev, 'keyCode', { get: () => code });
        if (ev.which !== code) Object.defineProperty(ev, 'which', { get: () => code });
        window.dispatchEvent(ev);
      }
    },
    /** Note the suite's timed click (`measure`'s CLICK). */
    stamp: () => window.__stamp?.(),
    /** Whether a screen point (in the 960×450 picture) is clear of the UI
     *  drawn over the room: the gear and the portrait strip. */
    clearOfUi(sx, sy) {
      if (sx > 790 && sy < 50) return false;
      const n = E().uiScene?.portraitFrames?.length ?? 0;
      return !(n >= 2 && sy < 62 && sx < 12 + n * 52 + 4);
    },
    /** Where to click a hotspot now: a point where the room's own hit test
     *  finds it (and no other party member is under it), on screen if
     *  possible, clear of the characters, near its middle. Null if the
     *  hotspot isn't there. { x, y (room), sx, sy (screen), onScreen }. */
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
      const member = hs.actor && e.state.party.includes(hs.actor) ? hs.actor : null;
      const mateAt = (p) => {
        try {
          return rs.partyMemberAt(p)?.def.id ?? null;
        } catch {
          return null;
        }
      };
      const others = rs.roomDef.hotspots
        .filter((h) => h.actor && h.id !== id && shown(h))
        .map((h) => rs.actors.get(h.actor)?.sprite.getBounds())
        .filter(Boolean);
      const step = Math.max(2, Math.min(bx.w, bx.h) / 14);
      let best = null;
      for (let y = bx.y + 1; y < bx.y + bx.h; y += step) {
        for (let x = bx.x + 1; x < bx.x + bx.w; x += step) {
          if (rs.hotspotAt({ x, y })?.id !== id) continue;
          // A click on a party member goes to them first (RoomScene
          // partyMemberAt): never there, unless it is that member's own hotspot.
          const mate = mateAt({ x, y });
          if (member ? mate !== member : mate) continue;
          const sx = x - c.scrollX, sy = y - c.scrollY;
          const onScreen = sx > 6 && sx < 954 && sy > 6 && sy < 444 && T.clearOfUi(sx, sy);
          const clear = Math.min(80, ...others.map((b) => Math.max(b.x - x, x - b.right, b.y - y, y - b.bottom)));
          const score = (onScreen ? 0 : 1e6) - clear * 100 + Math.hypot(x - mid.x, y - mid.y);
          if (!best || score < best.score) best = { x, y, sx, sy, onScreen, score };
        }
      }
      return best;
    },
    /** Where to click a party member who is not active (to switch to them by
     *  a click in the room): a point where RoomScene.partyMemberAt finds
     *  them, on screen if possible. Null if they aren't in this room. */
    mateSpot(id) {
      const e = E(), rs = e.roomScene, c = rs.cameras.main, a = rs.actors.get(id);
      if (!a || id === e.state.activeChar || e.state.chars[id]?.room !== e.state.currentRoom) return null;
      const b = a.sprite.getBounds();
      let best = null;
      for (let y = b.y + 2; y < b.bottom; y += 4) {
        for (let x = b.x + 2; x < b.right; x += 4) {
          if (rs.partyMemberAt({ x, y })?.def.id !== id) continue;
          const sx = x - c.scrollX, sy = y - c.scrollY;
          const onScreen = sx > 6 && sx < 954 && sy > 6 && sy < 444 && T.clearOfUi(sx, sy);
          const score = (onScreen ? 0 : 1e6) + Math.hypot(x - a.x, y - (b.y + b.bottom) / 2);
          if (!best || score < best.score) best = { x, y, sx, sy, onScreen, score };
        }
      }
      return best;
    },
    /** Free floor on screen near a room point (no hotspot, no member there),
     *  at least 50 px clear of the characters with a hotspot if there is such a point. */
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
          if (sx < 20 || sx > 940 || sy < 20 || sy > 444 || !T.clearOfUi(sx, sy)) continue;
          if (!rs.walkArea.contains(p) || rs.hotspotAt(p) || rs.partyMemberAt(p)) continue;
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
     *  sure the room took it (its interaction count moved; `stamp`: note it
     *  as the suite's timed click). Returns the point. */
    async room(point, label, { stamp = false } = {}) {
      for (let k = 0; k < 4; k++) {
        await T.must(() => T.idle() && !E().choicesShowing && E().clickMayAct && !T.fading(), `no moment to click (${label})`, { ms: 60000 });
        const p = point();
        if (!p) throw new Error(`nothing to click (${label}) in the ${E().state.currentRoom} as ${E().state.activeChar}`);
        if (p.onScreen === false) throw new Error(`not on screen (${label})`);
        const s0 = E().roomScene.interactionSeq;
        if (stamp) T.stamp();
        T.tap(p.sx, p.sy);
        if (await T.until(() => E().roomScene.interactionSeq !== s0, { ms: 1500 })) return p;
      }
      throw new Error(`the room never took the click (${label})`);
    },
    /** Click a hotspot as it is (the selected verb or item, else its default). */
    hotspot: (id, opts) => T.room(() => T.spot(id), id, opts),
    /** Click free floor near a room point. */
    floor: (x, y, opts) => T.room(() => T.floorNear(x, y), `floor near ${x},${y}`, opts),
    /** Until the camera has not moved for three frames (at most 3 s). */
    async camStill() {
      let last = null, still = 0;
      await T.until(() => {
        const c = E().roomScene.cameras.main, now = `${Math.round(c.scrollX)},${Math.round(c.scrollY)}`;
        still = now === last ? still + 1 : 0;
        last = now;
        return still >= 3;
      }, { ms: 3000 });
    },
    /** Walk the player to a room point the picture may not show yet (a
     *  scrolling room), click by click as far as the picture shows. */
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
    /** Walk the player to (near) a room point and wait until the walk is over. */
    async walkTo(x, y) {
      await T.walkFar(x, y);
      await T.must(() => T.settled(), `the walk to ${x},${y} never ended`, { ms: 60000, skip: true });
    },
    /** Bring hotspot `id` on screen (walking the active member towards it in
     *  a scrolling room); returns its spot. */
    async reveal(id) {
      const e = E();
      for (let k = 0; k < 10; k++) {
        await T.must(() => !!T.spot(id), `no hotspot "${id}" in the ${E().state.currentRoom} (as ${E().state.activeChar})`, { ms: 5000 });
        await T.camStill();
        const p = T.spot(id);
        if (p?.onScreen) return p;
        if (!p) continue;
        const rs = e.roomScene, c = rs.cameras.main, me = rs.actors.get(e.state.activeChar);
        await T.floor(p.x > c.scrollX + 480 ? c.scrollX + 900 : c.scrollX + 60, me.y);
        await T.must(() => T.settled(), `the walk towards "${id}" never ended`, { ms: 60000, skip: true });
      }
      throw new Error(`could not bring "${id}" on screen`);
    },
    /** Pick a verb from the grid. */
    async verb(id) {
      for (let k = 0; k < 4; k++) {
        if (E().selectedVerb === id && !E().pendingItem) return;
        await T.must(() => T.idle() && E().clickMayAct, `no moment to pick the verb ${id}`, { ms: 60000 });
        const b = E().uiScene.verbTexts.get(id).getBounds();
        T.tap(b.centerX, b.centerY);
        if (await T.until(() => E().selectedVerb === id && !E().pendingItem, { ms: 1500 })) return;
      }
      throw new Error(`could not select the verb ${id}`);
    },
    /** Click an item's inventory slot (leafing through the pages). */
    async slot(id) {
      for (let k = 0; k < 8; k++) {
        const e = E(), ui = e.uiScene, n = ui.invSlots.length, i = e.state.inventory.indexOf(id);
        if (i < 0) throw new Error(`no ${id} in the inventory of ${e.state.activeChar}: ${e.state.inventory.join(',')}`);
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
    /** The dialog choices on screen (this page of them). */
    choices: () =>
      E().uiScene.choiceContainer.list.filter((o) => o.type === 'Text' && o.visible && o.text.startsWith('● ')).map((o) => o.text.slice(2)),
    /** Pick a dialog choice by its English text (leafing through the pages;
     *  `stamp`: note the click as the suite's timed click). */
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
    /** A verb (with an item, or null) on a hotspot through the real UI: the
     *  hotspot brought on screen, the verb, the item's slot, the hotspot.
     *  `wait` (default): until what it started is over (`skip`: its lines
     *  skipped; a dialog's choices end the wait); `stamp`: the hotspot
     *  click is the suite's timed click. Returns the lines, toasts and notes
     *  since just before the hotspot click. */
    async act(verb, item, target, { stamp = false, wait = true, skip = true } = {}) {
      const e = E();
      const what = `${verb}${item ? ' ' + item : ''} → ${target}`;
      await T.must(() => T.settled() && !E().menuOpen && !T.fading(), `no moment for "${what}"`, { ms: 90000, skip: true });
      await T.reveal(target);
      await T.verb(verb);
      if (item) {
        await T.slot(item);
        if (e.pendingItem !== item) throw new Error(`"${what}": ${item} was not taken in hand (used at once?)`);
      }
      const m = T.mark();
      await T.hotspot(target, { stamp });
      if (wait) await T.must(() => T.settled(true) && !T.fading(), `"${what}": what it started never ended`, { ms: 240000, skip });
      return T.since(m);
    },
    verbOn: (verb, id, opts) => T.act(verb, null, id, opts),
    useOn: (item, id, opts) => T.act('use', item, id, opts),
    /** Give `item` to party member `member` (an actor id) in this room. */
    give: (item, member, opts) => T.act('give', item, T.MEMBER_SPOT[member] ?? member, opts),
    /** The active member's id. */
    active: () => E().state.activeChar,
    /** The party as the game holds it: { party (order = strip = keys),
     *  active, room (the active member's), roomShown (the room scene's),
     *  chars: { id: { room, pos (stored, rounded), facing, inventory, live
     *  (the actor in the shown room: { x, y, facing, texture, visible }, or
     *  null) } } }. The active member's stored pos is where they last
     *  stood when stored (a switch, a save); `live` is where they stand. */
    partyState() {
      const e = E(), s = e.state, rs = e.roomScene;
      const chars = {};
      for (const id of Object.keys(s.chars)) {
        const c = s.chars[id], a = rs.actors.get(id);
        const live = a && c.room === rs.roomDef?.id ? { x: Math.round(a.x), y: Math.round(a.y), facing: a.facing, texture: a.sprite.texture.key, visible: a.sprite.visible } : null;
        chars[id] = { room: c.room, pos: c.pos ? { x: Math.round(c.pos.x), y: Math.round(c.pos.y) } : null, facing: c.facing ?? null, inventory: [...(c.inventory ?? [])], live };
      }
      return { party: [...s.party], active: s.activeChar, room: s.currentRoom, roomShown: rs.roomDef?.id ?? null, chars };
    },
    /** The portrait strip (UIScene.rebuildPartyBar): { visible, members: [{
     *  id, key ('1'…), active, highlighted (the green frame), box {x,y,w,h}
     *  and center {x,y} in game coordinates, texture (the picture's key,
     *  `<set>-front-idle-0`, or null for a letter), letter, icon (the
     *  picture's box), fits (inside the frame) }] }. */
    strip() {
      const e = E(), ui = e.uiScene, bar = ui.partyBar, frames = ui.portraitFrames ?? [];
      const objs = bar?.list ?? [];
      const r = (v) => Math.round(v * 10) / 10;
      return {
        visible: !!bar?.visible && frames.length > 0,
        members: frames.map(({ id, frame }, i) => {
          const b = frame.getBounds(), cx = b.x + b.width / 2;
          const icon = objs.find((o) => o.type === 'Image' && Math.abs(o.x - cx) < 1);
          const letter = objs.find((o) => o.type === 'Text' && Math.abs(o.x - cx) < 1);
          const ib = icon?.getBounds();
          return {
            id, key: String(i + 1), active: id === e.state.activeChar, highlighted: frame.strokeColor === 0x7dff7a,
            box: { x: r(b.x), y: r(b.y), w: r(b.width), h: r(b.height) }, center: { x: r(cx), y: r(b.y + b.height / 2) },
            texture: icon?.texture?.key ?? null, letter: letter?.text ?? null, icon: ib ? { x: r(ib.x), y: r(ib.y), w: r(ib.width), h: r(ib.height) } : null,
            fits: !ib || (ib.x >= b.x - 0.5 && ib.right <= b.right + 0.5 && ib.y >= b.y - 0.5 && ib.bottom <= b.bottom + 0.5),
          };
        }),
      };
    },
    /** Switch to party member `id` as the player does: `by` 'portrait' (a
     *  click on their picture in the strip), 'key' (their number key) or
     *  'room' (a click on them in the room, no verb chosen). Waits for a
     *  moment nothing runs (lines skipped with `skip`), then until the
     *  switch is done (a cross-room switch: the fade over and the new room
     *  in), then `quiet` ms of game time with nothing running (0: none; what
     *  the arrival starts plays out, lines skipped). Returns partyState(). */
    async switchTo(id, { by = 'portrait', quiet = 700, skip = true } = {}) {
      const s = () => E().state;
      const i = s().party.indexOf(id);
      if (i < 0) throw new Error(`"${id}" is not in the party (${s().party.join(', ')})`);
      if (s().activeChar === id) throw new Error(`"${id}" is the active member already`);
      const to = s().chars[id].room;
      for (let k = 0; k < 4 && s().activeChar !== id; k++) {
        await T.must(() => T.settled() && !E().menuOpen && !T.fading(), `no moment to switch to ${id}`, { ms: 90000, skip });
        if (by === 'key') T.key(String(i + 1));
        else if (by === 'portrait') {
          const p = T.strip().members.find((m) => m.id === id);
          if (!p) throw new Error(`no portrait of ${id} in the strip`);
          T.tap(p.center.x, p.center.y);
        } else if (by === 'room') {
          if (E().selectedVerb || E().pendingItem) throw new Error(`switch to ${id} by a click in the room: a verb or an item is chosen`);
          const p = T.mateSpot(id);
          if (!p?.onScreen) throw new Error(`${id} is not to be clicked in the ${s().currentRoom}${p ? ' (off screen)' : ''}`);
          T.tap(p.sx, p.sy);
        } else throw new Error(`switchTo: no way "${by}"`);
        await T.until(() => s().activeChar === id, { ms: 1500 });
      }
      if (s().activeChar !== id) throw new Error(`the switch to ${id} (by ${by}) never happened`);
      await T.must(() => E().roomScene.roomDef?.id === to && !T.fading(), `the switch to ${id}: the ${to} never came up`, { ms: 30000 });
      if (quiet) await T.quiet(quiet, { skip });
      return T.partyState();
    },
    /** A click on the active member's own portrait (GameContent.onPortraitClick:
     *  c4Hint), played out (lines skipped with `skip`). Returns { took (it
     *  started something), lines, toasts, notes } since the click; a "next"
     *  toast is queued by c4Toast and can come up to ~6 s later (read it
     *  with since(mark) after a wait). */
    async hint({ skip = true } = {}) {
      const e = E(), id = e.state.activeChar;
      const p = T.strip().members.find((m) => m.id === id);
      if (!p) throw new Error('no portrait strip (a party of one?)');
      await T.must(() => T.settled() && !e.menuOpen && !T.fading(), 'no moment for the portrait click', { ms: 90000, skip });
      const m = T.mark();
      T.tap(p.center.x, p.center.y);
      const took = await T.until(() => E().busy || T.lines(m.lines).length > 0, { ms: 1500 });
      if (took) await T.must(() => T.settled(true), 'the portrait click: what it started never ended', { ms: 120000, skip });
      return { took, ...T.since(m) };
    },
    /** A click on member `id`'s portrait: the active member's own → hint();
     *  another's → switchTo(id, { by: 'portrait' }). */
    portrait: (id, opts = {}) => (id === E().state.activeChar ? T.hint(opts) : T.switchTo(id, { ...opts, by: 'portrait' })),
    /** c4.ts and dev.ts: the game's own module instances (Vite serves one per URL). */
    async c4() {
      return (T._c4 ??= await import('/src/english/c4.ts'));
    },
    async dev() {
      return (T._dev ??= await import('/src/english/dev.ts'));
    },
    /** The "What now?" row (c4.ts c4Row): { id ('R1'…, 'ALL'), who, open (every open row's id) }. */
    async row() {
      const c4 = await T.c4(), s = E().state, r = c4.c4Row(s);
      return { id: r.id, who: c4.rowWho(s, r), open: c4.C4_ROWS.filter((x) => x.open(s)).map((x) => x.id) };
    },
    /** The arrival c4Enter is about to read (c4.ts peekArrival), or null. */
    async arrival() {
      return (await T.c4()).peekArrival();
    },
    /** A developer scene: one of the game's (by id), or one built here: `{
     *  id, from?: '<a dev scene's id>' (its flags and party), flags?: [dev.ts
     *  constants by name ('C4_FREE', 'C4_FRESH', …) and objects], party?: {
     *  active, members: [DevPartyMember] } (replaces the party), active?:
     *  '<id>', put?: { '<id>': { room?, entry?, pos?, facing?, items? } }
     *  (changes members of the party) }`. Its flags go on top of `from`'s, else
     *  dev.ts BASE; a flag missing from BASE throws. Its room is the active
     *  member's. */
    async scene(def) {
      const e = E();
      if (typeof def === 'string') return e.devScenes.find((x) => x.id === def) ?? null;
      const dev = await T.dev();
      const base = def.from ? e.devScenes.find((x) => x.id === def.from) : null;
      if (def.from && !base) throw new Error(`no developer scene ${def.from}`);
      const parts = (def.flags ?? []).map((p) => {
        if (typeof p !== 'string') return p;
        if (!(p in dev)) throw new Error(`dev.ts has no ${p}`);
        return dev[p];
      });
      const flags = Object.assign({}, base ? base.flags : dev.BASE, ...parts);
      for (const k of Object.keys(flags)) if (!(k in dev.BASE)) throw new Error(`scene ${def.id}: the flag "${k}" is missing from BASE in dev.ts`);
      const party = JSON.parse(JSON.stringify(def.party ?? base?.party ?? null));
      if (!party) throw new Error(`scene ${def.id}: no party (give \`from\` or \`party\`)`);
      if (def.active) party.active = def.active;
      for (const [id, patch] of Object.entries(def.put ?? {})) {
        const m = party.members.find((x) => x.id === id);
        if (!m) throw new Error(`scene ${def.id}: ${id} is not in the party`);
        Object.assign(m, patch);
        if ('entry' in patch && !('pos' in patch)) delete m.pos;
      }
      const active = party.active ?? party.members[0].id;
      const lead = party.members.find((m) => m.id === active);
      if (!lead) throw new Error(`scene ${def.id}: the active member ${active} is not in the party`);
      return { id: def.id ?? 'adhoc', label: def.id ?? 'adhoc', room: lead.room, flags, party };
    },
    /** Jump to a developer scene (by id or as `scene` builds one): waits
     *  until nothing runs (lines skipped), jumps (engine.devJump: the party
     *  exactly as the scene names it), waits until its room is in and the
     *  fade over, then `quiet` ms of game time with nothing running (what the
     *  room starts by itself plays out, lines skipped with `skip`; 0: return
     *  at once — a turn the room gives on entry is still open then; a turn's
     *  rest comes after TURN_MS, so pass TURN_MS + 2000 to have it played).
     *  Returns { id, room, active }. */
    async jump(def, { quiet = 1500, skip = true } = {}) {
      const e = E();
      const sc = await T.scene(def);
      const id = sc?.id ?? def;
      if (!sc) throw new Error(`no developer scene ${id}`);
      await T.must(() => T.settled() && !e.menuOpen && !T.fading(), `the jump to ${id}: the scene before never ended`, { ms: 90000, skip: true });
      if (!(await e.devJump(sc))) throw new Error(`the jump to ${id} was refused (${e.canSaveOrLoadNow ? 'devSceneOk refused it: see the console' : 'a scene or dialog runs'})`);
      await T.must(() => e.roomScene?.roomDef?.id === sc.room && e.state.currentRoom === sc.room && !T.fading(), `the jump to ${id} never arrived`, { ms: 30000 });
      if (quiet) await T.quiet(quiet, { skip });
      return { id, room: sc.room, active: e.state.activeChar };
    },
    /** Esc through what runs now (a cutscene, not a walk, not a dialog: its
     *  lines skipped) until nothing has run for 1.5 s of game time or a
     *  dialog offers its choices. Returns how many times Esc was pressed. */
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
     *  nothing runs (the frame the turn handed over at its end opens).
     *  Returns mark(). */
    async turnAfter(line, since = 0) {
      await T.must(() => T.said(line, since), `"${line}" was never said`, { ms: 120000, skip: true });
      await T.must(() => T.settled(), `the scene after "${line}" never ended`, { ms: 120000, skip: true });
      return T.mark();
    },
    /** Quick save (F5) and quick load (F9) as the player does it: first
     *  (`settle`) until nothing runs, lines skipped. Throws unless both took
     *  effect — F5 wrote the quick slot anew, F9 put a new game state in
     *  place and rebuilt the room (a new actor for the active member) — then
     *  waits until the loaded room is in and, `quiet` > 0, quiet. Returns {
     *  before, after } (partyState() before F5 and after the load). */
    async saveLoad({ settle = true, quiet = 0, skip = true } = {}) {
      const when = () => E().listSaves()[0]?.when ?? null;
      if (settle) await T.must(() => T.settled() && !E().menuOpen && !T.fading(), 'F5: the scene before never ended', { ms: 90000, skip: true });
      if (!E().canSaveOrLoadNow) throw new Error('F5: a scene runs (the turn was over)');
      const before = T.partyState();
      const when0 = when();
      T.key('F5');
      await T.must(() => when() !== when0, 'F5 saved nothing (the quick slot is unchanged)', { ms: 3000 });
      await T.wait(600);
      if (!E().canSaveOrLoadNow) throw new Error('F9: a scene runs (the turn was over)');
      const pre = { state: E().state, player: E().roomScene.actors.get(E().state.activeChar) };
      T.key('F9');
      await T.must(() => {
        const e = E(), player = e.roomScene.actors.get(e.state.activeChar);
        return e.state !== pre.state && !!player && player !== pre.player;
      }, 'F9 loaded nothing (the game state and the room are the old ones)', { ms: 15000 });
      await T.must(() => E().roomScene.roomDef?.id === E().state.currentRoom && !T.fading(), 'F9: the loaded room never came up', { ms: 30000 });
      if (quiet) await T.quiet(quiet, { skip });
      return { before, after: T.partyState() };
    },
    /** Open (true) or close (false) the options menu with the gear. */
    async menu(open) {
      const b = E().uiScene.optionsButton.getBounds();
      T.tap(b.centerX, b.centerY);
      await T.must(() => E().menuOpen === open, `the options menu did not ${open ? 'open' : 'close'}`, { ms: 3000 });
    },
    /** Flags and line counts since `since`, now. */
    snap(flags = [], lines = [], since = 0) {
      const e = E();
      return {
        flags: Object.fromEntries(flags.map((k) => [k, e.state.getFlag(k) ?? null])),
        said: Object.fromEntries(lines.map((l) => [l, T.count(l, since)])),
        busy: e.busy, room: e.state.currentRoom, active: e.state.activeChar, choices: e.choicesShowing, sel: `${e.selectedVerb ?? ''}|${e.pendingItem ?? ''}`,
      };
    },
    /** Wait until the game is up: the first room built, the recorder in. */
    async started(ms = 180000) {
      const w0 = performance.now();
      while (!(E()?.roomScene?.roomDef && window.__lines)) {
        if (performance.now() - w0 > ms) throw new Error('the game never started');
        await raf();
      }
    },
  };
  window.__t = T;
}

/** More page-side code from the regions: self-contained functions, each
 *  installed into every page after pageLib, in this order (page.addInitScript).
 *  They may add to `window.__t`. */
const PAGE_EXT = [];

// Note matchers for `measure` (and for reading notes).
const CLICK = 'click';
const CONTROL = 'control';
const is = (k) => (x) => x.k === k;
const isText = (text) => (x) => x.k === 'text' && (typeof text === 'string' ? x.text === text : text.test(x.text));
const isFlag = (f) => (x) => x.k === 'flag' && x.f === f && !!x.v;
const isRoom = (r) => (x) => x.k === 'room' && x.room === r;
/** Two points within `d` px of each other (both given). */
const near = (a, b, d = 2) => !!a && !!b && Math.abs(a.x - b.x) <= d && Math.abs(a.y - b.y) <= d;

// ---- a tab and its helpers ---------------------------------------------------------------------

let browser = null;

/** A job's tab: a new browser context (nothing saved, no settings), one page. */
async function newTab(name) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  const page = await context.newPage();
  await page.addInitScript(pageLib);
  for (const f of PAGE_EXT) await page.addInitScript(f);
  const tab = { name, page, context, errors: [], lost: [], crashed: false, pages: [] };
  page.on('pageerror', (e) => tab.errors.push(e.message));
  page.on('console', (m) => {
    const text = m.text();
    if (m.type() === 'error') tab.errors.push(text);
    else if (m.type() === 'warning') {
      if (text.startsWith('lang.ts')) tab.errors.push(text);
      else if (LOST_LINE.test(text)) tab.lost.push(`${text} (${tab.pages.length ? 'page ' + (tab.pages.length + 1) : 'the first page'})`);
    }
  });
  page.on('crash', () => {
    tab.crashed = true;
  });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms) => page.waitForTimeout(ms);
  const until = async (fn, ms = 10000, every = 150) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(every)) if (await fn()) return true;
    return !!(await fn());
  };
  const roomUp = () => ev(() => !!window.__engine?.roomScene?.roomDef && !!window.__engine.state.currentRoom).catch(() => false);
  /** The records of the page shown now (and its engine's misses). */
  const pageData = () =>
    ev(() => ({ url: location.href, lines: window.__lines ?? [], toasts: window.__toasts ?? [], misses: [...(window.__engine?.glossMisses ?? [])] })).catch(() => null);
  const gatherPage = async () => {
    const d = await pageData();
    if (d && (d.lines.length || d.toasts.length || d.misses.length)) tab.pages.push(d);
  };
  let box = null;
  const click = (x, y) => page.mouse.click(box.x + (x / 960) * box.width, box.y + (y / 600) * box.height);
  const inPage = (fn, arg) => page.evaluate(fn, arg);
  /** The notes, read after the game's next frame (the recorder notes once a frame). */
  const notes = (since = 0) => ev((since) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r((window.__rec ?? []).slice(since))))), since);
  const clock = () => ev(() => window.__clock?.() ?? 0);

  Object.assign(tab, {
    ev, inPage, wait, until, click,
    ok: (label, good, extra = '') => check(`[${name}] ${label}`, good, extra),
    warn: (label, extra = '') => warn(`[${name}] ${label}`, extra),
    settle: makeSettle(page, { stopAtChoices: true, interval: 200 }),
    settleAll: makeSettle(page, { interval: 200 }),
    untilClickMayAct: (ms) => untilClickMayAct(page, ms),
    url: gameUrl,
    /** Open the game and start it from the title: `target` a dev scene id
     *  (the game starts in it), a full URL, or null (New Game). `plan(arg)`:
     *  timed steps run in the page from before the start click on (begin it
     *  with `await window.__t.started()`); its result is returned. Without a
     *  plan: until the recorder is in and nothing has run for 1.5 s. */
    async start(target = null, plan = null, arg = undefined) {
      const url = typeof target === 'string' && target.includes('://') ? target : gameUrl(target);
      await gatherPage();
      for (let k = 0; k < 3; k++) {
        await page.goto(url, { timeout: 90000 });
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
          await page.waitForFunction(() => !!window.__lines && !!window.__t, null, { polling: 'raf', timeout: 30000 });
          if (planned) {
            const r = await planned;
            if (r.err) throw r.err;
            return r.v;
          }
          await inPage(() => window.__t.quiet(1500));
          return null;
        }
      }
      throw new Error(`the game never started at ${url}`);
    },
    jump: (def, opts) => inPage(({ def, opts }) => window.__t.jump(def, opts), { def, opts }),
    flag: (k) => ev((k) => window.__engine.state.getFlag(k) ?? null, k),
    room: () => ev(() => window.__engine.state.currentRoom),
    /** The active member's inventory, or member `id`'s. */
    inv: (id = null) => ev((id) => [...(id ? window.__engine.state.chars[id]?.inventory ?? [] : window.__engine.state.inventory)], id),
    active: () => ev(() => window.__engine.state.activeChar),
    partyState: () => ev(() => window.__t.partyState()),
    strip: () => ev(() => window.__t.strip()),
    row: () => ev(() => window.__t.row()),
    arrival: () => ev(() => window.__t.arrival()),
    switchTo: (id, opts) => inPage(({ id, opts }) => window.__t.switchTo(id, opts), { id, opts }),
    portrait: (id, opts) => inPage(({ id, opts }) => window.__t.portrait(id, opts), { id, opts }),
    hint: (opts) => inPage((opts) => window.__t.hint(opts), opts),
    verbOn: (verb, id, opts) => inPage(({ verb, id, opts }) => window.__t.verbOn(verb, id, opts), { verb, id, opts }),
    useOn: (item, id, opts) => inPage(({ item, id, opts }) => window.__t.useOn(item, id, opts), { item, id, opts }),
    give: (item, member, opts) => inPage(({ item, member, opts }) => window.__t.give(item, member, opts), { item, member, opts }),
    hotspot: (id, opts) => inPage(({ id, opts }) => window.__t.hotspot(id, opts), { id, opts }),
    floor: (x, y, opts) => inPage(({ x, y, opts }) => window.__t.floor(x, y, opts), { x, y, opts }),
    walkTo: (x, y) => inPage(({ x, y }) => window.__t.walkTo(x, y), { x, y }),
    pick: (text, opts) => inPage(({ text, opts }) => window.__t.pick(text, opts), { text, opts }),
    quiet: (ms, opts) => inPage(({ ms, opts }) => window.__t.quiet(ms, opts), { ms, opts }),
    saveLoad: (opts) => inPage((opts) => window.__t.saveLoad(opts), opts),
    /** Records of the page shown now: lines, toasts (each from index `since`). */
    lines: (since = 0) => ev((since) => (window.__lines ?? []).slice(since), since),
    toasts: (since = 0) => ev((since) => (window.__toasts ?? []).slice(since), since),
    notes,
    /** Every line of this tab, the pages it has left included. */
    allLines: async () => [...tab.pages.flatMap((p) => p.lines), ...((await pageData())?.lines ?? [])],
    mark: () => ev(() => window.__t.mark()),
    since: (m) => ev((m) => window.__t.since(m), m),
    heard: () => ev(() => window.__heard ?? []),
    said: async (line, since = 0) => (await tab.heard()).slice(since).some((l) => (typeof line === 'string' ? l === line : line.test(l))),
    lastLines: async (n = 5) => (await tab.heard().catch(() => [])).slice(-n).join(' | '),
    clock,
    /** `ms` of game time (a busy machine does not shorten it). */
    async gameWait(ms) {
      const t0 = await clock();
      await until(async () => (await clock()) - t0 >= ms, ms * 4 + 10000, 100);
    },
    /** Until `fn()` holds, for at most `ms` of game time; `skip`: skip lines meanwhile. */
    async untilGame(fn, ms, { skip = false } = {}) {
      const t0 = await clock();
      const wallEnd = Date.now() + ms * 6 + 30000;
      while (Date.now() < wallEnd) {
        if (await fn()) return true;
        if ((await clock()) - t0 >= ms) break;
        if (skip) await ev(() => window.__engine.busy && !window.__engine.interruptible && window.__engine.events.emit('skipLine'));
        await wait(100);
      }
      return !!(await fn());
    },
    /** Time a stretch from the notes since index `since` (mark().notes):
     *  from the first note `from` matches (CLICK: the suite's last stamped
     *  click before the first line after it) to the first one after it that
     *  `to` matches (CONTROL: nothing runs, and nothing starts within a
     *  second; or a dialog's choices up). Waits, lines not skipped, up to
     *  `ms` of stopwatch time. Fails above TIME_LIMIT (45 s), warns above
     *  TIME_WARN × `expect` (the TIMING table's seconds). Returns { game,
     *  wall, start, end } (seconds; note indexes) or null. */
    async measure(label, since, from = CLICK, to = CONTROL, { expect = null, ms = 300000 } = {}) {
      let span = null;
      await until(
        async () => {
          const evs = await notes(since);
          const now = await clock();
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
      const over = !!span && expect != null && span.game > expect * TIME_WARN;
      MEASURED.push({ job: name, label, game: span?.game, wall: span?.wall, expect, over });
      tab.ok(
        `timing: ${label} at most ${TIME_LIMIT} s`,
        !!span && span.game <= TIME_LIMIT,
        span ? `(${span.game.toFixed(1)} s on the game clock, ${span.wall.toFixed(1)} s by the stopwatch; table ${expect ?? '–'} s)` : '(never ended)'
      );
      if (over) tab.warn(`timing: ${label} over ${Math.round(TIME_WARN * 100)} % of the table's ${expect} s`, `(${span.game.toFixed(1)} s)`);
      return span;
    },
    /** A screenshot into SHOT_DIR: chapter4-<job>-<label>.png. */
    shot: (label) => page.screenshot({ path: join(SHOT, `chapter4-${name}-${label}.png`) }).catch(() => {}),
    /** The end of the job (the runner calls it): the records go to the post-checks. */
    async close() {
      if (!tab.crashed) await gatherPage();
      for (const p of tab.pages) {
        ALL_LINES.push(...p.lines.map((l) => ({ ...l, job: name })));
        ALL_TOASTS.push(...p.toasts.map((l) => ({ ...l, job: name })));
        for (const m of p.misses) MISSES.push({ job: name, text: m });
      }
      TAB_NAMES.push(name);
      tab.ok('no page errors', tab.errors.length === 0, tab.errors.slice(0, 6).join(' | '));
      tab.ok('no line lost (no chapter-4 helper warned that its speaker was not there)', tab.lost.length === 0, tab.lost.slice(0, 6).join(' | '));
      await context.close().catch(() => {});
    },
  });
  tab.check = tab.ok;
  return tab;
}

/** A static job's tab: checks only. */
function staticTab(name) {
  const tab = {
    name,
    ok: (label, good, extra = '') => check(`[${name}] ${label}`, good, extra),
    warn: (label, extra = '') => warn(`[${name}] ${label}`, extra),
    async close() {},
  };
  tab.check = tab.ok;
  return tab;
}

// ---- the static jobs (node only) -----------------------------------------------------------------

const STATIC_JOBS = [
  { name: 'static-gloss', browser: false, run: async (tab) => glossClash(tab) },
  { name: 'static-present', browser: false, run: async (tab) => presentScan(tab) },
];

// ---- the harness's own job: the API at work on the real game ---------------------------------------

const HARNESS_JOBS = [
  {
    name: 'harness-sample',
    run: async (tab) => {
      // A fresh tab, Kit alone at the parcel.
      await tab.start('c4-parcel');
      const fresh = await tab.ev(() => {
        const e = window.__engine;
        return { speed: e.textSpeed, gloss: e.glossOn, easy: e.easyMode, hold: e.holdLines, quick: e.listSaves()[0], room: e.state.currentRoom, active: e.state.activeChar };
      });
      tab.ok('start c4-parcel: Kit in the bedroom; a fresh tab (normal text speed, German help off, easy mode off, no quick save)', fresh.speed === 0.35 && !fresh.gloss && !fresh.easy && !fresh.hold && fresh.quick === null && fresh.room === 'bedroom' && fresh.active === 'player', JSON.stringify(fresh));
      const solo = await tab.strip();
      tab.ok('a party of one: no portrait strip', !solo.visible, JSON.stringify(solo));

      // Open + the parcel through the real UI (S2 plays, its lines skipped).
      const open = await tab.verbOn('open', 'parcel');
      tab.ok('Open + the parcel (verbOn): c4ParcelOpen set (a note), the opening said', open.notes.some(isFlag('c4ParcelOpen')) && (await tab.flag('c4ParcelOpen')) === true && open.lines.length >= 3, `${open.lines.length} lines: ${open.lines.slice(0, 3).map((l) => l.text).join(' | ')}`);

      // c4-dark: Peanut under the bed, Kit in the bedroom; key 1 → Kit, the portrait → Peanut.
      await tab.jump('c4-dark');
      const p0 = await tab.partyState();
      tab.ok('jump c4-dark: the party [player, peanut], Peanut active under the bed, Kit in the bedroom', p0.party.join() === 'player,peanut' && p0.active === 'peanut' && p0.roomShown === 'underbed' && p0.chars.player.room === 'bedroom' && !!p0.chars.peanut.live, JSON.stringify(p0));
      const s0 = await tab.strip();
      tab.ok("the strip: two portraits in party order, Peanut's highlighted, each a picture inside its 46 px box", s0.visible && s0.members.map((m) => m.id).join() === 'player,peanut' && s0.members.every((m) => m.texture && m.fits && m.box.w === 46 && m.highlighted === m.active) && s0.members[1].active, JSON.stringify(s0.members));
      const k = await tab.switchTo('player', { by: 'key' });
      tab.ok('key 1: Kit active in the bedroom; Peanut stays under the bed where he stood (±2 px)', k.active === 'player' && k.roomShown === 'bedroom' && k.chars.peanut.room === 'underbed' && near(k.chars.peanut.pos, p0.chars.peanut.live) && near(k.chars.player.live, p0.chars.player.pos), JSON.stringify(k));
      const p = await tab.switchTo('peanut', { by: 'portrait' });
      tab.ok("Peanut's portrait: Peanut active under the bed again; Kit stays in the bedroom where she stood (±2 px)", p.active === 'peanut' && p.roomShown === 'underbed' && p.chars.player.room === 'bedroom' && near(p.chars.player.pos, k.chars.player.live) && near(p.chars.peanut.live, p0.chars.peanut.live), JSON.stringify(p));

      // c4-handover: all three in the bedroom, Seven active with the capsule:
      // Give + capsule + Kit, timed (a stamped click, `measure`).
      await tab.jump('c4-handover');
      const h0 = await tab.partyState();
      const m = await tab.mark();
      await tab.give('xxl', 'player', { stamp: true, wait: false });
      const span = await tab.measure('harness sample: Seven gives Kit the capsule', m.notes, CLICK, CONTROL, { expect: 12 });
      const give = await tab.since(m);
      const h1 = await tab.partyState();
      const thanks = give.lines.find((l) => l.text === "Thank you, Seven! You're the BEST.");
      tab.ok('Give + the capsule + Kit (Seven active, all three in the bedroom): Kit thanks Seven and holds it', h0.active === 'numberseven' && !!thanks && thanks.who === 'player' && h1.chars.player.inventory.includes('xxl') && !h1.chars.numberseven.inventory.includes('xxl') && !!span, give.lines.map((l) => `${l.who}: ${l.text}`).join(' | '));

      // A click on the active member's own portrait: a hint.
      const row = await tab.row();
      const hint = await tab.hint();
      tab.ok(`a click on Seven's own portrait (row ${row.id}, ${row.who}'s): a line`, hint.took && hint.lines.length > 0, hint.lines.map((l) => `${l.who}: ${l.text}`).join(' | '));

      // Quick save and load (F5, F9): the same party.
      const mt = await tab.mark();
      const { before, after } = await tab.saveLoad();
      const same = (id) => {
        const a = before.chars[id], b = after.chars[id];
        const at = id === before.active ? near(a.live, b.live) : near(a.pos, b.pos);
        return a.room === b.room && a.inventory.join() === b.inventory.join() && at;
      };
      tab.ok('F5 and F9: the same party, active member, rooms, inventories and places (±2 px)', before.party.join() === after.party.join() && before.active === after.active && after.roomShown === before.roomShown && before.party.every(same), JSON.stringify({ before, after }));
      await tab.untilGame(async () => (await tab.since(mt)).toasts.length >= 2, 5000);
      const toasts = (await tab.since(mt)).toasts;
      tab.ok('the toasts are recorded (F5 and F9 each show one), each with its German', toasts.length >= 2 && toasts.every((x) => x.de && !x.noGerman), toasts.map((x) => `${x.text} / ${x.de}`).join(' | '));
    },
  },
];

// ======== BEGIN REGION play (owner: writer-play) ========
// §9.10 items 1 (the seam), 2 (the playthrough through the real UI, then
// the allowed orders), 3 (the party after each join, the strip's pictures,
// every portrait in its box) and the sign toasts of 12 (every sign a t()
// toast). Job names start with `play-`.
const PLAY_JOBS = [];
// ======== END REGION play ========

// ---- between the regions play and timing (keep this line) ----

// ======== BEGIN REGION timing (owner: writer-timing) ========
// §9.10 items 4 (the TIMING table of §6.32, kept here as TIMING: every
// scene and dialog stretch on the game clock, German help off;
// `tab.measure` fails above 45 s and warns above 110 % of the `expect` it
// is given) and 6 (the speakers in the kitchen with the camera at both
// ends of its range before the scene starts; the post-check judges every
// chapter-4 line). Job names start with `timing-`.
const TIMING_JOBS = [];
// ======== END REGION timing ========

// ---- between the regions timing and sweep (keep this line) ----

// ======== BEGIN REGION sweep (owner: writer-sweep) ========
// §9.10 items 7 (every hotspot with every character in each dev scene:
// every verb, Give of every carried item to every member; fail on any
// chapter-1–3 line, any Kit line said by an animal, an exception) and 9
// (each verb's default for each character, Kit's defaults back outside
// chapter 4). Job names start with `sweep-`.
const SWEEP_JOBS = [];
// ======== END REGION sweep ========

// ---- between the regions sweep and hints (keep this line) ----

// ======== BEGIN REGION hints (owner: writer-hints) ========
// §9.10 item 8 (HINT_ROWS: the row §4.3 chooses for every dev scene and
// every member as the active one; no row open before its step; the
// portrait click's thought or switch line and "next" toast; Wanda's and
// Grandpa's helper lines; easy mode's easy line). Job names start with
// `hints-`.
const HINT_JOBS = [];
// ======== END REGION hints ========

// ---- between the regions hints and party (keep this line) ----

// ======== BEGIN REGION party (owner: writer-party) ========
// §9.10 items 10 (no dead ends), 11 (saves at every turn of §6.33 and in
// every dev scene), 14 (the parking spots), 15 (switches across rooms, by
// portrait and by key) and 16 (no staging without an arrival). Job names
// start with `party-`.
//
// The page side (`window.__t.party`, PAGE_EXT below) adds a spy: every
// ScriptContext method and getter notes the function names on its call
// stack while a check listens (so a chapter-1–3 helper that runs at all is
// seen by name, §9.7), every room's `onExit` is wrapped to compare the
// party before and after it, and every `c4Hooks.enter[room]` notes the
// arrival `c4Enter` handed it. It reads c4.ts through `import()` in the
// page, which is the game's own instance only while the dev server has served
// no edited file (else the game's imports carry `?t=…`): `install` checks that
// the rooms' hooks are registered in it and stops the job if not. The
// machine is shared: switches, jumps and loads go through P.switchTo/jump/
// saveLoad, which give a room 150 s more than the harness's 30 s to come up
// (noted at the end of the job), and node-side calls through partyIn, which
// ends a job whose tab crashed at once. The jobs:
//   party-park-a/-b      item 14: every dev scene × room, each member on
//                        every parking spot in all four facings; Wanda's
//                        live kitchen spot
//   party-switch-a/-b    item 15: four placements that cover the 20
//                        directions between the five rooms, by portrait
//                        and by key
//   party-arrival        item 16: c4-drop as it is and with Seven on the
//                        lift point and Peanut on the stairs' foot: the
//                        jump, a switch to each, a load; then two real
//                        arrivals (the Green Lift, the banister), each
//                        followed by a load, a switch away and back and a
//                        jump; every run watched TURN_MS + 1 s past quiet
//   party-saves-scenes   item 11: F5/F9 in every dev scene
//   party-saves-turns    item 11: F5/F9 in every turn of §6.33 (c4Kind:
//                        S14 still comes after the load)
//   party-deadends-1..3  item 10: every member of every dev scene switches
//                        in, walks to its row's hotspot (which must be
//                        shown, and the walk must end on its walkTo) and
//                        leaves
//   party-items          item 10: c4Items mends what is with nobody; the
//                        capsule never reaches the leaf with Seven
// Wherever a job plays a scene or a staged arrival (saves-turns, deadends,
// arrival), the members who are not active and that it moved are judged
// where it left them (P.liveCheck, §4.5); every room hook notes
// peekArrival() in and after it (item 16: null after every c4Enter); every
// dialog P.calm leaves is logged, and a goodbye that changed a chapter-4
// flag fails.

/** The rooms each member can be in (§4.5). */
const PARTY_ROOMS = {
  bedroom: ['player', 'peanut', 'numberseven'],
  underbed: ['peanut', 'numberseven'],
  attic: ['player', 'numberseven'],
  mousetown: ['numberseven'],
  kitchen: ['player', 'peanut', 'numberseven'],
};
const PARTY_NAME = { player: 'Kit', peanut: 'Peanut', numberseven: 'Seven' };
/** Each member's own kitchen job (§4.2 step 15): once it is done, that
 *  member's kitchen exits refuse until `chapter4Done` (§4.5 G, H). */
const PARTY_JOB = { player: 'c4Table', peanut: 'c4Chair', numberseven: 'c4Napkins' };
/** The turns of §6.33 (c2.ts turnOpen keys). */
const PARTY_TURN_KEYS = ['c4Open', 'c4Jump', 'c4Switch', 'c4Light', 'c4Arrive', 'c4Kind', 'c4Ball', 'c4Reunion', 'c4JobsCall', 'c4PresentCall', 'c4Book', 'c4Hook'];
/** The turns §6.33 gives again on entry (the others teach once, or the
 *  ambient `kindMeet` plays their rest later): after a load they are open. */
const PARTY_TURN_AGAIN = ['c4Jump', 'c4Arrive', 'c4Ball', 'c4Reunion', 'c4JobsCall', 'c4PresentCall', 'c4Book', 'c4Hook'];

// ---- item 14: what each member needs to click, per room and state -------------------------------
// `who`: the members whose step (§4.2) or way out (§1.4, §4.5) is this
// hotspot; `f`/`n`: the flags that must be set / unset for the step to be
// the next one; `holds`: [item, member] who must carry it. A member parked
// on a spot fails when the centre of a hotspot that ANOTHER member of the
// party needs (in that state) lies in its sprite bounds + 6 px (RoomScene
// partyMemberAt's test: a click there switches to the parked member).
// `spec`: also named by the room's own parking rule (§2.2: "none of their
// inflated sprite bounds holds the centre of underbed, mousehole, floorlamp
// or lamp"; §2.6: "… of partybox, plates4, gchair, dropshine, leaf4 or
// pipe4") — checked for every member on every PARKING spot in every state,
// shown or not. A party hotspot (`c4kit`, …) is the Give step to that
// member; its centre is that member's sprite on each of its own spots.
// Left out on purpose: hotspots that only answer with a look or a wrong
// try (the Lego brick, the sock, the boxes, …) — no step needs them — and
// Mouse Town: only Seven ever goes there, so no other member can need a
// hotspot he parks on (§2.5).
const PARTY_NEED = {
  bedroom: [
    { id: 'door', who: ['player', 'peanut', 'numberseven'], why: 'the way to the kitchen' },
    { id: 'doorleaf', who: ['player', 'peanut', 'numberseven'], why: 'the open door: the same way' },
    { id: 'ladder', who: ['player', 'numberseven'], why: 'the way to the attic' },
    { id: 'hatch', who: ['player', 'numberseven'], why: 'the hatch: the ladder' },
    { id: 'underbed', who: ['peanut', 'numberseven'], spec: true, why: 'the way under the bed (§2.2)' },
    { id: 'underbed', who: ['player'], n: ['c4Lamp'], why: 'steps 2–3: Use peanut / the lamp with it' },
    { id: 'mousehole', who: ['numberseven'], spec: true, why: 'the way to Mouse Town (§2.2)' },
    { id: 'mousehole', who: ['peanut'], f: ['c4RefNeeded'], n: ['c4MarbleIn'], why: 'steps 9 and 11 (the toot, the marble)' },
    { id: 'mousehole', who: ['player'], f: ['c4BallWanted'], n: ['c4MarbleIn'], why: 'step 11 with Kit holding the marble' },
    { id: 'floorlamp', who: [], spec: true, why: '§2.2' },
    { id: 'lamp', who: ['player'], f: ['c4GrandpaLost'], n: ['c4Lamp'], spec: true, why: 'step 3: the desk lamp (§2.2)' },
    { id: 'parcel', who: ['player'], n: ['c4GrandpaLost'], why: 'step 1 (R1, R2)' },
    { id: 'bed', who: ['player'], n: ['c4Lamp'], why: 'steps 2–3: Use peanut / the lamp with the bed' },
    { id: 'c4kit', who: ['peanut', 'numberseven'], why: 'steps 5 and 13: Give the phone / the capsule to Kit' },
    { id: 'c4peanut', who: ['player'], why: 'step 13: Kit gives the capsule to Peanut' },
  ],
  underbed: [
    { id: 'out', who: ['peanut', 'numberseven'], why: 'the way out to the bedroom' },
    { id: 'hole', who: ['numberseven'], why: "Seven's way to Mouse Town" },
    { id: 'hole', who: ['peanut'], f: ['c4RefNeeded'], n: ['c4MarbleIn'], why: 'steps 9 and 11' },
    { id: 'bob', who: ['peanut'], f: ['c4Lamp'], n: ['c4GrandpaFound'], why: 'step 4' },
    { id: 'phone4', who: ['peanut'], n: ['c4PhoneFound'], why: 'step 5' },
    { id: 'marble', who: ['peanut'], f: ['c4BallWanted'], n: ['c4MarbleIn'], why: 'step 11' },
    { id: 'kiteye', who: ['peanut'], holds: ['phone', 'peanut'], why: "step 5: the phone to Kit's eye" },
  ],
  attic: [
    { id: 'hatch', who: ['player', 'numberseven'], why: 'the way down to the bedroom' },
    { id: 'mousetown', who: ['numberseven'], why: "the mouse corner: Seven's way to Mouse Town" },
    { id: 'tray', who: ['player'], n: ['c4SlotEmpty'], why: 'step 6 (R10)' },
    { id: 'micesign', who: ['player'], f: ['c4SlotEmpty'], n: ['c4SignRead'], why: 'step 6 (R11)' },
    { id: 'c4kit', who: ['numberseven'], why: 'step 13: Seven gives Kit the capsule' },
  ],
  kitchen: [
    { id: 'stairs', who: ['player', 'peanut', 'numberseven'], why: 'the way up to the bedroom' },
    { id: 'frontdoor', who: ['player', 'peanut', 'numberseven'], why: 'the front door' },
    { id: 'partybox', who: ['numberseven'], f: ['c4Jobs'], n: ['c4Napkins'], spec: true, why: 'J3 (§2.6)' },
    { id: 'plates4', who: ['player'], f: ['c4Jobs'], n: ['c4Table'], spec: true, why: 'J1 (§2.6)' },
    { id: 'table', who: ['player'], f: ['c4Jobs'], n: ['c4Table'], why: 'J1: Use the table' },
    { id: 'gchair', who: ['peanut'], f: ['c4Jobs'], n: ['c4Chair'], spec: true, why: 'J2 (§2.6)' },
    { id: 'dropshine', who: ['peanut'], f: ['c4Jobs'], n: ['c4Grown'], spec: true, why: 'step 16: UNDER the leaf (§2.6)' },
    { id: 'leaf4', who: ['numberseven', 'peanut'], f: ['c4Jobs'], n: ['c4Grown'], spec: true, why: 'step 16: the climb / UNDER (§2.6)' },
    { id: 'pipe4', who: ['numberseven'], f: ['c4Jobs'], n: ['c4Grown'], spec: true, why: 'step 16: the climb (§2.6)' },
    { id: 'drop4', who: ['numberseven', 'peanut'], f: ['c4Jobs'], n: ['c4Grown'], why: 'step 16: its walkTo is UNDER' },
    { id: 'grandma', who: ['peanut'], f: ['c4GrandpaFound'], n: ['c4GrandmaKnows'], why: 'step 14 (R24, R25)' },
    { id: 'c4kit', who: ['peanut', 'numberseven'], why: 'Give the capsule / the phone to Kit' },
    { id: 'c4peanut', who: ['player'], why: 'Kit gives the capsule to Peanut' },
  ],
};
/** Rooms item 14 checks (Mouse Town left out: see above). */
const PARTY_PARK_ROOMS = ['bedroom', 'underbed', 'attic', 'kitchen'];

// ---- item 10: a row's hotspot, the way out ------------------------------------------------------
/** The hotspot of each row's step (§4.2), per room: [room, hotspot id or
 *  null (the step needs no hotspot there)]; '*kit' / '*peanut' is the room
 *  that member is in (a Give). Rows not listed need no hotspot (a phone
 *  call R12, a turn R13/R32/R33, everybody's R26 in the kitchen). */
const PARTY_ROW_HS = {
  R1: [['bedroom', 'parcel']],
  R2: [['bedroom', 'parcel']],
  R3: [['bedroom', 'bed']],
  R4: [['underbed', null]],
  R5: [['bedroom', 'lamp'], ['bedroom', 'bed']],
  R6: [['underbed', 'bob']],
  R7: [['bedroom', null]],
  R8: [['underbed', 'phone4']],
  R9: [['underbed', 'kiteye'], ['bedroom', 'c4kit']],
  R10: [['attic', 'tray']],
  R11: [['attic', 'micesign']],
  R14: [['mousetown', 'gate']],
  R15: [['mousetown', 'coach']],
  R16: [['underbed', 'hole'], ['bedroom', 'mousehole']],
  R17: [['mousetown', 'coach']],
  R18: [['underbed', 'hole'], ['bedroom', 'mousehole']],
  R19: [['mousetown', 'coach']],
  R20: [['mousetown', 'coach']],
  R21: [['mousetown', 'coach']],
  R22: [['*kit', 'c4kit']],
  R23: [['*peanut', 'c4peanut']],
  R24: [['kitchen', 'grandma']],
  R25: [['kitchen', 'grandma']],
  R26: [['kitchen', null]],
  R27: [['kitchen', 'plates4']],
  R28: [['kitchen', 'gchair']],
  R29: [['kitchen', 'partybox']],
  R30: [['kitchen', 'dropshine']],
  R31: [['kitchen', 'pipe4']],
};
/** The way from a room towards another (§1.4); '*': any other room. */
const PARTY_ROUTE = {
  bedroom: { kitchen: 'door', attic: 'ladder', underbed: 'underbed', mousetown: 'mousehole' },
  underbed: { mousetown: 'hole', '*': 'out' },
  attic: { mousetown: 'mousetown', '*': 'hatch' },
  mousetown: { kitchen: 'lift', attic: 'atticstairs', '*': 'tunnel' },
  kitchen: { '*': 'stairs' },
};
/** Each member's ways out of each room, in the order tried (§1.4). */
const PARTY_EXITS = {
  bedroom: { player: ['door', 'ladder'], peanut: ['door', 'underbed'], numberseven: ['mousehole', 'door'] },
  underbed: { peanut: ['out'], numberseven: ['out', 'hole'] },
  attic: { player: ['hatch'], numberseven: ['hatch', 'mousetown'] },
  mousetown: { numberseven: ['tunnel', 'atticstairs', 'lift'] },
  kitchen: { player: ['stairs'], peanut: ['stairs'], numberseven: ['stairs'] },
};
/** Where each exit leads (the room the member must be in afterwards). */
const PARTY_EXIT_TO = {
  bedroom: { door: 'kitchen', ladder: 'attic', underbed: 'underbed', mousehole: 'mousetown' },
  underbed: { out: 'bedroom', hole: 'mousetown' },
  attic: { hatch: 'bedroom', mousetown: 'mousetown' },
  mousetown: { tunnel: 'bedroom', atticstairs: 'attic', lift: 'kitchen' },
  kitchen: { stairs: 'bedroom' },
};

// ---- item 15: four placements, every direction ---------------------------------------------------
/** Kit, Peanut and Seven in three different rooms each (from c4-scrum's
 *  state: all three in the party, no scene due), facings off their
 *  defaults so a lost facing shows. T1–T4 together cover all ten room
 *  pairs: AU AM UM · KB KU BU · AK AB (KB) · BM KM (B bedroom, U under the
 *  bed, A attic, M Mouse Town, K kitchen). */
const PARTY_TRIANGLES = [
  { id: 'T1', put: { player: { room: 'attic', entry: 'hatch', facing: 'left' }, peanut: { room: 'underbed', entry: 'front', facing: 'right' }, numberseven: { room: 'mousetown', pos: { x: 940, y: 410 }, facing: 'right' } } },
  { id: 'T2', put: { player: { room: 'kitchen', pos: { x: 525, y: 425 }, facing: 'up' }, peanut: { room: 'bedroom', pos: { x: 330, y: 436 }, facing: 'left' }, numberseven: { room: 'underbed', entry: 'front', facing: 'left' } } },
  { id: 'T3', put: { player: { room: 'attic', entry: 'hatch', facing: 'down' }, peanut: { room: 'kitchen', pos: { x: 440, y: 436 }, facing: 'up' }, numberseven: { room: 'bedroom', pos: { x: 500, y: 436 }, facing: 'right' } } },
  { id: 'T4', put: { player: { room: 'bedroom', pos: { x: 600, y: 440 }, facing: 'left' }, peanut: { room: 'kitchen', pos: { x: 440, y: 436 }, facing: 'left' }, numberseven: { room: 'mousetown', entry: 'attic', facing: 'left' } } },
];
/** From Kit: to Peanut, Seven, Kit, Seven, Peanut, Kit — all six directions of a placement. */
const PARTY_ORDER = ['peanut', 'numberseven', 'player', 'numberseven', 'peanut', 'player'];

// ---- item 11: the turns of §6.33 ------------------------------------------------------------------
/** How to be in each turn: a dev scene (`def`, by id or built from one —
 *  the room gives the turn again on entry), or a scene played to it
 *  (`setup`). `rest`: the flag its rest sets; `again`: §6.33 gives it again
 *  on entry, so after a load it is open and its rest plays after a click. */
const PARTY_TURNS = [
  { key: 'c4Open', setup: 'seam', again: false, why: 'S1, from the roof window' },
  { key: 'c4Jump', def: { id: 'turn c4Jump', from: 'c4-parcel', flags: [{ c4ParcelOpen: true }] }, rest: 'c4GrandpaLost', again: true },
  { key: 'c4Switch', setup: 'switch', again: false, why: 'S4, after D1 in c4-lost' },
  { key: 'c4Light', setup: 'gap', again: false, why: 'S5, Peanut under the bed the first time' },
  { key: 'c4Arrive', def: 'c4-arrive', rest: 'c4SevenFree', again: true },
  { key: 'c4Kind', setup: 'kind', again: false, why: "S13, c4Arrive's rest" },
  { key: 'c4Ball', def: { id: 'turn c4Ball', from: 'c4-marble', active: 'numberseven', flags: [{ 'once:c4BallTold': false }] }, rest: 'once:c4BallTold', again: true },
  { key: 'c4Reunion', def: { id: 'turn c4Reunion', from: 'c4-grandma', flags: [{ c4CodeOn: true, c4GrandmaSaw: true }] }, rest: 'c4GrandmaKnows', again: true },
  { key: 'c4JobsCall', def: 'c4-jobs', rest: 'c4Jobs', again: true },
  { key: 'c4PresentCall', def: 'c4-present', rest: 'c4Present', again: true },
  { key: 'c4Book', def: { id: 'turn c4Book', from: 'c4-present', flags: [{ c4Present: true }] }, rest: 'c4BookShown', again: true },
  { key: 'c4Hook', def: { id: 'turn c4Hook', from: 'c4-present', flags: [{ c4Present: true, c4BookShown: true }] }, rest: 'chapter4Done', again: true },
];

// ---- item 16: the staging an arrival may start, and nothing else --------------------------------
/** Every line the kitchen's arrival staging can say (§6.31's climb
 *  outcomes, the banister slide S27, F1, Grandma's wipe-your-feet). */
const PARTY_STAGED = /With a capsule\? I need my paws|Nice view!|waters MY watering can|Not yet! Grandma's party first|Am I big\?|Cold! On my head|On my head\. Not on the capsule|The drop!|A new drop is coming|Wipe your feet|Wheee|The plant! In the KITCHEN|ONE drop on the leaf|her BIG watering can|POP/;

// ---- the page side: window.__t.party ---------------------------------------------------------------
PAGE_EXT.push(function partyLib() {
  const E = () => window.__engine;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  /** §9.7's chapter-1–3 arrival helpers: none may run in chapter 4. */
  const FORBIDDEN = ['upStairs', 'downLadder', 'c2Enter', 'restMouse', 'c3FirstEntry', 'downStairs', 'climbStairs', 'placeC3', 'restC3', 'atHatch', 'placeWanda', 'entryOfKit', 'c3Items', 'giveRoofTurn'];
  const SPY = { on: false, calls: [], exits: [], hooks: [], wrapped: false, dialog: null };
  const frames = (stack) => [...String(stack).matchAll(/at (?:async )?([^\s(]+) \(/g)].map((m) => m[1].split('.').pop());
  const r1 = (v) => Math.round(v * 10) / 10;
  const FACINGS = ['left', 'right', 'up', 'down'];
  const P = {
    FORBIDDEN,
    /** Steps that needed more patience than the harness has (see patient). */
    slow: [],
    /** Run a harness step with more patience for a room under a heavy load
     *  (the machine is shared): the harness waits 30 s of game time for the
     *  room to come up. When that runs out (its error matches `late`) and
     *  `up()` holds within 150 s more, the step counts as done — `done()`
     *  finishes it, P.slow notes it —; a room that never comes up still fails. */
    async patient(run, late, up, done) {
      try {
        return await run();
      } catch (err) {
        if (!late.test(String(err?.message))) throw err;
        const T = window.__t, t0 = T.now();
        if (!(await T.until(up, { ms: 150000 }))) throw new Error(`${err.message} (nor in 150 s more)`);
        P.slow.push(`${err.message} in 30 s; it did ${Math.round((T.now() - t0) / 1000)} s later`);
        return done();
      }
    },
    /** T.switchTo, patient (above). */
    async switchTo(id, { by = 'portrait', quiet = 700, skip = true } = {}) {
      const T = window.__t, e = E();
      return P.patient(
        () => T.switchTo(id, { by, quiet, skip }),
        /never came up/,
        () => e.state.activeChar === id && e.roomScene.roomDef?.id === e.state.chars[id].room && !T.fading(),
        async () => {
          if (quiet) await T.quiet(quiet, { skip });
          return T.partyState();
        }
      );
    },
    /** T.saveLoad, patient (above); `before` is null when it needed the patience. */
    async saveLoad({ settle = true, quiet = 0, skip = true } = {}) {
      const T = window.__t, e = E();
      return P.patient(
        () => T.saveLoad({ settle, quiet, skip }),
        /the loaded room never came up/,
        () => e.roomScene.roomDef?.id === e.state.currentRoom && !T.fading(),
        async () => {
          if (quiet) await T.quiet(quiet, { skip });
          return { before: null, after: T.partyState() };
        }
      );
    },
    /** Every member's stored record (room, pos, facing, inventory), the party, the active one. */
    snap() {
      const s = E().state, chars = {};
      for (const id of Object.keys(s.chars)) {
        const c = s.chars[id];
        chars[id] = { room: c.room ?? null, pos: c.pos ? { x: r1(c.pos.x), y: r1(c.pos.y) } : null, facing: c.facing ?? null, inv: [...(c.inventory ?? [])] };
      }
      return { party: [...s.party], active: s.activeChar, room: s.currentRoom, chars };
    },
    /** Chapter 4's flags (c4UnderLeaf left out: c4Enter mirrors it, §4.4). */
    flags() {
      const fl = E().state.flags, out = {};
      for (const k of Object.keys(fl)) if (/^(c4|chapter4Done$|once:c4|once:word)/.test(k) && k !== 'c4UnderLeaf') out[k] = fl[k];
      return out;
    },
    /** The spy (once per page): ScriptContext's methods and getters note
     *  their callers' function names while `on`; every room's onExit notes
     *  the party before and after it; every c4Hooks.enter notes its arrival. */
    async install() {
      const e = E(), c4 = await window.__t.c4();
      // The game's own c4.ts (its rooms registered their hooks in it): a
      // dev server that served an edited file imports it as c4.ts?t=…, and
      // this import would be another instance — every check through it blind.
      const hooked = ['bedroom', 'underbed', 'attic', 'mousetown', 'kitchen'].filter((r) => typeof c4.c4Hooks.enter[r] === 'function');
      if (hooked.length !== 5) throw new Error(`the page's c4.ts is not the game's instance (room hooks: ${hooked.join(', ') || 'none'}): restart the dev server`);
      if (SPY.wrapped) return;
      SPY.wrapped = true;
      Error.stackTraceLimit = Math.max(Error.stackTraceLimit || 10, 80);
      const proto = Object.getPrototypeOf(e.makeContext());
      for (const k of Object.getOwnPropertyNames(proto)) {
        if (k === 'constructor') continue;
        const d = Object.getOwnPropertyDescriptor(proto, k);
        const note = (args) => {
          if (SPY.on) SPY.calls.push({ m: k, a: args.slice(0, 2).map((x) => (x === null || typeof x === 'string' || typeof x === 'number' ? x : typeof x)), n: frames(new Error().stack) });
        };
        if (typeof d.value === 'function') {
          const f = d.value;
          Object.defineProperty(proto, k, {
            ...d,
            value: function (...a) {
              note(a);
              return f.apply(this, a);
            },
          });
        } else if (d.get) {
          const g = d.get;
          Object.defineProperty(proto, k, {
            ...d,
            get() {
              note([]);
              return g.call(this);
            },
          });
        }
      }
      for (const def of Object.values(e.rooms)) {
        const f = def.onExit;
        def.onExit = async function (ctx) {
          const before = SPY.on ? P.snap() : null;
          try {
            return f ? await f.call(this, ctx) : undefined;
          } finally {
            if (before) SPY.exits.push({ room: def.id, before, after: P.snap() });
          }
        };
      }
      // Each room hook notes the arrival c4Enter handed it (`arr`) and what
      // peekArrival() says when it is called (`peek0`: c4Enter has taken the
      // arrival by then) and after it is done (`peek1`): item 16 wants both
      // null after every c4Enter, the arrival's own included.
      const plain = (a) => (a ? { char: a.char, via: a.via } : null);
      for (const [room, f] of Object.entries(c4.c4Hooks.enter)) {
        c4.c4Hooks.enter[room] = async function (ctx, arr) {
          const rec = { room, arr: plain(arr), peek0: plain(c4.peekArrival()), peek1: undefined };
          SPY.hooks.push(rec);
          try {
            return await f.call(this, ctx, arr);
          } finally {
            rec.peek1 = plain(c4.peekArrival());
          }
        };
      }
      // The dialogs that run (for P.calm's log of what it picks).
      const rd = e.runDialog;
      e.runDialog = function (id, ...rest) {
        SPY.dialog = id;
        return rd.call(this, id, ...rest);
      };
    },
    /** The room hooks noted so far (SPY.hooks grows for the page's life): pass to hooksSince. */
    hookCount: () => SPY.hooks.length,
    hooksSince: (n) => SPY.hooks.slice(n),
    /** The hook records that saw an arrival left in place (peekArrival() not null in or after a room hook). */
    stale: (hooks) => hooks.filter((h) => h.peek0 !== null || (h.peek1 !== undefined && h.peek1 !== null)),
    begin() {
      SPY.calls = [];
      SPY.exits = [];
      SPY.hooks = [];
      SPY.on = true;
    },
    /** Stop listening: what the spy saw since begin(). */
    end() {
      SPY.on = false;
      const names = new Set();
      for (const c of SPY.calls) for (const n of c.n) names.add(n);
      return {
        calls: SPY.calls.length,
        forbidden: FORBIDDEN.filter((n) => names.has(n)),
        forbiddenAt: SPY.calls.filter((c) => c.n.some((n) => FORBIDDEN.includes(n))).slice(0, 3).map((c) => `${c.m}(${c.a.join(',')}) <- ${c.n.slice(2, 8).join(' <- ')}`),
        c4Enter: names.has('c4Enter'),
        poses: SPY.calls.filter((c) => c.m === 'animate').map((c) => c.a),
        exits: SPY.exits.slice(),
        hooks: SPY.hooks.slice(),
      };
    },
    /** A dev scene built from one of the game's (`from`), with members
     *  moved (`put`: room and pos or entry, facing, items; a pos drops the
     *  entry and an entry the pos), for T.jump. */
    async scene(def) {
      if (typeof def === 'string') return def;
      const base = await window.__t.scene({ id: def.id, from: def.from, flags: def.flags ?? [] });
      const party = JSON.parse(JSON.stringify(base.party));
      if (def.active) party.active = def.active;
      for (const [id, patch] of Object.entries(def.put ?? {})) {
        const m = party.members.find((x) => x.id === id);
        if (!m) throw new Error(`party scene ${def.id}: ${id} is not in the party of ${def.from}`);
        Object.assign(m, patch);
        if (patch.pos) delete m.entry;
        else if (patch.entry) delete m.pos;
      }
      return { id: def.id, flags: [base.flags], party };
    },
    /** T.jump to P.scene(def), patient (above). */
    async jump(def, { quiet = 1500, skip = true } = {}) {
      const T = window.__t, e = E(), sc = await P.scene(def), room = (await T.scene(sc)).room;
      return P.patient(
        () => T.jump(sc, { quiet, skip }),
        /never arrived/,
        () => e.roomScene?.roomDef?.id === room && e.state.currentRoom === room && !T.fading(),
        async () => {
          if (quiet) await T.quiet(quiet, { skip });
          return { id: sc.id ?? sc, room, active: e.state.activeChar };
        }
      );
    },
    /** The chapter-4 dev scenes: id, active member, members' rooms. */
    scenes() {
      return E()
        .devScenes.filter((s) => s.id.startsWith('c4-'))
        .map((s) => ({ id: s.id, room: s.room, active: s.party?.active ?? s.party?.members[0]?.id, members: (s.party?.members ?? []).map((m) => ({ id: m.id, room: m.room })) }));
    },
    /** Every member's parking spots per room: C4_PARK, the entries §9.5
     *  names (the attic's hatch and mouse corner, the front under the bed,
     *  Mouse Town's attic entry) — `park` — and where a dev scene leaves a
     *  member who is not active (§9.5's table, dev.ts AT). */
    async spots() {
      const e = E(), c4 = await window.__t.c4();
      const out = {};
      const add = (room, id, p, src, park) => {
        if (!p) return;
        const list = ((out[room] ??= {})[id] ??= []);
        const same = list.find((q) => Math.abs(q.x - p.x) < 1 && Math.abs(q.y - p.y) < 1);
        if (same) {
          same.src += `, ${src}`;
          same.park ||= park;
        } else list.push({ x: p.x, y: p.y, src, park });
      };
      const ent = (room, entry) => e.rooms[room]?.entries?.[entry] ?? null;
      for (const [room, m] of Object.entries(c4.C4_PARK)) for (const [id, p] of Object.entries(m)) add(room, id, p, 'C4_PARK', true);
      add('attic', 'player', ent('attic', 'hatch'), '§9.5 hatch', true);
      add('attic', 'numberseven', ent('attic', 'mousecorner'), '§9.5 mousecorner', true);
      add('underbed', 'peanut', ent('underbed', 'front'), '§9.5 front', true);
      add('mousetown', 'numberseven', ent('mousetown', 'attic'), '§9.5 attic entry', true);
      for (const sc of e.devScenes.filter((x) => x.id.startsWith('c4-') && x.party)) {
        const act = sc.party.active ?? sc.party.members[0].id;
        for (const m of sc.party.members) if (m.id !== act) add(m.room, m.id, m.pos ?? ent(m.room, m.entry), sc.id, false);
      }
      return out;
    },
    /** Item 14 in the room shown: each member with spots here, on each of
     *  them in all four facings, against the hotspots the others need now
     *  (`need`, PARTY_NEED) and the room's own list (`spec`, parking spots
     *  only). Every actor goes back where it stood. */
    /** PARTY_NEED's row `n` is the next step now (its flags, who holds what). */
    due(n) {
      const s = E().state, on = (k) => !!s.getFlag(k);
      const holds = (item, id) => (s.chars[id]?.inventory ?? []).includes(item);
      return (n.f ?? []).every(on) && !(n.n ?? []).some(on) && (!n.holds || holds(n.holds[0], n.holds[1]));
    },
    /** The centre(s) of a rect or polygon hotspot (a polygon: its box's and its corners' mean). */
    centres(hs) {
      if (hs.rect) return [{ x: hs.rect.x + hs.rect.w / 2, y: hs.rect.y + hs.rect.h / 2 }];
      if (hs.polygon) {
        const xs = hs.polygon.map((p) => p.x), ys = hs.polygon.map((p) => p.y);
        return [
          { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 },
          { x: xs.reduce((a, b) => a + b, 0) / xs.length, y: ys.reduce((a, b) => a + b, 0) / ys.length },
        ];
      }
      return [];
    },
    /** Wanda in the kitchen: her live place against wandaSpot4 (§1.6.8: (360, 414), always). */
    async wandaKitchen() {
      const e = E(), rs = e.roomScene, s = e.state, c4 = await window.__t.c4();
      if (rs.roomDef.id !== 'kitchen') return null;
      const spot = c4.wandaSpot4(s, 'kitchen');
      const a = rs.actors.get('wanda');
      // AWAY (c4.ts: -300, 430) is left of every room: Wanda is not here then.
      const here = !!a && a.sprite.visible && a.x > -50;
      return { spot: spot ? { x: spot.x, y: spot.y } : null, live: here ? { x: r1(a.x), y: r1(a.y) } : null };
    },
    /** PARTY-4 (§4.5: "every scene and every staged arrival leaves a member
     *  who is not active on its room's parking spot"): the members who are
     *  not active, in the room shown, that moved (or came in) since `before`
     *  ({ chars: P.snap().chars, live: P.live() }), judged where they stand
     *  now, in the facing they have, as parkCheck judges a parking spot: no
     *  centre of a hotspot another member needs now (PARTY_NEED), nor of the
     *  room's parking-rule list, inside their sprite bounds + 6 px. Members
     *  that did not move are where the dev scene put them (party-park judges
     *  those). */
    liveCheck({ need, before, label }) {
      const e = E(), rs = e.roomScene, s = e.state, room = rs.roomDef.id;
      const out = { label, room, judged: [], bad: [] };
      const list = need[room];
      if (!list) return out;
      for (const m of s.party) {
        if (m === s.activeChar || s.chars[m]?.room !== room) continue;
        const a = rs.actors.get(m);
        if (!a || !a.sprite.visible) continue;
        const c0 = before?.chars?.[m], was = before?.live?.[m] ?? c0?.pos ?? null;
        if (c0 && c0.room === room && was && Math.hypot(a.x - was.x, a.y - was.y) <= 2) continue;
        const b = a.sprite.getBounds();
        const box = { x: b.x - 6, y: b.y - 6, r: b.right + 6, b: b.bottom + 6 };
        const inside = (c) => c.x >= box.x && c.x <= box.r && c.y >= box.y && c.y <= box.b;
        const at = `${Math.round(a.x)},${Math.round(a.y)} ${a.facing}`;
        out.judged.push(`${m} ${at}${c0 && c0.room === room && was ? ` (from ${Math.round(was.x)},${Math.round(was.y)})` : ` (came in from the ${c0?.room ?? '?'})`}`);
        for (const n of list) {
          const hs = rs.roomDef.hotspots.find((h) => h.id === n.id);
          if (!hs) continue;
          const others = n.who.filter((o) => o !== m && s.party.includes(o));
          const stepDue = others.length > 0 && P.due(n);
          const specDue = !!n.spec;
          if (!stepDue && !specDue) continue;
          if (hs.actor) {
            const xa = rs.actors.get(hs.actor);
            if (!stepDue || hs.actor === m || !xa || s.chars[hs.actor]?.room !== room) continue;
            const xb = xa.sprite.getBounds();
            const c = { x: xb.centerX, y: xb.centerY };
            if (inside(c)) out.bad.push({ m, at, id: n.id, for: others, c: { x: Math.round(c.x), y: Math.round(c.y) } });
            continue;
          }
          if (stepDue && hs.visible && !hs.visible(s) && !specDue) continue;
          for (const c of P.centres(hs)) if (inside(c)) out.bad.push({ m, at, id: n.id, for: specDue && !stepDue ? 'the room’s parking rule' : others, c: { x: Math.round(c.x), y: Math.round(c.y) } });
        }
      }
      return out;
    },
    /** A "before" for liveCheck: the stored records and the live places now. */
    before: () => ({ chars: P.snap().chars, live: P.live() }),
    async parkCheck({ room, spots, need }) {
      const e = E(), rs = e.roomScene, s = e.state, c4 = await window.__t.c4();
      if (rs.roomDef.id !== room) throw new Error(`parkCheck: the ${rs.roomDef.id} is shown, not the ${room}`);
      const due = (n) => P.due(n);
      const present = s.party.filter((id) => s.chars[id]?.room === room && rs.actors.get(id));
      const live = Object.fromEntries(present.map((id) => [id, { x: rs.actors.get(id).x, y: rs.actors.get(id).y, f: rs.actors.get(id).facing }]));
      const put = (id, p, f) => {
        const a = rs.actors.get(id);
        a.setPosition(p.x, p.y);
        if (f && a.facing !== f) a.setFacing(f);
        a.applyPerspective(rs.roomDef.scaling);
        return a.sprite.getBounds();
      };
      const centres = (hs) => P.centres(hs);
      const out = { room, present, measured: 0, checked: 0, specChecked: 0, bad: [], missing: [], wanda: room === 'kitchen' ? await P.wandaKitchen() : null, row: c4.c4Row(s).id };
      const missing = new Set();
      try {
        for (const m of present) {
          for (const p of spots[m] ?? []) {
            for (const f of FACINGS) {
              for (const id of present) put(id, live[id], live[id].f);
              const b = put(m, p, f);
              const box = { x: b.x - 6, y: b.y - 6, r: b.right + 6, b: b.bottom + 6 };
              const inside = (c) => c.x >= box.x && c.x <= box.r && c.y >= box.y && c.y <= box.b;
              out.measured++;
              for (const n of need) {
                const hs = rs.roomDef.hotspots.find((h) => h.id === n.id);
                const others = n.who.filter((o) => o !== m && s.party.includes(o));
                const stepDue = others.length > 0 && due(n);
                const specDue = !!n.spec && p.park;
                if (!stepDue && !specDue) continue;
                if (!hs) {
                  missing.add(n.id);
                  continue;
                }
                if (hs.actor) {
                  // A Give to member X: X's sprite on each of X's spots here.
                  const x = hs.actor;
                  if (!stepDue || x === m || !present.includes(x)) continue;
                  for (const q of spots[x]?.length ? spots[x] : [live[x]]) {
                    const xb = put(x, q, live[x].f);
                    const c = { x: xb.centerX, y: xb.centerY };
                    out.checked++;
                    if (inside(c)) out.bad.push({ m, p, f, id: n.id, at: `${x} at ${Math.round(q.x)},${Math.round(q.y)}`, for: others, c, box });
                    put(x, live[x], live[x].f);
                  }
                  continue;
                }
                if (stepDue && hs.visible && !hs.visible(s) && !specDue) continue;
                for (const c of centres(hs)) {
                  if (specDue) out.specChecked++;
                  else out.checked++;
                  if (inside(c)) out.bad.push({ m, p, f, id: n.id, for: specDue ? 'the room’s parking rule' : others, c: { x: Math.round(c.x), y: Math.round(c.y) }, box: { x: Math.round(box.x), y: Math.round(box.y), r: Math.round(box.r), b: Math.round(box.b) } });
                }
              }
            }
          }
        }
      } finally {
        for (const id of present) put(id, live[id], live[id].f);
      }
      out.missing = [...missing];
      return out;
    },
    /** Where c4Items puts the six items, judged by §3.1: [] when right. */
    items() {
      const e = E(), s = e.state, on = (k) => !!s.getFlag(k);
      if (!on('c4Started')) return { problems: [], inv: null };
      const inv = (id) => (s.party.includes(id) ? (s.chars[id]?.inventory ?? []) : []);
      const holders = (item) => s.party.filter((id) => inv(id).includes(item));
      const shownIn = (room, id) => {
        const h = e.rooms[room]?.hotspots?.find((x) => x.id === id);
        return !!h && (!h.visible || !!h.visible(s));
      };
      const pr = [];
      const who = (l) => l.join('+') || 'nobody';
      const hp = holders('peanut');
      if (!on('c4PeanutFree') ? hp.join() !== 'player' : hp.length) pr.push(`peanut: with ${who(hp)}`);
      const hph = holders('phone');
      if (on('c4GrandpaLost') && !on('c4PhoneFound')) {
        if (hph.length) pr.push(`phone: with ${who(hph)} while it is lost under the bed`);
        if (!shownIn('underbed', 'phone4')) pr.push('phone: lost, and no phone4 under the bed');
      } else if (hph.length !== 1 || hph[0] === 'numberseven') pr.push(`phone: with ${who(hph)}`);
      const hl = holders('lamp');
      if (on('c4Lamp')) {
        if (hl.length) pr.push(`lamp: with ${who(hl)} after c4Lamp`);
      } else if (hl.length > 1 || (hl.length && hl[0] !== 'player')) pr.push(`lamp: with ${who(hl)}`);
      else if (!hl.length && !shownIn('bedroom', 'lamp')) pr.push('lamp: with nobody, and not on the desk');
      const hm = holders('marble');
      if (on('c4MarbleIn')) {
        if (hm.length) pr.push(`marble: with ${who(hm)} after c4MarbleIn`);
      } else if (hm.length > 1 || (hm.length && hm[0] === 'numberseven')) pr.push(`marble: with ${who(hm)}`);
      else if (!hm.length && !shownIn('underbed', 'marble')) pr.push('marble: with nobody, and not under the bed');
      const hx = holders('xxl');
      if (on('c4MatchWon') && !on('c4Grown')) {
        if (hx.length !== 1) pr.push(`xxl: with ${who(hx)}`);
      } else if (hx.length) pr.push(`xxl: with ${who(hx)} (none to be had)`);
      const hn = holders('peanuts');
      if (hn.join() !== 'player') pr.push(`peanuts: with ${who(hn)}`);
      // §3.1 rule 7: anything else (a chapter-1–3 item, chapter 2's item `numberseven`) goes.
      const SIX = ['peanut', 'phone', 'lamp', 'marble', 'xxl', 'peanuts'];
      for (const id of s.party) for (const it of inv(id)) if (!SIX.includes(it)) pr.push(`stray ${it} with ${id}`);
      return { problems: pr, inv: Object.fromEntries(s.party.map((id) => [id, inv(id)])) };
    },
    /** Item 15: walk the active member a little (so its live place is not
     *  its stored one), then switch to `to` (by portrait or key) with the
     *  spy listening. */
    async switchRun({ to, by, walk }) {
      const T = window.__t, e = E(), c4 = await T.c4();
      await P.install();
      await T.must(() => T.settled() && !T.fading(), 'no quiet moment before the switch', { ms: 90000, skip: true });
      let walked = false;
      if (walk) {
        const a0 = e.roomScene.actors.get(e.state.activeChar);
        const x0 = a0.x, y0 = a0.y;
        if (T.floorNear(x0 + walk.dx, y0 + walk.dy)) {
          await T.walkTo(x0 + walk.dx, y0 + walk.dy);
          walked = Math.hypot(a0.x - x0, a0.y - y0) > 4;
        }
      }
      const from = e.state.activeChar, fromRoom = e.state.currentRoom, a = e.roomScene.actors.get(from);
      const liveA = { x: r1(a.x), y: r1(a.y), facing: a.facing };
      const before = P.snap(), flags0 = P.flags(), m = T.mark();
      P.begin();
      let err = null;
      try {
        await P.switchTo(to, { by, quiet: 700 });
      } catch (x) {
        err = x.message;
      }
      const rec = P.end();
      const b = e.roomScene.actors.get(to);
      const after = P.snap(), flags1 = P.flags();
      const changed = [...new Set([...Object.keys(flags0), ...Object.keys(flags1)])].filter((k) => flags0[k] !== flags1[k]);
      return {
        from, fromRoom, to, toRoom: e.state.currentRoom, shown: e.roomScene.roomDef.id, walked, liveA,
        liveB: b ? { x: r1(b.x), y: r1(b.y), facing: b.facing } : null, before, after, changed, rec, arrival: c4.peekArrival(),
        lines: T.since(m).lines.map((l) => `${l.who}: ${l.text}`), err,
      };
    },
    /** Item 16: run `how` ('jump' to `def`, 'key' to `id`, 'load', or
     *  'exit': the active member uses the exit hotspot `exit`, a real
     *  arrival) and watch the kitchen until it is quiet, then `watchMs` of
     *  game time more (a turn's poll or an ambient that would start a
     *  staging later), then quiet again: each member's track there (where it
     *  came up, how far it moved, how high it went), the poses, the lines,
     *  the arrivals the room hooks got (and peekArrival() in and after each
     *  hook), `peekArrival` at the end, and (`need`, a real arrival) where
     *  the members who are not active stand if it moved them (liveCheck). */
    async arrivalRun({ how, def, id, exit, watchMs = 0, need = null }) {
      const T = window.__t, e = E(), c4 = await T.c4();
      await P.install();
      const tracks = [];
      let stop = false;
      const watch = (async () => {
        while (!stop) {
          const rs = e.roomScene;
          if (rs?.roomDef?.id === 'kitchen') {
            for (const mid of ['numberseven', 'peanut']) {
              const a = rs.actors.get(mid);
              if (!a || e.state.chars[mid]?.room !== 'kitchen') continue;
              let tr = tracks.find((t) => t.actor === a);
              if (!tr) tracks.push((tr = { actor: a, id: mid, x0: a.x, y0: a.y, minY: a.y, maxD: 0, x: a.x, y: a.y }));
              tr.minY = Math.min(tr.minY, a.y);
              tr.maxD = Math.max(tr.maxD, Math.hypot(a.x - tr.x0, a.y - tr.y0));
              tr.x = a.x;
              tr.y = a.y;
            }
          }
          await raf();
        }
      })();
      const flagsOf = () => ({ grown: !!e.state.getFlag('c4Grown'), slide: !!e.state.getFlag('once:c4Slide'), wipe: !!e.state.getFlag('once:c4WipeFeet'), present: !!e.state.getFlag('c4Present') });
      let f0 = flagsOf();
      if (how === 'jump') {
        // A jump's flags are the scene's (the state before it is another).
        const sc = await P.scene(def);
        const fl = typeof sc === 'string' ? e.devScenes.find((x) => x.id === sc).flags : Object.assign({}, ...sc.flags);
        f0 = { grown: !!fl.c4Grown, slide: !!fl['once:c4Slide'], wipe: !!fl['once:c4WipeFeet'], present: !!fl.c4Present };
      }
      const before = P.before(), m = T.mark(), t0 = T.now();
      P.begin();
      let err = null;
      try {
        if (how === 'jump') await P.jump(def, { quiet: 0 });
        else if (how === 'key') await P.switchTo(id, { by: 'key', quiet: 0 });
        else if (how === 'load') await P.saveLoad({ quiet: 0 });
        else if (how === 'exit') await T.verbOn('use', exit);
        await T.quiet(1500);
        if (watchMs) {
          await T.wait(watchMs);
          await T.quiet(1500);
        }
      } catch (x) {
        err = x.message;
      }
      const rec = P.end();
      stop = true;
      await watch;
      const r = (v) => Math.round(v);
      return {
        how, err, f0, f1: flagsOf(), room: e.state.currentRoom, active: e.state.activeChar, arrival: c4.peekArrival(), watched: Math.round(T.now() - t0),
        hooks: rec.hooks, poses: rec.poses.filter((p) => (p[0] === 'numberseven' || p[0] === 'peanut') && p[1] !== null),
        tracks: tracks.map((t) => ({ id: t.id, x0: r(t.x0), y0: r(t.y0), minY: r(t.minY), maxD: Math.round(t.maxD * 10) / 10, x: r(t.x), y: r(t.y) })),
        lines: T.since(m).lines.map((l) => `${l.who}: ${l.text}`),
        // Only a real arrival stages anything: a jump, a switch or a load puts
        // the members where the scene, the stored records or the save say.
        live: need && how === 'exit' ? P.liveCheck({ need, before, label: `the arrival by ${exit}` }) : null,
      };
    },
    /** Item 10: switch to `member` (key), walk it to its row's hotspot here
     *  (with Look: performVerb walks to the hotspot's walkTo first, or beside
     *  an actor), then take its first way out. A row that names a hotspot in
     *  this room that is not shown, or whose way (PARTY_ROUTE) towards the
     *  room of its step is not shown, is a dead end (`fail`). Where the walk
     *  ended is read (`reach`: the feet against the walkTo, and whether a
     *  fixed walkTo lies in the walk area), since the engine's can't-reach line only
     *  comes for a walk area that is not connected. After the Look and after
     *  the exit, liveCheck judges where the members who are not active were
     *  left, and the exit's room hooks are kept (`exitHooks`). */
    async deadEnd({ member, rowHs, route, exits, need }) {
      const T = window.__t, e = E(), s = () => e.state;
      const out = { member, switched: false };
      if (s().activeChar !== member) {
        await P.switchTo(member, { by: 'key', quiet: 800 });
        out.switched = true;
      }
      out.room = s().currentRoom;
      out.inRoom = s().activeChar === member && e.roomScene.roomDef.id === out.room && !!e.roomScene.actors.get(member);
      const row = await T.row();
      out.row = row.id;
      out.who = row.who;
      const shown = (id) => {
        const h = e.roomScene.roomDef.hotspots.find((x) => x.id === id);
        return !!h && (!h.visible || !!h.visible(s())) && (!h.actor || !!e.roomScene.actors.get(h.actor));
      };
      const roomOf = (r) => (r === '*kit' ? s().chars.player?.room : r === '*peanut' ? s().chars.peanut?.room : r);
      let target = null;
      if (row.who === member) {
        const listed = rowHs[row.id];
        const opts = (listed ?? []).map(([r, h]) => [roomOf(r), h]);
        const here = opts.filter(([r]) => r === out.room);
        if (!listed) out.why = 'its step needs no hotspot';
        else if (here.length) {
          const named = here.map(([, h]) => h).filter(Boolean);
          if (!named.length) out.why = 'its step needs no hotspot here';
          else if ((target = named.find(shown) ?? null)) out.why = 'its step';
          else out.fail = `its step's hotspot ${named.join(' / ')} is not shown in the ${out.room}`;
        } else {
          const to = opts[0]?.[0];
          const hs = to ? route[out.room]?.[to] ?? route[out.room]?.['*'] : null;
          if (!to) out.fail = `the room of its step is not known (${JSON.stringify(listed)})`;
          else if (!hs) out.fail = `PARTY_ROUTE names no way from the ${out.room} to the ${to}`;
          else if (!shown(hs)) out.fail = `the way to its step in the ${to} (${hs}) is not shown in the ${out.room}`;
          else {
            target = hs;
            out.why = `the way to its step in the ${to}`;
          }
        }
      } else out.why = `the row ${row.id} is ${row.who}'s`;
      out.target = target;
      if (target) {
        const cant = e.strings.cantReach;
        const before = P.before();
        const r = await T.verbOn('lookat', target);
        out.lookLines = r.lines.map((l) => l.text);
        out.cantReach = r.lines.some((l) => l.text === cant);
        out.dialog = !!e.choicesShowing;
        if (out.dialog) await P.calm(800);
        await T.must(() => T.settled() && !T.fading(), `after Look at ${target}`, { ms: 120000, skip: true });
        const rs = e.roomScene, hs = rs.roomDef.hotspots.find((h) => h.id === target), me = rs.actors.get(member);
        if (s().currentRoom === out.room && hs && me) {
          // performVerb's approach point: walkTo, or beside the bound actor (either side).
          let pts = hs.walkTo ? [hs.walkTo] : [];
          const ta = !hs.walkTo && hs.actor ? rs.actors.get(hs.actor) : null;
          if (ta) {
            const gap = 55 * ta.sprite.scale + 25;
            pts = [{ x: ta.x - gap, y: ta.y }, { x: ta.x + gap, y: ta.y }];
          }
          if (pts.length) {
            const d = (p) => Math.hypot(me.x - p.x, me.y - p.y);
            const wt = pts.reduce((a, p) => (d(p) < d(a) ? p : a));
            const cl = rs.walkArea.clamp(wt);
            // A walkTo that is a getter (c4.ts approachSpot: beside the
            // member it names, wherever that one stands) is live: near the
            // walk area's edge the engine clamps it, so only the feet count.
            const live = !hs.walkTo || !!Object.getOwnPropertyDescriptor(hs, 'walkTo')?.get;
            out.reach = { walkTo: { x: r1(wt.x), y: r1(wt.y) }, feet: { x: r1(me.x), y: r1(me.y) }, d: r1(d(wt)), inside: rs.walkArea.contains(wt), off: r1(Math.hypot(cl.x - wt.x, cl.y - wt.y)), live };
          } else out.reach = { none: true };
        } else out.reach = { left: s().currentRoom };
        out.liveLook = P.liveCheck({ need, before, label: `Look at ${target}` });
      }
      out.room2 = s().currentRoom;
      const mine = exits[out.room2]?.[member] ?? [];
      const exit = [...(target && out.room2 === out.room && mine.includes(target) ? [target] : []), ...mine].find(shown) ?? null;
      out.exit = exit;
      if (!exit) return out;
      const m = T.mark(), before2 = P.before(), h0 = P.hookCount();
      await T.verbOn('use', exit);
      await T.must(() => T.settled() && !T.fading(), `after Use ${exit}`, { ms: 120000, skip: true });
      out.after = { room: s().chars[member]?.room ?? null, active: s().activeChar, shown: e.roomScene.roomDef.id, built: !!e.roomScene.actors.get(member), lines: T.since(m).lines.map((l) => l.text) };
      out.flags = { jobs: !!s().getFlag('c4Jobs'), done: !!s().getFlag('chapter4Done'), table: !!s().getFlag('c4Table'), chair: !!s().getFlag('c4Chair'), napkins: !!s().getFlag('c4Napkins') };
      await P.calm(800);
      out.exitHooks = P.hooksSince(h0);
      out.liveExit = P.liveCheck({ need, before: before2, label: `after Use ${exit}` });
      return out;
    },
    /** What P.calm picked to leave dialogs: { dialog, room, active, choices, pick, changed }. */
    picks: [],
    /** T.quiet(ms) (pageLib's: lines skipped, it returns when choices are
     *  up), and a dialog that waits for a choice is left by its goodbye (a
     *  choice like "Bye", "Later", "Nothing", else its last), at most eight
     *  times. Every pick is noted in P.picks with the dialog, its choices and
     *  the chapter-4 flags it changed; the job fails on a pick that changed
     *  one (leaving a dialog must not move the story on unseen). */
    async calm(ms = 1500) {
      const T = window.__t, e = E();
      let last = null;
      const close = () => {
        if (!last) return;
        const f1 = P.flags(), f0 = last.f0;
        delete last.f0;
        last.changed = [...new Set([...Object.keys(f0), ...Object.keys(f1)])].filter((k) => f0[k] !== f1[k]).map((k) => `${k}=${f1[k]}`);
        P.picks.push(last);
        last = null;
      };
      for (let k = 0; k < 8; k++) {
        await T.quiet(ms);
        close();
        if (!e.choicesShowing) return true;
        const ch = T.choices();
        const pick = ch.find((c) => /bye|later|nothing|never mind/i.test(c)) ?? ch[ch.length - 1];
        last = { dialog: SPY.dialog, room: e.state.currentRoom, active: e.state.activeChar, choices: ch, pick, f0: P.flags() };
        await T.pick(pick);
      }
      await T.quiet(ms);
      close();
      return !e.choicesShowing;
    },
    /** Where the members in the shown room stand now. */
    live() {
      const e = E(), rs = e.roomScene, out = {};
      for (const id of e.state.party) {
        const a = rs.actors.get(id);
        if (a && e.state.chars[id]?.room === rs.roomDef.id) out[id] = { x: r1(a.x), y: r1(a.y), facing: a.facing };
      }
      return out;
    },
    /** The turns of `keys` open now (c2.ts turnOpen). */
    async openTurns(keys) {
      const c2 = await import('/src/english/c2.ts'), ctx = E().makeContext();
      return keys.filter((k) => c2.turnOpen(ctx, k));
    },
    /** Item 11: F5 and F9 now (in a quiet moment), with the spy listening;
     *  the party, the members' places, the flags and the open turns before
     *  and after (read in the first quiet frame after the load). */
    async saveRun({ keys }) {
      const T = window.__t, e = E(), c4 = await T.c4();
      await P.install();
      await T.must(() => T.settled() && !T.fading() && !e.menuOpen, 'no quiet moment for F5', { ms: 90000, skip: true });
      const open0 = await P.openTurns(keys), snap0 = P.snap(), live0 = P.live(), flags0 = P.flags(), m = T.mark();
      P.begin();
      let err = null;
      try {
        await P.saveLoad({ settle: false });
        await T.must(() => T.settled() && !T.fading(), 'the loaded room never got quiet', { ms: 60000, skip: true });
      } catch (x) {
        err = x.message;
      }
      const rec = P.end();
      const open1 = await P.openTurns(keys), snap1 = P.snap(), live1 = P.live(), flags1 = P.flags();
      const changed = [...new Set([...Object.keys(flags0), ...Object.keys(flags1)])].filter((k) => flags0[k] !== flags1[k]);
      return {
        err, open0, open1, snap0, snap1, live0, live1, changed, arrival: c4.peekArrival(), hooks: rec.hooks, forbidden: rec.forbidden, forbiddenAt: rec.forbiddenAt,
        shown: e.roomScene.roomDef.id, items: P.items().problems, lines: T.since(m).lines.map((l) => `${l.who}: ${l.text}`),
      };
    },
    /** Item 11 at a turn of §6.33: be in the turn (`def` a dev scene the
     *  room gives it again in, or `setup` a scene played to it), F5/F9 in it,
     *  then (`again`) a click on the floor: its rest must start after that
     *  click, long before TURN_MS. */
    async turnRun({ row, keys, turnMs, need }) {
      const T = window.__t, e = E(), c2 = await import('/src/english/c2.ts');
      const open = (k) => c2.turnOpen(e.makeContext(), k);
      const out = { key: row.key, live: [] };
      // `before`: the members' places once the jump is in and before the
      // scene that gives the turn (liveCheck: where that scene left them).
      let before = null;
      if (row.def) {
        await P.jump(row.def, { quiet: 0 });
        before = P.before();
      } else if (row.setup === 'seam') {
        await P.jump('c4-seam', { quiet: 1500 });
        before = P.before();
        await T.verbOn('use', 'roundwindow', { wait: false });
      } else if (row.setup === 'switch') {
        await P.jump('c4-lost', { quiet: 1500 });
        before = P.before();
        await T.useOn('peanut', 'bed');
        await T.pick('Peanut, go UNDER the bed! Please?');
      } else if (row.setup === 'gap') {
        await P.jump({ id: 'turn c4Light', from: 'c4-dark', flags: [{ 'once:c4Under': false }] }, { quiet: 0 });
        before = P.before();
      } else if (row.setup === 'kind') {
        // BASE has every once key seen: S14 (once:wordKind) fresh, as in play.
        await P.jump({ id: 'turn c4Kind', from: 'c4-arrive', flags: [{ 'once:wordKind': false }] }, { quiet: 0 });
        before = P.before();
        await T.must(() => open('c4Arrive'), 'c4-arrive: the turn c4Arrive never opened', { ms: 20000, skip: true });
        await T.floor(E().roomScene.actors.get(e.state.activeChar).x + 80, E().roomScene.actors.get(e.state.activeChar).y);
      }
      out.reached = await T.until(() => open(row.key) && T.settled() && !T.fading(), { ms: 120000, skip: true });
      if (!out.reached) return out;
      out.room = e.state.currentRoom;
      out.live.push(P.liveCheck({ need, before, label: `the scene that gives ${row.key}` }));
      const r = await P.saveRun({ keys });
      Object.assign(out, r);
      out.openAfter = open(row.key);
      if (row.key === 'c4Kind' && !out.openAfter) {
        // §6.33: after the load the ambient kindMeet plays S14 once Kit,
        // Wanda and Peanut-with-Grandpa are in one view: Kit goes down the
        // hatch to the bedroom, where Peanut stands (Wanda follows Kit).
        const m = T.mark(), t0 = T.now(), b = P.before(), pre = !!e.state.getFlag('once:wordKind');
        await T.verbOn('use', 'hatch');
        const ok = !pre && (await T.until(() => !!e.state.getFlag('once:wordKind'), { ms: 60000, skip: true }));
        out.kind = { pre, ok, ms: Math.round(T.now() - t0), room: e.state.currentRoom };
        await T.quiet(1000);
        out.kind.said = T.since(m).lines.some((l) => /^Wanda, this is my grandpa\.$/.test(l.text));
        out.live.push(P.liveCheck({ need, before: b, label: 'S14 after the load' }));
      }
      if (!row.again || !out.openAfter) return out;
      // The rest after a click: a short walk, stamped.
      const me = e.roomScene.actors.get(e.state.activeChar);
      const t0 = T.now(), b = P.before();
      await T.floor(me.x + (me.x > 600 ? -70 : 70), me.y, { stamp: true });
      const closed = await T.until(() => !open(row.key), { ms: turnMs * 3 });
      out.restAfter = closed ? Math.round(T.now() - t0) : null;
      out.restDone = await T.until(() => !!e.state.getFlag(row.rest), { ms: 180000, skip: true });
      await T.quiet(1000);
      out.live.push(P.liveCheck({ need, before: b, label: `the rest of ${row.key}` }));
      return out;
    },
    /** The lowest y (highest on screen) `id` reaches while `fn` runs. */
    async highest(id, fn) {
      const e = E();
      let minY = Infinity, stop = false;
      const watch = (async () => {
        while (!stop) {
          const a = e.roomScene?.actors.get(id);
          if (a && e.state.chars[id]?.room === e.roomScene.roomDef?.id) minY = Math.min(minY, a.y);
          await raf();
        }
      })();
      let res, err = null;
      try {
        res = await fn();
      } catch (x) {
        err = x.message;
      }
      stop = true;
      await watch;
      return { minY: Math.round(minY), res, err };
    },
  };
  window.__t.party = P;
});

// ---- the node side --------------------------------------------------------------------------------------

/** "x,y" of a point. */
const partyAt = (p) => (p ? `${Math.round(p.x)},${Math.round(p.y)}` : '–');
/** Two stored records of a member: the same room, items, and (within `d` px) place and facing. */
const partySame = (a, b, d = 2) => !!a && !!b && a.room === b.room && a.inv.join() === b.inv.join() && near(a.pos, b.pos, d) && a.facing === b.facing;

/** tab.inPage, but a tab that crashed (out of memory: the machine is
 *  shared) ends the wait at once, not at the job's time limit. */
async function partyIn(tab, fn, arg) {
  let timer = null;
  const crashed = new Promise((_, no) => {
    timer = setInterval(() => {
      if (tab.crashed || tab.page.isClosed()) no(new Error('the browser tab crashed (out of memory?)'));
    }, 1000);
  });
  try {
    return await Promise.race([tab.inPage(fn, arg), crashed]);
  } finally {
    clearInterval(timer);
  }
}

/** The hook records that found an arrival left in place: peekArrival() not
 *  null when the room hook was called (c4Enter takes it before) or after it. */
const partyStale = (hooks) => (hooks ?? []).filter((h) => h.peek0 !== null || (h.peek1 !== undefined && h.peek1 !== null));

/** PARTY-4: each job's liveCheck results (P.liveCheck), judged at its end by partyLiveReport. */
const PARTY_LIVE = new Map();
function partyLiveAdd(tab, res, where) {
  if (!res) return;
  const l = PARTY_LIVE.get(tab.name) ?? { judged: 0, checks: 0, bad: [] };
  PARTY_LIVE.set(tab.name, l);
  l.checks++;
  l.judged += res.judged.length;
  for (const b of res.bad) {
    const k = `${where}, ${res.label}: ${PARTY_NAME[b.m]} left at ${b.at} in the ${res.room} covers ${b.id} (centre ${partyAt(b.c)}) — needed by ${Array.isArray(b.for) ? b.for.map((x) => PARTY_NAME[x]).join('/') : b.for}`;
    if (!l.bad.includes(k)) l.bad.push(k);
  }
}
/** §4.5 / §9.10.14 at the end of a job: where its scenes and staged arrivals left the members who are not active. */
function partyLiveReport(tab, minJudged = 1) {
  const l = PARTY_LIVE.get(tab.name) ?? { judged: 0, checks: 0, bad: [] };
  for (const b of l.bad) console.log(`    [${tab.name}] ${b}`);
  tab.ok(
    `§4.5/§9.10.14 the members who are not active, where this job's scenes and staged arrivals left them (${l.checks} moments, ${l.judged} members judged that a scene had moved): no centre of a hotspot another member needs, nor of the room's parking rule, in their sprite bounds + 6 px`,
    l.bad.length === 0 && l.judged >= minJudged,
    `${l.bad.length} covered; ${l.judged} judged (at least ${minJudged})`
  );
}

/** A job of this region: its steps that needed P.patient's patience are
 *  noted at its end, and the dialogs P.calm left (PARTY-10): every pick is
 *  logged, and one that changed a chapter-4 flag fails. */
const partyJob = (run) => async (tab) => {
  try {
    await run(tab);
  } finally {
    const got = tab.crashed ? null : await partyIn(tab, () => ({ slow: window.__t?.party?.slow.splice(0) ?? [], picks: window.__t?.party?.picks.splice(0) ?? [] })).catch(() => null);
    for (const s of got?.slow ?? []) console.log(`  (note: [${tab.name}] slow under load: ${s})`);
    if (got) {
      for (const k of got.picks) console.log(`    [${tab.name}] P.calm left the dialog ${k.dialog ?? '?'} (${k.active} in the ${k.room}) by "${k.pick}" of [${k.choices.join(' | ')}]${k.changed.length ? `; flags changed: ${k.changed.join(', ')}` : ''}`);
      const moved = got.picks.filter((k) => k.changed.length);
      tab.ok(`leaving dialogs (P.calm: ${got.picks.length} picks, each logged) changed no chapter-4 flag`, moved.length === 0, moved.map((k) => `${k.dialog}: "${k.pick}" → ${k.changed.join(', ')}`).join('; '));
    }
  }
};

/** Open the game, install the spy, and read the 24 chapter-4 dev scenes. */
async function partyOpen(tab, first) {
  await tab.start(first);
  await partyIn(tab, () => window.__t.party.install());
  const scenes = await partyIn(tab, () => window.__t.party.scenes());
  tab.ok(`the chapter-4 dev scenes: 24 (§9.5)`, scenes.length === 24, scenes.map((s) => s.id).join(', '));
  return scenes;
}

// ---- item 14 -----------------------------------------------------------------------------------------------
/** For every dev scene and each room of `rooms`: every member with a
 *  parking spot there is put on its first spot (the active one, if the scene
 *  has it, stays active), the room is shown in the scene's state, and each
 *  of them is placed on each of its spots in all four facings against the
 *  hotspots PARTY_NEED says another member needs then. Mouse Town is left
 *  out (only Seven goes there). Then (with the kitchen) every kitchen spot
 *  inside x 340–940. */
async function partyPark(tab, rooms) {
  const scenes = await partyOpen(tab, 'c4-parcel');
  const spots = await partyIn(tab, () => window.__t.party.spots());
  for (const room of rooms) {
    const list = Object.entries(spots[room] ?? {}).map(([id, ps]) => `${PARTY_NAME[id]} ${ps.map((p) => `${partyAt(p)} (${p.park ? 'park' : 'dev'}: ${p.src})`).join('; ')}`);
    console.log(`    [${tab.name}] the spots in the ${room}: ${list.join(' | ')}`);
  }
  const plan = [];
  let alone = 0;
  for (const sc of scenes) {
    if (sc.id === 'c4-seam') continue;
    const party = sc.members.map((m) => m.id);
    if (party.length < 2) {
      alone++;
      continue;
    }
    for (const room of rooms) {
      const mine = {};
      for (const id of party) {
        if (!PARTY_ROOMS[room].includes(id)) continue;
        const ps = (spots[room]?.[id] ?? []).filter((p) => p.park || p.src.split(', ').includes(sc.id));
        if (ps.length) mine[id] = ps;
      }
      const movers = Object.keys(mine);
      if (!movers.some((m) => PARTY_NEED[room].some((n) => n.spec || n.who.some((o) => o !== m && party.includes(o))))) continue;
      plan.push({ scene: sc.id, room, mine, active: movers.includes(sc.active) ? sc.active : movers[0] });
    }
  }
  tab.ok(`§9.10.14 the plan: ${plan.length} (scene, room) states to judge, ${alone} scenes with Kit alone (nobody to park)`, plan.length >= rooms.length * 8 && alone === 2, plan.map((p) => `${p.scene}/${p.room}`).join(' '));
  const per = Object.fromEntries(rooms.map((r) => [r, { states: 0, measured: 0, checked: 0, spec: 0, bad: new Map(), missing: new Set() }]));
  const wanda = [];
  for (const p of plan) {
    const put = {};
    for (const [id, ps] of Object.entries(p.mine)) put[id] = { room: p.room, pos: { x: ps[0].x, y: ps[0].y } };
    const def = { id: `park ${p.scene} ${p.room}`, from: p.scene, active: p.active, put };
    const r = await partyIn(
      tab,
      async ({ def, room, spots, need }) => {
        const T = window.__t, P = T.party;
        await P.jump(def, { quiet: 0 });
        await P.calm(600);
        return P.parkCheck({ room, spots, need });
      },
      { def, room: p.room, spots: p.mine, need: PARTY_NEED[p.room] }
    );
    const g = per[p.room];
    g.states++;
    g.measured += r.measured;
    g.checked += r.checked;
    g.spec += r.specChecked;
    for (const id of r.missing) g.missing.add(id);
    for (const b of r.bad) {
      const k = `${PARTY_NAME[b.m]} at ${partyAt(b.p)} covers ${b.id}${b.at ? ` (${b.at})` : ''} (centre ${partyAt(b.c)})`;
      const v = g.bad.get(k) ?? { facings: new Set(), scenes: new Set(), for: Array.isArray(b.for) ? b.for.map((x) => PARTY_NAME[x]).join('/') : b.for };
      v.facings.add(b.f);
      v.scenes.add(p.scene);
      g.bad.set(k, v);
    }
    // Wanda (§1.6.8): where she stands, which must be her spot (wandaSpot4).
    if (r.wanda && (r.wanda.spot || r.wanda.live)) {
      const w = r.wanda;
      const off = !w.spot ? 'in the kitchen, though wandaSpot4 gives no spot' : !w.live ? `not in the kitchen, though wandaSpot4 gives ${partyAt(w.spot)}` : !near(w.live, w.spot, 2) ? `at ${partyAt(w.live)}, not on her spot ${partyAt(w.spot)}` : null;
      wanda.push({ scene: p.scene, at: w.live ?? w.spot, off });
    }
  }
  for (const room of rooms) {
    const g = per[room];
    for (const [k, v] of g.bad) console.log(`    [${tab.name}] ${room}: ${k} — needed by ${v.for}; facing ${[...v.facings].join('/')}; in ${[...v.scenes].join(', ')}`);
    tab.ok(
      `§9.10.14 parking in the ${room}: no member on a parking spot (any facing) has the centre of a hotspot another member needs in its sprite bounds + 6 px (${g.states} states, ${g.measured} placements, ${g.checked} step centres and ${g.spec} parking-rule centres judged)`,
      g.bad.size === 0 && g.missing.size === 0 && g.states >= 5 && g.checked > 0 && (room === 'underbed' || room === 'attic' || g.spec > 0),
      `${g.bad.size} covered${g.missing.size ? `; hotspots missing from the room: ${[...g.missing].join(', ')}` : ''}`
    );
  }
  if (rooms.includes('kitchen')) {
    const ks = [];
    for (const [id, ps] of Object.entries(spots.kitchen ?? {})) for (const q of ps) ks.push({ who: `${PARTY_NAME[id]} (${q.src})`, x: q.x });
    for (const w of wanda) ks.push({ who: `Wanda (${w.scene})`, x: w.at.x });
    const out = ks.filter((q) => q.x < 340 || q.x > 940);
    tab.ok(
      `§9.10.14 every kitchen spot inside x 340–940 (${ks.length} spots: the members' parking spots and dev places, where Wanda stands in ${wanda.length} states)`,
      out.length === 0 && wanda.length >= 3 && ks.length >= 6,
      out.map((q) => `${q.who} at x ${q.x}`).join(', ')
    );
    const wOff = wanda.filter((w) => w.off);
    tab.ok(
      `§1.6.8 Wanda in the kitchen stands on her spot (wandaSpot4, (360, 414)) in all ${wanda.length} states she is there (read from her actor, ±2 px)`,
      wOff.length === 0 && wanda.length >= 3,
      wOff.map((w) => `${w.scene}: ${w.off}`).join('; ')
    );
  }
}

// ---- item 15 -----------------------------------------------------------------------------------------------
/** The rooms of a placement: id → room. */
const partyRoomsOf = (tri) => Object.fromEntries(Object.entries(tri.put).map(([id, m]) => [id, m.room]));
/** The directed room pairs a placement's six switches cover. */
const partyPairs = (tri) => {
  const rooms = partyRoomsOf(tri), out = [];
  let from = 'player';
  for (const to of PARTY_ORDER) {
    out.push(`${rooms[from]}>${rooms[to]}`);
    from = to;
  }
  return out;
};
/** Each placement of `ids` (from c4-scrum's state, Kit active): the six
 *  switches of PARTY_ORDER by portrait, then the same by key, each after a
 *  short walk of the member switched from. */
async function partySwitch(tab, ids) {
  await partyOpen(tab, 'c4-scrum');
  if (ids.includes('T1')) {
    const all = new Set(PARTY_TRIANGLES.flatMap(partyPairs));
    const rooms = Object.keys(PARTY_ROOMS);
    const want = rooms.flatMap((a) => rooms.filter((b) => b !== a).map((b) => `${a}>${b}`));
    const lack = want.filter((x) => !all.has(x));
    tab.ok(`§9.10.15 the four placements together switch in all ${want.length} directions between the five rooms`, lack.length === 0 && all.size === want.length, lack.join(', '));
  }
  const seen = { portrait: new Set(), key: new Set() };
  let n = 0, walked = 0, entered = 0;
  const bad = [];
  for (const tri of PARTY_TRIANGLES.filter((t) => ids.includes(t.id))) {
    for (const by of ['portrait', 'key']) {
      await partyIn(tab, (def) => window.__t.party.jump(def, { quiet: 1500 }), { id: `switch ${tri.id} ${by}`, from: 'c4-scrum', active: 'player', put: tri.put });
      const p0 = await tab.partyState();
      const where = Object.entries(tri.put).every(([id, m]) => p0.chars[id].room === m.room && p0.chars[id].facing === m.facing);
      tab.ok(`§9.10.15 ${tri.id} (${by}): Kit in the ${tri.put.player.room}, Peanut in the ${tri.put.peanut.room}, Seven in the ${tri.put.numberseven.room}, each with its facing`, where && p0.active === 'player', JSON.stringify(p0.chars));
      for (const [i, to] of PARTY_ORDER.entries()) {
        const r = await partyIn(tab, (a) => window.__t.party.switchRun(a), { to, by, walk: { dx: i % 2 ? -60 : 60, dy: i % 3 === 0 ? 8 : 0 } });
        n++;
        if (r.walked) walked++;
        const third = ['player', 'peanut', 'numberseven'].find((x) => x !== r.from && x !== to);
        const ex = r.rec.exits;
        const same = (a, b) => a.party.join() === b.party.join() && a.active === b.active && Object.keys(a.chars).every((id) => partySame(a.chars[id], b.chars[id], 0.5));
        const probs = [];
        if (r.err) probs.push(r.err);
        if (r.after.active !== to || r.shown !== r.before.chars[to].room || r.toRoom !== r.before.chars[to].room) probs.push(`active ${r.after.active} in the ${r.shown}`);
        const A = r.after.chars[r.from];
        if (!near(A.pos, r.liveA) || A.facing !== r.liveA.facing) probs.push(`${PARTY_NAME[r.from]} stored ${partyAt(A.pos)} ${A.facing}, stood ${partyAt(r.liveA)} ${r.liveA.facing}`);
        const B0 = r.before.chars[to];
        if (!r.liveB || !near(r.liveB, B0.pos) || r.liveB.facing !== B0.facing) probs.push(`${PARTY_NAME[to]} stands ${partyAt(r.liveB)} ${r.liveB?.facing}, was stored ${partyAt(B0.pos)} ${B0.facing}`);
        if (!partySame(r.after.chars[to], B0)) probs.push(`${PARTY_NAME[to]}'s record changed: ${JSON.stringify(r.after.chars[to])}`);
        if (!partySame(r.after.chars[third], r.before.chars[third], 0.5)) probs.push(`${PARTY_NAME[third]}'s record changed: ${JSON.stringify(r.before.chars[third])} → ${JSON.stringify(r.after.chars[third])}`);
        if (r.after.party.join() !== r.before.party.join()) probs.push(`the party ${r.after.party}`);
        for (const id of r.after.party) if (r.after.chars[id].room !== r.before.chars[id].room || r.after.chars[id].inv.join() !== r.before.chars[id].inv.join()) probs.push(`${PARTY_NAME[id]}'s room or things changed`);
        if (ex.length !== 1 || ex[0].room !== r.fromRoom) probs.push(`onExit: ${ex.map((x) => x.room).join(', ') || 'none'} (the ${r.fromRoom}'s expected)`);
        for (const x of ex) if (!same(x.before, x.after)) probs.push(`the ${x.room}'s onExit changed the party: ${JSON.stringify(x.before.chars)} → ${JSON.stringify(x.after.chars)}`);
        if (r.rec.forbidden.length) probs.push(`chapter-1–3 helpers ran: ${r.rec.forbidden.join(', ')} (${r.rec.forbiddenAt.join(' ; ')})`);
        if (!r.rec.c4Enter || !r.rec.hooks.some((h) => h.room === r.toRoom)) probs.push(`c4Enter of the ${r.toRoom} never ran (the spy saw ${r.rec.c4Enter ? 'c4Enter but not its room hook' : 'no c4Enter'})`);
        else entered++;
        if (r.arrival !== null || r.rec.hooks.some((h) => h.arr !== null) || partyStale(r.rec.hooks).length) probs.push(`an arrival: ${JSON.stringify(r.arrival)} ${JSON.stringify(r.rec.hooks)}`);
        if (r.changed.length) probs.push(`flags changed: ${r.changed.join(', ')}`);
        seen[by].add(`${r.fromRoom}>${r.toRoom}`);
        if (probs.length) bad.push(`${tri.id} ${by} ${PARTY_NAME[r.from]} (${r.fromRoom}) → ${PARTY_NAME[to]} (${r.toRoom}): ${probs.join('; ')}`);
      }
    }
  }
  for (const b of bad) console.log(`    [${tab.name}] ${b}`);
  tab.ok(
    `§9.10.15 ${n} switches across rooms: the member left stored where it stood (±2 px, its facing), the member switched to stands where it was stored, the third unchanged, one onExit (the old room's) that changed no member, c4Enter ran and no chapter-1–3 helper (§9.7), no arrival, no flag changed`,
    bad.length === 0 && n === ids.length * 12 && entered === n,
    `${bad.length} wrong; ${walked} of ${n} after a walk`
  );
  tab.ok(`§9.10.15 the walk before each switch moved the member (so a stale stored place would show): at least ${ids.length * 9} of ${n}`, walked >= ids.length * 9, `${walked}`);
  const want = new Set(PARTY_TRIANGLES.filter((t) => ids.includes(t.id)).flatMap(partyPairs));
  for (const by of ['portrait', 'key']) {
    const lack = [...want].filter((x) => !seen[by].has(x));
    tab.ok(`§9.10.15 by ${by}: every direction of ${ids.join(', ')} switched (${want.size})`, lack.length === 0, lack.join(', '));
  }
}

// ---- item 16 -----------------------------------------------------------------------------------------------
/** What a run without an arrival (P.arrivalRun) must not show in the
 *  kitchen: [] if it staged nothing. `expect`: id → where each member must
 *  stay (±2 px, never higher); `crossRoom`: the kitchen was entered. */
function partyNoStaging(r, expect, crossRoom) {
  const probs = [];
  if (r.err) probs.push(r.err);
  if (r.room !== 'kitchen') probs.push(`in the ${r.room}`);
  if (crossRoom && !r.hooks.some((h) => h.room === 'kitchen')) probs.push('no c4Enter of the kitchen (the hook never ran)');
  if (r.hooks.some((h) => h.arr !== null)) probs.push(`c4Enter handed on an arrival: ${JSON.stringify(r.hooks)}`);
  const st = partyStale(r.hooks);
  if (st.length) probs.push(`peekArrival() not null in or after c4Enter: ${JSON.stringify(st)}`);
  if (r.arrival !== null) probs.push(`arrival after c4Enter: ${JSON.stringify(r.arrival)}`);
  for (const [id, want] of Object.entries(expect)) {
    const tr = r.tracks.filter((t) => t.id === id).pop();
    if (!tr) probs.push(`${PARTY_NAME[id]} never seen in the kitchen`);
    else if (!near({ x: tr.x, y: tr.y }, want) || tr.maxD > 2 || tr.minY < want.y - 2) probs.push(`${PARTY_NAME[id]} came up at ${tr.x0},${tr.y0}, moved ${tr.maxD} px (highest y ${tr.minY}), ends at ${tr.x},${tr.y} (expected to stay at ${partyAt(want)})`);
  }
  const staged = r.poses.filter((p) => /climb|slide|walk/.test(String(p[1])));
  if (staged.length) probs.push(`poses: ${staged.map((p) => p.join(' ')).join(', ')}`);
  const said = r.lines.filter((l) => PARTY_STAGED.test(l));
  if (said.length) probs.push(`staged lines: ${said.join(' | ')}`);
  if (r.f1.grown !== r.f0.grown || r.f1.slide !== r.f0.slide || r.f1.wipe !== r.f0.wipe || r.f1.present !== r.f0.present) probs.push(`flags: ${JSON.stringify(r.f0)} → ${JSON.stringify(r.f1)}`);
  return probs;
}

/** c4-drop as it is (Seven active at LEAF_FOOT, Peanut UNDER the leaf),
 *  and with Seven on the lift point and Peanut on the stairs' foot (the once
 *  keys of the slide and of Grandma's wipe-your-feet fresh): the jump, a
 *  load, a switch to Seven in the room and from the bedroom, a switch to
 *  Peanut from the bedroom, a load with Peanut active. Then two real
 *  arrivals (PARTY-1): Seven down the Green Lift and Peanut down the
 *  banister, each staged once, then F5/F9, a switch away and back, and the
 *  jump c4-drop after it, which must stage nothing — `arrival` gone after
 *  the arrival's own c4Enter. Every run watches the kitchen TURN_MS + 1 s of
 *  game time past its quiet moment (PARTY-9). */
async function partyArrival(tab) {
  await partyOpen(tab, 'c4-drop');
  const at = await tab.ev(async () => {
    const e = window.__engine, k = e.rooms.kitchen.entries;
    return { lift: { x: k.lift.x, y: k.lift.y }, stairs: { x: k.stairs.x, y: k.stairs.y }, under: (await window.__t.c4()).UNDER, leafFoot: (await window.__t.c4()).C4_PARK.kitchen.numberseven };
  });
  tab.ok('the points of item 16: LEAF_FOOT (645, 440), the lift entry (640, 380), the stairs entry (130, 410), UNDER (690, 372)', near(at.leafFoot, { x: 645, y: 440 }, 0) && near(at.lift, { x: 640, y: 380 }, 0) && near(at.stairs, { x: 130, y: 410 }, 0) && near(at.under, { x: 690, y: 372 }, 0), JSON.stringify(at));
  const watchMs = TURN_MS + 1000;
  const V = { id: 'arrival: lift and stairs', from: 'c4-drop', flags: [{ 'once:c4Slide': false, 'once:c4WipeFeet': false }], put: { numberseven: { pos: at.lift }, peanut: { pos: at.stairs } } };
  const kitAway = (def) => ({ ...def, id: `${def.id} (Kit in the bedroom)`, active: 'player', put: { ...(def.put ?? {}), player: { room: 'bedroom', pos: { x: 600, y: 440 } } } });
  const D = { id: 'arrival: c4-drop', from: 'c4-drop' };
  const drop = { numberseven: at.leafFoot, peanut: at.under };
  const lifted = { numberseven: at.lift, peanut: at.stairs };
  const runs = [
    { label: 'the jump c4-drop', how: 'jump', def: 'c4-drop', expect: drop },
    { label: 'a load in c4-drop (Seven active)', how: 'load', expect: drop },
    { label: 'c4-drop: Kit → Seven by key in the kitchen', pre: 'player', how: 'key', id: 'numberseven', expect: drop },
    { label: 'c4-drop, Kit in the bedroom: → Seven by key', jumpFirst: kitAway(D), how: 'key', id: 'numberseven', expect: drop },
    { label: 'a load in c4-drop, Seven active after the switch', how: 'load', expect: drop },
    { label: 'the jump to c4-drop with Seven on the lift point, Peanut on the stairs', how: 'jump', def: V, expect: lifted },
    { label: 'a load there (Seven active on the lift point)', how: 'load', expect: lifted },
    { label: 'there: Kit → Seven by key in the kitchen', pre: 'player', how: 'key', id: 'numberseven', expect: lifted },
    { label: 'there, Kit in the bedroom: → Seven (lift point) by key', jumpFirst: kitAway(V), how: 'key', id: 'numberseven', expect: lifted },
    { label: 'there, Kit in the bedroom: → Peanut (stairs) by key', jumpFirst: kitAway(V), how: 'key', id: 'peanut', expect: lifted },
    { label: 'a load there with Peanut active on the stairs', how: 'load', expect: lifted },
    { label: 'there: Peanut → Seven by key in the kitchen', how: 'key', id: 'numberseven', expect: lifted },
  ];
  const step = async (run) => {
    if (run.jumpFirst) await partyIn(tab, (def) => window.__t.party.jump(def, { quiet: 1500 }), run.jumpFirst);
    if (run.pre) await partyIn(tab, (id) => window.__t.party.switchTo(id, { by: 'key', quiet: 800 }), run.pre);
    return partyIn(tab, (a) => window.__t.party.arrivalRun(a), { how: run.how, def: run.def, id: run.id, watchMs, need: PARTY_NEED });
  };
  let n = 0, watched = Infinity;
  const bad = [];
  for (const run of runs) {
    const r = await step(run);
    n++;
    watched = Math.min(watched, r.watched);
    partyLiveAdd(tab, r.live, run.label);
    const probs = partyNoStaging(r, run.expect, run.how !== 'key' || !!run.jumpFirst);
    if (probs.length) bad.push(`${run.label}: ${probs.join('; ')}`);
    else console.log(`    [${tab.name}] ok: ${run.label} (${r.tracks.map((t) => `${PARTY_NAME[t.id]} ${t.x},${t.y}`).join(', ')}; ${r.lines.length} lines; watched ${r.watched} ms)`);
  }
  // The real arrivals (PARTY-1): c4-handover's state (Grandma under the leaf,
  // no turn of the kitchen open), the mover active.
  const REAL = [
    {
      label: 'Seven down the Green Lift (c4-handover; Kit holds the capsule)',
      def: { id: 'arrival: the Green Lift', from: 'c4-handover', active: 'numberseven', put: { numberseven: { room: 'mousetown', pos: { x: 940, y: 410 }, items: [] }, player: { items: ['phone', 'peanuts', 'xxl'] } } },
      mover: 'numberseven', exit: 'lift', via: 'lift', line: /^Oh! The plant waters MY watering can! How sweet!$/, high: 200,
    },
    {
      label: 'Peanut down the banister (c4-handover; once:c4Slide fresh)',
      def: { id: 'arrival: the banister', from: 'c4-handover', active: 'peanut', flags: [{ 'once:c4Slide': false }] },
      mover: 'peanut', exit: 'door', via: 'stairs', line: /^Wheee! … Again! AGAIN!$/,
    },
  ];
  let real = 0, after = 0;
  for (const ra of REAL) {
    await partyIn(tab, (def) => window.__t.party.jump(def, { quiet: 1500 }), ra.def);
    const r = await partyIn(tab, (a) => window.__t.party.arrivalRun(a), { how: 'exit', exit: ra.exit, watchMs, need: PARTY_NEED });
    partyLiveAdd(tab, r.live, ra.label);
    const probs = [];
    if (r.err) probs.push(r.err);
    if (r.room !== 'kitchen' || r.active !== ra.mover) probs.push(`${PARTY_NAME[r.active]} active in the ${r.room}`);
    const own = r.hooks.filter((h) => h.room === 'kitchen');
    if (!own.some((h) => h.arr && h.arr.char === ra.mover && h.arr.via === ra.via)) probs.push(`the kitchen's hook got no arrival { ${ra.mover}, ${ra.via} }: ${JSON.stringify(r.hooks)}`);
    const st = partyStale(r.hooks);
    if (st.length) probs.push(`peekArrival() not null after the arrival's own c4Enter: ${JSON.stringify(st)}`);
    if (r.arrival !== null) probs.push(`arrival left after the staging: ${JSON.stringify(r.arrival)}`);
    const tr = r.tracks.filter((t) => t.id === ra.mover).pop();
    if (!r.lines.some((l) => ra.line.test(l.replace(/^[^:]*: /, '')))) probs.push(`the staging never said ${ra.line}: ${r.lines.join(' | ')}`);
    if (!tr || tr.maxD < 20 || (ra.high && tr.minY > ra.high)) probs.push(`${PARTY_NAME[ra.mover]} was not staged: ${JSON.stringify(tr)}`);
    if (probs.length) {
      bad.push(`${ra.label}: ${probs.join('; ')}`);
      continue;
    }
    real++;
    console.log(`    [${tab.name}] ok: ${ra.label}: staged once (${PARTY_NAME[ra.mover]} from ${tr.x0},${tr.y0}, highest y ${tr.minY}, ends ${tr.x},${tr.y}; ${r.lines.length} lines), arrival null after its c4Enter`);
    const here = { [ra.mover]: { x: tr.x, y: tr.y } };
    const follow = [
      { label: `${ra.label}, then F5/F9`, how: 'load', expect: here },
      { label: `${ra.label}, then to Kit (the bedroom) and back by key`, pre: 'player', how: 'key', id: ra.mover, expect: here, cross: true },
      { label: `${ra.label}, then the jump c4-drop`, how: 'jump', def: 'c4-drop', expect: drop },
    ];
    for (const f of follow) {
      const q = await step(f);
      n++;
      watched = Math.min(watched, q.watched);
      partyLiveAdd(tab, q.live, f.label);
      const pr = partyNoStaging(q, f.expect, f.how !== 'key' || !!f.cross);
      if (pr.length) bad.push(`${f.label}: ${pr.join('; ')}`);
      else {
        after++;
        console.log(`    [${tab.name}] ok: ${f.label} (${q.tracks.map((t) => `${PARTY_NAME[t.id]} ${t.x},${t.y}`).join(', ')}; ${q.lines.length} lines; watched ${q.watched} ms)`);
      }
    }
  }
  for (const b of bad) console.log(`    [${tab.name}] ${b}`);
  tab.ok(
    `§9.10.16 no staging without an arrival: ${n} runs (jumps, loads, switches to Seven and Peanut in and into the kitchen, and the same after two real arrivals), each watched TURN_MS + 1 s past its quiet moment — no slide, no climb, no F1, no banister slide, nobody moved, the flags kept; arrival null in and after every c4Enter`,
    bad.length === 0 && n === runs.length + REAL.length * 3 && watched >= watchMs,
    `${bad.length} wrong; shortest watch ${watched} ms`
  );
  tab.ok(
    `§9.10.16 a real arrival is staged once: ${REAL.length} (Seven down the Green Lift, Peanut down the banister) staged, peekArrival() null in and after their own c4Enter, and the load, the switch away and back and the jump after them (${REAL.length * 3}) stage nothing`,
    real === REAL.length && after === REAL.length * 3,
    `${real} staged, ${after} clean after`
  );
  partyLiveReport(tab, 0);
}

// ---- item 11 -----------------------------------------------------------------------------------------------
/** What a save and load changed (saveRun's result): problems, [] if none. */
function partySaveProblems(r, { ch3 = false } = {}) {
  const p = [];
  if (r.err) p.push(r.err);
  const a = r.snap0, b = r.snap1;
  if (a.party.join() !== b.party.join() || a.active !== b.active || a.room !== b.room || r.shown !== b.room) p.push(`party ${a.party}/${a.active} in the ${a.room} → ${b.party}/${b.active} in the ${b.room} (shown ${r.shown})`);
  for (const id of a.party) {
    const x = a.chars[id], y = b.chars[id];
    if (!y || x.room !== y.room || x.inv.join() !== y.inv.join()) p.push(`${PARTY_NAME[id]}: ${x.room} [${x.inv}] → ${y?.room} [${y?.inv}]`);
    else if (id !== a.active && (!near(x.pos, y.pos) || x.facing !== y.facing)) p.push(`${PARTY_NAME[id]} stored ${partyAt(x.pos)} ${x.facing} → ${partyAt(y.pos)} ${y.facing}`);
  }
  for (const [id, l] of Object.entries(r.live0)) {
    const m = r.live1[id];
    if (!m || !near(l, m) || l.facing !== m.facing) p.push(`${PARTY_NAME[id]} stood ${partyAt(l)} ${l.facing} → ${m ? `${partyAt(m)} ${m.facing}` : 'not there'}`);
  }
  if (Object.keys(r.live0).join() !== Object.keys(r.live1).join()) p.push(`in the room: ${Object.keys(r.live0)} → ${Object.keys(r.live1)}`);
  if (r.changed.length) p.push(`flags changed: ${r.changed.join(', ')}`);
  if (r.arrival !== null || r.hooks.some((h) => h.arr !== null) || partyStale(r.hooks).length) p.push(`an arrival: ${JSON.stringify(r.arrival)} ${JSON.stringify(r.hooks)}`);
  if (r.forbidden.length && !ch3) p.push(`chapter-1–3 helpers ran: ${r.forbidden.join(', ')} (${r.forbiddenAt.join(' ; ')})`);
  if (r.items.length) p.push(`items: ${r.items.join('; ')}`);
  const lostAgain = r.open0.filter((k) => PARTY_TURN_AGAIN.includes(k) && !r.open1.includes(k));
  if (lostAgain.length) p.push(`turns not given again: ${lostAgain.join(', ')}`);
  const teach = r.open1.filter((k) => !PARTY_TURN_AGAIN.includes(k));
  if (teach.length) p.push(`teaching turns open after the load: ${teach.join(', ')}`);
  return p;
}

/** The dev scenes whose room gives a turn of §6.33 again on entry: open after the jump, and after the load. */
const PARTY_SCENE_TURNS = { 'c4-arrive': 'c4Arrive', 'c4-jobs': 'c4JobsCall', 'c4-present': 'c4PresentCall' };

/** F5/F9 in every dev scene. */
async function partySavesScenes(tab) {
  const scenes = await partyOpen(tab, 'c4-parcel');
  const bad = [];
  let n = 0, turns = 0, hooks = 0;
  for (const sc of scenes) {
    const lost0 = tab.lost.length;
    const r = await partyIn(
      tab,
      async ({ id, keys }) => {
        const T = window.__t, P = T.party;
        await P.jump(id, { quiet: 1500 });
        await P.calm(800);
        const r = await P.saveRun({ keys });
        await T.quiet(1500);
        return r;
      },
      { id: sc.id, keys: PARTY_TURN_KEYS }
    );
    await tab.wait(300);
    n++;
    turns += r.open1.length;
    if (r.hooks.length) hooks++;
    const p = partySaveProblems(r, { ch3: sc.id === 'c4-seam' });
    if (sc.id !== 'c4-seam' && !r.hooks.some((h) => h.room === r.snap1.room)) p.push(`no c4Enter of the ${r.snap1.room} after the load (its room hook never ran)`);
    const due = PARTY_SCENE_TURNS[sc.id];
    if (due && !r.open0.includes(due)) p.push(`the turn ${due} not open after the jump (§6.33 gives it on entry)`);
    if (due && !r.open1.includes(due)) p.push(`the turn ${due} not open after the load`);
    if (tab.lost.length > lost0) p.push(`lines lost: ${tab.lost.slice(lost0).join(' | ')}`);
    if (p.length) bad.push(`${sc.id}: ${p.join('; ')}`);
    else console.log(`    [${tab.name}] ok: ${sc.id} (${r.snap1.party.map((id) => `${PARTY_NAME[id]} ${r.snap1.chars[id].room}`).join(', ')}; open turns ${r.open1.join(', ') || 'none'})`);
  }
  for (const b of bad) console.log(`    [${tab.name}] ${b}`);
  tab.ok(
    `§9.10.11 F5/F9 in all ${n} dev scenes: the same party, rooms, places (±2 px) and facings, things and flags; the turns of §6.33 open before open after (no teaching turn); no arrival, no chapter-1–3 helper, no line lost`,
    bad.length === 0 && n === 24 && hooks >= 23 && turns >= Object.keys(PARTY_SCENE_TURNS).length,
    `${bad.length} wrong; ${turns} open turns after the loads`
  );
}

/** F5/F9 in each turn of §6.33. */
async function partySavesTurns(tab) {
  await partyOpen(tab, 'c4-parcel');
  const bad = [];
  let n = 0, again = 0, kind = 0;
  for (const row of PARTY_TURNS) {
    const lost0 = tab.lost.length;
    const r = await partyIn(tab, (a) => window.__t.party.turnRun(a), { row, keys: PARTY_TURN_KEYS, turnMs: TURN_MS, need: PARTY_NEED });
    await tab.wait(300);
    for (const l of r.live ?? []) partyLiveAdd(tab, l, row.key);
    const p = [];
    if (!r.reached) p.push('the turn never opened');
    else {
      n++;
      p.push(...partySaveProblems(r));
      if (!r.hooks.some((h) => h.room === r.room)) p.push(`no c4Enter of the ${r.room} after the load (its room hook never ran)`);
      if (!r.open0.includes(row.key)) p.push(`the turn was not open at F5 (${r.open0})`);
      if (row.again) {
        if (!r.openAfter) p.push('not given again after the load');
        else if (r.restAfter === null || r.restAfter > TURN_MS / 2) p.push(`its rest did not follow the click (${r.restAfter} ms; TURN_MS ${TURN_MS})`);
        else if (!r.restDone) p.push(`its rest never set ${row.rest}`);
        else again++;
      } else if (r.openAfter) p.push('a teaching turn given again');
      // §6.33: c4Kind's rest S14 is not lost by a load — the ambient kindMeet
      // plays it once Kit, Wanda and Peanut-with-Grandpa are in one view.
      if (row.key === 'c4Kind' && !r.openAfter) {
        if (!r.kind) p.push('S14 after the load: never tried');
        else if (r.kind.pre) p.push('S14 after the load: once:wordKind was set already (S14 played before)');
        else if (!r.kind.ok || !r.kind.said) p.push(`S14 after the load: Kit down the hatch to Peanut in the ${r.kind.room}, then once:wordKind ${r.kind.ok ? 'set' : 'never set'} and "Wanda, this is my grandpa." ${r.kind.said ? 'said' : 'never said'} within 60 s`);
        else kind++;
      }
    }
    if (tab.lost.length > lost0) p.push(`lines lost: ${tab.lost.slice(lost0).join(' | ')}`);
    if (p.length) bad.push(`${row.key}: ${p.join('; ')}`);
    else console.log(`    [${tab.name}] ok: ${row.key} in the ${r.room}${row.again ? ` (the rest ${r.restAfter} ms after the click, ${row.rest} set)` : ` (${row.why}; not given again, as §6.33 says${r.kind ? `; S14 ${r.kind.ms} ms after Kit used the hatch` : ''})`}`);
  }
  for (const b of bad) console.log(`    [${tab.name}] ${b}`);
  tab.ok(
    `§9.10.11 F5/F9 at all ${PARTY_TURNS.length} turns of §6.33: the same party, rooms and places; each turn given again on entry is open after the load and its rest plays after a click; the teaching turns are not given again; c4Kind's rest S14 still comes (kindMeet, Kit with Peanut in the bedroom); no line lost`,
    bad.length === 0 && n === PARTY_TURNS.length && again === PARTY_TURN_AGAIN.length && kind === 1,
    `${bad.length} wrong; ${again} rests after a click; S14 after the load ${kind ? 'came' : 'never came'}`
  );
  partyLiveReport(tab, 1);
}

// ---- item 10 -----------------------------------------------------------------------------------------------
/** Every member of each dev scene of `ids`: switch in (by key), walk to the
 *  hotspot of its row (Look: the walk comes first) — a hotspot of its step
 *  not shown here, or its way towards the step's room not shown, is a dead
 *  end; the walk must end on the hotspot's walkTo (±12 px), and a fixed
 *  walkTo in the walk area —, leave the room; no item with nobody; every exit's
 *  arrival is gone after its c4Enter; where the scenes and arrivals left the
 *  members who are not active (liveCheck). */
async function partyDeadEnds(tab, ids) {
  const scenes = (await partyOpen(tab, ids[0])).filter((s) => ids.includes(s.id));
  tab.ok(`§9.10.10 the scenes ${ids.join(', ')}`, scenes.length === ids.length, scenes.map((s) => s.id).join(', '));
  const bad = [];
  let runs = 0, walks = 0, noWalk = 0, left = 0, refused = 0, handed = 0;
  for (const sc of scenes) {
    for (const { id: member } of sc.members) {
      const r = await partyIn(
        tab,
        async ({ id, member, rowHs, route, exits, need }) => {
          const T = window.__t, P = T.party;
          await P.jump(id, { quiet: 1500 });
          await P.calm(800);
          const items0 = P.items().problems;
          const out = await P.deadEnd({ member, rowHs, route, exits, need });
          await P.calm(800);
          out.items0 = items0;
          out.items1 = P.items().problems;
          return out;
        },
        { id: sc.id, member, rowHs: PARTY_ROW_HS, route: PARTY_ROUTE, exits: PARTY_EXITS, need: PARTY_NEED }
      );
      runs++;
      const p = [];
      const who = `${sc.id} ${PARTY_NAME[member]}`;
      partyLiveAdd(tab, r.liveLook, who);
      partyLiveAdd(tab, r.liveExit, who);
      if (!r.inRoom) p.push(`did not switch in (active ${r.after?.active}, the ${r.room})`);
      if (r.fail) p.push(`a dead end: row ${r.row} (${PARTY_NAME[r.who] ?? r.who}): ${r.fail}`);
      let how = r.why;
      if (r.target) {
        const q = r.reach ?? {};
        if (r.cantReach) p.push(`can't reach ${r.target} (${r.why}): ${r.lookLines.join(' | ')}`);
        else if (q.left) p.push(`Look at ${r.target} took ${PARTY_NAME[member]} out of the ${r.room} (to the ${q.left})`);
        else if (q.none) {
          noWalk++;
          how = `${r.target} needs no walk (no walkTo; ${r.why})`;
        } else if (!(q.d <= 12)) p.push(`walked to ${r.target} (${r.why}) but stands at ${partyAt(q.feet)}, ${q.d} px from its walkTo ${partyAt(q.walkTo)}`);
        else if (!q.inside && q.off > 2 && !q.live) p.push(`the walkTo ${partyAt(q.walkTo)} of ${r.target} lies ${q.off} px outside the walk area`);
        else {
          walks++;
          how = `walked to ${r.target} (${r.why}; feet ${q.d} px from its ${q.live ? 'live ' : ''}walkTo${!q.inside && q.off > 2 ? `, which the engine clamps by ${q.off} px` : ''})`;
        }
      }
      const job = PARTY_JOB[member];
      if (!r.exit) p.push(`no way out of the ${r.room2} shown (${(PARTY_EXITS[r.room2]?.[member] ?? []).join(', ')})`);
      else if (r.room2 === 'kitchen' && !r.flags.done && r.flags[{ c4Table: 'table', c4Chair: 'chair', c4Napkins: 'napkins' }[job]]) {
        // §2.6: after its own job a member's kitchen exits refuse until the party.
        if (r.after.room !== 'kitchen' || !r.after.lines.some((l) => /^(Not now|Toot! \(Not now|Squeak! \(Not now)/.test(l))) p.push(`the kitchen's ${r.exit} after ${job} let ${PARTY_NAME[member]} go (to the ${r.after.room}): ${r.after.lines.join(' | ')}`);
        else refused++;
      } else if (r.after.room !== PARTY_EXIT_TO[r.room2][r.exit] || r.after.active !== member || r.after.shown !== r.after.room || !r.after.built) {
        p.push(`${r.exit} of the ${r.room2} led to the ${r.after.room} (shown ${r.after.shown}, active ${r.after.active}): ${r.after.lines.join(' | ')}`);
      } else left++;
      if (r.exitHooks) {
        const st = partyStale(r.exitHooks);
        if (st.length) p.push(`peekArrival() not null after the c4Enter of ${r.exit}: ${JSON.stringify(st)}`);
        if (r.exitHooks.some((h) => h.arr && h.arr.char === member)) handed++;
      }
      if (r.items0.length || r.items1.length) p.push(`items: ${[...r.items0, ...r.items1].join('; ')}`);
      if (p.length) bad.push(`${who}: ${p.join('; ')}`);
      else console.log(`    [${tab.name}] ok: ${who} — row ${r.row} (${PARTY_NAME[r.who] ?? r.who}), ${how}; ${r.after.room === r.room2 ? `${r.exit} refused after ${job} (§2.6): "${r.after.lines.join(' ')}"` : `out by ${r.exit} → ${r.after.room}`}`);
    }
  }
  for (const b of bad) console.log(`    [${tab.name}] ${b}`);
  const members = scenes.reduce((a, s) => a + s.members.length, 0);
  tab.ok(
    `§9.10.10 no dead ends: each of the ${members} members of ${scenes.length} dev scenes switches in, its row's hotspot (or its way to the room of its step) is shown and reached — the feet end on its walkTo, ±12 px, and a fixed walkTo lies in the walk area (a live one beside a member the engine clamps) (${walks} walks, ${noWalk} without a walkTo) —, and it leaves the room (${left}; ${refused} refused by the kitchen after the member's own job, §2.6); no item with nobody, none stray (§3.1)`,
    bad.length === 0 && runs === members && walks >= Math.ceil(members / 3) && left + refused === members,
    `${bad.length} wrong`
  );
  tab.ok(`§9.10.16 the ${left} exits taken: ${handed} handed their arrival to the next room's c4Enter, and peekArrival() is null in and after every c4Enter`, !bad.some((b) => /peekArrival\(\) not null/.test(b)) && handed >= Math.min(left, 1), `${handed} arrivals handed on`);
  partyLiveReport(tab, 0);
}

/** c4Items mends what a member should not hold (§3.1); the capsule never
 *  reaches the leaf with Seven (§6.31 row 1; Mouse Town's lift). */
async function partyItems(tab) {
  await partyOpen(tab, 'c4-handover');
  const mends = [
    { label: 'c4-handover, Seven without the capsule', def: { id: 'items: xxl lost', from: 'c4-handover', put: { numberseven: { items: [] } } }, who: 'numberseven', item: 'xxl' },
    { label: 'c4-gate, Seven with the phone, Kit without', def: { id: 'items: phone', from: 'c4-gate', put: { numberseven: { items: ['phone'] }, player: { items: ['peanuts'] } } }, who: 'player', item: 'phone' },
    { label: 'c4-marble, Seven with the marble, Peanut without', def: { id: 'items: marble', from: 'c4-marble', put: { numberseven: { items: ['marble'] }, peanut: { items: [] } } }, who: 'peanut', item: 'marble' },
    { label: 'c4-drop, Peanut without the capsule', def: { id: 'items: xxl drop', from: 'c4-drop', put: { peanut: { items: [] } } }, who: 'numberseven', item: 'xxl' },
    // §3.1 rule 7: what chapter 4 does not know goes (a chapter-3 item, chapter 2's item `numberseven`).
    { label: "c4-tin, Kit with chapter 3's band photo and chapter 2's item numberseven, Peanut with the watering can", def: { id: 'items: strays', from: 'c4-tin', put: { player: { items: ['phone', 'peanuts', 'bandphoto', 'numberseven'] }, peanut: { items: ['marble', 'wateringcan'] } } }, who: '', item: 'bandphoto', also: ['numberseven', 'wateringcan'] },
  ];
  for (const m of mends) {
    const r = await partyIn(
      tab,
      async (def) => {
        const T = window.__t, P = T.party;
        await P.jump(def, { quiet: 1000 });
        return { inv: P.snap().chars, items: P.items().problems };
      },
      m.def
    );
    const holders = Object.entries(r.inv).filter(([, c]) => c.inv.includes(m.item)).map(([id]) => id);
    const strays = Object.entries(r.inv).flatMap(([id, c]) => (m.also ?? []).filter((x) => c.inv.includes(x)).map((x) => `${x} with ${id}`));
    tab.ok(
      `§9.10.10 c4Items: ${m.label} → the ${m.item} ${m.who ? `with ${PARTY_NAME[m.who]} only` : `and ${(m.also ?? []).join(', ')} with nobody (§3.1 rule 7)`}, no item with nobody, none stray`,
      holders.join() === m.who && strays.length === 0 && r.items.length === 0,
      `with ${holders.join(', ') || 'nobody'}; ${[...strays, ...r.items].join('; ')}`
    );
  }
  // Seven with the capsule at the pipe: every way up refuses.
  const X = { id: 'items: Seven holds the capsule', from: 'c4-drop', put: { numberseven: { items: ['xxl'] }, peanut: { items: [] } } };
  const tries = [
    { label: 'Use the pipe', step: { verb: 'use', target: 'pipe4' } },
    { label: 'Use the leaf', step: { verb: 'use', target: 'leaf4' } },
    { label: 'Use the capsule with the leaf', step: { verb: 'use', item: 'xxl', target: 'leaf4' } },
    { label: 'Use the capsule with the pipe', step: { verb: 'use', item: 'xxl', target: 'pipe4' } },
    { label: 'a plain click on the pipe', step: { target: 'pipe4' } },
  ];
  for (const tr of tries) {
    const r = await partyIn(
      tab,
      async ({ def, step }) => {
        const T = window.__t, P = T.party, e = window.__engine;
        await P.jump(def, { quiet: 1500 });
        const m = T.mark();
        const h = await P.highest('numberseven', async () => {
          if (step.verb) await T.act(step.verb, step.item ?? null, step.target);
          else {
            await T.hotspot(step.target);
            await T.must(() => T.settled(true) && !T.fading(), 'the click never ended', { ms: 120000, skip: true });
          }
          await P.calm(1000);
        });
        const s = e.state;
        return { ...h, lines: T.since(m).lines.map((l) => l.text), grown: !!s.getFlag('c4Grown'), sevenHas: s.chars.numberseven.inventory.includes('xxl'), room: s.chars.numberseven.room };
      },
      { def: X, step: tr.step }
    );
    tab.ok(
      `§9.10.10 the capsule never reaches the leaf with Seven: ${tr.label} — he never climbs (his feet stay below y 250; a climb takes them up to y 104), the capsule stays his, no growing, and he says "Squeak! (With a capsule? I need my paws!)" (§3, §6.31 row 1)`,
      !r.err && r.minY >= 250 && r.sevenHas && !r.grown && r.room === 'kitchen' && r.lines.some((l) => /^Squeak! \(With a capsule\? I need my paws!\)$/.test(l)),
      `highest y ${r.minY}; ${r.lines.slice(0, 3).join(' | ')}${r.err ? `; ${r.err}` : ''}`
    );
  }
  // Mouse Town's lift with the capsule.
  const lift = await partyIn(tab, async () => {
    const T = window.__t, P = T.party, e = window.__engine;
    await P.jump({ id: 'items: lift with the capsule', from: 'c4-handover', put: { numberseven: { room: 'mousetown', pos: { x: 940, y: 410 } } } }, { quiet: 1500 });
    const m = T.mark();
    const r = await T.verbOn('use', 'lift');
    await P.calm(1000);
    return { lines: r.lines.map((l) => l.text), all: T.since(m).lines.map((l) => l.text), room: e.state.chars.numberseven.room, has: e.state.chars.numberseven.inventory.includes('xxl') };
  });
  tab.ok('§9.10.10 Mouse Town: Seven with the capsule does not ride the lift (he stays, the capsule his)', lift.room === 'mousetown' && lift.has && lift.all.some((l) => /With a capsule\? I need my paws/.test(l)), `${lift.room}; ${lift.all.join(' | ')}`);
  // The positive control: c4-drop as it is, Use the pipe — he climbs, F1, the capsule used.
  const ok = await partyIn(tab, async () => {
    const T = window.__t, P = T.party, e = window.__engine;
    await P.jump('c4-drop', { quiet: 1500 });
    const h = await P.highest('numberseven', async () => {
      await T.verbOn('use', 'pipe4');
      await P.calm(1000);
    });
    return { ...h, grown: !!e.state.getFlag('c4Grown') };
  });
  tab.ok('§9.10.10 the control: c4-drop as it is (Peanut has the capsule), Use the pipe → Seven climbs (y < 200) and F1 grows Grandpa', ok.minY < 200 && ok.grown, `highest y ${ok.minY}, c4Grown ${ok.grown}${ok.err ? `; ${ok.err}` : ''}`);
}

const PARTY_DEAD_1 = ['c4-parcel', 'c4-lost', 'c4-dark', 'c4-light', 'c4-plan', 'c4-phone', 'c4-tin', 'c4-call', 'c4-arrive'];
const PARTY_DEAD_2 = ['c4-gate', 'c4-shadow', 'c4-scrum', 'c4-referee', 'c4-marble', 'c4-final'];
const PARTY_DEAD_3 = ['c4-prize', 'c4-handover', 'c4-grandma', 'c4-jobs', 'c4-bald', 'c4-drop', 'c4-present', 'c4-end'];

const PARTY_JOBS = [
  { name: 'party-park-a', run: partyJob((tab) => partyPark(tab, PARTY_PARK_ROOMS.slice(0, 2))) },
  { name: 'party-park-b', run: partyJob((tab) => partyPark(tab, PARTY_PARK_ROOMS.slice(2))) },
  { name: 'party-switch-a', run: partyJob((tab) => partySwitch(tab, ['T1', 'T2'])) },
  { name: 'party-switch-b', run: partyJob((tab) => partySwitch(tab, ['T3', 'T4'])) },
  { name: 'party-arrival', run: partyJob(partyArrival) },
  { name: 'party-saves-scenes', run: partyJob(partySavesScenes) },
  { name: 'party-saves-turns', run: partyJob(partySavesTurns) },
  { name: 'party-deadends-1', run: partyJob((tab) => partyDeadEnds(tab, PARTY_DEAD_1)) },
  { name: 'party-deadends-2', run: partyJob((tab) => partyDeadEnds(tab, PARTY_DEAD_2)) },
  { name: 'party-deadends-3', run: partyJob((tab) => partyDeadEnds(tab, PARTY_DEAD_3)) },
  { name: 'party-items', run: partyJob(partyItems) },
];
// ======== END REGION party ========

// ---- run ------------------------------------------------------------------------------------------

const JOBS = [...HARNESS_JOBS, ...STATIC_JOBS, ...PLAY_JOBS, ...TIMING_JOBS, ...SWEEP_JOBS, ...HINT_JOBS, ...PARTY_JOBS];

/** Run one job in a tab of its own; anything it throws is one FAIL, with a screenshot. */
async function runJob(job) {
  const t0 = Date.now();
  const tab = job.browser === false ? staticTab(job.name) : await newTab(job.name);
  const limit = Number(process.env.C4_JOB_MS ?? 30 * 60 * 1000);
  let timer = null;
  try {
    const running = Promise.resolve().then(() => job.run(tab));
    running.catch(() => {});
    await Promise.race([running, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`the job took more than ${Math.round(limit / 1000)} s (C4_JOB_MS)`)), limit)))]);
  } catch (err) {
    if (tab.crashed) tab.ok('ran to the end', false, 'the browser tab crashed (out of memory?)');
    else {
      await tab.shot?.('failed');
      const where = tab.page ? ` — in the ${await tab.room().catch(() => '?')} as ${await tab.active().catch(() => '?')}; last lines: ${await tab.lastLines()}` : '';
      tab.ok('ran to the end', false, `${err?.message ?? err}${where}`);
    }
  } finally {
    clearTimeout(timer);
    await tab.close().catch((err) => check(`[${job.name}] the tab closed`, false, err?.message ?? String(err)));
  }
  console.log(`  (job ${job.name}: ${Math.round((Date.now() - t0) / 1000)} s)`);
}

/** The post-checks over every line and toast of every tab (§9.10.5, .6, .12, .13). */
function postChecks() {
  console.log(`\nPOST-CHECKS over ${ALL_LINES.length} lines and ${ALL_TOASTS.length} toasts of ${TAB_NAMES.length} tabs (${TAB_NAMES.join(', ')}):`);
  const show = (l) => `[${l.job}] ${l.room}, ${l.who ?? '?'}: "${l.text.replace(/\n/g, ' ')}"`;
  const lines = ALL_LINES.filter((l) => l.text !== '▼');

  // §9.10.5: every animal line starts with its sound; its bracket ≤ 41 characters.
  const animal = lines.filter((l) => ANIMALS.includes(l.who) || (l.c4 && ANIMALS_C4.includes(l.who)));
  const badAnimal = animal.map((l) => [l, animalProblem(l.text)]).filter(([, p]) => p);
  for (const [l, p] of badAnimal) console.log(`    ${show(l)} — ${p}`);
  check(`§9.10.5 animal lines: each by ${[...ANIMALS, ...ANIMALS_C4].join('/')} starts with its sound, its bracket at most 41 characters (${animal.length} lines)`, badAnimal.length === 0, `${badAnimal.length} wrong`);

  // §9.10.6: every chapter-4 line's speaker inside the camera's view when it came up.
  const c4lines = lines.filter((l) => l.c4 && C4_ROOMS.includes(l.room));
  const judged = c4lines.filter((l) => l.who && l.seen && l.alive && l.roomNow === l.room);
  const off = judged.filter((l) => !l.inView);
  for (const l of off) console.log(`    ${show(l)} — feet at ${l.x},${l.y} in a ${l.view.w}×${l.view.h} view (sprite ${l.box.top}…${l.box.bottom}${l.zoom !== 1 ? `, zoom ${l.zoom}` : ''}${l.pan ? ', camera panned' : ''}${l.voice ? ', a voice' : ''})`);
  const unjudged = c4lines.length - judged.length;
  check(`§9.10.6 speaker on screen: every chapter-4 line's speaker inside the camera's view (${judged.length} lines judged; ${unjudged} not: no speaker actor, skipped within two frames, or the room left)`, off.length === 0, `${off.length} off screen`);

  // §9.10.12: no text without its German.
  const noGerman = [...lines.filter((l) => l.noGerman), ...ALL_TOASTS.filter((x) => x.noGerman)];
  for (const l of noGerman) console.log(`    ${show(l)} — no German in the game's lookup`);
  for (const m of MISSES) console.log(`    [${m.job}] engine.glossMisses: "${m.text}"`);
  check(`§9.10.12 German: engine.glossMisses empty in every tab, and every line and toast heard has its German (${lines.length} lines, ${ALL_TOASTS.length} toasts)`, noGerman.length === 0 && MISSES.length === 0, `${MISSES.length} misses, ${noGerman.length} without German`);

  // §9.10.13: no past form in a line heard while c4Started.
  const past = lines.filter((l) => l.c4).map((l) => [l, pastWords(l.text)]).filter(([, w]) => w.length);
  for (const [l, w] of past) console.log(`    ${show(l)} — ${w.join(', ')}`);
  check(`§9.10.13 present tense: no past form in the ${lines.filter((l) => l.c4).length} lines heard in chapter 4`, past.length === 0, `${past.length} lines`);
}

// The job names: unique, each with its region's prefix.
const PREFIX = new Map([...HARNESS_JOBS.map((j) => [j, 'harness-']), ...STATIC_JOBS.map((j) => [j, 'static-']), ...PLAY_JOBS.map((j) => [j, 'play-']), ...TIMING_JOBS.map((j) => [j, 'timing-']), ...SWEEP_JOBS.map((j) => [j, 'sweep-']), ...HINT_JOBS.map((j) => [j, 'hints-']), ...PARTY_JOBS.map((j) => [j, 'party-'])]);
const badNames = JOBS.filter((j, i) => !j.name?.startsWith(PREFIX.get(j)) || JOBS.findIndex((x) => x.name === j.name) !== i || typeof j.run !== 'function');
check(`the jobs: ${JOBS.length}, each { name, run } with its region's prefix, every name once`, badNames.length === 0, badNames.map((j) => j.name).join(', '));

// C4_JOBS=<substring,…>: only the jobs whose name contains one of them.
const only = process.env.C4_JOBS?.split(',').map((x) => x.trim()).filter(Boolean);
const chosen = JOBS.filter((j) => !only?.length || only.some((s) => j.name.includes(s)));
if (only?.length) console.log(`  (C4_JOBS: ${chosen.map((j) => j.name).join(', ') || 'no job'})`);
for (const job of chosen.filter((j) => j.browser === false)) await runJob(job);
const tabJobs = chosen.filter((j) => j.browser !== false);
if (tabJobs.length) {
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const limit = tabLimit(tabJobs.length, 'C4_PARALLEL');
  console.log(`  (${tabJobs.length} tab jobs, at most ${limit} at a time)`);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < tabJobs.length) await runJob(tabJobs[next++]);
    })
  );
  await browser.close();
  postChecks();
}
if (MEASURED.length) {
  console.log(`\nMEASURED (game clock / stopwatch; fail above ${TIME_LIMIT} s, warn above ${Math.round(TIME_WARN * 100)} % of the table):`);
  for (const t of MEASURED) {
    const flag = t.game === undefined ? ' NEVER ENDED' : t.game > TIME_LIMIT ? ' FAIL' : t.over ? ` WARN (${Math.round((t.game / t.expect) * 100)} % of ${t.expect} s)` : '';
    console.log(`  [${t.job}] ${t.label.padEnd(56)} ${t.game?.toFixed(1) ?? '–'} s / ${t.wall?.toFixed(1) ?? '–'} s  (table ${t.expect ?? '–'} s)${flag}`);
  }
}
console.log(`  (${WARNINGS.length} warnings; the suite took ${Math.round((Date.now() - suiteT0) / 1000)} s)`);
