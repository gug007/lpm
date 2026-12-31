package cx.lpm.mobile.feature.git.pr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.component.ToggleRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.navigation.GitPullRequestKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.feature.git.GitSlots
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.auto.OpenLinkRow
import cx.lpm.mobile.feature.git.review.GitCommitSheetHost
import cx.lpm.mobile.feature.git.ui.AILimitContext
import cx.lpm.mobile.feature.git.ui.AILimitSection
import cx.lpm.mobile.feature.git.ui.BarSpinner
import cx.lpm.mobile.feature.git.ui.SheetBar
import cx.lpm.mobile.feature.git.ui.SwitchErrorAlert

/**
 * The pull request sheet's content, wired to its ViewModel, with the commit sheet its
 * uncommitted note opens. It closes once the folder went back to the base branch.
 */
@Composable
fun GitPrRoute(
    key: GitPullRequestKey,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    slots: GitSlots = GitSlots(),
    onNavigate: (NavKey) -> Unit = {},
    onSpawnedTerminal: (TerminalInfo) -> Unit = {},
    viewModel: GitPrViewModel = hiltViewModel<GitPrViewModel, GitPrViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val limitContext by viewModel.aiLimitContext.collectAsStateWithLifecycle()
    val haptics = LocalHapticFeedback.current
    LaunchedEffect(state.createdUrl) {
        if (state.createdUrl != null) haptics.performHapticFeedback(HapticFeedbackType.Confirm)
    }
    DisposableEffect(viewModel) {
        viewModel.appeared()
        onDispose { viewModel.disappeared() }
    }
    val dismiss by rememberUpdatedState(onDismiss)
    LaunchedEffect(viewModel) { viewModel.switched.collect { dismiss() } }
    var committing by remember { mutableStateOf(false) }
    // Once there was something to commit, for what comes of it after its sheet closed.
    var commits by rememberSaveable { mutableStateOf(false) }
    if (state.uncommitted > 0) SideEffect { commits = true }
    GitPrSheet(
        state = state,
        modifier = modifier,
        onDismiss = onDismiss,
        onTitle = viewModel::setTitle,
        onBody = viewModel::setBody,
        onCloseIssue = viewModel::setCloseIssue,
        onAsDraft = viewModel::setAsDraft,
        onGenerate = { viewModel.generate() },
        onCreate = viewModel::create,
        onCommit = { committing = true },
        onClearDraft = viewModel::clearDraft,
        limit = PrLimitActions(
            context = limitContext,
            retry = viewModel::generate,
            dismiss = viewModel::dismissAILimit,
            loadAccounts = viewModel::loadClaudeAccounts
        ),
        createdMerge = { url ->
            slots.createdMerge(key.session, key.project, url, true, onSpawnedTerminal)
        }
    )
    if (commits && state.createdUrl == null) {
        GitCommitSheetHost(
            key = remember(key) { GitReviewKey(key.project, key.session) },
            shown = committing,
            onShow = { committing = it },
            slots = slots,
            onNavigate = onNavigate,
            onSpawnedTerminal = onSpawnedTerminal
        )
    }
    state.switchError?.let { SwitchErrorAlert(it, viewModel::dismissSwitchError) }
    state.error?.let { error ->
        LpmAlert(
            title = stringResource(R.string.git_pr_error),
            message = error,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = viewModel::dismissError
        )
    }
}

/**
 * "Pull Request" (iOS `GitPrSheet`): Cancel, what isn't committed yet with [onCommit],
 * the title and description with "Generate with AI", and Create; once created, the link
 * and [createdMerge] with Done.
 */
@Composable
fun GitPrSheet(
    state: GitPrUiState,
    onDismiss: () -> Unit,
    onTitle: (String) -> Unit,
    onBody: (String) -> Unit,
    onCloseIssue: (Boolean) -> Unit,
    onGenerate: () -> Unit,
    onCreate: () -> Unit,
    modifier: Modifier = Modifier,
    onAsDraft: (Boolean) -> Unit = {},
    onCommit: () -> Unit = {},
    onClearDraft: () -> Unit = {},
    limit: PrLimitActions = PrLimitActions(),
    createdMerge: @Composable (url: String) -> Unit = {}
) {
    Column(modifier.fillMaxSize()) {
        SheetBar(
            title = stringResource(R.string.git_pr_title),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(
                        if (state.createdUrl ==
                            null
                        ) {
                            R.string.cancel
                        } else {
                            R.string.done
                        }
                    ),
                    onClick = onDismiss
                )
            },
            trailing = {
                when {
                    state.createdUrl != null -> Unit

                    state.creating -> BarSpinner()

                    else -> GlassCapsuleButton(
                        text = stringResource(R.string.git_pr_create),
                        onClick = onCreate,
                        enabled = state.canCreate,
                        textStyle = LpmTheme.typography.headline
                    )
                }
            }
        )
        val url = state.createdUrl
        if (url != null) {
            Created(url, state.asDraft) { createdMerge(url) }
        } else {
            PrForm(
                state,
                onTitle,
                onBody,
                onCloseIssue,
                onAsDraft,
                onGenerate,
                onCommit,
                onClearDraft,
                limit
            )
        }
    }
}

