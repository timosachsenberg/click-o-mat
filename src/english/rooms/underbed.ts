import type { GameState } from '../../engine/GameState';
import type { ScriptContext } from '../../engine/ScriptContext';
import { engine } from '../../engine/Engine';
import { Layer, type AmbientDef, type DialogDef, type Facing, type HotspotDef, type LayerDef, type Rect, type RegionDef, type RoomDef, type Vec2 } from '../../engine/types';
import { dropTurn, giveTurn, turnTaken } from '../c2';
import {
  C4_AMBIENTS,
  C4_LINES,
  KIT,
  PEANUT,
  SEVEN,
  TUTOR,
  type C4Arrival,
  type C4Table,
  c4,
  c4Enter,
  c4Exit,
  c4Hooks,
  c4Items,
  c4PartyHotspots,
  c4Row,
  helperFor,
  c4Stage,
  c4Toast,
  easy4,
  wrongEasy4,
  entryOf,
  grandpaRides,
  grandpaSay,
  hasActor,
  holds,
  kitSay,
  memberHere,
  moveMate,
  peanutSay4,
  phoneToKit,
  poseExists,
  say4,
  setArrival,
  sevenSay4,
  voiceAt,
  withC4,
  withC4Actors,
  withC4Casts,
} from '../c4';
import { t } from '../lang';
import type { RoomModule } from '../module';
import { SHADOW4_BOX, arrow4, arrow4Box, sevenShadow4 } from '../art/bedroom';
import {
  BOB_BOX,
  HUM_BOX,
  KITEYE_BOX,
  KITHAND_BOX,
  LEGO_AT,
  LEGO_AWAY,
  LEGO_BOX,
  LID_BOX,
  MARBLEGO_BOX,
  MARBLE_BOX,
  OLDPEANUT_BOX,
  PHONE4_BOX,
  PHONEUP_BOX,
  PUPIL_BOX,
  UB,
  UBDUST_BOX,
  bob,
  darkShade,
  grainArt,
  holeDust,
  hum,
  kitEye,
  kitHand,
  kitLid,
  kitPupil,
  lampLight,
  lego,
  marble,
  marbleGo,
  oldPeanut,
  phone4,
  phoneUp4,
  underBack,
} from '../art/underbed';

/**
 * Under the Bed (chapter4-spec.md §2.3, §6.5, §6.7, §6.9; 4.10 pm): the
 * world under Kit's bed from Peanut's eye height. Only Peanut and Seven come
 * here (Kit is too big: her giant eye peeks in from the bedroom floor while
 * she is there). Peanut finds his way in the dark (S5), Kit's lamp makes
 * the light (the two palettes: `c4Lamp`), the teddy dialog D2 finds tiny
 * Grandpa behind the blue teddy (S7), Kit's phone rings in Peanut's trunk
 * (S9) and goes back to her hand under the eye (S9b). The mouse hole is a
 * one-way door into Mouse Town for Seven, and Peanut's referee toot and the
 * marble work here as at the bedroom's hole (S17, S18, S21).
 *
 * Every hotspot goes through `withC4` (R1) with Peanut's and Seven's
 * columns; the arrivals are staged in `c4Hooks.enter.underbed` from the
 * arrival (never from positions).
 */

const P = (x: number, y: number): Vec2 => ({ x, y });
const R = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const W = UB.w;
const H = UB.h;
const OFF = -300;
const NOSKIP = { skippable: false };

const on4 = (s: GameState, k: string): boolean => !!s.getFlag(k);
/** The lamp is on (spec §2.3: two palettes, dark before `c4Lamp`). */
const lit = (s: GameState): boolean => on4(s, 'c4Lamp');
/** Grandpa sits behind the teddy (lost, not found). */
const lost = (s: GameState): boolean => on4(s, 'c4GrandpaLost') && !on4(s, 'c4GrandpaFound');
/** Grandpa has just called a taxi "to Kit": found, and Kit hasn't got his plan yet (S8 to come). */
const taxiWaits = (s: GameState): boolean => on4(s, 'c4GrandpaFound') && !on4(s, 'c4PlanKnown');
/** Kit lies on the bedroom floor and peeks in. */
const eyeShown = (s: GameState): boolean => c4(s) && s.chars[KIT]?.room === 'bedroom';
/** The marble lies on the floor (spec §2.3). */
const marbleHere = (s: GameState): boolean => !on4(s, 'c4MarbleIn') && !s.party.some((id) => holds(s, 'marble', id));

function at(id: string, name: string, r: Rect, walkTo: Vec2, facing: Facing, rest: Partial<HotspotDef> = {}): HotspotDef {
  return { id, name, rect: r, walkTo, facing, ...rest };
}

/** A hotspot name that gives nothing away in the dark. */
function darkName(h: HotspotDef, dark: string): HotspotDef {
  const light = h.name;
  Object.defineProperty(h, 'name', { enumerable: true, configurable: true, get: () => (engine.state && !lit(engine.state) ? dark : light) });
  return h;
}

/** A plain click's verb that follows the state (a spread would freeze a getter). */
function liveVerb(h: HotspotDef, verb: (s: GameState) => HotspotDef['defaultVerb']): HotspotDef {
  Object.defineProperty(h, 'defaultVerb', { enumerable: true, configurable: true, get: () => (engine.state ? verb(engine.state) : undefined) });
  return h;
}

/** A layer's live object, or null where the room has none (staging only). */
function layer(ctx: ScriptContext, id: string): ReturnType<ScriptContext['layerObj']> | null {
  try {
    return ctx.layerObj(id) ?? null;
  } catch {
    return null;
  }
}

// ---- spots --------------------------------------------------------------------------------

/** Where Peanut peeks behind the teddy (S7): his trunk leaves Grandpa and the present on his knees in sight. */
const PEEK = P(716, 344);
/** Where a member stands at the mouse hole, its mat and its sign (beside it: his
 *  picture leaves the hole's middle free for the next one), and its mouth on the floor. */
const BY_HOLE = P(745, 330);
const HOLE_MOUTH = P(865, 304);
/** The micevoice's feet: its line sits right above the mouse hole. */
const MICE_AT = P(865, 320);
/** Seven walks through the lamp's cone (S33). */
const CONE = P(330, 400);
/** The marble rolls into the hole up to here (S21). */
const HOLE_IN = P(865, 286);
/** Where the giant shadow stands on the back wall (S33). */
const SHADOW_X = 350;
const SHADOW_Y = 40;

// ---- lines --------------------------------------------------------------------------------

