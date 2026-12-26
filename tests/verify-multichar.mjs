import { chromium } from 'playwright';
import { makeSettle } from './helpers.mjs';

// The engine-demo suites run the demo (the page's other game is the adventure).
const BASE = process.env.BASE_URL ?? 'http://localhost:5173/?game=demo';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(BASE);
await page.waitForTimeout(3000);
const box = await page.locator('canvas').boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); // dismiss title
await page.waitForTimeout(1000);
const gx = (x) => box.x + (x / 960) * box.width;
const gy = (y) => box.y + (y / 600) * box.height;
const click = (x, y, opts = {}) => page.mouse.click(gx(x), gy(y), opts);
const scroll = () => page.evaluate(() => { const c = window.__engine.roomScene.cameras.main; return { x: c.scrollX, y: c.scrollY }; });
const clickWorld = async (wx, wy, opts = {}) => { const s = await scroll(); await click(wx - s.x, wy - s.y, opts); };
// Stop the camera lerp and centre it, so world→screen clicks are stable.
const parkCam = (wx, wy) => page.evaluate(({ wx, wy }) => { const c = window.__engine.roomScene.cameras.main; c.stopFollow(); c.centerOn(wx, wy); }, { wx, wy });
const settle = makeSettle(page);
const check = (label, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };
const S = () => page.evaluate(() => ({
  active: window.__engine.state.activeChar,
  party: [...window.__engine.state.party],
  invNorb: [...window.__engine.state.inventoryOf('norb')],
  invPia: [...window.__engine.state.inventoryOf('pia')],
  room: window.__engine.state.currentRoom,
}));

await settle(); // lab intro

// --- single character until Pia joins: switcher hidden, party = [norb]
let s = await S();
check('starts single-character', s.party.length === 1 && s.active === 'norb', `(party=${s.party})`);

// Jump to the mountain (skip the climb) and pick up the canteen.
await page.evaluate(async () => {
  window.__engine.state.setFlag('mountain-intro-done');
  window.__engine.state.setFlag('once:mountain-intro');
  await window.__engine.roomScene.enterRoom('mountain', 'fromDoor');
});
await settle();
await page.evaluate(() => window.__engine.roomScene.actors.get('norb').setPosition(492, 828));
await page.waitForTimeout(150);
await page.evaluate(() => { const st = window.__engine.state; st.setFlag('canteenTaken'); st.addItem('canteen'); window.__engine.roomScene.repaintRoom(); window.__engine.events.emit('ui'); });
s = await S();
check('Norb picked up the canteen', s.invNorb.includes('canteen'));

// --- talk to Pia at the summit → she joins the party
// (She's tiny up here via the scale map, so click her sprite's centre.)
const piaAt = () => page.evaluate(() => { const b = window.__engine.roomScene.actors.get('pia').sprite.getBounds(); return { x: b.centerX, y: b.centerY }; });
await page.evaluate(() => window.__engine.roomScene.actors.get('norb').setPosition(1250, 300));
await parkCam(1250, 300);
await page.waitForTimeout(200);
let pt = await piaAt();
await clickWorld(pt.x, pt.y, { button: 'right' }); // talk (default verb)
await settle();
s = await S();
check('Pia joined the party', s.party.length === 2 && s.party.includes('pia'), `(party=${s.party})`);
check('control stays with Norb on join', s.active === 'norb');

// --- switch to Pia (number key 2) → her inventory is separate (empty)
await page.keyboard.press('2');
await settle();
s = await S();
check('switched control to Pia', s.active === 'pia');
check("Pia's inventory is separate (empty)", s.invPia.length === 0 && s.invNorb.includes('canteen'));

// --- switch back to Norb (portrait click at top-left) and pass the canteen
await page.keyboard.press('1');
await settle();
check('switched back to Norb', (await S()).active === 'norb');
await page.evaluate(() => {
  for (const key of ['2', '1']) for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key, code: `Digit${key}`, keyCode: key.charCodeAt(0) }));
});
await settle();
check('keys 2 and 1 within one frame act in turn: Norb again', (await S()).active === 'norb');

// Give canteen to Pia via her hotspot (arm item, click her). She's co-located.
await page.evaluate(() => window.__engine.roomScene.actors.get('norb').setPosition(1250, 300));
await parkCam(1250, 300);
await page.waitForTimeout(200);
await page.evaluate(() => { window.__engine.setPendingItem('canteen', 'give'); });
pt = await piaAt();
await clickWorld(pt.x, pt.y);
await settle();
s = await S();
check('canteen passed to Pia (scripted give)', !s.invNorb.includes('canteen'), `(norb=${s.invNorb})`);
check('Norb rewarded with the medal', s.invNorb.includes('medal'));

