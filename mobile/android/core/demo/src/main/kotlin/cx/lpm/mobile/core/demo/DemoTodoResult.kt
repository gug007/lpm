package cx.lpm.mobile.core.demo

private val EXPORT_ANSWER = """
Orders has an **Export CSV** button now. It downloads one row per line item and follows the date filter.

**What changed**
- The button is off while the filter matches no orders
- Rows are written as they load, so a year of orders opens as fast as a week
- Dates read 2026-12-31 and amounts have no currency sign, so a spreadsheet can add them up

**Checked**
- All 12 order tests pass, 3 of them new
- An export of 4,200 orders opens in Numbers and in Excel
""".trim()

/**
 * Demo Mode's `todoResult` (iOS `DemoTodoResult`): what a finished to-do's agent said, and
 * the uncommitted changes of the project it ran in as the run's own.
 */
internal fun DemoServer.answerTodoResult(id: String) {
    val todo = world.todos.firstOrNull { it.id == id } ?: return pushAfter(0.2) {
        mapOf("t" to "todoResult", "id" to id, "ok" to false, "error" to "That to-do is gone.")
    }
    val frame = mutableMapOf<String, Any?>(
        "t" to "todoResult",
        "id" to id,
        "ok" to true,
        "project" to todo.project,
        "tab" to todo.tab.substringAfterLast('|'),
        "answer" to if (id == "todo-1") EXPORT_ANSWER else "That's done, and the tests pass."
    )
    world.git[todo.project]?.takeIf { it.isRepo && it.files.isNotEmpty() }?.let { repo ->
        val git = gitSnapshot(todo.project)
        frame["changes"] = mapOf(
            "files" to repo.files.size,
            "added" to git["linesAdded"],
            "removed" to git["linesRemoved"],
            "run" to true,
            "uncommitted" to true
        )
    }
    pushAfter(0.2) { frame }
}
