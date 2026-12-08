// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CodeRevealContext } from "../codeRun";
import { MessageMarkdown } from "../MessageMarkdown";

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  render: vi.fn(async (id: string, code: string, _bench?: Element) => {
    if (code.includes("broken")) throw new Error("Parse error");
    return { svg: `<svg id="${id}" viewBox="0 0 200 100" style="max-width: 200px"><text>Hi<br></text></svg>` };
  }),
}));
vi.mock("mermaid", () => ({ default: mermaid }));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../../highlight", () => ({ ensureLang: vi.fn(async () => false), tokenizeLines: vi.fn(async () => []) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const fence = (code: string, lang = "mermaid") => `\`\`\`${lang}\n${code}\n\`\`\``;
const show = (text: string, reveal = false) =>
  act(async () =>
    root.render(
      <CodeRevealContext.Provider value={reveal}>
        <MessageMarkdown text={text} />
      </CodeRevealContext.Provider>,
    ),
  );
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 250))));
const image = () => host.querySelector<HTMLImageElement>('img[alt="Diagram"]');
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name);

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

describe("a diagram", () => {
  it("is drawn, as a picture, with a switch to its code", async () => {
    await show(fence("graph TD; A-->B"));
    expect(image()).toBeNull();
    await settle();
    expect(image()!.src).toMatch(/^data:image\/svg\+xml/);
    expect(decodeURIComponent(image()!.src)).toContain('width="200"');
    expect(host.querySelector("pre")).toBeNull();
    await act(async () => button("Code")!.click());
    expect(image()).toBeNull();
    expect(host.querySelector("pre")!.textContent).toBe("graph TD; A-->B");
    await act(async () => button("Diagram")!.click());
    expect(image()).not.toBeNull();
  });

  it("runs nothing its code holds", async () => {
    await show(fence("graph TD; S-->T"));
    await settle();
    expect(mermaid.initialize.mock.lastCall![0]).toMatchObject({ securityLevel: "strict" });
  });

  it("is drawn once, and is there at once the next time", async () => {
    await show(fence("graph TD; C-->D"));
    await settle();
    await show("words");
    await show(fence("graph TD; C-->D"));
    expect(image()).not.toBeNull();
    expect(mermaid.render).toHaveBeenCalledTimes(1);
  });

  it("isn't drawn when it's gone before it settles", async () => {
    await show(fence("graph TD; E-->F"));
    await show("words");
    await settle();
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it("is code when it can't be drawn", async () => {
    await show(fence("broken"));
    await settle();
    expect(host.querySelector("pre")!.textContent).toBe("broken");
    expect(button("Diagram")).toBeUndefined();
    mermaid.render.mockRejectedValueOnce(new Error("no"));
    await show(fence("graph TD; G-->H"));
    await settle();
    expect(host.querySelector("pre")!.textContent).toBe("graph TD; G-->H");
  });

  it("is code while Find looks, drawn only after", async () => {
    await show(fence("graph TD; I-->J"), true);
    await settle();
    expect(host.querySelector("pre")).not.toBeNull();
    expect(mermaid.render).not.toHaveBeenCalled();
    await show(fence("graph TD; I-->J"));
    await settle();
    expect(image()).not.toBeNull();
  });

  it("leaves other code alone", async () => {
    await show(fence("const a = 1", "ts"));
    await settle();
    expect(button("Diagram")).toBeUndefined();
    expect(mermaid.initialize).not.toHaveBeenCalled();
  });
});
