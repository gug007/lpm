"use client";

import { useState } from "react";
import { INLINE_CODE } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { buildCodexCommand, buildCodexToml } from "./codex-items";
import { CopyBlock } from "./copy-block";
import { OutputStep } from "./output-step";

export function CodexOutput({ items, useColors }: { items: string[]; useColors: boolean }) {
  const [copiedToml, setCopiedToml] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
        Add at least one item to get the config.
      </p>
    );
  }

  const toml = buildCodexToml(items, useColors);

  return (
    <div className="@container">
      <div className="grid gap-8 @3xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @3xl:gap-x-10">
        <ol aria-label="Turn on the Codex status line" className="min-w-0">
          <OutputStep
            marker="1"
            title="Add it to config.toml"
            done={copiedToml === toml}
            description={
              <>
                Open <code className={INLINE_CODE}>~/.codex/config.toml</code>, or create it, and
                paste these lines.
              </>
            }
          >
            <CopyBlock
              title="~/.codex/config.toml"
              text={toml}
              lang="toml"
              primary
              copyLabel="Copy the config.toml lines"
              hint="Paste it into ~/.codex/config.toml and save, then reopen Codex."
              note={
                <>
                  Already have a <code className={INLINE_CODE}>[tui]</code> section? Put{" "}
                  <code className={INLINE_CODE}>status_line</code> under it instead. A second{" "}
                  <code className={INLINE_CODE}>[tui]</code> header makes the file invalid.
                </>
              }
              onCopied={() => setCopiedToml(toml)}
            />
          </OutputStep>
          <OutputStep
            marker="2"
            title="Reopen Codex"
            last
            description="The footer shows your items in this order. Codex leaves out any it can't fill yet, such as Git items outside a repository."
          />
        </ol>

        <div className="min-w-0 self-start rounded-2xl border border-dashed border-gray-300 p-4 dark:border-gray-700">
          <p className="text-[13px] font-semibold text-gray-800 dark:text-gray-200">
            Just trying it out?
          </p>
          <p className="mb-3 mt-1 text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
            Type this in Codex. It changes the current session only.
          </p>
          <CopyBlock
            title="In Codex"
            text={buildCodexCommand(items)}
            copyLabel="Copy the /statusline command"
            hint="Type it in Codex and press Enter. It lasts for this session."
            note={
              <>
                On its own, <code className={INLINE_CODE}>/statusline</code> opens a picker that
                saves to config.toml.
              </>
            }
          />
        </div>
      </div>
    </div>
  );
}
