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
// §9.10 items 7 (every hotspot with every character) and 9 (the defaults of
// §1.6.6). Job names start with `sweep-`.
//
// Item 7 (the jobs sweep-<rooms>): each jump to a dev scene of the job's
// group (the German help on, so `engine.glossMisses` counts) sweeps every
// member in the active member's room — the scene's active one first, then
// the others, switched to by their number key. For each: a quick save (F5),
// then through the real UI (the verb's button, the item's slot, a click on
// the room where the room's own hit test finds the target, and 3 px around
// it too, clear of the buttons drawn over the room): every verb on every
// visible hotspot; Give of every carried item to every other member there;
// and Look at, Use and Use-with of the member's own items (the slots). What
// a click starts plays out at once: the approach walk is finished (as Esc's
// finishWalks does: a region at its end is entered, one crossed on the way
// is not), each line is skipped (the engine's skipLine) three frames after
// it came up, a scene with more than three lines or 4 s is fast-forwarded
// with Esc, a dialog is left by an ending choice. The click's target is
// checked (the room's performVerb got that hotspot, verb and item). In a
// scrolling room the member first walks towards a hotspot off screen (floor
// clicks); one no click reaches is acted on directly (RoomScene.performVerb,
// as the click would) and warned about. An interaction that changed the
// state (flags, rooms, inventories, the active member, the other members'
// places, used choices) is undone by a quick load (F9), which must give the
// state back exactly. Every line any actor says (Actor.say, recorded in the
// page: also those Esc fast-forwards, which the harness's recorder never
// sees) and every toast is judged:
// - no chapter-1–3 line while `c4Started`: a text is chapter 1–3's when it
//   is written (a t() call) in the game's code outside chapter 4's — the
//   files chapter 4 added and the `// ---- chapter 4` sections of the
//   revisited files (SWEEP_C4_FILES; the files all chapters share are
//   neither) — and nowhere in chapter 4's; allowed are the strings the spec
//   marks (ch1)/(ch2)/(ch3) (SWEEP_REUSED) and, for Kit's Look only, a
//   hotspot's chapter-1–3 Look string (§1.6.7 R1.2: the engine got that
//   very string from the hotspot). A line found in no source fails too
//   (it cannot be judged);
// - no Kit line said by an animal: every line of `peanut`, `peanutonkit`,
//   `numberseven` (and, in chapter 4, `peanutvoice`, `seven`) is an animal
//   line (§1.6.5: its sound first; the harness's animalProblem);
// - no Kit line (`player`, `kitvoice`) while an animal is active beyond
//   those the spec gives her: the helper line of the row the state chose
//   (§1.6.9, c4.ts helperFor) and SWEEP_KIT_FOR_ANIMALS;
// - every line and toast has its German, `glossMisses` stays empty;
// - no exception and no console error (the harness's own check too);
// - item 9 from the same data: every answer the engine took from the
//   defaults is the active member's own (SWEEP_DEFAULTS), the animals' Look
//   alternating.
// Each scene prints its interactions per member.
//
// Item 9 (the job sweep-defaults): in a fresh tab, for each member, each
// verb's default through the real UI on a hotspot the engine has no own
// answer for (none for a verb: the engine's string read while that member
// is active), the animals' Look twice in a row (1st and 2nd time), no
// effect (Use + item), not wanted (Give + item), no combine (item on item),
// Look at an own item, can't reach (read: no walk in chapter 4 is blocked);
// then, in the same tab, a chapter-4 scene with an animal active and the
// chapter-3 scene c4-seam after it: Kit's defaults again.

/** §1.6.6, typed from the spec: each member's default per verb (Look at:
 *  the 1st/3rd/… and the 2nd/4th/… time; Kit has one), and the other
 *  defaults. Kit's `itemLook` is the game's "Hmm. My <item>." */
const SWEEP_DEFAULTS = {
  player: {
    give: 'I want to keep it.', pickup: "I don't need that.", use: "I can't use that.", open: "I can't open that.",
    lookat: ["It's nothing special."], push: "It doesn't move.", close: "It isn't open.", talkto: "It can't talk.", pull: "Nope. It doesn't move.",
    cantReach: "I can't go there.", noEffect: "That doesn't work.", notWanted: 'Nobody wants that here.', noCombine: "These things don't go together.",
    itemLook: (name) => `Hmm. My ${name}.`,
  },
  peanut: {
    give: "Toot. (No. It's MINE now.)", pickup: 'Toot! (Too big for my trunk!)', use: "Toot. (My trunk is too short. I'm a BABY!)", open: "Toot. (I can't open it. KIT can!)",
    lookat: ['Toot? (What is it? Can I eat it?)', 'Toot. (Sniff, sniff… Not food. Boring.)'], push: "Toot! (Hnnng! … I'm a SMALL elephant.)", close: "Toot? (Close it? It isn't open.)",
    talkto: 'Toot! (Hello!) … (No answer.)', pull: 'Toot! (Pull, pull… Now my trunk is LONG!)',
    cantReach: 'Toot? (Too far for my little legs.)', noEffect: 'Toot? (Nothing. … Maybe a BIGGER toot?)', notWanted: 'Toot! (Nobody wants it. More for me!)',
    noCombine: "Toot? (Those two? I'm ONE WEEK old!)", itemLook: () => 'Toot! (Mine!)',
  },
  numberseven: {
    give: 'Squeak! (No! Mice keep things!)', pickup: "Squeak! (Too heavy! I'm a MOUSE!)", use: 'Squeak. (My paws are too small. … But CUTE.)', open: "Squeak. (I can't open it. KIT can!)",
    lookat: ['Squeak? (Is it cheese? … No.)', 'Squeak. (Not cheese. Next!)'], push: 'Squeak! (Push… push… I need a BIGGER mouse.)', close: 'Squeak? (Close it? Mice never close things.)',
    talkto: "Squeak? (Hello? … It can't speak Mouse.)", pull: 'Squeak! (I pull with my teeth! … No.)',
    cantReach: 'Squeak? (Too far for a little mouse.)', noEffect: 'Squeak? (Nothing. … Boring!)', notWanted: 'Squeak! (Nobody wants it. Fine!)',
    noCombine: "Squeak? (Those two? … Mice don't DO that.)", itemLook: () => 'Squeak! (Mine!)',
  },
};
const SWEEP_VERBS = ['give', 'pickup', 'use', 'open', 'lookat', 'push', 'close', 'talkto', 'pull'];
const SWEEP_NAMES = { player: 'Kit', peanut: 'Peanut', numberseven: 'Seven' };

/** The files chapter 4 added: all their texts are chapter 4's. */
const SWEEP_C4_FILES = ['c4.ts', 'rooms/underbed.ts', 'rooms/mousetown.ts', 'art/underbed.ts', 'art/mousetown.ts', 'art/c4icons.ts', 'art/cast/grandpa.ts'];
/** The files every chapter shares (the engine's UI strings — Kit's defaults
 *  are §1.6.6's (ch1) ones —, the gloss, the dev scenes, the cast's names,
 *  the music): neither chapter 1–3's nor chapter 4's. */
const SWEEP_SHARED_FILES = ['strings.ts', 'lang.ts', 'dev.ts', 'index.ts', 'module.ts', 'music.ts', 'actors.ts'];
/** The revisited rooms: each must have a chapter-4 section. */
const SWEEP_C4_SECTIONS = ['rooms/bedroom.ts', 'rooms/attic.ts', 'rooms/kitchen.ts'];
/** The chapter-1–3 strings the spec reuses on purpose (marked (ch1), (ch2),
 *  (ch3): "reused byte for byte"), with where. */
