import type { ReactNode } from "react";
import { ACCOUNT_TOOLS, type AccountTool } from "../accountTools";
import { providerMeta } from "./stats/limitsFormat";
import { UsageEmptyPanel } from "./UsageEmptyPanel";

interface UsageAccountWaitingProps {
  tool: AccountTool;
  name: string;
  signedIn: boolean;
  projects: string[];
  action?: ReactNode;
}

function projectList(projects: string[]): string {
  const [first, second] = projects;
  if (projects.length === 1) return first;
  if (projects.length === 2) return `${first} or ${second}`;
  const rest = projects.length - 2;
  return `${first}, ${second}, or ${rest} other project${rest === 1 ? "" : "s"}`;
}

function waitingText({ tool, signedIn, projects }: UsageAccountWaitingProps): string {
  const { name } = ACCOUNT_TOOLS[tool];
  if (!signedIn) {
    return `This account isn't signed in yet. Sign in under Settings → Accounts & usage, and its usage appears here once ${name} replies in a project that uses it.`;
  }
  if (projects.length === 0) {
    return `No project uses this account yet. Choose it as the ${name} account in a project's settings, and its usage appears here once ${name} replies there.`;
  }
  return `Waiting for a ${name} reply on this account. Its usage appears here as soon as ${name} answers in ${projectList(projects)}.`;
}

export function UsageAccountWaiting(props: UsageAccountWaitingProps) {
  return (
    <UsageEmptyPanel dot={providerMeta(props.tool).dot} dim name={props.name} action={props.action}>
      <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
        {waitingText(props)}
      </p>
    </UsageEmptyPanel>
  );
}
