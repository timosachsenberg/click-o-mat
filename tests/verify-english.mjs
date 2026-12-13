import { chromium } from 'playwright';
import { makeSettle } from './helpers.mjs';

// "Just Add Water!" — the English adventure for beginners: the title-screen
// picker (SPIEL · ENGLISH · DEMO), the English UI, the German help (the DE
// button, the G key, the options row; remembered per game) on speech,
// sentence line, verbs, choices and toasts, every developer scene, and the
// whole chapter played through the real UI with the German help on — after
// which no text the player saw may be missing its German
// (`engine.glossMisses` stays empty).

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOT = process.env.SHOT_DIR ?? '.';
const withGame = (id, params = {}) => {
  const u = new URL(BASE);
  u.searchParams.set('game', id);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && m.text().startsWith('lang.ts'))) errors.push(m.text()); });
const check = (label, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };

let box;
const gx = (x) => box.x + (x / 960) * box.width;
const gy = (y) => box.y + (y / 600) * box.height;
const click = (x, y, opts = {}) => page.mouse.click(gx(x), gy(y), opts);
const ev = (fn, arg) => page.evaluate(fn, arg);
const open = async (url) => {
  await page.goto(url);
  await page.waitForTimeout(3000);
  box = await page.locator('canvas').boundingBox();
};
const flag = (k) => ev((k) => window.__engine.state.getFlag(k), k);
const inv = () => ev(() => [...window.__engine.state.inventory]);
const room = () => ev(() => window.__engine.state.currentRoom);
const settle = makeSettle(page, { stopAtChoices: true, interval: 200 });
const settleAll = makeSettle(page, { interval: 200 });

// --- the title: three games, pick the English one -----------------------------
await open(withGame('goa'));
check('the launcher lists the adventure, the English game and the demo', await ev(() => window.__engine.launcher.games.map((g) => g.id).join(',') === 'goa,english,demo'));
await Promise.all([page.waitForURL(/game=english/), click(501, 62)]); // SPIEL · ENGLISH · DEMO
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
check('a new game starts in the bedroom', (await room()) === 'bedroom');
check('Kit has her mobile phone', (await inv()).join(',') === 'phone');

// --- German help: the DE button, the G key, remembered -----------------------
const deButton = () => ev(() => { const b = window.__engine.uiScene.glossButton.getBounds(); return { x: b.centerX, y: b.centerY }; });
const de = await deButton();
await click(de.x, de.y);
await page.waitForTimeout(300);
check('the DE button switches the German help on', await ev(() => window.__engine.glossOn === true));
check('the verbs carry their German', await ev(() => window.__engine.glossOf('Look at') === 'Schau an' && window.__engine.glossOf('Pick up') === 'Nimm'));
check('names carry their German', await ev(() => window.__engine.glossOf('mobile phone') === 'Handy'));
await page.keyboard.press('g');
await page.waitForTimeout(300);
check('G switches it off again', await ev(() => window.__engine.glossOn === false));
await page.keyboard.press('g');
await page.waitForTimeout(300);
await open(withGame('english'));
check('the choice is remembered for the English game', await ev(() => window.__engine.glossOn === true));
await open(withGame('demo'));
check('… and only for it: the demo has no German help', await ev(() => window.__engine.offersGloss === false && window.__engine.glossOn === false && !window.__engine.uiScene?.glossButton));

// --- every developer scene opens cleanly --------------------------------------
await open(withGame('english', { dev: '' }));
await click(480, 300);
await page.waitForTimeout(2000);
await settleAll();
const scenes = await ev(() => window.__engine.devScenes.map((s) => ({ id: s.id, room: s.room })));
check('every room has developer scenes', ['bedroom', 'kitchen', 'market', 'canteen', 'classroom'].every((r) => scenes.some((s) => s.room === r)), scenes.map((s) => s.id).join(' '));
// Some scenes end in a dialog waiting for a choice (Mrs Twigg's question, the
// talk): a jump is refused then, so the next scene starts from its link.
let inDialog = false;
for (const s of scenes) {
  const before = errors.length;
  let ok = true;
  if (inDialog) {
    await open(withGame('english', { dev: s.id }));
    await click(480, 300);
    await page.waitForTimeout(2000);
  } else {
    ok = await ev((id) => window.__engine.devJump(window.__engine.devScenes.find((x) => x.id === id)), s.id);
  }
  for (let i = 0; i < 40 && (await room()) !== s.room; i++) await page.waitForTimeout(150);
  await page.waitForTimeout(400);
  await settle();
  inDialog = await ev(() => window.__engine.dialogMode);
  check(`dev scene ${s.id}`, ok !== false && (await room()) === s.room && errors.length === before, errors.slice(before).join(' | '));
}

// --- the whole chapter, with German help on ----------------------------------
// (filled in once the rooms are built)

check('no text without its German', await ev(() => window.__engine.glossMisses.size === 0), await ev(() => [...window.__engine.glossMisses].slice(0, 6).join(' | ')));
console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 8).join('\n') : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
