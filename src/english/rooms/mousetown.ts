import type { GameState } from '../../engine/GameState';
import { engine } from '../../engine/Engine';
import type { ScriptContext } from '../../engine/ScriptContext';
import { Layer, type AmbientDef, type DialogDef, type Facing, type HotspotDef, type LayerDef, type RoomActorPlacement, type RoomDef, type Vec2 } from '../../engine/types';
import * as A from '../art/mousetown';
import { AWAY, closeTurn, dropTurn, giveTurn, turnOpen, turnTaken } from '../c2';
import {
  C4_AMBIENTS,
  KIT,
  SEVEN,
  c4,
  c4Default,
  c4Enter,
  c4Exit,
  c4Hooks,
  c4PartyHotspots,
  c4Row,
  helperFor,
  c4Toast,
  charRoom,
  easy4,
  wrong4,
  entryOf,
  hasActor,
  holds,
  idle,
  kitSay,
  say4,
  setArrival,
  sevenSay4,
  voiceAt,
  withC4,
  withC4Actors,
  withC4Casts,
  wandaSpot4,
  type C4Arrival,
  type C4Table,
} from '../c4';
import { t } from '../lang';
import type { RoomModule } from '../module';

/**
 * Mouse Town (chapter4-spec.md §2.5), 4.40 pm: a cross-section at mouse
 * scale under the attic floorboards and inside the bedroom wall. Only
 * Number Seven comes here. Left to right: the wall shaft with the Green
 * Lift (down to the kitchen) and the tunnel (to Kit's room), Main Street
 * (matchbox houses, the sock hammock, the cotton-reel table, Steve the
 * silver mouse, the bus stop), the stadium (the guard at the gate, the
 * coach, Big Brian in the right goal, the fans) and the Attic Stairs.
 *
 * Seven's chain: the password (D4) and his name (S15), the coach's broken
 * whistle (S16), Peanut's toot in the bedroom makes him the referee
 * (`c4Whistle`, the `lineup`), the ball like a sausage (D5, S19, the turn
 * `c4Ball`, S20), the marble rolls in (`c4MarbleIn`, from the bedroom), the
 * final (S22) and the penalty in the close-up `penaltycam` (D6), GOAL!
 * (S23), the prize (D7) and the purple sausage (S24: `c4MatchWon`, `xxl`).
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const W = A.MT_W;
const H = A.MT_H;
const on = (s: GameState, k: string): boolean => !!s.getFlag(k);
const NOSKIP = { skippable: false };

// ---- spots ----------------------------------------------------------------------------------

/** The coach, the guard and the keeper (as `withC4Actors` places them). */
const COACH_AT = P(1000, 380);
const GUARD_AT = P(870, 400);
const KEEPER_AT = P(1190, 360);
/** Where Seven talks to the coach on the pitch (the sausage between them). */
const BY_COACH = P(914, 384);
/** The penalty spot: Seven behind the marble, facing Big Brian. */
const PENALTY = P(1110, 372);
/** Through the gate, onto the pitch. */
const ON_PITCH = P(882, 372);
/** Where the fans' lines appear (the bottom of the text: over the stands). */
const FANS_LINE = P(950, 186);
/** The red house's door (the bottom of the knocked mouse's text). */
const DOOR_LINE = P(432, 352);
/** The cuckoo through the floorboards over the stadium (spec: its feet at (1000, 30)). */
const CUCKOO_AT = P(1000, 30);
/** The close-up's camera: the room's right end (scroll 480). */
const CAM_X = 960;
const CAM_SCROLL = 480;

// ---- the texts (spec §2.5, D4–D7, D12, S15–S24) ------------------------------------------------

