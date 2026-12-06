import { NotePromptOrigin } from "../../bridge/commands";
import { sentText } from "./pending";
import type { PromptOrigin } from "./types";

// Tells the Mac a prompt lpm typed in came from Send later or dictation, so its
// conversation marks it once the agent writes it down.
export function notePromptOrigin(
  projectName: string,
  terminalId: string,
  input: string | string[],
  via: "later" | "dictated",
  name?: string,
): void {
  const text = sentText(input);
  if (text) void NotePromptOrigin(projectName, terminalId, text, via, name ?? null).catch(() => {});
}

// What a prompt's origin mark says.
export function originLabel(origin: PromptOrigin): string {
  switch (origin.via) {
    case "phone":
      return "lpm Link";
    case "automation":
      return origin.name ? `Automation · ${origin.name}` : "Automation";
    case "dictated":
      return "Dictated";
    case "claude":
      return "From Claude";
    case "later":
      if (origin.name === "done") return "Sent when done";
      if (origin.name === "limit") return "Sent after the limit reset";
      return "Sent later";
  }
}
