package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.core.model.UndoFile
import cx.lpm.mobile.core.model.UndoPlan
import cx.lpm.mobile.core.model.UndoTarget
import cx.lpm.mobile.core.model.UndoTurnAsk
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationChangesCard
import cx.lpm.mobile.feature.terminal.undo.UndoTurnQuestion
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** Taking back one of a turn's files, and what the question names (the desktop's UndoTurnDialog). */
@RunWith(RobolectricTestRunner::class)
class ConversationUndoFileUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val undo = TurnUndo("c1", "Restyle the home page")

    private fun card(
        vararg files: ConversationChanges.File,
        held: Boolean = false,
        can: Boolean = true
    ) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationChangesCard(
                ConversationChanges(files.toList()),
                ConversationActions(
                    projectPath = { it.removePrefix("/p/") },
                    onUndoFile = if (can) {
                        { turn, file, waits ->
                            events += "${turn.checkpoint} ${file.name} ${file.from} $waits"
                        }
                    } else {
                        null
                    }
                ),
                undo = undo,
                held = held
            )
        }
    }

    private fun file(name: String, created: Boolean = false, undone: Boolean = false) =
        ConversationChanges.File("/p/src/$name", name, 4, 2, created, undone = undone)

    @Test
    fun `each changed file can be undone alone`() {
        card(file("app.css"), file("home.ts"))
        compose.onNodeWithContentDescription("Undo home.ts").performClick()
        assertEquals(listOf("c1 home.ts src/home.ts false"), events)
    }

    @Test
    fun `not while the agent works, which it says`() {
        card(file("app.css"), held = true)
        compose.onNodeWithContentDescription("Undo app.css").assert(
            SemanticsMatcher.expectValue(
                SemanticsProperties.StateDescription,
                "Wait for the agent to finish"
            )
        ).performClick()
        assertEquals(listOf("c1 app.css src/app.css true"), events)
    }

    @Test
    fun `one undone says so and offers it no more, nor that it's new`() {
        card(file("app.css", created = true, undone = true), file("home.ts", created = true))
        compose.onNodeWithText("Undone", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("Undo app.css").assertDoesNotExist()
        compose.onNodeWithText("New", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("Undo home.ts").assertExists()
    }

    @Test
    fun `an older Mac offers none`() {
        card(file("app.css"), can = false)
        compose.onNodeWithContentDescription("Undo app.css").assertDoesNotExist()
        compose.onNodeWithContentDescription("Open app.css").assertExists()
    }

    private fun ask(plan: UndoPlan, file: UndoTarget.File? = null) = compose.setContent {
        LpmTheme(darkTheme = true) {
            UndoTurnQuestion(
                UndoTurnAsk(UndoTarget("web", "t1", "c1", undo.prompt, file), plan, 1)
            ) { _, go -> events += "$go" }
        }
    }

    @Test
    fun `the question names the files, what becomes of each, and how many more`() {
        ask(
            UndoPlan(
                files = 9,
                list = listOf(
                    UndoFile("src/app.css", added = 4, removed = 2),
                    UndoFile("src/new.ts", created = true),
                    UndoFile("src/old.ts", deleted = true),
                    UndoFile("a/index.ts", added = 1),
                    UndoFile("b/index.ts", added = 1)
                )
            )
        )
        compose.onNodeWithText("Undo this turn?").assertExists()
        compose.onNodeWithText(
            "9 files go back to how they were before “Restyle the home page”.",
            substring = true
        ).assertExists()
        listOf("app.css", "new.ts", "Deleted", "old.ts", "Restored", "a/index.ts", "b/index.ts")
            .forEach { compose.onNodeWithText(it, useUnmergedTree = true).assertExists() }
        compose.onNodeWithText("and 4 more files").assertExists()
        compose.onNodeWithText("Undo turn").performClick()
        assertEquals("true", events.first())
    }

    @Test
    fun `for one file it names it, and says when it's deleted`() {
        ask(
            UndoPlan(files = 1, list = listOf(UndoFile("src/new.ts", created = true))),
            UndoTarget.File("/p/src/new.ts", "new.ts", "src/new.ts")
        )
        compose.onNodeWithText("Undo this file?").assertExists()
        compose.onNodeWithText(
            "new.ts wasn't there before “Restyle the home page”, so it's deleted.",
            substring = true
        ).assertExists()
        compose.onNodeWithText("Deleted", useUnmergedTree = true).assertDoesNotExist()
        compose.onNodeWithText("Undo file").assertExists()
    }

    @Test
    fun `a renamed file goes back to its old name`() {
        ask(
            UndoPlan(files = 1, list = listOf(UndoFile("src/new.ts", from = "src/old.ts"))),
            UndoTarget.File("/p/src/new.ts", "new.ts", "src/new.ts")
        )
        compose.onNodeWithText(
            "new.ts goes back to being old.ts, as it was before “Restyle the home page”.",
            substring = true
        ).assertExists()
    }

    @Test
    fun `it says which files lpm can't put back`() {
        ask(UndoPlan(files = 2, covered = false, uncovered = listOf(".env")))
        compose.onNodeWithText("lpm has no copy of .env, so it stays as it is.", substring = true)
            .assertExists()
    }

    @Test
    fun `an older Mac's question has no list`() {
        ask(UndoPlan(files = 2))
        compose.onNodeWithText("2 files go back", substring = true).assertExists()
        compose.onNodeWithText("more files", substring = true).assertDoesNotExist()
    }
}
