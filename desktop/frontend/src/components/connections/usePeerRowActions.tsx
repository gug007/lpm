import { useCallback, useEffect, useState, type ReactNode } from "react";
import { PeerInvoke, PeerReconnect, PeerSetAlias, PeerUninstallHost, PeerUpdateHost } from "../../../bridge/commands";
import type { PeerClient } from "../../peer/usePeerState";
import { peerFix, peerStatus, type StatusTone } from "../../peer/peerStatus";
import { StatusLine } from "./StatusLine";
import { HostActionError } from "./HostActionError";
import type { RowMenuItem } from "./RowMenu";
import { ConfirmDialog } from "../ui/ConfirmDialog";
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

const OUTLINE_PILL =
  "shrink-0 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)] disabled:opacity-60";

// Everything a connected machine's row says and offers, whatever the row looks
// like: what it is doing, the one action worth a button, the rest for a menu, and
// the dialogs those open.
export function usePeerRowActions({
  peer,
  onRemove,
  refresh,
  appVersion = "",
}: {
  peer: PeerClient;
  onRemove: (peer: PeerClient) => void;
  refresh: () => Promise<void>;
  appVersion?: string;
}): {
  name: string;
  live: boolean;
  status: ReactNode;
  quickAction: ReactNode;
  // `upkeep` and `removal` are only for a machine we manage over SSH.
  upkeep: RowMenuItem[];
  rename: RowMenuItem;
  disconnect: RowMenuItem;
  removal: RowMenuItem[];
  dialogs: ReactNode;
} {
  const live = peer.enabled && peer.connected;
  const name = peer.alias || peer.host;
  const [updating, setUpdating] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Whatever the last thing we ran over SSH failed with — one line, because only
  // one of these can be in flight at a time.
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  // Deleting the host's ~/.lpm is a separate decision from removing the install,
  // and it is not one to carry over from a dialog someone already cancelled.
  const [purgeData, setPurgeData] = useState(false);
  const [retrying, setRetrying] = useState(false);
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
    setActionError(null);
    setSkillsDone(false);
    await PeerReconnect(peer.slug);
    await refresh();
  };

  const status = peerStatus(peer);
  // A Mac updates itself when asked, so it needs none of the SSH install above.
  const { line: macLine, act: onMacAction } = useMacUpdateLine(peer.slug, name, {
    connected: live,
    supportsSelfUpdate: !reachable && peer.supportsSelfUpdate,
    version: peer.version,
    updateChannel: peer.updateChannel,
  });
  // Only offer a retry once a dial has actually failed — while it's still
  // "Connecting…" the button would just interrupt the attempt in flight — and
  // not to a machine that no longer accepts this Mac: only pairing again helps.
  const canRetry =
    (status.tone === "error" && peerFix(status) !== "pairAgain") || !!status.reconnect;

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
      note={versionNote(peer, behind, skills)}
    />
  );

  const quickAction =
    canRetry && !installing && !removing && !retrying ? (
      <span className="flex shrink-0 gap-1.5">
        {status.wake && (
          <button onClick={() => wakePeer(peer.slug, name)} className={OUTLINE_PILL}>
            Wake
          </button>
        )}
        <button onClick={() => void reconnect()} className={OUTLINE_PILL}>
          Reconnect
        </button>
      </span>
    ) : behind && !installing && !removing ? (
      <button onClick={() => setConfirming(true)} className={OUTLINE_PILL}>
        Update
      </button>
    ) : null;

  const upkeep: RowMenuItem[] = [
    ...(reachable
      ? [
          {
            label: behind ? "Update lpm there" : "Reinstall lpm there",
            disabled: installing || removing,
            onClick: () => setConfirming(true),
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
  const disconnect: RowMenuItem = { label: "Disconnect…", destructive: true, onClick: () => onRemove(peer) };
  // Only for a machine we can reach: taking lpm off someone else's Mac isn't
  // ours to do, and there is no way to do it there anyway.
  const removal: RowMenuItem[] = reachable
    ? [
        {
          label: "Remove lpm from this host…",
          destructive: true,
          disabled: installing || removing,
          onClick: () => {
            setPurgeData(false);
            setConfirmingRemoval(true);
          },
        },
      ]
    : [];

  const dialogs = (
    <>
      <ConfirmDialog
        open={confirming}
        title={behind ? `Update ${name}` : `Reinstall lpm on ${name}`}
        variant="destructive"
        confirmLabel={actionLabel}
        body={
          <>
            This installs the current release on{" "}
            <span className="font-medium text-[var(--text-primary)]">{name}</span> and restarts lpm
            there.{" "}
            {peer.keepsTerminals
              ? "Its terminals, agents and services keep running through the restart."
              : "Its terminals close and agents stop mid-task; Claude Code and Codex tabs can resume their conversations when you reopen the project. Services keep running."}
          </>
        }
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void update();
        }}
      />
      <ConfirmDialog
        open={confirmingRemoval}
        title={`Remove lpm from ${name}`}
        variant="destructive"
        confirmLabel="Remove lpm"
        // Deleting the machine's data is the one step nothing can undo, so it is
        // the one that asks for the name to be typed. Removing the install alone
        // is as reversible as reinstalling it.
        confirmText={purgeData ? name : undefined}
        body={
          <div className="space-y-3">
            <p>
              This uninstalls lpm from{" "}
              <span className="font-medium text-[var(--text-primary)]">{name}</span> and disconnects
              it. Services and agents running there stop. Your projects and files on that machine
              are left alone.
            </p>
            <label className="flex items-start gap-2 text-[12px] text-[var(--text-muted)]">
              <input
                type="checkbox"
                checked={purgeData}
                onChange={(e) => setPurgeData(e.target.checked)}
                className="mt-0.5 accent-[var(--accent-cyan)]"
              />
              <span>
                Also delete its lpm data — project configuration, session memory, and the identity
                it pairs with. Can&rsquo;t be undone.
              </span>
            </label>
          </div>
        }
        onCancel={() => setConfirmingRemoval(false)}
        onConfirm={() => {
          setConfirmingRemoval(false);
          void uninstall(purgeData);
        }}
      />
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
        {shownError && <HostActionError text={shownError} />}
      </>
    ),
    quickAction,
    upkeep,
    rename,
    disconnect,
    removal,
    dialogs,
  };
}

function macLineTone(kind: MacUpdateLine["kind"], connection: StatusTone): StatusTone {
  if (kind === "available") return connection;
  return kind === "done" ? "live" : "pending";
}

// Shown whenever we know it, not only when there's something to do about it: it's
// how you tell what a server is running without opening a terminal on it. Hosts
// only — someone else's Mac keeps itself up to date and isn't yours to mind.
function versionNote(peer: PeerClient, behind: boolean, skills: HostSkillState): string {
  if (!isLinuxHost(peer) || !peer.version) return "";
  // One thing to fix at a time. A host that is behind gets told that and nothing
  // else — its skills come with the update, so naming them too would be two
  // problems where there is one.
  if (behind) return ` · lpm ${peer.version} (update available)`;
  return ` · lpm ${peer.version}${hostSkillNote(skills)}`;
}
