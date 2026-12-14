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
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); // dismiss title screen
await page.waitForTimeout(1000);
const gx = (x) => box.x + (x / 960) * box.width;
const gy = (y) => box.y + (y / 600) * box.height;
const click = (x, y, opts = {}) => page.mouse.click(gx(x), gy(y), opts);
const settle = makeSettle(page);
const room = () => page.evaluate(() => window.__engine.state.currentRoom);
const check = (label, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };

await settle(); // lab intro

// --- smart left-click: a plain click on the door opens it
await click(880, 220); // lab door, NO verb selected, left button
await settle();
check('smart click: plain left-click opens the door', (await room()) === 'hallway');

// --- autosave: the transition refreshed the AUTO slot
const auto = await page.evaluate(() => window.__engine.listSaves()[4]);
check('autosave written on room transition', !!auto && auto.room.includes('Hall'), `(${auto?.room})`);

// --- verb hotkeys: S selects Look at, S again clears
await page.keyboard.press('s');
await page.waitForTimeout(150);
check('verb hotkey S selects Look at', (await page.evaluate(() => window.__engine.selectedVerb)) === 'lookat');
await page.keyboard.press('s');
await page.waitForTimeout(150);
check('same hotkey toggles the verb off', (await page.evaluate(() => window.__engine.selectedVerb)) === null);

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
await page.evaluate(() => window.__engine.setTextSpeed(0)); // slowest
const slow = await timeSay();
await page.evaluate(() => window.__engine.setTextSpeed(0.5));
check('text speed: fast is fast, slow is slow', fast < 1100 && slow > 2800, `(fast=${fast.toFixed(0)}ms, slow=${slow.toFixed(0)}ms)`);
check('text speed persisted', (await page.evaluate(() => localStorage.getItem('pnc-text-speed'))) === '0.5');

// --- a click on the room dismisses the showing line. (The suites skip lines
// through the engine event instead — see helpers.mjs — so this is the place
// where the click itself is checked.)
const norbAt = () => page.evaluate(() => { const a = window.__engine.roomScene.actors.get('norb'); return { x: a.x, y: a.y }; });
await page.evaluate(() => window.__engine.setTextSpeed(0)); // slowest: left alone, the line stays for seconds
const stood = await norbAt();
await page.evaluate(() => { void window.__engine.runScript('x'.repeat(40), ''); }); // a line, with input locked
await page.waitForTimeout(300);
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

// --- "lines wait for a click": a line said while the player can't act stays
// up until it is skipped; lines said while they have control keep their timer.
// At the fastest text speed a line's own time is short (0.6 s), so "well past
// it" is quick to see.
await page.evaluate(() => window.__engine.setTextSpeed(1));
const timedMs = 600; // max(600, max(1400, 40 * 55) * 0.25): readingPace 1, fastest
const norbLine = () => page.evaluate(() => {
  const a = window.__engine.roomScene.actors.get('norb');
  return {
    text: a.speech?.text ?? null,
    cue: !!a.holdCue?.visible,
    pose: a.sprite.anims.currentAnim?.key ?? a.sprite.texture.key,
    busy: window.__engine.busy,
  };
});
const sayLocked = () => page.evaluate(() => { void window.__engine.runScript('x'.repeat(40), ''); }); // input locked, like a scene
const lineGone = async (ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(50)) if (!(await norbLine()).text) return true;
  return !(await norbLine()).text;
};
check('lines time out by default (the option is off)', (await page.evaluate(() => window.__engine.holdLines)) === false);
// Switched on by its row in the options panel.
await click(894, 25); // gear
await page.waitForTimeout(300);
const holdRow = await page.evaluate(() => { const b = window.__engine.uiScene.holdToggle.getBounds(); return { x: b.centerX, y: b.centerY }; });
await click(holdRow.x, holdRow.y);
await page.waitForTimeout(200);
const rowText = await page.evaluate(() => window.__engine.uiScene.holdToggle.text);
await click(894, 25); // close again
await page.waitForTimeout(300);
check('the options row switches "lines wait for a click" on', (await page.evaluate(() => window.__engine.holdLines)) === true && rowText.includes('ON'), `(${rowText})`);

await sayLocked();
await page.waitForTimeout(timedMs + 1900);
let held = await norbLine();
check('with it on, a scene line stays up well past its time', held.text === 'x'.repeat(40) && held.busy, JSON.stringify(held));
check('… the talker is back to idle (no flapping mouth)', /-idle-/.test(held.pose), `(${held.pose})`);
check('… and a marker blinks beside it', held.cue);
await page.screenshot({ path: `${SHOT}/qol-02-held.png` });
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

// A line said while the player has control (an ambient bark) keeps its timer:
// there a click walks instead, so it would never go.
const ambientMs = await page.evaluate(async () => {
  const t0 = performance.now();
  await window.__engine.makeContext().playerSay('x'.repeat(40));
  return performance.now() - t0;
});
check('an ambient line (player in control) still times out', ambientMs < timedMs + 500, `(${ambientMs.toFixed(0)}ms)`);

// Switched off while a line waits: it times out, its full time from then on.
await sayLocked();
await page.waitForTimeout(timedMs + 1200);
const waiting = (await norbLine()).cue;
await page.keyboard.press('h'); // the shortcut
const offAt = Date.now();
const goneAfterOff = await lineGone(timedMs + 1500);
check('switching it off mid-line lets the line time out', waiting && goneAfterOff && (await page.evaluate(() => window.__engine.holdLines)) === false, `(gone ${Date.now() - offAt}ms after switching off)`);
await settle();

// The choice is remembered (per game) across a reload.
await page.keyboard.press('h');
await page.waitForTimeout(200);
check('H switches it on again', await page.evaluate(() => window.__engine.holdLines === true));
await page.reload();
await page.waitForTimeout(3000);
check('the choice survives a reload', await page.evaluate(() => window.__engine.holdLines === true && localStorage.getItem('pnc-hold-') === '1'));
await page.evaluate(() => { window.__engine.setHoldLines(false); window.__engine.setTextSpeed(0.5); });

console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 8).join('\n') : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
