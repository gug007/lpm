import Foundation

/// Where a Claude tab stopped at a usage limit can carry its conversation on, as the
/// error card offers it: Continue on `offer`, or another of `accounts`.
struct ConversationLimitMove {
    struct Offer: Equatable {
        let account: String
        let label: String
    }

    let term: TerminalInfo
    let accounts: ClaudeAccounts
    /// The account offered first; nil when none has room.
    let offer: Offer?
}

/// A failed request that reads as a usage limit, and the account to carry it on, as
/// the desktop's error card picks it.
enum ConversationLimit {
    private static let words = try! NSRegularExpression(
        pattern: #"\bhit your\b[^\n]*\blimit\b|\busage limit\b|\b(?:5-hour|weekly|session|opus|sonnet|haiku|fable) limit reached\b"#,
        options: .caseInsensitive)

    /// "You've hit your weekly limit · resets 5am (Asia/Yerevan)".
    static func reads(_ text: String) -> Bool {
        words.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil
    }

    /// The conversation ends on an error that reads as a usage limit.
    static func endsOnLimit(_ items: [ConversationItem]) -> Bool {
        guard case .notice(let text, .error?)? = items.last?.kind else { return false }
        return reads(text)
    }

    /// Nil unless the Mac moves tabs (`canSwitch`), this tab can move and the Mac has
    /// an account beyond the main login. The account the Mac's limit stop offers comes
    /// first, else the one `pick` finds.
    static func move(_ term: TerminalInfo, canSwitch: Bool, accounts: ClaudeAccounts?,
                     snapshot: LimitsSnapshot?, now: Double) -> ConversationLimitMove? {
        guard canSwitch, term.canSwitchAccount, let accounts, accounts.hasAdded else { return nil }
        let offer: ConversationLimitMove.Offer?
        if let stop = term.limitStop, stop.kind == "limit", let offered = stop.offer {
            offer = .init(account: offered.account, label: offered.label)
        } else {
            offer = pick(accounts.accounts, current: term.claudeAccount, snapshot: snapshot, now: now)
                .map { .init(account: $0.id, label: $0.label) }
        }
        return ConversationLimitMove(term: term, accounts: accounts, offer: offer)
    }

    /// The signed-in account other than `current` with the most room: the lowest worst
    /// live window among those under 100%, else the first with no reading, in the Mac's
    /// order. A window past its reset doesn't count. `now` is unix millis.
    static func pick(_ accounts: [ClaudeAccountInfo], current: String?, snapshot: LimitsSnapshot?,
                     now: Double) -> ClaudeAccountInfo? {
        var read: [(account: ClaudeAccountInfo, worst: Double)] = []
        var unread: [ClaudeAccountInfo] = []
        for account in accounts where account.id != current && account.signedIn {
            let entry = snapshot?.entries[limitsKey("claude", account: account.id)]
            let used = [entry?.fiveHour, entry?.weekly].compactMap { window -> Double? in
                guard let window, window.usedPercent.isFinite,
                      !(window.resetsAt > 0 && Double(window.resetsAt) * 1000 <= now) else { return nil }
                return window.usedPercent
            }
            if let worst = used.max() {
                if worst < 100 { read.append((account, worst)) }
            } else {
                unread.append(account)
            }
        }
        return read.min { $0.worst < $1.worst }?.account ?? unread.first
    }
}

extension AppModel {
    /// Where a conversation's tab can carry on after a usage limit.
    func limitMove(_ source: AnswerSource) -> ConversationLimitMove? {
        guard let term = terminals[source.project]?.first(where: { $0.id == source.terminal }) else { return nil }
        return ConversationLimit.move(term, canSwitch: canSwitchTabAccounts, accounts: claudeAccounts,
                                      snapshot: usage.snapshot, now: Date().timeIntervalSince1970 * 1000)
    }

    /// The conversation ends, its agent idle, on a usage limit's error card that offers
    /// an account, so the limit bar would only say it again.
    func limitCardOffersMove(_ source: AnswerSource) -> Bool {
        let state = agentRow(terminal: source.terminal, project: source.project)?.state
        guard state != .working, state != .needsYou,
              ConversationLimit.endsOnLimit(conversations.list(source.terminal).items) else { return false }
        return limitMove(source)?.offer != nil
    }

    /// An error card that reads as a usage limit: the accounts it offers, and their
    /// usage, when nothing has read them yet.
    func readLimitAccounts() {
        guard canSwitchTabAccounts, claudeAccounts == nil || usage.snapshot == nil else { return }
        loadClaudeAccounts()
    }
}
