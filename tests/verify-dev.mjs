import { chromium } from 'playwright';
import { evaluateSafe, makeSettle, skipLine } from './helpers.mjs';

// Developer mode (?dev in the URL): the scene picker — a DEV button (or F4)
// opens a list of scenes, a click jumps there; ?dev=<id> starts the game in
// one. Players (no ?dev) get none of it. Checked on the adventure, whose
// content defines its scenes (rooms in particular story states), and on the
// demo, which defines none and gets one row per room.
const BASE = process.env.BASE_URL ?? 'http://localhost:5173/?game=demo';
const SHOT = process.env.SHOT_DIR ?? '.';
const urlFor = (game, dev) => {
  const u = new URL(BASE);
  u.searchParams.set('game', game);
  if (dev === undefined) u.searchParams.delete('dev');
  else u.searchParams.set('dev', dev);
  return u.toString();
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const check = (label, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };

/** Open the game at `url`, click through the title and wait for the first
 *  room. `prep`, if given, runs in the page before the start click (the room
 *  is booted by that click: a `?dev=` scene can still be added then). */
const start = async (url, prep) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForTimeout(3000);
  if (prep) await page.evaluate(prep);
  const box = await page.locator('canvas').boundingBox();
  const click = (x, y, opts = {}) => page.mouse.click(box.x + (x / 960) * box.width, box.y + (y / 600) * box.height, opts);
  await click(480, 300); // start
  await page.waitForTimeout(1500);
  const ev = (fn, arg) => evaluateSafe(page, fn, arg);
  const settle = makeSettle(page, { stopAtChoices: true });
  await settle();
  return {
    page, click, ev, settle,
    room: () => ev(() => window.__engine.state.currentRoom),
    flag: (k) => ev((k) => window.__engine.state.getFlag(k), k),
    panelOpen: () => ev(() => !!window.__engine.uiScene.devPanel?.visible),
    /** Centre of the picker row of a scene. */
    row: (id) => ev((id) => {
      const r = window.__engine.uiScene.devRows.find((r) => r.scene.id === id);
      if (!r) return null;
      const b = r.text.getBounds();
      return { x: b.centerX, y: b.centerY, label: r.text.text };
    }, id),
    button: () => ev(() => { const b = window.__engine.uiScene.devButton?.getBounds(); return b ? { x: b.centerX, y: b.centerY } : null; }),
  };
};

// --- players: no ?dev, no picker --------------------------------------------
{
  const g = await start(urlFor('goa'));
  check('without ?dev: no developer mode, no DEV button, no panel',
    (await g.ev(() => window.__engine.devMode)) === false && (await g.button()) === null && (await g.ev(() => window.__engine.uiScene.devPanel)) === null);
  await g.page.keyboard.press('F4');
  await g.page.waitForTimeout(150);
  check('F4 does nothing for players', (await g.ev(() => window.__engine.menuOpen)) === false);
  const refused = await g.ev(() => window.__engine.devJump(window.__engine.devScenes.find((s) => s.id === 'goa')));
  check('and a jump is refused', refused === false && (await g.room()) === 'kueche');
  await g.page.close();
}

