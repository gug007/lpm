import { ArrowUpRight } from "lucide-react";
import { useAppStore } from "../../store/app";
import type { HistoryMessage } from "../../store/messageHistory";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { HistoryRowLink } from "./HistoryRowLink";
import { SearchMarks } from "./SearchMarks";

interface HistoryRowSourceProps {
  message: HistoryMessage;
  // Name the project it was sent in, among every project's messages.
  showProject: boolean;
  search: string;
  // Shows the tab it was sent in; absent once that tab is closed.
  onShowTab?: () => void;
  // Opens a prompt longer than its row; absent for one that isn't, or is open.
  onShowAll?: () => void;
}

// Where a message was sent, and how often.
export function HistoryRowSource({ message, showProject, search, onShowTab, onShowAll }: HistoryRowSourceProps) {
  const project = useAppStore((s) => (showProject ? displayNameForProjectName(message.projectName, s.projects) : ""));
  const source = [project, message.terminalLabel].filter(Boolean).join(" · ");
  const sends = message.sends ?? 1;
  const parts = [
    message.machineName && <span className="truncate">{message.machineName}</span>,
    source &&
      (onShowTab ? (
        <HistoryRowLink title="Show this tab" onClick={onShowTab}>
          <span className="truncate underline decoration-[var(--text-muted)] underline-offset-2">
            <SearchMarks text={source} search={search} />
          </span>
          <ArrowUpRight aria-hidden size={11} className="shrink-0" />
        </HistoryRowLink>
      ) : (
        <span className="truncate">
          <SearchMarks text={source} search={search} />
        </span>
      )),
    sends > 1 && <span className="shrink-0">sent {sends} times</span>,
    onShowAll && (
      <HistoryRowLink onClick={onShowAll}>
        <span className="shrink-0 font-medium">Show all</span>
      </HistoryRowLink>
    ),
  ].filter(Boolean);
  return (
    <span className="flex w-full min-w-0 items-center gap-1 whitespace-nowrap text-[10px] leading-[15px] text-[var(--text-muted)]">
      {parts.map((part, i) => (
        <span key={i} className="flex min-w-0 items-center gap-1">
          {i > 0 && <span aria-hidden>·</span>}
          {part}
        </span>
      ))}
    </span>
  );
}
