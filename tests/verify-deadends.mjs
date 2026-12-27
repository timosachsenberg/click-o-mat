import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
import { availableParallelism } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { tabLimit } from './helpers.mjs';
import { pageLib } from './pageLib.mjs';
import { deadendsLib, fastClock } from './deadendsLib.mjs';

// "Just Add Water!" has no dead ends: a hunt over all five chapters.
//
// A wild player (deadendsLib.mjs) starts in one of a chapter's dev scenes and
// does anything a player can: any verb and any item on anything, items on
// items, switches, walks, wrong answers, Esc and clicks in the middle of a
// scene, the options menu, F5 and F9, closing the tab and CONTINUE. Then a
// solver takes over from wherever that led and has to finish the chapter,
// from the live state alone, by real clicks. After every action: input comes
// back, no page error, nobody missing or there twice, no item lost or
// doubled, the camera and the music right, every text with its German.
//
// The jobs:
//   ch<n>-<seed>    chapter <n>: the wild player, then the solver (the seed
//                   picks the scene, the number of actions and every action;
//                   every fourth plays with the German help on)
//   way<n>-<mode>   chapter <n> by the solver alone (chapters 3 to 5 as
//                   "What now?" says), from its start (from a
//                   new game in chapter 1), through the seam before it:
//                   `esc` with Esc in every scene, `load` with F5 and F9 in
//                   every state it comes to, `menu` with the options menu opened in
//                   the middle of a walk
//
// DEADENDS_JOBS=<part of a name,…>  only these (`ch3`, `way`, `ch3-7`)
// DEADENDS_SEEDS=<n | list>         other seeds for every chapter: `25` is 1
//                                   to 25; `101-140`, `7,12,30-35` a list (one
//                                   seed: `7-7`); without the way jobs, unless
//                                   DEADENDS_JOBS names them
// DEADENDS_PARALLEL=<n>             tabs at a time (3), DEADENDS_JOB_MS the
//                                   limit of one job
// DEADENDS_LOG=1                    print what every job did, not only a failed one
//
// The page runs on a clock of its own (`fastClock`), many times faster than
// real time: how long scenes take is the chapter suites' business.

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOT = process.env.SHOT_DIR ?? fileURLToPath(new URL('./screenshots', import.meta.url));
mkdirSync(SHOT, { recursive: true });
const JOB_MS = Number(process.env.DEADENDS_JOB_MS ?? 10 * 60 * 1000);
const START_MS = 180000;
const url = (dev) => {
  const u = new URL(BASE);
  u.searchParams.set('game', 'english');
  if (dev) u.searchParams.set('dev', dev);
  else u.searchParams.delete('dev');
  return u.toString();
};
const t00 = Date.now();
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
  if (!ok) process.exitCode = 1;
};

// ---- the jobs ----

/** Where the wild player starts, by chapter (`new`: a new game). */
const SCENES = {
  1: ['new', 'bedroom', 'bedroom-peanut', 'kitchen', 'kitchen-coin', 'kitchen-toast', 'market', 'market-bag', 'market-paid', 'market-crowd', 'canteen-intro', 'canteen', 'canteen-hidden', 'canteen-friend', 'canteen-back', 'classroom', 'classroom-talk', 'classroom-big'],
  2: ['classroom-end', 'c2-classroom', 'c2-classroom-pointer', 'c2-classroom-quiet', 'c2-market', 'c2-market-steve', 'c2-market-free', 'c2-market-back', 'c2-kitchen', 'c2-bedroom', 'c2-bedroom-stuck', 'c2-attic', 'c2-attic-knot', 'c2-attic-lit', 'c2-attic-ghosts', 'c2-attic-trunk', 'c2-attic-tray', 'c2-attic-ball', 'c2-canal', 'c2-canal-club', 'c2-canal-twigg', 'c2-canal-down', 'c2-canal-out', 'c2-canal-small'],
  3: ['c2-end', 'c3-attic', 'c3-attic-photo', 'c3-attic-leaf', 'c3-kitchen', 'c3-kitchen-wanda', 'c3-dad-out', 'c3-ripped', 'c3-viking', 'c3-flask', 'c3-market', 'c3-market-chalk', 'c3-bellows-capsule', 'c3-canal', 'c3-canal-chalk', 'c3-twigg-stopped', 'c3-twigg-words', 'c3-canal-last', 'c3-roof', 'c3-roof-out', 'c3-roof-song', 'c3-roof-highnote'],
  4: ['c4-seam', 'c4-parcel', 'c4-lost', 'c4-dark', 'c4-light', 'c4-plan', 'c4-phone', 'c4-tin', 'c4-call', 'c4-arrive', 'c4-gate', 'c4-shadow', 'c4-scrum', 'c4-referee', 'c4-marble', 'c4-final', 'c4-prize', 'c4-handover', 'c4-grandma', 'c4-jobs', 'c4-bald', 'c4-drop', 'c4-present'],
  5: ['c4-end', 'c5-kitchen', 'c5-kitchen-swapped', 'c5-class', 'c5-class-drawer', 'c5-square-new', 'c5-square', 'c5-square-swapped', 'c5-lessons', 'c5-square-in', 'c5-clock-up', 'c5-clock', 'c5-clock-swapped', 'c5-lever', 'c5-clock-open', 'c5-sniff', 'c5-nose', 'c5-sneeze', 'c5-evening', 'c5-canal', 'c5-mum', 'c5-kit-swapped', 'c5-scarf', 'c5-goodbye', 'c5-water', 'c5-monday'],
};
/** The seeds of an ordinary run (each picks its scene: seed modulo the scenes). */
const SEEDS = { 1: [6, 26, 53], 2: [4, 32, 67], 3: [4, 28, 57], 4: [1, 34, 58], 5: [5, 33, 60] };
/** The chapters by the solver alone: from the start of each, or the end of the one before. */
const WAYS = [
  [1, 'new', 'menu'], [1, 'new', 'load'], [2, 'classroom-end', 'esc'], [2, 'classroom-end', 'load'], [3, 'c2-end', 'load'],
  [4, 'c4-seam', 'esc'], [4, 'c4-seam', 'load'], [5, 'c4-end', 'esc'], [5, 'c4-end', 'load'],
];

