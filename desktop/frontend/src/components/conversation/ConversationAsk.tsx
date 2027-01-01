import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { actOnAgentDialog, actOnMcpForm, answerAgentDialog, useAgentDialog, writeAgentDialog } from "../../agentDialogScreen";
import { refuses, SUBMIT_KEY, toggles, type AgentDialog, type AgentDialogOption } from "../../agentDialog";
import { cancelsForm, type FormAction } from "../../agentDialogForm";
import type { McpFormAction } from "../../agentDialogMcpForm";
import { stillAnswers } from "../../agentDialogTicks";
import type { ClosingQuestion } from "../../conversation/closingQuestion";
import { amendBox } from "../../agentDialogInput";
import { askAnswers, listsOptions, sameQuestion, stepAsked } from "../../conversation/ask";
import { addDraftedChoice } from "../../conversation/draftedChoice";
import { forgetOwnAnswers, handBackOwnAnswer } from "../../conversation/ownAnswer";
import type { ToolItem } from "../../conversation/types";
import { askDraftKey, draftedChoice, dropAskDrafts, keepAskDraft } from "../../askDrafts";
import { endsQuestion } from "../../conversation/endsQuestion";
import { useAnswerClick } from "../../hooks/useAnswerClick";
import { toast } from "../../notifications/toast";
import { answerInComposer, clearAskAnswer, useAskAnswer } from "../../store/askAnswer";
import { sendBoxedAnswer } from "../../store/boxedAnswer";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAskChat } from "./ConversationAskChat";
import { ConversationAskEnd } from "./ConversationAskEnd";
import { ConversationAskFolded } from "./ConversationAskFolded";
import { ConversationAskHeader } from "./ConversationAskHeader";
import { ConversationAskInput } from "./ConversationAskInput";
import { ConversationAskKeys } from "./ConversationAskKeys";
import { ConversationAskMcpForm } from "./ConversationAskMcpForm";
import { ConversationAskNote } from "./ConversationAskNote";
import { ConversationAskOption } from "./ConversationAskOption";
import { ConversationAskOptions } from "./ConversationAskOptions";
import { ConversationAskStep } from "./ConversationAskStep";
import { ConversationAskTabs } from "./ConversationAskTabs";
import { ConversationAskQuestion } from "./ConversationAskQuestion";
import { ConversationScreenTail } from "./ConversationScreenTail";
import type { AskApart } from "./askApart";
import { MORE_BELOW, PINNED, SCROLLING_CARD } from "./askPinned";
import { useAskHighlight } from "./useAskHighlight";
import { useAskKeys } from "./useAskKeys";
import { useCancelGuard } from "./useCancelGuard";
import { useUncoverQuestion } from "./useUncoverQuestion";
import { useNoteAskedStep } from "./useNoteAskedStep";

const NO_STEPS: ToolItem[] = [];
// After a form action's keys, before the next is worked out from the screen.
const SETTLE_MS = 150;
// A question still up this long after its answer didn't take it, or is the same one
// asked again: it's to answer again.
const STUCK_MS = 2500;
// Nothing to read this long after an answer, with the agent still waiting (an
// answered wait moves on within 4 s, agentturn.rs): it asks what the card can't read.
const UNREAD_MS = 5000;
// An accepted form still up this long after was refused: a field is missing or wrong.
const REFUSED_MS = 900;

