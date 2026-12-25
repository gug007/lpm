package cx.lpm.mobile.core.demo

/*
 * Demo answers for the review comments still open on storefront's pull request (iOS
 * `DemoReviewThreads`): listed, replied to as "you", and resolved.
 */

private const val THREADS_PR_URL = "https://github.com/example/storefront/pull/42"
private const val THREAD_GONE = "This comment isn't open on GitHub anymore."

/** Long enough to be cut until Show more opens it. */
internal const val DEMO_DOUBLE_TAP =
    "Disable the button while the payment intent is being created, or a double tap charges " +
        "twice. We saw this on the old checkout too: the second request got through before the " +
        "first one answered, and support had to refund both. Keep it disabled until the intent " +
        "comes back or fails, and show a spinner in it so it doesn't look stuck."

/** One review comment still open on storefront's pull request, and its replies. */
internal data class DemoReviewThread(
    val id: String,
    val path: String,
    val line: Int,
    val comments: List<Comment>
) {
    data class Comment(val author: String, val body: String, val createdAt: String)

    val wire: Dict
        get() = mapOf(
            "id" to id,
            "path" to path,
            "line" to line,
            "outdated" to false,
            "url" to "$THREADS_PR_URL#discussion_$id",
            "comments" to comments.map {
                mapOf("author" to it.author, "body" to it.body, "createdAt" to it.createdAt)
            }
        )

    companion object {
        /** The two line comments the review on storefront's pull request left. */
        val seed = listOf(
            DemoReviewThread(
                "r4201",
                "components/CheckoutForm.tsx",
                42,
                listOf(
                    Comment(
                        "samlee",
                        DEMO_DOUBLE_TAP,
                        "2026-11-18T09:12:01Z"
                    )
                )
            ),
            DemoReviewThread(
                "r4202",
                "lib/payments.ts",
                18,
                listOf(
                    Comment(
                        "samlee",
                        "This swallows the error. Return it so the form can show it.",
                        "2026-11-18T09:12:02Z"
                    )
                )
            )
        )
    }
}

internal fun DemoServer.registerReviewThreadHandlers() {
    register("gitReviewThreads") { o ->
        val project = o.string("project") ?: return@register
        val number = o.int("number") ?: 0
        val reply = mapOf("t" to "gitReviewThreads", "project" to project, "number" to number)
        val result = if (project == "storefront" && number == 42) {
            mapOf(
                "ok" to true,
                "threads" to world.reviewThreads.map { it.wire },
                "prompt" to threadsPrompt(world.reviewThreads)
            )
        } else {
            mapOf("ok" to false, "error" to "GitHub didn't find this pull request.")
        }
        pushAfter(0.4, reply + result)
    }
    register("gitReviewReply") { o ->
        val project = o.string("project") ?: return@register
        val number = o.int("number") ?: 0
        val thread = o.string("thread").orEmpty()
        val body = o.string("body").orEmpty().trimmingWhitespacesAndNewlines()
        val reply = mapOf(
            "t" to "gitReviewReply",
            "project" to project,
            "number" to number,
            "thread" to thread
        )
        val i = openThread(project, number, thread)
        val result = when {
            body.isEmpty() -> mapOf("ok" to false, "error" to "Write a reply first.")

            i == null -> mapOf("ok" to false, "error" to THREAD_GONE)

            else -> {
                val open = world.reviewThreads[i]
                world.reviewThreads = world.reviewThreads.toMutableList().also {
                    it[i] = open.copy(
                        comments = open.comments + DemoReviewThread.Comment("you", body, isoNow())
                    )
                }
                mapOf("ok" to true)
            }
        }
        pushAfter(0.5, reply + result)
    }
    register("gitReviewResolve") { o ->
        val project = o.string("project") ?: return@register
        val number = o.int("number") ?: 0
        val thread = o.string("thread").orEmpty()
        val reply = mapOf(
            "t" to "gitReviewResolve",
            "project" to project,
            "number" to number,
            "thread" to thread
        )
        val i = openThread(project, number, thread)
        val result = if (i != null) {
            world.reviewThreads = world.reviewThreads.filterIndexed { index, _ -> index != i }
            mapOf("ok" to true)
        } else {
            mapOf("ok" to false, "error" to THREAD_GONE)
        }
        pushAfter(0.5, reply + result)
    }
}

private fun DemoServer.openThread(project: String, number: Int, id: String): Int? {
    if (project != "storefront" || number != 42) return null
    return world.reviewThreads.indexOfFirst { it.id == id }.takeIf { it >= 0 }
}

/** Written as review_threads.rs writes it for an agent. */
private fun threadsPrompt(threads: List<DemoReviewThread>): String {
    if (threads.isEmpty()) return ""
    val noun = if (threads.size == 1) "review comment is" else "review comments are"
    val out = mutableListOf(
        "${threads.size} $noun still open on pull request #42 ($THREADS_PR_URL). Make the " +
            "changes they ask for, or tell me why one shouldn't be made. Leave replying and " +
            "resolving to me."
    )
    threads.forEachIndexed { i, thread ->
        out += ""
        out += "${i + 1}. ${thread.path}:${thread.line}"
        for (comment in thread.comments) {
            out += "   ${comment.author}: ${comment.body.replace("\n", "\n   ")}"
        }
    }
    return out.joinToString("\n")
}
