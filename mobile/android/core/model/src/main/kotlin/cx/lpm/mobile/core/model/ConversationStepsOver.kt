package cx.lpm.mobile.core.model

/**
 * A turn's rows, its runs of steps that the agent has written past marked
 * [ConversationRow.Steps.over] (the desktop's conversation/stepsOver.ts).
 */
internal fun markOver(rows: List<ConversationRow>): List<ConversationRow> {
    val words = rows.indexOfLast { it.isWords }
    return rows.mapIndexed { i, row ->
        if (i < words && row is ConversationRow.Steps && folds(row.steps)) {
            row.copy(over = true)
        } else {
            row
        }
    }
}

/** What a run of steps came to, for the line it folds behind, which opens to the run. */
val ConversationRow.Steps.work: ConversationTurnWork
    get() = tally(id, null, steps.flatMap { it.items }, listOf(copy(over = false)))

/** The edits a run of steps made, added up. */
val ConversationRow.Steps.edits: ConversationEditsSum
    get() = ConversationEditsSum.of(
        steps.flatMap { it.items }.filter { item ->
            item.tool?.let { it.what == "edit" && it.state == ConversationTool.State.Done } == true
        }
    )

/**
 * One line, with the calls still failed under it, has to come out shorter than the run; a
 * thought's line is none it saves. A call still running stays in view.
 */
private fun folds(steps: List<ConversationStep>): Boolean {
    val calls = steps.flatMap { it.items }.mapNotNull { it.tool }
    val lines = steps.count { !it.isThought }
    val failed = calls.count { it.state == ConversationTool.State.Failed && !it.retried }
    return lines > 1 + failed && calls.none { it.state == ConversationTool.State.Running }
}
