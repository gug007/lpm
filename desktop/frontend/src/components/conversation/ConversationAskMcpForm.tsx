import { useState } from "react";
import { FIELD_TOO_LONG, fieldTooLong } from "../../answerLength";
import type { McpForm, McpFormAction } from "../../agentDialogMcpForm";
import { isImeComposing } from "../../imeComposing";
import { BUTTON, MAIN, MORE, OTHER, PICKED, QUIET } from "./askFormStyle";
import { PINNED } from "./askPinned";
import { ConversationAskAlert } from "./ConversationAskAlert";
import { ConversationAskMcpChoices } from "./ConversationAskMcpChoices";

const ROW = "flex flex-col gap-2 rounded-[10px] px-3 py-2";
const ON =
  "bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_55%,transparent)]";
const OFF =
  "bg-[color-mix(in_srgb,var(--text-primary)_2.5%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text-primary)_12%,transparent)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]";
const INPUT =
  "h-8 w-full min-w-0 rounded-[8px] bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_45%,transparent)] placeholder:text-[var(--text-muted)]";
// An MCP server's form, filled in here as in the terminal: a field is picked to
// work on, and then takes its words, its pick from a list or its yes or no.
// Words typed go to the terminal when ↵ sets them, or before whatever is done
// next; Accept sends the form, Decline turns it down.
// `busy` while an accepted one is on its way.
export function ConversationAskMcpForm({
  form,
  busy = false,
  onAct,
}: {
  form: McpForm;
  busy?: boolean;
  onAct: (action: McpFormAction) => void;
}) {
  const [draft, setDraft] = useState<{ label: string; text: string } | null>(null);
  const current = form.fields.find((field) => field.current);
  const typed = draft && current?.kind === "text" && draft.label === current.label ? draft.text : null;
  const long = typed !== null && fieldTooLong(typed);
  // One cut short is only ever written again, so its field starts out empty.
  const wrote = typed !== null && typed !== (current?.cut ? "" : current?.value);
  const act = (action: McpFormAction) => {
    if (long && action.kind !== "decline") return;
    if (!long && wrote && action.kind !== "text") onAct({ kind: "text", text: typed });
    setDraft(null);
    onAct(action);
  };
  const set = () => wrote && act({ kind: "text", text: typed });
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
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  autoFocus
                  aria-label={field.label}
                  aria-invalid={long || undefined}
                  value={typed ?? (field.cut ? "" : field.value)}
                  placeholder="Type something"
                  onChange={(e) => setDraft({ label: field.label, text: e.target.value.replace(/[\r\n]+/g, " ") })}
                  onKeyDown={(e) => {
                    if (isImeComposing(e) || e.key !== "Enter") return;
                    e.preventDefault();
                    set();
                  }}
                  className={`${INPUT} flex-1`}
                />
                <button type="button" className={`${OTHER} disabled:opacity-45`} disabled={long} onClick={set}>
                  Set
                </button>
                {field.cut && (
                  <button type="button" className={QUIET} onClick={() => act({ kind: "text", text: "" })}>
                    Clear
                  </button>
                )}
                {field.cut && !long && (
                  <p className="w-full text-xs text-[var(--text-muted)]">Too long to show in full. Write it again to change it.</p>
                )}
                {long && <ConversationAskAlert text={FIELD_TOO_LONG} wide />}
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
            {field.current && field.choices && <ConversationAskMcpChoices field={field} onAct={act} />}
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
      <div className={`flex flex-wrap gap-1.5 ${PINNED}`}>
        <button type="button" className={`${MAIN} disabled:opacity-45`} disabled={busy || long} onClick={() => act({ kind: "accept" })}>
          {busy ? "Sending…" : "Accept"}
        </button>
        <button type="button" className={OTHER} disabled={busy} onClick={() => act({ kind: "decline" })}>
          Decline
        </button>
      </div>
    </>
  );
}
