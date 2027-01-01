package cx.lpm.mobile.feature.todos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.TodoRunChoice
import cx.lpm.mobile.core.data.prefs.saveTodoRunChoice
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacFileBytes
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.data.todos.TodosStore
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.core.model.TodoResult
import cx.lpm.mobile.core.model.TodoScope
import cx.lpm.mobile.core.model.TodoSection
import cx.lpm.mobile.core.model.agentTabs
import cx.lpm.mobile.core.model.tabsNeedingYou
import cx.lpm.mobile.core.navigation.TodosKey
import cx.lpm.mobile.core.ui.media.ConversationMediaPictures
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/** A chip over the list: every project's, the Inbox's, or one project's to-dos; All's label is the screen's. */
data class TodoChip(val label: String, val count: Int, val scope: TodoScope)

data class TodosUiState(
    /** The Mac keeps to-dos. */
    val available: Boolean = false,
    /** A to-do can wait for a day on this Mac. */
    val takesDay: Boolean = false,
    /** This Mac can put a to-do in a tab that's open. */
    val sendsToOpenTabs: Boolean = false,
    /** This Mac tells what a run left. */
    val tellsResults: Boolean = false,
    /** What the runs of the ones to review left, by to-do. */
    val results: Map<String, TodoResult> = emptyMap(),
    /** Project name to its open tabs, once the Mac has listed them. */
    val tabs: Map<String, List<TerminalInfo>> = emptyMap(),
    val loaded: Boolean = false,
    val scope: TodoScope = TodoScope.All,
    val chips: List<TodoChip> = emptyList(),
    val sections: List<TodoSection> = emptyList(),
    /** Done in the last week. */
    val done: List<Todo> = emptyList(),
    /** Done before it, for as long as the Mac keeps them. */
    val doneEarlier: List<Todo> = emptyList(),
    /** Every one, so an opened to-do stays open as it moves to another project. */
    val items: List<Todo> = sections.flatMap { it.items } + done + doneEarlier,
    /** Just deleted, and still there for Undo. */
    val removing: List<Todo> = emptyList(),
    /** The tabs whose agent waits for an answer, as (project, terminal). */
    val asking: Set<Pair<String, String>> = emptySet(),
    /** Project name to the name the list shows it by. */
    val projectTitles: Map<String, String> = emptyMap(),
    /** What the Mac can start, in its order; null until it answers. */
    val agents: List<AgentOption>? = null,
    /** What a to-do ran with last on this phone, for the next one to begin from. */
    val lastRun: TodoRunChoice = TodoRunChoice(),
    /** The Mac, as the app names it ("Demo Mac", "your Mac"). */
    val macLabel: String = "",
    val ready: Boolean = false,
    val error: String? = null,
    val feedback: HapticCue? = null
) {
    /** A to-do's project as the list names it: the Inbox, or the project's label. */
    fun projectTitle(name: String): String =
        if (name.isEmpty()) TodoListing.INBOX else projectTitles[name] ?: name

    /**
     * The open tabs of [project] that run an agent, where a to-do can be sent; null
     * until the Mac has listed them.
     */
    fun agentTabs(project: String): List<TerminalInfo>? = tabs[project]?.agentTabs()

    /** The name of the tab a to-do waits in, when the Mac has listed it. */
    fun tabName(ref: Pair<String, String>): String? =
        tabs[ref.first]?.firstOrNull { it.id == ref.second }?.label
}

