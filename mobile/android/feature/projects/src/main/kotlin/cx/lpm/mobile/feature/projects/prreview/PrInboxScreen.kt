package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.WaitingPr
import cx.lpm.mobile.core.navigation.PrInboxKey
import cx.lpm.mobile.core.navigation.PrReviewKey
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.menu.GitNoticeBanner

/**
 * The open pull requests in the project's repository whose review is asked of you,
 * newest activity first, one built on another after it (iOS `PrInboxScreen`). One opens to
 * its files, discussion and review.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PrInboxRoute(
    key: PrInboxKey,
    onOpen: (PrReviewKey) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: PrInboxViewModel = hiltViewModel<PrInboxViewModel, PrInboxViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(state.ready) { if (state.ready) viewModel.show() }
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        Box {
            PrTopBar(title = stringResource(R.string.git_waiting_review), onBack = onBack)
            GitNoticeBanner(
                notice = state.notice,
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
        PullToRefreshBox(
            isRefreshing = false,
            onRefresh = viewModel::reload,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            val prs = state.prs
            if (prs != null && prs.isEmpty()) {
                PrCentered {
                    EmptyState(
                        title = stringResource(R.string.pr_inbox_empty_title),
                        icon = painterResource(DesignR.drawable.ic_check_circle),
                        description = stringResource(R.string.pr_inbox_empty_description)
                    )
                }
            }
            LazyColumn(
                Modifier.underTabBar().fillMaxSize(),
                contentPadding = PaddingValues(top = 8.dp, bottom = 24.dp + LocalTabBarRoom.current)
            ) {
                item(key = "list") {
                    InboxList(state, onRetry = viewModel::reload) {
                        onOpen(PrReviewKey(key.project, it.number, key.session))
                    }
                }
            }
        }
    }
}

@Composable
private fun InboxList(state: PrInboxUiState, onRetry: () -> Unit, onOpen: (WaitingPr) -> Unit) {
    val prs = state.prs
    val error = state.error
    if (prs != null && prs.isEmpty()) return
    ListSection {
        when {
            prs != null -> prs.forEach { pr ->
                WaitingPrRow(pr, onClick = { onOpen(pr) })
            }

            error != null -> PrErrorRow(error, onRetry)

            else -> PrLoadingRow(stringResource(R.string.pr_asking))
        }
    }
}

/** One pull request in the list: its title, then who opened it, its size and checks. */
@Composable
private fun WaitingPrRow(pr: WaitingPr, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    ListRow(
        modifier = Modifier.semantics(mergeDescendants = true) {},
        onClick = onClick,
        leading = {
            Icon(
                painter = painterResource(DesignR.drawable.ic_merge),
                contentDescription = null,
                tint = if (pr.isDraft) colors.secondaryLabel else colors.green,
                modifier = Modifier.size(22.dp)
            )
        },
        trailing = { DisclosureChevron() }
    ) {
        Column(
            Modifier
                .weight(1f)
                .padding(vertical = 2.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Text(
                pr.title,
                style = LpmTheme.typography.body.copy(fontWeight = FontWeight.Medium),
                color = colors.label,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Row {
                PrMetaLine(
                    number = pr.number,
                    author = pr.author,
                    additions = pr.additions,
                    deletions = pr.deletions,
                    files = pr.changedFiles,
                    checks = pr.checks,
                    draft = pr.isDraft
                )
            }
            pr.stack?.let { PrStackLine(it) }
        }
    }
}
