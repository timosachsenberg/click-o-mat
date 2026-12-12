import type { ActorDef } from '../engine/types';

export const ACTORS: Record<string, ActorDef> = {
  player: {
    id: 'player',
    name: 'Ich',
    talkColor: '#ffd38a',
    textureSet: 'raver',
    speed: 240,
  },
  ali: {
    id: 'ali',
    name: 'Ali',
    talkColor: '#9fd6ff',
    textureSet: 'ali',
    // Polishing a glass whenever he isn't talking.
    stance: () => 'polish',
  },
  hilde: {
    id: 'hilde',
    name: 'Wilde Hilde',
    talkColor: '#ffb0d8',
    textureSet: 'hilde',
    // Always dancing, music or not.
    stance: () => 'dance',
  },
  cop: {
    id: 'cop',
    name: 'Partykiller',
    talkColor: '#9be89b',
    textureSet: 'cop',
    // His frames carry extra room above the cap (snoring z's).
    headroom: 12,
    // Seated and watchful (idle), until three ouzos have him dance himself to sleep.
    stance: (state) => (state.getFlag('copAsleep') ? 'sleep' : undefined),
  },
  // The swan on the Neckar is a layer; this is its voice when it hisses.
  schwan: { id: 'schwan', name: 'Schwan', talkColor: '#f8f4ec', textureSet: 'voice' },
  kahn: {
    id: 'kahn',
    name: 'Stocherkahn',
    talkColor: '#c8f09a',
    textureSet: 'punt',
    // Drawn small for crisp downscaling into the distance; big up close.
    baseScale: 1.3,
    // The poler's cap sits a little below the frame top.
    headroom: 14,
    stance: (state) => (state.getFlag('puntSunk') ? 'gone' : undefined),
  },
  floh: {
    id: 'floh',
    name: 'Flaschenfloh',
    talkColor: '#c4ec7a',
    textureSet: 'floh',
  },
  otto: {
    id: 'otto',
    name: 'Otto R.',
    talkColor: '#55ffff',
    textureSet: 'otto',
    speed: 150,
    // Otto lives in the pixel layer only (turmEra 1) — until he's out.
    stance: (state) => ((state.getFlag<number>('turmEra') ?? 0) !== 1 || state.getFlag('ottoFree') ? 'gone' : undefined),
  },
  // The pigeon on the döner stand's table.
  doenertaube: { id: 'doenertaube', name: 'Taube', talkColor: '#d8d8ea', textureSet: 'taube2', baseScale: 0.85 },
  // The döner man behind his counter: drawn into the backdrop, this is his voice.
  doenermann: { id: 'doenermann', name: 'Dönermann', talkColor: '#ffc07a', textureSet: 'voice' },
  // The fire fighter on the kitchen's balcony ladder: drawn as a room layer,
  // this is his voice.
  feuerwehr: { id: 'feuerwehr', name: 'Feuerwehrmann', talkColor: '#ff9a6a', textureSet: 'voice' },
  // The DJ on the Goa's stage: drawn into the backdrop, this is his voice.
  dj: { id: 'dj', name: 'DJ', talkColor: '#ffe23a', textureSet: 'voice' },
  // The Goa's bouncer: a gnome in a felt sauna hat, knee-high to a raver.
  tuersteher: { id: 'tuersteher', name: 'Goazwerg', talkColor: '#8ae8ff', textureSet: 'tuersteher', baseScale: 0.6, headroom: 18 },
  // Otto R.'s voice on the tower's intercom, out on the promenade: never seen.
  ottoTuer: {
    id: 'ottoTuer',
    name: 'Otto R.',
    talkColor: '#55ffff',
    textureSet: 'voice',
  },
  // The furniture with pie eyes in the tower's cartoon layer: drawn into the
  // backdrop, these are its voices (black and white, like the film). The
  // whole blank frame counts as headroom, so a line sits right where the
  // actor stands.
  sofa: { id: 'sofa', name: 'Sofa', talkColor: '#f4f0e4', textureSet: 'voice', headroom: 120 },
  faesser: { id: 'faesser', name: 'Fässer', talkColor: '#d8d4c8', textureSet: 'voice', headroom: 120 },
  sockel: { id: 'sockel', name: 'Sockel', talkColor: '#ffffff', textureSet: 'voice', headroom: 120 },
  // The cartoon mouse's squeak (the mouse itself is a layer).
  mausStimme: { id: 'mausStimme', name: 'Maus', talkColor: '#ffffff', textureSet: 'voice', headroom: 120 },
  // A pigeon at the edge of the forest that pops the balloon.
  waldtaube: { id: 'waldtaube', name: 'Taube', talkColor: '#d8d8ea', textureSet: 'taube', baseScale: 0.9 },
  // The Put-Put pigeon at the tower's door (the Epplehaus pigeon, on loan).
  taubeTuer: { id: 'taubeTuer', name: 'Put-Put-Taube', talkColor: '#d8d8ea', textureSet: 'taubepapagei', baseScale: 0.9 },
  // The pigeons in front of the Epplehaus: eight of them, two plumages.
  ...Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7, 8].map((n): [string, ActorDef] => [
      `taube${n}`,
      { id: `taube${n}`, name: 'Taube', talkColor: '#d8d8ea', textureSet: n === 3 ? 'taubepapagei' : n % 3 === 0 ? 'taube2' : 'taube', speed: 90, baseScale: 0.9 },
    ])
  ),
};
