package cx.lpm.mobile.core.model

/**
 * How good a video's picture is, and so how long it takes to make. Kept in step with the
 * desktop's `videoQuality.ts` and iOS's `VideoQuality.swift`.
 */
enum class VideoQuality(
    val id: String,
    val label: String,
    /** How long until a video of an answer is in. */
    val wait: String
) {
    LOW("low", "Low", "Low is the fastest to make."),
    NORMAL("normal", "Normal", "Your Mac makes it in 5 to 15 minutes."),
    HIGH("high", "High", "High takes longer than Normal.");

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
