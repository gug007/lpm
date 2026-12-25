import { describe, expect, it } from "vitest";
import type { JobInfo } from "./jobsFormat";
import { telegramLossText, telegramSenders } from "./telegramLoss";

const job = (label: string, sendTo?: string[]): JobInfo => ({ id: label, label, valid: true, enabled: true, sendTo });
const bot = "@acme_ops_bot";

describe("telegramLossText", () => {
  it("counts the chats and says when synced computers lose them too", () => {
    expect(telegramLossText({ bot, chats: 3, synced: true, jobs: null })).toBe(
      "lpm forgets @acme_ops_bot and its 3 chats, on your synced computers too. Automations that send results there will have nowhere to post. To come back you need the bot's token, and Start tapped again.",
    );
    expect(telegramLossText({ bot, chats: 1, synced: false, jobs: [] })).toBe(
      "lpm forgets @acme_ops_bot and its chat. To come back you need the bot's token, and Start tapped again.",
    );
    expect(telegramLossText({ bot, chats: 0, synced: false, jobs: [] })).toBe(
      "lpm forgets @acme_ops_bot. To come back you need the bot's token.",
    );
  });

  it("tells the automations left with nowhere from those that still post in lpm", () => {
    const jobs = [job("Nightly", ["telegram:ops"]), job("Watch", ["lpm", "telegram"])];
    expect(telegramLossText({ bot, chats: 1, synced: false, jobs })).toContain(
      "its chat. “Nightly” will have nowhere to post. “Watch” will post in lpm only. To come back",
    );
    const many = ["A", "B", "C", "D", "E"].map((name) => job(name, ["telegram"]));
    expect(telegramLossText({ bot, chats: 1, synced: false, jobs: many })).toContain(
      "“A”, “B”, “C” and 2 more will have nowhere to post.",
    );
  });
});

describe("telegramSenders", () => {
  it("keeps those that post to a chat, and doesn't guess for an older computer's", () => {
    const rows = [job("Nightly", ["telegram:ops"]), job("Local", ["lpm"]), { ...job("Broken"), valid: false }];
    expect(telegramSenders(rows)?.map((j) => j.id)).toEqual(["Nightly"]);
    expect(telegramSenders([...rows, job("Old")])).toBeNull();
  });
});
