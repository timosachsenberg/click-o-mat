import { Layer, type DialogChoice, type DialogDef, type ItemDef, type RoomDef, type SvgImageAsset, type Vec2 } from '../../engine/types';
import { engine } from '../../engine/Engine';
import type { ScriptContext } from '../../engine/ScriptContext';
import { INK, circle, ellipse, path, rect, text } from '../../game/art/toon';
import { BELLOWS_ACTOR } from '../art/cast/bellows';
import { DOLLOP_CAST } from '../art/cast/dollop';
import { PEANUT_CAT } from '../art/cast/peanut';
import { TWIGG_ACTOR } from '../art/cast/twigg';
import { AWAY, afterSchoolCall, clubArrives, finaleItems, mouseBack, phoneChoice, placeWanda, sevenSay, wandaHotspot, withC2Actors, withC2Casts } from '../c2';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * PLACEHOLDER — to be replaced by the canal developer (spec §2.8, §4.2 F1–F4,
 * §5.11–5.12, §6.2). It only makes the room exist: a plain backdrop with the
 * room's name, the spec's walk area, scaling and entry `steps`, the exit back
 * to the market (`steps`, Number Seven goes back to Wanda), the shared
 * chapter-2 actors and the canal's own, the item `numberseven`, the phone
 * dialog `school2` of §5.11, and the reload cases of the `onEnter` (§2.8,
 * §6.1). The club's arrival is still the placeholder in `c2.ts`.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const W = 1400;
const H = 450;
const STEPS_SPOT = P(200, 404);

function placeholderBg(): string {
  return [
    rect(0, 0, W, H, { fill: '#8a6a5a' }),
    rect(0, 282, W, 58, { fill: '#3f7f8f', stroke: INK, sw: 3 }),
    path(`M0 340H${W}V${H}H0Z`, { fill: '#b8a890', stroke: INK, sw: 3 }),
    text(W / 2, 120, 'CANAL — PLACEHOLDER', { size: 40, fill: '#fff4d6', stroke: INK, sw: 5 }),
  ].join('');
}

/** A plain placeholder icon (64×48), until the canal developer draws it. */
const CANAL_ICONS: SvgImageAsset[] = [
  {
    key: 'icon-numberseven',
    width: 64,
    height: 48,
    svg: ellipse(32, 30, 14, 11, { fill: '#c8b8a8', stroke: INK, sw: 2.4 }) + circle(24, 18, 6, { fill: '#e8b8b8', stroke: INK, sw: 2 }) + circle(40, 18, 6, { fill: '#e8b8b8', stroke: INK, sw: 2 }),
  },
];

const room: RoomDef = {
  id: 'canal',
  name: t('the canal', 'der Kanal'),
  size: { w: W, h: H },
  layers: [{ id: 'bg', depth: Layer.BEHIND, x: 0, y: 0, w: W, h: H, svg: placeholderBg() }],
  walkArea: [P(200, 356), P(1392, 356), P(1392, 444), P(200, 444)],
  scaling: { yTop: 356, scaleTop: 1.0, yBottom: 444, scaleBottom: 1.1 },
  get music() {
    return engine.state?.getFlag('clubHere') ? 'finale' : 'market';
  },
  actors: withC2Actors([
    ...['twigg', 'grandma', 'dollop', 'bellows', 'classvoice', 'peanutcat', 'peanut'].map((id) => ({ id, x: AWAY.x, y: AWAY.y })),
    { id: 'everybody', x: 700, y: 300 },
    { id: 'echovoice', x: 120, y: 160 },
    { id: 'dog', x: 458, y: 236 },
  ]),
  assets: withC2Casts({ svgActors: [TWIGG_ACTOR, ...DOLLOP_CAST, BELLOWS_ACTOR, PEANUT_CAT] }),
  entries: { steps: { x: STEPS_SPOT.x, y: STEPS_SPOT.y, facing: 'right' } },
  hotspots: [
    {
      id: 'steps',
      name: t('steps', 'Treppe'),
      rect: { x: 0, y: 90, w: 200, h: 266 },
      walkTo: P(210, 400),
      facing: 'left',
      defaultVerb: 'use',
      on: {
        lookat: t('The steps up to the market.', 'Die Treppe hoch zum Markt.'),
        use: async (ctx) => {
          if (ctx.hasItem('numberseven')) {
            await ctx.say('wanda', t('My mouse, please!', 'Meine Maus, bitte!'));
            await mouseBack(ctx);
          }
          await ctx.goToRoom('market', 'steps');
        },
      },
    },
    wandaHotspot(),
  ],
  onEnter: async (ctx) => {
    ctx.setFlag('canalSeen');
    placeWanda(ctx, 'steps');
    // Reload cases (spec §2.8, §6.1).
    if (ctx.state.getFlag('peanutSmall') && !ctx.state.getFlag('chapter2Done')) {
      finaleItems(ctx);
      await ctx.goToRoom('attic', 'hatch');
      return;
    }
    if (ctx.state.getFlag('clubCalled') && !ctx.state.getFlag('clubHere')) {
      await afterSchoolCall(ctx);
      await clubArrives(ctx);
    }
  },
};

