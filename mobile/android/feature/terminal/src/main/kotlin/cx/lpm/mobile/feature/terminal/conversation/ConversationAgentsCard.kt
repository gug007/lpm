package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.agentState
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.terminal.R

/**
 * Subagents sent off together, on one card: how many and how many still work, then a
 * line each, what it was asked and where it is. A line opens to what it found. While the
 * list over the composer shows them, only the heading, which opens the rest.
 */
@Composable
internal fun ConversationAgentsCard(
    agents: List<ConversationRow.Agent>,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val header = buildAnnotatedString {
        withStyle(SpanStyle(color = colors.label, fontWeight = FontWeight.SemiBold)) {
            append(pluralStringResource(R.plurals.conversation_agents, agents.size, agents.size))
        }
        withStyle(SpanStyle(color = colors.secondaryLabel)) {
            append(" · ")
            append(agentsStatus(agents, live))
        }
    }
    val listed = LocalListedAgents.current
    var unfolded by rememberSaveable { mutableStateOf(false) }
    val fold = if (agents.any { it.item.id in listed }) {
        CardFold(unfolded, onToggle = { unfolded = !unfolded })
    } else {
        null
    }
    // One clock for every line that counts up.
    val now = tickingNow(
        enabled = fold?.open != false && agents.any {
            ConversationAgentsTray.working(it.tool, live) &&
                it.item.at != null
        }
    )
    ConversationGroupCard(
        icon = painterResource(DesignR.drawable.ic_memory),
        title = header,
        rows = agents,
        rowKey = { _, agent -> agent.item.id },
        modifier = modifier,
        fold = fold
    ) { agent -> ConversationAgentRow(agent, live, now, actions) }
}

/**
 * How subagents sent off together stand: how many still work, failed or were stopped
 * ("2 running", "1 failed, 1 stopped"), or "all done".
 */
@Composable
private fun agentsStatus(agents: List<ConversationRow.Agent>, live: Boolean): String {
    val tones = agents.map {
        MarkTone.of(it.tool.agentState, running = ConversationAgentsTray.working(it.tool, live))
    }
    val status = listOf(MarkTone.Running, MarkTone.Failed, MarkTone.Stopped).mapNotNull { tone ->
        val n = tones.count { it == tone }
        if (n > 0) "$n ${stringResource(tone.word).lowercase()}" else null
    }
    return status.joinToString(", ").ifEmpty { stringResource(R.string.conversation_agents_done) }
}
