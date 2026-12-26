import { chromium } from 'playwright';
import { makeSettle } from './helpers.mjs';

// The engine-demo suites run the demo (the page's other game is the adventure).
const BASE = process.env.BASE_URL ?? 'http://localhost:5173/?game=demo';
const SHOT = process.env.SHOT_DIR ?? '.';

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(BASE);
await page.waitForTimeout(3000);
const box = await page.locator('canvas').boundingBox();
await page.waitForTimeout(300);
// Esc in every frame while the first room still loads (0.3 s longer than it
// needs, as on a slow machine); then the first line, null if none comes.
const openingEsc = page.evaluate(async () => {
  const e = () => window.__engine, raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  Object.defineProperty(e(), 'roomScene', {
    configurable: true,
    set(rs) {
      Object.defineProperty(e(), 'roomScene', { value: rs, writable: true, configurable: true, enumerable: true });
      rs.enterRoom = async (...args) => {
        delete rs.enterRoom; // only this once
        await new Promise((r) => setTimeout(r, 300));
        return rs.enterRoom(...args);
      };
    },
  });
  let keys = 0;
  while (!e().roomScene?.roomDef) {
    if (e().uiScene) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27 }));
      keys++;
    }
    await raf();
  }
  const line = () => e().roomScene.actors.get('norb')?.speech?.text ?? null;
  for (let i = 0; i < 180 && !line(); i++) await raf();
  return { keys, line: line() };
});
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); // dismiss title screen
const opening = await openingEsc;
await page.waitForTimeout(1000);
const gx = (x) => box.x + (x / 960) * box.width;
const gy = (y) => box.y + (y / 600) * box.height;
const click = (x, y, opts = {}) => page.mouse.click(gx(x), gy(y), opts);
const settle = makeSettle(page);
const room = () => page.evaluate(() => window.__engine.state.currentRoom);
const check = (label, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };

check('Esc while the first room still loads does not skip the opening', opening.keys > 0 && !!opening.line, JSON.stringify(opening));

await settle(); // lab intro

// --- smart left-click: a plain click on the door opens it
await click(880, 220); // lab door, NO verb selected, left button
await settle();
check('smart click: plain left-click opens the door', (await room()) === 'hallway');

// --- autosave: the transition refreshed the AUTO slot
const auto = await page.evaluate(() => window.__engine.listSaves()[4]);
check('autosave written on room transition', !!auto && auto.room.includes('Hall'), `(${auto?.room})`);
// … and in between, once something that changed the state is over (never while it runs).
const between = await page.evaluate(async () => {
  const e = window.__engine, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const saved = () => JSON.parse(localStorage.getItem('pnc-save-4')).data.flags.autosaveProbe ?? null;
  const out = {};
  const scene = e.runScript(async (ctx) => { ctx.setFlag('autosaveProbe', 1); await wait(400); out.during = saved(); await wait(100); }, '');
  await scene;
  await wait(400);
  out.after = saved();
  delete e.state.flags.autosaveProbe;
  return out;
});
check('autosave in the room too: not while a scene runs, but once it is over', between.during === null && between.after === 1, JSON.stringify(between));

// --- verb hotkeys: S selects Look at, S again clears
await page.keyboard.press('s');
await page.waitForTimeout(150);
check('verb hotkey S selects Look at', (await page.evaluate(() => window.__engine.selectedVerb)) === 'lookat');
await page.keyboard.press('s');
await page.waitForTimeout(150);
check('same hotkey toggles the verb off', (await page.evaluate(() => window.__engine.selectedVerb)) === null);

// --- the sentence line in a scene: the demo keeps showing the command and
// its verb lit while it is carried out (GameContent.blankSentenceInScenes off)
const lookSpot = await page.evaluate(() => {
  const e = window.__engine, rs = e.roomScene, sx = rs.cameras.main.scrollX;
  const h = rs.roomDef.hotspots.find((x) => x.rect && (!x.visible || x.visible(e.state)) && x.rect.x + x.rect.w / 2 - sx > 40 && x.rect.x + x.rect.w / 2 - sx < 920 && x.rect.y + x.rect.h / 2 < 430);
  return h ? { x: h.rect.x + h.rect.w / 2 - sx, y: h.rect.y + h.rect.h / 2 } : null;
});
await page.keyboard.press('s');
await page.waitForTimeout(150);
if (lookSpot) await click(lookSpot.x, lookSpot.y);
await page.waitForFunction(() => window.__engine.busy && !window.__engine.interruptible, null, { timeout: 8000 }).catch(() => {});
const inScene = await page.evaluate(() => {
  const e = window.__engine, ui = e.uiScene;
  return { watching: e.busy && !e.interruptible, text: ui.sentenceText.text, lit: ui.verbTexts.get('lookat').style.color === e.theme.verbSelected };
});
await settle();
check('in a scene the demo keeps the last command on the sentence line, its verb lit', !!lookSpot && inScene.watching && inScene.text.startsWith('Look at ') && inScene.lit, JSON.stringify(inScene));

