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
//
// The jobs:
// - hints-rows: no clicks. The game's C4_ROWS against §4.3's table
//   (HINTS_SPEC: every helper, thought and easy line, the WHO), its switch
//   lines and "next" toasts against §1.6.9; then, for every dev scene of
//   §9.5 (HINT_ROWS) and for hand-built states between them (HINTS_STEPS:
//   a dev scene's flags and party with a few flags or things changed), a
//   game state built as Engine.applyDevScene builds it, each member as the
//   active one: the row c4Row chooses, the open rows exactly, every open
//   row's step not after the state's (HINTS_STEP_OF: §9.10.8's "every open
//   predicate is false in the dev scenes before that step's constant"), and
//   the cuckoo's word. The game chooses every row R1–R33 and "all met"
//   somewhere in the two tables.
// - hints-steps-a … -f: "the same check at each step of the playthrough"
//   (§9.10.8), live: the main order of §4.1 played through the real UI in
//   six pieces (each from a dev scene with the once keys a playthrough has
//   there, C4_FRESH plus the scene's state constant), and at each step
//   (HINTS_LIVE's checks) the row of every member read from the live game
//   state, the open rows exactly, and a click on the active member's own
//   portrait (E2) — at a turn row (R13, R25, R26, R32, R33) the click is the
//   turn's click, and its rest plays.
// - hints-portrait-*: every pair (dev scene, member) of HINT_ROWS whose
//   party shows the portrait strip (two or more members), through the real
//   UI: a jump, the member switched in by its portrait or its key,
//   alternating (a switch into another room: its "next" toast, §1.6.9), the
//   row of that moment, a click on the member's own portrait (E2): the
//   thought, or — Kit first thinking the helper line — the switch line and
//   the "next" toast; the key the switch line names is the WHO's in the
//   strip, and pressing it makes the WHO active. Six jobs of 8–12 pairs.
// - hints-helpers: Wanda's helper line for each of the three (D10 for Kit),
//   Grandpa's (D11 on Peanut, and big in the kitchen — R32 in his variant,
//   "Now? Tea! And no more water." after the end; from the dark while he is
//   lost), Kit's for the animals (Talk to Kit, Kit's eye under the bed, the
//   floorboards in Mouse Town) — Kit and Grandpa in their own variants, Kit
//   her thought when she acts —, Wanda "translating" Seven, and Kit asking
//   "Peanut, what now?" (he is not riding: c4-light, c4-dark — Kit's own row
//   R5, so "YOU can do it, Kit!" —, after the end) and "Seven, what now?"
//   (c4-gate's state, Kit and Seven at the kitchen's right end, Wanda out
//   of the picture) (§2.0); the cuckoo's one word for every kind of WHO,
//   asked by Kit and by Seven.
// - hints-easy: easy mode switched on in the options: the easy line after
//   the thought or the switch line (said by Kit, a toast while an animal is
//   active, R5), after Wanda's, Grandpa's and Kit's helper line; nothing for
//   a row without one, nothing after the cuckoo's word (asked by Seven at
//   c4-gate in easy mode); WARN, not FAIL, where §1.6.9's "(or the thought)"
//   is read to cover Wanda's translation and "Peanut, what now?" too (the
//   spec owner's call); then easy mode off again: no easy line after Kit's
//   portrait click (c4-light) or Wanda's helper line (c4-handover).
// - hints-easy-wrong: easy mode, wrong tries (§4.3 "Wrong tries end with the
//   easy line … when the wrong try belongs to the current row's step"): Kit
//   in steps 2 (bare hands under the bed), 6 (the mouse corner) and 15 (the
//   party box, Seven's job), Peanut in step 4 (the red slipper: Grandpa's
//   colour word, then the easy toast), Seven in step 9 (the scrum); a wrong
//   try that already ends with the easy line (Kit and Grandpa's headphones,
//   step 14) as the control; one outside its step (the mouse corner late in
//   the chapter: no easy line).
// - hints-idle: normal mode — c4-parcel (Kit alone: a party of one has no
//   portrait strip, so the nudge is the only hint there): 40 s without a
//   click; c4-lost: a click at Kit's own feet 30 s in (it starts nothing)
//   restarts the 40 s; a verb picked from the grid 30 s in, measured (WARN
//   if it does not restart them: §4.3 says "without a click", c4Idle counts
//   Engine.playerActs); an animal's own nudge (c4-gate as Seven: its R14
//   thought, no toast).
// - hints-idle-easy: easy mode (25 s): the thought and the easy line; once
//   per row and room visit (nothing more in the same visit, again after a
//   new visit — c4-lost jumped to again —, again for a new row in the same
//   room — after S4); an animal's switch line with the "next" and the easy
//   toast (c4-dark as Peanut), and Kit's nudge after a switch into another
//   room; no nudge while a dialog waits for its choice (the phone book, 30
//   s) or the options menu is open (30 s), and the 25 s after it closes.
//   c4Idle looks once a second, so a time is a window: `atMin`/`atMax`
//   (see T.hintsIdle); a pass needs atMax ≥ the limit − 1.2 s and atMin ≤
//   the limit + 2.5 s.
//
// HINT_ROWS was started from the hand-written table of the foundation's
// scratch checks (state-checks.mjs) and checked entry by entry against §4.3
// and the row predicates of c4.ts. Its 23 entries were right; added: c4-seam
// (chapter 3's end: no chapter-4 row at all — `goalLines` gives chapter 3's
// row, as every reader of C4_ROWS checks `c4Started` first; R1's own
// predicate, `!c4ParcelOpen` as §4.3 writes it, is true there, so the "open"
// check runs on the chapter-4 scenes only), `at` (the dev.ts constant each
// scene builds on, for the "no row open before its step" check) and `live`:
// the row when the pair is played through the UI, where it differs from the
// scene's own state — c4-plan (S8 plays on entry and sets c4PlanKnown: Kit's
// row is R10 then, not R7) and c4-jobs (the switch to Peanut or Seven is the
// click of the turn c4JobsCall: S31 plays and gives the jobs, R28 and R29;
// Kit, active at the jump, asks before it: R26).

/** §4.3's rows, in its order (the order is the priority): WHO ('K' Kit, 'P'
 *  Peanut, 'S' Seven, 'A' the active one; 'R7': Peanut while he is under
 *  the bed, else Kit; 'R18': Kit while she holds the marble, else Peanut),
 *  the helper line, the thought per member (K, P, S), the easy line (or
 *  none). `kit` and `grandpa` are the helper line in Kit's and in Grandpa's
 *  mouth where the helper names them (c4.ts `helperFor`: Kit and Grandpa
 *  never name themselves; a decision of the foundation, not in §4.3). */
const HINTS_SPEC = {
  R1: { who: 'K', helper: 'A parcel from Grandpa! Open it, Kit!', K: "A parcel with holes… Let's open it!", easy: 'Kit: click "Open", then the parcel.' },
  R2: { who: 'K', helper: 'Grandpa is TINY! Talk to him, Kit!', K: 'Grandpa. In a parcel. Tiny!' },
  R3: { who: 'K', helper: 'Peanut is small. HE can go under the bed!', K: 'My arm is too short. But Peanut is small…', easy: 'Kit: use Peanut with the bed.' },
  R4: { who: 'P', helper: 'Peanut, go UNDER the bed!', P: 'Toot? (Under the bed. Grandpa!)', easy: 'Peanut: click on the dark gap under the bed.' },
  R5: {
    who: 'K', helper: "It's dark under the bed. Kit has got a lamp!", K: 'Dark under the bed… My elephant lamp!', easy: 'Kit: pick up the lamp. Use it with the bed.',
    grandpa: "It's dark here! Kit, you have got a lamp!",
  },
  R6: { who: 'P', helper: 'BEHIND something BLUE and SOFT, Peanut!', P: 'Toot. (Blue AND soft. Hmm…)', easy: 'Peanut: the BLUE TEDDY! Look BEHIND it!' },
  R7: {
    who: 'R7', helper: 'Peanut and Grandpa: out to Kit!', P: 'Toot! (Out! To Kit!)', K: 'Grandpa is on Peanut! I want to see him!', easy: "Bring Kit and Peanut together. In Kit's room!",
    kit: 'Peanut! Grandpa! Come out to me!', grandpa: 'Peanut! Out to Kit! Go, go, go!',
  },
  R8: {
    who: 'P', helper: "Kit's phone is under the bed too. Peanut can get it!", P: "Toot. (Kit's phone. Under the bed!)", easy: 'Peanut: pick up the phone under the bed.',
    kit: 'My phone is under the bed too. Peanut can get it!',
  },
  R9: {
    who: 'P', helper: "Peanut has got Kit's phone. Give it to Kit!", P: 'Toot! (The phone! For Kit!)', easy: 'Peanut: click "Give", the phone, then Kit.',
    kit: 'Peanut has got my phone. Give it to me, Peanut!',
  },
  R10: {
    who: 'K', helper: "The XXL capsule! In Grandpa's tin. In the attic!", K: 'The XXL capsule… In the attic!', easy: 'Kit: up the ladder. Look at the tin.',
    grandpa: 'The XXL capsule! In my tin. In the attic!',
  },
  R11: { who: 'K', helper: 'Tiny footprints… to the mouse corner!', K: 'The footprints go to the mouse corner…', easy: 'Kit: look at the little sign in the mouse corner.' },
  R12: { who: 'K', helper: 'Kit needs a mouse. Wanda has got a mouse!', K: 'I need a mouse. Wanda has got a mouse!', easy: 'Kit: use your phone. Call Wanda!' },
  R13: { who: 'K', helper: 'Wanda is coming. With Number Seven!', K: 'Wanda is coming. With Number Seven!' },
  R14: {
    who: 'S', helper: "Seven, go to Mouse Town! The password is on the mice's sign.", S: 'Squeak. (Mouse Town! The password…)',
    easy: 'Seven: into the mouse hole. At the gate, squeak THREE times!',
  },
  R15: { who: 'S', helper: 'Seven, talk to the coach!', S: 'Squeak. (The coach. With the whistle.)', easy: 'Seven: talk to the coach. The mouse with the whistle.' },
  R16: { who: 'P', helper: 'A BIG, LOUD referee… Peanut can TOOT!', P: "Toot! (Big and loud? That's ME!)", easy: 'Peanut: talk to a mouse hole. TOOT into it!' },
  R17: { who: 'S', helper: 'Seven, the coach! Talk to him again!', S: 'Squeak! (Quiet now. The coach!)', easy: 'Seven: talk to the coach.' },
  R18: {
    who: 'R18', helper: 'A SMALL, ROUND, BLUE ball… The marble under the bed!', P: 'Toot! (The blue marble! IN the hole!)', K: 'My blue marble! IN the mouse hole!',
    easy: 'Peanut: pick up the marble. Use it with the mouse hole.',
  },
  R19: { who: 'S', helper: 'A blue ball! Seven, the final! Talk to the coach!', S: 'Squeak! (The final! The coach!)', easy: 'Seven: talk to the coach.' },
  R20: { who: 'S', helper: "He ALWAYS jumps to Seven's LEFT. So: RIGHT!", S: 'Squeak. (He jumps LEFT. So I kick…?)', easy: 'Seven: talk to the coach. Kick to the RIGHT!' },
  R21: { who: 'S', helper: 'Seven, ask for the PURPLE ball!', S: 'Squeak. (The PURPLE ball. Ask for it!)', easy: 'Seven: talk to the coach. "The purple sausage, please!"' },
  R22: {
    who: 'S', helper: 'Seven, give the capsule to KIT, please!', S: 'Squeak. (The capsule to KIT!)', easy: 'Seven: go to Kit. "Give", the capsule, then Kit.',
    kit: 'Seven, give the capsule to ME, please!',
  },
  R23: {
    who: 'K', helper: "Kit, give the capsule to Grandpa! He's on Peanut.", K: "The capsule… for Grandpa! He's on Peanut.", easy: 'Kit: give the capsule to Peanut.',
    grandpa: "Kit, give the capsule to ME! I'm on Peanut.",
  },
  R24: {
    who: 'P', helper: "Grandma can't hear us. But she can hear a TOOT!", P: 'Toot. (Grandma can hear a TOOT.)',
    easy: 'Peanut: talk to Grandma in the kitchen. ONE toot: yes. TWO toots: no.',
  },
  R25: { who: 'P', helper: 'Grandma can see Grandpa now!', P: 'Toot! (Grandma sees Grandpa!)', grandpa: 'Grandma can see me now!' },
  R26: { who: 'A', helper: 'Grandma wants a party. Everybody to the kitchen!', K: "Grandma's party! To the kitchen!", P: 'Toot! (A party! In the kitchen!)', S: 'Squeak! (A party! Cheese?)' },
  R27: { who: 'K', helper: "Grandma's job for Kit: the table!", K: 'My job: the table. The plates!', easy: 'Kit: pick up the plates.' },
  R28: { who: 'P', helper: "Grandma's job for Peanut: the dusty chair!", P: 'Toot! (My job: the dusty chair!)', easy: "Peanut: use Grandpa's chair. BLOW!" },
  R29: { who: 'S', helper: "Grandma's job for Seven: the napkins!", S: 'Squeak! (My job: napkins. Not cheese.)', easy: 'Seven: pick up the party box.' },
  R30: { who: 'P', helper: 'Peanut, go UNDER the leaf! The shiny spot!', P: 'Toot. (UNDER the leaf. With Grandpa.)', easy: 'Peanut: walk to the shiny spot under the leaf.' },
  R31: { who: 'S', helper: 'Seven, UP the pipe and ON the leaf!', S: 'Squeak. (UP the pipe. ON the leaf!)', easy: 'Seven: use the pipe. Climb ON the leaf!' },
  R32: {
    who: 'A', helper: 'Grandpa is big again! And… a present?', K: 'Grandpa is big again! And… a present?', P: 'Toot! (Grandpa is BIG! A present?)', S: 'Squeak! (Grandpa is BIG! Cheese?)',
    grandpa: "I'm big again! And now: the present!",
  },
  R33: {
    who: 'A', helper: 'Hooray! Grandpa is big again!', K: 'Hooray! Grandpa is big again!', P: 'Toot! (Hooray!)', S: 'Squeak! (Hooray!)', grandpa: "Hooray! I'm big again!",
  },
};
/** Every row met: R33's lines (§4.3 "— all met"). */
HINTS_SPEC.ALL = { ...HINTS_SPEC.R33 };
/** §1.6.9's switch lines: the active member (key) names who acts (inner key) and that one's number key. */
const HINTS_SWITCH = {
  player: { peanut: 'Peanut can do it! Press 2.', numberseven: 'The mouse can do it! Press 3.' },
  peanut: { player: 'Toot! (Kit can do it! Press 1.)', numberseven: 'Toot! (The mouse can do it! Press 3.)' },
  numberseven: { player: 'Squeak! (Kit can do it! Press 1.)', peanut: 'Squeak! (Peanut can do it! Press 2.)' },
};
/** §1.6.9's eleven "next" toasts (who acts next, in the room that member is in), and the twelfth. */
const HINTS_NEXT = {
  player: { bedroom: 'Next: Kit, in her room', attic: 'Next: Kit, in the attic', kitchen: 'Next: Kit, in the kitchen' },
  peanut: { bedroom: "Next: Peanut, in Kit's room", underbed: 'Next: Peanut, under the bed', kitchen: 'Next: Peanut, in the kitchen' },
  numberseven: {
    bedroom: "Next: Seven, in Kit's room", underbed: 'Next: Seven, under the bed', attic: 'Next: Seven, in the attic', mousetown: 'Next: Seven, in Mouse Town',
    kitchen: 'Next: Seven, in the kitchen',
  },
};
const HINTS_NEXT_YOU = 'Next: YOU!';
/** §4.3's cuckoo: the chosen row's WHO in one word. */
const HINTS_CUCKOO = { player: 'CUCKOO! … KIT!', peanut: 'CUCKOO! … ELEPHANT!', numberseven: 'CUCKOO! … MOUSE!', active: 'CUCKOO! … EVERYBODY!' };
const HINTS_ID = { K: 'player', P: 'peanut', S: 'numberseven' };
const HINTS_LETTER = { player: 'K', peanut: 'P', numberseven: 'S' };
/** dev.ts's chain of story states (§9.5), in order. */
const HINTS_CHAIN = ['CH3_DONE', 'C4', 'C4_LOST', 'C4_FREE', 'C4_LIGHT', 'C4_FOUND', 'C4_PLAN', 'C4_SIGN', 'C4_SEVEN', 'C4_GATE', 'C4_REF', 'C4_WHISTLE', 'C4_MARBLE', 'C4_GOAL', 'C4_WON', 'C4_KNOWS', 'C4_JOBS', 'C4_GROWN', 'C4_END'];
/** The state each row's step begins in (§4.1, §4.2): the first constant of
 *  the chain in which the step can be under way. A row open in a state
 *  before it is open before its step. (R5: Kit may light the bed before
 *  Peanut goes, "3 before 2"; R9: Peanut may pick up the phone any time
 *  after 2, even in the dark; R24/R25: step 14 needs only step 4; R26–R29:
 *  step 15 needs 12 and 14, C4_KNOWS in the main order.) */
