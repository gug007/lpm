package cx.lpm.mobile.feature.projects.list

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.link.clockStamp
import cx.lpm.mobile.core.data.projects.PendingAgentArchive
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.HeaderBanner
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AppTip
import cx.lpm.mobile.core.model.ProjectFolder
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.ui.UndoBar
import cx.lpm.mobile.feature.projects.ProjectsSlots
import cx.lpm.mobile.feature.projects.R as ProjectsR
import cx.lpm.mobile.feature.projects.ui.TipCard
import java.time.Instant

/** What a folder header does: open or shut it, and its long-press menu's rows. */
@Immutable
class FolderActions(
    val toggle: (ProjectFolder, expandedNow: Boolean) -> Unit = { _, _ -> },
    val rename: (ProjectFolder) -> Unit = {},
    val delete: (ProjectFolder) -> Unit = {}
)

/**
 * The projects list (iOS `ProjectsView`): the Mac's name and status over the list,
 * with the Talk button at the bar's leading end, the purple Demo Mode banner, folders
 * and projects as the desktop sidebar arranges them with the Mac's machines at their
 * slots, pull to refresh, the usage rows at the foot, and the duplicate progress HUD
 * over the lpm update bar.
 */
@Composable
fun ProjectsScreen(
    state: ProjectsUiState,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    onExitDemo: () -> Unit,
    modifier: Modifier = Modifier,
    menuActions: ProjectsMenuActions = ProjectsMenuActions(),
    macActions: MacSwitcherActions = MacSwitcherActions(),
    rowActions: ProjectRowActions = ProjectRowActions(),
    folderActions: FolderActions = FolderActions(),
    machineActions: MachineActions = MachineActions(),
    onFoldAskDock: (Boolean) -> Unit = {},
    onUndoArchive: () -> Unit = {},
    onCloseTip: (AppTip) -> Unit = {},
    mergedCopies: (@Composable () -> Unit)? = null,
    talkButton: (@Composable () -> Unit)? = null,
    slots: ProjectsSlots = ProjectsSlots(),
    unreadReplies: Int = 0
) {
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        ProjectsHeader(state, unreadReplies, menuActions, macActions, onExitDemo, talkButton)
        if (!state.listIsEmpty) slots.connectionStatusBar(SessionKey.Live)
        Box(
            Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            ProjectsList(
                state = state,
                refreshing = refreshing,
                onRefresh = onRefresh,
                actions = ListActions(
                    rowActions,
                    folderActions,
                    machineActions,
                    onCloseTip,
                    askDockActions(rowActions, machineActions, onFoldAskDock)
                ),
                slots = slots,
                mergedCopies = mergedCopies
            )
            if (state.listIsEmpty) {
                val issue = state.issue
                when {
                    issue != null -> Box(
                        Modifier
                            .align(Alignment.Center)
                            .padding(horizontal = 20.dp)
                    ) { slots.issueCard(issue) }

                    state.loaded -> EmptyState(
                        title = stringResource(ProjectsR.string.projects_none),
                        icon = painterResource(R.drawable.ic_folder),
                        description = stringResource(ProjectsR.string.projects_none_hint),
                        modifier = Modifier.align(Alignment.Center),
                        action = stringResource(ProjectsR.string.projects_none_add),
                        onAction = menuActions.addProject
                    )

                    else -> ProjectListSkeleton(Modifier.fillMaxSize())
                }
            }
        }
        UndoBar(message = state.pendingArchive?.let { archivedMessage(it) }, onUndo = onUndoArchive)
        AnimatedVisibility(
            visible = state.duplicateProgress != null,
            enter = slideInVertically { it } + fadeIn(),
            exit = slideOutVertically { it } + fadeOut()
        ) {
            state.duplicateProgress?.let { DuplicateProgressBar(it) }
        }
        Box(Modifier.windowInsetsPadding(WindowInsets.navigationBars)) { slots.bottomBar() }
    }
}