// --- Tab hotspot labels
await page.keyboard.down('Tab');
await page.waitForTimeout(250);
const labels = await page.evaluate(() => {
  const c = window.__engine.roomScene.hotspotLabels;
  return c ? c.list.length : 0;
});
check('Tab shows hotspot name labels', labels >= 4, `(${labels} labels)`);
await page.screenshot({ path: `${SHOT}/qol-01-tab.png` });
await page.keyboard.up('Tab');
await page.waitForTimeout(150);
check('releasing Tab hides the labels', await page.evaluate(() => window.__engine.roomScene.hotspotLabels === null));

// --- double-click sprint: fast real walk, not a teleport
await page.evaluate(() => window.__engine.roomScene.actors.get('norb').setPosition(860, 420));
await page.waitForTimeout(200);
const t0 = Date.now();
await click(110, 420);
await page.waitForTimeout(120);
await click(110, 420); // double
await page.waitForTimeout(150);
check('double-click sets sprint', await page.evaluate(() => window.__engine.roomScene.actors.get('norb').sprint === true));
await settle();
const elapsed = Date.now() - t0;
const pos = await page.evaluate(() => {
  const a = window.__engine.roomScene.actors.get('norb');
  return { x: a.x, y: a.y };
});
check('sprint arrives fast (real walk, ~2.5x)', Math.abs(pos.x - 110) < 20 && elapsed < 2600, `(${elapsed}ms, x=${pos.x.toFixed(0)})`);

// --- inventory right-click = look at
await page.evaluate(() => {
  window.__engine.state.addItem('battery');
  window.__engine.events.emit('ui');
});
await page.waitForTimeout(200);
await click(522, 505, { button: 'right' }); // slot 0
let sawBusy = false;
for (let i = 0; i < 10; i++) {
  await page.waitForTimeout(150);
  if (await page.evaluate(() => window.__engine.busy)) { sawBusy = true; break; }
}
check('right-click item speaks its look-at line', sawBusy);
await settle();
check('right-click look-at leaves no verb armed', await page.evaluate(() => window.__engine.selectedVerb === null && window.__engine.pendingItem === null));

// --- text speed scales speech duration
const timeSay = async () => page.evaluate(async () => {
  const t0 = performance.now();
  await window.__engine.makeContext().playerSay('x'.repeat(40));
  return performance.now() - t0;
});
await page.evaluate(() => window.__engine.setTextSpeed(1)); // fastest
const fast = await timeSay();
await page.evaluate(() => window.__engine.setTextSpeed(0.06)); // slowest timed (0 is the click stop)
const slow = await timeSay();
await page.evaluate(() => window.__engine.setTextSpeed(0.5));
check('text speed: fast is fast, slow is slow', fast < 1100 && slow > 2800, `(fast=${fast.toFixed(0)}ms, slow=${slow.toFixed(0)}ms)`);
check('text speed persisted', (await page.evaluate(() => localStorage.getItem('pnc-text-speed'))) === '0.5');

// --- a click on the room dismisses the showing line. (The suites skip lines
// through the engine event instead — see helpers.mjs — so this is the place
// where the click itself is checked.)
const norbAt = () => page.evaluate(() => { const a = window.__engine.roomScene.actors.get('norb'); return { x: a.x, y: a.y }; });
await page.evaluate(() => window.__engine.setTextSpeed(0.06)); // slowest timed: left alone, the line stays for seconds
const stood = await norbAt();
await page.evaluate(() => { void window.__engine.runScript('x'.repeat(40), ''); }); // a line, with input locked
await page.waitForTimeout(500); // (a click in a line's first 0.3 s doesn't skip it: engine.canClickSkip)
const lineUp = await page.evaluate(() => window.__engine.busy && !window.__engine.interruptible);
const tClick = Date.now();
await click(480, 240);
let gone = null;
for (let i = 0; i < 80 && gone === null; i++) {
  if (await page.evaluate(() => window.__engine.busy)) await page.waitForTimeout(50);
  else gone = Date.now() - tClick;
}
await page.waitForTimeout(300);
const moved = await norbAt();
check('a click on the room skips the showing line', lineUp && gone !== null && gone < 1200, `(gone after ${gone}ms; left alone it stays ${slow.toFixed(0)}ms)`);
check('the skipping click is used up: the player stays put', Math.hypot(moved.x - stood.x, moved.y - stood.y) < 2 && !(await page.evaluate(() => window.__engine.busy)), `(${stood.x.toFixed(0)},${stood.y.toFixed(0)} -> ${moved.x.toFixed(0)},${moved.y.toFixed(0)})`);
await page.evaluate(() => window.__engine.setTextSpeed(0.5));

