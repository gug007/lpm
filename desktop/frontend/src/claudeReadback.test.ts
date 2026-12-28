import { describe, expect, it } from "vitest";
import { parseAgentDialog } from "./agentDialog";
import {
  claudeCurrentPick,
  claudeModelName,
  claudeModelValue,
  claudePaneLevel,
  claudeRefusals,
  claudeSaidLast,
  claudeShownModel,
  claudeSwitchConfirm,
  claudeUltracodeMark,
  claudeUltracodeOn,
} from "./claudeReadback";

// The composer Claude Code 2.1.278 draws: a rule, the prompt, a rule. The top
// rule carries the ultracode label when the session is pinned to it.
const RULE = "─".repeat(96);
const composer = (label = "") => [`${RULE}${label ? ` ${label} ─` : ""}`, "❯ ", RULE].join("\n");

describe("claudePaneLevel", () => {
  it("names the level Ultracode runs at", () => {
    const on = "  ⎿  Ultracode on (this session only): dynamic workflows on every task. Effort stays medium.";
    expect(claudePaneLevel([on, composer("ultracode")].join("\n"))).toBe("medium");
    expect(claudePaneLevel(on.replace("Effort stays", "Effort\n     stays"))).toBe("medium");
    expect(claudePaneLevel("      ● high · ultracode · /effort")).toBe("high");
  });

  it("takes the last word, and has none when nothing names a level", () => {
    const banner = "  Opus 5.6 with high effort · Claude Max";
    expect(claudePaneLevel(banner)).toBe("high");
    expect(claudePaneLevel([banner, "  ⎿  Set effort level to low (saved as your default for new sessions): Quick"].join("\n"))).toBe("low");
    expect(claudePaneLevel(composer("ultracode"))).toBe("");
  });
});

describe("claudeSaidLast", () => {
  const model = "  ⎿  Set model to Haiku 5.5 and saved as your default for new sessions";
  const low = "  ⎿  Set effort level to low (saved as your default for new sessions): Quick";
  const auto = "  ⎿  Effort level set to auto";
  const on = "  ⎿  Ultracode on (this session only): dynamic workflows on every task. Effort stays high.";
  const off = "  ⎿  Ultracode off. Effort stays medium.";
  const refused = "  ⎿  Unknown option: banana. Options: low, medium, high, xhigh, max, auto, ultracode [on|off]";
  const last = (kind: "model" | "effort", value: string, ...lines: string[]) => claudeSaidLast(lines.join("\n"), kind, value);

  it("goes by Claude's last answer, not an older one", () => {
    expect(last("effort", "low", auto, low)).toBe(true);
    expect(last("effort", "low", low, auto)).toBe(false);
    expect(last("model", "haiku", model, low)).toBe(true);
    expect(last("model", "opus", model, low)).toBe(false);
  });

  it("tells Ultracode from the level under it", () => {
    expect(last("effort", "ultracode", low, on)).toBe(true);
    expect(last("effort", "ultracode off", on, low)).toBe(false);
    expect(last("effort", "ultracode off", on, off)).toBe(true);
    expect(last("effort", "medium", low, off)).toBe(true);
    expect(last("effort", "high", low, on)).toBe(true);
  });

  it("takes neither the command nor a refusal for an answer", () => {
    expect(last("effort", "low", "❯ /effort low")).toBe(false);
    expect(last("effort", "banana", "❯ /effort banana", refused)).toBe(false);
  });
});

describe("claudeUltracodeOn", () => {
  const said = "  ⎿  Ultracode on (this session only): dynamic workflows on every task. Effort stays high.";
  const panel = (state: string) =>
    ["▔".repeat(60), "  Effort", `     ──────────────▲──────      Ultracode  ${state}`, "  ←/→ to adjust · esc to cancel"].join("\n");

  it("goes by the label while the input is in sight", () => {
    expect(claudeUltracodeOn(composer("ultracode"), "")).toBe(true);
    expect(claudeUltracodeOn(composer(), said)).toBe(false);
  });

  it("goes by Claude's last word when a panel covers the input", () => {
    expect(claudeUltracodeOn(panel("on"), panel("on"))).toBe(true);
    expect(claudeUltracodeOn(panel("off"), [said, panel("off")].join("\n"))).toBe(false);
    expect(claudeUltracodeOn("  Resume a session\n  esc to cancel", said)).toBe(true);
  });
});

