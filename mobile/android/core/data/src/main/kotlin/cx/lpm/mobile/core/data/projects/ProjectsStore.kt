package cx.lpm.mobile.core.data.projects

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.clearStatus
import cx.lpm.mobile.core.data.client.removeProject
import cx.lpm.mobile.core.data.client.renameProject
import cx.lpm.mobile.core.data.client.requestJobs
import cx.lpm.mobile.core.data.client.requestProjects
import cx.lpm.mobile.core.data.client.requestServices
import cx.lpm.mobile.core.data.client.requestSidebar
import cx.lpm.mobile.core.data.client.requestStatus
import cx.lpm.mobile.core.data.client.restartService
import cx.lpm.mobile.core.data.client.setAutoPull
import cx.lpm.mobile.core.data.client.setWorkStatus
import cx.lpm.mobile.core.data.client.sidebarCreateFolder
import cx.lpm.mobile.core.data.client.sidebarDeleteFolder
import cx.lpm.mobile.core.data.client.sidebarMoveProject
import cx.lpm.mobile.core.data.client.sidebarRenameFolder
import cx.lpm.mobile.core.data.client.startProject
import cx.lpm.mobile.core.data.client.stopProject
import cx.lpm.mobile.core.data.client.stopRestarting
import cx.lpm.mobile.core.data.client.stopService
import cx.lpm.mobile.core.data.client.toggleService
import cx.lpm.mobile.core.data.config.ConfigDelete
import cx.lpm.mobile.core.data.mac.ProjectSnapshots
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.session.UndoWindow
import cx.lpm.mobile.core.data.startcheck.StartCheckStore
import cx.lpm.mobile.core.model.CopiesLeft
import cx.lpm.mobile.core.model.CopiesRequest
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectFolder
import cx.lpm.mobile.core.model.StatusEntry
import cx.lpm.mobile.core.model.WorkStatusInput
import cx.lpm.mobile.core.model.liveServiceNames
import cx.lpm.mobile.core.model.nextWorkStatus
import cx.lpm.mobile.core.model.startWaits
import cx.lpm.mobile.core.model.trimmingWhitespace
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * The projects list and everything done to it: start/stop, services, statuses,
 * folders, duplicates, renames and removal. Mutations the Mac confirms through the
 * projects push are shown at once (`pendingRun`, an optimistic status) and given
 * up on after a timeout so a lost request can't spin forever.
 */
class ProjectsStore(internal val session: MacSession) : SessionStore {
    internal val mutable = MutableStateFlow(ProjectsState())
    val state: StateFlow<ProjectsState> = mutable.asStateFlow()

    internal val client: LpmClient? get() = session.client
    private val copies = ProjectCopies(session, mutable)
    private val refusals = StartRefusals(mutable, session.alerts)

    /** The undo window of [PendingAgentArchive]. */
    internal val agentArchiveWindow = UndoWindow(session.scope)

    /** A project's status landed: the project with it, and the entries it had before. */
    internal var onStatusApplied: ((project: Project, before: List<StatusEntry>) -> Unit)? = null

