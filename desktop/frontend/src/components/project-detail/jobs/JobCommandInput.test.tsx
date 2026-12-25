// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JobCommandInput } from "./JobCommandInput";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let latest = "";

function Harness({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  latest = value;
  return <JobCommandInput value={value} onChange={setValue} />;
}

const field = () => host.querySelector("textarea")!;
const show = (initial: string) => act(() => root.render(<Harness key={initial} initial={initial} />));
const type = (text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const enter = (init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init });
  act(() => field().dispatchEvent(e));
  return e.defaultPrevented;
};

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("JobCommandInput", () => {
  it("adds no line on Return, and joins a pasted one", () => {
    show("pnpm install");
    expect(enter()).toBe(true);
    expect(enter({ shiftKey: true })).toBe(true);
    type("pnpm install && \\\n  pnpm test\n");
    expect(latest).toBe("pnpm install && pnpm test");
    expect(field().value).toBe("pnpm install && pnpm test");
  });

  it("leaves a script the config holds over several lines as it is", () => {
    show("set -e\npnpm test");
    type("set -eu\npnpm test");
    expect(latest).toBe("set -eu\npnpm test");
  });
});
