package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * One of the project's notes, as the "@" list offers it and the prompt carries it
 * (the desktop's noteMentions.ts, iOS `MentionNote`).
 */
data class MentionNote(val id: String, val chatTitle: String, val ts: Long, val text: String) {
    val start: String get() = start(text)

    /**
     * The note, whole, under the line [PromptPieces] reads it back by. Its fence is
     * longer than any inside it.
     */
    val block: String
        get() {
            val longest = TICKS.findAll(text).maxOfOrNull { it.value.length } ?: 0
            val fence = "`".repeat(maxOf(3, longest + 1))
            return "Project note:\n$fence\n${text.trim()}\n$fence\n"
        }

    companion object {
        private const val LABEL_CHARS = 120
        private const val CHIP_CHARS = 22
        private val TICKS = Regex("`+")
        private val LINE_MARK =
            Regex("""(?m)^ {0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)""")
        private val LINK = Regex("""!?\[([^\]]*)]\([^)]*\)""")
        private val BOLD = Regex("""\*\*([^*]+)\*\*""")
        private val SPACE = Regex("""\s+""")

        fun parse(o: JsonObject): MentionNote = MentionNote(
            id = o.string("id").orEmpty(),
            chatTitle = o.string("chatTitle").orEmpty(),
            ts = o.long("ts") ?: 0,
            text = o.string("text").orEmpty()
        )

        /** A note's first words, for its chip. */
        fun name(text: String): String {
            val line = start(text.lineSequence().firstOrNull { it.isNotBlank() }.orEmpty())
            if (line.length <= CHIP_CHARS) return line
            val cut = line.take(CHIP_CHARS)
            return cut.substringBeforeLast(' ') + "…"
        }

        private fun start(text: String): String = text
            .replace(LINE_MARK, "")
            .replace(LINK, "$1")
            .replace(BOLD, "$1")
            .replace("`", "")
            .replace(SPACE, " ")
            .trim()
            .take(LABEL_CHARS)
    }
}

private const val MATCHING_NOTES = 5

/** The newest for a bare "@"; those with what's typed after it otherwise. */
@JvmName("matchingNotes")
fun List<MentionNote>.matching(fragment: String): List<MentionNote> = distinctBy { it.id }
    .sortedByDescending { it.ts }
    .found(fragment, MentionWord.Notes) { it.text.contains(fragment, ignoreCase = true) }
    .take(MATCHING_NOTES)
