import Foundation

/// A to-do on the Mac's list (`Todo` in PROTOCOL.md): work written down to hand
/// an agent later, the desktop's To-dos page. Its text is the whole prompt and
/// its first line the title; `project` is "" while it waits in the Inbox.
struct TodoItem: Identifiable, Equatable {
    enum Status: String {
        case todo, running, review, done
    }

    /// How a run ended: stopped before its agent was done, or on a problem it hit.
    enum End: String {
        case finished, stopped, error
    }

    let id: String
    let project: String
    let text: String
    let status: Status
    let agent: String
    let tab: String
    let createdAt: Double
    let updatedAt: Double
    let runAt: Double
    let doneAt: Double
    /// A Mac on an older lpm says neither, so it reads as finished.
    let ended: End
    let endedAt: Double
    /// How long its agent was at it, in milliseconds.
    let workedMs: Double
    let rank: Int
    /// The day it waits for, "YYYY-MM-DD"; "" for any day.
    let nextOn: String
    /// The day the Mac moved it to the top, its own having come.
    let cameUp: String

    init?(_ o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty else { return nil }
        self.id = id
        project = o["project"] as? String ?? ""
        text = o["text"] as? String ?? ""
        status = Status(rawValue: o["status"] as? String ?? "") ?? .todo
        agent = o["agent"] as? String ?? ""
        tab = o["tab"] as? String ?? ""
        createdAt = (o["createdAt"] as? NSNumber)?.doubleValue ?? 0
        updatedAt = (o["updatedAt"] as? NSNumber)?.doubleValue ?? 0
        runAt = (o["runAt"] as? NSNumber)?.doubleValue ?? 0
        doneAt = (o["doneAt"] as? NSNumber)?.doubleValue ?? 0
        ended = End(rawValue: o["ended"] as? String ?? "") ?? .finished
        endedAt = (o["endedAt"] as? NSNumber)?.doubleValue ?? 0
        workedMs = (o["workedMs"] as? NSNumber)?.doubleValue ?? 0
        rank = (o["rank"] as? NSNumber)?.intValue ?? 0
        nextOn = o["nextOn"] as? String ?? ""
        cameUp = o["cameUp"] as? String ?? ""
    }

    private var lines: [Substring] {
        text.split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false)
    }

    /// The first line, each image in it named "Image N".
    var title: String {
        TodoText.labeled(String(lines.first ?? "")).split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }

    /// The prompt under the title, its images named on from the title's.
    var detail: String {
        guard lines.count > 1 else { return "" }
        let before = TodoText.images(String(lines[0])).count
        return TodoText.labeled(String(lines[1]), from: before + 1).trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Every image the to-do hands its agent: paths on the Mac, in order.
    var images: [String] { TodoText.images(text) }

    /// The tab its agent runs in: the project it opened in (a copy's, for a run
    /// in a duplicate) and the tab's id.
    var tabRef: (project: String, tab: String)? {
        guard let at = tab.lastIndex(of: "|"), at != tab.startIndex else { return nil }
        let tabId = String(tab[tab.index(after: at)...])
        return tabId.isEmpty ? nil : (String(tab[..<at]), tabId)
    }
}

/// Which to-dos the screen lists: every project's, the Inbox's, or one project's.
enum TodoScope: Hashable {
    case all, inbox
    case project(String)

    func holds(_ todo: TodoItem) -> Bool {
        switch self {
        case .all: true
        case .inbox: todo.project.isEmpty
        case .project(let name): todo.project == name
        }
    }
}

struct TodoSection: Identifiable {
    let id: String
    let label: String
    let items: [TodoItem]
}

/// The desktop's rules for listing them (todos.ts): what waits for your answer,
/// what needs review, what's running, then the waiting ones by place, the first few as Up next. One that
/// waits for a day is never up next.
enum TodoListing {
    static let upNext = 3
    static let inbox = "Inbox"
    private static let week: Double = 7 * 24 * 60 * 60 * 1000

    static func byPlace(_ a: TodoItem, _ b: TodoItem) -> Bool {
        a.rank != b.rank ? a.rank < b.rank : a.createdAt > b.createdAt
    }

    static func waiting(_ todos: [TodoItem], _ scope: TodoScope) -> [TodoItem] {
        todos.filter { $0.status == .todo && scope.holds($0) }.sorted(by: byPlace)
    }

    /// `asks` is whether a running one's agent stopped to ask something.
    static func sections(_ todos: [TodoItem], _ scope: TodoScope,
                         asks: (TodoItem) -> Bool = { _ in false }) -> [TodoSection] {
        let shown = todos.filter(scope.holds)
        let of = { (status: TodoItem.Status) in
            shown.filter { $0.status == status }.sorted { $0.updatedAt > $1.updatedAt }
        }
        let running = of(.running)
        let asking = Set(running.filter(asks).map(\.id))
        let waiting = waiting(todos, scope)
        let next = waiting.filter(\.nextOn.isEmpty).prefix(upNext)
        let planned = Set(next.map(\.id))
        return [
            TodoSection(id: "answer", label: "Needs your answer", items: running.filter { asking.contains($0.id) }),
            TodoSection(id: "review", label: "Needs your review", items: of(.review)),
            TodoSection(id: "running", label: "Running", items: running.filter { !asking.contains($0.id) }),
            TodoSection(id: "next", label: "Up next", items: Array(next)),
            TodoSection(id: "later", label: "Later", items: waiting.filter { !planned.contains($0.id) }),
        ].filter { !$0.items.isEmpty }
    }

    /// Every done one the Mac still has (it keeps them 30 days), most recent first:
    /// the last week's, and those from before it.
    static func done(_ todos: [TodoItem], _ scope: TodoScope,
                     now: Date = Date()) -> (week: [TodoItem], earlier: [TodoItem]) {
        let nowMs = now.timeIntervalSince1970 * 1000
        let done = todos.filter { $0.status == .done && scope.holds($0) }.sorted { $0.doneAt > $1.doneAt }
        let recent = done.prefix { nowMs - $0.doneAt < week }
        return (Array(recent), Array(done.dropFirst(recent.count)))
    }

    static func openCount(_ todos: [TodoItem], _ scope: TodoScope = .all) -> Int {
        todos.filter { $0.status != .done && scope.holds($0) }.count
    }

    /// The projects with open to-dos, in `order`, then any it doesn't list.
    static func projects(_ todos: [TodoItem], order: [String]) -> [String] {
        let named = Set(todos.filter { $0.status != .done && !$0.project.isEmpty }.map(\.project))
        let known = order.filter(named.contains)
        return known + named.subtracting(known).sorted()
    }
}
