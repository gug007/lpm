package cx.lpm.mobile.feature.terminal.history

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.HistoryItem
import cx.lpm.mobile.core.ui.ComposerToast
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.composer.promptPreview

/** At the bottom of the History sheet: a message just deleted with Undo, or why it wasn't. */
@Composable
internal fun HistoryToast(
    notice: HistoryNotice?,
    onUndo: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val deleted = (notice as? HistoryNotice.Deleted)?.messages.orEmpty()
    ComposerToast(
        text = when (notice) {
            null -> null

            is HistoryNotice.Deleted -> if (deleted.size == 1) {
                stringResource(R.string.history_deleted)
            } else {
                pluralStringResource(R.plurals.history_deleted_count, deleted.size, deleted.size)
            }

            is HistoryNotice.DeleteFailed ->
                stringResource(R.string.history_delete_failed, notice.error)

            is HistoryNotice.RestoreFailed ->
                stringResource(R.string.history_restore_failed, notice.error)
        },
        onDismiss = onDismiss,
        modifier = modifier,
        detail = deleted.singleOrNull()
            ?.let { HistoryItem.parse(it.message).text.promptPreview() }
            ?.takeIf { it.isNotEmpty() }
            ?.let { "“$it”" },
        action = if (deleted.isEmpty()) null else stringResource(R.string.history_undo),
        actionDismisses = false,
        onAction = onUndo
    )
}
