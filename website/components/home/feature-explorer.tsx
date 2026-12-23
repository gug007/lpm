"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { TAB_KEY_STEP } from "@/lib/tab-keys";
import { FEATURE_INDEX } from "./feature-index-data";
import { FeatureExplorerPanel } from "./feature-explorer-panel";
import { FeatureExplorerTab } from "./feature-explorer-tab";

export function FeatureExplorer() {
  const [active, setActive] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function choose(index: number) {
    setActive(index);
    const tab = tabs.current[index];
    if (!tab || !bar.current) return;
    bar.current.scrollTo({
      left: tab.offsetLeft - (bar.current.clientWidth - tab.offsetWidth) / 2,
    });
  }

  function move(event: KeyboardEvent, index: number) {
    const next = TAB_KEY_STEP[event.key]?.(index, FEATURE_INDEX.length);
    if (next === undefined) return;
    event.preventDefault();
    choose(next);
    tabs.current[next]?.focus({ preventScroll: true });
  }

  return (
    <div>
      <div
        ref={bar}
        role="tablist"
        aria-label="Feature groups"
        className="relative -mx-4 mb-5 flex gap-1 overflow-x-auto px-4 py-1 sm:mb-6 [scrollbar-width:none] sm:mx-0 sm:rounded-2xl sm:bg-gray-100 sm:p-1.5 dark:sm:bg-white/[0.05]"
      >
        {FEATURE_INDEX.map((group, index) => (
          <FeatureExplorerTab
            key={group.id}
            ref={(tab) => {
              tabs.current[index] = tab;
            }}
            group={group}
            selected={index === active}
            onSelect={() => choose(index)}
            onKeyDown={(event) => move(event, index)}
          />
        ))}
      </div>
      {FEATURE_INDEX.map((group, index) => (
        <FeatureExplorerPanel
          key={group.id}
          group={group}
          active={index === active}
        />
      ))}
    </div>
  );
}
