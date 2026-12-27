// Used by verify-deadends.mjs (it is no suite of its own): what its tabs run
// in the page, on top of pageLib.mjs.
//
// `fastClock` gives the page a clock of its own; `deadendsLib` puts
// `window.__h` there: a solver that plays the next needed step from whatever
// state the game is in, a seeded wild player who tries anything, and the
// checks of what must hold whenever the player has control. All input is a
// player's (mouse events on the canvas, keys on the window: `window.__t`).

/** The page's clock: each frame is `ms` ms of a clock of its own, and up to
 *  `burst` frames run per real one, as many as the machine manages; only the
 *  first of them is drawn. The game never sees a coarse frame on a busy
 *  machine, and a run repeats closely from its seed. While a room is on its
 *  way in (the fade is dark: its pictures are decoded in real time), the
 *  clock keeps to real time, so no wait on the game clock runs out over it.
 *  `Math.random` is seeded. Installed before the game's own scripts. */
export function fastClock({ ms, burst, seed }) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // (What the suite asks for is answered in a task of its own, not in a
  //  frame: see evaluateSafe in helpers.mjs.)
  window.__later = window.setTimeout.bind(window);
  performance.setResourceTimingBufferSize(5000); // for the hunt's `mod`
  const raf = window.requestAnimationFrame.bind(window), realClear = window.clearTimeout.bind(window);
  const real = performance.now.bind(performance);
  let now = real(), id = 1e6, draw = true, game = null, frames = new Map();
  const timers = new Map();
  performance.now = () => now;
  // (Phaser's tweens run on Date.now.)
  const date = Date.now() - now;
  Date.now = () => Math.round(date + now);
  window.requestAnimationFrame = (cb) => (frames.set(++id, cb), id);
  window.cancelAnimationFrame = (k) => frames.delete(k);
  const timer = (every) => (f, wait = 0, ...args) => {
    const each = Math.max(1, +wait || 0);
    timers.set(++id, { at: now + (+wait || 0), f, args, every: every ? each : 0 });
    return id;
  };
  window.setTimeout = timer(false);
  window.setInterval = timer(true);
  window.clearTimeout = window.clearInterval = (k) => {
    if (!timers.delete(k)) realClear(k);
  };
  const run = (f, args) => {
    try {
      f(...args);
    } catch (e) {
      console.error(`${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).join(' < ')}`);
    }
  };
  const tick = () => {
    now += ms;
    if (!game && window.__engine?.roomScene?.sys?.game?.renderer) {
      game = window.__engine.roomScene.sys.game;
      const r = game.renderer, pre = r.preRender.bind(r), render = game.scene.render.bind(game.scene);
      r.preRender = () => draw && pre();
      game.scene.render = (x) => draw && render(x);
    }
    for (const [k, t] of [...timers]) {
      if (t.at > now || !timers.has(k)) continue;
      if (t.every) t.at = now + t.every;
      else timers.delete(k);
      if (typeof t.f === 'function') run(t.f, t.args);
    }
    const due = frames;
    frames = new Map();
    for (const cb of due.values()) run(cb, [now]);
  };
  let last = real();
  const loop = () => {
    const t0 = real(), dark = (window.__engine?.roomScene?.fadeRect?.alpha ?? 1) > 0.99;
    let n = 0;
    draw = true;
    if (dark) {
      const gone = Math.min(100, t0 - last);
      do tick(); while (++n * ms < gone);
    } else {
      do {
        tick();
        draw = false;
      } while (++n < burst && real() - t0 < 45);
    }
    last = t0;
    raf(loop);
  };
  raf(loop);
}

