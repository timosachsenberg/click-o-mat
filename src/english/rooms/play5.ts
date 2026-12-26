import type { ScriptContext } from '../../engine/ScriptContext';
import type { AmbientDef, Script, VerbId } from '../../engine/types';
import { type C5Reactions, PEANUT, TWIGG, idle, mindOf, say5, whoKey } from '../c5';
import { t } from '../lang';

/** Chapter 5, kitchen and classroom: what Mrs Twigg's body does with Peanut's mind in it. */

export const TOOT5 = t('TOOT!', 'TÖRÖÖ!');

/** Lips out, one arm a trunk: she says `line` with Peanut's own face. */
export async function tootSays(ctx: ScriptContext, line = TOOT5): Promise<void> {
  void ctx.animate(TWIGG, 'tootface', { talk: 'tootface' });
  ctx.sfx('toot');
  try {
    await say5(ctx, TWIGG, line);
  } finally {
    ctx.animate(TWIGG, null);
  }
}

/** Mrs Twigg's mind in Peanut speaks, very strict. */
export const strictSays = (ctx: ScriptContext, line: string): Promise<void> => say5(ctx, PEANUT, line, { pose: 'stricttalk' });

/** Peanut in Mrs Twigg does something (`line`: the sound he makes, or words
 *  he has heard), and somebody says a word about it. */
export const plays = (line: string, who?: string, comment?: string, act?: (ctx: ScriptContext) => Promise<void>): Script => async (ctx) => {
  await ctx.cutscene(async (c) => {
    if (act) await act(c);
    await tootSays(c, line);
    if (who && comment) await say5(c, who, comment);
  });
};

/** A few happy skips on the spot. */
export async function skips(ctx: ScriptContext, ms = 900): Promise<void> {
  await ctx.animate(TWIGG, 'skip', ms);
}

/** One answer for several verbs. */
export function verbs(list: VerbId[], r: C5Reactions[VerbId]): Partial<Record<VerbId, C5Reactions[VerbId]>> {
  return Object.fromEntries(list.map((v) => [v, r]));
}

/** A different answer every time, in turn. */
export function inTurn(...answers: Array<string | Script>): Script {
  let n = -1;
  return async (ctx) => {
    n = (n + 1) % answers.length;
    const a = answers[n];
    await (typeof a === 'string' ? say5(ctx, ctx.state.activeChar, a, whoKey(ctx.state, ctx.state.activeChar) === 'twigg@peanut' ? { pose: 'stricttalk' } : {}) : a(ctx));
  };
}

/** Now and then Peanut can't stand still in there, while he isn't the active one. */
export const playful: AmbientDef = {
  every: [5000, 11000],
  run: async (ctx) => {
    const s = ctx.state;
    if (mindOf(s, TWIGG) !== PEANUT || s.activeChar === TWIGG || !idle(ctx) || ctx.actor(TWIGG).x < 0) return;
    ctx.animate(TWIGG, Math.random() < 0.5 ? 'tootface' : 'skip');
    // (A scene that starts meanwhile finds her as she was.)
    for (let k = 0; k < 11 && idle(ctx); k++) await ctx.wait(100);
    ctx.animate(TWIGG, null);
  },
};
