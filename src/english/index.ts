import type { GameContent } from '../engine/Engine';
import { UI_IMAGES, UI_THEME } from '../game/art/ui';
import { ACTORS } from './actors';
import { EN_CAST } from './art/cast';
import { german, t } from './lang';
import { mergeModules } from './module';
import { EN_MUSIC } from './music';
import { EN_STRINGS } from './strings';
import { BEDROOM } from './rooms/bedroom';
import { KITCHEN } from './rooms/kitchen';
import { MARKET } from './rooms/market';
import { CANTEEN } from './rooms/canteen';
import { CLASSROOM } from './rooms/classroom';
// The UI font, bundled (OFL) rather than fetched from a font CDN.
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/700.css';

/**
 * "Just Add Water!" — an adventure in English for beginners (5th grade), with
 * German help: the DE button (or G) shows the German of every line, name and
 * choice. Chapter 1, "A Very Small Problem": Kit Plum takes the baby elephant
 * that hatched from Grandpa's Grow-a-Pet capsule overnight to her English
 * talk — "My favourite animal. Bring a photo." Five rooms: Kit's bedroom, the
 * kitchen, the market, the school canteen and the classroom. Each room is one
 * module (`rooms/*.ts`), merged here.
 */
const MODULES = mergeModules([BEDROOM, KITCHEN, MARKET, CANTEEN, CLASSROOM]);

export const CONTENT: GameContent = {
  id: 'english',
  rooms: MODULES.rooms,
  items: MODULES.items,
  actors: { ...ACTORS, ...MODULES.actors },
  dialogs: MODULES.dialogs,
  assets: { svgActors: [...EN_CAST, ...MODULES.cast], svgImages: [...MODULES.icons, ...UI_IMAGES] },
  theme: UI_THEME,
  strings: {
    ...EN_STRINGS,
    newGame: t('> NEW GAME <', '> NEUES SPIEL <'),
    continueGame: t('CONTINUE', 'WEITERSPIELEN'),
    tagline: t('Just Add Water! – an adventure in English', 'Just Add Water! – ein Abenteuer auf Englisch'),
  },
  gloss: { lookup: german, button: 'DE' },
  music: EN_MUSIC,
  playerId: 'player',
  startRoom: 'bedroom',
  startEntry: 'start',
  startItems: ['phone'],
  easyMode: true,
  forgivingItems: true,
  devScenes: MODULES.devScenes,
};

for (const id of Object.keys(ACTORS)) {
  if (id in MODULES.actors) throw new Error(`english: actor "${id}" is defined in actors.ts and in a room module`);
}
