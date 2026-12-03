package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.SemanticsProperties.StateDescription
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import cx.lpm.mobile.feature.terminal.conversation.preview
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** What other Claude sessions on the agent's team sent it, as the conversation draws it. */
@RunWith(RobolectricTestRunner::class)
class ConversationTeammatesUiTest {
    @get:Rule
    val compose = createComposeRule()

    private fun teammates(messages: String): ConversationItem {
        val json = """{"id":"w","kind":"teammate","messages":[$messages]}"""
        return ConversationItem.parse(Json.parseToJsonElement(json).jsonObject)!!
    }

    private fun show(vararg items: ConversationItem) = compose.setContent {
        LpmTheme(darkTheme = true) {
            ConversationScreen(
                state = ConversationUiState(
                    items = items.toList(),
                    rows = ConversationRow.rows(items.toList()),
                    loaded = true
                ),
                background = Color.Black,
                actions = ConversationActions()
            )
        }
    }

    @Test
    fun `one message is a card with its state and Copy, its long words folded until Show All`() {
        show(
            teammates(
                """{"from":"ios-port","color":"green","state":"finished","summary":"Port done",
                    "text":"All tests pass.\nThe parity flows too."}"""
            )
        )
        compose.onNodeWithText("ios-port").assertExists()
        compose.onNodeWithText("Finished").assertExists()
        compose.onNodeWithText("Port done").assertExists()
        compose.onNodeWithText("Show All")
            .assert(SemanticsMatcher.expectValue(StateDescription, "Collapsed"))
            .performClick()
        compose.onNodeWithText("Show Less").assertExists()
        compose.onNodeWithContentDescription("Copy").performClick()
        compose.onNodeWithContentDescription("Copied").assertExists()
    }

    @Test
    fun `a failed one says it stopped, in red and in full`() {
        show(teammates("""{"from":"docs","state":"failed","text":"Build broke.\nSee the log."}"""))
        compose.onNodeWithText("Stopped").assertExists()
        compose.onNodeWithText("Build broke.\nSee the log.").assertExists()
        compose.onNodeWithText("Show All").assertDoesNotExist()
    }

    @Test
    fun `a teammate going idle with nothing to say is a quiet line`() {
        show(teammates("""{"from":"docs","color":"teal","state":"idle"}"""))
        compose.onNodeWithText("docs went idle", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("Idle").assertDoesNotExist()
    }

    @Test
    fun `several are one card with a line each, which opens to the whole message`() {
        show(
            teammates(
                """{"from":"ios-port","state":"finished","text":"Tests pass."},
                   {"from":"","state":"idle"}"""
            )
        )
        compose.onNodeWithText("2 teammate messages").assertExists()
        compose.onNodeWithContentDescription("Teammate, went idle").assertIsNotEnabled()
        compose.onNodeWithContentDescription("ios-port, Finished, Tests pass.")
            .assert(SemanticsMatcher.expectValue(StateDescription, "Collapsed"))
            .performClick()
        compose.onNodeWithText("Copy").assertExists()
    }

    @Test
    fun `an entry from the team in a few words`() {
        val woke = teammates(
            """{"from":"ios-port","color":"blue","state":"finished","text":"Tests pass."},
               {"from":"web","summary":"Docs\nok","text":"**Long** report"}"""
        )
        assertEquals("ios-port: Tests pass. · web: Docs ok", woke.preview())
    }
}
