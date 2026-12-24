import { defineConfig, type Plugin } from 'vite';

/**
 * For the test runner (tests/run-all.mjs sets E2E): a page that loses its
 * connection to the dev server for a moment stays as it is. Vite's client
 * would reload it, in the middle of a test (seen on a busy CI machine).
 */
const noReloadOnLostConnection = (): Plugin => ({
  name: 'no-reload-on-lost-connection',
  transform(code, id) {
    if (!id.includes('vite/dist/client/client.mjs')) return;
    const kept = code.replace(/(await waitForSuccessfulPing\([^;]*\);\s*)location\.reload\(\);/, "$1console.info('[e2e] connection lost: the page stays');");
    if (kept === code) this.warn("Vite's client has changed: a page may reload when its connection drops");
    return kept;
  },
});

export default defineConfig({
  base: './',
  server: { port: 5173 },
  plugins: process.env.E2E ? [noReloadOnLostConnection()] : [],
});