const L = {
  // the exits
  HOLE_REFUSAL: t('Toot?! (In THERE? With MICE? No, no, no!)', 'Töröö?! (Da REIN? Zu den MÄUSEN? Nein, nein, nein!)'),
  P_OUT: t("Toot. (Out there: Kit's room. Light!)", 'Töröö. (Da draußen: Kits Zimmer. Licht!)'),
  S_OUT: t("Squeak. (Out there: Kit's room.)", 'Piep. (Da draußen: Kits Zimmer.)'),
  // Kit's eye
  P_EYE: t("Toot! (Kit's EYE! It's HUGE!)", 'Töröö! (Kits AUGE! Es ist RIESIG!)'),
  P_EYE_PUSH: t("Toot? (Poke Kit's eye? No! Not nice.)", 'Töröö? (Kit ins Auge piksen? Nein! Nicht nett.)'),
  S_EYE: t("Squeak! (A giant eye! … Oh. It's Kit.)", 'Piep! (Ein Riesenauge! … Ach. Das ist Kit.)'),
  // the slats
  P_SLATS: t('Toot? (Up there: the bed. And a SOCK!)', 'Töröö? (Da oben: das Bett. Und eine SOCKE!)'),
  S_SLATS: t('Squeak. (A sock on the ceiling? Humans!)', 'Piep. (Eine Socke an der Decke? Menschen!)'),
  // the phone, S9
  P_PHONE_DARK: t('Toot? (Something flat. Hmm.)', 'Töröö? (Etwas Flaches. Hm.)'),
  P_PHONE: t("Toot! (Kit's phone!)", 'Töröö! (Kits Handy!)'),
  S_PHONE: t("Squeak. (Kit's phone. Too heavy for me.)", 'Piep. (Kits Handy. Zu schwer für mich.)'),
  S_HEAVY: t('Squeak! (Hnnng! TOO heavy for a mouse!)', 'Piep! (Hmmpf! ZU schwer für eine Maus!)'),
  RINGING: t("Toot? (It's ringing!)", 'Töröö? (Es klingelt!)'),
  MUM_HELLO: t("Kit? Hello? It's Mum!", 'Kit? Hallo? Hier ist Mama!'),
  MUM_ELEPHANT: t('Kit? You sound like an ELEPHANT!', 'Kit? Du klingst wie ein ELEFANT!'),
  I_AM: t('Toot! (I AM an elephant!)', 'Töröö! (Ich BIN ein Elefant!)'),
  MUM_TEA: t('Drink some tea, love. Bye!', 'Trink einen Tee, Schatz. Tschüss!'),
  // the teddy, D2, S7
  P_BOB_DARK: t('Toot? (Soft. Grey. Big… A BEAR?!)', 'Töröö? (Weich. Grau. Groß … Ein BÄR?!)'),
  P_BOB: t('Toot! (A BLUE teddy! Blue AND soft!)', 'Töröö! (Ein BLAUER Teddy! Blau UND weich!)'),
  P_BOB_FOUND: t('Toot. (Good teddy. Thank you, teddy.)', 'Töröö. (Guter Teddy. Danke, Teddy.)'),
  P_BOB_GREY: t('Toot? (Blue? Soft? Everything is GREY!)', 'Töröö? (Blau? Weich? Alles ist GRAU!)'),
  P_BOB_TALK: t("Toot? (Hello, teddy?) … (He's shy.)", 'Töröö? (Hallo, Teddy?) … (Er ist schüchtern.)'),
  S_BOB: t('Squeak! (A big blue mouse! … No. A teddy.)', 'Piep! (Eine große blaue Maus! … Nein. Ein Teddy.)'),
  SEE_LIGHT: t('Peanut! I can see your light!', 'Peanut! Ich sehe dein Licht!'),
  D2_ON: t('Toot! (ON the teddy!)', 'Töröö! (AUF den Teddy!)'),
  D2_UNDER: t('Toot! (UNDER the teddy!)', 'Töröö! (UNTER den Teddy!)'),
  D2_FRONT: t('Toot! (IN FRONT OF the teddy!)', 'Töröö! (VOR den Teddy!)'),
  D2_BEHIND: t('Toot! (BEHIND the teddy!)', 'Töröö! (HINTER den Teddy!)'),
  D2_LATER: t('Toot. (Later.)', 'Töröö. (Später.)'),
  WHEEE_OUCH: t('Toot! (Wheee! … Ouch.)', 'Töröö! (Juhuuu! … Autsch.)'),
  NOT_ON: t('Not ON him! BEHIND him!', 'Nicht AUF ihn! HINTER ihn!'),
  SQUEAKS: t('Toot?! (It SQUEAKS! A MOUSE?!)', 'Töröö?! (Er PIEPT! Eine MAUS?!)'),
  NOT_UNDER: t('Not UNDER him! BEHIND him!', 'Nicht UNTER ihn! HINTER ihn!'),
  HELLO_ALL: t('Toot. (Hello, everybody!)', 'Töröö. (Hallo, alle zusammen!)'),
  OTHER_SIDE: t("You're IN FRONT OF him. I'm on the OTHER side!", 'Du bist VOR ihm. Ich bin auf der ANDEREN Seite!'),
  GOOD_BOY: t('Peanut! Good boy!', 'Peanut! Braver Junge!'),
  PRESENT_SAFE: t('And look: my present is safe!', 'Und schau: Mein Geschenk ist heil!'),
  FOR_ME: t('Toot? (For me?)', 'Töröö? (Für mich?)'),
  TAXI: t('Later! Now: TAXI! To Kit, please!', 'Später! Jetzt: TAXI! Zu Kit, bitte!'),
  ONE_PEANUT: t("Toot. (That's ONE peanut, please.)", 'Töröö. (Das macht EINE Erdnuss, bitte.)'),
  // S5
  DARK: t('Toot?! (DARK!)', 'Töröö?! (DUNKEL!)'),
  BLUE_SOFT: t("Peanut? I'm BEHIND something BLUE and SOFT!", 'Peanut? Ich bin HINTER etwas BLAUEM und WEICHEM!'),
  ALL_GREY: t('Toot? (Blue? Everything is GREY!)', 'Töröö? (Blau? Alles ist GRAU!)'),
  NEED_LIGHT: t('Then we need LIGHT. Kit has got a lamp!', 'Dann brauchen wir LICHT. Kit hat eine Lampe!'),
  UNDER_GRANDPA: t('Toot! (Under the bed! Grandpa?)', 'Töröö! (Unter dem Bett! Opa?)'),
  // the slipper, the sock, the marble, the pen
  P_SLIPPER: t('Toot. (A RED slipper. Soft. But red.)', 'Töröö. (Ein ROTER Hausschuh. Weich. Aber rot.)'),
  RED_TOMATO: t("That's RED, Peanut! Red like a tomato!", 'Das ist ROT, Peanut! Rot wie eine Tomate!'),
  S_SLIPPER: t('Squeak! (A red sock bed!)', 'Piep! (Ein rotes Sockenbett!)'),
  P_SOCK: t('Toot. (A green sock. … PE sock! PHEW!)', 'Töröö. (Eine grüne Socke. … Sportsocke! PUH!)'),
  GREEN_PHEW: t('Green! And… phew!', 'Grün! Und … puh!'),
  NO_THANKS: t('Toot! (No, thank you!)', 'Töröö! (Nein, danke!)'),
  S_SOCK: t('Squeak?! (Cheese? … No. A PE sock.)', 'Piep?! (Käse? … Nein. Eine Sportsocke.)'),
  P_MARBLE_DARK: t('Toot? (Something round. Grey.)', 'Töröö? (Etwas Rundes. Grau.)'),
  P_MARBLE: t('Toot! (Blue. Round. Hard. Shiny!)', 'Töröö! (Blau. Rund. Hart. Glänzend!)'),
  OUCH_HARD: t('Toot! (Ouch! Hard!)', 'Töröö! (Au! Hart!)'),
  SOFT_Q: t('Blue, yes. But is it SOFT, Peanut?', 'Blau, ja. Aber ist es WEICH, Peanut?'),
  ROLLS_AWAY: t('Toot? (Round… it rolls away!)', 'Töröö? (Rund … sie rollt weg!)'),
  IN_TRUNK: t('Toot! (In my trunk!)', 'Töröö! (In meinen Rüssel!)'),
  S_MARBLE: t('Squeak. (A blue ball. Too heavy for me.)', 'Piep. (Ein blauer Ball. Zu schwer für mich.)'),
  P_PEN: t('Toot. (A blue pen. Blue. Not soft.)', 'Töröö. (Ein blauer Stift. Blau. Nicht weich.)'),
  PEN_NO: t('Blue, yes! But soft? No!', 'Blau, ja! Aber weich? Nein!'),
  // the Lego brick, the dust, the gold paper, the peanut, the homework, the mat, the hole and its sign
  P_LEGO_DARK: t('Toot. (Grey. Square. BAD.)', 'Töröö. (Grau. Eckig. BÖSE.)'),
  P_LEGO: t('Toot. (Yellow. Square. BAD.)', 'Töröö. (Gelb. Eckig. BÖSE.)'),
  LEGO_OUCH: t('TOOOOOOOOT! (OUCH! My FOOT!)', 'TÖRÖÖÖÖÖÖÖ! (AUA! Mein FUSS!)'),
  LEGO_GO: t('Toot! (Go away, brick!)', 'Töröö! (Weg mit dir, Stein!)'),
  S_LEGO: t('Squeak. (A yellow house. No door.)', 'Piep. (Ein gelbes Haus. Ohne Tür.)'),
  P_DUST: t('Toot? (Grey and soft. Grandpa? … No. Dust.)', 'Töröö? (Grau und weich. Opa? … Nein. Staub.)'),
  SNEEZE: t('A-a-a-TOOT! (Dust!)', 'Ha-ha-ha-TÖRÖÖ! (Staub!)'),
  BLESS: t('Bless you!', 'Gesundheit!'),
  S_DUST: t('Squeak! (Dust! Good for a bed!)', 'Piep! (Staub! Gut für ein Bett!)'),
  P_WRAPPER: t('Toot. (Chocolate? … Only paper. Sad.)', 'Töröö. (Schokolade? … Nur Papier. Traurig.)'),
  P_WRAPPER_TAKE: t('Toot. (No chocolate. No, thank you.)', 'Töröö. (Keine Schokolade. Nein, danke.)'),
  S_WRAPPER: t('Squeak! (Gold paper! Mice love chocolate!)', 'Piep! (Goldpapier! Mäuse lieben Schokolade!)'),
  P_OLDPEANUT: t('Toot!! (A PEANUT!)', 'Töröö!! (Eine ERDNUSS!)'),
  YUM: t("Toot! (Mr Bellows' peanut! Yum!)", "Töröö! (Herrn Bellows' Erdnuss! Lecker!)"),
  TAXI_MONEY: t('There! Your taxi money!', 'Da! Dein Taxigeld!'),
  S_OLDPEANUT: t('Squeak. (A peanut. For Peanut.)', 'Piep. (Eine Erdnuss. Für Peanut.)'),
  CANT_READ: t("Toot? (Letters. I can't read. Can YOU?)", 'Töröö? (Buchstaben. Ich kann nicht lesen. Kannst DU?)'),
  HOMEWORK_TOAST: t('"Kit Plum, 5b. My favourite animal: ELEPHANTS!"', '„Kit Plum, 5b. Mein Lieblingstier: ELEFANTEN!“'),
  THATS_ME: t("Toot! (That's ME!)", 'Töröö! (Das bin ICH!)'),
  S_HOMEWORK: t('Squeak. (Paper. Yum!)', 'Piep. (Papier. Lecker!)'),
  S_NO_HOMEWORK: t("Squeak! (No. Wanda says: don't eat homework!)", 'Piep! (Nein. Wanda sagt: Hausaufgaben frisst man nicht!)'),
  P_MAT: t('Toot. (A mat. For tiny feet.)', 'Töröö. (Eine Matte. Für winzige Füße.)'),
  MAT_MARBLE: t('Toot. (Welcome, marble. … Nothing happens.)', 'Töröö. (Willkommen, Murmel. … Nichts passiert.)'),
  S_MAT: t('Squeak. (WELCOME! … Mice only.)', 'Piep. (WILLKOMMEN! … Nur für Mäuse.)'),
  P_HOLE: t('Toot?! (A mouse hole! MICE live there!)', 'Töröö?! (Ein Mauseloch! Da wohnen MÄUSE!)'),
  S_HOLE: t('Squeak! (Mouse Town! This way!)', 'Piep! (Mäusestadt! Hier lang!)'),
  SIGN_TOAST: t('"MOUSE TOWN → MICE ONLY!" (No cats. No elephants.)', '„MÄUSESTADT → NUR FÜR MÄUSE!“ (Keine Katzen. Keine Elefanten.)'),
  RUDE: t('Toot! (No elephants?! RUDE!)', 'Töröö! (Keine Elefanten?! FRECH!)'),
  S_SIGN: t("Squeak. (I can't read. But I know: Mouse Town!)", 'Piep. (Ich kann nicht lesen. Aber ich weiß: Mäusestadt!)'),
  // S17, S18, S21 (the same lines as at the bedroom's mouse hole)
  P_HOLE_NOTHING: t('Toot? (Hello, mice?) … (Nothing.)', 'Töröö? (Hallo, Mäuse?) … (Nichts.)'),
  P_HOLE_SHHH: t("Toot. (Shhh. They're playing.)", 'Töröö. (Pssst. Die spielen.)'),
  P_WHY_MARBLE: t('Toot? (Roll it IN? Why? … No.)', 'Töröö? (Sie REINrollen? Warum? … Nein.)'),
  HELLO_MICE_P: t('Toot? (Hello, mice?)', 'Töröö? (Hallo, Mäuse?)'),
  GOAL_NO_YES: t('GOAL! … No! … YES! … NO!', 'TOR! … Nein! … DOCH! … NEIN!'),
  FOOTBALL_WALL: t('Toot? (Football? In the wall?)', 'Töröö? (Fußball? In der Wand?)'),
  NOT_GOING_IN: t("Toot. (Mice in there. I'm not going IN.)", 'Töröö. (Da drin sind Mäuse. Ich geh nicht REIN.)'),
  TOOT_IN: t('Toot! (But I can toot IN!)', 'Töröö! (Aber ich kann REINtröten!)'),
  REFEREE: t('The REFEREE!', 'Der SCHIEDSRICHTER!'),
  SORRY_REF: t('Sorry, referee!', 'Entschuldigung, Schiedsrichter!'),
  IM_REF: t("Toot! (I'm a referee! Seven, GO!)", 'Töröö! (Ich bin Schiedsrichter! Sieben, LOS!)'),
  QUICK: t('Toot! (Quick! Before a mouse comes!)', 'Töröö! (Schnell! Bevor eine Maus kommt!)'),
  BLUE_BALL: t('A BLUE BALL!', 'EIN BLAUER BALL!'),
  // S33
  GIANT: t('Squeak! (A GIANT MOUSE! … I am NOT afraid!)', 'Piep! (Eine RIESENMAUS! … Ich hab KEINE Angst!)'),
  BIT_AFRAID: t('Squeak! (… I am a BIT afraid.)', 'Piep! (… Ich hab ein BISSCHEN Angst.)'),
  THATS_ME_S: t("Squeak! (… Oh. That's me.)", 'Piep! (… Ach. Das bin ich.)'),
  NEVER_AFRAID: t('Toot. (… Afraid? ME? Never.)', 'Töröö. (… Angst? ICH? Nie.)'),
};

