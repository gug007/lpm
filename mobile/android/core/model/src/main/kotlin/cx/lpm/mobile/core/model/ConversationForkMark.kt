package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * Where an agent tab's chat and a fork of it part (PROTOCOL.md `ForkMark`), as the
 * desktop draws it (src/conversation/forkMarks.ts): in the fork, before its first turn of
 * its own; in the chat it was forked from, after the turn it was cut at.
 */
data class ConversationForkMark(
    val id: String,
    val kind: Kind,
    /** The other chat's name. */
    val label: String,
    /** When the fork was made, in epoch ms. */
    val at: Long,
    /** For [Kind.Into]: the entry whose turn the fork ends with; null when it took the whole chat. */
    val cut: String? = null,
    /** The other chat's tab, while it's open. */
    val tab: String? = null
) {
    enum class Kind { From, Into }

    companion object {
        fun parse(o: JsonObject): ConversationForkMark? {
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            val kind = when (o.string("kind")) {
                "from" -> Kind.From
                "into" -> Kind.Into
                else -> return null
            }
            val at = o.numberLong("at") ?: return null
            return ConversationForkMark(
                id = id,
                kind = kind,
                label = o.string("label").orEmpty(),
                at = at,
                cut = o.string("cut")?.takeIf { it.isNotEmpty() },
                tab = o.string("tab")?.takeIf { it.isNotEmpty() }
            )
        }

        fun list(o: JsonObject): List<ConversationForkMark> =
            o.objects("forks").orEmpty().mapNotNull(::parse)
    }
}

/**
 * Hands each mark to the first turn after the split: a fork's own first turn, or the one
 * after the turn it was cut at. A mark whose cut isn't among the turns read so far belongs
 * further back, where it can't be drawn.
 */
class ConversationForkPlacer(marks: List<ConversationForkMark>) {
    private var pending = marks
    private val seen = mutableSetOf<String>()

    fun before(turn: List<ConversationItem>): List<ConversationForkMark> {
        if (pending.isEmpty()) return emptyList()
        val at = turn.firstOrNull()?.takeIf { it.startsTurn }?.at
        val due = pending.filter { mark ->
            val cut = mark.cut
            if (cut != null) cut in seen else at != null && at > mark.at
        }
        if (due.isNotEmpty()) pending = pending - due.toSet()
        turn.mapTo(seen) { it.id }
        return due
    }

    fun rest(): List<ConversationForkMark> = pending.filter { mark ->
        mark.cut?.let { it in seen }
            ?: true
    }
}
