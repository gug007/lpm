// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CodeRunContext, shellCommand } from "./codeRun";
import { MessageMarkdown } from "./MessageMarkdown";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../highlight", () => ({
  ensureLang: vi.fn(async () => false),
  tokenizeLines: vi.fn(async () => []),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const writeText = vi.fn(async () => {});

const show = (text: string, run: ((command: string) => void) | null = null) =>
  act(async () =>
    root.render(
      <CodeRunContext.Provider value={run}>
        <MessageMarkdown text={text} />
      </CodeRunContext.Provider>,
    ),
  );
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);

beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  writeText.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("CodeBlockActions", () => {
  it("copies a block with no language from its corner", async () => {
    await show("```\nThanks for the report.\n```");
    const copy = button("Copy")!;
    expect(copy.className).toContain("group-hover:opacity-100");
    expect(copy.className).toContain("focus-visible:opacity-100");
    await act(async () => copy.click());
    expect(writeText).toHaveBeenCalledWith("Thanks for the report.");
    expect(button("Copied")).toBeDefined();
  });

  it("offers a shell block to a new terminal, typed but not run, where a project is at hand", async () => {
    const run = vi.fn();
    await show("```console\n$ npm test\n> 12 passed\n```", run);
    await act(async () => button("run in terminal")!.click());
    expect(run).toHaveBeenCalledWith("npm test");
    await act(async () => button("copy")!.click());
    expect(writeText).toHaveBeenCalledWith("$ npm test\n> 12 passed");
  });

  it("offers no run for other code, or with no project", async () => {
    await show("```ts\nconst a = 1;\n```", vi.fn());
    expect(button("run in terminal")).toBeUndefined();
    await show("```bash\nnpm test\n```");
    expect(button("run in terminal")).toBeUndefined();
    expect(button("copy")).toBeDefined();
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
