import Phaser from 'phaser';
import { GameState, type SaveData } from './GameState';
import type {
  ActorDef,
  AssetManifest,
  DevScene,
  DialogDef,
  Facing,
  ItemDef,
  RoomDef,
  ScriptOrLine,
  UITheme,
  VerbId,
} from './types';
import { runDialog } from './DialogRunner';
import { audio, type MusicTrack } from './Audio';
import { DEFAULT_STRINGS, type UIStrings } from './strings';
import { ScriptContext } from './ScriptContext';
import type { RoomScene } from './RoomScene';
import type { UIScene } from './UIScene';

export interface GameContent {
  /** Namespaces this game's save slots in localStorage, so several games
   *  can share one origin (omit for the legacy un-namespaced slots). */
  id?: string;
  rooms: Record<string, RoomDef>;
  items: Record<string, ItemDef>;
  actors: Record<string, ActorDef>;
  dialogs: Record<string, DialogDef>;
  /** Optional images/spritesheets/animations to preload before the game runs. */
  assets?: AssetManifest;
  /** The starting (and, for single-character games, only) player character. */
  playerId: string;
  /** Optional initial switchable party (defaults to just [playerId]).
   *  Characters can also join at runtime via ctx.addToParty(). */
  party?: string[];
  /** Optional per-character start locations for party members other than the
   *  starting one (room + named entry). */
  charStarts?: Record<string, { room: string; entry: string }>;
  startRoom: string;
  startEntry: string;
  /** Items the starting character carries from the very beginning. */
  startItems?: string[];
  /** Optional look for the built-in UI (font, panel art, colours). */
  theme?: Partial<UITheme>;
  /** Optional procedural music tracks, played by key (RoomDef.music,
   *  ctx.playMusic) like the built-in ones. */
  music?: Record<string, MusicTrack>;
  /** Optional translations of the engine's own UI text (verbs, sentence
   *  line, fallback lines, menus). Omitted fields stay English. */
  strings?: Partial<UIStrings>;
  /** Offer an easy mode (more hints) in the options menu. Scripts read the
   *  player's choice as `ctx.easyMode`; the default is the normal mode. */
  easyMode?: boolean;
  /** Forgiving item handling. "Use" + an inventory item always takes the
   *  item in hand ("Use X with …") even when the item has a `use` of its own
   *  — a second click on the item in hand runs that (items marked `useNow`
   *  keep running it at once); and a hotspot that only
   *  answers to "give X" answers to "use X with" the same way (and vice
   *  versa). Off by default: then "Use" + an item with its own `use` runs it
   *  at once, and use/give are strictly separate. */
  forgivingItems?: boolean;
  /** Blank the sentence line, and light no verb or item slot, while a scene
   *  runs that the player only watches (`busy`, but not the interruptible
   *  walk to a hotspot): the command it showed is being carried out, and a
   *  click now only skips a line. Off by default: the line keeps showing the
   *  last command. */
  blankSentenceInScenes?: boolean;
  /** Jump targets for the developer scene picker (`?dev` in the URL): rooms,
   *  and rooms in a particular story state. Omitted, the picker lists every
   *  room once. */
  devScenes?: DevScene[];
  /** Called when the player clicks the portrait of the character they
   *  already control (when a click may act), with that character's id — a
   *  good place for "what now?". Run like an item look: input locked until
   *  it is done. Without it, such a click does nothing. */
  onPortraitClick?: (ctx: ScriptContext, id: string) => Promise<void>;
  /** Translations for a language-learning game ("glosses"): the game is
   *  written in the language to learn, and the player can switch on a
   *  translation into their own language (an on-screen button, a row in the
   *  options, the G key; off by default, remembered per game). The engine
   *  then asks `lookup` for every text it shows — speech, hotspot and item
   *  names, verbs, the sentence line, dialog choices, toasts, title cards —
   *  and shows the answer under or beside it in a smaller, quieter style. */
  gloss?: {
    /** The translation of `text`, or undefined if there is none. Return the
     *  text itself for words that stay the same (names). */
    lookup: (text: string) => string | undefined;
    /** Label of the on-screen toggle button, e.g. 'DE'. */
    button: string;
  };
  /** How slowly this game's players read: a multiplier on how long speech
   *  lines stay up (default 1, the engine's own timing). It stretches the
   *  time per character of the line and the length caps fully, and by its
   *  square root the time for the line's translation (the player's own
   *  language, read faster) and the floor for very short lines (so "Hi!"
   *  isn't up for ages); the text speed slider still applies on top
   *  (Engine.lineTime). Toasts stay up `readingPace` times as long (above 1 a
   *  long one as long as a line of its length, up to 12 s:
   *  Engine.toastTime), timed title cards at least as long as their text
   *  takes to read; the speaker's mouth keeps the engine's own timing. A game for beginners in
   *  a foreign language (the English game: 3) sets it above 1. */
  readingPace?: number;
}

/** Several games built into one page: the title screen shows a picker, and
 *  picking another game calls `select` (e.g. reload with `?game=<id>`). */
export interface GameLauncher {
  current: string;
  games: Array<{ id: string; label: string }>;
  select: (id: string) => void;
}

/** The engine's own UI look, used for anything a game's theme leaves out. */
export const DEFAULT_THEME: UITheme = {
  font: 'Verdana, Arial, sans-serif',
  verb: '#8f7fd4',
  verbHover: '#ffe066',
  verbSelected: '#7dff7a',
  sentence: '#c9f0ff',
};

