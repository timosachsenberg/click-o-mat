import type { MusicTrack } from '../engine/Audio';
import type { AudioAsset } from '../engine/types';

/** A music file for a room's assets: `public/audio/<key>.mp3`, rendered by
 *  `tools/gen-music.mjs`. Loaded, it replaces the procedural track of the
 *  same key below (which stays as the fallback until the file has loaded). */
export const musicFile = (key: string): AudioAsset => ({ key, url: `${import.meta.env.BASE_URL}audio/${key}.mp3` });

/** Procedural chiptune loops (semitones from A4; one entry per 8th note).
 *  The jukebox songs and the disco use the generator's analog colours (warm
 *  bass, drums, pulse lead, echo) so they sit next to the rendered songs. */
export const GOA_MUSIC: Record<string, MusicTrack> = {
  // The dorm kitchen the morning after: a slow, hungover bossa in A minor,
  // the lead a little out of breath.
  'wg-kater': {
    bpm: 72,
    bassType: 'triangle',
    leadType: 'triangle',
    leadLevel: 0.7,
    bass: [-24, null, -17, null, -24, -17, null, null, -22, null, -15, null, -26, -19, null, null],
    lead: [3, null, null, 2, 0, null, null, null, -2, null, 0, null, -5, null, null, null],
  },
  // A fire engine's two-tone horn (Martinshorn): A and D, over and over.
  martinshorn: {
    bpm: 48,
    bassType: 'triangle',
    leadType: 'square',
    leadLevel: 0.6,
    bass: [null, null, null, null],
    lead: [0, 5, 0, 5],
  },
  // The Picasso: a lazy, slightly wistful Kneipen-Schlager shuffle in F.
  'pub-theme': {
    bpm: 84,
    bassType: 'triangle',
    leadType: 'triangle',
    bass: [-28, null, -21, null, -26, null, -21, null, -31, null, -24, null, -26, null, -24, null],
    lead: [8, null, 7, 8, 12, null, 10, 8, 7, null, 5, 3, 5, null, null, null],
  },
  // The Neckarbrücke: a lazy Sunday barcarole in D, swaying like a punt.
  'neckar-theme': {
    bpm: 92,
    bassType: 'triangle',
    leadType: 'triangle',
    bass: [-19, null, -12, -7, -14, null, -7, -2, -12, null, -5, 0, -17, null, -12, -5],
    lead: [9, null, 7, 9, 12, null, null, 10, 9, null, 7, 5, 7, null, null, null],
  },
  // The Epplehaus: a scrappy little offbeat number leaking out of the Plenum.
  'epple-theme': {
    bpm: 126,
    bassType: 'square',
    leadType: 'triangle',
    bass: [-24, null, -12, null, -24, null, -12, -14, -19, null, -7, null, -21, null, -9, -12],
    lead: [null, 7, null, 7, 10, null, 7, 3, null, 5, null, 5, 8, 7, 3, null],
  },
  // ---- the Hölderlinturm: one tune, three time layers -------------------------------
  // The house style: a dreamy waltz-ish air in A minor, Hölderlin at the window.
  'turm-toon': {
    bpm: 80,
    bassType: 'triangle',
    leadType: 'triangle',
    bass: [-24, null, -17, null, -20, null, -17, null, -26, null, -19, null, -22, null, -19, null],
    lead: [0, null, 3, 7, 12, null, 10, 7, 5, null, 3, 2, 3, null, null, null],
  },
  // 1987: the same tune, as a beepy square-wave chiptune, twice as fast.
  'turm-pixel': {
    bpm: 150,
    bassType: 'square',
    leadType: 'square',
    bass: [-24, -12, -24, -12, -26, -14, -26, -14, -29, -17, -29, -17, -22, -10, -22, -10],
    lead: [12, 15, 19, 24, 22, 19, 17, 15, 14, 15, 17, 14, 15, null, 12, null],
  },
  // The cartoon reel: a silent-film piano rag, oom-pah bass and all.
  'turm-modern': {
    bpm: 168,
    bassType: 'triangle',
    leadType: 'triangle',
    bass: [-24, null, -12, null, -17, null, -12, null, -22, null, -10, null, -19, null, -12, null],
    lead: [0, 4, 7, 12, null, 9, 7, null, 5, 9, 12, null, 11, 7, 4, null],
  },
  // The edge of the forest: nothing but the Goa's bass, far off behind the trees.
  'wald-wummern': {
    bpm: 128,
    bassType: 'sine',
    leadType: 'sine',
    bass: [-36, null, -36, null, -36, null, -36, null, -36, null, -36, null, -36, null, -36, -24],
    lead: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  },
  // The Goa itself: rolling psytrance bass, a squelchy arpeggio.
  'goa-theme': {
    bpm: 140,
    bassType: 'square',
    leadType: 'sawtooth',
    bass: [-33, -21, -21, -21, -33, -21, -21, -21, -31, -19, -19, -19, -36, -24, -24, -24],
    lead: [3, 10, 15, 10, 3, 10, 17, 10, 5, 12, 15, 12, 0, 7, 12, 7],
  },
  // ---- the jukebox -----------------------------------------------------------------
  // "Du hast mein Herz am Pfandautomat vergessen": slow, heartbroken, in C.
  'song-pfand': {
    bpm: 76,
    warmBass: true,
    leadDuty: 0.25,
    leadLevel: 0.8,
    echo: 0.35,
    arp: [-9, -5, -2, -5, -12, -9, -5, -9, -7, -4, 0, -4, -14, -10, -7, -10],
    drums: { kick: 'x.......', hat: '..o...o.' },
    bassType: 'triangle',
    leadType: 'triangle',
    bass: [-21, null, -14, null, -24, null, -17, null, -19, null, -12, null, -26, null, -19, null],
    lead: [7, null, 5, 3, 3, null, null, 0, 2, null, 3, 5, 3, null, null, null],
  },
  // "Barfuß am Baggersee": summer in a bottle, all major sixths.
  'song-baggersee': {
    bpm: 118,
    warmBass: true,
    leadDuty: 0.25,
    echo: 0.25,
    drums: { kick: 'x...x...', snare: '..o...x.', hat: 'oxoxoxox' },
    bassType: 'triangle',
    leadType: 'square',
    bass: [-21, -9, -14, -9, -19, -7, -14, -7, -17, -5, -12, -5, -19, -7, -14, -7],
    lead: [3, 7, 10, 7, 12, null, 10, 7, 5, 8, 12, 8, 7, null, 3, null],
  },
  // "Polonaise bis nach Wanne-Eickel": oom-pah, everybody hands on shoulders.
  'song-polonaise': {
    bpm: 140,
    warmBass: true,
    leadDuty: 0.125,
    drums: { kick: 'x...x...', snare: '..x...x.', hat: '.x.x.x.x', clap: '..o...o.' },
    bassType: 'square',
    leadType: 'square',
    bass: [-26, null, -14, null, -19, null, -14, null, -26, null, -14, null, -21, null, -14, null],
    lead: [5, 5, 9, 9, 12, 12, 9, null, 7, 7, 10, 10, 14, 12, 10, null],
  },
  // "Noch einen auf die Gemütlichkeit" — the verse sways along…
  'song-gemuetlichkeit': {
    bpm: 112,
    warmBass: true,
    leadLevel: 0.9,
    echo: 0.3,
    arp: [-9, -5, -2, -5, -9, -4, 0, -4, -9, -5, -2, -5, -7, -2, 2, -2],
    drums: { kick: 'x...o...', hat: '..o...o.' },
    bassType: 'triangle',
    leadType: 'triangle',
    bass: [-21, null, -9, null, -16, null, -9, null, -21, null, -9, null, -14, null, -11, null],
    lead: [3, null, 5, 7, 7, null, 5, 3, 2, null, 3, 5, 3, null, null, null],
  },
  // …and the refrain hammers it home: ♫ Trink, trink, trink! ♫
  'song-gemuetlichkeit-refrain': {
    bpm: 112,
    warmBass: true,
    leadDuty: 0.125,
    drums: { kick: 'x...x...', snare: '..x...x.', hat: 'oxoxoxox', clap: '..x...x.' },
    bassType: 'square',
    leadType: 'square',
    bass: [-21, -9, -16, -9, -21, -9, -16, -9, -14, -2, -16, -4, -21, -9, -21, null],
    lead: [12, null, 12, null, 12, null, null, null, 10, 12, 14, 12, 10, 7, 3, null],
  },

  // What plays in the Partykiller's head while he dances: four on the floor.
  'disco-theme': {
    bpm: 124,
    warmBass: true,
    leadDuty: 0.25,
    echo: 0.3,
    drums: { kick: 'x.x.x.x.', hat: '.x.x.x.x', clap: '..x...x.' },
    bassType: 'square',
    leadType: 'square',
    bass: [-24, -12, -24, -12, -22, -10, -22, -10, -27, -15, -27, -15, -26, -14, -26, -14],
    lead: [12, null, 15, 12, null, 19, null, 17, 15, null, 12, null, 10, 12, null, null],
  },
};
