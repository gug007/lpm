package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/** The main login's account id, as the Mac names it. */
const val CODEX_MAIN_LOGIN = "default"

/**
 * One Codex login the Mac knows: the main login first, then each account added in the
 * Mac's Settings › Accounts & usage › Codex.
 */
data class CodexAccountInfo(
    override val id: String,
    override val name: String?,
    override val signedIn: Boolean,
    override val email: String,
    override val sameAs: String? = null
) : UsageAccount {
    companion object {
        fun parse(o: JsonObject): CodexAccountInfo = CodexAccountInfo(
            id = o.string("id").orEmpty(),
            name = o.string("label")?.ifEmpty { null },
            signedIn = o.bool("signedIn") ?: false,
            email = o.string("email").orEmpty(),
            sameAs = o.string("sameAs")?.ifEmpty { null }
        )
    }
}

/** The `codexAccounts` reply. */
data class CodexAccounts(val accounts: List<CodexAccountInfo>) {
    /** The menu appears once an account beyond the main login is added, as on the desktop. */
    val hasAdded: Boolean get() = accounts.any { it.id != CODEX_MAIN_LOGIN }

    /** An id's name; "" is the main login, as a project's YAML writes it. */
    fun label(id: String): String {
        if (id.isEmpty() || id == CODEX_MAIN_LOGIN) {
            return accounts.firstOrNull { it.id == CODEX_MAIN_LOGIN }?.name ?: MAIN_LOGIN_NAME
        }
        return accounts.firstOrNull { it.id == id }?.name ?: "Removed account"
    }

    /**
     * Whether a project's own account is gone from the Mac, so its sessions start on the
     * main login.
     */
    fun isRemoved(id: String?): Boolean = !id.isNullOrEmpty() && accounts.none { it.id == id }

    /** What a row says under an account's name. */
    fun detail(account: CodexAccountInfo, usage: String?): String? = account.detail(usage, ::label)

    /**
     * The account a project's new sessions use: its own choice, else its parent's, else
     * the main login, which also stands in for a removed one. Null for an SSH project,
     * whose agents run under the far host's login.
     */
    fun inUse(project: Project, parent: Project?): String? {
        if (project.isRemote) return null
        val chosen = project.codexAccount ?: parent?.codexAccount
        return accounts.firstOrNull { it.id == chosen }?.id ?: CODEX_MAIN_LOGIN
    }

    companion object {
        fun parse(o: JsonObject): CodexAccounts =
            CodexAccounts(o.list("accounts", CodexAccountInfo::parse))
    }
}
