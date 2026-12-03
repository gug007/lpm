package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.terminal.R
import java.text.NumberFormat
import kotlin.math.roundToLong

private const val REPORT_LINES = 3

/**
 * A subagent's call: what it was sent to do, how it went, and the start of its report,
 * opening to the same detail a step's line opens to.
 */
@Composable
internal fun ConversationAgentCard(
    row: ConversationRow.Agent,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val item = row.item
    val tool = row.tool
    val colors = LpmTheme.colors
    var expanded by rememberSaveable { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    val title = tool.subject.ifEmpty { tool.verb }
    val report = remember(row.run.report) { markdownPlainText(row.run.report).trim() }
    val tone = MarkTone.of(tool.state, running = live && tool.isRunning)
    if (expanded) LaunchedEffect(item.id, tool.state) { actions.onLoadDetail(item) }
    Box(modifier) {
        Column(
            Modifier
                .fillMaxWidth()
                .background(colors.label.copy(alpha = 0.05f), RoundedCornerShape(12.dp))
                .pointerInput(Unit) { detectTapGestures(onLongPress = { menuOpen = true }) }
                .semantics {
                    onLongClick {
                        menuOpen = true
                        true
                    }
                }
                .padding(vertical = 10.dp, horizontal = 12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(7.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_memory),
                    contentDescription = null,
                    tint = colors.secondaryLabel,
                    modifier = Modifier.size(18.dp)
                )
                Text(
                    text = title,
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                ConversationMark(tone)
                Text(
                    text = meta(row, tone),
                    style = LpmTheme.typography.caption1,
                    color = colors.tertiaryLabel
                )
            }
            if (tone == MarkTone.Running && row.run.now.isNotEmpty()) {
                Text(
                    text = row.run.now,
                    style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (report.isNotEmpty()) {
                Text(
                    text = report,
                    style = LpmTheme.typography.footnote,
                    color = colors.secondaryLabel,
                    maxLines = REPORT_LINES,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Box(Modifier.heightIn(min = 24.dp), contentAlignment = Alignment.CenterStart) {
                LinkButton(
                    text = stringResource(link(expanded, report = report.isNotEmpty())),
                    onClick = { expanded = !expanded },
                    color = colors.blue,
                    textStyle = LpmTheme.typography.caption1
                )
            }
            if (expanded) {
                ConversationToolDetail(actions.detail(item), tool.path, actions.onOpenPath)
            }
        }
        ConversationStepMenu(
            expanded = menuOpen,
            onDismiss = { menuOpen = false },
            tool = tool,
            spoken = listOf(title, tool.note).filter { it.isNotEmpty() }.joinToString(", "),
            detail = actions.detail(item),
            onOpenPath = actions.onOpenPath
        )
    }
}

private fun link(expanded: Boolean, report: Boolean): Int = when {
    !expanded && report -> R.string.conversation_show_report
    !expanded -> R.string.conversation_show_details
    report -> R.string.conversation_hide_report
    else -> R.string.conversation_hide_details
}

/**
 * "Explore agent · 3m 5s · 31 steps", and why it failed in red. While it works, the time
 * counts up from when it was sent off.
 */
@Composable
private fun meta(row: ConversationRow.Agent, tone: MarkTone): AnnotatedString {
    val run = row.run
    val tool = row.tool
    val since = row.item.at.takeIf { tone == MarkTone.Running }
    val now = tickingNow(enabled = since != null)
    val kind = run.kind.replaceFirstChar { it.uppercase() }
    val took = run.took
    val steps = run.steps
    val parts = listOfNotNull(
        if (kind.isEmpty()) {
            stringResource(R.string.conversation_agent)
        } else {
            stringResource(R.string.conversation_agent_kind, kind)
        },
        when {
            since != null -> formatDuration(maxOf(0L, (now - since) / 1000))
            tone == MarkTone.Running || tone == MarkTone.Stopped -> stringResource(tone.word)
            took != null -> formatDuration(took.roundToLong())
            else -> null
        },
        steps?.let {
            pluralStringResource(
                R.plurals.conversation_agent_steps,
                it,
                NumberFormat.getIntegerInstance().format(it)
            )
        }
    )
    val red = LpmTheme.colors.red
    return buildAnnotatedString {
        append(parts.joinToString(" · "))
        if (tool.state == ConversationTool.State.Failed && tool.note.isNotEmpty()) {
            withStyle(SpanStyle(color = red)) { append(" · ${tool.note}") }
        }
    }
}
