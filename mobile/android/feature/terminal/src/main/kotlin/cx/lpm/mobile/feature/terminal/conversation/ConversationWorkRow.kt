package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.isLargeText
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToLong

private const val LARGE_TEXT_LINES = 3

/**
 * A finished turn's work behind one line, "Worked 4m 12s · 14 steps, edited 3 files",
 * opening to its rows below it.
 */
@Composable
internal fun ConversationWorkRow(
    row: ConversationRow.Work,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val work = row.work
    val colors = LpmTheme.colors
    var expanded by rememberSaveable(row.id) { mutableStateOf(false) }
    val worked = work.worked?.let {
        stringResource(R.string.conversation_worked, formatDuration(it.roundToLong()))
    } ?: stringResource(R.string.conversation_worked_untimed)
    val label = work.label
    val state = stringResource(
        if (expanded) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(ROW_GAP)) {
        Row(
            Modifier
                .clip(RoundedCornerShape(10.dp))
                .clickable(interactionSource = null, indication = null, role = Role.Button) {
                    expanded = !expanded
                }
                .clearAndSetSemantics {
                    contentDescription =
                        listOfNotNull(worked, label, work.fixedLabel, work.failedLabel)
                            .joinToString(", ")
                    stateDescription = state
                }
                .fillMaxWidth()
                .background(colors.label.copy(alpha = 0.05f))
                .padding(horizontal = 10.dp, vertical = 7.dp)
                .heightIn(min = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val failed = work.failedLabel
            val fixed = work.fixedLabel
            ConversationMark(if (failed != null) MarkTone.Failed else MarkTone.Done)
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = colors.secondaryLabel)) { append(worked) }
                    withStyle(SpanStyle(color = colors.tertiaryLabel)) {
                        append(" · $label")
                        if (fixed != null) append(", $fixed")
                        if (failed != null) append(", ")
                    }
                    if (failed != null) withStyle(SpanStyle(color = colors.red)) { append(failed) }
                },
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.subheadline,
                maxLines = if (isLargeText()) LARGE_TEXT_LINES else 1,
                overflow = TextOverflow.Ellipsis
            )
            DisclosureChevron(Modifier.rotate(if (expanded) 90f else 0f))
        }
        if (expanded) {
            val rule = colors.label.copy(alpha = 0.09f)
            Column(
                Modifier
                    .padding(start = 6.dp)
                    .drawBehind { drawRect(rule, size = Size(1.dp.toPx(), size.height)) }
                    .padding(start = 12.dp),
                verticalArrangement = Arrangement.spacedBy(ROW_GAP)
            ) {
                work.rows.forEach { inner ->
                    key(inner.id) { ConversationRowView(inner, live = live, actions = actions) }
                }
            }
        } else if (work.failed.isNotEmpty()) {
            // A step still failed shows while the turn is shut, so a failure never
            // folds into a clean-looking turn.
            ConversationRowView(ConversationRow.Steps(work.failed), live = live, actions = actions)
        }
    }
}
