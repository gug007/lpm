/// A long plan cut to how many are done, what the agent is on and the two after it. The
/// desktop's conversation/shortPlan.ts.
struct ShortPlan: Equatable {
    private static let ahead = 3
    /// A live plan with more items than this is cut to what matters now.
    static let from = 6

    let done: Int
    let next: [ConversationTodo]
    /// How many of the rest aren't shown, and whether they all come after those that are.
    let left: Int
    let after: Bool

    init(_ todos: [ConversationTodo]) {
        let rest = todos.filter { $0.state != .done }
        let at = rest.firstIndex { $0.state == .active } ?? 0
        done = todos.count - rest.count
        next = Array(rest[at...].prefix(Self.ahead))
        left = rest.count - next.count
        after = at == 0
    }

    /// "4 more after these · Show All 12"
    func more(of total: Int) -> String {
        (left > 0 ? "\(left) more\(after ? " after these" : "") · " : "") + "Show All \(total)"
    }
}