const L = {
  // the hotspots
  TUNNEL: t("Squeak. (This way: Kit's room.)", 'Piep. (Hier lang: Kits Zimmer.)'),
  LIFT: t('Squeak! (The plant! The mice ride on it!)', 'Piep! (Die Pflanze! Die Mäuse fahren drauf!)'),
  LIFT_SIGN: t('"GREEN LIFT ↓ KITCHEN. HOLD ON TIGHT! (Down only.)"', '„GRÜNER LIFT ↓ KÜCHE. GUT FESTHALTEN! (Nur nach unten.)“'),
  LIFT_PULL: t("Squeak. (It's the plant. Asleep. Shhh.)", 'Piep. (Das ist die Pflanze. Sie schläft. Pssst.)'),
  WHEEE: t('Squeak! (Wheee!)', 'Piep! (Juhuuu!)'),
  NO_PAWS: t('Squeak! (With a capsule? I need my paws!)', 'Piep! (Mit einer Kapsel? Ich brauche meine Pfoten!)'),
  HOUSES: t('Squeak! (Matchbox houses. Cosy!)', 'Piep! (Streichholzschachtel-Häuser. Gemütlich!)'),
  HOUSES_OPEN: t("Squeak. (It's not MY house.)", 'Piep. (Das ist nicht MEIN Haus.)'),
  GO_AWAY: t("Go away! I'm watching the final!", 'Geh weg! Ich guck das Finale!'),
  HAMMOCK: t("Squeak. (A sock bed. Like at Wanda's!)", 'Piep. (Ein Sockenbett. Wie bei Wanda!)'),
  HAMMOCK_USE: t('Squeak. (Sleep? No! The capsule!)', 'Piep. (Schlafen? Nein! Die Kapsel!)'),
  TABLE: t('Squeak. (Bottle-cap plates. And a crumb!)', 'Piep. (Kronkorken-Teller. Und ein Krümel!)'),
  TABLE_TAKE: t("Squeak. (I want it. But it isn't mine.)", 'Piep. (Ich will ihn. Aber er gehört mir nicht.)'),
  BUS_SIGN: t('"BUS 13 → STADIUM"', '„BUS 13 → STADION“'),
  BUS: t('Squeak. (The bus is a matchbox. It never comes.)', 'Piep. (Der Bus ist eine Streichholzschachtel. Er kommt nie.)'),
  WAITING: t("Squeak. (I'm waiting. … Still waiting.)", 'Piep. (Ich warte. … Ich warte immer noch.)'),
  STEVE: t('Squeak? (A silver mouse. He never moves.)', 'Piep? (Eine silberne Maus. Er bewegt sich nie.)'),
  STEVE_TALK: t('Squeak? (Hello?) … (Nothing.)', 'Piep? (Hallo?) … (Nichts.)'),
  STEVE_PUSH: t("Squeak! (Hnnng! He's VERY good at standing.)", 'Piep! (Hmmpf! Er kann SEHR gut stehen.)'),
  DONT_RUN: t("DON'T RUN!", 'NICHT RENNEN!'),
  EVERY_MOUSE: t('Squeak. (And every mouse here runs.)', 'Piep. (Und jede Maus hier rennt.)'),
  GATE: t('Squeak. (The stadium gate. With a guard.)', 'Piep. (Das Stadiontor. Mit einem Wächter.)'),
  GUARD: t('Squeak. (A guard. With a thimble on his head.)', 'Piep. (Ein Wächter. Mit einem Fingerhut auf dem Kopf.)'),
  COACH: t('Squeak. (The coach. A whistle. A BIG voice.)', 'Piep. (Der Trainer. Eine Pfeife. Eine GROSSE Stimme.)'),
  COACH_FENCE: t('Squeak. (The coach. Behind the fence.)', 'Piep. (Der Trainer. Hinter dem Zaun.)'),
  KEEPER: t('Squeak. (The goalkeeper. "Big Brian". Not big.)', 'Piep. (Der Torwart. „Big Brian“. Nicht groß.)'),
  GOAL: t('Squeak. (Hair clips and a tea strainer. Hmm.)', 'Piep. (Haarspangen und ein Teesieb. Hm.)'),
  NOT_NOW: t('Not now, Number Seven! The final!', 'Nicht jetzt, Nummer Sieben! Das Finale!'),
  SCORE_77: t('"MICE UNITED 7 : 7 MICE CITY"', '„MICE UNITED 7 : 7 MICE CITY“'),
  SCORE_87: t('"MICE UNITED 8 : 7 MICE CITY"', '„MICE UNITED 8 : 7 MICE CITY“'),
  SCORE: t('Squeak. (Seven and seven. MY number!)', 'Piep. (Sieben und sieben. MEINE Zahl!)'),
  SCORE_8: t('Squeak! (Eight! Thanks to ME!)', 'Piep! (Acht! Dank MIR!)'),
  FANS: t('Squeak. (Fans. They shout. A lot.)', 'Piep. (Fans. Sie schreien. Viel.)'),
  FANS_SING: t("Squeak! (They're singing: SEV-EN! … ME?)", 'Piep! (Sie singen: SIE-BEN! … Für MICH?)'),
  SEVEN_CHANT: t('SEV-EN! SEV-EN!', 'SIE-BEN! SIE-BEN!'),
  SCRUM: t('Squeak! (A ball of mice! And the purple capsule!)', 'Piep! (Ein Knäuel Mäuse! Und die lila Kapsel!)'),
  SCRUM_STOP: t('Squeak?! (STOP! … Nobody hears me.)', 'Piep?! (STOPP! … Keiner hört mich.)'),
  BALL: t("Squeak! (Grandpa's capsule! A football!)", 'Piep! (Opas Kapsel! Ein Fußball!)'),
  BALL_TAKE: t("Squeak. (No. It's THEIR ball. Ask first!)", 'Piep. (Nein. Das ist IHR Ball. Erst fragen!)'),
  MARBLE: t("Squeak! (Peanut's blue ball! Round! Blue!)", 'Piep! (Peanuts blauer Ball! Rund! Blau!)'),
  CRACKS_KIT: t("Squeak. (Light. And up there: Kit's feet!)", 'Piep. (Licht. Und da oben: Kits Füße!)'),
  CRACKS: t('Squeak. (Light from the attic.)', 'Piep. (Licht vom Dachboden.)'),
  NOBODY: t('Squeak? (Kit? … Nobody there.)', 'Piep? (Kit? … Keiner da.)'),
  // D4, S15
  STOP: t("STOP! Mice only! What's the password?", 'STOPP! Nur für Mäuse! Wie heißt das Passwort?'),
  SQ1: t('Squeak.', 'Piep.'),
  SQ2: t('Squeak squeak!', 'Piep piep!'),
  SQ3: t('Squeak squeak squeak.', 'Piep piep piep.'),
  BYE: t('Squeak. (Bye.)', 'Piep. (Tschüss.)'),
  CHEESE_SHOP: t("One squeak? That's the password for the CHEESE shop.", 'Ein Piep? Das ist das Passwort für den KÄSELADEN.'),
  A_CHEESE_SHOP: t('Squeak?! (A cheese shop?!)', 'Piep?! (Ein Käseladen?!)'),
  NOT_FOR_YOU: t('Not for you.', 'Nicht für dich.'),
  TWO_SQUEAKS: t("Two squeaks? That's for the BUS. And the bus never comes.", 'Zwei Pieps? Das ist für den BUS. Und der Bus kommt nie.'),
  CORRECT: t("Correct! … And what's your name?", 'Richtig! … Und wie heißt du?'),
  SO_NAME: t("So. What's your name?", 'Also. Wie heißt du?'),
  IM_KIT: t("Squeak! (I'm Kit.)", 'Piep! (Ich bin Kit.)'),
  KIT_GIRL: t("Kit? Kit is a GIRL. A HUMAN girl. You're a mouse.", 'Kit? Kit ist ein MÄDCHEN. Ein MENSCHEN-Mädchen. Du bist eine Maus.'),
  IM_CHEESE: t("Squeak! (I'm Cheese.)", 'Piep! (Ich bin Käse.)'),
  CHEESE_SMELL: t("Cheese? … No. I can SMELL cheese. You aren't cheese.", 'Käse? … Nein. Käse kann ich RIECHEN. Du bist kein Käse.'),
  IM_SEVEN: t("Squeak! (I'm Number Seven.)", 'Piep! (Ich bin Nummer Sieben.)'),
  THE_SEVEN: t('NUMBER SEVEN?! THE Number Seven?!', 'NUMMER SIEBEN?! DIE Nummer Sieben?!'),
  BEST_PLAYER: t('The BEST football player in the WORLD?!', 'Der BESTE Fußballspieler der WELT?!'),
  AM_I: t('Squeak? (Am I?)', 'Piep? (Bin ich das?)'),
  IN_YOU_GO: t('In you go, Number Seven!', 'Rein mit dir, Nummer Sieben!'),
  // D12
  CAN_I_HELP: t('Number Seven! Can I help you?', 'Nummer Sieben! Kann ich dir helfen?'),
  Q_NAME: t("Squeak? (What's your name?)", 'Piep? (Wie heißt du?)'),
  GORDON: t('Gordon. Gordon the guard.', 'Gordon. Gordon, der Wächter.'),
  Q_AGE: t('Squeak? (How old are you?)', 'Piep? (Wie alt bist du?)'),
  TWO: t("I'm two. That's VERY old for a mouse. Respect, please!", 'Ich bin zwei. Das ist SEHR alt für eine Maus. Respekt, bitte!'),
  Q_FROM: t('Squeak? (Where are you from?)', 'Piep? (Woher kommst du?)'),
  SOCK: t("I'm from a sock. A green sock.", 'Ich komme aus einer Socke. Einer grünen Socke.'),
  PHEW: t("Squeak. (Kit's PE sock? … PHEW!)", 'Piep. (Kits Sportsocke? … PUH!)'),
  Q_SILVER: t('Squeak? (Who is the silver mouse?)', 'Piep? (Wer ist die silberne Maus?)'),
  STEVE_IS: t("That's Steve. He stands. All day. For crumbs.", 'Das ist Steve. Er steht. Den ganzen Tag. Für Krümel.'),
  BYE_SCORE: t('Bye, Number Seven! Score a goal!', 'Tschüss, Nummer Sieben! Schieß ein Tor!'),
  BYE_GOAL: t('Bye, Number Seven! What a goal!', 'Tschüss, Nummer Sieben! Was für ein Tor!'),
  // S16
  PFFF: t("PFFF! … My whistle! It's broken!", 'PFFF! … Meine Pfeife! Sie ist kaputt!'),
  NOBODY_STOPS: t('Nobody stops! We need a REFEREE!', 'Keiner hört auf! Wir brauchen einen SCHIEDSRICHTER!'),
  BIG_LOUD: t('A BIG, LOUD referee!', 'Einen GROSSEN, LAUTEN Schiedsrichter!'),
  PEANUT: t('Squeak. (Big and loud… PEANUT!)', 'Piep. (Groß und laut … PEANUT!)'),
  REFEREE_PLEASE: t('A REFEREE, please! A BIG, LOUD one!', 'Einen SCHIEDSRICHTER, bitte! Einen GROSSEN, LAUTEN!'),
  // D5, S19, S20
  PLAY_FOR_US: t('Number Seven! THE Number Seven! Do you want to play for Mice United?', 'Nummer Sieben! DIE Nummer Sieben! Willst du für Mice United spielen?'),
  YES_FOOTBALL: t("Squeak! (Yes! … What's football?)", 'Piep! (Ja! … Was ist Fußball?)'),
  BEST_JOKES: t('Ha ha! The BEST player makes the BEST jokes!', 'Ha ha! Der BESTE Spieler macht die BESTEN Witze!'),
  NO_PURPLE: t('Squeak. (No. I want your purple ball.)', 'Piep. (Nein. Ich will euren lila Ball.)'),
  CHEESE_Q: t('Squeak? (Is there cheese?)', 'Piep? (Gibt es Käse?)'),
  AFTER_FINAL: t('Cheese? AFTER the final!', 'Käse? NACH dem Finale!'),
  PRIZE: t('The ball? After the final! The winners get a prize!', 'Den Ball? Nach dem Finale! Die Sieger bekommen einen Preis!'),
  SAUSAGE: t("Our ball? It rolls funny. It's a SAUSAGE!", 'Unser Ball? Der rollt komisch. Das ist eine WURST!'),
  NEW_BALL: t('We need a NEW ball. SMALL and ROUND.', 'Wir brauchen einen NEUEN Ball. KLEIN und RUND.'),
  BLUE: t('And BLUE, please! Blue is our colour!', 'Und BLAU, bitte! Blau ist unsere Farbe!'),
  SEE: t('See? SAUSAGE.', 'Siehst du? WURST.'),
  OK: t('Squeak! (OK!)', 'Piep! (Okay!)'),
  SMALL_ROUND_BLUE: t('A SMALL, ROUND, BLUE ball, Number Seven! Please!', 'Einen KLEINEN, RUNDEN, BLAUEN Ball, Nummer Sieben! Bitte!'),
  // S22, D6, S23
  LETS_PLAY: t("A ROUND ball! A BLUE ball! Let's play!", 'Ein RUNDER Ball! Ein BLAUER Ball! Lasst uns spielen!'),
  PENALTY: t('PENALTY! Number Seven, YOU kick!', 'ELFMETER! Nummer Sieben, DU schießt!'),
  YOUR_LEFT: t('Ha! I ALWAYS jump to YOUR left! … Oops.', 'Ha! Ich springe IMMER auf DEINE linke Seite! … Hoppla.'),
  YOUR_LEFT_TELL: t("Ha! I ALWAYS jump to YOUR left! … Oops. Don't tell anybody!", "Ha! Ich springe IMMER auf DEINE linke Seite! … Hoppla. Sag's keinem!"),
  KICK_LEFT: t('Squeak! (I kick LEFT!)', 'Piep! (Ich schieße nach LINKS!)'),
  LEFT_ALWAYS: t('LEFT! I ALWAYS jump LEFT!', 'LINKS! Ich springe IMMER nach LINKS!'),
  THINK: t('He ALWAYS jumps LEFT, Seven! Think!', 'Er springt IMMER nach LINKS, Sieben! Denk nach!'),
  KICK_MIDDLE: t('Squeak! (I kick in the MIDDLE!)', 'Piep! (Ich schieße in die MITTE!)'),
  TOO_SLOW: t("Too slow! Look: I've got a sandwich.", 'Zu langsam! Schau: Ich hab ein Sandwich.'),
  EAT_BALL: t('Squeak? (I eat the ball?)', 'Piep? (Ich esse den Ball?)'),
  GLASS: t("NO! It's GLASS!", 'NEIN! Der ist aus GLAS!'),
  KICK_RIGHT: t('Squeak! (I kick RIGHT!)', 'Piep! (Ich schieße nach RECHTS!)'),
  GOAAAL: t('GOAAAL!', 'TOOOR!'),
  CUCKOO_GOAL: t('GOAL! … Er, I mean: LATE!', 'TOR! … Äh, ich meine: SPÄT!'),
  RIGHT_IS_RIGHT: t('Squeak! (RIGHT is right!)', 'Piep! (RECHTS ist richtig!)'),
  WHAT_DO_YOU_WANT: t('Number Seven! The BEST! What do you want?', 'Nummer Sieben! Der BESTE! Was willst du?'),
  // D7, S24
  CHEESE_PLEASE: t('Squeak! (Cheese, please!)', 'Piep! (Käse, bitte!)'),
  BIGGEST_CRUMB: t('Here! The BIGGEST crumb in Mouse Town!', 'Hier! Der GRÖSSTE Krümel der Mäusestadt!'),
  YUM: t('Squeak. (Yum! … And now?)', 'Piep. (Lecker! … Und jetzt?)'),
  CUP_PLEASE: t('Squeak! (The cup, please!)', 'Piep! (Den Pokal, bitte!)'),
  TEACUP: t("The cup? That's my TEACUP. … No.", 'Der Pokal? Das ist meine TEETASSE. … Nein.'),
  BLUE_BALL_Q: t('Squeak? (The blue ball?)', 'Piep? (Den blauen Ball?)'),
  OURS_NOW: t('The blue ball is OURS now! Thank you, Number Seven!', 'Der blaue Ball gehört jetzt UNS! Danke, Nummer Sieben!'),
  PURPLE_PLEASE: t('Squeak! (The purple sausage, please.)', 'Piep! (Die lila Wurst, bitte.)'),
  TAKE_IT: t('The sausage? It rolls funny. Take it!', 'Die Wurst? Die rollt komisch. Nimm sie!'),
  FOR_KIT: t("Squeak! (Grandpa's capsule! For KIT!)", 'Piep! (Opas Kapsel! Für KIT!)'),
  BEST: t("You're the BEST, Number Seven!", 'Du bist der BESTE, Nummer Sieben!'),
};

