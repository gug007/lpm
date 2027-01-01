import {
  ANSI_COLORS,
  CLAUDE_PRESETS,
  CUSTOM_TEXT_ID,
  DEFAULT_CUSTOM_TEXT,
  claudeItemsFor,
  separatorChar,
  type AnsiColor,
  type ClaudeItem,
  type ClaudeVar,
} from "./claude-items";

export type ClaudeOptions = {
  items: string[];
  colors: Record<string, AnsiColor>;
  useColors: boolean;
  icons: boolean;
  separator: string;
  customText: string;
};

export const DEFAULT_SEPARATOR = "pipe";

export const CLAUDE_DEFAULTS: ClaudeOptions = {
  items: CLAUDE_PRESETS[0].items,
  colors: {},
  useColors: true,
  icons: false,
  separator: DEFAULT_SEPARATOR,
  customText: DEFAULT_CUSTOM_TEXT,
};

export const SCRIPT_DIR = "~/.claude";
export const SCRIPT_NAME = "statusline.sh";
export const SCRIPT_PATH = `${SCRIPT_DIR}/${SCRIPT_NAME}`;
const SAMPLE_CTX = "42";

const VAR_ORDER: ClaudeVar[] = [
  "dir",
  "path",
  "model",
  "branch",
  "ctx",
  "bar",
  "five",
  "week",
  "left",
  "five_reset",
  "week_reset",
  "cost",
  "dur",
  "lines",
  "effort",
  "version",
  "pr",
];

const VAR_LINES: Record<ClaudeVar, string[]> = {
  dir: ["dir=$(j '.workspace.current_dir // .cwd // empty')"],
  path: ['path="$dir"', 'case "$dir" in "$HOME"*) path="~${dir#"$HOME"}" ;; esac'],
  model: ["model=$(j '.model.display_name // empty')"],
  branch: ['branch=$(git -C "${dir:-.}" branch --show-current 2>/dev/null)'],
  ctx: ["ctx=$(j '.context_window.used_percentage // empty | floor')"],
  bar: [
    'bar=""',
    'if [ -n "$ctx" ]; then',
    "  filled=$(( ctx > 100 ? 10 : ctx / 10 ))",
    "  for i in 1 2 3 4 5 6 7 8 9 10; do",
    '    if [ "$i" -le "$filled" ]; then bar+="█"; else bar+="░"; fi',
    "  done",
    "fi",
  ],
  five: ["five=$(j '.rate_limits.five_hour.used_percentage // empty | floor')"],
  week: ["week=$(j '.rate_limits.seven_day.used_percentage // empty | floor')"],
  left: [
    "left() {",
    `  j "$1"' // empty | ((. - now) / 60 | ceil) as $m`,
    "    | if $m < 1 then empty",
    `      elif $m < 60 then "\\($m)m"`,
    `      elif $m < 1440 then "\\($m / 60 | floor)h \\($m % 60)m"`,
    `      else "\\($m / 1440 | floor)d \\($m % 1440 / 60 | floor)h" end'`,
    "}",
  ],
  five_reset: ["five_reset=$(left .rate_limits.five_hour.resets_at)"],
  week_reset: ["week_reset=$(left .rate_limits.seven_day.resets_at)"],
  cost: [
    `cost=$(j '.cost.total_cost_usd // empty | (. * 100 | round) as $c | "$\\($c / 100 | floor).\\($c % 100 | tostring | if length < 2 then "0" + . else . end)"')`,
  ],
  dur: [
    "ms=$(j '.cost.total_duration_ms // empty | floor')",
    'dur=""',
    'if [ -n "$ms" ]; then',
    "  m=$(( ms / 60000 ))",
    '  if [ "$m" -ge 60 ]; then dur="$(( m / 60 ))h $(( m % 60 ))m"; else dur="${m}m"; fi',
    "fi",
  ],
  lines: [
    `lines=$(j '(.cost.total_lines_added // 0) as $a | (.cost.total_lines_removed // 0) as $r | if $a + $r > 0 then "+\\($a) -\\($r)" else empty end')`,
  ],
  effort: ["effort=$(j '.effort.level // empty')"],
  version: ["version=$(j '.version // empty')"],
  pr: ["pr=$(j '.pr.number // empty')"],
};

