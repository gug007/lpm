package cx.lpm.mobile.feature.git.review

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.core.ui.diff.LineNoteSheet
import cx.lpm.mobile.core.ui.diff.LineNoteWording
import cx.lpm.mobile.feature.git.R

/** A comment on a line of a project's changes, kept until it's sent to an agent. */
@Composable
internal fun ReviewCommentSheet(
    draft: ReviewCommentDraft,
    onSave: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val comment = draft.comment
    val name = lastPathComponent(comment.path)
    LineNoteSheet(
        id = comment.id,
        place = comment.line?.let {
            val old = comment.side == PrLineNote.Side.LEFT
            stringResource(
                if (old) R.string.git_comment_where_old else R.string.git_comment_where,
                name,
                it
            )
        } ?: name,
        code = comment.code,
        existing = comment.body.ifEmpty { null },
        wording = LineNoteWording(
            new = stringResource(R.string.git_comment_new),
            edit = stringResource(R.string.git_comment_edit),
            delete = stringResource(R.string.git_comment_delete),
            footer = stringResource(R.string.git_comment_footer)
        ),
        onSave = onSave,
        onDismiss = onDismiss
    )
}
