import type { KeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { chordLabel } from "../../keys";

/** What a prompt being edited where it was sent is kept under. */
export const editKey = (id: string) => `edit:${id}`;
const isEdit = (key: string) => key.startsWith("edit:");
const isWork = (key: string) => key.startsWith("work:");

/** ⌥⌘X, Ctrl+Alt+X off macOS: every fold in the chat shut. */
export const COLLAPSE_CHAT_CHORD: KeyboardShortcut = { key: "x", meta: true, alt: true, shift: false };
export const collapseChatLabel = () => chordLabel(COLLAPSE_CHAT_CHORD);

// Whether each part of the conversation the reader opened is open, by key,
// for as long as the conversation shows. Only the rows near the screen are
// drawn, so a row scrolled away and back is drawn anew and reads it from here;
// the parts drawn are told when the folds are shut all at once.
export class KeptFolds {
  private readonly open = new Map<string, boolean>();
  private readonly listeners = new Set<() => void>();
  /** Goes up each time the folds are shut all at once. */
  shuts = 0;
  /** Goes up each time a turn's work opens or shuts, which the rows drawn can turn on. */
  works = 0;

  get(key: string): boolean | undefined {
    return this.open.get(key);
  }

  has(key: string): boolean {
    return this.open.has(key);
  }

  set(key: string, open: boolean): void {
    this.open.set(key, open);
    if (isWork(key)) this.tell();
  }

  /** Opens one from outside its row, which is told when it's drawn. */
  show(key: string): void {
    this.open.set(key, true);
    this.tell();
  }

  /** A fold the reader has open, other than a prompt being edited. */
  anyOpen(): boolean {
    for (const [key, open] of this.open) if (open && !isEdit(key)) return true;
    return false;
  }

  /** The same folds for the chat's next showing, a prompt being edited put back. */
  copy(): KeptFolds {
    const folds = new KeptFolds();
    for (const [key, open] of this.open) if (!isEdit(key)) folds.open.set(key, open);
    return folds;
  }

  /** Every fold the reader opened back as it was first drawn. A prompt being edited stays. */
  shut(): void {
    this.forget(([, open]) => open);
  }

  /** Every fold back as it was first drawn, the ones the reader shut too. */
  reset(): void {
    this.forget(() => true);
  }

  private forget(which: (fold: [string, boolean]) => boolean): void {
    const gone = [...this.open].filter((fold) => !isEdit(fold[0]) && which(fold));
    for (const [key] of gone) this.open.delete(key);
    if (gone.length === 0) return;
    this.shuts += 1;
    this.tell();
  }

  private tell(): void {
    this.works += 1;
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}
