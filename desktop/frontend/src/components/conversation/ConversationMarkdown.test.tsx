// @vitest-environment happy-dom
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnswerPath } from "./answerPaths";
import { ConversationAnswer } from "./ConversationAnswer";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
const openPath = vi.fn<(path: AnswerPath) => void>();
const files = new Set<string>();

const scope: ConversationScope = {
  scroller: { current: null },
  openFile: vi.fn(),
  openDiff: vi.fn(),
  relative: (path) => path,
  resolve: (path) => path,
  openPath,
  isFile: async ({ raw }) => files.has(raw),
  reviewChanges: vi.fn(),
  send: vi.fn(() => true),
  showTerminal: vi.fn(),
  quote: vi.fn(),
  edit: vi.fn(),
  composer: () => null,
  projectName: "app",
  session: { provider: "claude", sessionId: "s" },
  drafts: new Map(),
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  openPath.mockClear();
  files.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render(node: ReactNode) {
  await act(async () =>
    root.render(<ConversationScopeContext.Provider value={scope}>{node}</ConversationScopeContext.Provider>),
  );
}

const show = (text: string) => render(<ConversationMarkdown text={text} />);

const links = () => [...container.querySelectorAll("a")].map((a) => a.textContent);

function click(text: string) {
  const link = [...container.querySelectorAll("a")].find((a) => a.textContent === text);
  if (!link) throw new Error(`no link ${text}`);
  act(() => link.click());
}

describe("ConversationMarkdown", () => {
  it("leaves the ~ of a range as written, and crosses out only ~~words~~", async () => {
    await show("Takes 5~10 min and 20~30 MB, ~~not an hour~~.");
    expect(container.textContent).toContain("Takes 5~10 min and 20~30 MB, not an hour.");
    expect([...container.querySelectorAll("del")].map((el) => el.textContent)).toEqual(["not an hour"]);
    await render(<ConversationAnswer text="Takes 5~10 min and 20~30 MB." reply />);
    expect(container.querySelector("del")).toBeNull();
  });

  it("opens a path in a code span", async () => {
    await show("The story is in `/Users/me/stories/krepysh_hy.mp3`.");
    click("/Users/me/stories/krepysh_hy.mp3");
    expect(openPath).toHaveBeenCalledWith({ raw: "/Users/me/stories/krepysh_hy.mp3", line: 0, col: 0, bare: false });
  });

  it("opens paths in prose and bold, with their line", async () => {
    await show("Fixed src/app/page.tsx:42 and **~/notes/todo.md**.");
    expect(links()).toEqual(["src/app/page.tsx:42", "~/notes/todo.md"]);
    click("src/app/page.tsx:42");
    expect(openPath).toHaveBeenCalledWith({ raw: "src/app/page.tsx", line: 42, col: 0, bare: false });
  });

  it("opens a link to a file instead of browsing to it", async () => {
    await show("See [page.tsx](/Users/me/app/src/page.tsx:9).");
    click("page.tsx");
    expect(openPath).toHaveBeenCalledWith({ raw: "/Users/me/app/src/page.tsx", line: 9, col: 0, bare: false });
  });

  it("links a picture on the agent's disk by its words, and shows one on the web", async () => {
    await show("Here:\n\n![Cart page](shots/cart.png)\n\n![](/tmp/my%20cart.png)");
    expect(container.querySelector("img")).toBeNull();
    expect(links()).toEqual(["Cart page", "my cart.png"]);
    click("Cart page");
    expect(openPath).toHaveBeenCalledWith({ raw: "shots/cart.png", line: 0, col: 0, bare: false });

    await show("[![Cart](shots/cart.png)](https://shop.test)");
    expect(container.querySelector("img")).toBeNull();
    expect(links()).toEqual(["Cart"]);

    await show("![Badge](https://img.test/badge.svg)");
    const badge = container.querySelector("img");
    expect(badge?.getAttribute("src")).toBe("https://img.test/badge.svg");
    await act(async () => badge!.dispatchEvent(new Event("error")));
    expect(container.querySelector("img")).toBeNull();
    expect(links()).toEqual(["Badge"]);
  });

  it("links a bare name only when the project has the file", async () => {
    files.add("FileViewer.tsx");
    await show("Changed `FileViewer.tsx` on Node.js.");
    expect(links()).toEqual(["FileViewer.tsx"]);
  });

  it("links a span with spaces as one path once it's a file", async () => {
    files.add("~/Library/Application Support/Code/settings.json");
    await show("`~/Library/Application Support/Code/settings.json` and `/usr/bin/env python3 run.py`");
    expect(links()).toEqual(["~/Library/Application Support/Code/settings.json"]);
  });

  it("opens a path in a code block", async () => {
    await show("Run:\n\n```text\n! git commit -F /private/tmp/s/pr200-commit.txt\n! git push\n```");
    expect(links()).toEqual(["/private/tmp/s/pr200-commit.txt"]);
    expect(container.querySelector("pre a")?.className).not.toContain("accent-blue");
    click("/private/tmp/s/pr200-commit.txt");
    expect(openPath).toHaveBeenCalledWith({ raw: "/private/tmp/s/pr200-commit.txt", line: 0, col: 0, bare: false });
    expect(container.querySelector("pre")?.textContent).toBe(
      "! git commit -F /private/tmp/s/pr200-commit.txt\n! git push",
    );
  });

  it("links a bare name in a shell block once it's a file, but not in code", async () => {
    files.add("package.json");
    await show("```sh\ncat package.json\n```\n\n```js\nconst pkg = require('package.json');\n```");
    expect(links()).toEqual(["package.json"]);
    expect(container.querySelectorAll("pre")[0].contains(container.querySelector("a"))).toBe(true);
  });

  it("keeps a URL in a code block a web link", async () => {
    await show("```\ncurl https://example.com/a/b.json -o out/b.json\n```");
    expect(links()).toEqual(["https://example.com/a/b.json", "out/b.json"]);
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://example.com/a/b.json");
  });

  it("keeps a URL in a code span a web link", async () => {
    await show("`https://example.com/a/b.js`");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://example.com/a/b.js");
    expect(openPath).not.toHaveBeenCalled();
  });
});

describe("ConversationAnswer", () => {
  it("opens a path in the turn's reply", async () => {
    await render(<ConversationAnswer text="**Audio:** `/Users/me/stories/bibo_hy.mp3`" reply />);
    click("/Users/me/stories/bibo_hy.mp3");
    expect(openPath).toHaveBeenCalledWith({ raw: "/Users/me/stories/bibo_hy.mp3", line: 0, col: 0, bare: false });
  });
});

describe("follow-ups", () => {
  const asks = () => [...container.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));

  it("offers to ask for each next step a reply ends on", async () => {
    const edit = vi.mocked(scope.edit);
    edit.mockClear();
    await render(
      <ConversationAnswer
        text={"Done.\n\nNext steps you could take:\n\n- Add a test for `refresh()`\n- Run the **e2e** suite"}
        reply
      />,
    );
    expect(asks()).toContain("Ask: Add a test for `refresh()`");
    expect(container.querySelector("li")!.className).not.toContain("list-none");
    expect(asks()).toContain("Ask: Run the e2e suite");
    const ask = [...container.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Ask: Run the e2e suite")!;
    act(() => ask.click());
    expect(edit).toHaveBeenCalledWith("Run the e2e suite");
  });

  it("draws a next step that's a task as its checkbox, with no bullet under it", async () => {
    await render(<ConversationAnswer text={"Done.\n\nNext steps:\n\n- [ ] Add a test\n- [x] Rename it"} reply />);
    expect(asks().filter((a) => a?.startsWith("Ask:"))).toEqual(["Ask: Add a test", "Ask: Rename it"]);
    const items = [...container.querySelectorAll("li")];
    expect(items.map((li) => [li.querySelectorAll("input").length, li.className.includes("list-none")])).toEqual([
      [1, true],
      [1, true],
    ]);
  });

  it("takes a list before a closing question that offers it", async () => {
    await render(<ConversationAnswer text={"Done.\n\n- Split the module\n- Rename it\n\nWant me to do either?"} reply />);
    expect(asks().filter((a) => a?.startsWith("Ask:"))).toEqual(["Ask: Split the module", "Ask: Rename it"]);
  });

  it("leaves a list of what was done before a question about something else", async () => {
    await render(
      <ConversationAnswer
        text={"Discounts work now.\n\n- `src/products.js` takes a `discount`\n- `src/discount.js` lists the sales\n\nShould I show it in the cart too?"}
        reply
      />,
    );
    expect(asks().some((a) => a?.startsWith("Ask:"))).toBe(false);
    await render(<ConversationAnswer text={"Done.\n\n- Split the module\n- Rename it\n\nShould I do any of these?"} reply />);
    expect(asks().filter((a) => a?.startsWith("Ask:"))).toEqual(["Ask: Split the module", "Ask: Rename it"]);
  });

  it("leaves a list of what was done, a list mid-reply, and words that aren't a reply", async () => {
    await render(<ConversationAnswer text={"Changed:\n\n- auth.ts\n- session.ts"} reply />);
    expect(asks().some((a) => a?.startsWith("Ask:"))).toBe(false);
    await render(<ConversationAnswer text={"Next steps:\n\n- One\n\nThat's all for now."} reply />);
    expect(asks().some((a) => a?.startsWith("Ask:"))).toBe(false);
    await render(<ConversationAnswer text={"Next steps:\n\n- One"} />);
    expect(asks().some((a) => a?.startsWith("Ask:"))).toBe(false);
  });
});
