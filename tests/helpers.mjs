/**
 * Helpers shared by the e2e suites (each suite is a plain Node + Playwright
 * script; this file is not one and is not listed in run-all.mjs).
 *
 * They drive the game through the dev-only `window.__engine` hook.
 */

import { readFileSync } from 'node:fs';
import os from 'node:os';

/** Bytes a tab of the English game needs at its peak (about 1.1 GB measured, plus room for a scene). */
const TAB_BYTES = 1.25e9;
/** Bytes kept free for the browser's own processes, the dev server and Node. */
const RESERVE_BYTES = 2e9;

/**
 * The memory this process may use: the machine's, or less where a cgroup caps
 * it (v2 `memory.max` or v1 `memory.limit_in_bytes`, on its own group and the
 * groups above it).
 */
export function memoryLimit() {
  let limit = os.totalmem();
  try {
    for (const line of readFileSync('/proc/self/cgroup', 'utf8').split('\n')) {
      const [, ctrl, path] = line.split(':');
      if (path === undefined || !(ctrl === '' || ctrl.split(',').includes('memory'))) continue;
      const root = ctrl === '' ? '/sys/fs/cgroup' : '/sys/fs/cgroup/memory';
      const file = ctrl === '' ? 'memory.max' : 'memory.limit_in_bytes';
      for (let dir = path; ; dir = dir.slice(0, dir.lastIndexOf('/')) || '/') {
        try {
          const v = Number(readFileSync(`${root}${dir === '/' ? '' : dir}/${file}`, 'utf8').trim());
          if (Number.isFinite(v) && v > 0) limit = Math.min(limit, v);
        } catch {
          // no such file at this level (or `max`): no cap here
        }
        if (dir === '/') break;
      }
    }
  } catch {
    // not Linux: the machine's memory
  }
  return limit;
}

/**
 * How many tabs of the game a suite runs side by side: `env` (e.g.
 * `C3_PARALLEL`) if set, else as many as the memory holds (`memoryLimit`,
 * less a reserve, at `TAB_BYTES` a tab) — at least 2, at most `jobs`. A tab
 * over the limit is killed by the kernel and the suite fails with a crashed
 * tab, so the count follows the memory, not the number of jobs.
 */
export function tabLimit(jobs, env) {
  const set = Number(process.env[env]);
  if (set > 0) return Math.min(jobs, Math.floor(set));
  const fit = Math.floor((memoryLimit() - RESERVE_BYTES) / TAB_BYTES);
  const n = Math.max(1, Math.min(jobs, Math.max(2, fit)));
  console.log(`  (${n} of ${jobs} jobs at a time: ${(memoryLimit() / 1e9).toFixed(1)} GB of memory; ${env}=<n> sets it)`);
  return n;
}

/**
 * Dismiss the speech line that is showing — what a click on the room does
 * while a line is up, but without the click. A real click that lands just
 * after the line ended is a click on the room: it walks the player off or
 * triggers whatever hotspot is there, and the suite then waits for something
 * that never comes. Deciding and skipping happen in one step inside the page,
 * so there is no such gap.
 *
 * Does nothing unless a line can be skipped; an auto-walk is never cancelled.
 * (That a real click skips a line is checked once, in verify-qol.mjs.)
 */
export const skipLine = (page) => page.evaluate(() => {
  const e = window.__engine;
  if (e.busy && !e.interruptible) e.events.emit('skipLine');
});

/**
 * Wait until a real click would act (engine.clickMayAct): dialog choices
 * take no click in their first 0.3 s, nor does anything in the 0.3 s after
 * a scene's or a dialog's line went by itself or a choice was picked — such
 * a click is used up, as one meant for what was there before. Call it before
 * a real click on choices that have just come up (a player reads them
 * first). Returns false if it waited `timeout` ms in vain.
 */
export async function untilClickMayAct(page, timeout = 3000) {
  for (let waited = 0; waited < timeout; waited += 50) {
    if (await page.evaluate(() => window.__engine.clickMayAct)) return true;
    await page.waitForTimeout(50);
  }
  return false;
}

/**
 * Build a suite's `settle()`: wait until the running interaction, cutscene or
 * dialog has finished, skipping speech lines on the way (see `skipLine`), and
 * a real click would act again (see `untilClickMayAct`).
 * Throws when nothing settles in time.
 *
 *   const settle = makeSettle(page);
 *   await click(880, 220); await settle();
 *
 * Options:
 *   stopAtChoices  also return when a dialog waits for a choice (default: a
 *                  dialog has to end; pick its choices yourself, see below)
 *   interval       ms between polls (250)
 *   timeout        ms before giving up (60000)
 *
 * `settle(watch)` calls `await watch()` before every poll — to sample
 * something while a scene plays.
 */
export function makeSettle(page, { stopAtChoices = false, interval = 250, timeout = 60000 } = {}) {
  return async (watch) => {
    let st = null;
    for (let waited = 0; waited < timeout; waited += interval) {
      if (watch) await watch();
      st = await page.evaluate((stopAtChoices) => {
        const e = window.__engine;
        const st = { busy: e.busy, interruptible: e.interruptible, dialog: e.dialogMode, choices: e.choicesShowing, room: e.state.currentRoom };
        const settled = ((!st.busy && !st.dialog) || (stopAtChoices && st.choices)) && e.clickMayAct;
        if (!settled && st.busy && !st.interruptible) e.events.emit('skipLine');
        return { ...st, settled };
      }, stopAtChoices);
      if (st.settled) return;
      await page.waitForTimeout(interval);
    }
    // A picture of where it hung, next to the suites' own screenshots.
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/settle-timeout.png` }).catch(() => {});
    throw new Error('settle() timed out: ' + JSON.stringify(st));
  };
}
