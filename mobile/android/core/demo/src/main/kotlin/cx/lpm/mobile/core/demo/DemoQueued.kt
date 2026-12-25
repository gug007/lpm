package cx.lpm.mobile.core.demo

/*
 * Demo queued prompts (iOS `DemoQueued`): a prompt sent while the sample agent works
 * waits here and goes in once it's done, as on a Mac.
 */

/** A prompt the demo Mac holds for a tab until its agent is done. */
internal data class DemoQueuedPrompt(
    val id: String,
    val terminal: String,
    val project: String,
    val tabKey: String,
    val text: String,
    val at: Long,
    val todo: String?,
    val draft: String?,
    val paused: Boolean = false
) {
    val wire: Dict
        get() = mapOf(
            "id" to id,
            "project" to project,
            "tabKey" to tabKey,
            "text" to text,
            "at" to at
        ) + listOfNotNull(
            todo?.let { "todo" to it },
            draft?.let { "draft" to it },
            ("paused" to true).takeIf { paused }
        )
}

internal fun DemoServer.registerQueuedHandlers() {
    register("queued") { o -> pushQueued(o) }
    register("queuePrompt") { o ->
        val id = o.string("terminalId").orEmpty()
        val text = o.string("text").orEmpty().trim()
        val term = demoTerminal(id)
        if (term == null || term.cli.isEmpty() || text.isEmpty()) {
            return@register pushQueued(o, refused = "That tab isn't open on the Mac any more.")
        }
        world.queuedSeq += 1
        world.queued += DemoQueuedPrompt(
            id = "demo-queued-${world.queuedSeq}",
            terminal = id,
            project = term.project,
            tabKey = term.tabKey ?: id,
            text = text,
            at = (o["at"] as? Number)?.toLong() ?: nowMillis(),
            todo = o.string("todo"),
            draft = o.string("draft"),
            paused = world.queued.any { it.terminal == id && it.paused }
        )
        world.queued.sortBy { it.at }
        pushQueued(o)
    }
    register("queuedSendNow") { o ->
        val item = takeQueued(o.string("id").orEmpty())
        pushQueued(o)
        if (item != null) sendQueued(item)
    }
    register("queuedRemove") { o ->
        val id = o.string("id").orEmpty()
        takeQueued(id)
        pushQueued(o)
        dropContinue(id)
    }
    register("queuedResume") { o ->
        val key = o.string("tabKey").orEmpty()
        world.queued.replaceAll { if (it.tabKey == key) it.copy(paused = false) else it }
        pushQueued(o)
        val id = world.queued.firstOrNull { it.tabKey == key }?.terminal
        if (id != null && !demoBusy(id)) deliverQueued(id)
    }
}

/** The agent behind [terminal] was stopped: its queued prompts wait for Resume. */
internal fun DemoServer.pauseQueued(terminal: String) {
    if (world.queued.none { it.terminal == terminal }) return
    world.queued.replaceAll { if (it.terminal == terminal) it.copy(paused = true) else it }
    pushQueued(emptyMap())
}

/** The agent behind [terminal] is done: its oldest queued prompt goes in. */
internal fun DemoServer.deliverQueued(terminal: String) {
    val at = world.queued.indexOfFirst { it.terminal == terminal }
    if (at < 0 || world.queued[at].paused) return
    val item = world.queued.removeAt(at)
    pushQueued(emptyMap())
    sendQueued(item)
}

private fun DemoServer.sendQueued(item: DemoQueuedPrompt) {
    demoType(item.terminal, item.text)
    settleDraft(item.draft, item.text, item.project, sent = true)
}

private fun DemoServer.takeQueued(id: String): DemoQueuedPrompt? {
    val at = world.queued.indexOfFirst { it.id == id }
    return if (at < 0) null else world.queued.removeAt(at)
}

/** The whole list, newer than the last, in reply to [o] or as a push. */
private fun DemoServer.pushQueued(o: Dict, refused: String? = null) {
    world.queuedRev += 1
    val frame = mutableMapOf<String, Any?>(
        "t" to "queued",
        "rev" to world.queuedRev,
        "items" to world.queued.map { it.wire },
        "ok" to (refused == null)
    )
    if (refused != null) {
        frame["error"] = refused
        frame["terminalId"] = o["terminalId"] ?: ""
        frame["text"] = o["text"] ?: ""
    }
    o["reqId"]?.let { frame["reqId"] = it }
    push(frame)
}
