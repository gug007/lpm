package cx.lpm.mobile.feature.projects.menu

import android.content.ClipData
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.data.git.GitNextStep
import cx.lpm.mobile.core.data.projects.canMarkAgentUnread
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.GlassButtonGroup
import cx.lpm.mobile.core.designsystem.component.GlassGroupButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LocalConfirmRisky
import cx.lpm.mobile.core.designsystem.component.stopProject
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentModeChoice
import cx.lpm.mobile.core.model.ChatModelChoice
import cx.lpm.mobile.core.model.LastOutputChoice
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.model.agentRow
import cx.lpm.mobile.core.model.finishedAgent
import cx.lpm.mobile.core.model.isUp
import cx.lpm.mobile.core.navigation.AutomationsKey
import cx.lpm.mobile.core.navigation.CommandsKey
import cx.lpm.mobile.core.navigation.GitAutoKey
import cx.lpm.mobile.core.navigation.GitBranchKey
import cx.lpm.mobile.core.navigation.GitHistoryKey
import cx.lpm.mobile.core.navigation.GitPullRequestKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.MemoryKey
import cx.lpm.mobile.core.navigation.NotesKey
import cx.lpm.mobile.core.navigation.PrInboxKey
import cx.lpm.mobile.core.navigation.PrReviewersKey
import cx.lpm.mobile.core.navigation.ProjectActionsKey
import cx.lpm.mobile.core.navigation.ProjectConfigKey
import cx.lpm.mobile.core.navigation.ProjectFilesKey
import cx.lpm.mobile.core.navigation.coveredByPullRequestSheet
import cx.lpm.mobile.core.ui.rememberAskToNotify
import cx.lpm.mobile.feature.projects.ProjectsSlots
import cx.lpm.mobile.feature.projects.R as ProjectsR
import cx.lpm.mobile.feature.projects.about.ProvideLinkIcons
import cx.lpm.mobile.feature.projects.ci.CiMenuItem
import cx.lpm.mobile.feature.projects.ci.FollowChecks
import cx.lpm.mobile.feature.projects.ci.GitChecksSheetHost
import cx.lpm.mobile.feature.projects.ci.GitChecksViewModel
import cx.lpm.mobile.feature.projects.ci.gitChecksKey
import cx.lpm.mobile.feature.projects.duplicate.DuplicateProjectSheet
import cx.lpm.mobile.feature.projects.resume.ResumeSessionSheet
import kotlinx.coroutines.launch

/**
 * A project's toolbar buttons on any of its screens (iOS `projectMenuToolbar`): ⚡
 * for its actions when it has some, and the "…" menu (green while it runs, a
 * spinner while a Start/Stop is out), plus everything that menu opens. On a
 * terminal's screen ([terminal]) its Rename names that tab, [view] leads the menu on
 * an agent's, then come its chat's [mode], Mark as Read or Mark as Unread once that agent finished, [onFind]
 * while the tab is live here, Mark as finished while its agent is paused and [onUndoTurns]
 * where its agent shows no chat. [onSpawnedTerminal] is told about a terminal an action run
 * spawns.
 */
