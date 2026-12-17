import type { ClosingQuestion } from "../../conversation/closingQuestion";
import { askedSteps } from "../../conversation/ask";
import type { ConversationItem } from "../../conversation/types";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationAskQuestion } from "./ConversationAskQuestion";
import { COLUMN } from "./conversationScope";

// What the agent asks, over the message box and out of the list, so its
// answers are at hand wherever the reader has scrolled to: the question on its
// terminal, or the one its reply ends on when there are answers to pick from.
// A long one keeps to part of the pane and scrolls, with the chat still above; a
// short pane is the question's own.
export function ConversationAskDock({
  terminalId,
  agent,
  items,
  reads,
  late,
  since,
  question,
  zoom,
  hidden,
  onAsking,
  onShowTerminal,
}: {
  terminalId: string;
  agent: string;
  items: ConversationItem[];
  /** The terminal may hold a question, so its screen is read. */
  reads: boolean;
  /** Only a question still on the terminal shows, with no wait to point to. */
  late: boolean;
  since: number | null;
  /** What the agent's last reply asks. */
  question: ClosingQuestion | null;
  zoom: number;
  /** An agent's own chat shows in place of this one. */
  hidden: boolean;
  onAsking: (asking: boolean) => void;
  onShowTerminal: () => void;
}) {
  if (!reads && !question?.options.length) return null;
  return (
    <div className={hidden ? "hidden" : "flex max-h-[max(70%,min(100%,18rem))] min-h-0 flex-col"}>
      <div className={`${COLUMN} flex min-h-0 flex-col pb-1.5 pt-1 empty:hidden`} style={{ zoom }}>
        {reads ? (
          <ConversationAsk
            terminalId={terminalId}
            agent={agent}
            since={since}
            steps={askedSteps(items)}
            late={late}
            question={question}
            onAsking={onAsking}
            onShowTerminal={onShowTerminal}
          />
        ) : (
          question && <ConversationAskQuestion key={question.question} terminalId={terminalId} agent={agent} question={question} />
        )}
      </div>
    </div>
  );
}
