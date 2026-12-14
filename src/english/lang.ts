/**
 * German help: every English text the player sees is written as
 * `t(english, german)`. It returns the English — so it goes anywhere a
 * string goes: hotspot and item names, lines, dialog choices — and remembers
 * the German, which the engine shows under or beside the English while the
 * player has the translation switched on (GameContent.gloss, the DE button).
 *
 *   name: t('desk', 'Schreibtisch'),
 *   on: { lookat: t('My desk. Very tidy!', 'Mein Schreibtisch. Sehr ordentlich!') },
 *   await ctx.say('mum', t('Breakfast!', 'Frühstück!'));
 *
 * Texts built at run time (`t(`Room ${n}`, `Zimmer ${n}`)`) are remembered
 * when the code runs, before the engine shows them. A text shown without
 * a translation is collected in `engine.glossMisses` (the tests check it).
 */
const GERMAN = new Map<string, string>();

export function t(en: string, de: string): string {
  const known = GERMAN.get(en);
  if (known !== undefined && known !== de && import.meta.env.DEV) {
    console.warn(`lang.ts: "${en}" has two translations: "${known}" and "${de}"`);
  }
  GERMAN.set(en, de);
  return en;
}

/** The German of an English text (undefined if it has none) — for the
 *  engine's lookup, and for building translations from names. */
export function german(en: string): string | undefined {
  return GERMAN.get(en);
}

/** The German of a name inside a built translation, else the name itself. */
export const de = (en: string): string => GERMAN.get(en) ?? en;
