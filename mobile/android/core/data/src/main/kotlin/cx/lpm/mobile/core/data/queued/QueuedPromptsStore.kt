package cx.lpm.mobile.core.data.queued

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.queuePrompt
import cx.lpm.mobile.core.data.client.queuedRemove
import cx.lpm.mobile.core.data.client.queuedResume
import cx.lpm.mobile.core.data.client.queuedSendNow
import cx.lpm.mobile.core.data.client.requestQueued
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.QueuedPrompt
import cx.lpm.mobile.core.model.RefusedPrompt
import cx.lpm.mobile.core.protocol.QueuedList
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class QueuedPromptsState(
    /** The Mac holds prompts for a tab's agent to finish. */
    val available: Boolean = false,
    val items: List<QueuedPrompt> = emptyList(),
    /** The list's rev: only a newer one is taken, since a reply and its push carry the same one. */
    val rev: Int = -1
) {
    fun items(project: String, tabKey: String): List<QueuedPrompt> =
        items.filter { it.project == project && it.tabKey == tabKey }
}

/**
 * Every tab's queued prompts (iOS `QueuedPromptsStore`), kept in step wherever they
 * change. Every request is answered with the whole list.
 */
class QueuedPromptsStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(QueuedPromptsState())
    val state: StateFlow<QueuedPromptsState> = mutable.asStateFlow()

    private val refusals = MutableSharedFlow<RefusedPrompt>(extraBufferCapacity = 8)

    /** Prompts the Mac wouldn't queue, each once. */
    val refused: SharedFlow<RefusedPrompt> = refusals.asSharedFlow()

    private val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        client.onQueued = { if (client === session.client) apply(it) }
    }

    override fun reset() {
        mutable.value = QueuedPromptsState()
    }

    override fun onReady(client: LpmClient) {
        val available = client.hostFeatures.contains(LpmClient.QUEUED_PROMPTS_FEATURE)
        mutable.update { if (available) it.copy(available = true) else QueuedPromptsState() }
        if (available) client.requestQueued()
    }

    override fun onConnectionReset() {
        mutable.update { it.copy(rev = -1) }
    }

    /** [at] is since when one taken off to edit was queued, which is its place. */
    fun queue(
        project: String,
        terminal: String,
        text: String,
        todo: String? = null,
        at: Long? = null,
        draft: String? = null
    ) {
        client?.queuePrompt(project, terminal, text, todo, at, draft)
    }

    /** Into the turn at work now, as a prompt typed in the terminal goes. */
    fun sendNow(prompt: QueuedPrompt) {
        client?.queuedSendNow(prompt.id)
    }

    fun remove(prompt: QueuedPrompt) {
        mutable.update { s -> s.copy(items = s.items.filter { it.id != prompt.id }) }
        client?.queuedRemove(prompt.id)
    }

    /** Lets a stopped tab's prompts go: the first now, the rest as each turn ends. */
    fun resume(tabKey: String) {
        client?.queuedResume(tabKey)
    }

    private fun apply(list: QueuedList) {
        mutable.update { s ->
            if (list.rev > s.rev) s.copy(rev = list.rev, items = list.items) else s
        }
        list.refused?.let { refusals.tryEmit(it) }
    }
}
