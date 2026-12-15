import type { DevScene } from '../engine/types';

/**
 * Jump targets for the developer scene picker (`?dev`; F4 or the DEV button,
 * `?dev=<id>` starts right in a scene). Each room module lists its own scenes
 * with `devScene()`.
 *
 * Every scene starts from `BASE`: all story flags of both chapters, switched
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
};

/** One picker row: `flags` on top of `BASE`. */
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
  return { id, label, room, entry, flags: { ...BASE, ...flags }, items };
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

/** Item lists of the chapter-2 scenes (dev jumps only add items, never remove them). */
export const I1 = ['phone', 'peanuts'];
export const I2 = [...I1, 'pointer'];
export const I3 = [...I2, 'smallagain'];
export const I4 = [...I2, 'peanutcapsule'];
export const IEND = [...I1, 'peanut'];
