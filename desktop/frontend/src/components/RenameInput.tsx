import { useRef, useState } from "react";
import { isImeComposing } from "../imeComposing";

interface RenameInputProps {
  initialValue: string;
  // `entered`: with Enter, rather than by leaving the field.
  onCommit: (value: string, entered: boolean) => void;
  onCancel: () => void;
}

export function RenameInput({ initialValue, onCommit, onCancel }: RenameInputProps) {
  const [value, setValue] = useState(initialValue);
  // Enter and Escape unmount this input synchronously, which fires onBlur right
  // after and would otherwise commit once more, or what was just abandoned.
  const settledRef = useRef(false);
  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (isImeComposing(e)) return;
        if (e.key === "Enter") {
          e.preventDefault();
          settledRef.current = true;
          onCommit(value, true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          settledRef.current = true;
          onCancel();
        }
      }}
      onBlur={() => {
        if (settledRef.current) return;
        onCommit(value, false);
      }}
      onFocus={(e) => e.currentTarget.select()}
      className="min-w-0 flex-1 rounded border border-[var(--accent-cyan)] bg-[var(--bg-primary)] px-1 py-0 text-sm text-[var(--text-primary)] outline-none"
    />
  );
}
