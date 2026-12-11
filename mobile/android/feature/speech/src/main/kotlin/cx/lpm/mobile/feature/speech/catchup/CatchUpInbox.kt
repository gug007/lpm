package cx.lpm.mobile.feature.speech.catchup

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch

/**
 * The unread replies of a run's Mac as they are now, and those heard, which it's told of
 * right away or once it's back, even after the run has ended.
 */
internal class CatchUpInbox(private val source: CatchUpSource, scope: CoroutineScope) {
    /** Null while the Mac is away. */
    var unread: List<CatchUpItem>? = null
        private set

    private val untold = mutableListOf<CatchUpItem>()
    private var closed = false

    private val following = scope.launch(start = CoroutineStart.LAZY) {
        source.unread.collect {
            unread = it
            tell()
        }
    }

    init {
        following.start()
    }

    fun heard(item: CatchUpItem) {
        untold += item
        tell()
    }

    fun close() {
        closed = true
        if (untold.isEmpty()) following.cancel()
    }

    private fun tell() {
        val now = unread ?: return
        val still = now.mapTo(mutableSetOf()) { it.id }
        val heard = untold.filter { it.id in still }
        untold.clear()
        if (heard.isNotEmpty()) source.markRead(heard)
        if (closed) following.cancel()
    }
}
