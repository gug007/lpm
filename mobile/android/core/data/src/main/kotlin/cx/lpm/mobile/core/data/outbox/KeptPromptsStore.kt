package cx.lpm.mobile.core.data.outbox

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.link.QueuedAction
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.KeptPrompt
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.agentRow
import java.util.UUID
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged

/** A session's tabs' side of the prompts kept while its Mac is away (iOS `AppModel+KeptPrompts`). */
class KeptPromptsStore(private val session: MacSession, private val outbox: PromptOutbox) :
    SessionStore {
    private val keeps: Boolean get() = !session.state.value.demoMode && !session.isVisit

    override fun wire(client: LpmClient) {
        client.onPromptAnswer = outbox::answered
    }

    override fun reset() = Unit

    /**
     * Keeps a prompt for a tab's agent. False for what only waits in memory: a tab
     * without an agent at work in it, whose text runs as a shell command.
     */
    fun keep(
        text: String,
        terminal: String,
        project: String,
        label: String,
        todo: String?,
        draft: String? = null
    ): Boolean {
        val mac = session.state.value.activeMacId ?: return false
        val tab = tab(terminal, project)?.takeIf { it.agentRunning } ?: return false
        if (!keeps) return false
        outbox.add(
            KeptPrompt(
                id = UUID.randomUUID().toString(),
                mac = mac,
                project = project,
                terminal = terminal,
                tab = tab.tabKey,
                label = label,
                agent = tab.cli,
                text = text,
                todo = todo,
                draft = draft,
                queuedAt = session.env.clock.millis()
            )
        )
        return true
    }

    /** The prompts kept for a tab, by its terminal or its lasting key. */
    fun prompts(terminal: String, project: String): Flow<List<KeptPrompt>> = combine(
        outbox.prompts,
        session.store<TerminalsStore>().state,
        session.state
    ) { kept, _, state ->
        val key = tab(terminal, project)?.tabKey ?: terminal
        kept.filter {
            keeps && it.mac == state.activeMacId && it.project == project &&
                (it.terminal == terminal || it.tab == key)
        }
    }.distinctUntilChanged()

    /**
     * Whether a kept prompt goes through the Mac's own queue rather than being typed into
     * the terminal on screen: one that has waited a while finds the agent anywhere, a
     * question included, which the queue holds it for. A Mac without that queue gets it
     * typed in while nothing is asked there.
     */
    fun leavesToOutbox(id: String, terminal: String, project: String): Boolean {
        if (id in outbox.sending) return true
        val prompt = outbox.prompts.value.firstOrNull { it.id == id } ?: return true
        if (session.env.clock.millis() - prompt.queuedAt < QueuedAction.LIFETIME_MS) return false
        if (session.store<QueuedPromptsStore>().state.value.available) return true
        val shown = session.store<ProjectsStore>().state.value.project(project) ?: return false
        return agentRow(shown, terminal, now = 0)?.state == AgentState.NeedsYou
    }

    /** Takes one back; false when it's on its way to the Mac. */
    fun take(id: String): Boolean {
        if (id in outbox.sending) return false
        outbox.remove(id)
        return true
    }

    fun retry(id: String) = outbox.retry(id)

    private fun tab(terminal: String, project: String): TerminalInfo? =
        session.store<TerminalsStore>().state.value.terminals[project]
            ?.firstOrNull { it.id == terminal }
}
