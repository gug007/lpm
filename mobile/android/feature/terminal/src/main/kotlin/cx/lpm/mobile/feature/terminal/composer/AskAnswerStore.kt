package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** A question's text box whose answer a terminal's message box writes: the read it was picked in. */
data class AskAnswerTarget(
    val read: AgentDialogRead,
    val dialog: AgentDialog,
    val option: AgentDialogOption
) {
    /** A plan's box, whose text can also go with a yes. */
    val plan: Boolean get() = option.approves

    /** A pick-many question's own choice. */
    val ticks: Boolean get() = option.checked != null

    /**
     * What the question asks: its line, or when it has none, the last line of its details,
     * which the card shows in its place (the desktop's askAnswerAbout).
     */
    val about: String
        get() = dialog.question.trim().ifEmpty {
            dialog.details.map { it.trim() }.lastOrNull { it.isNotEmpty() }.orEmpty()
        }
}

/**
 * The question each terminal's message box writes an answer for (the desktop's
 * store/askAnswer.ts). Picking a text box in the chat's question card ("Something else", a
 * plan's "Tell Claude what to change") moves the writing to the message box, where
 * pictures, history and dictation go in as they do in any message. It lasts until the
 * answer is sent or put away, the question leaves the screen, or the box does.
 */
class AskAnswerStore : SessionStore {
    private val mutable = MutableStateFlow<Map<String, AskAnswerTarget>>(emptyMap())

    /** By terminal id. */
    val targets: StateFlow<Map<String, AskAnswerTarget>> = mutable.asStateFlow()

    private val shown = MutableStateFlow<Map<String, Int>>(emptyMap())

    /** How many message boxes each terminal has on screen. */
    val composers: StateFlow<Map<String, Int>> = shown.asStateFlow()

    override fun wire(client: LpmClient) = Unit

    override fun reset() {
        mutable.value = emptyMap()
    }

    /** A terminal's message box came on screen, or left it, putting its answer away. */
    fun composerShown(terminal: String, on: Boolean) {
        val count = (shown.value[terminal] ?: 0) + if (on) 1 else -1
        if (count > 0) {
            shown.update { it + (terminal to count) }
        } else {
            shown.update { it - terminal }
            clear(terminal)
        }
    }

    /**
     * Writes the answer to [option] of [read]'s dialog in the terminal's message box; false,
     * and nothing changed, when no box is on screen to take it.
     */
    fun answerInComposer(read: AgentDialogRead, option: AgentDialogOption): Boolean {
        val dialog = read.dialog ?: return false
        if (!option.input || read.terminalId !in shown.value) return false
        mutable.update { it + (read.terminalId to AskAnswerTarget(read, dialog, option)) }
        return true
    }

    fun clear(terminal: String) {
        if (terminal in mutable.value) mutable.update { it - terminal }
    }
}
