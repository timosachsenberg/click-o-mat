import { chromium } from 'playwright';
import { readFileSync, readdirSync, statSync, mkdirSync } from 'fs';
import { availableParallelism } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { evaluateSafe, tabLimit } from './helpers.mjs';
import { pageLib } from './pageLib.mjs';

// "Just Add Water!", chapter 5, "A Very Mixed-Up Goodbye": the chapter in
// which bodies and minds change places (`c5Swap`), from the end of chapter 4
// to THE END. Built like verify-chapter4.mjs: jobs side by side in tabs of
// their own, everything that must land within a turn done in the page
// (pageLib.mjs), and post-checks over every line of every tab.
//
// The jobs, by point of the chapter's plan (§9.5):
//   play-de, play-esc     1  the whole chapter through the real UI: with the
//                            German help on and "What now?" before each step;
//                            and with Esc in every scene, a save and a load
//                            after each step and extra swaps at every flower
//                            that is awake
//   sweep-*               2  every visible hotspot × every playable body ×
//                            every mind × every verb and item
//   badge-*               3  badge, name, portrait by `c5Swap`
//   lessons-*             4  step 5 with 0 to 3 lessons, lessons while swapped
//   wrong-*                  the wrong tries of the plan's puzzle table
//   hints-*               5  the next step for every reachable state
//   timing-*              5  each scene at its own pace, German help off
//   seam-*, end-*         6  from chapter 4; chapters 1-4 without chapter 5;
//                            the tab closed at the chapter's seams; the last
//                            evening
//   static-*                 past forms in chapter 5's sources (one German per
//                            English text: verify-chapter4 `static-gloss`,
//                            which reads every file of the game)
// Post-checks: every speaker on screen, every text with its German.
//
// C5_JOBS=<part of a name,…> runs only some, C5_SHARD=<k>/<n> every n-th job
// from the k-th, C5_PARALLEL=<n> so many tabs at a time, C5_JOB_MS the limit
// of one job. C5_STEPS=<from>-<to> (steps of STEPS, the first with a `dev`)
// adds a job `play-steps` that plays only these, as C5_MODE says (skip, esc or
// plain; `de` anywhere in it: with the German help).

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC = join(ROOT, 'src/english/');
const SHOT = process.env.SHOT_DIR ?? join(ROOT, 'tests/screenshots');
mkdirSync(SHOT, { recursive: true });
const gameUrl = (dev = null) => {
  const u = new URL(BASE);
  u.searchParams.set('game', 'english');
  u.searchParams.set('dev', dev ?? '');
  return u.toString();
};
const readSrc = (rel) => readFileSync(join(SRC, rel), 'utf8');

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

/** What every tab heard (for the post-checks), and the stretches measured. */
const ALL_LINES = [];
const ALL_TOASTS = [];
const MISSES = [];
const MEASURED = [];
/** A stretch without control, German help off: the plan's goal and its limit (seconds). */
const TIME_WARN = 45;
const TIME_FAIL = 60;

const K = 'player', P = 'peanut', TW = 'twigg', D = 'dad', S = 'numberseven';
/** The minds' names in badge and portrait keys. */
const HEAD = { player: 'kit', peanut: 'peanut', twigg: 'twigg', dad: 'dad', numberseven: 'seven' };
const NAME = { player: 'Kit', peanut: 'Peanut', twigg: 'Mrs Twigg', dad: 'Dad', numberseven: 'Number Seven' };
/** Who changes places by `c5Swap` (the suite's own copy of swap.ts PAIRS). */
const PAIRS = { twigg: [TW, P], dad: [D, S], kit: [K, P] };
/** The mind in body `id` while `swap` holds (the suite's own rule, not the game's mindOf). */
const mindIn = (swap, id) => (swap && PAIRS[swap].includes(id) ? PAIRS[swap].find((x) => x !== id) : id);
const whoOf = (swap, id) => (mindIn(swap, id) === id ? id : `${mindIn(swap, id)}@${id}`);

// ---- the game's texts by chapter -----------------------------------------------------------------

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
  return out.map((p) => p.slice(SRC.length).replace(/\\/g, '/'));
};
/** The files that chapter 5 added; of the others, a part from a `// ---- chapter 5` line on is its own. */
const C5_FILES = [
  'c5.ts', 'swap.ts', 'rooms/kitchen5.ts', 'rooms/classroom5.ts', 'rooms/square.ts', 'rooms/clockroom.ts', 'rooms/canal5.ts', 'rooms/bedroom5.ts',
  'rooms/play5.ts', 'rooms/flower5.ts', 'art/kitchen5.ts', 'art/classroom5.ts', 'art/square.ts', 'art/clockroom.ts', 'art/canal5.ts', 'art/bedroom5.ts', 'art/c5icons.ts',
];
/** The game's own wording: Kit's defaults, names and verbs. */
const SHARED_FILES = ['strings.ts', 'actors.ts', 'index.ts'];
const unesc = (s) =>
  s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, c) => {
    if (c[0] === 'u' && c.length > 1) return String.fromCodePoint(parseInt(c.replace(/[u{}]/g, ''), 16));
    if (c[0] === 'x' && c.length === 3) return String.fromCharCode(parseInt(c.slice(1), 16));
    return { n: '\n', t: '\t' }[c] ?? c;
  });
