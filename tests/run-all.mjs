/**
 * End-to-end test runner: starts a Vite dev server (the suites need the
 * dev-only `window.__engine` / `window.__audio` debug hooks), then runs
 * every suite sequentially against it and prints a summary.
 *
 * Usage:  npm test          (all suites)
 *         node tests/run-all.mjs verify-ink playthrough   (a subset)
 *         node tests/run-all.mjs '!verify-chapter'        (all but those)
 *
 * Requires: `npm i` (playwright is a devDependency) and a one-time
 * `npx playwright install chromium`.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const PORT = process.env.TEST_PORT ?? '5199';
const BASE = `http://localhost:${PORT}`;

// Ordered roughly fast → slow.
const ALL_SUITES = [
  'verify-title.mjs',
  'verify-start.mjs',
  'smoke.mjs',
  'verify-goa.mjs',
  'verify-hoelderlin.mjs',
  'verify-renderer.mjs',
  'verify-continue.mjs',
  'verify-slotmgmt.mjs',
  'verify-options.mjs',
  'verify-slots.mjs',
  'verify-layers.mjs',
  'verify-png.mjs',
  'verify-svg.mjs',
  'verify-lazyload.mjs',
  'verify-audio.mjs',
  'verify-ink.mjs',
  'verify-npc.mjs',
  'verify-multichar.mjs',
  'verify-forest.mjs',
  'verify-commentary.mjs',
  'verify-triggers.mjs',
  'verify-qol.mjs',
  'verify-dev.mjs',
  'verify-clipping.mjs',
  'verify-speech.mjs',
  'verify-textlayout.mjs',
  'verify-scroll.mjs',
  'playthrough.mjs',
  'verify-outdoor.mjs',
  'verify-english.mjs',
  'verify-moves.mjs',
  'verify-deadends.mjs',
  'verify-chapter2.mjs',
  'verify-chapter3.mjs',
  'verify-chapter4.mjs',
  'verify-chapter5.mjs',
];

// Name parts: the suites that contain one of them (all without any), less
// those that contain one given with a leading '!'.
const args = process.argv.slice(2);
const without = args.filter((f) => f.startsWith('!')).map((f) => f.slice(1));
const only = args.filter((f) => !f.startsWith('!'));
const suites = ALL_SUITES.filter(
  (s) => (only.length === 0 || only.some((f) => s.includes(f))) && !without.some((f) => s.includes(f))
);
if (suites.length === 0) {
  console.error(`no suites match: ${args.join(', ')}`);
  process.exit(1);
}

const shots = path.join(here, 'screenshots');
mkdirSync(shots, { recursive: true });

// A server left on the port would answer in place of ours, with whatever
// tree it serves: refuse rather than test the wrong code.
const busy = await fetch(BASE).then(() => true, () => false);
if (busy) {
  console.error(`Port ${PORT} is already in use: stop that server or set TEST_PORT.`);
  process.exit(1);
}

console.log(`Starting dev server on :${PORT} …`);
// Vite itself, not through npx: killing an npx wrapper leaves its Vite
// running (and holding the port) after the run.
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', PORT, '--strictPort'], {
  cwd: root,
  stdio: 'ignore',
  env: { ...process.env, E2E: '1' }, // no reload when a page's connection drops (vite.config.ts)
});

const up = await (async () => {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
})();
if (!up) {
  server.kill();
  console.error('Dev server failed to start.');
  process.exit(1);
}

const results = [];
for (const suite of suites) {
  console.log(`\n━━━ ${suite} ━━━`);
  const started = Date.now();
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(here, suite)], {
      stdio: 'inherit',
      // Suites target the engine demo; verify-goa switches to the adventure.
      env: { ...process.env, BASE_URL: `${BASE}/?game=demo`, SHOT_DIR: shots },
    });
    child.on('close', resolve);
  });
  results.push({ suite, ok: code === 0, secs: Math.round((Date.now() - started) / 1000) });
}

server.kill();

console.log('\n════════ summary ════════');
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.suite}  (${r.secs}s)`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? `\nAll ${results.length} suites passed.` : `\n${failed} suite(s) FAILED.`);
process.exit(failed === 0 ? 0 : 1);
