import type { CommandMap } from "../backend";
import { wait } from "../wait";
import { mailJobs } from "./jobs";
import { searchInbox } from "./mailInbox";

interface DemoAccount {
  id: string;
  name: string;
  address: string;
  problem: null;
}

// The sample Mac has no mail account yet. Connecting one signs in at once, and
// it listens once an automation uses it, so Settings › Mail accounts can be
// tried end to end.
let accounts: DemoAccount[] = [];

const usesOf = (account: DemoAccount) =>
  mailJobs()
    .filter((job) => ["", account.name.toLowerCase(), account.address].includes(job.account.toLowerCase()))
    .map(({ account: named, ...use }) => ({ ...use, anyAccount: named === "" }));

const listed = (account: DemoAccount) => ({
  ...account,
  state: usesOf(account).some((use) => !use.paused) ? "listening" : "off",
});

export const mailCommands: CommandMap = {
  mail_accounts: () => accounts.map(listed),
  mail_account_uses: () => ({
    accounts: Object.fromEntries(accounts.map((a) => [a.id, usesOf(a)])),
    unreadable: 0,
  }),
  mail_search_preview: async ({ search }) => {
    await wait(500);
    return searchInbox(String(search ?? ""), Date.now());
  },
  mail_account_add: async ({ name, address }) => {
    await wait(900);
    const mail = String(address ?? "").trim().toLowerCase();
    if (!mail.includes("@")) throw new Error("Type the Gmail address the app password is for.");
    const account: DemoAccount = {
      id: `demo-${accounts.length + 1}`,
      name: String(name ?? "").trim() || mail,
      address: mail,
      problem: null,
    };
    accounts = [...accounts.filter((a) => a.address !== mail), account];
    return listed(account);
  },
  mail_account_remove: ({ id }) => {
    accounts = accounts.filter((a) => a.id !== id);
    return null;
  },
};
