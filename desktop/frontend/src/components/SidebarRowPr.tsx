import { BrowserOpenURL } from "../../bridge/runtime";
import { prWords } from "../gitForge";
import { prLook } from "../prLook";
import type { PullRequestInfo } from "../types";

interface SidebarRowPrProps {
  pr: PullRequestInfo;
  // At a line's right end it reads as a small outlined chip.
  chip: boolean;
  stateWord: boolean;
  // The sidebar's row opens it on a click; the Row builder's copy stays still.
  opens: boolean;
  // In place of its state's colour, and a line under its title on hover.
  color?: string;
  note?: string;
}

function prTextColor(pr: PullRequestInfo): string {
  if (pr.state === "MERGED") return "var(--accent-purple-text)";
  if (pr.state === "CLOSED") return "var(--accent-red-text)";
  if (pr.isDraft) return "var(--accent-gray-text)";
  return "var(--accent-green-text)";
}

/** A row's pull request: its number in its state's colour. */
export function SidebarRowPr({ pr, chip, stateWord, opens, color, note }: SidebarRowPrProps) {
  const look = prLook(pr);
  const words = prWords(pr);
  const text = `${words.ref(pr.number)}${stateWord ? ` ${look.label}` : ""}`;
  const className = `shrink-0 font-semibold tabular-nums ${
    chip ? "inline-flex h-4 items-center rounded border border-current px-1 leading-none" : ""
  }`;
  const style = { color: color ?? prTextColor(pr) };
  const title = `${look.label}: ${pr.title}${note ? `\n${note}` : ""}`;
  if (!opens) {
    return (
      <span className={className} style={style} title={title}>
        {text}
      </span>
    );
  }
  const quiet = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        BrowserOpenURL(pr.url);
      }}
      onPointerDown={quiet}
      onDoubleClick={quiet}
      title={title}
      aria-label={`Open ${words.noun} ${words.ref(pr.number)} on ${words.site}`}
      className={`${className} cursor-pointer hover:underline`}
      style={style}
    >
      {text}
    </button>
  );
}
