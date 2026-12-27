package cx.lpm.mobile.feature.projects.detail

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.tabshare.TabShareState
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AppTip
import cx.lpm.mobile.core.model.HandoffAgent
import cx.lpm.mobile.core.model.Service
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.ui.RepoConfigErrorSection
import cx.lpm.mobile.core.ui.UndoBar
import cx.lpm.mobile.feature.projects.R as ProjectsR
import cx.lpm.mobile.feature.projects.list.QueuedActionLine
import cx.lpm.mobile.feature.projects.sync.UnfinishedSyncSection
import cx.lpm.mobile.feature.projects.ui.TipCard

/** What the project screen's rows do. */
@Immutable
class ProjectDetailActions(
    val back: () -> Unit = {},
    val openTerminal: (TerminalInfo) -> Unit = {},
    val newTerminal: () -> Unit = {},
    val pin: (TerminalInfo) -> Unit = {},
    val rename: (TerminalInfo) -> Unit = {},
    val close: (TerminalInfo) -> Unit = {},
    val useTitle: (TerminalInfo) -> Unit = {},
    val moveTo: (TerminalInfo, String) -> Unit = { _, _ -> },
    val fork: (TerminalInfo) -> Unit = {},
    val forkCopy: (TerminalInfo) -> Unit = {},
    val continueIn: (TerminalInfo, HandoffAgent) -> Unit = { _, _ -> },
    val closeOthers: (TerminalInfo) -> Unit = {},
    val keepOpen: (TerminalInfo) -> Unit = {},
    val share: (TerminalInfo) -> Unit = {},
    val showOnMac: (TerminalInfo) -> Unit = {},
    val undoClose: () -> Unit = {},
    val toggleService: (Service) -> Unit = {},
    val restartService: (Service) -> Unit = {},
    val stopService: (Service) -> Unit = {},
    val stopRestarting: (Service) -> Unit = {},
    val openLogs: (Service) -> Unit = {},
    val cancelQueued: (String) -> Unit = {},
    val retryQueued: (String) -> Unit = {},
    val stopAll: () -> Unit = {},
    val editConfig: () -> Unit = {},
    val editRepoConfig: () -> Unit = {},
    val retryConfig: () -> Unit = {},
    val closeTip: (AppTip) -> Unit = {},
    val openBranch: () -> Unit = {},
    val openChanges: () -> Unit = {},
    val createPullRequest: () -> Unit = {},
    val openChecks: () -> Unit = {},
    val openReview: () -> Unit = {},
    /** The branch's pull request changed: ask what its reviewers wrote. */
    val loadReview: () -> Unit = {},
    val openIssues: () -> Unit = {},
    /** The Git section showed, or the Mac came back: ask for the open issues. */
    val loadIssues: () -> Unit = {},
    val openWaiting: () -> Unit = {},
    /** The Git section showed with `gh`, or the Mac came back: ask what waits on your review. */
    val loadWaiting: () -> Unit = {}
)