/** "Archived “<tab>”", or how many once several are waiting behind Undo. */
@Composable
private fun archivedMessage(pending: PendingAgentArchive): String {
    val agents = pending.agents
    return if (agents.size == 1) {
        stringResource(ProjectsR.string.agent_archived, agents.single().title)
    } else {
        pluralStringResource(ProjectsR.plurals.agents_archived, agents.size, agents.size)
    }
}

@Composable
private fun ProjectsHeader(
    state: ProjectsUiState,
    repliesUnread: Int,
    menuActions: ProjectsMenuActions,
    macActions: MacSwitcherActions,
    onExitDemo: () -> Unit,
    talkButton: (@Composable () -> Unit)?,
    modifier: Modifier = Modifier
) {
    Column(modifier.background(LpmTheme.colors.systemGroupedBackground)) {
        LpmTopBar(
            leading = talkButton?.let { button -> { button() } },
            trailing = {
                ProjectsMoreButton(repliesUnread = repliesUnread, actions = menuActions)
            }
        ) {
            MacTitle(
                state = state.title,
                macs = state.macs,
                demoMode = state.demoMode,
                actions = macActions
            )
        }
        if (state.demoMode) {
            HeaderBanner(
                text = stringResource(ProjectsR.string.demo_banner),
                icon = painterResource(R.drawable.ic_play_circle_fill),
                actionLabel = stringResource(ProjectsR.string.demo_exit),
                onAction = onExitDemo
            )
        }
    }
}

