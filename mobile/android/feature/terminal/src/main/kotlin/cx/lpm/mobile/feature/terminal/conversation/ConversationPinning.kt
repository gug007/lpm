package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.LayoutCoordinates
import cx.lpm.mobile.core.model.PinnableMessage

/**
 * What a chat's messages know of its pins (iOS `ConversationPinning`): which are pinned,
 * the one a pin just led to, and how to pin one. Read by the marks and buttons alone, so
 * a pin doesn't draw the messages themselves again.
 */
@Stable
internal class ConversationPinning {
    /** A message a pin led to; going to the same one again is another arrival. */
    class Arrival(val id: String)

    /** The messages pinned, by entry; null where pins can't be kept. */
    var pinned by mutableStateOf<Set<String>?>(null)
    var arrived by mutableStateOf<Arrival?>(null)

    /** The pin whose message is being loaded back to. */
    var finding by mutableStateOf<String?>(null)

    /** Pins a message by its entry, time and words, or unpins one that is. */
    var toggle: (id: String, at: Long?, text: String) -> Unit = { _, _, _ -> }

    /** Where the list is. */
    var list: LayoutCoordinates? = null
    private val marks = mutableMapOf<String, LayoutCoordinates>()

    /**
     * The one of a message's entries that's pinned: a reply pinned while it was being
     * written goes by the piece of it that was there then.
     */
    fun held(message: PinnableMessage): String? =
        pinned?.let { pinned -> message.ids.firstOrNull { it in pinned } }

    fun toggle(message: PinnableMessage) =
        toggle(held(message) ?: message.ids.first(), message.at, message.text)

    fun place(id: String, at: LayoutCoordinates) {
        marks[id] = at
    }

    /** How far under the list's top the pinned message [id] starts; null while it isn't drawn. */
    fun topOf(id: String): Float? {
        val list = list?.takeIf { it.isAttached } ?: return null
        val mark = marks[id]?.takeIf { it.isAttached } ?: return null
        return list.localPositionOf(mark, Offset.Zero).y
    }
}

/** The chat's pins; null outside one that keeps them. */
internal val LocalPinning = staticCompositionLocalOf<ConversationPinning?> { null }
