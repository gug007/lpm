package cx.lpm.mobile.feature.projects.services

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.config.ConfigDelete
import cx.lpm.mobile.core.data.config.ProjectConfigState
import cx.lpm.mobile.core.data.config.ProjectConfigStore
import cx.lpm.mobile.core.data.envsecrets.EnvSecretStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.PortClaim
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.Service
import cx.lpm.mobile.core.model.ServiceRemoval
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.StaleService
import cx.lpm.mobile.core.model.portClaim
import cx.lpm.mobile.core.model.removalOf
import cx.lpm.mobile.core.model.runProfile
import cx.lpm.mobile.core.model.staleAfterSaving
import cx.lpm.mobile.core.model.trimmingWhitespace
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject

data class ServiceEditorUiState(
    val editing: Boolean = false,
    val draft: ServiceDraft = ServiceDraft(),
    /** Changed since it opened: closing it asks first. */
    val unsaved: Boolean = false,
    /** The project's other services: names it can't take, and what it may depend on. */
    val otherServices: List<String> = emptyList(),
    /**
     * The port a copy runs this service on, when its own ports moved it off the one
     * the config writes (and the field holds).
     */
    val runsOn: Int? = null,
    /** Who else has the typed port. */
    val portClaim: PortClaim? = null,
    /** Whether it starts again when it crashes now; null where the Mac can't do that. */
    val restartsNow: Boolean? = null,
    /**
     * The profiles to pick from. Empty where the Mac can't save them, or Start runs
     * every service for want of any.
     */
    val profiles: List<String> = emptyList(),
    /** The declared profile Start runs; null when it starts every service. */
    val runProfile: String? = null,
    val loading: Boolean = false,
    val saving: Boolean = false,
    val mutationError: String? = null,
    val bodyError: String? = null,
    /** What deleting it does. */
    val removal: ServiceRemoval = ServiceRemoval(""),
    /** The Mac wrote it: the sheet goes, once [stale] has been said. */
    val done: Boolean = false,
    /** What the save leaves running as it was. */
    val stale: StaleService? = null
) {
    val canSave: Boolean
        get() = draft.validationError(otherServices) == null && !loading && !saving
}

/**
 * Create or edit one of a project's services (iOS `ServiceEditorSheet`); the Mac
 * writes it to the same layer file a desktop edit would.
 */
