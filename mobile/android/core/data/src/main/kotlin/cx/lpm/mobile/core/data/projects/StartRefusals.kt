package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.session.SessionAlerts
import cx.lpm.mobile.core.model.liveServiceNames
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

/**
 * Why the Mac refused to start a service, until it runs or the next try (iOS
 * `StartRefusals`). The Mac answers a toggle by project and service; one that predates
 * those names answers in the order it was asked, more or less, so the oldest toggle
 * still out is taken.
 */
internal class StartRefusals(
    private val state: MutableStateFlow<ProjectsState>,
    private val alerts: SessionAlerts
) {
    private data class Toggle(val project: String, val service: String, val desired: Boolean)

    private val toggles = mutableListOf<Toggle>()
    private val starts = mutableListOf<String>()

    /**
     * Services asked to restart, by project and name: true for one that was running, which
     * the lists go on calling running until its new process is up.
     */
    private val restarts = mutableMapOf<Pair<String, String>, Boolean>()

    fun toggling(project: String, service: String, desired: Boolean) {
        toggles.removeAll { it.project == project && it.service == service }
        toggles += Toggle(project, service, desired)
        trying(project, service)
    }

    /** The whole project was asked to start, so nothing said of its services holds. */
    fun starting(project: String) {
        starts.remove(project)
        starts += project
        state.update { it.copy(startRefusals = it.startRefusals - project) }
    }

    fun trying(project: String, service: String) = state.update { s ->
        val left = s.startRefusals[project].orEmpty() - service
        s.copy(startRefusals = s.startRefusals.with(project, left))
    }

    /** A refused stop has no place under the service, so it's told like a refused Stop. */
    fun toggleAnswered(project: String?, service: String?, error: String?) {
        val toggle = if (project == null) {
            toggles.firstOrNull()
        } else {
            toggles.firstOrNull { it.project == project && it.service == service }
        }
        toggles.remove(toggle)
        if (error == null) return
        if (toggle == null) {
            if (project == null) alerts.showError(error)
            return
        }
        state.update { s ->
            val pending = s.pendingServiceToggle[toggle.project].orEmpty()
            val answered = pending[toggle.service] == toggle.desired
            val reasons = s.startRefusals[toggle.project].orEmpty()
            s.copy(
                pendingServiceToggle = if (answered) {
                    s.pendingServiceToggle + (toggle.project to pending - toggle.service)
                } else {
                    s.pendingServiceToggle
                },
                startRefusals = if (toggle.desired) {
                    s.startRefusals + (toggle.project to reasons + (toggle.service to error))
                } else {
                    s.startRefusals
                }
            )
        }
        if (!toggle.desired) alerts.showError(error)
    }

    fun restarting(project: String, service: String, running: Boolean) {
        restarts[project to service] = running
        trying(project, service)
    }

    fun isRestarting(project: String, service: String): Boolean =
        restarts[project to service] == true

    fun restartSettled(project: String, service: String) {
        restarts.remove(project to service)
    }

    /**
     * A restart is over with its answer; a Mac that names none may mean any that are out.
     * One the Mac refused is told under a service that isn't running, and like any other
     * failure while the old one still is.
     */
    fun restartAnswered(project: String?, service: String?, error: String?) {
        val named = if (project != null && service != null) project to service else null
        val asked = named?.let(::listOf) ?: restarts.keys.toList()
        restarts.keys.removeAll(asked.toSet())
        var told = false
        state.update { s ->
            asked.fold(s) { now, (name, wanted) ->
                val live = now.serviceRunning(name, wanted)
                val pending = now.pendingServiceToggle[name].orEmpty()
                val reasons = now.startRefusals[name].orEmpty()
                val under = error?.takeIf { named != null && !live }
                told = under != null
                now.copy(
                    pendingServiceToggle = if (error != null || live) {
                        now.pendingServiceToggle + (name to pending - wanted)
                    } else {
                        now.pendingServiceToggle
                    },
                    startRefusals = if (under != null) {
                        now.startRefusals + (name to reasons + (wanted to under))
                    } else {
                        now.startRefusals
                    }
                )
            }
        }
        if (error != null && !told) alerts.showError(error)
    }

    fun startAnswered(project: String?, error: String?) {
        val asked = if (project == null) starts.firstOrNull() else project.takeIf { it in starts }
        starts.remove(asked)
        if (error == null) return
        state.update { s ->
            if (asked == null || s.pendingRun[asked] != true) return@update s
            s.copy(pendingRun = s.pendingRun - asked)
        }
        alerts.showError(error)
    }

    /** The socket dropped: no answer is coming for what was asked on it. */
    fun linkLost() {
        toggles.clear()
        starts.clear()
        restarts.clear()
    }

    companion object {
        /** [state]'s refusals without the services that run now. */
        fun left(state: ProjectsState): Map<String, Map<String, String>> {
            var left = state.startRefusals
            for (p in state.projects) {
                val reasons = left[p.name] ?: continue
                left = left.with(p.name, reasons - p.liveServiceNames)
            }
            return left
        }

        private fun Map<String, Map<String, String>>.with(
            project: String,
            reasons: Map<String, String>
        ) = if (reasons.isEmpty()) this - project else this + (project to reasons)
    }
}
