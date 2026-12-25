import { chromium } from 'playwright';
import { evaluateSafe, makeSettle, untilClickMayAct } from './helpers.mjs';

// "Folge dem Bass" — the adventure next to the demo: the title-screen game
// picker, the German UI, the start inventory (the two-euro coin), the toilet
// steps, and the Picasso riddle played through the real UI: buy the only
// drink in stock, drink it, swap the can for 25 cents, jam the coin in the
// jukebox, play Ali's song, and during three refrains slide Ali's ouzo in
// front of the Partykiller — he dances himself to sleep, Ali gives up the
// password. The game starts in a dorm kitchen the afternoon after a party
// (the door has lost its handle): coffee pot → sink → coffee machine → hot
// coffee on the iced-up freezer → pizza into the oven → asleep on the sofa →
// smoke, the fire brigade's ladder at the balcony → down it and by bus to the
// Neckarbrücke; between the bridge and the bar lie the Epplehaus and the
// döner stand.
// Sit on the Zocker-Hocker at the slot machines and it collapses: its worm-eaten leg
// comes along out onto the
// Neckarbrücke, and into the next punt full of Burschenschaftler with it:
// the woodworms sink it, and a cap floats to the jetty at the Hölderlinturm,
// a walk along the whole Neckarfront away. The bar can be left any time;
// between it and the bridge lies the Epplehaus, with Flaschenfloh and pigeons.

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOT = process.env.SHOT_DIR ?? '.';
const withGame = (id) => {
  const u = new URL(BASE);
  u.searchParams.set('game', id);
  return u.toString();
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const check = (label, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };

await page.goto(withGame('goa'));
await page.waitForTimeout(3000);
const box = await page.locator('canvas').boundingBox();
const gx = (x) => box.x + (x / 960) * box.width;
const gy = (y) => box.y + (y / 600) * box.height;
const click = (x, y, opts = {}) => page.mouse.click(gx(x), gy(y), opts);
const ev = (fn, arg) => evaluateSafe(page, fn, arg);

// --- title: picker + German menu
check('launcher lists the game, the English game and the demo', await ev(() => window.__engine.launcher?.games.map((g) => g.id).join(',') === 'goa,english,demo'));
check('the adventure is the current game', await ev(() => window.__engine.launcher.current === 'goa'));
check('UI strings are German', await ev(() => window.__engine.strings.verbs.lookat === 'Schau an' && window.__engine.strings.newGame.includes('NEUES SPIEL')));
await page.screenshot({ path: `${SHOT}/goa-01-title.png` });
// Clicking the already-selected entry neither reloads nor starts the game.
await click(343, 62); // [SPIEL]
await page.waitForTimeout(600);
check('clicking the current game keeps the title up', await ev(() => !window.__engine.roomScene));

await click(480, 300); // start
await page.waitForTimeout(1500);

const settle = makeSettle(page, { stopAtChoices: true, interval: 200 });
const choices = () => ev(() => window.__engine.uiScene.choiceContainer.list
  .filter((t) => t.type === 'Text' && t.visible && t.text.startsWith('●'))
  .map((t) => { const b = t.getBounds(); return { text: t.text.slice(2), x: b.centerX, y: b.centerY }; }));
/** Every choice on offer, across all pages (ends on the page it started on). */
const allChoices = async () => {
  const seen = [];
  for (let p = 0; p < 6; p++) {
    const page1 = await choices();
    if (page1.length && seen.some((t) => t === page1[0].text)) break;
    seen.push(...page1.map((c) => c.text));
    await ev(() => window.__engine.uiScene.choiceChangePage?.(1));
    await page.waitForTimeout(120);
  }
  return [...new Set(seen)];
};
const pick = async (prefix) => {
  for (let i = 0; i < 40 && !(await ev(() => window.__engine.choicesShowing)); i++) await page.waitForTimeout(150);
  let list = await choices();
  let c = list.find((l) => l.text.startsWith(prefix));
  // Long lists paginate (how many fit depends on the browser's text metrics):
  // leaf through the pages until the choice turns up.
  for (let p = 0; !c && p < 4; p++) {
    await ev(() => window.__engine.uiScene.choiceChangePage?.(1));
    await page.waitForTimeout(120);
    const more = await choices();
    list = [...list, ...more.filter((m) => !list.some((l) => l.text === m.text))];
    c = more.find((l) => l.text.startsWith(prefix));
  }
  if (!c) throw new Error(`no choice "${prefix}" in: ${list.map((l) => l.text).join(' | ')}`);
  await untilClickMayAct(page); // (choices take no click in their first 0.3 s)
  await click(c.x, c.y);
  await page.waitForTimeout(200);
  if (await ev(() => window.__engine.choicesShowing)) {
    // The click landed while the choices were still settling: once more.
    const again = (await choices()).find((l) => l.text.startsWith(prefix));
    if (again) await click(again.x, again.y);
    await page.waitForTimeout(200);
  }
  await settle();
};
const flag = (k) => ev((k) => window.__engine.state.getFlag(k), k);
const inv = () => ev(() => [...window.__engine.state.inventory]);
const hotspotAt = (x, y) => ev(({ x, y }) => window.__engine.roomScene.hotspotAt({ x, y })?.id ?? null, { x, y });
const copAnim = () => ev(() => window.__engine.roomScene.actors.get('cop').sprite.anims.currentAnim?.key ?? null);
const aliAnim = () => ev(() => window.__engine.roomScene.actors.get('ali').sprite.anims.currentAnim?.key ?? null);
/** Pick a verb from the grid once the UI accepts input again. */
const verb = async (id, x, y = 486) => {
  await settle();
  for (let i = 0; i < 20; i++) {
    await click(x, y);
    await page.waitForTimeout(150);
    if ((await ev(() => window.__engine.selectedVerb)) === id) return;
    await page.waitForTimeout(250);
  }
  throw new Error(`could not select verb ${id}`);
};
const useItemOn = async (x, y) => {
  await click(522, 505); // the (only) item, in hand
  await click(x, y);
  await settle();
};
const waitFor = async (fn, ms, label) => {
  for (let t = 0; t < ms; t += 200) {
    if (await fn()) return true;
    await page.waitForTimeout(200);
  }
  console.log(`  (timed out waiting for ${label})`);
  return false;
};

const room = () => ev(() => window.__engine.state.currentRoom);
const goTo = async (id, x, y, opts) => {
  await click(x, y, opts);
  await waitFor(async () => (await room()) === id, 14000, id);
  await settle();
};

// The kitchen is wider than the screen: click a world point, walking towards
// it first while it is off screen (the camera follows the player).
const camX = () => ev(() => window.__engine.roomScene.cameras.main.scrollX);
const camSettle = async () => {
  let last = NaN;
  for (let i = 0; i < 40; i++) {
    const sx = await camX();
    if (sx === last) return sx;
    last = sx;
    await page.waitForTimeout(120);
  }
  return last;
};
const clickW = async (x, y, opts = {}) => {
  for (let i = 0; i < 6; i++) {
    const sx = await camSettle();
    if (x - sx >= 12 && x - sx <= 948) return click(x - sx, y, opts);
    await click(x - sx < 12 ? 40 : 900, 430);
    await page.waitForTimeout(300);
    await settle();
  }
  throw new Error(`world point ${x},${y} stays off screen`);
};
const VERBS = { pickup: [178, 486], open: [50, 524], talkto: [190, 562] };
const doVerbW = async (id, x, y) => {
  await verb(id, ...VERBS[id]);
  await clickW(x, y);
  await settle();
};
/** Take an item in hand (by its inventory slot) and use it on a world point. */
const useItemOnW = async (item, x, y) => {
  await settle();
  const i = (await inv()).indexOf(item);
  if (i < 0) throw new Error(`no ${item} in the inventory: ${JSON.stringify(await inv())}`);
  await click(522 + i * 112, 505);
  await page.waitForTimeout(150);
  await clickW(x, y);
  await settle();
};
const playerPos = () => ev(() => { const a = window.__engine.roomScene.actors.get('player'); return { x: a.x, y: a.y, visible: a.sprite.visible }; });

// --- the game starts in the dorm kitchen: asleep on the sofa, the morning (well: afternoon) after
check('starts in the dorm kitchen', (await room()) === 'kueche');
check('the player lies on the sofa, asleep', (await ev(() => window.__engine.roomScene.layerObj('schlaefer').visible)) === true);
await settle(); // wakes up, sits up, gets up
check('awake and up', (await flag('kuecheWach')) === true && !(await ev(() => window.__engine.roomScene.layerObj('schlaefer').visible)));
const risen = await playerPos();
check('standing in front of the sofa', Math.abs(risen.x - 262) < 4 && Math.abs(risen.y - 362) < 4 && risen.visible, JSON.stringify(risen));
check('the two-euro coin is in the inventory from the start', JSON.stringify(await inv()) === '["euro"]', JSON.stringify(await inv()));
check('the easy mode is off by default', await ev(() => window.__engine.offersEasyMode && !window.__engine.easyMode));
check('the kitchen scrolls', await ev(() => window.__engine.roomScene.cameras.main.getBounds().width === 1680));
await page.screenshot({ path: `${SHOT}/goa-00-kueche.png` });

// The door has no handle, the freezer is iced shut.
await doVerbW('open', 60, 220);
check('the door won\'t open without its handle', (await room()) === 'kueche');
await doVerbW('open', 456, 197);
check('the freezer is iced shut', !(await flag('eisWeg')) && !(await inv()).includes('pizza'));

// The coffee: the pot is on the table, full of last night's punch.
await clickW(1066, 328); // default verb: take
await settle();
check('took the coffee pot (full of punch)', (await inv()).includes('bowlekanne'), JSON.stringify(await inv()));
await useItemOnW('bowlekanne', 694, 216); // the sink
check('punch poured away, pot rinsed', (await inv()).includes('kanne') && !(await inv()).includes('bowlekanne'), JSON.stringify(await inv()));
await useItemOnW('kanne', 539, 218); // the coffee machine
check('coffee brewed', (await inv()).includes('kaffee') && !(await inv()).includes('kanne'), JSON.stringify(await inv()));
// Drink it: in hand, then a click on it again.
await settle();
const cup = (await inv()).indexOf('kaffee');
await click(522 + cup * 112, 505);
await page.waitForTimeout(200);
await click(522 + cup * 112, 505);
await settle();
check('far too hot to drink', (await flag('kaffeeVerbrannt')) === true && (await inv()).includes('kaffee'));
await useItemOnW('kaffee', 456, 197); // on the ice
check('the hot coffee thaws the freezer', (await flag('eisWeg')) === true && !(await inv()).includes('kaffee'));
await doVerbW('open', 456, 197);
check('the frozen pizza comes free', (await inv()).includes('pizza'), JSON.stringify(await inv()));

// Pizza into the oven, highest setting — and asleep on the sofa again.
let slept = false;
await settle();
const pz = (await inv()).indexOf('pizza');
await click(522 + pz * 112, 505);
await page.waitForTimeout(150);
await clickW(818, 293); // the oven
let panned = 0;
await settle(async () => {
  if (await flag('schlaeft')) slept = true;
  panned = Math.max(panned, await camX());
});
check('fell asleep on the sofa while it baked', slept);
check('the camera went out to the balcony for the fire brigade, and came back', panned === 720 && (await camX()) < 720 && !(await ev(() => window.__engine.roomScene.cameraReleased)), `(max ${panned})`);
check('an hour later: smoke, the fire brigade at the balcony', (await flag('brand')) === true && !(await flag('schlaeft')) && (await ev(() => window.__engine.roomScene.layerObj('leiter').visible)));
check('the pizza is charcoal', !(await inv()).includes('pizza') && (await room()) === 'kueche');
const woke = await playerPos();
check('awake again, at the oven', woke.visible && Math.abs(woke.x - 812) < 4, JSON.stringify(woke));
// The fire fighter on his ladder: walk out onto the balcony, talk, climb down.
await doVerbW('talkto', 1644, 260);
check('the fire fighter talks', await ev(() => window.__engine.choicesShowing));
await page.screenshot({ path: `${SHOT}/goa-00b-feuerwehr.png` });
await pick('Können Sie mich');
await pick('Ich komme');
check('out on the balcony, at the ladder', (await playerPos()).x > 1500);
await clickW(1646, 360); // the ladder: default verb use
await waitFor(async () => (await room()) === 'neckar', 30000, 'down the ladder and off by bus');
check('down the ladder: the kitchen is done', (await flag('kuecheDone')) === true);

// --- on by bus to the Neckarbrücke: off the bus
await settle(); // the bus pulls in, the player gets off, the bus drives away
check('then on the Neckarbrücke', (await room()) === 'neckar');
check('the bus has driven off', (await flag('busGone')) === true && !(await ev(() => window.__engine.roomScene.layerObj('bus').visible)));
const start = await ev(() => { const a = window.__engine.roomScene.actors.get('player'); return { x: a.x, y: a.y }; });
check('the player got off at the bus stop', Math.abs(start.x - 652) < 4 && Math.abs(start.y - 432) < 4, JSON.stringify(start));
check('nothing but the coin is left of the kitchen', JSON.stringify(await inv()) === '["euro"]', JSON.stringify(await inv()));
await page.screenshot({ path: `${SHOT}/goa-01b-bridge.png` });

// --- the Epplehaus: Flaschenfloh by the bottle banks, pigeons strolling about
await goTo('epplehaus', 15, 432);
check('the bridge\'s left end leads to the Epplehaus', (await room()) === 'epplehaus');
await page.screenshot({ path: `${SHOT}/goa-02a-epplehaus.png` });
const actorsHere = await ev(() => [...window.__engine.roomScene.actors.keys()]);
check('Flaschenfloh is there', actorsHere.includes('floh') && (await hotspotAt(556, 300)) === 'floh', actorsHere.join(','));
const pigeons = () => ev(() => [...window.__engine.roomScene.actors.entries()].filter(([k]) => k.startsWith('taube')).map(([k, a]) => [k, Math.round(a.x), Math.round(a.y)]));
const before = await pigeons();
check('and a flock of pigeons', before.length >= 8, String(before.length));
await page.waitForTimeout(5000);
const after = await pigeons();
const moved = after.filter(([k, x, y], i) => Math.abs(x - before[i][1]) + Math.abs(y - before[i][2]) > 8).length;
check('the pigeons walk about', moved >= 2, `(${moved} moved)`);
// A pigeon in front of an exit would take the click meant for the exit (that
// stalled this suite once): they keep out of the strips at both ends. One is
// put right at the left strip's edge with the player on its other side, so
// the next thing it does is flee towards the exit — and wherever the flock
// goes meanwhile, nobody may ever be inside a strip.
await ev(() => {
  const rs = window.__engine.roomScene;
  const t = rs.actors.get('taube8');
  t.stop(); // (it may be strolling: a walk in flight would carry it off again)
  t.setPosition(114, 404);
  rs.actors.get('player').setPosition(158, 404);
});
let leftmost = Infinity;
let rightmost = -Infinity;
let fledLeft = false;
for (let i = 0; i < 40; i++) {
  const now = await pigeons();
  for (const [k, x] of now) {
    leftmost = Math.min(leftmost, x);
    rightmost = Math.max(rightmost, x);
    if (k === 'taube8' && x < 113) fledLeft = true;
  }
  await page.waitForTimeout(100);
}
check('shooed towards the exit, the pigeon runs that way', fledLeft);
check('and no pigeon ever enters an exit strip', leftmost >= 108 && rightmost <= 852, `(x from ${leftmost} to ${rightmost})`);
// With a pigeon as close to an exit as it can get, the exit still takes the click.
const edges = await ev(() => {
  const rs = window.__engine.roomScene;
  const at = (x, y) => rs.hotspotAt({ x, y })?.id ?? null;
  const t = rs.actors.get('taube8');
  t.stop();
  t.setPosition(110, 404);
  const left = [at(15, 400), at(66, 398)];
  t.setPosition(850, 404);
  const right = [at(945, 400), at(894, 398)];
  return { left, right };
});
check('so the exits stay clickable with a pigeon as close as it gets',
  edges.left.every((h) => h === 'toDoener') && edges.right.every((h) => h === 'toNeckar'), JSON.stringify(edges));
await click(556, 300, { button: 'right' }); // talk to Flaschenfloh
await settle();
await pick('Wer bist du');
await pick('Kennst du die Goa');
await pick('Mach');
check('talked to Flaschenfloh (he does not follow yet)', !(await flag('flohFollows')));

// --- the döner stand: no puzzle, it just smells good
await goTo('doener', 15, 400);
check('past the Epplehaus: the döner stand', (await room()) === 'doener');
check('stand, spit, döner man and the Picasso stairs are there', (await hotspotAt(480, 100)) === 'bude' && (await hotspotAt(376, 214)) === 'spiess' && (await hotspotAt(442, 230)) === 'doenermann' && (await hotspotAt(86, 260)) === 'toPicasso');
const spitFrames = new Set();
for (let i = 0; i < 6; i++) { spitFrames.add(await ev(() => window.__engine.roomScene.layerObj('spit').frame.texture.key)); await page.waitForTimeout(120); }
check('the spit turns', spitFrames.size >= 2, [...spitFrames].join(','));
await page.screenshot({ path: `${SHOT}/goa-02b-doener.png` });

// --- down into the Picasso
await goTo('picasso', 86, 260);
check('the stairs lead down into the Picasso', (await room()) === 'picasso');
check('Ali hotspot sits on Ali', (await hotspotAt(720, 280)) === 'ali');
check('Partykiller hotspot sits on him', (await hotspotAt(640, 330)) === 'cop');
check('DJ booth, toilet door and jukebox are there', (await hotspotAt(194, 250)) === 'dj' && (await hotspotAt(58, 200)) === 'wc' && (await hotspotAt(376, 240)) === 'jukebox');
check('Ali polishes a glass when idle (stance)', await ev(() => window.__engine.roomScene.actors.get('ali').sprite.anims.currentAnim?.key === 'ali-polish-front'));
await page.screenshot({ path: `${SHOT}/goa-02-pub.png` });

// --- the door is open: out to the döner stand and back
await goTo('doener', 311, 220, { button: 'right' });
check('the bar can be left any time', (await room()) === 'doener' && !(await flag('password')));
await goTo('picasso', 86, 260);
check('and back into the Picasso', (await room()) === 'picasso');

// --- up the two steps to the toilet: the player climbs, keeping their size
const scaleAt = (y) => 0.9 + 0.32 * Math.max(0, Math.min(1, (y - 300) / 145));
await click(58, 200, { button: 'right' }); // open the toilet door
await settle();
const up = await ev(() => { const a = window.__engine.roomScene.actors.get('player'); return { x: a.x, y: a.y, s: a.sprite.scale }; });
check('climbed the steps to the toilet door', Math.abs(up.x - 58) < 3 && Math.abs(up.y - 282) < 3, JSON.stringify(up));
check('no shrinking on the steps', Math.abs(up.s - scaleAt(330)) < 0.01, `(scale ${up.s.toFixed(3)})`);
await page.screenshot({ path: `${SHOT}/goa-02b-wc.png` });

// --- the slot machines blink; Hilde dances, and grabs when you pass too close
const slotFrames = new Set();
for (let i = 0; i < 8; i++) {
  slotFrames.add(await ev(() => window.__engine.roomScene.layerObj('slots').frame.texture.key));
  await page.waitForTimeout(120);
}
check('the slot machines are animated', slotFrames.size >= 3, [...slotFrames].join(','));
check('Hilde dances', await ev(() => window.__engine.roomScene.actors.get('hilde').sprite.anims.currentAnim?.key.startsWith('hilde-dance')));
await click(136, 445); // walk past her, right through her reach
const hildeSeen = new Set();
await settle(async () => hildeSeen.add(await ev(() => window.__engine.roomScene.actors.get('hilde').sprite.anims.currentAnim?.key)));
check('too close: Hilde grabs', hildeSeen.has('hilde-grab-front'), [...hildeSeen].join(','));

// --- Ali won't talk about the party while the Partykiller listens
await click(720, 280, { button: 'right' }); // talk to Ali
await settle();
await pick('Ich suche die Goa');
check('learned about the Partykiller', (await flag('knowsPartykiller')) === true);
let texts = await allChoices();
check('no password while he listens', !texts.some((t) => t.startsWith('Also. Die Party')), texts.join(' | '));

// --- the free choice of drinks
await pick('Was gibt');
await pick('Eine Red Cow');
await pick('Ein Flying Pony');
await pick('Eine Magic Woman');
await pick('Dann eine Magic Woman');
await settle();
check('paid the last two euros, got a Magic Woman', JSON.stringify(await inv()) === '["magicwoman"]', JSON.stringify(await inv()));

// --- giving it back full: "Zwinker, zwinker" — and a wink
await verb('give', 46); // "Gib"
await click(522, 505);
check('sentence line reads German', await ev(() => window.__engine.uiScene.sentenceText.text.startsWith('Gib Magic Woman an')));
await click(720, 280);
const aliSeen = new Set();
await settle(async () => aliSeen.add(await aliAnim()));
check('Ali winks very conspicuously', aliSeen.has('ali-wink-front'), [...aliSeen].join(','));
check('and keeps out of a full can', JSON.stringify(await inv()) === '["magicwoman"]');

// --- drink it (Benutze + can), return the empty can for 25 cents
await verb('use', 304); // "Benutze"
await click(522, 505);
await settle();
check('drank the can', JSON.stringify(await inv()) === '["dose"]', JSON.stringify(await inv()));
await verb('give', 46);
await click(522, 505);
await click(720, 280);
await settle();
check('deposit: a 25-cent coin', JSON.stringify(await inv()) === '["cent25"]', JSON.stringify(await inv()));

// --- the jukebox eats the coin, but the credit stays
await useItemOn(376, 240);
check('the coin is stuck, the credit stays', (await flag('jukeboxCredit')) === true && (await inv()).length === 0);
await pick('„Polonaise');
check('a wrong song plays (costs nothing)', (await flag('song')) === 'polonaise');
await verb('use', 304); // Benutze
await click(376, 240); // jukebox
await settle();
await pick('„Noch einen auf die Gemütlichkeit');
check('Ali\'s song is on', (await flag('song')) === 'gemuetlichkeit');

// --- outside the refrain, hands off the ouzo
await click(772, 330, { button: 'right' }); // pick up
await settle();
check('grabbing the ouzo outside the refrain gets caught', (await inv()).length === 0 && ((await flag('ouzoAt')) ?? 'coaster') === 'coaster');

// --- three refrains, three ouzos
for (let n = 1; n <= 3; n++) {
  const inRefrain = await waitFor(() => flag('refrain'), 30000, `refrain ${n}`);
  if (n === 1) {
    check('refrain: Ali sings with his eyes shut, the guest gropes for a glass', inRefrain && (await aliAnim())?.startsWith('ali-sing') && (await copAnim()) === 'cop-reach-back', `${await aliAnim()} / ${await copAnim()}`);
    await page.screenshot({ path: `${SHOT}/goa-03-refrain.png` });
  }
  await click(772, 330, { button: 'right' }); // take the ouzo
  await settle();
  await useItemOn(684, 330); // onto the counter in front of him
  check(`ouzo ${n} served during the refrain`, (await flag('ouzoAt')) === 'cop' || ((await flag('ouzoCount')) ?? 0) >= n);
  const drunk = await waitFor(async () => ((await flag('ouzoCount')) ?? 0) >= n, 16000, `ouzo ${n}`);
  check(`he downs ouzo ${n} on "Trink!"`, drunk, `(count ${await flag('ouzoCount')})`);
  if (n < 3) {
    await waitFor(async () => !(await flag('refrain')), 16000, `end of refrain ${n}`);
    await settle();
    check(`Ali refills out of habit (${n})`, (await waitFor(async () => !(await flag('ouzoEmpty')), 6000, 'refill')) && (await flag('ouzoAt')) === 'coaster');
  }
}
const seen = new Set();
await settle(async () => {
  const k = await copAnim();
  if (k) seen.add(k);
});
await waitFor(() => flag('copAsleep'), 20000, 'sleep');
await settle(async () => {
  const k = await copAnim();
  if (k) seen.add(k);
});
check('"Und jetzt tanzt!": he directs traffic', seen.has('cop-traffic-front'), [...seen].join(','));
check('then the disco finger', seen.has('cop-disco-front'));
check('and falls asleep on his stool', (await flag('copAsleep')) === true && (await copAnim())?.startsWith('cop-sleep'), String(await copAnim()));
await page.screenshot({ path: `${SHOT}/goa-04-asleep.png` });

// --- now Ali talks
await click(720, 280, { button: 'right' });
await settle();
await pick('Also. Die Party im Wald');
check('password: Chakabunga', (await flag('password')) === 'Chakabunga');
await pick('Tschüss');

// --- saves are namespaced per game
await page.keyboard.press('F5');
await page.waitForTimeout(300);
check('quick save lands in the game\'s own slot', await ev(() => !!localStorage.getItem('pnc-save-goa-0') && !localStorage.getItem('pnc-save-0')));

// --- the Zocker-Hocker in front of the slot machines: sit down, it collapses
check('the Zocker-Hocker stands in front of the slot machines', (await hotspotAt(522, 372)) === 'rickety');
await click(522, 372); // default verb: sit on it
await settle();
check('it collapsed under me', (await flag('stoolBroken')) === true && (await hotspotAt(522, 372)) !== 'rickety');
await page.screenshot({ path: `${SHOT}/goa-04b-stool.png` });
await click(541, 400); // the worm-eaten leg among the debris (default verb: take)
await settle();
check('took the worm-eaten chair leg', JSON.stringify(await inv()) === '["stuhlbein"]' && (await flag('legTaken')) === true, JSON.stringify(await inv()));

// --- leave: up the stairs, out onto the Neckarbrücke
await goTo('doener', 311, 220, { button: 'right' }); // open the door
await goTo('epplehaus', 945, 400);
await goTo('neckar', 945, 380);
check('past the Epplehaus to the Neckarbrücke', (await room()) === 'neckar');
await page.screenshot({ path: `${SHOT}/goa-05-neckar.png` });

// --- a punt full of Burschenschaftler comes down the river, again and again
const punt = () => ev(() => { const a = window.__engine.roomScene.actors.get('kahn'); return { x: a.x, y: a.y, h: a.sprite.displayHeight, s: a.sprite.scale }; });
await click(680, 430); // to the balustrade
await settle();
const seenAt = [];
const nearby = await waitFor(async () => {
  const p = await punt();
  seenAt.push(Math.round(p.x));
  return p.x > 240 && p.x < 330 && p.y > 322; // its turn, clear of the jetty and the tower's door
}, 40000, 'a punt within reach');
check('a punt comes down the river', nearby, seenAt.slice(-4).join(','));
const swanAt = await ev(() => { const l = window.__engine.roomScene.layerObj('schwan'); return { x: l.x, y: l.y }; });
check('the swan has made way for the punt (over at the left bank)', swanAt.x < 40 && swanAt.y < 312, JSON.stringify(swanAt));
await page.screenshot({ path: `${SHOT}/goa-05b-swan.png` });
const p1 = await punt();
check('it shrinks into the distance (perspective)', p1.s > 0.5, `(scale ${p1.s.toFixed(2)})`);
check('its hotspot follows it', (await hotspotAt(p1.x, p1.y - p1.h * 0.4)) === 'kahn');

// --- throw the chair leg in: the woodworms eat the punt, a cap floats ashore
await useItemOn(p1.x, p1.y - p1.h * 0.4);
check('the punt sank', (await flag('puntSunk')) === true && (await inv()).length === 0);
check('only a cap washed up at the jetty by the Hölderlinturm', (await flag('capAshore')) === true && (await hotspotAt(506, 332)) === 'muetze');
await page.screenshot({ path: `${SHOT}/goa-06-sunk.png` });
await waitFor(async () => (await punt()).x < 0, 4000, 'punt gone');
check('no more punts after that', (await punt()).x < 0);
await click(506, 332); // pick up the cap (default verb): along the Neckarfront, down to the jetty
await settle();
const far = await ev(() => { const a = window.__engine.roomScene.actors.get('player'); return { x: a.x, y: a.y, s: a.sprite.scale }; });
check('walked along the Neckarfront to the jetty at the Hölderlinturm, smaller with the distance', far.x < 560 && far.y < 330 && far.s < 0.7, JSON.stringify(far));
await page.screenshot({ path: `${SHOT}/goa-06b-turm.png` });
check('took the cap', JSON.stringify(await inv()) === '["muetze"]', JSON.stringify(await inv()));

// --- on towards the forest? Closed for tree felling, password or not —
// the way to the Goa is Otto R.'s wormhole pair, thrown over the barrier
// (verify-hoelderlin plays it).
await goTo('waldrand', 945, 432);
check('the bridge leads on to the edge of the forest', (await room()) === 'waldrand');
check('the barrier, the sign and the felled trunks are there', (await hotspotAt(420, 330)) === 'absperrung' && (await hotspotAt(580, 270)) === 'schild' && (await hotspotAt(200, 320)) === 'baumstaemme');
check('only the bass, far away', (await ev(() => window.__audio.currentMusic ?? window.__audio.pendingMusic)) === 'wald-wummern', String(await ev(() => window.__audio.currentMusic)));
const glowA = [];
for (let i = 0; i < 6; i++) { glowA.push(await ev(() => window.__engine.roomScene.layerObj('goa').alpha)); await page.waitForTimeout(110); }
check('the Goa\'s lights throb behind the trees', Math.max(...glowA) - Math.min(...glowA) > 0.15, glowA.map((a) => a.toFixed(2)).join(','));
await page.screenshot({ path: `${SHOT}/goa-03a-waldrand.png` });

// --- a red herring: the pogo stick (from the Picasso) bends on the barrier
await ev(() => window.__engine.makeContext().addItem('pogostick', { silent: true }));
await verb('use', 318); // "Benutze" first, then the item: it must stay in hand for a target
await click(522 + (await inv()).indexOf('pogostick') * 112, 505);
await page.waitForTimeout(200);
check('"Benutze" + Pogo-Stick takes it in hand instead of using it up on the spot', (await ev(() => window.__engine.pendingItem)) === 'pogostick' && !(await ev(() => window.__engine.busy)));
await click(420, 330);
await waitFor(() => ev(() => window.__engine.roomScene.layerObj('pogo').alpha > 0.9), 15000, 'the pogo stick');
await page.waitForTimeout(250);
check('the pogo stick is visible under the player while hopping', await ev(() => window.__engine.roomScene.layerObj('pogo').alpha > 0.9));
await page.screenshot({ path: `${SHOT}/goa-03b-pogo.png` });
await waitFor(async () => !(await inv()).includes('pogostick'), 20000, 'pogo');
await settle();
// The balloon: skip the scene with Escape while floating — the player must end on the ground.
await ev(() => window.__engine.makeContext().addItem('ballon', { silent: true }));
await click(522 + (await inv()).indexOf('ballon') * 112, 505);
await page.waitForTimeout(200);
await click(420, 330);
await waitFor(() => ev(() => window.__engine.roomScene.layerObj('ballon').alpha > 0.9), 15000, 'the balloon');
await page.waitForTimeout(1500);
check('the balloon is visible while floating', await ev(() => window.__engine.roomScene.layerObj('ballon').alpha > 0.9));
for (let i = 0; i < 40 && (await ev(() => window.__engine.busy)); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
const afterBalloon = await ev(() => { const a = window.__engine.roomScene.actors.get('player'); return { y: a.y, sy: a.sprite.y, layer: window.__engine.roomScene.layerObj('ballon').alpha }; });
check('skipped mid-float: back on the ground, balloon gone', Math.abs(afterBalloon.sy - afterBalloon.y) < 1 && afterBalloon.y > 370 && afterBalloon.layer === 0 && !(await inv()).includes('ballon'), JSON.stringify(afterBalloon));
await settle();
check('the pogo stick loses against the barrier', !(await inv()).includes('pogostick') && (await room()) === 'waldrand');
check('the removed red herrings are gone from the game', await ev(() => !window.__engine.items.drahtschere && !window.__engine.items.stange && !window.__engine.items.klappspaten));
await click(420, 330, { button: 'right' });
await settle();
check('even with the password, the forest stays closed', (await flag('password')) === 'Chakabunga' && !(await flag('chapterDone')) && (await flag('once:forestClosed')) === true);
await page.screenshot({ path: `${SHOT}/goa-07-closed.png` });

// --- the picker switches to the demo (reload with ?game=demo): [SPIEL] ENGLISH DEMO
await page.goto(withGame('goa'));
// The title takes about 3 s to come up, longer on a busy machine: a single
// click after a fixed wait can land before it. Click DEMO until the reload
// starts (a click before the title is up, or on the demo's own title, does nothing).
for (let i = 0; i < 60 && !page.url().includes('game=demo'); i++) { await click(636, 62); await page.waitForTimeout(500); }
await page.waitForURL(/game=demo/);
await page.waitForTimeout(3000);
check('picking DEMO loads the demo', await ev(() => window.__engine.launcher.current === 'demo' && window.__engine.startRoom === 'lab'));
check('the demo keeps its English UI', await ev(() => window.__engine.strings.verbs.lookat === 'Look at'));
check('the demo starts empty-handed', await ev(() => window.__engine.state.inventory.length === 0));

console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 8).join('\n') : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
