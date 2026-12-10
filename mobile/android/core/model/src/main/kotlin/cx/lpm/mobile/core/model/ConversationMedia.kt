package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A picture or video an answer names (PROTOCOL.md, An agent's conversation), fetched
 * off the Mac with `fileChunk` as it shows. [made]: lpm made it, so it shows large
 * under the answer's words rather than small. [duration] is a video's length in
 * seconds; [poster] the still explaincast keeps beside it.
 */
data class ConversationMedia(
    val path: String,
    val kind: Kind,
    val made: Boolean = false,
    val width: Int? = null,
    val height: Int? = null,
    val duration: Double? = null,
    val poster: String? = null
) {
    enum class Kind { Image, Video }

    val name: String get() = path.substringAfterLast('/')

    /** Width over height; null until the Mac says. */
    val aspect: Float?
        get() = if (width != null && height != null && width > 0 && height > 0) {
            width.toFloat() / height
        } else {
            null
        }

    companion object {
        fun parse(o: JsonObject): ConversationMedia? {
            val path = o.string("path")?.takeIf { it.isNotEmpty() } ?: return null
            val kind = when (o.string("kind")) {
                "image" -> Kind.Image
                "video" -> Kind.Video
                else -> return null
            }
            return ConversationMedia(
                path = path,
                kind = kind,
                made = o.bool("made") ?: false,
                width = o.int("width"),
                height = o.int("height"),
                duration = o.number("duration"),
                poster = o.string("poster")
            )
        }

        /** What an answer in pieces shows: lpm's work large under the words, the rest small, each file once. */
        fun placed(items: List<ConversationItem>): Placed = placed(items.flatMap { it.media })

        @JvmName("placedMedia")
        fun placed(media: List<ConversationMedia>): Placed {
            val (made, named) = media.distinctBy { it.path }.partition { it.made }
            return Placed(made, named)
        }
    }

    data class Placed(val made: List<ConversationMedia>, val named: List<ConversationMedia>)
}
