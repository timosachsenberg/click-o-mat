/**
 * "Just Add Water!": the ways between the rooms as the player sees them. In
 * every frame drawn it notes the fade, Kit and Wanda, and checks that
 *
 * - a new room is black until its fade-in, and Kit's way in (down the ladder,
 *   the stairs, the towpath steps, up through the hatch, in at a door) starts
 *   once the picture is up, not under the black;
 * - Wanda comes in after Kit: never seen before her, never standing on her
 *   feet, and on her own spot at the end (chapters 2, 3, 4 and 5);
 * - a click on her on her way, Esc on the way out and in the scene of a first
 *   visit, and leaving again before she has appeared all end well.
 */
import { chromium } from 'playwright';

const u = new URL(process.env.BASE_URL ?? 'http://localhost:5173/');
u.searchParams.set('game', 'english');
const url = (dev) => {
  u.searchParams.set('dev', dev);
  return u.href;
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
let failed = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};

/** Start in dev scene `dev`, with `flags` on top; lines are skipped as they come up. */
async function start(dev, flags = {}) {
  await page.goto(url(dev));
  // The title's start click (it is the audio's unlock), until the room is in.
  for (let k = 0; k < 40 && !(await page.evaluate(() => !!window.__engine?.roomScene?.roomDef)); k++) {
    await page.mouse.click(480, 438);
    await page.waitForTimeout(1000);
  }
  await page.evaluate((f) => {
    const e = window.__engine;
    const rs = e.roomScene;
    for (const [k, v] of Object.entries(f)) e.state.setFlag(k, v);
    const at = (id) => {
      const a = rs.actors.get(id);
      return a ? { x: a.x, y: a.y, a: a.sprite.visible ? a.sprite.alpha : 0 } : null;
    };
    const m = (window.__m = { log: [], rec: false, quiet: 0 });
    rs.game.events.on('postrender', () => {
      m.quiet = e.busy || e.dialogMode ? 0 : m.quiet + 1;
      if (m.rec) m.log.push({ t: e.gameTime, room: rs.roomDef.id, dark: rs.fadeRect.alpha, kit: at('player'), wanda: at('wanda') });
    });
    m.skip = setInterval(() => e.canSkipLine && e.events.emit('skipLine'), 120);
    /** The player's use of hotspot `id`, as a click on it runs it. */
    m.use = (id, verb = 'use') => {
      const h = rs.roomDef.hotspots.find((x) => x.id === id && (!x.visible || x.visible(e.state)));
      if (!h) throw new Error(`no hotspot ${id} in ${rs.roomDef.id}`);
      void rs.performVerb(h, verb);
    };
  }, flags);
  await idle();
}
/** Nothing runs any more (for 15 frames). */
const idle = () => page.waitForFunction(() => window.__m.quiet > 15, null, { timeout: 60000, polling: 50 });
const inRoom = (room) => page.waitForFunction((r) => window.__engine.roomScene.roomDef.id === r, room, { timeout: 30000, polling: 20 });
/** Kit and Wanda stand still. */
const still = () =>
  page.waitForFunction(
    () => {
      const rs = window.__engine.roomScene;
      const now = ['player', 'wanda'].map((id) => `${rs.actors.get(id)?.x},${rs.actors.get(id)?.y}`).join();
      const s = (window.__m.still ??= { at: '', n: 0 });
      s.n = s.at === now ? s.n + 1 : 0;
      s.at = now;
      return s.n > 12 && window.__m.quiet > 15 && !(rs.actors.get('wanda')?.x < 0);
    },
    null,
    { timeout: 30000, polling: 50 }
  );
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const live = (id) => page.evaluate((i) => { const a = window.__engine.roomScene.actors.get(i); return { x: a.x, y: a.y, a: a.sprite.alpha, cut: !!a.sprite.isCropped }; }, id);

/** Kit uses `hotspot`: the frames of the way into `to`, from its first one on. */
async function go(hotspot, to) {
  await page.evaluate((h) => {
    window.__m.log = [];
    window.__m.rec = true;
    window.__m.use(h);
  }, hotspot);
  await inRoom(to);
  await still();
  return page.evaluate((r) => {
    window.__m.rec = false;
    return { old: window.__m.log.filter((f) => f.room !== r), frames: window.__m.log.filter((f) => f.room === r) };
  }, to);
}

/** What every way into a room must be: black first, the motion seen. */
function checkWay(name, { frames }, moves) {
  const lit = frames.findIndex((f) => f.dark < 0.98);
  check(`${name}: the room is black until its fade-in`, lit >= 1 && frames.slice(0, lit).every((f) => f.dark > 0.98) && frames.slice(1).every((f, i) => f.dark <= frames[i].dark + 0.001));
  const shown = frames.findIndex((f) => f.dark < 0.02);
  let seen = 0;
  let under = 0;
  for (let i = 1; i < frames.length; i++) {
    const d = dist(frames[i].kit, frames[i - 1].kit);
    if (i > shown) seen += d;
    else if (frames[i - 1].dark < 1) under += d;
  }
  check(`${name}: Kit's way in is seen (at least ${moves} px), none of it under the fade`, seen >= moves && under < 8, `${Math.round(seen)} px seen, ${Math.round(under)} under the fade`);
}