// The question the agent asks on its screen, answered here in a click, as a
// keypress in the terminal would; in a pick-many question a click ticks a box,
// and Submit moves on. A form of several questions has a tab for each, the
// preview beside the options, a note, and the terminal's keys, which the card
// takes once clicked. An answer the agent takes as text — its own answer, what
// a plan should change — is written in the message box, or in a field here
// when the box is hidden, and "Chat about this" moves to the message box. Without a question to read, a pointer to the
// terminal. A permission prompt's yes and no also go with words for the agent,
// as Tab amends them there. Of the calls running, `steps`, the one it asks about is
// shown whole so approving it is approving what it does; saying no moves to the
// message box, for what to do instead. `late`, once the agent's status moved on
// or before it reports at all: the question as long as it is still on screen,
// and nothing once it's gone.
// With no dialog on screen, `question`, the one its reply ends on, is asked here.
// `apart`, it shows away from the chat, with no message box to write in.
export function ConversationAsk({
  terminalId,
  agent,
  since,
  steps = NO_STEPS,
  late = false,
  question = null,
  folded,
  onFold,
  onAsking,
  apart,
  onShowTerminal,
}: {
  terminalId: string;
  agent: string;
  /** When the agent began waiting, for how long it has. */
  since: number | null;
  steps?: ToolItem[];
  late?: boolean;
  /** What the agent's last reply asks, when it waits at its own input. */
  question?: ClosingQuestion | null;
  /** That question is folded to its line. */
  folded?: boolean;
  onFold?: (folded: boolean) => void;
  /** While `late`: whether there is a question shown. */
  onAsking?: (asking: boolean) => void;
  apart?: AskApart;
  onShowTerminal: () => void;
}) {
  const dialog = useAgentDialog(terminalId, apart?.seen);
  const counts = useAnswerClick(dialog);
  const card = useRef<HTMLElement>(null);
  const [sent, setSent] = useState(false);
  const [changed, setChanged] = useState(false);
  const [noting, setNoting] = useState(false);
  const [opened, setOpened] = useState<{ question: string; key: string } | null>(null);
  const [accepting, setAccepting] = useState(false);
  const answered = useRef<AgentDialog | null>(null);
  const inFlight = useRef(false);
  const formQueue = useRef<Promise<void>>(Promise.resolve());
  const boxed = useAskAnswer((s) => s.targets[terminalId] ?? null);
  useEffect(() => {
    if (!dialog) {
      answered.current = null;
      return;
    }
    if (sameQuestion(answered.current, dialog)) return;
    setSent(false);
    setChanged(false);
  }, [dialog]);
  const fromBox = useAskAnswer((s) => s.sent[terminalId]);
  const seenFromBox = useRef(fromBox);
  useEffect(() => {
    if (seenFromBox.current === fromBox) return;
    seenFromBox.current = fromBox;
    if (!fromBox || !endsQuestion(fromBox.dialog, fromBox.option)) return;
    answered.current = dialog;
    setSent(true);
    forgetOwnAnswers(terminalId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromBox]);
  // The agent keeps a form it can't take up, so it only counts as sent once gone.
  const form = !!dialog?.mcpForm;
  useEffect(() => {
    if (!accepting) return;
    if (!form) {
      setAccepting(false);
      setSent(!dialog);
      return;
    }
    const timer = setTimeout(() => setAccepting(false), REFUSED_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accepting, form]);
  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => setSent(false), dialog ? STUCK_MS : UNREAD_MS);
    return () => clearTimeout(timer);
  }, [sent, dialog]);
  useAskHighlight(card, dialog);
  useUncoverQuestion(terminalId, !dialog && !late && !apart);
  const shown = !!dialog && !sent;
  const step = shown ? stepAsked(steps, dialog) : undefined;
  useNoteAskedStep(apart ? null : terminalId, step?.id);
  useLayoutEffect(() => {
    if (!late) return;
    onAsking?.(shown);
    return () => onAsking?.(false);
  }, [late, shown, onAsking]);

  const failed = (err: unknown) => {
    toast.error(`Couldn't answer: ${String(err)}`);
  };
  // The question stays answered while the keys sent play out on screen, the
  // highlight moving on the way to the answer.
  const close = (question: AgentDialog, focus: boolean, option?: AgentDialogOption) => {
    if (apart && option) return apart.onAnswered(option);
    answered.current = question;
    setSent(true);
    if (focus) focusComposer(terminalId);
  };

  // Words not sent yet go with a box ticked beside them, and not with another answer.
  const putAway = (from: AgentDialog, option: AgentDialogOption) => {
    if (toggles(option)) return;
    setOpened(null);
    dropAskDrafts(terminalId, from);
    if (boxed && stillAnswers(from, boxed.dialog, boxed.option)) clearAskAnswer(terminalId);
  };

  /** Answers `from`, and says whether that ended the question. */
  const pick = async (option: AgentDialogOption, from: AgentDialog): Promise<boolean> => {
    if (option.input) {
      setOpened(!apart && answerInComposer(terminalId, from, option) ? null : { question: from.question, key: option.key });
      return true;
    }
    try {
      const inBox = option.key === SUBMIT_KEY && boxed?.option.checked !== undefined && stillAnswers(from, boxed.dialog, boxed.option);
      if (inBox && !(await sendBoxedAnswer(terminalId))) return false;
      const added = await addDraftedChoice(terminalId, from, option);
      if (added === "long") return false;
      putAway(from, option);
      if (added === "changed" || (await answerAgentDialog(terminalId, from, option)) === "changed") {
        setChanged(true);
        return false;
      }
    } catch (err) {
      failed(err);
      return false;
    }
    if (!endsQuestion(from, option)) return false;
    close(from, !!option.chat || refuses(option) || !!from.tabs, option);
    if (option.chat || cancelsForm(from.tabs, option)) handBackOwnAnswer(terminalId, from);
    else forgetOwnAnswers(terminalId);
    return true;
  };

  const guard = useCancelGuard(dialog);
  const act = async (action: FormAction) => {
    if (!dialog || (action.kind === "cancel" && !guard.confirm())) return;
    try {
      const result = await actOnAgentDialog(terminalId, dialog, action);
      if (result === "changed") return setChanged(true);
    } catch (err) {
      return failed(err);
    }
    if (action.kind !== "cancel") return;
    close(dialog, true);
    handBackOwnAnswer(terminalId, dialog);
  };

  const onKeyDown = useAskKeys(terminalId, dialog, {
    pick,
    act,
    note: () => setNoting(true),
    changed: () => setChanged(true),
  });

  if (late && !shown) return null;
  if (sent) return <p className="text-xs text-[var(--text-muted)]">Sent</p>;
  if (!dialog && question) {
    return (
      <ConversationAskQuestion
        key={question.question}
        terminalId={terminalId}
        agent={agent}
        since={since}
        question={question}
        folded={folded}
        onFold={onFold}
        onShowTerminal={onShowTerminal}
      />
    );
  }
  if (!dialog) {
    return (
      <div className={SCROLLING_CARD}>
        <ConversationAskHeader agent={agent} since={since} actions={apart?.actions} onShowTerminal={onShowTerminal} />
        <ConversationScreenTail terminalId={terminalId} />
      </div>
    );
  }

  const end = (
    <ConversationAskEnd place={dialog.place} since={since} actions={apart?.actions} onShowTerminal={onShowTerminal} />
  );
  const refocus = () => card.current?.focus({ preventScroll: true });

  const write = (option: AgentDialogOption, text: string, approve: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
    writeAgentDialog(terminalId, dialog, option, text, approve)
      .then((result) => {
        if (result === "changed") return setChanged(true);
        setOpened(null);
        keepAskDraft(askDraftKey(terminalId, dialog, option), "");
        if (!endsQuestion(dialog, option)) return refocus();
        close(dialog, !!dialog.tabs, option);
      })
      .catch(failed)
      .finally(() => {
        inFlight.current = false;
      });
  };

  // One at a time, so one action's keys never land among another's.
  const actOnForm = (action: McpFormAction) => {
    const from = dialog;
    formQueue.current = formQueue.current
      .then(() => actOnMcpForm(terminalId, from, action))
      .then(async (result) => {
        if (result === "changed") return setChanged(true);
        if (action.kind === "accept") setAccepting(true);
        else if (action.kind === "decline") close(dialog, false);
        await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      })
      .catch((err) => {
        failed(err);
      });
  };

  if (dialog.mcpForm) {
    return (
      <section
        ref={card}
        tabIndex={-1}
        aria-label={`${agent}'s question`}
        className={SCROLLING_CARD}
      >
        <ConversationAskFolded dialog={dialog} />
        <ConversationAskMcpForm form={dialog.mcpForm} busy={accepting} end={end} onAct={actOnForm} />
        {changed && (
          <p className="text-xs text-[var(--accent-red-text)]">The form changed on screen. Look again.</p>
        )}
      </section>
    );
  }

  const closeNote = () => {
    setNoting(false);
    refocus();
  };

  const amends = dialog.options.filter((option) => option.amends).map((option) => amendBox(option, agent));
  const writing = opened?.question === dialog.question ? opened.key : draftedChoice(terminalId, dialog)?.key;
  const box = [...dialog.options, ...amends].find((option) => option.input && option.key === writing);
  const inBox = !apart && boxed && stillAnswers(dialog, boxed.dialog, boxed.option) ? boxed.option.key : null;
  const { submit } = dialog;
  const { chat } = askAnswers(dialog);
  return (
    <section
      ref={card}
      tabIndex={-1}
      aria-label={`${agent}'s question`}
      onKeyDown={(e) => !(apart && e.key === "Escape") && onKeyDown(e)}
      onPointerDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) card.current?.focus({ preventScroll: true });
      }}
      className={SCROLLING_CARD}
    >
      {dialog.tabs && (
        <div className="flex items-start gap-3">
          <ConversationAskTabs tabs={dialog.tabs} onPick={(to) => act({ kind: "tab", to })} />
          {end}
        </div>
      )}
      <ConversationAskFolded dialog={dialog} />
      <ConversationAskStep agent={agent} step={step} dialog={dialog} end={!dialog.tabs && end} />
      <ConversationAskOptions
        dialog={dialog}
        inBox={inBox}
        notes={amends}
        writing={inBox ?? writing}
        onPick={(e, option) => counts(e, option) && pick(option, dialog)}
        onNote={(option) => pick(option, dialog)}
      />
      {inBox && (
        <p className="text-xs text-[var(--text-muted)]">Write it in the message box below.</p>
      )}
      {box && (
        <ConversationAskInput
          key={`${dialog.question}\0${box.key}`}
          agent={agent}
          option={box}
          draftKey={askDraftKey(terminalId, dialog, box)}
          onSend={(text, approve) => write(box, text, approve)}
          onClose={() => {
            setOpened(null);
            refocus();
          }}
        />
      )}
      {submit && (
        <div className={`flex ${PINNED}`}>
          <ConversationAskOption
            option={submit}
            listed={false}
            onPick={(e) => counts(e, submit) && pick(submit, dialog)}
          />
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
      {(chat || dialog.tabs || dialog.preview) && (
        <div className="-my-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          {chat && <ConversationAskChat option={chat} onPick={(e) => counts(e, chat) && pick(chat, dialog)} />}
          {(dialog.tabs || dialog.preview) && (
            <ConversationAskKeys
              dialog={dialog}
              warning={guard.warning}
              onAct={(action) => {
                // Its key goes once clicked, and the next Esc is the card's.
                if (action.kind === "cancel") refocus();
                void act(action);
              }}
              onNote={() => setNoting(true)}
              onClose={apart?.onClose}
            />
          )}
        </div>
      )}
      {changed && (
        <p className="text-xs text-[var(--accent-red-text)]">The question changed on screen. Look again.</p>
      )}
      {!submit && listsOptions(dialog) && <div aria-hidden="true" className={MORE_BELOW} />}
    </section>
  );
}
