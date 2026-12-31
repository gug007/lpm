package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.takeBack
import cx.lpm.mobile.core.data.session.MacAnswer
import cx.lpm.mobile.core.data.session.MacRequestError
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.TakenBack
import cx.lpm.mobile.core.protocol.TakeBackReply
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Why a message stayed in Claude's queue, in two lines to show. */
data class StayedQueued(val title: String, val detail: String)

/** The tabs with a message on its way back, and why the last one of a tab stayed. */
data class TakeBackState(
    val taking: Set<String> = emptySet(),
    val stayed: Map<String, StayedQueued> = emptyMap()
)

/**
 * Taking back a message Claude hasn't read yet, out of its queue and into the message box
 * (PROTOCOL.md, Taking back a message Claude hasn't read; the desktop's useTakeBack.ts,
 * iOS `TakeBackStore`).
 */
class TakeBackStore(private val session: MacSession) : SessionStore {
    private val asks = MacRequests<TakeBackReply>(TIMEOUT_MS)
    private val mutable = MutableStateFlow(TakeBackState())
    val state: StateFlow<TakeBackState> = mutable.asStateFlow()

    /** The Mac takes a message out of Claude's queue. */
    val available: Boolean
        get() = session.client?.hostFeatures?.contains(LpmClient.TAKE_BACK_FEATURE) == true

    override fun wire(client: LpmClient) {
        client.onTakeBack = { asks.deliver(it.reqId, it) }
    }

    override fun reset() {
        mutable.value = TakeBackState()
        asks.failAll()
    }

    override fun onConnectionReset() = asks.failAll()

    /**
     * Takes back the message [id] of those waiting in [terminal]; [onBack] gets its words
     * once it's out of the queue.
     */
    fun takeBack(terminal: String, project: String, id: String, onBack: (String) -> Unit) {
        val conversations = session.store<ConversationStore>()
        val queued = conversations.state.value.lists[terminal]?.stillSending.orEmpty()
            .filter { it.waits }
        val at = queued.indexOfFirst { it.id == id }
        val client = session.client ?: return
        if (at < 0 || !available || terminal in mutable.value.taking) return
        mutable.update { it.copy(it.taking + terminal, it.stayed - terminal) }
        session.scope.launch {
            val texts = queued.map { it.text }
            val answer = asks.ask { client.takeBack(project, terminal, texts, at, it) }
            val why = when (answer) {
                is MacAnswer.None -> StayedQueued(FAILED, answer.why.message)
                is MacAnswer.Reply -> why(answer.value)
            }
            if (why == null) {
                conversations.dismissSending(terminal, id)
                onBack(queued[at].text)
            }
            mutable.update {
                it.copy(
                    it.taking - terminal,
                    if (why == null) it.stayed else it.stayed + (terminal to why)
                )
            }
        }
    }

    /** The reader has seen why [terminal]'s message stayed. */
    fun dismiss(terminal: String) = mutable.update { it.copy(stayed = it.stayed - terminal) }

    private fun why(reply: TakeBackReply): StayedQueued? = when (reply.taken) {
        TakenBack.Taken -> null

        TakenBack.Read ->
            StayedQueued("Claude has already read that message", "Send another one to add to it.")

        TakenBack.Mixed -> StayedQueued(
            FAILED,
            "It waits together with messages sent from somewhere else. " +
                "Press ↑ in the terminal to change them."
        )

        TakenBack.Covered -> StayedQueued(
            FAILED,
            "Something else is open in Claude's terminal. Your message is still waiting."
        )

        null -> StayedQueued(FAILED, reply.error ?: MacRequestError.TimedOut.message)
    }

    private companion object {
        const val TIMEOUT_MS = 20_000L
        const val FAILED = "Couldn't take the message back"
    }
}
