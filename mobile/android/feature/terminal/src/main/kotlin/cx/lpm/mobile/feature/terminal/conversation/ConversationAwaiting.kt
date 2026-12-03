package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.Shimmer
import cx.lpm.mobile.core.designsystem.component.SkeletonBar
import cx.lpm.mobile.core.ui.AgentMark
import cx.lpm.mobile.core.ui.AgentMarkIcon

private val SHARES = listOf(0.74f, 0.58f, 0.36f)

/**
 * Where the agent's answer to the newest prompt will land, until it writes one (iOS
 * `ConversationAwaiting`).
 */
@Composable
internal fun ConversationAwaiting(modifier: Modifier = Modifier) {
    Shimmer(modifier.padding(top = 4.dp).clearAndSetSemantics {}) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val width = maxWidth
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SHARES.forEach { share -> SkeletonBar(width = width * share, height = 10.dp) }
            }
        }
    }
}

/** The agent's mark beside "Working", turning while it works (iOS `ConversationWorkingMark`). */
@Composable
internal fun ConversationWorkingMark(
    provider: String,
    turning: Boolean,
    modifier: Modifier = Modifier
) {
    val mark = AgentMark.of(provider) ?: return
    val angle = if (turning) {
        rememberInfiniteTransition(label = "working-mark").animateFloat(
            initialValue = 0f,
            targetValue = 360f,
            animationSpec = infiniteRepeatable(
                tween(TURN_MS, easing = LinearEasing),
                RepeatMode.Restart
            ),
            label = "angle"
        )
    } else {
        null
    }
    AgentMarkIcon(
        mark,
        modifier
            .size(15.dp)
            .graphicsLayer { rotationZ = angle?.value ?: 0f }
    )
}

private const val TURN_MS = 2_400
