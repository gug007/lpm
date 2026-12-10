// A draft from the phone, written into the editor, reads back as an edit here;
// pushed, it would only echo to the phone. Just that echo is held back: once the
// text here moves on from it, every draft goes to the phone, an empty one too.
export class RemoteDraftEcho {
  private last: string | null = null;

  /** A draft from the phone, now in the editor. */
  applied(text: string): void {
    this.last = text;
  }

  /** Whether the editor's draft, `text`, goes to the phone. */
  sends(text: string): boolean {
    if (text === this.last) return false;
    this.last = null;
    return true;
  }
}
