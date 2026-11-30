import { GithubSetStar, GithubStarred } from "../bridge/commands";
import { BrowserOpenURL } from "../bridge/runtime";
import { GITHUB_REPO_URL } from "./githubIssue";
import { toast } from "./notifications/toast";
import { useSettingsStore } from "./store/settings";

const STARRED_TOAST = "github-starred";

let recheckOnReturn = false;

/** Stars lpm as the account signed in to `gh`, with an Undo, or opens the
 *  repo to star it there when `gh` can't. */
export async function starOnGithub(): Promise<void> {
  const login = await setStar(true);
  if (!login) {
    openGithubStarPage();
    return;
  }
  await useSettingsStore.getState().update({ githubStarred: true });
  toast.success(`Starred lpm as @${login}`, {
    id: STARRED_TOAST,
    description: "Thanks. It helps other developers find lpm.",
    action: { label: "Undo", onClick: () => void takeStarBack() },
  });
}

async function takeStarBack(): Promise<void> {
  if (await setStar(false)) {
    await useSettingsStore.getState().update({ githubStarred: false });
    return;
  }
  toast.error("Couldn't take the star back", {
    id: STARRED_TOAST,
    description: "Remove it on lpm's GitHub page instead.",
    action: { label: "Open GitHub", onClick: () => BrowserOpenURL(GITHUB_REPO_URL) },
  });
}

function setStar(starred: boolean): Promise<string> {
  return GithubSetStar(starred).catch(() => "");
}

/** Asks `gh` whether its signed-in account has starred lpm, and remembers a yes
 *  so the Star on GitHub row and toast stay gone. A no, or no `gh`, changes
 *  nothing: a star can't be told apart from a missing `gh`. */
export async function refreshGithubStarred(): Promise<boolean> {
  const { githubStarred, update } = useSettingsStore.getState();
  if (githubStarred) return true;
  const starred = (await GithubStarred().catch(() => false)) === true;
  if (starred) await update({ githubStarred: true });
  return starred;
}

/** Opens lpm's repo to star it, and looks again once lpm is back in front. */
function openGithubStarPage(): void {
  BrowserOpenURL(GITHUB_REPO_URL);
  if (recheckOnReturn) return;
  recheckOnReturn = true;
  window.addEventListener(
    "focus",
    () => {
      recheckOnReturn = false;
      void refreshGithubStarred();
    },
    { once: true },
  );
}
