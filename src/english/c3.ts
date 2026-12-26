import { engine } from '../engine/Engine';
import type { GameState } from '../engine/GameState';
import type { ScriptContext } from '../engine/ScriptContext';
import type { AmbientDef, ItemDef, Script } from '../engine/types';
import { C3_ICONS } from './art/c3icons';
import { AWAY, giveTurn, turnTaken } from './c2';
import { t } from './lang';

export { C3_ICONS };

/**
 * Chapter 3, "A Very Loud Problem": what every chapter-3 room shares (spec
 * chapter3-spec.md §3, §4.4, §6.0, §6.17). Chapter 2's shared code
 * (`c2.ts`: Wanda, the phone, the turns, `easy`, `wandaSay`, `wordGag`) is
 * reused as it is; its chapter-3 parts (Wanda's spots and item reactions,
 * `goalLines` with `C3_ROWS`, the `wanda2` rows, the calls) live there,
 * gated by `c3Started`.
 *
 * - `c3`, `bandComplete`: the two conditions every room asks;
 * - `C3_ROWS`, `c3GoalLines`: "What now?" (Wanda's, or the cuckoo's in the
 *   attic before Wanda comes) — `goalLines` in `c2.ts` hands chapter 3 here;
 * - `C3_EASY`: Kit's easy lines (and Wanda's rhyme hints), one German each;
 * - `C3_ITEMS`, `C3_ICONS`, `c3Items`: the eight new items, their icons and
 *   the inventory fix-up from the flags (call it in every chapter-3 room's
 *   `onEnter`);
 * - `c3Hooks`: what only a room can stage (`unfoldPhoto`, `startRoof`);
 * - `roofStarter`, `giveRoofTurn`, `startRoof`: the turn `c3ToRoof` and the
 *   trip to the roof once the band is complete (every revisited room).
 *
 * Like `c2.ts`, this file never imports a room module: the rooms import it
 * and fill `c3Hooks` at import time, and a cycle through a room would hit a
 * temporal-dead-zone error at load time:
 *
 *   import { c3Hooks } from '../c3';
 *   c3Hooks.startRoof = roofArrival;
 *
 * `c2.ts` and this file import each other (`goalLines` needs `c3GoalLines`;
 * the roof starter needs the turns). That cycle is safe only while neither
 * file uses the other's exports at its top level: keep every use inside a
 * function body.
 */

const on = (s: GameState, k: string): boolean => !!s.getFlag(k);

/** Chapter 3 has started (the chapter card is over). */
export const c3 = (s: GameState): boolean => on(s, 'c3Started');

/** All three band members have joined Dad's call to the roof (spec §6.0):
 *  Dad is a Viking, Mr Bellows has his voice and his hair, Mrs Twigg plays. */
export const bandComplete = (s: GameState): boolean =>
  on(s, 'c3DadReady') && on(s, 'c3BellowsVoice') && on(s, 'c3BellowsHair') && on(s, 'c3TwiggJoined');

// ---- hooks: what the rooms stage for the shared code ----------------------------------------

export interface C3Hooks {
  /** attic: the photo unfolds (spec §6.4b) — the `photoclose` close-up,
   *  Kit's lines, Peanut's toots, "Mr Bellows with HAIR… Grandpa's TURBO
   *  HAIR!". Run by the `bandphoto` Look while `!c3BandKnown`, only in the
   *  attic (the hatch gates keep the photo there until it is known), with
   *  `c3BandKnown` already set. Unset (or outside the attic): Kit's lines
   *  of §6.4b without the close-up and the toots (`PHOTO`). */
  unfoldPhoto?: Script;
  /** roof: the trip to the roof and the roof arrival (spec §6.17): Kit's
   *  "That's everybody!", `stopMusic`, the card, `goToRoom('roof',
   *  'window')`, then the arrival's lines in the roof (its `onEnter`, or the
   *  rest of this script after `goToRoom`). Run by `startRoof` (after the
   *  turn `c3ToRoof`, in whichever revisited room the band was completed),
   *  with `c3RoofArrived` already set. Unset: the stub in `startRoof`. */
  startRoof?: Script;
}

