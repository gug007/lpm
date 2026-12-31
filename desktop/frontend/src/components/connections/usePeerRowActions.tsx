import { useCallback, useEffect, useState, type ReactNode } from "react";
import { PeerInvoke, PeerReconnect, PeerSetAlias, PeerUninstallHost, PeerUpdateHost } from "../../../bridge/commands";
import type { PeerClient } from "../../peer/usePeerState";
import { peerStatus, type StatusTone } from "../../peer/peerStatus";
import { rowAction, type RowAction } from "../../peer/rowAction";
import { StatusLine } from "./StatusLine";
import { HostActionError } from "./HostActionError";
import { HostIdentityWarning } from "./HostIdentityWarning";
import { HostInstallDialogs, type HostInstallQuestion } from "./HostInstallDialogs";
import { PeerConnectionDialog, type PeerConnectionStep } from "./PeerConnectionDialog";
import { MacUpdateQuestionDialog } from "../MacUpdateQuestionDialog";
import { PeerQuickAction } from "./PeerQuickAction";
import type { RowMenuItem } from "./RowMenu";
import { RenameModal } from "../RenameModal";
import { useHostSudo } from "./useHostSudo";
import { isLinuxHost, managesHostInstall, peerNoun } from "../../peer/platform";
import { isMac } from "../../platform";
import { isHostBehind } from "../../peer/hostVersion";
import { useMacUpdateLine } from "../../peer/useMacUpdateLine";
import { wakePeer } from "../../peer/wakePeer";
import type { MacUpdateLine } from "../../peer/macUpdate";
import {
  hostSkillDone,
  hostSkillError,
  hostSkillLabel,
  hostSkillNote,
  parseHostSkillState,
  type HostSkillState,
} from "../../peer/hostSkills";