describe("claudeCurrentPick", () => {
  // The welcome banner, as Claude Code draws it beside the logo's block glyphs.
  it("reads model and level from the welcome banner", () => {
    expect(claudeCurrentPick("  Fable 5.1 with high effort · Claude Max\n  ~/Projects/x")).toEqual({
      model: "fable",
      effort: "high",
    });
    expect(claudeCurrentPick("▝▜██████▀  Fable 5.1 with xhigh effort · Claude Max")).toEqual({
      model: "fable",
      effort: "xhigh",
    });
  });

  // A model with a variant note reads as its family all the same — before this,
  // "(1M context)" ended the match and the pane named neither half.
  it("steps over the variant note a model's name can carry", () => {
    expect(
      claudeCurrentPick("▝▜██████▀  Opus 5 (1M context) with xhigh effort · Claude Max"),
    ).toEqual({ model: "opus", effort: "xhigh" });
    expect(claudeCurrentPick("— lpm · Opus 5 (1M context) · ctx 83% · $0.04")).toEqual({
      model: "opus",
      effort: "",
    });
  });

  // lpm's own status line — live at the bottom, so it outranks the banner.
  it("takes the model from the status line and the level from the banner", () => {
    const screen = [
      "  Opus 4.7 with high effort · Claude Max",
      "",
      "— karucapatoxic · Fable 5.1 · $0.00",
      "▶▶ auto mode on (shift+tab to cycle) · ← 1 agent",
    ].join("\n");
    expect(claudeCurrentPick(screen)).toEqual({ model: "fable", effort: "high" });
  });

  it("reads the status line with the model as its first segment too", () => {
    expect(claudeCurrentPick("— Fable 5.1 · $0.00 · main")).toEqual({ model: "fable", effort: "" });
    expect(claudeCurrentPick("Opus 4.7 · ~/Projects/x")).toEqual({ model: "opus", effort: "" });
  });

  it("follows the confirmations /model and /effort print, in either phrasing", () => {
    expect(claudeCurrentPick("Set model to `Fable 5.1` and saved as your default for new sessions")).toEqual({
      model: "fable",
      effort: "",
    });
    expect(claudeCurrentPick("Model set to Opus 4.7 (session-scoped, not persisted)")).toEqual({
      model: "opus",
      effort: "",
    });
    expect(
      claudeCurrentPick("Set effort level to xhigh (saved as your default for new sessions): Deeper"),
    ).toEqual({ model: "", effort: "xhigh" });
    expect(claudeCurrentPick("Effort set to max and saved as your default")).toEqual({
      model: "",
      effort: "max",
    });
    expect(claudeCurrentPick("Effort level set to auto for this session")).toEqual({
      model: "",
      effort: "auto",
    });
  });

  // Claude prints a slash command's answer as a tool result, under the elbow —
  // which is not whitespace, and used to end the reading before it began.
  it("reads a confirmation printed under the result elbow", () => {
    expect(
      claudeCurrentPick(
        "❯ /effort low\n  ⎿  Set effort level to low (saved as your default for new sessions): Quick",
      ),
    ).toEqual({ model: "", effort: "low" });
    expect(claudeCurrentPick("  ⎿  Effort level set to auto")).toEqual({
      model: "",
      effort: "auto",
    });
    expect(claudeCurrentPick("  ⎿  Set model to `Opus 5` for this session")).toEqual({
      model: "opus",
      effort: "",
    });
  });

  // The chip above the composer, which fades after a few seconds — the glyph
  // differs per level, so the command beside the word is what anchors it.
  it("reads the level chip Claude shows after a change", () => {
    expect(claudeCurrentPick("                    ◉ xhigh · /effort")).toEqual({
      model: "",
      effort: "xhigh",
    });
    expect(claudeCurrentPick("  ○ low · /effort")).toEqual({ model: "", effort: "low" });
  });

  it("lets a later confirmation override the banner", () => {
    const screen = "  Fable 5.1 with high effort · Claude Max\n\nSet effort level to ultracode (this session only): xhigh";
    expect(claudeCurrentPick(screen)).toEqual({ model: "fable", effort: "ultracode" });
  });

  // Every other readout names the level ultracode runs *at*, so the banner and
  // the transcript both name a plain level while the session is on ultracode.
  it("takes the ultracode label over a reading that names a level", () => {
    const screen = [
      "▝▜██████▀  Opus 5 with xhigh effort · Claude Max",
      "",
      composer("ultracode"),
    ].join("\n");
    expect(claudeCurrentPick(screen)).toEqual({ model: "opus", effort: "ultracode" });
  });

  it("reads the level Claude keeps when ultracode goes off", () => {
    const screen = [
      "  ⎿  Ultracode on (this session only): dynamic workflows on every task. Effort stays medium.",
      "❯ /effort ultracode off",
      "  ⎿  Ultracode off. Effort stays medium.",
      composer(),
    ].join("\n");
    expect(claudeCurrentPick(screen)).toEqual({ model: "", effort: "medium" });
  });

  // The composer is redrawn in place, so every frame it was ever drawn in stays
  // in scrollback — labels and all. Only the live one states anything.
  it("looks for the label in the viewport, not in scrollback", () => {
    const scrollback = [composer("ultracode"), "  ⎿  Set effort level to high", composer()].join("\n");
    expect(claudeCurrentPick(scrollback, composer())).toEqual({ model: "", effort: "high" });
    expect(claudeCurrentPick(scrollback, composer("ultracode"))).toEqual({
      model: "",
      effort: "ultracode",
    });
  });

  // Only the elbow may precede a confirmation: anything non-letter would make
  // an agent writing *about* levels read as one having been set.
  it("ignores prose that merely writes a level or a model", () => {
    expect(claudeCurrentPick("**Set effort level to max** is what I would do here.")).toBeNull();
    expect(claudeCurrentPick("- Set effort level to high for the refactor")).toBeNull();
    expect(claudeCurrentPick("> Effort set to max, per the runbook")).toBeNull();
    expect(claudeCurrentPick("I'd recommend Opus 4.7 for this — it handles long refactors well.")).toBeNull();
    expect(claudeCurrentPick("the model set to use here is unclear")).toBeNull();
    expect(claudeCurrentPick("")).toBeNull();
  });
});

