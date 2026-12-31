package cx.lpm.mobile.feature.config.add

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.config.ProjectConfigState
import cx.lpm.mobile.core.data.config.ProjectConfigStore
import cx.lpm.mobile.core.data.config.SshCheckState
import cx.lpm.mobile.core.data.config.SshCheckStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SshHostInfo
import cx.lpm.mobile.core.model.trimmingWhitespace
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

data class AddProjectUiState(
    val mode: AddProjectMode = AddProjectMode.Local,
    val draft: AddProjectDraft = AddProjectDraft(),
    val sshHosts: List<SshHostInfo> = emptyList(),
    val sshHostsLoaded: Boolean = false,
    val sshHostsError: String? = null,
    /** What the Mac found when it tried the server. */
    val sshCheck: SshCheckState = SshCheckState(),
    val saving: Boolean = false,
    val mutationError: String? = null,
    /** The Mac added it: the sheet goes. */
    val done: Boolean = false
) {
    val canCreate: Boolean get() = draft.isComplete(mode) && !busy

    /** The Mac is trying the server or adding the project. */
    val busy: Boolean get() = saving || sshCheck.checking

    val sshHostsLoading: Boolean
        get() = !sshHostsLoaded && sshHostsError == null && sshHosts.isEmpty()

    /**
     * The connection fields show once a host (or manual entry) is picked, or when the
     * Mac has no saved hosts or couldn't list them — the desktop's `showFields`.
     */
    val sshFieldsVisible: Boolean
        get() = draft.hostPick.isNotEmpty() ||
            sshHostsError != null ||
            (sshHostsLoaded && sshHosts.isEmpty())
}

/**
 * "Add Project…" (iOS `AddProjectSheet`): a folder on the Mac, a clone of a
 * repository, or a project on an SSH host. Each settles through the shared config
 * write, so the button spins while the Mac works and the sheet goes once it's done.
 */
@HiltViewModel
class AddProjectViewModel @Inject constructor(sessions: MacSessions) : ViewModel() {
    private val config: ProjectConfigStore? = sessions[SessionKey.Live]?.store()
    private val check: SshCheckStore? = sessions[SessionKey.Live]?.store()
    private val mode = MutableStateFlow(AddProjectMode.Local)
    private val draft = MutableStateFlow(
        AddProjectDraft(
            takenNames = sessions[SessionKey.Live]?.store<ProjectsStore>()?.state?.value
                ?.projects.orEmpty().map { it.name }.toSet()
        )
    )

    // The done-token at the last Create; a higher one means the Mac added it.
    private var pendingToken: Int? = null

    val uiState: StateFlow<AddProjectUiState> = combine(
        mode,
        draft,
        config?.state ?: flowOf(ProjectConfigState()),
        check?.state ?: flowOf(SshCheckState())
    ) { m, d, c, k ->
        AddProjectUiState(
            mode = m,
            draft = d,
            sshHosts = c.sshHosts,
            sshHostsLoaded = c.sshHostsLoaded,
            sshHostsError = c.sshHostsError,
            sshCheck = k,
            saving = c.mutationInFlight,
            mutationError = c.mutationError,
            done = pendingToken?.let { c.mutationDoneToken > it } == true
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), AddProjectUiState())

    private val hosts: List<SshHostInfo> get() = config?.state?.value?.sshHosts.orEmpty()

    fun selectMode(next: AddProjectMode) {
        if (next == mode.value) return
        check?.clear()
        mode.value = next
        draft.update { it.rederived(next) }
        if (next == AddProjectMode.Ssh) config?.loadSshHosts()
    }

    fun pickLocalRoot(path: String) = draft.update {
        it.copy(localRoot = path).rederived(mode.value)
    }

    fun editCloneUrl(value: String) = draft.update {
        it.editingCloneUrl(value).rederived(mode.value)
    }

    fun leaveCloneUrl() = draft.update { it.tidyingCloneUrl() }

    fun pickCloneParent(path: String) = draft.update {
        val siblings = config?.state?.value?.dirListing?.dirs.orEmpty()
        it.copy(cloneParent = path, cloneSiblings = siblings)
    }

    /** Adds the folder already where the clone would go, in place of cloning. */
    fun addTakenFolder() {
        val taken = draft.value.cloneDestination?.taken ?: return
        draft.update { it.copy(localRoot = taken) }
        selectMode(AddProjectMode.Local)
    }

    fun editBranch(value: String) = draft.update { it.copy(branch = value) }

    fun pickHost(pick: String) = editServer { it.pickingHost(pick, hosts) }

    fun editHost(value: String) = editServer { it.editingHost(value) }

    fun leaveHost() = editServer { it.leavingHost() }

    fun editUser(value: String) = editServer { it.copy(user = value).rederived(mode.value) }

    fun editPort(value: String) = editServer { it.copy(port = value) }

    fun editIdentityFile(value: String) = editServer { it.copy(identityFile = value) }

    fun editRemoteDir(value: String) = editServer {
        it.copy(remoteDir = value).rederived(mode.value)
    }

    // What the server said is about the fields it was asked with.
    private fun editServer(change: (AddProjectDraft) -> AddProjectDraft) {
        draft.update(change)
        check?.keep(draft.value.sshPayload())
    }

    fun editName(value: String) = draft.update { it.copy(name = value, nameEdited = true) }

    fun leaveName() = draft.update { it.leavingName(mode.value) }

    fun create() {
        val store = config ?: return
        if (!uiState.value.canCreate) return
        if (mode.value == AddProjectMode.Ssh) return createSsh(store)
        pendingToken = store.state.value.mutationDoneToken
        val d = draft.value
        val name = slugify(d.name)
        when (mode.value) {
            AddProjectMode.Local -> store.createProject(name, d.localRoot.trimmingWhitespace())

            AddProjectMode.Clone -> {
                val input = cloneInput(d.cloneUrl)
                store.cloneProject(
                    name = name,
                    url = input.url,
                    branch = d.branch.trimmingWhitespace().ifEmpty { input.branch },
                    destParent = d.cloneParent.trimmingWhitespace()
                )
            }

            AddProjectMode.Ssh -> Unit
        }
    }

    /**
     * The Mac tries the server first, so what's wrong is fixed here and not in the
     * project's config.
     */
    private fun createSsh(store: ProjectConfigStore) {
        draft.update { it.leavingHost() }
        val ssh = draft.value.sshPayload()
        val add = {
            pendingToken = store.state.value.mutationDoneToken
            store.createSshProject(slugify(draft.value.name), ssh)
        }
        check?.run(ssh, add = add) ?: add()
    }

    fun addAnyway() = check?.addAnyway() ?: Unit

    fun sshFaultTold() = check?.faultTold() ?: Unit

    fun trustServer() = check?.trust() ?: Unit

    fun clearCheck() = check?.clear() ?: Unit

    override fun onCleared() = clearCheck()

    fun dismissMutationError() = config?.dismissMutationError()
}
