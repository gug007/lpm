import type { ReactNode } from "react";
import { CODEX_VERSION } from "./codex-items";
import { PreviewCursor } from "./preview-cursor";
import type { ScenarioId } from "./preview-scenarios";
import { PreviewStack } from "./preview-stack";

const PROMPT = "-mx-1 bg-white/[0.06] px-1 pl-[calc(2ch+0.25rem)] -indent-[2ch] text-zinc-300";
const REPLY = "mt-1 pl-[2ch] -indent-[2ch] text-zinc-200";

const prompt = (text: string) => (
  <p className={PROMPT}>
    <span className="text-zinc-500">› </span>
    {text}
  </p>
);

const VIEWS: Record<ScenarioId, ReactNode> = {
  start: (
    <div className="inline-block max-w-full whitespace-pre-wrap rounded-md border border-zinc-700 px-2.5 py-1">
      <p>
        <span className="text-zinc-500">&gt;_ </span>
        <span className="font-semibold text-zinc-100">OpenAI Codex</span>
        <span className="text-zinc-500"> (v{CODEX_VERSION})</span>
      </p>
      <p>
        <span className="text-zinc-500">model:     </span>gpt-5.6-sol high
      </p>
      <p>
        <span className="text-zinc-500">directory: </span>~/Projects/lpm
      </p>
    </div>
  ),
  mid: (
    <>
      {prompt("run the tests and fix what fails")}
      <p className={REPLY}>
        <span className="text-zinc-500">• </span>
        <span className="font-semibold text-zinc-100">Ran</span> npm test
      </p>
      <p className="pl-[2ch] text-zinc-500">└ 211 passed, 3 failed</p>
    </>
  ),
  long: (
    <>
      {prompt("update the changelog too")}
      <p className={REPLY}>
        <span className="text-zinc-500">• </span>
        Added the parser fixes to CHANGELOG.md.
      </p>
    </>
  ),
};

export function PreviewCodexSession({
  scenario,
  statusLine,
}: {
  scenario: ScenarioId;
  statusLine: ReactNode;
}) {
  return (
    <>
      <PreviewStack active={scenario} views={VIEWS} />
      <div className="mt-3 truncate bg-white/[0.06] px-2.5 py-1.5">
        <span className="text-zinc-300">› </span>
        <PreviewCursor />
        <span className="text-zinc-500">Ask Codex to do anything</span>
      </div>
      <div className="mt-1.5 px-2.5">{statusLine}</div>
    </>
  );
}
