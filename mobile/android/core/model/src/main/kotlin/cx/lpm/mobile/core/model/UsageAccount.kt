package cx.lpm.mobile.core.model

/** An account as the usage rows and cards tell it apart from its tool's others. */
interface UsageAccount {
    val id: String

    /** The name given on the Mac. */
    val name: String?
    val signedIn: Boolean
    val email: String

    /** The earlier account it shares a login with, whose card shows its usage. */
    val sameAs: String?

    /** Its plan, where the readings don't say it: Claude's name only a model. */
    val planLabel: String? get() = null
}

/** What a menu row says under the account's name; [label] names another account. */
internal fun UsageAccount.detail(usage: String?, label: (String) -> String): String? {
    if (!signedIn) return "Not signed in"
    val sameLogin = sameAs?.let { "Same login as ${label(it)}" }
    return listOfNotNull(sameLogin, usage).joinToString(" · ").ifEmpty { null }
}

/** Where the Mac files an account's usage reading: Codex's main login goes by the tool alone. */
fun limitsKey(provider: String, account: String): String =
    if (provider == "codex" && account == CODEX_MAIN_LOGIN) provider else "$provider:$account"
