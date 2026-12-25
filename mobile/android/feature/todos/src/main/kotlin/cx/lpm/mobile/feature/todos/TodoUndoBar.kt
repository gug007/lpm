package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.ui.UndoBar

/** Undo for the to-dos just deleted, while the Mac hasn't heard (iOS `todoUndoBar`). */
@Composable
internal fun TodoUndoBar(
    removing: List<Todo>,
    onUndo: () -> Unit,
    modifier: Modifier = Modifier,
    windowInsets: WindowInsets = WindowInsets(0)
) {
    val message = when (removing.size) {
        0 -> null

        1 -> stringResource(R.string.todos_deleted, removing.first().title)

        else -> pluralStringResource(
            R.plurals.todos_deleted_count,
            removing.size,
            removing.size
        )
    }
    UndoBar(message, onUndo, modifier, windowInsets)
}

/** The same at the bottom of a project's screen, for the ones [ProjectTodosSection] lists. */
@Composable
fun ProjectTodosUndo(
    session: SessionKey,
    project: String,
    viewModel: TodosViewModel = projectTodosViewModel(session, project)
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    TodoUndoBar(state.removing, viewModel::undoRemove)
}
