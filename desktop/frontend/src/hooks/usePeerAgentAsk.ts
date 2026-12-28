import { useCallback, useEffect, useRef, useState } from "react";
import { AgentAskPick, AgentAskRead, AgentAskTab } from "../../bridge/commands";
import { SUBMIT_KEY, toggles, type AgentDialogOption } from "../agentDialog";
import { askDraft, askDraftKey, draftedChoice, dropAskDrafts } from "../askDrafts";
import { toast } from "../notifications/toast";
import { shownAsk, type PeerAsk } from "../peerAgentAsk";
import { errorText } from "./useJobCommands";
import { useSentAnswer } from "./useSentAnswer";

// A wait can be reported before the agent has drawn its question.
const DRAWN_LATE_MS = 800;
const DRAWN_LATE_TRIES = 2;
// After an answer, the screen is read again when it should have moved on.
const REREAD_MS = [400, 1500];

const sameId = (shown: string | null, sent: string) => shown === sent;

/** The question an agent on a paired computer waits on, read there whenever its
 *  wait changes (`since`), and answered there. No polling: a wait that ends
 *  takes the row's question away with it. Reads nothing without a `terminalId`. */
export function usePeerAgentAsk(
  projectName: string,
  terminalId: string | null,
  since: number | null,
  onOpen: () => void,
) {
  const [ask, setAsk] = useState<PeerAsk | null>(null);
  const [writing, setWriting] = useState(false);
  const live = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const read = useCallback(
    async () => {
      const next = terminalId === null ? null : await AgentAskRead(projectName, terminalId).catch(() => null);
      if (live.current) setAsk(next);
      return next;
    },
    [projectName, terminalId],
  );

  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));

  useEffect(() => {
    live.current = true;
    let tries = 0;
    const load = () =>
      void read().then((next) => {
        if (next?.key && !next.dialog && tries++ < DRAWN_LATE_TRIES) later(DRAWN_LATE_MS, load);
      });
    load();
    return () => {
      live.current = false;
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [read, since]);

  const dialog = shownAsk(ask);

  const { markSent, waiting, stuck } = useSentAnswer(dialog?.id ?? null, sameId);

  const deliver = async (
    send: (at: [project: string, terminal: string, key: string, ts: number, dialog: string]) => Promise<string | null>,
    from = ask,
    answers = true,
  ): Promise<boolean> => {
    const asked = shownAsk(from);
    if (terminalId === null || !asked || !from?.key) return false;
    try {
      const movedOn = await send([projectName, terminalId, from.key, from.ts ?? 0, asked.id]);
      if (movedOn) {
        toast(movedOn);
        void read();
        return false;
      }
    } catch (err) {
      toast.error(`Couldn't answer: ${errorText(err)}`);
      return false;
    }
    if (answers) markSent(asked.id);
    for (const ms of REREAD_MS) later(ms, () => void read());
    return true;
  };

  const pick = (option: AgentDialogOption, text?: string, from = ask) =>
    deliver((at) => AgentAskPick(...at, option.key, text), from);

  // An own choice written but not added yet goes along with Submit.
  const addDrafted = async () => {
    const own = terminalId && dialog ? draftedChoice(terminalId, dialog) : undefined;
    const text = own && dialog && terminalId && askDraft(askDraftKey(terminalId, dialog, own))?.trim();
    if (!text || own.checked === undefined || !ask?.takesText) return ask;
    if (!(await pick(own, text))) return null;
    await new Promise((resolve) => setTimeout(resolve, REREAD_MS[0]));
    return read();
  };

  const answer = async (option: AgentDialogOption) => {
    const from = option.key === SUBMIT_KEY ? await addDrafted() : ask;
    if (!from || !(await pick(option, undefined, from))) return;
    if (terminalId && dialog && !toggles(option)) dropAskDrafts(terminalId, dialog);
    if (option.typed) onOpen();
  };

  const write = async (option: AgentDialogOption, text: string) => {
    setWriting(true);
    await pick(option, text);
    if (live.current) setWriting(false);
  };

  const goTo = (to: number) => deliver((at) => AgentAskTab(...at, to), ask, false);

  return {
    dialog,
    answer,
    write: ask?.takesText ? write : undefined,
    goTo: ask?.takesTabs ? goTo : undefined,
    waiting: waiting || writing,
    stuck,
  };
}
