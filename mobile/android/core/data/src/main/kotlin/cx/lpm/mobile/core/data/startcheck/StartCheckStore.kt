package cx.lpm.mobile.core.data.startcheck

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.checkStart
import cx.lpm.mobile.core.data.client.fixStart
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.HeldStart
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.StartItem
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * Asks the Mac what a start the person tapped would miss, and holds the start while
 * something is (iOS `StartCheckStore`).
 */
class StartCheckStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(StartCheckState())
    val state: StateFlow<StartCheckState> = mutable.asStateFlow()

    private val anyway = StartAnyway(session.preferences)
    private val timeout = GenerationTimeout<String>(session.scope)
    private var asking: HeldStart? = null

    override fun wire(client: LpmClient) {
        client.onStartCheck =
            { if (client === session.client) apply(it.project, it.profile, it.service, it.items) }
        client.onStartFix = {
            if (client === session.client) {
                applyFix(it.project, it.profile, it.items, it.open, it.error)
            }
        }
    }

    override fun reset() {
        timeout.cancelAll()
        asking = null
        mutable.value = StartCheckState()
    }

    /** The socket was replaced: nothing in flight can still answer. */
    override fun onConnectionReset() {
        timeout.cancelAll()
        mutable.update { it.copy(fixing = null, checking = false) }
        answer(null)
    }

    internal fun begin(project: Project, profile: String) {
        val client = session.client
        val asks = client != null && LpmClient.START_CHECK_FEATURE in client.hostFeatures
        if (client == null || !asks || project.running || project.isRemote) {
            launch(project.name, profile)
            return
        }
        ask(client, HeldStart(project.name, project.label, profile))
    }

    /** The same before one service starts, for the ports it and what it depends on need. */
    internal fun beginService(project: Project, service: String) {
        val client = session.client
        val asks = client != null && LpmClient.START_CHECK_SERVICE_FEATURE in client.hostFeatures
        if (client == null || !asks || project.isRemote) {
            session.store<ProjectsStore>().launchService(project.name, service)
            return
        }
        ask(client, HeldStart(project.name, project.label, service = service))
    }

    private fun ask(client: LpmClient, start: HeldStart) {
        asking = start
        client.checkStart(start.project, start.profile, start.service)
        timeout.arm(ASK, ANSWER_WITHIN_MS) { answer(null) }
    }

    fun recheck() {
        val held = state.value.held ?: return
        session.client?.checkStart(held.project, held.profile, held.service)
    }

    fun checkAgain() {
        if (state.value.held == null) return
        mutable.update { it.copy(checking = true, error = null) }
        recheck()
        timeout.arm(CHECK, CHECK_WITHIN_MS) { mutable.update { it.copy(checking = false) } }
    }

    fun fix(item: StartItem) {
        val held = state.value.held ?: return
        val client = session.client ?: return
        if (state.value.fixing != null) return
        mutable.update { it.copy(fixing = item.id, error = null) }
        client.fixStart(held.project, held.profile, item.id)
        timeout.arm(FIX, FIX_WITHIN_MS) {
            mutable.update { it.copy(fixing = null, error = "The Mac didn't answer.") }
        }
    }

    /** Starts it, remembering what it was started without. */
    fun start() {
        val held = state.value.held ?: return
        anyway.remember(key(held.project), held.items)
        dismiss()
        launch(held)
    }

    fun dismiss() = mutable.update { it.copy(held = null) }

    fun madeFileShown() = mutable.update { it.copy(opened = null) }

    private fun apply(project: String, profile: String, service: String, items: List<StartItem>?) {
        if (asking?.isFor(project, profile, service) == true) {
            answer(items)
        } else {
            show(project, profile, service, items)
        }
    }

    private fun applyFix(
        project: String,
        profile: String,
        items: List<StartItem>?,
        open: String?,
        error: String?
    ) {
        timeout.cancel(FIX)
        mutable.update { it.copy(fixing = null) }
        show(project, profile, "", items)
        if (state.value.held?.project != project) return
        mutable.update {
            it.copy(error = error, opened = open?.let { MadeFile(project, open) } ?: it.opened)
        }
    }

    private fun answer(items: List<StartItem>?) {
        timeout.cancel(ASK)
        val start = asking ?: return
        asking = null
        val missing = unknown(start.project, items.orEmpty())
        if (missing.isEmpty()) {
            launch(start)
        } else {
            mutable.update { it.copy(held = start.copy(items = missing), error = null) }
        }
    }

    /** No list means there was no telling, which leaves the one on screen. */
    private fun show(project: String, profile: String, service: String, items: List<StartItem>?) =
        mutable.update {
            val held = it.held?.takeIf { h -> h.isFor(project, profile, service) }
            it.copy(
                checking = false,
                held = if (held == null || items == null) {
                    it.held
                } else {
                    held.copy(items = unknown(project, items))
                }
            )
        }

    private fun HeldStart.isFor(project: String, profile: String, service: String) =
        this.project == project && this.profile == profile && this.service == service

    private fun unknown(project: String, items: List<StartItem>): List<StartItem> {
        val known = anyway.known(key(project))
        return items.filter { it.id !in known }
    }

    private fun key(project: String) = "${session.state.value.activeMacId.orEmpty()}/$project"

    private fun launch(project: String, profile: String) =
        session.store<ProjectsStore>().launch(project, profile)

    private fun launch(start: HeldStart) = if (start.service.isEmpty()) {
        launch(start.project, start.profile)
    } else {
        session.store<ProjectsStore>().launchService(start.project, start.service)
    }

    private companion object {
        const val ASK = "ask"
        const val CHECK = "check"
        const val FIX = "fix"

        /** No answer by then starts the project as it is. */
        const val ANSWER_WITHIN_MS = 1_000L
        const val CHECK_WITHIN_MS = 3_000L
        const val FIX_WITHIN_MS = 15_000L
    }
}
