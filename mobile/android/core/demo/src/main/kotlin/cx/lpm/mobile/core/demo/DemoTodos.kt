package cx.lpm.mobile.core.demo

import java.time.Clock
import java.time.LocalDate

/*
 * Demo To-dos (iOS `DemoTodos`): the demo Mac keeps its list for the visit with
 * todos_model.rs's rules, and answers every change with all of it.
 */

/** A to-do on the demo Mac's list, with todos_model.rs's fields. */
internal data class DemoTodo(
    val id: String,
    var project: String,
    var text: String,
    var status: String = "todo",
    var agent: String = "",
    var tab: String = "",
    val createdAt: Long,
    var updatedAt: Long,
    var runAt: Long = 0,
    var doneAt: Long = 0,
    var rank: Int = 0,
    var nextOn: String = "",
    var cameUp: String = "",
    var ended: String = "finished",
    var endedAt: Long = 0,
    var workedMs: Long = 0
) {
    val held: Boolean get() = status == "todo" && nextOn.isNotEmpty()

    val wire: Dict
        get() = mapOf(
            "id" to id,
            "project" to project,
            "text" to text,
            "status" to status,
            "agent" to agent,
            "tab" to tab,
            "createdAt" to createdAt,
            "updatedAt" to updatedAt,
            "runAt" to runAt,
            "doneAt" to doneAt,
            "rank" to rank,
            "nextOn" to nextOn,
            "cameUp" to cameUp,
            "ended" to ended,
            "endedAt" to endedAt,
            "workedMs" to workedMs
        )

    companion object {
        fun seed(clock: Clock): MutableList<DemoTodo> {
            val now = clock.millis()
            val minute = 60_000L
            val hour = 60 * minute
            val day = 24 * hour
            fun todo(id: String, project: String, text: String, ago: Long, rank: Int) = DemoTodo(
                id = id,
                project = project,
                text = text,
                createdAt = now - ago,
                updatedAt =
                    now - ago,
                rank = rank
            )
            val review = todo(
                "todo-1",
                "storefront",
                "Add CSV export to orders\nAn Export button on Orders: one row per line item, respecting the date filter.",
                ago = 2 * day,
                rank = 0
            ).apply {
                status = "review"
                agent = "codex"
                runAt = now - 2 * hour
                updatedAt = now - hour
                endedAt = now - hour
                workedMs = 14 * minute
            }
            val done = todo(
                "todo-7",
                "blog",
                "Add a dark-mode screenshot to Getting started",
                ago =
                    6 * day,
                rank = 0
            )
                .apply {
                    status = "done"
                    agent = "claude"
                    doneAt = now - day
                    endedAt = now - day
                    workedMs = 6 * minute
                }
            val earlier = todo(
                "todo-9",
                "storefront",
                "Fix the double charge on annual plans",
                ago = 14 * day,
                rank = 0
            ).apply {
                status = "done"
                agent = "claude"
                doneAt = now - 12 * day
                endedAt = now - 12 * day
                workedMs = 21 * minute
            }
            val held = todo(
                "todo-8",
                "blog",
                "Turn off the holiday banner\nRemove it from the header and the footer, then delete the images.",
                ago = 4 * day,
                rank = 5
            ).apply { nextOn = LocalDate.now(clock).plusDays(18).toString() }
            return mutableListOf(
                review,
                todo(
                    "todo-2",
                    "storefront",
                    "Add retries to the Stripe webhook\nCalls fail when the database is busy. Retry 3 times with backoff, and add a test.",
                    ago = 3 * hour,
                    rank = 0
                ),
                todo(
                    "todo-3",
                    "api-gateway",
                    "Rate-limit /login by IP and email\nTen tries per 15 minutes, then answer 429 with Retry-After.",
                    ago = day,
                    rank = 1
                ),
                todo(
                    "todo-4",
                    "",
                    "Try Postgres 18 async I/O on staging\nMeasure query latency before and after.",
                    ago = 2 * hour,
                    rank = 2
                ),
                todo(
                    "todo-5",
                    "storefront",
                    "Move receipt emails to the queue",
                    ago = 5 * day,
                    rank = 3
                ),
                todo(
                    "todo-6",
                    "mobile-app",
                    "Add pull to refresh on the orders list",
                    ago = 3 * day,
                    rank = 4
                ),
                held,
                done,
                earlier
            )
        }
    }
}

