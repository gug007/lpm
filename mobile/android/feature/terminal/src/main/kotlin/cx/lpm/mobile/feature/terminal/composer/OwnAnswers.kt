package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.sameForm

/**
 * The answers written in a message box that went into a question which still waits: one of
 * a form, or one with more to pick. Claude drops them when its questions are cancelled, so
 * they go back in the message box (the desktop's conversation/ownAnswer.ts).
 */
internal class OwnAnswers {
    private data class Given(val wait: AgentDialogRead, val dialog: AgentDialog, val text: String) {
        fun isOf(read: AgentDialogRead): Boolean {
            val asked = read.dialog ?: return false
            return wait.sameWait(read) &&
                (dialog.sameForm(asked) || dialog.question == asked.question)
        }
    }

    // By terminal id, in the order they were given.
    private val given = mutableMapOf<String, List<Given>>()

    /** [text] is what [read]'s question holds now; "" when its answer was taken back. */
    fun note(read: AgentDialogRead, text: String) {
        val dialog = read.dialog ?: return
        val others = given[read.terminalId].orEmpty()
            .filter { it.isOf(read) && it.dialog.question != dialog.question }
        val answer = Given(read, dialog, text)
        given[read.terminalId] = if (text.isBlank()) others else others + answer
    }

    /** [read]'s questions were cancelled: what they were answered with. */
    fun take(read: AgentDialogRead): List<String> =
        given.remove(read.terminalId).orEmpty().filter { it.isOf(read) }.map { it.text }

    /** The terminal's questions were answered, or its message box is gone. */
    fun forget(terminal: String) {
        given -= terminal
    }

    fun clear() = given.clear()
}
