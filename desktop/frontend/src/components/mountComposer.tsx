import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { createInputTab, loadComposerDraft, saveComposerDraft, type ComposerHistoryEntry } from "../store/composerDrafts";
import { TerminalComposer } from "./TerminalComposer";

export const TERMINAL = "t1";

type Overrides = Partial<ComponentProps<typeof TerminalComposer>>;

/** A prompt box for tests, mounted with `prompt` in it. Each test file mocks the bridge itself. */
export async function mountComposer(
  overrides: Overrides = {},
  prompt: { text?: string; images?: Record<number, string>; history?: ComposerHistoryEntry[] } = {},
) {
  // Room for every tool's button.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const tab = createInputTab();
  const images = Object.entries(prompt.images ?? {}).map(([n, path]): [number, string] => [Number(n), path]);
  tab.text = prompt.text ?? "";
  tab.imagePaths = new Map(images);
  tab.imgCounter = Math.max(0, ...images.map(([n]) => n));
  const terminalId = overrides.terminalId ?? TERMINAL;
  const historyKey = overrides.historyKey ?? terminalId;
  saveComposerDraft(terminalId, { tabs: [tab], activeTabId: tab.id, history: prompt.history ?? [] }, historyKey);
  const sent: (string | string[])[] = [];
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const client = new QueryClient();
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <TerminalComposer
          terminalId={terminalId}
          historyKey={historyKey}
          projectName="web"
          shown
          focused
          targetLabel="Claude"
          terminals={[]}
          cwd="/"
          fontSize={13}
          canFork={false}
          onFork={vi.fn()}
          canForkCopy={false}
          onForkCopy={vi.fn()}
          onSubmit={(input) => sent.push(input) > 0}
          onFocusTerminal={vi.fn()}
          onDetachMemory={vi.fn()}
          {...overrides}
        />
      </QueryClientProvider>,
    ),
  );
  const editor = () => host.querySelector<HTMLElement>("[contenteditable]")!;
  editor().focus();
  return {
    host,
    sent,
    editor,
    button: (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`),
    // What the prompt on screen holds: its words, and the file behind each picture.
    prompt: () => {
      const draft = loadComposerDraft(terminalId, historyKey)!;
      const active = draft.tabs.find((t) => t.id === draft.activeTabId)!;
      return { text: active.text, images: Object.fromEntries(active.imagePaths) };
    },
    click: (el: Element | null | undefined) =>
      act(async () => {
        if (!el) throw new Error("nothing to click");
        el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      }),
    press: (key: string, init: KeyboardEventInit = {}) =>
      act(async () => {
        editor().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
      }),
    type: (text: string) =>
      act(async () => {
        editor().append(text);
        editor().dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      }),
    undo: () =>
      act(async () => {
        window.dispatchEvent(new Event("lpm-menu-undo"));
      }),
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}
