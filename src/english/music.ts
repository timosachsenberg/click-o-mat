import type { MusicTrack } from '../engine/Audio';

/** Procedural chiptune loops for "Just Add Water!" (semitones from A4, one
 *  entry per 8th note): bouncy at home, busy at the market, a little march at
 *  school, the elephant gallop for the finale, a music box in the attic and
 *  the Singing Vikings' rock song on the roof. */
export const EN_MUSIC: Record<string, MusicTrack> = {
  // Home (bedroom, kitchen): a bright, bouncy C major morning.
  home: {
    bpm: 126,
    bassType: 'triangle',
    leadDuty: 0.25,
    leadLevel: 0.55,
    bass: [-21, null, -14, null, -24, null, -17, null, -16, null, -21, null, -26, null, -19, null],
    lead: [7, 10, 15, 10, 12, null, 10, 7, 8, 12, 10, 7, 5, null, null, null],
    drums: { kick: 'x...x...', hat: '..o...o.' },
  },
  // Crumpet Street Market: a busy little street-organ tune in F.
  market: {
    bpm: 132,
    bassType: 'triangle',
    leadDuty: 0.25,
    leadLevel: 0.55,
    bass: [-16, -9, -16, -9, -23, -16, -23, -16, -21, -14, -21, -14, -16, -9, -16, null],
    lead: [12, null, 15, 12, 8, null, 12, null, 10, 13, 12, 10, 7, null, 3, null],
    arp: [null, 3, null, 8, null, 1, null, 5, null, 3, null, 7, null, 3, null, 8],
    drums: { kick: 'x...', hat: '..o.' },
  },
  // School (canteen, classroom): a small, slightly pompous march in G.
  school: {
    bpm: 112,
    bassType: 'triangle',
    leadType: 'square',
    leadLevel: 0.45,
    bass: [-26, null, -19, null, -26, null, -19, null, -21, null, -14, null, -19, null, -26, null],
    lead: [10, null, 10, 12, 14, null, 10, null, 15, 14, 12, 10, 12, null, 5, null],
    drums: { kick: 'x...x...', snare: '..x...xo' },
  },
  // The finale: a giant baby elephant galloping out of school, in D.
  finale: {
    bpm: 150,
    bassType: 'triangle',
    leadDuty: 0.25,
    leadLevel: 0.6,
    bass: [-19, -12, -19, -12, -26, -19, -26, -19, -24, -17, -24, -17, -19, -12, -19, null],
    lead: [5, 9, 12, 9, 17, null, 12, null, 10, 14, 12, 10, 7, 9, 5, null],
    drums: { kick: 'x..x..x.', hat: 'oooooooo', clap: '....x...' },
  },
  // The old attic (chapter 2, day and evening): a slow music-box waltz in C
  // (3/4: six 8ths a bar, 4 bars), a soft celesta-like lead, no drums.
  attic: {
    bpm: 84,
    bassType: 'triangle',
    leadType: 'triangle',
    leadLevel: 0.4,
    echo: 0.3,
    bass: [-21, null, -14, null, -14, null, -24, null, -17, null, -17, null, -28, null, -21, null, -21, null, -26, null, -19, null, -19, null],
    lead: [7, null, 10, null, 15, null, 12, null, 15, null, 19, null, 8, null, 12, null, 15, null, 14, null, 10, null, 5, null],
  },
  // The Singing Vikings (chapter 3, the roof, from the count-in to the TOOT):
  // chiptune rock in D minor on the plant's "la la LAAA" (A, A, high D), over
  // Dm, Bb, C, A. The roof developer may tune it by ear (spec §9.3).
  vikings: {
    bpm: 140,
    bassType: 'triangle',
    leadType: 'square',
    leadDuty: 0.25,
    leadLevel: 0.6,
    echo: 0.15,
    bass: [-19, -19, -7, -19, -19, -19, -7, -19, -23, -23, -11, -23, -23, -23, -11, -23, -21, -21, -9, -21, -21, -21, -9, -21, -24, -24, -12, -24, -24, -17, -14, -12],
    lead: [0, null, 0, null, 5, null, null, null, 3, null, 1, null, -2, null, null, null, 0, null, 0, null, 7, null, 5, null, 3, null, 1, null, 0, null, null, null],
    drums: { kick: 'x..xx...', snare: '..x...x.', hat: 'oooooooo' },
  },
};
