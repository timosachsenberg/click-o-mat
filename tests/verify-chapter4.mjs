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
//
// How a stretch is timed (§6.0): German help off, the normal text speed (a
// fresh tab), no line skipped from the click that starts it to its end. It
// starts (`from`) at
//   'click'  the player's click: a dialog choice (the spoken choice is the
//            stretch's first row, §6.0);
//   'run'    the moment the verb runs, the member already at the hotspot:
//            the first scene note after the stamped click (the walk to a
//            hotspot's walkTo is the player's own and is no scene's, §6.0).
//            A scene that starts on a room's entry (S5, S27, S33 on an
//            arrival) is timed from the verb that leaves the room before:
//            the player has no click from there on;
//   'scene'  a rest of a turn: the first scene note after the turn opened;
//   'line'   a scene an ambient starts: the scene running when its first
//            line comes up;
// and ends at the next moment the player can click (CONTROL: control, a
// turn, or a dialog's choices); the row J3 ends, and J4 starts, as J4's
// first line comes up (J4 is appended to the third job, §6.27), and the
// chain J3+J4 (TIMING_CHAINS) is the whole stretch without a click from
// J3's verb to control. Each row also names its proof — a flag the scene
// sets and the last line it says (or, for a stretch that ends at a menu,
// the line before it) between the click and the stretch's end — so a
// stretch that timed something else (a refusal, the wrong menu, an idle
// nudge) or stopped early fails. A dev scene has every chapter-4 once key
// seen: a scene behind one (S5, S14, S20, S27, S33, T0a) gets it switched
// off in the jump that sets it up.
//
// The table: id → { s (§6.32's seconds), job (the timing job that measures
// it), setup (the dev scene and the steps before), start (the click), end }.
// Copied from chapter4-spec.md §6.32 as of 2026-12-21 (the spec the
// c4-base integration at bfa589e was built against), except the rows of
// TIMING_SPEC_WAS, where §6.32 disagrees with its own scene section (the
// static job warns about each until the spec is fixed).
// The scenes the dev scenes start (S8 in c4-plan, S13 in c4-arrive, S31 in
// c4-jobs, S32 in c4-bald, S33 in c4-shadow, F2a in c4-present) are played
// there too, each with its speakers checked line by line; in the kitchen
// (§9.10.6) every scene a player can start there with the camera at either
// end of its range — S31, S32, F2a then F2b then F3 (timing-9), S30, S8,
// S13, S14 (timing-10) — with the camera at the left end, then at the right
// end (the active member walks there first: the click of the turn before,
// or before an ambient's scene). Those extra stretches are timed against
// their row and printed with a suffix.
const TIMING = {
  // §6.1: "Total: about 37 s" (measured 37.5–37.8 s); §6.32 still has the first plan, 30.2 s.
  'S0+S1': { s: 37.6, job: 'timing-1', setup: 'c4-seam', start: 'Kit: Use the round window', end: 'turn c4Open (control)' },
  'D3 Grandpa, parcel': { s: 17.1, job: 'timing-1', setup: 'c4-parcel (once keys fresh): Use the phone', start: 'the contact "Grandpa"', end: 'control' },
  'D3 Mum, first': { s: 20.3, job: 'timing-1', setup: 'as above: Use the phone', start: 'the contact "Mum"', end: 'control' },
  S2: { s: 39.8, job: 'timing-1', setup: 'c4-parcel (once keys fresh)', start: 'Kit: Open the parcel', end: 'turn c4Jump' },
  S3: { s: 31.5, job: 'timing-1', setup: 'after S2, no click', start: 'the rest of c4Jump', end: 'control' },
  'D1 open': { s: 13.0, job: 'timing-1', setup: 'after S3', start: 'Kit: Use Peanut with the bed', end: "D1's menu" },
  'D1 ON': { s: 17.0, job: 'timing-1', setup: "D1's menu", start: '"Peanut, go ON the bed!"', end: "D1's menu" },
  'D1 NEXT TO': { s: 15.7, job: 'timing-1', setup: "D1's menu", start: '"Peanut, go NEXT TO the bed!"', end: "D1's menu" },
  S4: { s: 39.8, job: 'timing-1', setup: "D1's menu", start: '"Peanut, go UNDER the bed! Please?"', end: 'turn c4Switch' },
  T0a: { s: 7.7, job: 'timing-1', setup: 'after S4, Kit still active, once:c4SwitchNudge off', start: 'the rest of c4Switch', end: 'control' },
  S5: { s: 27.2, job: 'timing-2', setup: 'C4_FREE with once:c4Under off, Peanut and Kit in the bedroom', start: 'Peanut: Use under the bed (from the verb run: the crawl into the gap, the fade, the entry)', end: 'turn c4Light' },
  S6: { s: 18.1, job: 'timing-2', setup: 'key 1, Kit picks up the desk lamp', start: 'Kit: Use the lamp with the bed', end: 'control' },
  'D2 UNDER': { s: 17.7, job: 'timing-2', setup: "Peanut's portrait; a click on the teddy: D2's menu", start: '"Toot! (UNDER the teddy!)"', end: "D2's menu" },
  'D2 IN FRONT OF': { s: 21.4, job: 'timing-2', setup: "D2's menu", start: '"Toot! (IN FRONT OF the teddy!)"', end: "D2's menu" },
  S7: { s: 33.9, job: 'timing-2', setup: "D2's menu", start: '"Toot! (BEHIND the teddy!)"', end: 'control' },
  S9: { s: 29.2, job: 'timing-2', setup: 'after S7', start: 'Peanut: Pick up the phone', end: 'control' },
  S9b: { s: 6.7, job: 'timing-2', setup: 'after S9', start: "Peanut: Give the phone to Kit's eye", end: 'control' },
  S10: { s: 35.3, job: 'timing-3', setup: 'c4-tin with once:wordKind off', start: 'Kit: Look at the tray', end: 'control' },
  S11: { s: 36.5, job: 'timing-3', setup: 'after S10', start: "Kit: Look at the mice's sign", end: 'control' },
  'D3 Wanda, open': { s: 9.5, job: 'timing-3', setup: 'after S11: Use the phone', start: 'the contact "Wanda"', end: "the Wanda call's menu" },
  S12: { s: 30.7, job: 'timing-3', setup: "the Wanda call's menu", start: '"Wanda, I need a mouse!"', end: 'turn c4Arrive' },
  S13: { s: 37.6, job: 'timing-3', setup: 'after S12, no click (and again from c4-arrive)', start: 'the rest of c4Arrive', end: 'turn c4Kind' },
  S14: { s: 25.0, job: 'timing-3', setup: 'after S13: Kit down the hatch to Peanut and Grandpa', start: 'the ambient kindMeet', end: 'control' },
  'D4 one squeak': { s: 21.7, job: 'timing-4', setup: 'c4-gate; Seven: Talk to the guard', start: '"Squeak."', end: "D4's menu" },
  'D4 Kit': { s: 17.8, job: 'timing-4', setup: '"Squeak squeak squeak.": the name menu', start: '"Squeak! (I\'m Kit.)"', end: 'the name menu' },
  S15: { s: 31.9, job: 'timing-4', setup: 'the name menu', start: '"Squeak! (I\'m Number Seven.)"', end: 'control' },
  'D12 sock': { s: 18.4, job: 'timing-4', setup: "after S15: Talk to the guard, D12's menu", start: '"Squeak? (Where are you from?)"', end: "D12's menu" },
  S17: { s: 15.9, job: 'timing-4', setup: 'key 2: Peanut in the bedroom, before c4RefNeeded', start: 'Peanut: Talk to the mouse hole', end: 'control' },
  S16: { s: 24.2, job: 'timing-4', setup: 'key 3: Seven on the pitch', start: 'Seven: Talk to the coach', end: 'control' },
  S18: { s: 32.0, job: 'timing-5', setup: 'c4-referee with once:c4BallTold off', start: 'Peanut: Talk to the hole (under the bed)', end: 'control' },
  S19: { s: 26.3, job: 'timing-5', setup: "key 3: Seven: Talk to the coach, D5's menu", start: '"Squeak. (No. I want your purple ball.)"', end: 'turn c4Ball' },
  S20: { s: 22.2, job: 'timing-5', setup: 'after S19, no click', start: 'the rest of c4Ball', end: 'control' },
  S21: { s: 13.2, job: 'timing-5', setup: 'key 2: Peanut under the bed', start: 'Peanut: Use the marble with the hole', end: 'control' },
  S22: { s: 31.5, job: 'timing-5', setup: 'key 3: Seven', start: 'Seven: Talk to the coach', end: "D6's menu" },
  'D6 LEFT': { s: 17.6, job: 'timing-5', setup: "D6's menu", start: '"Squeak! (I kick LEFT!)"', end: "D6's menu" },
  'D6 MIDDLE': { s: 16.0, job: 'timing-5', setup: "D6's menu", start: '"Squeak! (I kick in the MIDDLE!)"', end: "D6's menu" },
  S23: { s: 30.0, job: 'timing-5', setup: "D6's menu", start: '"Squeak! (I kick RIGHT!)"', end: "D7's menu" },
  'D7 cheese': { s: 18.8, job: 'timing-5', setup: "D7's menu", start: '"Squeak! (Cheese, please!)"', end: "D7's menu" },
  S24: { s: 22.4, job: 'timing-5', setup: "D7's menu", start: '"Squeak! (The purple sausage, please.)"', end: 'control' },
  S8: { s: 37.3, job: 'timing-6', setup: 'c4-plan', start: 'the ambient planMeet', end: 'control' },
  S25: { s: 15.5, job: 'timing-6', setup: 'c4-handover', start: 'Seven: Give the capsule to Peanut', end: 'control' },
  'D10 football': { s: 28.3, job: 'timing-6', setup: "Seven gives Kit the capsule; key 1; Kit: Talk to Wanda, D10's menu", start: '"Seven is a football star!"', end: "D10's menu" },
  'D11 OK': { s: 15.8, job: 'timing-6', setup: "Kit: Talk to Peanut (Grandpa riding), D11's menu", start: '"Are you OK?"', end: "D11's menu" },
  S26: { s: 34.5, job: 'timing-6', setup: 'Kit holds the capsule', start: 'Kit: Give the capsule to Peanut', end: 'control' },
  S33: { s: 33.1, job: 'timing-6', setup: 'c4-scrum with once:c4Shadow off: Seven in Mouse Town, Peanut in the bedroom', start: 'Seven: Use the tunnel (a bedroom arrival, from the verb run; also under the bed, and as c4-shadow starts it)', end: 'control (after his step to (500, 436))' },
  S27: { s: 28.4, job: 'timing-7', setup: 'c4-grandma with once:c4Slide off, Peanut (riding) and Kit in the bedroom', start: 'Peanut: Use the door (from the verb run: the way out, the fade, the slide)', end: 'control' },
  // §6.24 times the longest pair, the tea pair (6.7 + 7.7 s); §6.32's 37.1 s is the dance pair's (5.1 + 6.7 s): 37.1 + 2.6.
  S28: { s: 39.7, job: 'timing-7', setup: "Peanut: Talk to Grandma, D8's menu", start: '"Toot! (Grandma! Grandpa is here!)"', end: "D9's menu" },
  'D9 Q4 wrong': { s: 23.4, job: 'timing-7', setup: 'D9: No, Yes, No', start: '"Toot toot! (No.)" at question 4', end: "D9's menu" },
  'D9 Q5 wrong': { s: 21.0, job: 'timing-7', setup: 'D9: Yes at question 4', start: '"Toot toot! (No.)" at question 5', end: "D9's menu" },
  S29: { s: 26.7, job: 'timing-7', setup: "D9's menu, question 5", start: '"Toot! (Yes.)"', end: 'turn c4Reunion' },
  S30: { s: 25.2, job: 'timing-7', setup: 'after S29, no click', start: 'the rest of c4Reunion', end: 'turn c4JobsCall' },
  J1: { s: 14.0, job: 'timing-8', setup: 'c4-jobs with c4Jobs (no S31)', start: 'Kit: Pick up the plates', end: 'control' },
  J2: { s: 23.2, job: 'timing-8', setup: 'key 2', start: "Peanut: Use Grandpa's chair", end: 'control' },
  J3: { s: 29.8, job: 'timing-8', setup: 'key 3', start: 'Seven: Pick up the party box', end: "J4's first line (J4 follows: the chain J3+J4)" },
  J4: { s: 16.4, job: 'timing-8', setup: "Seven's job the third", start: 'its first line', end: 'control' },
  UL: { s: 6.9, job: 'timing-8', setup: 'key 2: Peanut (riding, with the capsule) clicks the shiny spot', start: 'the ambient underLeafPoll', end: 'control' },
  F1: { s: 42.9, job: 'timing-8', setup: 'key 3: the set-up complete', start: 'Seven: Use the pipe', end: 'turn c4PresentCall' },
  F2a: { s: 23.2, job: 'timing-8', setup: 'after F1, no click (and from c4-present, both camera ends)', start: 'the rest of c4PresentCall', end: 'turn c4Book' },
  F2b: { s: 32.5, job: 'timing-8', setup: 'after F2a, no click (and after F2a at both camera ends, a walk there in the turn)', start: 'the rest of c4Book', end: 'turn c4Hook' },
  F3: { s: 41.7, job: 'timing-8', setup: 'after F2b, no click (and after F2b at both camera ends, a walk there in the turn)', start: 'the rest of c4Hook', end: 'control' },
  S31: { s: 21.6, job: 'timing-9', setup: 'c4-jobs; Kit walks to the camera\'s left (then right) end in the turn', start: 'the rest of c4JobsCall', end: 'control' },
  S32: { s: 22.8, job: 'timing-9', setup: "c4-bald with once:wordBald on; Kit walks to the camera's left (then right) end; once:wordBald off", start: 'the ambient baldMeet', end: 'control' },
};
/** The ids of §6.32, in its order (the static check holds TIMING to them). */
const TIMING_IDS = [
  'S0+S1', 'S2', 'S3', 'S4', 'T0a', 'S5', 'S6', 'S7', 'S8', 'S9', 'S9b', 'S10', 'S11', 'S12', 'S13', 'S14', 'S15', 'S16', 'S17',
  'S18', 'S19', 'S20', 'S21', 'S22', 'S23', 'S24', 'S25', 'S26', 'S27', 'S28', 'S29', 'S30', 'S31', 'J1', 'J2', 'J3', 'J4', 'S32',
  'S33', 'UL', 'F1', 'F2a', 'F2b', 'F3', 'D1 ON', 'D1 open', 'D1 NEXT TO', 'D2 UNDER', 'D2 IN FRONT OF', 'D3 Grandpa, parcel',
  'D3 Mum, first', 'D3 Wanda, open', 'D4 one squeak', 'D4 Kit', 'D6 LEFT', 'D6 MIDDLE', 'D7 cheese', 'D9 Q4 wrong', 'D9 Q5 wrong',
  'D10 football', 'D11 OK', 'D12 sock',
];
/** The rows where TIMING differs from §6.32 as the spec has it now: id →
 *  the spec's seconds (the reason is at the row). The static job warns
 *  about each: fix the spec, then drop the entry. */