const SWEEP_REUSED = new Map([
  ['Toot!', '(ch1)'], ['Toot?', '(ch1)'], ['TOOOOOOOOT!', '(ch1)'], ['Squeak!', '(ch1)'], ['Zzz…', '(ch3)'],
  ['What now, Wanda?', '(ch2) D10'], ['TO BE CONTINUED…', '(ch3) the end'], ['No. The plant is asleep. Shhh!', '(ch3) §1.3'],
  ['Bye, Kit!', '(ch2)'], ['Bye, Grandpa!', '(ch2)'], ['Nobody. Bye!', '(ch2)'], ['Are you OK?', '(ch2)'],
  ["They're for Peanut. Not for me!", '(ch2) §3, Use peanuts'], ["That's OK.", '(ch1) S13'], ["Sorry, I'm late!", '(ch1) S13'],
  ['Ten minutes later…', '(ch2)'], ['Shhh!', '(ch2)'], ["Matchbox houses. A sock bed. A little table. It's a mouse town!", '(ch2)'],
  ['La la la… la la la!', '(ch2)'], ['Good boy, Peanut!', '(ch1)'], ['GROW-A-PET XXL: "Add MORE water!"', '(ch3)'],
  ['GOAL! … Er, I mean: LATE!', '(ch3)'], ["DON'T RUN!", '(ch1)'], ['Chapter three? … OK. NOW!', '(ch3)'], ['Bless you!', '(ch1)'], ['ACHOO!', '(ch1)'],
]);
/** …and the reused chapter-1–3 texts built at run time (no literal to match). */
const SWEEP_REUSED_RE = [
  [/^This is Peanut\. He's from India\. He's one day old\.( He likes peanuts\.)?( He doesn't like mice\.)?$/, "§3: Kit's look at the `peanut` item until c4GrandpaLost is chapter 1's (ch1)"],
];
/** Kit's lines while an animal is active that the spec gives her (besides
 *  the helper line of §1.6.9, which the page reads from c4.ts per click). */
const SWEEP_KIT_FOR_ANIMALS = new Map([
  ['Peanut! No MORE water!', '§1.6.6 water: Peanut uses or picks up water with Kit in the room'],
  ['My phone! Thank you, Peanut!', '§2.0 give table: Peanut gives Kit the phone (S9b)'],
  ['My old blue marble! I love it!', '§2.0 give table: Peanut gives Kit the marble'],
  ["Thank you, Seven! You're the BEST.", '§2.0 give table: Seven gives Kit the capsule'],
]);

/** The English texts of the game by chapter, from the sources (built once):
 *  { c4, ch13, shared: Map(text → file:line), templates: [{ re, kind, where }],
 *  sections: { file: [[from, to]] } }. */
let SWEEP_SRC = null;
function sweepSources() {
  if (SWEEP_SRC) return SWEEP_SRC;
  const re = /(?:\bt\(|\bkit\(ctx,)\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3\s*[,)]/gs;
  const unesc = (s) =>
    s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, c) => {
      if (c[0] === 'u' && c.length > 1) return String.fromCodePoint(parseInt(c.replace(/[u{}]/g, ''), 16));
      if (c[0] === 'x' && c.length === 3) return String.fromCharCode(parseInt(c.slice(1), 16));
      return { n: '\n', t: '\t', r: '\r', 0: '\0' }[c] ?? c;
    });
  const out = { c4: new Map(), ch13: new Map(), shared: new Map(), templates: [], sections: {} };
  for (const file of englishFiles()) {
    const rel = file.slice(SRC.length).replace(/\\/g, '/');
    const src = readFileSync(file, 'utf8');
    const lines = src.split('\n');
    const ranges = [];
    let open = null;
    lines.forEach((l, i) => {
      if (/^\/\/ ---- chapter 4\b/.test(l)) open ??= i + 1;
      else if (open !== null && /^\/\/ ---- the room\b/.test(l)) {
        ranges.push([open, i + 1]);
        open = null;
      }
    });
    if (open !== null) ranges.push([open, lines.length + 1]);
    if (ranges.length) out.sections[rel] = ranges;
    for (const m of src.matchAll(re)) {
      const line = src.slice(0, m.index).split('\n').length;
      const kind = SWEEP_C4_FILES.includes(rel) || ranges.some(([a, b]) => line >= a && line < b) ? 'c4' : SWEEP_SHARED_FILES.includes(rel) ? 'shared' : 'ch13';
      const where = `${rel}:${line}`;
      if (m[1] === '`' && m[2].includes('${')) {
        const parts = m[2].split(/\$\{[^}]*\}/).map((p) => unesc(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        out.templates.push({ re: new RegExp('^' + parts.join('[\\s\\S]*?') + '$'), kind, where });
      } else if (!out[kind].has(unesc(m[2]))) out[kind].set(unesc(m[2]), where);
    }
  }
  return (SWEEP_SRC = out);
}
/** A text's chapter: { kind: 'c4' | 'shared' | 'ch13' | 'reused' | 'unknown', where }. Chapter 4's first (a
 *  text chapter 4 writes again is its own), then the shared files, the spec's reuses, chapters 1–3. */
function sweepKind(text) {
  const s = sweepSources();
  for (const kind of ['c4', 'shared']) {
    if (s[kind].has(text)) return { kind, where: s[kind].get(text) };
    const tp = s.templates.find((x) => x.kind === kind && x.re.test(text));
    if (tp) return { kind, where: tp.where };
  }
  if (SWEEP_REUSED.has(text)) return { kind: 'reused', where: SWEEP_REUSED.get(text) };
  const rr = SWEEP_REUSED_RE.find(([r]) => r.test(text));
  if (rr) return { kind: 'reused', where: rr[1] };
  if (s.ch13.has(text)) return { kind: 'ch13', where: s.ch13.get(text) };
  const tp = s.templates.find((x) => x.kind === 'ch13' && x.re.test(text));
  if (tp) return { kind: 'ch13', where: tp.where };
  return { kind: 'unknown', where: null };
}
/** The classifier's footing: every chapter-4 file and section is there and holds texts. */
function sweepSourcesOk(tab) {
  const s = sweepSources();
  const missing = SWEEP_C4_FILES.filter((f) => !englishFiles().some((p) => p.endsWith(f)));
  const noSection = SWEEP_C4_SECTIONS.filter((f) => !s.sections[f]?.length);
  tab.ok(
    `the text sources: ${s.c4.size} chapter-4 texts (the ${SWEEP_C4_FILES.length} files chapter 4 added, its sections in ${Object.keys(s.sections).length} files), ${s.ch13.size} of chapters 1–3, ${s.shared.size} shared`,
    !missing.length && !noSection.length && s.c4.size > 500 && s.ch13.size > 1000,
    missing.length || noSection.length ? `missing: ${[...missing, ...noSection.map((f) => `the chapter-4 section of ${f}`)].join(', ')}` : ''
  );
}

/** In the page (PAGE_EXT): every Actor.say and every call of the room's
 *  performVerb, recorded with the sweep's interaction; errors with it; and
 *  the sweep's steps on `window.__t`. Self-contained. */
function sweepLib() {
  const E = () => window.__engine;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const S = (window.__sweep = { says: [], errs: [], verbs: [], k: null, kLast: null, proto: null, scene: null, ui: null, offered: [], skipped: -1, skipFrame: 0, c4: null });
  const noteErr = (msg) => S.errs.push({ k: S.k, after: S.kLast, msg: String(msg).slice(0, 500) });
  window.addEventListener('error', (ev) => noteErr(ev.error?.stack ?? ev.message));
  window.addEventListener('unhandledrejection', (ev) => noteErr(ev.reason?.stack ?? ev.reason));
  const cerr = console.error;
  console.error = function (...a) {
    noteErr(a.map((x) => x?.stack ?? String(x)).join(' '));
    return cerr.apply(this, a);
  };
  const lookup = (text) => {
    try {
      const g = E().glossLookup?.(text);
      return { de: g ?? null, noDe: g === undefined };
    } catch {
      return { de: null, noDe: true };
    }
  };
  const hook = () => {
    const rs = E()?.roomScene, ui = E()?.uiScene;
    if (!rs?.actors || !ui) return false;
    if (S.ui !== ui) {
      const pc = ui.presentChoices;
      ui.presentChoices = function (texts) {
        S.offered = [...texts];
        return pc.call(this, texts);
      };
      S.ui = ui;
    }
    if (S.scene !== rs) {
      const pv = rs.performVerb;
      rs.performVerb = function (h, verb, item) {
        S.verbs.push({ k: S.k, id: h?.id ?? null, verb, item: item ?? null });
        return pv.call(this, h, verb, item);
      };
      S.scene = rs;
    }
    if (!S.proto) {
      const a = rs.actors.values().next().value;
      if (!a) return false;
      const proto = Object.getPrototypeOf(a);
      const say = proto.say;
      proto.say = function (text, opts) {
        try {
          const e = E(), s = e.state;
          S.says.push({ i: S.says.length, k: S.k, after: S.kLast, who: this.def?.id ?? null, text: String(text), active: s.activeChar, room: s.currentRoom, c4: !!s.getFlag('c4Started'), skipping: !!e.skipping, ...lookup(String(text)) });
        } catch {
          /* the recorder never stops a line */
        }
        return say.call(this, text, opts);
      };
      S.proto = proto;
    }
    return true;
  };
  const poll = () => {
    try {
      if (hook()) return;
    } catch {
      /* the game is still coming up */
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);

  const install = () => {
    const T = window.__t;
    if (!T) return void requestAnimationFrame(install);
    const shown = (h) => !h.visible || h.visible(E().state);
    /** Whether an interactive object of the UI scene (DEV, DE, the gear, the sound, the strip) is at a screen point. */
    const uiAt = (sx, sy) => {
      const hit = (o) => o.visible && ((o.input?.enabled && o.getBounds?.()?.contains(sx, sy)) || (o.list ?? []).some(hit));
      return E().uiScene.children.list.some(hit);
    };
    const clear = (sx, sy) => sx > 8 && sx < 952 && sy > 8 && sy < 442 && T.clearOfUi(sx, sy) && !uiAt(sx, sy);
    /** The state an interaction may change (the active member's own place excepted). */
    T.sweepSnap = () => {
      const e = E(), s = e.state, rs = e.roomScene;
      const chars = {};
      for (const id of Object.keys(s.chars).sort()) {
        const c = s.chars[id];
        const a = id !== s.activeChar && c.room === s.currentRoom ? rs.actors.get(id) : null;
        const at = (p) => (p ? `${Math.round(p.x / 3)},${Math.round(p.y / 3)}` : null);
        chars[id] = { room: c.room, inv: [...(c.inventory ?? [])].join(','), pos: id === s.activeChar ? null : at(c.pos), live: at(a) };
      }
      const flags = {};
      for (const k of Object.keys(s.flags).sort()) flags[k] = s.flags[k];
      return { room: s.currentRoom, built: rs.roomDef?.id ?? null, active: s.activeChar, party: s.party.join(','), chars, flags, used: [...(s.usedChoices ?? [])].join('|') };
    };
    T.sweepDiff = (a, b) => {
      const d = [];
      for (const k of ['room', 'built', 'active', 'party', 'used']) if (a[k] !== b[k]) d.push(`${k}: ${a[k]} → ${b[k]}`);
      for (const id of new Set([...Object.keys(a.chars), ...Object.keys(b.chars)])) {
        const x = a.chars[id] ?? {}, y = b.chars[id] ?? {};
        for (const f of ['room', 'inv', 'pos', 'live']) if (x[f] !== y[f]) d.push(`${id}.${f}: ${x[f]} → ${y[f]}`);
      }
      for (const f of new Set([...Object.keys(a.flags), ...Object.keys(b.flags)])) if (JSON.stringify(a.flags[f]) !== JSON.stringify(b.flags[f])) d.push(`${f}: ${JSON.stringify(a.flags[f])} → ${JSON.stringify(b.flags[f])}`);
      return d;
    };
    /** Where the engine's answer comes from (read as RoomScene.resolveScript
     *  and UIScene.onSlotClick do, without reading a default's getter): 'own'
     *  (the hotspot's or item's), or 'default' with the default's key. */
    T.sweepSource = (task) => {
      const e = E(), { id, verb, item, with: other } = task;
      if (id === '@item') {
        const it = e.items[item];
        // An item used at once (UIScene.onSlotClick: `useNow`) never gets to the second.
        if (other && it.use && (it.useNow || !e.forgivingItems)) return { src: 'own' };
        if (other) {
          const o = e.items[other];
          return it.combine?.[other] !== undefined || o.combine?.[item] !== undefined ? { src: 'own' } : { src: 'default', key: 'noCombine' };
        }
        if (verb === 'lookat') return it.lookAt !== undefined ? { src: 'own' } : { src: 'default', key: 'itemLook' };
        return it.use !== undefined ? { src: 'own' } : { src: 'default', key: 'use' };
      }
      const h = e.roomScene.roomDef.hotspots.find((x) => x.id === id && shown(x));
      if (item) {
        const kind = verb === 'give' ? 'give' : 'use', alt = kind === 'give' ? 'use' : 'give', oi = h.onItem;
        if (oi?.[kind]?.[item] !== undefined || (e.forgivingItems && oi?.[alt]?.[item] !== undefined)) return { src: 'own' };
        return { src: 'default', key: kind === 'give' ? 'notWanted' : 'noEffect' };
      }
      const v = h.on?.[verb];
      return v === undefined ? { src: 'default', key: verb } : { src: 'own', line: typeof v === 'string' ? v : null };
    };
    /** Where a click reaches hotspot `id` (`to`: the member an item is given
     *  to — RoomScene.partyMemberAt decides then): a point the room's own hit
     *  test gives it, and 3 px around it too; on screen and clear of the UI
     *  drawn over the room (4 px around too) if possible, near its middle.
     *  { x, y, sx, sy, onScreen } or null. */
    T.sweepSpot = (id, to = null) => {
      const e = E(), rs = e.roomScene, cam = rs.cameras.main, v = cam.worldView, z = cam.zoom;
      const h = rs.roomDef.hotspots.find((x) => x.id === id && shown(x));
      if (!h) return null;
      let bx, mid;
      const a = to ? rs.actors.get(to) : h.actor ? rs.actors.get(h.actor) : null;
      if (a) {
        const b = a.sprite.getBounds();
        bx = { x: b.x - 6, y: b.y - 6, w: b.width + 12, h: b.height + 12 };
        mid = { x: a.x, y: a.y - a.sprite.displayHeight * 0.55 };
      } else if (h.rect) {
        bx = { ...h.rect };
        mid = { x: bx.x + bx.w / 2, y: bx.y + bx.h / 2 };
      } else if (h.polygon) {
        const xs = h.polygon.map((p) => p.x), ys = h.polygon.map((p) => p.y);
        bx = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
        mid = { x: bx.x + bx.w / 2, y: bx.y + bx.h / 2 };
      } else return null;
      const hit = (x, y) => (to ? rs.partyMemberAt({ x, y })?.def.id === to : rs.hotspotAt({ x, y })?.id === id);
      const around = [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2], [2, -2], [-2, 2]];
      // A grid of at most 24 × 24 points, nearest the middle first; the first one fit wins.
      const nx = Math.max(1, Math.min(24, Math.floor(bx.w / 2))), ny = Math.max(1, Math.min(24, Math.floor(bx.h / 2)));
      const pts = [];
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < ny; j++) {
          const x = bx.x + ((i + 0.5) * bx.w) / nx, y = bx.y + ((j + 0.5) * bx.h) / ny;
          pts.push({ x, y, d: Math.hypot(x - mid.x, y - mid.y) });
        }
      }
      pts.sort((p, q) => p.d - q.d);
      let off = null;
      for (const { x, y } of pts) {
        if (!hit(x, y) || !around.every(([dx, dy]) => hit(x + dx, y + dy))) continue;
        const sx = (x - v.x) * z, sy = (y - v.y) * z;
        if (clear(sx, sy) && [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([dx, dy]) => clear(sx + dx, sy + dy))) return { x, y, sx, sy, onScreen: true };
        off ??= { x, y, sx, sy, onScreen: false };
      }
      return off;
    };
    /** Skip the newest line (the engine's skipLine) once it has been drawn
     *  for three frames (the recorder reads its speaker's place at two). */
    const skipNew = () => {
      const e = E(), L = window.__lines ?? [], last = L[L.length - 1];
      if (!last || !(e.dialogMode || (e.busy && !e.interruptible))) return;
      const fr = window.__frame?.() ?? 0;
      if (fr - last.frame < 3) return;
      if (S.skipped === last.i && fr - S.skipFrame < 30) return;
      S.skipped = last.i;
      S.skipFrame = fr;
      e.events.emit('skipLine');
    };
    /** The camera where its follow puts it after the member's walk was finished at once. */
    const catchUp = () => {
      const e = E(), rs = e.roomScene, me = rs.actors.get(e.state.activeChar);
      if (me && !rs.cameraReleased) rs.cameras.main.centerOn(me.x, me.y);
    };
    /** Play out what runs: the approach walk finished, lines skipped, a long
     *  scene Esc'd, a dialog left by an ending choice (else its last). */
    const playOut = async () => {
      const e = E(), rs = e.roomScene;
      const ends = new Set();
      for (const d of Object.values(e.dialogs ?? {})) for (const n of Object.values(d.nodes ?? {})) for (const c of n.choices ?? []) if (c.end) ends.add(c.text);
      const g0 = e.gameTime, s0 = S.says.length;
      let picks = 0, still = 0, skipSince = null;
      const hang = (why) => {
        const me = rs.actors.get(e.state.activeChar);
        const now = `busy ${e.busy}, interruptible ${e.interruptible}, dialog ${e.dialogMode}, choices ${!!e.choicesShowing}, skipping ${e.skipping}, clickMayAct ${e.clickMayAct}, fading ${T.fading()}, walking ${!!me?.path}`;
        return Object.assign(new Error(`${why} (${now}; last lines: ${S.says.slice(-3).map((x) => `${x.who}: ${x.text}`).join(' | ')})`), { sweepHang: true });
      };
      for (let first = true; ; first = false) {
        if (!first) await raf();
        if (e.menuOpen) throw new Error('a menu opened');
        // Esc fast-forwards a scene within frames: 15 s of game time skipping is a scene that cannot end.
        skipSince = e.skipping ? skipSince ?? e.gameTime : null;
        if (skipSince !== null && e.gameTime - skipSince > 15000) throw hang('Esc does not end what it started (15 s of game time skipping)');
        if (e.choicesShowing) {
          still = 0;
          if (!e.clickMayAct) continue;
          if (++picks > 12) throw new Error(`a dialog that never ends (12 choices picked; now: ${S.offered.join(' | ')})`);
          await T.pick(S.offered.find((c) => ends.has(c)) ?? S.offered[S.offered.length - 1]);
          continue;
        }
        if (e.busy && e.interruptible) {
          const me = rs.actors.get(e.state.activeChar);
          if (me?.path) {
            me.finishWalk();
            catchUp();
          }
        } else if (e.busy && !e.dialogMode && !e.skipping && (S.says.length - s0 > 3 || e.gameTime - g0 > 4000)) T.key('Escape');
        else skipNew();
        if (!e.busy && !e.dialogMode && e.clickMayAct && !T.fading()) {
          if (++still >= 2) return;
        } else still = 0;
        if (e.gameTime - g0 > 180000) throw hang('what it started never ended (180 s of game time)');
      }
    };
    /** Walk the active member towards a hotspot off screen (a scrolling room): floor clicks, each walk finished at once. */
    const reveal = async (id, to) => {
      const e = E(), rs = e.roomScene;
      for (let n = 0; n < 8; n++) {
        const p = T.sweepSpot(id, to);
        if (!p || p.onScreen) return p;
        const c = rs.cameras.main, me = rs.actors.get(e.state.activeChar);
        const f = T.floorNear(p.x > c.scrollX + 480 ? c.scrollX + 900 : c.scrollX + 60, me.y);
        if (!f) return p;
        const seq = rs.interactionSeq;
        T.tap(f.sx, f.sy);
        if (!(await T.until(() => rs.interactionSeq !== seq, { ms: 1500 }))) return p;
        await playOut();
      }
      return T.sweepSpot(id, to);
    };
    /** One interaction (`task` { id: hotspot id or '@item', verb, item?,
     *  to? (the member given to), with? (the second item) }) through the real
     *  UI, played out. Returns its record. */
    T.sweepOne = async (task, k) => {
      const e = E(), rs = e.roomScene;
      const { id, verb, item = null, to = null, with: other = null } = task;
      await T.must(() => T.settled() && !T.fading() && !e.menuOpen, `no moment for ${verb} ${item ?? ''} → ${id}`, { ms: 60000, skip: true });
      hook();
      const s = e.state, member = s.activeChar;
      // A hotspot a scene hid for a moment (the kitchen's drop while it falls: 5 s) comes back by itself.
      if (id !== '@item') await T.until(() => rs.roomDef.hotspots.some((x) => x.id === id && shown(x)), { ms: 8000 });
      if (id !== '@item' && !rs.roomDef.hotspots.some((x) => x.id === id && shown(x))) return { k, ...task, member, gone: true };
      if (item && !s.inventory.includes(item)) return { k, ...task, member, gone: true };
      const before = T.sweepSnap();
      const helper = S.c4 ? S.c4.helperFor(s, S.c4.c4Row(s), 'kit') : null;
      const s0 = S.says.length, t0 = (window.__toasts ?? []).length, v0 = S.verbs.length, g0 = e.gameTime;
      let how = 'click', src = null, name = item ? e.items[item]?.name ?? item : null;
      S.k = k;
      try {
        if (id === '@item') {
          src = T.sweepSource(task);
          await T.verb(verb);
          await T.slot(item);
          if (verb === 'use' && e.pendingItem === item) {
            if (other) await T.slot(other);
            else {
              await T.must(() => e.clickMayAct, 'clickMayAct', { ms: 3000 });
              const sl = e.uiScene.invSlots.find((x) => x.itemId === item);
              const b = sl.bg.getBounds();
              T.tap(b.centerX, b.centerY);
            }
          } else if (other) how = 'at once';
          await T.until(() => e.busy || e.dialogMode, { ms: 500 });
        } else {
          let p = await reveal(id, to);
          src = T.sweepSource(task);
          await T.verb(verb);
          if (item) {
            await T.slot(item);
            if (e.pendingItem !== item) throw new Error(`${item}: not taken in hand for ${verb} → ${id}`);
          }
          p = T.sweepSpot(id, to);
          const kind = item ? (verb === 'give' ? 'give' : 'use') : verb;
          if (p?.onScreen) T.tap(p.sx, p.sy);
          else {
            how = p ? 'direct (off screen)' : 'direct (no point a click reaches)';
            const h = rs.roomDef.hotspots.find((x) => x.id === id && shown(x));
            e.playerActs++;
            void rs.performVerb(h, kind, item ?? undefined);
          }
          if (!(await T.until(() => S.verbs.length > v0, { ms: 1500 }))) throw new Error(`the click for ${verb} ${item ?? ''} → ${id} reached nothing (${how})`);
          const got = S.verbs[v0];
          if (got.id !== id || got.verb !== kind || (got.item ?? null) !== item) throw new Error(`the click for ${kind} ${item ?? ''} → ${id} reached ${got.verb} ${got.item ?? ''} → ${got.id}`);
        }
        await playOut();
      } finally {
        S.kLast = k;
        S.k = null;
      }
      const after = T.sweepSnap();
      return {
        k, ...task, member, room: s.currentRoom, c4: !!s.getFlag('c4Started'), how, src: src?.src ?? null, key: src?.key ?? null, line: src?.line ?? null, name, helper,
        says: S.says.slice(s0).filter((x) => x.k === k).length, toasts: (window.__toasts ?? []).slice(t0).map((x) => ({ text: x.text, noDe: x.noGerman, k })),
        diff: T.sweepDiff(before, after), ms: Math.round(e.gameTime - g0),
      };
    };
    T.sweepSave = async () => {
      const when = () => E().listSaves()[0]?.when ?? null;
      await T.must(() => T.settled() && !T.fading() && E().canSaveOrLoadNow, 'F5: never a moment', { ms: 60000, skip: true });
      const w0 = when();
      T.key('F5');
      await T.must(() => when() !== w0, 'F5 saved nothing', { ms: 5000 });
      return T.sweepSnap();
    };
    T.sweepRestore = async (base) => {
      await T.must(() => T.settled() && !T.fading() && E().canSaveOrLoadNow, 'F9: never a moment', { ms: 60000, skip: true });
      const pre = E().state;
      T.key('F9');
      await T.must(() => E().state !== pre && E().roomScene.roomDef?.id === E().state.currentRoom && !T.fading(), 'F9 loaded nothing', { ms: 30000 });
      await T.quiet(600);
      return T.sweepDiff(base, T.sweepSnap());
    };
    /** The tasks for the active member (hotspots left to right). */
    T.sweepTasks = () => {
      const e = E(), s = e.state, rs = e.roomScene, me = s.activeChar;
      const cx = (h) => (h.actor ? rs.actors.get(h.actor)?.x ?? 0 : h.rect ? h.rect.x + h.rect.w / 2 : h.polygon ? h.polygon.reduce((a, p) => a + p.x, 0) / h.polygon.length : 0);
      const hs = rs.roomDef.hotspots.filter(shown).sort((a, b) => cx(a) - cx(b)).map((h) => h.id);
      const mates = s.party.filter((id) => id !== me && s.chars[id]?.room === s.currentRoom);
      const inv = [...s.inventory];
      const tasks = [];
      for (const id of hs) for (const verb of T.SWEEP_VERBS) tasks.push({ id, verb });
      for (const item of inv) for (const m of mates) tasks.push({ id: T.MEMBER_SPOT[m], verb: 'give', item, to: m });
      for (const item of inv) tasks.push({ id: '@item', verb: 'lookat', item }, { id: '@item', verb: 'use', item });
      for (const a of inv) for (const b of inv) if (a !== b) tasks.push({ id: '@item', verb: 'use', item: a, with: b });
      return { hotspots: hs, mates, inv, tasks };
    };
    T.SWEEP_VERBS = ['give', 'pickup', 'use', 'open', 'lookat', 'push', 'close', 'talkto', 'pull'];
    /** Sweep the active member: F5, every task (from task `skip` on), F9
     *  after each that changed the state. An interaction that never ends
     *  ends the sweep here (`hung`): the page has to be loaded again. */
    T.sweepMember = async (skip = 0) => {
      const e = E();
      S.c4 ??= await T.c4();
      const base = await T.sweepSave();
      const plan = T.sweepTasks();
      const w0 = performance.now();
      const out = { member: e.state.activeChar, room: e.state.currentRoom, hotspots: plan.hotspots, mates: plan.mates, inv: plan.inv, tasks: plan.tasks.length, skipped: skip, recs: [], gone: [], restores: 0, hung: null };
      for (const [i, task] of plan.tasks.entries()) {
        if (i < skip) continue;
        const k = (S.kn = (S.kn ?? 0) + 1);
        const what = `${task.verb}${task.item ? ' ' + task.item : ''}${task.with ? ' + ' + task.with : ''} → ${task.id}`;
        let r;
        try {
          r = await T.sweepOne(task, k);
        } catch (err) {
          if (err.sweepHang) {
            out.hung = { task: i, k, ...task, member: out.member, room: out.room, what, msg: err.message };
            break;
          }
          err.message = `${out.member}: ${what}: ${err.message}`;
          throw err;
        }
        if (r.gone) {
          out.gone.push(`${task.verb}${task.item ? ' ' + task.item : ''}${task.with ? ' + ' + task.with : ''} → ${task.id}`);
          continue;
        }
        out.recs.push(r);
        if (r.diff.length) {
          out.restores++;
          const d = await T.sweepRestore(base);
          if (d.length) throw new Error(`the quick load did not give the scene back after ${task.verb} ${task.item ?? ''} → ${task.id} (${r.diff.join('; ')}): ${d.join('; ')}`);
        }
      }
      out.wall = Math.round(performance.now() - w0);
      return out;
    };
    /** Jump to dev scene `id` (its rests played: `quiet` ms), then sweep every member in the active member's room. */
    T.sweepScene = async (id, quiet, from = null) => {
      const e = E();
      const s0 = S.says.length, e0 = S.errs.length, t0 = (window.__toasts ?? []).length;
      // Resumed after a hang in a page loaded again (`from`: { member, task, kn }): the interaction numbers go on.
      if (from) S.kn = Math.max(S.kn ?? 0, from.kn);
      await T.jump(id, { quiet });
      const s = e.state, lead = s.activeChar;
      const here = [lead, ...s.party.filter((m) => m !== lead && s.chars[m]?.room === s.currentRoom)];
      const res = { id, room: s.currentRoom, here, members: [], misses: [], hung: null };
      let fresh = true;
      for (const [i, m] of here.entries()) {
        if (from && i < from.member) continue;
        // Every member from the scene's own staging: the one before ends
        // where its last walk took it, maybe in front of a hotspot.
        if (!fresh) await T.jump(id, { quiet });
        fresh = false;
        if (e.state.activeChar !== m) await T.switchTo(m, { by: 'key', quiet: 1500 });
        const r = await T.sweepMember(from && i === from.member ? from.task : 0);
        res.members.push(r);
        if (r.hung) {
          res.hung = { ...r.hung, memberIndex: i, kn: S.kn };
          break;
        }
      }
      res.says = S.says.slice(s0);
      res.errs = S.errs.slice(e0);
      res.toasts = (window.__toasts ?? []).slice(t0).map((x) => ({ text: x.text, noDe: x.noGerman }));
      res.misses = [...(e.glossMisses ?? [])];
      return res;
    };
    /** Item 9: one interaction for a default (see sweepOne) and what the active member said first. */
    T.sweepDefault = async (task) => {
      const k = (S.kn = (S.kn ?? 0) + 1);
      const s0 = S.says.length;
      const r = await T.sweepOne(task, k);
      const me = r.member;
      const first = S.says.slice(s0).find((x) => x.k === k && (x.who === me || (me === 'peanut' && x.who === 'peanutonkit')));
      return { ...r, first: first?.text ?? null };
    };
    /** Item 9: hotspots the engine has no own answer for, per verb (and with `item`: Use and Give). */
    T.sweepDefaultSpots = (item = null) => {
      const e = E(), rs = e.roomScene, s = e.state;
      const mine = Object.values(T.MEMBER_SPOT);
      const out = {};
      for (const h of rs.roomDef.hotspots.filter(shown)) {
        if (mine.includes(h.id) || !T.sweepSpot(h.id)?.onScreen) continue;
        for (const verb of item ? ['use', 'give'] : T.SWEEP_VERBS) {
          const src = T.sweepSource({ id: h.id, verb, item });
          if (src.src === 'default' && !out[verb]) out[verb] = h.id;
        }
      }
      return { room: s.currentRoom, active: s.activeChar, spots: out };
    };
  };
  install();
}
PAGE_EXT.push(sweepLib);