private const val UP_NEXT = 3
private const val GONE = "That to-do is gone."

internal fun DemoServer.registerTodoHandlers() {
    register("todos") { pushTodos(null) }
    register("todoAdd") { o ->
        val text = o.string("text").orEmpty().trim()
        if (text.isEmpty()) return@register pushTodos("Write what you want done first.")
        val nextOn = o.string("nextOn").orEmpty().trim()
        if (!isTodoDay(nextOn)) return@register pushTodos(notADay(nextOn))
        val now = nowMillis()
        world.todoSeq += 1
        placeNew(
            DemoTodo(
                id = "todo-new-${world.todoSeq}",
                project = o.string("project").orEmpty().trim(),
                text = text,
                createdAt = now,
                updatedAt = now,
                nextOn = nextOn
            )
        )
        changedTodos()
    }
    register("todoUpdate") { o ->
        val todo =
            world.todos.firstOrNull { it.id == o.string("id") } ?: return@register pushTodos(GONE)
        val now = nowMillis()
        o.string("text")?.let { text ->
            val clean = text.trim()
            if (clean.isEmpty()) return@register pushTodos("Write what you want done first.")
            todo.text = clean
        }
        o.string("project")?.let { todo.project = it.trim() }
        o.string("nextOn")?.trim()?.let { day ->
            if (!isTodoDay(day)) return@register pushTodos(notADay(day))
            todo.nextOn = day
            todo.cameUp = ""
        }
        o.string("status")?.let { status ->
            if (status != "todo" && status != "done") {
                return@register pushTodos("A to-do can only be ticked or put back from the phone.")
            }
            todo.status = status
            todo.doneAt = if (status == "done") now else 0
        }
        todo.updatedAt = now
        changedTodos()
    }
    register("todoMove") { o ->
        val id = o.string("id").orEmpty()
        if (world.todos.none { it.id == id }) return@register pushTodos(GONE)
        val ids = orderedTodoIds().filter { it != id }.toMutableList()
        val before = o.string("before")
        val after = o.string("after")
        val at = when {
            before != null -> ids.indexOf(before).takeIf { it >= 0 }
                ?: return@register pushTodos(GONE)

            after != null -> (
                ids.indexOf(after).takeIf { it >= 0 }
                    ?: return@register pushTodos(GONE)
                ) +
                1

            else -> ids.size
        }
        ids.add(at, id)
        setTodoOrder(ids)
        changedTodos()
    }
    register("todoRemove") { o ->
        val removed = world.todos.removeAll { it.id == o.string("id") }
        if (removed) changedTodos() else pushTodos(GONE)
    }
    register("todoResult") { o -> answerTodoResult(o.string("id").orEmpty()) }
    register("todoRun") { o ->
        val todo =
            world.todos.firstOrNull { it.id == o.string("id") } ?: return@register pushTodos(GONE)
        if (todo.status != "todo") return@register pushTodos("That to-do has already been run.")
        if (todo.project.isEmpty()) {
            return@register pushTodos(
                "Pick a project for this to-do before running it."
            )
        }
        val now = nowMillis()
        val want = o.string("tab").orEmpty()
        if (o.string("where") == "tab") {
            val tab = world.terminals[todo.project]
                ?.firstOrNull { it.id == want && it.cli.isNotEmpty() }
                ?: return@register pushTodos(
                    "No agent tab called \"$want\" is open in ${todo.project}."
                )
            todo.tab = "${todo.project}|${tab.id}"
            if (o.bool("send") != true) {
                todo.updatedAt = now
                mirrorDraft(tab.id, todo.text, "mac", todo.id)
                return@register changedTodos()
            }
            todo.agent = tab.cli
        } else {
            todo.agent = o.string("agent") ?: "claude"
            if (want.isNotEmpty()) todo.tab = "${todo.project}|$want"
        }
        todo.status = "running"
        todo.runAt = now
        todo.endedAt = 0
        todo.workedMs = 0
        todo.updatedAt = now
        todo.nextOn = ""
        changedTodos()
        val id = todo.id
        after(4.0) {
            val running =
                world.todos.firstOrNull { it.id == id && it.status == "running" } ?: return@after
            val ended = nowMillis()
            running.status = "review"
            running.ended = "finished"
            running.endedAt = ended
            running.workedMs = ended - running.runAt
            running.updatedAt = ended
            changedTodos()
        }
    }
}