// ---- module state (staging only) ---------------------------------------------------------

/** T2: the rest of `c4Light` has asked for Kit (the arrow under her picture). */
let t2Due = false;
/** D2's last choice, acted on after the dialog. */
let d2Pick: 'behind' | null = null;

/** Where `id` stands at the front edge (coming in, or back from the hole): the
 *  `front` entry (the parking spot), or beside the member who is there already. */
function frontSpot(ctx: ScriptContext, id: string): Vec2 {
  const e = room.entries.front;
  const mate = ctx.state.party.find((m) => m !== id && memberHere(ctx.state, m) && hasActor(ctx, m) && Math.abs(ctx.actor(m).x - e.x) < 100);
  if (!mate) return P(e.x, e.y);
  const x = ctx.actor(mate).x;
  return P(x + (x > e.x ? -120 : 120), e.y);
}

// ---- the exits (spec §2.3) ----------------------------------------------------------------

/** Out to the bedroom (its `underbed` entry). */
async function goOut(ctx: ScriptContext): Promise<void> {
  const id = ctx.state.activeChar;
  const sp = ctx.actor(id).sprite;
  ctx.face(id, 'down');
  await ctx.tween(sp, { y: sp.y + 24, alpha: 0, ease: 'Sine.easeIn' }, 450);
  setArrival(id, 'gap');
  await ctx.goToRoom('bedroom', entryOf('bedroom', 'underbed'));
}

/** The mouse hole: Seven goes in (one way, to Mouse Town's `tunnel`). */
async function intoHole(ctx: ScriptContext): Promise<void> {
  await ctx.walkTo(SEVEN, HOLE_MOUTH.x, HOLE_MOUTH.y);
  const sp = ctx.actor(SEVEN).sprite;
  ctx.face(SEVEN, 'up');
  await ctx.tween(sp, { y: sp.y - 10, alpha: 0, ease: 'Sine.easeIn' }, 400);
  setArrival(SEVEN, 'hole');
  await ctx.goToRoom('mousetown', entryOf('mousetown', 'tunnel'));
}

// ---- S5: under the bed, in the dark --------------------------------------------------------

async function darkArrival(ctx: ScriptContext): Promise<void> {
  await ctx.wait(600);
  if (lit(ctx.state)) {
    await peanutSay4(ctx, L.UNDER_GRANDPA);
    await grandpaSay(ctx, L.BLUE_SOFT);
    return;
  }
  await peanutSay4(ctx, L.DARK, 'panic');
  await grandpaSay(ctx, L.BLUE_SOFT);
  await peanutSay4(ctx, L.ALL_GREY);
  await grandpaSay(ctx, L.NEED_LIGHT);
}

// ---- D2 and S7: the teddy ------------------------------------------------------------------

/** Peanut back where he stood (a scripted hop of the active member). */
function placeBack(ctx: ScriptContext, at: Vec2, facing: Facing): void {
  ctx.actor(PEANUT).sprite.setAlpha(1);
  ctx.place(PEANUT, at.x, at.y, facing);
}