/** Run a job's scenes and judge them (item 7; and item 9 from the defaults met on the way). */
/** A job's body raced against its tab's crash: a page the machine's memory
 *  killed may leave Playwright's pending calls waiting, and the job would
 *  only end at its time limit (the harness reports the crash then). */
async function sweepGuarded(tab, body) {
  let onCrash = null;
  const crash = new Promise((_, reject) => tab.page.on('crash', (onCrash = () => reject(new Error('the browser tab crashed (out of memory?)')))));
  try {
    return await Promise.race([body(), crash]);
  } finally {
    tab.page.off('crash', onCrash);
  }
}

/** tab.start, again when a step of the page's boot timed out (under a heavy
 *  load the canvas can take longer than Playwright's 30 s for its bounding box). */
async function sweepStart(tab, target) {
  for (let n = 1; ; n++) {
    try {
      return await tab.start(target);
    } catch (err) {
      if (tab.crashed || n >= 3 || !/Timeout \d+ms exceeded/.test(err.message)) throw err;
      console.log(`  (note: [${tab.name}] the start timed out (${err.message.split('\n')[0]}): once more)`);
    }
  }
}

/** Start the tab in dev scene `id` with the German help on (key G); true
 *  once it is on. The help is a preference the page keeps: a page loaded
 *  again has it on already, and G would switch it off. */
