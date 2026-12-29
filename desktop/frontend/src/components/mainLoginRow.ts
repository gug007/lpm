import { MAIN_LOGIN, MAIN_LOGIN_NAME } from "../claudePoolText";
import type { AccountChip, AccountRename } from "./AccountListRow";

interface MainLoginRow {
  canRename: boolean;
  chips: AccountChip[];
  naming: Pick<AccountRename, "initial" | "placeholder">;
}

/** What naming account `id` takes on its row in Settings. The main login can go
 *  without a name, and a chip says which one it is once it has one. A machine
 *  too old to keep that name (`mainLabel` undefined) has none to change. */
export function mainLoginRow(id: string, mainLabel: string | undefined): MainLoginRow {
  if (id !== MAIN_LOGIN) return { canRename: true, chips: [], naming: {} };
  return {
    canRename: mainLabel !== undefined,
    chips: mainLabel ? [{ text: MAIN_LOGIN_NAME, tone: "plain" }] : [],
    naming: { initial: mainLabel, placeholder: MAIN_LOGIN_NAME },
  };
}
