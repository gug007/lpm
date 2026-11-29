import type { MouseEvent } from "react";
import { BrowserOpenURL } from "../../bridge/runtime";
import type { BranchWeb } from "../branchWeb";
import { forgeWords } from "../gitForge";
import { prLook } from "../prLook";
import { branchKeyLabel } from "./branchKeys";
import { GitHubMarkIcon, GitLabMarkIcon } from "./icons";

const HALF = "flex items-center gap-1 px-1.5 text-[11px] tabular-nums transition-colors";
const LIVE = "hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]";

// A branch row's way to GitHub: the left half opens the branch, the right half
// its pull request when it has one.
export function BranchWebPill({ web }: { web: BranchWeb }) {
  const words = forgeWords(web.kind);
  const Mark = web.kind === "gitlab" ? GitLabMarkIcon : GitHubMarkIcon;
  const open = (url: string | null) => (e: MouseEvent) => {
    e.stopPropagation();
    if (url) BrowserOpenURL(url);
  };
  const branchTitle = web.branchUrl
    ? `Open ${web.remoteName} on ${words.site} (${branchKeyLabel("openBranch")})`
    : web.missing === "gone"
      ? `${web.remoteName} was deleted on ${words.site}`
      : `Not on ${words.site} yet`;
  const pr = web.pr;
  const look = pr && prLook(pr);
  const prTitle =
    pr &&
    look &&
    `${look.label} ${words.noun} ${words.ref(pr.number)}: ${pr.title}` +
      (pr.others.length > 0 ? ` (also ${pr.others.map(words.ref).join(", ")})` : "") +
      ` · open it on ${words.site} (${branchKeyLabel("openPr")})`;

  return (
    <span className="mr-1 flex h-5 items-stretch overflow-hidden rounded-md border border-[var(--border)]">
      <button
        type="button"
        title={branchTitle}
        aria-label={branchTitle}
        aria-disabled={!web.branchUrl}
        onClick={open(web.branchUrl)}
        className={`${HALF} text-[var(--text-muted)] ${web.branchUrl ? LIVE : "cursor-default opacity-40"}`}
      >
        <Mark size={13} />
      </button>
      {pr && look && (
        <button
          type="button"
          title={prTitle ?? undefined}
          aria-label={prTitle ?? undefined}
          onClick={open(pr.url)}
          className={`${HALF} border-l border-[var(--border)] text-[var(--text-secondary)] ${LIVE}`}
        >
          <look.Icon size={11} style={{ color: look.color }} />
          {words.ref(pr.number)}
        </button>
      )}
    </span>
  );
}
