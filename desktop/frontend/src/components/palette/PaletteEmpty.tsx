import { CHAT_SEARCH_MIN } from "../../conversation/chatSearch";
import { scopeDef, type PaletteScope } from "../../palette/types";

function emptyText(scope: PaletteScope, query: string, searching: boolean): string {
  const words = query.trim();
  if (scope === "chats") {
    if (words.length < CHAT_SEARCH_MIN) return "Type a few words to find them in what was asked and answered, in every project.";
    return searching ? "Reading the newest conversations…" : `No chat says “${words}”.`;
  }
  if (!words) return `Nothing to show in ${scopeDef(scope).label} yet.`;
  return `Nothing matches “${words}”.`;
}

export function PaletteEmpty({ scope, query, searching }: { scope: PaletteScope; query: string; searching: boolean }) {
  return <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">{emptyText(scope, query, searching)}</div>;
}