/** Every t() and kit(ctx, …) text of `rel`: { en, line, re (a run-time template) }. */
const textsOf = (rel) => {
  const src = readSrc(rel), out = [];
  for (const m of src.matchAll(/(?:\bt\(|\bkit\(ctx,)\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3\s*[,)]/gs)) {
    const line = src.slice(0, m.index).split('\n').length;
    if (m[1] === '`' && m[2].includes('${')) {
      const parts = m[2].split(/\$\{[^}]*\}/).map((x) => unesc(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      out.push({ en: m[2].replace(/\$\{[^}]*\}/g, ' '), line, re: new RegExp('^' + parts.join('[\\s\\S]*?') + '$') });
    } else out.push({ en: unesc(m[2]), line, re: null });
  }
  return out;
};
let TEXTS = null;
/** { c5, shared, old: { lit: Map(text → file:line), re: [[RegExp, file:line]] } }. */
function texts() {
  if (TEXTS) return TEXTS;
  const T = Object.fromEntries(['c5', 'shared', 'old'].map((k) => [k, { lit: new Map(), re: [] }]));
  for (const rel of englishFiles()) {
    const from = readSrc(rel).split('\n').findIndex((l) => /^\/\/ ---- chapter 5\b/.test(l));
    for (const x of textsOf(rel)) {
      const kind = C5_FILES.includes(rel) || (from >= 0 && x.line > from && !SHARED_FILES.includes(rel)) ? 'c5' : SHARED_FILES.includes(rel) ? 'shared' : 'old';
      if (x.re) T[kind].re.push([x.re, `${rel}:${x.line}`]);
      else if (!T[kind].lit.has(x.en)) T[kind].lit.set(x.en, `${rel}:${x.line}`);
    }
  }
  return (TEXTS = T);
}
/** Whose text it is: chapter 5's first (also where it says an older line again, like "Toot!"). */
function kindOf(text) {
  const T = texts();
  if (/^\d(-\d){3}$/.test(text)) return { kind: 'c5', where: "the drawer's numbers" }; // (chapter 5's only lock; no words)
  for (const kind of ['c5', 'shared', 'old']) if (T[kind].lit.has(text)) return { kind, where: T[kind].lit.get(text) };
  for (const kind of ['c5', 'shared', 'old']) {
    const hit = T[kind].re.find(([re]) => re.test(text));
    if (hit) return { kind, where: hit[1] };
  }
  return { kind: 'unknown', where: '?' };
}

/** Whether `text` is one of the game's own default answers ("It's nothing special."), wherever it stands. */
const isGeneric = (text) => /^strings\.ts:/.test(texts().shared.lit.get(text) ?? '');

// ---- static: the present tense -----------------------------------------------------------------------

/** The plan's own few lines about what was ("was" and "said", §7). */
const PAST_PLAN = [
  "And I said: that's a funny name.",
  'Aww. The other Mrs Twigg was funny.',
  'Dad! You did it!',
  '… Your arms did it!',
  'I was on your ELEPHANT, Kit! On his HEAD!',
  'Little one. Where was my son?',
  '… I was silver.',
];
const PAST_OK = new Set(PAST_PLAN);
/** Words that only look like a past form (adjectives, nouns, a name). */
const NO_PAST = new Set(['seed', 'locked', 'bored', 'excited', 'united', 'signed', 'bed', 'red', 'need', 'hundred', 'tired', 'closed', 'worried', 'mixed', 'embarrassed', 'speed']);
const pastWords = (text) =>
  (text.match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g) ?? []).filter((w) => {
    const lw = w.toLowerCase();
    return /^(was|were|did|had|said|went|came|saw|got|ate|sang|took|gave|made|told|knew|thought|heard)(n['’]t)?$/.test(lw) ? lw !== 'got' : /ed$/.test(lw) && !NO_PAST.has(lw);
  });
function presentScan(tab) {
  const hits = [];
  let n = 0;
  for (const rel of C5_FILES) {
    for (const x of textsOf(rel)) {
      n++;
      const w = pastWords(x.en);
      if (w.length && !PAST_OK.has(x.en)) hits.push(`src/english/${rel}:${x.line}: ${w.join(', ')} in "${x.en}"`);
    }
  }
  for (const h of hits) console.log(`    ${h}`);
  tab.ok(`present tense: no past form in the ${n} texts of chapter 5's files, but for the ${PAST_OK.size} lines listed`, n > 1000 && hits.length === 0, `${hits.length} hits`);
  const gone = [...PAST_OK].filter((en) => !texts().c5.lit.has(en));
  tab.ok('the list of lines about what was: each is still in the game', gone.length === 0, gone.join(' | '));
}

// ---- in the page: chapter 5's own steps ----------------------------------------------------------------

/** After pageLib, in every page: adds chapter 5's steps to `window.__t`, and
 *  records every stretch without control on the game clock
 *  (`window.__stretches`: a scene, or a dialog without its choices; it ends
 *  when choices come up or the player has been free for 0.4 s). Self-contained. */
function c5Lib() {
  const E = () => window.__engine;
  const T = window.__t;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  window.__stretches = [];
  const watch = () => {
    const e = E();
    if (!window.__lines || !e?.roomScene?.game) return requestAnimationFrame(watch);
    let cur = null, freeAt = 0, last = 0;
    e.roomScene.game.events.on('step', () => {
      const t = window.__clock();
      const free = e.choicesShowing || ((!e.busy || e.interruptible) && !e.dialogMode);
      if (!free) {
        cur ??= { t0: t, line: last, room: e.state.currentRoom };
        cur.t1 = t;
        freeAt = 0;
      } else if (cur) {
        freeAt ||= t;
        if (e.choicesShowing || t - freeAt > 400) {
          window.__stretches.push({ s: (cur.t1 - cur.t0) / 1000, room: cur.room, first: window.__lines.slice(cur.line).find((l) => l.text !== '▼')?.text ?? '' });
          cur = null;
        }
      }
      last = window.__lines.length;
    });
  };
  requestAnimationFrame(watch);

  /** pageLib's act, but a click the engine used up is made again, as a player
   *  would (engine.clickMayAct: one just after a line or choices went acts on
   *  nothing); how often that was is counted in `window.__again`. */
  window.__again = 0;
  const act = T.act;
  T.act = async (verb, item, target, { stamp = false, wait = true, skip = true } = {}) => {
    for (let k = 0; ; k++) {
      const n = E().playerActs;
      const m = T.mark();
      await act(verb, item, target, { stamp, wait: false, skip });
      if (!(await T.until(() => E().playerActs !== n, { ms: 1000 }))) {
        if (k >= 3) throw new Error(`"${verb} ${item ?? ''} → ${target}": four clicks did nothing`);
        window.__again++;
        continue;
      }
      if (wait) await T.must(() => T.settled(true) && !T.fading(), `"${verb} ${item ?? ''} → ${target}": what it started never ended`, { ms: 240000, skip });
      return T.since(m);
    }
  };

  T.c5 = () => (T._c5 ??= import('/src/english/c5.ts'));
  /** Save (F5) and load (F9), with the state before and after. All within the
   *  page: the player's turn after a scene lasts 6 s, and a few round trips to
   *  a busy browser can outlast it (the rest would start between F5 and F9). */
  T.saveTwice = async () => {
    const before = await T.state5();
    await T.saveLoad();
    await T.until(() => T.settled() && !T.fading(), { ms: 5000 });
    await T.wait(350);
    return { before, after: await T.state5() };
  };
  /** Whether a step's end is reached: a flag, `room:<id>`, `item:<Kit's item>`, `swap:<pair|null>`. */
  T.reached = (until) => {
    const s = E().state;
    if (!until) return true;
    if (until.startsWith('room:')) return s.currentRoom === until.slice(5) && E().roomScene.roomDef?.id === until.slice(5);
    if (until.startsWith('item:')) return s.chars.player.inventory.includes(until.slice(5));
    if (until.startsWith('swap:')) return String(s.getFlag('c5Swap') || null) === until.slice(5);
    return !!s.getFlag(until);
  };
  /** What a dialog's choices get: a list (each once, in any order), or 'nose' (Pull! when the big nose is open). */
  const choose = (picks) => {
    const now = T.choices();
    if (picks === 'nose') return E().makeContext().layerObj('giant-open').visible ? 'Pull!' : 'Wait!';
    if (picks === 'any') return now[T._any++ % now.length];
    const i = (picks ?? []).findIndex((x) => now.includes(x));
    if (i < 0) throw new Error(`choices nobody expected: ${now.join(' | ')} (${JSON.stringify(picks ?? null)} left)`);
    return picks.splice(i, 1)[0];
  };
  T._any = 0;
  /** Let what runs play out until `until` is reached and the player has been
   *  free for `free` ms: at its own pace, with its lines skipped (`skip`), or
   *  with Esc `esc` ms into every scene. Its choices get `picks`. */
  T.playOut = async ({ until = null, picks = null, skip = false, esc = 0, free = 450, ms = 240000 } = {}) => {
    const e = E(), t0 = T.now(), w0 = performance.now(), chosen = [];
    let sceneAt = null, freeAt = null, escs = 0;
    if (Array.isArray(picks)) picks = [...picks];
    for (;;) {
      if (T.now() - t0 > ms || performance.now() - w0 > ms * 4 + 60000) {
        throw new Error(`${until ?? 'the end'} never came (${Math.round((T.now() - t0) / 1000)} s): in the ${e.state.currentRoom}, busy ${e.busy}, dialog ${e.dialogMode}, choices ${e.choicesShowing}`);
      }
      const scene = e.busy && !e.interruptible;
      if (e.choicesShowing) {
        sceneAt = freeAt = null;
        if (e.clickMayAct) {
          const c = choose(picks);
          chosen.push(c);
          await T.pick(c);
        }
      } else if (scene || e.dialogMode) {
        freeAt = null;
        sceneAt ??= T.now();
        if (esc && T.now() - sceneAt > esc) {
          if (scene && !e.dialogMode && !e.skipping && !e.menuOpen) {
            T.key('Escape');
            escs++;
          } else T.skip();
        } else if (skip) T.skip();
      } else if (!e.busy && e.clickMayAct && !T.fading()) {
        sceneAt = null;
        if (T.reached(until)) {
          freeAt ??= T.now();
          if (T.now() - freeAt >= free) return { chosen, escs };
        } else freeAt = null;
      }
      await raf();
    }
  };
  /** One step of the chapter through the real UI: play `as`, then `do`
   *  [verb, item, hotspot] or `combine` [item, item], then playOut. Neither:
   *  the rest of a turn, which starts by itself. */
  T.step = async (st, how = {}) => {
    if (st.as && E().state.activeChar !== st.as) await T.switchTo(st.as, { quiet: 300 });
    const m = T.mark();
    if (st.do) await T.act(st.do[0], st.do[1], st.do[2], { wait: false, skip: !!(how.skip || how.esc) });
    if (st.combine) {
      await T.verb('use');
      await T.slot(st.combine[0]);
      await T.slot(st.combine[1]);
    }
    const r = await T.playOut({ until: st.until, picks: st.picks, ...how });
    return { ...r, ...T.since(m) };
  };
  /** The picture and the state, for comparing with a step's row or a loaded save. */
  T.state5 = async () => {
    const e = E(), s = e.state, rs = e.roomScene, c5 = await T.c5();
    const on = [...rs.actors].filter(([, a]) => a.x > -100 && a.sprite.visible && a.def.textureSet !== 'voice');
    const BODIES = ['player', 'peanut', 'twigg', 'dad', 'numberseven'];
    const next = c5.c5GoalLines(s);
    return {
      room: s.currentRoom, shown: rs.roomDef.id, active: s.activeChar, party: [...s.party],
      items: Object.fromEntries(s.party.map((p) => [p, [...s.chars[p].inventory].sort()])),
      swap: s.getFlag('c5Swap') || null, row: next.row?.id ?? null, hint: next.wanda,
      flags: Object.fromEntries(Object.entries(s.flags).filter(([k, x]) => /^(c5|chapter5|once:c5|scarfOn)/.test(k) && x).sort()),
      pos: Object.fromEntries(on.map(([id, a]) => [id, [Math.round(a.x / 5) * 5, Math.round(a.y / 5) * 5]]).sort()),
      layers: rs.roomDef.layers.filter((l) => l.id && !/anim|cloud|bus|light|leaf|bird|pigeon|glit|mote|breath|eye/.test(l.id)).map((l) => { const o = e.makeContext().layerObj(l.id); return o?.visible && o.alpha > 0.5 ? l.id : null; }).filter(Boolean),
      badges: Object.fromEntries(on.filter(([id]) => BODIES.includes(id)).map(([id, a]) => [id, a.badge?.visible === false && !a.speech ? null : (a.badge?.texture.key ?? null)])),
      names: Object.fromEntries(s.party.map((p) => [p, e.actors[p]?.name])),
      strip: T.strip().visible,
      pics: e.uiScene.portraitPictures().map((p) => [p.id, p.key, p.badge ?? null]),
      music: window.__audio?.debug?.().currentMusic ?? window.__audio?.currentMusic ?? null,
      misses: [...(e.glossMisses ?? [])],
    };
  };
  /** Set flags where we stand, as if the story had come here (and redraw). */
  T.setFlags = async (flags) => {
    const e = E();
    for (const [k, v] of Object.entries(flags)) e.state.setFlag(k, v);
    e.events.emit('party');
    await e.makeContext().repaint();
    await T.wait(120);
  };
}

// ---- in the page: the sweep ---------------------------------------------------------------------------------

/** After c5Lib: `T.sweep5`. Self-contained. */
function sweepLib5() {
  const E = () => window.__engine;
  const T = window.__t;
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const VERBS = ['lookat', 'talkto', 'use', 'pickup', 'open', 'push', 'close', 'pull', 'give'];
  /** What a save must bring back: the story, not what has been said once. */
  const print = () => {
    const s = E().state;
    return JSON.stringify([s.currentRoom, s.activeChar, s.party, s.party.map((p) => s.chars[p].inventory), Object.entries(s.flags).filter(([k, v]) => /^(c5|chapter5|scarfOn|tieOn)/.test(k) && k !== 'c5Heard' && v).sort()]);
  };
  const calm = () => T.must(() => T.settled() && !T.fading(), 'the scene before never ended', { ms: 120000, skip: true });
  /** Skip a line as soon as its speaker's place has been read. */
  const skipFast = () => {
    const e = E(), last = window.__lines[window.__lines.length - 1];
    if (last && window.__frame() - last.frame < 3) return;
    if (e.busy && !e.interruptible) e.events.emit('skipLine');
  };
  /** Run one interaction and let it play out; what was heard. */
  const run = async (h, verb, item) => {
    const e = E(), rs = e.roomScene, m = T.mark(), c0 = window.__clock();
    let over = false, err = null, picks = 0, lastPick = '';
    const cuts = [m.lines]; // (a stretch ends at a choice)
    const p = rs.performVerb(h, verb, item ?? undefined).then(() => (over = true), (x) => { over = true; err = String(x?.stack ?? x); });
    const heard = [];
    while (!over || !T.settled() || T.fading()) {
      if (window.__clock() - c0 > 150000) return { hang: true, texts: T.lines(m.lines).map((l) => l.text), err };
      if (e.choicesShowing) {
        if (e.clickMayAct) {
          const now = T.choices();
          for (const c of now) if (!heard.includes(c)) heard.push(c);
          lastPick = now[picks++ % now.length];
          cuts.push(window.__lines.length);
          await T.pick(lastPick);
        }
      } else skipFast();
      await raf();
    }
    void p;
    const r = T.since(m);
    const lines = r.lines.filter((l) => l.text !== '▼');
    return {
      err, texts: [...lines.map((l) => l.text), ...r.toasts.map((x) => x.text), ...heard],
      secs: Math.max(...cuts.map((c, i) => window.__lines.slice(c, cuts[i + 1]).filter((l) => l.text !== '▼').reduce((n, l) => n + e.lineTime(l.text, null), 0))) / 1000,
      whos: lines.map((l) => l.who),
    };
  };
  /**
   * Every visible hotspot as the active member: each verb and each item of
   * its inventory. An own answer is played (the same script once per state;
   * one that gives another answer each time, until they repeat); what is only
   * the default is reported, not played — but the first of each verb.
   * `verbs`: only these; `click`: Look at each hotspot with a real click.
   * After an interaction that moved the story the quick save is loaded, or,
   * where the story moves on by itself (`again`), the scene opened anew.
   */
  T.sweep5 = async ({ verbs = VERBS, click = false, again = null } = {}) => {
    const e = E(), c5 = await T.c5();
    const reopen = async () => {
      if (again) await T.jump(again, { quiet: 0 });
      else {
        const old = e.state;
        T.key('F9');
        await T.must(() => e.state !== old, 'F9 loaded nothing', { ms: 15000 });
        await T.must(() => e.roomScene.roomDef?.id === e.state.currentRoom && !T.fading(), 'the loaded room never came', { ms: 30000 });
      }
      await calm();
    };
    await calm();
    if (!again) {
      const n = e.listSaves()[0]?.when ?? null;
      T.key('F5');
      await T.must(() => (e.listSaves()[0]?.when ?? null) !== n, 'F5 saved nothing', { ms: 3000 });
    }
    const start = print(), me = e.state.activeChar;
    const out = { room: e.state.currentRoom, who: c5.whoKey(e.state, me), hotspots: [], rows: [], played: 0, reopened: 0, noSpot: [] };
    const shown = () => e.roomScene.roomDef.hotspots.filter((h) => !h.visible || h.visible(e.state));
    const ids = shown().map((h) => h.id);
    const done = new Set(), defaults = new Set();
    for (const id of ids) {
      out.hotspots.push(id);
      const items = [...e.state.inventory];
      for (const [verb, item] of [...verbs.map((v) => [v, null]), ...items.map((i) => ['use', i])]) {
        await calm();
        if (print() !== start) {
          await reopen();
          out.reopened++;
          if (print() !== start) throw new Error(`the scene did not come back as it was: ${print()} / ${start}`);
        }
        const rs = e.roomScene, h = shown().find((x) => x.id === id);
        if (!h) {
          out.rows.push({ id, verb, item, gone: true });
          break;
        }
        if (verb === verbs[0] && !item && !T.spot(id)) out.noSpot.push(id);
        const own = item ? (h.onItem?.use?.[item] ?? h.onItem?.give?.[item]) : h.on?.[verb];
        if (own === undefined) {
          const key = item ? 'noEffect' : verb;
          const text = item ? e.strings.noEffect : e.strings.defaultResponses[verb];
          out.rows.push({ id, verb, item, def: text });
          if (defaults.has(key)) continue;
          defaults.add(key);
        } else if (typeof own === 'function') {
          if (done.has(own)) continue;
          done.add(own);
        }
        // Beside it already, so that only the first verb walks.
        const real = click && verb === verbs[0] && !item && !!T.spot(id);
        if (h.walkTo && !real) {
          const a = rs.actors.get(me);
          if (Math.hypot(a.x - h.walkTo.x, a.y - h.walkTo.y) > 4) e.makeContext().place(me, h.walkTo.x, h.walkTo.y);
        }
        const turns = typeof own === 'function' && /answers\[n\]/.test(String(own)) ? 6 : 1;
        const seen = new Set();
        for (let k = 0; k < turns; k++) {
          let r;
          if (real) {
            const x = await T.act(verb, null, id);
            const lines = x.lines.filter((l) => l.text !== '▼');
            r = { texts: [...lines.map((l) => l.text), ...x.toasts.map((y) => y.text)], secs: 0, whos: lines.map((l) => l.who) };
          } else r = await run(h, verb, item);
          out.played++;
          const changed = print() !== start;
          if (own !== undefined || !out.rows[out.rows.length - 1]?.def || r.err || r.hang) out.rows.push({ id, verb, item, own: own !== undefined, changed, ...r });
          else out.rows[out.rows.length - 1].said = r.texts;
          const t = r.texts.join('|');
          if (r.hang || changed || seen.has(t)) break;
          seen.add(t);
        }
        if (out.rows[out.rows.length - 1].hang) return out;
      }
    }
    await calm();
    if (print() !== start) await reopen();
    return out;
  };
}

// ---- a tab ----------------------------------------------------------------------------------------------------

let browser = null, launching = null;
async function liveBrowser() {
  if (browser?.isConnected()) return browser;
  launching ??= (async () => {
    if (browser) console.log('  (note: the browser went away; a new one is launched for the jobs still to run)');
    browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
    return browser;
  })().finally(() => (launching = null));
  return launching;
}

/** A job's tab: a browser context of its own (no saves, no settings). */
async function newTab(name) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  const page = await context.newPage();
  await page.addInitScript(pageLib, '^(c5|chapter5Done$|once:c5)');
  await page.addInitScript(c5Lib);
  await page.addInitScript(sweepLib5);
  const tab = { name, page, errors: [], crashed: false, pages: [] };
  page.on('pageerror', (e) => tab.errors.push(e.message));
  page.on('console', (m) => {
    const text = m.text();
    if (m.type() === 'error' || (m.type() === 'warning' && /^(lang\.ts|say4|say5|voiceAt)/.test(text))) tab.errors.push(text);
  });
  page.on('crash', () => (tab.crashed = true));
  const ev = (fn, arg) => evaluateSafe(page, fn, arg);
  const gather = async () => {
    const d = await ev(() => ({ lines: window.__lines ?? [], toasts: window.__toasts ?? [], misses: [...(window.__engine?.glossMisses ?? [])], again: window.__again ?? 0 })).catch(() => null);
    if (d) tab.pages.push(d);
  };
  // C5_BEAT=<s>: what the page does, every so often (for a job that hangs).
  if (Number(process.env.C5_BEAT) > 0) {
    const beat = () =>
      ev(() => { const e = window.__engine; return { game: Math.round((e?.gameTime ?? 0) / 1000), fps: Math.round(e?.roomScene?.game.loop.actualFps ?? 0), heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), room: e?.state?.currentRoom, busy: e?.busy, dialog: e?.dialogMode, verb: e?.selectedVerb, item: e?.pendingItem, menu: e?.menuOpen, last: window.__heard?.at(-1) }; }).then((x) => console.log(`    ~ [${name}] ${JSON.stringify(x)}`), (err) => console.log(`    ~ [${name}] no answer: ${err.message.split('\n')[0]}`));
    tab.beat = setInterval(beat, 1000 * Number(process.env.C5_BEAT));
  }
  Object.assign(tab, {
    ev, gather,
    ok: (label, good, extra = '') => check(`[${name}] ${label}`, good, extra),
    warn: (label, extra = '') => warn(`[${name}] ${label}`, extra),
    /** Open the game in developer scene `dev` (the title's click included) and play its opening out. */
    async start(dev, { quiet = 1200, skip = true, de = false } = {}) {
      if (tab.up) await gather();
      for (let k = 0; k < 3; k++) {
        await page.goto(gameUrl(dev), { timeout: 90000 });
        if (!(await page.waitForSelector('canvas', { timeout: 90000 }).catch(() => null))) continue;
        await page.waitForTimeout(2500);
        const box = await page.locator('canvas').boundingBox();
        for (let i = 0; i < 24 && !(await ev(() => !!window.__engine?.roomScene?.roomDef && !!window.__lines).catch(() => false)); i++) {
          if (i % 6 === 0) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          await page.waitForTimeout(800);
        }
        if (!(await ev(() => !!window.__lines).catch(() => false))) continue;
        tab.up = true;
        if (de) await ev(() => window.__engine.setGloss(true));
        if (quiet) await ev(({ quiet, skip }) => window.__t.quiet(quiet, { skip }), { quiet, skip });
        return;
      }
      throw new Error(`the game never started at ${gameUrl(dev)}`);
    },
    jump: (def, opts) => ev(({ def, opts }) => window.__t.jump(def, opts), { def, opts }),
    /** (`save`: a save and a load right after it, `r.saved`.) */
    step: (st, how, save = false) =>
      ev(async ({ st, how, save }) => {
        const r = await window.__t.step(st, how);
        return save ? { ...r, saved: await window.__t.saveTwice() } : r;
      }, { st, how, save }),
    state: () => ev(() => window.__t.state5()),
    act: (verb, item, target, opts) => ev(({ a, o }) => window.__t.act(...a, o), { a: [verb, item, target], o: opts }),
    playOut: (how) => ev((how) => window.__t.playOut(how), how),
    switchTo: (id, opts) => ev(({ id, opts }) => window.__t.switchTo(id, opts), { id, opts }),
    as: async (id) => (await ev(() => window.__engine.state.activeChar)) !== id && tab.switchTo(id, { quiet: 300 }),
    setFlags: (f) => ev((f) => window.__t.setFlags(f), f),
    saveLoad: (opts = {}) => ev((o) => window.__t.saveLoad(o), opts),
    quiet: (ms = 600) => ev((ms) => window.__t.quiet(ms), ms),
    shot: (label) => page.screenshot({ path: join(SHOT, `chapter5-${name}-${label}.png`) }).catch(() => {}),
    async close() {
      clearInterval(tab.beat);
      if (!tab.crashed) await gather();
      for (const p of tab.pages) {
        ALL_LINES.push(...p.lines.map((l) => ({ ...l, job: name })));
        ALL_TOASTS.push(...p.toasts.map((l) => ({ ...l, job: name })));
        for (const m of p.misses) MISSES.push(`[${name}] ${m}`);
      }
      const again = tab.pages.reduce((n, p) => n + p.again, 0);
      if (again) console.log(`    [${name}] ${again} clicks did nothing and were made again`);
      tab.ok('no page errors', tab.errors.length === 0, tab.errors.slice(0, 5).join(' | '));
      await context.close().catch(() => {});
    },
  });
  return tab;
}

