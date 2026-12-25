import type { DevPartyMember, DevScene } from '../engine/types';

/**
 * Jump targets for the developer scene picker (`?dev`; F4 or the DEV button,
 * `?dev=<id>` starts right in a scene). Each room module lists its own scenes
 * with `devScene()`.
 *
 * Every scene starts from `BASE`: all story flags of all three chapters, switched
 * off, and the room intros already seen. A scene then turns on what it shows,
 * so it looks the same whatever was jumped to before. A scene flag missing
 * from `BASE` throws; a once key missing from it would leak between scenes.
 */

/** Chapter 2's once keys (`ctx.once('<key>')`, flag `once:<key>`; spec §4.5).
 *  Every `ctx.once` in chapter-2 code uses one of these: BASE has them all
 *  seen, `C2_FRESH` switches them all back on. Add a new key here. */
export const C2_ONCE_KEYS = [
  // first entries (and the opening's rest after the player's turn)
  'c2Opening',
  'c2Market',
  'c2MarketTwigg',
  'c2MarketBack',
  'c2Kitchen',
  'c2Bedroom',
  'c2Attic',
  'c2Canal',
  // one-time lines and scenes
  'hatchShakes',
  'twiggClass',
  'mouseholeWanda',
  'mirror',
  'ghostsWanda',
  'miceWanda',
  // Wanda's word gag, "What's … in English?" (spec §1.8)
  'wordPointer',
  'wordHatch',
  'wordLights',
  'wordSheet',
  'wordLock',
  'wordTowpath',
  'wordLock2',
  'wordCushion',
] as const;

/** Chapter 3's once keys (spec §4.5), the same way: BASE has them all seen,
 *  `C3_FRESH` switches them all back on. Add a new chapter-3 key here. */
export const C3_ONCE_KEYS = [
  // Wanda would like a HOMEWORK capsule (her answer about the tin)
  'homeworkCapsule',
  // first entries (and the opening's rest after the player's turn)
  'c3Cuckoo',
  'c3Bedroom',
  'c3Kitchen',
  'c3Market',
  'c3Canal',
  // one-time lines and scenes
  'c3Bubbles',
  'c3TwiggMouse',
  'c3PhotoEasy',
  // the roof's rests after the player's turns
  'c3Stuck',
  'c3Shy',
  'c3Again',
  'c3Ten',
  'c3Rain',
  // Wanda's word gags (German false friends, spec §1.5)
  'wordHose',
  'wordBecome',
  'wordGift',
  'wordFive',
] as const;

/** Chapter 4's once keys (chapter4-spec.md §4.4), the same way: BASE has
 *  them all seen, `C4_FRESH` switches them all back on. Add a new chapter-4
 *  key here. */
export const C4_ONCE_KEYS = [
  // the party: switching, hellos, the give tip
  'c4Switched',
  'c4SwitchNudge',
  'c4HelloKit',
  'c4HelloSeven',
  'c4GiveTip',
  // one-time lines and scenes
  'c4Under',
  'c4Lego',
  'c4Dust',
  'c4Shadow',
  'c4Slide',
  'c4Stairs',
  'c4LiftRide',
  'c4BallTold',
  'c4Cheese1',
  'c4Cheese2',
  'c4Wink',
  'c4WipeFeet',
  // Wanda's word gags (spec §6.12, §6.14, §6.28)
  'wordRat',
  'wordKind',
  'wordBald',
] as const;

/** Chapter 5's once keys (chapter5-spec.md §4.1), the same way. Add a new
 *  chapter-5 key here. */
export const C5_ONCE_KEYS = [
  // the rests that leave no flag of their own
  'c5UpHere', // D1
  'c5Squeaks', // D4
  'c5LeverTold',
  'c5MumAsks',
  // first visits and one-time gags
  'c5Class',
  'c5Square',
  'c5SquareSwap',
  'c5CuckooJob',
  'c5Canal',
  'c5PeanutPrice',
  'c5SquareSwap',
  'c5CuckooJob',
  // scenes a save from the middle of them plays again
  'c5Morning', // A1
  'c5RuleEight', // H1
  'c5TheEnd', // H2
  'c5Coo',
] as const;

/** Chapter 5's story flags (spec §4.1), all switched off in BASE. `c5Swap`
 *  is `false` or the pair that has changed minds ('twigg', 'dad', 'kit'). */
export const C5_FLAGS = [
  'c5Started',
  'c5Swap',
  'c5Swapped',
  'c5Rule',
  'c5KitchenAsleep',
  'c5Board',
  'c5Drawer',
  'c5Signed',
  'c5Refused',
  'c5GuardAsked',
  'c5Lesson1',
  'c5Lesson2',
  'c5Lesson3',
  'c5Heard',
  'c5In',
  'c5DadSwap',
  'c5MiceTold',
  'c5Told',
  'c5LeverDone',
  'c5NoseSeen',
  'c5Sniffed',
  'c5CapsuleOut',
  'c5Sneezed',
  'c5CapsuleDown',
  'c5Mum',
  'c5KitSwap',
  'c5Friend',
  'c5Back',
  'c5Scarf',
  'c5Goodbye',
  'chapter5Done',
] as const;

