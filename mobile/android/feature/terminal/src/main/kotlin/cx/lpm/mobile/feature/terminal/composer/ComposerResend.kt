package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.agents.AgentDialogStore
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.data.conversation.UndoTurnStore
import cx.lpm.mobile.core.model.ConversationRewind
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * Send while the composer edits a sent prompt: what it asks first, the rewind under way, why
 * one failed, and how many edits went out after theirs.
 */
data class ComposerResendState(
    val asking: ConversationRewind.Plan? = null,
    val busy: Boolean = false,
    val failure: String? = null,
    val sent: Int = 0
)

/**
 * A terminal composer's Send while its prompt edits a sent one ([ComposerTab.editing]):
 * Claude Code goes back to before that prompt, stopping a turn at work first, then
 * [onRewound] sends the composer tab the Send came from, as Send does, in its place. The
 * desktop's edit and resend.
 */
internal class ComposerResend(
    private val termId: String,
    private val project: String,
    private val conversations: ConversationStore?,
    private val dialogs: AgentDialogStore?,
    /** Whether lpm puts the files back rather than Claude, when it saved them all. */
    private val undoTurns: UndoTurnStore?,
    private val scope: CoroutineScope,
    /** Sends the composer tab by its id once Claude has gone back; true when it went out. */
    private val onRewound: (tab: String) -> Boolean
) {
    private val mutable = MutableStateFlow(ComposerResendState())
    val state: StateFlow<ComposerResendState> = mutable.asStateFlow()

    // The composer tab the Send came from.
    private var tab: String? = null

    // The Mac is asked first whether lpm keeps the files the prompt's turn changed.
    private var checking = false

    /** A Send is being asked about or rewinding, so another waits. */
    val pending: Boolean get() = checking || mutable.value.asking != null || mutable.value.busy

    /**
     * Send for [composer]: rewinds first when its prompt edits one, asking when files changed
     * since; false while that goes on. Null for Send to go as usual: nothing is edited,
     * nothing typed can go yet, or the prompt has left the conversation, which ends the edit.
     */
    fun send(composer: ComposerState, endEdit: () -> Unit): Boolean? {
        val edit = composer.editing ?: return null
        val sendState = composer.sendState
        if (sendState !is SendState.Ready && sendState !is SendState.DroppedFailures) return null
        val items = conversations?.state?.value?.lists?.get(termId)?.items.orEmpty()
        val plan = ConversationRewind.plan(items, edit.item)
        if (plan == null) {
            endEdit()
            return null
        }
        tab = composer.activeTab.id
        if (plan.changed > 0) {
            checking = true
            scope.launch {
                val asked = undoTurns?.withLpmFiles(plan) ?: plan.copy(checkpoint = null)
                checking = false
                if (asked.count > 0) {
                    mutable.update { it.copy(asking = asked) }
                } else {
                    rewind(asked, code = false)
                }
            }
        } else {
            rewind(plan, code = false)
        }
        return false
    }

    /** The confirmation's answer: [code] restores the files too. */
    fun answer(code: Boolean) {
        val plan = mutable.value.asking ?: return
        rewind(plan, code)
    }

    /** The confirmation's Cancel: the edit and its text stay. */
    fun dismissAsk() = mutable.update { it.copy(asking = null) }

    fun dismissFailure() = mutable.update { it.copy(failure = null) }

    private fun rewind(plan: ConversationRewind.Plan, code: Boolean) {
        val from = tab ?: return
        mutable.update { it.copy(asking = null, busy = true) }
        val conversations = conversations
        scope.launch {
            val error = if (conversations == null) {
                DISCONNECTED
            } else {
                conversations.rewind(termId, project, plan, code, stop = true)
            }
            if (error != null) {
                mutable.update { it.copy(busy = false, failure = error) }
                return@launch
            }
            // Gone back, Claude asks nothing, even before its status says so.
            dialogs?.forget(termId)
            val sent = onRewound(from)
            mutable.update { it.copy(busy = false, sent = it.sent + if (sent) 1 else 0) }
        }
    }

    private companion object {
        const val DISCONNECTED = "lpm isn't connected to your Mac right now."
    }
}