const said = (r) => r.lines.filter((l) => l.text !== '▼').map((l) => l.text);
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const same = (x, y) => JSON.stringify(sorted(x)) === JSON.stringify(sorted(y));

// ---- the chapter, step by step -------------------------------------------------------------------------------------

const KPT = [K, P, TW], KDS = [K, D, S], KP = [K, P];
const DTP = ['duster', 'ticket', 'pointer5'];
/**
 * The steps in the plan's order. `as`: the member the player plays; `do`:
 * [verb, item, hotspot] (or `combine`); none: the rest of a turn, which
 * starts by itself; `until`: what its end sets; `picks`: dialog choices.
 * Then what must be true: the room, the party, the swap, Kit's items, the
 * next hint (`row`), the music. `s`: its longest stretch without control as
 * measured (timing-*). `flower`: an awake flower is here now (play-esc
 * swaps there and back).
 */
const STEPS = [
  { id: 'A1', dev: 'c4-end', name: 'the stairs: Tuesday morning', do: ['use', null, 'stairs'], until: 'c5Started', room: 'kitchen', party: [K], kit: [], row: 'A1', music: 'c5-morning' },
  { id: 'A2', name: 'the first sneeze', do: ['talkto', null, 'c5twigg'], until: 'c5Swapped', room: 'kitchen', party: KPT, swap: 'twigg', kit: [], row: 'A3a' },
  { id: 'A3a', dev: 'c5-kitchen-swapped', name: 'the duster', do: ['pickup', null, 'duster5'], until: 'item:duster', room: 'kitchen', party: KPT, swap: 'twigg', kit: ['duster'], row: 'A3b' },
  { id: 'A3', name: 'tickle, oops', do: ['use', 'duster', 'flower5'], until: 'c5KitchenAsleep', room: 'kitchen', party: KPT, swap: 'twigg', kit: ['duster'], row: 'A4' },
  { id: 'B1', name: 'the class (c5Bus)', until: 'room:classroom', room: 'classroom', party: KPT, swap: 'twigg', kit: ['duster'], row: 'B2a', music: 'c5-morning' },
  { id: 'B2', dev: 'c5-class', as: P, name: 'chalk and trunk', do: ['use', null, 'chalk5'], until: 'c5Board', room: 'classroom', party: KPT, swap: 'twigg', active: P, kit: ['duster'], row: 'B2b' },
  { id: 'B3', as: K, name: 'the drawer', do: ['open', null, 'drawer5'], picks: ['7-7-7-7'], until: 'c5Drawer', room: 'classroom', party: KPT, swap: 'twigg', kit: ['duster', 'ticket'], row: 'B4' },
  { id: 'B4', dev: 'c5-class-drawer', as: K, name: 'chalk dust', do: ['use', null, 'rubbers5'], until: 'c5Signed', room: 'classroom', party: KPT, kit: ['duster', 'ticket'], row: 'B5' },
  { id: 'B5', as: K, name: 'the pointer', do: ['pickup', null, 'pointer5'], until: 'item:pointer5', room: 'classroom', party: KPT, kit: DTP, row: 'B6' },
  { id: 'C1', name: 'the square (c5ToBen)', until: 'room:square', room: 'square', party: KPT, kit: DTP, row: 'C1', music: 'c5-square' },
  { id: 'C1b', dev: 'c5-square-new', as: K, name: 'Mrs Twigg says no', do: ['talkto', null, 'c5twigg'], until: 'c5Refused', room: 'square', party: KPT, kit: DTP, row: 'C2a', flower: true },
  { id: 'C2a', dev: 'c5-square', as: K, name: 'tickle', do: ['use', 'duster', 'flower5'], until: 'swap:twigg', room: 'square', party: KPT, swap: 'twigg', kit: DTP, row: 'C2b', flower: true },
  { id: 'C2', as: TW, name: 'what does a teacher say?', do: ['talkto', null, 'guard'], until: 'c5GuardAsked', room: 'square', party: KPT, swap: 'twigg', active: TW, kit: DTP, row: 'C5a', flower: true },
  { id: 'C3', as: TW, name: 'the wrong lesson', do: ['talkto', null, 'bellows5'], room: 'square', party: KPT, swap: 'twigg', active: TW, kit: DTP, row: 'C5a', flower: true },
  { id: 'C5a', as: K, name: 'change back', do: ['use', 'duster', 'flower5'], until: 'swap:null', room: 'square', party: KPT, kit: DTP, row: 'C5b', flower: true },
  { id: 'L1', as: K, name: "Let's run!", do: ['talkto', null, 'classmates5'], until: 'c5Lesson1', room: 'square', party: KPT, kit: DTP, row: 'C5b', flower: true },
  { id: 'L2', as: K, name: 'the bench', do: ['use', null, 'bench'], until: 'c5Lesson2', room: 'square', party: KPT, kit: DTP, row: 'C5b', flower: true },
  { id: 'L3', as: K, name: 'what page?', do: ['talkto', null, 'c5twigg'], until: 'c5Lesson3', room: 'square', party: KPT, kit: DTP, row: 'C5c', flower: true },
  { id: 'C5c', dev: 'c5-lessons', as: K, name: 'tickle again', do: ['use', 'duster', 'flower5'], until: 'swap:twigg', room: 'square', party: KPT, swap: 'twigg', kit: DTP, row: 'C5d', flower: true },
  { id: 'C4', as: TW, name: 'the teacher lesson', do: ['talkto', null, 'guard'], until: 'c5In', room: 'square', party: KPT, swap: 'twigg', active: TW, kit: DTP, row: 'D0' },
  { id: 'D1', dev: 'c5-square-in', as: K, name: 'up: where am I?', do: ['use', null, 'gate'], until: 'room:clockroom', room: 'clockroom', party: [K], kit: ['duster', 'pointer5'], row: 'D0', music: 'c5-clock' },
  { id: 'D2', name: 'Dad is a mouse (c5DadSneeze)', until: 'c5DadSwap', room: 'clockroom', party: KDS, swap: 'dad', kit: ['duster', 'pointer5'], row: 'D3b', flower: true },
  { id: 'D3', dev: 'c5-clock-swapped', as: S, name: 'the clock mice', do: ['use', null, 'clockmice'], until: 'c5MiceTold', room: 'clockroom', party: KDS, swap: 'dad', active: S, kit: ['duster', 'pointer5'], items: { [S]: ['cheese5'] }, row: 'D4' },
  { id: 'D4', name: 'only squeaks (c5Squeak)', until: 'once:c5Squeaks', room: 'clockroom', party: KDS, swap: 'dad', active: S, kit: ['duster', 'pointer5'], row: 'D4' },
  { id: 'D5', as: K, name: 'the news', do: ['use', 'duster', 'flower5'], until: 'c5Told', room: 'clockroom', party: KDS, kit: ['duster', 'pointer5'], row: 'D6a' },
  { id: 'D5b', name: 'the lever (c5Lever)', until: 'once:c5LeverTold', room: 'clockroom', party: KDS, kit: ['duster', 'pointer5'], row: 'D6a', flower: true },
  { id: 'D6a', dev: 'c5-lever', as: S, name: 'the cheese to Kit', do: ['give', 'cheese5', 'c5player'], until: 'item:cheese5', room: 'clockroom', party: KDS, active: S, kit: ['duster', 'pointer5', 'cheese5'], row: 'D6b', flower: true },
  { id: 'D6b', as: K, name: 'cheese on the pointer', combine: ['cheese5', 'pointer5'], until: 'item:cheesepointer', room: 'clockroom', party: KDS, kit: ['duster', 'cheesepointer'], row: 'D6c', flower: true },
  { id: 'D6c', as: K, name: 'mix them', do: ['use', 'duster', 'flower5'], until: 'swap:dad', room: 'clockroom', party: KDS, swap: 'dad', kit: ['duster', 'cheesepointer'], row: 'D6d', flower: true },
  { id: 'D6', as: K, name: 'the lever', do: ['use', 'cheesepointer', 'lever'], until: 'c5LeverDone', room: 'clockroom', party: KP, kit: ['duster'], row: 'E1' },
  { id: 'E1', name: 'too short (c5Nose)', until: 'c5NoseSeen', room: 'clockroom', party: KP, kit: ['duster'], row: 'E2' },
  { id: 'E2', dev: 'c5-sniff', as: P, name: 'sniff!', do: ['use', null, 'vinenose'], until: 'c5Sniffed', room: 'clockroom', party: KP, active: P, kit: ['duster'], row: 'E3', music: 'c5-clock' },
  { id: 'E3', dev: 'c5-nose', as: P, name: "twelve o'clock", do: ['use', null, 'bignose'], picks: 'nose', until: 'c5CapsuleOut', room: 'clockroom', party: KP, active: null, kit: ['duster', 'capsule5'], row: 'E4' },
  { id: 'E4', name: 'the last sneeze (c5Last)', until: 'room:canal', room: 'canal', party: KP, kit: ['duster', 'capsule5'], row: 'F2a', music: 'c5-canal' },
  { id: 'F1', name: 'they come in twos (c5Evening)', until: 'once:c5Canal', room: 'canal', party: KP, kit: ['duster', 'capsule5'], row: 'F2a' },
  { id: 'F2a', dev: 'c5-evening', as: K, name: 'the capsule', do: ['use', 'capsule5', 'path5'], until: 'c5CapsuleDown', room: 'canal', party: KP, kit: ['duster'], row: 'F2b' },
  { id: 'F2b', as: K, name: 'the can', do: ['pickup', null, 'can5'], until: 'item:can5', room: 'canal', party: KP, kit: ['duster', 'can5'], row: 'F2c' },
  { id: 'F2', as: K, name: 'one drop', do: ['use', 'can5', 'capsule5'], until: 'c5Mum', room: 'canal', party: KP, kit: ['duster'], row: 'F4' },
  { id: 'F3', name: 'nobody understands her (c5Mum)', until: 'once:c5MumAsks', room: 'canal', party: KP, kit: ['duster'], row: 'F4' },
  { id: 'F4', dev: 'c5-mum', as: K, name: 'Kit is Peanut', do: ['use', 'duster', 'flower5'], until: 'c5KitSwap', room: 'canal', party: KP, swap: 'kit', active: P, kit: ['duster'], row: 'F5' },
  { id: 'F5', dev: 'c5-kit-swapped', as: P, name: 'the talk with Mum', do: ['talkto', null, 'mama5'], picks: ["He's strong.", "He's happy.", 'He can read.', "I'm his family."], until: 'c5Friend', room: 'canal', party: KP, swap: 'kit', active: P, kit: ['duster'], row: null },
  { id: 'G1', name: 'the boat (c5Back)', until: 'c5Back', room: 'canal', party: [K], kit: ['duster', 'scarf5'], row: null, music: 'c5-goodbye' },
  { id: 'G2', dev: 'c5-scarf', as: K, name: 'the scarf', do: ['give', 'scarf5', 'c5peanut'], until: 'c5Scarf', room: 'canal', party: [K], kit: ['duster'], row: null },
  { id: 'G3', name: 'the last word (c5Bye)', picks: ['Bye, Peanut!', 'See you soon!', 'Toot.'], until: 'c5Goodbye', room: 'canal', party: [K], kit: [], row: null, music: 'c5-goodbye' },
  { id: 'H1', name: 'rule number eight (c5Monday)', until: 'room:classroom', room: 'classroom', party: [K], kit: [], row: null },
  { id: 'H2', name: 'the postcard (c5Home)', until: 'chapter5Done', room: 'bedroom', party: [K], kit: [], row: null, music: 'c5-goodbye' },
  { id: 'end', dev: 'c5-end', name: 'the open room', do: ['lookat', null, 'postcard5'], room: 'bedroom', party: [K], kit: [], row: null },
];
/** The longest stretch of each step as measured (seconds of game time). */
const TIMING = {
  A1: 44.4, A2: 44.6, A3a: 10.9, A3: 40.9, B1: 43.7, B2: 23.6, B3: 34.2, B4: 34, B5: 11.5, C1: 16.9, C1b: 28.8, C2a: 13.5, C2: 32.7,
  C3: 15.3, C5a: 11.2, L1: 15.6, L2: 19.7, L3: 16.4, C5c: 6.3, C4: 28.8, D1: 30, D2: 32.6, D3: 36.9, D4: 20.5, D5: 28, D5b: 36.6,
  D6a: 5.8, D6b: 8.1, D6c: 17, D6: 40.1, E1: 27.5, E2: 27.4, E3: 19.8, E4: 27.4, F1: 20.2, F2a: 7.9, F2b: 7.1, F2: 24.2, F3: 21.4,
  F4: 25.9, F5: 43.8, G1: 31, G2: 26.5, G3: 28.4, H1: 27.3, H2: 28.1, end: 12.7,
};
const stepAt = (id) => {
  const i = STEPS.findIndex((s) => s.id === id);
  if (i < 0) throw new Error(`no step ${id}`);
  return i;
};

/** Badge, name and portrait of everybody here, by the suite's own rule (§1.2). Returns what is wrong. */
function looksWrong(s, swap = s.swap) {
  const bad = [];
  if (s.swap !== (swap ?? null)) bad.push(`c5Swap ${s.swap}, not ${swap}`);
  for (const id of new Set([...Object.keys(s.badges), ...s.party])) {
    const mind = mindIn(swap, id);
    const badge = mind === id ? null : 'badge-' + HEAD[mind];
    if (id in s.badges && s.badges[id] !== badge) bad.push(`the badge over ${NAME[id]} is ${s.badges[id]}, not ${badge}`);
    if (!s.party.includes(id)) continue;
    const name = mind === id ? NAME[id] : `${NAME[id]} (${NAME[mind]})`;
    if (s.names[id] !== name) bad.push(`${NAME[id]} is called "${s.names[id]}", not "${name}"`);
    if (s.party.length < 2) continue;
    const pic = s.pics.find((p) => p[0] === id);
    if (pic?.[1] !== 'portrait-' + HEAD[id] || pic?.[2] !== badge) bad.push(`the portrait of ${NAME[id]}: ${pic?.[1]} with ${pic?.[2]}, not portrait-${HEAD[id]} with ${badge}`);
  }
  if (s.strip !== s.party.length > 1) bad.push(`the portrait strip is ${s.strip ? 'there' : 'not there'} with a party of ${s.party.length}`);
  return bad;
}
/** What is not as step `st` leaves it. */
function stepWrong(st, s) {
  const bad = looksWrong(s, st.swap ?? null);
  if (s.room !== st.room || s.shown !== st.room) bad.push(`the room is ${s.room}/${s.shown}`);
  if (!same(s.party, st.party)) bad.push(`the party is ${s.party}`);
  if (st.active !== null && s.active !== (st.active ?? K)) bad.push(`${s.active} is active`);
  if (!same(s.items[K], [...st.kit].sort())) bad.push(`Kit has ${s.items[K]}, not ${st.kit}`);
  for (const [id, list] of Object.entries(st.items ?? {})) if (!same(s.items[id], list)) bad.push(`${id} has ${s.items[id]}, not ${list}`);
  if (s.row !== st.row) bad.push(`the next hint is ${s.row}, not ${st.row}`);
  if (st.music && s.music !== st.music) bad.push(`the music is ${s.music}`);
  if (s.misses.length) bad.push(`no German for ${s.misses}`);
  return bad;
}

