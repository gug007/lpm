// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerateRequest } from "../generate";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";

const mocks = vi.hoisted(() => ({
  requests: [] as GenerateRequest[],
  answer: vi.fn((..._args: unknown[]) => Promise.resolve()),
}));

vi.mock("../../bridge/commands", () => ({
  GenerateRequests: vi.fn(() => Promise.resolve(mocks.requests)),
  GenerateAnswer: mocks.answer,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, BrowserOpenURL: vi.fn() }));

import { GenerateApproval } from "./GenerateApproval";

const request = (over: Partial<GenerateRequest> = {}): GenerateRequest => ({
  id: "g1",
  kind: "image",
  agent: "Claude",
  project: "lpm-web",
  prompt: "A giraffe flying a one-seat plane",
  model: "Nano Banana 2.1",
  provider: "Google",
  details: ["16:9"],
  cost: "about 3¢",
  cents: 3.4,
  source: null,
  raise: null,
  out: "generated/a-giraffe-flying-a-one-seat.png",
  needsKey: null,
  keyLabel: "Google Gemini",
  projectGrant: true,
  overLimit: false,
  today: "Today: 2 images, 7¢ of your $2 limit",
  ...over,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.answer.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useAppStore.setState({ projects: [] });
});

function button(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(label));
}

function type(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, text);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

async function show(...requests: GenerateRequest[]) {
  mocks.requests = requests;
  await act(async () => {
    root.render(<GenerateApproval />);
  });
}

describe("GenerateApproval", () => {
  it("shows the prompt, model, cost and file, and allows the project", async () => {
    await show(request());
    const text = document.body.textContent ?? "";
    expect(text).toContain("Claude wants to make an image");
    expect(text).toContain("A giraffe flying a one-seat plane");
    expect(text).toContain("Nano Banana 2.1 · Google");
    expect(text).toContain("about 3¢");
    expect(text).toContain("generated/a-giraffe-flying-a-one-seat.png");
    expect(text).toContain("Today: 2 images, 7¢ of your $2 limit");
    await act(async () => button("Allow in lpm-web")?.click());
    expect(mocks.answer).toHaveBeenCalledWith("g1", "project", "A giraffe flying a one-seat plane", undefined);
  });

  it("names a copy of a project by its own label", async () => {
    useAppStore.setState({
      projects: [
        { name: "lpm-web", label: "Web" },
        { name: "lpm-web-ZsAPOC", label: "web-issue", parentName: "lpm-web" },
      ] as ProjectInfo[],
    });
    await show(request({ project: "lpm-web-ZsAPOC" }));
    expect(document.body.textContent).toContain("web-issue");
    expect(document.body.textContent).not.toContain("ZsAPOC");
    expect(button("Allow in web-issue")).toBeDefined();
  });

  it("sends the prompt as edited", async () => {
    await show(request());
    await act(async () => button("Edit")?.click());
    const area = document.querySelector("textarea")!;
    await act(async () => type(area, "A giraffe flying a red plane at sunset"));
    await act(async () => button("Just this once")?.click());
    expect(mocks.answer).toHaveBeenCalledWith("g1", "once", "A giraffe flying a red plane at sunset", undefined);
  });

  it("asks for a missing key and won't go on without one", async () => {
    await show(request({ needsKey: "gemini", projectGrant: true }));
    expect(document.body.textContent).toContain("Add a Google Gemini key to make this image");
    expect(button("Allow in lpm-web")).toBeUndefined();
    await act(async () => button("Save and continue")?.click());
    expect(mocks.answer).not.toHaveBeenCalled();
    const input = document.querySelector<HTMLInputElement>('input[type="password"]')!;
    await act(async () => type(input, "  AIza-test  "));
    await act(async () => button("Save and continue")?.click());
    expect(mocks.answer).toHaveBeenCalledWith("g1", "once", "A giraffe flying a one-seat plane", "AIza-test");
  });

  it("says when a request goes past today's limit, and denies", async () => {
    await show(request({ overLimit: true, projectGrant: false, kind: "speech", details: ["Marin voice", "mp3"] }));
    const text = document.body.textContent ?? "";
    expect(text).toContain("Claude wants to make audio");
    expect(text).toContain("This goes past today's limit.");
    expect(button("Allow")).toBeUndefined();
    await act(async () => button("Deny")?.click());
    expect(mocks.answer).toHaveBeenCalledWith("g1", "deny", "A giraffe flying a one-seat plane", undefined);
  });

  it("offers the next limit past today's, and never the project's yes", async () => {
    await show(request({ overLimit: true, raise: 5 }));
    expect(button("Allow in")).toBeUndefined();
    expect(button("Just this once")?.title).toMatch(/↩|Enter/);
    await act(async () => button("Allow up to $5 today")?.click());
    expect(mocks.answer).toHaveBeenCalledWith("g1", "raise", "A giraffe flying a one-seat plane", undefined);
  });

  it("shows the image a request changes, by its name alone once it can't be read", async () => {
    const source = { path: "/w/generated/empty.png", shown: "generated/empty.png", replaced: false };
    await show(request({ source }));
    const text = () => document.body.textContent ?? "";
    expect(text()).toContain("Claude wants to change an image");
    expect(text()).toContain("From generated/empty.png, which stays as it is");
    const picture = document.querySelector<HTMLImageElement>('button[aria-label="Open generated/empty.png"] img')!;
    expect(picture.src).toContain("empty.png");
    await act(async () => void picture.dispatchEvent(new Event("error")));
    expect(document.querySelector("img")).toBeNull();
    expect(text()).toContain("From generated/empty.png");
  });

  it("says when the new image replaces the old one", async () => {
    await show(request({ source: { path: "/w/a.png", shown: "a.png", replaced: true } }));
    expect(document.body.textContent).toContain("From a.png, which the new image replaces");
  });
});

