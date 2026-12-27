import { chromium } from 'playwright';
import { evaluateSafe, makeSettle, untilClickMayAct } from './helpers.mjs';

// "Just Add Water!" — the English adventure for beginners: the title-screen
// picker (SPIEL · ENGLISH · DEMO), the English UI, the German help (the DE
// button, the G key, the options row; remembered per game) on speech,
// sentence line, verbs, choices and toasts, every developer scene, a quick
// load right after a short Peanut scene, and the whole chapter played
// through the real UI with the German help on — after which no text the
// player saw may be missing its German (`engine.glossMisses` stays empty).

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOT = process.env.SHOT_DIR ?? '.';
const withGame = (id, params = {}) => {
  const u = new URL(BASE);
  u.searchParams.set('game', id);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const check = (label, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };
let page, settle, settleAll;
/** Every text shown without its German, over all the pages of the suite: a
 *  reload or a new tab starts a new engine with an empty `glossMisses`, so a
 *  page's misses are gathered here before it goes. */
const misses = new Set();
const gatherMisses = async () => {
  for (const m of (await page?.evaluate(() => [...(window.__engine?.glossMisses ?? [])]).catch(() => [])) ?? []) misses.add(m);
};
/** A new tab in a new browser context (no saves, no settings) — and with it a
 *  new renderer process: one that has loaded the demo keeps its memory, and a
 *  tab killed for memory (the test machines are shared) would leave every
 *  later step waiting, so a crash ends the suite. */
const newPage = async () => {
  await gatherMisses();
  await page?.close();
  page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && m.text().startsWith('lang.ts'))) errors.push(m.text()); });
  page.on('crash', () => { check('the browser tab did not crash', false, '(out of memory?)'); process.exit(1); });
  settle = makeSettle(page, { stopAtChoices: true, interval: 200 });
  settleAll = makeSettle(page, { interval: 200 });
};
await newPage();

let box;
const gx = (x) => box.x + (x / 960) * box.width;
const gy = (y) => box.y + (y / 600) * box.height;
const click = (x, y, opts = {}) => page.mouse.click(gx(x), gy(y), opts);
const ev = (fn, arg) => evaluateSafe(page, fn, arg);
const wait = (ms) => page.waitForTimeout(ms);
/** Poll `fn` until it is truthy (true), or give up after `ms` (false). */
const until = async (fn, ms = 10000, every = 150) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(every)) if (await fn()) return true;
  return !!(await fn());
};
const open = async (url) => {
  await gatherMisses();
  await page.goto(url, { timeout: 90000 }); // a busy machine can take a while to serve the dev build
  await page.waitForTimeout(3000);
  box = await page.locator('canvas').boundingBox();
};
const flag = (k) => ev((k) => window.__engine.state.getFlag(k), k);
const inv = () => ev(() => [...window.__engine.state.inventory]);
const room = () => ev(() => window.__engine.state.currentRoom);

// --- the title: three games, pick the English one -----------------------------
await open(withGame('goa'));
check('the launcher lists the adventure, the English game and the demo', await ev(() => window.__engine.launcher.games.map((g) => g.id).join(',') === 'goa,english,demo'));
// SPIEL · ENGLISH · DEMO — click until the reload starts: the title can take
// longer than open()'s wait to come up on a busy machine.
for (let i = 0; i < 60 && !page.url().includes('game=english'); i++) { await click(501, 62); await page.waitForTimeout(500); }
await page.waitForURL(/game=english/);
await page.waitForTimeout(3000);
box = await page.locator('canvas').boundingBox();
check('picking ENGLISH loads the English game', await ev(() => window.__engine.launcher.current === 'english' && window.__engine.startRoom === 'bedroom'));
check('its UI is English', await ev(() => window.__engine.strings.verbs.lookat === 'Look at' && window.__engine.strings.verbs.pickup === 'Pick up'));
check('it offers German help on a DE button', await ev(() => window.__engine.offersGloss && window.__engine.glossButton === 'DE'));
check('the German help is off by default', await ev(() => window.__engine.glossOn === false));
await page.screenshot({ path: `${SHOT}/english-01-title.png` });

// --- the game starts in Kit's bedroom with her phone ------------------------
await click(480, 300);
await page.waitForTimeout(2000);
await settleAll();
// (the opening's rest plays by itself after the player's turn)
await until(() => flag('once:introGlass'), 20000);
await settleAll();
check('a new game starts in the bedroom', (await room()) === 'bedroom');
check('Kit has her mobile phone', (await inv()).join(',') === 'phone');

// --- German help: the DE button, the G key, remembered -----------------------
const deButton = () => ev(() => { const b = window.__engine.uiScene.glossButton.getBounds(); return { x: b.centerX, y: b.centerY }; });
const de = await deButton();
await click(de.x, de.y);
await page.waitForTimeout(300);
check('the DE button switches the German help on', await ev(() => window.__engine.glossOn === true));
check('… and says so in a toast, its German under it', await ev(() => {
  const e = window.__engine, toast = e.uiScene.toastText, [en, de] = toast.text.split('\n');
  return toast.alpha > 0 && !!de && de === e.glossOf(en);
}));
check('the verbs carry their German', await ev(() => window.__engine.glossOf('Look at') === 'Schau an' && window.__engine.glossOf('Pick up') === 'Nimm'));
check('names carry their German', await ev(() => window.__engine.glossOf('mobile phone') === 'Handy'));
// The sentence line, with the pointer on a hotspot: "Walk to window", and
// beside it "Gehe zu · Fenster".
const win = await ev(() => {
  const rs = window.__engine.roomScene, h = rs.roomDef.hotspots.find((x) => x.id === 'window');
  return { x: h.rect.x + h.rect.w / 2, y: h.rect.y + h.rect.h / 2, name: h.name };
});
await page.mouse.move(gx(win.x), gy(win.y));
await page.waitForTimeout(300);
check('the sentence line carries the German of the hotspot under the pointer', await ev((name) => {
  const e = window.__engine, ui = e.uiScene;
  return ui.sentenceText.text.endsWith(` ${name}`) && ui.sentenceGloss.visible && ui.sentenceGloss.text.endsWith(` · ${e.glossOf(name)}`);
}, win.name));
// The row in the options panel switches it too (off, and on again).
const uiPoint = (key) => ev((key) => { const b = window.__engine.uiScene[key].getBounds(); return { x: b.centerX, y: b.centerY }; }, key);
const gear = await uiPoint('optionsButton');
await click(gear.x, gear.y);
await until(() => ev(() => window.__engine.menuOpen), 3000);
await page.waitForTimeout(300); // (a click right as the panel opens can miss its row)
const row = await uiPoint('glossToggle');
const byRow = async (on) => {
  await click(row.x, row.y);
  return until(() => ev((on) => window.__engine.glossOn === on, on), 2000, 100);
};
const offByRow = await byRow(false);
check('the row in the options panel switches it off and on', offByRow && (await byRow(true)));
await click(gear.x, gear.y);
await until(() => ev(() => !window.__engine.menuOpen), 3000);
await page.keyboard.press('g');
await page.waitForTimeout(300);
check('G switches it off again', await ev(() => window.__engine.glossOn === false));
await page.keyboard.press('g');
await page.waitForTimeout(300);

// --- the sentence line in a scene the player only watches -----------------
// (GameContent.blankSentenceInScenes): blank, and no verb lit, while Kit
// carries out "Look at window"; back once the player can act again.
const verbPoint = (id) => ev((id) => { const b = window.__engine.uiScene.verbTexts.get(id).getBounds(); return { x: b.centerX, y: b.centerY }; }, id);
const lookAt = await verbPoint('lookat');
await click(lookAt.x, lookAt.y);
await page.waitForTimeout(200);
await page.mouse.move(gx(win.x), gy(win.y));
await page.waitForTimeout(200);
const sentenceBefore = await ev(() => window.__engine.uiScene.sentenceText.text);
await click(win.x, win.y);
await until(() => ev(() => window.__engine.busy && !window.__engine.interruptible), 8000, 50);
// The UI looks once per frame (UIScene.update), and the walk's end hands the
// scene over after that frame's update: read the line a frame later.
await ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const inScene = await ev(() => {
  const e = window.__engine, ui = e.uiScene;
  return { watching: e.busy && !e.interruptible, text: ui.sentenceText.text, gloss: ui.sentenceGloss.visible, lit: [...ui.verbTexts].filter(([, t]) => t.style.color === e.theme.verbSelected).map(([id]) => id) };
});
await settleAll();
await page.waitForTimeout(300);
const sentenceAfter = await ev(() => window.__engine.uiScene.sentenceText.text);
check('in a scene the player only watches, the sentence line is blank and no verb is lit; afterwards the line is back',
  sentenceBefore === `Look at ${win.name}` && inScene.watching && inScene.text === '' && !inScene.gloss && inScene.lit.length === 0 && sentenceAfter.startsWith('Walk to'),
  JSON.stringify({ sentenceBefore, inScene, sentenceAfter }));

