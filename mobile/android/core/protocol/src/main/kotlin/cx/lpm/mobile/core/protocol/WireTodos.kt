package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.NoteAttachment
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** To-dos' requests. Only for a Mac whose `features` has "todos". */
sealed interface WireTodos {
    fun todos(): String = frame("todos")

    /**
     * [reqId] comes back on the reply, for a link that has to tell it from the list's
     * pushes. [nextOn] ("YYYY-MM-DD") only for a Mac whose `features` has "todosNextOn".
     * [pictures] are those of the project's note the to-do is made from; the Mac puts them
     * under [text].
     */
    fun todoAdd(
        project: String,
        text: String,
        reqId: String? = null,
        nextOn: String? = null,
        pictures: List<NoteAttachment> = emptyList()
    ): String = frame("todoAdd") {
        put("project", project)
        put("text", text)
        if (nextOn != null) put("nextOn", nextOn)
        if (reqId != null) put("reqId", reqId)
        if (pictures.isNotEmpty()) {
            putJsonArray("pictures") {
                pictures.forEach {
                    addJsonObject {
                        put("hash", it.hash)
                        put("mimeType", it.mimeType)
                    }
                }
            }
        }
    }

    /** Changes what's given; [nextOn] "" is any day, only where `features` has "todosNextOn". */
    fun todoUpdate(
        id: String,
        status: String? = null,
        nextOn: String? = null,
        project: String? = null
    ): String = frame("todoUpdate") {
        put("id", id)
        if (status != null) put("status", status)
        if (nextOn != null) put("nextOn", nextOn)
        if (project != null) put("project", project)
    }

    fun todoMove(id: String, before: String?, after: String?): String = frame("todoMove") {
        put("id", id)
        if (before != null) put("before", before)
        if (after != null) put("after", after)
    }

    fun todoRemove(id: String): String = frame("todoRemove") { put("id", id) }

    /** What the run of a to-do to review left; only where `features` has "todoResult". */
    fun todoResult(id: String): String = frame("todoResult") { put("id", id) }

    fun todoRun(id: String, agent: String, place: String): String = frame("todoRun") {
        put("id", id)
        put("agent", agent)
        put("where", place)
    }

    /** A to-do already sent to the agent of tab [tab]; only where `features` has "todoRunInTab". */
    fun todoRunInTab(id: String, agent: String, tab: String): String = frame("todoRun") {
        put("id", id)
        put("agent", agent)
        put("tab", tab)
    }

    /**
     * For the open tab [tab]: the Mac puts it in the tab's prompt box, or with [send]
     * hands it to the tab's agent; only where `features` has "todoRunOpenTab".
     */
    fun todoRunOpenTab(id: String, tab: String, send: Boolean): String = frame("todoRun") {
        put("id", id)
        put("where", "tab")
        put("tab", tab)
        put("send", send)
    }
}
