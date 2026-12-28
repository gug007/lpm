package cx.lpm.mobile.core.ui

import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.model.shortDuration
import kotlinx.coroutines.delay

/**
 * "45s", "4m", "2h 5m" since [since] (unix millis), or held at [until] once the work
 * ended. A running reading redraws only when its text changes: each second for the
 * first minute, then on each minute, and only while someone can read it. [precise] keeps the seconds for the first hour, "4m 30s"
 * rather than "4m", for a lone reading with room for a stopwatch.
 */
@Composable
fun ElapsedText(
    since: Long,
    until: Long?,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    style: TextStyle = LocalTextStyle.current,
    precise: Boolean = false
) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    if (until == null) {
        val lifecycle = LocalLifecycleOwner.current.lifecycle
        LaunchedEffect(lifecycle, since, precise) {
            lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
                while (true) {
                    now = System.currentTimeMillis()
                    val elapsed = now - since
                    val seconds = if (precise) PRECISE_FOR_MS else SECONDS_FOR_MS
                    val step = if (elapsed < seconds) 1_000L else 60_000L
                    delay(step - Math.floorMod(elapsed, step))
                }
            }
        }
    }
    val millis = (until ?: now) - since
    Text(
        text = if (precise) formatDuration(millis / 1_000) else shortDuration(millis),
        modifier = modifier,
        color = color,
        style = style.copy(fontFeatureSettings = "tnum"),
        maxLines = 1
    )
}

private const val SECONDS_FOR_MS = 60_000L
private const val PRECISE_FOR_MS = 3_600_000L
