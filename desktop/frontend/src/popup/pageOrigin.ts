import script from "../../../../mobile/shared/web/popup/page-errors.js?raw";
import { scriptJson } from "./scriptJson";

/** A mini app's page within the document lpm wrote it into, so an error's line
 *  reads as the page's own (see mobile/shared/web/popup/page-errors.js). */
export interface PageOrigin {
  /** What the page is called: its file's name, else the app's title. */
  name: string;
  /** Where the files beside it are served, when it has any. */
  base: string;
  /** The page's line that lpm's part went into. */
  at: number;
  /** How many lines that part added. */
  added: number;
  /** How far it moved the rest of that line. */
  shift: number;
}

const CHANNEL = "lpmPageErrors";

const lines = (text: string) => text.split("\n").length - 1;
const lastLine = (text: string) => text.length - (text.lastIndexOf("\n") + 1);

export function pageOrigin(
  html: string,
  offset: number,
  snippet: string,
  { name, base }: { name: string; base?: string },
): PageOrigin {
  const before = html.slice(0, offset);
  return {
    name,
    base: base ? base.slice(0, base.lastIndexOf("/") + 1) : "",
    at: lines(before) + 1,
    added: lines(snippet),
    shift: lastLine(snippet) - lastLine(before),
  };
}

/** The script that tells the window around a framed page what goes wrong in it. */
export function framedErrorsScript(origin: PageOrigin): string {
  return script
    .replace("__LPM_ERRORS_KEY__", () => '"__lpmErrors"')
    .replace("__LPM_ERRORS_CHANNEL__", () => scriptJson(CHANNEL))
    .replace("__LPM_ERRORS_PAGE__", () => scriptJson({ ...origin, framed: true }));
}

/** What a framed page posted about its errors, if that's what it posted. */
export function framedReport(message: unknown): string | null {
  const report = (message as Record<string, unknown> | null)?.[CHANNEL];
  return typeof report === "string" ? report : null;
}

/** Has a framed page's script forget what it told so far. */
export const CLEAR_FRAMED = { [CHANNEL]: "clear" };