// --- reading pace: lines stay up three times as long for learners ----------
// The engine's formula (Engine.lineTime), with GameContent.readingPace: the
// English stretched by the pace, the German under it (the children's own
// language) and the floors by its square root. The times are read off the
// line's own timers: the game clock that runs them smooths its frame times,
// so a stopwatch on a loaded machine is off by more than the margins here.
const lineMs = (text, gloss, speed, pace) => {
  const len = text.length * pace + (gloss ? gloss.length * 0.8 * Math.sqrt(pace) : 0);
  const byLength = Math.min((gloss ? 10000 : 7000) * pace, Math.max(1400 * Math.sqrt(pace), len * 55));
  return Math.max(600 * Math.sqrt(pace), byLength * (1.75 - 1.5 * speed));
};
check('the English game reads at pace 3', await ev(() => window.__engine.readingPace === 3));
const kitLine = () => ev(() => {
  const a = window.__engine.roomScene.actors.get(window.__engine.state.activeChar);
  return { text: a.speech?.text ?? null, pose: a.pose, cue: a.holdCue ? +a.holdCue.alpha.toFixed(2) : null, cueColor: a.holdCue?.style.color ?? null, talkColor: a.def.talkColor, line: a.speechTimer?.delay ?? null, talk: a.talkTimer?.delay ?? null };
});
// (Texts the game translates when it loads — look-at lines — so the German is known.)
for (const [text, glossOn] of [['Ducks.', false], ['A pigeon. Coo, coo!', false], ['A pigeon. Coo, coo!', true]]) {
  await ev((on) => window.__engine.setGloss(on), glossOn);
  const { speed, gloss } = await ev((text) => ({ speed: window.__engine.textSpeed, gloss: window.__engine.glossOf(text) }), text);
  await ev((text) => { void window.__engine.runScript(text, ''); }, text); // a scene line
  await wait(100);
  const got = await kitLine();
  const want = lineMs(text, gloss, speed, 3);
  check(`"${text}"${gloss ? ' with its German' : ''} stays up as long as pace 3 says`, got.text === text && Math.abs(got.line - want) < 1,
    `(${Math.round(got.line)} ms, expected ${Math.round(want)}; pace 1 would be ${Math.round(lineMs(text, gloss, speed, 1))})`);
  check('… while the mouth moves only as long as at pace 1, without the German', Math.abs(got.talk - lineMs(text, null, speed, 1)) < 1, `(${Math.round(got.talk)} ms)`);
  if (glossOn) {
    // Once said, the speaker is quiet and a steady ▼ says a click goes on:
    // nearly opaque (outline and all, for busy backgrounds), in a duller
    // shade of Kit's colour than the blinking one at the click stop.
    await wait(got.talk + 400);
    const said = await kitLine();
    check('… after it, Kit is idle, the line still up, a still ▼ beside it', said.text === text && said.pose === 'idle' && said.cue === 0.9 && said.cueColor !== said.talkColor, JSON.stringify(said));
    await page.screenshot({ path: `${SHOT}/english-pace-cue.png` });
  }
  await ev(() => window.__engine.events.emit('skipLine'));
  await settleAll();
}
// One by the stopwatch, with a wide margin: the line really stays up long.
const stopwatch = await ev(async () => {
  const t0 = performance.now();
  await window.__engine.makeContext().playerSay('A pigeon. Coo, coo!');
  return performance.now() - t0;
});
const pigeon = await ev(() => ({ speed: window.__engine.textSpeed, gloss: window.__engine.glossOf('A pigeon. Coo, coo!') }));
const pigeonMs = lineMs('A pigeon. Coo, coo!', pigeon.gloss, pigeon.speed, 3);
check('… and by the stopwatch, too', stopwatch > 0.85 * pigeonMs && stopwatch < pigeonMs + 2000, `(${Math.round(stopwatch)} ms, expected ${Math.round(pigeonMs)})`);
await ev(() => window.__engine.setGloss(true));
check('… the German help is on again', await ev(() => window.__engine.glossOn === true));
await ev(() => { const e = window.__engine; e.uiScene.toast(e.strings.pickedUp(e.items.phone.name)); });
await wait(2500);
// A toast stays up as long as a line of its length, at least three times the
// usual 1.8 s and at most 12 s (chapter 4's longest took 12 s to read and were
// gone after 5.4).
const toastMs = (text, de, speed) => Math.max(5400, Math.min(12000, lineMs(text, de, speed, 3)));
const pickedUp = await ev(() => {
  const e = window.__engine, ui = e.uiScene, text = e.strings.pickedUp(e.items.phone.name);
  return { text, de: e.glossOf(text), speed: e.textSpeed, ms: ui.toastTimer.delay, alpha: ui.toastText.alpha };
});
check('a toast stays up as long as a line of its length, too', !!pickedUp.de && pickedUp.ms > 5400 && Math.abs(pickedUp.ms - toastMs(pickedUp.text, pickedUp.de, pickedUp.speed)) < 1 && pickedUp.alpha === 1, `("${pickedUp.text}": ${Math.round(pickedUp.ms)} ms)`);
check('… a short one 5.4 s, a very long one 12 s', await ev(() => {
  const e = window.__engine;
  return e.toastTime('OK!', null) === 5400 && e.toastTime('Look at the big elephant. '.repeat(6), null) === 12000;
}));

// Background chatter (an ambient's line) makes way for a scene's line, and is
// never held for a click — not even when it starts during a scene.
const voice = await ev(() => [...window.__engine.roomScene.actors.keys()].find((id) => id !== window.__engine.state.activeChar));
const voiceText = (id) => ev((id) => window.__engine.roomScene.actors.get(id).speech?.text ?? null, id);
await ev((id) => { void window.__engine.makeContext({ ambient: true }).say(id, 'Ducks.'); }, voice);
await wait(200);
const chatterUp = (await voiceText(voice)) === 'Ducks.';
await ev(() => { void window.__engine.runScript('A pigeon. Coo, coo!', ''); });
await wait(150);
check('an ambient line goes when a scene line starts', chatterUp && (await voiceText(voice)) === null, `(${voice})`);
await ev(() => window.__engine.setTextSpeed(0)); // the click stop
await wait(100);
const chatterMs = await ev(async (id) => {
  const e = window.__engine, t0 = e.roomScene.time.now;
  // (held for a click by mistake, it would never end: give up after 15 s)
  await Promise.race([e.makeContext({ ambient: true }).say(id, 'Ducks.'), new Promise((r) => setTimeout(r, 15000))]);
  return { up: Math.round(e.roomScene.time.now - t0), sceneLine: e.roomScene.actors.get(e.state.activeChar).speech?.text ?? null };
}, voice);
check('… and one said during a scene times out even at the click stop, while the scene\'s line waits', chatterMs.up < 15000 && chatterMs.sceneLine === 'A pigeon. Coo, coo!', JSON.stringify(chatterMs));
await ev(() => window.__engine.setTextSpeed(0.35));
await settleAll();

