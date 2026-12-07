import { BOLD, RESET, fg, wrap } from "../ansi";
import { BRAND } from "./brand";
import type { Key } from "./keys";
import type { LookContext } from "./look";

// Claude Code's /status in the demo, drawn as Claude draws its Status tab so
// lpm's chat reads it as it reads the real one (src/conversation/statusScreen.ts):
// short enough to fit a small pane, long values wrapped under themselves.
const LABEL = 19;

export interface DemoStatus {
  show: () => void;
  // What the panel draws in place of the composer; null while it's closed.
  lines: (c: LookContext) => string[] | null;
  // Whether the panel took the key.
  key: (key: Key) => boolean;
}

export function createStatus(): DemoStatus {
  let open = false;
  return {
    show() {
      open = true;
    },

    lines(c) {
      if (!open) return null;
      const p = c.palette;
      const room = Math.max(8, c.cols - 2 - (LABEL + 2));
      const row = (label: string, value: string) =>
        wrap([{ text: value }], room).map((line, i) => `  ${(i ? "" : `${label}:`).padEnd(LABEL)}${line}`);
      return [
        `${fg(p.faint)}${"▔".repeat(c.cols)}${RESET}`,
        `  Settings  ${BOLD}Status${RESET}   Config   Usage   Stats`,
        "",
        ...row("Version", BRAND.claude.version.replace(/^v/, "")),
        ...row("Session ID", c.sessionId),
        ...row("cwd", c.cwd),
        ...row("Login method", "Claude Max account"),
        "",
        ...row("Model", c.model),
        ...row("MCP servers", "None"),
        ...row("Setting sources", "User settings, Project settings"),
        "",
        `${fg(p.muted)}  ←/→ to switch · Esc to close${RESET}`,
      ];
    },

    key(key) {
      if (!open) return false;
      if (key.name === "escape" || key.name === "interrupt") open = false;
      return true;
    },
  };
}
