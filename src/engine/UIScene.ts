import Phaser from 'phaser';
import { engine, SAVE_SLOTS } from './Engine';
import { audio } from './Audio';
import { VERBS, verbLabel } from './verbs';
import { GAME_W, GAME_H, ROOM_H, UI_H } from './constants';
import type { DevScene, VerbId } from './types';

const PANEL_BG = 0x1a1626;
const SLOT_FRAME = 0x4a4370;
const INV_SLOTS_X = 4;
const INV_SLOTS_Y = 2;
/** Translations (GameContent.gloss): quieter than the text they translate. */
const GLOSS_COLOR = '#f2e3a6';
/** The options panel's sliders start here (their labels left of it). */
const SLIDER_X = 440;
/** Where a toast shows while the options panel is open: under the panel. */
const MENU_TOAST_Y = 556;
/** The party's portrait strip (a party of two or more), top left in the room
 *  picture: a box per member. */
const PORTRAIT = { x: 12, y: 10, size: 46, gap: 6 };
/** A toast beside the strip stands on a panel like the portraits' (the text
 *  alone gets lost on a yellow wall): its colour and its padding. */
const STRIP_TOAST = { fill: 'rgba(26, 22, 38, 0.85)', padX: 8, padY: 3 };

/**
 * Persistent overlay scene: sentence line, verb grid, inventory grid,
 * dialog-choice list, and save/load hotkeys.
 */
export class UIScene extends Phaser.Scene {
  private sentenceText!: Phaser.GameObjects.Text;
  /** The sentence line's translation, beside it (while glosses are on). */
  private sentenceGloss!: Phaser.GameObjects.Text;
  /** Translations under the verbs (while glosses are on). */
  private verbGlosses = new Map<VerbId, Phaser.GameObjects.Text>();
  private toastText!: Phaser.GameObjects.Text;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  /** The notice last shown (dropToast). */
  private toastMessage = '';
  private verbTexts = new Map<VerbId, Phaser.GameObjects.Text>();
  private hoverName: string | null = null;
  /** With GameContent.blankSentenceInScenes: whether a scene runs that the
   *  player only watches (a click skips its lines: busy, and not the
   *  interruptible walk to a hotspot). The sentence line is blank then and
   *  no verb or item slot is lit: what they showed ("Use pointer with Mrs
   *  Twigg") is being done, and a click won't act on it. */
  private watching = false;

  private invSlots: Array<{
    bg: Phaser.GameObjects.Rectangle;
    icon: Phaser.GameObjects.Image;
    itemId: string | null;
  }> = [];
  private invPage = 0;
  private invPrev!: Phaser.GameObjects.Text;
  private invNext!: Phaser.GameObjects.Text;

