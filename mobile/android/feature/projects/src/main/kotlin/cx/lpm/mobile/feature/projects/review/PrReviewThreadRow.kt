package cx.lpm.mobile.feature.projects.review

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ReviewThread
import cx.lpm.mobile.core.model.ReviewThreadWork
import cx.lpm.mobile.feature.projects.R

/**
 * One open review comment, as the desktop's PR card shows it (iOS `PrReviewThreadRow`):
 * who said what where, its replies, and answering or resolving it on GitHub.
 */
@Composable
internal fun PrReviewThreadRow(
    thread: ReviewThread,
    busy: ReviewThreadWork?,
    onOpen: () -> Unit,
    onReply: () -> Unit,
    onResolve: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val first = thread.comments.first()
    ListRow(modifier) {
        Column(
            Modifier.padding(vertical = 2.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.Bottom
            ) {
                Text(
                    first.author,
                    style = type.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
                if (thread.path.isNotEmpty()) {
                    Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
                        Text(
                            thread.place,
                            style = type.caption1.copy(fontFamily = FontFamily.Monospace),
                            color = colors.secondaryLabel,
                            maxLines = 1,
                            overflow = TextOverflow.StartEllipsis,
                            modifier = Modifier.clickable(
                                role = Role.Button,
                                onClickLabel = stringResource(R.string.review_thread_open_file),
                                onClick = onOpen
                            )
                        )
                    }
                }
            }
            if (thread.outdated) {
                Text(
                    stringResource(R.string.review_thread_outdated),
                    style = type.caption1,
                    color = colors.secondaryLabel
                )
            }
            PrCommentText(
                AnnotatedString(first.body),
                author = first.author,
                lines = 4,
                style = type.callout,
                color = colors.label
            )
            val author = SpanStyle(fontWeight = FontWeight.SemiBold, color = colors.label)
            thread.comments.drop(1).forEach { reply ->
                PrCommentText(
                    buildAnnotatedString {
                        withStyle(author) { append(reply.author) }
                        append(" ")
                        append(reply.body)
                    },
                    author = reply.author,
                    lines = 3,
                    style = type.footnote,
                    color = colors.secondaryLabel,
                    modifier = Modifier
                        .drawBehind {
                            drawRoundRect(
                                color = colors.separator,
                                size = Size(2.dp.toPx(), size.height),
                                cornerRadius = CornerRadius(1.dp.toPx())
                            )
                        }
                        .padding(start = 10.dp)
                )
            }
            Row(
                Modifier.padding(top = 2.dp),
                horizontalArrangement = Arrangement.spacedBy(20.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                ThreadAction(R.string.review_thread_reply, busy, ReviewThreadWork.REPLY, onReply)
                ThreadAction(
                    R.string.review_thread_resolve,
                    busy,
                    ReviewThreadWork.RESOLVE,
                    onResolve
                )
            }
        }
    }
}

/** "Reply" or "Resolve", led by a spinner while the Mac works on it. */
@Composable
private fun ThreadAction(
    @StringRes label: Int,
    busy: ReviewThreadWork?,
    work: ReviewThreadWork,
    onClick: () -> Unit
) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (busy == work) ActivityIndicator(size = ActivityIndicatorSize.Mini)
        LinkButton(text = stringResource(label), onClick = onClick, enabled = busy == null)
    }
}
