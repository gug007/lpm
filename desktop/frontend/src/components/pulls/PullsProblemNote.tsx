import type { ReactNode } from "react";
import { GitMerge, GitPullRequest, TriangleAlert } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { cliLoginCommand, forgeWords } from "../../gitForge";
import type { PullsProblem } from "../../pulls";
import { BTN_SECONDARY_SM } from "../ui/buttons";
import { EmptyState } from "../ui/EmptyState";

interface PullsProblemNoteProps {
  problem: PullsProblem;
  /** Runs a command in a new terminal tab beside this one. */
  onRunCommand: (command: string) => void;
}

const CLI = forgeWords("github");

export function PullsProblemNote({ problem, onRunCommand }: PullsProblemNoteProps) {
  const action = (label: string, onClick: () => void): ReactNode => (
    <button type="button" onClick={onClick} className={`${BTN_SECONDARY_SM} mt-3`}>
      {label}
    </button>
  );
  switch (problem) {
    case "noCli":
      return (
        <EmptyState
          icon={<TriangleAlert size={18} />}
          title="Connect GitHub to see pull requests"
          body="lpm reads them through the GitHub CLI. Install it, sign in, then come back to this tab."
        >
          {action("Get the GitHub CLI", () => BrowserOpenURL(CLI.cliUrl))}
        </EmptyState>
      );
    case "signedOut":
      return (
        <EmptyState
          icon={<TriangleAlert size={18} />}
          title="Sign in to see pull requests"
          body="The GitHub CLI isn't signed in. Sign in, then come back to this tab."
        >
          {action("Sign in to GitHub", () => onRunCommand(cliLoginCommand(null)))}
        </EmptyState>
      );
    case "gitLab":
      return (
        <EmptyState
          icon={<GitMerge size={18} />}
          title="GitHub only for now"
          body="Merge requests from GitLab aren't listed here yet."
        />
      );
    case "notOnGitHub":
      return (
        <EmptyState
          icon={<GitPullRequest size={18} />}
          title="This project isn't on GitHub"
          body="Its pull requests show up here once its repository is."
        />
      );
  }
}
