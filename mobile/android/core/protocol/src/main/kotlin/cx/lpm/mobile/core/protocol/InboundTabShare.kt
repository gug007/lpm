package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.TabShare

/** The tabs the Mac shares, and the answers to the phone's changes to them. */
sealed interface TabShareInbound : Inbound {
    /** The shares, as a reply to `tabShares` or after any change. */
    data class Shares(val shares: List<TabShare>) : TabShareInbound

    /** The answer to `shareTab` or `shareEdit`: every share, or why not. */
    data class Changed(val shares: List<TabShare>?, val error: String?) : TabShareInbound

    /** A guest typing in a shared tab, at most every 2 seconds each. */
    data class Typed(val guest: String) : TabShareInbound
}

internal val tabShareParsers = parsers {
    put("tabShares") { o -> TabShareInbound.Shares(TabShare.list(o["shares"])) }
    for (verb in listOf("shareTab", "shareEdit")) {
        put(verb) { o ->
            TabShareInbound.Changed(
                shares = if (o.ok) TabShare.list(o["shares"]) else null,
                error = o.failure("The Mac couldn't change the share.")
            )
        }
    }
    put("shareTyped") { o -> TabShareInbound.Typed(o.str("guest")) }
}
