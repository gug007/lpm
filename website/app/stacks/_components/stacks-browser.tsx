"use client";

import { useState } from "react";
import { CHIP, CHIP_OFF, CHIP_ON } from "@/components/chip-styles";
import { FilterField } from "@/components/filter-field";
import { AlsoDetectedCard } from "./also-detected-card";
import { ALSO_DETECTED_TOOLS } from "./also-detected-data";
import { ALSO_DETECTED_ID } from "./also-detected-id";
import { matchesStack } from "./match-stack";
import { StackCard } from "./stack-card";
import type { StackSummaryGroup } from "./stack-summary";

const GROUP_HEADING =
  "mb-4 text-xs font-semibold uppercase tracking-widest text-gray-500 dark:text-gray-400";
const CARDS = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
const TEXT_LINK =
  "font-medium text-gray-900 underline underline-offset-4 dark:text-white";

export function StacksBrowser({ groups }: { groups: StackSummaryGroup[] }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const total = groups.reduce((sum, { stacks }) => sum + stacks.length, 0);

  const shown = groups
    .filter(({ group }) => picked === null || group === picked)
    .map((entry) => ({
      ...entry,
      stacks: entry.stacks.filter((stack) => matchesStack(query, stack.search)),
    }))
    .filter(({ stacks }) => stacks.length > 0);
  const also = query.trim()
    ? ALSO_DETECTED_TOOLS.filter(
        ({ group, search }) => (picked === null || group === picked) && matchesStack(query, search),
      )
    : [];
  const count = shown.reduce((sum, { stacks }) => sum + stacks.length, 0) + also.length;

  const showAll = () => {
    setQuery("");
    setPicked(null);
  };

  return (
    <>
      <FilterField
        label="Find your stack by name or file"
        placeholder="Find your stack, like “django” or “package.json”"
        value={query}
        onValue={setQuery}
      />
      <div role="group" aria-label="Filter by language" className="mt-3 flex flex-wrap gap-2">
        {[{ group: null, label: `All ${total}` }, ...groups].map(({ group, label }) => (
          <button
            key={label}
            type="button"
            aria-pressed={picked === group}
            onClick={() => setPicked(group)}
            className={`${CHIP} max-sm:min-h-10 ${picked === group ? CHIP_ON : CHIP_OFF}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p role="status" className="sr-only">
        {(query.trim() || picked) && `${count} ${count === 1 ? "stack" : "stacks"}`}
      </p>

      <div className="mt-10 space-y-12">
        {shown.map(({ group, stacks }) => (
          <div key={group}>
            <h2 className={GROUP_HEADING}>
              {group}
            </h2>
            <ul className={CARDS}>
              {stacks.map((stack) => (
                <li key={stack.slug} className="min-w-0">
                  <StackCard stack={stack} />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {also.length > 0 && (
          <div>
            <h2 className={GROUP_HEADING}>Also detected</h2>
            <ul className={CARDS}>
              {also.map(({ name }) => (
                <li key={name} className="min-w-0">
                  <AlsoDetectedCard name={name} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {count === 0 && (
          <div className="rounded-2xl border border-dashed border-gray-300 px-6 py-10 text-center text-sm leading-relaxed text-gray-600 dark:border-gray-700 dark:text-gray-400">
            <p>
              {picked ? "Nothing in this group matches" : "No stack here matches"} “{query.trim()}”.
            </p>
            <p className="mt-1">
              lpm detects more than these: see{" "}
              <a href={`#${ALSO_DETECTED_ID}`} className={TEXT_LINK}>
                the rest
              </a>
              , or{" "}
              <button type="button" onClick={showAll} className={`cursor-pointer ${TEXT_LINK}`}>
                show all {total}
              </button>
              .
            </p>
          </div>
        )}
      </div>
    </>
  );
}
