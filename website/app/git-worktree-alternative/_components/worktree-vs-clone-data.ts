import type { ComparisonTableRow } from "./comparison-table";
import { COMPARISON_COLUMNS } from "./comparison-data";

export const VS_CLONE_COLUMNS = COMPARISON_COLUMNS.slice(0, 2);

export const VS_CLONE_ROWS: ComparisonTableRow[] = [
  {
    label: "What you get",
    cells: [
      {
        verdict: "neutral",
        value: "Another folder for the same repository",
        detail: "Its .git is a file that points back to the original",
      },
      {
        verdict: "neutral",
        value: "A second, separate repository",
        detail: "Its own .git folder, with its own refs and config",
      },
    ],
  },
  {
    label: "History (.git/objects)",
    cells: [
      {
        verdict: "neutral",
        value: "Shared: one object store",
        detail: "A commit made in any worktree shows up in all of them",
      },
      {
        verdict: "neutral",
        value: "Its own object store",
        detail: "Commits move between clones with push and fetch",
      },
    ],
  },
  {
    label: "Disk use",
    cells: [
      {
        verdict: "neutral",
        value: "Working files only",
        detail: "History is stored once, in the original repository",
      },
      {
        verdict: "neutral",
        value: "Working files plus a .git",
        detail:
          "Object files are hardlinked when cloned from a local path on the same disk; from a remote, all history unless --depth or --filter",
      },
    ],
  },
  {
    label: "Branches, config, hooks",
    cells: [
      {
        verdict: "neutral",
        value: "Shared with the original",
        detail: "Each worktree keeps its own HEAD and index",
      },
      {
        verdict: "neutral",
        value: "Its own",
        detail: "The source's branches arrive as origin/ remote-tracking branches",
      },
    ],
  },
  {
    label: "Same branch twice",
    cells: [
      {
        verdict: "no",
        value: "Refused by default",
        detail: "Git won't check out a branch another worktree has, unless forced",
      },
      {
        verdict: "yes",
        value: "Yes",
        detail: "Every clone has its own local branches",
      },
    ],
  },
  {
    label: ".env, node_modules, edits",
    cells: [
      {
        verdict: "no",
        value: "Left behind",
        detail: "Only tracked files are checked out, from a commit",
      },
      {
        verdict: "no",
        value: "Left behind",
        detail: "Only committed files come across",
      },
    ],
  },
  {
    label: "Ports and databases",
    cells: [
      {
        verdict: "no",
        value: "Shared",
        detail: "Two dev servers still want the same port",
      },
      {
        verdict: "no",
        value: "Shared",
        detail: "It's another folder on the same machine",
      },
    ],
  },
  {
    label: "Independence",
    cells: [
      {
        verdict: "neutral",
        value: "Tied to the original repository",
        detail: "Move the main folder and the links break until git worktree repair",
      },
      {
        verdict: "neutral",
        value: "Stands on its own",
        detail: "Move or delete it; nothing else refers to it",
      },
    ],
  },
  {
    label: "Removal",
    cells: [
      {
        verdict: "neutral",
        value: "git worktree remove",
        detail: "Refuses unclean worktrees unless forced; the branch stays",
        mono: "value",
      },
      {
        verdict: "neutral",
        value: "Delete the folder",
        detail: "Push anything you want to keep first",
      },
    ],
  },
];
