import { beforeEach, describe, expect, it, vi } from "vitest";

const shown = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }));
const backend = vi.hoisted(() => ({
  AnswerJobQuestion: vi.fn(async (..._args: unknown[]) => undefined),
  ListAllJobs: vi.fn(async () => [] as unknown),
}));
const listeners = vi.hoisted(() => new Set<(payload: unknown) => void>());
vi.mock("../bridge/commands", () => backend);
vi.mock("../bridge/runtime", () => ({
  EventsOn: (_name: string, listener: (payload: unknown) => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
}));
vi.mock("./notifications/toast", () => ({ toast: Object.assign(vi.fn(), shown) }));
vi.mock("./hooks/useJobCommands", () => ({ runJobNow: vi.fn() }));
vi.mock("./toastProject", () => ({ toastProject: (name: string) => name }));

import type { JobAsk } from "./jobAsk";
import { announceJobResult, type JobResult } from "./jobResultToast";
import type { ToastOptions } from "./notifications/types";

const finished: JobResult = {
  jobId: "nightly",
  name: "Nightly tests",
  result: "completed",
  project: "Shop",
  projectKey: "shop",
  detail: "built · checks failed",
};

describe("announceJobResult", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls a finished run finished", () => {
    announceJobResult(finished);
    expect(shown.success).toHaveBeenCalledWith(
      "Nightly tests",
      expect.objectContaining({ description: "Finished" }),
    );
  });

  it("says why a run couldn't start", () => {
    const detail = "Couldn't duplicate the project: No space left on device";
    announceJobResult({ ...finished, result: "error", detail });
    expect(shown.error).toHaveBeenCalledWith(
      "Nightly tests",
      expect.objectContaining({ description: "Hit a problem", quote: detail }),
    );
  });

  it("doesn't show a run whose checks failed as a success", () => {
    announceJobResult({ ...finished, checksFailed: true });
    expect(shown.success).not.toHaveBeenCalled();
    expect(shown.error).toHaveBeenCalledWith(
      "Nightly tests",
      expect.objectContaining({ description: "Finished, but its checks failed" }),
    );
  });
});

describe("a question an automation asks", () => {
  const ask = (questions: Partial<JobAsk["questions"][number]>[]): JobAsk => ({
    id: "ask-1",
    askedAt: 1,
    status: "open",
    questions: questions.map((q, i) => ({ id: `q${i + 1}`, type: "confirm", text: "Open a pull request?", ...q })),
  });
  const asked = (about?: JobAsk): ToastOptions => {
    announceJobResult({ ...finished, result: "asked", askId: "ask-1", ask: about }, openAutomation);
    return shown.info.mock.calls[0][1] as ToastOptions;
  };
  const openAutomation = vi.fn();
  const settle = async (rows: unknown) => {
    backend.ListAllJobs.mockResolvedValue(rows);
    for (const listener of listeners) listener({ project: "shop", jobId: "nightly" });
    await new Promise((done) => setTimeout(done));
  };

  beforeEach(() => {
    vi.clearAllMocks();
    listeners.clear();
    shown.info.mockReturnValue("the-toast");
  });

  it("is answered with its own two words when it's a single yes or no", () => {
    const card = asked(ask([{ yes: "Open PR", no: "Not yet" }]));
    expect(card.actions?.map((a) => a.label)).toEqual(["Open PR", "Not yet"]);
    expect(card.action).toBeUndefined();
    card.actions![1].onClick();
    expect(backend.AnswerJobQuestion).toHaveBeenCalledWith("shop", "nightly", "ask-1", { q1: false });
    expect(card.cancel?.label).toBe("See the run");
    card.cancel!.onClick();
    expect(openAutomation).toHaveBeenCalledWith("nightly", "shop");
  });

  it("opens the page for any other kind, and for one an older lpm didn't send", () => {
    for (const other of [ask([{ type: "choice" }]), ask([{ type: "text" }]), ask([{}, {}]), undefined]) {
      vi.clearAllMocks();
      const card = asked(other);
      expect(card.action?.label).toBe("Answer");
      expect(card.actions).toBeUndefined();
    }
  });

  it("goes once the question was answered somewhere else", async () => {
    asked(ask([{}]));
    await settle([{ id: "nightly", ask: ask([{}]) }]);
    expect(shown.dismiss).not.toHaveBeenCalled();
    await settle([]);
    expect(shown.dismiss).not.toHaveBeenCalled();
    await settle([{ id: "nightly" }]);
    expect(shown.dismiss).toHaveBeenCalledWith("the-toast");
    expect(listeners.size).toBe(0);
  });

  it("stops watching once the toast is gone, even one that never showed", () => {
    asked(ask([{}])).onClose!();
    expect(listeners.size).toBe(0);

    shown.info.mockImplementation((_name: string, options: ToastOptions) => options.onClose!());
    announceJobResult({ ...finished, result: "asked", askId: "ask-1" });
    expect(listeners.size).toBe(0);
  });
});
