package cx.lpm.mobile.feature.projects.detail

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LocalConfirmRisky
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.LpmConfirmationDialog
import cx.lpm.mobile.core.designsystem.component.stopProject
import cx.lpm.mobile.core.model.Service
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.crashed
import cx.lpm.mobile.core.model.endedServices
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.GitBranchKey
import cx.lpm.mobile.core.navigation.GitIssuesKey
import cx.lpm.mobile.core.navigation.GitPullRequestKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.PrInboxKey
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.core.navigation.YamlConfigKey
import cx.lpm.mobile.core.ui.ForkIntoCopyDialog
import cx.lpm.mobile.feature.projects.ProjectsSlots
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.ci.GitChecksSheetHost
import cx.lpm.mobile.feature.projects.copywork.CopyMergeRowHost
import cx.lpm.mobile.feature.projects.copywork.CopySetupHost
import cx.lpm.mobile.feature.projects.copywork.CopyWorkSheets
import cx.lpm.mobile.feature.projects.menu.ProjectMenuToolbar
import cx.lpm.mobile.feature.projects.newtab.NewTabSheet
import cx.lpm.mobile.feature.projects.review.PrReviewSheet
import cx.lpm.mobile.feature.projects.services.ServiceEditorSheet
import cx.lpm.mobile.feature.projects.services.ServiceLogsSheet
import cx.lpm.mobile.feature.projects.share.ShareTabSheet
import cx.lpm.mobile.feature.projects.share.shareTabViewModel
import cx.lpm.mobile.feature.projects.ui.SessionAlertsHost
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * A project's screen wired to its ViewModel, the menu, navigation and its sheets.
 * [onRemoveCopy]: it's a copy, and was removed from here.
 */