/** …and with Wanda: after Kit, never on her, at `spot` in the end. */
function checkWanda(name, { frames }, spot) {
  const there = (a) => a && a.x > -100 && a.a > 0.02;
  const kit = frames.findIndex((f) => f.dark < 0.5 && there(f.kit));
  const wanda = frames.findIndex((f) => f.dark < 0.98 && there(f.wanda));
  check(`${name}: Wanda comes in after Kit`, kit >= 0 && wanda > kit && frames[wanda].t - frames[kit].t >= 300, `${Math.round(frames[wanda]?.t - frames[kit]?.t)} ms after her`);
  // Passing her is fine; standing on her feet is not.
  let on = 0;
  let worst = 0;
  for (let i = 1; i < frames.length; i++) {
    on = frames[i].wanda.a > 0.98 && dist(frames[i].wanda, frames[i].kit) < 12 ? on + frames[i].t - frames[i - 1].t : 0;
    worst = Math.max(worst, on);
  }
  check(`${name}: she never stands on Kit's feet`, worst < 250, `${Math.round(worst)} ms`);
  const end = frames.at(-1).wanda;
  check(`${name}: she ends on her spot (3 px)`, dist(end, spot) < 3 && end.a === 1, `${Math.round(end.x)},${Math.round(end.y)}, alpha ${end.a}; ${spot.x},${spot.y}`);
}

const P = (x, y) => ({ x, y });

// --- chapter 1: in at the doors ---------------------------------------------------------------
await start('market', {});
{
  const w = await go('frontdoor', 'kitchen');
  checkWay('ch1 market → kitchen', w, 45);
}

// --- chapters 2 and 3: the round from the market through the house to the canal ----------------
const ROUND = [
  ['frontdoor', 'kitchen', 45, P(1036, 410)],
  ['stairs', 'bedroom', 45, P(790, 412)],
  ['ladder', 'attic', 150, null],
  ['hatch', 'bedroom', 280, P(650, 414)],
  ['door', 'kitchen', 180, P(214, 410)],
  ['frontdoor', 'market', 45, P(226, 404)],
  ['steps', 'canal', 280, null],
  ['steps', 'market', 150, null],
];
const CHAPTERS = [
  ['ch2', 'c2-market-back', { 'once:c2MarketBack': true, stepsFree: true, 'once:c2Canal': true }, { attic: P(884, 404), canal: P(262, 406), market: P(1230, 390) }],
  ['ch3', 'c3-market-chalk', { c3HatchFree: true, 'once:c3Bubbles': true, 'once:c3Bedroom': true }, { attic: P(392, 404), canal: P(780, 406), market: P(1060, 404) }],
];
for (const [ch, dev, flags, own] of CHAPTERS) {
  await start(dev, flags);
  for (const [by, to, px, spot] of ROUND) {
    const from = await page.evaluate(() => window.__engine.state.currentRoom);
    const w = await go(by, to);
    const name = `${ch} ${from} → ${to}`;
    checkWay(name, w, px);
    checkWanda(name, w, spot ?? own[to]);
    if (by === 'ladder') {
      const ys = w.old.filter((f) => f.kit.a > 0.95 && f.dark < 0.05).map((f) => f.kit.y);
      check(`${name}: Kit climbs the ladder to the hatch before she goes`, Math.min(...ys) < 150, `up to y ${Math.round(Math.min(...ys))}`);
    }
  }
  const k = await live('player');
  const wa = await live('wanda');
  check(`${ch}: both are drawn whole again`, !k.cut && !wa.cut && k.a === 1 && wa.a === 1);
}

// --- chapter 4: with the party ------------------------------------------------------------------
await start('c4-tin', { c4SlotEmpty: true, c4SignRead: true, c4WandaCalled: true, c4SevenFree: true });
await page.evaluate(() => window.__engine.makeContext().place('wanda', 640, 410, 'left'));
for (const [by, to, px, spot] of [
  ['hatch', 'bedroom', 280, P(560, 420)],
  ['door', 'kitchen', 180, P(390, 414)],
  ['stairs', 'bedroom', 45, P(560, 420)],
  ['ladder', 'attic', 150, P(640, 410)],
]) {
  const from = await page.evaluate(() => window.__engine.state.currentRoom);
  const w = await go(by, to);
  checkWay(`ch4 ${from} → ${to}`, w, px);
  checkWanda(`ch4 ${from} → ${to}`, w, spot);
}

// --- chapter 5: with the class to Big Ben, and up the tower -----------------------------------------
await start('c5-class-drawer', { c5Signed: true, c5Swap: false, 'once:c5Square': false });
await page.evaluate(() => window.__engine.makeContext().addItem('pointer5', { silent: true }));
{
  const w = await go('door', 'square');
  checkWay('ch5 classroom → square', w, 45);
  checkWanda('ch5 classroom → square', w, P(806, 438));
}
await start('c5-square-in', { 'once:c5UpHere': false });
{
  const w = await go('gate', 'clockroom');
  checkWay('ch5 square → clockroom', w, 45);
  checkWanda('ch5 square → clockroom', w, P(684, 430));
}

