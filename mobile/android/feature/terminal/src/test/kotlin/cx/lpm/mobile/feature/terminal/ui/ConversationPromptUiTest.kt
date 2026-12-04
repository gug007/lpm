package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.PromptOrigin
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationQuoteSource
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A sent prompt: where it came from, what it was made of, and one that never got there. */
@RunWith(RobolectricTestRunner::class)
class ConversationPromptUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun items(vararg items: ConversationItem) = ConversationUiState(
        items = items.toList(),
        rows = ConversationRow.rows(items.toList()),
        loaded = true
    )

    private fun show(state: ConversationUiState) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationScreen(
                state = state,
                background = Color.Black,
                actions = ConversationActions(
                    onCompose = { events += "compose $it" },
                    onSend = {
                        events += "send $it"
                        true
                    },
                    quoteSource = { quote, prompt ->
                        ConversationQuoteSource.find(quote, prompt, state.items, "Claude")
                    },
                    onShowItem = { events += "show $it" },
                    onDismissSending = { events += "dismiss $it" }
                )
            )
        }
    }

    @Test
    fun `a prompt says where it came from`() {
        val origin = PromptOrigin(PromptOrigin.Via.Automation, "nightly")
        show(items(ConversationItem("p", Kind.Prompt("go", 0), origin = origin)))
        compose.onNodeWithText("Automation · nightly").assertExists()
    }

    @Test
    fun `a prompt that never reached the agent can go again, be edited or put away`() {
        show(items().copy(sending = listOf(PendingPrompt("s1", "ship it", failed = true))))
        compose.onNodeWithText("Didn't reach the agent").assertExists()
        compose.onNodeWithText("Sending…").assertDoesNotExist()
        compose.onNodeWithText("Retry").performClick()
        compose.onNodeWithText("Edit").performClick()
        compose.onNodeWithText("Dismiss").performClick()
        assertEquals(
            listOf("send ship it", "dismiss s1", "compose ship it", "dismiss s1", "dismiss s1"),
            events
        )
    }

    @Test
    fun `a prompt that never got there doesn't wait for an answer`() {
        val failed = items().copy(sending = listOf(PendingPrompt("s1", "ship it", failed = true)))
        assertFalse(failed.awaiting)
    }

    @Test
    fun `a captured block is a chip that shows what was sent`() {
        val text = "Fix the failing build\napi service logs:\n```\nType error\nat a.ts:3\n```"
        show(items(ConversationItem("p", Kind.Prompt(text, 0))))
        compose.onNodeWithText("Fix the failing build").assertExists()
        compose.onAllNodesWithText("Type error", substring = true).assertCountEquals(0)
        compose.onNodeWithContentDescription("Service logs api").performClick()
        compose.onNodeWithText("api · logs · 2 lines").assertExists()
        compose.onNodeWithText("api service logs:", substring = true).assertExists()
    }

    @Test
    fun `a slash command leads the words`() {
        show(items(ConversationItem("p", Kind.Prompt("/lpm-memory auth-refactor", 0))))
        compose.onNodeWithText(" /lpm-memory  auth-refactor").assertExists()
    }

    @Test
    fun `a quote names the reply it came from and goes back to it`() {
        show(
            items(
                ConversationItem("r1", Kind.Text("The migration **drops** the table first.")),
                ConversationItem(
                    "p1",
                    Kind.Prompt("> The migration drops the table first.\n\nSafe?", 0)
                )
            )
        )
        compose.onNodeWithText("Safe?").assertExists()
        compose.onNode(hasText("Claude") and hasClickAction()).performClick()
        assertEquals(listOf("show r1"), events)
    }
}
