package cx.lpm.mobile.core.ui.media

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.setValue

/** Where a playing video is, and how to go to a second of it. */
@Stable
class VideoPlayback(second: Double = 0.0) {
    var second by mutableDoubleStateOf(second)
    var seek: (second: Double) -> Unit = {}

    companion object {
        /** Keeps its place when the screen turns. */
        val Saver: Saver<VideoPlayback, Double> = Saver({ it.second }, ::VideoPlayback)
    }
}
