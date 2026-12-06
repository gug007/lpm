import { Loader2 } from "lucide-react";
import { COLUMN, PILL_BUTTON } from "./conversationScope";

// Above a conversation's oldest entry shown, while there are earlier ones to load.
export function ConversationEarlier({ loading, zoom, onLoad }: { loading: boolean; zoom: number; onLoad: () => void }) {
  return (
    <div className={`${COLUMN} flex flex-col pb-2.5`} style={{ zoom }}>
      <button type="button" disabled={loading} onClick={onLoad} className={`self-center ${PILL_BUTTON}`}>
        {loading && <Loader2 size={12} className="animate-spin" />}
        Show earlier
      </button>
    </div>
  );
}
