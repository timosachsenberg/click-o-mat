import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync, mkdirSync } from 'fs';
import { availableParallelism } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { evaluateSafe, makeSettle, tabLimit, untilClickMayAct } from './helpers.mjs';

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
// C4_SHARD=<k>/<n> (of those with a tab, every n-th from the k-th on: the
// CI runs the suite in parts side by side; the static jobs run in each),
// C4_PARALLEL=<n> (at most n tabs at once; by default as many as the
// memory holds, and one fewer than the machine has CPUs), C4_JOB_MS=<ms> (a
// job's time limit, default 30 minutes).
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
// availableParallelism, join, fileURLToPath, makeSettle, tabLimit, untilClickMayAct,
// BASE, SHOT, SRC, ROOT, gameUrl, readSrc, englishFiles, suiteT0, check,
// warn, WARNINGS, ALL_LINES, ALL_TOASTS, MISSES, TAB_NAMES, MEASURED,
// TIME_LIMIT, TIME_WARN, TURN_MS, MEMBER_SPOT, MEMBER_NAME, MEMBER_ID, C4_ROOMS,
// D9_ANSWERS, ANIMAL_SOUNDS,
// ANIMALS, ANIMALS_C4, animalProblem, PAST_ALLOW, pastWords, tTexts,
// glossClash, presentScan, PRESENT_FILES, pageLib, PAGE_EXT, CLICK, CONTROL,
// is, isText, isFlag, isRoom, near, newTab, staticTab, browser, liveBrowser,
// launching, LOST_LINE, CPU_TABS,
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
/** Each member's name in the suite's messages. */
const MEMBER_NAME = { player: 'Kit', peanut: 'Peanut', numberseven: 'Seven' };
/** The members by §4.2/§4.3's letters (K, P, S). */
const MEMBER_ID = { K: 'player', P: 'peanut', S: 'numberseven' };
/** The rooms of chapter 4. */
const C4_ROOMS = ['roof', 'bedroom', 'underbed', 'attic', 'mousetown', 'kitchen'];
/** D9's right answers, questions 1–5 (§5.5): what a playthrough picks in Grandma's quiz. */
const D9_ANSWERS = ['Toot toot! (No.)', 'Toot! (Yes.)', 'Toot toot! (No.)', 'Toot! (Yes.)', 'Toot! (Yes.)'];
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
  ['bored', 'an adjective after "is": "It is never bored." (clockroom)'],
  ['excited', 'an adjective after "is": "too excited" (canal5)'],
  ['mixed', 'an adjective: chapter 5\'s title, "A Very Mixed-Up Goodbye" (c5.ts)'],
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
/** The sources the present-tense scan reads (§9.10.13): chapter 4's, and chapter 5's. */
const PRESENT_FILES = [
  'c4.ts', 'rooms/underbed.ts', 'rooms/mousetown.ts', 'art/underbed.ts', 'art/mousetown.ts',
  // Chapter 5: its shared file, the clock room, the canal and the last evening.
  'c5.ts', 'rooms/clockroom.ts', 'rooms/canal5.ts', 'rooms/bedroom5.ts', 'art/clockroom.ts', 'art/canal5.ts', 'art/bedroom5.ts',
];
/** Chapter 5's plan has these lines word for word: the only past forms allowed, each a whole line. */
const PAST_LINES = new Set(['Dad! You did it!', '… Your arms did it!', 'Little one. Where was my son?']);
function presentScan(tab) {
  const hits = [];
  let n = 0;
  for (const rel of PRESENT_FILES) {
    for (const [en, , line] of tTexts(join(SRC, rel), { templates: true })) {
      n++;
      const w = PAST_LINES.has(en) ? [] : pastWords(en);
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
        i: L.length, text, de: g ?? null, noGerman: g === undefined, room: s.currentRoom, active: s.activeChar, c4: !!s.getFlag('c4Started') && !s.getFlag('c5Started'),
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
        window.__toasts.push({ i: window.__toasts.length, text: message, de: g ?? null, noGerman: g === undefined, room: s.currentRoom, active: s.activeChar, c4: !!s.getFlag('c4Started') && !s.getFlag('c5Started'), t: R.t, w: performance.now() });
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
    /** Where a room point is on the screen (the 960×450 picture); the camera may be zoomed in. */
    screen(x, y) {
      const c = E().roomScene.cameras.main, mx = c.width / 2, my = c.height / 2;
      return { sx: (x - c.scrollX - mx) * c.zoom + mx, sy: (y - c.scrollY - my) * c.zoom + my };
    },
    /** Where to click a hotspot now: a point where the room's own hit test
     *  finds it (and no other party member is under it), on screen if
     *  possible, clear of the characters, near its middle. Null if the
     *  hotspot isn't there. { x, y (room), sx, sy (screen), onScreen }. */
    spot(id) {
      const e = E(), rs = e.roomScene;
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
          const { sx, sy } = T.screen(x, y);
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
      const e = E(), rs = e.roomScene, a = rs.actors.get(id);
      if (!a || id === e.state.activeChar || e.state.chars[id]?.room !== e.state.currentRoom) return null;
      const b = a.sprite.getBounds();
      let best = null;
      for (let y = b.y + 2; y < b.bottom; y += 4) {
        for (let x = b.x + 2; x < b.right; x += 4) {
          if (rs.partyMemberAt({ x, y })?.def.id !== id) continue;
          const { sx, sy } = T.screen(x, y);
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
      const e = E(), rs = e.roomScene;
      const shown = (h) => !h.visible || h.visible(e.state);
      const others = rs.roomDef.hotspots
        .filter((h) => h.actor && shown(h))
        .map((h) => rs.actors.get(h.actor)?.sprite.getBounds())
        .filter(Boolean);
      let best = null, near = null;
      for (let dy = -90; dy <= 90; dy += 6) {
        for (let dx = -150; dx <= 150; dx += 10) {
          const p = { x: x + dx, y: y + dy };
          const { sx, sy } = T.screen(p.x, p.y);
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
     *  and center {x,y} in game coordinates, texture (the picture's key, the
     *  actor's `portrait`, or null for a letter), letter, set (the texture
     *  set the actor's getter names now, §5.3), icon (the picture's box),
     *  fits (inside the frame) }] }. */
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
            texture: icon?.texture?.key ?? null, letter: letter?.text ?? null, set: e.actors[id]?.textureSet ?? null, icon: ib ? { x: r(ib.x), y: r(ib.y), w: r(ib.width), h: r(ib.height) } : null,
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
let launching = null;
/** The browser, launched anew if it went away (a crash takes every tab with
 *  it: the jobs after it get a browser again instead of failing to open). */
async function liveBrowser() {
  if (browser?.isConnected()) return browser;
  launching ??= (async () => {
    if (browser) console.log('  (note: the browser went away; a new one is launched for the jobs still to run)');
    browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
    return browser;
  })().finally(() => {
    launching = null;
  });
  return launching;
}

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
  const ev = (fn, arg) => evaluateSafe(page, fn, arg);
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
  const inPage = (fn, arg) => evaluateSafe(page, fn, arg);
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
      tab.ok("the strip: two portraits in party order, Peanut's highlighted, each its portrait inside its 46 px box", s0.visible && s0.members.map((m) => m.id).join() === 'player,peanut' && s0.members.every((m) => m.texture === PORTRAIT[m.id] && m.fits && m.box.w === 46 && m.highlighted === m.active) && s0.members[1].active, JSON.stringify(s0.members));
      const k = await tab.switchTo('player', { by: 'key' });
      tab.ok('key 1: Kit active in the bedroom; Peanut stays under the bed where he stood (±2 px)', k.active === 'player' && k.roomShown === 'bedroom' && k.chars.peanut.room === 'underbed' && near(k.chars.peanut.pos, p0.chars.peanut.live) && near(k.chars.player.live, p0.chars.player.pos), JSON.stringify(k));
      const p = await tab.switchTo('peanut', { by: 'portrait' });
      tab.ok("Peanut's portrait: Peanut active under the bed again; Kit stays in the bedroom where she stood (±2 px)", p.active === 'peanut' && p.roomShown === 'underbed' && p.chars.player.room === 'bedroom' && near(p.chars.player.pos, k.chars.player.live) && near(p.chars.peanut.live, p0.chars.peanut.live), JSON.stringify(p));

      // The toasts of a party: at the top between the strip and the corner
      // buttons, up as long as a line of their length (at most 12 s); c4Toast's
      // queue: a waiting one after the shortest time, one after a switch at once.
      const box = await tab.inPage(async () => {
        const T = window.__t, e = window.__engine, ui = e.uiScene, c4 = await T.c4(), strip = T.strip().members.at(-1).box, out = [];
        const text = c4.TUTOR.T4, corner = Math.min(...[ui.devButton, ui.glossButton, ui.optionsButton].filter(Boolean).map((b) => b.getBounds().x));
        for (const on of [false, true]) {
          e.setGloss(on);
          ui.toast(text);
          await T.wait(100);
          const b = ui.toastText.getBounds();
          out.push({ on, x: b.x, right: b.right, y: b.y, bottom: b.bottom, ms: ui.toastTimer.delay, line: e.lineTime(text, e.glossOf(text)), short: e.toastTime('OK!', null) });
        }
        e.setGloss(false);
        return { out, strip: strip.x + strip.w, corner };
      });
      tab.ok(
        'a toast with the strip up: at the top (y 10 to at most 90) between the strip and the corner buttons, German help off and on; the longest one up 12 s, a short one 5.4 s',
        box.out.every((o) => o.x >= box.strip && o.right <= box.corner && o.y === 10 && o.bottom <= 90 && o.line > 12000 && o.ms === 12000 && o.short === 5400),
        JSON.stringify(box)
      );
      const queue = await tab.inPage(async () => {
        const T = window.__t, e = window.__engine, c4 = await T.c4(), N = c4.NEXT_TOASTS;
        const m0 = T.mark(), ctx = () => e.makeContext(), t0 = T.now();
        const since = () => T.since(m0).toasts.map((x) => ({ text: x.text, at: Math.round(x.t - t0) }));
        await T.wait(6500); // the toast before has had its time
        c4.c4Toast(ctx(), N.player.bedroom);
        c4.c4Toast(ctx(), N.numberseven.mousetown);
        await T.must(() => since().length >= 2, 'the waiting toast never came', { ms: 20000 });
        c4.c4Toast(ctx(), N.numberseven.attic); // meant for Peanut: a switch drops it
        const [a, b] = since(), n = since().length;
        T.key('1');
        await T.must(() => e.state.activeChar === 'player' && !e.busy && !T.fading(), 'the switch to Kit never came', { ms: 60000 });
        const in1 = Math.round(T.now() - t0);
        c4.c4Toast(ctx(), N.peanut.underbed); // the first after the switch: this one, or c4Hello's own
        await T.wait(400);
        const first = since()[n] ?? null;
        await T.quiet(1000, { skip: true });
        await T.switchTo('peanut');
        await T.wait(7000);
        return { gap: b.at - a.at, now: first && { ...first, before: first.at - b.at, wait: first.at - in1 }, all: since(), dropped: !since().some((x) => x.text === N.numberseven.attic) };
      });
      tab.ok('c4Toast: a waiting toast comes 5.8 s after the one before', queue.gap >= 5790 && queue.gap < 6700, JSON.stringify(queue.all));
      tab.ok("… and after a switch the new member's toast comes at once, the old member's waiting one never", !!queue.now && queue.now.wait < 400 && queue.now.before < 5800 && queue.dropped, JSON.stringify(queue.now));

      // Lines from high up, a toast beside the strip still up (German help on):
      // Kit through Mouse Town's floorboards, the attic's cuckoo.
      await tab.jump('c4-scrum');
      const high = await tab.inPage(async () => {
        const T = window.__t, e = window.__engine, ui = e.uiScene, c4 = await T.c4(), out = [];
        const box = (o) => { const b = o.getBounds(); return { x: Math.round(b.x), y: Math.round(b.y), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
        e.setGloss(true);
        for (const [spot, voice, member] of [['cracks', 'kitvoice', 'numberseven'], ['cuckoo', 'cuckoo', 'player']]) {
          if (e.state.activeChar !== member) await T.switchTo(member);
          await T.quiet(500, { skip: true });
          await T.verb('talkto');
          await T.hotspot(spot);
          const a = e.roomScene.actors.get(voice), up = () => a.speech && a.speechGloss;
          await T.must(up, `${spot}: no line`, { ms: 20000 });
          ui.toast(c4.NEXT_TOASTS.peanut.bedroom);
          await T.wait(100);
          const v = e.roomScene.cameras.main.worldView, s = T.strip().members.at(-1).box;
          const line = [a.speech, a.speechGloss].map(box).map((b) => ({ ...b, x: b.x - v.x, right: b.right - v.x }));
          out.push({ spot, line, toast: box(ui.toastText), strip: { x: 0, y: 0, right: s.x + s.w, bottom: s.y + s.h } });
          await T.quiet(500, { skip: true });
        }
        e.setGloss(false);
        return out;
      });
      const covers = (a, b) => a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
      tab.ok(
        "lines from high up (Kit through the floorboards, the attic's cuckoo) stand clear of the pictures and of a toast, the German too",
        high.length === 2 && high.every((h) => h.line.every((l) => l.y >= 30 && !covers(l, h.toast) && !covers(l, h.strip))),
        JSON.stringify(high)
      );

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
//
// The playthrough is a table of steps (PLAY_MAIN): each step names the spec's
// step (§4.2), who acts, the clicks (actions the page runs through the real
// UI: verbs, slots, hotspots, the floor, dialog choices, portraits and number
// keys) and what must hold afterwards (and at named moments inside it). A
// step runs in the page in one go (window.__t.play.run), so a turn a scene
// hands over is taken by the step's next click at once, on the game clock.
// The allowed orders (§4.1) are their own short tables that join the main
// one: each runs some of PLAY_MAIN's steps after its own.
//
// Every snapshot (a step's end, its named moments) is also checked against
// two models written from the spec, whatever the order: §4.3's rows (the row
// for the active member, and every open row) and §5.3's set getters (each
// portrait's picture), with every portrait inside its 46 px box.
//
// Switches alternate between a click on the portrait and the number key, job
// by job (the page counts them; a job's switches are checked at its end).
//
// Turns (§6.33): a turn a step takes by a click is timed from the notes —
// its rest must start within PLAY_TAKEN_MS of the click's own action being
// over (the engine's TURN_AFTER_MS; a rest that waits for TURN_MS of control
// came by the clock, not by the click). Each job also lets one turn run out
// without a click (`turnWait`) and checks that its rest, or none, comes
// after TURN_MS of control, as §6.33 says.
//
// The main order runs as two jobs (play-main-a: §4.2 steps 1–12 from
// c4-parcel; play-main-b: steps 13–16 to chapter4Done from PLAY_B_START,
// the state play-main-a ends in — play-main-a checks that it does).
//
// The game's modules are read through the URL the game itself loaded them
// from (playLive), never a bare `/src/english/…` import: after an edit Vite
// serves the importers a `?t=` URL, and a bare import is a second instance
// whose turn is always none.

/** §4.4's flags read into every snapshot (and §4.3's once key for R4). */
const PLAY_FLAGS = [
  'c4Started', 'c4ParcelOpen', 'c4GrandpaLost', 'c4PeanutFree', 'c4Lamp', 'c4PhoneFound', 'c4GrandpaFound', 'c4PlanKnown',
  'c4SlotEmpty', 'c4SignRead', 'c4WandaCalled', 'c4SevenFree', 'c4GateOpen', 'c4RefNeeded', 'c4Whistle', 'c4BallWanted',
  'c4MarbleIn', 'c4FinalPlayed', 'c4Goal', 'c4MatchWon', 'c4CodeOn', 'c4GrandmaSaw', 'c4GrandmaKnows', 'c4Jobs', 'c4Table',
  'c4Chair', 'c4Napkins', 'c4UnderLeaf', 'c4Grown', 'c4Present', 'c4BookShown', 'chapter4Done', 'c4LegoAway', 'once:c4Under',
];

/** The signs of §9.10.12 that are toasts: English and German, as the spec
 *  writes them (§2.3, §2.4, §2.5, §6.30 F2b). `dontrun` is marked (ch1) in
 *  §2.5: its German is chapter 1's (`DON'T RUN!` // `NICHT RENNEN!`). */
const PLAY_SIGNS = {
  homework: ['"Kit Plum, 5b. My favourite animal: ELEPHANTS!"', '„Kit Plum, 5b. Mein Lieblingstier: ELEFANTEN!“'],
  holesign: ['"MOUSE TOWN → MICE ONLY!" (No cats. No elephants.)', '„MÄUSESTADT → NUR FÜR MÄUSE!“ (Keine Katzen. Keine Elefanten.)'],
  dontrun: ["DON'T RUN!", 'NICHT RENNEN!'],
  page7: ['Page seven: TOOT.', 'Seite sieben: TÖRÖÖ.'],
  card: ['GROW-A-PET XXL. ONE drop: BIG. TWO drops: VERY BIG. THREE drops: OH NO.', 'GROW-A-PET XXL. EIN Tropfen: GROSS. ZWEI Tropfen: SEHR GROSS. DREI Tropfen: OH NEIN.'],
  mice: ['"WE\'RE AT THE CUP FINAL! With our NEW BALL. Password: squeak squeak squeak."', '„WIR SIND BEIM POKALFINALE! Mit unserem NEUEN BALL. Passwort: piep piep piep.“'],
  lift: ['"GREEN LIFT ↓ KITCHEN. HOLD ON TIGHT! (Down only.)"', '„GRÜNER LIFT ↓ KÜCHE. GUT FESTHALTEN! (Nur nach unten.)“'],
  bus: ['"BUS 13 → STADIUM"', '„BUS 13 → STADION“'],
  score77: ['"MICE UNITED 7 : 7 MICE CITY"', '„MICE UNITED 7 : 7 MICE CITY“'],
  score87: ['"MICE UNITED 8 : 7 MICE CITY"', '„MICE UNITED 8 : 7 MICE CITY“'],
};

/** Tutorial and story toasts the playthrough waits for (§1.6.3, §6). */
const PLAY_TOASTS = {
  T0: "Click on Peanut's picture (top left). Then YOU are Peanut!",
  T1: 'You are Peanut now.',
  T2: "Click on Kit's picture. Kit can help!",
  T2_BACK: 'You are Kit again.',
  T3: 'Kit needs her phone. Click "Give", the phone, then Kit!',
  T4: 'Number Seven is in your team! Here he is number THREE: press 3, or click on his picture.',
  T4_HELLO: 'You are Number Seven now.',
  jobs: "Grandma's jobs: Kit – the table. Peanut – the chair. Seven – the napkins.",
};
/** T0a (§1.6.3, §6.4): the rest of `c4Switch` while Kit is still active. */
const PLAY_T0A = 'Toot? (Hello? … MY picture! Up there!)';
/** The roof's nudge (§1.3): once per visit, 25 s without a click, while chapter 3 is done and chapter 4 not begun. */
const PLAY_ROOF_NUDGE = 'Brrr. Rain. … In, Kit. The window!';

/** Named places of the spec the checks use (x, y, facing). */
const PLAY_SPOT = {
  /** §2.2, §6.4 row 8, §6.6 row 5, §9.5: Kit's bedroom parking spot, facing left. */
  kitBedroom: [600, 440, 'left'],
  /** §2.3: the underbed's `front` entry (S5's arrival). */
  underFront: [480, 410],
  /** §1.6.8: Wanda's spot in the attic, facing right (S13 row 6 puts Seven at wanda + (30, 4), facing left). */
  wandaAttic: [640, 410, 'right'],
  /** §2.5: Mouse Town's `attic` entry, facing left (the arrival is staged, §9.7: checked within PLAY_ENTRY_NEAR). */
  townAttic: [1380, 420, 'left'],
  /** §2.6, §6.27, §9.5: Peanut's kitchen parking spot. */
  peanutKitchen: [440, 436],
  /** §2.6, §6.27: Kit's kitchen parking spot, facing right (she goes back there once the table is laid, clear of the finale's picture). */
  kitKitchen: [525, 425, 'right'],
  /** §2.6: LEAF_FOOT, Seven's kitchen spot, facing right (every climb ends there). */
  leafFoot: [645, 440, 'right'],
  /** §2.6, §9.5: UNDER, Peanut under the leaf. */
  under: [690, 372],
};
const PLAY_ENTRY_NEAR = 50;
/** A rest the click took starts this soon after the click's own action is
 *  over (c2.ts: TURN_AFTER_MS 300 + the ambient's 200 ms poll, with room to
 *  spare; a rest by the clock comes TURN_MS later). */
const PLAY_TAKEN_MS = 2000;
/** The start of play-main-b: the state play-main-a ends in (§4.2 after step
 *  12: the match won, Seven in Mouse Town with the capsule, Kit in the attic,
 *  Peanut under the bed at the hole). The once keys as the main order leaves
 *  them: C4_FRESH + C4_WON, plus the Lego brick (step 5), minus T0a (the
 *  main order switches before c4Switch runs out). play-main-a checks its end
 *  against this. */
const PLAY_B_START = {
  id: 'play-main-b',
  from: 'c4-prize',
  flags: ['C4_FRESH', 'C4_WON', { 'once:c4Lego': true, 'once:c4SwitchNudge': false }],
  put: { player: { room: 'attic', entry: 'hatch' }, numberseven: { items: ['xxl'] } },
};

/** §4.3 as a model: [id, WHO, open(flags, has, party)]. WHO: K, P, S, '*'
 *  (the active one) or a function of the state. */
const PLAY_ROWS = (() => {
  const jobsDone = (f) => f.c4Table && f.c4Chair && f.c4Napkins;
  return [
    ['R1', 'K', (f) => !f.c4ParcelOpen],
    ['R2', 'K', (f) => f.c4ParcelOpen && !f.c4GrandpaLost],
    ['R3', 'K', (f) => f.c4GrandpaLost && !f.c4PeanutFree],
    ['R4', 'P', (f, has, p) => f.c4PeanutFree && (!f['once:c4Under'] || (f.c4Lamp && !f.c4GrandpaFound && p.chars.peanut?.room !== 'underbed'))],
    ['R5', 'K', (f) => f.c4GrandpaLost && !f.c4Lamp],
    ['R6', 'P', (f) => f.c4PeanutFree && f.c4Lamp && !f.c4GrandpaFound],
    ['R7', (f, has, p) => (p.chars.peanut?.room === 'underbed' ? 'P' : 'K'), (f) => f.c4GrandpaFound && !f.c4PlanKnown],
    ['R8', 'P', (f) => f.c4PeanutFree && f.c4Lamp && !f.c4PhoneFound],
    ['R9', (f, has, p) => (p.chars.player?.room === 'attic' ? 'K' : 'P'), (f, has, p) => has('phone', 'peanut') && (p.chars.player?.room !== 'attic' || f.c4SignRead)],
    ['R10', 'K', (f) => f.c4PlanKnown && !f.c4SlotEmpty],
    ['R11', 'K', (f) => f.c4SlotEmpty && !f.c4SignRead],
    ['R12', 'K', (f, has) => f.c4SignRead && !f.c4WandaCalled && has('phone', 'player')],
    ['R13', 'K', (f) => f.c4WandaCalled && !f.c4SevenFree],
    ['R14', 'S', (f) => f.c4SevenFree && !f.c4GateOpen],
    ['R15', 'S', (f) => f.c4GateOpen && !f.c4RefNeeded],
    ['R16', 'P', (f) => f.c4RefNeeded && !f.c4Whistle],
    ['R17', 'S', (f) => f.c4Whistle && !f.c4BallWanted],
    ['R18', (f, has) => (has('marble', 'player') ? 'K' : 'P'), (f) => f.c4BallWanted && !f.c4MarbleIn],
    ['R19', 'S', (f) => f.c4MarbleIn && !f.c4FinalPlayed],
    ['R20', 'S', (f) => f.c4FinalPlayed && !f.c4Goal],
    ['R21', 'S', (f) => f.c4Goal && !f.c4MatchWon],
    ['R22', 'S', (f, has) => has('xxl', 'numberseven')],
    ['R23', 'K', (f, has) => has('xxl', 'player')],
    ['R24', 'P', (f) => f.c4GrandpaFound && !f.c4GrandmaSaw],
    ['R25', 'P', (f) => f.c4GrandmaSaw && !f.c4GrandmaKnows],
    ['R26', '*', (f) => f.c4GrandmaKnows && f.c4MatchWon && !f.c4Jobs],
    ['R27', 'K', (f) => f.c4Jobs && !f.c4Table],
    ['R28', 'P', (f) => f.c4Jobs && !f.c4Chair],
    ['R29', 'S', (f) => f.c4Jobs && !f.c4Napkins],
    ['R30', 'P', (f, has) => jobsDone(f) && has('xxl', 'peanut') && !f.c4UnderLeaf],
    ['R31', 'S', (f, has) => jobsDone(f) && has('xxl', 'peanut') && f.c4UnderLeaf && !f.c4Grown],
    ['R32', '*', (f) => f.c4Grown && !f.c4BookShown],
    ['R33', '*', (f) => f.c4BookShown && !f.chapter4Done],
  ];
})();

/** The row §4.3 expects in a snapshot: rule 1 (the first open row whose WHO
 *  is the active member), else rule 2 (the first open row), else ALL. */
function playModelRow(sn) {
  const f = sn.flags, p = sn.party, has = (item, id) => !!p.chars[id]?.inventory.includes(item);
  const who = (r) => {
    const w = typeof r[1] === 'function' ? r[1](f, has, p) : r[1];
    return w === '*' ? p.active : MEMBER_ID[w];
  };
  const open = PLAY_ROWS.filter((r) => r[2](f, has, p));
  const r = open.find((x) => who(x) === p.active) ?? open[0] ?? null;
  return { id: r ? r[0] : 'ALL', who: r ? who(r) : null, open: open.map((x) => x[0]) };
}

/** Each member's picture in the strip (`ActorDef.portrait`: the head, the same in every state). */
const PORTRAIT = { player: 'portrait-kit', peanut: 'portrait-peanut', numberseven: 'portrait-seven' };
/** §5.3's set getters: a member's texture set, read in the current room. */
function playModelSet(id, sn) {
  const f = sn.flags, room = sn.room, inv = sn.party.chars[id]?.inventory ?? [];
  if (id === 'player') return 'kit-tie-scarf';
  if (id === 'peanut') {
    const rider = !!f.c4GrandpaFound && !f.c4Grown;
    return `peanut${room === 'underbed' ? '-big' : ''}${rider ? '-rider' : ''}${rider && inv.includes('xxl') ? '-cap' : ''}`;
  }
  if (id === 'numberseven') return room === 'mousetown' || room === 'underbed' ? 'seven-big' : 'seven';
  return null;
}

/** A member's place in a snapshot: where the actor stands in the room shown,
 *  else the stored place. */
const playAt = (sn, id) => {
  const c = sn.party.chars[id];
  return c ? c.live ?? (c.pos ? { ...c.pos, facing: c.facing } : null) : null;
};
const playSorted = (a) => [...(a ?? [])].sort().join(',');

/** Page side: window.__t.play.run(step) — the step's actions through the
 *  real UI, then { snaps, end, turns, signs, switches, lines, toasts }. */
PAGE_EXT.push(function playPageExt() {
  const T = window.__t;
  const E = () => window.__engine;
  const TURN_KEYS = ['c4Open', 'c4Jump', 'c4Switch', 'c4Light', 'c4Arrive', 'c4Kind', 'c4Ball', 'c4Reunion', 'c4JobsCall', 'c4PresentCall', 'c4Book', 'c4Hook'];
  // Every module the page loads stays in the resource list (playLive reads it; the default keeps 250).
  try {
    performance.setResourceTimingBufferSize(20000);
  } catch {
    /* an old browser: playLive falls back to the bare URL */
  }
  /** The game's own instance of src/english/<file>: the URL the game loaded
   *  it from (after an edit Vite serves the importers `<file>?t=<stamp>`; a
   *  bare import would be a second instance with module state of its own). */
  const live = {};
  T.playLive = async (file) => {
    const path = `/src/english/${file}`;
    let best = null, bestT = -1;
    for (const e of performance.getEntriesByType('resource')) {
      let u;
      try {
        u = new URL(e.name);
      } catch {
        continue;
      }
      if (u.pathname !== path || u.origin !== location.origin) continue;
      const stamp = Number(u.searchParams.get('t') ?? 0);
      if (stamp > bestT) (best = u.pathname + u.search), (bestT = stamp);
    }
    const url = best ?? path;
    return (live[url] ??= await import(url));
  };
  /** Whether the turn `key` is open (c2.ts turnOpen of the game's own c2). */
  T.playTurnOpen = async (key) => (await T.playLive('c2.ts')).turnOpen(E().makeContext(), key);
  /** The "What now?" row as T.row, from the game's own c4. */
  T.playRow = async () => {
    const c4 = await T.playLive('c4.ts'), s = E().state, r = c4.c4Row(s);
    return { id: r.id, who: c4.rowWho(s, r), open: c4.C4_ROWS.filter((x) => x.open(s)).map((x) => x.id) };
  };
  /** The way to a room for the active member: { to: { from: [hotspot, next room] } }. */
  const ROUTES = {
    kitchen: { bedroom: ['door', 'kitchen'], attic: ['hatch', 'bedroom'], underbed: ['out', 'bedroom'], mousetown: ['tunnel', 'bedroom'] },
    bedroom: { kitchen: ['stairs', 'bedroom'], attic: ['hatch', 'bedroom'], underbed: ['out', 'bedroom'], mousetown: ['tunnel', 'bedroom'] },
  };
  window.__playSwitches = window.__playSwitches ?? [];
  /** What the toast showed (the German help adds its line): our own wrap,
   *  outside the recorder's. */
  const wrapToast = () => {
    const ui = E()?.uiScene;
    if (!ui || ui.__playWrapped) return;
    ui.__playWrapped = true;
    const inner = ui.toast;
    window.__playShown = window.__playShown ?? [];
    ui.toast = function (message) {
      const out = inner.call(this, message);
      try {
        window.__playShown.push({ text: message, shown: this.toastText?.text ?? null, t: T.now() });
      } catch {
        /* never stop a toast */
      }
      return out;
    };
  };
  const arrived = (room) => E().roomScene.roomDef?.id === room && E().state.currentRoom === room && !T.fading();
  const arrive = async (room, ms = 1200) => {
    await T.must(() => arrived(room), `the ${room} never came up (in the ${E().state.currentRoom})`, { ms: 60000, skip: true });
    if (ms) await T.quiet(ms);
  };
  /** What the game is doing now (the evidence of a stalled exit). */
  const state = () => {
    const e = E(), rs = e.roomScene, me = rs.actors.get(e.state.activeChar);
    return {
      room: e.state.currentRoom, built: rs.roomDef?.id ?? null, active: e.state.activeChar, busy: !!e.busy, interruptible: !!e.interruptible, dialog: !!e.dialogMode,
      sel: `${e.selectedVerb ?? ''}|${e.pendingItem ?? ''}`, seq: rs.interactionSeq, acts: e.playerActs, at: me ? `${Math.round(me.x)},${Math.round(me.y)} ${me.facing}` : null,
      walking: !!me?.walkResolve, path: me?.path?.length ?? null, t: Math.round(T.now()),
    };
  };
  /** Until the click's exit has brought `room` up: null; or, if the player
   *  has had control for 10 s of game time in the old room, the evidence of
   *  the lost click (the walk's place over time, the last lines and notes).
   *  Throws (with the evidence) if something runs for 60 s without leading there. */
  const arriveOrStall = async (room) => {
    const trace = [];
    let since = null, busySince = null, lastAt = null;
    const t0 = T.now();
    const ok = await T.until(
      () => {
        if (arrived(room)) return true;
        const s = state();
        if (s.at !== lastAt || trace.length === 0) trace.push(`${Math.round(T.now() - t0)} ms: ${s.at}${s.busy ? ' busy' : ''}${s.walking ? ' walking' : ''}`), (lastAt = s.at);
        if (T.settled() && !T.fading() && !E().choicesShowing) {
          busySince = null;
          if (since === null) since = T.now();
          return T.now() - since >= 10000;
        }
        since = null;
        if (busySince === null) busySince = T.now();
        if (T.now() - busySince >= 60000) return true;
        T.skip();
        return false;
      },
      { ms: 120000 }
    );
    if (arrived(room)) return null;
    const evidence = { ...state(), trace: trace.slice(-12), lines: T.lines().slice(-4).map((l) => `${l.who}: ${l.text}`), notes: T.notes().slice(-14).map((n) => `${Math.round(n.t)} ${n.k}${n.f ? ' ' + n.f + '=' + n.v : ''}${n.text ? ' "' + n.text + '"' : ''}${n.room ? ' ' + n.room : ''}${n.v !== undefined && !n.f ? ' ' + n.v : ''}`) };
    if (!ok || !T.settled()) throw new Error(`the ${room} never came up, the game busy for 60 s: ${JSON.stringify(evidence)}`);
    return evidence;
  };
  const untilFlag = (flag) => T.must(() => !!E().state.getFlag(flag) && T.settled(), `${flag} never came`, { ms: 180000, skip: true });
  const snap = async (flags, walkTo = []) => {
    const e = E(), s = e.state, rs = e.roomScene, w = rs.actors.get('wanda');
    const turns = [];
    for (const k of TURN_KEYS) if (await T.playTurnOpen(k)) turns.push(k);
    const shown = (h) => !h.visible || h.visible(s);
    return {
      room: s.currentRoom, active: s.activeChar, party: T.partyState(), strip: T.strip(), row: await T.playRow(), turns,
      flags: Object.fromEntries(flags.map((k) => [k, s.getFlag(k) ?? null])), gloss: !!e.glossOn,
      wanda: w && s.chars.player?.room === rs.roomDef?.id ? { x: Math.round(w.x), y: Math.round(w.y), facing: w.facing, visible: !!w.sprite.visible } : null,
      walkTo: Object.fromEntries(walkTo.map((id) => [id, rs.roomDef.hotspots.find((h) => h.id === id && shown(h))?.walkTo ?? null])),
    };
  };
  /** The time line of a turn from the notes since index `from`: `clicked` —
   *  the stamped click, its own action (busy … idle) and the rest's start
   *  (the next busy or line); else (no click) — the control before the
   *  rest (the last idle before its start) and the rest's start, if any. */
  const turnTimes = (from, clicked) => {
    const n = T.notes(from), out = { clicked };
    const rest = (i) => n.findIndex((x, k) => k > i && (x.k === 'busy' || x.k === 'text' || x.k === 'toast'));
    if (clicked) {
      const ic = n.findIndex((x) => x.k === 'click');
      const ib = n.findIndex((x, k) => k > ic && x.k === 'busy');
      const ie = n.findIndex((x, k) => k > ib && x.k === 'idle');
      const ir = ie >= 0 ? rest(ie) : -1;
      if (ic < 0 || ib < 0 || ie < 0) return { ...out, error: `no click, action or end in the notes (${ic}, ${ib}, ${ie})` };
      out.action = Math.round(n[ie].t - n[ic].t);
      out.after = ir >= 0 ? Math.round(n[ir].t - n[ie].t) : null;
      out.rest = ir >= 0 ? `${n[ir].k}${n[ir].text ? ' "' + n[ir].text + '"' : ''}` : null;
    } else {
      // The control the clock ran on began at the last idle before the rest (an idle note before `from` if none after it).
      const all = T.notes(0), base = all.length - n.length;
      const ir = n.findIndex((x) => x.k === 'busy' || x.k === 'text' || x.k === 'toast');
      const end = ir >= 0 ? base + ir : all.length;
      let ii = -1;
      for (let k = end - 1; k >= 0 && ii < 0; k--) if (all[k].k === 'idle') ii = k;
      if (ii < 0) return { ...out, error: 'no idle note before the rest' };
      out.control = ir >= 0 ? Math.round(all[end].t - all[ii].t) : Math.round(T.now() - all[ii].t);
      out.rest = ir >= 0 ? `${n[ir].k}${n[ir].text ? ' "' + n[ir].text + '"' : ''}` : null;
    }
    return out;
  };
  const A = {
    /** A verb (with an item) on a hotspot; `go`: it leads to that room (a
     *  click whose exit never comes is noted as lost, with its evidence, and
     *  tried once more); `unless`: skipped while the active member holds that item. */
    async verb(a, R) {
      if (a.unless && E().state.inventory.includes(a.unless)) return;
      await T.act(a.verb, a.item ?? null, a.target, { wait: !a.go });
      if (a.go) {
        const lost = await arriveOrStall(a.go);
        if (lost) {
          R.lost.push({ what: `${a.verb}${a.item ? ' ' + a.item : ''} → ${a.target} (to the ${a.go})`, ...lost });
          await T.act(a.verb, a.item ?? null, a.target, { wait: false });
        }
        await arrive(a.go, a.quiet);
      } else if (a.quiet) await T.quiet(a.quiet);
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
    /** Switch to `id`: by its portrait or its number key, in turn (the page counts). `ifNeeded`: not if active already. */
    async switch(a, R) {
      if (a.ifNeeded && E().state.activeChar === a.id) return;
      const by = window.__playSwitches.length % 2 ? 'key' : 'portrait';
      await T.switchTo(a.id, { by, quiet: a.quiet ?? 700 });
      window.__playSwitches.push({ id: a.id, by });
      R.switches.push({ id: a.id, by });
    },
    /** The open turn `key` taken by a click (`verb`, Look by default, on
     *  `target`; the click stamped): its own action and the rest played out
     *  (lines skipped) until the flag `until` is set (or the line
     *  `untilText` said) and nothing runs. Notes the turn's time line
     *  (R.times) and where the members stood when the click's action was
     *  over (R.turnAt). */
    async turn(a, R) {
      await T.must(() => T.settled(), `the turn ${a.key}: the scene before never ended`, { ms: 120000, skip: true });
      R.turns[a.key] = await T.playTurnOpen(a.key);
      const m = T.mark();
      await T.act(a.verb ?? 'lookat', null, a.target, { stamp: true, wait: false });
      let busy = false;
      const done = () => (a.until ? !!E().state.getFlag(a.until) : T.said(a.untilText, m.lines));
      await T.must(
        () => {
          const e = E();
          if (e.busy) busy = true;
          else if (busy && !e.dialogMode && !R.turnAt[a.key]) R.turnAt[a.key] = T.partyState();
          return done() && T.settled();
        },
        `the turn ${a.key}: its rest (${a.until ?? a.untilText}) never came`,
        { ms: 180000, skip: true }
      );
      R.times[a.key] = turnTimes(m.notes, true);
      await T.quiet(a.quiet ?? 1000);
    },
    /** The open turn `key` left to run out: no click. Waits until its rest
     *  has come and played out (the flag `until`, the line `untilText`, the
     *  toast `untilToast`), or, without them, `ms` of control. Notes the time
     *  line (R.times) and whether the turn is still open then (R.turnsAfter). */
    async turnWait(a, R) {
      await T.must(() => T.settled(), `the turn ${a.key}: the scene before never ended`, { ms: 120000, skip: true });
      R.turns[a.key] = await T.playTurnOpen(a.key);
      const m = T.mark();
      if (a.until || a.untilText || a.untilToast) {
        const done = () => (a.until ? !!E().state.getFlag(a.until) : a.untilText ? T.said(a.untilText, m.lines) : T.toasts(m.toasts).some((x) => x.text === a.untilToast));
        await T.must(() => done() && T.settled(), `the turn ${a.key} left alone: its rest (${a.until ?? a.untilText ?? a.untilToast}) never came`, { ms: 60000, skip: true });
      } else await T.control(a.ms);
      R.times[a.key] = turnTimes(m.notes, false);
      R.turnsAfter[a.key] = await T.playTurnOpen(a.key);
      await T.quiet(a.quiet ?? 1000);
    },
    /** Whether turn `key` is open now. */
    async isOpen(a, R) {
      await T.must(() => T.settled(), `the scene before ${a.key} never ended`, { ms: 120000, skip: true });
      R.turns[a.key] = await T.playTurnOpen(a.key);
    },
    until: (a) => untilFlag(a.flag),
    /** Until `text` has been said in this step (lines skipped), then quiet. */
    async line(a, R) {
      await T.must(() => T.said(a.text, R.m0.lines), `"${a.text}" was never said`, { ms: 120000, skip: true });
      await T.quiet(a.quiet ?? 1000);
    },
    quiet: (a) => T.quiet(a.ms),
    /** Until every member in the room has stood still for 400 ms of game time (a staging walk a scene left running is over), nothing running. */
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
    /** Control for `ms` of game time without a click (a turn's rest may come). */
    async control(a) {
      await T.control(a.ms);
      await T.quiet(1000);
    },
    /** A snapshot `name` (`walkTo`: hotspots whose approach point to note). */
    async snap(a, R, flags) {
      R.snaps[a.name] = await snap(flags, a.walkTo);
    },
    /** Until the toast `text` has shown in this step (≤ 25 s of game time): what it showed. */
    async sign(a, R) {
      let hit = null;
      await T.must(() => !!(hit = (window.__playShown ?? []).slice(R.shown0).find((x) => x.text === a.text)), `the toast "${a.text}" never came`, { ms: a.ms ?? 25000 });
      const rec = T.toasts(R.m0.toasts).find((x) => x.text === a.text);
      R.signs.push({ name: a.name ?? a.text, text: a.text, de: rec?.de ?? null, noGerman: rec?.noGerman ?? null, shown: hit.shown });
    },
    /** To `room` by its doors (ROUTES), hop by hop (each hop as `verb` with `go`). */
    async goto(a, R) {
      for (let n = 0; n < 4 && E().state.currentRoom !== a.room; n++) {
        const hop = ROUTES[a.room]?.[E().state.currentRoom];
        if (!hop) throw new Error(`no way from the ${E().state.currentRoom} to the ${a.room}`);
        await A.verb({ verb: 'use', target: hop[0], go: hop[1], quiet: a.quiet }, R);
      }
      if (E().state.currentRoom !== a.room) throw new Error(`never got to the ${a.room}`);
    },
    /** A developer scene (T.jump), what it starts played out. */
    async jump(a) {
      await T.jump(a.def, { quiet: 1500 });
      if (a.until) await untilFlag(a.until);
    },
    /** A key (G: the German help). */
    async key(a) {
      await T.must(() => T.settled() && !E().menuOpen, `no moment for the key ${a.key}`, { ms: 60000, skip: true });
      T.key(a.key);
      await T.wait(300);
    },
  };
  T.play = {
    async run(step) {
      wrapToast();
      const R = { m0: T.mark(), shown0: (window.__playShown ?? []).length, snaps: {}, turns: {}, times: {}, turnAt: {}, turnsAfter: {}, signs: [], switches: [], lost: [] };
      for (const a of step.actions) {
        const f = A[a.do];
        if (!f) throw new Error(`${step.id}: no action "${a.do}"`);
        try {
          await f(a, R, step.flags);
        } catch (err) {
          throw new Error(`${step.id}, ${a.do} ${a.target ?? a.text ?? a.id ?? a.key ?? a.room ?? a.flag ?? a.name ?? ''}: ${err.message} (in the ${E().state.currentRoom} as ${E().state.activeChar})`);
        }
      }
      R.end = await snap(step.flags);
      const since = T.since(R.m0);
      // x, y: the speaker's feet in the view when the line had been drawn (the recorder's).
      R.lines = since.lines.filter((l) => l.text !== '▼').map((l) => ({ who: l.who, text: l.text, room: l.room, x: l.x, y: l.y }));
      R.toasts = since.toasts.map((x) => ({ text: x.text, de: x.de, noGerman: x.noGerman }));
      R.flagNotes = since.notes.filter((n) => n.k === 'flag').map((n) => ({ f: n.f, v: n.v }));
      delete R.m0;
      return R;
    },
    /** The state now against the dev scene `def` (T.scene): every
     *  chapter-4 flag and once key, the party, the active member, each
     *  member's room and things. Returns the differences ([] when none). */
    async seam(def) {
      const sc = await T.scene(def), s = E().state, out = [];
      const re = /^(c4|chapter4Done$|once:c4|once:word)/;
      for (const k of [...new Set([...Object.keys(sc.flags), ...Object.keys(s.flags)])].filter((k) => re.test(k)).sort()) {
        if (!!sc.flags[k] !== !!s.getFlag(k)) out.push(`${k}: ${s.getFlag(k) ?? null} here, ${sc.flags[k] ?? null} in the scene`);
      }
      const ids = sc.party.members.map((m) => m.id);
      if (ids.join() !== s.party.join()) out.push(`party [${s.party}] here, [${ids}] in the scene`);
      if ((sc.party.active ?? ids[0]) !== s.activeChar) out.push(`active ${s.activeChar} here, ${sc.party.active} in the scene`);
      for (const m of sc.party.members) {
        const c = s.chars[m.id];
        if (c?.room !== m.room) out.push(`${m.id} in the ${c?.room} here, the ${m.room} in the scene`);
        if ([...(c?.inventory ?? [])].sort().join() !== [...(m.items ?? [])].sort().join()) out.push(`${m.id} holds [${c?.inventory}] here, [${m.items ?? []}] in the scene`);
      }
      return out;
    },
  };
});

// ---- the main table (§4.1/§4.2 in the main order) ----------------------------------------------
// Actions: verb (verb, target, item?, go?, unless?), click, give (item, to),
// phone, pick (text), switch (id, ifNeeded?), turn (key, target, verb?,
// until | untilText: taken by a stamped click), turnWait (key, until |
// untilText | untilToast | ms: no click), isOpen (key), until (flag), quiet
// (ms), control (ms), still, snap (name, walkTo?), sign (text, name), goto
// (room), jump (def), key (key).
// Expectations (at the end, and per snapshot under `snaps`): row [id, 'open
// rows'], flags, inv, rooms, at [x, y, facing?] (±2 px; PLAY_SPOT's places),
// party, active, room, strip {member: texture set}; per step: said (in order;
// 'who|text' checks the speaker), notSaid, turns {key: open when the step
// came to it}, restless [turns left alone whose rest must not come], signs
// [names of PLAY_SIGNS], noToasts [texts that must not show], check (r, ok,
// ctx, warn) for the rest. Every turn the step takes or leaves alone is
// timed from the notes (playTurnChecks).
const playV = (verb, target, more = {}) => ({ do: 'verb', verb, target, ...more });
const PLAY_D9 = D9_ANSWERS.map((text) => ({ do: 'pick', text }));
const playSign = (name) => ({ do: 'sign', name, text: PLAY_SIGNS[name][0] });
const playToast = (name) => ({ do: 'sign', name, text: PLAY_TOASTS[name] });
const playAtSpot = (name) => PLAY_SPOT[name];

/**
 * S4 (§1.6.4 step 3, §6.4 rows 3 and 8): Peanut hops down to (kit.x − 38,
 * 404), Kit's place at D1 — where he says row 4 (the bedroom does not
 * scroll: the line's feet in the view are his feet in the room) — and at the
 * end stands on his parking spot (330, 436) facing down, stored so (§2.2,
 * §4.5: the landing spot covers the gap's centre).
 */
const playCheckHop = (r, ok) => {
  const k = playAt(r.snaps.D1, 'player'), hello = r.lines.find((l) => l.who === 'peanut' && l.text === 'Toot! (Hello! Now you can understand me!)');
  ok(
    "S4: Peanut lands beside Kit's place at D1, at (kit.x − 38, 404) as §1.6.4/§6.4 say: there for row 4 (±2 px)",
    !!k && !!hello && Number.isFinite(hello.x) && Math.abs(hello.x - (k.x - 38)) <= 2 && Math.abs(hello.y - 404) <= 2,
    `Kit at D1 ${JSON.stringify(k)}, Peanut's feet at row 4 ${hello ? `${hello.x},${hello.y}` : 'no line'} (the spec's x: ${k ? k.x - 38 : '?'})`
  );
  const live = r.snaps.join.party.chars.peanut?.live, stored = r.snaps.join.party.chars.peanut;
  ok(
    'S4 row 8: at the turn c4Switch Peanut stands on his parking spot (330, 436) facing down, and is stored so (±2 px)',
    !!live && !!stored?.pos && Math.abs(live.x - 330) <= 2 && Math.abs(live.y - 436) <= 2 && live.facing === 'down' && Math.abs(stored.pos.x - 330) <= 2 && Math.abs(stored.pos.y - 436) <= 2 && stored.facing === 'down',
    `live ${JSON.stringify(live)}, stored ${JSON.stringify(stored && { pos: stored.pos, facing: stored.facing })}`
  );
};

const PLAY_MAIN = [
  {
    id: 'M1', step: 1, who: 'K',
    do: [playV('open', 'parcel'), { do: 'isOpen', key: 'c4Jump' }, { do: 'snap', name: 'S2' }, { do: 'turn', key: 'c4Jump', target: 'parcel', until: 'c4GrandpaLost' }],
    expect: {
      said: ["SURPRISE! I'm your present!", '… Grandpa?!', 'My new capsule: FLY-SMALL!', 'Small people fly for FREE!', 'And now… the BED! Wheee!', "I'm OK! … All part of my plan!", "My PHONE! … It's under the bed too.", "Kit! I'm at the BACK! It's DARK!", 'My arm is too short…'],
      turns: { c4Jump: true },
      snaps: { S2: { row: ['R2', 'R2'], flags: { c4ParcelOpen: true, c4GrandpaLost: false } } },
      party: ['player'], flags: { c4GrandpaLost: true }, inv: { player: ['peanut', 'peanuts'] }, row: ['R3', 'R3 R5'],
    },
  },
  {
    id: 'M2', step: 2, who: 'K→P',
    do: [playV('use', 'bed', { item: 'peanut' }), { do: 'snap', name: 'D1' }, { do: 'pick', text: 'Peanut, go UNDER the bed! Please?' }, { do: 'isOpen', key: 'c4Switch' }, { do: 'snap', name: 'join' }, playToast('T0'), { do: 'switch', id: 'peanut' }, playToast('T1')],
    expect: {
      said: ['Peanut, go UNDER the bed! Please?', 'Toot! (Hello! Now you can understand me!)', 'Toot to you too, Peanut.', "peanut|Toot. (SHE can't.)", 'peanut|Toot! (Psst! Up there! Click on MY picture!)'],
      // The switch takes c4Switch with Kit no longer active: no T0a (§6.33).
      notSaid: [PLAY_T0A],
      turns: { c4Switch: true },
      snaps: {
        // The first join (§9.10.3): the party, the active member, each one's room, place and things.
        join: { party: ['player', 'peanut'], active: 'player', rooms: { player: 'bedroom', peanut: 'bedroom' }, at: { player: playAtSpot('kitBedroom') }, inv: { player: ['peanuts'], peanut: [] }, flags: { c4PeanutFree: true }, strip: { player: 'kit-tie-scarf', peanut: 'peanut' }, row: ['R5', 'R4 R5'] },
      },
      active: 'peanut', row: ['R4', 'R4 R5'],
      check: playCheckHop,
    },
  },
  {
    id: 'M3', step: 3, who: 'P→K',
    do: [playV('use', 'underbed', { go: 'underbed' }), { do: 'isOpen', key: 'c4Light' }, { do: 'snap', name: 'S5' }, { do: 'switch', id: 'player' }, playV('pickup', 'lamp'), playV('use', 'bed', { item: 'lamp' }), playToast('T2_BACK')],
    expect: {
      said: ['Toot?! (DARK!)', "Peanut? I'm BEHIND something BLUE and SOFT!", 'Toot? (Blue? Everything is GREY!)', 'Then we need LIGHT. Kit has got a lamp!', 'My elephant lamp. Light for an elephant!', 'Light under the bed! Peanut, can you see?', 'Colours! Thank you, Kit!'],
      turns: { c4Light: true },
      // The switch to Kit ends c4Light with Peanut no longer active: no T2 (§6.33).
      noToasts: [PLAY_TOASTS.T2],
      snaps: { S5: { room: 'underbed', active: 'peanut', at: { peanut: playAtSpot('underFront') }, flags: { 'once:c4Under': true }, strip: { peanut: 'peanut-big' }, row: ['R5', 'R5'] } },
      active: 'player', flags: { c4Lamp: true }, at: { player: playAtSpot('kitBedroom') }, rooms: { peanut: 'underbed' }, inv: { player: ['peanuts'] }, row: ['R6', 'R6 R8'],
    },
  },
  {
    id: 'M4', step: 4, who: 'P',
    // Two signs under the bed first (§2.3, §9.10.12): Peanut can't read, the toast reads for him.
    do: [
      { do: 'switch', id: 'peanut' }, playV('lookat', 'homework'), playV('lookat', 'holesign'), playSign('homework'), playSign('holesign'),
      playV('use', 'bob'), { do: 'pick', text: 'Toot! (BEHIND the teddy!)' }, { do: 'snap', name: 'S7' }, playV('use', 'out', { go: 'bedroom' }), { do: 'until', flag: 'c4PlanKnown' },
    ],
    expect: {
      said: ["peanut|Toot? (Letters. I can't read. Can YOU?)", "peanut|Toot! (That's ME!)", "peanut|Toot! (No elephants?! RUDE!)", 'Toot! (BEHIND the teddy!)', 'Peanut! Good boy!', "Toot. (That's ONE peanut, please.)", 'Grandpa! Are you OK?', 'My plan? … Er… YES! The XXL capsule! In the attic!', 'And ONE drop of water. ONE! Not two!', 'OK! The attic!'],
      signs: ['homework', 'holesign'],
      snaps: { S7: { room: 'underbed', flags: { c4GrandpaFound: true }, strip: { peanut: 'peanut-big-rider' }, row: ['R7', 'R7 R8 R24'] } },
      room: 'bedroom', active: 'peanut', flags: { c4PlanKnown: true }, at: { player: playAtSpot('kitBedroom') }, strip: { peanut: 'peanut-rider' }, row: ['R8', 'R8 R10 R24'],
    },
  },
  {
    id: 'M5', step: 5, who: 'P→K',
    // The first walk left under the bed steps on the Lego brick (§2.3): the
    // region's scene stops the walk, so the phone takes a second click.
    do: [playV('use', 'underbed', { go: 'underbed' }), playV('pickup', 'phone4'), playV('pickup', 'phone4', { unless: 'phone' }), { do: 'snap', name: 'S9' }, playToast('T3'), playV('use', 'out', { go: 'bedroom' }), { do: 'give', item: 'phone', to: 'player' }],
    expect: {
      said: ['peanut|TOOOOOOOOT! (OUCH! My FOOT!)', "Toot? (It's ringing!)", "Kit? Hello? It's Mum!", 'Kit? You sound like an ELEPHANT!', 'Toot! (I AM an elephant!)', 'Drink some tea, love. Bye!', 'player|My phone! Thank you, Peanut!'],
      snaps: { S9: { room: 'underbed', flags: { c4PhoneFound: true }, inv: { peanut: ['phone'] }, row: ['R9', 'R9 R10 R24'] } },
      room: 'bedroom', active: 'peanut', inv: { player: ['peanuts', 'phone'], peanut: [] }, row: ['R24', 'R10 R24'],
      check: (r, ok) => ok('the Lego brick: one toot of pain on the first walk left (once:c4Lego)', r.lines.filter((l) => l.text === 'TOOOOOOOOT! (OUCH! My FOOT!)').length === 1, `${r.lines.filter((l) => l.text === 'TOOOOOOOOT! (OUCH! My FOOT!)').length} times`),
    },
  },
  {
    id: 'M6', step: 6, who: 'K',
    do: [{ do: 'switch', id: 'player' }, playV('use', 'ladder', { go: 'attic' }), playV('lookat', 'tray'), playSign('card'), playV('lookat', 'micesign')],
    expect: {
      said: ["Grandpa's tin. And the XXL capsule is… GONE!", '"THREE drops: OH NO"? … What\'s "OH NO"?!', 'And look: tiny footprints. The MICE!', 'Mice and capsules. AGAIN!', '"WE\'RE AT THE CUP FINAL! With our NEW BALL."', '"Password: squeak squeak squeak." … On the SIGN?!', "Their new ball is Grandpa's CAPSULE!", "I'm too big. I need a mouse… NUMBER SEVEN!"],
      signs: ['card'],
      room: 'attic', active: 'player', flags: { c4SlotEmpty: true, c4SignRead: true }, row: ['R12', 'R12 R24'],
    },
  },
  {
    id: 'M7', step: 7, who: 'K',
    do: [{ do: 'phone' }, { do: 'pick', text: 'Wanda' }, { do: 'pick', text: 'Wanda, I need a mouse!' }, { do: 'isOpen', key: 'c4Arrive' }, { do: 'snap', name: 'S12' }, { do: 'turn', key: 'c4Arrive', target: 'micesign', until: 'c4SevenFree' }, playToast('T4')],
    expect: {
      said: ["Hello, Wanda! It's Kit.", 'Wanda, I need a mouse!', 'A mouse? Kit, I\'ve got a RAT for you!', 'A RAT?! No, thank you!', 'Oh! "Rat" is German. It means a TIP!', 'My tip: Number Seven! We\'re coming!', 'Ten minutes later…', "wanda|Sorry, I'm late!", "That's OK.", 'Seven! Go and help Kit!', 'numberseven|Squeak! (Hello, Kit!)', 'Seven understands English. Watch. Seven: SIT!', 'numberseven|Squeak. (No.)', '… A little.'],
      turns: { c4Arrive: true },
      snaps: { S12: { flags: { c4WandaCalled: true, c4SevenFree: false }, row: ['R13', 'R13 R24'] } },
      // The second join (§9.10.3): the party, the active member, each one's room, place and things.
      party: ['player', 'peanut', 'numberseven'], active: 'player', rooms: { player: 'attic', peanut: 'bedroom', numberseven: 'attic' },
      // S13 row 6: Seven at Wanda's attic spot (§1.6.8) + (30, 4), facing left.
      at: { numberseven: [PLAY_SPOT.wandaAttic[0] + 30, PLAY_SPOT.wandaAttic[1] + 4, 'left'] },
      inv: { player: ['peanuts', 'phone'], peanut: [], numberseven: [] }, strip: { player: 'kit-tie-scarf', peanut: 'peanut-rider', numberseven: 'seven' }, row: ['R14', 'R14 R24'],
      check: (r, ok, ctx) => {
        const w = r.end.wanda, s = playAt(r.end, 'numberseven'), [wx, wy, wf] = PLAY_SPOT.wandaAttic;
        ok(`Wanda at her attic spot (${wx}, ${wy}) facing ${wf} (§1.6.8, ±2 px)`, !!w && w.visible && Math.abs(w.x - wx) <= 2 && Math.abs(w.y - wy) <= 2 && w.facing === wf, JSON.stringify(w));
        ok('S13: Seven hops down beside Wanda (wanda.x + 30, wanda.y + 4) facing left (±2 px)', !!w && !!s && Math.abs(s.x - (w.x + 30)) <= 2 && Math.abs(s.y - (w.y + 4)) <= 2 && s.facing === 'left', `Wanda ${JSON.stringify(w)}, Seven ${JSON.stringify(s)}`);
        // Kit: where the click that took c4Arrive left her (S13 moves her not); Peanut: where he stood at the end of M6.
        const k0 = r.turnAt.c4Arrive?.chars.player.live, k1 = playAt(r.end, 'player');
        ok("S13: Kit where she stood when the turn's click was over (±2 px)", near(k0, k1), JSON.stringify({ then: k0, now: k1 }));
        const p0 = ctx.prev && playAt(ctx.prev.end, 'peanut'), p1 = playAt(r.end, 'peanut');
        ok('S13: Peanut in the bedroom where he stood at the end of step 6 (±2 px)', near(p0, p1), JSON.stringify({ before: p0, after: p1 }));
      },
    },
  },
  {
    id: 'M8', step: 8, who: 'S',
    do: [{ do: 'switch', id: 'numberseven' }, playToast('T4_HELLO'), playV('lookat', 'micesign'), playSign('mice'), playV('use', 'mousetown', { go: 'mousetown' }), { do: 'snap', name: 'town' }, playV('lookat', 'score'), playSign('score77'), playV('talkto', 'guard'), { do: 'pick', text: 'Squeak squeak squeak.' }, { do: 'pick', text: "Squeak! (I'm Number Seven.)" }],
    expect: {
      said: ["numberseven|Squeak? (A sign. I can't read. Can YOU?)", 'numberseven|Squeak. (Seven and seven. MY number!)', "guard|STOP! Mice only! What's the password?", "Correct! … And what's your name?", 'NUMBER SEVEN?! THE Number Seven?!', 'In you go, Number Seven!'],
      signs: ['mice', 'score77'],
      snaps: { town: { room: 'mousetown', strip: { peanut: 'peanut-rider', numberseven: 'seven-big' }, row: ['R14', 'R14 R24'] } },
      room: 'mousetown', active: 'numberseven', flags: { c4GateOpen: true }, row: ['R15', 'R15 R24'],
      check: (r, ok) => {
        // §2.5: Seven comes in at the `attic` entry (1380, 420) facing left; the arrival is staged (§9.7), so: near it.
        const s = playAt(r.snaps.town, 'numberseven'), [x, y, f] = PLAY_SPOT.townAttic;
        ok(`Mouse Town: Seven arrives by the attic entry (${x}, ${y}) facing ${f} (within ${PLAY_ENTRY_NEAR} px: a staged arrival)`, !!s && Math.hypot(s.x - x, s.y - y) <= PLAY_ENTRY_NEAR && s.facing === f, JSON.stringify(s));
      },
    },
  },
  {
    id: 'M9', step: 9, who: 'S→P',
    do: [playV('talkto', 'coach'), { do: 'snap', name: 'S16' }, { do: 'switch', id: 'peanut' }, playV('talkto', 'mousehole')],
    expect: {
      said: ["PFFF! … My whistle! It's broken!", 'Nobody stops! We need a REFEREE!', 'A BIG, LOUD referee!', 'numberseven|Squeak. (Big and loud… PEANUT!)', "Toot. (Mice in there. I'm not going IN.)", 'Toot! (But I can toot IN!)', 'peanut|TOOOOOOOOT!', 'The REFEREE!', 'Sorry, referee!'],
      snaps: { S16: { flags: { c4RefNeeded: true }, row: ['R16', 'R16 R24'] } },
      room: 'bedroom', active: 'peanut', flags: { c4Whistle: true }, row: ['R24', 'R17 R24'],
    },
  },
  {
    id: 'M10', step: 10, who: 'S',
    // S20 sets once:c4BallTold first (§6.18): the turn's rest has played once it is set and nothing runs.
    do: [{ do: 'switch', id: 'numberseven' }, playV('talkto', 'coach'), { do: 'pick', text: 'Squeak. (No. I want your purple ball.)' }, { do: 'isOpen', key: 'c4Ball' }, { do: 'snap', name: 'S19' }, { do: 'turn', key: 'c4Ball', target: 'score', until: 'once:c4BallTold' }],
    expect: {
      said: ['Number Seven! THE Number Seven! Do you want to play for Mice United?', 'Squeak. (No. I want your purple ball.)', 'The ball? After the final! The winners get a prize!', "Our ball? It rolls funny. It's a SAUSAGE!", 'We need a NEW ball. SMALL and ROUND.', 'And BLUE, please! Blue is our colour!', 'See? SAUSAGE.', 'Squeak! (OK!)'],
      turns: { c4Ball: true },
      snaps: { S19: { flags: { c4BallWanted: true }, row: ['R18', 'R18 R24'] } },
      room: 'mousetown', active: 'numberseven', row: ['R18', 'R18 R24'],
      check: (r, ok) => {
        const i = r.lines.findIndex((l) => l.text === 'Squeak. (Seven and seven. MY number!)');
        const j = r.lines.findIndex((l) => l.text === 'We need a NEW ball. SMALL and ROUND.');
        ok("S20 is the turn's rest: it comes after the click's own line (the score)", i >= 0 && j > i, `score line at ${i}, S20 at ${j}`);
      },
    },
  },
  {
    id: 'M11', step: 11, who: 'P',
    do: [{ do: 'switch', id: 'peanut' }, playV('use', 'underbed', { go: 'underbed' }), { do: 'snap', name: 'under' }, playV('pickup', 'marble'), playV('use', 'hole', { item: 'marble' })],
    expect: {
      said: ['Toot! (In my trunk!)', 'Toot! (Quick! Before a mouse comes!)', 'A BLUE BALL!'],
      snaps: { under: { room: 'underbed', strip: { peanut: 'peanut-big-rider', numberseven: 'seven-big' }, row: ['R18', 'R18 R24'] } },
      room: 'underbed', active: 'peanut', flags: { c4MarbleIn: true }, inv: { peanut: [] }, row: ['R24', 'R19 R24'],
    },
  },
  {
    id: 'M12', step: 12, who: 'S',
    // The signs of Mouse Town on Seven's way left (§2.5): the scoreboard, the bus stop, DON'T RUN!, the Green Lift.
    do: [
      { do: 'switch', id: 'numberseven' }, playV('talkto', 'coach'), { do: 'snap', name: 'D6' }, { do: 'pick', text: 'Squeak! (I kick RIGHT!)' }, { do: 'snap', name: 'D7' }, { do: 'pick', text: 'Squeak! (The purple sausage, please.)' },
      playV('lookat', 'score'), playV('lookat', 'bus'), playV('lookat', 'dontrun'), playV('lookat', 'lift'), playSign('score87'), playSign('bus'), playSign('dontrun'), playSign('lift'),
    ],
    expect: {
      said: ["A ROUND ball! A BLUE ball! Let's play!", 'PENALTY! Number Seven, YOU kick!', 'Squeak! (I kick RIGHT!)', 'GOAAAL!', 'Squeak! (RIGHT is right!)', 'Number Seven! The BEST! What do you want?', 'Squeak! (The purple sausage, please.)', 'The sausage? It rolls funny. Take it!', "Squeak! (Grandpa's capsule! For KIT!)", 'Squeak! (Eight! Thanks to ME!)', 'Squeak. (The bus is a matchbox. It never comes.)', 'Squeak. (And every mouse here runs.)', 'Squeak! (The plant! The mice ride on it!)'],
      signs: ['score87', 'bus', 'dontrun', 'lift'],
      snaps: { D6: { flags: { c4FinalPlayed: true, c4Goal: false }, row: ['R20', 'R20 R24'] }, D7: { flags: { c4Goal: true, c4MatchWon: false }, row: ['R21', 'R21 R24'] } },
      room: 'mousetown', active: 'numberseven', flags: { c4MatchWon: true }, inv: { numberseven: ['xxl'] }, row: ['R22', 'R22 R24'],
    },
  },
  {
    id: 'M13', step: 13, who: 'S→K→P',
    do: [
      playV('use', 'atticstairs', { go: 'attic' }), { do: 'give', item: 'xxl', to: 'player' }, { do: 'snap', name: 'toKit' },
      { do: 'switch', id: 'player' }, playV('use', 'hatch', { go: 'bedroom' }), { do: 'switch', id: 'peanut' }, playV('use', 'out', { go: 'bedroom' }),
      { do: 'switch', id: 'player' }, { do: 'give', item: 'xxl', to: 'peanut' },
    ],
    expect: {
      said: ["player|Thank you, Seven! You're the BEST.", 'Wanda, this is my grandpa.', 'Your grandpa is so small! Like a Kind!', "Yes. He's very kind.", 'No, a KIND! A child!', "A child? I'm EIGHTY!", 'My capsule! Thank you, Kit!', 'I hold it. ONE drop on it. And PING!', 'ONE drop… The kitchen! It drips there!', 'The kitchen! Yes! All part of my plan!', "Grandpa. You haven't GOT a plan."],
      snaps: { toKit: { room: 'attic', inv: { player: ['peanuts', 'phone', 'xxl'], numberseven: [] }, strip: { numberseven: 'seven' }, row: ['R23', 'R23 R24'] } },
      room: 'bedroom', active: 'player', inv: { player: ['peanuts', 'phone'], peanut: ['xxl'], numberseven: [] }, strip: { peanut: 'peanut-rider-cap' }, row: ['R24', 'R24'],
    },
  },
  {
    id: 'M14', step: 14, who: 'P',
    // Both kitchen turns taken by a Look at the clock (no walk: its hotspot has no approach point).
    do: [
      { do: 'switch', id: 'peanut' }, playV('use', 'door', { go: 'kitchen' }), playV('talkto', 'grandma'), { do: 'pick', text: 'Toot! (Grandma! Grandpa is here!)' }, ...PLAY_D9,
      { do: 'isOpen', key: 'c4Reunion' }, { do: 'snap', name: 'S29' }, { do: 'turn', key: 'c4Reunion', target: 'clock', until: 'c4GrandmaKnows' },
      { do: 'isOpen', key: 'c4JobsCall' }, { do: 'snap', name: 'S30' }, { do: 'turn', key: 'c4JobsCall', target: 'clock', until: 'c4Jobs' }, playToast('jobs'),
    ],
    expect: {
      said: ['Wheee! … Again! AGAIN!', 'Look! The plant! In the KITCHEN!', 'Oh no! Grandma and her BIG watering can!', 'Toot! (Grandma! Grandpa is here!)', 'Toot? … You want TEA! Of course, dear!', 'No, Peanut! A CODE!', 'ONE toot: YES. TWO toots: NO.', 'Is it about Kit?', 'Is it about… Grandpa?', 'Is Grandpa in India?', 'Is he… HERE?', 'Is he… ON you?!', "GRANDPA?! You're TINY!", "Hello, love! I'm your present, too!", 'We need ONE drop. From that leaf!', 'But first: a party! Grandpa is HOME!', 'Kit, the table, please!', "Peanut, blow the dust off Grandpa's chair!", 'Seven, the napkins… not the CHEESE, Seven!'],
      turns: { c4Reunion: true, c4JobsCall: true },
      snaps: { S29: { flags: { c4CodeOn: true, c4GrandmaSaw: true }, row: ['R25', 'R25'] }, S30: { flags: { c4GrandmaKnows: true, c4Jobs: false }, row: ['R26', 'R26'] } },
      room: 'kitchen', active: 'peanut', flags: { c4Jobs: true }, row: ['R28', 'R27 R28 R29'],
    },
  },
  {
    id: 'M15', step: 15, who: 'K+P+S',
    do: [
      { do: 'switch', id: 'peanut', ifNeeded: true }, playV('use', 'gchair'), { do: 'snap', name: 'J2' },
      { do: 'switch', id: 'player' }, { do: 'goto', room: 'kitchen' }, playV('pickup', 'plates4'), { do: 'snap', name: 'J1' },
      { do: 'switch', id: 'numberseven' }, { do: 'goto', room: 'kitchen' }, playV('pickup', 'partybox'), { do: 'still' },
    ],
    expect: {
      said: ['A-a-a-TOOT! (Dust!)', 'ACHOO!', 'Plates. Cups. And a VERY small cup!', 'Squeak! (Napkins… napkins… CHEESE!)', 'Everybody is here! Now: the drop!', 'Peanut, UNDER the leaf! Seven, ON the leaf!'],
      snaps: { J2: { flags: { c4Chair: true }, row: ['R27', 'R27 R29'] }, J1: { flags: { c4Table: true }, row: ['R29', 'R29'] } },
      // J4 parks Peanut and Seven (§6.27: Peanut at his kitchen spot, Seven at LEAF_FOOT); Kit is back at her own spot since J1. Once they all stand still: R30.
      room: 'kitchen', active: 'numberseven', rooms: { player: 'kitchen', peanut: 'kitchen', numberseven: 'kitchen' }, flags: { c4Napkins: true, c4UnderLeaf: false }, at: { player: playAtSpot('kitKitchen'), peanut: playAtSpot('peanutKitchen'), numberseven: playAtSpot('leafFoot') }, row: ['R30', 'R30'],
      check: (r, ok, ctx, warn) => {
        // G1: J4 hands control back while Peanut still walks from Grandpa's chair to his spot, past UNDER, and
        // underLeafPoll mirrors c4UnderLeaf from his live place (§4.4 allows that): the row is R31 for a moment.
        const flips = r.flagNotes.filter((n) => n.f === 'c4UnderLeaf');
        if (flips.some((n) => n.v)) warn('J4 (G1): c4UnderLeaf was set on the way while Peanut walked past UNDER to his spot (the row R31 for a moment); §4.4 mirrors his live place, so it is noted, not failed', JSON.stringify(flips));
        // J4 stages the team in the picture (stageKitchen: every member inside x 340–940).
        const xs = ['player', 'peanut', 'numberseven'].map((id) => [id, playAt(r.end, id)]);
        ok('J4: the whole team in the kitchen, inside x 340–940', xs.every(([, p]) => p && p.x >= 340 && p.x <= 940), JSON.stringify(xs));
      },
    },
  },
  {
    id: 'M16', step: 16, who: 'P+S',
    // c4PresentCall and c4Book taken by a Look at the clock; c4Hook left alone: F3 comes after TURN_MS of control (§6.33).
    do: [
      { do: 'switch', id: 'peanut' }, { do: 'click', target: 'dropshine' }, { do: 'snap', name: 'under' },
      { do: 'switch', id: 'numberseven' }, playV('use', 'pipe4'), { do: 'isOpen', key: 'c4PresentCall' }, { do: 'snap', name: 'F1' },
      { do: 'turn', key: 'c4PresentCall', target: 'clock', until: 'c4Present' }, { do: 'isOpen', key: 'c4Book' }, { do: 'snap', name: 'F2a' },
      { do: 'turn', key: 'c4Book', target: 'clock', until: 'c4BookShown' }, playSign('page7'), { do: 'isOpen', key: 'c4Hook' }, { do: 'snap', name: 'F2b' },
      { do: 'turnWait', key: 'c4Hook', until: 'chapter4Done' },
    ],
    expect: {
      said: ['Now we need… somebody ON the leaf!', 'Toot?! (A MOUSE! On the leaf!)', 'ONE drop! Perfect!', 'Ta-daaa! Grandpa. Normal size!', 'Welcome home, dear!', 'First: YOUR taxi money, Peanut!', 'And now: your present, Kit!', 'English for… ELEPHANTS?', "It's for Peanut!", 'Toot! (I can READ! At ONE WEEK old!)', 'NO MORE WATER!', 'And a THOUSAND drops?', 'TO BE CONTINUED…'],
      turns: { c4PresentCall: true, c4Book: true, c4Hook: true },
      signs: ['page7'],
      snaps: {
        under: { flags: { c4UnderLeaf: true }, at: { peanut: playAtSpot('under') }, row: ['R31', 'R31'] },
        // F1: Peanut gallops to his parking spot, Seven hops down to LEAF_FOOT; Grandpa no longer rides.
        F1: { flags: { c4Grown: true }, at: { peanut: playAtSpot('peanutKitchen'), numberseven: playAtSpot('leafFoot').slice(0, 2) }, inv: { peanut: [] }, strip: { player: 'kit-tie-scarf', peanut: 'peanut', numberseven: 'seven' }, row: ['R32', 'R32'] },
        F2a: { flags: { c4Present: true, c4BookShown: false }, row: ['R32', 'R32'] },
        F2b: { flags: { c4BookShown: true, chapter4Done: false }, row: ['R33', 'R33'] },
      },
      room: 'kitchen', flags: { chapter4Done: true }, party: ['player', 'peanut', 'numberseven'], row: ['ALL', ''],
    },
  },
];
/** The main order's two jobs: §4.2 steps 1–12, and 13–16 from PLAY_B_START. */
const PLAY_MAIN_A = PLAY_MAIN.slice(0, 12);
const PLAY_MAIN_B = PLAY_MAIN.slice(12);
const playMain = (id) => {
  const s = PLAY_MAIN.find((x) => x.id === id);
  if (!s) throw new Error(`no main step ${id}`);
  return s;
};
/** A main step reused in another order: its literal rows dropped (the §4.3
 *  model still checks every snapshot), and its own expectations kept. */
const playReuse = (id) => {
  const s = playMain(id);
  const strip = (o) => {
    const c = { ...o };
    delete c.row;
    return c;
  };
  return { ...s, expect: { ...strip(s.expect), snaps: Object.fromEntries(Object.entries(s.expect.snaps ?? {}).map(([k, v]) => [k, strip(v)])) } };
};

// ---- the runner and its checks -------------------------------------------------------------------

/** Check one snapshot: the models (row, strip) and the step's expectations. */
function playCheckSnap(tab, label, sn, want, ctx) {
  if (!sn) return tab.ok(`${label}: a snapshot`, false, 'none taken');
  const p = sn.party, bad = [];
  // §4.3: the row for the active member, and every open row.
  const m = playModelRow(sn);
  tab.ok(`${label}: the row (§4.3 model) is ${m.id}${m.who ? ` (${m.who}'s)` : ''}, open [${m.open.join(' ')}]`, sn.row.id === m.id && sn.row.open.join(' ') === m.open.join(' ') && (!m.who || sn.row.who === m.who), `the game: ${sn.row.id} (${sn.row.who}), open [${sn.row.open.join(' ')}]`);
  if (want.row) tab.ok(`${label}: the row is ${want.row[0]}, open [${want.row[1]}] (the table)`, sn.row.id === want.row[0] && sn.row.open.join(' ') === want.row[1], `the game: ${sn.row.id}, open [${sn.row.open.join(' ')}]`);
  // §5.3 and E3: the strip — shown for two or more, in party order, the active one framed, every picture its member's portrait and inside its 46 px box; and each member's texture set the one of §5.3.
  const st = sn.strip, multi = p.party.length >= 2;
  const stripBad = [];
  if (st.visible !== multi) stripBad.push(`visible ${st.visible} with ${p.party.length} members`);
  if (multi) {
    if (st.members.map((x) => x.id).join() !== p.party.join()) stripBad.push(`order ${st.members.map((x) => x.id).join()}`);
    for (const x of st.members) {
      const model = playModelSet(x.id, sn), want1 = want.strip?.[x.id] ?? model;
      if (x.texture !== PORTRAIT[x.id]) stripBad.push(`${x.id}: the picture ${x.texture}, not ${PORTRAIT[x.id]}`);
      if (x.set !== model) stripBad.push(`${x.id}: the set ${x.set}, §5.3 says ${model}`);
      if (x.set !== want1) stripBad.push(`${x.id}: the set ${x.set}, the table says ${want1}`);
      if (!x.fits || x.box.w !== 46 || x.box.h !== 46) stripBad.push(`${x.id}: picture ${JSON.stringify(x.icon)} in box ${JSON.stringify(x.box)}`);
      if (x.highlighted !== (x.id === p.active)) stripBad.push(`${x.id}: framed ${x.highlighted}`);
    }
  }
  if (multi || want.strip) {
    tab.ok(`${label}: the strip — ${multi ? st.members.map((x) => `${x.id} ${x.texture} (${x.set})`).join(', ') + ', each inside its 46 px box, the active one framed' : 'not shown (a party of one)'}`, stripBad.length === 0, stripBad.join('; '));
  } else if (st.visible) tab.ok(`${label}: no strip for a party of one`, false, JSON.stringify(st));
  // The state the table names.
  if (want.room && sn.room !== want.room) bad.push(`room ${sn.room}, not ${want.room}`);
  if (want.active && p.active !== want.active) bad.push(`active ${p.active}, not ${want.active}`);
  if (want.party && p.party.join() !== want.party.join()) bad.push(`party [${p.party}], not [${want.party}]`);
  for (const [k, v] of Object.entries(want.flags ?? {})) if (!!sn.flags[k] !== v) bad.push(`${k} ${sn.flags[k]}`);
  for (const [id, v] of Object.entries(want.rooms ?? {})) if (p.chars[id]?.room !== v) bad.push(`${id} in the ${p.chars[id]?.room}, not the ${v}`);
  for (const [id, v] of Object.entries(want.inv ?? {})) if (playSorted(p.chars[id]?.inventory) !== playSorted(v)) bad.push(`${id} holds [${p.chars[id]?.inventory}], not [${v}]`);
  for (const [id, [x, y, facing]] of Object.entries(want.at ?? {})) {
    const a = playAt(sn, id);
    if (!a || Math.abs(a.x - x) > 2 || Math.abs(a.y - y) > 2 || (facing && a.facing !== facing)) bad.push(`${id} at ${a ? `${a.x},${a.y} ${a.facing}` : 'nowhere'}, not ${x},${y}${facing ? ' ' + facing : ''}`);
  }
  const named = ['room', 'active', 'party', 'flags', 'rooms', 'inv', 'at'].filter((k) => want[k] && (typeof want[k] !== 'object' || Object.keys(want[k]).length));
  if (named.length) tab.ok(`${label}: ${named.map((k) => (k === 'flags' ? Object.entries(want.flags).map(([f, v]) => (v ? f : `!${f}`)).join(' ') : k === 'room' ? `in the ${want.room}` : k === 'active' ? `${want.active} active` : k)).join(', ')}`, bad.length === 0, bad.join('; '));
  if (ctx) ctx.snaps++;
}

/** The lines `want` (texts, or 'who|text') in this order among `lines`: null, or the first one missing. */
function playMissing(lines, want) {
  let i = 0;
  for (const w of want) {
    const bar = w.indexOf('|');
    const who = bar > 0 && !w.startsWith('"') ? w.slice(0, bar) : null, text = who ? w.slice(bar + 1) : w;
    const j = lines.findIndex((l, k) => k >= i && l.text === text && (!who || l.who === who));
    if (j < 0) return w;
    i = j + 1;
  }
  return null;
}

/** How a step came to the turn `key`: taken by a click ('turn'), left to run out ('turnWait'), or only looked at. */
const playTurnKind = (step, key) => step.do.find((a) => a.key === key && (a.do === 'turn' || a.do === 'turnWait'))?.do ?? 'isOpen';

/** §6.33 from the notes, for every turn a step took or left alone: taken by
 *  a click — the click's own action over within TURN_MS (else it would get
 *  a fresh turn) and the rest starting within PLAY_TAKEN_MS of it (once the
 *  click has played out, not by the clock); left alone — the rest after
 *  TURN_MS of control (the ambient's poll and TURN_AFTER_MS on top), or,
 *  for a turn the step names `restless`, no rest at all and the turn closed. */
function playTurnChecks(tab, L, step, r) {
  const restless = step.expect?.restless ?? [];
  for (const [k, t] of Object.entries(r.times)) {
    if (t.error) {
      tab.ok(`${L}: the turn ${k}: its time line in the notes`, false, t.error);
      continue;
    }
    if (t.clicked) {
      tab.ok(
        `${L}: the turn ${k} taken by the click (§6.33): the click's own action over within TURN_MS (${TURN_MS} ms), the rest starting within ${PLAY_TAKEN_MS} ms after it`,
        t.action <= TURN_MS && t.after !== null && t.after <= PLAY_TAKEN_MS,
        `the click's action ${t.action} ms, the rest (${t.rest}) ${t.after} ms after it`
      );
    } else if (restless.includes(k)) {
      tab.ok(`${L}: the turn ${k} left alone has no rest (§6.33): ${(t.control / 1000).toFixed(1)} s of control and nothing came, the turn closed`, t.rest === null && t.control >= TURN_MS && r.turnsAfter[k] === false, `rest ${t.rest}, control ${t.control} ms, still open ${r.turnsAfter[k]}`);
    } else {
      tab.ok(
        `${L}: the turn ${k} left alone (§6.33): its rest after TURN_MS (${TURN_MS} ms) of control, within ${TURN_MS - 100}–${TURN_MS + PLAY_TAKEN_MS} ms`,
        t.rest !== null && t.control >= TURN_MS - 100 && t.control <= TURN_MS + PLAY_TAKEN_MS && r.turnsAfter[k] === false,
        `the rest (${t.rest}) after ${t.control} ms of control; the turn still open afterwards: ${r.turnsAfter[k]}`
      );
    }
  }
}

/** Run steps in the page one by one and check each. */
async function playSteps(tab, ctx, steps) {
  for (const step of steps) {
    const t0 = Date.now();
    let r;
    try {
      r = await tab.inPage((s) => window.__t.play.run(s), { id: step.id, actions: step.do, flags: PLAY_FLAGS });
    } catch (err) {
      throw new Error(`${step.id} (step ${step.step}): ${String(err?.message ?? err).replace(/^page\.evaluate: (Error: )?/, '')}`);
    }
    const L = `${step.id} (§4.2 step ${step.step}, ${step.who})`;
    const ex = step.expect ?? {};
    // A click whose exit never came (the review's P5): the evidence, and the step clicked once more.
    for (const x of r.lost) tab.warn(`${L}: a lost click — ${x.what}: 10 s of control in the ${x.room} and no exit; clicked again`, JSON.stringify(x));
    if (ex.said) {
      const miss = playMissing(r.lines, ex.said);
      tab.ok(`${L}: ${ex.said.length} lines in order, "${ex.said[0].replace(/^\w+\|/, '')}" … "${ex.said[ex.said.length - 1].replace(/^\w+\|/, '')}"`, miss === null, miss ? `missing "${miss}"; heard: ${r.lines.map((l) => `${l.who}: ${l.text}`).join(' | ')}` : '');
    }
    for (const n of ex.notSaid ?? []) tab.ok(`${L}: not said "${n}"`, !r.lines.some((l) => l.text === n), r.lines.map((l) => l.text).join(' | '));
    for (const n of ex.noToasts ?? []) tab.ok(`${L}: no toast "${n}"`, !r.toasts.some((x) => x.text === n), r.toasts.map((x) => x.text).join(' | '));
    for (const [k, v] of Object.entries(ex.turns ?? {})) {
      const kind = playTurnKind(step, k);
      const how = kind === 'turn' ? 'when the click took it' : kind === 'turnWait' ? 'when it was left to run out' : 'when the step came to it';
      tab.ok(`${L}: the turn ${k} ${v ? `open ${how}` : 'not given'}`, (r.turns[k] ?? null) === v, `turnOpen: ${r.turns[k]}`);
    }
    playTurnChecks(tab, L, step, r);
    for (const name of ex.signs ?? []) {
      const [en, de] = PLAY_SIGNS[name], s = r.signs.find((x) => x.name === name);
      const shown = ctx.gloss ? `${en}\n${de}` : en;
      tab.ok(`${L}: the sign "${en}" a toast with its German "${de}"${ctx.gloss ? ', both on screen (German help on)' : ''}`, !!s && s.text === en && s.de === de && s.shown === shown, s ? `German ${JSON.stringify(s.de)}, on screen ${JSON.stringify(s.shown)}` : 'no such toast');
    }
    for (const s of r.signs.filter((x) => PLAY_TOASTS[x.name])) {
      tab.ok(`${L}: the toast "${s.text}" (${s.name}) with its German${ctx.gloss ? ' on screen' : ''}`, !!s.de && !s.noGerman && s.shown === (ctx.gloss ? `${s.text}\n${s.de}` : s.text), `German ${JSON.stringify(s.de)}, on screen ${JSON.stringify(s.shown)}`);
    }
    for (const [name, want] of Object.entries(ex.snaps ?? {})) playCheckSnap(tab, `${L} at ${name}`, r.snaps[name], want, ctx);
    for (const [name, sn] of Object.entries(r.snaps)) if (!ex.snaps?.[name]) playCheckSnap(tab, `${L} at ${name}`, sn, {}, ctx);
    playCheckSnap(tab, `${L}, after`, r.end, ex, ctx);
    if (ex.check) ex.check(r, (label, good, extra) => tab.ok(`${L}: ${label}`, good, extra), ctx, (label, extra) => tab.warn(`${L}: ${label}`, extra));
    ctx.switches.push(...r.switches);
    ctx.prev = r;
    ctx.steps.push(`${step.id} ${Math.round((Date.now() - t0) / 1000)} s`);
  }
}

/** A job's context; its end checks the switches: alternating between the two ways (`both`: each way used). */
const playCtx = (gloss = false) => ({ gloss, switches: [], steps: [], snaps: 0, prev: null });
function playEnd(tab, ctx, { both = true } = {}) {
  const by = ctx.switches.map((s) => s.by);
  tab.ok(`${by.length} switches, by portrait and by number key in turn (${by.filter((b) => b === 'portrait').length} portrait clicks, ${by.filter((b) => b === 'key').length} keys)`, by.length >= (both ? 2 : 1) && by.every((b, i) => b === (i % 2 ? 'key' : 'portrait')), ctx.switches.map((s) => `${s.id} by ${s.by}`).join(', '));
  console.log(`  (${tab.name}: ${ctx.steps.join(', ')}; ${ctx.snaps} snapshots checked)`);
}

/** tab.start (`target`: a dev scene, or null for New Game), once more if it
 *  fails: on a loaded machine the page's test hooks can be later than the
 *  harness waits (a warning, not a failure; a second failure fails the job). */
async function playTabStart(tab, target = null) {
  try {
    await tab.start(target);
  } catch (err) {
    tab.warn(`the start ${target ? `at ${target}` : '(New Game)'} failed, tried once more`, String(err?.message ?? err));
    await tab.start(target);
  }
}

/** A fresh tab at `dev` with every chapter-4 once key switched back on (as
 *  a playthrough has them there): `flags` on top. */
async function playStart(tab, dev, flags = [], more = {}) {
  await playTabStart(tab, dev);
  await tab.jump({ id: `play-${dev}`, from: dev, flags: ['C4_FRESH', ...flags], ...more });
}

// ---- the jobs ------------------------------------------------------------------------------------

// ---- the parcel's close-up (§6.2, §6.3) ----
/** What playCloseup looks at: its line, and where Kit says it. */
const CLOSEUP_LOOKS = {
  shelf: { line: 'My shelf: books, a football and my elephants.', x: 640 },
  mousehole: { line: 'The mouse hole. Mice only.', x: 360 },
};
/** Open the parcel, Look at `target` in the turn c4Jump, then S3: what the
 *  picture shows meanwhile, read every frame. */
const playCloseup = (tab, target, help) =>
  tab.inPage(
    async ({ target, help, line }) => {
      const T = window.__t, e = window.__engine;
      await T.jump({ id: `closeup-${target}`, from: 'c4-parcel', flags: ['C4_FRESH'] });
      if (e.glossOn !== help) T.key('G');
      const cam = () => e.roomScene.cameras.main;
      const who = (id) => e.roomScene.actors.get(id);
      const r = (n) => Math.round(n);
      /** Feet and hat of `id` against the picture. */
      const seen = (id) => {
        const a = who(id), v = cam().worldView, top = a.sprite.getBounds().top;
        return { x: r(a.x), y: r(a.y), view: [r(v.x), r(v.y), r(v.right), r(v.bottom)], zoom: cam().zoom, inX: a.x > v.x && a.x < v.right, feetInY: a.y > v.y && a.y < v.bottom, headInY: top + 10 > v.y && top + 10 < v.bottom };
      };
      const res = { help: e.glossOn, out: null, kitX: [], look: null, wheee: null, leap: null, arm: null, text: null };
      const m = T.mark();
      let on = true;
      const watch = (async () => {
        let turn = false;
        while (on) {
          await T.frame();
          const lost = !!e.state.getFlag('c4GrandpaLost');
          const g = who('tinygrandpa');
          // His first line with its German row against his hat (a text's box ends 2 px of outline below its letters).
          if (!res.text && g?.speech && T.said("SURPRISE! I'm your present!", m.lines)) {
            const low = [g.speech, g.speechGloss].filter((o) => o?.visible !== false && o).map((o) => o.getBounds().bottom);
            res.text = { rows: low.length, bottom: r(Math.max(...low) - 2), hat: r(g.sprite.getBounds().top), waves: g.sprite.anims.currentAnim?.key ?? null };
          }
          if (!lost) {
            turn ||= !!e.state.getFlag('c4ParcelOpen') && T.settled();
            if (!turn) continue;
            const k = seen('player');
            res.kitX.push(k.x);
            if (!k.inX || !k.headInY || k.zoom !== 2.5) res.out ??= k;
            if (!res.look && T.said(line, m.lines)) res.look = k.x;
          } else {
            if (!res.wheee && T.said('And now… the BED! Wheee!', m.lines)) res.wheee = seen('tinygrandpa');
            if (!res.leap && res.wheee && g.x > 0 && Math.hypot(g.x - res.wheee.x, g.y - res.wheee.y) > 3) res.leap = seen('tinygrandpa');
            if (!res.arm && T.said('My arm is too short…', m.lines)) res.arm = { x: r(who('player').x), y: r(who('player').y), pose: who('player').sprite.anims.currentAnim?.key ?? null };
          }
        }
      })();
      try {
        await T.act('open', null, 'parcel');
        await T.act('lookat', null, target);
        await T.must(() => T.said('My arm is too short…', m.lines), 'S3 never came to "My arm is too short…"', { ms: 90000, skip: true });
        await T.must(() => T.settled(), 'S3 never ended', { ms: 60000, skip: true });
      } finally {
        on = false;
        await watch;
        if (e.glossOn) T.key('G');
      }
      const c = cam();
      return { ...res, kitX: [Math.min(...res.kitX), Math.max(...res.kitX)], end: { zoom: c.zoom, scroll: [r(c.scrollX), r(c.scrollY)], pose: who('player').sprite.anims.currentAnim?.key ?? null } };
    },
    { target, help, line: CLOSEUP_LOOKS[target].line }
  );

const PLAY_JOBS = [
  {
    // §6.2, §6.3: the close-up on the parcel holds through the turn c4Jump
    // whatever is clicked in it (the shelf and the mouse hole lie beyond its
    // edges), Grandpa is in it when he says "Wheee!", and the view is open
    // before he leaps.
    name: 'play-closeup',
    run: async (tab) => {
      await playTabStart(tab, 'c4-parcel');
      for (const [target, help] of [['shelf', false], ['mousehole', true]]) {
        const r = await playCloseup(tab, target, help);
        const what = `(Look at the ${target}, German help ${help ? 'on' : 'off'})`;
        tab.ok(`S2: Grandpa's line${help ? ' and its German row end' : ' ends'} above his hat ${what}`, r.help === help && r.text?.rows === (help ? 2 : 1) && r.text.bottom <= r.text.hat, JSON.stringify(r.text));
        tab.ok(`S2: he waves at his first line ${what}`, /-wave/.test(r.text?.waves ?? ''), r.text?.waves);
        tab.ok(`the turn c4Jump: Kit goes and looks at it, she and the close-up stay in place ${what}`, !r.out && Math.abs((r.look ?? 0) - CLOSEUP_LOOKS[target].x) < 4, `${JSON.stringify(r.out)}, Kit says its line at x ${r.look}, was at x ${r.kitX.join('–')}`);
        tab.ok(`S3: Grandpa is in the picture at "And now… the BED! Wheee!" ${what}`, !!r.wheee && r.wheee.inX && r.wheee.feetInY && r.wheee.headInY && r.wheee.zoom === 2.5, JSON.stringify(r.wheee));
        tab.ok(`S3: the whole room shows when he leaps ${what}`, r.leap?.zoom === 1 && r.leap.inX && r.leap.feetInY, JSON.stringify(r.leap));
        tab.ok(`S3: Kit kneels at the gap for "My arm is too short…", then stands up ${what}`, !!r.arm && Math.hypot(r.arm.x - 150, r.arm.y - 420) < 4 && /-crouch/.test(r.arm.pose ?? '') && !/-crouch/.test(r.end.pose ?? '') && r.end.zoom === 1, `${JSON.stringify(r.arm)}, ${JSON.stringify(r.end)}`);
      }
    },
  },
  {
    // §9.10.1: the seam from chapter 3's roof (the dev scene c4-seam is §9.5's
    // chapter-3 end state: chapter3Done, Kit alone on the roof), a chapter-3
    // save, New Game.
    name: 'play-seam',
    run: async (tab) => {
      // c4-seam: chapter 3's end on the roof. A Look as before, then the engine's own quick save (F5).
      await playTabStart(tab, 'c4-seam');
      const r0 = await tab.inPage(async () => {
        const T = window.__t, E = window.__engine;
        const m = T.mark();
        await T.act('lookat', null, 'plantroof');
        const look = T.since(m).lines.map((l) => l.text);
        const w0 = E.listSaves()[0]?.when ?? null;
        T.key('F5');
        await T.must(() => (E.listSaves()[0]?.when ?? null) !== w0, 'F5 saved nothing', { ms: 5000 });
        return { look, save: E.listSaves()[0], party: T.partyState(), strip: T.strip(), c4: E.state.getFlag('c4Started') ?? null, ch3: E.state.getFlag('chapter3Done') ?? null };
      });
      tab.ok("c4-seam: chapter 3's end on the roof — Kit alone, no strip, chapter3Done, not c4Started", r0.party.room === 'roof' && r0.party.party.join() === 'player' && !r0.strip.visible && r0.ch3 === true && !r0.c4, JSON.stringify({ room: r0.party.room, party: r0.party.party, strip: r0.strip.visible, ch3: r0.ch3, c4: r0.c4 }));
      tab.ok('F5 on the roof: the quick slot holds the chapter-3 state (the engine\'s own save)', r0.save?.slot === 0 && /roof/i.test(r0.save?.room ?? ''), JSON.stringify(r0.save));

      // The seam (§6.1): Open + the round window through the UI. The opening plays, then the turn c4Open (§6.33).
      const r1 = await tab.inPage(async () => {
        const T = window.__t, E = window.__engine;
        const c2 = await T.playLive('c2.ts');
        const m = T.mark();
        await T.act('open', null, 'roundwindow', { wait: false });
        // The turn's life, frame by frame (busy, open, room, the player's actions): the failure's evidence.
        const trace = [];
        let last = '';
        await T.must(() => {
          const k = `${E.busy ? 'busy' : 'idle'} ${c2.turnOpen(E.makeContext(), 'c4Open') ? 'open' : 'none'} ${E.state.currentRoom} acts ${E.playerActs}`;
          if (k !== last) trace.push(`${Math.round(T.now())} ${(last = k)}`);
          return T.said('Toot?', m.lines) && T.settled();
        }, 'the opening never ended', { ms: 180000, skip: true });
        const turn = await T.playTurnOpen('c4Open');
        const out = { turn, trace, lines: T.since(m).lines.map((l) => ({ who: l.who, text: l.text, room: l.room })), notes: T.since(m).notes.filter((n) => n.k === 'flag' || n.k === 'text' || n.k === 'room').map((n) => ({ k: n.k, f: n.f, text: n.text, room: n.room })), party: T.partyState(), strip: T.strip(), row: await T.playRow(), c4: !!E.state.getFlag('c4Started') };
        // No rest: TURN_MS of control later nothing has started, the parcel still shut.
        const m2 = T.mark();
        await T.wait(7500);
        out.after = { lines: T.since(m2).lines.map((l) => l.text), busy: E.busy, open: !!E.state.getFlag('c4ParcelOpen'), turn: await T.playTurnOpen('c4Open') };
        return out;
      });
      const want1 = ['Shhh! … Chapter four? … OK. NOW!', 'JUST ADD WATER!\nChapter 4: A Very Small Grandpa', "Monday. Four o'clock.", 'player|A parcel! From India!', "player|From Grandpa! … And it's got HOLES!", 'peanutonkit|Toot?'];
      const miss1 = playMissing(r1.lines, want1);
      tab.ok('the round window opened (Open + the hotspot): the opening — the line, the title card, the time card, two lines of Kit, Peanut\'s "Toot?"', miss1 === null, miss1 ? `missing "${miss1}"; heard: ${r1.lines.map((l) => `${l.who}: ${l.text}`).join(' | ')}` : '');
      const iFlag = r1.notes.findIndex((n) => n.k === 'flag' && n.f === 'c4Started'), iCard = r1.notes.findIndex((n) => n.k === 'text' && /^JUST ADD WATER/.test(n.text ?? ''));
      tab.ok('c4Started is set first (before the title card)', iFlag >= 0 && iCard > iFlag, `flag note ${iFlag}, card note ${iCard}`);
      const k1 = r1.party.chars.player;
      tab.ok("after the opening: the bedroom, Kit alone at the desk (470,400) facing up with the phone, Peanut and the peanuts; no strip; row R1", r1.c4 && r1.party.room === 'bedroom' && r1.party.party.join() === 'player' && near(k1.live, { x: 470, y: 400 }) && k1.live.facing === 'up' && playSorted(k1.inventory) === playSorted(['phone', 'peanut', 'peanuts']) && !r1.strip.visible && r1.row.id === 'R1', JSON.stringify({ room: r1.party.room, party: r1.party.party, kit: k1, strip: r1.strip.visible, row: r1.row }));
      tab.ok('the opening ends with the turn c4Open open', r1.turn === true, `turnOpen: ${r1.turn}; ${r1.trace.join(' / ')}`);
      tab.ok('c4Open has no rest: 7.5 s of control later nothing has played, the parcel is shut', r1.after.lines.length === 0 && !r1.after.busy && !r1.after.open, JSON.stringify(r1.after));

      // F9: the chapter-3 save loads on the roof and plays as before — the Look, and the seam's nudge (§1.3) after 25 s without a click.
      const r2 = await tab.inPage(async (NUDGE) => {
        const T = window.__t, E = window.__engine;
        const pre = E.state;
        T.key('F9');
        await T.must(() => E.state !== pre && E.roomScene.roomDef?.id === E.state.currentRoom && !T.fading(), 'F9 loaded nothing', { ms: 30000 });
        await T.quiet(1500);
        const dev = await T.dev();
        const c4 = dev.C4_FLAGS.filter((k) => E.state.getFlag(k));
        const m = T.mark();
        await T.act('lookat', null, 'plantroof');
        const out = { party: T.partyState(), strip: T.strip(), c4, ch3: E.state.getFlag('chapter3Done') ?? null, look: T.since(m).lines.map((l) => l.text) };
        // No click from here: the nudge comes once 25 s have gone by since the Look (the ambient polls every second).
        const m2 = T.mark(), t0 = T.now();
        const came = await T.until(() => T.said(NUDGE, m2.lines) && T.settled(), { ms: 40000 });
        const since = T.since(m2);
        const said = since.notes.find((n) => n.k === 'text' && n.text === NUDGE);
        out.nudge = { came, after: said ? Math.round(said.t - t0) : null, lines: since.lines.filter((l) => l.text !== '▼').map((l) => `${l.who}: ${l.text}`), toasts: since.toasts.map((x) => x.text), acts: since.notes.filter((n) => n.k === 'act').length };
        return out;
      }, PLAY_ROOF_NUDGE);
      const k2 = r2.party.chars.player;
      tab.ok("F9 (the chapter-3 save) from chapter 4: back on chapter 3's roof — Kit alone where she stood, her chapter-3 things, no strip, no chapter-4 flag", r2.party.room === 'roof' && r2.party.party.join() === 'player' && !r2.strip.visible && r2.c4.length === 0 && r2.ch3 === true && near(k2.live, r0.party.chars.player.live) && playSorted(k2.inventory) === playSorted(r0.party.chars.player.inventory), JSON.stringify({ room: r2.party.room, party: r2.party.party, strip: r2.strip.visible, c4: r2.c4, kit: k2 }));
      tab.ok('the loaded roof plays as before (the same Look at the plant)', r2.look.length > 0 && r2.look.join('|') === r0.look.join('|'), `${r0.look.join(' | ')} → ${r2.look.join(' | ')}`);
      // Besides it only the sleeping sprout's snore (chapter 3's roof ambient after the concert).
      const n2 = r2.nudge, other = n2.lines.filter((l) => l !== `player: ${PLAY_ROOF_NUDGE}` && !/^sprout: Zzz/.test(l));
      tab.ok(`the loaded roof's nudge (§1.3): 25 s without a click, then Kit says "${PLAY_ROOF_NUDGE}" — her only line, no other line but the sprout's snore, no toast`, n2.came && n2.acts === 0 && n2.after !== null && n2.after >= 23500 && n2.after <= 27500 && n2.lines.filter((l) => l === `player: ${PLAY_ROOF_NUDGE}`).length === 1 && other.length === 0 && n2.toasts.length === 0, JSON.stringify(n2));
      const r3 = await tab.inPage(async () => {
        const T = window.__t, E = window.__engine;
        const m = T.mark();
        await T.act('use', null, 'roundwindow', { wait: false });
        await T.must(() => E.state.currentRoom === 'bedroom' && T.said('Toot?', m.lines) && T.settled(), 'the opening never ended', { ms: 180000, skip: true });
        return { c4: !!E.state.getFlag('c4Started'), room: E.state.currentRoom, turn: await T.playTurnOpen('c4Open') };
      });
      tab.ok('…and its round window (Use this time) starts chapter 4 again (the bedroom, the turn c4Open)', r3.c4 && r3.room === 'bedroom' && r3.turn === true, JSON.stringify(r3));

      // New Game (the title's click, saves present): chapter 1, Kit alone, no strip; F9 there loads the roof, no strip.
      await playTabStart(tab, null);
      const r4 = await tab.inPage(async () => {
        const T = window.__t, E = window.__engine, s = E.state;
        const out = { room: s.currentRoom, party: [...s.party], strip: T.strip(), flags: ['chapterDone', 'c2Started', 'c3Started', 'c4Started'].filter((k) => s.getFlag(k)), saves: E.listSaves().filter(Boolean).length };
        await T.quiet(1500);
        const pre = E.state;
        T.key('F9');
        await T.must(() => E.state !== pre && E.roomScene.roomDef?.id === E.state.currentRoom && !T.fading(), 'F9 loaded nothing', { ms: 30000 });
        await T.quiet(1000);
        out.load = { room: E.state.currentRoom, party: [...E.state.party], strip: T.strip().visible, c4: !!E.state.getFlag('c4Started') };
        return out;
      });
      tab.ok('New Game (with saves in the tab): chapter 1 — the bedroom, Kit alone, no later chapter begun, no portrait strip', r4.room === 'bedroom' && r4.party.join() === 'player' && r4.flags.length === 0 && !r4.strip.visible && r4.strip.members.length === 0 && r4.saves >= 1, JSON.stringify(r4));
      tab.ok('…and F9 there: the chapter-3 roof, Kit alone, no strip', r4.load.room === 'roof' && r4.load.party.join() === 'player' && !r4.load.strip && !r4.load.c4, JSON.stringify(r4.load));
    },
  },
  {
    // §9.10.2/3: the main order through the real UI, part one — c4-parcel to the match won (§4.2 steps 1–12).
    name: 'play-main-a',
    run: async (tab) => {
      const ctx = playCtx();
      await playStart(tab, 'c4-parcel');
      await playSteps(tab, ctx, PLAY_MAIN_A);
      // Where play-main-b begins: the same chapter-4 flags and once keys, party, rooms and things.
      const diff = await tab.inPage((def) => window.__t.play.seam(def), PLAY_B_START);
      tab.ok("the end of step 12 is play-main-b's start (PLAY_B_START): every chapter-4 flag and once key, the party, the active member, each member's room and things", diff.length === 0, diff.join('; '));
      playEnd(tab, ctx);
    },
  },
  {
    // §9.10.2/3: the main order, part two — from where play-main-a ends (PLAY_B_START) to chapter4Done (§4.2 steps 13–16).
    name: 'play-main-b',
    run: async (tab) => {
      const ctx = playCtx();
      await playTabStart(tab, PLAY_B_START.from);
      await tab.jump(PLAY_B_START);
      await playSteps(tab, ctx, PLAY_MAIN_B);
      playEnd(tab, ctx);
    },
  },
  {
    // §4.1 "3 before 2": the lamp first; S5 then skips its dark lines. c4Switch
    // left to run out while Kit is still active: T0a (§6.33). Joins the main
    // table after its step 3 (Kit active, Peanut under the bed in the light)
    // and plays M4–M5 from there: it stops at the state the main job checks
    // after M5.
    name: 'play-order-3before2',
    run: async (tab) => {
      const ctx = playCtx();
      await playStart(tab, 'c4-lost');
      await playSteps(tab, ctx, [
        {
          id: 'B3', step: 3, who: 'K',
          do: [playV('pickup', 'lamp'), playV('use', 'bed', { item: 'lamp' })],
          expect: { said: ['My elephant lamp. Light for an elephant!', 'Light under the bed! Now I can see… dust.', 'Colours! Thank you, Kit!'], party: ['player'], flags: { c4Lamp: true, c4PeanutFree: false }, at: { player: playAtSpot('kitBedroom') }, inv: { player: ['peanut', 'peanuts'] }, row: ['R3', 'R3'] },
        },
        {
          id: 'B2', step: 2, who: 'K→P',
          do: [
            playV('use', 'bed', { item: 'peanut' }), { do: 'snap', name: 'D1' }, { do: 'pick', text: 'Peanut, go UNDER the bed! Please?' }, { do: 'snap', name: 'join' },
            { do: 'turnWait', key: 'c4Switch', untilText: PLAY_T0A }, playToast('T0'), { do: 'switch', id: 'peanut' }, playToast('T1'),
          ],
          expect: {
            said: ['Peanut, go UNDER the bed! Please?', 'Toot! (Hello! Now you can understand me!)', 'peanut|Toot! (Psst! Up there! Click on MY picture!)', PLAY_T0A],
            turns: { c4Switch: true },
            snaps: { join: { party: ['player', 'peanut'], active: 'player', rooms: { player: 'bedroom', peanut: 'bedroom' }, at: { player: playAtSpot('kitBedroom') }, inv: { player: ['peanuts'], peanut: [] }, strip: { player: 'kit-tie-scarf', peanut: 'peanut' }, row: ['R4', 'R4 R6 R8'] } },
            active: 'peanut', row: ['R4', 'R4 R6 R8'],
            check: playCheckHop,
          },
        },
        {
          id: 'B5', step: 3, who: 'P→K',
          do: [playV('use', 'underbed', { go: 'underbed' }), { do: 'isOpen', key: 'c4Light' }, { do: 'snap', name: 'S5' }, { do: 'switch', id: 'player' }, playToast('T2_BACK')],
          expect: {
            said: ['Toot! (Under the bed! Grandpa?)', "Peanut? I'm BEHIND something BLUE and SOFT!"],
            notSaid: ['Toot?! (DARK!)', 'Toot? (Blue? Everything is GREY!)', 'Then we need LIGHT. Kit has got a lamp!'],
            turns: { c4Light: false },
            snaps: { S5: { room: 'underbed', at: { peanut: playAtSpot('underFront') }, flags: { 'once:c4Under': true }, strip: { peanut: 'peanut-big' }, row: ['R6', 'R6 R8'] } },
            // The main table's state after its step 3 (M3).
            room: 'bedroom', active: 'player', flags: { c4Lamp: true, c4PeanutFree: true }, rooms: { peanut: 'underbed' }, at: { player: playAtSpot('kitBedroom') }, inv: { player: ['peanuts'], peanut: [] }, row: ['R6', 'R6 R8'],
          },
        },
        playMain('M4'),
        playMain('M5'),
      ]);
      playEnd(tab, ctx);
    },
  },
  {
    // §4.1 "5 any time after 2 (even in the dark)": the phone before the
    // lamp, given back through Kit's eye under the bed (S9b). c4Light left
    // to run out with Peanut active: T2 (§6.33). Joins the main table after
    // its step 5 and plays M6 (the attic): it stops at the state the main
    // job checks after M6.
    name: 'play-order-5dark',
    run: async (tab) => {
      const ctx = playCtx();
      await playTabStart(tab, 'c4-dark');
      await playSteps(tab, ctx, [
        {
          id: 'D0', step: 3, who: 'P',
          do: [{ do: 'jump', def: { id: 'play-5dark', from: 'c4-dark', flags: ['C4_FRESH', 'C4_FREE'] }, until: 'once:c4Under' }, { do: 'turnWait', key: 'c4Light', untilToast: PLAY_TOASTS.T2 }, playToast('T2')],
          expect: { said: ['Toot?! (DARK!)', 'Then we need LIGHT. Kit has got a lamp!'], turns: { c4Light: true }, room: 'underbed', active: 'peanut', flags: { c4Lamp: false }, strip: { peanut: 'peanut-big' }, row: ['R5', 'R5'] },
        },
        {
          id: 'D5', step: 5, who: 'P→K',
          do: [playV('pickup', 'phone4'), playV('pickup', 'phone4', { unless: 'phone' }), { do: 'snap', name: 'S9' }, playToast('T3'), { do: 'give', item: 'phone', to: 'kiteye' }],
          expect: {
            said: ['peanut|TOOOOOOOOT! (OUCH! My FOOT!)', "Toot? (It's ringing!)", 'Kit? You sound like an ELEPHANT!', 'kitvoice|My phone! Thank you, Peanut!'],
            snaps: { S9: { flags: { c4PhoneFound: true, c4Lamp: false }, inv: { peanut: ['phone'] }, row: ['R9', 'R5 R9'] } },
            room: 'underbed', active: 'peanut', inv: { player: ['peanuts', 'phone'], peanut: [] }, rooms: { player: 'bedroom' }, row: ['R5', 'R5'],
          },
        },
        {
          id: 'D3', step: 3, who: 'K',
          do: [{ do: 'switch', id: 'player' }, playV('pickup', 'lamp'), playV('use', 'bed', { item: 'lamp' })],
          expect: { said: ['My elephant lamp. Light for an elephant!', 'Colours! Thank you, Kit!'], room: 'bedroom', active: 'player', flags: { c4Lamp: true }, at: { player: playAtSpot('kitBedroom') }, inv: { player: ['peanuts', 'phone'] }, row: ['R6', 'R6'] },
        },
        {
          id: 'D4', step: 4, who: 'P',
          do: playMain('M4').do,
          expect: {
            said: playMain('M4').expect.said,
            signs: playMain('M4').expect.signs,
            snaps: { S7: { room: 'underbed', flags: { c4GrandpaFound: true }, strip: { peanut: 'peanut-big-rider' }, row: ['R7', 'R7 R24'] } },
            // The main table's state after its step 5 (M5): Kit has her phone, Peanut and Grandpa in her room.
            room: 'bedroom', active: 'peanut', flags: { c4PlanKnown: true, c4PhoneFound: true }, inv: { player: ['peanuts', 'phone'], peanut: [] }, strip: { peanut: 'peanut-rider' }, row: ['R24', 'R10 R24'],
          },
        },
        playMain('M6'),
      ]);
      playEnd(tab, ctx);
    },
  },
  {
    // §4.1 "14 any time after 4": the toot code right after the plan, before
    // the phone; S30's turn c4JobsCall then has no rest (the capsule is not
    // won): left to run out, nothing comes, and a click after it neither
    // (the review's P2). Joins the main table at its step 5 (M5, M6 — their
    // rows by the §4.3 model, since R24 is closed already): it stops at the
    // state the main job checks after M6, with step 14 done.
    name: 'play-order-14after4',
    run: async (tab) => {
      const ctx = playCtx();
      await playTabStart(tab, 'c4-plan');
      await playSteps(tab, ctx, [
        {
          id: 'F0', step: 4, who: 'P',
          do: [{ do: 'jump', def: { id: 'play-14after4', from: 'c4-plan', flags: ['C4_FRESH', 'C4_LIGHT', { c4GrandpaFound: true, c4PhoneFound: false }], put: { peanut: { items: [] }, player: { items: ['peanuts'] } } }, until: 'c4PlanKnown' }],
          expect: { said: ['Grandpa! Are you OK?', 'OK! The attic!'], room: 'bedroom', active: 'peanut', flags: { c4PlanKnown: true, c4PhoneFound: false }, inv: { player: ['peanuts'], peanut: [] }, row: ['R8', 'R8 R10 R24'] },
        },
        {
          id: 'F14', step: 14, who: 'P',
          do: [
            playV('use', 'door', { go: 'kitchen' }), playV('talkto', 'grandma'), { do: 'pick', text: 'TOOOOOT! (GRANDMA! LOOK!)' }, ...PLAY_D9,
            { do: 'turn', key: 'c4Reunion', target: 'clock', until: 'c4GrandmaKnows' }, { do: 'isOpen', key: 'c4JobsCall' }, { do: 'snap', name: 'S30' },
            { do: 'turnWait', key: 'c4JobsCall', ms: 7500 }, { do: 'snap', name: 'noRest' },
            playV('lookat', 'calendar'), { do: 'control', ms: 2000 }, { do: 'snap', name: 'noRest2' },
            { do: 'goto', room: 'bedroom' }, { do: 'control', ms: 2000 },
          ],
          expect: {
            said: ['Wheee! … Again! AGAIN!', 'TOOOOOT! (GRANDMA! LOOK!)', 'Is it about Kit?', "GRANDPA?! You're TINY!", 'But first: a party! Grandpa is HOME!', 'Toot, toot, toot… (Seventeen stairs! Phew!)'],
            notSaid: ['Kit, the table, please!', "Peanut, blow the dust off Grandpa's chair!", 'Seven, the napkins… not the CHEESE, Seven!'],
            noToasts: [PLAY_TOASTS.jobs],
            turns: { c4Reunion: true, c4JobsCall: true },
            restless: ['c4JobsCall'],
            snaps: {
              S30: { room: 'kitchen', flags: { c4CodeOn: true, c4GrandmaSaw: true, c4GrandmaKnows: true, c4MatchWon: false }, row: ['R8', 'R8 R10'] },
              noRest: { room: 'kitchen', flags: { c4Jobs: false }, row: ['R8', 'R8 R10'] },
              noRest2: { room: 'kitchen', flags: { c4Jobs: false }, row: ['R8', 'R8 R10'] },
            },
            room: 'bedroom', active: 'peanut', flags: { c4Jobs: false, c4GrandmaKnows: true }, row: ['R8', 'R8 R10'],
          },
        },
        playReuse('M5'),
        playReuse('M6'),
      ]);
      playEnd(tab, ctx, { both: false });
    },
  },
  {
    // §4.1 step 13 "anywhere two of them meet": the capsule passed in the
    // kitchen, after the toot code; the German help on (G), so every sign
    // toast shows its German under it. From c4-handover (the capsule won) it
    // takes Seven under the bed, through Mouse Town and back past the signs
    // the main order reads with the help off (the hole's sign, DON'T RUN!,
    // the scoreboard), lets c4Reunion run out (S30 by the clock, §6.33), then
    // plays to chapter4Done with the main table's M15 and M16.
    name: 'play-order-kitchenpass',
    run: async (tab) => {
      const ctx = playCtx(true);
      await playTabStart(tab, 'c4-handover');
      await playSteps(tab, ctx, [
        {
          id: 'K0', step: 12, who: 'S',
          do: [
            { do: 'key', key: 'g' }, { do: 'jump', def: { id: 'play-kitchenpass', from: 'c4-handover', flags: ['C4_FRESH', 'C4_WON', { 'once:wordKind': true }] } },
            playV('use', 'underbed', { go: 'underbed' }), playV('lookat', 'holesign'), playSign('holesign'),
            playV('use', 'hole', { go: 'mousetown' }), playV('lookat', 'dontrun'), playV('lookat', 'score'), playSign('dontrun'), playSign('score87'),
            playV('use', 'tunnel', { go: 'bedroom' }),
          ],
          expect: {
            said: ["numberseven|Squeak. (I can't read. But I know: Mouse Town!)", 'numberseven|Squeak. (And every mouse here runs.)', 'numberseven|Squeak! (Eight! Thanks to ME!)'],
            signs: ['holesign', 'dontrun', 'score87'],
            room: 'bedroom', active: 'numberseven', flags: { c4MatchWon: true }, inv: { numberseven: ['xxl'] }, row: ['R22', 'R22 R24'],
            check: (r, ok) => ok('the German help is on (G)', r.end.gloss === true, `glossOn ${r.end.gloss}`),
          },
        },
        {
          id: 'K14', step: 14, who: 'P',
          do: [
            { do: 'switch', id: 'peanut' }, playV('use', 'door', { go: 'kitchen' }), playV('talkto', 'grandma'), { do: 'pick', text: 'Toot toot! (Look! On my back!)' }, ...PLAY_D9,
            { do: 'snap', name: 'S29' }, { do: 'turnWait', key: 'c4Reunion', until: 'c4GrandmaKnows' },
            { do: 'isOpen', key: 'c4JobsCall' }, { do: 'snap', name: 'S30' }, { do: 'turn', key: 'c4JobsCall', target: 'clock', until: 'c4Jobs' }, playToast('jobs'),
          ],
          expect: {
            said: ['Wheee! … Again! AGAIN!', 'Toot toot! (Look! On my back!)', "GRANDPA?! You're TINY!", 'But first: a party! Grandpa is HOME!', 'Kit, the table, please!'],
            turns: { c4Reunion: true, c4JobsCall: true },
            snaps: { S29: { flags: { c4CodeOn: true, c4GrandmaSaw: true, c4GrandmaKnows: false } }, S30: { flags: { c4GrandmaKnows: true, c4Jobs: false }, row: ['R26', 'R22 R26'] } },
            room: 'kitchen', active: 'peanut', flags: { c4Jobs: true }, inv: { numberseven: ['xxl'] }, row: ['R28', 'R22 R27 R28 R29'],
          },
        },
        {
          id: 'K13', step: 13, who: 'S→K→P',
          do: [
            { do: 'switch', id: 'numberseven' }, { do: 'goto', room: 'kitchen' }, { do: 'switch', id: 'player' }, { do: 'goto', room: 'kitchen' },
            { do: 'switch', id: 'numberseven' }, { do: 'give', item: 'xxl', to: 'player' }, { do: 'switch', id: 'player' }, { do: 'give', item: 'xxl', to: 'peanut' },
          ],
          expect: {
            said: ['Seven! Wipe your feet! … All FOUR, please!', "player|Thank you, Seven! You're the BEST.", 'My capsule! Thank you, Kit!', 'ONE drop… The leaf!', "Grandpa. You haven't GOT a plan."],
            room: 'kitchen', active: 'player', rooms: { player: 'kitchen', peanut: 'kitchen', numberseven: 'kitchen' }, inv: { player: ['peanuts', 'phone'], peanut: ['xxl'], numberseven: [] }, strip: { peanut: 'peanut-rider-cap' }, row: ['R27', 'R27 R28 R29'],
          },
        },
        playMain('M15'),
        playMain('M16'),
      ]);
      playEnd(tab, ctx);
    },
  },
];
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
// Copied from chapter4-spec.md §6.32 as of 2026-12-22 (amended that day:
// S0+S1 and S28 to their own scene sections, J3 to the cheese's way back,
// and the rows the final review changed: S2, S9, S9b, S10, S18, S21, S33,
// F2a; see the spec's amendment notes). A row where §6.32 disagrees with its own
// scene section goes into TIMING_SPEC_WAS (the static job warns about each
// until the spec is fixed).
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
  // §6.1: "Total: about 37 s" (measured 37.5–37.8 s); §6.32 has 37.6 s since 2026-12-22 (the first plan was 30.2 s).
  'S0+S1': { s: 37.6, job: 'timing-1', setup: 'c4-seam', start: 'Kit: Use the round window', end: 'turn c4Open (control)' },
  'D3 Grandpa, parcel': { s: 17.1, job: 'timing-1', setup: 'c4-parcel (once keys fresh): Use the phone', start: 'the contact "Grandpa"', end: 'control' },
  'D3 Mum, first': { s: 20.3, job: 'timing-1', setup: 'as above: Use the phone', start: 'the contact "Mum"', end: 'control' },
  S2: { s: 40.6, job: 'timing-1', setup: 'c4-parcel (once keys fresh)', start: 'Kit: Open the parcel', end: 'turn c4Jump' },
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
  S9: { s: 30.3, job: 'timing-2', setup: 'after S7', start: 'Peanut: Pick up the phone', end: 'control' },
  S9b: { s: 6.9, job: 'timing-2', setup: 'after S9', start: "Peanut: Give the phone to Kit's eye", end: 'control' },
  S10: { s: 37.1, job: 'timing-3', setup: 'c4-tin with once:wordKind off', start: 'Kit: Look at the tray', end: 'control' },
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
  S18: { s: 33.4, job: 'timing-5', setup: 'c4-referee with once:c4BallTold off', start: 'Peanut: Talk to the hole (under the bed)', end: 'control' },
  S19: { s: 26.3, job: 'timing-5', setup: "key 3: Seven: Talk to the coach, D5's menu", start: '"Squeak. (No. I want your purple ball.)"', end: 'turn c4Ball' },
  S20: { s: 22.2, job: 'timing-5', setup: 'after S19, no click', start: 'the rest of c4Ball', end: 'control' },
  S21: { s: 16.3, job: 'timing-5', setup: 'key 2: Peanut under the bed', start: 'Peanut: Use the marble with the hole', end: 'control' },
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
  S33: { s: 35.7, job: 'timing-6', setup: 'c4-scrum with once:c4Shadow off: Seven in Mouse Town, Peanut in the bedroom', start: 'Seven: Use the tunnel (a bedroom arrival, from the verb run; also under the bed, and as c4-shadow starts it)', end: 'control (after his step to (500, 436))' },
  S27: { s: 28.4, job: 'timing-7', setup: 'c4-grandma with once:c4Slide off, Peanut (riding) and Kit in the bedroom', start: 'Peanut: Use the door (from the verb run: the way out, the fade, the slide)', end: 'control' },
  // §6.24 times the longest pair, the tea pair (6.7 + 7.7 s): the dance pair's 37.1 s (its table) + 2.6 = 39.7 s, §6.24's and §6.32's total since 2026-12-22.
  S28: { s: 39.7, job: 'timing-7', setup: "Peanut: Talk to Grandma, D8's menu", start: '"Toot! (Grandma! Grandpa is here!)"', end: "D9's menu" },
  'D9 Q4 wrong': { s: 23.4, job: 'timing-7', setup: 'D9: No, Yes, No', start: '"Toot toot! (No.)" at question 4', end: "D9's menu" },
  'D9 Q5 wrong': { s: 21.0, job: 'timing-7', setup: 'D9: Yes at question 4', start: '"Toot toot! (No.)" at question 5', end: "D9's menu" },
  S29: { s: 26.7, job: 'timing-7', setup: "D9's menu, question 5", start: '"Toot! (Yes.)"', end: 'turn c4Reunion' },
  S30: { s: 25.2, job: 'timing-7', setup: 'after S29, no click', start: 'the rest of c4Reunion', end: 'turn c4JobsCall' },
  J1: { s: 14.0, job: 'timing-8', setup: 'c4-jobs with c4Jobs (no S31)', start: 'Kit: Pick up the plates', end: 'control' },
  J2: { s: 23.2, job: 'timing-8', setup: 'key 2', start: "Peanut: Use Grandpa's chair", end: 'control' },
  // §6.27 row 6 (amended 2026-12-22): the cheese rolls back (0.5 s), the napkins lie on the table at once, and Seven walks back to the leaf while J4 is said — 28.3 s, so J3+J4 is planned at 44.7 s.
  J3: { s: 28.3, job: 'timing-8', setup: 'key 3', start: 'Seven: Pick up the party box', end: "J4's first line (J4 follows: the chain J3+J4)" },
  J4: { s: 16.4, job: 'timing-8', setup: "Seven's job the third", start: 'its first line', end: 'control' },
  UL: { s: 6.9, job: 'timing-8', setup: 'key 2: Peanut (riding, with the capsule) clicks the shiny spot', start: 'the ambient underLeafPoll', end: 'control' },
  F1: { s: 42.9, job: 'timing-8', setup: 'key 3: the set-up complete', start: 'Seven: Use the pipe', end: 'turn c4PresentCall' },
  F2a: { s: 25.3, job: 'timing-8', setup: 'after F1, no click (and from c4-present, both camera ends)', start: 'the rest of c4PresentCall', end: 'turn c4Book' },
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
const TIMING_SPEC_WAS = {};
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
  S33: { flag: 'once:c4Shadow', line: "Squeak! (… Oh. That's me.)", lines: ['Toot. (… Afraid? ME? Never.)'] },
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
    await timingRow(tab, 'S30', s.end, { from: 'scene', proof: { flag: 'c4GrandmaKnows', line: 'But first: a party! Grandpa is HOME!' } });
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
      { id: 'F2a', first: 'First: YOUR taxi money, Peanut!', proof: TIMING_PROOF.F2a },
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
      { id: 'S30', first: 'We need ONE drop. From that leaf!', proof: { flag: 'c4GrandmaKnows', line: 'But first: a party! Grandpa is HOME!' } },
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
// §9.10 items 7 (every hotspot with every character) and 9 (the defaults of
// §1.6.6). Job names start with `sweep-`.
//
// Item 7 (the jobs sweep-<…>): each job is a list of units (SWEEP_GROUPS):
// a dev scene with every member of its party, or with the members named
// (`<scene>:<member>,…`). Every member is swept in a page loaded afresh in
// the scene (the German help on, so `engine.glossMisses` counts; the
// scene's rests played: TURN_MS + 2 s), switched to by its number key — into
// its own room when the scene parks it in another one (§9.5) — so a member
// starts from the scene's own staging and the page's memory is given back
// between members. For each member: a quick save (F5), then through the
// real UI (the verb's button, the item's slot, a click on the room where the
// room's own hit test finds the target, and 3 px around it too, clear of the
// buttons drawn over the room):
// - every verb on every visible hotspot: each answer the hotspot has of its
//   own is clicked; an answer the engine leaves to the member's default
//   (§1.6.6, §1.6.7 R1.3) is clicked once per verb and member (an animal's
//   Look three times, its alternation), the others of that default only
//   counted (they say the same line: `deduped`);
// - Give of every carried item to every other member there; Give and Use
//   of every carried item on every other visible hotspot (Use only with an
//   item the slot takes in hand: one with a use of its own runs that at
//   once); Look at, Use and Use-with of the member's own items (the slots);
// - in a dialog, every choice it offers is picked once (the unpicked first,
//   the ending ones last); an interaction whose dialog ended with a choice
//   not yet picked runs again (at most 6 times).
// What a click starts plays out at once: the approach walk is finished (as
// Esc's finishWalks does), each line is skipped (the engine's skipLine) three
// frames after it came up, a scene with more than three lines or 4 s is
// fast-forwarded with Esc. The click's target is checked (the room's
// performVerb got that hotspot, verb and item). In a scrolling room the
// member first walks towards a hotspot off screen (floor clicks). Every
// visible hotspot needs a point in the room a click reaches (a hotspot
// without one fails, SWEEP_UNCLICKABLE lists the spec's exceptions — none);
// its answers are then acted on directly (RoomScene.performVerb, as the click
// would), unless it is an actor's who stands outside the room. An
// interaction that changed the state (flags, rooms, inventories, the active
// member, the other members' places, used choices, chapter 4's staging state
// `c4Stage`) is undone by a quick load (F9), which must give the state back
// exactly. Every line any actor says (Actor.say, recorded in the page: also
// those Esc fast-forwards, which the harness's recorder never sees), every
// title card (ScriptContext.showTitle), every toast (UIScene.toast: also
// those of a load, a switch or the room's ambients) and every choice shown
// is judged:
// - no chapter-1–3 text while `c4Started`: a text is chapter 1–3's when it is
//   written (a t() call) in the game's code outside the files every chapter
//   shares (SWEEP_SHARED_FILES), and outside chapter 4's own (the files
//   chapter 4 added and the `// ---- chapter 4` sections of the revisited
//   rooms, SWEEP_C4_FILES/SECTIONS) — also when chapter 4's code writes it
//   again. Allowed are only the texts the spec reuses ((ch1)/(ch2)/(ch3),
//   or written by the spec for chapter 4: SWEEP_REUSED), Kit's Look at a
//   hotspot of a revisited room giving that hotspot's chapter-1–3 Look line
//   (SWEEP_KIT_LOOKS, with the room's rule of the spec; where the line is not
//   the one the rule names, a WARN) and the hotspot's own chapter-1–3 Look
//   string the engine got for Kit's Look (§1.6.7 R1.2). A text found in no
//   source fails too (it cannot be judged);
// - no Kit line said by an animal: every line of `peanut`, `peanutonkit`,
//   `numberseven` (and, in chapter 4, `peanutvoice`, `seven`) is an animal
//   line (§1.6.5: its sound first; the harness's animalProblem);
// - no Kit line (`player`, `kitvoice`) while an animal is active beyond those
//   the spec gives her: Talk to Kit, her eye or the floorboard cracks → the
//   row's helper line, the row chosen by a model of §4.3 (SWEEP_ROWS) over
//   the state the interaction started in, in Kit's own voice (her thought
//   when she acts, else her variant where the helper names her); and
//   SWEEP_KIT_FOR_ANIMALS for the interactions they belong to;
// - every text has its German, `glossMisses` stays empty;
// - no exception and no console error (the harness's own check too);
// - every interaction ends (none leaves the game busy for good, Esc too);
// - item 9 from the same data: every answer the engine took from the
//   defaults is the active member's own (SWEEP_DEFAULTS).
// Each unit prints its interactions; each job its time against its budget.
// The job sweep-kitchen-a also runs the order the sweep's restores rule out
// (G1): Seven on the leaf while the drop of his pipe climb is still falling.
//
// Item 9 (the job sweep-defaults): for each member in a page of its own,
// every default heard through the real UI: on a hotspot of the room that
// leaves the verb to the default, else on a probe hotspot the test adds to
// the room (no hotspot leaves Peanut's Look to his default); the animals'
// Look the 1st, 2nd and 3rd time; no effect (Use + item), not wanted (Give
// + item), no combine (item on item), Look at an own item (the animals: an
// item they never hold, put in their inventory by the test — every item they
// can hold has its own look), can't reach (the probe's walk made impossible
// by the test: no chapter-4 walk is blocked). Then Kit's defaults in chapter
// 3 (c4-seam), and the defaults' `c4Started` guard: Peanut active with
// `c4Started` switched off by the test says Kit's lines. What is only read
// from the engine is said so in the check's label.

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
    give: "Toot. (No. It's MINE now.)", pickup: 'Toot! (Too big for my trunk!)', use: "Toot. (My trunk is too short. I'm a BABY!)", open: "Toot. (I can't open it. No hands!)",
    lookat: ['Toot? (What is it? Can I eat it?)', 'Toot. (Sniff, sniff… Not food. Boring.)'], push: "Toot! (Hnnng! … I'm a SMALL elephant.)", close: "Toot? (Close it? It isn't open.)",
    talkto: 'Toot! (Hello!) … (No answer.)', pull: 'Toot! (Pull, pull… Now my trunk is LONG!)',
    cantReach: 'Toot? (Too far for my little legs.)', noEffect: 'Toot? (Nothing. … Maybe a BIGGER toot?)', notWanted: 'Toot! (Nobody wants it. More for me!)',
    noCombine: "Toot? (Those two? I'm ONE WEEK old!)", itemLook: () => 'Toot! (Mine!)',
  },
  numberseven: {
    give: 'Squeak! (No! Mice keep things!)', pickup: "Squeak! (Too heavy! I'm a MOUSE!)", use: 'Squeak. (My paws are too small. … But CUTE.)', open: "Squeak. (I can't open it. Tiny paws!)",
    lookat: ['Squeak? (Is it cheese? … No.)', 'Squeak. (Not cheese. Next!)'], push: 'Squeak! (Push… push… I need a BIGGER mouse.)', close: 'Squeak? (Close it? Mice never close things.)',
    talkto: "Squeak? (Hello? … It can't speak Mouse.)", pull: "Squeak! (I'm pulling with my teeth! … No.)",
    cantReach: 'Squeak? (Too far for a little mouse.)', noEffect: 'Squeak? (Nothing. … Boring!)', notWanted: 'Squeak! (Nobody wants it. Fine!)',
    noCombine: "Squeak? (Those two? … Mice don't DO that.)", itemLook: () => 'Squeak! (Mine!)',
  },
};
const SWEEP_VERBS = ['give', 'pickup', 'use', 'open', 'lookat', 'push', 'close', 'talkto', 'pull'];

/** The files chapter 4 added: all their texts are chapter 4's. */
const SWEEP_C4_FILES = ['c4.ts', 'rooms/underbed.ts', 'rooms/mousetown.ts', 'art/underbed.ts', 'art/mousetown.ts', 'art/c4icons.ts', 'art/cast/grandpa.ts'];
/** The files every chapter shares (the engine's UI strings — Kit's defaults
 *  are §1.6.6's (ch1) ones —, the gloss, the dev scenes, the cast's names,
 *  the music): neither chapter 1–3's nor chapter 4's. */
const SWEEP_SHARED_FILES = ['strings.ts', 'lang.ts', 'dev.ts', 'index.ts', 'module.ts', 'music.ts', 'actors.ts'];
/** The revisited rooms: chapter 4's part of each runs from its `// ---- chapter 4` line to its `// ---- the room` line. */
const SWEEP_C4_SECTIONS = ['rooms/bedroom.ts', 'rooms/attic.ts', 'rooms/kitchen.ts'];
/** Chapter 5's files, and its part of any other file: from a `// ---- chapter 5`
 *  line to the next `// ---- the room`, `// ---- chapter 1…4` or `const room`
 *  line (else the end). None of it may be heard before `c5Started`; the
 *  kitchen's stairs start it after the end of chapter 4, and what is shown
 *  from then on is not chapter 4's (`c4` in the records). */
const SWEEP_C5_FILES = ['c5.ts', 'swap.ts', 'rooms/square.ts', 'rooms/clockroom.ts', 'art/square.ts', 'art/clockroom.ts', 'art/c5icons.ts'];
/** The chapter-1–3 texts the spec has in chapter 4: those it marks (ch1),
 *  (ch2), (ch3) or (existing) — "reused byte for byte" —, and those it
 *  writes for chapter 4 that chapters 1–3 happen to have too. */
const SWEEP_REUSED = new Map([
  ['Toot!', '(ch1)'], ['Toot?', '(ch1)'], ['TOOOOOOOOT!', '(ch1)'], ['Squeak!', '(ch1)'], ['Zzz…', '(ch3)'],
  ['What now, Wanda?', '(ch2) D10'], ['TO BE CONTINUED…', '(ch3) the end'], ['No. The plant is asleep. Shhh!', '(ch3) §1.3'],
  ['Bye, Kit!', '(ch2) D3, D11'], ['Bye, Grandpa!', '(ch2) D11'], ['Nobody. Bye!', '(ch2) D3'], ['Are you OK?', '(ch2) D11'],
  ["They're for Peanut. Not for me!", '(ch2) §3, Use peanuts'], ["That's OK.", '(ch1) S13'], ["Sorry, I'm late!", '(ch1) S13'],
  ['Ten minutes later…', '(ch2) S13'], ['Shhh!', '(ch2) §2.4 sprout'], ["Matchbox houses. A sock bed. A little table. It's a mouse town!", '(ch2) §2.4 mousetown'],
  ['La la la… la la la!', '(ch2) D3 Dad'], ['Good boy, Peanut!', '(ch1) §2.6 grandpa'], ['GROW-A-PET XXL: "Add MORE water!"', '(ch3)'],
  ['GOAL! … Er, I mean: LATE!', '(ch3) §6.20 row 4'], ["DON'T RUN!", '(ch1) §2.5 dontrun'], ['Chapter three? … OK. NOW!', '(ch3)'], ['Bless you!', '(ch1)'], ['ACHOO!', '(ch1) §6.27 row 5'],
  ['… Oops.', '(existing) §6.30 F3 row 5'],
  ['La la la!', '§2.6 Grandma sings under her headphones (chapter 4 writes it)'],
  ['Squeak squeak!', '§5.5 D4, a choice (chapter 4 writes it)'],
  ['How old are you, Grandpa?', '§5.5 D11, a choice (chapter 4 writes it)'],
  ['Where are you from?', '§5.5 D11, a choice (chapter 4 writes it)'],
]);
/** Kit's Look at a hotspot of a revisited room giving that hotspot's
 *  chapter-1–3 Look line, copied into the chapter-4 tables (there it is a
 *  script or a branch of one): [text, room, hotspot ids, the spec's rule,
 *  how it differs from the rule (a WARN) or null]. */
const SWEEP_KIT_LOOKS = [
  ["This is my grandpa. He's always on holiday. Now he's in India.", 'bedroom', ['photo'], "§2.2: Kit's unlisted Look is the chapter-1 string", null],
  ["My bed. Very messy. I sleep in my school uniform. It's faster!", 'bedroom', ['bed'], '§2.2 bed: Look "else ch1"', null],
  ['My shelf: books, a football and my elephants.', 'bedroom', ['shelf'], '§2.2 shelf: "ch1 Look"', null],
  ['The door. The stairs go down to the kitchen.', 'bedroom', ['door', 'doorleaf'], '§2.2 door: "Look ch1"', null],
  ['My elephant carpet.', 'bedroom', ['carpet'], "§2.2: Kit's unlisted Look is the chapter-1 string", null],
  ['The hatch is open. Up we go!', 'bedroom', ['hatch'], "§2.2: Kit's unlisted Look (the hatch is chapter 2's: its chapter-2 Look)", null],
  ['An empty glass. Good.', 'bedroom', ['glass'], "§2.2 (amended 2026-12-22): Kit's unlisted Look is the chapter-1 string, chapter 2's where chapter 2 replaced it (the glass)", null],
  ['The hatch. My room is down there.', 'attic', ['hatch'], "§2.4: Kit's unlisted Look is the chapter-2 string", null],
  ['A little round window. I can see London… and the canal!', 'attic', ['window'], "§2.4 (amended 2026-12-22): a script Look of chapter 2 or 3, the branch §2.4 names", null],
  ['An old mirror. Dusty me.', 'attic', ['mirror'], "§2.4 (amended 2026-12-22): a script Look of chapter 2 or 3, the branch §2.4 names", null],
  ['The fairy lights are in it. Pretty!', 'attic', ['socket'], "§2.4 (amended 2026-12-22): a script Look of chapter 2 or 3, the branch §2.4 names", null],
  ['The old Christmas tree. Very bald.', 'attic', ['tree'], "§2.4 (amended 2026-12-22): a script Look of chapter 2 or 3, the branch §2.4 names", null],
  ['The bucket is a flower pot now. With a TREE in it.', 'attic', ['bucket'], "§2.4 (amended 2026-12-22): a script Look of chapter 2 or 3, the branch §2.4 names", null],
  ['Only the fur. Dad has got his helmet now.', 'attic', ['viking'], "§2.4 (amended 2026-12-22): a script Look of chapter 2 or 3, the branch §2.4 names", null],
  ['This is my family. Mum, Dad, Grandma, Grandpa and me.', 'kitchen', ['photos'], "§2.6: Kit's unlisted Look is the chapter-1 string", null],
  ["Our oven. It's very old.", 'kitchen', ['oven'], "§2.6: Kit's unlisted Look is the chapter-1 string", null],
  ["Grandpa's Turbo-Toaster. It's from India.", 'kitchen', ['toaster'], "§2.6: Kit's unlisted Look is the chapter-1 string", null],
  ["Grandma's chair. She never sits down.", 'kitchen', ['grandmachair'], "§2.6: Kit's unlisted Look is the chapter-1 string", null],
  ['The front door. The market is out there.', 'kitchen', ['frontdoor'], "§2.6: Kit's unlisted Look is the chapter-1 string", null],
  ['Our kitchen table. The toaster is on it.', 'kitchen', ['table'], "§2.6: Kit's unlisted Look is the chapter-1 string (until c4Table)", null],
  ['Our goldfish. His name is Bubbles.', 'kitchen', ['goldfish'], '§2.6 goldfish: "ch1 Look"', null],
];
/** Kit's lines while an animal is active that the spec gives her (besides
 *  the helper line of §1.6.9), each for the interactions it belongs to. */
const SWEEP_KIT_FOR_ANIMALS = [
  ['Peanut! No MORE water!', '§1.6.6 water: Peanut uses or picks up water with Kit in the room', (r) => r.member === 'peanut' && !r.item && ['use', 'pickup'].includes(r.verb)],
  ['My phone! Thank you, Peanut!', '§2.0 give table, S9b: Peanut gives Kit the phone', (r) => r.member === 'peanut' && r.verb === 'give' && r.item === 'phone'],
  ['My old blue marble! I love it!', '§2.0 give table: Peanut gives Kit the marble', (r) => r.member === 'peanut' && r.verb === 'give' && r.item === 'marble'],
  ["Thank you, Seven! You're the BEST.", '§2.0 give table: Seven gives Kit the capsule', (r) => r.member === 'numberseven' && r.verb === 'give' && r.item === 'xxl'],
];
/** Where an animal's Talk makes Kit say the row's helper line (§1.6.9; §2.0 `c4kit`, §2.3 `kiteye`, §2.5 `cracks`). */
const SWEEP_HELPER_SPOTS = ['c4kit', 'kiteye', 'cracks'];
/** Visible hotspots no click may reach, by the spec (id → its row): none. */
const SWEEP_UNCLICKABLE = new Map();

/** Spec §4.3's rows as a model (not the game's C4_ROWS): `open(c)` and
 *  `who(c)` over c = { on(flag), has(item, member), proom (Peanut's room), kroom (Kit's),
 *  active }; `helper` (R18's by who holds the marble); `kit`: Kit's thought (when she acts); `kitVariant`:
 *  the helper line in Kit's mouth where it names her (the integration's
 *  helperFor, commit bfa589e: Kit never names herself). */
const SWEEP_ROWS = [
  { id: 'R1', open: (c) => !c.on('c4ParcelOpen'), who: () => 'player', helper: 'A parcel from Grandpa! Open it, Kit!', kit: "A parcel with holes… Let's open it!" },
  { id: 'R2', open: (c) => c.on('c4ParcelOpen') && !c.on('c4GrandpaLost'), who: () => 'player', helper: 'Grandpa is TINY! Talk to him, Kit!', kit: 'Grandpa. In a parcel. Tiny!' },
  { id: 'R3', open: (c) => c.on('c4GrandpaLost') && !c.on('c4PeanutFree'), who: () => 'player', helper: 'Peanut is small. HE can go under the bed!', kit: 'My arm is too short. But Peanut is small…' },
  { id: 'R4', open: (c) => c.on('c4PeanutFree') && (!c.on('once:c4Under') || (c.on('c4Lamp') && !c.on('c4GrandpaFound') && c.proom !== 'underbed')), who: () => 'peanut', helper: 'Peanut, go UNDER the bed!' },
  { id: 'R5', open: (c) => c.on('c4GrandpaLost') && !c.on('c4Lamp'), who: () => 'player', helper: "It's dark under the bed. Kit has got a lamp!", kit: 'Dark under the bed… My elephant lamp!' },
  { id: 'R6', open: (c) => c.on('c4PeanutFree') && c.on('c4Lamp') && !c.on('c4GrandpaFound'), who: () => 'peanut', helper: 'BEHIND something BLUE and SOFT, Peanut!' },
  { id: 'R7', open: (c) => c.on('c4GrandpaFound') && !c.on('c4PlanKnown'), who: (c) => (c.proom === 'underbed' ? 'peanut' : 'player'), helper: 'Peanut and Grandpa: out to Kit!', kit: 'Grandpa is on Peanut! I want to see him!', kitVariant: 'Peanut! Grandpa! Come out to me!' },
  { id: 'R8', open: (c) => c.on('c4PeanutFree') && c.on('c4Lamp') && !c.on('c4PhoneFound'), who: () => 'peanut', helper: "Kit's phone is under the bed too. Peanut can get it!", kitVariant: 'My phone is under the bed too. Peanut can get it!' },
  { id: 'R9', open: (c) => c.has('phone', 'peanut') && (c.kroom !== 'attic' || c.on('c4SignRead')), who: (c) => (c.kroom === 'attic' ? 'player' : 'peanut'), helper: "Peanut has got Kit's phone. Give it to Kit!", kit: 'Peanut has got my phone. DOWN the ladder!', kitVariant: 'Peanut has got my phone. Give it to me, Peanut!' },
  { id: 'R10', open: (c) => c.on('c4PlanKnown') && !c.on('c4SlotEmpty'), who: () => 'player', helper: "The XXL capsule! In Grandpa's tin. In the attic!", kit: 'The XXL capsule… In the attic!' },
  { id: 'R11', open: (c) => c.on('c4SlotEmpty') && !c.on('c4SignRead'), who: () => 'player', helper: 'Tiny footprints… to the mouse corner!', kit: 'The footprints go to the mouse corner…' },
  { id: 'R12', open: (c) => c.on('c4SignRead') && !c.on('c4WandaCalled') && c.has('phone', 'player'), who: () => 'player', helper: 'Kit needs a mouse. Wanda has got a mouse!', kit: 'I need a mouse. Wanda has got a mouse!' },
  { id: 'R13', open: (c) => c.on('c4WandaCalled') && !c.on('c4SevenFree'), who: () => 'player', helper: 'Wanda is coming. With Number Seven!', kit: 'Wanda is coming. With Number Seven!' },
  { id: 'R14', open: (c) => c.on('c4SevenFree') && !c.on('c4GateOpen'), who: () => 'numberseven', helper: "Seven, go to Mouse Town! The password is on the mice's sign." },
  { id: 'R15', open: (c) => c.on('c4GateOpen') && !c.on('c4RefNeeded'), who: () => 'numberseven', helper: 'Seven, talk to the coach!' },
  { id: 'R16', open: (c) => c.on('c4RefNeeded') && !c.on('c4Whistle'), who: () => 'peanut', helper: 'A BIG, LOUD referee… Peanut can TOOT!' },
  { id: 'R17', open: (c) => c.on('c4Whistle') && !c.on('c4BallWanted'), who: () => 'numberseven', helper: 'Seven, the coach! Talk to him again!' },
  { id: 'R18', open: (c) => c.on('c4BallWanted') && !c.on('c4MarbleIn'), who: (c) => (c.has('marble', 'player') ? 'player' : 'peanut'), helper: (c) => (c.has('marble', 'peanut') ? 'A SMALL, ROUND, BLUE ball… Peanut has got a marble!' : 'A SMALL, ROUND, BLUE ball… The marble under the bed!'), kit: 'My blue marble! IN the mouse hole!' },
  { id: 'R19', open: (c) => c.on('c4MarbleIn') && !c.on('c4FinalPlayed'), who: () => 'numberseven', helper: 'A blue ball! Seven, the final! Talk to the coach!' },
  { id: 'R20', open: (c) => c.on('c4FinalPlayed') && !c.on('c4Goal'), who: () => 'numberseven', helper: "He ALWAYS jumps to Seven's LEFT. So: RIGHT!" },
  { id: 'R21', open: (c) => c.on('c4Goal') && !c.on('c4MatchWon'), who: () => 'numberseven', helper: 'Seven, ask for the PURPLE ball!' },
  { id: 'R22', open: (c) => c.has('xxl', 'numberseven'), who: () => 'numberseven', helper: 'Seven, give the capsule to KIT, please!', kitVariant: 'Seven, give the capsule to ME, please!' },
  { id: 'R23', open: (c) => c.has('xxl', 'player'), who: () => 'player', helper: "Kit, give the capsule to Grandpa! He's on Peanut.", kit: "The capsule… for Grandpa! He's on Peanut." },
  { id: 'R24', open: (c) => c.on('c4GrandpaFound') && !c.on('c4GrandmaSaw'), who: () => 'peanut', helper: "Grandma can't hear us. But she can hear a TOOT!" },
  { id: 'R25', open: (c) => c.on('c4GrandmaSaw') && !c.on('c4GrandmaKnows'), who: () => 'peanut', helper: 'Grandma can see Grandpa now!' },
  { id: 'R26', open: (c) => c.on('c4GrandmaKnows') && c.on('c4MatchWon') && !c.on('c4Jobs'), who: () => 'active', helper: 'Grandma wants a party. Everybody to the kitchen!', kit: "Grandma's party! To the kitchen!" },
  { id: 'R27', open: (c) => c.on('c4Jobs') && !c.on('c4Table'), who: () => 'player', helper: "Grandma's job for Kit: the table!", kit: 'My job: the table. The plates!' },
  { id: 'R28', open: (c) => c.on('c4Jobs') && !c.on('c4Chair'), who: () => 'peanut', helper: "Grandma's job for Peanut: the dusty chair!" },
  { id: 'R29', open: (c) => c.on('c4Jobs') && !c.on('c4Napkins'), who: () => 'numberseven', helper: "Grandma's job for Seven: the napkins!" },
  { id: 'R30', open: (c) => c.on('c4Table') && c.on('c4Chair') && c.on('c4Napkins') && c.has('xxl', 'peanut') && !c.on('c4UnderLeaf'), who: () => 'peanut', helper: 'Peanut, go UNDER the leaf! The shiny spot!' },
  { id: 'R31', open: (c) => c.on('c4Table') && c.on('c4Chair') && c.on('c4Napkins') && c.has('xxl', 'peanut') && c.on('c4UnderLeaf') && !c.on('c4Grown'), who: () => 'numberseven', helper: 'Seven, UP the pipe and ON the leaf!' },
  { id: 'R32', open: (c) => c.on('c4Grown') && !c.on('c4BookShown'), who: () => 'active', helper: 'Grandpa is big again! And… a present?', kit: 'Grandpa is big again! And… a present?' },
  { id: 'R33', open: (c) => c.on('c4BookShown') && !c.on('chapter4Done'), who: () => 'active', helper: 'Hooray! Grandpa is big again!', kit: 'Hooray! Grandpa is big again!' },
];
// Every row met: the stairs are the way on (to bed, chapter 5).
const SWEEP_ALL_DONE = { id: 'ALL', open: () => true, who: () => 'active', helper: "It's late. Go to bed, Kit! Up the stairs!", kit: "It's late. I must go to bed. Up the stairs!" };
/** The flags the page notes with every interaction, line, title card, toast and choice (the row model's). */
const SWEEP_WATCH = [
  'c4ParcelOpen', 'c4GrandpaLost', 'c4PeanutFree', 'once:c4Under', 'c4Lamp', 'c4GrandpaFound', 'c4PlanKnown', 'c4PhoneFound', 'c4SlotEmpty', 'c4SignRead',
  'c4WandaCalled', 'c4SevenFree', 'c4GateOpen', 'c4RefNeeded', 'c4Whistle', 'c4BallWanted', 'c4MarbleIn', 'c4FinalPlayed', 'c4Goal', 'c4MatchWon',
  'c4GrandmaSaw', 'c4GrandmaKnows', 'c4Jobs', 'c4Table', 'c4Chair', 'c4Napkins', 'c4UnderLeaf', 'c4Grown', 'c4BookShown', 'chapter4Done',
];
/** The row §4.3 chooses in state `st` ({ fl, inv, proom, kroom, active }, noted by
 *  the page) and what Kit says for it when an animal asks her (her thought
 *  if she acts, else the helper line in her voice). */
function sweepRow(st) {
  const c = {
    on: (k) => {
      if (!SWEEP_WATCH.includes(k)) throw new Error(`the row model reads ${k}, which the page does not note`);
      return st.fl.includes(k);
    },
    has: (item, m) => (st.inv[m] ?? []).includes(item),
    proom: st.proom,
    kroom: st.kroom,
    active: st.active,
  };
  const who = (r) => (r.who(c) === 'active' ? st.active : r.who(c));
  const open = SWEEP_ROWS.filter((r) => r.open(c));
  const row = open.find((r) => who(r) === st.active) ?? open[0] ?? SWEEP_ALL_DONE;
  const helper = typeof row.helper === 'function' ? row.helper(c) : row.helper;
  return { id: row.id, who: who(row), kitLine: who(row) === 'player' ? row.kit : row.kitVariant ?? helper };
}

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
  const out = { c4: new Map(), ch13: new Map(), c5: new Map(), shared: new Map(), templates: [], sections: {} };
  for (const file of englishFiles()) {
    const rel = file.slice(SRC.length).replace(/\\/g, '/');
    const src = readFileSync(file, 'utf8');
    const lines = src.split('\n');
    const ranges = [];
    if (SWEEP_C4_SECTIONS.includes(rel)) {
      let open = null;
      lines.forEach((l, i) => {
        if (/^\/\/ ---- chapter 4\b/.test(l)) open ??= i + 1;
        else if (open !== null && /^\/\/ ---- the room\b/.test(l)) {
          ranges.push([open, i + 1]);
          open = null;
        }
      });
      if (open !== null) ranges.push([open, -1]); // no end: the check below fails
      out.sections[rel] = ranges;
    }
    const c5 = [];
    lines.forEach((l, i) => {
      if (/^\/\/ ---- chapter 5\b/.test(l)) c5.push([i + 1, Infinity]);
      else if (c5.length && c5.at(-1)[1] === Infinity && /^(\/\/ ---- (the room|chapter [1-4])\b|const room\b)/.test(l)) c5.at(-1)[1] = i + 1;
    });
    for (const m of src.matchAll(re)) {
      const line = src.slice(0, m.index).split('\n').length;
      const kind = SWEEP_C5_FILES.includes(rel) || (!SWEEP_SHARED_FILES.includes(rel) && c5.some(([a, b]) => line >= a && line < b)) ? 'c5' : SWEEP_SHARED_FILES.includes(rel) ? 'shared' : SWEEP_C4_FILES.includes(rel) || ranges.some(([a, b]) => line >= a && line < b) ? 'c4' : 'ch13';
      const where = `${rel}:${line}`;
      if (m[1] === '`' && m[2].includes('${')) {
        const parts = m[2].split(/\$\{[^}]*\}/).map((p) => unesc(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        out.templates.push({ re: new RegExp('^' + parts.join('[\\s\\S]*?') + '$'), kind, where });
      } else if (!out[kind].has(unesc(m[2]))) out[kind].set(unesc(m[2]), where);
    }
  }
  return (SWEEP_SRC = out);
}
/** A text's chapter: { kind: 'shared' | 'ch13' | 'c4' | 'c5' | 'unknown', where }.
 *  The shared files first (UI strings, names), then chapters 1–3 — a text
 *  they write is theirs, also where chapter 4 writes it again —, then
 *  chapter 4, then chapter 5; literal texts before run-time templates. */
function sweepKind(text) {
  const s = sweepSources();
  for (const kind of ['shared', 'ch13', 'c4', 'c5']) if (s[kind].has(text)) return { kind, where: s[kind].get(text) };
  for (const kind of ['shared', 'ch13', 'c4', 'c5']) {
    const tp = s.templates.find((x) => x.kind === kind && x.re.test(text));
    if (tp) return { kind, where: tp.where };
  }
  return { kind: 'unknown', where: null };
}
/** Why a chapter-1–3 text `x` ({ text, who, fl }) may be said in chapter 4
 *  in interaction `r` (or null): the spec's reuse, or null (it may not). */
function sweepAllowed(x, r) {
  if (SWEEP_REUSED.has(x.text)) return { why: SWEEP_REUSED.get(x.text), dev: null };
  const kitLook = r && r.member === 'player' && x.who === 'player' && r.verb === 'lookat' && !r.item && r.id !== '@item';
  const copy = SWEEP_KIT_LOOKS.find(([text, room, ids]) => text === x.text && r?.room === room && ids.includes(r.id));
  if (kitLook && copy) return { why: copy[3], dev: copy[4] };
  // §1.6.7 R1.2: Kit's Look falls back to the hotspot's chapter-1–3 Look string — that very string.
  if (kitLook && r.src === 'own' && r.line === x.text) return { why: '§1.6.7 R1.2: the hotspot\'s own chapter-1–3 Look string', dev: null };
  return null;
}
/** The classifier's footing: every chapter-4 file and section is there and holds texts. */
function sweepSourcesOk(tab) {
  const s = sweepSources();
  const missing = SWEEP_C4_FILES.filter((f) => !englishFiles().some((p) => p.endsWith(f)));
  const noSection = SWEEP_C4_SECTIONS.filter((f) => s.sections[f]?.length !== 1 || s.sections[f][0][1] < 0);
  const both = [...s.c4.keys()].filter((t) => s.ch13.has(t)).length;
  tab.ok(
    `the text sources: ${s.c4.size} chapter-4 texts (the ${SWEEP_C4_FILES.length} files chapter 4 added, one section in each of ${SWEEP_C4_SECTIONS.length} revisited rooms), ${s.ch13.size} of chapters 1–3 (${both} of them written again by chapter 4: still chapter 1–3's), ${s.shared.size} shared`,
    !missing.length && !noSection.length && s.c4.size > 500 && s.ch13.size > 1000,
    missing.length || noSection.length ? `missing: ${[...missing, ...noSection.map((f) => `one closed chapter-4 section in ${f}`)].join(', ')}` : ''
  );
}

/** In the page (PAGE_EXT): every Actor.say, title card, toast and choice,
 *  and every call of the room's performVerb, recorded with the sweep's
 *  interaction; errors with it; and the sweep's steps on `window.__t`.
 *  Self-contained. */
function sweepLib() {
  const E = () => window.__engine;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const S = (window.__sweep = {
    says: [], titles: [], toasts: [], choices: [], errs: [], verbs: [], k: null, kLast: null, proto: null, ctxProto: null, scene: null, ui: null,
    offered: [], skipped: -1, skipFrame: 0, c4: null, watch: [], picked: new Set(), probe: null,
  });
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
  /** A record of a text shown now: its interaction, the state's chapter and watched flags, its German. */
  const note = (text, extra = {}) => {
    const e = E(), s = e.state;
    return { k: S.k, after: S.kLast, text: String(text), active: s.activeChar, room: s.currentRoom, c4: !!s.getFlag('c4Started') && !s.getFlag('c5Started'), fl: S.watch.filter((f) => !!s.getFlag(f)), skipping: !!e.skipping, ...lookup(String(text)), ...extra };
  };
  const hook = () => {
    const e = E(), rs = e?.roomScene, ui = e?.uiScene;
    if (!rs?.actors || !ui || !e.state) return false;
    if (S.ui !== ui) {
      const pc = ui.presentChoices;
      ui.presentChoices = function (texts) {
        S.offered = [...texts];
        try {
          for (const t of texts) S.choices.push(note(t));
        } catch {
          /* the recorder never stops a dialog */
        }
        return pc.call(this, texts);
      };
      const toast = ui.toast;
      ui.toast = function (message) {
        try {
          S.toasts.push(note(message));
        } catch {
          /* the recorder never stops a toast */
        }
        return toast.call(this, message);
      };
      S.ui = ui;
    }
    if (S.scene !== rs) {
      const pv = rs.performVerb;
      rs.performVerb = function (h, verb, item) {
        S.verbs.push({ k: S.k, id: h?.id ?? null, verb, item: item ?? null, t: E().gameTime });
        return pv.call(this, h, verb, item);
      };
      S.scene = rs;
    }
    if (!S.ctxProto) {
      const proto = Object.getPrototypeOf(e.makeContext());
      const show = proto.showTitle;
      proto.showTitle = function (text, ms) {
        try {
          S.titles.push(note(text, { who: null }));
        } catch {
          /* the recorder never stops a card */
        }
        return show.call(this, text, ms);
      };
      S.ctxProto = proto;
    }
    if (!S.proto) {
      const a = rs.actors.values().next().value;
      if (!a) return false;
      const proto = Object.getPrototypeOf(a);
      const say = proto.say;
      proto.say = function (text, opts) {
        try {
          S.says.push({ i: S.says.length, ...note(text, { who: this.def?.id ?? null }) });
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
      // Chapter 4's staging state (c4.ts c4Stage, not saved): a room entry sets it afresh.
      const stage = {};
      const cs = S.c4?.c4Stage;
      if (cs) for (const k in cs) if (k !== 'enteredAt') stage[k] = cs[k];
      return { room: s.currentRoom, built: rs.roomDef?.id ?? null, active: s.activeChar, party: s.party.join(','), chars, flags, used: [...(s.usedChoices ?? [])].join('|'), stage: JSON.stringify(stage) };
    };
    T.sweepDiff = (a, b, { stage = true } = {}) => {
      const d = [];
      for (const k of ['room', 'built', 'active', 'party', 'used', ...(stage ? ['stage'] : [])]) if (a[k] !== b[k]) d.push(`${k}: ${a[k]} → ${b[k]}`);
      for (const id of new Set([...Object.keys(a.chars), ...Object.keys(b.chars)])) {
        const x = a.chars[id] ?? {}, y = b.chars[id] ?? {};
        for (const f of ['room', 'inv', 'pos', 'live']) if (x[f] !== y[f]) d.push(`${id}.${f}: ${x[f]} → ${y[f]}`);
      }
      for (const f of new Set([...Object.keys(a.flags), ...Object.keys(b.flags)])) if (JSON.stringify(a.flags[f]) !== JSON.stringify(b.flags[f])) d.push(`${f}: ${JSON.stringify(a.flags[f])} → ${JSON.stringify(b.flags[f])}`);
      return d;
    };
    /** The state the row model of §4.3 reads (node side): the watched flags, the party's inventories, Peanut's room, Kit's room, the active member. */
    const rowState = () => {
      const s = E().state;
      return { fl: S.watch.filter((f) => !!s.getFlag(f)), inv: Object.fromEntries(s.party.map((m) => [m, [...(s.chars[m]?.inventory ?? [])]])), proom: s.party.includes('peanut') ? s.chars.peanut?.room ?? null : null, kroom: s.chars.player?.room ?? null, active: s.activeChar };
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
      // (Inside the room: no camera shows a point outside it.)
      const inRoom = (x, y) => x >= 0 && y >= 0 && x <= rs.roomSize.w && y <= rs.roomSize.h;
      const hit = (x, y) => inRoom(x, y) && (to ? rs.partyMemberAt({ x, y })?.def.id === to : rs.hotspotAt({ x, y })?.id === id);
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
    /** Play out what runs: the approach walk finished, lines skipped, a
     *  scene of more than `escLines` lines or `escMs` ms Esc'd; in a dialog
     *  each choice not picked yet first (the ending ones last), then an
     *  ending one. */
    const playOut = async ({ escMs = 4000, escLines = 3 } = {}) => {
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
          if (++picks > 40) throw new Error(`a dialog that never ends (40 choices picked; now: ${S.offered.join(' | ')})`);
          const fresh = S.offered.filter((c) => !S.picked.has(c));
          const pick = fresh.find((c) => !ends.has(c)) ?? fresh[0] ?? S.offered.find((c) => ends.has(c)) ?? S.offered[S.offered.length - 1];
          S.picked.add(pick);
          await T.pick(pick);
          continue;
        }
        if (e.busy && e.interruptible) {
          const me = rs.actors.get(e.state.activeChar);
          if (me?.path) {
            me.finishWalk();
            catchUp();
          }
        } else if (e.busy && !e.dialogMode && !e.skipping && (S.says.length - s0 > escLines || e.gameTime - g0 >= escMs)) T.key('Escape');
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
    T.sweepOne = async (task, k, play = {}) => {
      const e = E(), rs = e.roomScene;
      const { id, verb, item = null, to = null, with: other = null } = task;
      await T.must(() => T.settled() && !T.fading() && !e.menuOpen, `no moment for ${verb} ${item ?? ''} → ${id}`, { ms: 60000, skip: true });
      hook();
      const s = e.state, member = s.activeChar;
      // A hotspot a scene hid for a moment (the kitchen's drop while it falls: 5 s) comes back by itself.
      if (id !== '@item') await T.until(() => rs.roomDef.hotspots.some((x) => x.id === id && shown(x)), { ms: 8000 });
      if (id !== '@item' && !rs.roomDef.hotspots.some((x) => x.id === id && shown(x))) return { k, ...task, member, gone: true };
      if (item && !s.inventory.includes(item)) return { k, ...task, member, gone: true };
      if (other && !s.inventory.includes(other)) return { k, ...task, member, gone: true };
      const before = T.sweepSnap();
      const st = rowState();
      // (A choice can come up before the play-out starts: an item's own use runs on the slot's click.)
      const c0 = S.choices.length;
      const gameRow = S.c4 ? S.c4.c4Row(s).id : null;
      const v0 = S.verbs.length, g0 = e.gameTime;
      let how = 'click', src = null, offered = [];
      const name = item ? e.items[item]?.name ?? item : null;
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
        await playOut(play);
        offered = [...new Set(S.choices.slice(c0).map((x) => x.text))];
      } finally {
        S.kLast = k;
        S.k = null;
      }
      const after = T.sweepSnap();
      return {
        k, ...task, member, room: s.currentRoom, c4: !!s.getFlag('c4Started'), how, src: src?.src ?? null, key: src?.key ?? null, line: src?.line ?? null, name, st, gameRow,
        offered, unpicked: offered.filter((c) => !S.picked.has(c)), diff: T.sweepDiff(before, after), ms: Math.round(e.gameTime - g0),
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
      // Chapter 4's staging state is not saved (§4.4): a load sets it afresh (c4Enter), so it is compared load with load.
      const now = T.sweepSnap();
      return { diff: T.sweepDiff(base, now, { stage: false }), stage: now.stage };
    };
    /** The tasks for the active member (hotspots left to right): the
     *  answers of the hotspots' own, and each default's first (an animal's
     *  Look its first three); the other defaults `deduped`. */
    T.sweepTasks = () => {
      const e = E(), s = e.state, rs = e.roomScene, me = s.activeChar;
      const cx = (h) => (h.actor ? rs.actors.get(h.actor)?.x ?? 0 : h.rect ? h.rect.x + h.rect.w / 2 : h.polygon ? h.polygon.reduce((a, p) => a + p.x, 0) / h.polygon.length : 0);
      // A visible hotspot of an actor parked outside the room (`AWAY`) is
      // not acted on: no click reaches it, and the actor would speak from
      // outside the room (it fails as a hotspot no click reaches).
      const outsideOf = (h) => {
        const a = h.actor ? rs.actors.get(h.actor) : null;
        return !!a && (a.x < 0 || a.x > rs.roomSize.w || a.y < 0 || a.y > rs.roomSize.h);
      };
      const shownHs = rs.roomDef.hotspots.filter(shown);
      const outside = shownHs.filter(outsideOf).map((h) => h.id);
      const hs = shownHs.filter((h) => !outsideOf(h)).sort((a, b) => cx(a) - cx(b)).map((h) => h.id);
      const mine = Object.values(T.MEMBER_SPOT);
      const mates = s.party.filter((id) => id !== me && s.chars[id]?.room === s.currentRoom);
      const inv = [...s.inventory];
      // Use + an item with a use of its own runs that at once (UIScene.onSlotClick): it never reaches a hotspot.
      const inHand = (item) => {
        const it = e.items[item];
        return !(it.use && (!e.forgivingItems || it.useNow));
      };
      const all = [];
      for (const id of hs) for (const verb of T.SWEEP_VERBS) all.push({ id, verb });
      for (const item of inv) for (const m of mates) all.push({ id: T.MEMBER_SPOT[m], verb: 'give', item, to: m });
      for (const item of inv) for (const id of hs.filter((x) => !mine.includes(x))) all.push(...(inHand(item) ? [{ id, verb: 'use', item }] : []), { id, verb: 'give', item });
      for (const item of inv) all.push({ id: '@item', verb: 'lookat', item }, { id: '@item', verb: 'use', item });
      for (const a of inv) for (const b of inv) if (a !== b) all.push({ id: '@item', verb: 'use', item: a, with: b });
      const seen = {}, tasks = [], deduped = [];
      for (const task of all) {
        const src = T.sweepSource(task);
        if (src.src === 'default' && task.id !== '@item' && !task.to) {
          seen[src.key] = (seen[src.key] ?? 0) + 1;
          if (seen[src.key] > (src.key === 'lookat' && me !== 'player' ? 3 : 1)) {
            deduped.push({ ...task, key: src.key });
            continue;
          }
        }
        tasks.push(task);
      }
      return { hotspots: hs, outside, mates, inv, tasks, deduped, all: all.length };
    };
    T.SWEEP_VERBS = ['give', 'pickup', 'use', 'open', 'lookat', 'push', 'close', 'talkto', 'pull'];
    /** Sweep the active member: F5, every task (from task `skip` on), F9
     *  after each that changed the state; an interaction whose dialog left a
     *  choice unpicked runs again (at most 6 times). An interaction that
     *  never ends ends the sweep here (`hung`): the page has to be loaded again. */
    T.sweepMember = async (skip = 0) => {
      const e = E();
      S.c4 ??= await T.c4();
      const base = await T.sweepSave();
      const plan = T.sweepTasks();
      const w0 = performance.now();
      // Every visible hotspot: a point a click reaches (the hit test, in the room: where the camera is does not matter).
      const unclickable = [...plan.outside, ...plan.hotspots.filter((id) => !T.sweepSpot(id))];
      const out = {
        member: e.state.activeChar, room: e.state.currentRoom, hotspots: plan.hotspots, outside: plan.outside, mates: plan.mates, inv: plan.inv, tasks: plan.tasks.length, all: plan.all,
        deduped: plan.deduped, unclickable, skipped: skip, recs: [], gone: [], restores: 0, reruns: 0, hung: null, stage: { scene: base.stage, load: null },
      };
      const queue = plan.tasks.map((task, i) => ({ task, i, runs: 0 }));
      for (let q = 0; q < queue.length; q++) {
        const { task, i, runs } = queue[q];
        if (i < skip) continue;
        const k = (S.kn = (S.kn ?? 0) + 1);
        const what = `${task.verb}${task.item ? ' ' + task.item : ''}${task.with ? ' + ' + task.with : ''} → ${task.id}`;
        let r;
        try {
          r = await T.sweepOne(task, k);
        } catch (err) {
          if (err.sweepHang) {
            out.hung = { task: i, k, ...task, member: out.member, room: out.room, what, msg: err.message, picked: [...S.picked] };
            break;
          }
          err.message = `${out.member}: ${what}: ${err.message}`;
          throw err;
        }
        if (r.gone) {
          if (!runs) out.gone.push(what);
          continue;
        }
        out.recs.push({ ...r, run: runs });
        if (r.diff.length) {
          out.restores++;
          const d = await T.sweepRestore(base);
          if (d.diff.length) throw new Error(`the quick load did not give the scene back after ${what} (${r.diff.join('; ')}): ${d.diff.join('; ')}`);
          out.stage.load ??= d.stage;
          if (d.stage !== out.stage.load) throw new Error(`the quick load after ${what} left chapter 4's staging state ${d.stage}, another one gave ${out.stage.load}`);
        }
        // A dialog that ended before every choice it offered was picked: once more (the unpicked are picked first).
        if (r.unpicked.length && runs < 6) {
          out.reruns++;
          queue.splice(q + 1, 0, { task, i, runs: runs + 1 });
        }
      }
      out.wall = Math.round(performance.now() - w0);
      return out;
    };
    /** The scene's rests played (`quiet` ms); its members, the active one
     *  first, then those in its room, then the others (each with its room). */
    T.sweepOrder = async (quiet) => {
      if (quiet) await T.quiet(quiet);
      const s = E().state, lead = s.activeChar, here = s.chars[lead].room;
      const rest = s.party.filter((m) => m !== lead);
      const order = [lead, ...rest.filter((m) => s.chars[m]?.room === here), ...rest.filter((m) => s.chars[m]?.room !== here)];
      return order.map((m) => ({ id: m, room: s.chars[m]?.room ?? null }));
    };
    /** Sweep `member` in the scene the page was loaded in: its rests (`quiet`
     *  ms; 0: played already), the switch to it by its key, its sweep (from
     *  task `from.task` on after a hang). Returns everything recorded meanwhile. */
    T.sweepUnit = async ({ id, member, quiet, watch, from = null }) => {
      const e = E();
      S.watch = watch;
      const n0 = { says: S.says.length, titles: S.titles.length, toasts: S.toasts.length, choices: S.choices.length, errs: S.errs.length };
      if (from) {
        S.kn = Math.max(S.kn ?? 0, from.kn);
        S.picked = new Set(from.picked);
      } else S.picked = new Set();
      if (quiet) await T.quiet(quiet);
      if (e.state.activeChar !== member) await T.switchTo(member, { by: 'key', quiet: 1500 });
      const r = await T.sweepMember(from ? from.task : 0);
      return {
        id, ...r, kn: S.kn, picked: [...S.picked], heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6),
        says: S.says.slice(n0.says), titles: S.titles.slice(n0.titles), toasts: S.toasts.slice(n0.toasts), choices: S.choices.slice(n0.choices), errs: S.errs.slice(n0.errs),
        misses: [...(e.glossMisses ?? [])],
      };
    };
    /** G1's order (the sweep's restores rule it out): Seven climbs the
     *  pipe (the drop falls; Esc at once), then onto the leaf `after` ms of
     *  game time after the drop fell (not Esc'd for 20 s: the climb takes
     *  3.5 s, then the leaf bends 1 s, and the drop forms again 5 s after it
     *  fell). { falling (the drop was still falling then), at (the leaf's
     *  click, ms after the fall), ended, msg }. */
    T.sweepOrderDrop = async (watch, after) => {
      const e = E();
      S.watch = watch;
      S.c4 ??= await T.c4();
      let fell = null;
      const poll = () => {
        if (S.c4.c4Stage.dropFalling) fell ??= e.gameTime;
        if (fell === null) requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
      const k1 = (S.kn = (S.kn ?? 0) + 1);
      await T.sweepOne({ id: 'pipe4', verb: 'use' }, k1, { escMs: 0, escLines: 0 });
      if (fell === null) return { falling: false, at: null, ended: true, msg: 'the drop never fell' };
      // The leaf's click lands a few frames after sweepOne starts (~100 ms).
      await T.until(() => e.gameTime >= fell + after - 100, { ms: after + 2000 });
      const falling = !!S.c4.c4Stage.dropFalling;
      const k2 = (S.kn = (S.kn ?? 0) + 1), v0 = S.verbs.length;
      try {
        await T.sweepOne({ id: 'leaf4', verb: 'use' }, k2, { escMs: 20000, escLines: 99 });
        return { falling, at: Math.round(S.verbs[v0].t - fell), ended: true, msg: '' };
      } catch (err) {
        return { falling, at: S.verbs[v0] ? Math.round(S.verbs[v0].t - fell) : null, ended: false, msg: err.message };
      }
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
    /** Item 9: on-screen hotspots the engine has no own answer for, per verb (with `item`: Use and Give). */
    T.sweepDefaultSpots = (item = null) => {
      const e = E(), rs = e.roomScene, s = e.state;
      const mine = Object.values(T.MEMBER_SPOT);
      const out = {};
      for (const h of rs.roomDef.hotspots.filter(shown)) {
        if (mine.includes(h.id) || h.id === 'sweepprobe' || !T.sweepSpot(h.id)?.onScreen) continue;
        for (const verb of item ? ['use', 'give'] : T.SWEEP_VERBS) {
          const src = T.sweepSource({ id: h.id, verb, item });
          if (src.src === 'default' && !out[verb]) out[verb] = h.id;
        }
      }
      return { room: s.currentRoom, active: s.activeChar, spots: out };
    };
    /** Item 9: a probe hotspot the test adds to the room (no answer of its
     *  own for any verb or item; named like a hotspot of the room, so its
     *  name has its German) on a free point on screen; `walkTo` makes the
     *  engine walk there first. Its id 'sweepprobe'. */
    T.sweepProbe = ({ walkTo = false } = {}) => {
      const e = E(), rs = e.roomScene, s = e.state, c = rs.cameras.main;
      T.sweepUnprobe();
      const list = rs.roomDef.hotspots;
      if (list !== rs.roomDef.hotspots) throw new Error('the room builds its hotspots anew on every read');
      const me = rs.actors.get(s.activeChar);
      const name = list.find((h) => !h.actor && h.name)?.name;
      for (let sy = 60; sy <= 400; sy += 20) {
        for (let sx = 40; sx <= 920; sx += 20) {
          const p = { x: c.scrollX + sx, y: c.scrollY + sy };
          const box = { x: p.x - 15, y: p.y - 15, w: 30, h: 30 };
          const free = [[0, 0], [-15, -15], [15, -15], [-15, 15], [15, 15]].every(([dx, dy]) => !rs.hotspotAt({ x: p.x + dx, y: p.y + dy }) && !rs.partyMemberAt({ x: p.x + dx, y: p.y + dy }));
          if (!free || !clear(sx, sy) || [[-19, -19], [19, 19]].some(([dx, dy]) => !clear(sx + dx, sy + dy))) continue;
          if (me && Math.hypot(me.x - p.x, me.y - p.y) < 40) continue;
          const probe = { id: 'sweepprobe', name, rect: box };
          if (walkTo) probe.walkTo = { x: me.x + 30, y: me.y };
          list.push(probe);
          S.probe = { list, probe };
          if (rs.hotspotAt(p)?.id !== 'sweepprobe') {
            T.sweepUnprobe();
            continue;
          }
          return { x: p.x, y: p.y };
        }
      }
      throw new Error(`no free point on screen for a probe hotspot in the ${s.currentRoom}`);
    };
    T.sweepUnprobe = () => {
      if (!S.probe) return;
      const i = S.probe.list.indexOf(S.probe.probe);
      if (i >= 0) S.probe.list.splice(i, 1);
      S.probe = null;
    };
    /** Item 9: the next walk the room plans finds no path (the engine's "can't reach"). */
    T.sweepBlockNextWalk = () => {
      const wa = E().roomScene.walkArea, orig = wa.findPath;
      wa.findPath = function () {
        wa.findPath = orig;
        return null;
      };
    };
    /** Item 9: give the active member an item (silently, as a scene would). */
    T.sweepGiveItem = (item) => {
      const e = E();
      if (!e.state.inventory.includes(item)) e.makeContext().addItem(item, { silent: true, char: e.state.activeChar });
      return [...e.state.inventory];
    };
    /** Item 9: two items the active member holds that have no combine either way, or null. */
    T.sweepPair = () => {
      const inv = E().state.inventory;
      for (const a of inv) for (const b of inv) if (a !== b && T.sweepSource({ id: '@item', verb: 'use', item: a, with: b }).src === 'default') return [a, b];
      return null;
    };
    T.sweepWatch = (watch) => {
      S.watch = watch;
    };
  };
  install();
}
PAGE_EXT.push(sweepLib);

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

/** tab.start in a renderer process of its own, again when a step of the
 *  page's boot timed out (under a heavy load the canvas can take longer than
 *  Playwright's 30 s for its bounding box). A page loaded again in the same
 *  process keeps the old page's memory until a later garbage collection
 *  (measured: 2.4 GB for half a minute into the new page), so the old page
 *  goes first: its records to the harness (as tab.start's own gather), then
 *  a page of another site (Chromium gives it a new process and ends the old
 *  one), then tab.start. */
async function sweepStart(tab, target) {
  if (!tab.crashed) {
    const d = await tab.ev(() => ({ url: location.href, lines: window.__lines ?? [], toasts: window.__toasts ?? [], misses: [...(window.__engine?.glossMisses ?? [])] })).catch(() => null);
    if (d && (d.lines.length || d.toasts.length || d.misses.length)) tab.pages.push(d);
    // (Answered here, not by a server: the dev server need not listen on a
    // second address, and an error page still loading breaks the next goto.)
    const away = 'http://away.example/';
    await tab.page.route(away, (route) => route.fulfill({ contentType: 'text/html', body: '' }));
    await tab.page.goto(away, { timeout: 30000 });
    await tab.page.unroute(away);
  }
  for (let n = 1; ; n++) {
    try {
      return await tab.start(target);
    } catch (err) {
      if (tab.crashed || n >= 3 || !/Timeout \d+ms exceeded/.test(err.message)) throw err;
      console.log(`  (note: [${tab.name}] the start timed out (${err.message.split('\n')[0]}): once more)`);
    }
  }
}

/** Load the page afresh in dev scene `id` with the German help on (key G);
 *  true once it is on. The help is a preference the page keeps: a page
 *  loaded again has it on already, and G would switch it off. */
async function sweepBoot(tab, id) {
  await sweepStart(tab, id);
  await tab.inPage((w) => window.__t.sweepWatch(w), SWEEP_WATCH);
  for (let n = 0; n < 3; n++) {
    if (await tab.ev(() => window.__engine.glossOn)) return true;
    await tab.inPage(() => window.__t.key('G'));
    if (await tab.until(() => tab.ev(() => window.__engine.glossOn), 5000)) return true;
  }
  return false;
}

/** A job's units ('<scene>' or '<scene>:<member>,…'), each member swept in
 *  a page loaded afresh; then the job's checks. `extra(tab)`: more steps. */
async function sweepScenes(tab, units, budget, extra = null) {
  const w0 = Date.now();
  sweepSourcesOk(tab);
  const quiet = TURN_MS + 2000;
  const done = [];
  let hangs = 0, help = true;
  for (const unit of units) {
    const [id, only] = unit.split(':');
    const want = only ? only.split(',') : null;
    help = (await sweepBoot(tab, id)) && help;
    const order = await tab.inPage((q) => window.__t.sweepOrder(q), quiet);
    const members = order.filter((m) => !want || want.includes(m.id));
    if (want && members.length !== want.length) throw new Error(`${unit}: not in the party after the rests: ${want.filter((m) => !order.some((x) => x.id === m)).join(', ')}`);
    for (const [i, m] of members.entries()) {
      const u0 = Date.now();
      const parts = [];
      // The first member in the page the order was read in; every other in a page loaded afresh.
      let fresh = i === 0 && members[0].id === order[0].id;
      if (!fresh) help = (await sweepBoot(tab, id)) && help;
      // An interaction that never ends (a game bug) leaves the page busy for
      // good: it is noted, the page loaded again, and the sweep goes on after it.
      for (let from = null; ; ) {
        const part = await tab.inPage((a) => window.__t.sweepUnit(a), { id, member: m.id, quiet: fresh && !from ? 0 : quiet, watch: SWEEP_WATCH, from });
        parts.push(part);
        if (!part.hung) break;
        console.log(`  [${tab.name}] ${id}: ${MEMBER_NAME[m.id]}: ${part.hung.what} never ended — the page is loaded again, the sweep goes on after it`);
        if (++hangs > 5) throw new Error(`more than 5 interactions never ended (the last: ${id}, ${part.hung.what})`);
        help = (await sweepBoot(tab, id)) && help;
        fresh = false;
        from = { task: part.hung.task + 1, kn: part.hung.kn ?? part.kn, picked: part.hung.picked };
      }
      const u = sweepMerge(parts, id, m);
      u.wall = Date.now() - u0;
      done.push(u);
      const extraNote = [u.direct && `${u.direct} direct`, u.hungs.length && `${u.hungs.length} never ended`, u.reruns && `${u.reruns} dialog reruns`, u.outside.length && `${u.outside.join(', ')} of an actor outside the room: not acted on`].filter(Boolean).map((x) => `, ${x}`).join('');
      const slow = [...u.recs].sort((a, b) => b.ms - a.ms).slice(0, 3).map((r) => `${r.verb}${r.item ? ' ' + r.item : ''} → ${r.id} ${(r.ms / 1000).toFixed(1)} s`);
      console.log(`  [${tab.name}] ${new Date().toTimeString().slice(0, 8)} ${id} ${MEMBER_NAME[m.id]} (${u.room}): ${u.recs.length} interactions (${u.hotspots.length} hotspots; ${u.deduped.length} more defaults deduped; ${u.restores} restores${extraNote}); ${Math.round(u.wall / 1000)} s (${Math.round(u.recs.reduce((a, r) => a + r.ms, 0) / 1000)} s of game time; the longest: ${slow.join(', ')}); JS heap ${u.heap} MB`);
      const full = u.recs.filter((r) => !r.run).length + u.gone.length + u.hungs.length === u.tasks && u.recs.length > 0 && u.deduped.length + u.tasks === u.all;
      tab.ok(
        `${id}: ${MEMBER_NAME[m.id]} swept in the ${u.room} (${m.room === order[0].room ? 'the scene\'s room' : 'switched into it'}): every verb on each of the ${u.hotspots.length} visible hotspots (${u.deduped.length} default answers counted, not clicked), each item given to each member there and used on each hotspot (${u.recs.length} interactions)`,
        full && u.room === m.room && !u.gone.length,
        `${u.recs.length}/${u.tasks}${u.gone.length ? ` (gone: ${u.gone.slice(0, 4).join(', ')})` : ''}${u.hungs.length ? ` (never ended: ${u.hungs.map((h) => h.what).join(', ')})` : ''}${u.room !== m.room ? ` (in the ${u.room}, not the ${m.room})` : ''}`
      );
    }
  }
  tab.ok('the German help is on in every page (key G: engine.glossMisses counts)', help);
  if (extra) await extra(tab);
  sweepJudge(tab, done);
  const s = Math.round((Date.now() - w0) / 1000);
  console.log(`  [${tab.name}] the job took ${s} s; its budget ${budget} s (alone, at a low load)`);
  if (s > budget * 2) tab.warn(`the job took ${s} s, more than twice its budget of ${budget} s (the machine's load?)`);
}

/** One member's parts (the page loaded again after a hang) as one record. */
function sweepMerge(parts, id, m) {
  const u = { ...parts[0], heap: Math.max(...parts.map((p) => p.heap)), scene: id, member: m.id, recs: [], gone: [], deduped: [], hungs: [], says: [], titles: [], toasts: [], choices: [], errs: [], misses: [], restores: 0, reruns: 0 };
  parts.forEach((p, page) => {
    u.recs.push(...p.recs.map((r) => ({ ...r, page })));
    u.gone.push(...p.gone);
    if (p.hung) u.hungs.push(p.hung);
    u.restores += p.restores;
    u.reruns += p.reruns;
    for (const key of ['says', 'titles', 'toasts', 'choices', 'errs', 'misses']) u[key].push(...p[key].map((x) => (typeof x === 'string' ? x : { ...x, page })));
  });
  u.deduped = parts[0].deduped;
  u.unclickable = parts[0].unclickable;
  u.direct = u.recs.filter((r) => r.how.startsWith('direct')).length;
  return u;
}

/** The checks of item 7 (and item 9 from the defaults met) over a job's units. */
function sweepJudge(tab, units) {
  const recs = units.flatMap((u) => u.recs.map((r) => ({ ...r, scene: u.scene })));
  const hung = units.flatMap((u) => u.hungs.map((h) => ({ ...h, scene: u.scene })));
  const key = (scene, page, member, k) => `${scene}|${member}|${page}|${k}`;
  const byK = new Map([...recs, ...hung.map((h) => ({ ...h, page: 0 }))].map((r) => [key(r.scene, r.page ?? 0, r.member, r.k), r]));
  const withUnit = (u, list) => u[list].map((x) => ({ ...x, scene: u.scene, unit: u.member }));
  const recOf = (x) => byK.get(key(x.scene, x.page ?? 0, x.unit, x.k ?? x.after)) ?? null;
  const what = (x) => {
    if (x.who === 'glossMisses') return `[${x.scene}] engine.glossMisses at the end of the unit`;
    const r = recOf(x);
    if (!r) return `[${x.scene} ${MEMBER_NAME[x.unit] ?? ''}] the scene's start, its rests or the switch`;
    const t = `${MEMBER_NAME[r.member] ?? r.member}: ${r.verb}${r.item ? ' ' + r.item : ''}${r.with ? ' + ' + r.with : ''} → ${r.id}`;
    return `[${x.scene}] ${x.k === null ? `after ${t} (a quick load or what the room starts)` : t}`;
  };
  const report = (label, bad, fmt, extra = '') => {
    const keys = new Map();
    for (const x of bad) {
      const k = fmt(x);
      keys.set(k, [...(keys.get(k) ?? []), x]);
    }
    for (const [k, xs] of [...keys].slice(0, 25)) console.log(`    ${k}  ×${xs.length}  e.g. ${what(xs[0])}`);
    tab.ok(label, bad.length === 0, bad.length ? `${bad.length} (${keys.size} different)${extra}` : extra);
  };
  const says = units.flatMap((u) => withUnit(u, 'says'));
  const lines = says.filter((x) => x.text !== '▼');
  const titles = units.flatMap((u) => withUnit(u, 'titles'));
  const toasts = units.flatMap((u) => withUnit(u, 'toasts'));
  const choices = units.flatMap((u) => withUnit(u, 'choices'));
  const texts = [...lines.map((x) => ({ ...x, kind: 'line' })), ...titles.map((x) => ({ ...x, kind: 'title card' })), ...toasts.map((x) => ({ ...x, kind: 'toast' })), ...choices.map((x) => ({ ...x, kind: 'choice' }))];
  const c4texts = texts.filter((x) => x.c4);

  // No chapter-1–3 text (nor one of no source) while c4Started: lines, title cards, toasts, choices, wherever they come from.
  const judged = c4texts.map((x) => ({ ...x, cls: sweepKind(x.text) }));
  const devs = [], ch13 = [], unknown = [];
  for (const x of judged) {
    if (x.cls.kind === 'unknown') unknown.push(x);
    if (x.cls.kind !== 'ch13' && x.cls.kind !== 'c5') continue;
    const ok = sweepAllowed(x, recOf(x));
    if (!ok) ch13.push(x);
    else if (ok.dev) devs.push({ ...x, why: ok.why, dev: ok.dev });
  }
  const count = (kind) => c4texts.filter((x) => x.kind === kind).length;
  report(
    `§9.10.7 no chapter-1–3 (or chapter-5) text in chapter 4: ${count('line')} lines, ${count('title card')} title cards, ${count('toast')} toasts, ${count('choice')} choices (a text of chapters 1–3's code — also where chapter 4 writes it again —, unless the spec reuses it)`,
    ch13,
    (x) => `${x.kind} ${x.who ?? ''}: "${x.text}" (${x.cls.where})`
  );
  report(`§9.10.7 every text shown in chapter 4 is found in the sources (else it cannot be judged)`, unknown, (x) => `${x.kind} ${x.who ?? ''}: "${x.text}"`);
  if (devs.length) {
    const seen = new Map();
    for (const d of devs) seen.set(d.text, d);
    for (const d of seen.values()) console.log(`    "${d.text}" — ${d.why}; but ${d.dev}  e.g. ${what(d)}`);
    tab.warn(`§9.10.7 ${seen.size} of Kit's Looks give a chapter-1–3 line other than the one the spec's rule names (${devs.length} times)`, [...seen.keys()].map((t) => `"${t}"`).join(', '));
  }

  // No Kit line said by an animal.
  const animal = lines.filter((x) => ANIMALS.includes(x.who) || (x.c4 && ANIMALS_C4.includes(x.who)));
  report(`§9.10.7 no Kit line said by an animal: every line of ${[...ANIMALS, ...ANIMALS_C4].join('/')} is an animal line (§1.6.5; ${animal.length} lines, the fast-forwarded ones too)`, animal.filter((x) => animalProblem(x.text)), (x) => `${x.who}: "${x.text}" — ${animalProblem(x.text)}`);

  // No Kit line while an animal is active beyond the spec's: in what an
  // animal's click starts (the scenes a jump or a load starts are the dev
  // scene's own staging, the play and party jobs' business).
  const kitLines = lines.filter((x) => x.c4 && x.k !== null && (x.who === 'player' || x.who === 'kitvoice') && x.active !== 'player');
  let helpers = 0, given = 0;
  const kitBad = kitLines.filter((x) => {
    const r = recOf(x);
    if (!r) return true;
    const g = SWEEP_KIT_FOR_ANIMALS.find(([text]) => text === x.text);
    if (g && g[2](r)) return !++given;
    if (r.verb === 'talkto' && !r.item && SWEEP_HELPER_SPOTS.includes(r.id)) {
      x.want = sweepRow(r.st);
      if (x.want.kitLine === x.text) return !++helpers;
    }
    return true;
  });
  report(
    `§9.10.7 Kit speaks while an animal is active only where the spec gives her the line: Talk to Kit, her eye, the cracks → the helper line of the row §4.3 chooses (a model of the spec, ${helpers}); the give table and the water gag, in their interactions (${given})`,
    kitBad,
    (x) => `${x.who} (${x.active} active): "${x.text}"${x.want ? ` — want ${x.want.id}'s "${x.want.kitLine}" (the game's row: ${recOf(x)?.gameRow})` : ''}`
  );

  // German.
  const misses = units.flatMap((u) => u.misses.map((m) => ({ scene: u.scene, unit: u.member, text: m })));
  for (const m of [...new Map(misses.map((m) => [m.text, m])).values()]) console.log(`    [${m.scene}] engine.glossMisses: "${m.text}"`);
  report(
    `§9.10.7 German: every line (${lines.length}), title card (${titles.length}), toast (${toasts.length}) and choice (${choices.length}) has its German; engine.glossMisses empty (German help on)`,
    [...texts.filter((x) => x.noDe), ...misses.map((m) => ({ ...m, k: null, after: null, who: 'glossMisses', kind: 'miss' }))],
    (x) => `${x.kind} ${x.who ?? ''}: "${x.text}"`
  );

  // Every interaction ends (a soft lock: busy for good, Esc included; the page was loaded again).
  report('§9.10.7 every interaction ends: none leaves the game busy for good, Esc included', hung.map((h) => ({ ...h, after: null, unit: h.member })), (x) => `${MEMBER_NAME[x.member]}: ${x.what}: ${x.msg}`);

  // No exception, no console error.
  const errs = units.flatMap((u) => withUnit(u, 'errs'));
  report('§9.10.7 no exception and no console error in any interaction', errs, (x) => x.msg.split('\n').slice(0, 2).join(' '));

  // Every visible hotspot has a point a click reaches.
  const unclick = units.flatMap((u) => u.unclickable.filter((id) => !SWEEP_UNCLICKABLE.has(id)).map((id) => ({ scene: u.scene, unit: u.member, member: u.member, id, away: u.outside.includes(id), k: null, after: null })));
  report(`§9.10.7 every visible hotspot has a point in the room a click reaches (the room's own hit test, 3 px around too)${SWEEP_UNCLICKABLE.size ? `; the spec's exceptions: ${[...SWEEP_UNCLICKABLE.keys()].join(', ')}` : ''}`, unclick, (x) => `${x.id} (${MEMBER_NAME[x.member]} active${x.away ? '; its actor stands outside the room' : ''})`);
  const offScreen = recs.filter((r) => r.how === 'direct (off screen)');
  if (offScreen.length) tab.warn(`${offScreen.length} interactions acted on directly: their hotspot stayed off screen after the walk towards it`, [...new Set(offScreen.map((r) => `${r.scene} ${MEMBER_NAME[r.member]} ${r.id}`))].join(', '));

  // Dialogs: every choice shown was picked at least once in its unit.
  const unpicked = [];
  for (const u of units) {
    const picked = new Set(u.recs.flatMap((r) => r.offered.filter((c) => !r.unpicked.includes(c))));
    for (const c of new Set(u.choices.filter((x) => x.c4).map((x) => x.text))) if (!picked.has(c)) unpicked.push(`${u.scene} ${MEMBER_NAME[u.member]}: "${c}"`);
  }
  const shownChoices = new Set(choices.filter((x) => x.c4).map((x) => `${x.scene}|${x.unit}|${x.text}`)).size;
  if (unpicked.length) tab.warn(`§9.10.7 dialogs: ${unpicked.length} of ${shownChoices} choices shown were never picked (an interaction runs again at most 6 times)`, unpicked.slice(0, 12).join('; '));
  else tab.ok(`§9.10.7 dialogs: each of the ${shownChoices} choices shown in chapter 4 was picked once (${units.reduce((a, u) => a + u.reruns, 0)} interactions run again for it)`, true);

  // Item 9 from the sweep: the defaults met.
  const defs = recs.filter((r) => r.src === 'default');
  const said = new Map();
  for (const x of lines) {
    const k = key(x.scene, x.page ?? 0, x.unit, x.k);
    if (x.k !== null && !said.has(k) && (x.who === x.active || (x.active === 'peanut' && x.who === 'peanutonkit'))) said.set(k, x.text);
  }
  const saidBy = (r) => said.get(key(r.scene, r.page ?? 0, r.member, r.k));
  const wrong = defs.filter((r) => {
    const want = SWEEP_DEFAULTS[r.member]?.[r.key];
    const got = saidBy(r);
    if (!want) return true;
    if (Array.isArray(want)) return !want.includes(got);
    return (typeof want === 'function' ? want(r.name) : want) !== got;
  });
  report(
    `§9.10.9 every answer the engine took from the defaults (${defs.length} heard; ${units.reduce((a, u) => a + u.deduped.length, 0)} more counted) is the active member's own (§1.6.6)`,
    wrong.map((r) => ({ ...r, unit: r.member, who: r.member, text: saidBy(r) ?? '(nothing)', after: null })),
    (x) => `${x.member} ${x.key}: "${x.text}" (want "${[SWEEP_DEFAULTS[x.member]?.[x.key]].flat().map((w) => (typeof w === 'function' ? w(x.name) : w)).join('" or "')}")`
  );
  const alt = [];
  let looks = 0;
  for (const u of units) {
    if (u.member === 'player') continue;
    // (A page loaded again after a hang starts the count afresh.)
    const ls = u.recs.filter((r) => r.src === 'default' && r.key === 'lookat').map((r) => ({ text: saidBy({ ...r, scene: u.scene }), page: r.page }));
    looks += ls.length;
    for (let i = 1; i < ls.length; i++) if (ls[i].text === ls[i - 1].text && ls[i].page === ls[i - 1].page) alt.push({ scene: u.scene, unit: u.member, k: null, after: null, who: u.member, text: ls[i].text });
  }
  report(`§9.10.9 an animal's default Look alternates its two lines (${looks} met on hotspots that leave it to the default)`, alt, (x) => `${x.who}: "${x.text}" twice in a row`);
}

/** G1's order, which the sweep's restores rule out (§9.10.7 every
 *  interaction ends): in c4-jobs Seven climbs the pipe (the drop falls into
 *  Grandma's can; Esc at once), then onto the leaf while the drop is still
 *  falling, so that the leaf bends (3.5–4.5 s after the click) when the
 *  drop forms again (5 s after it fell): the click 1.0 s after the fall,
 *  else 0.7 or 1.3 s; each in a page loaded afresh, until one never ends. */
async function sweepOrderDrop(tab) {
  const runs = [];
  for (const after of [1000, 700, 1300]) {
    await sweepBoot(tab, 'c4-jobs');
    await tab.quiet(TURN_MS + 2000);
    await tab.switchTo('numberseven', { by: 'key', quiet: 1500 });
    const r = await tab.inPage(({ w, a }) => window.__t.sweepOrderDrop(w, a), { w: SWEEP_WATCH, a: after });
    runs.push({ after, ...r });
    console.log(`  [${tab.name}] c4-jobs, Seven: Use pipe4 (Esc), Use leaf4 ${r.at ?? '?'} ms after the drop fell (${r.falling ? 'still falling' : 'back already'}): ${r.ended ? 'it ended' : `it never ended: ${r.msg}`}`);
    if (!r.ended) break;
  }
  tab.ok(`c4-jobs, Seven: Use pipe4 (the drop falls; Esc), then Use leaf4 while the drop is still falling (the order is set up: ${runs.length} tries)`, runs.every((r) => r.falling), runs.filter((r) => !r.falling).map((r) => `${r.after} ms: ${r.msg || 'the drop was back before the leaf'}`).join(', '));
  const hung = runs.find((r) => !r.ended);
  tab.ok('§9.10.7 every interaction ends, in this order too: Seven on the leaf while the drop of his pipe climb is still falling (G1)', !hung, hung ? `the leaf ${hung.at} ms after the fall: ${hung.msg}` : '');
}

/** Item 9: each verb's default per member through the real UI, then Kit's in chapter 3, then the defaults' c4Started guard. */
async function sweepDefaults(tab) {
  const got = [];
  const one = (task) => tab.inPage((task) => window.__t.sweepDefault(task), task);
  const spots = (item) => tab.inPage((item) => window.__t.sweepDefaultSpots(item), item);
  const probe = (opts) => tab.inPage((opts) => window.__t.sweepProbe(opts), opts);
  const unprobe = () => tab.inPage(() => window.__t.sweepUnprobe());
  const want = (m, key, name) => [SWEEP_DEFAULTS[m][key]].flat().map((w) => (typeof w === 'function' ? w(name) : w));
  /** The page loaded afresh in a scene (its rests played), `m` active. */
  const boot = async (id, m) => {
    await sweepStart(tab, id);
    await tab.inPage((w) => window.__t.sweepWatch(w), SWEEP_WATCH);
    await tab.quiet(TURN_MS + 2000);
    if ((await tab.active()) !== m) await tab.switchTo(m, { by: 'key', quiet: 1500 });
  };
  /** A verb's default heard: on a hotspot that leaves it to the default, else on the probe. */
  const verb = async (m, v, sp, label = null) => {
    let r, how;
    if (sp.spots[v]) {
      r = await one({ id: sp.spots[v], verb: v });
      how = `${v} → ${r.id}`;
    } else {
      await probe();
      r = await one({ id: 'sweepprobe', verb: v });
      await unprobe();
      how = `${v} → the probe hotspot (no hotspot here leaves it to the default)`;
    }
    got.push({ m, label, key: v, how, text: r.first, want: want(m, v), src: r.src });
    return r.first;
  };
  /** Every default of the active member `m`, heard (`inject`: an item it
   *  never holds, put in its inventory by the test, for its item look). */
  const member = async (m, { label = null, inject = null }) => {
    const sp = await spots(null);
    if (sp.active !== m) throw new Error(`${m} is not active (${sp.active})`);
    for (const v of SWEEP_VERBS) await verb(m, v, sp, label);
    if (inject) await tab.inPage((item) => window.__t.sweepGiveItem(item), inject);
    // Two items it holds with no combine either way (the noCombine default).
    const inv = await tab.inv();
    const pair = await tab.ev(() => window.__t.sweepPair());
    if (!inv.length) {
      tab.warn(`§9.10.9 ${label ?? MEMBER_NAME[m]}: holds no item here: no effect, not wanted, no combine and the item look not heard`);
      return;
    }
    if (!pair) tab.warn(`§9.10.9 ${label ?? MEMBER_NAME[m]}: no two items without a combine (${inv.join(', ')}): no combine not heard`);
    const [a, b] = pair ?? [inv[0], null];
    const isp = await spots(a);
    for (const [v, key] of [['use', 'noEffect'], ['give', 'notWanted']]) {
      let r, how;
      if (isp.spots[v]) {
        r = await one({ id: isp.spots[v], verb: v, item: a });
        how = `${v} ${a} → ${r.id}`;
      } else {
        await probe();
        r = await one({ id: 'sweepprobe', verb: v, item: a });
        await unprobe();
        how = `${v} ${a} → the probe hotspot`;
      }
      got.push({ m, label, key, how, text: r.first, want: want(m, key), src: r.src });
    }
    const c = b && (await one({ id: '@item', verb: 'use', item: a, with: b }));
    if (c) got.push({ m, label, key: 'noCombine', how: `use ${a} + ${b}${[a, b].includes(inject) ? ` (the ${inject} put in by the test)` : ''}`, text: c.first, want: want(m, 'noCombine'), src: c.src });
    if (m === 'player') {
      const name = await tab.ev((it) => window.__engine.items[it]?.name ?? it, a);
      got.push({ m, label, key: 'itemLook', how: 'read, not heard (every item Kit can hold has her own look)', text: await tab.ev((n) => window.__engine.strings.itemLook(n), name), want: want(m, 'itemLook', name), src: 'default' });
    } else {
      const it = inject ?? a;
      const r = await one({ id: '@item', verb: 'lookat', item: it });
      // Every item has a look of its own (c4.ts byMember), which gives a member it has no line for the default.
      got.push({ m, label, key: 'itemLook', how: `Look at the ${it}${inject ? ' (put in by the test: it has no line for the animals, so its look gives the default)' : ''}`, text: r.first, want: want(m, 'itemLook'), src: 'default' });
    }
    // Can't reach: the probe's walk made impossible (no chapter-4 walk is blocked).
    await probe({ walkTo: true });
    await tab.inPage(() => window.__t.sweepBlockNextWalk());
    const r = await one({ id: 'sweepprobe', verb: 'lookat' });
    await unprobe();
    got.push({ m, label, key: 'cantReach', how: 'Look at the probe hotspot, its walk made impossible by the test', text: r.first, want: want(m, 'cantReach'), src: 'default' });
  };
  /** An animal's default Look in a fresh page: the 1st, 2nd, 3rd time (on a hotspot that leaves it to the default, else the probe). */
  const looks = async (m) => {
    const sp = await spots(null);
    const L = SWEEP_DEFAULTS[m].lookat;
    const heard = [];
    const id = sp.spots.lookat ?? (await probe(), 'sweepprobe');
    for (let i = 0; i < 3; i++) heard.push((await one({ id, verb: 'lookat' })).first);
    if (id === 'sweepprobe') await unprobe();
    tab.ok(`§9.10.9 ${MEMBER_NAME[m]}'s default Look, the 1st, 2nd and 3rd time in a fresh page (Look at ${id === 'sweepprobe' ? 'the probe hotspot: no hotspot here leaves it to the default' : id}): "${L[0]}", "${L[1]}", "${L[0]}"`, heard.join('|') === [L[0], L[1], L[0]].join('|'), heard.join(' | '));
  };

  // Seven in Mouse Town (c4-gate: he holds nothing; the lamp is put in by the test), then with the capsule (c4-handover).
  await boot('c4-gate', 'numberseven');
  await looks('numberseven');
  await boot('c4-handover', 'numberseven');
  await member('numberseven', { inject: 'lamp' });
  // Peanut under the bed with the phone and the marble.
  await boot('c4-phone', 'peanut');
  await looks('peanut');
  await member('peanut', { inject: 'lamp' });
  // Kit at the parcel (phone, peanut, peanuts).
  await boot('c4-parcel', 'player');
  await member('player', {});
  // Kit in chapter 3 (the roof), in a page that showed chapter 4 before.
  await boot('c4-dark', 'peanut');
  await tab.jump('c4-seam', { quiet: TURN_MS + 2000 });
  const seam = await tab.ev(() => ({ c4: !!window.__engine.state.getFlag('c4Started'), active: window.__engine.state.activeChar, room: window.__engine.state.currentRoom, inv: [...window.__engine.state.inventory] }));
  tab.ok('c4-seam after c4-dark: chapter 3 (c4Started off), Kit on the roof', !seam.c4 && seam.active === 'player' && seam.room === 'roof', JSON.stringify(seam));
  await member('player', { label: 'Kit (chapter 3, after chapter 4)' });
  // The guard (last: it ends the page): Peanut active under the bed,
  // c4Started switched off by the test: Kit's defaults, in Peanut's mouth.
  // A state the game never reaches: its lines are judged here and taken out
  // of the harness's records afterwards (§9.10.5 judges every line of
  // `peanut` in every chapter, and these are Kit's by design).
  await boot('c4-dark', 'peanut');
  const mark = await tab.ev(() => window.__lines.length);
  await tab.ev(() => window.__engine.state.setFlag('c4Started', false));
  const sp = await spots(null);
  for (const v of ['lookat', 'use', 'talkto']) {
    const r = await (sp.spots[v] ? one({ id: sp.spots[v], verb: v }) : (async () => {
      await probe();
      const x = await one({ id: 'sweepprobe', verb: v });
      await unprobe();
      return x;
    })());
    got.push({ m: 'peanut', label: 'Peanut active, c4Started switched off by the test (the guard: Kit\'s)', key: v, how: `${v} → ${r.id === 'sweepprobe' ? 'the probe hotspot' : r.id}`, text: r.first, want: want('player', v), src: r.src });
  }
  await tab.quiet(500);
  const dropped = await tab.ev((m) => {
    const L = window.__lines, out = L.splice(m);
    L.push(...out.filter((x) => x.c4));
    return out.filter((x) => !x.c4).map((x) => `${x.who}: ${x.text}`);
  }, mark);
  console.log(`  [${tab.name}] the guard's ${dropped.length} lines taken out of the harness's records: ${dropped.join(' | ')}`);

  for (const g of got) {
    const name = g.label ?? MEMBER_NAME[g.m];
    const read = g.how.startsWith('read');
    tab.ok(`§9.10.9 ${name}: ${g.key} — ${g.how}${read ? '' : ' (heard)'}: "${g.want.join('" or "')}"`, g.want.includes(g.text) && g.src === 'default', g.want.includes(g.text) ? (g.src === 'default' ? '' : `the engine took an own answer (${g.src})`) : `said "${g.text}"`);
  }
}

/** The units: [job, what it covers, units ('<scene>' or '<scene>:<member>,…'),
 *  its budget in s (alone, at a low load: a page per member, ~15 s to load
 *  and play the rests, then ~60–80 interactions in 15–75 s, some loaded back)]. */
const SWEEP_GROUPS = [
  ['sweep-bedroom-a', 'the seam (chapter 3, the roof), the bedroom with Kit (and Peanut), Peanut under the bed in the dark', ['c4-seam', 'c4-parcel', 'c4-lost', 'c4-plan', 'c4-dark'], 560],
  ['sweep-underbed', 'under the bed (Peanut) with Kit in the bedroom, Seven in Mouse Town', ['c4-light', 'c4-phone', 'c4-referee'], 560],
  ['sweep-attic', 'the attic (Kit, then Seven), Peanut parked in the bedroom', ['c4-tin', 'c4-call', 'c4-arrive'], 560],
  ['sweep-town-a', 'Mouse Town (Seven), Kit in the attic, Peanut in the bedroom; Peanut in the kitchen, Kit in the bedroom', ['c4-gate', 'c4-scrum', 'c4-grandma'], 640],
  ['sweep-town-b', 'under the bed and Mouse Town, all three parked apart', ['c4-marble', 'c4-final', 'c4-prize'], 720],
  ['sweep-bedroom-b', 'the bedroom with all three: the shadow, the handover', ['c4-shadow', 'c4-handover'], 480],
  ['sweep-kitchen-a', "the kitchen with all three: the jobs, Grandpa bald; and G1's order", ['c4-jobs', 'c4-bald'], 570],
  ['sweep-kitchen-b', 'the kitchen with all three: the drop, the present', ['c4-drop', 'c4-present'], 480],
  ['sweep-kitchen-c', 'the kitchen with all three: after the end', ['c4-end'], 240],
];
const SWEEP_JOBS = [
  ...SWEEP_GROUPS.map(([name, , units, budget]) => ({ name, run: (tab) => sweepGuarded(tab, () => sweepScenes(tab, units, budget, name === 'sweep-kitchen-a' ? sweepOrderDrop : null)) })),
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
// - hints-steps-a … -g: "the same check at each step of the playthrough"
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
//   the chapter: no easy line); an easy toast fades once its step is done.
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

/** A row's text by the party's state (`{ chars: { id: { room, inventory } } }`):
 *  `pick(ps)` names one of `texts`. */
const hintsBy = (texts, pick) => Object.assign((ps) => texts[pick(ps)], { texts: Object.values(texts) });
/** A row's text in the state `ps`, and every text it can be. */
const hintsText = (x, ps) => (typeof x === 'function' ? x(ps) : x);
const hintsTexts = (x) => (typeof x === 'function' ? x.texts : x ? [x] : []);
/** R14's easy line by Seven's room: the attic has no mouse hole, but the "mouse town". */
const HINTS_R14_EASY = {
  bedroom: 'Seven: into the mouse hole. At the gate, squeak THREE times!',
  attic: 'Seven: go to the mouse town. At the gate, squeak THREE times!',
  mousetown: 'Seven: at the gate, squeak THREE times!',
};
/** R10's easy line by Kit's room: once she is up there the only ladder in sight leads down. */
const HINTS_R10_EASY = { attic: "Kit: look at Grandpa's tin.", elsewhere: 'Kit: up the ladder. Look at the tin.' };
/** Whether Kit is up in the attic, where Peanut can't follow her (R9, R10). */
const hintsKitUp = (ps) => (ps.chars.player?.room === 'attic' ? 'attic' : 'elsewhere');
/** Who holds the marble (R18). */
const hintsMarble = (ps) => ['player', 'peanut'].find((id) => ps.chars[id]?.inventory.includes('marble')) ?? 'nobody';

/** §4.3's rows, in its order (the order is the priority): WHO ('K' Kit, 'P'
 *  Peanut, 'S' Seven, 'A' the active one; 'R7': Peanut while he is under
 *  the bed, else Kit; 'R9': Kit while she is up in the attic, else Peanut;
 *  'R18': Kit while she holds the marble, else Peanut),
 *  the helper line, the thought per member (K, P, S), the easy line (or
 *  none; `hintsBy`: by the state). `kit` and `grandpa` are the helper line in Kit's and in Grandpa's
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
    who: 'R9', helper: "Peanut has got Kit's phone. Give it to Kit!", P: 'Toot! (The phone! For Kit!)', K: 'Peanut has got my phone. DOWN the ladder!',
    easy: hintsBy({ attic: 'Kit: down the ladder, to Peanut.', elsewhere: 'Peanut: click "Give", the phone, then Kit.' }, hintsKitUp),
    kit: 'Peanut has got my phone. Give it to me, Peanut!',
  },
  R10: {
    who: 'K', helper: "The XXL capsule! In Grandpa's tin. In the attic!", K: 'The XXL capsule… In the attic!', easy: hintsBy(HINTS_R10_EASY, hintsKitUp),
    grandpa: 'The XXL capsule! In my tin. In the attic!',
  },
  R11: { who: 'K', helper: 'Tiny footprints… to the mouse corner!', K: 'The footprints go to the mouse corner…', easy: 'Kit: look at the little sign in the mouse corner.' },
  R12: { who: 'K', helper: 'Kit needs a mouse. Wanda has got a mouse!', K: 'I need a mouse. Wanda has got a mouse!', easy: 'Kit: use your phone. Call Wanda!' },
  R13: { who: 'K', helper: 'Wanda is coming. With Number Seven!', K: 'Wanda is coming. With Number Seven!' },
  R14: {
    who: 'S', helper: "Seven, go to Mouse Town! The password is on the mice's sign.", S: 'Squeak. (Mouse Town! The password…)',
    easy: hintsBy(HINTS_R14_EASY, (ps) => (ps.chars.numberseven?.room in HINTS_R14_EASY ? ps.chars.numberseven.room : 'bedroom')),
  },
  R15: { who: 'S', helper: 'Seven, talk to the coach!', S: 'Squeak. (The coach. With the whistle.)', easy: 'Seven: talk to the coach. The mouse with the whistle.' },
  R16: { who: 'P', helper: 'A BIG, LOUD referee… Peanut can TOOT!', P: "Toot! (Big and loud? That's ME!)", easy: 'Peanut: talk to a mouse hole. TOOT into it!' },
  R17: { who: 'S', helper: 'Seven, the coach! Talk to him again!', S: 'Squeak! (Quiet now. The coach!)', easy: 'Seven: talk to the coach.' },
  R18: {
    who: 'R18', P: 'Toot! (The blue marble! IN the hole!)', K: 'My blue marble! IN the mouse hole!',
    helper: hintsBy(
      {
        nobody: 'A SMALL, ROUND, BLUE ball… The marble under the bed!',
        peanut: 'A SMALL, ROUND, BLUE ball… Peanut has got a marble!',
        player: 'A SMALL, ROUND, BLUE ball… Kit has got a marble!',
      },
      hintsMarble
    ),
    easy: hintsBy(
      {
        nobody: 'Peanut: pick up the marble. Use it with the mouse hole.',
        peanut: 'Peanut: use the marble with the mouse hole.',
        player: 'Kit: use the marble with the mouse hole.',
      },
      hintsMarble
    ),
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
/** Every row met: the way on is up the stairs, to bed (chapter 5 starts there). */
HINTS_SPEC.ALL = {
  who: 'A', helper: "It's late. Go to bed, Kit! Up the stairs!", K: "It's late. I must go to bed. Up the stairs!",
  P: 'Toot! (To bed! Up the stairs!)', S: 'Squeak! (To bed! Up the stairs!)',
};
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
  {
    id: 'step 4 from outside: the lamp on, Peanut out in the bedroom', from: 'c4-light', put: { peanut: { room: 'bedroom', pos: { x: 330, y: 436 } } },
    at: 'C4_LIGHT', open: ['R4', 'R6', 'R8'], K: 'R4', P: 'R4',
  },
  { id: 'step 4: Grandpa found, still under the bed', from: 'c4-plan', put: { peanut: { room: 'underbed', entry: 'front' } }, at: 'C4_FOUND', open: ['R7', 'R9', 'R24'], K: 'R7', P: 'R7' },
  {
    id: 'step 5 after 4: the plan known, the phone still under the bed', from: 'c4-phone', flags: [{ c4PhoneFound: false }], put: { peanut: { items: [] } },
    at: 'C4_PLAN', open: ['R8', 'R10', 'R24'], K: 'R10', P: 'R8',
  },
  {
    // Kit climbed up without her phone (S8's "OK! The attic!"): her own steps up there first …
    id: 'step 6 with step 5 open: Peanut has the phone, Kit is up in the attic', from: 'c4-tin', put: { player: { items: ['peanuts'] }, peanut: { items: ['phone'] } },
    at: 'C4_PLAN', open: ['R10', 'R24'], K: 'R10', P: 'R24',
  },
  {
    // … then she has to come down to him: he can't climb the ladder.
    id: 'step 6 done with step 5 open: the sign read, Kit still up in the attic', from: 'c4-tin', flags: ['C4_SIGN'], put: { player: { items: ['peanuts'] }, peanut: { items: ['phone'] } },
    at: 'C4_SIGN', open: ['R9', 'R24'], K: 'R9', P: 'R24',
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
  if (w === 'R9') return ps.chars.player?.room === 'attic' ? 'player' : 'peanut';
  if (w === 'R18') return ps.chars.player?.inventory.includes('marble') ? 'player' : 'peanut';
  return MEMBER_ID[w];
}
/** The "next" toast naming `who`, for `active` (§1.6.9). */
const hintsNextToast = (who, active, ps) => (who === active ? HINTS_NEXT_YOU : (HINTS_NEXT[who]?.[ps.chars[who]?.room] ?? `(no toast for ${who} in ${ps.chars[who]?.room})`));
/** Every easy line of §4.3 (an easy toast is one of them). */
const HINTS_EASY = [...new Set(Object.values(HINTS_SPEC).flatMap((r) => hintsTexts(r.easy)))];
/** Every hint text (helper, thoughts, variants, easy lines, switch lines): a line of these nobody expects is a wrong hint. */
const HINTS_TEXTS = new Set([
  ...Object.values(HINTS_SPEC).flatMap((r) => [r.helper, r.K, r.P, r.S, r.kit, r.grandpa, r.easy].flatMap(hintsTexts)),
  ...Object.values(HINTS_SWITCH).flatMap((x) => Object.values(x)),
]);
/**
 * What the active member's own hint for `rowId` must be (§1.6.9, §4.3): its
 * thought if it is the WHO; else — Kit first thinking the helper line, on the
 * portrait click only — its switch line, and the "next" toast; then, in easy
 * mode, the easy line (Kit's line; a toast while an animal is active, R5).
 * R23 while Peanut is under the bed: Kit's thought and the "next" toast that
 * names him (he has to come out first).
 * { who, lines (`group: text`, in order), toasts (in order), key }.
 */
function hintsExpect(rowId, active, ps, { portrait = true, easy = false } = {}) {
  const sp = HINTS_SPEC[rowId];
  const who = hintsWho(rowId, ps, active);
  const me = HINTS_GROUP_OF[active];
  const lines = [], toasts = [];
  let key = null;
  if (who === active) {
    lines.push(`${me}: ${sp[HINTS_LETTER[active]]}`);
    if (rowId === 'R23' && ps.chars.peanut?.room === 'underbed') toasts.push(HINTS_NEXT.peanut.underbed);
  } else {
    if (portrait && active === 'player') lines.push(`kit: ${sp.kit ?? hintsText(sp.helper, ps)}`);
    lines.push(`${me}: ${HINTS_SWITCH[active][who]}`);
    key = /Press (\d)\./.exec(HINTS_SWITCH[active][who])[1];
    toasts.push(hintsNextToast(who, active, ps));
  }
  if (easy && sp.easy) (active === 'player' ? lines.push(`kit: ${hintsText(sp.easy, ps)}`) : toasts.push(hintsText(sp.easy, ps)));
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
// HINTS_LIVE: the main order of §4.1 in six pieces, and one detour (g), each a list of segments;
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
const HINTS_D9 = D9_ANSWERS.map((text) => ({ do: 'pick', text }));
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
      [{ do: 'switch', id: 'player', by: 'key' }, hck('Kit with the capsule, Peanut still under the bed', 'R23', 'R24', 'R23', ['R23', 'R24'], { portrait: true })],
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
  // Step 6 before step 5 is done: Kit up in the attic, as S8 tells her, her phone still with Peanut.
  // He can't climb the ladder, so her hint says that SHE comes down (it used to send her to him).
  g: {
    start: 'c4-tin',
    segments: [
      [
        { do: 'jump', def: { id: 'hints-live-g', from: 'c4-tin', flags: ['C4_FRESH', 'C4_PLAN'], put: { player: { items: ['peanuts'] }, peanut: { items: ['phone'] } } } },
        hck('Kit in the attic, Peanut with the phone in her room', 'R10', 'R24', null, ['R10', 'R24']),
      ],
      [hv('lookat', 'tray'), hv('lookat', 'micesign'), hck('the sign read, the phone with Peanut', 'R9', 'R24', null, ['R9', 'R24'], { portrait: true })],
      [hv('use', 'hatch', { go: 'bedroom' }), hck('Kit is down', 'R9', 'R9', null, ['R9', 'R24'], { portrait: true })],
      [{ do: 'switch', id: 'peanut', by: 'key' }, { do: 'give', item: 'phone', to: 'player' }, hck('the phone with Kit', 'R12', 'R24', null, ['R12', 'R24'], { portrait: true })],
    ],
  },
};
/** Check one live check record (window.__t.hintsDo) against its action `want`. */
function hintsCheckLive(tab, rec, want) {
  const L = rec.name;
  const wantRows = Object.fromEntries(['K', 'P', 'S'].filter((x) => want[x]).map((x) => [MEMBER_ID[x], want[x]]));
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
  .flatMap(([scene, v]) => ['K', 'P', 'S'].filter((L) => v[L]).map((L) => [scene, MEMBER_ID[L]]));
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
      out.members[m.id] = { id: r.id, who: c4.rowWho(s, r), cuckoo: c4.cuckooLine(s), goal: { wanda: g.wanda, kit: g.kit, row: g.row?.id ?? null } };
      out.open ??= c4.C4_ROWS.filter((x) => x.open(s)).map((x) => x.id);
    }
    return out;
  };
  /** The game's rows, switch lines and "next" toasts (c4.ts), as data; each
   *  row's WHO, helper and easy line read in every party of `parties`
   *  (`{ chars: { id: { room, inventory } } }`), one entry each. */
  T.hintsTable = async (parties) => {
    const c4 = await T.c4();
    const { GameState } = await import('/src/engine/GameState.ts');
    const states = parties.map(({ chars }) => {
      const s = new GameState();
      s.party = Object.keys(chars);
      for (const [id, c] of Object.entries(chars)) s.chars[id] = { room: c.room, pos: null, facing: 'down', inventory: [...c.inventory] };
      s.activeChar = 'player';
      return s;
    });
    const row = (r) => ({
      id: r.id, thought: { ...r.thought }, kit: r.kit ?? null, grandpa: r.grandpa ?? null,
      who: states.map((s) => r.who(s)), helper: states.map((s) => c4.helperFor(s, r, 'wanda')), easy: states.map((s) => c4.easyLine(s, r)),
    });
    return { rows: c4.C4_ROWS.map(row), all: row(c4.C4_ALL_DONE), switchLines: c4.SWITCH_LINES, next: c4.NEXT_TOASTS, you: c4.NEXT_YOU };
  };
  /** The longest gap between two toasts of c4Toast's queue, with a margin:
   *  a waiting toast comes at the latest toastMin + 400 ms after the one
   *  before (c4.ts toastFree; one with none waiting stays up longer), its c4Hello ambient drains the queue every 200 ms,
   *  and 600 ms more for a slow frame. */
  const toastGap = () => E().toastMin + 400 + 200 + 600;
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
   *  does not act, or Peanut must come out first; the easy toast). `turn`: whether that turn is still open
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
      const peanutFirst = r.id === 'R23' && id === 'player' && e.state.chars.peanut?.room === 'underbed'; // he has to come out: his "next" toast
      return (c4.rowWho(e.state, r) !== id || peanutFirst ? 1 : 0) + (e.easyMode && r.easy && id !== 'player' ? 1 : 0);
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
      // The parties the rows are read in: Peanut in the bedroom and under the bed, the marble with
      // nobody, Kit and Peanut, Seven in the bedroom, the attic, Mouse Town and the kitchen, Kit in
      // the bedroom and the attic.
      const party = (peanutRoom, sevenRoom, marble, kitRoom = 'bedroom') => ({
        chars: Object.fromEntries([['player', kitRoom], ['peanut', peanutRoom], ['numberseven', sevenRoom]].map(([id, room]) => [id, { room, inventory: id === marble ? ['marble'] : [] }])),
      });
      const parties = [party('bedroom', 'bedroom', null), party('underbed', 'attic', 'player', 'attic'), party('underbed', 'mousetown', 'peanut'), party('kitchen', 'kitchen', null)];
      const g = await tab.inPage((x) => window.__t.hintsTable(x), parties);
      // The rows: order, texts, WHO.
      const ids = Array.from({ length: 33 }, (_, i) => `R${i + 1}`);
      tab.ok("C4_ROWS holds R1 … R33 in §4.3's order (the order is the priority)", g.rows.map((r) => r.id).join() === ids.join(), g.rows.map((r) => r.id).join());
      const bad = [];
      for (const r of [...g.rows, g.all]) {
        const sp = HINTS_SPEC[r.id];
        if (!sp) {
          bad.push(`${r.id}: not in §4.3`);
          continue;
        }
        const thought = Object.fromEntries(['K', 'P', 'S'].filter((L) => sp[L]).map((L) => [MEMBER_ID[L], sp[L]]));
        const want = {
          thought, kit: sp.kit ?? null, grandpa: sp.grandpa ?? null, who: parties.map((ps) => hintsWho(r.id, ps, 'active')),
          helper: parties.map((ps) => hintsText(sp.helper, ps)), easy: parties.map((ps) => hintsText(sp.easy, ps) ?? null),
        };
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
      const helpers = new Set(Object.values(HINTS_SPEC).flatMap((r) => hintsTexts(r.helper)));
      const seamGoal = seam.members.player.goal;
      tab.ok('c4-seam (chapter 3 done, chapter 4 not begun): "What now?" (goalLines) gives no chapter-4 row', !helpers.has(seamGoal.wanda) && seamGoal.row === null, JSON.stringify(seamGoal));
      tab.ok(
        "c4-seam: \"What now?\" names the way into chapter 4, the round window (chapter 3's own line, and its easy line)",
        seamGoal.wanda === "It's raining! Go in, Kit! The round window!" && seamGoal.kit === "The round window! Let's go in!",
        JSON.stringify(seamGoal)
      );

      // Every scene and step: the row per member, the open rows, the steps, the cuckoo, goalLines.
      const cases = [
        ...Object.entries(HINT_ROWS).filter(([, v]) => !v.none).map(([id, v]) => ({ ...v, def: id, label: id })),
        ...HINTS_STEPS.map((s) => ({ ...s, def: { id: s.id, from: s.from, flags: s.flags, put: s.put }, label: s.id })),
      ];
      const picked = new Set();
      for (const c of cases) {
        const r = await tab.inPage((def) => window.__t.hintsRows(def), c.def);
        const want = Object.fromEntries(['K', 'P', 'S'].filter((L) => c[L]).map((L) => [MEMBER_ID[L], c[L]]));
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
          const sp = HINTS_SPEC[x.id];
          return (
            x.who !== who || x.cuckoo !== HINTS_CUCKOO[raw === 'A' ? 'active' : who] || x.goal.row !== x.id ||
            x.goal.wanda !== hintsText(sp?.helper, r.party) || x.goal.kit !== (hintsText(sp?.easy, r.party) ?? null)
          );
        });
        tab.ok(
          `${c.label}: the row's WHO, the cuckoo's word for it and "What now?" (goalLines) agree with §4.3`,
          whoBad.length === 0,
          whoBad.map(([m, x]) => `${m}: ${x.id} who ${x.who} cuckoo "${x.cuckoo}" goalLines ${JSON.stringify(x.goal)}`).join(' | ')
        );
      }
      const all = [...ids, 'ALL'];
      const never = all.filter((id) => !picked.has(id));
      tab.ok('the game chooses every row R1 … R33 and "all met" in some state of HINT_ROWS or HINTS_STEPS', never.length === 0, `never chosen: ${never.join(', ')}`);
    },
  },
  ...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(hintsLiveJob),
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
      await tab.jump(h2);
      r = await hintsTalkTo(tab, 'c4kit');
      hintsCheckTalk(tab, "Kit holds the capsule, Seven talks to Kit: Kit is the row's WHO, so she says her thought (R23)", r, ['seven: Squeak!', `kit: ${HINTS_R.R23.K}`]);
      r = await hintsTalkTo(tab, 'wanda');
      hintsCheckTalk(tab, 'Kit holds the capsule, Seven talks to Wanda: the helper line of R23', r, ['seven: Squeak!', 'wanda: Good mouse!', `wanda: ${HINTS_R.R23.helper}`]);
      await hintsSwitch(tab, 'player', 'key');
      r = await hintsTalkTo(tab, 'c4peanut', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, "Kit holds the capsule, D11: Grandpa's own variant (he never names himself)", r, [`grandpa: ${HINTS_R.R23.grandpa}`, 'grandpa: Bye, Kit!']);

      // c4-plan after S8 (R10, Kit's): D11 with Grandpa's variant.
      await tab.jump('c4-plan');
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'c4peanut', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'c4-plan (S8 played), D11: Grandpa says R10 in his variant', r, [`grandpa: ${HINTS_R.R10.grandpa}`]);

      // Under the bed (R5, Kit's): Kit's eye gives her thought; Grandpa in the dark gives his variant.
      await tab.jump('c4-dark');
      r = await hintsTalkTo(tab, 'kiteye');
      hintsCheckTalk(tab, "c4-dark, Peanut talks to Kit's eye: Kit is the WHO of R5, her thought", r, [`kit: ${HINTS_R.R5.K}`]);
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'bed');
      hintsCheckTalk(tab, 'c4-dark, Kit talks to the bed while Grandpa is lost: Grandpa answers with the helper line in his voice', r, ['kit: Grandpa? Are you OK?', "grandpa: I'm fine! But it's DARK here!", `grandpa: ${HINTS_R.R5.grandpa}`]);
      await tab.jump('c4-phone');
      r = await hintsTalkTo(tab, 'kiteye');
      hintsCheckTalk(tab, "c4-phone, Peanut talks to Kit's eye: R9 in Kit's variant", r, [`kit: ${HINTS_R.R9.kit}`]);

      // Mouse Town (R14, Seven's): the floorboards; the attic: Wanda and the cuckoo.
      await tab.jump('c4-gate');
      r = await hintsTalkTo(tab, 'cracks');
      hintsCheckTalk(tab, 'c4-gate, Seven talks to the floorboards (Kit in the attic): Kit gives the helper line', r, [`kit: ${HINTS_R.R14.helper}`]);
      await hintsSwitch(tab, 'player', 'key');
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'c4-gate, Kit talks to the cuckoo (R14): one word for the WHO', r, [`cuckoo: ${HINTS_CUCKOO.numberseven}`]);
      r = await hintsTalkTo(tab, 'wanda', { picks: ['What now, Wanda?', 'Thanks, Wanda!'] });
      hintsCheckTalk(tab, 'c4-gate, Kit in the attic asks Wanda (D10): R14', r, [`wanda: ${HINTS_R.R14.helper}`]);
      await tab.jump({ id: 'hints-kit-away', from: 'c4-referee', active: 'numberseven' });
      r = await hintsTalkTo(tab, 'cracks');
      hintsCheckTalk(tab, 'Seven talks to the floorboards with nobody in the attic: no helper line', r, ['seven: Squeak? (Kit? … Nobody there.)']);

      // The cuckoo's other words: KIT, ELEPHANT, EVERYBODY; and Seven asking it.
      await tab.jump('c4-tin');
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'c4-tin, Kit talks to the cuckoo (R10)', r, [`cuckoo: ${HINTS_CUCKOO.player}`]);
      await tab.jump('c4-scrum');
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'c4-scrum, Kit talks to the cuckoo (R16)', r, [`cuckoo: ${HINTS_CUCKOO.peanut}`]);
      await tab.jump({ id: 'hints-party-attic', from: 'c4-jobs', put: { player: { room: 'attic', entry: 'hatch' } } });
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'Kit in the attic in state C4_KNOWS (R26, the active one\'s), talks to the cuckoo', r, [`cuckoo: ${HINTS_CUCKOO.active}`]);
      await tab.jump({ id: 'hints-seven-attic', from: 'c4-gate', put: { numberseven: { room: 'attic', entry: 'mousecorner' } } });
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'Seven in the attic (R14) talks to the cuckoo', r, [`cuckoo: ${HINTS_CUCKOO.numberseven}`]);

      // §2.0: Kit talks to Peanut while he carries nobody — "Peanut, what now?", and his answer. (A
      // member put somewhere by `pos` keeps an entry of that room beside it: the engine takes the pos.)
      await tab.jump({ id: 'hints-peanut-asked', from: 'c4-light', active: 'player', put: { peanut: { room: 'bedroom', entry: 'start', pos: { x: 330, y: 436 }, facing: 'down' } } });
      r = await hintsTalkTo(tab, 'c4peanut');
      hintsCheckTalk(tab, 'C4_LIGHT, Peanut beside Kit in the bedroom (R4 again, Peanut\'s): Kit asks "Peanut, what now?", Peanut thinks R4 (§2.0)', r, ['kit: Peanut, what now?', `peanut: ${HINTS_R.R4.P}`]);
      await tab.jump({ id: 'hints-peanut-asked-r5', from: 'c4-dark', active: 'player', put: { peanut: { room: 'bedroom', entry: 'start', pos: { x: 330, y: 436 }, facing: 'down' } } });
      r = await hintsTalkTo(tab, 'c4peanut');
      hintsCheckTalk(tab, 'C4_FREE, Peanut beside Kit (R5, Kit\'s own): "Peanut, what now?" — Peanut has no thought in R5, so YOU_CAN_KIT (c4.ts mateAnswer, the foundation\'s answer to Kit about her own row)', r, ['kit: Peanut, what now?', 'peanut: Toot! (YOU can do it, Kit!)']);
      // §1.6.8 (amended 2026-12-22): Wanda's kitchen spot (390, 414) is in every view, the
      // kitchen's right end too (the camera at its right stop): Kit's talk to Seven there is the
      // translation (§2.0 "Wanda in view"): Seven's thought, then Wanda's helper line.
      const sevenAsked = {
        id: 'hints-seven-asked', from: 'c4-gate', active: 'player',
        put: { player: { room: 'kitchen', entry: 'frontdoor', pos: { x: 1180, y: 425 }, facing: 'left' }, numberseven: { room: 'kitchen', entry: 'frontdoor', pos: { x: 1080, y: 430 }, facing: 'right' } },
      };
      const kitchenView = () =>
        tab.ev(() => {
          const e = window.__engine, w = e.roomScene.actors.get('wanda');
          return { scrollX: Math.round(e.roomScene.cameras.main.scrollX), wanda: w ? Math.round(w.x) : null };
        });
      await tab.jump(sevenAsked);
      r = await hintsTalkTo(tab, 'c4seven');
      let view = await kitchenView();
      hintsCheckTalk(tab, `C4_SEVEN, Kit and Seven at the kitchen's right end, Wanda in view on her spot (camera at x ${view.scrollX}, Wanda at ${view.wanda ?? 'none'}): Seven thinks R14, Wanda says the helper line (§1.6.8, §2.0)`, r, [`seven: ${HINTS_R.R14.S}`, `wanda: ${HINTS_R.R14.helper}`]);
      // §2.0's other branch, Wanda out of the picture: no state of play reaches it any more (her spot
      // is in every view of Kit's rooms), so her actor is taken out of the room by hand (AWAY, as in a
      // room she is not in; only a room entry places her again): "Seven, what now?", and his answer.
      await tab.jump({ ...sevenAsked, id: 'hints-seven-asked-alone' });
      await tab.ev(() => {
        window.__engine.roomScene.actors.get('wanda')?.setPosition(-300, 430);
      });
      r = await hintsTalkTo(tab, 'c4seven');
      view = await kitchenView();
      hintsCheckTalk(tab, `C4_SEVEN, Kit and Seven at the kitchen's right end, Wanda taken out of the room (camera at x ${view.scrollX}, Wanda at ${view.wanda ?? 'none'}): Kit asks "Seven, what now?", Seven thinks R14 (§2.0)`, r, ['kit: Seven, what now?', `seven: ${HINTS_R.R14.S}`]);

      // Big Grandpa in the kitchen (D11 on `grandpa`, from F1): R32 in his variant (the talk is the
      // click of the turn c4PresentCall: F2a follows it); after the end his own line (§5.5).
      await tab.jump('c4-present');
      r = await hintsTalkTo(tab, 'grandpa', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'c4-present, Kit asks big Grandpa "What now, Grandpa?" (D11): R32 in his variant', r, [`grandpa: ${HINTS_R.R32.grandpa}`, 'grandpa: Bye, Kit!']);
      await tab.jump('c4-end');
      r = await hintsTalkTo(tab, 'grandpa', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'c4-end, D11 after the end: "Now? Tea! And no more water." (§5.5), then to bed', r, ['grandpa: Now? Tea! And no more water.', `grandpa: ${HINTS_R.ALL.helper}`, 'grandpa: Bye, Kit!']);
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
      await tab.jump('c4-handover');
      let r = await hintsTalkTo(tab, 'wanda', { toasts: 1 });
      hintsCheckTalk(tab, 'easy: Seven talks to Wanda: the helper line, then the easy line as a toast', r, ['seven: Squeak!', 'wanda: Good mouse!', `wanda: ${HINTS_R.R22.helper}`], [HINTS_R.R22.easy]);
      r = await hintsTalkTo(tab, 'c4kit', { toasts: 1 });
      hintsCheckTalk(tab, "easy: Seven talks to Kit: Kit's helper line, then the easy toast", r, ['seven: Squeak!', `kit: ${HINTS_R.R22.kit}`], [HINTS_R.R22.easy]);
      await hintsSwitch(tab, 'player', 'portrait');
      r = await hintsTalkTo(tab, 'wanda', { picks: ['What now, Wanda?', 'Thanks, Wanda!'] });
      hintsCheckTalk(tab, 'easy: "What now, Wanda?": the helper line, then Kit says the easy line', r, [`wanda: ${HINTS_R.R22.helper}`, `kit: ${HINTS_R.R22.easy}`]);
      r = await hintsTalkTo(tab, 'c4peanut', { picks: ['What now, Grandpa?', 'Bye, Grandpa!'] });
      hintsCheckTalk(tab, 'easy: "What now, Grandpa?": the helper line, then Kit says the easy line', r, [`grandpa: ${HINTS_R.R22.helper}`, `kit: ${HINTS_R.R22.easy}`]);
      await tab.jump('c4-dark');
      r = await hintsTalkTo(tab, 'kiteye', { toasts: 1 });
      hintsCheckTalk(tab, "easy: Peanut talks to Kit's eye: Kit's thought (R5), then the easy toast", r, [`kit: ${HINTS_R.R5.K}`], [HINTS_R.R5.easy]);
      // The other two people who give a helper line: Grandpa in the dark, Kit through the floorboards.
      await hintsSwitch(tab, 'player', 'key');
      r = await hintsTalkTo(tab, 'bed');
      hintsCheckTalk(tab, 'easy: Kit talks to the bed (Grandpa lost): his helper line, then Kit says the easy line (§1.6.9 "Easy mode")', r, [`grandpa: ${HINTS_R.R5.grandpa}`, `kit: ${HINTS_R.R5.easy}`]);
      await tab.jump('c4-gate');
      r = await hintsTalkTo(tab, 'cracks', { toasts: 1 });
      hintsCheckTalk(tab, "easy: Seven talks to the floorboards: Kit's helper line, then the easy toast (§1.6.9 \"Easy mode\")", r, [`kit: ${HINTS_R.R14.helper}`], [HINTS_R14_EASY.mousetown]);
      // The cuckoo says its one word and nothing more, in easy mode too (§4.3).
      await hintsSwitch(tab, 'player', 'key');
      r = await hintsTalkTo(tab, 'cuckoo');
      hintsCheckTalk(tab, 'easy: Kit talks to the cuckoo (R14): only its one word, no easy line', r, [`cuckoo: ${HINTS_CUCKOO.numberseven}`]);
      // Left open by §1.6.9 (its table has no row for them; "Easy mode" says "after the helper line
      // (or the thought)"): the easy line after Wanda's translation and after "Peanut, what now?".
      await tab.jump({ id: 'hints-easy-kit-asks', from: 'c4-handover', active: 'player' });
      r = await hintsTalkTo(tab, 'c4seven');
      hintsWarnTalk(tab, 'easy, c4-handover: Kit talks to Seven, Wanda in view (the translation, the cheese gags seen) — an easy line after Wanda\'s helper line? (§1.6.9 leaves it open: for the spec owner)', r, [`seven: ${HINTS_R.R22.S}`, `wanda: ${HINTS_R.R22.helper}`, `kit: ${HINTS_R.R22.easy}`]);
      await tab.jump({ id: 'hints-easy-peanut-asked', from: 'c4-light', active: 'player', put: { peanut: { room: 'bedroom', entry: 'start', pos: { x: 330, y: 436 }, facing: 'down' } } });
      r = await hintsTalkTo(tab, 'c4peanut');
      hintsWarnTalk(tab, 'easy, C4_LIGHT: "Peanut, what now?" — an easy line after Peanut\'s thought? (§2.0 / §1.6.9 leave it open: for the spec owner)', r, ['kit: Peanut, what now?', `peanut: ${HINTS_R.R4.P}`, `kit: ${HINTS_R.R4.easy}`]);
      // Easy mode off again (the options switch): no easy line anywhere.
      await tab.inPage(() => window.__t.hintsEasy(false));
      tab.ok('easy mode is off again (the options switch)', await tab.ev(() => window.__engine.easyMode === false));
      hintsCheckPair(tab, await pair('c4-light', 'player'), { easy: false });
      await tab.jump({ id: 'hints-normal-kit', from: 'c4-handover', active: 'player' });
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
      await tab.jump('c4-lost');
      let r = await wrong('underbed', 'use');
      hintsCheckTalk(tab, 'easy, c4-lost (R3, step 2): Kit uses the gap under the bed with bare hands — the wrong try, then her easy line', r, ["kit: My arm is too short. And I'm too big.", `kit: ${HINTS_R.R3.easy}`]);
      // Kit, step 6 (R10): the mouse corner (§4.2 step 6).
      await tab.jump('c4-tin');
      r = await wrong('mousetown', 'use');
      hintsCheckTalk(tab, 'easy, c4-tin (R10, step 6): Kit at the mouse corner — the wrong try, then her easy line', r, ["kit: I'm too big for Mouse Town.", `kit: ${HINTS_R10_EASY.attic}`]);
      // Peanut, step 4 (R6): the red slipper (§4.2 step 4: Grandpa's colour word).
      await tab.jump('c4-light');
      r = await wrong('slipper', 'use', { toasts: 1 });
      hintsCheckTalk(tab, "easy, c4-light (R6, step 4): Peanut tries the red slipper — Grandpa's colour word, then the easy toast", r, ["grandpa: That's RED, Peanut! Red like a tomato!"], [HINTS_R.R6.easy]);
      // Seven, step 9 (R16): the scrum (§4.2 step 9).
      await tab.jump('c4-scrum');
      r = await wrong('scrum', 'talkto', { toasts: 1 });
      hintsCheckTalk(tab, 'easy, c4-scrum (R16, step 9): Seven talks to the scrum — the wrong try, then the easy toast', r, ['seven: Squeak?! (STOP! … Nobody hears me.)'], [HINTS_R.R16.easy]);
      // Kit, step 15 (R27): Seven's job (§4.2 step 15).
      await tab.jump({ id: 'hints-jobs-given', from: 'c4-jobs', flags: [{ c4Jobs: true }] });
      r = await wrong('partybox', 'pickup');
      hintsCheckTalk(tab, "easy, the jobs given (R27, step 15): Kit picks up the party box — whose job it is, then her easy line", r, ["kit: Napkins are Seven's job. Grandma's rules!", `kit: ${HINTS_R.R27.easy}`]);
      // The wrong try the game does end with the easy line (kitchen.ts): Kit talks to Grandma before S29 (step 14, R24).
      await tab.jump({ id: 'hints-kit-grandma', from: 'c4-handover', active: 'player', put: { player: { room: 'kitchen', entry: 'stairs' }, peanut: { items: ['xxl'] }, numberseven: { items: [] } } });
      r = await wrong('grandma', 'talkto');
      hintsCheckTalk(tab, 'easy, the capsule with Grandpa (R24, step 14): Kit talks to Grandma — the wrong try, then her easy line', r, ['kit: Grandma! … GRANDMA!', "kit: She can't hear me. Headphones.", `kit: ${HINTS_R.R24.easy}`]);
      // Outside the row's step: the mouse corner (step 6) while the row is R24 — no easy line.
      await tab.jump({ id: 'hints-kit-attic-late', from: 'c4-handover', active: 'player', put: { player: { room: 'attic', entry: 'hatch' }, peanut: { items: ['xxl'] }, numberseven: { items: [] } } });
      r = await wrong('mousetown', 'use');
      hintsCheckTalk(tab, 'easy, R24 (step 14): Kit at the mouse corner, a wrong try of step 6 — no easy line', r, ["kit: I'm too big for Mouse Town."]);
      // An easy toast goes with its step: Peanut's "click on the dark gap" is off the screen once he is under the bed.
      await tab.jump({ id: 'hints-easy-toast-done', from: 'c4-light', active: 'peanut', put: { peanut: { room: 'bedroom', entry: 'start', pos: { x: 200, y: 425 }, facing: 'left' } } });
      r = await tab.inPage(async (text) => {
        const T = window.__t, e = window.__engine, ui = e.uiScene;
        const m = T.mark();
        await T.hintsClick({ watch: [text] });
        const toast = T.toasts(m.toasts).find((x) => x.text === text);
        if (!toast) return { err: 'the easy toast never came' };
        await T.act('use', null, 'underbed', { wait: false });
        await T.must(() => e.roomScene.roomDef?.id === 'underbed' && !T.fading(), 'Peanut never came under the bed', { ms: 60000, skip: true });
        const shown = () => ui.toastText.alpha > 0 && ui.toastText.text.startsWith(text);
        const out = { at: T.now() - toast.t, shown: shown(), full: e.toastTime(text, e.glossOf(text)) };
        await T.until(() => !shown(), { ms: 1500 });
        return { ...out, left: shown(), gone: T.now() - toast.t };
      }, HINTS_R.R4.easy);
      const sec = (ms) => `${(ms / 1000).toFixed(1)} s`;
      tab.ok(
        "easy, C4_LIGHT: Peanut's easy toast (R4) fades as soon as he is under the bed, before its own time is over",
        !r.err && r.shown && !r.left && r.at < r.full,
        r.err ?? `under the bed ${sec(r.at)} after it came up (its own time: ${sec(r.full)}), gone at ${sec(r.gone)}`
      );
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
//   party-fastswitch     item 15: several clicks on the pictures (and F5,
//                        a key, F9) 100–300 ms apart, a key while the first
//                        room or a jump still loads: nobody ends up in
//                        another room or on another spot; and switches while
//                        the active member walks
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
//   party-holefree-bedroom item 14: after S17, S18 and S21 at the
//                        bedroom's mouse hole the hole is Seven's again
//   party-items          item 10: c4Items mends what is with nobody; the
//                        capsule never reaches the leaf with Seven
//   party-stepaside      §9.9: Kit tries the others' jobs (the party box,
//                        the chair, the gap, the mouse hole); after the
//                        switch she walks out of the way, and the right
//                        member's click in the middle of the hotspot works;
//                        also after a reload in between (the AUTO save)
//   party-holefree-underbed
//                        §4.5 with two members under the bed: after a wrong
//                        try and after S17, S18 and S21 neither stands on what
//                        the other clicks next, nor comes in on top of him
//   party-finale-picture the finale is seen: from c4-jobs through the real
//                        UI (Kit's job first, then last, then Kit or Peanut
//                        left at the table), who stands where at the lines
//                        that carry the picture (F3: everybody looks at
//                        Grandma's can); before it Peanut tries the party
//                        box, and its middle is still Seven's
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
const PARTY_STAGED = /With a capsule\? I need my paws|Nice view!|is watering MY watering can|Not yet! Grandma's party first|Am I big\?|Cold! On my head|On my head\. Not on the capsule|The drop!|A new drop is coming|Wipe your feet|Wheee|The plant! In the KITCHEN|ONE drop on the leaf|her BIG watering can|POP/;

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
    /** Wanda in the kitchen: her live place against wandaSpot4 (§1.6.8: (390, 414), always). */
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
      if (!on('c4Started') || on('c5Started')) return { problems: [], inv: null };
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
    /** Item 15, clicks faster than the fade: jump to `def` (its party on
     *  its spots), then do `steps` one after the other, `gap` ms apart ('F5'
     *  and '1'… are keys, a member's id a click on their picture; F5 gets
     *  500 ms), and wait until all is over. `auto`: the members' rooms in
     *  the automatic save written since (null: none was). */
    async fastRun({ def, steps, gap }) {
      const T = window.__t, e = E(), real = (ms) => new Promise((r) => setTimeout(r, ms));
      await P.jump(def, { quiet: 700 });
      const at = Object.fromEntries(T.strip().members.map((m) => [m.id, m.center]));
      const autoSave = () => e.listSaves().at(-1);
      const before = P.snap(), auto0 = autoSave()?.when ?? null, m = T.mark();
      for (const s of steps) {
        if (at[s]) T.tap(at[s].x, at[s].y);
        else T.key(s);
        await real(s === 'F5' ? 500 : gap);
      }
      await T.wait(500);
      await T.must(() => T.settled() && !T.fading(), `${steps.join(', ')} ${gap} ms apart: it never came to rest`, { ms: 60000, skip: true });
      await P.calm(700);
      const auto = autoSave(), data = auto && auto.when !== auto0 ? e.readSlot(e.listSaves().length - 1)?.data : null;
      return {
        before, after: P.snap(), live: P.live(), shown: e.roomScene.roomDef.id, busy: e.busy, toasts: T.since(m).toasts.map((x) => x.text),
        auto: data ? Object.fromEntries(Object.entries(data.chars ?? {}).map(([id, c]) => [id, c.room])) : null,
      };
    },
    /** Item 15, a switch while the active member walks: jump to `def`,
     *  start a walk (`to`: the floor there; `use`: Use that hotspot; `scene`:
     *  a scene's walk there), and 400 ms of game time later switch to `id`
     *  `by` a click on their picture ('portrait'), their number key ('key')
     *  or a click on them ('room'), or click the walker's own picture
     *  ('own'). `at`: where the walker was then, `on`: who was active two
     *  frames after it, `acts`: the actions the click counted as. */
    async walkRun({ def, to, use, scene, id, by }) {
      const T = window.__t, e = E(), rs = e.roomScene;
      await P.jump(def, { quiet: 1500 });
      const from = e.state.activeChar, a = rs.actors.get(from), strip = T.strip().members;
      const p0 = { x: r1(a.x), y: r1(a.y) }, before = P.snap(), m = T.mark();
      if (use) {
        await T.verb('use');
        await T.hotspot(use);
      } else if (scene) void e.runScript((ctx) => ctx.walkTo(from, scene.x, scene.y), '');
      else await T.floor(to.x, to.y);
      await T.wait(400);
      const walking = e.busy && e.interruptible === !scene && Math.hypot(a.x - p0.x, a.y - p0.y) > 8;
      const at = { x: r1(a.x), y: r1(a.y) }, acts0 = e.playerActs;
      if (by === 'key') T.key(String(e.state.party.indexOf(id) + 1));
      else if (by === 'room') {
        const s = T.mateSpot(id);
        T.tap(s.sx, s.sy);
      } else {
        const p = strip.find((x) => x.id === (by === 'own' ? from : id)).center;
        T.tap(p.x, p.y);
      }
      await raf();
      await raf();
      const on = e.state.activeChar, busy = e.busy, acts = e.playerActs - acts0, sel = `${e.selectedVerb ?? ''}|${e.pendingItem ?? ''}`;
      await T.must(() => T.settled() && !T.fading(), 'a switch in a walk: it never came to rest', { ms: 60000, skip: true });
      await P.calm(700);
      const same = e.roomScene.actors.get(from);
      return { from, p0, at, walking, on, busy, acts, sel, before, after: P.snap(), end: same ? { x: r1(same.x), y: r1(same.y) } : null, shown: e.roomScene.roomDef.id, lines: T.since(m).lines.map((l) => `${l.who}: ${l.text}`) };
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
      out.flags = { jobs: !!s().getFlag('c4Jobs'), done: !!s().getFlag('chapter4Done'), c5: !!s().getFlag('c5Started'), party: s().party.join(), table: !!s().getFlag('c4Table'), chair: !!s().getFlag('c4Chair'), napkins: !!s().getFlag('c4Napkins') };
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
    const k = `${where}, ${res.label}: ${MEMBER_NAME[b.m]} left at ${b.at} in the ${res.room} covers ${b.id} (centre ${partyAt(b.c)}) — needed by ${Array.isArray(b.for) ? b.for.map((x) => MEMBER_NAME[x]).join('/') : b.for}`;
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
    const list = Object.entries(spots[room] ?? {}).map(([id, ps]) => `${MEMBER_NAME[id]} ${ps.map((p) => `${partyAt(p)} (${p.park ? 'park' : 'dev'}: ${p.src})`).join('; ')}`);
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
      const k = `${MEMBER_NAME[b.m]} at ${partyAt(b.p)} covers ${b.id}${b.at ? ` (${b.at})` : ''} (centre ${partyAt(b.c)})`;
      const v = g.bad.get(k) ?? { facings: new Set(), scenes: new Set(), for: Array.isArray(b.for) ? b.for.map((x) => MEMBER_NAME[x]).join('/') : b.for };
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
    for (const [id, ps] of Object.entries(spots.kitchen ?? {})) for (const q of ps) ks.push({ who: `${MEMBER_NAME[id]} (${q.src})`, x: q.x });
    for (const w of wanda) ks.push({ who: `Wanda (${w.scene})`, x: w.at.x });
    const out = ks.filter((q) => q.x < 340 || q.x > 940);
    tab.ok(
      `§9.10.14 every kitchen spot inside x 340–940 (${ks.length} spots: the members' parking spots and dev places, where Wanda stands in ${wanda.length} states)`,
      out.length === 0 && wanda.length >= 3 && ks.length >= 6,
      out.map((q) => `${q.who} at x ${q.x}`).join(', ')
    );
    const wOff = wanda.filter((w) => w.off);
    tab.ok(
      `§1.6.8 Wanda in the kitchen stands on her spot (wandaSpot4, (390, 414)) in all ${wanda.length} states she is there (read from her actor, ±2 px)`,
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
/** Where Kit, left there, hides a hotspot another member needs (§4.5: the
 *  gap, the mouse hole, the ladder, the door; the party box, the pipe, the
 *  shiny spot, Grandma, Grandpa's chair), by her x, and her parking spot: from
 *  there she steps aside on a switch, also into another room (stored then). */
const PARTY_IN_THE_WAY = {
  bedroom: { park: { x: 600, y: 440 }, x: [[60, 365], [780, 960]] },
  kitchen: { park: { x: 525, y: 425 }, x: [[560, 770], [810, 1050]] },
};
/** Where the member left at `at` in `room` is stored after the switch. */
const partyLeft = (id, room, at) => {
  const w = id === 'player' ? PARTY_IN_THE_WAY[room] : null;
  return w?.x.some(([a, b]) => at.x >= a && at.x <= b) ? { ...w.park, facing: w.park.x > at.x ? 'left' : 'right', aside: true } : at;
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
  let n = 0, walked = 0, entered = 0, aside = 0;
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
        const left = partyLeft(r.from, r.fromRoom, r.liveA);
        if (left.aside) aside++;
        if (!near(A.pos, left) || A.facing !== left.facing) probs.push(`${MEMBER_NAME[r.from]} stored ${partyAt(A.pos)} ${A.facing}, stood ${partyAt(r.liveA)} ${r.liveA.facing}${left.aside ? ` (in the way there: ${partyAt(left)} ${left.facing} expected)` : ''}`);
        const B0 = r.before.chars[to];
        if (!r.liveB || !near(r.liveB, B0.pos) || r.liveB.facing !== B0.facing) probs.push(`${MEMBER_NAME[to]} stands ${partyAt(r.liveB)} ${r.liveB?.facing}, was stored ${partyAt(B0.pos)} ${B0.facing}`);
        if (!partySame(r.after.chars[to], B0)) probs.push(`${MEMBER_NAME[to]}'s record changed: ${JSON.stringify(r.after.chars[to])}`);
        if (!partySame(r.after.chars[third], r.before.chars[third], 0.5)) probs.push(`${MEMBER_NAME[third]}'s record changed: ${JSON.stringify(r.before.chars[third])} → ${JSON.stringify(r.after.chars[third])}`);
        if (r.after.party.join() !== r.before.party.join()) probs.push(`the party ${r.after.party}`);
        for (const id of r.after.party) if (r.after.chars[id].room !== r.before.chars[id].room || r.after.chars[id].inv.join() !== r.before.chars[id].inv.join()) probs.push(`${MEMBER_NAME[id]}'s room or things changed`);
        if (ex.length !== 1 || ex[0].room !== r.fromRoom) probs.push(`onExit: ${ex.map((x) => x.room).join(', ') || 'none'} (the ${r.fromRoom}'s expected)`);
        for (const x of ex) if (!same(x.before, x.after)) probs.push(`the ${x.room}'s onExit changed the party: ${JSON.stringify(x.before.chars)} → ${JSON.stringify(x.after.chars)}`);
        if (r.rec.forbidden.length) probs.push(`chapter-1–3 helpers ran: ${r.rec.forbidden.join(', ')} (${r.rec.forbiddenAt.join(' ; ')})`);
        if (!r.rec.c4Enter || !r.rec.hooks.some((h) => h.room === r.toRoom)) probs.push(`c4Enter of the ${r.toRoom} never ran (the spy saw ${r.rec.c4Enter ? 'c4Enter but not its room hook' : 'no c4Enter'})`);
        else entered++;
        if (r.arrival !== null || r.rec.hooks.some((h) => h.arr !== null) || partyStale(r.rec.hooks).length) probs.push(`an arrival: ${JSON.stringify(r.arrival)} ${JSON.stringify(r.rec.hooks)}`);
        if (r.changed.length) probs.push(`flags changed: ${r.changed.join(', ')}`);
        seen[by].add(`${r.fromRoom}>${r.toRoom}`);
        if (probs.length) bad.push(`${tri.id} ${by} ${MEMBER_NAME[r.from]} (${r.fromRoom}) → ${MEMBER_NAME[to]} (${r.toRoom}): ${probs.join('; ')}`);
      }
    }
  }
  for (const b of bad) console.log(`    [${tab.name}] ${b}`);
  tab.ok(
    `§9.10.15 ${n} switches across rooms: the member left stored where it stood (±2 px, its facing; Kit in another member's way: on her parking spot), the member switched to stands where it was stored, the third unchanged, one onExit (the old room's) that changed no member, c4Enter ran and no chapter-1–3 helper (§9.7), no arrival, no flag changed`,
    bad.length === 0 && n === ids.length * 12 && entered === n,
    `${bad.length} wrong; ${walked} of ${n} after a walk; Kit stepped aside ${aside} times`
  );
  tab.ok(`§9.10.15 the walk before each switch moved the member (so a stale stored place would show): at least ${ids.length * 9} of ${n}`, walked >= ids.length * 9, `${walked}`);
  const want = new Set(PARTY_TRIANGLES.filter((t) => ids.includes(t.id)).flatMap(partyPairs));
  for (const by of ['portrait', 'key']) {
    const lack = [...want].filter((x) => !seen[by].has(x));
    tab.ok(`§9.10.15 by ${by}: every direction of ${ids.join(', ')} switched (${want.size})`, lack.length === 0, lack.join(', '));
  }
}

