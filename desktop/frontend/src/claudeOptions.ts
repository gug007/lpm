// The options of a Claude Code launch that shape how it works, by what follows
// each: nothing, one value, or every value up to the next option.
export const CLAUDE_ALONE = [
  "--allow-dangerously-skip-permissions",
  "--chrome",
  "--dangerously-skip-permissions",
  "--disable-slash-commands",
  "--ide",
  "--no-chrome",
  "--strict-mcp-config",
  "--verbose",
];
export const CLAUDE_ONE_VALUE = [
  "--agent",
  "--agents",
  "--append-system-prompt",
  "--effort",
  "--fallback-model",
  "--model",
  "--permission-mode",
  "--plugin-dir",
  "--setting-sources",
  "--settings",
  "--system-prompt",
];
export const CLAUDE_SEVERAL_VALUES = [
  "--add-dir",
  "--allowed-tools",
  "--allowedTools",
  "--disallowed-tools",
  "--disallowedTools",
  "--mcp-config",
  "--tools",
];

// The arguments of a Claude launch to use again when its conversation is
// resumed. What only that launch was for goes: its prompt, the session it named,
// and any option not known here, whose value could be taken for a prompt.
export function claudeOptionsToKeep(args: string[]): string[] {
  const kept: string[] = [];
  let taking = 0;
  for (const arg of args) {
    if (!arg.startsWith("-")) {
      if (taking > 0) kept.push(arg);
      taking -= 1;
      continue;
    }
    const [name, value] = arg.split("=", 2);
    const several = CLAUDE_SEVERAL_VALUES.includes(name);
    const one = CLAUDE_ONE_VALUE.includes(name);
    if (several || one || CLAUDE_ALONE.includes(name)) kept.push(arg);
    taking = value !== undefined ? 0 : several ? Infinity : one ? 1 : 0;
  }
  return kept;
}
