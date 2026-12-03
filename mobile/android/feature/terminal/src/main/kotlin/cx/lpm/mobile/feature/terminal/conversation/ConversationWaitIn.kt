package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.node.LayoutModifierNode
import androidx.compose.ui.node.ModifierNodeElement
import androidx.compose.ui.unit.Constraints
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val WAIT_MS = 200L
private const val FADE_MS = 160

/**
 * Something shown while a read is out, faded in only after a moment and keeping its
 * place meanwhile, so a fast read never flashes it (iOS `waitIn`, the desktop's
 * `conversation-wait-in`).
 */
internal fun Modifier.waitIn(): Modifier = this then WaitInElement

private data object WaitInElement : ModifierNodeElement<WaitInNode>() {
    override fun create() = WaitInNode()

    override fun update(node: WaitInNode) = Unit
}

private class WaitInNode :
    Modifier.Node(),
    LayoutModifierNode {
    private val alpha = Animatable(0f)

    override fun onAttach() {
        coroutineScope.launch {
            alpha.snapTo(0f)
            delay(WAIT_MS)
            alpha.animateTo(1f, tween(FADE_MS, easing = EaseOut))
        }
    }

    override fun MeasureScope.measure(
        measurable: Measurable,
        constraints: Constraints
    ): MeasureResult {
        val placeable = measurable.measure(constraints)
        return layout(placeable.width, placeable.height) {
            placeable.placeWithLayer(0, 0) { alpha = this@WaitInNode.alpha.value }
        }
    }
}
