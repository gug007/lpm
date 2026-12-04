package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationEditsSum
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

/**
 * Edits made one after another in a finished turn, as one line: "Edited 5 files" +24 −2.
 * The turn's end lists the files; this opens to the edits. [aside] ends the line, a control
 * of its own.
 */
@Composable
internal fun ConversationEdits(
    items: List<ConversationItem>,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    aside: (@Composable () -> Unit)? = null
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val sum = remember(items) { ConversationEditsSum.of(items) }
    val changed = sum.added > 0 || sum.removed > 0
    val spoken = if (changed) {
        sum.label + ", " +
            stringResource(R.string.conversation_changes, "${sum.added}", "${sum.removed}")
    } else {
        sum.label
    }
    StepBox(nested = false, failed = false, modifier = modifier) {
        StepLine(
            expanded = expanded,
            spoken = spoken,
            onClick = { expanded = !expanded },
            onLongClick = null,
            tone = MarkTone.Done,
            aside = aside
        ) {
            Text(
                text = sum.label,
                modifier = Modifier.weight(1f, fill = false),
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.secondaryLabel,
                maxLines = stepLineLimit(),
                overflow = TextOverflow.Ellipsis
            )
            if (changed) DiffStat(sum.added, sum.removed)
        }
        if (expanded) {
            items.forEach { item ->
                val tool = item.tool ?: return@forEach
                ConversationToolRow(item, tool, live, actions, nested = true)
            }
        }
    }
}