// --- a click on her on her way, leaving before she is in, Esc ------------------------------------
await start('c2-market-back', { 'once:c2MarketBack': true });
await page.evaluate(() => window.__m.use('frontdoor'));
await inRoom('kitchen');
await page.waitForFunction(() => { const w = window.__engine.roomScene.actors.get('wanda'); return !window.__engine.busy && w.x > 1080 && w.x < 1190; }, null, { timeout: 20000, polling: 10 });
await page.evaluate(() => window.__m.use('wanda', 'lookat'));
await page.waitForTimeout(400);
await still();
{
  const [k, w] = [await live('player'), await live('wanda')];
  check('Look at Wanda on her way: she gets to her spot, Kit beside her', dist(w, P(1036, 410)) < 3 && dist(k, w) > 50 && dist(k, w) < 130, `Kit ${Math.round(k.x)},${Math.round(k.y)}, Wanda ${Math.round(w.x)},${Math.round(w.y)}`);
}

// Up the stairs, and down again as soon as Kit has the control: Wanda isn't there yet.
await page.evaluate(() => window.__m.use('stairs'));
await inRoom('bedroom');
await page.waitForFunction(() => window.__engine.roomScene.fadeRect.alpha < 0.05 && !window.__engine.busy, null, { timeout: 20000, polling: 5 });
{
  const x = await page.evaluate(() => {
    const e = window.__engine;
    const w = e.roomScene.actors.get('wanda').x;
    void e.makeContext().cutscene(async (c) => { await c.goToRoom('kitchen', 'stairs'); });
    return w;
  });
  await inRoom('kitchen');
  await still();
  const w = await live('wanda');
  check('left again while she was still coming in: she is on her spot in the next room, the game goes on', dist(w, P(214, 410)) < 3 && w.a === 1, `she was at x ${Math.round(x)}`);
}

// Esc on the way out shortens that way only; Esc in the scene of the first visit lands on its end.
await start('c2-market-back', { 'once:c2MarketBack': true, 'once:c2Kitchen': false });
await page.evaluate(() => {
  clearInterval(window.__m.skip);
  window.__m.use('frontdoor');
});
await inRoom('kitchen');
await page.waitForFunction(() => window.__engine.roomScene.fadeRect.alpha < 0.05, null, { timeout: 20000, polling: 10 });
await page.keyboard.press('Escape');
await idle();
await page.waitForTimeout(300);
{
  const w = await live('wanda');
  const k = await live('player');
  check('Esc in the scene of a first visit: Wanda on her spot, Kit at the entry', dist(w, P(1036, 410)) < 3 && w.a === 1 && !w.cut && dist(k, P(1180, 410)) < 3 && (await page.evaluate(() => !!window.__engine.state.getFlag('once:c2Kitchen'))));
}
await page.evaluate(() => {
  window.__m.log = [];
  window.__m.rec = true;
  window.__m.use('stairs');
});
await page.waitForFunction(() => window.__engine.roomScene.actors.get('player').y < 340, null, { timeout: 20000, polling: 10 });
await page.keyboard.press('Escape');
await inRoom('bedroom');
await still();
{
  const frames = await page.evaluate(() => window.__m.log.filter((f) => f.room === 'bedroom'));
  checkWay('Esc on the stairs: the way into the bedroom is not skipped', { frames }, 45);
}

// --- Number Seven hops off Wanda's head -----------------------------------------------------------
await start('c4-arrive', {});
{
  // (The scene has played while `start` waited: jump there again, watching.)
  await page.evaluate(() => {
    const e = window.__engine;
    window.__m.hop = [];
    e.roomScene.game.events.on('postrender', () => {
      const s = e.roomScene.actors.get('numberseven');
      const w = e.roomScene.actors.get('wanda');
      if (s && s.x < 0) window.__m.armed = true; // (the scene anew: he is still on her head)
      if (window.__m.armed && s && s.x > 0 && window.__m.hop.length < 40) window.__m.hop.push({ x: s.x, y: s.y, wy: w.y });
    });
    void e.devJump(e.devScenes.find((d) => d.id === 'c4-arrive'));
  });
  await page.waitForFunction(() => window.__m.hop.length >= 40, null, { timeout: 90000, polling: 100 });
  const hop = await page.evaluate(() => window.__m.hop);
  const steps = hop.slice(1).map((h, i) => dist(h, hop[i]));
  check("Seven hops from Wanda's head to the floor", hop[0].y < hop[0].wy - 80 && Math.abs(hop.at(-1).y - hop.at(-1).wy - 4) < 3 && steps.filter((d) => d > 1).length >= 8, `from y ${Math.round(hop[0].y)} to ${Math.round(hop.at(-1).y)}`);
}

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
if (failed) {
  console.log(`${failed} checks failed`);
  process.exitCode = 1;
} else console.log('verify-moves: all checks passed');
