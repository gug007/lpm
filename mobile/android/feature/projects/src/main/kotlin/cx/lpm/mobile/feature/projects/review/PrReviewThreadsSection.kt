package cx.lpm.mobile.feature.projects.review

import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ReviewThread
import cx.lpm.mobile.feature.projects.R

/**
 * The review comments still open on the pull request, as the desktop's PR card lists
 * them (iOS `PrReviewThreadsSection`), each one answered or resolved on GitHub from here.
 */
@Composable
internal fun PrReviewThreadsSection(
    state: PrReviewUiState,
    onReply: (ReviewThread) -> Unit,
    onResolve: (ReviewThread) -> Unit,
    onOpen: (ReviewThread) -> Unit,
    modifier: Modifier = Modifier
) {
    val threads = state.threads
    val count = threads.size
    ListSection(
        modifier = modifier,
        header = pluralStringResource(R.plurals.review_threads_to_answer, count, count),
        footer = state.threadError,
        footerColor = LpmTheme.colors.red
    ) {
        threads.forEach { thread ->
            key(thread.id) {
                PrReviewThreadRow(
                    thread = thread,
                    busy = state.threadsBusy[thread.id],
                    onOpen = { onOpen(thread) },
                    onReply = { onReply(thread) },
                    onResolve = { onResolve(thread) }
                )
            }
        }
    }
}
