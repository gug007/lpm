package cx.lpm.mobile.core.model

import kotlin.math.floor
import kotlin.math.roundToInt
import kotlinx.serialization.json.JsonObject

/** How far into an answer its video goes, as the desktop's card lists them. */
enum class AnswerVideoDepth(val id: String, val label: String, val length: String) {
    IDEA("idea", "Main idea", "1 min"),
    STEPS("steps", "Step by step", "2–3 min"),
    CODE("code", "Through the code", "2–3 min");

    companion object {
        fun of(id: String?): AnswerVideoDepth = entries.firstOrNull { it.id == id } ?: IDEA
    }
}

/**
 * A video explaining one answer, which the Mac makes in the background and keeps with the
 * session (the desktop's conversation/answerVideo.ts).
 */
data class AnswerVideo(
    val id: String,
    /** The answer's entry. */
    val item: String,
    val depth: AnswerVideoDepth,
    val stage: Stage,
    /** Which of [STEPS] it's on. */
    val step: Int = 0,
    val now: Now? = null,
    val title: String? = null,
    val error: String? = null,
    val media: ConversationMedia? = null,
    val chapters: List<Mark> = emptyList(),
    /** What it says. */
    val lines: List<Mark> = emptyList(),
    /** Null from a Mac that can't be asked for one. */
    val quality: VideoQuality? = null
) {
    enum class Stage { Making, Ready, Failed }

    /**
     * What it's doing now, as far as the Mac can tell: a share of the step it's on, 100
     * once that is done, and when the video will be ready, in epoch ms.
     */
    data class Now(val label: String, val percent: Double? = null, val endsAt: Long? = null)

    /** A chapter's title, or words said, and the second it starts at. */
    data class Mark(val at: Double, val text: String)

    val name: String get() = title ?: "A video of this answer"

    /** How far the step it's on is, from 0 to 1. */
    val stepShare: Float get() = now?.percent?.let { (it / 100).toFloat().coerceIn(0f, 1f) } ?: 0.5f

    /** How far along it is, from 0 to 1. */
    val progress: Float get() = (step + stepShare) / STEPS.size

    val stepLabel: String get() = STEPS[step]

    val doingLabel: String get() = now?.label ?: stepLabel

    /**
     * What's under the bars: "Recording the voice · 40%", then "62% · about 2 min left",
     * as the step's name would push the time left out of the strip.
     */
    fun progressLabel(at: Long): String {
        val percent = now?.percent?.takeIf { it < 100 }?.let { "${it.roundToInt()}%" }
        val left = now?.endsAt?.let { leftLabel((it - at) / 1000.0) }
        return listOfNotNull(doingLabel.takeIf { left == null }, percent, left).joinToString(" · ")
    }

    val failedLabel: String
        get() = error ?: "It stopped while ${stepLabel.replaceFirstChar { it.lowercase() }}"

    /**
     * "1:08 · 3 chapters", or "1:08 · Low quality" when it isn't the normal one: a phone's
     * strip has no room for both.
     */
    val lengthLabel: String
        get() {
            val length = clock(media?.duration ?: 0.0)
            val said = quality?.takeIf { it != VideoQuality.NORMAL }?.let { "${it.label} quality" }
                ?: "${chapters.size} chapters".takeIf { chapters.size > 1 }
            return listOfNotNull(length, said).joinToString(" · ")
        }

    val longestLine: String get() = lines.maxByOrNull { it.text.length }?.text.orEmpty()

    fun line(second: Double): String? = lines.lastOrNull { it.at <= second }?.text

    /**
     * The question a moment of the video starts in the composer. It carries the words said
     * there, since the agent in the chat hasn't seen the video.
     */
    fun ask(second: Double): String {
        val time = clock(second)
        return line(second)?.let { "At $time in the video (“$it”): " } ?: "At $time in the video: "
    }

    companion object {
        val STEPS = listOf(
            "Writing the script",
            "Recording the voice",
            "Drawing the scenes",
            "Putting it together"
        )

        fun parse(o: JsonObject): AnswerVideo? {
            val stage = when (o.string("stage")) {
                "making" -> Stage.Making
                "ready" -> Stage.Ready
                "failed" -> Stage.Failed
                else -> return null
            }
            val media = o.obj("media")
            val video = AnswerVideo(
                id = o.string("id") ?: return null,
                item = o.string("item") ?: return null,
                depth = AnswerVideoDepth.of(o.string("depth")),
                stage = stage,
                step = (o.int("step") ?: 0).coerceIn(STEPS.indices),
                now = o.obj("now")?.let(::now),
                title = o.string("title"),
                error = o.string("error"),
                media = media?.let(ConversationMedia::parse),
                chapters = media.marks("chapters", "title"),
                lines = o.marks("lines", "text"),
                quality = VideoQuality.of(o.string("quality"))
            )
            return video.takeUnless { stage == Stage.Ready && it.media == null }
        }

        /** The videos under `videos`; null in a frame without them. */
        fun list(o: JsonObject): List<AnswerVideo>? = o.objects("videos")?.mapNotNull(::parse)

        private fun now(o: JsonObject): Now? = o.string("label")?.ifEmpty { null }?.let {
            Now(it, o.number("percent"), o.number("endsAt")?.toLong())
        }

        private fun leftLabel(seconds: Double): String = when {
            seconds <= 0 -> "almost done"
            seconds < 60 -> "under a minute left"
            else -> "about ${(seconds / 60).roundToInt()} min left"
        }

        fun clock(seconds: Double): String = MacKeepAwake.clock(maxOf(seconds, 0.0), ::floor)

        private fun JsonObject?.marks(list: String, key: String): List<Mark> =
            this?.objects(list).orEmpty().mapNotNull { o ->
                Mark(
                    o.number("at") ?: return@mapNotNull null,
                    o.string(key) ?: return@mapNotNull null
                )
            }
    }
}
