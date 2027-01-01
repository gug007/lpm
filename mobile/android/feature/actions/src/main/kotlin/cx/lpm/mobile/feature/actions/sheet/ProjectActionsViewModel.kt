package cx.lpm.mobile.feature.actions.sheet

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.actions.ActionMemory
import cx.lpm.mobile.core.data.actions.ActionMemoryState
import cx.lpm.mobile.core.data.actions.ActionPopupStore
import cx.lpm.mobile.core.data.config.ProjectConfigStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.runafter.RunAfterState
import cx.lpm.mobile.core.data.runafter.RunAfterStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.Action
import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.model.Zone
import cx.lpm.mobile.core.navigation.ProjectActionsKey
import cx.lpm.mobile.feature.actions.layout.ActionRows
import cx.lpm.mobile.feature.actions.layout.ZoneList
import cx.lpm.mobile.feature.actions.run.ActionPicks
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn

data class ProjectActionsUiState(
    val project: String = "",
    val zones: List<Zone> = emptyList(),
    val rows: ActionRows = ActionRows(),
    /** Actions the Mac left out for a config problem, each naming its problem. */
    val actionErrors: List<String> = emptyList(),
    val memory: ActionMemoryState = ActionMemoryState(),
    /** The name of what was just deleted, while Undo is offered. */
    val deleted: String? = null,
    /** The Mac makes action popups: a long press offers "Show Popup". */
    val popups: Boolean = false,
    /** Actions waiting to run after something else, and whether the Mac holds them. */
    val runAfter: RunAfterState = RunAfterState()
) {
    fun wait(action: Action): RunAfterWait? =
        if (runAfter.canWait(action)) runAfter.wait(project, action.name) else null

    /** Why the Mac didn't set one of this project's actions to wait, and which. */
    val runAfterError: Pair<String, String>?
        get() {
            val prefix = RunAfterWait.key(project, "")
            return runAfter.errors.entries.firstNotNullOfOrNull { (key, error) ->
                if (key.startsWith(prefix)) key.removePrefix(prefix) to error else null
            }
        }

    /** The open list among a zone's [lists]: the remembered layer, else the first. */
    fun openIndex(zone: String, lists: List<ZoneList>): Int {
        val stored = memory.openLayer(project, zone)
        return lists.indexOfFirst { it.layer?.name == stored }.coerceAtLeast(0)
    }
}

/** The ⚡ sheet (iOS `ProjectActionsSheet`): the project's actions, laid out as on the Mac. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = ProjectActionsViewModel.Factory::class)
class ProjectActionsViewModel @AssistedInject constructor(
    @Assisted val key: ProjectActionsKey,
    private val sessions: MacSessions,
    private val memory: ActionMemory,
    private val picks: ActionPicks
) : ViewModel() {
    private val runAfter: RunAfterStore? get() = sessions[key.session]?.store()

    val uiState: StateFlow<ProjectActionsUiState> = sessions.session(
        key.session
    ).flatMapLatest { session ->
        combine(
            session?.store<ProjectsStore>()?.state ?: flowOf(null),
            memory.state,
            session?.store<RunAfterStore>()?.state ?: flowOf(RunAfterState())
        ) { projects, remembered, waits ->
            val project = projects?.project(key.project)
            ProjectActionsUiState(
                project = key.project,
                zones = project?.zones.orEmpty(),
                rows = ActionRows.of(project?.actions.orEmpty(), project?.zones.orEmpty()),
                actionErrors = project?.actionErrors.orEmpty(),
                memory = remembered,
                deleted = projects?.heldDelete?.label,
                popups = session?.store<ActionPopupStore>()?.available == true,
                runAfter = waits
            )
        }
    }.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        ProjectActionsUiState(project = key.project)
    )

    /** Hand the picked action to the screen under the sheet, which runs it. */
    fun pick(action: Action, values: Map<String, String>? = null) =
        picks.pick(key.session, key.project, action, values)

    fun undoDelete() {
        sessions[key.session]?.store<ProjectConfigStore>()?.undoDelete()
    }

    /** Don't Run, and Run Now before it runs the action: the wait ends without running anything. */
    fun endWait(action: Action) {
        runAfter?.cancel(key.project, action.name)
    }

    fun clearRunAfterError(action: String) {
        runAfter?.clearError(key.project, action)
    }

    fun showLayer(zone: String, layer: String) = memory.showLayer(key.project, zone, layer)

    fun rememberChild(group: String, child: String) =
        memory.rememberChild(key.project, group, child)

    @AssistedFactory
    interface Factory {
        fun create(key: ProjectActionsKey): ProjectActionsViewModel
    }
}
