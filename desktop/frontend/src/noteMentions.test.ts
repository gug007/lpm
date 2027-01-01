// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("./components/InteractivePane", () => ({ captureInteractivePaneLog: vi.fn(), captureLastCommand: vi.fn() }));

import { findChips } from "./components/composerChips";
import { noteBlock } from "./components/composerChipCapture";
import { noteMentionItem, noteName, notesWith, type MentionNote } from "./noteMentions";

const note = (id: string, text: string, ts = 0): MentionNote => ({ id, chatTitle: "General", ts, text });
const billing = note("n1", "Before the billing release:\n- run `npm run migrate`\n- **then** deploy", 5);

describe("notes in the @ list", () => {
  it("lists a note by its start, with its chat", () => {
    expect(noteMentionItem(billing)).toMatchObject({
      kind: "note",
      label: "Before the billing release: run npm run migrate then deploy",
      detail: "General",
    });
  });

  it("finds the notes with every word, newest first, each once, and no deleted one", () => {
    const notes = [billing, note("n2", "Billing keys are in 1Password", 9), note("n3", "Standup", 10), { ...billing }];
    const ids = (frag: string, deleted: string[] = []) => notesWith(frag, notes, new Set(deleted)).map((n) => n.id);
    expect(ids("bill")).toEqual(["n2", "n1"]);
    expect(ids("bill", ["n2"])).toEqual(["n1"]);
    expect(ids("migrate")).toEqual(["n1"]);
  });

  it("goes into the prompt whole, as a chip named after its first words", () => {
    const text = `Do the steps in ${noteBlock(noteMentionItem(billing))}`;
    expect(text).toBe(`Do the steps in Project note:\n\`\`\`\n${billing.text}\n\`\`\`\n`);
    const [chip, ...more] = findChips(text, { projects: new Map(), saved: new Map() });
    expect(more).toEqual([]);
    expect(chip.spec).toEqual({ kind: "note", label: "Before the billing…" });
    expect(text.slice(chip.start, chip.end)).toBe(noteBlock(noteMentionItem(billing)));
  });

  it("keeps a note's own code block inside", () => {
    const withCode = note("n", "Run\n```sh\nls\n```");
    expect(findChips(noteBlock(noteMentionItem(withCode)), { projects: new Map(), saved: new Map() })[0].spec.label).toBe("Run");
    expect(noteName("`a b`")).toBe("a b");
    expect(noteName("Use the staging key for every payment test")).toBe("Use the staging key…");
  });
});
