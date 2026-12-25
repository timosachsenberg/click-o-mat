import type { Engine } from './Engine';
import type { GameState } from './GameState';
import type { Actor } from './Actor';
import type { Facing, Script } from './types';
import { audio, type SfxName } from './Audio';
import { runInkDialog, type InkDialogOptions, type InkStory } from './InkDialogRunner';
import { ROOM_H, GAME_W } from './constants';

/**
 * The API surface game scripts use to drive the engine. One instance is
 * created per script run; all methods are safe to await in sequence.
 */
/** Tween config keys that are not target properties. */
const TWEEN_CONFIG_KEYS = new Set(['ease', 'easeParams', 'delay', 'duration', 'hold', 'repeat', 'repeatDelay', 'yoyo', 'flipX', 'flipY', 'paused', 'persist', 'props', 'onStart', 'onUpdate', 'onComplete', 'onRepeat', 'onYoyo', 'callbackScope', 'completeDelay', 'loop', 'loopDelay', 'interpolation']);

export class ScriptContext {
  /** `ambient`: a room ambient's context (Engine.makeContext). */
  constructor(
    private eng: Engine,
    private readonly ambient = false
  ) {}

  /** ctx.cutscene calls running on this context: their lines are a scene's. */
  private cutsceneDepth = 0;

  /** How Actor.say treats this context's lines: an ambient's are background
   *  chatter, except inside its own cutscene. */
  private get lineOpts(): { ambient: boolean } {
    return { ambient: this.ambient && this.cutsceneDepth === 0 };
  }

  get state(): GameState {
    return this.eng.state;
  }

  /** True while a cutscene/interaction is running. Ambients can use this to
   *  skip their flourish while the player is mid-scene. */
  get busy(): boolean {
    return this.eng.busy;
  }

  /** True while the running cutscene is being fast-forwarded (Esc): every
   *  primitive completes at once and nothing is seen. A script can check it
   *  to hold back a scene the player should actually watch. */
  get skipping(): boolean {
    return this.eng.skipping;
  }

  /** How many actions the player has set going so far (Engine.playerActs):
   *  note it, and a different number later means the player acted in
   *  between, even if that action is over already. */
  get playerActs(): number {
    return this.eng.playerActs;
  }

  /** The game clock in ms (Engine.gameTime): the clock the room's ambients,
   *  waits, tweens and lines run on. Take differences of it to time
   *  something the way the game's own timers do (a busy machine slows it
   *  with the game, unlike the wall clock). */
  get gameTime(): number {
    return this.eng.gameTime;
  }

  /** The player picked the easy mode in the options (games that offer one:
   *  GameContent.easyMode). Use it to give more explicit hints. */
  get easyMode(): boolean {
    return this.eng.easyMode;
  }

  get scene(): Phaser.Scene {
    return this.eng.roomScene;
  }

  actor(id: string): Actor {
    const a = this.eng.roomScene.actors.get(id);
    if (!a) throw new Error(`Actor "${id}" is not in the current room`);
    return a;
  }

  get player(): Actor {
    return this.actor(this.eng.state.activeChar);
  }

  // ---- flags & inventory -------------------------------------------------

  flag<T = unknown>(key: string): T | undefined {
    return this.state.getFlag<T>(key);
  }

  setFlag(key: string, value: unknown = true): void {
    this.state.setFlag(key, value);
  }

  /** Does a character hold the item? Defaults to the active character. */
  hasItem(id: string, char?: string): boolean {
    return this.state.hasItem(id, char ?? this.state.activeChar);
  }

  addItem(id: string, opts: { silent?: boolean; char?: string } = {}): void {
    this.state.addItem(id, opts.char ?? this.state.activeChar);
    if (!opts.silent) {
      audio.playSfx('pickup');
      const name = this.eng.items[id]?.name ?? id;
      this.eng.uiScene.toast(this.eng.strings.pickedUp(name));
    }
    this.eng.events.emit('ui');
  }

  removeItem(id: string, char?: string): void {
    this.state.removeItem(id, char ?? this.state.activeChar);
    // An item taken away while it is in hand must not stay selected.
    if (this.eng.pendingItem === id && !this.state.hasItem(id, this.state.activeChar)) this.eng.clearSelection();
    this.eng.events.emit('ui');
  }

  // ---- party / characters ------------------------------------------------