// --- "text waits for a click": the text speed slider's left stop. A line said
// while the player can't act stays up until it is skipped; lines said while
// they have control keep their timer. (The demo reads at pace 1; at the stop
// the timing is the slowest timed one, at 6%: a short line's own time is
// 1400 * (1.75 - 1.5 * 0.06) ms.)
const SHORT = 'x'.repeat(10);
const timedMs = 2324;
const norbLine = () => page.evaluate(() => {
  const a = window.__engine.roomScene.actors.get('norb');
  return {
    text: a.speech?.text ?? null,
    cue: !!a.holdCue?.visible,
    pose: a.sprite.anims.currentAnim?.key ?? a.sprite.texture.key,
    busy: window.__engine.busy,
  };
});
const sayLocked = (text = SHORT) => page.evaluate((text) => { void window.__engine.runScript(text, ''); }, text); // input locked, like a scene
const lineGone = async (ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(50)) if (!(await norbLine()).text) return true;
  return !(await norbLine()).text;
};
const speedState = () => page.evaluate(() => {
  const e = window.__engine, ui = e.uiScene;
  return { speed: e.textSpeed, hold: e.holdLines, toast: ui.toastText.alpha > 0.5 ? ui.toastText.text : null, label: ui.speedLabel.text };
});
const TRACK = { x: 440, w: 180, y: 202 }; // the text speed slider's track in the options panel
check('lines time out by default (the slider is off its left stop)', (await speedState()).hold === false);
await click(894, 25); // gear
await page.waitForTimeout(300);
// A click at 12% of the track is a slow speed, not the stop.
await click(TRACK.x + 0.12 * TRACK.w, TRACK.y);
await page.waitForTimeout(200);
const at12 = await speedState();
check('a click at 12% of the text speed track sets a slow speed, not the stop', !at12.hold && Math.abs(at12.speed - 0.12) < 0.02, JSON.stringify(at12));
// A click at 3% snaps to the stop: 0, "text waits for a click".
await click(TRACK.x + 0.03 * TRACK.w, TRACK.y);
await page.waitForTimeout(200);
const at3 = await speedState();
const strs = await page.evaluate(() => { const s = window.__engine.strings; return { on: s.holdToast(true), off: s.holdToast(false), label: s.textSpeedHold }; });
check('a click at 3% of the track snaps to its left stop (0): text waits for a click', at3.hold && at3.speed === 0, JSON.stringify(at3));
check('… a toast says so, and the slider\'s label shows the stop', at3.toast === strs.on && at3.label === strs.label, JSON.stringify(at3));
await page.screenshot({ path: `${SHOT}/qol-02-stop.png` });
await click(894, 25); // close again
await page.waitForTimeout(300);

await sayLocked();
await page.waitForTimeout(timedMs + 1500);
let held = await norbLine();
check('at the stop, a scene line stays up well past its time', held.text === SHORT && held.busy, JSON.stringify(held));
check('… the talker is back to idle (no flapping mouth)', /-idle-/.test(held.pose), `(${held.pose})`);
check('… and a marker blinks beside it', held.cue);
await page.screenshot({ path: `${SHOT}/qol-03-held.png` });
const stood2 = await norbAt();
await click(480, 240);
const goneByClick = await lineGone(800);
await page.waitForTimeout(300);
const moved2 = await norbAt();
check('a click on the room skips the held line (and is used up)', goneByClick && Math.hypot(moved2.x - stood2.x, moved2.y - stood2.y) < 2 && !(await page.evaluate(() => window.__engine.busy)));
check('… its marker went with it', await page.evaluate(() => window.__engine.roomScene.actors.get('norb').holdCue === null));

// A click on the UI band — a verb — skips it too, and selects nothing.
await sayLocked();
await page.waitForTimeout(timedMs + 600);
const heldForVerb = !!(await norbLine()).text;
await click(45, 486); // "Give"
check('a click on a verb skips a held line instead of doing nothing', heldForVerb && (await lineGone(800)) && (await page.evaluate(() => window.__engine.selectedVerb)) === null);

// '.' and Space skip it as well.
for (const key of ['Period', 'Space']) {
  await sayLocked();
  await page.waitForTimeout(timedMs + 600);
  const was = !!(await norbLine()).text;
  await page.keyboard.press(key);
  check(`the ${key === 'Period' ? "'.'" : 'Space'} key skips a held line`, was && (await lineGone(800)));
}
await settle();
// A key held down skips one line, not its auto-repeats too.
await page.evaluate(() => { void window.__engine.runScript(async (ctx) => { await ctx.playerSay('first line'); await ctx.playerSay('second line'); }, ''); });
await page.waitForTimeout(400);
await page.keyboard.down('Space');
await page.waitForTimeout(150);
await page.keyboard.down('Space'); // (an auto-repeat: Playwright sends repeat: true)
await page.keyboard.down('Space');
await page.waitForTimeout(300);
await page.keyboard.up('Space');
const afterRepeat = await norbLine();
check('a held-down Space skips one line, not one per auto-repeat', afterRepeat.text === 'second line', JSON.stringify(afterRepeat));
await settle();

