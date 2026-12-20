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

export const BASE: Record<string, unknown> = {
  // Room intros: seen (a scene that shows an intro switches its key back off).
  'once:intro': true,
  'once:kitchenIntro': true,
  'once:canteenIntro': true,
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
