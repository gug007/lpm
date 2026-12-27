// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAnswerMode } from "../store/answerMode";
import { useSettingsStore } from "../store/settings";
import { HERE, patchVideoSetup } from "../store/videoSetup";
import { useComposerAnswer } from "./useComposerAnswer";

const setup = vi.hoisted(() => ({ ready: true, then: null as { run: () => void } | null }));
vi.mock("../store/videoSetup", async (actual) => ({
  ...(await actual<typeof import("../store/videoSetup")>()),
  ensureVideoReady: async (then: { run: () => void }) => {
    setup.then = then;
    return setup.ready;
  },
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
const noted = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../bridge/commands", async (actual) => ({
  ...(await actual<typeof import("../../bridge/commands")>()),
  NoteVideoRequest: noted,
}));

type Input = Parameters<typeof useComposerAnswer>[0];
type Answer = ReturnType<typeof useComposerAnswer>;

let container: HTMLDivElement;
let root: Root;
let answer: Answer;

function Probe(props: Input) {
  answer = useComposerAnswer(props);
  return null;
}

function render(props: Partial<Input> = {}) {
  act(() => {
    root.render(
      <Probe
        terminalId="t1"
        cli="claude"
        cwd="/work"
        listed
        local={false}
        guest={false}
        ssh={false}
        wsl={false}
        project={null}
        {...props}
      />,
    );
  });
}

beforeEach(() => {
  noted.mockClear();
  setup.ready = true;
  useAnswerMode.setState({ modes: {}, qualities: {} });
  useSettingsStore.setState({ videoQuality: undefined });
  patchVideoSetup(HERE, { parts: null });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a video's quality", () => {
  it("covers one video, then goes back to the usual one", async () => {
    useSettingsStore.setState({ videoQuality: "high" });
    render();
    await act(async () => answer.tools.video!.onToggle());
    expect(answer.wrap("Show checkout")).toBe("/explaincast Show checkout --quality high");
    act(() => answer.tools.video!.quality!.onPick("low"));
    expect(answer.quality).toBe("low");
    expect(answer.wrap("Show checkout")).toBe("/explaincast Show checkout --quality low");
    act(() => answer.sent("Show checkout"));
    expect(answer.kind).toBeNull();
    expect(answer.quality).toBe("high");
  });

  it("turns video on for its own terminal, in an image's place too, and goes when it's turned off", async () => {
    render();
    act(() => answer.tools.image!.onToggle());
    await act(async () => answer.tools.video!.quality!.onPick("low"));
    expect(answer.kind).toBe("video");
    expect(answer.wrap("Show checkout")).toBe("/explaincast Show checkout --quality low");
    render({ terminalId: "t2" });
    expect(answer.kind).toBeNull();
    expect(answer.quality).toBe("normal");
    render();
    await act(async () => answer.tools.video!.quality!.onPick("high"));
    expect(answer.kind).toBe("video");
    await act(async () => answer.tools.video!.onToggle());
    expect(answer.kind).toBeNull();
    expect(answer.quality).toBe("normal");
  });

  it("waits for the one-time setup, then goes with the video it turns on", async () => {
    setup.ready = false;
    render({ local: true });
    await act(async () => answer.tools.video!.quality!.onPick("low"));
    expect(answer.kind).toBeNull();
    act(() => setup.then!.run());
    expect(answer.kind).toBe("video");
    expect(answer.quality).toBe("low");
  });

  it("goes unasked where explaincast has none to pick", async () => {
    useSettingsStore.setState({ videoQuality: "low" });
    patchVideoSetup(HERE, { parts: [{ id: "skill", ready: true, needsHomebrew: false, noQuality: true }] });
    render();
    await act(async () => answer.tools.video!.onToggle());
    expect(answer.wrap("Show checkout")).toBe("/explaincast Show checkout");
  });
});

describe("useComposerAnswer", () => {
  it("offers an image wherever an agent runs, but not to a guest or a shell", () => {
    render();
    expect(answer.tools.image).not.toBeNull();
    render({ guest: true });
    expect(answer.tools.image).toBeNull();
    render({ cli: null });
    expect(answer.tools.image).toBeNull();
  });

  it("asks for an image with lpm generate, and only for its own terminal", () => {
    render();
    act(() => answer.tools.image!.onToggle());
    expect(answer.kind).toBe("image");
    expect(answer.tools.image!.on).toBe(true);
    expect(answer.wrap("A logo for the app")).toBe("Make an image with `lpm generate image`: A logo for the app");
    render({ terminalId: "t2" });
    expect(answer.kind).toBeNull();
    expect(answer.wrap("Hi")).toBe("Hi");
  });

  it("keeps one answer kind at a time", () => {
    render();
    act(() => answer.tools.video!.onToggle());
    expect(answer.kind).toBe("video");
    expect(answer.wrap("Show checkout")).toBe("/explaincast Show checkout");
    act(() => answer.tools.image!.onToggle());
    expect(answer.kind).toBe("image");
    expect(answer.tools.video!.on).toBe(false);
    act(() => answer.tools.image!.onToggle());
    expect(answer.kind).toBeNull();
  });

  it("hands long-lived callers a wrap that follows the mode", () => {
    render();
    const wrap = answer.wrap;
    act(() => answer.tools.image!.onToggle());
    expect(answer.wrap).toBe(wrap);
    expect(wrap("Hi")).toBe("Make an image with `lpm generate image`: Hi");
    act(() => answer.turnOff());
    expect(wrap("Hi")).toBe("Hi");
  });

  it("notes a video request for the project's Gallery once it goes out", () => {
    render({ project: "web" });
    act(() => answer.tools.video!.onToggle());
    act(() => answer.sent("Show checkout"));
    expect(noted).toHaveBeenCalledWith("web", "claude", "Show checkout");
    expect(answer.kind).toBeNull();

    act(() => answer.tools.image!.onToggle());
    act(() => answer.sent("A logo"));
    render({ project: null });
    act(() => answer.tools.video!.onToggle());
    act(() => answer.sent("Show checkout"));
    expect(noted).toHaveBeenCalledTimes(1);
  });

  it("says why there's no video in a WSL project, which still gets images", async () => {
    render({ local: true, wsl: true });
    expect(answer.tools.video!.offReason).toBe("Not available in WSL projects");
    await act(async () => answer.tools.video!.onToggle());
    expect(answer.kind).toBeNull();
    expect(answer.wrap("Show checkout")).toBe("Show checkout");
    act(() => answer.tools.image!.onToggle());
    expect(answer.kind).toBe("image");
  });

  it("says why and stays off in an SSH project", () => {
    render({ ssh: true });
    expect(answer.tools.image!.offReason).toBe("Not available in SSH projects");
    act(() => answer.tools.image!.onToggle());
    expect(answer.kind).toBeNull();
    expect(answer.wrap("Hi")).toBe("Hi");
  });
});