// A real double-click skips one line, not the next one too: a click within
// 0.3 s of a line appearing doesn't skip it (it is used up all the same).
// Two clicks 120 ms apart, and two presses of '.', the same.
const twoLines = () => page.evaluate(() => { void window.__engine.runScript(async (ctx) => { await ctx.playerSay('first line'); await ctx.playerSay('second line'); }, ''); });
const stood3 = await norbAt();
await twoLines();
await page.waitForTimeout(700);
await page.mouse.dblclick(gx(480), gy(240));
await page.waitForTimeout(300);
const afterDbl = await norbLine();
const moved3 = await norbAt();
check('a double-click skips exactly one line', afterDbl.text === 'second line' && afterDbl.busy && Math.hypot(moved3.x - stood3.x, moved3.y - stood3.y) < 2, JSON.stringify(afterDbl));
await click(480, 240); // a while later, a click skips the second line as well
check('… a click a moment later skips the next one', await lineGone(800));
await settle();
await twoLines();
await page.waitForTimeout(700);
await click(480, 240);
await page.waitForTimeout(120);
await click(480, 240);
await page.waitForTimeout(300);
const afterTwo = await norbLine();
check('… two clicks 120 ms apart skip one line', afterTwo.text === 'second line', JSON.stringify(afterTwo));
await page.evaluate(() => window.__engine.events.emit('skipLine'));
await settle();
await twoLines();
await page.waitForTimeout(700);
await page.keyboard.press('Period');
await page.waitForTimeout(120);
await page.keyboard.press('Period');
await page.waitForTimeout(300);
const afterKeys = await norbLine();
check("… '.' pressed twice 120 ms apart skips one line", afterKeys.text === 'second line', JSON.stringify(afterKeys));
// The engine's own skip (the suites' skipLine event, Esc) skips at once.
await page.evaluate(() => window.__engine.events.emit('skipLine'));
await page.waitForTimeout(50);
check('… the skipLine event skips a line that has just appeared', !(await norbLine()).text);
await settle();

// Nor does a click right after one that skipped a line act (engine.clickMayAct):
// the second of two quick clicks would pick a choice, select a verb or an
// item, or walk off in what the skip just brought up — unseen. First a
// dialog: two clicks 120 ms apart on the UI band, where the next choices
// will appear, while the last line of a choice's answer waits.
const choiceState = () => page.evaluate(() => {
  const e = window.__engine;
  return {
    showing: e.choicesShowing,
    used: e.state.usedChoices.filter((k) => k.startsWith('qol-quick:')),
    line: e.roomScene.actors.get('norb').speech?.text ?? null,
    choices: e.uiScene.choiceContainer.list.filter((o) => o.type === 'Text' && o.visible && o.text.startsWith('● '))
      .map((o) => { const b = o.getBounds(); return { text: o.text.slice(2), x: b.centerX, y: b.centerY }; }),
  };
});
const waitChoices = async () => {
  for (const end = Date.now() + 5000; Date.now() < end; await page.waitForTimeout(50)) if ((await choiceState()).choices.length) return true;
  return false;
};
const waitLine = async (text) => {
  for (const end = Date.now() + 5000; Date.now() < end; await page.waitForTimeout(50)) if ((await norbLine()).text === text) return true;
  return false;
};
/** A real click on the dialog choice `text` (a while after its choices appeared). */
const clickChoice = async (text) => {
  await page.waitForTimeout(400);
  const c = (await choiceState()).choices.find((o) => o.text === text);
  if (!c) return false;
  await click(c.x, c.y);
  return true;
};
await page.evaluate(() => {
  const e = window.__engine;
  e.dialogs['qol-quick'] = {
    id: 'qol-quick',
    start: 'root',
    nodes: {
      root: {
        choices: [
          { text: 'A first question', say: false, once: true, next: 'more', script: async (ctx) => { await ctx.playerSay('one line'); await ctx.playerSay('the last line'); } },
          { text: 'Bye', say: false, end: true },
        ],
      },
      more: {
        choices: [
          { text: 'A second question', say: false, once: true, script: async (ctx) => { await ctx.playerSay('an answer'); } },
          { text: 'Bye', say: false, end: true },
        ],
      },
    },
  };
  void e.runScript(async (ctx) => { await ctx.dialog('qol-quick'); }, '');
});
const firstUp = (await waitChoices()) && (await clickChoice('A first question'));
await waitLine('one line');
await page.evaluate(() => window.__engine.events.emit('skipLine'));
const lastUp = await waitLine('the last line');
await page.waitForTimeout(700);
const band0 = (await choiceState()).choices;
await click(87, 469); // where the first of the next choices will be
await page.waitForTimeout(120);
await click(87, 469);
await page.waitForTimeout(400);
const afterBand = await choiceState();
check('two clicks 120 ms apart on a dialog\'s last line: the line goes, the next choices wait unpicked',
  firstUp && lastUp && band0.length === 0 && afterBand.showing && afterBand.choices[0]?.text === 'A second question' && afterBand.choices[0].y < 480
    && afterBand.used.join() === 'qol-quick:root:0' && afterBand.line === null,
  JSON.stringify({ firstUp, lastUp, band0, afterBand }));
await page.screenshot({ path: `${SHOT}/qol-04-choices-wait.png` });
const pickedLater = await clickChoice('A second question');
const answered = await waitLine('an answer');
check('… a click a moment later picks one', pickedLater && answered && (await choiceState()).used.includes('qol-quick:more:0'));
await page.evaluate(() => window.__engine.events.emit('skipLine'));
await waitChoices();
await clickChoice('Bye');
await settle();
check('… and the dialog goes on to its end', !(await page.evaluate(() => window.__engine.dialogMode || window.__engine.busy)));