@HiltViewModel(assistedFactory = ServiceEditorViewModel.Factory::class)
class ServiceEditorViewModel @AssistedInject constructor(
    @Assisted("project") private val project: String,
    @Assisted("key") private val editingKey: String?,
    @Assisted private val sessionKey: SessionKey,
    sessions: MacSessions
) : ViewModel() {
    private val session: MacSession? = sessions[sessionKey]
    private val config: ProjectConfigStore? = session?.store()

    /** Where the form's secrets are kept, and keeping or picking one. */
    val secrets: EnvSecretStore? = session?.store()
    private val draft = MutableStateFlow(freshDraft())

    /** The form as it opened; null while an edited service's body is on its way. */
    private val base = MutableStateFlow(draft.value.takeIf { editingKey == null })

    // The done-token at the last Save/Delete; a higher one means that write landed.
    private var pendingToken: Int? = null
    private var stale: StaleService? = null

    val uiState: StateFlow<ServiceEditorUiState> = combine(
        draft,
        base,
        config?.state ?: flowOf(ProjectConfigState()),
        session?.store<ProjectsStore>()?.state ?: flowOf(null)
    ) { d, opened, c, p ->
        val all = p?.project(project)?.allServices.orEmpty()
        val services = all.map { it.name }
        val others = services.filter { it != savedOver(p?.project(project)) }
        ServiceEditorUiState(
            editing = editingKey != null,
            draft = d,
            unsaved = opened != null && d != opened,
            otherServices = others,
            runsOn = all.firstOrNull { it.name == editingKey && it.configPort != null }?.port,
            portClaim = d.portNumber?.let { port ->
                p?.project(project)?.portClaim(
                    port = port,
                    savedPort = opened?.portNumber ?: 0,
                    others = all.filter { it.name in others },
                    projects = p.projects
                )
            },
            restartsNow = restartsNow(all),
            profiles = pickable(p?.project(project)),
            runProfile = p?.project(project)?.runProfile,
            loading = opened == null && c.serviceBodyError == null,
            saving = c.mutationInFlight,
            mutationError = c.mutationError,
            bodyError = c.serviceBodyError,
            removal = editingKey?.let { removal(p?.project(project), it) } ?: ServiceRemoval(""),
            done = pendingToken?.let { c.mutationDoneToken > it } == true,
            stale = stale
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ServiceEditorUiState())

    init {
        val store = config
        if (store != null && editingKey != null) {
            // A body left from an earlier edit would belong to another service.
            store.loadServiceBody(project, editingKey)
            store.state
                .onEach { c ->
                    val body = c.serviceBody
                    if (base.value == null && !c.serviceBodyLoading && body != null) {
                        draft.value =
                            ServiceDraft.from(body, editingKey, restartsNow(allServices()))
                                .copy(profiles = profilesWith(editingKey))
                        base.value = draft.value
                        lookUpSecrets()
                    }
                }
                .launchIn(viewModelScope)
        } else {
            store?.clearServiceBody()
        }
    }

    private fun lookUpSecrets() {
        val values = draft.value.env.map { it.value }
        viewModelScope.launch { secrets?.look(project, values) }
    }

    /**
     * The service the save replaces: the one being edited, or for a new one the
     * placeholder adding the folder wrote, so its name is free to take and nothing can
     * depend on it.
     */
    private fun savedOver(p: Project?): String? = editingKey ?: p?.placeholderService?.name

    private fun removal(p: Project?, service: String): ServiceRemoval = p?.removalOf(
        service,
        macStops = session?.store<ProjectsStore>()?.stopsDeletedServices == true
    ) ?: ServiceRemoval(service)

    private fun current(): Project? =
        session?.store<ProjectsStore>()?.state?.value?.project(project)

    private fun allServices(): List<Service> = current()?.allServices.orEmpty()

    private fun freshDraft() = ServiceDraft(profiles = listOfNotNull(current()?.runProfile))

    private fun profilesWith(service: String): List<String> =
        current()?.profiles.orEmpty().filter { service in it.services }.map { it.name }

    private fun pickable(p: Project?): List<String> =
        if (session?.store<ProjectsStore>()?.setsServiceProfiles == true) {
            p?.profiles.orEmpty().map { it.name }
        } else {
            emptyList()
        }

    /**
     * Whether the service is set to start again when it crashes; null on a Mac that can't
     * do that, which hides the switch. Every service says so or none does.
     */
    private fun restartsNow(all: List<Service>): Boolean? = if (editingKey == null) {
        false.takeIf { all.all { it.restart != null } }
    } else {
        all.firstOrNull { it.name == editingKey }?.restart
    }

    fun edit(change: (ServiceDraft) -> ServiceDraft) = draft.update(change)

    fun save() {
        val state = uiState.value
        val store = config ?: return
        if (!state.canSave) return
        pendingToken = store.state.value.mutationDoneToken
        val name = state.draft.name.trimmingWhitespace()
        val payload = state.draft.payload(state.otherServices, state.restartsNow)
        stale = staleAfter(state, name, payload)
        store.saveService(
            project = project,
            key = name,
            payload = payload,
            previousKey = savedOver(current()),
            profiles = state.draft.profiles.takeIf { state.profiles.isNotEmpty() }
        )
    }

    private fun staleAfter(
        state: ServiceEditorUiState,
        name: String,
        after: JsonObject
    ): StaleService? {
        val projects = session?.store<ProjectsStore>()?.takeIf { it.canRestartServices }
        val opened = base.value
        if (projects == null || opened == null || editingKey == null) return null
        return projects.state.value.project(project)?.staleAfterSaving(
            service = editingKey,
            savedAs = name,
            before = opened.payload(state.otherServices, state.restartsNow),
            after = after
        )
    }

    fun restart(service: String) = session?.store<ProjectsStore>()?.restartService(project, service)

    fun delete() {
        val store = config ?: return
        val key = editingKey ?: return
        stale = null
        pendingToken = store.state.value.mutationDoneToken
        store.deleteHeld(ConfigDelete.Kind.Service, project, key)
    }

    fun dismissMutationError() = config?.dismissMutationError()

    fun dismissBodyError() = config?.dismissServiceBodyError()

    @AssistedFactory
    interface Factory {
        fun create(
            @Assisted("project") project: String,
            @Assisted("key") editingKey: String?,
            sessionKey: SessionKey
        ): ServiceEditorViewModel
    }
}