/** Layers whose picture is only a frame of an animation when it is read. */
const FLICKER = /^(bubbles|steam|beams5|tv5\d|splash5\d|paperball)$/;
const settledLayers = (l) => [...new Set(l.filter((id) => !FLICKER.test(id)).map((id) => id.replace(/-?(awake|asleep|blink)\d?$/, '')))];
/** What differs between two states (a save and its load, before and after two swaps); `but`: not these. */
const differs = (a, b, but = []) =>
  Object.keys(a)
    .filter((k) => !but.includes(k) && !(k === 'layers' ? same(settledLayers(a[k]), settledLayers(b[k])) : same(a[k], b[k])))
    .map((k) => `${k}: ${JSON.stringify(a[k])} -> ${JSON.stringify(b[k])}`);

/** Esc comes this many ms into a scene. */
const ESC_MS = 700;

/** Play STEPS from `from` to `to` in one go. `mode`: 'skip' (lines skipped), 'esc' or 'plain'. */
/** The beats that come once, by the step they come in. */
const ONCE_AT = { 'once:c5Morning': 'A1', 'once:c5RuleEight': 'H1', 'once:c5TheEnd': 'H2', 'once:c5Square': 'C1', 'once:c5SquareSwap': 'C2a', 'once:c5CuckooJob': 'C3', 'once:c5UpHere': 'D1', 'once:c5Squeaks': 'D4', 'once:c5LeverTold': 'D5b', 'once:c5Canal': 'F1', 'once:c5MumAsks': 'F3' };
async function playSteps(tab, { from = 'A1', to = 'end', mode = 'skip', de = false, hints = false, saves = false, swaps = false, timed = false } = {}) {
  const a = stepAt(from), b = stepAt(to), first = STEPS[a];
  const how = { skip: mode === 'skip', esc: mode === 'esc' ? ESC_MS : 0 };
  await tab.start(first.dev, { de });
  // A dev scene counts every beat that comes once as told: those still to come here are told again.
  await tab.ev((ks) => ks.forEach((k) => window.__engine.state.setFlag(k, false)), Object.keys(ONCE_AT).filter((k) => stepAt(ONCE_AT[k]) >= a));
  for (let i = a; i <= b; i++) {
    const st = STEPS[i];
    if (hints && (st.do || st.combine) && (await tab.ev(() => window.__engine.state.party.length)) > 1) {
      const h = await tab.ev(async () => {
        const r = await window.__t.hint();
        await window.__t.quiet(200);
        return { took: r.took, lines: r.lines.map((l) => l.text).filter((x) => x !== '▼') };
      });
      const before = await tab.state();
      if (before.flags.c5Started && before.row) tab.ok(`${st.id}: a click on the active one's portrait says what comes next`, h.took && h.lines.length === 1 && kindOf(h.lines[0]).kind === 'c5', h.lines.join(' | ') || 'nothing');
      else if (before.flags.c5Started) tab.ok(`${st.id}: no hint is due, and the portrait click says nothing`, h.lines.length === 0, h.lines.join(' | '));
    }
    const m = await tab.ev(() => window.__stretches.length);
    const save = saves && st.id !== 'end';
    let r;
    try {
      r = await tab.step({ as: st.as, do: st.do, combine: st.combine, until: st.until, picks: st.picks }, how, save);
    } catch (err) {
      throw new Error(`step ${st.id} (${st.name}): ${err.message.split('\n')[0]}`);
    }
    const s = r.saved?.before ?? (await tab.state());
    const bad = stepWrong(st, s);
    tab.ok(`${st.id} ${st.name}`, bad.length === 0, bad.join('; '));
    if (mode === 'esc' && !r.escs && !st.picks && (r.lines.length > 2 || !st.do)) // (Esc ends no dialog)
      tab.ok(`${st.id}: Esc was pressed in its scene`, false, `${r.lines.length} lines and no Esc`);
    if (timed) {
      await tab.quiet(500);
      const all = await tab.ev((m) => window.__stretches.slice(m), m);
      const long = all.reduce((x, y) => (y.s > (x?.s ?? 0) ? y : x), null);
      stretch(tab, st.id, st.name, long);
    }
    if (save) sameSaved(tab, `${st.id}`, r.saved, st.id === 'F2' ? ['music'] : []); // (F2 is silent until F3 begins; a load starts the canal's music)
    if (swaps && st.flower) await swapTwice(tab, st, saves);
  }
}

/** One measured stretch: a row of the TIMING table. */
function stretch(tab, id, name, x) {
  const got = x?.s ?? 0, want = TIMING[id];
  MEASURED.push({ id, name, got, want });
  tab.ok(`timing ${id}: at most ${TIME_FAIL} s without control`, got > 0 && got <= TIME_FAIL, `${got.toFixed(1)} s from "${(x?.first ?? '').replace(/\n/g, ' ').slice(0, 40)}"`);
  if (got > TIME_WARN + 0.05) tab.warn(`timing ${id} (${name}): ${got.toFixed(1)} s, over the plan's ${TIME_WARN} s`);
  if (want !== undefined && Math.abs(got - want) > Math.max(1.5, want * 0.15)) tab.warn(`timing ${id} (${name}): ${got.toFixed(1)} s, the table says ${want} s`);
}

/** What a save (F5) and a load (F9) left (`T.saveTwice`): the same state and the same picture. */
function sameSaved(tab, label, saved, but = []) {
  const d = differs(saved.before, saved.after, but);
  tab.ok(`${label}: a save and a load give the same state and picture`, d.length === 0, d.join('; '));
}

/** Two sneezes of the flower that is awake: changed after the first, all as before after the second. */
async function swapTwice(tab, st, saves) {
  const s0 = await tab.state();
  const pair = s0.room === 'square' ? 'twigg' : 'dad';
  const how = { esc: ESC_MS };
  for (const want of [s0.swap ? null : pair, s0.swap]) {
    const save = saves && want !== s0.swap;
    const r = await tab.step({ as: K, do: ['use', 'duster', 'flower5'], until: `swap:${want}` }, how, save);
    const s = r.saved?.before ?? (await tab.state());
    const bad = looksWrong(s, want);
    if (!same(s.party, s0.party)) bad.push(`the party is ${s.party}`);
    tab.ok(`after ${st.id}, an extra sneeze: ${want ? `${PAIRS[want].map((x) => NAME[x]).join(' and ')} change places` : 'everybody at home'}`, bad.length === 0, bad.join('; '));
    if (save) sameSaved(tab, `after ${st.id}, swapped`, r.saved);
  }
  // (The pair stands by the flower now, and Kit plays.)
  // (What is said only the first time leaves its key: not a change.)
  const plain = (s) => ({ ...s, flags: Object.fromEntries(Object.entries(s.flags).filter(([k]) => !k.startsWith('once:'))) });
  const d = differs(plain(s0), plain(await tab.state()), ['pos', 'active']);
  tab.ok(`after ${st.id}: two sneezes change nothing else`, d.length === 0, d.join('; '));
  if (st.active) await tab.as(st.active);
}

const PLAY_JOBS = [
  {
    name: 'play-de',
    run: async (tab) => {
      await playSteps(tab, { de: true, hints: true });
      tab.ok('the German help was on all the time', await tab.ev(() => window.__engine.glossOn));
    },
  },
  { name: 'play-esc-a', run: (tab) => playSteps(tab, { to: 'C4', mode: 'esc', saves: true, swaps: true }) },
  { name: 'play-esc-b', run: (tab) => playSteps(tab, { from: 'C5c', mode: 'esc', saves: true, swaps: true }) },
];
if (process.env.C5_STEPS) {
  const [from, to] = process.env.C5_STEPS.split('-'), how = process.env.C5_MODE ?? 'skip';
  const mode = /plain|esc/.exec(how)?.[0] ?? 'skip';
  PLAY_JOBS.push({ name: 'play-steps', run: (tab) => playSteps(tab, { from, to, mode, de: /de/.test(how), hints: true, saves: mode === 'esc', swaps: mode === 'esc', timed: mode === 'plain' }) });
}

const TIMING_JOBS = [
  ['a', 'A1', 'B1'],
  ['b', 'B2', 'C1'],
  ['c', 'C1b', 'C4'],
  ['d', 'D1', 'D5b'],
  ['e', 'D6a', 'F1'],
  ['f', 'F2a', 'G1'],
  ['g', 'G2', 'end'],
].map(([k, from, to]) => ({ name: `timing-${k}`, run: (tab) => playSteps(tab, { from, to, mode: 'plain', timed: true }) }));

// ---- 2: every hotspot, every body, every mind ---------------------------------------------------------------------------

/** The states swept, by job: `def` a developer scene (or one built on it), the
 *  members who play it, `verbs` if not all, `again`: the story goes on by
 *  itself here (a turn), so the scene is opened anew each time. */
const put = (id, from, flags, items, active) => ({ id, from, flags, put: items, ...(active ? { active } : {}) });
const QUICK = ['lookat', 'talkto', 'use'];
const ONCE = { 'once:c5Squeaks': true, 'once:c5LeverTold': true };
const SWEEPS = {
  'kitchen-a': [{ def: 'c5-kitchen', as: [K] }, { def: put('kitchen: Kit with the duster', 'c5-kitchen-swapped', [], { player: { items: ['duster'] } }), as: [K] }],
  'kitchen-b': [{ def: 'c5-kitchen-swapped', as: [P, TW] }],
  'class-a': [{ def: 'c5-class', as: KPT, click: true }],
  'class-b': [{ def: 'c5-class-drawer', as: KPT }, { def: put('classroom: signed', 'c5-class', ['C5_SIGNED'], { player: { items: ['duster', 'ticket'] } }), as: KPT }],
  'square-a': [{ def: 'c5-square-new', as: KPT }, { def: 'c5-square', as: KPT, click: true }],
  'square-b': [{ def: 'c5-square-swapped', as: KPT }, { def: 'c5-lessons', as: [K, TW] }, { def: put('square: three lessons, swapped', 'c5-lessons', [{ c5Swap: 'twigg' }], {}), as: [TW] }],
  'square-c': [{ def: 'c5-square-in', as: KPT }, { def: 'c5-sniff', as: [P] }],
  'clock-a': [{ def: 'c5-clock', as: KDS, click: true }, { def: 'c5-clock-swapped', as: KDS }],
  'clock-b': [
    { def: put('clock: the mice have told', 'c5-clock-swapped', ['C5_MICE', ONCE], { numberseven: { items: ['cheese5'] } }), as: KDS },
    { def: 'c5-lever', as: KDS },
    { def: put('clock: cheese on the pointer', 'c5-lever', [], { player: { items: ['duster', 'cheesepointer'] }, numberseven: { items: [] } }), as: [K] },
    { def: put('clock: cheese on the pointer, swapped', 'c5-lever', [{ c5Swap: 'dad' }], { player: { items: ['duster', 'cheesepointer'] }, numberseven: { items: [] } }), as: KDS },
  ],
  'clock-c': [{ def: 'c5-clock-open', as: [K] }, { def: 'c5-nose', as: KP }],
  'canal-a': [{ def: 'c5-canal', as: KP, click: true }, { def: put('canal: the capsule is down', 'c5-canal', ['C5_DOWN'], { player: { items: ['duster', 'can5'] } }), as: [K] }],
  'canal-b': [{ def: 'c5-mum', as: KP }, { def: 'c5-kit-swapped', as: [P, K] }],
  'canal-c': [{ def: 'c5-scarf', as: [K] }, { def: 'c5-goodbye', as: [K], verbs: QUICK, again: true }, { def: 'c5-water', as: [K], verbs: QUICK, again: true }],
  last: [{ def: 'c5-monday', as: [K], verbs: QUICK, again: true }, { def: 'c5-end', as: [K], click: true }],
};
/** Whose defaults answer an unanswered verb (§1.1: by mind and body). Those of
 *  Kit, Peanut and Number Seven as themselves are the game's and chapter 4's. */
const DEFAULT_OF = { [K]: /^strings\.ts:/, [P]: /^c4\.ts:/, [S]: /^c4\.ts:/ };

/** Hotspots behind the people on the evening's towpath (a sliver of water may
 *  show between two of them, by their pose), or behind Peanut's mum. */
const COVERED = { 'c5-canal': ['water5'], 'canal: the capsule is down': ['water5'], 'c5-mum': ['water5', 'gatesright5'], 'c5-kit-swapped': ['water5', 'gatesright5'], 'c5-scarf': ['water5'], 'c5-goodbye': ['water5'] };

async function sweep(tab, list) {
  let up = false;
  for (const { def, as, verbs, click, again } of list) {
    const name = typeof def === 'string' ? def : def.id;
    for (const [i, who] of as.entries()) {
      if (!up) await tab.start('c5-end');
      up = true;
      await tab.jump(def, again ? { quiet: 0 } : { quiet: 7500 }); // (a turn's rest plays first)
      if ((await tab.ev(() => window.__engine.state.activeChar)) !== who) {
        const there = await tab.ev((who) => window.__engine.state.party.includes(who), who);
        tab.ok(`${name}: ${NAME[who]} is in the party`, there);
        if (!there) continue;
        await tab.switchTo(who);
      }
      const t0 = Date.now();
      const r = await tab.ev((o) => window.__t.sweep5(o), { verbs, click: !!click && i === 0, again: again ? def : null });
      const at = (x) => `${x.verb}${x.item ? ` ${x.item}` : ''} → ${x.id}`;
      const show = (x) => `${at(x)}: "${(x.texts ?? x.said ?? [x.def]).join(' / ').replace(/\n/g, ' ')}"`;
      const own = r.rows.filter((x) => x.own), defs = r.rows.filter((x) => x.def);
      const label = `${name}, ${r.who}`;
      const list = (l, f = show) => l.slice(0, 6).map(f).join('; ') + (l.length > 6 ? `; and ${l.length - 6} more` : '');
      const hang = r.rows.filter((x) => x.hang), err = r.rows.filter((x) => x.err), gone = r.rows.filter((x) => x.gone);
      tab.ok(`${label}: each of the ${r.played} interactions tried with its ${r.hotspots.length} hotspots ends, without an error`, !hang.length && !err.length && !gone.length && r.hotspots.length > 5, list([...hang, ...err], (x) => `${at(x)}: ${x.hang ? 'never ended' : x.err.split('\n')[0]}`) + list(gone, (x) => `${x.id} went away`));
      const hidden = COVERED[name] ?? [];
      tab.ok(`${label}: every hotspot can be clicked${hidden.length ? ` (but maybe ${hidden.join(', ')}: people stand in front)` : ''}`, r.noSpot.every((x) => hidden.includes(x)), r.noSpot.join(', '));
      const mute = own.filter((x) => !x.texts.length && !x.changed);
      tab.ok(`${label}: every answer is a line (${own.length} own answers)`, mute.length === 0, list(mute, at));
      const older = (l) => isGeneric(l) || !['c5', 'shared'].includes(kindOf(l).kind);
      const old = own.filter((x) => x.texts.some(older));
      tab.ok(`${label}: no answer has a default's line or one of an older chapter`, old.length === 0, list(old, (x) => `${at(x)}: ${x.texts.filter(older).map((l) => `"${l}" (${kindOf(l).where})`).join(', ')}`));
      const wrong = defs.filter((x) => !(DEFAULT_OF[r.who] ? DEFAULT_OF[r.who].test(kindOf(x.def).where) : kindOf(x.def).kind === 'c5'));
      tab.ok(`${label}: what has no answer gets this mind's own default (${defs.length} times)`, wrong.length === 0, list(wrong));
      const unsaid = defs.filter((x) => x.said && x.said.length !== 1);
      tab.ok(`${label}: a default is said once, as one line`, unsaid.length === 0, list(unsaid));
      if (r.who === K) {
        const bare = defs.filter((x) => x.verb === 'lookat' || (x.verb === 'use' && x.item === 'duster')).map(at);
        tab.ok(`${label}: Kit has a chapter-5 line for every Look, and for the duster on everything`, bare.length === 0, bare.join(', '));
      }
      const long = own.filter((x) => x.secs > TIME_WARN);
      for (const x of long) tab.warn(`${label}: ${at(x)} takes ${x.secs.toFixed(0)} s to read`);
      tab.ok(`${label}: no answer takes more than ${TIME_FAIL} s to read`, !own.some((x) => x.secs > TIME_FAIL));
      console.log(`    [${tab.name}] ${label}: ${r.played} played, ${r.reopened} times put back, ${Math.round((Date.now() - t0) / 1000)} s`);
    }
  }
}
const SWEEP_JOBS = Object.entries(SWEEPS).map(([k, list]) => ({ name: `sweep-${k}`, run: (tab) => sweep(tab, list) }));

