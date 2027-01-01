// @vitest-environment happy-dom
import { act } from "react";
import { createPortal } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { followTabSound, useTabPlays, useTabSoundStore, useUnlistedSound } from "./tabSound";

let paused = true;
let host: HTMLDivElement;
let root: Root;
const video = () => document.querySelector("video")!;
const fire = (type: string, change: () => void = () => {}) =>
  act(() => {
    change();
    video().dispatchEvent(new Event(type));
  });
const play = () => fire("play", () => (paused = false));

function Marks() {
  const plays = useTabPlays("%1");
  const other = useTabPlays("%2");
  const under = useUnlistedSound(["app"], ["%2"]);
  const listed = useUnlistedSound(["app"], ["%1"]);
  return <output>{JSON.stringify({ plays, other, under, listed })}</output>;
}
const marks = () => JSON.parse(host.querySelector("output")!.textContent!);

const show = (content: React.ReactNode) =>
  act(() =>
    root.render(
      <>
        <Marks />
        <div onPlayCapture={(e) => followTabSound(e.target as HTMLMediaElement, { projectName: "app", terminalId: "%1" })}>
          {content}
        </div>
      </>,
    ),
  );

const stub = (el: HTMLVideoElement | null) => {
  if (el) Object.defineProperty(el, "paused", { configurable: true, get: () => paused });
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  paused = true;
  useTabSoundStore.setState({ tabs: new Map() });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the tab a sound plays in", () => {
  it("is marked until it's paused", () => {
    show(<video ref={stub} />);
    expect(marks()).toEqual({ plays: false, other: false, under: null, listed: null });
    play();
    expect(marks()).toEqual({ plays: true, other: false, under: "%1", listed: null });
    fire("pause", () => (paused = true));
    expect(marks().plays).toBe(false);
    play();
    expect(marks().plays).toBe(true);
  });

  it("isn't marked for a video with its sound off", () => {
    show(<video ref={stub} />);
    play();
    fire("volumechange", () => (video().muted = true));
    expect(marks().plays).toBe(false);
    fire("volumechange", () => (video().muted = false));
    expect(marks().plays).toBe(true);
  });

  it("is marked for a video opened over the app from it", () => {
    show(createPortal(<video ref={stub} />, document.body));
    play();
    expect(marks().plays).toBe(true);
  });

  it("is let go when its video is taken off the page or loads another file", () => {
    show(<video ref={stub} />);
    play();
    const gone = video();
    show(null);
    act(() => {
      paused = true;
      gone.dispatchEvent(new Event("pause"));
    });
    expect(marks().plays).toBe(false);
    show(<video ref={stub} />);
    play();
    fire("emptied");
    expect(marks().plays).toBe(false);
  });
});
