import type { RunFiles } from "../../todoResult";
import { demoConversation, recordPrompt, recordStep } from "../agents/transcript";
import { leftIn, turnsSince } from "../agents/turnFiles";
import type { CommandMap } from "../backend";
import { lineCounts } from "./changeText";
import { projectAt } from "./state";

// What the runs of the sample's to-dos left behind: a chat from last week, and
// which files a run of this visit changed.
export const TOKENIZER_TODO = "Cache the tokenizer between runs";
const TOKENIZER_SESSION = "todo-tokenizer";
export const TOKENIZER_CHAT = `claude/${TOKENIZER_SESSION}`;

export function seedTodoRun(at: number): void {
  if (demoConversation(TOKENIZER_SESSION).length > 0) return;
  recordPrompt(TOKENIZER_SESSION, TOKENIZER_TODO, at);
  const text = "The tokenizer is saved next to the model and loaded from there. A second run starts in 2 seconds instead of 40.";
  recordStep(TOKENIZER_SESSION, { kind: "text", text }, at + 5 * 60 * 1000);
}

export const todoRunCommands: CommandMap = {
  todo_run_files: ({ cwd, session, since, until }): RunFiles | null => {
    const sessionId = String(session).split("/")[1] ?? "";
    const from = Number(since) - 10_000;
    const within = (at: number) => at >= from && at <= Number(until);
    if (!demoConversation(sessionId).some((item) => item.kind === "prompt" && within(item.at ?? 0))) return null;
    const files = new Map<string, { path: string; added: number; removed: number }>();
    for (const [, turn] of turnsSince(sessionId, from)) {
      if (!within(turn.at)) continue;
      for (const [path, { added, removed }] of leftIn(turn)) {
        const had = files.get(path);
        files.set(path, { path, added: (had?.added ?? 0) + added, removed: (had?.removed ?? 0) + removed });
      }
    }
    const changes = (projectAt(String(cwd))?.git.changes ?? []).map((c) => ({ path: c.path, ...lineCounts(c) }));
    return { files: [...files.values()], before: changes.map((c) => c.path).filter((path) => !files.has(path)) };
  },
};