const HINTS_STEP_OF = {
  R1: 'C4', R2: 'C4', R3: 'C4_LOST', R4: 'C4_FREE', R5: 'C4_LOST', R6: 'C4_LIGHT', R7: 'C4_FOUND', R8: 'C4_LIGHT', R9: 'C4_FREE', R10: 'C4_PLAN',
  R11: 'C4_PLAN', R12: 'C4_SIGN', R13: 'C4_SIGN', R14: 'C4_SEVEN', R15: 'C4_GATE', R16: 'C4_REF', R17: 'C4_REF', R18: 'C4_WHISTLE', R19: 'C4_MARBLE',
  R20: 'C4_MARBLE', R21: 'C4_GOAL', R22: 'C4_WON', R23: 'C4_WON', R24: 'C4_FOUND', R25: 'C4_FOUND', R26: 'C4_KNOWS', R27: 'C4_KNOWS', R28: 'C4_KNOWS',
  R29: 'C4_KNOWS', R30: 'C4_JOBS', R31: 'C4_JOBS', R32: 'C4_GROWN', R33: 'C4_GROWN',
};

/**
 * §9.10.8's table: for every dev scene of §9.5, the row §4.3's rules choose
 * with each member of its party as the active one (K Kit, P Peanut, S
 * Seven; 'ALL': every row met), and every open row, in C4_ROWS's order.
 * `at`: the dev.ts constant the scene's flags build on. `live`: the row when
 * the pair is played through the UI, where it is not the scene's own (see
 * the region's comment). The reasoning, row by row:
 *   c4-parcel  C4: only R1 (!c4ParcelOpen).
 *   c4-lost    R3 (lost, Peanut not free) and R5 (lost, no lamp); Kit → R3, the first of hers.
 *   c4-dark    R5 only: R4 needs !once:c4Under (BASE has it seen: Peanut is under the bed already),
 *              R6/R8 need the lamp, R9 a phone with Peanut. Peanut has no row: the first open, R5.
 *   c4-light   R6 and R8 (lamp on, Grandpa and phone not found): both Peanut's; Kit → R6.
 *   c4-plan    R7 (found, plan unknown; its WHO is Kit, Peanut being in the bedroom), R9 (Peanut
 *              holds the phone), R24 (found, Grandma has not seen him). Kit → R7, Peanut → R9.
 *   c4-phone   R9, R10 (plan known, slot full), R24: Kit → R10, Peanut → R9.
 *   c4-tin     R10, R24 (the phone is Kit's again): Kit → R10, Peanut → R24.
 *   c4-call    R12 (sign read, Wanda not called, Kit holds the phone), R24.
 *   c4-arrive  R13 (Wanda called, Seven not free: the turn c4Arrive), R24.
 *   c4-gate, c4-shadow  R14 (Seven free, gate shut), R24: Kit has no row → R14.
 *   c4-scrum, c4-referee  R16 (referee needed, no whistle: Peanut's), R24: everybody → R16.
 *   c4-marble  R18 (ball wanted, marble not in; Kit has no marble: Peanut's), R24: everybody → R18.
 *   c4-final   R19 (marble in, final not played: Seven's), R24: Kit and Seven → R19, Peanut → R24.
 *   c4-prize   R21 (goal, match not won), R24: likewise.
 *   c4-handover  R22 (Seven holds the capsule), R24 (R26 needs c4GrandmaKnows): Kit, Seven → R22.
 *   c4-grandma C4_PLAN, Peanut in the kitchen with the marble: R10, R24.
 *   c4-jobs    C4_KNOWS: R26 only (R24, R25 closed by c4GrandmaSaw/Knows; nobody holds the capsule
 *              row: Peanut has it, and R30 needs the jobs done).
 *   c4-bald    the jobs done, Peanut holds the capsule, not under the leaf: R30 only.
 *   c4-drop    under the leaf (c4UnderLeaf): R31 only.
 *   c4-present c4Grown: R32 only (R30/R31 need the capsule with Peanut).
 *   c4-end     everything met: no open row; every member → 'ALL'.
 */
const HINT_ROWS = {
  'c4-seam': { at: 'CH3_DONE', none: true },
  'c4-parcel': { at: 'C4', open: ['R1'], K: 'R1' },
  'c4-lost': { at: 'C4_LOST', open: ['R3', 'R5'], K: 'R3' },
  'c4-dark': { at: 'C4_FREE', open: ['R5'], K: 'R5', P: 'R5' },
  'c4-light': { at: 'C4_LIGHT', open: ['R6', 'R8'], K: 'R6', P: 'R6' },
  'c4-plan': { at: 'C4_FOUND', open: ['R7', 'R9', 'R24'], K: 'R7', P: 'R9', live: { K: 'R10' } },
  'c4-phone': { at: 'C4_PLAN', open: ['R9', 'R10', 'R24'], K: 'R10', P: 'R9' },
  'c4-tin': { at: 'C4_PLAN', open: ['R10', 'R24'], K: 'R10', P: 'R24' },
  'c4-call': { at: 'C4_SIGN', open: ['R12', 'R24'], K: 'R12', P: 'R24' },
  'c4-arrive': { at: 'C4_SIGN', open: ['R13', 'R24'], K: 'R13', P: 'R24' },
  'c4-gate': { at: 'C4_SEVEN', open: ['R14', 'R24'], K: 'R14', P: 'R24', S: 'R14' },
  'c4-shadow': { at: 'C4_SEVEN', open: ['R14', 'R24'], K: 'R14', P: 'R24', S: 'R14' },
  'c4-scrum': { at: 'C4_REF', open: ['R16', 'R24'], K: 'R16', P: 'R16', S: 'R16' },
  'c4-referee': { at: 'C4_REF', open: ['R16', 'R24'], K: 'R16', P: 'R16', S: 'R16' },
  'c4-marble': { at: 'C4_WHISTLE', open: ['R18', 'R24'], K: 'R18', P: 'R18', S: 'R18' },
  'c4-final': { at: 'C4_MARBLE', open: ['R19', 'R24'], K: 'R19', P: 'R24', S: 'R19' },
  'c4-prize': { at: 'C4_GOAL', open: ['R21', 'R24'], K: 'R21', P: 'R24', S: 'R21' },
  'c4-handover': { at: 'C4_WON', open: ['R22', 'R24'], K: 'R22', P: 'R24', S: 'R22' },
  'c4-grandma': { at: 'C4_PLAN', open: ['R10', 'R24'], K: 'R10', P: 'R24' },
  'c4-jobs': { at: 'C4_KNOWS', open: ['R26'], K: 'R26', P: 'R26', S: 'R26', live: { P: 'R28', S: 'R29' } },
  'c4-bald': { at: 'C4_JOBS', open: ['R30'], K: 'R30', P: 'R30', S: 'R30' },
  'c4-drop': { at: 'C4_JOBS', open: ['R31'], K: 'R31', P: 'R31', S: 'R31' },
  'c4-present': { at: 'C4_GROWN', open: ['R32'], K: 'R32', P: 'R32', S: 'R32' },
  'c4-end': { at: 'C4_END', open: [], K: 'ALL', P: 'ALL', S: 'ALL' },
};

/** Hand-built states between the dev scenes (main order and the allowed
 *  orders of §4.1), each a dev scene (`from`) with `flags` and `put` as
 *  window.__t.scene takes them, evaluated without entering a room: the row
 *  per member and the open rows, as in HINT_ROWS. They cover the rows no dev
 *  scene names (R2, R4, R8, R11, R15, R17, R20, R23, R25, R27–R29, R33) and
 *  orders the main order never plays; the live steps are HINTS_LIVE's. */
const HINTS_STEPS = [
  { id: 'step 1: S2 played, the turn c4Jump', from: 'c4-parcel', flags: [{ c4ParcelOpen: true }], at: 'C4', open: ['R2'], K: 'R2' },
  {
    id: 'step 2: Peanut free, not yet under the bed', from: 'c4-dark', flags: [{ 'once:c4Under': false }], put: { peanut: { room: 'bedroom', pos: { x: 330, y: 436 } } },
    at: 'C4_FREE', open: ['R4', 'R5'], K: 'R5', P: 'R4',
  },
  { id: 'step 5 in the dark: Peanut has the phone', from: 'c4-dark', flags: [{ c4PhoneFound: true }], put: { peanut: { items: ['phone'] } }, at: 'C4_FREE', open: ['R5', 'R9'], K: 'R5', P: 'R9' },
  { id: 'step 4: Grandpa found, still under the bed', from: 'c4-plan', put: { peanut: { room: 'underbed', entry: 'front' } }, at: 'C4_FOUND', open: ['R7', 'R9', 'R24'], K: 'R7', P: 'R7' },
  {
    id: 'step 5 after 4: the plan known, the phone still under the bed', from: 'c4-phone', flags: [{ c4PhoneFound: false }], put: { peanut: { items: [] } },
    at: 'C4_PLAN', open: ['R8', 'R10', 'R24'], K: 'R10', P: 'R8',
  },
  { id: 'step 6: the tin empty (S10), the sign not read', from: 'c4-tin', flags: [{ c4SlotEmpty: true }], at: 'C4_PLAN', open: ['R11', 'R24'], K: 'R11', P: 'R24' },
  { id: 'step 9: the gate open (S15)', from: 'c4-gate', flags: ['C4_GATE'], at: 'C4_GATE', open: ['R15', 'R24'], K: 'R15', P: 'R24', S: 'R15' },
  { id: 'step 10: the whistle (S18), the ball not asked for', from: 'c4-scrum', flags: [{ c4Whistle: true }], at: 'C4_REF', open: ['R17', 'R24'], K: 'R17', P: 'R24', S: 'R17' },
  {
    id: 'step 11 by Kit: Kit holds the marble', from: 'c4-marble', put: { player: { items: ['phone', 'peanuts', 'marble'] }, peanut: { items: [] } },
    at: 'C4_WHISTLE', open: ['R18', 'R24'], K: 'R18', P: 'R24', S: 'R18',
  },
  { id: 'step 12: the final played (S22), no goal yet', from: 'c4-final', flags: [{ c4FinalPlayed: true }], at: 'C4_MARBLE', open: ['R20', 'R24'], K: 'R20', P: 'R24', S: 'R20' },
  {
    id: 'step 13: Kit holds the capsule', from: 'c4-handover', put: { player: { items: ['phone', 'peanuts', 'xxl'] }, numberseven: { items: [] } },
    at: 'C4_WON', open: ['R23', 'R24'], K: 'R23', P: 'R24', S: 'R23',
  },
  {
    id: 'step 13 done before 14: the capsule with Grandpa', from: 'c4-handover', put: { peanut: { items: ['xxl'] }, numberseven: { items: [] } },
    at: 'C4_WON', open: ['R24'], K: 'R24', P: 'R24', S: 'R24',
  },
  { id: 'step 14: Grandma sees Grandpa (S29), the turn c4Reunion', from: 'c4-grandma', flags: [{ c4CodeOn: true, c4GrandmaSaw: true }], at: 'C4_PLAN', open: ['R10', 'R25'], K: 'R10', P: 'R25' },
  { id: 'step 14 before 5–13: Grandma knows', from: 'c4-grandma', flags: [{ c4CodeOn: true, c4GrandmaSaw: true, c4GrandmaKnows: true }], at: 'C4_PLAN', open: ['R10'], K: 'R10', P: 'R10' },
  { id: 'step 15: the jobs given (S31)', from: 'c4-jobs', flags: [{ c4Jobs: true }], at: 'C4_KNOWS', open: ['R27', 'R28', 'R29'], K: 'R27', P: 'R28', S: 'R29' },
  { id: 'step 15: two jobs done', from: 'c4-jobs', flags: [{ c4Jobs: true, c4Table: true, c4Chair: true }], at: 'C4_KNOWS', open: ['R29'], K: 'R29', P: 'R29', S: 'R29' },
  { id: 'step 16: the present given (F2a)', from: 'c4-present', flags: [{ c4Present: true }], at: 'C4_GROWN', open: ['R32'], K: 'R32', P: 'R32', S: 'R32' },
  { id: 'step 16: the book shown (F2b), the turn c4Hook', from: 'c4-present', flags: [{ c4Present: true, c4BookShown: true }], at: 'C4_GROWN', open: ['R33'], K: 'R33', P: 'R33', S: 'R33' },
];

/** Two arrays (or objects) with the same content. */
const hintsSame = (a, b) => {
  const canon = (x) => (Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k])])) : x);
  return JSON.stringify(canon(a)) === JSON.stringify(canon(b));
};
/** Who says a line, by the actor that holds it: Kit's eye and the floorboards
 *  are Kit's voice, Grandpa has three. Chapter 2's `seven` actor is not
 *  Seven's: it stands at AWAY in chapter 4 (§2.0), so a hint line of it
 *  shows as `seven-ch2` and matches nothing. */
