package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import cx.lpm.mobile.core.model.ConversationHeld
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.WorkingActivity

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
            val at = if (heldUp ==
                ConversationHeld.Compact
            ) {
                WorkingActivity.Compacting
            } else {
                activity
            }
            ConversationWorkingLine(agent, at, modifier, tokens)
        }
        return
    }
    ConversationPausedLine(agent.provider, pause, modifier)
}
