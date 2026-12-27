import type { AgentKind, AgentStep, ReplyIntent, SeedSession } from "../seed/types";
import { filmDemoRequest } from "../commands/agentVideos";
import { forgetSession, recordPrompt, recordStep } from "./transcript";
import { answerAsk, putAsk, type AgentAsk, type Asking } from "./ask";
import { CLEAR, clip } from "../ansi";
import type { AgentHost, AgentLaunch, AgentSession } from "./api";
import { launchModel } from "./brand";
import { createEditor } from "./editor";
import { createKeyReader, type Key } from "./keys";
import type { Look, LookContext, TurnLines } from "./look";
import { claudeLook } from "./look-claude";
import { codexLook } from "./look-codex";
import { geminiLook } from "./look-gemini";
import { opencodeLook } from "./look-opencode";
import type { ParsedLaunch } from "./parse";
import { createScreen } from "./screen";
import {
  AFFIRMATIVE,
  GENERIC_REPLY_CONTEXT,
  buildReply,
  closingStart,
  keepAliveSteps,
  settleStep,
  stepDelay,
} from "./script";
import { imagePaste, pasteLabel, slashCommand } from "./prompts";
import { createRewind } from "./rewind";
import { holdForSignIn, isSignInStep, type SignInStep } from "./signin";
import { createStatus } from "./status";
import { palette } from "./theme";
import { demoTurn } from "./turnTokens";

// What a launch command says beyond AgentLaunch, as parseLaunch reads it:
// the model it pins, shown in the banner and status line, and the session ids.
export type AgentLaunchOptions = AgentLaunch & Pick<ParsedLaunch, "model" | "effort" | "sessionId" | "resumeId">;

// An idle session draws nothing until it is typed into, so a host that resizes
// the terminal calls `resize` to have the prompt redrawn at the new width.
export type RunningAgent = AgentSession & { resize: () => void };

const LOOKS: Record<AgentKind, Look> = {
  claude: claudeLook,
  codex: codexLook,
  gemini: geminiLook,
  opencode: opencodeLook,
};

const FINISH_MS = 220;
// How long a still-working seeded session trickles in more work, then lands.
const KEEP_ALIVE_MS = 5200;
const SETTLE_AFTER_MS = 32_000;
const FRAME_MS = 120;
const EXIT_ARM_MS = 2000;
const CLEAR_ARM_MS = 800;
// What a reopened turn that stopped on a question spent before it asked.
const SEEDED_TURN_MS = 52_000;
// A turn reopened mid-task takes its time over what is left, so it is still at
// work when the page has loaded.
const UNDER_WAY_PACE = 5;

interface Turn {
  id: number;
  steps: AgentStep[];
  revealed: number;
  startedAt: number;
  keepBusy: boolean;
  // How many times slower than usual its steps come out.
  pace?: number;
  intent?: ReplyIntent;
  // Steps from here on are the closing message Codex rules off.
  closingFrom: number;
  lines: TurnLines;
  frame: number;
  // A question the turn puts once its steps are out, and then the one on screen.
  ask?: AgentAsk;
  asking?: Asking;
  // Withdraws the `lpm signin` the turn is holding on.
  release?: () => void;
}

// Rough enough to read like the live counter Claude Code shows mid-turn: all it
// has to do is grow with the work already on screen.
function tokensFor(turn: Turn): number {
  return turn.steps.slice(0, turn.revealed).reduce((total, step) => {
    if (step.kind === "tool") return total + 340;
    if (step.kind === "text") return total + Math.ceil(step.text.length / 3);
    return total + 120;
  }, 280);
}

function newSessionId(): string {
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `019a${hex(4)}-${hex(4)}-7${hex(3)}-${hex(4)}-${hex(12)}`;
}

