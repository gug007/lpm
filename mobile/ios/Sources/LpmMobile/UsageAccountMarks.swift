import Foundation

/// The tags of the usage rows: whether new sessions use a row's account, or it's in
/// the pool they can switch to. `codex` is the Codex account they use, nil for an SSH
/// project. As on the desktop, a tool's lone account needs no tag to tell it apart.
struct UsageAccountMarks {
    private let claude: ClaudeInUse?
    private let codex: String?
    private let claudeTagged: Bool
    private let codexTagged: Bool

    init(rows: [UsageRow], claude: ClaudeInUse?, codex: String?) {
        self.claude = claude
        self.codex = codex
        claudeTagged = rows.filter { $0.account != nil }.count >= 2
        codexTagged = rows.filter { $0.codexAccount != nil }.count >= 2
    }

    func of(_ row: UsageRow) -> UsageAccountMark? {
        if let account = row.codexAccount {
            return codexTagged && account == codex ? .current : nil
        }
        guard claudeTagged, let claude, let account = row.account else { return nil }
        if account == claude.current { return .current }
        return claude.standby.contains(account) ? .standby : nil
    }
}
