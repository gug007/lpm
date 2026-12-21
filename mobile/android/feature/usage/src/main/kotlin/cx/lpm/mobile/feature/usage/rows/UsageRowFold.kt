package cx.lpm.mobile.feature.usage.rows

import cx.lpm.mobile.core.model.CODEX_MAIN_LOGIN

/** The usage rows with the ones worth a glance on top (iOS `UsageRowFold`). */
data class UsageRowFold(
    val shown: List<UsageRow>,
    /**
     * The other accounts, folded into one line; never just one, which would take the
     * line it saves.
     */
    val folded: List<UsageRow>
)

/**
 * Rows near their limit first, then the accounts new sessions use: [current] of
 * Claude's, [codexCurrent] of Codex's, and the only one of a tool that has no accounts to
 * tell apart. Each group keeps the rows' own order, so a new reading moves a row only when
 * it crosses the limit.
 */
fun foldUsageRows(
    rows: List<UsageRow>,
    current: String,
    codexCurrent: String = CODEX_MAIN_LOGIN
): UsageRowFold {
    val (near, calm) = rows.partition { it.nearLimit }
    val (inUse, rest) = calm.partition { row ->
        row.codexAccount?.let { it == codexCurrent }
            ?: (row.account == null || row.account == current)
    }
    val lead = near + inUse
    if (rest.size < 2 || lead.isEmpty()) return UsageRowFold(lead + rest, emptyList())
    return UsageRowFold(lead, rest)
}
