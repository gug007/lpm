package cx.lpm.mobile.feature.todos

import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import cx.lpm.mobile.core.data.prefs.TodoRunChoice
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.core.model.TodoScope
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * How a to-do's run ended, the agent and place the next one starts from, and the project
 * one from the Inbox is given.
 */
@RunWith(RobolectricTestRunner::class)
class TodoRunEndTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val hourAgo = System.currentTimeMillis() - 3_600_000L

    private fun todo(
        id: String,
        status: Todo.Status,
        ended: Todo.End = Todo.End.Finished,
        project: String = "shop"
    ) = Todo(
        id = id,
        project = project,
        text = id,
        status = status,
        agent = if (status == Todo.Status.Todo) "" else "claude",
        tab = "",
        createdAt = hourAgo,
        updatedAt = hourAgo,
        runAt = 0,
        doneAt = if (status == Todo.Status.Done) hourAgo else 0,
        rank = 0,
        ended = ended,
        endedAt = hourAgo,
        workedMs = 14 * 60_000L
    )

    private fun show(vararg todos: Todo) = compose.setContent {
        val (done, earlier) =
            TodoListing.done(todos.toList(), TodoScope.All, System.currentTimeMillis())
        LpmTheme {
            TodosScreen(
                state = TodosUiState(
                    available = true,
                    loaded = true,
                    ready = true,
                    sections = TodoListing.sections(todos.toList(), TodoScope.All),
                    done = done,
                    doneEarlier = earlier,
                    projectTitles = mapOf("shop" to "Shop", "blog" to "Blog"),
                    agents = listOf(agent("claude", "Claude Code"), agent("codex", "Codex")),
                    lastRun = TodoRunChoice(agent = "codex", place = "worktree"),
                    macLabel = "Studio Mac"
                ),
                onBack = {},
                actions = TodosActions(
                    run = { todo, agent, place -> events += "run ${todo.id} $agent $place" },
                    setProject = { todo, project -> events += "project ${todo.id} $project" }
                )
            )
        }
    }

    private fun agent(id: String, label: String) =
        AgentOption(id = id, label = label, models = emptyList())

    @Test
    fun `a row says how the run ended`() {
        show(
            todo("a", Todo.Status.Review),
            todo("b", Todo.Status.Review, Todo.End.Stopped),
            todo("c", Todo.Status.Review, Todo.End.Error)
        )
        compose.onNodeWithText("Claude finished", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("Claude stopped", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("Claude hit a problem", useUnmergedTree = true).assertExists()
    }

    @Test
    fun `an opened one says when it ended and how long it took`() {
        show(todo("Fix the cart", Todo.Status.Review, Todo.End.Stopped))
        compose.onNodeWithText("Fix the cart").performClick()
        compose.onNodeWithText("Claude was stopped", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("1h · 14 min", useUnmergedTree = true).assertExists()
    }

    @Test
    fun `a done one says who did it`() {
        show(todo("Fix the cart", Todo.Status.Done, Todo.End.Error))
        compose.onNodeWithText("Done this week (1)").performClick()
        compose.onNodeWithText("Fix the cart").performClick()
        compose.onNodeWithText("Claude did it", useUnmergedTree = true).assertExists()
    }

    @Test
    fun `the week's done ones end with the way to those from before it`() {
        val old = todo("Fix the double charge", Todo.Status.Done)
            .copy(doneAt = System.currentTimeMillis() - 12 * 86_400_000L - 1_000)
        show(todo("Fix the cart", Todo.Status.Done), old)
        compose.onNodeWithText("Done this week (1)").performClick()
        compose.onNodeWithText("Fix the double charge").assertDoesNotExist()
        compose.onNodeWithText("Show 1 from earlier").performClick()
        compose.onNodeWithText("Done earlier (1)").assertExists()
        compose.onNodeWithText("Fix the double charge").performScrollTo().assertExists()
        compose.onNodeWithText("12d", useUnmergedTree = true).assertExists()
    }

    @Test
    fun `the next one starts from the last picks`() {
        show(todo("Fix the cart", Todo.Status.Todo))
        compose.onNodeWithText("Fix the cart").performClick()
        compose.onNodeWithText("Run on Studio Mac").assertIsEnabled().performClick()
        compose.waitForIdle()
        assertEquals(listOf("run Fix the cart codex worktree"), events)
    }

    @Test
    fun `one from the Inbox is given a project first`() {
        show(todo("Try Postgres 18", Todo.Status.Todo, project = ""))
        compose.onNodeWithText("Try Postgres 18").performClick()
        compose.onNodeWithText("Pick a project to run it in.").assertExists()
        compose.onNodeWithText("Run on Studio Mac").assertDoesNotExist()
        compose.onNodeWithText("Project").performScrollTo().performClick()
        compose.onNodeWithText("Blog").performClick()
        compose.waitForIdle()
        assertEquals(listOf("project Try Postgres 18 blog"), events)
    }
}