// ---- small helpers ---------------------------------------------------------------------------

/** World x on screen now (with a margin)? */
function xInView(ctx: ScriptContext, x: number, margin = 40): boolean {
  const v = ctx.scene.cameras.main.worldView;
  return x > v.x + margin && x < v.right - margin;
}

/** Where a bodiless voice (120 px blank frame) stands so its text ends at `bottom`. */
const voiceFeet = (at: Vec2): Vec2 => P(at.x, at.y + 124);

/** A voice says `line` with its text ending at `at` (`voiceAt` wants its feet). */
const voice = (ctx: ScriptContext, id: string, at: Vec2, line: string): Promise<void> => voiceAt(ctx, id, voiceFeet(at), line);
const fans = (ctx: ScriptContext, line: string) => voice(ctx, 'micevoice', FANS_LINE, line);
const coachSays = (ctx: ScriptContext, line: string) => say4(ctx, 'coach', line);
/** The coach turns to Seven. */
function coachTurns(ctx: ScriptContext): void {
  if (!hasActor(ctx, 'coach') || !hasActor(ctx, SEVEN)) return;
  ctx.face('coach', ctx.actor(SEVEN).x < ctx.actor('coach').x ? 'left' : 'right');
}
const guardSays = (ctx: ScriptContext, line: string) => say4(ctx, 'guard', line);

/** A quick hop of an actor (surprise): up and down, `ms` in all. */
async function hopActor(ctx: ScriptContext, id: string, h = 10, ms = 260): Promise<void> {
  if (!hasActor(ctx, id)) return;
  const sp = ctx.actor(id).sprite;
  const y = sp.y;
  await ctx.tween(sp, { y: y - h }, ms / 2);
  await ctx.tween(sp, { y }, ms / 2);
}

/** Layer ids and their home positions (for the staging resets). */
const HOME: Record<string, Vec2> = {};
const layer = (l: LayerDef): LayerDef => {
  HOME[l.id] = P(l.x ?? 0, l.y ?? 0);
  return l;
};
function home(ctx: ScriptContext, id: string, alpha?: number): void {
  const o = ctx.layerObj(id);
  ctx.scene.tweens.killTweensOf(o);
  o.setOrigin(0);
  o.setPosition(HOME[id].x, HOME[id].y);
  o.setScale(1);
  o.setAngle(0);
  if (alpha !== undefined) o.setAlpha(alpha);
}

// ---- the layers -------------------------------------------------------------------------------

const svg = (id: string, depth: number, b: A.Box, markup: string | ((s: GameState) => string), extra: Partial<LayerDef> = {}): LayerDef =>
  layer({ id, depth, x: b.x, y: b.y, w: b.w, h: b.h, svg: markup, ...extra });
const anim = (id: string, depth: number, b: A.Box, key: string, extra: Partial<LayerDef> = {}): LayerDef => layer({ id, depth, x: b.x, y: b.y, w: b.w, h: b.h, anim: key, ...extra });
/** A close-up layer: fixed to the screen, over everything, hidden until the close-up opens. */
const cam = (id: string, b: A.Box, markup: string): LayerDef => layer({ id, depth: Layer.FRONT, x: b.x, y: b.y, w: b.w, h: b.h, svg: markup, parallax: 0, alpha: 0 });

const FULL_SCREEN = A.PC_BOX;
const PC_LAYERS = ['pcback', 'pccoach', 'pccoachmouth', 'pckeeper', 'pckeepermouth', 'pccrouch', 'pcdive1', 'pcdive2', 'pcdive2mouth', 'pcsandwich', 'pcseven', 'pcsevenkick', 'pcmarble'];

/** Where the marble lies, by state (null: not here). */
function marbleWhere(s: GameState): 'feet' | 'spot' | 'net' | null {
  if (!on(s, 'c4MarbleIn')) return null;
  if (on(s, 'c4Goal')) return 'net';
  return on(s, 'c4FinalPlayed') ? 'spot' : 'feet';
}

const LAYERS: LayerDef[] = [
  svg('bg', Layer.BEHIND, { x: 0, y: 0, w: W, h: H }, A.mouseTownBg()),
  // Kit's shoes (and Wanda's trainers when she is up there with Kit) through a crack.
  svg('feet', Layer.BEHIND, A.FEET_BOX, (s) => A.feet(wandaSpot4(s, 'attic') !== null), { visible: (s) => charRoom(s, KIT) === 'attic' }),
  // S23 holds the board at 7 : 7 until its flip (row 5); the rest of the side view catches up under the close-up.
  svg('score', Layer.BEHIND, A.SCORE_BOX, (s) => A.scoreboard(on(s, 'c4Goal') && !stage.boardHeld)),
  anim('fans', Layer.BEHIND, A.FANS_BOX, 'mt-fans'),
  svg('stevewink', Layer.BEHIND, A.WINK_BOX, A.steveWink(), { alpha: 0 }),
  svg('lineup', 349, A.LINEUP_BOX, A.lineup(), { visible: (s) => on(s, 'c4Whistle') && !on(s, 'c4Goal') }),
  anim('party', 349, A.PARTY_BOX, 'mt-party', { visible: (s) => on(s, 'c4Goal') }),
  anim('scrum', 352, A.SCRUM_BOX, 'mt-scrum', { visible: (s) => !on(s, 'c4Whistle') }),
  anim('match', 352, A.SCRUM_BOX, 'mt-match', { alpha: 0 }),
  svg('ball', 372, A.BALL_BOX, A.ballArt(), { visible: (s) => on(s, 'c4Whistle') && !on(s, 'c4MatchWon') }),
  svg('marble4', 373, A.MARBLE4_BOX, (s) => A.marble4(marbleWhere(s) ?? 'feet'), { visible: (s) => marbleWhere(s) !== null }),
  svg('liftcar', 393, A.LIFTCAR_BOX, A.liftCar()),
  svg('fence', 394.5, A.FENCE_BOX, A.fence()),
  svg('gate', 394.5, A.GATE_BOX, A.gateArt(false), { visible: (s) => !on(s, 'c4GateOpen') }),
  svg('gateopen', 394.5, A.GATE_BOX, A.gateArt(true), { visible: (s) => on(s, 'c4GateOpen') }),
  svg('pile', 399, A.PILE_BOX, A.pile(), { alpha: 0 }),
  svg('carriers', 376, A.CARRY_BOX, A.carriers(), { alpha: 0 }),
  svg('crumb', 402, A.CRUMB_BOX, A.crumb(), { alpha: 0 }),
  svg('runners', 401, A.RUNNERS_BOX, A.runners(), { alpha: 0 }),
  cam('pcback', FULL_SCREEN, A.pcBack()),
  cam('pccoach', FULL_SCREEN, A.pcCoach()),
  cam('pccoachmouth', A.PC_MOUTHS.pccoach.box, A.pcMouth('pccoach')),
  cam('pckeeper', FULL_SCREEN, A.pcKeeper('idle')),
  cam('pckeepermouth', A.PC_MOUTHS.pckeeper.box, A.pcMouth('pckeeper')),
  cam('pccrouch', FULL_SCREEN, A.pcKeeper('crouch')),
  cam('pcdive1', FULL_SCREEN, A.pcKeeper('dive1')),
  cam('pcdive2', FULL_SCREEN, A.pcKeeper('dive2')),
  cam('pcdive2mouth', A.PC_MOUTHS.pcdive2.box, A.pcMouth('pcdive2')),
  cam('pcsandwich', FULL_SCREEN, A.pcSandwich()),
  cam('pcmarble', A.PC_MARBLE_BOX, A.pcMarble()),
  cam('pcseven', FULL_SCREEN, A.pcSeven(false)),
  cam('pcsevenkick', FULL_SCREEN, A.pcSeven(true)),
];

const ANIMS = [
  { key: 'mt-fans', frames: A.FANS_FRAMES, frameRate: 6 },
  { key: 'mt-scrum', frames: A.SCRUM_FRAMES, frameRate: 8 },
  { key: 'mt-match', frames: A.MATCH_FRAMES, frameRate: 10 },
  { key: 'mt-party', frames: A.PARTY_FRAMES, frameRate: 6 },
];
const ASSETS = withC4Casts(
  {
    svgImages: ANIMS.flatMap((a) => a.frames),
    anims: ANIMS.map((a) => ({ key: a.key, textures: a.frames.map((f) => f.key), frameRate: a.frameRate })),
  },
  'mousetown'
);

