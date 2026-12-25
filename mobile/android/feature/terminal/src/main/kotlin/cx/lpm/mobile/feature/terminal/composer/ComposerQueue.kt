package cx.lpm.mobile.feature.terminal.composer

import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.queued.QueuedPromptsState
import cx.lpm.mobile.core.data.queued.QueuedPromptsStore
import cx.lpm.mobile.core.data.terminals.TerminalsState
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.QueuedPrompt
import cx.lpm.mobile.core.model.agentRow
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch

/**
 * The tab's queued prompts, and whether Send's menu offers Send when done; [label] names the
 * tab, [agent] is its agent's state, and [agentGone] says the agent they wait for has quit.
 */
data class ComposerQueueState(
    val prompts: List<QueuedPrompt> = emptyList(),
    val canQueue: Boolean = false,
    val label: String = "",
    val agent: AgentState? = null,
    val agentGone: Boolean = false
)

/**
 * Prompts sent with Send when done while the tab's agent works (iOS
 * `QueuedPromptsView` and the composer's `canQueue`): they wait on the Mac for it to finish, in a tray above the
 * field that can put one back in the field, take it off, or send it into the turn
 * now. A prompt the Mac wouldn't queue goes back in the field, with [onRefused].
 */
internal class ComposerQueue(
    private val queued: QueuedPromptsStore?,
    private val projects: ProjectsStore?,
    private val terminals: TerminalsStore?,
    private val store: ComposerStore?,
    private val target: ComposerTarget,
    scope: CoroutineScope,
    private val onRefused: (String) -> Unit
) {
    init {
        queued?.let { q ->
            scope.launch {
                q.refused.filter { it.terminal == target.termId }.collect {
                    takeBack(it.text)
                    onRefused(it.error)
                }
            }
        }
    }

    val state: Flow<ComposerQueueState> = combine(
        queued?.state ?: flowOf(QueuedPromptsState()),
        projects?.state ?: flowOf(null),
        terminals?.state ?: flowOf(null)
    ) { q, p, t -> stateOf(q, p, t) }

    /** True when Send when done can hold a prompt for the agent to finish. */
    fun canQueue(): Boolean = stateOf(
        queued?.state?.value ?: QueuedPromptsState(),
        projects?.state?.value,
        terminals?.state?.value
    )
        .canQueue

    /**
     * Holds [text], the prompt on screen, which is [todo]'s if it is a to-do, and was opened
     * from the saved draft [draft], if from one.
     */
    fun queue(text: String, todo: String?, draft: String?) {
        val at = store?.current?.activeTab?.queuedAt
        queued?.queue(target.project, target.termId, text, todo, at, draft)
    }

    fun edit(prompt: QueuedPrompt) {
        queued?.remove(prompt)
        takeBack(prompt.text)
        store?.nameTodo(prompt.todo, queuedAt = prompt.at)
        store?.tie(prompt.draft)
    }

    fun remove(prompt: QueuedPrompt) {
        queued?.remove(prompt)
    }

    fun sendNow(prompt: QueuedPrompt) {
        queued?.sendNow(prompt)
    }

    fun resume(tabKey: String) {
        queued?.resume(tabKey)
    }

    /** Words back in the field, in a tab of their own when it holds a draft. */
    private fun takeBack(text: String) {
        val store = store ?: return
        if (store.current.text.isNotBlank()) store.newTab()
        store.setText(text)
    }

    private fun stateOf(
        q: QueuedPromptsState,
        p: ProjectsState?,
        t: TerminalsState?
    ): ComposerQueueState {
        val terminal = t?.terminals?.get(target.project)?.firstOrNull { it.id == target.termId }
        val project = p?.project(target.project)
        val agent =
            project?.let { agentRow(it, target.termId, System.currentTimeMillis())?.state }
        val prompts = q.items(target.project, terminal?.tabKey ?: target.termId)
        return ComposerQueueState(
            prompts = prompts,
            canQueue =
                target.terminalTools && q.available && !terminal?.cli.isNullOrEmpty() &&
                    agent == AgentState.Working,
            label = terminal?.label ?: target.label,
            agent = agent,
            agentGone =
                !prompts.firstOrNull()?.agent.isNullOrEmpty() && terminal?.agentRunning == false
        )
    }
}
