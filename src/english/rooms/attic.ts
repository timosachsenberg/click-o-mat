import { Layer, type ItemDef, type RoomDef, type SvgImageAsset, type Vec2 } from '../../engine/types';
import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { INK, circle, ellipse, path, rect, text } from '../../game/art/toon';
import { AWAY, placeWanda, wandaHotspot, withC2Actors, withC2Casts } from '../c2';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * PLACEHOLDER — to be replaced by the attic developer (spec §2.7, §4.2 A1–A4,
 * C, §5.8–5.10, §6.3). It only makes the room exist: a plain backdrop with
 * the room's name, the spec's walk area, hole, scaling and entry `hatch`,
 * the exit back to the bedroom (`ladder`), the shared chapter-2 actors, the
 * `attic` music and the attic's items of spec §3 (names, looks, uses, the
 * combine C), with plain placeholder icons.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const W = 1440;
const H = 450;
const HATCH_SPOT = P(316, 404);

function placeholderBg(): string {
  return [
    rect(0, 0, W, H, { fill: '#6b4a32' }),
    path(`M0 330H${W}V${H}H0Z`, { fill: '#a07850', stroke: INK, sw: 3 }),
    // The floor hatch (the hole in the walk area).
    rect(214, 372, 86, 44, { fill: '#2a1a10', stroke: INK, sw: 3 }),
    text(W / 2, 120, 'ATTIC — PLACEHOLDER', { size: 40, fill: '#fff4d6', stroke: INK, sw: 5 }),
  ].join('');
}

/** Plain placeholder icons (64×48), until the attic developer draws them. */
const icon = (key: string, body: string): SvgImageAsset => ({ key, width: 64, height: 48, svg: body });
const ATTIC_ICONS: SvgImageAsset[] = [
  icon('icon-fairylights', circle(32, 24, 16, { fill: '#3a8a3a', stroke: INK, sw: 2.4 }) + circle(26, 20, 4, { fill: '#ff5050' }) + circle(38, 28, 4, { fill: '#ffd84a' })),
  icon('icon-longlights', path('M6 30q13 -16 26 0t26 0', { stroke: '#3a8a3a', sw: 3 }) + circle(19, 22, 4, { fill: '#ff5050' }) + circle(45, 38, 4, { fill: '#5aa0ff' })),
  icon('icon-goldball', circle(32, 26, 12, { fill: '#f2c43a', stroke: INK, sw: 2.4 }) + rect(29, 10, 6, 5, { fill: '#c8c8c8', stroke: INK, sw: 1.6 })),
  icon('icon-smallagain', ellipse(32, 24, 16, 8, { fill: '#5aa0ff', stroke: INK, sw: 2.4 })),
  icon('icon-peanutcapsule', ellipse(32, 24, 18, 10, { fill: '#e8c98a', stroke: INK, sw: 2.4 }) + path('M26 18l12 12M38 18l-12 12', { stroke: '#d02020', sw: 3 })),
];

const lightsOn = (s: GameState) => !!s.getFlag('lightsOn');

const room: RoomDef = {
  id: 'attic',
  name: t('the attic', 'der Dachboden'),
  size: { w: W, h: H },
  layers: [{ id: 'bg', depth: Layer.BEHIND, x: 0, y: 0, w: W, h: H, svg: placeholderBg() }],
  walkArea: (s) =>
    lightsOn(s)
      ? [P(40, 380), P(200, 366), P(1262, 366), P(1262, 442), P(40, 442)]
      : [P(40, 380), P(200, 366), P(790, 366), P(790, 442), P(40, 442)],
  holes: [[P(212, 370), P(302, 370), P(302, 418), P(212, 418)]],
  scaling: { yTop: 366, scaleTop: 1.0, yBottom: 442, scaleBottom: 1.1 },
  music: 'attic',
  actors: withC2Actors([
    { id: 'micevoice', x: 1350, y: 300 },
    { id: 'sprout', x: 794, y: 330 },
  ]),
  assets: withC2Casts(),
  entries: { hatch: { x: HATCH_SPOT.x, y: HATCH_SPOT.y, facing: 'right' } },
  hotspots: [
    {
      id: 'hatch',
      name: t('hatch', 'Dachluke'),
      rect: { x: 208, y: 366, w: 98, h: 54 },
      walkTo: HATCH_SPOT,
      facing: 'left',
      defaultVerb: 'use',
      on: {
        lookat: t('The hatch. My room is down there.', 'Die Dachluke. Da unten ist mein Zimmer.'),
        use: async (ctx) => {
          if (ctx.state.getFlag('chapter2Done')) return ctx.playerSay(t("That's chapter three. Not now!", 'Das ist Kapitel drei. Nicht jetzt!'));
          await ctx.goToRoom('bedroom', 'ladder');
        },
      },
    },
    wandaHotspot(),
  ],
  onEnter: async (ctx) => {
    // Dad, from below by the hatch (the high note's "Bless you!").
    ctx.place('dadvoice', 300, 420);
    if (ctx.state.getFlag('peanutSmall')) {
      ctx.place('wanda', AWAY.x, AWAY.y);
      return;
    }
    placeWanda(ctx, 'hatch');
  },
};

