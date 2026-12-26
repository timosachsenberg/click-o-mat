import type { MusicTrack } from '../engine/Audio';

/** Procedural chiptune loops for "Just Add Water!" (semitones from A4, one
 *  entry per 8th note): bouncy at home, busy at the market, a little march at
 *  school, the elephant gallop for the finale, a music box in the attic,
 *  the Singing Vikings' rock song on the roof, and chapter 4's rain, the
 *  dark under the bed, Mouse Town's march and its finale. */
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
  // Chapter 4 (chapter4-spec.md §9.4). The rainy Monday at home (bedroom,
  // attic, kitchen until F1; c4Enter plays it over the room's own track):
  // the `home` tune slowed to 96 bpm on a triangle lead, with soft "plink"
  // drops on the arp and no drums.
  'c4-rain': {
    bpm: 96,
    bassType: 'triangle',
    leadType: 'triangle',
    leadLevel: 0.45,
    echo: 0.25,
    bass: [-21, null, -14, null, -24, null, -17, null, -16, null, -21, null, -26, null, -19, null],
    lead: [7, 10, 15, 10, 12, null, 10, 7, 8, 12, 10, 7, 5, null, null, null],
    arp: [null, null, null, 27, null, null, null, null, null, 31, null, null, null, null, 24, null],
  },
  // The attic, right under the roof (§2.4 `rain4`): `c4-rain` with the rain
  // drumming on the roof (c4Music plays it there): soft, uneven noise ticks
  // and a dull tap now and then.
  'c4-rain-roof': {
    bpm: 96,
    bassType: 'triangle',
    leadType: 'triangle',
    leadLevel: 0.45,
    echo: 0.25,
    bass: [-21, null, -14, null, -24, null, -17, null, -16, null, -21, null, -26, null, -19, null],
    lead: [7, 10, 15, 10, 12, null, 10, 7, 8, 12, 10, 7, 5, null, null, null],
    arp: [null, null, null, 27, null, null, null, null, null, 31, null, null, null, null, 24, null],
    drums: { hat: 'oo.ooo.o.oo.oooo.o.oo.oo.o.ooo.o', snare: '.....o.......o......o........o..' },
  },
  // Under the bed: a low, slow triangle bass and a music-box lead in the
  // attic waltz's colour, a little spooky (A minor with a sharp fourth), quiet.
  'c4-under': {
    bpm: 72,
    bassType: 'triangle',
    leadType: 'triangle',
    leadLevel: 0.3,
    echo: 0.35,
    bass: [-36, null, null, null, -29, null, null, null, -30, null, null, null, -29, null, null, null],
    lead: [12, null, 15, null, 18, null, 19, null, 15, null, 12, null, 11, null, null, null],
  },
  // Mouse Town: a jaunty 2/4 march in F at 138 bpm, square lead, snare.
  'c4-mousemarch': {
    bpm: 138,
    bassType: 'triangle',
    leadType: 'square',
    leadDuty: 0.125,
    leadLevel: 0.5,
    bass: [-28, null, -21, null, -28, null, -21, null, -23, null, -16, null, -28, null, -21, null],
    lead: [8, 12, 15, 12, 20, null, 15, null, 13, 17, 15, 13, 12, null, 8, null],
    drums: { kick: 'x...x...', snare: '..x...xx' },
  },
  // The finale from F1 on: the `finale` gallop at 140 bpm, a little calmer,
  // with a clap on the "POP" beats.
  'c4-finale': {
    bpm: 140,
    bassType: 'triangle',
    leadDuty: 0.25,
    leadLevel: 0.5,
    bass: [-19, -12, -19, -12, -26, -19, -26, -19, -24, -17, -24, -17, -19, -12, -19, null],
    lead: [5, 9, 12, 9, 17, null, 12, null, 10, 14, 12, 10, 7, 9, 5, null],
    drums: { kick: 'x...x...', hat: 'o.o.o.o.', clap: '....x..x' },
  },

  // ---- chapter 5 (chapter5-spec.md §9.3) ----

  // Tuesday morning, at home and at school: the `home` tune, wide awake.
  'c5-morning': {
    bpm: 116,
    bassType: 'triangle',
    leadDuty: 0.25,
    leadLevel: 0.45,
    bass: [-21, null, -14, null, -24, null, -17, null, -16, null, -21, null, -26, null, -19, null],
    lead: [7, null, 10, 15, null, 12, 10, null, 8, null, 12, 10, null, 7, 5, null],
    drums: { kick: 'x...x...', hat: '..o...o.' },
  },
  // Big Ben's square: a march that hiccups (a beat missing, a squeak high up).
  'c5-square': {
    bpm: 120,
    bassType: 'triangle',
    leadType: 'square',
    leadDuty: 0.125,
    leadLevel: 0.45,
    bass: [-21, null, -14, null, -21, null, null, -14, -19, null, -12, null, -21, null, null, null],
    lead: [3, 7, 10, 7, 15, null, null, 27, 12, 10, 8, 5, 7, null, null, 27],
    drums: { kick: 'x...x...', snare: '..x..x.x' },
  },
  // Behind the clock face: tick, tock, 120 to the minute.
  'c5-clock': {
    bpm: 120,
    bassType: 'triangle',
    leadType: 'triangle',
    leadLevel: 0.3,
    echo: 0.25,
    bass: [-33, null, null, null, -26, null, null, null, -29, null, null, null, -26, null, null, null],
    lead: [12, null, null, 15, null, null, 19, null, null, 17, null, null, 14, null, null, null],
    drums: { hat: 'o.o.o.o.', clap: 'x...x...' },
  },
  // The canal in the evening: slow, few notes.
  'c5-canal': {
    bpm: 76,
    bassType: 'triangle',
    leadType: 'triangle',
    leadLevel: 0.35,
    echo: 0.35,
    bass: [-21, null, null, null, null, null, -14, null, -24, null, null, null, null, null, -17, null],
    lead: [7, null, null, null, 10, null, null, null, 12, null, null, 10, null, null, null, null],
  },
  // The goodbye: chapter 1's `home` tune, slow, on a music box.
  'c5-goodbye': {
    bpm: 80,
    bassType: 'triangle',
    leadType: 'triangle',
    leadLevel: 0.4,
    echo: 0.35,
    bass: [-21, null, null, null, -24, null, null, null, -16, null, null, null, -26, null, null, null],
    lead: [19, 22, 27, 22, 24, null, 22, 19, 20, 24, 22, 19, 17, null, null, null],
  },
};