const LEGACY_SAVE_KEY = 'pnc-adventure-save';
const SAVE_PREFIX = 'pnc-save-';
/** Slot 0 is the quick slot (F5/F9); the last is the autosave (labels:
 *  UIStrings.slotLabels). */
export const SAVE_SLOTS = 5;
export const AUTO_SLOT = 4;
const TEXT_SPEED_KEY = 'pnc-text-speed';
/** Set ('1') while the text speed is at the slider's left stop (text waits
 *  for a click); TEXT_SPEED_KEY then keeps HOLD_STOP. A key of its own: a
 *  text speed of 0 stored before the stop existed (the old slider dragged
 *  all the way left) means the slowest timed speed, not the stop. */
const TEXT_HOLD_KEY = 'pnc-text-hold';
/** The text speed slider's left stop: a speed below this snaps to 0, which
 *  means "text waits for a click" (about 6% of the track). */
export const HOLD_STOP = 0.06;
/** A click (or a skip key) this soon after a line appeared doesn't skip it:
 *  the second click of a double-click, or one meant for the line before,
 *  would skip a line nobody has read (Engine.canClickSkip). Nor does a click
 *  this soon after what it would act on has only just come up act
 *  (Engine.clickMayAct). */
const CLICK_SKIP_GRACE_MS = 300;
/** A click on dialog choices this soon after one refused there is part of a
 *  burst (a player hammering through the lines, a double-click) and refused
 *  too (Engine.clickHeldBack). A deliberate second click comes later. */
const CLICK_BURST_MS = 200;
/** The longest a toast stays up (Engine.toastTime). */
const TOAST_MAX_MS = 12000;
const COMMENTARY_KEY = 'pnc-commentary';
const EASY_KEY = 'pnc-easy-';
const GLOSS_KEY = 'pnc-gloss-';

interface SaveFile {
  v: 1;
  when: number;
  room: string;
  data: SaveData;
}

/**
 * Global engine singleton: content registries, live game state, current
 * verb/item selection, and cross-scene event wiring.
 */
export class Engine {
  state = new GameState();
  events = new Phaser.Events.EventEmitter();

  rooms: Record<string, RoomDef> = {};
  items: Record<string, ItemDef> = {};
  actors: Record<string, ActorDef> = {};
  dialogs: Record<string, DialogDef> = {};
  assets: AssetManifest = {};
  theme: UITheme = { ...DEFAULT_THEME };
  strings: UIStrings = { ...DEFAULT_STRINGS };
  /** Set when the page bundles several games (see GameLauncher). */
  launcher: GameLauncher | null = null;
  /** Save-slot key prefix (namespaced by GameContent.id). */
  private savePrefix = SAVE_PREFIX;
  /** Rooms whose lazy asset bundle has finished loading this session. */
  loadedRooms = new Set<string>();
  playerId = 'player';
  charStarts: Record<string, { room: string; entry: string }> = {};
  startRoom = '';
  startEntry = 'start';

  /** Scenes register themselves here on create(). */
  roomScene!: RoomScene;
  uiScene!: UIScene;

  /** The character the player currently controls (drives the "player" actor,
   *  ctx.player, the visible inventory, and save's live-position capture). */
  get activeChar(): string {
    return this.state.activeChar;
  }

  get party(): string[] {
    return this.state.party;
  }

  get isMultiChar(): boolean {
    return this.state.party.length > 1;
  }

  /** Reference count of concurrently running scripts/cutscenes. Overlaps are
   *  real: a door script is still finishing while the next room's onEnter
   *  cutscene already runs — a single boolean would be cleared too early. */
  private busyCount = 0;

  /** True while any script/cutscene runs; room clicks then only skip lines... */
  get busy(): boolean {
    return this.busyCount > 0;
  }

  beginBusy(): void {
    this.busyCount++;
  }

  endBusy(): void {
    this.busyCount = Math.max(0, this.busyCount - 1);
    if (this.busyCount > 0) return;
    this.skipping = false; // cutscene over: stop fast-forwarding
    this.autosaveDue = true;
    // A scene that panned the camera away and didn't hand it back: the
    // player gets it again, or it would stay put while they walk off.
    if (this.roomScene?.cameraReleased) this.roomScene.followPlayerCamera();
  }

  resetBusy(): void {
    this.busyCount = 0;
    this.roomLoads = 0;
    this.skipping = false;
  }

  /** How many of the busy count only wait for a room (whileRoomLoads). */
  private roomLoads = 0;

  /** Hold the input while a room comes in that no scene leads to: a switch, a
   *  load, a developer jump, the first room. There is nothing in it to
   *  fast-forward: Esc acts from the moment the new room's own scene runs
   *  (startSkip), or it would skip that scene before anyone saw it. */
  async whileRoomLoads(load: () => Promise<void>): Promise<void> {
    this.beginBusy();
    this.roomLoads++;
    try {
      await load();
    } finally {
      this.roomLoads = Math.max(0, this.roomLoads - 1);
      this.endBusy();
    }
  }

  /** True while fast-forwarding the current cutscene (Esc). Script primitives
   *  (say/wait/walkTo/tween/zoom) check this and complete instantly. */
  skipping = false;

  /** Script-created tweens currently in flight, so a skip can finish them. */
  /** Skippable tweens in flight, each with a function that puts its targets
   *  at their end values (Tween.complete() alone doesn't move them). */
  private activeTweens = new Map<Phaser.Tweens.Tween, () => void>();

  trackTween(t: Phaser.Tweens.Tween, finish: () => void = () => {}): void {
    this.activeTweens.set(t, finish);
  }

  untrackTween(t: Phaser.Tweens.Tween): void {
    this.activeTweens.delete(t);
  }