    override fun wire(client: LpmClient) {
        val c = client
        c.onProjects = ::applyProjects
        c.onSidebar = { order, groups, pins -> applySidebar(order, groups, pins) }
        c.onSidebarChanged = { c.requestSidebar() }
        // A folder or pin reply carries the updated layout; a failure surfaces once, and
        // an optimistic pin the Mac refused comes back off.
        c.onSidebarMutation = { order, groups, pins, error ->
            if (error != null) {
                session.alerts.showError(error)
                c.requestSidebar()
            } else {
                applySidebar(order, groups, pins)
            }
        }
        // A rename succeeds silently (the projects push refreshes the label).
        c.onRenameProject = { _, error -> error?.let(session.alerts::showError) }
        // A refused About leaves the optimistic row wearing it, so re-ask for the list.
        c.onSetProjectAbout = { _, error ->
            if (error != null) {
                session.alerts.showError(error)
                this.client?.requestProjects()
            }
        }
        // Same for a refused choice of the copies' ports.
        c.onSetCopyPorts = { _, error ->
            if (error != null) {
                session.alerts.showError(error)
                this.client?.requestProjects()
            }
        }
        c.onCopyScripts = ::applyCopyScripts
        c.onRemoveWarning = session.alerts::showNotice
        c.onWorkStatusPalette = { statuses, order ->
            mutable.update { it.copy(workStatuses = statuses, workStatusOrder = order) }
        }
        // A refused status leaves the optimistic row wearing something the Mac never
        // wrote, so re-ask for the list rather than trusting the next push.
        c.onSetWorkStatus = { _, error ->
            if (error != null) {
                session.alerts.showError(error)
                this.client?.requestProjects()
            }
        }
        c.onAutoPullMode = { mode -> mutable.update { it.copy(autoPullMode = mode) } }
        c.onSeenAgentsShown = { shown -> mutable.update { it.copy(seenAgentsShown = shown) } }
        c.onKeepFinishedAgents = { keep -> mutable.update { it.copy(keepFinishedAgents = keep) } }
        c.onVideoQuality = { quality -> mutable.update { it.copy(videoQuality = quality) } }
        // Same for a refused auto pull choice.
        c.onSetAutoPull = { _, error ->
            if (error != null) {
                session.alerts.showError(error)
                this.client?.requestProjects()
            }
        }
        c.onStartReply = refusals::startAnswered
        c.onToggleReply = refusals::toggleAnswered
        c.onRestartReply = refusals::restartAnswered
        c.onProjectsChanged = {
            c.requestProjects()
            c.requestSidebar()
            c.requestJobs()
        }
        c.onStatusChanged = { project -> c.requestStatus(project) }
        c.onStatus = { project, entries, seen, scheduled ->
            // Before the list changes, so the withdrawal it sets off sees the banner updated.
            state.value.project(project)?.let {
                onStatusApplied?.invoke(it.withStatus(entries, seen), it.statusEntries)
            }
            updateProject(project) { it.withStatus(entries, seen, scheduled) }
        }
        c.onActionError = session.alerts::showError
        c.onSendQueueFull = { session.alerts.showError(SEND_QUEUE_FULL) }
        c.onDuplicateDefaults = { excludeUncommitted, reinstallDeps, pullLatest ->
            mutable.update {
                it.copy(
                    duplicateDefaults = it.duplicateDefaults.copy(
                        excludeUncommitted = excludeUncommitted,
                        reinstallDeps = reinstallDeps,
                        pullLatest = pullLatest
                    )
                )
            }
        }
        c.onDuplicateProgress = { done, total, name ->
            mutable.update {
                val progress = it.duplicateProgress?.copy(done = done, total = total)
                    ?: DuplicateProgress(source = name, done = done, total = total)
                it.copy(duplicateProgress = progress)
            }
        }
        c.onDuplicateDone = copies::done
        c.onServices = { project, running, services, error ->
            if (error == null) {
                mutable.update {
                    it.copy(
                        services = it.services + (project to services),
                        servicesRunning = it.servicesRunning + (project to running)
                    )
                }
            }
        }
    }

    override fun reset() {
        agentArchiveWindow.cancel()
        copies.reset()
        refusals.linkLost()
        mutable.value = ProjectsState()
    }

    override fun onConnectionReset() = refusals.linkLost()

    override fun flushPending() = finishPendingAgentArchive()

    internal fun setPendingAgentArchive(pending: PendingAgentArchive?) =
        mutable.update { it.copy(pendingAgentArchive = pending) }

    internal fun setPins(pins: List<String>) = mutable.update { it.copy(pins = pins) }

    private fun applySidebar(
        order: List<String>,
        groups: List<ProjectFolder>,
        pins: List<String>?
    ) = mutable.update { it.copy(sidebarOrder = order, groups = groups, pins = pins.orEmpty()) }

