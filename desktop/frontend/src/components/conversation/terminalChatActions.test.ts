import { describe, expect, it, vi } from "vitest";

vi.mock("../terminal/pathLinkProvider", () => ({ filesExist: vi.fn(), openPrinted: vi.fn() }));
vi.mock("../../store/composer", () => ({ useComposerStore: { getState: () => ({ setOpen: vi.fn() }) } }));
vi.mock("./TabPromptComposer", () => ({ TabPromptComposer: () => null }));

import { loadComposerDraft, subscribeComposerInsert } from "../../store/composerDrafts";
import { terminalChatActions, type TerminalChat } from "./terminalChatActions";

const relativeIn = (cwd: string) => terminalChatActions({ terminalId: "t1", projectName: "web", cwd, sshRoot: "" } as TerminalChat).relative;

describe("a file used in the message", () => {
  const chat = (cwd: string) =>
    terminalChatActions({
      terminalId: "t2",
      historyKey: "t2",
      projectName: "web",
      cwd,
      sshRoot: "",
      session: () => ({ provider: "claude", sessionId: "s" }),
    } as unknown as TerminalChat);

  it("goes in at the caret, as the agent reads it", () => {
    const insert = vi.fn();
    const stop = subscribeComposerInsert("t2", insert);
    chat("/Users/dev/web").mention!("/Users/dev/web/generated/envelope.png");
    chat("/@peer-a1b2c3d4/home/dev/web").mention!("/@peer-a1b2c3d4/home/dev/web/my art.png");
    expect(insert.mock.calls.map((c) => c.slice(0, 2))).toEqual([
      ["@generated/envelope.png ", false],
      ['@"my art.png" ', false],
    ]);
    stop();
  });

  it("waits in the message box that isn't on screen", () => {
    chat("/Users/dev/web").mention!("/Users/dev/web/a.png");
    expect(loadComposerDraft("t2")?.tabs[0].text).toBe("@a.png ");
  });
});

describe("a file's path in a chat", () => {
  it("is shown from the project's folder", () => {
    const relative = relativeIn("/Users/dev/web");
    expect([relative("/Users/dev/web/src/a.ts"), relative("src/a.ts"), relative("/etc/hosts")]).toEqual(["src/a.ts", "src/a.ts", "/etc/hosts"]);
  });

  it("is shown the same way on a connected computer", () => {
    const relative = relativeIn("/@peer-a1b2c3d4/home/dev/web");
    expect([relative("/home/dev/web/src/a.ts"), relative("src/a.ts"), relative("/etc/hosts")]).toEqual(["src/a.ts", "src/a.ts", "/etc/hosts"]);
    const windows = relativeIn("/@peer-a1b2c3d4C:\\dev\\web");
    expect([windows("C:\\dev\\web\\src\\a.ts"), windows("D:\\logs\\x.log")]).toEqual(["src/a.ts", "D:\\logs\\x.log"]);
  });
});