/** Filled by the room modules at import time (see the file comment). */
export const c3Hooks: C3Hooks = {};

// ---- lines used in more than one place ----------------------------------------------------

const TOOT = t('Toot!', 'Töröö!');

/** Kit's lines of the photo scene (spec §6.4b rows 2, 3, 4, 6, 8, 10), for
 *  the attic's `unfoldPhoto` and the fallback without it. */
export const PHOTO = {
  MORE: t('There are MORE Vikings!', 'Da sind noch MEHR Wikinger!'),
  BELLOWS: t('Is that… MR BELLOWS? With HAIR?!', 'Ist das … HERR BELLOWS? Mit HAAREN?!'),
  TWIGG: t('And on the drums… MRS TWIGG?!', 'Und am Schlagzeug … FRAU TWIGG?!'),
  WORDS: t('"Words: Miss Twigg." The words are HERS!', '„Text: Miss Twigg.“ Der Text ist von IHR!'),
  BAND: t("Let's bring the band back!", 'Holen wir die Band zurück!'),
  HAIR: t("Mr Bellows with HAIR… Grandpa's TURBO HAIR!", 'Herr Bellows mit HAAREN … Opas TURBO-HAARE!'),
};

/**
 * Kit's easy-mode hint lines of chapter 3 (spec §4.2, §4.4): the keys `R1`…
 * `R22` are the rows of `C3_ROWS` (`R5A` is row 5a), the others step-only
 * lines. Use the same constants wherever a step plays one, so each keeps its
 * one German: `await easy(ctx, C3_EASY.R6)`. The `RHYME_*` lines are
 * Wanda's, in easy mode only, after a wrong word in the song (§5.10):
 * `if (ctx.easyMode) await ctx.say('wanda', C3_EASY.RHYME_SONG)`.
 */
