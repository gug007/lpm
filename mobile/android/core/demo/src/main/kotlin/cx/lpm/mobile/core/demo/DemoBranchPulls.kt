package cx.lpm.mobile.core.demo

import cx.lpm.mobile.core.model.pullRequestNumber

/**
 * Demo answers for the Switch Branch sheet's pull requests: storefront's open one, the
 * merged one behind fix/cart-badge, and any opened from the phone.
 */
internal fun DemoServer.registerBranchPullsHandlers() {
    register("gitBranchPulls") { o ->
        val project = o.string("project") ?: return@register
        pushAfter(0.5) {
            mapOf(
                "t" to "gitBranchPulls",
                "project" to project,
                "ok" to true,
                "pulls" to demoBranchPulls(project)
            )
        }
    }
}

private fun DemoServer.demoBranchPulls(project: String): List<Dict> {
    val merged = project in world.ciMerged
    val created = world.ciCreated[project]
    val pulls = mutableListOf<Dict>()
    created?.let {
        pulls += pull(pullRequestNumber(it.url) ?: 42, it.branch, it.title, it.url, merged)
    }
    if (project == "storefront") {
        val own = "https://github.com/example/storefront/pull"
        pulls += pull(
            number = 42,
            branch = "feat/checkout-redesign",
            title = "Two-step checkout flow",
            url = "$own/42",
            merged = merged && created == null
        )
        pulls += pull(408, "fix/cart-badge", "Fix cart badge count", "$own/408", merged = true)
    }
    return pulls
}

private fun pull(number: Int, branch: String, title: String, url: String, merged: Boolean): Dict =
    mapOf(
        "branch" to branch,
        "number" to number,
        "url" to url,
        "title" to title,
        "isDraft" to false,
        "state" to (if (merged) "MERGED" else "OPEN"),
        "others" to emptyList<Int>()
    )

/** The checked-out branch's commits are on origin now. */
internal fun DemoWorld.GitRepo.markPushed() {
    pushedByBranch += branch to (pushedByBranch[branch] ?: 0) + ahead
    ahead = 0
    hasUpstream = true
    aheadByBranch += branch to 0
}
