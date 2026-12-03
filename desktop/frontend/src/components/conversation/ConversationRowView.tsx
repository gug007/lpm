import { memo } from "react";
import { dayLabel, gapLabel, sameRow, type ConversationRow } from "../../conversation/rows";
import { ConversationAgent } from "./ConversationAgent";
import { ConversationAnswer } from "./ConversationAnswer";
import { ConversationRule } from "./ConversationRule";
import { ConversationNotice } from "./ConversationNotice";
import { ConversationPlan } from "./ConversationPlan";
import { ConversationPrompt } from "./ConversationPrompt";
import { ConversationSteps } from "./ConversationSteps";
import { ConversationTurnEnd } from "./ConversationTurnEnd";
import { ConversationWork } from "./ConversationWork";

export const ConversationRowView = memo(function ConversationRowView({ row }: { row: ConversationRow }) {
  switch (row.kind) {
    case "day":
      return <ConversationRule label={dayLabel(row.day)} />;
    case "gap":
      return <ConversationRule label={gapLabel(row.hours)} faint />;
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
      if (item.kind === "text") {
        return <ConversationAnswer text={item.text} lead={row.lead?.map((piece) => piece.text)} reply={row.reply} />;
      }
      return <ConversationNotice item={item} />;
    }
  }
}, (a, b) => sameRow(a.row, b.row));