  private gameplayUI!: Phaser.GameObjects.Container;
  /** Developer scene picker (`?dev`): its button, panel and rows — null and
   *  empty for players. Public so tests can find them. */
  devButton: Phaser.GameObjects.Text | null = null;
  devPanel: Phaser.GameObjects.Container | null = null;
  devRows: Array<{ scene: DevScene; text: Phaser.GameObjects.Text }> = [];
  /** Exposed for automated testing: the live choice text objects. */
  choiceContainer!: Phaser.GameObjects.Container;
  private choiceResolve: ((index: number) => void) | null = null;
  /** Set while paginated choices are showing; the wheel cycles pages. */
  private choiceChangePage: ((dir: number) => void) | null = null;
  /** Rebuilds the choices on screen (with or without translations). */
  private choiceRebuild: (() => void) | null = null;
  /** The gloss toggle beside the options gear (games that offer glosses). */
  glossButton: Phaser.GameObjects.Text | null = null;
  private glossToggle: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('ui');
  }

  create(): void {
    engine.uiScene = this;

    if (engine.theme.panel) this.add.image(0, ROOM_H, engine.theme.panel).setOrigin(0);
    else {
      this.add
        .rectangle(0, ROOM_H, GAME_W, UI_H, PANEL_BG)
        .setOrigin(0)
        .setStrokeStyle(2, 0x3a3356);
    }

    this.sentenceText = this.add
      .text(GAME_W / 2, ROOM_H + 14, '', {
        fontFamily: engine.theme.font,
        fontSize: '17px',
        color: engine.theme.sentence,
      })
      .setOrigin(0.5, 0.5);
    this.sentenceGloss = this.add
      .text(GAME_W / 2, ROOM_H + 14, '', {
        fontFamily: engine.theme.font,
        fontSize: '15px',
        fontStyle: 'italic',
        color: GLOSS_COLOR,
      })
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.gameplayUI = this.add.container(0, 0);
    this.buildVerbGrid();
    this.buildInventory();

    this.choiceContainer = this.add.container(0, 0).setVisible(false);

    this.toastText = this.add
      .text(GAME_W / 2, ROOM_H - 24, '', {
        fontFamily: engine.theme.font,
        fontSize: '15px',
        color: '#ffe066',
        stroke: '#000000',
        strokeThickness: 4,
        align: 'center',
        wordWrap: { width: GAME_W - 40 }, // never spill off the sides
      })
      .setOrigin(0.5)
      .setAlpha(0);

    engine.events.on('hover', (name: string | null) => {
      this.hoverName = name;
      this.refreshSentence();
    });
    engine.events.on('ui', () => this.refresh());
    engine.events.on('gloss', () => {
      if (this.choiceRebuild) {
        this.choiceRebuild();
        // Laid out anew (with or without the translations), other choices
        // are under the pointer: not picked by a click this soon
        // (engine.clickMayAct), as after a page turn.
        engine.guardClicks();
      }
      this.refreshGloss();
    });

    this.input.keyboard?.on('keydown-F5', () => {
      if (!engine.canSaveOrLoadNow) return this.toast(engine.strings.notNow);
      this.toast(engine.save() ? engine.strings.quickSaved : engine.strings.saveFailed);
    });
    this.input.keyboard?.on('keydown-F9', () => {
      if (!engine.canSaveOrLoadNow) return this.toast(engine.strings.notNow);
      if (!engine.canLoad()) {
        this.toast(engine.strings.noQuickSave);
        return;
      }
      this.toggleOptions(false); // (as the panel's own Load does: the loaded room is the player's)
      this.toggleDevPicker(false);
      void engine.load().then(() => this.toast(engine.strings.quickLoaded));
    });

    this.buildAudioButton();
    this.buildGlossButton();
    this.buildOptionsMenu();
    this.buildDevPicker();
    this.input.keyboard?.on('keydown-M', () => this.toggleMute());
    this.input.keyboard?.on('keydown-F2', () => this.toggleCommentary());
    if (engine.offersGloss) this.input.keyboard?.on('keydown-G', () => this.toggleGloss());
    this.refreshGloss();

    // SCUMM-style verb hotkeys, laid out like the 3×3 grid on screen.
    const VERB_KEYS = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];
    VERB_KEYS.forEach((key, i) => {
      this.input.keyboard?.on(`keydown-${key}`, () => {
        if (engine.busy || engine.dialogMode || engine.menuOpen) return;
        const id = VERBS[i];
        engine.setVerb(engine.selectedVerb === id ? null : id);
      });
    });

    // Mouse wheel: page through dialog choices when they're showing, else
    // through the inventory.
    this.input.on(
      'wheel',
      (pointer: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number) => {
        if (engine.menuOpen) return;
        if (engine.choicesShowing && this.choiceChangePage) {
          this.choiceChangePage(dy > 0 ? 1 : -1);
          return;
        }
        if (engine.dialogMode) return;
        if (pointer.y < ROOM_H || pointer.x < 430) return;
        this.changePage(dy > 0 ? 1 : -1);
      }
    );
    this.input.keyboard?.on('keydown-ESC', () => {
      if (engine.menuOpen) {
        this.toggleOptions(false);
        this.toggleDevPicker(false);
      } else engine.startSkip(); // fast-forward the current cutscene, if any
    });
    // Skip just the showing line(s): '.' (the SCUMM key) or Space — not on
    // the key's auto-repeat, so a key held a little too long skips one line.
    this.input.keyboard?.addCapture('SPACE');
    for (const key of ['PERIOD', 'SPACE']) {
      this.input.keyboard?.on(`keydown-${key}`, (e: KeyboardEvent) => {
        if (!e.repeat) this.skipLine(true);
      });
    }

    this.buildPartyBar();

    this.refresh();
  }

  // ---- party switcher (only shown with 2+ characters) --------------------

  private partyBar!: Phaser.GameObjects.Container;
  private portraitFrames: Array<{ id: string; frame: Phaser.GameObjects.Rectangle }> = [];
  /** What the strip shows now (portraitPictures, as JSON). */
  private partyBarBuilt = '';

  private buildPartyBar(): void {
    this.partyBar = this.add.container(0, 0).setDepth(10000);
    this.partyBarBuilt = '';
    engine.events.on('party', () => this.rebuildPartyBar());
    engine.events.on('ui', () => this.updatePartyHighlight());
    const NUM = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX'];
    NUM.forEach((key, i) => {
      this.input.keyboard?.on(`keydown-${key}`, () => {
        if (engine.canSkipLine || engine.menuOpen) return;
        const id = engine.state.party[i];
        if (id && id !== engine.state.activeChar) {
          engine.playerActs++;
          void engine.roomScene.switchToMate(id);
        }
      });
    });
    this.rebuildPartyBar();
  }

  /** The strip's pictures: per member the texture shown — the actor's own
   *  portrait (`ActorDef.portrait`), else the front idle frame of the whole
   *  figure, else null (its initial) — and the actor's badge, if it has one. */
  private portraitPictures(): Array<{ id: string; key: string | null; own: boolean; badge?: string }> {
    return engine.state.party.map((id) => {
      const def = engine.actors[id];
      const b = def?.badge?.(engine.state);
      const badge = b && this.textures.exists(b) ? b : undefined;
      if (def?.portrait && this.textures.exists(def.portrait)) return { id, key: def.portrait, own: true, badge };
      const frame = `${def?.textureSet}-front-idle-0`;
      return { id, key: this.textures.exists(frame) ? frame : null, own: false, badge };
    });
  }

  private rebuildPartyBar(): void {
    const pictures = this.portraitPictures();
    // The same members and pictures (a switch): only the frame round the
    // active one moves. A strip built anew would take no click in its first
    // frame — the click would go through it and walk the player off.
    const built = JSON.stringify(pictures);
    if (built === this.partyBarBuilt) return this.updatePartyHighlight();
    this.partyBarBuilt = built;
    this.partyBar.removeAll(true);
    this.portraitFrames = [];
    if (pictures.length < 2) {
      this.partyBar.setVisible(false);
      return;
    }
    this.partyBar.setVisible(true);
    const { x: x0, y: y0, size, gap } = PORTRAIT;
    pictures.forEach(({ id, key, own, badge }, i) => {
      const x = x0 + i * (size + gap);
      const frame = this.add
        .rectangle(x, y0, size, size, 0x1a1626, 0.85)
        .setOrigin(0)
        .setStrokeStyle(2, 0x4a4370)
        .setInteractive({ useHandCursor: true });
      // In the room's corner: during a scene or a dialog a click on it skips
      // the showing line, and while the player walks it ends the walk and
      // acts, like one on the room around it.
      frame.on('pointerdown', () => {
        if (engine.menuOpen) return;
        if (engine.canSkipLine) return this.skipLine();
        if (!engine.clickMayAct) return;
        // The active character's own portrait: the game's hook
        // (GameContent.onPortraitClick), run like an item look.
        if (id === engine.state.activeChar) {
          const hook = engine.portraitClick;
          if (hook) void engine.roomScene.endWalk().then(() => engine.runScript((ctx) => hook(ctx, id), ''));
          return;
        }
        engine.playerActs++;
        void engine.roomScene.switchToMate(id);
      });
      this.partyBar.add(frame);

      if (key) {
        // A portrait fills the box; a figure stands in it. Fitted by both
        // sides: a tall one by its height, a wide one (a mouse) by its width.
        const icon = own
          ? this.add.image(x + size / 2, y0 + size / 2, key)
          : this.add.image(x + size / 2, y0 + size - 3, key).setOrigin(0.5, 1);
        const room = size - (own ? 4 : 8);
        icon.setScale(Math.min(room / icon.height, room / icon.width));
        this.partyBar.add(icon);
      } else {
        this.partyBar.add(
          this.add
            .text(x + size / 2, y0 + size / 2, (engine.actors[id]?.name ?? '?')[0], {
              fontFamily: engine.theme.font,
              fontSize: '22px',
              fontStyle: 'bold',
              color: '#c9f0ff',
            })
            .setOrigin(0.5)
        );
      }
      if (badge) {
        const b = this.add.image(x + size - 1, y0 + size - 1, badge).setOrigin(1, 1);
        this.partyBar.add(b.setScale((size * 0.5) / Math.max(b.width, b.height)));
      }
      this.partyBar.add(
        this.add
          .text(x + 3, y0 + 1, String(i + 1), {
            fontFamily: engine.theme.font,
            fontSize: '11px',
            color: '#c9f0ff',
            stroke: '#1a1626', // readable on a portrait too
            strokeThickness: 3,
          })
          .setOrigin(0)
      );
      this.portraitFrames.push({ id, frame });
    });
    this.updatePartyHighlight();
  }

  private updatePartyHighlight(): void {
    for (const p of this.portraitFrames) {
      const active = p.id === engine.state.activeChar;
      p.frame.setStrokeStyle(active ? 3 : 2, active ? 0x7dff7a : 0x4a4370);
    }
  }

  // ---- options menu --------------------------------------------------------

  private optionsButton!: Phaser.GameObjects.Text;
  private optionsPanel!: Phaser.GameObjects.Container;
  private sliderFills: Array<{ fill: Phaser.GameObjects.Rectangle; get: () => number }> = [];
  private muteToggle!: Phaser.GameObjects.Text;
  private commentaryToggle!: Phaser.GameObjects.Text;
  private difficultyToggle: Phaser.GameObjects.Text | null = null;
  /** The text speed slider's label, and the ▼ at its left stop ("text waits
   *  for a click", engine.holdLines) — blinking while the stop is set. */
  private speedLabel!: Phaser.GameObjects.Text;
  private holdStop!: Phaser.GameObjects.Text;
  private sliderDrag: { x0: number; w: number; set: (v: number) => void } | null = null;
  private slotRows: Array<{
    info: Phaser.GameObjects.Text;
    save: Phaser.GameObjects.Text;
    load: Phaser.GameObjects.Text;
    del: Phaser.GameObjects.Text;
    yes: Phaser.GameObjects.Text;
    no: Phaser.GameObjects.Text;
  }> = [];
  /** A destructive slot action awaiting inline Yes/No confirmation. */
  private pendingConfirm: { slot: number; action: 'save' | 'delete' } | null = null;

  private buildOptionsMenu(): void {
    this.optionsButton = this.add
      .text(GAME_W - 54, 12, '⚙', {
        fontFamily: engine.theme.font,
        fontSize: '24px',
        color: '#c9f0ff',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(1, 0)
      .setDepth(10000)
      .setInteractive({ useHandCursor: true });
    this.optionsButton.on('pointerdown', () => {
      audio.resume();
      this.toggleOptions();
    });

    // Panel
    this.optionsPanel = this.add.container(0, 0).setDepth(30000).setVisible(false);
    const bg = this.add
      .rectangle(GAME_W / 2, 282, 400, 500, 0x1a1626, 0.97)
      .setStrokeStyle(2, 0x8f7fd4);
    // Swallow clicks so the room never sees them through the panel.
    bg.setInteractive();
    const title = this.add
      .text(GAME_W / 2, 62, engine.strings.options, {
        fontFamily: engine.theme.font,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffe066',
      })
      .setOrigin(0.5);
    this.optionsPanel.add(bg);
    this.optionsPanel.add(title);

    const str = engine.strings;
    this.makeSlider(str.master, 100, () => audio.settings.master, (v) => audio.setMasterVolume(v));
    this.makeSlider(str.music, 134, () => audio.settings.music, (v) => audio.setMusicVolume(v));
    this.makeSlider(str.soundFx, 168, () => audio.settings.sfx, (v) => audio.setSfxVolume(v));
    // Text speed, with its left stop: "text waits for a click". The ▼ sits
    // just left of the track, and the slider's hit zone reaches over it, so
    // a click on the ▼ (or on the track's first 6%, which snaps to 0 —
    // engine.setTextSpeed) sets the stop.
    this.holdStop = this.add
      .text(SLIDER_X - 4, 202, '▼', {
        fontFamily: engine.theme.font,
        fontSize: '16px',
        color: '#ffe066',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(1, 0.5);
    this.optionsPanel.add(this.holdStop);
    this.speedLabel = this.makeSlider(str.textSpeed, 202, () => engine.textSpeed, (v) => engine.setTextSpeed(v), 24);
    this.time.addEvent({ delay: 450, loop: true, callback: () => this.blinkHoldStop() });
    engine.events.on('holdLines', () => {
      this.holdStopSince = this.time.now; // blink from bright
      if (engine.menuOpen) this.refreshOptions();
      this.toast(engine.strings.holdToast(engine.holdLines));
    });

    this.muteToggle = this.add
      .text(GAME_W / 2, 232, '', {
        fontFamily: engine.theme.font,
        fontSize: '16px',
        color: '#9be89b',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.muteToggle.on('pointerdown', () => this.toggleMute());
    this.optionsPanel.add(this.muteToggle);

    // Easy/normal mode and translations, for games that offer them; the rows
    // below move down to make room.
    let optY = 258;
    if (engine.offersGloss) {
      this.glossToggle = this.add
        .text(GAME_W / 2, optY, '', {
          fontFamily: engine.theme.font,
          fontSize: '16px',
          color: GLOSS_COLOR,
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      this.glossToggle.on('pointerdown', () => this.toggleGloss());
      this.optionsPanel.add(this.glossToggle);
      optY += 24;
    }
    if (engine.offersEasyMode) {
      this.difficultyToggle = this.add
        .text(GAME_W / 2, optY, '', {
          fontFamily: engine.theme.font,
          fontSize: '16px',
          color: '#ffd38a',
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      this.difficultyToggle.on('pointerdown', () => this.toggleDifficulty());
      this.optionsPanel.add(this.difficultyToggle);
      optY += 24;
    }
    const shift = optY - 258;

    this.commentaryToggle = this.add
      .text(GAME_W / 2, 258 + shift, '', {
        fontFamily: engine.theme.font,
        fontSize: '16px',
        color: '#c9b8ff',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.commentaryToggle.on('pointerdown', () => this.toggleCommentary());
    this.optionsPanel.add(this.commentaryToggle);

    // Save slots
    this.optionsPanel.add(
      this.add
        .text(GAME_W / 2, 284 + shift, str.saves, {
          fontFamily: engine.theme.font,
          fontSize: '14px',
          color: '#8f7fd4',
        })
        .setOrigin(0.5)
    );
    for (let slot = 0; slot < SAVE_SLOTS; slot++) this.buildSlotRow(slot, 308 + shift + slot * (shift ? 28 : 34));

    const close = this.add
      .text(GAME_W / 2, 500, str.close, {
        fontFamily: engine.theme.font,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#8f7fd4',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    close.on('pointerover', () => close.setColor('#ffe066'));
    close.on('pointerout', () => close.setColor('#8f7fd4'));
    close.on('pointerdown', () => this.toggleOptions(false));
    this.optionsPanel.add(close);

    engine.events.on('saves', () => {
      if (engine.menuOpen) this.refreshOptions();
    });

    // Slider dragging (shared handlers)
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.sliderDrag || !pointer.isDown) return;
      const v = Phaser.Math.Clamp((pointer.x - this.sliderDrag.x0) / this.sliderDrag.w, 0, 1);
      this.sliderDrag.set(v);
      this.refreshOptions();
    });
    this.input.on('pointerup', () => {
      this.sliderDrag = null;
    });
  }

  /** One save-slot row: label · room+time info · Save · Load · ✕, where
   *  overwriting or deleting flips the row into an inline Yes/No confirm. */
  private buildSlotRow(slot: number, y: number): void {
    const str = engine.strings;
    const name = str.slotLabels[slot] ?? `${slot}`;
    const small = (x: number, text: string, color: string, bold = false) =>
      this.add
        .text(x, y, text, {
          fontFamily: engine.theme.font,
          fontSize: bold ? '14px' : '12px',
          fontStyle: bold ? 'bold' : 'normal',
          color,
        })
        .setOrigin(0, 0.5);

    const label = small(300, name, '#c9f0ff', true);
    const info = small(370, str.emptySlot, '#6a6a8a');

    const btn = (x: number, text: string, color: string, onClick: () => void) => {
      const t = this.add
        .text(x, y, text, {
          fontFamily: engine.theme.font,
          fontSize: '14px',
          fontStyle: 'bold',
          color,
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor('#ffe066'));
      t.on('pointerout', () => t.setColor(color));
      t.on('pointerdown', onClick);
      return t;
    };

    const doSave = () => {
      if (!engine.canSaveOrLoadNow) return this.toast(str.notNow);
      this.toast(engine.save(slot) ? str.savedTo(name) : str.saveFailed);
      this.refreshOptions();
    };

    const save = btn(578, str.save, '#8f7fd4', () => {
      this.pendingConfirm = engine.hasSave(slot) ? { slot, action: 'save' } : null;
      if (this.pendingConfirm) this.refreshOptions();
      else doSave();
    });
    const load = btn(628, str.load, '#8f7fd4', () => {
      this.pendingConfirm = null;
      if (!engine.canSaveOrLoadNow) return this.toast(str.notNow);
      if (!engine.hasSave(slot)) {
        this.toast(str.slotEmpty);
        this.refreshOptions();
        return;
      }
      void engine.load(slot).then((ok) => {
        this.toast(ok ? str.loaded(name) : str.loadFailed);
        if (ok) this.toggleOptions(false);
      });
    });
    const del = btn(668, '✕', '#c06a6a', () => {
      if (!engine.hasSave(slot)) return;
      this.pendingConfirm = { slot, action: 'delete' };
      this.refreshOptions();
    });
    const yes = btn(590, str.yes, '#9be89b', () => {
      const pc = this.pendingConfirm;
      this.pendingConfirm = null;
      if (!pc || pc.slot !== slot) {
        this.refreshOptions();
        return;
      }
      if (pc.action === 'save') {
        doSave();
      } else {
        engine.deleteSave(slot);
        this.toast(str.deleted(name));
        this.refreshOptions();
      }
    });
    const no = btn(640, str.no, '#ff8a7a', () => {
      this.pendingConfirm = null;
      this.refreshOptions();
    });
    yes.setVisible(false);
    no.setVisible(false);

    this.slotRows[slot] = { info, save, load, del, yes, no };
    for (const obj of [label, info, save, load, del, yes, no]) this.optionsPanel.add(obj);
  }

  /** A slider row; `reachLeft` widens its hit zone left of the track (that
   *  part sets 0). Returns the label. */
  private makeSlider(label: string, y: number, get: () => number, set: (v: number) => void, reachLeft = 0): Phaser.GameObjects.Text {
    const trackX = SLIDER_X;
    const trackW = 180;
    const text = this.add
      .text(320, y, label, {
        fontFamily: engine.theme.font,
        fontSize: '15px',
        color: '#c9f0ff',
      })
      .setOrigin(0, 0.5);
    const track = this.add.rectangle(trackX, y, trackW, 8, 0x4a4370).setOrigin(0, 0.5);
    const fill = this.add
      .rectangle(trackX, y, trackW * get(), 8, 0x8f7fd4)
      .setOrigin(0, 0.5);
    // Wider invisible hit zone for comfortable clicking/dragging.
    const hit = this.add
      .rectangle(trackX - reachLeft, y, trackW + reachLeft, 28, 0x000000, 0.001)
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const v = Phaser.Math.Clamp((pointer.x - trackX) / trackW, 0, 1);
      set(v);
      this.sliderDrag = { x0: trackX, w: trackW, set };
      this.refreshOptions();
    });
    this.optionsPanel.add(text);
    this.optionsPanel.add(track);
    this.optionsPanel.add(fill);
    this.optionsPanel.add(hit);
    this.sliderFills.push({ fill, get });
    return text;
  }

  /** When the ▼ of the text speed's left stop started blinking. */
  private holdStopSince = 0;

  /** The ▼ at the text speed's left stop: blinking (from bright) while the
   *  stop is set, like the ▼ beside a line that waits for a click; dim and
   *  still otherwise. */
  private blinkHoldStop(): void {
    if (!engine.holdLines) {
      this.holdStop.setAlpha(0.35);
      return;
    }
    this.holdStop.setAlpha(Math.floor((this.time.now - this.holdStopSince) / 450) % 2 ? 0.4 : 1);
  }

  toggleOptions(open?: boolean): void {
    const next = open ?? !this.optionsPanel.visible;
    if (next) this.devPanel?.setVisible(false); // one panel at a time
    engine.menuOpen = next;
    this.pendingConfirm = null; // stale confirms never survive open/close
    this.optionsPanel.setVisible(next);
    this.placeToast(); // a toast still showing moves with the panel
    if (next) this.refreshOptions();
  }

  private refreshOptions(): void {
    for (const s of this.sliderFills) s.fill.width = 180 * s.get();
    const str = engine.strings;
    this.muteToggle.setText(str.soundState(audio.muted));
    this.commentaryToggle.setText(str.commentaryState(engine.commentary));
    this.commentaryToggle.setColor(engine.commentary ? '#c9b8ff' : '#6b6488');
    this.difficultyToggle?.setText(str.difficultyState(engine.easyMode));
    this.glossToggle?.setText(str.glossState(engine.glossOn)).setColor(engine.glossOn ? GLOSS_COLOR : '#6b6488');
    this.speedLabel
      .setText(engine.holdLines ? str.textSpeedHold : str.textSpeed)
      .setColor(engine.holdLines ? '#ffe066' : '#c9f0ff');
    this.blinkHoldStop();
    this.updateMuteButton();
    // Slot listings (a row in confirm mode shows the inline Yes/No instead)
    const saves = engine.listSaves();
    const pc = this.pendingConfirm;
    this.slotRows.forEach((row, slot) => {
      const entry = saves[slot];
      const confirming = pc?.slot === slot;
      row.save.setVisible(!confirming);
      row.load.setVisible(!confirming);
      row.del.setVisible(!confirming);
      row.yes.setVisible(confirming);
      row.no.setVisible(confirming);
      if (confirming) {
        row.info
          .setText(pc!.action === 'save' ? str.confirmOverwrite : str.confirmDelete)
          .setColor(pc!.action === 'save' ? '#ffe066' : '#ff8a7a');
        return;
      }
      if (entry) {
        const when = new Date(entry.when).toLocaleString(str.locale ?? [], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        const room = entry.room.length > 13 ? `${entry.room.slice(0, 12)}…` : entry.room;
        row.info.setText(`${room} · ${when}`).setColor('#c9f0ff');
        row.load.setAlpha(1);
        row.del.setAlpha(1);
      } else {
        row.info.setText(str.emptySlot).setColor('#6a6a8a');
        row.load.setAlpha(0.35);
        row.del.setAlpha(0.35);
      }
    });
  }

  // ---- audio (mute) control ----------------------------------------------

  private muteButton!: Phaser.GameObjects.Text;

  // ---- developer scene picker (?dev) -----------------------------------------

  /** A DEV button beside the options gear, and the panel it opens: one row
   *  per scene (`engine.devScenes`); a click jumps there. Only built in
   *  developer mode, so players never see it. */
  private buildDevPicker(): void {
    if (!engine.devMode) return;
    const str = engine.strings;
    const font = engine.theme.font;
    this.devButton = this.add
      .text(engine.offersGloss ? GAME_W - 146 : GAME_W - 96, 17, str.devButton, {
        fontFamily: font,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd38a',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(1, 0)
      .setDepth(10000)
      .setInteractive({ useHandCursor: true });
    this.devButton.on('pointerdown', () => {
      audio.resume();
      this.toggleDevPicker();
    });
    this.input.keyboard?.addCapture('F4');
    this.input.keyboard?.on('keydown-F4', () => this.toggleDevPicker());

    // Up to three columns of rows; the panel grows with the list.
    const scenes = engine.devScenes;
    const cols = Math.min(3, Math.max(1, Math.ceil(scenes.length / 12)));
    const perCol = Math.ceil(scenes.length / cols);
    const colW = cols === 1 ? 380 : cols === 2 ? 340 : 296;
    const rowH = Math.min(28, Math.floor(400 / Math.max(perCol, 1)));
    const w = cols * colW + 40;
    const h = 66 + perCol * rowH + 52;
    const top = Math.max(8, Math.round((GAME_H - h) / 2) - 20);
    const left = GAME_W / 2 - w / 2;

    this.devPanel = this.add.container(0, 0).setDepth(30000).setVisible(false);
    const bg = this.add.rectangle(GAME_W / 2, top + h / 2, w, h, 0x1a1626, 0.97).setStrokeStyle(2, 0xd49a4a);
    bg.setInteractive(); // swallow clicks, like the options panel
    this.devPanel.add(bg);
    this.devPanel.add(
      this.add
        .text(GAME_W / 2, top + 30, str.devTitle, { fontFamily: font, fontSize: '18px', fontStyle: 'bold', color: '#ffd38a' })
        .setOrigin(0.5)
    );
    scenes.forEach((scene, i) => {
      const text = this.add
        .text(left + 24 + Math.floor(i / perCol) * colW, top + 66 + (i % perCol) * rowH, scene.label, {
          fontFamily: font,
          fontSize: rowH < 24 ? '13px' : '15px',
          color: '#c9f0ff',
        })
        .setOrigin(0, 0.5)
        .setInteractive({ useHandCursor: true });
      text.on('pointerover', () => text.setColor('#ffe066'));
      text.on('pointerout', () => text.setColor(this.devRowColor(scene)));
      text.on('pointerdown', () => {
        this.toggleDevPicker(false);
        void engine.devJump(scene).then((jumped) => {
          if (!jumped) this.toast(engine.strings.notNow);
        });
      });
      this.devPanel!.add(text);
      this.devRows.push({ scene, text });
    });
    const close = this.add
      .text(GAME_W / 2, top + h - 26, str.close, { fontFamily: font, fontSize: '16px', fontStyle: 'bold', color: '#d49a4a' })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    close.on('pointerover', () => close.setColor('#ffe066'));
    close.on('pointerout', () => close.setColor('#d49a4a'));
    close.on('pointerdown', () => this.toggleDevPicker(false));
    this.devPanel.add(close);
  }

  /** Scenes of the room the player is in are lit. */
  private devRowColor(scene: DevScene): string {
    return scene.room === engine.state.currentRoom ? '#9be89b' : '#c9f0ff';
  }

  toggleDevPicker(open?: boolean): void {
    if (!this.devPanel) return;
    const next = open ?? !this.devPanel.visible;
    if (next === this.devPanel.visible) return;
    if (next) this.toggleOptions(false); // one panel at a time
    this.devPanel.setVisible(next);
    engine.menuOpen = next;
    if (next) for (const row of this.devRows) row.text.setColor(this.devRowColor(row.scene));
  }

  private buildAudioButton(): void {
    this.muteButton = this.add
      .text(GAME_W - 12, 12, '', {
        fontFamily: engine.theme.font,
        fontSize: '22px',
        color: '#c9f0ff',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(1, 0)
      .setDepth(10000)
      .setInteractive({ useHandCursor: true });
    this.muteButton.on('pointerdown', () => {
      audio.resume();
      this.toggleMute();
    });
    this.updateMuteButton();
  }

  private toggleMute(): void {
    const muted = audio.toggleMute();
    this.updateMuteButton();
    if (engine.menuOpen) this.refreshOptions();
    this.toast(engine.strings.soundToast(muted));
  }

  /** A toggle beside the options gear, labelled by the game ('DE'): lit
   *  while the translations show. */
  private buildGlossButton(): void {
    if (!engine.offersGloss) return;
    this.glossButton = this.add
      .text(GAME_W - 94, 13, engine.glossButton, {
        fontFamily: engine.theme.font,
        fontSize: '19px',
        fontStyle: 'bold',
        color: GLOSS_COLOR,
        stroke: '#000000',
        strokeThickness: 4,
        backgroundColor: '#00000000',
        padding: { x: 5, y: 1 },
      })
      .setOrigin(1, 0)
      .setDepth(10000)
      .setInteractive({ useHandCursor: true });
    this.glossButton.on('pointerdown', () => {
      audio.resume();
      this.toggleGloss();
    });
  }

  private toggleGloss(): void {
    if (!engine.offersGloss) return;
    engine.setGloss(!engine.glossOn);
    if (engine.menuOpen) this.refreshOptions();
    this.toast(engine.strings.glossToast(engine.glossOn));
  }

  /** Everything that shows translations follows the switch. */
  private refreshGloss(): void {
    if (this.glossButton) {
      const on = engine.glossOn;
      this.glossButton
        .setColor(on ? '#2a1a08' : '#8f9bb8')
        .setStroke(on ? GLOSS_COLOR : '#000000', on ? 2 : 4)
        .setBackgroundColor(on ? '#f2c94a' : '#00000000');
    }
    for (const [verb, t] of this.verbGlosses) {
      const g = engine.glossOf(verbLabel(verb));
      t.setText(g ?? '').setVisible(!!g);
    }
    this.refreshSentence();
  }

  /** Skip the showing line(s), if a click on the room would now: what a
   *  click on a verb or an inventory slot does then (UIScene's buttons
   *  swallow the click, so the room never sees it). The keys ('.', Space)
   *  skip lines while the player has control too — background chatter — as
   *  they never walk or act. Neither skips a line that has only just
   *  appeared (engine.clickSkipLine: a double-click, a key pressed twice);
   *  and a click right after a line went doesn't act (engine.clickMayAct:
   *  the verbs, the slots, the portraits, the choices). */
  private skipLine(fromKey = false): void {
    if (!engine.menuOpen && (engine.canSkipLine || fromKey)) engine.clickSkipLine();
  }

  private toggleDifficulty(): void {
    engine.setEasyMode(!engine.easyMode);
    if (engine.menuOpen) this.refreshOptions();
    this.toast(engine.strings.difficultyToast(engine.easyMode));
  }

  private toggleCommentary(): void {
    engine.setCommentary(!engine.commentary);
    if (engine.menuOpen) this.refreshOptions();
    this.toast(engine.strings.commentaryToast(engine.commentary));
    // Turning it on narrates the current room right away (and lets you re-hear
    // a room you've already visited this session).
    if (engine.commentary && !engine.busy && !engine.dialogMode) {
      const def = engine.roomScene?.roomDef;
      if (def?.features?.length) {
        engine.resetNarration(def.id);
        engine.shouldNarrate(def.id); // claim it so room re-entry stays quiet
        engine.beginBusy();
        void engine.roomScene
          .narrateFeatures(def)
          .finally(() => engine.endBusy());
      }
    }
  }

  private updateMuteButton(): void {
    this.muteButton.setText(audio.muted ? '🔇' : '🔊');
  }

  // ---- verb grid ---------------------------------------------------------

  private buildVerbGrid(): void {
    const originX = 26;
    const originY = ROOM_H + 36;
    const colW = 128;
    const rowH = 38;
    VERBS.forEach((verb, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const t = this.add
        .text(originX + col * colW, originY + row * rowH, verbLabel(verb), {
          fontFamily: engine.theme.font,
          fontSize: '19px',
          fontStyle: 'bold',
          color: engine.theme.verb,
        })
        .setOrigin(0, 0.5)
        .setInteractive({ useHandCursor: true });
      t.on('pointerover', () => this.styleVerb(verb, true));
      t.on('pointerout', () => this.styleVerb(verb, false));
      t.on('pointerdown', () => {
        if (engine.menuOpen) return;
        if (engine.busy || engine.dialogMode) return this.skipLine();
        if (!engine.clickMayAct) return;
        engine.setVerb(engine.selectedVerb === verb ? null : verb);
      });
      this.verbTexts.set(verb, t);
      this.gameplayUI.add(t);
      // Its translation, small, right under it (games with glosses).
      if (engine.offersGloss) {
        const g = this.add
          .text(originX + col * colW + 1, originY + row * rowH + 12, '', {
            fontFamily: engine.theme.font,
            fontSize: '12px',
            fontStyle: 'italic',
            color: GLOSS_COLOR,
          })
          .setOrigin(0, 0)
          .setVisible(false);
        this.verbGlosses.set(verb, g);
        this.gameplayUI.add(g);
      }
    });
  }

  private styleVerb(id: VerbId, hover: boolean): void {
    const t = this.verbTexts.get(id);
    if (!t) return;
    const th = engine.theme;
    if (engine.selectedVerb === id && !this.watching) t.setColor(th.verbSelected);
    else t.setColor(hover ? th.verbHover : th.verb);
  }

  // ---- inventory ---------------------------------------------------------

  private buildInventory(): void {
    const originX = 470;
    const originY = ROOM_H + 26;
    const slotW = 104;
    const slotH = 58;
    for (let row = 0; row < INV_SLOTS_Y; row++) {
      for (let col = 0; col < INV_SLOTS_X; col++) {
        const x = originX + col * (slotW + 8);
        const y = originY + row * (slotH + 8);
        // A themed slot texture sits under the (then transparent) hit box,
        // which keeps its frame stroke for the item-in-hand highlight.
        if (engine.theme.slot) {
          this.gameplayUI.add(this.add.image(x, y, engine.theme.slot).setOrigin(0));
        }
        const bg = this.add
          .rectangle(x, y, slotW, slotH, 0x262038, engine.theme.slot ? 0 : 1)
          .setOrigin(0)
          .setInteractive({ useHandCursor: true });
        this.styleSlot(bg, false);
        const icon = this.add
          .image(x + slotW / 2, y + slotH / 2, '__DEFAULT')
          .setVisible(false);
        const slotIndex = row * INV_SLOTS_X + col;
        bg.on('pointerdown', (pointer: Phaser.Input.Pointer) =>
          this.onSlotClick(slotIndex, pointer)
        );
        bg.on('pointerover', () => this.onSlotHover(slotIndex, true));
        bg.on('pointerout', () => this.onSlotHover(slotIndex, false));
        this.invSlots.push({ bg, icon, itemId: null });
        this.gameplayUI.add(bg);
        this.gameplayUI.add(icon);
      }
    }
    const arrowStyle = {
      fontFamily: engine.theme.font,
      fontSize: '22px',
      color: engine.theme.verb,
    };
    this.invPrev = this.add
      .text(440, ROOM_H + 55, '▲', arrowStyle)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.changePage(-1));
    this.invNext = this.add
      .text(440, ROOM_H + 115, '▼', arrowStyle)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.changePage(1));
    this.gameplayUI.add(this.invPrev);
    this.gameplayUI.add(this.invNext);
  }

  /** Slot frame: highlighted for the item in hand; otherwise a thin frame,
   *  hidden when the theme draws its own slot art. */
  private styleSlot(bg: Phaser.GameObjects.Rectangle, inHand: boolean): void {
    if (inHand) bg.setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(engine.theme.verbSelected).color);
    else bg.setStrokeStyle(1, SLOT_FRAME, engine.theme.slot ? 0 : 1);
  }

  private changePage(dir: number): void {
    const pageSize = INV_SLOTS_X * INV_SLOTS_Y;
    const maxPage = Math.max(0, Math.ceil(engine.state.inventory.length / pageSize) - 1);
    this.invPage = Phaser.Math.Clamp(this.invPage + dir, 0, maxPage);
    this.refresh();
  }

  private onSlotClick(slotIndex: number, pointer?: Phaser.Input.Pointer): void {
    if (engine.menuOpen) return;
    if (engine.busy || engine.dialogMode) return this.skipLine();
    if (!engine.clickMayAct) return;
    const itemId = this.invSlots[slotIndex].itemId;
    if (!itemId) return;
    const item = engine.items[itemId];

    // Right-click an item: look at it, no verb needed.
    if (pointer?.rightButtonDown()) {
      void engine.runScript(item.lookAt, engine.strings.itemLook(item.name));
      return;
    }

    if (engine.pendingItem && engine.pendingItem !== itemId) {
      // Item-on-item combination; look up both directions.
      const other = engine.items[engine.pendingItem];
      const script = other.combine?.[itemId] ?? item.combine?.[engine.pendingItem];
      void engine.runScript(script, engine.strings.noCombine);
      return;
    }
    if (engine.selectedVerb === 'lookat') {
      void engine.runScript(item.lookAt, engine.strings.itemLook(item.name));
      return;
    }
    if (engine.selectedVerb === 'give') {
      engine.setPendingItem(itemId, 'give');
      return;
    }
    // An item usable on its own: Use + item, or a second click on it in hand.
    // (With forgiving items, Use + item first takes it in hand like any other.)
    const inHand = engine.pendingItem === itemId && engine.pendingItemVerb === 'use';
    if (item.use && (inHand || (engine.selectedVerb === 'use' && (!engine.forgivingItems || item.useNow)))) {
      void engine.runScript(item.use, engine.strings.defaultResponses.use);
      return;
    }
    // A second click on an item in hand that has no use of its own: say so
    // and put it away, instead of silently doing nothing.
    if (inHand && !item.use && engine.forgivingItems) {
      void engine.runScript(undefined, engine.strings.defaultResponses.use);
      return;
    }
    // 'use' or bare click both arm the item for "use X with ...".
    engine.setPendingItem(itemId, 'use');
  }

  private onSlotHover(slotIndex: number, over: boolean): void {
    const itemId = this.invSlots[slotIndex].itemId;
    this.hoverName = over && itemId ? engine.items[itemId].name : null;
    this.refreshSentence();
  }

  // ---- dialog choices ----------------------------------------------------

  setDialogMode(on: boolean): void {
    this.gameplayUI.setVisible(!on);
    if (!on) {
      engine.choicesShowing = false;
      this.choiceChangePage = null;
      this.choiceRebuild = null;
      this.choiceContainer.setVisible(false);
      this.choiceContainer.removeAll(true);
    }
    this.refreshSentence();
  }

  /** Show dialog choices; resolves with the picked index. Choices are laid
   *  out by their real (wrapped) height so they never overlap, and paginated
   *  when they don't all fit in the UI band. */
  presentChoices(texts: string[]): Promise<number> {
    this.choiceContainer.removeAll(true);
    this.choiceContainer.setVisible(true);
    engine.choicesShowing = true;
    engine.skipping = false; // a fast-forward always stops at a choice
    // Not picked by a click this soon, however they came up (a line skipped
    // or timed out, a choice without a line): it was meant for what was
    // there before, or is the second of a double-click (engine.clickMayAct).
    engine.guardClicks();

    const GAP = 5;
    /** How far a choice's translation tucks up under it (into the line's
     *  empty space below the baseline). */
    const GLOSS_TUCK = 3;
    const NAV_H = 22;
    const topY = ROOM_H + 10;
    const maxBottom = GAME_H - 6;

    return new Promise<number>((resolve) => {
      this.choiceResolve = resolve;

      const pick = (index: number) => {
        if (!this.choiceResolve || engine.menuOpen) return;
        // Not within 0.3 s of the choices coming up (engine.clickMayAct): a
        // click then would pick one nobody has read. Nor within 0.2 s of a
        // click refused so (engine.clickHeldBack): a burst of clicks
        // (skipping the lines before) picks nothing until it pauses, while a
        // deliberate click a moment after a refused one picks.
        if (!engine.clickMayAct || engine.clickHeldBack) {
          engine.refuseClick();
          return;
        }
        // Nor does a second click right after the pick act on what comes
        // up under the pointer (the verbs, once a choice ends the dialog
        // without a line).
        engine.guardClicks();
        const r = this.choiceResolve;
        this.choiceResolve = null;
        engine.choicesShowing = false;
        this.choiceChangePage = null;
        this.choiceRebuild = null;
        this.choiceContainer.setVisible(false);
        this.choiceContainer.removeAll(true);
        r(index);
      };

      const build = (): void => {
        this.choiceContainer.removeAll(true);
        // Build the (top-left anchored) choice objects and measure heights;
        // a translation (glosses on) sits right under its choice and answers
        // the pointer like it.
        const items = texts.map((text, i) => {
          const t = this.add
            .text(30, 0, `● ${text}`, {
              fontFamily: engine.theme.font,
              fontSize: '16px',
              color: '#9be89b',
              wordWrap: { width: GAME_W - 60 },
            })
            .setOrigin(0, 0)
            .setInteractive({ useHandCursor: true });
          const gloss = engine.glossOf(text);
          const g = gloss
            ? this.add
                .text(46, 0, gloss, {
                  fontFamily: engine.theme.font,
                  fontSize: '13px',
                  fontStyle: 'italic',
                  color: GLOSS_COLOR,
                  wordWrap: { width: GAME_W - 76 },
                })
                .setOrigin(0, 0)
                .setInteractive({ useHandCursor: true })
            : null;
          for (const o of g ? [t, g] : [t]) {
            o.on('pointerover', () => t.setColor('#ffe066'));
            o.on('pointerout', () => t.setColor('#9be89b'));
            o.on('pointerdown', () => pick(i));
            this.choiceContainer.add(o);
          }
          return { t, g, h: t.height + (g ? g.height - GLOSS_TUCK : 0) };
        });
        // Translated choices are two lines each: pack them a little closer so
        // four still share a page.
        const gap = items.some((it) => it.g) ? 3 : GAP;

        // Greedy pack into pages; reserve nav space only if multi-page.
        const pack = (reserve: number) => {
          const avail = maxBottom - topY - reserve;
          const pages: Array<Array<(typeof items)[number]>> = [];
          let cur: Array<(typeof items)[number]> = [];
          let used = 0;
          for (const it of items) {
            if (used + it.h > avail && cur.length) {
              pages.push(cur);
              cur = [];
              used = 0;
            }
            cur.push(it);
            used += it.h + gap;
          }
          if (cur.length) pages.push(cur);
          return pages;
        };
        let pages = pack(0);
        if (pages.length > 1) pages = pack(NAV_H);
        const multi = pages.length > 1;

        const nav = this.add
          .text(30, maxBottom - NAV_H + 4, '', {
            fontFamily: engine.theme.font,
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#8f7fd4',
          })
          .setOrigin(0, 0)
          .setInteractive({ useHandCursor: true });
        nav.on('pointerover', () => nav.setColor('#ffe066'));
        nav.on('pointerout', () => nav.setColor('#8f7fd4'));
        this.choiceContainer.add(nav);

        let page = 0;
        const render = () => {
          for (const it of items) {
            it.t.setVisible(false);
            it.g?.setVisible(false);
          }
          let y = topY;
          for (const it of pages[page]) {
            it.t.setPosition(30, y).setVisible(true);
            it.g?.setPosition(46, y + it.t.height - GLOSS_TUCK).setVisible(true);
            y += it.h + gap;
          }
          nav.setVisible(multi).setText(engine.strings.moreChoices(page + 1, pages.length));
        };
        const changePage = (dir: number) => {
          if (!multi) return;
          page = (page + dir + pages.length) % pages.length;
          render();
          // Other choices under the pointer now: not picked by a click this
          // soon (engine.clickMayAct).
          engine.guardClicks();
        };
        nav.on('pointerdown', () => changePage(1));
        this.choiceChangePage = changePage; // wheel paging (see wheel handler)
        render();
      };
      build();
      this.choiceRebuild = build;
    });
  }

  // ---- shared ------------------------------------------------------------

  update(): void {
    const watching = engine.blankSentenceInScenes && engine.busy && !engine.interruptible;
    if (watching === this.watching) return;
    this.watching = watching;
    this.refresh();
  }

  refresh(): void {
    // Verb colors.
    for (const verb of VERBS) this.styleVerb(verb, false);
    // Inventory page.
    const pageSize = INV_SLOTS_X * INV_SLOTS_Y;
    const inv = engine.state.inventory;
    const maxPage = Math.max(0, Math.ceil(inv.length / pageSize) - 1);
    this.invPage = Phaser.Math.Clamp(this.invPage, 0, maxPage);
    this.invSlots.forEach((slot, i) => {
      const itemId = inv[this.invPage * pageSize + i] ?? null;
      slot.itemId = itemId;
      if (itemId) {
        slot.icon.setTexture(engine.items[itemId].icon).setVisible(true);
      } else {
        slot.icon.setVisible(false);
      }
      this.styleSlot(slot.bg, !!itemId && engine.pendingItem === itemId && !this.watching);
    });
    this.invPrev.setVisible(this.invPage > 0);
    this.invNext.setVisible(this.invPage < maxPage);
    this.refreshSentence();
  }

  private refreshSentence(): void {
    if (engine.dialogMode || this.watching) {
      this.sentenceText.setText('');
      this.sentenceGloss.setVisible(false);
      return;
    }
    let head: string;
    if (engine.pendingItem && engine.pendingItemVerb) {
      const itemName = engine.items[engine.pendingItem].name;
      head =
        engine.pendingItemVerb === 'give'
          ? engine.strings.giveTo(itemName)
          : engine.strings.useWith(itemName);
    } else if (engine.selectedVerb) {
      head = verbLabel(engine.selectedVerb);
    } else {
      head = engine.strings.walkTo;
    }
    this.sentenceText.setText(this.hoverName ? `${head} ${this.hoverName}` : head);
    // The translation beside it, glossary-style: "Schau an · Schreibtisch".
    const gHead = engine.glossOf(head);
    const gName = this.hoverName ? engine.glossOf(this.hoverName) : null;
    if (!gHead && !gName) {
      this.sentenceGloss.setVisible(false);
      this.sentenceText.setX(GAME_W / 2);
      return;
    }
    this.sentenceGloss.setText(this.hoverName ? `${gHead ?? head} · ${gName ?? this.hoverName}` : (gHead ?? head)).setVisible(true);
    const gap = 18;
    const total = this.sentenceText.width + gap + this.sentenceGloss.width;
    const left = GAME_W / 2 - total / 2;
    this.sentenceText.setX(left + this.sentenceText.width / 2);
    this.sentenceGloss.setX(left + this.sentenceText.width + gap);
  }

  /** A toast shows above the UI band; with the portrait strip up (a party of
   *  two or more) at the top of the picture, between the strip and the
   *  buttons in the other corner: near the portraits it often talks about, and
   *  clear of small members, who stand where it shows else; and while the
   *  options panel is open (which would hide it) just under the panel, over
   *  it. */
  private placeToast(): void {
    const t = this.toastText;
    const strip = engine.isMultiChar && !engine.menuOpen;
    const { fill, padX, padY } = STRIP_TOAST;
    t.setBackgroundColor(strip ? fill : '').setPadding(strip ? padX : 0, strip ? padY : 0);
    t.setOrigin(0.5, strip ? 0 : 0.5).setDepth(engine.menuOpen ? 30001 : 0);
    if (strip) {
      const { x, y, size, gap } = PORTRAIT;
      const left = x + engine.state.party.length * (size + gap);
      const buttons = [this.devButton, this.glossButton, this.optionsButton].filter((b) => !!b);
      const right = Math.min(...buttons.map((b) => b.getBounds().x)) - gap;
      t.setPosition((left + right) / 2, y).setWordWrapWidth(right - left - 2 * padX);
    } else t.setPosition(GAME_W / 2, engine.menuOpen ? MENU_TOAST_Y : ROOM_H - 24).setWordWrapWidth(GAME_W - 40);
  }

  /** How far down the portrait strip, or a toast beside it, reaches into the
   *  room picture between x1 and x2 (screen px; 0: neither shows there). */
  topTaken(x1: number, x2: number): number {
    if (!engine.isMultiChar) return 0;
    const { x, y, size, gap } = PORTRAIT;
    const strip = x1 < x + engine.state.party.length * (size + gap) - gap ? y + size : 0;
    const t = this.toastText;
    const toast = t.getBounds();
    const over = t.alpha > 0 && t.y === y && x1 < toast.right && x2 > toast.x;
    return over ? Math.max(strip, toast.bottom) : strip;
  }

  /** A short notice; it stays up 1.8 s, in a game for slow readers as long as
   *  it takes to read (engine.toastTime), then fades. */
  toast(message: string): void {
    const gloss = engine.glossOf(message);
    this.toastMessage = message;
    this.tweens.killTweensOf(this.toastText); // the one before, fading out
    this.toastText.setText(gloss ? `${message}\n${gloss}` : message).setAlpha(1);
    this.placeToast();
    this.toastTimer?.remove();
    this.toastTimer = this.time.delayedCall(engine.toastTime(message, gloss), () => this.fadeToast());
  }

  /** The notice `message` fades at once if none has replaced it (a hint whose
   *  step is done). Returns whether it was the last one shown. */
  dropToast(message: string): boolean {
    if (message !== this.toastMessage) return false;
    this.toastTimer?.remove();
    this.fadeToast();
    return true;
  }

  private fadeToast(): void {
    this.tweens.add({ targets: this.toastText, alpha: 0, duration: 400 });
  }
}
