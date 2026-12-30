import { useState } from "react";
import { ClipboardPaste } from "lucide-react";
import { isImeComposing } from "../../imeComposing";
import { FIELD_CLASS } from "../ui/fields";
import { NO_SERVER_FOUND, parsePasted, type PastedServer } from "./mcpParse";

const LINE = "h-px flex-1 bg-[var(--border)]";

/** Where a new server starts: what its README shows, pasted, fills in the form
 *  below. Text that isn't a server stays, with what it takes. */
export function McpPasteField({ onUse }: { onUse: (server: PastedServer) => void }) {
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const use = (value: string): boolean => {
    const server = parsePasted(value);
    if (server) onUse(server);
    else setFailed(value.trim() !== "");
    return !!server;
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label
          className={`${FIELD_CLASS} flex items-center gap-2 px-2.5 focus-within:border-[var(--accent-cyan)] ${failed ? "!border-[var(--accent-amber)]" : ""}`}
        >
          <ClipboardPaste size={14} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setFailed(false);
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              e.preventDefault();
              if (!use(pasted)) setText(pasted.trim());
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || isImeComposing(e)) return;
              e.preventDefault();
              use(text);
            }}
            placeholder="Paste JSON or a claude mcp add command"
            aria-label="Paste JSON or a claude mcp add command"
            aria-invalid={failed || undefined}
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent py-2 text-[12.5px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
        </label>
        {failed && (
          <p role="alert" className="text-[11.5px] text-[var(--accent-amber-text)]">
            {NO_SERVER_FOUND}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2.5 text-[11.5px] text-[var(--text-muted)]">
        <span className={LINE} />
        or fill it in
        <span className={LINE} />
      </div>
    </div>
  );
}
