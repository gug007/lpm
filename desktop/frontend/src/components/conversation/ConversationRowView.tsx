import { memo } from "react";
import { useCompactChat } from "../../conversation/chatDensity";
import { dayLabel, gapLabel, sameRow, type ConversationRow } from "../../conversation/rows";
import { spaceAbove } from "../../conversation/stepLines";
import { ConversationAgent } from "./ConversationAgent";
import { ConversationAgents } from "./ConversationAgents";
import { ConversationAnswer } from "./ConversationAnswer";
import { ConversationForkMark } from "./ConversationForkMark";
import { ConversationRule } from "./ConversationRule";
import { ConversationNotice } from "./ConversationNotice";
import { ConversationPlan } from "./ConversationPlan";
import { ConversationPrompt } from "./ConversationPrompt";
import { ConversationProposal } from "./ConversationProposal";
import { ConversationStepsRow } from "./ConversationStepsRow";
import { ConversationTeammates } from "./ConversationTeammates";
import { ConversationTurnEnd } from "./ConversationTurnEnd";
import { ConversationWork } from "./ConversationWork";
import { AgentVideos } from "./video/AgentVideos";

export const ConversationRowView = memo(function ConversationRowView({ row }: { row: ConversationRow }) {
  const compact = useCompactChat();
  switch (row.kind) {
    case "day":
      return <ConversationRule label={dayLabel(row.day)} />;
    case "gap":
      return <ConversationRule label={gapLabel(row.hours)} faint />;
    case "fork":
      return <ConversationForkMark mark={row.mark} />;
    case "turnEnd":
      return <ConversationTurnEnd id={row.id} end={row.end} />;
    case "videos":
      return <AgentVideos ids={row.ids} since={row.since} />;
    case "steps":
      return <ConversationStepsRow id={row.id} steps={row.steps} over={row.over} joins={row.joins} />;
    case "agent":
      return <ConversationAgent item={row.item} />;
    case "agents":
      return <ConversationAgents items={row.items} />;
    case "plan":
      return <ConversationPlan id={row.id} todos={row.todos} />;
    case "proposal":
      return <ConversationProposal item={row.item} />;
    case "work":
      if (row.open) return <ConversationWork id={row.id} work={row.work} />;
      return (
        <ConversationWork id={row.id} work={row.work}>
          {row.work.rows.map((inner, i, rows) => (
            <div key={inner.id} className={spaceAbove(rows[i - 1], inner, compact)}>
              <ConversationRowView row={inner} />
            </div>
          ))}
        </ConversationWork>
      );
    case "item": {
      const { item } = row;
      if (item.kind === "prompt") return <ConversationPrompt item={item} />;
      if (item.kind === "teammate") return <ConversationTeammates item={item} />;
      if (item.kind === "text") {
        return (
          <ConversationAnswer
            id={row.id}
            text={item.text}
            at={item.at}
            lead={row.lead?.map((piece) => piece.text)}
            leadIds={row.lead?.map((piece) => piece.id)}
            reply={row.reply}
            latest={row.latest}
            meta={row.meta}
            media={[...(row.lead ?? []), item].flatMap((piece) => piece.media ?? [])}
          />
        );
      }
      return <ConversationNotice item={item} recap={row.recap} />;
    }
  }
}, (a, b) => sameRow(a.row, b.row));