describe("claudeUltracodeMark", () => {
  it("finds the label on the composer's rule", () => {
    expect(claudeUltracodeMark(composer("ultracode"))).toBe(true);
    expect(claudeUltracodeMark(composer())).toBe(false);
    expect(claudeUltracodeMark("❯ /effort ultracode")).toBe(false);
    expect(claudeUltracodeMark("")).toBe(false);
  });
});

describe("claudeModelValue", () => {
  it("maps a transcript's model id to the row lpm pins", () => {
    expect(claudeModelValue("claude-opus-5")).toBe("opus");
    expect(claudeModelValue("claude-opus-5[1m]")).toBe("opus");
    expect(claudeModelValue("claude-fable-5-1")).toBe("fable");
    expect(claudeModelValue("claude-haiku-4-5-20251001")).toBe("haiku");
    expect(claudeModelValue("<synthetic>")).toBe("");
    expect(claudeModelValue("")).toBe("");
  });
});

describe("claudeModelName", () => {
  it("names a model id the way Claude does on screen", () => {
    expect(claudeModelName("claude-fable-5-2")).toBe("Fable 5.2");
    expect(claudeModelName("claude-opus-5-5")).toBe("Opus 5.5");
    expect(claudeModelName("claude-opus-5[1m]")).toBe("Opus 5");
    expect(claudeModelName("claude-haiku-4-5-20251001")).toBe("Haiku 4.5");
    expect(claudeModelName("us.anthropic.claude-opus-4-1-20250805-v1:0")).toBe("Opus 4.1");
    expect(claudeModelName("claude-opus-4@20250514")).toBe("Opus 4");
    expect(claudeModelName("claude-sonnet")).toBe("Sonnet");
  });

  it("names nothing for an id outside the families lpm pins", () => {
    expect(claudeModelName("")).toBe("");
    expect(claudeModelName("gpt-6-astra")).toBe("");
    expect(claudeModelName("<synthetic>")).toBe("");
  });
});

describe("claudeShownModel", () => {
  it("keeps the version the banner and a status line show", () => {
    expect(claudeShownModel("▝▜██████▀Fable 5.2 with xhigh effort · Claude Max")).toEqual({
      model: "fable",
      name: "Fable 5.2",
    });
    expect(claudeShownModel("▝▜██████▀  Opus 5 (1M context) with xhigh effort · Claude Max")).toEqual({
      model: "opus",
      name: "Opus 5",
    });
    expect(claudeShownModel("  lpm · Fable 5.2 · $0.00")).toEqual({ model: "fable", name: "Fable 5.2" });
  });

  it("names the family alone after a /model confirmation, which shows no version", () => {
    const screen = "▝▜██████▀Fable 5.2 with xhigh effort · Claude Max\n\n  ⎿  Set model to Opus";
    expect(claudeShownModel(screen)).toEqual({ model: "opus", name: "" });
  });

  it("finds nothing on a screen that names no model", () => {
    expect(claudeShownModel("❯ hello\n⏵⏵ auto mode on")).toBeNull();
  });
});

describe("claudeRefusals", () => {
  it("counts the usage line Claude answers a rejected pick with", () => {
    expect(claudeRefusals("Usage: /model <name>. Available: sonnet, opus")).toBe(1);
    expect(claudeRefusals("  Usage: /effort <low|high>\n\n  Usage: /model <name>")).toBe(2);
  });

  it("does not count prose about the commands", () => {
    expect(claudeRefusals("Run /model to switch, or see Usage: below")).toBe(0);
    expect(claudeRefusals("")).toBe(0);
  });
});

describe("claudeSwitchConfirm", () => {
  const screen = (question: string, yes: string) =>
    parseAgentDialog(
      [
        "❯ /model sonnet",
        "─".repeat(80),
        `  ${question}`,
        "  Your next response will be slower and use more tokens",
        "",
        "  This conversation is cached for the current model. Switching to Sonnet 5.5",
        "  means the full history gets re-read.",
        "",
        `  ❯ 1. ${yes}`,
        "    2. No, go back",
        "",
        "  enter to confirm · esc to cancel",
      ],
      80,
    );

  it("finds the answer that goes ahead with a switch Claude asks about", () => {
    const yes = claudeSwitchConfirm(screen("Switch model?", "Yes, switch to Sonnet 5.5"));
    expect(yes?.key).toBe("1");
    expect(yes?.label).toBe("Yes, switch to Sonnet 5.5");
  });

  it("answers no other question", () => {
    expect(claudeSwitchConfirm(screen("Do you want to proceed?", "Yes, switch to Sonnet 5.5"))).toBeNull();
    expect(claudeSwitchConfirm(screen("Switch model?", "Yes"))).toBeNull();
    expect(claudeSwitchConfirm(null)).toBeNull();
  });
});

