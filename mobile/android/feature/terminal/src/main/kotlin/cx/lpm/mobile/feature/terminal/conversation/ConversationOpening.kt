package cx.lpm.mobile.feature.terminal.conversation

import android.os.SystemClock
import androidx.compose.foundation.lazy.LazyListLayoutInfo
import androidx.compose.ui.layout.LayoutCoordinates

/** How soon what the reader opens grows, once they did or it was read, to still be that. */
private const val OPENS_MS = 2_000L

/**
 * What the reader opened or closed with the control [line] under the top of row [key], in a
 * chat laid out from the end up. It tells what grows in it from new output: only the first
 * holds the chat back from its end. [around] is what the control is in, from itself out, and
 * [under] the row under its own.
 */
internal class ConversationOpening(
    val key: Any,
    line: Int,
    private val opens: Boolean,
    foot: Boolean,
    atEnd: Boolean,
    private val under: Any?,
    private val around: List<LayoutCoordinates>
) {
    var line = line
        private set

    /** What the control closes is over it, and is still there. */
    var closesAbove = foot && !opens
        private set

    /** The reader was at the end of the chat. */
    val fromEnd = atEnd

    /** The end of the chat is in view, with the line. */
    var showsEnd = atEnd

    /** What it does isn't laid out yet, so whatever changes first is that. */
    var fresh = true

    /** The list was put where laying it out is to start from. */
    var readied = false

    private var since = SystemClock.uptimeMillis()
    private var heights = around.map { it.size.height }

    /** Which of [around] holds what opened. */
    private var holder: Int? = null

    /** The rows it put in the list, and how tall they were. */
    private var rows = emptyMap<Any, Int>()

    /** What it closes is about to be gone. */
    val isClosing: Boolean get() = fresh && !opens

    val isRecent: Boolean get() = SystemClock.uptimeMillis() - since < OPENS_MS

    /** What it opened can still grow once the reader opens more with [control]. */
    fun lasts(control: LayoutCoordinates): Boolean = opens && around.firstOrNull() !== control

    fun filled() {
        since = SystemClock.uptimeMillis()
    }

    /** [by] of what was over the line is gone. */
    fun closed(by: Int) {
        line -= by
        closesAbove = false
    }

    /** What it opened got taller since the list was last laid out. */
    fun grew(info: LazyListLayoutInfo): Boolean {
        if (fresh) return true
        if (!opens || !isRecent) return false
        val holderGrew = findHolder()?.let { around[it].size.height > heights[it] } == true
        return holderGrew ||
            info.visibleItemsInfo.any { row -> rows[row.key]?.let { row.size > it } == true }
    }

    fun laidOut(info: LazyListLayoutInfo) {
        findHolder()
        heights = around.map { it.size.height }
        val shown = info.visibleItemsInfo
        val at = shown.indexOfFirst { it.key == key }
        rows = if (fresh && opens && at >= 0) {
            shown.subList(0, at).takeLastWhile { it.key != under }.associate { it.key to it.size }
        } else {
            rows.mapValues { (row, tall) -> shown.firstOrNull { it.key == row }?.size ?: tall }
        }
    }

    /** The closest around the control that grew by more than what's in it on the way to it did. */
    private fun findHolder(): Int? {
        if (holder == null) {
            fun grown(at: Int) = around[at].size.height - heights[at]
            holder = (1..around.lastIndex).firstOrNull { grown(it) != grown(it - 1) }
        }
        return holder
    }
}