/** The street; with `c4GateOpen` the pitch through the gate too (spec §2.5). */
function walkArea(s: GameState): Vec2[] {
  if (!on(s, 'c4GateOpen')) return [P(40, 395), P(1400, 395), P(1400, 440), P(40, 440)];
  return [P(40, 395), P(860, 395), P(860, 390), P(700, 390), P(700, 320), P(1200, 320), P(1200, 390), P(900, 390), P(900, 395), P(1400, 395), P(1400, 440), P(40, 440)];
}

// ---- the staging state ---------------------------------------------------------------------

/** Module state of one visit (reset on entry and exit). */
const stage = {
  /** The close-up is open: where Seven stood before it. */
  camFrom: null as { x: number; y: number; facing: Facing } | null,
  /** Steve waits for Seven to turn away after Talk (his one wink). */
  steveArmed: false,
  /** The dialogs' scene choices (run after the dialog has closed). */
  gatePassed: false,
  s19: null as 'yes' | 'no' | null,
  kickRight: false,
  prizeWon: false,
  /** S23: the scoreboard stays at 7 : 7 until it flips (the `score` layer reads it). */
  boardHeld: false,
};

function resetStage(ctx: ScriptContext): void {
  stage.camFrom = null;
  stage.steveArmed = false;
  stage.gatePassed = false;
  stage.s19 = null;
  stage.kickRight = false;
  stage.prizeWon = false;
  stage.boardHeld = false;
  for (const id of PC_LAYERS) home(ctx, id, 0);
  for (const id of ['match', 'pile', 'runners', 'stevewink', 'carriers', 'crumb']) home(ctx, id, 0);
  for (const id of ['scrum', 'ball', 'gate', 'lineup', 'marble4', 'liftcar', 'score']) home(ctx, id, 1);
}

// ---- the exits (spec §2.5) --------------------------------------------------------------------

/** The tunnel: out in the bedroom (its `hole` entry). */
async function tunnelExit(ctx: ScriptContext): Promise<void> {
  const sp = ctx.actor(SEVEN).sprite;
  ctx.face(SEVEN, 'left');
  await ctx.tween(sp, { x: 22, alpha: 0 }, 450);
  setArrival(SEVEN, 'tunnel');
  await ctx.goToRoom('bedroom', entryOf('bedroom', 'hole'));
}

/** The Green Lift down to the kitchen (its `lift` entry); not with the capsule. */
async function liftExit(ctx: ScriptContext): Promise<void> {
  if (holds(ctx.state, 'xxl', SEVEN)) return sevenSay4(ctx, L.NO_PAWS);
  const sp = ctx.actor(SEVEN).sprite;
  // Into the matchbox car…
  ctx.face(SEVEN, 'up');
  await ctx.tween(sp, { x: 151, y: 389 }, 250);
  if (await ctx.once('c4LiftRide')) await sevenSay4(ctx, L.WHEEE);
  // …and down the shoot, through the floor.
  ctx.sfx('zap');
  const car = ctx.layerObj('liftcar');
  await Promise.all([ctx.tween(car, { y: car.y + 70, alpha: 0 }, 700), ctx.tween(sp, { y: sp.y + 70, alpha: 0 }, 700)]);
  setArrival(SEVEN, 'lift');
  await ctx.goToRoom('kitchen', entryOf('kitchen', 'lift'));
}

/** Up the Attic Stairs to the attic's mouse corner. */
async function stairsExit(ctx: ScriptContext): Promise<void> {
  const sp = ctx.actor(SEVEN).sprite;
  ctx.face(SEVEN, 'right');
  void ctx.animate(SEVEN, 'walk');
  await ctx.tween(sp, { x: 1396, y: 240 }, 650);
  void ctx.animate(SEVEN, 'climb');
  await ctx.tween(sp, { y: 52, alpha: 0 }, 750);
  await ctx.animate(SEVEN, null);
  setArrival(SEVEN, 'atticstairs');
  await ctx.goToRoom('attic', entryOf('attic', 'mousecorner'));
}

// ---- Main Street ------------------------------------------------------------------------------

async function liftLook(ctx: ScriptContext): Promise<void> {
  await sevenSay4(ctx, L.LIFT);
  c4Toast(ctx, L.LIFT_SIGN);
}

/** He knocks; the mouse inside shouts through the door. */
async function housesTalk(ctx: ScriptContext): Promise<void> {
  ctx.sfx('step');
  await ctx.wait(220);
  ctx.sfx('step');
  await ctx.wait(500);
  await voice(ctx, 'micevoice', DOOR_LINE, L.GO_AWAY);
  await hopActor(ctx, SEVEN, 8, 240);
}

async function busLook(ctx: ScriptContext): Promise<void> {
  c4Toast(ctx, L.BUS_SIGN);
  await sevenSay4(ctx, L.BUS);
}

async function steveTalk(ctx: ScriptContext): Promise<void> {
  await sevenSay4(ctx, L.STEVE_TALK);
  // He winks the first time Seven turns away (once): the `steveWink` ambient.
  if (!on(ctx.state, 'once:c4Wink')) stage.steveArmed = true;
}

async function stevePush(ctx: ScriptContext): Promise<void> {
  const sp = ctx.actor(SEVEN).sprite;
  const x = sp.x;
  void ctx.animate(SEVEN, 'walk');
  await ctx.tween(sp, { x: x + 10 }, 300);
  await ctx.wait(300);
  await ctx.tween(sp, { x }, 200);
  await ctx.animate(SEVEN, null);
  await sevenSay4(ctx, L.STEVE_PUSH);
}

async function dontRunLook(ctx: ScriptContext): Promise<void> {
  c4Toast(ctx, L.DONT_RUN);
  await sevenSay4(ctx, L.EVERY_MOUSE);
}

// ---- the gate and the guard: D4, S15, D12 ----------------------------------------------------

/** S15 (§6.15): THE Number Seven. */
async function s15(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4GateOpen', true);
  await sevenSay4(ctx, L.IM_SEVEN);
  // The guard nearly drops his matchstick.
  await hopActor(ctx, 'guard', 12, 300);
  await guardSays(ctx, L.THE_SEVEN);
  await guardSays(ctx, L.BEST_PLAYER);
  await sevenSay4(ctx, L.AM_I);
  await guardSays(ctx, L.IN_YOU_GO);
  // The matchbox gate slides open.
  ctx.sfx('open');
  const g = ctx.layerObj('gate');
  await ctx.tween(g, { x: HOME.gate.x - 58 }, 1000);
  await ctx.repaint();
  home(ctx, 'gate', 1);
  await fans(ctx, L.SEVEN_CHANT);
  await easy4(ctx);
}

async function guardTalk(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'c4GateOpen')) {
    await guardSays(ctx, L.CAN_I_HELP);
    await ctx.dialog('c4Guard');
    return;
  }
  await guardSays(ctx, L.STOP);
  stage.gatePassed = false;
  await ctx.dialog('c4Gate');
  if (stage.gatePassed) {
    stage.gatePassed = false;
    await s15(ctx);
  }
}

/** The gate: before the password the guard stops Seven; after, onto the pitch. */
async function gateOpen(ctx: ScriptContext): Promise<void> {
  if (!on(ctx.state, 'c4GateOpen')) return guardTalk(ctx);
  await ctx.walkTo(SEVEN, ON_PITCH.x, ON_PITCH.y);
}

const c4Gate: DialogDef = {
  id: 'c4Gate',
  start: 'password',
  nodes: {
    password: {
      choices: [
        {
          text: L.SQ1,
          script: async (ctx) => {
            await guardSays(ctx, L.CHEESE_SHOP);
            await sevenSay4(ctx, L.A_CHEESE_SHOP);
            await guardSays(ctx, L.NOT_FOR_YOU);
          },
        },
        { text: L.SQ2, script: (ctx) => guardSays(ctx, L.TWO_SQUEAKS) },
        { text: L.SQ3, script: (ctx) => guardSays(ctx, L.CORRECT), next: 'name' },
        { text: L.BYE, end: true },
      ],
    },
    name: {
      choices: [
        {
          text: L.IM_KIT,
          script: async (ctx) => {
            await guardSays(ctx, L.KIT_GIRL);
            await guardSays(ctx, L.SO_NAME);
          },
        },
        {
          text: L.IM_CHEESE,
          script: async (ctx) => {
            await guardSays(ctx, L.CHEESE_SMELL);
            await guardSays(ctx, L.SO_NAME);
          },
        },
        // S15 plays once the dialog has closed (its first row is this line).
        { text: L.IM_SEVEN, say: false, end: true, script: async () => void (stage.gatePassed = true) },
        { text: L.BYE, end: true },
      ],
    },
  },
};

const c4Guard: DialogDef = {
  id: 'c4Guard',
  start: 'main',
  nodes: {
    main: {
      choices: [
        { text: L.Q_NAME, script: (ctx) => guardSays(ctx, L.GORDON) },
        { text: L.Q_AGE, script: (ctx) => guardSays(ctx, L.TWO) },
        {
          text: L.Q_FROM,
          script: async (ctx) => {
            await guardSays(ctx, L.SOCK);
            await sevenSay4(ctx, L.PHEW);
          },
        },
        { text: L.Q_SILVER, script: (ctx) => guardSays(ctx, L.STEVE_IS) },
        { text: L.BYE, end: true, script: (ctx) => guardSays(ctx, on(ctx.state, 'c4Goal') ? L.BYE_GOAL : L.BYE_SCORE) },
      ],
    },
  },
};

// ---- the coach: S16, D5, S19, S20, S22, D6, S23, D7, S24 ------------------------------------

