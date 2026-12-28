package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertHeightIsEqualTo
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.height
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationAskDock
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import cx.lpm.mobile.feature.terminal.conversation.trayRoom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** The question pinned over the composer: the desktop's ConversationAskDock. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h891dp")
class ConversationAskDockTest {
    @get:Rule
    val compose = createComposeRule()

    private val sent = mutableListOf<String>()

    private val waiting = ProjectAgentRow(
        id = "claude_t1",
        state = AgentState.NeedsYou,
        title = "Claude",
        provider = "claude",
        terminalId = "t1",
        since = null,
        until = null
    )

    private fun state(reply: String, agent: ProjectAgentRow? = null) = ConversationUiState(
        items = listOf(ConversationItem("t", Kind.Text(reply))),
        loaded = true,
        agent = agent
    )

    private fun asks(lines: Int) = AgentAsk(
        AgentDialogRead(
            "web",
            "t1",
            "",
            42,
            AgentDialog(
                id = "d",
                question = "Do you want to make this edit?",
                details = List(lines) { "line $it" },
                options = listOf(
                    AgentDialogOption("1", "Yes", "", typed = false, selected = true),
                    AgentDialogOption("2", "No", "", typed = false)
                )
            )
        )
    )

    private fun show(state: ConversationUiState, height: Dp = 600.dp, away: Boolean = false) =
        compose.setContent {
            LpmTheme(darkTheme = true) {
                Column(
                    Modifier
                        .width(390.dp)
                        .height(height)
                ) {
                    Spacer(Modifier.weight(1f))
                    ConversationAskDock(
                        state,
                        ConversationActions(
                            onSend = {
                                sent += it
                                true
                            }
                        ),
                        Modifier.testTag("dock"),
                        away = away
                    )
                }
            }
        }

    @Test
    fun `what Claude asks shows over a helper's chat too`() {
        show(state("Working on it.", waiting).copy(ask = asks(1)), away = true)
        compose.onNodeWithText("Do you want to make this edit?").assertIsDisplayed()
        compose.onNodeWithContentDescription("Option 1: Yes").assertIsDisplayed()
    }

    @Test
    fun `a reply's question stays in its own chat`() {
        show(state("Tests pass. Should I push it?"), away = true)
        compose.onNodeWithTag("dock").assertDoesNotExist()
    }

    @Test
    fun `a long list of agents over a question scrolls to leave it its room`() {
        var asking by mutableStateOf(true)
        compose.setContent {
            LpmTheme(darkTheme = true) {
                Column(
                    Modifier
                        .width(390.dp)
                        .height(300.dp)
                ) {
                    Spacer(Modifier.weight(1f))
                    Spacer(
                        Modifier
                            .testTag("tray")
                            .trayRoom(asking)
                            .verticalScroll(rememberScrollState())
                            .height(190.dp)
                    )
                    if (asking) {
                        ConversationAskDock(
                            state("", waiting).copy(ask = asks(2)),
                            ConversationActions(),
                            Modifier.testTag("dock")
                        )
                    }
                }
            }
        }
        compose.onNodeWithTag("tray").assertHeightIsEqualTo(105.dp)
        assertTrue(compose.onNodeWithTag("dock").getUnclippedBoundsInRoot().height > 150.dp)
        asking = false
        compose.onNodeWithTag("tray").assertHeightIsEqualTo(190.dp)
    }

    @Test
    fun `a finished reply's question is named beside its answers, which go once`() {
        show(state("Tests pass. Should I push it?"))
        compose.onNodeWithText("Push it?").assertIsDisplayed()
        compose.onNodeWithText("Yes").performClick()
        compose.onNodeWithText("Sent").assertIsDisplayed()
        assertEquals(listOf("Yes"), sent)
    }

    @Test
    fun `a reply's question folds to its line and opens again`() {
        show(state("Tests pass. Should I push it?"))
        compose.onNodeWithContentDescription("Fold the Question").performClick()
        compose.onNodeWithText("Yes").assertDoesNotExist()
        compose.onNodeWithContentDescription("Show Claude's question: Push it?").performClick()
        compose.onNodeWithText("Yes").assertIsDisplayed()
    }

