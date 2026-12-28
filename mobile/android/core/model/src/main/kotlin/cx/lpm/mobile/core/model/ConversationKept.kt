package cx.lpm.mobile.core.model

/**
 * What the phone holds of a conversation from before the list its watch sent: entries
 * scrolled back to, or from before the watch started over. Told of them, the Mac sends the
 * ones that changed since and keeps them current (PROTOCOL.md, An agent's conversation).
 * [from] is the first entry the phone holds, [before] the one the Mac keeps the list current
 * from until then, and [marks] the Mac's marks of the entries between.
 */
data class ConversationKept(val from: String, val before: String, val marks: List<String>) {
    companion object {
        /**
         * What [items] holds from before [start]; null when the Mac keeps all of it current,
         * or marks no entries: an older one.
         */
        fun of(items: List<ConversationItem>, start: String?): ConversationKept? {
            val end = items.indexOfFirst { it.id == start }
            if (start == null || end <= 0) return null
            val marks = items.take(end).mapNotNull { it.mark }
            return if (marks.isEmpty()) null else ConversationKept(items.first().id, start, marks)
        }
    }
}
