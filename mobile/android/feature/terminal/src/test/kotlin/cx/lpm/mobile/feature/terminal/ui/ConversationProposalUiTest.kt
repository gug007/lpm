package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** A proposed plan: a card while it waits on the reader, then a line. */
@RunWith(RobolectricTestRunner::class)
class ConversationProposalUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun show(state: String, live: Boolean, ask: () -> AgentAsk? = { null }) {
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
                    actions = ConversationActions(
                        ask = ask,
                        onPick = { option, _ -> events += "pick ${option.key}" },
                        onAnswerInComposer = {
                            events += "write ${it.key}"
                            true
                        },
                        onFocusComposer = { events += "focus" }
                    )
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

    private fun approval(question: String = "Would you like to proceed?", plan: Boolean = true) =
        AgentAsk(
            AgentDialogRead(
                "web",
                "t1",
                "k",
                1,
                AgentDialog(
                    "d",
                    question,
                    emptyList(),
                    listOf(
                        AgentDialogOption("1", "Yes, and auto-accept edits", "", typed = false),
                        AgentDialogOption(
                            "2",
                            "Tell Claude what to change",
                            "",
                            typed = true,
                            input = true,
                            approves = plan
                        )
                    )
                )
            ),
            input = true
        )

    @Test
    fun `its page asks the question it waits on, and a yes closes it once it's gone`() {
        var ask by mutableStateOf<AgentAsk?>(approval())
        show("running", live = true) { ask }
        compose.onNodeWithContentDescription("Open Plan").performClick()
        compose.onNodeWithText("Would you like to proceed?").assertExists()
        compose.onNodeWithContentDescription("Option 1: Yes, and auto-accept edits").performClick()
        assertEquals(listOf("pick 1"), events)
        ask = null
        compose.waitForIdle()
        compose.onNodeWithText("Proposed Plan").assertDoesNotExist()
        assertEquals("a yes leaves the message box alone", listOf("pick 1"), events)
    }

    @Test
    fun `what to change is written in the message box`() {
        show("running", live = true) { approval() }
        compose.onNodeWithContentDescription("Open Plan").performClick()
        compose.onNodeWithContentDescription("Option 2: Tell Claude what to change").performClick()
        compose.waitForIdle()
        assertEquals("write 2", events.first())
        compose.onNodeWithText("Would you like to proceed?").assertDoesNotExist()
    }

    @Test
    fun `its page leaves another question to the card`() {
        show("running", live = true) {
            approval("Do you want to make this edit?", plan = false)
        }
        compose.onNodeWithContentDescription("Open Plan").performClick()
        compose.onNodeWithText("Proposed Plan").assertExists()
        compose.onNodeWithText("Do you want to make this edit?").assertDoesNotExist()
    }
}
