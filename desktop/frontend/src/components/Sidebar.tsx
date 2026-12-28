import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCloneRuns } from "../clone/cloneRuns";
import { toast } from "../notifications/toast";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, type SortingStrategy } from "@dnd-kit/sortable";
import { ProjectStatusLight } from "./ProjectStatusLight";
import { projectNoteLine } from "./projectNoteLine";
import { RowMenuButton } from "./RowMenuButton";
import { DEFAULT_SHOW_PINNED_AGENT_TABS, getSettings, saveSettings, useSettingsStore } from "../store/settings";
import { foldAgentRows } from "../sidebarPinnedAgents";
import { useAppStore } from "../store/app";
import { useTabShares } from "../store/tabShares";
import { pickCodexAccount } from "../store/codexAccountPick";
import { useTerminalTitles } from "../store/terminalTitles";
import { useAgentsByProject } from "../hooks/useAgentsByProject";
import { useAtPlanLimit } from "../hooks/useAtPlanLimit";
import { useClaudeAccountMenu } from "../hooks/useClaudeAccountMenu";
import { EventsOn } from "../../bridge/runtime";
import { GetVersion, SetClipboardText } from "../../bridge/commands";
import {
  isDuplicate,
  type DuplicateMode,
  type PendingDuplicate,
  type ProjectGroup,
  type ProjectInfo,
} from "../types";
import { computeProjectStatus, rowNameClass } from "../agentStatus";
import { agentOnScreen, sidebarProjectAlert, type SidebarAgentRow } from "../sidebarAgents";
import { runAgentTabAction } from "../agentTabAction";
import { useArchiveAgentShortcut } from "../hooks/useArchiveAgentShortcut";
import { useCollapsedAgents, useCollapsedDecks } from "../sidebarCollapsed";
import { SidebarAgentChevron } from "./SidebarAgentChevron";
import { ChevronRightIcon } from "./icons";
import { SidebarDeckRun } from "./SidebarDeckRun";
import { SidebarDeckPullRow } from "./SidebarDeckPullRow";
import { SidebarCloneRows } from "./SidebarCloneRows";
import { SidebarDuplicateSkeletonRow } from "./SidebarDuplicateSkeletonRow";
import {
  COPY_NAME_CLASS,
  ON_ROW_HOVER_CLASS,
  ROW_BASE_CLASS,
  ROW_INDENT_CLASS,
  ROW_TWO_LINE_CLASS,
  rowTrailing,
} from "./sidebarRowClass";
import { peerSectionRows, visiblePeerRowNames, type PeerRowItem } from "./peerSectionRows";
import { awaySectionRows } from "./awayRows";
import { SidebarAwayRows } from "./SidebarAwayRows";
import { toggleAwayFolder } from "../peer/awayProjects";
import { useLastPeerProjects } from "../peer/useLastPeerProjects";
import { deckKindLabel, deckLabel, deckRunDomId } from "./sidebarDeck";
import { SidebarAgentRows } from "./SidebarAgentRows";
import { SidebarRowVideos } from "./SidebarRowVideos";
import { SidebarReadingControls } from "./SidebarReadingControls";
import { SidebarReadingDot } from "./SidebarReadingDot";
import { foldedReading } from "../sidebarReading";
import { useReadingTerminal } from "../tts/readingTab";
import { SidebarAgentSummary } from "./SidebarAgentSummary";
import { SidebarAgentEdges } from "./SidebarAgentEdges";
import { SidebarRollupLine } from "./SidebarRollupLine";
import { SidebarIcon, PlusIcon, ServerIcon } from "./icons";
import { BoardToggleButton } from "./BoardToggleButton";
import { SidebarWindowMark } from "./SidebarWindowMark";
import { focusDetachedTerminal, focusMainTerminal, projectWindow } from "../windowFocus";
import { SidebarFooterNav } from "./SidebarFooterNav";
import { SidebarArchivedOpen } from "./SidebarArchivedOpen";
import { SidebarNoProjects } from "./SidebarNoProjects";
import { SidebarRowLayoutButton } from "./SidebarRowLayoutButton";
import { AppMenuButton } from "./AppMenuButton";
import { isMac } from "../platform";
import { chordLabel } from "../keys";
import { SidebarAgentToolsPill } from "./SidebarAgentToolsPill";
import { SidebarUsage } from "./SidebarUsage";
import { ClaudePoolBanner } from "./ClaudePoolBanner";
import { SortableItem } from "./ui/SortableList";
import {
  type SidebarLayout,
  classify,
  dropFolderTarget,
  expandRemovalSet,
  folderBodyId,
  folderNestId,
  groupById,
  groupIdOf,
  groupToken,
  membershipMap,
  peerSlugOfToken,
  peerToken,
  rangeBetween,
  resolveDuplicateDrop,
  resolveSidebarDrop,
  syncPeerTokens,
} from "./sidebarLayout";
import { SidebarGroupRow } from "./SidebarGroupRow";
import { HEADER_PLATE_CLASS } from "./SidebarHeaderShell";
import { rollupSegments, type RollupSegment } from "./sidebarRollup";
import { edgeAgentsOf, foldsOf } from "../sidebarAgentEdges";
import { peerPlateClass } from "./peerPlate";
import { LaptopIcon } from "./connections/LaptopIcon";
import { GroupContextMenu } from "./GroupContextMenu";
import { FolderDropZone } from "./FolderDropZone";
import { SidebarFolderDropOverlay } from "./SidebarFolderDropOverlay";
import { useSidebarAsks } from "../hooks/useSidebarAsks";
import { useSidebarFolderDrop } from "../hooks/useSidebarFolderDrop";
import { FOLDER_DROP_ATTR } from "../sidebarFolderDrop";
import { useSidebarResize } from "../hooks/useSidebarResize";
import { useKeyboardShortcut } from "../hooks/useKeyboardShortcut";
import { useSidebarProjectKeys } from "../hooks/useSidebarProjectKeys";
import { useDuplicateRequests } from "../hooks/useDuplicateRequests";
import { useDuplicateRequest, type DuplicateRequest } from "../store/duplicateRequest";
import type { DuplicateDraft } from "../duplicateDraft";
import { useGitRequests } from "../hooks/useGitRequests";
import { ProjectContextMenu, type FollowingMenuState } from "./ProjectContextMenu";
import { ProjectGitModals, type GitModalTarget } from "./ProjectGitModals";
import { BulkDuplicateDialog, type BulkDuplicateOptions } from "./BulkDuplicateDialog";
import { CopySpaceDialog } from "./CopySpaceDialog";
import { syncSourceFor } from "./syncSource";
import { useIgnoredSyncStore } from "./ignored/ignoredSyncStore";
import { syncPairsFor } from "./ignored/syncPairs";
import { buildPeerSections, followForRow, type MirrorRow, type PeerSection } from "./peerSections";
import { RemoveSyncedCopyDialog } from "./RemoveSyncedCopyDialog";
import { DeleteCopyBody } from "./DeleteCopyBody";
import { RemoveWithCopiesBody } from "./RemoveWithCopiesBody";
import { TrashProjectBody } from "./TrashProjectBody";
import { syncSupported } from "../syncApi";
import { FollowIndicator } from "./FollowIndicator";
import { useFollowState } from "../hooks/useFollowState";
import { followPause, followResume, followStop, isUnfinished } from "../followApi";
import { showSetUp } from "../firstSyncOf";
import { openFirstSync } from "../store/firstSyncs";
import { FirstSyncHost } from "./FirstSyncHost";
import { displayNameForProjectName, findParentProject, projectDisplayName } from "./ProjectNameDisplay";
import { WorkStatusMark } from "./WorkStatusMark";
import { SidebarNotifyMark } from "./SidebarNotifyMark";
import { useWorkStatusDialogs } from "./useWorkStatusDialogs";
import { SidebarWorkStatusKeys } from "./SidebarWorkStatusKeys";
import { SidebarUpdateRow } from "./SidebarUpdateRow";
import { useUpdateInstall } from "./useUpdateInstall";
import { useWorkStatusesStore } from "../store/workStatuses";
import type { WorkStatusInput } from "../workStatus";
import { RenameModal } from "./RenameModal";
import { ProjectRenameModal } from "./ProjectRenameModal";
import { SelectionContextMenu } from "./SelectionContextMenu";
import { SidebarSelectionBar } from "./SidebarSelectionBar";
import { useSideBySideMenu } from "../hooks/useSideBySideMenu";
import { useSideBySide, useSideBySideColumns } from "../store/sideBySide";
import { MAX_SIDE_BY_SIDE } from "../sideBySide";
import { BatchDeleteDialog } from "./BatchDeleteDialog";
import { useMergedCopies } from "../store/mergedCopies";
import { DeleteFolderDialog } from "./DeleteFolderDialog";
import { CheckboxBox } from "./ChangedFilesTree";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { SpinnerIcon } from "./project-detail/icons";
import { SidebarOriginMark } from "./SidebarOriginMark";
import { AboutEditModal } from "./AboutEditModal";
import { openAboutEditor } from "../store/aboutEditor";
import { SidebarRowName } from "./SidebarRowName";
import { SidebarRowSide } from "./SidebarRowSide";
import { SidebarRowAgents } from "./SidebarRowAgents";
import { SidebarRowLinks } from "./SidebarRowLinks";
import { SidebarRowTodos } from "./SidebarRowTodos";
import { SidebarRowExtraLines } from "./SidebarRowExtraLines";
import { useSidebarRowLayout } from "../hooks/useSidebarRowLayout";
import { useRowDataOf } from "../hooks/useRowDataOf";
import { rowLines } from "../sidebarRowDetails";
import { SidebarMergedMark } from "./SidebarMergedMark";
import { SidebarMergedOffer } from "./SidebarMergedOffer";
import { SidebarOriginAction } from "./SidebarOriginAction";
import { recheckOrigin } from "../originActions";
import { logDiagnostic } from "../diagnostics";
import { SidebarPeerSection } from "./SidebarPeerSection";
import { SidebarSharedTabs } from "./share/SidebarSharedTabs";
import { PeerFolderMenus } from "./PeerFolderMenus";
import {
  dropHostRow,
  fileHostProject,
  toggleHostFolder,
  useHostFolderDialogs,
  useHostFolders,
  useHostFoldersSync,
} from "../peer/useHostFolders";
import { groupOf } from "../peer/hostFolders";
import {
  isPeerRowId,
  movePeerRow,
  orderPeerProjects,
  peerRowNameOf,
  peerRowToken,
  prunePeerRowOrder,
} from "./peerRowOrder";
import { isPeerName, peerRawName, peerSlugOf, stripMarker } from "../peer/markers";
import { peerAlias, usePeerState } from "../peer/usePeerState";
import { isLinuxHost } from "../peer/platform";
import { useMacUpdateWatch } from "../peer/useMacUpdateWatch";
import { SidebarSendLaterMark } from "./SidebarSendLaterMark";
import { SidebarPinned } from "./SidebarPinned";
import { reorderPinned, togglePinned, togglePinnedWithUndo, usePinnedProjects } from "../hooks/usePinnedProjects";
import { partitionRemoval, removalVerb } from "../removalGroups";
import { askArchiveProjects } from "../store/projectArchive";
import { openReleasePage, UPDATES_INSTALL_IN_APP } from "../releasePage";
import { checkForUpdate, noteUpdateCheck, useUpdateCheck } from "../store/updateCheck";

// Half a row: `py-2` (8px twice) around `text-sm`'s 20px line. The elbows meet a
// row here, and a row showing its agents is taller than the block it sits in, so
// this cannot be expressed as a fraction of that block.
const ROW_HALF = "18px";
// Line 1's midline on a two-line row, where `controlTop` also centres the arrow.
const ROW_TWO_LINE_HALF = "14px";
// Room for each copy's name beside the work it would lose.
const COPIES_DIALOG_WIDTH = "w-[460px] max-w-[calc(100vw-32px)]";
const MUTED_STYLE = { color: "var(--text-muted)" } as const;
const EMPTY_FOLDER_CLASS = `mb-0.5 rounded-md px-3 py-1.5 text-[11px] italic text-[var(--text-muted)] ${ROW_INDENT_CLASS}`;
// Select mode deals every deck out, a paired Mac's as well as this one's.
const NO_DECKS: ReadonlySet<string> = new Set();

