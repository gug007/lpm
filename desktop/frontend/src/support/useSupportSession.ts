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
import {
  supportCloneId,
  useSupportChat,
  type SupportAttachment,
  type SupportChat,
  type SupportReport,
} from "./supportChatStore";
import { supportLaunchCommand } from "./supportLaunch";
import { supportPrompt } from "./supportPrompt";
import type { AgentPick } from "./useSupportAgent";

const current = (id: string) => useSupportChat.getState().chat?.id === id;

// Past this the chat goes on without knowing: a slow GitHub mustn't hold it up.
const SEARCH_WAIT_MS = 8000;

export interface SupportStart {
  report: string;
  pick: AgentPick;
  images?: ComposerImage[];
  attachments?: SupportAttachment[];
}

// The first open issue or pull request on lpm's GitHub that has the report's
// telling words, or nothing when there's none or GitHub can't be asked.
async function findReport(report: string): Promise<SupportReport | null> {
  const projects = useAppStore.getState().projects.flatMap((p) => [p.name, p.label ?? ""]);
  const terms = reportTerms(report, projects);
  if (terms.length < 2) return null;
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), SEARCH_WAIT_MS));
  const found: SupportReport[] | null = await Promise.race([SearchSupportReports(terms).catch(() => null), timeout]);
  return found?.find((report) => report.open) ?? null;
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
      const [version, platform, match]: [string, string, SupportReport | null] = await Promise.all([
        GetVersion().catch(() => "dev"),
        GetPlatform().catch(() => ""),
        retry ? null : findReport(report),
      ]);
      if (!current(id)) return;
      if (match) {
        update(id, { phase: "matched", version, platform, match, searchSeconds: Math.round((Date.now() - began) / 1000) });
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
    void prepare({ ...chat, phase: "preparing" });
  }, [prepare]);

  // Ends the chat: its download stops, its agent's terminal closes, and its
  // folder stays until it ages out, so a fix not sent yet isn't lost at once.
  const end = useCallback(() => {
    const chat = useSupportChat.getState().chat;
    if (!chat) return;
    if (chat.phase === "preparing") void CancelClone(supportCloneId(chat.id)).catch(() => {});
    if (chat.terminalId) void StopTerminal(chat.terminalId).catch(() => {});
    useSupportChat.getState().clear();
  }, []);

  return { start, keepGoing, end };
}
