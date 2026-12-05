import { useEffect, useState } from "react";
import { AgentConversationSearch } from "../../bridge/commands";
import { CHAT_SEARCH_MIN, NO_CHAT_SEARCH, type ChatSearch } from "./chatSearch";

const WAIT_MS = 300;

// The project's other conversations that say `query`, asked for once typing
// stops for a moment. Each newer search stops the one before it, and a reply to
// an older query is dropped.
export function useChatSearch(
  projectName: string,
  query: string,
  exclude: string | undefined,
  on: boolean,
): { result: ChatSearch; searching: boolean; error: string | null } {
  const words = query.trim();
  const asked = on && words.length >= CHAT_SEARCH_MIN;
  const [state, setState] = useState<{ key: string; result: ChatSearch; error: string | null } | null>(null);
  const key = `${projectName}\u0000${exclude ?? ""}\u0000${words}`;
  useEffect(() => {
    if (!asked) return;
    let live = true;
    const timer = setTimeout(() => {
      AgentConversationSearch(projectName, words, exclude ?? null).then(
        (result) => live && setState({ key, result: { ...NO_CHAT_SEARCH, ...result }, error: null }),
        (err: unknown) => live && setState({ key, result: NO_CHAT_SEARCH, error: String(err) }),
      );
    }, WAIT_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [asked, key, projectName, words, exclude]);
  const current = asked && state?.key === key ? state : null;
  // What the words before found stays up while the new ones are looked for.
  const shown = current ?? (asked && !state?.error ? state : null);
  return { result: shown?.result ?? NO_CHAT_SEARCH, searching: asked && !current, error: current?.error ?? null };
}