const TIMING_SPEC_WAS = { 'S0+S1': 30.2, S28: 37.1 };
/**
 * The stretches without a click that run through more than one row (§6.0:
 * a total runs to the next moment the player can click): J4 is appended to
 * whichever job is the third (§6.27), so the third job and J4 are one
 * stretch. id → { rows, overlap (seconds of those rows the spec plans side
 * by side: none so far), job, setup, start, end }; planned at the sum of
 * the rows less the overlap; the static job holds the plan to 45 s, the
 * job measures the whole stretch from the third job's verb to control.
 */
const TIMING_CHAINS = {
  'J3+J4': { rows: ['J3', 'J4'], overlap: 0, job: 'timing-8', setup: 'J1 and J2 done (c4-jobs with c4Jobs)', start: 'Seven: Pick up the party box', end: 'control (after J4)' },
  'J1+J4': { rows: ['J1', 'J4'], overlap: 0, job: 'timing-11', setup: 'c4-jobs with c4Jobs, c4Chair, c4Napkins', start: 'Kit: Pick up the plates', end: 'control (after J4)' },
  'J2+J4': { rows: ['J2', 'J4'], overlap: 0, job: 'timing-11', setup: 'c4-jobs with c4Jobs, c4Table, c4Napkins; Peanut active', start: "Peanut: Use Grandpa's chair", end: 'control (after J4)' },
};
/** A chain's planned seconds. */
const timingChainS = (c) => Math.round((c.rows.reduce((a, k) => a + (TIMING[k]?.s ?? NaN), 0) - c.overlap) * 10) / 10;
/** J4's first and last lines (with the capsule in Peanut's trunk). */
const TIMING_J4_FIRST = 'Everybody is here! Now: the drop!';
const TIMING_J4_LAST = 'Peanut, UNDER the leaf! Seven, ON the leaf!';
/** The proofs of the rows played more than once: the flag each sets first, its last line. */
const TIMING_PROOF = {
  F2a: { flag: 'c4Present', line: 'English for… ELEPHANTS?' },
  F2b: { flag: 'c4BookShown', line: '… Very good, Peanut.' },
  F3: { flag: 'chapter4Done', line: '… All part of my plan?' },
  S33: { flag: 'once:c4Shadow', line: "Squeak! (… Oh. That's me.)", lines: ["Toot. (… I'm not afraid. Never.)"] },
};
/** The stretches each timing job measured: job → [{ id, label, game, wall, expect }]. */
const TIMING_RESULTS = new Map();
const TIMING_FINISHED = new Set();
/** The tabs whose settings (German help, text speed) have been checked. */
const TIMING_FRESH = new Set();

