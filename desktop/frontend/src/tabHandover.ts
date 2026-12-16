// Splitting a pane or moving a tab takes the tab's view down and draws it anew
// in one go, so what goes with a tab waits a moment for the tab to be back.
const leaving = new Map<string, ReturnType<typeof setTimeout>>();

/** Runs `gone` once the tab is down for good. */
export function unlessTabIsBack(key: string, gone: () => void): void {
  clearTimeout(leaving.get(key));
  leaving.set(
    key,
    setTimeout(() => {
      leaving.delete(key);
      gone();
    }, 0),
  );
}

export function tabIsBack(key: string): void {
  clearTimeout(leaving.get(key));
  leaving.delete(key);
}