const seedList = (spec) =>
  /^\d+$/.test(spec)
    ? Array.from({ length: Number(spec) }, (_, i) => i + 1)
    : spec.split(',').filter(Boolean).flatMap((p) => {
        const [a, b = a] = p.trim().split('-').map(Number);
        return Array.from({ length: b - a + 1 }, (_, i) => a + i);
      });
const names = process.env.DEADENDS_JOBS?.split(',').map((x) => x.trim()).filter(Boolean) ?? [];
const seeds = process.env.DEADENDS_SEEDS ? seedList(process.env.DEADENDS_SEEDS) : null;
/** The seeds side by side through the chapters, so that a run cut short has seen them all. */
const hunts = [];
for (let i = 0; i < Math.max(...Object.keys(SCENES).map((c) => (seeds ?? SEEDS[c]).length)); i++) {
  for (const c of Object.keys(SCENES).map(Number)) {
    const seed = (seeds ?? SEEDS[c])[i];
    if (seed !== undefined) hunts.push({ name: `ch${c}-${seed}`, chapter: c, seed });
  }
}
const ways = WAYS.map(([chapter, scene, mode]) => ({ name: `way${chapter}-${mode}`, chapter, scene, mode }));
// (A name in full means that job only: `ch3-7` is not `ch3-71`.)
const named = (j) => names.some((n) => j.name === n || (!/-\d+$/.test(n) && j.name.includes(n)));
const JOBS = [...(seeds && !names.length ? [] : ways), ...hunts].filter((j) => !names.length || named(j));

/** Dice for what the suite itself throws (mulberry32). */
const dice = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---- a tab ----

let browser = null, launching = null;
/** The browser of all tabs; a new one if it died. */
const liveBrowser = async () => {
  if (browser?.isConnected()) return browser;
  launching ??= chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] }).then((b) => ((browser = b), (launching = null), b));
  return launching;
};

/** helpers.mjs's `evaluateSafe` on the page's real timer (`fastClock` runs the others within a frame). */
const evaluate = (page, fn, arg) =>
  page.evaluate(({ src, arg }) => {
    const p = Promise.resolve((0, eval)(`(${src})`)(arg));
    return new Promise((yes, no) => p.then((v) => window.__later(() => yes(v)), (e) => window.__later(() => no(e))));
  }, { src: String(fn), arg });

