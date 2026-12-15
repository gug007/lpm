package cx.lpm.mobile.feature.projects.review

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrDiscussion
import cx.lpm.mobile.feature.projects.R

/** One verdict, line comment or reply: who, what and where, then what they wrote. */
@Composable
internal fun PrNoteRow(note: PrDiscussion.Note) {
    val colors = LpmTheme.colors
    ListRow(modifier = Modifier.semantics(mergeDescendants = true) {}) {
        Column(
            Modifier.padding(vertical = 2.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.Bottom
            ) {
                Text(
                    note.author,
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
                val verdict = verdictText(note.state)
                val place = note.place
                if (note.kind == PrDiscussion.Note.Kind.REVIEW && verdict != null) {
                    Text(
                        verdict,
                        style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.Medium),
                        color = when (note.state) {
                            "CHANGES_REQUESTED" -> colors.orange
                            "APPROVED" -> colors.green
                            else -> colors.secondaryLabel
                        }
                    )
                } else if (place != null) {
                    Text(
                        place,
                        style = LpmTheme.typography.caption1.copy(
                            fontFamily = FontFamily.Monospace
                        ),
                        color = colors.secondaryLabel,
                        maxLines = 1,
                        overflow = TextOverflow.StartEllipsis
                    )
                }
            }
            if (note.body.isNotEmpty()) {
                SelectionContainer {
                    Text(note.body, style = LpmTheme.typography.callout, color = colors.label)
                }
            }
        }
    }
}

/** "requested changes", "approved"; a state it doesn't know reads as the Mac sent it. */
@Composable
private fun verdictText(state: String): String? = when (state) {
    "APPROVED" -> stringResource(R.string.review_verdict_approved)
    "CHANGES_REQUESTED" -> stringResource(R.string.review_verdict_changes)
    "COMMENTED" -> stringResource(R.string.review_verdict_commented)
    "DISMISSED" -> stringResource(R.string.review_verdict_dismissed)
    else -> state.lowercase().ifEmpty { null }
}