/** Chapter 4's story flags (spec §4.4), all switched off in BASE. */
export const C4_FLAGS = [
  'c4Started',
  'c4ParcelOpen',
  'c4GrandpaLost',
  'c4PeanutFree',
  'c4Lamp',
  'c4PhoneFound',
  'c4GrandpaFound',
  'c4PlanKnown',
  'c4SlotEmpty',
  'c4SignRead',
  'c4WandaCalled',
  'c4SevenFree',
  'c4GateOpen',
  'c4RefNeeded',
  'c4Whistle',
  'c4BallWanted',
  'c4MarbleIn',
  'c4FinalPlayed',
  'c4Goal',
  'c4MatchWon',
  'c4CodeOn',
  'c4GrandmaSaw',
  'c4GrandmaKnows',
  'c4Jobs',
  'c4Table',
  'c4Chair',
  'c4Napkins',
  'c4UnderLeaf',
  'c4Grown',
  'c4Present',
  'c4BookShown',
  'chapter4Done',
  'c4OldPeanut',
  'c4LegoAway',
] as const;

export const BASE: Record<string, unknown> = {
  // Room intros: seen (a scene that shows an intro switches its key back off).
  'once:intro': true,
  'once:introGlass': true,
  'once:kitchenIntro': true,
  'once:canteenIntro': true,
  'once:wandaCapsule': false,
  'once:classroomIntro': true,
  ...Object.fromEntries(C2_ONCE_KEYS.map((k) => [`once:${k}`, true])),
  // bedroom
  peanutFound: false,
  chocolateTaken: false,
  tieFound: false,
  tootSeen: false,
  doorClosed: false,
  bagTaken: false,
  tieOn: false,
  // kitchen
  coinLost: false,
  moneyFound: false,
  grandmaGlasses: false,
  scarfTaken: false,
  scarfOn: false,
  toastUp: false,
  plateOnTable: false,
  breakfastDone: false,
  leftHome: false,
  // market
  peanutEscaped: false,
  peanutBought: false,
  crowdParted: false,
  busTaken: false,
  // canteen
  dollopScared: false,
  peanutHidden: false,
  dollopDown: false,
  wandaFriend: false,
  strawTaken: false,
  // classroom
  lateSaid: false,
  talkStarted: false,
  peanutBig: false,
  boardFacts: 0,
  talkDone: false,
  chapterDone: false,

  // ---- chapter 2, "A Very Big Problem" (spec §4.5) ----
  c2Started: false,
  // classroom
  pointerTaken: false,
  classQuiet: false,
  /** Wanda has put the fish back and joined Kit (the end of the classroom). */
  wandaJoined: false,
  // market
  steveSadTold: false,
  steveHappy: false,
  bellowsAsked: false,
  stepsFree: false,
  // bedroom
  hatchHooked: false,
  hatchOpen: false,
  // attic
  lightsTaken: false,
  lightsUntangled: false,
  lightsOn: false,
  knowsAge: false,
  dadBoxSeen: false,
  vikingFound: false,
  trunkFound: false,
  pramFound: false,
  trunkOpen: false,
  trayOpen: false,
  ballTaken: false,
  capsuleTraded: false,
  capsuleReady: false,
  // canal
  canalSeen: false,
  clubCalled: false,
  clubHere: false,
  twiggWants: false,
  boatMoved: false,
  twiggDown: false,
  /** Number Seven is off Wanda's head (her texture is `wanda`, not `wanda-mouse`). */
  mouseOff: false,
  peanutOut: false,
  peanutSmall: false,
  chapter2Done: false,

  // ---- chapter 3, "A Very Loud Problem" (spec §4.5) ----
  // Its once keys here, after chapter 2's flags: a save from before chapter 3
  // has none of what follows.
  ...Object.fromEntries(C3_ONCE_KEYS.map((k) => [`once:${k}`, true])),
  /** Set straight after the chapter card (the evening attic's hatch starts it). */
  c3Started: false,
  // attic
  c3CardRead: false,
  c3Ticklish: false,
  /** Dad's box opened in chapter 3 (it also sets the chapter-2 `dadBoxSeen`). */
  c3BoxOpened: false,
  /** The band photo unfolded: Kit knows the whole band. */
  c3BandKnown: false,
  c3HairTaken: false,
  c3HatchFree: false,
  /** The cuckoo told about the TALK-A-LOT capsule (its dialog). */
  c3TalkALot: false,
  // kitchen
  c3CanTaken: false,
  /** Wanda has come in (the kitchen arrival, part 2): she is in every room from now on. */
  c3WandaHere: false,
  c3BoilerSeen: false,
  c3DadOut: false,
  c3TrousersRipped: false,
  c3TrousersWoolly: false,
  /** THE VIKING: Dad has joined the band (texture `dad-viking`). */
  c3DadReady: false,
  c3FlaskTaken: false,
  // market
  c3BellowsWhisper: false,
  c3BellowsPhoto: false,
  c3BellowsVoice: false,
  c3CapsuleOn: false,
  /** Mr Bellows' hair is back (texture `bellows-hair`); with his voice he has joined. */
  c3BellowsHair: false,
  // canal
  c3TwiggSeen: false,
  c3ChalkTaken: false,
  c3TwiggStopped: false,
  c3TwiggPhoto: false,
  c3TwiggWords: false,
  c3DrumKnown: false,
  /** Mrs Twigg has joined the band (and taken the toy elephant). */
  c3TwiggJoined: false,
  // roof
  c3RoofArrived: false,
  c3BellowsOut: false,
  c3StageFright: false,
  c3DadWatered: false,
  /** The right words sung so far (0–4). */
  c3Verse: 0,
  c3SongSung: false,
  c3HighNoteFailed: false,
  c3PlantAsleep: false,
  c3Tagged: false,
  chapter3Done: false,
  // chapter 4 (spec §4.4): every story flag off, every once key seen
  ...Object.fromEntries(C4_FLAGS.map((k) => [k, false])),
  ...Object.fromEntries(C4_ONCE_KEYS.map((k) => [`once:${k}`, true])),
  // chapter 5 (spec §4.1): the same
  ...Object.fromEntries(C5_FLAGS.map((k) => [k, false])),
  ...Object.fromEntries(C5_ONCE_KEYS.map((k) => [`once:${k}`, true])),
};

