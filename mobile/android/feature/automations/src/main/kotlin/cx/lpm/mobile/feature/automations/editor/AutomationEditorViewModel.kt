package cx.lpm.mobile.feature.automations.editor

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentLaunchState
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.automations.AutomationsState
import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.automations.automationKey
import cx.lpm.mobile.core.data.automations.create
import cx.lpm.mobile.core.data.commands.LpmCommandsState
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.projects.ProjectsState
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.AutomationJob
import cx.lpm.mobile.core.model.AutomationMachine
import cx.lpm.mobile.core.model.AutomationMailAnswer
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SlashCommand
import cx.lpm.mobile.core.model.slashRows
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.automations.format.AutomationClock
import cx.lpm.mobile.feature.automations.format.AutomationMachines
import cx.lpm.mobile.feature.automations.format.automationScheduleText
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.JsonObject

/** A project the job can run in, or an action it can run. */
@Immutable
data class EditorChoice(val name: String, val label: String)

/** What the rows under "Action" go by (iOS `AutomationActionRows`). */
@Immutable
data class ActionField(
    /** The project it runs in, as it's shown; null while it has none or several. */
    val project: String? = null,
    /** It already runs this action in several projects, which only the Mac can set. */
    val shared: Boolean = false,
    /** What it can run there; null while the project's actions can't be read. */
    val choices: List<EditorChoice>? = emptyList(),
    /** The action picked that the project doesn't have. */
    val missing: String? = null,
    /** The automation as saved ran that action in this project. */
    val ranIt: Boolean = false
)

@Immutable
data class AutomationEditorUiState(
    val editing: Boolean = false,
    val draft: JobEditorDraft = JobEditorDraft(),
    /** The user's skills its prompt can start with. */
    val skills: List<SlashCommand> = emptyList(),
    /** Changed since it opened: closing it asks first. */
    val unsaved: Boolean = false,
    val loading: Boolean = false,
    val saving: Boolean = false,
    val canSave: Boolean = false,
    /** Why it can't be saved yet; null when it can. */
    val problem: String? = null,
    /** What an edited one is called; null for a new one. */
    val savedName: String? = null,
    /** A shared job picks its projects; any other runs in the one whose config holds it. */
    val scopeEditable: Boolean = true,
    /** The project a fixed scope reads as. */
    val scopeLabel: String = "",
    /** Why it can't run in every project; null when it can. */
    val everyProjectProblem: String? = null,
    val projects: List<EditorChoice> = emptyList(),
    val action: ActionField = ActionField(),
    /** The agent "Default" stands for; null while that isn't known. */
    val defaultAgent: String? = null,
    /** The agent that would run this read-only prompt with full access anyway. */
    val ignoresReadOnly: String? = null,
    /** The agents that aren't installed where it runs. */
    val missingAgents: List<String> = emptyList(),
    /** Why its runs can't start, when the agent of its prompt is one of them. */
    val missingAgentNote: String? = null,
    /** A schedule set on the Mac: the form says what it is rather than offer controls. */
    val keptSchedule: Boolean = false,
    /** That schedule in words; null says only that it was set on the Mac. */
    val keptScheduleText: String? = null,
    /** What recent mail would have started it, for one an email starts. */
    val mail: AutomationMailAnswer? = null,
    val deletable: Boolean = false,
    val offersDeleteCopies: Boolean = false,
    /** A global job's delete removes it from every project. */
    val global: Boolean = true,
    val mutationError: String? = null,
    val configError: String? = null,
    /** The Mac wrote it: the sheet goes. */
    val done: Boolean = false,
    /** This Mac and the computers paired with it, what "Runs on" offers. */
    val machines: List<AutomationMachine> = emptyList(),
    /** How the job names the computers it lists, for any not among [machines]. */
    val machineNames: List<AutomationMachine> = emptyList(),
    /** Like the desktop, "Runs on" shows once there's another computer to name. */
    val showsMachines: Boolean = false,
    /** The Mac's agents with each model's levels; null until it answers. */
    val agents: List<AgentOption>? = null,
    /** Whose clock the times are, once that isn't this phone's. */
    val clockNote: String? = null
)

/**
 * Create or edit an automation (iOS `AutomationEditorSheet`, the desktop's
 * JobEditorModal); the Mac writes the body to the same layer file a desktop edit would.
 */
