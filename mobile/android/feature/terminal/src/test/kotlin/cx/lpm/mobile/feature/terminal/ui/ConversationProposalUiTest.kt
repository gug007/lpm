package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.ui.graphics.Color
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
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A proposed plan: a card while it waits on the reader, then a line. */
@RunWith(RobolectricTestRunner::class)
class ConversationProposalUiTest {
    @get:Rule
    val compose = createComposeRule()

    private fun show(state: String, live: Boolean) {
        val items = listOf(
            """{"id":"q","kind":"prompt","text":"Plan the release"}""",
            """{"id":"p1","kind":"tool","what":"other","verb":"Proposing a plan",""" +
                """"state":"$state","plan":"# Ship it\n\n1. Build\n2. Test"}"""
        ).map { ConversationItem.parse(Json.parseToJsonElement(it).jsonObject)!! }
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ConversationScreen(
                    state = ConversationUiState(
                        items = items,
                        rows = ConversationRow.rows(items, live = live),
                        loaded = true,
                        paced = live
                    ),
                    background = Color.Black,
                    actions = ConversationActions()
                )
            }
        }
    }

    @Test
    fun `one waiting for approval stands whole`() {
        show("running", live = true)
        compose.onNodeWithText("Waiting for your approval").assertExists()
        compose.onNodeWithText("Build").assertExists()
    }

    @Test
    fun `one approved is a line that opens to it`() {
        show("done", live = false)
        compose.onNodeWithText("Build").assertDoesNotExist()
        compose.onNodeWithContentDescription("Plan, Ship it, 2 steps, Approved").performClick()
        compose.onNodeWithText("Build").assertExists()
        compose.onNodeWithContentDescription("Copy Plan").assertExists()
    }
}
