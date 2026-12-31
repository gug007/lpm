package cx.lpm.mobile.feature.actions.editor

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ActionDraftProblemTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun anActionSaysWhatKeepsItFromBeingSaved() {
        val run = ActionDraft(name = "test", cmd = "npm test")
        val menu = ActionDraft(name = "test", kind = ActionKind.Menu)
        val problems = mutableListOf<String?>()
        compose.setContent {
            problems.clear()
            listOf(
                run,
                run.copy(name = " "),
                run.copy(name = "a:b"),
                run.copy(name = "lint"),
                run.copy(cmd = ""),
                menu,
                menu.copy(children = listOf(ChildDraft(cmd = "ls"), ChildDraft(label = "Lint")))
            ).forEach { problems += it.problemText(listOf("lint")) }
        }
        compose.waitForIdle()
        assertEquals(
            listOf(
                null,
                "Give this action a name.",
                "Names can't contain a colon.",
                "Another action already uses that name.",
                "Enter a command to run.",
                "Add at least one item with a command.",
                "Say what Lint runs, or remove it"
            ),
            problems
        )
    }
}
