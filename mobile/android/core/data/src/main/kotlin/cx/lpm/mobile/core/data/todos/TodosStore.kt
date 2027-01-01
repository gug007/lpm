package cx.lpm.mobile.core.data.todos

import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestTodos
import cx.lpm.mobile.core.data.client.todoAdd
import cx.lpm.mobile.core.data.client.todoMove
import cx.lpm.mobile.core.data.client.todoRemove
import cx.lpm.mobile.core.data.client.todoResult
import cx.lpm.mobile.core.data.client.todoRun
import cx.lpm.mobile.core.data.client.todoRunInTab
import cx.lpm.mobile.core.data.client.todoRunOpenTab
import cx.lpm.mobile.core.data.client.todoUpdate
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.session.UndoWindow
import cx.lpm.mobile.core.data.terminals.TerminalsStore
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.NoteAttachment
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.core.model.TodoResult
import cx.lpm.mobile.core.model.TodoScope
import cx.lpm.mobile.core.model.next
import cx.lpm.mobile.core.protocol.TodoList
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class TodosState(
    /** The Mac keeps to-dos. */
    val available: Boolean = false,
    /**
     * The Mac answered without to-dos. Until one answers nothing says so, so the To-dos
     * tab doesn't come and go with the link.
     */
    val unsupported: Boolean = false,
    /** A to-do can wait for a day: an older Mac would drop the one picked without a word. */
    val takesDay: Boolean = false,
    /** A to-do sent to a tab's agent from the phone can show Running on that tab. */
    val runsInTabs: Boolean = false,
    /**
     * The Mac can put a to-do in a tab that's open; an older one would take the tab
     * for one the phone had already sent it to.
     */
    val sendsToOpenTabs: Boolean = false,
    /** The Mac tells what a run left. */
    val tellsResults: Boolean = false,
    /** What the runs of the ones to review left, by to-do, each read as it's opened. */
    val results: Map<String, TodoResult> = emptyMap(),
    /** The Mac's list as it last said it. */
    val listed: List<Todo> = emptyList(),
    /** Deleted here and waiting on Undo: the Mac hasn't heard yet. */
    val removing: List<Todo> = emptyList(),
    val loaded: Boolean = false,
    /** Why the last change didn't go through, for an alert. */
    val error: String? = null,
    val feedback: HapticCue? = null,
    /** The list's rev: only a newer one is taken, since a change's reply and its push carry the same one. */
    val rev: Int = -1
) {
    /** The list as it shows, without the ones a delete waiting on its undo hides. */
    val items: List<Todo> = if (removing.isEmpty()) {
        listed
    } else {
        val gone = removing.mapTo(mutableSetOf()) { it.id }
        listed.filter { it.id !in gone }
    }

    val openCount: Int get() = TodoListing.openCount(items)
}

/**
 * The Mac's to-dos (iOS `TodosStore`): one list for all its projects, kept in step
 * as the desktop or any phone changes it. Every change is answered with the whole
 * list.
 */
class TodosStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow(TodosState())
    val state: StateFlow<TodosState> = mutable.asStateFlow()

    private val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        client.onTodos = { if (client === session.client) apply(it) }
        client.onTodoResult = { result ->
            if (client === session.client) {
                mutable.update { it.copy(results = it.results + (result.id to result)) }
            }
        }
    }

    private val removal = UndoWindow(session.scope)

    override fun reset() {
        removal.cancel()
        mutable.value = TodosState()
    }

    override fun onReady(client: LpmClient) {
        val available = client.hostFeatures.contains(LpmClient.TODOS_FEATURE)
        val takesDay = client.hostFeatures.contains(LpmClient.TODOS_NEXT_ON_FEATURE)
        val runsInTabs = client.hostFeatures.contains(LpmClient.TODO_RUN_IN_TAB_FEATURE)
        val sendsToOpenTabs = client.hostFeatures.contains(LpmClient.TODO_RUN_OPEN_TAB_FEATURE)
        val tellsResults = client.hostFeatures.contains(LpmClient.TODO_RESULT_FEATURE)
        mutable.update {
            if (available) {
                it.copy(
                    available = true,
                    unsupported = false,
                    takesDay = takesDay,
                    runsInTabs = runsInTabs,
                    sendsToOpenTabs = sendsToOpenTabs,
                    tellsResults = tellsResults
                )
            } else {
                TodosState(unsupported = true)
            }
        }
        if (available) client.requestTodos()
    }

    override fun onConnectionReset() {
        mutable.update { it.copy(rev = -1) }
    }

    fun load() {
        if (state.value.available) client?.requestTodos()
    }

    /** Asks what the run of [todo], one to review, left. */
    fun loadResult(todo: Todo) {
        if (!state.value.tellsResults || todo.status != Todo.Status.Review) return
        client?.todoResult(todo.id)
    }

    /** [nextOn] is the day it waits for, "YYYY-MM-DD", or "" for any day. */
    fun add(
        project: String,
        text: String,
        nextOn: String = "",
        pictures: List<NoteAttachment> = emptyList()
    ) {
        clearError()
        val day = nextOn.takeIf { it.isNotEmpty() && state.value.takesDay }
        client?.todoAdd(project, text, day, pictures)
    }

    fun setDone(todo: Todo, done: Boolean) {
        clearError()
        client?.todoUpdate(todo.id, status = if (done) "done" else "todo")
    }

    /** Files it under [project], or in the Inbox with "". */
    fun setProject(todo: Todo, project: String) {
        clearError()
        client?.todoUpdate(todo.id, project = project)
    }

    /** Has it wait for [day], "YYYY-MM-DD", or for none with "". */
    fun setNextOn(todo: Todo, day: String) {
        if (!state.value.takesDay) return
        clearError()
        client?.todoUpdate(todo.id, nextOn = day)
    }

    /**
     * Deletes it: it leaves the list at once but reaches the Mac only once the undo window
     * passes, which another delete restarts, so Undo has nothing to put back.
     */
    fun remove(todo: Todo) {
        mutable.update { it.copy(error = null, removing = it.removing + todo) }
        removal.restart(::flushPending)
    }

    fun undoRemove() {
        removal.cancel()
        mutable.update { it.copy(removing = emptyList()) }
    }

    /** Sends the deletes still waiting on their undo now. */
    override fun flushPending() {
        val gone = state.value.removing.map { it.id }
        if (gone.isEmpty()) return
        undoRemove()
        mutable.update { s -> s.copy(listed = s.listed.filter { it.id !in gone }) }
        gone.forEach { client?.todoRemove(it) }
    }

    /** Puts a waiting one first among the ones [scope] lists. */
    fun moveToTop(todo: Todo, scope: TodoScope) {
        val first = TodoListing.waiting(state.value.items, scope).firstOrNull() ?: return
        if (first.id == todo.id) return
        clearError()
        client?.todoMove(todo.id, before = first.id, after = null)
    }

    /** [place] is "here", "copy" or "worktree". */
    fun run(todo: Todo, agent: String, place: String) {
        mutable.update { it.copy(error = null, feedback = it.feedback.next(Haptic.Success)) }
        client?.todoRun(todo.id, agent, place)
    }

    /** A to-do already sent to the agent of tab [tab]: it shows Running there. */
    fun runInTab(todo: Todo, agent: String, tab: String) {
        mutable.update { it.copy(error = null, feedback = it.feedback.next(Haptic.Success)) }
        client?.todoRunInTab(todo.id, agent, tab)
    }

    /**
     * To the open tab [tab]: it waits in that tab's prompt box on the Mac, or with
     * [send] goes to the tab's agent at once.
     */
    fun runInOpenTab(todo: Todo, tab: String, send: Boolean) {
        mutable.update { it.copy(error = null, feedback = it.feedback.next(Haptic.Success)) }
        client?.todoRunOpenTab(todo.id, tab, send)
    }

    /**
     * The prompt that is to-do [id] went out of tab [tab]: it shows Running there, unless
     * it has been run or ticked off since.
     */
    fun noteSent(id: String, tab: String) {
        if (!state.value.runsInTabs) return
        val todo = state.value.items.firstOrNull { it.id == id } ?: return
        if (todo.status != Todo.Status.Todo) return
        val cli = session.store<TerminalsStore>().state.value.tab(tab)?.cli
        runInTab(todo, cli.orEmpty().ifEmpty { todo.agent }, tab)
    }

    fun clearError() {
        mutable.update { it.copy(error = null) }
    }

    /** Another run of a to-do leaves its own result, so the last one's goes. */
    private fun TodosState.resultsFor(items: List<Todo>): Map<String, TodoResult> {
        if (results.isEmpty()) return results
        val ended = listed.associate { it.id to it.endedAt }
        val same = items
            .filter { it.status == Todo.Status.Review && it.endedAt == ended[it.id] }
            .mapTo(mutableSetOf()) { it.id }
        return results.filterKeys { it in same }
    }

    private fun apply(list: TodoList) {
        mutable.update { s ->
            val fresh = list.rev > s.rev
            s.copy(
                rev = if (fresh) list.rev else s.rev,
                results = if (fresh) s.resultsFor(list.items) else s.results,
                listed = if (fresh) list.items else s.listed,
                loaded = s.loaded || fresh,
                error = list.error ?: s.error,
                feedback = if (list.error != null) s.feedback.next(Haptic.Error) else s.feedback
            )
        }
    }
}
