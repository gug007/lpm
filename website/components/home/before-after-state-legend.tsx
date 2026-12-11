"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, Check } from "lucide-react";
import type { AgentState } from "./before-after-project-row";
import { SHOT_AGENTS } from "./before-after-shot";

const PILL =
  "inline-flex h-6 cursor-pointer items-center gap-[5px] rounded-full border px-2.5 text-xs font-medium transition-[border-color,background-color,box-shadow] duration-150";

const PILL_TONE: Record<AgentState, { idle: string; on: string }> = {
  waiting: {
    idle: "border-gray-200 text-amber-700 dark:border-white/10 dark:text-amber-400",
    on: "border-amber-500 bg-amber-50 text-amber-700 shadow-[0_0_0_3px_rgba(245,158,11,0.2)] dark:bg-amber-400/10 dark:text-amber-300",
  },
  working: {
    idle: "border-gray-200 dark:border-white/10",
    on: "border-violet-500 bg-violet-50 shadow-[0_0_0_3px_rgba(139,92,246,0.2)] dark:bg-violet-400/10",
  },
  done: {
    idle: "border-gray-200 text-blue-600 dark:border-white/10 dark:text-blue-400",
    on: "border-blue-500 bg-blue-50 text-blue-600 shadow-[0_0_0_3px_rgba(59,130,246,0.2)] dark:bg-blue-400/10 dark:text-blue-300",
  },
};

function describe(state: AgentState): string {
  return SHOT_AGENTS.filter((a) => a.state === state)
    .map((a) => `${a.project}: ${a.cli} ${a.doing}`)
    .join(" · ");
}

const CHIPS: { state: AgentState; label: ReactNode }[] = [
  {
    state: "waiting",
    label: (
      <>
        <Bell aria-hidden="true" className="h-3 w-3" strokeWidth={2.25} />
        Needs you
      </>
    ),
  },
  {
    state: "working",
    label: (
      <span className="bg-[linear-gradient(90deg,#2563eb,#7c3aed_55%,#be185d)] bg-clip-text text-transparent dark:bg-[linear-gradient(90deg,#60a5fa,#a78bfa_55%,#f472b6)]">
        Working
      </span>
    ),
  },
  {
    state: "done",
    label: (
      <>
        <Check aria-hidden="true" className="h-3 w-3" strokeWidth={2.5} />
        Done
      </>
    ),
  },
];

// The three states an agent row shows in the sidebar, named in the app's own
// colours. Pointing at one rings its rows in the lpm window above; a click or
// tap keeps the rings up.
export function StateLegend() {
  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<AgentState | null>(null);
  const [pinned, setPinned] = useState<AgentState | null>(null);
  const active = hovered ?? pinned;

  useEffect(() => {
    const scope = ref.current?.closest<HTMLElement>("[data-state-scope]");
    if (!scope) return;
    if (active) scope.dataset.highlight = active;
    else delete scope.dataset.highlight;
  }, [active]);

  const pick = (state: AgentState) => setPinned(pinned === state ? null : state);

  return (
    <div ref={ref}>
      <p className="flex flex-wrap items-center justify-center gap-1.5">
        <span className="mr-1 text-[12.5px] text-gray-500 dark:text-gray-400">
          Pick a state to find it in the sidebar:
        </span>
        {CHIPS.map(({ state, label }) => (
          <span key={state} className="relative">
            <button
              type="button"
              aria-pressed={pinned === state}
              aria-describedby={
                active === state ? `ba-tip-${state}` : undefined
              }
              onClick={() => pick(state)}
              onPointerEnter={(e) =>
                e.pointerType === "mouse" && setHovered(state)
              }
              onPointerLeave={() => setHovered(null)}
              onFocus={(e) =>
                e.currentTarget.matches(":focus-visible") && setHovered(state)
              }
              onBlur={() => setHovered(null)}
              className={`${PILL} ${active === state ? PILL_TONE[state].on : PILL_TONE[state].idle}`}
            >
              {label}
            </button>
            {active === state && (
              <span
                id={`ba-tip-${state}`}
                role="tooltip"
                className="pointer-events-none absolute top-full left-1/2 z-10 mt-2.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-gray-900 px-3 py-2 text-[12.5px] font-medium text-white shadow-lg md:block dark:bg-white dark:text-gray-900"
              >
                {describe(state)}
              </span>
            )}
          </span>
        ))}
      </p>
      {active && (
        <p className="mt-2.5 text-center text-[12.5px] text-gray-600 md:hidden dark:text-gray-400">
          {describe(active)}
        </p>
      )}
    </div>
  );
}
