import { describe, expect, it } from "vitest";
import type { AgentDialog } from "../agentDialog";
import { askedSteps, askTitle, diffCounts, optionText, stepAsked, waitingStep, withoutQuestion } from "./ask";
import type { ConversationItem, ToolItem } from "./types";

const tool = (id: string, extra: Partial<ToolItem> = {}): ToolItem => ({
  id, kind: "tool", what: "edit", verb: "Editing", state: "running", subject: "deploy.yml", ...extra,
});
const prompt = (id: string): ConversationItem => ({ id, kind: "prompt", text: id });

describe("waitingStep", () => {
  it("is the live turn's newest running call", () => {
    const items = [prompt("p"), tool("a"), tool("b", { state: "done" }), tool("c"), tool("d", { state: "done" })];
    expect(waitingStep(items)?.id).toBe("c");
    expect(waitingStep([tool("a"), prompt("p"), tool("b", { state: "done" })])).toBeUndefined();
  });
});

describe("withoutQuestion", () => {
  const question = tool("q", { what: "other", verb: "Asking", subject: "Which one?" });

  it("leaves out the question the agent waits on, and no other step", () => {
    expect(withoutQuestion([prompt("p"), tool("a"), question]).map((item) => item.id)).toEqual(["p", "a"]);
  });

  it("keeps one that was answered, or left behind in a turn before", () => {
    const items = [prompt("p"), question, prompt("n"), { ...question, id: "r", verb: "Asked", state: "done" as const }];
    expect(withoutQuestion(items)).toBe(items);
  });
});

describe("stepAsked", () => {
  const asks = (question: string, ...details: string[]): AgentDialog => ({ question, details, options: [] });
  const run = (id: string, command: string) => tool(id, { what: "run", verb: "Running", subject: command, command });

  it("is the call the question names, of several running at once", () => {
    const steps = askedSteps([prompt("p"), run("a", "ls"), run("b", "sleep 1 && echo two"), run("c", "echo three")]);
    expect(steps.map((step) => step.id)).toEqual(["a", "b", "c"]);
    expect(stepAsked(steps, asks("Do you want to proceed?", "Bash command", "sleep 1 && echo two"))?.id).toBe("b");
  });

  it("finds a command the screen wrapped, and a file by its name", () => {
    const long = `npm run build -- --filter=${"x".repeat(80)}`;
    const steps = [run("a", "echo one"), run("b", long)];
    expect(stepAsked(steps, asks("Do you want to proceed?", long.slice(0, 50), long.slice(50)))?.id).toBe("b");
    const edits = [tool("e", { path: "/repo/src/cart.js", subject: "cart.js" }), tool("f", { path: "/repo/README.md" })];
    expect(stepAsked(edits, asks("Do you want to make this edit to cart.js?", "Edit file", "src/cart.js"))?.id).toBe("e");
  });

  it("is the only call running when the question doesn't name one", () => {
    const mcp = tool("m", { what: "other", verb: "Using", subject: "ask_color" });
    expect(stepAsked([mcp], asks("Do you want to proceed?", "Tool use", "asker — Ask Color Tool: (MCP)"))?.id).toBe("m");
    expect(stepAsked([mcp, run("a", "echo one")], asks("Do you want to proceed?", "Tool use"))).toBeUndefined();
  });

  it("is none for what a helper agent asks, whatever Claude itself is running", () => {
    const waiting = run("a", "sleep 45");
    const create = asks("Do you want to create prices.js?", "Create file · from the general-purpose agent", "src/prices.js");
    expect(stepAsked([waiting], create)).toBeUndefined();
    const build = run("b", "npm run build");
    const helper = asks("Do you want to proceed?", "Bash command · from the code-reviewer agent", "npm run build -- --all");
    expect(stepAsked([build], helper)).toBeUndefined();
  });

  it("is never a command or a file the question doesn't name", () => {
    expect(stepAsked([run("a", "sleep 45")], asks("Do you want to create prices.js?"))).toBeUndefined();
    expect(stepAsked([run("a", "sleep 45")], asks("Do you want to proceed?", "Tool use", "save_note"))).toBeUndefined();
    const search = tool("s", { what: "read", verb: "Searching", subject: "total" });
    const edit = tool("e", { path: "/repo/src/cart.js", subject: "cart.js" });
    const change = asks("Do you want to make this edit to cart.js?", "Edit file", "src/cart.js", "1 +  return total;");
    expect(stepAsked([search, edit], change)?.id).toBe("e");
    expect(stepAsked([search], change)).toBeUndefined();
  });

  it("is the closest of several alike, not the first", () => {
    const fetch = (id: string, url: string) => tool(id, { what: "read", verb: "Fetching", subject: url });
    const pages = [fetch("a", "https://example.com/docs"), fetch("b", "https://example.com/docs/private")];
    const ask = (url: string) => asks("Do you want to allow Claude to fetch this content?", "Fetch", `url: ${url}`);
    expect(stepAsked(pages, ask("https://example.com/docs/private"))?.id).toBe("b");
    expect(stepAsked(pages, ask("https://example.com/docs"))?.id).toBe("a");
    const start = `cd /repo/packages/${"storefront-".repeat(6)} && npm run `;
    const alike = [run("a", `${start}lint`), run("b", `${start}publish`)];
    expect(stepAsked(alike, asks("Do you want to proceed?", "Bash command", `${start}publish`))?.id).toBe("b");
  });

  it("knows a long command by its end once its start is folded away", () => {
    const long = `node -e "${"console.log(1);".repeat(20)}" && npm run publish -- --tag=${"x".repeat(50)}`;
    const folded = { ...asks("Do you want to proceed?", long.slice(-90)), folded: 12 };
    expect(stepAsked([run("a", long)], folded)?.id).toBe("a");
  });

  it("is none for the agent's own question, nor a sub-agent sent off, whose questions are its calls'", () => {
    const asking = tool("q", { what: "other", verb: "Asking", subject: "Which date format?" });
    expect(stepAsked(askedSteps([prompt("p"), asking]), asks("Which date format?"))).toBeUndefined();
    const sent = tool("s", { what: "other", verb: "Running agent", subject: "Fetch the heading", agent: {} });
    expect(askedSteps([prompt("p"), sent])).toEqual([]);
  });
});

