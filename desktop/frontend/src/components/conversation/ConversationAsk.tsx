import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { actOnAgentDialog, answerAgentDialog, useAgentDialog } from "../../agentDialogScreen";
import { refuses, toggles, type AgentDialog, type AgentDialogOption } from "../../agentDialog";
import type { FormAction } from "../../agentDialogForm";
import { askKey } from "../../conversation/askKeys";
import type { ToolItem } from "../../conversation/types";
import { toast } from "../../notifications/toast";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAskHeader } from "./ConversationAskHeader";
import { ConversationAskKeys } from "./ConversationAskKeys";
import { ConversationAskNote } from "./ConversationAskNote";
import { ConversationAskOption } from "./ConversationAskOption";
import { ConversationAskPreview } from "./ConversationAskPreview";
import { ConversationAskStep } from "./ConversationAskStep";
import { ConversationAskTabs } from "./ConversationAskTabs";

// A plain surface, so the question and its answers read; the amber is left to
// the ring, the header and the answer ↵ would pick.
const ASK_CARD =
  "bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_32%,transparent),0_8px_24px_rgba(0,0,0,0.14)] outline-none focus-visible:shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--accent-amber)_70%,transparent),0_8px_24px_rgba(0,0,0,0.14)]";

/** Whether answering `option` of `dialog` ends the question: a ticked box
 *  doesn't, and a form's answers move on to its next question, until Submit's. */
const ends = (dialog: AgentDialog, option: AgentDialogOption) =>
  !toggles(option) && (!dialog.tabs || dialog.tabs[dialog.tabs.length - 1].current);

// The question the agent asks on its screen, answered here in a click, as a
// keypress in the terminal would; in a pick-many question a click ticks a box,
// and Submit moves on. A form of several questions has a tab for each, the
// preview beside the options, a note, and the terminal's keys, which the card
// takes once clicked. Without one to read, a pointer to the terminal.
// `step` is the call it waits on, shown whole so approving it is approving what
// it does; saying no moves to the message box, for what to do instead.
export function ConversationAsk({
  terminalId,
  agent,
  since,
  step,
  onShowTerminal,
}: {
  terminalId: string;
  agent: string;
  /** When the agent began waiting, for how long it has. */
  since: number | null;
  step?: ToolItem;
  onShowTerminal: () => void;
}) {
  const dialog = useAgentDialog(terminalId);
  const card = useRef<HTMLElement>(null);
  const [sent, setSent] = useState(false);
  const [changed, setChanged] = useState(false);
  const [noting, setNoting] = useState(false);
  useEffect(() => {
    if (!dialog) return;
    setSent(false);
    setChanged(false);
  }, [dialog]);

  if (sent) return <p className="text-xs text-[var(--text-muted)]">Sent</p>;
  const header = (
    <ConversationAskHeader agent={agent} asking={!!dialog} since={since} onShowTerminal={onShowTerminal} />
  );
  if (!dialog) return header;

  const failed = (err: unknown) => toast.error(`Couldn't answer: ${String(err)}`);
  const done = () => {
    setSent(true);
    focusComposer(terminalId);
  };

  const pick = (option: AgentDialogOption) => {
    answerAgentDialog(terminalId, dialog, option)
      .then((result) => {
        if (result === "changed") return setChanged(true);
        if (option.typed) {
          setSent(true);
          return onShowTerminal();
        }
        if (!ends(dialog, option)) return;
        setSent(true);
        if (refuses(option) || dialog.tabs) focusComposer(terminalId);
      })
      .catch(failed);
  };

  const act = (action: FormAction) => {
    actOnAgentDialog(terminalId, dialog, action)
      .then((result) => {
        if (result === "changed") setChanged(true);
        else if (action.kind === "cancel") done();
      })
      .catch(failed);
  };

  const closeNote = () => {
    setNoting(false);
    card.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const key = askKey(e, dialog);
    if (!key) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat && !("form" in key && key.form.kind === "move")) return;
    if ("pick" in key) pick(key.pick);
    else if ("form" in key) act(key.form);
    else setNoting(true);
  };

  const listed = !!dialog.preview || dialog.options.some((option) => option.description);
  const options = (
    <div className={listed ? "flex min-w-0 flex-1 flex-col gap-1.5" : "flex flex-wrap gap-1.5"}>
      {dialog.options.map((option) => (
        <ConversationAskOption key={option.key} option={option} listed={listed} onPick={pick} />
      ))}
    </div>
  );
  return (
    <section
      ref={card}
      tabIndex={-1}
      aria-label={`${agent}'s question`}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) card.current?.focus({ preventScroll: true });
      }}
      className={`group/ask flex flex-col gap-2.5 rounded-[14px] p-3.5 ${ASK_CARD}`}
    >
      {header}
      {dialog.tabs && (
        <ConversationAskTabs tabs={dialog.tabs} onPick={(to) => act({ kind: "tab", to })} />
      )}
      <ConversationAskStep agent={agent} step={step} dialog={dialog} />
      {dialog.preview ? (
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex min-w-[180px] flex-1">{options}</div>
          <ConversationAskPreview rows={dialog.preview} />
        </div>
      ) : (
        options
      )}
      {dialog.submit && (
        <div className="flex">
          <ConversationAskOption option={dialog.submit} listed={false} onPick={pick} />
        </div>
      )}
      {dialog.note !== undefined && (
        <ConversationAskNote
          key={noting ? "editing" : "shown"}
          note={dialog.note}
          editing={noting}
          onEdit={() => setNoting(true)}
          onSave={(text) => {
            act({ kind: "note", text });
            closeNote();
          }}
          onClose={closeNote}
        />
      )}
      {(dialog.tabs || dialog.preview) && (
        <ConversationAskKeys dialog={dialog} onAct={act} onNote={() => setNoting(true)} />
      )}
      {changed && (
        <p className="text-xs text-[var(--accent-red-text)]">The question changed on screen. Look again.</p>
      )}
    </section>
  );
}