// A scene's last line waiting: two clicks 120 ms apart on a verb, on an
// inventory slot (the battery), on the room's floor — the first skips the
// line and ends the scene, the second is used up as well.
const quickTwice = async (x, y) => {
  await sayLocked();
  await page.waitForTimeout(timedMs + 600);
  const was = (await norbLine()).text === SHORT;
  await click(x, y);
  await page.waitForTimeout(120);
  await click(x, y);
  await page.waitForTimeout(400);
  return was && !(await norbLine()).text && !(await page.evaluate(() => window.__engine.busy));
};
const selection = () => page.evaluate(() => ({ verb: window.__engine.selectedVerb, item: window.__engine.pendingItem }));
const verbEnded = await quickTwice(45, 486); // "Give"
const afterVerb = await selection();
check('two clicks 120 ms apart on a verb at a scene\'s last line: the scene ends, no verb is selected', verbEnded && afterVerb.verb === null, JSON.stringify(afterVerb));
await page.waitForTimeout(400);
await click(45, 486);
await page.waitForTimeout(200);
check('… a click a moment later selects it', (await selection()).verb === 'give');
await page.evaluate(() => window.__engine.setVerb(null));
const slotEnded = await quickTwice(522, 505); // the battery's slot
const afterSlot = await selection();
check('… two clicks on an inventory slot: no item in hand', slotEnded && afterSlot.item === null && afterSlot.verb === null, JSON.stringify(afterSlot));
const stood4 = await norbAt();
const floorX = stood4.x > 400 ? 200 : 580; // bare floor, away from Norb
const roomEnded = await quickTwice(floorX, 420);
await page.waitForTimeout(400);
const moved4 = await norbAt();
check('… two clicks on the room\'s floor: Norb stays put', roomEnded && Math.hypot(moved4.x - stood4.x, moved4.y - stood4.y) < 2,
  `(${stood4.x.toFixed(0)},${stood4.y.toFixed(0)} -> ${moved4.x.toFixed(0)},${moved4.y.toFixed(0)}, clicked x ${floorX})`);
await settle();

// A line that goes by itself hands the click on just the same: a click meant
// for it that lands a moment after it timed out (a reader about as fast as
// the timer) doesn't pick one of the choices that came up after it, nor walk
// off in the room a scene's end hands back. Dialog choices take no click in
// their first 0.3 s however they came up (a choice without a line brings the
// next ones at once); a click within 0.2 s of one refused there is refused
// too, so a burst of clicks picks nothing until it pauses, while a lone
// early click doesn't hold back a deliberate one a moment later (the wait
// still counts from when the choices came up); a line going while the choices are up already (a song's lyric in a
// dialog) holds back no click on them; and the second click of a
// double-click on a choice that ends the dialog without a line doesn't act
// on the verb under it.
await page.evaluate(() => {
  window.addEventListener('pointerdown', () => { window.__downAt = performance.now(); }, true);
  window.__engine.setTextSpeed(1); // the fastest: lines time out quickly
});
/** Wait (in the page) until Norb's line goes: the moment, performance.now(). */
const lineWent = () => page.evaluate(() => new Promise((res) => {
  const a = window.__engine.roomScene.actors.get('norb');
  const tick = () => (a.speech ? requestAnimationFrame(tick) : res(performance.now()));
  tick();
}));
/** How long after `t` the last real click came down (ms). */
const downAfter = (t) => page.evaluate((t) => Math.round(window.__downAt - t), t);
const spot = async (text) => (await choiceState()).choices.find((o) => o.text === text) ?? null;
const TIMED = 'a line that times out';
await page.evaluate((line) => {
  const e = window.__engine;
  e.dialogs['qol-timed'] = {
    id: 'qol-timed',
    start: 'root',
    nodes: {
      root: {
        choices: [
          { text: 'Tell me', say: false, script: async (ctx) => { await ctx.playerSay(line); } },
          { text: 'Bye', say: false, end: true },
          { text: 'More', say: false, next: 'more' },
        ],
      },
      more: {
        choices: [
          { text: 'Back', say: false, next: 'root' },
          { text: 'Nothing', say: false, next: 'more' },
          { text: 'Bye', say: false, end: true },
        ],
      },
    },
  };
  void e.runScript(async (ctx) => { await ctx.dialog('qol-timed'); }, '');
}, TIMED);
await waitChoices();
await page.waitForTimeout(400);
const tell = await spot('Tell me');
if (tell) await click(tell.x, tell.y);
const timedSaid = await waitLine(TIMED);
const went1 = await lineWent();
await page.waitForTimeout(80);
if (tell) await click(tell.x, tell.y); // where "Tell me" is again
await page.waitForTimeout(400);
const gap1 = await downAfter(went1);
const afterTimed = await choiceState();
check('a click 80 ms after a dialog\'s line timed out doesn\'t pick one of the choices that came up', timedSaid && gap1 < 300 && afterTimed.showing && afterTimed.line === null,
  JSON.stringify({ timedSaid, gap1, showing: afterTimed.showing, line: afterTimed.line }));
await page.waitForTimeout(400);
const more = await spot('More');
if (more) await click(more.x, more.y);
await page.waitForTimeout(120);
if (more) await click(more.x, more.y); // where "Bye" ends the dialog among the next choices
await page.waitForTimeout(400);
const afterMore = await choiceState();
check('a double-click on a choice without a line: the next choices wait unpicked', afterMore.showing && afterMore.choices.map((o) => o.text).join() === 'Back,Nothing,Bye',
  JSON.stringify(afterMore.choices.map((o) => o.text)));
