import { useMemo, useState, type ReactNode } from "react";
import type { PlannedMove } from "../agentMovePlan";
import { askToMoveAgents, moveListedAgents } from "../agentMoves";
import { toast } from "../notifications/toast";
import { ServerIcon } from "./icons";
import { LaptopIcon } from "./connections/LaptopIcon";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { disconnectPeer } from "../peer/disconnectPeer";
import { DisconnectPeerDialog } from "./connections/DisconnectPeerDialog";
import { MoveAgentsDialog } from "./MoveAgentsDialog";
import { RenameModal } from "./RenameModal";
import { PairingModal } from "./PairingModal";
import { usePairingFlow } from "./mobile/usePairingFlow";
import { peerCommands } from "./settings/machineCommands";
import { peerSlugOf } from "../peer/markers";
import { SidebarHeaderShell, type HeaderLine2Action } from "./SidebarHeaderShell";
import { SidebarRollupLine } from "./SidebarRollupLine";
import { PeerContextMenu } from "./PeerContextMenu";
import { peerPlateClass } from "./peerPlate";
import { rollupSegments } from "./sidebarRollup";
import { SidebarPeerState } from "./SidebarPeerState";
import { SortableItem } from "./ui/SortableList";
import type { MirrorRow } from "./peerSections";
import { canReconnect, peerFix, type PeerStatus } from "../peer/peerStatus";
import { NEXT_STEP_LABEL, peerNextStep, type PeerNextStep } from "../peer/sidebarStatus";
import { wakePeer } from "../peer/wakePeer";
import type { AwayProject } from "../peer/awayProjects";
import { usePeerRecovery } from "../peer/usePeerRecovery";
import type { PeerNoun } from "../peer/platform";
import { isPeerSectionCollapsed, setPeerSectionCollapsed } from "../peer/peerSectionCollapse";
import { PeerReconnect, PeerSetAlias } from "../../bridge/commands";
import { useAppStore } from "../store/app";
import { hasPeerListing } from "../peer/route";
import { SidebarHostEmptyRow } from "./SidebarHostEmptyRow";
import type { UpdateChannel } from "../store/settings";
import type { ProjectInfo } from "../types";
import type { MacUpdateWait } from "../peer/macUpdate";
import { useMacUpdateLine } from "../peer/useMacUpdateLine";
import { MacUpdateQuestionDialog } from "./MacUpdateQuestionDialog";
import { MACHINE } from "../machineWords";
import { foldsOf, type EdgeAgents } from "../sidebarAgentEdges";

// A machine's name is the one thing the header has to get across, and the width
// it has is never generous. Both shapes a name comes in have a part that can go:
// an address keeps its last octet (the octet that differs) and gives up the
// prefix; a hostname keeps everything up to its first separator and lets the
// suffix — the domain, the model, the "-pro" — fade out instead.
//
// Only ONE of the two halves may be elastic. Flexbox distributes a shortfall
// across every shrinkable child in proportion, so if both can give way, a
// fraction of a pixel of deficit puts an ellipsis on both at once.
const NO_AWAY: AwayProject[] = [];

const ADDRESS = /^\d{1,3}(\.\d{1,3}){3}$/;

function splitAlias(alias: string): { head: string; tail: string; address: boolean } {
  if (ADDRESS.test(alias)) {
    const cut = alias.lastIndexOf(".");
    return { head: alias.slice(0, cut + 1), tail: alias.slice(cut + 1), address: true };
  }
  const cut = alias.search(/[-.]/);
  if (cut <= 0) return { head: alias, tail: "", address: false };
  return { head: alias.slice(0, cut), tail: alias.slice(cut), address: false };
}