@Composable
fun ProjectDetailRoute(
    key: ProjectKey,
    onNavigate: (NavKey) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    slots: ProjectsSlots = ProjectsSlots(),
    onRemoveCopy: () -> Unit = onBack,
    viewModel: ProjectDetailViewModel =
        hiltViewModel<ProjectDetailViewModel, ProjectDetailViewModel.Factory>(
            creationCallback = { it.create(key) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val alerts by viewModel.alerts.collectAsStateWithLifecycle()
    var renaming by remember { mutableStateOf<TerminalInfo?>(null) }
    var forkingIntoCopy by remember { mutableStateOf<TerminalInfo?>(null) }
    var closingOthers by remember { mutableStateOf<TerminalInfo?>(null) }
    var closingBusy by remember { mutableStateOf<TerminalInfo?>(null) }
    var sharing by remember { mutableStateOf<TerminalInfo?>(null) }
    val shareState by shareTabViewModel(key.session).uiState.collectAsStateWithLifecycle()
    var logsFor by remember { mutableStateOf<Service?>(null) }
    var newTabOpen by remember { mutableStateOf(false) }
    var checksOpen by remember { mutableStateOf(false) }
    var reviewOpen by remember { mutableStateOf(false) }
    var refreshing by remember { mutableStateOf(false) }
    var addingService by remember { mutableStateOf(false) }
    var removingPlaceholder by remember { mutableStateOf(false) }
    val configWrites by viewModel.configWrites.collectAsStateWithLifecycle()
    LaunchedEffect(configWrites.mutationDoneToken) { removingPlaceholder = false }
    val scope = rememberCoroutineScope()
    val confirmRisky = LocalConfirmRisky.current
    val haptics = LocalHapticFeedback.current
    LaunchedEffect(key) { viewModel.load() }
    DisposableEffect(viewModel) {
        viewModel.appear()
        onDispose { viewModel.disappear() }
    }
    var backgrounded by remember { mutableStateOf(false) }
    LifecycleStartEffect(viewModel) {
        if (backgrounded) viewModel.resume()
        onStopOrDispose { backgrounded = true }
    }
    // Back from a dropped link, the tabs are asked for again.
    var wasLive by remember { mutableStateOf(state.live) }
    LaunchedEffect(state.live) {
        if (state.live && !wasLive) viewModel.reloadAfterReconnect()
        wasLive = state.live
    }
    LaunchedEffect(state.canLaunchAgents) {
        if (state.canLaunchAgents) viewModel.loadAgentOptions()
    }
    // With agents to offer, New tab asks what the tab starts with; otherwise it
    // opens a shell as it always has.
    val newTab: () -> Unit = {
        if (viewModel.canLaunchAgents) newTabOpen = true else viewModel.newTerminal()
    }
    val pendingNewTab by viewModel.pendingNewTab.collectAsStateWithLifecycle()
    LaunchedEffect(pendingNewTab) {
        if (viewModel.takePendingNewTab()) newTab()
    }
    val openTerminal = { t: TerminalInfo ->
        onNavigate(TerminalKey(key.project, t.id, key.session))
    }
    // A terminal the Mac opened for the phone belongs to the desktop: claim it first.
    val openSpawned = { t: TerminalInfo ->
        viewModel.claimControl(t.id)
        openTerminal(t)
    }

    ProjectDetailScreen(
        state = state,
        refreshing = refreshing,
        onRefresh = {
            scope.launch {
                refreshing = true
                viewModel.load()
                delay(REFRESH_SETTLE_MS)
                refreshing = false
            }
        },
        modifier = modifier,
        actions = ProjectDetailActions(
            back = onBack,
            openTerminal = openTerminal,
            newTerminal = newTab,
            pin = { viewModel.pin(it.id) },
            rename = { renaming = it },
            // A close takes effect at once and the screen offers Undo for a few seconds,
            // unless it would end an agent mid-task: then it asks.
            close = {
                haptics.performHapticFeedback(HapticFeedbackType.Reject)
                if (viewModel.busyAgents(it.id) > 0) closingBusy = it else viewModel.close(it.id)
            },
            keepOpen = viewModel::keepOpen,
            share = { sharing = it },
            showOnMac = {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                viewModel.showOnMac(it)
            },
            useTitle = viewModel::useConversationTitle,
            moveTo = viewModel::moveTerminal,
            fork = { viewModel.fork(it, openSpawned) },
            forkCopy = { forkingIntoCopy = it },
            continueIn = { term, agent -> viewModel.continueIn(term, agent, openSpawned) },
            closeOthers = { closingOthers = it },
            undoClose = viewModel::undoClose,
            toggleService = { viewModel.toggleService(it.name) },
            restartService = { viewModel.restartService(it.name) },
            stopService = { viewModel.stopService(it.name) },
            stopRestarting = { viewModel.stopRestarting(it.name) },
            openLogs = { logsFor = it },
            cancelQueued = viewModel::cancelQueued,
            retryQueued = viewModel::retryQueued,
            stopAll = {
                confirmRisky.stopProject(state.project?.label ?: key.project) {
                    viewModel.stopAll()
                }
            },
            editConfig = { onNavigate(YamlConfigKey(key.project, key.session)) },
            editRepoConfig = {
                onNavigate(YamlConfigKey(key.project, key.session, shared = true))
            },
            retryConfig = { scope.launch { viewModel.refreshProjects() } },
            closeTip = viewModel::closeTip,
            openBranch = { onNavigate(GitBranchKey(key.project, key.session)) },
            openChanges = { onNavigate(GitReviewKey(key.project, key.session)) },
            createPullRequest = { onNavigate(GitPullRequestKey(key.project, key.session)) },
            openChecks = { checksOpen = true },
            openReview = { reviewOpen = true },
            loadReview = viewModel::loadReview,
            openIssues = { onNavigate(GitIssuesKey(key.project, key.session)) },
            loadIssues = viewModel::loadIssues,
            openWaiting = { onNavigate(PrInboxKey(key.project, key.session)) },
            loadWaiting = viewModel::loadWaiting
        ),
        menu = {
            ProjectMenuToolbar(
                project = key.project,
                session = key.session,
                onNavigate = onNavigate,
                onSpawnedTerminal = openSpawned,
                slots = slots
            )
        },
        connectionStatusBar = { slots.connectionStatusBar(key.session) },
        copySetup = { CopySetupHost(key, state.project) },
        mergeRow = { CopyMergeRowHost(key) },
        todos = { slots.projectTodos(key.session, key.project) },
        todosUndo = { slots.projectTodosUndo(key.session, key.project) },
        aboveServices = {
            state.placeholder?.let { placeholder ->
                NoServicesSection(
                    onAddService = { addingService = true },
                    onJustTerminals = {
                        removingPlaceholder = true
                        viewModel.removeService(placeholder.name)
                    },
                    removing = configWrites.mutationInFlight
                )
            }
        },
        belowServices = { slots.backgroundRuns(key.session, key.project) },
        usage = { slots.projectUsage(key.session, key.project) },
        tabClaudeAccountMenu = { term, agent ->
            slots.tabClaudeAccountMenu(this, key.session, term, agent)
        },
        tabShares = shareState.shares,
        asking = viewModel.questions.asking()
    )

    CopyWorkSheets(
        key = key,
        onOpenProject = { onNavigate(ProjectKey(it, key.session)) },
        onRemove = onRemoveCopy,
        reviewChanges = slots.reviewChanges
    )
    sharing?.let { term ->
        ShareTabSheet(term, key.session, onDismiss = { sharing = null })
    }
    renaming?.let { term ->
        TabRenameAlert(
            term = term,
            onRename = { viewModel.rename(term.id, it) },
            onDismiss = { renaming = null }
        )
    }
    forkingIntoCopy?.let { term ->
        ForkIntoCopyDialog(
            title = term.title,
            onFork = { viewModel.forkIntoCopy(term) },
            onDismiss = { forkingIntoCopy = null }
        )
    }
    closingOthers?.let { term ->
        CloseOtherTabsDialog(
            count = viewModel.othersClosable(term),
            busy = viewModel.othersBusy(term),
            onWaitToClose = { viewModel.closeOthersWhenDone(term) }
                .takeIf { state.canCloseWhenDone },
            onClose = {
                haptics.performHapticFeedback(HapticFeedbackType.Reject)
                viewModel.closeOthers(term)
            },
            onDismiss = { closingOthers = null }
        )
    }
    closingBusy?.let { term ->
        BusyTabCloseDialog(
            term = term,
            busy = viewModel.busyAgents(term.id),
            onCloseNow = {
                haptics.performHapticFeedback(HapticFeedbackType.Reject)
                viewModel.close(term.id)
            },
            onWait = {
                if (term.closesWhenDone) viewModel.keepOpen(term) else viewModel.closeWhenDone(term)
            }.takeIf { state.canCloseWhenDone },
            onDismiss = { closingBusy = null }
        )
    }
    if (newTabOpen) {
        NewTabSheet(
            project = key.project,
            session = key.session,
            onOpen = openSpawned,
            onDismiss = { newTabOpen = false },
            actionInputs = slots.actionInputs
        )
    }
    if (reviewOpen) {
        PrReviewSheet(
            project = key.project,
            session = key.session,
            onSpawnedTerminal = openSpawned,
            onOpenFile = { path, line ->
                onNavigate(FilePreviewKey(key.project, listOf(path), line, key.session))
            },
            actionInputs = slots.actionInputs,
            onDismiss = { reviewOpen = false }
        )
    }
    if (checksOpen) {
        GitChecksSheetHost(
            project = key.project,
            session = key.session,
            onSpawnedTerminal = openSpawned,
            actionInputs = slots.actionInputs,
            onDismiss = { checksOpen = false }
        )
    }
    logsFor?.let { service ->
        ServiceLogsSheet(
            project = key.project,
            service = service,
            session = key.session,
            onDismiss = { logsFor = null },
            crashed = state.project?.endedServices?.get(service.name)?.crashed == true,
            onSpawnedTerminal = openSpawned,
            actionInputs = slots.actionInputs
        )
    }
    if (addingService) {
        ServiceEditorSheet(
            project = key.project,
            editingKey = null,
            session = key.session,
            onDismiss = { addingService = false }
        )
    }
    configWrites.mutationError?.takeIf { removingPlaceholder }?.let { error ->
        LpmAlert(
            title = stringResource(R.string.no_services_remove_failed),
            message = error,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = {
                removingPlaceholder = false
                viewModel.dismissConfigError()
            }
        )
    }
    SessionAlertsHost(
        alerts = alerts,
        onDismissError = viewModel::dismissError,
        onDismissNotice = viewModel::dismissNotice
    )
}

/**
 * Close Other Tabs asks first: whatever runs in them stops, unless an agent mid-task is
 * let finish.
 */
@Composable
private fun CloseOtherTabsDialog(
    count: Int,
    busy: Int,
    onWaitToClose: (() -> Unit)?,
    onClose: () -> Unit,
    onDismiss: () -> Unit
) {
    val stops = stringResource(R.string.tab_close_others_message)
    LpmConfirmationDialog(
        title = pluralStringResource(R.plurals.tab_close_others_title, count, count),
        message = if (busy == 0) {
            stops
        } else {
            pluralStringResource(R.plurals.tab_close_others_busy, busy, busy, stops)
        },
        buttons = listOfNotNull(
            onWaitToClose?.takeIf { busy > 0 }?.let {
                AlertButton(stringResource(R.string.tab_close_when_done), onClick = it)
            },
            AlertButton(
                pluralStringResource(R.plurals.tab_close_others_confirm, count, count),
                AlertRole.Destructive,
                onClick = onClose
            ),
            AlertButton(stringResource(R.string.cancel), AlertRole.Cancel)
        ),
        onDismissRequest = onDismiss
    )
}

private const val REFRESH_SETTLE_MS = 500L
