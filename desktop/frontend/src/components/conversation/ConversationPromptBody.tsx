import { memo, useContext, useMemo, type ReactNode } from "react";
import { promptPieces, type PromptPiece } from "../../conversation/promptPieces";
import { useAppStore } from "../../store/app";
import { rememberedChips } from "../../store/composerChipMemory";
import { projectMentionChipsFor } from "../composerMentionChips";
import { MessageCodeBlock } from "../MessageCodeBlock";
import { OWN_DIRECTION } from "../ownDirection";
import { ConversationScopeContext } from "./conversationScope";
import { ConversationPromptChip } from "./ConversationPromptChip";
import { ConversationPromptQuote } from "./ConversationPromptQuote";
import { ConversationPromptText } from "./ConversationPromptText";

function inline(piece: PromptPiece, key: number): ReactNode {
  switch (piece.kind) {
    case "text":
      return <ConversationPromptText key={key} text={piece.text} />;
    case "command":
      return (
        <span key={key} className="font-mono text-[12.5px] font-medium text-[var(--accent-blue)]">
          {piece.name}
        </span>
      );
    case "chip":
      return <ConversationPromptChip key={key} text={piece.text} spec={piece.spec} />;
    default:
      return null;
  }
}

// A sent prompt as it was written: its words with their links, a slash command
// in blue, code in a code block, quoted lines as a quote and the mentions
// the composer chipped as chips. `prompt` is its entry, for a quote to find the
// reply it came from.
export const ConversationPromptBody = memo(function ConversationPromptBody({
  text,
  prompt,
}: {
  text: string;
  prompt?: string;
}) {
  const terminalId = useContext(ConversationScopeContext)?.terminalId;
  const pieces = useMemo(
    () => promptPieces(text, { projects: projectMentionChipsFor(useAppStore.getState().projects), saved: terminalId ? rememberedChips(terminalId) : new Map() }),
    [text, terminalId],
  );
  const out: ReactNode[] = [];
  let run: ReactNode[] = [];
  const flush = () => {
    if (run.length === 0) return;
    out.push(
      <p key={`p${out.length}`} className={`${OWN_DIRECTION} whitespace-pre-wrap break-words`}>
        {run}
      </p>,
    );
    run = [];
  };
  pieces.forEach((piece, i) => {
    if (piece.kind === "code") {
      flush();
      out.push(<MessageCodeBlock key={i} code={piece.code} lang={piece.lang} />);
    } else if (piece.kind === "quote") {
      flush();
      out.push(<ConversationPromptQuote key={i} text={piece.text} prompt={prompt} />);
    } else {
      run.push(inline(piece, i));
    }
  });
  flush();
  return <>{out}</>;
});
