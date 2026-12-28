package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead

/** The question the message box writes an answer for, and the agent asking it, by name. */
data class ComposerAsk(val target: AskAnswerTarget, val agent: String)

/** Why an answer written in the message box didn't go. */
sealed interface AskAnswerProblem {
    /** The question on screen is no longer the one the box was answering. */
    data object Changed : AskAnswerProblem

    /** It didn't reach the agent, for this reason. */
    data class Failed(val error: String) : AskAnswerProblem

    /** A message waits: Enter would pick the question's highlighted answer. */
    data object Unanswered : AskAnswerProblem

    /** It's more than the question's box takes. */
    data object TooLong : AskAnswerProblem
}

/**
 * What a message sent now from a terminal's message box does while its agent waits on a
 * question and no answer is being written there (PROTOCOL.md, Answering in words; iOS
 * AskReply). Pasted into the question it would only pick the highlighted answer.
 */
internal sealed interface AskReply {
    /** It goes out as a prompt: no question is known, or the Mac writes no answers. */
    data object Prompt : AskReply

    /** It is the answer of the question's text box. */
    data class Answer(val target: AskAnswerTarget) : AskReply

    /** It goes with a yes or a no, whichever the reader says. */
    data class Choose(val choice: AskChoice) : AskReply

    /** It stays in the message box until the question is answered. */
    data object Wait : AskReply
}

/** A question [agent] waits on a yes or a no to, which take a message with them. */
data class AskChoice(val read: AgentDialogRead, val dialog: AgentDialog, val agent: String) {
    /** The answers that take one. */
    val answers: List<AgentDialogOption> = dialog.options.filter { it.amends }

    /** Whether [now] still asks it. */
    fun asks(now: AgentDialogRead): Boolean = now.sameWait(read) && now.dialog?.id == dialog.id
}