// --- the adventure with ?dev -------------------------------------------------
{
  const g = await start(urlFor('goa', ''));
  const scenes = await g.ev(() => window.__engine.devScenes.map((s) => ({ id: s.id, room: s.room, label: s.label })));
  check('?dev: developer mode, a DEV button, one row per scene the game defines',
    (await g.ev(() => window.__engine.devMode)) === true && !!(await g.button()) && scenes.length >= 15 &&
    (await g.ev(() => window.__engine.uiScene.devRows.length)) === scenes.length, `(${scenes.length} scenes)`);
  check('scene ids are unique and every scene names a room of the game',
    new Set(scenes.map((s) => s.id)).size === scenes.length &&
    (await g.ev(() => window.__engine.devScenes.every((s) => !!window.__engine.rooms[s.room] && (!s.entry || !!window.__engine.rooms[s.room].entries[s.entry])))));

  // The button opens the panel; it blocks the room like the options menu.
  const btn = await g.button();
  await g.click(btn.x, btn.y);
  await g.page.waitForTimeout(200);
  check('the DEV button opens the scene list', (await g.panelOpen()) && (await g.ev(() => window.__engine.menuOpen)) === true);
  const rows = await g.ev(() => window.__engine.uiScene.devRows.map((r) => { const b = r.text.getBounds(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }));
  check('every row is on screen', rows.every((r) => r.l >= 0 && r.r <= 960 && r.t >= 0 && r.b <= 600), JSON.stringify(rows.find((r) => r.r > 960 || r.b > 600) ?? ''));
  check('rows do not run into each other', rows.every((a, i) => rows.every((b, j) => i === j || a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t)));
  await g.page.screenshot({ path: `${SHOT}/dev-01-picker.png` });
  const before = await g.ev(() => { const a = window.__engine.roomScene.actors.get('player'); return { x: a.x, y: a.y }; });
  await g.click(480, 300); // on the panel, not on a row
  await g.page.waitForTimeout(400);
  const after = await g.ev(() => { const a = window.__engine.roomScene.actors.get('player'); return { x: a.x, y: a.y }; });
  check('a click on the panel does not reach the room', (await g.panelOpen()) && Math.hypot(after.x - before.x, after.y - before.y) < 1);
  await g.page.keyboard.press('Escape');
  await g.page.waitForTimeout(150);
  check('Esc closes it', !(await g.panelOpen()) && (await g.ev(() => window.__engine.menuOpen)) === false);
  await g.page.keyboard.press('F4');
  await g.page.waitForTimeout(150);
  check('F4 opens it too', await g.panelOpen());

  // A click on a row: there, in the state the scene names.
  const goaRow = await g.row('goa');
  await g.click(goaRow.x, goaRow.y);
  await g.page.waitForTimeout(300);
  for (let i = 0; i < 50 && (await g.room()) !== 'goa'; i++) await g.page.waitForTimeout(200);
  await g.settle();
  check('a click on "Goa · Tanzfläche": on the dance floor, let in, the list closed',
    (await g.room()) === 'goa' && (await g.flag('goaEntered')) === true && (await g.flag('password')) === 'Chakabunga' && !(await g.panelOpen()) && (await g.ev(() => window.__engine.menuOpen)) === false);
  const onFloor = await g.ev(() => { const a = window.__engine.roomScene.actors.get('player'); return { x: a.x, y: a.y }; });
  check('at the entry the scene names (the gate side)', Math.abs(onFloor.x - 222) < 30, JSON.stringify(onFloor));
  await g.page.screenshot({ path: `${SHOT}/dev-02-goa.png` });

  // The options gear and the picker share the screen politely.
  await g.page.keyboard.press('F4');
  await g.page.waitForTimeout(150);
  await g.ev(() => window.__engine.uiScene.toggleOptions());
  await g.page.waitForTimeout(150);
  check('opening the options closes the scene list (one panel at a time)',
    !(await g.panelOpen()) && (await g.ev(() => window.__engine.menuOpen)) === true);
  await g.page.keyboard.press('Escape');
  await g.page.waitForTimeout(150);
  check('and Esc leaves no panel behind', (await g.ev(() => window.__engine.menuOpen)) === false);

  // While a scene runs, a jump is refused — like loading a save.
  await g.ev(() => { void window.__engine.runScript('x'.repeat(60), ''); });
  await g.page.waitForTimeout(250);
  const midScene = await g.ev(() => window.__engine.devJump(window.__engine.devScenes.find((s) => s.id === 'neckar')));
  check('a jump is refused while a scene runs', midScene === false && (await g.room()) === 'goa');
  await skipLine(g.page);
  await g.settle();

  // Every scene of the list can be jumped to, and shows what it names —
  // whatever was jumped to before.
  for (const s of scenes) {
    const jumped = await g.ev((id) => window.__engine.devJump(window.__engine.devScenes.find((x) => x.id === id)), s.id);
    await g.settle();
    const applied = await g.ev((id) => {
      const sc = window.__engine.devScenes.find((x) => x.id === id);
      // (Flags a scene's own intro consumes are not compared.)
      const skip = ['portalLanding', 'once:goaIntro', 'once:neckarIntro', 'busGone', 'bouncerMetFloor', 'once:kuecheIntro', 'kuecheWach'];
      return Object.entries(sc.flags ?? {}).filter(([k]) => !skip.includes(k)).every(([k, v]) => window.__engine.state.getFlag(k) === v);
    }, s.id);
    check(`jump: ${s.label}`, jumped === true && (await g.room()) === s.room && applied, `(room ${await g.room()})`);
    await g.page.screenshot({ path: `${SHOT}/dev-scene-${s.id}.png` });
    if (s.id === 'epplehaus') {
      check('after the Goa (password, wormhole used) the plain Epplehaus has Flaschenfloh again',
        (await g.ev(() => window.__engine.roomScene.hotspotAt({ x: 556, y: 300 })?.id ?? null)) === 'floh');
    }
    if (s.id === 'turm-1987') check('the tower in 1987: its pixel layer', (await g.flag('turmEra')) === 1);
    if (s.id === 'waldrand-portal') check('the forest\'s edge with the portal standing', (await g.ev(() => window.__engine.roomScene.hotspotAt({ x: 724, y: 326 })?.id ?? null)) === 'portal');
  }
  // The last one (the landing without the password) ends in the Goazwerg's question.
  check('the landing scene plays up to the Goazwerg\'s question', (await g.ev(() => window.__engine.choicesShowing)) === true);
  const dialogJump = await g.ev(() => window.__engine.devJump(window.__engine.devScenes.find((s) => s.id === 'neckar')));
  check('a jump is refused in the middle of a dialog', dialogJump === false && (await g.room()) === 'goa');
  await g.page.close();
}

// --- ?dev=<id>: the game starts in that scene ----------------------------------
{
  const g = await start(urlFor('goa', 'turm-1987'));
  check('?dev=turm-1987 starts in the tower, in 1987', (await g.room()) === 'hoelderlinturm' && (await g.flag('turmEra')) === 1);
  check('with the picker at hand', !!(await g.button()));
  await g.page.screenshot({ path: `${SHOT}/dev-03-deeplink.png` });
  await g.page.close();
}
{
  const g = await start(urlFor('goa', 'nirgendwo'));
  check('an unknown scene id just starts the game as usual', (await g.room()) === 'kueche' && (await g.ev(() => window.__engine.devMode)) === true);
  await g.page.close();
}

// --- a game without scenes of its own: one row per room -------------------------
{
  const g = await start(urlFor('demo', ''));
  const rooms = await g.ev(() => Object.keys(window.__engine.rooms));
  const scenes = await g.ev(() => window.__engine.devScenes.map((s) => ({ id: s.id, room: s.room })));
  check('the demo defines no scenes: the list has every room once',
    scenes.length === rooms.length && rooms.every((r) => scenes.some((s) => s.id === r && s.room === r)), `(${scenes.length} rooms)`);
  const btn = await g.button();
  await g.click(btn.x, btn.y);
  await g.page.waitForTimeout(200);
  const row = await g.row('gallery');
  await g.click(row.x, row.y);
  for (let i = 0; i < 50 && (await g.room()) !== 'gallery'; i++) await g.page.waitForTimeout(200);
  await makeSettle(g.page)();
  check('a click on a room\'s row jumps there', (await g.room()) === 'gallery' && !(await g.panelOpen()));
  await g.page.screenshot({ path: `${SHOT}/dev-04-demo.png` });
  await g.page.close();
}

// --- engine: a scene with a party (E1), the portrait click (E2), portraits
// that fit their box (E3) — on the demo, whose party is Norb and Pia ------------

/** The portrait strip as drawn: its frames' ids in order, the active one's
 *  (highlighted) frame, and each picture's texture and displayed size. */
const strip = (g) => g.ev(() => {
  const ui = window.__engine.uiScene;
  return {
    visible: ui.partyBar.visible,
    ids: ui.portraitFrames.map((p) => p.id),
    lit: ui.portraitFrames.filter((p) => p.frame.lineWidth === 3).map((p) => p.id),
    icons: ui.partyBar.list.filter((o) => o.type === 'Image').map((o) => ({ key: o.texture.key, w: o.displayWidth, h: o.displayHeight })),
  };
});
/** Party, rooms, stored spots and inventories, and where the members in the
 *  room stand. */
const partyState = (g) => g.ev(() => {
  const e = window.__engine, s = e.state;
  const actors = {};
  for (const id of s.party) {
    const a = e.roomScene.actors.get(id);
    actors[id] = a ? { x: a.x, y: a.y, facing: a.facing } : null;
  }
  return { scene: e.roomScene.roomDef.id, room: s.currentRoom, active: s.activeChar, party: [...s.party], chars: JSON.parse(JSON.stringify(s.chars)), actors };
});
const near = (p, x, y) => !!p && Math.abs(p.x - x) <= 2 && Math.abs(p.y - y) <= 2;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Every portrait inside its 46 px box (E3 scales it to 38 px by both sides). */
const fits = (st) => st.icons.length > 0 && st.icons.every((i) => i.w <= 46 && i.h <= 46 && Math.max(i.w, i.h) > 37);
/** Centre of portrait i (12 + i·52, 10; 46 px). */
const portrait = (i) => ({ x: 12 + i * 52 + 23, y: 10 + 23 });

{
  const g = await start(urlFor('demo', ''));
  const jump = (sc) => g.ev((sc) => window.__engine.devJump(sc), sc);
  const FLAGS = { introDone: true, 'once:mountain-intro': true };

  // Both in the lab; the active member is the second; an entry gives a
  // member its point and facing; the scene's own entry and items are ignored.
  const sc1 = {
    id: 'test-party-lab', label: 'test', room: 'lab', entry: 'fromHallway', items: ['battery'], flags: FLAGS,
    party: { active: 'pia', members: [
      { id: 'norb', room: 'lab', entry: 'fromHallway', items: ['canteen'] },
      { id: 'pia', room: 'lab', pos: { x: 300, y: 400 }, facing: 'left', items: ['medal', 'canteen'] },
    ] },
  };
  const ok1 = await jump(sc1);
  await g.settle();
  let p = await partyState(g);
  let st = await strip(g);
  check('E1 party jump: refused nothing, the active member\'s room entered', ok1 === true && p.scene === 'lab' && p.room === 'lab', JSON.stringify({ ok1, scene: p.scene }));
  check('E1: the party exactly as named, in order, the second one active',
    same(p.party, ['norb', 'pia']) && p.active === 'pia' && same(Object.keys(p.chars).sort(), ['norb', 'pia']), JSON.stringify(p.party));
  check('E1: each member\'s stored room, spot, facing and whole inventory (Norb at the lab\'s entry)',
    same(p.chars.norb, { room: 'lab', pos: { x: 866, y: 345 }, facing: 'down', inventory: ['canteen'] }) &&
    same(p.chars.pia, { room: 'lab', pos: { x: 300, y: 400 }, facing: 'left', inventory: ['medal', 'canteen'] }), JSON.stringify(p.chars));
  check('E1: the active member at its spot, the other parked at hers (±2 px, facings)',
    near(p.actors.pia, 300, 400) && p.actors.pia.facing === 'left' && near(p.actors.norb, 866, 345) && p.actors.norb.facing === 'down', JSON.stringify(p.actors));
  check('E1: the scene\'s own entry and items are ignored with a party',
    !(await g.ev(() => window.__engine.state.party.some((id) => window.__engine.state.hasItem('battery', id)))));
  check('E1: the strip redrawn — two portraits in party order, the active one lit',
    st.visible && same(st.ids, ['norb', 'pia']) && same(st.lit, ['pia']) && same(st.icons.map((i) => i.key), ['guy-front-idle-0', 'pal-front-idle-0']), JSON.stringify(st));
  check('E3: every portrait fits its box (the demo\'s tall figures as before)', fits(st), JSON.stringify(st.icons));
  await g.page.screenshot({ path: `${SHOT}/dev-05-party.png` });

  // Two rooms: a pos wins over the entry, which still gives the facing (the
  // mountain's faces right, not the default); a pos and no facing: 'down'.
  // The other member is stored, not in the room.
  const sc2 = {
    id: 'test-party-two', label: 'test', room: 'lab', flags: FLAGS,
    party: { active: 'pia', members: [
      { id: 'norb', room: 'mountain', entry: 'fromDoor', pos: { x: 200, y: 812 }, items: ['canteen', 'battery'] },
      { id: 'pia', room: 'lab', pos: { x: 360, y: 410 } },
    ] },
  };
  const ok2 = await jump(sc2);
  await g.settle();
  p = await partyState(g);
  check('E1 two rooms: in the lab, Norb stored on the mountain at his pos, facing the way its entry does',
    ok2 === true && p.scene === 'lab' && p.active === 'pia' && same(p.party, ['norb', 'pia']) && p.actors.norb === null &&
    same(p.chars.norb, { room: 'mountain', pos: { x: 200, y: 812 }, facing: 'right', inventory: ['canteen', 'battery'] }) &&
    same(p.chars.pia, { room: 'lab', pos: { x: 360, y: 410 }, facing: 'down', inventory: [] }) && near(p.actors.pia, 360, 410), JSON.stringify(p));
  await g.page.keyboard.press('1');
  await g.settle();
  await g.page.waitForTimeout(300);
  p = await partyState(g);
  check('E1: a switch to him loads the mountain with him at his spot; she stays stored at hers',
    p.scene === 'mountain' && p.active === 'norb' && near(p.actors.norb, 200, 812) && p.actors.norb.facing === 'right' &&
    p.chars.pia.room === 'lab' && near(p.chars.pia.pos, 360, 410), JSON.stringify(p));
  await g.page.keyboard.press('2');
  await g.settle();
  await g.page.waitForTimeout(300);

  // A jump without a party: as before — flags, items to the active member,
  // the scene's room; the party and the others stay as they are.
  const plain = await g.ev(() => window.__engine.devJump(window.__engine.devScenes.find((s) => s.id === 'gallery')));
  await g.settle();
  p = await partyState(g);
  check('a jump without a party keeps the party: Pia into the gallery, Norb still on the mountain',
    plain === true && p.scene === 'gallery' && p.active === 'pia' && same(p.party, ['norb', 'pia']) &&
    p.chars.pia.room === 'gallery' && p.chars.norb.room === 'mountain' && near(p.chars.norb.pos, 200, 812), JSON.stringify(p));

  // A party the game cannot have: an error in the console, the jump refused,
  // nothing changed.
  const nErr = errors.length;
  const badScenes = [
    { id: 'test-bad-room', label: 'bad', room: 'lab', party: { members: [{ id: 'norb', room: 'nowhere' }] } },
    { id: 'test-bad-entry', label: 'bad', room: 'lab', party: { members: [{ id: 'norb', room: 'lab', entry: 'nope' }] } },
    { id: 'test-bad-active', label: 'bad', room: 'lab', party: { active: 'tent', members: [{ id: 'norb', room: 'lab' }] } },
    { id: 'test-bad-scene-room', label: 'bad', room: 'gallery', party: { members: [{ id: 'norb', room: 'lab' }] } },
    { id: 'test-bad-actor', label: 'bad', room: 'lab', party: { members: [{ id: 'nobody', room: 'lab' }] } },
    { id: 'test-bad-twice', label: 'bad', room: 'lab', party: { members: [{ id: 'norb', room: 'lab' }, { id: 'norb', room: 'lab' }] } },
    { id: 'test-bad-empty', label: 'bad', room: 'lab', party: { members: [] } },
    { id: 'test-bad-item', label: 'bad', room: 'lab', party: { members: [{ id: 'norb', room: 'lab', items: ['canteen', 'lampp'] }] } },
    { id: 'test-bad-pos', label: 'bad', room: 'lab', party: { members: [{ id: 'norb', room: 'lab', pos: { x: NaN, y: 400 } }] } },
  ];
  const before = await partyState(g);
  const refusedAll = [];
  for (const sc of badScenes) refusedAll.push(await jump(sc));
  await g.page.waitForTimeout(300);
  const badErrors = errors.slice(nErr);
  p = await partyState(g);
  check('E1: a party with an unknown room, entry, active member, actor or item, a member twice, no members, a pos that is no point, or another room than the scene\'s is refused, loudly',
    refusedAll.every((r) => r === false) && badErrors.length === badScenes.length &&
    badScenes.every((sc) => badErrors.some((m) => m.includes(`"${sc.id}"`))) && badErrors.some((m) => m.includes('no item "lampp"')) &&
    p.scene === 'gallery' && same(p.party, ['norb', 'pia']) && p.active === 'pia' && same(p, before), JSON.stringify({ refusedAll, badErrors, p, before }));
  errors.splice(nErr); // expected

  // E2: the active character's own portrait runs the game's hook, like an
  // item look (input locked); another member's portrait still switches.
  await g.ev(() => {
    window.__pc = [];
    window.__engine.portraitClick = async (ctx, id) => {
      window.__pc.push({ id, busy: window.__engine.busy });
      await ctx.wait(100);
    };
  });
  const acts0 = await g.ev(() => window.__engine.playerActs);
  await g.click(portrait(1).x, portrait(1).y); // Pia, active
  await g.settle();
  let pc = await g.ev(() => window.__pc);
  check('E2: a click on the active portrait runs the hook once, with her id, input locked',
    same(pc, [{ id: 'pia', busy: true }]) && (await g.ev(() => window.__engine.playerActs)) === acts0 + 1 &&
    (await g.ev(() => window.__engine.state.activeChar)) === 'pia', JSON.stringify(pc));
  await g.ev(() => { void window.__engine.runScript('x'.repeat(60), ''); });
  await g.page.waitForTimeout(400);
  await g.click(portrait(1).x, portrait(1).y); // while a scene runs: skips the line
  await g.settle();
  check('E2: not while a scene runs', (await g.ev(() => window.__pc.length)) === 1);
  await g.page.waitForTimeout(400);
  await g.click(portrait(0).x, portrait(0).y); // Norb: a switch, no hook
  await g.settle();
  await g.page.waitForTimeout(300);
  p = await partyState(g);
  check('E2: a click on the other portrait still switches (no hook)', p.active === 'norb' && p.scene === 'mountain' && (await g.ev(() => window.__pc.length)) === 1, JSON.stringify(p.active));
  await g.ev(() => { window.__engine.portraitClick = null; });
  await g.page.waitForTimeout(400);
  await g.click(portrait(0).x, portrait(0).y); // Norb, active, no hook
  await g.page.waitForTimeout(300);
  check('E2: without a hook a click on the active portrait does nothing',
    (await g.ev(() => window.__engine.busy)) === false && (await partyState(g)).active === 'norb');
  check('E3: the strip after the switches still fits', fits(await strip(g)));

  // E4: a getter in a game's strings stays a getter (read on every use);
  // plain values come out as before. On an engine of its own, so the
  // running game is untouched.
  const e4 = await g.ev(async () => {
    const { Engine } = await import('/src/engine/Engine.ts');
    const { DEFAULT_STRINGS } = await import('/src/engine/strings.ts');
    let who = 'Kit';
    const hook = async () => {};
    const content = {
      id: 'e4-test', rooms: {}, items: {}, actors: {}, dialogs: {}, playerId: 'p', startRoom: 'r', startEntry: 's',
      onPortraitClick: hook,
      strings: {
        get cantReach() { return `${who} can't go there.`; },
        noEffect: 'plain',
        defaultResponses: { ...DEFAULT_STRINGS.defaultResponses, get lookat() { return `${who} looks.`; } },
      },
    };
    const eng = new Engine();
    eng.registerContent(content);
    const r = { a: eng.strings.cantReach, look: eng.strings.defaultResponses.lookat };
    who = 'Peanut';
    r.b = eng.strings.cantReach;
    r.look2 = eng.strings.defaultResponses.lookat;
    r.getter = typeof Object.getOwnPropertyDescriptor(eng.strings, 'cantReach').get === 'function';
    r.plain = eng.strings.noEffect;
    r.plainData = Object.getOwnPropertyDescriptor(eng.strings, 'noEffect').writable === true;
    r.defaults = Object.keys(DEFAULT_STRINGS).filter((k) => !(k in content.strings)).every((k) => eng.strings[k] === DEFAULT_STRINGS[k]);
    // E2: registerContent stores the game's onPortraitClick, and drops it for
    // a game without one.
    r.hookStored = eng.portraitClick === hook;
    const { onPortraitClick: _, ...noHook } = content;
    eng.registerContent(noHook);
    r.hookDropped = eng.portraitClick === null;
    // E1: a member in a room without entries needs a pos (refused, loudly).
    eng.registerContent({ ...noHook, rooms: { r: { id: 'r', entries: {} } }, actors: { p: {} } });
    const err = console.error;
    const logged = [];
    console.error = (m) => logged.push(m);
    try {
      r.noEntries = eng.devSceneOk({ id: 'test-no-entries', label: 't', room: 'r', party: { members: [{ id: 'p', room: 'r' }] } });
      r.noEntriesPos = eng.devSceneOk({ id: 'test-no-entries-pos', label: 't', room: 'r', party: { members: [{ id: 'p', room: 'r', pos: { x: 10, y: 10 } }] } });
    } finally {
      console.error = err;
    }
    r.noEntriesLogged = logged.length === 1 && logged[0].includes('"test-no-entries"') && logged[0].includes('no entries');
    return r;
  });
  check('E4: a getter in a game\'s strings is read on every use (top level and nested)',
    e4.a === "Kit can't go there." && e4.b === "Peanut can't go there." && e4.getter && e4.look === 'Kit looks.' && e4.look2 === 'Peanut looks.', JSON.stringify(e4));
  check('E4: plain values and the defaults as before', e4.plain === 'plain' && e4.plainData && e4.defaults, JSON.stringify(e4));
  check('E2: registerContent stores the game\'s onPortraitClick as engine.portraitClick (null without one)', e4.hookStored && e4.hookDropped, JSON.stringify(e4));
  check('E1: a member in a room without entries needs a pos (else refused, loudly)', e4.noEntries === false && e4.noEntriesPos === true && e4.noEntriesLogged, JSON.stringify(e4));
  await g.page.close();
}

// --- E4 on the games: their strings come out exactly as a spread gave them ----------
for (const [game, file, name] of [['goa', '/src/goa/strings.ts', 'DE_STRINGS'], ['english', '/src/english/strings.ts', 'EN_STRINGS']]) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(urlFor(game));
  await page.waitForFunction(() => Object.keys(window.__engine?.rooms ?? {}).length > 0); // the game registered
  const r = await page.evaluate(async ({ file, name }) => {
    const { DEFAULT_STRINGS } = await import('/src/engine/strings.ts');
    const own = (await import(file))[name];
    const old = { ...DEFAULT_STRINGS, ...own };
    const s = window.__engine.strings;
    const show = (v) => (typeof v === 'function' ? v.toString() : JSON.stringify(v));
    return { diff: [...new Set([...Object.keys(old), ...Object.keys(s)])].filter((k) => show(s[k]) !== show(old[k])), tagline: s.tagline };
  }, { file, name });
  check(`E4: the ${game} game's strings are the same as before (no field differs)`, r.diff.length === 0, JSON.stringify(r.diff));
  if (game === 'english') {
    check('English: its title tagline as before', r.tagline === 'Just Add Water! – an adventure in English · Deutsche Hilfe: DE-Knopf oder Taste G', r.tagline);
  }
  await page.close();
}

