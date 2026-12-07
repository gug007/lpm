import { describe, expect, it, vi } from "vitest";
import { chatCommandOf, registerChatCommands, runChatCommand } from "./chatCommands";

describe("chatCommands", () => {
  it("knows /rewind and /status alone", () => {
    expect(chatCommandOf(" /rewind ")).toBe("rewind");
    expect(chatCommandOf("/status")).toBe("status");
    expect(chatCommandOf("/rewind now")).toBeNull();
    expect(chatCommandOf("/statusline")).toBeNull();
  });

  it("goes to the chat on screen, and to the agent once it's gone", () => {
    const run = vi.fn(() => "done" as const);
    const stop = registerChatCommands("t1", run);
    expect(runChatCommand("t1", "/status")).toBe("done");
    expect(run).toHaveBeenCalledWith("status");
    expect(runChatCommand("t2", "/status")).toBeNull();
    expect(runChatCommand("t1", "hello")).toBeNull();
    stop();
    expect(runChatCommand("t1", "/status")).toBeNull();
  });
});
