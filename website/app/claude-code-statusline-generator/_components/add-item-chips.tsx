import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { TEXT_LINK } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { PickerBadge } from "./picker-badge";
import { bump } from "./picker-motion";
import { PickerSearchBox } from "./picker-search-box";

type ChipItem = {
  id: string;
  label: string;
  description: string;
  sample?: string;
  badge?: string;
};

export type ChipGroup = { label: string; items: ChipItem[] };

const CHIP =
  "group inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors";
const CHIP_OFF =
  "border-dashed border-gray-300 text-gray-700 hover:border-gray-500 hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:text-gray-300 dark:hover:border-gray-500 dark:hover:bg-white/[0.04] dark:hover:text-white";
const CHIP_ON =
  "border-gray-300 bg-gray-100 text-gray-900 hover:border-gray-400 dark:border-gray-700 dark:bg-white/[0.07] dark:text-white dark:hover:border-gray-500";

const score = (item: ChipItem, needle: string) => {
  const label = item.label.toLowerCase();
  if (label.startsWith(needle)) return 4;
  if (label.split(/[\s+]+/).some((word) => word.startsWith(needle))) return 3;
  if (label.includes(needle) || item.id.includes(needle)) return 2;
  const rest = [item.description, item.sample ?? "", item.badge ?? ""];
  return rest.some((text) => text.toLowerCase().includes(needle)) ? 1 : 0;
};

export function AddItemChips({
  groups,
  selected,
  accent,
  searchable = false,
  onToggle,
}: {
  groups: ChipGroup[];
  selected: string[];
  accent: string;
  searchable?: boolean;
  onToggle: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [hint, setHint] = useState<ChipItem | null>(null);
  const chosen = new Set(selected);
  const needle = query.trim().toLowerCase();
  const visible = groups
    .map((group) => ({
      ...group,
      items: needle ? group.items.filter((item) => score(item, needle) > 0) : group.items,
    }))
    .filter((group) => group.items.length > 0);
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  const best = needle
    ? visible
        .flatMap((group) => group.items)
        .filter((item) => !chosen.has(item.id))
        .reduce<ChipItem | null>(
          (top, item) => (!top || score(item, needle) > score(top, needle) ? item : top),
          null,
        )
    : null;

  const addBest = () => {
    if (!best) return;
    onToggle(best.id);
    setQuery("");
  };

  return (
    <div className="space-y-3" onMouseLeave={() => setHint(null)}>
      {searchable && (
        <PickerSearchBox value={query} total={total} onChange={setQuery} onSubmit={addBest} />
      )}
      <p aria-hidden className="min-h-5 truncate text-xs text-gray-500 dark:text-gray-400">
        {hint ? (
          <>
            <span className="font-medium text-gray-800 dark:text-gray-200">{hint.label}:</span>{" "}
            {hint.description}
          </>
        ) : best ? (
          <>
            Press Enter to add{" "}
            <span className="font-medium text-gray-800 dark:text-gray-200">{best.label}</span>.
          </>
        ) : needle ? (
          visible.length > 0 && "Every match is already in your line."
        ) : (
          "Pick an item to add it. Pick it again to take it out."
        )}
      </p>
      {visible.length === 0 && (
        <p className="rounded-xl border border-dashed border-gray-300 px-3 py-4 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
          No item matches &ldquo;{query.trim()}&rdquo;.{" "}
          <button
            type="button"
            onClick={() => setQuery("")}
            className={TEXT_LINK}
          >
            Clear the filter
          </button>
        </p>
      )}
      {visible.map((group) => (
        <div key={group.label} role="group" aria-label={group.label}>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500 dark:text-gray-400">
            {group.label}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {group.items.map((item) => {
              const on = chosen.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={item.badge ? `${item.label} (${item.badge} only)` : item.label}
                  title={item.description}
                  onClick={(event) => {
                    bump(event.currentTarget);
                    onToggle(item.id);
                  }}
                  onMouseEnter={() => setHint(item)}
                  onFocus={() => setHint(item)}
                  onBlur={() => setHint(null)}
                  className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF}`}
                >
                  {on ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 shrink-0 group-hover:hidden"
                        style={{ color: accent }}
                        aria-hidden
                      />
                      <X className="hidden h-3.5 w-3.5 shrink-0 group-hover:block" aria-hidden />
                    </>
                  ) : (
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  )}
                  <span className="whitespace-nowrap">{item.label}</span>
                  {item.sample && (
                    <span
                      className={`min-w-0 truncate font-mono text-[11px] font-normal text-gray-500 dark:text-gray-500 ${
                        searchable ? "hidden sm:block" : ""
                      }`}
                    >
                      {item.sample}
                    </span>
                  )}
                  {item.badge && <PickerBadge>{item.badge}</PickerBadge>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
