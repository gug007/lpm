package cx.lpm.mobile.core.demo

/**
 * Demo Mode's `agentStatus`: what Claude Code's /status says in a sample tab, as the Mac
 * reads it off the terminal (iOS `DemoAgentStatus.swift`).
 */
internal fun DemoServer.registerAgentStatusHandlers() {
    register("agentStatus") { o ->
        val project = o.string("project").orEmpty()
        val groups = listOf(
            mapOf(
                "rows" to listOf(
                    row("Version", "2.1.232"),
                    row("Session ID", "8f1c2d3e-4b5a-4c69-9d7e-0a1b2c3d4e5f"),
                    row("cwd", "~/Projects/$project"),
                    row("Login method", "Claude Max account")
                )
            ),
            mapOf(
                "rows" to listOf(
                    row("Model", "fable (claude-fable-5-2)"),
                    row("MCP servers", "None"),
                    row("Setting sources", "User settings, Project settings")
                )
            )
        )
        pushAfter(
            0.8,
            mapOf(
                "t" to "agentStatus",
                "ok" to true,
                "groups" to groups,
                "reqId" to (o["reqId"] ?: "")
            )
        )
    }
}

private fun row(label: String, value: String) = mapOf("label" to label, "value" to value)
