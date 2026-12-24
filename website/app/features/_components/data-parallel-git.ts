import {
  Copy,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Layers,
} from "lucide-react";
import {
  GIT_TERMINAL_MAC_PATH,
  PARALLEL_PATH,
  REVIEW_CHANGES_PATH,
  WORKTREE_AGENTS_PATH,
  WORKTREE_ALTERNATIVE_PATH,
} from "@/lib/links";
import type { FeatureArea } from "./feature-types";

export const PARALLEL_AREA: FeatureArea = {
  id: "parallel",
  title: "Run agents side by side, each in its own folder",
  description:
    "Make standalone copies or Git worktrees of a project, give each one its own task, and keep the result you like best.",
  highlights: [
    {
      icon: Copy,
      title: "Duplicate a project",
      body: "Make up to 50 independent copies at once. They bring your .env files and node_modules along and leave build output and caches behind.",
      note: "On a Mac, copies are copy-on-write clones that share disk space; on Windows and Linux they're usually full copies.",
      href: WORKTREE_ALTERNATIVE_PATH,
      linkLabel: "Git worktree alternative",
    },
    {
      icon: GitBranch,
      title: "Git worktrees",
      body: "Create one or many linked worktrees, each on its own new branch from the current commit and sharing the repo's history.",
      note: "Your .env, .local and key files come along by default; uncommitted work and node_modules don't.",
      href: WORKTREE_AGENTS_PATH,
      linkLabel: "Worktrees for AI agents",
    },
    {
      icon: Layers,
      title: "Run in duplicates",
      body: "Pick Run in duplicates from the Send menu to start one prompt 2 to 10 times: the current terminal plus new copies of the project, one agent per copy. Keep the run that wins.",
      href: `${PARALLEL_PATH}#fan-out`,
      linkLabel: "How parallel runs work",
    },
  ],
  features: [
    {
      title: "A worktree from an issue",
      body: "Pick an open GitHub or GitLab issue in the New worktree dialog: the branch is named after it, and the agent starts with the issue's text as its task.",
      scope: "git-host",
      since: "0.7.67",
    },
    {
      title: "Copy options",
      body: "Keep committed work only, pull the latest changes, or reinstall Node dependencies in each copy, and group the copies into a sidebar folder.",
    },
    {
      title: "A task for every copy",
      body: "While duplicating, have each copy run an action, a shell command, or an agent prompt with images. Use the same task for all of them or one each.",
    },
    {
      title: "Copies stay organized",
      body: "Copies and worktrees nest under their original with their own labels. A collapsed stack sums up what's working, blocked, or waiting on you.",
    },
    {
      title: "Copies inherit your setup",
      body: "Every copy keeps the original's services and actions, and can keep its Claude account, so it's ready to start.",
    },
    {
      title: "Shared memory across copies",
      body: "Copies and worktrees share the original's session memory, so an agent in one copy can pick up where another left off.",
    },
    {
      title: "Copies on another computer",
      body: "If a paired computer has this project too, you can place each new copy there instead.",
    },
    {
      title: "Ports of their own, if you want",
      body: "Copies use the original's ports, and lpm flags a clash before starting. Turn on Give each copy its own ports and copy 1 runs on 3100 where the original uses 3000, with its port in PORT for the command to read.",
      note: "Off by default. lpm doesn't isolate containers or databases.",
    },
    {
      title: "Clean up in one step",
      body: "Deleting a copy removes its folder. Deleting a worktree also deletes its branch, so push anything you want to keep.",
    },
    {
      title: "From the CLI or your phone",
      body: "lpm duplicate and lpm worktree make 1 to 50 copies from any terminal or agent, and lpm Link on your phone can make folder copies too.",
    },
  ],
};

