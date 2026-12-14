import type { GameContent } from '../engine/Engine';
import type { ItemDef, SvgImageAsset } from '../engine/types';
import { UI_IMAGES, UI_THEME } from '../game/art/ui';
import { ACTORS } from './actors';
import { EN_CAST } from './art/cast';
import { C2_DIALOGS } from './c2';
import { german, t } from './lang';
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
 * share (Wanda, the phone, "What now?") lives in `c2.ts`.
 */
const MODULES = mergeModules([BEDROOM, KITCHEN, MARKET, CANTEEN, CLASSROOM, ATTIC, CANAL]);

for (const id of Object.keys(C2_DIALOGS)) {
  if (id in MODULES.dialogs) throw new Error(`english: dialog "${id}" is defined twice`);
}

/**
 * PLACEHOLDER, to be removed at the chapter-2 integration: the classroom
 * module owns the item `pointer` (spec §3), but the chapter-2 dev scenes of
 * every room carry it, and an unknown item in the inventory breaks the UI.
 * This stand-in fills the gap until the classroom defines it; a module's own
 * `pointer` and `icon-pointer` win over it.
 */
const STAND_IN_ITEMS: Record<string, ItemDef> = {
  pointer: {
    id: 'pointer',
    name: t('pointer', 'Zeigestock'),
    icon: 'icon-pointer',
    lookAt: t("Mrs Twigg's pointer. Long and thin. TAP TAP, and everybody listens!", 'Frau Twiggs Zeigestock. Lang und dünn. TAPP TAPP, und alle hören zu!'),
    use: t('Tap tap. Nothing.', 'Tapp tapp. Nichts.'),
  },
};
const STAND_IN_ICONS: SvgImageAsset[] = [
  { key: 'icon-pointer', width: 64, height: 48, svg: '<path d="M10 40L54 8" stroke="#2a1a10" stroke-width="7" stroke-linecap="round"/><path d="M10 40L54 8" stroke="#c08a50" stroke-width="4" stroke-linecap="round"/><circle cx="54" cy="8" r="4" fill="#d03030"/>' },
].filter((i) => !MODULES.icons.some((m) => m.key === i.key));

export const CONTENT: GameContent = {
  id: 'english',
  rooms: MODULES.rooms,
  items: { ...STAND_IN_ITEMS, ...MODULES.items },
  actors: { ...ACTORS, ...MODULES.actors },
  dialogs: { ...MODULES.dialogs, ...C2_DIALOGS },
  assets: { svgActors: [...EN_CAST, ...MODULES.cast], svgImages: [...MODULES.icons, ...STAND_IN_ICONS, ...UI_IMAGES] },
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
  // Beginners decoding a foreign language — and, with the German help on,
  // reading the German under it — need lines up about three times as long:
  // ~5 characters a second at the default text speed, ~3.5 at the slowest.
  readingPace: 3,
  devScenes: MODULES.devScenes,
};

for (const id of Object.keys(ACTORS)) {
  if (id in MODULES.actors) throw new Error(`english: actor "${id}" is defined in actors.ts and in a room module`);
}