// A timed title card stays at least as long as its text takes to read, and a
// click ends it early (not in its first half second, though).
const cardUp = () => ev(() => window.__engine.roomScene.children.list.some((o) => o.type === 'Text' && o.style?.fontSize === '52px' && o.active));
await ev(() => { void window.__engine.runScript(async (ctx) => { await ctx.showTitle('Ducks.', 8000); }, ''); });
await wait(150);
await click(480, 200); // too early: a click meant for the line before the card
await wait(900);
const keptEarly = await cardUp();
await click(480, 200);
const cardGone = await until(async () => !(await cardUp()) && !(await ev(() => window.__engine.busy)), 2500, 100);
check('a click ends a timed title card early (but not in its first half second)', keptEarly && cardGone);
// Up longer than the script asked (600 ms here), the card shows a blinking ▼
// under it from then on, in its colour; it goes with the card.
const cardCue = () => ev(() => {
  const objs = window.__engine.roomScene.children.list.filter((o) => o.type === 'Text' && o.active);
  const card = objs.find((o) => o.style?.fontSize === '52px');
  const cue = objs.find((o) => o.text === '▼' && o.style?.fontSize === '26px');
  return cue ? { x: Math.round(cue.x), below: !!card && cue.y > card.y, color: cue.style.color, alpha: +cue.alpha.toFixed(2) } : null;
});
await ev(() => { void window.__engine.runScript(async (ctx) => { await ctx.showTitle('Ducks.', 600); }, ''); });
await wait(300);
const cueBefore = await cardCue();
await wait(600);
const cueAfter = await cardCue();
await page.screenshot({ path: `${SHOT}/english-title-cue.png` });
check('a title card up past its scripted time shows a ▼ under it, in its colour', cueBefore === null && cueAfter?.x === 480 && cueAfter.below && cueAfter.color === '#ffe066', JSON.stringify({ cueBefore, cueAfter }));
const blinks = new Set();
for (let i = 0; i < 8; i++) { blinks.add((await cardCue())?.alpha); await wait(150); }
check('… blinking', blinks.has(1) && blinks.has(0.4), JSON.stringify([...blinks]));
await click(480, 200);
const cueGone = await until(async () => !(await cardUp()) && (await cardCue()) === null && !(await ev(() => window.__engine.busy)), 2500, 100);
check('… and it goes with the card', cueGone);
check('a title card stays at least as long as its text takes to read', await ev(() => window.__engine.lineTime('JUST ADD WATER!\nChapter 1: A Very Small Problem', 'Kapitel 1: Ein sehr kleines Problem') > 3400 * 3));

await open(withGame('english'));
check('the choice is remembered for the English game', await ev(() => window.__engine.glossOn === true));
await open(withGame('demo'));
check('… and only for it: the demo has no German help', await ev(() => window.__engine.offersGloss === false && window.__engine.glossOn === false && !window.__engine.uiScene?.glossButton));
check('the demo keeps the engine\'s own reading pace (1): any toast 1.8 s', await ev(() => window.__engine.readingPace === 1 && window.__engine.toastTime('Look at the big elephant. '.repeat(6), null) === 1800));

// --- every developer scene opens cleanly --------------------------------------
await open(withGame('english', { dev: '' }));
await click(480, 300);
await page.waitForTimeout(2000);
await settleAll();
const scenes = await ev(() => window.__engine.devScenes.map((s) => ({ id: s.id, room: s.room })));
check('every room has developer scenes', ['bedroom', 'kitchen', 'market', 'canteen', 'classroom'].every((r) => scenes.some((s) => s.room === r)), scenes.map((s) => s.id).join(' '));
/** The room's state starts a scene from one of its ambients a moment after
 *  the room is in: chapter 2's handover in the classroom, the evening card
 *  and sting in the attic. (In the page, so the page-side waits below can use it.) */
const SELF_STARTING = `(() => {
  const s = window.__engine.state, f = (k) => !!s.getFlag(k);
  return (s.currentRoom === 'classroom' && f('chapterDone') && !f('c2Started')) || (s.currentRoom === 'attic' && f('peanutSmall') && !f('chapter2Done'));
})()`;
const selfStarting = () => ev(SELF_STARTING);
// Some scenes end in a dialog waiting for a choice (Mrs Twigg's question, the
// talk): a jump is refused then, so the next scene starts from its link.
// Chapter 5's last sneeze ends the picture on the square: it goes on at the canal.
const ENDS_IN = { 'c5-sneeze': 'canal' };
let inDialog = false;
for (const s of scenes) {
  const before = errors.length;
  let ok = true;
  if (inDialog) {
    await open(withGame('english', { dev: s.id }));
    await click(480, 300);
  } else {
    // The jump in the page, in the frame nothing runs: a scene before may
    // have given the player a turn (Wanda's in c2-classroom-quiet, the
    // market's after Mum's bus), whose rest starts by itself 6 s later —
    // across round trips to the browser a jump could come in the middle of
    // it and be refused. Lines skipped meanwhile.
    ok = await ev(async (id) => {
      const e = window.__engine, w0 = performance.now();
      let skipped = 0;
      while (e.busy || e.dialogMode) {
        if (performance.now() - w0 > 90000) return false;
        if (e.busy && !e.interruptible && performance.now() - skipped > 150) {
          skipped = performance.now();
          e.events.emit('skipLine');
        }
        await new Promise((r) => requestAnimationFrame(r));
      }
      return e.devJump(e.devScenes.find((x) => x.id === id));
    }, s.id);
  }
  await until(() => ev((r) => window.__engine.roomScene?.roomDef?.id === r && window.__engine.state.currentRoom === r, s.room), 15000);
  await page.waitForTimeout(400);
  await settle();
  const endsIn = ENDS_IN[s.id] ?? s.room;
  if (endsIn !== s.room) {
    await until(() => ev((r) => window.__engine.roomScene?.roomDef?.id === r && !window.__engine.busy, endsIn), 60000);
    await settle();
  }
  // Two scenes start a scene of their own from a room ambient, a moment
  // after the room is in (on a cold load, more than a second): the handover
  // to chapter 2 (classroom-end) and the evening (c2-evening: the card, then
  // after the player's turn the sting). Until it has run, the next jump
  // would be refused (or come in the middle of it).
  if (await selfStarting()) {
    await until(async () => {
      await settle();
      return !(await selfStarting());
    }, 90000);
    await settle();
  }
  inDialog = await ev(() => window.__engine.dialogMode);
  check(`dev scene ${s.id}`, ok !== false && (await room()) === endsIn && errors.length === before, errors.slice(before).join(' | '));
}

// Kit's phone call in the finale: 'phone' with its talking variant
// 'phonetalk' (ctx.animate's `talk`) — her mouth moves while she says her
// line and stops once it is said (the pace-1 time), also while the line
// waits for a click at the text speed's left stop.
// The scene starts chapter 2 by itself (the handover, from a classroom
// ambient), and gives the player a turn whose rest (Kit's plan) starts 6 s
// later: the call is placed in the page, in the frame the handover has ended
// and nothing runs, and Kit is looked at there too, on the game clock.
await open(withGame('english', { dev: 'classroom-end' }));
await click(480, 300);
await until(() => ev(() => window.__engine.roomScene?.roomDef?.id === 'classroom' && window.__engine.state.currentRoom === 'classroom'), 15000);
const phone = await ev(async (SELF_STARTING) => {
  const e = window.__engine, raf = () => new Promise((r) => requestAnimationFrame(r));
  const selfStarting = () => (0, eval)(SELF_STARTING);
  const gameWait = async (ms) => {
    const t0 = e.gameTime;
    while (e.gameTime - t0 < ms) await raf();
  };
  const kitAnim = () => {
    const a = e.roomScene.actors.get(e.state.activeChar);
    return { anim: a.sprite.anims.currentAnim?.key ?? null, text: a.speech?.text ?? null };
  };
  // As the dev-scene loop above: until the handover has run and nothing
  // runs (lines skipped), 90 s at most.
  const w0 = performance.now();
  let skipped = 0;
  while (e.busy || e.dialogMode || !e.clickMayAct || selfStarting()) {
    if (performance.now() - w0 > 90000) return { err: `the handover never ended (busy ${e.busy}, dialog ${e.dialogMode}, c2Started ${!!e.state.getFlag('c2Started')})` };
    if (e.busy && !e.interruptible && performance.now() - skipped > 150) {
      skipped = performance.now();
      e.events.emit('skipLine');
    }
    await raf();
  }
  e.setTextSpeed(0);
  const busyBefore = e.busy;
  void e.runScript(async (ctx) => { await ctx.animate('player', 'phone', { talk: 'phonetalk' }); await ctx.playerSay('Hello?'); await ctx.animate('player', null); }, '');
  if (!e.busy) return { err: `the call was refused (engine busy before it: ${busyBefore})` };
  await gameWait(200);
  const talking = kitAnim();
  await gameWait(e.lineTime('Hello?', null, 1) + 400);
  return { busyBefore, talking, said: kitAnim() };
}, SELF_STARTING);
await page.screenshot({ path: `${SHOT}/english-phone-said.png` });
if (phone.err) check('on the phone, Kit talks while she says her line', false, phone.err);
const onPhoneTalking = phone.talking ?? {}, onPhoneSaid = phone.said ?? {};
const kitAnim = () => ev(() => {
  const a = window.__engine.roomScene.actors.get(window.__engine.state.activeChar);
  return { anim: a.sprite.anims.currentAnim?.key ?? null, text: a.speech?.text ?? null };
});
if (!phone.err) check('on the phone, Kit talks while she says her line', /-phonetalk-/.test(onPhoneTalking.anim) && onPhoneTalking.text === 'Hello?', JSON.stringify(onPhoneTalking));
check('… and listens once it is said, while the line waits for a click', /-phone-/.test(onPhoneSaid.anim) && onPhoneSaid.text === 'Hello?', JSON.stringify(onPhoneSaid));
await ev(() => window.__engine.events.emit('skipLine'));
await settleAll();
check('… and is back to normal posing after the call', !/-phone/.test((await kitAnim()).anim));
await ev(() => window.__engine.setTextSpeed(0.35));

