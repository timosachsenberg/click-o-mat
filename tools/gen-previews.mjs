/**
 * Regenerates the start page's pictures of the games (public/vorschau/): the
 * room picture of a developer scene, without the UI. Run it again when the
 * art of such a room changes, or change the scene here.
 *
 * Usage:  node tools/gen-previews.mjs
 * Requires playwright (devDependency) + `npx playwright install chromium`.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';

const OUT = process.env.OUT ?? 'public/vorschau';

/** `scene`: a developer scene's id; `player`: where to put the player, if not at its entry. */
const PREVIEWS = [
  { file: 'english.jpg', game: 'english', scene: 'c2-canal' },
  { file: 'goa.jpg', game: 'goa', scene: 'neckar', player: { x: 330, y: 428, facing: 'right' } },
];

// (No hot reload: a page that reloads halfway loses its scene.)
const vite = await createServer({ server: { port: 5190, hmr: false, watch: null }, logLevel: 'error' });
await vite.listen();
const base = vite.resolvedUrls.local[0];
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

const shoot = async ({ file, game, scene, player }) => {
  // The canvas at its own size: the room is its top 450 pixels.
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  await page.goto(`${base}?game=${game}&dev=${scene}`, { timeout: 60000 });
  await page.waitForFunction(() => window.__engine?.events && document.querySelector('canvas'), null, { timeout: 60000 });
  const roomUp = () => page.evaluate(() => !!window.__engine.roomScene?.roomDef);
  for (let i = 0; i < 20 && !(await roomUp()); i++) {
    await page.mouse.click(480, 300); // the title's NEW GAME
    await page.waitForTimeout(1000);
  }
  for (let i = 0; i < 60 && (await page.evaluate(() => window.__engine.busy)); i++) {
    await page.keyboard.press('Escape'); // the scene's opening
    await page.waitForTimeout(250);
  }
  await page.evaluate((p) => {
    const e = window.__engine;
    if (p) e.makeContext().place('player', p.x, p.y, p.facing);
    e.uiScene.scene.setVisible(false);
    e.roomScene.stopAmbients(); // nobody says anything in the picture
    e.events.emit('skipLine');
  }, player ?? null);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 960, height: 450 } });
  console.log(`${OUT}/${file}`);
};

await Promise.all(PREVIEWS.map(shoot));
await browser.close();
await vite.close();
