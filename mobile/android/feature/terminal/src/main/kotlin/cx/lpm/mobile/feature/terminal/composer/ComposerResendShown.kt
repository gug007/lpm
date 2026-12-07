package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.Constraints
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.conversation.ConversationRewindFailed
import cx.lpm.mobile.feature.terminal.conversation.ConversationRewindPrompt
import cx.lpm.mobile.feature.terminal.conversation.ConversationRewinding

/** What the composer's resend does on screen. */
internal class ComposerResendActions(
    val onRewind: (code: Boolean) -> Unit,
    val onDismissAsk: () -> Unit,
    val onDismissFailure: () -> Unit,
    /** An edit went out after its rewind, as a Send does. */
    val onSent: () -> Unit
)

/**
 * A Send that replaces a sent prompt: the question when files changed since it, the
 * conversation's "Rewinding…" over the composer's top edge while Claude goes back, and
 * why it couldn't.
 */
@Composable
internal fun ComposerResendShown(
    state: ComposerResendState,
    actions: ComposerResendActions,
    modifier: Modifier = Modifier
) {
    val sent by rememberUpdatedState(actions.onSent)
    val sentBefore = remember { state.sent }
    LaunchedEffect(state.sent) { if (state.sent != sentBefore) sent() }
    state.asking?.let { plan ->
        ConversationRewindPrompt(
            plan,
            actions.onRewind,
            actions.onDismissAsk,
            title = R.string.composer_resend_title
        )
    }
    state.failure?.let { ConversationRewindFailed(it, actions.onDismissFailure) }
    if (state.busy) {
        ConversationRewinding(
            modifier
                .fillMaxWidth()
                .wrapContentWidth()
                .layout { measurable, constraints ->
                    val placeable =
                        measurable.measure(constraints.copy(maxHeight = Constraints.Infinity))
                    layout(placeable.width, 0) { placeable.place(0, -placeable.height) }
                }
        )
    }
}
