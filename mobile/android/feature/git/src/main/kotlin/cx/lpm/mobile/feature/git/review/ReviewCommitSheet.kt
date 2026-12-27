package cx.lpm.mobile.feature.git.review

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.git.GitOpError
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.ConfirmRisky
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.feature.git.GitSlots
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.ui.AILimitContext

/** What the commit sheet works with, whichever screen it's over. */
internal class CommitSheetParts(
    val actions: CommitActions,
    val secrets: SecretCheck,
    val hook: CommitHookCheck,
    val picking: CommitPicking
)

/** [onPreview] opens a secret finding's file at its line. */
internal fun GitReviewViewModel.commitSheetParts(
    key: GitReviewKey,
    confirmRisky: ConfirmRisky,
    onPreview: (FilePreviewKey) -> Unit
) = CommitSheetParts(
    actions = CommitActions(
        setMessage = ::setMessage,
        generateMessage = { generateMessage() },
        putMessageBack = ::putMessageBack,
        retryMessage = ::generateMessage,
        dismissLimit = ::dismissAILimit,
        loadAccounts = ::loadClaudeAccounts,
        toggleSelected = ::toggleSelected,
        selectAll = ::selectAll,
        commit = ::commit,
        commitAndPush = {
            confirmRisky.confirm("Commit and push $projectLabel") { commitAndPush() }
        },
        openFinding = {
            onPreview(FilePreviewKey(key.project, listOf(it.path), it.line, key.session))
        }
    ),
    secrets = secrets,
    hook = hook,
    picking = picking
)

/** The commit sheet with [parts], whose hook panel's fixes are the app's ([slots]). */
@Composable
internal fun ReviewCommitSheet(
    key: GitReviewKey,
    state: GitReviewUiState,
    parts: CommitSheetParts,
    limitContext: AILimitContext,
    slots: GitSlots,
    onSpawnedTerminal: (TerminalInfo) -> Unit,
    onDismiss: () -> Unit
) = GitCommitSheet(
    state = state,
    actions = parts.actions,
    secrets = parts.secrets,
    hook = parts.hook,
    picking = parts.picking,
    onDismiss = onDismiss,
    fixRows = { onStart ->
        slots.fixRows(
            key.session,
            key.project,
            R.string.git_hook_fix_detail,
            parts.hook::prompt,
            onStart,
            onSpawnedTerminal
        )
    },
    limitContext = limitContext
)

/**
 * What a Git operation failed with, the way on from a commit in without its push, and out
 * of a pull that stopped on conflicts ([onUndoPull], null on a Mac that can't).
 */
@Composable
internal fun GitOpErrorAlert(
    error: GitOpError,
    onPushAgain: (GitOpError.Repush) -> Unit,
    onUndoPull: (() -> Unit)?,
    onDismiss: () -> Unit
) = LpmAlert(
    title = error.title,
    message = error.message,
    buttons = listOfNotNull(
        error.repush?.let { AlertButton(it.label) { onPushAgain(it) } },
        onUndoPull?.takeIf { error.conflicts == GitOpError.Conflicts.Stopped }?.let {
            AlertButton(stringResource(R.string.git_op_undo_pull), onClick = it)
        },
        AlertButton(stringResource(R.string.ok), AlertRole.Cancel)
    ),
    onDismissRequest = onDismiss
)