// ---- 3: badge, name, portrait ------------------------------------------------------------------------------------------------

/** Every developer scene of the chapter and who has changed places in it. */
const SCENE_SWAP = {
  'c5-kitchen': null, 'c5-kitchen-swapped': 'twigg', 'c5-class': 'twigg', 'c5-class-drawer': 'twigg', 'c5-square-new': null, 'c5-square': null,
  'c5-square-swapped': 'twigg', 'c5-lessons': null, 'c5-square-in': 'twigg', 'c5-clock-up': null, 'c5-clock': null, 'c5-clock-swapped': 'dad', 'c5-lever': null,
  'c5-clock-open': null, 'c5-sniff': null, 'c5-nose': null, 'c5-sneeze': null, 'c5-evening': null, 'c5-canal': null, 'c5-mum': null, 'c5-kit-swapped': 'kit',
  'c5-scarf': null, 'c5-goodbye': null, 'c5-water': null, 'c5-monday': null, 'c5-end': null,
};
/** Scenes in turns (not one after another in story order): a swapped one after an unswapped one and back. */
const badgeScenes = (tab, ids) => async () => {
  for (const id of ids) {
    await tab.jump(id, { quiet: 0 });
    const { before: s, after: l } = await tab.ev(async () => {
      await window.__t.must(() => window.__t.settled() && !window.__t.fading(), 'the opening never ended', { ms: 120000, skip: true });
      return window.__t.saveTwice();
    });
    const bad = looksWrong(s, id === 'c5-clock-up' ? s.swap : SCENE_SWAP[id]); // (its opening is Dad's sneeze)
    tab.ok(`${id}: badge, name and portrait after the jump (${s.swap ?? 'nobody swapped'})`, bad.length === 0, bad.join('; '));
    const bad2 = looksWrong(l, s.swap);
    tab.ok(`${id}: … and after a save and a load`, bad2.length === 0, bad2.join('; '));
  }
};
async function badge(tab, half) {
  await tab.start('c5-kitchen');
  if (half === 0) {
    const known = await tab.ev(() => window.__engine.devScenes.map((d) => d.id).filter((x) => x.startsWith('c5-')));
    tab.ok("the suite knows every developer scene of the chapter", same([...known].sort(), Object.keys(SCENE_SWAP).sort()), known.filter((x) => !(x in SCENE_SWAP)).join(', '));
  }
  const ids = Object.keys(SCENE_SWAP), mid = Math.ceil(ids.length / 2);
  const mixed = ids.slice(0, mid).flatMap((x, i) => [x, ids[mid + i]]).filter(Boolean);
  await badgeScenes(tab, mixed.filter((_, i) => (i < mid) === (half === 0)))();
}
const BADGE_JOBS = [
  { name: 'badge-a', run: (tab) => badge(tab, 0) },
  { name: 'badge-b', run: (tab) => badge(tab, 1) },
];

// ---- 4: step 5, what does a teacher say? ------------------------------------------------------------------------------------------

const ONE = ["DON'T RUN!", 'SIT DOWN!', 'OPEN YOUR BOOKS AT PAGE SEVEN!'];
const TOOTED = ["Toot! (DON'T RUN!)", 'Toot! (SIT DOWN!)', 'Toot! (Page SEVEN!)'];
const COUNT = ['Peanut knows ONE of three things!', 'Peanut knows TWO of three things!', 'Peanut knows all THREE things!'];
const LESSON = [['talkto', 'classmates5'], ['use', 'bench'], ['talkto', 'c5twigg']];
const lessonFlags = (tab) => tab.ev(() => ['c5Lesson1', 'c5Lesson2', 'c5Lesson3'].map((k) => !!window.__engine.state.getFlag(k)));

/** Kit does lesson `n` (0…2). Mrs Twigg swapped: only a toot, and it doesn't count. */
async function lessonBy(tab, n, { swapped = false, toast = null } = {}) {
  await tab.as(K);
  const before = await lessonFlags(tab);
  const r = await tab.act(LESSON[n][0], null, LESSON[n][1]);
  const lines = said(r), after = await lessonFlags(tab), count = r.toasts.map((x) => x.text).filter((x) => COUNT.includes(x));
  if (swapped) {
    tab.ok(`lesson ${n + 1} while swapped: Peanut's body toots it, Wanda explains, and it doesn't count`, lines.includes(TOOTED[n]) && lines.includes('She needs her own mouth for that!') && !lines.includes(ONE[n]) && same(before, after) && !count.length, `${lines.join(' | ')}; counted ${after}`);
  } else {
    tab.ok(`lesson ${n + 1}: the real Mrs Twigg says "${ONE[n]}" and it counts`, lines.includes(ONE[n]) && after[n] && after.filter(Boolean).length === before.filter(Boolean).length + (before[n] ? 0 : 1), `${lines.join(' | ')}; counted ${after}`);
    tab.ok(`lesson ${n + 1}: ${toast ? `the toast "${toast}"` : 'no toast'}`, same(count, toast ? [toast] : []), count.join(' | '));
  }
}
async function sneeze(tab, want) {
  await tab.step({ as: K, do: ['use', 'duster', 'flower5'], until: `swap:${want}` }, { skip: true });
}
/** Mrs Twigg's body (Peanut in it) talks to the guard: these lines in this order, and `inside`: the door opens. */
async function guard(tab, label, want, inside = false) {
  await tab.as(TW);
  const r = await tab.act('talkto', null, 'guard');
  const lines = said(r);
  let i = 0;
  for (const l of lines) if (l === want[i]) i++;
  const open = await tab.ev(() => !!window.__engine.state.getFlag('c5In'));
  tab.ok(`the guard, ${label}: ${want.map((x) => `"${x}"`).join(', ')}${inside ? ', and the door opens' : ', and the door stays shut'}`, i === want.length && open === inside, `${lines.join(' | ')}; c5In ${open}`);
}
const MORE = 'Good! … But a teacher says MORE.', ASKS = 'What does a teacher say?';

const LESSON_JOBS = [
  {
    name: 'lessons-0to3',
    run: async (tab) => {
      await tab.start('c5-square');
      await sneeze(tab, 'twigg');
      await guard(tab, 'the first time', ['Are you a teacher? What does a teacher say?', 'Coo!', 'Peanut says what he HEARS!']);
      await guard(tab, 'no lesson: the last thing he heard', [ASKS, 'Coo!', "No. That's a pigeon."]);
      // The wrong lessons (C3): in Mrs Twigg's body Peanut says at once what he hears.
      for (const [verb, spot, says, answer] of [['talkto', 'bellows5', 'Two peanuts, one pound!', "No. … But that's a good price."], ['use', 'speaker5', 'Cuckoo!', "No. That's a clock."], ['talkto', 'statue5', '…', 'No. … But very quiet. I like that.']]) {
        await tab.as(TW);
        const lines = said(await tab.act(verb, null, spot));
        tab.ok(`the wrong lesson at ${spot}: "${says}", and the guard: "${answer}"`, lines.includes(answer), lines.join(' | '));
        await guard(tab, `after ${spot}`, [ASKS, says, answer]);
      }
      for (const n of [0, 1, 2]) await lessonBy(tab, n, { swapped: true });
      await guard(tab, 'three lessons while swapped: none counts', [ASKS, 'No. … But very quiet. I like that.']);
      for (const [k, n] of [2, 0].entries()) {
        await sneeze(tab, null);
        await lessonBy(tab, n, { toast: COUNT[k] });
        await lessonBy(tab, n); // (again: no second count)
        await sneeze(tab, 'twigg');
        await guard(tab, `${k + 1} of 3 lessons`, [ASKS, ONE[n], MORE]);
      }
      await sneeze(tab, null);
      await lessonBy(tab, 1, { toast: COUNT[2] });
      await tab.as(TW);
      const no = said(await tab.act('talkto', null, 'guard'));
      tab.ok('the real Mrs Twigg does not go up, whatever Peanut knows', no.includes('No. It is very nice down HERE.') && !(await tab.ev(() => window.__engine.state.getFlag('c5In'))), no.join(' | '));
      await sneeze(tab, 'twigg');
      await guard(tab, 'all three', ["DON'T RUN! SIT DOWN! OPEN YOUR BOOKS AT PAGE SEVEN!", 'Yes, Miss! Sorry, Miss!'], true);
    },
  },
  {
    name: 'lessons-first',
    run: async (tab) => {
      // Lessons before the guard has asked count, but nobody says yet what they are for.
      await tab.start('c5-square');
      for (const n of [1, 0]) await lessonBy(tab, n);
      const s = await tab.state();
      tab.ok('two lessons before the guard asks: the next step is still the flower', s.row === 'C2a', s.row);
      const chat = said(await tab.act('talkto', null, 'c5twigg'));
      tab.ok('the third (books) waits until the guard has asked', !chat.includes(ONE[2]) && same(await lessonFlags(tab), [true, true, false]), chat.join(' | '));
      await sneeze(tab, 'twigg');
      await tab.as(TW);
      const r = await tab.act('talkto', null, 'guard');
      const late = await tab.ev(async () => { await window.__t.wait(1500); return window.__t.toasts().slice(-3).map((x) => x.text); });
      tab.ok('then he asks, and the toast counts the two', said(r).includes('Are you a teacher? What does a teacher say?') && late.includes(COUNT[1]), `${said(r).join(' | ')}; ${late.join(' | ')}`);
      await sneeze(tab, null);
      await lessonBy(tab, 2, { toast: COUNT[2] });
      await sneeze(tab, 'twigg');
      await guard(tab, 'all three', ["DON'T RUN! SIT DOWN! OPEN YOUR BOOKS AT PAGE SEVEN!", 'Yes, Miss! Sorry, Miss!'], true);
    },
  },
];

// ---- the puzzle table's wrong tries --------------------------------------------------------------------------------------------------

/** [plan step, scene, member, [verb, item, hotspot], a line of these must be said, choices]. Afterwards the story stands where it stood. */
const cheeseUp = (id, swap) => put(id, 'c5-lever', [{ c5Swap: swap }], { player: { items: ['duster', 'cheesepointer'] }, numberseven: { items: [] } });
const WRONG = [
  [1, put('kitchen, duster', 'c5-kitchen-swapped', [], { player: { items: ['duster'] } }), K, ['use', null, 'flower5'], "It isn't afraid of my hand."],
  [2, 'c5-class', K, ['use', null, 'chalk5'], "I can write. But I don't know the numbers. SHE knows them!"],
  [2, 'c5-class', K, ['open', null, 'drawer5'], 'Click. No. That is too easy for Mrs Twigg.', ['1-2-3-4']],
  [2, 'c5-class', K, ['use', null, 'drawer5'], 'Click. No. Zero is what I get in her tests.', ['0-0-0-0']],
  [3, 'c5-class', K, ['use', null, 'rubbers5'], 'Toot! (Kit Plum! First the ticket! Then the dust!)'],
  [3, 'c5-class-drawer', K, ['use', 'duster', 'flower5'], 'It sleeps. It needs MORE dust!'],
  [4, 'c5-square', K, ['talkto', null, 'guard'], "He laughs. I'm not a teacher."],
  [4, 'c5-square', P, ['talkto', null, 'guard'], 'No animals.'],
  [4, 'c5-square', TW, ['talkto', null, 'guard'], 'No. It is very nice down HERE.'],
  [4, 'c5-square-swapped', P, ['talkto', null, 'guard'], 'No animals. … Is he angry with me?'],
  [5, 'c5-square', K, ['use', null, 'flower5'], "My hand doesn't tickle. The duster tickles!"],
  [6, 'c5-clock', S, ['use', null, 'clockmice'], 'Hello! Do you like football?'],
  [6, 'c5-clock', K, ['use', null, 'clockmice'], 'My hand is too big. That is a job for a mouse.'],
  [7, 'c5-lever', K, ['use', null, 'lever'], "I can't reach it. My arms are too short!"],
  [7, 'c5-lever', D, ['use', null, 'lever'], "I can reach it. But all London is looking at me! I… I can't."],
  [7, 'c5-lever', S, ['use', null, 'lever'], "Squeak! (I'm not afraid! I'm only SHORT!)"],
  [7, cheeseUp('lever: Dad is a mouse', 'dad'), S, ['use', null, 'lever'], "Squeak! (Now I'm afraid AND short! Wonderful.)"],
  [7, cheeseUp('lever: the cheese, unswapped', false), K, ['use', 'cheesepointer', 'lever'], 'The mouse wants it. But Dad has got the arms!'],
  [8, put('Kit at the little nose', 'c5-sniff', [], { player: { room: 'square', pos: { x: 344, y: 424 } } }, K), K, ['use', null, 'vinenose'], "It doesn't like MY smell."],
  [9, 'c5-nose', K, ['use', null, 'bignose'], 'My arm is too short. This is a job for a trunk!'],
  [10, put('the can without the capsule', 'c5-canal', [], { player: { items: ['duster', 'capsule5', 'can5'] } }), K, ['use', 'can5', 'path5'], "Not yet! It's the LAST drop!"],
  [10, put('the can on the capsule in the bag', 'c5-canal', [], { player: { items: ['duster', 'capsule5', 'can5'] } }), K, ['combine', 'can5', 'capsule5'], 'Not in my hand! It needs a lot of room. First the towpath!'],
  [10, 'c5-canal', K, ['use', 'capsule5', 'sun5'], 'Not there. It needs a lot of room!'],
  [11, 'c5-mum', K, ['use', null, 'flower5'], 'My hand? No. The duster!'],
  [12, 'c5-scarf', K, ['give', 'duster', 'c5peanut'], 'No. Something from ME.'],
];
const story = (s) => Object.fromEntries(Object.entries(s.flags).filter(([k]) => !k.startsWith('once:') && k !== 'c5Heard'));

