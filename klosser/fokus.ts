// Focus in a text field of the sheet, the way a person expects to go on writing.

type Felt = HTMLTextAreaElement | HTMLInputElement;

/** Fields that have had the focus since they were mounted: their caret is the user's. */
const brukt = new WeakSet<EventTarget>();

/** The sheet reports every focus in it here, the browser's own too. */
export const merkBrukt = (felt: EventTarget) => { brukt.add(felt); };

/**
 * Focuses `felt`. A field just mounted with text (a kept draft) has its caret at the start: it goes to the end. After
 * that the caret stays where it is. Some inputs (email, number) have no selection to read.
 */
export function fokuserFelt(felt: Felt | null, valg: FocusOptions) {
  if (!felt) return;
  const ny = !brukt.has(felt);
  felt.focus(valg);
  if (ny && felt.value && felt.selectionStart === 0 && felt.selectionEnd === 0) {
    felt.setSelectionRange(felt.value.length, felt.value.length);
  }
}
