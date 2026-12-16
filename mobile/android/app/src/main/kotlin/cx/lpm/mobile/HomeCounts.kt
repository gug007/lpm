package cx.lpm.mobile

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.automations.AutomationsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.navigation.HomeTab
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged

/** What each tab counts, and which tabs there are (iOS `AppModel.homeTabs`, `homeCount`). */
@Immutable
internal data class HomeCounts(
    private val automations: Int = 0,
    private val todos: Int = 0,
    private val todosUnsupported: Boolean = false
) {
    /** A Mac that has answered without to-dos gets no tab for them. */
    val tabs: List<HomeTab>
        get() = HomeTab.entries.filter { it != HomeTab.Todos || !todosUnsupported }

    fun of(tab: HomeTab): Int = when (tab) {
        HomeTab.Projects -> 0
        HomeTab.Automations -> automations
        HomeTab.Todos -> todos
    }
}

@Composable
internal fun rememberHomeCounts(session: MacSession): HomeCounts {
    val counts by remember(session) {
        combine(
            session.store<AutomationsStore>().state,
            session.store<TodosStore>().state
        ) { jobs, todos ->
            HomeCounts(jobs.unread, todos.openCount, todos.unsupported)
        }.distinctUntilChanged()
    }.collectAsStateWithLifecycle(HomeCounts())
    return counts
}
