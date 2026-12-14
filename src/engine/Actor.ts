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

/** How long a line stays up: by length, longer while its translation shows. */
function lineDuration(text: string, gloss: string | null): number {
  const len = text.length + (gloss ? gloss.length * 0.8 : 0);
  return Math.max(600, Math.min(gloss ? 10000 : 7000, Math.max(1400, len * 55)) * engine.textDurationScale);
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

  private pose: Pose = 'idle';
  /** A custom pose forced by a script (ctx.animate), over everything else. */
  private override: string | null = null;
  private path: Vec2[] | null = null;
  private pathIndex = 0;
  private walkResolve: ((result: WalkResult) => void) | null = null;
  private speech: Phaser.GameObjects.Text | null = null;
  /** The translation under the line, while glosses are on. */
  private speechGloss: Phaser.GameObjects.Text | null = null;
  private glossHandler: (() => void) | null = null;
  private speechTimer: Phaser.Time.TimerEvent | null = null;
  private speechResolve: (() => void) | null = null;
  private skipHandler: (() => void) | null = null;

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
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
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
    // A scripted pose beats everything; a state-driven stance replaces idle.
    const pose =
      this.override ?? (this.pose === 'idle' ? (this.def.stance?.(engine.state) ?? 'idle') : this.pose);
    const animKey = `${this.def.textureSet}-${pose}-${name}`;
    if (this.scene.anims.exists(animKey)) {
      this.sprite.play(animKey, true);
    } else {
      this.sprite.stop();
      this.sprite.setTexture(`${this.def.textureSet}-${name}-${pose}-0`);
    }
  }

  /** Force a custom pose (null returns to normal posing). */
  setOverride(pose: string | null): void {
    this.override = pose;
    this.applyPose();
  }

  /** Re-derive the displayed pose (the stance may depend on state). */
  refreshPose(): void {
    this.applyPose();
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

  /** Show a speech line above the actor's head; click or timeout dismisses it. */
  say(text: string): Promise<void> {
    if (engine.skipping) return Promise.resolve(); // cutscene fast-forward
    this.dismissSpeech();
    this.setPose('talk');
    this.speech = this.scene.add
      .text(0, 0, text, { ...TEXT_STYLE, fontFamily: engine.theme.font, color: this.def.talkColor })
      .setOrigin(0.5, 1)
      .setDepth(9000);
    this.showGloss(text);
    this.positionSpeech();

    return new Promise<void>((resolve) => {
      this.speechResolve = resolve;
      this.speechTimer = this.scene.time.delayedCall(lineDuration(text, this.speechGloss?.text ?? null), () => this.dismissSpeech());
      this.skipHandler = () => this.dismissSpeech();
      engine.events.on('skipLine', this.skipHandler);
      // Translation switched on or off while the line shows: add or drop it
      // at once — and give the reader the time a translated line gets.
      this.glossHandler = () => {
        if (!this.speech) return;
        this.showGloss(text);
        this.positionSpeech();
        if (!this.speechGloss) return;
        this.speechTimer?.remove();
        this.speechTimer = this.scene.time.delayedCall(lineDuration(text, this.speechGloss.text), () => this.dismissSpeech());
      };
      engine.events.on('gloss', this.glossHandler);
    });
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
    this.speechTimer?.remove();
    this.speechTimer = null;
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
    const minX = view.x + margin + halfW;
    const maxX = view.right - margin - halfW;
    const x = minX <= maxX ? Phaser.Math.Clamp(this.x, minX, maxX) : view.centerX;
    // Just above the head: the frame's top, less any empty headroom in it.
    // A translation goes under the line, so the pair moves up as one block.
    const top = this.sprite.displayHeight - (this.def.headroom ?? 0) * this.sprite.scaleY;
    const glossH = gloss ? gloss.height + 2 : 0;
    const bottom = Math.max(view.y + 30 + this.speech.height + glossH, this.y - top - 4);
    this.speech.setPosition(x, bottom - glossH);
    gloss?.setPosition(x, bottom);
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
    this.positionSpeech();
  }

  destroy(): void {
    this.stop();
    this.dismissSpeech();
    this.sprite.destroy();
  }
}
