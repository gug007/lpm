package cx.lpm.mobile.feature.projects.menu

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.claude.ClaudeAccountsStore
import cx.lpm.mobile.core.data.codex.CodexAccountsStore
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.files.ProjectFilesStore
import cx.lpm.mobile.core.data.git.GitAutoStore
import cx.lpm.mobile.core.data.git.GitChecksStore
import cx.lpm.mobile.core.data.git.GitHistoryStore
import cx.lpm.mobile.core.data.git.GitNotice
import cx.lpm.mobile.core.data.git.GitOpError
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.PrReviewStore
import cx.lpm.mobile.core.data.linkicons.LinkIconStore
import cx.lpm.mobile.core.data.linkicons.SiteIcon
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.projects.canArchiveAgents
import cx.lpm.mobile.core.data.projects.canEditAbout
import cx.lpm.mobile.core.data.projects.canFinishPausedAgents
import cx.lpm.mobile.core.data.projects.finishPausedAgent
import cx.lpm.mobile.core.data.projects.markSessionRead
import cx.lpm.mobile.core.data.projects.markSessionUnread
import cx.lpm.mobile.core.data.projects.setProjectAbout
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.session.SessionAlerts
import cx.lpm.mobile.core.data.tellwhen.TellWhenState
import cx.lpm.mobile.core.data.tellwhen.TellWhenStore
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.AboutLink
import cx.lpm.mobile.core.model.AutoPullMode
import cx.lpm.mobile.core.model.AutoPulled
import cx.lpm.mobile.core.model.GitAbort
import cx.lpm.mobile.core.model.GitAutoKind
import cx.lpm.mobile.core.model.GitChecks
import cx.lpm.mobile.core.model.GitConflictOp
import cx.lpm.mobile.core.model.PrKey
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TerminalRun
import cx.lpm.mobile.core.model.WorkStatusChoice
import cx.lpm.mobile.core.model.WorkStatusInput
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

/** What a project's "More" menu shows: the project, its Git state and its counts. */
data class ProjectMenuUiState(
    val project: Project? = null,
    /** A Start/Stop is out: the button spins. */
    val pending: Boolean = false,
    /** The Review Changes count; null until Git loads or when it isn't a repo. */
    val changedCount: Int? = null,
    val branch: String = "",
    /** Commits to push and to pull, as the last snapshot counted them. */
    val ahead: Int = 0,
    val behind: Int = 0,
    val discard: DiscardPrompt = DiscardPrompt(emptyList(), ""),
    val ghCli: Boolean = false,
    val pulling: Boolean = false,
    val pushing: Boolean = false,
    val fetching: Boolean = false,
    val undoingAutoPull: Boolean = false,
    val autoPulled: AutoPulled? = null,
    val autoPullMode: AutoPullMode = AutoPullMode.Off,
    /** The project a duplicate follows, for "Same as <parent>". */
    val parent: Project? = null,
    val unreadAutomations: Int = 0,
    val statusChoices: List<WorkStatusChoice> = emptyList(),
    val opError: GitOpError? = null,
    /** The Mac works through a merge's conflicts, and takes a pull back. */
    val canResolveConflicts: Boolean = false,
    val notice: GitNotice? = null,
    /** The project's Auto Commit / Auto Create PR run while one is going. */
    val autoRunning: GitAutoKind? = null,
    /** The Mac lists the project's folders (Files) and past conversations (Resume Session). */
    val canBrowseFiles: Boolean = false,
    val canResumeSessions: Boolean = false,
    /** The Mac lists the branch's commits (History), and the project isn't on SSH. */
    val canShowHistory: Boolean = false,
    /** The Mac keeps lpm commands (Commands). */
    val canManageCommands: Boolean = false,
    /** The Mac marks a paused agent finished (a terminal's Mark as finished). */
    val canFinishPaused: Boolean = false,
    /** The Mac lists read agents, so one can go back to unread (a terminal's Mark as Unread). */
    val canMarkUnread: Boolean = false,
    /** The Mac keeps a project's About (About…). */
    val canEditAbout: Boolean = false,
    /** The Mac reviews pull requests through `gh` (Waiting for Your Review). */
    val canReviewPrs: Boolean = false,
    /** How many pull requests ask for your review; 0 until the Mac says. */
    val waitingReviews: Int = 0,
    /** The branch's open pull request on GitHub, for Reviewers… and Update Branch. */
    val ownPr: PrKey? = null,
    /** The branch's open pull request, for Open Pull Request. */
    val branchPr: GitChecks.PullRequest? = null,
    val updatingBranch: Boolean = false,
    /** The base branch Update Branch brings in, when GitHub names it. */
    val prBase: String = "",
    /** What runs in the plain terminals, and what the Mac will tell the end of. */
    val tells: TellWhenState = TellWhenState()
)

