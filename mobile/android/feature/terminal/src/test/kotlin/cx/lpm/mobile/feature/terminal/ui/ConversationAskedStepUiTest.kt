package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.feature.terminal.conversation.AskedStep
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationAskDock
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import cx.lpm.mobile.feature.terminal.conversation.LocalAskedStep
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The step a question asks about, in the chat and on the card over the composer. */
@RunWith(RobolectricTestRunner::class)
class ConversationAskedStepUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val asked = mutableListOf<String?>()

    private fun entry(json: String) =
        ConversationItem.parse(Json.parseToJsonElement(json).jsonObject)!!

    private val prompt = entry("""{"id":"p","kind":"prompt","text":"Go on"}""")

    private fun run(id: String, command: String, more: String = "") = entry(
        """{"id":"$id","kind":"tool","what":"run","verb":"Running","subject":"$command",""" +
            """"command":"$command","state":"running"$more}"""
    )

    private fun show(vararg items: ConversationItem, asked: AskedStep = AskedStep()) {
        val all = items.toList()
        compose.setContent {
            LpmTheme(darkTheme = true) {
                CompositionLocalProvider(LocalAskedStep provides asked) {
                    ConversationScreen(
                        state = ConversationUiState(
                            items = all,
                            rows = ConversationRow.rows(all, live = true),
                            loaded = true,
                            paced = true
                        ),
                        background = Color.Black,
                        actions = ConversationActions()
                    )
                }
            }
        }
    }

    @Test
    fun `a command waiting on a yes says so, with no clock, while the others run on`() {
        val began = System.currentTimeMillis() - 605_000
        show(
            prompt,
            run("a", "go vet ./...", ""","began":$began"""),
            run("b", "npm run migrate"),
            asked = AskedStep("b")
        )
        compose.onNodeWithContentDescription("Waiting for approval, npm run migrate").assertExists()
        compose.onNodeWithText("10m", substring = true, useUnmergedTree = true)
            .assertExists()
    }

    @Test
    fun `one let go on counts from then, not from when it was asked for`() {
        val now = System.currentTimeMillis()
        show(
            prompt,
            run("b", "npm run migrate").copy(at = now - 7_205_000),
            asked = AskedStep(answeredAt = mapOf("b" to now - 605_000))
        )
        compose.onNodeWithText("10m", substring = true, useUnmergedTree = true)
            .assertExists()
        compose.onNodeWithText("2h", substring = true, useUnmergedTree = true)
            .assertDoesNotExist()
    }

    @Test
    fun `a finished command says how long it took`() {
        show(
            prompt,
            entry(
                """{"id":"a","kind":"tool","what":"run","verb":"Ran","subject":"npm test",""" +
                    """"command":"npm test","state":"done","took":72}"""
            )
        )
        compose.onNodeWithContentDescription("Done, Ran npm test, took 1m 12s").assertExists()
    }

    private val dialog = AgentDialog(
        id = "d",
        question = "Do you want to proceed?",
        details = listOf("Bash command", "Create the table for the keys", "npm run migrate"),
        options = listOf(AgentDialogOption("1", "Yes", "", typed = false, selected = true)),
        place = "1 of 3"
    )

    @Test
    fun `the card says which of several it is, what the command is for, and its step`() {
        val all = listOf(prompt, run("a", "go vet ./..."), run("b", "npm run migrate"))
        compose.setContent {
            LpmTheme(darkTheme = true) {
                ConversationAskDock(
                    ConversationUiState(
                        items = all,
                        rows = ConversationRow.rows(all, live = true),
                        loaded = true,
                        agent = ProjectAgentRow(
                            id = "claude_t1",
                            state = AgentState.NeedsYou,
                            title = "Claude",
                            provider = "claude",
                            terminalId = "t1",
                            since = null,
                            until = null
                        ),
                        ask = AgentAsk(AgentDialogRead("web", "t1", "", 42, dialog))
                    ),
                    ConversationActions(
                        onAsked = { asked += it },
                        onAskGone = { asked += "gone" }
                    )
                )
            }
        }
        compose.onNodeWithText("1 of 3", substring = true).assertExists()
        compose.onNodeWithText("Create the table for the keys").assertExists()
        compose.onNodeWithText("Bash command").assertDoesNotExist()
        compose.waitForIdle()
        assertEquals(listOf<String?>("b"), asked)
    }
}
