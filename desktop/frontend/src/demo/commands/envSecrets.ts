import { envSecret, type OnePasswordField, type OnePasswordItem, type SecretState } from "../../envSecret";
import type { CommandMap } from "../backend";

const VAULT: Record<string, { vault: string; fields: [label: string, secret: boolean, section?: string][] }> = {
  AWS: { vault: "Dev", fields: [["access key id", false], ["secret access key", true]] },
  GitHub: { vault: "Private", fields: [["username", false], ["password", true], ["token", true]] },
  Postgres: { vault: "Dev", fields: [["username", false], ["password", true], ["url", true]] },
  Sentry: { vault: "Dev", fields: [["auth token", true]] },
  Stripe: {
    vault: "Dev",
    fields: [["publishable key", false], ["secret key", true], ["secret key", true, "Live"], ["webhook secret", true]],
  },
};

const items: OnePasswordItem[] = Object.entries(VAULT).map(([title, { vault }]) => ({
  id: title,
  title,
  vault,
  vaultId: vault,
}));

function fieldsOf(title: string): OnePasswordField[] {
  const item = VAULT[title];
  return (item?.fields ?? []).map(([label, secret, section = ""]) => ({
    label,
    section,
    secret,
    reference: ["op:/", item.vault, title, section, label].filter(Boolean).join("/"),
  }));
}

const kept = new Set(["keychain://saas-app/DATABASE_URL"]);
const asked = new Set<string>();

function look(value: string, ask: boolean): SecretState {
  const secret = envSecret(value);
  if (secret?.store === "keychain") {
    if (kept.has(value)) return { state: "found", message: "" };
    return { state: "missing", message: ask ? `The keychain on this Mac has no “${secret.place}”.` : "" };
  }
  if (!ask) return { state: asked.has(value) ? "found" : "unknown", message: "" };
  if (!items.some(({ title }) => fieldsOf(title).some((f) => f.reference === value))) {
    return { state: "missing", message: `1Password has no “${secret?.place}”.` };
  }
  asked.add(value);
  return { state: "found", message: "" };
}

export const envSecretCommands: CommandMap = {
  env_secret_stores: () => ({ keychain: "macos", onePassword: true }),
  env_secret_states: ({ values, ask }) =>
    Object.fromEntries((values as string[]).filter(envSecret).map((value) => [value, look(value, ask === true)])),
  save_env_secret: ({ reference }) => {
    kept.add(String(reference));
    return null;
  },
  one_password_items: () => items,
  one_password_fields: ({ item }) => fieldsOf(String(item)),
};
