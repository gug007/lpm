import type { CommandMap } from "../backend";
import { wait } from "../wait";

interface DemoAccount {
  id: string;
  name: string;
  address: string;
  state: "listening";
  problem: null;
}

// The sample Mac has no mail account yet. Connecting one signs in at once and
// listens, so Settings › Mail accounts can be tried end to end.
let accounts: DemoAccount[] = [];

export const mailCommands: CommandMap = {
  mail_accounts: () => accounts.map((a) => ({ ...a })),
  mail_account_add: async ({ name, address }) => {
    await wait(900);
    const mail = String(address ?? "").trim().toLowerCase();
    if (!mail.includes("@")) throw new Error("Type the Gmail address the app password is for.");
    const account: DemoAccount = {
      id: `demo-${accounts.length + 1}`,
      name: String(name ?? "").trim() || mail,
      address: mail,
      state: "listening",
      problem: null,
    };
    accounts = [...accounts.filter((a) => a.address !== mail), account];
    return { ...account };
  },
  mail_account_remove: ({ id }) => {
    accounts = accounts.filter((a) => a.id !== id);
    return null;
  },
};
