import type { UIStrings } from '../engine/strings';
import { c4Default, c4ItemLook } from './c4';
import { c5Default } from './c5';
import { de, t } from './lang';

/** Kit's defaults (chapter 1), everybody's before chapter 4. */
const KIT_DEFAULTS: UIStrings['defaultResponses'] = {
  give: t('I want to keep it.', 'Das will ich behalten.'),
  pickup: t("I don't need that.", 'Das brauche ich nicht.'),
  use: t("I can't use that.", 'Das kann ich nicht benutzen.'),
  open: t("I can't open that.", 'Das kann ich nicht öffnen.'),
  lookat: t("It's nothing special.", 'Das ist nichts Besonderes.'),
  push: t("It doesn't move.", 'Das bewegt sich nicht.'),
  close: t("It isn't open.", 'Das ist nicht offen.'),
  talkto: t("It can't talk.", 'Das kann nicht sprechen.'),
  pull: t("Nope. It doesn't move.", 'Nö. Das bewegt sich nicht.'),
};
const CANT_REACH = t("I can't go there.", 'Da kann ich nicht hingehen.');
const NO_EFFECT = t("That doesn't work.", 'Das funktioniert nicht.');
const NOT_WANTED = t("Nobody wants that here.", 'Das will hier keiner.');
const NO_COMBINE = t("These things don't go together.", 'Diese Sachen passen nicht zusammen.');

/**
 * The engine's UI text for the English game: English (that's what is being
 * learnt) and short, with the German for the translation switch. The verbs
 * stay the classic SCUMM ones; their German is the imperative of the German
 * SCUMM games.
 */