/**
 * A project's screen (iOS `ProjectDetail`): its open tabs with "New tab", its Git, its
 * services with their switches and "Stop all", and the sections other features add
 * under them; the "…" menu and ⚡ sit in the bar ([menu]). The title opens the changes
 * while there are some.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProjectDetailScreen(
    state: ProjectDetailUiState,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
    actions: ProjectDetailActions = ProjectDetailActions(),
    menu: @Composable RowScope.() -> Unit = {},
    connectionStatusBar: @Composable () -> Unit = {},
    todos: @Composable () -> Unit = {},
    todosUndo: @Composable () -> Unit = {},
    aboveServices: @Composable () -> Unit = {},
    belowServices: @Composable () -> Unit = {},
    usage: @Composable () -> Unit = {},
    tabClaudeAccountMenu: @Composable ColumnScope.(
        TerminalInfo,
        working: Boolean
    ) -> Unit = { _, _ -> },
    tabShares: TabShareState = TabShareState()
) {
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        LpmTopBar(
            leading = {
                GlassIconButton(
                    icon = painterResource(R.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(ProjectsR.string.back),
                    onClick = actions.back
                )
            },
            trailing = menu,
            keepTitleCentered = true
        ) {
            val hint = stringResource(ProjectsR.string.detail_open_changes_hint)
            ProjectTitle(
                state,
                modifier = if (state.hasChanges) {
                    Modifier.clickableNoIndication(actions.openChanges, onClickLabel = hint)
                } else {
                    Modifier
                }
            )
        }
        connectionStatusBar()
        Box(
            Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            PullToRefreshBox(
                isRefreshing = refreshing,
                onRefresh = onRefresh,
                modifier = Modifier.fillMaxSize()
            ) {
                val room = LocalTabBarRoom.current
                BoxWithConstraints(Modifier.fillMaxSize()) {
                    Column(
                        Modifier
                            .underTabBar()
                            .verticalScroll(rememberScrollState())
                            .heightIn(min = maxHeight + room)
                            .padding(top = ListDefaults.ContentTopPadding, bottom = room)
                    ) {
                        state.project?.unfinishedSync?.let { UnfinishedSyncSection(it) }
                        state.project?.repoConfigError?.let { problem ->
                            RepoConfigErrorSection(
                                problem,
                                onOpen = actions.editRepoConfig,
                                spacing = ListSectionSpacing.Compact
                            )
                        }
                        state.tip?.let { tip ->
                            ListSection(spacing = ListSectionSpacing.Compact) {
                                TipCard(tip, onClose = { actions.closeTip(tip) })
                            }
                        }
                        QueuedSection(state, actions)
                        TabsSection(state, actions, tabClaudeAccountMenu, tabShares)
                        ProjectGitSection(state, actions)
                        aboveServices()
                        ServicesSection(state, actions)
                        if (state.showsTodos) todos()
                        belowServices()
                        if (state.showsUsage) {
                            Spacer(Modifier.weight(1f))
                            usage()
                        }
                    }
                }
            }
            val configError = state.project?.configError
            if (configError != null) {
                ProjectConfigErrorView(
                    message = configError,
                    onEdit = actions.editConfig,
                    onRetry = actions.retryConfig
                )
            } else if (state.isEmpty) {
                EmptyTerminalsView(
                    onNew = actions.newTerminal,
                    modifier = Modifier.background(LpmTheme.colors.systemGroupedBackground)
                )
            }
            Column(
                Modifier
                    .align(Alignment.BottomCenter)
                    .windowInsetsPadding(WindowInsets.navigationBars)
            ) {
                if (state.showsTodos) todosUndo()
                UndoBar(
                    message = state.pendingClose?.let {
                        stringResource(ProjectsR.string.tab_closed, it.tab.title)
                    },
                    onUndo = actions.undoClose
                )
            }
        }
    }
}

/** Starts, stops and runs waiting for the Mac, one row each. */
@Composable
private fun QueuedSection(state: ProjectDetailUiState, actions: ProjectDetailActions) {
    if (state.queued.isEmpty()) return
    ListSection(spacing = ListSectionSpacing.Compact) {
        state.queued.forEach { action ->
            key(action.id) {
                ListRow {
                    QueuedActionLine(
                        action = action,
                        onCancel = { actions.cancelQueued(action.id) },
                        onRetry = { actions.retryQueued(action.id) }
                    )
                }
            }
        }
    }
}

@Composable
private fun TabsSection(
    state: ProjectDetailUiState,
    actions: ProjectDetailActions,
    claudeAccountMenu: @Composable ColumnScope.(TerminalInfo, working: Boolean) -> Unit,
    shares: TabShareState
) {
    val tabs = state.tabs
    if (tabs != null && state.isEmpty) return
    val saved = state.saved
    if (tabs == null && saved != null) {
        SavedTabsSection(saved, onOpen = actions.openTerminal)
        return
    }
    ListSection(
        header = stringResource(ProjectsR.string.detail_tabs),
        spacing = ListSectionSpacing.Compact
    ) {
        if (tabs == null) {
            repeat(SKELETON_ROWS) { TerminalRowSkeleton() }
            return@ListSection
        }
        // Keyed by the tab, not its terminal, so a tab that moves to a new one keeps
        // its row.
        tabs.forEach { tab ->
            key(tab.terminal.tabKey) {
                TabRow(
                    tab = tab,
                    onOpen = { actions.openTerminal(tab.terminal) },
                    onPin = { actions.pin(tab.terminal) },
                    onRename = { actions.rename(tab.terminal) },
                    onClose = { actions.close(tab.terminal) },
                    extras = tabMenuExtras(state, tabs, tab, actions, claudeAccountMenu, shares),
                    share = shares.share(tab.terminal.id)
                )
            }
        }
        if (state.creating) TerminalRowSkeleton()
        ButtonRow(
            text = stringResource(ProjectsR.string.detail_new_tab),
            onClick = actions.newTerminal,
            icon = painterResource(R.drawable.ic_add),
            enabled = !state.creating
        )
    }
}

