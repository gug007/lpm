import { BrowserOpenURL } from "../../bridge/runtime";
import type { BranchWeb } from "../branchWeb";
import { forgeWords } from "../gitForge";
import { branchKeyLabel } from "./branchKeys";
import { GitHubMarkIcon, GitLabMarkIcon } from "./icons";

/** A branch row's way to the branch itself on GitHub or GitLab. */
export function BranchPageButton({ web }: { web: BranchWeb }) {
  const words = forgeWords(web.kind);
  const Mark = web.kind === "gitlab" ? GitLabMarkIcon : GitHubMarkIcon;
  const url = web.branchUrl;
  const title = url
    ? `Open ${web.remoteName} on ${words.site} (${branchKeyLabel("openBranch")})`
    : web.missing === "gone"
      ? `${web.remoteName} was deleted on ${words.site}`
      : `Not on ${words.site} yet`;
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-disabled={!url}
      onClick={(e) => {
        e.stopPropagation();
        if (url) BrowserOpenURL(url);
      }}
      className={`flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] transition-colors ${
        url ? "hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]" : "cursor-default opacity-40"
      }`}
    >
      <Mark size={13} />
    </button>
  );
}
