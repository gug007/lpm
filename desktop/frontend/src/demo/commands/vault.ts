import type { PickedBackup, RestoreOutcome } from "../../keyBackup";
import type { CommandMap } from "../backend";

// The sample Mac's notes key: backing it up "saves" to Documents, and a restore
// takes any password a backup could have.
const NAME = "lpm-vault-studio-20261102-101530.json";
const FOLDER = "/Users/demo/Documents";
const MIN_PASSWORD = 8;
let backedUpAt: number | null = null;

export const vaultCommands: CommandMap = {
  vault_backed_up_at: () => backedUpAt,
  vault_export_key: () => {
    backedUpAt = Date.now();
    return `${FOLDER}/${NAME}`;
  },
  vault_pick_backup: (): PickedBackup => ({ path: `${FOLDER}/${NAME}`, name: NAME }),
  vault_import_key: ({ passphrase }): RestoreOutcome =>
    String(passphrase).length < MIN_PASSWORD ? "wrongPassword" : "restored",
};
