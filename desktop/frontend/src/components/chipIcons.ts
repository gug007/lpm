import {
  AlignLeft,
  Bot,
  CircleDot,
  Copy,
  File,
  Folder,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  GitCompare,
  GitPullRequest,
  Monitor,
  ScrollText,
  SquareTerminal,
  TextQuote,
  type LucideIcon,
} from "lucide-react";
import type { ChipKind } from "./composerChips";

// A mention's icon by its kind, as the composer's own chips draw it.
export const CHIP_ICONS: Record<ChipKind, LucideIcon> = {
  project: FolderGit2,
  duplicate: Copy,
  computer: Monitor,
  agent: Bot,
  terminal: SquareTerminal,
  service: ScrollText,
  diff: GitCompare,
  commit: GitCommitHorizontal,
  pr: GitPullRequest,
  issue: CircleDot,
  paste: AlignLeft,
  quote: TextQuote,
  file: File,
  dir: Folder,
  branch: GitBranch,
};
