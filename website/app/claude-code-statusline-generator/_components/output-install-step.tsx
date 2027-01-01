"use client";

import { useState } from "react";
import { Download, RotateCw } from "lucide-react";
import { INLINE_CODE } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { SCRIPT_DIR, SCRIPT_NAME, SCRIPT_PATH } from "./claude-script";
import { OutputCode } from "./output-code";
import { OutputCopyButton } from "./output-copy-button";
import { OutputCopyStatus } from "./output-copy-status";
import { OutputDisclosure } from "./output-disclosure";
import { OutputInlineCommand } from "./output-inline-command";
import { OutputJqNote } from "./output-jq-note";
import { JQ_INSTALL, TERMINAL_NAME, type Os } from "./output-os";
import { OutputStep } from "./output-step";
import { useCopyCommand } from "./output-use-copy-command";
import { COPY_FAILED_MESSAGE } from "@/lib/use-copy";

const MOVE_COMMAND = `mkdir -p ${SCRIPT_DIR} && mv ~/Downloads/${SCRIPT_NAME} ${SCRIPT_DIR}/ && chmod +x ${SCRIPT_PATH}`;

function downloadFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/x-sh" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function OutputInstallStep({
  script,
  install,
  os,
  savedScript,
  onSaved,
  className,
}: {
  script: string;
  install: string;
  os: Os;
  savedScript: string | null;
  onSaved: (script: string) => void;
  className?: string;
}) {
  const { state, onCopy, open, onToggle, codeRef } = useCopyCommand(install, () =>
    onSaved(script),
  );
  const [downloaded, setDownloaded] = useState(false);
  const lines = script.trimEnd().split("\n").length;
  const terminal = TERMINAL_NAME[os];
  const done = savedScript === script;
  const stale = savedScript !== null && !done;

  const onDownload = () => {
    downloadFile(SCRIPT_NAME, script);
    setDownloaded(true);
    onSaved(script);
  };

  const copied = `Copied. Paste it into ${terminal} and press Enter, then turn it on in step 2.`;

  return (
    <OutputStep
      marker="1"
      title="Save the script"
      done={done}
      className={className}
      description={
        <>
          Creates <code className={INLINE_CODE}>{SCRIPT_PATH}</code>
          <span aria-hidden> · </span>
          <span className="sr-only">, </span>
          {lines} lines
          <span aria-hidden> · </span>
          <span className="sr-only">, </span>
          needs jq
        </>
      }
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <OutputCopyButton
          state={state}
          onClick={onCopy}
          label="Copy install command"
          idleText="Copy install command"
          variant="primary"
          size="lg"
        />
        <button
          type="button"
          onClick={onDownload}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-colors duration-200 hover:border-gray-300 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 motion-reduce:transition-none dark:border-gray-700 dark:bg-white/[0.04] dark:text-gray-200 dark:hover:border-gray-500 dark:hover:text-white dark:focus-visible:ring-white dark:focus-visible:ring-offset-[#111]"
        >
          <Download className="h-4 w-4" aria-hidden />
          Download statusline.sh
        </button>
      </div>

      <div className={`mt-2.5 text-[13px] leading-relaxed ${downloaded ? "" : "min-h-5"}`}>
        <OutputCopyStatus state={state} copied={copied}>
          {stale ? (
            <p className="flex items-start gap-1.5 text-amber-800 dark:text-amber-200">
              <RotateCw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              You changed the line since you saved it. Copy or download it again.
            </p>
          ) : (
            !downloaded && (
              <p className="text-gray-500 dark:text-gray-400">
                Paste it into {terminal} and press Enter. It writes the file and makes it runnable.
              </p>
            )
          )}
        </OutputCopyStatus>
      </div>
      <span role="status" className="sr-only">
        {state === "copied" && copied}
        {state === "failed" && COPY_FAILED_MESSAGE}
        {state === "idle" &&
          downloaded &&
          `Downloaded ${SCRIPT_NAME}. Next, move it into ${SCRIPT_DIR} and make it runnable with the command below.`}
      </span>

      {downloaded && (
        <div className="mt-1 space-y-1.5">
          <p className="text-[13px] text-gray-600 dark:text-gray-300">
            Downloaded. Move it into <code className={INLINE_CODE}>~/.claude</code> and make it
            runnable:
          </p>
          <OutputInlineCommand
            command={MOVE_COMMAND}
            label="Copy the command that moves statusline.sh into place"
            hint={`Run it in ${terminal}, then turn it on in step 2.`}
          />
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Saved somewhere else, or as statusline (1).sh? Change the path to match.
          </p>
        </div>
      )}

      <OutputDisclosure
        id="claude-install-command"
        label={open ? "Hide the full command" : "Show the full command"}
        lang="bash"
        open={open}
        onToggle={onToggle}
        className="mt-3"
      >
        <OutputCode ref={codeRef} text={install} lang="bash" height="tall" label="Install command" />
      </OutputDisclosure>

      <div className="mt-4 space-y-2">
        <p className="text-[13px] font-medium text-gray-700 dark:text-gray-300">
          Needs jq, which reads what Claude Code sends the script
        </p>
        <OutputInlineCommand
          command={JQ_INSTALL[os]}
          label={`Copy ${JQ_INSTALL[os]}`}
          hint={`Run it in ${terminal}.`}
        />
        <OutputJqNote os={os} />
      </div>
    </OutputStep>
  );
}
