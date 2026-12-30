import { useRef, useState, type ReactNode } from "react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { prWords } from "../gitForge";
import { prLook } from "../prLook";
import type { PullRequestInfo } from "../types";
import { PrMergeCard } from "./PrMergeCard";
import { ContextMenuShell } from "./ui/ContextMenuShell";

interface PrCardButtonProps {
  pr: PullRequestInfo;
  branch: string;
  projectName: string;
  projectPath: string;
  ahead?: number;
  behind?: number;
  className: string;
  // After its number.
  children?: ReactNode;
}

// A pull request by its state and number, title on hover. A click on an open one
// shows its card, to merge it from here; a merged or closed one opens on its site.
export function PrCardButton({ pr, branch, projectName, projectPath, ahead, behind, className, children }: PrCardButtonProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const look = prLook(pr);
  const words = prWords(pr);
  const isOpen = pr.state === "OPEN";
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => (isOpen ? setOpen((on) => !on) : BrowserOpenURL(pr.url))}
        aria-haspopup={isOpen ? "dialog" : undefined}
        aria-expanded={isOpen ? open : undefined}
        title={`${look.label} ${words.noun} ${words.ref(pr.number)}: ${pr.title}`}
        className={className}
      >
        <look.Icon size={12} aria-hidden style={{ color: look.color }} />
        <span className="tabular-nums">
          {words.short} {words.ref(pr.number)}
        </span>
        {children}
      </button>
      {open && isOpen && ref.current && (
        <ContextMenuShell anchor={ref.current} align="end" side="top" minWidth={380} onClose={() => setOpen(false)}>
          <PrMergeCard
            pr={pr}
            branch={branch}
            projectName={projectName}
            projectPath={projectPath}
            ahead={ahead}
            behind={behind}
            onClose={() => setOpen(false)}
          />
        </ContextMenuShell>
      )}
    </>
  );
}
