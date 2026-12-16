// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CodeFile } from "./codeBlockInfo";
import { useSettingsStore } from "../store/settings";
import { CodeOpenContext, CodeRevealContext, CodeRunContext, shellCommand } from "./codeRun";
import { MessageMarkdown } from "./MessageMarkdown";

const writeText = vi.hoisted(() => vi.fn(async (_text: string) => {}));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../../bridge/commands", async (actual) => ({
  ...(await actual<typeof import("../../bridge/commands")>()),
  SetClipboardText: writeText,
  LoadSettings: vi.fn(async () => ({})),
  SaveSettings: vi.fn(async () => {}),
}));
vi.mock("../highlight", () => ({
  ensureLang: vi.fn(async () => false),
  tokenizeLines: vi.fn(async () => []),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const show = (
  text: string,
  run: ((command: string) => void) | null = null,
  { open = null, reveal = false }: { open?: ((file: CodeFile) => void) | null; reveal?: boolean } = {},
) =>
  act(async () =>
    root.render(
      <CodeRunContext.Provider value={run}>
        <CodeOpenContext.Provider value={open}>
          <CodeRevealContext.Provider value={reveal}>
            <MessageMarkdown text={text} />
          </CodeRevealContext.Provider>
        </CodeOpenContext.Provider>
      </CodeRunContext.Provider>,
    ),
  );
const header = () => host.querySelector(".font-mono.text-\\[11\\.5px\\]")?.textContent ?? "";
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);

beforeEach(() => {
  writeText.mockClear();
  useSettingsStore.setState({ codeWrap: undefined });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("CodeBlockHeader", () => {
  it("heads a block with no language as text, its Copy always in sight", async () => {
    await show("```\nThanks for the report.\n```");
    expect(header()).toContain("text");
    const copy = button("Copy")!;
    expect(copy.className).not.toContain("opacity-0");
    await act(async () => copy.click());
    expect(writeText).toHaveBeenCalledWith("Thanks for the report.");
    expect(button("Copied")).toBeDefined();
  });

  it("offers a shell block to a new terminal, typed but not run, where a project is at hand", async () => {
    const run = vi.fn();
    await show("```console\n$ npm test\n> 12 passed\n```", run);
    await act(async () => button("Run in terminal")!.click());
    expect(run).toHaveBeenCalledWith("npm test");
    await act(async () => button("Copy")!.click());
    expect(writeText).toHaveBeenCalledWith("$ npm test\n> 12 passed");
  });

  it("offers no run for other code, or with no project", async () => {
    await show("```ts\nconst a = 1;\n```", vi.fn());
    expect(button("Run in terminal")).toBeUndefined();
    await show("```bash\nnpm test\n```");
    expect(button("Run in terminal")).toBeUndefined();
    expect(button("Copy")).toBeDefined();
  });

  it("offers a command left without a language, as an agent often leaves it", async () => {
    const run = vi.fn();
    const command = "pnpm db:apply packages/db/drizzle/0193_new_words.sql";
    for (const fence of ["```", "```text"]) {
      await show(`${fence}\n${command}\n\`\`\``, run);
      await act(async () => button("Run in terminal")!.click());
      expect(run).toHaveBeenLastCalledWith(command);
    }
    await show("```\nThanks for the report.\n```", run);
    expect(button("Run in terminal")).toBeUndefined();
    await show('```text title="notes.txt"\nnpm test\n```', run);
    expect(button("Run in terminal")).toBeUndefined();
  });

  it("names the file a fence gives, and opens it at its line where it can", async () => {
    const open = vi.fn();
    await show("```ts:src/auth/session.ts:40\nconst a = 1;\n```", null, { open });
    expect(header()).toContain("ts");
    expect(header()).toContain("src/auth/session.ts:40");
    await act(async () => button("Open")!.click());
    expect(open).toHaveBeenCalledWith({ raw: "src/auth/session.ts", line: 40, col: 0 });
    await show('```ts title="src/a.ts"\nconst a = 1;\n```');
    expect(header()).toContain("src/a.ts");
    expect(button("Open")).toBeUndefined();
  });

  it("folds a long block behind its line count, and shows it whole while Find looks", async () => {
    const long = Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n");
    await show(`\`\`\`ts\n${long}\n\`\`\``);
    expect(host.querySelector("pre")!.className).toContain("max-h-");
    await act(async () => button("Show all 30 lines")!.click());
    expect(host.querySelector("pre")!.className).not.toContain("max-h-");
    expect(button("Show less")).toBeDefined();
    await show(`\`\`\`ts\n${long}\n\`\`\``, null, { reveal: true });
    expect(button("Show less")).toBeUndefined();
    expect(host.querySelector("pre")!.className).not.toContain("max-h-");
    await show("```ts\nconst a = 1;\n```");
    expect(button("Show all 1 lines")).toBeUndefined();
  });

  it("offers Wrap to code with a long line, and wraps every block once picked", async () => {
    const long = `throw new HttpError(401, "missing signature header for this webhook");`;
    await show(`\`\`\`ts\nconst a = 1;\n${long}\n\`\`\`\n\n\`\`\`ts\nconst b = 2;\n\`\`\``);
    const [first, second] = host.querySelectorAll("pre");
    expect(first.className).toContain("overflow-x-auto");
    expect(host.querySelectorAll('button[aria-pressed="false"]')).toHaveLength(1);
    await act(async () => button("Wrap")!.click());
    expect(useSettingsStore.getState().codeWrap).toBe(true);
    expect(button("Wrap")!.getAttribute("aria-pressed")).toBe("true");
    expect(first.className).toContain("whitespace-pre-wrap");
    expect(second.className).toContain("whitespace-pre-wrap");
    await act(async () => button("Wrap")!.click());
    expect(useSettingsStore.getState().codeWrap).toBeUndefined();
    expect(first.className).toContain("overflow-x-auto");
  });

  it("offers no Wrap to words, which wrap already", async () => {
    await show(`\`\`\`markdown\n${"A sentence that runs on well past forty characters. ".repeat(2)}\n\`\`\``);
    expect(button("Wrap")).toBeUndefined();
  });
});

describe("shellCommand", () => {
  it("keeps a script as it is", () => {
    expect(shellCommand("cd web\nnpm install\n")).toBe("cd web\nnpm install");
  });

  it("takes a session's commands without their prompts or output, keeping continued lines", () => {
    const session = "$ git status\nOn branch main\n$ docker run \\\n    -p 80:80 nginx\nUnable to find image";
    expect(shellCommand(session)).toBe("git status\ndocker run \\\n    -p 80:80 nginx");
  });
});
