import { CLAUDE_ALONE, CLAUDE_ONE_VALUE, CLAUDE_SEVERAL_VALUES } from "./claudeOptions";
import type { AICLI } from "./types";

// How an agent CLI reads its command line: the flags by what follows each, and
// the words that lead to a prompt of their own (`codex exec "…"`). A flag not
// listed may take anything after it.
export interface AgentFlags {
  alone: string[];
  one: string[];
  // Every word up to the next flag.
  several: string[];
  // The flag's value is the prompt.
  prompt: string[];
  promptWords: string[];
  // Carries on a conversation, named by the words after it.
  sessionWords: string[];
}

export const AGENT_FLAGS: Record<AICLI, AgentFlags> = {
  claude: {
    alone: [
      ...CLAUDE_ALONE, "-p", "--print", "-c", "--continue", "--fork-session", "--bare", "--brief", "--safe-mode",
      "--restricted", "--ax-screen-reader", "--no-session-persistence", "--include-partial-messages",
      "--include-hook-events", "--replay-user-messages",
    ],
    one: [
      ...CLAUDE_ONE_VALUE, "--session-id", "-r", "--resume", "-n", "--name", "--output-format", "--input-format",
      "--json-schema", "--max-turns", "--max-budget-usd", "--debug-file", "--permission-prompt-tool", "--plugin-url",
    ],
    several: CLAUDE_SEVERAL_VALUES,
    prompt: [],
    promptWords: [],
    sessionWords: ["resume"],
  },
  codex: {
    alone: [
      "--full-auto", "--dangerously-bypass-approvals-and-sandbox", "--dangerously-bypass-hook-trust", "--yolo",
      "--approve-for-me", "--search", "--oss", "--last", "--all", "--no-alt-screen", "--strict-config", "--worktree",
      "--json", "--ephemeral", "--skip-git-repo-check",
    ],
    one: [
      "-c", "--config", "-m", "--model", "-p", "--profile", "-s", "--sandbox", "-a", "--ask-for-approval", "-C", "--cd",
      "--add-dir", "--enable", "--disable", "--local-provider", "--output-schema", "-o", "--output-last-message",
      "--color",
    ],
    several: ["-i", "--image"],
    prompt: [],
    promptWords: ["exec", "e", "review"],
    sessionWords: ["resume", "fork"],
  },
  gemini: {
    alone: ["-y", "--yolo", "-d", "--debug", "-s", "--sandbox", "--checkpointing", "--screen-reader", "--skip-trust"],
    one: [
      "-m", "--model", "-r", "--resume", "--approval-mode", "-o", "--output-format", "--session-id", "--session-file",
    ],
    several: ["-e", "--extensions", "--include-directories", "--policy", "--allowed-tools", "--allowed-mcp-server-names"],
    prompt: ["-p", "--prompt", "-i", "--prompt-interactive"],
    promptWords: [],
    sessionWords: [],
  },
  opencode: {
    alone: ["-c", "--continue", "--auto", "--fork", "--thinking", "--print-logs", "--standalone"],
    one: [
      "-m", "--model", "-s", "--session", "--agent", "--port", "--hostname", "--log-level", "--server", "--format",
      "--title",
    ],
    several: ["-f", "--file"],
    prompt: ["--prompt"],
    promptWords: ["run"],
    sessionWords: [],
  },
};

export function takesValue(cli: AICLI, flag: string): boolean {
  const { one, several, prompt } = AGENT_FLAGS[cli];
  return one.includes(flag) || several.includes(flag) || prompt.includes(flag);
}