/** S16 (§6.16): no referee. */
async function s16(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4RefNeeded', true);
  // The scrum rolls past behind them.
  const sc = ctx.layerObj('scrum');
  ctx.scene.tweens.killTweensOf(sc);
  void ctx.tween(sc, { x: HOME.scrum.x - 120 }, 1200).then(() => ctx.tween(sc, { x: HOME.scrum.x }, 1200));
  await ctx.animate('coach', 'whistle', 1400);
  await coachSays(ctx, L.PFFF);
  await coachSays(ctx, L.NOBODY_STOPS);
  await coachSays(ctx, L.BIG_LOUD);
  // A beat: Seven thinks… and has it.
  await ctx.wait(400);
  await hopActor(ctx, SEVEN, 10, 280);
  await sevenSay4(ctx, L.PEANUT);
  await easy4(ctx);
}

/** S19 (§6.18): a ball like a sausage; the turn `c4Ball` (rest: S20). */
async function s19(ctx: ScriptContext, pick: 'yes' | 'no'): Promise<void> {
  ctx.setFlag('c4BallWanted', true);
  if (pick === 'no') {
    await sevenSay4(ctx, L.NO_PURPLE);
    await coachSays(ctx, L.PRIZE);
  } else {
    await sevenSay4(ctx, L.YES_FOOTBALL);
    await coachSays(ctx, L.BEST_JOKES);
  }
  await coachSays(ctx, L.SAUSAGE);
  giveTurn(ctx, 'c4Ball');
}

/** The coach kicks the sausage to show: it wobbles round in a circle back to his feet. */
async function wobbleBall(ctx: ScriptContext): Promise<void> {
  const b = ctx.layerObj('ball');
  ctx.scene.tweens.killTweensOf(b);
  const hx = HOME.ball.x + A.BALL_BOX.w / 2;
  const hy = HOME.ball.y + A.BALL_BOX.h / 2;
  b.setOrigin(0.5).setPosition(hx, hy);
  ctx.sfx('step');
  await ctx.tween(b, { x: hx - 46, y: hy - 10, angle: 200 }, 750);
  await ctx.tween(b, { x: hx, y: hy, angle: 360 }, 750);
  b.setOrigin(0).setAngle(0).setPosition(HOME.ball.x, HOME.ball.y);
}

/** S20 (§6.18): SMALL, ROUND, BLUE. */
async function s20(ctx: ScriptContext): Promise<void> {
  await ctx.once('c4BallTold');
  await coachSays(ctx, L.NEW_BALL);
  await coachSays(ctx, L.BLUE);
  await wobbleBall(ctx);
  await coachSays(ctx, L.SEE);
  await sevenSay4(ctx, L.OK);
  await easy4(ctx);
}

const c4Coach: DialogDef = {
  id: 'c4Coach',
  start: 'main',
  nodes: {
    main: {
      choices: [
        // S19 plays once the dialog has closed (its first row is the answer).
        { text: L.YES_FOOTBALL, say: false, end: true, script: async () => void (stage.s19 = 'yes') },
        { text: L.NO_PURPLE, say: false, end: true, script: async () => void (stage.s19 = 'no') },
        { text: L.CHEESE_Q, script: (ctx) => coachSays(ctx, L.AFTER_FINAL) },
      ],
    },
  },
};

/** The close-up: actors stand in front of their close-up selves, so their lines sit right. */
function camSpeaker(ctx: ScriptContext, id: string, screenX: number, textBottom: number, facing: Facing): void {
  if (!hasActor(ctx, id)) return;
  const a = ctx.actor(id);
  const top = a.sprite.displayHeight - (a.def.headroom ?? 0) * a.sprite.scaleY;
  ctx.place(id, CAM_SCROLL + screenX, textBottom + top + 4, facing);
}

/**
 * The close-up `penaltycam` opens (0.5 s): the goal from behind Seven, so the
 * screen's left is Seven's left (§2.5). `final`: the penalty (the marble on
 * the spot, the coach peeking in).
 */
async function openCam(ctx: ScriptContext, final: boolean): Promise<void> {
  const seven = ctx.actor(SEVEN);
  stage.camFrom = { x: seven.x, y: seven.y, facing: seven.facing };
  await ctx.panCamera(CAM_X, undefined, 300);
  for (const id of PC_LAYERS) home(ctx, id, 0);
  camSpeaker(ctx, 'keeper', A.PC_KEEPER.x, 176, 'down');
  camSpeaker(ctx, SEVEN, A.PC_SEVEN.x, 300, 'up');
  if (final) camSpeaker(ctx, 'coach', A.PC_COACH.x, 300, 'down');
  const show = ['pcback', 'pckeeper', 'pcseven', ...(final ? ['pcmarble', 'pccoach'] : [])];
  await Promise.all(show.map((id) => ctx.tween(ctx.layerObj(id), { alpha: 1 }, 500)));
}

/** The close-up closes; everybody back in the picture. */
async function closeCam(ctx: ScriptContext, ms = 500): Promise<void> {
  await Promise.all(PC_LAYERS.map((id) => ctx.tween(ctx.layerObj(id), { alpha: 0 }, ms)));
  for (const id of PC_LAYERS) home(ctx, id, 0);
  ctx.place('keeper', KEEPER_AT.x, KEEPER_AT.y, 'left');
  ctx.place('coach', COACH_AT.x, COACH_AT.y, 'left');
  const from = stage.camFrom;
  if (from) ctx.place(SEVEN, from.x, from.y, from.facing);
  stage.camFrom = null;
  coachTurns(ctx);
  await ctx.followPlayer(300);
}

/**
 * A line in the close-up: the big face that says it opens and shuts its mouth
 * (about six times a second). The open mouth is a layer of its own over the
 * still picture `of`; it shows only while that picture is there, at its place
 * (Brian hops while he talks, D4).
 */
async function camSays(ctx: ScriptContext, id: 'keeper' | 'coach', of: keyof typeof A.PC_MOUTHS, line: string): Promise<void> {
  const face = ctx.layerObj(of);
  const mouth = ctx.layerObj(`${of}mouth`);
  const flap = () => {
    const there = face.alpha === 1 && face.x === HOME[of].x && face.y === HOME[of].y;
    mouth.setAlpha(there && Math.floor(ctx.gameTime / 160) % 2 === 0 ? 1 : 0);
  };
  const { events } = ctx.scene;
  events.on('update', flap);
  try {
    await say4(ctx, id, line);
  } finally {
    events.off('update', flap);
    mouth.setAlpha(0);
  }
}

/**
 * Big Brian hops to the screen's left to show it, and back (about 1 s), with
 * his `jumpleft` frames: a crouch, the leap (in the air, arms up), the
 * landing crouch over there, then a hop home on his feet.
 */
async function keeperHop(ctx: ScriptContext): Promise<void> {
  const show = (id: string, dx = 0, dy = 0) => {
    for (const o of ['pckeeper', 'pccrouch', 'pcdive1']) ctx.layerObj(o).setAlpha(0);
    return ctx.layerObj(id).setPosition(HOME[id].x + dx, HOME[id].y + dy).setAlpha(1);
  };
  show('pccrouch');
  await ctx.wait(120);
  // The leap: the in-air frame is drawn 110 px to the left; it flies there from above his spot.
  const d = show('pcdive1', 96, 6);
  await ctx.tween(d, { x: HOME.pcdive1.x - 10, y: HOME.pcdive1.y - 8 }, 260);
  show('pccrouch', -120);
  await ctx.wait(150);
  const k = show('pckeeper', -120);
  await ctx.tween(k, { x: HOME.pckeeper.x, y: HOME.pckeeper.y - 20 }, 280);
  await ctx.tween(k, { y: HOME.pckeeper.y }, 240);
  home(ctx, 'pccrouch', 0);
  home(ctx, 'pcdive1', 0);
  home(ctx, 'pckeeper', 1);
}

/** Seven kicks in the close-up: the kick pose for a moment. */
async function camKick(ctx: ScriptContext): Promise<void> {
  ctx.layerObj('pcseven').setAlpha(0);
  ctx.layerObj('pcsevenkick').setAlpha(1);
  ctx.sfx('step');
  await ctx.wait(200);
}
function camReady(ctx: ScriptContext): void {
  for (const id of PC_LAYERS) home(ctx, id, ['pcback', 'pckeeper', 'pcseven', 'pcmarble', 'pccoach'].includes(id) ? 1 : 0);
}
/** Brian dives to the screen's left: crouch, in the air, flat with his gloves up. */
async function camDive(ctx: ScriptContext): Promise<void> {
  ctx.layerObj('pckeeper').setAlpha(0);
  ctx.layerObj('pccrouch').setAlpha(1);
  await ctx.wait(120);
  ctx.layerObj('pccrouch').setAlpha(0);
  ctx.layerObj('pcdive1').setAlpha(1);
  await ctx.wait(160);
  ctx.layerObj('pcdive1').setAlpha(0);
  ctx.layerObj('pcdive2').setAlpha(1);
}
const marbleTo = (ctx: ScriptContext, to: Vec2, ms: number, scale = 1) =>
  ctx.tween(ctx.layerObj('pcmarble'), { x: HOME.pcmarble.x + (to.x - A.PC_SPOT.x), y: HOME.pcmarble.y + (to.y - A.PC_SPOT.y), scale }, ms);

/** D6, LEFT: Brian dives left and catches it. */
async function kickLeft(ctx: ScriptContext): Promise<void> {
  await camKick(ctx);
  void camDive(ctx);
  await marbleTo(ctx, A.PC_LEFT, 600, 0.9);
  ctx.sfx('pickup');
  await ctx.wait(300);
  await camSays(ctx, 'keeper', 'pcdive2', L.LEFT_ALWAYS);
  await camSays(ctx, 'coach', 'pccoach', L.THINK);
  camReady(ctx);
}

