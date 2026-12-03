import { memo } from "react";
import { sameRow, type ConversationRow } from "../../conversation/rows";
import { ConversationAgent } from "./ConversationAgent";
import { ConversationAnswer } from "./ConversationAnswer";
import { ConversationDayDivider } from "./ConversationDayDivider";
import { ConversationGap } from "./ConversationGap";
import { ConversationNotice } from "./ConversationNotice";
import { ConversationPlan } from "./ConversationPlan";
import { ConversationPrompt } from "./ConversationPrompt";
import { ConversationSteps } from "./ConversationSteps";
import { ConversationTurnEnd } from "./ConversationTurnEnd";
import { ConversationWork } from "./ConversationWork";

export const ConversationRowView = memo(function ConversationRowView({ row }: { row: ConversationRow }) {
  switch (row.kind) {
    case "day":
      return <ConversationDayDivider day={row.day} />;
    case "gap":
      return <ConversationGap hours={row.hours} />;
    case "turnEnd":
      return <ConversationTurnEnd end={row.end} />;
    case "steps":
      return <ConversationSteps steps={row.steps} />;
    case "agent":
      return <ConversationAgent item={row.item} />;
    case "plan":
      return <ConversationPlan todos={row.todos} />;
    case "work":
      return (
        <ConversationWork work={row.work}>
          {row.work.rows.map((inner) => (
            <ConversationRowView key={inner.id} row={inner} />
          ))}
        </ConversationWork>
      );
    case "item": {
      const { item } = row;
      if (item.kind === "prompt") return <ConversationPrompt item={item} />;
      if (item.kind === "text") return <ConversationAnswer text={item.text} reply={row.reply} />;
      return <ConversationNotice text={item.text} />;
    }
  }
}, (a, b) => sameRow(a.row, b.row));
