import Phaser from 'phaser';
import type { ActorDef, Facing, RoomDef, Vec2 } from './types';
import type { WalkArea } from './Pathfinder';
import { dist } from './geometry';
import { engine } from './Engine';

export type WalkResult = 'arrived' | 'cancelled' | 'blocked';
type Pose = 'idle' | 'walk' | 'talk';

/** Speech text style (fontFamily comes from the UI theme at use time). */
const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontSize: '17px',
  align: 'center',
  stroke: '#000000',
  strokeThickness: 5,
  wordWrap: { width: 420 },
};

/** The translation under a speech line (GameContent.gloss): smaller and
 *  quieter than the line itself, the same for every speaker. */
const GLOSS_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontSize: '14px',
  fontStyle: 'italic',
  align: 'center',
  color: '#efe9d6',
  stroke: '#000000',
  strokeThickness: 4,
  wordWrap: { width: 420 },
};

/** The marker beside a line that a click goes on from: it blinks while the
 *  line waits for that click (the text speed slider's left stop); steady,
 *  in a duller shade of the speaker's colour (CUE_STEADY_DIM), while the
 *  line would still go by itself. Always nearly opaque, so it and its
 *  outline stay visible on light, busy backgrounds. */
const HOLD_CUE = '▼';
/** The steady cue's colour: the speaker's, this much darker and greyer. */
const CUE_STEADY_DIM = 0.3;
const CUE_STEADY_ALPHA = 0.9;
const CUE_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontSize: '20px',
  stroke: '#000000',
  strokeThickness: 4,
};
/** The cue's gap to the line's end, and the room kept for it (its width). */
const CUE_GAP = 1;
const CUE_W = 24;
/** A said line that stays at least this much longer by itself shows the cue
 *  (steady) even while lines don't wait for a click — a game for slow
 *  readers, where the reading time outlasts the talking. */
const CUE_LINGER_MS = 400;

/** The badge over the head (ActorDef.badge): its height in room px, whatever
 *  the actor's own scale, and its gap to the head. */
const BADGE_H = 30;
const BADGE_GAP = 4;

/** A duller shade of a CSS hex colour (the steady cue's): mixed `by` of the
 *  way towards a dark grey of its own brightness. Other colour strings stay. */
