package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.TrayAgent
import cx.lpm.mobile.feature.terminal.R

/**
 * The agents card folded to one line: whose chat shows, main or an agent, how many work
 * and are back, a mark for every agent and the time since the first was sent. A tap
 * unfolds it (iOS `ConversationTrayFolded`).
 */
@Composable
internal fun ConversationTrayFolded(
    agents: List<TrayAgent>,
    /** The agent whose own chat shows, or null for main. */
    open: TrayAgent?,
    tally: String,
    onUnfold: () -> Unit
) {
    val colors = LpmTheme.colors
    val font = LpmTheme.typography.footnote
    val spoken = stringResource(R.string.conversation_agents_unfold, tally)
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 32.dp)
            .clickable(role = Role.Button, onClick = onUnfold)
            .clearAndSetSemantics {
                contentDescription = spoken
                role = Role.Button
            }
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (open != null) {
            ConversationMark(trayTone(open.state))
        } else {
            Text(
                "●",
                Modifier.width(12.dp),
                style = font.copy(fontSize = 9.sp),
                color = colors.secondaryLabel,
                textAlign = TextAlign.Center
            )
        }
        Text(
            open?.name ?: stringResource(R.string.conversation_agents_main),
            Modifier.weight(1f, fill = false),
            style = font.copy(fontWeight = FontWeight.SemiBold),
            color = colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            stringResource(R.string.conversation_agents_tally, tally),
            style = font,
            color = colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
            for (agent in agents) ConversationMark(trayTone(agent.state))
        }
        Spacer(Modifier.weight(1f))
        ConversationAgentsTray.since(agents)?.let { ConversationStepClock(it) }
        Icon(
            painter = painterResource(DesignR.drawable.ic_chevron_right),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(14.dp)
        )
    }
}

/** "2 working, 1 back". */
@Composable
internal fun trayTally(agents: List<TrayAgent>): String = listOf(
    TrayAgent.State.Working to R.plurals.conversation_agents_working,
    TrayAgent.State.Back to R.plurals.conversation_agents_back,
    TrayAgent.State.Failed to R.plurals.conversation_agents_failed,
    TrayAgent.State.Stopped to R.plurals.conversation_agents_stopped
).mapNotNull { (state, words) ->
    agents.count {
        it.state == state
    }.takeIf { it > 0 }?.let { pluralStringResource(words, it, it) }
}.joinToString(", ")
