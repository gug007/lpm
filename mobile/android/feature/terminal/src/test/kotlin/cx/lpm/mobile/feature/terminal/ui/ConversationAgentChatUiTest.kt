package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.ConversationViewMode
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TrayAgent
import cx.lpm.mobile.core.model.string
import cx.lpm.mobile.core.testing.MainDispatcherRule
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.terminal.conversation.AgentChatViewModel
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationAgentChat
import cx.lpm.mobile.feature.terminal.conversation.ConversationTarget
import cx.lpm.mobile.feature.terminal.conversation.LocalConversationView
import cx.lpm.mobile.feature.terminal.undo.UndoTurnViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The own chat of an agent the tab's one sent off. */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
class ConversationAgentChatUiTest {
    @get:Rule(order = 0)
    val main = MainDispatcherRule()

    @get:Rule(order = 1)
    val compose = createComposeRule()

    private val agent = TrayAgent(
        "call",
        ConversationTool(
            what = "other",
            verb = "Ran agent",
            subject = "Count the log",
            code = false,
            path = "",
            added = null,
            removed = null,
            note = "",
            state = ConversationTool.State.Done
        ),
        at = null,
        state = TrayAgent.State.Back
    )

    private val target = ConversationTarget("t-1", "api", SessionKey.Live)

    private fun show(t: TestSession, view: ConversationViewMode = ConversationViewMode.Normal) {
        val chat = AgentChatViewModel(target, agent.id, t.sessions)
        val undo = UndoTurnViewModel(target, t.sessions)
        compose.setContent {
            LpmTheme(darkTheme = true) {
                CompositionLocalProvider(LocalConversationView provides view) {
                    ConversationAgentChat(
                        target,
                        agent,
                        Color.Black,
                        tab = ConversationActions(),
                        onBack = {},
                        viewModel = chat,
                        undoModel = undo
                    )
                }
            }
        }
    }

    @Test
    fun `the rest of a long prompt is read, as in the tab's chat`() = runTest {
        val t = TestSession(this)
        val socket = t.connectReady(features = listOf(LpmClient.AGENT_CONVERSATION_FEATURE))
        show(t)
        // One cut inside a block reads the rest by itself once it's on screen.
        val start = """Count the log:\n```\n10:00 sav…"""
        socket.receive(
            """{"t":"conversation","id":"t-1","agent":"call","project":"api","ok":true,""" +
                """"reset":true,"items":[{"id":"a","kind":"prompt","text":"$start","cut":true}]}"""
        )
        t.scheduler.runCurrent()
        compose.waitUntil { socket.sentOf("conversationDetail").isNotEmpty() }
        val asked = socket.sentOf("conversationDetail").single()
        assertEquals("call", asked.string("agent"))
        socket.receive(
            """{"t":"conversationDetail","ok":true,""" +
                """"parts":[{"style":"markdown","text":"All of the log"}],""" +
                """"reqId":"${asked.string("reqId")}"}"""
        )
        t.scheduler.runCurrent()
        compose.waitForIdle()
        compose.onNodeWithText("All of the log").assertExists()
    }

    @Test
    fun `its work opens and closes under the line it was tapped on`() = runTest {
        val t = TestSession(this)
        val socket = t.connectReady(features = listOf(LpmClient.AGENT_CONVERSATION_FEATURE))
        show(t, ConversationViewMode.Detailed)
        val steps = (1..12).joinToString(",") {
            """{"id":"s$it","kind":"text","text":"Now $it"},""" +
                """{"id":"c$it","kind":"tool","what":"run","verb":"Ran","subject":"c$it"}"""
        }
        socket.receive(
            """{"t":"conversation","id":"t-1","agent":"call","project":"api","ok":true,""" +
                """"reset":true,"items":[{"id":"p","kind":"prompt","text":"Count the log"},""" +
                """$steps,{"id":"a","kind":"text","text":"All counted"}]}"""
        )
        t.scheduler.runCurrent()
        compose.waitForIdle()
        val work = hasContentDescription("ran 12", substring = true)
        compose.onNode(hasScrollToIndexAction()).performScrollToNode(work)
        val line = compose.onNode(work)
        line.performClick()
        compose.onNodeWithText("Now 1").assertDoesNotExist()
        val at = line.getUnclippedBoundsInRoot().top
        repeat(2) {
            compose.mainClock.autoAdvance = false
            line.performClick()
            repeat(6) {
                compose.mainClock.advanceTimeByFrame()
                assertEquals(at, line.getUnclippedBoundsInRoot().top)
            }
            compose.mainClock.autoAdvance = true
            compose.waitForIdle()
            assertEquals(at, line.getUnclippedBoundsInRoot().top)
        }
        compose.onNodeWithText("All counted").assertIsDisplayed()
    }
}