@Composable
private fun ServicesSection(state: ProjectDetailUiState, actions: ProjectDetailActions) {
    if (state.services.isEmpty()) return
    ListSection(
        header = pluralStringResource(
            ProjectsR.plurals.detail_services,
            state.runningServices,
            state.runningServices,
            state.services.size
        ),
        headerAction = if (state.canStopAll) {
            {
                LinkButton(
                    text = stringResource(ProjectsR.string.detail_stop_all),
                    onClick = actions.stopAll,
                    enabled = !state.stopping
                )
            }
        } else {
            null
        },
        footer = stringResource(ProjectsR.string.detail_services_footer),
        spacing = ListSectionSpacing.Compact
    ) {
        state.services.forEach { entry ->
            key(entry.service.name) {
                ServiceRow(
                    entry = entry,
                    canStop = state.canStopServices,
                    actions = ServiceRowActions(
                        toggle = { actions.toggleService(entry.service) },
                        restart = { actions.restartService(entry.service) },
                        stop = { actions.stopService(entry.service) },
                        stopTrying = { actions.stopRestarting(entry.service) },
                        open = { actions.openLogs(entry.service) }
                    )
                )
            }
        }
    }
}

/** What the long press offers beyond Pin / Rename / Close, as the desktop's menu would. */
private fun tabMenuExtras(
    state: ProjectDetailUiState,
    tabs: List<TabEntry>,
    tab: TabEntry,
    actions: ProjectDetailActions,
    claudeAccountMenu: @Composable ColumnScope.(TerminalInfo, working: Boolean) -> Unit,
    shares: TabShareState
): TabMenuExtras {
    val term = tab.terminal
    val claudeAccount: @Composable ColumnScope.() -> Unit = {
        claudeAccountMenu(term, tab.agent?.state == AgentState.Working)
    }
    val moveTo: (@Composable ColumnScope.() -> Unit)? = state.moveDestinations.takeIf {
        it.isNotEmpty()
    }?.let {
        { TabMoveToMenu(it) { p -> actions.moveTo(term, p.name) } }
    }
    val keepOpen = { actions.keepOpen(term) }
        .takeIf { term.closesWhenDone && state.canCloseWhenDone }
    val share = { actions.share(term) }.takeIf { shares.available }
    val continueIn: (@Composable ColumnScope.() -> Unit)? =
        if (state.canContinueInAgent && term.canContinueIn) {
            {
                TabContinueInMenu(HandoffAgent.othersThan(term.cli)) { agent ->
                    actions.continueIn(term, agent)
                }
            }
        } else {
            null
        }
    val showOn = state.revealTabPlace?.let { place -> place to { actions.showOnMac(term) } }
    if (!state.canUseTabMenu) {
        return TabMenuExtras(
            showOn = showOn,
            continueIn = continueIn,
            claudeAccount = claudeAccount,
            moveTo = moveTo,
            share = share,
            keepOpen = keepOpen
        )
    }
    val others = tabs.any { it.terminal.id != term.id && !it.terminal.pinned }
    return TabMenuExtras(
        showOn = showOn,
        useTitle = { actions.useTitle(term) }.takeIf { term.canTitle },
        fork = { actions.fork(term) }.takeIf { term.canFork },
        forkCopy = { actions.forkCopy(term) }.takeIf { term.canForkCopy },
        continueIn = continueIn,
        closeOthers = { actions.closeOthers(term) }.takeIf { others },
        claudeAccount = claudeAccount,
        moveTo = moveTo,
        share = share,
        keepOpen = keepOpen
    )
}

private const val SKELETON_ROWS = 3