/**
 * The project menu (iOS `ProjectMenuHost` + `ProjectRunControl`), shared by the
 * project's screen and its terminals; Git, automations and the project itself come
 * from the session the project belongs to.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = ProjectMenuViewModel.Factory::class)
class ProjectMenuViewModel @AssistedInject constructor(
    @Assisted private val project: String,
    @Assisted private val sessionKey: SessionKey,
    private val sessions: MacSessions
) : ViewModel() {
    private val session: MacSession? get() = sessions[sessionKey]

    val uiState: StateFlow<ProjectMenuUiState> = sessions.session(sessionKey)
        .flatMapLatest { s -> s?.let(::menuState) ?: flowOf(ProjectMenuUiState()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ProjectMenuUiState())

    private fun menuState(s: MacSession) = combine(
        s.store<ProjectsStore>().state,
        s.store<GitStore>().state,
        s.store<AutomationsStore>().state,
        combine(
            s.store<GitAutoStore>().state,
            s.store<PrReviewStore>().state,
            s.store<GitChecksStore>().state,
            ::Triple
        ),
        combine(s.store<TellWhenStore>().state, s.state, ::Pair)
    ) { p, git, jobs, (auto, review, ci), (tells, _) ->
        val live = p.project(project)
        val snapshot = git.snapshots[project]
        val reviews = s.store<PrReviewStore>()
        val pr = ci.results[project]?.pr?.takeIf { reviews.available && !it.isGitLab }
        ProjectMenuUiState(
            project = live,
            pending = project in p.pendingRun,
            changedCount = git.changedCount(project),
            branch = snapshot?.branch.orEmpty(),
            ahead = snapshot?.ahead ?: 0,
            behind = snapshot?.behind ?: 0,
            discard = DiscardPrompt(snapshot?.files.orEmpty(), live?.label ?: project),
            ghCli = snapshot?.ghCli ?: false,
            pulling = project in git.pulling,
            pushing = project in git.pushing,
            fetching = project in git.fetching,
            undoingAutoPull = project in git.undoingAutoPull,
            autoPulled = snapshot?.autoPulled,
            autoPullMode = p.autoPullMode,
            parent = live?.let(p::parentProject),
            unreadAutomations = jobs.unread(project),
            statusChoices = p.workStatusMenu,
            opError = git.opError[project],
            canResolveConflicts = s.store<GitStore>().canResolveConflicts,
            notice = git.notice[project],
            autoRunning = auto.runs[project]?.takeIf { it.running }?.kind,
            canBrowseFiles = live != null && s.store<ProjectFilesStore>().canBrowseFiles(live),
            canResumeSessions = live != null && s.store<AgentLaunchStore>().canResumeSessions(live),
            canShowHistory = live != null && s.store<GitHistoryStore>().canShowHistory(live),
            canManageCommands = s.store<LpmCommandsStore>().available,
            canFinishPaused = s.store<ProjectsStore>().canFinishPausedAgents,
            canMarkUnread = s.store<ProjectsStore>().canArchiveAgents,
            canEditAbout = s.store<ProjectsStore>().canEditAbout,
            canReviewPrs = reviews.canReview(snapshot),
            waitingReviews = review.waiting[project]?.size ?: 0,
            ownPr = pr?.let { PrKey(project, it.number) },
            branchPr = ci.branchPr(project, snapshot?.branch)
                ?.takeIf { s.store<GitChecksStore>().available && it.url.isNotEmpty() },
            updatingBranch = review.updating.any { it.project == project },
            prBase = pr?.merge?.base.orEmpty(),
            tells = tells
        )
    }

    private val projects: ProjectsStore? get() = session?.store()
    private val git: GitStore? get() = session?.store()

    /**
     * The menu's screen came up: its Review Changes count wants a fresh snapshot, and
     * its Claude Account and Codex Account menus the accounts (an SSH project's agents use
     * the far host's).
     */
    fun onAppear() {
        git?.load(project)
        if (projects?.state?.value?.project(project)?.isRemote != true) {
            session?.store<ClaudeAccountsStore>()?.load()
            session?.store<CodexAccountsStore>()?.load()
        }
    }

    fun start(profile: String) {
        val p = uiState.value.project ?: return
        projects?.startProject(p, profile)
    }

    fun stop() {
        val p = uiState.value.project ?: return
        projects?.stopProject(p)
    }

    fun restart() {
        val p = uiState.value.project ?: return
        projects?.restartProject(p)
    }

    /** Returns true once it waits on a real Mac, whose word may come as a notification. */
    fun toggleTellWhen(run: TerminalRun, terminal: TerminalInfo): Boolean {
        val session = session ?: return false
        val tellWhen = session.store<TellWhenStore>()
        if (tellWhen.state.value.isArmed(terminal.id)) {
            tellWhen.cancel(terminal.id)
            return false
        }
        tellWhen.tell(run, terminal)
        return !session.state.value.demoMode
    }

    fun notificationsDenied() {
        session?.store<TellWhenStore>()?.notificationsDenied()
    }

    private val sessionAlerts = (sessions[sessionKey] ?: sessions.live).alerts

    val alerts: StateFlow<SessionAlerts.Alerts> = sessionAlerts.alerts

    fun dismissError() = sessionAlerts.dismissError()

    fun dismissNotice() = sessionAlerts.dismissNotice()

    fun rename(name: String) {
        val p = uiState.value.project ?: return
        projects?.renameProject(p, name)
    }

    fun setAbout(about: String) {
        val p = uiState.value.project ?: return
        projects?.setProjectAbout(p, about)
    }

    /** The site icons for the About's links, from the project's own Mac. */
    val linkIcons: StateFlow<Map<String, SiteIcon>> = sessions.session(sessionKey)
        .flatMapLatest { s -> s?.store<LinkIconStore>()?.icons ?: flowOf(emptyMap()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyMap())

    fun requestLinkIcon(link: AboutLink) {
        session?.store<LinkIconStore>()?.request(link)
    }

    /** [label] is already trimmed and differs from the tab's name. */
    fun renameTab(id: String, label: String) {
        session?.store<TerminalsStore>()?.renameTerminal(project, id, label)
    }

    fun setWorkStatus(input: WorkStatusInput?) = projects?.setWorkStatus(project, input)

    fun finishPausedAgent(row: ProjectAgentRow) = projects?.finishPausedAgent(row, project)

    fun markRead(terminal: String) = session?.markSessionRead(terminal, project)

    fun markUnread(terminal: String) = session?.markSessionUnread(terminal, project)

    fun setAutoPull(value: Boolean?) {
        if (value == uiState.value.project?.autoPull) return
        projects?.setAutoPull(project, value)
    }

    fun pull() = git?.pull(project)

    /** Bring the base branch's new commits in; the answer shows as the project's notice. */
    fun updateBranch(key: PrKey) {
        session?.store<PrReviewStore>()?.updateBranch(key, fromMenu = true)
    }

    fun push() = git?.push(project)

    fun fetch() = git?.fetch(project)

    fun undoAutoPull() = git?.undoAutoPull(project)

    fun discardAll() = git?.discardAll(project)

    /** Undo on the discard's notice: [id] names the copy the Mac kept. */
    fun restoreDiscarded(id: String) = git?.restoreDiscarded(project, id)

    fun dismissGitNotice() = git?.dismissNotice(project)

    fun dismissOpError() = git?.dismissOpError(project)

    fun pushAgain(repush: GitOpError.Repush) = git?.pushAgain(project, repush)

    /** Out of a pull that stopped on conflicts. */
    fun undoPull() {
        git?.runConflictOp(project, GitConflictOp.Abort(GitAbort.Pull))
    }

    @AssistedFactory
    interface Factory {
        fun create(project: String, sessionKey: SessionKey): ProjectMenuViewModel
    }
}
