package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.KeptPrompt
import cx.lpm.mobile.core.protocol.Wire

// Queued prompts: every tab's, and queuing, sending now and taking one off.

fun LpmClient.requestQueued() = send(Wire.queued())

fun LpmClient.queuePrompt(
    project: String,
    terminalId: String,
    text: String,
    todo: String?,
    at: Long?,
    draft: String?
) = send(Wire.queuePrompt(project, terminalId, text, todo, at, draft))

fun LpmClient.queuePrompt(prompt: KeptPrompt, reqId: String) = send(Wire.queuePrompt(prompt, reqId))

fun LpmClient.queuedSendNow(id: String) = send(Wire.queuedSendNow(id))

fun LpmClient.queuedRemove(id: String) = send(Wire.queuedRemove(id))

fun LpmClient.queuedResume(tabKey: String) = send(Wire.queuedResume(tabKey))
