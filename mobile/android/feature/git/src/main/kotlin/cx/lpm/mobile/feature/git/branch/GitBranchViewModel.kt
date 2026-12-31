package cx.lpm.mobile.feature.git.branch

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitState
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.GitBranchPull
import cx.lpm.mobile.core.model.workingAgentNames
import cx.lpm.mobile.core.navigation.GitBranchKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@Immutable
data class GitBranchUiState(
    /** Null until the list loads. */
    val branches: List<GitBranch>? = null,
    val current: String = "",
    val error: String? = null,
    /** The branch being checked out. */
    val checkingOut: String? = null,
    /** The list is refreshing: its checkmark can still be the last time's. */
    val loading: Boolean = false,
    val creating: Boolean = false,
    /** A switch went through: the sheet closes. */
    val switched: Boolean = false,
    /** The pull request made from each branch that has one. */
    val pulls: Map<String, GitBranchPull> = emptyMap(),
    /** The agents a switch would change the files under. */
    val working: List<String> = emptyList(),
    /** The Mac names a new branch's issue ("From Issue…"). */
    val canBranchFromIssue: Boolean = false,
    /** The changed files that would come along onto a new branch. */
    val uncommitted: Int = 0
) {
    val local: List<GitBranch> get() = branches.orEmpty().filterNot { it.isRemote }
    val remote: List<GitBranch> get() = branches.orEmpty().filter { it.isRemote }

    fun isCurrent(branch: GitBranch): Boolean = !branch.isRemote && branch.name == current
}

/**
 * "Switch Branch…" (iOS `GitBranchSheet`): the project's local branches, then
 * remote-only ones, the current one checked; tapping one checks it out, "+" creates
 * one off HEAD. A switch refreshes the snapshot and the project list.
 */
@HiltViewModel(assistedFactory = GitBranchViewModel.Factory::class)
class GitBranchViewModel @AssistedInject constructor(
    @Assisted key: GitBranchKey,
    sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(key: GitBranchKey): GitBranchViewModel
    }

    private val project = key.project
    private val session = sessions[key.session]
    private val git: GitStore? = session?.store()
    private val switched = MutableStateFlow(false)

    val uiState: StateFlow<GitBranchUiState> = combine(
        git?.state ?: flowOf(GitState()),
        switched,
        session?.store<ProjectsStore>()?.state
            ?.map { it.project(project)?.workingAgentNames.orEmpty() }
            ?.distinctUntilChanged() ?: flowOf(emptyList())
    ) { g, done, working ->
        GitBranchUiState(
            branches = g.branches[project],
            current = g.currentBranch[project] ?: g.snapshots[project]?.branch.orEmpty(),
            error = g.branchError[project],
            checkingOut = g.checkingOut[project],
            loading = project in g.branchesLoading,
            creating = project in g.creatingBranch,
            switched = done,
            pulls = g.branchPulls[project].orEmpty(),
            working = working,
            canBranchFromIssue = session?.store<GitExtrasStore>()?.canBranchFromIssue == true,
            uncommitted = g.snapshots[project]?.files?.size ?: 0
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), GitBranchUiState())

    init {
        git?.let { store ->
            store.loadBranches(project)
            viewModelScope.launch {
                store.state.map { it.checkoutTick[project] }.distinctUntilChanged().drop(1)
                    .collect { switched.value = true }
            }
        }
    }

    fun retry() {
        git?.loadBranches(project)
    }

    fun checkout(branch: GitBranch) {
        git?.checkout(project, branch.name, branch.remote)
    }

    /** [issue] is the one the branch is for, which its pull request then closes. */
    fun createBranch(name: String, issue: Int? = null) {
        git?.createBranch(project, name, issue)
    }

    fun dismissError() {
        git?.dismissBranchError(project)
    }
}
