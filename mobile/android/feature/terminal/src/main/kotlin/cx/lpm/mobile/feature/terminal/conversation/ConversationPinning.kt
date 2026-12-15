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

    /** The pinned messages on screen that start above its top. */
    var above by mutableStateOf(emptySet<String>())
        private set

    /** Pins a message by its entry, time and words, or unpins one that is. */
    var toggle: (id: String, at: Long?, text: String) -> Unit = { _, _, _ -> }

    /** Where the list is, and how far under its top a row brought there lands. */
    var list: LayoutCoordinates? = null
    var room = 0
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
        val top = topOf(id) ?: return
        val isAbove = top < room - ABOVE_SLACK
        if ((id in above) != isAbove) above = if (isAbove) above + id else above - id
    }

    /** How far under the list's top the pinned message [id] starts; null while it isn't drawn. */
    fun topOf(id: String): Float? {
        val list = list?.takeIf { it.isAttached } ?: return null
        val mark = marks[id]?.takeIf { it.isAttached } ?: return null
        return list.localPositionOf(mark, Offset.Zero).y
    }

    private companion object {
        // A row brought to the top lands on a whole pixel, so a hair off isn't above it.
        const val ABOVE_SLACK = 4
    }
}

/** The chat's pins; null outside one that keeps them. */
internal val LocalPinning = staticCompositionLocalOf<ConversationPinning?> { null }
