import { EventsOn } from "../../bridge/runtime";
import { projectsOn } from "../accountProjects";
import { accountLabel, skipSentence } from "../claudePoolText";
import { projectPool } from "../claudeProjectPool";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import { prefixName } from "../peer/markers";
import { subscribeEveryPeer } from "../peer/route";
import { useAppStore } from "./app";
import { claudeMachine } from "./claudeAccountName";
import { askToMoveTabs, tabsLeftOn, type ProjectTabsOnAccount } from "./claudeAccountPick";
import type { Switched } from "./claudePool";
import { useMachineClaudeStore } from "./machineClaude";

function tabsLeft(s: Switched, host: string | null): Promise<ProjectTabsOnAccount[]> {
  const pool = claudeMachine(host)?.pool ?? null;
  const { projects } = useAppStore.getState();
  const served = projectsOn(host, projects).filter((p) => projectPool(p, projects, pool)?.key === s.key);
  return tabsLeftOn(served.map((p) => p.name), s.from);
}

function whereOf(s: Switched, host: string | null): string {
  const name = s.project && (host ? prefixName(host, s.project) : s.project);
  const project = name ? ` in ${displayNameForProjectName(name, useAppStore.getState().projects)}` : "";
  return host ? `${project} on ${useMachineClaudeStore.getState().aliases[host] ?? MACHINE.anotherMachine}` : project;
}

/** Automatic mode moved a pool's new sessions; say where and why. Sessions
 *  already running stay where they are, so the notice speaks of new ones and,
 *  while open tabs are still on the account left, offers to move those too. */
export async function announceSwitch(s: Switched, host: string | null): Promise<void> {
  const machine = claudeMachine(host);
  const label = (id: string) => accountLabel(id, machine?.pool ?? null, machine?.accounts);
  const reason = s.pick.skipped.find((k) => k.id === s.from);
  const why = reason
    ? skipSentence(s.from, reason.skip, machine?.pool ?? null, Date.now(), machine?.accounts)
    : `${label(s.to)} is first in the list and has room`;

  const left = (await tabsLeft(s, host)).reduce((n, p) => n + p.tabs.filter((t) => !t.closed).length, 0);
  const still = `${left} open ${left === 1 ? "tab still uses" : "tabs still use"} ${reason ? "it" : label(s.from)}`;
  const move = async () => {
    const asked = await tabsLeft(s, host);
    if (asked.length > 0) askToMoveTabs(asked, s.to);
    else toast(`No open tab uses ${label(s.from)} now`);
  };

  toast(`New Claude sessions${whereOf(s, host)} now use ${label(s.to)}`, {
    id: `claude-switched:${host ?? ""}:${s.key}`,
    description: left > 0 ? `${why}. ${still}.` : `${why}.`,
    ...(left > 0 && {
      action: { label: "Move open tabs…", onClick: () => void move() },
      cancel: { label: "Leave it", onClick: () => {} },
      duration: Infinity,
    }),
  });
}

const offHere = EventsOn("claude-account-switched", (raw) => void announceSwitch(raw as Switched, null));
const offPeers = subscribeEveryPeer("claude-account-switched", (slug, raw) => void announceSwitch(raw as Switched, slug));

import.meta.hot?.dispose(() => {
  if (typeof offHere === "function") offHere();
  offPeers();
});
