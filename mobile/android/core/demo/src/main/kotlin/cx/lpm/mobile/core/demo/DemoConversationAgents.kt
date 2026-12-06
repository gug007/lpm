package cx.lpm.mobile.core.demo

// Demo Mode's subagents sent off alongside the sample run's steps: what each comes in
// as while it works, and what it ends as.

internal const val TESTS_REPORT = "Checkout is covered by `components/CheckoutForm.test.tsx` " +
    "(8 tests) and `app/checkout/page.test.tsx` (3 tests). Neither mocks `/api/charge`, so " +
    "the charge path has no test of its own."

/** A subagent sent off with a step's, as it comes in and as it ends. */
internal class SentAlong(val name: String, val running: Dict, val item: Dict)

/** Subagents sent off with a step's, as they come in and as they end. */
internal val sentAlong: Map<Int, SentAlong> = mapOf(
    2 to SentAlong(
        name = "explore-tests",
        running = mapOf(
            "kind" to "tool",
            "what" to "other",
            "verb" to "Running agent",
            "past" to "Ran agent",
            "subject" to "Find the tests that cover checkout",
            "code" to false,
            "state" to "running",
            "agent" to mapOf(
                "kind" to "Explore",
                "steps" to 2,
                "tokens" to 14_200,
                "now" to "Searching checkout.test"
            )
        ),
        item = mapOf(
            "kind" to "tool",
            "what" to "other",
            "verb" to "Ran agent",
            "subject" to "Find the tests that cover checkout",
            "code" to false,
            "state" to "done",
            "agent" to mapOf(
                "kind" to "Explore",
                "took" to 28,
                "steps" to 6,
                "tokens" to 22_800,
                "report" to TESTS_REPORT
            )
        )
    )
)

/**
 * A subagent's own conversation: what Claude asked it, and what it's on or what it came
 * back with, as its call in the tab's says.
 */
internal fun DemoServer.agentConversationFrame(id: String, call: String): Dict {
    val frame = mutableMapOf<String, Any?>(
        "t" to "conversation",
        "id" to id,
        "agent" to call,
        "ok" to true,
        "reset" to true,
        "more" to false
    )
    val item = world.conversations[id]?.lastOrNull { it["id"] == call }

    @Suppress("UNCHECKED_CAST")
    val run = item?.get("agent") as? Dict
    // Before its transcript is there the Mac sends nothing yet, and keeps looking.
    if (item == null || run == null) {
        frame["items"] = emptyList<Dict>()
        return frame
    }
    val at = item["at"] ?: nowMillis()
    val items = mutableListOf<Dict>(
        mapOf(
            "id" to "$call/asked",
            "at" to at,
            "kind" to "prompt",
            "text" to item.string("subject").orEmpty(),
            "origin" to mapOf("via" to "claude")
        )
    )
    val report = run.string("report").orEmpty()
    val now = run.string("now").orEmpty()
    if (report.isNotEmpty()) {
        items += mapOf("id" to "$call/report", "at" to at, "kind" to "text", "text" to report)
    } else if (now.isNotEmpty()) {
        items += mapOf(
            "id" to "$call/now",
            "at" to at,
            "kind" to "tool",
            "what" to "search",
            "verb" to "Searching",
            "subject" to now,
            "code" to true,
            "state" to "running"
        )
    }
    frame["items"] = items
    return frame
}
