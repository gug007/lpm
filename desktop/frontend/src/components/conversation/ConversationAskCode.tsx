import { dialogCodeText } from "../../agentDialogCode";
import type { AskSummary } from "../../askSummary";
import { CommandText } from "../CommandText";
import { ConversationAskScroll } from "./ConversationAskScroll";
import { ConversationDiff } from "./ConversationDiff";
import { CODE_FILL } from "./conversationScope";

const BOX = `overflow-hidden rounded-md ${CODE_FILL}`;
const TEXT = "m-0 select-text whitespace-pre-wrap break-words font-mono text-xs";

// What a dialog says it asks about, read off the screen: a command, an edit or
// a new file as a diff in the file's colours, or else the words it is.
export function ConversationAskCode({ command, code, words }: Pick<AskSummary, "command" | "code" | "words">) {
  const text = code ? dialogCodeText(code) : (command ?? words);
  if (text === undefined) return null;
  return (
    <ConversationAskScroll text={text}>
      {code ? (
        <div className={BOX}>
          <ConversationDiff rows={code.rows} path={code.path} whole={code.whole} />
        </div>
      ) : command !== undefined ? (
        <div className={BOX}>
          <pre className={`${TEXT} px-2.5 py-2 leading-[1.55] text-[var(--text-primary)]`}>
            <CommandText text={text} />
          </pre>
        </div>
      ) : (
        <pre className={`${TEXT} text-[var(--text-secondary)]`}>{text}</pre>
      )}
    </ConversationAskScroll>
  );
}