const UNTAME_DOM_ID = /[^a-zA-Z0-9_-]/g;

/** A project name is a DOM id too (scroll-into-view), so it has to be tame. */
const projectRowDomId = (name: string) =>
  `sidebar-project-${name.replace(UNTAME_DOM_ID, "_")}`;

interface SidebarProps {
  projects: ProjectInfo[];
  groups: ProjectGroup[];
  sidebarOrder: string[];
  selected: string | null;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  onSelect: (name: string) => void;
  onOpenProjectView: (name: string, view: "config" | "notes" | "ai" | "memory" | "gallery" | "sites") => void;
  onToggle: (name: string) => void;
  onTerminals: () => void;
  /** Opens one of the global Terminals' tabs. */
  onTerminalTab: (terminalId: string) => void;
  onStats: () => void;
  onUsage: () => void;
  onScheduled: () => void;
  onMobile: () => void;
  onFeedback: () => void;
  onSettings: () => void;
  onAddProject: () => void;
  onBulkDuplicate: (name: string, count: number, opts: BulkDuplicateOptions & { editAgain: () => void }) => void;
  onRemoveProject: (name: string) => void;
  onRemoveProjectCascade: (name: string) => void;
  onRemoveProjectFromDisk: (name: string) => void;
  onRemoveProjectsBatch: (names: string[]) => void;
  onRenameProject: (name: string, label: string) => void;
  onSetWorkStatus: (name: string, input: WorkStatusInput | null) => void;
  onMoveProjectRoot: (name: string, newRoot: string) => Promise<void>;
  onApplySidebarLayout: (layout: SidebarLayout) => void;
  onReorderDuplicate: (name: string, overName: string) => void;
  onCreateGroup: (name: string, opts?: { initialMembers?: string[] }) => void;
  onRenameGroup: (id: string, name: string) => void;
  onDeleteGroup: (id: string, keepProjects?: boolean) => void;
  onToggleGroupCollapsed: (id: string) => void;
  onMoveProjectToGroup: (name: string, groupId: string | null) => void;
  onMoveProjectsToGroup: (names: string[], groupId: string | null) => void;
  onDetachProject: (name: string) => void;
  onAttachProject: (name: string) => void;
  detached: Set<string>;
  detachedSelf?: string;
  showTerminals: boolean;
  showStats: boolean;
  showUsage: boolean;
  showMobile: boolean;
  showScheduled: boolean;
  showSettings: boolean;
  duplicatingNames: string[];
  pendingDuplicates: PendingDuplicate[];
}

// One rendered sidebar row: a folder header, a project (loose, member, or
// duplicate), the empty-folder drop target, or a paired Mac's whole section.
type TreeItem =
  // `count` is the members that resolve to a live project, not members.length:
  // a folder can hold a name whose project isn't in the current list, and the
  // header must count what the folder actually shows.
  | {
      kind: "group";
      group: ProjectGroup;
      count: number;
      // What a collapsed folder is hiding, said in words. Rolled up here so the
      // members are scanned once per render rather than once per header.
      segments: RollupSegment[];
      // The projects behind that rollup; empty while the folder is open.
      folded: ProjectInfo[];
    }
  | { kind: "project"; project: ProjectInfo; isChild: boolean; folderId?: string }
  | {
      kind: "deck";
      parent: ProjectInfo;
      children: ProjectInfo[];
      // Copies still being made, dealt after the children as skeleton rows.
      pending: PendingDuplicate[];
      collapsed: boolean;
      folderId?: string;
    }
  | { kind: "empty"; group: ProjectGroup }
  | { kind: "peer"; section: PeerSection; rows: PeerRowItem[]; away: PeerRowItem[] };

// A row in a paired Mac's section. A synced copy there can go by the name the
// project has on that Mac and wear the mark of the copy it keeps here.
interface PeerRowOptions {
  label?: string;
  mark?: React.ReactNode;
}

