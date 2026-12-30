import Foundation

/// The agent and place a to-do ran with last, kept on this phone, so the next one
/// starts from them. The desktop's todoRunChoices.ts. An open tab has to be picked
/// each time, so after one it's a new tab again.
enum TodoRunChoice {
    private static let agentKey = "todos.lastAgent"
    private static let placeKey = "todos.lastPlace"

    /// Where a to-do can run, besides a tab that's open.
    static let places: [(id: String, label: String)] = [
        ("here", "New Tab"), ("copy", "Duplicate"), ("worktree", "Worktree"),
    ]

    static func agent(_ defaults: UserDefaults = .standard) -> String { defaults.string(forKey: agentKey) ?? "" }

    static func place(_ defaults: UserDefaults = .standard) -> String {
        places.first { $0.id == defaults.string(forKey: placeKey) }?.id ?? "here"
    }

    static func remember(agent: String, place: String, in defaults: UserDefaults = .standard) {
        defaults.set(agent, forKey: agentKey)
        defaults.set(place, forKey: placeKey)
    }
}
