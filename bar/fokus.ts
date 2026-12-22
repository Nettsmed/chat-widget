// Focus in a text field, the way a person expects to go on writing.

type Felt = HTMLTextAreaElement | HTMLInputElement;

/**
 * Focuses `felt`. A field that mounts with text (a kept draft) has its caret at the start: it goes to the end. A caret
 * the user has placed stays. Some inputs (email, number) have no selection to read.
 */
export function fokuserFelt(felt: Felt | null, valg: FocusOptions) {
  felt?.focus(valg);
  if (felt?.value && felt.selectionStart === 0 && felt.selectionEnd === 0) {
    felt.setSelectionRange(felt.value.length, felt.value.length);
  }
}