  /** Fast-forward the rest of the current cutscene: dismiss the showing line,
   *  finish in-flight walks/waits/tweens, and make subsequent primitives
   *  resolve instantly until the busy count returns to zero. Plain and
   *  approach walks (interruptible) and dialogs are deliberately not
   *  skippable — dialogs stop the fast-forward at their next choice. Nor is
   *  the wait for a room, with no scene running (whileRoomLoads). */
  startSkip(): void {
    if (this.busyCount <= this.roomLoads || this.interruptible || this.dialogMode || this.menuOpen) return;
    this.skipping = true;
    this.events.emit('skipLine'); // dismiss the currently showing speech
    this.events.emit('skipCutscene'); // release in-flight ctx.wait()s
    this.roomScene.finishWalks();
    for (const [t, finish] of [...this.activeTweens]) {
      try {
        finish();
        t.complete();
      } catch {
        // a tween whose target died with a room change — ignore
      }
    }
  }
  /** ...unless we're merely in the auto-walk phase, which clicks may cancel. */
  interruptible = false;
  dialogMode = false;
  /** True while dialog choices are on screen awaiting a pick. */
  choicesShowing = false;
  /** True while the options menu is open; gameplay input is blocked. */
  menuOpen = false;
  /** How many actions the player has set going with a click or a key: a
   *  walk, a verb on a hotspot or an actor, an inventory item looked at, used
   *  or combined (runScript), an item passed to or a switch to another party
   *  member. Not picking a verb or taking an item in hand (that is the
   *  selection), not skipping a line, not a dialog's choices (the
   *  interaction that opened the dialog counts). A script notes it and
   *  compares later (`ctx.playerActs`) to learn whether the player has acted
   *  in between — also when the action was over before it looked again,
   *  which polling `busy` misses. Never reset; not saved. */
  playerActs = 0;
  /** The game clock (ms): the sum of the frame times the room scene's timers
   *  (its ambients, `ctx.wait`), tweens and lines run on — Phaser's smoothed
   *  frame time, so a slow or stalled frame stretches it less than the wall
   *  clock. Counted from the first frame of the room scene; never reset, not
   *  saved (`ctx.gameTime`). */
  gameTime = 0;

  selectedVerb: VerbId | null = null;
  pendingItem: string | null = null;
  pendingItemVerb: 'use' | 'give' | null = null;

  registerContent(content: GameContent): void {
    this.rooms = content.rooms;
    this.items = content.items;
    this.actors = content.actors;
    this.dialogs = content.dialogs;
    this.assets = content.assets ?? {};
    this.theme = { ...DEFAULT_THEME, ...content.theme };
    // The game's strings over the defaults, by property descriptors rather
    // than a spread: a spread would read a getter once (a default response
    // that depends on the active character) and freeze its value. Plain
    // values come out the same either way.
    this.strings = Object.defineProperties(
      { ...DEFAULT_STRINGS },
      Object.getOwnPropertyDescriptors(content.strings ?? {})
    ) as UIStrings;
    if (content.music) audio.registerTracks(content.music);
    this.savePrefix = content.id ? `${SAVE_PREFIX}${content.id}-` : SAVE_PREFIX;
    this.playerId = content.playerId;
    this.charStarts = content.charStarts ?? {};
    this.startRoom = content.startRoom;
    this.startEntry = content.startEntry;
    this.offersEasyMode = !!content.easyMode;
    this.forgivingItems = !!content.forgivingItems;
    this.blankSentenceInScenes = !!content.blankSentenceInScenes;
    this.contentDevScenes = content.devScenes ?? null;
    this.portraitClick = content.onPortraitClick ?? null;
    this.glossLookup = content.gloss?.lookup ?? null;
    this.glossButton = content.gloss?.button ?? '';
    this.readingPace = content.readingPace && content.readingPace > 0 ? content.readingPace : 1;
    this.gameId = content.id ?? '';
    this.initParty(content.party ?? [content.playerId], content.startItems ?? []);
    // The legacy single-save key predates namespacing: it can only belong to
    // an un-namespaced game.
    if (!content.id) this.migrateLegacySave();
    this.loadPrefs();
  }

  /** Seed the live state's party at their start locations. The starting
   *  character (playerId) begins at startRoom/startEntry; others at their
   *  charStarts entry. Positions get filled in when their room first loads. */
  private initParty(party: string[], startItems: string[]): void {
    const members = party.includes(this.playerId) ? party : [this.playerId, ...party];
    this.state.activeChar = this.playerId;
    this.state.party = [];
    for (const id of members) {
      if (id === this.playerId) {
        // The starting character's room/position are filled in when the first
        // room loads — keep currentRoom '' until then (the title screen relies
        // on that to know the game hasn't started).
        this.state.ensureChar(id, { room: '', pos: null, facing: 'down', inventory: [...startItems] });
      } else {
        const start = this.charStarts[id];
        const room = start?.room ?? '';
        const entry = room ? this.rooms[room]?.entries[start?.entry ?? ''] : undefined;
        this.state.ensureChar(id, {
          room,
          pos: entry ? { x: entry.x, y: entry.y } : null,
          facing: entry?.facing ?? 'down',
          inventory: [],
        });
      }
    }
  }