const c4Teddy: DialogDef = {
  id: 'c4Teddy',
  start: 'main',
  nodes: {
    main: {
      choices: [
        {
          text: L.D2_ON,
          script: async (ctx) => {
            // Up his tummy and down the other side, on his bottom.
            const a = ctx.actor(PEANUT);
            const from = P(a.x, a.y);
            const sp = a.sprite;
            if (poseExists(ctx, PEANUT, 'slide')) await ctx.animate(PEANUT, 'slide');
            await ctx.tween(sp, { x: 596, y: 318, ease: 'Sine.easeOut' }, 600);
            await ctx.tween(sp, { x: 650, y: 348, ease: 'Quad.easeIn' }, 500);
            await ctx.tween(sp, { x: from.x, y: from.y, ease: 'Sine.easeInOut' }, 400);
            await ctx.animate(PEANUT, null);
            placeBack(ctx, from, 'up');
            await peanutSay4(ctx, L.WHEEE_OUCH);
            await grandpaSay(ctx, L.NOT_ON);
          },
        },
        {
          text: L.D2_UNDER,
          script: async (ctx) => {
            // His trunk under the teddy: it squeaks (a squeaky toy).
            const a = ctx.actor(PEANUT);
            const from = P(a.x, a.y);
            const sp = a.sprite;
            await ctx.tween(sp, { y: from.y - 8, ease: 'Sine.easeOut' }, 400);
            ctx.sfx('pickup');
            await ctx.wait(220);
            ctx.sfx('pickup');
            await ctx.tween(sp, { y: from.y, ease: 'Sine.easeIn' }, 300);
            placeBack(ctx, from, 'up');
            const hop = (async () => {
              await ctx.tween(sp, { y: from.y + 10, ease: 'Quad.easeOut' }, 250);
              await ctx.tween(sp, { y: from.y, ease: 'Quad.easeIn' }, 250);
              placeBack(ctx, from, 'up');
            })();
            await peanutSay4(ctx, L.SQUEAKS, 'panic');
            await hop;
            await grandpaSay(ctx, L.NOT_UNDER);
          },
        },
        {
          text: L.D2_BEHIND,
          end: true,
          script: async () => {
            d2Pick = 'behind';
          },
        },
        {
          text: L.D2_FRONT,
          script: async (ctx) => {
            // A bow to the dust balls, as if they were an audience.
            const sp = ctx.actor(PEANUT).sprite;
            ctx.face(PEANUT, 'down');
            const sy = sp.scaleY;
            await ctx.tween(sp, { scaleY: sy * 0.85, ease: 'Sine.easeOut' }, 400);
            await ctx.tween(sp, { scaleY: sy, ease: 'Sine.easeIn' }, 400);
            sp.setScale(sp.scaleX, sy);
            await peanutSay4(ctx, L.HELLO_ALL);
            ctx.face(PEANUT, 'up');
            await grandpaSay(ctx, L.OTHER_SIDE);
          },
        },
        { text: L.D2_LATER, end: true },
      ],
    },
  },
};

/** The teddy: dark — nothing to see; light — D2; found — nothing more. */
async function teddy(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (on4(s, 'c4GrandpaFound') || !on4(s, 'c4GrandpaLost')) return peanutSay4(ctx, L.P_BOB_FOUND);
  if (!lit(s)) return peanutSay4(ctx, L.P_BOB_GREY);
  d2Pick = null;
  await grandpaSay(ctx, L.SEE_LIGHT);
  await ctx.dialog('c4Teddy');
  if (d2Pick === 'behind') {
    d2Pick = null;
    await grandpaFound(ctx);
  }
}

/** S7 — Grandpa found (step 4). */
async function grandpaFound(ctx: ScriptContext): Promise<void> {
  await ctx.cutscene(async () => {
    // Peanut peeks behind the teddy; Grandpa looks up from his book.
    await ctx.walkTo(PEANUT, PEEK.x, PEEK.y);
    ctx.face(PEANUT, 'left');
    if (poseExists(ctx, PEANUT, 'sniff')) void ctx.animate(PEANUT, 'sniff', 900);
    if (poseExists(ctx, 'tinygrandpa', 'look')) await ctx.animate('tinygrandpa', 'look');
    await ctx.wait(900);
    await say4(ctx, 'tinygrandpa', L.GOOD_BOY);
    await say4(ctx, 'tinygrandpa', L.PRESENT_SAFE);
    // He climbs onto Peanut's back. The flag here, not at the start: Peanut's
    // set reads it, and would show Grandpa riding while he still sits behind
    // the teddy. (Esc runs the scene to its end, so it is set all the same.)
    ctx.setFlag('c4GrandpaFound');
    const g = hasActor(ctx, 'tinygrandpa') ? ctx.actor('tinygrandpa') : null;
    if (g && g.x > -100) {
      await ctx.animate('tinygrandpa', null);
      const p = ctx.actor(PEANUT);
      const sp = g.sprite;
      const top = p.y - p.sprite.displayHeight * 0.55;
      await ctx.tween(sp, { x: (sp.x + p.x) / 2, y: top - 30, ease: 'Quad.easeOut' }, 500);
      await ctx.tween(sp, { x: p.x + 6, y: top, alpha: 0, ease: 'Quad.easeIn' }, 500);
      ctx.place('tinygrandpa', OFF, 400);
      sp.setAlpha(1);
    }
    await ctx.repaint();
    engine.events.emit('party');
    ctx.face(PEANUT, 'down');
    await peanutSay4(ctx, L.FOR_ME);
    await grandpaSay(ctx, L.TAXI);
    await peanutSay4(ctx, L.ONE_PEANUT);
  });
}

// ---- S9, S9b: the phone --------------------------------------------------------------------

/** S9 — Mum calls (Peanut: Pick up `phone4`). */
async function mumCalls(ctx: ScriptContext): Promise<void> {
  // The phone to Peanut first (c4Items gives an unheld phone to Kit once it is found).
  if (!holds(ctx.state, 'phone', PEANUT)) ctx.addItem('phone', { silent: true, char: PEANUT });
  ctx.setFlag('c4PhoneFound');
  engine.events.emit('party');
  await ctx.cutscene(async () => {
    // He lifts it with his trunk; it rings and lights up, and he holds it
    // for the whole call (his trunk stays down: no `toot` pose here).
    const up = layer(ctx, 'phoneup');
    const ring = layer(ctx, 'phonering');
    ctx.face(PEANUT, 'left');
    if (poseExists(ctx, PEANUT, 'sniff')) await ctx.animate(PEANUT, 'sniff', 500);
    await ctx.repaint();
    try {
      const tip = trunkTip(ctx);
      up?.setPosition(tip.x, tip.y + 24).setAlpha(1);
      ring?.setPosition(tip.x, tip.y).setAlpha(0);
      if (up) await ctx.tween(up, { y: tip.y, ease: 'Sine.easeOut' }, 200);
      for (let k = 0; k < 2; k++) {
        ring?.setAlpha(1);
        ctx.sfx('zap');
        await ctx.wait(260);
        ring?.setAlpha(0);
        await ctx.wait(220);
      }
      ring?.setAlpha(1);
      await peanutSay4(ctx, L.RINGING);
      const mum = () => {
        const p = ctx.actor(PEANUT);
        return P(Math.min(W - 80, p.x + 110), p.y + 2);
      };
      await voiceAt(ctx, 'mumvoice', mum(), L.MUM_HELLO);
      await peanutSay4(ctx, C4_LINES.TOOT);
      await voiceAt(ctx, 'mumvoice', mum(), L.MUM_ELEPHANT);
      await peanutSay4(ctx, L.I_AM);
      await voiceAt(ctx, 'mumvoice', mum(), L.MUM_TEA);
      ring?.setAlpha(0);
      if (up) await ctx.tween(up, { alpha: 0, y: tip.y + 12, ease: 'Sine.easeIn' }, 250);
    } finally {
      up?.setAlpha(0);
      ring?.setAlpha(0);
    }
    await ctx.once('c4GiveTip', async () => c4Toast(ctx, TUTOR.T3));
  });
}

/** Where the phone layers go while Peanut holds the phone: their middle at the tip of his trunk. */
function trunkTip(ctx: ScriptContext): Vec2 {
  const p = ctx.actor(PEANUT);
  return P(p.x + (p.facing === 'right' ? 56 : -56) - PHONEUP_BOX.w / 2, p.y - 38 - PHONEUP_BOX.h / 2);
}

