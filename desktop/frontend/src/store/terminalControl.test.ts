import { describe, expect, it, vi } from "vitest";

const heard = vi.hoisted(() => ({ changed: (_: unknown) => {} }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_name: string, on: (m: unknown) => void) => {
    heard.changed = on;
    return () => {};
  },
}));
vi.mock("../mirror", () => ({ REALM: { kind: "window", id: "main", label: "Main window" } }));

import { adoptControlOwner, amControlOwner } from "./terminalControl";

const here = { kind: "window", id: "main", label: "Main window" };
const away = { kind: "away", id: "Mac Studio", label: "Mac Studio" };

describe("who holds a terminal", () => {
  it("is what the command answers when nothing was broadcast", async () => {
    await adoptControlOwner("t1", Promise.resolve(away));
    expect(amControlOwner("t1")).toBe(false);
    await adoptControlOwner("t1", Promise.resolve(here));
    expect(amControlOwner("t1")).toBe(true);
  });

  it("stays with the computer that took it while the answer was on its way", async () => {
    const adopted = adoptControlOwner("t2", Promise.resolve(here));
    heard.changed({ id: "t2", owner: here });
    heard.changed({ id: "t2", owner: away });
    await adopted;
    expect(amControlOwner("t2")).toBe(false);
  });
});