async function wrongTries(tab, list) {
  await tab.start('c5-kitchen');
  for (const [n, def, who, [verb, item, spot], want, picks] of list) {
    await tab.jump(def, { quiet: 600 });
    await tab.as(who);
    const what = `step ${n}, ${NAME[who]}${typeof def === 'string' ? ` in ${def}` : ` (${def.id})`}: ${verb} ${item ? item + (verb === 'combine' ? ' + ' : ' → ') : ''}${spot}`;
    const s0 = await tab.state();
    const r = await tab.step(verb === 'combine' ? { combine: [item, spot] } : { do: [verb, item, spot], picks }, { skip: true });
    const s1 = await tab.state(), lines = said(r);
    const moved = [...differs({ s: story(s0) }, { s: story(s1) }), ...differs({ p: s0.party, i: s0.items, r: s0.room, a: s0.active }, { p: s1.party, i: s1.items, r: s1.room, a: s1.active })];
    tab.ok(`${what}: "${want}", and nothing has moved`, lines.includes(want) && !moved.length, `${lines.join(' | ')}${moved.length ? '; ' + moved.join('; ') : ''}`);
  }
}
/** Nobody stands in front of the clock mice's hole for good: Kit or Dad looks
 *  at it (and stays there), or a save has them there; a click of Number
 *  Seven's in its middle is still his, and the mice tell him. */
async function miceHoleFree(tab) {
  for (const [who, saved] of [[K, false], [D, false], [K, true]]) {
    await tab.jump('c5-clock-swapped', { quiet: 600 });
    await tab.as(who);
    const r = await tab.ev(async ({ who, saved }) => {
      const T = window.__t, e = window.__engine;
      const at = () => Math.round(e.roomScene.actors.get(who).x);
      await T.act('lookat', null, 'clockmice', { skip: true });
      const out = { looked: at() };
      T.key(String(e.state.party.indexOf('numberseven') + 1));
      await T.wait(100);
      if (saved) {
        e.state.chars[who].pos = { x: 380, y: 362 };
        e.save(0);
        const old = e.state;
        T.key('F9');
        await T.must(() => e.state !== old && T.settled(), 'the save never loaded', { ms: 30000 });
      }
      await T.wait(3500);
      out.stands = at();
      await T.verb('use');
      T.tap(376, 330);
      await T.wait(300);
      await T.must(() => T.settled(), 'the click never ended', { ms: 120000, skip: true });
      return { ...out, told: !!e.state.getFlag('c5MiceTold'), active: e.state.activeChar };
    }, { who, saved });
    tab.ok(`${NAME[who]} in front of the mouse hole${saved ? ' in a save' : ''}: out of the way after the switch, and Number Seven gets in`, Math.abs(r.looked - 380) < 6 && Math.abs(r.stands - 376) > 70 && r.told && r.active === S, JSON.stringify(r));
  }
}
/** A child who tries something 1.5 s after every answer, German help on (every
 *  answer is longer than a turn): the story comes after the second one. */
async function busyTurn(tab) {
  await tab.jump(put('the turn before the boat', 'c5-kit-swapped', [{ c5Friend: true }], {}), { quiet: 0 });
  const r = await tab.ev(async () => {
    const T = window.__t, e = window.__engine, long = [];
    e.setGloss(true);
    await T.must(() => T.settled(), 'no control', { ms: 60000 });
    const spots = ['mama5', 'water5', 'flower5', 'wanda'], verbs = ['talkto', 'lookat', 'use'];
    for (let n = 0; n < 6 && !e.state.getFlag('c5Back'); n++) {
      const t0 = T.now();
      await T.act(verbs[(n + 1) % 3], null, spots[n % 4], { wait: false });
      await T.until(() => T.settled() || e.state.getFlag('c5Back'), { ms: 60000 });
      long.push(Math.round((T.now() - t0) / 100) / 10);
      await T.wait(1500);
    }
    e.setGloss(false);
    return { back: !!e.state.getFlag('c5Back'), long };
  });
  tab.ok('the turn c5Back: somebody who keeps trying things gets the boat after two long answers', r.back && r.long.length <= 3 && r.long[0] > 6, JSON.stringify(r));
}
const WRONG_JOBS = [
  {
    name: 'wrong-inway',
    run: async (tab) => {
      await tab.start('c5-kitchen');
      await miceHoleFree(tab);
      await busyTurn(tab);
    },
  },
  { name: 'wrong-a', run: (tab) => wrongTries(tab, WRONG.slice(0, 12)) },
  {
    name: 'wrong-b',
    run: async (tab) => {
      await wrongTries(tab, WRONG.slice(12));
      // Step 9: "Pull!" while the nose is shut or half open, then the next BONG; no clock runs.
      await tab.jump('c5-nose');
      await tab.as(P);
      const r = await tab.ev(async () => {
        const T = window.__t, e = window.__engine;
        const m = T.mark();
        await T.act('use', null, 'bignose');
        const out = [];
        for (let k = 0; k < 14 && e.choicesShowing; k++) {
          const open = e.makeContext().layerObj('giant-open').visible, n = window.__lines.length;
          if (!open && k < 1) await T.wait(9000); // (a slow reader: the choices stay)
          await T.pick(open && out.length >= 3 ? 'Pull!' : open ? 'Wait!' : 'Pull!');
          await T.must(() => T.settled(true), 'the BONG never ended', { ms: 120000, skip: true });
          out.push({ open, said: window.__lines.slice(n).map((l) => l.text).filter((x) => x !== '▼'), out: !!e.state.getFlag('c5CapsuleOut') });
        }
        return { out, lines: T.since(m).lines.length };
      });
      const early = r.out.filter((x) => !x.open);
      const SHUT = "Toot. (It's shut.)", STUCK = "Toot. (Too small! I'm stuck!)";
      tab.ok(`step 9: "Pull!" before the nose is open: "${SHUT}", then "${STUCK}" at the half open one, and no capsule`, early[0]?.said.includes(SHUT) && early[1]?.said.includes(STUCK) && early.every((x) => (x.said.includes(SHUT) || x.said.includes(STUCK)) && !x.out), JSON.stringify(r.out));
      tab.ok('step 9: "Wait!" at the open nose is no dead end, and "Pull!" at the next one gets the capsule', r.out.at(-1)?.out === true, JSON.stringify(r.out.at(-1)));
      // Step 7 before the news: the cheese on the pointer goes up, and first Dad tells it.
      await tab.jump(put('the lever before the news', 'c5-clock-swapped', ['C5_MICE', ONCE], { player: { items: ['duster', 'cheesepointer'] }, numberseven: { items: [] } }));
      await tab.as(K);
      const early7 = await tab.step({ do: ['use', 'cheesepointer', 'lever'], until: 'c5Told' }, { skip: true });
      const s7 = await tab.state();
      tab.ok('step 7 before the news: Dad tells it first, and the lever still waits for the cheese', !!s7.flags.c5Told && !s7.flags.c5LeverDone && !s7.swap && s7.row === 'D6c' && s7.items[K].includes('cheesepointer'), `${said(early7).join(' | ')}; next ${s7.row}`);
      // Step 13: the first two goodbyes end in "No.", each is offered once, then only "Toot." is left.
      await tab.jump('c5-goodbye', { quiet: 0 });
      const bye = await tab.ev(async () => {
        const T = window.__t, offers = [];
        await T.must(() => window.__engine.choicesShowing, 'the goodbye never came', { ms: 60000, skip: true });
        while (window.__engine.choicesShowing && offers.length < 6) {
          await T.must(() => window.__engine.clickMayAct, 'clickMayAct', { ms: 3000 });
          offers.push(T.choices());
          const n = window.__lines.length;
          await T.pick(offers.at(-1).find((x) => x !== 'Toot.') ?? 'Toot.');
          await T.must(() => T.settled(true), 'the goodbye never ended', { ms: 120000, skip: true });
          offers.push(window.__lines.slice(n).map((l) => l.text).filter((x) => x !== '▼')[0]);
        }
        return offers;
      });
      const offers = bye.filter(Array.isArray), answers = bye.filter((x) => !Array.isArray(x));
      tab.ok('step 13: two goodbyes break off with "No.", then only "Toot." is left', offers.length === 3 && same(offers[2], ['Toot.']) && answers.slice(0, 2).every((x) => /No\./.test(x)) && answers[2] === 'Toot.', JSON.stringify(bye));
    },
  },
];

// ---- 5: the next step --------------------------------------------------------------------------------------------------------------------

/**
 * The plan's hint rows (§4), written down once more: who acts, what the helper
 * says, the acting body's own thought (Kit's is the helper line, unless that one speaks to her) and the easy
 * mode's line; `at`: a state in which it is the next step. Wanda helps to E4,
 * Grandpa from F1.
 */
const TICKLE = 'Kit: use the duster with the flower.';
const kit = (...items) => ({ player: { items } });
const ROWS = [
  { id: 'A1', who: K, at: 'c5-kitchen', alone: true, helper: 'Mrs Twigg is here! Say hello, Kit!', thought: 'Mrs Twigg is here! I must say hello!', easy: 'Kit: talk to Mrs Twigg.' },
  { id: 'A3a', who: K, at: 'c5-kitchen-swapped', helper: 'The flower must sneeze again! What tickles?', easy: 'Kit: pick up the duster.' },
  { id: 'A3b', who: K, at: put('hint A3b', 'c5-kitchen-swapped', [], kit('duster')), helper: 'Tickle the flower! Then it sneezes.', easy: TICKLE },
  { id: 'A4', who: K, at: put('hint A4', 'c5-kitchen-swapped', ['C5_BUS'], kit('duster')), helper: 'The bus is here! To school!', easy: 'Kit: use the front door.' },
  { id: 'B2a', who: P, at: 'c5-class', helper: "Mrs Twigg knows the numbers. She's in Peanut. And a trunk can WRITE!", thought: "Toot! (I can't talk. But I can write! Chalk, please!)", easy: 'Peanut: use the chalk.' },
  { id: 'B2b', who: K, at: put('hint B2b', 'c5-class', ['C5_BOARD'], kit('duster')), helper: 'Do the exercise on the board! Then open the drawer.', easy: "Kit: use the drawer. It's always SEVEN!" },
  { id: 'B4', who: K, at: 'c5-class-drawer', helper: 'The flower sleeps. It needs MORE dust. Chalk dust!', easy: 'Kit: use the board rubbers.' },
  { id: 'B5', who: K, at: put('hint B5', 'c5-class', ['C5_SIGNED'], kit('duster', 'ticket')), helper: 'Mrs Twigg wants her pointer. Bring it, Kit!', thought: 'She wants her pointer. I must bring it!', easy: 'Kit: pick up the pointer.' },
  { id: 'B6', who: K, at: put('hint B6', 'c5-class', ['C5_SIGNED'], kit(...DTP)), helper: 'To Big Ben! The bus is waiting.', easy: 'Kit: use the door.' },
  { id: 'C1', who: K, at: put('hint C1', 'c5-square-new', [{ 'once:c5Square': true }], {}), helper: 'Teachers go first. Ask Mrs Twigg, Kit!', thought: 'Teachers go first. I must ask Mrs Twigg!', easy: 'Kit: talk to Mrs Twigg.' },
  { id: 'C2a', who: K, at: 'c5-square', helper: 'Mrs Twigg is afraid. Peanut likes high places. Tickle the flower!', easy: TICKLE },
  { id: 'C2b', who: TW, at: 'c5-square-swapped', helper: 'Now Peanut is the teacher. Go to the guard!', thought: 'Toot!', easy: 'Mrs Twigg: talk to the guard.' },
  { id: 'C5a', who: K, at: put('hint C5a', 'c5-square-swapped', [{ c5GuardAsked: true }], {}), helper: "Peanut needs a teacher's words. From the REAL Mrs Twigg! Change them back!", easy: TICKLE },
  { id: 'C5b', who: K, at: put('hint C5b', 'c5-square', [{ c5GuardAsked: true }], {}), helper: 'What does Mrs Twigg say when we RUN?', easy: 'Kit: talk to the classmates.' },
  { id: 'C5b', who: K, at: put('hint C5b, one lesson', 'c5-square', [{ c5GuardAsked: true, c5Lesson1: true }], {}), helper: 'What does Mrs Twigg say when somebody stands on a bench?', thought: 'What does Mrs Twigg say when I stand on a bench?', easy: 'Kit: use the bench.' },
  { id: 'C5b', who: K, at: put('hint C5b, two lessons', 'c5-square', [{ c5GuardAsked: true, c5Lesson1: true, c5Lesson2: true }], {}), helper: 'What does Mrs Twigg say about our books?', easy: 'Kit: talk to Mrs Twigg.' },
  { id: 'C5c', who: K, at: 'c5-lessons', helper: 'Peanut knows three things now. Tickle the flower!', easy: TICKLE },
  { id: 'C5d', who: TW, at: put('hint C5d', 'c5-lessons', [{ c5Swap: 'twigg' }], {}), helper: 'Peanut has got his three things. Go to the guard!', thought: 'Toot!', easy: 'Mrs Twigg: talk to the guard.' },
  { id: 'D0', who: K, at: 'c5-square-in', helper: 'The door is open. Up we go!', easy: 'Kit: use the tower door.' },
  { id: 'D0', who: K, at: 'c5-clock-up', alone: true, helper: 'Look! A flower by the door!', easy: 'Kit: look at the flower.' },
  { id: 'D3a', who: K, at: 'c5-clock', helper: 'Number Seven only talks about football. Dad must ask the mice!', easy: TICKLE },
  { id: 'D3b', who: S, at: 'c5-clock-swapped', helper: 'Dad is a mouse now. He can talk to the clock mice!', thought: 'Squeak! (A little hole! I can go in!)', easy: 'Number Seven: use the mouse hole.' },
  { id: 'D4', who: K, at: put('hint D4', 'c5-clock-swapped', ['C5_MICE', ONCE], { numberseven: { items: ['cheese5'] } }), helper: 'Dad knows it. But he can only squeak. Change them back!', easy: TICKLE },
  { id: 'D6a', who: S, at: 'c5-lever', helper: 'Number Seven has got cheese. Kit needs it!', thought: 'Squeak. (My cheese. … OK. For Kit.)', easy: 'Number Seven: give the cheese to Kit.' },
  { id: 'D6a', who: S, at: put('hint D6a, swapped', 'c5-lever', [{ c5Swap: 'dad' }], {}), helper: 'Number Seven has got cheese. Kit needs it!', thought: 'Squeak! (Kit! I have got cheese for you!)', easy: 'Number Seven: give the cheese to Kit.' },
  { id: 'D6b', who: K, at: put('hint D6b', 'c5-lever', [], { player: { items: ['duster', 'pointer5', 'cheese5'] }, numberseven: { items: [] } }), helper: 'The lever is up there. The cheese must go UP, too!', easy: 'Kit: use the cheese with the pointer.' },
  { id: 'D6c', who: K, at: cheeseUp('hint D6c', false), helper: "Dad has got long arms. Number Seven isn't afraid. Change them!", easy: TICKLE },
  { id: 'D6d', who: K, at: cheeseUp('hint D6d', 'dad'), helper: 'He wants the cheese! Hold it over the lever!', easy: 'Kit: use the cheese on the pointer with the lever.' },
  { id: 'E1', who: K, at: 'c5-clock-open', helper: "Something is in the flower's nose. Look, Kit!", thought: "Something is in the flower's nose. I must look!", easy: 'Kit: use the big nose.' },
  { id: 'E2', who: P, at: 'c5-sniff', helper: 'We need a trunk! Peanut is down in the square.', thought: 'Toot? (A nose! Hello, nose!)', easy: 'Peanut: use the little nose.' },
  { id: 'E3', who: P, at: 'c5-nose', helper: 'Pull when the nose is wide open, Peanut!', thought: 'Toot! (My trunk! In a nose! Hee hee!)', easy: 'Peanut: use the big nose. Wait… then pull!' },
  { id: 'E4', who: K, at: put('hint E4', 'c5-nose', ['C5_CAPSULE'], kit('duster', 'capsule5')), helper: 'Look out! The last sneeze is coming!', easy: 'Kit: look at the flower.' },
  { id: 'F2a', who: K, at: 'c5-canal', grandpa: true, helper: 'Put it on the towpath, Kit. There is a lot of room.', thought: 'The towpath! There is a lot of room.', easy: 'Kit: use the capsule with the towpath.' },
  { id: 'F2b', who: K, at: put('hint F2b', 'c5-canal', ['C5_DOWN'], kit('duster')), grandpa: true, helper: 'And now one drop. Grandma has got her can!', easy: 'Kit: pick up the watering can.' },
  { id: 'F2c', who: K, at: put('hint F2c', 'c5-canal', ['C5_DOWN'], kit('duster', 'can5')), grandpa: true, helper: 'One drop on the capsule, Kit. The LAST one!', thought: 'One drop on the capsule. The LAST one!', easy: 'Kit: use the watering can with the capsule.' },
  { id: 'F4', who: K, at: 'c5-mum', grandpa: true, helper: 'Only an elephant can talk to her. And here is one last flower…', easy: TICKLE },
  { id: 'F5', who: P, at: 'c5-kit-swapped', grandpa: true, helper: 'Talk to her, Kit. She can understand you now.', thought: "Toot. (She's waiting. I must talk to her.)", easy: "Peanut: talk to Peanut's mum." },
];
/** What a body says when it isn't its turn: its body's voice, or its animal mind's only words. */
const notMyTurn = (id, swap, who) => {
  const w = whoOf(swap, id);
  if (id === P) return `Toot! (${NAME[who]}! Your turn!)`;
  if (id === S) return `Squeak! (${NAME[who]}! Your turn!)`;
  return { 'peanut@twigg': 'Toot!', 'numberseven@dad': 'Cheese!', 'peanut@player': 'Toot?' }[w] ?? `${NAME[who]}! It's your turn!`;
};

