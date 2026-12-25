import { engine } from '../../engine/Engine';
import type { ScriptContext } from '../../engine/ScriptContext';
import { type AmbientDef, type AssetManifest, type HotspotDef, Layer, type LayerDef, type Script, type Vec2 } from '../../engine/types';
import {
  BR, CHAIR_BOX, CLOCKHAND_FRAMES, CLOCK_BOX, CORD_BOX, DOOR_BOX, HATCH_BOX, LAMPGLOW_BOX, LAMP_BOX, POSTER_BOX, SHELFBOOKS_BOX, SKY, TOYS, alarmClock, bedroomBg, chair, clockC2, cord,
  doorOpen, hatch, lamp, lampGlow, poster, shelfBooks,
} from '../art/bedroom';
import { BEACH5, BIGCARD, CARD5, beachArt, bigCard, card5, eve5, skyEvening } from '../art/bedroom5';
import { C5_AMBIENTS, type C5Table, KIT, activeSays5, c5Hooks, c5Hotspots, lazy5, move5, say5 } from '../c5';
import { t } from '../lang';

/**
 * Kit's room at the very end (chapter5-spec.md H2): the next Monday, evening.
 * The glass is empty again, there is a postcard from India, THE END, and the
 * last picture. Then the room stays open, with a quiet line for everything.
 * Peanut is not here any more.
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const B = Layer.BEHIND;
const F = Layer.FRONT;

export const BEDROOM5_ASSETS: AssetManifest = {
  svgImages: CLOCKHAND_FRAMES,
  anims: [{ key: 'bedroom-second', textures: CLOCKHAND_FRAMES.map((f) => f.key), frameRate: 1 }],
};

export const bedroom5Layers = lazy5((): LayerDef[] => [
  { id: 'sky5', depth: B, x: SKY.x, y: SKY.y, w: SKY.w, h: SKY.h, svg: skyEvening() },
  { id: 'backdrop', depth: B, w: BR.w, h: BR.h, svg: bedroomBg(false) },
  { id: 'poster', depth: B, ...POSTER_BOX, svg: poster(false) },
  { id: 'shelfbooks', depth: B, ...SHELFBOOKS_BOX, svg: shelfBooks(false) },
  { id: 'lamp', depth: B, ...LAMP_BOX, svg: lamp() },
  { id: 'lampglow', depth: B, ...LAMPGLOW_BOX, svg: lampGlow() },
  { id: 'alarmclock', depth: B, ...CLOCK_BOX, svg: alarmClock() },
  { id: 'clock5', depth: B, ...CLOCK_BOX, svg: clockC2(7, 0) },
  { id: 'clockhand', depth: B, x: CLOCK_BOX.x, y: CLOCK_BOX.y, anim: 'bedroom-second' },
  { id: 'card5', depth: B, ...CARD5, svg: card5() },
  { id: 'dooropen', depth: B, ...DOOR_BOX, svg: doorOpen() },
  { id: 'hatch', depth: B, ...HATCH_BOX, svg: hatch('shut') },
  { id: 'cord', depth: B, ...CORD_BOX, svg: cord() },
  { id: 'chair', depth: 385, ...CHAIR_BOX, svg: chair() },
  { id: 'eve5', depth: F, w: BR.w, h: BR.h, svg: eve5() },
  // The postcard in Kit's hand, and the last picture (shown by the scenes only).
  { id: 'dim5', depth: F, w: BR.w, h: BR.h, svg: `<rect width="${BR.w}" height="${BR.h}" fill="#120a24"/>`, alpha: 0 },
  { id: 'bigcard5', depth: F, x: (BR.w - BIGCARD.w) / 2, y: 100, ...BIGCARD, svg: bigCard(), alpha: 0 },
  { id: 'beach5', depth: F, ...BEACH5, svg: beachArt(), alpha: 0 },
]);

const THE_END = t('THE END', 'ENDE');

// ---- the scenes ---------------------------------------------------------------------------------

/** Left of the glass and the postcard, so both can be seen. */
const DESK = P(378, 362);

