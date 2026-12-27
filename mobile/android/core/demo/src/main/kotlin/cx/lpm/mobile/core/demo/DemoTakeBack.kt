package cx.lpm.mobile.core.demo

/**
 * Takes a message Demo Mode's Claude hasn't read out of its queue (`takeBack`), as the Mac
 * does behind the chat; the others wait on in their order (iOS `DemoTakeBack.swift`).
 */
internal fun DemoServer.registerTakeBackHandler() {
    register("takeBack") { o ->
        val id = o.string("terminalId").orEmpty()
        val queued = (o["queued"] as? List<*>).orEmpty().filterIsInstance<String>()
        val at = o.int("at") ?: -1
        pushAfter(0.6) {
            val waits = at in queued.indices && demoTerminal(id)?.queuedInput?.isNotEmpty() == true
            if (waits) {
                updateTerminal(id) {
                    it.queuedInput = ""
                    it.queuedSubmit = false
                }
                queued.filterIndexed { index, _ -> index != at }
                    .forEach { queueClaudeInput(id, it.replace("\n", " ") + "\r") }
            }
            mapOf(
                "t" to "takeBack",
                "ok" to true,
                "taken" to if (waits) "taken" else "read",
                "reqId" to (o["reqId"] ?: "")
            )
        }
    }
}
