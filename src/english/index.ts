import type { GameContent } from '../engine/Engine';
import { UI_IMAGES, UI_THEME } from '../game/art/ui';
import { ACTORS } from './actors';
import { C5_BADGES } from './art/c5badges';
import { C4_PORTRAITS, EN_CAST } from './art/cast';
import { C2_DIALOGS } from './c2';
import { C3_ICONS, C3_ITEMS } from './c3';
import { C4_DIALOGS, C4_ICONS, C4_ITEMS, c4Hint, withC4ItemLooks } from './c4';
import { C5_ICONS, C5_ITEMS, c5, c5Hint } from './c5';
import { C4_DEV_SCENES, C5_DEV_SCENES, START_ITEMS } from './dev';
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
import { UNDERBED } from './rooms/underbed';
import { MOUSETOWN } from './rooms/mousetown';
import { SQUARE } from './rooms/square';
import { CLOCKROOM } from './rooms/clockroom';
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
 * Chapter 4, "A Very Small Grandpa", revisits the bedroom, attic and kitchen
 * and adds the world under the bed and Mouse Town, with a party of three
 * playable characters (Kit, Peanut, Number Seven); its shared code, items,
 * dialogs and dev scenes are in `c4.ts` and `dev.ts`. Chapter 5, "A Very
 * Mixed-Up Goodbye", in which pairs of characters change bodies, revisits the
 * kitchen, classroom, canal and bedroom and adds Big Ben's square and clock
 * room; its shared code and items are in `c5.ts`, the swap itself in `swap.ts`.
 */
const MODULES = mergeModules([BEDROOM, KITCHEN, MARKET, CANTEEN, CLASSROOM, ATTIC, CANAL, ROOF, UNDERBED, MOUSETOWN, SQUARE, CLOCKROOM]);

for (const id of Object.keys(C2_DIALOGS)) {
  if (id in MODULES.dialogs) throw new Error(`english: dialog "${id}" is defined twice`);
}
for (const id of Object.keys(C3_ITEMS)) {
  if (id in MODULES.items) throw new Error(`english: item "${id}" is defined twice`);
}
for (const id of Object.keys(C4_ITEMS)) {
  if (id in MODULES.items || id in C3_ITEMS) throw new Error(`english: item "${id}" is defined twice`);
}
for (const id of Object.keys(C5_ITEMS)) {
  if (id in MODULES.items || id in C3_ITEMS || id in C4_ITEMS) throw new Error(`english: item "${id}" is defined twice`);
}
for (const id of Object.keys(C4_DIALOGS)) {
  if (id in MODULES.dialogs || id in C2_DIALOGS) throw new Error(`english: dialog "${id}" is defined twice`);
}
for (const scene of [...C4_DEV_SCENES, ...C5_DEV_SCENES]) {
  if (MODULES.devScenes.some((d) => d.id === scene.id)) throw new Error(`english: dev scene "${scene.id}" is defined twice`);
}

export const CONTENT: GameContent = {
  id: 'english',
  rooms: MODULES.rooms,
  // Chapter 4's looks of the phone and the peanuts are getters (they depend
  // on the active member): withC4ItemLooks copies those items with them.
  items: withC4ItemLooks({ ...MODULES.items, ...C3_ITEMS, ...C4_ITEMS, ...C5_ITEMS }),
  actors: { ...ACTORS, ...MODULES.actors },
  dialogs: { ...MODULES.dialogs, ...C2_DIALOGS, ...C4_DIALOGS },
  assets: { svgActors: [...EN_CAST, ...MODULES.cast], svgImages: [...MODULES.icons, ...C3_ICONS, ...C4_ICONS, ...C5_ICONS, ...UI_IMAGES, ...C4_PORTRAITS, ...C5_BADGES] },
  theme: UI_THEME,
  // As it is, not spread into a new object: a spread would freeze its
  // getters (strings that depend on the active character; the engine keeps
  // them alive).
  strings: EN_STRINGS,
  gloss: { lookup: german, button: 'DE' },
  music: EN_MUSIC,
  playerId: 'player',
  startRoom: 'bedroom',
  startEntry: 'start',
  startItems: [...START_ITEMS],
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
  devScenes: [...MODULES.devScenes, ...C4_DEV_SCENES, ...C5_DEV_SCENES],
  // Chapter 4: a click on the active member's own portrait says what they
  // could do next (spec §1.6.9); chapter 5 has its own rows.
  onPortraitClick: (ctx, id) => (c5(ctx.state) ? c5Hint(ctx, id) : c4Hint(ctx, id)),
};

for (const id of Object.keys(ACTORS)) {
  if (id in MODULES.actors) throw new Error(`english: actor "${id}" is defined in actors.ts and in a room module`);
}
