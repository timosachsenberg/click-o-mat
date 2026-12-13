import { Layer, type RoomDef } from '../../engine/types';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { devScene } from '../dev';

// PLACEHOLDER — replaced by the real room (see the design spec, section 2).

const W = 1280;

const room: RoomDef = {
  id: 'kitchen',
  name: t("the kitchen", "die Küche"),
  size: { w: W, h: 450 },
  layers: [
    {
      id: 'backdrop',
      depth: Layer.BEHIND,
      w: W,
      h: 450,
      svg:
        `<rect width="${W}" height="450" fill="#f2c94c"/>` +
        `<rect y="335" width="${W}" height="115" fill="#8a6a4a"/>` +
        `<text x="40" y="80" font-size="40" font-family="sans-serif" fill="#1e1424">KITCHEN (placeholder)</text>`,
    },
  ],
  walkArea: [
    { x: 20, y: 345 },
    { x: W - 20, y: 345 },
    { x: W - 10, y: 445 },
    { x: 10, y: 445 },
  ],
  scaling: { yTop: 345, scaleTop: 0.92, yBottom: 445, scaleBottom: 1.12 },
  entries: {
    stairs: { x: 130, y: 410, facing: 'right' },
    frontdoor: { x: 1180, y: 410, facing: 'left' },
  },
  actors: [
    { id: 'grandma', x: 700, y: 410 },
  ],
  music: 'home',
  hotspots: [
    {
      id: 'stairs',
      name: t('stairs', 'Treppe'),
      rect: { x: 0, y: 120, w: 160, h: 280 },
      walkTo: { x: 130, y: 410 },
      defaultVerb: 'use',
      on: {
        use: (ctx) => ctx.goToRoom('bedroom', 'door'),
        open: (ctx) => ctx.goToRoom('bedroom', 'door'),
      },
    },
    {
      id: 'frontdoor',
      name: t('front door', 'Haustür'),
      rect: { x: 1160, y: 150, w: 90, h: 250 },
      walkTo: { x: 1180, y: 410 },
      defaultVerb: 'use',
      on: {
        use: (ctx) => ctx.goToRoom('market', 'home'),
        open: (ctx) => ctx.goToRoom('market', 'home'),
      },
    },
  ],
};

export const KITCHEN: RoomModule = {
  room,
  devScenes: [devScene('kitchen', 'Kitchen (placeholder)', 'kitchen', 'stairs')],
};
