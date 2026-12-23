import Foundation

/// A to-do the Mac put in an open tab's prompt box: it stays in To do, with the
/// tab noted on it, until someone reads it there and sends it. The box's draft
/// names it (`ComposerTab.todo`), so sending it from here runs it too.
extension TodoItem {
    /// The tab whose prompt box it waits in, unsent.
    var waitingTab: (project: String, tab: String)? { status == .todo ? tabRef : nil }
}

extension TodosStore {
    /// The prompt that is to-do `id` went out of tab `tab`: it shows Running there,
    /// unless it has been run or ticked off since.
    func noteSent(_ id: String, in tab: String) {
        guard runsInTabs, let todo = items.first(where: { $0.id == id }), todo.status == .todo else { return }
        let cli = model?.terminals.values.joined().first { $0.id == tab }?.cli ?? ""
        run(todo, agent: cli.isEmpty ? todo.agent : cli, tab: tab)
    }
}

extension AppModel {
    /// The open tabs of `project` that run an agent: where a to-do can be sent.
    func agentTabs(_ project: String) -> [TerminalInfo] {
        (terminals[project] ?? []).filter(\.agentRunning)
    }

    /// A tab as the note on a to-do waiting in it names it.
    func todoTabName(_ ref: (project: String, tab: String)) -> String {
        terminals[ref.project]?.first { $0.id == ref.tab }?.label ?? "a tab"
    }
}
