import type { GameContent } from '../engine/Engine';
import { UI_IMAGES, UI_THEME } from '../game/art/ui';
import { ACTORS } from './actors';
import { C4_PORTRAITS, EN_CAST } from './art/cast';
import { C2_DIALOGS } from './c2';
import { C3_ICONS, C3_ITEMS } from './c3';
import { german } from './lang';
import { mergeModules } from './module';
import { EN_MUSIC } from './music';
import { EN_STRINGS } from './strings';
import { BEDROOM } from './rooms/bedroom';
import { KITCHEN } from './rooms/kitchen';
import { MARKET } from './rooms/market';
import { CANTEEN } from './rooms/canteen';
import { CLASSROOM } from './rooms/classroom';
import { ATTIC } from './rooms/attic';
import { CANAL } from './rooms/canal';
import { ROOF } from './rooms/roof';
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
 * module (`rooms/*.ts`), merged here. Chapter 2, "A Very Big Problem",
 * revisits four of them and adds the attic and the canal; what its rooms
 * share (Wanda, the phone, "What now?") lives in `c2.ts`. Chapter 3, "A
 * Very Loud Problem", revisits the attic, bedroom, kitchen, market and canal
 * and adds the roof; its shared code and its eight new items are in `c3.ts`.
 */
const MODULES = mergeModules([BEDROOM, KITCHEN, MARKET, CANTEEN, CLASSROOM, ATTIC, CANAL, ROOF]);

for (const id of Object.keys(C2_DIALOGS)) {
  if (id in MODULES.dialogs) throw new Error(`english: dialog "${id}" is defined twice`);
}
for (const id of Object.keys(C3_ITEMS)) {
  if (id in MODULES.items) throw new Error(`english: item "${id}" is defined twice`);
}

export const CONTENT: GameContent = {
  id: 'english',
  rooms: MODULES.rooms,
  items: { ...MODULES.items, ...C3_ITEMS },
  actors: { ...ACTORS, ...MODULES.actors },
  dialogs: { ...MODULES.dialogs, ...C2_DIALOGS },
  assets: { svgActors: [...EN_CAST, ...MODULES.cast], svgImages: [...MODULES.icons, ...C3_ICONS, ...UI_IMAGES, ...C4_PORTRAITS] },
  theme: UI_THEME,
  strings: {
    ...EN_STRINGS,
    // The title screen shows no German help (and the help starts off), so
    // the tagline itself tells where to find it.
    tagline: 'Just Add Water! – an adventure in English · Deutsche Hilfe: DE-Knopf oder Taste G',
  },
  gloss: { lookup: german, button: 'DE' },
  music: EN_MUSIC,
  playerId: 'player',
  startRoom: 'bedroom',
  startEntry: 'start',
  startItems: ['phone'],
  easyMode: true,
  forgivingItems: true,
  // A child reading slowly through a long scene shouldn't see "Use pointer
  // with Mrs Twigg" waiting for a click all the while.
  blankSentenceInScenes: true,
  // Beginners decoding a foreign language need lines up about three times as
  // long: ~5 characters a second at the default text speed, ~3.65 at the
  // slowest timed one. The German help under a line (their own language)
  // gets less extra time: the engine stretches it by the pace's square root.
  readingPace: 3,
  devScenes: MODULES.devScenes,
};

for (const id of Object.keys(ACTORS)) {
  if (id in MODULES.actors) throw new Error(`english: actor "${id}" is defined in actors.ts and in a room module`);
}
