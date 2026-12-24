import type { RefObject } from "react";
import type { AgentDialogOption } from "../agentDialog";
import { prefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { useRowAsk } from "../hooks/useRowAsk";
import { useSettled } from "../hooks/useSettled";
import { askRow, type AskDock } from "../sidebarAskDock";
import type { SidebarAgentRowsProps } from "./SidebarAgentRows";
import { SidebarAgentAskCard } from "./SidebarAgentAskCard";
import { SidebarAskDockHeader } from "./SidebarAskDockHeader";
import { SidebarAskDockStrip } from "./SidebarAskDockStrip";

interface SidebarDockedAskProps {
  dock: AskDock;
  listRef: RefObject<HTMLElement | null>;
  onNext: () => void;
  onFold: () => void;
  onUnfold: () => void;
  onOpenAgent: SidebarAgentRowsProps["onOpenAgent"];
}

/** A docked question, whole or in one line. An agent whose question can't be
 *  read, as in a project not opened yet, still says who is waiting. */
export function SidebarDockedAsk({ dock, listRef, onNext, onFold, onUnfold, onOpenAgent }: SidebarDockedAskProps) {
  const { project, agent } = dock.ask;
  const open = () => onOpenAgent(project, agent);
  const { dialog, answer, waiting, stuck } = useRowAsk(project, agent, open);
  // It can turn up, unfold or give way to the next one right under a click.
  const settled = useSettled(`${dock.open} ${dialog?.question ?? ""}`);
  const pick = (option: AgentDialogOption) => {
    if (settled()) void answer(option);
  };

  const reveal = (viaKeyboard: boolean) => {
    const row = listRef.current && askRow(listRef.current, dock.ask);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    if (viaKeyboard) row.querySelector<HTMLElement>("[data-agent-row]")?.focus({ preventScroll: true });
  };

  if (!dock.open) return <SidebarAskDockStrip dock={dock} question={dialog?.question} onUnfold={onUnfold} />;
  return (
    <>
      <SidebarAskDockHeader dock={dock} onReveal={reveal} onNext={onNext} onFold={onFold} onOpen={open} />
      {dialog && (
        <div className="min-h-0 overflow-y-auto">
          <SidebarAgentAskCard
            dialog={dialog}
            lead="pl-2.5"
            waiting={waiting}
            stuck={stuck}
            onPick={pick}
            onOpen={open}
          />
        </div>
      )}
    </>
  );
}
