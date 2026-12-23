"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { IndexGroup } from "./feature-index-data";
import { FeatureExplorerItem } from "./feature-explorer-item";

type Props = {
  group: IndexGroup;
  active: boolean;
};

export function FeatureExplorerPanel({ group, active }: Props) {
  const { id, title, blurb, items, note } = group;
  const [selected, setSelected] = useState(items[0].shot);
  const pressed = useRef<{ row: HTMLElement; top: number } | null>(null);

  // On a phone the picture above closes as the next one opens, which would
  // carry the row that was just tapped off the screen.
  useLayoutEffect(() => {
    if (!pressed.current) return;
    const { row, top } = pressed.current;
    pressed.current = null;
    const moved = row.getBoundingClientRect().top - top;
    if (moved) window.scrollBy({ top: moved, behavior: "instant" });
  }, [selected]);

  return (
    <div
      role="tabpanel"
      id={`features-panel-${id}`}
      aria-labelledby={`features-tab-${id}`}
      hidden={!active}
      className="[overflow-anchor:none]"
    >
      <h3 className="sr-only">{title}</h3>
      <div className="lg:relative lg:min-h-[29.5rem] lg:pr-[calc(100%-22rem)]">
        <p className="px-4 pb-3 text-sm text-gray-500 dark:text-gray-400">
          {blurb}
        </p>
        <ul className="grid gap-1">
          {items.map((item) => (
            <FeatureExplorerItem
              key={item.shot}
              item={item}
              selected={item.shot === selected}
              onSelect={(row) => {
                if (item.shot === selected) return;
                pressed.current = { row, top: row.getBoundingClientRect().top };
                setSelected(item.shot);
              }}
            />
          ))}
        </ul>
      </div>
      {note && (
        <p className="mt-5 px-4 text-xs leading-relaxed text-gray-500 lg:text-center dark:text-gray-400">
          {note}
        </p>
      )}
    </div>
  );
}