    private fun applyProjects(all: List<Project>) {
        val projects = state.value.heldDelete?.hiddenFrom(all) ?: all
        mutable.update { it.copy(projects = projects, projectsLoaded = true) }
        session.link.update { it.copy(listAsOf = null) }
        // Waiting actions go out against the live list, not the saved one.
        val c = client
        if (session.state.value.isReady && c != null && !session.link.state.value.pairing) {
            session.link.flushQueued(c)
        }
        mutable.update { s ->
            val pendingRun = s.pendingRun.filter { (name, desired) ->
                projects.none { it.name == name && it.running == desired }
            }
            val toggles = s.pendingServiceToggle.mapValues { (name, pending) ->
                val project = projects.firstOrNull { it.name == name } ?: return@mapValues pending
                val runningNow = project.liveServiceNames
                pending.filter { (service, desired) ->
                    (service in runningNow) != desired || refusals.isRestarting(name, service)
                }
            }
            s.copy(
                pendingRun = pendingRun,
                pendingServiceToggle = toggles,
                startRefusals = StartRefusals.left(s)
            )
        }
    }

    /** Show the saved list (without its agents' states) until a live one arrives. */
    fun restore(snapshot: ProjectSnapshots.Snapshot) = mutable.update {
        it.copy(
            projects = snapshot.projects.map { p -> p.withStatus(emptyList(), emptyList()) },
            workStatuses = snapshot.workStatuses,
            workStatusOrder = snapshot.workStatusOrder,
            autoPullMode = snapshot.autoPullMode,
            videoQuality = snapshot.videoQuality,
            sidebarOrder = snapshot.sidebarOrder,
            groups = snapshot.groups,
            pins = snapshot.pins
        )
    }

    /** Takes what was deleted out of sight until its undo passes; null once it has. */
    internal fun holdDelete(held: ConfigDelete?) = mutable.update {
        it.copy(heldDelete = held, projects = held?.hiddenFrom(it.projects) ?: it.projects)
    }

    /** Wear a change the Mac hasn't confirmed yet; its projects push replaces it. */
    fun updateProject(name: String, change: (Project) -> Project) = mutable.update { s ->
        s.copy(projects = s.projects.map { if (it.name == name) change(it) else it })
    }

    /** Waits, in a sheet, while something its services need is missing. */
    fun startProject(project: Project, profile: String = "") {
        if (startHeld(project.name)) return
        session.whenConnected(startVerb(profile), project.name) {
            session.store<StartCheckStore>().begin(project, profile)
        }
    }

    /** Runs again what a project started, once all of it has ended. */
    fun restartProject(project: Project) {
        if (project.activeProfile.isEmpty() && project.services.isNotEmpty()) {
            project.services.forEach { restartService(project.name, it.name) }
        } else {
            startProject(project, project.activeProfile)
        }
    }

    /** Starts it as it is. */
    internal fun launch(project: String, profile: String) {
        session.whenConnected(startVerb(profile), project) { c ->
            markRunPending(project, desired = true)
            refusals.starting(project)
            c.startProject(project, profile)
        }
    }

    /**
     * Says why the project can't start yet, when it can't: its folder is gone, or it's a
     * copy that has to be set up first.
     */
    private fun startHeld(name: String): Boolean {
        val project = state.value.project(name)?.takeIf { it.startWaits } ?: return false
        session.alerts.showNotice(
            project.folderGone?.let { "lpm can't find $it. It may have been moved or deleted." }
                ?: "${project.label} is still being set up. Start it once that's done."
        )
        return true
    }

    private fun startVerb(profile: String) = if (profile.isEmpty()) "Start" else "Start $profile"

    fun stopProject(project: Project) {
        session.whenConnected("Stop", project.name) { c ->
            markRunPending(project.name, desired = false)
            c.stopProject(project.name)
        }
    }

    // Spin until the projects push confirms the desired state, or give up.
    private fun markRunPending(name: String, desired: Boolean) {
        mutable.update { it.copy(pendingRun = it.pendingRun + (name to desired)) }
        session.scope.launch {
            delay(PENDING_TIMEOUT_MS)
            if (state.value.pendingRun[name] == desired) {
                mutable.update { it.copy(pendingRun = it.pendingRun - name) }
            }
        }
    }

