import { ChevronRight } from "lucide-react";
import { peerSlugOf } from "../../peer/markers";
import { openClaudeAccountSettings } from "../../store/claudeAccountPin";
import { TEXT_ACTION } from "../ui/buttons";

/** Under an account field: to the accounts of the project's machine. */
export function ManageAccountsLink({ projectName }: { projectName: string }) {
  return (
    <button
      type="button"
      onClick={() => openClaudeAccountSettings(peerSlugOf(projectName))}
      className={`-ml-1.5 mt-1 ${TEXT_ACTION}`}
    >
      Manage accounts
      <ChevronRight size={12} strokeWidth={2} className="-mr-0.5" />
    </button>
  );
}
