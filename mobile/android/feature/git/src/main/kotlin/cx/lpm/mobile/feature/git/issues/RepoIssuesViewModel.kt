package cx.lpm.mobile.feature.git.issues

import androidx.compose.runtime.Immutable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.git.GitExtrasState
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.navigation.GitIssuesKey
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@Immutable
data class RepoIssuesUiState(
    /** Null until the Mac first lists them. */
    val issues: List<RepoIssue>? = null,
    /** Why they couldn't be read, while there's no list to show. */
    val error: String? = null,
    val query: String = ""
) {
    val shown: List<RepoIssue>
        get() {
            val trimmed = query.trim()
            return issues.orEmpty().filter { trimmed.isEmpty() || it.foundBy(trimmed) }
        }
}

/**
 * The repository's open issues (iOS `RepoIssuesScreen`), newest first, read fresh as
 * the list opens and when it's pulled down.
 */
@HiltViewModel(assistedFactory = RepoIssuesViewModel.Factory::class)
class RepoIssuesViewModel @AssistedInject constructor(
    @Assisted key: GitIssuesKey,
    sessions: MacSessions
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(key: GitIssuesKey): RepoIssuesViewModel
    }

    private val project = key.project
    private val extras: GitExtrasStore? = sessions[key.session]?.store()
    private val query = MutableStateFlow("")
    private val mutableRefreshing = MutableStateFlow(false)
    val refreshing: StateFlow<Boolean> = mutableRefreshing.asStateFlow()

    val uiState: StateFlow<RepoIssuesUiState> = combine(
        extras?.state ?: flowOf(GitExtrasState()),
        query
    ) { s, q ->
        RepoIssuesUiState(issues = s.issues[project], error = s.issueErrors[project], query = q)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), RepoIssuesUiState())

    init {
        viewModelScope.launch { extras?.refreshIssues(project) }
    }

    fun search(text: String) {
        query.value = text
    }

    fun refresh() {
        viewModelScope.launch {
            mutableRefreshing.value = true
            extras?.refreshIssues(project)
            mutableRefreshing.value = false
        }
    }
}
