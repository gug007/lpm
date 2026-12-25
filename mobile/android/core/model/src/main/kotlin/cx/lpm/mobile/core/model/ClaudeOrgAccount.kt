package cx.lpm.mobile.core.model

/** An organization's account that isn't allowed to take turns yet. */
fun ClaudeAccounts.needsAllowing(account: ClaudeAccountInfo): Boolean =
    account.signedIn && !account.personal && account.id !in switching.allowed

/**
 * The accounts among [ids] to ask about before they take turns: not confirmed as the
 * person's own yet or, where the phone can allow one, an organization's.
 */
fun ClaudeAccounts.toConfirm(ids: List<String>, canAllow: Boolean): List<ClaudeAccountInfo> =
    ids.mapNotNull(::account).filter {
        it.signedIn && (!it.confirmed || (canAllow && needsAllowing(it)))
    }

/**
 * Whether using [id] in the project is asked about first. An account already allowed to
 * take turns, or the one the project's sessions run on anyway, is no news.
 */
fun ClaudeAccounts.asksFirst(id: String, project: Project?, parent: Project?): Boolean {
    val picked = account(id) ?: return false
    if (!askOrgAccount || !needsAllowing(picked)) return false
    return inUse(project, parent)?.current != id
}

/** What a row says under an account's name. */
fun ClaudeAccounts.detail(account: ClaudeAccountInfo, usage: String?): String? =
    account.detail(usage, ::label)
