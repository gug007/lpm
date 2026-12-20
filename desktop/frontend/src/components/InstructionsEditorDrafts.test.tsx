// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const texts = vi.hoisted(() => ({ saved: {} as Record<string, string> }));

vi.mock("../../bridge/commands", () =>
  new Proxy(
    {
      ReadProjectInstructions: (_project: string, key: string) => Promise.resolve(texts.saved[key] ?? ""),
      SaveProjectInstructions: (_project: string, key: string, content: string) => {
        texts.saved[key] = content;
        return Promise.resolve();
      },
    },
    {
      has: () => true,
      get: (target: Record<string, unknown>, prop) =>
        prop === "then" ? undefined : (target[prop as string] ?? vi.fn(() => Promise.resolve(""))),
    },
  ),
);
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { ProjectCommitInstructionsEditor } from "./ProjectCommitInstructionsEditor";
import { ProjectPRInstructionsEditor } from "./ProjectPRInstructionsEditor";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  texts.saved = {};
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const fields = () => [...container.querySelectorAll("textarea")];
const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label));

function type(field: HTMLTextAreaElement, text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function open(editor: React.ReactElement) {
  await act(async () => root.render(<div />));
  await act(async () => root.render(editor));
}

describe("AI rules left unsaved", () => {
  it("are still there when a commit editor opens again, until discarded", async () => {
    const editor = <ProjectCommitInstructionsEditor projectName="shop" onBack={() => {}} />;
    await open(editor);
    type(fields()[0], "Start with the ticket id.");
    await open(editor);
    expect(fields()[0].value).toBe("Start with the ticket id.");
    act(() => button("Discard")!.click());
    await open(editor);
    expect(fields()[0].value).toBe("");
  });

  it("keep a PR's title and description apart, and another project's out", async () => {
    await open(<ProjectPRInstructionsEditor projectName="shop" onBack={() => {}} />);
    type(fields()[0], "Uppercase titles.");
    type(fields()[1], "Link the ticket.");
    await open(<ProjectPRInstructionsEditor projectName="api" onBack={() => {}} />);
    expect(fields().map((f) => f.value)).toEqual(["", ""]);
    await open(<ProjectPRInstructionsEditor projectName="shop" onBack={() => {}} />);
    expect(fields().map((f) => f.value)).toEqual(["Uppercase titles.", "Link the ticket."]);
  });
});
