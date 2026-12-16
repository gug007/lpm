package cx.lpm.mobile.feature.git.review

import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.ReviewComment
import cx.lpm.mobile.core.ui.diff.DiffCodeBlock
import cx.lpm.mobile.core.ui.diff.DiffCodeLine
import cx.lpm.mobile.core.ui.diff.DiffColors
import cx.lpm.mobile.core.ui.diff.DiffLine
import cx.lpm.mobile.core.ui.diff.DiffLineRow
import cx.lpm.mobile.core.ui.diff.noteSpot
import cx.lpm.mobile.core.ui.diff.split
import cx.lpm.mobile.feature.git.R

/** The comments on [line], which draw under it. */
internal fun List<ReviewComment>.on(line: DiffLine): List<ReviewComment> {
    if (isEmpty()) return this
    val spot = line.noteSpot ?: return emptyList()
    return filter { it.line == spot.line && it.side == spot.side }
}

/**
 * A block of a file's changes whose lines take comments for the agent (iOS
 * `CommentableDiffBlock`): tap a line to write one, and each shows under its line.
 */
@Composable
internal fun CommentableDiffBlock(
    row: ReviewRow.Block,
    wrap: Boolean,
    colors: DiffColors,
    onLine: (DiffLine) -> Unit,
    onEdit: (ReviewComment) -> Unit
) {
    val comments = row.comments
    val tap = { line: DiffCodeLine ->
        val source = row.parsed.lines[line.id]
        comments.on(source).firstOrNull()?.let(onEdit) ?: onLine(source)
    }
    Column(Modifier.fillMaxWidth()) {
        if (wrap) {
            val start = stringResource(R.string.git_comment_line_hint)
            val edit = stringResource(R.string.git_comment_line_hint_edit)
            row.block.lines.forEach { line ->
                key(line.id) {
                    val mine = comments.on(row.parsed.lines[line.id])
                    val noted = mine.isNotEmpty()
                    DiffLineRow(
                        line = line,
                        colors = colors,
                        noted = noted,
                        hint = if (noted) edit else start,
                        onClick = { tap(line) }
                    )
                    mine.forEach { ReviewCommentCard(it, onEdit) }
                }
            }
        } else {
            val pieces = remember(row) {
                val noted = row.block.lines.map { it.id }
                    .filter { comments.on(row.parsed.lines[it]).isNotEmpty() }
                row.block.split(after = noted.toSet())
            }
            pieces.forEach { piece ->
                key(piece.id) {
                    val onTap by rememberUpdatedState(tap)
                    // The piece is one text, so a tap's height says which line it was on.
                    val taps = Modifier.pointerInput(piece) {
                        detectTapGestures { at ->
                            val index = (at.y / size.height * piece.lines.size).toInt()
                            piece.lines.getOrNull(index)?.let { onTap(it) }
                        }
                    }
                    DiffCodeBlock(piece, colors, Modifier.fillMaxWidth().then(taps))
                    comments.on(row.parsed.lines[piece.lines.last().id])
                        .forEach { ReviewCommentCard(it, onEdit) }
                }
            }
        }
    }
}
