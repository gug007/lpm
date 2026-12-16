"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import {
  AGENT_WORKSPACES_HASH,
  openMatrixTab,
  useOpenMatrixTab,
  type MatrixTabId,
} from "./matrix-tab-hash";

type MatrixTab = {
  id: MatrixTabId;
  label: string;
  header: ReactNode;
  panel: ReactNode;
};

const KEY_STEP: Record<string, (index: number, count: number) => number> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
};

const tabId = (id: MatrixTabId) => `matrix-tab-${id}`;
const panelId = (id: MatrixTabId) => `matrix-panel-${id}`;

export function MatrixTabs({ tabs }: { tabs: MatrixTab[] }) {
  const open = useOpenMatrixTab();
  const buttons = useRef<Partial<Record<MatrixTabId, HTMLButtonElement | null>>>(
    {},
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEP[event.key];
    if (!step) return;
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.id === open);
    const next = tabs[step(index, tabs.length)];
    openMatrixTab(next.id);
    buttons.current[next.id]?.focus();
  };

  return (
    <section id="matrix" className="py-16 sm:py-20 scroll-mt-20">
      <div id={AGENT_WORKSPACES_HASH} className="scroll-mt-2" />
      <div className="max-w-6xl mx-auto px-6">
        {tabs.map((tab) => (
          <div key={tab.id} hidden={tab.id !== open}>
            {tab.header}
          </div>
        ))}

        <div className="mb-10 flex justify-center">
          <div
            role="tablist"
            aria-label="Which tools to compare"
            onKeyDown={onKeyDown}
            className="inline-flex rounded-full bg-gray-100 p-1 dark:bg-white/[0.06]"
          >
            {tabs.map((tab) => {
              const selected = tab.id === open;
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
                  onClick={() => openMatrixTab(tab.id)}
                  className={`min-h-10 cursor-pointer rounded-full px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 sm:px-5 sm:text-sm dark:focus-visible:ring-white ${
                    selected
                      ? "bg-white text-gray-900 shadow-sm dark:bg-white/[0.14] dark:text-white dark:shadow-none"
                      : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {tabs.map((tab) => (
          <div
            key={tab.id}
            id={panelId(tab.id)}
            role="tabpanel"
            aria-labelledby={tabId(tab.id)}
            hidden={tab.id !== open}
          >
            {tab.panel}
          </div>
        ))}
      </div>
    </section>
  );
}