await clickChoice('Back');
await waitChoices();
await page.waitForTimeout(400);
const tell2 = await spot('Tell me');
await page.evaluate(() => { window.__lines = 0; window.__countLine = () => { window.__lines++; }; window.__engine.events.on('sceneLine', window.__countLine); });
for (const end = Date.now() + 2400; Date.now() < end; await page.waitForTimeout(100)) if (tell2) await click(tell2.x, tell2.y);
await page.waitForTimeout(500);
const burstLines = await page.evaluate(() => { window.__engine.events.off('sceneLine', window.__countLine); return window.__lines; });
const afterBurst = await choiceState();
check('a burst of clicks every 100 ms on a choice picks it once, then nothing while the burst goes on', burstLines === 1 && afterBurst.showing && afterBurst.line === null,
  JSON.stringify({ burstLines, showing: afterBurst.showing, line: afterBurst.line }));
const menuOf = (st) => st.choices.map((o) => o.text).join();
await page.waitForTimeout(400);
const tell3 = await spot('Tell me');
const more3 = await spot('More');
if (tell3) await click(tell3.x, tell3.y);
const lateSaid = await waitLine(TIMED);
const went3 = await lineWent();
await page.waitForTimeout(80);
if (more3) await click(more3.x, more3.y); // refused: the choices have only just come back
const gapEarly = await downAfter(went3);
await page.waitForTimeout(40);
const early3 = await choiceState();
await page.waitForTimeout(220);
if (more3) await click(more3.x, more3.y); // a deliberate second click, 0.26 s later
const gapLate = await downAfter(went3);
await page.waitForTimeout(300);
const after3 = await choiceState();
check('a lone click refused on choices that just came back doesn\'t hold back a deliberate one 0.26 s later', lateSaid && gapEarly < 300 && menuOf(early3) === 'Tell me,Bye,More' && gapLate >= 300 && menuOf(after3) === 'Back,Nothing,Bye',
  JSON.stringify({ lateSaid, gapEarly, early: menuOf(early3), gapLate, after: menuOf(after3) }));
await clickChoice('Back');
await waitChoices();
await page.waitForTimeout(400);
const more4 = await spot('More');
const LYRIC = 'la la la, a song in the background';
await page.evaluate((line) => { void window.__engine.makeContext().say('norb', line); }, LYRIC);
const lyricSaid = await waitLine(LYRIC);
const went4 = await lineWent();
await page.waitForTimeout(80);
if (more4) await click(more4.x, more4.y);
const gap4 = await downAfter(went4);
await page.waitForTimeout(300);
const after4 = await choiceState();
check('a line that goes by itself while the choices are up doesn\'t hold back a click on them 80 ms later', lyricSaid && gap4 < 300 && menuOf(after4) === 'Back,Nothing,Bye',
  JSON.stringify({ lyricSaid, gap4, after: menuOf(after4) }));
await clickChoice('Back');
await waitChoices();
// The same when a click skipping the line brought the choices up (here at
// the stop, where the line waits for it): the click refused 0.1 s later
// doesn't hold back a deliberate one 0.25 s after it.
await page.waitForTimeout(400);
const tell5 = await spot('Tell me');
const more5 = await spot('More');
await page.evaluate(() => window.__engine.setTextSpeed(0));
if (tell5) await click(tell5.x, tell5.y);
const skipSaid = await waitLine(TIMED);
await page.waitForTimeout(500); // past the line's first 0.3 s, so a click skips it
if (more5) await click(more5.x, more5.y); // skips the line: the choices come back under it
const t5 = await page.evaluate(() => window.__downAt);
const skipped5 = (await norbLine()).text === null;
await page.waitForTimeout(80);
if (more5) await click(more5.x, more5.y); // refused: 0.1 s after the skip
const gapRefused5 = await downAfter(t5);
await page.waitForTimeout(40);
const early5 = await choiceState();
await page.waitForTimeout(200);
if (more5) await click(more5.x, more5.y); // a deliberate click
const gapLate5 = await downAfter(t5);
await page.waitForTimeout(300);
const after5 = await choiceState();
await page.evaluate(() => window.__engine.setTextSpeed(1));
check('choices a click brought up (skipping the line): a click refused 0.1 s later doesn\'t hold back a deliberate one 0.25 s after it',
  skipSaid && skipped5 && gapRefused5 < 300 && menuOf(early5) === 'Tell me,Bye,More' && gapLate5 >= 300 && gapLate5 - gapRefused5 >= 200 && menuOf(after5) === 'Back,Nothing,Bye',
  JSON.stringify({ skipSaid, skipped5, gapRefused5, early: menuOf(early5), gapLate5, after: menuOf(after5) }));
await clickChoice('Back');
await waitChoices();
await page.waitForTimeout(400);
const bye = await spot('Bye');
const verbUnder = bye && (await page.evaluate(({ x, y }) => {
  for (const [verb, t] of window.__engine.uiScene.verbTexts) if (t.getBounds().contains(x, y)) return verb;
  return null;
}, bye));
if (bye) await click(bye.x, bye.y);
await page.waitForTimeout(120);
if (bye) await click(bye.x, bye.y);
await page.waitForTimeout(400);
const afterBye = await page.evaluate(() => ({ dialog: window.__engine.dialogMode, verb: window.__engine.selectedVerb }));
check('a double-click on a choice that ends the dialog without a line: the verb under it isn\'t selected', !!verbUnder && !afterBye.dialog && afterBye.verb === null,
  JSON.stringify({ verbUnder, ...afterBye }));
