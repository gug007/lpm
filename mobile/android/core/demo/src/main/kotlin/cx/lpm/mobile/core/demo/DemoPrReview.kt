package cx.lpm.mobile.core.demo

/** A pull request in storefront's repository asking for your review. */
internal data class DemoWaitingPr(
    val number: Int,
    val title: String,
    val author: String,
    val body: String,
    val head: String,
    val checks: String,
    val files: List<File>,
    val notes: List<Dict>,
    val reviewers: List<Dict>,
    val base: String = "main",
    val stack: Dict? = null
) {
    data class File(val path: String, val status: String, val diff: String)

    val url: String get() = "https://github.com/example/storefront/pull/$number"
    private val additions: Int get() = files.sumOf { count(it.diff, '+') }
    private val deletions: Int get() = files.sumOf { count(it.diff, '-') }

    val listed: Dict
        get() = mapOf(
            "number" to number,
            "title" to title,
            "author" to author,
            "additions" to additions,
            "deletions" to deletions,
            "changedFiles" to files.size,
            "isDraft" to false,
            "checks" to checks
        ) + (stack?.let { mapOf("stack" to it) } ?: emptyMap())

    val details: Dict
        get() = mapOf(
            "number" to number, "title" to title, "url" to url, "body" to body, "author" to author,
            "additions" to additions, "deletions" to deletions, "changedFiles" to files.size,
            "isDraft" to false, "state" to "OPEN",
            "headSha" to HEAD_SHA, "base" to base,
            "head" to head, "checks" to checks, "mine" to false, "reviewers" to reviewers
        )

    val wireFiles: List<Dict>
        get() = files.map { f ->
            mapOf(
                "path" to f.path,
                "status" to f.status,
                "additions" to count(f.diff, '+'),
                "deletions" to count(f.diff, '-'),
                "diff" to f.diff,
                "binary" to false,
                "truncated" to false,
                "tooBig" to false
            )
        }

    companion object {
        fun count(diff: String, marker: Char): Int = diff.split("\n").count {
            it.firstOrNull() ==
                marker
        }

        val seed = listOf(
            DemoWaitingPr(
                number = 418,
                title = "Retry webhooks with backoff",
                author = "dana",
                body = "Failed webhook deliveries were dropped after one try. This retries them " +
                    "with exponential backoff and jitter, up to five attempts, and only for rate " +
                    "limits and server errors.",
                head = "dana/webhook-retries",
                checks = "pass",
                files = listOf(
                    File(
                        "lib/webhooks/retry.ts",
                        "added",
                        lines(
                            "@@ -0,0 +1,12 @@",
                            "+const MAX_ATTEMPTS = 5",
                            "+const BASE_DELAY_MS = 500",
                            "+",
                            "+export function retryDelay(attempt: number): number {",
                            "+  const backoff = BASE_DELAY_MS * 2 ** attempt",
                            "+  return backoff + Math.random() * backoff",
                            "+}",
                            "+",
                            "+export function shouldRetry(attempt: number, status: number): " +
                                "boolean {",
                            "+  if (attempt >= MAX_ATTEMPTS) return false",
                            "+  return status === 429 || status >= 500",
                            "+}"
                        )
                    ),
                    File(
                        "lib/webhooks/deliver.ts",
                        "modified",
                        lines(
                            "@@ -12,6 +12,8 @@ " +
                                "export async function deliver(hook: Webhook, event: Event) {",
                            "   const body = JSON.stringify(event)",
                            "-  const res = await fetch(hook.url, { method: \"POST\", body })",
                            "-  if (!res.ok) {",
                            "-    await markFailed(hook, event, res.status)",
                            "-  }",
                            "+  for (let attempt = 0; ; attempt++) {",
                            "+    const res = await fetch(hook.url, { method: \"POST\", body })",
                            "+    if (res.ok) return",
                            "+    if (!shouldRetry(attempt, res.status)) " +
                                "return markFailed(hook, event, res.status)",
                            "+    await sleep(retryDelay(attempt))",
                            "+  }",
                            " }"
                        )
                    ),
                    File(
                        "test/webhooks/retry.test.ts",
                        "added",
                        lines(
                            "@@ -0,0 +1,10 @@",
                            "+import { shouldRetry } from \"../../lib/webhooks/retry\"",
                            "+",
                            "+test(\"retries rate limits and server errors\", () => {",
                            "+  expect(shouldRetry(0, 429)).toBe(true)",
                            "+  expect(shouldRetry(0, 404)).toBe(false)",
                            "+})",
                            "+",
                            "+test(\"gives up after five attempts\", () => {",
                            "+  expect(shouldRetry(5, 503)).toBe(false)",
                            "+})"
                        )
                    )
                ),
                notes = listOf(
                    mapOf(
                        "kind" to "comment",
                        "author" to "dana",
                        "body" to
                            "Ready for a look. The jitter keeps retries from all landing at once.",
                        "state" to "",
                        "path" to "",
                        "createdAt" to "2026-12-14T16:20:00Z"
                    ),
                    mapOf(
                        "kind" to "review",
                        "author" to "samlee",
                        "body" to "Much simpler than the queue idea.",
                        "state" to "APPROVED",
                        "path" to "",
                        "createdAt" to "2026-12-14T17:02:00Z"
                    )
                ),
                reviewers = listOf(
                    mapOf("login" to "you", "state" to "waiting"),
                    mapOf("login" to "samlee", "state" to "approved")
                ),
                stack = mapOf("place" to 1, "of" to 2, "base" to "main")
            ),
            DemoWaitingPr(
                number = 423,
                title = "List failed webhooks in the admin",
                author = "dana",
                body = "With retries in, a webhook that still fails after five attempts is worth " +
                    "a look. This lists them.",
                head = "dana/failed-webhooks",
                checks = "pass",
                files = listOf(
                    File(
                        "app/admin/webhooks/page.tsx",
                        "added",
                        lines(
                            "@@ -0,0 +1,6 @@",
                            "+import { failedWebhooks } from \"@/lib/webhooks/failed\"",
                            "+",
                            "+export default async function Page() {",
                            "+  const hooks = await failedWebhooks({ days: 7 })",
                            "+  return <FailedWebhooks hooks={hooks} />",
                            "+}"
                        )
                    )
                ),
                notes = emptyList(),
                reviewers = listOf(mapOf("login" to "you", "state" to "waiting")),
                base = "dana/webhook-retries",
                stack = mapOf(
                    "place" to 2,
                    "of" to 2,
                    "on" to 418,
                    "base" to "dana/webhook-retries"
                )
            ),
            DemoWaitingPr(
                number = 421,
                title = "Cache product images at the edge",
                author = "samlee",
                body =
                    "Product images were fetched again on every visit. This keeps them for a day.",
                head = "samlee/image-cache",
                checks = "pending",
                files = listOf(
                    File(
                        "next.config.ts",
                        "modified",
                        lines(
                            "@@ -4,4 +4,8 @@ const config: NextConfig = {",
                            "   images: {",
                            "     remotePatterns: [{ hostname: \"cdn.example.com\" }],",
                            "+    minimumCacheTTL: 60 * 60 * 24,",
                            "   },",
                            "+  async headers() {",
                            "+    return [{ source: \"/_next/image\", " +
                                "headers: [{ key: \"Cache-Control\", " +
                                "value: \"public, max-age=86400\" }] }]",
                            "+  },",
                            " }"
                        )
                    )
                ),
                notes = emptyList(),
                reviewers = listOf(mapOf("login" to "you", "state" to "waiting"))
            )
        )

        private fun lines(vararg line: String) = line.joinToString("\n")
    }
}