/** D6, MIDDLE: the marble rolls very, very slowly; Brian has a sandwich and stops it with one foot. */
async function kickMiddle(ctx: ScriptContext): Promise<void> {
  await camKick(ctx);
  const sw = ctx.layerObj('pcsandwich').setAlpha(1);
  // He takes a bite (the sandwich to his mouth and back) while the marble rolls to his foot.
  const bite = async () => {
    await ctx.wait(300);
    await ctx.tween(sw, { x: HOME.pcsandwich.x - 10, y: HOME.pcsandwich.y - 4 }, 260);
    ctx.sfx('step');
    await ctx.tween(sw, { x: HOME.pcsandwich.x, y: HOME.pcsandwich.y }, 300);
  };
  await Promise.all([bite(), marbleTo(ctx, { x: A.PC_KEEPER.x + 18, y: A.PC_KEEPER.y - 6 }, 1500, 0.9)]);
  ctx.sfx('step');
  await camSays(ctx, 'keeper', 'pckeeper', L.TOO_SLOW);
  camReady(ctx);
}

/** D6, eat it: a bite, a "tink". */
async function eatBall(ctx: ScriptContext): Promise<void> {
  const s7 = ctx.layerObj('pcseven');
  await ctx.tween(s7, { y: HOME.pcseven.y + 16 }, 220);
  ctx.sfx('zap');
  await ctx.tween(s7, { y: HOME.pcseven.y }, 280);
  await camSays(ctx, 'coach', 'pccoach', L.GLASS);
}

const c4Penalty: DialogDef = {
  id: 'c4Penalty',
  start: 'kick',
  nodes: {
    kick: {
      choices: [
        { text: L.KICK_LEFT, script: kickLeft },
        { text: L.KICK_MIDDLE, script: kickMiddle },
        { text: L.EAT_BALL, script: eatBall },
        // S23 plays once the dialog has closed (its first row is this line).
        { text: L.KICK_RIGHT, say: false, end: true, script: async () => void (stage.kickRight = true) },
      ],
    },
  },
};

/** The penalty: Seven on the spot, the close-up, D6 (and S23 on RIGHT). `talk`: reopened by Talk. */
async function penalty(ctx: ScriptContext, talk: boolean): Promise<void> {
  if (talk) await coachSays(ctx, L.PENALTY);
  await ctx.walkTo(SEVEN, PENALTY.x, PENALTY.y);
  ctx.face(SEVEN, 'right');
  await openCam(ctx, true);
  if (!talk) {
    await camSays(ctx, 'keeper', 'pckeeper', L.YOUR_LEFT);
    await keeperHop(ctx);
  }
  stage.kickRight = false;
  await ctx.dialog('c4Penalty');
  if (stage.kickRight) {
    stage.kickRight = false;
    await s23(ctx);
  }
}

/** S22 (§6.20): the final. */
async function s22(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4FinalPlayed', true);
  await coachSays(ctx, L.LETS_PLAY);
  // The match: ten mice and the marble in a cloud; Seven runs after it and never touches it.
  const lineupObj = ctx.layerObj('lineup');
  const m = ctx.layerObj('match');
  home(ctx, 'match', 0);
  lineupObj.setAlpha(0);
  ctx.layerObj('marble4').setAlpha(0);
  m.setAlpha(1);
  ctx.sfx('win');
  // Seven's legs run along the front of the cloud (his depth above the match layer's 352), so he is seen chasing.
  const legs: Array<[number, Vec2]> = [
    [-150, P(780, 362)],
    [130, P(1060, 358)],
    [-20, P(940, 366)],
  ];
  for (const [dx, to] of legs) {
    await Promise.all([ctx.tween(m, { x: HOME.match.x + dx }, 2000), ctx.walkTo(SEVEN, to.x, to.y)]);
  }
  // A MICE CITY player sits on Seven; far away, through the wall, a toot; everybody freezes and looks left.
  const seven = ctx.actor(SEVEN);
  ctx.layerObj('pile').setPosition(seven.x - 45, seven.y - 86).setAlpha(1);
  home(ctx, 'match', 0);
  lineupObj.setAlpha(1);
  ctx.sfx('toot');
  await ctx.wait(1000);
  home(ctx, 'pile', 0);
  await ctx.repaint();
  ctx.layerObj('marble4').setAlpha(1);
  await coachSays(ctx, L.PENALTY);
  await penalty(ctx, false);
}

/** The scoreboard flips (a calendar page) to 8 : 7. */
async function flipBoard(ctx: ScriptContext): Promise<void> {
  const sc = ctx.layerObj('score');
  await ctx.tween(sc, { scaleY: 0 }, 180);
  stage.boardHeld = false;
  await ctx.repaint();
  await ctx.tween(sc, { scaleY: 1 }, 220);
}

/**
 * How high the players lift Seven (his feet on their raised paws; his
 * `cheer` frames are drawn off the ground already), and how far they carry
 * him (and back). Lifted from the penalty spot (y 372) he stays at depth 350,
 * in front of the dancers (349).
 */
const CARRY_LIFT = 22;
const CARRY_RUN = -84;

/** The players carry Seven (`cheer`) along the pitch and back, 2 s. */
async function carrySeven(ctx: ScriptContext): Promise<void> {
  if (!hasActor(ctx, SEVEN)) return;
  const seven = ctx.actor(SEVEN);
  const sp = seven.sprite;
  const x0 = sp.x;
  const y0 = sp.y;
  const facing = seven.facing;
  const c = ctx.layerObj('carriers');
  const cx = x0 - A.CARRY_FEET.x;
  const cy = y0 - A.CARRY_FEET.y;
  c.setPosition(cx, cy + 10).setAlpha(0);
  void ctx.animate(SEVEN, 'cheer');
  await Promise.all([ctx.tween(c, { alpha: 1, y: cy }, 300), ctx.tween(sp, { y: y0 - CARRY_LIFT }, 300)]);
  for (const dx of [CARRY_RUN, 0]) {
    await Promise.all([ctx.tween(c, { x: cx + dx }, 650), ctx.tween(sp, { x: x0 + dx }, 650)]);
  }
  await Promise.all([ctx.tween(sp, { y: y0 }, 250), ctx.tween(c, { alpha: 0, y: cy + 10 }, 250)]);
  home(ctx, 'carriers', 0);
  ctx.place(SEVEN, x0, y0, facing);
  await ctx.animate(SEVEN, null);
}

/** S23 (§6.21): GOAL! */
async function s23(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4Goal', true);
  // Under the close-up the side view catches up: the players dance, the
  // marble lies in the net. Only the scoreboard waits for its flip (row 5).
  stage.boardHeld = true;
  await ctx.repaint();
  await sevenSay4(ctx, L.KICK_RIGHT);
  await camKick(ctx);
  void camDive(ctx);
  await marbleTo(ctx, A.PC_RIGHT, 500, 0.55);
  ctx.sfx('win');
  await ctx.wait(700);
  await closeCam(ctx, 800);
  // Big Brian turns round to the marble in his net.
  if (hasActor(ctx, 'keeper')) ctx.face('keeper', 'right');
  await fans(ctx, L.GOAAAL);
  // The cuckoo clock upstairs, through the floorboards.
  await voiceAt(ctx, 'cuckoo', CUCKOO_AT, L.CUCKOO_GOAL);
  // The scoreboard flips to 8 : 7 as the players carry Seven.
  await Promise.all([flipBoard(ctx), carrySeven(ctx)]);
  await sevenSay4(ctx, L.RIGHT_IS_RIGHT);
  // Seven stands on the penalty spot, right of the coach: they face each other.
  coachTurns(ctx);
  ctx.face(SEVEN, 'left');
  await coachSays(ctx, L.WHAT_DO_YOU_WANT);
  await prize(ctx);
}

/** D7, cheese: the coach hands over the BIGGEST crumb, Seven eats it in three bites (1 s). */
async function eatCrumb(ctx: ScriptContext): Promise<void> {
  if (!hasActor(ctx, SEVEN) || !hasActor(ctx, 'coach')) return;
  const seven = ctx.actor(SEVEN);
  const coach = ctx.actor('coach');
  const dir = coach.x < seven.x ? -1 : 1;
  ctx.face(SEVEN, dir < 0 ? 'left' : 'right');
  const c = ctx.layerObj('crumb').setOrigin(0.5);
  // From the coach's paw to Seven's.
  c.setPosition(coach.x - dir * 14, coach.y - 44).setAlpha(1);
  ctx.sfx('pickup');
  await ctx.tween(c, { x: seven.x + dir * 12, y: seven.y - 30 }, 320);
  void ctx.animate(SEVEN, 'talk', 1000);
  for (const k of [0.68, 0.36, 0]) {
    ctx.sfx('step');
    await ctx.tween(c, { scale: k }, 120);
    await ctx.wait(213);
  }
  home(ctx, 'crumb', 0);
  await ctx.animate(SEVEN, null);
}

const c4Prize: DialogDef = {
  id: 'c4Prize',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: L.CHEESE_PLEASE,
          script: async (ctx) => {
            await coachSays(ctx, L.BIGGEST_CRUMB);
            await eatCrumb(ctx);
            await sevenSay4(ctx, L.YUM);
          },
        },
        { text: L.CUP_PLEASE, script: (ctx) => coachSays(ctx, L.TEACUP) },
        { text: L.BLUE_BALL_Q, script: (ctx) => coachSays(ctx, L.OURS_NOW) },
        // S24 plays once the dialog has closed (its first row is this line).
        { text: L.PURPLE_PLEASE, say: false, end: true, script: async () => void (stage.prizeWon = true) },
      ],
    },
  },
};

