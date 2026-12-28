import { describe, expect, it, vi } from "vitest";

vi.mock("../terminal/pathLinkProvider", () => ({ filesExist: vi.fn(), openPrinted: vi.fn() }));
vi.mock("./TabPromptComposer", () => ({ TabPromptComposer: () => null }));

import { terminalChatActions, type TerminalChat } from "./terminalChatActions";

const relativeIn = (cwd: string) => terminalChatActions({ terminalId: "t1", projectName: "web", cwd, sshRoot: "" } as TerminalChat).relative;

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