export function startAgent(host: AgentHost, launch: AgentLaunchOptions): RunningAgent {
  const look = LOOKS[launch.kind];
  const colors = palette();
  const screen = createScreen(host.write, () => host.cols() || 80);
  const editor = createEditor();
  const readKeys = createKeyReader();
  const knows = launch.reply ?? GENERIC_REPLY_CONTEXT;
  const sessionId = launch.resumeId ?? launch.sessionId ?? newSessionId();
  let { model, effort } = launchModel(launch.kind, launch.model, launch.effort);
  let ultracode = false;

  let turn: Turn | null = null;
  let turns = 0;
  let fresh = true;
  let work = 0;
  let images = 0;
  const pastes = new Map<string, string>();
  let queue: string[] = [];
  let pendingIntent: ReplyIntent | undefined;
  let pendingSteps: AgentStep[] | undefined;
  // When the turn now waiting on you, with none running, started.
  let waitingFrom: number | null = null;
  let keepAlive = 0;
  let exiting: "c" | "d" | null = null;
  let commit: string[] = [];
  let stepTimer: ReturnType<typeof setTimeout> | undefined;
  let frameTimer: ReturnType<typeof setInterval> | undefined;
  let exitTimer: ReturnType<typeof setTimeout> | undefined;
  let clearTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const ctx = (): LookContext => ({
    cols: Math.max(24, host.cols() || 80),
    cwd: launch.cwd,
    project: launch.project,
    model,
    effort,
    ultracode,
    sessionId,
    palette: colors,
  });

  const rewind = createRewind(sessionId, look, ctx, (lines, prompt) => {
    host.write(CLEAR);
    screen.reset();
    commit = lines;
    editor.set(prompt);
  });

  const status = createStatus();

  function frame(): string[] {
    const c = ctx();
    const lines: string[] = [];
    if (turn) {
      const working = { seed: turn.id, elapsedMs: Date.now() - turn.startedAt, frame: turn.frame, tokens: tokensFor(turn) };
      lines.push(...turn.lines.live());
      if (!turn.asking) lines.push(...look.working(working, c).map((line) => clip(line, c.cols - 1)));
    }
    for (const text of queue) lines.push(...look.queued(text, c));
    const asked = turn?.asking && look.ask?.dialog(turn.asking, c);
    lines.push("", ...(asked || rewind.lines(c) || status.lines(c) || look.composer({ text: editor.text, cursor: editor.cursor, fresh, exiting, work }, c)));
    return lines;
  }

  function paint() {
    if (closed) return;
    const lines = commit;
    commit = [];
    screen.paint(lines, frame());
  }

  function stopPending() {
    clearTimeout(stepTimer);
    clearInterval(frameTimer);
    turn?.release?.();
  }

  function run(text: string, shown = text) {
    const said = text.trim().toLowerCase();
    let steps: AgentStep[];
    let keepBusy = false;
    let intent: ReplyIntent | undefined;
    let ask: AgentAsk | undefined;
    if (launch.task && said === launch.task.prompt.trim().toLowerCase()) {
      steps = launch.task.steps;
      keepBusy = !!launch.task.keepBusy;
    } else if (pendingSteps && AFFIRMATIVE.test(said)) {
      steps = pendingSteps;
    } else {
      const reply = buildReply(text, launch.kind, knows, pendingIntent);
      steps = reply.steps;
      intent = reply.intent;
      if (reply.ask && look.ask) ask = reply.ask;
      else if (reply.ask) steps = [...steps, { kind: "text", text: reply.ask.said }];
    }
    pendingSteps = undefined;
    pendingIntent = undefined;
    waitingFrom = null;
    fresh = false;
    const startedAt = Date.now();
    recordPrompt(sessionId, text, startedAt, demoTurn(launch.kind, model, effort));
    filmDemoRequest(launch.project, sessionId, text);
    turn = {
      id: ++turns,
      steps: [...steps],
      revealed: 0,
      startedAt,
      keepBusy,
      intent,
      closingFrom: keepBusy ? Infinity : closingStart(steps),
      lines: look.turn(ctx),
      frame: 0,
      ask,
    };
    commit.push(...look.query(shown, ctx()));
    animate(turn);
  }

  function animate(t: Turn) {
    host.status({ value: "Running", turnStart: t.startedAt });
    frameTimer = setInterval(() => {
      t.frame++;
      paint();
    }, FRAME_MS);
    advance();
  }

  // The turn holds still on its question, waiting on you, until it's answered.
  function holdOnAsk(t: Turn, ask: AgentAsk) {
    clearInterval(frameTimer);
    t.ask = undefined;
    t.asking = putAsk(sessionId, ask);
    host.status({ value: "Waiting", turnStart: t.startedAt });
    paint();
  }

  // An answer carries the turn on with its steps; none ends it.
  function answer(t: Turn, asking: Asking, key: Key) {
    const answered = answerAsk(sessionId, asking, key);
    if (!answered) return;
    const { picked, label } = answered;
    t.asking = undefined;
    commit.push(...look.ask!.answered(asking.ask.question, label, ctx()));
    t.intent = picked?.intent;
    if (!picked) return finish();
    t.steps.push(...picked.steps);
    t.closingFrom = closingStart(t.steps);
    animate(t);
  }

  function revealNext(t: Turn) {
    const i = t.revealed++;
    const step = t.steps[i];
    if (step.kind === "tool") work++;
    recordStep(sessionId, step);
    commit.push(...t.lines.reveal(step, { closing: i >= t.closingFrom, ms: Date.now() - t.startedAt }));
  }

  // One pending timer at a time: the next step, the landing, or — for a seeded
  // task that keeps busy — more work trickling in before it settles.
  function advance() {
    const t = turn;
    if (!t) return;
    clearTimeout(stepTimer);
    if (t.revealed < t.steps.length) {
      const next = t.steps[t.revealed];
      if (isSignInStep(next)) return holdOnSignIn(t, next);
      stepTimer = setTimeout(() => {
        revealNext(t);
        paint();
        advance();
      }, stepDelay(next) * (t.pace ?? 1));
      return;
    }
    if (t.ask) return holdOnAsk(t, t.ask);
    if (!t.keepBusy || queue.length) {
      stepTimer = setTimeout(() => finish(), FINISH_MS);
      return;
    }
    const alive = keepAliveSteps(knows);
    if (keepAlive >= alive.length) {
      stepTimer = setTimeout(() => finish(settleStep(knows)), SETTLE_AFTER_MS);
      return;
    }
    stepTimer = setTimeout(() => {
      t.steps.push(alive[keepAlive++]);
      advance();
    }, KEEP_ALIVE_MS);
  }

  function holdOnSignIn(t: Turn, step: SignInStep) {
    t.release = holdForSignIn(step, launch.project, launch.kind, knows, (steps) => {
      t.release = undefined;
      t.steps.splice(t.revealed, 1, ...steps);
      t.closingFrom = closingStart(t.steps);
      advance();
    });
  }

  function land(t: Turn, interrupted: boolean): number {
    stopPending();
    const landedAt = Date.now();
    commit.push(...t.lines.end({ ms: landedAt - t.startedAt, interrupted, seed: t.id }));
    turn = null;
    return landedAt;
  }

  // A turn that ends on a question is waiting on you, not done with you.
  function finish(closing?: AgentStep) {
    const t = turn;
    if (!t) return;
    if (closing) {
      t.closingFrom = t.steps.length;
      t.steps.push(closing);
    }
    while (t.revealed < t.steps.length) revealNext(t);
    const landedAt = land(t, false);
    pendingIntent = t.intent;
    waitingFrom = t.intent ? t.startedAt : null;
    host.status({ value: t.intent ? "Waiting" : "Done", turnStart: t.startedAt, endedAt: landedAt });
    if (queue.length) {
      const next = queue.join("\n");
      queue = [];
      run(next);
    }
    paint();
  }

  // The turn in flight stops where it stands; anything queued behind it goes
  // back into the prompt, as the real CLIs hand it back.
  function interrupt() {
    const t = turn;
    if (!t) return;
    land(t, true);
    host.stopped?.();
    host.status(null);
    if (queue.length) {
      editor.set([...queue, editor.text].filter(Boolean).join("\n"));
      queue = [];
    }
  }

  // A reopened conversation: its turn drawn as it was left, finished, stopped
  // on a question that a yes now answers, or still at work.
  function reopen(seed: SeedSession) {
    const now = Date.now();
    const id = ++turns;
    const lines = look.turn(ctx);
    const working = seed.state === "running";
    const ms = seed.state === "waiting" ? Math.min(seed.ageMs, SEEDED_TURN_MS) : seed.ageMs;
    const steps = working ? seed.task.steps.slice(0, seed.shown) : seed.task.steps;
    const closingFrom = working ? Infinity : closingStart(steps);
    fresh = false;
    commit.push(...look.query(seed.task.prompt, ctx()));
    const askedAt = now - seed.ageMs;
    recordPrompt(sessionId, seed.task.prompt, askedAt, demoTurn(launch.kind, model, effort));
    steps.forEach((step, i) => {
      if (step.kind === "tool") work++;
      recordStep(sessionId, step, askedAt + Math.round((ms * (i + 1)) / steps.length));
      commit.push(...lines.reveal(step, { closing: i >= closingFrom, ms }));
    });
    if (working) {
      turn = {
        id,
        steps: [...seed.task.steps],
        revealed: steps.length,
        startedAt: askedAt,
        keepBusy: !!seed.task.keepBusy,
        pace: UNDER_WAY_PACE,
        closingFrom,
        lines,
        frame: 0,
      };
      return animate(turn);
    }
    commit.push(...lines.end({ ms, interrupted: false, seed: id }));
    if (seed.state === "done") {
      host.status({ value: "Done", turnStart: now - seed.ageMs, endedAt: now });
      return;
    }
    pendingIntent = seed.answer?.intent;
    pendingSteps = seed.answer?.steps;
    waitingFrom = now - seed.ageMs;
    host.status({ value: "Waiting", turnStart: now - seed.ageMs });
  }

  function clearSession() {
    forgetSession(sessionId);
    host.write(CLEAR);
    screen.reset();
    commit = [...look.banner(ctx())];
    fresh = true;
    work = 0;
    pendingIntent = undefined;
    pendingSteps = undefined;
    waitingFrom = null;
    host.status(null);
  }

  function quit(command?: string) {
    if (turn) interrupt();
    if (command) commit.push(...look.query(command, ctx()));
    commit.push(...look.farewell(ctx(), work));
    clearTimeout(exitTimer);
    screen.paint(commit, null);
    closed = true;
    host.write("\x1b[?25h\x1b[?2004l");
    host.status(null);
    host.exit();
  }

  // Enter while a turn runs queues the prompt for when it lands; a seeded task
  // that is only keeping busy lands right away to take it.
  function submit() {
    const text = editor.take();
    const command = text.trim();
    if (!command) return;
    const sent = [...pastes].reduce((full, [label, body]) => full.split(label).join(body), text);
    pastes.clear();
    const slash = slashCommand(launch.kind, command, effort);
    if (slash?.kind === "exit") return quit(command);
    if (turn) {
      queue.push(sent);
      if (turn.revealed >= turn.steps.length) advance();
      return;
    }
    if (slash?.kind === "clear") return clearSession();
    if (slash?.kind === "rewind") return rewind.show();
    if (slash?.kind === "status") return status.show();
    if (!slash) return run(sent, text);
    commit.push(...look.query(command, ctx()), ...look.notice(slash.text, ctx()));
    if (slash.model) model = slash.model;
    if (slash.effort !== undefined) effort = slash.effort ?? undefined;
    if (slash.ultracode !== undefined) ultracode = slash.ultracode;
  }

  // A first Ctrl+C clears the prompt or arms the exit; a second one, while the
  // hint shows, quits. Ctrl+C mid-turn interrupts it.
  function control(key: "c" | "d") {
    if (key === "c" && turn) return interrupt();
    if (key === "c" && editor.text) return editor.set("");
    if (key === "d" && editor.text) return editor.del();
    if (exiting === key) return quit();
    exiting = key;
    clearTimeout(exitTimer);
    exitTimer = setTimeout(() => {
      exiting = null;
      paint();
    }, EXIT_ARM_MS);
  }

  // Esc mid-turn stops it, and lets go of a question the turn waits on as a
  // real Claude's dialog goes. At Claude's prompt a second Esc soon after the
  // first empties what's typed, as Claude Code's does: lpm sends two to take
  // back a prompt Claude put there on a stop.
  function escape() {
    if (turn) return interrupt();
    if (waitingFrom !== null) {
      host.status({ value: "Done", turnStart: waitingFrom, endedAt: Date.now() });
      waitingFrom = null;
      pendingIntent = undefined;
      pendingSteps = undefined;
      return;
    }
    if (launch.kind !== "claude" || !editor.text) return;
    if (clearTimer) {
      clearTimeout(clearTimer);
      clearTimer = undefined;
      return editor.set("");
    }
    clearTimer = setTimeout(() => (clearTimer = undefined), CLEAR_ARM_MS);
  }

  // ↑ takes back what waits for the turn, as Claude Code's does: lpm presses it
  // for a message its chat takes back.
  function unqueue() {
    editor.set([...queue, editor.text].filter(Boolean).join("\n"));
    queue = [];
  }

  function handle(key: Key) {
    if (turn?.asking) return answer(turn, turn.asking, key);
    if (rewind.key(key) || status.key(key)) return;
    if (key.name === "up" && launch.kind === "claude" && queue.length) return unqueue();
    switch (key.name) {
      case "text":
        return editor.insert(key.text);
      case "paste": {
        const image = imagePaste(key.text, images + 1);
        if (image) images++;
        const label = image ? null : pasteLabel(launch.kind, key.text, pastes.size + 1);
        if (label) pastes.set(label, key.text);
        return editor.insert(image ?? label ?? key.text);
      }
      case "enter":
        return submit();
      case "newline":
        return editor.insert("\n");
      case "interrupt":
        return control("c");
      case "eof":
        return control("d");
      case "escape":
        return escape();
      case "delete":
        return editor.del();
      default:
        return editor[key.name]();
    }
  }

  host.write("\x1b[?25l\x1b[?2004h");
  commit.push(...look.banner(ctx()));
  if (launch.resume) reopen(launch.resume);
  if (launch.prompt?.trim()) run(launch.prompt);
  else if (!launch.resume) host.status(null);
  paint();

  return {
    input(data) {
      if (closed) return;
      for (const key of readKeys(data)) {
        if (closed) return;
        if (exiting && key.name !== "interrupt" && key.name !== "eof") {
          exiting = null;
          clearTimeout(exitTimer);
        }
        handle(key);
      }
      paint();
    },
    resize: paint,
    dispose() {
      closed = true;
      stopPending();
      clearTimeout(exitTimer);
      clearTimeout(clearTimer);
    },
  };
}
