package cx.lpm.mobile.core.model

/** What a notice says happened, so it's drawn by what it is rather than its words. */
enum class ConversationNoticeKind {
    Error,
    Interrupted,
    Compacted,

    /** Work sent to the background is over, and the agent takes it up in a turn of its own. */
    Background;

    companion object {
        private val older = mapOf(
            "Conversation compacted" to Compacted,
            "Interrupted" to Interrupted
        )

        /** From the Mac's `notice`, or its words from a Mac older than the kinds. */
        fun of(raw: String?, text: String): ConversationNoticeKind? =
            entries.firstOrNull { it.name.lowercase() == raw } ?: older[text]
    }
}

/** The prompt that has a stopped agent pick up where it left off. */
const val CARRY_ON = "continue"

object ConversationNotices {
    /** What the last turn failed with. Null when it didn't fail, or doesn't say. */
    fun failure(items: List<ConversationItem>): String? {
        for (item in items.asReversed()) {
            if (item.startsTurn) return null
            val notice = item.kind as? ConversationItem.Kind.Notice ?: continue
            if (notice.notice == ConversationNoticeKind.Error) return notice.text
        }
        return null
    }

    /**
     * The turn failed, which Codex reports nothing of: its tab reads as working a few
     * seconds on, after the chat says the turn stopped.
     */
    fun died(items: List<ConversationItem>, codex: Boolean): Boolean = codex &&
        (items.lastOrNull()?.kind as? ConversationItem.Kind.Notice)?.notice ==
        ConversationNoticeKind.Error

    /**
     * How long each stopped turn ran before it was stopped, by its notice: seconds
     * from its prompt, where both say when. The desktop's conversation/notices.ts.
     */
    fun stoppedAfter(items: List<ConversationItem>): Map<String, Int> {
        val after = mutableMapOf<String, Int>()
        var asked: Long? = null
        for (item in items) {
            val kind = item.kind
            if (item.startsTurn) {
                asked = item.at
            } else if (kind is ConversationItem.Kind.Notice &&
                kind.notice == ConversationNoticeKind.Interrupted
            ) {
                val from = asked ?: continue
                val at = item.at ?: continue
                after[item.id] = maxOf(0, Math.round((at - from) / 1000.0).toInt())
            }
        }
        return after
    }

    /** The newest compacted notice, which ends in how much of the context window is left now. */
    fun lastCompacted(items: List<ConversationItem>): String? = items.lastOrNull {
        (it.kind as? ConversationItem.Kind.Notice)?.notice == ConversationNoticeKind.Compacted
    }?.id
}
