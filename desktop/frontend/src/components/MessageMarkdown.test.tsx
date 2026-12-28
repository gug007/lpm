// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BrowserOpenURL } from "../../bridge/runtime";
import { pageSpeech } from "../tts/pageSpeech";
import { WRITTEN_PLUGINS } from "./markdownPlugins";
import { MessageMarkdown } from "./MessageMarkdown";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../highlight", () => ({
  ensureLang: vi.fn(async () => false),
  tokenizeLines: vi.fn(async () => []),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const draft =
  "Load balancing across both servers has been on since Nov 7. If a name has several addresses, visitors are spread across all of them.";

const show = (text: string) => act(async () => root.render(<MessageMarkdown text={text} />));
const pre = () => host.querySelector("pre")!;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("MessageMarkdown", () => {
  it("draws a task list item as its checkbox alone, in the bullet's place", async () => {
    await show("- [x] Grind the beans\n- [ ] Heat the water\n- Plain item");
    const items = [...host.querySelectorAll("li")];
    const boxes = items.map((li) => li.querySelector<HTMLInputElement>("input[type=checkbox]"));
    expect(items.map((li) => li.className.includes("list-none"))).toEqual([true, true, false]);
    expect(boxes.map((box) => box?.checked)).toEqual([true, false, undefined]);
    expect(boxes[0]!.className).toContain("me-[5px]");
    expect(items[0].textContent).toBe(" Grind the beans");
  });

  it("leaves a link with nowhere safe to go as its words", async () => {
    await show("[open it](vscode://file/a.ts), [run](javascript:alert(1)), [soon]() and [docs](https://lpm.cx/docs)");
    expect([...host.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["https://lpm.cx/docs"]);
    expect(host.textContent).toBe("open it, run, soon and docs");
  });

  it("wraps a block of plain text, such as a drafted reply, instead of scrolling it sideways", async () => {
    await show(`Draft reply to the customer:\n\n\`\`\`\n${draft}\n\`\`\``);
    expect(pre().className).toContain("whitespace-pre-wrap");
    expect(pre().className).not.toContain("overflow-x-auto");
    expect(pre().textContent).toBe(draft);
  });

  it("reads a block of plain text aloud, a line at a time, but not code", async () => {
    await show(
      "Short clips\n\n```text\n/explaincast Bitcoin in 30 seconds --vertical\nWhat happens next\n```\n\n" +
        "```\nNo language either\n```\n\n```bash\nnpm test\n```\n\nTip: say who it's for.",
    );
    expect(pageSpeech(host).text).toBe(
      "Short clips\n/explaincast Bitcoin in 30 seconds --vertical\nWhat happens next\nNo language either\nTip: say who it's for.",
    );
  });

  it("keeps code on its own lines, scrolling sideways", async () => {
    await show("```ts\nconst servers = [\"10.0.0.12\", \"10.0.0.31\"];\n```");
    expect(pre().className).toContain("overflow-x-auto");
    expect(pre().className).not.toContain("whitespace-pre-wrap");
  });

  it("goes on counting the steps a code block splits", async () => {
    await show("1. Install:\n\n```bash\nnpm install\n```\n\n2. Start:\n\n```bash\nnpm run dev\n```\n\n3. Open it.");
    expect([...host.querySelectorAll("ol")].map((ol) => ol.start)).toEqual([1, 2, 3]);
  });

  it("draws a hard break as one line break", async () => {
    await show("**Name:** Ada  \n**Total:** $75\\\n**Status:** paid");
    const p = host.querySelector("p")!;
    expect(p.querySelectorAll("br")).toHaveLength(2);
    expect(p.textContent).toBe("Name: AdaTotal: $75Status: paid");
  });

  it("keeps a soft line break as it was written", async () => {
    await show("one\ntwo");
    expect(host.querySelector("p")!.textContent).toBe("one\ntwo");
  });

  it("lines a table's columns up as they were asked for", async () => {
    await show("| Item | Qty | Price |\n|---|:---:|---:|\n| Beans | 2 | $28 |");
    const aligned = (tag: string) => [...host.querySelectorAll<HTMLElement>(tag)].map((cell) => cell.style.textAlign);
    expect(aligned("th")).toEqual(["", "center", "right"]);
    expect(aligned("td")).toEqual(["", "center", "right"]);
  });

  it("sets small headings apart from the text", async () => {
    await show("#### Four\n\n##### Five\n\n###### Six");
    const headings = [...host.querySelectorAll("h4, h5, h6")];
    expect(headings.map((h) => h.className.includes("font-semibold"))).toEqual([true, true, true]);
  });

  it("crosses out words between single tildes in what a person wrote, not in an agent's", async () => {
    const text = "Takes 5~10 min and 20~30 MB.";
    await show(text);
    expect(host.querySelector("del")).toBeNull();
    await act(async () => root.render(<MessageMarkdown text={text} remarkPlugins={WRITTEN_PLUGINS} />));
    expect(host.querySelector("del")?.textContent).toBe("10 min and 20");
  });

  it("goes to a footnote in its own message and back", async () => {
    const text = "Prices include tax[^1].\n\n[^1]: At 20%.";
    await act(async () =>
      root.render(
        <>
          <MessageMarkdown text={text} />
          <MessageMarkdown text={text} />
        </>,
      ),
    );
    const wentTo: Element[] = [];
    Element.prototype.scrollIntoView = function () {
      wentTo.push(this);
    };
    const own = host.querySelectorAll(".markdown-body")[1];
    const there = own.querySelector<HTMLAnchorElement>("a[data-footnote-ref]")!;
    const back = own.querySelector<HTMLAnchorElement>("a[data-footnote-backref]")!;
    expect(there.hasAttribute("node")).toBe(false);
    act(() => there.click());
    act(() => back.click());
    expect(wentTo).toEqual([own.querySelector("li"), there]);
    expect(BrowserOpenURL).not.toHaveBeenCalled();
  });
});