/** The exact party of a dev scene (`DevScene.party`, spec §9.5): its members
 *  in order (the portrait strip's order, keys 1–n), each with its room, an
 *  entry or a pos, a facing and its whole inventory, and the active one (Kit
 *  is `player`). The scene's `room` must be the active member's room. */
export function party4(active: string, members: DevPartyMember[]): NonNullable<DevScene['party']> {
  return { active, members };
}

/** The inventory a New Game starts with (index.ts registers it as
 *  `startItems`, so a solo party gives what a New Game or a `?dev=` boot
 *  gave). */
export const START_ITEMS = ['phone'];

/** One picker row: `flags` on top of `BASE`, Kit alone at `entry` of `room`.
 *  Every chapter-1–3 scene has this solo party, so a jump never keeps Peanut
 *  or Number Seven in the party. Its inventory is exactly what a `?dev=` boot
 *  gave before scenes had parties: the start items, then the scene's items
 *  in order, each once (a jump replaces the inventory now, where it used to
 *  add to it). */
export function devScene(
  id: string,
  label: string,
  room: string,
  entry: string,
  flags: Record<string, unknown> = {},
  items: string[] = []
): DevScene {
  for (const k of Object.keys(flags)) {
    if (!(k in BASE)) throw new Error(`dev scene "${id}": flag "${k}" is missing from BASE in src/english/dev.ts`);
  }
  const inventory = [...new Set([...START_ITEMS, ...items])];
  return {
    id,
    label,
    room,
    entry,
    flags: { ...BASE, ...flags },
    items,
    party: party4('player', [{ id: 'player', room, entry, items: inventory }]),
  };
}

/** The flags of each "room finished" state, for the scenes of later rooms. */
export const BEDROOM_DONE = {
  peanutFound: true,
  chocolateTaken: true,
  tieFound: true,
  tootSeen: true,
  bagTaken: true,
  tieOn: true,
};
export const KITCHEN_DONE = {
  ...BEDROOM_DONE,
  coinLost: true,
  moneyFound: true,
  grandmaGlasses: true,
  scarfTaken: true,
  scarfOn: true,
  breakfastDone: true,
  plateOnTable: true,
  leftHome: true,
};
export const MARKET_DONE = {
  ...KITCHEN_DONE,
  peanutEscaped: true,
  peanutBought: true,
  crowdParted: true,
  busTaken: true,
};
export const CANTEEN_DONE = {
  ...MARKET_DONE,
  dollopScared: true,
  peanutHidden: true,
  dollopDown: true,
  wandaFriend: true,
  strawTaken: true,
};

// ---- chapter 2 (spec §9.4) ----------------------------------------------------------------------
// All values true unless given. Combine them: `{ ...C2_LIT, knowsAge: true }`.

/** The end of chapter 1: the flags of the dev scene `classroom-end`. */
export const CH1_DONE = { ...CANTEEN_DONE, lateSaid: true, talkStarted: true, peanutBig: true, boardFacts: 7, talkDone: true, chapterDone: true };
/** Chapter 2 has started: the class at the door (classroom). */
export const C2 = { ...CH1_DONE, c2Started: true };
/** The class has left: Kit and Wanda can take the bus to the market. */
export const C2_SCHOOL = { ...C2, pointerTaken: true, classQuiet: true, wandaJoined: true };
/** The market's branch (M1, M2): the towpath steps are free. Add it to any later state. */
export const C2_STEPS = { steveSadTold: true, steveHappy: true, bellowsAsked: true, stepsFree: true };
/** The hatch is open (B1, B2): the attic, still dark. */
export const C2_HOUSE = { ...C2_SCHOOL, hatchHooked: true, hatchOpen: true };
/** The attic's fairy lights are on (A1). */
export const C2_LIT = { ...C2_HOUSE, lightsTaken: true, lightsUntangled: true, lightsOn: true };
/** The mice have traded the SMALL-AGAIN capsule (A2–A4). */
export const C2_CAPSULE = { ...C2_LIT, knowsAge: true, trunkFound: true, trunkOpen: true, trayOpen: true, ballTaken: true, capsuleTraded: true };
/** Everything needed to go down to the canal. */
export const C2_CANAL = { ...C2_CAPSULE, ...C2_STEPS };
/** Every chapter-2 once key switched back on (BASE has them seen), so a scene
 *  shows all the intros and word gags. */
export const C2_FRESH: Record<string, boolean> = Object.fromEntries(C2_ONCE_KEYS.map((k) => [`once:${k}`, false]));

/** Item lists of the chapter-2 scenes (Kit's whole inventory with the start items, devScene). */
export const I1 = ['phone', 'peanuts'];
export const I2 = [...I1, 'pointer'];
export const I3 = [...I2, 'smallagain'];
export const I4 = [...I2, 'peanutcapsule'];
export const IEND = [...I1, 'peanut'];

// ---- chapter 3 (spec §9.4) ----------------------------------------------------------------------
// All values true unless given. Combine them: `{ ...C3_ATTIC, 'once:c3Bedroom': false }`.

/** The end of chapter 2: the evening attic after TO BE CONTINUED… (the dev
 *  scene `c2-end`), where the hatch starts chapter 3. */
