package cx.lpm.mobile.feature.git.review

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
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.data.git.GitNextStep
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LocalConfirmRisky
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.GitConflictOp
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.GitPullRequestKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.feature.git.GitSlots
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.ask.AgentAskSheet
import kotlinx.coroutines.launch

/**
 * The review screen wired to its ViewModel: it follows the working tree while open,
 * catches up when the app comes back, opens the commit sheet, and sends "Ask agent…"
 * to a terminal, opening it once the sheet has slid away. A key with a
 * [GitReviewKey.focus] path opens on that file, expanded.
 */
@Composable
fun GitReviewRoute(
    key: GitReviewKey,
    onNavigate: (NavKey) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    slots: GitSlots = GitSlots(),
    viewModel: GitReviewViewModel = hiltViewModel<GitReviewViewModel, GitReviewViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val limitContext by viewModel.aiLimitContext.collectAsStateWithLifecycle()
    var asking by remember { mutableStateOf<AskContext?>(null) }
    var commenting by remember { mutableStateOf<ReviewCommentDraft?>(null) }
    var committing by remember { mutableStateOf(false) }
    var checksOpen by remember { mutableStateOf(false) }
    val confirmRisky = LocalConfirmRisky.current
    var refreshing by remember { mutableStateOf(false) }
    var backgrounded by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val uriHandler = LocalUriHandler.current
    DisposableEffect(viewModel) {
        viewModel.appear()
        onDispose { viewModel.disappear() }
    }
    LifecycleStartEffect(viewModel) {
        if (backgrounded) viewModel.resume()
        onStopOrDispose { backgrounded = true }
    }
    LaunchedEffect(state.opError) {
        if (state.opError != null) haptics.performHapticFeedback(HapticFeedbackType.Reject)
    }
    // A hook that stopped a commit after its sheet closed brings the sheet back, with
    // its panel.
    LaunchedEffect(state.hook) {
        if (state.hook == null) return@LaunchedEffect
        haptics.performHapticFeedback(HapticFeedbackType.Reject)
        committing = true
    }
    LaunchedEffect(state.notice) {
        if (state.notice != null) haptics.performHapticFeedback(HapticFeedbackType.Confirm)
    }

    GitReviewScreen(
        state = state,
        refreshing = refreshing,
        modifier = modifier,
        pictures = viewModel.pictures,
        actions = ReviewActions(
            back = onBack,
            refresh = {
                scope.launch {
                    refreshing = true
                    viewModel.refresh()
                    refreshing = false
                }
            },
            retry = viewModel::load,
            fileAppeared = viewModel::fileAppeared,
            retryDiff = viewModel::retryDiff,
            toggleSelected = viewModel::toggleSelected,
            toggleCollapsed = viewModel::toggleCollapsed,
            toggleViewed = {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                viewModel.toggleViewed(it)
            },
            showAll = viewModel::showAll,
            toggleWrap = viewModel::toggleWrap,
            ask = { asking = viewModel.askContext(it) },
            openCommit = {
                committing = true
                viewModel.commitOpened()
            },
            createPullRequest = { onNavigate(GitPullRequestKey(key.project, key.session)) },
            undoDiscard = viewModel::restoreDiscarded,
            nextStep = { step ->
                viewModel.dismissNotice()
                when (step) {
                    GitNextStep.Checks -> checksOpen = true

                    GitNextStep.CreatePr ->
                        onNavigate(GitPullRequestKey(key.project, key.session))
                }
            },
            discardFile = { path ->
                confirmRisky.confirm("Discard the changes to ${lastPathComponent(path)}") {
                    viewModel.discardFile(path)
                }
            },
            clearDraft = viewModel::clearDraft,
            focusShown = viewModel::focusShown,
            setScope = viewModel::setScope,
            openPullRequest = { uriHandler.openUri(it) },
            runConflictOp = viewModel::runConflictOp,
            abortMerge = {
                confirmRisky.confirm("Abort the merge in ${viewModel.projectLabel}") {
                    viewModel.runConflictOp(GitConflictOp.Abort)
                }
            },
            openConflict = {
                onNavigate(
                    FilePreviewKey(key.project, listOf(it.path), it.firstLine, key.session)
                )
            },
            openGap = viewModel::openGap,
            commentOn = { path, line -> commenting = viewModel.comment(path, line) },
            editComment = { commenting = viewModel.comment(it) },
            sendComments = { terminal ->
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                viewModel.comments.send(terminal)
                onNavigate(TerminalKey(key.project, terminal.id, key.session))
            },
            commentsPrompt = viewModel.comments::prompt,
            discardComments = viewModel.comments::clear
        )
    )

    if (committing) {
        GitCommitSheet(
            state = state,
            actions = CommitActions(
                setMessage = viewModel::setMessage,
                generateMessage = { viewModel.generateMessage() },
                retryMessage = viewModel::generateMessage,
                dismissLimit = viewModel::dismissAILimit,
                loadAccounts = viewModel::loadClaudeAccounts,
                toggleSelected = viewModel::toggleSelected,
                selectAll = viewModel::selectAll,
                commit = viewModel::commit,
                commitAndPush = {
                    confirmRisky.confirm("Commit and push ${viewModel.projectLabel}") {
                        viewModel.commitAndPush()
                    }
                }
            ),
            secrets = viewModel.secrets,
            hook = viewModel.hook,
            picking = viewModel.picking,
            onDismiss = { committing = false },
            fixRows = { onStart ->
                slots.fixRows(
                    key.session,
                    key.project,
                    R.string.git_hook_fix_detail,
                    viewModel.hook::prompt,
                    onStart
                ) { onNavigate(TerminalKey(key.project, it.id, key.session)) }
            },
            limitContext = limitContext
        )
    }

    if (checksOpen) {
        slots.checks(
            key.session,
            key.project,
            { onNavigate(TerminalKey(key.project, it.id, key.session)) },
            { checksOpen = false }
        )
    }
    commenting?.let { draft ->
        ReviewCommentSheet(
            draft,
            onSave = { viewModel.comments.save(draft, it) },
            onDismiss = { commenting = null }
        )
    }
    asking?.let { context ->
        AgentAskSheet(
            context = context,
            terminals = state.terminals,
            onSend = { terminal, prompt ->
                viewModel.sendToAgent(terminal, prompt)
                asking = null
                onNavigate(TerminalKey(key.project, terminal.id, key.session))
            },
            onDismiss = { asking = null }
        )
    }
    state.opError?.let { error ->
        LpmAlert(
            title = error.title,
            message = error.message,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = viewModel::dismissOpError
        )
    }
}
