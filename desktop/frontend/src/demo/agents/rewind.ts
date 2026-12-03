import { BOLD, RESET, fg } from "../ansi";
import type { Key } from "./keys";
import type { Look, LookContext } from "./look";
import { demoTurns, rewindConversation } from "./transcript";

// Claude Code's /rewind in the demo: the list of prompts to go back to, then the
// menu of what to restore, drawn as Claude draws them so lpm's "Rewind to here"
// drives it as it drives the real one (src/conversation/rewindScreen.ts reads it).
const OPTIONS = ["Restore code and conversation", "Restore conversation", "Never mind"];
const NEVER_MIND = OPTIONS.length - 1;
// Entries the list shows at once, so it fits a short pane.
const SHOWN = 5;

interface Picker {
  prompts: string[];
  // The selected entry; one past the prompts is "(current)".
  at: number;
  // The highlighted option once a prompt was picked.
  menu: number | null;
}

export interface DemoRewind {
  show: () => void;
  // What the picker draws in place of the composer; null while it's closed.
  lines: (c: LookContext) => string[] | null;
  // Whether the picker took the key.
  key: (key: Key) => boolean;
}

// A prompt's first line, cut with "…" when it doesn't fit or more lines follow.
function firstLine(text: string, room: number): string {
  const [line = "", ...more] = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (line.length > room) return `${line.slice(0, room - 1).trimEnd()}…`;
  return more.length ? `${line}…` : line;
}

// `restored` gets the screen as Claude redraws it and the prompt it puts back.
export function createRewind(
  sessionId: string,
  look: Look,
  ctx: () => LookContext,
  restored: (lines: string[], prompt: string) => void,
): DemoRewind {
  let picker: Picker | null = null;

  function replay(): string[] {
    const c = ctx();
    return [
      ...look.banner(c),
      ...demoTurns(sessionId).flatMap((turn, n) => {
        const lines = look.turn(ctx);
        return [
          ...look.query(turn.prompt, c),
          ...turn.steps.flatMap((step) => lines.reveal(step, { closing: false, ms: turn.ms })),
          ...lines.end({ ms: turn.ms, interrupted: false, seed: n + 1 }),
        ];
      }),
    ];
  }

  function choose(p: Picker, option: number) {
    if (option >= OPTIONS.length) return;
    picker = null;
    if (option === NEVER_MIND) return;
    const prompt = rewindConversation(sessionId, p.at);
    if (prompt !== null) restored(replay(), prompt);
  }

  function inMenu(p: Picker, menu: number, key: Key) {
    if (key.name === "up") p.menu = Math.max(0, menu - 1);
    else if (key.name === "down") p.menu = Math.min(NEVER_MIND, menu + 1);
    else if (key.name === "escape") p.menu = null;
    else if (key.name === "enter") choose(p, menu);
    else if (key.name === "text" && /^[1-9]$/.test(key.text)) choose(p, Number(key.text) - 1);
  }

  return {
    show() {
      const prompts = demoTurns(sessionId).map((turn) => turn.prompt);
      picker = { prompts, at: prompts.length, menu: null };
    },

    lines(c) {
      if (!picker) return null;
      const p = c.palette;
      const room = c.cols - 6;
      const muted = (text: string) => `${fg(p.muted)}${text}${RESET}`;
      const mark = (on: boolean, text: string) => (on ? `  ❯ ${BOLD}${text}${RESET}` : `    ${text}`);
      const head = [`${fg(p.faint)}${"▔".repeat(c.cols)}${RESET}`, `  ${BOLD}Rewind${RESET}`, ""];
      const { prompts, at, menu } = picker;
      if (menu === null) {
        const entries = [...prompts.map((text) => firstLine(text, room)), "(current)"];
        const start = Math.max(0, Math.min(at - Math.floor(SHOWN / 2), entries.length - SHOWN));
        return [
          ...head,
          muted("  Restore the code and/or conversation to the point before…"),
          "",
          ...entries.slice(start, start + SHOWN).map((text, i) => mark(start + i === at, text)),
          "",
          muted("  Enter to continue · Esc to cancel"),
        ];
      }
      return [
        ...head,
        muted("  Restore the conversation to the point before you sent this message:"),
        "",
        `  ${fg(p.faint)}│${RESET} ${firstLine(prompts[at] ?? "", room)}`,
        "",
        ...OPTIONS.map((label, i) => mark(i === menu, `${i + 1}. ${label}`)),
        "",
        muted("  Enter to confirm · Esc to go back"),
      ];
    },

    key(key) {
      const p = picker;
      if (!p) return false;
      if (p.menu !== null) {
        inMenu(p, p.menu, key);
        return true;
      }
      if (key.name === "up") p.at = Math.max(0, p.at - 1);
      else if (key.name === "down") p.at = Math.min(p.prompts.length, p.at + 1);
      else if (key.name === "escape" || key.name === "interrupt") picker = null;
      else if (key.name === "enter") {
        if (p.at < p.prompts.length) p.menu = 0;
        else picker = null;
      }
      return true;
    },
  };
}