/** D7 (and S24 on the purple sausage). */
async function prize(ctx: ScriptContext): Promise<void> {
  stage.prizeWon = false;
  await ctx.dialog('c4Prize');
  if (stage.prizeWon) {
    stage.prizeWon = false;
    await s24(ctx);
  }
}

/** S24 (§6.21): the purple sausage. */
async function s24(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4MatchWon', true);
  await sevenSay4(ctx, L.PURPLE_PLEASE);
  await coachSays(ctx, L.TAKE_IT);
  if (!holds(ctx.state, 'xxl', SEVEN)) ctx.addItem('xxl', { char: SEVEN });
  await ctx.repaint();
  await sevenSay4(ctx, L.FOR_KIT, 'cheer');
  await easy4(ctx);
}

/** Talk to the coach: the step of the chain the state is at. */
async function coachTalk(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (!on(s, 'c4GateOpen')) return sevenSay4(ctx, L.COACH_FENCE);
  coachTurns(ctx);
  if (!on(s, 'c4RefNeeded')) return s16(ctx);
  if (!on(s, 'c4Whistle')) return coachSays(ctx, L.REFEREE_PLEASE);
  if (!on(s, 'c4BallWanted')) {
    await coachSays(ctx, L.PLAY_FOR_US);
    stage.s19 = null;
    await ctx.dialog('c4Coach');
    const pick = stage.s19;
    stage.s19 = null;
    if (pick) await s19(ctx, pick);
    return;
  }
  if (!on(s, 'c4MarbleIn')) {
    // During the turn `c4Ball` this click plays its rest itself.
    if (!on(s, 'once:c4BallTold')) {
      closeTurn(ctx, 'c4Ball');
      return s20(ctx);
    }
    return coachSays(ctx, L.SMALL_ROUND_BLUE);
  }
  if (!on(s, 'c4FinalPlayed')) return s22(ctx);
  if (!on(s, 'c4Goal')) return penalty(ctx, true);
  if (!on(s, 'c4MatchWon')) {
    await coachSays(ctx, L.WHAT_DO_YOU_WANT);
    return prize(ctx);
  }
  await coachSays(ctx, L.BEST);
}

/** Talk to Big Brian: the close-up; he tells where he jumps (and hops to show it). */
async function keeperTalk(ctx: ScriptContext): Promise<void> {
  await openCam(ctx, false);
  await Promise.all([camSays(ctx, 'keeper', 'pckeeper', L.YOUR_LEFT_TELL), ctx.wait(1200).then(() => keeperHop(ctx))]);
  await closeCam(ctx);
}

async function goalUse(ctx: ScriptContext): Promise<void> {
  if (!on(ctx.state, 'c4FinalPlayed')) return coachSays(ctx, L.NOT_NOW);
  const d = c4Default('use');
  if (d) await sevenSay4(ctx, d);
}

async function scoreLook(ctx: ScriptContext): Promise<void> {
  const goal = on(ctx.state, 'c4Goal');
  c4Toast(ctx, goal ? L.SCORE_87 : L.SCORE_77);
  await sevenSay4(ctx, goal ? L.SCORE_8 : L.SCORE);
}

async function fansLook(ctx: ScriptContext): Promise<void> {
  await sevenSay4(ctx, on(ctx.state, 'c4Whistle') ? L.FANS_SING : L.FANS);
}

/** Talk to the fans: after the referee they chant; before, they only shout at the scrum. */
async function fansTalk(ctx: ScriptContext): Promise<void> {
  if (on(ctx.state, 'c4Whistle')) return fans(ctx, L.SEVEN_CHANT);
  await sevenSay4(ctx, L.FANS);
}

async function cracksLook(ctx: ScriptContext): Promise<void> {
  await sevenSay4(ctx, charRoom(ctx.state, KIT) === 'attic' ? L.CRACKS_KIT : L.CRACKS);
}

/** Talk up through the floorboards: Kit answers with the next step, if she is up there. */
async function cracksTalk(ctx: ScriptContext): Promise<void> {
  if (charRoom(ctx.state, KIT) !== 'attic') return sevenSay4(ctx, L.NOBODY);
  await kitSay(ctx, helperFor(ctx.state, c4Row(ctx.state), 'kit'));
  // §1.6.9 "Easy mode": after the helper line, the row's easy line.
  await easy4(ctx);
}

// ---- the hotspots (spec §2.5) ---------------------------------------------------------------

const gateOpenNow = (): boolean => on(engine.state, 'c4GateOpen');
/** A walk spot on the pitch once the gate is open, else on the street. */
const spot = (pitch: Vec2, street: Vec2): Vec2 => (gateOpenNow() ? pitch : street);

const HOTSPOTS: HotspotDef[] = [
  { id: 'cracks', name: t('floorboards', 'Bodendielen'), rect: { x: 0, y: 0, w: 1440, h: 58 } },
  { id: 'fans', name: t('fans', 'Fans'), rect: { x: 650, y: 176, w: 600, h: 110 } },
  { id: 'score', name: t('scoreboard', 'Anzeigetafel'), rect: { x: 895, y: 70, w: 112, h: 80 } },
  { id: 'tunnel', name: t('tunnel', 'Tunnel'), rect: { x: 0, y: 340, w: 80, h: 100 }, walkTo: P(60, 420), defaultVerb: 'use' },
  { id: 'lift', name: t('Green Lift', 'Grüner Lift'), rect: { x: 110, y: 120, w: 90, h: 300 }, walkTo: P(160, 420), facing: 'up', defaultVerb: 'use' },
  { id: 'dontrun', name: t('sign', 'Schild'), rect: { x: 244, y: 290, w: 56, h: 42 }, walkTo: P(272, 414), facing: 'up' },
  { id: 'houses', name: t('matchbox houses', 'Streichholzschachtel-Häuser'), rect: { x: 300, y: 282, w: 222, h: 112 }, walkTo: P(432, 412), facing: 'up' },
  { id: 'hammock', name: t('sock bed', 'Sockenbett'), rect: { x: 322, y: 204, w: 152, h: 46 }, walkTo: P(399, 412), facing: 'up' },
  { id: 'reeltable', name: t('cotton-reel table', 'Garnrollentisch'), rect: { x: 362, y: 358, w: 40, h: 36 }, walkTo: P(381, 412), facing: 'up' },
  { id: 'steve', name: t('silver mouse', 'Silbermaus'), rect: { x: 524, y: 312, w: 36, h: 82 }, walkTo: P(498, 414), facing: 'right' },
  { id: 'bus', name: t('bus stop', 'Bushaltestelle'), rect: { x: 560, y: 244, w: 72, h: 150 }, walkTo: P(600, 414), facing: 'up' },
  {
    id: 'goalleft',
    name: t('goal', 'Tor'),
    rect: { x: 646, y: 276, w: 48, h: 98 },
    get walkTo() {
      return spot(P(722, 352), P(680, 414));
    },
    get facing(): Facing {
      return gateOpenNow() ? 'left' : 'up';
    },
    get defaultVerb() {
      return on(engine.state, 'c4FinalPlayed') ? undefined : ('use' as const);
    },
  },
  {
    id: 'goal',
    name: t('goal', 'Tor'),
    rect: { x: 1208, y: 276, w: 42, h: 98 },
    get walkTo() {
      return spot(P(1160, 350), P(1226, 414));
    },
    get facing(): Facing {
      return gateOpenNow() ? 'right' : 'up';
    },
    get defaultVerb() {
      return on(engine.state, 'c4FinalPlayed') ? undefined : ('use' as const);
    },
  },
  {
    id: 'scrum',
    name: t('football mice', 'Fußballmäuse'),
    rect: { x: 880, y: 300, w: 140, h: 70 },
    visible: (s) => !on(s, 'c4Whistle'),
    get walkTo() {
      return spot(BY_COACH, P(950, 414));
    },
    get facing(): Facing {
      return gateOpenNow() ? 'right' : 'up';
    },
  },
  {
    id: 'gate',
    name: t('gate', 'Stadiontor'),
    // Closed: the drawer behind the guard. Open: the drawer slid aside, and the
    // gap right of the guard (he stays on top in between, listed after it).
    get rect() {
      return gateOpenNow() ? { x: 798, y: 344, w: 116, h: 52 } : { x: 850, y: 334, w: 62, h: 62 };
    },
    get walkTo() {
      return gateOpenNow() ? ON_PITCH : P(826, 414);
    },
    facing: 'right',
    defaultVerb: 'open',
  },
  { id: 'guard', name: t('guard', 'Wächter'), rect: { x: 852, y: 306, w: 34, h: 94 }, walkTo: P(812, 414), facing: 'right' },
  {
    id: 'keeper',
    name: t('goalkeeper', 'Torwart'),
    rect: { x: 1172, y: 294, w: 36, h: 68 },
    get walkTo() {
      return spot(P(1112, 372), P(1176, 414));
    },
    get facing(): Facing {
      return gateOpenNow() ? 'right' : 'up';
    },
  },
  {
    id: 'coach',
    name: t('coach', 'Trainer'),
    rect: { x: 982, y: 304, w: 38, h: 78 },
    get walkTo() {
      return spot(BY_COACH, P(1000, 414));
    },
    get facing(): Facing {
      return gateOpenNow() ? 'right' : 'up';
    },
  },
  {
    id: 'ball',
    name: t('purple ball', 'lila Ball'),
    rect: { x: A.BALL_AT.x - 16, y: A.BALL_AT.y - 12, w: 32, h: 18 },
    visible: (s) => on(s, 'c4Whistle') && !on(s, 'c4MatchWon'),
    get walkTo() {
      return spot(BY_COACH, P(958, 414));
    },
    get facing(): Facing {
      return gateOpenNow() ? 'right' : 'up';
    },
  },
  {
    id: 'marble4',
    name: t('blue ball', 'blauer Ball'),
    get rect() {
      const p = A.MARBLE_AT[marbleWhere(engine.state) ?? 'feet'];
      return { x: p.x - 13, y: p.y - A.MARBLE4_R - 13, w: 26, h: 26 };
    },
    visible: (s) => marbleWhere(s) !== null,
    get walkTo() {
      const w = marbleWhere(engine.state);
      return spot(w === 'feet' ? BY_COACH : PENALTY, P(1000, 414));
    },
    get facing(): Facing {
      return gateOpenNow() ? 'right' : 'up';
    },
  },
  {
    id: 'atticstairs',
    name: t('Attic Stairs', 'Dachbodentreppe'),
    polygon: [P(1284, 440), P(1440, 440), P(1440, 0), P(1364, 0), P(1364, 236), P(1284, 330)],
    walkTo: P(1380, 420),
    defaultVerb: 'use',
  },
];

