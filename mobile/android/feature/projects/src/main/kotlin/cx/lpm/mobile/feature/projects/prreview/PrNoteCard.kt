package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrLineNote
import cx.lpm.mobile.feature.projects.R

/** Your note under the line it's on, waiting to go with the review (iOS `PrNoteCard`). */
@Composable
internal fun PrNoteCard(note: PrLineNote, onEdit: () -> Unit) {
    val colors = LpmTheme.colors
    val shape = RoundedCornerShape(10.dp)
    val spoken = stringResource(R.string.pr_note_spoken, note.line, note.body)
    val hint = stringResource(R.string.pr_note_hint)
    Column(
        Modifier
            .fillMaxWidth()
            .padding(start = 36.dp, end = 10.dp, top = 4.dp, bottom = 4.dp)
            .background(colors.orange.copy(alpha = 0.1f), shape)
            .border(1.dp, colors.orange.copy(alpha = 0.35f), shape)
            .clickableNoIndication(onClick = onEdit, onClickLabel = hint)
            .clearAndSetSemantics { contentDescription = spoken }
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Text(
            stringResource(R.string.pr_your_note),
            style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.SemiBold),
            color = colors.orange
        )
        Text(note.body, style = LpmTheme.typography.subheadline, color = colors.label)
    }
}
