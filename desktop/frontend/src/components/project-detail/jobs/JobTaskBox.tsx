import { ChevronDown } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { JobTask } from "../../../jobTask";
import { CopyMessageButton } from "./CopyMessageButton";

// What the automation was told to do, above the runs that did it: two lines of
// it, or all of it once opened. `children` is what else its runs go by.
export function JobTaskBox({ task, style, children }: { task: JobTask; style?: CSSProperties; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={style} className="mb-3 overflow-hidden rounded-[10px] bg-[var(--bg-secondary)]">
      <div
        onClick={open ? undefined : () => setOpen(true)}
        className={`flex items-start gap-2.5 py-2.5 pl-3 pr-2 text-[13px] leading-normal text-[var(--text-secondary)] ${
          open ? "" : "cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
        }`}
      >
        <span className="shrink-0 text-[12px] font-medium leading-[19.5px] text-[var(--text-muted)]">{task.by}</span>
        <p
          className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${task.code ? "font-mono text-[12px] leading-[19.5px]" : ""} ${
            open ? "max-h-[50vh] select-text overflow-y-auto whitespace-pre-wrap" : "line-clamp-2"
          }`}
        >
          {task.text}
        </p>
        <span className="-my-1 flex shrink-0 items-center" onClick={(e) => e.stopPropagation()}>
          {open && <CopyMessageButton text={task.text} label={task.code ? "Copy command" : "Copy"} />}
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label={open ? "Show less" : "Show all of it"}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </span>
      </div>
      {children}
    </div>
  );
}