const ITEMS: Record<string, ItemDef> = {
  numberseven: {
    id: 'numberseven',
    name: t('Number Seven', 'Nummer Sieben'),
    icon: 'icon-numberseven',
    lookAt: t('Number Seven. Small, soft and very brave.', 'Nummer Sieben. Klein, weich und sehr mutig.'),
    use: async (ctx) => {
      await ctx.playerSay(t('Hello, Number Seven!', 'Hallo, Nummer Sieben!'));
      await sevenSay(ctx);
    },
  },
};

// ---- the phone call to the school (spec §5.11) ----------------------------------------------

const dollop = (line: string) => async (ctx: ScriptContext) => ctx.say('dollopvoice', line);
/** Dollop's opening line of a node (spec §5.11, node `where`). A DialogNode
 *  has no line of its own, so `ask` says it after the reply of every choice
 *  that leads into the node: the first entry and each wrong answer looping
 *  back ask the question again. */
const NODE_LINE: Record<string, string> = {
  where: t('Where are you, dear?', 'Wo bist du, Schätzchen?'),
};
/** A choice Kit says into the phone: Dollop replies, then says the opening
 *  line of the node it leads to, if that node has one. */
const ask = (text: string, reply: string, next?: string, extra: Partial<DialogChoice> = {}): DialogChoice =>
  phoneChoice({
    text,
    script: async (ctx) => {
      await dollop(reply)(ctx);
      const line = next && NODE_LINE[next];
      if (line) await dollop(line)(ctx);
    },
    next,
    ...extra,
  });

/** `school2`: `phoneUse` (c2.ts) says the hello (Dollop's and Kit's) before
 *  it, and runs `afterSchoolCall` and `clubArrives` after it. */
const school2: DialogDef = {
  id: 'school2',
  start: 'main',
  nodes: {
    main: {
      choices: [
        ask(
          t('Can I speak to Grandma Plum, please?', 'Kann ich bitte mit Oma Plum sprechen?'),
          t(
            "Grandma Plum? She's in the playground. With twenty-five children on skates! Can I take a message, dear?",
            'Oma Plum? Sie ist auf dem Schulhof. Mit fünfundzwanzig Kindern auf Inlinern! Soll ich ihr etwas ausrichten, Schätzchen?'
          ),
          'where'
        ),
        ask(t('Beans? No, thank you.', 'Bohnen? Nein, danke.'), t('No beans? … Then why are you phoning, dear?', 'Keine Bohnen? … Warum rufst du dann an, Schätzchen?')),
        ask(t('Bye!', 'Tschüss!'), t('Bye, dear!', 'Tschüss, Schätzchen!'), undefined, { end: true }),
      ],
    },
    where: {
      choices: [
        ask(t('At the canteen.', 'In der Mensa.'), t("At the CANTEEN? I'm in the canteen! I can't see you, dear.", 'In der MENSA? Ich bin doch in der Mensa! Ich sehe dich nicht, Schätzchen.'), 'where'),
        ask(t('In the canal.', 'Im Kanal.'), t("IN the canal? Don't swim in the canal, dear!", 'IM Kanal? Schwimm nicht im Kanal, Schätzchen!'), 'where'),
        ask(t('At the zoo.', 'Im Zoo.'), t('The zoo? The bus for the zoo is bus thirteen, dear.', 'Im Zoo? Zum Zoo fährt der Bus dreizehn, Schätzchen.'), 'where'),
        ask(
          t('At the canal, next to the Underground station.', 'Am Kanal, neben der U-Bahn-Station.'),
          t('The canal, next to the Underground station. OK! And why, dear?', 'Am Kanal, neben der U-Bahn-Station. Gut! Und warum, Schätzchen?'),
          'why'
        ),
      ],
    },
    why: {
      choices: [
        ask(t("I'm hungry.", 'Ich habe Hunger.'), t('Hungry? Come to the canteen! Beans!', 'Hunger? Komm in die Mensa! Bohnen!'), 'why'),
        phoneChoice({
          text: t("There's an elephant in the canal.", 'Im Kanal ist ein Elefant.'),
          script: async (ctx) => {
            await ctx.say(
              'dollopvoice',
              t('An ELEPHANT? Oh, I LOVE elephants! I can tell Grandma Plum. Bye, dear!', 'Ein ELEFANT? Oh, ich LIEBE Elefanten! Ich sage es Oma Plum. Tschüss, Schätzchen!')
            );
            ctx.setFlag('clubCalled');
          },
          end: true,
        }),
      ],
    },
  },
};

/** PLACEHOLDER module (see the file comment). */
export const CANAL: RoomModule = {
  room,
  items: ITEMS,
  dialogs: { school2 },
  icons: CANAL_ICONS,
};
