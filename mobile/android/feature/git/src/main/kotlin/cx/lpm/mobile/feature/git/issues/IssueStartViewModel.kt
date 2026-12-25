package cx.lpm.mobile.feature.git.issues

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitState
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.IssueRead
import cx.lpm.mobile.core.data.git.IssueStart
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.newTabPick
import cx.lpm.mobile.core.data.prefs.saveNewTabPick
import cx.lpm.mobile.core.data.push.NotificationOpenTarget
import cx.lpm.mobile.core.data.push.NotificationOpens
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.AgentLaunch
import cx.lpm.mobile.core.model.AgentModelOption
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.IssueStartPlace
import cx.lpm.mobile.core.model.IssueStartRequest
import cx.lpm.mobile.core.model.NewTabPick
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.WorktreeStart
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** What the sheet's rows hold, apart from what the Mac offers. */
@Immutable
data class IssueStartFields(
    val pick: NewTabPick = NewTabPick(),
    val place: IssueStartPlace = IssueStartPlace.Worktree,
    val closesIssue: Boolean = true,
    /** The branch the worktree starts from; null for the commit the project is on. */
    val from: GitBranch? = null,
    val prompt: String = "",
    val reading: Boolean = true,
    val readError: String? = null,
    val starting: Boolean = false,
    val startError: String? = null
)

@Immutable
data class IssueStartUiState(
    val form: IssueStartFields = IssueStartFields(),
    /** What the Mac can start; null until it answers. */
    val agents: List<AgentOption>? = null,
    val macLabel: String = "",
    val ready: Boolean = false,
    val canPickStart: Boolean = false,
    /** What the worktree can start from; null until the Mac lists the project's branches. */
    val start: WorktreeStart? = null
) {
    val picksStart: Boolean get() = canPickStart && form.place == IssueStartPlace.Worktree
    val agent: AgentOption? get() = agents?.firstOrNull { it.id == form.pick.agent }
    val model: AgentModelOption? get() = agent?.models?.firstOrNull { it.value == form.pick.model }
    val canStart: Boolean
        get() = agent != null && form.prompt.trim().isNotEmpty() && !form.reading &&
            !form.starting && ready
}

