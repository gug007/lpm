package cx.lpm.mobile.core.model

import java.text.Collator
import kotlin.math.roundToLong

/** One card on the Usage screen: a tool's reading with its heading resolved. */
data class UsageCard(
    val key: String,
    val data: ProviderLimits,
    val title: String,
    val subtitle: String?,
    /** The account the card reads ("default" for the main login). */
    val account: String = CLAUDE_MAIN_LOGIN,
    /** The earlier account this one shares a login with, which speaks for it. */
    val sameAsTitle: String? = null,
    val email: String? = null,
    /** The account's plan, where its reading doesn't say it. */
    val plan: String? = null
) {
    val id: String get() = key
}

/**
 * An account's card title: its name on the Mac, or its id. The main login goes by the
 * tool's name while it has none and no other account is listed.
 */
private fun usageTitle(id: String, tool: String, accounts: List<UsageAccount>): String {
    accounts.firstOrNull { it.id == id }?.name?.let { return it }
    return when {
        id != CLAUDE_MAIN_LOGIN -> id
        accounts.any { it.id != CLAUDE_MAIN_LOGIN } -> MAIN_LOGIN_NAME
        tool == "codex" -> "Codex"
        else -> "Claude"
    }
}

/**
 * The Claude cards, one per account, ordered by title then key so the list does not
 * reshuffle between snapshots. Empty while Claude reporting is off on the Mac — no
 * window ever arrives then, and the screen turns that into its own panel. As on the
 * desktop, an account is titled by the name it was given on the Mac (its id until the
 * accounts arrive) over its signed-in email, or over its id when no email is known.
 */
fun claudeCards(snapshot: LimitsSnapshot, accounts: List<ClaudeAccountInfo>): List<UsageCard> =
    if (snapshot.claudeEnabled) usageCards(snapshot, "claude", accounts) else emptyList()

/**
 * The Codex cards, likewise. An account that was removed on the Mac is left out once the
 * accounts have arrived.
 */
fun codexCards(snapshot: LimitsSnapshot, accounts: CodexAccounts?): List<UsageCard> {
    val known = accounts?.accounts.orEmpty()
    return usageCards(snapshot, "codex", known).filter { card ->
        accounts == null || card.account == CODEX_MAIN_LOGIN ||
            known.any { it.id == card.account }
    }
}

private fun usageCards(
    snapshot: LimitsSnapshot,
    tool: String,
    accounts: List<UsageAccount>
): List<UsageCard> {
    val collator = Collator.getInstance()
    return snapshot.entries
        .filter { it.value.provider == tool }
        .map { (key, data) ->
            val id = data.accountId?.ifEmpty { null } ?: CLAUDE_MAIN_LOGIN
            val account = accounts.firstOrNull { it.id == id }
            val email = account?.email?.ifEmpty { null }
            val also = accounts.filter { it.sameAs == id }
                .map { usageTitle(it.id, tool, accounts) }
            val withAlso = { text: String? ->
                if (also.isEmpty()) {
                    text
                } else {
                    listOfNotNull(text, "also on ${also.joinToString(", ")}").joinToString(" · ")
                }
            }
            val sameAsTitle = account?.sameAs?.let { usageTitle(it, tool, accounts) }
            val named = id != CLAUDE_MAIN_LOGIN && account?.name != null
            UsageCard(
                key,
                data,
                title = usageTitle(id, tool, accounts),
                subtitle = withAlso(email ?: if (named) id else null),
                account = id,
                sameAsTitle = sameAsTitle,
                email = email,
                plan = account?.planLabel
            )
        }
        .sortedWith { lhs, rhs ->
            collator.compare(lhs.title, rhs.title).takeIf { it != 0 }
                ?: collator.compare(lhs.key, rhs.key)
        }
}

fun claudeUsageLine(snapshot: LimitsSnapshot?, account: String, now: Double): String? =
    usageLine(snapshot?.entries?.get(limitsKey("claude", account)), now)

fun codexUsageLine(snapshot: LimitsSnapshot?, account: String, now: Double): String? =
    usageLine(snapshot?.entries?.get(limitsKey("codex", account)), now)

/**
 * An account's 5-hour and weekly use as one line ("5h 72% · 7d 41%"), the desktop
 * menu's meters in words. Windows that have already turned over are left out. Null
 * when there is no current reading. `now` is unix millis.
 */
internal fun usageLine(data: ProviderLimits?, now: Double): String? {
    data ?: return null
    val parts = listOf("5h" to data.fiveHour, "7d" to data.weekly).mapNotNull { (label, win) ->
        if (win == null || !win.usedPercent.isFinite()) return@mapNotNull null
        if (win.resetsAt > 0 && win.resetsAt * 1000.0 <= now) return@mapNotNull null
        "$label ${win.usedPercent.roundToLong()}%"
    }
    return parts.ifEmpty { null }?.joinToString(" · ")
}