await page.evaluate(() => window.__engine.setVerb(null));
await settle();
// Turning up another page of choices puts others under the pointer: a click
// 0.1 s after "▾ More choices" doesn't pick one, a click a moment later does.
await page.evaluate(() => {
  const e = window.__engine;
  window.__picked = null;
  const choices = [];
  for (let i = 1; i <= 12; i++) choices.push({ text: `Option ${i}`, say: false, end: true, script: async () => { window.__picked = `Option ${i}`; } });
  e.dialogs['qol-pages'] = { id: 'qol-pages', start: 'root', nodes: { root: { choices } } };
  void e.runScript(async (ctx) => { await ctx.dialog('qol-pages'); }, '');
});
await waitChoices();
await page.waitForTimeout(400);
const page1 = await choiceState();
const nav = await page.evaluate(() => {
  const n = window.__engine.uiScene.choiceContainer.list.find((o) => o.type === 'Text' && o.visible && o.text.includes('▾'));
  if (!n) return null;
  const b = n.getBounds();
  return { x: b.centerX, y: b.centerY };
});
const first = page1.choices[0] ?? null;
if (nav) await click(nav.x, nav.y);
await page.waitForTimeout(80);
if (first) await click(first.x, first.y); // where the next page's first choice now is
await page.waitForTimeout(40);
const flipped = await choiceState();
const pickedEarly = await page.evaluate(() => window.__picked);
await page.waitForTimeout(400);
if (first) await click(first.x, first.y);
await page.waitForTimeout(300);
const pickedLate = await page.evaluate(() => window.__picked);
const page2First = flipped.choices[0]?.text ?? null;
check('a click 0.1 s after turning up the next page of choices doesn\'t pick one; a click a moment later does',
  !!nav && !!first && page2First !== null && page2First !== first.text && pickedEarly === null && pickedLate === page2First,
  JSON.stringify({ nav: !!nav, page1: first?.text, page2First, pickedEarly, pickedLate }));
await settle();
// Switching the translations on or off lays the choices out anew (in a game
// with German help they move): the same wait after it.
await page.evaluate(() => {
  window.__picked = null;
  void window.__engine.runScript(async (ctx) => { await ctx.dialog('qol-pages'); }, '');
});
await waitChoices();
await page.waitForTimeout(400);
const firstG = (await choiceState()).choices[0] ?? null;
await page.evaluate(() => window.__engine.setGloss(!window.__engine.glossOn)); // what G / the DE button do
await page.waitForTimeout(80);
if (firstG) await click(firstG.x, firstG.y);
await page.waitForTimeout(40);
const pickedEarlyG = await page.evaluate(() => window.__picked);
await page.waitForTimeout(400);
const firstG2 = (await choiceState()).choices[0] ?? null;
if (firstG2) await click(firstG2.x, firstG2.y);
await page.waitForTimeout(300);
const pickedLateG = await page.evaluate(() => window.__picked);
check('a click 0.1 s after the translations were switched (the choices laid out anew) doesn\'t pick one; a click a moment later does',
  !!firstG && pickedEarlyG === null && pickedLateG === firstG2?.text,
  JSON.stringify({ first: firstG?.text, pickedEarlyG, pickedLateG }));
await settle();
const stood5 = await norbAt();
const floorX5 = stood5.x > 400 ? 200 : 580; // bare floor, away from Norb
await page.evaluate((line) => { void window.__engine.runScript(line, ''); }, TIMED); // a scene's last line
const sceneSaid = await waitLine(TIMED);
const went2 = await lineWent();
await page.waitForTimeout(80);
await click(floorX5, 420);
await page.waitForTimeout(500);
const gap2 = await downAfter(went2);
const moved5 = await norbAt();
check('a click 80 ms after a scene\'s last line timed out doesn\'t walk off', sceneSaid && gap2 < 300 && Math.hypot(moved5.x - stood5.x, moved5.y - stood5.y) < 2,
  `(${JSON.stringify({ sceneSaid, gap2 })}, ${stood5.x.toFixed(0)},${stood5.y.toFixed(0)} -> ${moved5.x.toFixed(0)},${moved5.y.toFixed(0)})`);
await page.waitForTimeout(300);
await click(floorX5, 420);
await page.waitForTimeout(500);
const moved6 = await norbAt();
check('… a click a moment later walks', Math.hypot(moved6.x - moved5.x, moved6.y - moved5.y) > 2);
await settle();
await page.evaluate(() => window.__engine.setTextSpeed(0)); // back to the stop

// A line said while the player has control (an ambient bark) keeps its timer:
// there a click walks instead, so it would never go.
const ambientMs = await page.evaluate(async (text) => {
  const t0 = performance.now();
  await window.__engine.makeContext().playerSay(text);
  return performance.now() - t0;
}, SHORT);
check('an ambient line (player in control) still times out at the stop', ambientMs < timedMs + 800, `(${ambientMs.toFixed(0)}ms)`);
// '.' clears it at once, though (the keys never walk).
await page.evaluate((text) => { void window.__engine.makeContext().playerSay(text); }, SHORT);
await page.waitForTimeout(500);
const ambientUp = !!(await norbLine()).text;
await page.keyboard.press('Period');
check("… and '.' clears such a line at once", ambientUp && (await lineGone(500)));