  /** The id of the character the player currently controls. */
  get activeCharId(): string {
    return this.state.activeChar;
  }

  /** Add a character to the switchable party (shows the switcher UI). If
   *  they're already an actor in the current room their position is captured;
   *  otherwise pass a location. */
  addToParty(id: string, at?: { room: string; pos: { x: number; y: number }; facing?: Facing }): void {
    this.eng.addToParty(id, at);
  }

  /** Take a character out of the party (never the active one), with their
   *  inventory: move items worth keeping first (giveTo). In the current room
   *  they stay on as an ordinary actor. */
  removeFromParty(id: string): void {
    this.eng.removeFromParty(id);
  }

  /** Switch player control to another party member (fades if they're in a
   *  different room). */
  async switchTo(id: string): Promise<void> {
    await this.eng.switchTo(id);
  }

  /** Move an item from one character to another (defaults: from active). */
  giveTo(id: string, item: string, from?: string): void {
    this.state.transferItem(item, from ?? this.state.activeChar, id);
    this.eng.events.emit('ui');
  }

  // ---- staging -----------------------------------------------------------

  async say(actorId: string, text: string): Promise<void> {
    const actor = this.actor(actorId);
    if (actor.entrance) await actor.entrance; // still coming in: first there, then the line
    await actor.say(text, this.lineOpts);
  }

  async playerSay(text: string): Promise<void> {
    await this.player.say(text, this.lineOpts);
  }

  async walkTo(actorId: string, x: number, y: number): Promise<void> {
    await this.actor(actorId).walkTo({ x, y }, this.eng.roomScene.walkArea);
  }

  face(actorId: string, facing: Facing): void {
    this.actor(actorId).setFacing(facing);
  }

  /** Put an actor somewhere instantly (cutscene staging: someone hops off
   *  their stool). NPCs return to their room placement on the next load. */
  place(actorId: string, x: number, y: number, facing?: Facing): void {
    const a = this.actor(actorId);
    a.stop();
    a.setPosition(x, y);
    if (facing) a.setFacing(facing);
  }

  /** Play a custom pose (`<textureSet>-<pose>-<variant>`, e.g. a dance) on an
   *  actor, overriding idle/walk/talk. With `ms`, holds it that long (skip-
   *  aware) and then returns to normal posing; without, it holds until
   *  `animate(actorId, null)` or the room reloads. Transient staging — for a
   *  pose that must last, use ActorDef.stance + flags. Options instead of
   *  `ms`: `{ ms?, talk? }` — `talk` is the pose's talking variant (a phone
   *  call: 'phone' and 'phonetalk'), which the engine shows while the actor
   *  says a line and swaps back once it is said, as it does talk and idle. */
  async animate(actorId: string, pose: string | null, msOrOpts?: number | { ms?: number; talk?: string }): Promise<void> {
    const { ms, talk } = typeof msOrOpts === 'number' ? { ms: msOrOpts, talk: undefined } : (msOrOpts ?? {});
    const a = this.actor(actorId);
    a.setOverride(pose, talk ?? null);
    if (pose === null || ms === undefined) return;
    await this.wait(ms);
    // A load or room change during the wait destroyed this actor: nothing
    // to reset (its sprite has no animations any more).
    if (a.sprite.active) a.setOverride(null);
  }