/** S9b under the bed: Kit's hand reaches up below her nose and takes the phone out of his trunk. */
async function handStage(ctx: ScriptContext): Promise<void> {
  const open = layer(ctx, 'kithand');
  const full = layer(ctx, 'kithandphone');
  const up = layer(ctx, 'phoneup');
  if (!open || !full) return;
  const below = KITHAND_BOX.y + KITHAND_BOX.h;
  try {
    const tip = trunkTip(ctx);
    up?.setPosition(tip.x, tip.y).setAlpha(1);
    open.setY(below).setAlpha(1);
    await ctx.tween(open, { y: KITHAND_BOX.y, ease: 'Sine.easeOut' }, 450);
    ctx.sfx('pickup');
    up?.setAlpha(0);
    open.setAlpha(0);
    full.setY(KITHAND_BOX.y).setAlpha(1);
    await ctx.wait(250);
    await ctx.tween(full, { y: below, ease: 'Sine.easeIn' }, 450);
  } finally {
    up?.setAlpha(0);
    for (const o of [open, full]) o.setAlpha(0).setY(KITHAND_BOX.y);
  }
}

async function phoneToEye(ctx: ScriptContext): Promise<void> {
  if (ctx.state.activeChar !== PEANUT || !holds(ctx.state, 'phone', PEANUT)) return;
  await phoneToKit(ctx, handStage);
}

// ---- the little things ---------------------------------------------------------------------

/** Push the Lego brick out of the way (`c4LegoAway`: the region goes). */
async function legoAway(ctx: ScriptContext): Promise<void> {
  if (on4(ctx.state, 'c4LegoAway')) return peanutSay4(ctx, L.LEGO_GO);
  ctx.setFlag('c4LegoAway');
  await ctx.cutscene(async () => {
    await peanutSay4(ctx, L.LEGO_GO);
    const o = layer(ctx, 'lego');
    ctx.sfx('step');
    if (o) await ctx.tween(o, { x: LEGO_BOX.x + (LEGO_AWAY.x - LEGO_AT.x), y: LEGO_BOX.y + (LEGO_AWAY.y - LEGO_AT.y), ease: 'Quad.easeOut' }, 600);
    await ctx.repaint();
    o?.setPosition(LEGO_BOX.x, LEGO_BOX.y);
  });
}

/** Dust up the trunk: a sneeze, dusty for 2 s; the first time Grandpa rides, "Bless you!". */
async function sneeze(ctx: ScriptContext): Promise<void> {
  await ctx.cutscene(async () => {
    const posed = poseExists(ctx, PEANUT, 'sneeze');
    if (posed) await ctx.animate(PEANUT, 'sneeze');
    await peanutSay4(ctx, L.SNEEZE);
    ctx.sfx('toot');
    if (poseExists(ctx, PEANUT, 'dusty')) await ctx.animate(PEANUT, 'dusty', 2000);
    else if (posed) await ctx.animate(PEANUT, null);
    if (grandpaRides(ctx.state)) await ctx.once('c4Dust', async () => void (await grandpaSay(ctx, L.BLESS)));
  });
}

/** Mr Bellows' old peanut: eaten (`c4OldPeanut`). */
async function eatPeanut(ctx: ScriptContext): Promise<void> {
  if (on4(ctx.state, 'c4OldPeanut')) return;
  ctx.setFlag('c4OldPeanut');
  await ctx.cutscene(async () => {
    await ctx.repaint();
    await peanutSay4(ctx, L.YUM);
    if (grandpaRides(ctx.state)) await grandpaSay(ctx, L.TAXI_MONEY);
  });
}

/** "I can't read. Can YOU?": the player reads the toast for him. */
async function readThing(ctx: ScriptContext, toast: string, after: string): Promise<void> {
  await peanutSay4(ctx, L.CANT_READ);
  c4Toast(ctx, toast);
  await peanutSay4(ctx, after);
}

/** The marble: picked up in the light; rolls away in the dark. */
async function takeMarble(ctx: ScriptContext): Promise<void> {
  if (!lit(ctx.state)) {
    const o = layer(ctx, 'marble');
    if (o) {
      await ctx.tween(o, { x: MARBLE_BOX.x + 14, ease: 'Quad.easeOut' }, 300);
      await ctx.tween(o, { x: MARBLE_BOX.x, ease: 'Sine.easeInOut' }, 500);
    }
    return peanutSay4(ctx, L.ROLLS_AWAY);
  }
  if (!marbleHere(ctx.state)) return;
  ctx.addItem('marble', { silent: true, char: PEANUT });
  engine.events.emit('party');
  ctx.sfx('pickup');
  await ctx.repaint();
  await peanutSay4(ctx, L.IN_TRUNK);
}

/** The marble on the WELCOME mat: nothing happens, and he takes it back. */
async function marbleOnMat(ctx: ScriptContext): Promise<void> {
  await ctx.cutscene(async () => {
    const o = layer(ctx, 'marblego');
    o?.setPosition(853, 292).setAlpha(1);
    ctx.sfx('step');
    await peanutSay4(ctx, L.MAT_MARBLE);
    o?.setAlpha(0);
    ctx.sfx('pickup');
  });
}

// ---- S17, S18, S21 at the hole (as at the bedroom's mouse hole) ----------------------------

/** After S17, S18 and S21 Seven is next: Peanut leaves the hole free for him (§4.5; his picture would cover it). */
const backFromHole = (ctx: ScriptContext): Promise<void> => moveMate(ctx, PEANUT, frontSpot(ctx, PEANUT), 'right');

/** S17 — the clue toot (once per room visit); after it, nothing. */
async function clueToot(ctx: ScriptContext): Promise<void> {
  if (c4Stage.clueThisVisit) return peanutSay4(ctx, L.P_HOLE_NOTHING);
  c4Stage.clueThisVisit = true;
  await ctx.cutscene(async () => {
    await peanutSay4(ctx, L.HELLO_MICE_P);
    await voiceAt(ctx, 'micevoice', MICE_AT, L.GOAL_NO_YES);
    await peanutSay4(ctx, L.FOOTBALL_WALL);
    await backFromHole(ctx);
  });
}

/** S18 — the referee: Peanut toots IN (`c4Whistle`). */
async function refereeToot(ctx: ScriptContext): Promise<void> {
  ctx.setFlag('c4Whistle');
  await ctx.cutscene(async () => {
    await peanutSay4(ctx, L.NOT_GOING_IN);
    await peanutSay4(ctx, L.TOOT_IN);
    if (poseExists(ctx, PEANUT, 'toot')) await ctx.animate(PEANUT, 'toot', 1000);
    else await ctx.wait(1000);
    ctx.sfx('toot');
    const puff = layer(ctx, 'holedust');
    const big = (async () => {
      ctx.shake(400, 0.006);
      if (!puff) return;
      puff.setAlpha(1).setScale(0.6);
      await ctx.tween(puff, { scale: 1.1, alpha: 0, ease: 'Quad.easeOut' }, 1000);
      puff.setScale(1);
    })();
    await peanutSay4(ctx, C4_LINES.TOOOOT, 'toot');
    await big;
    await voiceAt(ctx, 'micevoice', MICE_AT, L.REFEREE);
    await voiceAt(ctx, 'micevoice', MICE_AT, L.SORRY_REF);
    await peanutSay4(ctx, L.IM_REF);
    await backFromHole(ctx);
  });
}

/** S21 — the marble rolls in (`c4MarbleIn`); before `c4BallWanted` the wrong try. */
async function marbleIn(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (!on4(s, 'c4BallWanted') || on4(s, 'c4MarbleIn')) return peanutSay4(ctx, L.P_WHY_MARBLE);
  ctx.setFlag('c4MarbleIn');
  c4Items(ctx);
  engine.events.emit('party');
  await ctx.cutscene(async () => {
    const p = ctx.actor(PEANUT);
    const o = layer(ctx, 'marblego');
    // In front of his trunk (he stands facing the hole).
    const x0 = p.x + 40;
    const y0 = p.y - 10;
    o?.setOrigin(0.5).setPosition(x0, y0).setAlpha(1).setAngle(0);
    ctx.sfx('step');
    await ctx.wait(500);
    await peanutSay4(ctx, L.QUICK);
    if (o) {
      for (let k = 1; k <= 3; k++) {
        ctx.sfx('step');
        await ctx.tween(o, { x: x0 + ((HOLE_IN.x - x0) * k) / 3, y: y0 + ((HOLE_IN.y - y0) * k) / 3, angle: k * 120, ease: 'Quad.easeOut' }, 600);
      }
      await ctx.tween(o, { alpha: 0 }, 200);
      o.setOrigin(0).setAngle(0);
    }
    await voiceAt(ctx, 'micevoice', MICE_AT, L.BLUE_BALL);
    await backFromHole(ctx);
  });
}

async function holeTalk(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (on4(s, 'c4Whistle')) return peanutSay4(ctx, L.P_HOLE_SHHH);
  if (on4(s, 'c4RefNeeded')) return refereeToot(ctx);
  await clueToot(ctx);
}