// In the page: the timed steps (each returns the index of the notes just
// before its stamped click, so the stretch is read from there).
PAGE_EXT.push(function () {
  const T = window.__t, E = () => window.__engine;
  /** A verb (with an item) on a hotspot through the real UI, the hotspot
   *  click stamped, not waited for. */
  T.timedAct = async (verb, item, target) => {
    const r = await T.act(verb, item, target, { stamp: true, wait: false });
    return window.__rec.length - r.notes.length;
  };
  /** A dialog choice, stamped. */
  T.timedPick = async (text) => {
    await T.must(() => E().choicesShowing && E().clickMayAct, `no choices for "${text}"`, { ms: 60000 });
    const at = window.__rec.length;
    await T.pick(text, { stamp: true });
    return at;
  };
  /** A choice that is not timed: picked, then its lines skipped until the
   *  next menu or until nothing runs. */
  T.choose = async (text) => {
    await T.pick(text);
    await T.frame();
    await T.must(() => (E().choicesShowing && E().clickMayAct) || (T.settled() && !T.fading()), `after "${text}" the game never came back`, { ms: 120000, skip: true });
  };
  /** Kit opens her phone book (Use + the phone acts at once). */
  T.phoneBook = async () => {
    await T.must(() => T.settled() && !T.fading(), 'no moment for the phone', { ms: 90000, skip: true });
    await T.verb('use');
    await T.slot('phone');
    await T.must(() => E().choicesShowing && E().clickMayAct, 'the phone book never opened', { ms: 30000, skip: true });
  };
  /** §9.10.6 in the kitchen: jump to `def` (quiet 0: a turn it gives is
   *  still open; with `poke`, quiet 1500), then for each line of `firsts`
   *  (one scene each, the next one the rest of the turn the one before ends
   *  with): walk the active member until the camera stands at the `side`
   *  end of its range — the click of the turn; for the first scene with
   *  `poke`: then, the walk over, switch that once key off, for a scene an
   *  ambient starts — and wait up to 20 s of game time for the scene's first
   *  line; then, its lines not skipped, until the player has had control
   *  again (the next turn) for 1.3 s, and the next walk. Returns, per scene until the
   *  first that never started: the notes index from before the walk,
   *  whether it started, the camera's scroll and the active member's x the
   *  first frame a scene ran, the camera's range, the room. */
  T.kitchenRun = async ({ def, side, poke, firsts }) => {
    const e = E();
    await T.jump(def, { quiet: poke ? 1500 : 0 });
    const out = [];
    for (let k = 0; k < firsts.length; k++) {
      if (k > 0) {
        await T.must(() => T.settled() && !T.fading(), `the scene before "${firsts[k]}" never handed back control`, { ms: 120000 });
        // A second and a bit of control first, still early in the turn: the
        // stretch before ends where the player has had control for a second.
        await T.control(1300);
      }
      const rs = e.roomScene, cam = rs.cameras.main, max = rs.roomSize.w - cam.width;
      const at = window.__rec.length, heard = T.heard().length;
      await T.floor(side === 'left' ? 60 : 940, 425);
      if (poke && k === 0) {
        await T.must(() => T.settled(), 'the walk never ended', { ms: 30000 });
        await T.camStill();
        e.state.setFlag(poke, false);
      }
      let scroll = null, x = null;
      const started = await T.until(() => {
        if (scroll === null && e.busy && !e.interruptible) {
          scroll = Math.round(cam.scrollX * 10) / 10;
          x = Math.round(rs.actors.get(e.state.activeChar)?.x ?? NaN);
        }
        return T.said(firsts[k], heard);
      }, { ms: 20000 });
      const r = { at, started, scroll, x, max, room: e.state.currentRoom };
      if (!started) {
        // What happened instead: the notes since the walk, and the state now.
        const kit = rs.actors.get(e.state.activeChar);
        r.why = {
          notes: T.notes(at).slice(-30).map((n) => `${n.k}:${n.f !== undefined ? `${n.f}=${n.v}` : (n.v ?? n.text ?? n.room ?? n.id ?? '')}@${Math.round(n.t)}`),
          heard: T.heard().slice(heard),
          active: e.state.activeChar, at: kit ? [Math.round(kit.x), Math.round(kit.y)] : null,
          busy: e.busy, interruptible: e.interruptible, dialog: e.dialogMode, menu: e.menuOpen,
          verb: e.selectedVerb ?? null, item: e.pendingItem ?? null, now: Math.round(T.now()),
        };
      }
      out.push(r);
      if (!started) break;
    }
    return out;
  };
});

/** The game time a stretch may take to start (a turn's rest: after TURN_MS) and end. */
const TIMING_BUDGET = (TIME_LIMIT + 60) * 1000 + 3 * TURN_MS;

/** Whether the stretch from the note `from` matches (since index `since`)
 *  has ended as `tab.measure` reads it: the first note `to` matches, or for
 *  CONTROL a dialog's choices or an idle note with no busy within 1 s. */
async function timingEnded(tab, since, from, to) {
  const evs = await tab.notes(since);
  const now = await tab.clock();
  const i = evs.findIndex(from === CLICK ? is('click') : from);
  for (let k = i + 1; i >= 0 && k < evs.length; k++) {
    if (to !== CONTROL) {
      if (to(evs[k])) return true;
      continue;
    }
    if (evs[k].k === 'choices' && evs[k].v) return true;
    if (evs[k].k !== 'idle') continue;
    const b = evs.findIndex((x, n) => n > k && x.k === 'busy');
    if (b >= 0 ? evs[b].t - evs[k].t >= 1000 : now - evs[k].t >= 1000) return true;
  }
  return false;
}

/** Whether a text matches a proof's line (a string or a RegExp). */
const timingIs = (line, text) => (typeof line === 'string' ? text === line : line.test(text));

/**
 * Time row `id` of TIMING or chain `id` of TIMING_CHAINS (or an extra
 * stretch of it, `label`) from the notes since index `since`: `from`
 * 'click' | 'run' | 'scene' | { line } | a note matcher (see the region's
 * head), `to` CONTROL or a note matcher. `proof`: { flag, line, lines } that
 * must show between `since` and the stretch's end. Returns { game, wall,
 * start, end (note indexes), t0, t1 (its game times) }, or throws when the
 * stretch never ended (the job cannot go on).
 */
