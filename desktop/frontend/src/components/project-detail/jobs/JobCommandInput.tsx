import { useRef, type ChangeEvent, type KeyboardEvent } from "react";
import { useAutoGrowTextarea } from "../../../hooks/useAutoGrowTextarea";
import { isImeComposing } from "../../../imeComposing";
import { matchesChord } from "../../../keys";
import { shellOneLine } from "../../../shellOneLine";

// Six 20px lines and the padding around them.
const MAX_PX = 144;

// The command an automation runs: one shell line that wraps, so all of what
// will run unattended can be read. Return adds no line and a pasted one is
// joined on, but a script its config holds over several lines is left as it is.
export function JobCommandInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useAutoGrowTextarea(ref, value, MAX_PX);

  const change = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const el = e.target;
    if (value.includes("\n") || !/[\r\n]/.test(el.value)) {
      onChange(el.value);
      return;
    }
    const { line, caret } = shellOneLine(el.value, el.selectionStart);
    el.value = line;
    el.setSelectionRange(caret, caret);
    onChange(line);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || isImeComposing(e)) return;
    // Left to the editor, which saves on it.
    if (matchesChord(e, { key: "Enter", meta: true })) return;
    e.preventDefault();
  };

  return (
    <div className="overflow-hidden rounded-xl border border-transparent bg-[var(--bg-secondary)]/40 transition focus-within:border-[var(--accent-cyan)]/60">
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={change}
        onKeyDown={onKeyDown}
        aria-label="Command"
        placeholder="npm run refresh-fixtures"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="block w-full resize-none overflow-y-auto border-none bg-transparent px-4 py-3 font-mono text-[13px] leading-5 text-[var(--text-primary)] outline-none [overflow-wrap:anywhere] placeholder:text-[var(--text-muted)]"
      />
    </div>
  );
}