export const EN_STRINGS: Partial<UIStrings> = {
  verbs: {
    give: t('Give', 'Gib'),
    pickup: t('Pick up', 'Nimm'),
    use: t('Use', 'Benutze'),
    open: t('Open', 'Öffne'),
    lookat: t('Look at', 'Schau an'),
    push: t('Push', 'Drücke'),
    close: t('Close', 'Schließe'),
    talkto: t('Talk to', 'Rede mit'),
    pull: t('Pull', 'Ziehe'),
  },
  useWith: (item) => t(`Use ${item} with`, `Benutze ${de(item)} mit`),
  giveTo: (item) => t(`Give ${item} to`, `Gib ${de(item)} an`),
  walkTo: t('Walk to', 'Gehe zu'),
  // Getters (spec chapter4 §1.6.6): in chapter 4 the active character's own
  // default (Peanut's toots, Number Seven's squeaks, `c4Default` in c4.ts), in
  // chapter 5 first the one of the mind in that body (`c5Default` in c5.ts);
  // Kit's are the game's, and they are everybody's before chapter 4. The
  // engine keeps getters alive (never spread this object).
  defaultResponses: {
    get give() {
      return c5Default('give') ?? c4Default('give') ?? KIT_DEFAULTS.give;
    },
    get pickup() {
      return c5Default('pickup') ?? c4Default('pickup') ?? KIT_DEFAULTS.pickup;
    },
    get use() {
      return c5Default('use') ?? c4Default('use') ?? KIT_DEFAULTS.use;
    },
    get open() {
      return c5Default('open') ?? c4Default('open') ?? KIT_DEFAULTS.open;
    },
    get lookat() {
      return c5Default('lookat') ?? c4Default('lookat') ?? KIT_DEFAULTS.lookat;
    },
    get push() {
      return c5Default('push') ?? c4Default('push') ?? KIT_DEFAULTS.push;
    },
    get close() {
      return c5Default('close') ?? c4Default('close') ?? KIT_DEFAULTS.close;
    },
    get talkto() {
      return c5Default('talkto') ?? c4Default('talkto') ?? KIT_DEFAULTS.talkto;
    },
    get pull() {
      return c5Default('pull') ?? c4Default('pull') ?? KIT_DEFAULTS.pull;
    },
  },
  get cantReach() {
    return c5Default('cantReach') ?? c4Default('cantReach') ?? CANT_REACH;
  },
  get noEffect() {
    return c5Default('noEffect') ?? c4Default('noEffect') ?? NO_EFFECT;
  },
  get notWanted() {
    return c5Default('notWanted') ?? c4Default('notWanted') ?? NOT_WANTED;
  },
  get noCombine() {
    return c5Default('noCombine') ?? c4Default('noCombine') ?? NO_COMBINE;
  },
  itemLook: (item) => c5Default('itemLook') ?? c4ItemLook() ?? t(`Hmm. My ${item}.`, `Hm. Mein Ding: ${de(item)}.`),
  pickedUp: (item) => t(`Picked up: ${item}`, `Genommen: ${de(item)}`),
  gaveTo: (item, char) => t(`Gave ${item} to ${char}.`, `${de(item)} an ${de(char)} gegeben.`),

  // The engine never shows German for the options panel and the choice
  // pager, so these carry it themselves — always, so a beginner finds the
  // German help and the easy mode before switching anything on. Only the
  // centred rows: they fit the 400 px panel with both languages (the slider
  // labels, Save/Load and Yes/No sit too close together, and are words kids
  // know anyway).
  options: 'OPTIONS · OPTIONEN',
  // The text speed's left stop ("text waits for a click"): English only, like
  // the slider labels around it (the bilingual pair doesn't fit left of the
  // slider), and saying what waits — a bare "Click · Klick" would read like
  // the "(click · klick)" of the rows below, an order to click it. Its
  // toasts below carry the German like every toast.
  textSpeedHold: 'Text: click',
  glossState: (on) => `German help (Deutsch): ${on ? 'ON' : 'OFF'}  (G)`,
  difficultyState: (easy) => `Hints · Tipps: ${easy ? 'MORE · MEHR' : 'NORMAL'}  (click · klick)`,
  soundState: (muted) => `Sound · Ton: ${muted ? 'OFF' : 'ON'}  (click · klick)`,
  commentaryState: (on) => `Commentary · Kommentar: ${on ? 'ON' : 'OFF'}  (F2)`,
  saves: '— SAVES · SPIELSTÄNDE —',
  emptySlot: '— empty · leer —',
  confirmOverwrite: 'Overwrite? · Überschreiben?',
  confirmDelete: 'Delete? · Löschen?',
  close: 'Close · Schließen',
  moreChoices: (page, pages) => `▾ More choices · Mehr Antworten  (${page}/${pages})`,
  glossToast: (on) => (on ? t('German help: ON', 'Deutsche Hilfe: AN') : t('German help: OFF', 'Deutsche Hilfe: AUS')),
  difficultyToast: (easy) => (easy ? t('Easy mode: more hints', 'Einfacher Modus: mehr Tipps') : t('Normal mode', 'Normaler Modus')),
  soundToast: (muted) => (muted ? t('Sound off', 'Ton aus') : t('Sound on', 'Ton an')),
  commentaryToast: (on) => (on ? t('Commentary on', 'Kommentar an') : t('Commentary off', 'Kommentar aus')),
  holdToast: (on) => (on ? t('Text waits for a click', 'Text wartet auf Klick') : t('Text goes on by itself', 'Text läuft von selbst weiter')),
  notNow: t('Not now. Wait for the scene to end.', 'Nicht jetzt. Warte, bis die Szene vorbei ist.'),
  quickSaved: t('Saved.', 'Gespeichert.'),
  quickLoaded: t('Loaded.', 'Geladen.'),
  noQuickSave: t('There is no quick save.', 'Es gibt keinen Schnellspeicherstand.'),
  savedTo: (slot) => t(`Saved to ${slot}.`, `Gespeichert: ${slot}.`),
  loaded: (slot) => t(`Loaded ${slot}.`, `Geladen: ${slot}.`),
  deleted: (slot) => t(`Deleted ${slot}.`, `Gelöscht: ${slot}.`),
  saveFailed: t('Save failed.', 'Speichern hat nicht geklappt.'),
  loadFailed: t('Load failed.', 'Laden hat nicht geklappt.'),
  slotEmpty: t('That slot is empty.', 'Der Platz ist leer.'),
  // (In both languages, like the options panel.)
  confirmNewGame: 'A new game? Then your last game goes away!\nEin neues Spiel? Dann ist dein letztes Spiel weg!',
  // The title screen shows no German help (and the help starts off), so
  // the tagline itself tells where to find it.
  tagline: 'Just Add Water! – an adventure in English · Deutsche Hilfe: DE-Knopf oder Taste G',
};
