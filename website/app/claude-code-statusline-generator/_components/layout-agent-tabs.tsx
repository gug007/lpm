"use client";

import { useRef, type KeyboardEvent } from "react";
import { CLAUDE_DOT, CODEX_DOT } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import type { Agent } from "./layout-share-hash";

const TABS: { id: Agent; label: string; dot: string }[] = [
  { id: "claude", label: "Claude Code", dot: CLAUDE_DOT },
  { id: "codex", label: "Codex", dot: CODEX_DOT },
];

const KEY_STEP: Record<string, (index: number) => number> = {
  ArrowRight: (index) => index + 1,
  ArrowDown: (index) => index + 1,
  ArrowLeft: (index) => index - 1,
  ArrowUp: (index) => index - 1,
  Home: () => 0,
  End: () => TABS.length - 1,
};

export const tabId = (agent: Agent) => `generator-tab-${agent}`;
export const panelId = (agent: Agent) => `generator-panel-${agent}`;

export function LayoutAgentTabs({
  value,
  onChange,
}: {
  value: Agent;
  onChange: (agent: Agent) => void;
}) {
  const buttons = useRef<Partial<Record<Agent, HTMLButtonElement | null>>>({});

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEP[event.key];
    if (!step) return;
    event.preventDefault();
    const index = TABS.findIndex((tab) => tab.id === value);
    const next = TABS[(step(index) + TABS.length) % TABS.length];
    onChange(next.id);
    buttons.current[next.id]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Agent"
      onKeyDown={onKeyDown}
      className="relative grid w-full max-w-sm grid-cols-2 rounded-full border border-gray-200 bg-white p-1 shadow-sm shadow-gray-900/[0.03] sm:w-auto sm:min-w-[20rem] dark:border-gray-800 dark:bg-white/[0.03] dark:shadow-none"
    >
      <span
        aria-hidden
        className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-gray-900 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out dark:bg-white ${
          value === "codex" ? "translate-x-full" : ""
        }`}
      />
      {TABS.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              buttons.current[tab.id] = node;
            }}
            id={tabId(tab.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId(tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={`relative inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium motion-safe:transition-colors motion-safe:duration-200 ${
              selected
                ? "text-white dark:text-gray-900"
                : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
            }`}
          >
            <span
              aria-hidden
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: tab.dot }}
            />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
