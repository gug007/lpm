package cx.lpm.mobile.feature.speech.data

import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.designsystem.component.SpokenMark
import cx.lpm.mobile.feature.speech.text.SpeechMarks
import cx.lpm.mobile.feature.speech.text.SpeechSegment

/** What the reader is doing (iOS `SpeechStore`'s observable properties). Times are seconds. */
data class SpeechState(
    val mode: Mode = Mode.Idle,
    val title: String = "",
    val subtitle: String = "",
    /** Which message is being read, so its own button can become a stop button. */
    val sourceId: String? = null,
    val elapsed: Double = 0.0,
    val progress: Double = 0.0,
    /** The markdown block being spoken, for the reader's highlight. */
    val speakingBlock: Int? = null,
    /** The sentence being spoken and the word in it, for a reply's marks. */
    val mark: SpokenMark? = null,
    /** The segment being spoken and how many there are, for where the player says it is. */
    val segment: Int? = null,
    val segmentCount: Int = 0,
    /** Where each segment starts, as a share of the text, for the player's timeline. */
    val segmentStarts: List<Double> = emptyList(),
    /** The segment being spoken, in the words the voice says; empty when there's none. */
    val nowSaying: String = "",
    /**
     * Whether the conversation keeps what's being read in view: on at the start of every
     * reading, off once the reader scrolls it themselves. [followRequest] is bumped to
     * bring it back into view ("Back to reading", a sentence tapped).
     */
    val following: Boolean = false,
    val followRequest: Int = 0,
    /** Surfaced by the reader bar when audio couldn't be produced. */
    val error: SpeechError? = null,
    /** True while the Mac is rendering audio and nothing is audible yet. */
    val isLoading: Boolean = false,
    /** Set while the Mac's clip plays: a real clip has a duration to seek in. */
    val duration: Double = 0.0,
    val rate: Double = SpeechPrefs.DEFAULT_RATE
) {
    enum class Mode { Idle, Speaking, Paused }

    val isActive: Boolean get() = mode != Mode.Idle

    /** Whether message [id] is the one being read. */
    fun isReading(id: String): Boolean = isActive && sourceId == id
    val canSeek: Boolean get() = duration > 0

    /** What the conversation brings into view: changes on each request, null while it isn't followed. */
    val followToken: Int? get() = followRequest.takeIf { isActive && following }
}

/**
 * Where the voice is: segment [segment] of [segments] for the player and the reader's
 * highlight, and its sentence (with the word at [word] in its text, when the voice says
 * which) for a reply's marks.
 */
internal fun SpeechState.heard(
    segments: List<SpeechSegment>,
    marks: SpeechMarks?,
    segment: Int?,
    word: IntRange? = null
): SpeechState {
    val spoken = segment?.let { segments.getOrNull(it) }
    return copy(
        segment = segment.takeIf { spoken != null },
        speakingBlock = spoken?.blockId,
        mark = spoken?.let { marks?.mark(segment, word) },
        nowSaying = spoken?.text.orEmpty()
    )
}

sealed interface SpeechError {
    /** The Mac's own explanation. */
    data class Mac(val message: String) : SpeechError

    /** Nothing could synthesize the text. */
    data object Synthesis : SpeechError

    /** The Mac's audio arrived but couldn't be played. */
    data object Playback : SpeechError
}

/** What tapping a message's read-aloud button did, for its haptic. */
enum class ReadAloudResult { Started, Stopped, NothingToRead }
