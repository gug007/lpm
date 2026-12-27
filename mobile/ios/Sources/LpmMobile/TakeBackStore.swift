import Foundation

/// How taking a message out of Claude Code's queue went (PROTOCOL.md, Taking back a
/// message Claude hasn't read).
enum QueuedTaken: String {
    case taken
    /// Claude has it already.
    case read
    /// It waits together with messages the phone doesn't know, which can't be told apart.
    case mixed
    /// Something else is on Claude's screen where its queue would come back.
    case covered

    /// Why the message stayed; nil once it's taken.
    var why: TakeBackStore.Stayed.Words? {
        switch self {
        case .taken: nil
        case .read: ("Claude has already read that message", "Send another one to add to it.")
        case .mixed: (Self.failed, "It waits together with messages sent from somewhere else. Press ↑ in the terminal to change them.")
        case .covered: (Self.failed, "Something else is open in Claude's terminal. Your message is still waiting.")
        }
    }

    static let failed = "Couldn't take the message back"
}

/// The messages on their way back from Claude's queue, at most one a tab.
@Observable @MainActor final class TakeBackStore {
    /// A message that stayed in the queue, said over its tab's composer.
    struct Stayed: Equatable, Identifiable {
        typealias Words = (title: String, detail: String)
        let id = UUID()
        let terminal: String
        let title: String
        let detail: String
    }

    /// The tabs one is on its way back in.
    private(set) var taking: Set<String> = []
    private(set) var stayed: Stayed?
    @ObservationIgnored let requests = MacRequests<QueuedTaken>(timeout: .seconds(20))

    func begin(_ terminal: String) -> Bool { taking.insert(terminal).inserted }

    func end(_ terminal: String, why: Stayed.Words?) {
        taking.remove(terminal)
        if let why { stayed = Stayed(terminal: terminal, title: why.title, detail: why.detail) }
    }

    func reset() {
        requests.failAll()
        taking = []
        stayed = nil
    }
}