// --- save/load round-trips the whole party
await page.keyboard.press('F5');
await page.waitForTimeout(400);
await page.evaluate(() => { window.__engine.state.addItem('battery', 'pia'); }); // dirty Pia's inv
await page.evaluate(() => window.__engine.load());
await settle();
s = await S();
check('save/load restored the party', s.party.length === 2 && s.active === 'norb');
check('save/load restored per-character inventories', s.invNorb.includes('medal') && !s.invPia.includes('battery'));

// --- cross-room switch: Norb goes inside, Pia stays on the mountain
await page.evaluate(() => window.__engine.roomScene.actors.get('norb').setPosition(300, 812));
await parkCam(300, 812);
await page.waitForTimeout(200);
await clickWorld(132, 700, { button: 'right' }); // front door -> stairhall
await settle();
// Assert on the ACTUAL loaded scene, not just state.
const sceneRoom = () => page.evaluate(() => window.__engine.roomScene.roomDef.id);
const playerControllable = () => page.evaluate(() => !!window.__engine.roomScene.actors.get(window.__engine.state.activeChar));
check('Norb moved inside (stairhall)', (await sceneRoom()) === 'stairhall');
check('Pia parked on the mountain', (await page.evaluate(() => window.__engine.state.chars.pia.room)) === 'mountain');
// Switch to Pia (in another room) → the scene must actually fade to the mountain
// and Pia must be controllable there.
await page.keyboard.press('2');
await settle();
await page.waitForTimeout(500);
s = await S();
check('switch-to-other-room changes active char', s.active === 'pia');
check('switch-to-other-room loads that room in the scene', (await sceneRoom()) === 'mountain', `(scene=${await sceneRoom()})`);
check('switched-to character is controllable', await playerControllable());
// And back: switching to Norb returns the scene to the stair hall.
await page.keyboard.press('1');
await settle();
await page.waitForTimeout(500);
check('switching back loads the other room too', (await sceneRoom()) === 'stairhall', `(scene=${await sceneRoom()})`);

// --- the portraits sit in the room's corner: while a scene's line waits for
// a click (the text speed's ▼ stop), a click on one skips the line like one
// on the room around it, and switches nobody; a while later it switches.
const portrait = (i) => ({ x: 12 + i * 52 + 23, y: 10 + 23 });
await page.evaluate(() => window.__engine.setTextSpeed(0)); // text waits for a click
await page.evaluate(() => { void window.__engine.runScript('x'.repeat(10), ''); }); // a scene's line
let lineWaits = false;
for (let i = 0; i < 80 && !lineWaits; i++) {
  await page.waitForTimeout(100);
  lineWaits = await page.evaluate(() => window.__engine.roomScene.actors.get('norb')?.speechHeld === true);
}
await click(portrait(1).x, portrait(1).y);
await page.waitForTimeout(500);
const afterPortrait = await page.evaluate(() => ({
  line: window.__engine.roomScene.actors.get('norb')?.speech?.text ?? null,
  busy: window.__engine.busy,
  active: window.__engine.state.activeChar,
}));
check('a click on a portrait skips a line waiting for a click, and switches nobody', lineWaits && !afterPortrait.line && !afterPortrait.busy && afterPortrait.active === 'norb',
  JSON.stringify({ lineWaits, ...afterPortrait }));
await page.evaluate(() => window.__engine.setTextSpeed(0.5));
await page.waitForTimeout(400);
await click(portrait(1).x, portrait(1).y);
await settle();
await page.waitForTimeout(500);
check('… a click on it a moment later switches to her', (await S()).active === 'pia' && (await sceneRoom()) === 'mountain', `(scene=${await sceneRoom()})`);

// --- keys faster than the fade: each member stays in their own room (a switch
// into another room holds the input until that room is in), and Esc finds no
// scene to skip in it (it would skip the new room's own, unseen)
const where = () => page.evaluate(() => {
  const e = window.__engine, at = (id) => { const c = e.state.chars[id]; return { room: c.room, x: Math.round(c.pos.x), y: Math.round(c.pos.y) }; };
  return { norb: at('norb'), pia: at('pia'), scene: e.roomScene.roomDef.id, active: e.state.activeChar };
});
await page.keyboard.press('1');
await settle();
await page.waitForTimeout(500);
const before = await where();
const escInFade = await page.evaluate(async () => {
  let esc = null;
  for (const key of ['2', 'Escape', '1', '2']) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, keyCode: key === 'Escape' ? 27 : key.charCodeAt(0) }));
    if (key === 'Escape') esc = { held: window.__engine.busy, skipping: window.__engine.skipping };
    await new Promise((r) => setTimeout(r, 100));
  }
  return esc;
});
await settle();
await page.waitForTimeout(800);
const after = await where();
check('keys 2, 1, 2 within the fade: both still in their rooms, on their spots', JSON.stringify([after.norb, after.pia]) === JSON.stringify([before.norb, before.pia]) && after.scene === after[after.active].room,
  JSON.stringify({ before, after }));
