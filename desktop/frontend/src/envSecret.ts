import { isPeerMarked, peerRawName } from "./peer/markers";
import type { Platform } from "./platform";

// An environment value that says where a secret is kept instead of holding it.
// src-tauri/src/envref.rs reads the same two forms.
export type SecretStore = "onePassword" | "keychain";

export interface EnvSecret {
  store: SecretStore;
  // "Dev › Stripe › secret key"
  place: string;
}

export interface SecretState {
  // "unknown" is one in 1Password nobody asked about yet.
  state: "found" | "missing" | "locked" | "noTool" | "failed" | "unknown";
  message: string;
}

export interface SecretStores {
  keychain: Platform;
  onePassword: boolean;
}

export interface OnePasswordItem {
  id: string;
  title: string;
  vault: string;
  vaultId: string;
}

export interface OnePasswordField {
  label: string;
  section: string;
  reference: string;
  secret: boolean;
}

const FORMS: [string, SecretStore][] = [
  ["op://", "onePassword"],
  ["keychain://", "keychain"],
];

export function envSecret(value: string): EnvSecret | null {
  const text = value.trim();
  const form = FORMS.find(([start]) => text.startsWith(start));
  if (!form) return null;
  const path = text.slice(form[0].length).split(form[1] === "onePassword" ? "?" : "\n")[0];
  const place = path
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" › ");
  return { store: form[1], place };
}

// Named after the project as well, so two projects' DATABASE_URL stay two
// secrets. A copy keeps the original's reference, and so shares its secret.
export function keychainReference(projectName: string, key: string): string {
  const project = peerRawName(projectName);
  return `keychain://${project ? `${project}/` : ""}${key.trim()}`;
}

const HERE: Record<Platform, string> = {
  macos: "Keychain on this Mac",
  windows: "Credential Manager on this PC",
  linux: "Kept on this computer",
};

const THERE: Record<Platform, string> = {
  macos: "Keychain on the project’s Mac",
  windows: "Credential Manager on the project’s PC",
  linux: "Kept on the project’s computer",
};

export function keychainLabel(platform: Platform, projectName: string): string {
  return (isPeerMarked(projectName) ? THERE : HERE)[platform];
}

export function keychainName(platform: Platform): string {
  return { macos: "Keychain", windows: "Credential Manager", linux: "This computer" }[platform];
}
