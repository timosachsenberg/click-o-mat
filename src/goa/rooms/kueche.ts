import { Layer, type Facing, type HotspotDef, type LayerDef, type Rect, type RoomDef, type SvgImageAsset, type Vec2 } from '../../engine/types';
import type { ScriptContext } from '../../engine/ScriptContext';
import type { GameState } from '../../engine/GameState';
import { group } from '../../game/art/toon';
import { swallows } from '../art/neckar';
import { VOICE_ACTOR } from '../art/turm';
import {
  FIREMAN,
  KU,
  LADDER_SLANT,
  SITTER,
  SLEEPER,
  SLEEP_FRAMES,
  blueLight,
  climber,
  clock,
  coffeePot,
  fireman,
  freezer,
  haze,
  kuecheBg,
  ladder,
  neonGlow,
  oven,
  sitter,
  smokePuffs,
  steam,
  table,
  timeCard,
  view,
  zzz,
  type OvenState,
} from '../art/kueche';

// ---- layout ----------------------------------------------------------------------
// The game starts here: in the communal kitchen of a student hall up on
// Waldhäuser Ost, on the sofa, the afternoon after a kitchen party. The room
// is wider than the screen and scrolls: the kitchen on the left, then the
// outer wall with the balcony door, and the balcony, seven floors above
// Tübingen (walkable from the start — only too high to climb down).
//
// The door to the corridor has lost its handle. The way out:
//  1. The coffee pot is on the kitchen table, used as a punch bowl last
//     night: take it, pour the punch away in the sink (rinsing it), and put
//     it on the coffee machine — the last load of coffee brews.
//  2. Too hot to drink. But hot enough for the freezer, iced shut (nobody
//     ever defrosts it): pour it over the ice, and the pizza comes free.
//  3. Pizza into the oven, highest setting — and still tired (the coffee
//     went on the ice), the player sits down on the sofa and falls asleep.
//  4. An hour later: smoke, the fire brigade, its turntable ladder at the
//     balcony. Down it the player goes — to the bus, and on to the
//     Neckarbrücke (where the rest of the game starts, off the bus).
//
// State: `kuecheWach` (got up after the intro), `schlaeft` (lying on the
// sofa — only ever within a cutscene), `bowleTaken`, `eisWeg`, `pizzaTaken`,
// `pizzaImOfen`, `brand` (the nap is over: evening, smoke, the ladder at the
// balcony), `kuecheDone` (down the ladder) — plus the inventory.

const P = (x: number, y: number): Vec2 => ({ x, y });
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

function at(id: string, name: string, r: Rect, walkTo: Vec2, facing: Facing, rest: Partial<HotspotDef>): HotspotDef {
  return { id, name, rect: r, walkTo, facing, ...rest };
}

/** A layer whose art is drawn in room coordinates (translated into place). */
function roomLayer(id: string, depth: number, r: Rect, art: string | ((s: GameState) => string), rest: Partial<LayerDef> = {}): LayerDef {
  const wrap = (a: string) => group(a, `translate(${-r.x} ${-r.y})`);
  return { id, depth, x: r.x, y: r.y, w: r.w, h: r.h, svg: typeof art === 'string' ? wrap(art) : (s) => wrap(art(s)), ...rest };
}

/** In front of the sofa: where the player stands up (and lies down). */
const SOFA_SPOT = P(262, 362);
const DOOR_SPOT = P(66, 346);
const FRIDGE_SPOT = P(470, 346);
const MACHINE_SPOT = P(548, 344);
const SINK_SPOT = P(694, 344);
const OVEN_SPOT = P(812, 346);
const CLOSET_SPOT = P(904, 346);
/** Behind the kitchen table, reaching across for the pot. */
const TABLE_SPOT = P(1066, 374);
const POT_ON_TABLE = P(1048, 314);
const BALCONY_SPOT = P(1300, 352);
const VIEW_SPOT = P(1470, 346);
/** At the corner of the balcony, where the ladder leans. */
const LADDER_SPOT = P(1586, 390);

/** The turntable ladder's layer: leaning on the balcony's corner. */
const LADDER_LAYER = R(1590, 210, 90, 240);
/** Where the climber's frame starts, on the ladder beside the corner. */
const CLIMB = P(KU.ladder.x - 22, KU.ladder.y + 18);

/** The walk area: the kitchen floor (not up on the sofa), through the
 *  balcony door, the balcony. */
const WALK: Vec2[] = [
  P(18, 446),
  P(18, 338),
  P(118, 338),
  P(124, 352),
  P(398, 352),
  P(406, 338),
  P(KU.balcony.x1 - 16, 338),
  P(KU.balcony.x1 - 8, 446),
];
/** The kitchen table and the chair knocked over in front of it. */
const TABLE_HOLE: Vec2[] = [P(888, 392), P(1118, 392), P(1118, 414), P(888, 414)];

const ovenState = (s: GameState): OvenState => (s.getFlag('brand') ? 'kohle' : s.getFlag('pizzaImOfen') ? 'backt' : 'aus');
/** Lying on the sofa: before the intro got the player up, and during the nap. */
const lying = (s: GameState) => !s.getFlag('kuecheWach') || !!s.getFlag('schlaeft');

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

// ---- the coffee ------------------------------------------------------------------------

async function takePot(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('bowleTaken');
  ctx.addItem('bowlekanne');
  await ctx.repaint();
  await ctx.playerSay('Die Kaffeekanne! Gestern war sie die Bowleschüssel.');
  await ctx.playerSay('Mit Ananas. Und einer Kippe. Die Party hatte Stil.');
}

/** Pour the punch away and rinse the pot. */
async function rinsePot(ctx: ScriptContext): Promise<void> {
  ctx.removeItem('bowlekanne');
  ctx.sfx('open');
  await ctx.playerSay('Tschüss, Bowle. Tschüss, Kippe. Ich spül einmal kräftig nach ...');
  ctx.addItem('kanne', { silent: true });
  await ctx.playerSay('Sauber. Also: wohnheimsauber.');
}

/** The pot on the machine: the last load of coffee brews. */
async function brew(ctx: ScriptContext): Promise<void> {
  ctx.removeItem('kanne');
  const pot = ctx.layerObj('brueh');
  const st = ctx.layerObj('dampf');
  pot.setVisible(true);
  await ctx.playerSay('Kanne drauf. Filter rein, das letzte Kaffeepulver aus der Dose, Wasser. Und los.');
  ctx.setFlag('kaffeeGekocht');
  st.setAlpha(0).setVisible(true);
  void ctx.tween(st, { alpha: 1 }, 600);
  for (let k = 0; k < 4; k++) {
    ctx.sfx('step');
    await ctx.wait(450);
  }
  await ctx.playerSay('*Blubb. Röchel. Gurgel.*');
  await ctx.tween(st, { alpha: 0 }, 600);
  st.setVisible(false);
  pot.setVisible(false);
  ctx.addItem('kaffee');
  await ctx.playerSay('Fertig. Eine ganze Kanne. Schwarz und kochend heiß.');
}

