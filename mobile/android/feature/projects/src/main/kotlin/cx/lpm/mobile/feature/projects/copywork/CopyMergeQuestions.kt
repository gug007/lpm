package cx.lpm.mobile.feature.projects.copywork

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.CopyMerge
import cx.lpm.mobile.core.model.CopyMergeOutcome
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.copyItem
import cx.lpm.mobile.feature.projects.R

/** Asks before [copy] is merged into the project it was made from. */
@Composable
internal fun CopyMergeQuestion(
    copy: Project,
    merge: CopyMerge,
    original: String,
    onMerge: () -> Unit,
    onDismiss: () -> Unit
) {
    LpmAlert(
        title = stringResource(R.string.copy_merge_title, original),
        message = merge.question(original, copy.copyItem),
        buttons = if (merge.open) {
            listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel))
        } else {
            listOf(
                AlertButton(stringResource(R.string.cancel), AlertRole.Cancel),
                AlertButton(stringResource(R.string.copy_merge_confirm), onClick = onMerge)
            )
        },
        onDismissRequest = onDismiss
    )
}

/**
 * How merging [copy] ended, and what's next for it. [onOpenOriginal] is null when the
 * original isn't listed.
 */
@Composable
internal fun CopyMergeOutcomeAlert(
    copy: Project,
    outcome: CopyMergeOutcome,
    original: String,
    onOpenOriginal: (() -> Unit)?,
    onRemove: () -> Unit,
    onDismiss: () -> Unit
) {
    val open = onOpenOriginal?.takeIf { outcome !is CopyMergeOutcome.Failed }?.let {
        AlertButton(stringResource(R.string.copy_merge_open, original), onClick = it)
    }
    val remove = if (outcome is CopyMergeOutcome.Merged) {
        AlertButton(
            stringResource(
                if (copy.worktree) {
                    R.string.copy_merge_remove_worktree
                } else {
                    R.string.copy_merge_remove
                }
            ),
            AlertRole.Destructive,
            onClick = onRemove
        )
    } else {
        null
    }
    LpmAlert(
        title = when (outcome) {
            is CopyMergeOutcome.Merged ->
                stringResource(R.string.copy_merge_done_title, copy.label, original)

            CopyMergeOutcome.Conflicts ->
                stringResource(R.string.copy_merge_conflicts_title, original)

            is CopyMergeOutcome.Failed -> stringResource(R.string.copy_merge_failed_title, original)
        },
        message = when (outcome) {
            is CopyMergeOutcome.Merged -> outcome.stays
            CopyMergeOutcome.Conflicts -> stringResource(R.string.copy_merge_conflicts, original)
            is CopyMergeOutcome.Failed -> outcome.error
        },
        buttons = listOfNotNull(
            open,
            remove,
            AlertButton(stringResource(R.string.copy_merge_done), AlertRole.Cancel)
        ),
        onDismissRequest = onDismiss
    )
}
