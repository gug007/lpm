import type { ReactNode, RefObject } from "react";
import { showAskRow } from "../showAskRow";
import type { ListEnd, SidebarAsk } from "../sidebarAskDock";
import type { SidebarAgentRowsProps } from "./SidebarAgentRows";
import { SidebarDockFrame } from "./SidebarDockFrame";
import { SidebarProblemStrip } from "./SidebarProblemStrip";

interface SidebarProblemDockProps {
  end: ListEnd;
  /** The agents stopped on a problem past this end, longest first. */
  problems: readonly SidebarAsk[];
  listRef: RefObject<HTMLElement | null>;
  /** The line for the agents past this end. */
  line: ReactNode;
  onOpenAgent: SidebarAgentRowsProps["onOpenAgent"];
}

/** One end of the project list, naming the agent that stopped past it. */
export function SidebarProblemDock({ end, problems, listRef, line, onOpenAgent }: SidebarProblemDockProps) {
  const [first] = problems;
  const open = () => {
    showAskRow(listRef.current, first);
    onOpenAgent(first.project, first.agent);
  };
  return (
    <SidebarDockFrame
      end={end}
      label={end === "above" ? "Stopped on a problem, further up" : "Stopped on a problem, further down"}
      listRef={listRef}
    >
      <SidebarProblemStrip end={end} problem={first} more={problems.length - 1} onOpen={open} />
      {line}
    </SidebarDockFrame>
  );
}
