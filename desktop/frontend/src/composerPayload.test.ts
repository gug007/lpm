import { beforeEach, describe, expect, it, vi } from "vitest";

const upload = vi.hoisted(() => vi.fn());
vi.mock("../bridge/commands", () => ({ UploadAndQuoteForTerminal: upload }));
vi.mock("./notifications/toast", () => ({ toast: { error: vi.fn() } }));

import { buildTerminalPayload } from "./composerPayload";

beforeEach(() => {
  upload.mockReset();
});

describe("buildTerminalPayload", () => {
  it("puts each image in as the path it has on the terminal's host", async () => {
    upload.mockResolvedValue("/home/deploy/.lpm/uploads/1/a.png");
    await expect(buildTerminalPayload("t1", "Look at [Image #1] now", { "1": "/tmp/a.png" })).resolves.toEqual([
      "Look at ",
      " /home/deploy/.lpm/uploads/1/a.png ",
      " now",
    ]);
  });

  it("sends nothing when an upload fails, rather than a path that isn't on the host", async () => {
    upload.mockRejectedValue(new Error("scp: Connection closed"));
    await expect(buildTerminalPayload("t1", "Look at [Image #1]", { "1": "/tmp/a.png" })).rejects.toThrow("scp: Connection closed");
  });

  it("leaves a prompt without images alone", async () => {
    await expect(buildTerminalPayload("t1", "just text", {})).resolves.toBe("just text");
    expect(upload).not.toHaveBeenCalled();
  });
});
