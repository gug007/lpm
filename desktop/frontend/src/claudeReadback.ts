import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import type { ModelPick } from "./agentModelSwitch";
import { agentModelCatalogVersion, catalogFamilies } from "./agentModelCatalog";

// What a Claude Code pane says about the session running in it. Claude states
// its model and level in several places, none of which is a readout in the way
// Codex's status line is: the welcome banner is a startup fact, the "/effort"
// confirmation and the chip above the composer are events, and both scroll away
// — on `tui: fullscreen` there is no scrollback for them to scroll into. The one
// standing statement is the ultracode label on the composer's own rule.

// Claude Code answers a "/model" or "/effort" it won't take with its usage line.
const CLAUDE_USAGE_LINE = /^\s*Usage:\s*\/(?:model|effort)\b/gim;

export function claudeRefusals(screen: string): number {
  return [...screen.matchAll(CLAUDE_USAGE_LINE)].length;
}

// In the middle of a conversation Claude asks before "/model" switches, since the
// new model reads the whole history again: "Switch model?" over "1. Yes, switch
// to Sonnet 5.5" and "2. No, go back".
const SWITCH_QUESTION = /^switch model\?$/i;
const SWITCH_YES = /^yes, switch to\b/i;

/** The answer that goes ahead with the switch, when `dialog` is Claude asking
 *  whether to switch models. */
export function claudeSwitchConfirm(dialog: AgentDialog | null): AgentDialogOption | null {
  if (!dialog || !SWITCH_QUESTION.test(dialog.question.trim())) return null;
  return dialog.options.find((option) => !option.typed && SWITCH_YES.test(option.label)) ?? null;
}

// Claude names its model by family and version — "Fable 5.1", "Opus 5" — and
// lpm pins models by family alias, so the family word is the whole mapping. The
// families are the ones lpm shipped knowing plus any Claude Code has listed
// since: matching any capitalized word would read a status line's "Node 22"
// segment as a model.
const KNOWN_FAMILIES = ["fable", "opus", "sonnet", "haiku"];
// A variant note can follow the version: "Opus 5 (1M context)". It names neither
// the family nor the level, so every reading has to step over it rather than
// stop at it — a model read as far as "Opus 5" and no further matches nothing.
const VARIANT = String.raw`(?:\s*\([^)]*\))?`;
// Claude prints a slash command's answer as a tool result, under the "⎿" elbow
// — so a confirmation does not start its line, and reading only from the line's
// start found none of them. The elbow is all that is allowed in front: anything
// non-letter would make bold prose about setting a level ("**Set effort level to
// max**") read as having set one.
const LINE_LEAD = String.raw`^\s*(?:[⎿└]\s*)?`;

interface FamilyPatterns {
  banner: RegExp;
  status: RegExp;
  modelSet: RegExp;
}

let patternsAt = -1;
let patterns: FamilyPatterns | null = null;

function familyPatterns(): FamilyPatterns {
  if (patterns && patternsAt === agentModelCatalogVersion()) return patterns;
  patternsAt = agentModelCatalogVersion();
  const words = [...new Set([...KNOWN_FAMILIES, ...catalogFamilies()])].map(titled).join("|");
  patterns = {
    // The welcome banner: "Opus 5 (1M context) with xhigh effort · Claude Max",
    // drawn beside the logo's block glyphs on the same line — hence "anything
    // but letters" before the name here, not the elbow. The one place Claude
    // prints the level unprompted, and only at startup.
    banner: new RegExp(
      String.raw`^[^A-Za-z]*(${words})\s+[\d.]+${VARIANT}\s+with\s+([a-z]+)\s+effort\b`,
      "gim",
    ),
    // A status line that prints the model's display name as one " · " segment
    // — wherever the user ordered it, first included — redrawn live at the
    // bottom of the pane.
    status: new RegExp(
      String.raw`(?:^[^A-Za-z]*|·\s*)(${words})\s+[\d.]+${VARIANT}\s*(?=·|$)`,
      "gim",
    ),
    // What "/model" prints when it lands. Claude has several phrasings,
    // depending on whether the pick was saved as a default and whether it holds
    // for this session only.
    modelSet: new RegExp(
      String.raw`${LINE_LEAD}(?:Model set to|Set model to)\s+\`?(${words})\b`,
      "gim",
    ),
  };
  return patterns;
}

