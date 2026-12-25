import Foundation

/// Continue in …, on a memory session: what its agent is told, and which agent it is.
enum MemoryContinue {
    /// The first message of the agent that picks the work up, in the desktop's words:
    /// the session by name for the lpm-memory skill, and by path for an agent that
    /// doesn't have the skill.
    static func prompt(agent: String, session: MemorySession) -> String {
        let skill = agent == "claude" ? "/lpm-memory" : "$lpm-memory"
        return "\(skill) \(session.name) The work so far is saved in \(session.path). "
            + "Read it, then continue from its Current state and newest timeline entry."
    }

    /// The option the button starts: the one a session of this project last continued
    /// in, else the one the New Tab sheet last started, else the first.
    static func lead(_ tabs: [LaunchpadTab], last: MemoryContinuePicks.Pick?, newTab: String) -> LaunchpadOption? {
        let all = tabs.flatMap(\.options)
        if let last, let again = all.first(where: { $0.id == last.id }) ?? all.first(where: { $0.agent == last.agent }) {
            return again
        }
        return all.first { $0.id == newTab } ?? tabs.first?.primary ?? all.first
    }
}

/// What each project's memory sessions last continued in, kept on this iPhone.
@Observable
final class MemoryContinuePicks {
    struct Pick: Equatable {
        let id: String
        let agent: String
    }

    static let shared = MemoryContinuePicks()

    /// Project to the agent's id, a line break, and the option's.
    private static let key = "memoryContinueLastUsed"
    @ObservationIgnored private let defaults: UserDefaults
    private var picks: [String: String]

    init(_ defaults: UserDefaults = .standard) {
        self.defaults = defaults
        picks = defaults.dictionary(forKey: Self.key) as? [String: String] ?? [:]
    }

    func last(_ project: String) -> Pick? {
        let parts = (picks[project] ?? "").split(separator: "\n", maxSplits: 1).map(String.init)
        return parts.count == 2 ? Pick(id: parts[1], agent: parts[0]) : nil
    }

    func remember(_ option: LaunchpadOption, project: String) {
        picks[project] = "\(option.agent)\n\(option.id)"
        defaults.set(picks, forKey: Self.key)
    }
}
