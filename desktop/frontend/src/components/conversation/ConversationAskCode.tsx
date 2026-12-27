import { useMemo } from "react";
import { readDialogCode } from "../../agentDialogCode";
import { hasLongLine } from "../codeWrap";
import { ConversationAskScroll } from "./ConversationAskScroll";
import { ConversationDiff } from "./ConversationDiff";
import { ConversationDiffHeader } from "./ConversationDiffHeader";
import { CODE_FILL } from "./conversationScope";

const WORDS = "select-text whitespace-pre-wrap break-words font-mono text-xs text-[var(--text-secondary)]";

// What a dialog says about what it asks, read off the screen. The code of an
// edit or a new file it shows goes under the file's header, as a diff with the
// file's colours; anything else as the words it is.
export function ConversationAskCode({ lines, question }: { lines: string[]; question: string }) {
  const said = lines.join("\n");
  const code = useMemo(() => readDialogCode(said.split("\n"), question), [said, question]);
  if (!code) {
    return (
      <ConversationAskScroll text={said}>
        <pre className={WORDS}>{said}</pre>
      </ConversationAskScroll>
    );
  }
  const changed = (type: "add" | "del") => code.rows.filter((row) => row.kind === "code" && row.type === type).length;
  const file = code.whole ? { path: code.path } : { path: code.path, added: changed("add"), removed: changed("del") };
  const wraps = code.rows.some((row) => row.kind === "code" && hasLongLine(row.text));
  return (
    <ConversationAskScroll text={said}>
      <div className={`overflow-hidden rounded-md ${CODE_FILL}`}>
        <ConversationDiffHeader file={file} wraps={wraps} />
        <ConversationDiff rows={code.rows} path={code.path} whole={code.whole} />
      </div>
      {code.after.length > 0 && <pre className={WORDS}>{code.after.join("\n")}</pre>}
    </ConversationAskScroll>
  );
}