// --- the English game: every scene has a solo party (E1, boot and jump) -------------
{
  // ?dev=<id> boot: Kit alone, at the scene's entry, with its inventory.
  const g = await start(urlFor('english', 'bedroom-peanut'));
  let p = await partyState(g);
  const sc = await g.ev(() => {
    const s = window.__engine.devScenes.find((x) => x.id === 'bedroom-peanut');
    return { party: s.party, entry: window.__engine.rooms[s.room].entries[s.entry] };
  });
  check('English: every chapter-1–3 scene has a solo party of Kit in its room at its entry',
    await g.ev(() => window.__engine.devScenes.filter((s) => !s.id.startsWith('c4-')).every((s) => s.party && s.party.active === 'player' && s.party.members.length === 1 &&
      s.party.members[0].id === 'player' && s.party.members[0].room === s.room && s.party.members[0].entry === s.entry &&
      s.party.members[0].items[0] === 'phone')));
  check('English ?dev= boot: a party of exactly Kit, at the scene\'s entry, with the start items and the scene\'s',
    same(p.party, ['player']) && p.active === 'player' && same(Object.keys(p.chars), ['player']) && p.scene === 'bedroom' &&
    same(p.chars.player.inventory, ['phone', 'peanut']) && same(sc.party.members[0].items, ['phone', 'peanut']) &&
    near(p.actors.player, sc.entry.x, sc.entry.y), JSON.stringify({ p, sc }));
  check('English: no strip for Kit alone', !(await strip(g)).visible);

  // A party of three (a wide elephant and a wide mouse among them) …
  const trio = await g.ev(() => window.__engine.devJump({
    id: 'test-trio', label: 'test', room: 'bedroom', flags: {},
    party: { active: 'player', members: [
      { id: 'player', room: 'bedroom', pos: { x: 400, y: 440 }, items: ['phone'] },
      { id: 'peanut', room: 'bedroom', pos: { x: 330, y: 436 } },
      { id: 'mouse', room: 'bedroom', pos: { x: 500, y: 436 } },
    ] },
  }));
  await g.settle();
  const st = await strip(g);
  p = await partyState(g);
  check('English: a jump into a party of three (Kit, Peanut, the mouse)', trio === true && same(p.party, ['player', 'peanut', 'mouse']) && same(st.ids, ['player', 'peanut', 'mouse']), JSON.stringify(p.party));
  check('E3: the wide portraits (Peanut, the mouse) fit their box by both sides', fits(st) && st.icons.length === 3, JSON.stringify(st.icons));
  await g.page.screenshot({ path: `${SHOT}/dev-06-english-trio.png` });

  // … and a jump into an older scene (a solo party) leaves Kit alone again.
  const back = await g.ev(() => window.__engine.devJump(window.__engine.devScenes.find((s) => s.id === 'c2-bedroom-stuck')));
  await g.settle();
  p = await partyState(g);
  const want = await g.ev(() => window.__engine.devScenes.find((s) => s.id === 'c2-bedroom-stuck').party.members[0].items);
  check('English: a jump into an older scene gives a party of exactly Kit, with that scene\'s inventory (nothing kept)',
    back === true && same(p.party, ['player']) && same(Object.keys(p.chars), ['player']) && p.active === 'player' &&
    same(p.chars.player.inventory, want) && !(await strip(g)).visible, JSON.stringify(p));
  await g.page.close();
}