private const val PR_NOT_FOUND =
    "GitHub couldn't find this pull request, or this account can't review it."

private const val HEAD_SHA = "9f2c41d7e8a3b6c5d4e1f0a9b8c7d6e5f4a3b2c1"

/**
 * Demo answers for reviewing pull requests from the phone: storefront's three waiting on
 * you, one opened with its files and discussion, the review sent back, and on its own
 * #42, reviewers and Update Branch. Mirrors the iOS demo (DemoPrReview.swift).
 */
internal fun DemoServer.registerPrReviewHandlers() {
    register("prReviewRequests") { o ->
        val project = o.string("project") ?: return@register
        val prs = if (project == "storefront") {
            DemoWaitingPr.seed.filter { it.number in world.prWaiting }.map { it.listed }
        } else {
            emptyList()
        }
        pushAfter(
            0.5,
            mapOf("t" to "prReviewRequests", "project" to project, "ok" to true, "prs" to prs)
        )
    }
    register("prReview") { o ->
        val pr = waitingPr(o)
        val extra = pr?.let {
            mapOf(
                "pr" to it.details,
                "discussion" to mapOf(
                    "number" to it.number,
                    "title" to it.title,
                    "url" to it.url,
                    "body" to it.body,
                    "notes" to it.notes
                )
            )
        }.orEmpty()
        pushAfter(0.4, prReply("prReview", o, found = pr != null) + extra)
    }
    register("prFiles") { o ->
        val pr = waitingPr(o)
        val extra = pr?.let {
            mapOf("files" to it.wireFiles, "more" to false, "commit" to HEAD_SHA)
        }.orEmpty()
        pushAfter(0.5, prReply("prFiles", o, found = pr != null) + extra)
    }
    register("prSubmitReview") { o ->
        val pr = waitingPr(o)
        val verdict = o.string("verdict").orEmpty()
        val body = o.string("body").orEmpty().trimmingWhitespacesAndNewlines()
        val notes = o.dicts("notes").orEmpty()
        val reply = when {
            pr == null -> prReply("prSubmitReview", o, found = false)

            verdict == "changes" && body.isEmpty() ->
                prReply("prSubmitReview", o, found = false, error = "Say what needs to change.")

            verdict == "comment" && body.isEmpty() && notes.isEmpty() -> prReply(
                "prSubmitReview",
                o,
                found = false,
                error = "Write a comment or leave a note on a line."
            )

            else -> {
                world.prWaiting.remove(pr.number)
                prReply("prSubmitReview", o, found = true) +
                    mapOf("verdict" to verdict)
            }
        }
        pushAfter(0.8, reply)
    }
    register("prReviewers") { o ->
        val extra = if (ownPr(o)) {
            mapOf(
                "reviewers" to mapOf(
                    "requested" to world.prReviewersAsked.toList(),
                    "reviewed" to listOf(mapOf("login" to "samlee", "state" to "commented")),
                    "candidates" to listOf("acme/web", "dana", "priya", "samlee")
                )
            )
        } else {
            emptyMap()
        }
        pushAfter(0.4, prReply("prReviewers", o, found = ownPr(o)) + extra)
    }
    register("prSetReviewers") { o ->
        if (ownPr(o)) {
            val remove = o.strings("remove").orEmpty().toSet()
            val asked = world.prReviewersAsked.filter { it !in remove }.toMutableList()
            for (login in o.strings("add").orEmpty()) if (login !in asked) asked += login
            world.prReviewersAsked = asked
        }
        pushAfter(0.6, prReply("prSetReviewers", o, found = ownPr(o)))
    }
    register("prUpdateBranch") { o ->
        val own = ownPr(o)
        val current = world.prBranchUpdated
        val extra = if (own) {
            mapOf(
                "upToDate" to current,
                "pulled" to if (current) null else demoPulled("storefront")
            )
        } else {
            emptyMap()
        }
        if (own) world.prBranchUpdated = true
        pushAfter(1.2, prReply("prUpdateBranch", o, found = own) + extra)
    }
}

/**
 * What the Mac says of pulling the updated branch: it leaves a folder with uncommitted
 * changes or unpushed commits alone.
 */
private fun DemoServer.demoPulled(project: String): String {
    val repo = world.git[project] ?: return "failed"
    return when {
        repo.files.isNotEmpty() -> "changes"
        repo.ahead > 0 -> "unpushed"
        else -> "here"
    }
}

private fun prReply(verb: String, o: Dict, found: Boolean, error: String = PR_NOT_FOUND): Dict =
    mapOf(
        "t" to verb,
        "project" to o.string("project").orEmpty(),
        "number" to (o.int("number") ?: 0),
        "ok" to found
    ) + if (found) emptyMap() else mapOf("error" to error)

private fun waitingPr(o: Dict): DemoWaitingPr? {
    if (o.string("project") != "storefront") return null
    val number = o.int("number") ?: return null
    return DemoWaitingPr.seed.firstOrNull { it.number == number }
}

private fun ownPr(o: Dict): Boolean = o.string("project") == "storefront" && o.int("number") == 42