  /** Add a character to the switchable party at runtime (e.g. a companion
   *  joins). If they're already an actor in the current room, their live
   *  position is captured; otherwise pass a location. Shows the switcher UI. */
  addToParty(id: string, at?: { room: string; pos: { x: number; y: number }; facing?: Facing }): void {
    if (this.state.party.includes(id)) return;
    const live = this.roomScene?.actors.get(id);
    if (at) {
      this.state.ensureChar(id, { room: at.room, pos: { ...at.pos }, facing: at.facing ?? 'down' });
    } else if (live) {
      this.state.ensureChar(id, { room: this.state.currentRoom, pos: { x: live.x, y: live.y }, facing: live.facing });
    } else {
      this.state.ensureChar(id, {});
    }
    this.events.emit('party');
  }

  /** Take a character out of the switchable party (a companion leaves). Their
   *  stored location and inventory go too: move items worth keeping first. In
   *  the current room they stay where they stand, as an ordinary actor, until
   *  the room is left. The active character can't leave (switch first), so
   *  that, like someone who isn't in the party, does nothing. */
  removeFromParty(id: string): void {
    if (id === this.state.activeChar || !this.state.party.includes(id)) return;
    this.state.removeChar(id);
    this.events.emit('party');
    this.events.emit('ui');
  }

  /** Switch player control to another party member. If they're in a different
   *  room, fades there; if co-located, just re-points control + camera.
   *  Input is held during the room change, as in a load: a second switch (or
   *  F9) under the fade would build the room for the wrong member and store
   *  it as theirs — a member stuck in a room they can't be in. */
  async switchTo(id: string): Promise<void> {
    if (id === this.state.activeChar || !this.state.party.includes(id)) return;
    if (this.busy) return;
    // Which room are we leaving? Capture BEFORE reassigning activeChar —
    // currentRoom proxies to the active character's room, so reading it after
    // the switch would always equal the target and never transition.
    const fromRoom = this.state.currentRoom;
    // Park the current character at their live position.
    const cur = this.roomScene.actors.get(this.state.activeChar);
    if (cur) {
      this.state.chars[this.state.activeChar].pos = { x: cur.x, y: cur.y };
      this.state.chars[this.state.activeChar].facing = cur.facing;
    }
    const targetRoom = this.state.chars[id].room;
    this.state.activeChar = id;
    this.clearSelection();
    if (targetRoom && targetRoom !== fromRoom) {
      await this.whileRoomLoads(() => this.roomScene.transitionTo(targetRoom));
    } else {
      this.roomScene.retargetPlayer();
    }
    this.events.emit('party');
    this.events.emit('ui');
  }

  // ---- player preferences --------------------------------------------------

  /** Text speed in [0, 1]; 0.5 is the classic timing. The default sits a
   *  little slower, so lines stay up long enough to read comfortably. 0 —
   *  the slider's left stop — means "text waits for a click" (holdLines). */
  textSpeed = 0.35;

  /** Multiplier applied to speech-line durations (fast → short). At the
   *  left stop (0) it is that of the slowest timed speed (HOLD_STOP), for the
   *  lines the stop doesn't hold. */
  get textDurationScale(): number {
    return 1.75 - 1.5 * Math.max(this.textSpeed, HOLD_STOP);
  }

  /** Set the text speed (global, remembered). Below HOLD_STOP it snaps to 0,
   *  the slider's left stop, so the stop is easy to hit with a mouse or a
   *  finger. Every change emits 'textSpeed' (the lines on screen re-time at
   *  once, also while the slider is dragged); entering or leaving the stop
   *  also emits 'holdLines' (the options panel follows). */
  setTextSpeed(v: number): void {
    const wasHolding = this.holdLines;
    const was = this.textSpeed;
    const speed = Math.max(0, Math.min(1, v));
    this.textSpeed = speed < HOLD_STOP ? 0 : speed;
    try {
      // The stop under a key of its own (see TEXT_HOLD_KEY); the speed key
      // keeps the slowest timed speed meanwhile.
      localStorage.setItem(TEXT_SPEED_KEY, String(this.holdLines ? HOLD_STOP : this.textSpeed));
      if (this.holdLines) localStorage.setItem(TEXT_HOLD_KEY, '1');
      else localStorage.removeItem(TEXT_HOLD_KEY);
    } catch {
      /* ignore */
    }
    if (this.textSpeed !== was) this.events.emit('textSpeed');
    if (this.holdLines !== wasHolding) this.events.emit('holdLines');
  }

  /** "Text waits for a click": the text speed slider at its left stop. A
   *  line said while the player can't act then stays up until it is skipped
   *  (a click, the skip keys, Esc) instead of timing out. See Actor.say. */
  get holdLines(): boolean {
    return this.textSpeed === 0;
  }

  /** GameContent.readingPace: how much longer than the engine's own timing
   *  this game's texts stay up to be read (1 = unchanged). */
  readingPace = 1;

  /** A fixed time a text is shown to be read, stretched for this game's
   *  readers (GameContent.readingPace). */
  readingTime(ms: number): number {
    return ms * this.readingPace;
  }

  /** The shortest time a toast stays up (toastTime). */
  get toastMin(): number {
    return this.readingTime(1800);
  }

  /** How long a toast stays up before it fades (UIScene.toast): toastMin, and
   *  in a game for slow readers (GameContent.readingPace above 1) as long as
   *  a line of its length (lineTime, its translation counted), at most
   *  TOAST_MAX_MS, so that it doesn't hang over the next scene. */
  toastTime(text: string, gloss: string | null): number {
    const long = this.readingPace > 1 ? Math.min(TOAST_MAX_MS, this.lineTime(text, gloss)) : 0;
    return Math.max(this.toastMin, long);
  }

