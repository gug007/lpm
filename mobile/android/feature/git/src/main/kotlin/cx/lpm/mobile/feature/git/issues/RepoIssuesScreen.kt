package cx.lpm.mobile.feature.git.issues

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.feature.git.R

/** What the list's rows and bar do. */
@Immutable
class RepoIssuesActions(
    val back: () -> Unit = {},
    val search: (String) -> Unit = {},
    val refresh: () -> Unit = {},
    val pick: (RepoIssue) -> Unit = {}
)

/**
 * The repository's open issues (iOS `RepoIssuesScreen`), newest first, searchable and
 * pulled down to read again. Picking one starts an agent on it.
 */
@Composable
fun RepoIssuesScreen(
    state: RepoIssuesUiState,
    refreshing: Boolean,
    modifier: Modifier = Modifier,
    actions: RepoIssuesActions = RepoIssuesActions()
) {
    val colors = LpmTheme.colors
    Column(
        modifier
            .fillMaxSize()
            .background(colors.systemGroupedBackground)
    ) {
        LpmTopBar(
            title = stringResource(R.string.issues_title),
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
        RepoIssuesList(state, refreshing, actions, Modifier.weight(1f))
    }
}

/** The issues the search finds, or what to say in their place. [opens] marks rows that do. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun RepoIssuesList(
    state: RepoIssuesUiState,
    refreshing: Boolean,
    actions: RepoIssuesActions,
    modifier: Modifier = Modifier,
    opens: Boolean = true
) {
    PullToRefreshBox(
        isRefreshing = refreshing,
        onRefresh = actions.refresh,
        modifier = modifier.fillMaxWidth()
    ) {
        val shown = state.shown
        Column(
            Modifier
                .underTabBar()
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(
                    top = ListDefaults.ContentTopPadding,
                    bottom = 24.dp + LocalTabBarRoom.current
                )
        ) {
            if (shown.isNotEmpty()) {
                ListSection {
                    shown.forEach { issue ->
                        key(issue.number) { RepoIssueRow(issue, opens) { actions.pick(issue) } }
                    }
                }
            }
        }
        if (shown.isEmpty()) IssuesOverlay(state)
    }
}

/** The spinner, the failure, no issues at all, or none that match the search. */
@Composable
private fun IssuesOverlay(state: RepoIssuesUiState) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        val issues = state.issues
        when {
            issues != null && issues.isEmpty() -> EmptyState(
                title = stringResource(R.string.issues_empty),
                icon = painterResource(DesignR.drawable.ic_adjust),
                description = stringResource(R.string.issues_empty_description)
            )

            issues != null -> EmptyState(
                title = stringResource(R.string.issues_no_results, state.query.trim()),
                icon = painterResource(DesignR.drawable.ic_search),
                description = stringResource(R.string.issues_no_results_description)
            )

            state.error != null -> EmptyState(
                title = stringResource(R.string.issues_load_failed),
                icon = painterResource(DesignR.drawable.ic_warning),
                description = state.error
            )

            else -> ActivityIndicator()
        }
    }
}

/** "#431 Payout retries give up too early", and under it its labels and who opened it. */
@Composable
private fun RepoIssueRow(issue: RepoIssue, opens: Boolean, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    val byline = issueByline(issue)
    ListRow(onClick = onClick, trailing = { if (opens) DisclosureChevron() }) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                text = "#${issue.number}",
                style = LpmTheme.typography.subheadline.copy(
                    fontFeatureSettings = "tnum"
                ),
                color = colors.secondaryLabel,
                modifier = Modifier.alignByBaseline()
            )
            Column(
                Modifier
                    .weight(1f)
                    .alignByBaseline(),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                Text(
                    text = issue.title,
                    style = LpmTheme.typography.body,
                    color = colors.label,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis
                )
                if (byline.isNotEmpty()) {
                    Text(
                        text = byline,
                        style = LpmTheme.typography.footnote,
                        color = colors.secondaryLabel,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

/** "bug · opened by dana": its labels and who opened it. */
@Composable
internal fun issueByline(issue: RepoIssue): String {
    val opener = if (issue.author.isEmpty()) {
        ""
    } else {
        stringResource(R.string.issues_opened_by, issue.author)
    }
    return (issue.labels + opener).filter { it.isNotEmpty() }.joinToString(" · ")
}