function dullColor(css: string, by: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(css);
  if (!m) return css;
  const n = parseInt(m[1], 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const grey = (rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11) * 0.6;
  const out = rgb.map((c) => Math.round(c + (grey - c) * by));
  return `#${((out[0] << 16) | (out[1] << 8) | out[2]).toString(16).padStart(6, '0')}`;
}

/** The width of a text's last wrapped line (its right end is where a centred
 *  line's cue goes). */
function lastLineWidth(t: Phaser.GameObjects.Text): number {
  const lines = t.getWrappedText(); // (also puts the text's font on its context)
  const line = (lines[lines.length - 1] ?? '').trimEnd();
  return Math.min(t.width, t.context.measureText(line).width + t.style.strokeThickness);
}

/**
 * A character in a room: sprite with directional idle/walk/talk animations,
 * pathfollowing movement, perspective scaling, and speech text.
 */
export class Actor {
  sprite: Phaser.GameObjects.Sprite;
  facing: Facing = 'down';
  /** Doubled-up walk speed for the current walk (double-click to run). */
  sprint = false;

  /** The picture over the head (ActorDef.badge) — public so tests can see it. */
  badge: Phaser.GameObjects.Image | null = null;

  private pose: Pose = 'idle';
  /** A custom pose forced by a script (ctx.animate), over everything else —
   *  and its talking variant, shown instead while the actor talks. */
  private override: string | null = null;
  private overrideTalk: string | null = null;
  private path: Vec2[] | null = null;
  private pathIndex = 0;
  private walkResolve: ((result: WalkResult) => void) | null = null;
  private speech: Phaser.GameObjects.Text | null = null;
  /** The translation under the line, while glosses are on. */
  private speechGloss: Phaser.GameObjects.Text | null = null;
  /** The line keeps this far below the picture's top edge. */
  private speechTop = 0;
  private glossHandler: (() => void) | null = null;
  private speechTimer: Phaser.Time.TimerEvent | null = null;
  private speechResolve: (() => void) | null = null;
  private skipHandler: (() => void) | null = null;
  private speedHandler: (() => void) | null = null;
  private sceneLineHandler: (() => void) | null = null;
  /** Ends the talk animation once the line has been said. */
  private talkTimer: Phaser.Time.TimerEvent | null = null;
  /** The line was said while a click would skip it (a scene, a dialog) and
   *  not by an ambient: it may wait for that click (engine.holdLines). */
  private speechHoldable = false;
  /** The speaker has finished saying the line (the mouth stopped). */
  private speechSpoken = false;
  /** Said, the line still stays a while by itself (CUE_LINGER_MS). */
  private speechLingers = false;
  /** The line's time is up and it waits for a click. */
  private speechHeld = false;
  /** When the line showed (the mouth's time counts from then), and when its
   *  own time began (shown, translation added, let go from the stop). */
  private speechShownAt = 0;
  private speechTimedFrom = 0;
  /** The widths of the last wrapped line of the line and its translation. */
  private speechLastW = 0;
  private glossLastW = 0;
  /** Whether the cue blinks, and since when (so it starts bright). */
  private cueBlinks = false;
  private cueSince = 0;
  /** The ▼ beside a said line a click goes on from — public so tests can see it. */
  holdCue: Phaser.GameObjects.Text | null = null;

  constructor(
    private scene: Phaser.Scene,
    public def: ActorDef,
    x: number,
    y: number,
    facing: Facing = 'down'
  ) {
    // Procedural actors have a `<set>-front-idle-0` texture; spritesheet
    // actors just have the sheet key (frame 0). Fall back so both work.
    const proceduralKey = `${def.textureSet}-front-idle-0`;
    const initialKey = scene.textures.exists(proceduralKey)
      ? proceduralKey
      : def.textureSet;
    this.sprite = scene.add.sprite(x, y, initialKey);
    this.sprite.setOrigin(0.5, 1);
    this.facing = facing;
    this.applyPose();
    this.refreshBadge();
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
  }

  /** An entrance this actor is still making, set by the content (e.g. a
   *  companion who comes in after the player): `ctx.say` waits for it. */
  entrance: Promise<void> | null = null;

  /** On the way somewhere (walkTo). */
  get walking(): boolean {
    return this.path !== null;
  }

  setPosition(x: number, y: number): void {
    this.sprite.setPosition(x, y);
  }

  setFacing(facing: Facing): void {
    this.facing = facing;
    this.applyPose();
  }

  /** Map facing to a texture variant + horizontal flip. */
  private variant(): { name: string; flip: boolean } {
    switch (this.facing) {
      case 'up':
        return { name: 'back', flip: false };
      case 'left':
        return { name: 'side', flip: true };
      case 'right':
        return { name: 'side', flip: false };
      default:
        return { name: 'front', flip: false };
    }
  }

  private applyPose(): void {
    const { name, flip } = this.variant();
    this.sprite.setFlipX(flip);
    // A scripted pose beats everything (its talking variant, if it has one,
    // while the actor talks); a state-driven stance replaces idle.
    const pose = this.override
      ? this.pose === 'talk' && this.overrideTalk
        ? this.overrideTalk
        : this.override
      : this.pose === 'idle'
        ? (this.def.stance?.(engine.state) ?? 'idle')
        : this.pose;
    const animKey = `${this.def.textureSet}-${pose}-${name}`;
    if (this.scene.anims.exists(animKey)) {
      this.sprite.play(animKey, true);
    } else {
      this.sprite.stop();
      this.sprite.setTexture(`${this.def.textureSet}-${name}-${pose}-0`);
    }
  }

  /** Force a custom pose (null returns to normal posing). `talk`: its
   *  talking variant, shown while the actor talks (the engine switches
   *  between the two as it would between talk and idle). */
  setOverride(pose: string | null, talk: string | null = null): void {
    this.override = pose;
    this.overrideTalk = pose === null ? null : talk;
    this.applyPose();
  }

  /** Re-derive the displayed pose (the stance may depend on state). */
  refreshPose(): void {
    this.applyPose();
    this.refreshBadge();
  }

  /** Show, change or drop the badge, as the state says. */
  private refreshBadge(): void {
    const key = this.def.badge?.(engine.state);
    if (!key || !this.scene.textures.exists(key)) {
      this.badge?.destroy();
      this.badge = null;
      return;
    }
    if (!this.badge) this.badge = this.scene.add.image(this.x, this.y, key).setOrigin(0.5, 1);
    else if (this.badge.texture.key !== key) this.badge.setTexture(key);
    this.badge.setScale(BADGE_H / this.badge.height);
    this.positionBadge();
  }

  /** The badge follows the head; the actor's own line takes its place. */
  private positionBadge(): void {
    if (!this.badge) return;
    this.badge
      .setPosition(this.x, this.y - this.headTop() - BADGE_GAP)
      .setDepth(this.sprite.depth + 0.1)
      .setAlpha(this.sprite.alpha)
      .setVisible(this.sprite.visible && !this.speech);
  }

  /** How far the head's top is above the feet: the frame's top, less any
   *  empty headroom in it. */
  private headTop(): number {
    return this.sprite.displayHeight - (this.def.headroom ?? 0) * this.sprite.scaleY;
  }

  setPose(pose: Pose): void {
    if (this.pose === pose) return;
    this.pose = pose;
    this.applyPose();
  }

  /** Walk along the room's walk area to a target. Resolves when done. */
  walkTo(target: Vec2, area: WalkArea): Promise<WalkResult> {
    this.stop();
    const path = area.findPath({ x: this.x, y: this.y }, target);
    if (!path) return Promise.resolve('blocked');
    const end = path[path.length - 1];
    if (engine.skipping) {
      // Cutscene fast-forward: teleport to the (walkable) destination.
      this.setPosition(end.x, end.y);
      return Promise.resolve('arrived');
    }
    if (dist({ x: this.x, y: this.y }, end) < 3) {
      return Promise.resolve('arrived');
    }
    this.path = path;
    this.pathIndex = 1;
    this.setPose('walk');
    return new Promise<WalkResult>((resolve) => {
      this.walkResolve = resolve;
    });
  }

  /** Jump an in-flight walk to its destination (cutscene skip). */
  finishWalk(): void {
    if (!this.path || !this.walkResolve) return;
    const end = this.path[this.path.length - 1];
    this.setPosition(end.x, end.y);
    this.path = null;
    this.sprint = false;
    this.setPose('idle');
    const resolve = this.walkResolve;
    this.walkResolve = null;
    resolve('arrived');
  }

  /** Cancel any in-progress walk (resolves it as 'cancelled'). */
  stop(): void {
    this.sprint = false;
    if (this.walkResolve) {
      const resolve = this.walkResolve;
      this.walkResolve = null;
      this.path = null;
      this.setPose('idle');
      resolve('cancelled');
    }
  }

  /** Show a speech line above the actor's head; click or timeout dismisses it.
   *  `ambient`: background chatter (a room ambient's line, ctx.say passes it). */
  say(text: string, opts: { ambient?: boolean } = {}): Promise<void> {
    if (engine.skipping) return Promise.resolve(); // cutscene fast-forward
    this.dismissSpeech();
    this.setPose('talk');
    this.speech = this.scene.add
      .text(0, 0, text, { ...TEXT_STYLE, fontFamily: engine.theme.font, color: this.def.talkColor })
      .setOrigin(0.5, 1)
      .setDepth(9000);
    this.speechLastW = lastLineWidth(this.speech);
    this.speechTop = 30;
    engine.lastLineAt = performance.now(); // (a click right now won't skip it)
    this.showGloss(text);
    // Said while a click would skip it (a scene, a dialog), the line may wait
    // for that click. Said while the player has control (an ambient bark, a
    // line during the interruptible walk to a hotspot), it keeps its timer:
    // there a click walks or acts instead, and the line would never go. An
    // ambient's line keeps it even when it starts during a scene.
    this.speechHoldable = !opts.ambient && engine.canSkipLine;
    this.positionSpeech();
    // A scene's or a dialog's line clears the background chatter, so the
    // player reads one speaker at a time (as a click would a moment later).
    if (this.speechHoldable) engine.events.emit('sceneLine');

    return new Promise<void>((resolve) => {
      this.speechResolve = resolve;
      this.speechShownAt = this.scene.time.now;
      this.startSpeechTimer(text);
      this.startTalkTimer(text);
      this.skipHandler = () => this.dismissSpeech();
      engine.events.on('skipLine', this.skipHandler);
      // Translation switched on or off while the line shows: add or drop it
      // at once — and give the reader the time a translated line gets (a
      // line already waiting for a click goes on waiting).
      this.glossHandler = () => {
        if (!this.speech) return;
        this.showGloss(text);
        this.positionSpeech();
        if (!this.speechGloss || this.speechHeld) return;
        this.startSpeechTimer(text);
      };
      engine.events.on('gloss', this.glossHandler);
      // The text speed moved while the line shows (the slider, also while it
      // is dragged): the line follows at once. Still running, its time is
      // re-timed at the new speed, less what it has been up. Waiting at the
      // stop when the slider leaves it, it times out like any line, its full
      // time at the new speed from then on, so it can still be read (further
      // moves of the slider re-time that the same way: the last one wins).
      this.speedHandler = () => {
        if (!this.speech) return;
        if (this.talkTimer) this.startTalkTimer(text);
        if (!this.speechHeld) this.startSpeechTimer(text, this.speechTimedFrom);
        else if (!engine.holdLines) {
          this.speechHeld = false;
          this.startSpeechTimer(text);
        }
      };
      engine.events.on('textSpeed', this.speedHandler);
      if (opts.ambient) {
        this.sceneLineHandler = () => this.dismissSpeech();
        engine.events.on('sceneLine', this.sceneLineHandler);
      }
    });
  }

  /** (Re)start the line's timer: its time at the current text speed, less
   *  what has passed since that time began (`since`; by default now — a new
   *  line, the translation added, the stop left while the line waited). */
  private startSpeechTimer(text: string, since = this.scene.time.now): void {
    this.speechTimer?.remove();
    this.speechTimedFrom = since;
    const elapsed = this.scene.time.now - since;
    const ms = Math.max(0, engine.lineTime(text, this.speechGloss?.text ?? null) - elapsed);
    this.speechTimer = this.scene.time.delayedCall(ms, () => this.speechTimeUp());
    if (this.speechSpoken) this.speechLingers = ms > CUE_LINGER_MS;
  }

  /** (Re)start the mouth's timer: the line is said at the engine's own pace
   *  and without the translation — a slow reader's extra time (readingPace,
   *  the German) is for reading, not for a flapping mouth — counted from
   *  when the line showed. */
  private startTalkTimer(text: string): void {
    this.talkTimer?.remove();
    const ms = Math.max(0, engine.lineTime(text, null, 1) - (this.scene.time.now - this.speechShownAt));
    this.talkTimer = this.scene.time.delayedCall(ms, () => this.talkDone());
  }

  /** The line has been said: the mouth stops, and the cue may show. */
  private talkDone(): void {
    this.talkTimer?.remove();
    this.talkTimer = null;
    if (this.speechSpoken) return;
    this.speechSpoken = true;
    if (this.pose === 'talk') this.setPose('idle');
    this.speechLingers = (this.speechTimer?.getRemaining() ?? 0) > CUE_LINGER_MS;
    this.updateCue();
  }

  /** The line's time is up: it goes — or, at the text speed's left stop,
   *  stays until skipped, as long as a click would skip it. */
  private speechTimeUp(): void {
    this.speechTimer = null;
    if (!(engine.holdLines && this.speechHoldable && engine.canSkipLine)) {
      // A scene's or a dialog's line going by itself hands the click on to
      // what comes next (the next choices, the room a scene's end hands
      // back): a click meant for the line, a moment late, mustn't act on
      // that unseen (engine.clickMayAct). Not while dialog choices are
      // showing already (a song's lyric in a dialog): nothing new comes up.
      if (this.speechHoldable && engine.canSkipLine && !engine.choicesShowing) engine.guardClicks();
      this.dismissSpeech();
      return;
    }
    this.speechHeld = true;
    this.talkDone(); // (at the engine's own pace, talking ends just now too)
    this.updateCue();
    this.positionSpeech();
  }

  /** The ▼ beside a line a click goes on from, once it has been said:
   *  blinking while the line waits for that click (from bright), steady and
   *  in a duller colour while it would still go by itself. None while a
   *  click wouldn't skip the line. */
  private updateCue(): void {
    const show =
      !!this.speech &&
      this.speechSpoken &&
      this.speechHoldable &&
      engine.canSkipLine &&
      (engine.holdLines || this.speechHeld || this.speechLingers);
    if (!show) {
      this.holdCue?.destroy();
      this.holdCue = null;
      return;
    }
    const now = this.scene.time.now;
    const blinks = engine.holdLines || this.speechHeld;
    if (!this.holdCue) {
      this.holdCue = this.scene.add
        .text(0, 0, HOLD_CUE, { ...CUE_STYLE, fontFamily: engine.theme.font, color: this.def.talkColor })
        .setOrigin(0, 1)
        .setDepth(9000);
      this.cueBlinks = !blinks; // (starts its phase below)
    }
    if (blinks !== this.cueBlinks) {
      this.cueBlinks = blinks;
      this.cueSince = now;
      this.holdCue.setColor(blinks ? this.def.talkColor : dullColor(this.def.talkColor, CUE_STEADY_DIM));
    }
    this.holdCue.setAlpha(blinks ? (Math.floor((now - this.cueSince) / 450) % 2 ? 0.4 : 1) : CUE_STEADY_ALPHA);
  }

  /** (Re)build the translation under the current line, or drop it. */
  private showGloss(text: string): void {
    this.speechGloss?.destroy();
    this.speechGloss = null;
    const gloss = engine.glossOf(text);
    if (!gloss) return;
    this.speechGloss = this.scene.add
      .text(0, 0, gloss, { ...GLOSS_STYLE, fontFamily: engine.theme.font })
      .setOrigin(0.5, 1)
      .setDepth(9000);
    this.glossLastW = lastLineWidth(this.speechGloss);
  }

  private dismissSpeech(): void {
    if (this.skipHandler) {
      engine.events.off('skipLine', this.skipHandler);
      this.skipHandler = null;
    }
    if (this.glossHandler) {
      engine.events.off('gloss', this.glossHandler);
      this.glossHandler = null;
    }
    if (this.speedHandler) {
      engine.events.off('textSpeed', this.speedHandler);
      this.speedHandler = null;
    }
    if (this.sceneLineHandler) {
      engine.events.off('sceneLine', this.sceneLineHandler);
      this.sceneLineHandler = null;
    }
    this.holdCue?.destroy();
    this.holdCue = null;
    this.speechHoldable = false;
    this.speechSpoken = false;
    this.speechLingers = false;
    this.speechHeld = false;
    this.speechTimer?.remove();
    this.speechTimer = null;
    this.talkTimer?.remove();
    this.talkTimer = null;
    this.speech?.destroy();
    this.speech = null;
    this.speechGloss?.destroy();
    this.speechGloss = null;
    if (this.pose === 'talk') this.setPose('idle');
    const resolve = this.speechResolve;
    this.speechResolve = null;
    resolve?.();
  }

  private positionSpeech(): void {
    if (!this.speech) return;
    // Keep the WHOLE line inside the camera's current view (rooms can scroll,
    // so screen edges are the camera's world view, not 0..GAME_W). The text
    // is centre-anchored, so clamp by its half-width — otherwise a wide line
    // spoken near an edge spills off-screen. If it's wider than the view,
    // just centre it.
    const margin = 10;
    const view = this.scene.cameras.main.worldView;
    const gloss = this.speechGloss;
    const halfW = Math.max(this.speech.width, gloss?.width ?? 0) / 2;
    // The cue sits right after the block's last line (the translation's, if
    // it shows) and has to stay on screen too: a line that may get one keeps
    // room for it from the start, so the text doesn't jump when it appears.
    const lastW = gloss ? this.glossLastW : this.speechLastW;
    const cue = this.holdCue;
    const mayCue = !!cue || (this.speechHoldable && (engine.holdLines || engine.readingPace > 1));
    const rightW = mayCue ? Math.max(halfW, lastW / 2 + CUE_GAP + CUE_W) : halfW;
    const minX = view.x + margin + halfW;
    const maxX = view.right - margin - rightW;
    const x = minX <= maxX ? Phaser.Math.Clamp(this.x, minX, maxX) : view.centerX;
    // Just above the head. A translation goes under the line, so the pair moves up as one block.
    const top = this.headTop();
    const glossH = gloss ? gloss.height + 2 : 0;
    // A line from high up (a voice in the ceiling) keeps below the top edge,
    // and below the portraits and a toast if they show over it (there it stays
    // when the toast goes: a line being read doesn't jump back). They are in
    // the UI's picture, not in the zoomed one.
    const zoom = this.scene.cameras.main.zoom;
    const taken = engine.uiScene?.topTaken((x - halfW - view.x) * zoom, (x + rightW - view.x) * zoom) ?? 0;
    this.speechTop = Math.max(this.speechTop, (taken + 4) / zoom);
    const bottom = Math.max(view.y + this.speechTop + this.speech.height + glossH, this.y - top - 4);
    this.speech.setPosition(x, bottom - glossH);
    gloss?.setPosition(x, bottom);
    cue?.setPosition(x + lastW / 2 + CUE_GAP, bottom - 2);
  }

  applyPerspective(scaling: RoomDef['scaling']): void {
    let scale = this.def.baseScale ?? 1;
    if (typeof scaling === 'function') {
      // Scale map: arbitrary perspective as a function of feet position.
      scale *= scaling(this.x, this.y);
    } else if (scaling) {
      const t = Phaser.Math.Clamp(
        (this.y - scaling.yTop) / (scaling.yBottom - scaling.yTop),
        0,
        1
      );
      scale *= scaling.scaleTop + (scaling.scaleBottom - scaling.scaleTop) * t;
    }
    this.sprite.setScale(scale);
    this.sprite.setDepth(this.y);
  }

  update(deltaMs: number, scaling: RoomDef['scaling']): void {
    if (this.path && this.pathIndex < this.path.length) {
      const target = this.path[this.pathIndex];
      const speed = (this.def.speed ?? 220) * this.sprite.scale * (this.sprint ? 2.5 : 1);
      let remaining = (speed * deltaMs) / 1000;
      while (remaining > 0 && this.path && this.pathIndex < this.path.length) {
        const wp = this.path[this.pathIndex];
        const d = dist({ x: this.x, y: this.y }, wp);
        if (d <= remaining) {
          this.setPosition(wp.x, wp.y);
          remaining -= d;
          this.pathIndex++;
        } else {
          this.setPosition(
            this.x + ((wp.x - this.x) / d) * remaining,
            this.y + ((wp.y - this.y) / d) * remaining
          );
          remaining = 0;
        }
      }
      // Face dominant movement direction.
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        const facing: Facing =
          Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        if (facing !== this.facing) {
          this.facing = facing;
          this.applyPose();
        }
      }
      if (this.path && this.pathIndex >= this.path.length) {
        this.path = null;
        this.sprint = false;
        this.setPose('idle');
        const resolve = this.walkResolve;
        this.walkResolve = null;
        resolve?.('arrived');
      }
    }
    this.applyPerspective(scaling);
    this.positionBadge();
    if (this.speechHeld && !engine.canSkipLine) {
      // The player got control back (a line nobody waited for, outliving its
      // scene): a click wouldn't skip it any more, so it goes — its time was
      // up already. A click meant for it, a moment late, mustn't act in the
      // room handed back (engine.clickMayAct).
      engine.guardClicks();
      this.dismissSpeech();
      return;
    }
    if (this.speech) this.updateCue();
    this.positionSpeech();
  }

  destroy(): void {
    this.stop();
    this.dismissSpeech();
    this.badge?.destroy();
    this.sprite.destroy();
  }
}
