package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.sameForm
import cx.lpm.mobile.core.model.stillAsks
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** A question's text box whose answer a terminal's message box writes: the read it was picked in. */
data class AskAnswerTarget(
    val read: AgentDialogRead,
    val dialog: AgentDialog,
    val option: AgentDialogOption
) {
    /** Whether [now] still asks what this answers, whatever else is ticked in it by now. */
    fun answers(now: AgentDialogRead): Boolean =
        now.sameWait(read) && now.dialog?.stillAsks(dialog, option) == true

    /** Whether [now] shows another question of the form this answers one of. */
    fun sharesForm(now: AgentDialogRead): Boolean =
        now.sameWait(read) && now.dialog?.sameForm(dialog) == true

    /** A plan's box, whose text can also go with a yes. */
    val plan: Boolean get() = option.approves

    /**
     * What the question asks: its line, or when it has none, the last line of its details,
     * which the card shows in its place (the desktop's askAnswerAbout).
     */
    val about: String
        get() = dialog.question.trim().ifEmpty {
            dialog.details.map { it.trim() }.lastOrNull { it.isNotEmpty() }.orEmpty()
        }
}

/** What a message box has for the question it answers, asked as the question is sent. */
sealed interface BoxedWords {
    data object None : BoxedWords

    /** They can't go yet, which the message box says. */
    data object Held : BoxedWords

    data class Words(val words: AskWords) : BoxedWords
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

    private val own = OwnAnswers()

    private val back = MutableSharedFlow<HandedBack>(extraBufferCapacity = 1)

    /** Answers a cancelled question was given, for the message box they were written in. */
    val handedBack: SharedFlow<HandedBack> = back.asSharedFlow()

    data class HandedBack(val terminal: String, val text: String)

    // What each message box on screen has written for the question it answers.
    private val boxed = mutableMapOf<String, () -> BoxedWords>()

    override fun wire(client: LpmClient) = Unit

    override fun reset() {
        mutable.value = emptyMap()
        own.clear()
        boxed.clear()
    }

    /**
     * A terminal's message box came on screen, with [words] what's written in it for the
     * question it answers, or left it, putting its answer away.
     */
    fun composerShown(
        terminal: String,
        on: Boolean,
        words: () -> BoxedWords = { BoxedWords.None }
    ) {
        if (on) boxed[terminal] = words
        val count = (shown.value[terminal] ?: 0) + if (on) 1 else -1
        if (count > 0) {
            shown.update { it + (terminal to count) }
        } else {
            shown.update { it - terminal }
            clear(terminal)
            own.forget(terminal)
            boxed -= terminal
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

    /** The Mac put [text] in [option]'s box of [read]'s question, which may still wait. */
    fun answered(read: AgentDialogRead, option: AgentDialogOption, text: String) {
        if (read.dialog?.ends(option) == false) own.note(read, text) else settled(read.terminalId)
    }

    /** The terminal's questions were answered. */
    fun settled(terminal: String) = own.forget(terminal)

    /** [read]'s questions were cancelled: the answers they were given go back. */
    fun handBack(read: AgentDialogRead) {
        val texts = own.take(read)
        if (texts.isEmpty()) return
        back.tryEmit(HandedBack(read.terminalId, texts.joinToString("\n\n")))
    }

    /** What the message box has written for [read]'s own choice, to go in as it's sent. */
    fun ownChoice(read: AgentDialogRead): BoxedWords {
        val target = mutable.value[read.terminalId]?.takeIf { it.option.checked != null }
        val words = boxed[read.terminalId]
        return if (target?.answers(read) == true && words != null) words() else BoxedWords.None
    }
}