export const C3_EASY = {
  R1: t("The capsule tin. In Grandpa's box!", 'Die Kapseldose. In Opas Kiste!'),
  R2: t('The box "DAD"! Let\'s open it!', 'Die Kiste „DAD“! Machen wir sie auf!'),
  /** Row 3, and step 2's line 30 s after the box (once, `once:c3PhotoEasy`). */
  R3: t("The photo in my pocket is folded. Let's look at it!", 'Das Foto in meiner Tasche ist gefaltet. Schauen wir es uns an!'),
  R4: t('TURBO HAIR! In the capsule tin!', 'TURBO-HAARE! In der Kapseldose!'),
  R5A: t("Let's push the leaf!", 'Schieben wir das Blatt weg!'),
  R5B: t("Let's use Peanut with the leaf!", 'Benutzen wir Peanut mit dem Blatt!'),
  R6: t('No hot water, no shower! The little door under the stairs!', 'Kein heißes Wasser, keine Dusche! Die kleine Tür unter der Treppe!'),
  R7: t("I've got them! Let's give Dad his gold trousers!", 'Ich habe sie! Geben wir Papa seine goldene Hose!'),
  R8: t("Grandma knits! Let's give her the trousers!", 'Oma strickt! Geben wir ihr die Hose!'),
  R8B: t('Wait… Here he comes!', 'Warte … Da kommt er!'),
  R10: t("Grandma's tea with honey! Let's give him the flask!", 'Omas Tee mit Honig! Geben wir ihm die Thermoskanne!'),
  R11: t("Let's give him the photo!", 'Geben wir ihm das Foto!'),
  R12: t("Let's give him the TURBO HAIR!", 'Geben wir ihm die TURBO-HAARE!'),
  R13: t("Grandma's watering can! Let's use it with Mr Bellows!", 'Omas Gießkanne! Benutzen wir sie mit Herrn Bellows!'),
  R15: t("Let's ask Mr Bellows for the chalk!", 'Fragen wir Herrn Bellows nach der Kreide!'),
  R15B: t('Chalk! Mr Bellows has got chalk. At the market!', 'Kreide! Herr Bellows hat Kreide. Auf dem Markt!'),
  R16: t("Let's use the chalk with the blackboard!", 'Benutzen wir die Kreide mit der Tafel!'),
  R17: t("Let's talk to Mrs Twigg and show her the photo!", 'Reden wir mit Frau Twigg und zeigen ihr das Foto!'),
  R18: t("The plant! Let's tell her: the plant needs her words!", 'Die Pflanze! Sagen wir ihr: Die Pflanze braucht ihren Text!'),
  R19: t("Something big and empty… the toy elephant! Let's knock on it!", 'Etwas Großes und Leeres … der Spielzeugelefant! Klopfen wir drauf!'),
  R20: t("Dad's soap! Let's use it with Mr Bellows!", 'Papas Seife! Benutzen wir sie mit Herrn Bellows!'),
  R21: t("Grandma LOVES watering! Let's give her the watering can!", 'Oma LIEBT Gießen! Geben wir ihr die Gießkanne!'),
  R22: t('Peanut! In the drum! Empty things are LOUD!', 'Peanut! In die Trommel! Leere Sachen sind LAUT!'),
  /** Step 3: after the first giggle (only while `!c3HatchFree`). */
  LEAF: t('Something small… with a trunk… Peanut!', 'Etwas Kleines … mit einem Rüssel … Peanut!'),
  /** Step 10: after the wrong rules PLEASE STOP! and PLEASE RUN! (§6.14b, c). */
  RULE_DONT: t(`A rule with DON'T! Like at school: "DON'T RUN!"`, 'Eine Regel mit NICHT! Wie in der Schule: „NICHT RENNEN!“'),
  /** Step 10: after the wrong rule DON'T SING! (§6.14d). */
  RULE_LIKE: t(`Like at school: "DON'T RUN!"`, 'Wie in der Schule: „NICHT RENNEN!“'),
  /** Step 15 (Wanda's, easy mode): the rhyme hints of the four verses. */
  RHYME_SONG: t('It sounds like "strong": -ong!', 'Es klingt wie „strong“: -ong!'),
  RHYME_FUN: t('It sounds like "run": -un!', 'Es klingt wie „run“: -un!'),
  RHYME_MICE: t('It sounds like "nice": -ice!', 'Es klingt wie „nice“: -ice!'),
  RHYME_BED: t('It sounds like "red": -ed!', 'Es klingt wie „red“: -ed!'),
};

// ---- "What now?" (spec §4.4) --------------------------------------------------------------

/** One row of the chapter-3 table: while `when` holds, in `room` (null: any
 *  room) Wanda (or the cuckoo) says `normal` and, in easy mode, Kit says
 *  `easy`; anywhere else Wanda says `go(here)`. */
export interface C3Row {
  /** The row's number in spec §4.4 ('5a', '21b', …). */
  id: string;
  when: (s: GameState) => boolean;
  room: string | null;
  normal?: string;
  easy?: string;
  go: (here: string) => string;
}

const GO_ATTIC = t('The capsule tin! Back to the attic!', 'Die Kapseldose! Zurück auf den Dachboden!');
const GO_KITCHEN = t('Your dad! Back to your house, Kit!', 'Dein Papa! Zurück zu dir nach Hause, Kit!');
/** The kitchen's `go` line inside the house (Kit's bedroom, the attic): she
 *  is at home already (a decision of the foundation; spec §4.4 has one line). */
const GO_KITCHEN_DOWN = t('Your dad! Down to the kitchen, Kit!', 'Dein Papa! Runter in die Küche, Kit!');
const GO_MARKET = t("Mr Bellows! Let's go to the market!", 'Herr Bellows! Lass uns zum Markt gehen!');
const GO_CANAL = t("Somebody is running at the canal. In green! Let's go!", 'Am Kanal rennt jemand. In Grün! Los!');
const GO_ROOF = t('The band is ready! Everybody to the roof!', 'Die Band ist bereit! Alle aufs Dach!');
/** Every row met: only with `c3PlantAsleep` (row 22 is the last row). */
const C3_ALL_DONE = t('Hooray! The plant is asleep!', 'Hurra! Die Pflanze schläft!');
/** After TO BE CONTINUED…, in the rain on the roof: the round window leads into chapter 4 (chapter4-spec.md §1.3). */
const C3_RAIN = t("It's raining! Go in, Kit! The round window!", 'Es regnet! Geh rein, Kit! Das runde Fenster!');
const C3_RAIN_EASY = t("The round window! Let's go in!", 'Das runde Fenster! Gehen wir rein!');