// --- chapter 1 can't be left without the peanuts (Wanda's straw hangs on them) ---
// The options opened in the walk past the stall: Peanut dives into the bag
// once they are closed (his escape was lost then, and Kit could go to school
// without the peanuts, with no way back). And saves already in that state.
await open(withGame('english', { dev: 'market' }));
await click(480, 300);
await until(() => ev(() => window.__engine.roomScene?.roomDef?.id === 'market' && !window.__engine.busy), 20000);
await page.waitForTimeout(600);
await settleAll();
await click(560, 410);
const menuWalk = await ev(async () => {
  const e = window.__engine, raf = () => new Promise((r) => requestAnimationFrame(r)), w0 = performance.now();
  const x = () => e.roomScene.actors.get('player').x;
  while (x() < 300 && performance.now() - w0 < 30000) await raf();
  e.uiScene.toggleOptions(true);
  const from = x();
  while ((e.busy || x() < 500) && performance.now() - w0 < 30000) await raf();
  return { from, to: x(), escaped: !!e.state.getFlag('peanutEscaped') };
});
await page.keyboard.press('Escape');
await until(() => ev(() => !!window.__engine.state.getFlag('peanutEscaped')), 20000);
await settleAll();
check('the options open in the walk past the stall: Peanut still dives into the bag', menuWalk.from < 380 && menuWalk.to > 500 && !menuWalk.escaped && (await ev(() => !!window.__engine.state.getFlag('peanutEscaped') && !window.__engine.state.hasItem('peanut'))), JSON.stringify(menuWalk));
/** Jump to a chapter-1 scene, bring it into an old save's state (Kit at x,
 *  no peanuts bought, Peanut in the bag or not), save and load it, and wait until `done`. */
const oldSave = async (scene, items, x, done, escaped = false) => {
  await ev((id) => window.__engine.devJump(window.__engine.devScenes.find((s) => s.id === id)), scene);
  await page.waitForTimeout(400);
  await settleAll();
  const saved = await ev(async ([items, x, escaped]) => {
    const e = window.__engine, p = e.roomScene.actors.get('player');
    e.state.setFlag('peanutEscaped', escaped);
    e.state.setFlag('peanutBought', false);
    e.state.inventory.splice(0, e.state.inventory.length, ...items);
    if (x) p.setPosition(x, 410);
    return e.save(3) !== false && (await e.load(3)) !== false;
  }, [items, x, escaped]);
  await until(() => ev(done), 20000);
  await settleAll();
  return saved;
};
const OLD_ITEMS = ['phone', 'peanut', 'pencilcase', 'fiftypence'];
const oldMarket = await oldSave('market-crowd', OLD_ITEMS, 700, () => !!window.__engine.state.getFlag('peanutEscaped'));
check('a save past the stall, the crowd gone, no peanuts: Peanut dives into the bag', oldMarket && (await ev(() => !!window.__engine.state.getFlag('peanutEscaped') && !window.__engine.state.hasItem('peanut') && window.__engine.state.hasItem('fiftypence'))));
const noBus = await ev(async () => {
  const e = window.__engine, w0 = performance.now();
  void e.runScript(e.roomScene.roomDef.hotspots.find((h) => h.id === 'bus').on.use, '');
  const line = () => e.roomScene.actors.get('player').speech?.text;
  while (!line() && performance.now() - w0 < 5000) await new Promise((r) => requestAnimationFrame(r));
  return line();
});
await settleAll();
check('… and no bus without him', noBus === 'Not without Peanut!' && (await room()) === 'market' && !(await ev(() => !!window.__engine.state.getFlag('busTaken'))), String(noBus));
const oldCanteen = await oldSave('canteen', OLD_ITEMS, 0, () => window.__engine.state.hasItem('peanuts'));
check('a save already in the canteen without them: a bag of peanuts for the fifty pence', oldCanteen && (await ev(() => window.__engine.state.inventory.join())) === 'phone,peanut,pencilcase,peanuts', await ev(() => window.__engine.state.inventory.join()));
const leftBehind = await oldSave('canteen', OLD_ITEMS.filter((i) => i !== 'peanut'), 0, () => window.__engine.state.hasItem('peanuts'), true);
check('… and one that left Peanut in the bag at the market: he is there too', leftBehind && (await ev(() => window.__engine.state.inventory.join())) === 'phone,pencilcase,peanut,peanuts', await ev(() => window.__engine.state.inventory.join()));

// --- the whole chapter, with German help on ----------------------------------
// A NEW game from the title screen, played to "TO BE CONTINUED…" through the
// real UI: a verb from the grid, an item from its inventory slot, a hotspot in
// the room, dialog choices by their text. The rooms are still being polished,
// so nothing is clicked at fixed pixels: a hotspot's point comes from the
// engine (a point where hotspotAt() finds it, on screen and clear of the
// characters walking about), a slot from the item's place in the inventory, a
// choice from its text, a verb from the grid. It runs in a new browser context
// (see newPage): no saves, no settings — the German help starts off and the
// chapter switches it on itself. __engine is only read (speech lines are
// skipped through helpers.mjs), never used to act. Every step is checked by
// flags, inventory and room; a line is checked word for word only where it is
// the only sign of what happened (the wrong answers, the wrong bus), else by
// a key word or not at all, so a reworded line doesn't read as a broken
// puzzle. An action that can't be done at all throws, and the rest of the
// chapter is reported as one FAIL.

const chapterT0 = Date.now();
const has = async (id) => (await inv()).includes(id);
/** Every line spoken in the chapter. The room scene's own Phaser event
 *  for each new text object — only listened to — notes the line as it
 *  appears, so a line that settle() skips at once is heard all the same;
 *  the German under it (the italic gloss) is noted apart, with its room.
 *  Installed in the frame the room scene comes up, before the opening scene
 *  says a word. */
const listen = () => page.waitForFunction(() => {
  const rs = window.__engine.roomScene;
  if (!rs) return false;
  if (!window.__heard) {
    window.__heard = [];
    window.__glossed = [];
    rs.sys.events.on('addedtoscene', (o) => {
      if (o.type !== 'Text' || !o.text) return;
      if (o.style?.fontStyle === 'italic') window.__glossed.push({ text: o.text, room: window.__engine.state.currentRoom });
      else window.__heard.push(o.text);
    });
  }
  return true;
}, null, { polling: 'raf', timeout: 30000 });
const heard = () => ev(() => window.__heard ?? []);
/** Was `line` (a string: word for word; a RegExp: a line it matches) spoken
 *  since the `mark()`ed point? */
