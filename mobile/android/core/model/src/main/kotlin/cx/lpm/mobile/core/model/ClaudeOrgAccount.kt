package cx.lpm.mobile.core.model

/**
 * Whether using [id] in the project is asked about first. An account already allowed to
 * take turns, or the one the project's sessions run on anyway, is no news.
 */
fun ClaudeAccounts.asksFirst(id: String, project: Project?, parent: Project?): Boolean {
    val picked = account(id) ?: return false
    if (!askOrgAccount || !picked.signedIn || picked.personal || id in switching.allowed) {
        return false
    }
    return inUse(project, parent)?.current != id
}

/** What a row says under an account's name. */
fun ClaudeAccounts.detail(account: ClaudeAccountInfo, usage: String?): String? {
    if (!account.signedIn) return "Not signed in"
    val sameLogin = account.sameAs?.let { "Same login as ${label(it)}" }
    return listOfNotNull(sameLogin, usage).joinToString(" · ").ifEmpty { null }
}
