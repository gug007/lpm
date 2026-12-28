package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationAgentsTray
import cx.lpm.mobile.core.model.QueuedPrompt
import cx.lpm.mobile.feature.terminal.composer.QueuedPromptActions
import cx.lpm.mobile.feature.terminal.composer.QueuedPrompts
import cx.lpm.mobile.feature.terminal.composer.WaitingPrompt
import cx.lpm.mobile.feature.terminal.composer.WaitingPrompts
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class QueuedPromptsTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val prompts = listOf(
        QueuedPrompt("a", "app", "k1", "Also bump the version", at = 1),
        QueuedPrompt("b", "app", "k1", "Then open a PR against main", at = 2)
    )

    @Test
    fun `each queued prompt can be edited, removed or sent now`() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                QueuedPrompts(
                    prompts,
                    "Claude",
                    QueuedPromptActions(
                        onEdit = { events += "edit:${it.id}" },
                        onRemove = { events += "remove:${it.id}" },
                        onSendNow = { events += "now:${it.id}" }
                    )
                )
            }
        }
        compose.onNodeWithText("2 queued for when Claude is done").assertExists()
        compose.onAllNodesWithText("Send now", useUnmergedTree = true)[1].performClick()
        compose.onAllNodesWithContentDescription("Edit")[0].performClick()
        compose.onAllNodesWithContentDescription("Remove")[1].performClick()
        assertEquals(listOf("now:b", "edit:a", "remove:b"), events)
    }

    @Test
    fun `a message for an agent at work shows as it was written`() {
        val text = ConversationAgentsTray.forwarded("reviewer", "Check the footer too")
        compose.setContent {
            LpmTheme(darkTheme = true) {
                QueuedPrompts(
                    listOf(QueuedPrompt("a", "app", "k1", text, at = 1)),
                    "Claude",
                    QueuedPromptActions()
                )
                WaitingPrompts(listOf(WaitingPrompt(text, queuedAt = 1)), {}, {})
            }
        }
        compose.onAllNodesWithText("Check the footer too").assertCountEquals(2)
    }

    @Test
    fun `a stopped agent pauses them until Resume`() {
        compose.setContent {
            LpmTheme(darkTheme = true) {
                QueuedPrompts(
                    prompts.map { it.copy(paused = true) },
                    "Claude",
                    QueuedPromptActions(onResume = { events += "resume:$it" }),
                    AgentState.Error
                )
            }
        }
        compose.onNodeWithText("2 queued · Paused · You stopped Claude").assertExists()
        compose.onNodeWithText("Resume", useUnmergedTree = true).performClick()
        assertEquals(listOf("resume:k1"), events)
    }

    @Test
    fun `a failed turn or a question says what holds them`() {
        var agent by mutableStateOf(AgentState.Error)
        var gone by mutableStateOf(false)
        compose.setContent {
            LpmTheme(darkTheme = true) {
                QueuedPrompts(prompts, "Claude", QueuedPromptActions(), agent, gone)
            }
        }
        compose.onNodeWithText(
            "2 queued · Paused · Claude hit a problem · Send now sends it anyway"
        ).assertExists()
        agent = AgentState.NeedsYou
        compose.onNodeWithText("2 queued · Waiting for your answer in Claude").assertExists()
        agent = AgentState.Working
        compose.onNodeWithText("2 queued for when Claude is done").assertExists()
        gone = true
        compose.onNodeWithText("2 queued · Waiting for Claude to start").assertExists()
    }
}
