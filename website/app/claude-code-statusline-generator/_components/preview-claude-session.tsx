import type { ReactNode } from "react";
import { PreviewCursor } from "./preview-cursor";
import type { ScenarioId } from "./preview-scenarios";
import { PreviewStack } from "./preview-stack";

const PROMPT = "-mx-1 bg-white/[0.06] px-1 pl-[calc(2ch+0.25rem)] -indent-[2ch] text-zinc-400";
const REPLY = "mt-1 pl-[2ch] -indent-[2ch] text-zinc-200";

const exchange = (prompt: string, reply: string) => (
  <>
    <p className={PROMPT}>
      <span className="text-zinc-500">&gt; </span>
      {prompt}
    </p>
    <p className={REPLY}>
      <span className="text-zinc-100">⏺ </span>
      {reply}
    </p>
  </>
);

const VIEWS: Record<ScenarioId, ReactNode> = {
  start: (
    <div className="inline-block max-w-full rounded-md border border-[#D97757]/60 px-2.5 py-1">
      <p>
        <span className="text-[#D97757]">✻ </span>
        <span className="font-semibold text-zinc-100">Claude Code</span>
        <span className="text-zinc-500"> v2.1.90</span>
      </p>
      <p className="pl-[2ch] text-zinc-500">Opus · ~/Projects/lpm</p>
    </div>
  ),
  mid: exchange("set up my status line", "Done. It shows below the input box."),
  long: exchange("run the tests and fix what fails", "Fixed 3 failing tests in the parser. All 214 pass."),
};

export function PreviewClaudeSession({
  scenario,
  statusLine,
}: {
  scenario: ScenarioId;
  statusLine: ReactNode;
}) {
  return (
    <>
      <PreviewStack active={scenario} views={VIEWS} />
      <div className="mt-3 truncate rounded-md border border-zinc-700 px-2.5 py-1">
        <span className="text-zinc-300">&gt; </span>
        <PreviewCursor />
        {scenario === "start" && (
          <span className="text-zinc-500">Try &quot;how does this project build?&quot;</span>
        )}
      </div>
      <div className="mt-1.5 px-2.5">{statusLine}</div>
    </>
  );
}
