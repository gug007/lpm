package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoResult
import cx.lpm.mobile.core.ui.ChangesSummary

/**
 * A to-do to review: how its run ended, what its agent said last and how much it changed,
 * with the way to the changes (iOS `TodoResultSection`, the desktop's TodoResultCard).
 */
@Composable
internal fun TodoResultSection(
    todo: Todo,
    result: TodoResult?,
    state: TodosUiState,
    now: Long,
    onReview: (project: String) -> Unit
) {
    val ranIn = result?.project.orEmpty()
    val answer = result?.answer
    ListSection {
        Column(
            Modifier.fillMaxWidth().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            TodoRunLine(todo, now)
            if (ranIn.isNotEmpty() && ranIn != todo.project) {
                Note(stringResource(R.string.todo_ran_in, state.projectTitle(ranIn)))
            }
            if (answer != null) {
                TodoAnswer(answer)
            } else if (result == null && state.tellsResults) {
                Note(stringResource(R.string.todo_reading_answer))
            }
        }
        result?.changes?.let { changes ->
            val opens = changes.uncommitted && ranIn in state.projectTitles
            ChangesRow(changes, onClick = { onReview(ranIn) }.takeIf { opens })
        }
    }
}

@Composable
private fun Note(text: String) = Text(
    text,
    style = LpmTheme.typography.footnote,
    color = LpmTheme.colors.secondaryLabel
)

@Composable
private fun ChangesRow(changes: TodoResult.Changes, onClick: (() -> Unit)?) {
    if (changes.files == 0) {
        val none =
            if (changes.ofRun) R.string.todo_changes_none_run else R.string.todo_changes_none
        ListRow {
            Text(
                stringResource(none),
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.secondaryLabel
            )
        }
        return
    }
    ListRow(onClick = onClick, trailing = { Counts(changes, opens = onClick != null) }) {
        Text(
            stringResource(
                if (changes.ofRun) R.string.todo_changes else R.string.todo_changes_uncommitted
            )
        )
    }
}

@Composable
private fun Counts(changes: TodoResult.Changes, opens: Boolean) = Row(
    horizontalArrangement = Arrangement.spacedBy(8.dp),
    verticalAlignment = Alignment.CenterVertically
) {
    ChangesSummary(
        added = changes.added,
        removed = changes.removed,
        files = changes.files,
        style = LpmTheme.typography.subheadline.copy(fontFeatureSettings = "tnum")
    )
    if (opens) DisclosureChevron()
}