export const GIT_AREA: FeatureArea = {
  id: "git",
  title: "Review what the agent wrote, then ship it",
  description:
    "See every uncommitted change as one diff, commit with an AI-written message, then open a pull request on GitHub or a merge request on GitLab, follow its checks and merge it without leaving the app.",
  highlights: [
    {
      icon: FileDiff,
      title: "Review every change",
      body: "All uncommitted changes as one scrolling diff stack beside a tree of changed files, split or unified. Edit and save in the diff, and lpm won't overwrite a file an agent changed meanwhile.",
      keys: ["⌘⇧R"],
      href: REVIEW_CHANGES_PATH,
      linkLabel: "Review changes",
    },
    {
      icon: GitCommitHorizontal,
      title: "AI commit messages",
      body: "Pick files, then let your installed agent CLI write a conventional-commit message from the diff. Auto Commit does it all in one click, and can push too.",
      note: "Uses Claude Code, Codex, Gemini CLI, or OpenCode on your computer.",
      href: GIT_TERMINAL_MAC_PATH,
      linkLabel: "Git in lpm",
    },
    {
      icon: GitPullRequest,
      title: "Auto Create PR",
      body: "Go from uncommitted work to an open pull request in one step: a new AI-named branch if you're on the default one, a commit, a push, and a written title and description.",
      scope: "git-host",
    },
  ],
  features: [
    {
      title: "Commit dialog",
      body: "Tick files, whole folders or single changes in a file, see each diff inline, discard what you don't want, then commit or commit and push.",
      note: "New, renamed and deleted files go in whole.",
      keys: ["⌘↩"],
    },
    {
      title: "Pull request dialog",
      body: "Pick a base branch, see the commits it will include, and have AI write the title and description.",
      scope: "git-host",
    },
    {
      title: "PR status in the footer",
      body: "When your branch has a pull request, the footer shows PR #N colored by state. Click an open one to see its checks, review and conflicts and merge it; a merged or closed one opens on GitHub or GitLab.",
      scope: "git-host",
    },
    {
      title: "CI checks in the footer",
      body: "See every check on the pull request, or on the last commit you pushed when there's none. When some fail, re-run the failed jobs, or pick Fix with Claude Code or another agent to open a new tab with the failing checks.",
      scope: "git-host",
      since: "0.7.51",
    },
    {
      title: "CI alerts",
      body: "lpm follows every commit you push from this computer, whatever pushed it, and tells you when CI fails on it and when that branch passes again: in the app, with a banner when you're elsewhere, and on your phone once you turn on CI results in lpm Link.",
      scope: "git-host",
      since: "0.7.51",
    },
    {
      title: "Keep fixing until green",
      body: "Turn it on above the Fix with choices and lpm follows that agent: once it pushes, the new run is watched, and any check that still fails goes back to the same agent until the checks pass, three rounds are used, or the agent needs you.",
      note: "Also on lpm Link's CI sheet.",
      scope: "git-host",
      since: "0.7.67",
    },
    {
      title: "GitHub and GitLab",
      body: "Pull requests, checks, merging and issues work with GitHub through gh and with GitLab, self-hosted too, through glab. On GitLab the footer shows MR !N, a pipeline's jobs are the checks, and the merge request's discussion is in the @ menu.",
      note: "Install the CLI for your host and sign in.",
      since: "0.7.67",
    },
    {
      title: "Merge pull requests",
      body: "Merge from the footer with a method the repository allows: a merge commit, squash or rebase, or merge or squash on GitLab. While checks run, lpm can merge as soon as they pass, and if GitHub lets you bypass the branch's rules, it can merge past them.",
      note: "Waiting needs lpm open and stops if a check fails. Drafts and conflicts can't be merged. lpm Link merges one that's ready.",
      scope: "git-host",
      since: "0.7.66",
    },
    {
      title: "Branch switcher",
      body: "Search local and remote branches by age, check one out from the keyboard, rename or delete one, or create a branch with an AI-suggested name.",
    },
    {
      title: "Merge with AI conflict help",
      body: "Pick a branch to merge in. When Git reports conflicts, Resolve with AI clears the conflict markers and stages the files for your review; the commit stays yours.",
    },
    {
      title: "Sync, publish, pull, push",
      body: "Ahead and behind counts in the footer, one-click Publish and sync, and saved defaults like rebase on pull or force-with-lease on push.",
    },
    {
      title: "Your rules for AI git text",
      body: "Tell lpm how to write commit messages, PR titles and descriptions, and branch names, for every project or just one.",
    },
    {
      title: "Git from the sidebar",
      body: "Right-click any project to pull, push, fetch, switch branch, commit, create a PR, or discard changes without opening it.",
    },
    {
      title: "Files tab",
      body: "A file tree with Git status colors beside a code editor with syntax highlighting. Jump to any file by name or path and save with ⌘S (Ctrl+S on Windows and Linux).",
      note: "A lightweight editor, not an IDE.",
      keys: ["⌘⇧E", "⌘P"],
    },
    {
      title: "Markdown, image, and video preview",
      body: "Markdown renders the way GitHub shows it, images open with zoom, and videos play inline.",
      note: "On Linux, MP4 video needs the codec packages the .deb and .rpm recommend.",
    },
    {
      title: "Open at the exact line",
      body: "Send a file to Cursor, VS Code, Windsurf, Zed, Sublime Text, or WebStorm at the same line and column.",
    },
    {
      title: "Always current",
      body: "Branch, counts, changed files, and diffs refresh on their own as you or an agent edit, commit, or switch branches.",
    },
  ],
};
