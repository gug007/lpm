package cx.lpm.mobile.feature.projects.ci

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.actions.ActionMemory
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.git.GitAutoStore
import cx.lpm.mobile.core.data.git.GitChecksStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitOpError
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.git.PrReviewStore
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.CheckLog
import cx.lpm.mobile.core.model.CiCheck
import cx.lpm.mobile.core.model.CiFixLoop
import cx.lpm.mobile.core.model.GitChecks
import cx.lpm.mobile.core.model.GitMergeMethod
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.LaunchpadOption
import cx.lpm.mobile.core.model.LaunchpadTab
import cx.lpm.mobile.core.model.MergedPullRequest
import cx.lpm.mobile.core.model.PrKey
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.conflicts
import cx.lpm.mobile.feature.projects.ActionRunStep
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/**
 * The project's CI in its menu and its sheet (iOS `ProjectRunControl` + `GitChecksSheet`
 * + `GitMergeSection`).
 */
data class GitChecksUiState(
    /** The Mac answers `gitChecks`. */
    val available: Boolean = false,
    val checks: GitChecks? = null,
    val branch: String = "",
    /** Local commits the upstream hasn't seen. */
    val ahead: Int = 0,
    /** Commits it has that aren't here. */
    val behind: Int = 0,
    /** A push, or the pull before it, is out. */
    val pushing: Boolean = false,
    /** What the project shows as, for the question before a push. */
    val projectLabel: String = "",
    val rerunning: Boolean = false,
    val rerunError: String? = null,
    /** The Mac starts agents in new tabs. */
    val canFix: Boolean = false,
    /**
     * What can fix the failing checks: the agents the New Tab sheet offers, as the
     * desktop's checks menu lists them; null until the Mac says which it has.
     */
    val fixTabs: List<LaunchpadTab>? = null,
    val step: ActionRunStep? = null,
    /** The Mac merges pull requests (`gitMergePr`). */
    val canMerge: Boolean = false,
    /** The Mac merges once the checks pass, and past the rules (`gitMergeWhenReady`). */
    val canMergeWhenReady: Boolean = false,
    val merging: Boolean = false,
    /** Merge When Checks Pass being armed or cancelled. */
    val arming: Boolean = false,
    /** How arming it last went, felt while the sheet shows. */
    val mergeFeedback: HapticCue? = null,
    val mergeError: String? = null,
    /** The pull request this phone just merged, until the sheet closes. */
    val merged: MergedPullRequest? = null,
    /** The method last merged with, as the wire names it. */
    val mergeMethod: String = GitMergeMethod.SQUASH.wire,
    /** The Mac reads a failed job's log (`gitCheckLog`): a failed check opens to it. */
    val canReadLogs: Boolean = false,
    /** The failed checks' logs and why they couldn't be read, by check URL. */
    val logs: Map<String, CheckLog> = emptyMap(),
    val logErrors: Map<String, String> = emptyMap(),
    /** The Mac can keep an agent fixing until the checks pass. */
    val canKeepFixing: Boolean = false,
    /** The project's loop, running or lately ended. */
    val fixLoop: CiFixLoop? = null,
    val fixLoopError: String? = null,
    /** The Mac brings the base branch's new commits into the pull request (`prUpdateBranch`). */
    val canUpdateBranch: Boolean = false,
    val updatingBranch: Boolean = false,
    val updateError: String? = null,
    /** What the last Update Branch did. */
    val updated: String? = null,
    /** Going back to the base branch once the pull request is merged. */
    val baseSwitch: BaseSwitch = BaseSwitch()
) {
    /** The pull request conflicts with its base and an agent can be told to resolve it. */
    val canResolve: Boolean
        get() = checks?.let {
            it.conflicts && it.resolvePrompt != null && canFix && it.verdict != CiCheck.State.FAIL
        } == true

    val unpushedNote: String? get() = checks?.unpushedNote(ahead)

    /** The remembered method when the repository allows it, else the first it allows. */
    val selectedMethod: GitMergeMethod
        get() {
            val methods = checks?.pr?.merge?.methods.orEmpty()
            return methods.firstOrNull { it.wire == mergeMethod } ?: methods.firstOrNull()
                ?: GitMergeMethod.SQUASH
        }
}

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = GitChecksViewModel.Factory::class)
class GitChecksViewModel @AssistedInject constructor(
    @Assisted private val project: String,
    @Assisted private val sessionKey: SessionKey,
    private val sessions: MacSessions,
    private val actionMemory: ActionMemory,
    private val prefs: AppPreferences
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(project: String, session: SessionKey): GitChecksViewModel
    }

    private val session: MacSession? get() = sessions[sessionKey]

    /** What the agent being started is told: the failing checks, or the conflicts. */
    private var prompt: String? = null

    /** Whether Keep fixing until green follows the agent being started. */
    private var loops = false
    private val fixer = AgentFixer(
        project,
        { session },
        actionMemory,
        beforeStart = { option ->
            if (loops) session?.store<GitChecksStore>()?.startLoop(project, option.label)
        }
    ) { prompt }

    private val mergeMethod = prefs.data.map {
        prefs.string(PreferenceKeys.GIT_MERGE_METHOD) ?: GitMergeMethod.SQUASH.wire
    }

    val uiState: StateFlow<GitChecksUiState> = sessions.session(sessionKey)
        .flatMapLatest { s -> s?.let(::checksState) ?: flowOf(GitChecksUiState()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), GitChecksUiState())

    private fun checksState(s: MacSession) = combine(
        s.store<GitChecksStore>().state,
        s.store<GitStore>().state,
        combine(
            s.state,
            s.store<PrReviewStore>().state,
            baseSwitch(s),
            s.store<ProjectsStore>().state.map { it.projectLabel(project) }.distinctUntilChanged()
        ) { _, pr, to, label -> Triple(pr, to, label) },
        fixTabs(s, project, actionMemory),
        combine(
            fixer.step,
            mergeMethod,
            s.store<GitExtrasStore>().state
                .map { it.checkLogs[project].orEmpty() to it.checkLogErrors[project].orEmpty() }
                .distinctUntilChanged(),
            ::Triple
        )
    ) { ci, git, (review, baseSwitch, label), tabs, (step, method, logs) ->
        val snapshot = git.snapshots[project]
        val store = s.store<GitChecksStore>()
        val pr = ci.results[project]?.pr?.let { PrKey(project, it.number) }
        GitChecksUiState(
            available = store.available,
            checks = ci.results[project],
            branch = snapshot?.branch.orEmpty(),
            ahead = snapshot?.ahead ?: 0,
            behind = snapshot?.behind ?: 0,
            pushing = project in git.pushing || project in git.pulling,
            projectLabel = label,
            rerunning = project in ci.rerunning,
            rerunError = ci.rerunErrors[project],
            canFix = s.store<AgentLaunchStore>().canLaunchAgents,
            fixTabs = tabs,
            step = step,
            canMerge = store.canMerge,
            canMergeWhenReady = store.canMergeWhenReady,
            merging = project in ci.merging,
            arming = project in ci.arming,
            mergeFeedback = ci.mergeFeedback[project],
            mergeError = ci.mergeErrors[project],
            merged = ci.merged[project],
            mergeMethod = method,
            canReadLogs = s.store<GitExtrasStore>().canReadCheckLogs,
            logs = logs.first,
            logErrors = logs.second,
            canKeepFixing = store.canKeepFixing,
            fixLoop = ci.loops[project],
            fixLoopError = ci.loopErrors[project],
            canUpdateBranch = s.store<PrReviewStore>().available,
            updatingBranch = pr != null && pr in review.updating,
            updateError = pr?.let { review.updateErrors[it] },
            updated = review.updated[project],
            baseSwitch = baseSwitch
        )
    }

    private fun baseSwitch(s: MacSession) = combine(
        s.store<GitStore>().state.map { it.snapshots[project] },
        s.store<ProjectsStore>().state.map { p ->
            p.projects.any { it.name == project && it.worktree }
        },
        s.store<GitAutoStore>().state
    ) { snapshot, worktree, auto -> BaseSwitch.of(project, snapshot, worktree, auto) }
        .distinctUntilChanged()

    /** Each time the folder went back to the base branch: the sheet offering it closes. */
    val switched: Flow<Unit> = sessions.session(sessionKey).flatMapLatest { s ->
        s?.store<GitAutoStore>()?.state?.map { it.switchedTick[project] }
            ?.distinctUntilChanged()?.drop(1)?.map { } ?: emptyFlow()
    }

    fun switchToBase(base: String) {
        session?.store<GitAutoStore>()?.switchToBase(project, base)
    }

    fun dismissSwitchError() {
        session?.store<GitAutoStore>()?.dismissSwitchError(project)
    }

    /** Bring the base branch's new commits into the pull request; the answer shows under it. */
    fun updateBranch() {
        val number = uiState.value.checks?.pr?.number ?: return
        session?.store<PrReviewStore>()?.updateBranch(PrKey(project, number))
    }

    fun load() {
        session?.store<GitChecksStore>()?.load(project)
    }

    /** Another branch is checked out. */
    fun forgetAnswer() {
        session?.store<GitChecksStore>()?.forgetAnswer(project)
    }

    /** The commits a merge would leave out, after a pull when origin has its own. */
    fun push() {
        val git = session?.store<GitStore>() ?: return
        if (uiState.value.behind > 0) {
            git.pushAgain(project, GitOpError.Repush.PullFirst)
        } else {
            git.push(project)
        }
    }

    /** The sheet came up: ask which agents the Mac can start now. */
    fun loadAgents() {
        session?.store<AgentLaunchStore>()?.takeIf { it.canLaunchAgents }?.loadOptions()
    }

    fun rerun() {
        forgetLogs()
        session?.store<GitChecksStore>()?.rerun(project)
    }

    /** A failed check opened: read why it failed on the Mac. */
    fun loadLog(url: String) {
        session?.store<GitExtrasStore>()?.loadCheckLog(project, url)
    }

    /** The sheet came up, or the jobs run again: their logs are new. */
    fun forgetLogs() {
        session?.store<GitExtrasStore>()?.forgetCheckLogs(project)
    }

    fun merge(method: GitMergeMethod, deleteBranch: Boolean) {
        session?.store<GitChecksStore>()?.merge(project, method, deleteBranch)
    }

    /** Merges now, past the base branch's rules. */
    fun bypassAndMerge(method: GitMergeMethod, deleteBranch: Boolean) {
        session?.store<GitChecksStore>()?.merge(project, method, deleteBranch, bypass = true)
    }

    fun mergeWhenReady(method: GitMergeMethod, deleteBranch: Boolean, bypass: Boolean) {
        session?.store<GitChecksStore>()?.mergeWhenReady(project, method, deleteBranch, bypass)
    }

    fun cancelMergeWhenReady() {
        session?.store<GitChecksStore>()?.cancelMergeWhenReady(project)
    }

    fun pickMergeMethod(method: GitMergeMethod) {
        prefs.setString(PreferenceKeys.GIT_MERGE_METHOD, method.wire)
    }

    /** The sheet closed. */
    fun forgetMerge() {
        session?.store<GitChecksStore>()?.forgetMerge(project)
    }

    /**
     * [option] in a new tab, told what the desktop's Fix with … tells it. An action with
     * inputs or a confirmation asks for them first: false until it starts.
     */
    fun fix(option: LaunchpadOption, onSpawn: (TerminalInfo) -> Unit): Boolean {
        loops = false
        prompt = uiState.value.checks?.fixPrompt
        return fixer.fix(option, onSpawn)
    }

    /**
     * [fix], with Keep fixing until green armed for its tab first: the Mac follows the
     * tab the project opens next, told to push its fix.
     */
    fun fixUntilGreen(option: LaunchpadOption, onSpawn: (TerminalInfo) -> Unit): Boolean {
        val checks = uiState.value.checks
        loops = uiState.value.canKeepFixing
        prompt = checks?.fixLoopPrompt.takeIf { loops } ?: checks?.fixPrompt
        return fixer.fix(option, onSpawn)
    }

    fun stopFixLoop() {
        session?.store<GitChecksStore>()?.stopLoop(project)
    }

    /** [option] in a new tab, told to merge the base branch and resolve the conflicts. */
    fun resolve(option: LaunchpadOption, onSpawn: (TerminalInfo) -> Unit): Boolean {
        loops = false
        prompt = uiState.value.checks?.resolvePrompt
        return fixer.fix(option, onSpawn)
    }

    /** The action's inputs are in: its confirmation, or it starts (true). */
    fun submitInputs(values: Map<String, String>, onSpawn: (TerminalInfo) -> Unit): Boolean =
        fixer.submitInputs(values, onSpawn)

    fun confirm(onSpawn: (TerminalInfo) -> Unit) = fixer.confirm(onSpawn)

    /** Cancel the inputs or the confirmation, if still showing. */
    fun dismissStep(shown: ActionRunStep) = fixer.dismissStep(shown)
}
