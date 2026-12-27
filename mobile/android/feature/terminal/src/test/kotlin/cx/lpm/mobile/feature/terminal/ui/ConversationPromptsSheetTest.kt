package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.conversation.ConversationPinnedPrompt
import cx.lpm.mobile.feature.terminal.conversation.ConversationPromptLine
import cx.lpm.mobile.feature.terminal.conversation.ConversationPromptLine.Prompt
import cx.lpm.mobile.feature.terminal.conversation.ConversationPromptsSheet
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** The chat's prompts, to go to one of (the desktop's ConversationPromptList.test.tsx). */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class ConversationPromptsSheetTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun prompts(count: Int) = (1..count).map { Prompt("p$it", "Ask number $it", null) }

    private fun show(prompts: List<Prompt>, reading: String?) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationPromptsSheet(
                prompts,
                reading,
                onGo = { events += "go $it" },
                onDismiss = { events += "dismiss" }
            )
        }
    }

    @Test
    fun `lists them in order, the one being read marked, and goes to one tapped`() {
        show(prompts(3), reading = "p2")
        compose.onNodeWithText("Your Prompts").assertExists()
        compose.onNodeWithText("Ask number 2").assertIsSelected()
        compose.onNodeWithText("Ask number 1").assertIsNotSelected()
        compose.onNodeWithText("Filter Prompts").assertDoesNotExist()
        compose.onNodeWithText("Ask number 3").performClick()
        compose.waitForIdle()
        assertEquals(listOf("go p3", "dismiss"), events.sorted().reversed())
    }

    @Test
    fun `opens a long list at the one being read`() {
        show(prompts(80), reading = "p60")
        compose.onNodeWithText("Ask number 60").assertIsSelected()
        compose.onNodeWithText("Ask number 1").assertDoesNotExist()
    }

    @Test
    fun `more than ten can be filtered, by every word`() {
        show(prompts(11), reading = null)
        compose.onNode(hasSetTextAction()).performTextInput("11 ask")
        compose.onNodeWithText("Ask number 11").assertExists()
        compose.onNodeWithText("Ask number 2").assertDoesNotExist()
        compose.onNode(hasSetTextAction()).performTextInput("nothing ")
        compose.onNodeWithText("No Matches").assertExists()
        compose.onNodeWithText("No prompt here matches.").assertExists()
    }

    private fun line(several: Boolean) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationPinnedPrompt(
                ConversationPromptLine(Prompt("p1", "Fix it", null), several = several),
                seesEnd = false,
                onShow = {},
                onList = { events += "list" },
                onStep = {}
            )
        }
    }

    @Test
    fun `the line over the chat opens the list`() {
        line(several = true)
        compose.onNodeWithContentDescription("List Your Prompts").performClick()
        assertEquals(listOf("list"), events)
    }

    @Test
    fun `a chat with one prompt has no list`() {
        line(several = false)
        compose.onNodeWithContentDescription("List Your Prompts").assertDoesNotExist()
    }
}