describe("askTitle", () => {
  it("names what the step wants and its target", () => {
    expect(askTitle("Claude", tool("a"))).toBe("Claude wants to edit deploy.yml");
    expect(askTitle("Codex", tool("a", { what: "run", verb: "Running", subject: "npm test" }))).toBe(
      "Codex wants to run a command",
    );
    expect(askTitle("Claude", tool("a", { what: "other", verb: "Asking" }))).toBeNull();
    expect(askTitle("Claude", undefined)).toBeNull();
  });
});

describe("diffCounts", () => {
  it("counts a diff's added and removed lines", () => {
    const diff = { style: "diff" as const, text: "@@ -3,1 +3,2 @@\n-a\n+b\n+c" };
    expect(diffCounts([{ style: "code", label: "File", text: "a.ts" }, diff])).toEqual({ added: 2, removed: 1 });
    expect(diffCounts([])).toBeNull();
  });
});

describe("optionText", () => {
  const option = (label: string, typed = false) => ({ key: "1", label, description: "", selected: false, typed });

  it("lifts the agent's recommendation off the label", () => {
    expect(optionText(option("Yes, hide it elsewhere (Recommended)"))).toEqual({
      label: "Yes, hide it elsewhere",
      recommended: true,
    });
    expect(optionText(option("Show it everywhere"))).toEqual({ label: "Show it everywhere", recommended: false });
    expect(optionText(option("(Recommended)"))).toEqual({ label: "(Recommended)", recommended: false });
  });

  it("words the CLI's free-text option as a choice", () => {
    expect(optionText(option("Type something.", true)).label).toBe("Something else");
    expect(optionText(option("Chat about this", true)).label).toBe("Chat about this");
    expect(optionText(option("Type something.")).label).toBe("Type something.");
  });
});
