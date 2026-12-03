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
            "agent" to mapOf("kind" to "Explore", "steps" to 2, "now" to "Searching checkout.test")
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
                "report" to TESTS_REPORT
            )
        )
    )
)
