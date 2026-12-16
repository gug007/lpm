package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.model.PinnableMessage
import cx.lpm.mobile.feature.terminal.R

/** Pin or Unpin in a message's menu; nothing where pins can't be kept. */
@Composable
internal fun ConversationPinMenuItem(message: PinnableMessage?) {
    val pinning = LocalPinning.current?.takeIf { it.pinned != null } ?: return
    if (message == null) return
    val pinned = pinning.held(message) != null
    ContextMenuItem(
        title = stringResource(
            if (pinned) R.string.conversation_unpin else R.string.conversation_pin
        ),
        onClick = { pinning.toggle(message) },
        icon = painterResource(
            if (pinned) DesignR.drawable.ic_keep_off else DesignR.drawable.ic_keep
        )
    )
}