/** "Benutze Kaffee": far too hot to drink. */
export async function drinkCoffee(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('kaffeeVerbrannt')) {
    ctx.setFlag('kaffeeVerbrannt');
    ctx.sfx('deny');
    await ctx.playerSay('*Schlürf* AUTSCH! Heiß! Heiß, heiß, heiß!');
    await ctx.playerSay('Meine Zunge ist taub. Der kommt direkt aus der Hölle. Da trinke ich so bald keinen Schluck.');
  } else {
    await ctx.playerSay('Noch immer viel zu heiß. Den kann man nicht trinken, nur anschauen.');
  }
  if (ctx.easyMode) await ctx.playerSay('So heiß, damit könnte man glatt Eis schmelzen.');
}

/** Hot coffee on the ice: the freezer thaws, the pizza comes free. */
async function thaw(ctx: ScriptContext): Promise<void> {
  ctx.removeItem('kaffee');
  await ctx.playerSay('Wenn ich ihn schon nicht trinken kann ... Gletscher, mach dich auf was gefasst.');
  ctx.sfx('zap');
  await ctx.wait(400);
  ctx.setFlag('eisWeg');
  ctx.sfx('open');
  await ctx.repaint();
  await ctx.playerSay('*Zisch!* Es dampft, es knackt, es tropft ... und die Klappe geht auf!');
  await ctx.playerSay('Die Kanne stell ich zurück. Das war das letzte Kaffeepulver. Schade drum.');
  await ctx.playerSay('Aber die Pizza ist frei.');
}

async function takePizza(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('pizzaTaken');
  ctx.addItem('pizza');
  await ctx.repaint();
  await ctx.playerSay('Steinofenpizza Diavolo. Mindestens haltbar bis ... das lese ich lieber nicht.');
}

// ---- the nap and the fire --------------------------------------------------------------

/** Pizza into the oven, highest setting — and the player, still tired, falls asleep. */
async function bakePizza(ctx: ScriptContext): Promise<void> {
  const me = ctx.activeCharId;
  ctx.removeItem('pizza');
  ctx.sfx('open');
  ctx.setFlag('pizzaImOfen');
  await ctx.repaint();
  await ctx.playerSay('Pizza rein. Temperatur: höchste Stufe. Oberhitze, Unterhitze, Grill. Alles. Ich hab Hunger.');
  await ctx.playerSay('„Backzeit: zwölf bis fünfzehn Minuten.“ So lange setz ich mich hin.');
  await ctx.walkTo(me, SOFA_SPOT.x, SOFA_SPOT.y);
  ctx.face(me, 'down');
  await ctx.playerSay('Nur kurz ... die Augen zu ...');
  await ctx.playerSay('Hätte ich den Kaffee doch ... getrunken ...');
  // Down on the sofa.
  void ctx.animate(me, 'weg');
  ctx.setFlag('schlaeft');
  await ctx.repaint();
  await ctx.playerSay('Chrrr ... pfffh ...');

  // An hour later.
  const card = ctx.layerObj('zeit');
  card.setAlpha(0).setVisible(true);
  await ctx.tween(card, { alpha: 1 }, 900);
  ctx.setFlag('brand');
  await ctx.repaint();
  // (The ladder is there from now on — but not yet: it swings in below.)
  const lad = ctx.layerObj('leiter');
  const man = ctx.layerObj('feuerwehrmann');
  lad.setY(LADDER_LAYER.y + 260);
  man.setY(FIREMAN.y + 260);
  await ctx.wait(2200);
  const smoke = ctx.layerObj('qualm');
  smoke.setAlpha(0.85);
  await ctx.tween(card, { alpha: 0 }, 900);
  card.setVisible(false);
  await ctx.playerSay('Chrrr ... *hust* ... chrrr ...');

  // The fire brigade: a siren far down, blue light — the camera goes out to
  // the balcony, where the turntable ladder swings in, a man on top.
  ctx.playMusic('martinshorn');
  await ctx.wait(1500);
  await ctx.panCamera(KU.w - 480, undefined, 2400);
  // The ladder extends with him on top.
  ctx.sfx('step');
  await Promise.all([
    ctx.tween(lad, { y: LADDER_LAYER.y, ease: 'Sine.easeOut' }, 1800),
    ctx.tween(man, { y: FIREMAN.y, ease: 'Sine.easeOut' }, 1800),
  ]);
  ctx.sfx('thunder');
  await ctx.say('feuerwehr', 'FEUERWEHR! Ist da jemand drin?!');
  await ctx.wait(500);
  await ctx.say('feuerwehr', 'Riecht nach Pizza. Und nach Student.');
  // Back to the sofa.
  await ctx.followPlayer(1800);

  // Awake: sit up, cough, and run to the oven.
  ctx.setFlag('schlaeft', false);
  await ctx.repaint();
  const sit = ctx.layerObj('sitzend');
  sit.setVisible(true);
  await ctx.playerSay('*Hust* Was ... Rauch? Blaulicht? ... DIE PIZZA!');
  sit.setVisible(false);
  await ctx.animate(me, null);
  await ctx.walkTo(me, OVEN_SPOT.x, OVEN_SPOT.y);
  ctx.face(me, 'up');
  ctx.sfx('open');
  await ctx.playerSay('Ofen aus! Tür auf!');
  const puffs = ctx.layerObj('rauch');
  puffs.setPosition(768, 170).setAlpha(0.3);
  await ctx.tween(puffs, { y: 120, alpha: 1, ease: 'Sine.easeOut' }, 700);
  await ctx.playerSay('*Hust, hust* Die Pizza ist ein schwarzes Rad. Pizza Carbonara, im wahrsten Sinne.');
  await ctx.tween(smoke, { alpha: 0.35 }, 1500);
  ctx.playMusic('wg-kater');
  await ctx.say('feuerwehr', 'Hallo! Junger Mensch! Hier draußen, am Balkon!');
  await ctx.say('feuerwehr', 'Eure Küchentür hat ja keinen Griff. Also kommst du über die Leiter. Ich wart hier.');
  ctx.face(me, 'right');
  if (ctx.easyMode) await ctx.playerSay('Über die Leiter. Vom Balkon. Na dann.');
}