    /** Start/stop one service. A start waits, in a sheet, while a port it needs is taken. */
    fun toggleService(project: String, service: String) {
        if (state.value.serviceRunning(project, service)) {
            moveService(project, service, desired = false)
            return
        }
        if (startHeld(project)) return
        session.whenConnected("Start $service", project) {
            val known = state.value.project(project)
            if (known == null) {
                launchService(project, service)
            } else {
                session.store<StartCheckStore>().beginService(known, service)
            }
        }
    }

    /** Starts it as it is. */
    internal fun launchService(project: String, service: String) =
        moveService(project, service, desired = true)

    /** The row spins until the projects push confirms it. */
    private fun moveService(project: String, service: String, desired: Boolean) {
        val verb = (if (desired) "Start" else "Stop") + " " + service
        session.whenConnected(verb, project) { c ->
            // A wait for the Mac can outlast the list it was tapped on; the wire verb
            // toggles, so only send it while it still moves the right way.
            if (state.value.serviceRunning(project, service) == desired) return@whenConnected
            markServicePending(project, service, desired)
            // A Mac that has `stopService` stops without the toggle's guessing.
            if (!desired && canRestartServices) {
                c.stopService(project, service)
            } else {
                refusals.toggling(project, service, desired)
                c.toggleService(project, service)
            }
        }
    }

    /**
     * Run a service again: one that ended, or one still running. A Mac without
     * `restartService` starts an ended service through the toggle instead.
     */
    fun restartService(project: String, service: String) {
        session.whenConnected("Restart $service", project) { c ->
            markServicePending(project, service, desired = true)
            if (canRestartServices) {
                val running = state.value.serviceRunning(project, service)
                refusals.restarting(project, service, running)
                c.restartService(project, service)
            } else if (!state.value.serviceRunning(project, service)) {
                refusals.toggling(project, service, desired = true)
                c.toggleService(project, service)
            }
        }
    }

    /** Stop a service whatever its state, clearing one that ended. */
    fun stopService(project: String, service: String) {
        session.whenConnected("Stop $service", project) { c ->
            if (!canRestartServices) return@whenConnected
            markServicePending(project, service, desired = false)
            c.stopService(project, service)
        }
    }

    /** Leave a crashed service down instead of having the Mac start it again. */
    fun stopRestarting(project: String, service: String) {
        session.whenConnected("Stop trying $service", project) { c ->
            c.stopRestarting(project, service)
        }
    }