async function openTab(seed) {
  const context = await (await liveBrowser()).newContext({ viewport: { width: 960, height: 600 } });
  const page = await context.newPage();
  await page.addInitScript(fastClock, { ms: 40, burst: 24, seed });
  await page.addInitScript(pageLib);
  await page.addInitScript(deadendsLib);
  const tab = { page, errors: [], crashed: false };
  let boom;
  const crash = new Promise((_, no) => (boom = no));
  crash.catch(() => {});
  page.on('crash', () => ((tab.crashed = true), boom(new Error('the browser tab crashed'))));
  page.on('pageerror', (e) => tab.errors.push(`page error: ${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).join(' < ')}`));
  page.on('console', (m) => m.type() === 'error' && tab.errors.push(`console: ${m.text().slice(0, 400)}`));
  tab.ev = (fn, arg) => Promise.race([evaluate(page, fn, arg), crash]);
  /** Load the page and get past the title: a click on it (NEW GAME, or a dev scene), or C for CONTINUE. */
  tab.start = async (dev, go = 'new') => {
    await page.goto(url(dev), { waitUntil: 'commit', timeout: START_MS });
    const t0 = Date.now();
    const up = () => page.evaluate(() => !!window.__engine?.roomScene?.roomDef && !!window.__lines).catch(() => false);
    for (let i = 0; !(await up()); i++) {
      if (Date.now() - t0 > START_MS) throw new Error(`the game never came up (${go})`);
      if (tab.crashed) throw new Error('the browser tab crashed');
      // (Only while the title is up: a click after that would already play.)
      const title = await page.evaluate(() => !!document.querySelector('canvas') && !window.__engine?.roomScene?.sys?.isActive()).catch(() => false);
      if (title && i % 3 === 0) {
        if (go === 'continue') await page.keyboard.press('c');
        else await page.mouse.click(480, 300);
      }
      await page.waitForTimeout(400);
    }
    // (The DEV button covers a corner of the picture that players can click.
    //  `void`: handing back the button would send all of Phaser to node.)
    await tab.ev(() => void window.__engine.uiScene.devButton?.disableInteractive().setVisible(false));
  };
  tab.shot = async (name) => {
    await page.waitForTimeout(300).catch(() => {});
    await page.screenshot({ path: join(SHOT, `deadends-${name}.png`), timeout: 20000 }).catch(() => {});
  };
  tab.close = () => context.close();
  return tab;
}

/** A dev scene as a playthrough finds it: the scenes that play once are still
 *  to come where the player has not been yet, then saved and loaded, so that
 *  the room is entered with them. */
const freshen = (tab, chapter, scene, all) =>
  tab.ev(async ({ chapter, scene, all, at }) => {
    const e = window.__engine, s = e.state, dev = await import('/src/english/dev.ts'), off = (keys) => keys.forEach((k) => s.setFlag(k, false));
    await window.__h.rest(200);
    if (chapter === 1) off([...(at < 3 ? ['once:kitchenIntro'] : []), ...(at < 11 ? ['once:canteenIntro'] : []), ...(at < 16 ? ['once:classroomIntro'] : [])]);
    if (chapter === 1 || (chapter === 2 && all)) off(Object.keys(dev.C2_FRESH));
    if (chapter === 3) {
      const roof = ['c3Stuck', 'c3Shy', 'c3Again', 'c3Ten', 'c3Rain'].slice({ 'c3-roof-out': 1, 'c3-roof-song': 2, 'c3-roof-highnote': 2 }[scene] ?? 0);
      off(roof.map((k) => `once:${k}`));
      if (all && !scene.startsWith('c3-roof')) off(['c3Bedroom', 'c3Market', 'c3Canal', 'c3TwiggMouse', 'c3Bubbles', 'c3PhotoEasy'].filter((k) => k.toLowerCase() !== e.state.currentRoom.replace(/^/, 'c3')).map((k) => `once:${k}`));
    }
    window.__t.key('F5');
    await window.__t.wait(200);
    window.__t.key('F9');
    await window.__t.wait(600);
    await window.__h.rest(300);
  }, { chapter, scene, all, at: SCENES[chapter].indexOf(scene) });

// ---- a run ----

