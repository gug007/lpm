package cx.lpm.mobile.feature.git.review

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.ui.diff.LineNoteCard
import cx.lpm.mobile.feature.git.R

/**
 * Your comment under its line. [loose] is one whose line the diff no longer shows, at the
 * top of its file with the code it was about.
 */
@Composable
internal fun ReviewCommentCard(
    comment: ReviewComment,
    onEdit: (ReviewComment) -> Unit,
    loose: Boolean = false
) {
    val placed = comment.line?.let { stringResource(R.string.git_comment_on_line, it) }
        ?: stringResource(R.string.git_comment_on_changed)
    LineNoteCard(
        title = if (loose) placed else stringResource(R.string.git_comment_yours),
        text = comment.body,
        spoken = stringResource(R.string.git_comment_spoken, placed, comment.body),
        hint = stringResource(R.string.git_comment_edit_hint),
        onEdit = { onEdit(comment) },
        code = comment.code.takeIf { loose }
    )
}
