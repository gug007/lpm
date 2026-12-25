package cx.lpm.mobile.core.demo

/*
 * Demo answers for the composer's @ menu and the Issues list (iOS `DemoGitIssues`):
 * storefront's open issues, one of them with its comments, and an agent started on one.
 */

private class DemoIssue(
    val number: Int,
    val title: String,
    val author: String,
    val labels: List<String>,
    val branch: String,
    val body: String,
    val comments: List<Pair<String, String>> = emptyList()
) {
    private val url get() = "https://github.com/example/storefront/issues/$number"

    val row: Dict
        get() = mapOf(
            "number" to number,
            "title" to title,
            "url" to url,
            "author" to author,
            "labels" to labels,
            "branch" to branch
        )

    /** Laid out as issues.rs lays one out for the message and the prompt. */
    val text: Dict
        get() {
            val said = comments.joinToString("\n") { (author, body) -> "- $author: $body" }
            val thread = if (said.isEmpty()) body else "$body\n\nComments:\n$said"
            return mapOf(
                "number" to number,
                "title" to title,
                "url" to url,
                "mention" to
                    "Issue #$number:\n```\n#$number $title\n$url\n\n$thread\n```\n",
                "prompt" to "Work on issue #$number: $title\n$url\n\n$thread"
            )
        }
}

internal fun DemoServer.registerGitIssueHandlers() {
    register("gitIssues") { o ->
        val project = o.string("project") ?: return@register
        val issues = if (project == "storefront") demoIssues else emptyList()
        pushAfter(
            0.4,
            mapOf(
                "t" to "gitIssues",
                "project" to project,
                "ok" to true,
                "issues" to issues.map { it.row }
            )
        )
    }
    register("gitIssue") { o ->
        val project = o.string("project") ?: return@register
        val number = o.int("number") ?: 0
        val reply = mapOf(
            "t" to "gitIssue",
            "project" to project,
            "number" to number,
            "reqId" to o["reqId"]
        )
        val issue = demoIssues.firstOrNull { project == "storefront" && it.number == number }
        val result = if (issue != null) {
            mapOf("ok" to true, "issue" to issue.text)
        } else {
            mapOf("ok" to false, "error" to "There's no issue #$number in this repository.")
        }
        pushAfter(0.5, reply + result)
    }
    register("startFromIssue") { o ->
        val project = o.string("project") ?: return@register
        val number = o.int("number") ?: 0
        val reply = mapOf("t" to "startFromIssue", "number" to number, "reqId" to o["reqId"])
        val issue = demoIssues.firstOrNull { project == "storefront" && it.number == number }
        if (issue == null) {
            pushAfter(
                0.5,
                reply + mapOf(
                    "ok" to false,
                    "error" to "There's no issue #$number in this repository."
                )
            )
            return@register
        }
        val from = o.string("from").orEmpty().trim()
        val known = world.git[project]?.branches.orEmpty()
            .map { if (it.remote.isEmpty()) it.name else "${it.remote}/${it.name}" }
        if (from.isNotEmpty() && from !in known) {
            pushAfter(
                0.5,
                reply + mapOf(
                    "ok" to false,
                    "error" to "This project has no branch called $from."
                )
            )
            return@register
        }
        after(0.7) {
            val target = if (o.string("where") == "here") {
                project
            } else {
                issueWorktree(
                    project,
                    issue,
                    closes = o.bool("closeIssue") != false,
                    url = o.string("url").orEmpty()
                )
            }
            demoOpenTab(o, target)
            push(world.terminalsPayload(target))
            push(reply + mapOf("ok" to true, "project" to target))
        }
    }
}

/**
 * A worktree of [project] on the issue's own branch, named after the issue with its link
 * in the About, and linked to it when its pull request is to close it.
 */
private fun DemoServer.issueWorktree(
    project: String,
    issue: DemoIssue,
    closes: Boolean,
    url: String
): String {
    val copy = duplicateName(project, "")
    createDuplicate(
        source = project,
        copyName = copy,
        label = issueLabel(issue),
        about = url,
        excludeUncommitted = true,
        pullLatest = true,
        groupName = null,
        runCmd = ""
    )
    world.projectIndex(copy)?.let { world.projects[it].worktree = true }
    world.git[copy]?.let { repo ->
        repo.branch = issue.branch
        repo.ahead = 0
        if (closes) repo.issueByBranch = repo.issueByBranch + (issue.branch to issue.number)
    }
    push(mapOf("t" to "projects-changed"))
    return copy
}

private fun DemoServer.issueLabel(issue: DemoIssue): String {
    val label = "#${issue.number} ${issue.title}"
    val taken = world.projects.map { it.label }
    if (label !in taken) return label
    return generateSequence(2) { it + 1 }.map { "$label $it" }.first { it !in taken }
}

private val demoIssues = listOf(
    DemoIssue(
        number = 45,
        title = "Cart badge keeps the old count after checkout",
        author = "priyan",
        labels = listOf("bug"),
        branch = "45-cart-badge-keeps-the-old-count-after-checkout",
        body = "Pay for an order, then go back to the shop. The badge still shows the items " +
            "that were bought until the page reloads.",
        comments = listOf(
            "samlee" to "The badge reads the cart once, in components/CartBadge.tsx."
        )
    ),
    DemoIssue(
        number = 38,
        title = "Split checkout into two steps",
        author = "samlee",
        labels = listOf("checkout"),
        branch = "38-split-checkout-into-two-steps",
        body = "One long form loses people. Ask for the address first, then the payment."
    ),
    DemoIssue(
        number = 31,
        title = "Show delivery dates on the product page",
        author = "priyan",
        labels = listOf("feature"),
        branch = "31-show-delivery-dates-on-the-product-page",
        body = "Support gets asked when an order will arrive. The product page can say it " +
            "before someone buys."
    )
)
