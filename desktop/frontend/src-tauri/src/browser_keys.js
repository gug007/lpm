// Runs in every frame of a browser tab's page before the page's own scripts
// (browser_keys.rs). While the page has the keyboard lpm hears none of it, so
// its Find and zoom shortcuts come from here, and only those the page itself
// left alone, as in any browser.
(() => {
  const SECRET = __LPM_KEYS_SECRET__;
  const CHANNEL = __LPM_KEYS_CHANNEL__;
  const MAC = __LPM_KEYS_MAC__;
  const W = window;
  const { stringify } = JSON;
  const wait = W.setTimeout.bind(W);
  const native = W.webkit?.messageHandlers?.[CHANNEL];
  const edge = native ? null : W.chrome?.webview;
  if (!native && !edge) return;
  const send = (native ?? edge).postMessage.bind(native ?? edge);
  const listen = W.addEventListener.bind(W);
  const unlisten = W.removeEventListener.bind(W);

  const actOf = (e) => {
    if (e.altKey || (MAC ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey)) return null;
    // lpm's own Find chord off a Mac has Shift, a page's has none.
    if (e.key.toLowerCase() === "f" || (e.code === "KeyF" && e.key > "\u007f")) return MAC && e.shiftKey ? null : "find";
    if (e.key === "=" || e.key === "+") return "zoomIn";
    if (e.key === "-" || e.key === "_") return "zoomOut";
    return e.key === "0" ? "zoomReset" : null;
  };

  listen(
    "keydown",
    (event) => {
      const act = event.isTrusted ? actOf(event) : null;
      if (!act) return;
      let done = false;
      const tell = () => {
        if (done || event.defaultPrevented) return;
        done = true;
        event.preventDefault();
        const message = { [CHANNEL]: { secret: SECRET, act } };
        send(native ? stringify(message) : message);
      };
      // Added now, so it runs after the page's own; a page that stops the event
      // on its way up is asked once it's over.
      listen("keydown", tell);
      wait(() => {
        unlisten("keydown", tell);
        tell();
      });
    },
    true,
  );
})();
