package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** A long reply is read from its first line once its turn is over. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class ConversationReplyLandsUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val earlier = (1..8).flatMap {
        listOf(
            ConversationItem("p$it", Kind.Prompt("Question $it", 0)),
            ConversationItem("t$it", Kind.Text("Answer $it"))
        )
    }
    private val long = ConversationItem(
        "t8",
        Kind.Text((1..40).joinToString("\n\n") { "Paragraph $it of the report." })
    )
    private var state by mutableStateOf(state(earlier.dropLast(1), live = true))

    private fun state(items: List<ConversationItem>, live: Boolean) = ConversationUiState(
        items = items,
        rows = ConversationRow.rows(items, live = live),
        loaded = true,
        paced = live
    )

    private fun show() = compose.setContent {
        LpmTheme(darkTheme = true) {
            Box(Modifier.height(600.dp)) {
                ConversationScreen(state, Color.Black, ConversationActions())
            }
        }
    }

    private fun jump() = compose.onNodeWithContentDescription("Scroll to Latest")

    private fun ends(reply: ConversationItem) {
        val all = earlier.dropLast(1) + reply
        state = state(all, live = true)
        compose.waitForIdle()
        jump().assertDoesNotExist()
        state = state(all, live = false)
        compose.waitForIdle()
    }

    @Test
    fun `one taller than the chat opens at its first line, under the pinned prompt`() {
        show()
        ends(long)
        compose.onNodeWithText("Paragraph 1 of the report.").assertIsDisplayed()
        compose.onNodeWithText("Paragraph 40 of the report.").assertIsNotDisplayed()
        val top = compose.onNodeWithText(
            "Paragraph 1 of the report."
        ).getUnclippedBoundsInRoot().top
        assertTrue("$top", top in 34.dp..60.dp)
        jump().assertExists()
    }

    @Test
    fun `one that fits leaves the end in view`() {
        show()
        ends(ConversationItem("t8", Kind.Text("Answer 8")))
        compose.onNodeWithText("Answer 8").assertIsDisplayed()
        jump().assertDoesNotExist()
    }

    @Test
    fun `a reader who scrolled away stays where they are`() {
        show()
        val all = earlier.dropLast(1) + long
        state = state(all, live = true)
        compose.waitForIdle()
        compose.onNode(hasScrollToIndexAction()).performTouchInput {
            swipeDown(startY = height * 0.5f, endY = height * 0.8f, durationMillis = 400)
        }
        compose.waitForIdle()
        val before = compose.onNodeWithText(
            "Paragraph 30 of the report."
        ).getUnclippedBoundsInRoot()
        state = state(all, live = false)
        compose.waitForIdle()
        compose.onNodeWithText("Paragraph 1 of the report.").assertIsNotDisplayed()
        val after = compose.onNodeWithText("Paragraph 30 of the report.").getUnclippedBoundsInRoot()
        assertTrue("$before $after", kotlin.math.abs((before.top - after.top).value) < 60)
    }
}