// Off the stop while a line waits (the slider moved): it times out, its full
// time from then on.
await sayLocked();
await page.waitForTimeout(timedMs + 1200);
const waiting = (await norbLine()).cue;
await page.evaluate(() => window.__engine.setTextSpeed(0.5)); // a 10-letter line: 1400 ms
const offAt = Date.now();
const goneAfterOff = await lineGone(1400 + 1500);
check('leaving the stop mid-line lets the line time out', waiting && goneAfterOff && (await speedState()).hold === false, `(gone ${Date.now() - offAt}ms after leaving it)`);
check('… with a toast that lines go on by themselves again', (await speedState()).toast === strs.off);
await settle();

// A line not yet waiting when the slider leaves the stop (a long one, whose
// time at the stop still runs) follows at once too: its time at the new
// speed, less what it has been up — not the rest of its time at the stop.
const LONG = 'x'.repeat(100); // 5500 ms by length: 9130 ms at the stop, 1375 ms at the fastest
await page.evaluate(() => window.__engine.setTextSpeed(0));
await sayLocked(LONG);
await page.waitForTimeout(1000);
const isHeld = () => page.evaluate(() => window.__engine.roomScene.actors.get('norb').speechHeld === true);
const longRunning = (await norbLine()).text === LONG && !(await isHeld());
await page.evaluate(() => window.__engine.setTextSpeed(1));
const fastAt = Date.now();
const longGone = await lineGone(1375 + 800);
check('leaving the stop re-times a line whose time still runs: it goes within its time at the new speed', longRunning && longGone, `(gone ${Date.now() - fastAt}ms after leaving the stop)`);
await settle();

// A line waiting at the stop, the slider dragged off it by the mouse to 80%:
// the line gets its time at the drag's last position, not at its first one
// past the stop.
const MID = 'x'.repeat(40); // 2200 ms by length: 3652 ms at the stop, 1210 ms at 80%
await page.evaluate(() => window.__engine.setTextSpeed(0));
await sayLocked(MID);
for (const end = Date.now() + 6000; Date.now() < end && !(await isHeld()); ) await page.waitForTimeout(100);
const heldBeforeDrag = await isHeld();
await click(894, 25); // gear
await page.waitForTimeout(300);
await page.mouse.move(gx(TRACK.x - 12), gy(TRACK.y)); // on the ▼
await page.mouse.down();
for (const f of [0.03, 0.1, 0.25, 0.5, 0.8]) {
  await page.mouse.move(gx(TRACK.x + f * TRACK.w), gy(TRACK.y), { steps: 3 });
  await page.waitForTimeout(40);
}
await page.mouse.up();
const dragAt = Date.now();
const dragged = await speedState();
const midAt80 = await page.evaluate((t) => window.__engine.lineTime(t, null), MID);
const goneAfterDrag = await lineGone(midAt80 + 1000);
check('a waiting line, the slider dragged off the stop to 80%: it goes within its time at 80%', heldBeforeDrag && Math.abs(dragged.speed - 0.8) < 0.02 && goneAfterDrag,
  `(speed ${dragged.speed.toFixed(2)}, gone ${Date.now() - dragAt}ms after the drag; its time at 80%: ${Math.round(midAt80)}ms)`);
await click(894, 25); // close
await page.waitForTimeout(300);
await settle();

// The stop is remembered across a reload, like the text speed (it is one) —
// under a key of its own, the speed key keeping the slowest timed speed.
await page.evaluate(() => window.__engine.setTextSpeed(0));
await page.reload();
await page.waitForTimeout(3000);
const storedStop = await page.evaluate(() => ({ hold: window.__engine.holdLines, speed: window.__engine.textSpeed, keys: [localStorage.getItem('pnc-text-hold'), localStorage.getItem('pnc-text-speed')] }));
check('the stop survives a reload', storedStop.hold && storedStop.speed === 0 && storedStop.keys.join() === '1,0.06', JSON.stringify(storedStop));
// A speed stored before the stop existed: a 0 (the old slider dragged all
// the way left) or one below the stop loads as the slowest timed speed, not
// as the stop; one that isn't a number as the default.
for (const [stored, want] of [['0', 0.06], ['0.03', 0.06], ['abc', 0.35], ['0.8', 0.8]]) {
  await page.evaluate((v) => { localStorage.removeItem('pnc-text-hold'); localStorage.setItem('pnc-text-speed', v); }, stored);
  await page.reload();
  await page.waitForTimeout(2500);
  const got = await page.evaluate(() => ({ speed: window.__engine.textSpeed, hold: window.__engine.holdLines }));
  check(`a stored text speed of '${stored}' loads as ${want}${want === 0.06 ? ' (the slowest timed speed, not the stop)' : ''}`, got.speed === want && !got.hold, JSON.stringify(got));
}
await page.evaluate(() => window.__engine.setTextSpeed(0.5));

console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 8).join('\n') : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
