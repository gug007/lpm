package cx.lpm.mobile.feature.git.branch

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.navigation.GitBranchKey
import cx.lpm.mobile.core.navigation.GitIssuesKey
import cx.lpm.mobile.feature.git.issues.RepoIssuesActions
import cx.lpm.mobile.feature.git.issues.RepoIssuesPicker
import cx.lpm.mobile.feature.git.issues.RepoIssuesViewModel

/**
 * The repository's open issues, to pick the one a new branch is for (iOS
 * `BranchIssuePicker`).
 */
@Composable
internal fun BranchIssuePage(
    key: GitBranchKey,
    onPick: (RepoIssue) -> Unit,
    onBack: () -> Unit,
    viewModel: RepoIssuesViewModel =
        hiltViewModel<RepoIssuesViewModel, RepoIssuesViewModel.Factory>(
            creationCallback = { it.create(GitIssuesKey(key.project, key.session)) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val refreshing by viewModel.refreshing.collectAsStateWithLifecycle()
    RepoIssuesPicker(
        state = state,
        refreshing = refreshing,
        actions = RepoIssuesActions(
            back = onBack,
            search = viewModel::search,
            refresh = viewModel::refresh,
            pick = onPick
        )
    )
}
