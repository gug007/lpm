package cx.lpm.mobile.feature.todos

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.core.navigation.TodosKey
import cx.lpm.mobile.core.navigation.isTabRoot

/** The To-dos screen. */
fun EntryProviderScope<NavKey>.todosEntries(navigator: Navigator) {
    entry<TodosKey> { key ->
        TodosRoute(
            key = key,
            onBack = if (key.isTabRoot) null else navigator::back,
            onOpenTab = { project, terminalId ->
                navigator.navigate(TerminalKey(project, terminalId, key.session))
            },
            onOpenFile = { path ->
                navigator.navigate(FilePreviewKey("", listOf(path), session = key.session))
            },
            onOpenChanges = { project ->
                navigator.navigate(GitReviewKey(project, key.session))
            }
        )
    }
}
