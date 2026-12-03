package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.ConversationStore
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.ConversationTool.State
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What keeps a conversation from jumping about as it changes under the reader. */
@RunWith(RobolectricTestRunner::class)
class ConversationSteadyTest {
    @get:Rule
    val compose = createComposeRule()

    private fun state(items: List<ConversationItem>) = ConversationUiState(
        items = items,
        rows = ConversationRow.rows(items),
        loaded = true
    )

    private fun run(state: State) = ConversationItem(
        "x1",
        Kind.Tool(
            ConversationTool("run", "Ran", "npm test", true, "", null, null, "", state)
        )
    )

    @Test
    fun `the end stays in view as the room shrinks and the last entry grows`() {
        val earlier = (1..20).flatMap {
            listOf(
                ConversationItem("p$it", Kind.Prompt("Question $it", 0)),
                ConversationItem("t$it", Kind.Text("Answer $it"))
            )
        }
        var height by mutableStateOf(900.dp)
        var state by mutableStateOf(state(earlier))
        compose.setContent {
            LpmTheme(darkTheme = true) {
                Box(Modifier.height(height)) {
                    ConversationScreen(state, Color.Black, ConversationActions())
                }
            }
        }
        compose.onNodeWithText("Answer 20").assertIsDisplayed()

        height = 400.dp
        compose.onNodeWithText("Answer 20").assertIsDisplayed()

        val longer = "Answer 20\n\n" + (1..12).joinToString("\n\n") { "More, part $it." } +
            "\n\nThe end of it."
        state = state(earlier.dropLast(1) + ConversationItem("t20", Kind.Text(longer)))
        compose.onNodeWithText("The end of it.").assertIsDisplayed()
        compose.onNodeWithContentDescription("Scroll to Latest").assertDoesNotExist()
    }

    @Test
    fun `an opened step keeps what it showed until what it has now comes in`() {
        val details = mutableStateMapOf<String, ConversationDetail>()
        val held = mutableStateMapOf<String, ConversationDetail.Parts>()
        val running = run(State.Running)
        val output = { text: String ->
            ConversationDetail.Parts(
                listOf(ConversationPart("Output", ConversationPart.Style.Code, text))
            )
        }
        details[ConversationStore.detailKey(TERM, running)] = output("3 passed so far")
        held["$TERM/x1"] = output("3 passed so far")
        var state by mutableStateOf(state(listOf(running)))
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ConversationScreen(
                    state,
                    Color.Black,
                    ConversationActions(
                        detail = { ConversationStore.detail(details, held, TERM, it) }
                    )
                )
            }
        }
        compose.onNodeWithContentDescription("Ran npm test", substring = true).performClick()
        compose.onNodeWithText("3 passed so far").assertIsDisplayed()

        val done = run(State.Done)
        state = state(listOf(done))
        details[ConversationStore.detailKey(TERM, done)] = ConversationDetail.Loading
        compose.onNodeWithText("3 passed so far").assertIsDisplayed()

        details[ConversationStore.detailKey(TERM, done)] = output("23 passed")
        compose.onNodeWithText("23 passed").assertIsDisplayed()
        compose.onNodeWithText("3 passed so far").assertDoesNotExist()
    }

    private companion object {
        const val TERM = "t-1"
    }
}