check('… and Esc in the fade skips nothing', escInFade.held && !escInFade.skipping, JSON.stringify(escInFade));

// --- a switch while the active member walks to use something: at once, one
// action; the walk ends there and what it was for is off
if (after.active !== 'pia') { await page.keyboard.press('2'); await settle(); }
await page.evaluate(() => window.__engine.roomScene.actors.get('pia').setPosition(492, 828));
await parkCam(300, 812);
await page.waitForTimeout(200);
await clickWorld(132, 700, { button: 'right' }); // the front door: a walk, then the stairhall
let walk = null;
for (let i = 0; i < 60 && !walk; i++) {
  await page.waitForTimeout(50);
  walk = await page.evaluate(() => { const e = window.__engine, a = e.roomScene.actors.get('pia'); return e.busy && e.interruptible && a.x < 470 ? { x: a.x, acts: e.playerActs } : null; });
}
await click(portrait(0).x, portrait(0).y);
await settle();
await page.waitForTimeout(500);
const w = await where();
const acts = await page.evaluate(() => window.__engine.playerActs);
check('a portrait clicked during a walk switches at once: Norb in the stairhall, Pia still on the mountain, short of the door',
  !!walk && w.active === 'norb' && w.scene === 'stairhall' && w.pia.room === 'mountain' && w.pia.x < 470 && w.pia.x > 160 && acts === walk.acts + 1, JSON.stringify({ walk, acts, ...w }));

// --- a badge over an actor's head (ActorDef.badge), and in their portrait
await page.evaluate(() => window.__engine.roomScene.enterRoom('mountain', 'fromDoor'));
await settle();
const badge = () => page.evaluate(() => {
  const e = window.__engine, a = e.roomScene.actors.get('pia'), b = a.badge;
  const strip = e.uiScene.partyBar.list.filter((o) => o.texture?.key === 'icon-canteen').length;
  return { shown: !!b && b.visible, overHead: !!b && Math.abs(b.x - a.x) < 1 && b.y < a.y - a.sprite.displayHeight / 2, strip };
});
check('no badge without ActorDef.badge', !(await badge()).shown && (await badge()).strip === 0);
const setBadge = (on) => page.evaluate(async (on) => {
  const e = window.__engine;
  e.actors.pia.badge = (s) => (s.getFlag('test-badge') ? 'icon-canteen' : undefined);
  e.state.setFlag('test-badge', on);
  await e.roomScene.repaintRoom();
  e.events.emit('party');
}, on);
await setBadge(true);
await page.waitForTimeout(200);
let b = await badge();
check('the badge floats over her head and sits in her portrait', b.shown && b.overHead && b.strip === 1, JSON.stringify(b));
await page.evaluate(() => { void window.__engine.roomScene.actors.get('pia').say('Hello there, Norb!'); });
await page.waitForTimeout(150);
b = await badge();
check('… hidden while her own line shows', !b.shown, JSON.stringify(b));
await page.evaluate(() => window.__engine.events.emit('skipLine'));
await page.waitForTimeout(150);
check('… and back after it', (await badge()).shown);
await setBadge(false);
await page.waitForTimeout(150);
b = await badge();
check('… and gone from both when the state says so', !b.shown && b.strip === 0, JSON.stringify(b));

// --- a member leaves the party (ctx.removeFromParty)
const leave = (id) => page.evaluate((id) => {
  const e = window.__engine;
  e.removeFromParty(id);
  return { party: [...e.state.party], active: e.state.activeChar, stored: Object.keys(e.state.chars), stands: e.roomScene.actors.has('pia'), strip: e.uiScene.partyBar.visible };
}, id);
let gone = await leave('norb');
check('the active character cannot leave the party', gone.party.length === 2 && gone.active === 'norb', JSON.stringify(gone));
gone = await leave('pia');
check('Pia leaves: out of the party and the strip, still standing in the room', gone.party.join() === 'norb' && !gone.stored.includes('pia') && gone.stands && !gone.strip, JSON.stringify(gone));
await page.keyboard.press('2');
await page.waitForTimeout(200);
check('… key 2 switches to nobody', (await S()).active === 'norb');
await page.evaluate(() => { window.__engine.save(); });
await page.waitForTimeout(300);
await page.evaluate(() => window.__engine.load());
await settle();
s = await S();
check('… and a save and a load keep it so', s.party.join() === 'norb' && s.active === 'norb', `(party=${s.party})`);
await page.evaluate(() => { const e = window.__engine; e.addToParty('pia', { room: 'mountain', pos: { x: 1250, y: 300 } }); });
s = await S();
check('she can join again, with empty hands', s.party.join() === 'norb,pia' && s.invPia.length === 0, `(pia=${s.invPia})`);

console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 8).join('\n') : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