async function readCard(ctx: ScriptContext, ms: number): Promise<void> {
  const [dim, card] = [ctx.layerObj('dim5'), ctx.layerObj('bigcard5')];
  await Promise.all([ctx.tween(dim, { alpha: 0.55 }, 500), ctx.tween(card, { alpha: 1 }, 500)]);
  await ctx.wait(ms);
  await Promise.all([ctx.tween(dim, { alpha: 0 }, 500), ctx.tween(card, { alpha: 0 }, 500)]);
}

/** H2: the glass, the postcard, one word, THE END, and a beach far away. */
const theEnd: Script = async (ctx) => {
  await ctx.roomShown();
  await move5(ctx, KIT, DESK, 'right');
  await ctx.wait(900);
  await readCard(ctx, 3600);
  ctx.face(KIT, 'down');
  await say5(ctx, KIT, t('"TOOT."', '„TÖRÖÖ.“'));
  await ctx.wait(700);
  const dim = ctx.layerObj('dim5');
  await ctx.tween(dim, { alpha: 1 }, 900);
  await ctx.showTitle(THE_END, 3200);
  const beach = ctx.layerObj('beach5');
  await ctx.tween(beach, { alpha: 1 }, 1300);
  dim.setAlpha(0);
  await ctx.wait(8000);
  await ctx.tween(beach, { alpha: 0 }, 1300);
};

c5Hooks.enter.bedroom = async (ctx, via) => {
  // (Also when the tab was closed in the middle of it: the AUTO save is from the door.)
  if (!(await ctx.once('c5TheEnd')) && via !== 'home') return;
  await ctx.cutscene(theEnd);
  engine.autosave(); // (seen: Continue lands in the open room)
};

// ---- the open room: a quiet line for everything -----------------------------------------------------

const spot = (id: string, name: string, x: number, y: number, w: number, h: number, walkTo?: Vec2, facing: 'up' | 'left' | 'right' = 'up'): HotspotDef => ({ id, name, rect: { x, y, w, h }, ...(walkTo ? { walkTo, facing } : {}), on: {} });

const SHELF = P(712, 356);
const BED = P(150, 412);
const DOOR = P(892, 376);
const spots: HotspotDef[] = [
  spot('window', t('window', 'Fenster'), 400, 52, 160, 150, P(430, 360)),
  spot('fairylights', t('fairy lights', 'Lichterkette'), 60, 60, 250, 90, P(200, 410)),
  spot('poster', t('poster', 'Poster'), 294, 134, 90, 118, P(340, 354)),
  spot('photo', t('photo', 'Foto'), 584, 132, 62, 80, P(612, 352)),
  spot('bed', t('bed', 'Bett'), 0, 278, 250, 82, BED),
  spot('underbed', t('gap under the bed', 'Spalt unter dem Bett'), 12, 360, 218, 34, BED),
  spot('mousehole', t('mouse hole', 'Mauseloch'), 256, 304, 62, 42, P(308, 352), 'left'),
  spot('carpet', t('carpet', 'Teppich'), 340, 366, 280, 68),
  spot('desk', t('desk', 'Schreibtisch'), 360, 292, 244, 62, P(562, 362)),
  spot('lamp', t('lamp', 'Lampe'), 352, 226, 66, 76, P(406, 362)),
  spot('homework', t('homework', 'Hausaufgabe'), 534, 288, 44, 28, P(562, 362)),
  spot('clock', t('clock', 'Uhr'), 566, 258, 40, 46, P(562, 362)),
  spot('chair', t('chair', 'Stuhl'), 444, 306, 80, 82, P(420, 384), 'right'),
  spot('shelf', t('shelf', 'Regal'), 632, 106, 166, 232, SHELF),
  spot('books', t('books', 'Bücher'), 648, 120, 136, 38, SHELF),
  spot('football', t('football', 'Fußball'), 682, 188, 42, 40, SHELF),
  spot('toys', t('toy elephants', 'Spielzeugelefanten'), TOYS[0] - 14, 262, 104, 40, SHELF),
  spot('place', t('empty place on the shelf', 'leerer Platz im Regal'), 758, 264, 32, 38, P(716, 358), 'right'),
  spot('cupboard', t('cupboard', 'Schrank'), 794, 196, 58, 142, P(822, 356)),
  spot('hatch', t('hatch', 'Dachluke'), 748, 0, 80, 134, P(798, 404)),
  spot('door', t('door', 'Tür'), 852, 200, 106, 170, DOOR, 'right'),
  spot('glass', t('glass', 'Glas'), 420, 268, 24, 36, DESK),
  spot('postcard5', t('postcard from India', 'Postkarte aus Indien'), CARD5.x, CARD5.y, CARD5.w, CARD5.h, DESK, 'right'),
];

