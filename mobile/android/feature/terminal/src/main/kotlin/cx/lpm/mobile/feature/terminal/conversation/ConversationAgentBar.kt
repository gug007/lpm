package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.TrayAgent
import cx.lpm.mobile.core.model.agentState
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.terminal.R

/**
 * Over an agent's own chat: back to main, the agent's name and "Explore agent · 3m 5s ·
 * 31 steps", the time counting up while it works.
 */
@Composable
internal fun ConversationAgentBar(agent: TrayAgent, onBack: () -> Unit) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val working = agent.state == TrayAgent.State.Working
    val now = tickingNow(enabled = working && agent.at != null)
    val time = when {
        working -> agent.at?.let { formatDuration(maxOf(0L, (now - it) / 1000)) }
            ?: stringResource(MarkTone.Running.word)

        agent.tool.agentState == ConversationTool.State.Running ->
            stringResource(MarkTone.Stopped.word)

        else -> trayTook(agent)
    }
    val meta = agentMeta(agent.tool.agent, time)
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        val back = stringResource(R.string.conversation_agent_back_main)
        Row(
            Modifier
                .background(colors.label.copy(alpha = 0.08f), CircleShape)
                .clickable(role = Role.Button, onClick = onBack)
                .semantics { contentDescription = back }
                .heightIn(min = 30.dp)
                .padding(horizontal = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_chevron_left),
                contentDescription = null,
                tint = colors.label,
                modifier = Modifier.size(15.dp)
            )
            Text(
                stringResource(R.string.conversation_agents_main),
                style = typography.footnote.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
        }
        Column(Modifier.weight(1f)) {
            Text(
                agent.name,
                style = typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(meta, style = typography.caption1, color = colors.secondaryLabel, maxLines = 1)
        }
    }
}
