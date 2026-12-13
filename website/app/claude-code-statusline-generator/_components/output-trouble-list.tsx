import { CommandBlock } from "@/components/command-block";
import {
  CLAUDE_DOT,
  CODEX_DOT,
  INLINE_CODE,
  TEXT_LINK,
} from "@/app/claude-code-codex-token-usage/_components/page-styles";
import { SCRIPT_PATH } from "./claude-script";
import { JQ_INSTALL, OS_LIST } from "./output-os";
import { OutputTroubleItem } from "./output-trouble-item";

const code = (text: string) => <code className={INLINE_CODE}>{text}</code>;

const JQ_ROWS = OS_LIST.map(({ id, label }) => [label, JQ_INSTALL[id]]);

const GROUP_LABEL = "flex items-center gap-2 border-b border-gray-200 bg-gray-50/80 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400";

export function OutputTroubleList() {
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.02]">
      <h4 className={GROUP_LABEL}>
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CLAUDE_DOT }} aria-hidden />
        Claude Code
      </h4>
      <OutputTroubleItem question="The line is blank">
        <p>
          Run the Test it command from the{" "}
          <a href="#generator" className={TEXT_LINK}>
            generator
          </a>
          . If it prints your line, the script is fine: check that{" "}
          {code("~/.claude/settings.json")} is valid JSON and that its {code("statusLine")} command
          is {code(SCRIPT_PATH)}.
        </p>
        <p>
          If it prints nothing or an error, fix the script first. It has to print to stdout and exit
          with code 0, or Claude Code shows nothing.
        </p>
      </OutputTroubleItem>

      <OutputTroubleItem question="jq: command not found">
        <p>The script reads Claude Code&apos;s JSON with jq. Install it, then check it:</p>
        <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
          {JQ_ROWS.map(([os, command]) => (
            <div key={os} className="contents">
              <dt className="text-[13px] font-medium text-gray-700 dark:text-gray-300">{os}</dt>
              <dd className="min-w-0">
                <CommandBlock size="sm">{command}</CommandBlock>
              </dd>
            </div>
          ))}
        </dl>
        <p>
          {code("jq --version")} should print a version. On Windows, reopen Git Bash and Claude Code
          afterwards so they find it.
        </p>
      </OutputTroubleItem>

      <OutputTroubleItem question="Permission denied">
        <p>
          The file isn&apos;t runnable. The install command sets this for you; a downloaded file
          always needs it:
        </p>
        <CommandBlock size="sm">{`chmod +x ${SCRIPT_PATH}`}</CommandBlock>
      </OutputTroubleItem>

      <OutputTroubleItem question="Blank in a new folder">
        <p>
          The status line stays blank until you accept the workspace trust prompt for that folder.
          Accept it and the line shows at the next update.
        </p>
      </OutputTroubleItem>

      <OutputTroubleItem question="See what the script is doing">
        <p>
          Start Claude Code with debug output. It shows what the script writes to stderr, such as a
          jq error:
        </p>
        <CommandBlock size="sm">claude --debug</CommandBlock>
      </OutputTroubleItem>

      <OutputTroubleItem question="Some items never show up">
        <p>The script leaves out any item with nothing to show, so this is often expected:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>5-hour and weekly usage come only for Pro, Max and Ultra, after the first response.</li>
          <li>Context used can be empty early in a session.</li>
          <li>Lines changed stays hidden while both counts are 0.</li>
          <li>The Git branch is left out outside a repository.</li>
          <li>Session cost shows $0.00 until there is some.</li>
        </ul>
      </OutputTroubleItem>

      <OutputTroubleItem question="The paste fails in fish or PowerShell">
        <p>
          The install command uses a bash here-document ({code("<<'EOF'")}), which those shells
          don&apos;t understand. Type {code("bash")}, press Enter, then paste it. Or use Download
          statusline.sh instead.
        </p>
      </OutputTroubleItem>

      <OutputTroubleItem question="On Windows">
        <p>
          Install{" "}
          <a href="https://gitforwindows.org" target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
            Git for Windows
          </a>{" "}
          and jq. Claude Code runs status line commands through Git Bash when it&apos;s installed,
          and otherwise through PowerShell, which can&apos;t run this bash script.
        </p>
        <p>
          Paste the commands into Git Bash, reopen it after installing jq, and use forward slashes
          in any path you put in settings.json.
        </p>
      </OutputTroubleItem>

      <h4 className={GROUP_LABEL}>
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CODEX_DOT }} aria-hidden />
        Codex
      </h4>
      <OutputTroubleItem question="The footer didn't change">
        <p>
          If {code("~/.codex/config.toml")} already has a {code("[tui]")} section, put{" "}
          {code("status_line")} under it: a second {code("[tui]")} header makes the file invalid.
          Then reopen Codex.
        </p>
        <p>
          {code("/statusline")} with item IDs after it changes the current session only.{" "}
          {code("/statusline")} on its own opens a picker that saves to config.toml.
        </p>
        <p>
          Codex leaves out items it can&apos;t fill, such as Git items outside a repository. Thread
          credits, thread cost and the workspace headline appear only in Enterprise workspaces.{" "}
          {code("status_line_use_colors = false")} turns its theme colors off.
        </p>
      </OutputTroubleItem>
    </div>
  );
}
