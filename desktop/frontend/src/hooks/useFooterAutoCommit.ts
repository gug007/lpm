import { useRef, useState } from "react";
import { GenerateCommitMessage, GitChangedFiles } from "../../bridge/commands";
import type { main } from "../../bridge/models";
import { autoCommitTitle, runAutoCommit } from "../autoCommit";
import type { AutoPRAIParams } from "../components/AutoPRModal";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { forgeWords, loadGitHost } from "../gitForge";
import { toast } from "../notifications/toast";
import type { ToastAction, ToastId } from "../notifications/types";
import { scanSecrets, secretsText } from "../scanSecrets";
import { findingKey, openFindings, type SecretFinding } from "../secretScan";
import { useAppStore } from "../store/app";
import { aiEffectiveEffort, aiEffectiveFast } from "../types";
import { createAIGeneration } from "./useAIGeneration";
import { aiRunPick, type AIPicker } from "./useAIPicker";

interface FooterAutoCommitOptions {
  projectName: string;
  projectPath: string;
  /** The project is the one on screen. */
  active: boolean;
  ai: AIPicker;
  setBusy: (busy: boolean) => void;
  refresh: () => void;
}

/** The footer menu's Auto Commit and Auto Create PR. They take every changed
 *  file unseen, so both look for secrets first and stop at any: `reviewing` then
 *  opens the Commit dialog on them, or the person goes ahead anyway. */
export function useFooterAutoCommit({ projectName, projectPath, active, ai, setBusy, refresh }: FooterAutoCommitOptions) {
  const [reviewing, setReviewing] = useState(false);
  const [pr, setPr] = useState<AutoPRAIParams | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const shownName = () => displayNameForProjectName(projectName, useAppStore.getState().projects);

  const changedPaths = async (): Promise<string[]> =>
    ((await GitChangedFiles(projectPath)) || []).map((f: main.ChangedFile) => f.path);

  // `seen` are the findings gone ahead with; one that is new since stops it again.
  const newFindings = async (paths: string[], seen: SecretFinding[]) =>
    paths.length === 0
      ? []
      : openFindings(await scanSecrets(projectPath, paths), new Set(paths), new Set(seen.map(findingKey)));

  // The warning outlives a switch to another project, whose dialog this isn't.
  const review = () => {
    const { projects, selectProject } = useAppStore.getState();
    if (!activeRef.current && projects.some((p) => p.name === projectName)) selectProject(projectName);
    setReviewing(true);
  };

  const warn = (findings: SecretFinding[], anyway: ToastAction, id?: ToastId) =>
    toast.warning(`${shownName()}: not committed`, {
      id,
      description: secretsText(findings),
      action: { label: "Review in Commit", onClick: review },
      actions: [anyway],
    });

  const commit = async (andPush: boolean, seen: SecretFinding[] = []) => {
    const picked = { ...ai };
    let paths: string[];
    try {
      paths = await changedPaths();
    } catch (err) {
      toast.error(`${shownName()}: auto commit failed: ${err}`);
      return;
    }
    if (paths.length === 0) return;
    const id = toast.loading(autoCommitTitle(shownName(), andPush), { description: "Checking for secrets" });
    const findings = await newFindings(paths, seen);
    if (findings.length > 0) {
      const label = andPush ? "Commit and push anyway" : "Commit anyway";
      warn(findings, { label, onClick: () => void commit(andPush, [...seen, ...findings]) }, id);
      return;
    }
    await runAutoCommit({
      projectName,
      projectPath,
      paths,
      andPush,
      id,
      installed: picked.aiCLIs,
      generate: (retry) => {
        const pick = aiRunPick(picked, retry);
        const runner = createAIGeneration(() => projectName);
        if (pick.account) runner.onAccount(pick.account);
        return runner.run((genId) =>
          GenerateCommitMessage(projectName, projectPath, pick.cli, pick.model, pick.effort, pick.fast, paths, "", genId),
        );
      },
    });
    refresh();
  };

  const createPr = async (seen: SecretFinding[] = []) => {
    const { selectedCLI: cli, selectedModel: model, selectedEffort, selectedFast } = ai;
    const params = {
      cli,
      model,
      effort: aiEffectiveEffort(cli, model, selectedEffort),
      fast: aiEffectiveFast(cli, model, selectedFast),
    };
    setBusy(true);
    // A list that can't be read is the run's own error to show.
    const findings = await changedPaths()
      .then((paths) => newFindings(paths, seen))
      .catch(() => []);
    setBusy(false);
    if (findings.length === 0) {
      setPr(params);
      return;
    }
    const { short } = forgeWords((await loadGitHost(projectPath))?.kind);
    warn(findings, { label: `Create ${short} anyway`, onClick: () => void createPr([...seen, ...findings]) });
  };

  return {
    commit,
    createPr,
    pr,
    closePr: () => setPr(null),
    reviewing,
    endReview: () => setReviewing(false),
  };
}