/** C (spec §4.2): the capsule into a peanut, either way round. */
async function capsuleIntoPeanut(ctx: ScriptContext): Promise<void> {
  await ctx.playerSay(
    t(
      'His favourite food? Peanuts, of course! … One peanut, open… capsule in… closed. And a red X!',
      'Sein Lieblingsessen? Erdnüsse, natürlich! … Eine Erdnuss auf … Kapsel rein … zu. Und ein rotes X!'
    )
  );
  ctx.removeItem('smallagain');
  ctx.addItem('peanutcapsule');
  ctx.setFlag('capsuleReady');
}

const ITEMS: Record<string, ItemDef> = {
  fairylights: {
    id: 'fairylights',
    name: t('fairy lights', 'Lichterkette'),
    icon: 'icon-fairylights',
    lookAt: t('Fairy lights. One big knot!', 'Eine Lichterkette. Ein einziger großer Knoten!'),
    use: t('I pull here… and the knot gets bigger. I need more hands.', 'Ich ziehe hier … und der Knoten wird größer. Ich brauche mehr Hände.'),
  },
  longlights: {
    id: 'longlights',
    name: t('long fairy lights', 'lange Lichterkette'),
    icon: 'icon-longlights',
    lookAt: t('Long fairy lights. No knots. Thank you, Number Seven!', 'Eine lange Lichterkette. Keine Knoten. Danke, Nummer Sieben!'),
  },
  goldball: {
    id: 'goldball',
    name: t('gold ball', 'goldene Kugel'),
    icon: 'icon-goldball',
    lookAt: t('A small gold Christmas ball. Small, round and gold.', 'Eine kleine goldene Weihnachtskugel. Klein, rund und golden.'),
  },
  smallagain: {
    id: 'smallagain',
    name: t('SMALL-AGAIN capsule', 'WIEDER-KLEIN-Kapsel'),
    icon: 'icon-smallagain',
    lookAt: t(
      `The SMALL-AGAIN capsule! Grandpa's card: "1. Take your pet's favourite food. 2. Put the capsule in it. 3. Give it to your pet. 4. Wait. 5. DON'T add water!"`,
      'Die WIEDER-KLEIN-Kapsel! Opas Karte: „1. Nimm das Lieblingsessen deines Tiers. 2. Steck die Kapsel hinein. 3. Gib es deinem Tier. 4. Warte. 5. Gib KEIN Wasser dazu!“'
    ),
    use: t("Me? I'm small already!", 'Ich? Ich bin schon klein!'),
    combine: { peanuts: capsuleIntoPeanut },
  },
  peanutcapsule: {
    id: 'peanutcapsule',
    name: t('capsule peanut', 'Kapsel-Erdnuss'),
    icon: 'icon-peanutcapsule',
    lookAt: t("A peanut with the capsule in it. With a red X. Don't eat it, Kit!", 'Eine Erdnuss mit der Kapsel drin. Mit einem roten X. Nicht aufessen, Kit!'),
    use: t("Eat it? Me? No! It's for Peanut.", 'Selbst essen? Ich? Nein! Die ist für Peanut.'),
  },
};

/** PLACEHOLDER module (see the file comment). */
export const ATTIC: RoomModule = {
  room,
  items: ITEMS,
  icons: ATTIC_ICONS,
};
