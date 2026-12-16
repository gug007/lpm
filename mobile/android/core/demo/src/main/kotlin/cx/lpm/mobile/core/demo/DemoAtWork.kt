package cx.lpm.mobile.core.demo

/**
 * An agent at work in api-gateway from the start, so what counts them (the projects list,
 * the watch's Working line) has one before any tab is opened. It works on until it's sent
 * something.
 */
internal fun DemoWorld.seedAgentAtWork(nowMs: Long) {
    val began = nowMs - 12 * 60_000L
    val id = "demo-api-gateway-claude"
    val prompt = "Rate limit the search endpoint to 60 requests a minute"
    val said =
        "I'll add a token bucket per API key in front of `/search`, then cover it with tests."
    terminals["api-gateway"] = mutableListOf(
        DemoWorld.Terminal(
            id = id,
            label = "Rate limiting",
            project = "api-gateway",
            cli = "claude",
            buffer = "\u001B[1m>\u001B[0m $prompt\r\n\r\n" +
                "\u001B[38;5;153m⏺\u001B[0m $said\r\n\r\n" +
                "\u001B[38;5;114m⏺\u001B[0m \u001B[1mBash\u001B[0m" +
                "(go test ./internal/ratelimit/...)\r\n" +
                "  \u001B[2m⎿  Running…\u001B[0m\r\n\r\n",
            scriptStarted = true,
            scriptFinished = true
        )
    )
    conversations[id] = mutableListOf(
        mapOf("id" to "$id/0", "kind" to "prompt", "text" to prompt, "at" to began),
        mapOf("id" to "$id/1", "kind" to "text", "text" to said, "at" to began + 9_000),
        mapOf(
            "id" to "$id/2",
            "kind" to "tool",
            "what" to "run",
            "verb" to "Running",
            "past" to "Ran",
            "subject" to "go test ./internal/ratelimit/...",
            "code" to true,
            "state" to "running",
            "at" to nowMs - 20_000
        )
    )
    project("api-gateway")?.status = listOf(
        DemoWorld.Status(
            key = "claude_code_$id",
            value = "Running",
            priority = 10,
            timestamp = began,
            paneID = id,
            turnStart = began
        )
    )
}