@HiltViewModel(assistedFactory = AutomationEditorViewModel.Factory::class)
class AutomationEditorViewModel @AssistedInject constructor(
    @Assisted private val target: AutomationEditorTarget,
    @Assisted private val sessionKey: SessionKey,
    sessions: MacSessions,
    private val clock: Clock
) : ViewModel() {
    private val session: MacSession? = sessions[sessionKey]
    private val store: AutomationsStore? = session?.store()
    private val projects: ProjectsStore? = session?.store()
    private val agentLaunch: AgentLaunchStore? = session?.store()
    private val skills: LpmCommandsStore? = session?.store()
    private val editingJob = (target as? AutomationEditorTarget.Edit)?.job

    /** The saved automation the form starts from. */
    private val savedJob = editingJob ?: (target as? AutomationEditorTarget.Duplicate)?.job
    private val source = editingJob?.source ?: "global"
    private val draft = MutableStateFlow(JobEditorDraft())

    /** The form as it opened; null while a saved job's body is on its way. */
    private val base = MutableStateFlow(JobEditorDraft().takeIf { savedJob == null })

    // The done-token at the last Save/Delete; a higher one means that write landed.
    private var pendingToken: Int? = null

    val uiState: StateFlow<AutomationEditorUiState> = combine(
        draft,
        base,
        store?.state ?: flowOf(AutomationsState()),
        projects?.state ?: flowOf(ProjectsState()),
        agentLaunch?.state ?: flowOf(AgentLaunchState())
    ) { d, opened, a, p, agents -> state(d, opened, a, p).copy(agents = agents.options) }
        .combine(skills?.state ?: flowOf(LpmCommandsState())) { state, lists ->
            val rows = lists.lists[skillsProject(state.draft)]?.slashRows()
            state.copy(skills = rows.orEmpty().takeIf { fillsSkills }.orEmpty())
        }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            AutomationEditorUiState()
        )

    init {
        agentLaunch?.takeIf { it.canLaunchAgents && it.state.value.options == null }?.loadOptions()
        if (fillsSkills) {
            draft.map(::skillsProject).distinctUntilChanged().onEach(::showSkills)
                .launchIn(viewModelScope)
        }
        val s = store
        s?.load()
        savedJob?.let { s?.loadMail(it) }
        when (target) {
            is AutomationEditorTarget.Create -> {
                s?.clearJobConfig()
                // A new automation runs on this Mac until others are picked.
                val here = s?.state?.value?.machines?.firstOrNull { it.here }
                draft.value = JobEditorDraft(
                    targets = listOfNotNull(target.project),
                    machines = listOfNotNull(here?.id)
                )
                base.value = draft.value
            }

            is AutomationEditorTarget.Edit -> s?.let { startFrom(target.job, it) }

            is AutomationEditorTarget.Duplicate -> s?.let { startFrom(target.job, it) }
        }
    }

    private val fillsSkills: Boolean get() = skills?.fillsAutomations == true

    /** Whose lists hold the skills its prompt can start with; "" has the global ones. */
    private fun skillsProject(draft: JobEditorDraft): String = runProject(draft).orEmpty()

    /** The project whose lists are kept current while the form is open. */
    private var skillsOpen: String? = null

    private fun showSkills(project: String?) {
        val s = skills ?: return
        val before = skillsOpen
        skillsOpen = project
        project?.let(s::open)
        before?.let(s::close)
    }

    override fun onCleared() = showSkills(null)

    private fun startFrom(job: AutomationJob, s: AutomationsStore) {
        // Always a fresh body: one left from an earlier edit is another job's.
        s.loadJobConfig(job.project, job.id, job.source)
        s.state
            .onEach { a ->
                val body = a.jobConfigBody
                if (base.value == null && body != null) {
                    draft.value = opened(body, job, a)
                    base.value = draft.value
                }
            }
            .launchIn(viewModelScope)
    }

    private fun opened(body: JsonObject, job: AutomationJob, a: AutomationsState): JobEditorDraft {
        val saved = JobEditorDraft.from(body, job.project.takeIf { job.source != "global" })
        if (editingJob != null) return saved
        val name = saved.label.trimmingWhitespace().ifEmpty { job.displayName }
        return saved.copy(label = automationCopyName(name, a.jobs.map { it.displayName }))
    }

    private fun state(
        d: JobEditorDraft,
        opened: JobEditorDraft?,
        a: AutomationsState,
        p: ProjectsState
    ): AutomationEditorUiState {
        val here = a.machines.firstOrNull { it.here }
        val loading = opened == null && a.jobConfigError == null
        val runProject = runProject(d)
        val shared = d.keepsSharedAction(opened, d.everyProject)
        val missingAgents = missingAgentsFor(a.missingAgents, d.machines, here?.id)
        val facts = JobRunFacts(
            defaultAgent = defaultAgentFor(a.defaultAgent, d.machines, here?.id),
            actions = knownActions(runProject?.let(p::project)),
            needsProject = d.runMode == RunMode.Action && runProject == null && !shared
        )
        val error = d.validationError(facts)
        return AutomationEditorUiState(
            editing = editingJob != null,
            draft = d,
            unsaved = opened != null && d != opened,
            loading = loading,
            saving = a.mutationInFlight,
            canSave = error == null && !loading && !a.mutationInFlight,
            problem = error,
            savedName = editingJob?.let { job -> job.label.ifEmpty { job.id } },
            scopeEditable = source == "global",
            scopeLabel = scopeLabel(p),
            everyProjectProblem = d.everyProjectProblem(
                savedJob?.eventOn.orEmpty(),
                savedJob?.eventTracker.orEmpty()
            ),
            projects = p.projects.filterNot { it.isRemote }.map {
                EditorChoice(it.name, it.label)
            },
            action = actionField(d, opened, facts, p).copy(shared = shared),
            defaultAgent = facts.defaultAgent,
            ignoresReadOnly = d.agentIgnoringReadOnly(facts.defaultAgent),
            missingAgents = missingAgents,
            missingAgentNote = d.missingAgent(missingAgents, facts.defaultAgent)
                ?.let { missingAgentNote(it, here?.name) },
            keptSchedule = d.keptSchedule != null,
            keptScheduleText = savedJob?.let(::automationScheduleText),
            mail = savedJob?.let { a.mail[automationKey(it.runProject, it.id)] },
            deletable = editingJob != null && source != "repo",
            offersDeleteCopies = editingJob?.duplicate == true,
            global = source == "global",
            mutationError = a.mutationError,
            configError = a.jobConfigError,
            done = pendingToken?.let { a.mutationDoneToken > it } == true,
            machines = a.machines,
            machineNames = savedJob?.machines.orEmpty(),
            showsMachines = a.machines.size > 1 ||
                AutomationMachines.listed(d.machines).any { id ->
                    a.machines.none {
                        it.id == id &&
                            it.here
                    }
                },
            clockNote = editorClockNote(
                d,
                savedJob,
                a.machines,
                AutomationClock(clock.instant(), clock.zone)
            )
        )
    }

    private fun scopeLabel(p: ProjectsState): String {
        val job = editingJob ?: return ""
        return p.project(job.project)?.label ?: job.project
    }

    /**
     * The one project the job runs in, whose actions it can run: a project job's own, or
     * the single one picked for it (JobEditorModal.runProject).
     */
    private fun runProject(d: JobEditorDraft): String? =
        if (source != "global") editingJob?.project else d.targets.singleOrNull()

    private fun actionField(
        d: JobEditorDraft,
        opened: JobEditorDraft?,
        facts: JobRunFacts,
        p: ProjectsState
    ): ActionField {
        val name = runProject(d) ?: return ActionField()
        val missing = d.missingAction(facts.actions)
        return ActionField(
            project = p.project(name)?.label ?: name,
            choices = facts.actions?.let { actionChoices(it, d.action) },
            missing = missing,
            ranIt = missing != null && opened?.runMode == RunMode.Action &&
                opened.action == d.action && runProject(opened) == name
        )
    }

    /** What it can run, and the split button it already runs, which isn't a choice here. */
    private fun actionChoices(actions: List<Action>, picked: String): List<EditorChoice> {
        val leaves = actions.flatMap { it.runnableLeaves }.filter { it.app == null }
        val other = findAction(picked, actions).takeIf { leaves.none { it.name == picked } }
        return (listOfNotNull(other) + leaves).map {
            EditorChoice(it.name, if (it.emoji.isEmpty()) it.label else "${it.emoji} ${it.label}")
        }
    }

    /** Change the form. A new agent or model can rule out the effort. */
    fun edit(change: (JobEditorDraft) -> JobEditorDraft) = draft.update { old ->
        val next = change(old)
        if (next.agent != old.agent || next.model != old.model) {
            next.clampedEffort(agentLaunch?.state?.value?.options)
        } else {
            next
        }
    }

    fun save() {
        val s = store ?: return
        val state = uiState.value
        if (!state.canSave) return
        pendingToken = s.state.value.mutationDoneToken
        val body = state.draft.buildJob(writesProjects = source == "global")
        val job = editingJob
        if (job != null) {
            s.saveJob(job.id, source, job.project, body)
        } else {
            // New jobs live in the global layer under a fresh id.
            val id = uniqueJobId(state.draft.label, s.state.value.jobs.map { it.id }.toSet())
            s.create(id, body)
        }
    }

    fun delete(deleteCopies: Boolean) {
        val s = store ?: return
        val job = editingJob ?: return
        pendingToken = s.state.value.mutationDoneToken
        s.deleteJob(job.id, source, job.project, deleteCopies)
    }

    fun dismissMutationError() {
        store?.dismissMutationError()
    }

    fun dismissConfigError() {
        store?.dismissJobConfigError()
    }

    @AssistedFactory
    interface Factory {
        fun create(
            target: AutomationEditorTarget,
            sessionKey: SessionKey
        ): AutomationEditorViewModel
    }
}
