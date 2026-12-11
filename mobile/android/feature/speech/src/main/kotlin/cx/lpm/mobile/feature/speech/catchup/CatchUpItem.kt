package cx.lpm.mobile.feature.speech.catchup

import cx.lpm.mobile.core.data.push.AgentAnswer
import cx.lpm.mobile.core.data.push.AgentAnswerAction
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.feature.speech.text.SpeechSegment
import cx.lpm.mobile.feature.speech.text.SpeechText

/**
 * An unread reply in Catch up, kept whole from when it was queued: reading goes on behind
 * the lock screen after the Mac's link has closed.
 */
data class CatchUpItem(
    val reply: AgentReply,
    /** When the Mac stamped the finish, which an answer to it names. */
    val ts: Long
) {
    val id: String get() = "${reply.id}\u0000${reply.at}"
    val title: String get() = reply.row.title
    val hadProblem: Boolean get() = reply.row.state == AgentState.Error

    /** The reply's sentences; empty while the phone has no text for it. */
    val sentences: List<SpeechSegment> by lazy {
        reply.text?.let(SpeechText::segments).orEmpty()
    }

    /** [text] to its agent on the Mac [server], as a reply to this finish. */
    fun answer(server: String, text: String) = AgentAnswer(
        serverId = server,
        project = reply.project,
        terminalId = reply.terminal,
        key = reply.row.id,
        ts = ts,
        action = AgentAnswerAction.Reply,
        text = text
    )
}
