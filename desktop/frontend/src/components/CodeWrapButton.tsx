import { WrapText } from "lucide-react";
import { setCodeWrap, useCodeWrap } from "./codeWrap";

// Wrap, in a code block's header: every block's long lines wrap, or scroll
// sideways again.
export function CodeWrapButton() {
  const wrap = useCodeWrap();
  return (
    <button
      type="button"
      aria-pressed={wrap}
      onClick={() => setCodeWrap(!wrap)}
      title="Wrap long lines"
      className={`flex h-6 items-center gap-1 rounded px-1.5 text-[11.5px] hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)] ${
        wrap ? "bg-[var(--bg-primary)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
      }`}
    >
      <WrapText size={12} aria-hidden="true" />
      Wrap
    </button>
  );
}
