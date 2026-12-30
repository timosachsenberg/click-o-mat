import type { GameContent } from '../engine/Engine';
import { ACTORS } from './actors';
import { ITEMS } from './items';
import { DIALOGS } from './dialogs';
import { PASSWORD_FARE } from './wormhole';
import { DEV_SCENES } from './devScenes';
import { DE_STRINGS } from './strings';
import { GOA_MUSIC } from './music';
import { picassoRoom } from './rooms/picasso';
import { neckarRoom } from './rooms/neckar';
import { epplehausRoom } from './rooms/epplehaus';
import { waldrandRoom } from './rooms/waldrand';
import { doenerRoom } from './rooms/doener';
import { goaEingangRoom } from './rooms/goaeingang';
import { goaRoom } from './rooms/goa';
import { turmtuerRoom } from './rooms/turmtuer';
import { hoelderlinturmRoom } from './rooms/hoelderlinturm';
import { kuecheRoom } from './rooms/kueche';
import { GOA_CAST } from './art/cast';
import { GOA_ICONS } from './art/icons';
import { UI_IMAGES, UI_THEME } from '../game/art/ui';
// The UI font, bundled (OFL) rather than fetched from a font CDN.
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/700.css';

/**
 * "Folge dem Bass" — the adventure proper (in German). It starts with the
 * player waking up on the sofa of a dorm kitchen the afternoon after a party,
 * the door without its handle — the way out is down the fire brigade's
 * ladder, then by bus to the Neckarbrücke, with nothing but a two-euro coin;
 * the goal is tonight's Goa party in the forest. The engine demo ships
 * alongside it (src/game); the start page (index.html) picks between them.
 */
export const CONTENT: GameContent = {
  id: 'goa',
  rooms: {
    kueche: kuecheRoom,
    picasso: picassoRoom,
    doener: doenerRoom,
    goaeingang: goaEingangRoom,
    goa: goaRoom,
    epplehaus: epplehausRoom,
    waldrand: waldrandRoom,
    neckar: neckarRoom,
    turmtuer: turmtuerRoom,
    hoelderlinturm: hoelderlinturmRoom,
  },
  items: ITEMS,
  actors: ACTORS,
  dialogs: DIALOGS,
  assets: { svgActors: GOA_CAST, svgImages: [...GOA_ICONS, ...UI_IMAGES] },
  theme: UI_THEME,
  strings: DE_STRINGS,
  music: GOA_MUSIC,
  playerId: 'player',
  startRoom: 'kueche',
  startEntry: 'sofa',
  startItems: ['euro'],
  easyMode: true,
  // „Benutze“ + Gegenstand nimmt ihn immer erst in die Hand; „Benutze X mit
  // Person“ und „Gib X an Person“ gelten gleich.
  forgivingItems: true,
  // ?dev in der URL: Szenenliste zum Springen (DEV-Knopf oder F4).
  devScenes: DEV_SCENES,
};

// A renamed item must not silently drop out of the wormhole's exemptions:
// that would turn a jump without the password into a dead end.
for (const id of Object.keys(PASSWORD_FARE)) {
  if (!(id in ITEMS)) throw new Error(`wormhole.ts: PASSWORD_FARE names an unknown item "${id}"`);
}
