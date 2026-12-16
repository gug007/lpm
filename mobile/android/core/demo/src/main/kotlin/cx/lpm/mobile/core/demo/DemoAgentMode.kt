package cx.lpm.mobile.core.demo

// Demo Mode's permission modes: the ones a new tab can start in, the one each Claude tab
// is in, and switching it (`setAgentMode`).

private val MODES =
    listOf("default" to "Ask First", "acceptEdits" to "Accept Edits", "plan" to "Plan First")

private fun option(mode: Pair<String, String>): Dict =
    mapOf("value" to mode.first, "label" to mode.second)

internal val demoLaunchModes: List<Dict> =
    listOf("" to "Default", "plan" to "Plan First", "acceptEdits" to "Accept Edits").map(::option)

internal fun DemoServer.registerModeHandlers() {
    register("setAgentMode") { o ->
        val id = o.string("terminalId").orEmpty()
        val mode = o.string("mode").orEmpty()
        val reply = mutableMapOf<String, Any?>("t" to "setAgentMode", "reqId" to (o["reqId"] ?: ""))
        if (MODES.any { it.first == mode } && demoTerminal(id)?.cli == "claude") {
            updateTerminal(id) { it.mode = mode }
            reply["ok"] = true
            reply["mode"] = demoMode(id)
        } else {
            reply["ok"] = false
            reply["error"] = "Claude Code isn't running in this tab."
        }
        pushAfter(0.4, reply)
    }
}

/** The mode a tab's chat shows; only Claude Code's says one. */
internal fun DemoServer.demoMode(id: String): Dict? {
    val term = demoTerminal(id)?.takeIf { it.cli == "claude" } ?: return null
    val now = MODES.firstOrNull { it.first == term.mode } ?: return null
    return option(now) + ("choices" to MODES.map(::option))
}
