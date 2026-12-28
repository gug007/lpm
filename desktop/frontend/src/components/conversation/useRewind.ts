import { useMemo, useRef, useState } from "react";
import { AgentConversationRewound } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import { driving } from "../../conversation/driving";
import { rewindForResend } from "../../conversation/resend";
import { rewindAgent, rewindCount, rewindPlan, type RewindPlan } from "../../conversation/rewind";
import type { ConversationItem, PromptItem } from "../../conversation/types";
import { toast } from "../../notifications/toast";
import { putFilesBack, withLpmFiles, type FilesBack } from "../../undoTurn/rewindFiles";
import { bringBackAction, UNDO_TOAST_MS } from "../../undoTurn/useUndoTurn";
import { promptImages, sayLost, withImageChips, type PromptImages } from "./promptImages";
import { wholePrompt } from "./useWholePrompt";

/** A rewind waiting on whether the files go back too, or on not going at all. */
export interface RewindAsk {
  plan: RewindPlan;
  /** Going back for an edited copy of the prompt to take its place. */
  resend: boolean;
  answer: (code: boolean | null) => void;
}

export interface Rewinds {
  /** Back to before a prompt, which goes to the composer; only between turns. */
  rewind?: (item: PromptItem) => void;
  /** Back to before a prompt for an edited copy sent next, stopping a turn in
   *  progress; false when it didn't go back. */
  resend?: (item: PromptItem) => Promise<boolean>;
  ask: RewindAsk | null;
}

interface RewindTab {
  terminalId: string;
  projectName: string;
  session: AgentSessionRef;
  items: ConversationItem[];
  /** The agent is at work or waiting on a question. */
  working: boolean;
  /** The transcript's last turn isn't over. */
  turnLive: boolean;
  /** Into the composer, as the text to send again; `images` are the paths of
   *  the pictures its [Image #N] marks stand for. */
  edit: (text: string, images?: Record<string, string>) => void;
}

// Claude Code's own /rewind, driven from the chat. What changes as the
// conversation goes on is read when it's needed, so the actions stay the same
// and no row draws again for them.
export function useRewind(tab: RewindTab): Rewinds {
  const [ask, setAsk] = useState<RewindAsk | null>(null);
  const latest = useRef(tab);
  latest.current = tab;
  const { terminalId } = tab;

  const actions = useMemo(() => {
    const question = (plan: RewindPlan, resend: boolean) =>
      new Promise<boolean | null>((resolve) =>
        setAsk({
          plan,
          resend,
          answer: (code) => {
            setAsk(null);
            resolve(code);
          },
        }),
      );
    // Marked before the files go back or another prompt can go out: the chat leaves
    // out what came after the prompt up to the first prompt written since.
    const rewound = (id: string) => {
      const { projectName, session } = latest.current;
      return AgentConversationRewound(projectName, session.provider, session.sessionId, id).catch(() => {});
    };

    const lpmPlan = async (item: PromptItem) => {
      const plan = rewindPlan(latest.current.items, item.id);
      return plan && withLpmFiles(latest.current.projectName, terminalId, plan);
    };
    const filesBack = async (code: boolean, plan: RewindPlan): Promise<FilesBack> =>
      code ? putFilesBack(latest.current.projectName, terminalId, plan) : {};
    const toComposer = (prompt: string, { images, lost }: PromptImages) => {
      const paths = Object.fromEntries(images.map((image) => [image.token, image.path]));
      if (images.length > 0) latest.current.edit(withImageChips(prompt, images), paths);
      else latest.current.edit(prompt);
      sayLost(lost);
    };
    const undoAction = (undo?: string) => bringBackAction({ projectName: latest.current.projectName, terminalId }, undo);

    const rewind = async (item: PromptItem) => {
      const plan = await lpmPlan(item);
      if (!plan) return;
      const code = await question(plan, false);
      if (code === null) return;
      const id = toast.loading("Rewinding…");
      let prompt: string;
      let pictures: PromptImages;
      try {
        const { projectName, session } = latest.current;
        // Read while the prompt is still in the chat.
        [prompt, pictures] = await Promise.all([
          wholePrompt(projectName, session, item),
          promptImages({ projectName, terminalId, session }, item.id, item.images ?? 0),
        ]);
        await driving(terminalId, () => rewindAgent(terminalId, plan, code && !plan.checkpoint));
      } catch (error) {
        toast.error((error as Error).message, { id });
        return;
      }
      await rewound(item.id);
      const { undo, error } = await filesBack(code, plan);
      toComposer(prompt, pictures);
      if (error) {
        toast.error(error, { id });
        return;
      }
      toast.success("Rewound. The prompt is back in the composer.", {
        id,
        actions: undoAction(undo),
        duration: undo ? UNDO_TOAST_MS : undefined,
      });
    };

    const resend = async (item: PromptItem) => {
      const plan = await lpmPlan(item);
      if (!plan) {
        toast.error("That prompt isn't in the conversation anymore.");
        return false;
      }
      const code = rewindCount(plan) > 0 ? await question(plan, true) : false;
      if (code === null) return false;
      const id = toast.loading("Rewinding…");
      try {
        const working = () => latest.current.working;
        await driving(terminalId, () =>
          rewindForResend(terminalId, item.id, code && !plan.checkpoint, () => latest.current.items, working),
        );
      } catch (error) {
        toast.error((error as Error).message, { id });
        return false;
      }
      await rewound(item.id);
      const { undo, error } = await filesBack(code, plan);
      if (error) toast.error(error, { id });
      else if (undo) toast.success("Files rewound", { id, actions: undoAction(undo), duration: UNDO_TOAST_MS });
      else toast.dismiss(id);
      return true;
    };

    return { rewind, resend };
  }, [terminalId]);

  const claude = tab.session.provider === "claude";
  return {
    rewind: claude && !tab.turnLive ? actions.rewind : undefined,
    resend: claude ? actions.resend : undefined,
    ask,
  };
}
