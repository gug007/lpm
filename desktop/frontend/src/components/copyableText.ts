// The words `el` shows as they'd be copied, leaving out its controls (marked
// data-find-skip, as Find and reading aloud leave them out). They're hidden only while read, before anything is drawn.
export function copyableText(el: HTMLElement): string {
  el.setAttribute("data-copying", "");
  try {
    return el.innerText;
  } finally {
    el.removeAttribute("data-copying");
  }
}
