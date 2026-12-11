package cx.lpm.mobile.feature.speech.data

import cx.lpm.mobile.feature.speech.text.SpeechMarks
import cx.lpm.mobile.feature.speech.text.SpeechSegment

/** What [SpeechStore] reads: its sentences, and what the player and lock screen call it. */
internal class SpeechReading(
    val sourceId: String,
    val title: String,
    val subtitle: String,
    val segments: List<SpeechSegment>,
    /** Where its sentences are in the message, for marking them there. */
    val marks: SpeechMarks? = null
)
