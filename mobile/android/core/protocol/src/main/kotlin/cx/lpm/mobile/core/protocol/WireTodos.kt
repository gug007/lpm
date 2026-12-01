package cx.lpm.mobile.core.protocol

import kotlinx.serialization.json.put

/** To-dos' requests. Only for a Mac whose `features` has "todos". */
sealed interface WireTodos {
    fun todos(): String = frame("todos")

    fun todoAdd(project: String, text: String): String = frame("todoAdd") {
        put("project", project)
        put("text", text)
    }

    fun todoUpdate(id: String, status: String): String = frame("todoUpdate") {
        put("id", id)
        put("status", status)
    }

    fun todoMove(id: String, before: String?, after: String?): String = frame("todoMove") {
        put("id", id)
        if (before != null) put("before", before)
        if (after != null) put("after", after)
    }

    fun todoRemove(id: String): String = frame("todoRemove") { put("id", id) }

    fun todoRun(id: String, agent: String, place: String): String = frame("todoRun") {
        put("id", id)
        put("agent", agent)
        put("where", place)
    }
}
