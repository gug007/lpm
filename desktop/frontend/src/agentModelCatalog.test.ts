import { beforeEach, describe, expect, it } from "vitest";
import {
  catalogFamilies,
  catalogModel,
  catalogModels,
  setAgentModelCatalog,
  subscribeAgentModelCatalog,
} from "./agentModelCatalog";
import { aiEfforts, aiKnowsModel, aiModelLabel, aiModels, aiSupportsFast, resolveAIPick } from "./types";
import { switchModels, switchModelsWith } from "./agentModelSwitch";
import { claudeModelName, claudeModelValue, claudeShownModel } from "./claudeReadback";

const CODEX = [
  { value: "gpt-7-nova", label: "GPT-7 Nova", efforts: ["low", "medium", "max", "ultra"], fast: true },
  { value: "gpt-6.2-sol", label: "GPT-6.2 Sol", efforts: ["low", "high"] },
  { value: "gpt-reserve", label: "GPT-Reserve", efforts: ["medium"], hidden: true },
];
const CLAUDE = [
  { value: "mythos", label: "Mythos" },
  { value: "fable", label: "Fable" },
  { value: "opus", label: "Opus" },
];

beforeEach(() => {
  setAgentModelCatalog("", { claude: CLAUDE, codex: CODEX });
});

describe("agent model catalog", () => {
  it("offers what the CLI lists, Default first and hidden models left out", () => {
    expect(aiModels("codex").map((m) => m.value)).toEqual(["", "gpt-7-nova", "gpt-6.2-sol"]);
    expect(aiModels("claude").map((m) => m.label)).toEqual(["Default", "Mythos", "Fable", "Opus"]);
    expect(aiModels("gemini")).toEqual([]);
  });

  it("takes each Codex model's levels and Fast mode from the CLI", () => {
    expect(aiEfforts("codex", "gpt-7-nova").map((e) => e.label)).toEqual([
      "Default",
      "Low",
      "Medium",
      "Max",
      "Ultra",
    ]);
    expect(aiEfforts("codex", "gpt-6.2-sol").map((e) => e.value)).toEqual(["", "low", "high"]);
    expect(aiSupportsFast("codex", "gpt-7-nova")).toBe(true);
    expect(aiSupportsFast("codex", "gpt-6.2-sol")).toBe(false);
  });

  it("falls back to the shipped lists for a model no CLI has named", () => {
    expect(aiEfforts("codex", "gpt-6-luna").map((e) => e.value)).toContain("max");
    expect(aiSupportsFast("codex", "gpt-6-luna")).toBe(true);
    expect(aiModelLabel("codex", "gpt-6-luna")).toBe("GPT-6 Luna");
    expect(aiModelLabel("codex", "gpt-9")).toBe("gpt-9");
  });

  it("keeps a saved pick of a hidden, a new or a shipped model", () => {
    expect(aiKnowsModel("codex", "gpt-reserve")).toBe(true);
    expect(aiKnowsModel("codex", "gpt-7-nova")).toBe(true);
    expect(aiKnowsModel("codex", "gpt-5.4")).toBe(true);
    expect(aiKnowsModel("codex", "gpt-9")).toBe(false);
    expect(resolveAIPick("claude", "mythos", { claude: true })).toEqual({ cli: "claude", model: "mythos" });
  });

  it("offers a paired computer's own list, and this one's until it answers", () => {
    expect(switchModels("codex", "studio").map((m) => m.value)).toEqual(["gpt-7-nova", "gpt-6.2-sol"]);
    setAgentModelCatalog("studio", { codex: [{ value: "gpt-8", label: "GPT-8", efforts: ["high"] }] });
    expect(switchModels("codex", "studio").map((m) => m.value)).toEqual(["gpt-8"]);
    expect(switchModels("codex").map((m) => m.value)).toEqual(["gpt-7-nova", "gpt-6.2-sol"]);
    expect(aiEfforts("codex", "gpt-8").map((e) => e.value)).toEqual(["", "high"]);
  });

  it("keeps a CLI's last list when a computer couldn't read it this time", () => {
    setAgentModelCatalog("", { claude: null, codex: [{ value: "gpt-8", label: "GPT-8" }] });
    expect(catalogModels("claude")?.map((m) => m.value)).toEqual(["mythos", "fable", "opus"]);
    expect(catalogModels("codex")?.map((m) => m.value)).toEqual(["gpt-8"]);
  });

  it("drops malformed rows and a list with nothing to offer", () => {
    setAgentModelCatalog("odd", {
      codex: [{ value: "" }, { label: "no value" }, "gpt-x", { value: "gpt-ok", efforts: ["high", 3] }],
      claude: [{ value: "secret", label: "Secret", hidden: true }],
    });
    expect(catalogModels("codex", "odd")).toEqual([{ value: "gpt-ok", label: "gpt-ok", efforts: ["high"] }]);
    expect(catalogModels("claude", "odd")?.map((m) => m.value)).toEqual(["mythos", "fable", "opus"]);
  });

  it("tells listeners only about answers that change something", () => {
    let calls = 0;
    const stop = subscribeAgentModelCatalog(() => calls++);
    setAgentModelCatalog("", { claude: CLAUDE, codex: CODEX });
    expect(calls).toBe(0);
    setAgentModelCatalog("", { claude: CLAUDE.slice(1), codex: CODEX });
    expect(calls).toBe(1);
    stop();
  });

  it("finds a model on any computer, this one first", () => {
    setAgentModelCatalog("mini", { codex: [{ value: "gpt-7-nova", label: "Nova elsewhere" }] });
    expect(catalogModel("codex", "gpt-7-nova")?.label).toBe("GPT-7 Nova");
    expect(catalogModel("codex", "")).toBeNull();
    expect(catalogFamilies()).toEqual(["mythos", "fable", "opus"]);
  });
});

describe("the model menu's running row", () => {
  it("adds the running model when the CLI's list doesn't name it", () => {
    expect(switchModelsWith("codex", "", "gpt-reserve")[0]).toEqual({
      value: "gpt-reserve",
      label: "GPT-Reserve",
    });
    expect(switchModelsWith("claude", "", "claude-x-1", "X 1")[0]).toEqual({ value: "claude-x-1", label: "X 1" });
    expect(switchModelsWith("codex", "", "gpt-7-nova")).toEqual(switchModels("codex"));
    expect(switchModelsWith("codex", "", "")).toEqual(switchModels("codex"));
  });
});

describe("a Claude family newer than lpm", () => {
  it("is read from a model id", () => {
    expect(claudeModelValue("claude-mythos-5-2")).toBe("mythos");
    expect(claudeModelName("claude-mythos-5-2[1m]")).toBe("Mythos 5.2");
    expect(claudeModelName("claude-3-5-sonnet-20241022")).toBe("");
    expect(claudeModelName("anthropic.claude-v2")).toBe("");
  });

  it("is read off the pane once Claude Code has listed it", () => {
    expect(claudeShownModel("  lpm · Mythos 5.2 · $0.00")).toEqual({ model: "mythos", name: "Mythos 5.2" });
    expect(claudeShownModel("  ⎿  Set model to Mythos")).toEqual({ model: "mythos", name: "" });
    expect(claudeShownModel("  lpm · Node 22 · $0.00")).toBeNull();
  });
});
