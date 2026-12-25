import { machineWords } from "./machineWords";
import { platform as currentPlatform, type Platform } from "./platform";
import { dayOffset } from "./sendLater/time";

// Backing up and restoring the notes key (vault_cmds.rs), in words.

export interface PickedBackup {
  path: string;
  name: string;
}

export type RestoreOutcome =
  | "restored"
  | "wrongPassword"
  | "notABackup"
  | "unreadable"
  | "otherKey"
  | "otherNotes";

export interface RestoreProblem {
  // What has to change before it can work.
  about: "file" | "password" | "key";
  text: string;
}

const KEY_PLACE: Record<Platform, string> = {
  macos: "from Keychain Access, where it's called “lpm vault key”",
  windows: "from Credential Manager, where it's called “lpm/vault”",
  linux: "by deleting ~/.lpm/vault-key",
};

export function restoreProblem(outcome: RestoreOutcome, p: Platform = currentPlatform): RestoreProblem | null {
  const { ThisMachine, thisMachine } = machineWords(p === "macos");
  switch (outcome) {
    case "wrongPassword":
      return { about: "password", text: "That password doesn't open this file. Check it and try again." };
    case "notABackup":
      return { about: "file", text: "This file isn't a backup of an lpm key, or it's damaged. Choose another one." };
    case "unreadable":
      return { about: "file", text: "lpm couldn't read this file. Check that it's still there, or choose another one." };
    case "otherNotes":
      return { about: "file", text: `This backup is for other notes, so nothing was restored. Choose the one made with the key ${thisMachine} had.` };
    case "otherKey":
      return {
        about: "key",
        text: `${ThisMachine} already has a different key, so nothing was restored. Notes here are locked with it, so back it up before you remove it ${KEY_PLACE[p]}.`,
      };
    default:
      return null;
  }
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

/** "today", "yesterday", "on 2 November 2026". */
export function backedUpWhen(at: number, now: number): string {
  const offset = dayOffset(at, now);
  if (offset === 0) return "today";
  if (offset === -1) return "yesterday";
  return `on ${dateFormat.format(at)}`;
}
