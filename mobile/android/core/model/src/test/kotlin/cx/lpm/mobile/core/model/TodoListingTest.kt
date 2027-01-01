package cx.lpm.mobile.core.model

import java.time.LocalDate
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TodoListingTest {
    private fun todo(
        id: String,
        rank: Int,
        status: String = "todo",
        nextOn: String = "",
        project: String = "web"
    ): Todo = Todo.parse(
        Json.parseToJsonElement(
            """{"id":"$id","project":"$project","text":"$id","status":"$status",""" +
                """"rank":$rank,"createdAt":1,"nextOn":"$nextOn"}"""
        ) as JsonObject
    )!!

    private fun ids(todos: List<Todo>, scope: TodoScope = TodoScope.All) =
        TodoListing.sections(todos, scope).associate { s -> s.label to s.items.map { it.id } }

    @Test
    fun `one that waits for a day is never up next, however few there are`() {
        val todos = listOf(todo("a", 0), todo("held", 1, nextOn = "2026-12-29"))
        assertEquals(mapOf("Up next" to listOf("a"), "Later" to listOf("held")), ids(todos))
    }

    @Test
    fun `up next passes over the ones that wait, and later keeps the Mac's order`() {
        val todos = listOf(
            todo("a", 0),
            todo("early", 1, nextOn = "2020-01-01"),
            todo("b", 2),
            todo("c", 3),
            todo("d", 4),
            todo("late", 5, nextOn = "2026-12-29")
        )
        assertEquals(
            mapOf("Up next" to listOf("a", "b", "c"), "Later" to listOf("early", "d", "late")),
            ids(todos)
        )
    }

    @Test
    fun `done ones past the week are listed apart, with their days`() {
        val day = 86_400_000L
        val now = 40 * day
        fun done(id: String, daysAgo: Int) =
            todo(id, 0, status = "done").copy(doneAt = now - daysAgo * day)
        val (week, earlier) = TodoListing.done(
            listOf(done("old", 12), done("new", 1), done("older", 20), todo("open", 0)),
            TodoScope.All,
            now
        )
        assertEquals(listOf("new"), week.map { it.id })
        assertEquals(listOf("old", "older"), earlier.map { it.id })
        assertEquals(listOf("12d", "20d"), earlier.map { TodoListing.doneAge(it.doneAt, now) })
    }

    @Test
    fun `a project with only dated ones lists them under later`() {
        val todos = listOf(
            todo("a", 0),
            todo("held", 1, nextOn = "2026-12-29", project = "blog")
        )
        assertEquals(mapOf("Later" to listOf("held")), ids(todos, TodoScope.Project("blog")))
        assertEquals(1, TodoListing.openCount(todos, TodoScope.Project("blog")))
    }

    @Test
    fun `one whose agent asks comes first, and running holds only those at work`() {
        val asks = todo("asks", 0, status = "running").copy(tab = "web|t-1", updatedAt = 1)
        val works = todo("works", 0, status = "running").copy(tab = "web|t-2", updatedAt = 2)
        val review = todo("done", 0, status = "review").copy(tab = "web|t-1")
        fun shape(vararg tabs: String) = TodoListing.sections(
            listOf(asks, works, review),
            TodoScope.All,
            tabs.map { "web" to it }.toSet()
        ).map { s -> s.label to s.items.map { it.id } }
        assertEquals(
            listOf(
                "Needs your answer" to listOf("asks"),
                "Needs your review" to listOf("done"),
                "Running" to listOf("works")
            ),
            shape("t-1")
        )
        assertEquals(
            listOf("Needs your answer", "Needs your review"),
            shape("t-1", "t-2").map { it.first }
        )
    }

    @Test
    fun `only a waiting one is held by its day`() {
        assertTrue(todo("a", 0, nextOn = "2026-12-29").held)
        assertFalse(todo("a", 0).held)
        assertFalse(todo("a", 0, status = "done", nextOn = "2026-12-29").held)
    }

    @Test
    fun `one came up today only while it waits with no other day`() {
        val today = LocalDate.of(2026, 12, 11)
        val due = todo("a", 0).copy(cameUp = "2026-12-11")
        assertTrue(due.cameUpOn(today))
        assertFalse(due.cameUpOn(today.plusDays(1)))
        assertFalse(due.copy(nextOn = "2026-12-29").cameUpOn(today))
        assertFalse(due.copy(status = Todo.Status.Done).cameUpOn(today))
    }
}