const said = async (line, since = 0) => (await heard()).slice(since).some((l) => (typeof line === 'string' ? l === line : line.test(l)));
const mark = async () => (await heard()).length;
/** Was anything spoken since the `mark()`ed point? */
const saidAny = async (since) => (await mark()) > since;
const glossedLines = () => ev(() => window.__glossed ?? []);
/** Was the game's German of `line` shown under it? */
const glossedAs = async (line) => {
  const de = await ev((l) => window.__engine.glossOf(l), line);
  return !!de && (await glossedLines()).some((g) => g.text === de);
};
const lastLines = async (n = 5) => (await heard().catch(() => [])).slice(-n).join(' | ');
/** The room counts every click it acts on (a walk or an interaction). */
const seq = () => ev(() => window.__engine.roomScene.interactionSeq);
const camX = () => ev(() => window.__engine.roomScene.cameras.main.scrollX);
/** The camera follows Kit with a lag: wait until it stands still. */
const camSettle = async () => {
  let last = await camX();
  for (let i = 0; i < 40; i++) {
    await wait(100);
    const x = await camX();
    if (Math.abs(x - last) < 0.5) return;
    last = x;
  }
};

/** Where to click a hotspot now: a point (world and screen) where the room's
 *  own hit test finds it — on screen if possible, away from the characters
 *  (they walk about, and a character wins over what is behind it), near its
 *  middle. Null if the hotspot isn't there. */
const spot = (id) => ev((id) => {
  const e = window.__engine, rs = e.roomScene, c = rs.cameras.main;
  const shown = (h) => !h.visible || h.visible(e.state);
  const hs = rs.roomDef.hotspots.find((h) => h.id === id && shown(h));
  if (!hs) return null;
  let box, mid;
  if (hs.actor) {
    const a = rs.actors.get(hs.actor);
    if (!a) return null;
    const b = a.sprite.getBounds();
    box = { x: b.x, y: b.y, w: b.width, h: b.height };
    mid = { x: a.x, y: a.y - a.sprite.displayHeight * 0.55 };
  } else if (hs.rect) {
    box = { ...hs.rect };
    mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  } else if (hs.polygon) {
    const xs = hs.polygon.map((p) => p.x), ys = hs.polygon.map((p) => p.y);
    box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  } else return null;
  const others = rs.roomDef.hotspots
    .filter((h) => h.actor && h.id !== id && shown(h))
    .map((h) => rs.actors.get(h.actor)?.sprite.getBounds())
    .filter(Boolean);
  const step = Math.max(2, Math.min(box.w, box.h) / 14);
  let best = null;
  for (let y = box.y + 1; y < box.y + box.h; y += step) {
    for (let x = box.x + 1; x < box.x + box.w; x += step) {
      if (rs.hotspotAt({ x, y })?.id !== id) continue;
      const sx = x - c.scrollX, sy = y - c.scrollY;
      // (not under the DE button and the options gear, top right)
      const onScreen = sx > 6 && sx < 954 && sy > 6 && sy < 444 && !(sx > 790 && sy < 50);
      const clear = Math.min(80, ...others.map((b) => Math.max(b.x - x, x - b.right, b.y - y, y - b.bottom)));
      const score = (onScreen ? 0 : 1e6) - clear * 100 + Math.hypot(x - mid.x, y - mid.y);
      if (!best || score < best.score) best = { x, y, sx, sy, onScreen, score };
    }
  }
  return best;
}, id);

/** A free bit of floor near world (x, y), on screen: Kit can walk there and
 *  no hotspot is in the way. */
const floorNear = (x, y) => ev(({ x, y }) => {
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

/** Click a screen point in the room and make sure the room acted on it (a
 *  scene that starts just then — the market's buses — swallows a click).
 *  `before()` runs before every try (to select the verb again). */
const clickRoom = async (point, label, before = async () => {}) => {
  for (let k = 0; k < 4; k++) {
    await settle();
    if (await ev(() => window.__engine.choicesShowing)) throw new Error(`a dialog waits for a choice (${label})`);
    await before();
    await camSettle();
    const p = await point();
    const s0 = await seq();
    await click(p.sx, p.sy);
    if (await until(async () => (await seq()) !== s0, 4000, 100)) {
      await wait(60);
      await settle();
      return;
    }
  }
  throw new Error(`the room never took the click (${label})`);
};
const walkTo = async (x, y, label = `walk to ${x},${y}`) => {
  await clickRoom(async () => {
    const p = await floorNear(x, y);
    if (!p) throw new Error(`no free floor near ${x},${y} (${label})`);
    return p;
  }, label);
};
/** Walk Kit along until world x `tx` is on screen (scrolling rooms). */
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

/** Select a verb in the grid (a click on the selected one would drop it). */
const selectVerb = async (id) => {
  for (let k = 0; k < 4; k++) {
    if (await ev((id) => window.__engine.selectedVerb === id, id)) return;
    const p = await ev((id) => { const b = window.__engine.uiScene.verbTexts.get(id).getBounds(); return { x: b.centerX, y: b.centerY }; }, id);
    await click(p.x, p.y);
    if (await until(() => ev((id) => window.__engine.selectedVerb === id, id), 2500, 100)) return;
  }
  throw new Error(`could not select the verb ${id}`);
};
/** The screen point of an item's inventory slot: its index in the
 *  inventory gives the page and the slot (leafing to that page first). */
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
    await wait(250); // (the inventory redraws a frame later)
  }
  throw new Error(`no slot shows ${id}`);
};
const inHand = (verbId, id) => ev(({ verbId, id }) => window.__engine.pendingItem === id && window.__engine.pendingItemVerb === verbId, { verbId, id });
/** Use / Give + an item from its slot: it is in hand then. */
const takeInHand = async (verbId, id) => {
  for (let k = 0; k < 4; k++) {
    if (await inHand(verbId, id)) return;
    await selectVerb(verbId);
    const p = await slotPoint(id);
    await click(p.x, p.y);
    if (await until(() => inHand(verbId, id), 2500, 100)) return;
  }
  throw new Error(`could not take ${id} in hand (${verbId})`);
};
/** Why spot(id) finds no point: the hotspot missing or hidden, or what the
 *  room's hit test finds over it instead (and where the characters are). */
const whyNoSpot = (id) => ev((id) => {
  const e = window.__engine, rs = e.roomScene;
  const hs = rs.roomDef.hotspots.find((h) => h.id === id);
  if (!hs) return 'not in this room';
  if (hs.visible && !hs.visible(e.state)) return 'hidden (its visible() is false)';
  let box;
  if (hs.actor) {
    const a = rs.actors.get(hs.actor);
    if (!a) return `its actor ${hs.actor} isn't here`;
    const b = a.sprite.getBounds();
    box = { x: b.x, y: b.y, w: b.width, h: b.height };
  } else if (hs.rect) box = hs.rect;
  else if (hs.polygon) {
    const xs = hs.polygon.map((p) => p.x), ys = hs.polygon.map((p) => p.y);
    box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  } else return 'it has no shape';
  const hits = {};
  for (let y = box.y + 1; y < box.y + box.h; y += 3) {
    for (let x = box.x + 1; x < box.x + box.w; x += 3) {
      const k = rs.hotspotAt({ x, y })?.id ?? 'nothing';
      hits[k] = (hits[k] ?? 0) + 1;
    }
  }
  const actors = [...rs.actors.values()].filter((a) => a.sprite.visible && a.x > -100).map((a) => `${a.def.id}@${Math.round(a.x)},${Math.round(a.y)}`);
  return `the hit test over its box finds ${JSON.stringify(hits)}; characters: ${actors.join(' ')}`;
}, id);
/** spot(id), waiting up to 5 s for it (and, with `onScreen`, for it on
 *  screen): a character skating past can stand in front of a small hotspot
 *  for a moment — longer when a scene stops her there (Grandma's loop past
 *  the oven's slit after the kitchen's intro). */