export const CH2_DONE = {
  ...C2_CANAL,
  canalSeen: true,
  capsuleReady: true,
  clubCalled: true,
  clubHere: true,
  twiggWants: true,
  boatMoved: true,
  twiggDown: true,
  peanutOut: true,
  peanutSmall: true,
  chapter2Done: true,
};
/** Chapter 3 has started: the morning attic. */
export const C3 = { ...CH2_DONE, c3Started: true };
/** The attic is done: the card read, Dad's box seen and open, the band known, TURBO HAIR taken, the hatch free. */
export const C3_ATTIC = { ...C3, c3CardRead: true, dadBoxSeen: true, c3BoxOpened: true, c3BandKnown: true, c3HairTaken: true, c3Ticklish: true, c3HatchFree: true };
/** The kitchen arrival is done: Kit has the watering can, Wanda is here. */
export const C3_KITCHEN = { ...C3_ATTIC, c3CanTaken: true, c3WandaHere: true };
/** Dad is out of the shower (Kit has his soap). */
export const C3_DAD = { ...C3_KITCHEN, c3BoilerSeen: true, c3DadOut: true };
/** THE VIKING: Dad has joined the band. */
export const C3_DADREADY = { ...C3_DAD, c3TrousersRipped: true, c3TrousersWoolly: true, c3DadReady: true };
/** The kitchen is done: Grandma's flask is with Kit. */
export const C3_FLASK = { ...C3_DADREADY, c3FlaskTaken: true };
/** Mr Bellows has joined (the market's chain). Add it to any later state. */
export const C3_BELLOWS = { c3BellowsWhisper: true, c3BellowsPhoto: true, c3BellowsVoice: true, c3CapsuleOn: true, c3BellowsHair: true };
/** Mrs Twigg has joined (the canal's chain). Add it to any later state. */
export const C3_TWIGG = { c3TwiggSeen: true, c3ChalkTaken: true, c3TwiggStopped: true, c3TwiggPhoto: true, c3TwiggWords: true, c3DrumKnown: true, c3TwiggJoined: true };
/** The band is complete and on the roof: Mr Bellows stuck in the window. */
export const C3_ROOF = { ...C3_FLASK, ...C3_BELLOWS, ...C3_TWIGG, c3RoofArrived: true };
/** The band out of the window on the roof: stage fright (the dev scene `c3-roof-out`). */
export const C3_ROOF_OUT = { ...C3_ROOF, c3BellowsOut: true, c3StageFright: true };
/** The song sung, the high note failed: the plant sings on (`c3-roof-highnote`). */
export const C3_ROOF_SUNG = { ...C3_ROOF_OUT, c3DadWatered: true, c3Verse: 4, c3SongSung: true, c3HighNoteFailed: true };
/** The end of chapter 3: the plant asleep, TO BE CONTINUED… (`c3-end`; chapter 4 starts from it). */
export const CH3_DONE = { ...C3_ROOF_SUNG, c3PlantAsleep: true, c3Tagged: true, chapter3Done: true };
/** Every chapter-3 once key switched back on (BASE has them seen). */
export const C3_FRESH: Record<string, boolean> = Object.fromEntries(C3_ONCE_KEYS.map((k) => [`once:${k}`, false]));

/** Item lists of the chapter-3 scenes (Kit's whole inventory with the start
 *  items, devScene; the rooms' `c3Items` repairs the rest from the flags on
 *  entry). */
export const I3A = [...IEND, 'goldtrousers', 'bandphoto', 'turbohair']; // the attic done
export const I3K = [...I3A, 'wateringcan']; // the kitchen arrival done
export const I3D = [...IEND, 'bandphoto', 'turbohair', 'wateringcan', 'soap']; // Dad ready
export const I3F = [...I3D, 'flask']; // the kitchen done
export const I3R = [...IEND, 'bandphoto', 'wateringcan', 'soap']; // the band complete
export const I3END = [...IEND, 'bandphoto']; // the song sung, the end of chapter 3

// ---- chapter 4 (chapter4-spec.md §9.5) ----

/** Chapter 4's chain of story states: each includes the one before. The once
 *  keys a step adds are seen in BASE already; they are named so that
 *  `{ ...C4_FRESH, ...C4_LIGHT }` gives the once keys exactly as a
 *  playthrough leaves them at that point. */
export const C4 = { ...CH3_DONE, c4Started: true };
export const C4_LOST = { ...C4, c4ParcelOpen: true, c4GrandpaLost: true };
export const C4_FREE = { ...C4_LOST, c4PeanutFree: true, 'once:c4Switched': true, 'once:c4SwitchNudge': true };
export const C4_LIGHT = { ...C4_FREE, c4Lamp: true, 'once:c4Under': true, 'once:c4HelloKit': true };
export const C4_FOUND = { ...C4_LIGHT, c4GrandpaFound: true, c4PhoneFound: true };
export const C4_PLAN = { ...C4_FOUND, c4PlanKnown: true, 'once:c4GiveTip': true };
export const C4_SIGN = { ...C4_PLAN, c4SlotEmpty: true, c4SignRead: true };
export const C4_SEVEN = { ...C4_SIGN, c4WandaCalled: true, c4SevenFree: true, 'once:c4HelloSeven': true, 'once:wordRat': true };
export const C4_GATE = { ...C4_SEVEN, c4GateOpen: true };
export const C4_REF = { ...C4_GATE, c4RefNeeded: true };
export const C4_WHISTLE = { ...C4_REF, c4Whistle: true, c4BallWanted: true, 'once:c4BallTold': true };
export const C4_MARBLE = { ...C4_WHISTLE, c4MarbleIn: true };
export const C4_GOAL = { ...C4_MARBLE, c4FinalPlayed: true, c4Goal: true };
export const C4_WON = { ...C4_GOAL, c4MatchWon: true };
export const C4_KNOWS = { ...C4_WON, c4CodeOn: true, c4GrandmaSaw: true, c4GrandmaKnows: true, 'once:c4Slide': true };
export const C4_JOBS = { ...C4_KNOWS, c4Jobs: true, c4Table: true, c4Chair: true, c4Napkins: true };
export const C4_GROWN = { ...C4_JOBS, c4Grown: true };
export const C4_END = { ...C4_GROWN, c4Present: true, c4BookShown: true, chapter4Done: true };

