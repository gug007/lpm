package cx.lpm.mobile.feature.automations.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.produceState
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay

/** The time in unix seconds, brought up to date each minute while the screen shows. */
@Composable
fun rememberMinuteClock(): State<Long> {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    return produceState(System.currentTimeMillis() / MS_IN_SECOND, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                value = System.currentTimeMillis() / MS_IN_SECOND
                delay(MINUTE_MS)
            }
        }
    }
}

private const val MS_IN_SECOND = 1_000L
private const val MINUTE_MS = 60_000L
