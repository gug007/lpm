// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  GitChangedFiles: vi.fn(),
  GitCommit: vi.fn(),
  GitAmendCommit: vi.fn(),
  GitCommitChecked: vi.fn(),
  GitPush: vi.fn(),
  GitDiscardFiles: vi.fn(),
}));
const tree = vi.hoisted(() => ({
  props: {} as {
    onDiscardFile: (path: string) => void;
    onDiscardFolder: (folder: { name: string; paths: string[] }) => void;
  },
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), loading: vi.fn() }));

vi.mock("../../bridge/commands", () =>
  new Proxy(commands as Record<string, unknown>, {
    has: () => true,
    get: (t, prop: string) =>
      prop === "then" ? undefined : (t[prop] ?? vi.fn(() => Promise.resolve(null))),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy(
    {},
    {
      has: () => true,
      get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
    },
  ));
vi.mock("../notifications/toast", () => ({ toast }));
vi.mock("../hooks/useAIPicker", () => ({ useAIPicker: () => ({ anyAvailable: false }) }));
vi.mock("../hooks/useAIGeneration", () => ({
  isCanceledError: () => false,
  useAIGeneration: () => ({ generating: false, run: vi.fn(), cancel: vi.fn() }),
}));
vi.mock("../hooks/useCommitSplit", () => ({
  useCommitSplit: () => ({ groups: null, busy: false, setGroups: vi.fn(), plan: vi.fn() }),
}));
vi.mock("../hooks/useSecretCheck", () => ({
  useSecretCheck: () => ({ checking: false, findings: [], guard: () => Promise.resolve(true) }),
}));
vi.mock("../hooks/useSelectedLineCounts", () => ({
  useSelectedLineCounts: () => ({ selected: null, byPath: new Map() }),
}));
vi.mock("./ChangedFilesTree", () => ({
  ChangedFilesTree: (props: typeof tree.props) => {
    tree.props = props;
    return null;
  },
  TriStateCheckbox: () => null,
  checkState: () => "all",
}));

import { CommitModal } from "./CommitModal";
import { enterHint } from "../shortcutHints";
import type { HistoryCommit } from "../gitHistory";

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const onCommitted = vi.fn();

const button = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label || b.firstElementChild?.textContent === label,
  )!;

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function write(message: string) {
  await act(async () => {
    root.render(
      <CommitModal open projectName="blog" projectPath="/blog" onClose={onClose} onCommitted={onCommitted} />,
    );
  });
  await settle();
  const box = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, message);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function commitAndPush() {
  await write("Update readme");
  const commit = button("Commit");
  await act(async () => (commit.nextElementSibling as HTMLButtonElement).click());
  await act(async () => button("Commit and Push").click());
  await settle();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  commands.GitChangedFiles.mockResolvedValue([{ path: "README.md", status: "modified", staged: false }]);
  commands.GitCommitChecked.mockResolvedValue(null);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Commit and Push", () => {
  it("says the commit landed when only the push fails", async () => {
    commands.GitPush.mockRejectedValue("fatal: 'origin' does not appear to be a git repository");
    await commitAndPush();

    expect(commands.GitCommitChecked).toHaveBeenCalledWith("/blog", "Update readme", ["README.md"], null, false);
    expect(toast.error).toHaveBeenCalledWith(
      "Committed, but not pushed",
      expect.objectContaining({
        description: "'origin' does not appear to be a git repository",
        details: "fatal: 'origin' does not appear to be a git repository",
        retry: expect.any(Function),
      }),
    );
    expect(onCommitted).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("keeps the dialog open when the commit itself fails", async () => {
    commands.GitCommitChecked.mockRejectedValue("nothing to commit");
    await commitAndPush();

    expect(commands.GitPush).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Commit & push failed: nothing to commit");
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("the keys", () => {
  const press = async (keys: KeyboardEventInit) => {
    await act(async () => {
      document
        .querySelector("textarea")!
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...keys }));
    });
    await settle();
  };

  it("commit from the message, and push too with Shift", async () => {
    commands.GitPush.mockResolvedValue("");
    await write("Update readme");
    await press({ shiftKey: true });
    expect(commands.GitCommitChecked).not.toHaveBeenCalled();
    await press({ metaKey: true });
    expect(commands.GitCommitChecked).toHaveBeenCalledTimes(1);
    expect(commands.GitPush).not.toHaveBeenCalled();
    await press({ ctrlKey: true, shiftKey: true });
    expect(commands.GitCommitChecked).toHaveBeenCalledTimes(2);
    expect(commands.GitPush).toHaveBeenCalledTimes(1);
  });

  it("are on the menu rows, not in the corner", async () => {
    await write("Update readme");
    expect(document.querySelector("kbd")).toBeNull();
    await act(async () => (button("Commit").nextElementSibling as HTMLButtonElement).click());
    const rows = [...document.querySelectorAll("button")].map((b) => b.textContent);
    expect(rows).toContain(`Commit${enterHint({ meta: true })}`);
    expect(rows).toContain(`Commit and Push${enterHint({ meta: true, shift: true })}`);
  });
});

const headCommit = (hash: string, subject: string): HistoryCommit => ({
  hash,
  short: hash.slice(0, 7),
  subject,
  body: "",
  author: "Ana",
  email: "ana@example.com",
  time: 0,
  parents: 1,
  parentHashes: ["p"],
  refs: [],
  coAuthors: [],
  unpushed: true,
});

describe("Amend last commit", () => {
  it("amends the commit it was turned on for, even after a new one lands", async () => {
    const render = (last: HistoryCommit) =>
      act(async () => {
        root.render(
          <CommitModal
            open
            projectName="blog"
            projectPath="/blog"
            onClose={onClose}
            onCommitted={onCommitted}
            lastCommit={last}
          />,
        );
      });
    await render(headCommit("a".repeat(40), "Fix A"));
    await settle();
    const toggle = [...document.querySelectorAll("label")]
      .find((l) => l.textContent?.includes("Amend last commit"))!
      .querySelector("input")!;
    await act(async () => toggle.click());

    await render(headCommit("b".repeat(40), "Add B"));
    await settle();
    await act(async () => button("Amend").click());
    await settle();

    expect(commands.GitCommitChecked).toHaveBeenCalledWith("/blog", "Fix A", ["README.md"], "a".repeat(40), false);
  });
});

describe("Discard", () => {
  beforeEach(async () => {
    commands.GitChangedFiles.mockResolvedValue([
      { path: "src/lib/billing.ts", status: "modified", staged: false },
      { path: "src/lib/stripe.ts", status: "untracked", staged: false },
    ]);
    commands.GitDiscardFiles.mockResolvedValue("");
    await act(async () => {
      root.render(
        <CommitModal open projectName="blog" projectPath="/blog" onClose={onClose} onCommitted={onCommitted} />,
      );
    });
    await settle();
  });

  it("says a new file will be deleted, before and after", async () => {
    act(() => tree.props.onDiscardFile("src/lib/stripe.ts"));
    expect(document.body.textContent).toContain("Delete stripe.ts?");
    expect(document.body.textContent).toContain("src/lib/stripe.ts is a new file, so discarding it deletes it.");
    await act(async () => button("Delete file").click());
    await settle();

    expect(commands.GitDiscardFiles).toHaveBeenCalledWith("/blog", ["src/lib/stripe.ts"]);
    expect(toast.success).toHaveBeenCalledWith("Deleted src/lib/stripe.ts");
  });

  it("counts a folder's new files", () => {
    act(() => tree.props.onDiscardFolder({ name: "src/lib", paths: ["src/lib/billing.ts", "src/lib/stripe.ts"] }));
    expect(document.body.textContent).toContain("1 of them is new and will be deleted.");
    expect(button("Discard")).toBeTruthy();
  });
});
