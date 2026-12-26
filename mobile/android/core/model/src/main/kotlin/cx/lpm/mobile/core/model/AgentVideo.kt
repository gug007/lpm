package cx.lpm.mobile.core.model

import kotlin.math.roundToInt
import kotlinx.serialization.json.JsonObject

/**
 * A video the chat's own agent makes, asked for in it (the desktop's
 * conversation/agentVideos.ts).
 */
data class AgentVideo(
    val id: String,
    val title: String,
    val stage: AnswerVideo.Stage,
    /** Which of [AnswerVideo.STEPS] it's on. */
    override val step: Int = 0,
    /** When its newest run began, in epoch ms: what it's for was asked before that. */
    val runAt: Long,
    override val now: AnswerVideo.Now? = null,
    /** Null when it names none. */
    val quality: VideoQuality? = null,
    /** A picture of it so far. */
    val still: String? = null,
    override val error: String? = null,
    val media: ConversationMedia? = null
) : VideoInProgress {
    /** How long until it's ready or, while nobody knows, since it was asked for. */
    fun clock(since: Long, at: Long): String {
        now?.endsAt?.let { ends ->
            val left = (ends - at) / 1000.0
            return when {
                left <= 0 -> "almost done"
                left < 60 -> "under 1 min left"
                else -> "${(left / 60).roundToInt()} min left"
            }
        }
        val minutes = (at - since) / 60_000
        return if (minutes < 1) "just started" else "$minutes min so far"
    }

    private val qualityLabel: String?
        get() = quality?.takeIf { it != VideoQuality.NORMAL }?.let { "${it.label} quality" }

    /**
     * What it's called under it. Of [several], often the same one at two qualities, each
     * says its own first.
     */
    fun caption(several: Boolean): String =
        if (several) listOfNotNull(qualityLabel, title).joinToString(" · ") else title

    private fun named(several: Boolean): String {
        if (!several) return "the video"
        return "the video “$title”" + qualityLabel?.let { " (${it.lowercase()})" }.orEmpty()
    }

    /** What the chat asks its agent for a video to be stopped, or made after all. */
    fun stopAsk(several: Boolean): String = "Stop making ${named(several)}."

    fun againAsk(several: Boolean): String = if (several) {
        "Try making ${named(true)} again. It didn’t finish."
    } else {
        "The video didn’t finish. Try making it again."
    }

    companion object {
        fun parse(o: JsonObject): AgentVideo? {
            val stage = AnswerVideo.stage(o.string("stage")) ?: return null
            val video = AgentVideo(
                id = o.string("id") ?: return null,
                title = o.string("title") ?: return null,
                stage = stage,
                step = (o.int("step") ?: 0).coerceIn(AnswerVideo.STEPS.indices),
                runAt = o.number("runAt")?.toLong() ?: return null,
                now = o.obj("now")?.let(AnswerVideo::now),
                quality = VideoQuality.of(o.string("quality")),
                still = o.string("still"),
                error = o.string("error"),
                media = o.obj("media")?.let(ConversationMedia::parse)
            )
            return video.takeUnless { stage == AnswerVideo.Stage.Ready && it.media == null }
        }

        /** The videos under `agentVideos`; null in a frame that doesn't say. */
        fun list(o: JsonObject): List<AgentVideo>? = o.objects("agentVideos")?.mapNotNull(::parse)
    }
}
