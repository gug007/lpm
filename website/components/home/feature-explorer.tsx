"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { FEATURE_INDEX, type IndexGroupId } from "./feature-index-data";
import { FeatureExplorerPanel } from "./feature-explorer-panel";
import { FeatureExplorerTab } from "./feature-explorer-tab";

export function FeatureExplorer() {
  const [active, setActive] = useState<IndexGroupId>(FEATURE_INDEX[0].id);
  const bar = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function choose(index: number) {
    setActive(FEATURE_INDEX[index].id);
    const tab = tabs.current[index];
    if (!tab || !bar.current) return;
    bar.current.scrollTo({
      left: tab.offsetLeft - (bar.current.clientWidth - tab.offsetWidth) / 2,
    });
  }

  function move(event: KeyboardEvent, index: number) {
    const last = FEATURE_INDEX.length - 1;
    const next = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[event.key];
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
            selected={group.id === active}
            onSelect={() => choose(index)}
            onKeyDown={(event) => move(event, index)}
          />
        ))}
      </div>
      {FEATURE_INDEX.map((group) => (
        <FeatureExplorerPanel
          key={group.id}
          group={group}
          active={group.id === active}
        />
      ))}
    </div>
  );
}
