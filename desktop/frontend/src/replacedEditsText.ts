import type { SavedEdits } from "./followApi";
import type { PutBackProblem } from "./store/replacedEdits";
import { sentence } from "./remoteStatus";

const baseName = (path: string) => path.split("/").pop() || path;

export function filesPhrase({ files, count }: Pick<SavedEdits, "files" | "count">): string {
  const [first, second] = files.map(baseName);
  if (!first) return "";
  if (count === 1) return first;
  if (count === 2 && second) return `${first} and ${second}`;
  return `${first} and ${count - 1} more`;
}

export function savedAt(id: string): string {
  return new Date(Number(id)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/// What a line about saved edits is called, among others: the files, and when.
export function editsLabel(saved: SavedEdits): string {
  return `${filesPhrase(saved) || "Your commits"} · ${savedAt(saved.id)}`;
}

export function problemText(problem: PutBackProblem): string {
  if (problem.kind === "gone") return "These edits are no longer saved. Newer ones took their place.";
  if (problem.kind === "failed") {
    return ["Couldn't put them back.", sentence(problem.reason), "They're still saved."].filter(Boolean).join(" ");
  }
  const { answer } = problem;
  const files = filesPhrase(answer);
  if (answer.ignored) {
    return `${files} ${answer.count === 1 ? "is" : "are"} in the way. Git ignores ${
      answer.count === 1 ? "it, so it" : "them, so they"
    } can't be saved first. Move ${answer.count === 1 ? "it" : "them"}, then try again.`;
  }
  const since = [files && `changed ${files}`, answer.commits && "made commits"].filter(Boolean).join(" and ");
  return `You've ${since} here since, so nothing was touched.${answer.paused ? " Syncing is paused." : ""}`;
}
