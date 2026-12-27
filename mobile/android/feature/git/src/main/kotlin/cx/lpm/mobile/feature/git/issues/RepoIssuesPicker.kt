package cx.lpm.mobile.feature.git.issues

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.ui.SheetBar

/** The repository's open issues in a sheet, to pick one from. */
@Composable
internal fun RepoIssuesPicker(
    state: RepoIssuesUiState,
    refreshing: Boolean,
    actions: RepoIssuesActions
) {
    Column(Modifier.fillMaxSize().imePadding()) {
        SheetBar(
            title = stringResource(R.string.git_branch_from_issue_title),
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.back),
                    onClick = actions.back
                )
            }
        )
        SearchField(
            query = state.query,
            onQueryChange = actions.search,
            placeholder = stringResource(R.string.issues_search),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
        )
        RepoIssuesList(state, refreshing, actions, Modifier.weight(1f), opens = false)
    }
}