@Composable
private fun PrForm(
    state: GitPrUiState,
    onTitle: (String) -> Unit,
    onBody: (String) -> Unit,
    onCloseIssue: (Boolean) -> Unit,
    onAsDraft: (Boolean) -> Unit,
    onGenerate: () -> Unit,
    onCommit: () -> Unit,
    onClearDraft: () -> Unit,
    limit: PrLimitActions
) {
    Column(
        Modifier
            .fillMaxWidth()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
    ) {
        PrUncommittedNote(state.uncommitted, enabled = !state.creating, onCommit)
        ListSection(
            header = stringResource(R.string.git_pr_field_title),
            headerStyle = ListHeaderStyle.Title
        ) {
            TextFieldRow(
                value = state.title,
                onValueChange = onTitle,
                placeholder = stringResource(R.string.git_pr_field_title),
                maxLines = 3
            )
        }
        ListSection(
            header = stringResource(R.string.git_pr_field_description),
            headerStyle = ListHeaderStyle.Title,
            footerContent = state.draftAge?.let { age ->
                { PrDraftFooter(age, enabled = !state.creating, onClear = onClearDraft) }
            }
        ) {
            TextFieldRow(
                value = state.body,
                onValueChange = onBody,
                placeholder = stringResource(R.string.git_pr_field_description),
                minLines = 4,
                maxLines = 16
            )
        }
        ListSection(
            footer = state.issue?.let { stringResource(R.string.git_pr_close_issue_footer, it) }
        ) {
            ToggleRow(
                title = stringResource(R.string.git_pr_as_draft),
                checked = state.asDraft,
                onCheckedChange = onAsDraft,
                enabled = !state.creating
            )
            state.issue?.let { issue ->
                ToggleRow(
                    title = stringResource(R.string.git_pr_close_issue, issue),
                    checked = state.closeIssue,
                    onCheckedChange = onCloseIssue
                )
            }
        }
        state.aiLimit?.let { reply ->
            AILimitSection(
                reply = reply,
                context = limit.context,
                busy = state.generating,
                onRetry = limit.retry,
                onDismiss = limit.dismiss,
                onAppear = limit.loadAccounts
            )
        }
        val footer =
            state.aiRetried?.let { stringResource(R.string.git_pr_footer_retried, it.text) }
                ?: stringResource(R.string.git_pr_footer)
        ListSection(footer = footer) {
            GenerateRow(state.generating, onGenerate)
        }
    }
}

/** What the strip above Generate does after a Claude limit, and what it shows. */
class PrLimitActions(
    val context: AILimitContext = AILimitContext(),
    val retry: (AIRetry) -> Unit = {},
    val dismiss: () -> Unit = {},
    val loadAccounts: () -> Unit = {}
)

/** "Generate with AI", a spinner and "Generating…" while the Mac drafts. */
@Composable
private fun GenerateRow(generating: Boolean, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    // An HStack of icon and text rather than a Label, so the text sits closer.
    ListRow(
        onClick = onClick,
        enabled = !generating,
        leadingSlot = ListLeadingSlot(width = 20.dp, spacing = 8.dp),
        leading = {
            if (generating) {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
            } else {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_auto_awesome),
                    contentDescription = null,
                    tint = colors.tint,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    ) {
        Text(
            text = stringResource(
                if (generating) R.string.git_commit_generating else R.string.git_pr_generate
            ),
            style = LpmTheme.typography.body,
            color = if (generating) colors.tertiaryLabel else colors.tint
        )
    }
}

/** The created pull request: its link, selectable, and Open, then [merge]. */
@Composable
private fun Created(url: String, draft: Boolean, merge: @Composable () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(top = ListDefaults.ContentTopPadding + 16.dp, bottom = 24.dp)
    ) {
        ListSection {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 21.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_check_circle_fill),
                    contentDescription = null,
                    tint = LpmTheme.colors.green,
                    modifier = Modifier.size(45.dp)
                )
                Text(
                    text = stringResource(
                        if (draft) R.string.git_pr_created_draft else R.string.git_pr_created
                    ),
                    style = LpmTheme.typography.headline,
                    textAlign = TextAlign.Center
                )
                SelectionContainer {
                    Text(
                        text = url,
                        style = LpmTheme.typography.footnote,
                        color = LpmTheme.colors.secondaryLabel,
                        textAlign = TextAlign.Center
                    )
                }
            }
            OpenLinkRow(stringResource(R.string.git_pr_open), url)
        }
        merge()
    }
}
