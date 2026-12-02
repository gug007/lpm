import { memo } from "react";
import { sameRow, type ConversationRow } from "../../conversation/rows";
import { ConversationAnswer } from "./ConversationAnswer";
import { ConversationDayDivider } from "./ConversationDayDivider";
import { ConversationLookups } from "./ConversationLookups";
import { ConversationNotice } from "./ConversationNotice";
import { ConversationPrompt } from "./ConversationPrompt";
import { ConversationStep } from "./ConversationStep";
import { ConversationTurnEnd } from "./ConversationTurnEnd";

export const ConversationRowView = memo(function ConversationRowView({ row }: { row: ConversationRow }) {
  switch (row.kind) {
    case "day":
      return <ConversationDayDivider day={row.day} />;
    case "turnEnd":
      return <ConversationTurnEnd end={row.end} />;
    case "lookups":
      return <ConversationLookups calls={row.calls} />;
    case "item": {
      const { item } = row;
      if (item.kind === "prompt") return <ConversationPrompt item={item} />;
      if (item.kind === "text") return <ConversationAnswer text={item.text} />;
      if (item.kind === "notice") return <ConversationNotice text={item.text} />;
      return <ConversationStep item={item} boxed />;
    }
  }
}, (a, b) => sameRow(a.row, b.row));
