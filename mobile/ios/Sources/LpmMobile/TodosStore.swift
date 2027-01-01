import Foundation

/// The Mac's to-dos, reached as `model.todos`: one list for all its projects,
/// kept in step as the desktop or any phone changes it. Every change is
/// answered with the whole list.
@Observable @MainActor
final class TodosStore {
    @ObservationIgnored weak var model: AppModel?
    private var client: LpmClient? { model?.client }

    /// The Mac's list as it last said it.
    private var listed: [TodoItem] = []
    /// Deleted here and waiting on Undo: the Mac hasn't heard yet.
    var removing: [TodoItem] = []
    @ObservationIgnored let removal = UndoWindow()
    var items: [TodoItem] {
        guard !removing.isEmpty else { return listed }
        let gone = Set(removing.map(\.id))
        return listed.filter { !gone.contains($0.id) }
    }
    var loaded = false
    var error: String?
    /// The Mac answered without to-dos. Until one answers nothing says so, and the
    /// answer outlives a dropped link, so the To-dos tab doesn't come and go with it.
    private(set) var unsupported = false
    /// What the runs of the ones to review left, by to-do, each read as it's opened.
    private(set) var results: [String: TodoResult] = [:]
    @ObservationIgnored private var rev = -1

    var available: Bool { client?.hostFeatures.contains(LpmClient.todosFeature) == true }

    /// Whether a to-do can wait for a day; an older Mac would drop it unsaid.
    var takesDays: Bool { client?.hostFeatures.contains(LpmClient.todosNextOnFeature) == true }

    /// Whether a to-do sent to a tab's agent from the phone can show Running on that tab.
    var runsInTabs: Bool { client?.hostFeatures.contains(LpmClient.todoRunInTabFeature) == true }

    /// Whether the Mac can put a to-do in a tab that's open; an older one would
    /// take the tab for one the phone had already sent it to.
    var sendsToOpenTabs: Bool { client?.hostFeatures.contains(LpmClient.todoRunOpenTabFeature) == true }

    /// Whether the Mac tells what a run left.
    var tellsResults: Bool { client?.hostFeatures.contains(LpmClient.todoResultFeature) == true }

    var openCount: Int { TodoListing.openCount(items) }

    func noteReady(features: Set<String>) {
        unsupported = !features.contains(LpmClient.todosFeature)
        guard features.contains(LpmClient.todosFeature) else {
            listed = []
            loaded = false
            return
        }
        client?.requestTodos()
    }

    func load() {
        guard available else { return }
        client?.requestTodos()
    }

    /// Only a newer list is taken: a change's reply and its push carry the same one.
    func apply(rev: Int, items list: [TodoItem], error failure: String?) {
        if rev > self.rev {
            self.rev = rev
            keepResults(for: list)
            listed = list
            loaded = true
        }
        if let failure {
            error = failure
            Haptics.error()
        }
    }

    /// Another run of a to-do leaves its own result, so the last one's goes.
    private func keepResults(for list: [TodoItem]) {
        guard !results.isEmpty else { return }
        let ended = Dictionary(listed.map { ($0.id, $0.endedAt) }, uniquingKeysWith: { first, _ in first })
        let same = Set(list.filter { $0.status == .review && $0.endedAt == ended[$0.id] }.map(\.id))
        results = results.filter { same.contains($0.key) }
    }

    func loadResult(_ todo: TodoItem) {
        guard tellsResults, todo.status == .review else { return }
        client?.todoResult(id: todo.id)
    }

    func apply(_ result: TodoResult) {
        results[result.id] = result
    }

    /// Where a to-do's Open Tab goes: as the Mac last said, once it has, or its own tab.
    func openTab(of todo: TodoItem) -> (project: String, tab: String)? {
        guard todo.status == .review, let result = results[todo.id] else { return todo.tabRef }
        return result.tabRef
    }

    /// `nextOn` is the day it waits for, "" for any day.
    func add(project: String, text: String, nextOn: String, pictures: [NoteAttachment] = []) {
        error = nil
        client?.todoAdd(project: project, text: text, nextOn: nextOn, pictures: pictures)
    }

    func setProject(_ todo: TodoItem, _ project: String) {
        error = nil
        client?.todoUpdate(id: todo.id, project: project)
    }

    func setNextOn(_ todo: TodoItem, _ day: String) {
        error = nil
        client?.todoUpdate(id: todo.id, nextOn: day)
    }

    func setDone(_ todo: TodoItem, _ done: Bool) {
        error = nil
        client?.todoUpdate(id: todo.id, status: done ? "done" : "todo")
        Haptics.tap()
    }

    func sendRemove(_ id: String) {
        listed.removeAll { $0.id == id }
        client?.todoRemove(id: id)
    }

    /// Puts a waiting one first among the ones `scope` lists.
    func moveToTop(_ todo: TodoItem, in scope: TodoScope) {
        guard let first = TodoListing.waiting(items, scope).first, first.id != todo.id else { return }
        error = nil
        client?.todoMove(id: todo.id, before: first.id, after: nil)
    }

    /// `place` is "here", "copy" or "worktree".
    func run(_ todo: TodoItem, agent: String, place: String) {
        error = nil
        client?.todoRun(id: todo.id, agent: agent, place: place)
        Haptics.success()
    }

    /// A to-do already sent to the agent of tab `tab`: it shows Running there.
    func run(_ todo: TodoItem, agent: String, tab: String) {
        error = nil
        client?.todoRun(id: todo.id, agent: agent, tab: tab)
        Haptics.success()
    }

    /// To the open tab `tab`: it waits in that tab's prompt box on the Mac, or
    /// with `send` goes to the tab's agent at once.
    func run(_ todo: TodoItem, openTab tab: String, send: Bool) {
        error = nil
        client?.todoRun(id: todo.id, openTab: tab, send: send)
        Haptics.success()
    }

    func handleConnectionReset() {
        rev = -1
    }
}

extension AppModel {
    /// A to-do's project as the list names it: the Inbox, or the project's label.
    func todoProjectTitle(_ name: String) -> String {
        name.isEmpty ? TodoListing.inbox : talk.projectTitle(name)
    }

    /// Keeps a note as a to-do of its project with its pictures, and says where. The note stays.
    func keepAsTodo(_ note: NoteMessage, from project: String) -> ComposerToast {
        keepAsTodo(note.text, from: project,
                   pictures: (note.attachments ?? []).filter { $0.mimeType.hasPrefix("image/") })
    }

    /// Keeps words of a tab's chat as a to-do of its project, and says where.
    func keepAsTodo(_ words: String, from project: String, pictures: [NoteAttachment] = []) -> ComposerToast {
        guard demoMode || link.isReady else { return ComposerToast(text: "Couldn't save the to-do. Lost the connection to the Mac.") }
        todos.add(project: project, text: words, nextOn: "", pictures: pictures)
        Haptics.success()
        return ComposerToast(text: "Saved to \(todoProjectTitle(project))'s to-dos", action: "Open", tap: .todos)
    }

    func wireTodos(_ c: LpmClient) {
        c.onTodos = { [weak self, weak c] rev, items, error in
            guard let self, let c, c === self.client else { return }
            self.todos.apply(rev: rev, items: items, error: error)
        }
        c.onTodoResult = { [weak self, weak c] result in
            guard let self, let c, c === self.client else { return }
            self.todos.apply(result)
        }
    }
}
