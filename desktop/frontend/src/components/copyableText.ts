// Reads with the controls in `el` left out (marked data-find-skip, as Find and
// reading aloud leave them out). They're hidden only while read, before anything is drawn.
function withoutControls(el: HTMLElement, read: () => string): string {
  el.setAttribute("data-copying", "");
  try {
    return read();
  } finally {
    el.removeAttribute("data-copying");
  }
}

/** The words `el` shows as they'd be copied. */
export const copyableText = (el: HTMLElement) => withoutControls(el, () => el.innerText);

/** The selected words, all of them in `el`, as they'd be copied. */
export const copyableSelection = (el: HTMLElement) =>
  withoutControls(el, () => document.getSelection()?.toString() ?? "").trim();
