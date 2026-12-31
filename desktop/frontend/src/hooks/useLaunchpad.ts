import { useEffect, useMemo, useRef, useState } from "react";
import { watchAgentInstall } from "../agentInstall";
import { isAccountTool, type SessionAccount } from "../accountTools";
import { toast } from "../notifications/toast";
import { composerValueToText } from "../composerValue";
import { EMPTY_COMPOSER, type ComposerValue } from "../components/InputComposer";
import { attachesImages } from "../components/composerEditor";
import { inGroupColor, noteChildRun } from "../components/splitPrimary";
import { launchpadHistoryKey, launchpadInputId } from "../composerLaunch";
import { launchpadTabs, loadLaunchpadAction, saveLaunchpadAction, takesPrompt } from "../launchpadAgentActions";
import { launchpadCommand } from "../launchpadCommand";
import { loadNewTabMemory, saveNewTabMemory, type NewTabMemory, type NewTabPick } from "../newTabPick";
import { peerSlugOf } from "../peer/markers";
import type { RemoteAgentLaunch } from "../remoteAgentTabs";
import { promptWithImagePaths } from "../sendToNewTab";
import { applyRemoteDraft, composerTextOf, hasComposerText, insertComposerText } from "../store/composerDrafts";
import { AI_CLI_OPTIONS, type ActionInfo } from "../types";
import { useMissingAgent } from "./useMissingAgent";
import type { RunActionOpts } from "./useProjectActions";
import { MACHINE } from "../machineWords";
import { takeLaunchpadSeed, useLaunchpadSeed } from "../store/launchpadSeed";

// The project a launchpad starts things in, and its actions to offer.
export interface LaunchpadProject {
  name: string;
  // What the user calls it, for the prompt history.
  label: string;
  root: string;
  actions: ActionInfo[];
}

export interface LaunchpadTargets {
  // `shell`: picked for this one terminal (shells.ts); left out, the default.
  onNewTerminal: (shell?: string) => void;
  // What was typed, run in a new terminal.
  onRunCommand: (command: string, shell?: string) => void;
  onOpenAgent: (launch: RemoteAgentLaunch) => void;
  onRunAction: (action: ActionInfo, opts?: RunActionOpts) => void;
}

