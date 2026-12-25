package cx.lpm.mobile.feature.todos

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertWidthIsAtLeast
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoDay
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.core.model.TodoScope
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class TodosScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private val today = LocalDate.now()
    private val inTenDays = today.plusDays(10).toString()
    private val added = mutableListOf<Triple<String, String, String>>()
    private val days = mutableListOf<Pair<String, String>>()

    private fun todo(id: String, nextOn: String = "", cameUp: String = "", project: String = "") =
        Todo(
            id = id,
            project = project,
            text = id,
            status = Todo.Status.Todo,
            agent = "",
            tab = "",
            createdAt = System.currentTimeMillis() - 3 * 3_600_000L,
            updatedAt = 0,
            runAt = 0,
            doneAt = 0,
            rank = 0,
            nextOn = nextOn,
            cameUp = cameUp
        )

    private fun show(vararg todos: Todo, takesDay: Boolean = true) = compose.setContent {
        LpmTheme {
            TodosScreen(
                state = TodosUiState(
                    available = true,
                    takesDay = takesDay,
                    loaded = true,
                    sections = TodoListing.sections(todos.toList(), TodoScope.All),
                    macLabel = "Studio Mac"
                ),
                onBack = {},
                actions = TodosActions(
                    add = { project, text, nextOn -> added += Triple(project, text, nextOn) },
                    setNextOn = { todo, day -> days += todo.id to day }
                )
            )
        }
    }

    @Test
    fun `a dated one shows its day where the others show their age`() {
        show(todo("Plain"), todo("Dated", nextOn = inTenDays), todo("Due", cameUp = "$today"))
        compose.onNodeWithText("3h", substring = true, useUnmergedTree = true).assertExists()
        val spoken = TodoDay.spoken(inTenDays, today)
        compose.onNodeWithContentDescription("Next on $spoken", useUnmergedTree = true)
            .assertExists()
        compose.onNodeWithContentDescription("Next on today", useUnmergedTree = true).assertExists()
    }

    @Test
    fun `one that came up another day shows its age again`() {
        show(todo("Due", cameUp = "${today.minusDays(1)}"))
        compose.onNodeWithContentDescription(
            "Next on today",
            useUnmergedTree = true
        ).assertDoesNotExist()
        compose.onNodeWithText("3h", useUnmergedTree = true).assertExists()
    }

    @Test
    fun `a long project name makes room for the day`() {
        show(
            todo("Dated", nextOn = inTenDays, project = "long-name".repeat(200))
        )
        val spoken = TodoDay.spoken(inTenDays, today)
        compose.onNodeWithContentDescription("Next on $spoken", useUnmergedTree = true)
            .assertIsDisplayed()
            .assertWidthIsAtLeast(20.dp)
    }

    @Test
    fun `Move to Top isn't offered while it waits`() {
        show(todo("Plain"), todo("Dated", nextOn = inTenDays))
        compose.onNodeWithText("Dated").performTouchInput { longClick() }
        compose.onNodeWithText("Delete").assertExists()
        compose.onNodeWithText("Move to Top").assertDoesNotExist()
    }

    @Test
    fun `Move to Top is offered to the others`() {
        show(todo("Plain"), todo("Dated", nextOn = inTenDays))
        compose.onNodeWithText("Plain").performTouchInput { longClick() }
        compose.onNodeWithText("Move to Top").assertExists()
    }

    @Test
    fun `a new one is saved with the day picked`() {
        show(todo("Plain"))
        compose.onNodeWithContentDescription("New To-do").performClick()
        compose.onNode(hasSetTextAction()).performTextInput("Renew the domain")
        compose.onNodeWithText("Any day").assertExists()
        compose.onNodeWithText("Next on").performClick()
        compose.onNodeWithText("In 2 weeks").performClick()
        val picked = today.plusWeeks(2).toString()
        compose.onNodeWithText(TodoDay.withWeekday(picked, today)).assertExists()
        compose.onNodeWithText("Save").performClick()
        compose.waitForIdle()
        assertEquals(listOf(Triple("", "Renew the domain", picked)), added)
    }

    @Test
    fun `the to-do's sheet saves a day at once, without a project too`() {
        show(todo("Dated", nextOn = inTenDays))
        compose.onNodeWithText("Dated").performClick()
        compose.onNodeWithText(TodoDay.withWeekday(inTenDays, today)).assertExists()
        compose.onNodeWithText("Next on").performClick()
        compose.onNodeWithText("Tomorrow").performClick()
        compose.onNodeWithText("Next on").performClick()
        compose.onNodeWithText("Any day").performClick()
        compose.waitForIdle()
        assertEquals(listOf("Dated" to "${today.plusDays(1)}", "Dated" to ""), days)
    }

    @Test
    fun `one that came up today says so, and any day clears it`() {
        show(todo("Due", cameUp = "$today"))
        compose.onNodeWithText("Due").performClick()
        compose.onNodeWithText("Any day").assertDoesNotExist()
        compose.onNodeWithText("Next on").performClick()
        compose.onNodeWithText("Any day").performClick()
        compose.waitForIdle()
        assertEquals(listOf("Due" to ""), days)
    }

    @Test
    fun `Pick a day opens the calendar on the day it has`() {
        show(todo("Dated", nextOn = inTenDays))
        compose.onNodeWithText("Dated").performClick()
        compose.onNodeWithText("Next on").performClick()
        compose.onNodeWithText("Pick a day…").performScrollTo().performClick()
        compose.onNodeWithText("OK").assertIsEnabled().performClick()
        compose.waitForIdle()
        assertEquals(listOf("Dated" to inTenDays), days)
    }

    @Test
    fun `the calendar waits for a tap when there is no day yet`() {
        show(todo("Plain"))
        compose.onNodeWithText("Plain").performClick()
        compose.onNodeWithText("Next on").performClick()
        compose.onNodeWithText("Pick a day…").performScrollTo().performClick()
        compose.onNodeWithText("OK").assertIsNotEnabled()
        compose.onAllNodesWithText("Next on").assertCountEquals(2)
        compose.onNodeWithText("Cancel").performClick()
        compose.onNodeWithText("OK").assertDoesNotExist()
        assertEquals(emptyList<Pair<String, String>>(), days)
    }

    @Test
    fun `a Mac that predates days offers none`() {
        show(todo("Plain"), takesDay = false)
        compose.onNodeWithText("Plain").performClick()
        compose.onNodeWithText("Next on").assertDoesNotExist()
        compose.onNodeWithText("Done").performClick()
        compose.waitForIdle()
        compose.onNodeWithContentDescription("New To-do").performClick()
        compose.onNodeWithText("Project").assertExists()
        compose.onNodeWithText("Next on").assertDoesNotExist()
    }

    @Test
    fun `a running one says its agent needs you and an open one leads to its tab`() {
        val running = todo("Cache prices", project = "shop")
            .copy(status = Todo.Status.Running, agent = "codex", tab = "shop|t-1")
        val opened = mutableListOf<String>()
        compose.setContent {
            LpmTheme {
                TodosScreen(
                    state = TodosUiState(
                        available = true,
                        loaded = true,
                        sections = TodoListing.sections(listOf(running), TodoScope.All),
                        asking = setOf("shop" to "t-1")
                    ),
                    onBack = {},
                    actions = TodosActions(openTab = { project, tab -> opened += "$project $tab" })
                )
            }
        }
        compose.onNodeWithText("Codex needs you", useUnmergedTree = true).performClick()
        compose.onNodeWithText("It stopped to ask you something.", substring = true).assertExists()
        compose.onAllNodesWithText("Open Tab").assertCountEquals(1)
        compose.onNodeWithText("Open Tab").performScrollTo().performClick()
        assertEquals(listOf("shop t-1"), opened)
    }

    @Test
    fun `a deleted one offers Undo`() {
        var undone = 0
        compose.setContent {
            LpmTheme {
                TodosScreen(
                    state = TodosUiState(
                        available = true,
                        loaded = true,
                        removing = listOf(todo("Rotate tokens"))
                    ),
                    onBack = {},
                    actions = TodosActions(undoRemove = { undone += 1 })
                )
            }
        }
        compose.onNodeWithText("Deleted “Rotate tokens”").assertIsDisplayed()
        compose.onNodeWithText("Undo").performClick()
        assertEquals(1, undone)
    }
}
