import Foundation

private let exportAnswer = """
Orders has an **Export CSV** button now. It downloads one row per line item and follows the date filter.

**What changed**
- The button is off while the filter matches no orders
- Rows are written as they load, so a year of orders opens as fast as a week
- Dates read 2026-12-31 and amounts have no currency sign, so a spreadsheet can add them up

**Checked**
- All 12 order tests pass, 3 of them new
- An export of 4,200 orders opens in Numbers and in Excel
"""

/// Demo Mode's `todoResult`: what a finished to-do's agent said, and the uncommitted
/// changes of the project it ran in as the run's own.
extension DemoServer {
    func answerTodoResult(_ id: String) {
        guard let todo = world.todos.first(where: { $0.id == id }) else {
            return pushAfter(0.2, ["t": "todoResult", "id": id, "ok": false, "error": "That to-do is gone."])
        }
        var frame: [String: Any] = [
            "t": "todoResult", "id": id, "ok": true, "project": todo.project,
            "tab": todo.tab.split(separator: "|").last.map(String.init) ?? "",
            "answer": id == "todo-1" ? exportAnswer : "That's done, and the tests pass.",
        ]
        if let repo = world.git[todo.project], repo.isRepo, !repo.files.isEmpty {
            let git = gitSnapshot(todo.project)
            frame["changes"] = ["files": repo.files.count, "added": git["linesAdded"] ?? 0,
                                "removed": git["linesRemoved"] ?? 0, "run": true, "uncommitted": true]
        }
        pushAfter(0.2, frame)
    }
}
