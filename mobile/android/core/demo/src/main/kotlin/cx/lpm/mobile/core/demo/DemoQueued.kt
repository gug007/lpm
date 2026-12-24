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
    val todo: String?
) {
    val wire: Dict
        get() = mapOf(
            "id" to id,
            "project" to project,
            "tabKey" to tabKey,
            "text" to text,
            "at" to at
        ) + listOfNotNull(todo?.let { "todo" to it })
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
            todo = o.string("todo")
        )
        world.queued.sortBy { it.at }
        pushQueued(o)
    }
    register("queuedSendNow") { o ->
        val item = takeQueued(o.string("id").orEmpty())
        pushQueued(o)
        if (item != null) demoType(item.terminal, item.text)
    }
    register("queuedRemove") { o ->
        takeQueued(o.string("id").orEmpty())
        pushQueued(o)
    }
}

/** The agent behind [terminal] is done: its oldest queued prompt goes in. */
internal fun DemoServer.deliverQueued(terminal: String) {
    val at = world.queued.indexOfFirst { it.terminal == terminal }
    if (at < 0) return
    val item = world.queued.removeAt(at)
    pushQueued(emptyMap())
    demoType(terminal, item.text)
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
