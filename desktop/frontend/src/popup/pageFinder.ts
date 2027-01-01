import findScript from "../../src-tauri/src/browser_find.js?raw";
import keysScript from "../../src-tauri/src/browser_keys.js?raw";
import type { AskPage } from "../components/browser/useFindOnPage";
import type { FindResults } from "../components/terminal/terminalFind";
import { isMac } from "../platform";

const KEYS = "lpmPageKeys";
const ANSWER_WITHIN_MS = 5000;

// A framed page is another origin's, so lpm's own find script goes in with the
// page and is asked by message.
const ASKED = `addEventListener("message", function (event) {
  var asked = event.source === parent && event.data && event.data.lpmFind;
  if (!asked) return;
  event.stopImmediatePropagation();
  var found = null;
  try { found = find("__lpmFind", asked.query, asked.step, asked.stay); } catch (_) {}
  parent.postMessage({ lpmFound: { id: asked.id, found: found } }, "*");
});`;

/** The scripts that find text in a framed mini app's page, and tell of Find pressed there. */
export function framedFindScript(): string {
  const keys = keysScript
    .replace("__LPM_KEYS_SECRET__", '""')
    .replace("__LPM_KEYS_CHANNEL__", JSON.stringify(KEYS))
    .replace("__LPM_KEYS_MAC__", String(isMac))
    .replace("__LPM_KEYS_ZOOMS__", "false")
    .replace("__LPM_KEYS_FRAMED__", "true");
  return `(function () { var find = ${findScript.trim()};\n${ASKED} })();\n${keys}`;
}

/** Whether a framed page posted that Find was pressed on it. */
export function isFindPress(message: unknown): boolean {
  const pressed = (message as Record<string, { act?: unknown } | undefined> | null)?.[KEYS];
  return pressed?.act === "find";
}

function foundOf(answer: unknown): FindResults | null {
  if (typeof answer !== "string") return null;
  try {
    const [at, count, capped] = JSON.parse(answer) as unknown[];
    if (!Number.isInteger(at) || !Number.isInteger(count)) return null;
    return { index: (at as number) - 1, count: count as number, capped: capped === true };
  } catch {
    return null;
  }
}

/** Asks the page in a frame, which `hear` gives every message of. */
export class FramedFinder {
  private last = 0;
  private waiting = new Map<number, (found: FindResults | null) => void>();

  constructor(private readonly page: () => Window | null | undefined) {}

  ask: AskPage = (query, step, stay) =>
    new Promise((resolve) => {
      const id = ++this.last;
      const done = (found: FindResults | null) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        resolve(found);
      };
      const timer = setTimeout(() => done(null), ANSWER_WITHIN_MS);
      this.waiting.set(id, done);
      this.page()?.postMessage({ lpmFind: { id, query, step, stay } }, "*");
    });

  hear(message: unknown): boolean {
    const answer = (message as { lpmFound?: { id?: unknown; found?: unknown } } | null)?.lpmFound;
    if (!answer) return false;
    this.waiting.get(Number(answer.id))?.(foundOf(answer.found));
    return true;
  }
}
