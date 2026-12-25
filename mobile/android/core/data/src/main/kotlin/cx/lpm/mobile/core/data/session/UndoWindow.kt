package cx.lpm.mobile.core.data.session

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

const val UNDO_CLOSE_MS = 5_000L

/** The time a change can still be undone in, before it is made for good (iOS `UndoWindow`). */
class UndoWindow(private val scope: CoroutineScope) {
    private var closing: Job? = null

    /** Opens it, or gives it its whole length again. [close] runs once it passes. */
    fun restart(close: () -> Unit) {
        cancel()
        closing = scope.launch {
            delay(UNDO_CLOSE_MS)
            closing = null
            close()
        }
    }

    fun cancel() {
        closing?.cancel()
        closing = null
    }
}
