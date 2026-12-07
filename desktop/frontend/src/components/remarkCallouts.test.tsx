// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import remarkGfm from "remark-gfm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalloutHangContext } from "./calloutLooks";
import { MessageMarkdown } from "./MessageMarkdown";
import { remarkCallouts } from "./remarkCallouts";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../highlight", () => ({ ensureLang: vi.fn(async () => false), tokenizeLines: vi.fn(async () => []) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const LABELS = [remarkGfm, [remarkCallouts, { labels: true }]] as never;

const show = (text: string, { labels = false, hang = false } = {}) =>
  act(async () =>
    root.render(
      <CalloutHangContext.Provider value={hang}>
        <MessageMarkdown text={text} {...(labels ? { remarkPlugins: LABELS } : {})} />
      </CalloutHangContext.Provider>,
    ),
  );
const words = (el: Element) => {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  return copy.textContent?.replace(/\s+/g, " ").trim();
};
const callouts = () =>
  [...host.querySelectorAll('aside[role="note"]')].map((aside) => [aside.getAttribute("aria-label"), words(aside)]);

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("callouts", () => {
  it("draws GitHub's alerts as callouts, their marker gone and their kind leading the words", async () => {
    await show("> [!WARNING]\n> This drops the `sessions` table.\n\n> [!TIP]\n>\n> Run it twice.");
    expect(callouts()).toEqual([
      ["Warning", "Warning: This drops the sessions table."],
      ["Tip", "Tip: Run it twice."],
    ]);
    expect(host.textContent).not.toContain("[!");
  });

  it("puts the words on an alert's marker line first, as its title", async () => {
    await show("> [!CAUTION] Data loss\n> Everyone is signed out.");
    expect(callouts()).toEqual([["Caution", "Caution: Data loss Everyone is signed out."]]);
    expect(host.querySelector("aside strong:nth-of-type(2)")?.textContent).toBe("Data loss");
  });

  it("leaves a plain quote a quote", async () => {
    await show("> Quoted words.");
    expect(callouts()).toEqual([]);
    expect(host.querySelector("blockquote")?.textContent).toContain("Quoted words.");
  });

  it("takes a paragraph that opens with a kind's name and a colon, only where asked", async () => {
    const text = [
      "**Warning:** this drops it.",
      "Note: the helper is unused.",
      "**Danger**: production.",
      "⚠️ Careful here.",
      "Note that this stays.",
      "- Note: in a list",
    ].join("\n\n");
    await show(text, { labels: true });
    expect(callouts()).toEqual([
      ["Warning", "Warning: This drops it."],
      ["Note", "Note: The helper is unused."],
      ["Caution", "Caution: Production."],
      ["Warning", "Warning: Careful here."],
    ]);
    expect(host.textContent).toContain("Note that this stays.");
    expect(host.querySelector("li")?.textContent).toBe("Note: in a list");
    await show("Warning: this stays a paragraph.");
    expect(callouts()).toEqual([]);
  });

  it("hangs the icon in the margin where the words have room, and steps in where they don't", async () => {
    await show("> [!NOTE]\n> Words.", { hang: true });
    expect(host.querySelector("aside svg")?.getAttribute("class")).toContain("-left-[22px]");
    expect(host.querySelector("aside")?.className).not.toContain("pl-[22px]");
    await show("> [!NOTE]\n> Words.");
    expect(host.querySelector("aside")?.className).toContain("pl-[22px]");
  });
});
