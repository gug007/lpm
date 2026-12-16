package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * A message the reader pinned, as the Mac running the chat keeps it: how it starts
 * ([label]) and goes on ([preview]), since one far back isn't loaded with the
 * conversation. [id] and [at] are its entry's.
 */
data class ConversationPin(
    val id: String,
    val at: Long? = null,
    val label: String,
    val preview: String = ""
) {
    companion object {
        fun parse(o: JsonObject): ConversationPin? {
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            return ConversationPin(
                id = id,
                at = o.numberLong("at"),
                label = o.string("label").orEmpty(),
                preview = o.string("preview").orEmpty()
            )
        }

        /** The pins under `pins`; null in a frame without them. */
        fun list(o: JsonObject): List<ConversationPin>? = o.objects("pins")?.mapNotNull(::parse)
    }
}

/** When the oldest of a chat's loaded entries was written. */
val List<ConversationItem>.oldestAt: Long? get() = firstNotNullOfOrNull { it.at }

/**
 * A [pin] and the [row] its message is in; null while it isn't loaded. [folded]: it's in
 * that row with a finished turn's work.
 */
data class PlacedPin(
    val pin: ConversationPin,
    val row: String? = null,
    val folded: Boolean = false
) {
    val id: String get() = pin.id

    companion object {
        /**
         * The [pins] in the conversation's order: the ones further back than what's loaded,
         * then the rest where their messages are. A pin whose message should be there and
         * isn't was rewound away, and is left out: one from after [since], when the oldest
         * entry loaded was written, or any once everything is loaded.
         */
        fun place(
            pins: List<ConversationPin>,
            rows: List<ConversationRow>,
            more: Boolean,
            since: Long? = null
        ): List<PlacedPin> {
            if (pins.isEmpty()) return emptyList()
            val left = pins.associateByTo(LinkedHashMap()) { it.id }
            val placed = mutableListOf<PlacedPin>()
            fun look(row: ConversationRow, id: String, folded: Boolean) {
                when (row) {
                    is ConversationRow.Entry -> listOf(row.item)

                    is ConversationRow.Reply -> row.lead + row.item

                    is ConversationRow.Work -> {
                        row.work.rows.forEach { look(it, id, folded = true) }
                        return
                    }

                    else -> return
                }.forEach { item ->
                    left.remove(item.id)?.let { placed += PlacedPin(it, id, folded) }
                }
            }
            for (row in rows) {
                if (left.isEmpty()) break
                look(row, row.id, folded = false)
            }
            if (!more) return placed
            val unloaded = left.values.filter { (it.at ?: 0) <= (since ?: Long.MAX_VALUE) }
            return unloaded.map { PlacedPin(it) } + placed
        }

        /**
         * Which of [placed] the bar shows: the last one that starts above the top of the
         * screen, so going to it shows the one before next. With none above, the last of
         * all, which brings the reader round again. [top] is the row at the top of the
         * screen, and [above] the pinned messages on screen that start over it.
         */
        fun shown(
            placed: List<PlacedPin>,
            rows: List<ConversationRow>,
            top: String?,
            above: Set<String>
        ): Int? {
            if (placed.isEmpty()) return null
            val at = top?.let { id -> rows.indexOfFirst { it.id == id } } ?: -1
            if (at < 0) return placed.lastIndex
            val passed = (0 until at).mapTo(HashSet()) { rows[it].id }
            return placed.indexOfLast { pin ->
                when (pin.row) {
                    null -> true
                    top -> pin.id in above
                    else -> pin.row in passed
                }
            }.takeIf { it >= 0 } ?: placed.lastIndex
        }
    }
}

/**
 * A message the reader can pin: its entry first in [ids] and, for a reply written in
 * pieces, the entries before it.
 */
data class PinnableMessage(val ids: List<String>, val at: Long?, val text: String) {
    companion object {
        /** Null for an entry without words. */
        fun of(
            item: ConversationItem,
            lead: List<ConversationItem> = emptyList()
        ): PinnableMessage? {
            val text = (lead + item).mapNotNull(::words).joinToString("\n\n")
            if (text.isBlank()) return null
            return PinnableMessage(listOf(item.id) + lead.map { it.id }, item.at, text)
        }

        private fun words(item: ConversationItem): String? = when (val kind = item.kind) {
            is ConversationItem.Kind.Prompt -> kind.text
            is ConversationItem.Kind.Text -> kind.text
            else -> null
        }
    }
}
