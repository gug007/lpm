package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentPause
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.WorkingActivity
import cx.lpm.mobile.core.ui.AgentToneText

/**
 * The agent at work, at the end of the list: on what, or what holds it up ([heldUp]) when
 * it only tries its request again.
 */
@Composable
internal fun ConversationStatus(
    agent: ProjectAgentRow,
    activity: WorkingActivity?,
    tokens: Long?,
    heldUp: ConversationHeld?,
    modifier: Modifier = Modifier
) {
    val pause = agent.pause
    if (pause == null) {
        if (heldUp is ConversationHeld.Retry) {
            ConversationRetryingLine(agent.provider, heldUp, modifier)
        } else {
            ConversationWorkingLine(agent, activity, modifier, tokens)
        }
        return
    }
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ConversationWorkingMark(agent.provider, breathing = false)
        AgentToneText(
            text = "${AgentPause.LABEL} · ${pause.shellsLabel}",
            state = agent.state,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
            paused = true
        )
    }
}