/**
 * "Start on #431" (iOS `IssueStartSheet`): an agent on the issue, in a new worktree on
 * the issue's own branch (its pull request closes the issue) or in the project's
 * checkout. The issue's title and text are the first prompt, to edit before it starts.
 * The agent picked is remembered as the New Tab sheet remembers it.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = IssueStartViewModel.Factory::class)
class IssueStartViewModel @AssistedInject constructor(
    @Assisted private val project: String,
    @Assisted private val sessionKey: SessionKey,
    @Assisted private val issue: RepoIssue,
    private val sessions: MacSessions,
    private val prefs: AppPreferences,
    private val opens: NotificationOpens
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(project: String, session: SessionKey, issue: RepoIssue): IssueStartViewModel
    }

    private val form = MutableStateFlow(IssueStartFields(pick = prefs.newTabPick()))
    private val session: MacSession? get() = sessions[sessionKey]

    val uiState: StateFlow<IssueStartUiState> = sessions.session(sessionKey)
        .flatMapLatest { s -> s?.let(::sheetState) ?: form.map { IssueStartUiState(it) } }
        .stateIn(
            viewModelScope,
            SharingStarted.WhileSubscribed(5_000),
            IssueStartUiState(form.value)
        )

    private fun sheetState(s: MacSession): Flow<IssueStartUiState> = combine(
        form,
        s.store<AgentLaunchStore>().state.map { it.options }.distinctUntilChanged(),
        s.state,
        s.link.views,
        s.store<GitStore>().state.map(::startOf).distinctUntilChanged()
    ) { f, agents, state, view, start ->
        IssueStartUiState(
            form = f.copy(pick = fitted(f.pick, agents)),
            agents = agents,
            macLabel = view.macLabel,
            ready = state.isReady || state.demoMode,
            canPickStart = s.store<GitExtrasStore>().canPickStart,
            start = start?.let { (git, branches) -> WorktreeStart(git, branches) }
        )
    }

    private fun startOf(git: GitState): Pair<GitSnapshot, List<GitBranch>>? {
        val snapshot = git.snapshots[project] ?: return null
        return git.branches[project]?.let { snapshot to it }
    }

    init {
        session?.store<AgentLaunchStore>()?.loadOptions()
        if (session?.store<GitExtrasStore>()?.canPickStart == true) {
            session?.store<GitStore>()?.run {
                load(project)
                loadBranches(project)
            }
        }
        viewModelScope.launch { read() }
    }

    fun pickAgent(id: String) {
        val agent = uiState.value.agents?.firstOrNull { it.id == id } ?: return
        form.update { it.copy(pick = NewTabPick(id).choosing("", "", agent)) }
    }

    fun chooseModel(value: String) {
        val agent = uiState.value.agent ?: return
        val pick = uiState.value.form.pick
        form.update { it.copy(pick = pick.choosing(value, pick.effort, agent)) }
    }

    fun chooseEffort(value: String) {
        val pick = uiState.value.form.pick
        form.update { it.copy(pick = pick.copy(effort = value)) }
    }

    fun setPlace(place: IssueStartPlace) = form.update { it.copy(place = place) }

    fun setClosesIssue(closes: Boolean) = form.update { it.copy(closesIssue = closes) }

    fun startFrom(branch: GitBranch?) = form.update { it.copy(from = branch) }

    fun setPrompt(text: String) = form.update { it.copy(prompt = text) }

    /**
     * Starts the agent; [onStarted] gets the project it works in. On the live Mac that
     * project opens as a tapped notification's would, once the list has it.
     */
    fun start(onStarted: (String) -> Unit) {
        val state = uiState.value
        if (!state.canStart) return
        val extras = session?.store<GitExtrasStore>() ?: return
        val f = state.form
        prefs.saveNewTabPick(f.pick)
        val request = IssueStartRequest(
            project = project,
            issue = issue,
            launch = AgentLaunch(f.pick.agent, f.pick.model, f.pick.effort, f.prompt.trim()),
            place = f.place,
            closesIssue = f.closesIssue,
            from = f.from.takeIf { state.picksStart }
        )
        form.update { it.copy(starting = true, startError = null) }
        viewModelScope.launch {
            when (val started = extras.startFromIssue(request)) {
                is IssueStart.Started -> {
                    if (sessionKey == SessionKey.Live) open(started.project)
                    onStarted(started.project)
                }

                is IssueStart.Failed -> form.update {
                    it.copy(starting = false, startError = started.error)
                }
            }
        }
    }

    private fun open(project: String) = opens.open(
        NotificationOpenTarget(
            serverId = session?.state?.value?.activeRecord?.serverId,
            project = project,
            kind = NotificationOpenTarget.Kind.Project,
            itemId = null
        )
    )

    private suspend fun read() {
        val read = session?.store<GitExtrasStore>()?.readIssue(project, issue.number)
        form.update {
            when (read) {
                is IssueRead.Done -> it.copy(prompt = read.text.prompt, reading = false)

                else -> it.copy(
                    prompt = "Work on issue #${issue.number}: ${issue.title}",
                    readError = (read as? IssueRead.Failed)?.error,
                    reading = false
                )
            }
        }
    }

    /**
     * The pick follows what the Mac offers: the last one where it still can, else its
     * first agent on that agent's defaults.
     */
    private fun fitted(pick: NewTabPick, agents: List<AgentOption>?): NewTabPick {
        val first = agents?.firstOrNull() ?: return pick
        val resolved = pick.resolved(agents)
        return if (resolved.agent.isEmpty()) {
            NewTabPick(first.id).choosing("", "", first)
        } else {
            resolved
        }
    }
}