async function sweepBoot(tab, id) {
  await sweepStart(tab, id);
  for (let n = 0; n < 3; n++) {
    if (await tab.ev(() => window.__engine.glossOn)) return true;
    await tab.inPage(() => window.__t.key('G'));
    if (await tab.until(() => tab.ev(() => window.__engine.glossOn), 5000)) return true;
  }
  return false;
}

/** One scene's parts (the page loaded again after a hang) as one record: each member's interactions together. */
function sweepMerge(parts) {
  const sc = { ...parts[0], members: [], says: [], errs: [], toasts: [], misses: [], hung: null };
  parts.forEach((p, page) => {
    for (const m of p.members) {
      const recs = m.recs.map((r) => ({ ...r, page }));
      const have = sc.members.find((x) => x.member === m.member);
      if (!have) sc.members.push({ ...m, recs, gone: [...m.gone], hungs: m.hung ? [m.hung] : [] });
      else {
        have.recs.push(...recs);
        have.gone.push(...m.gone);
        if (m.hung) have.hungs.push(m.hung);
        have.restores += m.restores;
        have.wall += m.wall;
      }
    }
    sc.says.push(...p.says);
    sc.errs.push(...p.errs);
    sc.toasts.push(...p.toasts);
    sc.misses.push(...p.misses);
  });
  return sc;
}