/** A prompt that was a to-do was cleared unsent, so it waits in no tab. */
internal fun DemoServer.letTodoGo(id: String, tab: String) {
    val todo = world.todos.firstOrNull { it.id == id && it.status == "todo" } ?: return
    if (!todo.tab.endsWith("|$tab")) return
    todo.tab = ""
    todo.updatedAt = nowMillis()
    changedTodos()
}

private fun DemoServer.changedTodos() {
    bringUpDueTodos()
    pushTodos(null)
}

private fun DemoServer.pushTodos(error: String?) {
    if (error == null) world.todoRev += 1
    val frame = mutableMapOf<String, Any?>(
        "t" to "todos",
        "rev" to world.todoRev,
        "items" to world.todos.map { it.wire },
        "ok" to (error == null)
    )
    if (error != null) frame["error"] = error
    pushAfter(0.2, frame)
}

private fun DemoServer.orderedTodoIds(): List<String> = world.todos.sortedWith(
    compareBy<DemoTodo> {
        it.rank
    }.thenByDescending { it.createdAt }
).map { it.id }

private fun DemoServer.setTodoOrder(ids: List<String>) {
    ids.forEachIndexed { rank, id -> world.todos.firstOrNull { it.id == id }?.rank = rank }
}

// todos_day.rs's bring_up_due: the ones whose day has come go first, and the ones still
// waiting for theirs last, soonest first. The rest keep their order.
private fun DemoServer.bringUpDueTodos() {
    if (world.todos.none { it.held }) return
    val today = LocalDate.now(clock).toString()
    val byId = world.todos.associateBy { it.id }
    fun group(todo: DemoTodo) = when {
        !todo.held -> 1
        todo.nextOn <= today -> 0
        else -> 2
    }
    setTodoOrder(
        orderedTodoIds().mapNotNull(byId::get)
            .sortedWith(compareBy({ group(it) }, { if (it.held) it.nextOn else "" }))
            .map { it.id }
    )
    world.todos.filter { group(it) == 0 }.forEach {
        it.nextOn = ""
        it.cameUp = today
    }
}

private fun isTodoDay(day: String): Boolean =
    day.isEmpty() || runCatching { LocalDate.parse(day) }.isSuccess

private fun notADay(day: String) = "\"$day\" isn't a day."

// todos_model.rs's place_new: below the first few waiting overall and below its own
// project's first few, or at the end of a short list. One that waits for a day takes no
// place in either.
private fun DemoServer.placeNew(added: DemoTodo) {
    val ids = orderedTodoIds().toMutableList()
    val waiting = ids.mapIndexedNotNull { i, id ->
        world.todos.firstOrNull { it.id == id && it.status == "todo" && !it.held }
            ?.let { i to it.project }
    }
    val own = waiting.filter { it.second == added.project }
    val belowAll = if (waiting.size >= UP_NEXT) waiting[UP_NEXT - 1].first + 1 else ids.size
    val belowOwn = if (own.size >= UP_NEXT) own[UP_NEXT - 1].first + 1 else 0
    ids.add(maxOf(belowAll, belowOwn), added.id)
    world.todos.add(added)
    setTodoOrder(ids)
}
