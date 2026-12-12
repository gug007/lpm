import { changeAt } from "../../conversation/preview";
import { ConversationPart } from "./ConversationPart";
import { useStepParts } from "./useStepParts";

// What one edit of a turn did to a file, read when its row in the files list
// opens.
export function ConversationChangedFileEdit({ id, path }: { id: string; path: string }) {
  const { parts, error } = useStepParts({ id, state: "done" });
  if (error) return <p className="text-xs text-[var(--text-muted)]">Couldn't read this edit.</p>;
  if (!parts) return <p className="text-xs text-[var(--text-muted)]">Loading…</p>;
  const part = parts[changeAt(parts)];
  if (!part) return <p className="text-xs text-[var(--text-muted)]">This edit has no diff to show.</p>;
  return (
    <ConversationPart id={`fileEdit:${id}`} part={{ style: part.style, text: part.text }} path={path} commentable />
  );
}