  /** How long a speech line (or a title card) stays up to be read: by its
   *  length, longer while its translation shows, and longer in a game for
   *  slow readers (`pace`, GameContent.readingPace by default). The pace
   *  stretches the line's time per character and the caps fully; the
   *  translation's time per character (in the player's own language, read
   *  faster than the one they learn) and the two floors only by its square
   *  root: a very short line ("Hi!") needs time to be found more than to be
   *  read. The text speed applies on top. At pace 1 this is the engine's
   *  classic timing. */
  lineTime(text: string, gloss: string | null, pace = this.readingPace): number {
    const root = Math.sqrt(pace);
    const len = text.length * pace + (gloss ? gloss.length * 0.8 * root : 0);
    const byLength = Math.min((gloss ? 10000 : 7000) * pace, Math.max(1400 * root, len * 55));
    return Math.max(600 * root, byLength * this.textDurationScale);
  }

  /** Whether a click on the game now skips the showing line(s) instead of
   *  acting: during a dialog, or a scene that isn't the interruptible walk of
   *  an interaction (RoomScene.onPointerDown). Lines said then may wait for
   *  a click; lines said while the player has control never do, since there
   *  a click walks or acts instead. */
  get canSkipLine(): boolean {
    return this.dialogMode || (this.busy && !this.interruptible);
  }

  /** When the newest speech line appeared (performance.now(); Actor.say). */
  lastLineAt = -Infinity;

  /** Whether a click or a skip key may skip the showing line(s) now: not
   *  within CLICK_SKIP_GRACE_MS of the newest line appearing — the second
   *  click of a double-click would skip a line up for a moment. Such a click
   *  is still used up (it neither walks nor acts). The skipLine event itself
   *  and Esc's fast-forward skip at once. */
  get canClickSkip(): boolean {
    return performance.now() - this.lastLineAt >= CLICK_SKIP_GRACE_MS;
  }

  /** When what a click would act on last came up: performance.now();
   *  guardClicks. */
  private clickGuardAt = -Infinity;

  /** Note that what a click would act on has only just come up, so a click
   *  in the next CLICK_SKIP_GRACE_MS doesn't act (clickMayAct): a scene's or
   *  a dialog's line (or a title card) went — skipped by a click or a key
   *  (clickSkipLine) or by itself (Actor), handing the click on to what
   *  comes next, the next choices or the room a scene's end hands back —;
   *  dialog choices came up, one was picked, or another page of them was
   *  turned up. A line going while choices are showing brings nothing new
   *  under the click and guards nothing (a song's lyric in a dialog). */
  guardClicks(): void {
    this.clickGuardAt = performance.now();
  }

  /** When a click on dialog choices was last refused (refuseClick). */
  private clickRefusedAt = -Infinity;

  /** Note a click refused on dialog choices (UIScene.presentChoices). The
   *  next one within CLICK_BURST_MS is refused too (clickHeldBack), so a
   *  burst of clicks picks nothing until it pauses. The wait for what came
   *  up (clickMayAct) still counts from when it came up, so a deliberate
   *  click a moment after a refused one picks. */
  refuseClick(): void {
    this.clickRefusedAt = performance.now();
  }

  /** Whether a click on dialog choices comes within CLICK_BURST_MS of one
   *  refused there: part of a burst (refuseClick). */
  get clickHeldBack(): boolean {
    return performance.now() - this.clickRefusedAt < CLICK_BURST_MS;
  }

  /** What a click (or '.' / Space) does to the showing line(s): skip them,
   *  unless the newest has only just appeared (canClickSkip). One that
   *  dismisses something while a click would skip lines (canSkipLine: a
   *  scene, a dialog) guards the clicks after it (guardClicks) — unless
   *  dialog choices are showing already: nothing new comes up then. */
  clickSkipLine(): void {
    if (!this.canClickSkip) return;
    if (this.canSkipLine && !this.choicesShowing && this.events.listenerCount('skipLine') > 0) this.guardClicks();
    this.events.emit('skipLine');
  }

  /** Whether a click may act — pick a dialog choice, select a verb or an
   *  item, switch characters, walk, use a hotspot: not within
   *  CLICK_SKIP_GRACE_MS of what it would act on coming up (guardClicks).
   *  A click meant for the line before (a moment after it timed out) or the
   *  second of two quick clicks would act on it before anyone has seen it;
   *  such a click is used up. */
  get clickMayAct(): boolean {
    return performance.now() - this.clickGuardAt >= CLICK_SKIP_GRACE_MS;
  }

  /** "Director's commentary": when on, the player narrates each room's
   *  demonstrated engine features on first entry. Off by default; opt-in. */
  commentary = false;
  /** Rooms already narrated this session (so re-entry stays quiet). */
  private narratedRooms = new Set<string>();

  setCommentary(on: boolean): void {
    this.commentary = on;
    try {
      localStorage.setItem(COMMENTARY_KEY, on ? '1' : '0');
    } catch {
      /* ignore */
    }
    this.events.emit('ui');
  }

  // ---- developer mode ------------------------------------------------------

  /** Developer mode (`?dev` in the URL, set by main.ts): the UI gets a scene
   *  picker that jumps to any room. Players never see it. */
  devMode = false;
  /** `?dev=<scene id>`: the scene the game starts in instead of the start room. */
  devStart: string | null = null;
  private contentDevScenes: DevScene[] | null = null;

  /** The picker's jump targets: the game's own list, else every room once. */
  get devScenes(): DevScene[] {
    return (
      this.contentDevScenes ??
      Object.values(this.rooms).map((r) => ({ id: r.id, label: r.name ?? r.id, room: r.id }))
    );
  }

