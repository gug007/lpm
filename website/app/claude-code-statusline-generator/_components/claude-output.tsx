"use client";

import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { INLINE_CODE, TEXT_LINK } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { CUSTOM_TEXT_ID } from "./claude-items";
import {
  buildClaudeScript,
  buildInstallCommand,
  SETTINGS_SNIPPET,
  type ClaudeOptions,
} from "./claude-script";
import { CopyBlock } from "./copy-block";
import { OutputInstallStep } from "./output-install-step";
import { TERMINAL_NAME, useDetectedOs, type Os } from "./output-os";
import { OutputOsTabs } from "./output-os-tabs";
import { OutputStep } from "./output-step";
import { buildTestCommand } from "./output-test-command";

export function ClaudeOutput({ options }: { options: ClaudeOptions }) {
  const script = buildClaudeScript(options);
  const install = buildInstallCommand(script);
  const test = buildTestCommand(options.items);
  const detectedOs = useDetectedOs();
  const [pickedOs, setPickedOs] = useState<Os | null>(null);
  const [savedScript, setSavedScript] = useState<string | null>(null);
  const [settingsCopied, setSettingsCopied] = useState(false);
  const [tested, setTested] = useState(false);
  const os = pickedOs ?? detectedOs;
  const terminal = TERMINAL_NAME[os];
  const empty = !options.items.some((id) => id !== CUSTOM_TEXT_ID || options.customText.trim());

  if (empty) {
    return (
      <p className="rounded-2xl border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
        Add at least one item to get your script.
      </p>
    );
  }

  return (
    <div className="@container space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-[13px] text-gray-500 dark:text-gray-400">
          Steps for
        </span>
        <OutputOsTabs value={os} onChange={setPickedOs} />
      </div>
      <ol
        aria-label="Install the status line"
        className="grid @3xl:grid-cols-2 @3xl:gap-x-12"
      >
        <OutputInstallStep
          className="@3xl:col-start-1 @3xl:row-start-1"
          script={script}
          install={install}
          os={os}
          savedScript={savedScript}
          onSaved={setSavedScript}
        />
        <OutputStep
          marker="2"
          title="Turn it on"
          className="@3xl:col-start-2 @3xl:row-start-1"
          railClassName="@3xl:hidden"
          done={settingsCopied}
          description={
            <>
              Add it to <code className={INLINE_CODE}>~/.claude/settings.json</code> for every
              project, or to one project&apos;s <code className={INLINE_CODE}>.claude/settings.json</code>.
            </>
          }
        >
          <CopyBlock
            title="settings.json"
            text={SETTINGS_SNIPPET}
            lang="json"
            copyLabel="Copy the settings.json snippet"
            hint="Paste it into settings.json and save. The line shows at Claude Code's next update."
            note={
              <>
                Already have settings? Add just the <code className={INLINE_CODE}>&quot;statusLine&quot;</code>{" "}
                key inside the outer braces, with a comma between it and the key before it.
              </>
            }
            onCopied={() => setSettingsCopied(true)}
          />
        </OutputStep>
        <OutputStep
          marker={<FlaskConical className="h-3 w-3" />}
          title={
            <>
              Test it
              <span className="text-xs font-normal text-gray-400 dark:text-gray-500">optional</span>
            </>
          }
          done={tested}
          last
          className="@3xl:col-span-2 @3xl:row-start-2"
          description={<>Run it in {terminal} to feed the script sample data. It should print your line.</>}
        >
          <CopyBlock
            title={os === "windows" ? "Git Bash" : "Terminal"}
            text={test}
            lang="bash"
            copyLabel="Copy the test command"
            hint="Run it. You should see your line, with sample values."
            note={
              <>
                Nothing printed?{" "}
                <a href="#troubleshooting" className={TEXT_LINK}>
                  See troubleshooting
                </a>
                . In Claude Code, the line sits at the bottom and refreshes after each new message.
              </>
            }
            onCopied={() => setTested(true)}
          />
        </OutputStep>
      </ol>
    </div>
  );
}
