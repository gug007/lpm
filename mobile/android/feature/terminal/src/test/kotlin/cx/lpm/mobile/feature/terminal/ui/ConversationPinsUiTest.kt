package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationPin
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.PlacedPin
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationPinActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A chat's pinned messages: their count on the prompt line, the way back to each, and pinning one. */
@RunWith(RobolectricTestRunner::class)
class ConversationPinsUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    /** Turns long enough to fill screens; the first words of each are folded with its work. */
    private val turns = (0 until 40).flatMap { turn ->
        listOf(
            ConversationItem("p$turn", Kind.Prompt("Question $turn", 0)),
            ConversationItem("e$turn", Kind.Text("Looking at $turn")),
            ConversationItem(
                "s$turn",
                Kind.Tool(
                    ConversationTool(
                        "run",
                        "Ran",
                        "ls",
                        true,
                        "",
                        null,
                        null,
                        "",
                        ConversationTool.State.Done
                    )
                )
            ),
            ConversationItem("a$turn", Kind.Text("Answer $turn\n\nThe rest of it."))
        )
    }

    private var state by mutableStateOf(chat(turns, emptyList()))

    private fun chat(
        items: List<ConversationItem>,
        pins: List<ConversationPin>?
    ): ConversationUiState {
        val rows = ConversationRow.rows(items)
        val more = items.size < turns.size
        return ConversationUiState(
            items = items,
            rows = rows,
            more = more,
            loaded = true,
            pins = pins,
            placed = PlacedPin.place(pins.orEmpty(), rows, more)
        )
    }

    private fun pins(vararg ids: String) =
        ids.map { ConversationPin(it, label = "Pin $it", preview = "About $it") }

    private fun show() = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationScreen(
                state = state,
                background = Color.Black,
                actions = ConversationActions(),
                pins = ConversationPinActions(
                    onPin = { id, _, text -> events += "pin $id $text" },
                    onUnpin = { events += "unpin $it" },
                    loadBack = {
                        events += "back to $it"
                        state = chat(turns, state.pins)
                        true
                    }
                )
            )
        }
    }

    private fun go(count: String, pin: String) {
        compose.onNodeWithText(count).performClick()
        compose.onNodeWithText("Pin $pin").performClick()
        compose.waitForIdle()
    }

    private fun line(prompt: String) =
        compose.onNodeWithContentDescription("Back to the prompt: $prompt")

    @Test
    fun `the count on the prompt line goes to any pin`() {
        state = chat(turns, pins("a3", "a20", "a30"))
        show()
        go("3 pins", "a30")
        compose.onNodeWithText("Question 31", substring = true).assertIsDisplayed()
        go("3 pins", "a3")
        compose.onNodeWithText("Answer 3", substring = true).assertIsDisplayed()
        line("Question 3").assertIsDisplayed()
    }

    @Test
    fun `the prompt line steps from one prompt to the next, with pins or without`() {
        for (pinned in listOf(emptyList(), pins("a3"))) {
            state = chat(turns, pinned)
            if (pinned.isEmpty()) show()
            compose.waitForIdle()
            compose.onNodeWithContentDescription("Next Prompt").assertIsNotEnabled()
            repeat(6) {
                compose.onNodeWithContentDescription("Previous Prompt").performClick()
                compose.waitForIdle()
            }
            val at = (30..38).first { turn ->
                compose.onAllNodesWithContentDescription("Back to the prompt: Question $turn")
                    .fetchSemanticsNodes().isNotEmpty()
            }
            compose.onNodeWithText("Question $at").assertIsDisplayed()
            compose.onNodeWithContentDescription("Previous Prompt").performClick()
            compose.waitForIdle()
            line("Question ${at - 1}").assertIsDisplayed()
            compose.onNodeWithContentDescription("Next Prompt").performClick()
            compose.waitForIdle()
            line("Question $at").assertIsDisplayed()
            compose.onNodeWithContentDescription("Scroll to Latest").performClick()
            compose.waitForIdle()
        }
    }

    @Test
    fun `a message folded into its turn's work is opened to`() {
        state = chat(turns, pins("e10"))
        show()
        compose.onNodeWithText("Looking at 10").assertDoesNotExist()
        go("1 pin", "e10")
        compose.onNodeWithText("Looking at 10").assertIsDisplayed()
    }

    @Test
    fun `a message further back than what's loaded is loaded back to`() {
        state = chat(turns.drop(100), pins("a2"))
        show()
        go("1 pin", "a2")
        assertEquals(listOf("back to a2"), events)
        compose.onNodeWithText("Answer 2", substring = true).assertIsDisplayed()
    }

    @Test
    fun `the list has every pin, to unpin`() {
        state = chat(turns, pins("a3", "a20"))
        show()
        compose.onNodeWithText("2 pins").performClick()
        compose.onNodeWithText("Pin a3").assertExists()
        compose.onAllNodesWithContentDescription("Unpin").onFirst().performClick()
        assertEquals(listOf("unpin a3"), events)
    }

    @Test
    fun `a prompt is pinned from its menu and a reply from More`() {
        show()
        compose.onNodeWithText("Question 39").performSemanticsAction(SemanticsActions.OnLongClick)
        compose.onNode(hasText("Pin")).performClick()
        compose.onNodeWithContentDescription("Pin").assertDoesNotExist()
        compose.onAllNodesWithContentDescription("More").onFirst().performClick()
        compose.onNode(hasText("Pin")).performClick()
        assertEquals(2, events.size)
        assertEquals("pin p39 Question 39", events.first())
    }

    @Test
    fun `nothing pins where the Mac can't keep them`() {
        state = chat(turns, null)
        show()
        compose.onAllNodesWithContentDescription("More").onFirst().performClick()
        compose.onNode(hasText("Copy as Markdown")).assertExists()
        compose.onNode(hasText("Pin")).assertDoesNotExist()
    }
}
