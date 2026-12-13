import {
  ANSI_COLORS,
  CLAUDE_ITEM_BY_ID,
  CUSTOM_TEXT_ID,
  CUSTOM_TEXT_MAX,
  DEFAULT_CUSTOM_TEXT,
  SEPARATORS,
  type AnsiColor,
} from "./claude-items";
import { CLAUDE_DEFAULTS, DEFAULT_SEPARATOR, type ClaudeOptions } from "./claude-script";
import { CODEX_DEFAULTS, CODEX_ITEM_BY_ID, type CodexState } from "./codex-items";

export type Agent = "claude" | "codex";

export type SharedSetup =
  | { agent: "claude"; options?: ClaudeOptions }
  | { agent: "codex"; state?: CodexState };

const colorIds = new Set<string>(ANSI_COLORS.map((color) => color.id));
const separatorIds = new Set(SEPARATORS.map((entry) => entry.id));

function encodeClaudeFull(options: ClaudeOptions) {
  const parts = [`claude=${options.items.join(",")}`];
  if (!options.useColors) {
    parts.push("colors=off");
  } else {
    const changed = options.items
      .filter((id) => options.colors[id] && options.colors[id] !== CLAUDE_ITEM_BY_ID.get(id)?.color)
      .map((id) => `${id}:${options.colors[id]}`);
    if (changed.length) parts.push(`colors=${changed.join(",")}`);
  }
  if (options.icons) parts.push("icons=1");
  if (options.separator !== DEFAULT_SEPARATOR) parts.push(`sep=${options.separator}`);
  if (options.items.includes(CUSTOM_TEXT_ID) && options.customText !== DEFAULT_CUSTOM_TEXT) {
    parts.push(`text=${encodeURIComponent(options.customText)}`);
  }
  return parts.join(";");
}

function encodeCodexFull(state: CodexState) {
  return `codex=${state.items.join(",")}${state.useColors ? "" : ";colors=off"}`;
}

const CLAUDE_DEFAULT_FULL = encodeClaudeFull(CLAUDE_DEFAULTS);
const CODEX_DEFAULT_FULL = encodeCodexFull(CODEX_DEFAULTS);

export function encodeClaude(options: ClaudeOptions) {
  const full = encodeClaudeFull(options);
  return full === CLAUDE_DEFAULT_FULL ? "claude" : full;
}

export function encodeCodex(state: CodexState) {
  const full = encodeCodexFull(state);
  return full === CODEX_DEFAULT_FULL ? "codex" : full;
}

export const isDefaultHash = (hash: string) => hash === "claude" || hash === "codex";

function splitOnce(text: string, mark: string): [string, string | undefined] {
  const at = text.indexOf(mark);
  return at < 0 ? [text, undefined] : [text.slice(0, at), text.slice(at + 1)];
}

function parseItems(list: string | undefined, known: (id: string) => boolean, fallback: string[]) {
  if (list === undefined) return fallback;
  const asked = list.split(",").filter(Boolean);
  const valid = [...new Set(asked)].filter(known);
  return asked.length > 0 && valid.length === 0 ? fallback : valid;
}

function decodeText(raw: string) {
  try {
    return decodeURIComponent(raw).slice(0, CUSTOM_TEXT_MAX);
  } catch {
    return DEFAULT_CUSTOM_TEXT;
  }
}

function parseClaude(list: string | undefined, params: Map<string, string>): ClaudeOptions {
  const colorsParam = params.get("colors");
  const colors: Record<string, AnsiColor> = {};
  if (colorsParam && colorsParam !== "off") {
    for (const pair of colorsParam.split(",")) {
      const [id, color] = splitOnce(pair, ":");
      if (CLAUDE_ITEM_BY_ID.has(id) && color && colorIds.has(color)) colors[id] = color as AnsiColor;
    }
  }
  const separator = params.get("sep");
  const text = params.get("text");
  return {
    items: parseItems(list, (id) => CLAUDE_ITEM_BY_ID.has(id), CLAUDE_DEFAULTS.items),
    colors,
    useColors: colorsParam !== "off",
    icons: params.get("icons") === "1",
    separator: separator && separatorIds.has(separator) ? separator : DEFAULT_SEPARATOR,
    customText: text === undefined ? DEFAULT_CUSTOM_TEXT : decodeText(text),
  };
}

export function parseShareHash(hash: string): SharedSetup | null {
  const [head, ...rest] = hash.replace(/^#/, "").split(";");
  const [agent, list] = splitOnce(head, "=");
  if (agent !== "claude" && agent !== "codex") return null;
  if (list === undefined && rest.length === 0) return { agent };
  const params = new Map(rest.map((part) => splitOnce(part, "=")).map(([k, v]) => [k, v ?? ""]));
  if (agent === "claude") return { agent, options: parseClaude(list, params) };
  return {
    agent,
    state: {
      items: parseItems(list, (id) => CODEX_ITEM_BY_ID.has(id), CODEX_DEFAULTS.items),
      useColors: params.get("colors") !== "off",
    },
  };
}