const S7 = SEVEN;
const TABLE: C4Table = {
  tunnel: { [S7]: { lookat: L.TUNNEL, use: tunnelExit } },
  lift: { [S7]: { lookat: liftLook, use: liftExit, pull: L.LIFT_PULL, onItem: { use: { xxl: L.NO_PAWS } } } },
  houses: { [S7]: { lookat: L.HOUSES, open: L.HOUSES_OPEN, talkto: housesTalk } },
  hammock: { [S7]: { lookat: L.HAMMOCK, use: L.HAMMOCK_USE } },
  reeltable: { [S7]: { lookat: L.TABLE, pickup: L.TABLE_TAKE } },
  bus: { [S7]: { lookat: busLook, talkto: L.WAITING, use: L.WAITING } },
  steve: { [S7]: { lookat: L.STEVE, talkto: steveTalk, push: stevePush } },
  dontrun: { [S7]: { lookat: dontRunLook } },
  gate: { [S7]: { lookat: L.GATE, open: gateOpen, use: gateOpen } },
  guard: { [S7]: { lookat: L.GUARD, talkto: guardTalk } },
  coach: { [S7]: { lookat: L.COACH, talkto: coachTalk } },
  keeper: { [S7]: { lookat: L.KEEPER, talkto: keeperTalk } },
  goal: { [S7]: { lookat: L.GOAL, use: goalUse } },
  goalleft: { [S7]: { lookat: L.GOAL, use: goalUse } },
  score: { [S7]: { lookat: scoreLook } },
  fans: { [S7]: { lookat: fansLook, talkto: fansTalk } },
  // §4.2 step 9's wrong try.
  scrum: { [S7]: { lookat: L.SCRUM, talkto: wrong4(L.SCRUM_STOP, 9), use: wrong4(L.SCRUM_STOP, 9), push: wrong4(L.SCRUM_STOP, 9) } },
  ball: { [S7]: { lookat: L.BALL, pickup: L.BALL_TAKE } },
  marble4: { [S7]: { lookat: L.MARBLE } },
  cracks: { [S7]: { lookat: cracksLook, talkto: cracksTalk } },
  atticstairs: { [S7]: { use: stairsExit } },
};

// ---- the arrivals and the ambients -------------------------------------------------------------

/** `c4Enter`'s last part: the staging resets, the turn `c4Ball` again, the arrival. */
async function enterTown(ctx: ScriptContext, arr: C4Arrival | null): Promise<void> {
  resetStage(ctx);
  ctx.place('keeper', KEEPER_AT.x, KEEPER_AT.y, 'left');
  ctx.place('coach', COACH_AT.x, COACH_AT.y, 'left');
  ctx.place('guard', GUARD_AT.x, GUARD_AT.y, 'left');
  if (on(ctx.state, 'c4BallWanted') && !on(ctx.state, 'once:c4BallTold')) giveTurn(ctx, 'c4Ball');
  if (!arr || arr.char !== SEVEN || !hasActor(ctx, SEVEN)) return;
  const sp = ctx.actor(SEVEN).sprite;
  if (arr.via === 'hole') {
    // Out of the tunnel from Kit's room.
    ctx.place(SEVEN, 24, 420, 'right');
    sp.setAlpha(0);
    await ctx.roomShown();
    void ctx.tween(sp, { alpha: 1 }, 350);
    await ctx.walkTo(SEVEN, 96, 420);
    return;
  }
  if (arr.via === 'mousecorner') {
    // Down the matchstick ladder from the attic, then down the stairs.
    ctx.place(SEVEN, 1396, 56, 'up');
    sp.setAlpha(0);
    await ctx.roomShown();
    void ctx.animate(SEVEN, 'climb');
    await ctx.tween(sp, { y: 238, alpha: 1 }, 800);
    ctx.face(SEVEN, 'left');
    void ctx.animate(SEVEN, 'walk');
    await ctx.tween(sp, { x: 1300, y: 398 }, 700);
    await ctx.animate(SEVEN, null);
    await ctx.walkTo(SEVEN, 1340, 420);
    ctx.face(SEVEN, 'left');
  }
}

c4Hooks.enter.mousetown = enterTown;
c4Hooks.exit.mousetown = () => {
  stage.camFrom = null;
  stage.steveArmed = false;
};

/** S20's starter: the rest of the turn `c4Ball`. */
const ballStarter: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s) || ctx.busy || !turnOpen(ctx, 'c4Ball')) return;
    if (!on(s, 'c4BallWanted') || on(s, 'once:c4BallTold')) return;
    if (turnTaken(ctx, 'c4Ball')) await ctx.cutscene(() => s20(ctx));
  },
};

/** Before the referee: the coach blows his broken whistle ("pfff"), the scrum rolls about. */
const scrumLife: AmbientDef = {
  every: [5500, 8500],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s) || on(s, 'c4Whistle') || !idle(ctx)) return;
    const sc = ctx.layerObj('scrum');
    void ctx.tween(sc, { x: HOME.scrum.x + Math.round((Math.random() - 0.5) * 80) }, 2200, NOSKIP);
    if (xInView(ctx, COACH_AT.x) && hasActor(ctx, 'coach')) await ctx.animate('coach', 'whistle', 1500);
  },
};

/** Two mice run past the DON'T RUN! sign, every 12 s or so. */
const runnersAmb: AmbientDef = {
  every: [10500, 14000],
  run: async (ctx) => {
    if (!c4(ctx.state) || !idle(ctx) || !xInView(ctx, 300, -200)) return;
    const r = ctx.layerObj('runners');
    r.setPosition(-130, HOME.runners.y).setAlpha(1);
    await ctx.tween(r, { x: 700 }, 3200, NOSKIP);
    r.setAlpha(0).setPosition(HOME.runners.x, HOME.runners.y);
  },
};

/** After the referee: the fans chant "SEV-EN!" now and then. */
const chant: AmbientDef = {
  every: [15000, 22000],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s) || !on(s, 'c4Whistle') || !idle(ctx) || !xInView(ctx, FANS_LINE.x, 120) || !hasActor(ctx, 'micevoice')) return;
    const f = voiceFeet(FANS_LINE);
    ctx.place('micevoice', f.x, f.y);
    await ctx.say('micevoice', L.SEVEN_CHANT);
    if (!ctx.busy) ctx.place('micevoice', AWAY.x, AWAY.y);
  },
};

/** Steve winks once, the first time Seven turns away after Talk. */
const steveWinks: AmbientDef = {
  every: [250, 250],
  run: async (ctx) => {
    if (!stage.steveArmed || !hasActor(ctx, SEVEN)) return;
    if (on(ctx.state, 'once:c4Wink')) {
      stage.steveArmed = false;
      return;
    }
    const a = ctx.actor(SEVEN);
    if (a.facing === 'right' && Math.abs(a.x - A.STEVE.x) < 70) return;
    stage.steveArmed = false;
    if (!(await ctx.once('c4Wink'))) return;
    const w = ctx.layerObj('stevewink');
    w.setAlpha(1);
    await ctx.wait(380);
    w.setAlpha(0);
  },
};

// ---- the room ----------------------------------------------------------------------------------

/** The cuckoo clock's voice (heard through the floorboards in S23). */
const OWN_ACTORS: RoomActorPlacement[] = [{ id: 'cuckoo', x: AWAY.x, y: AWAY.y }];

const room: RoomDef = {
  id: 'mousetown',
  name: t('Mouse Town', 'Mäusestadt'),
  size: { w: W, h: H },
  layers: LAYERS,
  walkArea,
  actors: withC4Actors(OWN_ACTORS, 'mousetown'),
  assets: ASSETS,
  entries: {
    tunnel: { x: 60, y: 420, facing: 'right' },
    attic: { x: 1380, y: 420, facing: 'left' },
  },
  hotspots: [...c4PartyHotspots(), ...withC4('mousetown', HOTSPOTS, TABLE)],
  music: 'c4-mousemarch',
  ambients: [...C4_AMBIENTS, ballStarter, scrumLife, runnersAmb, chant, steveWinks],
  onExit: async (ctx) => {
    if (c4(ctx.state)) return c4Exit(ctx, 'mousetown');
    dropTurn();
  },
  onEnter: async (ctx) => {
    dropTurn();
    if (c4(ctx.state)) return c4Enter(ctx, 'mousetown');
  },
};

export const MOUSETOWN: RoomModule = { room, dialogs: { c4Gate, c4Guard, c4Coach, c4Penalty, c4Prize } };
