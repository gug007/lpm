import { PullBranch } from "../bridge/commands";
import { DEFAULT_PULL_CONFIG, pullFlags, type GitPullConfig } from "./gitOptions";
import { toastPullError } from "./gitPullErrors";
import { pulledText } from "./gitToastText";
import { toast } from "./notifications/toast";
import { getSettings } from "./store/settings";

/** Pull the branch with the pull settings, saying how it went. */
export async function pullBranch(
  projectPath: string,
  name: string,
  branch: string,
  behind: number,
  cfg: GitPullConfig = getSettings().gitPull ?? DEFAULT_PULL_CONFIG,
): Promise<void> {
  const id = toast.loading(`Pulling ${name}`, { description: `${branch} from origin` });
  const again = (next: GitPullConfig) => () => void pullBranch(projectPath, name, branch, behind, next);
  try {
    await PullBranch(projectPath, cfg.strategy, pullFlags(cfg));
  } catch (err) {
    toastPullError(err, {
      label: `Couldn't pull ${name}`,
      projectPath,
      id,
      retry: again(cfg),
      retryWithAutostash: again({ ...cfg, autostash: true }),
    });
    return;
  }
  toast.success(pulledText(behind, branch), { id, description: name });
}
