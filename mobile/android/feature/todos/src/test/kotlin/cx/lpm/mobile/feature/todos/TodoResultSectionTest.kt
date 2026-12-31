package cx.lpm.mobile.feature.todos

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoResult
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class TodoResultSectionTest {
    @get:Rule
    val compose = createComposeRule()

    private val opened = mutableListOf<String>()

    private val todo = Todo(
        id = "a",
        project = "shop",
        text = "Fix the cart",
        status = Todo.Status.Review,
        agent = "claude",
        tab = "shop-copy|shop-copy-1",
        createdAt = 0,
        updatedAt = 0,
        runAt = 0,
        doneAt = 0,
        rank = 0
    )

    private fun show(result: TodoResult?) = compose.setContent {
        LpmTheme {
            TodoResultSection(
                todo,
                result,
                TodosUiState(
                    tellsResults = true,
                    projectTitles = mapOf("shop" to "Shop", "shop-copy" to "Shop copy")
                ),
                now = 0,
                onReview = { opened += it }
            )
        }
    }

    private fun changes(files: Int, ofRun: Boolean = true, uncommitted: Boolean = true) =
        TodoResult.Changes(files, 38, 4, ofRun, uncommitted)

    @Test
    fun aRunInACopyNamesItAndOpensItsChanges() {
        show(TodoResult("a", "shop-copy", answer = "All tests pass.", changes = changes(2)))
        compose.onNodeWithText("Claude finished").assertExists()
        compose.onNodeWithText("Ran in Shop copy").assertExists()
        compose.onNodeWithText("All tests pass.").assertExists()
        compose.onNodeWithText("Show more").assertDoesNotExist()
        compose.onNodeWithText("2 files", substring = true).assertExists()
        compose.onNodeWithText("Changes", substring = true).performClick()
        assertEquals(listOf("shop-copy"), opened)
    }

    @Test
    fun aLongAnswerIsCutUntilShowMore() {
        show(TodoResult("a", "shop", answer = (1..12).joinToString("\n") { "- Step $it" }))
        compose.onNodeWithText("Ran in", substring = true).assertDoesNotExist()
        compose.onNodeWithText("Show more").performClick()
        compose.onNodeWithText("Show less").assertExists()
    }

    @Test
    fun aRunThatChangedNothingSaysSo() {
        show(TodoResult("a", "shop", changes = changes(0, uncommitted = false)))
        compose.onNodeWithText("This run changed no files.").assertExists()
    }

    @Test
    fun whatIsGoneIsLeftOut() {
        show(TodoResult("a"))
        compose.onNodeWithText("Claude finished").assertExists()
        compose.onNodeWithText("Ran in", substring = true).assertDoesNotExist()
        compose.onNodeWithText("Changes").assertDoesNotExist()
        compose.onNodeWithText("Reading its answer…").assertDoesNotExist()
    }

    @Test
    fun itSaysWhenTheAnswerIsBeingRead() {
        show(null)
        compose.onNodeWithText("Reading its answer…").assertExists()
    }
}
