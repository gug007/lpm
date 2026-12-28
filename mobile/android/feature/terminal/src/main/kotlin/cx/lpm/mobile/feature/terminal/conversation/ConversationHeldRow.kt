package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.interaction.Interaction
import androidx.compose.foundation.lazy.LazyListItemInfo
import androidx.compose.foundation.lazy.LazyListLayoutInfo
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.node.requireLayoutCoordinates
import kotlin.math.roundToInt
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch

/**
 * Keeps what the reader looks at in place in a chat's [list], which is laid out from the end up
 * and would move it:
 * - the line they opened or closed something with, until they scroll. At the end, that stays in
 *   view instead for as long as the line does too, [above] or more down from the top;
 * - away from the end, the lowest of the chat's rows on screen, which goes on under it.
 *
 * It's put back while the list is measured, so no frame shows it anywhere else. [indexOf] is
 * where a row is in the list. [moving]: the list is on its way somewhere, which isn't undone.
 * [onHold] hears that the list was put somewhere else than its end, or back at it.
 */
@Stable
internal class ConversationHeldRow(
    private val list: LazyListState,
    private val atEnd: () -> Boolean,
    private val indexOf: (key: Any) -> Int?,
    private val above: () -> Int = { 0 },
    private val moving: () -> Boolean = { false },
    private val onHold: () -> Unit = {}
) {
    /** The [row] to keep in place, as it was in [info] before the list is laid out again. */
    private class Was(private val info: LazyListLayoutInfo, row: LazyListItemInfo) {
        var row = row
            private set

        /** Up from the list's end. */
        var top = row.top

        /** The list was put somewhere else than it would be. */
        var moved = false

        /** That was its end, to see whether the line is on screen there. */
        var triedEnd = false

        /** That was where the row is back in its place. */
        var putBack = false

        fun turnTo(key: Any) {
            row = info.row(key) ?: return
            top = row.top
        }
    }

    /** What the list is laid out through, while it's on screen. */
    var node: Modifier.Node? = null

    /**
     * What the reader opened or closed since they last scrolled. The last one's line is kept in
     * place; one before it takes over if it grows, as when its words come in only then.
     */
    private var openings = emptyList<ConversationOpening>()
    private val opening: ConversationOpening? get() = openings.lastOrNull()
    private var width = 0

    /** The reader has the list in hand. */
    private var dragged = false

    /** The line the reader opened something with is kept in place, away from the end. */
    val holdsLine: Boolean get() = opening?.showsEnd == false && !isAtVeryEnd

    private val isAtVeryEnd: Boolean
        get() = list.firstVisibleItemIndex == 0 && list.firstVisibleItemScrollOffset == 0

    val drags: Flow<Interaction> get() = list.interactionSource.interactions

    fun dragged(now: Boolean) {
        dragged = now
        if (now) openings = emptyList()
    }

    /** What the reader opened in row [key] is here now. */
    fun filled(key: Any) {
        openings.forEach { if (it.key == key) it.filled() }
    }

    /**
     * The control at [line] of row [key], or one in a menu of its own, is about to open or close
     * something, over it when it's a [foot]. One in a sheet over the chat isn't in the list.
     */
    fun toggled(key: Any, line: LayoutCoordinates?, opens: Boolean, foot: Boolean) {
        val node = node?.takeIf { !moving() } ?: return
        val info = list.layoutInfo
        val row = info.row(key) ?: return
        val place = node.requireLayoutCoordinates()
        if (line != null && line.findRootCoordinates() != place.findRootCoordinates()) return
        val top = info.down(row.top)
        val at = line?.let { place.localPositionOf(it, Offset.Zero).y.roundToInt() } ?: top
        val now = ConversationOpening(
            key,
            line = maxOf(at, above()) - top,
            opens = opens,
            foot = foot,
            atEnd = atEnd(),
            under = info.visibleItemsInfo.lastOrNull { it.index < row.index }?.key,
            around = line?.let { around(it, place) }.orEmpty()
        )
        openings = openings.filter { line != null && it.lasts(line) } + now
        // The next frame lays out what it does, and is over once the one after starts.
        node.coroutineScope.launch(start = CoroutineStart.UNDISPATCHED) {
            repeat(2) { withFrameNanos {} }
            now.fresh = false
        }
    }

    /** Lays the list out [wide] with [pass], and again where that moved what's kept in place. */
    fun <T> lay(wide: Int, pass: () -> T): T {
        val was = unobserved { before(wide) }
        var laid = pass()
        while (was != null && unobserved { again(was) }) laid = pass()
        return laid
    }

    /** The row to keep in place, with the list already put where a line just used needs it. */
    private fun before(wide: Int): Was? {
        val info = list.layoutInfo
        // Rows as wide as before, where they were last laid out: nothing else moves the list.
        val same = wide == width && list.isWhereLaidOut(info)
        width = wide
        if (openings.isNotEmpty()) openings = openings.filter { info.row(it.key) != null }
        opening?.let {
            // With the end back in view, what lands next is followed again.
            if (it.readied && isAtVeryEnd && atEnd()) it.showsEnd = true
            val strayed = if (it.showsEnd) !atEnd() else list.isScrollInProgress
            if (!same || moving() || strayed) openings = emptyList()
        }
        val open = opening
        val row = when {
            open != null -> info.row(open.key)

            !same || atEnd() || moving() || (list.isScrollInProgress && !dragged) -> null

            // Only the chat's rows have a content type, not what's under them.
            else -> info.visibleItemsInfo.firstOrNull { it.contentType != null }
        }
        if (row == null) return null
        val was = Was(info, row)
        if (open != null && !open.readied) {
            open.readied = true
            if (open.showsEnd) {
                if (!isAtVeryEnd) putAtEnd(was)
            } else if (!open.closesAbove) {
                // A row that gets a lot shorter would be gone, and those over it laid out.
                put(was)
            }
        }
        return was
    }

    /** Whether the list is to be laid out again, now put where [was] is in its place. */
    private fun again(was: Was): Boolean {
        val put = when {
            was.putBack -> false
            openings.isEmpty() -> rowMoved(was, list.layoutInfo.row(was.row.key))
            else -> lineMoved(grown(was), was, list.layoutInfo.row(was.row.key))
        }
        if (put) return true
        if (openings.isNotEmpty()) {
            openings.forEach { it.laidOut(list.layoutInfo) }
            if (was.moved) onHold()
        }
        return false
    }

    /** The one whose line to keep in place, which is from now on the last that grew. */
    private fun grown(was: Was): ConversationOpening {
        val held = openings.last()
        val open = openings.lastOrNull { it.grew(list.layoutInfo) } ?: held
        if (open !== held) {
            open.showsEnd = held.showsEnd
            openings = openings - open + open
            was.turnTo(open.key)
        }
        return open
    }

    private fun rowMoved(was: Was, now: LazyListItemInfo?): Boolean {
        if (list.isScrollInProgress) {
            // Their drag moved it too, and only what it grew or shrank by is undone.
            if (now == null || now.size == was.row.size) return false
            was.top = now.offset + was.row.size
        }
        return now?.top != was.top && putBack(was)
    }

    private fun lineMoved(open: ConversationOpening, was: Was, now: LazyListItemInfo?): Boolean {
        val info = list.layoutInfo
        if (open.closesAbove && now != null && now.size != was.row.size) {
            // What's under the line stayed, so the line did.
            open.closed(was.row.size - now.size)
            was.top = now.top
        }
        if (open.showsEnd) {
            if (now != null && info.down(now.top) + open.line >= above()) return false
            if (!was.triedEnd && !open.grew(info)) {
                // New output took the line away, which the reader follows.
                openings = emptyList()
                return false
            }
            open.showsEnd = false
        } else {
            if (now?.top == was.top) return false
            // Shorter than it was, it may leave room for the end after all.
            if (open.fromEnd && open.isRecent && (now == null || now.top < was.top)) {
                open.showsEnd = true
                was.triedEnd = true
                putAtEnd(was)
                return true
            }
        }
        return putBack(was)
    }

    private fun putAtEnd(was: Was) {
        list.requestScrollToItem(0)
        was.moved = true
    }

    private fun putBack(was: Was): Boolean {
        was.putBack = put(was)
        return was.putBack
    }

    /**
     * Has the list laid out with the top of the row that [was] in its place. The row over it is
     * told where to be, as how tall this one is now isn't known.
     */
    private fun put(was: Was): Boolean {
        val info = list.layoutInfo
        val at = indexOf(was.row.key)
        // Closed in the focus view, the row itself goes, and the one over it is where it was.
        val over =
            at?.plus(1) ?: was.row.index.takeIf { opening?.isClosing == true } ?: return false
        if (over < info.totalItemsCount) {
            list.requestScrollToItem(over, -was.top - info.mainAxisItemSpacing)
        } else {
            val size = (info.row(was.row.key) ?: was.row).size
            list.requestScrollToItem(at ?: return false, size - was.top)
        }
        was.moved = true
        return true
    }

    /** What's around [line] in the list at [place], from the closest out. */
    private fun around(line: LayoutCoordinates, place: LayoutCoordinates): List<LayoutCoordinates> =
        line.andAround().toList().dropLast(place.andAround().count())

    private fun LayoutCoordinates.andAround() =
        generateSequence(this) { it.parentLayoutCoordinates }

    private inline fun <T> unobserved(block: () -> T): T = Snapshot.withoutReadObservation(block)
}

private fun LazyListLayoutInfo.row(key: Any): LazyListItemInfo? =
    visibleItemsInfo.firstOrNull { it.key == key }

private val LazyListItemInfo.top: Int get() = offset + size

/** How far down from the top of the list what's [up] from its end is. */
private fun LazyListLayoutInfo.down(up: Int): Int = viewportEndOffset - up

/** Nothing asked for the list to be anywhere else since [info]. A short chat ends over its foot. */
private fun LazyListState.isWhereLaidOut(info: LazyListLayoutInfo): Boolean =
    info.visibleItemsInfo.any {
        it.index == firstVisibleItemIndex &&
            (it.offset == -firstVisibleItemScrollOffset || (it.index == 0 && it.offset > 0))
    }