// A paired Mac's projects, in a section headed by the Mac's name. The header
// collapses the section, holds its whole menu behind one ⋮, and — as the
// section's drag handle — carries it to wherever the user wants it among the
// local projects and folders. The rows under it are the Sidebar's own project
// rows and decks, so a remote project shows everything a local one does; they
// drag among themselves (see peerRowOrder), while the synced copies below them
// are pinned, since they are here only for as long as that Mac is away.
//
// A Mac that is away keeps its section and its last known rows, dimmed, with the
// copies synced here among them, since those stay runnable while it sleeps.
export function SidebarPeerSection({
  sortableId,
  slug,
  alias,
  host,
  connected,
  linuxHost,
  noun = linuxHost ? "server" : "Mac",
  status,
  version,
  selfUpdate,
  updateChannel,
  updateReview,
  updateWait,
  projects,
  away = NO_AWAY,
  strays,
  selected,
  edgeAgents,
  openerId,
  children,
}: {
  /// The section's slot in the sidebar order, making its header draggable.
  /// Omitted where there is no drag context (select mode).
  sortableId?: string;
  slug: string;
  alias: string;
  /// The address behind the alias, for the name's tooltip.
  host: string;
  connected: boolean;
  /// Which machine this is, for the header's glyph.
  linuxHost: boolean;
  /// What its dialogs call it.
  noun?: PeerNoun;
  /// How it is doing, for the header's plate and its second line.
  status: PeerStatus;
  /// The lpm it runs, and whether it can be updated from here.
  version: string;
  selfUpdate: boolean;
  updateChannel?: UpdateChannel;
  /// Whether it says what that would stop, and the update waiting there.
  updateReview?: boolean;
  updateWait?: MacUpdateWait | null;
  projects: ProjectInfo[];
  /// What it listed last, while it is away: never counted, only looked at.
  away?: AwayProject[];
  /// Copies with no row of this Mac's own to mark.
  strays: MirrorRow[];
  selected: string | null;
  /// The agents its projects hold, for the line at the end of the list once
  /// folding the section leaves the header to speak for them.
  edgeAgents?: EdgeAgents;
  /// Its device here, when it opens this machine's projects too.
  openerId?: string;
  /// The section's rows, shown while it is open.
  children: ReactNode;
}) {
  const clearSelection = useAppStore((s) => s.clearSelection);
  const addProjectForPeer = useAppStore((s) => s.addProjectForPeer);
  const openMachineSettings = useAppStore((s) => s.openMachineSettings);
  const [collapsed, setCollapsed] = useState(() => isPeerSectionCollapsed(slug));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  // The agents "Move agents" asks about, while it does.
  const [moving, setMoving] = useState<PlannedMove[] | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  // The QR minted by this machine for a phone to scan, and why one couldn't be.
  const phonePairing = usePairingFlow();
  const [phonePairError, setPhonePairError] = useState<string | null>(null);

  const pairPhone = async () => {
    if (phonePairing.busy) return;
    try {
      await phonePairing.start(peerCommands(slug).mobile);
    } catch (err) {
      setPhonePairError(String(err));
    }
  };

  const fix = peerFix(status);
  const { turnOn, openConnections } = usePeerRecovery(slug, alias, linuxHost);
  const wake = () => wakePeer(slug, alias);
  const reconnect = () => void PeerReconnect(slug);
  const nextStep = peerNextStep(status);
  const takeStep: Record<PeerNextStep, () => void> = {
    resume: turnOn,
    pairAgain: openConnections,
    settings: openConnections,
    wake,
    reconnect,
  };

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      setPeerSectionCollapsed(slug, next);
      return next;
    });
  };

  const confirmRemove = (bothWays: boolean) => {
    const affectsSelection = peerSlugOf(selected) === slug;
    void disconnectPeer(slug, bothWays ? openerId : undefined);
    if (affectsSelection) clearSelection();
    setConfirmOpen(false);
  };

  const rowCount = projects.length + strays.length;
  // Said only once the machine has answered, so a list still on its way never
  // reads as an empty one.
  const empty = rowCount === 0 && away.length === 0 && status.tone === "live" && hasPeerListing(slug);
  // Folded away, the header is the only thing left to say the open project is in
  // here — the same job a collapsed folder's background does.
  const holdsSelection =
    collapsed &&
    selected !== null &&
    (projects.some((p) => p.name === selected) ||
      away.some((p) => p.name === selected) ||
      strays.some((stray) => stray.project.name === selected));
  // A copy is a project of this Mac's just as much as a row of its own is, so
  // the header speaks for both.
  const segments = useMemo(
    () => rollupSegments([...projects, ...strays.map((stray) => stray.project)]),
    [projects, strays],
  );

  // Updating it is news at either height, and outranks what its projects are
  // doing: the restart it ends in is what every one of them is about to do.
  const {
    line: updateLine,
    act: onUpdateAction,
    question: updateQuestion,
    answer: answerUpdate,
  } = useMacUpdateLine(slug, alias, {
    connected,
    supportsSelfUpdate: selfUpdate,
    supportsUpdateReview: updateReview,
    updateWait,
    version,
    updateChannel,
  });

  const { head, tail, address } = splitAlias(alias);
  // Metrics only. The two halves wear different tones, and a span carrying two
  // colour utilities at once is settled by stylesheet order rather than intent —
  // which is how a muted tail ends up the same colour as its head.
  const nameMetrics = "truncate text-[13px] font-medium leading-5 tabular-nums";
  // Rests at the same tone every other sidebar name does — a folded section is
  // not news — and brightens only the way a row would: under the cursor, or
  // while it is the selection's only trace.
  const headTone = holdsSelection
    ? "text-[var(--text-primary)]"
    : "text-[var(--text-secondary)]";
  const line1 = (
    // Bounded and elastic as a pair, so the name gives way to the row count
    // rather than pushing it out from under the reserve the ⋮ sits in.
    <span className="flex min-w-0 flex-1 items-baseline">
      <span
        className={`${nameMetrics} ${headTone} group-hover/hdr:text-[var(--text-primary)] group-data-[linked]/hdr:text-[var(--text-primary)] ${
          // Only the half that can be spared is elastic. An address gives up its
          // prefix to keep the octet that differs; a hostname holds its first
          // word and spends the suffix. With nothing to spare it truncates
          // plainly, like a folder's name.
          address || !tail ? "min-w-0" : "min-w-0 max-w-full flex-none"
        }`}
        title={host || alias}
      >
        {head}
      </span>
      {tail && (
        <span
          className={`${nameMetrics} ${
            address ? `${headTone} flex-none` : "min-w-0 text-[var(--text-muted)]"
          }`}
        >
          {tail}
        </span>
      )}
    </span>
  );

  // What the machine itself is doing is news at either height — no row can say
  // it. The one exception is a failure: folded, the plate is already red, and a
  // line of red under the name costs the count of what is hidden to repeat it.
  // What its projects are doing is only news while they are hidden.
  const showsState =
    !updateLine && (status.tone === "off" || status.tone === "pending" || (status.tone === "error" && !collapsed));
  const updateFailed: PeerStatus | null = status.updateFailed
    ? { tone: "error", text: "Update failed", short: "Update failed", detail: status.updateFailed }
    : null;
  const line2 = (() => {
    if (updateLine)
      return updateLine.kind === "done" ? (
        <span className="text-[var(--accent-green-text)]">{updateLine.text}</span>
      ) : (
        <span title={updateLine.detail}>{updateLine.text}</span>
      );
    if (status.tone === "off") {
      // Not amber: amber is what a blocked agent wears, and a machine paused
      // here is not asking for anything.
      const copies = strays.length === 1 ? "1 copy here" : `${strays.length} copies here`;
      return <SidebarPeerState status={status} note={strays.length > 0 ? copies : undefined} beforeAction />;
    }
    if (showsState)
      return <SidebarPeerState status={status} beforeAction={nextStep !== null} />;
    if (updateFailed && !(collapsed && segments.length > 0))
      return <SidebarPeerState status={updateFailed} beforeAction={false} />;
    if (!collapsed || segments.length === 0) return undefined;
    return <SidebarRollupLine segments={segments} />;
  })();

  const line2Action = ((): HeaderLine2Action | undefined => {
    if (updateLine)
      return (
        updateLine.action && {
          label: updateLine.action.label,
          tone: updateLine.action.kind === "update" ? "accent" : "muted",
          onClick: onUpdateAction,
        }
      );
    if (!nextStep || !showsState) return undefined;
    const label = NEXT_STEP_LABEL[nextStep];
    return { label, description: `${label} ${alias}`, tone: "strong", onClick: takeStep[nextStep] };
  })();

  const header = (
    <SidebarHeaderShell
      glyph={linuxHost ? <ServerIcon /> : <LaptopIcon size={11} />}
      plateClass={peerPlateClass(status)}
      expanded={!collapsed}
      line1={line1}
      line2={line2}
      line2Action={line2Action}
      trailing={
        collapsed && rowCount > 0 ? (
          <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{rowCount}</span>
        ) : undefined
      }
      edgeAgents={collapsed ? edgeAgents : undefined}
      folds={collapsed ? foldsOf([...projects, ...strays.map((stray) => stray.project)]) : undefined}
      active={holdsSelection}
      isContextTarget={menu !== null}
      showMore
      moreLabel={`Options for ${alias}`}
      onToggle={toggle}
      onMore={(x, y) => setMenu({ x, y })}
    />
  );

  // Spacing on both sides: a section can now sit between local rows, and its
  // last row would otherwise butt flush against the one below. Sibling margins
  // collapse, so stacked sections still show a single gap.
  return (
    <div className="my-3 first:mt-0">
      {sortableId ? <SortableItem id={sortableId}>{header}</SortableItem> : header}
      {!collapsed && children}
      {!collapsed && empty && <SidebarHostEmptyRow alias={alias} onAdd={() => addProjectForPeer(slug, alias)} />}

      {menu && (
        <PeerContextMenu
          x={menu.x}
          y={menu.y}
          alias={alias}
          connected={connected}
          canReconnect={canReconnect(status)}
          onTurnOn={fix === "turnOn" ? turnOn : undefined}
          onPairAgain={fix === "pairAgain" ? openConnections : undefined}
          onWake={status.wake && status.wake !== "waking" ? wake : undefined}
          onConnectionSettings={openConnections}
          onAddProject={() => addProjectForPeer(slug, alias)}
          onMoveAgents={() => void askToMoveAgents(slug, alias).then(setMoving)}
          onPairPhone={() => void pairPhone()}
          onSettings={() => openMachineSettings(slug)}
          updateLabel={
            updateLine?.action?.kind === "update" ? updateLine.action.label : undefined
          }
          onUpdate={onUpdateAction}
          onRename={() => setRenameOpen(true)}
          onReconnect={reconnect}
          onDisconnect={() => setConfirmOpen(true)}
          onClose={() => setMenu(null)}
        />
      )}

      <DisconnectPeerDialog
        open={confirmOpen}
        name={alias}
        noun={noun}
        opensThis={!!openerId}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={confirmRemove}
      />

      <MacUpdateQuestionDialog name={alias} question={updateQuestion} onAnswer={answerUpdate} />

      {moving && (
        <MoveAgentsDialog
          slug={slug}
          alias={alias}
          listed={moving}
          onCancel={() => setMoving(null)}
          onMove={(chosen) => {
            setMoving(null);
            void moveListedAgents(slug, alias, chosen);
          }}
        />
      )}

      <RenameModal
        open={renameOpen}
        title={`Rename ${noun}`}
        description={`The name ${MACHINE.thisMachine} lists it under. Nothing changes on the machine itself.`}
        initialValue={alias}
        onClose={() => setRenameOpen(false)}
        onSubmit={(value) => void PeerSetAlias(slug, value)}
      />

      <PairingModal
        pairing={phonePairing.pairing}
        machine={alias}
        outcome={phonePairing.outcome}
        busy={phonePairing.busy}
        onClose={phonePairing.close}
        onNewCode={() => void pairPhone()}
        onRename={(id, name) =>
          void phonePairing.rename(id, name).catch((err) => toast.error(`Couldn't rename it — ${String(err)}`))
        }
      />

      <ConfirmDialog
        open={phonePairError !== null}
        title="Couldn't get a pairing code"
        confirmLabel="Try Again"
        body={
          <>
            <span className="font-medium text-[var(--text-primary)]">{alias}</span> didn&#39;t hand
            back a pairing code — {phonePairError}
          </>
        }
        onCancel={() => setPhonePairError(null)}
        onConfirm={() => {
          setPhonePairError(null);
          void pairPhone();
        }}
      />
    </div>
  );
}
