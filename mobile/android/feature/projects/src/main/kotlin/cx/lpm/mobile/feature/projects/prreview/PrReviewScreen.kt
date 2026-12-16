package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.NavigationRow
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrDetails
import cx.lpm.mobile.core.model.PrReviewer
import cx.lpm.mobile.core.navigation.PrConversationKey
import cx.lpm.mobile.core.navigation.PrFilesKey
import cx.lpm.mobile.core.navigation.PrReviewKey
import cx.lpm.mobile.feature.projects.R

/**
 * One pull request waiting on your review (iOS `PrReviewScreen`): what it is, its files
 * with your notes on their lines, its discussion and reviewers, then your review:
 * Comment, Approve or Request changes, with a summary, sent through `gh` on the Mac.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PrReviewRoute(
    key: PrReviewKey,
    onOpen: (NavKey) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: PullRequestViewModel =
        hiltViewModel<PullRequestViewModel, PullRequestViewModel.Factory>(
            creationCallback = { it.create(key.project, key.number, key.session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val back by rememberUpdatedState(onBack)
    LaunchedEffect(state.ready) { if (state.ready) viewModel.load() }
    LaunchedEffect(state.submitted) {
        val verdict = state.submitted ?: return@LaunchedEffect
        viewModel.sent(verdict)
        back()
    }
    val uri = LocalUriHandler.current
    val files = { onOpen(PrFilesKey(key.project, key.number, key.session)) }
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        val url = state.pr?.url.orEmpty()
        PrTopBar(
            title = stringResource(R.string.pr_number, key.number),
            onBack = onBack,
            trailing = if (url.isNotEmpty()) {
                {
                    GlassIconButton(
                        icon = painterResource(DesignR.drawable.ic_open_in_new),
                        contentDescription = stringResource(R.string.pr_open_github),
                        onClick = { uri.openUri(url) }
                    )
                }
            } else {
                null
            }
        )
        val pr = state.pr
        val error = state.detailError
        when {
            pr != null -> PullToRefreshBox(
                isRefreshing = false,
                onRefresh = viewModel::reload,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                PrDetailsList(
                    state = state,
                    pr = pr,
                    onFiles = files,
                    onConversation = {
                        onOpen(PrConversationKey(key.project, key.number, key.session))
                    },
                    composer = {
                        PrReviewComposer(
                            state = state,
                            mine = pr.mine,
                            onDraft = viewModel::setDraft,
                            onFiles = files,
                            onSubmit = viewModel::submit
                        )
                    }
                )
            }

            error != null -> ListSection(Modifier.padding(top = 8.dp)) {
                PrErrorRow(error, onRetry = viewModel::reload)
            }

            else -> PrCentered { ActivityIndicator() }
        }
    }
}

@Composable
private fun PrDetailsList(
    state: PullRequestUiState,
    pr: PrDetails,
    onFiles: () -> Unit,
    onConversation: () -> Unit,
    composer: @Composable () -> Unit
) {
    val colors = LpmTheme.colors
    val noteCount = state.notes.size
    Column(
        Modifier
            .underTabBar()
            .fillMaxSize()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp + LocalTabBarRoom.current)
    ) {
        ListSection {
            PrHeaderRow(pr)
            if (pr.body.isNotEmpty()) PrBodyRow(pr.body)
        }
        ListSection {
            NavigationRow(
                title = stringResource(R.string.pr_files_changed),
                onClick = onFiles,
                value = if (noteCount > 0) {
                    pluralStringResource(R.plurals.pr_notes, noteCount, noteCount)
                } else {
                    pluralStringResource(R.plurals.pr_files, pr.changedFiles, pr.changedFiles)
                },
                leading = { RowIcon(DesignR.drawable.ic_find_in_page) }
            )
            val comments = state.discussion?.notes?.size ?: 0
            NavigationRow(
                title = stringResource(R.string.pr_conversation),
                onClick = onConversation,
                value = pluralStringResource(R.plurals.pr_comments, comments, comments),
                leading = { RowIcon(DesignR.drawable.ic_chat_bubble) }
            )
        }
        if (pr.reviewers.isNotEmpty()) {
            ListSection(header = stringResource(R.string.pr_reviewers)) {
                pr.reviewers.forEach { PrReviewerRow(it) }
            }
        }
        if (pr.isOpen) {
            composer()
        } else {
            ListSection {
                ListRow {
                    Text(
                        stringResource(R.string.pr_closed, pr.state.lowercase()),
                        style = LpmTheme.typography.body,
                        color = colors.secondaryLabel
                    )
                }
            }
        }
    }
}

@Composable
private fun PrHeaderRow(pr: PrDetails) {
    val colors = LpmTheme.colors
    ListRow {
        Column(
            Modifier
                .weight(1f)
                .padding(vertical = 2.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(pr.title, style = LpmTheme.typography.headline, color = colors.label)
            PrMetaLine(
                number = pr.number,
                author = pr.author,
                additions = pr.additions,
                deletions = pr.deletions,
                files = pr.changedFiles,
                checks = pr.checks,
                draft = pr.isDraft
            )
            if (pr.head.isNotEmpty() && pr.base.isNotEmpty()) {
                Text(
                    stringResource(R.string.pr_branches, pr.head, pr.base),
                    style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.MiddleEllipsis
                )
            }
        }
    }
}

/** The description, four lines until tapped. */
@Composable
private fun PrBodyRow(body: String) {
    var open by rememberSaveable { mutableStateOf(false) }
    val hint = stringResource(R.string.pr_show_description)
    ListRow {
        Text(
            body,
            style = LpmTheme.typography.callout,
            color = LpmTheme.colors.label,
            maxLines = if (open) Int.MAX_VALUE else 4,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .weight(1f)
                .animateContentSize()
                .clickableNoIndication(
                    onClick = { open = !open },
                    onClickLabel = hint.takeIf { !open }
                )
        )
    }
}

@Composable
private fun RowIcon(drawable: Int) {
    Icon(
        painter = painterResource(drawable),
        contentDescription = null,
        tint = LpmTheme.colors.secondaryLabel,
        modifier = Modifier.size(22.dp)
    )
}

/** A reviewer and where their review stands. */
@Composable
private fun PrReviewerRow(reviewer: PrReviewer) {
    val colors = LpmTheme.colors
    val color = when (reviewer.state) {
        PrReviewer.State.APPROVED -> colors.green
        PrReviewer.State.CHANGES -> colors.orange
        else -> colors.secondaryLabel
    }
    val icon = when (reviewer.state) {
        PrReviewer.State.APPROVED -> DesignR.drawable.ic_check_circle_fill
        PrReviewer.State.CHANGES -> DesignR.drawable.ic_error_fill
        PrReviewer.State.COMMENTED -> DesignR.drawable.ic_chat_bubble
        PrReviewer.State.WAITING -> DesignR.drawable.ic_schedule
    }
    ListRow(
        modifier = Modifier.semantics(mergeDescendants = true) {},
        leading = {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = color,
                modifier = Modifier.size(22.dp)
            )
        },
        trailing = {
            Text(reviewer.label, style = LpmTheme.typography.subheadline, color = color)
        }
    ) {
        Text(
            reviewer.login,
            style = LpmTheme.typography.body,
            color = colors.label,
            modifier = Modifier.weight(1f)
        )
    }
}
