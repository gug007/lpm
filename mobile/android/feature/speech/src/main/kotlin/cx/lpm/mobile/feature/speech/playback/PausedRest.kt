package cx.lpm.mobile.feature.speech.playback

import kotlin.time.Duration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Lets the playback service go from the foreground once reading has stayed paused for
 * [after], so Android may put the app to sleep. Not while Catch up holds the microphone,
 * which the service couldn't take up again away from the screen, nor while a call holds
 * the audio, after which reading carries on with no tap to let it back in.
 */
internal class PausedRest(
    private val scope: CoroutineScope,
    private val after: Duration,
    private val rest: () -> Unit
) {
    private var waiting: Job? = null

    fun follow(info: NowPlayingInfo, foreground: Boolean, listensAway: Boolean) {
        cancel()
        if (info.playing || info.resumes || !foreground || (info.replies && listensAway)) return
        waiting = scope.launch {
            delay(after)
            rest()
        }
    }

    fun cancel() {
        waiting?.cancel()
        waiting = null
    }
}
