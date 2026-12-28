package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** Where the reader of a chat is once they send a prompt from up in it. */
@RunWith(RobolectricTestRunner::class)
class ConversationStayUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val earlier = (1..20).flatMap {
        listOf(
            ConversationItem("p$it", Kind.Prompt("Question $it", 0)),
            ConversationItem("t$it", Kind.Text("Answer $it"))
        )
    }
    private val asked = ConversationItem("p21", Kind.Prompt("Question 21", 0))
    private val held = mutableListOf<Set<String>>()
    private var state by mutableStateOf(state(earlier))

    private fun state(items: List<ConversationItem>) = ConversationUiState(
        items = items,
        rows = ConversationRow.rows(items),
        loaded = true,
        liveTurn = "p20"
    )

    private fun sending(stay: Boolean, failed: Boolean = false) = state(earlier).copy(
        sending = listOf(PendingPrompt("s", "Question 21", failed = failed, stay = stay))
    )

    /** Scrolled up from the end, with an answer on screen to watch. */
    private fun readUp() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                Box(Modifier.height(600.dp)) {
                    ConversationScreen(
                        state,
                        Color.Black,
                        ConversationActions(),
                        onHoldTurns = { held += it }
                    )
                }
            }
        }
        compose.onNode(hasScrollToIndexAction()).performTouchInput {
            swipeDown(startY = height * 0.5f, endY = height * 0.95f, durationMillis = 400)
        }
        compose.waitForIdle()
        jump().assertExists()
        held.clear()
    }

    private fun jump() = compose.onNodeWithContentDescription("Scroll to Latest")

    private fun jumpSays() =
        jump().fetchSemanticsNode().config.getOrNull(SemanticsProperties.StateDescription)

    private fun shownAnswer(): Pair<String, Float> = earlier
        .mapNotNull { (it.kind as? Kind.Text)?.text }
        .firstNotNullOf { words ->
            val node = compose.onNodeWithText(words)
            runCatching { node.assertIsDisplayed() }.getOrNull()
                ?.let { words to it.getUnclippedBoundsInRoot().top.value }
        }

    @Test
    fun `sent without scrolling, the reader stays put as it goes out and lands`() {
        readUp()
        val reading = shownAnswer()

        state = sending(stay = true)
        compose.waitForIdle()
        assertEquals(reading, shownAnswer())
        assertEquals("Sent", jumpSays())
        assertEquals(listOf(setOf("p20")), held)
        compose.mainClock.advanceTimeBy(2_000)
        compose.waitForIdle()
        assertEquals("", jumpSays().orEmpty())

        state = state(earlier + asked)
        compose.waitForIdle()
        assertEquals(reading, shownAnswer())

        jump().performClick()
        compose.onNodeWithText("Question 21").assertIsDisplayed()
        assertEquals(emptySet<String>(), held.last())
    }

    @Test
    fun `sent as always, it takes the reader to the end`() {
        readUp()
        state = sending(stay = false)
        compose.onNodeWithText("Question 21").assertIsDisplayed()
        jump().assertDoesNotExist()
    }

    @Test
    fun `another sent while the first still waits takes the reader to the end too`() {
        val first = PendingPrompt("s", "Question 21", queued = true)
        state = state(earlier).copy(sending = listOf(first))
        readUp()
        val reading = shownAnswer()

        state = state.copy(sending = listOf(first, PendingPrompt("t", "Quietly", stay = true)))
        compose.waitForIdle()
        assertEquals(reading, shownAnswer())

        state = state.copy(sending = state.sending + PendingPrompt("u", "Question 22"))
        compose.onNodeWithText("Question 22").assertIsDisplayed()
        jump().assertDoesNotExist()
    }

    @Test
    fun `one that never reached the agent says so from up there`() {
        readUp()
        state = sending(stay = true, failed = true)
        compose.waitForIdle()
        assertEquals("Didn't reach the agent", jumpSays())
    }

    @Test
    fun `sent from the end, it stays in view like any other`() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                Box(Modifier.height(600.dp)) {
                    ConversationScreen(state, Color.Black, ConversationActions())
                }
            }
        }
        state = sending(stay = true)
        compose.onNodeWithText("Question 21").assertIsDisplayed()
        jump().assertDoesNotExist()
        assertNull(held.firstOrNull())
    }
}