/** Every chapter-4 once key switched back on (a test that wants a scene's
 *  intro or gag spreads it over the scene's flags). */
export const C4_FRESH: Record<string, boolean> = Object.fromEntries(C4_ONCE_KEYS.map((k) => [`once:${k}`, false]));

/** Every chapter-5 once key switched back on. */
export const C5_FRESH: Record<string, boolean> = Object.fromEntries(C5_ONCE_KEYS.map((k) => [`once:${k}`, false]));

/** Where the dev scenes put the members (spec §9.5): the parking spots, and
 *  the chapter-4 entry points not every room has yet (a scene gives them as a
 *  `pos` with the entry's facing, so a jump never depends on a room's
 *  entries list). */
const AT = {
  kitBedroom: { x: 600, y: 440 },
  kitKitchen: { x: 525, y: 425 },
  peanutBedroom: { x: 330, y: 436 },
  peanutKitchen: { x: 440, y: 436 },
  sevenBedroom: { x: 500, y: 436 },
  /** LEAF_FOOT, Seven's kitchen spot. */
  sevenKitchen: { x: 645, y: 440 },
  sevenTown: { x: 940, y: 410 },
  /** The bedroom's `desk` entry (facing up). */
  desk: { x: 470, y: 400 },
  /** The bedroom's `underbed` entry (facing down). */
  bedGap: { x: 150, y: 420 },
  /** HOLE_SPOT, at the bedroom's mouse hole. */
  holeSpot: { x: 308, y: 352 },
  /** Under the bed: beside the mouse hole (S17, S18; the room's BY_HOLE). */
  underHole: { x: 745, y: 330 },
  underMid: { x: 480, y: 380 },
  /** UNDER, under the kitchen's leaf. */
  under: { x: 690, y: 372 },
  /** The roof's STAND.aside, beside the tomato pots. */
  roofAside: { x: 278, y: 432 },
} as const;

const KIT = 'player';
const PEANUT = 'peanut';
const SEVEN = 'numberseven';
/** Kit's usual chapter-4 things. */
const I4K = ['phone', 'peanuts'];

/** One chapter-4 picker row: `flags` on top of `BASE`, and the exact party
 *  (its `room` is the active member's). A flag missing from BASE throws. */
function c4Scene(
  id: string,
  label: string,
  flags: Record<string, unknown>,
  active: string,
  members: DevPartyMember[]
): DevScene {
  for (const k of Object.keys(flags)) {
    if (!(k in BASE)) throw new Error(`dev scene "${id}": flag "${k}" is missing from BASE in src/english/dev.ts`);
  }
  const lead = members.find((m) => m.id === active);
  if (!lead) throw new Error(`dev scene "${id}": the active member "${active}" is not in its party`);
  return { id, label, room: lead.room, flags: { ...BASE, ...flags }, party: party4(active, members) };
}

const kitBed = (items: string[] = I4K): DevPartyMember => ({ id: KIT, room: 'bedroom', pos: AT.kitBedroom, facing: 'down', items });
const kitHatch = (items: string[] = I4K): DevPartyMember => ({ id: KIT, room: 'attic', entry: 'hatch', items });
const kitKitchen = (items: string[] = I4K): DevPartyMember => ({ id: KIT, room: 'kitchen', pos: AT.kitKitchen, facing: 'down', items });
const peanutBed = (items: string[] = []): DevPartyMember => ({ id: PEANUT, room: 'bedroom', pos: AT.peanutBedroom, facing: 'right', items });
const peanutKitchen = (items: string[] = []): DevPartyMember => ({ id: PEANUT, room: 'kitchen', pos: AT.peanutKitchen, facing: 'right', items });
const sevenTown = (): DevPartyMember => ({ id: SEVEN, room: 'mousetown', pos: AT.sevenTown, facing: 'left' });
const sevenKitchen = (items: string[] = []): DevPartyMember => ({ id: SEVEN, room: 'kitchen', pos: AT.sevenKitchen, facing: 'right', items });

// ---- chapter 5 (chapter5-spec.md §4.1, §9.4) ----

/** Chapter 5's chain of story states: each includes the one before, and says
 *  which pair has changed minds there. */
