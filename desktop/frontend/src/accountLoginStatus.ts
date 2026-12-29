import { ACCOUNT_TOOLS, type AccountTool } from "./accountTools";
import { projectNames } from "./projectNames";

// An account's sign-in as the accounts list reads it.
export interface AccountLoginStatus {
  signedIn: boolean;
  email: string;
  // "Max 20x", "Pro"…; empty when the plan isn't known.
  planLabel: string;
  // The other login that is the same account, by name.
  sameAsName?: string;
}

// "Signed in as ada@example.com · Max 20x", leaving out whatever isn't known.
export function signedInLine({ email, planLabel }: AccountLoginStatus): string {
  const who = email ? `Signed in as ${email}` : "Signed in";
  return planLabel ? `${who} · ${planLabel}` : who;
}

// "Signed in as ada@example.com, the same Claude account as Main login".
export function sameLoginLine({ email, sameAsName }: AccountLoginStatus, tool: AccountTool): string {
  const who = email ? `Signed in as ${email}, the` : "Signed in as the";
  return `${who} same ${ACCOUNT_TOOLS[tool].login} as ${sameAsName}`;
}

// "Signed in as ada@example.com now. Waiting for the browser…"
export function waitingLine({ email }: AccountLoginStatus): string {
  return email ? `Signed in as ${email} now. Waiting for the browser…` : "Waiting for the browser…";
}

// "Work was ada@work.example.com and is now ada@example.com".
export function changedLine(account: string, was: string, { email }: AccountLoginStatus): string {
  return `${account} was ${was} and is now ${email}`;
}

// "shop, docs, api and 2 more projects will run on this login. Switch accounts on
// claude.ai to go back to the old one."
export function changedHint(projects: string[], tool: AccountTool): string {
  const back = `Switch accounts on ${ACCOUNT_TOOLS[tool].site} to go back to the old one.`;
  if (projects.length === 0) return back;
  return `${projectNames(projects)} will run on this login. ${back}`;
}

// The login an account had, to tell when it comes back as someone else. One it
// shared with another account was there to be replaced.
export function loginToKeep(status: AccountLoginStatus): string {
  return status.sameAsName ? "" : status.email;
}

// Signed in, as an account no other profile holds.
export function signedInAlone(status: AccountLoginStatus): boolean {
  return status.signedIn && !status.sameAsName;
}