    /** The Mac answers `restartService` and `stopService` and reports services that ended. */
    val canRestartServices: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.SERVICE_RESTART_FEATURE) == true

    /** Deleting a running service stops it first; an older Mac leaves it running. */
    val stopsDeletedServices: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.START_CHECK_SERVICE_FEATURE) == true

    /** Saving a service can also put it in profiles; an older Mac would drop them. */
    val setsServiceProfiles: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.SERVICE_PROFILES_FEATURE) == true

    private fun markServicePending(project: String, service: String, desired: Boolean) {
        setServiceToggle(project, service, desired)
        session.scope.launch {
            delay(PENDING_TIMEOUT_MS)
            if (state.value.pendingServiceToggle[project]?.get(service) == desired) {
                setServiceToggle(project, service, null)
                refusals.restartSettled(project, service)
            }
        }
    }

    private fun setServiceToggle(project: String, service: String, desired: Boolean?) =
        mutable.update { s ->
            val current = s.pendingServiceToggle[project].orEmpty()
            val next = if (desired == null) current - service else current + (service to desired)
            s.copy(pendingServiceToggle = s.pendingServiceToggle + (project to next))
        }

    /**
     * Clone a project with the chosen options. Each copy streams in through the
     * projects-changed push; a failure surfaces as an alert.
     */
    fun duplicateProject(project: Project, options: DuplicateOptions, runsHere: Boolean = false) =
        copies.make(CopiesRequest(project, options, runsHere))

    fun resumeCopies(left: CopiesLeft) = copies.resume(left)

    fun dismissCopiesStopped() = mutable.update { it.copy(copiesStopped = null) }

    fun closeCopiesAgain() = mutable.update { it.copy(copiesAgain = null) }

    internal fun noteRemoving(copies: List<Project>) = mutable.update { s ->
        s.copy(removedHere = s.removedHere + copies.associate { it.name to it.parentName })
    }

    /** Rename a project's label; an empty name clears it back to the id. */
    fun renameProject(project: Project, name: String) {
        val trimmed = name.trimmingWhitespace()
        if (trimmed == project.label) return
        client?.renameProject(project.name, trimmed)
    }

    /**
     * Set (or, with null, clear) a project's work status. The row wears it at once;
     * the projects push replaces it with what the Mac wrote.
     */
    fun setWorkStatus(project: String, input: WorkStatusInput?) {
        val now = session.env.clock.millis()
        updateProject(project) { it.withWorkStatus(nextWorkStatus(it.workStatus, input, now)) }
        client?.setWorkStatus(project, input)
    }

    /**
     * Set (or, with null, clear so it follows) a project's own auto pull choice. The
     * menu shows it at once; the projects push replaces it with what the Mac wrote.
     */
    fun setAutoPull(project: String, value: Boolean?) {
        updateProject(project) { it.withAutoPull(value) }
        client?.setAutoPull(project, value)
    }

    // Sidebar folders; each reply carries the updated layout.

    fun createFolder(name: String) {
        val trimmed = name.trimmingWhitespace()
        if (trimmed.isEmpty()) return
        client?.sidebarCreateFolder(trimmed)
    }

    fun renameFolder(folder: ProjectFolder, newName: String) {
        val trimmed = newName.trimmingWhitespace()
        if (trimmed.isEmpty() || trimmed == folder.name) return
        client?.sidebarRenameFolder(folder.id, folder.name, trimmed)
    }

    fun deleteFolder(folder: ProjectFolder) {
        client?.sidebarDeleteFolder(folder.id, folder.name)
    }

    /** Move a project into a folder, or to the top level with null. */
    fun moveProject(project: Project, folder: ProjectFolder?) {
        client?.sidebarMoveProject(project.name, folder?.name, folder?.id)
    }

    /** Move a project into the folder named [name], created if there's none. */
    fun moveProjectToNamed(project: Project, name: String) {
        client?.sidebarMoveProject(project.name, name, null)
    }

    fun loadServices(project: String) {
        client?.requestServices(project)
    }

    /** Pull to refresh: re-request when live, else reconnect; then let it land. */
    suspend fun refresh() {
        val c = client
        if (session.state.value.isReady && c != null) {
            c.requestProjects()
            c.requestSidebar()
        } else {
            session.reconnectIfNeeded()
        }
        delay(REFRESH_SETTLE_MS)
    }

    /**
     * Retire the finish or problem a terminal shows, as clicking its tab does on the
     * desktop. A wait stays: the agent still asks.
     */
    fun markTerminalSeen(project: String, paneId: String) {
        val entries = state.value.project(project)?.statusEntries.orEmpty()
        val seen = entries.filter {
            it.paneID == paneId &&
                (it.value == "Done" || it.value == "Error")
        }
            .map { it.value }
            .toSet()
        if (seen.isNotEmpty()) dropAgentStatus(project, paneId, seen)
    }

    private fun dropAgentStatus(project: String, paneId: String, values: Set<String>) {
        settleAgentStatus(project) { it.paneID == paneId && it.value in values }
        values.forEach { client?.clearStatus(project, paneId, it) }
    }

    companion object {
        const val SEND_QUEUE_FULL = "Not connected — action not sent."
        private const val PENDING_TIMEOUT_MS = 12_000L
        private const val REFRESH_SETTLE_MS = 500L
    }
}
