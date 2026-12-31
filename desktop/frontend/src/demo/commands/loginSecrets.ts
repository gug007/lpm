import type { LoginCodeNow, VaultLogin, VaultLoginHas } from "../../sites";
import type { CommandMap } from "../backend";
import { codeAt, secondsLeft } from "../totp";
import { wait } from "../wait";

const NOT_A_KEY =
  "That's not a setup key. It's the long code of letters and numbers the site shows beside its QR code, not the 6 digits that change.";

const VAULT: (VaultLogin & { code: boolean })[] = [
  { id: "github", title: "GitHub", username: "acme-bot", vault: "Private", vaultId: "private", sites: ["github.com"], code: true },
  { id: "linear", title: "Linear", username: "dev@acme.dev", vault: "Dev", vaultId: "dev", sites: ["linear.app"], code: false },
  { id: "sentry", title: "Sentry", username: "dev@acme.dev", vault: "Dev", vaultId: "dev", sites: ["sentry.io"], code: true },
  { id: "sentry-staging", title: "Sentry (staging)", username: "qa@acme.dev", vault: "Dev", vaultId: "dev", sites: ["staging.sentry.io"], code: false },
];

/** The base32 in a setup key or otpauth:// link, or what's wrong with it. */
export function setupKey(text: string): { secret: string; problem: string } {
  const link = text.trim().startsWith("otpauth://totp/") ? new URL(text.trim()).searchParams.get("secret") : null;
  const secret = (link ?? text).replace(/[\s=-]/g, "").toUpperCase();
  const valid = /^[A-Z2-7]{2,}$/.test(secret) && !/^\d+$/.test(secret);
  return { secret, problem: valid ? "" : NOT_A_KEY };
}

/** The setup keys and 1Password logins a saved login takes its secrets from. */
export const loginSecretCommands: CommandMap = {
  login_code: async ({ key }): Promise<LoginCodeNow> => {
    const { secret, problem } = setupKey(String(key));
    if (problem) throw problem;
    const now = Date.now() / 1000;
    return { code: await codeAt(secret, now), left: secondsLeft(now) };
  },
  login_vault_items: async (): Promise<VaultLogin[]> => {
    await wait(300);
    return VAULT.map(({ code: _, ...login }) => login);
  },
  login_vault_item: async ({ item }): Promise<VaultLoginHas> => {
    const found = VAULT.find((login) => login.id === item);
    if (!found) throw "That isn't in 1Password any more.";
    return { username: found.username, password: true, code: found.code };
  },
};
