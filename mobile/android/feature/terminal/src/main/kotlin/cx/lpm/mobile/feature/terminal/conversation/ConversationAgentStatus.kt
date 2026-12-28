package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.TrayAgent
import cx.lpm.mobile.feature.terminal.R

/** At the foot of an agent's own chat: what it's at while it works, or how it ended. */
@Composable
internal fun ConversationAgentStatus(
    agent: TrayAgent,
    main: String,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.subheadline
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        when (agent.state) {
            TrayAgent.State.Working -> {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
                Text(
                    stringResource(R.string.conversation_agent_status_working),
                    style = style.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
                agent.tool.agent?.now?.takeIf { it.isNotEmpty() }?.let { now ->
                    Text(
                        now,
                        style = LpmTheme.typography.footnote.copy(
                            fontFamily = FontFamily.Monospace
                        ),
                        color = colors.secondaryLabel,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            TrayAgent.State.Back -> {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_check),
                    contentDescription = null,
                    tint = colors.green,
                    modifier = Modifier.size(16.dp)
                )
                Text(backLine(agent, main), style = style, color = colors.green)
            }

            TrayAgent.State.Failed -> {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_close),
                    contentDescription = null,
                    tint = colors.red,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    agent.tool.note.takeIf { it.isNotEmpty() }
                        ?.let { stringResource(R.string.conversation_agent_status_failed_note, it) }
                        ?: stringResource(R.string.conversation_agent_status_failed),
                    style = style,
                    color = colors.red
                )
            }

            TrayAgent.State.Stopped -> {
                val (stopped, color) = trayStep(agent)
                Icon(
                    painter = painterResource(DesignR.drawable.ic_remove),
                    contentDescription = null,
                    tint = color,
                    modifier = Modifier.size(16.dp)
                )
                Text(stopped, style = style, color = color)
            }
        }
    }
}

/** "Back after 3m 5s · 31 steps · its report went to Claude". */
@Composable
private fun backLine(agent: TrayAgent, main: String): String = listOfNotNull(
    trayTook(agent)?.let { stringResource(R.string.conversation_agent_status_back_after, it) }
        ?: stringResource(R.string.conversation_agent_status_back),
    agent.tool.agent?.steps?.let { agentSteps(it) },
    stringResource(R.string.conversation_agent_status_report, main)
        .takeIf { ConversationAgentsTray.hasReported(agent.tool) }
).joinToString(" · ")