/** Down the turntable ladder — and off by bus into town. */
async function climbDown(ctx: ScriptContext): Promise<void> {
  const me = ctx.activeCharId;
  /** A point `dy` further down the ladder from (x, y). */
  const down = (x: number, y: number, dy: number) => ({ x: x + dy * LADDER_SLANT, y: y + dy });
  await ctx.playerSay('Dann mal los. Nicht nach unten gucken. Nicht nach unten gucken.');
  await ctx.say('feuerwehr', 'Ich geh vor. Eine Sprosse nach der anderen.');
  // He goes first, down along the ladder (it leans out: not straight down).
  const man = ctx.layerObj('feuerwehrmann');
  await ctx.tween(man, { ...down(FIREMAN.x, FIREMAN.y, 260), ease: 'Sine.easeIn' }, 1400);
  man.setVisible(false);
  ctx.place('feuerwehr', FIREMAN.x + 60, 446);
  // Over the railing and onto the ladder, from where the player stands.
  const p = ctx.actor(me);
  const c = ctx.layerObj('kletterer');
  c.setPosition(p.x - 32, p.y - 117).setVisible(true);
  void ctx.animate(me, 'weg');
  ctx.sfx('step');
  await ctx.tween(c, { x: CLIMB.x, y: CLIMB.y, ease: 'Sine.easeInOut' }, 800);
  // Down, rung by rung.
  await ctx.tween(c, { ...down(CLIMB.x, CLIMB.y, 60), ease: 'Linear' }, 1600);
  ctx.place(me, c.x + 32, c.y + 117); // (the voice goes along)
  await ctx.playerSay('Siebter Stock. Ich hab nach unten geguckt.');
  ctx.sfx('step');
  await ctx.tween(c, { ...down(CLIMB.x, CLIMB.y, 260), ease: 'Sine.easeIn' }, 2200);
  c.setVisible(false);
  ctx.setFlag('kuecheDone');
  await ctx.say('feuerwehr', 'Na also. Und kauf eurem Rauchmelder eine Batterie!');
  await ctx.playerSay('Mach ich. Und jetzt schnell zur Haltestelle: Der Fünfer fährt runter in die Stadt.');
  await ctx.goToRoom('neckar', 'bus');
}

// ---- hotspots ------------------------------------------------------------------------

const notThere = 'Damit krieg ich den Vierkant auch nicht gedreht.';