async function sweepScenes(tab, ids) {
  sweepSourcesOk(tab);
  tab.ok('the German help is on (key G: engine.glossMisses counts)', await sweepBoot(tab, ids[0]));
  const scenes = [];
  let hangs = 0;
  for (const id of ids) {
    const w0 = Date.now();
    const parts = [];
    // An interaction that never ends (a game bug) leaves the page busy for
    // good: it is noted, the page loaded again, and the sweep goes on after it.
    for (let from = null; ; ) {
      const part = await tab.inPage(({ id, quiet, from }) => window.__t.sweepScene(id, quiet, from), { id, quiet: TURN_MS + 2000, from });
      parts.push(part);
      if (!part.hung) break;
      console.log(`  [${tab.name}] ${id}: ${SWEEP_NAMES[part.hung.member]}: ${part.hung.what} never ended — the page is loaded again, the sweep goes on after it`);
      if (++hangs > 5) throw new Error(`more than 5 interactions never ended (the last: ${id}, ${part.hung.what})`);
      if (!(await sweepBoot(tab, id))) throw new Error('the German help is off in the page loaded again');
      from = { member: part.hung.memberIndex, task: part.hung.task + 1, kn: part.hung.kn };
    }
    const sc = sweepMerge(parts);
    sc.wall = Date.now() - w0;
    scenes.push(sc);
    const n = sc.members.reduce((a, m) => a + m.recs.length, 0);
    const extra = (m) => [m.recs.some((r) => r.how.startsWith('direct')) && `${m.recs.filter((r) => r.how.startsWith('direct')).length} direct`, m.hungs.length && `${m.hungs.length} never ended`].filter(Boolean).map((x) => `, ${x}`).join('');
    console.log(`  [${tab.name}] ${id} (${sc.room}): ${n} interactions — ${sc.members.map((m) => `${SWEEP_NAMES[m.member]} ${m.recs.length} (${m.hotspots.length} hotspots, ${m.restores} restores${extra(m)})`).join(', ')}; ${Math.round(sc.wall / 1000)} s`);
    const full = sc.members.every((m) => m.recs.length + m.gone.length + m.hungs.length === m.tasks && m.recs.length > 0);
    tab.ok(
      `${id}: every member in the ${sc.room} swept (${sc.here.map((m) => SWEEP_NAMES[m]).join(', ')}): every verb on each visible hotspot, each item given to each other member and used (${n} interactions)`,
      full && sc.members.map((m) => m.member).join() === sc.here.join() && sc.members.every((m) => !m.gone.length),
      sc.members.map((m) => `${m.member}: ${m.recs.length}/${m.tasks}${m.gone.length ? ` (gone: ${m.gone.slice(0, 4).join(', ')})` : ''}${m.hungs.length ? ` (never ended: ${m.hungs.map((h) => h.what).join(', ')})` : ''}`).join('; ')
    );
  }
  sweepJudge(tab, scenes);
}

