import type { GameState } from '../engine/GameState';

/**
 * Chapter 5's body swap, as the state has it (chapter5-spec.md §1.1). An
 * actor id always means the BODY; the one flag `c5Swap` says which pair has
 * changed minds, and `mindOf` is the only place that turns the two into a
 * mind. Rooms use it (and everything else of the chapter) through `c5.ts`;
 * it lives here, in a file that imports nothing, because `actors.ts` reads
 * it too and imports no chapter module.
 */

/** Everybody whose mind can move. */
export type Body = 'player' | 'peanut' | 'twigg' | 'dad' | 'numberseven';
/** The pairs (the values of `c5Swap`, besides `false`). */
export type SwapPair = 'twigg' | 'dad' | 'kit';

/** The two bodies of each pair. */
export const PAIRS: Record<SwapPair, readonly [Body, Body]> = {
  twigg: ['twigg', 'peanut'],
  dad: ['dad', 'numberseven'],
  kit: ['player', 'peanut'],
};

/** The pair that has changed minds now, or null. */
export function swapped(s: GameState): SwapPair | null {
  const v = s.getFlag('c5Swap');
  return s.getFlag('c5Started') && typeof v === 'string' && v in PAIRS ? (v as SwapPair) : null;
}

/** Whose mind is in body `id` (its own, unless its pair has changed). */
export function mindOf(s: GameState, id: string): string {
  const pair = swapped(s);
  if (!pair) return id;
  const [a, b] = PAIRS[pair];
  return id === a ? b : id === b ? a : id;
}

const BADGES: Record<string, string> = {
  player: 'badge-kit',
  peanut: 'badge-peanut',
  twigg: 'badge-twigg',
  dad: 'badge-dad',
  numberseven: 'badge-seven',
};

/** The badge of body `id` (`ActorDef.badge`): the head of the mind in it, while that is not its own. */
export function badgeOf(s: GameState, id: string): string | undefined {
  const mind = mindOf(s, id);
  return mind === id ? undefined : BADGES[mind];
}