const HOTSPOTS: HotspotDef[] = [
  at('tuer', 'Küchentür', R(14, 104, 98, 212), DOOR_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Die Küchentür. Der Griff ist weg. Da ist nur noch das Loch für den Vierkant.');
        await ctx.playerSay('Und ein Zettel: „WO IST DER GRIFF?!“ Gute Frage.');
      },
      open: async (ctx) => {
        await ctx.playerSay(ctx.flag('brand') ? 'Immer noch kein Griff. Die Feuerwehr hat recht: über den Balkon.' : 'Ohne Griff geht die nicht auf. Den Vierkant krieg ich mit den Fingern nicht gedreht.');
        if (!ctx.flag('brand')) await ctx.once('tuerZu', async () => {
          await ctx.playerSay('Ich bin in der Wohnheimküche eingesperrt. Mit dem Abwasch.');
          if (ctx.easyMode) await ctx.playerSay('Erst mal Kaffee. Dann seh ich weiter.');
        });
      },
      pull: 'Woran denn? Da ist kein Griff.',
      push: 'Die Tür geht nach innen auf. Drücken bringt nichts. Ziehen ginge, mit Griff.',
      use: 'Ohne Griff geht die nicht auf.',
      talkto: async (ctx) => {
        await ctx.playerSay('Hallo? Ist da draußen jemand?');
        await ctx.wait(800);
        await ctx.playerSay('Samstagnachmittag im Wohnheim. Die schlafen alle noch.');
      },
      pickup: 'Die ganze Tür? Die hängt fest. Im Gegensatz zum Griff.',
    },
    onItem: { use: { bowlekanne: notThere, kanne: notThere, kaffee: notThere, pizza: notThere, euro: 'Mit der Münze? Die passt nicht in den Vierkant. Ich hab’s probiert.' } },
  }),
  at('schalter', 'Lichtschalter', R(110, 204, 16, 20), DOOR_SPOT, 'up', {
    on: {
      lookat: 'Der Lichtschalter.',
      use: 'Klick. Klick. Die Neonröhre flackert, egal was ich mache.',
      push: 'Klick. Klick. Die Neonröhre flackert, egal was ich mache.',
    },
  }),
  at('girlande', 'Girlande', R(104, 56, 308, 50), SOFA_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('„HAPPY BIRTHDAY JÖRG“. Ich kenn keinen Jörg.');
        await ctx.playerSay('Aber ich hab auf ihn angestoßen. Mehrmals.');
      },
      pickup: 'Die bleibt hängen. Jörg soll ja was davon haben.',
    },
  }),
  at('hirsch', 'Röhrender Hirsch', R(200, 122, 124, 88), SOFA_SPOT, 'up', {
    on: {
      lookat: 'Ein röhrender Hirsch, Öl auf Leinwand. Mit Partyhütchen. Das ist Kunst.',
      pickup: 'Der gehört zur Küche. Seit 1974.',
      talkto: 'Röööhr! ... Er röhrt nicht zurück. Auch verkatert.',
    },
  }),
  at('sofa', 'Sofa', R(124, 228, 272, 112), SOFA_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        if (ctx.flag('brand')) await ctx.playerSay('Da hab ich geschlafen. Zweimal. Und das zweite Mal hat es die Feuerwehr gebraucht.');
        else await ctx.playerSay('Das Küchensofa. Vom Sperrmüll, wie alles hier. Riecht nach Bier und Chips.');
      },
      use: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Ich glaub, ich hab für heute genug geschlafen.' : 'Hinsetzen? Dann schlaf ich sofort wieder ein.'),
      push: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Ich glaub, ich hab für heute genug geschlafen.' : 'Hinsetzen? Dann schlaf ich sofort wieder ein.'),
      pickup: 'Das Sofa haben vier Leute in den siebten Stock geschleppt. Ich krieg’s nicht mal bis zur Tür.',
    },
  }),
  at('kuehlschrank', 'Kühlschrank', R(412, 220, 92, 98), FRIDGE_SPOT, 'up', {
    on: {
      lookat: 'Der Kühlschrank. Jeder hat sein Fach, keiner hält sich dran.',
      open: async (ctx) => {
        ctx.sfx('open');
        await ctx.playerSay('Senf. Drei leere Bier. Jörgs Joghurt, mit Namensschild. Und im Gemüsefach entsteht neues Leben.');
        await ctx.playerSay('Nichts zu essen. Also nichts, was ich essen würde.');
      },
      close: 'Ist zu. Und das ist auch besser so.',
      pickup: 'Der ist schwerer als das Sofa.',
    },
    onItem: {
      use: {
        kaffee: 'Zum Abkühlen in den Kühlschrank? Bis der kalt ist, bin ich wieder eingeschlafen.',
        bowlekanne: 'Bowle kalt stellen? Die ist schon kalt. Und eklig.',
      },
    },
  }),
  at('flyer', 'Goa-Flyer', R(422, 226, 46, 58), FRIDGE_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Ein Flyer: „GOA — heute Nacht — Ort: ???“');
        await ctx.playerSay('Heute Nacht! Ich muss hier raus. Und rausfinden, wo die steigt.');
        if (ctx.easyMode) await ctx.playerSay('Wenn das einer weiß, dann Ali. Im Picasso, unten in der Stadt.');
      },
      pickup: 'Der bleibt hängen. Ich hab ihn im Kopf: heute Nacht, im Wald, Ort unbekannt.',
    },
  }),
  at('gefrierfach', 'Gefrierfach', R(406, 164, 100, 70), FRIDGE_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        if (!ctx.flag('eisWeg')) {
          await ctx.playerSay('Das Gefrierfach. Oder besser: der Gletscher. Hier hat mal wieder keiner abgetaut.');
          await ctx.playerSay('Im Eis steckt eine Tiefkühlpizza. Mein Magen knurrt.');
        } else if (!ctx.flag('pizzaTaken')) await ctx.playerSay('Aufgetaut. Und die Pizza ist frei.');
        else await ctx.playerSay('Leer. Bis auf eine Packung Erbsen, die schon ihre eigene Postleitzahl hat.');
      },
      open: async (ctx) => {
        if (ctx.flag('eisWeg')) {
          if (!ctx.flag('pizzaTaken')) await takePizza(ctx);
          else await ctx.playerSay('Steht schon offen. Da ist nichts mehr drin, was ich will.');
          return;
        }
        ctx.sfx('deny');
        await ctx.playerSay('Festgefroren. Die Klappe geht keinen Millimeter auf.');
        await ctx.playerSay(ctx.easyMode ? 'Mit was richtig Heißem könnte ich das Eis schmelzen.' : 'Abtauen dauert Stunden. Die hab ich nicht.');
      },
      pickup: async (ctx) => {
        if (ctx.flag('eisWeg') && !ctx.flag('pizzaTaken')) {
          await takePizza(ctx);
          return;
        }
        if (ctx.flag('eisWeg')) await ctx.playerSay('Die Erbsen? Die leben da drin. Die lass ich in Ruhe.');
        else await ctx.playerSay('Die Pizza steckt im Eis wie ein Mammut im Gletscher. Mit bloßen Händen keine Chance.');
      },
      pull: 'Festgefroren. Ich reiß mir eher den Arm aus als die Klappe auf.',
      push: 'Da tut sich nichts. Das Eis ist härter als ich.',
    },
    onItem: {
      use: {
        kaffee: (ctx) => (ctx.flag('eisWeg') ? ctx.playerSay('Das Eis ist schon weg.') : thaw(ctx)),
        bowlekanne: 'Bowle aufs Eis? Dann hab ich Bowle-Eis. Ich brauch was Heißes.',
        kanne: 'Mit der leeren Kanne aufs Eis hauen? Dann ist die Kanne kaputt. Das Eis nicht.',
        pizza: 'Die bleibt jetzt draußen.',
        euro: 'Mit der Münze Eis kratzen? Bis ich durch bin, ist Weihnachten.',
      },
    },
  }),
  at('kaffeemaschine', 'Kaffeemaschine', R(508, 186, 62, 64), MACHINE_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Eine Filterkaffeemaschine, „Aroma 2000“. Älter als ich.');
        if (ctx.flag('eisWeg')) await ctx.playerSay('Die Kanne steht wieder drauf. Leer.');
        else if (!ctx.flag('kaffeeGekocht')) await ctx.playerSay('Die Kanne fehlt.');
      },
      use: async (ctx) => {
        if (ctx.flag('kaffeeGekocht')) {
          await ctx.playerSay('Das Kaffeepulver ist alle. Ich hab das Letzte rausgekratzt.');
          return;
        }
        await ctx.playerSay('Ohne Kanne läuft der Kaffee direkt auf die Arbeitsplatte. Wo ist die Kanne?');
        if (ctx.easyMode && !ctx.flag('bowleTaken')) await ctx.playerSay('Gestern stand sie auf dem Küchentisch. Mit Bowle drin, glaub ich.');
      },
      open: 'Filter: leer. Wassertank: voll. Fehlt nur die Kanne. Und der Kaffee.',
      pickup: 'Die bleibt hier. Ohne Kaffeemaschine überlebt diese Küche keinen Montag.',
    },
    onItem: {
      use: {
        kanne: brew,
        bowlekanne: 'Mit Bowle drin? Dann gibt’s Kaffee mit Ananas und Kippe. Erst mal ausspülen.',
        kaffee: 'Der ist doch schon fertig. Und heiß. Sehr heiß.',
      },
    },
  }),
  at('kaffeedose', 'Kaffeedose', R(568, 218, 24, 32), MACHINE_SPOT, 'up', {
    on: {
      lookat: (ctx) => ctx.playerSay(ctx.flag('kaffeeGekocht') ? 'Leer. Ich hab das Letzte rausgekratzt.' : 'Die Kaffeedose. Ganz unten noch eine letzte Ladung. Genug für eine Kanne.'),
      pickup: 'Pulver ohne Maschine? Das kau ich nicht.',
      open: (ctx) => ctx.playerSay(ctx.flag('kaffeeGekocht') ? 'Leer.' : 'Genug für genau eine Kanne. Die Kanne fehlt mir noch.'),
    },
  }),
  at('toaster', 'Toaster', R(596, 218, 34, 32), MACHINE_SPOT, 'up', {
    on: {
      lookat: 'Ein Toaster. Darin ein Toast, schwarz wie die Nacht. Vermutlich von gestern um drei.',
      pickup: 'Der Toast ist eins geworden mit dem Toaster.',
      use: 'Ich hab kein Brot. Nur Kohle.',
    },
  }),
  at('schrank', 'Hängeschrank', R(486, 74, 142, 80), MACHINE_SPOT, 'up', {
    on: {
      lookat: 'Der Hängeschrank. Die Tür hängt schief. Drin: eine einsame Tasse ohne Henkel.',
      open: 'Schon offen. Und schon leer.',
      close: 'Die Tür hängt nur noch an einem Scharnier. Die geht nicht mehr zu.',
      pickup: 'Eine Tasse ohne Henkel? Für kochend heißen Kaffee? Lieber nicht.',
    },
  }),
  at('spuele', 'Spüle', R(640, 176, 108, 80), SINK_SPOT, 'up', {
    on: {
      lookat: 'Der Abwasch von gestern. Und von vorgestern. Und vom Semester davor.',
      use: 'Abspülen? Ich bin hier nur ... zu Besuch. Glaub ich.',
      pickup: 'Wenn ich da einen Teller rausziehe, stürzt alles ein.',
    },
    onItem: {
      use: {
        bowlekanne: rinsePot,
        kanne: 'Die ist sauber. Sauberer wird sie nicht.',
        kaffee: 'Den frischen Kaffee wegkippen? Nur über meine Leiche.',
        pizza: 'Auftauen unterm Wasserhahn? Dann wird sie matschig. Die gehört in den Ofen.',
      },
    },
  }),
  at('fenster', 'Fenster', R(636, 92, 112, 80), SINK_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        if (ctx.flag('brand')) await ctx.playerSay('Die Sonne geht unter. Und von unten flackert es blau.');
        else await ctx.playerSay('Draußen: Waldhäuser Ost. Ein Hochhaus neben dem anderen. Wohnheime, so weit das Auge reicht.');
      },
      open: 'Klemmt. Das ist seit den Siebzigern zu. Für frische Luft gibt’s den Balkon.',
    },
  }),
  at('musikbox', 'Musikbox', R(718, 204, 28, 18), SINK_SPOT, 'up', {
    on: {
      lookat: 'Die Musikbox von gestern. Mit der Batterie aus dem Rauchmelder drin. Inzwischen leer.',
      use: 'Nichts. Totenstille. Passt zu meinem Kopf.',
      pickup: 'Die gehört Jörg. Und Jörg hat Geburtstag. Die bleibt hier.',
    },
  }),
  at('backofen', 'Backofen', R(774, 272, 88, 42), OVEN_SPOT, 'up', {
    on: {
      lookat: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Der Backofen. Innen: ein schwarzer Kreis, der mal eine Pizza war.' : 'Der Backofen. Innen: Krümel aus drei Semestern.'),
      open: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Lieber nicht. Da drin wohnt jetzt der Rauch.' : 'Leer. Bis auf ein Blech mit Resten von ... irgendwas.'),
      close: 'Ist zu.',
      use: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Der ist aus. Und der bleibt aus.' : 'Den leeren Ofen heizen? Da wird höchstens die Küche warm. Erst muss was rein.'),
    },
    onItem: {
      use: {
        pizza: bakePizza,
        kaffee: 'Den Kaffee aufwärmen? Der ist heiß genug, glaub mir.',
        bowlekanne: 'Glühbowle? Mit Kippe? Nein.',
        kanne: 'Die Kanne ist aus Glas. Die bleibt da raus.',
      },
    },
  }),
  at('regler', 'Temperaturregler', R(838, 254, 22, 20), OVEN_SPOT, 'up', {
    on: {
      lookat: 'Der Temperaturregler. Geht bis „MAX“. Und dann noch ein Stück.',
      use: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Der ist aus. Und der bleibt aus.' : 'Den Ofen leer heizen? Erst muss was rein. Dann aber: volle Pulle.'),
      push: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Der ist aus. Und der bleibt aus.' : 'Den Ofen leer heizen? Erst muss was rein. Dann aber: volle Pulle.'),
      pull: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Der ist aus. Und der bleibt aus.' : 'Den Ofen leer heizen? Erst muss was rein. Dann aber: volle Pulle.'),
    },
    onItem: { use: { pizza: bakePizza } },
  }),
  at('herd', 'Pfanne', R(776, 236, 58, 16), OVEN_SPOT, 'up', {
    on: {
      lookat: 'Eine Pfanne mit Rührei von gestern. Das Rührei ist inzwischen eine eigene Lebensform.',
      pickup: 'Nein danke. Das Rührei guckt mich an.',
      use: 'Rührei aufwärmen? Das ist zäher als mein Kopf.',
    },
    onItem: { use: { pizza: 'In die Pfanne, zum Rührei? Nein. Die Pizza gehört in den Ofen.' } },
  }),
  at('haube', 'Dunstabzugshaube', R(776, 26, 92, 160), OVEN_SPOT, 'up', {
    on: {
      lookat: 'Die Dunstabzugshaube. Aus ihr tropft Fett. Abziehen tut sie nichts mehr.',
      use: 'Klick. Sie röchelt kurz und gibt dann auf. Kenn ich.',
    },
  }),
  at('rauchmelder', 'Rauchmelder', R(800, 26, 40, 34), OVEN_SPOT, 'up', {
    on: {
      lookat: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Er hat geschwiegen, ich hab geschlafen. Ein tolles Team.' : 'Ein Rauchmelder. Deckel offen, Batterie raus. Die steckt in der Musikbox, für die Party.'),
      use: 'Da komm ich nicht ran. Und ohne Batterie bringt’s eh nichts.',
      pickup: 'Zu hoch. Und ohne Batterie bringt’s eh nichts.',
    },
  }),
  at('besenschrank', 'Besenschrank', R(868, 108, 66, 208), CLOSET_SPOT, 'up', {
    on: {
      lookat: 'Der Besenschrank. Mit dem Putzplan dran, damit ihn auch keiner übersieht. Übersehen tut ihn trotzdem jeder.',
      open: async (ctx) => {
        ctx.sfx('open');
        await ctx.playerSay('Ein Besen, ein Eimer, drei Pfandtüten und ein Staubsauger von 1994.');
        await ctx.playerSay('Nichts, womit man Eis oder Türen aufkriegt.');
      },
      pickup: 'Den Besen? Ich fang hier nicht an aufzuräumen. Da hör ich nie wieder auf.',
    },
  }),
  at('putzplan', 'Putzplan', R(874, 126, 54, 72), CLOSET_SPOT, 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Der Putzplan. Seit Oktober hat keiner was abgehakt.');
        await ctx.playerSay('Ganz unten, in Rot: „Gefrierfach ABTAUEN!!! (nächste Woche)“. Nächste Woche ist immer nächste Woche.');
      },
      pickup: 'Den behalte ich lieber nicht. Sonst steh ich nächste Woche drauf.',
    },
  }),
  at('leergut', 'Leergut', R(938, 252, 214, 70), P(1000, 346), 'up', {
    on: {
      lookat: 'Das Leergut von gestern. Locker zwanzig Euro Pfand. Und ein gelber Sack, der gleich platzt.',
      pickup: 'Alles? Damit klirr ich durch die halbe Stadt. Das soll Jörg machen, ist seine Party.',
    },
  }),
  at('pinnwand', 'Pinnwand', R(1022, 128, 100, 80), P(1070, 350), 'up', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Fotos von gestern. Auf einem tanze ich mit Partyhütchen auf dem Tisch.');
        await ctx.playerSay('Das häng ich ab. ... Nein. Das ist Dokumentation.');
      },
      pickup: 'Lass ich hängen. Beweismittel.',
    },
  }),
  at('uhr', 'Uhr', R(1050, 64, 44, 44), P(1070, 350), 'up', {
    on: {
      lookat: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Viertel vor acht. Abends. Ich hab den Nachmittag verschlafen. Schon wieder.' : 'Zwanzig nach vier. Nachmittags. Hoffe ich.'),
    },
  }),
  at('heizung', 'Heizung', R(1034, 222, 86, 70), P(1070, 350), 'up', {
    on: {
      lookat: 'Eine Socke trocknet auf der Heizung. Die Heizung ist aus. Die Socke trocknet trotzdem. Irgendwann.',
      pickup: 'Fremde Socken fasse ich nicht an. Das ist eine Lebensregel.',
    },
  }),
  at('tisch', 'Küchentisch', R(890, 300, 228, 112), TABLE_SPOT, 'down', {
    on: {
      lookat: async (ctx) => {
        await ctx.playerSay('Der Küchentisch. Bierpong-Becher, Chips, Flaschen. Wer gewonnen hat, weiß keiner. Verloren haben alle.');
        if (!ctx.flag('bowleTaken')) await ctx.playerSay('Und mittendrin: die Kaffeekanne. Voll mit Bowle.');
      },
      pickup: 'Die Becher? Ein Ball? Chips von gestern? Ich nehm nur, was ich brauch.',
      push: 'Den Tisch? Lieber nicht. Sonst kippt das Bierpong.',
    },
  }),
  at('bowle', 'Kaffeekanne', R(POT_ON_TABLE.x - 2, POT_ON_TABLE.y - 4, 40, 36), TABLE_SPOT, 'down', {
    defaultVerb: 'pickup',
    visible: (s) => !s.getFlag('bowleTaken'),
    on: {
      lookat: 'Die Kaffeekanne! Jemand hat sie gestern als Bowleschüssel benutzt. Mit Ananas. Und einer Kippe.',
      pickup: takePot,
      use: 'Bowle von gestern? Mit Kippe drin? Nein. Einfach nein.',
    },
  }),
  at('balkontuer', 'Balkontür', R(1160, 140, 86, 186), BALCONY_SPOT, 'left', {
    on: {
      lookat: 'Die Balkontür. Steht offen. Die Raucher von gestern.',
      close: (ctx) => ctx.playerSay(ctx.flag('brand') ? 'Offen lassen! Der Rauch muss raus.' : 'Lieber offen lassen. Hier drin riecht’s nach Party.'),
      open: 'Die ist schon offen.',
    },
  }),
  {
    id: 'aussicht',
    name: 'Aussicht',
    polygon: [P(1250, 40), P(1600, 40), P(1600, 240), P(1250, 240)],
    walkTo: VIEW_SPOT,
    facing: 'up',
    on: {
      lookat: async (ctx) => {
        if (ctx.flag('brand')) {
          await ctx.playerSay('Die Sonne geht unter. Und über dem Schönbuch leuchtet ganz hinten was Lila.');
          await ctx.playerSay('Die Goa! Die fangen schon an!');
          return;
        }
        await ctx.playerSay('Was für ein Ausblick. Ganz unten die Altstadt, die Stiftskirche, das Schloss. Dahinter die Alb.');
        await ctx.playerSay('Und davor der Schönbuch. Irgendwo da drin steigt heute Nacht die Goa.');
      },
    },
  },
  at('gelaender', 'Geländer', R(1250, 240, 330, 84), VIEW_SPOT, 'up', {
    on: {
      lookat: 'Siebter Stock. Von hier sieht die Welt ganz klein aus. Und weit weg.',
      use: async (ctx) => {
        if (ctx.flag('brand')) {
          await ctx.playerSay('Nicht hier drüber. Die Leiter steht da hinten an der Ecke.');
          return;
        }
        await ctx.playerSay('Runterklettern? Vom siebten Stock? Ich bin Raver, kein Fassadenkletterer.');
        if (ctx.easyMode) await ctx.playerSay('Ohne Leiter geht hier keiner runter.');
      },
      push: 'Das hält. Zum Glück. Ich lehn mich trotzdem nicht drüber.',
    },
  }),
  at('lichterkette', 'Lichterkette', R(1250, 244, 350, 18), VIEW_SPOT, 'up', {
    on: { lookat: 'Eine Lichterkette. Aus. Wie ich.', use: 'Kein Strom auf dem Balkon. Die Steckdose ist in der Küche, hinter dem Leergut.' },
  }),
  at('aschenbecher', 'Gurkenglas', R(1338, 226, 24, 24), P(1350, 346), 'up', {
    on: { lookat: 'Ein Gurkenglas voller Kippen. Der Balkon war gestern das Raucherzimmer.', pickup: 'Igitt. Nein.' },
  }),
  at('bierkaesten', 'Bierkästen', R(1258, 260, 92, 64), P(1290, 346), 'up', {
    on: {
      lookat: 'Leergut, Teil zwei. Das Wohnheim könnte von dem Pfand ein Jahr Miete zahlen.',
      pickup: 'Zu schwer. Und volle Kästen wären mir lieber.',
      push: 'Ein Kasten als Leiter? Drei Kästen hoch, und ich bin immer noch im siebten Stock.',
    },
  }),
  at('campingstuhl', 'Campingstuhl', R(1352, 252, 54, 74), P(1380, 346), 'up', {
    on: {
      lookat: 'Ein Campingstuhl. Die Kuhle im Stoff erzählt von einer langen Nacht.',
      use: 'Nicht hinsetzen. Nicht einschlafen.',
      pickup: 'Den brauch ich nicht. Ich muss nicht sitzen. Ich muss los.',
    },
  }),
  at('tomate', 'Jörgs Tomate', R(1420, 228, 40, 96), P(1440, 346), 'up', {
    on: {
      lookat: 'Jörgs Tomate. Sie hat den Sommer nicht überlebt. Jörg hat’s noch nicht gemerkt.',
      pickup: 'Die lass ich hier. Jörg soll sie in Ruhe betrauern.',
      talkto: 'Na, Tomate? ... Ja. Ich weiß. Ich auch.',
    },
    onItem: { use: { kaffee: 'Kaffee gießen? Die ist längst tot. Den Kaffee brauch ich für was Besseres.' } },
  }),
  at('grill', 'Einweggrill', R(1466, 302, 52, 24), P(1490, 346), 'up', {
    on: {
      lookat: 'Ein Einweggrill. Einmal benutzt, wie versprochen. Seitdem steht er hier.',
      use: 'Ohne Kohle, ohne Würstchen, ohne mich.',
    },
    onItem: { use: { pizza: 'Pizza auf dem Einweggrill? Der ist kalt. Und eine Pizza gehört in den Ofen.' } },
  }),
  at('waesche', 'Wäscheständer', R(1522, 264, 72, 62), P(1556, 346), 'up', {
    on: {
      lookat: 'Ein Partyshirt mit Glitzerstern und eine Socke. Die andere Socke trocknet in der Küche.',
      pickup: 'Nicht meins. Glaub ich.',
    },
  }),
  {
    id: 'leiter',
    name: 'Drehleiter',
    polygon: [P(1608, 218), P(1650, 218), P(1680, 450), P(1636, 450)],
    walkTo: LADDER_SPOT,
    facing: 'right',
    defaultVerb: 'use',
    visible: (s) => !!s.getFlag('brand'),
    on: {
      lookat: 'Die Drehleiter der Feuerwehr. Sie lehnt am Geländer und wartet auf mich.',
      use: climbDown,
      push: climbDown,
      pull: 'Die Leiter festhalten? Das macht der Feuerwehrmann schon.',
    },
  },
  {
    id: 'feuerwehrmann',
    name: 'Feuerwehrmann',
    rect: R(FIREMAN.x + 2, FIREMAN.y + 2, 60, 70),
    walkTo: LADDER_SPOT,
    facing: 'right',
    defaultVerb: 'talkto',
    visible: (s) => !!s.getFlag('brand'),
    on: {
      lookat: 'Ein Feuerwehrmann auf der Leiter. Schnurrbart, Helm, die Ruhe selbst.',
      talkto: (ctx) => ctx.dialog('feuerwehr'),
    },
    onItem: {
      give: { euro: 'Für die Kaffeekasse? Lass mal, die brauchst du noch. Ab, runter mit dir!' },
    },
  },
];

