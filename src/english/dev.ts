import type { DevScene } from '../engine/types';

/**
 * Jump targets for the developer scene picker (`?dev`; F4 or the DEV button,
 * `?dev=<id>` starts right in a scene). Each room module lists its own scenes
 * with `devScene()`.
 *
 * Every scene starts from `BASE`: all story flags of the chapter, switched
 * off, and the room intros already seen. A scene then turns on what it shows,
 * so it looks the same whatever was jumped to before.
 */
export const BASE: Record<string, unknown> = {
  // Room intros: seen (a scene that shows an intro switches its key back off).
  'once:intro': true,
  'once:kitchenIntro': true,
  'once:peanutEscape': true,
  'once:canteenIntro': true,
  'once:classroomIntro': true,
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
