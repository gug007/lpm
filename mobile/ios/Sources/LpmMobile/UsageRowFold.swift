/// The usage rows with the ones worth a glance on top.
struct UsageRowFold {
    let shown: [UsageRow]
    /// The other accounts, folded into one line; never just one, which would take
    /// the line it saves.
    let folded: [UsageRow]
}

/// Rows near their limit first, then the accounts new sessions use: `current` of
/// Claude's, `codexCurrent` of Codex's, and the only one of a tool that has no
/// accounts to tell apart. Each
/// group keeps the rows' own order, so a new reading moves a row only when it
/// crosses the limit.
func foldUsageRows(_ rows: [UsageRow], current: String, codexCurrent: String = codexMainLogin) -> UsageRowFold {
    let roomy = rows.filter { !$0.nearLimit }
    func inUse(_ row: UsageRow) -> Bool {
        if let codex = row.codexAccount { return codex == codexCurrent }
        return row.account == nil || row.account == current
    }
    let lead = rows.filter(\.nearLimit) + roomy.filter(inUse)
    let rest = roomy.filter { !inUse($0) }
    guard rest.count > 1, !lead.isEmpty else { return UsageRowFold(shown: lead + rest, folded: []) }
    return UsageRowFold(shown: lead, folded: rest)
}
