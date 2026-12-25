// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_COMPOSER } from "../composerValue";

const KEPT = "lpm:support:kept-report:v1";
const words = (text: string) => ({ ...EMPTY_COMPOSER, text });

async function launch() {
  vi.resetModules();
  return { ...(await import("./supportDraft")), ...(await import("./supportReportKept")) };
}

beforeEach(() => localStorage.clear());

describe("support draft", () => {
  it("keeps unsent words and files until they're sent, in memory alone", async () => {
    const lpm = await launch();
    const value = { text: "The tab goes blank [Image #1]", images: [{ token: 1, path: "/tmp/a.png" }], pending: false };
    lpm.editSupportDraft(value);
    const file = { id: "1", kind: "file" as const, label: "steps.txt", path: "/tmp/steps.txt" };
    lpm.useSupportDraft.setState({ attachments: [file] });

    expect(lpm.openSupportDraft()).toEqual(value);
    expect(lpm.useSupportDraft.getState().attachments).toEqual([file]);
    expect(localStorage.length).toBe(0);

    lpm.clearSupportDraft();
    expect(lpm.openSupportDraft().text).toBe("");
    expect(lpm.useSupportDraft.getState().attachments).toEqual([]);
  });

  it("opens with the report an update kept, once", async () => {
    localStorage.setItem(KEPT, JSON.stringify("It crashed before the update"));
    const lpm = await launch();
    expect(lpm.openSupportDraft().text).toBe("It crashed before the update");
    lpm.editSupportDraft(words(""));
    expect(lpm.openSupportDraft().text).toBe("");
  });

  it("doesn't put a kept report over newer words", async () => {
    localStorage.setItem(KEPT, JSON.stringify("Old"));
    const lpm = await launch();
    lpm.editSupportDraft(words("New"));
    expect(lpm.openSupportDraft().text).toBe("New");
  });

  it("leaves a report kept for the next lpm to it, when the update didn't happen", async () => {
    const lpm = await launch();
    lpm.openSupportDraft();
    lpm.keepReport("Sent already");
    expect(lpm.openSupportDraft().text).toBe("");
    expect((await launch()).openSupportDraft().text).toBe("Sent already");
  });
});