  wait(ms: number): Promise<void> {
    if (this.eng.skipping) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.eng.events.off('skipCutscene', finish);
        resolve();
      };
      this.scene.time.delayedCall(ms, finish);
      this.eng.events.on('skipCutscene', finish); // Esc releases in-flight waits
    });
  }

  /** Run a cutscene from a context that doesn't lock input itself — an
   *  ambient, or a timer loop started by a script: input stays blocked (and
   *  Esc can fast-forward) until it finishes. */
  async cutscene(script: Script): Promise<void> {
    this.eng.beginBusy();
    this.cutsceneDepth++;
    try {
      await script(this);
    } finally {
      this.cutsceneDepth--;
      this.eng.endBusy();
    }
  }

  /** Run `script` only the first time this key is seen (persisted as flag
   *  `once:<key>`). Returns whether it ran — usable bare as a guard, too. */
  async once(key: string, script?: Script): Promise<boolean> {
    if (this.state.getFlag(`once:${key}`)) return false;
    this.state.setFlag(`once:${key}`);
    if (script) await script(this);
    return true;
  }

  /** To another room, at a named entry. `ownScene`: the way there is over
   *  once the room is in — an Esc that shortened it doesn't also skip what
   *  the new room begins with (a door the player used). Without it a
   *  fast-forward goes on there (a scene that leads through both rooms). */
  async goToRoom(roomId: string, entryId?: string, opts: { ownScene?: boolean } = {}): Promise<void> {
    await this.eng.roomScene.transitionTo(roomId, entryId, opts.ownScene);
  }

  /** Wait until the room is on screen: `onEnter` starts under the black of
   *  the transition, so a movement the player should see (down a ladder, in
   *  through a door) is placed first and starts after this. Over at once
   *  without a transition (a load, a developer jump, the first room), during
   *  a fast-forward (Esc also ends a wait), and once another room comes. */
  roomShown(): Promise<void> {
    if (this.eng.skipping) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        this.eng.events.off('skipCutscene', done);
        resolve();
      };
      this.eng.events.on('skipCutscene', done);
      void this.eng.roomScene.roomShown().then(done);
    });
  }

  async dialog(dialogId: string): Promise<void> {
    await this.eng.runDialog(dialogId);
  }

  /** Run an ink story as a conversation (see InkDialogRunner). */
  async inkDialog(story: InkStory, opts: InkDialogOptions): Promise<void> {
    await runInkDialog(this.eng, story, opts);
  }

  /** Repaint paint/svg layers, re-evaluate layer visibility, and rebuild the
   *  walk area from state. Call after changing flags that room art depends
   *  on. Takes effect immediately, except an SVG layer whose new markup has
   *  not been rasterized yet — await the result to wait for that too. */
  repaint(): Promise<void> {
    return this.eng.roomScene.repaintRoom();
  }

  /** Live Phaser object of a room layer — for transient cutscene tweens only.
   *  Durable changes must go through flags + repaint(), or they'll be lost on
   *  room reload and won't survive save/load. */
  layerObj(
    id: string
  ): Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | Phaser.GameObjects.TileSprite {
    return this.eng.roomScene.layerObj(id);
  }

  /** Tween any game object's properties and await completion. Skip-aware:
   *  during a cutscene fast-forward the tween jumps straight to its end. */
  tween(targets: unknown, props: Record<string, unknown>, duration = 400, opts: { skippable?: boolean } = {}): Promise<void> {
    // Ambient motion (a passing boat, drifting smoke) passes skippable: false
    // so a fast-forwarded cutscene elsewhere doesn't snap it to its end.
    const skippable = opts.skippable ?? true;
    // What "finished" means for this tween: its targets at their end values.
    // A fast-forwarded cutscene must leave them there, not wherever they were.
    const list = (Array.isArray(targets) ? targets : [targets]) as Array<Record<string, unknown>>;
    const ends: Array<[Record<string, unknown>, string, number]> = [];
    if (skippable && !props.yoyo) {
      for (const [key, v] of Object.entries(props)) {
        if (TWEEN_CONFIG_KEYS.has(key)) continue;
        for (const tg of list) {
          if (!tg || typeof tg[key] !== 'number') continue;
          if (typeof v === 'number') ends.push([tg, key, v]);
          else if (typeof v === 'string' && /^[+-]=/.test(v)) ends.push([tg, key, (tg[key] as number) + (v[0] === '-' ? -1 : 1) * parseFloat(v.slice(2))]);
        }
      }
    }
    const finish = () => {
      for (const [tg, key, v] of ends) {
        try {
          tg[key] = v;
        } catch {
          // a target that died with a room change
        }
      }
    };
    return new Promise((resolve) => {
      // Over once: completed, stopped or killed. A killed tween (killTweensOf,
      // destroy) fires nothing — Phaser drops its listeners — so destroy is
      // wrapped, or the await would never return and its scene would hold the
      // game busy for good. Stopped or killed, its targets stay where they are
      // (the one who stopped it decides), and it leaves the skip's list, so a
      // later Esc doesn't snap them to its end.
      let over = false;
      const end = () => {
        if (over) return;
        over = true;
        if (skippable) this.eng.untrackTween(t);
        resolve();
      };
      const t = this.eng.roomScene.tweens.add({
        targets,
        duration,
        ...props,
        onComplete: end,
        onStop: end,
      } as Phaser.Types.Tweens.TweenBuilderConfig);
      const destroy = t.destroy.bind(t);
      t.destroy = () => {
        end();
        destroy();
      };
      if (!skippable) return;
      this.eng.trackTween(t, finish);
      if (this.eng.skipping) {
        finish();
        t.complete();
      }
    });
  }

  /** Play a sound effect — a loaded audio key, or a built-in synth bleep. */
  sfx(name: SfxName | string): void {
    audio.playSfx(name);
  }

  /** Start/switch looping background music (loaded key or procedural track).
   *  No-op if that track is already playing. */
  playMusic(key: string): void {
    audio.playMusic(key);
  }

  /** Fade out and stop the current music. */
  stopMusic(): void {
    audio.stopMusic();
  }

  /** Tween the camera zoom (1 = normal, <1 = pull back to reveal more of the
   *  room). Cutscene-scoped: rooms always start at zoom 1, and transitions
   *  snap back. The room must be at least viewport/zoom large (960×450 at
   *  zoom 0.5 needs a 1920×900 room) or the camera runs out of world. */
  async zoomCamera(zoom: number, duration = 900): Promise<void> {
    const rs = this.eng.roomScene;
    await this.tween(rs.cameras.main, { zoom, ease: 'Sine.easeInOut' }, duration);
    rs.syncView();
  }

  /** Pan the camera of a scrolling room to centre on a world point (as far
   *  as the room's edges allow) — to show something off screen during a
   *  cutscene. The camera stops following the player until `followPlayer()`;
   *  a room entry and the end of the scene give it back to the player as
   *  well. `y` defaults to the camera's current centre. Skip-aware. */
  async panCamera(x: number, y?: number, duration = 1000): Promise<void> {
    const rs = this.eng.roomScene;
    const cam = rs.cameras.main;
    rs.releaseCamera();
    const to = cam.getScroll(x, y ?? cam.midPoint.y);
    await this.tween(cam, { scrollX: to.x, scrollY: to.y, ease: 'Sine.easeInOut' }, duration);
    rs.syncView();
  }

  /** Pan the camera back to the active player and follow them again. */
  async followPlayer(duration = 700): Promise<void> {
    const rs = this.eng.roomScene;
    const p = rs.actors.get(this.eng.state.activeChar);
    if (rs.cameraReleased && p) {
      const cam = rs.cameras.main;
      const to = cam.getScroll(p.x, p.y);
      await this.tween(cam, { scrollX: to.x, scrollY: to.y, ease: 'Sine.easeInOut' }, duration);
    }
    rs.followPlayerCamera();
  }

  flash(color = 0xffffff, duration = 300): void {
    this.eng.roomScene.cameras.main.flash(duration, color >> 16, (color >> 8) & 0xff, color & 0xff);
  }

  /** Shake the picture. It grows a touch meanwhile, so that no strip beyond
   *  the room's edge shows. */
  shake(duration = 300, intensity = 0.01): void {
    const cam = this.eng.roomScene.cameras.main;
    const fx = cam.shakeEffect;
    const offset = (Object.getPrototypeOf(fx) as typeof fx).preRender;
    // (In the frame's matrix only: the camera's own zoom stays what scripts set.)
    fx.preRender = () => {
      if (fx.isRunning) {
        const k = 1 + 2.1 * intensity * cam.zoom * cam.zoom;
        const [x, y] = [cam.scrollX + cam.width / 2, cam.scrollY + cam.height / 2];
        // (`matrix` is there at run time; Phaser's types leave it out.)
        (cam as unknown as { matrix: Phaser.GameObjects.Components.TransformMatrix }).matrix.translate(x, y).scale(k, k).translate(-x, -y);
      }
      offset.call(fx);
    };
    cam.shake(duration, intensity);
  }

  /** A short notice above the UI band that fades by itself ("Passwort
   *  erhalten: …") — the same toast item pickups use (UIScene.toast). */
  toast(text: string): void {
    this.eng.uiScene.toast(text);
  }

  /** Big centered title card (e.g. "THE END"). Cleared on room change;
   *  with `ms`, it fades out after that long (await it to wait for that) —
   *  or after the time its text (and translation) takes to read, if that is
   *  longer (Engine.lineTime: slow readers, the text speed). A click (or
   *  '.', Space) ends such a card early, once it has popped up; a card that
   *  stays past `ms` shows a blinking ▼ from then on, saying so. */
  async showTitle(text: string, ms?: number): Promise<void> {
    const t = this.eng.roomScene.add
      .text(GAME_W / 2, ROOM_H / 2, text, {
        fontFamily: this.eng.theme.font,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffe066',
        stroke: '#000000',
        strokeThickness: 8,
        align: 'center',
        wordWrap: { width: GAME_W - 80 }, // wrap long titles
      })
      .setOrigin(0.5)
      .setDepth(20000)
      .setScrollFactor(0); // stay centered even in scrolled rooms
    // Shrink to fit if a single unbreakable line is still too wide/tall.
    const fit = Math.min(1, (GAME_W - 40) / t.width, (ROOM_H - 40) / t.height);
    t.setScale(0.2 * fit);
    this.eng.roomScene.tweens.add({ targets: t, scale: fit, duration: 500, ease: 'Back.Out' });
    // Its translation (glosses on), smaller, under it.
    const gloss = this.eng.glossOf(text);
    const card: Phaser.GameObjects.Text[] = [t];
    if (gloss) {
      card.push(this.eng.roomScene.add
        .text(GAME_W / 2, ROOM_H / 2 + (t.height * fit) / 2 + 10, gloss, {
          fontFamily: this.eng.theme.font,
          fontSize: '24px',
          fontStyle: 'italic',
          color: '#f2e3a6',
          stroke: '#000000',
          strokeThickness: 6,
          align: 'center',
          wordWrap: { width: GAME_W - 80 },
        })
        .setOrigin(0.5, 0)
        .setDepth(20000)
        .setScrollFactor(0));
    }
    if (ms === undefined) return;
    const readMs = Math.max(ms, this.eng.lineTime(text, gloss));
    // Up longer than the script asked (slow readers, the text speed): once
    // its own time is over, a ▼ says that a click goes on.
    const bottom = gloss ? card[1].y + card[1].height : ROOM_H / 2 + (t.height * fit) / 2;
    let stopCue = (): void => {};
    const cueTimer =
      readMs > ms
        ? this.scene.time.delayedCall(ms, () => {
            if (t.active) stopCue = this.titleCue(card, bottom);
          })
        : null;
    await this.titleWait(readMs);
    cueTimer?.remove();
    stopCue(); // (the ▼ still fades with the card)
    if (!t.active) return; // the room changed meanwhile
    await this.tween(card, { alpha: 0 }, 500);
    for (const o of card) o.destroy();
  }

  /** The ▼ under a timed title card that stays past its scripted time: at
   *  the card's bottom centre, in its colour, blinking from bright like the
   *  ▼ beside a line that waits for a click. It joins the card (fades and
   *  goes with it). Returns what ends its blinking. */
  private titleCue(card: Phaser.GameObjects.Text[], bottom: number): () => void {
    const cue = this.eng.roomScene.add
      .text(GAME_W / 2, Math.min(bottom + 6, ROOM_H - 34), '▼', {
        fontFamily: this.eng.theme.font,
        fontSize: '26px',
        color: '#ffe066',
        stroke: '#000000',
        strokeThickness: 6,
      })
      .setOrigin(0.5, 0)
      .setDepth(20000)
      .setScrollFactor(0);
    card.push(cue);
    const since = this.scene.time.now;
    const blink = this.scene.time.addEvent({
      delay: 50,
      loop: true,
      callback: () => {
        if (!cue.active) blink.remove();
        else cue.setAlpha(Math.floor((this.scene.time.now - since) / 450) % 2 ? 0.4 : 1);
      },
    });
    return () => blink.remove();
  }

  /** A timed title card's wait: `ms`, or until a click skips it — what skips
   *  a line (the skipLine event; Esc's fast-forward too), but not in the
   *  card's first half second, so a click meant for the line before it
   *  doesn't skip the card unseen. */
  private titleWait(ms: number): Promise<void> {
    const shownAt = this.scene.time.now;
    return new Promise<void>((done) => {
      let over = false;
      const onSkip = () => {
        if (this.scene.time.now - shownAt >= 500) end();
      };
      const end = () => {
        if (over) return;
        over = true;
        this.eng.events.off('skipLine', onSkip);
        done();
      };
      this.eng.events.on('skipLine', onSkip);
      void this.wait(ms).then(end);
    });
  }
}
