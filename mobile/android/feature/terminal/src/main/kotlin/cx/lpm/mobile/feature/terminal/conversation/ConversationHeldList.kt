package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.interaction.DragInteraction
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.node.LayoutModifierNode
import androidx.compose.ui.node.ModifierNodeElement
import androidx.compose.ui.unit.Constraints
import cx.lpm.mobile.core.designsystem.component.LocalReaderToggles
import cx.lpm.mobile.core.designsystem.component.ReaderToggles
import kotlinx.coroutines.launch

/** Goes on the chat's list, whose rows [held] keeps in place. */
internal fun Modifier.holdsRows(held: ConversationHeldRow): Modifier = this then HeldList(held)

/** Row [key] of the chat's list: what's in it tells [held] what the reader opens or closes. */
@Composable
internal fun HoldableRow(held: ConversationHeldRow, key: Any, content: @Composable () -> Unit) {
    val toggles = remember(held, key) {
        object : ReaderToggles {
            override fun toggled(line: LayoutCoordinates?, opens: Boolean, foot: Boolean) =
                held.toggled(key, line, opens, foot)

            override fun filled() = held.filled(key)
        }
    }
    CompositionLocalProvider(LocalReaderToggles provides toggles, content = content)
}

private data class HeldList(val held: ConversationHeldRow) : ModifierNodeElement<HeldListNode>() {
    override fun create() = HeldListNode(held)

    override fun update(node: HeldListNode) = node.hold(held)
}

private class HeldListNode(private var held: ConversationHeldRow) :
    Modifier.Node(),
    LayoutModifierNode {
    override fun onAttach() = listen()

    override fun onDetach() {
        held.node = null
    }

    fun hold(next: ConversationHeldRow) {
        held.node = null
        held = next
        listen()
    }

    private fun listen() {
        val held = held
        held.node = node
        coroutineScope.launch {
            held.drags.collect {
                when (it) {
                    is DragInteraction.Start -> held.dragged(true)
                    is DragInteraction.Stop, is DragInteraction.Cancel -> held.dragged(false)
                }
            }
        }
    }

    override fun MeasureScope.measure(
        measurable: Measurable,
        constraints: Constraints
    ): MeasureResult {
        val laid = held.lay(constraints.maxWidth) { measurable.measure(constraints) }
        return layout(laid.width, laid.height) { laid.place(0, 0) }
    }
}