/** Use / Open on the hole (Peanut): S18 while the mice need a referee (as
 *  at the bedroom's mouse hole); else he won't go in there. */
async function holeUse(ctx: ScriptContext): Promise<void> {
  const s = ctx.state;
  if (on4(s, 'c4RefNeeded') && !on4(s, 'c4Whistle')) return refereeToot(ctx);
  await peanutSay4(ctx, L.HOLE_REFUSAL);
}

// ---- S33: the giant shadow under the bed ---------------------------------------------------

async function giantShadow(ctx: ScriptContext): Promise<void> {
  if (!hasActor(ctx, SEVEN)) return;
  await ctx.walkTo(SEVEN, CONE.x, CONE.y);
  ctx.face(SEVEN, 'right');
  const sh = layer(ctx, 'sevenshadow');
  const wave = layer(ctx, 'sevenshadoww');
  const foot = SHADOW_Y + SHADOW4_BOX.h;
  if (sh) {
    sh.setOrigin(0.5, 1).setPosition(SHADOW_X + SHADOW4_BOX.w / 2, foot).setScale(1, 0.25).setAlpha(0);
    await ctx.tween(sh, { scaleY: 1, alpha: 0.8, ease: 'Back.easeOut' }, 900);
  }
  await sevenSay4(ctx, L.GIANT);
  const peanutHere = memberHere(ctx.state, PEANUT) && hasActor(ctx, PEANUT);
  if (peanutHere) {
    ctx.sfx('toot');
    await peanutSay4(ctx, C4_LINES.TOOOOT, 'panic');
  }
  await sevenSay4(ctx, L.BIT_AFRAID);
  // He waves; the shadow waves.
  if (wave) wave.setOrigin(0.5, 1).setPosition(SHADOW_X + SHADOW4_BOX.w / 2, foot);
  if (poseExists(ctx, SEVEN, 'wave')) void ctx.animate(SEVEN, 'wave', 1200);
  for (let k = 0; k < 2; k++) {
    sh?.setAlpha(0);
    wave?.setAlpha(0.8);
    await ctx.wait(300);
    wave?.setAlpha(0);
    sh?.setAlpha(0.8);
    await ctx.wait(300);
  }
  await sevenSay4(ctx, L.THATS_ME_S);
  if (peanutHere) await peanutSay4(ctx, L.NEVER_AFRAID);
  if (sh) await ctx.tween(sh, { alpha: 0 }, 400);
}

// ---- the region: the Lego brick ------------------------------------------------------------

const LEGO_REGION: RegionDef = {
  id: 'lego',
  rect: R(LEGO_AT.x, LEGO_AT.y, 40, 26),
  active: (s) => c4(s) && s.activeChar === PEANUT && !on4(s, 'c4LegoAway') && !on4(s, 'once:c4Lego'),
  onEnter: async (ctx) => {
    await ctx.once('c4Lego', async () => {
      ctx.sfx('toot');
      const sp = ctx.actor(PEANUT).sprite;
      const y = sp.y;
      const hop = (async () => {
        await ctx.tween(sp, { y: y - 18, ease: 'Quad.easeOut' }, 200);
        await ctx.tween(sp, { y, ease: 'Quad.easeIn' }, 200);
      })();
      await peanutSay4(ctx, L.LEGO_OUCH, 'panic');
      await hop;
    });
  },
};

// ---- the hotspots (R1: every hotspot through withC4) ---------------------------------------

const DARK_SOFT = t('something soft', 'etwas Weiches');
const DARK_ROUND = t('something round', 'etwas Rundes');
const DARK_FLAT = t('something flat', 'etwas Flaches');
const DARK_THING = t('something', 'etwas');

/** He looks behind a thing in the light; Grandpa (still lost) answers. In the dark: nothing to see. */
async function behindIt(ctx: ScriptContext, grandpa: string): Promise<void> {
  if (!lit(ctx.state)) {
    // §4.2 step 3's wrong try (in the dark).
    await peanutSay4(ctx, L.P_BOB_GREY);
    return wrongEasy4(ctx, 3);
  }
  if (poseExists(ctx, PEANUT, 'sniff')) await ctx.animate(PEANUT, 'sniff', 800);
  if (!lost(ctx.state)) return peanutSay4(ctx, C4_LINES.TOOT_Q);
  // §4.2 step 4's wrong try: Grandpa names colour and property.
  await grandpaSay(ctx, grandpa);
  await wrongEasy4(ctx, 4);
}

/** Kit's eye, talked to: the row's helper line, in Kit's voice under the eye. */
async function eyeHelper(ctx: ScriptContext): Promise<void> {
  await kitSay(ctx, helperFor(ctx.state, c4Row(ctx.state), 'kit'));
  await easy4(ctx);
}

const TABLE: C4Table = {
  out: {
    peanut: { lookat: L.P_OUT, use: goOut, open: goOut },
    numberseven: { lookat: L.S_OUT, use: goOut, open: goOut },
  },
  kiteye: {
    peanut: {
      lookat: L.P_EYE,
      push: L.P_EYE_PUSH,
      talkto: eyeHelper,
      // "TAXI! To Kit, please!": out to her (S8), like the exit.
      get use() {
        return taxiWaits(engine.state) ? goOut : undefined;
      },
      get open() {
        return taxiWaits(engine.state) ? goOut : undefined;
      },
      onItem: { give: { phone: phoneToEye }, use: { phone: phoneToEye } },
    },
    numberseven: { lookat: L.S_EYE, talkto: eyeHelper },
  },
  slats: {
    peanut: { lookat: L.P_SLATS },
    numberseven: { lookat: L.S_SLATS },
  },
  phone4: {
    peanut: { lookat: async (ctx) => peanutSay4(ctx, lit(ctx.state) ? L.P_PHONE : L.P_PHONE_DARK), pickup: mumCalls },
    numberseven: { lookat: L.S_PHONE, pickup: L.S_HEAVY },
  },
  bob: {
    peanut: {
      lookat: async (ctx) => {
        const s = ctx.state;
        await peanutSay4(ctx, on4(s, 'c4GrandpaFound') ? L.P_BOB_FOUND : lit(s) ? L.P_BOB : L.P_BOB_DARK);
        // "Look BEHIND it!" (the easy hint): a look leads on to D2, too.
        if (lit(s) && lost(s)) await teddy(ctx);
      },
      push: teddy,
      pull: teddy,
      use: teddy,
      open: teddy,
      pickup: teddy,
      // Grandpa sits there in the light: talking to him is no talk to the teddy.
      talkto: (ctx) => (lit(ctx.state) && lost(ctx.state) ? teddy(ctx) : peanutSay4(ctx, L.P_BOB_TALK)),
    },
    numberseven: { lookat: L.S_BOB },
  },
  slipper: {
    peanut: {
      lookat: async (ctx) => peanutSay4(ctx, lit(ctx.state) ? L.P_SLIPPER : L.P_BOB_GREY),
      push: (ctx) => behindIt(ctx, L.RED_TOMATO),
      pull: (ctx) => behindIt(ctx, L.RED_TOMATO),
      use: (ctx) => behindIt(ctx, L.RED_TOMATO),
    },
    numberseven: { lookat: L.S_SLIPPER },
  },
  sock: {
    peanut: {
      lookat: async (ctx) => peanutSay4(ctx, lit(ctx.state) ? L.P_SOCK : L.P_BOB_GREY),
      push: (ctx) => behindIt(ctx, L.GREEN_PHEW),
      pull: (ctx) => behindIt(ctx, L.GREEN_PHEW),
      pickup: L.NO_THANKS,
    },
    numberseven: { lookat: L.S_SOCK },
  },
  marble: {
    peanut: {
      lookat: async (ctx) => peanutSay4(ctx, lit(ctx.state) ? L.P_MARBLE : L.P_MARBLE_DARK),
      push: async (ctx) => {
        if (!lit(ctx.state)) {
          await peanutSay4(ctx, L.P_BOB_GREY);
          return wrongEasy4(ctx, 3);
        }
        await peanutSay4(ctx, L.OUCH_HARD);
        if (!lost(ctx.state)) return;
        await grandpaSay(ctx, L.SOFT_Q);
        await wrongEasy4(ctx, 4);
      },
      pickup: takeMarble,
    },
    numberseven: { lookat: L.S_MARBLE, pickup: L.S_HEAVY, push: L.S_HEAVY },
  },
  pen: {
    peanut: {
      lookat: async (ctx) => peanutSay4(ctx, lit(ctx.state) ? L.P_PEN : L.P_BOB_GREY),
      push: (ctx) => behindIt(ctx, L.PEN_NO),
    },
  },
  lego: {
    peanut: { lookat: (ctx) => peanutSay4(ctx, lit(ctx.state) ? L.P_LEGO : L.P_LEGO_DARK), push: legoAway },
    numberseven: { lookat: L.S_LEGO },
  },
  dust: {
    peanut: { lookat: L.P_DUST, push: sneeze, use: sneeze, pickup: sneeze },
    numberseven: { lookat: L.S_DUST },
  },
  wrapper: {
    peanut: { lookat: L.P_WRAPPER, pickup: L.P_WRAPPER_TAKE },
    numberseven: { lookat: L.S_WRAPPER },
  },
  oldpeanut: {
    peanut: { lookat: L.P_OLDPEANUT, pickup: eatPeanut, use: eatPeanut },
    numberseven: { lookat: L.S_OLDPEANUT },
  },
  homework: {
    peanut: { lookat: (ctx) => readThing(ctx, L.HOMEWORK_TOAST, L.THATS_ME) },
    numberseven: { lookat: L.S_HOMEWORK, pickup: L.S_NO_HOMEWORK, use: L.S_NO_HOMEWORK },
  },
  mat: {
    peanut: { lookat: L.P_MAT, onItem: { use: { marble: marbleOnMat } } },
    numberseven: { lookat: L.S_MAT },
  },
  hole: {
    peanut: {
      lookat: L.P_HOLE,
      use: holeUse,
      open: holeUse,
      talkto: holeTalk,
      onItem: { use: { marble: marbleIn } },
    },
    numberseven: { lookat: L.S_HOLE, use: intoHole, open: intoHole },
  },
  holesign: {
    peanut: { lookat: (ctx) => readThing(ctx, L.SIGN_TOAST, L.RUDE) },
    numberseven: {
      lookat: async (ctx) => {
        await sevenSay4(ctx, L.S_SIGN);
        c4Toast(ctx, L.SIGN_TOAST);
      },
    },
  },
};
TABLE.dust2 = TABLE.dust;