@Composable
fun ProjectMenuToolbar(
    project: String,
    session: SessionKey,
    onNavigate: (NavKey) -> Unit,
    modifier: Modifier = Modifier,
    terminal: TerminalInfo? = null,
    view: TerminalViewChoice? = null,
    mode: AgentModeChoice? = null,
    model: ChatModelChoice? = null,
    onFind: (() -> Unit)? = null,
    lastOutput: LastOutputChoice? = null,
    onUndoTurns: (() -> Unit)? = null,
    onSpawnedTerminal: (TerminalInfo) -> Unit = {},
    slots: ProjectsSlots = ProjectsSlots(),
    viewModel: ProjectMenuViewModel =
        hiltViewModel<ProjectMenuViewModel, ProjectMenuViewModel.Factory>(
            key = "project-menu:$session:$project",
            creationCallback = { it.create(project, session) }
        ),
    checksViewModel: GitChecksViewModel =
        hiltViewModel<GitChecksViewModel, GitChecksViewModel.Factory>(
            key = gitChecksKey(project, session),
            creationCallback = { it.create(project, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val alerts by viewModel.alerts.collectAsStateWithLifecycle()
    val checks by checksViewModel.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(project) { viewModel.onAppear() }
    FollowChecks(checks, checksViewModel::load, checksViewModel::forgetAnswer)
    val live = state.project ?: return
    var menuOpen by remember { mutableStateOf(false) }
    var dialog by remember { mutableStateOf<MenuDialog?>(null) }
    var resumeOpen by remember { mutableStateOf(false) }
    var checksOpen by remember { mutableStateOf(false) }
    var duplicating by remember { mutableStateOf(false) }
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val confirmRisky = LocalConfirmRisky.current
    val uriHandler = LocalUriHandler.current
    val haptics = LocalHapticFeedback.current
    val paused = terminal?.takeIf { state.canFinishPaused }
        ?.let { agentRow(live, it.id, System.currentTimeMillis()) }
        ?.takeIf { it.pause != null }
    val finished = terminal?.let { finishedAgent(live, it.id, System.currentTimeMillis()) }
    val markRead = { read: Boolean ->
        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
        terminal?.id?.let { if (read) viewModel.markRead(it) else viewModel.markUnread(it) }
        Unit
    }
    val askToNotify = rememberAskToNotify(viewModel::notificationsDenied)
    val actions = ProjectMenuActions(
        view = view,
        mode = mode,
        model = model,
        find = onFind,
        lastOutput = lastOutput,
        undoTurns = onUndoTurns,
        finishPaused = paused?.let {
            {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                viewModel.finishPausedAgent(it)
            }
        },
        markRead = if (finished != null && !finished.seen) {
            { markRead(true) }
        } else {
            null
        },
        markUnread = if (finished != null && canMarkAgentUnread(finished, state.canMarkUnread)) {
            { markRead(false) }
        } else {
            null
        },
        start = viewModel::start,
        stop = { confirmRisky.stopProject(live.label) { viewModel.stop() } },
        restart = viewModel::restart,
        tellWhen = terminal?.let { term ->
            state.tells.run(term)?.let { run ->
                TellWhenChoice(run.name, armed = state.tells.isArmed(term.id)) {
                    if (viewModel.toggleTellWhen(run, term)) askToNotify()
                }
            }
        },
        reviewChanges = {
            onNavigate(GitReviewKey(project, session, terminal = terminal?.id))
        },
        files = if (state.canBrowseFiles) {
            { onNavigate(ProjectFilesKey(project, session = session)) }
        } else {
            null
        },
        resumeSession = if (state.canResumeSessions) {
            { resumeOpen = true }
        } else {
            null
        },
        memory = { onNavigate(MemoryKey(project, session)) },
        commands = if (state.canManageCommands) {
            { onNavigate(CommandsKey(project, session)) }
        } else {
            null
        },
        notes = { onNavigate(NotesKey(project, session)) },
        automations = { onNavigate(AutomationsKey(project, session)) },
        pickStatus = { choice ->
            if (choice != null && choice.asksNote) {
                dialog = MenuDialog.StatusNote(choice)
            } else {
                viewModel.setWorkStatus(choice?.input)
            }
        },
        rename = { dialog = terminal?.let(MenuDialog::RenameTab) ?: MenuDialog.Rename },
        about = if (state.canEditAbout) {
            { dialog = MenuDialog.About }
        } else {
            null
        },
        duplicate = { duplicating = true }.takeIf { !live.isRemote },
        configure = { onNavigate(ProjectConfigKey(project, session)) },
        terminalSettings = { dialog = MenuDialog.TerminalSettings },
        git = GitMenuActions(
            pull = viewModel::pull,
            push = { confirmRisky.confirm("Push ${live.label}") { viewModel.push() } },
            fetch = viewModel::fetch,
            setAutoPull = viewModel::setAutoPull,
            undoAutoPull = viewModel::undoAutoPull,
            switchBranch = { onNavigate(GitBranchKey(project, session)) },
            createPullRequest = { onNavigate(GitPullRequestKey(project, session)) },
            openUrl = { uriHandler.openUri(it) },
            history = { onNavigate(GitHistoryKey(project, session)) },
            waitingReview = { onNavigate(PrInboxKey(project, session)) },
            reviewers = {
                state.ownPr?.let { onNavigate(PrReviewersKey(project, it.number, session)) }
            },
            updateBranch = {
                state.ownPr?.let {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    viewModel.updateBranch(it)
                }
            },
            auto = { onNavigate(GitAutoKey(project, it.rawValue, session)) },
            copyBranch = {
                val branch = state.branch
                scope.launch {
                    clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(branch, branch)))
                }
            },
            discard = { dialog = MenuDialog.Discard }
        ),
        ci = { CiMenuItem(checks, onClick = { checksOpen = true }) },
        claudeAccount = { slots.claudeAccountMenu(this, session, live) },
        codexAccount = { slots.codexAccountMenu(this, session, live) }
    )
    Box(modifier) {
        MenuButtons(
            project = live,
            pending = state.pending,
            onActions = { onNavigate(ProjectActionsKey(project, session)) },
            onMore = { menuOpen = true }
        )
        ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
            ProjectMenuItems(state, live, actions, renamesTab = terminal != null)
        }
        GitNoticeBanner(
            notice = state.notice,
            modifier = Modifier.align(Alignment.BottomCenter),
            onUndo = viewModel::restoreDiscarded,
            onNext = { step ->
                viewModel.dismissGitNotice()
                when (step) {
                    GitNextStep.Checks -> checksOpen = true
                    GitNextStep.CreatePr -> onNavigate(GitPullRequestKey(project, session))
                }
            }
        )
    }
    val covered = coveredByPullRequestSheet(project, session)
    ProvideLinkIcons(viewModel.linkIcons, viewModel::requestLinkIcon) {
        ProjectMenuDialogs(
            dialog = dialog,
            state = if (covered) state.copy(opError = null) else state,
            project = live,
            onRename = viewModel::rename,
            onSaveAbout = viewModel::setAbout,
            onRenameTab = { term, name -> viewModel.renameTab(term.id, name) },
            onDiscard = {
                confirmRisky.confirm("Discard every change in ${live.label}") {
                    viewModel.discardAll()
                }
            },
            onStatus = viewModel::setWorkStatus,
            onDismissOpError = viewModel::dismissOpError,
            onPushAgain = viewModel::pushAgain,
            onResolve = { onNavigate(GitReviewKey(project, session)) },
            onUndoPull = viewModel::undoPull,
            terminalSettings = slots.terminalSettingsSheet,
            onDismiss = { dialog = null }
        )
    }
    if (resumeOpen) {
        ResumeSessionSheet(
            project = project,
            session = session,
            onOpen = onSpawnedTerminal,
            onDismiss = { resumeOpen = false }
        )
    }
    if (duplicating) {
        DuplicateProjectSheet(live, onDismiss = { duplicating = false }, session = session)
    }
    if (checksOpen) {
        GitChecksSheetHost(
            project = project,
            session = session,
            onSpawnedTerminal = onSpawnedTerminal,
            actionInputs = slots.actionInputs,
            onDismiss = { checksOpen = false }
        )
    }
    if (terminal != null) {
        TerminalAlerts(alerts, viewModel::dismissError, viewModel::dismissNotice)
    }
    slots.claudeConsentPrompt(session, project)
    slots.actionRunner(session, project, onSpawnedTerminal)
}