const goAttic = () => GO_ATTIC;
const goKitchen = (here: string) => (here === 'bedroom' || here === 'attic' ? GO_KITCHEN_DOWN : GO_KITCHEN);
const goMarket = () => GO_MARKET;
const goCanal = () => GO_CANAL;
const goRoof = () => GO_ROOF;
const not = (k: string) => (s: GameState) => !on(s, k);

/** Spec §4.4's table, in its order. */
export const C3_ROWS: C3Row[] = [
  // The attic (the hatch gates keep Kit there until these are met).
  {
    id: '1',
    when: not('c3CardRead'),
    room: 'attic',
    normal: t("Grandpa's capsules have got cards. Read the card!", 'Opas Kapseln haben Karten. Lies die Karte!'),
    easy: C3_EASY.R1,
    go: goAttic,
  },
  {
    id: '2',
    when: not('c3BoxOpened'),
    room: 'attic',
    normal: t("Dad's old band… Is there a photo in the attic?", 'Papas alte Band … Gibt es ein Foto auf dem Dachboden?'),
    easy: C3_EASY.R2,
    go: goAttic,
  },
  { id: '3', when: not('c3BandKnown'), room: 'attic', normal: t('Look at the photo. The WHOLE photo!', 'Schau dir das Foto an. Das GANZE Foto!'), easy: C3_EASY.R3, go: goAttic },
  {
    id: '4',
    when: not('c3HairTaken'),
    room: 'attic',
    normal: t("Mr Bellows with hair… Grandpa's capsules can do that!", 'Herr Bellows mit Haaren … Opas Kapseln können das!'),
    easy: C3_EASY.R4,
    go: goAttic,
  },
  {
    id: '5a',
    when: (s) => !on(s, 'c3Ticklish') && !on(s, 'c3HatchFree'),
    room: 'attic',
    normal: t('That leaf is on your hatch. Push it, Kit!', 'Das Blatt liegt auf deiner Luke. Schieb es weg, Kit!'),
    easy: C3_EASY.R5A,
    go: goAttic,
  },
  {
    id: '5b',
    when: not('c3HatchFree'),
    room: 'attic',
    normal: t("The leaf giggles. It's ticklish! Who can tickle it?", 'Das Blatt kichert. Es ist kitzlig! Wer kann es kitzeln?'),
    easy: C3_EASY.R5B,
    go: goAttic,
  },
  // The kitchen.
  {
    id: '6',
    when: not('c3DadOut'),
    room: 'kitchen',
    normal: t('Your dad is ALWAYS in the shower. How do you get him out?', 'Dein Papa ist IMMER unter der Dusche. Wie kriegst du ihn da raus?'),
    easy: C3_EASY.R6,
    go: goKitchen,
  },
  {
    id: '7',
    when: not('c3TrousersRipped'),
    room: 'kitchen',
    normal: t('"A Viking needs his gold trousers!" Where are they?', '„Ein Wikinger braucht seine goldene Hose!“ Wo ist die?'),
    easy: C3_EASY.R7,
    go: goKitchen,
  },
  { id: '8', when: not('c3TrousersWoolly'), room: 'kitchen', normal: t('A big hole! Who can fix trousers?', 'Ein großes Loch! Wer kann Hosen reparieren?'), easy: C3_EASY.R8, go: goKitchen },
  {
    id: '8b',
    when: not('c3DadReady'),
    room: 'kitchen',
    normal: t('Your dad has got his trousers. Is he ready?', 'Dein Papa hat seine Hose. Ist er bereit?'),
    easy: C3_EASY.R8B,
    go: goKitchen,
  },
  // The market.
  // Row 9 is met by the first talk, or by any later step of his chain: the
  // photo and the flask also work without a talk (§6.12b, §6.12c), and that
  // player must not be sent back to talk to him (spec §4.4 says only
  // `!c3BellowsWhisper`; a correction of the foundation's).
  {
    id: '9',
    when: (s) => !on(s, 'c3BellowsWhisper') && !on(s, 'c3BellowsPhoto') && !on(s, 'c3BellowsVoice'),
    room: 'market',
    normal: t('Mr Bellows plays the guitar. Talk to him!', 'Herr Bellows spielt Gitarre. Sprich mit ihm!'),
    go: goMarket,
  },
  {
    id: '10',
    when: not('c3BellowsVoice'),
    room: 'market',
    normal: t("He's got no voice. What's good for a voice?", 'Er hat keine Stimme. Was ist gut für die Stimme?'),
    easy: C3_EASY.R10,
    go: goMarket,
  },
  { id: '11', when: not('c3BellowsPhoto'), room: 'market', normal: t('Show him the band photo!', 'Zeig ihm das Bandfoto!'), easy: C3_EASY.R11, go: goMarket },
  {
    id: '12',
    when: not('c3CapsuleOn'),
    room: 'market',
    normal: t("Mr Bellows wants his hair back. Grandpa's capsules!", 'Herr Bellows will seine Haare zurück. Opas Kapseln!'),
    easy: C3_EASY.R12,
    go: goMarket,
  },
  { id: '13', when: not('c3BellowsHair'), room: 'market', normal: t('TURBO HAIR needs water. ONE drop!', 'TURBO-HAARE brauchen Wasser. EINEN Tropfen!'), easy: C3_EASY.R13, go: goMarket },
  // The canal (row 14 is never shown: the canal arrival sets `c3TwiggSeen`).
  { id: '14', when: not('c3TwiggSeen'), room: 'canal', go: goCanal },
  {
    id: '15',
    when: (s) => !on(s, 'c3ChalkTaken') && on(s, 'c3TwiggSeen'),
    room: 'market',
    normal: t('Chalk for the blackboard! Ask Mr Bellows!', 'Kreide für die Tafel! Frag Herrn Bellows!'),
    easy: C3_EASY.R15,
    go: goMarket,
  },
  {
    id: '15b',
    when: not('c3ChalkTaken'),
    room: 'canal',
    normal: t('She follows rules. ALWAYS. Write one! On the blackboard!', 'Sie befolgt Regeln. IMMER. Schreib eine! Auf die Tafel!'),
    easy: C3_EASY.R15B,
    go: goCanal,
  },
  { id: '16', when: not('c3TwiggStopped'), room: 'canal', normal: t('Write a rule. She MUST stop!', 'Schreib eine Regel. Sie MUSS anhalten!'), easy: C3_EASY.R16, go: goCanal },
  { id: '17', when: not('c3TwiggPhoto'), room: 'canal', normal: t('Show her the band photo!', 'Zeig ihr das Bandfoto!'), easy: C3_EASY.R17, go: goCanal },
  {
    id: '18',
    when: not('c3TwiggWords'),
    room: 'canal',
    normal: t("They're HER words. Who needs her words?", 'Das ist IHR Text. Wer braucht ihren Text?'),
    easy: C3_EASY.R18,
    go: goCanal,
  },
  {
    id: '19',
    when: not('c3TwiggJoined'),
    room: 'canal',
    normal: t('A drummer needs a drum. Something big and empty?', 'Eine Schlagzeugerin braucht eine Trommel. Etwas Großes und Leeres?'),
    easy: C3_EASY.R19,
    go: goCanal,
  },
  // The roof (the go line: a load between the last join and `startRoof`).
  { id: '20', when: not('c3BellowsOut'), room: 'roof', normal: t("He's stuck. Something slippery?", 'Er steckt fest. Etwas Rutschiges?'), easy: C3_EASY.R20, go: goRoof },
  {
    id: '21',
    when: not('c3DadWatered'),
    room: 'roof',
    normal: t('Your dad only sings in the shower. A shower… on the roof?', 'Dein Papa singt nur unter der Dusche. Eine Dusche … auf dem Dach?'),
    easy: C3_EASY.R21,
    go: goRoof,
  },
  { id: '21b', when: not('c3HighNoteFailed'), room: 'roof', normal: t('Now the high note! Dad can do it!', 'Jetzt der hohe Ton! Papa kann das!'), go: goRoof },
  {
    id: '22',
    when: not('c3PlantAsleep'),
    room: 'roof',
    normal: t('A BIG, LOUD end! Who can toot? And what is big and EMPTY?', 'Ein GROSSES, LAUTES Ende! Wer kann tröten? Und was ist groß und LEER?'),
    easy: C3_EASY.R22,
    go: goRoof,
  },
];

