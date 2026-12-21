package cx.lpm.mobile.core.demo

/** The simulated Mac's Codex accounts: the main login and one added account. */
internal class CodexDemo {
    data class Account(val id: String, val label: String, val email: String, val plan: String)

    val accounts = listOf(
        Account(id = "default", label = "", email = "you@example.com", plan = "Pro"),
        Account(id = "team", label = "Team", email = "you@work.example", plan = "Business")
    )
}

/**
 * Demo handlers for the Codex Account menu: the accounts, and setting a project's choice
 * as the Mac would write it.
 */
internal fun DemoServer.registerCodexAccountHandlers() {
    register("codexAccounts") {
        pushAfter(0.2) { codexAccountsPayload() }
    }
    register("setCodexAccount") { o ->
        val project = o.string("project") ?: return@register
        val p = world.projectIndex(project)?.let { world.projects[it] }
        if (p == null) {
            push(
                mapOf(
                    "t" to "setCodexAccount",
                    "project" to project,
                    "ok" to false,
                    "error" to "That project isn't on this Mac."
                )
            )
            return@register
        }
        val isCopy = p.parentName.isNotEmpty()
        p.codexAccount = o.string("account")?.takeIf { it.isNotEmpty() || isCopy }
        push(mapOf("t" to "setCodexAccount", "project" to project, "ok" to true))
        pushAfter(0.1) { mapOf("t" to "projects-changed") }
    }
}

private fun DemoServer.codexAccountsPayload(): Dict = mapOf(
    "t" to "codexAccounts",
    "ok" to true,
    "accounts" to world.codex.accounts.map { a ->
        buildMap {
            put("id", a.id)
            put("signedIn", true)
            put("email", a.email)
            put("plan", a.plan)
            if (a.label.isNotEmpty()) put("label", a.label)
        }
    }
)
