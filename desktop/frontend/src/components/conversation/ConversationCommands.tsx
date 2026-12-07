import type { ConversationFeed } from "../../conversation/useConversationFeed";
import { useConversationState } from "./conversationScope";
import { ConversationRewindPicker } from "./ConversationRewindPicker";
import { ConversationStatus } from "./ConversationStatus";
import { useChatCommands } from "./useChatCommands";

interface ConversationCommandsProps {
  terminalId: string;
  active: boolean;
  feed: Pick<ConversationFeed, "list" | "loadingEarlier" | "loadEarlier">;
}

// What /rewind and /status open in a Claude Code tab's chat, rather than in
// the terminal.
export function ConversationCommands({ terminalId, active, feed }: ConversationCommandsProps) {
  const rewind = useConversationState((state) => state.rewind);
  const commands = useChatCommands({ terminalId, active, rewind });
  return (
    <>
      {commands.picking && rewind && (
        <ConversationRewindPicker
          items={feed.list.items}
          more={feed.list.more}
          loadingEarlier={feed.loadingEarlier}
          onEarlier={feed.loadEarlier}
          onPick={commands.pick}
          onClose={commands.closePicker}
        />
      )}
      {commands.status && (
        <ConversationStatus view={commands.status} onAgain={commands.readAgain} onClose={commands.closeStatus} />
      )}
    </>
  );
}
