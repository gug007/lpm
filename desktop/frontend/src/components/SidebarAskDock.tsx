import type { ReactNode, RefObject } from "react";
import type { AskDock } from "../sidebarAskDock";
import type { SidebarAgentRowsProps } from "./SidebarAgentRows";
import { SidebarDockedAsk } from "./SidebarDockedAsk";
import { SidebarDockFrame } from "./SidebarDockFrame";

interface SidebarAskDockProps {
  dock: AskDock;
  listRef: RefObject<HTMLElement | null>;
  /** The line for the other agents past this end, if any. */
  line: ReactNode;
  onNext: () => void;
  onFold: () => void;
  onUnfold: () => void;
  onOpenAgent: SidebarAgentRowsProps["onOpenAgent"];
}

/** One end of the project list, holding a question from past it. */
export function SidebarAskDock({ dock, listRef, line, onNext, onFold, onUnfold, onOpenAgent }: SidebarAskDockProps) {
  return (
    <SidebarDockFrame
      end={dock.end}
      label={dock.end === "above" ? "Waiting for you, further up" : "Waiting for you, further down"}
      listRef={listRef}
    >
      <SidebarDockedAsk
        key={dock.ask.id}
        dock={dock}
        listRef={listRef}
        onNext={onNext}
        onFold={onFold}
        onUnfold={onUnfold}
        onOpenAgent={onOpenAgent}
      />
      {line}
    </SidebarDockFrame>
  );
}