/**
 * The chapter-3 "What now?" lines for a state (spec §4.4), used by
 * `goalLines` once `c3Started`. Pure. The three band chains run side by
 * side, so the search has two passes:
 * 1. the first unmet row of this room (or of any room) with a normal line:
 *    its normal line and its easy line (or null);
 * 2. else the first unmet row at all: its `go` line (every row has one), no
 *    easy line;
 * 3. else (every row met: only with `c3PlantAsleep`) "Hooray! The plant is
 *    asleep!" — once the rain has come, the way in (chapter 4 waits there).
 */
export function c3GoalLines(s: GameState, room: string): { wanda: string; kit: string | null } {
  for (const r of C3_ROWS) {
    if ((r.room === null || r.room === room) && r.normal && r.when(s)) return { wanda: r.normal, kit: r.easy ?? null };
  }
  for (const r of C3_ROWS) {
    if (r.when(s)) return { wanda: r.go(room), kit: null };
  }
  if (on(s, 'chapter3Done') && on(s, 'once:c3Rain')) return { wanda: C3_RAIN, kit: C3_RAIN_EASY };
  return { wanda: C3_ALL_DONE, kit: null };
}

// ---- items (spec §3) ----------------------------------------------------------------------

/** Whether the current room has actor `id` (`ctx.actor` throws if not). */
function hasActor(ctx: ScriptContext, id: string): boolean {
  try {
    ctx.actor(id);
    return true;
  } catch {
    return false;
  }
}

