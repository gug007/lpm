package cx.lpm.mobile.feature.todos

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ListSectionSpacing
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.core.navigation.TodosKey
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.core.ui.tickingNow

/**
 * The project's to-dos under its services (iOS `ProjectTodosSection`): what needs your
 * review, what's running, then what's next, each opening as it does on the To-dos
 * screen, and a new one for the project. Only on a Mac that keeps to-dos.
 */
@Composable
fun ProjectTodosSection(
    session: SessionKey,
    project: String,
    onOpenTab: (project: String, terminalId: String) -> Unit,
    onOpenFile: (path: String) -> Unit,
    onSeeAll: () -> Unit,
    viewModel: TodosViewModel = projectTodosViewModel(session, project)
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    if (!state.available) return
    var adding by rememberSaveable { mutableStateOf(false) }
    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    val now = tickingNow(periodMs = MINUTE_MS)
    HapticEffect(state.feedback)
    val media = rememberTodoMedia(viewModel, onOpenFile)
    val open = state.sections.flatMap { it.items }
    val rowActions = TodoRowActions(
        open = {
            viewModel.open()
            opened = it.id
        },
        tick = { viewModel.setDone(it, it.status != Todo.Status.Done) },
        remove = viewModel::remove,
        moveToTop = viewModel::moveToTop
    )
    ListSection(
        header = if (open.isEmpty()) {
            stringResource(R.string.todos_title)
        } else {
            stringResource(R.string.todos_section_count, open.size)
        },
        headerAction = if (open.isEmpty()) {
            null
        } else {
            { LinkButton(text = stringResource(R.string.todos_see_all), onClick = onSeeAll) }
        },
        spacing = ListSectionSpacing.Compact
    ) {
        open.take(TodoListing.UP_NEXT).forEach { todo ->
            key(todo.id) { TodoRow(todo, state, now, rowActions) }
        }
        ButtonRow(
            text = stringResource(R.string.todos_new),
            onClick = {
                viewModel.open()
                adding = true
            },
            icon = painterResource(DesignR.drawable.ic_add)
        )
    }
    if (adding) {
        TodoNewSheet(
            state = state,
            project = project,
            today = localDay(now),
            onSave = viewModel::add,
            onDismiss = { adding = false }
        )
    }
    val openTodo = opened?.let { id -> (open + state.done).firstOrNull { it.id == id } }
    if (openTodo != null) {
        TodoSheet(
            todo = openTodo,
            state = state,
            today = localDay(now),
            actions = TodoSheetActions(
                run = { agent, place -> viewModel.run(openTodo, agent, place) },
                runInOpenTab = { tab, send -> viewModel.runInOpenTab(openTodo, tab, send) },
                loadTabs = viewModel::loadTabs,
                setDone = { viewModel.setDone(openTodo, it) },
                setNextOn = { viewModel.setNextOn(openTodo, it) },
                openTab = { tabProject, tab ->
                    opened = null
                    onOpenTab(tabProject, tab)
                },
                media = media.closing { opened = null }
            ),
            onDismiss = { opened = null }
        )
    }
    state.error?.let { error ->
        LpmAlert(
            title = stringResource(R.string.todos_error_title),
            message = error,
            buttons = listOf(
                AlertButton(stringResource(R.string.todos_ok), onClick = viewModel::clearError)
            ),
            onDismissRequest = viewModel::clearError
        )
    }
}

/** One for the project's screen, the section's and its Undo's. */
@Composable
internal fun projectTodosViewModel(session: SessionKey, project: String): TodosViewModel =
    hiltViewModel<TodosViewModel, TodosViewModel.Factory>(
        key = "project-todos:$session:$project",
        creationCallback = { it.create(TodosKey(session, project)) }
    )

private const val MINUTE_MS = 60_000L
