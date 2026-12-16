package cx.lpm.mobile.core.model

/** A comment left on a line of a project's changes, for the agent that made them. */
data class ReviewComment(
    val id: String,
    val path: String,
    val side: PrLineNote.Side,
    /** Null once a later change took the line away or made it read like another one. */
    val line: Int?,
    /** The line as it read then, so the agent finds it even if it moved. */
    val code: String,
    val body: String = ""
)

/**
 * Every comment as one message, each under the line it's about, worded exactly as the
 * desktop's reviewComments.ts (iOS `ReviewComment.prompt`).
 */
fun reviewPrompt(comments: List<ReviewComment>): String {
    val written = comments.filter { it.body.isNotBlank() }.sortedWith(ReadingOrder)
    val intro = if (written.size == 1) {
        "I reviewed your changes and left a comment. Please address it:"
    } else {
        "I reviewed your changes and left ${written.size} comments. Please address each one:"
    }
    return (listOf(intro) + written.map { it.block }).joinToString("\n\n")
}

/** By file, then the old version's lines before the new one's. */
private val ReadingOrder = compareBy<ReviewComment, String>(String.CASE_INSENSITIVE_ORDER) {
    it.path
}.thenBy { it.path }.thenBy { it.side }.thenBy { it.line ?: 0 }

private val ReviewComment.block: String
    get() {
        val old = if (side == PrLineNote.Side.LEFT) " (old version)" else ""
        val place = path + line?.let { ":$it" }.orEmpty() + old
        val quote = code.trimEnd().takeIf { it.isNotEmpty() }?.let { "> $it" }
        return listOfNotNull(place, quote, body.trim()).joinToString("\n")
    }
