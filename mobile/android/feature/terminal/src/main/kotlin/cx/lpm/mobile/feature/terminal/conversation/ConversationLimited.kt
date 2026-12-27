package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationPlanLimit
import cx.lpm.mobile.core.ui.rememberClockTime
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.terminal.R

private const val TICK_MS = 30_000L

/**
 * A turn a plan's limit stopped (the desktop's ConversationLimited): which limit [text]
 * names, said [at], and when it resets where the [agent] says. Amber, as nothing failed: it
 * goes on once there's room again.
 */
@Composable
internal fun ConversationLimited(
    text: String,
    at: Long?,
    agent: String,
    modifier: Modifier = Modifier,
    actions: @Composable () -> Unit = {}
) {
    val resets = remember(text, at) {
        ConversationPlanLimit.resetsAt(text, at ?: System.currentTimeMillis())
    }
    ConversationFailedCard(
        tone = LpmTheme.colors.orange,
        icon = DesignR.drawable.ic_schedule,
        title = remember(text) { ConversationPlanLimit.title(text) },
        detail = if (resets == null) text else resetDetail(resets, agent),
        modifier = modifier,
        actions = actions
    )
}

@Composable
private fun resetDetail(resets: Long, agent: String): String {
    val now = tickingNow(enabled = resets > System.currentTimeMillis(), periodMs = TICK_MS)
    val words = ConversationPlanLimit.resetWords(resets, rememberClockTime(resets).orEmpty(), now)
    return "$words " + stringResource(R.string.conversation_limited_stopped, agent)
}