/** Peanut says `line` from Kit's head: `peanutonkit` at her feet, as the
 *  rooms stage him (with `pose`, if his cast has it); else Peanut's voice
 *  beside her. Every chapter-2 and chapter-3 room has both (`withC2Actors`). */
export async function peanutSay(ctx: ScriptContext, line: string = TOOT, pose?: string): Promise<void> {
  const p = ctx.player;
  if (!hasActor(ctx, 'peanutonkit')) {
    if (!hasActor(ctx, 'peanutvoice')) return;
    ctx.place('peanutvoice', p.x, p.y);
    await ctx.say('peanutvoice', line);
    ctx.place('peanutvoice', AWAY.x, AWAY.y);
    return;
  }
  ctx.face('player', 'down');
  ctx.place('peanutonkit', p.x, p.y + 1, 'down');
  if (pose && ctx.scene.anims.exists(`peanutonkit-${pose}-front`)) await ctx.animate('peanutonkit', pose);
  await ctx.say('peanutonkit', line);
  await ctx.animate('peanutonkit', null);
  ctx.place('peanutonkit', AWAY.x, AWAY.y);
}

/** The `bandphoto` Look (spec §3, §6.4b): the first time it unfolds. */
async function lookAtPhoto(ctx: ScriptContext): Promise<void> {
  if (!ctx.flag('c3BandKnown')) {
    ctx.setFlag('c3BandKnown');
    if (c3Hooks.unfoldPhoto && ctx.state.currentRoom === 'attic') return c3Hooks.unfoldPhoto(ctx);
    for (const line of [PHOTO.MORE, PHOTO.BELLOWS, PHOTO.TWIGG, PHOTO.WORDS, PHOTO.BAND, PHOTO.HAIR]) await ctx.playerSay(line);
    return;
  }
  await ctx.playerSay(
    t(
      '1999: Dad, Mr Bellows with HAIR, and Miss Twigg with PINK hair and ONE pencil!',
      '1999: Papa, Herr Bellows mit HAAREN und Miss Twigg mit ROSA Haaren und EINEM Bleistift!'
    )
  );
}

