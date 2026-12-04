package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.isLargeText
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationWorkPart
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToLong

// Two lines on a phone, where one would hide most of what the work did.
private const val LINES = 2
private const val LARGE_TEXT_LINES = 4

/**
 * A finished turn's work behind one line, "Worked 4m 12s" and then what it came to a part
 * a kind, each with its icon and spaced apart: "1 agent", "read 3", "edited 5", "ran 2".
 * It opens to its rows below it. The compact chat draws the line plain, as it does steps.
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
    val compact = compactChat()
    var expanded by rememberSaveable(row.id) { mutableStateOf(false) }
    val worked = work.worked?.let {
        stringResource(R.string.conversation_worked, formatDuration(it.roundToLong()))
    } ?: stringResource(R.string.conversation_worked_untimed)
    val parts = work.parts
    val state = stringResource(
        if (expanded) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(ROW_GAP)) {
        Row(
            Modifier
                .then(if (compact) Modifier else Modifier.clip(RoundedCornerShape(10.dp)))
                .clickable(interactionSource = null, indication = null, role = Role.Button) {
                    expanded = !expanded
                }
                .clearAndSetSemantics {
                    val said = listOf(worked) + parts.map { it.text } +
                        listOfNotNull(work.fixedLabel, work.failedLabel)
                    contentDescription = said.joinToString(", ")
                    stateDescription = state
                }
                .fillMaxWidth()
                .then(
                    if (compact) Modifier else Modifier.background(colors.label.copy(alpha = 0.05f))
                )
                .padding(
                    horizontal = if (compact) 0.dp else 10.dp,
                    vertical = if (compact) 3.dp else 7.dp
                )
                .heightIn(min = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val failed = work.failedLabel
            val fixed = work.fixedLabel
            ConversationMark(if (failed != null) MarkTone.Failed else MarkTone.Done)
            // Parts are set apart by an em space, and kept whole with no-break spaces, so
            // the line wraps between parts and never inside one.
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = colors.secondaryLabel)) { append(worked) }
                    withStyle(SpanStyle(color = colors.tertiaryLabel)) {
                        parts.forEach { part ->
                            append("\u2003")
                            appendInlineContent(part.kind.name, part.text)
                            append("\u00A0" + part.text.replace(' ', '\u00A0'))
                        }
                        if (fixed != null) append("\u2003$fixed")
                    }
                    if (failed != null) {
                        append("\u2003")
                        withStyle(SpanStyle(color = colors.red)) { append(failed) }
                    }
                },
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.subheadline,
                maxLines = if (isLargeText()) LARGE_TEXT_LINES else LINES,
                overflow = TextOverflow.Ellipsis,
                inlineContent = remember(colors.tertiaryLabel) { workIcons(colors.tertiaryLabel) }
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
                work.rows.forEachIndexed { at, inner ->
                    key(inner.id) {
                        ConversationRowView(
                            inner,
                            live = live,
                            actions = actions,
                            modifier = Modifier.gapAbove(
                                rowGapAbove(work.rows.getOrNull(at - 1), inner, compact)
                            )
                        )
                    }
                }
            }
        } else if (work.failed.isNotEmpty()) {
            // A step still failed shows while the turn is shut, so a failure never
            // folds into a clean-looking turn.
            ConversationRowView(ConversationRow.Steps(work.failed), live = live, actions = actions)
        }
    }
}

/** The desktop's lucide Bot, FileText, Search, Pencil, SquareTerminal and Ellipsis. */
private fun ConversationWorkPart.Kind.icon(): Int = when (this) {
    ConversationWorkPart.Kind.Agents -> DesignR.drawable.ic_memory
    ConversationWorkPart.Kind.Read -> DesignR.drawable.ic_description
    ConversationWorkPart.Kind.Searched -> DesignR.drawable.ic_search
    ConversationWorkPart.Kind.Edited -> DesignR.drawable.ic_edit
    ConversationWorkPart.Kind.Ran -> DesignR.drawable.ic_terminal
    ConversationWorkPart.Kind.Other -> DesignR.drawable.ic_more_horiz
}

/** Each kind's icon, a letter high, inline in the work line. */
private fun workIcons(tint: Color): Map<String, InlineTextContent> =
    ConversationWorkPart.Kind.entries.associate { kind ->
        kind.name to InlineTextContent(
            Placeholder(1.em, 1.em, PlaceholderVerticalAlign.TextCenter)
        ) {
            Icon(
                painter = painterResource(kind.icon()),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.fillMaxSize()
            )
        }
    }
