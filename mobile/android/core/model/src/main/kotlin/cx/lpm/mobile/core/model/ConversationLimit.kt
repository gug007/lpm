package cx.lpm.mobile.core.model

/**
 * Where a Claude tab stopped at a usage limit can carry its conversation on, as the
 * error card offers it: Continue on [offer], the account offered first (null when none
 * has room), or another of the Mac's accounts.
 */
data class ConversationLimitMove(val term: TerminalInfo, val offer: Offer?) {
    data class Offer(val account: String, val label: String)
}

/**
 * A failed request that reads as a usage limit, and the account to carry it on, as the
 * desktop's error card picks it (iOS `ConversationLimit`).
 */
object ConversationLimit {
    private val words = Regex(
        """\bhit your\b[^\n]*\blimit\b|\busage limit\b|""" +
            """\b(?:5-hour|weekly|session|opus|sonnet|haiku|fable) limit reached\b""",
        RegexOption.IGNORE_CASE
    )

    /** "You've hit your weekly limit · resets 5am (Asia/Yerevan)". */
    fun reads(text: String): Boolean = words.containsMatchIn(text)

    /** The conversation ends on an error that reads as a usage limit. */
    fun endsOnLimit(items: List<ConversationItem>): Boolean {
        val notice = items.lastOrNull()?.kind as? ConversationItem.Kind.Notice ?: return false
        return notice.notice == ConversationNoticeKind.Error && reads(notice.text)
    }

    /**
     * Null unless the Mac moves tabs ([canSwitch]), this tab can move and the Mac has an
     * account beyond the main login. The account the Mac's limit stop offers comes first,
     * else the one [pick] finds.
     */
    fun move(
        term: TerminalInfo,
        canSwitch: Boolean,
        accounts: ClaudeAccounts?,
        snapshot: LimitsSnapshot?,
        now: Double
    ): ConversationLimitMove? {
        if (!canSwitch || !term.canSwitchAccount || accounts == null || !accounts.hasAdded) {
            return null
        }
        val stopped = term.limitStop?.takeIf { it.kind == "limit" }?.offer
        val offer = if (stopped != null) {
            ConversationLimitMove.Offer(stopped.account, stopped.label)
        } else {
            pick(accounts.accounts, term.claudeAccount, snapshot, now)
                ?.let { ConversationLimitMove.Offer(it.id, it.label) }
        }
        return ConversationLimitMove(term, offer)
    }

    /**
     * The signed-in account other than [current] with the most room: the lowest worst
     * live window among those under 100%, else the first with no reading, in the Mac's
     * order. A window past its reset doesn't count. [now] is unix millis.
     */
    fun pick(
        accounts: List<ClaudeAccountInfo>,
        current: String?,
        snapshot: LimitsSnapshot?,
        now: Double
    ): ClaudeAccountInfo? {
        val read = mutableListOf<Pair<ClaudeAccountInfo, Double>>()
        val unread = mutableListOf<ClaudeAccountInfo>()
        for (account in accounts) {
            if (account.id == current || !account.signedIn) continue
            val entry = snapshot?.entries?.get(limitsKey("claude", account.id))
            val worst = listOfNotNull(entry?.fiveHour, entry?.weekly)
                .filter {
                    it.usedPercent.isFinite() &&
                        !(it.resetsAt > 0 && it.resetsAt * 1000.0 <= now)
                }
                .maxOfOrNull { it.usedPercent }
            when {
                worst == null -> unread += account
                worst < 100 -> read += account to worst
            }
        }
        return read.minByOrNull { it.second }?.first ?: unread.firstOrNull()
    }
}
