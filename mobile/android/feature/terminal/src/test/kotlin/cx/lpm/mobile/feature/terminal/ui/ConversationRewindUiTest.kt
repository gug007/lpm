package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.material3.Text
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.ConversationStopRecap
import cx.lpm.mobile.feature.terminal.conversation.ConversationRewindPrompt
import cx.lpm.mobile.feature.terminal.conversation.ConversationStopRecapCard
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What a rewind asks first, and what a stopped turn offers (the desktop's ConversationRewind). */
@RunWith(RobolectricTestRunner::class)
class ConversationRewindUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val picked = mutableListOf<Boolean>()

    private fun ask(files: ConversationRewind.Files) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationRewindPrompt(
                ConversationRewind.Plan("p", "Fix it", 0, 1, checkpoint = "cp", files = files),
                onRewind = { picked += it },
                onDismiss = {}
            )
        }
    }

    @Test
    fun `the chat's own changes go back alone, and another agent's stay`() {
        ask(ConversationRewind.Files(3, whole = false, others = true))
        compose.onNodeWithText(
            "3 files changed since then. lpm puts them back as they were before the prompt, what " +
                "commands changed included, and Claude forgets everything after it. Another " +
                "agent has worked in this folder since. Its changes stay."
        ).assertExists()
        compose.onNodeWithText("Code and Chat").performClick()
        assertEquals(listOf(true), picked)
    }

    @Test
    fun `it says when every file goes back`() {
        ask(ConversationRewind.Files(5, whole = true, others = true))
        compose.onNodeWithText(
            "5 files changed since then. lpm puts every file back as it was before the prompt, " +
                "changes made outside this chat included, and Claude forgets everything after " +
                "it. Another agent has worked in this folder since. Its changes go too."
        ).assertExists()
    }

    @Test
    fun `with nothing to put back it only rewinds the chat`() {
        ask(ConversationRewind.Files(0, whole = false, others = false))
        compose.onNodeWithText("Code and Chat").assertDoesNotExist()
        compose.onNodeWithText("Rewind").performClick()
        assertEquals(listOf(false), picked)
    }

    private fun stopped(onRewind: ((ConversationItem) -> Unit)?) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationStopRecapCard(
                ConversationStopRecap(
                    notice = ConversationItem("n", ConversationItem.Kind.Text("Stopped")),
                    prompt = ConversationItem("p", ConversationItem.Kind.Prompt("Fix it", 0)),
                    todos = null,
                    next = null,
                    changes = ConversationChanges(
                        listOf(ConversationChanges.File("/a.ts", "a.ts", 1, 0))
                    )
                ),
                said = "Stopped",
                next = true,
                onContinue = {},
                onRewind = onRewind
            ) { Text("Undo this turn") }
        }
    }

    @Test
    fun `a stopped turn offers one way to undo it`() {
        stopped {}
        compose.onNodeWithText("Undo Edits…").assertExists()
        compose.onNodeWithText("Undo this turn").assertDoesNotExist()
    }

    @Test
    fun `where the agent can't rewind, that's lpm's own`() {
        stopped(null)
        compose.onNodeWithText("Undo Edits…").assertDoesNotExist()
        compose.onNodeWithText("Undo this turn").assertExists()
    }
}