// Everything a connected machine's row says and offers, whatever the row looks
// like: what it is doing, the one action worth a button, the rest for a menu, and
// the dialogs those open.
export function usePeerRowActions({
  peer,
  onRemove,
  refresh,
  appVersion = "",
  onResume,
  onPairAgain,
}: {
  peer: PeerClient;
  onRemove: (peer: PeerClient) => void;
  refresh: () => Promise<void>;
  appVersion?: string;
  // Absent on a row with an on/off switch of its own.
  onResume?: () => void;
  // Where to paste a new invite. A server reached over SSH needs none.
  onPairAgain: () => void;
}): {
  name: string;
  live: boolean;
  status: ReactNode;
  quickAction: ReactNode;
  // `upkeep`, `address` and `removal` are only for a machine we reach over SSH.
  upkeep: RowMenuItem[];
  rename: RowMenuItem;
  address: RowMenuItem[];
  disconnect: RowMenuItem;
  removal: RowMenuItem[];
  // The status is a warning several lines long, so the row lines up at its top.
  warning: boolean;
  dialogs: ReactNode;
} {
  const live = peer.enabled && peer.connected;
  const name = peer.alias || peer.host;
  const [updating, setUpdating] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Whatever the last thing we ran over SSH failed with — one line, because only
  // one of these can be in flight at a time.
  const [actionError, setActionError] = useState<string | null>(null);
  const [asking, setAsking] = useState<HostInstallQuestion>(null);
  const [renaming, setRenaming] = useState(false);
  const [step, setStep] = useState<PeerConnectionStep | null>(null);
  const [retrying, setRetrying] = useState(false);
  // The warning stays up while a retry finds out whether it still holds.
  const [heldIdentity, setHeldIdentity] = useState(peer.sshIdentity);
  const [installingSkills, setInstallingSkills] = useState(false);
  // An install that worked, until something else has more to say. See
  // hostSkillDone: without this the row cannot tell the user it did anything.
  const [skillsDone, setSkillsDone] = useState(false);
  const [skills, setSkills] = useState<HostSkillState>("unknown");
  const sudo = useHostSudo(name);
  // Installing is only possible on a machine we can reach ourselves, which is
  // what sshHost means. A Mac we merely dial has no such action, and neither
  // does a Linux or Windows desktop we happen to reach over SSH.
  const reachable = managesHostInstall(peer);
  const behind = reachable && isHostBehind(peer.version ?? "", appVersion);
  // Skills ride the peer connection rather than SSH, so this covers a host we
  // only reach through a tunnel too. A paired Mac is left out on purpose: it has
  // the same button in its own Settings, and its answer there is its own.
  const skillsActionable = live && isLinuxHost(peer) && !behind;
  // One action either way — it always installs the current release — so the label
  // only says which of the two the user is really doing.
  const actionLabel = behind ? "Update" : "Reinstall";
  // Also true while this app updates the host on its own, which no click here
  // started — the row has to say so all the same.
  const installing = updating || !!peer.updating;
  const shownError =
    actionError ?? (peer.updateError ? `Automatic update failed: ${peer.updateError}` : null);

  // A retry either lands (the peer goes connected) or falls back into whatever
  // it was failing with. The dial gets a few seconds to say which before the row
  // stops claiming to be working on it.
  useEffect(() => {
    if (!retrying) return;
    if (peer.connected) {
      setRetrying(false);
      return;
    }
    const timer = setTimeout(() => setRetrying(false), 4000);
    return () => clearTimeout(timer);
  }, [retrying, peer.connected]);

  // Asked of the host, not worked out here: it compares what is on its disk
  // against the copies inside the binary it is running, which is the only
  // comparison that means anything on a machine that may be a release behind.
  const loadSkills = useCallback(async () => {
    if (!skillsActionable) return;
    try {
      setSkills(parseHostSkillState(await PeerInvoke(peer.slug, "agent_skill_status", {})));
    } catch {
      setSkills("unknown");
    }
  }, [skillsActionable, peer.slug]);

  useEffect(() => {
    void loadSkills();
  }, [loadSkills]);

  // Long enough to read at a glance without leaving a stale claim on a row whose
  // whole job is saying what a machine is doing right now.
  useEffect(() => {
    if (!skillsDone) return;
    const timer = setTimeout(() => setSkillsDone(false), 10000);
    return () => clearTimeout(timer);
  }, [skillsDone]);

  // No confirmation and no dialog, deliberately: this writes a dozen files and
  // restarts nothing, which is the entire reason it is separate from the update
  // above. Re-reads the host's own answer afterwards rather than assuming — and
  // says so, because the write is far too fast to be visible on its own.
  const installSkills = async () => {
    setInstallingSkills(true);
    setActionError(null);
    setSkillsDone(false);
    try {
      await PeerInvoke(peer.slug, "install_agent_skill", {});
      await loadSkills();
      setSkillsDone(true);
    } catch (err) {
      setActionError(hostSkillError(String(err)));
    } finally {
      setInstallingSkills(false);
    }
  };

  const update = async (sudoPassword?: string) => {
    setUpdating(true);
    setActionError(null);
    setSkillsDone(false);
    try {
      const result = await PeerUpdateHost(peer.slug, sudoPassword);
      if (sudo.askIfNeeded(result, actionLabel, (pw) => void update(pw))) return;
      await refresh();
    } catch (err) {
      setActionError(String(err));
    } finally {
      setUpdating(false);
    }
  };

  // On success this row is gone — the peer entry goes with the install — so
  // there is nothing to reset afterwards, only something to say if it fails.
  const uninstall = async (purge: boolean, sudoPassword?: string) => {
    setRemoving(true);
    setActionError(null);
    setSkillsDone(false);
    try {
      const result = await PeerUninstallHost(peer.slug, purge, sudoPassword);
      if (sudo.askIfNeeded(result, "Remove lpm", (pw) => void uninstall(purge, pw))) {
        setRemoving(false);
        return;
      }
      await refresh();
    } catch (err) {
      setActionError(String(err));
      setRemoving(false);
    }
  };

  // Dial now instead of waiting out the retry backoff, which is half a minute
  // once a machine has been away for a while.
  const reconnect = async () => {
    setRetrying(true);
    setHeldIdentity(peer.sshIdentity);
    setActionError(null);
    setSkillsDone(false);
    await PeerReconnect(peer.slug);
    await refresh();
  };

  const status = peerStatus(peer);
  // A Mac updates itself when asked, so it needs none of the SSH install above.
  const {
    line: macLine,
    act: onMacAction,
    question: macQuestion,
    answer: answerMac,
  } = useMacUpdateLine(peer.slug, name, {
    connected: live,
    supportsSelfUpdate: !reachable && peer.supportsSelfUpdate,
    supportsUpdateReview: peer.supportsUpdateReview,
    updateWait: peer.updateWait,
    version: peer.version,
    updateChannel: peer.updateChannel,
  });
  const identity = status.identity ?? (retrying ? heldIdentity : undefined);

  const statusLine = removing ? (
    <StatusLine tone="pending" text="Removing lpm over SSH…" />
  ) : installing ? (
    <StatusLine tone="pending" text={behind ? "Updating lpm over SSH…" : "Reinstalling lpm over SSH…"} />
  ) : installingSkills ? (
    <StatusLine tone="pending" text="Installing skills…" />
  ) : retrying ? (
    <StatusLine tone="pending" text="Reconnecting…" />
  ) : skillsDone ? (
    <StatusLine tone="live" text={hostSkillDone(skills)} />
  ) : macLine ? (
    <StatusLine
      tone={macLineTone(macLine.kind, status.tone)}
      text={macLine.kind === "available" ? `${status.text} · ${macLine.text}` : macLine.text}
      detail={macLine.detail}
      action={
        macLine.action && {
          label: macLine.action.label,
          accent: macLine.action.kind === "update",
          onClick: onMacAction,
        }
      }
    />
  ) : (
    <StatusLine
      tone={status.tone}
      text={status.text}
      detail={status.detail}
      note={status.tone === "error" ? "" : versionNote(peer, behind, skills)}
    />
  );

  const act: Record<RowAction, () => void> = {
    resume: () => onResume?.(),
    pairAgain: () => (peer.sshTarget ? setStep("pairAgain") : onPairAgain()),
    checkIdentity: () => setStep("identity"),
    reconnect: () => void reconnect(),
    update: () => setAsking("update"),
  };
  const action =
    installing || removing || retrying ? null : rowAction(status, { canResume: !!onResume, behind });
  const quickAction = action && (
    <PeerQuickAction
      action={action}
      name={name}
      onAct={(chosen) => act[chosen]()}
      onWake={action === "reconnect" && status.wake ? () => wakePeer(peer.slug, name) : undefined}
    />
  );

  const upkeep: RowMenuItem[] = [
    ...(reachable
      ? [
          {
            label: behind ? "Update lpm there" : "Reinstall lpm there",
            disabled: installing || removing,
            onClick: () => setAsking("update"),
          },
        ]
      : []),
    // Below the full install and above the destructive half: the cheap fix for
    // the one part of a host that can be stale on its own. Not offered while the
    // host is a release behind — there the skills that belong on it are the ones
    // its next binary carries, and updating lpm installs them on the way up.
    ...(skillsActionable
      ? [
          {
            label: hostSkillLabel(skills),
            disabled: installing || removing || installingSkills,
            onClick: () => void installSkills(),
          },
        ]
      : []),
  ];
  const rename: RowMenuItem = { label: "Rename…", onClick: () => setRenaming(true) };
  const address: RowMenuItem[] = peer.sshTarget
    ? [{ label: "Change address…", disabled: installing || removing, onClick: () => setStep("address") }]
    : [];
  const disconnect: RowMenuItem = { label: "Disconnect…", destructive: true, onClick: () => onRemove(peer) };
  // Only for a machine we can reach: taking lpm off someone else's Mac isn't
  // ours to do, and there is no way to do it there anyway.
  const removal: RowMenuItem[] = reachable
    ? [
        {
          label: "Remove lpm from this host…",
          destructive: true,
          disabled: installing || removing,
          onClick: () => setAsking("remove"),
        },
      ]
    : [];

  const dialogs = (
    <>
      <HostInstallDialogs
        question={asking}
        name={name}
        behind={behind}
        actionLabel={actionLabel}
        keepsTerminals={!!peer.keepsTerminals}
        onClose={() => setAsking(null)}
        onUpdate={() => void update()}
        onRemove={(purge) => void uninstall(purge)}
      />
      <MacUpdateQuestionDialog name={name} question={macQuestion} onAnswer={answerMac} />
      {step && peer.sshTarget && (
        <PeerConnectionDialog
          step={step}
          slug={peer.slug}
          name={name}
          target={peer.sshTarget}
          paused={!peer.enabled}
          onClose={() => setStep(null)}
          onDone={() => {
            setStep(null);
            void refresh();
          }}
        />
      )}
      {sudo.dialog}
      <RenameModal
        open={renaming}
        title={`Rename ${peerNoun(peer)}`}
        description={`The name this ${isMac ? "Mac" : "computer"} lists it under. Nothing changes on the machine itself.`}
        initialValue={name}
        onClose={() => setRenaming(false)}
        onSubmit={(value) => void PeerSetAlias(peer.slug, value).then(refresh)}
      />
    </>
  );

  return {
    name,
    live,
    // Below the status line rather than in place of it: what the machine is
    // doing is still true while something we asked of it failed.
    status: (
      <>
        {statusLine}
        {identity?.kind === "changed" && <HostIdentityWarning name={name} command={identity.command} />}
        {shownError && <HostActionError text={shownError} />}
      </>
    ),
    quickAction,
    upkeep,
    rename,
    address,
    disconnect,
    removal,
    warning: identity?.kind === "changed",
    dialogs,
  };
}

function macLineTone(kind: MacUpdateLine["kind"], connection: StatusTone): StatusTone {
  if (kind === "available") return connection;
  return kind === "done" ? "live" : "pending";
}

// Shown whenever we know it, not only when there's something to do about it: it's
// how you tell what a server is running without opening a terminal on it. Not
// behind the reason one is away, which is the whole line then. Hosts
// only — someone else's Mac keeps itself up to date and isn't yours to mind.
function versionNote(peer: PeerClient, behind: boolean, skills: HostSkillState): string {
  if (!isLinuxHost(peer) || !peer.version) return "";
  // One thing to fix at a time. A host that is behind gets told that and nothing
  // else — its skills come with the update, so naming them too would be two
  // problems where there is one.
  if (behind) return ` · lpm ${peer.version} (update available)`;
  return ` · lpm ${peer.version}${hostSkillNote(skills)}`;
}