// What "/effort" prints when it lands, in each of Claude's phrasings, and what
// "/effort ultracode off" says of the level it leaves running.
const CLAUDE_EFFORT_SET = new RegExp(
  String.raw`${LINE_LEAD}(?:Effort set to|Set effort level to|Effort level set to|Ultracode off\.\s+Effort stays)\s+([a-z]+)`,
  "gim",
);
// The chip Claude hangs above the composer for a few seconds after a level
// change — "◉ xhigh · /effort". The glyph differs per level, so the level word
// and the command beside it are what this matches, not the glyph.
const CLAUDE_EFFORT_CHIP =
  /(?:^|[\s·])(auto|low|medium|high|xhigh|max|ultracode)\s+·\s+\/effort\b/gim;
// Ultracode is the one level Claude keeps stated: it labels the composer's top
// rule for as long as the session is pinned to it. The rule is redrawn with the
// composer, so this survives a conversation of any length — and it is the only
// thing that does.
const CLAUDE_ULTRACODE_RULE = /─{2,}\s*ultracode\s*─/i;

/** True while the pane shows Claude's ultracode label. */
export function claudeUltracodeMark(screen: string): boolean {
  return CLAUDE_ULTRACODE_RULE.test(screen);
}

/** The lpm model value a transcript's model id names — "claude-opus-5[1m]" is
 *  the Opus row, variant and version alike being the same pick here. */
export function claudeModelValue(model: string): string {
  const family = /claude-([a-z]+)\b/i.exec(model);
  return family ? family[1].toLowerCase() : "";
}

function titled(family: string): string {
  return family[0].toUpperCase() + family.slice(1).toLowerCase();
}

/** A model id as Claude names it on screen: "claude-fable-5-2" is "Fable 5.2",
 *  "claude-haiku-4-5-20251001" "Haiku 4.5". Version parts are one or two digits,
 *  so a date suffix is never read as one. "" for an id naming no family. */
export function claudeModelName(model: string): string {
  const m = /claude-([a-z]+)\b((?:-\d{1,2}(?!\d))*)/i.exec(model);
  if (!m) return "";
  const version = m[2].split("-").filter(Boolean).join(".");
  return version ? `${titled(m[1])} ${version}` : titled(m[1]);
}

function lastMatch(screen: string, re: RegExp): RegExpMatchArray | undefined {
  const all = [...screen.matchAll(re)];
  return all[all.length - 1];
}

function lowest(screen: string, res: RegExp[]): RegExpMatchArray | undefined {
  const found = res
    .map((re) => lastMatch(screen, re))
    .filter((m): m is RegExpMatchArray => m !== undefined)
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return found[found.length - 1];
}

/** The model the pane names last, with its version when the readout shows one:
 *  the banner and a status line do ("Fable 5.2"), a "/model" confirmation names
 *  the family alone and leaves `name` empty. */
export function claudeShownModel(screen: string): { model: string; name: string } | null {
  const { status, modelSet, banner } = familyPatterns();
  const m = lowest(screen, [status, modelSet, banner]);
  if (!m) return null;
  const version = new RegExp(String.raw`\b(${m[1]})\s+(\d+(?:\.\d+)*)`).exec(m[0]);
  return {
    model: m[1].toLowerCase(),
    name: version ? `${titled(version[1])} ${version[2]}` : "",
  };
}

