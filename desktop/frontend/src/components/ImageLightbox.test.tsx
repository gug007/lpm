// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./imageDataUrl", () => ({
  useImageDataUrl: (path: string) => ({ url: `data:image/png;base64,${path}`, failed: false }),
}));

import { ImageLightbox } from "./ImageLightbox";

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

function open(paths: string[], start: number) {
  act(() => root.render(<ImageLightbox paths={paths} start={start} onClose={() => {}} />));
}

function press(key: string, init: KeyboardEventInit = {}) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...init }));
  });
}

const shown = () => document.querySelector("img")?.getAttribute("src")?.split(",")[1];
const counter = () => document.querySelector(".tabular-nums")?.textContent;

describe("ImageLightbox", () => {
  it("steps through the images with ← and →, stopping at the ends", () => {
    open(["/a.png", "/b.png", "/c.png"], 1);
    expect(shown()).toBe("/b.png");
    expect(counter()).toBe("2 / 3");

    press("ArrowRight");
    expect(shown()).toBe("/c.png");
    expect(counter()).toBe("3 / 3");

    press("ArrowRight");
    expect(shown()).toBe("/c.png");

    press("ArrowLeft");
    press("ArrowLeft");
    press("ArrowLeft");
    expect(shown()).toBe("/a.png");
    expect(counter()).toBe("1 / 3");
  });

  it("leaves modified arrows alone", () => {
    open(["/a.png", "/b.png"], 0);
    press("ArrowRight", { metaKey: true });
    press("ArrowRight", { shiftKey: true });
    expect(shown()).toBe("/a.png");
  });

  it("steps with the arrow buttons", () => {
    open(["/a.png", "/b.png"], 0);
    const prev = document.querySelector<HTMLButtonElement>('[aria-label="Previous image"]');
    const next = document.querySelector<HTMLButtonElement>('[aria-label="Next image"]');
    expect(prev?.disabled).toBe(true);
    act(() => next?.click());
    expect(shown()).toBe("/b.png");
    expect(next?.disabled).toBe(true);
  });

  it("shows no arrows or counter for a single image", () => {
    open(["/a.png"], 0);
    press("ArrowRight");
    expect(shown()).toBe("/a.png");
    expect(counter()).toBeUndefined();
    expect(document.querySelector('[aria-label="Next image"]')).toBeNull();
  });
});
