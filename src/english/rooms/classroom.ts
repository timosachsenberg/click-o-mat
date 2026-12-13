import { Layer, type RoomDef } from '../../engine/types';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { devScene } from '../dev';

// PLACEHOLDER — replaced by the real room (see the design spec, section 2).

const W = 960;

const room: RoomDef = {
  id: 'classroom',
  name: t("Mrs Twigg's classroom", "Frau Twiggs Klassenzimmer"),
  size: { w: W, h: 450 },
  layers: [
    {
      id: 'backdrop',
      depth: Layer.BEHIND,
      w: W,
      h: 450,
      svg:
        `<rect width="${W}" height="450" fill="#efe2c4"/>` +
        `<rect y="370" width="${W}" height="80" fill="#8a6a4a"/>` +
        `<text x="40" y="80" font-size="40" font-family="sans-serif" fill="#1e1424">CLASSROOM (placeholder)</text>`,
    },
  ],
  walkArea: [
    { x: 20, y: 380 },
    { x: W - 20, y: 380 },
    { x: W - 10, y: 445 },
    { x: 10, y: 445 },
  ],
  scaling: { yTop: 380, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },
  entries: {
    door: { x: 70, y: 410, facing: 'right' },
  },
  actors: [
    { id: 'twigg', x: 300, y: 400 },
  ],
  music: 'school',
  hotspots: [
    {
      id: 'door',
      name: t('door', 'Tür'),
      rect: { x: 0, y: 140, w: 110, h: 260 },
      walkTo: { x: 70, y: 410 },
      defaultVerb: 'use',
      on: {
        use: (ctx) => ctx.goToRoom('canteen', 'corridor'),
        open: (ctx) => ctx.goToRoom('canteen', 'corridor'),
      },
    },
  ],
};

export const CLASSROOM: RoomModule = {
  room,
  devScenes: [devScene('classroom', 'Classroom (placeholder)', 'classroom', 'door')],
};
