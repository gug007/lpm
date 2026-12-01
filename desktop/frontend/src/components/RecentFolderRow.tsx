import type { KeyboardEvent } from "react";
import { appColor, protectedNote, usedLine, type RecentFolder } from "../recentFolders";
import type { AddStep } from "../store/addRecentFolders";
import { shortPath } from "../toolkit";
import { CheckIcon, FolderIcon } from "./icons";

interface Props {
  folder: RecentFolder;
  checked: boolean;
  step?: AddStep;
  focusable: boolean;
  onToggle: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
}

export function RecentFolderRow({ folder, checked, step, focusable, onToggle, onKeyDown }: Props) {
  const done = step === "done";
  const busy = step === "busy";
  const locked = done || busy;
  const [latest, ...others] = folder.uses;
  const allUses = folder.uses.map((u) => usedLine(u)).join("\n");

  return (
    <div
      role="checkbox"
      aria-checked={checked}
      aria-disabled={locked}
      aria-label={`${folder.name}, ${shortPath(folder.path)}`}
      tabIndex={focusable ? 0 : -1}
      onClick={() => !locked && onToggle()}
      onKeyDown={onKeyDown}
      className={`flex min-h-[48px] min-w-0 items-center gap-[11px] rounded-[9px] px-2.5 py-[7px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent-green)] ${
        locked ? "cursor-default" : "cursor-pointer hover:bg-[var(--bg-hover)]"
      } ${checked && !locked ? "bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)]" : ""}`}
    >
      {busy ? (
        <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--text-primary)]" />
      ) : done ? (
        <span className="flex h-4 w-4 shrink-0 items-center justify-center text-[var(--accent-green-text)]">
          <CheckIcon />
        </span>
      ) : (
        <span
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4.5px] border-[1.5px] transition-colors ${
            checked
              ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-primary)]"
              : "border-[color-mix(in_srgb,var(--text-muted)_75%,transparent)]"
          }`}
        >
          {checked && <CheckIcon />}
        </span>
      )}
      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] text-[#facc15]">
        <FolderIcon size={15} />
      </span>
      <span className={`flex min-w-0 flex-1 flex-col gap-px ${done ? "opacity-60" : ""}`}>
        <span className="flex min-w-0 items-center gap-[7px]">
          <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">{folder.name}</span>
          {folder.stack && (
            <span className="shrink-0 rounded bg-[var(--bg-active)] px-1.5 text-[10.5px] leading-[17px] text-[var(--text-secondary)]">
              {folder.stack}
            </span>
          )}
        </span>
        <span className="truncate font-mono text-[11px] text-[var(--text-muted)]" title={folder.path}>
          {shortPath(folder.path)}
        </span>
        {folder.protectedPlace && (
          <span className="truncate text-[11px] text-[var(--text-muted)]">{protectedNote(folder.protectedPlace)}</span>
        )}
      </span>
      {done ? (
        <span className="shrink-0 text-[11.5px] text-[var(--accent-green-text)]">Added</span>
      ) : (
        latest && (
          <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11.5px] text-[var(--text-muted)]" title={allUses}>
            <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: appColor(latest.app) }} />
            {usedLine(latest)}
            {others.length > 0 && (
              <span className="rounded border border-[var(--border)] px-[5px] text-[10.5px] leading-4 text-[var(--text-secondary)]">
                +{others.length}
              </span>
            )}
          </span>
        )
      )}
    </div>
  );
}