const HINTS_GROUP = {
  player: 'kit', kitvoice: 'kit', grandpavoice: 'grandpa', tinygrandpa: 'grandpa', grandpa: 'grandpa', wanda: 'wanda',
  peanut: 'peanut', peanutonkit: 'peanut', numberseven: 'seven', seven: 'seven-ch2', cuckoo: 'cuckoo',
};
const HINTS_GROUP_OF = { player: 'kit', peanut: 'peanut', numberseven: 'seven' };
/** The lines of a record as `group: text`. */
const hintsSaid = (lines) => lines.filter((l) => l.text !== '▼').map((l) => `${HINTS_GROUP[l.who] ?? l.who ?? '?'}: ${l.text}`);
const hintsShow = (xs) => (xs.length ? xs.map((x) => `"${x}"`).join(' | ') : '(none)');
/** Who acts in row `rowId` (a member id), the party as `{ chars: { id: { room, inventory } } }`. */
function hintsWho(rowId, ps, active) {
  const w = HINTS_SPEC[rowId].who;
  if (w === 'A') return active;
  if (w === 'R7') return ps.chars.peanut?.room === 'underbed' ? 'peanut' : 'player';
  if (w === 'R18') return ps.chars.player?.inventory.includes('marble') ? 'player' : 'peanut';
  return HINTS_ID[w];
}
/** The "next" toast naming `who`, for `active` (§1.6.9). */
const hintsNextToast = (who, active, ps) => (who === active ? HINTS_NEXT_YOU : (HINTS_NEXT[who]?.[ps.chars[who]?.room] ?? `(no toast for ${who} in ${ps.chars[who]?.room})`));
/** Every easy line of §4.3 (an easy toast is one of them). */
const HINTS_EASY = [...new Set(Object.values(HINTS_SPEC).map((r) => r.easy).filter(Boolean))];
/** Every hint text (helper, thoughts, variants, easy lines, switch lines): a line of these nobody expects is a wrong hint. */
const HINTS_TEXTS = new Set([
  ...Object.values(HINTS_SPEC).flatMap((r) => [r.helper, r.K, r.P, r.S, r.kit, r.grandpa, r.easy].filter(Boolean)),
  ...Object.values(HINTS_SWITCH).flatMap((x) => Object.values(x)),
]);
/**
 * What the active member's own hint for `rowId` must be (§1.6.9, §4.3): its
 * thought if it is the WHO; else — Kit first thinking the helper line, on the
 * portrait click only — its switch line, and the "next" toast; then, in easy
 * mode, the easy line (Kit's line; a toast while an animal is active, R5).
 * { who, lines (`group: text`, in order), toasts (in order), key }.
 */
function hintsExpect(rowId, active, ps, { portrait = true, easy = false } = {}) {
  const sp = HINTS_SPEC[rowId];
  const who = hintsWho(rowId, ps, active);
  const me = HINTS_GROUP_OF[active];
  const lines = [], toasts = [];
  let key = null;
  if (who === active) lines.push(`${me}: ${sp[HINTS_LETTER[active]]}`);
  else {
    if (portrait && active === 'player') lines.push(`kit: ${sp.kit ?? sp.helper}`);
    lines.push(`${me}: ${HINTS_SWITCH[active][who]}`);
    key = /Press (\d)\./.exec(HINTS_SWITCH[active][who])[1];
    toasts.push(hintsNextToast(who, active, ps));
  }
  if (easy && sp.easy) (active === 'player' ? lines.push(`kit: ${sp.easy}`) : toasts.push(sp.easy));
  return { who, lines, toasts, key };
}
/** The row a pair expects when played through the UI (HINT_ROWS `live`, else the scene's own). */
const hintsLive = (scene, L) => HINT_ROWS[scene].live?.[L] ?? HINT_ROWS[scene][L];
/** `want` in this order within `said`, and no other hint text in it: every
 *  line of `said` not matched by `want` (a repeat of a wanted line too) that
 *  is a hint text is an extra. */
function hintsHeard(said, want) {
  const used = new Set();
  let i = 0;
  said.forEach((x, k) => {
    if (i < want.length && x === want[i]) {
      used.add(k);
      i++;
    }
  });
  const extra = said.filter((x, k) => !used.has(k) && HINTS_TEXTS.has(x.slice(x.indexOf(': ') + 2)));
  return { good: i === want.length && extra.length === 0, extra };
}

/**
 * Check one pair's result (window.__t.hintsPair, or a live step's click):
 * the switch's "next" toast, the row, the portrait click's lines and toasts,
 * the key. `row`: the row expected (else HINT_ROWS's for the scene);
 * `label`: what the checks are called (else the scene and the member).
 */
function hintsCheckPair(tab, r, { easy = false, row = null, label: name = null } = {}) {
  const L = HINTS_LETTER[r.member];
  const live = row ?? hintsLive(r.scene, L);
  const label = name ?? `${r.scene} as ${r.member}${r.switched ? ` (switched in by ${r.switched.by}${r.switched.cross ? ' into another room' : ''})` : ''}${easy ? ', easy mode' : ''}`;
  if (r.switched) {
    const next = r.switched.toasts.filter((x) => x.startsWith('Next: '));
    if (r.switched.cross) {
      const want = hintsNextToast(hintsWho(live, r.party, r.member), r.member, r.party);
      tab.ok(`${label}: the switch into the ${r.party.room} shows the "next" toast "${want}" (§1.6.9)`, hintsSame(next, [want]), `got ${hintsShow(next)}`);
    } else tab.ok(`${label}: a switch within the room shows no "next" toast`, next.length === 0, `got ${hintsShow(next)}`);
  }
  tab.ok(`${label}: the chosen row is ${live} (HINT_ROWS)`, r.row.id === live, `got ${r.row.id} (who ${r.row.who}; open ${r.row.open.join(', ') || '–'})`);
  const exp = hintsExpect(live, r.member, r.party, { easy });
  const said = hintsSaid(r.lines);
  const h = hintsHeard(said, exp.lines);
  const what = exp.who === r.member ? 'its thought' : `${r.member === 'player' ? 'the helper line, then ' : ''}the switch line naming ${exp.who}`;
  const easyNote = !easy ? '' : !HINTS_SPEC[live].easy ? ' (the row has no easy line)' : r.member === 'player' ? ', then the easy line' : ' (the easy line a toast)';
  tab.ok(`${label}: the portrait click (E2) gives ${what}${easyNote}: ${hintsShow(exp.lines)}`, r.took && h.good, `took ${r.took}; heard ${hintsShow(said)}`);
  tab.ok(`${label}: and the toasts ${hintsShow(exp.toasts)}`, hintsSame(r.toasts, exp.toasts), `got ${hintsShow(r.toasts)} (every toast: ${hintsShow(r.allToasts)})`);
  if (exp.key) {
    const inStrip = r.strip.find((m) => m.id === exp.who)?.key ?? null;
    if (r.pressed === undefined) tab.ok(`${label}: the switch line's key ${exp.key} is ${exp.who}'s in the strip`, inStrip === exp.key, `strip key ${inStrip}`);
    else {
      tab.ok(
        `${label}: the switch line's key ${exp.key} is ${exp.who}'s in the strip, and pressing it makes ${exp.who} active`,
        inStrip === exp.key && r.pressed?.key === exp.key && r.pressed?.active === exp.who,
        `strip key ${inStrip}; pressed ${JSON.stringify(r.pressed ?? null)}`
      );
    }
  }
  return exp;
}
/** Check a talk's result (window.__t.hintsTalk): `want` lines heard in order (no other hint text), exactly `toasts`. */
function hintsCheckTalk(tab, label, r, want, toasts = []) {
  const said = hintsSaid(r.lines);
  const h = hintsHeard(said, want);
  tab.ok(`${label}: ${hintsShow(want)}`, h.good, `heard ${hintsShow(said)}${h.extra.length ? `; not wanted: ${hintsShow(h.extra)}` : ''}`);
  tab.ok(`${label}: the toasts ${hintsShow(toasts)}`, hintsSame(r.toasts, toasts), `got ${hintsShow(r.toasts)}`);
}
/** As hintsCheckTalk, but a WARN instead of a FAIL (a case the spec leaves open; the label says why). */
function hintsWarnTalk(tab, label, r, want, toasts = []) {
  const said = hintsSaid(r.lines);
  const h = hintsHeard(said, want);
  if (!h.good || !hintsSame(r.toasts, toasts)) tab.warn(`${label}: ${hintsShow(want)}, toasts ${hintsShow(toasts)}`, `heard ${hintsShow(said)}; toasts ${hintsShow(r.toasts)}`);
  else console.log(`  (${tab.name}: as wanted — ${label})`);
}