/** The checks of item 7 (and item 9 from the defaults met) over a job's scenes. */
function sweepJudge(tab, scenes) {
  const recs = scenes.flatMap((sc) => sc.members.flatMap((m) => m.recs.map((r) => ({ ...r, scene: sc.id }))));
  const hung = scenes.flatMap((sc) => sc.members.flatMap((m) => m.hungs.map((h) => ({ ...h, scene: sc.id }))));
  const byK = new Map([...recs, ...hung].map((r) => [r.k, r]));
  const says = scenes.flatMap((sc) => sc.says.map((x) => ({ ...x, scene: sc.id })));
  const what = (x) => {
    if (x.who === 'glossMisses') return `[${x.scene}] engine.glossMisses at the end of the scene`;
    const r = byK.get(x.k ?? x.after);
    if (!r || r.scene !== x.scene) return `[${x.scene}] the jump (or what the scene starts by itself)`;
    const t = `${SWEEP_NAMES[r.member] ?? r.member}: ${r.verb}${r.item ? ' ' + r.item : ''}${r.with ? ' + ' + r.with : ''} → ${r.id}`;
    return `[${x.scene}] ${x.k === null ? `after ${t} (a quick load, a switch or what the room starts)` : t}`;
  };
  const report = (label, bad, fmt, extra = '') => {
    const keys = new Map();
    for (const x of bad) {
      const key = fmt(x);
      keys.set(key, [...(keys.get(key) ?? []), x]);
    }
    for (const [key, xs] of [...keys].slice(0, 25)) console.log(`    ${key}  ×${xs.length}  e.g. ${what(xs[0])}`);
    tab.ok(label, bad.length === 0, bad.length ? `${bad.length} (${keys.size} different)${extra}` : extra);
  };
  const lines = says.filter((x) => x.text !== '▼');
  const c4lines = lines.filter((x) => x.c4);

  // No chapter-1–3 line (nor a line of no source) while c4Started.
  const ch13 = c4lines
    .map((x) => ({ ...x, cls: sweepKind(x.text) }))
    .filter((x) => {
      if (x.cls.kind !== 'ch13' && x.cls.kind !== 'unknown') return false;
      const r = byK.get(x.k);
      // §1.6.7 R1.2: Kit's Look falls back to the hotspot's chapter-1–3 Look string — that very string.
      return !(r && r.member === 'player' && r.verb === 'lookat' && !r.item && r.src === 'own' && r.line === x.text && x.who === 'player');
    });
  report(`§9.10.7 no chapter-1–3 line in chapter 4 (${c4lines.length} lines; a text of chapters 1–3's code, not the spec's (chN) reuses, nor Kit's own Look string of R1.2)`, ch13.filter((x) => x.cls.kind === 'ch13'), (x) => `${x.who}: "${x.text}" (${x.cls.where})`);
  report('§9.10.7 every line said in chapter 4 is found in the sources (else it cannot be judged)', ch13.filter((x) => x.cls.kind === 'unknown'), (x) => `${x.who}: "${x.text}"`);
  const toasts = scenes.flatMap((sc) => sc.members.flatMap((m) => m.recs.flatMap((r) => (r.c4 ? r.toasts : []).map((t) => ({ ...t, scene: sc.id, cls: sweepKind(t.text) })))));
  const allToasts = scenes.flatMap((sc) => sc.toasts.map((t) => ({ ...t, scene: sc.id, k: null, after: null })));
  report(`§9.10.7 no chapter-1–3 toast in chapter 4 (${toasts.length} toasts of the interactions)`, toasts.filter((x) => x.cls.kind === 'ch13' || x.cls.kind === 'unknown'), (x) => `toast "${x.text}" (${x.cls.where ?? 'no source'})`);

  // No Kit line said by an animal.
  const animal = lines.filter((x) => ANIMALS.includes(x.who) || (x.c4 && ANIMALS_C4.includes(x.who)));
  report(`§9.10.7 no Kit line said by an animal: every line of ${[...ANIMALS, ...ANIMALS_C4].join('/')} is an animal line (§1.6.5; ${animal.length} lines, the fast-forwarded ones too)`, animal.filter((x) => animalProblem(x.text)), (x) => `${x.who}: "${x.text}" — ${animalProblem(x.text)}`);

  // No Kit line while an animal is active beyond the spec's: in what an
  // animal's click starts (the scenes a jump or a load starts are the dev
  // scene's own staging, the play and party jobs' business).
  const kitLines = c4lines.filter((x) => x.k !== null && (x.who === 'player' || x.who === 'kitvoice') && x.active !== 'player');
  const helpers = new Set(recs.map((r) => r.helper).filter(Boolean));
  const kitBad = kitLines.filter((x) => !SWEEP_KIT_FOR_ANIMALS.has(x.text) && byK.get(x.k)?.helper !== x.text);
  report(`§9.10.7 Kit speaks while an animal is active only where the spec gives her the line: the helper line of §1.6.9 (${kitLines.filter((x) => helpers.has(x.text)).length}), the give table and the water gag (${kitLines.filter((x) => SWEEP_KIT_FOR_ANIMALS.has(x.text)).length})`, kitBad, (x) => `${x.who} (${x.active} active): "${x.text}"`);

  // German.
  const misses = scenes.flatMap((sc) => sc.misses.map((m) => ({ scene: sc.id, text: m })));
  for (const m of misses) console.log(`    [${m.scene}] engine.glossMisses: "${m.text}"`);
  report(`§9.10.7 German: every line (${lines.length}) and toast (${allToasts.length}) has its German; engine.glossMisses empty (German help on)`, [...lines.filter((x) => x.noDe), ...allToasts.filter((x) => x.noDe), ...misses.map((m) => ({ ...m, k: null, after: null, who: 'glossMisses' }))], (x) => `${x.who ?? 'toast'}: "${x.text}"`);

  // Every interaction ends (a soft lock: busy for good, Esc included; the page was loaded again).
  report('§9.10.7 every interaction ends: none leaves the game busy for good, Esc included', hung.map((h) => ({ ...h, after: null })), (x) => `${SWEEP_NAMES[x.member]}: ${x.what}: ${x.msg}`);

  // No exception, no console error.
  const errs = scenes.flatMap((sc) => sc.errs.map((x) => ({ ...x, scene: sc.id })));
  report('§9.10.7 no exception and no console error in any interaction', errs, (x) => x.msg.split('\n').slice(0, 2).join(' '));

  // Clicks that reached no point: warned.
  const direct = recs.filter((r) => r.how.startsWith('direct'));
  if (direct.length) tab.warn(`${direct.length} interactions acted on directly (RoomScene.performVerb): no click reaches them`, [...new Set(direct.map((r) => `${r.scene} ${SWEEP_NAMES[r.member]} ${r.id} (${r.how})`))].join(', '));

  // Item 9 from the sweep: the defaults met.
  const defs = recs.filter((r) => r.src === 'default');
  const said = new Map();
  for (const x of lines) if (x.k !== null && !said.has(x.k) && (x.who === x.active || (x.active === 'peanut' && x.who === 'peanutonkit'))) said.set(x.k, x.text);
  const wrong = defs.filter((r) => {
    const want = SWEEP_DEFAULTS[r.member]?.[r.key];
    const got = said.get(r.k);
    if (!want) return true;
    if (Array.isArray(want)) return !want.includes(got);
    return (typeof want === 'function' ? want(r.name) : want) !== got;
  });
  report(`§9.10.9 every answer the engine took from the defaults (${defs.length}) is the active member's own (§1.6.6)`, wrong.map((r) => ({ ...r, who: r.member, text: said.get(r.k) ?? '(nothing)', after: null })), (x) => `${x.member} ${x.key}: "${x.text}" (want "${[SWEEP_DEFAULTS[x.member]?.[x.key]].flat().map((w) => (typeof w === 'function' ? w(x.name) : w)).join('" or "')}")`);
  const alt = [];
  for (const sc of scenes) {
    for (const m of sc.members) {
      // (A page loaded again after a hang starts the count afresh.)
      const looks = m.recs.filter((r) => r.src === 'default' && r.key === 'lookat' && m.member !== 'player').map((r) => ({ text: said.get(r.k), page: r.page }));
      for (let i = 1; i < looks.length; i++) if (looks[i].text === looks[i - 1].text && looks[i].page === looks[i - 1].page) alt.push({ scene: sc.id, k: null, after: null, who: m.member, text: looks[i].text });
    }
  }
  report(`§9.10.9 an animal's default Look alternates its two lines (${defs.filter((r) => r.key === 'lookat' && r.member !== 'player').length} met)`, alt, (x) => `${x.who}: "${x.text}" twice in a row`);
}

