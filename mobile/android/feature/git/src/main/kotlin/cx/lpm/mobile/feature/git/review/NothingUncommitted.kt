package cx.lpm.mobile.feature.git.review

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.git.R

/**
 * Changes with nothing uncommitted (iOS `NothingUncommitted`): the other scopes that
 * still have files to read, and the branch's pull request.
 */
@Composable
internal fun NothingUncommitted(
    state: GitReviewUiState,
    onShow: (ReviewScope) -> Unit,
    onCreatePullRequest: () -> Unit,
    modifier: Modifier = Modifier
) {
    val others = state.otherScopes
    EmptyState(
        title = stringResource(R.string.git_review_no_changes),
        icon = painterResource(DesignR.drawable.ic_check_circle),
        modifier = modifier,
        description = {
            Text(
                text = stringResource(
                    if (others.isEmpty()) {
                        R.string.git_review_all_committed
                    } else {
                        R.string.git_review_all_committed_others
                    }
                ),
                style = LpmTheme.typography.body,
                color = LpmTheme.colors.secondaryLabel,
                textAlign = TextAlign.Center
            )
        },
        actions = if (others.isEmpty() && !state.ghCli) {
            null
        } else {
            {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (others.isNotEmpty()) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            others.forEach { (scope, files) ->
                                ScopeButton(scope, files) { onShow(scope) }
                            }
                        }
                    }
                    if (state.ghCli) CreatePullRequestButton(onCreatePullRequest)
                }
            }
        }
    )
}

@Composable
private fun ScopeButton(scope: ReviewScope, files: Int, onClick: () -> Unit) {
    val label = stringResource(
        if (scope == ReviewScope.LastTurn) R.string.git_scope_turn else R.string.git_scope_branch
    )
    val spoken = pluralStringResource(R.plurals.git_scope_files_spoken, files, label, files)
    CapsuleButton(
        text = stringResource(R.string.git_scope_count, label, files),
        onClick = onClick,
        modifier = Modifier.semantics { contentDescription = spoken },
        textStyle = LpmTheme.typography.body
    )
}

@Composable
private fun CreatePullRequestButton(onClick: () -> Unit) {
    CapsuleButton(
        text = stringResource(R.string.git_review_create_pr),
        onClick = onClick,
        textStyle = LpmTheme.typography.body,
        leading = {
            Icon(
                painter = painterResource(DesignR.drawable.ic_merge),
                contentDescription = null,
                tint = LpmTheme.colors.tint,
                modifier = Modifier.size(20.dp)
            )
        }
    )
}
