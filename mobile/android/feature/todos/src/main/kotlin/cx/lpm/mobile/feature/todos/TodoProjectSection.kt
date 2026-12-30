package cx.lpm.mobile.feature.todos

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PickerRow

/** The project a to-do runs in, which one from the Inbox still needs. */
@Composable
internal fun TodoProjectSection(
    project: String,
    state: TodosUiState,
    onSelect: (project: String) -> Unit
) {
    ListSection(
        footer = if (project.isEmpty()) stringResource(R.string.todo_pick_project) else null
    ) {
        TodoProjectRow(project, state, onSelect)
    }
}

/** Picks the project a to-do is for, the Inbox first. */
@Composable
internal fun TodoProjectRow(
    project: String,
    state: TodosUiState,
    onSelect: (project: String) -> Unit
) {
    PickerRow(
        title = stringResource(R.string.todo_new_project),
        options = listOf("") + state.projectTitles.keys,
        selected = project,
        onSelect = onSelect,
        optionLabel = state::projectTitle
    )
}