const quoted = (text: string) => `"${text.replace(/[\\"$`]/g, (c) => `\\${c}`)}"`;

const ansiCode = (color: AnsiColor) =>
  ANSI_COLORS.find((entry) => entry.id === color)?.code ?? "0";

export const itemColor = (item: ClaudeItem, options: ClaudeOptions) =>
  options.colors[item.id] ?? item.color;

const labelPrefix = (item: ClaudeItem, icons: boolean) =>
  `${icons && item.icon ? `${item.icon} ` : ""}${item.prefix ?? ""}`;

export function previewText(item: ClaudeItem, options: ClaudeOptions) {
  if (item.id === CUSTOM_TEXT_ID) return options.customText.trim();
  const suffix = (item.suffix ?? "").replace("$ctx", SAMPLE_CTX);
  return `${labelPrefix(item, options.icons)}${item.sample}${suffix}`;
}

function addLine(item: ClaudeItem, options: ClaudeOptions) {
  const custom = item.id === CUSTOM_TEXT_ID;
  if (custom && !options.customText.trim()) return null;
  const args = [
    custom ? quoted(options.customText.trim()) : `"${item.value}"`,
    quoted(custom ? "" : labelPrefix(item, options.icons)),
    `"${item.suffix ?? ""}"`,
  ];
  while (args.length > 1 && args[args.length - 1] === '""') args.pop();
  if (options.useColors) {
    const code = ansiCode(itemColor(item, options));
    args.unshift(/^\d+$/.test(code) ? code : `'${code}'`);
  }
  return `add ${args.join(" ")}`;
}

export const separatorText = (options: ClaudeOptions) => {
  const char = separatorChar(options.separator);
  return char ? ` ${char} ` : "  ";
};

function separatorLine(options: ClaudeOptions) {
  const char = separatorChar(options.separator);
  if (char && options.useColors) return `sep=$' \\033[2m${char}\\033[0m '`;
  return `sep='${separatorText(options)}'`;
}

export function buildClaudeScript(options: ClaudeOptions) {
  const items = claudeItemsFor(options.items);
  const needed = new Set(items.flatMap((item) => item.needs));
  const varLines = VAR_ORDER.filter((name) => needed.has(name)).flatMap(
    (name) => VAR_LINES[name],
  );
  const addLines = items
    .map((item) => addLine(item, options))
    .filter((line): line is string => Boolean(line));
  const addFunction = options.useColors
    ? `add() { [ -n "$2" ] && parts+=("$(printf '\\033[%sm%s%s%s\\033[0m' "$1" "$3" "$2" "$4")"); }`
    : 'add() { [ -n "$1" ] && parts+=("$2$1$3"); }';

  return [
    "#!/bin/bash",
    "# Claude Code statusline from lpm.cx/claude-code-statusline-generator (needs jq)",
    "input=$(cat)",
    `j() { printf '%s' "$input" | jq -r "$1"; }`,
    ...(varLines.length ? ["", ...varLines] : []),
    "",
    "parts=()",
    addFunction,
    ...addLines,
    "",
    separatorLine(options),
    'out=""',
    'for p in "${parts[@]}"; do',
    '  out="${out:+$out$sep}$p"',
    "done",
    "printf '%s\\n' \"$out\"",
    "",
  ].join("\n");
}

export function buildInstallCommand(script: string) {
  return [
    `mkdir -p ${SCRIPT_DIR} && cat > ${SCRIPT_PATH} <<'EOF'`,
    script.trimEnd(),
    "EOF",
    `chmod +x ${SCRIPT_PATH}`,
  ].join("\n");
}

export const TURN_ON_COMMAND = `mkdir -p ${SCRIPT_DIR}
settings=$(cat ~/.claude/settings.json 2>/dev/null | jq -s 'add + {
  statusLine: { type: "command", command: "${SCRIPT_PATH}" }
}') && printf '%s\\n' "$settings" > ~/.claude/settings.json`;

export const SETTINGS_SNIPPET = `{
  "statusLine": {
    "type": "command",
    "command": "${SCRIPT_PATH}"
  }
}`;