/** Item 9: each verb's default per member through the real UI, then Kit's again outside chapter 4. */
async function sweepDefaults(tab) {
  await sweepStart(tab, 'c4-gate');
  await tab.quiet(TURN_MS + 2000);
  const got = [];
  const one = (task) => tab.inPage((task) => window.__t.sweepDefault(task), task);
  const spots = (item) => tab.inPage((item) => window.__t.sweepDefaultSpots(item), item);
  const want = (m, key, name) => [SWEEP_DEFAULTS[m][key]].flat().map((w) => (typeof w === 'function' ? w(name) : w));
  /** Every default of the active member: through a click where the room
   *  has a hotspot without an own answer, else read from the engine. */
  const member = async (m, { item = null, combine = null, extra = [], reach = 'no blocked walk in chapter 4' } = {}) => {
    const sp = await spots(null);
    if (sp.active !== m) throw new Error(`${m} is not active (${sp.active})`);
    for (const verb of SWEEP_VERBS) {
      if (sp.spots[verb]) {
        const r = await one({ id: sp.spots[verb], verb });
        got.push({ m, key: verb, how: `${verb} → ${r.id}`, text: r.first, want: want(m, verb) });
      } else got.push({ m, key: verb, how: 'read (no hotspot here without its own answer)', text: await tab.ev((v) => window.__engine.strings.defaultResponses[v], verb), want: want(m, verb) });
    }
    if (item) {
      const isp = await spots(item);
      for (const [verb, key] of [['use', 'noEffect'], ['give', 'notWanted']]) {
        if (isp.spots[verb]) {
          const r = await one({ id: isp.spots[verb], verb, item });
          got.push({ m, key, how: `${verb} ${item} → ${r.id}`, text: r.first, want: want(m, key) });
        } else got.push({ m, key, how: 'read', text: await tab.ev((k) => window.__engine.strings[k], key), want: want(m, key) });
      }
    }
    if (combine) {
      const r = await one({ id: '@item', verb: 'use', item: combine[0], with: combine[1] });
      got.push({ m, key: 'noCombine', how: `use ${combine[0]} + ${combine[1]}${r.src === 'own' ? ' (an own answer!)' : ''}`, text: r.first, want: want(m, 'noCombine') });
    } else got.push({ m, key: 'noCombine', how: 'read (no two items without a combination)', text: await tab.ev(() => window.__engine.strings.noCombine), want: want(m, 'noCombine') });
    got.push({ m, key: 'cantReach', how: `read (${reach})`, text: await tab.ev(() => window.__engine.strings.cantReach), want: want(m, 'cantReach') });
    got.push({ m, key: 'itemLook', how: 'read (every item it holds has its own look)', text: await tab.ev(() => window.__engine.strings.itemLook('marble')), want: want(m, 'itemLook', 'marble') });
    for (const x of extra) got.push(x);
  };

  // Seven in Mouse Town (a fresh page: nothing has read the animals' Look yet): Look at the stairs three times.
  const looks = [];
  const sp7 = await spots(null);
  for (let i = 0; i < 3 && sp7.spots.lookat; i++) looks.push((await one({ id: sp7.spots.lookat, verb: 'lookat' })).first);
  const L7 = SWEEP_DEFAULTS.numberseven.lookat;
  tab.ok(`§9.10.9 Seven's default Look, the 1st, 2nd and 3rd time in a fresh page (Look at ${sp7.spots.lookat ?? '—'}): "${L7[0]}", "${L7[1]}", "${L7[0]}"`, looks.join('|') === [L7[0], L7[1], L7[0]].join('|'), looks.join(' | '));
  await member('numberseven');
  await tab.jump('c4-handover', { quiet: TURN_MS + 2000 });
  await member('numberseven', { item: 'xxl' });

  // Peanut under the bed with the phone and the marble: his Look read twice (no hotspot leaves it to the default).
  await tab.jump('c4-phone', { quiet: TURN_MS + 2000 });
  const pl = await tab.ev(() => [window.__engine.strings.defaultResponses.lookat, window.__engine.strings.defaultResponses.lookat]);
  const LP = SWEEP_DEFAULTS.peanut.lookat;
  tab.ok(`§9.10.9 Peanut's default Look alternates its two lines (read twice in a row: no hotspot leaves his Look to the default)`, pl[0] !== pl[1] && pl.every((x) => LP.includes(x)), pl.join(' | '));
  await member('peanut', { item: 'marble', combine: ['marble', 'phone'] });

  // Kit at the parcel (phone, peanut, peanuts).
  await tab.jump('c4-parcel', { quiet: TURN_MS + 2000 });
  await member('player', { item: 'peanuts', combine: ['peanuts', 'phone'] });

  // Back outside chapter 4 in the same tab: a chapter-4 scene with Peanut active, then the chapter-3 roof.
  await tab.jump('c4-dark', { quiet: TURN_MS + 2000 });
  const dark = await tab.ev(() => ({ active: window.__engine.state.activeChar, use: window.__engine.strings.defaultResponses.use }));
  tab.ok('c4-dark: Peanut active, his default Use in place', dark.active === 'peanut' && dark.use === SWEEP_DEFAULTS.peanut.use, JSON.stringify(dark));
  await tab.jump('c4-seam', { quiet: TURN_MS + 2000 });
  const seam = await tab.ev(() => ({ c4: !!window.__engine.state.getFlag('c4Started'), active: window.__engine.state.activeChar, room: window.__engine.state.currentRoom }));
  tab.ok('c4-seam after c4-dark: chapter 3 (c4Started off), Kit on the roof', !seam.c4 && seam.active === 'player' && seam.room === 'roof', JSON.stringify(seam));
  const n0 = got.length;
  await member('player', { item: 'peanuts', combine: ['peanuts', 'phone'], reach: 'the sweep does not block a walk' });
  for (const g of got.slice(n0)) g.label = 'Kit (chapter 3, after chapter 4)';

  for (const g of got) {
    tab.ok(`§9.10.9 ${g.label ?? SWEEP_NAMES[g.m]}: ${g.key} — ${g.how}: "${g.want.join('" or "')}"`, g.want.includes(g.text), g.want.includes(g.text) ? '' : `said "${g.text}"`);
  }
}

