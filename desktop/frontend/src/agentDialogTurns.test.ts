import { expect, it } from "vitest";
import { inTurn } from "./agentDialogTurns";

const soon = () => new Promise((resolve) => setTimeout(resolve, 5));

it("runs what is sent to one question one after the other, also past a failure", async () => {
  const log: string[] = [];
  const act = (name: string, fails = false) =>
    inTurn("t", async () => {
      log.push(`${name} starts`);
      await soon();
      log.push(`${name} ends`);
      if (fails) throw new Error(name);
      return name;
    });
  const first = act("words", true).catch((err: Error) => err.message);
  const second = act("submit");
  expect(await first).toBe("words");
  expect(await second).toBe("submit");
  expect(log).toEqual(["words starts", "words ends", "submit starts", "submit ends"]);
});

it("doesn't hold up another terminal's", async () => {
  const log: string[] = [];
  const slow = inTurn("a", async () => {
    await soon();
    log.push("a");
  });
  await inTurn("b", async () => void log.push("b"));
  await slow;
  expect(log).toEqual(["b", "a"]);
});
