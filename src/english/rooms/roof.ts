import { engine } from '../../engine/Engine';
import type { ScriptContext } from '../../engine/ScriptContext';
import { Layer, type HotspotDef, type RoomDef, type Vec2 } from '../../engine/types';
import { INK, ellipse, path, rect, text } from '../../game/art/toon';
import { AWAY, dropTurn, placeWanda, wandaHotspot, withC2Actors, withC2Casts } from '../c2';
import { c3Items } from '../c3';
import { C3_ROOF, IEND, I3R, devScene } from '../dev';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * PLACEHOLDER — the roof (chapter 3, scene 5; chapter3-spec.md §2.8), a stub
 * of the chapter-3 foundation so that `startRoof` (c3.ts) has somewhere to
 * go and the shared code can be tried out. The roof developer replaces this
 * whole file: the art, the layout of §2.8, the hotspots, the scenes §6.17–
 * §6.25 (`c3Hooks.startRoof`), the song `vikingsong`, the turns of §6.0.
 * Keep the module's name (`ROOF`), the entry `window`, the `music` getter
 * and the dev scenes.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const on = (k: string): boolean => !!engine.state?.getFlag(k);

/** Where Kit stands at the round window (the entry). */
const WINDOW_SPOT = P(190, 404);

/** The placeholder backdrop: sky, the gable with the round window, the
 *  terrace, the parapet, and the room's name. */
function backdrop(): string {
  return [
    rect(0, 0, 960, 450, { fill: '#8ecbf0' }),
    rect(0, 300, 960, 150, { fill: '#9aa3ad' }),
    path('M0 450V120L200 60V450Z', { fill: '#b8584a', stroke: INK, sw: 3 }),
    ellipse(112, 262, 46, 46, { fill: '#2a1e30', stroke: '#8a5a3a', sw: 8 }),
    rect(0, 436, 960, 14, { fill: '#6a7480', stroke: INK, sw: 2 }),
    text(560, 150, 'THE ROOF', { size: 44, fill: '#ffffff', stroke: INK, sw: 4 }),
    text(560, 196, 'PLACEHOLDER', { size: 22, fill: '#ffe066', stroke: INK, sw: 3 }),
  ].join('');
}

/** The way back is refused (spec §2.8, Exits). */
const refusal = async (ctx: ScriptContext) =>
  ctx.playerSay(
    on('chapter3Done') ? t('No. The plant is asleep. Shhh!', 'Nein. Die Pflanze schläft. Pssst!') : t('Not now. The band is here!', 'Jetzt nicht. Die Band ist da!')
  );

const hotspots: HotspotDef[] = [
  {
    id: 'roundwindow',
    name: t('round window', 'rundes Fenster'),
    rect: { x: 64, y: 214, w: 96, h: 96 },
    walkTo: WINDOW_SPOT,
    facing: 'left',
    on: {
      lookat: t("The round window. Too small for Mr Bellows' hair!", "Das runde Fenster. Zu klein für Herrn Bellows' Haare!"),
      open: refusal,
      use: refusal,
    },
  },
  wandaHotspot(),
];

const room: RoomDef = {
  id: 'roof',
  name: t('the roof', 'das Dach'),
  layers: [{ id: 'placeholder', depth: Layer.BEHIND, svg: backdrop() }],
  walkArea: [P(150, 372), P(790, 372), P(930, 444), P(120, 444)],
  scaling: { yTop: 372, scaleTop: 0.96, yBottom: 444, scaleBottom: 1.06 },
  actors: withC2Actors([
    { id: 'dad', x: 330, y: 396 },
    { id: 'cuckoo', x: 112, y: 330 },
    { id: 'bellowsvoice', x: 112, y: 330 },
    { id: 'sprout', x: 585, y: 300 },
    { id: 'everybody', x: AWAY.x, y: AWAY.y },
  ]),
  assets: withC2Casts(),
  entries: { window: { x: WINDOW_SPOT.x, y: WINDOW_SPOT.y, facing: 'right' } },
  hotspots,
  // From the count-in to the TOOT (spec §2.8, §9.3); before, the room keeps
  // no track (`startRoof` stops the previous one).
  get music() {
    return on('c3StageFright') && !on('c3PlantAsleep') ? 'vikings' : undefined;
  },
  onExit: async () => dropTurn(),
  onEnter: async (ctx) => {
    dropTurn();
    c3Items(ctx);
    placeWanda(ctx, 'window');
  },
};

/** The roof's dev scenes (spec §9.4). */
const ROOF_OUT = { ...C3_ROOF, c3BellowsOut: true, c3StageFright: true };
const ROOF_SUNG = { ...ROOF_OUT, c3DadWatered: true, c3Verse: 4, c3SongSung: true, c3HighNoteFailed: true };

export const ROOF: RoomModule = {
  room,
  devScenes: [
    devScene('c3-roof', 'Ch3 · roof, Mr Bellows stuck', 'roof', 'window', C3_ROOF, I3R),
    devScene('c3-roof-out', 'Ch3 · everybody out, stage fright', 'roof', 'window', ROOF_OUT, [...IEND, 'bandphoto', 'wateringcan']),
    devScene('c3-roof-song', 'Ch3 · the song, verse 3', 'roof', 'window', { ...ROOF_OUT, c3DadWatered: true, c3Verse: 2 }, [...IEND, 'bandphoto']),
    devScene('c3-roof-highnote', 'Ch3 · after ACHOO, the plant sings on', 'roof', 'window', ROOF_SUNG, [...IEND, 'bandphoto']),
    devScene('c3-end', 'Ch3 · to be continued (rain)', 'roof', 'window', { ...ROOF_SUNG, c3PlantAsleep: true, c3Tagged: true, chapter3Done: true }, [...IEND, 'bandphoto']),
  ],
};
