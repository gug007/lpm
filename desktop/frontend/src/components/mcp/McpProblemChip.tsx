import { AlertTriangle } from "lucide-react";
import type { McpProblem, McpProblemKind } from "../../mcpServers";
import { notFound } from "./mcpText";

const SHORT: Record<McpProblemKind, string> = {
  unreadable: "Can't edit",
  missing: "Not installed",
  approval: "Not allowed yet",
  trust: "Folder not trusted",
  differs: "Set up differently",
  accounts: "Some accounts",
  secret: "Secret in file",
  shadowed: "Replaced here",
  twice: "Defined twice",
};

// The one thing worth knowing about a server, short; the whole sentence on hover.
export function McpProblemChip({ problem }: { problem: McpProblem }) {
  return (
    <span
      title={problem.text}
      className="inline-flex items-center gap-1 rounded bg-[var(--accent-amber)]/12 px-1.5 py-px text-[10.5px] text-[var(--accent-amber-text)]"
    >
      <AlertTriangle size={9} aria-hidden />
      {problem.program ? notFound(problem.program) : (SHORT[problem.kind] ?? problem.kind)}
      <span className="sr-only">: {problem.text}</span>
    </span>
  );
}
