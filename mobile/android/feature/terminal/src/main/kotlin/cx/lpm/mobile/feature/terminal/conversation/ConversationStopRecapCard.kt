package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationStopRecap
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

private const val SHOWN_NAMES = 3

/**
 * A turn the reader stopped, at the stop: how far its to-dos got, the files it had
 * edited, and the to-do it was about to do. Under the last entry ([next]), with the agent
 * idle, it offers to go on, or to undo the turn's edits from its prompt, or with [undoTurn]
 * where the agent can't rewind. [said]: the stop, as its notice words it. The desktop's
 * ConversationStopRecap.
 */
@Composable
internal fun ConversationStopRecapCard(
    recap: ConversationStopRecap,
    said: String,
    next: Boolean,
    onContinue: () -> Unit,
    onRewind: ((ConversationItem) -> Unit)?,
    modifier: Modifier = Modifier,
    /** Undoing the turn from the files lpm saved before it. */
    undoTurn: @Composable () -> Unit = {}
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    Column(
        modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.05f), RoundedCornerShape(10.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painterResource(DesignR.drawable.ic_stop_fill),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = said,
                style = type.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            recap.todos?.let { todos ->
                RecapLine(DesignR.drawable.ic_check_circle) {
                    Words(
                        pluralStringResource(
                            R.plurals.conversation_recap_todos,
                            todos.total,
                            todos.done,
                            todos.total
                        )
                    )
                }
            }
            recap.changes?.let { changes ->
                RecapLine(DesignR.drawable.ic_edit) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        val count = changes.files.size
                        Words(
                            pluralStringResource(R.plurals.conversation_recap_edited, count, count)
                        )
                        DiffStat(changes.added, changes.removed)
                        Text(
                            text = names(changes),
                            style = type.caption1.copy(fontFamily = FontFamily.Monospace),
                            color = colors.tertiaryLabel,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false)
                        )
                    }
                }
            }
            recap.next?.let { what ->
                val said = stringResource(R.string.conversation_recap_next, what)
                val at = said.lastIndexOf(what).coerceAtLeast(0)
                RecapLine(DesignR.drawable.ic_arrow_forward) {
                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(color = colors.secondaryLabel)) {
                                append(said.substring(0, at))
                            }
                            append(said.substring(at))
                        },
                        style = type.footnote,
                        color = colors.label,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
        if (next) {
            Row(
                Modifier.padding(top = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                CapsuleButton(
                    text = stringResource(R.string.conversation_continue),
                    onClick = onContinue
                )
                val prompt = recap.prompt
                if (onRewind != null && prompt != null && recap.changes != null) {
                    LinkButton(
                        text = stringResource(R.string.conversation_recap_undo),
                        onClick = { onRewind(prompt) },
                        textStyle = type.footnote.copy(fontWeight = FontWeight.SemiBold)
                    )
                } else {
                    undoTurn()
                }
            }
        }
    }
}

/** A line of the recap: its icon, centered on the first line of what it says. */
@Composable
private fun RecapLine(@DrawableRes icon: Int, content: @Composable RowScope.() -> Unit) {
    val line = with(LocalDensity.current) { LpmTheme.typography.footnote.lineHeight.toDp() }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(
            Modifier
                .width(16.dp)
                .height(line)
                .clearAndSetSemantics {},
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painterResource(icon),
                contentDescription = null,
                tint = LpmTheme.colors.tertiaryLabel,
                modifier = Modifier.size(16.dp)
            )
        }
        content()
    }
}

@Composable
private fun Words(text: String) {
    Text(text = text, style = LpmTheme.typography.footnote, color = LpmTheme.colors.secondaryLabel)
}

/** The first few files' names, "and 2 more" after them. */
@Composable
private fun names(changes: ConversationChanges): String {
    val shown = changes.files.take(SHOWN_NAMES).joinToString(", ") { it.name }
    val more = changes.files.size - SHOWN_NAMES
    return if (more >
        0
    ) {
        stringResource(R.string.conversation_recap_more, shown, more.toString())
    } else {
        shown
    }
}
