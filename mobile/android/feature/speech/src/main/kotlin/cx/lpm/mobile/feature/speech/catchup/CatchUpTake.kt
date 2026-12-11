package cx.lpm.mobile.feature.speech.catchup

import cx.lpm.mobile.core.data.dictation.DictationPhase
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.dictation.dictationNow
import kotlinx.coroutines.delay

/**
 * Ends a hands-free take once the talking stops (iOS `CatchUpTake`), as nobody is there to
 * tap Stop. The recognizer's words say it best; where they only come after the take, the
 * level does.
 */
internal class CatchUpTake(private val started: Long) {
    private var last: Long? = null
    private var words = ""

    /** Whether the take is over, given what's been heard and the level now. */
    fun isOver(words: String, level: Float, now: Long): Boolean {
        if (words != this.words) {
            this.words = words
            last = now
        } else if (words.isEmpty() && level > VOICE) {
            last = now
        }
        if (now - started > LONGEST_MS) return true
        val quietFrom = last ?: return now - started > SILENT_MS
        return now - quietFrom > QUIET_MS
    }

    private companion object {
        const val QUIET_MS = 2_500L

        /** How long it waits for the first word. */
        const val SILENT_MS = 8_000L
        const val LONGEST_MS = 90_000L
        const val VOICE = 0.3f
    }
}

/** Ends [owner]'s take once its talking does. */
internal suspend fun DictationStore.stopWhenQuiet(owner: String) {
    val take = CatchUpTake(dictationNow())
    while (true) {
        val now = state.value
        if (now.owner != owner || now.phase != DictationPhase.Recording) return
        if (take.isOver(now.heard, meter.level, dictationNow())) return stop()
        delay(LISTEN_STEP_MS)
    }
}

private const val LISTEN_STEP_MS = 100L