// --- ?dev= boot into a real party (E1): the active member not the first, one
// member in another room, stored spots and facings. The scene is added to the
// English game's own scene list before the start click, which boots the room.
// (Grandma is the one in the kitchen: the bedroom's scripts never stage her,
// while they place the mouse on every entry.)
{
  const g = await start(urlFor('english', 'test-boot-party'), () => {
    const e = window.__engine;
    const base = e.devScenes.find((s) => s.id === 'bedroom-peanut');
    e.devScenes.push({
      id: 'test-boot-party', label: 'test', room: 'bedroom', flags: { ...base.flags },
      party: { active: 'peanut', members: [
        { id: 'player', room: 'bedroom', pos: { x: 420, y: 430 }, facing: 'right', items: ['phone', 'peanut'] },
        { id: 'peanut', room: 'bedroom', pos: { x: 560, y: 432 }, facing: 'left' },
        { id: 'grandma', room: 'kitchen', entry: 'frontdoor', items: ['phone'] },
      ] },
    });
  });
  const p = await partyState(g);
  const st = await strip(g);
  check('E1 ?dev= boot into a party: its order, the second one active, in his room',
    same(p.party, ['player', 'peanut', 'grandma']) && p.active === 'peanut' && p.scene === 'bedroom' && p.room === 'bedroom' &&
    (await g.flag('peanutFound')) === true, JSON.stringify(p));
  check('E1 ?dev= boot: every member\'s stored room, spot, facing and inventory (Grandma at the kitchen\'s entry)',
    same(p.chars, {
      player: { room: 'bedroom', pos: { x: 420, y: 430 }, facing: 'right', inventory: ['phone', 'peanut'] },
      peanut: { room: 'bedroom', pos: { x: 560, y: 432 }, facing: 'left', inventory: [] },
      grandma: { room: 'kitchen', pos: { x: 1180, y: 410 }, facing: 'left', inventory: ['phone'] },
    }), JSON.stringify(p.chars));
  check('E1 ?dev= boot: the active member at his spot, Kit parked at hers, Grandma not in the room (±2 px, facings)',
    near(p.actors.peanut, 560, 432) && p.actors.peanut.facing === 'left' && near(p.actors.player, 420, 430) && p.actors.player.facing === 'right' &&
    p.actors.grandma === null, JSON.stringify(p.actors));
  check('E1 ?dev= boot: the strip drawn — three portraits in party order, the active one lit, each fitting its box',
    st.visible && same(st.ids, ['player', 'peanut', 'grandma']) && same(st.lit, ['peanut']) && fits(st) && st.icons.length === 3, JSON.stringify(st));
  await g.page.screenshot({ path: `${SHOT}/dev-07-english-boot-party.png` });
  await g.page.close();
}