/** The ⚡ and "…" buttons, sharing one glass capsule when both show. */
@Composable
private fun MenuButtons(
    project: Project,
    pending: Boolean,
    onActions: () -> Unit,
    onMore: () -> Unit,
    modifier: Modifier = Modifier
) {
    val more = stringResource(ProjectsR.string.projects_more)
    val tint = if (project.isUp) LpmTheme.colors.green else LpmTheme.colors.label
    if (project.actions.isEmpty()) {
        if (pending) {
            Box(modifier.size(44.dp), contentAlignment = Alignment.Center) {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
            }
        } else {
            GlassIconButton(
                icon = painterResource(R.drawable.ic_more_horiz),
                contentDescription = more,
                onClick = onMore,
                tint = tint,
                iconSize = 28.dp,
                modifier = modifier
            )
        }
        return
    }
    GlassButtonGroup(modifier) {
        GlassGroupButton(
            icon = painterResource(R.drawable.ic_bolt),
            contentDescription = stringResource(ProjectsR.string.menu_actions),
            onClick = onActions,
            iconSize = 28.dp
        )
        if (pending) {
            Box(Modifier.size(44.dp), contentAlignment = Alignment.Center) {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
            }
        } else {
            GlassGroupButton(
                icon = painterResource(R.drawable.ic_more_horiz),
                contentDescription = more,
                onClick = onMore,
                tint = tint,
                iconSize = 28.dp
            )
        }
    }
}
