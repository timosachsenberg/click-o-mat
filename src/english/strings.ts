import type { UIStrings } from '../engine/strings';
import { de, t } from './lang';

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
  defaultResponses: {
    give: t('I want to keep it.', 'Das will ich behalten.'),
    pickup: t("I don't need that.", 'Das brauche ich nicht.'),
    use: t("I can't use that.", 'Das kann ich nicht benutzen.'),
    open: t("I can't open that.", 'Das kann ich nicht öffnen.'),
    lookat: t("It's nothing special.", 'Das ist nichts Besonderes.'),
    push: t("It doesn't move.", 'Das bewegt sich nicht.'),
    close: t("It isn't open.", 'Das ist nicht offen.'),
    talkto: t("It can't talk.", 'Das kann nicht sprechen.'),
    pull: t("Nope. It doesn't move.", 'Nö. Das bewegt sich nicht.'),
  },
  cantReach: t("I can't go there.", 'Da kann ich nicht hingehen.'),
  noEffect: t("That doesn't work.", 'Das funktioniert nicht.'),
  notWanted: t("Nobody wants that here.", 'Das will hier keiner.'),
  noCombine: t("These things don't go together.", 'Diese Sachen passen nicht zusammen.'),
  itemLook: (item) => t(`Hmm. My ${item}.`, `Hm. Mein Ding: ${de(item)}.`),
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
  // The title screen shows no German help (and the help starts off), so
  // the tagline itself tells where to find it.
  tagline: 'Just Add Water! – an adventure in English · Deutsche Hilfe: DE-Knopf oder Taste G',
};
