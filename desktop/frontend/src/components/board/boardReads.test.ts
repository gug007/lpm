import { describe, expect, it } from "vitest";
import { scheduleBoardRead } from "./boardReads";

const SERVER = "peer-0123abcd-taucloud";

function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, wait: () => opened };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("scheduleBoardRead", () => {
  it("holds up only the slow computer's own cards", async () => {
    const gates = Array.from({ length: 7 }, gate);
    const started: number[] = [];
    const reads = gates.map((g, i) =>
      scheduleBoardRead(SERVER, () => {
        started.push(i);
        return g.wait();
      }),
    );
    await settle();
    expect(started).toEqual([0, 1, 2, 3, 4, 5]);

    let local = false;
    await scheduleBoardRead("web", async () => {
      local = true;
    });
    expect(local).toBe(true);

    gates[0].open();
    await settle();
    expect(started).toEqual([0, 1, 2, 3, 4, 5, 6]);

    gates.forEach((g) => g.open());
    await Promise.all(reads);
  });

  it("frees a place when a read fails", async () => {
    const lost = Array.from({ length: 6 }, () =>
      scheduleBoardRead(SERVER, async () => {
        throw new Error("Disconnected");
      }).catch(() => {}),
    );
    await Promise.all(lost);
    let read = false;
    await scheduleBoardRead(SERVER, async () => {
      read = true;
    });
    expect(read).toBe(true);
  });
});
