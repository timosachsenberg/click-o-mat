import Phaser from 'phaser';
import { engine } from './engine/Engine';
import { audio } from './engine/Audio';
import { BootScene } from './engine/BootScene';
import { TitleScene } from './engine/TitleScene';
import { RoomScene } from './engine/RoomScene';
import { UIScene } from './engine/UIScene';
import { GAME_W, GAME_H } from './engine/constants';
import { chooseRendererType, installCanvasTextureUploadFix } from './engine/renderCompat';
import type { GameContent } from './engine/Engine';

/** Other pages with a card for a game: with ?from=<key> in its link, the title
 *  screen leads back to that page instead of the start page. (A fixed list:
 *  an address in the URL itself could send players anywhere.) */
const CAME_FROM: Record<string, string> = {
  // For pupils: nobody gets from there to the adventure for over-16s.
  lernspiele: 'https://timosachsenberg.github.io/Lernspiele/',
};

/** Run one game in the page. (A module of its own, with everything that needs
 *  Phaser: the start page loads none of it, see main.ts.) */
export function play(content: GameContent): void {
  // The title screen's way back: the start page, or the page the player came from.
  const from = new URLSearchParams(location.search).get('from');
  engine.toAllGames = () => {
    if (from && Object.hasOwn(CAME_FROM, from)) {
      location.assign(CAME_FROM[from]);
      return;
    }
    const url = new URL(location.href);
    url.searchParams.delete('game');
    location.assign(url.toString());
  };

  // Developer mode: ?dev adds a scene picker to the UI (jump to any room);
  // ?dev=<scene id> also starts the game right in that scene.
  const dev = new URLSearchParams(location.search).get('dev');
  if (dev !== null) {
    engine.devMode = true;
    engine.devStart = dev || null;
  }

  // Debugging aid: inspect engine/audio state from the browser console (dev only).
  if (import.meta.env.DEV) {
    Object.assign(window as unknown as Record<string, unknown>, { __engine: engine, __audio: audio });
  }

  // Right-click is a game input (default verb), not a context menu.
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // Some GPUs/drivers corrupt the alpha channel of canvas-backed WebGL
  // textures, turning every procedural sprite and Text object into an opaque
  // black box — and the corruption can be invisible to upload-side probes.
  // renderCompat.ts documents the details: the Canvas renderer is the default
  // (immune, and plenty fast at this resolution); ?renderer=webgl opts into
  // WebGL, where canvas uploads are rerouted through ImageData as a hardening.
  installCanvasTextureUploadFix();

  engine.registerContent(content);
  new Phaser.Game({
    type: chooseRendererType(),
    width: GAME_W,
    height: GAME_H,
    parent: 'app',
    backgroundColor: '#000000',
    render: { premultipliedAlpha: false },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, TitleScene, RoomScene, UIScene],
  });
}
