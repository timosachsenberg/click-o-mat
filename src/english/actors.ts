import { engine } from '../engine/Engine';
import type { ActorDef } from '../engine/types';
import { setReady } from './art/cast';
import { DAD_HEADROOM } from './art/cast/dad';
import { KIT_BASE_SCALE } from './art/cast/kit';
import { MOUSE_ROOM } from './art/cast/wanda';
import { t } from './lang';
import { type Body, badgeOf, mindOf } from './swap';

/**
 * Everybody in "Just Add Water!" (the art is in `art/cast.ts`). The bodiless
 * voices — people off-screen, painted crowds, Peanut squeaking from a shelf or
 * a paper bag — use the blank `voice` texture set: place one where the sound
 * comes from and let it talk.
 */

const voice = (id: string, name: string, talkColor: string): ActorDef => ({ id, name, talkColor, textureSet: 'voice' });

const KIT = '#ffd36e';
const PEANUT = '#d3dbe4';
const GRANDMA = '#ff9fcf';
const WANDA = '#9fd8ff';
const DAD = '#86c9ff';

/** Dad's stage-fright idle on `dad-viking` (art/cast/dad.ts names the pose). */
const DAD_SHY = 'shy';

/** Whether a texture set's art is loaded (its first front idle frame). */
const loaded = (set: string): boolean => !!engine.roomScene?.textures.exists(`${set}-front-idle-0`);

// ---- chapter 4 (chapter4-spec.md §5.3, §5.4) ----

/** Chapter 4 has started (`c4.ts` has `c4`; a copy, so this file imports no chapter module). */
const c4 = (): boolean => !!engine.state?.getFlag('c4Started');
/** A member holds an item (read without making a `chars` entry, as `state.hasItem` would). */
const holds = (id: string, item: string): boolean => {
  const s = engine.state;
  return !!s && s.party.includes(id) && !!s.chars[id]?.inventory.includes(item);
};
/**
 * Whether a whole texture set is in (its anims are registered after all its
 * frames; the cast's `setReady`). `loaded()` asks for the first frame only.
 */
const ready = (set: string): boolean => setReady(engine.roomScene, set);
/** The first of `sets` that is in, else `fallback` (so a room without the art never shows a missing texture). */
const firstReady = (sets: string[], fallback: string): string => sets.find(ready) ?? fallback;

// ---- chapter 5 (chapter5-spec.md §1.1, §1.2) ----

/** Chapter 5 has started (a copy of `c5.ts`'s `c5`). */
const c5 = (): boolean => !!engine.state?.getFlag('c5Started');
/**
 * The names a body goes by, by the mind in it: its own, or both while its
 * pair has changed (`Mrs Twigg (Peanut)`). Chapters 1–4 never swap.
 */
const NAMES: Record<Body, Partial<Record<Body, string>> & { own: string }> = {
  player: { own: t('Kit', 'Kit'), peanut: t('Kit (Peanut)', 'Kit (Peanut)') },
  peanut: { own: t('Peanut', 'Peanut'), twigg: t('Peanut (Mrs Twigg)', 'Peanut (Frau Twigg)'), player: t('Peanut (Kit)', 'Peanut (Kit)') },
  twigg: { own: t('Mrs Twigg', 'Frau Twigg'), peanut: t('Mrs Twigg (Peanut)', 'Frau Twigg (Peanut)') },
  dad: { own: t('Dad', 'Papa'), numberseven: t('Dad (Number Seven)', 'Papa (Nummer Sieben)') },
  numberseven: { own: t('Number Seven', 'Nummer Sieben'), dad: t('Number Seven (Dad)', 'Nummer Sieben (Papa)') },
};
/** The name of body `id` now (a getter's: the engine reads it at every use). */
export function bodyName(id: Body): string {
  const s = engine.state;
  return (s && NAMES[id][mindOf(s, id) as Body]) || NAMES[id].own;
}
/** The idle pose a mind brings into a body (§1.2), where the body's set has it. */
const HABITS: Record<string, string> = { 'twigg@peanut': 'strict', 'numberseven@dad': 'crouch', 'peanut@player': 'elephant' };
function habit(id: Body): string | undefined {
  const s = engine.state;
  const pose = s ? HABITS[`${mindOf(s, id)}@${id}`] : undefined;
  return pose && engine.roomScene?.anims.exists(`${ACTORS[id].textureSet}-${pose}-front`) ? pose : undefined;
}

