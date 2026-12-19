import { useCallback, useEffect, useRef } from "react";
import {
  CancelClone,
  GetPlatform,
  GetVersion,
  PrepareSupportSandbox,
  SearchSupportReports,
  StartTerminalWithCwdEnv,
  StopTerminal,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import type { ComposerImage } from "../composerValue";
import { useCmdInject } from "../hooks/terminals/useCmdInject";
import { isAgentSessionEvent } from "../hooks/terminals/useAgentSessionEvents";
import { foldAgentPrompt } from "../hooks/terminals/util";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { useAppStore } from "../store/app";
import { messageOf } from "../undoTurn/undoTurn";
import { reportTerms } from "./reportTerms";
import { projectNames } from "./supportAttachments";
import {
  supportCloneId,
  useSupportChat,
  type SupportAttachment,
  type SupportChat,
  type SupportMatches,
} from "./supportChatStore";
import { supportLaunchCommand } from "./supportLaunch";
import { supportPrompt } from "./supportPrompt";
import type { AgentPick } from "./useSupportAgent";

const current = (id: string) => useSupportChat.getState().chat?.id === id;

export interface SupportStart {
  report: string;
  pick: AgentPick;
  images?: ComposerImage[];
  attachments?: SupportAttachment[];
}

// The open issue or pull request on lpm's GitHub that best has the report's
// telling words, and the best one fixed in a newer lpm, or nothing when GitHub
// can't be asked in time.
async function findReports(report: string): Promise<SupportMatches | null> {
  const terms = reportTerms(report, projectNames(useAppStore.getState().projects));
  if (terms.length < 2) return null;
  return SearchSupportReports(terms).catch(() => null);
}

// Starts and ends the support chat. Starting gets lpm's source at this app's
// version into the chat's own folder, then runs the picked agent there with the
// report, in a terminal that ends with lpm.
export function useSupportSession() {
  // The report rides in the launch command, so nothing is left to type after it.
  const noPrompt = useRef(undefined);
  const { scheduleCmdInject, cancelPendingInjects } = useCmdInject({ submitPromptRef: noPrompt });
  // Claude's session is named up front; the others name theirs once they start.
  const awaited = useSupportChat((s) => (s.chat?.terminalId && !s.chat.session ? s.chat.terminalId : null));

  useEffect(() => cancelPendingInjects, [cancelPendingInjects]);

  useEffect(() => {
    if (!awaited) return;
    return EventsOn("agent-session", (payload: unknown) => {
      if (!isAgentSessionEvent(payload) || payload.paneId !== awaited) return;
      const chat = useSupportChat.getState().chat;
      if (chat?.terminalId !== awaited) return;
      useSupportChat.getState().update(chat.id, {
        session: { provider: payload.provider, sessionId: payload.sessionId },
      });
    });
  }, [awaited]);

  // Gets the chat's copy of lpm's source and starts the agent in it.
  const prepare = useCallback(
    async (chat: SupportChat) => {
      const { id, report, images, attachments, cli, model } = chat;
      const { update } = useSupportChat.getState();
      try {
        const sandbox = await PrepareSupportSandbox(id, chat.version ?? "dev", supportCloneId(id));
        if (!sandbox) throw new Error("The support chat runs in the lpm app on your computer.");
        if (!current(id)) return;
        update(id, { phase: "starting", cwd: sandbox.path });
        // Ends with lpm: kept, it would come back unclaimed and open as a Terminals tab.
        const terminalId: string = await StartTerminalWithCwdEnv(GLOBAL_TERMINALS_KEY, sandbox.path, {}, null, null, null, false);
        if (!current(id)) {
          void StopTerminal(terminalId).catch(() => {});
          return;
        }
        const sessionId = cli === "claude" ? crypto.randomUUID() : null;
        const prompt = supportPrompt({
          report,
          version: chat.version ?? "dev",
          platform: chat.platform ?? "",
          sourceRef: sandbox.sourceRef,
          branch: sandbox.branch,
          images,
          attachments,
        });
        const { cmd } = foldAgentPrompt(supportLaunchCommand(cli, model, sessionId), prompt);
        update(id, {
          phase: "chatting",
          terminalId,
          session: sessionId ? { provider: "claude", sessionId } : undefined,
        });
        scheduleCmdInject(terminalId, cmd);
      } catch (err) {
        if (current(id)) update(id, { phase: "failed", error: messageOf(err) });
      }
    },
    [scheduleCmdInject],
  );

  // Looks for the same report on GitHub first, and offers it before copying
  // anything. A retry passes the failed chat's `id`, which picks up its
  // checkout where it stopped, and skips the search the user already passed.
  const start = useCallback(
    async ({ report, pick, images = [], attachments = [] }: SupportStart, retry?: string) => {
      const id = retry ?? crypto.randomUUID();
      const { begin, update } = useSupportChat.getState();
      begin({ id, report, images, attachments, cli: pick.cli, model: pick.model, phase: retry ? "preparing" : "searching" });
      const began = Date.now();
      const [version, platform, found]: [string, string, SupportMatches | null] = await Promise.all([
        GetVersion().catch(() => "dev"),
        GetPlatform().catch(() => ""),
        retry ? null : findReports(report),
      ]);
      if (!current(id)) return;
      if (found?.open || found?.fixed) {
        const searchSeconds = Math.round((Date.now() - began) / 1000);
        update(id, { phase: "matched", version, platform, match: found.open ?? undefined, fixed: found.fixed ?? undefined, searchSeconds });
        return;
      }
      update(id, { phase: "preparing", version, platform });
      const chat = useSupportChat.getState().chat;
      if (chat) await prepare(chat);
    },
    [prepare],
  );

  // Goes past the report GitHub already has: the user's is a different one.
  const keepGoing = useCallback(() => {
    const chat = useSupportChat.getState().chat;
    if (chat?.phase !== "matched") return;
    useSupportChat.getState().update(chat.id, { phase: "preparing" });
    void prepare(chat);
  }, [prepare]);

  // Ends the chat: its download stops, its agent's terminal closes, and its
  // folder stays until it ages out, so a fix not sent yet isn't lost at once.
  // Resolves once the chat's agent has stopped.
  const end = useCallback(async () => {
    const chat = useSupportChat.getState().chat;
    if (!chat) return;
    if (chat.phase === "preparing") void CancelClone(supportCloneId(chat.id)).catch(() => {});
    const stopped = chat.terminalId ? StopTerminal(chat.terminalId).catch(() => {}) : null;
    useSupportChat.getState().clear();
    await stopped;
  }, []);

  return { start, keepGoing, end };
}
