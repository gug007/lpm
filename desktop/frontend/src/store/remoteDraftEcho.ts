// A draft from the phone, written into the editor, reads back as an edit here;
// pushed, it would only echo to the phone. Just that echo is held back: once the
// text here moves on from it, every draft goes to the phone, an empty one too, and
// so does the same text once it isn't the to-do it was.
export class RemoteDraftEcho {
  private last: { text: string; todoId?: string } | null = null;

  /** A draft from the phone, now in the editor as the to-do `todoId`, if it is one. */
  applied(text: string, todoId?: string): void {
    this.last = { text, todoId };
  }

  /** Whether the editor's draft, `text`, goes to the phone. */
  sends(text: string, todoId?: string): boolean {
    if (this.last?.text === text && this.last.todoId === todoId) return false;
    this.last = null;
    return true;
  }
}
