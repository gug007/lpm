"use client";

import { useId, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { workParts, type Step } from "./session-chat";
import { ROW, StepRow } from "./step-row";

// A finished turn as one line: how long it worked and what it did. Open, each
// step is a line of its own, and an edit opens on its diff.
export function WorkFold({ worked, steps }: { worked: string; steps: Step[] }) {
  const [open, setOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const listId = useId();
  return (
    <div className="overflow-hidden rounded-xl bg-[#242424]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className={`${ROW} h-[34px] text-[#b3b3b3] hover:text-[#e5e5e5]`}
      >
        <Check className="h-3 w-3 shrink-0 text-[#4ade80]" strokeWidth={2.75} aria-hidden />
        <span className="whitespace-nowrap">Worked {worked}</span>
        <span className="min-w-0 truncate text-[#919191]">{workParts(steps)}</span>
        <span className="flex-1" />
        <ChevronRight
          className={`h-3.5 w-3.5 shrink-0 text-[#919191] transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
          aria-hidden
        />
      </button>
      {open && (
        <ul id={listId} className="border-t border-[#2d2d2d]">
          {steps.map((step, i) => (
            <li key={i} className={i > 0 ? "border-t border-[#2d2d2d]" : undefined}>
              <StepRow step={step} diffOpen={diffOpen} onDiff={() => setDiffOpen(!diffOpen)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