export function Sidebar({ projects, groups, sidebarOrder, selected, collapsed, onCollapsedChange, onSelect, onOpenProjectView, onToggle, onTerminals, onTerminalTab, onStats, onUsage, onScheduled, onMobile, onFeedback, onSettings, onAddProject, onBulkDuplicate, onRemoveProject, onRemoveProjectCascade, onRemoveProjectFromDisk, onRemoveProjectsBatch, onRenameProject, onSetWorkStatus, onMoveProjectRoot, onApplySidebarLayout, onReorderDuplicate, onCreateGroup, onRenameGroup, onDeleteGroup, onToggleGroupCollapsed, onMoveProjectToGroup, onMoveProjectsToGroup, onDetachProject, onAttachProject, detached, detachedSelf, showTerminals, showStats, showUsage, showMobile, showScheduled, showSettings, duplicatingNames, pendingDuplicates }: SidebarProps) {
  const checkedUpdate = useUpdateCheck((s) => s.info);
  const updateInfo = checkedUpdate?.updateAvail ? checkedUpdate : null;
  const update = useUpdateInstall();
  const cloning = useCloneRuns((s) => s.runs.length > 0);
  const [contextMenu, setContextMenu] = useState<{ name: string; x: number; y: number } | null>(null);
  const [groupMenu, setGroupMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [confirmTrash, setConfirmTrash] = useState<string | null>(null);
  const [renamingName, setRenamingName] = useState<string | null>(null);
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null);
  // The folder being deleted along with its projects.
  const [purgingGroupId, setPurgingGroupId] = useState<string | null>(null);
  // null = closed; otherwise the create-folder modal is open, optionally
  // seeded with a project to drop into the new folder.
  const [createFolder, setCreateFolder] = useState<{ initialMembers?: string[] } | null>(null);
  const [bulkDuplicate, setBulkDuplicate] = useState<DuplicateRequest | null>(null);
  const customWorkStatuses = useWorkStatusesStore((s) => s.custom);
  const workStatusOrder = useWorkStatusesStore((s) => s.order);
  const workStatusDialogs = useWorkStatusDialogs({ projects, onSetWorkStatus });
  const [gitModal, setGitModal] = useState<GitModalTarget | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  // The machine a selection is on: a paired one's slug, or null for this Mac.
  // A selection stays on one machine, so its bulk actions go to one place.
  const [selectScope, setSelectScope] = useState<string | null>(null);
  const [selectedForDelete, setSelectedForDelete] = useState<Set<string>>(new Set());
  // Anchor row for shift-click range selection; range spans anchor → clicked.
  const [selectionAnchor, setSelectionAnchor] = useState<string | null>(null);
  const [confirmBatch, setConfirmBatch] = useState(false);
  const mergedEntries = useMergedCopies((s) => s.entries);
  const [selectionBarMenu, setSelectionBarMenu] = useState(false);
  const [removingCopy, setRemovingCopy] = useState<{ project: string; macName: string } | null>(
    null,
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const collapsedAgents = useCollapsedAgents((s) => s.collapsed);
  const toggleExpanded = useCollapsedAgents((s) => s.toggle);
  const readingTerminal = useReadingTerminal();
  const collapsedDecks = useCollapsedDecks((s) => s.collapsed);
  const toggleDeck = useCollapsedDecks((s) => s.toggle);
  const { width, handleResizeStart } = useSidebarResize();
  const listRef = useRef<HTMLElement>(null);
  const projectsLoad = useAppStore((s) => s.projectsLoad);
  const folderDrop = useSidebarFolderDrop(listRef, {
    groups,
    onMoveProjectsToGroup,
    onOpen: onSelect,
  });
  const focusProjectTerminal = useAppStore((s) => s.focusProjectTerminal);
  const focusDetachedProject = useAppStore((s) => s.focusDetachedProject);
  const keepPinned = useSettingsStore((s) => s.showPinnedAgentTabs ?? DEFAULT_SHOW_PINNED_AGENT_TABS);
  const focusedTerminals = useTerminalTitles((s) => s.focusedByProject);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // An agent row opens the terminal the agent is in, in whichever window the
  // project opens in; one whose pane the backend never named can still only take
  // you to the project. Stable, so the agent list can skip re-rendering with the
  // rest of the sidebar.
  const openAgent = useCallback(
    async (projectName: string, agent: Pick<SidebarAgentRow, "terminalId">) => {
      const id = agent.terminalId;
      if (!id) return onSelect(projectName);
      const where = projectWindow(projectName, detached, detachedSelf);
      if (where === "main") return focusMainTerminal(projectName, id);
      if (where === "own" && (await focusDetachedProject(projectName))) {
        return focusDetachedTerminal(projectName, id);
      }
      focusProjectTerminal(projectName, id);
    },
    [focusProjectTerminal, focusDetachedProject, onSelect, detached, detachedSelf],
  );
  // Remote (peer) projects render in their Mac's own section, never as folder
  // members or select-mode rows — but the section itself is a top-level slot the
  // user can drag, so a remote host can sit above the local projects.
  const { state: peerState, loaded: peersLoaded } = usePeerState();
  useMacUpdateWatch(peerState.peers);
  // The folders of each host that shares them, which its section lays its rows
  // into. How far each one is folded is this Mac's own.
  useHostFoldersSync(peerState.peers);
  const hostFolders = useHostFolders((s) => s.bySlug);
  const hostFolderMenu = useHostFolderDialogs((s) => s.menu);
  // Followed projects, keyed by the local project the other Mac's work lands in.
  const { follows } = useFollowState();
  // Each Mac's section, and the synced copies those sections render instead of the
  // local list.
  const lastKnown = useLastPeerProjects(projects);
  const { sections: hostSections, hostedRemotely } = useMemo(
    () => buildPeerSections(projects, follows, peerState.peers, lastKnown),
    [projects, follows, peerState.peers, lastKnown],
  );
  // A host lists its projects in its own order; this Mac's preferred order for
  // them is a setting of its own, since peer projects never join sidebarOrder.
  // A host that shares its folders shares the order around them too.
  const peerRowOrder = useSettingsStore((s) => s.peerProjectOrder);
  const peerSections = useMemo(
    () =>
      hostSections.map((section) => ({
        ...section,
        projects: hostFolders[section.slug]
          ? section.projects
          : orderPeerProjects(section.projects, peerRowOrder?.[section.slug]),
      })),
    [hostSections, peerRowOrder, hostFolders],
  );
  const localProjects = useMemo(
    () => projects.filter((p) => !isPeerName(p.name) && !hostedRemotely.has(p.name)),
    [projects, hostedRemotely],
  );

  // The persisted order plus a slot for every paired Mac. Slots are only synced
  // once the pairing list is known — before that an empty list would read as
  // "nothing is paired" and drop every remote host's place.
  const order = useMemo(
    () =>
      peersLoaded
        ? syncPeerTokens(sidebarOrder, peerState.peers.map((p) => p.slug))
        : sidebarOrder,
    [sidebarOrder, peerState.peers, peersLoaded],
  );
  const layoutRef = useRef<SidebarLayout>({ order, groups });
  layoutRef.current = { order, groups };

  // One being deleted with everything in it is out of sight, but keeps its place
  // in the layout a drag saves until it's gone.
  const removingGroups = useAppStore((s) => s.removingGroups);
  const shownGroups = useMemo(
    () => (removingGroups.size === 0 ? groups : groups.filter((g) => !removingGroups.has(g.id))),
    [groups, removingGroups],
  );

  const contextProject = contextMenu
    ? projects.find((p) => p.name === contextMenu.name)
    : null;
  // A host's project files into that host's folders, when it shares them.
  const contextSlug = contextMenu && isPeerName(contextMenu.name) ? peerSlugOf(contextMenu.name) : null;
  // A paired server keeps no logins: its projects' are kept here (SERVER_LOGIN_COMMANDS).
  const contextOnServer = peerState.peers.some((p) => p.slug === contextSlug && isLinuxHost(p));
  const contextHostFolders = contextSlug ? hostFolders[contextSlug] : undefined;
  const selectionHostFolders = selectScope ? hostFolders[selectScope] : undefined;
  const sideBySideColumns = useSideBySideColumns(selected);
  const sideBySideItems = useSideBySideMenu(
    contextMenu?.name ?? null,
    selected,
    sideBySideColumns,
    projects,
  );
  const openSideBySide = useSideBySide((s) => s.open);

  // The follow the right-clicked row belongs to — the remote project's row and its
  // local copy both resolve to it, since either one is a way to reach the same sync.
  const rowFollow = useMemo(
    () => (contextMenu ? followForRow(follows, projects, contextMenu.name) : undefined),
    [contextMenu, follows, projects],
  );

  // Only a peer's project row offers syncing, and only when its Mac can serve it
  // and does not already have a copy here.
  const syncSource = useMemo(
    () =>
      contextMenu && syncSupported() && !rowFollow
        ? syncSourceFor(projects, peerState.peers, contextMenu.name)
        : null,
    [contextMenu, projects, peerState.peers, rowFollow],
  );
  const ignoredPairs = useMemo(
    () => (contextMenu ? syncPairsFor(contextMenu.name, projects, peerState.peers) : []),
    [contextMenu, projects, peerState.peers],
  );

  const contextFollow = useMemo((): FollowingMenuState | undefined => {
    if (!rowFollow) return undefined;
    const target = rowFollow.project;
    const onCopysOwnRow = contextMenu?.name === target;
    const fail = (err: unknown) => toast.error(String(err));
    return {
      macName: peerAlias(peerState.peers, rowFollow.slug),
      paused: Boolean(rowFollow.paused),
      onOpenCopy: onCopysOwnRow ? undefined : () => onSelect(target),
      onPause: () => void followPause(target).catch(fail),
      onResume: () => void followResume(target).catch(fail),
      onStop: () => void followStop(target).catch(fail),
      onRemoveCopy: () => setRemovingCopy({ project: target, macName: peerAlias(peerState.peers, rowFollow.slug) }),
      unfinished: isUnfinished(rowFollow)
        ? {
            onShow: rowFollow.paused ? undefined : () => showSetUp(rowFollow),
            onCancel: () => void followStop(target).catch(fail),
          }
        : undefined,
    };
  }, [rowFollow, contextMenu, peerState.peers, onSelect]);

  // Lookup across BOTH local and peer projects. projectByName (built later) holds
  // only local projects since it drives the reorderable tree; context-menu-driven
  // modals (rename / remove / duplicate) must resolve a peer row's target too.
  const allByName = useMemo(() => new Map(projects.map((p) => [p.name, p])), [projects]);
  const pinned = usePinnedProjects(allByName);
  const pinnedNames = useMemo(() => new Set(pinned.map((p) => p.name)), [pinned]);
  const atPlanLimit = useAtPlanLimit();
  // A pinned project stays on screen above the list, so its agents can't get lost
  // when its place in the list scrolls away.
  const unpinnedEdgeAgents = (projects: ProjectInfo[]) =>
    edgeAgentsOf(
      projects.filter((p) => !pinnedNames.has(p.name)),
      atPlanLimit,
    );

  const agentsByProject = useAgentsByProject(projects);
  useArchiveAgentShortcut(agentsByProject, selected);
  const { asks, problems } = useSidebarAsks(
    projects,
    agentsByProject,
    pinnedNames,
    selected === null ? null : focusedTerminals[selected] ?? null,
  );
  const rowLayout = useSidebarRowLayout();
  const rowDataOf = useRowDataOf(rowLayout);

  const openGitModal = (kind: GitModalTarget["kind"]) => {
    if (contextProject?.root && contextMenu) {
      setGitModal({ name: contextMenu.name, path: contextProject.root, kind });
    }
  };

  // Build the rendered tree from projects + folders + peer sections + the
  // interleaved order. Duplicates ride immediately after their parent;
  // brand-new projects not yet in the persisted order are appended loose so
  // they never vanish.
  const { items, sortableIds, projectByName, memberOf, childrenOf, childProjectsOf, childOf } = useMemo(() => {
    const byName = new Map<string, ProjectInfo>();
    for (const p of localProjects) byName.set(p.name, p);
    const sectionBySlug = new Map(peerSections.map((s) => [s.slug, s]));
    const membership = membershipMap(groups);
    // Duplicates nest under their parent — unless one was explicitly placed in a
    // folder, in which case it renders there as a standalone member instead.
    const childrenByParent = new Map<string, ProjectInfo[]>();
    for (const p of localProjects) {
      if (isDuplicate(p, byName) && !membership.has(p.name)) {
        const arr = childrenByParent.get(p.parentName!);
        if (arr) arr.push(p);
        else childrenByParent.set(p.parentName!, [p]);
      }
    }
    const groupsById = new Map(shownGroups.map((g) => [g.id, g]));
    // A copy on its way joins its parent's deck as a skeleton. Select mode lists
    // what can be ticked, and a copy that isn't there yet can't be.
    const pendingByParent = new Map<string, PendingDuplicate[]>();
    if (!selectMode) {
      for (const p of pendingDuplicates) {
        if (!byName.has(p.parent)) continue;
        const arr = pendingByParent.get(p.parent);
        if (arr) arr.push(p);
        else pendingByParent.set(p.parent, [p]);
      }
    }

    const out: TreeItem[] = [];
    const ids: string[] = [];
    const rendered = new Set<string>();
    const pushProject = (p: ProjectInfo, folderId?: string) => {
      out.push({ kind: "project", project: p, isChild: false, folderId });
      ids.push(p.name);
      rendered.add(p.name);
      const children = childrenByParent.get(p.name) ?? [];
      const pending = pendingByParent.get(p.name) ?? [];
      if (children.length === 0 && pending.length === 0) return;
      // Select mode deals every deck out: the fold's control is the status dot,
      // and that slot belongs to the checkbox while a selection is being made.
      // A deck holding nothing but skeletons has no fold control, so it can't
      // be left shut by a stale collapse.
      const collapsed = !selectMode && children.length > 0 && collapsedDecks.has(p.name);
      out.push({ kind: "deck", parent: p, children, pending, collapsed, folderId });
      for (const child of children) {
        rendered.add(child.name);
        if (!collapsed) ids.push(child.name);
      }
    };

    const seenGroups = new Set<string>();
    const emitGroup = (g: ProjectGroup) => {
      seenGroups.add(g.id);
      const members = g.members
        .map((n) => byName.get(n))
        .filter((p): p is ProjectInfo => !!p);
      const folded = g.collapsed
        ? members.flatMap((m) => [m, ...(childrenByParent.get(m.name) ?? [])])
        : [];
      const segments = g.collapsed ? rollupSegments(folded) : [];
      out.push({ kind: "group", group: g, count: members.length, segments, folded });
      ids.push(groupToken(g.id));
      if (!g.collapsed) {
        if (members.length === 0) out.push({ kind: "empty", group: g });
        for (const mp of members) pushProject(mp, g.id);
      } else {
        members.forEach((mp) => rendered.add(mp.name));
      }
    };
    const seenPeers = new Set<string>();
    const peerDecks = new Map<string, ProjectInfo[]>();
    for (const token of order) {
      const id = groupIdOf(token);
      if (id !== null) {
        const g = groupsById.get(id);
        if (g && !seenGroups.has(id)) emitGroup(g);
        continue;
      }
      const slug = peerSlugOfToken(token);
      if (slug !== null) {
        // A Mac with nothing to show (away, and nothing synced from it) keeps
        // its slot in the order but renders no section.
        const section = sectionBySlug.get(slug);
        if (!section || seenPeers.has(slug)) continue;
        seenPeers.add(slug);
        // The section's own rows sort among themselves; the synced copies it
        // also renders (section.strays) stay put.
        const peer = peerSectionRows(
          section.projects,
          selectMode ? [] : pendingDuplicates,
          selectMode ? NO_DECKS : collapsedDecks,
          hostFolders[slug],
        );
        const away = awaySectionRows(
          section.away,
          peerRowOrder?.[slug],
          collapsedDecks,
          lastKnown.bySlug[slug]?.folders,
        );
        out.push({ kind: "peer", section, rows: peer.rows, away });
        ids.push(token, ...peer.ids);
        for (const [parent, children] of peer.decks) peerDecks.set(parent, children);
        continue;
      }
      const p = byName.get(token);
      if (!p || rendered.has(token)) continue;
      if (isDuplicate(p, byName)) continue;
      if (membership.has(token)) continue;
      pushProject(p);
    }
    // Folders missing from the order (defensive — reconcile normally adds them).
    for (const g of shownGroups) {
      if (!seenGroups.has(g.id)) emitGroup(g);
    }
    // Brand-new loose projects not yet persisted into the order.
    for (const p of localProjects) {
      if (rendered.has(p.name)) continue;
      if (isDuplicate(p, byName)) continue;
      if (membership.has(p.name)) continue;
      pushProject(p);
    }
    // Sibling sets for the duplicate drag: the names under each parent, and the
    // way back from a duplicate to that parent.
    const childrenOf = new Map<string, string[]>();
    const childOf = new Map<string, string>();
    for (const [parent, children] of childrenByParent) {
      childrenOf.set(parent, children.map((c) => c.name));
      for (const child of children) childOf.set(child.name, parent);
    }
    // A paired Mac's copies sort by their row ids, which are what its section
    // registers for dragging.
    for (const [parent, children] of peerDecks) {
      const tokens = children.map((c) => peerRowToken(c.name));
      childrenOf.set(peerRowToken(parent), tokens);
      for (const token of tokens) childOf.set(token, peerRowToken(parent));
    }
    return {
      items: out,
      sortableIds: ids,
      projectByName: byName,
      memberOf: membership,
      childrenOf,
      childProjectsOf: new Map([...childrenByParent, ...peerDecks]),
      childOf,
    };
  }, [localProjects, groups, shownGroups, order, peerSections, pendingDuplicates, collapsedDecks, selectMode, hostFolders, peerRowOrder, lastKnown]);
  const childOfRef = useRef(childOf);
  childOfRef.current = childOf;

  // Project names in rendered top-to-bottom order — the axis a shift-click
  // range is measured along. Collapsed-folder members aren't rendered, so they
  // fall outside any range, matching what the user can actually see.
  const visualProjectNames = useMemo(
    () =>
      items.flatMap((it) => {
        if (it.kind === "project") return [it.project.name];
        if (it.kind === "deck") return it.collapsed ? [] : it.children.map((c) => c.name);
        if (it.kind === "peer") return visiblePeerRowNames(it.rows);
        return [];
      }),
    [items],
  );

  // Leaving select mode (or running out of projects) clears the pending
  // selection; deleting projects drops their now-stale names from the set.
  useEffect(() => {
    if (!selectMode) return;
    if (projects.length === 0) {
      setSelectMode(false);
      return;
    }
    setSelectedForDelete((prev) => {
      const valid = new Set(projects.map((p) => p.name));
      const next = new Set([...prev].filter((n) => valid.has(n)));
      return next.size === prev.size ? prev : next;
    });
  }, [selectMode, projects]);

  // Removing an original also removes its duplicates (matching the single
  // cascade delete), so expand the pending set before partitioning.
  const removalProjects = useMemo(
    () => expandRemovalSet(projects, allByName, selectedForDelete),
    [selectedForDelete, projects, allByName],
  );

  const enterSelectMode = (preselect?: string) => {
    setSelectedForDelete(preselect ? new Set([preselect]) : new Set());
    setSelectionAnchor(preselect ?? null);
    setSelectScope(preselect ? peerSlugOf(preselect) : null);
    setSelectMode(true);
  };
  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedForDelete(new Set());
    setSelectionAnchor(null);
  };
  const scopeNames = visualProjectNames.filter((n) => peerSlugOf(n) === selectScope);
  const allSelected = scopeNames.length > 0 && scopeNames.every((n) => selectedForDelete.has(n));
  const selectionGroups = selectScope ? (selectionHostFolders?.groups ?? null) : shownGroups;
  const selectionInGroup = [...selectedForDelete].some((n) =>
    selectScope ? Boolean(selectionHostFolders && groupOf(selectionHostFolders, n)) : memberOf.has(n),
  );
  const openSelectionSideBySide =
    selectedForDelete.size >= 2 && selectedForDelete.size <= MAX_SIDE_BY_SIDE
      ? () => {
          openSideBySide([...selectedForDelete]);
          exitSelectMode();
        }
      : undefined;
  const removeSelection = () => {
    if (selectedForDelete.size > 0) setConfirmBatch(true);
  };
  const selectionRemoveVerb = removalVerb(partitionRemoval(removalProjects));
  const archiveSelection = [...selectedForDelete].some((n) => duplicatingNames.includes(n))
    ? undefined
    : () => {
        // A copy goes along with its original.
        const alone = [...selectedForDelete].filter((n) => !selectedForDelete.has(allByName.get(n)?.parentName ?? ""));
        askArchiveProjects(
          alone.map((name) => ({ name, label: displayNameForProjectName(name, projects) })),
          exitSelectMode,
        );
      };
  const moveSelectionToGroup = (groupId: string | null) => {
    const names = [...selectedForDelete];
    if (selectScope) names.forEach((name) => fileHostProject(selectScope, name, groupId));
    else if (names.length > 0) onMoveProjectsToGroup(names, groupId);
    exitSelectMode();
  };
  const createGroupWithSelection = () => {
    const members = [...selectedForDelete];
    if (selectScope) useHostFolderDialogs.setState({ creating: { slug: selectScope, members } });
    else setCreateFolder({ initialMembers: members });
    exitSelectMode();
  };
  const claudeMenuNames = useMemo(
    () => (selectMode ? selectedForDelete : new Set(contextMenu && [contextMenu.name])),
    [selectMode, selectedForDelete, contextMenu],
  );
  const claudeMenu = useClaudeAccountMenu(
    claudeMenuNames,
    selectMode ? selectScope : contextSlug,
    projects,
    selectMode ? exitSelectMode : undefined,
  );
  const toggleSelected = (name: string) =>
    setSelectedForDelete((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  // Clicking a project row. Shift-click selects the inclusive range from the
  // anchor (the last row clicked) to the clicked row, entering select mode and
  // adding to whatever is selected. A plain click navigates, or toggles one row
  // when already in select mode. The anchor tracks the last row the user
  // actually clicked rather than the open project — they diverge for detached
  // rows (which only focus a window) and across non-project views.
  const handleRowClick = (name: string, e: React.MouseEvent) => {
    if (e.shiftKey) {
      const scope = selectMode ? selectScope : peerSlugOf(name);
      const onScope = (n: string) => peerSlugOf(n) === scope;
      if (!onScope(name)) return;
      const anchor = selectionAnchor && onScope(selectionAnchor) ? selectionAnchor : name;
      const range = rangeBetween(visualProjectNames, anchor, name).filter(onScope);
      const add = range.length > 0 ? range : [name];
      setSelectedForDelete((prev) => new Set([...prev, ...add]));
      if (!selectMode) {
        setSelectScope(scope);
        setSelectMode(true);
      }
      // Keep extending from the original anchor across shift-clicks, but
      // re-seed to the clicked row once that anchor is gone (e.g. its project
      // was removed) so range selection can't get stuck.
      setSelectionAnchor((prev) =>
        prev && onScope(prev) && visualProjectNames.includes(prev) ? prev : name,
      );
      return;
    }
    if (selectMode) {
      toggleSelected(name);
    } else {
      onSelect(name);
    }
    setSelectionAnchor(name);
  };

  // Escape leaves select mode, but only when no menu is open (the open menu's
  // own Escape handler closes it first).
  useKeyboardShortcut(
    { key: "Escape" },
    exitSelectMode,
    selectMode && !contextMenu && !groupMenu && !selectionBarMenu,
  );

  const openDuplicate = (name: string, mode: DuplicateMode, draft?: DuplicateDraft) => {
    if ((selectMode && !draft) || !allByName.has(name)) return;
    if (selectMode) exitSelectMode();
    setContextMenu(null);
    setBulkDuplicate({ name, mode, draft });
  };
  useDuplicateRequests(openDuplicate);
  useGitRequests(setGitModal);
  const { renameShortcut, duplicateShortcut, pinShortcut, deleteShortcut } = useSidebarProjectKeys({
    selected,
    menuTarget: contextMenu?.name ?? null,
    onRename: (name) => {
      if (selectMode || !allByName.has(name)) return;
      setContextMenu(null);
      setRenamingName(name);
    },
    onDuplicate: (name) => openDuplicate(name, "copy"),
    onTogglePin: (name) => {
      const project = allByName.get(name);
      if (selectMode || !project) return;
      setContextMenu(null);
      togglePinnedWithUndo(name, projectDisplayName(project, findParentProject(project, projects)));
    },
    onDelete: (name) => {
      setContextMenu(null);
      if (selectMode) {
        if (selectedForDelete.size > 0) setConfirmBatch(true);
      } else if (allByName.has(name) && !duplicatingNames.includes(name)) {
        setConfirmRemove(name);
      }
    },
  });

  // Selection moves without a click too (Ctrl+Tab, ⌘-number); keep
  // the selected row visible. A row the sidebar doesn't render — one inside a
  // collapsed folder, deck or Mac's section — has no element and is left alone.
  useEffect(() => {
    if (selected)
      document.getElementById(projectRowDomId(selected))?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const renamingProject = renamingName ? allByName.get(renamingName) : undefined;
  const renamingParent = renamingProject?.parentName
    ? allByName.get(renamingProject.parentName)
    : undefined;
  const renamingHasWorktrees = projects.some(
    (project) => project.parentName === renamingProject?.name && project.worktree,
  );
  const renamingSlug = peerSlugOf(renamingName);
  const renamingTaken = projects
    .filter((p) => p.name !== renamingName && peerSlugOf(p.name) === renamingSlug)
    .map((p) => projectDisplayName(p, findParentProject(p, projects)));
  const renamingHost = renamingSlug
    ? { slug: renamingSlug, alias: peerAlias(peerState.peers, renamingSlug) }
    : undefined;
  const renamingGroup = renamingGroupId ? groups.find((g) => g.id === renamingGroupId) : undefined;
  const deletingGroup = deletingGroupId ? groups.find((g) => g.id === deletingGroupId) : undefined;
  const deletingGroupCount = deletingGroup
    ? deletingGroup.members.filter((n) => projectByName.has(n)).length
    : 0;
  const menuGroup = groupMenu ? groups.find((g) => g.id === groupMenu.id) : undefined;
  const menuGroupRemovalCount = menuGroup
    ? expandRemovalSet(projects, projectByName, menuGroup.members).length
    : 0;

  // Deleting a folder with its projects goes by the batch delete's rules: a
  // member's copies go too.
  const purgingGroup = purgingGroupId ? groups.find((g) => g.id === purgingGroupId) : undefined;
  const purgeProjects = useMemo(
    () => (purgingGroup ? expandRemovalSet(projects, projectByName, purgingGroup.members) : []),
    [purgingGroup, projects, projectByName],
  );

  const pendingRemove = confirmRemove ? allByName.get(confirmRemove) : undefined;
  const pendingRemoveParent = pendingRemove?.parentName
    ? allByName.get(pendingRemove.parentName)
    : undefined;
  const pendingRemoveLabel = pendingRemove
    ? projectDisplayName(pendingRemove, pendingRemoveParent)
    : "";
  const pendingRemoveDuplicates =
    pendingRemove && !pendingRemove.parentName
      ? projects.filter((p) => p.parentName === pendingRemove.name)
      : [];
  const dupCount = pendingRemoveDuplicates.length;
  const dupPlural = dupCount === 1 ? "" : "s";
  const removeMode: "duplicate" | "cascade" | "plain" = pendingRemove?.parentName
    ? "duplicate"
    : dupCount > 0
    ? "cascade"
    : "plain";
  const removeDialog =
    removeMode === "duplicate"
      ? {
          title: pendingRemove?.worktree ? "Delete worktree" : "Delete duplicate",
          confirmLabel: "Delete",
          confirmText: undefined as string | undefined,
          onConfirm: onRemoveProject,
          body: pendingRemove && (
            <DeleteCopyBody project={pendingRemove} label={pendingRemoveLabel} />
          ),
        }
      : removeMode === "cascade"
      ? {
          title: `Delete project and ${dupCount} duplicate${dupPlural}`,
          confirmLabel: "Delete",
          confirmText: pendingRemoveLabel,
          onConfirm: onRemoveProjectCascade,
          body: pendingRemove && (
            <RemoveWithCopiesBody project={pendingRemove} copies={pendingRemoveDuplicates} />
          ),
        }
      : {
          title: "Remove project",
          confirmLabel: "Remove",
          confirmText: pendingRemoveLabel,
          onConfirm: onRemoveProject,
          body: (
            <>
              Remove{" "}
              <span className="font-medium text-[var(--text-primary)]">
                {pendingRemoveLabel}
              </span>{" "}
              from lpm? This stops any running session and removes the project
              entry. Your source folder stays on disk, so you can add it back
              anytime.
            </>
          ),
        };

  const pendingTrash = confirmTrash ? allByName.get(confirmTrash) : undefined;
  const pendingTrashLabel = pendingTrash ? projectDisplayName(pendingTrash) : "";
  const trashDuplicates = pendingTrash ? projects.filter((p) => p.parentName === pendingTrash.name) : [];

  useEffect(() => EventsOn("update-available", noteUpdateCheck), []);
  useEffect(() => {
    GetVersion()
      .then((version: string) => (version === "dev" ? undefined : checkForUpdate()))
      .catch((err) => logDiagnostic("warn", "update.check_failed", "Update check failed", err));
  }, []);
  const handleUpdate = () => {
    if (!UPDATES_INSTALL_IN_APP) {
      openReleasePage(updateInfo?.latestVersion);
      return;
    }
    update.request();
  };

  // Folder drop zones win over reorder only when a PROJECT is dragged onto a
  // folder it doesn't already belong to; folders and peer sections only reorder.
  // A host's row is sealed inside its section — it can only target its own
  // siblings, and nothing outside can target it — so the list never previews a
  // move that the drop would refuse. A copy there sorts only among its deck, as
  // a local one does.
  const collisionDetection = useMemo<CollisionDetection>(
    () => (args) => {
      const active = String(args.active.id);
      const activeRow = peerRowNameOf(active);
      if (activeRow !== null) {
        const slug = peerSlugOf(activeRow);
        const deck = childOfRef.current.get(active);
        const siblings = args.droppableContainers.filter((c) => {
          const id = String(c.id);
          const name = peerRowNameOf(id);
          if (name === null || name === activeRow) return false;
          const parent = childOfRef.current.get(id);
          return deck !== undefined ? parent === deck : parent === undefined && peerSlugOf(name) === slug;
        });
        return closestCenter({ ...args, droppableContainers: siblings });
      }

      // Reorder fallback never picks a folder zone (those only nest), a host's
      // row, or self.
      const reorderFallback = () => {
        const measurable = args.droppableContainers.filter((c) => {
          const id = String(c.id);
          if (id === active || dropFolderTarget(id) !== null || isPeerRowId(id)) return false;
          const rect = c.rect.current;
          return !!rect && rect.width > 0 && rect.height > 0;
        });
        return closestCenter({ ...args, droppableContainers: measurable });
      };

      const pointer = pointerWithin(args);
      if (pointer.length === 0) return reorderFallback();

      const node = classify(layoutRef.current, active);
      if (node && (node.kind === "loose" || node.kind === "member")) {
        for (const c of pointer) {
          const target = dropFolderTarget(String(c.id));
          if (target === null) continue;
          if (node.kind === "member" && node.groupId === target) continue;
          return [c];
        }
      }
      const items = pointer.filter((c) => {
        const id = String(c.id);
        return dropFolderTarget(id) === null && !isPeerRowId(id) && id !== active;
      });
      return items.length > 0 ? [items[0]] : reorderFallback();
    },
    [],
  );

  // Reorder one host's rows. The whole section's rows are written, not just the
  // moved one, so names the host has since dropped fall out on their own.
  const reorderPeerRow = (activeId: string, overId: string) => {
    const from = peerRowNameOf(activeId);
    const to = peerRowNameOf(overId);
    if (from === null || to === null) return;
    const slug = peerSlugOf(from);
    if (slug === null || slug !== peerSlugOf(to)) return;
    const deck = childOf.get(activeId);
    const siblings = deck ? childrenOf.get(deck)?.map((id) => peerRowNameOf(id) ?? id) : undefined;
    const rows = sortableIds.flatMap((id) => {
      const name = peerRowNameOf(id);
      return name !== null && peerSlugOf(name) === slug ? [name] : [];
    });
    if (dropHostRow(slug, rows, from, to, siblings)) return;
    const section = peerSections.find((s) => s.slug === slug);
    if (!section) return;
    const next = movePeerRow(section.projects.map((p) => p.name), from, to);
    if (!next) return;
    const kept = prunePeerRowOrder(peerRowOrder ?? {}, peerState.peers.map((p) => p.slug));
    void saveSettings({ peerProjectOrder: { ...kept, [slug]: next } }).catch((err) =>
      toast.error(`Failed to save order: ${err}`),
    );
  };

  // A nested duplicate only ever changes places with its siblings, so freeze
  // every other row while one is dragged: the default strategy shifts the whole
  // list below the pointer, which reads as if other folders were about to move.
  const draggedDuplicateParent = activeId ? childOf.get(activeId) : undefined;
  const sortingStrategy = useMemo<SortingStrategy>(() => {
    if (!draggedDuplicateParent) return verticalListSortingStrategy;
    const siblings = childrenOf.get(draggedDuplicateParent) ?? [];
    const first = sortableIds.indexOf(siblings[0]);
    const last = sortableIds.indexOf(siblings[siblings.length - 1]);
    // The parent sits right above its first child, and dropping on it is a move
    // to the top of the siblings — so it counts as an in-range target.
    return (args) =>
      args.index < first ||
      args.index > last ||
      args.overIndex < first - 1 ||
      args.overIndex > last
        ? null
        : verticalListSortingStrategy(args);
  }, [draggedDuplicateParent, childrenOf, sortableIds]);

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragCancel = () => setActiveId(null);
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (isPeerRowId(activeId)) {
      reorderPeerRow(activeId, overId);
      return;
    }
    // A nested duplicate has no slot of its own: dragging one only sorts it
    // among its siblings.
    const parentName = childOf.get(activeId);
    if (parentName) {
      const target = resolveDuplicateDrop(childrenOf, parentName, activeId, overId);
      if (target) onReorderDuplicate(activeId, target);
      return;
    }
    // Dropping onto a nested duplicate targets the slot its parent occupies.
    const next = resolveSidebarDrop(layoutRef.current, activeId, childOf.get(overId) ?? overId);
    if (next) onApplySidebarLayout(next);
  };

  // A row with anything under its name stands taller wherever it sits, so the
  // elbow a folder draws into it has to know as well as the row does.
  const rowIsTall = (project: ProjectInfo, deckCollapsed = false, inPeerSection = false) =>
    rowLines(rowLayout, rowDataOf(project), {
      alert: sidebarProjectAlert(agentsByProject.get(project.name) ?? []) !== null,
      status: deckCollapsed || projectNoteLine(project) !== null,
      origin: showsOrigin(project, inPeerSection),
    }).length > 1;

  // A row in its machine's own list: this Mac's, or a paired Mac's section. A
  // synced copy shown in that section is this Mac's project, in neither.
  const inOwnList = (name: string, inPeerSection: boolean) => inPeerSection === isPeerName(name);
  // A row the selection can tick: one in the own list of the machine it is on.
  const isSelecting = (name: string, inPeerSection: boolean) =>
    selectMode && inOwnList(name, inPeerSection) && peerSlugOf(name) === selectScope;

  const renderProjectRow = (project: ProjectInfo, indented: boolean, peerRow?: PeerRowOptions) => {
    const selecting = isSelecting(project.name, Boolean(peerRow));
    const status = computeProjectStatus(project.statusEntries, atPlanLimit);
    const opensIn = projectWindow(project.name, detached, detachedSelf);
    // A detached project is now mirrored (live in both windows), so the main
    // window highlights it when selected like any other project.
    const isSelected = selected === project.name;
    const isContextTarget = contextMenu?.name === project.name;
    const isBusy = duplicatingNames.includes(project.name);
    const parent = project.parentName ? allByName.get(project.parentName) : undefined;
    const displayName = peerRow?.label ?? projectDisplayName(project, parent);
    const isChecked = selectedForDelete.has(project.name);
    const follow = follows.get(project.name);
    const agents = agentsByProject.get(project.name) ?? [];
    const alert = sidebarProjectAlert(agents);
    const showOrigin = showsOrigin(project, Boolean(peerRow));
    const merged = !selecting && Boolean(project.parentName) && mergedEntries[project.root] !== undefined;
    // Bulk select is a list of names to tick off — the agents belong to the
    // working list, not to that one.
    const {
      canExpand,
      expanded: isExpanded,
      listed: listedAgents,
      showsAll,
    } = foldAgentRows(selecting ? [] : agents, collapsedAgents.has(project.name), keepPinned);
    const muted = Boolean(project.configError) || merged;
    const nameClass = rowNameClass(status, showsAll, muted);
    const mark = peerRow?.mark;

    const indentClass = indented ? ROW_INDENT_CLASS : "";

    const deckChildren = childProjectsOf.get(project.name) ?? [];
    const hasDeck = !selecting && deckChildren.length > 0;
    const deckCollapsed = hasDeck && collapsedDecks.has(project.name);
    const deckSegments = deckCollapsed ? rollupSegments(deckChildren) : [];
    const work = project.workStatus;
    const noteLine = projectNoteLine(project);
    const rowData = rowDataOf(project);
    const lines = rowLines(rowLayout, rowData, {
      alert: alert !== null,
      status: deckCollapsed || noteLine !== null,
      origin: showOrigin,
    });
    const twoLine = lines.length > 1;
    // Tints the parent instead: a folded deck is the only trace of a selected
    // duplicate, which has no row of its own on screen.
    const deckHoldsSelected =
      deckCollapsed && selected !== null && deckChildren.some((c) => c.name === selected);
    const agentHoldsSelected = isSelected && agentOnScreen(listedAgents, focusedTerminals[project.name]);
    const controlTop = twoLine ? "top-[14px]" : "top-1/2";
    const foldedAway = [...(isExpanded ? [] : [project]), ...(deckCollapsed ? deckChildren : [])];
    const edgeAgents = unpinnedEdgeAgents(foldedAway);
    const reading =
      readingTerminal === null || selecting
        ? null
        : foldedReading(readingTerminal, foldedAway.flatMap((p) => agentsByProject.get(p.name) ?? []), listedAgents);
    const trailing = rowTrailing(canExpand, Boolean(mark), reading !== null);
    const trailingPad = isContextTarget ? trailing.menu : trailing.rest;

    const rowShape = twoLine ? ROW_TWO_LINE_CLASS : ROW_BASE_CLASS;

    // A folded deck's rollup outranks the parent's own note: the mark at the
    // row's end keeps the status in view, and the note comes back when the
    // deck is opened.
    const secondLine: React.ReactNode = deckCollapsed ? (
      deckSegments.length > 0 ? (
        <SidebarRollupLine segments={deckSegments} />
      ) : (
        `${deckChildren.length} ${deckKindLabel(deckChildren)}`
      )
    ) : (
      noteLine
    );
    const detailProps = {
      data: rowData,
      layout: rowLayout,
      builtIns: {
        alert: alert && <SidebarAgentSummary agent={alert} />,
        status: secondLine,
        origin: <SidebarOriginMark root={project.root} />,
        prOpens: true,
        todos: rowData.todos?.length ? <SidebarRowTodos todos={rowData.todos} label={displayName} /> : undefined,
        agents: rowData.agents?.length ? (
          <SidebarRowAgents
            project={project.name}
            label={displayName}
            agents={rowData.agents}
            rows={agents}
            known={!project.statusUnknown}
            onOpen={openAgent}
          />
        ) : undefined,
        links: rowData.links && (
          <SidebarRowLinks
            project={project.name}
            label={displayName}
            about={project.about ?? ""}
            links={rowData.links}
            named={rowLayout.linkNames}
          />
        ),
      },
    };

    const active = (isSelected && !agentHoldsSelected) || deckHoldsSelected;
    const sideBySide = sideBySideColumns.includes(project.name);
    const copyAtRest = Boolean(project.parentName) && (selecting ? !isChecked : !active && !sideBySide);

    const identity = (
      <>
        {work && <WorkStatusMark status={work} />}
        <span
          className={copyAtRest ? `truncate ${COPY_NAME_CLASS}` : "truncate"}
          style={muted ? MUTED_STYLE : undefined}
          title={
            project.configError ||
            (project.parentName
              ? `${project.worktree ? "Git worktree" : "Duplicate"} of ${
                  parent ? projectDisplayName(parent) : peerRawName(project.parentName)
                }`
              : displayName)
          }
        >
          <SidebarRowName name={displayName} className={nameClass} />
        </span>
        <SidebarSendLaterMark projectName={project.name} />
        <SidebarNotifyMark projectName={project.name} label={displayName} original={project.parentName} passive={selecting} />
        {!selecting && opensIn !== "here" && <SidebarWindowMark opensIn={opensIn} />}
        {follow && (
          <FollowIndicator follow={follow} macName={peerAlias(peerState.peers, follow.slug)} />
        )}
        <SidebarRowSide details={lines[0].left} place="firstLeft" {...detailProps} />
        <SidebarRowSide
          details={lines[0].right}
          place="firstRight"
          lead={merged ? <SidebarMergedMark root={project.root} /> : undefined}
          {...detailProps}
        />
        {!selecting && (
          <SidebarRowVideos
            projectName={project.name}
            listed={listedAgents}
            className={lines[0].right.length > 0 || merged ? "" : "ml-auto"}
          />
        )}
      </>
    );

    const buttonClass = selecting
      ? `${ROW_BASE_CLASS} ${indentClass} ${
          isChecked
            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        }`
      : `${rowShape} ${trailingPad} ${indentClass} ${
          isContextTarget ? "ring-1 ring-inset ring-[var(--accent-cyan)]/60" : ""
        } ${
          active
            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
            : sideBySide
              ? "bg-[var(--bg-active)]/50 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] data-[linked]:bg-[var(--bg-hover)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] data-[linked]:bg-[var(--bg-hover)] data-[linked]:text-[var(--text-primary)]"
        }`;

    return (
      <>
        <div className="group relative">
          <button
            id={projectRowDomId(project.name)}
            data-project-row={project.name}
            data-edge-agent={edgeAgents}
            data-folds={foldsOf(foldedAway)}
            onClick={(e) =>
              (selectMode ? selecting : inOwnList(project.name, Boolean(peerRow)))
                ? handleRowClick(project.name, e)
                : onSelect(project.name)
            }
            onDoubleClick={
              selecting
                ? undefined
                : () => {
                    if (getSettings().doubleClickToToggle) onToggle(project.name);
                  }
            }
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({ name: project.name, x: e.clientX, y: e.clientY });
            }}
            className={`group/row ${buttonClass}`}
          >
            {selecting ? (
              <span className="shrink-0">
                <CheckboxBox
                  state={isChecked ? "all" : "none"}
                  tone={project.running ? "green" : "blue"}
                />
              </span>
            ) : (
              // The fade belongs to the slot, not to the dot: the arrow replaces
              // whichever mark is standing here, spinner included. `h-5` is line
              // 1 of a two-line row, and a no-op inside a one-line row.
              <span
                className={`flex h-5 shrink-0 items-center ${
                  hasDeck ? "transition-opacity duration-100 group-hover:opacity-0" : ""
                }`}
              >
                {isBusy ? (
                  <span className="text-[var(--text-muted)]">
                    <SpinnerIcon />
                  </span>
                ) : reading ? (
                  <SidebarReadingDot terminalId={reading} />
                ) : (
                  <ProjectStatusLight project={project} />
                )}
              </span>
            )}
            {twoLine ? (
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex min-w-0 items-center gap-3">{identity}</span>
                <SidebarRowExtraLines lines={lines.slice(1)} {...detailProps} />
              </span>
            ) : (
              identity
            )}
          </button>
          {hasDeck && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleDeck(project.name);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-expanded={!deckCollapsed}
              aria-controls={deckRunDomId(project.name)}
              aria-label={deckLabel(deckChildren, projectDisplayName(project, parent), deckCollapsed)}
              // Centred on the dot it stands in for — 16px in, or 31px once a
              // folder has stepped the row — so no name moves.
              className={`absolute ${controlTop} flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100 ${
                indented ? "left-[21px]" : "left-[6px]"
              }`}
            >
              <span
                className={`transition-transform duration-150 [&_svg]:h-3 [&_svg]:w-3 ${
                  deckCollapsed ? "" : "rotate-90"
                }`}
              >
                <ChevronRightIcon />
              </span>
            </button>
          )}
          {(canExpand || mark || reading) && (
            <span
              className={`absolute ${controlTop} -translate-y-1/2 transition-[right] ${
                mark || reading ? "flex items-center gap-1" : ""
              } ${isContextTarget ? "right-9" : "right-2 group-hover:right-9"}`}
            >
              {reading && <SidebarReadingControls className={isContextTarget ? "" : ON_ROW_HOVER_CLASS} />}
              {mark}
              {canExpand && (
                <SidebarAgentChevron
                  expanded={isExpanded}
                  label={displayName}
                  onToggle={() => toggleExpanded(project.name)}
                />
              )}
            </span>
          )}
          {showOrigin && (
            <SidebarOriginAction
              root={project.root}
              projectName={displayName}
              className={`${controlTop} ${trailing.action}`}
              onResolve={() => setGitModal({ name: project.name, path: project.root, kind: "merge" })}
            />
          )}
          {!selecting && (
            <RowMenuButton
              open={isContextTarget}
              label={displayName}
              placement={controlTop}
              onOpen={(x, y) => setContextMenu({ name: project.name, x, y })}
            />
          )}
        </div>
        {listedAgents.length > 0 && (
          <SidebarAgentRows
            projectName={project.name}
            label={displayName}
            agents={listedAgents}
            indented={indented}
            // Only the project being looked at has a tab on screen; the rest
            // keep publishing whichever tab they were left on.
            activeTerminalId={isSelected ? focusedTerminals[project.name] ?? null : null}
            signalsEdge={!pinnedNames.has(project.name)}
            onOpenAgent={openAgent}
            onAgentAction={runAgentTabAction}
          />
        )}
      </>
    );
  };

  const renderStray = (stray: MirrorRow, indented: boolean) =>
    renderProjectRow(stray.project, indented, { label: stray.label });

  const showsOrigin = (project: ProjectInfo, inPeerSection = false) =>
    !isSelecting(project.name, inPeerSection) &&
    !project.isRemote &&
    !project.configError &&
    !duplicatingNames.includes(project.name);

  // `connector` is supplied only inside a folder, where each row takes an elbow
  // off the folder's trunk like any member.
  const renderDeck = (
    item: Extract<TreeItem, { kind: "deck" }>,
    connector?: (isLast: boolean, twoLine?: boolean) => React.ReactNode,
    endsBlock = false,
    peerRowFor?: (project: ProjectInfo) => PeerRowOptions,
  ) => {
    const { parent, children, pending, collapsed } = item;
    const indented = item.folderId !== undefined;
    const runId = deckRunDomId(parent.name);
    const lastIndex = children.length + pending.length - 1;
    const inPeerSection = peerRowFor !== undefined;

    const rows = children.map((child, i) => {
      const row = renderProjectRow(child, indented, peerRowFor?.(child));
      const body = connector ? (
        <div className="relative">
          {connector(endsBlock && i === lastIndex, rowIsTall(child, false, inPeerSection))}
          {row}
        </div>
      ) : (
        row
      );
      if (selectMode) return <div key={child.name}>{body}</div>;
      return (
        <SortableItem key={child.name} id={inPeerSection ? peerRowToken(child.name) : child.name}>
          {body}
        </SortableItem>
      );
    });
    // The skeletons take the slots the copies will: after the children, in
    // creation order, with the same elbow off a folder's trunk.
    const parentLabel = projectDisplayName(parent, undefined);
    const skeletons = pending.map((copy, i) => {
      const row = (
        <SidebarDuplicateSkeletonRow
          parentLabel={parentLabel}
          label={copy.label}
          worktree={copy.worktree}
          indented={indented}
        />
      );
      const body = connector ? (
        <div className="relative">
          {connector(endsBlock && children.length + i === lastIndex)}
          {row}
        </div>
      ) : (
        row
      );
      return <div key={`pending-${copy.id}`}>{body}</div>;
    });

    const pullTargets = [parent, ...children].filter((p) => showsOrigin(p, inPeerSection)).map((p) => ({
      root: p.root,
      name: p === parent ? parentLabel : projectDisplayName(p, parent),
      worktree: p.worktree,
      isParent: p === parent,
    }));
    // Inside a folder the trunk runs on through this row, unless the deck ends
    // the folder and its last copy has already closed it.
    const pullRow = !isSelecting(parent.name, inPeerSection) && (
      <div key="pull-deck" className="relative">
        {connector && !endsBlock && (
          <span aria-hidden className={`pointer-events-none absolute ${TREE_X} inset-y-0 z-10 w-px ${TRUNK_BG}`} />
        )}
        <SidebarDeckPullRow deck={parent.name} parentLabel={parentLabel} targets={pullTargets} indented={indented} />
      </div>
    );

    return (
      <SidebarDeckRun key={`deck-${parent.name}`} runId={runId} collapsed={collapsed}>
        {rows}
        {skeletons}
        {pullRow}
      </SidebarDeckRun>
    );
  };

  const renderRow = (item: TreeItem, connector?: React.ReactNode) => {
    if (item.kind === "deck") {
      return renderDeck(item);
    }
    if (item.kind === "group") {
      const selectedProject =
        item.group.collapsed && selected !== null ? projectByName.get(selected) : undefined;
      const selectionFolder = selectedProject
        ? memberOf.get(selectedProject.name) ??
          (selectedProject.parentName ? memberOf.get(selectedProject.parentName) : undefined)
        : undefined;
      const containsSelected = selectionFolder === item.group.id;
      const header = (
        <SidebarGroupRow
          group={item.group}
          collapsed={!!item.group.collapsed}
          count={item.count}
          segments={item.segments}
          edgeAgents={unpinnedEdgeAgents(item.folded)}
          folds={foldsOf(item.folded)}
          containsSelected={containsSelected}
          selectMode={selectMode}
          isContextTarget={groupMenu?.id === item.group.id}
          onToggle={() => onToggleGroupCollapsed(item.group.id)}
          onMore={(x, y) => setGroupMenu({ id: item.group.id, x, y })}
        />
      );
      const folderDropTarget = { [FOLDER_DROP_ATTR]: item.group.id };
      if (selectMode) {
        return (
          <div key={groupToken(item.group.id)} className="relative" {...folderDropTarget}>
            {connector}
            {header}
          </div>
        );
      }
      return (
        <SortableItem key={groupToken(item.group.id)} id={groupToken(item.group.id)}>
          <div className="relative" {...folderDropTarget}>
            {connector}
            {header}
            <FolderDropZone id={folderNestId(item.group.id)} overlay />
          </div>
        </SortableItem>
      );
    }

    if (item.kind === "peer") {
      const { section } = item;
      // A row whose project has a synced copy here carries its mark, and the
      // mark opens the copy.
      const peerRowFor = (project: ProjectInfo): PeerRowOptions => {
        const mirror = section.mirrors.get(stripMarker(project.root));
        const follow = mirror ? follows.get(mirror.name) : undefined;
        return {
          mark:
            mirror && follow ? (
              <FollowIndicator follow={follow} macName={section.alias} onOpen={() => onSelect(mirror.name)} />
            ) : undefined,
        };
      };
      return (
        <SidebarPeerSection
          key={peerToken(section.slug)}
          sortableId={selectMode ? undefined : peerToken(section.slug)}
          slug={section.slug}
          alias={section.alias}
          host={section.host}
          connected={section.connected}
          linuxHost={section.linuxHost}
          noun={section.noun}
          status={section.status}
          version={section.version}
          selfUpdate={section.selfUpdate}
          updateChannel={section.updateChannel}
          projects={section.projects}
          away={section.away}
          strays={section.strays}
          keepsAccess={peerState.host.devices.some((d) => !!d.hostId && d.hostId === section.hostId)}
          selected={selected}
          edgeAgents={unpinnedEdgeAgents([...section.projects, ...section.strays.map((stray) => stray.project)])}
        >
          {item.rows.map((row) => {
            if (row.kind === "folder") return renderPeerFolder(section.slug, row, peerRowFor);
            if (row.kind === "deck") return renderDeck(row, undefined, false, peerRowFor);
            return renderPeerProject(row.project, peerRowFor(row.project));
          })}
          <SidebarCloneRows slug={section.slug} />
          <SidebarAwayRows
            rows={item.away}
            machine={section.alias}
            selected={selected}
            strays={section.strays}
            renderStray={renderStray}
            rowId={projectRowDomId}
            folderConnector={folderConnector}
            rowConnector={rowConnector}
            onSelect={(name) => !selectMode && onSelect(name)}
            onToggleDeck={toggleDeck}
            onToggleFolder={(groupId) => toggleAwayFolder(section.slug, groupId)}
          />
          {section.strays.filter((stray) => !stray.inPlace).map((stray) => (
            <div key={stray.project.name}>{renderStray(stray, false)}</div>
          ))}
        </SidebarPeerSection>
      );
    }

    if (item.kind === "empty") {
      if (selectMode) {
        return <div key={`empty-${item.group.id}`} className={EMPTY_FOLDER_CLASS}>Empty</div>;
      }
      return (
        <FolderDropZone key={`empty-${item.group.id}`} id={folderBodyId(item.group.id)} className={EMPTY_FOLDER_CLASS}>
          Empty — drop projects here
        </FolderDropZone>
      );
    }

    const { project } = item;
    const row = renderProjectRow(project, item.folderId !== undefined);
    const body = connector ? <div className="relative">{connector}{row}</div> : row;
    if (selectMode) {
      return <div key={project.name}>{body}</div>;
    }
    return (
      <SortableItem key={project.name} id={project.name}>
        {body}
      </SortableItem>
    );
  };

  const overlayContent = (() => {
    if (!activeId) return null;
    const gid = groupIdOf(activeId);
    if (gid !== null) {
      const g = groupById(groups, gid);
      return g ? <span className="truncate font-medium">{g.name}</span> : null;
    }
    const slug = peerSlugOfToken(activeId);
    if (slug !== null) {
      const section = peerSections.find((s) => s.slug === slug);
      if (!section) return null;
      return (
        <span className="flex min-w-0 items-center gap-2">
          <span className={`${HEADER_PLATE_CLASS} ${peerPlateClass(section.status.tone)}`}>
            {section.linuxHost ? <ServerIcon /> : <LaptopIcon size={11} />}
          </span>
          <span className="truncate font-medium">{section.alias}</span>
        </span>
      );
    }
    const rowName = peerRowNameOf(activeId);
    if (rowName !== null) {
      const remote = allByName.get(rowName);
      return <span className="truncate">{remote?.label || peerRawName(rowName)}</span>;
    }
    const p = projectByName.get(activeId);
    return p ? (
      <span className="truncate">{projectDisplayName(p, p.parentName ? projectByName.get(p.parentName) : undefined)}</span>
    ) : null;
  })();

  // A folder header plus its (expanded) member rows render inside one block, tied
  // together by a tree connector: a trunk dropping from the folder's disclosure
  // arrow, with a rounded elbow curving out to each member. The last member ends
  // the trunk at its own elbow. The connector runs in the disclosure step the
  // members are indented by (TREE_X to the member's status dot at 27px), so it
  // costs no name width. Elbows meet the row at ROW_HALF rather than half the
  // block's height: a member showing its agents is taller than its row, and the
  // elbow still has to point at the row.
  // Only an expanded folder draws a trunk, and an expanded header is always the
  // one-line 36px form, so the two-line header height never enters this math.
  // A neutral hairline: the connector is structure, so it stays behind the names
  // rather than competing with them. Constant color — it doesn't react to
  // row/folder hover.
  const TRUNK_BG = "bg-[var(--text-muted)]/35";
  const ELBOW_BORDER = "border-[var(--text-muted)]/35";
  // On the folder chevron's axis: `px-2` (8px) plus half the 16px plate centres
  // the plate at 16px, and the 1px line has to start a pixel back to sit under
  // the arrow rather than half a pixel to its right.
  const TREE_X = "left-[15px]";
  // From TREE_X out to the member's status dot at 27px.
  const ELBOW_W = "w-[12px]";
  // Each row carries its own piece of the tree inside its sortable box, so a
  // live drag moves the lines with the rows instead of stranding them — no
  // folder loses its connector just because a drag is in progress.
  const folderConnector = (
    <span
      aria-hidden
      className={`pointer-events-none absolute ${TREE_X} top-[26px] bottom-0 z-10 w-px ${TRUNK_BG}`}
    />
  );
  const rowConnector = (isLast: boolean, twoLine = false) => (
    <>
      <span
        aria-hidden
        style={{ height: twoLine ? ROW_TWO_LINE_HALF : ROW_HALF }}
        className={`pointer-events-none absolute ${TREE_X} top-0 z-10 ${ELBOW_W} rounded-bl-[6px] border-b border-l ${ELBOW_BORDER}`}
      />
      {!isLast && (
        <span
          aria-hidden
          style={{ top: twoLine ? ROW_TWO_LINE_HALF : ROW_HALF }}
          className={`pointer-events-none absolute ${TREE_X} bottom-0 z-10 w-px ${TRUNK_BG}`}
        />
      )}
    </>
  );
  const renderFolderBlock = (
    groupItem: Extract<TreeItem, { kind: "group" }>,
    body: TreeItem[],
  ) => {
    let lastProjectIndex = -1;
    body.forEach((it, i) => {
      // A folded deck renders nothing, so the trunk ends at the row above it.
      if (it.kind === "project" || (it.kind === "deck" && !it.collapsed)) lastProjectIndex = i;
    });
    const hasProjects = lastProjectIndex !== -1;
    return (
      <div key={groupToken(groupItem.group.id)}>
        {renderRow(groupItem, hasProjects ? folderConnector : undefined)}
        {body.map((it, i) => {
          if (it.kind === "deck") return renderDeck(it, rowConnector, i === lastProjectIndex);
          if (it.kind !== "project") return renderRow(it);
          // A member with anything under its name, a folded deck's rollup
          // included, stands taller, so its elbow meets line 1. A deck always
          // follows its parent in `items`.
          const next = body[i + 1];
          const twoLine = rowIsTall(it.project, next?.kind === "deck" && next.collapsed);
          return renderRow(it, rowConnector(i === lastProjectIndex, twoLine));
        })}
      </div>
    );
  };

  // A host's project row. Rows drag only where the header does — select mode has
  // no drag context to register them with.
  const renderPeerProject = (project: ProjectInfo, peerRow: PeerRowOptions, connector?: React.ReactNode) => {
    const row = renderProjectRow(project, connector !== undefined, peerRow);
    const body = connector ? <div className="relative">{connector}{row}</div> : row;
    return selectMode ? (
      <div key={project.name}>{body}</div>
    ) : (
      <SortableItem key={project.name} id={peerRowToken(project.name)}>
        {body}
      </SortableItem>
    );
  };

  // A host's folder, drawn as a local one is: the header, then while it is open
  // its rows on the trunk. Its menu acts on the host's layout.
  const renderPeerFolder = (
    slug: string,
    folder: Extract<PeerRowItem, { kind: "folder" }>,
    peerRowFor: (project: ProjectInfo) => PeerRowOptions,
  ) => {
    const { group, collapsed, rows } = folder;
    let last = -1;
    rows.forEach((it, i) => {
      if (it.kind === "project" || !it.collapsed) last = i;
    });
    const containsSelected =
      collapsed &&
      selected !== null &&
      rows.some((it) =>
        it.kind === "project" ? it.project.name === selected : it.children.some((c) => c.name === selected),
      );
    return (
      <div key={`peer-folder-${group.id}`} data-peer-folder={group.id}>
        <div className="relative">
          {!collapsed && last !== -1 && folderConnector}
          <SidebarGroupRow
            group={group}
            collapsed={collapsed}
            count={folder.count}
            segments={folder.segments}
            edgeAgents={unpinnedEdgeAgents(folder.folded)}
            folds={foldsOf(folder.folded)}
            containsSelected={containsSelected}
            selectMode={selectMode}
            isContextTarget={hostFolderMenu?.slug === slug && hostFolderMenu.id === group.id}
            onToggle={() => toggleHostFolder(slug, group.id)}
            onMore={(x, y) => useHostFolderDialogs.setState({ menu: { slug, id: group.id, x, y } })}
          />
        </div>
        {!collapsed && rows.length === 0 && <div className={EMPTY_FOLDER_CLASS}>Empty</div>}
        {!collapsed &&
          rows.map((it, i) => {
            if (it.kind === "deck") {
              return renderDeck({ ...it, folderId: group.id }, rowConnector, i === last, peerRowFor);
            }
            const next = rows[i + 1];
            const twoLine = rowIsTall(it.project, next?.kind === "deck" && next.collapsed, true);
            return renderPeerProject(it.project, peerRowFor(it.project), rowConnector(i === last, twoLine));
          })}
      </div>
    );
  };

  // Walk the flat tree, folding each folder header together with the member rows
  // tagged to it (and its empty-folder placeholder) into one folder block; loose
  // top-level rows render on their own.
  const navItems: React.ReactNode[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === "group") {
      const gid = item.group.id;
      const body: TreeItem[] = [];
      let j = i + 1;
      while (j < items.length) {
        const it = items[j];
        const belongs =
          (it.kind === "project" && it.folderId === gid) ||
          (it.kind === "deck" && it.folderId === gid) ||
          (it.kind === "empty" && it.group.id === gid);
        if (!belongs) break;
        body.push(it);
        j++;
      }
      navItems.push(renderFolderBlock(item, body));
      i = j - 1;
    } else {
      navItems.push(renderRow(item));
    }
  }

  return (
    <aside
      data-collapsed={collapsed || undefined}
      className={`relative flex shrink-0 flex-col bg-[var(--bg-sidebar)] transition-[width] duration-200 ${collapsed || selected !== null || showTerminals ? "" : "border-r border-[var(--border)]"}`}
      style={{ width: collapsed ? 0 : width, overflow: collapsed ? "hidden" : undefined }}
    >
      <div
        className="app-drag flex h-11 shrink-0 items-center justify-end pr-[11px] pt-3 native-chrome:pt-[7px]"
        style={{ minWidth: width }}
      >
        {!isMac && <AppMenuButton onSettings={onSettings} onFeedback={onFeedback} />}
        <div className={`flex items-center gap-0.5 ${collapsed ? "opacity-0 pointer-events-none" : "opacity-100"}`}>
          <BoardToggleButton />
          <button
            onClick={() => onCollapsedChange(true)}
            style={{ "--app-draggable": "no-drag" } as React.CSSProperties}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title={`Collapse sidebar (${chordLabel({ key: "b", meta: true })})`}
          >
            <SidebarIcon />
          </button>
        </div>
      </div>
      {!selectMode && pinned.length > 0 && (
        <SidebarPinned
          projects={pinned}
          byName={allByName}
          agentsByProject={agentsByProject}
          keepPinned={keepPinned}
          focusedTerminals={focusedTerminals}
          selected={selected}
          menuFor={contextMenu?.name ?? null}
          width={width}
          windowOf={(name) => projectWindow(name, detached, detachedSelf)}
          onSelect={onSelect}
          onOpenMenu={(name, x, y) => setContextMenu({ name, x, y })}
          onReorder={reorderPinned}
          onOpenAgent={openAgent}
          onAgentAction={runAgentTabAction}
          readingTerminal={readingTerminal}
        />
      )}
      <div
        // The ink lines up, not the boxes: the label starts on the folder glyph,
        // and the toggle above, + and Select all end where a folder's count ends.
        className="flex items-center justify-between pb-0.5 pl-[18px] pr-4 pt-3"
        style={{ minWidth: width }}
      >
        <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Projects
        </h2>
        {selectMode ? (
          <button
            onClick={() => setSelectedForDelete(new Set(allSelected ? [] : scopeNames))}
            className="-mr-1 h-5 rounded px-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {allSelected ? "Select none" : "Select all"}
          </button>
        ) : (
          <div className="-my-1 -mr-2 flex items-center gap-0.5">
            <SidebarRowLayoutButton />
            <button
              onClick={onAddProject}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] [&_svg]:h-4 [&_svg]:w-4"
              title="Add project"
            >
              <PlusIcon />
            </button>
          </div>
        )}
      </div>

      {/* The scrollbar is the right-hand padding, not an addition to it: WKWebView
          draws a classic 8px bar that takes layout width whether or not its thumb
          is painted (globals.css fades the thumb, it never reclaims the space), so
          `px-2` here left 16px on the right against 8 on the left. `scroll` rather
          than `auto` keeps that gutter reserved even when the list fits, so the
          rows don't change width as projects come and go. */}
      <div className="relative min-h-0 flex-1">
        <nav ref={listRef} className="h-full overflow-y-scroll pl-2">
          {selectMode ? (
            navItems
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={collisionDetection}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDragCancel={onDragCancel}
            >
              <SortableContext items={sortableIds} strategy={sortingStrategy}>
                {navItems}
              </SortableContext>
              <DragOverlay className="pointer-events-none">
                {overlayContent ? (
                  <div className="rounded-md bg-[var(--bg-active)] px-3 py-2 text-sm text-[var(--text-primary)] shadow-lg ring-1 ring-[var(--accent-cyan)]/40">
                    {overlayContent}
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
          <SidebarCloneRows slug={null} />
          {!selectMode && navItems.length === 0 && !cloning && projectsLoad === "loaded" && (
            <SidebarNoProjects />
          )}
          {!selectMode && <SidebarArchivedOpen width={width - 8} />}
        </nav>
        {!selectMode && !activeId && !collapsed && (
          <SidebarAgentEdges listRef={listRef} asks={asks} problems={problems} onOpenAgent={openAgent} />
        )}
      </div>
      <SidebarFolderDropOverlay hover={folderDrop} />
      {selectMode && (
        <SidebarSelectionBar
          count={selectedForDelete.size}
          width={width}
          onSideBySide={openSelectionSideBySide}
          folders={
            selectionGroups && {
              groups: selectionGroups,
              anyInGroup: selectionInGroup,
              onMoveToGroup: moveSelectionToGroup,
              onCreateGroupWith: createGroupWithSelection,
            }
          }
          claude={claudeMenu}
          onArchive={archiveSelection}
          removeVerb={selectionRemoveVerb}
          onRemove={removeSelection}
          onDone={exitSelectMode}
          onMenuOpenChange={setSelectionBarMenu}
        />
      )}
      {contextMenu &&
        (selectMode ? (
          <SelectionContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            projectNames={[...selectedForDelete]}
            groups={selectionGroups}
            anyInGroup={selectionInGroup}
            claude={claudeMenu}
            onOpenSideBySide={openSelectionSideBySide}
            onArchive={archiveSelection}
            removeVerb={selectionRemoveVerb}
            onDelete={removeSelection}
            deleteShortcut={deleteShortcut}
            onMoveToGroup={moveSelectionToGroup}
            onCreateGroupWith={createGroupWithSelection}
            onCancel={exitSelectMode}
            onClose={() => setContextMenu(null)}
          />
        ) : (
          <ProjectContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            removeDisabled={duplicatingNames.includes(contextMenu.name)}
            isDuplicate={Boolean(contextProject?.parentName)}
            parentName={contextProject?.parentName ?? null}
            parentLabel={displayNameForProjectName(contextProject?.parentName ?? "", projects)}
            isWorktree={Boolean(contextProject?.worktree)}
            isDetached={detached.has(contextMenu.name)}
            canSelect={projects.length > 1}
            peerViaSsh={contextSlug !== null && peerState.peers.some((p) => p.slug === contextSlug && !!p.sshHost)}
            sshRemote={contextProject?.isRemote ?? false}
            projectName={contextMenu.name}
            projectLabel={displayNameForProjectName(contextMenu.name, projects)}
            agents={agentsByProject.get(contextMenu.name) ?? []}
            running={contextProject?.running ?? false}
            services={contextProject?.services ?? []}
            projectPath={contextProject?.root ?? null}
            groups={contextSlug ? (contextHostFolders?.groups ?? null) : shownGroups}
            currentGroupId={
              contextSlug
                ? ((contextHostFolders && groupOf(contextHostFolders, contextMenu.name)?.id) ?? null)
                : (memberOf.get(contextMenu.name) ?? null)
            }
            pinned={pinned.some((p) => p.name === contextMenu.name)}
            onTogglePin={(pin) => togglePinned(contextMenu.name, pin)}
            onArchive={
              duplicatingNames.includes(contextMenu.name)
                ? undefined
                : () =>
                    askArchiveProjects([
                      {
                        name: contextMenu.name,
                        label: displayNameForProjectName(contextMenu.name, projects),
                      },
                    ])
            }
            onRename={() => setRenamingName(contextMenu.name)}
            onEditAbout={() => openAboutEditor(contextMenu.name)}
            renameShortcut={renameShortcut}
            duplicateShortcut={duplicateShortcut}
            pinShortcut={pinShortcut}
            deleteShortcut={deleteShortcut}
            workStatus={contextProject?.workStatus}
            customWorkStatuses={customWorkStatuses}
            workStatusOrder={workStatusOrder}
            onPickWorkStatus={(choice) => workStatusDialogs.pick(contextMenu.name, choice)}
            onAddWorkStatus={() => workStatusDialogs.openAdd(contextMenu.name)}
            onEditWorkStatus={workStatusDialogs.openEdit}
            onRemoveWorkStatus={workStatusDialogs.confirmRemove}
            onReorderWorkStatuses={workStatusDialogs.reorder}
            claude={claudeMenu}
            codexAccount={contextProject?.codexAccount}
            parentCodexAccount={projects.find((p) => p.name === contextProject?.parentName)?.codexAccount}
            onPickCodexAccount={(account) => void pickCodexAccount(contextMenu.name, account)}
            onEditConfig={() => onOpenProjectView(contextMenu.name, "config")}
            onOpenNotes={() => onOpenProjectView(contextMenu.name, "notes")}
            onOpenAI={() => onOpenProjectView(contextMenu.name, "ai")}
            onOpenMemory={() => onOpenProjectView(contextMenu.name, "memory")}
            onOpenSites={
              contextProject?.isRemote || (isPeerName(contextMenu.name) && !contextOnServer)
                ? undefined
                : () => onOpenProjectView(contextMenu.name, "sites")
            }
            onOpenGallery={() => onOpenProjectView(contextMenu.name, "gallery")}
            onBulkDuplicate={() => setBulkDuplicate({ name: contextMenu.name, mode: "copy" })}
            onWorktree={() => setBulkDuplicate({ name: contextMenu.name, mode: "worktree" })}
            onSyncHere={syncSource ? () => void openFirstSync(syncSource) : undefined}
            onSyncIgnored={
              ignoredPairs.length ? () => useIgnoredSyncStore.getState().open({ pairs: ignoredPairs }) : undefined
            }
            following={contextFollow}
            onCopyPath={async () => {
              // Copy the host-native path; the /@peer-… marker is a routing key,
              // meaningless outside lpm (a no-op strip for local projects).
              if (!contextProject?.root) return;
              try {
                await SetClipboardText(stripMarker(contextProject.root));
                toast.success("Path copied");
              } catch {
                toast.error("Copy failed");
              }
            }}
            onDetach={() => onDetachProject(contextMenu.name)}
            onAttach={() => onAttachProject(contextMenu.name)}
            sideBySideItems={sideBySideItems}
            onSelect={() => enterSelectMode(contextMenu.name)}
            onGitCommit={() => openGitModal("commit")}
            onGitCreatePR={() => openGitModal("pr")}
            onGitSwitchBranch={() => openGitModal("switch")}
            onGitHistory={() => openGitModal("history")}
            onGitDiscardAll={() => openGitModal("discard")}
            onMoveToGroup={(groupId) =>
              contextSlug
                ? fileHostProject(contextSlug, contextMenu.name, groupId)
                : onMoveProjectToGroup(contextMenu.name, groupId)
            }
            onCreateGroupWith={() =>
              contextSlug
                ? useHostFolderDialogs.setState({
                    creating: { slug: contextSlug, members: [contextMenu.name] },
                  })
                : setCreateFolder({ initialMembers: [contextMenu.name] })
            }
            onRemove={() => setConfirmRemove(contextMenu.name)}
            onRemoveFromDisk={
              contextProject &&
              !contextProject.parentName &&
              !contextProject.isRemote &&
              !projects.some(
                (project) =>
                  project.parentName === contextProject.name && project.worktree,
              ) &&
              contextProject.root
                ? () => setConfirmTrash(contextMenu.name)
                : undefined
            }
            onClose={() => setContextMenu(null)}
          />
        ))}
      {groupMenu && (
        <GroupContextMenu
          x={groupMenu.x}
          y={groupMenu.y}
          projectCount={menuGroupRemovalCount}
          onRename={() => setRenamingGroupId(groupMenu.id)}
          onNewFolder={() => setCreateFolder({})}
          onDeleteFolder={() => setDeletingGroupId(groupMenu.id)}
          onDeleteWithProjects={() => setPurgingGroupId(groupMenu.id)}
          onClose={() => setGroupMenu(null)}
        />
      )}
      <PeerFolderMenus />
      <ConfirmDialog
        open={confirmRemove !== null}
        title={removeDialog.title}
        variant="destructive"
        confirmLabel={removeDialog.confirmLabel}
        confirmText={removeDialog.confirmText || undefined}
        widthClassName={removeMode === "cascade" ? COPIES_DIALOG_WIDTH : undefined}
        body={removeDialog.body}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={() => {
          if (confirmRemove) removeDialog.onConfirm(confirmRemove);
          setConfirmRemove(null);
        }}
      />
      <ConfirmDialog
        open={confirmTrash !== null}
        title="Remove from disk"
        variant="destructive"
        confirmLabel="Remove"
        confirmText={pendingTrashLabel || undefined}
        widthClassName={trashDuplicates.length > 0 ? COPIES_DIALOG_WIDTH : undefined}
        body={pendingTrash && <TrashProjectBody project={pendingTrash} copies={trashDuplicates} />}
        onCancel={() => setConfirmTrash(null)}
        onConfirm={() => {
          if (confirmTrash) onRemoveProjectFromDisk(confirmTrash);
          setConfirmTrash(null);
        }}
      />
      <RemoveSyncedCopyDialog
        open={removingCopy !== null}
        project={removingCopy?.project ?? ""}
        macName={removingCopy?.macName ?? ""}
        onClose={() => setRemovingCopy(null)}
      />
      <DeleteFolderDialog
        open={deletingGroup !== undefined}
        folderName={deletingGroup?.name ?? ""}
        projectCount={deletingGroupCount}
        onDeleteProjects={() => {
          setPurgingGroupId(deletingGroupId);
          setDeletingGroupId(null);
        }}
        onCancel={() => setDeletingGroupId(null)}
        onConfirm={() => {
          if (deletingGroupId) onDeleteGroup(deletingGroupId, true);
          setDeletingGroupId(null);
        }}
      />
      <BatchDeleteDialog
        open={purgingGroup !== undefined}
        projects={purgeProjects}
        projectByName={allByName}
        onCancel={() => setPurgingGroupId(null)}
        onConfirm={() => {
          if (purgingGroupId) onDeleteGroup(purgingGroupId);
          setPurgingGroupId(null);
        }}
      />
      <BatchDeleteDialog
        open={confirmBatch}
        projects={removalProjects}
        projectByName={allByName}
        onCancel={() => setConfirmBatch(false)}
        onConfirm={() => {
          const names = removalProjects.map((p) => p.name);
          setConfirmBatch(false);
          exitSelectMode();
          if (names.length > 0) onRemoveProjectsBatch(names);
        }}
      />
      <BulkDuplicateDialog
        open={bulkDuplicate !== null}
        project={bulkDuplicate ? allByName.get(bulkDuplicate.name) ?? null : null}
        mode={bulkDuplicate?.mode ?? "copy"}
        remote={isPeerName(bulkDuplicate?.name ?? "")}
        folderNames={groups.map((g) => g.name)}
        draft={bulkDuplicate?.draft}
        onCancel={() => setBulkDuplicate(null)}
        onConfirm={(count, opts, draft) => {
          if (bulkDuplicate) {
            const { name, mode } = bulkDuplicate;
            const editAgain = () => useDuplicateRequest.getState().ask(name, mode, draft);
            onBulkDuplicate(name, count, { ...opts, editAgain });
          }
          setBulkDuplicate(null);
        }}
      />
      <CopySpaceDialog />
      <FirstSyncHost peers={peerState.peers} speaks={!detachedSelf} />
      {workStatusDialogs.dialogs}
      <SidebarWorkStatusKeys
        projects={projects}
        selected={selected}
        menuTarget={contextMenu?.name ?? null}
        disabled={selectMode}
        dialogs={workStatusDialogs}
        onCloseContextMenu={() => setContextMenu(null)}
      />
      <ProjectRenameModal
        open={renamingName !== null}
        projectName={renamingName ?? ""}
        displayName={
          renamingProject ? projectDisplayName(renamingProject, renamingParent) : ""
        }
        currentRoot={stripMarker(renamingProject?.root ?? "")}
        canRenameFolder={
          Boolean(renamingProject) &&
          !renamingProject?.isRemote &&
          !renamingProject?.worktree &&
          !renamingHasWorktrees
        }
        running={Boolean(renamingProject?.running)}
        host={renamingHost}
        takenNames={renamingTaken}
        onClose={() => setRenamingName(null)}
        onRenameLabel={(value) => {
          if (renamingName) onRenameProject(renamingName, value);
        }}
        onMoveFolder={(newRoot) => onMoveProjectRoot(renamingName!, newRoot)}
      />
      <AboutEditModal />
      <RenameModal
        open={renamingGroupId !== null}
        title="Rename folder"
        initialValue={renamingGroup?.name ?? ""}
        onClose={() => setRenamingGroupId(null)}
        onSubmit={(value) => {
          if (renamingGroupId) onRenameGroup(renamingGroupId, value);
        }}
      />
      <RenameModal
        open={createFolder !== null}
        title="New folder"
        initialValue=""
        onClose={() => setCreateFolder(null)}
        onSubmit={(value) => {
          onCreateGroup(
            value,
            createFolder?.initialMembers ? { initialMembers: createFolder.initialMembers } : undefined,
          );
        }}
      />
      <ProjectGitModals
        target={gitModal}
        onClose={() => {
          if (gitModal) void recheckOrigin(gitModal.path);
          setGitModal(null);
        }}
      />

      <SidebarSharedTabs />

      <SidebarMergedOffer
        projects={projects}
        projectByName={allByName}
        onRemove={onRemoveProjectsBatch}
      />

      {(updateInfo || update.active || update.error || update.scheduled) && (
        <SidebarUpdateRow
          currentVersion={updateInfo?.currentVersion ?? ""}
          latestVersion={updateInfo?.latestVersion ?? ""}
          update={update}
          onUpdate={handleUpdate}
        />
      )}

      <SidebarAgentToolsPill />

      <ClaudePoolBanner collapsed={collapsed} />

      <SidebarUsage onOpen={onUsage} collapsed={collapsed} />

      <SidebarFooterNav
        showTerminals={showTerminals}
        onTerminals={onTerminals}
        onOpenTerminalTab={onTerminalTab}
        showScheduled={showScheduled}
        onScheduled={onScheduled}
        showUsage={showUsage}
        onUsage={onUsage}
        showStats={showStats}
        onStats={onStats}
        showMobile={showMobile}
        onMobile={onMobile}
        showSettings={showSettings}
        onSettings={onSettings}
        onFeedback={onFeedback}
        onUpdate={handleUpdate}
        peers={peerState.peers}
      />
      <div
        onMouseDown={handleResizeStart}
        className="absolute inset-y-0 -right-2 w-4 cursor-col-resize before:absolute before:inset-y-0 before:left-1/2 before:-translate-x-1/2 before:w-1 hover:before:bg-[var(--accent-cyan)]/20 active:before:bg-[var(--accent-cyan)]/30"
      />
      {update.dialogs}
    </aside>
  );
}