  /** Whether a scene can be jumped to (devJump, and `?dev=<id>` at boot):
   *  its room must be a room of the game. A scene with a `party` must also
   *  name actors in rooms and entries that exist, items of the game, and the
   *  active member's room as its `room`; what is wrong with one is logged as
   *  an error naming the scene (a mistake in the game's scene list), and the
   *  scene is refused before any of it is applied. */
  devSceneOk(scene: DevScene): boolean {
    if (!scene.party) return !!this.rooms[scene.room];
    const problem = this.devPartyProblem(scene);
    if (problem) console.error(`Developer scene "${scene.id}": ${problem}`);
    return problem === null;
  }

  /** What is wrong with a scene's party, or null (devSceneOk). */
  private devPartyProblem(scene: DevScene): string | null {
    const { active, members } = scene.party!;
    if (!members.length) return 'its party has no members';
    const ids = members.map((m) => m.id);
    if (new Set(ids).size !== ids.length) return `a member is named twice (${ids.join(', ')})`;
    for (const m of members) {
      if (!this.actors[m.id]) return `party member "${m.id}" is no actor of the game`;
      const room = this.rooms[m.room];
      if (!room) return `party member "${m.id}": no room "${m.room}"`;
      if (m.entry !== undefined && !room.entries[m.entry]) return `party member "${m.id}": room "${m.room}" has no entry "${m.entry}"`;
      if (m.pos && !(Number.isFinite(m.pos.x) && Number.isFinite(m.pos.y))) return `party member "${m.id}": pos is not a point`;
      if (!m.pos && !Object.keys(room.entries).length) return `party member "${m.id}": room "${m.room}" has no entries (give a pos)`;
      for (const it of m.items ?? []) if (!this.items[it]) return `party member "${m.id}": no item "${it}"`;
    }
    const lead = members.find((m) => m.id === (active ?? members[0].id));
    if (!lead) return `the active member "${active}" is not in its party`;
    if (scene.room !== lead.room) return `its room "${scene.room}" is not the active member's room "${lead.room}"`;
    return null;
  }

  /** Put the scene's story state in place and say where to enter (call it
   *  only for a scene devSceneOk accepts). Without a `party`: its flags, and
   *  its items to the active character; the rest of the running game is
   *  left alone, and the scene's room is entered at its entry. With a
   *  `party`: its flags, and the party exactly as the scene names it — the
   *  members in order, each one's room, spot, facing and whole inventory,
   *  nobody else — and the active member's room is entered with no entry,
   *  so that loadRoom puts the active member at its stored spot and the
   *  others in that room parked at theirs. */
  applyDevScene(scene: DevScene): { room: string; entry: string | undefined } {
    for (const [key, value] of Object.entries(scene.flags ?? {})) this.state.setFlag(key, value);
    const party = scene.party;
    if (party) {
      this.state.party = party.members.map((m) => m.id);
      this.state.chars = {};
      for (const m of party.members) {
        const entries = this.rooms[m.room].entries;
        // A pos wins over the entry (which still gives the facing); neither
        // given: the room's first entry, as for a scene without a party.
        const entryId = m.entry ?? (m.pos ? undefined : Object.keys(entries)[0]);
        const entry = entryId === undefined ? undefined : entries[entryId];
        const at = m.pos ?? entry!;
        this.state.chars[m.id] = {
          room: m.room,
          pos: { x: at.x, y: at.y },
          facing: m.facing ?? entry?.facing ?? 'down',
          inventory: [...(m.items ?? [])],
        };
      }
      this.state.activeChar = party.active ?? party.members[0].id;
      return { room: this.state.currentRoom, entry: undefined };
    }
    for (const id of scene.items ?? []) this.state.addItem(id);
    return { room: scene.room, entry: scene.entry ?? Object.keys(this.rooms[scene.room]?.entries ?? {})[0] };
  }

  /** Jump to a scene of the picker. Refused (false) while a scene or a
   *  dialog runs — the same rule as loading a save — and for a scene
   *  devSceneOk refuses. Input is held until the room is in, as in a switch
   *  (switchTo). Then the portrait strip redraws (the `party` event): the
   *  party, or its pictures, may be others now. */
  async devJump(scene: DevScene): Promise<boolean> {
    if (!this.devMode || !this.canSaveOrLoadNow || !this.devSceneOk(scene)) return false;
    const { room, entry } = this.applyDevScene(scene);
    this.clearSelection();
    await this.whileRoomLoads(() => this.roomScene.transitionTo(room, entry));
    this.events.emit('party');
    this.events.emit('ui');
    return true;
  }

  /** Whether the game offers an easy mode, and whether the player picked it
   *  (a per-game preference, off by default: the normal mode). */
  offersEasyMode = false;
  /** See GameContent.forgivingItems. */
  forgivingItems = false;
  /** See GameContent.blankSentenceInScenes. */
  blankSentenceInScenes = false;
  /** GameContent.onPortraitClick: run (UIScene's portrait strip) when the
   *  player clicks the active character's own portrait. */
  portraitClick: ((ctx: ScriptContext, id: string) => Promise<void>) | null = null;
  easyMode = false;
  private gameId = '';

  setEasyMode(on: boolean): void {
    this.easyMode = on;
    try {
      localStorage.setItem(EASY_KEY + this.gameId, on ? '1' : '0');
    } catch {
      /* ignore */
    }
    this.events.emit('ui');
  }

  // ---- glosses (translations for language learners) ----------------------

  private glossLookup: ((text: string) => string | undefined) | null = null;
  /** Label of the on-screen gloss toggle (GameContent.gloss.button). */
  glossButton = '';
  /** Whether the player switched the translations on (a per-game preference). */
  glossOn = false;
  /** Texts shown while glosses were on that had no translation — a check
   *  for tests and developers (the game's lookup missed them). */
  glossMisses = new Set<string>();

