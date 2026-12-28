package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TrayAgent
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.model.tokenCount
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToLong

/**
 * One agent on the agents card: its mark and what it was asked; where there's [wide]
 * room its kind when it differs from the rest's, the step it's on or how it ended, and
 * its tokens; then its time. The one whose own chat shows is lit (iOS
 * `ConversationTrayRow`).
 */
@Composable
internal fun ConversationTrayLine(
    agent: TrayAgent,
    current: Boolean,
    wide: Boolean,
    /** The kind most of the agents share, left out of their lines. */
    shared: String?,
    /** Some line has a token count, so each keeps the column. */
    tokens: Boolean,
    onClick: () -> Unit
) {
    val colors = LpmTheme.colors
    val font = LpmTheme.typography.footnote
    val caption = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum")
    val (step, stepColor) = trayStep(agent)
    val spoken = "${agent.name}: $step"
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 28.dp)
            .background(if (current) colors.label.copy(alpha = 0.08f) else Color.Transparent)
            .clickable(role = Role.Button, onClick = onClick)
            .clearAndSetSemantics {
                contentDescription = spoken
                role = Role.Button
                selected = current
            }
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ConversationMark(trayTone(agent.state))
        Text(
            agent.name,
            style = font.copy(fontWeight = if (current) FontWeight.SemiBold else FontWeight.Normal),
            color = colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = !wide)
        )
        if (wide) {
            agent.tool.agent?.kind?.takeIf { it.isNotEmpty() && it != shared }?.let { kind ->
                Text(
                    "· ${kind.replaceFirstChar {
                        it.uppercase()
                    }}",
                    style = font,
                    color = colors.secondaryLabel,
                    maxLines = 1
                )
            }
            Text(
                "· $step",
                Modifier.weight(1f),
                style = if (agent.state == TrayAgent.State.Working) {
                    LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace)
                } else {
                    font
                },
                color = stepColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        } else {
            Spacer(Modifier.width(4.dp))
        }
        val since = agent.at?.takeIf { agent.state == TrayAgent.State.Working }
        if (since != null) {
            ConversationStepClock(since)
        } else {
            trayTime(agent)?.let {
                Text(it, style = caption, color = colors.secondaryLabel, maxLines = 1)
            }
        }
        if (wide && tokens) {
            Text(
                agent.tool.agent?.tokens?.let(::tokenCount).orEmpty(),
                Modifier.width(40.dp),
                style = caption,
                color = colors.secondaryLabel,
                maxLines = 1,
                textAlign = TextAlign.End
            )
        }
    }
}

/** What an agent's line says it's at, and its colour: its newest step, or how it ended. */
@Composable
internal fun trayStep(agent: TrayAgent): Pair<String, Color> {
    val colors = LpmTheme.colors
    val run = agent.tool.agent
    return when (agent.state) {
        TrayAgent.State.Working ->
            run?.now.orEmpty().ifEmpty {
                stringResource(R.string.conversation_agent_line_starting)
            } to
                colors.secondaryLabel

        TrayAgent.State.Back -> run?.steps?.let {
            stringResource(R.string.conversation_agent_line_back_steps, agentSteps(it))
        }.orEmpty().ifEmpty { stringResource(R.string.conversation_agent_line_back) } to
            colors.secondaryLabel

        TrayAgent.State.Stopped -> run?.steps?.let {
            stringResource(R.string.conversation_agent_line_stopped_steps, agentSteps(it))
        }.orEmpty().ifEmpty { stringResource(R.string.conversation_mark_stopped) } to
            colors.secondaryLabel

        TrayAgent.State.Failed -> agent.tool.note.takeIf { it.isNotEmpty() }?.let {
            stringResource(R.string.conversation_agent_line_failed_note, it)
        }.orEmpty().ifEmpty { stringResource(R.string.conversation_agent_line_failed) } to
            colors.red
    }
}

/** An agent's state as a step's mark. */
internal fun trayTone(state: TrayAgent.State): MarkTone = when (state) {
    TrayAgent.State.Working -> MarkTone.Running
    TrayAgent.State.Back -> MarkTone.Done
    TrayAgent.State.Failed -> MarkTone.Failed
    TrayAgent.State.Stopped -> MarkTone.Stopped
}

/** How long an agent that's over took. */
internal fun trayTook(agent: TrayAgent): String? =
    agent.tool.agent?.took?.let { formatDuration(it.roundToLong()) }

/** An agent's time when it isn't counting up: "Running" with no start, else what it took. */
@Composable
private fun trayTime(agent: TrayAgent): String? = if (agent.state == TrayAgent.State.Working) {
    stringResource(R.string.conversation_mark_running)
} else {
    trayTook(agent)
}
