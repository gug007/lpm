package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.navigation.PrConversationKey
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.review.PrNoteRow

/**
 * A pull request's discussion (iOS `PrConversationScreen`): each verdict, comment on a
 * line and reply, oldest first.
 */
@Composable
fun PrConversationRoute(
    key: PrConversationKey,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: PullRequestViewModel =
        hiltViewModel<PullRequestViewModel, PullRequestViewModel.Factory>(
            creationCallback = { it.create(key.project, key.number, key.session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val notes = state.discussion?.notes.orEmpty()
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        PrTopBar(title = stringResource(R.string.pr_conversation), onBack = onBack)
        if (notes.isEmpty()) {
            PrCentered {
                EmptyState(
                    title = stringResource(R.string.pr_no_comments_title),
                    icon = painterResource(DesignR.drawable.ic_chat_bubble),
                    description = stringResource(R.string.pr_no_comments_description, key.number)
                )
            }
        } else {
            Column(
                Modifier
                    .underTabBar()
                    .verticalScroll(rememberScrollState())
                    .padding(
                        top = ListDefaults.ContentTopPadding,
                        bottom =
                            24.dp + LocalTabBarRoom.current
                    )
            ) {
                ListSection { notes.forEach { PrNoteRow(it) } }
            }
        }
    }
}
