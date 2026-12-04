package cx.lpm.mobile.feature.speech.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.MacKeepAwake
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.data.SpeechState
import kotlin.math.roundToInt

internal fun clock(seconds: Double): String = MacKeepAwake.clock(seconds) {
    Math.round(it).toDouble()
}

/**
 * Where the voice is, in a line: the time through a clip, which has a timeline, else
 * the sentence, which is all the phone's own voice can say.
 */
@Composable
internal fun placeText(state: SpeechState): String = when {
    state.isLoading -> stringResource(R.string.speech_preparing)

    state.canSeek -> stringResource(
        R.string.speech_time_of,
        clock(state.elapsed),
        clock(state.duration)
    )

    else -> stringResource(
        R.string.speech_sentence_of,
        (state.segment ?: 0) + 1,
        maxOf(state.segmentCount, 1)
    )
}

/**
 * Time left when there is a clip to measure it against; otherwise how far through
 * the text the voice is, the only honest number the phone's voice can give.
 */
internal fun trailingText(state: SpeechState): String = if (state.duration > 0) {
    "-" + clock(maxOf(0.0, state.duration - state.elapsed))
} else {
    "${(state.progress * 100).roundToInt()}%"
}

/** The reading's title, or what it is when it has none. */
@Composable
internal fun titleText(state: SpeechState): String =
    state.title.ifEmpty { stringResource(R.string.speech_read_aloud) }
