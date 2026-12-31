package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource

/**
 * A log's place (iOS `FollowingScrollView`): it goes with the newest output until the
 * reader scrolls up, and again once they are back at the end.
 */
@Stable
internal class LogScroll(val state: ScrollState) {
    var follows by mutableStateOf(true)
        private set

    val readerMoves = object : NestedScrollConnection {
        override fun onPostScroll(
            consumed: Offset,
            available: Offset,
            source: NestedScrollSource
        ): Offset {
            when {
                consumed.y > 0 -> follows = false
                consumed.y < 0 && state.value >= state.maxValue - NEAR_END -> follows = true
            }
            return Offset.Zero
        }
    }

    /** Back to the end, for what comes next. */
    fun toEnd() {
        follows = true
    }

    /** To the end, or [from] at the top where that leaves the end in view. */
    suspend fun settle(from: Int?) {
        if (follows) state.scrollTo(minOf(from ?: state.maxValue, state.maxValue))
    }

    private companion object {
        const val NEAR_END = 60
    }
}

@Composable
internal fun rememberLogScroll(): LogScroll {
    val state = rememberScrollState()
    return remember(state) { LogScroll(state) }
}
