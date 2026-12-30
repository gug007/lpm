import "../store/claudeSwitchNotice";
import { useClaudePoolStore } from "../store/claudePool";
import { useAccountSignIn } from "../store/accountSignIn";
import { useSessionModelQuestion } from "../store/sessionModelQuestion";
import { AccountSignInWindow } from "./AccountSignInWindow";
import { ClaudeAccountPoolDialog } from "./ClaudeAccountPoolDialog";
import { ClaudeOrgAccountQuestion } from "./ClaudeOrgAccountQuestion";
import { ClaudePoolConsentDialog } from "./ClaudePoolConsentDialog";
import { ClaudeTabAccountQuestion } from "./ClaudeTabAccountQuestion";
import { SessionModelDialog } from "./SessionModelDialog";

/** What choosing an account in a project or tab menu, or the model of many
 *  sessions, can open, for every window that shows those menus. */
export function ClaudeAccountDialogs() {
  const choosingList = useClaudePoolStore((s) => s.listDialogFor !== null);
  const changingModel = useSessionModelQuestion((s) => s.asked);
  const signingIn = useAccountSignIn((s) => s.asked !== null);
  return (
    <>
      {choosingList && <ClaudeAccountPoolDialog />}
      <ClaudePoolConsentDialog />
      <ClaudeTabAccountQuestion />
      <ClaudeOrgAccountQuestion />
      {signingIn && <AccountSignInWindow />}
      {changingModel && <SessionModelDialog projectNames={changingModel.projectNames} asked={changingModel.sessions} />}
    </>
  );
}