/** Clicks faster than the fade, and switches while the active member walks. */
async function partyFastSwitch(tab) {
  const rooms = (p) => Object.entries(p.chars).map(([id, c]) => `${MEMBER_NAME[id]} ${c.room} ${partyAt(c.pos)}`).join(', ');
  /** Every member where they were (room, spot, facing, things), the shown room the active one's, nobody else drawn into it. */
  const moved = (r) => {
    const probs = [];
    for (const id of r.before.party) if (!partySame(r.after.chars[id], r.before.chars[id])) probs.push(`${MEMBER_NAME[id]} was ${r.before.chars[id].room} ${partyAt(r.before.chars[id].pos)}, is ${r.after.chars[id].room} ${partyAt(r.after.chars[id].pos)}`);
    if (r.after.party.join() !== r.before.party.join()) probs.push(`the party ${r.after.party}`);
    if (r.shown !== r.after.room) probs.push(`the ${r.shown} is shown, ${MEMBER_NAME[r.after.active]} is in the ${r.after.room}`);
    for (const [id, p] of Object.entries(r.live ?? {})) if (!near(p, r.before.chars[id].pos)) probs.push(`${MEMBER_NAME[id]} stands ${partyAt(p)}`);
    if (r.busy) probs.push('input is still held');
    if (r.auto === null) probs.push('no automatic save was written');
    for (const [id, room] of Object.entries(r.auto ?? {})) if (room !== r.before.chars[id]?.room) probs.push(`the automatic save has ${MEMBER_NAME[id]} in the ${room}`);
    return probs;
  };
  // Key 1 in every frame while the first room still loads (c4-dark: Peanut under the bed, Kit in the bedroom).
  const boot = await tab.start('c4-dark', async () => {
    const T = window.__t, e = () => window.__engine, raf = () => new Promise((r) => requestAnimationFrame(() => r()));
    let keys = 0;
    while (!e()?.roomScene?.roomDef) {
      if (e()?.uiScene?.partyBar) {
        T.key('1');
        keys++;
      }
      await raf();
    }
    await T.started();
    await T.quiet(1500, { skip: true });
    return { keys, active: e().state.activeChar, shown: e().roomScene.roomDef.id, ...T.partyState() };
  });
  tab.ok(
    '§9.10.15 key 1 while the first room still loads (c4-dark) does nothing: Peanut active under the bed, Kit in the bedroom',
    boot.keys > 0 && boot.active === 'peanut' && boot.shown === 'underbed' && boot.chars.peanut.room === 'underbed' && boot.chars.player.room === 'bedroom',
    `${boot.keys} keys; ${MEMBER_NAME[boot.active]} in the ${boot.shown}; ${rooms(boot)}`
  );
  await partyIn(tab, () => window.__t.party.install());

  const KIT = 'player', PEA = 'peanut', SEV = 'numberseven';
  const SCRUM_P = { id: 'c4-scrum as Peanut', from: 'c4-scrum', active: PEA };
  const RUNS = [
    { def: 'c4-dark', steps: [KIT, PEA, KIT] },
    { def: 'c4-scrum', steps: [KIT, PEA, SEV] },
    { def: SCRUM_P, steps: ['F5', '1', 'F9'] },
  ];
  const bad = [];
  let n = 0;
  for (const run of RUNS) {
    for (const gap of [100, 150, 200, 300]) {
      const r = await partyIn(tab, (a) => window.__t.party.fastRun(a), { ...run, gap });
      n++;
      const probs = moved(r), what = `${run.def.id ?? run.def}: ${run.steps.map((s) => MEMBER_NAME[s] ?? s).join(', ')} ${gap} ms apart`;
      if (probs.length) bad.push(`${what}: ${probs.join('; ')}`);
      else console.log(`    [${tab.name}] ok: ${what} → ${MEMBER_NAME[r.after.active]} active${r.toasts.length ? ` (${r.toasts.join(' | ')})` : ''}`);
    }
  }
  for (const b of bad) console.log(`    [${tab.name}] ${b}`);
  tab.ok(`§9.10.15 ${n} runs of clicks on the pictures (and F5, 1, F9) 100–300 ms apart: every member in their room, on their spot, with their things, the active one's room shown, the automatic save the same`, bad.length === 0, `${bad.length} wrong`);
  // A key in the fade of a developer jump.
  const jump = await partyIn(tab, async () => {
    const T = window.__t, P = T.party, e = window.__engine;
    await P.jump('c4-scrum', { quiet: 700 });
    const before = P.snap();
    await P.jump('c4-dark', { quiet: 700 });
    const done = e.devJump(e.devScenes.find((s) => s.id === 'c4-scrum'));
    await new Promise((r) => setTimeout(r, 120));
    T.key('1');
    await done;
    await P.calm(1000);
    return { before, after: P.snap(), live: P.live(), shown: e.roomScene.roomDef.id, busy: e.busy };
  });
  tab.ok("§9.10.15 key 1 in a developer jump's fade: the party as the scene (c4-scrum) names it", moved(jump).length === 0 && jump.after.active === SEV, moved(jump).join('; ') || rooms(jump.after));

  // Walks: all three in the kitchen (c4-end), and across rooms (c4-scrum as Peanut).
  const W = { x: 250, y: 425 };
  const SWITCH = [
    { label: 'a picture', def: 'c4-end', to: W, id: PEA, by: 'portrait' },
    { label: 'a number key', def: 'c4-end', to: W, id: SEV, by: 'key' },
    { label: 'a click on the member', def: 'c4-end', to: W, id: PEA, by: 'room' },
    { label: 'a picture, on the way to use the stairs', def: 'c4-end', use: 'stairs', id: PEA, by: 'portrait' },
    { label: 'a picture, into another room', def: SCRUM_P, to: { x: 600, y: 440 }, id: KIT, by: 'portrait' },
  ];
  for (const w of SWITCH) {
    const { label, ...arg } = w;
    const r = await partyIn(tab, (a) => window.__t.party.walkRun(a), arg);
    const stopped = r.after.chars[r.from], probs = [];
    if (!r.walking) probs.push('nobody was walking');
    if (r.on !== w.id || r.after.active !== w.id) probs.push(`${MEMBER_NAME[r.on]} active at once, ${MEMBER_NAME[r.after.active]} in the end`);
    if (r.acts !== 1) probs.push(`counted as ${r.acts} actions`);
    if (stopped.room !== r.before.chars[r.from].room || !near(stopped.pos, r.at, 12)) probs.push(`${MEMBER_NAME[r.from]} was at ${partyAt(r.at)}, is in the ${stopped.room} at ${partyAt(stopped.pos)}`);
    if (r.sel !== '|') probs.push(`still selected: ${r.sel}`);
    if (w.def === 'c4-end' && (r.busy || r.lines.length)) probs.push(`${r.busy ? 'input held; ' : ''}${r.lines.join(' | ')}`);
    tab.ok(`§9.10.15 a switch while the active member walks, by ${label}: at once, one action; the walk (and what it was for) ends where the walker is`, probs.length === 0, probs.join('; ') || `${MEMBER_NAME[r.from]} stopped at ${partyAt(stopped.pos)}`);
  }
  const own = await partyIn(tab, (a) => window.__t.party.walkRun(a), { def: 'c4-end', to: W, by: 'own' });
  tab.ok(
    "§9.10.15 a click on the walker's own picture: the walk ends there and the hint comes",
    own.walking && own.acts === 1 && own.after.active === KIT && near(own.end, own.at, 12) && own.lines.length > 0,
    `at ${partyAt(own.at)}, stopped at ${partyAt(own.end)}, ${own.acts} actions; ${own.lines.join(' | ')}`
  );
  for (const by of ['portrait', 'key']) {
    const r = await partyIn(tab, (a) => window.__t.party.walkRun(a), { def: 'c4-end', scene: W, id: PEA, by });
    tab.ok(`§9.10.15 a walk in a scene goes on: no switch by ${by === 'key' ? 'a number key' : 'a picture'}`, r.walking && r.on === KIT && r.after.active === KIT && r.acts === 0 && near(r.end, W, 4), `${MEMBER_NAME[r.after.active]} active, Kit at ${partyAt(r.end)}`);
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
    if (!tr) probs.push(`${MEMBER_NAME[id]} never seen in the kitchen`);
    else if (!near({ x: tr.x, y: tr.y }, want) || tr.maxD > 2 || tr.minY < want.y - 2) probs.push(`${MEMBER_NAME[id]} came up at ${tr.x0},${tr.y0}, moved ${tr.maxD} px (highest y ${tr.minY}), ends at ${tr.x},${tr.y} (expected to stay at ${partyAt(want)})`);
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
  tab.ok('the points of item 16: LEAF_FOOT (645, 440), the lift entry (665, 380), beside the party box, the stairs entry (130, 410), UNDER (690, 372)', near(at.leafFoot, { x: 645, y: 440 }, 0) && near(at.lift, { x: 665, y: 380 }, 0) && near(at.stairs, { x: 130, y: 410 }, 0) && near(at.under, { x: 690, y: 372 }, 0), JSON.stringify(at));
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
    else console.log(`    [${tab.name}] ok: ${run.label} (${r.tracks.map((t) => `${MEMBER_NAME[t.id]} ${t.x},${t.y}`).join(', ')}; ${r.lines.length} lines; watched ${r.watched} ms)`);
  }
  // The real arrivals (PARTY-1): c4-handover's state (Grandma under the leaf,
  // no turn of the kitchen open), the mover active.
  const REAL = [
    {
      label: 'Seven down the Green Lift (c4-handover; Kit holds the capsule)',
      def: { id: 'arrival: the Green Lift', from: 'c4-handover', active: 'numberseven', put: { numberseven: { room: 'mousetown', pos: { x: 940, y: 410 }, items: [] }, player: { items: ['phone', 'peanuts', 'xxl'] } } },
      mover: 'numberseven', exit: 'lift', via: 'lift', line: /^Oh! The plant is watering MY watering can! How sweet!$/, high: 200,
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
    if (r.room !== 'kitchen' || r.active !== ra.mover) probs.push(`${MEMBER_NAME[r.active]} active in the ${r.room}`);
    const own = r.hooks.filter((h) => h.room === 'kitchen');
    if (!own.some((h) => h.arr && h.arr.char === ra.mover && h.arr.via === ra.via)) probs.push(`the kitchen's hook got no arrival { ${ra.mover}, ${ra.via} }: ${JSON.stringify(r.hooks)}`);
    const st = partyStale(r.hooks);
    if (st.length) probs.push(`peekArrival() not null after the arrival's own c4Enter: ${JSON.stringify(st)}`);
    if (r.arrival !== null) probs.push(`arrival left after the staging: ${JSON.stringify(r.arrival)}`);
    const tr = r.tracks.filter((t) => t.id === ra.mover).pop();
    if (!r.lines.some((l) => ra.line.test(l.replace(/^[^:]*: /, '')))) probs.push(`the staging never said ${ra.line}: ${r.lines.join(' | ')}`);
    if (!tr || tr.maxD < 20 || (ra.high && tr.minY > ra.high)) probs.push(`${MEMBER_NAME[ra.mover]} was not staged: ${JSON.stringify(tr)}`);
    if (probs.length) {
      bad.push(`${ra.label}: ${probs.join('; ')}`);
      continue;
    }
    real++;
    console.log(`    [${tab.name}] ok: ${ra.label}: staged once (${MEMBER_NAME[ra.mover]} from ${tr.x0},${tr.y0}, highest y ${tr.minY}, ends ${tr.x},${tr.y}; ${r.lines.length} lines), arrival null after its c4Enter`);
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
        console.log(`    [${tab.name}] ok: ${f.label} (${q.tracks.map((t) => `${MEMBER_NAME[t.id]} ${t.x},${t.y}`).join(', ')}; ${q.lines.length} lines; watched ${q.watched} ms)`);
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
    if (!y || x.room !== y.room || x.inv.join() !== y.inv.join()) p.push(`${MEMBER_NAME[id]}: ${x.room} [${x.inv}] → ${y?.room} [${y?.inv}]`);
    else if (id !== a.active && (!near(x.pos, y.pos) || x.facing !== y.facing)) p.push(`${MEMBER_NAME[id]} stored ${partyAt(x.pos)} ${x.facing} → ${partyAt(y.pos)} ${y.facing}`);
  }
  for (const [id, l] of Object.entries(r.live0)) {
    const m = r.live1[id];
    if (!m || !near(l, m) || l.facing !== m.facing) p.push(`${MEMBER_NAME[id]} stood ${partyAt(l)} ${l.facing} → ${m ? `${partyAt(m)} ${m.facing}` : 'not there'}`);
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
    else console.log(`    [${tab.name}] ok: ${sc.id} (${r.snap1.party.map((id) => `${MEMBER_NAME[id]} ${r.snap1.chars[id].room}`).join(', ')}; open turns ${r.open1.join(', ') || 'none'})`);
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
  let runs = 0, walks = 0, noWalk = 0, left = 0, refused = 0, toC5 = 0, handed = 0;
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
      const who = `${sc.id} ${MEMBER_NAME[member]}`;
      partyLiveAdd(tab, r.liveLook, who);
      partyLiveAdd(tab, r.liveExit, who);
      if (!r.inRoom) p.push(`did not switch in (active ${r.after?.active}, the ${r.room})`);
      if (r.fail) p.push(`a dead end: row ${r.row} (${MEMBER_NAME[r.who] ?? r.who}): ${r.fail}`);
      let how = r.why;
      if (r.target) {
        const q = r.reach ?? {};
        if (r.cantReach) p.push(`can't reach ${r.target} (${r.why}): ${r.lookLines.join(' | ')}`);
        else if (q.left) p.push(`Look at ${r.target} took ${MEMBER_NAME[member]} out of the ${r.room} (to the ${q.left})`);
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
        if (r.after.room !== 'kitchen' || !r.after.lines.some((l) => /^(Not now|Toot! \(Not now|Squeak! \(Not now)/.test(l))) p.push(`the kitchen's ${r.exit} after ${job} let ${MEMBER_NAME[member]} go (to the ${r.after.room}): ${r.after.lines.join(' | ')}`);
        else refused++;
      } else if (r.room2 === 'kitchen' && r.exit === 'stairs' && r.flags.done) {
        // After the end of chapter 4 the kitchen's stairs start chapter 5: Tuesday morning, Kit alone in the kitchen.
        if (r.flags.c5 && r.flags.party === 'player' && r.after.active === 'player' && r.after.room === (member === 'player' ? 'kitchen' : null) && r.after.shown === 'kitchen') toC5++;
        else p.push(`the stairs after the end did not start chapter 5 (c5Started ${r.flags.c5}, party ${r.flags.party}, ${r.after.active} in the ${r.after.shown})`);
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
      else console.log(`    [${tab.name}] ok: ${who} — row ${r.row} (${MEMBER_NAME[r.who] ?? r.who}), ${how}; ${r.after.room === r.room2 ? `${r.flags.c5 ? `${r.exit} starts chapter 5` : `${r.exit} refused after ${job} (§2.6): "${r.after.lines.join(' ')}"`}` : `out by ${r.exit} → ${r.after.room}`}`);
    }
  }
  for (const b of bad) console.log(`    [${tab.name}] ${b}`);
  const members = scenes.reduce((a, s) => a + s.members.length, 0);
  tab.ok(
    `§9.10.10 no dead ends: each of the ${members} members of ${scenes.length} dev scenes switches in, its row's hotspot (or its way to the room of its step) is shown and reached — the feet end on its walkTo, ±12 px, and a fixed walkTo lies in the walk area (a live one beside a member the engine clamps) (${walks} walks, ${noWalk} without a walkTo) —, and it leaves the room (${left}; ${refused} refused by the kitchen after the member's own job, §2.6; ${toC5} into chapter 5 by the stairs after the end); no item with nobody, none stray (§3.1)`,
    bad.length === 0 && runs === members && walks >= Math.ceil(members / 3) && left + refused + toC5 === members && toC5 === scenes.filter((x) => x.id === 'c4-end').flatMap((x) => x.members).length,
    `${bad.length} wrong`
  );
  tab.ok(`§9.10.16 the ${left} exits taken: ${handed} handed their arrival to the next room's c4Enter, and peekArrival() is null in and after every c4Enter`, !bad.some((b) => /peekArrival\(\) not null/.test(b)) && handed >= Math.min(left, 1), `${handed} arrivals handed on`);
  partyLiveReport(tab, 0);
}

/** The mouse hole is Seven's way to Mouse Town: after S17, S18 and S21 (Peanut
 *  or Kit at the hole, §6.16, §6.17, §6.19) the member is back on its parking spot, and
 *  Seven's click on the middle of the hole goes in, not to that member. */
async function partyHolefreeBedroom(tab) {
  await partyOpen(tab, 'c4-referee');
  const kit = { room: 'bedroom', pos: { x: 600, y: 440 }, facing: 'left' };
  const peanut = { room: 'bedroom', pos: { x: 330, y: 436 }, facing: 'right' };
  const numberseven = { room: 'bedroom', pos: { x: 500, y: 436 }, facing: 'left' };
  const runs = [
    { label: 'S17, the clue', line: 'Toot? (Football? In the wall?)', act: ['talkto', null], def: { id: 'holefree: S17, Peanut', from: 'c4-gate', active: 'peanut', put: { player: kit, peanut, numberseven } } },
    { label: 'S18, Peanut toots', flag: 'c4Whistle', act: ['talkto', null], def: { id: 'holefree: S18, Peanut', from: 'c4-referee', active: 'peanut', put: { player: kit, peanut, numberseven } } },
    { label: 'S21, Peanut rolls the marble', flag: 'c4MarbleIn', act: ['use', 'marble'], def: { id: 'holefree: S21, Peanut', from: 'c4-marble', active: 'peanut', put: { player: kit, peanut: { ...peanut, items: ['marble'] }, numberseven } } },
    { label: 'S21, Kit rolls the marble', flag: 'c4MarbleIn', act: ['use', 'marble'], def: { id: 'holefree: S21, Kit', from: 'c4-marble', active: 'player', put: { player: { ...kit, items: ['phone', 'peanuts', 'marble'] }, peanut: { ...peanut, items: [] }, numberseven } } },
  ];
  for (const run of runs) {
    const r = await partyIn(
      tab,
      async ({ act: [verb, item], def }) => {
        const T = window.__t, P = T.party, e = window.__engine;
        await P.jump(def);
        const who = e.state.activeChar, mark = T.mark();
        await T.act(verb, item, 'mousehole');
        const lines = T.since(mark).lines.map((l) => l.text);
        const c4 = await import('/src/english/c4.ts');
        const park = c4.parkSpot('bedroom', who), a = e.roomScene.actors.get(who);
        const at = { x: Math.round(a.x), y: Math.round(a.y) };
        await P.switchTo('numberseven');
        const rs = e.roomScene, box = rs.roomDef.hotspots.find((h) => h.id === 'mousehole').rect;
        const mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
        const mate = rs.partyMemberAt(mid)?.def.id ?? null, spot = rs.hotspotAt(mid)?.id ?? null;
        await T.must(() => T.settled() && !T.fading(), 'no moment for the click', { ms: 60000, skip: true });
        T.tap(mid.x - rs.cameras.main.scrollX, mid.y - rs.cameras.main.scrollY);
        await T.must(() => e.state.activeChar !== 'numberseven' || (e.state.currentRoom === 'mousetown' && !T.fading()), 'the click on the hole led nowhere', { ms: 30000 });
        return { who, park, at, mate, spot, lines, flags: { ...e.state.flags }, active: e.state.activeChar, room: e.state.currentRoom };
      },
      { act: run.act, def: run.def }
    );
    tab.ok(`§9.10.14 bedroom, ${run.label}: then ${MEMBER_NAME[r.who]} is back on the parking spot ${partyAt(r.park)}`, (run.flag ? !!r.flags[run.flag] : r.lines.includes(run.line)) && Math.hypot(r.at.x - r.park.x, r.at.y - r.park.y) < 4, `at ${partyAt(r.at)}, ${run.flag ? `${run.flag} ${r.flags[run.flag]}` : `said ${r.lines.join(' | ')}`}`);
    tab.ok(`§9.10.14 bedroom, ${run.label}: the middle of the mouse hole is the hole, and Seven's click there goes to Mouse Town`, r.mate === null && r.spot === 'mousehole' && r.active === 'numberseven' && r.room === 'mousetown', `member ${r.mate}, hotspot ${r.spot}; then ${r.active} in ${r.room}`);
  }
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
      `§9.10.10 c4Items: ${m.label} → the ${m.item} ${m.who ? `with ${MEMBER_NAME[m.who]} only` : `and ${(m.also ?? []).join(', ')} with nobody (§3.1 rule 7)`}, no item with nobody, none stray`,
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

/** Kit's own try at another member's job leaves her in front of it (spec
 *  §9.9, stepAside): `kit` = her try, `who` whose job it is, `verb` theirs,
 *  `flag`/`room` = what their click in the hotspot's middle leads to, `away` =
 *  a member in another room: the switch there and back finds Kit moved, too. */
const PARTY_ASIDE = [
  {
    from: 'c4-jobs', id: 'aside: kitchen', flags: [{ c4Jobs: true }],
    tries: [
      { kit: ['pickup', 'partybox'], who: 'numberseven', verb: 'pickup', flag: 'c4Napkins' },
      { kit: ['use', 'gchair'], who: 'peanut', verb: 'use', flag: 'c4Chair' },
    ],
  },
  ...[
    { kit: ['use', 'underbed'], who: 'peanut', verb: 'use', room: 'underbed' },
    { kit: ['use', 'mousehole'], who: 'numberseven', verb: 'use', room: 'mousetown' },
    { kit: ['use', 'underbed'], who: 'peanut', verb: 'use', room: 'underbed', away: 'numberseven' },
  ].map((tr) => ({
    from: 'c4-gate', id: `aside: ${tr.kit[1]}${tr.away ? ', Seven in the kitchen' : ''}`, active: 'player',
    put: { player: { room: 'bedroom', pos: { x: 600, y: 440 } }, peanut: { room: 'bedroom', pos: { x: 422, y: 436 } }, numberseven: tr.away ? { room: 'kitchen', pos: { x: 560, y: 440 } } : { room: 'bedroom', pos: { x: 592, y: 436 } } },
    tries: [tr],
  })),
];
/** … and over a reload: `way` = the exit that brings `who` back to Kit's `room`. */
const PARTY_ASIDE_LOAD = [
  {
    label: 'Kit tries the party box', kit: ['pickup', 'partybox'], who: 'peanut', way: 'door', room: 'kitchen',
    def: { id: 'aside, loaded: kitchen', from: 'c4-jobs', flags: [{ c4Jobs: true }], active: 'player', put: { peanut: { room: 'bedroom', pos: { x: 422, y: 436 } } } },
  },
  {
    label: 'Kit tries the mouse hole', kit: ['use', 'mousehole'], who: 'numberseven', way: 'tunnel', room: 'bedroom',
    def: { id: 'aside, loaded: bedroom', from: 'c4-gate', active: 'player', put: { player: { room: 'bedroom', pos: { x: 600, y: 440 } }, numberseven: { room: 'mousetown', pos: { x: 940, y: 410 } } } },
  },
];
async function partyStepAside(tab) {
  await partyOpen(tab, 'c4-jobs');
  for (const { tries, ...def } of PARTY_ASIDE) {
    await partyIn(tab, (def) => window.__t.party.jump(def, { quiet: 1500 }), def);
    for (const tr of tries) {
      const r = await partyIn(
        tab,
        async (tr) => {
          const T = window.__t, P = T.party, e = window.__engine, KIT = 'player';
          if (e.state.activeChar !== KIT) await P.switchTo(KIT, { quiet: 1000 });
          await T.act(tr.kit[0], null, tr.kit[1]);
          await P.calm(500);
          const rs = () => e.roomScene;
          const middle = () => P.centres(rs().roomDef.hotspots.find((h) => h.id === tr.kit[1] && (!h.visible || h.visible(e.state))))[0];
          const kit = () => rs().actors.get(KIT);
          const at = () => ({ x: Math.round(kit().x), y: Math.round(kit().y) });
          const covers = () => {
            const b = kit().sprite.getBounds(), m = middle();
            return m.x >= b.x - 6 && m.x <= b.right + 6 && m.y >= b.y - 6 && m.y <= b.bottom + 6;
          };
          const out = { tried: at(), covered: covers(), room0: e.state.currentRoom };
          if (tr.away) {
            await P.switchTo(tr.away, { quiet: 1000 });
            out.stored = { ...e.state.chars[KIT].pos };
          }
          await P.switchTo(tr.who, { quiet: 700 });
          // She walks: until she has stood still for half a second.
          let last = '', since = T.now();
          await T.must(() => {
            const now = JSON.stringify(at());
            if (now !== last) (last = now), (since = T.now());
            return T.now() - since > 500;
          }, 'Kit never stood still', { ms: 15000 });
          Object.assign(out, { stands: at(), saved: { ...e.state.chars[KIT].pos }, free: !covers() && !rs().partyMemberAt(middle()), wanda: rs().actors.get('wanda') ? Math.round(rs().actors.get('wanda').x) : null });
          // A real click in the middle of the hotspot, as a child makes it.
          await T.verb(tr.verb);
          const m = middle(), c = rs().cameras.main, mark = T.mark();
          T.tap(m.x - c.scrollX, m.y - c.scrollY);
          const done = () => (tr.flag ? !!e.state.getFlag(tr.flag) : e.state.currentRoom === tr.room && rs().roomDef?.id === tr.room);
          out.done = await T.until(() => done(), { ms: 60000, skip: true });
          await P.calm(800);
          return { ...out, active: e.state.activeChar, room: e.state.currentRoom, lines: T.since(mark).lines.map((l) => l.text) };
        },
        tr
      );
      const who = MEMBER_NAME[tr.who], label = `${tr.kit.join(' ')}${tr.away ? `, by way of ${MEMBER_NAME[tr.away]} in the kitchen` : ''}`;
      tab.ok(`§9.9 Kit tries "${label}" and stands in front of it; after the switch to ${who} she has walked out of the way, and her place is saved`, !r.err && r.covered && r.free && near(r.stands, r.saved, 3) && !near(r.stands, r.tried, 60) && (!tr.away || !near(r.stored, r.tried, 60)), `${partyAt(r.tried)} → ${partyAt(r.stands)} (saved ${partyAt(r.saved)}; Wanda at x ${r.wanda})${r.err ? `; ${r.err}` : ''}`);
      tab.ok(`§9.9 … then ${who}'s click in the middle of the ${tr.kit[1]} does the job (${tr.flag ?? `to the ${tr.room}`}), still ${who}`, r.done && r.active === tr.who, `${r.active} in the ${r.room}; ${r.lines.slice(0, 3).join(' | ')}`);
    }
  }
  // The same over a reload: the switch into another room is saved (AUTO) before Kit's place is mended, so
  // the load does it. Then the member comes back to her room, and his click in the hotspot's middle is his.
  for (const { label, ...run } of PARTY_ASIDE_LOAD) {
    const r = await partyIn(
      tab,
      async ({ def, kit, who, way, room }) => {
        const T = window.__t, P = T.party, e = window.__engine;
        await P.jump(def, { quiet: 1500 });
        await T.act(kit[0], null, kit[1]);
        await P.calm(500);
        const at = () => {
          const k = e.roomScene.actors.get('player');
          return { x: Math.round(k.x), y: Math.round(k.y) };
        };
        const out = { tried: at() };
        await P.switchTo(who, { quiet: 0 });
        const { AUTO_SLOT } = await import('/src/engine/Engine.ts');
        const old = e.state;
        await T.must(() => e.canSaveOrLoadNow && !T.fading(), 'no moment for the load', { ms: 30000, skip: true });
        await e.load(AUTO_SLOT);
        await T.must(() => e.state !== old && e.roomScene.roomDef?.id === e.state.currentRoom && !T.fading(), 'the AUTO slot never loaded', { ms: 30000 });
        out.loaded = { active: e.state.activeChar, room: e.state.currentRoom, kit: { ...e.state.chars.player.pos } };
        await P.calm(500);
        await T.act('use', null, way);
        await T.must(() => e.state.currentRoom === room && e.roomScene.roomDef?.id === room && !T.fading() && T.settled(), `${who} never came back`, { ms: 60000, skip: true });
        await P.calm(500);
        const rs = e.roomScene, m = P.centres(rs.roomDef.hotspots.find((h) => h.id === kit[1]))[0];
        Object.assign(out, { stands: at(), mate: rs.partyMemberAt(m)?.def.id ?? null });
        T.tap(m.x - rs.cameras.main.scrollX, m.y - rs.cameras.main.scrollY);
        await P.calm(1500);
        return { ...out, active: e.state.activeChar, room: e.state.currentRoom };
      },
      run
    );
    const park = PARTY_IN_THE_WAY[run.room].park, who = MEMBER_NAME[run.who];
    tab.ok(
      `§9.9 ${label}: after a switch to ${who} in another room and a load of the AUTO save, Kit waits on her parking spot, and ${who}'s click in the middle of the ${run.kit[1]} is still ${who}'s`,
      !r.err && r.loaded.active === run.who && r.loaded.room !== run.room && !near(r.tried, park, 60) && near(r.loaded.kit, park) && near(r.stands, park, 3) && r.mate === null && r.active === run.who,
      r.err ?? `Kit ${partyAt(r.tried)} → loaded ${partyAt(r.loaded.kit)}, stands ${partyAt(r.stands)}; over the middle ${r.mate ?? 'nobody'}; then ${r.active} in the ${r.room}`
    );
  }
}

/** Two members under the bed at once: neither leaves his picture on what the
 *  other clicks next, though no switch or dev scene parks him — Seven at the
 *  marble he can't lift (its walkTo is his own), Peanut at the hole (his
 *  picture beside its middle) and after the clue (S17), his toot (S18) and his
 *  roll (S21), when he walks back to his parking spot; nor does one come in on
 *  top of the other there. */
async function partyHoleFree(tab) {
  await partyOpen(tab, 'c4-marble');
  /** What a click on the centre of hotspot `id` reaches with nothing chosen: the hotspot, and the member over it. */
  const reach = (id) =>
    partyIn(
      tab,
      (id) => {
        const T = window.__t, P = T.party, rs = window.__engine.roomScene;
        const c = P.centres(rs.roomDef.hotspots.find((h) => h.id === id))[0];
        const at = (m) => {
          const a = rs.actors.get(m);
          return a ? { x: Math.round(a.x), y: Math.round(a.y) } : null;
        };
        return { c, room: rs.roomDef.id, active: window.__engine.state.activeChar, hotspot: rs.hotspotAt(c)?.id ?? null, mate: rs.partyMemberAt(c)?.def.id ?? null, peanut: at('peanut'), seven: at('numberseven') };
      },
      id
    );
  const show = (r) => `at (${r.c.x}, ${r.c.y}): ${r.hotspot}, over it ${r.mate ?? 'nobody'}; Peanut ${JSON.stringify(r.peanut)}, Seven ${JSON.stringify(r.seven)}`;
  const seven = { room: 'underbed', pos: { x: 640, y: 410 }, facing: 'right' };

  // Seven tries the marble (it lies on the floor), then Peanut wants it.
  await partyIn(tab, (def) => window.__t.party.jump(def, { quiet: 1500 }), {
    id: 'hole free: the marble', from: 'c4-scrum', active: 'numberseven',
    put: { peanut: { room: 'underbed', entry: 'front', items: [] }, numberseven: seven },
  });
  const try1 = await tab.verbOn('pickup', 'marble');
  await tab.switchTo('peanut', { by: 'portrait' });
  let r = await reach('marble');
  tab.ok(
    "§4.5 Seven picks up the marble under the bed (too heavy), then Peanut: the marble's centre is free (Seven's picture beside it)",
    try1.lines.length > 0 && r.room === 'underbed' && r.active === 'peanut' && r.hotspot === 'marble' && r.mate === null,
    `${try1.lines.map((l) => l.text).join(' | ')}; ${show(r)}`
  );
  r = await reach('mat');
  tab.ok('§4.5 … and so is the middle of the WELCOME mat', r.hotspot === 'mat' && r.mate === null, show(r));
  await tab.verbOn('pickup', 'marble');
  tab.ok('§4.5 … and Peanut picks it up', (await tab.partyState()).chars.peanut.inventory.includes('marble'));

  // Peanut's two scenes at the hole, with Seven under the bed: Seven's way to Mouse Town stays free.
  for (const [label, from, act] of [
    ['S17, the clue', 'c4-gate', ['talkto', null, 'hole']],
    ['S18, the toot', 'c4-referee', ['talkto', null, 'hole']],
    ['S21, the marble', 'c4-marble', ['use', 'marble', 'hole']],
  ]) {
    await partyIn(tab, (def) => window.__t.party.jump(def, { quiet: 1500 }), { id: `hole free: ${label}`, from, active: 'peanut', put: { player: { room: 'bedroom', pos: { x: 600, y: 440 } }, peanut: { room: 'underbed', entry: 'front' }, numberseven: seven } });
    await partyIn(tab, (a) => window.__t.act(...a), act);
    await tab.switchTo('numberseven', { by: 'portrait' });
    r = await reach('hole');
    const spot = await partyIn(tab, async () => (await window.__t.c4()).C4_PARK.underbed.peanut);
    tab.ok(
      `§4.5 under the bed after ${label}: Peanut is back on his parking spot, and the hole's centre is free for Seven`,
      r.room === 'underbed' && r.active === 'numberseven' && r.hotspot === 'hole' && r.mate === null && near(r.peanut, spot, 2),
      show(r)
    );
  }
  const go = await tab.verbOn('use', 'hole');
  const s = await tab.partyState();
  tab.ok('§4.5 … and Seven walks through it into Mouse Town', s.roomShown === 'mousetown' && s.active === 'numberseven', `${s.active} in the ${s.roomShown}; ${go.lines.map((l) => l.text).join(' | ')}`);

  // Any other verb leaves Peanut at the hole: its middle is free all the same. Then Seven comes in from the
  // bedroom while Peanut stands on the entry (his parking spot), and Peanut while Seven stands there: side by side.
  const seat = { player: { room: 'bedroom', pos: { x: 600, y: 440 } }, peanut: { room: 'underbed', entry: 'front' }, numberseven: { room: 'bedroom', pos: { x: 500, y: 436 } } };
  await partyIn(tab, (def) => window.__t.party.jump(def, { quiet: 1500 }), { id: 'hole free: looks', from: 'c4-gate', active: 'numberseven', put: { ...seat, numberseven: seven } });
  for (const id of ['hole', 'mat', 'holesign']) {
    await tab.switchTo('peanut', { by: 'key' });
    await tab.verbOn('lookat', id);
    await tab.switchTo('numberseven', { by: 'key' });
    r = await reach('hole');
    tab.ok(`§4.5 Peanut looks at the ${id} and stays there: the hole's centre is free for Seven`, r.active === 'numberseven' && r.hotspot === 'hole' && r.mate === null, show(r));
  }
  for (const [who, other] of [['numberseven', 'peanut'], ['peanut', 'numberseven']]) {
    await partyIn(tab, (def) => window.__t.party.jump(def, { quiet: 1500 }), {
      id: `hole free: ${who} comes in`, from: 'c4-gate', active: who,
      put: { ...seat, [who]: { room: 'bedroom', pos: { x: 330, y: 436 } }, [other]: { room: 'underbed', entry: 'front' } },
    });
    await partyIn(tab, (a) => window.__t.act(...a), ['use', null, 'underbed']);
    r = await reach('hole');
    tab.ok(
      `§4.5 ${MEMBER_NAME[who]} comes in under the bed while ${MEMBER_NAME[other]} stands on the entry: beside him, not on him, and the hole's centre is free`,
      r.room === 'underbed' && r.active === who && r.peanut && r.seven && Math.abs(r.peanut.x - r.seven.x) >= 100 && r.hotspot === 'hole' && r.mate === null,
      show(r)
    );
  }
}

/**
 * The finale is SEEN (F1, F2a, F2b), played from c4-jobs through the real UI
 * in three runs: the jobs in the row order, Kit's job last, and the present
 * with Kit left standing at the table (nothing keeps a player from it). At
 * the moments that carry the picture: Kit's sprite clear of Grandpa's and of
 * Peanut's under the leaf, Peanut's trunk away from the table's chair, the
 * hat off Grandpa's head until "Welcome home, dear!", the present's cover to
 * the front, and page seven's toast off the open book. While Kit carries the
 * plates, the table is drawn without them.
 */
async function partyFinalePicture(tab) {
  await partyOpen(tab, 'c4-jobs');
  /** In the page: the picture as the line `line` comes up (the lines before it skipped). */
  const at = (line, since) =>
    partyIn(
      tab,
      async ({ line, since }) => {
        const T = window.__t, e = window.__engine;
        await T.must(() => T.lines(since).some((l) => l.text === line), `"${line}" was never said`, { ms: 120000, skip: true });
        const rs = e.roomScene, out = { line, who: {} };
        for (const id of ['player', 'peanut', 'numberseven', 'grandpa', 'grandma']) {
          const a = rs.actors.get(id);
          if (!a || a.x < -100) continue;
          const b = a.sprite.getBounds();
          out.who[id] = { x: Math.round(a.x), y: Math.round(a.y), facing: a.facing, key: a.sprite.anims.currentAnim?.key ?? '', l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom) };
        }
        return out;
      },
      { line, since }
    );
  const cross = (a, b) => !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const show = (a) => (a ? `${a.x},${a.y} ${a.facing} ${a.key} [${a.l}..${a.r}]` : 'not there');
  /** The layer `table`'s markup now. */
  const tableNow = () => partyIn(tab, () => window.__engine.roomScene.roomDef.layers.find((l) => l.id === 'table').svg(window.__engine.state));

  const jobs = {
    async player(first) {
      if (!first) await tab.switchTo('player');
      const before = await tableNow();
      await partyIn(tab, () => window.__t.act('pickup', null, 'plates4', { wait: false }));
      const carried = await partyIn(tab, async () => {
        const T = window.__t, e = window.__engine;
        await T.must(() => e.roomScene.layerObj('carry4').alpha === 1, 'Kit never carried the plates', { ms: 60000, skip: true });
        return { flag: !!e.state.getFlag('c4Table'), svg: e.roomScene.roomDef.layers.find((l) => l.id === 'table').svg(e.state) };
      });
      await partyIn(tab, () => window.__t.must(() => window.__engine.state.getFlag('c4Table') && window.__t.settled(), 'J1 never ended', { ms: 120000, skip: true }));
      const after = await tableNow();
      tab.ok('J1: the plates are in one place at a time — on Kit\'s head while she walks (the table drawn without them, c4Table set), on the table when she has laid it', carried.flag && carried.svg === before && after !== before, `c4Table ${carried.flag}; carrying ${carried.svg === before ? 'an empty table' : 'the plates twice'}; laid ${after !== before}`);
    },
    async peanut() {
      await tab.switchTo('peanut');
      await partyIn(tab, () => window.__t.act('use', null, 'gchair'));
    },
    async numberseven() {
      // Peanut's wrong try before it (if it is his turn): he must not stay in front of the box.
      const tried = (await partyIn(tab, () => window.__t.active())) === 'peanut';
      if (tried) await partyIn(tab, () => window.__t.act('pickup', null, 'partybox'));
      await tab.switchTo('numberseven');
      const r = await partyIn(tab, async () => {
        const T = window.__t, e = window.__engine, rs = e.roomScene;
        await T.verb('pickup');
        await T.camStill();
        const box = rs.roomDef.hotspots.find((h) => h.id === 'partybox').rect, cam = rs.cameras.main, p = rs.actors.get('peanut'), n = T.mark().lines;
        T.tap(box.x + box.w / 2 - cam.scrollX, box.y + box.h / 2 - cam.scrollY);
        await T.wait(300);
        await T.must(() => T.settled(true) && !T.fading(), 'J3 never ended', { ms: 120000, skip: true });
        return { done: !!e.state.getFlag('c4Napkins'), peanut: `${Math.round(p.x)},${Math.round(p.y)}`, first: T.lines(n)[0]?.text };
      });
      tab.ok(`J3${tried ? ", after Peanut's own try" : ''}: Seven's Pick up on the middle of the party box is his job`, r.done, `Peanut at ${r.peanut}; "${r.first}"`);
    },
  };

  const present = async (run, since) => {
    const p = await at('English for… ELEPHANTS?', since.lines);
    const { player: kit, grandpa } = p.who;
    tab.ok(`F2a (${run}): at "English for… ELEPHANTS?" Grandpa shows the cover to the front (grandpa-present-front) and Kit's sprite does not cross his`, grandpa?.key === 'grandpa-present-front' && !!kit && !cross(kit, grandpa), `Grandpa ${show(grandpa)}; Kit ${show(kit)}`);
  };

  /** Page seven: the toast and the open book, both on the screen, apart; Peanut behind his book, nobody in front of him, away from the table. */
  const pageSeven = async (run, since) => {
    const page = await partyIn(
      tab,
      async (since) => {
        const T = window.__t, e = window.__engine;
        await T.must(() => T.toasts(since).some((x) => /^Page seven: TOOT\./.test(x.text ?? x)), 'the toast of page seven never came', { ms: 120000, skip: true });
        await T.wait(300);
        const cam = e.roomScene.cameras.main, v = cam.worldView, b = e.roomScene.layerObj('book4').getBounds(), t = e.uiScene.toastText.getBounds();
        const box = (l, t, r, b) => ({ l: Math.round(l), t: Math.round(t), r: Math.round(r), b: Math.round(b) });
        const bb = box((b.left - v.x) * cam.zoom, (b.top - v.y) * cam.zoom, (b.right - v.x) * cam.zoom, (b.bottom - v.y) * cam.zoom);
        return { zoom: cam.zoom, book: bb, toast: box(t.left, t.top, t.right, t.bottom) };
      },
      since.toasts
    );
    tab.ok(`F2b (${run}): in the close-up page seven lies inside the picture and its toast covers nothing of it`, page.zoom === 2 && page.book.l >= 0 && page.book.r <= 960 && page.book.t >= 0 && page.book.b <= 450 && !cross(page.book, page.toast), JSON.stringify(page));
    const { peanut, player: kit, numberseven: seven } = (await at('TOOOOOOOOT!', since.lines)).who;
    tab.ok(`F2b (${run}): at "TOOOOOOOOT!" Peanut stands behind his book, clear of the table, and neither Kit's sprite nor Seven's crosses his`, near(peanut, { x: 440, y: 380 }, 2) && !!kit && !cross(kit, peanut) && !cross(seven, peanut), `Peanut ${show(peanut)}; Kit ${show(kit)}; Seven ${show(seven)}`);
  };

  for (const [run, order] of [['the jobs in row order', ['player', 'peanut', 'numberseven']], ["Kit's job last", ['numberseven', 'peanut', 'player']]]) {
    await partyIn(tab, () => window.__t.party.jump('c4-jobs', { quiet: 1500 }));
    await partyIn(tab, () => window.__t.must(() => window.__engine.state.getFlag('c4Jobs') && window.__t.settled(), 'S31 never came', { ms: 60000, skip: true }));
    for (const id of order) await jobs[id](id === order[0] && (await partyIn(tab, () => window.__t.active())) === 'player');
    await partyIn(tab, () => window.__t.quiet(1500));
    const kit0 = await partyIn(tab, () => ({ room: window.__engine.state.chars.player.room, ...window.__engine.state.chars.player.pos }));
    tab.ok(`J4 (${run}): Kit stands at her own spot (525, 425) again, clear of the leaf and the table`, near(kit0, { x: 525, y: 425 }, 2) && kit0.room === 'kitchen', `${kit0.x},${kit0.y} in the ${kit0.room}`);
    if ((await partyIn(tab, () => window.__t.active())) !== 'peanut') await tab.switchTo('peanut');
    await partyIn(tab, () => window.__t.hotspot('dropshine'));
    await partyIn(tab, () => window.__t.must(() => window.__engine.state.getFlag('c4UnderLeaf') && window.__t.settled(), 'Peanut never stood under the leaf', { ms: 60000, skip: true }));
    await tab.switchTo('numberseven');
    const since = await tab.mark();
    await partyIn(tab, () => window.__t.act('use', null, 'pipe4', { wait: false }));

    const p = await at('Toot?! (A MOUSE! On the leaf!)', since.lines);
    tab.ok(`F1 (${run}): Peanut stands under the leaf facing left (his trunk clear of the table's chair), Kit's sprite does not cross his`, p.who.peanut?.facing === 'left' && near(p.who.peanut, { x: 690, y: 372 }, 40) && !!p.who.player && !cross(p.who.player, p.who.peanut), `Peanut ${show(p.who.peanut)}; Kit ${show(p.who.player)}`);
    const big = [];
    for (const line of ['Ta-daaa! Grandpa. Normal size!', '… OK. A LITTLE bald. Ha ha!', 'Welcome home, dear!']) big.push(await at(line, since.lines));
    tab.ok(
      `F1 (${run}): Grandpa's hat is off his bald head from "Ta-daaa!" to "Welcome home, dear!" (the poses tada, then bald, while he talks, too), Kit's sprite does not cross his`,
      big.every((q, k) => q.who.grandpa?.key === `grandpa-${k ? 'bald' : 'tada'}-side` && !cross(q.who.player, q.who.grandpa)),
      big.map((q) => `"${q.line}": Grandpa ${show(q.who.grandpa)}, Kit ${show(q.who.player)}`).join('; ')
    );
    const home = big[2].who;
    tab.ok(`F1 (${run}): at "Welcome home, dear!" Grandpa and Grandma look at each other`, !!home.grandpa && !!home.grandma && home.grandpa.x < home.grandma.x && home.grandpa.facing === 'right' && home.grandma.facing === 'left', `Grandpa ${show(home.grandpa)}; Grandma ${show(home.grandma)}`);
    await present(run, since);
    await pageSeven(run, since);
    await partyIn(tab, () => window.__t.must(() => window.__engine.state.getFlag('c4BookShown') && window.__t.settled(), 'F2b never ended', { ms: 120000, skip: true }));
    if (order[0] !== 'player') continue;
    // F3 comes by itself after the turn c4Hook: nobody still looks at the book.
    const { player: kit, peanut, numberseven: seven, grandma } = (await at('NO MORE WATER!', since.lines)).who;
    const looks = (a) => !!a && !!grandma && a.facing === (a.x < grandma.x ? 'right' : 'left');
    tab.ok(`F3 (${run}): at "NO MORE WATER!" Kit, Peanut and Seven all look at Grandma and her watering can`, looks(kit) && looks(peanut) && looks(seven), `Kit ${show(kit)}; Peanut ${show(peanut)}; Seven ${show(seven)}; Grandma ${show(grandma)}`);
    await partyIn(tab, () => window.__t.must(() => window.__engine.state.getFlag('chapter4Done') && window.__t.settled(), 'F3 never ended', { ms: 120000, skip: true }));
  }

  // The net: Kit left at the table (or on her way over the floor before it) when the present begins.
  for (const pos of [{ x: 740, y: 430 }, { x: 860, y: 432 }]) {
    const since = await tab.mark();
    await partyIn(tab, (pos) => window.__t.party.jump({ id: `finale: Kit at ${pos.x}`, from: 'c4-present', put: { player: { pos } } }, { quiet: 0 }), pos);
    await present(`Kit at (${pos.x}, ${pos.y}) as it begins`, since);
    await partyIn(tab, () => window.__t.must(() => window.__engine.state.getFlag('c4Present') && window.__t.settled(), 'F2a never ended', { ms: 120000, skip: true }));
  }
  // … and Peanut at the table, Kit in front of his spot, when page seven begins.
  const since = await tab.mark();
  const put = { player: { pos: { x: 440, y: 432 } }, peanut: { pos: { x: 850, y: 430 } } };
  await partyIn(tab, (put) => window.__t.party.jump({ id: 'finale: Peanut at the table', from: 'c4-present', active: 'peanut', flags: [{ c4Present: true }], put }, { quiet: 0 }), put);
  await pageSeven('Peanut at the table, Kit in front of his spot as it begins', since);
}

const PARTY_DEAD_1 = ['c4-parcel', 'c4-lost', 'c4-dark', 'c4-light', 'c4-plan', 'c4-phone', 'c4-tin', 'c4-call', 'c4-arrive'];
const PARTY_DEAD_2 = ['c4-gate', 'c4-shadow', 'c4-scrum', 'c4-referee', 'c4-marble', 'c4-final'];
const PARTY_DEAD_3 = ['c4-prize', 'c4-handover', 'c4-grandma', 'c4-jobs', 'c4-bald', 'c4-drop', 'c4-present', 'c4-end'];

const PARTY_JOBS = [
  { name: 'party-park-a', run: partyJob((tab) => partyPark(tab, PARTY_PARK_ROOMS.slice(0, 2))) },
  { name: 'party-park-b', run: partyJob((tab) => partyPark(tab, PARTY_PARK_ROOMS.slice(2))) },
  { name: 'party-switch-a', run: partyJob((tab) => partySwitch(tab, ['T1', 'T2'])) },
  { name: 'party-switch-b', run: partyJob((tab) => partySwitch(tab, ['T3', 'T4'])) },
  { name: 'party-fastswitch', run: partyJob(partyFastSwitch) },
  { name: 'party-arrival', run: partyJob(partyArrival) },
  { name: 'party-saves-scenes', run: partyJob(partySavesScenes) },
  { name: 'party-saves-turns', run: partyJob(partySavesTurns) },
  { name: 'party-deadends-1', run: partyJob((tab) => partyDeadEnds(tab, PARTY_DEAD_1)) },
  { name: 'party-deadends-2', run: partyJob((tab) => partyDeadEnds(tab, PARTY_DEAD_2)) },
  { name: 'party-deadends-3', run: partyJob((tab) => partyDeadEnds(tab, PARTY_DEAD_3)) },
  { name: 'party-holefree-bedroom', run: partyJob(partyHolefreeBedroom) },
  { name: 'party-items', run: partyJob(partyItems) },
  { name: 'party-stepaside', run: partyJob(partyStepAside) },
  { name: 'party-holefree-underbed', run: partyJob(partyHoleFree) },
  { name: 'party-finale-picture', run: partyJob(partyFinalePicture) },
];
// ======== END REGION party ========

// ---- run ------------------------------------------------------------------------------------------

/** The default tab count's CPU bound (see the runner). */
const CPU_TABS = Math.max(1, availableParallelism() - 1);
const JOBS = [...HARNESS_JOBS, ...STATIC_JOBS, ...PLAY_JOBS, ...TIMING_JOBS, ...SWEEP_JOBS, ...HINT_JOBS, ...PARTY_JOBS];

/** Run one job in a tab of its own; anything it throws is one FAIL, with a screenshot. */
async function runJob(job) {
  const t0 = Date.now();
  let tab;
  try {
    tab = job.browser === false ? staticTab(job.name) : (await liveBrowser(), await newTab(job.name));
  } catch (err) {
    check(`[${job.name}] its tab opened`, false, err?.message ?? String(err));
    console.log(`  (job ${job.name}: ${Math.round((Date.now() - t0) / 1000)} s)`);
    return;
  }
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
// C4_SHARD=<k>/<n>: of the jobs with a tab, every n-th from the k-th on (the
// long jobs stand side by side in the list, so the parts take about as long).
const [, shard, shards] = (/^([1-9]\d*)\/([1-9]\d*)$/.exec(process.env.C4_SHARD ?? '1/1') ?? []).map(Number);
check('C4_SHARD is <k>/<n> with k from 1 to n', shard <= shards, process.env.C4_SHARD ?? 'not set: all jobs');
const tabJobs = chosen.filter((j) => j.browser !== false).filter((_, i) => i % shards === shard - 1);
if (process.env.C4_SHARD) console.log(`  (C4_SHARD ${process.env.C4_SHARD}: ${tabJobs.map((j) => j.name).join(', ') || 'no job'})`);
if (tabJobs.length) {
  await liveBrowser();
  // A tab of this game keeps about one CPU busy: more tabs than CPUs (one
  // kept for the browser, Vite and node) slow every game clock, and the
  // stopwatch limits of the waits run out (the canvas takes 20 s to come up).
  let limit = tabLimit(tabJobs.length, 'C4_PARALLEL');
  if (!(Number(process.env.C4_PARALLEL) > 0) && limit > CPU_TABS) {
    limit = CPU_TABS;
    console.log(`  (at most ${CPU_TABS} at a time: ${availableParallelism()} CPUs, one kept for the browser, Vite and node; C4_PARALLEL=<n> sets it)`);
  }
  console.log(`  (${tabJobs.length} tab jobs, at most ${limit} at a time)`);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < tabJobs.length) await runJob(tabJobs[next++]);
    })
  );
  await browser?.close().catch(() => {});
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
