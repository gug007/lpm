package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoResult
import cx.lpm.mobile.core.model.bool
import cx.lpm.mobile.core.model.int
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string

/** The Mac's whole to-do list, as a reply to any to-do request or a push. */
data class TodoList(val rev: Int, val items: List<Todo>, val error: String?) : Inbound

/** What the run of a to-do to review left. */
data class TodoResultReply(val result: TodoResult) : Inbound

internal val todoParsers = parsers {
    put("todoResult") { o -> TodoResultReply(TodoResult.parse(o)) }
    put("todos") { o ->
        TodoList(
            rev = o.int("rev") ?: 0,
            items = o.objects("items").orEmpty().mapNotNull(Todo::parse),
            error = if (o.bool("ok") == false) {
                o.string("error") ?: "The Mac couldn't change the to-do."
            } else {
                null
            }
        )
    }
}
