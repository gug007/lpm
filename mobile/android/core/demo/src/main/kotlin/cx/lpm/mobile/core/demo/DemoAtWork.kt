package cx.lpm.mobile.core.demo

private const val MINUTE = 60_000L

/** The tab of the agent at work from the start. */
internal const val AGENT_AT_WORK = "demo-api-gateway-claude"

/**
 * An agent at work in api-gateway from the start, so what counts them (the projects list,
 * the watch's Working line) has one before any tab is opened. It works on until it's sent
 * something (DemoApprovals.kt).
 */
internal fun DemoWorld.seedAgentAtWork(nowMs: Long) {
    val began = nowMs - 12 * MINUTE
    val id = AGENT_AT_WORK
    val prompt = "Rate limit the search endpoint to 60 requests a minute"
    val said =
        "I'll add a token bucket per API key in front of `/search`, then cover it with tests."
    terminals["api-gateway"] = mutableListOf(
        DemoWorld.Terminal(
            id = id,
            label = "Rate limiting",
            project = "api-gateway",
            cli = "claude",
            buffer = "$BOLD>$RESET $prompt\r\n\r\n" +
                "$TEXT_DOT $said\r\n\r\n" +
                "$STEP_DOT ${BOLD}Bash$RESET(go test -race ./...)\r\n" +
                "  $DIM⎿  312 passed (1m 12s)$RESET\r\n\r\n" +
                "$STEP_DOT ${BOLD}Bash$RESET(go test ./internal/ratelimit/...)\r\n" +
                "  $DIM⎿  Running…$RESET\r\n\r\n",
            scriptStarted = true,
            scriptFinished = true
        )
    )
    conversations[id] = mutableListOf(
        mapOf(
            "id" to "$id/traffic",
            "kind" to "prompt",
            "text" to TRAFFIC_PROMPT,
            "images" to 3,
            "at" to began - 30 * MINUTE
        ),
        mapOf(
            "id" to "$id/routes",
            "kind" to "text",
            "text" to TRAFFIC_ANSWER,
            "at" to began - 29 * MINUTE
        ),
        mapOf("id" to "$id/limit", "kind" to "prompt", "text" to prompt, "at" to began),
        mapOf("id" to "$id/said", "kind" to "text", "text" to said, "at" to began + 9_000),
        mapOf(
            "id" to "$id/bucket",
            "kind" to "tool",
            "what" to "edit",
            "verb" to "Created",
            "subject" to "bucket.go",
            "path" to BUCKET,
            "code" to true,
            "added" to 64,
            "state" to "done",
            "at" to began + 3 * MINUTE
        ),
        mapOf(
            "id" to "$id/race",
            "kind" to "tool",
            "what" to "run",
            "verb" to "Ran",
            "subject" to "go test -race ./...",
            "code" to true,
            "state" to "done",
            "note" to "312 passed",
            "took" to 72,
            "at" to began + 6 * MINUTE
        ),
        mapOf(
            "id" to "$id/todos",
            "kind" to "tool",
            "what" to "other",
            "verb" to "Updated the to-do list",
            "subject" to "",
            "state" to "done",
            "todos" to limiterTodos,
            "at" to began + 8 * MINUTE
        ),
        mapOf(
            "id" to "$id/go-test",
            "kind" to "tool",
            "what" to "run",
            "verb" to "Running",
            "past" to "Ran",
            "subject" to "go test ./internal/ratelimit/...",
            "code" to true,
            "state" to "running",
            "at" to nowMs - 26_000,
            "began" to nowMs - 20_000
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

private const val BUCKET = "internal/ratelimit/bucket.go"

private const val TRAFFIC_PROMPT =
    "These load late when the gateway is busy. Which routes should we limit first?"

private val TRAFFIC_ANSWER = """
    Search, by far. Over the last three days:

    | Route | Requests a minute | Share | Slowest 1% |
    | --- | ---: | ---: | ---: |
    | `GET /search` | 4,180 | 62% | 1,900 ms |
    | `GET /cart` | 1,350 | 20% | 240 ms |
    | `GET /orders` | 890 | 13% | 310 ms |
    | `POST /login` | 340 | 5% | 180 ms |

    At 60 requests a minute for each key, `/search` loses about half of its load and nobody who types a search notices.
""".trimIndent()

private val limiterTodos: List<Dict> = listOf(
    "Measure what search takes today" to "done",
    "Write the token bucket" to "done",
    "Run every test with the race detector" to "done",
    "Test the bucket on its own" to "active",
    "Keep each key's limit in the database" to "pending",
    "Ask the bucket before search runs" to "pending",
    "Answer 429 with Retry-After" to "pending",
    "Count what was turned away" to "pending",
    "Document the limit for API clients" to "pending"
).map { (text, state) -> mapOf("text" to text, "state" to state) }

private const val BUCKET_CODE = "package ratelimit\n\n" +
    "// Bucket lets a key through until its tokens run out.\n" +
    "type Bucket struct {\n\tlimit  int\n\tevery  time.Duration\n" +
    "\ttokens map[string]int\n}\n\n" +
    "func (b *Bucket) Allow(key string) bool {\n\tif b.tokens[key] == 0 {\n" +
    "\t\treturn false\n\t}\n\tb.tokens[key]--\n\treturn true\n}"

private const val SHOWN_LINES = 8

/** What its steps hold; the race detector's run prints more than a step's parts do. */
internal fun atWorkParts(name: String, whole: Boolean): List<Dict> = when (name) {
    "bucket" -> listOf(part("File", "code", BUCKET), part("Contents", "code", BUCKET_CODE))

    "race" -> {
        val all = (1..312).map { "--- PASS: TestGateway/case_$it (0.02s)" } +
            listOf("PASS", "ok  \tapi-gateway/internal\t68.214s")
        val output = if (whole) {
            part("Output", "code", all.joinToString("\n"))
        } else {
            part("Output", "code", "…\n" + all.takeLast(SHOWN_LINES).joinToString("\n")) +
                ("earlier" to all.dropLast(SHOWN_LINES).joinToString("\n").length + 1)
        }
        listOf(part("Command", "code", "go test -race ./..."), output)
    }

    "go-test" -> listOf(part("Command", "code", "go test ./internal/ratelimit/..."))

    else -> emptyList()
}