/**
 * The To-dos screen (iOS `TodosScreen`): the Mac's to-dos by section, a chip per
 * project with open ones, and ticking, deleting, moving and running them.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = TodosViewModel.Factory::class)
class TodosViewModel @AssistedInject constructor(
    @Assisted val key: TodosKey,
    private val sessions: MacSessions,
    private val clock: Clock,
    private val prefs: AppPreferences
) : ViewModel() {
    private val scope =
        MutableStateFlow(
            when (val project = key.project) {
                null -> TodoScope.All
                "" -> TodoScope.Inbox
                else -> TodoScope.Project(project)
            }
        )

    private val todos: TodosStore? get() = sessions[key.session]?.store()

    /**
     * The to-dos' images, fetched as they show. They sit on the Mac that keeps the
     * list, whichever project a to-do is for, so they're read outside any project.
     */
    val pictures = ConversationMediaPictures(
        sessions[key.session]?.stores?.filterIsInstance<MacFileBytes>()?.firstOrNull(),
        viewModelScope,
        ""
    )

    val uiState: StateFlow<TodosUiState> = sessions.session(key.session)
        .flatMapLatest { s -> s?.let(::screenState) ?: flowOf(TodosUiState()) }
        .combine(prefs.data.map(TodoRunChoice::of).distinctUntilChanged()) { state, last ->
            state.copy(lastRun = last)
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), TodosUiState())

    /** What the list reads of the Mac besides its to-dos, kept from redrawing it on each status change. */
    private data class MacFacts(
        val ready: Boolean,
        val macLabel: String,
        val order: List<String>,
        val titles: Map<String, String>,
        val asking: Set<Pair<String, String>>
    )

    private fun macFacts(s: MacSession): Flow<MacFacts> = combine(
        s.state,
        s.link.views,
        s.store<ProjectsStore>().state
    ) { session, view, projects ->
        MacFacts(
            ready = session.isReady || session.demoMode,
            macLabel = view.macLabel,
            order = projects.projects.map { it.name },
            titles = projects.projects.associate { it.name to it.label.ifEmpty { it.name } },
            asking = projects.projects.tabsNeedingYou()
        )
    }.distinctUntilChanged()

    private fun screenState(s: MacSession): Flow<TodosUiState> = combine(
        macFacts(s),
        s.store<TodosStore>().state,
        s.store<AgentLaunchStore>().state.map { it.options }.distinctUntilChanged(),
        s.store<TerminalsStore>().state.map { it.terminals }.distinctUntilChanged(),
        scope
    ) { mac, todo, agents, tabs, shown ->
        val (done, earlier) = TodoListing.done(todo.items, shown, clock.millis())
        TodosUiState(
            available = todo.available,
            takesDay = todo.takesDay,
            sendsToOpenTabs = todo.sendsToOpenTabs,
            tellsResults = todo.tellsResults,
            results = todo.results,
            tabs = tabs,
            loaded = todo.loaded,
            scope = shown,
            chips = chips(todo.items, mac.order, mac.titles),
            sections = TodoListing.sections(todo.items, shown, mac.asking),
            done = done,
            doneEarlier = earlier,
            items = todo.items,
            removing = todo.removing,
            asking = mac.asking,
            projectTitles = mac.titles,
            agents = agents,
            macLabel = mac.macLabel,
            ready = mac.ready,
            error = todo.error,
            feedback = todo.feedback
        )
    }

    private fun chips(
        items: List<Todo>,
        order: List<String>,
        titles: Map<String, String>
    ): List<TodoChip> {
        val inbox = TodoListing.openCount(items, TodoScope.Inbox)
        return buildList {
            add(TodoChip("", TodoListing.openCount(items), TodoScope.All))
            if (inbox > 0) add(TodoChip(TodoListing.INBOX, inbox, TodoScope.Inbox))
            TodoListing.projects(items, order).forEach { name ->
                val chip = TodoScope.Project(name)
                add(TodoChip(titles[name] ?: name, TodoListing.openCount(items, chip), chip))
            }
        }
    }

    fun open() {
        todos?.load()
        val agents = sessions[key.session]?.store<AgentLaunchStore>()
        if (agents?.state?.value?.options == null) agents?.loadOptions()
    }

    fun refresh() {
        todos?.load()
    }

    fun setScope(next: TodoScope) {
        scope.value = next
    }

    fun add(project: String, text: String, nextOn: String) {
        todos?.add(project, text, nextOn)
    }

    fun setDone(todo: Todo, done: Boolean) {
        todos?.setDone(todo, done)
    }

    fun setNextOn(todo: Todo, day: String) {
        todos?.setNextOn(todo, day)
    }

    fun setProject(todo: Todo, project: String) {
        todos?.setProject(todo, project)
    }

    fun remove(todo: Todo) {
        todos?.remove(todo)
    }

    fun undoRemove() {
        todos?.undoRemove()
    }

    fun moveToTop(todo: Todo) {
        todos?.moveToTop(todo, scope.value)
    }

    fun run(todo: Todo, agent: String, place: String) {
        prefs.saveTodoRunChoice(agent, place)
        todos?.run(todo, agent, place)
    }

    fun runInOpenTab(todo: Todo, tab: String, send: Boolean) {
        todos?.runInOpenTab(todo, tab, send)
    }

    fun loadResult(todo: Todo) {
        todos?.loadResult(todo)
    }

    /** Asks the Mac for [project]'s open tabs, for a to-do that can go to one. */
    fun loadTabs(project: String) {
        sessions[key.session]?.store<TerminalsStore>()?.loadTerminals(project)
    }

    fun clearError() {
        todos?.clearError()
    }

    @AssistedFactory
    interface Factory {
        fun create(key: TodosKey): TodosViewModel
    }
}
