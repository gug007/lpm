import Foundation

/// Where a turn the reader stopped had got to: its to-dos, the files it had edited
/// and what it was about to do, said under the stop. The desktop's
/// conversation/stopRecap.ts.
struct ConversationStopRecap: Equatable {
    /// To-dos done, of how many.
    struct Todos: Equatable {
        let done, total: Int
    }

    /// The stop.
    let notice: ConversationItem
    /// The prompt the turn answered, which undoing goes back to before.
    let prompt: ConversationItem?
    let todos: Todos?
    /// The to-do it was on, or the first it hadn't started.
    let next: String?
    let changes: ConversationChanges?

    /// The recap of a turn that ends in the reader's stop, when it had done anything
    /// to recap: a to-do list or an edit.
    init?(_ turn: [ConversationItem]) {
        guard let notice = turn.last, case .notice(_, .interrupted?) = notice.kind else { return nil }
        let list = turn.last { !($0.tool?.todos ?? []).isEmpty }?.tool?.todos
        let changes = ConversationChanges(turn[...], least: 1)
        guard list != nil || changes != nil else { return nil }
        self.notice = notice
        prompt = turn.first.flatMap { item in
            if case .prompt = item.kind { return item }
            return nil
        }
        todos = list.map { Todos(done: $0.filter { $0.state == .done }.count, total: $0.count) }
        next = (list?.first { $0.state == .active } ?? list?.first { $0.state == .pending })?.text
        self.changes = changes
    }
}