describe("GenerateApproval, with several requests of one agent", () => {
  const three = () => [
    request({ prompt: "Invoices", out: "generated/invoices.png" }),
    request({ id: "g2", prompt: "Customers", out: "generated/customers.png" }),
    request({ id: "g3", prompt: "Reports", out: "generated/reports.png", details: ["1:1"] }),
  ];
  const calls = () => mocks.answer.mock.calls as unknown as unknown[][];

  it("puts them on one card with the cost of all, and the rest wait", async () => {
    await show(
      ...three(),
      request({ id: "g4", project: "docs", prompt: "Not here" }),
      request({ id: "g5", agent: "Codex" }),
      request({ id: "g6", overLimit: true }),
    );
    const text = document.body.textContent ?? "";
    expect(text).toContain("Claude wants to make 3 images");
    expect(text).toContain("3 more waiting");
    expect(text).toContain("generated/customers.png");
    expect(text).toContain("generated/reports.png · 1:1");
    expect(text).toContain("3 images, about 10¢");
    expect(text).not.toContain("Not here");
  });

  it("allows just these, or none", async () => {
    await show(...three());
    await act(async () => button("Just these 3")?.click());
    expect(calls().map((c) => c.slice(0, 2))).toEqual([["g1", "once"], ["g2", "once"], ["g3", "once"]]);
    mocks.answer.mockClear();
    await show();
    await act(async () => root.unmount());
    root = createRoot(container);
    await show(...three());
    await act(async () => button("Deny all")?.click());
    expect(calls().map((c) => c.slice(0, 2))).toEqual([["g1", "deny"], ["g2", "deny"], ["g3", "deny"]]);
  });

  it("answers a changed prompt before the project's yes starts the rest", async () => {
    await show(...three());
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label^="Edit the prompt of generated/customers"]')?.click());
    await act(async () => type(document.querySelector("textarea")!, "Two customers"));
    await act(async () => button("Allow in lpm-web")?.click());
    expect(calls().map((c) => c.slice(0, 3))).toEqual([
      ["g2", "once", "Two customers"],
      ["g1", "project", "Invoices"],
    ]);
  });

  it("leaves one out, denying only that one", async () => {
    await show(...three().slice(0, 2));
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Don\'t make generated/customers.png"]')?.click());
    expect(calls().map((c) => c.slice(0, 2))).toEqual([["g2", "deny"]]);
    expect(document.body.textContent).toContain("Claude wants to make an image");
    expect(button("Just this once")).toBeDefined();
  });
});