async function timingRow(tab, id, since, { from = 'run', to = CONTROL, proof = {}, label = id } = {}) {
  const row = TIMING[id] ?? (TIMING_CHAINS[id] && { s: timingChainS(TIMING_CHAINS[id]) });
  if (!row) throw new Error(`TIMING has no row ${id}`);
  if (!TIMING_FRESH.has(tab.name)) {
    TIMING_FRESH.add(tab.name);
    const f = await tab.ev(() => ({ gloss: window.__engine.glossOn, speed: window.__engine.textSpeed, hold: window.__engine.holdLines, easy: window.__engine.easyMode }));
    tab.ok('the tab times as §6.0 says: German help off, the normal text speed (lines not held), easy mode off', !f.gloss && f.speed === 0.35 && !f.hold && !f.easy, JSON.stringify(f));
  }
  let start = since, match;
  if (typeof from === 'function') match = from;
  else if (from === 'click') match = CLICK;
  else if (from === 'run' || from === 'scene') match = is('scene');
  else if (from.line) {
    // The scene an ambient starts: the one running when its first line comes up.
    let notes = [];
    const said = () => notes.findIndex((n) => n.k === 'text' && timingIs(from.line, n.text));
    if (!(await tab.untilGame(async () => said((notes = await tab.notes(since))) >= 0 || said() >= 0, 120000))) throw new Error(`${label}: "${from.line}" was never said`);
    const L = said();
    let s = -1;
    for (let k = L - 1; k >= 0 && s < 0; k--) if (notes[k].k === 'scene') s = k;
    if (s >= 0 && notes.slice(s + 1, L).some((n) => n.k === 'noscene')) s = -1;
    start = since + (s >= 0 ? s : L);
    match = () => true; // the note at `start`
  } else throw new Error(`timingRow: no start "${JSON.stringify(from)}"`);
  // Wait on the game clock first (a loaded machine slows the game, not the
  // stretch): until the stretch has ended, for at most TIMING_BUDGET of game
  // time; `measure` then reads it at once (or, if it never ended, fails).
  const ended = await tab.untilGame(() => timingEnded(tab, start, match, to), TIMING_BUDGET);
  const span = await tab.measure(label, start, match, to, { expect: row.s, ms: ended ? 60000 : 1000 });
  const list = TIMING_RESULTS.get(tab.name) ?? [];
  TIMING_RESULTS.set(tab.name, list);
  list.push({ id, label, game: span?.game, wall: span?.wall, expect: row.s });
  if (!span) throw new Error(`${label}: the stretch never ended`);
  const notes = await tab.notes(since);
  const inside = notes.slice(0, span.end - since + 1);
  const want = [];
  if (proof.flag) want.push([`flag ${proof.flag}`, inside.some(isFlag(proof.flag))]);
  for (const line of [proof.line, ...(proof.lines ?? [])].filter(Boolean)) want.push([typeof line === 'string' ? `"${line}"` : String(line), inside.some((n) => n.k === 'text' && timingIs(line, n.text))]);
  if (!want.length) throw new Error(`${label}: no proof given`);
  const missing = want.filter(([, ok]) => !ok).map(([w]) => w);
  tab.ok(
    `timing: ${label} is the scene it times (${want.map(([w]) => w).join(', ')} by its end)`,
    missing.length === 0,
    missing.length ? `missing: ${missing.join(', ')}; said: ${inside.filter((n) => n.k === 'text' && n.text !== '▼').map((n) => n.text).join(' | ')}` : ''
  );
  // t0: the stretch's start (a line can come up one frame before its scene's note).
  return { ...span, t0: (notes[span.start - since]?.t ?? 0) - 250, t1: notes[span.end - since]?.t };
}

/** §9.10.6, scoped to one stretch: every line of it whose speaker was found
 *  and seen two frames later (still up, the room unchanged) had its speaker
 *  inside the camera's view; at least `least` such lines. */
async function timingSpeakers(tab, label, span, least = 2) {
  const lines = (await tab.lines()).filter((l) => l.text !== '▼' && l.t >= span.t0 && l.t <= span.t1);
  const judged = lines.filter((l) => l.who && l.seen && l.alive && l.roomNow === l.room);
  const off = judged.filter((l) => !l.inView);
  tab.ok(
    `§9.10.6 ${label}: every speaker inside the camera's view when the line came up (${judged.length} of ${lines.length} lines judged)`,
    judged.length >= least && off.length === 0,
    off.map((l) => `${l.who} at ${l.x},${l.y} in ${l.view.w}×${l.view.h}: "${l.text}"`).join(' | ') || (judged.length < least ? `only ${judged.length} judged` : '')
  );
}

/** §9.10.6 in the kitchen: the scenes `steps` ([{ id, first (its first
 *  line), proof }], each the rest of the turn the one before ends with)
 *  from dev scene `def` (`poke`: the once key of the ambient that starts the
 *  first), with the camera at its left end, then at its right end: each
 *  must start there, is timed against its row, and has its speakers in view. */
async function timingKitchenEnds(tab, def, steps, { poke = null } = {}) {
  const devId = typeof def === 'string' ? def : def.from;
  for (const side of ['left', 'right']) {
    const runs = await tab.inPage((arg) => window.__t.kitchenRun(arg), { def, side, poke, firsts: steps.map((x) => x.first) });
    for (let k = 0; k < steps.length; k++) {
      const { id, first, proof } = steps[k];
      const r = runs[k];
      if (!r) break; // the scene before never started (its FAIL is printed)
      const end = side === 'left' ? 0 : r.max;
      tab.ok(
        `§9.10.6 ${id} (${devId}): it starts with the kitchen's camera at its ${side} end (scroll ${end} of 0…${r.max}; its first line "${first}" within 20 s)`,
        r.started && r.room === 'kitchen' && r.max > 0 && r.scroll !== null && Math.abs(r.scroll - end) <= 4,
        JSON.stringify(r)
      );
      if (!r.started) break;
      const label = side === 'left' && TIMING[id].job === tab.name ? id : `${id} (${devId}, camera ${side})`;
      const span = await timingRow(tab, id, r.at, { from: 'scene', proof, label });
      await timingSpeakers(tab, `${id} (${devId}, camera ${side})`, span);
    }
  }
}

/** The rows and chains job `name` owns. */
const timingOwned = (name) => [...TIMING_IDS.filter((k) => TIMING[k]?.job === name), ...Object.keys(TIMING_CHAINS).filter((k) => TIMING_CHAINS[k].job === name)];

/** The end of a timing job: every row and chain it owns measured; the last
 *  timing job to end prints the whole table and checks that every row was
 *  measured. */
function timingDone(tab) {
  TIMING_FINISHED.add(tab.name);
  const mine = timingOwned(tab.name);
  const got = new Set((TIMING_RESULTS.get(tab.name) ?? []).filter((r) => r.game !== undefined).map((r) => r.label));
  const missing = mine.filter((k) => !got.has(k));
  if (mine.length) tab.ok(`timing: every §6.32 row and chain of this job measured (${mine.join(', ')})`, missing.length === 0, missing.length ? `not measured: ${missing.join(', ')}` : '');
  const jobs = chosen.filter((j) => j.name.startsWith('timing-') && j.browser !== false);
  if (!jobs.every((j) => TIMING_FINISHED.has(j.name))) return;
  const all = jobs.flatMap((j) => (TIMING_RESULTS.get(j.name) ?? []).map((r) => ({ ...r, job: j.name })));
  const byLabel = new Map(all.map((r) => [r.label, r]));
  console.log(`\nTIMING (§6.32; German help off, normal text speed; game clock / stopwatch; fail above ${TIME_LIMIT} s, warn above ${Math.round(TIME_WARN * 100)} % of the table):`);
  console.log(`  ${'id'.padEnd(44)} ${'game'.padStart(7)} ${'stopwatch'.padStart(10)} ${'table'.padStart(7)} ${'%'.padStart(5)}`);
  const row = (r, name) => {
    const pct = r?.game !== undefined ? Math.round((r.game / r.expect) * 100) : null;
    const flag = r?.game === undefined ? '  NOT MEASURED' : r.game > TIME_LIMIT ? '  FAIL' : r.game > r.expect * TIME_WARN ? '  WARN' : '';
    const planned = r?.expect ?? TIMING[name]?.s ?? (TIMING_CHAINS[name] ? timingChainS(TIMING_CHAINS[name]) : '–');
    console.log(`  ${name.padEnd(44)} ${(r?.game?.toFixed(1) ?? '–').padStart(7)} ${(r?.wall?.toFixed(1) ?? '–').padStart(10)} ${String(planned).padStart(7)} ${(pct === null ? '–' : pct + ' %').padStart(5)}${flag}`);
  };
  const ran = TIMING_IDS.filter((k) => jobs.some((j) => j.name === TIMING[k].job));
  for (const k of ran) row(byLabel.get(k), k);
  if (ran.length < TIMING_IDS.length) console.log(`  (${TIMING_IDS.length - ran.length} more rows: their jobs did not run)`);
  const chains = Object.keys(TIMING_CHAINS).filter((k) => jobs.some((j) => j.name === TIMING_CHAINS[k].job));
  for (const k of chains) row(byLabel.get(k), `${k} (no click between)`);
  for (const r of all.filter((r) => !TIMING_IDS.includes(r.label) && !TIMING_CHAINS[r.label])) row(r, r.label);
  const every = TIMING_IDS.every((k) => chosen.some((j) => j.name === TIMING[k].job));
  if (every) {
    const not = TIMING_IDS.filter((k) => byLabel.get(k)?.game === undefined);
    check(`[timing] §9.10.4: every row of §6.32's TIMING table measured (${TIMING_IDS.length} rows)`, not.length === 0, not.join(', '));
  }
}

