package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PinnableMessage
import cx.lpm.mobile.feature.terminal.R

/**
 * Behind a message, its pin [aside] to its left, [top] down so it's level with its first
 * line, and the tint over it for a moment when a pin leads to it.
 */
@Composable
internal fun BoxScope.ConversationPinMark(
    message: PinnableMessage?,
    top: Dp = 5.dp,
    aside: Dp = 14.dp
) {
    val pinning = LocalPinning.current ?: return
    if (message == null) return
    pinning.arrived?.takeIf { it.id in message.ids }?.let { key(it) { PinArrival() } }
    pinning.held(message)?.let { held ->
        Box(Modifier.matchParentSize().onGloballyPositioned { pinning.place(held, it) }) {
            Icon(
                painterResource(DesignR.drawable.ic_keep_fill),
                contentDescription = stringResource(R.string.conversation_pinned),
                tint = LpmTheme.colors.tint,
                modifier = Modifier.offset(x = -aside, y = top).size(12.dp)
            )
        }
    }
}

/** The tint a message arrives under, which fades away. */
@Composable
private fun BoxScope.PinArrival() {
    val accent = LpmTheme.colors.tint
    val strength = remember { Animatable(0.18f) }
    LaunchedEffect(strength) {
        strength.animateTo(0f, tween(durationMillis = 1200, delayMillis = 700))
    }
    Box(
        Modifier.matchParentSize().drawBehind {
            val (x, y) = 8.dp.toPx() to 6.dp.toPx()
            drawRoundRect(
                accent.copy(alpha = strength.value),
                topLeft = Offset(-x, -y),
                size = Size(size.width + x * 2, size.height + y * 2),
                cornerRadius = CornerRadius(12.dp.toPx())
            )
        }
    )
}
