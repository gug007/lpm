package cx.lpm.mobile.core.data.config

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.cloneProject
import cx.lpm.mobile.core.data.client.createProject
import cx.lpm.mobile.core.data.client.createSshProject
import cx.lpm.mobile.core.data.client.deleteAction
import cx.lpm.mobile.core.data.client.deleteProfile
import cx.lpm.mobile.core.data.client.deleteService
import cx.lpm.mobile.core.data.client.makeDir
import cx.lpm.mobile.core.data.client.requestActionBody
import cx.lpm.mobile.core.data.client.requestConfig
import cx.lpm.mobile.core.data.client.requestDirs
import cx.lpm.mobile.core.data.client.requestProjects
import cx.lpm.mobile.core.data.client.requestServiceBody
import cx.lpm.mobile.core.data.client.requestSidebar
import cx.lpm.mobile.core.data.client.requestSshHosts
import cx.lpm.mobile.core.data.client.saveAction
import cx.lpm.mobile.core.data.client.saveConfig
import cx.lpm.mobile.core.data.client.saveProfile
import cx.lpm.mobile.core.data.client.saveService
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.GenerationTimeout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.session.UndoWindow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.JsonObject

/**
 * Adding projects and editing their configuration from the phone (iOS `AppModel`'s
 * config area): every request is guarded by a timeout so a silent Mac surfaces an
 * error rather than a spinner that never stops.
 */
class ProjectConfigStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(ProjectConfigState())
    val state: StateFlow<ProjectConfigState> = mutable.asStateFlow()

    private val timeout = GenerationTimeout<String>(session.scope)
    private val deletion = UndoWindow(session.scope)
    private val waiting = mutableListOf<(LpmClient) -> Unit>()
    private val client: LpmClient? get() = session.client
    private val projects: ProjectsStore get() = session.store()

    override fun wire(client: LpmClient) {
        val c = client
        c.onListDirs = { listing, error ->
            timeout.cancel(DIRS)
            mutable.update {
                if (listing != null) {
                    it.copy(dirListingLoading = false, dirListing = listing, dirListingError = null)
                } else {
                    it.copy(dirListingLoading = false, dirListingError = error ?: NO_FOLDERS)
                }
            }
        }
        c.onMakeDir = { listing, error ->
            timeout.cancel(MAKE_DIR)
            mutable.update {
                if (listing != null) {
                    it.copy(dirListing = listing, dirListingError = null)
                } else {
                    it.copy(newDirError = error ?: NO_NEW_FOLDER)
                }
            }
        }
        c.onListSshHosts = { hosts, error ->
            timeout.cancel(SSH_HOSTS)
            mutable.update {
                if (error != null) {
                    it.copy(sshHostsLoaded = true, sshHostsError = error)
                } else {
                    it.copy(sshHostsLoaded = true, sshHosts = hosts, sshHostsError = null)
                }
            }
        }
        c.onReadConfig = { _, _, content, available, shared, error ->
            timeout.cancel(READ_CONFIG)
            mutable.update {
                if (error != null) {
                    it.copy(configTextLoading = false, configTextError = error)
                } else {
                    it.copy(
                        configTextLoading = false,
                        configText = content,
                        configAvailable = available,
                        configShared = shared,
                        configTextError = null
                    )
                }
            }
        }
        wireBodies(c)
        c.onCreateProject = { _, error -> finishMutation(error, c) }
        c.onCreateSshProject = { _, error -> finishMutation(error, c) }
        c.onCloneProject = { _, error -> finishMutation(error, c) }
        c.onSaveConfig = { _, _, name, error ->
            if (error == null && name.isNotEmpty()) mutable.update { it.copy(savedName = name) }
            finishMutation(error, c)
        }
        c.onSaveService = { _, _, error -> finishMutation(error, c) }
        c.onDeleteService = { _, _, error -> finishDelete(error, c) }
        c.onSaveProfile = { _, _, error -> finishMutation(error, c) }
        c.onDeleteProfile = { _, _, error -> finishDelete(error, c) }
        c.onSaveAction = { _, _, error -> finishMutation(error, c) }
        c.onDeleteAction = { _, _, error -> finishDelete(error, c) }
    }

    private fun wireBodies(c: LpmClient) {
        c.onServiceBody = { _, _, body, source, error ->
            timeout.cancel(SERVICE_BODY)
            mutable.update {
                if (error != null) {
                    it.copy(serviceBodyLoading = false, serviceBodyError = error)
                } else {
                    it.copy(
                        serviceBodyLoading = false,
                        serviceBody = body,
                        serviceBodySource = source
                    )
                }
            }
        }
        c.onActionBody = { _, _, body, section, source, error ->
            timeout.cancel(ACTION_BODY)
            mutable.update {
                if (error != null) {
                    it.copy(actionBodyLoading = false, actionBodyError = error)
                } else {
                    it.copy(
                        actionBodyLoading = false,
                        actionBody = body,
                        actionBodySection = section,
                        actionBodySource = source
                    )
                }
            }
        }
    }

    // The done-token survives a reset, so a sheet waiting on a write never takes an
    // older token for its own.
    override fun reset() {
        timeout.cancelAll()
        deletion.cancel()
        waiting.clear()
        mutable.update { ProjectConfigState(mutationDoneToken = it.mutationDoneToken) }
    }

    /** One level of the Mac's folders for the folder browser; `~` is the Mac's home. */
    fun loadDirs(path: String) {
        mutable.update { it.copy(dirListingLoading = true, dirListingError = null) }
        client?.requestDirs(path)
        timeout.arm(DIRS, TIMEOUT_MS) {
            if (!state.value.dirListingLoading) return@arm
            mutable.update { it.copy(dirListingLoading = false, dirListingError = NO_REPLY) }
        }
    }

    /** A typed path that didn't open is given up; the browser stays where it was. */
    fun forgetDirsError() = mutable.update { it.copy(dirListingError = null) }

    val canMakeDirs: Boolean
        get() = client?.hostFeatures?.contains(LpmClient.MAKE_DIR_FEATURE) == true

    /** Make a folder inside the one the browser shows; the browser then opens it. */
    fun makeDir(name: String) {
        val path = state.value.dirListing?.path ?: return
        forgetNewDirError()
        client?.makeDir(path, name)
        timeout.arm(MAKE_DIR, TIMEOUT_MS) { mutable.update { it.copy(newDirError = NO_REPLY) } }
    }

    fun forgetNewDirError() = mutable.update { it.copy(newDirError = null) }

    /** The Mac's `~/.ssh/config` hosts, for the SSH project form. */
    fun loadSshHosts() {
        mutable.update { it.copy(sshHostsError = null) }
        client?.requestSshHosts()
        timeout.arm(SSH_HOSTS, TIMEOUT_MS) {
            if (state.value.sshHostsLoaded) return@arm
            mutable.update { it.copy(sshHostsLoaded = true, sshHostsError = NO_REPLY) }
        }
    }

    /** A config layer's raw text to seed the YAML editor; the old text goes first. */
    fun readConfig(project: String, layer: String) {
        mutable.update {
            it.copy(
                configText = null,
                configAvailable = true,
                configShared = null,
                configTextLoading = true,
                configTextError = null
            )
        }
        afterDelete { it.requestConfig(project, layer) }
        timeout.arm(READ_CONFIG, TIMEOUT_MS) {
            if (!state.value.configTextLoading) return@arm
            mutable.update { it.copy(configTextLoading = false, configTextError = NO_REPLY) }
        }
    }

    /** Fetch one service's mapping to seed the service form. */
    fun loadServiceBody(project: String, key: String) {
        mutable.update {
            it.copy(
                serviceBody = null,
                serviceBodySource = "",
                serviceBodyLoading = true,
                serviceBodyError = null
            )
        }
        client?.requestServiceBody(project, key)
        timeout.arm(SERVICE_BODY, TIMEOUT_MS) {
            if (!state.value.serviceBodyLoading) return@arm
            mutable.update { it.copy(serviceBodyLoading = false, serviceBodyError = NO_REPLY) }
        }
    }

    /** A new service form starts from nothing. */
    fun clearServiceBody() = mutable.update { it.copy(serviceBody = null, serviceBodySource = "") }

    fun dismissServiceBodyError() = mutable.update { it.copy(serviceBodyError = null) }

    /** Fetch one action's mapping to seed the action form; [key] may be `parent:child`. */
    fun loadActionBody(project: String, key: String) {
        mutable.update {
            it.copy(
                actionBody = null,
                actionBodySection = "actions",
                actionBodySource = "",
                actionBodyLoading = true,
                actionBodyError = null
            )
        }
        client?.requestActionBody(project, key)
        timeout.arm(ACTION_BODY, TIMEOUT_MS) {
            if (!state.value.actionBodyLoading) return@arm
            mutable.update { it.copy(actionBodyLoading = false, actionBodyError = NO_REPLY) }
        }
    }

    /** A new action form starts from nothing. */
    fun clearActionBody() = mutable.update { it.copy(actionBody = null) }

    fun dismissActionBodyError() = mutable.update { it.copy(actionBodyError = null) }

    /** A new project, or an existing folder adopted, rooted at [root]. */
    fun createProject(name: String, root: String) {
        mutate { it.createProject(name, root) }
    }

    /** A project on an SSH host; [ssh] is the form's `host`/`user`/`port`/`key`/`dir`. */
    fun createSshProject(name: String, ssh: JsonObject) {
        mutate { it.createSshProject(name, ssh) }
    }

    /** A clone of [url] into `destParent/name`; the network can take a while, so it waits longer. */
    fun cloneProject(name: String, url: String, branch: String, destParent: String) {
        mutate(CLONE_TIMEOUT_MS) { it.cloneProject(name, url, branch, destParent) }
    }

    /** Write a layer's raw text; the reply names the project, renamed by a `name:` edit. */
    fun saveConfig(project: String, layer: String, content: String) {
        mutable.update { it.copy(savedName = null) }
        mutate { it.saveConfig(project, layer, content) }
    }

    /**
     * Create or update a service; a [previousKey] that differs renames it and
     * rewrites every reference. [payload] is the form's managed fields, and [profiles]
     * the ones it starts with; null leaves them as they are.
     */
    fun saveService(
        project: String,
        key: String,
        payload: JsonObject,
        previousKey: String?,
        profiles: List<String>? = null
    ) {
        mutate { it.saveService(project, key, payload, previousKey, profiles) }
    }

    fun deleteService(project: String, key: String) {
        sendDelete { it.deleteService(project, key) }
    }

    /** Create or update a profile's ordered [services]; a [previousName] that differs renames it. */
    fun saveProfile(project: String, name: String, services: List<String>, previousName: String?) {
        mutate { it.saveProfile(project, name, services, previousName) }
    }

    fun deleteProfile(project: String, name: String) {
        sendDelete { it.deleteProfile(project, name) }
    }

    /**
     * Create or update an action from the form's full [payload]; a [previousKey] that
     * differs renames it, keeping its [section].
     */
    fun saveAction(
        project: String,
        key: String,
        payload: JsonObject,
        previousKey: String?,
        section: String?
    ) {
        mutate { it.saveAction(project, key, payload, previousKey, section) }
    }

    fun deleteAction(project: String, key: String) {
        sendDelete { it.deleteAction(project, key) }
    }

    /**
     * Deletes it: it leaves the lists at once but reaches the Mac only once the undo window
     * passes, so Undo has nothing to put back there.
     */
    fun deleteHeld(kind: ConfigDelete.Kind, project: String, key: String) {
        flushPending()
        val original = projects.state.value.project(project) ?: return
        val label = original.actions.firstOrNull {
            kind == ConfigDelete.Kind.Action &&
                it.name == key
        }
        val held = ConfigDelete(kind, original, key, label?.label ?: key)
        projects.holdDelete(held)
        mutable.update { it.copy(mutationDoneToken = it.mutationDoneToken + 1) }
        deletion.restart(::flushPending)
    }

    fun undoDelete() {
        val held = takeHeldDelete() ?: return
        projects.updateProject(held.project.name, held::putBack)
        client?.requestProjects()
    }

    /** Sends the delete still waiting on its undo now. */
    override fun flushPending() {
        val held = takeHeldDelete() ?: return
        when (held.kind) {
            ConfigDelete.Kind.Service -> deleteService(held.project.name, held.key)
            ConfigDelete.Kind.Profile -> deleteProfile(held.project.name, held.key)
            ConfigDelete.Kind.Action -> deleteAction(held.project.name, held.key)
        }
    }

    private fun takeHeldDelete(): ConfigDelete? {
        deletion.cancel()
        val held = projects.state.value.heldDelete ?: return null
        projects.holdDelete(null)
        return held
    }

    fun dismissMutationError() = mutable.update { it.copy(mutationError = null) }

    private fun mutate(millis: Long = TIMEOUT_MS, send: (LpmClient) -> Unit) {
        mutable.update { it.copy(mutationInFlight = true, mutationError = null) }
        timeout.arm(MUTATION, millis) {
            if (!state.value.mutationInFlight) return@arm
            mutable.update { it.copy(mutationInFlight = false, mutationError = NO_REPLY) }
        }
        afterDelete(send)
    }

    // Without an error of its own: one sent while the link is down goes out once it's back.
    private fun sendDelete(send: (LpmClient) -> Unit) {
        val c = client ?: return
        mutable.update { it.copy(deletesInFlight = it.deletesInFlight + 1) }
        timeout.arm(DELETE, TIMEOUT_MS) {
            mutable.update { it.copy(deletesInFlight = 0) }
            waiting.clear()
        }
        send(c)
    }

    // Runs [send] once the Mac has answered the deletes made here. Sent beside one, a
    // save could be written over, and a file read could still have the entry.
    private fun afterDelete(send: (LpmClient) -> Unit) {
        flushPending()
        if (state.value.deletesInFlight > 0) waiting += send else client?.let(send)
    }

    // A write's reply: drop the spinner, then surface the error or dismiss the sheet
    // and refresh the list so the edit shows at once.
    private fun finishMutation(error: String?, c: LpmClient) {
        timeout.cancel(MUTATION)
        if (error != null) {
            mutable.update { it.copy(mutationInFlight = false, mutationError = error) }
            return
        }
        mutable.update {
            it.copy(mutationInFlight = false, mutationDoneToken = it.mutationDoneToken + 1)
        }
        c.requestProjects()
        c.requestSidebar()
    }

    // An editor waits on its own save, so a delete never closes one.
    private fun finishDelete(error: String?, c: LpmClient) {
        mutable.update { it.copy(deletesInFlight = (it.deletesInFlight - 1).coerceAtLeast(0)) }
        if (error != null) session.alerts.showError(error)
        if (state.value.deletesInFlight == 0) {
            timeout.cancel(DELETE)
            val sends = waiting.toList()
            waiting.clear()
            sends.forEach { it(c) }
        }
        c.requestProjects()
        c.requestSidebar()
    }

    private companion object {
        const val DIRS = "dirs"
        const val MAKE_DIR = "makeDir"
        const val NO_NEW_FOLDER = "Couldn't create the folder."
        const val SSH_HOSTS = "sshHosts"
        const val READ_CONFIG = "readConfig"
        const val SERVICE_BODY = "serviceBody"
        const val ACTION_BODY = "actionBody"
        const val MUTATION = "mutation"
        const val DELETE = "delete"
        const val TIMEOUT_MS = 20_000L
        const val CLONE_TIMEOUT_MS = 120_000L
        const val NO_REPLY = "The Mac didn't respond. Try again."
        const val NO_FOLDERS = "Couldn't list folders."
    }
}
