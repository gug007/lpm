import { lazy, Suspense } from "react";
import { dialogCodeText } from "../agentDialogCode";
import type { AskSummary } from "../askSummary";
import { CommandRiskLine } from "./CommandRiskLine";
import { CommandText } from "./CommandText";
import { ConversationAskScroll } from "./conversation/ConversationAskScroll";

// Loaded with the first edit asked about: it brings the code's colours, which
// the sidebar has no other need of.
const ConversationDiff = lazy(() => import("./conversation/ConversationDiff").then((m) => ({ default: m.ConversationDiff })));

const TEXT = "m-0 select-text whitespace-pre-wrap font-mono text-[10.5px] leading-4 [overflow-wrap:anywhere]";
const CODE = `${TEXT} px-2 py-1.5 text-[var(--text-primary)]`;
const BOX = "overflow-hidden rounded-md bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)]";

/** What a sidebar question is about, in the box its chat has for it: a command
 *  or an edit's lines, or else the screen's words, and under them what the agent
 *  says about it, and what a command can't undo. */
export function SidebarAskAbout({ command, code, words, remarks }: Pick<AskSummary, "command" | "code" | "words" | "remarks">) {
  const text = code ? dialogCodeText(code) : (command ?? words);
  return (
    <>
      {text !== undefined && (
        <ConversationAskScroll text={text} compact>
          {code ? (
            <div className={BOX}>
              <Suspense fallback={<pre className={CODE}>{text}</pre>}>
                <ConversationDiff rows={code.rows} path={code.path} whole compact />
              </Suspense>
            </div>
          ) : command !== undefined ? (
            <div className={BOX}>
              <pre className={CODE}>
                <CommandText text={text} />
              </pre>
            </div>
          ) : (
            <pre className={`${TEXT} text-[var(--text-secondary)]`}>{text}</pre>
          )}
        </ConversationAskScroll>
      )}
      {remarks.length > 0 && (
        <div className="whitespace-pre-wrap text-[11px] leading-[15px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
          {remarks.join("\n")}
        </div>
      )}
      <CommandRiskLine command={command} compact />
    </>
  );
}
