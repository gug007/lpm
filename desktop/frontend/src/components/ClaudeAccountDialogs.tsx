import { useClaudePoolStore } from "../store/claudePool";
import { ClaudeAccountPoolDialog } from "./ClaudeAccountPoolDialog";
import { ClaudeOrgAccountQuestion } from "./ClaudeOrgAccountQuestion";
import { ClaudePoolConsentDialog } from "./ClaudePoolConsentDialog";
import { ClaudeTabAccountQuestion } from "./ClaudeTabAccountQuestion";

/** What choosing a Claude account in a project or tab menu can open, for every
 *  window that shows those menus. */
export function ClaudeAccountDialogs() {
  const choosingList = useClaudePoolStore((s) => s.listDialogFor !== null);
  return (
    <>
      {choosingList && <ClaudeAccountPoolDialog />}
      <ClaudePoolConsentDialog />
      <ClaudeTabAccountQuestion />
      <ClaudeOrgAccountQuestion />
    </>
  );
}
