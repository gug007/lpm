"use client";

import { useState } from "react";
import { INLINE_CODE } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { COPY_FAILED_MESSAGE } from "@/lib/use-copy";
import { SETTINGS_SNIPPET, TURN_ON_COMMAND } from "./claude-script";
import { CopyBlock } from "./copy-block";
import { OutputCode } from "./output-code";
import { OutputCopyButton } from "./output-copy-button";
import { OutputCopyStatus } from "./output-copy-status";
import { OutputDisclosure } from "./output-disclosure";
import { TERMINAL_NAME, type Os } from "./output-os";
import { OutputStep } from "./output-step";
import { useCopyCommand } from "./output-use-copy-command";

export function OutputTurnOnStep({
  os,
  done,
  onDone,
  className,
  railClassName,
}: {
  os: Os;
  done: boolean;
  onDone: () => void;
  className?: string;
  railClassName?: string;
}) {
  const { state, onCopy, open, onToggle, codeRef } = useCopyCommand(TURN_ON_COMMAND, onDone);
  const [showManual, setShowManual] = useState(false);
  const terminal = TERMINAL_NAME[os];
  const copied = `Copied. Paste it into ${terminal} and press Enter. The line shows at Claude Code's next update.`;

  return (
    <OutputStep
      marker="2"
      title="Turn it on"
      done={done}
      className={className}
      railClassName={railClassName}
      description={
        <>
          Points <code className={INLINE_CODE}>~/.claude/settings.json</code> at the script, for
          every project.
        </>
      }
    >
      <div className="flex flex-col sm:flex-row">
        <OutputCopyButton
          state={state}
          onClick={onCopy}
          label="Copy turn-on command"
          idleText="Copy turn-on command"
          variant="primary"
          size="lg"
        />
      </div>
      <div className="mt-2.5 min-h-5 text-[13px] leading-relaxed">
        <OutputCopyStatus state={state} copied={copied}>
          <p className="text-gray-500 dark:text-gray-400">
            Paste it into {terminal} and press Enter. It adds the{" "}
            <code className={INLINE_CODE}>statusLine</code> key and keeps your other settings.
          </p>
        </OutputCopyStatus>
      </div>
      <span role="status" className="sr-only">
        {state === "copied" && copied}
        {state === "failed" && COPY_FAILED_MESSAGE}
      </span>

      <OutputDisclosure
        id="claude-turn-on-command"
        label={open ? "Hide the full command" : "Show the full command"}
        lang="bash"
        open={open}
        onToggle={onToggle}
        className="mt-3"
      >
        <OutputCode
          ref={codeRef}
          text={TURN_ON_COMMAND}
          lang="bash"
          height="short"
          label="Turn-on command"
        />
      </OutputDisclosure>
      <OutputDisclosure
        id="claude-settings-snippet"
        label="Or edit settings.json yourself"
        lang="json"
        open={showManual}
        onToggle={() => setShowManual((value) => !value)}
        className="mt-2"
      >
        <div className="p-3">
          <CopyBlock
            title="settings.json"
            text={SETTINGS_SNIPPET}
            lang="json"
            copyLabel="Copy the settings.json snippet"
            hint="Paste it into settings.json and save. The line shows at Claude Code's next update."
            note={
              <>
                For one project, use its <code className={INLINE_CODE}>.claude/settings.json</code>.
                Already have settings? Add just the{" "}
                <code className={INLINE_CODE}>&quot;statusLine&quot;</code> key inside the outer
                braces, with a comma between it and the key before it.
              </>
            }
            onCopied={onDone}
          />
        </div>
      </OutputDisclosure>
    </OutputStep>
  );
}