/** The band photo given to people in it, or to Grandma. */
export const PHOTO_SEEN = {
  DAD: t('The Singing Vikings! My band! … And look at my helmet!', 'Die Singenden Wikinger! Meine Band! … Und schau mal, mein Helm!'),
  GRANDMA: t("That's my boy! With horns! Lovely.", 'Das ist mein Junge! Mit Hörnern! Wunderbar.'),
  ALL_HERE: t('Look! Now we are ALL here!', 'Schau! Jetzt sind wir ALLE da!'),
};

/** The eight new items (spec §3): none is `useNow` (Use + item takes it in
 *  hand; Use on a person is Give). Registered in `index.ts`. */
export const C3_ITEMS: Record<string, ItemDef> = {
  bandphoto: { id: 'bandphoto', name: t('band photo', 'Bandfoto'), icon: 'icon-bandphoto', lookAt: lookAtPhoto, use: lookAtPhoto },
  goldtrousers: {
    id: 'goldtrousers',
    name: t('gold trousers', 'goldene Hose'),
    icon: 'icon-goldtrousers',
    lookAt: t("Dad's gold trousers. Very old and VERY shiny.", 'Papas goldene Hose. Sehr alt und SEHR glänzend.'),
  },
  rippedtrousers: {
    id: 'rippedtrousers',
    name: t('ripped gold trousers', 'kaputte goldene Hose'),
    icon: 'icon-rippedtrousers',
    lookAt: t("Dad's gold trousers. With a BIG hole. RRRIP!", 'Papas goldene Hose. Mit einem GROSSEN Loch. RATSCH!'),
  },
  turbohair: {
    id: 'turbohair',
    name: t('TURBO HAIR capsule', 'TURBO-HAARE-Kapsel'),
    icon: 'icon-turbohair',
    lookAt: t('TURBO HAIR. "Add ONE drop of water. Only ONE!"', 'TURBO-HAARE. „Gib EINEN Tropfen Wasser dazu. Nur EINEN!“'),
  },
  wateringcan: {
    id: 'wateringcan',
    name: t('watering can', 'Gießkanne'),
    icon: 'icon-wateringcan',
    lookAt: t("Grandma's watering can. Full of water. Keep it AWAY from the plant!", 'Omas Gießkanne. Voller Wasser. Bloß WEG von der Pflanze!'),
  },
  soap: { id: 'soap', name: t('lemon soap', 'Zitronenseife'), icon: 'icon-soap', lookAt: t("Dad's lemon soap. VERY slippery.", 'Papas Zitronenseife. SEHR rutschig.') },
  flask: { id: 'flask', name: t('flask', 'Thermoskanne'), icon: 'icon-flask', lookAt: t("Grandma's tea with honey. Good for a voice!", 'Omas Tee mit Honig. Gut für die Stimme!') },
  chalk: { id: 'chalk', name: t('chalk', 'Kreide'), icon: 'icon-chalk', lookAt: t('A piece of chalk. From Mr Bellows. A gift!', 'Ein Stück Kreide. Von Herrn Bellows. Ein Geschenk!') },
};

/** Which new item Kit holds in which state (spec §3, "Item fix-up"). */
const C3_HELD: Record<string, (s: GameState) => boolean> = {
  goldtrousers: (s) => on(s, 'c3BoxOpened') && !on(s, 'c3TrousersRipped'),
  bandphoto: (s) => on(s, 'c3BoxOpened'),
  rippedtrousers: (s) => on(s, 'c3TrousersRipped') && !on(s, 'c3TrousersWoolly'),
  turbohair: (s) => on(s, 'c3HairTaken') && !on(s, 'c3CapsuleOn'),
  wateringcan: (s) => on(s, 'c3CanTaken') && !on(s, 'c3DadWatered'),
  soap: (s) => on(s, 'c3DadOut') && !on(s, 'c3BellowsOut'),
  flask: (s) => on(s, 'c3FlaskTaken') && !on(s, 'c3BellowsVoice'),
  chalk: (s) => on(s, 'c3ChalkTaken') && !on(s, 'c3TwiggStopped'),
};