export const C5 = { ...C4_END, c5Started: true };
export const C5_SWAPPED = { ...C5, c5Swapped: true, c5Swap: 'twigg' };
export const C5_BUS = { ...C5_SWAPPED, c5Rule: true, c5KitchenAsleep: true };
export const C5_BOARD = { ...C5_BUS, c5Board: true };
export const C5_DRAWER = { ...C5_BOARD, c5Drawer: true };
export const C5_SIGNED = { ...C5_DRAWER, c5Signed: true, c5Swap: false };
export const C5_REFUSED = { ...C5_SIGNED, c5Refused: true };
export const C5_ASKED = { ...C5_REFUSED, c5GuardAsked: true };
export const C5_LESSONS = { ...C5_ASKED, c5Lesson1: true, c5Lesson2: true, c5Lesson3: true };
export const C5_IN = { ...C5_LESSONS, c5In: true };
export const C5_DAD = { ...C5_IN, c5DadSwap: true, c5Swap: 'dad' };
/** The clock room before the mice have told: D4 and D5b still to come. */
const C5_CLOCK_FRESH = { 'once:c5Squeaks': false, 'once:c5LeverTold': false };
export const C5_MICE = { ...C5_DAD, c5MiceTold: true };
export const C5_TOLD = { ...C5_MICE, c5Told: true, c5Swap: false };
export const C5_LEVER = { ...C5_TOLD, c5LeverDone: true };
export const C5_NOSE = { ...C5_LEVER, c5NoseSeen: true };
export const C5_SNIFFED = { ...C5_NOSE, c5Sniffed: true };
export const C5_CAPSULE = { ...C5_SNIFFED, c5CapsuleOut: true };
export const C5_SNEEZED = { ...C5_CAPSULE, c5Sneezed: true };
export const C5_DOWN = { ...C5_SNEEZED, c5CapsuleDown: true };
export const C5_MUM = { ...C5_DOWN, c5Mum: true };
export const C5_KIT = { ...C5_MUM, c5KitSwap: true, c5Swap: 'kit' };
export const C5_FRIEND = { ...C5_KIT, c5Friend: true };
export const C5_BACK = { ...C5_FRIEND, c5Back: true, c5Swap: false };
export const C5_SCARF = { ...C5_BACK, c5Scarf: true, scarfOn: false };
export const C5_GOODBYE = { ...C5_SCARF, c5Goodbye: true };
export const C5_END = { ...C5_GOODBYE, chapter5Done: true };

const TWIGG = 'twigg';
const DAD = 'dad';

/** Where the chapter-5 scenes put the members: `C5_PARK` of c5.ts by room
 *  (a copy: this file imports no chapter module). */
const AT5: Record<string, Record<string, { x: number; y: number }>> = {
  kitchen: { [KIT]: { x: 525, y: 425 }, [PEANUT]: { x: 440, y: 436 }, [TWIGG]: { x: 838, y: 425 } },
  classroom: { [KIT]: { x: 430, y: 434 }, [PEANUT]: { x: 236, y: 434 }, [TWIGG]: { x: 748, y: 396 } },
  square: { [KIT]: { x: 344, y: 424 }, [PEANUT]: { x: 280, y: 436 }, [TWIGG]: { x: 466, y: 414 } },
  clockroom: { [KIT]: { x: 460, y: 420 }, [PEANUT]: { x: 560, y: 432 }, [DAD]: { x: 850, y: 404 }, [SEVEN]: { x: 380, y: 434 } },
  canal: { [KIT]: { x: 648, y: 415 }, [PEANUT]: { x: 730, y: 425 } },
  bedroom: { [KIT]: { x: 600, y: 440 } },
};
const at5 = (id: string, room: string, items: string[] = []): DevPartyMember => ({ id, room, pos: AT5[room][id], facing: 'down', items });

/** The chapter-5 scenes of spec §9.4, in story order (`index.ts` registers
 *  them). Each has the exact party and items of its state (§1.4, §3). */
