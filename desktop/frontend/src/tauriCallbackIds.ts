// Tauri 2.12's registerCallback takes ids from getRandomValues(new Uint32Array(1))
// and Map.sets them over any live callback, which shows up as "invalid args
// `eventId` for command `unlisten`: invalid type: map, expected u32". Redraw live
// ids; drop this once Tauri skips them itself.
export function keepTauriCallbackIdsUnique(target: Window = window): void {
  const callbacks = target.__TAURI_INTERNALS__?.callbacks;
  if (!(callbacks instanceof Map)) return;
  const crypto = target.crypto;
  const draw = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = (array) => {
    do draw(array);
    while (array instanceof Uint32Array && array.length === 1 && callbacks.has(array[0]));
    return array;
  };
}
