package cx.lpm.mobile.core.data.conversation

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.stopAgent
import cx.lpm.mobile.core.data.session.MacRequests
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.terminals.typeKey
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Stopping a tab's agent from its composer (iOS `AppModel+StopAgent`). The agent takes the
 * first Esc as its stop and goes back to its prompt, where Esc twice opens Claude's rewind
 * list: a second tap waits a moment.
 */
class StopAgentStore(private val session: MacSession) : SessionStore {
    private val stops = MacRequests<Boolean>(STOP_TIMEOUT_MS)
    private val stopping = mutableSetOf<String>()

    override fun wire(client: LpmClient) {
        client.onStopAgent = { reqId, back -> stops.deliver(reqId, back) }
    }

    override fun reset() {
        stopping.clear()
        stops.failAll()
    }

    override fun onConnectionReset() = stops.failAll()

    /**
     * Stops the agent of [terminal]. From Claude's chat ([claudeChat]), which hides its
     * input box, a prompt Claude hands back is taken out of there by the Mac and comes back
     * through [onBack]: the next message would be sent glued to it.
     */
    fun stop(
        terminal: String,
        project: String,
        claudeChat: Boolean,
        onBack: (UnansweredPrompt) -> Unit
    ) {
        if (!stopping.add(terminal)) return
        session.scope.launch {
            delay(STOP_LANDS_MS)
            stopping -= terminal
        }
        val conversations = session.store<ConversationStore>()
        val client = session.client?.takeIf { LpmClient.STOP_AGENT_FEATURE in it.hostFeatures }
        val prompt = conversations.state.value.lists[terminal]
            ?.takeIf { claudeChat }
            ?.let(UnansweredPrompt::of)
        if (client == null || prompt == null) {
            pressEsc(terminal, project)
            return
        }
        session.scope.launch {
            val back = stops.request { client.stopAgent(project, terminal, prompt.text, it) }
            if (back != true) return@launch
            conversations.dropSending(terminal, prompt.text)
            onBack(prompt)
        }
    }

    /**
     * OpenCode asks for Esc again before it stops, and takes two sent as one for another
     * key.
     */
    private fun pressEsc(terminal: String, project: String) {
        val terminals = session.store<TerminalsStore>()
        terminals.typeKey(terminal, ESC)
        val tab = terminals.state.value.terminals[project]?.firstOrNull { it.id == terminal }
        if (tab?.cli != "opencode") return
        session.scope.launch {
            delay(ESC_AGAIN_MS)
            terminals.typeKey(terminal, ESC)
        }
    }

    /** A message went to [terminal]'s agent, so the next tap stops what it started. */
    fun sent(terminal: String) {
        stopping -= terminal
    }

    private companion object {
        const val STOP_TIMEOUT_MS = 5_000L
        const val STOP_LANDS_MS = 2_500L
        const val ESC = "\u001b"
        const val ESC_AGAIN_MS = 200L
    }
}