const spotSoon = async (id, onScreen = false) => {
  let p = null;
  await until(async () => { p = await spot(id); return !!p && (!onScreen || p.onScreen); }, 5000, 150);
  return p;
};
/** A verb, an item in hand or nothing, then a click on a hotspot. */
const onHotspot = async (id, before, label) => {
  const p0 = await spotSoon(id);
  if (!p0) throw new Error(`no hotspot "${id}" in the ${await room()} now (${label}): ${await whyNoSpot(id)}`);
  if (!p0.onScreen) await bringOnScreen(p0.x);
  await clickRoom(async () => {
    const p = await spotSoon(id, true);
    if (!p?.onScreen) throw new Error(`hotspot "${id}" isn't on screen (${label}): ${p ? `its best point is at ${Math.round(p.x)},${Math.round(p.y)}` : await whyNoSpot(id)}`);
    return p;
  }, label, before);
};
const doVerb = (verbId, id) => onHotspot(id, () => selectVerb(verbId), `${verbId} ${id}`);
const useOn = (item, id) => onHotspot(id, () => takeInHand('use', item), `use ${item} with ${id}`);
const giveTo = (item, id) => onHotspot(id, () => takeInHand('give', item), `give ${item} to ${id}`);
/** Use + an item that acts at once (the tie, the scarf). */
const useItem = async (id) => {
  await settle();
  await selectVerb('use');
  const p = await slotPoint(id);
  await click(p.x, p.y);
  if (!(await until(() => ev((id) => window.__engine.busy || !window.__engine.state.inventory.includes(id), id), 4000, 100))) throw new Error(`using ${id} did nothing`);
  await settle();
};
/** Use + item + item. */
const combine = async (a, b) => {
  await settle();
  await takeInHand('use', a);
  const p = await slotPoint(b);
  await click(p.x, p.y);
  if (!(await until(() => ev(() => window.__engine.busy || !window.__engine.pendingItem), 4000, 100))) throw new Error(`${a} + ${b} did nothing`);
  await settle();
};

/** The dialog choices on screen now (text and screen point). */
const choiceList = () => ev(() => window.__engine.uiScene.choiceContainer.list
  .filter((o) => o.type === 'Text' && o.visible && o.text.startsWith('● '))
  .map((o) => { const b = o.getBounds(); return { text: o.text.slice(2), x: b.centerX, y: b.centerY }; }));
/** Pick a dialog choice by its text — leafing through the pages with the
 *  "more" line if needed — then let the dialog go on to its next choices or
 *  its end. */
const pick = async (text) => {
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
    await click(nav.x, nav.y);
    await wait(200);
  }
  if (!c) throw new Error(`no choice "${text}" in: ${[...seen].join(' | ')}`);
  // Tag the choices on screen: once they are gone, the pick was taken (the
  // same texts may come back, new, after a wrong answer).
  await ev(() => window.__engine.uiScene.choiceContainer.list.forEach((o) => (o.__picked = true)));
  const gone = () => ev(() => !window.__engine.choicesShowing || !window.__engine.uiScene.choiceContainer.list.some((o) => o.__picked && o.visible));
  for (let k = 0; k < 3 && !(await gone()); k++) {
    await untilClickMayAct(page); // (choices take no click in their first 0.3 s)
    await click(c.x, c.y);
    await until(gone, 2500, 100);
  }
  if (!(await gone())) throw new Error(`the choice "${text}" wasn't taken`);
  await settle();
};
const choicesShowing = () => ev(() => window.__engine.choicesShowing);
/** Every choice on screen has the game's German right under it. */
const choicesGlossed = () => ev(() => {
  const e = window.__engine, list = e.uiScene.choiceContainer.list;
  const shown = list.filter((o) => o.type === 'Text' && o.visible && o.text.startsWith('● '));
  return shown.length > 0 && shown.every((o) => {
    const g = list[list.indexOf(o) + 1];
    return !!g && g.visible && g.style?.fontStyle === 'italic' && g.text === e.glossOf(o.text.slice(2)) && g.y > o.y;
  });
});
/** A chapter check; a failing one tells where Kit is, what she has and the last lines spoken. */
const step = async (label, ok, extra = '') => {
  if (!ok && !extra) extra = `in the ${await room()} with ${(await inv()).join(',')}; last lines: ${await lastLines()}`;
  check(`chapter: ${label}`, ok, extra);
};
const shot = (name) => page.screenshot({ path: `${SHOT}/english-${name}.png` });

// --- a quick load right after a short Peanut scene ----------------------------
// Peanut's toot pose runs on after the biscuit-jar scene ends; F9 at once
// rebuilds the room under it, which must not throw (puz-1).
try {
  await newPage();
  await open(withGame('english', { dev: 'kitchen-coin' }));
  await click(480, 300);
  await until(() => ev(() => window.__engine.state.currentRoom === 'kitchen' && !!window.__engine.roomScene?.roomDef), 15000);
  await settleAll();
  const saved0 = await ev(() => localStorage.getItem('pnc-save-english-0'));
  await page.keyboard.press('F5');
  if (!(await until(async () => (await ev(() => localStorage.getItem('pnc-save-english-0'))) !== saved0, 3000))) throw new Error('F5 saved nothing');
  const before = errors.length;
  const p0 = await spot('biscuitjar');
  if (!p0) throw new Error('no biscuit jar in the kitchen');
  if (!p0.onScreen) await bringOnScreen(p0.x);
  await takeInHand('use', 'peanut');
  const p = await spot('biscuitjar');
  await click(p.sx, p.sy);
  // Skip the lines as they come; F9 the moment the scene is over. `gap`:
  // from the last poll that saw it running to the key press, at most.
  let scene = false, lastBusy = 0, gap = Infinity;
  for (const end = Date.now() + 30000; Date.now() < end; await wait(30)) {
    const st = await ev(() => {
      const e = window.__engine;
      if (e.busy && !e.interruptible) e.events.emit('skipLine');
      return { busy: e.busy, scene: e.busy && !e.interruptible };
    });
    scene ||= st.scene;
    if (st.busy) lastBusy = Date.now();
    else if (scene) {
      await page.keyboard.press('F9');
      gap = Date.now() - lastBusy;
      break;
    }
  }
  if (!scene) throw new Error('Peanut and the biscuit jar: no scene');
  const loaded = await until(() => ev(() => window.__engine.uiScene.toastText.text.split('\n')[0] === window.__engine.strings.quickLoaded), 10000);
  await until(async () => (await ev(() => !!window.__engine.roomScene?.roomDef)) && (await room()) === 'kitchen', 10000);
  await wait(1500); // (past the end of the toot pose)
  check('F9 right after the biscuit-jar scene loads cleanly', loaded && gap < 200 && errors.length === before, `${gap} ms; ${errors.slice(before).join(' | ')}`);
} catch (err) {
  check('F9 right after the biscuit-jar scene loads cleanly', false, err.message);
}

