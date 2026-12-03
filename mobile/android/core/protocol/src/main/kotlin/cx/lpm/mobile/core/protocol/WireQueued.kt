package cx.lpm.mobile.core.protocol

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

    fun queuedSendNow(id: String): String = frame("queuedSendNow") { put("id", id) }

    fun queuedRemove(id: String): String = frame("queuedRemove") { put("id", id) }
}
