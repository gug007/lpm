// The agent CLIs whose accounts are added and signed in to in Settings.
export type AccountTool = "claude" | "codex";

interface AccountToolWords {
  // The tool: "Add a Codex account".
  name: string;
  // What its login belongs to: "the same ChatGPT account".
  login: string;
  // Where that login is switched in a browser.
  site: string;
  // Under the sign-in terminal's title.
  signIn: string;
}

export const ACCOUNT_TOOLS: Record<AccountTool, AccountToolWords> = {
  claude: {
    name: "Claude",
    login: "Claude account",
    site: "claude.ai",
    signIn: "Finish in your browser. If it asks for a code, paste it below.",
  },
  codex: {
    name: "Codex",
    login: "ChatGPT account",
    site: "chatgpt.com",
    signIn: "Finish in your browser. If a code is shown below, type it there.",
  },
};

// An account picked for one session alone, by the id its limits are filed under.
export interface SessionAccount {
  tool: AccountTool;
  id: string;
}

export const isAccountTool = (tool: string | null | undefined): tool is AccountTool =>
  tool === "claude" || tool === "codex";
