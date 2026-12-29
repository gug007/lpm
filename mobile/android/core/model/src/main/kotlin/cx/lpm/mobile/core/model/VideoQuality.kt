package cx.lpm.mobile.core.model

/**
 * How good a video's picture is, and so how long it takes to make. Kept in step with the
 * desktop's `videoQuality.ts` and iOS's `VideoQuality.swift`.
 */
enum class VideoQuality(
    val id: String,
    val label: String,
    /** What it's best at, and for the normal one how long a video of an answer takes. */
    val tag: String,
    /** Whether the text on screen gets checked. */
    val check: String
) {
    LOW("low", "Low", "Fastest", "On-screen text isn’t checked"),
    NORMAL("normal", "Normal", "5–15 min", "On-screen text is checked"),
    HIGH("high", "High", "Sharpest", "On-screen text is checked. Slowest.");

    /** The ones a video of this quality could be made again in. */
    val better: List<VideoQuality> get() = entries.drop(ordinal + 1)

    /** "Low quality"; null for the normal one, which goes unsaid. */
    val said: String? get() = if (this == NORMAL) null else "$label quality"

    /** "Video · Low"; the normal one goes unsaid. */
    fun label(text: String): String = if (this == NORMAL) text else "$text · $label"

    companion object {
        fun of(id: String?): VideoQuality? = entries.firstOrNull { it.id == id }
    }
}
