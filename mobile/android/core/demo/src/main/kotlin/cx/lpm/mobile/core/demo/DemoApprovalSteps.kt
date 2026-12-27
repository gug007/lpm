package cx.lpm.mobile.core.demo

/*
 * What the agent in api-gateway asks a yes to, and what it says once it has them (iOS
 * `DemoApprovals.swift`).
 */

/** A step's mark as that agent's terminal draws it. */
internal const val STEP_DOT = "\u001B[38;5;114m⏺\u001B[0m"

private const val ROUTES = "internal/routes.go"

private fun running(verb: String, past: String, subject: String, what: String): Dict = mapOf(
    "kind" to "tool",
    "what" to what,
    "verb" to verb,
    "past" to past,
    "subject" to subject,
    "code" to true,
    "state" to "running"
)

internal val approvalSteps: List<Pair<String, Dict>> = listOf(
    "vet" to running("Running", "Ran", "go vet ./...", "run"),
    "migrate" to running("Running", "Ran", "go run ./cmd/migrate up", "run"),
    "route" to running("Editing", "Edited", "routes.go", "edit") +
        mapOf("path" to ROUTES, "added" to 3, "removed" to 1)
)

internal val approvalParts: Map<String, List<Dict>> = mapOf(
    "vet" to listOf(part("Command", "code", "go vet ./...")),
    "migrate" to listOf(part("Command", "code", "go run ./cmd/migrate up")),
    "route" to listOf(
        part("File", "code", ROUTES),
        part(
            "",
            "diff",
            "@@ -41,5 +41,7 @@ func Routes(r chi.Router, deps Deps) {\n" +
                " \tr.Get(\"/orders\", deps.Orders.List)\n" +
                "-\tr.Get(\"/search\", deps.Search.Query)\n" +
                "+\tlimited := ratelimit.PerKey(deps.Limits, 60, time.Minute)\n" +
                "+\t// Partner keys can have a limit of their own, kept with the key.\n" +
                "+\tr.With(limited).Get(\"/search\", deps.Search.Query)\n" +
                " \tr.Get(\"/cart\", deps.Cart.Show)"
        )
    )
)

private val yes =
    DemoDialogOption("1", "Yes", "", typed = false, selected = true, amends = true)
private val no = DemoDialogOption("3", "No", "", typed = false, amends = true)

/** The question an agent waiting for a yes to [approval] has on screen. */
internal fun approvalDialog(approval: DemoApproval): DemoDialog = when (approval) {
    DemoApproval.Migrate -> DemoDialog(
        id = "demo-approve-migrate",
        question = "Do you want to proceed?",
        details = listOf(
            "Bash command",
            "Create the table that keeps each key's limit",
            "go run ./cmd/migrate up"
        ),
        options = listOf(
            yes,
            DemoDialogOption("2", "Yes, and don't ask again for: go run:*", "", typed = false),
            no
        ),
        place = "1 of 2"
    )

    DemoApproval.Route -> DemoDialog(
        id = "demo-approve-route",
        question = "Do you want to make this edit to routes.go?",
        details = listOf("Edit file", ROUTES),
        options = listOf(
            yes,
            DemoDialogOption("2", "Yes, allow all edits during this session", "", typed = false),
            no
        ),
        place = "2 of 2"
    )

    is DemoApproval.Plan -> DemoDialog(
        id = "demo-approve-plan-${approval.asked.size + 1}",
        question = "Would you like to proceed?",
        details = emptyList(),
        options = listOf(
            DemoDialogOption(
                "1",
                "Yes, and auto-accept edits",
                "",
                typed = false,
                selected = true
            ),
            DemoDialogOption("2", "Yes, manually approve edits", "", typed = false),
            DemoDialogOption(
                "3",
                "Tell Claude what to change",
                "",
                typed = true,
                input = true,
                text = "",
                approves = true
            )
        )
    )
}

internal const val LEFT_OUT =
    "I left that out, so search isn't limited yet. Tell me how you'd like it done."

internal val LIMITED_REPORT = """
    Search now takes 60 requests a minute for each API key, and the rest is turned away before it reaches the database.

    ## What changed

    - **internal/ratelimit/bucket.go** — a token bucket for each key, refilled every second
    - **internal/routes.go** — `/search` asks the bucket first
    - **migrations/0042_rate_limits.sql** — keeps each key's limit, so one can be raised on its own

    ## How it holds up

    I ran it for a minute at three rates:

    | Requests a minute | Answered | Turned away |
    | --- | ---: | ---: |
    | 30 | 30 | 0 |
    | 60 | 60 | 0 |
    | 600 | 60 | 540 |

    A request that's turned away gets a `429` with `Retry-After`, so a client knows when to come back.

    ## Before you ship it

    1. Run the migration on staging with `go run ./cmd/migrate up`
    2. Raise the limit for the partner keys you don't want held back
    3. Watch `ratelimit_refused_total` for a day

    Want me to limit `/cart` the same way?
""".trimIndent()