const CLAUDE_INPUT = /─{20,}[^\n]*\n\s*❯/;
// The line Claude prints, or the switch its "/effort" panel draws.
const CLAUDE_ULTRACODE_SAID = new RegExp(String.raw`${LINE_LEAD}Ultracode (on|off)\b|\bUltracode\s{2,}(on|off)\s*$`, "gim");

/** Whether a Claude session has Ultracode on. A panel or a question covers the
 *  input that carries the label, and then Claude's last word on it stands. */
export function claudeUltracodeOn(viewport: string, recent: string): boolean {
  if (claudeUltracodeMark(viewport)) return true;
  if (CLAUDE_INPUT.test(viewport)) return false;
  const said = lastMatch(recent, CLAUDE_ULTRACODE_SAID);
  return (said?.[1] ?? said?.[2])?.toLowerCase() === "on";
}

// Ultracode names the level it leaves running as it comes on, and the chip shows
// the two side by side.
const CLAUDE_LEVEL_KEPT = new RegExp(String.raw`${LINE_LEAD}Ultracode on[^.]*\.\s+Effort\s+stays\s+([a-z]+)`, "gim");
const CLAUDE_LEVEL_CHIP = /(?:^|[\s·])(auto|low|medium|high|xhigh|max)\s+·\s+(?:ultracode\s+·\s+)?\/effort\b/gim;

const CLAUDE_MODEL_SET = new RegExp(String.raw`${LINE_LEAD}(?:Model set to|Set model to)\s+\`?([a-z]+)`, "gim");

/** Whether the last model, level or Ultracode a Claude pane says it was set to is
 *  this one. Counting the lines wouldn't do: Claude keeps so few of them that an
 *  old one leaves the screen as the same line is printed again. */
export function claudeSaidLast(screen: string, kind: "model" | "effort", value: string): boolean {
  const [level, off = "on"] = value.split(" ");
  const said =
    kind === "model"
      ? lastMatch(screen, CLAUDE_MODEL_SET)
      : level === "ultracode"
        ? lastMatch(screen, CLAUDE_ULTRACODE_SAID)
        : lowest(screen, [CLAUDE_EFFORT_SET, CLAUDE_LEVEL_KEPT]);
  return (said?.[1] ?? said?.[2])?.toLowerCase() === (level === "ultracode" ? off : value);
}

/** The level a Claude pane names last, Ultracode or not; "" when none is left. */
export function claudePaneLevel(screen: string): string {
  const raw = lowest(screen, [CLAUDE_EFFORT_SET, CLAUDE_LEVEL_KEPT, CLAUDE_LEVEL_CHIP, familyPatterns().banner]);
  const said = (raw ? (raw[2] ?? raw[1]) : "").toLowerCase();
  return said === "ultracode" ? "" : said;
}

/** What a Claude pane says the session runs, from whichever of its readouts is
 *  visible. Lower on screen wins — newer. Null when nothing on screen names
 *  either half.
 *
 *  The banner and the confirmations are read from scrollback, since both are
 *  one-off lines that the next few turns push above the fold. The ultracode
 *  label is not: it belongs to the composer, which is redrawn in place, so every
 *  frame it was ever drawn in stays in scrollback — including the ones from
 *  before the session left ultracode. Only the live rule states anything. */
export function claudeCurrentPick(
  screen: string,
  viewport = screen,
  shown = claudeShownModel(screen),
): ModelPick | null {
  const model = shown?.model ?? "";
  const raw = lowest(screen, [CLAUDE_EFFORT_SET, CLAUDE_EFFORT_CHIP, familyPatterns().banner]);
  // The banner's level is its second group; the confirmation's and the chip's
  // is their first.
  const said = (raw ? (raw[2] ?? raw[1]) : "").toLowerCase();
  // Every other reading names the level ultracode *runs at*, which can be any
  // of them. The label outranks them all: it is live, so it is also the newest
  // thing on screen.
  const effort = claudeUltracodeMark(viewport) ? "ultracode" : said;
  if (!model && !effort) return null;
  return { model, effort };
}
