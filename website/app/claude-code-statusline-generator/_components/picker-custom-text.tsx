import { Pencil } from "lucide-react";
import { CUSTOM_TEXT_MAX } from "./claude-items";

export function PickerCustomText({
  value,
  colorClassName,
  onChange,
}: {
  value: string;
  colorClassName: string;
  onChange: (text: string) => void;
}) {
  const left = CUSTOM_TEXT_MAX - value.length;
  return (
    <div className="flex min-w-0 max-w-full flex-1 basis-48 items-center gap-2">
      <label className="relative flex min-w-0 max-w-[15rem] flex-1 items-center">
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={CUSTOM_TEXT_MAX}
          placeholder="Type your text"
          aria-label="Custom text"
          spellCheck={false}
          autoComplete="off"
          className={`h-8 w-full min-w-0 rounded-md border border-dashed border-zinc-500 bg-[#080808] pl-2 pr-7 font-mono text-xs caret-white placeholder:text-zinc-500 focus:border-solid focus:border-zinc-300 ${colorClassName}`}
        />
        <Pencil
          className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-zinc-500"
          aria-hidden
        />
      </label>
      {!value.trim() ? (
        <span className="shrink-0 text-[11px] text-amber-700 dark:text-amber-400">
          Left out while empty
        </span>
      ) : (
        left <= 8 && (
          <span className="shrink-0 text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
            {left} left
          </span>
        )
      )}
    </div>
  );
}
