package cx.lpm.mobile.feature.speech.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/** Calls [onTick] every [periodMs] from [start] until [stop]; a second [start] starts over. */
internal class Ticker(
    private val scope: CoroutineScope,
    private val periodMs: Long,
    private val onTick: () -> Unit
) {
    private var job: Job? = null

    fun start() {
        job?.cancel()
        job = scope.launch {
            while (isActive) {
                delay(periodMs)
                onTick()
            }
        }
    }

    fun stop() {
        job?.cancel()
        job = null
    }
}
