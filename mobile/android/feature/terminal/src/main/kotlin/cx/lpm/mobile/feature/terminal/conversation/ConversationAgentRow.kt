package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationAgentRun
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.agentState
import cx.lpm.mobile.core.model.firstSentence
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.feature.terminal.R
import java.text.NumberFormat
import kotlin.math.roundToLong

/**
 * One subagent among those sent off together: what it was asked, its kind, and while it
 * works the step it's on, once it's back how many it took and the first thing it found
 * under that, with its time at the end, as of [now]. It opens to what it was asked and all
 * it found.
 */
@Composable
internal fun ConversationAgentRow(
    agent: ConversationRow.Agent,
    live: Boolean,
    now: Long,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val item = agent.item
    val tool = agent.tool
    val run = agent.run
    val colors = LpmTheme.colors
    var expanded by rememberSaveable { mutableStateOf(false) }
    val toggle = rememberReaderToggle()
    val tone = MarkTone.of(tool.agentState, running = ConversationAgentsTray.working(tool, live))
    val subject = tool.subject.ifEmpty { tool.verb }
    val kind = run.kind.takeIf { it.isNotEmpty() }?.replaceFirstChar { it.uppercase() }
    // The step it's on while it works, else how many it took.
    val doing = if (tone == MarkTone.Running) {
        run.now.ifEmpty { null }
    } else {
        run.steps?.let { agentSteps(it) }
    }
    val failedNote = tool.note.takeIf {
        tool.state == ConversationTool.State.Failed && it.isNotEmpty()
    }
    val time = agentTime(agent, tone, now)
    val lines = stepLineLimit()
    val found = remember(run.report, tone) {
        if (tone == MarkTone.Running) "" else firstSentence(run.report)
    }
    if (expanded) LaunchedEffect(item.id, tool.state) { actions.onLoadDetail(item) }
    StepBox(nested = false, failed = tool.state == ConversationTool.State.Failed, modifier) {
        StepLine(
            expanded = expanded,
            spoken = listOfNotNull(
                subject,
                kind,
                doing,
                failedNote,
                time,
                found.takeIf { it.isNotEmpty() && !expanded }
            ).joinToString(", "),
            onClick = { expanded = !expanded },
            onLongClick = null,
            tone = tone,
            trailing = {
                if (time != null) {
                    Text(
                        text = time,
                        style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
                        color = colors.tertiaryLabel,
                        maxLines = 1
                    )
                }
            }
        ) {
            // The subject and the step give way first, so its kind always shows.
            Text(
                text = subject,
                modifier = Modifier.weight(1f, fill = false),
                style = LpmTheme.typography.subheadline,
                color = colors.label,
                maxLines = lines,
                overflow = TextOverflow.Ellipsis
            )
            if (kind != null) {
                Text(
                    text = "· $kind",
                    style = LpmTheme.typography.subheadline,
                    color = colors.secondaryLabel,
                    maxLines = 1
                )
            }
            if (doing != null) {
                val running = tone == MarkTone.Running
                Text(
                    text = "· $doing",
                    modifier = Modifier.widthIn(max = 140.dp),
                    style = if (running) {
                        LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace)
                    } else {
                        LpmTheme.typography.subheadline
                    },
                    color = colors.secondaryLabel,
                    maxLines = lines,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (failedNote != null) {
                Text(
                    text = "· $failedNote",
                    modifier = Modifier.widthIn(max = 140.dp),
                    style = LpmTheme.typography.subheadline,
                    color = colors.red,
                    maxLines = lines,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        if (!expanded && found.isNotEmpty()) {
            Text(
                text = found,
                modifier = Modifier
                    .padding(start = 19.dp)
                    .clearAndSetSemantics {}
                    .then(toggle.place)
                    .clickable(interactionSource = null, indication = null) {
                        toggle(opens = true)
                        expanded = true
                    },
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel,
                maxLines = lines,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (expanded) {
            actions.onOpenAgent?.takeIf { run.hasChat }?.let { open ->
                LinkButton(
                    text = stringResource(R.string.conversation_open_agent),
                    onClick = { open(item.id) },
                    modifier = Modifier.heightIn(min = 24.dp),
                    color = colors.blue,
                    textStyle = LpmTheme.typography.caption1
                )
            }
            ConversationToolDetail(
                actions.detail(item),
                tool.path,
                actions.onOpenPath,
                report = run.report,
                rest = actions.rememberRest(item)
            )
        }
    }
}

/** How long it took, or while it works, how long it has been at it by [now]. */
@Composable
internal fun agentTime(agent: ConversationRow.Agent, tone: MarkTone, now: Long): String? {
    val since = agent.item.at
    return when (tone) {
        MarkTone.Running -> since?.let { formatDuration(maxOf(0L, (now - it) / 1000)) }
            ?: stringResource(tone.word)

        MarkTone.Stopped, MarkTone.Waiting -> stringResource(tone.word)

        MarkTone.Done, MarkTone.Failed, MarkTone.Retried ->
            agent.run.took?.let { formatDuration(it.roundToLong()) }
    }
}

/** "Explore agent · 3m 5s · 31 steps", "Workflow · 3m 5s", with the time [agentTime] gives. */
@Composable
internal fun agentMeta(run: ConversationAgentRun?, time: String?): String {
    val kind = run?.kind.orEmpty().replaceFirstChar { it.uppercase() }
    return listOfNotNull(
        when {
            run?.kind == ConversationAgentRun.WORKFLOW -> stringResource(
                R.string.conversation_workflow
            )

            kind.isEmpty() -> stringResource(R.string.conversation_agent)

            else -> stringResource(R.string.conversation_agent_kind, kind)
        },
        time,
        run?.steps?.let { agentSteps(it) }
    ).joinToString(" · ")
}

/** "31 steps". */
@Composable
internal fun agentSteps(steps: Int): String = pluralStringResource(
    R.plurals.conversation_agent_steps,
    steps,
    NumberFormat.getIntegerInstance().format(steps)
)
