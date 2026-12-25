/** Makes a function that has `run` called when the window goes. Calling it again
 *  adds nothing. */
export function onPageHide(run: () => void): () => void {
  let hooked = false;
  return () => {
    if (hooked || typeof window === "undefined") return;
    hooked = true;
    window.addEventListener("pagehide", run);
  };
}
