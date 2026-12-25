export interface Recorder {
  take: (event: KeyboardEvent) => void;
  stop: () => void;
}

let waiting: Recorder | null = null;

function toRecorder(event: KeyboardEvent): void {
  waiting?.take(event);
}

// Capture-phase listeners on window run in the order they were added, so this
// one goes in before the app's own: while a recorder waits, a press reaches it
// and none of lpm's shortcuts.
export function installShortcutTrap(target: Window = window): void {
  target.addEventListener("keydown", toRecorder, true);
}

/** Sends every key press to this recorder until the returned function runs. One
 *  recorder waits at a time: the one before it is told to stop. */
export function waitForKeys(recorder: Recorder): () => void {
  installShortcutTrap();
  const before = waiting;
  waiting = recorder;
  before?.stop();
  return () => {
    if (waiting === recorder) waiting = null;
  };
}