const legoAway_ = (s: GameState | undefined): boolean => !!s && on4(s, 'c4LegoAway');

const HOTSPOTS: HotspotDef[] = [
  at('slats', t('bed', 'Bett'), R(0, 0, 960, 120), P(480, 320), 'up'),
  at('out', t("Kit's room", 'Kits Zimmer'), R(200, 432, 760, 18), P(480, 428), 'down', { defaultVerb: 'use' }),
  // While Grandpa waits for his taxi, a plain click on her leads out to her.
  liveVerb(at('kiteye', t('Kit', 'Kit'), R(0, 190, 180, 260), P(250, 415), 'left', { visible: eyeShown }), (s) => (s.activeChar === PEANUT && taxiWaits(s) ? 'use' : undefined)),
  darkName(at('slipper', t('red slipper', 'roter Hausschuh'), R(230, 350, 100, 55), P(350, 380), 'left'), DARK_SOFT),
  darkName(at('wrapper', t('gold paper', 'Goldpapier'), R(330, 290, 40, 20), P(350, 330), 'up'), DARK_THING),
  darkName(at('sock', t('green sock', 'grüne Socke'), R(380, 300, 80, 30), P(420, 345), 'up'), DARK_SOFT),
  at('homework', t('paper', 'Blatt Papier'), R(470, 270, 80, 30), P(510, 330), 'up'),
  // In the light, a plain click opens D2 ("or a walk to it").
  darkName(
    liveVerb(at('bob', t('blue teddy', 'blauer Teddy'), R(560, 210, 120, 130), P(620, 370), 'up'), (s) => (lit(s) && lost(s) ? 'use' : undefined)),
    DARK_SOFT
  ),
  at('dust', t('dust', 'Staub'), R(240, 310, 40, 24), P(260, 340), 'up'),
  at('dust2', t('dust', 'Staub'), R(700, 310, 40, 24), P(720, 340), 'up'),
  darkName(at('pen', t('felt tip', 'Filzstift'), R(690, 352, 80, 16), P(720, 376), 'up'), DARK_THING),
  at('oldpeanut', t('peanut', 'Erdnuss'), R(600, 410, 30, 20), P(660, 415), 'left', { visible: (s) => !on4(s, 'c4OldPeanut') }),
  darkName(
    {
      id: 'marble',
      name: t('marble', 'Murmel'),
      rect: R(745, 380, 30, 30),
      // Seven further off: his picture is wide and would cover the marble (or the mat) for Peanut.
      get walkTo() {
        return engine.state?.activeChar === SEVEN ? P(870, 424) : P(800, 400);
      },
      facing: 'left',
      visible: marbleHere,
    },
    DARK_ROUND
  ),
  at('mat', t('WELCOME mat', 'WELCOME-Matte'), R(828, 302, 74, 21), BY_HOLE, 'right'),
  // Beside the hole, not in front of it: the hole stays in the picture.
  at('hole', t('mouse hole', 'Mauseloch'), R(820, 200, 90, 92), BY_HOLE, 'right', { defaultVerb: 'use' }),
  at('holesign', t('sign', 'Schild'), R(778, 128, 76, 52), BY_HOLE, 'up'),
  // After `out`: once pushed it lies on the carpet strip.
  {
    id: 'lego',
    name: t('Lego brick', 'Legostein'),
    get rect() {
      return legoAway_(engine.state) ? R(LEGO_AWAY.x, LEGO_AWAY.y, 44, 26) : R(LEGO_AT.x, LEGO_AT.y, 44, 26);
    },
    get walkTo() {
      return legoAway_(engine.state) ? P(410, 428) : P(466, 412);
    },
    facing: 'left',
  },
  darkName(at('phone4', t('mobile phone', 'Handy'), R(270, 405, 60, 20), P(350, 418), 'left', { visible: (s) => !on4(s, 'c4PhoneFound') }), DARK_FLAT),
];

let spots: HotspotDef[] | null = null;
function hotspots(): HotspotDef[] {
  if (!spots) spots = [...c4PartyHotspots(), ...withC4('underbed', HOTSPOTS, TABLE)];
  return spots;
}

// ---- the layers ----------------------------------------------------------------------------

/** The tutorial's arrow under Kit's picture (T2), while it is wanted. */
const arrowWanted = (s: GameState): boolean =>
  t2Due && c4(s) && s.activeChar === PEANUT && s.party.includes(KIT) && !on4(s, 'once:c4HelloKit') && s.currentRoom === 'underbed';

const LAYERS: LayerDef[] = [
  { id: 'back', depth: Layer.BEHIND, w: W, h: H, svg: (s) => underBack(lit(s)) },
  // S33: Seven's giant shadow on the back wall (shown by the scene only).
  { id: 'sevenshadow', depth: Layer.BEHIND, x: SHADOW_X, y: SHADOW_Y, w: SHADOW4_BOX.w, h: SHADOW4_BOX.h, svg: sevenShadow4(false), alpha: 0 },
  { id: 'sevenshadoww', depth: Layer.BEHIND, x: SHADOW_X, y: SHADOW_Y, w: SHADOW4_BOX.w, h: SHADOW4_BOX.h, svg: sevenShadow4(true), alpha: 0 },
  { id: 'phone4', depth: Layer.BEHIND, ...PHONE4_BOX, svg: (s) => phone4(lit(s)), visible: (s) => !on4(s, 'c4PhoneFound') },
  { id: 'lego', depth: Layer.BEHIND, ...LEGO_BOX, svg: (s) => lego(lit(s), on4(s, 'c4LegoAway')) },
  { id: 'oldpeanut', depth: Layer.BEHIND, ...OLDPEANUT_BOX, svg: (s) => oldPeanut(lit(s)), visible: (s) => !on4(s, 'c4OldPeanut') },
  { id: 'marble', depth: Layer.BEHIND, ...MARBLE_BOX, svg: (s) => marble(lit(s)), visible: marbleHere },
  // Paper grain over the backdrop and the things on the floor.
  { id: 'grain', depth: Layer.BEHIND, w: W, h: H, svg: grainArt() },
  // Grandpa's humming (while he is lost), over his head.
  { id: 'hum', depth: 300, ...HUM_BOX, svg: hum(), alpha: 0, visible: lost },
  // The teddy: his leg hides the foot of tiny Grandpa's matchbox.
  { id: 'bob', depth: 348, ...BOB_BOX, svg: (s) => bob(lit(s)) },
  // S18 and S21 at the hole (shown by the scenes only).
  { id: 'holedust', depth: 330, ...UBDUST_BOX, svg: holeDust(), alpha: 0 },
  { id: 'marblego', depth: 440, ...MARBLEGO_BOX, svg: marbleGo(), alpha: 0 },
  // The light: dark blue-grey before the lamp, the warm cone after (on the actors too).
  { id: 'tint', depth: Layer.FRONT, w: W, h: H, svg: (s) => (lit(s) ? lampLight() : darkShade()) },
  // Kit's face at the front edge (over the tint, with a shade of its own).
  { id: 'kiteye', depth: Layer.FRONT, ...KITEYE_BOX, svg: (s) => kitEye(lit(s)), visible: eyeShown },
  { id: 'kitpupil', depth: Layer.FRONT, ...PUPIL_BOX, svg: kitPupil(), visible: eyeShown },
  { id: 'kitlid', depth: Layer.FRONT, ...LID_BOX, svg: (s) => kitLid(lit(s)), alpha: 0, visible: eyeShown },
  // S9, S9b: the phone in Peanut's trunk, then in Kit's hand (shown by the scenes only).
  { id: 'phoneup', depth: Layer.FRONT, ...PHONEUP_BOX, svg: phoneUp4(false), alpha: 0 },
  { id: 'phonering', depth: Layer.FRONT, ...PHONEUP_BOX, svg: phoneUp4(true), alpha: 0 },
  { id: 'kithand', depth: Layer.FRONT, ...KITHAND_BOX, svg: kitHand(false), alpha: 0 },
  { id: 'kithandphone', depth: Layer.FRONT, ...KITHAND_BOX, svg: kitHand(true), alpha: 0 },
  { id: 'arrow', depth: Layer.FRONT, ...arrow4Box(35), svg: arrow4(35), visible: arrowWanted },
];