/** One job in a tab of its own. Returns { ok, crashed, why, log, bad, did }. */
async function play(job) {
  const r = dice((job.seed ?? 0) * 7919 + job.chapter), wild = job.seed !== undefined;
  const scene = job.scene ?? SCENES[job.chapter][job.seed % SCENES[job.chapter].length];
  const n = wild ? 25 + Math.floor(r() * 50) : 0, pStep = [0.05, 0.15, 0.3][Math.floor(r() * 3)], german = wild ? job.seed % 4 === 0 : job.mode === 'esc', all = r() < 0.5;
  const out = { scene, log: [], bad: [], did: 0, reloads: 0, steps: 0, ok: false, why: '' };
  const tab = await openTab((job.seed ?? 1) * 100 + job.chapter);
  const take = async () => {
    const got = await Promise.race([
      tab.page.evaluate(() => ({ log: window.__h.log.splice(0), bad: window.__h.bad.splice(0) })),
      new Promise((ok) => setTimeout(() => ok(null), 10000)),
    ]).catch(() => null);
    if (got) out.log.push(...got.log), out.bad.push(...got.bad);
  };
  let timer = null;
  try {
    const run = (async () => {
      await tab.start(scene === 'new' ? null : scene);
      if (german) await tab.ev(() => void window.__engine.setGloss(true));
      if (scene !== 'new' && wild) await freshen(tab, job.chapter, scene, all);
      else await tab.ev(() => window.__h.rest(300));
      let a = (job.seed ?? 1) * 104729 + job.chapter;
      while (out.did < n) {
        const w = await tab.ev(({ n, p, goal, a }) => ((window.__h.a = a), window.__h.wild(n, p, goal)), { n: n - out.did, p: pStep, goal: job.chapter, a });
        out.did += w.did;
        a = w.a;
        if (!w.ask) break;
        await take();
        out.reloads++;
        out.log.push('  == the tab closed, CONTINUE');
        await tab.start(null, 'continue');
        if ((await tab.ev(() => window.__h.chapter())) < job.chapter - 1) throw new Error('CONTINUE led to an earlier chapter');
      }
      await take();
      if (wild) out.log.push('  == the solver');
      const s = await tab.ev(({ n, mode, order, a }) => ((window.__h.mode = mode), (window.__h.order = order), (window.__h.a = a), window.__h.solve(n)), { n: job.chapter, mode: job.mode ?? (r() < 0.3 ? 'esc' : null), order: wild && r() < 0.5 ? 'any' : 'hint', a });
      out.steps = s.steps;
      await tab.ev(() => window.__h.look());
    })();
    run.catch(() => {});
    await Promise.race([run, new Promise((_, no) => (timer = setTimeout(() => no(new Error(`HANG: not finished after ${JOB_MS / 1000} s (DEADENDS_JOB_MS)`)), JOB_MS)))]);
    out.ok = true;
  } catch (e) {
    out.why = (e?.message ?? String(e)).split('\n')[0].replace(/^page\.evaluate: (Error: )?/, '');
  } finally {
    clearTimeout(timer);
    if (!tab.crashed) {
      await take();
      if (!out.ok || out.bad.length || tab.errors.length) await tab.shot(job.name);
    }
    out.crashed = tab.crashed;
    out.errors = [...new Set(tab.errors)];
    await tab.close().catch(() => {});
  }
  return out;
}

async function runJob(job) {
  const t0 = Date.now();
  let o = await play(job).catch((e) => ({ ok: false, why: e.message, log: [], bad: [], errors: [] }));
  if (o.crashed) {
    // The machine killed the tab (memory): said here, and tried once more.
    console.log(`  (${job.name}: the browser tab crashed after "${o.log.at(-1) ?? 'the start'}"; once more)`);
    o = await play(job).catch((e) => ({ ok: false, why: e.message, log: [], bad: [], errors: [] }));
  }
  const good = o.ok && !o.bad.length && !o.errors.length;
  const what = `from ${o.scene}${o.did ? `, ${o.did} wild actions` : ''}${o.reloads ? `, ${o.reloads} × the tab closed` : ''}, ${o.steps ?? 0} steps of the solver`;
  check(`[${job.name}] chapter ${job.chapter} can be finished, nothing lost or missing on the way`, good, `(${what}; ${Math.round((Date.now() - t0) / 1000)} s)${o.why ? `\n      ${o.why}` : ''}`);
  for (const b of o.bad) console.log(`      ${b.what}\n        after: ${b.after.join('\n               ')}`);
  for (const e of o.errors) console.log(`      ${e}`);
  if (!good) {
    console.log(`      the last actions:\n        ${o.log.slice(-25).join('\n        ')}`);
    console.log(`      again: ${job.seed === undefined ? '' : `DEADENDS_SEEDS=${job.seed}-${job.seed} `}DEADENDS_JOBS=${job.name} node tests/run-all.mjs verify-deadends`);
  } else if (process.env.DEADENDS_LOG) console.log(`        ${o.log.join('\n        ')}`);
}

check(`${JOBS.length} jobs to run`, JOBS.length > 0, names.length || seeds ? `(DEADENDS_JOBS ${names.join(',') || '–'}, DEADENDS_SEEDS ${process.env.DEADENDS_SEEDS ?? '–'})` : '');
if (JOBS.length) {
  let limit = tabLimit(JOBS.length, 'DEADENDS_PARALLEL');
  // A tab keeps a CPU busy; one is kept for the browser, Vite and node.
  if (!(Number(process.env.DEADENDS_PARALLEL) > 0)) limit = Math.min(limit, 3, Math.max(1, availableParallelism() - 1));
  console.log(`  (at most ${limit} at a time)`);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < JOBS.length) await runJob(JOBS[next++]);
  }));
  await browser?.close().catch(() => {});
}
console.log(`  (the suite took ${Math.round((Date.now() - t00) / 1000)} s)`);