/** Everything the list's rows do. */
@Immutable
private class ListActions(
    val rows: ProjectRowActions,
    val folders: FolderActions,
    val machines: MachineActions,
    val closeTip: (AppTip) -> Unit,
    val docks: AskDockActions
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ProjectsList(
    state: ProjectsUiState,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    actions: ListActions,
    slots: ProjectsSlots,
    mergedCopies: (@Composable () -> Unit)?,
    modifier: Modifier = Modifier
) {
    val scroll = rememberScrollState()
    val edgeRows = remember { AgentEdgeRows() }
    PullToRefreshBox(
        isRefreshing = refreshing,
        onRefresh = onRefresh,
        modifier = modifier.fillMaxSize()
    ) {
        val room = LocalTabBarRoom.current
        BoxWithConstraints(Modifier.fillMaxSize()) {
            // The usage rows rest on the bottom edge of a short list and follow a long one.
            Column(
                Modifier
                    .underTabBar()
                    .verticalScroll(scroll)
                    .onPlaced { edgeRows.content = it }
                    .heightIn(min = maxHeight + room)
                    .padding(top = ListTopPadding, bottom = room)
            ) {
                slots.leadingRows()
                state.tip?.let { tip ->
                    ListSection { TipCard(tip, onClose = { actions.closeTip(tip) }) }
                }
                if (state.pinned.isNotEmpty()) {
                    ListSection(
                        header = stringResource(ProjectsR.string.projects_pinned),
                        headerStyle = ListHeaderStyle.Title
                    ) {
                        state.pinned.forEach { row ->
                            key(row.key) { ProjectEntryItem(row, state, actions, edgeRows) }
                        }
                    }
                }
                val ownRows = state.rows.filterNot { it.onMachine }
                if (ownRows.isNotEmpty()) {
                    ListSection(
                        header = mainHeader(state.listAge, pinned = state.pinned.isNotEmpty()),
                        headerStyle = ListHeaderStyle.Title,
                        headerContent = liveMacHeader(state),
                        footer = state.listAge?.let {
                            val repair = state.repairFooter
                            if (repair != null) {
                                stringResource(
                                    ProjectsR.string.projects_unpaired_footer,
                                    repair.device,
                                    repair.mac
                                )
                            } else {
                                stringResource(
                                    ProjectsR.string.projects_stale_footer,
                                    state.macNoun
                                )
                            }
                        }
                    ) {
                        ProjectsCardRows(ownRows, state, actions, edgeRows)
                    }
                }
                MachineCards(state, actions, edgeRows)
                mergedCopies?.let { offer -> ListSection { offer() } }
                if (!state.listIsEmpty) {
                    Spacer(Modifier.weight(1f))
                    slots.usage()
                }
            }
            val covered = with(LocalDensity.current) { room.roundToPx() }
            AgentEdgeLines(edgeRows, scroll, covered = covered, asks = state.asks)
            ProjectAskDocks(
                asks = state.asks,
                folded = state.askDockFolded,
                rows = edgeRows,
                scroll = scroll,
                actions = actions.docks,
                covered = covered
            )
        }
    }
}

/**
 * The live Mac's name over its own projects, once the list shows other computers
 * too, with when a saved list was last live or how the phone reaches the Mac.
 */
@Composable
private fun liveMacHeader(state: ProjectsUiState): (@Composable () -> Unit)? {
    if (state.title.shownCount <= 1) return null
    val detail = state.listAge?.let {
        stringResource(ProjectsR.string.projects_updated, it.clockStamp(Instant.now()))
    } ?: state.title.status.detail
    val linuxHost = state.macs.firstOrNull { it.active }?.linuxHost == true
    return { ComputerHeaderLabel(linuxHost = linuxHost, name = state.title.name, detail = detail) }
}

/** Each machine's card under the live Mac's projects, its header over it. */
@Composable
private fun MachineCards(state: ProjectsUiState, actions: ListActions, edgeRows: AgentEdgeRows) {
    state.rows.filterIsInstance<ProjectsListRow.MachineEntry>().forEach { header ->
        key(header.key) {
            ListSection(
                headerContent = {
                    AgentEdgeRow(edgeRows, header.key, header.foldedAgents) {
                        MachineListItem(header, actions.machines)
                    }
                }
            ) {
                state.rows
                    .filterIsInstance<ProjectsListRow.MachineProjectEntry>()
                    .filter { it.slug == header.slug }
                    .forEach { row ->
                        key(row.key) {
                            if (row.away) {
                                AwayProjectRow(row.project)
                            } else {
                                MachineProjectListItem(row, actions.machines, edgeRows)
                            }
                        }
                    }
            }
        }
    }
}

/** "Updated 9:41" on a saved list; "Projects" over it once the Pinned section is up. */
@Composable
private fun mainHeader(listAge: Instant?, pinned: Boolean): String? = when {
    listAge != null -> {
        val stamp = listAge.clockStamp(Instant.now())
        if (pinned) {
            stringResource(ProjectsR.string.projects_section_updated, stamp)
        } else {
            stringResource(ProjectsR.string.projects_updated, stamp)
        }
    }

    pinned -> stringResource(ProjectsR.string.projects_section)

    else -> null
}

@Composable
private fun ProjectEntryItem(
    row: ProjectsListRow.ProjectEntry,
    state: ProjectsUiState,
    actions: ListActions,
    edgeRows: AgentEdgeRows
) = ProjectListItem(
    entry = row,
    folders = state.folders,
    statusChoices = state.workStatusMenu,
    actions = actions.rows,
    edgeRows = edgeRows
)

@Composable
private fun ProjectsCardRows(
    rows: List<ProjectsListRow>,
    state: ProjectsUiState,
    actions: ListActions,
    edgeRows: AgentEdgeRows
) {
    rows.forEach { row ->
        key(row.key) {
            when (row) {
                is ProjectsListRow.ProjectEntry -> ProjectEntryItem(row, state, actions, edgeRows)

                is ProjectsListRow.FolderEntry -> AgentEdgeRow(
                    edgeRows,
                    row.key,
                    row.foldedAgents
                ) {
                    FolderListItem(
                        entry = row,
                        onToggle = { actions.folders.toggle(row.folder, row.expanded) },
                        onRename = { actions.folders.rename(row.folder) },
                        onDelete = { actions.folders.delete(row.folder) }
                    )
                }

                is ProjectsListRow.MachineEntry, is ProjectsListRow.MachineProjectEntry -> Unit
            }
        }
    }
}

/** From the bar (or the demo banner) to the first card, as iOS lays out the list. */
private val ListTopPadding = 35.4.dp