/** `tab.start(dev)`, once more when the page did not boot in time (on a
 *  machine under load the harness's page.goto or its wait for the recorder
 *  can time out before the game runs); a second failure is the job's. */
async function timingStart(tab, dev) {
  try {
    return await tab.start(dev);
  } catch (err) {
    const msg = String(err?.message ?? err).split('\n')[0];
    if (!/Timeout \d+ms exceeded|never started/.test(msg)) throw err;
    console.log(`  (note: [${tab.name}] the page did not boot (${msg}); starting ${dev} once more)`);
    return tab.start(dev);
  }
}

/** A timing job: its steps, then the row check (also after a throw). */
const timingJob = (name, steps) => ({
  name,
  run: async (tab) => {
    try {
      await steps(tab);
    } finally {
      timingDone(tab);
    }
  },
});

const TIMING_JOBS = [
  {
    name: 'timing-table',
    browser: false,
    run: async (tab) => {
      const ids = Object.keys(TIMING);
      const jobs = new Set(TIMING_JOBS.filter((j) => j.browser !== false).map((j) => j.name));
      const bad = ids.filter((k) => !TIMING_IDS.includes(k) || !(TIMING[k].s > 0) || !jobs.has(TIMING[k].job) || !TIMING[k].setup || !TIMING[k].start || !TIMING[k].end);
      const lacking = TIMING_IDS.filter((k) => !TIMING[k]);
      tab.ok(`TIMING holds the ${TIMING_IDS.length} rows of §6.32, each with its seconds, its job, set-up, start and end`, bad.length === 0 && lacking.length === 0 && ids.length === TIMING_IDS.length, bad.length || lacking.length ? `wrong: ${bad.join(', ')}; missing: ${lacking.join(', ')}` : '');
      const long = TIMING_IDS.filter((k) => TIMING[k] && TIMING[k].s > TIME_LIMIT);
      tab.ok(`no row of the table is planned above ${TIME_LIMIT} s (the longest: F1)`, long.length === 0 && Math.max(...TIMING_IDS.map((k) => TIMING[k]?.s ?? 0)) === TIMING.F1.s, long.join(', '));
      // §6.0: a total runs to the next moment the player can click, so a
      // chain of rows without a click between is one stretch under the limit.
      for (const [id, c] of Object.entries(TIMING_CHAINS)) {
        const planned = timingChainS(c);
        const shape = c.rows.every((k) => TIMING[k]) && c.overlap >= 0 && jobs.has(c.job) && c.setup && c.start && c.end;
        tab.ok(
          `the stretch ${id} without a click (§6.27: J4 follows the third job at once) is planned at most ${TIME_LIMIT} s (${c.rows.map((k) => `${k} ${TIMING[k]?.s}`).join(' + ')}${c.overlap ? ` − ${c.overlap} side by side` : ''} = ${planned} s)`,
          shape && planned <= TIME_LIMIT,
          shape ? `${planned} s: §6.27/§6.32 plan this stretch over the limit` : 'a chain without its rows, job, set-up, start or end'
        );
      }
      for (const [id, was] of Object.entries(TIMING_SPEC_WAS)) {
        tab.warn(`TIMING.${id} is ${TIMING[id]?.s} s, §6.32 says ${was} s (its own scene section disagrees; see the row): fix §6.32, then drop the entry from TIMING_SPEC_WAS`);
      }
    },
  },

  // The seam and the bedroom's opening, with Kit: S0+S1, D3 before the
  // parcel is open, S2, S3, D1, S4 and T0a.
  timingJob('timing-1', async (tab) => {
    await timingStart(tab, 'c4-seam');
    let at = await tab.inPage(() => window.__t.timedAct('use', null, 'roundwindow'));
    await timingRow(tab, 'S0+S1', at, { proof: { flag: 'c4Started', line: "From Grandpa! … And it's got HOLES!" } });
    await tab.jump({ id: 'timing-parcel', from: 'c4-parcel', flags: ['C4_FRESH'] });
    at = await tab.inPage(async () => {
      await window.__t.phoneBook();
      return window.__t.timedPick('Grandpa');
    });
    await timingRow(tab, 'D3 Grandpa, parcel', at, { from: 'click', proof: { line: "… Grandpa's phone is IN the parcel?" } });
    at = await tab.inPage(async () => {
      await window.__t.phoneBook();
      return window.__t.timedPick('Mum');
    });
    await timingRow(tab, 'D3 Mum, first', at, { from: 'click', proof: { line: "There's a parcel. With HOLES.", lines: ['Lovely! See you at six!'] } });
    at = await tab.inPage(() => window.__t.timedAct('open', null, 'parcel'));
    let s = await timingRow(tab, 'S2', at, { proof: { flag: 'c4ParcelOpen', line: "SURPRISE! I'm your present!", lines: ['Small people fly for FREE!'] } });
    s = await timingRow(tab, 'S3', s.end, { from: 'scene', proof: { flag: 'c4GrandpaLost', line: 'My arm is too short…' } });
    at = await tab.inPage(() => window.__t.timedAct('use', 'peanut', 'bed'));
    await timingRow(tab, 'D1 open', at, { proof: { line: "Peanut, you're small. Can you help?" } });
    at = await tab.inPage(() => window.__t.timedPick('Peanut, go ON the bed!'));
    await timingRow(tab, 'D1 ON', at, { from: 'click', proof: { line: "Not ON the bed! I'm not up there!" } });
    at = await tab.inPage(() => window.__t.timedPick('Peanut, go NEXT TO the bed!'));
    await timingRow(tab, 'D1 NEXT TO', at, { from: 'click', proof: { line: '… OK. Not NEXT TO the bed.' } });
    at = await tab.inPage(() => window.__t.timedPick('Peanut, go UNDER the bed! Please?'));
    s = await timingRow(tab, 'S4', at, { from: 'click', proof: { flag: 'c4PeanutFree', line: 'Toot! (Psst! Up there! Click on MY picture!)' } });
    await timingRow(tab, 'T0a', s.end, { from: 'scene', proof: { line: 'Toot? (Hello? … MY picture! Up there!)' } });
  }),

  // Under the bed: S5 on Peanut's first entry, Kit's lamp (S6), D2, S7, the
  // phone (S9, S9b).
  timingJob('timing-2', async (tab) => {
    await timingStart(tab, 'c4-lost');
    await tab.jump({
      id: 'timing-dark',
      flags: ['C4_FREE', { 'once:c4Under': false }],
      party: {
        active: 'peanut',
        members: [
          { id: 'player', room: 'bedroom', pos: { x: 600, y: 440 }, facing: 'down', items: ['peanuts'] },
          { id: 'peanut', room: 'bedroom', pos: { x: 330, y: 436 }, facing: 'left', items: [] },
        ],
      },
    });
    let at = await tab.inPage(() => window.__t.timedAct('use', null, 'underbed'));
    await timingRow(tab, 'S5', at, { proof: { line: 'Then we need LIGHT. Kit has got a lamp!' } });
    await tab.switchTo('player', { by: 'key' });
    await tab.inPage(() => window.__t.act('pickup', null, 'lamp'));
    tab.ok('Kit picks up the desk lamp', (await tab.inv('player')).includes('lamp'), (await tab.inv('player')).join(','));
    at = await tab.inPage(() => window.__t.timedAct('use', 'lamp', 'bed'));
    await timingRow(tab, 'S6', at, { proof: { flag: 'c4Lamp', line: 'Light under the bed! Peanut, can you see?', lines: ['Colours! Thank you, Kit!'] } });
    await tab.switchTo('peanut', { by: 'portrait' });
    await tab.inPage(() => window.__t.act('use', null, 'bob'));
    at = await tab.inPage(() => window.__t.timedPick('Toot! (UNDER the teddy!)'));
    await timingRow(tab, 'D2 UNDER', at, { from: 'click', proof: { line: 'Toot?! (It SQUEAKS! A MOUSE?!)' } });
    at = await tab.inPage(() => window.__t.timedPick('Toot! (IN FRONT OF the teddy!)'));
    await timingRow(tab, 'D2 IN FRONT OF', at, { from: 'click', proof: { line: 'Toot. (Hello, everybody!)' } });
    at = await tab.inPage(() => window.__t.timedPick('Toot! (BEHIND the teddy!)'));
    await timingRow(tab, 'S7', at, { from: 'click', proof: { flag: 'c4GrandpaFound', line: 'Toot. (That\'s ONE peanut, please.)' } });
    at = await tab.inPage(() => window.__t.timedAct('pickup', null, 'phone4'));
    await timingRow(tab, 'S9', at, { proof: { flag: 'c4PhoneFound', line: 'Drink some tea, love. Bye!' } });
    at = await tab.inPage(() => window.__t.timedAct('give', 'phone', 'kiteye'));
    await timingRow(tab, 'S9b', at, { proof: { line: 'My phone! Thank you, Peanut!' } });
    tab.ok('S9b: the phone is with Kit', (await tab.inv('player')).includes('phone') && !(await tab.inv('peanut')).includes('phone'));
  }),

  // The attic: S10, S11, the Wanda call (D3, S12), S13 after the turn, S14
  // in the bedroom; then S13 again as c4-arrive starts it.
  timingJob('timing-3', async (tab) => {
    await timingStart(tab, 'c4-tin');
    // Every chapter-4 once key is seen in a dev scene: the Kind gag (S14) not yet.
    await tab.jump({ id: 'timing-tin', from: 'c4-tin', flags: [{ 'once:wordKind': false }] });
    let at = await tab.inPage(() => window.__t.timedAct('lookat', null, 'tray'));
    await timingRow(tab, 'S10', at, { proof: { flag: 'c4SlotEmpty', line: 'Mice and capsules. AGAIN!' } });
    at = await tab.inPage(() => window.__t.timedAct('lookat', null, 'micesign'));
    await timingRow(tab, 'S11', at, { proof: { flag: 'c4SignRead', line: "I'm too big. I need a mouse… NUMBER SEVEN!" } });
    at = await tab.inPage(async () => {
      await window.__t.phoneBook();
      return window.__t.timedPick('Wanda');
    });
    await timingRow(tab, 'D3 Wanda, open', at, { from: 'click', proof: { line: "Hi, Kit! What's up?" } });
    at = await tab.inPage(() => window.__t.timedPick('Wanda, I need a mouse!'));
    let s = await timingRow(tab, 'S12', at, { from: 'click', proof: { flag: 'c4WandaCalled', line: "My tip: Number Seven! We're coming!" } });
    s = await timingRow(tab, 'S13', s.end, { from: 'scene', proof: { flag: 'c4SevenFree', line: 'Seven! Go and help Kit!', lines: ['… A little.'] } });
    at = (await tab.mark()).notes;
    await tab.inPage(() => window.__t.act('use', null, 'hatch', { wait: false }));
    s = await timingRow(tab, 'S14', at, { from: { line: 'Wanda, this is my grandpa.' }, proof: { flag: 'once:wordKind', line: "A child? I'm EIGHTY!" } });
    await timingSpeakers(tab, 'S14 (kindMeet in the bedroom)', s);
    await tab.jump('c4-arrive', { quiet: 0 });
    at = (await tab.mark()).notes;
    s = await timingRow(tab, 'S13', at, { from: 'scene', label: 'S13 (c4-arrive)', proof: { flag: 'c4SevenFree', line: 'Seven! Go and help Kit!', lines: ['… A little.'] } });
    await timingSpeakers(tab, 'S13 (c4-arrive)', s);
  }),

  // Mouse Town with Seven: D4, S15, D12; S17 by Peanut in the bedroom; S16.
  timingJob('timing-4', async (tab) => {
    await timingStart(tab, 'c4-gate');
    await tab.inPage(() => window.__t.act('talkto', null, 'guard'));
    let at = await tab.inPage(() => window.__t.timedPick('Squeak.'));
    await timingRow(tab, 'D4 one squeak', at, { from: 'click', proof: { line: "One squeak? That's the password for the CHEESE shop." } });
    await tab.inPage(() => window.__t.choose('Squeak squeak squeak.'));
    at = await tab.inPage(() => window.__t.timedPick("Squeak! (I'm Kit.)"));
    await timingRow(tab, 'D4 Kit', at, { from: 'click', proof: { line: "Kit? Kit is a GIRL. A HUMAN girl. You're a mouse." } });
    at = await tab.inPage(() => window.__t.timedPick("Squeak! (I'm Number Seven.)"));
    await timingRow(tab, 'S15', at, { from: 'click', proof: { flag: 'c4GateOpen', line: 'In you go, Number Seven!', lines: ['SEV-EN! SEV-EN!'] } });
    await tab.inPage(() => window.__t.act('talkto', null, 'guard'));
    at = await tab.inPage(() => window.__t.timedPick('Squeak? (Where are you from?)'));
    await timingRow(tab, 'D12 sock', at, { from: 'click', proof: { line: "I'm from a sock. A green sock." } });
    await tab.inPage(() => window.__t.choose('Squeak. (Bye.)'));
    await tab.switchTo('peanut', { by: 'key' });
    at = await tab.inPage(() => window.__t.timedAct('talkto', null, 'mousehole'));
    await timingRow(tab, 'S17', at, { proof: { line: 'GOAL! … No! … YES! … NO!', lines: ['Toot? (Football? In the wall?)'] } });
    await tab.switchTo('numberseven', { by: 'key' });
    at = await tab.inPage(() => window.__t.timedAct('talkto', null, 'coach'));
    await timingRow(tab, 'S16', at, { proof: { flag: 'c4RefNeeded', line: 'Squeak. (Big and loud… PEANUT!)' } });
  }),

  // The referee, the ball, the marble, the final and the prize: S18–S24, D6, D7.
  timingJob('timing-5', async (tab) => {
    await timingStart(tab, 'c4-lost');
    await tab.jump({ id: 'timing-referee', from: 'c4-referee', flags: [{ 'once:c4BallTold': false }] });
    let at = await tab.inPage(() => window.__t.timedAct('talkto', null, 'hole'));
    await timingRow(tab, 'S18', at, { proof: { flag: 'c4Whistle', line: "Toot! (I'm a referee! Seven, GO!)" } });
    await tab.switchTo('numberseven', { by: 'key' });
    await tab.inPage(() => window.__t.act('talkto', null, 'coach'));
    at = await tab.inPage(() => window.__t.timedPick('Squeak. (No. I want your purple ball.)'));
    let s = await timingRow(tab, 'S19', at, { from: 'click', proof: { flag: 'c4BallWanted', line: "Our ball? It rolls funny. It's a SAUSAGE!" } });
    await timingRow(tab, 'S20', s.end, { from: 'scene', proof: { flag: 'once:c4BallTold', line: 'And BLUE, please! Blue is our colour!', lines: ['Squeak! (OK!)'] } });
    await tab.switchTo('peanut', { by: 'key' });
    at = await tab.inPage(() => window.__t.timedAct('use', 'marble', 'hole'));
    await timingRow(tab, 'S21', at, { proof: { flag: 'c4MarbleIn', line: 'A BLUE BALL!' } });
    await tab.switchTo('numberseven', { by: 'key' });
    at = await tab.inPage(() => window.__t.timedAct('talkto', null, 'coach'));
    await timingRow(tab, 'S22', at, { proof: { flag: 'c4FinalPlayed', line: 'Ha! I ALWAYS jump to YOUR left! … Oops.' } });
    at = await tab.inPage(() => window.__t.timedPick('Squeak! (I kick LEFT!)'));
    await timingRow(tab, 'D6 LEFT', at, { from: 'click', proof: { line: 'LEFT! I ALWAYS jump LEFT!' } });
    at = await tab.inPage(() => window.__t.timedPick('Squeak! (I kick in the MIDDLE!)'));
    await timingRow(tab, 'D6 MIDDLE', at, { from: 'click', proof: { line: "Too slow! Look: I've got a sandwich." } });
    at = await tab.inPage(() => window.__t.timedPick('Squeak! (I kick RIGHT!)'));
    await timingRow(tab, 'S23', at, { from: 'click', proof: { flag: 'c4Goal', line: 'Number Seven! The BEST! What do you want?' } });
    at = await tab.inPage(() => window.__t.timedPick('Squeak! (Cheese, please!)'));
    await timingRow(tab, 'D7 cheese', at, { from: 'click', proof: { line: 'Here! The BIGGEST crumb in Mouse Town!' } });
    at = await tab.inPage(() => window.__t.timedPick('Squeak! (The purple sausage, please.)'));
    await timingRow(tab, 'S24', at, { from: 'click', proof: { flag: 'c4MatchWon', line: "Squeak! (Grandpa's capsule! For KIT!)" } });
    tab.ok('S24: Seven holds the capsule', (await tab.inv('numberseven')).includes('xxl'));
  }),

  // The bedroom: S8 as c4-plan starts it; the capsule (S25, D10, D11, S26);
  // S33 on its three starts: a bedroom arrival from Mouse Town (the row),
  // an arrival under the bed, and as c4-shadow starts it.
  timingJob('timing-6', async (tab) => {
    await timingStart(tab, 'c4-lost');
    // c4-plan starts S8 by itself (planMeet, a second after the entry): from the jump on, no line skipped.
    const at0 = (await tab.mark()).notes;
    await tab.jump('c4-plan', { quiet: 0 });
    let s = await timingRow(tab, 'S8', at0, { from: { line: 'Grandpa! Are you OK?' }, proof: { flag: 'c4PlanKnown', line: 'OK! The attic!' } });
    await timingSpeakers(tab, 'S8 (c4-plan)', s);
    await tab.jump('c4-handover');
    let at = await tab.inPage(() => window.__t.timedAct('give', 'xxl', 'c4peanut'));
    await timingRow(tab, 'S25', at, { proof: { line: 'Seven, give it to KIT, please!' } });
    tab.ok('S25: the capsule stays with Seven', (await tab.inv('numberseven')).includes('xxl'));
    await tab.give('xxl', 'player');
    await tab.switchTo('player', { by: 'key' });
    await tab.inPage(() => window.__t.act('talkto', null, 'wanda'));
    at = await tab.inPage(() => window.__t.timedPick('Seven is a football star!'));
    await timingRow(tab, 'D10 football', at, { from: 'click', proof: { line: 'The star of the final? … MY mouse?' } });
    await tab.inPage(() => window.__t.choose('Thanks, Wanda!'));
    await tab.inPage(() => window.__t.act('talkto', null, 'c4peanut'));
    at = await tab.inPage(() => window.__t.timedPick('Are you OK?'));
    await timingRow(tab, 'D11 OK', at, { from: 'click', proof: { line: "I'm fine! Peanut is a very good taxi. A bit slow.", lines: ['Toot! (Hey!)'] } });
    await tab.inPage(() => window.__t.choose('Bye, Grandpa!'));
    at = await tab.inPage(() => window.__t.timedAct('give', 'xxl', 'c4peanut'));
    await timingRow(tab, 'S26', at, { proof: { line: "Grandpa. You haven't GOT a plan." } });
    tab.ok('S26: Peanut (Grandpa) holds the capsule', (await tab.inv('peanut')).includes('xxl'));
    // S33 on a bedroom arrival (§6.29: the TIMING value): Seven comes out of
    // the tunnel from Mouse Town at the mouse hole, Peanut by the floor lamp;
    // the stretch runs from the verb (the tunnel) to control, after his step
    // to (500, 436).
    await tab.jump({ id: 'timing-tunnel', from: 'c4-scrum', flags: [{ 'once:c4Shadow': false }] });
    at = await tab.inPage(() => window.__t.timedAct('use', null, 'tunnel'));
    s = await timingRow(tab, 'S33', at, { proof: TIMING_PROOF.S33 });
    await timingSpeakers(tab, 'S33 (a bedroom arrival through the tunnel)', s);
    const seven = (await tab.partyState()).chars.numberseven;
    tab.ok('S33: on a bedroom arrival Seven ends at (500, 436)', seven?.room === 'bedroom' && near(seven.live, { x: 500, y: 436 }, 4), JSON.stringify(seven?.live ?? seven));
    // S33 on the arrival under the bed (Seven through the gap; Peanut under the bed too).
    await tab.jump({
      id: 'timing-gap',
      from: 'c4-shadow',
      put: { numberseven: { pos: { x: 500, y: 436 }, facing: 'left' }, peanut: { room: 'underbed', pos: { x: 480, y: 380 }, facing: 'up' } },
    });
    at = await tab.inPage(() => window.__t.timedAct('use', null, 'underbed'));
    s = await timingRow(tab, 'S33', at, { label: 'S33 (an arrival under the bed)', proof: TIMING_PROOF.S33 });
    await timingSpeakers(tab, 'S33 (an arrival under the bed)', s);
    // S33 as c4-shadow starts it (shadowPoll, a second after the entry): from the jump on, no line skipped.
    at = (await tab.mark()).notes;
    await tab.jump('c4-shadow', { quiet: 0 });
    s = await timingRow(tab, 'S33', at, { from: { line: 'Squeak! (A GIANT MOUSE! … I am NOT afraid!)' }, label: 'S33 (c4-shadow, shadowPoll)', proof: TIMING_PROOF.S33 });
    await timingSpeakers(tab, 'S33 (c4-shadow)', s);
  }),

  // The kitchen's toot code: S27 (the banister), D8/S28, D9, S29, S30.
  timingJob('timing-7', async (tab) => {
    await timingStart(tab, 'c4-lost');
    await tab.jump({
      id: 'timing-slide',
      from: 'c4-grandma',
      flags: [{ 'once:c4Slide': false }],
      party: {
        active: 'peanut',
        members: [
          { id: 'player', room: 'bedroom', pos: { x: 600, y: 440 }, facing: 'down', items: ['phone', 'peanuts'] },
          { id: 'peanut', room: 'bedroom', pos: { x: 330, y: 436 }, facing: 'right', items: ['marble'] },
        ],
      },
    });
    let at = await tab.inPage(() => window.__t.timedAct('use', null, 'door'));
    await timingRow(tab, 'S27', at, { proof: { flag: 'once:c4Slide', line: 'Oh no! Grandma and her BIG watering can!' } });
    await tab.inPage(() => window.__t.act('talkto', null, 'grandma'));
    at = await tab.inPage(() => window.__t.timedPick('Toot! (Grandma! Grandpa is here!)'));
    await timingRow(tab, 'S28', at, { from: 'click', proof: { flag: 'c4CodeOn', line: 'Toot? … You want TEA! Of course, dear!' } });
    for (const a of ['Toot toot! (No.)', 'Toot! (Yes.)', 'Toot toot! (No.)']) await tab.inPage((a) => window.__t.choose(a), a);
    at = await tab.inPage(() => window.__t.timedPick('Toot toot! (No.)'));
    await timingRow(tab, 'D9 Q4 wrong', at, { from: 'click', proof: { line: 'Not here. … Oh, I miss him.', lines: ['Peanut! The OTHER one!'] } });
    await tab.inPage(() => window.__t.choose('Toot! (Yes.)'));
    at = await tab.inPage(() => window.__t.timedPick('Toot toot! (No.)'));
    await timingRow(tab, 'D9 Q5 wrong', at, { from: 'click', proof: { line: 'Not ON you. UNDER you? … No. BEHIND you? … No.', lines: ['Peanut! The OTHER one!'] } });
    at = await tab.inPage(() => window.__t.timedPick('Toot! (Yes.)'));
    const s = await timingRow(tab, 'S29', at, { from: 'click', proof: { flag: 'c4GrandmaSaw', line: 'Toot?! (A MOUSE?! Where?!)' } });
    await timingRow(tab, 'S30', s.end, { from: 'scene', proof: { flag: 'c4GrandmaKnows', line: 'Then first: a party! Grandpa is HOME!' } });
  }),

  // The jobs and the finale: J1–J4, UL, F1, F2a, F2b, F3.
  timingJob('timing-8', async (tab) => {
    await timingStart(tab, 'c4-end');
    await tab.jump({ id: 'timing-jobs', from: 'c4-jobs', flags: [{ c4Jobs: true }] });
    let at = await tab.inPage(() => window.__t.timedAct('pickup', null, 'plates4'));
    await timingRow(tab, 'J1', at, { proof: { flag: 'c4Table', line: 'Not for long!' } });
    await tab.switchTo('peanut', { by: 'key' });
    at = await tab.inPage(() => window.__t.timedAct('use', null, 'gchair'));
    await timingRow(tab, 'J2', at, { proof: { flag: 'c4Chair', line: 'Thank you, Peanut. … I think.' } });
    await tab.switchTo('numberseven', { by: 'key' });
    at = await tab.inPage(() => window.__t.timedAct('pickup', null, 'partybox'));
    // J3 ends where J4 begins: as J4's first line comes up (J4 is appended to
    // the third job, §6.27; its first row, a glide of at most 1 s, is J3's
    // here). The two rows are one stretch without a click: the chain J3+J4,
    // from the verb to control, must stay under the limit too.
    await timingRow(tab, 'J3', at, { to: isText(TIMING_J4_FIRST), proof: { flag: 'c4Napkins', line: '… Yes. That IS one piece.' } });
    await timingRow(tab, 'J4', at, { from: isText(TIMING_J4_FIRST), proof: { line: TIMING_J4_FIRST, lines: [TIMING_J4_LAST] } });
    await timingRow(tab, 'J3+J4', at, { proof: { flag: 'c4Napkins', lines: ['… Yes. That IS one piece.', TIMING_J4_FIRST, TIMING_J4_LAST] } });
    await tab.switchTo('peanut', { by: 'key' });
    at = (await tab.mark()).notes;
    await tab.inPage(() => window.__t.act('use', null, 'dropshine', { wait: false }));
    await timingRow(tab, 'UL', at, { from: { line: 'Now we need… somebody ON the leaf!' }, proof: { line: 'Now we need… somebody ON the leaf!' } });
    await tab.switchTo('numberseven', { by: 'key' });
    at = await tab.inPage(() => window.__t.timedAct('use', null, 'pipe4'));
    let s = await timingRow(tab, 'F1', at, { proof: { flag: 'c4Grown', line: 'Welcome home, dear!' } });
    s = await timingRow(tab, 'F2a', s.end, { from: 'scene', proof: TIMING_PROOF.F2a });
    s = await timingRow(tab, 'F2b', s.end, { from: 'scene', proof: TIMING_PROOF.F2b });
    await timingRow(tab, 'F3', s.end, { from: 'scene', proof: TIMING_PROOF.F3 });
  }),

  // §9.10.6 in the kitchen: the scenes the kitchen's dev scenes start (S31,
  // S32, F2a) and the finale's turns after F2a (F2b, F3), each with the
  // camera at the left end of its range, then at the right end, before it
  // starts.
  timingJob('timing-9', async (tab) => {
    await timingStart(tab, 'c4-end');
    await timingKitchenEnds(tab, 'c4-jobs', [{ id: 'S31', first: 'Kit, the table, please!', proof: { flag: 'c4Jobs', line: 'Seven, the napkins… not the CHEESE, Seven!' } }]);
    await timingKitchenEnds(tab, { id: 'timing-bald', from: 'c4-bald', flags: [{ 'once:wordBald': true }] }, [{ id: 'S32', first: 'Kit! Is your grandpa bald big?', proof: { flag: 'once:wordBald', line: 'Oh. Sorry, Grandpa!' } }], { poke: 'once:wordBald' });
    await timingKitchenEnds(tab, 'c4-present', [
      { id: 'F2a', first: 'First: my taxi money!', proof: TIMING_PROOF.F2a },
      { id: 'F2b', first: "It's for Peanut!", proof: TIMING_PROOF.F2b },
      { id: 'F3', first: 'And now: the poor plant! So thirsty!', proof: TIMING_PROOF.F3 },
    ]);
  }),

  // §9.10.6 in the kitchen, the other scenes a player can start there: S30
  // (the rest of c4Reunion, given again on a kitchen entry), and S8, S13 and
  // S14 with Kit in the kitchen (planMeet, the rest of c4Arrive, kindMeet);
  // each with the camera at the left end, then at the right end.
  timingJob('timing-10', async (tab) => {
    await timingStart(tab, 'c4-end');
    const kitHere = { id: 'player', room: 'kitchen', pos: { x: 525, y: 425 }, facing: 'down', items: ['phone', 'peanuts'] };
    await timingKitchenEnds(tab, { id: 'timing-reunion', from: 'c4-grandma', flags: [{ c4CodeOn: true, c4GrandmaSaw: true }] }, [
      { id: 'S30', first: 'We need ONE drop. From that leaf!', proof: { flag: 'c4GrandmaKnows', line: 'Then first: a party! Grandpa is HOME!' } },
    ]);
    await timingKitchenEnds(
      tab,
      {
        id: 'timing-plan-kitchen',
        from: 'c4-plan',
        flags: [{ c4PlanKnown: true }],
        party: { active: 'player', members: [{ ...kitHere, items: ['peanuts'] }, { id: 'peanut', room: 'kitchen', pos: { x: 440, y: 436 }, facing: 'right', items: ['phone'] }] },
      },
      [{ id: 'S8', first: 'Grandpa! Are you OK?', proof: { flag: 'c4PlanKnown', line: 'OK! The attic!' } }],
      { poke: 'c4PlanKnown' }
    );
    await timingKitchenEnds(
      tab,
      {
        id: 'timing-arrive-kitchen',
        from: 'c4-arrive',
        party: { active: 'player', members: [kitHere, { id: 'peanut', room: 'bedroom', pos: { x: 330, y: 436 }, facing: 'right', items: ['marble'] }] },
      },
      [{ id: 'S13', first: "Sorry, I'm late!", proof: { flag: 'c4SevenFree', line: 'Seven! Go and help Kit!', lines: ['… A little.'] } }]
    );
    await timingKitchenEnds(
      tab,
      {
        id: 'timing-kind-kitchen',
        from: 'c4-gate',
        party: {
          active: 'player',
          members: [kitHere, { id: 'peanut', room: 'kitchen', pos: { x: 440, y: 436 }, facing: 'right', items: ['marble'] }, { id: 'numberseven', room: 'mousetown', pos: { x: 940, y: 410 }, facing: 'left', items: [] }],
        },
      },
      [{ id: 'S14', first: 'Wanda, this is my grandpa.', proof: { flag: 'once:wordKind', line: "A child? I'm EIGHTY!" } }],
      { poke: 'once:wordKind' }
    );
  }),

  // The stretch J4 makes with the third job when that is Kit's (J1) or
  // Peanut's (J2): the chains J1+J4 and J2+J4 (J3+J4 is timing-8's).
  timingJob('timing-11', async (tab) => {
    await timingStart(tab, 'c4-end');
    await tab.jump({ id: 'timing-j1-last', from: 'c4-jobs', flags: [{ c4Jobs: true, c4Chair: true, c4Napkins: true }] });
    let at = await tab.inPage(() => window.__t.timedAct('pickup', null, 'plates4'));
    await timingRow(tab, 'J1+J4', at, { proof: { flag: 'c4Table', lines: ['Not for long!', TIMING_J4_FIRST, TIMING_J4_LAST] } });
    await tab.jump({ id: 'timing-j2-last', from: 'c4-jobs', flags: [{ c4Jobs: true, c4Table: true, c4Napkins: true }], active: 'peanut' });
    at = await tab.inPage(() => window.__t.timedAct('use', null, 'gchair'));
    await timingRow(tab, 'J2+J4', at, { proof: { flag: 'c4Chair', lines: ['Thank you, Peanut. … I think.', TIMING_J4_FIRST, TIMING_J4_LAST] } });
  }),
];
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
