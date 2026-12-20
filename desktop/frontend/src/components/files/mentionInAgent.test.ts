import { describe, expect, it, vi } from "vitest";

vi.mock("../../store/app", () => ({ useAppStore: { getState: () => ({ focusProjectTerminal: vi.fn() }) } }));
vi.mock("../../store/composer", () => ({ useComposerStore: { getState: () => ({ setOpen: vi.fn() }) } }));

import { rememberedChips } from "../../store/composerChipMemory";
import { loadComposerDraft } from "../../store/composerDrafts";
import { mentionInAgent } from "./mentionInAgent";

describe("mentionInAgent", () => {
  it("writes the path in the tab's agent's form and remembers the chip for it", () => {
    mentionInAgent("web", { id: "pty-1", label: "Claude", emoji: "", historyKey: "key-1", agent: "claude" }, "docs/my file.txt");
    expect(loadComposerDraft("pty-1")?.tabs[0].text.trim()).toBe('@"docs/my file.txt"');
    expect(rememberedChips("pty-1").get('@"docs/my file.txt"')).toMatchObject({ kind: "file", label: "my file.txt" });
  });
});
