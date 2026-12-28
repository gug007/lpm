import { useCallback, useEffect, useRef, useState } from "react";
import { AgentAskPick, AgentAskRead, AgentAskTab } from "../../bridge/commands";
import type { AgentDialogOption } from "../agentDialog";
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
    answers = true,
  ): Promise<boolean> => {
    if (terminalId === null || !dialog || !ask?.key) return false;
    try {
      const movedOn = await send([projectName, terminalId, ask.key, ask.ts ?? 0, dialog.id]);
      if (movedOn) {
        toast(movedOn);
        void read();
        return false;
      }
    } catch (err) {
      toast.error(`Couldn't answer: ${errorText(err)}`);
      return false;
    }
    if (answers) markSent(dialog.id);
    for (const ms of REREAD_MS) later(ms, () => void read());
    return true;
  };

  const pick = (option: AgentDialogOption, text?: string) =>
    deliver((at) => AgentAskPick(...at, option.key, text));

  const answer = async (option: AgentDialogOption) => {
    if ((await pick(option)) && option.typed) onOpen();
  };

  const write = async (option: AgentDialogOption, text: string) => {
    setWriting(true);
    await pick(option, text);
    if (live.current) setWriting(false);
  };

  const goTo = (to: number) => deliver((at) => AgentAskTab(...at, to), false);

  return {
    dialog,
    answer,
    write: ask?.takesText ? write : undefined,
    goTo: ask?.takesTabs ? goTo : undefined,
    waiting: waiting || writing,
    stuck,
  };
}
