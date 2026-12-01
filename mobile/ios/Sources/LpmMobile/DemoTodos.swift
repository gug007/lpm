import Foundation

/// A to-do on the demo Mac's list, with todos_model.rs's fields.
struct DemoTodo {
    var id: String
    var project: String
    var text: String
    var status = "todo"
    var agent = ""
    var createdAt: Int
    var updatedAt: Int
    var runAt = 0
    var doneAt = 0
    var rank = 0

    var wire: [String: Any] {
        ["id": id, "project": project, "text": text, "status": status, "agent": agent, "tab": "",
         "createdAt": createdAt, "updatedAt": updatedAt, "runAt": runAt, "doneAt": doneAt, "rank": rank]
    }

    static func seed() -> [DemoTodo] {
        let now = Int(Date().timeIntervalSince1970 * 1000)
        let hour = 3_600_000, day = 24 * hour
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
        var done = todo("todo-7", "blog", "Add a dark-mode screenshot to Getting started", ago: 6 * day, rank: 0)
        done.status = "done"
        done.doneAt = now - day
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
            done,
        ]
    }
}

private let upNext = 3

/// Demo handlers for the To-dos screen: the demo Mac keeps its list for the
/// visit with todos_model.rs's rules, and answers every change with all of it.
extension DemoServer {
    func registerTodoHandlers() {
        register("todos") { [weak self] _ in self?.pushTodos(error: nil) }
        register("todoAdd") { [weak self] o in
            guard let self else { return }
            let text = (o["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty else { return self.pushTodos(error: "Write what you want done first.") }
            let now = Int(Date().timeIntervalSince1970 * 1000)
            self.world.todoSeq += 1
            let added = DemoTodo(id: "todo-new-\(self.world.todoSeq)",
                                 project: (o["project"] as? String ?? "").trimmingCharacters(in: .whitespaces),
                                 text: text, createdAt: now, updatedAt: now)
            self.placeNew(added)
            self.pushTodos(error: nil)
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
            if let status = o["status"] as? String {
                guard status == "todo" || status == "done" else {
                    return self.pushTodos(error: "A to-do can only be ticked or put back from the phone.")
                }
                self.world.todos[at].status = status
                self.world.todos[at].doneAt = status == "done" ? now : 0
            }
            self.world.todos[at].updatedAt = now
            self.pushTodos(error: nil)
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
            self.pushTodos(error: nil)
        }
        register("todoRemove") { [weak self] o in
            guard let self else { return }
            let before = self.world.todos.count
            self.world.todos.removeAll { $0.id == o["id"] as? String }
            self.pushTodos(error: self.world.todos.count == before ? "That to-do is gone." : nil)
        }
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
            self.world.todos[at].status = "running"
            self.world.todos[at].agent = o["agent"] as? String ?? "claude"
            self.world.todos[at].runAt = now
            self.world.todos[at].updatedAt = now
            self.pushTodos(error: nil)
            let id = todo.id
            DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
                guard let self, let i = self.world.todos.firstIndex(where: { $0.id == id }),
                      self.world.todos[i].status == "running" else { return }
                self.world.todos[i].status = "review"
                self.world.todos[i].updatedAt = Int(Date().timeIntervalSince1970 * 1000)
                self.pushTodos(error: nil)
            }
        }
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
            world.todos.first { $0.id == id && $0.status == "todo" }.map { (i, $0.project) }
        }
        let own = waiting.filter { $0.1 == added.project }
        let belowAll = waiting.count >= upNext ? waiting[upNext - 1].0 + 1 : ids.count
        let belowOwn = own.count >= upNext ? own[upNext - 1].0 + 1 : 0
        ids.insert(added.id, at: max(belowAll, belowOwn))
        world.todos.append(added)
        setTodoOrder(ids)
    }
}