const again: Script = async (ctx) => {
  await ctx.cutscene(async () => {
    await readCard(ctx, 2600);
    await activeSays5(ctx, t('Only one word. But I can read it all evening.', 'Nur ein Wort. Aber ich kann es den ganzen Abend lesen.'));
  });
};
const EMPTY_GLASS = t('No more water. … Not today.', 'Kein Wasser mehr. … Heute nicht.');
const TOMORROW = t('Tomorrow. Today I only look at my postcard.', 'Morgen. Heute schaue ich nur meine Postkarte an.');

/** Her bed closes the day, and the story once more. (The room stays open.) */
const goodNight: Script = async (ctx) => {
  await ctx.cutscene(async () => {
    await activeSays5(ctx, t('Good night, Peanut. … Toot.', 'Gute Nacht, Peanut. … Töröö.'));
    const dim = ctx.layerObj('dim5');
    try {
      await ctx.tween(dim, { alpha: 1 }, 900);
      await ctx.showTitle(THE_END, 3200);
      await ctx.tween(dim, { alpha: 0 }, 900);
    } finally {
      if (dim.active) dim.setAlpha(0);
    }
  });
};

const TABLE: C5Table = {
  postcard5: { player: { lookat: again, use: again, open: again, pickup: t('It stays here. Next to the glass.', 'Sie bleibt hier. Neben dem Glas.'), talkto: t('Toot, Peanut.', 'Töröö, Peanut.') } },
  glass: {
    player: {
      lookat: t('The empty glass. My elephant story starts here.', 'Das leere Glas. Hier fängt meine Elefantengeschichte an.'),
      use: EMPTY_GLASS,
      pickup: EMPTY_GLASS,
      talkto: t('Thank you, glass.', 'Danke, Glas.'),
    },
  },
  place: {
    player: {
      lookat: t('His place. I keep it free.', 'Sein Platz. Ich halte ihn frei.'),
      talkto: t('Good night, Peanut. Wherever you are.', 'Gute Nacht, Peanut. Wo du auch bist.'),
      use: t('No. This place is taken.', 'Nein. Dieser Platz ist besetzt.'),
      push: t('No. This place is taken.', 'Nein. Dieser Platz ist besetzt.'),
    },
  },
  toys: {
    player: {
      lookat: t('Five elephants. Number six is in India.', 'Fünf Elefanten. Nummer sechs ist in Indien.'),
      talkto: t('Say Toot! … No. They are only toys.', 'Sagt Töröö! … Nein. Das sind nur Spielsachen.'),
      pickup: t('They all look out of the window. I like that.', 'Sie schauen alle aus dem Fenster. Das mag ich.'),
      use: t('They all look out of the window. I like that.', 'Sie schauen alle aus dem Fenster. Das mag ich.'),
    },
  },
  window: {
    player: {
      lookat: t('India is over there. Behind the last house.', 'Da drüben liegt Indien. Hinter dem letzten Haus.'),
      talkto: t('TOOT! … I think he can hear me.', 'TÖRÖÖ! … Ich glaube, er kann mich hören.'),
      open: t('It is warm outside. A bit like India.', 'Draußen ist es warm. Ein bisschen wie in Indien.'),
      use: t('It is warm outside. A bit like India.', 'Draußen ist es warm. Ein bisschen wie in Indien.'),
    },
  },
  fairylights: { player: { talkto: t('One, two, three… seven. Good night, lights.', 'Eins, zwei, drei … sieben. Gute Nacht, Lichter.'), lookat: t('Small lights. He can count them. Up to seven.', 'Kleine Lichter. Er kann sie zählen. Bis sieben.'), use: t('They can stay on tonight.', 'Heute Nacht dürfen sie anbleiben.') } },
  poster: {
    player: {
      lookat: t('ELEPHANTS ARE MY FAVOURITE ANIMALS. Still true!', 'ELEFANTEN SIND MEINE LIEBLINGSTIERE. Das stimmt immer noch!'),
      talkto: t('You look like his mum.', 'Du siehst aus wie seine Mama.'),
      pull: t('No! It must stay.', 'Nein! Es muss bleiben.'),
      pickup: t('No! It must stay.', 'Nein! Es muss bleiben.'),
    },
  },
  photo: { player: { lookat: t('Grandpa in the desert. Next time I go with him!', 'Opa in der Wüste. Nächstes Mal komme ich mit!'), talkto: t('Take me to India, Grandpa!', 'Nimm mich mit nach Indien, Opa!') } },
  bed: {
    player: {
      lookat: t('My bed. A lot of room now. Too much room.', 'Mein Bett. Jetzt ist da viel Platz. Zu viel Platz.'),
      use: goodNight,
      open: goodNight,
    },
  },
  underbed: { player: { talkto: t('Hello, old peanut. You look like someone.', 'Hallo, alte Erdnuss. Du siehst aus wie jemand.'), lookat: t('No lamp, no Grandpa. Only one old peanut.', 'Keine Lampe, kein Opa. Nur eine alte Erdnuss.'), pickup: t('The old peanut stays there. For later.', 'Die alte Erdnuss bleibt da. Für später.') } },
  mousehole: { player: { lookat: t('There is light in the mouse hole. They are playing football.', 'Im Mauseloch ist Licht. Sie spielen Fußball.'), talkto: t('Good night, Number Seven!', 'Gute Nacht, Nummer Sieben!'), use: t('My arm is too big again. OK.', 'Mein Arm ist wieder zu groß. Okay.') } },
  carpet: { player: { talkto: t('Hello, yellow elephant. How is your day?', 'Hallo, gelber Elefant. Wie ist dein Tag?'), lookat: t('Elephants on the carpet. They walk round and round.', 'Elefanten auf dem Teppich. Sie laufen immer im Kreis.'), use: t('It is a very good carpet for thinking.', 'Das ist ein sehr guter Teppich zum Nachdenken.') } },
  desk: { player: { talkto: t('Good job, desk. An elephant on your back! Every day!', 'Gut gemacht, Schreibtisch. Ein Elefant auf deinem Rücken! Jeden Tag!'), lookat: t('A tidy desk! Mrs Twigg would smile. Maybe.', 'Ein ordentlicher Schreibtisch! Frau Twigg würde lächeln. Vielleicht.'), use: TOMORROW } },
  lamp: { player: { talkto: t('Be nice, lamp. No more Grandpas in you!', 'Sei brav, Lampe. Keine Opas mehr in dir!'), lookat: t('The lamp is back on the desk.', 'Die Lampe steht wieder auf dem Schreibtisch.'), use: t('It stays on. For my postcard.', 'Sie bleibt an. Für meine Postkarte.') } },
  homework: { player: { talkto: t('You can wait, page seven. You are good at it.', 'Du kannst warten, Seite sieben. Das kannst du gut.'), lookat: t('Page seven. Peanut can do it, too.', 'Seite sieben. Peanut kann das auch.'), use: TOMORROW } },
  clock: { player: { lookat: t("Seven o'clock. In India it's night now.", 'Sieben Uhr. In Indien ist jetzt Nacht.'), talkto: t("No RRRING today, please.", 'Heute kein RRRING, bitte.') } },
  chair: { player: { talkto: t('You can sit down, chair. Ha.', 'Setz dich ruhig, Stuhl. Ha.'), lookat: t('My chair. I sit here and think of him.', 'Mein Stuhl. Hier sitze ich und denke an ihn.'), use: t('This is my postcard chair now.', 'Das ist jetzt mein Postkarten-Stuhl.') } },
  shelf: { player: { talkto: t('Keep his place free, shelf. OK?', 'Halt seinen Platz frei, Regal. Okay?'), lookat: t('My shelf. One place is free.', 'Mein Regal. Ein Platz ist frei.'), use: t('Everything is in the right place.', 'Alles ist am richtigen Platz.') } },
  books: { player: { talkto: t('Sorry, books. Elephants eat paper.', 'Tut mir leid, Bücher. Elefanten fressen Papier.'), lookat: t('Page seven has got a trunk print on it.', 'Auf Seite sieben ist ein Rüsselabdruck.'), use: t('Page seven. His favourite page.', 'Seite sieben. Seine Lieblingsseite.') } },
  football: { player: { talkto: t('Tomorrow, ball. You against Wanda and me.', 'Morgen, Ball. Du gegen Wanda und mich.'), lookat: t('He kicks it with his trunk. Always a goal!', 'Er schießt ihn mit dem Rüssel. Immer ein Tor!'), use: t('Not alone. Tomorrow with Wanda!', 'Nicht allein. Morgen mit Wanda!'), pickup: t('Not alone. Tomorrow with Wanda!', 'Nicht allein. Morgen mit Wanda!') } },
  cupboard: { player: { talkto: t('Nobody in there? … Good. That\'s new.', 'Niemand da drin? … Gut. Das ist neu.'), lookat: t('My school scarf is not in there. It is in India.', 'Mein Schulschal ist nicht da drin. Er ist in Indien.'), open: t('Uniforms. All very small. Phew.', 'Uniformen. Alle ganz klein. Puh.'), use: t('Uniforms. All very small. Phew.', 'Uniformen. Alle ganz klein. Puh.') } },
  hatch: { player: { talkto: t('Hello up there! … Nobody sings. Good.', 'Hallo da oben! … Niemand singt. Gut.'), lookat: t('The attic. It is very quiet up there.', 'Der Dachboden. Da oben ist es sehr still.'), open: t('No capsules tonight. I promise!', 'Keine Kapseln heute Abend. Versprochen!'), use: t('No capsules tonight. I promise!', 'Keine Kapseln heute Abend. Versprochen!'), pull: t('No capsules tonight. I promise!', 'Keine Kapseln heute Abend. Versprochen!') } },
  door: {
    player: {
      lookat: t('I can hear Dad downstairs. He is singing again.', 'Unten höre ich Papa. Er singt wieder.'),
      open: t('No. It is evening, and I am at home. That is good.', 'Nein. Es ist Abend, und ich bin zu Hause. Das ist gut.'),
      use: t('No. It is evening, and I am at home. That is good.', 'Nein. Es ist Abend, und ich bin zu Hause. Das ist gut.'),
      close: t('No. I like the song.', 'Nein. Ich mag das Lied.'),
      talkto: t('GOOD NIGHT, DAD!', 'GUTE NACHT, PAPA!'),
    },
  },
  '*': { player: { lookat: t('My room. It is nice and quiet. Very quiet.', 'Mein Zimmer. Es ist schön ruhig. Sehr ruhig.'), talkto: t('Toot? … No. That is only me.', 'Töröö? … Nein. Das bin nur ich.'), use: t('Not now. It is a quiet evening.', 'Jetzt nicht. Es ist ein stiller Abend.') } },
};

export const bedroom5Spots = lazy5(() => c5Hotspots({ own: spots, table: TABLE }));

export const BEDROOM5_AMBIENTS: AmbientDef[] = [
  ...C5_AMBIENTS,
  {
    // The lamp's light breathes a little.
    every: [100, 200],
    run: async (ctx) => {
      const g = ctx.layerObj('lampglow');
      await ctx.tween(g, { alpha: 0.75, ease: 'Sine.easeInOut' }, 2600, { skippable: false });
      await ctx.tween(g, { alpha: 1, ease: 'Sine.easeInOut' }, 2600, { skippable: false });
    },
  },
];
