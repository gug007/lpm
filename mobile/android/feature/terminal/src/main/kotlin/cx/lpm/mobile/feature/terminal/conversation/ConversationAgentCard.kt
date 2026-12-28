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
import androidx.compose.foundation.shape.RoundedCornerShape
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
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.agentState
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.terminal.R

private const val REPORT_LINES = 3

/**
 * A subagent's call: what it was sent to do, how it went, and the start of its report,
 * opening to the same detail a step's line opens to. While the list over the composer
 * shows it, only what it was sent to do and a word for how it stands.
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
    val listed = item.id in LocalListedAgents.current
    var unfolded by rememberSaveable { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    val title = tool.subject.ifEmpty { tool.verb }
    val tone = MarkTone.of(tool.agentState, running = ConversationAgentsTray.working(tool, live))
    val fold = if (listed) {
        CardFold(
            open = unfolded,
            onToggle = { unfolded = !unfolded },
            onLongClick = { menuOpen = true }
        )
    } else {
        null
    }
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
        ) {
            ConversationCardHeading(
                icon = painterResource(DesignR.drawable.ic_memory),
                title = AnnotatedString(title, SpanStyle(fontWeight = FontWeight.SemiBold)),
                status = fold?.let { stringResource(tone.word).lowercase() },
                fold = fold
            )
            if (fold?.open != false) {
                Details(
                    row,
                    tone,
                    actions,
                    Modifier.padding(start = 12.dp, end = 12.dp, bottom = 10.dp)
                )
            }
        }
        ConversationStepMenu(
            expanded = menuOpen,
            onDismiss = { menuOpen = false },
            item = item,
            tool = tool,
            spoken = listOf(title, tool.note).filter { it.isNotEmpty() }.joinToString(", "),
            actions = actions
        )
    }
}

/** How it's going, what it found and the ways further in, under what it was sent to do. */
@Composable
private fun Details(
    row: ConversationRow.Agent,
    tone: MarkTone,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val item = row.item
    val tool = row.tool
    val colors = LpmTheme.colors
    var expanded by rememberSaveable { mutableStateOf(false) }
    val toggle = rememberReaderToggle()
    val report = remember(row.run.report) { markdownPlainText(row.run.report).trim() }
    if (expanded) LaunchedEffect(item.id, tool.state) { actions.onLoadDetail(item) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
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
        Row(
            Modifier.heightIn(min = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            LinkButton(
                text = stringResource(link(expanded, report = report.isNotEmpty())),
                onClick = { toggle.flip(expanded) { expanded = it } },
                modifier = toggle.place,
                color = colors.blue,
                textStyle = LpmTheme.typography.caption1
            )
            actions.onOpenAgent?.takeIf { row.run.hasChat }?.let { open ->
                LinkButton(
                    text = stringResource(R.string.conversation_open_agent),
                    onClick = { open(item.id) },
                    color = colors.blue,
                    textStyle = LpmTheme.typography.caption1
                )
            }
        }
        if (expanded) {
            ConversationToolDetail(
                actions.detail(item),
                tool.path,
                actions.onOpenPath,
                report = row.run.report,
                rest = actions.rememberRest(item)
            )
        }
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
    val tool = row.tool
    val now = tickingNow(enabled = tone == MarkTone.Running && row.item.at != null)
    val meta = agentMeta(row.run, agentTime(row, tone, now))
    val red = LpmTheme.colors.red
    return buildAnnotatedString {
        append(meta)
        if (tool.state == ConversationTool.State.Failed && tool.note.isNotEmpty()) {
            withStyle(SpanStyle(color = red)) { append(" · ${tool.note}") }
        }
    }
}