/** One row, by every member: the click on their portrait, then the question to
 *  the helper (and to the one who isn't), then the easy mode's extra line. */
async function hintRow(tab, r) {
  const name = `${r.id} (${typeof r.at === 'string' ? r.at : r.at.id})`;
  const open = () => tab.jump(r.at, { quiet: 0 });
  const fresh = () => tab.ev(() => window.__t.must(() => window.__t.settled() && !window.__t.fading(), 'the opening never ended', { ms: 120000, skip: true }));
  await open();
  await fresh();
  const s0 = await tab.state();
  tab.ok(`${name}: it is the next step there`, s0.row === r.id && s0.hint === r.helper, `${s0.row}: ${s0.hint}`);
  const alone = s0.party.length < 2; // (no portraits: A1, and Kit in the clock room)
  tab.ok(`${name}: portraits to click ${alone ? 'are not there, Kit is alone' : 'are there'}`, s0.strip !== alone && alone === !!r.alone);
  if (!alone) {
    for (const id of s0.party) {
      const want = id === r.who ? (r.thought ?? r.helper) : id === K && whoOf(s0.swap, K) === K ? r.helper : notMyTurn(id, s0.swap, r.who);
      if (id !== s0.party[0]) await open();
      await fresh();
      if ((await tab.ev(() => window.__engine.state.activeChar)) !== id) await tab.switchTo(id, { quiet: 0 });
      const h = await tab.ev(async () => {
        const r = await window.__t.hint();
        return r.lines.map((l) => l.text).filter((x) => x !== '▼');
      });
      tab.ok(`${name}: the portrait of ${whoOf(s0.swap, id)} says "${want}"`, h[0] === want && h.length === 1, h.join(' | '));
    }
  }
  // Kit (or whoever plays now) asks the helper; the other one sends her there.
  await open();
  await fresh();
  const [ask, other, send] = r.grandpa ? ['c5grandpa', 'wanda', 'Ask your grandpa, Kit.'] : ['wanda', 'c5grandpa', ''];
  const here = await tab.ev((ids) => ids.filter((x) => !!window.__t.spot(x)), [ask, other]);
  if (here.includes(ask)) {
    const lines = said(await tab.act('talkto', null, ask));
    tab.ok(`${name}: ${ask === 'wanda' ? 'Wanda' : 'Grandpa'} says "${r.helper}"`, lines.includes(r.helper), lines.join(' | '));
  } else tab.ok(`${name}: the helper isn't here, but it is another room (E2: Peanut alone in the square)`, r.id === 'E2', here.join(', '));
  if (here.includes(other)) {
    await open();
    await fresh();
    const lines = said(await tab.act('talkto', null, other));
if (r.grandpa) tab.ok(`${name}: Wanda says "${send}"`, lines.includes(send), lines.join(' | '));
    // (In the kitchen he has something of his own to say, and leaves the hints to Wanda.)
    else tab.ok(`${name}: Grandpa has a chapter-5 line of his own, not Wanda's hint`, lines.length > 0 && lines.every((x) => kindOf(x).kind === 'c5' && x !== r.helper), lines.join(' | '));
  }
  // Easy mode: exactly what to click, as Kit's line or a toast.
  await open();
  await fresh();
  if (!alone) {
    const e = await tab.ev(async () => {
      const e = window.__engine, T = window.__t;
      e.setEasyMode(true);
      const m = T.mark();
      try {
        await T.hint();
        await T.wait(300);
      } finally {
        e.setEasyMode(false);
      }
      const x = T.since(m);
      return [...x.lines, ...x.toasts].map((l) => l.text);
    });
    tab.ok(`${name}: easy mode says "${r.easy}"`, e.includes(r.easy), e.join(' | '));
  }
}
async function hintRows(tab, rows) {
  await tab.start('c5-kitchen');
  for (const r of rows) await hintRow(tab, r);
}

/** The square's step 5 in all its states (2³ lessons, asked or not, swapped or not), by the plan's rule. */
async function hintSquare(tab) {
  await tab.jump('c5-square');
  const rows = await tab.ev(async () => {
    const c5 = await window.__t.c5(), s = window.__engine.state, out = [];
    for (let n = 0; n < 32; n++) {
      const bits = [0, 1, 2, 3, 4].map((k) => !!(n & (1 << k)));
      ['c5Lesson1', 'c5Lesson2', 'c5Lesson3', 'c5GuardAsked'].forEach((k, i) => s.setFlag(k, bits[i]));
      s.setFlag('c5Swap', bits[4] ? 'twigg' : false);
      const g = c5.c5GoalLines(s);
      out.push([bits, g.row?.id, g.row?.who, g.wanda]);
    }
    ['c5Lesson1', 'c5Lesson2', 'c5Lesson3', 'c5GuardAsked', 'c5Swap'].forEach((k) => s.setFlag(k, false));
    return out;
  });
  const bad = rows.filter(([[l1, l2, l3, asked, swap], id, who, helper]) => {
    const all = l1 && l2 && l3;
    const want = !asked ? (swap ? 'C2b' : 'C2a') : all ? (swap ? 'C5d' : 'C5c') : swap ? 'C5a' : 'C5b';
    const next = l1 ? (l2 ? /books/ : /bench/) : /RUN/;
    return id !== want || who !== (['C2b', 'C5d'].includes(want) ? TW : K) || (want === 'C5b' && !next.test(helper));
  });
  tab.ok('step 5: the next step in each of its 32 states (lessons, asked, swapped)', rows.length === 32 && !bad.length, JSON.stringify(bad.slice(0, 4)));
  // Nothing to say in the goodbye and after it.
  for (const id of ['c5-scarf', 'c5-end']) {
    await tab.jump(id);
    const s = await tab.state();
    tab.ok(`${id}: no next step is told`, s.row === null, `${s.row}`);
  }
}
/** 40 s without a click: the active one says the next step, once. */
async function hintIdle(tab) {
  await tab.jump('c5-class');
  const r = await tab.ev(async () => {
    const T = window.__t, c0 = window.__clock(), m = T.mark();
    const came = await T.until(() => T.lines(m.lines).length > 0, { ms: 55000 });
    const at = (window.__clock() - c0) / 1000;
    await T.wait(3000);
    return { came, at, lines: T.lines(m.lines).map((l) => l.text).filter((x) => x !== '▼') };
  });
  tab.ok('40 s without a click: Kit says the next step by herself', r.came && r.at > 30 && r.lines[0] === ROWS.find((x) => x.id === 'B2a').helper, `after ${r.at.toFixed(0)} s: ${r.lines.join(' | ')}`);
}
const HINT_JOBS = [
  { name: 'hints-a', run: (tab) => hintRows(tab, ROWS.slice(0, 13)) },
  { name: 'hints-b', run: (tab) => hintRows(tab, ROWS.slice(13, 25)) },
  {
    name: 'hints-c',
    run: async (tab) => {
      await hintRows(tab, ROWS.slice(25));
      await hintSquare(tab);
      await hintIdle(tab);
    },
  },
];

// ---- 6: the seam from chapter 4, the chapters before, the end -----------------------------------------------------------------------------------

/** What of chapter 5 is to be seen in the room now (before it has started: nothing). */
const c5Things = (tab) =>
  tab.ev(() => {
    const OLD = ['toy5']; // (the fifth of chapter 1's five toys)
    const e = window.__engine, s = e.state, rs = e.roomScene, ctx = e.makeContext();
    const five = (id) => (/[a-z]5(-|\d|$)/.test(id) || /^c5/.test(id)) && !OLD.includes(id);
    return {
      room: s.currentRoom,
      spots: rs.roomDef.hotspots.filter((h) => (!h.visible || h.visible(s)) && five(h.id)).map((h) => h.id),
      layers: rs.roomDef.layers.filter((l) => l.id && five(l.id)).filter((l) => { const o = ctx.layerObj(l.id); return o?.visible && o.alpha > 0; }).map((l) => l.id),
      badges: [...rs.actors].filter(([, a]) => a.badge).map(([id]) => id),
      names: s.party.map((p) => e.actors[p].name),
      music: window.__audio?.debug?.().currentMusic ?? window.__audio?.currentMusic ?? '',
      items: s.party.flatMap((p) => s.chars[p].inventory).filter((i) => /5$|^(duster|ticket|cheesepointer)$/.test(i)),
      flags: Object.keys(s.flags).filter((k) => /^c5|^chapter5/.test(k) && s.flags[k]),
    };
  });
