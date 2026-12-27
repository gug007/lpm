package cx.lpm.mobile.feature.git.history

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.git.GitHistorySearch
import cx.lpm.mobile.core.designsystem.component.PlainListDefaults
import cx.lpm.mobile.core.designsystem.component.plainListSeparator
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.HistoryCommit
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.review.FileNote
import cx.lpm.mobile.feature.git.review.FileNoteRow

/** What History's search found, in place of the branch's commits while something is typed. */
internal fun LazyListScope.commitSearchRows(
    state: CommitHistoryUiState,
    search: GitHistorySearch,
    onOpen: (HistoryCommit) -> Unit,
    onRetry: () -> Unit
) {
    val commits = search.commits.orEmpty()
    if (commits.isEmpty()) {
        item(key = "nothing") { NothingFound(search, onRetry) }
        return
    }
    item(key = "count") { FoundCount(commits.size, search.hasMore) }
    commits.forEachIndexed { index, commit ->
        item(key = commit.id) {
            HistoryCommitRow(
                commit = commit,
                ci = state.checks[commit.hash],
                now = state.now,
                first = index == 0,
                separator = true,
                onOpen = { onOpen(commit) }
            )
        }
    }
}

/** "12 commits", "200+ commits". */
@Composable
private fun FoundCount(count: Int, more: Boolean) {
    Text(
        text = if (more) {
            stringResource(R.string.git_history_found_more, count)
        } else {
            pluralStringResource(R.plurals.git_history_found, count, count)
        },
        style = LpmTheme.typography.subheadline.copy(
            fontWeight = FontWeight.SemiBold,
            fontFeatureSettings = "tnum"
        ),
        color = LpmTheme.colors.secondaryLabel,
        modifier = Modifier
            .fillMaxWidth()
            .semantics { heading() }
            .padding(horizontal = PlainListDefaults.RowPadding, vertical = 6.dp)
    )
}

@Composable
private fun NothingFound(search: GitHistorySearch, onRetry: () -> Unit) {
    val separated = Modifier.plainListSeparator(LpmTheme.colors.listSeparator, top = true)
    val error = search.error
    when {
        error != null -> FileNoteRow(FileNote.Failed(error), onRetry, separated)

        search.searching -> LoadingLine(stringResource(R.string.git_history_searching), separated)

        else -> HistoryNoteLine(
            text = stringResource(R.string.git_history_no_match, search.query),
            modifier = separated
        )
    }
}