/** Chapter 5: up on the clock room's sill, at the giant flower's nose: lines
 *  (Kit's, Peanut's) start higher then, over the flower's eyes. */
function upAtTheNose(id: Body): boolean {
  const a = engine.state?.currentRoom === 'clockroom' ? engine.roomScene?.actors.get(id) : undefined;
  return !!a && a.y < 345 && a.x > 400;
}

/** Each chapter-4 Peanut set's air above the art (the topmost opaque row of
 *  its idle, talk and walk frames, measured on the rendered frames; `peanut`
 *  keeps chapter 1's value). */
const PEANUT_HEADROOM: Record<string, number> = {
  peanut: 15,
  'peanut-scarf': 15,
  'peanut-rider': 21,
  'peanut-rider-cap': 22,
  'peanut-big': 59,
  'peanut-big-rider': 73,
  'peanut-big-rider-cap': 75,
};

export const ACTORS: Record<string, ActorDef> = {
  /** Kit Plum, 11. Tie and scarf show once she wears them (flags tieOn and
   *  scarfOn): the engine reads `textureSet` at every pose change, so a
   *  getter swaps the art after `ctx.repaint()`. */
  player: {
    id: 'player',
    get name() {
      return bodyName('player');
    },
    badge: (s) => badgeOf(s, 'player'),
    /** Chapter 5: Peanut's mind in her holds one arm up like a trunk. */
    stance: () => habit('player'),
    talkColor: KIT,
    get textureSet() {
      const s = engine.state;
      return `kit${s.getFlag('tieOn') ? '-tie' : ''}${s.getFlag('scarfOn') ? '-scarf' : ''}`;
    },
    portrait: 'portrait-kit',
    baseScale: KIT_BASE_SCALE,
    /** Kit's frame has ~40 px of air above her hair (room for Peanut), so
     *  her lines start at the hair — or above Peanut while `peanutonkit`
     *  rides on it (placed at her feet), like his own lines. The engine
     *  reads it on every frame of a line. */
    get headroom() {
      const actors = engine.roomScene?.actors;
      const kit = actors?.get('player');
      const peanut = actors?.get('peanutonkit');
      if (upAtTheNose('player')) return -28;
      return kit && peanut && Math.abs(peanut.x - kit.x) < 4 && Math.abs(peanut.y - kit.y) < 4 ? 13 : 38;
    },
    speed: 190,
  },
  /** Peanut, hamster-sized (on floors and desks). Chapter 4 (spec §5.3): a
   *  party member; Grandpa rides on his head from `c4GrandpaFound` until
   *  `c4Grown` (`-rider`), holding up the capsule while Peanut has it
   *  (`-cap`); under the bed the big sets (`peanut-big…`). Each only where the
   *  room loaded it, else the next smaller one, else `peanut`. */
  peanut: {
    id: 'peanut',
    get name() {
      return bodyName('peanut');
    },
    badge: (s) => badgeOf(s, 'peanut'),
    /** Chapter 5: Mrs Twigg's mind in him stands very straight. */
    stance: () => habit('peanut'),
    talkColor: PEANUT,
    get textureSet() {
      const s = engine.state;
      // Chapter 5: with Kit's scarf from the goodbye on (`c5Scarf`).
      if (s && c5()) return s.getFlag('c5Scarf') ? firstReady(['peanut-scarf'], 'peanut') : 'peanut';
      if (!s || !c4()) return 'peanut';
      const rider = !!s.getFlag('c4GrandpaFound') && !s.getFlag('c4Grown');
      const cap = rider && holds('peanut', 'xxl');
      const small = `peanut${rider ? '-rider' : ''}${cap ? '-cap' : ''}`;
      const sets = s.currentRoom === 'underbed' ? [`peanut-big${rider ? '-rider' : ''}${cap ? '-cap' : ''}`, small] : [small];
      if (cap) sets.push(sets[0].replace('-cap', ''));
      return firstReady(sets, 'peanut');
    },
    portrait: 'portrait-peanut',
    get headroom() {
      if (upAtTheNose('peanut')) return -66;
      return PEANUT_HEADROOM[this.textureSet as string] ?? 15;
    },
    speed: 90,
  },
  /** Peanut riding on Kit's hair: a frame as tall as Kit, placed at her feet
   *  (x, y + 1), so it scales and sorts like her. Same baseScale as Kit
   *  (KIT_BASE_SCALE: the art depends on it). */
  peanutonkit: { id: 'peanutonkit', name: t('Peanut', 'Peanut'), talkColor: PEANUT, textureSet: 'peanutonkit', baseScale: KIT_BASE_SCALE, headroom: 13 },
  /** Peanut after one drop of water: as big as a cat. */
  peanutcat: { id: 'peanutcat', name: t('Peanut', 'Peanut'), talkColor: PEANUT, textureSet: 'peanutcat', headroom: 31, speed: 70 },
  mouse: { id: 'mouse', name: t('mouse', 'Maus'), talkColor: '#f2d7b6', textureSet: 'mouse', headroom: 6, speed: 120 },
  /** Grandma Plum on in-line skates; her glasses go from her bun onto her
   *  nose in K2 (flag grandmaGlasses). */
  grandma: {
    id: 'grandma',
    name: t('Grandma', 'Oma'),
    talkColor: GRANDMA,
    /** Chapter 4 (spec §5.3): her big red headphones (`grandma-phones`, the
     *  kitchen loads it) until she sees Grandpa (`c4GrandmaSaw`), then her
     *  glasses. */
    get textureSet() {
      if (c4()) return engine.state.getFlag('c4GrandmaSaw') ? 'grandma-glasses' : firstReady(['grandma-phones'], 'grandma');
      return engine.state.getFlag('grandmaGlasses') ? 'grandma-glasses' : 'grandma';
    },
    /** Chapter 4: she waters the plants (`water`) until she knows (`c4GrandmaKnows`), where her set has the pose. */
    stance(s) {
      if (!s.getFlag('c4Started') || s.getFlag('c4GrandmaKnows')) return undefined;
      return engine.roomScene?.anims.exists(`${ACTORS.grandma.textureSet}-water-front`) ? 'water' : undefined;
    },
    baseScale: 0.85,
    speed: 220,
  },
  /** Mr Bellows. Chapter 3: his TURBO HAIR (`bellows-hair`) from
   *  `c3BellowsHair` on — room-only, so only where the room loaded it
   *  (BELLOWS_HAIR_ACTOR), else his cap. */
  bellows: {
    id: 'bellows',
    name: t('Mr Bellows', 'Herr Bellows'),
    talkColor: '#ffb36b',
    get textureSet() {
      return engine.state?.getFlag('c3BellowsHair') && engine.roomScene?.textures.exists('bellows-hair-front-idle-0') ? 'bellows-hair' : 'bellows';
    },
    /** The mane starts a little lower in its frame than his cap does: speech
     *  as close above it. */
    get headroom() {
      return this.textureSet === 'bellows-hair' ? 8 : 0;
    },
    baseScale: 1.1,
  },
  /** Mrs Dollop: scared on the bench (`dollop-eek`: knees together, ladle
   *  up, shaking — idle and talk alike) from the canteen intro until Peanut is
   *  in the pencil case. A texture set rather than a stance, because a stance
   *  only replaces idle: she would stand up straight to talk. */
  dollop: {
    id: 'dollop',
    name: t('Mrs Dollop', 'Frau Dollop'),
    talkColor: '#d7b0ff',
    get textureSet() {
      const s = engine.state;
      return s.getFlag('dollopScared') && !s.getFlag('dollopDown') ? 'dollop-eek' : 'dollop';
    },
    baseScale: 1.02,
  },
  /** Wanda sits at the canteen table (`wanda-sit`, seated in idle and talk)
   *  until she leaves with the peanuts (flag strawTaken: standing `wanda`).
   *  In chapter 2 Number Seven rides on her head (`wanda-mouse`), except
   *  while he is off it (flag mouseOff). */
  wanda: {
    id: 'wanda',
    name: t('Wanda', 'Wanda'),
    talkColor: WANDA,
    get textureSet() {
      const s = engine.state;
      // Chapter 5: he is back on her head, except while he stands in the room himself (D2–D6, E3).
      if (c5()) return (engine.roomScene?.actors.get('numberseven')?.x ?? -300) > -100 ? 'wanda' : 'wanda-mouse';
      // Chapter 4 (spec §1.6.8): Number Seven rides on her head until he hops
      // down in S13 (`sevenOnWanda` in c4.ts mirrors it as the flag-free
      // `c4WandaMouse` stage below).
      if (s?.getFlag('c4Started')) return s.getFlag('c4SevenFree') && !c4WandaMouse() ? 'wanda' : 'wanda-mouse';
      if (s?.getFlag('c2Started')) return s.getFlag('mouseOff') ? 'wanda' : 'wanda-mouse';
      return s?.getFlag('strawTaken') ? 'wanda' : 'wanda-sit';   // chapter 1, unchanged
    },
    /** `wanda-mouse` is MOUSE_ROOM (16) px taller (the mouse on her head),
     *  so her lines start where they always do. */
    get headroom() {
      return this.textureSet === 'wanda-mouse' ? MOUSE_ROOM : 0;
    },
    baseScale: 0.88,
  },
  /** Mrs Twigg. In chapter 2, down from Peanut's head, she has no pointer
   *  while Kit has it (`twigg-bare`, loaded by the canal; anywhere it is not
   *  loaded she keeps her pointer). */
  twigg: {
    id: 'twigg',
    get name() {
      return bodyName('twigg');
    },
    badge: (s) => badgeOf(s, 'twigg'),
    portrait: 'portrait-twigg',
    talkColor: '#a6ecc6',
    /** Chapter 3 (the canal, the roof): her tracksuit, one set per posture
     *  (art/cast/twigg.ts) — jogging (`twigg-jog`), out of breath once she
     *  has stopped at the canal (`twigg-puff`, `c3TwiggStopped`), on her
     *  flower pot from the drum scene on (`twigg-sit`, `c3TwiggJoined`).
     *  Each only where the room loaded it (TWIGG_JOG_CAST, TWIGG_ROOF_CAST),
     *  else the jogging one, else her chapter-2 rule. */
    get textureSet() {
      const s = engine.state;
      const has = (set: string) => !!engine.roomScene?.textures.exists(`${set}-front-idle-0`);
      // Chapter 5: her school clothes again, without the pointer (Kit takes it along).
      if (c5()) return firstReady(['twigg-bare', 'twigg'], 'voice');
      if (s?.getFlag('c3Started')) {
        const posture = s.getFlag('c3TwiggJoined') ? 'twigg-sit' : s.getFlag('c3TwiggStopped') ? 'twigg-puff' : 'twigg-jog';
        const set = [posture, 'twigg-jog'].find(has);
        if (set) return set;
      }
      const bare = !!s?.getFlag('twiggDown') && s.inventory.includes('pointer');
      return bare && has('twigg-bare') ? 'twigg-bare' : 'twigg';
    },
    /** On her pot she drums while the band plays (the roof's music: from
     *  `c3StageFright` to `c3PlantAsleep`). */
    stance(s) {
      return this.textureSet === 'twigg-sit' && s.getFlag('c3StageFright') && !s.getFlag('c3PlantAsleep') ? 'drum' : undefined;
    },
    /** Bent over (`puff`) or seated (`sit`, `drum`), her head is lower in
     *  the frame: speech right above it. It goes by the frame she shows
     *  (`<set>-<variant>-<pose>-<n>`), so walking, or jogging on the spot
     *  under `animate`, keeps the speech over her upright head. Measured
     *  from the frames: the head's top, less 2 px. */
    get headroom() {
      const key = engine.roomScene?.actors.get('twigg')?.sprite.texture.key ?? '';
      if (key.includes('-sittalk-') || key.startsWith('twigg-bare-front-sit-')) return 17; // chapter 5, on the clock room's stairs
      const m = /^twigg-(puff|sit)-(front|back|side)-(\w+)-\d+$/.exec(key);
      if (!m) return 0;
      const pose = m[3] === 'idle' || m[3] === 'talk' ? m[1] : m[3];
      const side = m[2] === 'side';
      if (pose === 'puff') return side ? 35 : 48;
      return pose === 'sit' || pose.startsWith('drum') ? (side ? 29 : 26) : 0;
    },
    baseScale: 1.0,
  },

  // ---- voices ----
  peanutvoice: voice('peanutvoice', t('Peanut', 'Peanut'), PEANUT),
  grandmavoice: voice('grandmavoice', t('Grandma', 'Oma'), GRANDMA),
  dadvoice: voice('dadvoice', t('Dad', 'Papa'), DAD),
  mumvoice: voice('mumvoice', t('Mum', 'Mama'), '#ffab8a'),
  drivervoice: voice('drivervoice', t('bus driver', 'Busfahrer'), '#e6e6e6'),
  crowdvoice: voice('crowdvoice', t('people', 'Leute'), '#e8dcc0'),
  statue: voice('statue', t('silver man', 'Silbermann'), '#dfe7f0'),
  classvoice: voice('classvoice', t('classmates', 'Klassenkameraden'), '#f4f0a0'),
  wandaclass: voice('wandaclass', t('Wanda', 'Wanda'), WANDA),
  grandpavoice: voice('grandpavoice', t('Grandpa', 'Opa'), '#ffd9a6'),

  // ---- chapter 2 voices (spec §2.2) ----
  /** Number Seven, Wanda's mouse, squeaking from her head (`sevenSay` in c2.ts places him). */
  seven: voice('seven', t('Number Seven', 'Nummer Sieben'), '#f2d7b6'),
  /** Mrs Twigg far away on the giant's head, seen from the market. */
  twiggvoice: voice('twiggvoice', t('Mrs Twigg', 'Frau Twigg'), '#a6ecc6'),
  /** Mrs Dollop on the phone (the school). */
  dollopvoice: voice('dollopvoice', t('Mrs Dollop', 'Frau Dollop'), '#d7b0ff'),
  /** The attic mice. */
  micevoice: voice('micevoice', t('mice', 'Mäuse'), '#f2d7b6'),
  /** Everybody at the canal at once (the chant, HOORAY, BEANS). */
  everybody: voice('everybody', t('everybody', 'alle'), '#ffffff'),
  /** The singing plant in the attic's drip bucket. */
  sprout: voice('sprout', t('singing plant', 'singende Pflanze'), '#9be36b'),
  /** The echo under the canal bridge. */
  echovoice: voice('echovoice', t('echo', 'Echo'), '#c8c8d8'),
  /** The dog asleep on BETTY's roof. */
  dog: voice('dog', t('dog', 'Hund'), '#d9b48a'),

  // ---- chapter 3 (spec §2.2) ----
  /** Dad (Mr Plum), out of the shower: in his bathrobe and pink shower cap
   *  (`dad`), and from THE VIKING on with the woolly gold trousers, the beard
   *  and the horned helmet (`dad-viking`, flag c3DadReady). The art is
   *  `art/cast/dad.ts` (`DAD_CAST`, loaded by the rooms that show him: the
   *  kitchen and the roof). Anywhere a set is not loaded he falls back to
   *  the other one, and with neither to the blank `voice` set, so a room
   *  without his art shows nothing rather than a missing-texture box. */
  dad: {
    id: 'dad',
    get name() {
      return bodyName('dad');
    },
    badge: (s) => badgeOf(s, 'dad'),
    portrait: 'portrait-dad',
    talkColor: DAD,
    get textureSet() {
      // Chapter 5: dressed for the day out.
      if (c5()) return firstReady(['dad-day', 'dad', 'dad-viking'], 'voice');
      const viking = !!engine.state?.getFlag('c3DadReady');
      const sets = viking ? ['dad-viking', 'dad'] : ['dad', 'dad-viking'];
      return sets.find(loaded) ?? 'voice';
    },
    /** Stage fright on the roof: from THE VIKING until Grandma's shower his
     *  knees knock (`dad-viking`'s shy idle). Only where the pose exists. */
    stance(s) {
      if (c5()) return habit('dad');
      if (!s.getFlag('c3DadReady') || s.getFlag('c3DadWatered')) return undefined;
      return engine.roomScene?.anims.exists(`${ACTORS.dad.textureSet}-${DAD_SHY}-front`) ? DAD_SHY : undefined;
    },
    /** His lines start just above the shower cap, or the horns. */
    get headroom() {
      // Chapter 5: Number Seven's mind in him crouches (measured: the hair's top, less 2 px).
      const key = engine.roomScene?.actors.get('dad')?.sprite.texture.key ?? '';
      if (/^dad-day-\w+-reach/.test(key)) return -14; // … and hangs on the lever: the badge over the bar
      const crouch = /^dad-day-(front|back|side)-crouch/.exec(key);
      if (crouch) return crouch[1] === 'side' ? 66 : 59;
      return DAD_HEADROOM[this.textureSet as string] ?? 0;
    },
    baseScale: 1.0,
  },
  /** The attic's talking cuckoo clock (the bird pops out of the clock's door). */
  cuckoo: voice('cuckoo', t('cuckoo', 'Kuckuck'), '#f2c46d'),
  /** Mr Bellows stuck in the round window on the roof (his puppet is not on
   *  the terrace then; the roof's `bellowsstuck` layer shows him). */
  bellowsvoice: voice('bellowsvoice', t('Mr Bellows', 'Herr Bellows'), '#ffb36b'),

  // ---- chapter 4 (spec §5.4) ----
  /** Number Seven, Wanda's mouse, as a party member (chapter 1's mouse
   *  drawing): `seven-big` under the bed and in Mouse Town, else `seven`;
   *  where a room did not load them, chapter 1's `mouse`. An NPC at `AWAY`
   *  until he joins in S13. */
  numberseven: {
    id: 'numberseven',
    get name() {
      return bodyName('numberseven');
    },
    badge: (s) => badgeOf(s, 'numberseven'),
    talkColor: '#f2d7b6',
    get textureSet() {
      const room = engine.state?.currentRoom;
      const sets = room === 'mousetown' || room === 'underbed' ? ['seven-big', 'seven'] : ['seven'];
      return firstReady(sets, 'mouse');
    },
    portrait: 'portrait-seven',
    get headroom() {
      const set = this.textureSet;
      return set === 'seven-big' ? 20 : set === 'seven' ? 7 : 6;
    },
    speed: 120,
  },
  /** Tiny Grandpa: in the parcel (`grandpa-tiny`) and behind the teddy under the bed (`grandpa-under`). */
  tinygrandpa: {
    id: 'tinygrandpa',
    name: t('Grandpa', 'Opa'),
    talkColor: '#ffd9a6',
    get textureSet() {
      return engine.state?.currentRoom === 'underbed' ? firstReady(['grandpa-under', 'grandpa-tiny'], 'voice') : firstReady(['grandpa-tiny'], 'voice');
    },
    get headroom() {
      return this.textureSet === 'grandpa-under' ? 1 : this.textureSet === 'grandpa-tiny' ? 5 : 0;
    },
    speed: 40,
  },
  /** Grandpa, big again (the kitchen, from F1). */
  grandpa: {
    id: 'grandpa',
    name: t('Grandpa', 'Opa'),
    talkColor: '#ffd9a6',
    get textureSet() {
      return firstReady(['grandpa'], 'voice');
    },
    /** In his armchair in the kitchen after chapter 4 (`sit`), where the set has it. */
    stance(s) {
      return s.getFlag('chapter4Done') && s.currentRoom === 'kitchen' && engine.roomScene?.anims.exists('grandpa-sit-front') ? 'sit' : undefined;
    },
    /** Seated, his hat is lower in the frame. */
    get headroom() {
      const s = engine.state;
      return s && this.stance?.(s) === 'sit' ? 26 : 14;
    },
    speed: 70,
    baseScale: 0.85,
  },
  /** Mouse Town's gate guard. */
  guard: {
    id: 'guard',
    name: t('guard', 'Wächter'),
    talkColor: '#c9d6e8',
    get textureSet() {
      return firstReady(['mouse-guard'], 'mouse');
    },
    get headroom() {
      return this.textureSet === 'mouse-guard' ? 5 : 6;
    },
    speed: 60,
  },
  /** The coach of Mouse Town's football team. */
  coach: {
    id: 'coach',
    name: t('coach', 'Trainer'),
    talkColor: '#ffe08a',
    get textureSet() {
      return firstReady(['mouse-coach'], 'mouse');
    },
    get headroom() {
      return this.textureSet === 'mouse-coach' ? 18 : 6;
    },
    speed: 90,
  },
  /** Big Brian, the goalkeeper. */
  keeper: {
    id: 'keeper',
    name: t('Big Brian', 'Big Brian'),
    talkColor: '#9fd3ff',
    get textureSet() {
      return firstReady(['mouse-keeper'], 'mouse');
    },
    get headroom() {
      return this.textureSet === 'mouse-keeper' ? 15 : 6;
    },
    speed: 90,
  },
  // ---- chapter 5 (spec §5, §6) ----
  /** The guard of Big Ben (`guard` is Mouse Town's). */
  benguard: {
    id: 'benguard',
    name: t('guard', 'Wächter'),
    talkColor: '#ff9a8a',
    get textureSet() {
      return firstReady(['guard'], 'voice');
    },
    /** The air his hat jumps into. */
    headroom: 30,
    speed: 80,
  },
  /** Peanut's mum: a large layer of the canal does the moving, this is her voice. */
  mama: voice('mama', t("Peanut's mum", 'Peanuts Mama'), '#c3b2e6'),
  /** The pigeon with Mr Bellows's mind (E4). */
  pigeonvoice: voice('pigeonvoice', t('pigeon', 'Taube'), '#c8c8d8'),
  /** Kit's voice where she has no body in the picture: her giant eye under the bed, the floorboards over Mouse Town (`kitSay`). */
  kitvoice: voice('kitvoice', t('Kit', 'Kit'), KIT),
};

/**
 * S13 (chapter4-spec.md §6.13): Number Seven still sits on Wanda's head after
 * `c4SevenFree`, until he hops down. `c4.ts` sets it (`c4Stage.sevenOnWanda`
 * through `setC4WandaMouse`); module state, not saved (no save falls inside
 * the scene).
 */
let wandaMouse = false;
/** For `c4.ts`: whether Seven is (still) on Wanda's head during S13. */
export const c4WandaMouse = (): boolean => wandaMouse;
/** For `c4.ts`: Seven is (still) on Wanda's head during S13. */
export function setC4WandaMouse(on: boolean): void {
  wandaMouse = on;
}