  /** Whether the game offers glosses at all (GameContent.gloss). */
  get offersGloss(): boolean {
    return this.glossLookup !== null;
  }

  setGloss(on: boolean): void {
    this.glossOn = on && this.offersGloss;
    try {
      localStorage.setItem(GLOSS_KEY + this.gameId, this.glossOn ? '1' : '0');
    } catch {
      /* ignore */
    }
    // Lines, choices and the sentence on screen re-render with or without.
    this.events.emit('gloss');
    this.events.emit('ui');
  }

  /** The translation to show under/beside `text`: null while glosses are
   *  off, when the game has none, or when it reads the same. */
  glossOf(text: string | null | undefined): string | null {
    if (!this.glossOn || !text || !this.glossLookup) return null;
    const g = this.glossLookup(text);
    if (g === undefined) {
      this.glossMisses.add(text);
      return null;
    }
    return g && g !== text ? g : null;
  }

  /** True once per room per session — used to fire commentary on first entry. */
  shouldNarrate(roomId: string): boolean {
    if (!this.commentary || this.narratedRooms.has(roomId)) return false;
    this.narratedRooms.add(roomId);
    return true;
  }

  /** Forget that a room was narrated, so commentary fires again on next entry
   *  (used when the toggle is switched on while already in a room). */
  resetNarration(roomId: string): void {
    this.narratedRooms.delete(roomId);
  }

  private loadPrefs(): void {
    try {
      // Only a stop chosen with the slider means the stop (its own key). A
      // stored speed below it — a 0 from before the stop existed, the old
      // slider dragged all the way left — is the slowest timed speed; one
      // that isn't a number, the default.
      const raw = localStorage.getItem(TEXT_SPEED_KEY);
      const stored = raw === null ? NaN : parseFloat(raw);
      if (localStorage.getItem(TEXT_HOLD_KEY) === '1') this.textSpeed = 0;
      else if (Number.isFinite(stored)) this.textSpeed = Math.max(HOLD_STOP, Math.min(1, stored));
      this.commentary = localStorage.getItem(COMMENTARY_KEY) === '1';
      this.easyMode = this.offersEasyMode && localStorage.getItem(EASY_KEY + this.gameId) === '1';
      this.glossOn = this.offersGloss && localStorage.getItem(GLOSS_KEY + this.gameId) === '1';
    } catch {
      /* ignore */
    }
  }

  /** Autosave into the AUTO slot: on every room transition, and between them
   *  once something has happened (autosaveIfDue). */
  autosave(): void {
    this.save(AUTO_SLOT);
    this.autosaved = { state: this.state, progress: this.progress() };
  }

  /** Something has run since the last look: there may be progress to save. */
  private autosaveDue = false;
  /** What the AUTO slot holds, or what the state began with (a new game, a load). */
  private autosaved: { state: GameState; progress: string } | null = null;

  /** What makes a save worth writing: everything but where people stand. */
  private progress(): string {
    const { flags, usedChoices, activeChar, party, chars } = this.state.toSave();
    return JSON.stringify([flags, usedChoices, activeChar, party, Object.entries(chars ?? {}).map(([id, c]) => [id, c.room, c.inventory])]);
  }

  /** Called every frame: once a scene, a dialog or an action is over and has
   *  changed the state, the AUTO slot is refreshed. A long finale, or a whole
   *  chapter's opening, can play in one room: without this a tab closed there
   *  would lose all of it. A state that has just come (a new game, a load) is
   *  not saved before something happens in it. */
  autosaveIfDue(): void {
    if (!this.autosaveDue || !this.canSaveOrLoadNow) return;
    this.autosaveDue = false;
    const progress = this.progress();
    if (this.autosaved?.state !== this.state) this.autosaved = { state: this.state, progress };
    else if (this.autosaved.progress !== progress) this.autosave();
  }

  setVerb(verb: VerbId | null): void {
    this.selectedVerb = verb;
    this.pendingItem = null;
    this.pendingItemVerb = null;
    this.events.emit('ui');
  }

  setPendingItem(itemId: string, verb: 'use' | 'give'): void {
    this.pendingItem = itemId;
    this.pendingItemVerb = verb;
    this.selectedVerb = null;
    this.events.emit('ui');
  }

  /** Saving or loading is only safe between scenes: a script that is still
   *  running holds half-applied state (an item taken, its result not yet
   *  given) and would keep writing into a freshly loaded game. */
  get canSaveOrLoadNow(): boolean {
    return !this.busy && !this.dialogMode;
  }

  clearSelection(): void {
    this.selectedVerb = null;
    this.pendingItem = null;
    this.pendingItemVerb = null;
    this.events.emit('ui');
  }

  /** A context for a script. `ambient`: one of a room's ambients — its lines
   *  are background chatter (never held for a click, and a scene's or a
   *  dialog's next line clears them), except within its own ctx.cutscene. */
  makeContext(opts: { ambient?: boolean } = {}): ScriptContext {
    return new ScriptContext(this, opts.ambient ?? false);
  }

  /** Run a standalone script (item look-at, combines) with input locked. */
  async runScript(script: ScriptOrLine | undefined, fallbackLine: string): Promise<void> {
    if (this.busy) return;
    this.playerActs++;
    this.beginBusy();
    try {
      const ctx = this.makeContext();
      const s = script ?? fallbackLine;
      if (typeof s === 'string') await ctx.playerSay(s);
      else await s(ctx);
    } finally {
      this.endBusy();
      this.clearSelection();
    }
  }

