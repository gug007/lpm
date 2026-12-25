// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../MonacoEditor", () => ({ MonacoEditor: () => null }));
vi.mock("./FilesDiffEditor", () => ({ FilesDiffEditor: () => null }));
vi.mock("./FilesMarkdownPreview", () => ({ FilesMarkdownPreview: () => null }));
vi.mock("./FileOpenActions", () => ({ FileOpenActions: () => null }));
vi.mock("../PdfFileView", () => ({ PdfFileView: () => null }));
vi.mock("../GeneratedMedia", () => ({ GeneratedMedia: ({ children }: { children: unknown }) => children }));
vi.mock("../imageReadAhead", () => ({
  forgetReadAhead: vi.fn(),
  readAhead: vi.fn(),
  readImageBytes: () => Promise.resolve({ data: "AAAA", mimeType: "image/png" }),
}));

import { FilesEditor } from "./FilesEditor";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (focused: boolean) =>
  act(async () =>
    root.render(
      <FilesEditor
        focused={focused}
        file={{
          path: "logo.png",
          loading: false,
          error: null,
          binary: true,
          tooLarge: false,
          size: 3,
          writable: true,
          baseline: "",
        }}
        value=""
        absPath="/p/logo.png"
        host={null}
        diff={null}
        images={null}
        markdown={null}
        onChange={() => {}}
        onSave={() => {}}
        wordWrap={false}
        onFind={() => {}}
        onClose={() => {}}
      />,
    ),
  );

const width = () => container.querySelector("img")!.style.width;

async function zoomIn(): Promise<boolean> {
  const event = new KeyboardEvent("keydown", { key: "=", metaKey: true, bubbles: true, cancelable: true });
  await act(async () => void document.body.dispatchEvent(event));
  return event.defaultPrevented;
}

describe("FilesEditor image zoom", () => {
  it("takes the zoom shortcuts while its pane is the focused one", async () => {
    await show(true);
    expect(await zoomIn()).toBe(true);
    expect(width()).toBe("110%");
  });

  it("leaves them to the terminal while its pane is hidden or beside it", async () => {
    await show(false);
    expect(await zoomIn()).toBe(false);
    expect(width()).toBe("100%");
  });

  it("zooms with a pinch over the image", async () => {
    await show(true);
    await act(async () => {
      const pinch = new WheelEvent("wheel", { deltaY: -20, bubbles: true, cancelable: true });
      Object.defineProperty(pinch, "ctrlKey", { value: true });
      container.querySelector("img")!.dispatchEvent(pinch);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(width()).toBe("120%");
  });
});
