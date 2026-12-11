package cx.lpm.mobile.feature.mac.data

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.updateCancel
import cx.lpm.mobile.core.data.client.updateCheck
import cx.lpm.mobile.core.data.client.updateInstall
import cx.lpm.mobile.core.data.client.updateSchedule
import cx.lpm.mobile.core.data.client.updateUnschedule
import cx.lpm.mobile.core.data.link.macLabel
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.BusyAgentPlace
import cx.lpm.mobile.core.model.MacBuild
import cx.lpm.mobile.core.model.MacUpdateCheck
import cx.lpm.mobile.core.model.MacUpdateStep
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ScheduledUpdate
import cx.lpm.mobile.core.model.busyAgentPlaces
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * lpm on the session's Mac: the release it runs, a newer one when there is one and
 * whether now is a good time for it, and an install of it there, running or waiting —
 * started from this phone, another phone, or the Mac itself. The Mac owns the install;
 * this mirrors what it reports (iOS `MacUpdateStore`).
 */
class MacUpdateStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(MacUpdateState())
    val state: StateFlow<MacUpdateState> = mutable.asStateFlow()

    // What the Mac ran when the install began. Coming back on anything else is the
    // update having landed.
    private var from: String? = null
    private var giveUp: Job? = null
    private var fade: Job? = null
    private var lookupFade: Job? = null
    private var recheck: Job? = null
    private var watching: Job? = null

    // The agents mid-task when the verdict was last asked for.
    private var busySeen: List<BusyAgentPlace>? = null

    private val projects: List<Project> get() = session.store<ProjectsStore>().state.value.projects

    /**
     * Where agents are mid-task now, which the restart an update ends in would cut
     * off: nowhere on a Mac that keeps them running through it.
     */
    val busyPlaces: List<BusyAgentPlace>
        get() = if (state.value.keepsAgents) {
            emptyList()
        } else {
            busyAgentPlaces(projects)
        }

    override fun wire(client: LpmClient) {
        client.onBuild = { build ->
            if (client === session.client && !session.state.value.demoMode) noteBuild(build)
        }
        client.onUpdateCheck = { if (client === session.client) apply(it) }
        client.onUpdateProgress = { if (client === session.client) apply(it) }
        client.onUpdateInstall = { _, error -> if (client === session.client) finished(error) }
        client.onUpdateCancel = { stopping ->
            if (client === session.client &&
                !stopping
            ) {
                mutable.update { it.copy(cancelling = false) }
            }
        }
        client.onUpdateScheduled = { if (client === session.client) noteScheduled(it) }
        client.onUpdateSchedule = { scheduled, error ->
            if (client === session.client) scheduleAnswered(scheduled, error)
        }
        client.onUpdateUnschedule = { if (client === session.client) unscheduleAnswered() }
        if (watching == null) watching = session.scope.launch { watchWork() }
    }

    override fun reset() {
        cancelTimers()
        watching?.cancel()
        watching = null
        from = null
        busySeen = null
        mutable.value = MacUpdateState()
    }

    override fun onConnectionReset() {
        mutable.update { it.copy(cancelling = false, scheduling = false) }
        recheck?.cancel()
        clearLookup()
        if (state.value.phase != MacUpdatePhase.Installing) return
        mutable.update { it.copy(phase = MacUpdatePhase.Restarting) }
        giveUp?.cancel()
        giveUp = session.scope.launch {
            delay(RESTART_GRACE_MS)
            if (state.value.phase == MacUpdatePhase.Restarting) settle()
        }
    }

    // MARK: from the Mac

    fun noteBuild(build: MacBuild?) {
        val current = build?.version
        val origin = from
        if (current != null && origin != null && current != origin &&
            state.value.phase?.inProgress == true
        ) {
            land(current)
        }
        val canUpdate = build?.selfUpdate ?: false
        mutable.update {
            it.copy(
                version = current,
                canUpdate = canUpdate,
                dismissed = session.preferences.string(dismissKey),
                newer = if (canUpdate) it.newer else null
            )
        }
        if (canUpdate) {
            recheck?.cancel()
            session.client?.updateCheck()
        }
    }

    fun apply(check: MacUpdateCheck) {
        mutable.update {
            it.copy(
                version = check.currentVersion ?: it.version,
                newer = if (check.updateAvailable) check.latestVersion else null,
                keepsAgents = check.keepsAgents,
                impact = check.restart,
                scheduled = check.scheduled,
                landed = check.landed
            )
        }
        busySeen = if (check.restart == null) null else busyAgentPlaces(projects)
        if (state.value.lookup == MacUpdateLookup.Checking) answer(check)
        apply(check.step, caughtUp = true)
    }

    fun noteScheduled(scheduled: ScheduledUpdate?) {
        mutable.update { it.copy(scheduled = scheduled) }
    }

    fun scheduleAnswered(scheduled: ScheduledUpdate?, error: String?) {
        mutable.update {
            when {
                error != null -> it.copy(scheduling = false, error = error)
                scheduled != null -> it.copy(scheduling = false, scheduled = scheduled)
                else -> it.copy(scheduling = false)
            }
        }
    }

    fun unscheduleAnswered() {
        mutable.update { it.copy(scheduled = null) }
    }

    /**
     * The Mac's projects changed. Agents starting or finishing there move what updating
     * now would stop, so an offer asks the Mac again.
     */
    fun noteProjects() {
        val seen = busySeen ?: return
        val s = state.value
        if (!s.offering || s.impact == null) return
        if (busyAgentPlaces(projects) != seen) recheckSoon()
    }

    /** Back on screen: what ran while the app was away may have changed. */
    fun noteForeground() {
        val s = state.value
        if (s.offering && s.impact != null) recheckSoon()
    }

    /**
     * `caughtUp` is the Mac answering a reconnect: idle then means an install this
     * phone was following ended while it was away.
     */
    fun apply(step: MacUpdateStep, caughtUp: Boolean = false) {
        when (step.phase) {
            MacUpdateStep.Phase.Checking -> follow(MacUpdatePhase.Checking)

            MacUpdateStep.Phase.Downloading -> follow(MacUpdatePhase.Downloading(step.progress))

            MacUpdateStep.Phase.Installing -> {
                mutable.update { it.copy(cancelling = false) }
                follow(MacUpdatePhase.Installing)
            }

            MacUpdateStep.Phase.Idle -> {
                val phase = state.value.phase ?: return
                if (!phase.inProgress) return
                if (caughtUp &&
                    (phase == MacUpdatePhase.Installing || phase == MacUpdatePhase.Restarting)
                ) {
                    val mac = session.link.macLabel()
                    mutable.update {
                        it.copy(error = "The update didn't finish on $mac. Try again.")
                    }
                }
                settle()
            }
        }
    }

    fun finished(error: String?) {
        if (error != null) mutable.update { it.copy(error = error) }
        if (state.value.phase?.inProgress == true) settle()
    }

    // MARK: from this phone

    /** Asks the Mac for the newest release now, past the hour it keeps an answer. */
    fun checkNow() {
        if (!state.value.canCheck) return
        val client = session.client ?: return
        lookupFade?.cancel()
        mutable.update { it.copy(error = null, lookup = MacUpdateLookup.Checking) }
        client.updateCheck(force = true)
    }

    fun install() {
        if (!state.value.canInstall) return
        val client = session.client ?: return
        clearLookup()
        from = state.value.version
        mutable.update {
            it.copy(error = null, cancelling = false, phase = MacUpdatePhase.Checking)
        }
        client.updateInstall()
    }

    /**
     * Update When Done: the Mac installs once the work the restart would stop has
     * finished.
     */
    fun schedule() {
        val s = state.value
        if (!s.offering || s.scheduling) return
        val client = session.client ?: return
        clearLookup()
        mutable.update { it.copy(error = null, scheduling = true) }
        client.updateSchedule()
    }

    fun unschedule() {
        if (state.value.scheduled == null) return
        session.client?.updateUnschedule()
    }

    fun cancel() {
        val s = state.value
        if (s.phase?.cancellable != true || s.cancelling) return
        mutable.update { it.copy(cancelling = true) }
        session.client?.updateCancel()
    }

    fun dismiss() {
        val s = state.value
        when {
            s.lookup != null -> clearLookup()

            s.error != null -> mutable.update { it.copy(error = null) }

            else -> {
                mutable.update { it.copy(dismissed = s.newer) }
                session.preferences.setString(dismissKey, s.newer)
            }
        }
    }

    // MARK: -

    private val dismissKey: String
        get() {
            val s = session.state.value
            return PreferenceKeys.macUpdateDismissed(
                s.activeRecord?.serverId ?: s.activeMacId.orEmpty()
            )
        }

    /** A release turned up brings the bar back even if it was closed for it. */
    private fun answer(check: MacUpdateCheck) {
        val error = check.error
        when {
            error != null -> mutable.update { it.copy(lookup = MacUpdateLookup.Failed(error)) }

            state.value.newer != null -> {
                mutable.update { it.copy(lookup = null, dismissed = null) }
                session.preferences.remove(dismissKey)
            }

            else -> {
                mutable.update { it.copy(lookup = MacUpdateLookup.UpToDate) }
                lookupFade = session.scope.launch {
                    delay(UP_TO_DATE_FOR_MS)
                    if (state.value.lookup == MacUpdateLookup.UpToDate) clearLookup()
                }
            }
        }
    }

    /** What moves the verdict: agents starting or finishing, and the app coming back. */
    private suspend fun watchWork() = coroutineScope {
        launch {
            session.store<ProjectsStore>().state.map { it.projects }
                .distinctUntilChanged { old, new -> old === new }
                .collect { noteProjects() }
        }
        session.foreground.drop(1).filter { it }.collect { noteForeground() }
    }

    private fun recheckSoon() {
        recheck?.cancel()
        recheck = session.scope.launch {
            delay(RECHECK_AFTER_MS)
            val client = session.client
            if (!state.value.offering || !session.state.value.isReady || client == null) {
                return@launch
            }
            busySeen = busyAgentPlaces(projects)
            client.updateCheck()
        }
    }

    private fun clearLookup() {
        lookupFade?.cancel()
        mutable.update { it.copy(lookup = null) }
    }

    private fun follow(next: MacUpdatePhase) {
        clearLookup()
        if (from == null) from = state.value.version
        giveUp?.cancel()
        fade?.cancel()
        mutable.update { it.copy(phase = next) }
    }

    private fun settle() {
        giveUp?.cancel()
        from = null
        mutable.update { it.copy(phase = null, cancelling = false) }
    }

    private fun land(release: String) {
        settle()
        mutable.update {
            it.copy(
                newer = null,
                scheduled = null,
                error = null,
                phase = MacUpdatePhase.Updated(release)
            )
        }
        fade = session.scope.launch {
            delay(UPDATED_FOR_MS)
            if (state.value.phase is MacUpdatePhase.Updated) {
                mutable.update { it.copy(phase = null) }
            }
        }
    }

    private fun cancelTimers() {
        giveUp?.cancel()
        fade?.cancel()
        lookupFade?.cancel()
        recheck?.cancel()
    }

    internal companion object {
        /**
         * How long a Mac restarting lpm has to come back before the bar stops saying
         * so; the connection status explains the rest.
         */
        const val RESTART_GRACE_MS = 180_000L
        const val UPDATED_FOR_MS = 8_000L
        const val UP_TO_DATE_FOR_MS = 5_000L

        /** Agents change state in bursts; one look once they settle. */
        const val RECHECK_AFTER_MS = 1_000L
    }
}
