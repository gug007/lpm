// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Token } from "../highlight";
import { MessageCodeLines } from "./MessageCodeLines";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../highlight", () => ({
  ensureLang: vi.fn(async () => true),
  tokenizeLines: vi.fn(async (code: string): Promise<Token[][]> =>
    code.split("\n").map((line) => (line ? [{ content: line }] : [])),
  ),
  tokenStyle: () => undefined,
}));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("keeps a coloured block's blank lines empty, so copying it gives the code as written", async () => {
  const code = "import os\n\ndef run():\n    pass";
  await act(async () => root.render(<MessageCodeLines code={code} lang="python" />));
  expect(host.querySelectorAll(".code-token")).toHaveLength(3);
  expect(host.querySelector("code")!.textContent).toBe(code);
});
