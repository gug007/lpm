// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { copyWithHtml } from "../../copyToClipboard";
import { ConversationMarkdown } from "./ConversationMarkdown";

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../../copyToClipboard", () => ({ copyWithHtml: vi.fn(async () => true), copyToClipboard: vi.fn() }));

const TABLE = "| Plan | Limit |\n| --- | --- |\n| Free | **100** a minute |";
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.mocked(copyWithHtml).mockClear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const button = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

it("copies the table as it's written and as cells for a spreadsheet, and says so", async () => {
  act(() => root.render(<ConversationMarkdown text={`The limits:\n\n${TABLE}\n\nThat's all.`} />));
  await act(async () => button("Copy table")!.click());
  expect(copyWithHtml).toHaveBeenCalledWith(
    TABLE,
    "<table><tr><th>Plan</th><th>Limit</th></tr><tr><td>Free</td><td>100 a minute</td></tr></table>",
  );
  expect(button("Copied")).not.toBeNull();
});

it("says nothing was copied when it wasn't", async () => {
  vi.mocked(copyWithHtml).mockResolvedValueOnce(false);
  act(() => root.render(<ConversationMarkdown text={TABLE} />));
  await act(async () => button("Copy table")!.click());
  expect(button("Copied")).toBeNull();
});