// What the empty project's launchpad and the + popup both start: a terminal
// that runs what was typed, or an agent that takes it as its first prompt.
// Terminal until something is started; then whatever was last.
export function useLaunchpad(project: LaunchpadProject, targets: LaunchpadTargets) {
  const [memory, setMemory] = useState<NewTabMemory>(loadNewTabMemory);
  const [picked, setPicked] = useState(loadLaunchpadAction);
  // What's typed for a terminal; an agent's prompt is in its own input
  // (LaunchpadComposer).
  const [value, setValue] = useState<ComposerValue>(EMPTY_COMPOSER);
  const [shell, setShell] = useState<string | null>(null);
  // The account picked for the next session alone; the project's own otherwise.
  const [accountPick, setAccountPick] = useState<{ project: string; account: SessionAccount } | null>(null);

  const tabs = useMemo(() => launchpadTabs(project.actions, project.name), [project.actions, project.name]);
  const options = useMemo(() => tabs.flatMap((t) => t.options), [tabs]);
  // A prompt a link left for this project: its agent picked, its text in the
  // box, and nothing started until Return.
  const [seedKey, setSeedKey] = useState<number>();
  const seed = useLaunchpadSeed((s) => (s.seed?.projectName === project.name ? s.seed : null));
  useEffect(() => {
    if (!seed || !takeLaunchpadSeed(project.name)) return;
    const wanted = options.find((o) => o.agent === seed.agent && takesPrompt(o));
    const target = wanted ?? options.find(takesPrompt) ?? options[0];
    if (!target) {
      setValue({ ...EMPTY_COMPOSER, text: seed.text });
      setSeedKey(seed.nonce);
      return;
    }
    if (!takesPrompt(target)) {
      toast(`No agent in ${project.label}'s new tab can take a prompt, so the link's wasn't used.`);
      return;
    }
    setPicked(target.id);
    if (seed.agent && !wanted) {
      const asked = AI_CLI_OPTIONS.find((o) => o.value === seed.agent)?.label ?? seed.agent;
      toast(`${project.label}'s new tab has no ${asked}, so the prompt is set for ${target.label}.`);
    }
    if (seed.text) insertComposerText(launchpadInputId(project.name), launchpadHistoryKey(project.name), seed.text);
  }, [seed, options, project.name, project.label]);
  const option = useMemo(() => options.find((o) => o.id === picked) ?? null, [options, picked]);
  const missing = useMissingAgent(project.name, option);
  const pick = option && !option.action ? memory[option.agent] : null;
  const command = composerValueToText(value);
  const account =
    accountPick?.project === project.name && accountPick.account.tool === option?.agent ? accountPick.account : null;
  const pickAccount = (id: string | null) =>
    setAccountPick(
      id && isAccountTool(option?.agent) ? { project: project.name, account: { tool: option.agent, id } } : null,
    );

  // Picking an agent after typing for a terminal takes the text and pictures
  // along when the agent's own input is empty. The terminal keeps its copy, for
  // a pick made to look; whichever starts, the other's copy goes. Nothing comes
  // the other way: a task written for an agent isn't a command to run. An action
  // that takes no prompt is passed over, on the way to one that does.
  const carried = useRef<string | null>(null);
  const passing = useRef(false);
  const inputId = launchpadInputId(project.name);
  const inputKey = launchpadHistoryKey(project.name);
  const select = (id: string) => {
    const next = options.find((o) => o.id === id);
    const fromTerminal = !option || passing.current;
    const toAgent = fromTerminal && !!next && takesPrompt(next);
    passing.current = fromTerminal && !!next && !toAgent;
    if (toAgent && value.text.trim() && !value.pending && !hasComposerText(inputId, inputKey)) {
      insertComposerText(inputId, inputKey, value.text, false, Object.fromEntries(value.images.map((im) => [im.token, im.path])));
      carried.current = composerTextOf(inputId, inputKey);
    }
    setPicked(id);
  };
  const dropCarried = (from: "terminal" | "agent") => {
    if (carried.current === null) return;
    if (from === "terminal") setValue(EMPTY_COMPOSER);
    else if (composerTextOf(inputId, inputKey) === carried.current) applyRemoteDraft(inputId, "", inputKey);
    carried.current = null;
  };

  const changePick = (next: NewTabPick) => {
    const updated = { ...memory, [next.agent]: next };
    setMemory(updated);
    saveNewTabMemory(updated);
  };

  const runInTerminal = (line: string) => {
    if (line) targets.onRunCommand(line, shell ?? undefined);
    else targets.onNewTerminal(shell ?? undefined);
  };

  // Attachments are saved on this Mac, where a paired Mac's agent can't read
  // them; its own tab's composer uploads them instead.
  const refusesAttachments = (attached: boolean): boolean => {
    if (!attached || !peerSlugOf(project.name)) return false;
    toast.error(
      `Images can't go to a connected ${MACHINE.noun} from here. Start the agent, then attach them in its tab.`,
    );
    return true;
  };

  // A terminal running what was typed, or a bare one. False when it can't start yet.
  const start = (): boolean => {
    if (value.pending || refusesAttachments(value.images.length > 0)) return false;
    saveLaunchpadAction("terminal");
    runInTerminal(command);
    dropCarried("agent");
    return true;
  };

  // The agent picked, `text` from its input its first prompt; a line written
  // "$ command" runs in a terminal instead. False when it can't start yet.
  const startAgent = (text: string, images: Record<string, string>): boolean => {
    if (!option) return false;
    if (refusesAttachments(attachesImages(text, images))) return false;
    saveLaunchpadAction(option.id);
    dropCarried("terminal");
    const line = launchpadCommand(text);
    if (line !== null) {
      runInTerminal(line);
      return true;
    }
    if (missing) return false;
    const prompt = promptWithImagePaths(text, images) || undefined;
    const { action, group } = option;
    if (!action) {
      targets.onOpenAgent({ ...memory[option.agent], prompt, ...(account && { account: account.id }) });
    } else {
      if (group) noteChildRun(project.name, group, action);
      targets.onRunAction(group ? inGroupColor(group, action) : action, { prompt, ...(account && { account }) });
    }
    setAccountPick(null);
    return true;
  };

  // Its command, run where it can be read. The pick is kept, so the box opens on
  // this agent, with what was typed, once it's there.
  const install = () => {
    if (!option || !missing?.install) return;
    saveLaunchpadAction(option.id);
    watchAgentInstall(project.name, option.agent);
    targets.onRunCommand(missing.install);
  };

  return {
    tabs,
    option,
    missing,
    install,
    command,
    pick,
    value,
    setValue,
    select,
    changePick,
    start,
    startAgent,
    seedKey,
    shell,
    setShell,
    account: account?.id ?? null,
    pickAccount,
  };
}

export type Launchpad = ReturnType<typeof useLaunchpad>;
