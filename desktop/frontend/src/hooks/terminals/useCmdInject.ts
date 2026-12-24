import { useRef, useCallback, type RefObject } from "react";
import { EventsOn } from "../../../bridge/runtime";
import { interactivePaneOutputAt, pasteIntoTerminal } from "../../components/InteractivePane";
import { detectAICLI } from "../../slashCommands";
import { sendTerminalInput } from "../../terminal-io";
import { whenAgentReady } from "./whenAgentReady";

// Injection waits for pty output to go quiet for PROMPT_IDLE_MS before
// typing a command, bounded by PROMPT_MAX_WAIT_MS in case the shell never
// produces output. A fixed delay isn't enough — a loaded zsh with
// oh-my-zsh/p10k can take well over a second to draw its prompt, and
// typing before the prompt renders echoes the command to a raw TTY.
const PROMPT_IDLE_MS = 150;
const PROMPT_MAX_WAIT_MS = 3000;

interface UseCmdInjectProps {
  submitPromptRef: RefObject<
    ((id: string, payload: string | string[]) => boolean) | undefined
  >;
}

export function useCmdInject({ submitPromptRef }: UseCmdInjectProps) {
  const pendingInjectCleanups = useRef<Set<() => void>>(new Set());

  // Run `action` once the pty goes quiet (or PROMPT_MAX_WAIT_MS elapses). Each
  // call registers a cleanup in pendingInjectCleanups so the unmount effect can
  // tear down in-flight injections — otherwise the pty-output subscription would
  // outlive the component and fire into a dead session. `settled`: output the
  // pane already drew counts toward the quiet, as a shell sitting at its prompt
  // won't draw again to say so.
  const runWhenIdle = useCallback((id: string, action: () => void, settled = false) => {
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let fired = false;

    const unsubscribe = EventsOn(`pty-output-${id}`, () => {
      if (fired) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(fire, PROMPT_IDLE_MS);
    });

    const cleanup = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      unsubscribe();
      pendingInjectCleanups.current.delete(cleanup);
    };

    function fire() {
      if (fired) return;
      fired = true;
      cleanup();
      action();
    }

    const drewAt = settled ? interactivePaneOutputAt(id) : 0;
    if (drewAt > 0) {
      idleTimer = setTimeout(fire, Math.max(0, PROMPT_IDLE_MS - (performance.now() - drewAt)));
    }
    fallbackTimer = setTimeout(fire, PROMPT_MAX_WAIT_MS);
    pendingInjectCleanups.current.add(cleanup);
  }, []);

  // Type `text` + newline once the shell prompt settles, then run `onSent`.
  const scheduleInputInject = useCallback(
    (id: string, text: string, onSent?: () => void) => {
      runWhenIdle(
        id,
        () => {
          sendTerminalInput(id, text + "\n").catch(() => {});
          onSent?.();
        },
        true,
      );
    },
    [runWhenIdle],
  );

  // Submit an optional follow-up prompt — e.g. a task for an AI agent — once the
  // launched program has drawn its own input UI. Waits for the pty to go quiet
  // so we never type before the receiver is ready, then delivers through the
  // terminal handle's submitInput: a bracketed paste whose submitting CR is
  // gated on the program's paste/image redraw settling. A naive "text + newline"
  // write submits an LF (not the CR agents read as Enter) in one shot, so an
  // agent like Claude Code swallows it mid-redraw and the prompt sits unsent. A
  // blank prompt is a no-op; the handle path falls back to a raw CR write only
  // if no live handle is registered. `launched` is the command just typed into the
  // tab: when it starts an agent, the prompt waits for that agent's own input.
  const scheduleSeedInject = useCallback(
    (id: string, prompt?: string | string[], launched?: string) => {
      let payload: string | string[] | undefined;
      if (typeof prompt === "string") payload = prompt.trim() || undefined;
      else if (Array.isArray(prompt)) {
        const parts = prompt.filter((p) => p.trim().length > 0);
        payload = parts.length ? parts : undefined;
      }
      if (payload === undefined) return;
      const submit = () => {
        const submitted = submitPromptRef.current?.(id, payload) ?? false;
        if (!submitted) {
          const flat = Array.isArray(payload) ? payload.join("") : payload;
          sendTerminalInput(id, `${flat}\r`).catch(() => {});
        }
      };
      const cli = detectAICLI(launched);
      if (!cli) {
        runWhenIdle(id, submit);
        return;
      }
      const cancel = whenAgentReady(id, cli, () => {
        pendingInjectCleanups.current.delete(cancel);
        submit();
      });
      pendingInjectCleanups.current.add(cancel);
    },
    [runWhenIdle],
  );

  // Type the launch command once the shell prompt settles, then seed the
  // optional follow-up prompt once the launched program is ready.
  const scheduleCmdInject = useCallback(
    (id: string, cmd: string, prompt?: string | string[]) => {
      scheduleInputInject(id, cmd, () => scheduleSeedInject(id, prompt, cmd));
    },
    [scheduleInputInject, scheduleSeedInject],
  );

  // Leave `text` at the shell's prompt for the user to run, pasted as a paste is
  // so a command of several lines waits there whole. A tab not drawn yet has no
  // paste, so its shell gets the bracketed-paste markers itself.
  const scheduleTypedInject = useCallback(
    (id: string, text: string) => {
      runWhenIdle(
        id,
        () => {
          if (pasteIntoTerminal(id, text)) return;
          const typed = text.includes("\n") ? `\x1b[200~${text}\x1b[201~` : text;
          sendTerminalInput(id, typed).catch(() => {});
        },
        true,
      );
    },
    [runWhenIdle],
  );

  // Teardown helper for the orchestrator's unmount effect: tear down any
  // in-flight command injections.
  const cancelPendingInjects = useCallback(() => {
    const cleanups = pendingInjectCleanups.current;
    cleanups.forEach((fn) => fn());
    cleanups.clear();
  }, []);

  return { scheduleCmdInject, scheduleSeedInject, scheduleTypedInject, cancelPendingInjects };
}
