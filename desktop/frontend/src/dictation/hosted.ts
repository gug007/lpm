// Whether the field's own box shows the recorder, and is on screen to show it.
export function hostedInPlace(field: HTMLElement | null): boolean {
  const scope = field?.closest("[data-dictation-scope]");
  if (!scope?.isConnected || scope.getClientRects().length === 0) return false;
  return scope.hasAttribute("data-dictation-host") || scope.querySelector("[data-dictation-host]") !== null;
}

// Whether that recorder can also send the prompt the words go into.
export function sendsDictation(field: HTMLElement | null): boolean {
  if (!hostedInPlace(field)) return false;
  return field?.closest("[data-dictation-scope]")?.querySelector('[data-dictation-host="sends"]') != null;
}
