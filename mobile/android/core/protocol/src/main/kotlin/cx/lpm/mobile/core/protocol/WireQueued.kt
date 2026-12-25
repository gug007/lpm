package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.KeptPrompt
import kotlinx.serialization.json.put

/** Queued prompts' requests. Only for a Mac whose `features` has "queuedPrompts". */
sealed interface WireQueued {
    fun queued(): String = frame("queued")

    /** [at] is since when one taken off to edit was queued, which is its place. */
    fun queuePrompt(
        project: String,
        terminalId: String,
        text: String,
        todo: String? = null,
        at: Long? = null,
        draft: String? = null
    ): String = frame("queuePrompt") {
        put("project", project)
        put("terminalId", terminalId)
        put("text", text)
        if (todo != null) put("todo", todo)
        if (at != null) put("at", at)
        if (draft != null) put("draft", draft)
    }

    /**
     * One kept while the Mac was away: `tabKey` finds its tab after a restart, and `id`
     * has a prompt sent twice taken once.
     */
    fun queuePrompt(prompt: KeptPrompt, reqId: String): String = frame("queuePrompt") {
        put("project", prompt.project)
        put("terminalId", prompt.terminal)
        put("text", prompt.text)
        put("tabKey", prompt.tab)
        put("id", prompt.id)
        put("reqId", reqId)
        prompt.draft?.let { put("draft", it) }
    }

    fun queuedSendNow(id: String): String = frame("queuedSendNow") { put("id", id) }

    fun queuedRemove(id: String): String = frame("queuedRemove") { put("id", id) }

    fun queuedResume(tabKey: String): String = frame("queuedResume") { put("tabKey", tabKey) }
}