// ---- the live steps (§9.10.8 "the same check at each step of the playthrough") ----
// HINTS_LIVE: the main order of §4.1 in six pieces, each a list of segments;
// a segment is one page call (window.__t.hintsDo), so a turn a scene hands
// over is still open when the segment's next action comes. Actions: jump
// (def), act (verb, item?, target, go?: the room it leads to, unless?: skipped
// while the active member holds that item), click (target, no verb), give
// (item, to), phone, pick (text), switch (id, by), until (flag), goto (room),
// still, toastfree (until no toast can be queued: before a scene that hands
// over a turn whose portrait click shows a toast, so the click need not wait
// for one while the turn runs out), check (name; K, P, S: the row of each
// member as the active one;
// open: every open row; portrait: click the active member's own portrait —
// 'turn' with `turn` and `until`: the click is that turn's, and its rest
// plays until the flag). The click sequences are the play region's
// (build-reports.md "Tested play sequence"), the expectations §4.3's.
const hv = (verb, target, more = {}) => ({ do: 'act', verb, target, ...more });
const hck = (name, K, P, S, open, more = {}) => ({ do: 'check', name, ...(K ? { K } : {}), ...(P ? { P } : {}), ...(S ? { S } : {}), open, ...more });
const HINTS_D9 = ['Toot toot! (No.)', 'Toot! (Yes.)', 'Toot toot! (No.)', 'Toot! (Yes.)', 'Toot! (Yes.)'].map((text) => ({ do: 'pick', text }));
const HINTS_LIVE = {
  // Steps 1–5 (S2 … S9b), from the parcel.
  a: {
    start: 'c4-parcel',
    segments: [
      [{ do: 'jump', def: { id: 'hints-live-a', from: 'c4-parcel', flags: ['C4_FRESH', 'C4'] } }, hck('the start (c4-parcel)', 'R1', null, null, ['R1'])],
      [hv('open', 'parcel'), hck('S2 played (the turn c4Jump)', 'R2', null, null, ['R2']), hv('lookat', 'parcel'), { do: 'until', flag: 'c4GrandpaLost' }, hck('S3: Grandpa lost', 'R3', null, null, ['R3', 'R5'])],
      [
        hv('use', 'bed', { item: 'peanut' }), { do: 'pick', text: 'Peanut, go UNDER the bed! Please?' }, { do: 'switch', id: 'peanut', by: 'portrait' },
        hck('S4: Peanut free, switched in (step 2)', 'R5', 'R4', null, ['R4', 'R5'], { portrait: true }),
      ],
      [hv('use', 'underbed', { go: 'underbed' }), { do: 'switch', id: 'player', by: 'key' }, hck('S5: dark under the bed, Kit switched in (step 3)', 'R5', 'R5', null, ['R5'], { portrait: true })],
      [hv('pickup', 'lamp'), hv('use', 'bed', { item: 'lamp' }), hck('S6: the lamp on', 'R6', 'R6', null, ['R6', 'R8'], { portrait: true })],
      [
        { do: 'switch', id: 'peanut', by: 'portrait' }, hv('use', 'bob'), { do: 'pick', text: 'Toot! (BEHIND the teddy!)' },
        hck('S7: Grandpa found, still under the bed (step 4)', 'R7', 'R7', null, ['R7', 'R8', 'R24'], { portrait: true }),
      ],
      [hv('use', 'out', { go: 'bedroom' }), { do: 'until', flag: 'c4PlanKnown' }, hck('S8: the plan known, the phone still under the bed', 'R10', 'R8', null, ['R8', 'R10', 'R24'], { portrait: true })],
      [
        hv('use', 'underbed', { go: 'underbed' }), hv('pickup', 'phone4'), hv('pickup', 'phone4', { unless: 'phone' }),
        hck('S9: Peanut has the phone (step 5)', 'R10', 'R9', null, ['R9', 'R10', 'R24'], { portrait: true }),
      ],
      [hv('use', 'out', { go: 'bedroom' }), { do: 'give', item: 'phone', to: 'player' }, hck('S9b: the phone back with Kit', 'R10', 'R24', null, ['R10', 'R24'], { portrait: true })],
    ],
  },
  // Steps 6–8 (S10 … S15), from the attic.
  b: {
    start: 'c4-tin',
    segments: [
      [{ do: 'jump', def: { id: 'hints-live-b', from: 'c4-tin', flags: ['C4_FRESH', 'C4_PLAN'] } }, hck('the start (c4-tin)', 'R10', 'R24', null, ['R10', 'R24'])],
      [hv('lookat', 'tray'), hck('S10: the tin empty (step 6)', 'R11', 'R24', null, ['R11', 'R24'], { portrait: true })],
      [hv('lookat', 'micesign'), hck('S11: the sign read', 'R12', 'R24', null, ['R12', 'R24'], { portrait: true })],
      [
        { do: 'phone' }, { do: 'pick', text: 'Wanda' }, { do: 'pick', text: 'Wanda, I need a mouse!' },
        hck('S12: Wanda is coming (the turn c4Arrive, step 7)', 'R13', 'R24', null, ['R13', 'R24'], { portrait: 'turn', turn: 'c4Arrive', until: 'c4SevenFree' }),
      ],
      [hck('S13: Seven joins', 'R14', 'R24', 'R14', ['R14', 'R24'], { portrait: true })],
      [
        { do: 'switch', id: 'numberseven', by: 'key' }, hv('lookat', 'micesign'), hv('use', 'mousetown', { go: 'mousetown' }),
        hck('Seven in Mouse Town (step 8)', 'R14', 'R24', 'R14', ['R14', 'R24'], { portrait: true }),
      ],
      [hv('talkto', 'guard'), { do: 'pick', text: 'Squeak squeak squeak.' }, { do: 'pick', text: "Squeak! (I'm Number Seven.)" }, hck('S15: the gate open', 'R15', 'R24', 'R15', ['R15', 'R24'], { portrait: true })],
    ],
  },
  // Steps 9–11 (S16 … S21), from the open gate.
  c: {
    start: 'c4-gate',
    segments: [
      [{ do: 'jump', def: { id: 'hints-live-c', from: 'c4-gate', flags: ['C4_FRESH', 'C4_GATE'] } }, hck('the start (c4-gate, the gate open)', 'R15', 'R24', 'R15', ['R15', 'R24'])],
      [hv('talkto', 'coach'), hck('S16: no referee (step 9)', 'R16', 'R16', 'R16', ['R16', 'R24'], { portrait: true })],
      [{ do: 'switch', id: 'peanut', by: 'portrait' }, hv('talkto', 'mousehole'), hck('S18: the referee', 'R17', 'R24', 'R17', ['R17', 'R24'], { portrait: true })],
      [
        { do: 'switch', id: 'numberseven', by: 'key' }, { do: 'toastfree' }, hv('talkto', 'coach'), { do: 'pick', text: 'Squeak. (No. I want your purple ball.)' },
        hck('S19: the ball wanted (the turn c4Ball, step 10)', 'R18', 'R18', 'R18', ['R18', 'R24'], { portrait: 'turn', turn: 'c4Ball', until: 'once:c4BallTold' }),
      ],
      [{ do: 'switch', id: 'peanut', by: 'portrait' }, hv('use', 'underbed', { go: 'underbed' }), hck('Peanut under the bed with the marble (step 11)', 'R18', 'R18', 'R18', ['R18', 'R24'], { portrait: true })],
      [hv('use', 'hole', { item: 'marble' }), hck('S21: the marble in', 'R19', 'R24', 'R19', ['R19', 'R24'], { portrait: true })],
    ],
  },
  // Steps 12–13 (S22 … S26), from the final.
  d: {
    start: 'c4-final',
    segments: [
      [{ do: 'jump', def: { id: 'hints-live-d', from: 'c4-final', flags: ['C4_FRESH', 'C4_MARBLE'] } }, hck('the start (c4-final)', 'R19', 'R24', 'R19', ['R19', 'R24'])],
      [
        hv('talkto', 'coach'), hck('S22: the final played, D6 (step 12)', 'R20', 'R24', 'R20', ['R20', 'R24']), { do: 'pick', text: 'Squeak! (I kick RIGHT!)' },
        hck('S23: the goal, D7', 'R21', 'R24', 'R21', ['R21', 'R24']), { do: 'pick', text: 'Squeak! (The purple sausage, please.)' },
        hck('S24: Seven holds the capsule', 'R22', 'R24', 'R22', ['R22', 'R24'], { portrait: true }),
      ],
      [hv('use', 'tunnel', { go: 'bedroom' }), { do: 'give', item: 'xxl', to: 'player' }, hck('Kit holds the capsule (step 13)', 'R23', 'R24', 'R23', ['R23', 'R24'], { portrait: true })],
      [
        { do: 'switch', id: 'peanut', by: 'key' }, hv('use', 'out', { go: 'bedroom' }), { do: 'switch', id: 'player', by: 'portrait' }, { do: 'give', item: 'xxl', to: 'peanut' },
        hck('S26: the capsule with Grandpa', 'R24', 'R24', 'R24', ['R24'], { portrait: true }),
      ],
    ],
  },
  // Steps 14–15 (S27 … J4), from the capsule with Grandpa.
  e: {
    start: 'c4-handover',
    segments: [
      [
        { do: 'jump', def: { id: 'hints-live-e', from: 'c4-handover', flags: ['C4_FRESH', 'C4_WON'], active: 'peanut', put: { peanut: { items: ['xxl'] }, numberseven: { items: [] } } } },
        hck('the start (the capsule with Grandpa)', 'R24', 'R24', 'R24', ['R24']),
      ],
      [
        hv('use', 'door', { go: 'kitchen' }), hv('talkto', 'grandma'), { do: 'pick', text: 'Toot! (Grandma! Grandpa is here!)' }, ...HINTS_D9,
        hck('S29: Grandma sees Grandpa (the turn c4Reunion, step 14)', 'R25', 'R25', 'R25', ['R25'], { portrait: 'turn', turn: 'c4Reunion', until: 'c4GrandmaKnows' }),
      ],
      [hck('S30: Grandma knows (the turn c4JobsCall)', 'R26', 'R26', 'R26', ['R26'], { portrait: 'turn', turn: 'c4JobsCall', until: 'c4Jobs' })],
      [hck('S31: the jobs given (step 15)', 'R27', 'R28', 'R29', ['R27', 'R28', 'R29'], { portrait: true })],
      [hv('use', 'gchair'), hck('J2: the chair', 'R27', 'R27', 'R29', ['R27', 'R29'], { portrait: true })],
      [{ do: 'switch', id: 'player', by: 'portrait' }, { do: 'goto', room: 'kitchen' }, hv('pickup', 'plates4'), hck('J1: the table', 'R29', 'R29', 'R29', ['R29'], { portrait: true })],
      [{ do: 'switch', id: 'numberseven', by: 'key' }, { do: 'goto', room: 'kitchen' }, hv('pickup', 'partybox'), { do: 'still' }, hck('J3 and J4: every job done', 'R30', 'R30', 'R30', ['R30'], { portrait: true })],
    ],
  },
  // Step 16 (UL … F3), from big bald.
  f: {
    start: 'c4-bald',
    segments: [
      [{ do: 'jump', def: { id: 'hints-live-f', from: 'c4-bald', flags: ['C4_FRESH', 'C4_JOBS'] } }, hck('the start (c4-bald, S32 played)', 'R30', 'R30', 'R30', ['R30'])],
      [{ do: 'switch', id: 'peanut', by: 'portrait' }, { do: 'click', target: 'dropshine' }, hck('UL: Peanut under the leaf (step 16)', 'R31', 'R31', 'R31', ['R31'], { portrait: true })],
      [
        { do: 'switch', id: 'numberseven', by: 'key' }, hv('use', 'pipe4'),
        hck('F1: Grandpa big (the turn c4PresentCall)', 'R32', 'R32', 'R32', ['R32'], { portrait: 'turn', turn: 'c4PresentCall', until: 'c4Present' }),
      ],
      [hck('F2a: the present (the turn c4Book)', 'R32', 'R32', 'R32', ['R32'], { portrait: 'turn', turn: 'c4Book', until: 'c4BookShown' })],
      [hck('F2b: the book (the turn c4Hook)', 'R33', 'R33', 'R33', ['R33'], { portrait: 'turn', turn: 'c4Hook', until: 'chapter4Done' })],
      [hck('F3: the end', 'ALL', 'ALL', 'ALL', [], { portrait: true })],
    ],
  },
};
/** Check one live check record (window.__t.hintsDo) against its action `want`. */
function hintsCheckLive(tab, rec, want) {
  const L = rec.name;
  const wantRows = Object.fromEntries(['K', 'P', 'S'].filter((x) => want[x]).map((x) => [HINTS_ID[x], want[x]]));
  const got = Object.fromEntries(Object.entries(rec.rows).map(([m, x]) => [m, x.id]));
  const fmt = (o) => Object.entries(o).map(([m, x]) => `${HINTS_LETTER[m] ?? m} ${x}`).join(', ');
  tab.ok(`${L}: the row of each member as the active one is ${fmt(wantRows)} (§4.3)`, hintsSame(got, wantRows), `the game: ${fmt(got)} (in the ${rec.room}, ${rec.active} active)`);
  tab.ok(`${L}: the open rows are exactly ${want.open.join(', ') || 'none'}`, hintsSame(rec.open, want.open), `the game: ${rec.open.join(', ') || 'none'}`);
  const whoBad = Object.entries(rec.rows).filter(([m, x]) => HINTS_SPEC[x.id] && x.who !== hintsWho(x.id, rec.party, m));
  tab.ok(`${L}: each row's WHO as §4.3 names it`, whoBad.length === 0, whoBad.map(([m, x]) => `${m}: ${x.id} who ${x.who}`).join(' | '));
  if (!rec.click) return;
  if (want.turn && rec.turnOpen === false) tab.warn(`${L}: the turn ${want.turn} was over before the portrait click (its rest came without it)`);
  hintsCheckPair(tab, { ...rec.click, member: rec.active, scene: null }, { row: wantRows[rec.active], label: `${L}, the portrait click as ${rec.active}${want.turn ? ` (the turn ${want.turn}'s click)` : ''}` });
}
/** A job that plays HINTS_LIVE[key] segment by segment and checks each step. */
function hintsLiveJob(key) {
  const piece = HINTS_LIVE[key];
  return {
    name: `hints-steps-${key}`,
    run: async (tab) => {
      await tab.start(piece.start);
      const took = [];
      for (const [i, seg] of piece.segments.entries()) {
        const w0 = Date.now(), g0 = await tab.clock();
        const r = await tab.inPage(({ actions, watch }) => window.__t.hintsDo(actions, { watch }), { actions: seg, watch: HINTS_EASY });
        took.push(`${i + 1}: ${Math.round((Date.now() - w0) / 1000)} s (game ${Math.round(((await tab.clock()) - g0) / 1000)} s)`);
        for (const rec of r.checks) hintsCheckLive(tab, rec, seg.find((a) => a.do === 'check' && a.name === rec.name));
        if (r.error) throw new Error(r.error);
      }
      console.log(`  (${tab.name}: the segments took ${took.join(', ')})`);
    },
  };
}

/** Every pair (dev scene, member) of HINT_ROWS with a portrait strip (a party of two or more), in story order. */
const HINTS_PAIRS = Object.entries(HINT_ROWS)
  .filter(([, v]) => !v.none && (v.P || v.S))
  .flatMap(([scene, v]) => ['K', 'P', 'S'].filter((L) => v[L]).map((L) => [scene, HINTS_ID[L]]));
/** A job that plays the pairs of the scenes from `first` to `last` (portrait and key switches alternating). */
function hintsPortraitJob(name, first, last) {
  const ids = Object.keys(HINT_ROWS);
  const scenes = ids.slice(ids.indexOf(first), ids.indexOf(last) + 1);
  return {
    name,
    run: async (tab) => {
      const pairs = HINTS_PAIRS.filter(([scene]) => scenes.includes(scene));
      tab.ok(`the pairs of ${first} … ${last}: ${pairs.length} (every member of every scene)`, pairs.length >= 2 * scenes.length, pairs.map((p) => p.join('/')).join(' '));
      await tab.start(first);
      let n = 0;
      for (const [scene, member] of pairs) {
        const r = await tab.inPage((a) => window.__t.hintsPair(a), { scene, member, by: n % 2 ? 'key' : 'portrait', watch: HINTS_EASY });
        if (r.switched) n++;
        hintsCheckPair(tab, r);
      }
    },
  };
}

PAGE_EXT.push(function hintsLib() {
  const T = window.__t;
  const E = () => window.__engine;
  /** A game state built from a dev scene as Engine.applyDevScene builds it
   *  (its flags, the party exactly), `active` the active member; not entered. */
  T.hintsState = async (sc, active) => {
    const { GameState } = await import('/src/engine/GameState.ts');
    const s = new GameState();
    for (const [k, v] of Object.entries(sc.flags ?? {})) s.setFlag(k, v);
    s.party = sc.party.members.map((m) => m.id);
    for (const m of sc.party.members) s.chars[m.id] = { room: m.room, pos: m.pos ?? null, facing: m.facing ?? 'down', inventory: [...(m.items ?? [])] };
    s.activeChar = active;
    return s;
  };
  /** A scene's rows (an id or a T.scene def), each member as the active one:
   *  { members: { id: { id (the row), who, cuckoo, goal } }, open, party }. */
  T.hintsRows = async (def) => {
    const c4 = await T.c4(), c2 = await import('/src/english/c2.ts');
    const sc = await T.scene(def);
    if (!sc) throw new Error(`no scene ${JSON.stringify(def)}`);
    const out = { members: {}, open: null, party: { chars: {} } };
    for (const m of sc.party.members) {
      out.party.chars[m.id] = { room: m.room, inventory: [...(m.items ?? [])] };
      const s = await T.hintsState(sc, m.id);
      const r = c4.c4Row(s);
      const g = c2.goalLines(s, m.room);
      out.members[m.id] = { id: r.id, who: c4.rowWho(s, r), cuckoo: c4.cuckooLine(s), goal: { wanda: g.wanda, row: g.row?.id ?? null } };
      out.open ??= c4.C4_ROWS.filter((x) => x.open(s)).map((x) => x.id);
    }
    return out;
  };
  /** The game's rows, switch lines and "next" toasts (c4.ts), as data; each
   *  row's WHO read in two states: Peanut in the bedroom and Kit without the
   *  marble; Peanut under the bed and Kit with it. */
  T.hintsTable = async () => {
    const c4 = await T.c4();
    const { GameState } = await import('/src/engine/GameState.ts');
    const st = (peanutRoom, kitItems) => {
      const s = new GameState();
      s.party = ['player', 'peanut', 'numberseven'];
      s.chars.player = { room: 'bedroom', pos: null, facing: 'down', inventory: kitItems };
      s.chars.peanut = { room: peanutRoom, pos: null, facing: 'down', inventory: [] };
      s.chars.numberseven = { room: 'bedroom', pos: null, facing: 'down', inventory: [] };
      s.activeChar = 'player';
      return s;
    };
    const a = st('bedroom', []), b = st('underbed', ['marble']);
    const row = (r) => ({ id: r.id, helper: r.helper, thought: { ...r.thought }, easy: r.easy ?? null, kit: r.kit ?? null, grandpa: r.grandpa ?? null, who: [r.who(a), r.who(b)] });
    return { rows: c4.C4_ROWS.map(row), all: row(c4.C4_ALL_DONE), switchLines: c4.SWITCH_LINES, next: c4.NEXT_TOASTS, you: c4.NEXT_YOU };
  };
  /** The longest gap between two toasts of c4Toast's queue, with a margin:
   *  the game frees the slot readingTime(1800) + 400 ms after a toast
   *  (c4.ts showToast), its c4Hello ambient drains the queue every 200 ms,
   *  and 600 ms more for a slow frame. */
  const toastGap = () => E().readingTime(1800) + 400 + 200 + 600;
  /** Until no toast can be waiting in c4Toast's queue: no toast has come for
   *  `ms` of game time (default toastGap), so a queued one would have shown. */
  T.hintsToastFree = async (ms = toastGap()) => {
    // Game time only: T.until's wall-clock limit (6 × ms + 30 s) ran out on
    // a machine at load 56, where the game clock crawled (seen: S5 of
    // hints-steps-a). A toast that keeps coming still fails after 30 s of
    // game time; a game that stops, after 10 minutes.
    const free = () => {
      const l = (window.__toasts ?? []).slice(-1)[0];
      return !l || window.__clock() - l.t >= ms;
    };
    const t0 = T.now(), w0 = performance.now();
    while (!free()) {
      if (T.now() - t0 > ms + 30000 || performance.now() - w0 > 600000) throw new Error('a toast never had its time');
      await new Promise((r) => requestAnimationFrame(r));
    }
  };
  /** Easy mode on or off through the options menu (the gear, the switch, the gear). */
  T.hintsEasy = async (on) => {
    const e = E();
    if (e.easyMode === on) return;
    await T.must(() => T.settled() && !T.fading() && !e.menuOpen, 'no moment for the options menu', { ms: 60000, skip: true });
    await T.menu(true);
    const tg = e.uiScene.difficultyToggle;
    if (!tg?.visible) throw new Error('the options menu has no easy-mode switch');
    // The panel's switches take no click in the frames right after it opened
    // (seen: the first tap is lost): a moment, and the tap again until it took.
    await T.wait(300);
    for (let k = 0; k < 4 && E().easyMode !== on; k++) {
      const b = tg.getBounds();
      T.tap(b.centerX, b.centerY);
      await T.until(() => E().easyMode === on, { ms: 1000 });
    }
    if (E().easyMode !== on) throw new Error('the easy-mode switch did not switch');
    await T.menu(false);
  };
  /** The hint's toasts since a mark: "Next: …" and those in `watch`. */
  const hintToasts = (m, watch) => T.toasts(m.toasts).filter((x) => x.text.startsWith('Next: ') || watch.includes(x.text)).map((x) => x.text);
  /** No toast was promised: until one queued behind the toast before mark `m`
   *  would have come up (c4Toast queues while one is on screen), so that a
   *  toast nobody wants is seen too. */
  const outlast = async (m) => {
    const before = T.toasts().slice(0, m.toasts).pop();
    if (before) await T.until(() => window.__clock() - before.t >= toastGap(), { ms: toastGap() + 2000 });
  };
  /** A click on the active member's own portrait (E2): the row, the party and
   *  the strip read in the frame of the click (if the hint will show a toast,
   *  first until no toast waits); the lines said until it is over (a turn's
   *  rest may follow it: not taken), and the hint's toasts, waiting for as
   *  many as the game's state promises (the "next" toast if the active one
   *  does not act; the easy toast). `turn`: whether that turn is still open
   *  in the frame of the click (`turnOpen`). */
  T.hintsClick = async ({ watch = [], turn = null } = {}) => {
    const e = E(), id = e.state.activeChar;
    const p = T.strip().members.find((x) => x.id === id);
    if (!p) throw new Error('no portrait strip');
    const c4 = await T.c4();
    const ready = () => T.settled() && !e.menuOpen && !T.fading();
    await T.must(ready, 'no moment for the portrait click', { ms: 90000, skip: true });
    const promised = () => {
      const r = c4.c4Row(e.state);
      return (c4.rowWho(e.state, r) !== id ? 1 : 0) + (e.easyMode && r.easy && id !== 'player' ? 1 : 0);
    };
    if (promised()) {
      await T.hintsToastFree();
      await T.must(ready, 'no moment for the portrait click', { ms: 90000, skip: true });
    }
    const n = promised();
    const row = c4.c4Row(e.state);
    const out = {
      row: { id: row.id, who: c4.rowWho(e.state, row), open: c4.C4_ROWS.filter((x) => x.open(e.state)).map((x) => x.id) },
      party: T.partyState(),
      strip: T.strip().members.map((x) => ({ id: x.id, key: x.key })),
    };
    if (turn) out.turnOpen = await T.turnOpen(turn);
    const m = T.mark();
    T.tap(p.center.x, p.center.y);
    out.took = await T.until(() => e.busy || T.lines(m.lines).length > 0, { ms: 1500 });
    if (out.took) await T.must(() => T.settled(true), 'the portrait click: what it started never ended', { ms: 120000, skip: true });
    out.lines = T.lines(m.lines).map((l) => ({ text: l.text, who: l.who }));
    if (n) await T.until(() => hintToasts(m, watch).length >= n, { ms: 9000 });
    else await outlast(m);
    out.toasts = hintToasts(m, watch);
    out.allToasts = T.toasts(m.toasts).map((x) => x.text);
    return out;
  };
  /** Press number key `key` and wait until its member is active and its room is in. */
  T.hintsPress = async (key) => {
    const e = E(), me = e.state.activeChar;
    for (let k = 0; k < 4 && e.state.activeChar === me; k++) {
      await T.must(() => T.settled() && !e.menuOpen && !T.fading(), 'no moment to press the key', { ms: 90000, skip: true });
      T.key(key);
      await T.until(() => e.state.activeChar !== me, { ms: 1500 });
    }
    await T.must(() => e.roomScene.roomDef?.id === e.state.currentRoom && !T.fading(), 'the switch by the key never arrived', { ms: 30000 });
    return { key, active: e.state.activeChar, room: e.state.currentRoom };
  };
  /** One pair of HINT_ROWS: jump to `scene` (once no toast waits), switch
   *  `member` in (`by`) if it is not active, the portrait click, and the key
   *  its switch line names. */
  T.hintsPair = async ({ scene, member, by = 'portrait', watch = [], press = true }) => {
    const e = E();
    const out = { scene, member };
    await T.hintsToastFree();
    await T.jump(scene);
    if (e.state.activeChar !== member) {
      const m = T.mark();
      const cross = e.state.chars[member]?.room !== e.state.currentRoom;
      await T.switchTo(member, { by, quiet: 2000 });
      if (cross) await T.until(() => T.toasts(m.toasts).some((x) => x.text.startsWith('Next: ')), { ms: 9000 });
      out.switched = { by, cross, toasts: T.toasts(m.toasts).map((x) => x.text) };
    }
    Object.assign(out, await T.hintsClick({ watch }));
    const sw = out.lines.filter((l) => l.who === member).map((l) => /Press (\d)\.\)?$/.exec(l.text)).find(Boolean);
    if (press && sw) out.pressed = await T.hintsPress(sw[1]);
    return out;
  };
  /** Talk to `target` as the active member (the real UI; or another `verb`,
   *  with `item`), then pick `picks` in its dialog (the last one ends it),
   *  once no toast waits (so that any toast it makes shows at once). The
   *  lines since the talk, and the hint's toasts ("Next: …" or one of
   *  `watch`), waiting for `toasts` of them. */
  T.hintsTalk = async (target, { picks = [], toasts = 0, watch = [], verb = 'talkto', item = null } = {}) => {
    await T.hintsToastFree();
    const m = T.mark();
    await T.act(verb, item, target);
    for (const p of picks) {
      await T.pick(p);
      await T.must(() => T.settled(true) && !T.fading(), `"${p}": what it started never ended`, { ms: 120000, skip: true });
    }
    await T.must(() => T.settled() && !T.fading(), `talk to ${target}: it never ended`, { ms: 120000, skip: true });
    const out = { lines: T.lines(m.lines).map((l) => ({ text: l.text, who: l.who })), active: E().state.activeChar };
    if (toasts) await T.until(() => hintToasts(m, watch).length >= toasts, { ms: 9000 });
    out.toasts = hintToasts(m, watch);
    return out;
  };
  /** A point of free floor at the active member's own feet (in the walk
   *  area, no hotspot, no other member, on screen), the nearest within 20
   *  px: a click there counts as the player's action, and the walk it starts
   *  is over at once (or in a few frames). */
  const feet = () => {
    const e = E(), rs = e.roomScene, c = rs.cameras.main, a = rs.actors.get(e.state.activeChar);
    if (!a) return null;
    let best = null;
    for (let dy = -20; dy <= 20; dy += 2) {
      for (let dx = -20; dx <= 20; dx += 2) {
        const p = { x: a.x + dx, y: a.y + dy }, sx = p.x - c.scrollX, sy = p.y - c.scrollY;
        if (sx < 20 || sx > 940 || sy < 20 || sy > 444 || !T.clearOfUi(sx, sy)) continue;
        if (!rs.walkArea.contains(p) || rs.hotspotAt(p) || rs.partyMemberAt(p)) continue;
        const d = Math.hypot(dx, dy);
        if (!best || d < best.d) best = { x: p.x, y: p.y, sx, sy, d };
      }
    }
    return best;
  };
  /** A note after which c4Idle's clock starts again: a scene's end (busy
   *  over), a click (the action count), the options menu or a dialog closed. */
  const idleReset = (x) => x.k === 'idle' || x.k === 'act' || (x.k === 'menu' && !x.v) || (x.k === 'dialog' && !x.v);
  /** The restarts in `notes`: { t, k, sure } — `sure`: c4Idle's look once a
   *  second cannot have missed it (a click; a scene, dialog or menu of a
   *  second or more). */
  const restarts = (notes) => {
    const out = [], began = {};
    for (const x of notes) {
      if (x.k === 'busy') began.scene = x.t;
      else if ((x.k === 'menu' || x.k === 'dialog') && x.v) began[x.k] = x.t;
      else if (idleReset(x)) {
        const k = x.k === 'idle' ? 'scene' : x.k === 'act' ? 'click' : x.k;
        out.push({ t: x.t, k, sure: k === 'click' || began[k] == null || x.t - began[k] >= 1000 });
      }
    }
    return out;
  };
  /** The idle nudge (c4Idle). Jump to `scene` (without one: stay, the clock
   *  running from the end of what ran last) and leave the game alone but for
   *  the `plan` (each `at` game ms after the jump's end): { do: 'tap' } a
   *  click at the active member's own feet, { do: 'verb', verb } a verb
   *  picked from the grid, { do: 'phone', ms } the phone book open for `ms`
   *  (then "Nobody. Bye!"), { do: 'menu', ms } the options menu open for
   *  `ms`. Then until a line of `hints` (the hint texts) is said (≤ `ms`):
   *  the nudge's first line. Returns when it came — `atMin`/`atMax` after
   *  the idle clock's last restart (the jump, a scene's end, a click, the
   *  menu or a dialog closed; see below), `fromJump`, `fromVerb`, `firstT`
   *  (game ms) —, `early` (the hint lines said before the plan was done),
   *  `did` (the plan as done, game ms), the lines since the jump, the hint's
   *  toasts (waiting for `toasts`), the member's lines in the `again` ms
   *  after the nudge, and the clicks counted. */
  T.hintsIdle = async ({ scene = null, hints = [], plan = [], toasts = 0, watch = [], again = 0, ms = 60000 }) => {
    const e = E(), H = new Set(hints);
    await T.hintsToastFree();
    let m = T.mark();
    let jumpAt = window.__clock(), inAt = jumpAt;
    if (scene) {
      await T.jump(scene, { quiet: 0 });
      inAt = window.__clock();
      // Count from the new visit only: the state before the jump has its own
      // idle clock, and its nudge may be saying its lines when the jump
      // waits for them (seen at load 71: the easy line of the old visit's
      // nudge, skipped by the jump, taken for the new visit's).
      m = T.mark();
    } else jumpAt = inAt = restarts(T.notes()).filter((x) => x.sure).pop()?.t ?? jumpAt;
    const me = e.state.activeChar;
    const out = { me, room: e.state.currentRoom, strip: T.strip().visible, acts0: e.playerActs, did: [], inAt, jumped: !!scene };
    // Waits on the game clock with a wide wall-clock margin: on a busy
    // machine the game runs slower than the stopwatch.
    const hold = (ms, what) => {
      const t1 = window.__clock();
      return T.must(() => window.__clock() - t1 >= ms, what, { ms: ms + 600000 });
    };
    for (const p of plan) {
      await T.must(() => window.__clock() - inAt >= p.at, `the plan's moment ${p.at} ms never came`, { ms: p.at + 600000 });
      const t0 = window.__clock();
      if (p.do === 'tap') {
        const f = feet();
        if (!f) throw new Error(`no free floor at the feet of ${me} in the ${e.state.currentRoom}`);
        const a0 = e.playerActs;
        T.tap(f.sx, f.sy);
        await T.until(() => e.playerActs !== a0, { ms: 1000 });
        out.did.push({ do: 'tap', t: t0, end: t0, acts: e.playerActs - a0, at: [Math.round(f.x), Math.round(f.y)], px: Math.round(f.d) });
      } else if (p.do === 'verb') {
        await T.verb(p.verb);
        out.did.push({ do: 'verb', t: t0, end: window.__clock(), sel: e.selectedVerb });
      } else if (p.do === 'phone') {
        await T.verb('use');
        await T.slot('phone');
        await T.must(() => e.choicesShowing, 'the phone book never opened', { ms: 30000, skip: true });
        const t1 = window.__clock();
        await hold(p.ms, 'the phone book was never held long enough');
        const held = e.choicesShowing;
        await T.pick(p.bye ?? 'Nobody. Bye!');
        await T.must(() => T.settled() && !e.dialogMode, 'the phone book never closed', { ms: 30000, skip: true });
        out.did.push({ do: 'phone', t: t1, end: window.__clock(), held });
      } else if (p.do === 'menu') {
        await T.menu(true);
        const t1 = window.__clock();
        await hold(p.ms, 'the menu was never held long enough');
        const held = e.menuOpen;
        await T.menu(false);
        out.did.push({ do: 'menu', t: t1, end: window.__clock(), held });
      } else throw new Error(`hintsIdle: no plan step "${p.do}"`);
    }
    const planEnd = out.did.length ? out.did[out.did.length - 1].end : inAt;
    const hintLines = () => T.lines(m.lines).filter((l) => H.has(l.text));
    await T.until(() => hintLines().length > 0, { ms });
    const first = hintLines()[0] ?? null;
    out.early = hintLines().filter((l) => l.t < planEnd).map((l) => ({ text: l.text, who: l.who, t: Math.round(l.t - inAt) }));
    if (first) {
      // The idle clock starts in the jump (c4Enter) and again after
      // whatever ran or was clicked since; the nudge's first line comes at
      // once (or after a short glide). c4Idle looks once a second: a click
      // it always sees (the count stays changed), a scene, dialog or menu
      // only if it lasted a second or more — so the nudge comes no sooner
      // than after the last restart it surely saw (`atMax`, from the jump's
      // start) and no later than after the last one there was (`atMin`).
      const start = T.notes(m.notes).filter((x) => x.k === 'busy' && x.t <= first.t).pop();
      const lim = start ? start.t : first.t;
      const rs = restarts(T.notes()).filter((x) => x.t > inAt && x.t < lim);
      const any = rs.length ? rs[rs.length - 1].t : 0;
      const sure = rs.filter((x) => x.sure).pop()?.t ?? 0;
      out.atMin = first.t - Math.max(inAt, any);
      out.atMax = first.t - Math.max(jumpAt, sure);
      out.anchor = rs.length ? rs.slice(-3).map((x) => `${x.k}${x.sure ? '' : '?'}`).join(',') : scene ? 'the jump' : 'what ran last';
      out.fromJump = first.t - inAt;
      out.firstT = first.t;
      const v = out.did.find((d) => d.do === 'verb');
      if (v) out.fromVerb = first.t - v.t;
    }
    await T.must(() => T.settled(), 'the nudge never ended', { ms: 60000, skip: true });
    out.lines = T.lines(m.lines).map((l) => ({ text: l.text, who: l.who }));
    if (toasts) await T.until(() => hintToasts(m, watch).length >= toasts, { ms: 9000 });
    out.toasts = hintToasts(m, watch);
    const n = T.lines().length;
    if (again) await hold(again, 'the time after the nudge never passed');
    out.after = T.lines(n).filter((l) => l.who === me).map((l) => l.text);
    out.acts = e.playerActs - out.acts0;
    return out;
  };

  // ---- the live steps (HINTS_LIVE) ----
  /** The rows now, each party member as the active one (the state's active
   *  member set to each in turn and back, in one go: no frame passes), the
   *  open rows, the party, the room. */
  T.hintsNow = async () => {
    const c4 = await T.c4(), s = E().state, me = s.activeChar;
    const rows = {};
    try {
      for (const id of s.party) {
        s.activeChar = id;
        const r = c4.c4Row(s);
        rows[id] = { id: r.id, who: c4.rowWho(s, r) };
      }
    } finally {
      s.activeChar = me;
    }
    return { rows, open: c4.C4_ROWS.filter((x) => x.open(s)).map((x) => x.id), party: T.partyState(), room: s.currentRoom, active: me };
  };
  /** The way to a room for the active member: { to: { from: [hotspot, the next room] } } (the play region's). */
  const ROUTES = {
    kitchen: { bedroom: ['door', 'kitchen'], attic: ['hatch', 'bedroom'], underbed: ['out', 'bedroom'], mousetown: ['tunnel', 'bedroom'] },
    bedroom: { kitchen: ['stairs', 'bedroom'], attic: ['hatch', 'bedroom'], underbed: ['out', 'bedroom'], mousetown: ['tunnel', 'bedroom'] },
  };
  const arrive = async (room, ms = 1200) => {
    await T.must(() => E().roomScene.roomDef?.id === room && E().state.currentRoom === room && !T.fading(), `the ${room} never came up (in the ${E().state.currentRoom})`, { ms: 60000, skip: true });
    if (ms) await T.quiet(ms);
  };
  const untilFlag = (flag) => T.must(() => !!E().state.getFlag(flag) && T.settled(), `${flag} never came`, { ms: 180000, skip: true });
  const LIVE = {
    async jump(a) {
      await T.jump(a.def, { quiet: a.quiet ?? 1500 });
    },
    /** A verb (with an item) on a hotspot; `go`: it leads to that room; `unless`: skipped while the active member holds that item. */
    async act(a) {
      if (a.unless && E().state.inventory.includes(a.unless)) return;
      await T.act(a.verb, a.item ?? null, a.target, { wait: !a.go });
      if (a.go) await arrive(a.go, a.quiet);
      else await T.quiet(a.quiet ?? 800);
    },
    /** A plain click on a hotspot (no verb: its default, or a walk). */
    async click(a) {
      await T.must(() => T.settled() && !T.fading(), `no moment to click ${a.target}`, { ms: 120000, skip: true });
      await T.hotspot(a.target);
      await T.must(() => T.settled(true) && !T.fading(), `the click on ${a.target}: what it started never ended`, { ms: 120000, skip: true });
      await T.quiet(a.quiet ?? 800);
    },
    async give(a) {
      await T.act('give', a.item, T.MEMBER_SPOT[a.to] ?? a.to);
      await T.quiet(a.quiet ?? 800);
    },
    /** Use + the phone's slot: the phone book (the phone acts at once). */
    async phone() {
      await T.must(() => T.settled() && !T.fading(), 'no moment for the phone', { ms: 120000, skip: true });
      await T.verb('use');
      await T.slot('phone');
      await T.must(() => E().choicesShowing, 'the phone book never opened', { ms: 60000, skip: true });
    },
    async pick(a) {
      await T.must(() => E().choicesShowing, `no choices for "${a.text}"`, { ms: 120000, skip: true });
      await T.pick(a.text);
      await T.must(() => (E().choicesShowing && E().clickMayAct) || T.settled(), `after "${a.text}": nothing ended`, { ms: 180000, skip: true });
      if (!E().choicesShowing) await T.quiet(a.quiet ?? 800);
    },
    switch: (a) => T.switchTo(a.id, { by: a.by ?? 'portrait', quiet: a.quiet ?? 700 }),
    until: (a) => untilFlag(a.flag),
    /** To `room` by its doors (ROUTES), hop by hop. */
    async goto(a) {
      for (let n = 0; n < 4 && E().state.currentRoom !== a.room; n++) {
        const hop = ROUTES[a.room]?.[E().state.currentRoom];
        if (!hop) throw new Error(`no way from the ${E().state.currentRoom} to the ${a.room}`);
        await T.act('use', null, hop[0], { wait: false });
        await arrive(hop[1], a.quiet);
      }
      if (E().state.currentRoom !== a.room) throw new Error(`never got to the ${a.room}`);
    },
    /** Until every member in the room has stood still for 400 ms of game time, nothing running. */
    async still() {
      let last = null, since = null;
      await T.must(() => {
        const e = E(), rs = e.roomScene;
        const now = e.state.party.filter((id) => e.state.chars[id]?.room === rs.roomDef?.id && rs.actors.get(id)).map((id) => `${Math.round(rs.actors.get(id).x)},${Math.round(rs.actors.get(id).y)}`).join(' ');
        if (now !== last || !T.settled()) {
          last = now;
          since = null;
          return false;
        }
        if (since === null) since = T.now();
        return T.now() - since >= 400;
      }, 'the members never stood still', { ms: 60000, skip: true });
    },
    /** Until no toast can be waiting (before an action that hands over a turn, so the turn's portrait click need not wait for one). */
    toastfree: () => T.hintsToastFree(),
    /** The rows of every member (unless a dialog offers its choices: after
     *  1 s of quiet); `portrait`: then, once no toast can be queued, a click
     *  on the active member's own portrait (T.hintsClick) — 'turn': at once,
     *  the click of the open turn `turn`, whose rest then plays until the
     *  flag `until`. */
    async check(a, R) {
      if (!E().choicesShowing) await T.quiet(a.quiet ?? 1000);
      const rec = { name: a.name, ...(await T.hintsNow()) };
      if (a.portrait) {
        const turn = a.portrait === 'turn' ? a.turn : null;
        // A toast queued before the click (a switch's "next" toast behind
        // another) would show after it: wait it out, unless a turn runs.
        if (!turn) await T.hintsToastFree();
        rec.click = await T.hintsClick({ watch: R.watch, turn });
        if (turn) {
          rec.turnOpen = rec.click.turnOpen;
          await untilFlag(a.until);
          await T.quiet(1000);
        }
      }
      R.checks.push(rec);
    },
  };
  /** A segment of HINTS_LIVE: its actions through the real UI, in one page
   *  call. Returns { checks (the check records), done (actions done),
   *  error (where it stopped, or null) }. */
  T.hintsDo = async (actions, { watch = [] } = {}) => {
    const R = { checks: [], watch, done: 0, error: null };
    for (const a of actions) {
      try {
        const f = LIVE[a.do];
        if (!f) throw new Error('no such action');
        await f(a, R);
        R.done++;
      } catch (err) {
        const what = a.name ?? a.target ?? a.text ?? a.id ?? a.room ?? a.flag ?? a.def?.id ?? '';
        R.error = `${a.do} ${what}: ${err.message} (in the ${E().state.currentRoom} as ${E().state.activeChar})`;
        break;
      }
    }
    delete R.watch;
    return R;
  };
});

const hintsJump = (tab, def, opts) => tab.inPage(({ def, opts }) => window.__t.jump(def, opts), { def, opts });
const hintsTalkTo = (tab, target, opts) => tab.inPage(({ target, opts }) => window.__t.hintsTalk(target, opts), { target, opts: { watch: HINTS_EASY, ...opts } });
const hintsSwitch = (tab, id, by) => tab.inPage(({ id, by }) => window.__t.switchTo(id, { by, quiet: 1500 }), { id, by });
/** window.__t.hintsIdle with every hint text and easy line. */
const hintsIdle = (tab, a) => tab.inPage((x) => window.__t.hintsIdle(x), { watch: HINTS_EASY, hints: [...HINTS_TEXTS], ...a });
/** The nudge came `s` after the idle clock's last restart: no sooner than
 *  after the last one c4Idle cannot have missed (it looks once a second),
 *  no later than ~2.5 s after the last there was. */
const hintsAfter = (r, s) => r.firstT != null && r.atMax >= s - 1200 && r.atMin <= s + 2500;
const hintsAt = (r) =>
  r.firstT == null
    ? 'never'
    : `${(r.atMin / 1000).toFixed(1)}–${(r.atMax / 1000).toFixed(1)} s after the idle clock's last restart (${r.anchor}), ${(r.fromJump / 1000).toFixed(1)} s after ${r.jumped ? 'the jump ended' : 'what ran last'}`;
const HINTS_R = HINTS_SPEC;

const HINT_JOBS = [
  {
    // §4.3's table in the game, and HINT_ROWS / HINTS_STEPS on built states (no clicks).
    name: 'hints-rows',
    run: async (tab) => {
      await tab.start('c4-parcel');
      const g = await tab.inPage(() => window.__t.hintsTable());
      // The rows: order, texts, WHO.
      const ids = Array.from({ length: 33 }, (_, i) => `R${i + 1}`);
      tab.ok("C4_ROWS holds R1 … R33 in §4.3's order (the order is the priority)", g.rows.map((r) => r.id).join() === ids.join(), g.rows.map((r) => r.id).join());
      const WHO2 = { K: ['player', 'player'], P: ['peanut', 'peanut'], S: ['numberseven', 'numberseven'], A: ['active', 'active'], R7: ['player', 'peanut'], R18: ['peanut', 'player'] };
      const bad = [];
      for (const r of [...g.rows, g.all]) {
        const sp = HINTS_SPEC[r.id];
        if (!sp) {
          bad.push(`${r.id}: not in §4.3`);
          continue;
        }
        const thought = Object.fromEntries(['K', 'P', 'S'].filter((L) => sp[L]).map((L) => [HINTS_ID[L], sp[L]]));
        const want = { helper: sp.helper, thought, easy: sp.easy ?? null, kit: sp.kit ?? null, grandpa: sp.grandpa ?? null, who: WHO2[sp.who] };
        for (const k of Object.keys(want)) if (!hintsSame(r[k], want[k])) bad.push(`${r.id}.${k}: ${JSON.stringify(r[k])} (§4.3: ${JSON.stringify(want[k])})`);
      }
      for (const b of bad.slice(0, 12)) console.log(`    ${b}`);
      tab.ok("C4_ROWS and the all-met row: every helper line, thought, easy line, Kit's and Grandpa's variant and WHO as §4.3 (HINTS_SPEC)", bad.length === 0, `${bad.length} differ`);
      tab.ok("the switch lines are §1.6.9's six, each naming the key of who acts", hintsSame(g.switchLines, HINTS_SWITCH), JSON.stringify(g.switchLines));
      tab.ok('the "next" toasts are §1.6.9\'s eleven, and "Next: YOU!"', hintsSame(g.next, HINTS_NEXT) && g.you === HINTS_NEXT_YOU, JSON.stringify({ next: g.next, you: g.you }));

      // HINT_ROWS covers the game's chapter-4 dev scenes, each party member once.
      const scenes = await tab.ev(() => window.__engine.devScenes.filter((d) => d.id.startsWith('c4-')).map((d) => ({ id: d.id, members: d.party?.members.map((m) => m.id) ?? [] })));
      tab.ok("HINT_ROWS names every chapter-4 dev scene of the game (§9.5: 24), in the picker's order", scenes.length === 24 && scenes.map((d) => d.id).join() === Object.keys(HINT_ROWS).join(), scenes.map((d) => d.id).join());
      const missing = scenes.filter((d) => !HINT_ROWS[d.id]?.none && !hintsSame(d.members.map((m) => HINTS_LETTER[m]).sort(), ['K', 'P', 'S'].filter((L) => HINT_ROWS[d.id]?.[L]).sort()));
      tab.ok("HINT_ROWS has a row for every member of each scene's party, and for no one else", missing.length === 0, missing.map((d) => `${d.id}: ${d.members.join(',')}`).join(' | '));

      // c4-seam: chapter 3's end; nobody asks chapter 4's rows yet.
      const seam = await tab.inPage(() => window.__t.hintsRows('c4-seam'));
      const helpers = new Set(Object.values(HINTS_SPEC).map((r) => r.helper));
      tab.ok('c4-seam (chapter 3 done, chapter 4 not begun): "What now?" (goalLines) gives no chapter-4 row', !helpers.has(seam.members.player.goal.wanda), JSON.stringify(seam.members.player.goal));

      // Every scene and step: the row per member, the open rows, the steps, the cuckoo, goalLines.
      const cases = [
        ...Object.entries(HINT_ROWS).filter(([, v]) => !v.none).map(([id, v]) => ({ ...v, def: id, label: id })),
        ...HINTS_STEPS.map((s) => ({ ...s, def: { id: s.id, from: s.from, flags: s.flags, put: s.put }, label: s.id })),
      ];
      const picked = new Set();
      for (const c of cases) {
        const r = await tab.inPage((def) => window.__t.hintsRows(def), c.def);
        const want = Object.fromEntries(['K', 'P', 'S'].filter((L) => c[L]).map((L) => [HINTS_ID[L], c[L]]));
        const got = Object.fromEntries(Object.entries(r.members).map(([m, x]) => [m, x.id]));
        Object.values(got).forEach((x) => picked.add(x));
        tab.ok(`${c.label}: the chosen row for each member as the active one (§4.3)`, hintsSame(got, want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
        tab.ok(`${c.label}: the open rows are exactly ${c.open.join(', ') || 'none'}`, hintsSame(r.open, c.open), `got ${r.open.join(', ') || 'none'}`);
        // The game's open rows against the step table (§9.10.8's wording); and the suite's own tables against it.
        const early = r.open.filter((id) => HINTS_CHAIN.indexOf(HINTS_STEP_OF[id]) > HINTS_CHAIN.indexOf(c.at));
        tab.ok(`${c.label}: no row open in the game before its step (the state builds on ${c.at})`, early.length === 0, early.map((id) => `${id} (its step: ${HINTS_STEP_OF[id]})`).join(', '));
        const tableEarly = c.open.filter((id) => !(id in HINTS_STEP_OF) || HINTS_CHAIN.indexOf(HINTS_STEP_OF[id]) > HINTS_CHAIN.indexOf(c.at));
        tab.ok(`${c.label}: the suite's tables agree (its open list names no row before its step, HINTS_STEP_OF)`, tableEarly.length === 0, tableEarly.join(', '));
        const whoBad = Object.entries(r.members).filter(([m, x]) => {
          const raw = HINTS_SPEC[x.id]?.who;
          const who = hintsWho(x.id, r.party, m);
          return x.who !== who || x.cuckoo !== HINTS_CUCKOO[raw === 'A' ? 'active' : who] || x.goal.row !== x.id;
        });
        tab.ok(
          `${c.label}: the row's WHO, the cuckoo's word for it and "What now?" (goalLines) agree with §4.3`,
          whoBad.length === 0,
          whoBad.map(([m, x]) => `${m}: ${x.id} who ${x.who} cuckoo "${x.cuckoo}" goalLines ${x.goal.row}`).join(' | ')
        );
      }
      const all = [...ids, 'ALL'];
      const never = all.filter((id) => !picked.has(id));
      tab.ok('the game chooses every row R1 … R33 and "all met" in some state of HINT_ROWS or HINTS_STEPS', never.length === 0, `never chosen: ${never.join(', ')}`);
    },
  },
  ...['a', 'b', 'c', 'd', 'e', 'f'].map(hintsLiveJob),
  hintsPortraitJob('hints-portrait-early-a', 'c4-dark', 'c4-phone'),
  hintsPortraitJob('hints-portrait-early-b', 'c4-tin', 'c4-gate'),
  hintsPortraitJob('hints-portrait-middle-a', 'c4-shadow', 'c4-referee'),
  hintsPortraitJob('hints-portrait-middle-b', 'c4-marble', 'c4-prize'),
  hintsPortraitJob('hints-portrait-late-a', 'c4-handover', 'c4-jobs'),
  hintsPortraitJob('hints-portrait-late-b', 'c4-bald', 'c4-end'),
  {
    // Wanda's, Grandpa's and Kit's helper lines, Wanda's translation, the cuckoo (normal mode).
    name: 'hints-helpers',
    run: async (tab) => {
      await tab.start('c4-handover');
      // c4-handover: Seven holds the capsule (R22: Seven's), Peanut's row is R24, Grandpa rides Peanut.
      let r = await hintsTalkTo(tab, 'wanda');
      hintsCheckTalk(tab, 'c4-handover, Seven talks to Wanda: Wanda answers with the helper line', r, ['seven: Squeak!', 'wanda: Good mouse!', `wanda: ${HINTS_R.R22.helper}`]);
      r = await hintsTalkTo(tab, 'c4kit');
      hintsCheckTalk(tab, "c4-handover, Seven talks to Kit: Kit's helper line (she never names herself)", r, ['seven: Squeak!', `kit: ${HINTS_R.R22.kit}`]);
      await hintsSwitch(tab, 'peanut', 'key');
      r = await hintsTalkTo(tab, 'wanda');
      hintsCheckTalk(tab, "c4-handover, Peanut talks to Wanda: the helper line of Peanut's own row (R24)", r, ['peanut: Toot!', 'wanda: Toot to you too, Peanut.', `wanda: ${HINTS_R.R24.helper}`]);
      r = await hintsTalkTo(tab, 'c4kit');
      hintsCheckTalk(tab, 'c4-handover, Peanut talks to Kit: the helper line of R24', r, ['peanut: Toot!', `kit: ${HINTS_R.R24.helper}`]);
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'wanda', { picks: ['What now, Wanda?', 'Thanks, Wanda!'] });
      hintsCheckTalk(tab, 'c4-handover, Kit asks "What now, Wanda?" (D10): the helper line of R22', r, [`wanda: ${HINTS_R.R22.helper}`]);
      r = await hintsTalkTo(tab, 'c4peanut', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'c4-handover, Kit asks "What now, Grandpa?" (D11, Talk to Peanut): the helper line in his voice', r, [`grandpa: ${HINTS_R.R22.grandpa ?? HINTS_R.R22.helper}`]);
      r = await hintsTalkTo(tab, 'c4seven');
      hintsCheckTalk(tab, "c4-handover, Kit talks to Seven with Wanda in view (the cheese gags seen): Seven's thought, Wanda the helper line", r, [`seven: ${HINTS_R.R22.S}`, `wanda: ${HINTS_R.R22.helper}`]);

      // Kit holds the capsule (R23, Kit's): Kit says her own thought, Grandpa his variant.
      const h2 = { id: 'hints-kit-capsule', from: 'c4-handover', put: { player: { items: ['phone', 'peanuts', 'xxl'] }, numberseven: { items: [] } } };
      await hintsJump(tab, h2);
      r = await hintsTalkTo(tab, 'c4kit');
      hintsCheckTalk(tab, "Kit holds the capsule, Seven talks to Kit: Kit is the row's WHO, so she says her thought (R23)", r, ['seven: Squeak!', `kit: ${HINTS_R.R23.K}`]);
      r = await hintsTalkTo(tab, 'wanda');
      hintsCheckTalk(tab, 'Kit holds the capsule, Seven talks to Wanda: the helper line of R23', r, ['seven: Squeak!', 'wanda: Good mouse!', `wanda: ${HINTS_R.R23.helper}`]);
      await hintsSwitch(tab, 'player', 'key');
      r = await hintsTalkTo(tab, 'c4peanut', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, "Kit holds the capsule, D11: Grandpa's own variant (he never names himself)", r, [`grandpa: ${HINTS_R.R23.grandpa}`, 'grandpa: Bye, Kit!']);

      // c4-plan after S8 (R10, Kit's): D11 with Grandpa's variant.
      await hintsJump(tab, 'c4-plan');
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'c4peanut', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'c4-plan (S8 played), D11: Grandpa says R10 in his variant', r, [`grandpa: ${HINTS_R.R10.grandpa}`]);

      // Under the bed (R5, Kit's): Kit's eye gives her thought; Grandpa in the dark gives his variant.
      await hintsJump(tab, 'c4-dark');
      r = await hintsTalkTo(tab, 'kiteye');
      hintsCheckTalk(tab, "c4-dark, Peanut talks to Kit's eye: Kit is the WHO of R5, her thought", r, [`kit: ${HINTS_R.R5.K}`]);
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'bed');
      hintsCheckTalk(tab, 'c4-dark, Kit talks to the bed while Grandpa is lost: Grandpa answers with the helper line in his voice', r, ['kit: Grandpa? Are you OK?', "grandpa: I'm fine! But it's DARK here!", `grandpa: ${HINTS_R.R5.grandpa}`]);
      await hintsJump(tab, 'c4-phone');
      r = await hintsTalkTo(tab, 'kiteye');
      hintsCheckTalk(tab, "c4-phone, Peanut talks to Kit's eye: R9 in Kit's variant", r, [`kit: ${HINTS_R.R9.kit}`]);

      // Mouse Town (R14, Seven's): the floorboards; the attic: Wanda and the cuckoo.
      await hintsJump(tab, 'c4-gate');
      r = await hintsTalkTo(tab, 'cracks');
      hintsCheckTalk(tab, 'c4-gate, Seven talks to the floorboards (Kit in the attic): Kit gives the helper line', r, [`kit: ${HINTS_R.R14.helper}`]);
      await hintsSwitch(tab, 'player', 'key');
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'c4-gate, Kit talks to the cuckoo (R14): one word for the WHO', r, [`cuckoo: ${HINTS_CUCKOO.numberseven}`]);
      r = await hintsTalkTo(tab, 'wanda', { picks: ['What now, Wanda?', 'Thanks, Wanda!'] });
      hintsCheckTalk(tab, 'c4-gate, Kit in the attic asks Wanda (D10): R14', r, [`wanda: ${HINTS_R.R14.helper}`]);
      await hintsJump(tab, { id: 'hints-kit-away', from: 'c4-referee', active: 'numberseven' });
      r = await hintsTalkTo(tab, 'cracks');
      hintsCheckTalk(tab, 'Seven talks to the floorboards with nobody in the attic: no helper line', r, ['seven: Squeak? (Kit? … Nobody there.)']);

      // The cuckoo's other words: KIT, ELEPHANT, EVERYBODY; and Seven asking it.
      await hintsJump(tab, 'c4-tin');
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'c4-tin, Kit talks to the cuckoo (R10)', r, [`cuckoo: ${HINTS_CUCKOO.player}`]);
      await hintsJump(tab, 'c4-scrum');
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'c4-scrum, Kit talks to the cuckoo (R16)', r, [`cuckoo: ${HINTS_CUCKOO.peanut}`]);
      await hintsJump(tab, { id: 'hints-party-attic', from: 'c4-jobs', put: { player: { room: 'attic', entry: 'hatch' } } });
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'Kit in the attic in state C4_KNOWS (R26, the active one\'s), talks to the cuckoo', r, [`cuckoo: ${HINTS_CUCKOO.active}`]);
      await hintsJump(tab, { id: 'hints-seven-attic', from: 'c4-gate', put: { numberseven: { room: 'attic', entry: 'mousecorner' } } });
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'Seven in the attic (R14) talks to the cuckoo', r, [`cuckoo: ${HINTS_CUCKOO.numberseven}`]);

      // §2.0: Kit talks to Peanut while he carries nobody — "Peanut, what now?", and his answer. (A
      // member put somewhere by `pos` keeps an entry of that room beside it: the engine takes the pos.)
      await hintsJump(tab, { id: 'hints-peanut-asked', from: 'c4-light', active: 'player', put: { peanut: { room: 'bedroom', entry: 'start', pos: { x: 330, y: 436 }, facing: 'down' } } });
      r = await hintsTalkTo(tab, 'c4peanut');
      hintsCheckTalk(tab, 'C4_LIGHT, Peanut beside Kit in the bedroom (R6, Peanut\'s): Kit asks "Peanut, what now?", Peanut thinks R6 (§2.0)', r, ['kit: Peanut, what now?', `peanut: ${HINTS_R.R6.P}`]);
      await hintsJump(tab, { id: 'hints-peanut-asked-r5', from: 'c4-dark', active: 'player', put: { peanut: { room: 'bedroom', entry: 'start', pos: { x: 330, y: 436 }, facing: 'down' } } });
      r = await hintsTalkTo(tab, 'c4peanut');
      hintsCheckTalk(tab, 'C4_FREE, Peanut beside Kit (R5, Kit\'s own): "Peanut, what now?" — Peanut has no thought in R5, so YOU_CAN_KIT (c4.ts mateAnswer, the foundation\'s answer to Kit about her own row)', r, ['kit: Peanut, what now?', 'peanut: Toot! (YOU can do it, Kit!)']);
      // §2.0: Kit talks to Seven with Wanda out of view — the kitchen's right end (the camera at its
      // right stop, Wanda's spot at x 360 outside it): "Seven, what now?", and his answer.
      await hintsJump(tab, {
        id: 'hints-seven-asked', from: 'c4-gate', active: 'player',
        put: { player: { room: 'kitchen', entry: 'frontdoor', pos: { x: 1180, y: 425 }, facing: 'left' }, numberseven: { room: 'kitchen', entry: 'frontdoor', pos: { x: 1080, y: 430 }, facing: 'right' } },
      });
      r = await hintsTalkTo(tab, 'c4seven');
      const view = await tab.ev(() => {
        const e = window.__engine, w = e.roomScene.actors.get('wanda');
        return { scrollX: Math.round(e.roomScene.cameras.main.scrollX), wanda: w ? Math.round(w.x) : null };
      });
      hintsCheckTalk(tab, `C4_SEVEN, Kit and Seven at the kitchen's right end, Wanda out of view (camera at x ${view.scrollX}, Wanda at ${view.wanda ?? 'none'}): Kit asks "Seven, what now?", Seven thinks R14 (§2.0)`, r, ['kit: Seven, what now?', `seven: ${HINTS_R.R14.S}`]);

      // Big Grandpa in the kitchen (D11 on `grandpa`, from F1): R32 in his variant (the talk is the
      // click of the turn c4PresentCall: F2a follows it); after the end his own line (§5.5).
      await hintsJump(tab, 'c4-present');
      r = await hintsTalkTo(tab, 'grandpa', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'c4-present, Kit asks big Grandpa "What now, Grandpa?" (D11): R32 in his variant', r, [`grandpa: ${HINTS_R.R32.grandpa}`, 'grandpa: Bye, Kit!']);
      await hintsJump(tab, 'c4-end');
      r = await hintsTalkTo(tab, 'grandpa', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'c4-end, D11 after the end: "Now? Tea! And no more water." (§5.5)', r, ['grandpa: Now? Tea! And no more water.', 'grandpa: Bye, Kit!']);
      // c4-end ("all met": the active one's row, which has Peanut's thought): §2.0 "PEANUT the row's thought".
      r = await hintsTalkTo(tab, 'c4peanut');
      hintsCheckTalk(tab, 'c4-end ("all met", the active one\'s, with a thought for Peanut): "Peanut, what now?" — Peanut thinks the row\'s thought (§2.0)', r, ['kit: Peanut, what now?', `peanut: ${HINTS_R.ALL.P}`]);
    },
  },
  {
    // Easy mode (switched on in the options): the easy line after every hint (R5).
    name: 'hints-easy',
    run: async (tab) => {
      await tab.start('c4-light');
      await tab.inPage(() => window.__t.hintsEasy(true));
      tab.ok('easy mode is on (the options switch)', await tab.ev(() => window.__engine.easyMode === true));
      // The portrait click: an animal acting (its thought + the easy toast), Kit not acting
      // (helper, switch line, easy line by Kit, the "next" toast), an animal not acting.
      const pair = (scene, member, by = 'portrait') => tab.inPage((a) => window.__t.hintsPair(a), { scene, member, by, watch: HINTS_EASY });
      hintsCheckPair(tab, await pair('c4-light', 'peanut'), { easy: true });
      hintsCheckPair(tab, await pair('c4-light', 'player'), { easy: true });
      hintsCheckPair(tab, await pair('c4-scrum', 'numberseven'), { easy: true });
      hintsCheckPair(tab, await pair('c4-handover', 'player', 'key'), { easy: true });
      // Rows without an easy line: nothing is added.
      hintsCheckPair(tab, await pair('c4-arrive', 'player'), { easy: true });
      hintsCheckPair(tab, await pair('c4-present', 'numberseven', 'key'), { easy: true });
      // The people: Wanda (D10, and for an animal), Grandpa (D11), Kit for an animal, Kit's eye.
      await hintsJump(tab, 'c4-handover');
      let r = await hintsTalkTo(tab, 'wanda', { toasts: 1 });
      hintsCheckTalk(tab, 'easy: Seven talks to Wanda: the helper line, then the easy line as a toast', r, ['seven: Squeak!', 'wanda: Good mouse!', `wanda: ${HINTS_R.R22.helper}`], [HINTS_R.R22.easy]);
      r = await hintsTalkTo(tab, 'c4kit', { toasts: 1 });
      hintsCheckTalk(tab, "easy: Seven talks to Kit: Kit's helper line, then the easy toast", r, ['seven: Squeak!', `kit: ${HINTS_R.R22.kit}`], [HINTS_R.R22.easy]);
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'wanda', { picks: ['What now, Wanda?', 'Thanks, Wanda!'] });
      hintsCheckTalk(tab, 'easy: "What now, Wanda?": the helper line, then Kit says the easy line', r, [`wanda: ${HINTS_R.R22.helper}`, `kit: ${HINTS_R.R22.easy}`]);
      r = await hintsTalkTo(tab, 'c4peanut', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'easy: "What now, Grandpa?": the helper line, then Kit says the easy line', r, [`grandpa: ${HINTS_R.R22.helper}`, `kit: ${HINTS_R.R22.easy}`]);
      await hintsJump(tab, 'c4-dark');
      r = await hintsTalkTo(tab, 'kiteye', { toasts: 1 });
      hintsCheckTalk(tab, "easy: Peanut talks to Kit's eye: Kit's thought (R5), then the easy toast", r, [`kit: ${HINTS_R.R5.K}`], [HINTS_R.R5.easy]);
      // The other two people who give a helper line: Grandpa in the dark, Kit through the floorboards.
      await hintsSwitch(tab, 'player', 'key');
      r = await hintsTalkTo(tab, 'bed');
      hintsCheckTalk(tab, 'easy: Kit talks to the bed (Grandpa lost): his helper line, then Kit says the easy line (§1.6.9 "Easy mode")', r, [`grandpa: ${HINTS_R.R5.grandpa}`, `kit: ${HINTS_R.R5.easy}`]);
      await hintsJump(tab, 'c4-gate');
      r = await hintsTalkTo(tab, 'cracks', { toasts: 1 });
      hintsCheckTalk(tab, "easy: Seven talks to the floorboards: Kit's helper line, then the easy toast (§1.6.9 \"Easy mode\")", r, [`kit: ${HINTS_R.R14.helper}`], [HINTS_R.R14.easy]);
      // The cuckoo says its one word and nothing more, in easy mode too (§4.3).
      await hintsSwitch(tab, 'player', 'key');
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'easy: Kit talks to the cuckoo (R14): only its one word, no easy line', r, [`cuckoo: ${HINTS_CUCKOO.numberseven}`]);
      // Left open by §1.6.9 (its table has no row for them; "Easy mode" says "after the helper line
      // (or the thought)"): the easy line after Wanda's translation and after "Peanut, what now?".
      await hintsJump(tab, { id: 'hints-easy-kit-asks', from: 'c4-handover', active: 'player' });
      r = await hintsTalkTo(tab, 'c4seven');
      hintsWarnTalk(tab, 'easy, c4-handover: Kit talks to Seven, Wanda in view (the translation, the cheese gags seen) — an easy line after Wanda\'s helper line? (§1.6.9 leaves it open: for the spec owner)', r, [`seven: ${HINTS_R.R22.S}`, `wanda: ${HINTS_R.R22.helper}`, `kit: ${HINTS_R.R22.easy}`]);
      await hintsJump(tab, { id: 'hints-easy-peanut-asked', from: 'c4-light', active: 'player', put: { peanut: { room: 'bedroom', entry: 'start', pos: { x: 330, y: 436 }, facing: 'down' } } });
      r = await hintsTalkTo(tab, 'c4peanut');
      hintsWarnTalk(tab, 'easy, C4_LIGHT: "Peanut, what now?" — an easy line after Peanut\'s thought? (§2.0 / §1.6.9 leave it open: for the spec owner)', r, ['kit: Peanut, what now?', `peanut: ${HINTS_R.R6.P}`, `kit: ${HINTS_R.R6.easy}`]);
      // Easy mode off again (the options switch): no easy line anywhere.
      await tab.inPage(() => window.__t.hintsEasy(false));
      tab.ok('easy mode is off again (the options switch)', await tab.ev(() => window.__engine.easyMode === false));
      hintsCheckPair(tab, await pair('c4-light', 'player'), { easy: false });
      await hintsJump(tab, { id: 'hints-normal-kit', from: 'c4-handover', active: 'player' });
      r = await hintsTalkTo(tab, 'wanda', { picks: ['What now, Wanda?', 'Thanks, Wanda!'] });
      hintsCheckTalk(tab, 'easy mode off: "What now, Wanda?" gives the helper line and no easy line', r, [`wanda: ${HINTS_R.R22.helper}`]);
    },
  },
  {
    // Easy mode, wrong tries: §4.3 "Wrong tries end with the easy line … when the wrong try belongs
    // to the current row's step" — one for each member in its row's step (§4.2's wrong tries), the
    // one the game has, and one outside the row's step (no easy line).
    name: 'hints-easy-wrong',
    run: async (tab) => {
      await tab.start('c4-lost');
      await tab.inPage(() => window.__t.hintsEasy(true));
      tab.ok('easy mode is on (the options switch)', await tab.ev(() => window.__engine.easyMode === true));
      const wrong = (target, verb, opts = {}) => hintsTalkTo(tab, target, { verb, ...opts });
      // Kit, step 2 (R3): bare hands on the gap under the bed (§4.2 step 2). (A fresh jump before
      // each try: the idle nudge, 25 s after the room came up, must not fall into it.)
      await hintsJump(tab, 'c4-lost');
      let r = await wrong('underbed', 'use');
      hintsCheckTalk(tab, 'easy, c4-lost (R3, step 2): Kit uses the gap under the bed with bare hands — the wrong try, then her easy line', r, ["kit: My arm is too short. And I'm too big.", `kit: ${HINTS_R.R3.easy}`]);
      // Kit, step 6 (R10): the mouse corner (§4.2 step 6).
      await hintsJump(tab, 'c4-tin');
      r = await wrong('mousetown', 'use');
      hintsCheckTalk(tab, 'easy, c4-tin (R10, step 6): Kit at the mouse corner — the wrong try, then her easy line', r, ["kit: I'm too big for Mouse Town.", `kit: ${HINTS_R.R10.easy}`]);
      // Peanut, step 4 (R6): the red slipper (§4.2 step 4: Grandpa's colour word).
      await hintsJump(tab, 'c4-light');
      r = await wrong('slipper', 'use', { toasts: 1 });
      hintsCheckTalk(tab, "easy, c4-light (R6, step 4): Peanut tries the red slipper — Grandpa's colour word, then the easy toast", r, ["grandpa: That's RED, Peanut! Red like a tomato!"], [HINTS_R.R6.easy]);
      // Seven, step 9 (R16): the scrum (§4.2 step 9).
      await hintsJump(tab, 'c4-scrum');
      r = await wrong('scrum', 'talkto', { toasts: 1 });
      hintsCheckTalk(tab, 'easy, c4-scrum (R16, step 9): Seven talks to the scrum — the wrong try, then the easy toast', r, ['seven: Squeak?! (STOP! … Nobody hears me.)'], [HINTS_R.R16.easy]);
      // Kit, step 15 (R27): Seven's job (§4.2 step 15).
      await hintsJump(tab, { id: 'hints-jobs-given', from: 'c4-jobs', flags: [{ c4Jobs: true }] });
      r = await wrong('partybox', 'pickup');
      hintsCheckTalk(tab, "easy, the jobs given (R27, step 15): Kit picks up the party box — whose job it is, then her easy line", r, ["kit: Napkins are Seven's job. Grandma's rules!", `kit: ${HINTS_R.R27.easy}`]);
      // The wrong try the game does end with the easy line (kitchen.ts): Kit talks to Grandma before S29 (step 14, R24).
      await hintsJump(tab, { id: 'hints-kit-grandma', from: 'c4-handover', active: 'player', put: { player: { room: 'kitchen', entry: 'stairs' }, peanut: { items: ['xxl'] }, numberseven: { items: [] } } });
      r = await wrong('grandma', 'talkto');
      hintsCheckTalk(tab, 'easy, the capsule with Grandpa (R24, step 14): Kit talks to Grandma — the wrong try, then her easy line', r, ['kit: Grandma! … GRANDMA!', "kit: She can't hear me. Headphones.", `kit: ${HINTS_R.R24.easy}`]);
      // Outside the row's step: the mouse corner (step 6) while the row is R24 — no easy line.
      await hintsJump(tab, { id: 'hints-kit-attic-late', from: 'c4-handover', active: 'player', put: { player: { room: 'attic', entry: 'hatch' }, peanut: { items: ['xxl'] }, numberseven: { items: [] } } });
      r = await wrong('mousetown', 'use');
      hintsCheckTalk(tab, 'easy, R24 (step 14): Kit at the mouse corner, a wrong try of step 6 — no easy line', r, ["kit: I'm too big for Mouse Town."]);
    },
  },
  {
    // The idle nudge in normal mode: 40 s without a click; a click restarts the clock; an animal's own nudge.
    name: 'hints-idle',
    run: async (tab) => {
      await tab.start('c4-parcel');
      // c4-parcel: Kit alone (no portrait strip: the nudge is her hint).
      let r = await hintsIdle(tab, { scene: 'c4-parcel' });
      tab.ok('c4-parcel: Kit alone, no portrait strip (a party of one)', r.strip === false);
      tab.ok('c4-parcel, normal mode: the idle nudge comes after 40 s without a click', hintsAfter(r, 40000), hintsAt(r));
      hintsCheckTalk(tab, "c4-parcel: the nudge is Kit's thought (R1), no easy line", r, [`kit: ${HINTS_R.R1.K}`]);
      tab.ok('c4-parcel: no click was counted meanwhile', r.acts === 0, `${r.acts}`);
      // A click that starts nothing (free floor at Kit's feet, at her parking spot in c4-lost) 30 s
      // in: the 40 s start again from it.
      r = await hintsIdle(tab, { scene: 'c4-lost', plan: [{ at: 30000, do: 'tap' }], ms: 90000 });
      const tap = r.did[0];
      tab.ok("c4-lost: a click at Kit's own feet 30 s in counts as the player's action", tap?.acts === 1, JSON.stringify(tap ?? null));
      tab.ok('c4-lost: no nudge before that click', r.early.length === 0, hintsShow(r.early.map((l) => `${l.text} at ${(l.t / 1000).toFixed(1)} s`)));
      const fromTap = r.firstT != null && tap ? r.firstT - tap.t : null;
      tab.ok(
        'c4-lost: the click restarts the idle clock — the nudge comes 40 s after it, not 40 s after the jump',
        fromTap != null && fromTap >= 40000 - 1200 && fromTap <= 40000 + 2500,
        fromTap == null ? 'no nudge' : `${(fromTap / 1000).toFixed(1)} s after the click, ${(r.fromJump / 1000).toFixed(1)} s after the jump`
      );
      hintsCheckTalk(tab, "c4-lost: after the click, Kit's thought (R3), no easy line", r, [`kit: ${HINTS_R.R3.K}`]);
      // A verb picked from the grid 30 s in (a click on the screen, but no action: Engine.playerActs).
      r = await hintsIdle(tab, { scene: 'c4-lost', plan: [{ at: 30000, do: 'verb', verb: 'open' }], ms: 90000 });
      if (r.fromVerb != null && r.fromVerb >= 40000 - 1200) console.log(`  (${tab.name}: a verb pick restarts the idle clock: the nudge ${(r.fromVerb / 1000).toFixed(1)} s after it)`);
      else {
        tab.warn(
          'c4-lost: a verb picked from the grid 30 s in (§4.3 "after 40 s without a click") does not restart the idle clock',
          r.fromVerb == null ? 'no nudge' : `the nudge came ${(r.fromVerb / 1000).toFixed(1)} s after the pick, ${(r.fromJump / 1000).toFixed(1)} s after the jump (c4Idle counts Engine.playerActs, which a verb pick leaves alone)`
        );
      }
      // c4-gate, Seven active and the row's WHO (R14): his own thought, no toast.
      r = await hintsIdle(tab, { scene: 'c4-gate', again: 2000 });
      tab.ok('c4-gate as Seven, normal mode: the idle nudge after 40 s', hintsAfter(r, 40000), hintsAt(r));
      hintsCheckTalk(tab, "c4-gate: Seven acts himself (R14) — the nudge is his own thought, no toast", r, [`seven: ${HINTS_R.R14.S}`]);
    },
  },
  {
    // The idle nudge in easy mode: 25 s; once per row and room visit; never while a dialog or the menu is open.
    name: 'hints-idle-easy',
    run: async (tab) => {
      await tab.start('c4-lost');
      await tab.inPage(() => window.__t.hintsEasy(true));
      tab.ok('easy mode is on (the options switch)', await tab.ev(() => window.__engine.easyMode === true));
      // c4-lost (R3, Kit's): 25 s, the thought and the easy line; then nothing more on this visit.
      let r = await hintsIdle(tab, { scene: 'c4-lost', ms: 45000, again: 30000 });
      tab.ok('c4-lost, easy mode: the idle nudge comes after 25 s', hintsAfter(r, 25000), hintsAt(r));
      hintsCheckTalk(tab, "c4-lost, easy: Kit's thought (R3), then her easy line", r, [`kit: ${HINTS_R.R3.K}`, `kit: ${HINTS_R.R3.easy}`]);
      tab.ok('c4-lost, easy: once per row and room visit (nothing more in the next 30 s without a click)', r.after.length === 0, hintsShow(r.after));
      // The same room entered again (the same row): a new visit, so the nudge again.
      r = await hintsIdle(tab, { scene: 'c4-lost', ms: 45000 });
      tab.ok('c4-lost entered again: a new room visit nudges again after 25 s (the same row and room; c4Enter clears `nudged`)', hintsAfter(r, 25000), hintsAt(r));
      hintsCheckTalk(tab, 'c4-lost entered again: the same nudge', r, [`kit: ${HINTS_R.R3.K}`, `kit: ${HINTS_R.R3.easy}`]);
      // A new row in the same visit: D1 → S4 (Peanut joins; Kit's row R5): nudged again.
      const d1 = await tab.inPage(({ actions }) => window.__t.hintsDo(actions), { actions: [hv('use', 'bed', { item: 'peanut' }), { do: 'pick', text: 'Peanut, go UNDER the bed! Please?' }] });
      if (d1.error) throw new Error(d1.error);
      r = await hintsIdle(tab, { ms: 45000 });
      tab.ok('after S4, the same room visit: a new row (R5) is nudged 25 s after the scene', hintsAfter(r, 25000), hintsAt(r));
      hintsCheckTalk(tab, "after S4, easy: Kit's thought (R5), then her easy line", r, [`kit: ${HINTS_R.R5.K}`, `kit: ${HINTS_R.R5.easy}`]);
      // An animal that does not act: the switch line, the "next" toast, the easy toast.
      r = await hintsIdle(tab, { scene: 'c4-dark', ms: 45000, toasts: 2 });
      tab.ok('c4-dark, easy mode: the idle nudge after 25 s', hintsAfter(r, 25000), hintsAt(r));
      hintsCheckTalk(tab, "c4-dark, easy: Peanut (R5 is Kit's) says the switch line; the \"next\" and the easy toast", r, [`peanut: ${HINTS_SWITCH.peanut.player}`], ['Next: Kit, in her room', HINTS_R.R5.easy]);
      // Switched over to Kit in the bedroom (another room): her own nudge there.
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsIdle(tab, { ms: 45000 });
      tab.ok('c4-dark, switched to Kit in the bedroom: the nudge after 25 s', hintsAfter(r, 25000), hintsAt(r));
      hintsCheckTalk(tab, "c4-dark, Kit: her thought (R5), then her easy line", r, [`kit: ${HINTS_R.R5.K}`, `kit: ${HINTS_R.R5.easy}`]);
      // c4-call (R12, Kit's): the phone book open for 30 s, then the options menu for 30 s — no nudge
      // meanwhile (not in a dialog, not busy: §4.3); then 25 s after the menu is closed.
      r = await hintsIdle(tab, { scene: 'c4-call', plan: [{ at: 3000, do: 'phone', ms: 30000 }, { at: 37000, do: 'menu', ms: 30000 }], ms: 60000 });
      const [book, menu] = r.did;
      tab.ok('c4-call: the phone book stayed open 30 s, then the options menu 30 s', !!book?.held && !!menu?.held, JSON.stringify(r.did));
      tab.ok('c4-call, easy mode: no nudge while the phone book waits for a choice or the options menu is open', r.early.length === 0, hintsShow(r.early.map((l) => `${l.text} at ${(l.t / 1000).toFixed(1)} s`)));
      const fromMenu = r.firstT != null && menu ? r.firstT - menu.end : null;
      tab.ok(
        'c4-call: the nudge comes 25 s after the menu is closed',
        fromMenu != null && fromMenu >= 25000 - 1200 && fromMenu <= 25000 + 2500,
        fromMenu == null ? 'no nudge' : `${(fromMenu / 1000).toFixed(1)} s after the menu closed`
      );
      hintsCheckTalk(tab, "c4-call, easy: Kit's thought (R12), then her easy line", r, [`kit: ${HINTS_R.R12.K}`, `kit: ${HINTS_R.R12.easy}`]);
    },
  },
];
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