// ---- the room ---------------------------------------------------------------------------

/** The climber's frames (the player on the ladder, from behind). */
const CLIMB_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `kueche-klettern-${f}`, width: 64, height: 120, svg: climber(f) }));
const SIT_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `kueche-sitzen-${f}`, width: 64, height: 120, svg: sitter(f) }));
const FIRE_FRAMES: SvgImageAsset[] = [0, 1].map((f) => ({ key: `kueche-feuerwehr-${f}`, width: FIREMAN.w, height: FIREMAN.h, svg: group(fireman(f), `translate(${-FIREMAN.x} ${-FIREMAN.y})`) }));

export const kuecheRoom: RoomDef = {
  id: 'kueche',
  name: 'Wohnheimküche',
  size: { w: KU.w, h: KU.h },

  layers: [
    // The view (and the window's), under the backdrop: afternoon, then sunset.
    { id: 'aussicht', depth: Layer.BEHIND, x: 0, y: 0, w: KU.w, h: KU.h, svg: (s) => view(!!s.getFlag('brand')) },
    { id: 'voegel', depth: Layer.BEHIND, x: 1700, y: 90, w: 70, h: 30, svg: swallows() },
    // The turntable ladder: under the backdrop's railing, the corner post in front.
    roomLayer('leiter', Layer.BEHIND, LADDER_LAYER, ladder(), { visible: (s) => !!s.getFlag('brand') }),
    { id: 'bg', depth: Layer.BEHIND, x: 0, y: 0, w: KU.w, h: KU.h, svg: kuecheBg() },
    { id: 'neon', depth: Layer.BEHIND, x: 480, y: 10, w: 320, h: 80, svg: group(neonGlow(), 'translate(-480 -10)') },
    roomLayer('uhr', Layer.BEHIND, R(KU.clock.x - 22, KU.clock.y - 22, 44, 44), (s) => clock(!!s.getFlag('brand'))),
    roomLayer('gefrierfach', Layer.BEHIND, R(396, 158, 120, 180), (s) => freezer(!!s.getFlag('eisWeg'), !!s.getFlag('eisWeg') && !s.getFlag('pizzaTaken'))),
    roomLayer('ofen', Layer.BEHIND, R(768, 220, 100, 100), (s) => oven(ovenState(s))),
    // The pot: back on the machine once the coffee went on the ice; on it while it brews.
    roomLayer('kanne', Layer.BEHIND, R(KU.pot.x - 2, KU.pot.y - 2, 42, 36), coffeePot(KU.pot.x, KU.pot.y, 'leer'), { visible: (s) => !!s.getFlag('eisWeg') }),
    roomLayer('brueh', Layer.BEHIND, R(KU.pot.x - 2, KU.pot.y - 2, 42, 36), coffeePot(KU.pot.x, KU.pot.y, 'kaffee'), { visible: () => false }),
    roomLayer('dampf', Layer.BEHIND, R(KU.machine.x, 160, 60, 90), steam(), { visible: () => false }),
    // The player on the sofa: asleep (breathing), sitting up.
    { id: 'schlaefer', depth: Layer.BEHIND, x: SLEEPER.x, y: SLEEPER.y, anim: 'kueche-schlaf', visible: lying },
    { id: 'sitzend', depth: Layer.BEHIND, x: SITTER.x, y: SITTER.y, anim: 'kueche-sitzen', visible: () => false },
    roomLayer('zzz', Layer.BEHIND, R(SLEEPER.x + 10, SLEEPER.y - 40, 50, 50), group(zzz(), `translate(${SLEEPER.x + 12} ${SLEEPER.y - 38})`), { visible: lying }),
    // The table with the beer pong, an occluder at its feet; the punch pot on it.
    roomLayer('tisch', KU.table.feet, R(880, 280, 250, 140), table()),
    roomLayer('bowle', KU.table.feet, R(POT_ON_TABLE.x - 4, POT_ON_TABLE.y - 22, 46, 58), coffeePot(POT_ON_TABLE.x, POT_ON_TABLE.y, 'bowle'), { visible: (s) => !s.getFlag('bowleTaken') }),
    // A fly doing the rounds of the dishes.
    { id: 'fliege', depth: Layer.FRONT, x: 690, y: 170, w: 12, h: 8, svg: '<ellipse cx="4" cy="4" rx="3" ry="2.2" fill="#1e1424"/><ellipse cx="6" cy="2" rx="3" ry="1.6" fill="#c8e0f0" opacity="0.8"/><ellipse cx="3" cy="1.6" rx="2.6" ry="1.4" fill="#c8e0f0" opacity="0.8"/>' },
    // The fire brigade: the man on the ladder, the climber, the blue light.
    { id: 'feuerwehrmann', depth: Layer.BEHIND, x: FIREMAN.x, y: FIREMAN.y, anim: 'kueche-feuerwehr', visible: (s) => !!s.getFlag('brand') },
    { id: 'kletterer', depth: Layer.BEHIND, x: CLIMB.x, y: CLIMB.y, anim: 'kueche-klettern', visible: () => false },
    // The light: afternoon, then dusk.
    { id: 'licht', depth: Layer.FRONT, x: 0, y: 0, w: KU.w, h: KU.h, svg: `<rect width="${KU.w}" height="${KU.h}" fill="#fff0b0"/>`, alpha: 0.06, visible: (s) => !s.getFlag('brand') },
    { id: 'lichtAbend', depth: Layer.FRONT, x: 0, y: 0, w: KU.w, h: KU.h, svg: `<rect width="${KU.w}" height="${KU.h}" fill="#c0507a"/>`, alpha: 0.1, visible: (s) => !!s.getFlag('brand') },
    // Smoke: puffs out of the oven, a haze under the ceiling.
    roomLayer('rauch', Layer.FRONT, R(768, 140, 110, 140), smokePuffs(), { visible: (s) => !!s.getFlag('brand'), alpha: 0.5 }),
    { id: 'qualm', depth: Layer.FRONT, x: 0, y: 0, w: KU.wall.x1, h: KU.h, svg: haze(), alpha: 0.35, visible: (s) => !!s.getFlag('brand') },
    { id: 'blaulicht', depth: Layer.FRONT, x: 0, y: 0, w: KU.w, h: KU.h, svg: blueLight(), alpha: 0.6, visible: (s) => !!s.getFlag('brand') && !s.getFlag('kuecheDone') },
    // "Eine Stunde später …" (one screen wide: the camera is at the sofa then).
    { id: 'zeit', depth: Layer.FRONT + 1, x: 0, y: 0, w: 960, h: 450, svg: timeCard(), visible: () => false },
  ],

  walkArea: WALK,
  holes: [TABLE_HOLE],
  scaling: { yTop: 338, scaleTop: 0.92, yBottom: 446, scaleBottom: 1.1 },

  music: 'wg-kater',

  assets: {
    svgImages: [...SLEEP_FRAMES, ...SIT_FRAMES, ...CLIMB_FRAMES, ...FIRE_FRAMES],
    anims: [
      { key: 'kueche-schlaf', textures: SLEEP_FRAMES.map((f) => f.key), frameRate: 1.2 },
      { key: 'kueche-sitzen', textures: SIT_FRAMES.map((f) => f.key), frameRate: 1.5 },
      { key: 'kueche-klettern', textures: CLIMB_FRAMES.map((f) => f.key), frameRate: 4 },
      { key: 'kueche-feuerwehr', textures: FIRE_FRAMES.map((f) => f.key), frameRate: 2 },
    ],
    svgActors: [VOICE_ACTOR],
  },

  entries: {
    // The start of the game: on the sofa.
    sofa: { x: SOFA_SPOT.x, y: SOFA_SPOT.y, facing: 'down' },
    balkon: { x: LADDER_SPOT.x, y: LADDER_SPOT.y, facing: 'left' },
  },

  actors: [
    // The firefighter's voice (he is a layer), just above his helmet — once he's there.
    { id: 'feuerwehr', x: FIREMAN.x + 32, y: FIREMAN.y + 112, facing: 'down' },
  ],

  async onEnter(ctx) {
    // (First, before anything is drawn: the player is the one on the sofa.)
    if (!ctx.flag('kuecheWach')) void ctx.animate(ctx.activeCharId, 'weg');
    await ctx.once('kuecheIntro', async () => {
      const me = ctx.activeCharId;
      void ctx.animate(me, 'weg');
      await ctx.wait(1400);
      await ctx.playerSay('Chrrr ... pfffh ... chrrr ...');
      await ctx.playerSay('Nur noch fünf Minuten, Mama ...');
      ctx.layerObj('neon').setAlpha(0.2);
      ctx.sfx('zap');
      await ctx.wait(300);
      ctx.layerObj('neon').setAlpha(1);
      // Up, slowly.
      ctx.setFlag('kuecheWach');
      await ctx.repaint();
      const sit = ctx.layerObj('sitzend');
      sit.setVisible(true);
      await ctx.playerSay('Hm? Wo ... bin ich?');
      await ctx.playerSay('Ach so. Die Küche vom Wohnheim. Ich bin auf dem Sofa eingepennt.');
      sit.setVisible(false);
      await ctx.animate(me, null);
      ctx.face(me, 'down');
      await ctx.playerSay('Gestern war Küchenparty. Das sieht man. Und das spür ich. Mein Kopf ...');
      await ctx.playerSay('Kaffee. Ich brauche dringend einen Kaffee.');
      await ctx.playerSay('Heute Nacht steigt im Wald eine Goa. Bis dahin muss ich wieder fit sein.');
      if (ctx.easyMode) await ctx.playerSay('Die Kaffeemaschine steht neben dem Kühlschrank.');
    });
  },

  ambients: [
    {
      // The neon tube flickers, as neon tubes do.
      every: [2500, 7000],
      run: async (ctx) => {
        const o = ctx.layerObj('neon');
        for (const a of [0.15, 1, 0.4, 0.9, 0.2, 1]) await ctx.tween(o, { alpha: a }, 60, { skippable: false });
      },
    },
    {
      // Z's rise off the sleeper.
      every: [100, 300],
      run: async (ctx) => {
        if (!lying(ctx.state)) return;
        const z = ctx.layerObj('zzz');
        z.setPosition(SLEEPER.x + 10, SLEEPER.y - 30).setAlpha(0);
        await ctx.tween(z, { y: SLEEPER.y - 52, alpha: 1, ease: 'Sine.easeOut' }, 1100, { skippable: false });
        await ctx.tween(z, { y: SLEEPER.y - 70, x: SLEEPER.x + 18, alpha: 0, ease: 'Sine.easeIn' }, 1100, { skippable: false });
      },
    },
    {
      // A fly does the rounds: the dishes, the table, the pizza box by the sofa.
      every: [600, 2400],
      run: async (ctx) => {
        const f = ctx.layerObj('fliege');
        const spots: Array<[number, number]> = [[690, 170], [720, 196], [660, 210], [700, 150], [980, 320], [1040, 300], [210, 340], [560, 230]];
        const [tx, ty] = pick(spots);
        const mid = { x: (f.x + tx) / 2 + (Math.random() - 0.5) * 80, y: Math.min(f.y, ty) - 30 - Math.random() * 40 };
        await ctx.tween(f, { x: mid.x, y: mid.y, ease: 'Sine.easeOut' }, 500, { skippable: false });
        await ctx.tween(f, { x: tx, y: ty, ease: 'Sine.easeIn' }, 500, { skippable: false });
      },
    },
    {
      // Birds over the city, now and then.
      every: [6000, 13000],
      run: async (ctx) => {
        const b = ctx.layerObj('voegel');
        const y = 70 + Math.random() * 80;
        const ltr = Math.random() < 0.5;
        b.setFlipX(!ltr).setPosition(ltr ? 1150 : 1700, y);
        await ctx.tween(b, { x: ltr ? 1700 : 1150, y: y - 30 + Math.random() * 60, ease: 'Sine.easeInOut' }, 4200, { skippable: false });
      },
    },
    {
      // After the fire: smoke still curls out of the oven, the blue light flashes.
      every: [200, 500],
      run: async (ctx) => {
        if (!ctx.flag('brand') || ctx.busy) return;
        const r = ctx.layerObj('rauch');
        r.setPosition(768, 140 + 10).setAlpha(0);
        await ctx.tween(r, { y: 100, alpha: 0.45, ease: 'Sine.easeOut' }, 1600, { skippable: false });
        await ctx.tween(r, { y: 70, alpha: 0, ease: 'Sine.easeIn' }, 1600, { skippable: false });
      },
    },
    {
      every: [60, 120],
      run: async (ctx) => {
        if (!ctx.flag('brand') || ctx.flag('kuecheDone')) return;
        const b = ctx.layerObj('blaulicht');
        await ctx.tween(b, { alpha: 0.9 }, 140, { skippable: false });
        await ctx.tween(b, { alpha: 0.15 }, 260, { skippable: false });
        await ctx.tween(b, { alpha: 0.8 }, 120, { skippable: false });
        await ctx.tween(b, { alpha: 0.1 }, 420, { skippable: false });
      },
    },
  ],

  hotspots: HOTSPOTS,
};
