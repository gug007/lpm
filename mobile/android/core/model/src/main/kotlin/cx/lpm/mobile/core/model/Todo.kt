package cx.lpm.mobile.core.model

import java.time.LocalDate
import kotlinx.serialization.json.JsonObject

/**
 * A to-do on the Mac's list (iOS `TodoItem`, `Todo` in PROTOCOL.md): work written
 * down to hand an agent later. Its text is the whole prompt and its first line the
 * title; `project` is "" while it waits in the Inbox.
 */
data class Todo(
    val id: String,
    val project: String,
    val text: String,
    val status: Status,
    val agent: String,
    val tab: String,
    val createdAt: Long,
    val updatedAt: Long,
    val runAt: Long,
    val doneAt: Long,
    val rank: Int,
    /** The day it waits for, "YYYY-MM-DD"; "" for any day. The Mac's clock says when it has come. */
    val nextOn: String = "",
    /** The day the Mac moved it to the top, its own having come; "" when it never waited. */
    val cameUp: String = "",
    /** A Mac on an older lpm doesn't say, so it reads as finished. */
    val ended: End = End.Finished,
    val endedAt: Long = 0,
    /** How long its agent was at it, in milliseconds. */
    val workedMs: Long = 0
) {
    enum class Status(val wire: String) {
        Todo("todo"),
        Running("running"),
        Review("review"),
        Done("done")
    }

    /** How a run ended: stopped before its agent was done, or on a problem it hit. */
    enum class End(val wire: String) {
        Finished("finished"),
        Stopped("stopped"),
        Error("error")
    }

    private val lines: List<String> get() = text.split("\n", limit = 2)

    /** The first line, each image in it named "Image N". */
    val title: String
        get() = TodoText.labeled(lines.first()).split(Regex("\\s+")).filter { it.isNotEmpty() }
            .joinToString(" ")

    /** The prompt under the title, its images named on from the title's. */
    val detail: String
        get() {
            val rest = lines.getOrNull(1) ?: return ""
            val before = TodoText.images(lines.first()).size
            return TodoText.labeled(rest, before + 1).trim()
        }

    /** Every image the to-do hands its agent: paths on the Mac, in order. */
    val images: List<String> get() = TodoText.images(text)

    /** Whether it still waits for its day, and so is never up next. */
    val held: Boolean get() = status == Status.Todo && nextOn.isNotEmpty()

    /** Whether its day was [today], so the Mac has already moved it to the top. */
    fun cameUpOn(today: LocalDate): Boolean =
        status == Status.Todo && nextOn.isEmpty() && cameUp == today.toString()

    /**
     * The tab its agent runs in: the project it opened in (a copy's, for a run in
     * a duplicate) and the tab's id.
     */
    val tabRef: Pair<String, String>? get() {
        val at = tab.lastIndexOf('|')
        if (at <= 0 || at == tab.length - 1) return null
        return tab.substring(0, at) to tab.substring(at + 1)
    }

    companion object {
        fun parse(o: JsonObject): Todo? {
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            val status = o.string("status")
            return Todo(
                id = id,
                project = o.string("project").orEmpty(),
                text = o.string("text").orEmpty(),
                status = Status.entries.firstOrNull { it.wire == status } ?: Status.Todo,
                agent = o.string("agent").orEmpty(),
                tab = o.string("tab").orEmpty(),
                createdAt = o.numberLong("createdAt") ?: 0,
                updatedAt = o.numberLong("updatedAt") ?: 0,
                runAt = o.numberLong("runAt") ?: 0,
                doneAt = o.numberLong("doneAt") ?: 0,
                rank = o.int("rank") ?: 0,
                nextOn = o.string("nextOn").orEmpty(),
                cameUp = o.string("cameUp").orEmpty(),
                ended = o.string("ended").let { said ->
                    End.entries.firstOrNull { it.wire == said } ?: End.Finished
                },
                endedAt = o.numberLong("endedAt") ?: 0,
                workedMs = o.numberLong("workedMs") ?: 0
            )
        }
    }
}

/** Which to-dos a list shows: every project's, the Inbox's, or one project's. */
sealed interface TodoScope {
    data object All : TodoScope

    data object Inbox : TodoScope

    data class Project(val name: String) : TodoScope

