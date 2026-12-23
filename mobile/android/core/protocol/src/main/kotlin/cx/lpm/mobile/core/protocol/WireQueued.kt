package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.KeptPrompt
import kotlinx.serialization.json.put

/** Queued prompts' requests. Only for a Mac whose `features` has "queuedPrompts". */
sealed interface WireQueued {
    fun queued(): String = frame("queued")

    fun queuePrompt(project: String, terminalId: String, text: String): String =
        frame("queuePrompt") {
            put("project", project)
            put("terminalId", terminalId)
            put("text", text)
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
    }

    fun queuedSendNow(id: String): String = frame("queuedSendNow") { put("id", id) }

    fun queuedRemove(id: String): String = frame("queuedRemove") { put("id", id) }
}
