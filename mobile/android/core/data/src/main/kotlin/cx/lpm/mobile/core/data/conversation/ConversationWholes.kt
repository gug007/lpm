package cx.lpm.mobile.core.data.conversation

/**
 * The steps shown whole, by their detail's key, with the cut parts they came with. A whole
 * one can be long, so few are kept: past that the oldest goes back to its cut parts.
 */
internal class ConversationWholes {
    private val cut = LinkedHashMap<String, ConversationDetail.Parts>()

    /** Notes that [key] shows whole; the one to put back to its cut parts, when there is one. */
    fun keep(
        key: String,
        parts: ConversationDetail.Parts
    ): Pair<String, ConversationDetail.Parts>? {
        val first = cut.remove(key) ?: parts
        cut[key] = first
        if (cut.size <= KEPT) return null
        val oldest = cut.entries.first().toPair()
        cut -= oldest.first
        return oldest
    }

    fun clear() = cut.clear()

    private companion object {
        const val KEPT = 8
    }
}
