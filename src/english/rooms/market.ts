import { Layer, type RoomDef } from '../../engine/types';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { devScene } from '../dev';

// PLACEHOLDER — replaced by the real room (see the design spec, section 2).

const W = 1600;

const room: RoomDef = {
  id: 'market',
  name: t("Crumpet Street Market", "Crumpet-Street-Markt"),
  size: { w: W, h: 450 },
  layers: [
    {
      id: 'backdrop',
      depth: Layer.BEHIND,
      w: W,
      h: 450,
      svg:
        `<rect width="${W}" height="450" fill="#7cc4f0"/>` +
        `<rect y="340" width="${W}" height="110" fill="#8a6a4a"/>` +
        `<text x="40" y="80" font-size="40" font-family="sans-serif" fill="#1e1424">MARKET (placeholder)</text>`,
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
    home: { x: 170, y: 410, facing: 'right' },
  },
  actors: [
    { id: 'bellows', x: 520, y: 400 },
  ],
  music: 'market',
  hotspots: [
    {
      id: 'frontdoor',
      name: t('front door', 'Haustür'),
      rect: { x: 120, y: 170, w: 90, h: 230 },
      walkTo: { x: 170, y: 410 },
      defaultVerb: 'use',
      on: {
        use: (ctx) => ctx.goToRoom('kitchen', 'frontdoor'),
        open: (ctx) => ctx.goToRoom('kitchen', 'frontdoor'),
      },
    },
    {
      id: 'bus',
      name: t('bus', 'Bus'),
      rect: { x: 1380, y: 180, w: 220, h: 240 },
      walkTo: { x: 1400, y: 420 },
      defaultVerb: 'use',
      on: {
        use: (ctx) => ctx.goToRoom('canteen', 'yard'),
        open: (ctx) => ctx.goToRoom('canteen', 'yard'),
      },
    },
  ],
};

export const MARKET: RoomModule = {
  room,
  devScenes: [devScene('market', 'Market (placeholder)', 'market', 'home')],
};
