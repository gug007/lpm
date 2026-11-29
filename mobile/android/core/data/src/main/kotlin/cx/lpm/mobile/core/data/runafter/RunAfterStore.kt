package cx.lpm.mobile.core.data.runafter

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestRunAfterList
import cx.lpm.mobile.core.data.client.requestRunAfterOptions
import cx.lpm.mobile.core.data.client.runAfterArm
import cx.lpm.mobile.core.data.client.runAfterCancel
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.RunAfterOption
import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.model.canRunAfter
import cx.lpm.mobile.core.model.next
import cx.lpm.mobile.core.model.shortName
import cx.lpm.mobile.core.protocol.RunAfterArmReply
import cx.lpm.mobile.core.protocol.RunAfterOptionsReply
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class RunAfterState(
    /** The Mac holds waits for its actions: a long press offers "Run After…". */
    val available: Boolean = false,
    /** By [RunAfterWait.key]. */
    val waits: Map<String, RunAfterWait> = emptyMap(),
    /** What each action can wait for, by [RunAfterWait.key]; absent while it's asked. */
    val options: Map<String, List<RunAfterOption>> = emptyMap(),
    val optionErrors: Map<String, String> = emptyMap(),
    /** Why arming an action's wait didn't go through, by [RunAfterWait.key]. */
    val errors: Map<String, String> = emptyMap(),
    /** How the last arming went, for the screen to play. */
    val feedback: HapticCue? = null
) {
    fun canWait(action: Action): Boolean = available && action.canRunAfter

    fun wait(project: String, action: String): RunAfterWait? =
        waits[RunAfterWait.key(project, action)]
}

/**
 * Actions waiting to run after something else (iOS `RunAfterStore`): the waits the
 * Mac holds, what an action can wait for, and arming or ending a wait. The Mac
 * watches for each event and runs the action itself.
 */
class RunAfterStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(RunAfterState())
    val state: StateFlow<RunAfterState> = mutable.asStateFlow()

    // The action each project's arming is on its way for: the reply names only the project.
    private val arming = mutableMapOf<String, String>()

    private val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        client.onRunAfter = { if (client === session.client) apply(it.waits) }
        client.onRunAfterOptions = { if (client === session.client) applyOptions(it) }
        client.onRunAfterArm = { if (client === session.client) applyArm(it) }
    }

    override fun reset() {
        arming.clear()
        mutable.value = RunAfterState()
    }

    override fun onReady(client: LpmClient) {
        val available = client.hostFeatures.contains(LpmClient.RUN_AFTER_FEATURE)
        mutable.update {
            if (available) {
                it.copy(
                    available = true
                )
            } else {
                it.copy(available = false, waits = emptyMap())
            }
        }
        if (available) client.requestRunAfterList()
    }

    override fun onConnectionReset() {
        arming.clear()
        mutable.update {
            it.copy(waits = emptyMap(), options = emptyMap(), optionErrors = emptyMap())
        }
    }

    fun apply(list: List<RunAfterWait>) {
        mutable.update { s -> s.copy(waits = list.associateBy { it.key }) }
    }

    fun loadOptions(project: String, action: String) {
        val key = RunAfterWait.key(project, action)
        mutable.update { it.copy(options = it.options - key, optionErrors = it.optionErrors - key) }
        client?.requestRunAfterOptions(project, action)
    }

    fun arm(
        project: String,
        action: Action,
        option: RunAfterOption,
        inputValues: Map<String, String>
    ) {
        mutable.update { it.copy(errors = it.errors - RunAfterWait.key(project, action.name)) }
        arming[project] = action.name
        client?.runAfterArm(RunAfterWait.of(project, action, option, inputValues))
    }

    fun cancel(project: String, action: String) {
        mutable.update { it.copy(waits = it.waits - RunAfterWait.key(project, action)) }
        client?.runAfterCancel(project, action)
    }

    /** The alert about [action]'s arming was dismissed. */
    fun clearError(project: String, action: String) {
        mutable.update { it.copy(errors = it.errors - RunAfterWait.key(project, action)) }
    }

    private fun applyOptions(reply: RunAfterOptionsReply) {
        val key = RunAfterWait.key(reply.project, reply.action)
        val named = reply.options.map { named(it, reply.project) }
        mutable.update { s ->
            s.copy(
                options = s.options + (key to named),
                optionErrors =
                    reply.error?.let { s.optionErrors + (key to it) } ?: (s.optionErrors - key)
            )
        }
    }

    private fun applyArm(reply: RunAfterArmReply) {
        val action = arming.remove(reply.project) ?: return
        val error = reply.error
        mutable.update { s ->
            if (error != null) {
                s.copy(
                    errors = s.errors + (RunAfterWait.key(reply.project, action) to error),
                    feedback = s.feedback.next(Haptic.Error)
                )
            } else {
                s.copy(feedback = s.feedback.next(Haptic.Success))
            }
        }
    }

    private fun named(option: RunAfterOption, project: String): RunAfterOption {
        if (option.on != ACTION_FINISHED || option.action.isEmpty()) return option
        val running = session.store<ProjectsStore>().state.value.project(project)?.actions.orEmpty()
            .flatMap { it.runnableLeaves }
            .firstOrNull { it.name == option.action } ?: return option
        return option.named(running.shortName)
    }

    private companion object {
        const val ACTION_FINISHED = "actionFinished"
    }
}