/** `window.__h` (see above). Self-contained. */
export function deadendsLib() {
  const E = () => window.__engine;
  const T = window.__t;
  const F = (k) => !!E().state.getFlag(k);
  const has = (item) => E().state.inventory.includes(item);
  const K = 'player', P = 'peanut', S = 'numberseven';
  // The game's own copy of a module: once a dev server has seen an edit, it
  // gives the game an address with a time stamp, and the bare one would load a
  // second copy, without what the rooms have put into its tables.
  const mod = (name) => {
    const path = `/src/english/${name}.ts`;
    const own = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.pathname === path);
    if (!own.length) throw new Error(`${path} is not among the page's modules`);
    return import(own[0].href);
  };
  const spots = () => [...new Set(E().roomScene.roomDef.hotspots.filter((h) => !h.visible || h.visible(E().state)).map((h) => h.id))];

  const H = (window.__h = { log: [], bad: [], a: 1, mode: null, seen: new Set() });
  const say = (x) => H.log.push(x);
  const rnd = () => {
    H.a = (H.a + 0x6d2b79f5) | 0;
    let t = Math.imul(H.a ^ (H.a >>> 15), 1 | H.a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const any = (list) => list[Math.floor(rnd() * list.length)];
  const chance = (p) => rnd() < p;

  /** The chapter the state is in (1 to 5). */
  H.chapter = () => (F('c5Started') ? 5 : F('c4Started') ? 4 : F('c3Started') ? 3 : F('c2Started') ? 2 : 1);
  /** Whether chapter `n` can be called finished: its end is played, or the next one runs. */
  H.done = (n) =>
    ({ 1: () => F('chapterDone'), 2: () => F('chapter2Done'), 3: () => F('c4Started'), 4: () => F('chapter4Done'), 5: () => F('chapter5Done') && E().state.currentRoom === 'bedroom' })[n]();
  H.where = () => {
    const e = E(), s = e.state;
    return `${s.currentRoom} as ${s.activeChar}, busy ${e.busy}${e.interruptible ? ' (walk)' : ''}, dialog ${e.dialogMode}, choices ${e.choicesShowing}, menu ${e.menuOpen}, fading ${T.fading()}, "${e.selectedVerb ?? ''}|${e.pendingItem ?? ''}", last line "${T.heard().filter((x) => x !== '▼').at(-1) ?? ''}"`;
  };
  /** What the player has reached: rooms, items and flags (no positions). */
  H.sig = () => {
    const s = E().state, on = {};
    for (const k of Object.keys(s.flags).sort()) if (s.flags[k] && !/^region/.test(k)) on[k] = s.flags[k];
    return JSON.stringify([s.currentRoom, s.activeChar, s.party.map((p) => [p, s.chars[p].room, [...s.chars[p].inventory].sort()]), on]);
  };

  /** The same for a failure's text: the flags of this chapter only. */
  H.short = () => {
    const s = E().state, n = H.chapter(), own = n === 1 ? /^(?!once|region)/ : new RegExp(`^(c${n}|chapter${n})`);
    return `[${s.party.map((p) => `${p} in the ${s.chars[p].room} with ${s.chars[p].inventory.join('+') || 'nothing'}`).join('; ')}; ${Object.keys(s.flags).filter((k) => s.flags[k] && own.test(k)).join(' ')}]`;
  };

  /** Until nothing has run for `ms`, or a dialog waits for a choice: 'idle' or
   *  'choices'. Lines are skipped (`esc`: Esc through the scenes instead), an
   *  open menu is closed. Throws HANG when input never comes back. */
  H.rest = async (ms = 500, { esc = H.mode === 'esc', max = 300000 } = {}) => {
    const t0 = T.now();
    let since = null, lastKey = 0;
    for (;;) {
      const e = E();
      if (e.choicesShowing && e.clickMayAct && !T.fading()) return 'choices';
      if (T.settled() && !T.fading() && !e.menuOpen) {
        since ??= T.now();
        if (T.now() - since >= ms) return 'idle';
      } else {
        since = null;
        const free = performance.now() - lastKey > 300;
        if (e.menuOpen) {
          if (free) (lastKey = performance.now()), T.key('Escape');
        } else if (esc && free && e.busy && !e.interruptible && !e.dialogMode && !e.skipping) {
          lastKey = performance.now();
          T.key('Escape');
        } else T.skip();
      }
      if (T.now() - t0 > max) throw new Error(`HANG: input never came back (${max / 1000} s of game time): ${H.where()}`);
      await T.frame();
    }
  };
  /** Every choice of the dialog, over its pages. */
  H.choices = async () => {
    const all = [];
    for (let p = 0; p < 6 && E().choicesShowing; p++) {
      await T.until(() => E().clickMayAct, { ms: 3000 });
      const fresh = T.choices().filter((c) => !all.includes(c));
      if (!fresh.length) break;
      all.push(...fresh);
      const next = E().uiScene.choiceContainer.list.find((o) => o.type === 'Text' && o.visible && o.style?.fontStyle === 'bold');
      if (!next) break;
      const b = next.getBounds();
      T.tap(b.centerX, b.centerY);
      await T.wait(200);
    }
    return all;
  };
  /** Answer the dialog: at random, or (`good`) as someone who knows the game. */
  H.answer = async (good = true) => {
    const all = await H.choices();
    if (!all.length || !E().choicesShowing) return;
    const c = good ? CHAPTERS[H.chapter()].answer(all) : any(all);
    say(`  · ${c}`);
    await T.pick(c);
    await T.frame();
  };

  // ---- one action, and what else the player does meanwhile ----

  /** The menu opened by the gear and closed again. */
  const menu = async (ms) => {
    const b = E().uiScene.optionsButton.getBounds();
    T.tap(b.centerX, b.centerY);
    await T.wait(ms);
    if (E().menuOpen) T.tap(b.centerX, b.centerY);
    await T.wait(200);
    if (E().menuOpen) T.key('Escape');
  };
  /** Something mean while a walk or a scene runs. */
  H.meddle = async () => {
    const k = any(['Esc', 'Esc', 'Esc', 'Esc x6', 'click', 'double click', 'click below', 'menu', 'F5', 'F9', 'F5 F9', 'digit', 'reload']), ms = Math.floor(rnd() * rnd() * 5000);
    await T.wait(ms);
    say(`  ~ ${ms} ms later: ${k}`);
    if (k === 'Esc') T.key('Escape');
    if (k === 'Esc x6') for (let i = 0; i < 6; i++) T.key('Escape'), await T.wait(120);
    if (k === 'click') T.tap(20 + rnd() * 740, 60 + rnd() * 380);
    if (k === 'double click') {
      const x = 20 + rnd() * 740, y = 300 + rnd() * 140;
      T.tap(x, y);
      await T.frame();
      T.tap(x, y);
    }
    if (k === 'click below') T.tap(20 + rnd() * 900, 460 + rnd() * 130);
    if (k === 'menu') await menu(200 + rnd() * 2500);
    if (/^F5/.test(k)) T.key('F5');
    if (/F9$/.test(k)) T.key('F9'), await T.wait(400);
    if (k === 'digit') T.key(any(['1', '2', '3']));
    if (k === 'reload' && chance(0.35)) H.ask = 'reload';
  };
  /** In mode 'menu': the options menu opened in the middle of the walk that has begun. */
  const menuInWalk = async () => {
    const me = () => E().roomScene.actors.get(E().state.activeChar)?.x, x0 = me();
    if (await T.until(() => E().interruptible && me() !== x0, { ms: 1500 })) {
      await T.wait(300);
      if (E().interruptible) await menu(3500);
    }
  };
  /** Verb (and item) on hotspot `id` by real clicks; what it starts is left
   *  running, `H.rest` waits for it. The wild player meddles with it. */
  H.act = async (verb, item, id) => {
    say(`${E().state.currentRoom}, ${E().state.activeChar}: ${verb} ${item ? `${item} > ` : ''}${id}`);
    await T.act(verb, item, id, { wait: false });
    await T.frame();
    if (H.mode === 'wild' && chance(0.3)) await H.meddle();
    if (H.mode === 'menu') await menuInWalk();
  };
  /** An item used by itself, or with another one. */
  H.item = async (a, b = null, verb = 'use') => {
    say(`${E().state.currentRoom}, ${E().state.activeChar}: ${verb} ${a}${b ? ` + ${b}` : ''}`);
    await T.verb(verb);
    await T.slot(a);
    if (E().pendingItem === a && verb === 'use') await T.slot(b ?? a);
    await T.frame();
  };
  const pause = async (ms) => {
    say(`${E().state.currentRoom}: wait ${Math.round(ms)}`);
    await T.until(() => E().choicesShowing, { ms });
  };
  H.be = async (id) => {
    if (E().state.activeChar === id) return true;
    const by = chance(0.5) ? 'key' : 'portrait';
    say(`${E().state.currentRoom}: be ${id} (${by})`);
    await T.switchTo(id, { by, quiet: 0 });
    return (await H.rest(500)) === 'idle' && E().state.activeChar === id;
  };

  // ---- the chapters: the next needed step, the right answers, what must hold ----
  // `step` plays one needed step from the live state; it may return with
  // nothing done (a scene to wait for). Chapters 1 and 2 follow the solution,
  // 3 to 5 the game's own "What now?", so a hint that leads nowhere fails, too.

  const wants = (bad, item, due, why) => {
    if (has(item) !== !!due) bad.push(`${item} ${due ? 'missing' : 'held'} (${why})`);
  };
  const act = (verb, id) => H.act(verb, null, id);
  const useOn = (item, id) => H.act('use', item, id);

  const ANSWERS_12 = [
    ["You're very small. Like a peanut! Your name is Peanut. OK?"],
    ["Your glasses? They're on your head!"],
    ['Can I have my scarf, please?'],
    ['No! FIFTY! Five, zero!'],
    ['Fifty, please.'],
    ['Peanuts, please!'],
    ["It's in my pencil case."],
    ['Can I go to my classroom, please?', () => has('peanutcase')],
    ['What about peanuts?'],
    ['Can I have your straw, please?', () => has('peanuts')],
    ["Let's be friends!"],
    ["Hi! My name is Kit. What's your name?"],
    ['Are you OK?', () => E().state.currentRoom === 'canteen' && !F('wandaFriend')],
    ["Sorry, I'm late."],
    ['Hi, my name is Kit Plum.'], ["I'm eleven."], ['His name is Peanut.'], ["He's from India."], ["He's one day old."], ['He likes peanuts.'], ["He doesn't like mice."],
    ['A VERY big problem.'],
    // chapter 2
    ['Open your books at page seven.'],
    ["You're the best statue in London!", () => !F('steveHappy')],
    ['Are you OK?', () => E().state.currentRoom === 'market' && F('c2Started') && !F('steveSadTold')],
    ['Can you help me, please?'],
    ['Steve can watch your stall!', () => F('steveHappy')],
    ['Dad, can you sing the high note, please?', () => (E().state.currentRoom === 'bedroom' ? F('hatchHooked') && !F('hatchOpen') : !F('c2Started') && F('plateOnTable') && F('toastUp') && !F('breakfastDone'))],
    ['Eight and zero… Grandpa is eighty!'],
    ['This is my grandpa. And his birthday cake!', () => !F('knowsAge')],
    ['Close the album.'],
    ['Eighty.', () => F('knowsAge')],
    ['K-I-T.'],
    ['Look at SMALL-AGAIN.'], ['Look at GROW-A-PET.'], ['Look at GROW-A-PET XXL.'], ['Look at SINGING PLANT and TURBO HAIR.'],
    ['Can you bring the small, round, gold thing, please?'],
    ["It's twelve o'clock."],
    ['Look at the clock, Mrs Twigg!'],
    ['Hilltop School', () => E().state.currentRoom === 'canal' && !F('clubCalled')],
    ['Can I speak to Grandma Plum, please?'], ['At the canal, next to the Underground station.'], ["There's an elephant in the canal."],
    ['Can I have your mouse, please?', () => F('clubHere') && F('twiggDown')],
    // ways out
    ['Er… one moment, please.'], ['Nobody. Bye!'], ["Let's go!"], ['Sorry. Not now.'], ['Er… later.'], ['OK, thank you!'], ["Oh. I'm sorry."], ['Bye!'], ['Bye, Dad!'], ['Bye, Grandpa!'], ["I don't know."],
  ];
  const answer12 = (all) => ANSWERS_12.find(([t, when]) => all.includes(t) && (!when || when()))?.[0] ?? all[all.length - 1];

  const chapter1 = {
    answer: answer12,
    music: () => E().roomScene.roomDef.music,
    async step() {
      const r = E().state.currentRoom;
      if (F('chapterDone')) return pause(2500);
      if (r === 'bedroom') {
        if (has('tie')) return H.item('tie');
        if (!F('tieFound')) return has('chocolate') ? useOn('chocolate', 'mousehole') : act('pickup', 'underbed');
        if (!F('peanutFound')) return act('talkto', 'greyelephant');
        if (!F('bagTaken')) return F('doorClosed') ? act('pickup', 'schoolbag') : act('close', 'door');
        return act('use', 'door');
      }
      if (r === 'kitchen') {
        if (has('scarf')) return H.item('scarf');
        if (has('tie')) return H.item('tie');
        if (!F('bagTaken') || !F('tieFound')) return act('use', 'stairs');
        if (!F('moneyFound')) return useOn('peanut', 'behindoven');
        if (!F('scarfTaken')) return act('talkto', 'grandma');
        if (F('breakfastDone')) return act('use', 'frontdoor');
        if (!F('plateOnTable')) return has('plate') ? useOn('plate', 'table') : act('open', 'platecupboard');
        return F('toastUp') ? act('talkto', 'dad') : act('push', 'toaster');
      }
      if (r === 'market') {
        const x = () => E().roomScene.actors.get(K).x;
        if (F('peanutBought')) {
          if (!F('crowdParted')) return useOn('peanut', 'crowd');
          say('market: the bus');
          if (x() < 1250) await T.walkTo(1330, 400);
          if (T.spot('bus')?.onScreen) return act('use', 'bus');
          return T.wait(800);
        }
        if (F('peanutEscaped')) return act('talkto', 'bellows');
        say('market: walk past the peanuts');
        if (x() > 375) await T.walkTo(250, 410);
        await T.floor(560, 410);
        if (H.mode === 'menu') await menuInWalk();
        return;
      }
      if (r === 'canteen') {
        if (has('peanut') && has('pencilcase')) return H.item('pencilcase', 'peanut');
        return act(...(!F('dollopDown') ? ['talkto', 'dollop'] : !F('strawTaken') ? ['talkto', 'wanda'] : ['use', 'classroomdoor']));
      }
      if (r === 'classroom') {
        if (!F('lateSaid')) return act('talkto', 'twigg');
        if (!F('talkStarted')) return act('use', 'mydesk');
        if (F('peanutBig')) return F('talkDone') ? pause(2500) : act('talkto', 'twigg');
        return has('strawwater') ? useOn('strawwater', 'peanutdesk') : has('straw') ? useOn('straw', 'vase') : act('use', 'door');
      }
      throw new Error(`the solver has no step for the ${r}`);
    },
    check(bad) {
      wants(bad, 'phone', true, 'always');
      wants(bad, 'chocolate', F('chocolateTaken') && !F('tieFound'), 'chapter 1');
      wants(bad, 'tie', F('tieFound') && !F('tieOn'), 'chapter 1');
      wants(bad, 'scarf', F('scarfTaken') && !F('scarfOn'), 'chapter 1');
      wants(bad, 'pencilcase', F('bagTaken') && !F('peanutHidden'), 'chapter 1');
      wants(bad, 'fiftypence', F('moneyFound') && !F('peanutBought'), 'chapter 1');
      wants(bad, 'peanuts', F('peanutBought'), 'chapter 1');
      wants(bad, 'peanut', F('peanutFound') && !(F('peanutEscaped') && !F('peanutBought')) && !F('peanutHidden'), 'chapter 1');
      wants(bad, 'peanutcase', F('peanutHidden') && !F('talkStarted'), 'chapter 1');
      if (has('straw') && has('strawwater')) bad.push('two straws');
      if (F('strawTaken') && !F('peanutBig') && !has('straw') && !has('strawwater')) bad.push('the straw is lost');
      if (F('busTaken') && !F('peanutBought')) bad.push('on the bus without the peanuts');
    },
  };

  const chapter2 = {
    answer: answer12,
    music: () => E().roomScene.roomDef.music,
    async step() {
      const r = E().state.currentRoom, traded = F('capsuleTraded');
      if (F('chapter2Done')) {
        if (r !== 'attic') throw new Error(`chapter 2 is over, but not in the attic: ${r}`);
        return act('use', 'hatch');
      }
      if (r === 'classroom') {
        if (!F('pointerTaken')) return act('pickup', 'pointer');
        if (!F('classQuiet')) return useOn('pointer', 'board');
        return F('wandaJoined') ? act('use', 'door') : pause(2500);
      }
      if (r === 'market') {
        if (!F('stepsFree')) return act('talkto', F('steveHappy') ? 'bellows' : 'statueSit');
        return act('use', traded ? 'steps' : 'frontdoor');
      }
      if (r === 'kitchen') return act('use', traded ? 'frontdoor' : 'stairs');
      if (r === 'bedroom') {
        if (traded) return act('use', 'door');
        if (!F('hatchHooked')) return useOn('pointer', 'hatch');
        return F('hatchOpen') ? act('use', 'ladder') : act('talkto', 'door');
      }
      if (r === 'attic') {
        if (F('peanutSmall')) return pause(2500);
        if (traded) return has('smallagain') ? H.item('smallagain', 'peanuts') : act('use', 'hatch');
        if (!F('lightsTaken')) return act('open', 'boxxmas');
        if (has('fairylights')) return useOn('fairylights', 'wanda');
        if (!F('lightsOn')) return useOn('longlights', 'socket');
        if (!F('knowsAge')) return act('open', 'boxphotos');
        if (!F('trunkFound')) return act('pull', 'sheetb');
        if (!F('trunkOpen')) return act('open', 'trunk');
        if (!F('trayOpen')) return act('open', 'tin');
        return F('ballTaken') ? useOn('goldball', 'mice') : act('pickup', 'tree');
      }
      if (r === 'canal') {
        if (has('smallagain')) return H.item('smallagain', 'peanuts');
        if (F('peanutSmall')) return useOn('pointer', 'twigg');
        if (!F('clubCalled')) return H.item('phone');
        if (!F('clubHere')) return pause(2500);
        if (!F('twiggWants')) return act('talkto', 'twiggtop');
        if (!F('twiggDown')) return act('pull', 'rope');
        if (!F('peanutOut')) return has('numberseven') ? useOn('numberseven', 'giant') : act('talkto', 'wanda');
        return useOn('peanutcapsule', 'giant');
      }
      throw new Error(`the solver has no step for the ${r}`);
    },
    check(bad) {
      const e = E(), s = e.state;
      wants(bad, 'phone', true, 'always');
      wants(bad, 'peanuts', true, 'chapter 2');
      if (!F('peanutSmall')) wants(bad, 'pointer', F('pointerTaken') && !(F('hatchHooked') && !F('hatchOpen')), 'chapter 2');
      wants(bad, 'fairylights', F('lightsTaken') && !F('lightsUntangled'), 'chapter 2');
      wants(bad, 'longlights', F('lightsUntangled') && !F('lightsOn'), 'chapter 2');
      wants(bad, 'goldball', F('ballTaken') && !F('capsuleTraded'), 'chapter 2');
      wants(bad, 'smallagain', F('capsuleTraded') && !F('capsuleReady'), 'chapter 2');
      wants(bad, 'peanutcapsule', F('capsuleReady') && !F('peanutSmall'), 'chapter 2');
      wants(bad, 'numberseven', F('mouseOff'), 'chapter 2');
      const w = e.roomScene.actors.get('wanda');
      if (F('wandaJoined') && !F('peanutSmall') && (!w || w.x < -20 || w.x > e.roomScene.roomW + 20 || !w.sprite.visible)) bad.push(`Wanda is not in the ${s.currentRoom} (${w && Math.round(w.x)})`);
    },
  };

  const DOORS3 = { attic: { bedroom: 'hatch' }, bedroom: { attic: 'ladder', kitchen: 'door' }, kitchen: { bedroom: 'stairs', market: 'frontdoor' }, market: { kitchen: 'frontdoor', canal: 'steps' }, canal: { market: 'steps' } };
  const WAY3 = ['attic', 'bedroom', 'kitchen', 'market', 'canal'];
  /** What each goal row of chapter 3 (c3.ts C3_ROWS) asks for. */
  const ROWS3 = {
    1: ['lookat', null, 'tray'], 2: ['open', null, 'boxdad'], 4: ['pickup', null, 'tray'], '5a': ['push', null, 'leaf'], '5b': ['use', P, 'leaf'],
    7: ['give', 'goldtrousers', 'dadp'], 8: ['give', 'rippedtrousers', 'grandma'], 9: ['talkto', null, 'bellows'], 10: ['give', 'flask', 'bellows'], 11: ['give', 'bandphoto', 'bellows'],
    12: ['give', 'turbohair', 'bellows'], 13: ['use', 'wateringcan', 'bellows'], 15: ['talkto', null, 'bellows'], 16: ['use', 'chalk', 'notices'], 17: ['give', 'bandphoto', 'twigg'],
    18: ['talkto', null, 'twigg'], 19: ['push', null, 'toyelephant'], 20: ['use', 'soap', 'bellowsstuck'], 21: ['give', 'wateringcan', 'grandma'], 22: ['use', P, 'drum'],
  };
  /** When a row can be done at all (the solver also plays rows out of the hint's order). */
  const OPEN3 = {
    7: () => F('c3DadOut'), 8: () => F('c3TrousersRipped'), 9: () => false, 12: () => F('c3BellowsPhoto'), 13: () => F('c3CapsuleOn'), 15: () => F('c3TwiggSeen'),
    16: () => F('c3ChalkTaken'), 17: () => F('c3TwiggStopped'), 18: () => F('c3TwiggPhoto'), 19: () => F('c3TwiggWords'),
  };
  const ANSWERS_3 = ['SONG!', 'FUN!', 'MICE!', 'BED!', "DON'T RUN!", 'Mr Bellows! Is this you?', 'Can I have the chalk, please?', 'Mrs Twigg, is this you?', 'The plant sings "la la la" too! All day!', 'About the band, Mrs Twigg…', 'The plant needs your words!'];
  const chapter3 = {
    answer: (all) => ANSWERS_3.find((c) => all.includes(c)) ?? all[all.length - 1],
    async step() {
      const c3 = await mod('c3'), s = E().state, here = s.currentRoom;
      if (F('chapter3Done') && F('once:c3Rain')) return act('use', 'roundwindow');
      const rows = c3.C3_ROWS.filter((r) => r.when(s));
      let row, to = null;
      if (H.order === 'any' && here !== 'roof' && F('c3HatchFree')) {
        // A random row that can be done now: the three band members in any order.
        const open = rows.filter((r) => r.room !== 'roof' && (ROWS3[r.id] || ['3', '6', '8b'].includes(r.id)) && (OPEN3[r.id]?.() ?? true));
        if (!F('c3TwiggSeen') && F('c3FlaskTaken')) open.push({ id: 'to Mrs Twigg', room: 'canal' });
        row = any(open);
        if (row && row.room !== here) to = row.room;
      } else {
        row = rows.find((r) => (r.room === null || r.room === here) && r.normal);
        if (!row && rows[0]) (row = rows[0]), (to = row.room);
        if (row?.id === '15b') to = 'market';
      }
      if (!row || to === 'roof') {
        if (!F('c3RoofArrived') && !c3.bandComplete(s)) throw new Error('no goal row is open, and the band is not complete');
        return pause(2500);
      }
      if (to && to !== here) {
        if (here === 'attic' && !F('c3HatchFree')) throw new Error(`the hint leaves the attic, but the hatch is shut: row ${row.id}`);
        const i = WAY3.indexOf(here), j = WAY3.indexOf(to);
        return act('use', DOORS3[here][WAY3[i + Math.sign(j - i)]]);
      }
      if (row.id === '3') return H.item('bandphoto', null, 'lookat');
      if (row.id === '6') return T.spot('stairdoor') ? act('open', 'stairdoor') : act('push', 'hotswitch');
      if (ROWS3[row.id]) return H.act(...ROWS3[row.id]);
      return pause(2500);
    },
    check(bad) {
      const e = E(), rs = e.roomScene, r = e.state.currentRoom, at = (id) => rs.actors.get(id);
      wants(bad, 'phone', true, 'always');
      wants(bad, P, true, 'chapter 3');
      wants(bad, 'bandphoto', F('c3BoxOpened'), 'chapter 3');
      wants(bad, 'goldtrousers', F('c3BoxOpened') && !F('c3TrousersRipped'), 'chapter 3');
      wants(bad, 'rippedtrousers', F('c3TrousersRipped') && !F('c3TrousersWoolly'), 'chapter 3');
      wants(bad, 'turbohair', F('c3HairTaken') && !F('c3CapsuleOn'), 'chapter 3');
      wants(bad, 'wateringcan', F('c3CanTaken') && !F('c3DadWatered'), 'chapter 3');
      wants(bad, 'soap', F('c3DadOut') && !F('c3BellowsOut'), 'chapter 3');
      wants(bad, 'flask', F('c3FlaskTaken') && !F('c3BellowsVoice'), 'chapter 3');
      wants(bad, 'chalk', F('c3ChalkTaken') && !F('c3TwiggStopped'), 'chapter 3');
      const here = (id) => !!at(id) && at(id).x > 0;
      if (here('wanda') !== F('c3WandaHere')) bad.push(`Wanda ${F('c3WandaHere') ? 'is missing' : 'is there too early'} in the ${r}`);
      if (r === 'canal' && !F('c3TwiggJoined') && !here('twigg')) bad.push('no Mrs Twigg at the canal');
      if (r === 'market' && !(here('bellows') && at('bellows').sprite.alpha > 0.99)) bad.push('no Mr Bellows at the market');
      if (r === 'kitchen' && F('c3DadOut') && !F('c3TrousersWoolly') && !here('dad')) bad.push('no Dad in the kitchen');
      if (r === 'roof') for (const id of ['bellows', 'twigg', 'grandma', 'dad']) if (here(id) !== (id === 'dad' || F('c3BellowsOut'))) bad.push(`${id} ${here(id) ? 'is too early' : 'is missing'} on the roof`);
    },
    music: (s) => E().roomScene.roomDef.music ?? (s.currentRoom === 'roof' ? null : undefined),
  };

  const room = (id) => E().state.chars[id]?.room;
  const inv = (id) => E().state.chars[id]?.inventory ?? [];
  /** Chapter 4's ways: room → room: [hotspot, who can go (x: not with the big capsule)]. */
  const WAYS4 = {
    bedroom: { kitchen: ['door', 'KPS'], attic: ['hatch|ladder', 'KS'], underbed: ['underbed', 'PS'], mousetown: ['mousehole', 'S'] },
    kitchen: { bedroom: ['stairs', 'KPS'] },
    attic: { bedroom: ['hatch', 'KS'], mousetown: ['mousetown', 'S'] },
    underbed: { bedroom: ['out', 'PS'], mousetown: ['hole', 'S'] },
    mousetown: { bedroom: ['tunnel', 'S'], kitchen: ['lift', 'Sx'], attic: ['atticstairs', 'S'] },
  };
  /** One leg of `id`'s way to `to`: true once they are there. */
  const go4 = async (id, to) => {
    if (!(await H.be(id))) return false;
    if (room(id) === to) return true;
    const letter = { [K]: 'K', [P]: 'P', [S]: 'S' }[id], queue = [[room(id), null]], seen = new Set([room(id)]);
    while (queue.length) {
      const [r, first] = queue.shift();
      if (r === to) {
        await act('use', first.split('|').find((h) => T.spot(h)) ?? first);
        return false;
      }
      for (const [n, [h, who]] of Object.entries(WAYS4[r] ?? {})) {
        if (seen.has(n) || !who.includes(letter) || (inv(id).includes('xxl') && who.includes('x'))) continue;
        seen.add(n);
        queue.push([n, first ?? h]);
      }
    }
    throw new Error(`no way for ${id} from the ${room(id)} to the ${to}`);
  };
  const give4 = async (item, from, to) => (await H.be(from)) && H.act('give', item, T.MEMBER_SPOT[to]);
  const coach = async () => (await go4(S, 'mousetown')) && act('talkto', 'coach');
  /** Out from under the bed (or wherever he is) with Peanut; true once he can reach the mouse hole. */
  const nearHole = async () => (['bedroom', 'underbed'].includes(room(P)) ? H.be(P) : go4(P, 'bedroom'));
  const holeOf = () => (room(P) === 'underbed' ? 'hole' : 'mousehole');
  /** What each row of chapter 4's "What now?" (c4.ts C4_ROWS) asks for. */
  const ROWS4 = {
    R1: async () => (await go4(K, 'bedroom')) && act('open', 'parcel'),
    R2: async () => (await H.be(K)) && pause(8000),
    R3: async () => (await go4(K, 'bedroom')) && useOn(P, 'bed'),
    R4: () => go4(P, 'underbed'),
    R5: async () => (await go4(K, 'bedroom')) && (inv(K).includes('lamp') ? useOn('lamp', 'bed') : act('pickup', 'lamp')),
    R6: async () => (await go4(P, 'underbed')) && act('use', 'bob'),
    R7: async () => {
      if (room(P) !== 'underbed') return (await go4(K, room(P))) && pause(4000);
      return (await go4(K, 'bedroom')) && go4(P, 'bedroom');
    },
    R8: async () => (await go4(P, 'underbed')) && act('pickup', 'phone4'),
    R9: async () => (room(K) === 'attic' ? go4(K, 'bedroom') : room(P) === 'underbed' ? go4(P, 'bedroom') : (await go4(P, room(K))) && give4('phone', P, K)),
    R10: async () => (await go4(K, 'attic')) && act('lookat', 'tray'),
    R11: async () => (await go4(K, 'attic')) && act('lookat', 'micesign'),
    R12: async () => (await H.be(K)) && H.item('phone'),
    R13: async () => (await H.be(K)) && pause(9000),
    R14: async () => (await go4(S, 'mousetown')) && act('talkto', 'guard'),
    R16: async () => (await nearHole()) && act('talkto', holeOf()),
    R18: async () => {
      if (inv(K).includes('marble')) return (await go4(K, 'bedroom')) && useOn('marble', 'mousehole');
      if (!inv(P).includes('marble')) return (await go4(P, 'underbed')) && act('pickup', 'marble');
      return (await nearHole()) && useOn('marble', holeOf());
    },
    R22: async () => (await go4(S, room(K))) && give4('xxl', S, K),
    R23: async () => (room(P) === 'underbed' ? go4(P, 'bedroom') : (await go4(K, room(P))) && give4('xxl', K, P)),
    R24: async () => (await go4(P, 'kitchen')) && act('talkto', 'grandma'),
    R25: async () => (await go4(P, 'kitchen')) && pause(9000),
    R26: async () => {
      const who = [E().state.activeChar, K, P, S].find((m) => room(m) !== 'kitchen');
      return who ? go4(who, 'kitchen') : pause(9000);
    },
    R27: async () => (await go4(K, 'kitchen')) && act('pickup', 'plates4'),
    R28: async () => (await go4(P, 'kitchen')) && act('use', 'gchair'),
    R29: async () => (await go4(S, 'kitchen')) && act('pickup', 'partybox'),
    R30: async () => (await go4(P, 'kitchen')) && act('use', 'dropshine'),
    R31: async () => (await go4(S, 'kitchen')) && act('use', any(['pipe4', 'leaf4'])),
    R32: () => pause(9000),
    R33: () => pause(9000),
    ...Object.fromEntries(['R15', 'R17', 'R19', 'R20', 'R21'].map((r) => [r, coach])),
  };
  const ANSWERS_4 = ['Peanut, go UNDER the bed! Please?', 'Toot! (BEHIND the teddy!)', 'Wanda, I need a mouse!', 'Squeak squeak squeak.', "Squeak! (I'm Number Seven.)", 'Squeak. (No. I want your purple ball.)', 'Squeak! (I kick RIGHT!)', 'Squeak! (The purple sausage, please.)', 'Toot! (Grandma! Grandpa is here!)'];
  /** Grandma's questions to Peanut: is it a yes? */
  const YES4 = { 'Is it about Kit?': false, 'Is it about… Grandpa?': true, 'Is Grandpa in India?': false, 'Is he… HERE?': true, 'Is he… ON you?!': true };
  const chapter4 = {
    answer(all) {
      const good = ANSWERS_4.find((c) => all.includes(c));
      if (good) return good;
      if (all.includes('Toot! (Yes.)')) return YES4[[...T.heard()].reverse().find((l) => l in YES4)] ? 'Toot! (Yes.)' : 'Toot toot! (No.)';
      if (all.includes('Wanda') && !F('c4WandaCalled')) return 'Wanda';
      return all.find((c) => /bye|thank|later|nobody/i.test(c)) ?? all[all.length - 1];
    },
    async step() {
      if (F('chapter4Done')) return (await H.be(K)) && act('use', 'stairs');
      const { id } = await T.row();
      if (!ROWS4[id]) throw new Error(`the solver has no step for row ${id}`);
      say(`[${id}]`);
      await ROWS4[id]();
    },
    async check(bad) {
      const e = E(), s = e.state, rs = e.roomScene;
      const all = Object.values(s.chars).flatMap((c) => c.inventory ?? []), n = (i) => all.filter((x) => x === i).length;
      const due = { phone: !F('c4GrandpaLost') || F('c4PhoneFound') ? 1 : 0, [P]: F('c4PeanutFree') ? 0 : 1, xxl: F('c4MatchWon') && !F('c4Grown') ? 1 : 0 };
      for (const [k, v] of Object.entries(due)) if (n(k) !== v) bad.push(`${k}: ${n(k)} of them, not ${v}`);
      if (F('c4MarbleIn') && n('marble')) bad.push('the marble is still held');
      if (s.party.includes(P) !== F('c4PeanutFree') || s.party.includes(S) !== F('c4SevenFree')) bad.push(`the party is ${s.party}`);
      const homes = { [K]: ['bedroom', 'kitchen', 'attic', 'roof'], [P]: ['bedroom', 'kitchen', 'underbed'], [S]: ['bedroom', 'kitchen', 'attic', 'underbed', 'mousetown'] };
      for (const id of s.party) {
        if (!homes[id].includes(room(id))) bad.push(`${id} is in the ${room(id)}`);
        const a = rs.actors.get(id);
        if (!a || room(id) !== s.currentRoom) continue;
        const floor = [[0, 0], [0, 6], [0, -6], [6, 0], [-6, 0]].some(([x, y]) => rs.walkArea.contains({ x: a.x + x, y: a.y + y }));
        if (!floor) bad.push(`${id} is off the floor at ${Math.round(a.x)},${Math.round(a.y)} in the ${s.currentRoom}`);
      }
    },
    music: async (s) => (await mod('c4')).c4Music(s, s.currentRoom),
    /** The parcel's close-up is a picture the player has control in. */
    zoomed: () => F('c4ParcelOpen') && !F('c4GrandpaLost'),
  };

  // Chapter 5 does literally what the game's easy line says.
  const LINE5 = /^(Kit|Peanut|Mrs Twigg|Dad|Number Seven): (use|open|talk to|pick up|give|look at|pull|push) (.+?)(?: (with|to) (.+?))?[.…!]/;
  const VERBS5 = { use: 'use', open: 'open', 'talk to': 'talkto', 'pick up': 'pickup', give: 'give', 'look at': 'lookat', pull: 'pull', push: 'push' };
  const BODY5 = { Kit: K, Peanut: P, 'Mrs Twigg': 'twigg', Dad: 'dad', 'Number Seven': S };
  const fit = (name, wanted) => {
    const n = name.toLowerCase(), w = wanted.toLowerCase().replace(/^the /, '');
    return n === w ? 3 : n.includes(w) || w.includes(n) ? 2 : w.split(' ').some((x) => x.length > 3 && n.includes(x)) ? 1 : 0;
  };
  const best = (list, wanted) => list.map((x) => ({ id: x.id, n: fit(x.name, wanted) })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]?.id ?? null;
  const spotNamed = (wanted) => {
    const s = E().state, shown = E().roomScene.roomDef.hotspots.filter((h) => !h.visible || h.visible(s));
    return best(shown.map((h) => ({ id: h.id, name: typeof h.name === 'function' ? h.name(s) : h.name })), wanted);
  };
  const itemNamed = (wanted, who) => best(inv(who).map((i) => ({ id: i, name: E().items[i].name })), wanted);
  const ANSWERS_5 = ['7-7-7-7', "I'm his friend.", "I'm his family.", "I'm his teacher.", 'Toot.'];
  const chapter5 = {
    answer(all) {
      if (all.includes('Wait!') || all.includes('Pull!')) return E().makeContext().layerObj('giant-open')?.visible ? 'Pull!' : 'Wait!';
      return ANSWERS_5.find((c) => all.includes(c)) ?? any(all);
    },
    async step() {
      const c5 = await mod('c5'), s = E().state, row = c5.c5Row(s);
      if (!row) return s.activeChar === K && has('scarf5') ? H.act('give', 'scarf5', 'c5peanut') : pause(5000);
      const line = typeof row.easy === 'function' ? row.easy(s) : row.easy, m = LINE5.exec(line);
      if (!m) throw new Error(`the hint's line is no order: ${line}`);
      const [, name, doing, what, , onto] = m, who = BODY5[name], verb = VERBS5[doing];
      say(`[${row.id}: ${line}]`);
      if (!s.party.includes(who)) throw new Error(`the hint names ${name}, who is not in the party`);
      if (!(await H.be(who))) return;
      if (!onto) {
        const h = spotNamed(what);
        if (!h) throw new Error(`the hint names "${what}": no such thing in the ${s.currentRoom}`);
        return act(verb, h);
      }
      const item = itemNamed(what, who), other = itemNamed(onto, who), h = spotNamed(onto);
      if (!item) throw new Error(`the hint names the item "${what}", ${name} has ${inv(who)}`);
      if (verb === 'use' && other && other !== item) return H.item(item, other);
      if (!h) throw new Error(`the hint names "${onto}": no such thing in the ${s.currentRoom}`);
      return H.act(verb, item, h);
    },
    async check(bad) {
      const e = E(), s = e.state, rs = e.roomScene, c5 = await mod('c5');
      const all = s.party.flatMap((p) => inv(p).map((i) => [i, p])), held = (i, p) => all.some(([a, b]) => a === i && (!p || b === p));
      for (const p of [K, P, 'twigg', 'dad', S]) if (!s.party.includes(p) && inv(p).length) bad.push(`${p} is not in the party, but holds ${inv(p)}`);
      const due = {
        duster: F('c5Goodbye') ? false : F('c5KitchenAsleep') ? true : null,
        ticket: F('c5Drawer') && !(F('c5In') && room(K) !== 'square') && !F('c5DadSwap'),
        capsule5: F('c5CapsuleOut') && !F('c5CapsuleDown'),
        scarf5: F('c5Back') && !F('c5Scarf'),
      };
      for (const [i, d] of Object.entries(due)) if (d !== null && d !== held(i, K)) bad.push(`${i} ${d ? 'missing' : 'held'} (chapter 5)`);
      const pair = held('cheesepointer', K);
      if (F('c5MiceTold') && !F('c5LeverDone') && !pair && !((held('cheese5', K) || held('cheese5', S)) && held('pointer5', K))) bad.push('the cheese or the pointer is lost');
      if (F('c5Refused') && !F('c5LeverDone') && !held('pointer5', K) && !pair) bad.push('the pointer is lost');
      if ([...c5.partyOf(s)].sort().join() !== [...s.party].sort().join()) bad.push(`the party is ${s.party}, not ${c5.partyOf(s)}`);
      const extras = c5.C5_EXTRAS[s.currentRoom]?.(s) ?? [];
      for (const x of extras) {
        const a = rs.actors.get(x.id);
        if (!s.party.includes(x.id) && (!a || a.x < -50 || !a.sprite.visible || a.sprite.alpha < 0.9)) bad.push(`${x.id} is missing in the ${s.currentRoom}`);
      }
      for (const [id, a] of rs.actors) {
        if (![K, P, 'twigg', 'dad', S].includes(id) || s.party.includes(id) || extras.some((x) => x.id === id)) continue;
        if (a.x > -100 && a.sprite.visible && a.def.textureSet !== 'voice') bad.push(`${id} is in the ${s.currentRoom} uninvited`);
      }
      const badges = [...rs.actors].filter(([id, a]) => s.party.includes(id) && a.badge?.visible && a.badge.active !== false).map(([id]) => id);
      if (!c5.swapped(s) && badges.length) bad.push(`badges without a swap: ${badges}`);
    },
    // (The drop on the capsule stops the music on purpose until Peanut's mum asks.)
    music: async (s) => (F('c5CapsuleDown') && !window.__audio.currentMusic ? undefined : (await mod('c5')).c5Music(s, s.currentRoom)),
  };
  const CHAPTERS = { 1: chapter1, 2: chapter2, 3: chapter3, 4: chapter4, 5: chapter5 };

  /** What must hold whenever the player has control: the list of what does not. */
  H.check = async () => {
    const e = E(), s = e.state, rs = e.roomScene, bad = [], ch = CHAPTERS[H.chapter()], cam = rs.cameras.main;
    const all = s.party.flatMap((p) => inv(p));
    if (new Set(all).size !== all.length) bad.push(`an item twice: ${all}`);
    for (const i of all) if (!e.items[i]) bad.push(`no such item: ${i}`);
    if (rs.roomDef.id !== s.currentRoom) bad.push(`the ${rs.roomDef.id} is shown, not the ${s.currentRoom}`);
    if (!s.party.includes(s.activeChar)) bad.push(`${s.activeChar} is not in the party ${s.party}`);
    for (const id of s.party) {
      const a = rs.actors.get(id);
      if (room(id) !== s.currentRoom) {
        if (a?.sprite.visible && a.x > -50 && s.party.length > 1) bad.push(`${id} is seen in the ${s.currentRoom}, but is in the ${room(id)}`);
      } else if (!a || !a.sprite.visible || a.sprite.alpha < 0.99) bad.push(`${id} is not to be seen in the ${s.currentRoom} (${a ? `at ${Math.round(a.x)},${Math.round(a.y)}, alpha ${a.sprite.alpha}, visible ${a.sprite.visible}` : 'no actor'})`);
      else if (Math.abs(a.sprite.angle) > 1) bad.push(`${id} is tilted`);
    }
    const me = rs.actors.get(s.activeChar), view = cam.worldView;
    if (me && (me.x < view.x - 5 || me.x > view.right + 5)) bad.push(`${s.activeChar} is out of the picture (${Math.round(me.x)}, view ${Math.round(view.x)} to ${Math.round(view.right)})`);
    if (rs.cameraReleased) bad.push('the camera was not given back');
    if (Math.abs(cam.zoom - 1) > 0.01 && !ch.zoomed?.()) bad.push(`the camera is zoomed (${cam.zoom})`);
    const mute = [...new Set([...(e.glossMisses ?? []), ...[...T.lines(), ...T.toasts()].filter((l) => l.noGerman && l.text !== '▼').map((l) => l.text)])];
    if (mute.length) bad.push(`no German for: ${mute.join(' | ')}`);
    const music = await ch.music?.(s), d = window.__audio.debug(), now = d.pending ?? d.currentMusic ?? null;
    if (music !== undefined && (music ?? null) !== now) bad.push(`the music is ${now}, not ${music}`);
    await ch.check(bad);
    return bad;
  };
  /** The checks, once at rest; what is wrong for a moment only does not count. */
  H.look = async () => {
    if (!T.settled() || T.fading()) return;
    const s = E().state, bad = await H.check();
    if (!bad.length) return;
    await T.wait(500);
    if (!T.settled() || T.fading() || E().state !== s) return;
    const still = await H.check();
    for (const b of bad) {
      if (!still.includes(b) || H.seen.has(b)) continue;
      H.seen.add(b);
      say(`!! ${b}`);
      H.bad.push({ what: b, after: H.log.slice(-12) });
    }
  };

  /** Play on until chapter `n` is finished. */
  H.solve = async (n) => {
    H.sigs = [];
    let same = 0, last = null, since = 0, error = '';
    for (let steps = 0; ; ) {
      if ((await H.rest(500)) === 'choices') {
        await H.answer();
        continue;
      }
      if (H.done(n)) return { steps };
      await H.look();
      const sig = H.sig();
      if (sig !== last) (last = sig), (same = 0), (since = T.now()), (error = '');
      else if (++same > 8 && T.now() - since > 240000) throw new Error(`DEAD END: ${same} tries and nothing changes: ${error || H.log.at(-1)} — ${H.where()} ${H.short()}`);
      if (++steps > 400) throw new Error(`DEAD END: 400 steps and chapter ${n} is not finished — ${H.where()} ${H.short()}`);
      // (Once for each state: a load gives a turn or the wait for the bus again
      //  from its start, so loading over and over would never see its end.)
      if (H.mode === 'load' && same === 0 && E().canSaveOrLoadNow) await H.saveLoad();
      try {
        await CHAPTERS[H.chapter()].step();
      } catch (e) {
        // (A scene that starts by itself may come between two clicks: try again.)
        error = e.message;
        say(`  ? ${error}`);
        await T.wait(500);
      }
    }
  };
  /** Quick save and quick load at the first moment the game allows it. */
  H.saveLoad = async () => {
    const e = E(), s = e.state;
    T.key('F5');
    await T.wait(100);
    T.key('F9');
    if (!(await T.until(() => e.state !== s, { ms: 3000 }))) return; // (a scene came first)
    say('  F5 F9');
    await H.rest(300);
  };

  const EXITS = ['door', 'ladder', 'hatch', 'stairs', 'frontdoor', 'steps', 'bus', 'classroomdoor', 'yarddoor', 'underbed', 'mousehole', 'out', 'hole', 'tunnel', 'lift', 'atticstairs', 'mousetown'];
  /** Refusals of the clicking helpers that only say the target or the moment was gone. */
  const GONE = /no hotspot|not on screen|nothing to click|no moment|could not bring|took no click|not taken in hand|in the inventory|never took the click|could not select|never happened|no choice|no portrait|not to be clicked|not in the party|is the active member|no way for|no step for|walk towards|the hint|no goal row|not in the attic/;
  /** One thing the wild player does. */
  H.wild1 = async (pStep) => {
    const e = E(), s = e.state, items = [...s.inventory], ids = spots(), verbs = [...e.uiScene.verbTexts.keys()], mates = s.party.filter((p) => p !== s.activeChar);
    if (chance(pStep)) {
      say('(a needed step)');
      return CHAPTERS[H.chapter()].step();
    }
    const x = rnd(), exits = EXITS.filter((h) => ids.includes(h)), at = s.currentRoom;
    if (x < 0.1 && exits.length) return act('use', any(exits));
    if (x < 0.36) return act(any(verbs), any(ids));
    if (x < 0.56 && items.length) return H.act(chance(0.65) ? 'use' : 'give', any(items), any(ids));
    if (x < 0.62 && items.length) return H.item(any(items), any(items));
    if (x < 0.66 && items.length) return H.item(any(items), null, any(verbs));
    if (x < 0.75 && mates.length) {
      const id = any(mates), by = any(['key', 'portrait', 'room']);
      say(`${at}: be ${id} (${by})`);
      if (by !== 'room') await T.switchTo(id, { by, quiet: 0 });
      else {
        const p = T.mateSpot(id);
        if (p?.onScreen) T.tap(p.sx, p.sy);
      }
      if (chance(0.25)) await H.meddle();
      return;
    }
    if (x < 0.77 && mates.length) {
      say(`${at}: the own picture`);
      const p = T.strip().members.find((m) => m.active);
      if (p) T.tap(p.center.x, p.center.y);
      return;
    }
    if (x < 0.83) {
      const px = 20 + rnd() * 920, py = 280 + rnd() * 160;
      say(`${at}: click ${Math.round(px)},${Math.round(py)}`);
      T.tap(px, py);
      await T.frame();
      if (chance(0.4)) await H.meddle();
      return;
    }
    if (x < 0.87) return pause(3000 + rnd() * 22000);
    if (x < 0.9) return say(`${at}: F5`), T.key('F5'), T.wait(300);
    if (x < 0.93) return say(`${at}: F9`), T.key('F9'), T.wait(600);
    if (x < 0.94) return say(`${at}: G`), T.key('g'), T.wait(200);
    if (x < 0.955) return say(`${at}: the menu`), menu(500 + rnd() * 2000);
    if (x < 0.965) return void ((H.ask = 'reload'), say(`${at}: reload`));
    if (x < 0.98) {
      const v = any(verbs);
      say(`${at}: "${v}" and wait`);
      await T.verb(v);
      if (items.length && chance(0.5)) await T.slot(any(items));
      return T.wait(rnd() * 9000);
    }
    say(`${at}: clicks everywhere`);
    for (let i = 0; i < 8; i++) {
      T.tap(20 + rnd() * 740, 60 + rnd() * 520);
      await T.wait(60 + rnd() * 300);
    }
  };
  /** Up to `n` wild actions, each played out (dialogs answered at random, in
   *  the end sensibly) and checked. Stops early when chapter `goal` is
   *  finished or when the player closes the tab (`ask`: the suite does it).
   *  Returns { did, ask, a (the dice, to go on with after a reload) }. */
  H.wild = async (n, pStep, goal) => {
    H.mode = 'wild';
    let did = 0;
    while (did < n && !H.done(goal)) {
      H.ask = null;
      did++;
      try {
        await H.wild1(pStep);
      } catch (e) {
        if (!GONE.test(e.message)) throw e;
        say(`  ? ${e.message}`);
      }
      for (let k = 0; !H.ask; k++) {
        if ((await H.rest(100 + rnd() * 700, { esc: chance(0.2) })) === 'idle') break;
        if (k > 60) throw new Error(`HANG: a dialog without an end: ${H.where()}`);
        try {
          await H.answer(k > 8);
        } catch (e) {
          if (!GONE.test(e.message)) throw e;
          say(`  ? ${e.message}`);
        }
        if (chance(0.12)) await H.meddle();
      }
      if (H.ask) break;
      await H.look();
    }
    H.mode = null;
    return { did, ask: H.ask ?? null, a: H.a };
  };
}