try {
  // --- a new game: the German help on with the DE button, the opening scene
  await newPage();
  await open(withGame('english'));
  await step('a fresh profile: no saves, the German help off', !(await ev(() => window.__engine.hasSave())) && !(await ev(() => window.__engine.glossOn)));
  // > NEW GAME < (with no save to continue, the title takes any click off its
  // game picker as NEW GAME, so a moved button can't turn this into CONTINUE)
  await click(480, 442);
  await listen();
  if (!(await until(() => ev(() => window.__engine.state.currentRoom === 'bedroom' && !!window.__engine.uiScene?.glossButton?.active && !!window.__engine.roomScene?.roomDef), 20000))) throw new Error('a click on NEW GAME at (480,442) started no game');
  const deNew = await deButton();
  await click(deNew.x, deNew.y);
  await step('NEW GAME, then the DE button: German help on', await until(() => ev(() => window.__engine.glossOn), 3000));
  await until(() => flag('once:intro'), 5000);
  await settle();
  await step('the opening scene plays: Kit wakes up in her bedroom with her phone', (await room()) === 'bedroom' && (await flag('once:intro')) === true && (await inv()).join(',') === 'phone' && (await saidAny(0)));
  await shot('10-awake');
  // The opening's rest comes after the player's turn (here by itself): the
  // thought bubble with Grandpa's magic capsule.
  let m = await mark();
  await until(() => flag('once:introGlass'), 20000);
  await settle();
  const bubble = await ev(() => ['thoughtcloud', 'thoughtcapsule', 'thoughtwater', 'thoughtempty'].map((id) => window.__engine.roomScene.layerObj(id).alpha));
  await step('the rest after the turn: a magic capsule from Grandpa, the bubble gone again', (await said(/a magic capsule! "Just add water!"/, m)) && (await said(/now the glass is empty!/, m)) && (await said(/Come down for breakfast!/, m)) && bubble.every((a) => a === 0), bubble.join(','));

  // --- B1: six elephants on the shelf — one is Peanut
  m = await mark();
  await doVerb('lookat', 'shelf');
  await step('B1 the shelf: Kit counts her elephants', (await said(/elephant/i, m)));
  await doVerb('talkto', 'greyelephant');
  await step('B1 talking to the small grey elephant opens peanutMeet', await choicesShowing());
  await step('… every choice with its German under it', await choicesGlossed());
  await pick("Hello! What's your name?");
  await pick('Where are you from?');
  await pick('How old are you?');
  await pick('I like elephants. Do you like me?');
  await pick("You're very small. Like a peanut! Your name is Peanut. OK?");
  await step('B1 Peanut found: into Kit\'s hair (+peanut)', (await flag('peanutFound')) === true && (await has('peanut')) && !(await spot('greyelephant')));

  // --- B2: chocolate for the mouse, the tie for Kit — and the big toot
  await doVerb('pickup', 'underbed');
  await step('B2 chocolate from under the bed', (await flag('chocolateTaken')) === true && (await has('chocolate')));
  await doVerb('pull', 'mousehole');
  await step('B2 a tug of war for the tie: the mouse wins', (await flag('once:bedroomTug')) === true && !(await flag('tieFound')));
  await giveTo('chocolate', 'mousehole');
  await step('B2 the chocolate buys the tie (−chocolate +tie)', (await flag('tieFound')) === true && (await has('tie')) && !(await has('chocolate')));
  await step('B2 Peanut sees the mouse: TOOOOT! (tootSeen)', (await flag('tootSeen')) === true);
  await useItem('tie');
  await step('B2 Kit puts on her tie', (await flag('tieOn')) === true && !(await has('tie')));

  // --- B3: the school bag behind the door
  await doVerb('close', 'door');
  await step('B3 the door closed: the bag hangs on its hook', (await flag('doorClosed')) === true && !!(await spot('schoolbag')));
  await doVerb('pickup', 'schoolbag');
  await step('B3 Kit takes the school bag (+pencil case)', (await flag('bagTaken')) === true && (await has('pencilcase')));
  await shot('11-bedroom-done');
  await doVerb('use', 'door');
  await until(async () => (await room()) === 'kitchen', 20000);
  await until(() => flag('coinLost'), 20000);
  await settle();
  await step('down to the kitchen (the door opens again)', (await room()) === 'kitchen' && (await flag('doorClosed')) === false);
  await step('the kitchen: Grandma\'s fifty pence rolls behind the oven', (await flag('coinLost')) === true && !(await has('fiftypence')));

  // --- K1: Peanut fetches the coin from behind the oven
  m = await mark();
  await doVerb('pickup', 'behindoven');
  await step('K1 behind the oven: Kit can\'t get the coin herself', (await saidAny(m)) && !(await flag('moneyFound')) && !(await has('fiftypence')));
  await useOn('peanut', 'behindoven');
  await step('K1 Peanut fetches the coin (+fifty pence)', (await flag('moneyFound')) === true && (await has('fiftypence')) && (await has('peanut')) && !(await spot('behindoven')));

  // --- a quick save; something done; the quick save loaded; the game goes on
  const savedInv = (await inv()).join(',');
  const before = await ev(() => localStorage.getItem('pnc-save-english-0'));
  await settleAll();
  await page.keyboard.press('F5');
  await step('F5: a quick save in the kitchen', await until(async () => { const s = await ev(() => localStorage.getItem('pnc-save-english-0')); return !!s && s !== before; }, 3000));
  await doVerb('open', 'platecupboard');
  await step('a plate from the cupboard', (await has('plate')));
  await settleAll();
  await page.keyboard.press('F9');
  await until(async () => !(await has('plate')), 10000);
  await until(async () => (await ev(() => !!window.__engine.roomScene?.roomDef)) && (await room()) === 'kitchen', 10000);
  await wait(500);
  await settle();
  await step('F9: the quick save is back (no plate, the coin still found)', (await room()) === 'kitchen' && (await inv()).join(',') === savedInv && (await flag('moneyFound')) === true, (await inv()).join(','));

  // --- K3: breakfast — plate, toaster, Dad's high note
  await doVerb('open', 'platecupboard');
  await step('K3 the plate from the cupboard again (the game goes on)', (await has('plate')));
  await useOn('plate', 'table');
  await step('K3 the plate on the table', (await flag('plateOnTable')) === true && !(await has('plate')));
  await doVerb('push', 'toaster');
  await step('K3 the toaster: the toast sticks to the ceiling', (await flag('toastUp')) === true);
  await doVerb('talkto', 'dad');
  await step('K3 talking to Dad (through the pipe)', await choicesShowing());
  await pick('Morning, Dad!');
  await pick('Dad, can you sing the high note, please?');
  await step('K3 LA LA LAAAAAA: the toast lands on the plate (breakfast)', (await flag('breakfastDone')) === true && (await flag('toastUp')) === false);

  // --- Grandma's check stops Kit: no scarf yet
  m = await mark();
  await doVerb('use', 'frontdoor');
  await step('Grandma\'s check: bag yes, tie yes — but the scarf!', (await room()) === 'kitchen' && !(await flag('leftHome')) && (await said(/scarf/i, m)));

  // --- K2: Grandma's glasses are on her head; then the scarf
  await doVerb('talkto', 'grandma');
  await step('K2 talking to Grandma', await choicesShowing());
  m = await mark();
  await pick('Can I have my scarf, please?');
  await step('K2 she can\'t see: where are her glasses?', (await said(/glasses/i, m)) && (await choicesShowing()));
  m = await mark();
  await pick("Your glasses? They're on Bubbles.");
  await step('K2 "on Bubbles" is wrong — still no glasses, still asking', !(await flag('grandmaGlasses')) && (await choicesShowing()) && (await said("On the goldfish? Don't be silly, dear!", m)));
  await pick("Your glasses? They're on your head!");
  await step('K2 the glasses on her nose, the scarf knitted (+scarf)', (await flag('grandmaGlasses')) === true && (await flag('scarfTaken')) === true && (await has('scarf')));
  await useItem('scarf');
  await step('K2 Kit puts on her scarf', (await flag('scarfOn')) === true && !(await has('scarf')));

  // --- Grandma's check passes: off to the market
  await doVerb('use', 'frontdoor');
  await until(async () => (await room()) === 'market', 20000);
  await settle();
  await step('Grandma\'s check passes: off you go (leftHome), out to the market', (await flag('leftHome')) === true && (await room()) === 'market');

  // --- M1: Peanut smells the peanuts and dives into bag "50"
  const escape = await ev(() => window.__engine.roomScene.roomDef.regions?.find((r) => r.id === 'escape')?.rect);
  if (!escape) throw new Error('the market has no "escape" region');
  // (into the part of the region on screen, at its middle height)
  const cx0 = await camX();
  await walkTo(Math.max(escape.x + 40, Math.min(escape.x + escape.w - 40, cx0 + 480)), escape.y + escape.h / 2, 'along the stall');
  await until(() => flag('peanutEscaped'), 10000);
  await settle();
  await step('M1 Peanut escapes into bag "50" (−peanut)', (await flag('peanutEscaped')) === true && !(await has('peanut')));
  await doVerb('talkto', 'bellows');
  await step('M1 talking to Mr Bellows', await choicesShowing());
  await pick('Peanuts, please!');
  m = await mark();
  await pick('Fifty, please.');
  await step('M1 "FIFTEEN?"', (await said('FIFTEEN?', m)) && (await choicesShowing()));
  m = await mark();
  await pick('Yes, fifteen.');
  await step('M1 "Yes, fifteen." is wrong but harmless: no fifteen bag, HOW MANY? again', (await said("FIFTEEN? I HAVEN'T GOT A FIFTEEN BAG!", m)) && (await choicesShowing()) && !(await flag('peanutBought')) && (await has('fiftypence')));
  await pick('Fifty, please.');
  await pick('No! FIFTY! Five, zero!');
  await step('M1 fifty peanuts for fifty p: Peanut pops out (+peanut +peanuts −fifty pence)', (await flag('peanutBought')) === true && (await has('peanut')) && (await has('peanuts')) && !(await has('fiftypence')));

  // --- M2: "Look, a MOUSE!" — the toot parts the crowd
  await useOn('peanut', 'crowd');
  await step('M2 TOOOOOOT: the crowd runs to the bridge (crowdParted)', (await flag('crowdParted')) === true && !(await spot('crowd')) && !!(await spot('statueSit')));
  await shot('12-crowd-parted');

  // --- M3: bus thirty, not thirteen
  m = await mark();
  await doVerb('lookat', 'busstop');
  await step('M3 at the bus stop: the timetable names bus thirty', (await said(/thirty/i, m)));
  /** The bus standing at the stop (13, 30 or 0): its layer in the room
   *  (a bus away waits beyond the room's right edge) and still. */
  const busStanding = async () => {
    const pos = () => ev(() => {
      const rs = window.__engine.roomScene;
      try {
        return ['bus13', 'bus30'].map((k) => { const o = rs.layerObj(k); return { x: o.x, y: o.y, w: rs.roomDef.size?.w ?? 960 }; });
      } catch {
        return null;
      }
    });
    const a = await pos();
    if (!a) throw new Error('the market has no bus13/bus30 layer');
    await wait(300);
    const b = await pos();
    if (!b) throw new Error('the market has no bus13/bus30 layer');
    const still = (i) => a[i].x < a[i].w && a[i].x === b[i].x && a[i].y === b[i].y;
    return still(1) ? 30 : still(0) ? 13 : 0;
  };
  /** Wait for bus `n` at the stop and use it (again, should it leave first). */
  const takeBus = async (n, done) => {
    for (let k = 0; k < 3; k++) {
      if (!(await until(async () => (await busStanding()) === n, 60000, 200))) throw new Error(`bus ${n} never stood at the stop`);
      const m0 = await mark();
      await doVerb('use', 'bus');
      if (await done(m0)) return;
    }
    throw new Error(`could not get on bus ${n}`);
  };
  const invMarket = (await inv()).join(',');
  await takeBus(13, (m0) => said('The zoo? No, Peanut. School!', m0));
  await step('M3 the wrong bus, 13 to the zoo: TOOT TOOT, but Kit stays', (await room()) === 'market' && !(await flag('busTaken')) && (await inv()).join(',') === invMarket);
  await takeBus(30, async () => (await room()) === 'canteen');
  await until(() => flag('dollopScared'), 20000);
  await settle();
  await step('M3 Mum\'s bus 30 takes Kit to school (busTaken)', (await flag('busTaken')) === true && (await room()) === 'canteen');
  await step('the canteen: Mrs Dollop sees "a MOUSE" and jumps on the bench', (await flag('dollopScared')) === true);

  // --- C1: Peanut into the pencil case; tell Mrs Dollop
  await doVerb('talkto', 'dollop');
  m = await mark();
  await pick('Can I go to my classroom, please?');
  await step('C1 Mrs Dollop: put the "mouse" away somewhere small', (await said(/small/i, m)) && !(await flag('dollopDown')));
  await pick('Bye!');
  await combine('pencilcase', 'peanut');
  await step('C1 Peanut moves into the pencil case (−peanut −pencil case +Peanut in the pencil case)', (await flag('peanutHidden')) === true && (await has('peanutcase')) && !(await has('peanut')) && !(await has('pencilcase')));
  await doVerb('talkto', 'dollop');
  await pick('Are you OK, Mrs Dollop?');
  await pick("It's in my pencil case.");
  await step('C1 she climbs down and paints rule five (dollopDown)', (await flag('dollopDown')) === true);

  // --- C2: a friend, and her straw
  await doVerb('talkto', 'wanda');
  await pick("Hi! My name is Kit. What's your name?");
  await pick('Are you OK?');
  await pick("Let's be friends!");
  await step('C2 Wanda is Kit\'s friend', (await flag('wandaFriend')) === true);
  await pick('Can I have your straw, please?');
  await pick('What about peanuts?');
  await step('C2 peanuts for the straw: Wanda goes to class (+straw)', (await flag('strawTaken')) === true && (await has('straw')) && (await has('peanuts')) && !(await spot('wanda')));
  await shot('13-canteen-done');

  // --- R1: "Sorry, I'm late."
  await doVerb('use', 'classroomdoor');
  await until(async () => (await room()) === 'classroom' && (await choicesShowing()), 20000);
  await step('into the classroom: Mrs Twigg asks why Kit is late', (await room()) === 'classroom' && (await choicesShowing()));
  m = await mark();
  await pick('Hi, Mrs Twigg!');
  await step('R1 "Hi, Mrs Twigg!" is wrong: she asks again', !(await flag('lateSaid')) && (await choicesShowing()) && (await said("Hi? HI? You're late, Kit!", m)));
  await pick("Sorry, I'm late.");
  await step('R1 "Sorry, I\'m late." — "That\'s OK. Sit down, please."', (await flag('lateSaid')) === true && !(await choicesShowing()));

  // --- R2: one drop of water
  await doVerb('use', 'mydesk');
  await step('R2 at her desk the talk begins: Peanut out of the pencil case, too small', (await flag('talkStarted')) === true && !(await has('peanutcase')) && !!(await spot('peanutdesk')));
  await useOn('straw', 'fishtank');
  await step('R2 one drop of water in the straw', (await has('strawwater')) && !(await has('straw')));
  await useOn('strawwater', 'peanutdesk');
  await step('R2 plip… POP! Peanut is as big as a cat; the talk starts', (await flag('peanutBig')) === true && !(await has('strawwater')) && (await choicesShowing()));

  // --- R3: the talk
  const facts = async () => Number((await flag('boardFacts')) ?? 0);
  m = await mark();
  await pick('Hi, my name is Peanut.');
  await step('R3 a wrong answer: the class laughs, the same question again', (await facts()) === 0 && (await choicesShowing()) && (await said('Ha ha ha!', m)));
  const answers = ['Hi, my name is Kit Plum.', "I'm eleven.", 'His name is Peanut.', "He's from India.", "He's one day old.", 'He likes peanuts.', "He doesn't like mice."];
  for (let n = 0; n < answers.length; n++) {
    await pick(answers[n]);
    await step(`R3 round ${n + 1}: "${answers[n]}" on the board`, (await facts()) === n + 1);
  }
  await step('R3 ten out of ten (talkDone); the finale ends with the title question', (await flag('talkDone')) === true && (await choicesShowing()));

  // --- the finale: the title of the phone call
  m = await mark();
  await pick('A small problem.');
  await step('a small problem? Look out of the window!', !(await flag('chapterDone')) && (await choicesShowing()) && (await said('Small? Look out of the window!', m)));
  m = await mark();
  await pick('A VERY BIG problem.');
  await settleAll();
  // The closing card fades after a few seconds (the pick waits for the scene
  // to end): it was heard, with its German under it, and it is gone now.
  await step('the chapter is done: TO BE CONTINUED… (and its German)', (await flag('chapterDone')) === true && (await said('TO BE CONTINUED…', m)) && (await glossedAs('TO BE CONTINUED…')));
  const roomTexts = () => ev(() => window.__engine.roomScene.children.list.filter((o) => o.type === 'Text' && o.visible && o.alpha > 0).map((o) => o.text));
  await step('… and the card fades, so it never covers the game', !(await roomTexts()).includes('TO BE CONTINUED…'));
  const glossRooms = new Set((await glossedLines()).map((g) => g.room));
  const chapterRooms = ['bedroom', 'kitchen', 'market', 'canteen', 'classroom'];
  await step('the German help stayed on all the way: German under the lines in every room', (await ev(() => window.__engine.glossOn)) && chapterRooms.every((r) => glossRooms.has(r)), `German under lines in: ${[...glossRooms].join(', ')}`);
  await step('… the game\'s own German, e.g. under the wrong answers\' replies', (await glossedAs("On the goldfish? Don't be silly, dear!")) && (await glossedAs("FIFTEEN? I HAVEN'T GOT A FIFTEEN BAG!")) && (await glossedAs('Small? Look out of the window!')));
  await shot('14-to-be-continued');
  console.log(`  (the chapter took ${Math.round((Date.now() - chapterT0) / 1000)} s)`);
} catch (err) {
  await page.screenshot({ path: `${SHOT}/english-chapter-failed.png` }).catch(() => {});
  check('chapter: played through to the end', false, `${err.message} — in the ${await room().catch(() => '?')}; last lines: ${await lastLines()}`);
}

await gatherMisses();
check('no text without its German (dev scenes and the whole chapter)', misses.size === 0, [...misses].slice(0, 6).join(' | '));
console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 8).join('\n') : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
