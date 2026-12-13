import { Info } from "lucide-react";
import { INLINE_CODE, TEXT_LINK } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import type { Os } from "./output-os";

export function OutputJqNote({ os }: { os: Os }) {
  if (os === "windows") {
    return (
      <p className="flex gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs leading-relaxed text-sky-950 dark:border-sky-400/20 dark:bg-sky-400/[0.07] dark:text-sky-100">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          Needs{" "}
          <a href="https://gitforwindows.org" target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
            Git for Windows
          </a>
          : Claude Code runs the status line through Git Bash. Paste the commands on this page
          into Git Bash, not PowerShell, and reopen it after installing jq.
        </span>
      </p>
    );
  }
  return (
    <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
      {os === "linux" ? (
        <>
          Or your package manager, such as <code className={INLINE_CODE}>sudo dnf install jq</code>{" "}
          or <code className={INLINE_CODE}>sudo pacman -S jq</code>.{" "}
        </>
      ) : null}
      Already have it? <code className={INLINE_CODE}>jq --version</code> prints its version.
    </p>
  );
}
