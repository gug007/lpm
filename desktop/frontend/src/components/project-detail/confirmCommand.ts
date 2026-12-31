import type { ActionInfo } from "../../types";
import { substituteCommand } from "./commandInputs";

const DOTS = "••••••";
// Characters no answer has, around each one as the command is put together.
const [OPEN, NAMED, CLOSE] = ["\uE000", "\uE001", "\uE002"];
const ANSWER = /\uE000(\d+)\uE001([^\uE002]*)\uE002/;

export interface CommandPart {
  text: string;
  /** An answer, or the name of a question that has none yet; the rest is the
   *  command's own. */
  from?: "answer" | "question";
}

/** The command a run of `action` would use with these answers, the secret ones
 *  as dots and each one left out as its question's name. */
export function commandParts(action: ActionInfo, values: Record<string, string>): CommandPart[] {
  const inputs = action.inputs ?? [];
  const given = Object.fromEntries(
    inputs.map((input) => [input.key, (values[input.key] ?? "").replace(/[\uE000-\uE002]/g, "")]),
  );
  const marked = substituteCommand((action.cmd ?? "").trim(), given, (text, key) => {
    const at = inputs.findIndex((input) => input.key === key);
    const { type, label } = inputs[at];
    const shown = !given[key] ? label || key : type === "password" ? DOTS : text;
    return `${OPEN}${at}${NAMED}${shown}${CLOSE}`;
  });
  // Splitting by a pattern with two groups leaves the command's own text at
  // every third place, then an answer's number and its text.
  const pieces = marked.split(ANSWER);
  const parts: CommandPart[] = [];
  for (let i = 0; i < pieces.length; i += 3) {
    if (pieces[i]) parts.push({ text: pieces[i] });
    if (i + 2 < pieces.length) {
      const answered = !!given[inputs[Number(pieces[i + 1])].key];
      parts.push({ text: pieces[i + 2], from: answered ? "answer" : "question" });
    }
  }
  return parts;
}

/** The command a run of `action` is about to use, with its answers filled in
 *  and the secret ones as dots. */
export function confirmCommand(action: ActionInfo, values: Record<string, string>): string {
  const secret = new Set(
    (action.inputs ?? []).filter((input) => input.type === "password" && values[input.key]).map((input) => input.key),
  );
  return substituteCommand(action.cmd ?? "", values, (text, key) => (secret.has(key) ? DOTS : text)).trim();
}
