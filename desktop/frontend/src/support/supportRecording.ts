import { plural } from "../projectArchive";

/** A click while lpm was recording, and the picture taken just after it. */
export interface RecordedClick {
  /** Milliseconds into the recording. */
  at: number;
  what: string;
  frame?: string;
}

export const RECORDING_LIMIT_MS = 60_000;

export function clock(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** What a click landed on, in the words the user saw: a control's name, or the field it was in. */
export function clickedWhat(target: Element): string {
  const control = target.closest("button, a, input, select, textarea, label, [role], [aria-label], [title]");
  const named =
    control?.getAttribute("aria-label") ||
    control?.getAttribute("title") ||
    control?.getAttribute("placeholder") ||
    (control instanceof HTMLElement ? control.innerText : "");
  const words = named
    ?.split("\n")
    .map((line) => line.trim())
    .find(Boolean);
  return words ? `"${words.length > 60 ? `${words.slice(0, 59)}…` : words}"` : "lpm's window";
}

export function recordingLabel(ms: number, clicks: number): string {
  return `Screen recording · ${clock(ms)}, ${plural(clicks, "click")}`;
}

/** The note an agent reads first: what was clicked when, each with its picture, and the video. */
export function recordingTimeline(video: string, ms: number, start: string | undefined, clicks: RecordedClick[]): string {
  const lines = [
    `A ${clock(ms)} screen recording of lpm's window, clicks circled: ${video}`,
    "",
    "What I clicked, each with a picture of the window half a second later:",
    ...(start ? [`0:00  the start  ${start}`] : []),
    ...clicks.map(({ at, what, frame }) => `${clock(at)}  clicked ${what}${frame ? `  ${frame}` : ""}`),
  ];
  if (!clicks.length) lines.push("(no clicks)");
  return lines.join("\n") + "\n";
}