/** The scene groups: [job, what it covers, dev scenes]. Each job runs
 *  under ~7 minutes alone (a member's sweep takes ~1 minute: ~250–320
 *  interactions, a fifth of them leaving the room and loaded back). */
const SWEEP_GROUPS = [
  ['sweep-bedroom-a', 'the seam (chapter 3, the roof) and the bedroom with Kit and Peanut', ['c4-seam', 'c4-parcel', 'c4-lost', 'c4-plan']],
  ['sweep-bedroom-b', 'the bedroom with all three: the shadow', ['c4-shadow']],
  ['sweep-bedroom-c', 'the bedroom with all three: the handover', ['c4-handover']],
  ['sweep-underbed', 'under the bed', ['c4-dark', 'c4-light', 'c4-phone', 'c4-referee', 'c4-marble']],
  ['sweep-attic', 'the attic and the gate of Mouse Town', ['c4-tin', 'c4-call', 'c4-arrive', 'c4-gate']],
  ['sweep-town', 'Mouse Town and Grandma in the kitchen', ['c4-scrum', 'c4-final', 'c4-prize', 'c4-grandma']],
  ['sweep-kitchen-a', 'the kitchen with all three: the jobs', ['c4-jobs']],
  ['sweep-kitchen-b', 'the kitchen with all three: Grandpa bald, the end', ['c4-bald', 'c4-end']],
  ['sweep-kitchen-c', 'the kitchen with all three: the drop, the present', ['c4-drop', 'c4-present']],
];
const SWEEP_JOBS = [
  ...SWEEP_GROUPS.map(([name, , ids]) => ({ name, run: (tab) => sweepGuarded(tab, () => sweepScenes(tab, ids)) })),
  { name: 'sweep-defaults', run: (tab) => sweepGuarded(tab, () => sweepDefaults(tab)) },
];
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
const PARTY_JOBS = [];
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