    fun holds(todo: Todo): Boolean = when (this) {
        All -> true
        Inbox -> todo.project.isEmpty()
        is Project -> todo.project == name
    }
}

data class TodoSection(val id: String, val label: String, val items: List<Todo>)

/**
 * The desktop's rules for listing them (todos.ts, iOS `TodoListing`): what waits for
 * your answer, what needs review, what's running, then the waiting ones by place, the
 * first few that wait for no day as Up next.
 */
object TodoListing {
    const val UP_NEXT = 3
    const val INBOX = "Inbox"
    private const val DAY_MS = 24L * 60 * 60 * 1000
    private const val WEEK_MS = 7 * DAY_MS

    private val byPlace = compareBy<Todo> { it.rank }.thenByDescending { it.createdAt }

    fun waiting(todos: List<Todo>, scope: TodoScope): List<Todo> =
        todos.filter { it.status == Todo.Status.Todo && scope.holds(it) }.sortedWith(byPlace)

    /** [asking] are the tabs whose agent stopped to ask something, as (project, terminal). */
    fun sections(
        todos: List<Todo>,
        scope: TodoScope,
        asking: Set<Pair<String, String>> = emptySet()
    ): List<TodoSection> {
        val shown = todos.filter(scope::holds)
        fun of(status: Todo.Status) =
            shown.filter { it.status == status }.sortedByDescending { it.updatedAt }
        val (answer, running) = of(Todo.Status.Running).partition { it.needsYou(asking) }
        val waiting = waiting(todos, scope)
        val next = waiting.filterNot { it.held }.take(UP_NEXT)
        return listOf(
            TodoSection("answer", "Needs your answer", answer),
            TodoSection("review", "Needs your review", of(Todo.Status.Review)),
            TodoSection("running", "Running", running),
            TodoSection("next", "Up next", next),
            TodoSection("later", "Later", waiting - next.toSet())
        ).filter { it.items.isNotEmpty() }
    }

    /**
     * Every done one the Mac still has (it keeps them 30 days), most recent first: the
     * last week's, and those from before it.
     */
    fun done(todos: List<Todo>, scope: TodoScope, nowMs: Long): Pair<List<Todo>, List<Todo>> = todos
        .filter { it.status == Todo.Status.Done && scope.holds(it) }
        .sortedByDescending { it.doneAt }
        .partition { nowMs - it.doneAt < WEEK_MS }

    fun openCount(todos: List<Todo>, scope: TodoScope = TodoScope.All): Int =
        todos.count { it.status != Todo.Status.Done && scope.holds(it) }

    /** The projects with open to-dos, in `order`, then any it doesn't list. */
    fun projects(todos: List<Todo>, order: List<String>): List<String> {
        val named = todos.filter { it.status != Todo.Status.Done && it.project.isNotEmpty() }
            .map { it.project }.toSet()
        val known = order.filter(named::contains)
        return known + (named - known.toSet()).sorted()
    }

    fun age(millis: Long, nowMs: Long): String = todoAge(millis, nowMs)

    /**
     * How long ago one was done. Past a week the days themselves, as "1w" hides which
     * of two weeks it was.
     */
    fun doneAge(millis: Long, nowMs: Long): String =
        if (nowMs - millis < WEEK_MS) age(millis, nowMs) else "${(nowMs - millis) / DAY_MS}d"
}

/** "now", "5m", "3h", "2d", "1w", as the desktop's to-do list says it (iOS `todoAge`). */
fun todoAge(millis: Long, nowMs: Long): String {
    val secs = maxOf(0L, (nowMs - millis) / 1000)
    return when {
        secs < 60 -> "now"
        secs < 3_600 -> "${secs / 60}m"
        secs < 86_400 -> "${secs / 3_600}h"
        secs < 7 * 86_400 -> "${secs / 86_400}d"
        else -> "${secs / (7 * 86_400)}w"
    }
}

/** "6 min", "1h 5m": how long an agent was at a to-do. Empty when nobody knows (iOS `todoRanFor`). */
fun todoRanFor(millis: Long): String {
    if (millis <= 0) return ""
    val mins = maxOf(1L, Math.round(millis / 60_000.0))
    if (mins < 60) return "$mins min"
    return if (mins % 60 == 0L) "${mins / 60}h" else "${mins / 60}h ${mins % 60}m"
}
