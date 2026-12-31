package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A picture, video or sound an answer names (PROTOCOL.md, An agent's conversation), fetched
 * off the Mac with `fileChunk` as it shows. [made]: lpm made it, so it shows large
 * under the answer's words rather than small. [duration] is a video's or a sound's
 * length in seconds; [gone]: a sound lpm made that isn't on the Mac anymore; [poster] the still explaincast keeps beside it. [version] is when the file was
 * last written, in epoch ms: one written again at the same path is another. Null from a Mac
 * that doesn't say.
 */
data class ConversationMedia(
    val path: String,
    val kind: Kind,
    val made: Boolean = false,
    val width: Int? = null,
    val height: Int? = null,
    val duration: Double? = null,
    val poster: String? = null,
    val version: Long? = null,
    val gone: Boolean = false
) {
    enum class Kind { Image, Video, Audio }

    /** The path's last part, which `\` splits too on Windows. */
    val name: String
        get() = if (WINDOWS.containsMatchIn(path)) {
            path.substringAfterLast('\\').substringAfterLast('/')
        } else {
            path.substringAfterLast('/')
        }

    val file: MediaFile get() = MediaFile(path, version)

    /** The still is written with its video. */
    val posterFile: MediaFile? get() = poster?.let { MediaFile(it, version) }

    /** Width over height; null until the Mac says. */
    val aspect: Float?
        get() = if (width != null && height != null && width > 0 && height > 0) {
            width.toFloat() / height
        } else {
            null
        }

    companion object {
        private val WINDOWS = Regex("""^([A-Za-z]:[\\/]|\\\\)""")

        fun parse(o: JsonObject): ConversationMedia? {
            val path = o.string("path")?.takeIf { it.isNotEmpty() } ?: return null
            val kind = when (o.string("kind")) {
                "image" -> Kind.Image
                "video" -> Kind.Video
                "audio" -> Kind.Audio
                else -> return null
            }
            return ConversationMedia(
                path = path,
                kind = kind,
                made = o.bool("made") ?: false,
                width = o.int("width"),
                height = o.int("height"),
                duration = o.number("duration"),
                poster = o.string("poster"),
                version = o.number("version")?.toLong(),
                gone = o.bool("gone") ?: false
            )
        }

        /**
         * What an answer in pieces shows: lpm's work large under the words, the rest small,
         * each file once, as it was last written.
         */
        fun placed(items: List<ConversationItem>): Placed {
            val (made, named) = items.flatMap { it.media }
                .groupBy { it.path }
                .map { (_, same) -> same.maxBy { it.version ?: 0L } }
                .partition { it.made }
            return Placed(made, named)
        }
    }

    data class Placed(val made: List<ConversationMedia>, val named: List<ConversationMedia>)
}
