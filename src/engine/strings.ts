import type { VerbId } from './types';

/**
 * Every piece of text the engine itself puts on screen — verb labels, the
 * sentence line, fallback responses, the title menu, the options panel — so
 * a game can ship in any language. A game overrides any subset through
 * `GameContent.strings`; anything left out stays English.
 */
export interface UIStrings {
  verbs: Record<VerbId, string>;
  /** Sentence line while an item is in hand: "Use battery with …". */
  useWith: (item: string) => string;
  giveTo: (item: string) => string;
  /** Sentence line with no verb selected. */
  walkTo: string;
  /** Player one-liners when a hotspot has no handler for the verb. */
  defaultResponses: Record<VerbId, string>;
  /** Walking to a hotspot found no path. */
  cantReach: string;
  /** Item used on / given to a hotspot without a matching handler. */
  noEffect: string;
  notWanted: string;
  /** Two inventory items without a combine handler. */
  noCombine: string;
  /** Looking at an item that has no lookAt line. */
  itemLook: (item: string) => string;
  /** Toasts. */
  pickedUp: (item: string) => string;
  gaveTo: (item: string, char: string) => string;
  /** "Director's commentary" narration of a room's `features`. */
  commentary: (features: string[]) => string;
  loading: string;

  // Title screen
  newGame: string;
  continueGame: string;
  /** The way back to the page all games are picked on (only with engine.toAllGames). */
  allGames: string;
  /** Asked on the title before a new game when there is a save (its answers: `yes`, `no`). */
  confirmNewGame: string;
  tagline: string;

  // Options panel, save slots, hotkey toasts
  options: string;
  master: string;
  music: string;
  soundFx: string;
  textSpeed: string;
  /** The text speed slider's label at its left stop, where text waits for a
   *  click (engine.holdLines) — short, it sits left of the slider. */
  textSpeedHold: string;
  soundState: (muted: boolean) => string;
  soundToast: (muted: boolean) => string;
  commentaryState: (on: boolean) => string;
  commentaryToast: (on: boolean) => string;
  /** The easy/normal mode switch (only shown when the game offers it). */
  difficultyState: (easy: boolean) => string;
  difficultyToast: (easy: boolean) => string;
  /** The translation switch (only shown when the game offers glosses). */
  glossState: (on: boolean) => string;
  glossToast: (on: boolean) => string;
  /** Shown when the text speed slider enters (on) or leaves its left stop,
   *  where text waits for a click (engine.holdLines). */
  holdToast: (on: boolean) => string;
  saves: string;
  /** Developer scene picker (`?dev`): its button and its title. */
  devButton: string;
  devTitle: string;
  close: string;
  save: string;
  load: string;
  yes: string;
  no: string;
  /** Labels of the save slots: quick, the manual ones, auto. */
  slotLabels: string[];
  emptySlot: string;
  confirmOverwrite: string;
  confirmDelete: string;
  savedTo: (slot: string) => string;
  loaded: (slot: string) => string;
  deleted: (slot: string) => string;
  saveFailed: string;
  loadFailed: string;
  slotEmpty: string;
  quickSaved: string;
  /** Saving/loading refused while a cutscene or dialog is running. */
  notNow: string;
  quickLoaded: string;
  noQuickSave: string;
  /** BCP 47 locale for save timestamps (undefined = the browser's). */
  locale?: string;
  /** Pager under dialog choices that don't fit on one page. */
  moreChoices: (page: number, pages: number) => string;
}

export const DEFAULT_STRINGS: UIStrings = {
  verbs: {
    give: 'Give',
    pickup: 'Pick up',
    use: 'Use',
    open: 'Open',
    lookat: 'Look at',
    push: 'Push',
    close: 'Close',
    talkto: 'Talk to',
    pull: 'Pull',
  },
  useWith: (item) => `Use ${item} with`,
  giveTo: (item) => `Give ${item} to`,
  walkTo: 'Walk to',
  defaultResponses: {
    give: "I'd rather hang on to it.",
    pickup: "I don't need that.",
    use: "I can't use that.",
    open: "It doesn't open.",
    lookat: "There's nothing special about it.",
    push: "It won't budge.",
    close: "It isn't open.",
    talkto: "It doesn't seem very talkative.",
    pull: 'Nope. Not moving.',
  },
  cantReach: "I can't get over there.",
  noEffect: "That doesn't seem to work.",
  notWanted: "I don't think that's wanted here.",
  noCombine: "Those don't go together.",
  itemLook: (item) => `It's ${item}.`,
  pickedUp: (item) => `Picked up: ${item}`,
  gaveTo: (item, char) => `Gave ${item} to ${char}.`,
  commentary: (features) => `(Commentary — this room shows off: ${features.join('; ')}.)`,
  loading: 'Loading…',

  newGame: '> NEW GAME <',
  continueGame: 'CONTINUE',
  allGames: '< ALL GAMES',
  confirmNewGame: 'Start a new game?\nIt takes the place of the automatic save.',
  tagline: 'a Phaser 4 point-and-click adventure engine',

  options: 'OPTIONS',
  master: 'Master',
  music: 'Music',
  soundFx: 'Sound FX',
  textSpeed: 'Text speed',
  textSpeedHold: 'Text: on click',
  soundState: (muted) => (muted ? 'Sound: OFF  (click to unmute)' : 'Sound: ON  (click to mute)'),
  soundToast: (muted) => (muted ? 'Sound off' : 'Sound on'),
  commentaryState: (on) => `Director's commentary: ${on ? 'ON' : 'OFF'}  (F2)`,
  commentaryToast: (on) => `Director's commentary ${on ? 'on' : 'off'}`,
  difficultyState: (easy) => `Mode: ${easy ? 'EASY (more hints)' : 'NORMAL'}  (click to change)`,
  difficultyToast: (easy) => (easy ? 'Easy mode: more hints' : 'Normal mode'),
  glossState: (on) => `Translation: ${on ? 'ON' : 'OFF'}  (G)`,
  glossToast: (on) => (on ? 'Translation on' : 'Translation off'),
  holdToast: (on) => (on ? 'Text waits for a click' : 'Text goes on by itself'),
  saves: '— SAVES —',
  devButton: 'DEV',
  devTitle: 'JUMP TO SCENE  (F4)',
  close: 'Close',
  save: 'Save',
  load: 'Load',
  yes: 'Yes',
  no: 'No',
  slotLabels: ['QUICK', 'SLOT 1', 'SLOT 2', 'SLOT 3', 'AUTO'],
  emptySlot: '— empty —',
  confirmOverwrite: 'Overwrite this save?',
  confirmDelete: 'Delete this save?',
  savedTo: (slot) => `Saved to ${slot}.`,
  loaded: (slot) => `Loaded ${slot}.`,
  deleted: (slot) => `Deleted ${slot}.`,
  saveFailed: 'Save failed.',
  loadFailed: 'Load failed.',
  slotEmpty: 'That slot is empty.',
  quickSaved: 'Quick-saved.',
  notNow: 'Not now — let the scene finish first.',
  quickLoaded: 'Quick save loaded.',
  noQuickSave: 'No quick save.',
  moreChoices: (page, pages) => `▾ More choices  (${page}/${pages})`,
};
