import { BrowserOpenURL } from "../../bridge/runtime";
import type { BranchPull, BranchWeb } from "../branchWeb";
import { forgeWords } from "../gitForge";
import { prLook } from "../prLook";
import { branchKeyLabel } from "./branchKeys";

/** A branch row's pull request: its number, in its state's colour. */
export function BranchPrPill({ pr, kind }: { pr: BranchPull; kind: BranchWeb["kind"] }) {
  const words = forgeWords(kind);
  const look = prLook(pr);
  const others = pr.others.length > 0 ? ` (also ${pr.others.map(words.ref).join(", ")})` : "";
  const title = `${look.label} ${words.noun} ${words.ref(pr.number)}: ${pr.title}${others} · open it on ${words.site} (${branchKeyLabel("openPr")})`;
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        BrowserOpenURL(pr.url);
      }}
      className="mr-1 flex h-5 items-center gap-1 rounded-md border border-[var(--border)] px-1.5 text-[11px] tabular-nums text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
    >
      <look.Icon size={11} style={{ color: look.color }} />
      {words.ref(pr.number)}
    </button>
  );
}