  async runDialog(dialogId: string): Promise<void> {
    const def = this.dialogs[dialogId];
    if (!def) throw new Error(`Unknown dialog: ${dialogId}`);
    await runDialog(this, def);
  }

  // ---- save slots ----------------------------------------------------------
  // Slot 0 is the quick slot (F5/F9); slots 1..SAVE_SLOTS-1 are manual.

  private slotKey(slot: number): string {
    return `${this.savePrefix}${slot}`;
  }

  private readSlot(slot: number): SaveFile | null {
    try {
      const raw = localStorage.getItem(this.slotKey(slot));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SaveFile | SaveData;
      // Tolerate a bare SaveData (pre-wrapper format).
      if ('data' in parsed && parsed.data) return parsed as SaveFile;
      return { v: 1, when: 0, room: '', data: parsed as SaveData };
    } catch {
      return null;
    }
  }

  /** One-time migration of the old single-save key into the quick slot. */
  migrateLegacySave(): void {
    try {
      const raw = localStorage.getItem(LEGACY_SAVE_KEY);
      if (raw && !localStorage.getItem(this.slotKey(0))) {
        const data = JSON.parse(raw) as SaveData;
        const file: SaveFile = { v: 1, when: Date.now(), room: data.currentRoom ?? '', data };
        localStorage.setItem(this.slotKey(0), JSON.stringify(file));
      }
      localStorage.removeItem(LEGACY_SAVE_KEY);
    } catch {
      /* ignore */
    }
  }

  save(slot = 0): boolean {
    try {
      const player = this.roomScene.actors.get(this.state.activeChar);
      if (player) {
        this.state.playerPos = { x: player.x, y: player.y };
        this.state.playerFacing = player.facing;
      }
      const file: SaveFile = {
        v: 1,
        when: Date.now(),
        room: this.rooms[this.state.currentRoom]?.name ?? this.state.currentRoom,
        data: this.state.toSave(),
      };
      localStorage.setItem(this.slotKey(slot), JSON.stringify(file));
      this.events.emit('saves'); // slot listings refresh
      return true;
    } catch {
      return false;
    }
  }

  private applyLoaded(data: SaveData): void {
    this.state = GameState.fromSave(data, this.playerId);
    this.clearSelection();
    this.resetBusy();
    this.dialogMode = false;
    this.events.emit('party');
  }

  /** Load a save into the running game. Async because the saved room's lazy
   *  assets may need fetching first. The room on screen stays the old one
   *  until the saved room is built (its art can take frames to rasterize):
   *  its ambients are stopped first, before the saved state is in place
   *  (while the saved room is being built, the old room's ambient timers
   *  would keep firing on the loaded state, as would the rest of the frame
   *  after a load called from within a frame, and one could start its scene
   *  on the loaded state), and input is
   *  held as in a scene (no click acts in the old room, no F5 saves the old
   *  room's position with the loaded state). */
  async load(slot = 0): Promise<boolean> {
    const file = this.readSlot(slot);
    if (!file) return false;
    this.roomScene.stopAmbients();
    this.applyLoaded(file.data);
    await this.whileRoomLoads(() =>
      this.roomScene.enterRoom(this.state.currentRoom, undefined, {
        pos: this.state.playerPos ?? undefined,
        facing: this.state.playerFacing,
      })
    );
    return true;
  }

  /** Synchronous "is there a save in this slot?" without loading it. */
  canLoad(slot = 0): boolean {
    return this.readSlot(slot) !== null;
  }

  hasSave(slot?: number): boolean {
    if (slot !== undefined) return this.readSlot(slot) !== null;
    for (let s = 0; s < SAVE_SLOTS; s++) if (this.readSlot(s) !== null) return true;
    return false;
  }

  deleteSave(slot: number): void {
    try {
      localStorage.removeItem(this.slotKey(slot));
      this.events.emit('saves');
    } catch {
      /* ignore */
    }
  }

  /** Slot metadata for save/load UIs; null entries are empty slots. */
  listSaves(): Array<{ slot: number; when: number; room: string } | null> {
    const out: Array<{ slot: number; when: number; room: string } | null> = [];
    for (let s = 0; s < SAVE_SLOTS; s++) {
      const f = this.readSlot(s);
      out.push(f ? { slot: s, when: f.when, room: f.room } : null);
    }
    return out;
  }

  /** The most recently written slot, or null if there are no saves. */
  latestSlot(): number | null {
    let best: number | null = null;
    let bestWhen = -1;
    for (let s = 0; s < SAVE_SLOTS; s++) {
      const f = this.readSlot(s);
      if (f && f.when >= bestWhen) {
        bestWhen = f.when;
        best = s;
      }
    }
    return best;
  }

  /** Player position/facing staged by loadForStart(), consumed by the room
   *  scene's first loadRoom. */
  pendingRestore: { pos?: { x: number; y: number }; facing?: Facing } | null = null;

  /** Stage a saved game before the room scene exists (the title screen's
   *  Continue): state is restored now, the room loads when 'room' starts.
   *  Without a slot argument, the most recent save wins. */
  loadForStart(slot?: number): boolean {
    const s = slot ?? this.latestSlot();
    if (s === null) return false;
    const file = this.readSlot(s);
    if (!file) return false;
    this.applyLoaded(file.data);
    this.pendingRestore = {
      pos: this.state.playerPos ?? undefined,
      facing: this.state.playerFacing,
    };
    return true;
  }
}

export const engine = new Engine();
