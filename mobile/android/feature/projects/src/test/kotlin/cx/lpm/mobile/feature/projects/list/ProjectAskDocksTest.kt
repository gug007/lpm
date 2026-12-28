package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.feature.projects.project
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ProjectAskDocksTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private lateinit var scroll: ScrollState
    private var folded by mutableStateOf(false)
    private var asks by mutableStateOf(listOf(ask("api", 10), ask("web", 20)))

    private fun ask(name: String, since: Long): ProjectAsk {
        val agent = ProjectAgentRow(
            id = "claude_code_$name",
            state = AgentState.NeedsYou,
            title = "$name task",
            provider = "Claude Code",
            terminalId = "t-$name",
            since = since,
            until = null
        )
        val dialog = AgentDialog(
            id = "d-$name",
            question = "Deploy $name?",
            details = emptyList(),
            options = listOf(
                AgentDialogOption("1", "Yes", "", typed = false),
                AgentDialogOption("2", "No", "", typed = false)
            )
        )
        val read = AgentDialogRead(name, "t-$name", agent.id, 42, dialog)
        return ProjectAsk(
            id = name,
            row = name,
            project = project(name),
            machine = null,
            agent = agent,
            terminal = "t-$name",
            readable = true,
            ask = AgentAsk(read)
        )
    }

    /** A long list with api's row at its top and web's under it, then nothing waiting. */
    private fun show() = compose.setContent {
        LpmTheme {
            val rows = remember { AgentEdgeRows() }
            scroll = rememberScrollState()
            Box(Modifier.size(360.dp, 600.dp)) {
                Column(
                    Modifier
                        .verticalScroll(scroll)
                        .onPlaced { rows.content = it }
                ) {
                    for (ask in asks) {
                        AgentEdgeRow(rows, ask.row, listOf(EdgeTone.NeedsYou)) {
                            Box(Modifier.fillMaxWidth().height(100.dp))
                        }
                    }
                    Box(Modifier.height(3_000.dp))
                }
                ProjectAskDocks(
                    asks = asks,
                    folded = folded,
                    rows = rows,
                    scroll = scroll,
                    actions = AskDockActions(
                        follow = { events += "follow ${it.id}" },
                        pick = { read, option, _ ->
                            events += "pick ${read.terminalId} ${option.key}"
                        },
                        open = { events += "open ${it.id}" },
                        fold = {
                            events += "fold $it"
                            folded = it
                        }
                    )
                )
            }
        }
    }

    private fun scrollTo(value: Int) {
        compose.runOnIdle { runBlocking { scroll.scrollTo(value) } }
        compose.waitForIdle()
    }

    @Test
    fun `a question docks once its row is out of view and lets go when it is back`() {
        show()
        compose.onNodeWithText("Deploy api?").assertDoesNotExist()
        scrollTo(Int.MAX_VALUE)
        compose.onNodeWithText("Deploy api?").assertExists()
        compose.onNodeWithText("Deploy web?").assertDoesNotExist()
        assertEquals(listOf("follow api"), events)

        compose.onNodeWithContentDescription("Show api in the list").performClick()
        compose.waitForIdle()
        assertEquals(0, scroll.value)
        compose.onNodeWithText("Deploy api?").assertDoesNotExist()
    }

    @Test
    fun `it is answered from the dock, though not as it turns up`() {
        show()
        scrollTo(1_500)
        compose.onNodeWithContentDescription("Option 1: Yes").performClick()
        compose.waitForIdle()
        assertTrue(events.none { it.startsWith("pick") })
        compose.mainClock.advanceTimeBy(600)
        compose.onNodeWithContentDescription("Option 1: Yes").performClick()
        compose.waitForIdle()
        assertEquals("pick t-api 1", events.last())
    }

    @Test
    fun `the next one waiting is a tap away`() {
        show()
        scrollTo(1_500)
        compose.onNodeWithContentDescription("1 of 2 waiting, show the next").performClick()
        compose.onNodeWithText("Deploy web?").assertExists()
        compose.onNodeWithText("Deploy api?").assertDoesNotExist()
        compose.onNodeWithContentDescription("2 of 2 waiting, show the next").performClick()
        compose.onNodeWithText("Deploy api?").assertExists()
    }

    @Test
    fun `it folds to a line that says who waits and opens again`() {
        show()
        scrollTo(1_500)
        compose.onNodeWithContentDescription("Fold to one line").performClick()
        compose.onNodeWithText("needs you", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("Option 1: Yes").assertDoesNotExist()
        compose.onNodeWithText("Deploy api?", useUnmergedTree = true).performClick()
        compose.onNodeWithContentDescription("Option 1: Yes").assertExists()
        assertEquals(listOf("fold true", "fold false"), events.filter { it.startsWith("fold") })
    }

    @Test
    fun `it goes with the wait`() {
        show()
        scrollTo(1_500)
        asks = asks.drop(1)
        compose.waitForIdle()
        compose.onNodeWithText("Deploy api?").assertDoesNotExist()
        compose.onNodeWithText("Deploy web?").assertExists()
        asks = emptyList()
        compose.waitForIdle()
        compose.onNodeWithText("Deploy web?").assertDoesNotExist()
    }
}
