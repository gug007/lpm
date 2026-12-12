import { useState } from "react";
import { GitPullRequest } from "lucide-react";
import { forgeWords, useGitHost } from "../../gitForge";
import { aiRunPick, useAIPicker } from "../../hooks/useAIPicker";
import { AutoPRModal, type AutoPRAIParams } from "../AutoPRModal";
import { TODO_SMALL } from "./todoStyles";

interface TodoOpenPrProps {
  // Whether there's something to commit; the dialog stays up after a run
  // commits it all.
  shown: boolean;
  projectName: string;
  projectRoot: string;
  onChanged: () => void;
}

// Auto Create PR for where the to-do ran: a new branch, a commit, a push and
// the pull request, written by the agent picked for commit messages.
export function TodoOpenPr({ shown, projectName, projectRoot, onChanged }: TodoOpenPrProps) {
  const ai = useAIPicker(shown, projectName);
  const host = useGitHost(projectRoot, shown);
  const [params, setParams] = useState<AutoPRAIParams | null>(null);
  return (
    <>
      {shown && (
        <button type="button" onClick={() => setParams(aiRunPick(ai))} className={TODO_SMALL}>
          <GitPullRequest size={12} aria-hidden />
          Commit & open {forgeWords(host?.kind).short}…
        </button>
      )}
      <AutoPRModal
        open={params !== null}
        projectName={projectName}
        projectPath={projectRoot}
        ai={params}
        onClose={() => setParams(null)}
        onChanged={onChanged}
      />
    </>
  );
}