// ---- ambients ------------------------------------------------------------------------------

/** The rest of `c4Light` (T2): the toast and the arrow under Kit's picture, if Peanut is still active. */
const starter: AmbientDef = {
  every: [200, 200],
  run: async (ctx) => {
    const s = ctx.state;
    if (!c4(s) || s.currentRoom !== 'underbed') return;
    if (turnTaken(ctx, 'c4Light') && s.activeChar === PEANUT && !lit(s) && !on4(s, 'once:c4HelloKit') && s.party.includes(KIT)) {
      t2Due = true;
      c4Toast(ctx, TUTOR.T2_TOAST);
      layer(ctx, 'arrow')?.setVisible(true);
    }
  },
};

/** Kit's pupil follows the active member. */
const eyeFollow: AmbientDef = {
  every: [350, 350],
  run: async (ctx) => {
    const s = ctx.state;
    if (!eyeShown(s)) return;
    const pupil = layer(ctx, 'kitpupil');
    if (!pupil || !hasActor(ctx, s.activeChar)) return;
    const a = ctx.actor(s.activeChar);
    const dx = Math.max(-6, Math.min(14, (a.x - 92) / 30));
    const dy = Math.max(-8, Math.min(8, (a.y - a.sprite.displayHeight * 0.6 - 330) / 14));
    await ctx.tween(pupil, { x: PUPIL_BOX.x + dx, y: PUPIL_BOX.y + dy, ease: 'Sine.easeInOut' }, 300, NOSKIP);
  },
};

/** …and blinks every 3–6 s. */
const eyeBlink: AmbientDef = {
  every: [3000, 6000],
  run: async (ctx) => {
    if (!eyeShown(ctx.state)) return;
    const lid = layer(ctx, 'kitlid');
    if (!lid) return;
    lid.setAlpha(1);
    await ctx.tween(lid, { alpha: 1 }, 130, NOSKIP);
    lid.setAlpha(0);
  },
};

/** The T2 arrow bobs (8 px, 600 ms). */
const arrowBob: AmbientDef = {
  every: [600, 600],
  run: async (ctx) => {
    if (!c4(ctx.state)) return;
    const o = layer(ctx, 'arrow');
    if (!o) return;
    const want = arrowWanted(ctx.state);
    o.setVisible(want);
    if (!want) return;
    const y0 = arrow4Box(35).y;
    await ctx.tween(o, { y: y0 + 8, ease: 'Sine.easeInOut' }, 300, NOSKIP);
    await ctx.tween(o, { y: y0, ease: 'Sine.easeInOut' }, 300, NOSKIP);
  },
};

/** Grandpa hums behind the teddy while he is lost: a note floats up. */
const humming: AmbientDef = {
  every: [2600, 4200],
  run: async (ctx) => {
    if (!c4(ctx.state) || !lost(ctx.state)) return;
    const o = layer(ctx, 'hum');
    if (!o) return;
    o.setPosition(HUM_BOX.x, HUM_BOX.y).setAlpha(0);
    await ctx.tween(o, { alpha: 0.9, y: HUM_BOX.y - 8 }, 500, NOSKIP);
    await ctx.tween(o, { alpha: 0, y: HUM_BOX.y - 26 }, 1100, NOSKIP);
    o.setPosition(HUM_BOX.x, HUM_BOX.y);
  },
};

const AMBIENTS: AmbientDef[] = [...C4_AMBIENTS, starter, eyeFollow, eyeBlink, arrowBob, humming];

// ---- entering ------------------------------------------------------------------------------

/** The room's own part of every chapter-4 entry (§6.33): staging layers to
 *  rest, Grandpa reading, the arrival (from `arrival`), then S5 or S33. */
c4Hooks.enter.underbed = async (ctx: ScriptContext, arr: C4Arrival | null) => {
  t2Due = false;
  d2Pick = null;
  for (const id of ['phoneup', 'phonering', 'holedust', 'marblego', 'kithand', 'kithandphone', 'kitlid', 'sevenshadow', 'sevenshadoww', 'hum']) layer(ctx, id)?.setAlpha(0);
  layer(ctx, 'arrow')?.setVisible(false);
  layer(ctx, 'kitpupil')?.setPosition(PUPIL_BOX.x + 10, PUPIL_BOX.y);
  const s = ctx.state;
  if (lost(s) && hasActor(ctx, 'tinygrandpa') && ctx.actor('tinygrandpa').x > -100 && poseExists(ctx, 'tinygrandpa', 'read')) await ctx.animate('tinygrandpa', 'read');
  if (arr && arr.char === s.activeChar && arr.via === 'gap' && hasActor(ctx, arr.char)) {
    // Out of the bedroom's gap, onto the floor in front of us.
    const sp = ctx.actor(arr.char).sprite;
    const e = frontSpot(ctx, arr.char);
    ctx.place(arr.char, e.x, e.y + 26, 'up');
    sp.setAlpha(0);
    await ctx.tween(sp, { y: e.y, alpha: 1, ease: 'Sine.easeOut' }, 500);
    sp.setAlpha(1);
    ctx.place(arr.char, e.x, e.y, 'up');
  }
  if (s.activeChar === PEANUT && !on4(s, 'once:c4Under')) {
    await ctx.cutscene(async (c) => void (await c.once('c4Under', () => darkArrival(c))));
    if (!lit(ctx.state)) giveTurn(ctx, 'c4Light');
  } else if (arr && arr.char === SEVEN && s.activeChar === SEVEN && lit(s) && !on4(s, 'once:c4Shadow')) {
    await ctx.cutscene(async (c) => void (await c.once('c4Shadow', () => giantShadow(c))));
  }
};

c4Hooks.exit.underbed = () => {
  t2Due = false;
  d2Pick = null;
};

// ---- the room ------------------------------------------------------------------------------

const room: RoomDef = {
  id: 'underbed',
  name: t('under the bed', 'unter dem Bett'),
  size: { w: W, h: H },
  layers: LAYERS,
  walkArea: [P(210, 300), P(560, 300), P(560, 348), P(680, 348), P(680, 300), P(940, 300), P(940, 430), P(210, 430)],
  actors: withC4Actors([], 'underbed'),
  assets: withC4Casts({}, 'underbed'),
  entries: { front: { x: 480, y: 410, facing: 'up' } },
  get hotspots() {
    return hotspots();
  },
  regions: [LEGO_REGION],
  music: 'c4-under',
  ambients: AMBIENTS,
  onExit: async (ctx) => {
    if (c4(ctx.state)) return c4Exit(ctx, 'underbed');
    dropTurn();
  },
  onEnter: async (ctx) => {
    dropTurn();
    if (c4(ctx.state)) return c4Enter(ctx, 'underbed');
  },
};

export const UNDERBED: RoomModule = { room, dialogs: { c4Teddy } };
