package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationAsk
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.feature.terminal.R

/**
 * What the question card over the composer asks about: the [step] waiting on its answer,
 * null while no card asks about one, and when each step was let go on.
 */
@Immutable
internal data class AskedStep(
    val step: String? = null,
    val answeredAt: Map<String, Long> = emptyMap()
)

/** Only rows still running read it, so an answer leaves the others as they are. */
internal val LocalAskedStep = compositionLocalOf { AskedStep() }

private val NoneAsked = AskedStep()

/** What the card asks, for a step that can still be waiting on it. */
@Composable
internal fun askedStep(running: Boolean): AskedStep =
    if (running) LocalAskedStep.current else NoneAsked

/** When a running command began, as far as anything tells. */
internal fun AskedStep.since(item: ConversationItem, tool: ConversationTool): Long? =
    tool.began ?: answeredAt[item.id] ?: item.at

/** The step the question on the agent's terminal asks to approve. */
@Composable
internal fun rememberAskedStep(state: ConversationUiState): ConversationItem? {
    val dialog = state.ask?.read?.dialog?.takeIf { state.agent != null && state.needsYou }
    return remember(state.items, dialog) {
        dialog?.let { ConversationAsk.stepAsked(ConversationAsk.askedSteps(state.items), it) }
    }
}

/** Tells the rows which [step] the card asks about, until the card goes. */
@Composable
internal fun AskedStepWatch(step: String?, actions: ConversationActions) {
    val latest by rememberUpdatedState(actions)
    LaunchedEffect(step) { latest.onAsked(step) }
    DisposableEffect(Unit) { onDispose { latest.onAskGone() } }
}

/** "Running npm test · 12s": its clock right after its name. */
@Composable
internal fun ConversationStepRunning(since: Long) {
    Row {
        Text(
            text = "· ",
            modifier = Modifier.clearAndSetSemantics {},
            style = LpmTheme.typography.footnote,
            color = LpmTheme.colors.secondaryLabel
        )
        ConversationStepClock(since)
    }
}

/** How long a command ran, at the end of its line. */
@Composable
internal fun ConversationStepTook(seconds: Long) {
    Text(
        text = formatDuration(seconds),
        style = LpmTheme.typography.footnote.copy(fontFeatureSettings = "tnum"),
        color = LpmTheme.colors.tertiaryLabel,
        maxLines = 1
    )
}

/** Its end of a folded line that holds the step the card asks about. */
@Composable
internal fun ConversationStepsWaiting() {
    Text(
        text = "· ${stringResource(R.string.conversation_mark_waiting)}",
        style = LpmTheme.typography.subheadline,
        color = LpmTheme.colors.orange,
        maxLines = 1
    )
}
