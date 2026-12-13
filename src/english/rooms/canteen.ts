import { Layer, type RoomDef } from '../../engine/types';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { devScene } from '../dev';

// PLACEHOLDER — replaced by the real room (see the design spec, section 2).

const W = 960;

const room: RoomDef = {
  id: 'canteen',
  name: t("the school canteen", "die Schulkantine"),
  size: { w: W, h: 450 },
  layers: [
    {
      id: 'backdrop',
      depth: Layer.BEHIND,
      w: W,
      h: 450,
      svg:
        `<rect width="${W}" height="450" fill="#cfe8d5"/>` +
        `<rect y="340" width="${W}" height="110" fill="#8a6a4a"/>` +
        `<text x="40" y="80" font-size="40" font-family="sans-serif" fill="#1e1424">CANTEEN (placeholder)</text>`,
    },
  ],
  walkArea: [
    { x: 20, y: 350 },
    { x: W - 20, y: 350 },
    { x: W - 10, y: 445 },
    { x: 10, y: 445 },
  ],
  scaling: { yTop: 350, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },
  entries: {
    yard: { x: 90, y: 405, facing: 'right' },
    corridor: { x: 880, y: 410, facing: 'left' },
  },
  actors: [
    { id: 'dollop', x: 250, y: 400 },
    { id: 'wanda', x: 560, y: 400 },
  ],
  music: 'school',
  hotspots: [
    {
      id: 'classroomdoor',
      name: t('classroom door', 'Tür zum Klassenzimmer'),
      rect: { x: 860, y: 140, w: 90, h: 260 },
      walkTo: { x: 880, y: 410 },
      defaultVerb: 'use',
      on: {
        use: (ctx) => ctx.goToRoom('classroom', 'door'),
        open: (ctx) => ctx.goToRoom('classroom', 'door'),
      },
    },
  ],
};

export const CANTEEN: RoomModule = {
  room,
  devScenes: [devScene('canteen', 'Canteen (placeholder)', 'canteen', 'yard')],
};
