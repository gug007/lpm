import { Circle, CircleDot, Square, SquareCheck } from "lucide-react";
import { useState } from "react";
import type { McpForm, McpFormAction } from "../../agentDialogMcpForm";
import { isImeComposing } from "../../imeComposing";

const ROW = "flex flex-col gap-2 rounded-[10px] px-3 py-2";
const ON =
  "bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_55%,transparent)]";
const OFF =
  "bg-[color-mix(in_srgb,var(--text-primary)_2.5%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text-primary)_12%,transparent)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]";
const INPUT =
  "h-8 w-full min-w-0 rounded-[8px] bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_45%,transparent)] placeholder:text-[var(--text-muted)]";
const BUTTON = "h-7 rounded-md px-2.5 text-xs font-medium transition-colors";
const MAIN = `${BUTTON} bg-[color-mix(in_srgb,var(--accent-amber)_20%,transparent)] text-[var(--accent-amber-text)] hover:bg-[color-mix(in_srgb,var(--accent-amber)_30%,transparent)]`;
const OTHER = `${BUTTON} bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] text-[var(--text-primary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_12%,transparent)]`;
const QUIET = `${BUTTON} text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`;
const PICKED = "bg-[color-mix(in_srgb,var(--accent-amber)_20%,transparent)] text-[var(--accent-amber-text)]";
const MORE = "self-start text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]";

// An MCP server's form, filled in here as in the terminal: a field is picked to
// work on, and then takes its words, its pick from a list or its yes or no.
// Words typed go to the terminal when ↵ sets them, or before whatever is done
// next; Accept sends the form, Decline turns it down.
export function ConversationAskMcpForm({ form, onAct }: { form: McpForm; onAct: (action: McpFormAction) => void }) {
  const [draft, setDraft] = useState<{ label: string; text: string } | null>(null);
  const current = form.fields.find((field) => field.current);
  const typed = draft && current?.kind === "text" && draft.label === current.label ? draft.text : null;
  const act = (action: McpFormAction) => {
    if (typed !== null && typed !== current?.value && action.kind !== "text") onAct({ kind: "text", text: typed });
    setDraft(null);
    onAct(action);
  };
  return (
    <>
      <p className="text-[15px] font-semibold leading-snug text-[var(--text-primary)]">{form.message}</p>
      <p className="-mt-1.5 text-xs text-[var(--text-muted)]">From the {form.server} MCP server</p>
      {form.url && (
        <div className="flex flex-col gap-1">
          <p className="select-text whitespace-pre-wrap break-all rounded-[8px] bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]">
            {form.url.join("\n")}
          </p>
          <p className="text-xs text-[var(--text-muted)]">Accept opens it in your browser.</p>
        </div>
      )}
      <div className="flex flex-col gap-1.5 empty:hidden">
        {form.above > 0 && (
          <button type="button" className={MORE} onClick={() => act({ kind: "field", to: -1 })}>
            {form.above} more above
          </button>
        )}
        {form.fields.map((field, i) => (
          <div key={field.label} className={`${ROW} ${field.current ? ON : OFF}`}>
            <button
              type="button"
              aria-current={field.current || undefined}
              onClick={() => !field.current && act({ kind: "field", to: i })}
              className="flex w-full items-baseline gap-2 text-left"
            >
              <span className="shrink-0 text-[13px] font-medium text-[var(--text-primary)]">
                {field.label}
                {field.required && <span className="text-[var(--accent-amber-text)]"> *</span>}
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-secondary)]">
                {field.value || <span className="text-[var(--text-muted)]">Not set</span>}
              </span>
            </button>
            {field.description && (
              <p className="-mt-1 text-xs text-[var(--text-muted)]">{field.description}</p>
            )}
            {field.current && field.kind === "text" && (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  aria-label={field.label}
                  maxLength={1000}
                  value={typed ?? field.value}
                  placeholder="Type something"
                  onChange={(e) => setDraft({ label: field.label, text: e.target.value.replace(/[\r\n]+/g, " ") })}
                  onKeyDown={(e) => {
                    if (isImeComposing(e) || e.key !== "Enter") return;
                    e.preventDefault();
                    act({ kind: "text", text: typed ?? field.value });
                  }}
                  className={INPUT}
                />
                <button type="button" className={OTHER} onClick={() => act({ kind: "text", text: typed ?? field.value })}>
                  Set
                </button>
              </div>
            )}
            {field.current && field.kind === "list" && !field.choices && (
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className={OTHER} onClick={() => act({ kind: "open" })}>
                  Choose…
                </button>
                {field.value && (
                  <button type="button" className={QUIET} onClick={() => act({ kind: "unset" })}>
                    Clear
                  </button>
                )}
              </div>
            )}
            {field.current && field.choices && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={field.label}>
                {field.choices.map((choice, j) => {
                  const Mark = field.many ? (choice.picked ? SquareCheck : Square) : choice.picked ? CircleDot : Circle;
                  return (
                    <button
                      key={choice.label}
                      type="button"
                      aria-pressed={choice.picked}
                      onClick={() => act({ kind: "choose", to: j })}
                      className={`${BUTTON} inline-flex items-center gap-1.5 ${choice.picked ? PICKED : OTHER}`}
                    >
                      <Mark size={13} aria-hidden="true" />
                      {choice.label}
                    </button>
                  );
                })}
                {field.many && (
                  <button type="button" className={QUIET} onClick={() => act({ kind: "close" })}>
                    Done
                  </button>
                )}
              </div>
            )}
            {field.current && field.kind === "toggle" && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={field.label}>
                {(["Yes", "No"] as const).map((answer) => (
                  <button
                    key={answer}
                    type="button"
                    aria-pressed={field.value === answer}
                    onClick={() => act({ kind: "toggle", to: answer })}
                    className={`${BUTTON} ${field.value === answer ? PICKED : OTHER}`}
                  >
                    {answer}
                  </button>
                ))}
                {field.value && (
                  <button type="button" className={QUIET} onClick={() => act({ kind: "unset" })}>
                    Clear
                  </button>
                )}
              </div>
            )}
            {field.error && <p className="text-xs text-[var(--accent-red-text)]">{field.error}</p>}
          </div>
        ))}
        {form.below > 0 && (
          <button type="button" className={MORE} onClick={() => act({ kind: "field", to: form.fields.length })}>
            {form.below} more below
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={MAIN} onClick={() => act({ kind: "accept" })}>
          Accept
        </button>
        <button type="button" className={OTHER} onClick={() => act({ kind: "decline" })}>
          Decline
        </button>
      </div>
    </>
  );
}