// --- the English game's chapter-4 scenes (chapter4-spec.md §9.5): each jump
// gives exactly the scene's party — its order and active member, every
// member's room, spot (±2 px: the stored one, and the live actor for those in
// the room) and whole inventory — with no page error. Each jump is made in
// the page in a frame where nothing runs (a scene's own scene may have
// started: lines are skipped meanwhile), and the state is read right after
// it, before a scene of the room moves anybody.
// §9.5 written out as literal values, independent of dev.ts: per scene the
// active member, each member's room and spot in party order (Kit, Peanut,
// Seven; entries by their points: the bedroom's `desk` (470, 400) and
// `underbed` (150, 420), the attic's `hatch` (316, 404), the underbed's
// `front` (480, 410), Mouse Town's `attic` (1380, 420), the kitchen's
// `stairs` (130, 410); the seam at the roof's aside spot (278, 432), where
// the roof puts Kit on a jump to its entry), each member's items, and flags
// that must be on (true) or off (false) there.
const C4_SPEC = (() => {
  const K = 'player', PN = 'peanut', S7 = 'numberseven';
  const KB = ['bedroom', 600, 440], KH = ['attic', 316, 404], KK = ['kitchen', 525, 425];
  const PB = ['bedroom', 330, 436], PU = ['underbed', 745, 330], PK = ['kitchen', 440, 436];
  const ST = ['mousetown', 940, 410], SK = ['kitchen', 645, 440];
  const KP = ['phone', 'peanuts'];
  return {
    'c4-seam': { active: K, at: { [K]: ['roof', 278, 432] }, items: { [K]: ['phone', 'peanuts', 'peanut', 'bandphoto'] }, flags: { chapter3Done: true, c4Started: false } },
    'c4-parcel': { active: K, at: { [K]: ['bedroom', 470, 400] }, items: { [K]: ['phone', 'peanut', 'peanuts'] }, flags: { c4Started: true, c4ParcelOpen: false } },
    'c4-lost': { active: K, at: { [K]: KB }, items: { [K]: ['peanut', 'peanuts'] }, flags: { c4ParcelOpen: true, c4GrandpaLost: true, c4PeanutFree: false } },
    'c4-dark': { active: PN, at: { [K]: KB, [PN]: ['underbed', 480, 410] }, items: { [K]: ['peanuts'], [PN]: [] }, flags: { c4PeanutFree: true, c4Lamp: false } },
    'c4-light': { active: PN, at: { [K]: KB, [PN]: ['underbed', 480, 410] }, items: { [K]: ['peanuts'], [PN]: [] }, flags: { c4Lamp: true, c4GrandpaFound: false } },
    'c4-plan': { active: PN, at: { [K]: KB, [PN]: ['bedroom', 150, 420] }, items: { [K]: ['peanuts'], [PN]: ['phone'] }, flags: { c4GrandpaFound: true, c4PhoneFound: true, c4PlanKnown: false } },
    'c4-phone': { active: PN, at: { [K]: KB, [PN]: ['underbed', 480, 380] }, items: { [K]: ['peanuts'], [PN]: ['phone', 'marble'] }, flags: { c4PlanKnown: true, c4SlotEmpty: false } },
    'c4-tin': { active: K, at: { [K]: KH, [PN]: PB }, items: { [K]: KP, [PN]: ['marble'] }, flags: { c4PlanKnown: true, c4SlotEmpty: false } },
    'c4-call': { active: K, at: { [K]: KH, [PN]: PB }, items: { [K]: KP, [PN]: ['marble'] }, flags: { c4SlotEmpty: true, c4SignRead: true, c4WandaCalled: false } },
    'c4-arrive': { active: K, at: { [K]: KH, [PN]: PB }, items: { [K]: KP, [PN]: ['marble'] }, flags: { c4WandaCalled: true, c4SevenFree: false } },
    'c4-gate': { active: S7, at: { [K]: KH, [PN]: PB, [S7]: ['mousetown', 1380, 420] }, items: { [K]: KP, [PN]: ['marble'], [S7]: [] }, flags: { c4SevenFree: true, c4GateOpen: false } },
    'c4-shadow': { active: S7, at: { [K]: KB, [PN]: PB, [S7]: ['bedroom', 308, 352] }, items: { [K]: KP, [PN]: ['marble'], [S7]: [] }, flags: { c4SevenFree: true, c4GateOpen: false, 'once:c4Shadow': false } },
    'c4-scrum': { active: S7, at: { [K]: KH, [PN]: PB, [S7]: ST }, items: { [K]: KP, [PN]: ['marble'], [S7]: [] }, flags: { c4GateOpen: true, c4RefNeeded: true, c4Whistle: false } },
    'c4-referee': { active: PN, at: { [K]: KB, [PN]: PU, [S7]: ST }, items: { [K]: KP, [PN]: ['marble'], [S7]: [] }, flags: { c4RefNeeded: true, c4Whistle: false } },
    'c4-marble': { active: PN, at: { [K]: KB, [PN]: PU, [S7]: ST }, items: { [K]: KP, [PN]: ['marble'], [S7]: [] }, flags: { c4Whistle: true, c4BallWanted: true, c4MarbleIn: false } },
    'c4-final': { active: S7, at: { [K]: KB, [PN]: ['underbed', 480, 410], [S7]: ST }, items: { [K]: KP, [PN]: [], [S7]: [] }, flags: { c4MarbleIn: true, c4FinalPlayed: false } },
    'c4-prize': { active: S7, at: { [K]: KB, [PN]: ['underbed', 480, 410], [S7]: ST }, items: { [K]: KP, [PN]: [], [S7]: [] }, flags: { c4FinalPlayed: true, c4Goal: true, c4MatchWon: false } },
    'c4-handover': { active: S7, at: { [K]: KB, [PN]: PB, [S7]: ['bedroom', 500, 436] }, items: { [K]: KP, [PN]: [], [S7]: ['xxl'] }, flags: { c4MatchWon: true, c4CodeOn: false } },
    'c4-grandma': { active: PN, at: { [K]: KB, [PN]: PK }, items: { [K]: KP, [PN]: ['marble'] }, flags: { c4PlanKnown: true, c4SevenFree: false, c4CodeOn: false, 'once:c4Slide': true } },
    'c4-jobs': { active: K, at: { [K]: ['kitchen', 130, 410], [PN]: PK, [S7]: SK }, items: { [K]: KP, [PN]: ['xxl'], [S7]: [] }, flags: { c4CodeOn: true, c4GrandmaSaw: true, c4GrandmaKnows: true, c4Jobs: false } },
    'c4-bald': { active: K, at: { [K]: KK, [PN]: PK, [S7]: SK }, items: { [K]: KP, [PN]: ['xxl'], [S7]: [] }, flags: { c4Jobs: true, c4Table: true, c4Chair: true, c4Napkins: true, c4Grown: false, 'once:wordBald': false } },
    'c4-drop': { active: S7, at: { [K]: KK, [PN]: ['kitchen', 690, 372], [S7]: SK }, items: { [K]: KP, [PN]: ['xxl'], [S7]: [] }, flags: { c4Napkins: true, c4Grown: false } },
    'c4-present': { active: K, at: { [K]: KK, [PN]: PK, [S7]: SK }, items: { [K]: KP, [PN]: [], [S7]: [] }, flags: { c4Grown: true, c4Present: false } },
    'c4-end': { active: K, at: { [K]: KK, [PN]: PK, [S7]: SK }, items: { [K]: KP, [PN]: [], [S7]: [] }, flags: { c4Present: true, c4BookShown: true, chapter4Done: true } },
  };
})();