const thingsIn = (x) => [...x.spots, ...x.layers, ...x.badges.map((b) => `badge over ${b}`), ...x.items, ...x.flags, ...x.names.filter((n) => /\(/.test(n)), ...(/^c5/.test(x.music ?? '') ? [x.music] : [])];

/** The older chapters' scenes in the rooms chapter 5 uses again, by room. */
async function oldChapters(tab, rooms) {
  await tab.start(rooms[0] === 'kitchen' ? 'c5-kitchen' : 'c5-mum');
  const now = await c5Things(tab);
  tab.ok(`chapter 5's own ${now.room}: its things are there (so the check below can see them)`, now.spots.length > 3 && now.layers.length > 0 && /^c5/.test(now.music), JSON.stringify(now));
  const ids = await tab.ev((rooms) => window.__engine.devScenes.filter((d) => rooms.includes(d.room) && !d.id.startsWith('c5-')).map((d) => d.id), rooms);
  tab.ok(`${ids.length} developer scenes of chapters 1 to 4 in ${rooms.join(', ')}`, ids.length > 5);
  for (const id of ids) {
    const n = await tab.ev(() => window.__lines.length);
    // (A scene that waits for the player's word can't be left by a jump: a new page.)
    if (!(await tab.ev(() => window.__t.until(() => window.__t.settled() && !window.__t.fading(), { ms: 6000, skip: true })))) await tab.start(id, { quiet: 0 });
    else await tab.jump(id, { quiet: 0 });
    await tab.ev(() => window.__t.until(() => window.__t.settled(true) && !window.__t.fading(), { ms: 15000, skip: true }));
    await tab.ev(() => window.__t.wait(500));
    const x = await c5Things(tab), t = thingsIn(x);
    const lines = await tab.ev((n) => window.__lines.slice(n).filter((l) => !l.c5).map((l) => l.text).filter((l) => l !== '▼'), n);
    const T = texts();
    const new5 = lines.filter((l) => T.c5.lit.has(l) && !T.old.lit.has(l) && !T.shared.lit.has(l));
    tab.ok(`${id} (${x.room}): nothing of chapter 5`, !t.length && !new5.length, [...t, ...new5].join(', '));
  }
}

const SEAM_JOBS = [
  {
    name: 'seam-from-4',
    run: async (tab) => {
      const opening = async (label, r) => {
        const s = await tab.state();
        const bad = stepWrong(STEPS[0], s);
        tab.ok(`${label}: the stairs lead to Tuesday morning, Kit alone, nothing in her bag`, !bad.length, bad.join('; '));
        const f = await tab.ev(() => { const s = window.__engine.state; return { four: s.getFlag('chapter4Done'), tie: s.getFlag('tieOn'), seven: !!window.__engine.roomScene.actors.get('numberseven') && window.__engine.roomScene.actors.get('numberseven').x > -100 }; });
        tab.ok(`${label}: chapter 4 stays done, Kit wears her tie, Number Seven is with Wanda`, !!f.four && !!f.tie && !f.seven, JSON.stringify(f));
        const title = said(r).filter((l) => /Chapter 5/.test(l));
        tab.ok(`${label}: the title card comes once`, title.length === 1, said(r).slice(0, 4).join(' | '));
      };
      const stairs = { do: STEPS[0].do, until: 'c5Started' };
      await tab.start('c4-end');
      const before = await tab.ev(() => { const s = window.__engine.state; return { party: [...s.party], active: s.activeChar, c5: !!s.getFlag('c5Started') }; });
      tab.ok('the end of chapter 4: a party of three in the open kitchen, chapter 5 not begun', before.party.length === 3 && !before.c5, JSON.stringify(before));
      tab.ok('the end of chapter 4 shows nothing of chapter 5', !thingsIn(await c5Things(tab)).length, thingsIn(await c5Things(tab)).join(', '));
      // Kept in the quick slot, loaded at once, and in a new page (the next day).
      await tab.saveLoad({ quiet: 500 });
      await opening('after a save at the end of chapter 4', await tab.step(stairs, { skip: true }));
      await tab.start('c5-end');
      const old = await tab.ev(async () => {
        const e = window.__engine, s = e.state;
        window.__t.key('F9');
        const ok = await window.__t.until(() => e.state !== s, { ms: 15000 });
        await window.__t.quiet(1200);
        return { ok, room: e.state.currentRoom, c5: !!e.state.getFlag('c5Started'), done: !!e.state.getFlag('chapter5Done') };
      });
      tab.ok('that save opened in a new page: the end of chapter 4 again', old.ok && old.room === 'kitchen' && !old.c5 && !old.done, JSON.stringify(old));
      await opening('from that save', await tab.step(stairs, { skip: true }));
      // Whoever uses the stairs: Kit wakes up in the kitchen. With Esc.
      for (const id of [S, P]) {
        await tab.jump({ id: `the stairs by ${id}`, from: 'c4-end', active: id, put: { [id]: { room: 'kitchen' } } });
        await opening(`${NAME[id]} uses the stairs`, await tab.step(stairs, id === S ? { esc: ESC_MS } : { skip: true }));
      }
    },
  },
  { name: 'seam-old-kitchen', run: (tab) => oldChapters(tab, ['kitchen', 'classroom']) },
  { name: 'seam-old-canal', run: (tab) => oldChapters(tab, ['canal', 'bedroom']) },
];

/** The tab is closed while a scene that starts by itself runs, after `line`:
 *  the AUTO save (made at the room's door) is opened in a new page. */
async function closedAfter(tab, line) {
  await tab.ev((line) => window.__t.must(() => window.__t.said(line), `"${line}" never came`, { ms: 120000, skip: true }), line);
  await tab.ev(() => {
    // (Kept in the quick slot: the new page makes an AUTO save of its own.)
    const e = window.__engine, key = (slot) => e.slotKey(slot);
    localStorage.setItem(key(0), localStorage.getItem(key(4)));
  });
  await tab.start('c5-end');
  await tab.ev(async () => {
    const e = window.__engine, s = e.state;
    window.__t.key('F9');
    await window.__t.must(() => e.state !== s, 'the save never loaded', { ms: 15000 });
  });
}
/** What the page has heard since it was opened. */
const heard = (tab, line) => tab.ev((line) => window.__t.said(line), line);
SEAM_JOBS.push({
  name: 'seam-closed',
  run: async (tab) => {
    // Tuesday morning.
    await tab.start('c4-end');
    await tab.ev((d) => window.__t.act(...d, { wait: false }), STEPS[0].do);
    await closedAfter(tab, "It's in the garden. It's in the street…");
    await tab.playOut({ skip: true });
    let s = await tab.state();
    const bad = stepWrong(STEPS[0], s);
    tab.ok('the tab closed on Tuesday morning: the save plays it again, from the card on', !bad.length && (await heard(tab, /Chapter 5/)) && (await heard(tab, "Kit Plum! You're late! Today is our class trip!")), bad.join('; '));
    // The next Monday, and THE END.
    await tab.start('c5-goodbye', { quiet: 0 });
    await tab.setFlags({ 'once:c5RuleEight': false, 'once:c5TheEnd': false }); // (a dev scene counts them as told)
    await tab.playOut({ until: 'c5Goodbye', picks: ['Bye, Peanut!', 'See you soon!', 'Toot.'], skip: true });
    await closedAfter(tab, 'Rule number eight: BRING YOUR FRIENDS.');
    await tab.ev(() => window.__t.must(() => window.__t.said('There is NOW!'), 'rule number eight did not come again', { ms: 60000, skip: true }));
    tab.ok('the tab closed on Monday: rule number eight comes again', await heard(tab, 'Rule number eight: BRING YOUR FRIENDS.'));
    await closedAfter(tab, '"TOOT."');
    await tab.playOut({ until: 'chapter5Done', skip: true });
    tab.ok('the tab closed on the last evening: the postcard and THE END come again', (await heard(tab, '"TOOT."')) && (await heard(tab, 'THE END')));
    // Once seen, the save opens the quiet room.
    await closedAfter(tab, 'THE END');
    await tab.quiet(6000);
    s = await tab.state();
    tab.ok('after THE END the save opens the bedroom, and nothing is told again', s.room === 'bedroom' && !(await heard(tab, 'THE END')) && !(await heard(tab, '"TOOT."')), s.room);
  },
});

/** Peanut's actors in the picture (his own, his voice's place, on Kit, as a cat). */
const peanuts = (tab) => tab.ev(() => [...window.__engine.roomScene.actors].filter(([id, a]) => /peanut/i.test(id) && a.x > -100).map(([id]) => id));
const END_JOBS = [
  {
    name: 'end-bedroom',
    run: async (tab) => {
      await tab.start('c5-goodbye', { quiet: 0, de: true });
      await playEnd(tab);
    },
  },
];
async function playEnd(tab) {
  const bye = await tab.playOut({ until: 'c5Goodbye', picks: ['Bye, Peanut!', 'See you soon!', 'Toot.'], skip: true });
  tab.ok('the goodbye: three choices', bye.chosen.length === 3, bye.chosen.join(' | '));
  tab.ok('the canal after it: no Peanut', !(await peanuts(tab)).length, (await peanuts(tab)).join(', '));
  await tab.playOut({ until: 'room:classroom', skip: true });
  const monday = await tab.state();
  tab.ok('Monday, the classroom: Kit alone, no Peanut, no scarf', !(await peanuts(tab)).length && same(monday.party, [K]) && !monday.flags.scarfOn && !monday.items[K].length, JSON.stringify([monday.party, monday.items, await peanuts(tab)]));
  await tab.playOut({ until: 'chapter5Done', skip: true });
  const s = await tab.state();
  const last = await tab.ev(() => {
    const e = window.__engine;
    return { set: e.actors.player.textureSet, tex: e.roomScene.actors.get('player').sprite.texture.key, heard: window.__lines.map((l) => l.text), misses: [...e.glossMisses], de: e.glossOn, scarf: Object.values(e.state.chars).some((c) => c.inventory.some((i) => /scarf/.test(i))) };
  });
  tab.ok('the last evening: the bedroom, chapter5Done, Kit alone, nobody swapped', s.room === 'bedroom' && !!s.flags.chapter5Done && same(s.party, [K]) && !s.swap, JSON.stringify([s.room, s.flags.chapter5Done, s.party, s.swap]));
  tab.ok('"THE END" was shown, once', last.heard.filter((x) => x === 'THE END').length === 1);
  tab.ok('the scarf is gone: not on Kit, not in a bag', !s.flags.scarfOn && !/scarf/.test(last.set) && !/scarf/.test(last.tex) && !last.scarf, `${last.set}, ${last.tex}`);
  tab.ok('the German help was on, and every text had its German (glossMisses empty)', last.de && !last.misses.length, last.misses.join(' | '));
  // The room stays open: things answer, nothing leads out, a save keeps it.
  for (const [verb, spot] of [['lookat', 'postcard5'], ['lookat', 'place'], ['open', 'door'], ['use', 'door'], ['use', 'bed'], ['open', 'hatch'], ['use', 'hatch'], ['open', 'window'], ['use', 'underbed'], ['use', 'mousehole'], ['talkto', 'cupboard']]) {
    const lines = said(await tab.act(verb, null, spot));
    const at = await tab.ev(() => window.__engine.state.currentRoom);
    tab.ok(`the open bedroom: ${verb} ${spot} answers, and Kit stays`, lines.length > 0 && at === 'bedroom', `${lines.join(' | ')} (${at})`);
  }
  const night = said(await tab.act('use', null, 'bed'));
  tab.ok('her bed closes the day: good night, THE END, and the room stays open', night[0] === 'Good night, Peanut. … Toot.' && night.includes('THE END') && (await tab.state()).room === 'bedroom', night.join(' | '));
  tab.ok('the bedroom: no Peanut', !(await peanuts(tab)).length && !(await tab.ev(() => !!window.__t.spot('c5peanut'))), (await peanuts(tab)).join(', '));
  const s1 = await tab.state();
  sameSaved(tab, 'the last evening', await tab.ev(() => window.__t.saveTwice()));
  await tab.quiet(8000);
  const s2 = await tab.state();
  tab.ok('… and nothing starts again after the load', s2.room === 'bedroom' && same(s1.flags, s2.flags), JSON.stringify(differs(s1.flags, s2.flags)));
  // In no other room of the chapter either, were she there.
  await tab.jump({ id: 'the end, classroom', from: 'c5-end', put: { player: { room: 'classroom', pos: { x: 430, y: 434 } } } }, { quiet: 500 });
  tab.ok('after the end, the classroom: no Peanut', !(await peanuts(tab)).length, (await peanuts(tab)).join(', '));
  // (The canal takes her home: nothing of the goodbye comes again.)
  const n = await tab.ev(() => window.__lines.length);
  await tab.ev(async () => {
    const T = window.__t, e = window.__engine;
    const sc = await T.scene({ id: 'the end, canal', from: 'c5-end', put: { player: { room: 'canal', pos: { x: 700, y: 415 } } } });
    if (!(await e.devJump(sc))) throw new Error('the jump to the canal was refused');
    await T.must(() => e.state.currentRoom === 'bedroom' && e.roomScene.roomDef?.id === 'bedroom' && T.settled() && !T.fading(), 'the canal after the end did not take Kit home', { ms: 60000 });
    await T.quiet(1000);
  });
  tab.ok('after the end, the canal: Kit goes home, and nothing is said again', (await tab.ev((n) => window.__lines.slice(n).length, n)) === 0 && !(await peanuts(tab)).length);
}

/** dev.ts's list of once keys: every one the chapter uses (else a developer scene shows a beat again, or never). */
function onceScan(tab) {
  const src = (f) => readFileSync(join(SRC, f), 'utf8');
  const listed = [.../'(\w+)'/g[Symbol.matchAll](/C5_ONCE_KEYS = \[([\s\S]*?)\]/.exec(src('dev.ts'))[1].replace(/\/\/.*/g, ''))].map((m) => m[1]);
  const used = new Set(C5_FILES.flatMap((f) => [...src(f).matchAll(/once\(\s*'(c5\w+)'|once:(c5\w+)/g)].map((m) => m[1] ?? m[2])));
  const missing = [...used].filter((k) => !listed.includes(k));
  tab.ok(`dev.ts lists every once key of the chapter (${used.size})`, used.size > 5 && !missing.length, missing.join(', '));
}

const STATIC_JOBS = [
  { name: 'static-present', browser: false, run: async (tab) => presentScan(tab) },
  { name: 'static-once', browser: false, run: async (tab) => onceScan(tab) },
];

// ---- run ------------------------------------------------------------------------------------------------------------------------------------------------

// The long jobs first, spread over the shards.
const JOBS = [...STATIC_JOBS, ...PLAY_JOBS, ...TIMING_JOBS, ...SWEEP_JOBS, ...HINT_JOBS, ...WRONG_JOBS, ...LESSON_JOBS, ...BADGE_JOBS, ...SEAM_JOBS, ...END_JOBS];

async function runJob(job) {
  const t0 = Date.now(), secs = () => Math.round((Date.now() - t0) / 1000);
  if (job.browser === false) {
    const ok = (label, good, extra = '') => check(`[${job.name}] ${label}`, good, extra);
    await Promise.resolve(job.run({ name: job.name, ok })).catch((err) => ok('ran to the end', false, err.message));
    return;
  }
  let tab;
  try {
    await liveBrowser();
    tab = await newTab(job.name);
  } catch (err) {
    check(`[${job.name}] its tab opened`, false, err?.message ?? String(err));
    return;
  }
  const limit = Number(process.env.C5_JOB_MS ?? 30 * 60 * 1000);
  let timer = null;
  try {
    const running = Promise.resolve().then(() => job.run(tab));
    running.catch(() => {});
    await Promise.race([running, new Promise((_, no) => (timer = setTimeout(() => no(new Error(`the job took more than ${Math.round(limit / 1000)} s (C5_JOB_MS)`)), limit)))]);
  } catch (err) {
    await tab.shot('failed');
    const last = await tab.ev(() => window.__heard.slice(-5).join(' | ')).catch(() => '?');
    tab.ok('ran to the end', false, tab.crashed ? 'the browser tab crashed (out of memory?)' : `${(err?.message ?? String(err)).split('\n')[0]} — last lines: ${last}`);
  } finally {
    clearTimeout(timer);
    await tab.close().catch((err) => check(`[${job.name}] the tab closed`, false, err?.message ?? String(err)));
  }
  console.log(`  (job ${job.name}: ${secs()} s)`);
}

/** Over every line and toast of every tab. */
function postChecks() {
  const lines = ALL_LINES.filter((l) => l.text !== '▼');
  const show = (l) => `[${l.job}] ${l.room}, ${l.who ?? '?'}: "${l.text.replace(/\n/g, ' ')}"`;
  console.log(`\nPOST-CHECKS over ${lines.length} lines and ${ALL_TOASTS.length} toasts:`);
  const judged = lines.filter((l) => l.c5 && l.who && l.seen && l.alive && l.roomNow === l.room);
  const off = judged.filter((l) => !l.inView);
  for (const l of off.slice(0, 30)) console.log(`    ${show(l)} — feet at ${l.x},${l.y} in a ${l.view.w}×${l.view.h} view`);
  check(`speakers on screen: every speaker of a chapter-5 line is inside the picture (${judged.length} lines judged)`, judged.length > 0 && off.length === 0, `${off.length} off screen`);
  const mute = [...lines, ...ALL_TOASTS].filter((l) => l.noGerman);
  for (const l of mute.slice(0, 30)) console.log(`    ${show(l)} — no German`);
  check('German: every line and toast has its German, and no glossMisses in any tab', !mute.length && !MISSES.length, [...new Set(MISSES)].slice(0, 6).join(' | '));
}

const badNames = JOBS.filter((j, i) => JOBS.findIndex((x) => x.name === j.name) !== i || typeof j.run !== 'function');
check(`the jobs: ${JOBS.length}, every name once`, badNames.length === 0, badNames.map((j) => j.name).join(', '));
const only = process.env.C5_JOBS?.split(',').map((x) => x.trim()).filter(Boolean);
const chosen = JOBS.filter((j) => !only?.length || only.some((s) => j.name.includes(s)));
if (only?.length) check(`C5_JOBS names jobs: ${chosen.map((j) => j.name).join(', ')}`, chosen.length > 0);
for (const job of chosen.filter((j) => j.browser === false)) await runJob(job);
const [, shard, shards] = (/^([1-9]\d*)\/([1-9]\d*)$/.exec(process.env.C5_SHARD ?? '1/1') ?? []).map(Number);
check('C5_SHARD is <k>/<n> with k from 1 to n', shard <= shards, process.env.C5_SHARD ?? 'not set: all jobs');
const tabJobs = chosen.filter((j) => j.browser !== false).filter((_, i) => i % shards === shard - 1);
if (process.env.C5_SHARD) console.log(`  (C5_SHARD ${process.env.C5_SHARD}: ${tabJobs.map((j) => j.name).join(', ') || 'no job'})`);
if (tabJobs.length) {
  // A tab keeps about one CPU busy; one is kept for the browser, Vite and node (as in verify-chapter4).
  const cpus = Math.max(1, availableParallelism() - 1);
  let limit = tabLimit(tabJobs.length, 'C5_PARALLEL');
  if (!(Number(process.env.C5_PARALLEL) > 0)) limit = Math.min(limit, cpus);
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
  console.log(`\nMEASURED: the longest stretch without control of each step (game clock, German help off; warn ${TIME_WARN} s, fail ${TIME_FAIL} s):`);
  MEASURED.sort((x, y) => stepAt(x.id) - stepAt(y.id));
  for (const t of MEASURED) console.log(`  ${t.id.padEnd(4)} ${t.name.padEnd(34)} ${t.got.toFixed(1).padStart(5)} s  (table ${t.want ?? '–'})${t.got > TIME_FAIL ? ' FAIL' : t.got > TIME_WARN + 0.05 ? ' WARN' : ''}`);
}
console.log(`  (${WARNINGS.length} warnings; the suite took ${Math.round((Date.now() - suiteT0) / 1000)} s)`);
