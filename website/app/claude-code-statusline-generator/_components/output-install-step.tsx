"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDown, CircleCheck, Download, RotateCw } from "lucide-react";
import { INLINE_CODE } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { SCRIPT_DIR, SCRIPT_NAME, SCRIPT_PATH } from "./claude-script";
import { OutputCode } from "./output-code";
import { OutputCopyButton } from "./output-copy-button";
import { OutputInlineCommand } from "./output-inline-command";
import { OutputJqNote } from "./output-jq-note";
import { JQ_INSTALL, TERMINAL_NAME, type Os } from "./output-os";
import { OutputStep } from "./output-step";
import { COPY_FAILED_MESSAGE, selectText, useCopy } from "./output-use-copy";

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
  const { state, copy } = useCopy(4000);
  const [open, setOpen] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const codeRef = useRef<HTMLPreElement>(null);
  const lines = script.trimEnd().split("\n").length;
  const terminal = TERMINAL_NAME[os];
  const done = savedScript === script;
  const stale = savedScript !== null && !done;

  const onCopy = async () => {
    if (await copy(install)) {
      onSaved(script);
      return;
    }
    flushSync(() => setOpen(true));
    selectText(codeRef.current);
  };

  const onDownload = () => {
    downloadFile(SCRIPT_NAME, script);
    setDownloaded(true);
    onSaved(script);
  };

  const copied = `Copied. Paste it into ${terminal} and press Enter, then turn it on in step 2.`;
  const kind = state !== "idle" ? state : stale ? "stale" : downloaded ? "downloaded" : "idle";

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
        {kind === "failed" && (
          <p className="text-amber-800 dark:text-amber-200">{COPY_FAILED_MESSAGE}</p>
        )}
        {kind === "copied" && (
          <p aria-hidden className="flex items-start gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
            <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {copied}
          </p>
        )}
        {kind === "stale" && (
          <p className="flex items-start gap-1.5 text-amber-800 dark:text-amber-200">
            <RotateCw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            You changed the line since you saved it. Copy or download it again.
          </p>
        )}
        {kind === "idle" && (
          <p className="text-gray-500 dark:text-gray-400">
            Paste it into {terminal} and press Enter. It writes the file and makes it runnable.
          </p>
        )}
      </div>
      <span role="status" className="sr-only">
        {kind === "copied" && copied}
        {kind === "failed" && COPY_FAILED_MESSAGE}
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

      <div className="mt-3 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="claude-install-command"
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-11 w-full items-center gap-2 px-3.5 text-left text-[13px] font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900 dark:text-gray-300 dark:hover:bg-white/[0.03] dark:hover:text-white dark:focus-visible:ring-white"
        >
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${open ? "" : "-rotate-90"}`}
            aria-hidden
          />
          {open ? "Hide the full command" : "Show the full command"}
          <span className="ml-auto font-mono text-xs font-normal text-gray-400 dark:text-gray-500">
            bash
          </span>
        </button>
        <div id="claude-install-command" hidden={!open} className="border-t border-gray-200 bg-gray-50/60 dark:border-gray-800 dark:bg-black/20">
          {open && (
            <OutputCode ref={codeRef} text={install} lang="bash" height="tall" label="Install command" />
          )}
        </div>
      </div>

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
