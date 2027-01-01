import { chromium } from 'playwright';
import { makeSettle } from './helpers.mjs';

// The start page (the page without ?game=): two cards with a picture, one per
// adventure, and a small link to the demo. It loads no game and no engine; a
// click anywhere on a card opens that game, whose title screen leads back (to
// another page's list of games with its ?from=).

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOT = process.env.SHOT_DIR ?? '.';
const url = (params = {}) => {
  const u = new URL(BASE);
  u.search = '';
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const check = (label, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`); if (!ok) process.exitCode = 1; };

const startShown = () => page.locator('#start').isVisible();
/** Wait for the game's title screen (true), or give up (false). */
const titleUp = () => page.waitForFunction(() => window.__engine?.events && window.__engine.startRoom && document.querySelector('canvas'), null, { timeout: 60000 }).then(() => page.waitForTimeout(2500)).then(() => true, () => false);
const click = async (x, y) => {
  const box = await page.locator('canvas').boundingBox();
  await page.mouse.click(box.x + (x / 960) * box.width, box.y + (y / 600) * box.height);
};
const startRoom = () => page.evaluate(() => window.__engine.startRoom);

// --- the page itself
const requests = [];
page.on('request', (r) => requests.push(r.url()));
await page.goto(url(), { waitUntil: 'networkidle' });
check('without ?game= the start page is shown', await startShown());
check('it starts no game', !(await page.locator('canvas').count()) && (await page.evaluate(() => window.__engine === undefined)));
const heavy = requests.filter((r) => /phaser|\/src\/(engine|goa|english|game)\//.test(r));
check('it loads neither the engine nor a game', heavy.length === 0, heavy.slice(0, 3).join(' '));
check('two cards: the English game and the adventure', (await page.locator('.game h2').allTextContents()).join('|') === 'Just Add Water!|Folge dem Bass');
check('each card has its picture', await page.locator('.game img').evaluateAll((imgs) => imgs.length === 2 && imgs.every((i) => i.complete && i.naturalWidth === 960 && i.naturalHeight === 450 && i.alt)));
await page.screenshot({ path: `${SHOT}/start-01-desktop.png`, fullPage: true });
await page.setViewportSize({ width: 360, height: 640 });
check('on a phone nothing sticks out sideways, and the page scrolls', await page.evaluate(() => {
  const d = document.documentElement;
  window.scrollTo(0, 1e6);
  return d.scrollWidth <= innerWidth && scrollY > 0;
}));
await page.screenshot({ path: `${SHOT}/start-02-phone.png`, fullPage: true });
await page.setViewportSize({ width: 1000, height: 640 });

// --- the picture opens the game too, not only the button
await page.locator('.game', { hasText: 'Just Add Water!' }).locator('img').click({ force: true });
await page.waitForURL(/game=english/);
check('a click on the English card opens the English game', (await titleUp()) && (await startRoom()) === 'bedroom');
check('the start page is gone there, the tab carries the game\'s name', !(await startShown()) && (await page.title()) === 'Just Add Water!');

// --- the title's link leads back, the browser's Back into the game again
await click(100, 36); // < ALL GAMES
await page.waitForURL((u) => !u.searchParams.has('game'), { timeout: 15000 });
check('the title\'s ALL GAMES leads back to the start page', await startShown());
await page.goBack();
await titleUp();
await click(480, 442); // > NEW GAME <
await page.waitForFunction(() => window.__engine.state.currentRoom === 'bedroom', null, { timeout: 30000 }).catch(() => {});
check('Back from there: the title still starts the game', (await page.evaluate(() => window.__engine.state.currentRoom)) === 'bedroom');
await makeSettle(page, { interval: 200 })();

await page.goto(url());
await page.locator('.game', { hasText: 'Folge dem Bass' }).getByRole('link').click();
await page.waitForURL(/game=goa/);
check('the other card opens the adventure', (await titleUp()) && (await startRoom()) === 'kueche');
await page.screenshot({ path: `${SHOT}/start-03-title.png` });
await page.goto(url());
check('a game played before does not hide the start page', await startShown());
await page.locator('footer a[href^="?game=demo"]').click();
await page.waitForURL(/game=demo/);
check('the small link opens the demo', (await titleUp()) && (await startRoom()) === 'lab');

// --- a card on another page (?from=): the title leads back there
const LERNSPIELE = 'https://timosachsenberg.github.io/Lernspiele/';
await page.route(`${LERNSPIELE}**`, (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Lernspiele</h1>' })); // (not the real page: no network needed)
await page.goto(url({ game: 'english', from: 'lernspiele' }));
await titleUp();
await click(100, 36); // < ALL GAMES
await page.waitForURL(LERNSPIELE, { timeout: 15000 }).catch(() => {});
check('a player from the Lernspiele page gets back there, not to the start page', page.url() === LERNSPIELE, page.url());
await page.goto(url({ game: 'english', from: 'https://example.com/' }));
await titleUp();
await click(100, 36);
await page.waitForURL((u) => !u.searchParams.has('game'), { timeout: 15000 }).catch(() => {});
check('any other ?from= leads to the start page', new URL(page.url()).origin === new URL(BASE).origin && (await startShown()), page.url());

// --- odd addresses
await page.goto(url({ game: 'nosuchgame' }));
await page.locator('#start').waitFor({ timeout: 10000 }).catch(() => {});
check('an unknown game shows the start page', (await startShown()) && !(await page.locator('canvas').count()));
await page.goto(url({ dev: '', renderer: 'canvas' }));
await page.waitForFunction(() => document.querySelector('.play').search.includes('renderer'), null, { timeout: 10000 }).catch(() => {});
const links = await page.locator('a[href*="game="]').evaluateAll((as) => as.map((a) => new URL(a.href).searchParams).map((q) => [q.get('game'), q.get('dev'), q.get('renderer')].join('/')));
check('the page\'s other parameters go along into the game', links.join(' ') === 'english//canvas goa//canvas demo//canvas', links.join(' '));

console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 8).join('\n') : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