/**
 * The inventory from the flags (spec §3, Esc safety): call it in every
 * chapter-3 room's `onEnter` (after `dropTurn()`) and before the finale.
 * Only the eight new items: silently adds the ones Kit should hold and
 * removes the others; never twice (the engine's inventory holds an id once),
 * and never `phone`, `peanuts` or `peanut`. Does nothing before `c3Started`.
 */
export function c3Items(ctx: ScriptContext): void {
  const s = ctx.state;
  // Chapter 4 mends the party's items itself (`c4Items`, chapter4-spec.md §3.1).
  if (!c3(s) || on(s, 'c4Started')) return;
  for (const [id, held] of Object.entries(C3_HELD)) {
    if (held(s) && !ctx.hasItem(id)) ctx.addItem(id, { silent: true });
    else if (!held(s) && ctx.hasItem(id)) ctx.removeItem(id);
  }
}

// ---- to the roof (spec §6.0, §6.17) -------------------------------------------------------

/** The turn before `startRoof`, after the scene that completes the band. */
export const ROOF_TURN = 'c3ToRoof';

/** The band is complete and nobody is on the roof yet (never in chapter 4). */
export const roofDue = (s: GameState): boolean => c3(s) && bandComplete(s) && !on(s, 'c3RoofArrived') && !on(s, 'c4Started');

/**
 * Hand over the turn `c3ToRoof` if the roof is due (else nothing). Call it
 * - at the end of the scene that completes the band (§6.9b, §6.12c, §6.12e,
 *   §6.16), as that scene's last statement;
 * - in the `onEnter` of every revisited room (attic, bedroom, kitchen,
 *   market, canal), after `dropTurn()` and the room's own turns: a load
 *   between the last join and `startRoof` gives it again.
 * Safe anywhere: it checks the flags itself.
 */
export function giveRoofTurn(ctx: ScriptContext): void {
  if (roofDue(ctx.state)) giveTurn(ctx, ROOF_TURN);
}

/**
 * The starter of the trip to the roof: add it to the `ambients` of every
 * revisited room (attic, bedroom, kitchen, market, canal). After the turn
 * `c3ToRoof` (the player's next click has played out, or `TURN_MS` of
 * control without one), it runs `startRoof` in a cutscene of its own. Safe
 * in every room and every chapter: it does nothing unless the roof is due
 * and that turn was given here. Wiring, in the room module:
 *
 *   ambients: [...own, roofStarter],
 *   onExit: async () => dropTurn(),
 *   onEnter: async (ctx) => { dropTurn(); c3Items(ctx); …; giveRoofTurn(ctx); },
 *
 * and `giveRoofTurn(ctx)` at the end of the scene that completes the band.
 */
export const roofStarter: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    if (!roofDue(ctx.state)) return;
    // Polled while busy too, as every chapter-2 starter is: `turnTaken` is
    // false then, but it counts how long the player's own action keeps them
    // watching, so a long one earns a fresh turn (TURN_WATCH_MS) instead of
    // `startRoof` right after it (spec §9.7.8).
    if (turnTaken(ctx, ROOF_TURN)) await ctx.cutscene(startRoof);
  },
};

/**
 * To the roof (spec §6.17): `c3RoofArrived` first (Esc then runs the rest
 * with the state intact), then the roof's `c3Hooks.startRoof`, or this stub
 * until the roof exists: Kit's line, the music stops, the card, and the
 * room change to the roof's window.
 */
export async function startRoof(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c3RoofArrived');
  if (c3Hooks.startRoof) return c3Hooks.startRoof(ctx);
  await ctx.playerSay(t("That's everybody! The band is back!", 'Das sind alle! Die Band ist wieder da!'));
  ctx.stopMusic();
  await ctx.showTitle(t("Twelve o'clock…", 'Zwölf Uhr …'), 2500);
  if (engine.rooms.roof) await ctx.goToRoom('roof', 'window');
}
