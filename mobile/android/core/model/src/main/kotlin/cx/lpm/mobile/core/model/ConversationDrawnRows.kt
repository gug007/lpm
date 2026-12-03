package cx.lpm.mobile.core.model

/**
 * The rows as last drawn: a row equal to one drawn before keeps that instance, so an
 * entry coming in redraws only the rows it changed.
 */
class ConversationDrawnRows {
    private var given: List<ConversationRow>? = null
    private var drawn: List<ConversationRow> = emptyList()

    fun keep(rows: List<ConversationRow>): List<ConversationRow> {
        if (rows === given) return drawn
        val before = drawn.associateBy { it.id }
        drawn = rows.map { row -> before[row.id]?.takeIf { it == row } ?: row }
        given = rows
        return drawn
    }
}