{
  const C4_IDS = ['c4-seam', 'c4-parcel', 'c4-lost', 'c4-dark', 'c4-light', 'c4-plan', 'c4-phone', 'c4-tin', 'c4-call', 'c4-arrive', 'c4-gate', 'c4-shadow',
    'c4-scrum', 'c4-referee', 'c4-marble', 'c4-final', 'c4-prize', 'c4-handover', 'c4-grandma', 'c4-jobs', 'c4-bald', 'c4-drop', 'c4-present', 'c4-end'];
  const g = await start(urlFor('english', ''));
  const ids = await g.ev(() => window.__engine.devScenes.filter((s) => s.id.startsWith('c4-')).map((s) => s.id));
  check('English: the 24 chapter-4 scenes of §9.5, in story order', same(ids, C4_IDS), JSON.stringify(ids));
  for (const id of C4_IDS) {
    const before = errors.length;
    const spec = C4_SPEC[id];
    const r = await g.ev(async ({ id, flagKeys }) => {
      const e = window.__engine, w0 = performance.now();
      let skipped = 0;
      while (e.busy || e.dialogMode) {
        if (performance.now() - w0 > 60000) return { refused: 'busy' };
        if (e.busy && !e.interruptible && performance.now() - skipped > 150) {
          skipped = performance.now();
          e.events.emit('skipLine');
        }
        await new Promise((res) => requestAnimationFrame(res));
      }
      const sc = e.devScenes.find((x) => x.id === id);
      const ok = await e.devJump(sc);
      const s = e.state;
      const actors = {};
      for (const m of s.party) {
        const a = e.roomScene.actors.get(m);
        actors[m] = a ? { x: a.x, y: a.y } : null;
      }
      // What the scene asks for: each member's room, spot (a pos, else its entry's point) and items.
      const want = sc.party.members.map((m) => {
        const at = m.pos ?? e.rooms[m.room].entries[m.entry ?? Object.keys(e.rooms[m.room].entries)[0]];
        return { id: m.id, room: m.room, x: at.x, y: at.y, items: m.items ?? [] };
      });
      return {
        ok, want, wantActive: sc.party.active, sceneRoom: sc.room, flagsOk: Object.entries(sc.flags).every(([k, v]) => s.getFlag(k) === v || (v === false && !s.getFlag(k))),
        room: s.currentRoom, built: e.roomScene.roomDef?.id, active: s.activeChar, party: [...s.party], chars: JSON.parse(JSON.stringify(s.chars)), actors,
        flags: Object.fromEntries(flagKeys.map((k) => [k, !!s.getFlag(k)])),
      };
    }, { id, flagKeys: Object.keys(spec?.flags ?? {}) });
    const problems = [];
    if (r.refused || !r.ok) problems.push(`jump refused (${r.refused ?? 'devJump false'})`);
    else {
      if (!same(r.party, r.want.map((m) => m.id))) problems.push(`party ${JSON.stringify(r.party)}`);
      if (r.active !== r.wantActive) problems.push(`active ${r.active}`);
      if (r.room !== r.sceneRoom || r.built !== r.sceneRoom) problems.push(`room ${r.room}/${r.built}, want ${r.sceneRoom}`);
      if (!r.flagsOk) problems.push('flags differ from the scene');
      if (!same(Object.keys(r.chars).sort(), r.want.map((m) => m.id).sort())) problems.push(`chars ${Object.keys(r.chars)}`);
      for (const m of r.want) {
        const c = r.chars[m.id];
        if (!c) continue;
        if (c.room !== m.room) problems.push(`${m.id} in ${c.room}`);
        if (!near(c.pos, m.x, m.y)) problems.push(`${m.id} stored at ${JSON.stringify(c.pos)}, want ${m.x},${m.y}`);
        if (!same(c.inventory, m.items)) problems.push(`${m.id} carries ${JSON.stringify(c.inventory)}, want ${JSON.stringify(m.items)}`);
        const live = r.actors[m.id];
        if (m.room === r.room && !near(live, m.x, m.y)) problems.push(`${m.id} stands at ${JSON.stringify(live)}, want ${m.x},${m.y}`);
        if (m.room !== r.room && live) problems.push(`${m.id} has an actor here (in ${m.room})`);
      }
      // The literal §9.5 values (C4_SPEC), so a wrong spot, item or flag in dev.ts fails too.
      if (!spec) problems.push('no literal §9.5 row');
      else {
        const ids = Object.keys(spec.at);
        if (!same(r.party, ids)) problems.push(`§9.5: party ${JSON.stringify(r.party)}, want ${JSON.stringify(ids)}`);
        if (r.active !== spec.active) problems.push(`§9.5: active ${r.active}, want ${spec.active}`);
        if (r.room !== spec.at[spec.active][0]) problems.push(`§9.5: room ${r.room}, want ${spec.at[spec.active][0]}`);
        for (const [m, [room, x, y]] of Object.entries(spec.at)) {
          const c = r.chars[m];
          if (!c) continue;
          if (c.room !== room) problems.push(`§9.5: ${m} in ${c.room}, want ${room}`);
          if (!near(c.pos, x, y)) problems.push(`§9.5: ${m} at ${JSON.stringify(c.pos)}, want ${x},${y}`);
          if (!same(c.inventory, spec.items[m] ?? [])) problems.push(`§9.5: ${m} carries ${JSON.stringify(c.inventory)}, want ${JSON.stringify(spec.items[m] ?? [])}`);
        }
        for (const [k, v] of Object.entries(spec.flags)) if (r.flags[k] !== v) problems.push(`§9.5: ${k} is ${r.flags[k]}, want ${v}`);
      }
    }
    await g.page.waitForTimeout(600); // the room's first ambients and its entry scene have a moment to throw
    if (errors.length > before) problems.push(`page errors: ${errors.slice(before).join(' | ')}`);
    check(`English chapter-4 scene ${id}: party, rooms, spots and inventories exactly as §9.5`, problems.length === 0, problems.join('; '));
  }
  await g.page.screenshot({ path: `${SHOT}/dev-08-english-c4-end.png` });
  await g.page.close();
}

console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 8).join('\n') : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