    @Test
    fun `a finished reply's question with nothing to pick stays in the reply`() {
        show(state("Which port should the server use?"))
        compose.onNodeWithTag("dock").assertDoesNotExist()
    }

    @Test
    fun `a waiting agent's question points to the composer and the terminal's screen`() {
        show(state("Which port should the server use?", waiting).copy(screen = listOf("› 3000")))
        compose.onNodeWithText("Reply below…").assertIsDisplayed()
        compose.onNodeWithText("› 3000").assertDoesNotExist()
        compose.onNodeWithContentDescription("Terminal Screen").performClick()
        compose.onNodeWithText("› 3000").assertIsDisplayed()
    }

    @Test
    fun `the question on the terminal comes before the reply's`() {
        show(state("Should I push it?", waiting).copy(ask = asks(1)))
        compose.onNodeWithText("Do you want to make this edit?").assertIsDisplayed()
        compose.onNodeWithText("Push it?").assertDoesNotExist()
    }

    @Test
    fun `an answer on its way leaves nothing to ask`() {
        show(
            state("Should I push it?", waiting).copy(sending = listOf(PendingPrompt("s", "Yes")))
        )
        compose.onNodeWithTag("dock").assertDoesNotExist()
    }

    @Test
    fun `a long question keeps to part of the screen with its answers in view`() {
        show(state("Working on it.", waiting).copy(ask = asks(60)))
        compose.onNodeWithTag("dock").assertHeightIsEqualTo(480.dp)
        compose.onNodeWithContentDescription("Option 1: Yes").assertIsDisplayed()
        compose.onNodeWithContentDescription("Option 2: No").assertIsDisplayed()
        val dock = compose.onNodeWithTag("dock").getUnclippedBoundsInRoot()
        val no = compose.onNodeWithContentDescription("Option 2: No").getUnclippedBoundsInRoot()
        assertTrue("$no in $dock", no.bottom <= dock.bottom)
    }

    @Test
    fun `a short question takes only what it needs`() {
        show(state("Working on it.", waiting).copy(ask = asks(1)))
        val dock = compose.onNodeWithTag("dock").getUnclippedBoundsInRoot()
        assertTrue("${dock.height}", dock.height < 320.dp)
    }

    @Test
    fun `answering from further back returns to the end, after an earlier message too`() {
        fun chat(items: List<ConversationItem>) =
            ConversationUiState(items = items, rows = ConversationRow.rows(items), loaded = true)

        val items = List(20) {
            listOf(
                ConversationItem("p$it", Kind.Prompt("Question $it", 0)),
                ConversationItem("t$it", Kind.Text("Answer $it"))
            )
        }.flatten()
        var state by mutableStateOf(chat(items))
        val actions = ConversationActions(
            onSend = {
                state = state.copy(sending = listOf(PendingPrompt("s", it)))
                true
            }
        )
        compose.setContent {
            LpmTheme(darkTheme = true) {
                Column(
                    Modifier
                        .width(390.dp)
                        .height(600.dp)
                ) {
                    ConversationScreen(
                        state,
                        Color.Black,
                        actions,
                        Modifier
                            .weight(1f)
                            .testTag("chat")
                    )
                    ConversationAskDock(state, actions, Modifier.testTag("dock"))
                }
            }
        }
        compose.runOnIdle { actions.onSend("Ship it") }
        compose.onNodeWithText("Ship it").assertIsDisplayed()
        state = chat(
            items + ConversationItem("p", Kind.Prompt("Ship it", 0)) +
                ConversationItem("ask", Kind.Text("Tests pass. Should I push it?"))
        )
        repeat(3) {
            compose.onNodeWithTag("chat")
                .performTouchInput { swipeDown(startY = height * 0.3f, endY = height * 0.9f) }
        }
        compose.onNodeWithContentDescription("Scroll to Latest").assertIsDisplayed()
        compose.onNodeWithText("Push it?").assertIsDisplayed()

        compose.onNodeWithText("Yes").performClick()
        compose.onNodeWithTag("dock").assertDoesNotExist()
        compose.onNodeWithText("Should I push it?", substring = true).assertIsDisplayed()
        compose.onNodeWithContentDescription("Scroll to Latest").assertDoesNotExist()
    }
}
