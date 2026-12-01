import { useRef, useState, type KeyboardEvent } from "react";
import { Lock } from "lucide-react";
import { MACHINE } from "../machineWords";
import { isMac } from "../platform";
import { appLabels, appsPhrase, type RecentFolder } from "../recentFolders";
import { addRecentFolders, type AddStep } from "../store/addRecentFolders";
import { ChevronDownIcon } from "./icons";
import { RecentFolderRow } from "./RecentFolderRow";

const FIRST_ROWS = 5;
const ENTER_KEY = isMac ? "↩" : "Enter";

interface Props {
  folders: RecentFolder[];
  scanning: boolean;
  className?: string;
}

// The no-projects screen's checklist of folders other apps say the person
// worked in lately: check a few, add them in one go, and the first one opens.
export function FirstRunSuggestions({ folders, scanning, className = "" }: Props) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState(false);
  const [steps, setSteps] = useState<Record<string, AddStep>>({});
  const [adding, setAdding] = useState(false);
  const [focusPath, setFocusPath] = useState<string | null>(null);
  const rowsRef = useRef<HTMLDivElement>(null);

  const card = `w-full overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] text-left ${className}`;

  if (scanning) {
    return (
      <div className={card} aria-busy="true">
        <div className="px-4 pb-2 pt-3">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">Looking for your recent projects…</div>
          <div className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">Checking your editors and coding agents on {MACHINE.thisMachine}</div>
        </div>
        <div className="px-1.5 pb-1">
          {[34, 28, 40].map((width) => (
            <div key={width} className="flex min-h-[48px] items-center gap-[11px] px-2.5 py-[7px]">
              <span className="h-4 w-4 shrink-0 animate-pulse rounded bg-[var(--bg-active)]" />
              <span className="h-[30px] w-[30px] shrink-0 animate-pulse rounded-lg bg-[var(--bg-active)]" />
              <span className="flex flex-1 flex-col gap-1.5">
                <span className="h-2.5 animate-pulse rounded bg-[var(--bg-active)]" style={{ width: `${width}%` }} />
                <span className="h-2 animate-pulse rounded bg-[var(--bg-hover)]" style={{ width: `${width + 22}%` }} />
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const shown = expanded ? folders : folders.slice(0, FIRST_ROWS);
  const more = folders.length - FIRST_ROWS;
  const count = checked.size;
  const open = shown.filter((f) => !steps[f.path]);
  const allChecked = open.length > 0 && open.every((f) => checked.has(f.path));
  const focusTarget = shown.some((f) => f.path === focusPath) ? focusPath : shown[0]?.path;

  const toggle = (path: string) => {
    setFocusPath(path);
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(open.map((f) => f.path)));

  const toggleMore = () => {
    if (expanded) {
      const kept = new Set(folders.slice(0, FIRST_ROWS).map((f) => f.path));
      setChecked((prev) => new Set([...prev].filter((p) => kept.has(p))));
    }
    setExpanded(!expanded);
  };

  const add = async () => {
    if (!count || adding) return;
    setAdding(true);
    const paths = folders.filter((f) => checked.has(f.path)).map((f) => f.path);
    await addRecentFolders(paths, (path, step) => setSteps((prev) => ({ ...prev, [path]: step })));
    setChecked(new Set());
    setAdding(false);
  };

  const onRowKey = (e: KeyboardEvent<HTMLDivElement>, index: number, path: string) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const rows = rowsRef.current?.querySelectorAll<HTMLElement>("[role=checkbox]");
      const next = rows?.[index + (e.key === "ArrowDown" ? 1 : -1)];
      if (next) {
        setFocusPath(shown[index + (e.key === "ArrowDown" ? 1 : -1)]?.path ?? null);
        next.focus();
      }
    } else if (e.key === " ") {
      e.preventDefault();
      if (!steps[path]) toggle(path);
    } else if (e.key === "Enter") {
      e.preventDefault();
      void add();
    }
  };

  return (
    <div className={card}>
      <div className="flex items-start gap-3 py-3 pl-4 pr-3.5">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">Pick up where you left off</div>
          <div className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
            Folders you used recently in {appsPhrase(appLabels(folders))}
          </div>
        </div>
        <button
          type="button"
          onClick={toggleAll}
          disabled={adding || open.length === 0}
          className="-mt-px shrink-0 rounded-md px-[7px] py-[3px] text-[12px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-45"
        >
          {allChecked ? "Clear" : "Select all"}
        </button>
      </div>
      <div ref={rowsRef} className="flex flex-col gap-px px-1.5 pb-1">
        {shown.map((folder, i) => (
          <RecentFolderRow
            key={folder.path}
            folder={folder}
            checked={checked.has(folder.path)}
            step={steps[folder.path]}
            focusable={folder.path === focusTarget}
            onToggle={() => !adding && toggle(folder.path)}
            onKeyDown={(e) => onRowKey(e, i, folder.path)}
          />
        ))}
      </div>
      {more > 0 && (
        <button
          type="button"
          onClick={toggleMore}
          disabled={adding}
          aria-expanded={expanded}
          className="mx-1.5 mb-1.5 flex w-[calc(100%-12px)] items-center gap-2 rounded-[9px] px-2.5 py-2 text-[12px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-45"
        >
          <span className={`flex transition-transform ${expanded ? "rotate-180" : ""}`}>
            <ChevronDownIcon />
          </span>
          {expanded ? "Show fewer" : `Show ${more} more`}
        </button>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] bg-[var(--bg-primary)] py-2.5 pl-4 pr-3">
        <span className="flex min-w-[150px] flex-1 items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
          <Lock size={12} strokeWidth={2} />
          Read on {MACHINE.thisMachine} only
        </span>
        <button
          type="button"
          onClick={() => void add()}
          disabled={!count || adding}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[var(--text-primary)] px-[13px] py-[7px] text-[12.5px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:cursor-default disabled:opacity-35"
        >
          {adding ? "Adding…" : count ? `Add ${count} project${count === 1 ? "" : "s"}` : "Add projects"}
          {!adding && count > 0 && (
            <span className="rounded bg-[color-mix(in_srgb,var(--bg-primary)_18%,transparent)] px-[5px] text-[10.5px] leading-4">
              {ENTER_KEY}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
