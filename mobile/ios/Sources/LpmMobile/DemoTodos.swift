import Foundation

/// A to-do on the demo Mac's list, with todos_model.rs's fields.
struct DemoTodo {
    var id: String
    var project: String
    var text: String
    var status = "todo"
    var agent = ""
    var tab = ""
    var createdAt: Int
    var updatedAt: Int
    var runAt = 0
    var doneAt = 0
    var rank = 0
    var nextOn = ""
    var cameUp = ""
    var ended = "finished"
    var endedAt = 0
    var workedMs = 0

    /// Waits for a day that hasn't come.
    var held: Bool { status == "todo" && !nextOn.isEmpty }

    var wire: [String: Any] {
        ["id": id, "project": project, "text": text, "status": status, "agent": agent, "tab": tab,
         "createdAt": createdAt, "updatedAt": updatedAt, "runAt": runAt, "doneAt": doneAt, "rank": rank,
         "nextOn": nextOn, "cameUp": cameUp, "ended": ended, "endedAt": endedAt, "workedMs": workedMs]
    }

    private static let days: DateFormatter = {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    /// The day `ahead` days from now, as the Mac writes it.
    static func day(ahead: Int = 0) -> String {
        days.string(from: Calendar(identifier: .gregorian).date(byAdding: .day, value: ahead, to: Date())!)
    }

    static func isDay(_ text: String) -> Bool { text.isEmpty || days.date(from: text) != nil }

    static func seed() -> [DemoTodo] {
        let now = Int(Date().timeIntervalSince1970 * 1000)
        let minute = 60_000, hour = 60 * minute, day = 24 * hour
        func todo(_ id: String, _ project: String, _ text: String, ago: Int, rank: Int) -> DemoTodo {
            DemoTodo(id: id, project: project, text: text, createdAt: now - ago, updatedAt: now - ago, rank: rank)
        }
        var review = todo("todo-1", "storefront",
                          "Add CSV export to orders\nAn Export button on Orders: one row per line item, respecting the date filter.",
                          ago: 2 * day, rank: 0)
        review.status = "review"
        review.agent = "codex"
        review.runAt = now - 2 * hour
        review.updatedAt = now - hour
        review.endedAt = now - hour
        review.workedMs = 14 * minute
        var done = todo("todo-7", "blog", "Add a dark-mode screenshot to Getting started", ago: 6 * day, rank: 0)
        done.status = "done"
        done.agent = "claude"
        done.doneAt = now - day
        done.endedAt = now - day
        done.workedMs = 6 * minute
        var earlier = todo("todo-9", "storefront", "Fix the double charge on annual plans", ago: 14 * day, rank: 0)
        earlier.status = "done"
        earlier.agent = "claude"
        earlier.doneAt = now - 12 * day
        earlier.endedAt = now - 12 * day
        earlier.workedMs = 21 * minute
        var held = todo("todo-8", "blog",
                        "Turn off the holiday banner\nRemove it from the header and the footer, then delete the images.",
                        ago: 4 * day, rank: 5)
        held.nextOn = Self.day(ahead: 18)
        return [
            review,
            todo("todo-2", "storefront",
                 "Add retries to the Stripe webhook\nCalls fail when the database is busy. Retry 3 times with backoff, and add a test.",
                 ago: 3 * hour, rank: 0),
            todo("todo-3", "api-gateway",
                 "Rate-limit /login by IP and email\nTen tries per 15 minutes, then answer 429 with Retry-After.",
                 ago: day, rank: 1),
            todo("todo-4", "", "Try Postgres 18 async I/O on staging\nMeasure query latency before and after.",
                 ago: 2 * hour, rank: 2),
            todo("todo-5", "storefront", "Move receipt emails to the queue", ago: 5 * day, rank: 3),
            todo("todo-6", "mobile-app", "Add pull to refresh on the orders list", ago: 3 * day, rank: 4),
            held,
            done,
            earlier,
        ]
    }
}

private let upNext = 3

/// Demo handlers for the To-dos screen: the demo Mac keeps its list for the
/// visit with todos_model.rs's and todos_day.rs's rules, and answers every change with all of it.
extension DemoServer {
    func registerTodoHandlers() {
        register("todos") { [weak self] _ in self?.pushTodos(error: nil) }
        register("todoAdd") { [weak self] o in
            guard let self else { return }
            let text = (o["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty else { return self.pushTodos(error: "Write what you want done first.") }
            let nextOn = (o["nextOn"] as? String ?? "").trimmingCharacters(in: .whitespaces)
            guard DemoTodo.isDay(nextOn) else { return self.pushTodos(error: "\"\(nextOn)\" isn't a day.") }
            let now = Int(Date().timeIntervalSince1970 * 1000)
            self.world.todoSeq += 1
            let added = DemoTodo(id: "todo-new-\(self.world.todoSeq)",
                                 project: (o["project"] as? String ?? "").trimmingCharacters(in: .whitespaces),
                                 text: text, createdAt: now, updatedAt: now, nextOn: nextOn)
            self.placeNew(added)
            self.todosChanged()
        }
        register("todoUpdate") { [weak self] o in
            guard let self else { return }
            guard let at = self.world.todos.firstIndex(where: { $0.id == o["id"] as? String }) else {
                return self.pushTodos(error: "That to-do is gone.")
            }
            let now = Int(Date().timeIntervalSince1970 * 1000)
            if let text = o["text"] as? String {
                let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !clean.isEmpty else { return self.pushTodos(error: "Write what you want done first.") }
                self.world.todos[at].text = clean
            }
            if let project = o["project"] as? String {
                self.world.todos[at].project = project.trimmingCharacters(in: .whitespaces)
            }
            if let day = (o["nextOn"] as? String)?.trimmingCharacters(in: .whitespaces) {
                guard DemoTodo.isDay(day) else { return self.pushTodos(error: "\"\(day)\" isn't a day.") }
                self.world.todos[at].nextOn = day
                self.world.todos[at].cameUp = ""
            }
            if let status = o["status"] as? String {
                guard status == "todo" || status == "done" else {
                    return self.pushTodos(error: "A to-do can only be ticked or put back from the phone.")
                }
                self.world.todos[at].status = status
                self.world.todos[at].doneAt = status == "done" ? now : 0
            }
            self.world.todos[at].updatedAt = now
            self.todosChanged()
        }
        register("todoMove") { [weak self] o in
            guard let self else { return }
            let id = o["id"] as? String ?? ""
            guard self.world.todos.contains(where: { $0.id == id }) else { return self.pushTodos(error: "That to-do is gone.") }
            var ids = self.orderedTodoIds().filter { $0 != id }
            let anchor = { (key: String) -> Int? in (o[key] as? String).flatMap { a in ids.firstIndex(of: a) } }
            let at: Int
            if o["before"] is String {
                guard let i = anchor("before") else { return self.pushTodos(error: "That to-do is gone.") }
                at = i
            } else if o["after"] is String {
                guard let i = anchor("after") else { return self.pushTodos(error: "That to-do is gone.") }
                at = i + 1
            } else {
                at = ids.count
            }
            ids.insert(id, at: at)
            self.setTodoOrder(ids)
            self.todosChanged()
        }
        register("todoRemove") { [weak self] o in
            guard let self else { return }
            let before = self.world.todos.count
            self.world.todos.removeAll { $0.id == o["id"] as? String }
            guard self.world.todos.count < before else { return self.pushTodos(error: "That to-do is gone.") }
            self.todosChanged()
        }
        register("todoResult") { [weak self] o in self?.answerTodoResult(o["id"] as? String ?? "") }
        register("todoRun") { [weak self] o in
            guard let self else { return }
            guard let at = self.world.todos.firstIndex(where: { $0.id == o["id"] as? String }) else {
                return self.pushTodos(error: "That to-do is gone.")
            }
            let todo = self.world.todos[at]
            guard todo.status == "todo" else { return self.pushTodos(error: "That to-do has already been run.") }
            guard !todo.project.isEmpty else {
                return self.pushTodos(error: "Pick a project for this to-do before running it.")
            }
            let now = Int(Date().timeIntervalSince1970 * 1000)
            let want = o["tab"] as? String ?? ""
            if o["where"] as? String == "tab" {
                guard let tab = self.world.terminals[todo.project]?.first(where: { $0.id == want && !$0.cli.isEmpty }) else {
                    return self.pushTodos(error: "No agent tab called \"\(want)\" is open in \(todo.project).")
                }
                self.world.todos[at].tab = "\(todo.project)|\(tab.id)"
                guard o["send"] as? Bool == true else {
                    self.world.todos[at].updatedAt = now
                    self.mirrorDraft(tab.id, todo.text, from: "mac", todo: todo.id)
                    return self.todosChanged()
                }
                self.world.todos[at].agent = tab.cli
            } else {
                self.world.todos[at].agent = o["agent"] as? String ?? "claude"
                if !want.isEmpty { self.world.todos[at].tab = "\(todo.project)|\(want)" }
            }
            self.world.todos[at].status = "running"
            self.world.todos[at].runAt = now
            self.world.todos[at].endedAt = 0
            self.world.todos[at].workedMs = 0
            self.world.todos[at].nextOn = ""
            self.world.todos[at].updatedAt = now
            self.todosChanged()
            let id = todo.id
            DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
                guard let self, let i = self.world.todos.firstIndex(where: { $0.id == id }),
                      self.world.todos[i].status == "running" else { return }
                let ended = Int(Date().timeIntervalSince1970 * 1000)
                self.world.todos[i].status = "review"
                self.world.todos[i].ended = "finished"
                self.world.todos[i].endedAt = ended
                self.world.todos[i].workedMs = ended - self.world.todos[i].runAt
                self.world.todos[i].updatedAt = ended
                self.todosChanged()
            }
        }
    }

    /// A prompt that was a to-do was cleared unsent, so it waits in no tab.
    func letTodoGo(_ id: String, from tab: String) {
        guard let at = world.todos.firstIndex(where: { $0.id == id }), world.todos[at].status == "todo",
              world.todos[at].tab.hasSuffix("|\(tab)") else { return }
        world.todos[at].tab = ""
        world.todos[at].updatedAt = Int(Date().timeIntervalSince1970 * 1000)
        todosChanged()
    }

    private func todosChanged() {
        bringUpDue()
        pushTodos(error: nil)
    }

    private func pushTodos(error: String?) {
        if error == nil { world.todoRev += 1 }
        var frame: [String: Any] = ["t": "todos", "rev": world.todoRev, "items": world.todos.map(\.wire),
                                    "ok": error == nil]
        if let error { frame["error"] = error }
        pushAfter(0.2, frame)
    }

    private func orderedTodoIds() -> [String] {
        world.todos.sorted { $0.rank != $1.rank ? $0.rank < $1.rank : $0.createdAt > $1.createdAt }.map(\.id)
    }

    private func setTodoOrder(_ ids: [String]) {
        for (rank, id) in ids.enumerated() {
            if let i = world.todos.firstIndex(where: { $0.id == id }) { world.todos[i].rank = rank }
        }
    }

    /// todos_model.rs's place_new: below the first few waiting overall and below
    /// its own project's first few, or at the end of a short list.
    private func placeNew(_ added: DemoTodo) {
        var ids = orderedTodoIds()
        let waiting = ids.enumerated().compactMap { i, id in
            world.todos.first { $0.id == id && $0.status == "todo" && !$0.held }.map { (i, $0.project) }
        }
        let own = waiting.filter { $0.1 == added.project }
        let belowAll = waiting.count >= upNext ? waiting[upNext - 1].0 + 1 : ids.count
        let belowOwn = own.count >= upNext ? own[upNext - 1].0 + 1 : 0
        ids.insert(added.id, at: max(belowAll, belowOwn))
        world.todos.append(added)
        setTodoOrder(ids)
    }

    /// todos_day.rs's bring_up_due: the ones whose day has come go first, and the
    /// ones still waiting for theirs last, soonest first.
    private func bringUpDue() {
        let held = world.todos.filter(\.held).map { ($0.id, $0.nextOn) }
        guard !held.isEmpty else { return }
        let days = Dictionary(uniqueKeysWithValues: held)
        let today = DemoTodo.day()
        let placed = orderedTodoIds().enumerated().map { i, id -> (place: (Int, String, Int), id: String) in
            guard let day = days[id] else { return ((1, "", i), id) }
            return ((day <= today ? 0 : 2, day, i), id)
        }
        setTodoOrder(placed.sorted { $0.place < $1.place }.map(\.id))
        for i in world.todos.indices where world.todos[i].held && world.todos[i].nextOn <= today {
            world.todos[i].nextOn = ""
            world.todos[i].cameUp = today
        }
    }
}
