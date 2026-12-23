import {
  ArrowDown,
  ArrowUp,
  Bot,
  CircleCheck,
  Clock,
  Diff,
  Files,
  Flag,
  Folder,
  GitBranch,
  GitPullRequest,
  Link,
  ListChecks,
  MessageSquareText,
  Plug,
  Tag,
  TriangleAlert,
  UserRoundCheck,
  type LucideIcon,
} from "lucide-react";
import type { LayoutDetail } from "../layoutDetail";

// Each detail's icon in the Row builder, tinted by its group: work amber,
// review green, git cyan, running purple, and a card's own blue.
const WORK = "var(--accent-amber)";
const REVIEW = "var(--accent-green)";
const GIT = "var(--accent-cyan)";
const RUNNING = "var(--accent-purple)";
const CARD = "var(--accent-blue)";

export const ROW_DETAIL_LOOK: Record<LayoutDetail, { Icon: LucideIcon; color: string }> = {
  task: { Icon: MessageSquareText, color: CARD },
  project: { Icon: Folder, color: CARD },
  agent: { Icon: Bot, color: CARD },
  status: { Icon: Flag, color: WORK },
  alert: { Icon: TriangleAlert, color: WORK },
  agents: { Icon: Bot, color: WORK },
  todos: { Icon: ListChecks, color: WORK },
  links: { Icon: Link, color: WORK },
  pr: { Icon: GitPullRequest, color: REVIEW },
  checks: { Icon: CircleCheck, color: REVIEW },
  review: { Icon: UserRoundCheck, color: REVIEW },
  branch: { Icon: GitBranch, color: GIT },
  changes: { Icon: Diff, color: GIT },
  files: { Icon: Files, color: GIT },
  origin: { Icon: ArrowDown, color: GIT },
  ahead: { Icon: ArrowUp, color: GIT },
  commit: { Icon: Clock, color: GIT },
  ports: { Icon: Plug, color: RUNNING },
  version: { Icon: Tag, color: RUNNING },
};
