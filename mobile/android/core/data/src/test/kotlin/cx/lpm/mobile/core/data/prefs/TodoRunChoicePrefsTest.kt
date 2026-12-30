package cx.lpm.mobile.core.data.prefs

import cx.lpm.mobile.core.data.testing.InMemoryDataStore
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

class TodoRunChoicePrefsTest {
    @Test
    fun `the next to-do starts from the last picks`() = runTest {
        val prefs = AppPreferences(InMemoryDataStore(), backgroundScope)
        fun last() = TodoRunChoice.of(prefs.data.value)
        assertEquals(TodoRunChoice(agent = "", place = "here"), last())
        prefs.saveTodoRunChoice(agent = "codex", place = "worktree")
        assertEquals(TodoRunChoice(agent = "codex", place = "worktree"), last())
        assertEquals("worktree", prefs.string("todos.lastPlace"))
        // An open tab is picked each time.
        prefs.saveTodoRunChoice(agent = "codex", place = "tab")
        assertEquals("here", last().place)
    }
}
