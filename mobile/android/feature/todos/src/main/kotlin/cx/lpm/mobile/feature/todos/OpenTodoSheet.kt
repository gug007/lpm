package cx.lpm.mobile.feature.todos

import androidx.compose.runtime.Composable

/** The sheet over the list for the to-do with [id], while the Mac still has it. */
@Composable
internal fun OpenTodoSheet(
    id: String?,
    state: TodosUiState,
    now: Long,
    actions: TodosActions,
    onClose: () -> Unit
) {
    val todo = state.items.firstOrNull { it.id == id } ?: return
    TodoSheet(
        todo = todo,
        state = state,
        now = now,
        actions = TodoSheetActions(
            run = { agent, place -> actions.run(todo, agent, place) },
            runInOpenTab = { tab, send -> actions.runInOpenTab(todo, tab, send) },
            loadTabs = actions.loadTabs,
            setDone = { actions.setDone(todo, it) },
            setNextOn = { actions.setNextOn(todo, it) },
            setProject = { actions.setProject(todo, it) },
            openTab = { project, tab ->
                onClose()
                actions.openTab(project, tab)
            },
            loadResult = { actions.loadResult(todo) },
            openChanges = { project ->
                onClose()
                actions.openChanges(project)
            },
            media = actions.media.closing(onClose)
        ),
        onDismiss = onClose
    )
}
