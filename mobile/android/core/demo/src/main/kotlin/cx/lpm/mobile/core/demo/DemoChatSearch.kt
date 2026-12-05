package cx.lpm.mobile.core.demo

/*
 * Demo handler for `chatSearch` (iOS `DemoChatSearch`): the words found in what was
 * asked and answered in a project's Claude Code and Codex conversations, as the Mac
 * reads them.
 */

internal fun DemoServer.registerChatSearchHandler() {
    register("chatSearch") { o ->
        val project = o.string("project") ?: return@register
        val query = o.string("query").orEmpty()
        if (world.project(project)?.isRemote == true) {
            push(
                mapOf(
                    "t" to "chatSearch",
                    "project" to project,
                    "query" to query,
                    "ok" to false,
                    "error" to "Conversations of an SSH project live on its host."
                )
            )
            return@register
        }
        val words = query.trim()
        val read = demoSessions(project).filter {
            it.provider == "claude" || it.provider == "codex"
        }
        val chats = if (words.length < 2) {
            emptyList()
        } else {
            read.mapNotNull { session ->
                val found = demoSaid(session).mapNotNull { (by, text) ->
                    demoPlace(by, text, words)
                }
                    .take(3)
                if (found.isEmpty()) {
                    null
                } else {
                    mapOf(
                        "session" to sessionRow(session, project),
                        "found" to found
                    )
                }
            }
        }
        pushAfter(
            0.6,
            mapOf(
                "t" to "chatSearch",
                "project" to project,
                "query" to query,
                "ok" to true,
                "chats" to chats,
                "searched" to if (words.length < 2) 0 else read.size,
                "more" to false
            )
        )
    }
}

/** The words around [words] in [text]: 60 characters before and 120 after at most. */
private fun demoPlace(saidBy: String, text: String, words: String): Dict? {
    val at = text.indexOf(words, ignoreCase = true)
    if (at < 0) return null
    var before = text.substring(0, at)
    if (before.length > 60) {
        val kept = before.takeLast(60)
        val space = kept.indexOf(' ')
        before = "…" + if (space in 0 until 16) kept.substring(space + 1) else kept
    }
    var after = text.substring(at + words.length)
    if (after.length > 120) after = after.take(120).trimEnd() + "…"
    return mapOf(
        "saidBy" to saidBy,
        "before" to before,
        "found" to text.substring(at, at + words.length),
        "after" to after
    )
}

/** What was asked, then what the agent answered, in a demo conversation. */
private fun demoSaid(session: DemoSession): List<Pair<String, String>> {
    val opening = if (session.preview.isEmpty()) {
        emptyList()
    } else {
        listOf(
            "prompt" to session.preview
        )
    }
    return opening + demoReplies[session.sessionId].orEmpty()
}

private val demoReplies: Map<String, List<Pair<String, String>>> = mapOf(
    "7c1e4f2a-tax" to listOf(
        "reply" to
            "The coupon came off after tax, so the total was rounded twice. It now rounds once, after the coupon, and the cart tests cover a coupon with tax."
    ),
    "b93d0e51-applepay" to listOf(
        "reply" to
            "Apple Pay shows in the payment step when the applePay flag is on and the browser supports it, and the card form stays as the fallback."
    ),
    "019a6c2e-zustand" to listOf(
        "reply" to
            "The cart badge reads from the Zustand store now, so it updates as soon as an item is added or a coupon changes the total."
    ),
    "e4a7f6c3-node22" to listOf(
        "prompt" to "CI fails on Node 22 with a fetch error in the coupon tests",
        "reply" to
            "Node 22 ships its own fetch, which skipped the test mock. The coupon tests now stub the global fetch, and CI passes on Node 20 and 22."
    ),
    "019a2b71-coupons" to listOf(
        "reply" to
            "Added Playwright tests for applying, stacking and removing coupons, and one for an expired coupon that should show an error."
    )
)