export const C5_DEV_SCENES: DevScene[] = [
  c4Scene('c5-kitchen', 'C5 · kitchen: Tuesday morning', { ...C5, ...C5_FRESH }, KIT, [at5(KIT, 'kitchen')]),
  c4Scene('c5-kitchen-swapped', 'C5 · kitchen: Mrs Twigg is an elephant', { ...C5_SWAPPED, ...C5_FRESH }, KIT, [at5(KIT, 'kitchen'), at5(PEANUT, 'kitchen'), at5(TWIGG, 'kitchen')]),
  c4Scene('c5-class', 'C5 · classroom: a locked drawer', C5_BUS, KIT, [at5(KIT, 'classroom', ['duster']), at5(PEANUT, 'classroom'), at5(TWIGG, 'classroom')]),
  c4Scene('c5-class-drawer', 'C5 · classroom: the ticket (chalk dust)', C5_DRAWER, KIT, [at5(KIT, 'classroom', ['duster', 'ticket']), at5(PEANUT, 'classroom'), at5(TWIGG, 'classroom')]),
  c4Scene('c5-square-new', 'C5 · Big Ben: the class arrives', { ...C5_SIGNED, 'once:c5Square': false, 'once:c5SquareSwap': false, 'once:c5CuckooJob': false }, KIT, [at5(KIT, 'square', ['duster', 'ticket', 'pointer5']), at5(PEANUT, 'square'), at5(TWIGG, 'square')]),
  c4Scene('c5-square', 'C5 · Big Ben: Mrs Twigg says no', { ...C5_REFUSED, 'once:c5SquareSwap': false, 'once:c5CuckooJob': false }, KIT, [at5(KIT, 'square', ['duster', 'ticket', 'pointer5']), at5(PEANUT, 'square'), at5(TWIGG, 'square')]),
  c4Scene('c5-square-swapped', 'C5 · Big Ben: Peanut is the teacher', { ...C5_REFUSED, c5Swap: 'twigg' }, KIT, [at5(KIT, 'square', ['duster', 'ticket', 'pointer5']), at5(PEANUT, 'square'), at5(TWIGG, 'square')]),
  c4Scene('c5-lessons', 'C5 · Big Ben: all three lessons', C5_LESSONS, KIT, [at5(KIT, 'square', ['duster', 'ticket', 'pointer5']), at5(PEANUT, 'square'), at5(TWIGG, 'square')]),
  c4Scene('c5-square-in', 'C5 · Big Ben: the tower door is open', { ...C5_IN, c5Swap: 'twigg' }, KIT, [at5(KIT, 'square', ['duster', 'ticket', 'pointer5']), at5(PEANUT, 'square'), at5(TWIGG, 'square')]),
  c4Scene('c5-clock-up', 'C5 · clock: Where am I?', { ...C5_IN, c5Swap: 'twigg', 'once:c5UpHere': false }, KIT, [at5(KIT, 'clockroom', ['duster', 'pointer5'])]),
  c4Scene('c5-clock', 'C5 · clock: the mice only talk about football', { ...C5_DAD, ...C5_CLOCK_FRESH, c5Swap: false }, KIT, [at5(KIT, 'clockroom', ['duster', 'pointer5']), at5(DAD, 'clockroom'), at5(SEVEN, 'clockroom')]),
  c4Scene('c5-clock-swapped', 'C5 · clock: Dad is a mouse', { ...C5_DAD, ...C5_CLOCK_FRESH }, KIT, [at5(KIT, 'clockroom', ['duster', 'pointer5']), at5(DAD, 'clockroom'), at5(SEVEN, 'clockroom')]),
  c4Scene('c5-lever', 'C5 · clock: the lever', C5_TOLD, KIT, [at5(KIT, 'clockroom', ['duster', 'pointer5']), at5(DAD, 'clockroom'), at5(SEVEN, 'clockroom', ['cheese5'])]),
  c4Scene('c5-clock-open', 'C5 · clock: the window is open', C5_LEVER, KIT, [at5(KIT, 'clockroom', ['duster']), at5(PEANUT, 'square')]),
  c4Scene('c5-sniff', 'C5 · Big Ben: the nose in the square', C5_NOSE, PEANUT, [at5(KIT, 'clockroom', ['duster']), at5(PEANUT, 'square')]),
  c4Scene('c5-nose', 'C5 · clock: the big nose', C5_SNIFFED, PEANUT, [at5(KIT, 'clockroom', ['duster']), at5(PEANUT, 'clockroom')]),
  c4Scene('c5-sneeze', 'C5 · Big Ben: the last sneeze', C5_CAPSULE, KIT, [at5(KIT, 'square', ['duster', 'capsule5']), at5(PEANUT, 'square')]),
  c4Scene('c5-evening', 'C5 · canal: evening, everybody is there', { ...C5_SNEEZED, 'once:c5Canal': false, 'once:c5MumAsks': false }, KIT, [at5(KIT, 'canal', ['duster', 'capsule5']), at5(PEANUT, 'canal')]),
  c4Scene('c5-canal', 'C5 · canal: the last capsule', { ...C5_SNEEZED, 'once:c5MumAsks': false }, KIT, [at5(KIT, 'canal', ['duster', 'capsule5']), at5(PEANUT, 'canal')]),
  c4Scene('c5-mum', "C5 · canal: Peanut's mum", C5_MUM, KIT, [at5(KIT, 'canal', ['duster']), at5(PEANUT, 'canal')]),
  c4Scene('c5-kit-swapped', 'C5 · canal: Kit is Peanut', C5_KIT, PEANUT, [{ ...at5(KIT, 'canal', ['duster']), pos: { x: 572, y: 410 } }, at5(PEANUT, 'canal')]),
  c4Scene('c5-scarf', 'C5 · canal: something from Kit', C5_BACK, KIT, [at5(KIT, 'canal', ['duster', 'scarf5'])]),
  c4Scene('c5-goodbye', 'C5 · canal: the last word', C5_SCARF, KIT, [at5(KIT, 'canal', ['duster'])]),
  c4Scene('c5-water', 'C5 · canal: the boat has gone', C5_GOODBYE, KIT, [{ ...at5(KIT, 'canal'), pos: { x: 782, y: 410 } }]),
  c4Scene('c5-monday', 'C5 · classroom: the next Monday', C5_GOODBYE, KIT, [{ ...at5(KIT, 'classroom'), pos: { x: 206, y: 424 } }]),
  c4Scene('c5-end', 'C5 · bedroom: the end', C5_END, KIT, [at5(KIT, 'bedroom')]),
];

/** The 24 chapter-4 scenes of spec §9.5, in story order (`index.ts`
 *  registers them after the room modules' scenes). */
