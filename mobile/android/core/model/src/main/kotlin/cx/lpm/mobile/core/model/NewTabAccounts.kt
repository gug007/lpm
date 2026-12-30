package cx.lpm.mobile.core.model

/**
 * The accounts an agent's new tab can start on (iOS `NewTabAccounts`), once there is more
 * than one, as the desktop's launchpad offers them.
 */
data class NewTabAccounts(
    val tool: String,
    /** The one the project's new sessions use. */
    val own: String,
    val choices: List<Choice>
) {
    data class Choice(
        val id: String,
        val label: String,
        val detail: String?,
        val limit: AccountLimit?,
        val signedIn: Boolean
    )

    /** The pick as the Mac has the accounts now: one gone or signed out since is the project's. */
    fun current(picked: SessionAccount?): String = picked?.takeIf { it.tool == tool }?.id
        ?.takeIf { id -> choices.any { it.id == id && it.signedIn } } ?: own

    /** What the launch says: nothing for the project's own account. */
    fun launch(picked: SessionAccount?): SessionAccount? =
        current(picked).takeIf { it != own }?.let { SessionAccount(tool, it) }

    fun label(id: String): String = choices.firstOrNull { it.id == id }?.label.orEmpty()

    companion object {
        /**
         * Null for an agent without accounts, with one account alone, and for an SSH project,
         * whose agents run under its host's login.
         */
        fun of(
            agent: String,
            project: Project,
            parent: Project?,
            claude: ClaudeAccounts?,
            codex: CodexAccounts?,
            snapshot: LimitsSnapshot?,
            now: Double
        ): NewTabAccounts? = when (agent) {
            "claude" -> claude?.takeIf { it.hasAdded }?.let { accounts ->
                accounts.inUse(project, parent)?.current?.let {
                    offered(agent, it, accounts.accounts, accounts::label, snapshot, now)
                }
            }

            "codex" -> codex?.takeIf { it.hasAdded }?.let { accounts ->
                accounts.inUse(project, parent)?.let {
                    offered(agent, it, accounts.accounts, accounts::label, snapshot, now)
                }
            }

            else -> null
        }

        private fun offered(
            tool: String,
            own: String,
            accounts: List<UsageAccount>,
            label: (String) -> String,
            snapshot: LimitsSnapshot?,
            now: Double
        ): NewTabAccounts {
            val limits = accountLimits(snapshot, tool, accounts, now)
            val choices = accounts.map { a ->
                val usage = usageLine(snapshot?.entries?.get(limitsKey(tool, a.id)), now)
                Choice(a.id, label(a.id), a.detail(usage, label), limits[a.id], a.signedIn)
            }
            return NewTabAccounts(tool, own, choices)
        }
    }
}
