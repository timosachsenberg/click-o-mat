import { Layer, type RoomDef } from '../../engine/types';
import { INK, rect } from '../../game/art/toon';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { devScene } from '../dev';

// PLACEHOLDER — replaced by the real room (see the design spec, section 2).

const W = 960;

const room: RoomDef = {
  id: 'bedroom',
  name: t("Kit's bedroom", "Kits Zimmer"),
  size: { w: W, h: 450 },
  layers: [
    {
      id: 'backdrop',
      depth: Layer.BEHIND,
      w: W,
      h: 450,
      svg:
        `<rect width="${W}" height="450" fill="#3f8f8a"/>` +
        `<rect y="330" width="${W}" height="120" fill="#8a6a4a"/>` +
        `<text x="40" y="80" font-size="40" font-family="sans-serif" fill="#1e1424">BEDROOM (placeholder)</text>`,
    },
  ],
  walkArea: [
    { x: 20, y: 340 },
    { x: W - 20, y: 340 },
    { x: W - 10, y: 445 },
    { x: 10, y: 445 },
  ],
  scaling: { yTop: 340, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },
  entries: {
    start: { x: 230, y: 405, facing: 'down' },
    door: { x: 880, y: 405, facing: 'left' },
  },
  actors: [
    { id: 'mouse', x: 275, y: 340 },
    { id: 'peanut', x: 520, y: 420 },
    { id: 'peanutcat', x: 640, y: 430 },
  ],
  music: 'home',
  hotspots: [
    {
      id: 'door',
      name: t('door', 'Tür'),
      rect: { x: 870, y: 140, w: 90, h: 260 },
      walkTo: { x: 880, y: 405 },
      defaultVerb: 'use',
      on: {
        use: (ctx) => ctx.goToRoom('kitchen', 'stairs'),
        open: (ctx) => ctx.goToRoom('kitchen', 'stairs'),
      },
    },
  ],
};

export const BEDROOM: RoomModule = {
  room,
  items: {
    phone: {
      id: 'phone',
      name: t('mobile phone', 'Handy'),
      icon: 'icon-phone',
      lookAt: t('My mobile phone. No calls. No messages.', 'Mein Handy. Keine Anrufe. Keine Nachrichten.'),
      use: t('Who can I phone? Grandpa is in India.', 'Wen kann ich anrufen? Opa ist in Indien.'),
    },
  },
  icons: [{ key: 'icon-phone', width: 64, height: 48, svg: rect(22, 6, 20, 36, { fill: '#3a3a4a', stroke: INK, sw: 2 }, 4) }],
  devScenes: [devScene('bedroom', 'Bedroom (placeholder)', 'bedroom', 'start')],
};