export const C4_DEV_SCENES: DevScene[] = [
  // Kit beside Grandma's tomato pots: the roof puts her there on any jump
  // to its `window` entry (spec §9.5 "its entry"), so the scene names the spot.
  // Chapter 4's once keys are fresh here and in the next scene, as at the end
  // of chapter 3: whoever plays on from there gets the tutorial.
  c4Scene('c4-seam', "C4 · roof: chapter 3's end", { ...CH3_DONE, ...C4_FRESH }, KIT, [{ id: KIT, room: 'roof', pos: AT.roofAside, facing: 'right', items: I3END }]),
  c4Scene('c4-parcel', 'C4 · bedroom: the parcel', { ...C4, ...C4_FRESH }, KIT, [
    { id: KIT, room: 'bedroom', pos: AT.desk, facing: 'up', items: ['phone', 'peanut', 'peanuts'] },
  ]),
  c4Scene('c4-lost', 'C4 · bedroom: Grandpa is lost', C4_LOST, KIT, [kitBed(['peanut', 'peanuts'])]),
  c4Scene('c4-dark', 'C4 · under the bed: dark', C4_FREE, PEANUT, [
    kitBed(['peanuts']),
    { id: PEANUT, room: 'underbed', entry: 'front', items: [] },
  ]),
  c4Scene('c4-light', 'C4 · under the bed: the lamp is on', C4_LIGHT, PEANUT, [
    kitBed(['peanuts']),
    { id: PEANUT, room: 'underbed', entry: 'front', items: [] },
  ]),
  c4Scene('c4-plan', 'C4 · bedroom: Peanut brings Grandpa (S8 plays)', C4_FOUND, PEANUT, [
    kitBed(['peanuts']),
    { id: PEANUT, room: 'bedroom', pos: AT.bedGap, facing: 'down', items: ['phone'] },
  ]),
  c4Scene('c4-phone', 'C4 · under the bed: give the phone back', C4_PLAN, PEANUT, [
    kitBed(['peanuts']),
    { id: PEANUT, room: 'underbed', pos: AT.underMid, facing: 'up', items: ['phone', 'marble'] },
  ]),
  c4Scene('c4-tin', 'C4 · attic: the empty tin', C4_PLAN, KIT, [kitHatch(), peanutBed(['marble'])]),
  c4Scene('c4-call', 'C4 · attic: call Wanda', C4_SIGN, KIT, [kitHatch(), peanutBed(['marble'])]),
  c4Scene('c4-arrive', 'C4 · attic: Wanda is coming (S13 plays)', { ...C4_SIGN, c4WandaCalled: true }, KIT, [
    kitHatch(),
    peanutBed(['marble']),
  ]),
  c4Scene('c4-gate', 'C4 · Mouse Town: the gate', C4_SEVEN, SEVEN, [
    kitHatch(),
    peanutBed(['marble']),
    { id: SEVEN, room: 'mousetown', entry: 'attic', items: [] },
  ]),
  c4Scene('c4-shadow', 'C4 · bedroom: the giant shadow (S33 plays)', { ...C4_SEVEN, 'once:c4Shadow': false }, SEVEN, [
    kitBed(),
    peanutBed(['marble']),
    { id: SEVEN, room: 'bedroom', pos: AT.holeSpot, facing: 'right', items: [] },
  ]),
  c4Scene('c4-scrum', 'C4 · Mouse Town: no referee', C4_REF, SEVEN, [kitHatch(), peanutBed(['marble']), sevenTown()]),
  c4Scene('c4-referee', 'C4 · under the bed: toot into the hole', C4_REF, PEANUT, [
    kitBed(),
    { id: PEANUT, room: 'underbed', pos: AT.underHole, facing: 'right', items: ['marble'] },
    sevenTown(),
  ]),
  c4Scene('c4-marble', 'C4 · under the bed: roll the marble in', C4_WHISTLE, PEANUT, [
    kitBed(),
    { id: PEANUT, room: 'underbed', pos: AT.underHole, facing: 'right', items: ['marble'] },
    sevenTown(),
  ]),
  // Peanut back on the underbed's parking spot (its `front` entry): at the
  // hole he would cover it, and Seven's way to Mouse Town is through it (§4.5).
  c4Scene('c4-final', 'C4 · Mouse Town: the final', C4_MARBLE, SEVEN, [
    kitBed(),
    { id: PEANUT, room: 'underbed', entry: 'front', items: [] },
    sevenTown(),
  ]),
  c4Scene('c4-prize', 'C4 · Mouse Town: the prize', C4_GOAL, SEVEN, [
    kitBed(),
    { id: PEANUT, room: 'underbed', entry: 'front', items: [] },
    sevenTown(),
  ]),
  c4Scene('c4-handover', 'C4 · bedroom: the capsule to Grandpa', C4_WON, SEVEN, [
    kitBed(),
    peanutBed(),
    { id: SEVEN, room: 'bedroom', pos: AT.sevenBedroom, facing: 'left', items: ['xxl'] },
  ]),
  c4Scene('c4-grandma', 'C4 · kitchen: the toot code', { ...C4_PLAN, 'once:c4Slide': true }, PEANUT, [
    kitBed(),
    peanutKitchen(['marble']),
  ]),
  c4Scene('c4-jobs', "C4 · kitchen: Grandma's jobs (S31 plays)", C4_KNOWS, KIT, [
    { id: KIT, room: 'kitchen', entry: 'stairs', items: I4K },
    peanutKitchen(['xxl']),
    sevenKitchen(),
  ]),
  c4Scene('c4-bald', 'C4 · kitchen: big bald (S32 plays)', { ...C4_JOBS, 'once:wordBald': false }, KIT, [
    kitKitchen(),
    peanutKitchen(['xxl']),
    sevenKitchen(),
  ]),
  // Peanut stands under the leaf: `c4UnderLeaf` mirrors it (spec §9.9; c4Enter would set it).
  c4Scene('c4-drop', 'C4 · kitchen: ONE drop (climb!)', { ...C4_JOBS, c4UnderLeaf: true }, SEVEN, [
    kitKitchen(),
    { id: PEANUT, room: 'kitchen', pos: AT.under, facing: 'left', items: ['xxl'] },
    sevenKitchen(),
  ]),
  c4Scene('c4-present', 'C4 · kitchen: the present (F2a plays)', C4_GROWN, KIT, [kitKitchen(), peanutKitchen(), sevenKitchen()]),
  // Chapter 5's once keys are fresh here: the stairs door starts it.
  c4Scene('c4-end', 'C4 · kitchen: after the end', { ...C4_END, ...C5_FRESH }, KIT, [kitKitchen(), peanutKitchen(), sevenKitchen()]),
];
