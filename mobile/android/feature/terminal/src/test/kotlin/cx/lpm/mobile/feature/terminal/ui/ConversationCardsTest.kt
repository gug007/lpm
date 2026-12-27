package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.SemanticsProperties.StateDescription
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationAgentRun
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTodo
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.ConversationTool.State
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import cx.lpm.mobile.feature.terminal.conversation.JumpToEndButton
import cx.lpm.mobile.feature.terminal.conversation.preview
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The cards a conversation's turns draw as: steps, work, plans, subagents, rules. */
@RunWith(RobolectricTestRunner::class)
class ConversationCardsTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()
    private val details = mutableStateMapOf<String, ConversationDetail>()

    private fun show(content: @Composable () -> Unit) =
        compose.setContent { LpmTheme(darkTheme = true) { content() } }

    private fun show(state: ConversationUiState) = show {
        ConversationScreen(
            state = state,
            background = Color.Black,
            actions = ConversationActions(
                onLoadDetail = {
                    events += "detail ${it.id}"
                    details[it.id] = ConversationDetail.Parts(
                        listOf(ConversationPart("Report", ConversationPart.Style.Code, "In full"))
                    )
                },
                detail = { details[it.id] }
            )
        )
    }

    private fun items(vararg items: ConversationItem, live: Boolean = false) = ConversationUiState(
        items = items.toList(),
        rows = ConversationRow.rows(items.toList(), live),
        loaded = true
    )

    private fun tool(
        id: String,
        what: String,
        verb: String,
        subject: String,
        state: State = State.Done,
        at: Long? = null,
        todos: List<ConversationTodo>? = null,
        agent: ConversationAgentRun? = null
    ) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(what, verb, subject, true, "", null, null, "", state, todos, agent)
        ),
        at
    )

    @Test
    fun `a finished turn's work folds behind one line that opens to it`() {
        val now = System.currentTimeMillis()
        show(
            items(
                ConversationItem("p", Kind.Prompt("Fix it", 0), now),
                tool("x1", "run", "Ran", "npm test", at = now + 30_000),
                tool("e1", "edit", "Edited", "a.ts", at = now + 60_000),
                ConversationItem("t", Kind.Text("Fixed."), now + 252_000)
            )
        )
        compose.onNodeWithContentDescription("Done, Edited a.ts").assertDoesNotExist()
        compose.onNodeWithContentDescription("Worked 4m 12s, ran 1").performClick()
        compose.onNodeWithContentDescription("Done, Edited a.ts").assertExists()
        compose.onNodeWithContentDescription("Done, Ran npm test").assertExists()
        compose.onNodeWithText("Fixed.").assertExists()
    }

    @Test
    fun `a subagent shows how it went and opens to its report`() {
        show(
            items(
                tool(
                    "a1",
                    "other",
                    "Ran",
                    "Find the flaky test",
                    agent = ConversationAgentRun("explore", 185.0, 31, "**Found** it in `cart.ts`.")
                )
            )
        )
        compose.onNodeWithText("Find the flaky test").assertExists()
        compose.onNodeWithText("Explore agent · 3m 5s · 31 steps").assertExists()
        compose.onNodeWithText("Found it in cart.ts.").assertExists()
        compose.onNodeWithText("Show the full report").performClick()
        compose.onNodeWithText("In full").assertExists()
        compose.onNodeWithText("Hide the full report").assertExists()
        assertEquals(listOf("detail a1"), events)
    }

    @Test
    fun `a working subagent shows how long it's been at it, its steps and the newest`() {
        val now = System.currentTimeMillis()
        val run = ConversationAgentRun("explore", steps = 7, now = "Searching flaky")
        show(
            items(
                ConversationItem("p", Kind.Prompt("Go", 0), now - 40_000),
                tool(
                    "a1",
                    "other",
                    "Running agent",
                    "Find the flaky test",
                    state = State.Running,
                    at = now - 38_500,
                    agent = run
                ),
                live = true
            ).copy(
                agent = ProjectAgentRow(
                    id = "claude_t1",
                    state = AgentState.Working,
                    title = "Claude",
                    provider = "claude",
                    terminalId = "t1",
                    since = null,
                    until = null
                ),
                paced = true
            )
        )
        compose.onNodeWithText("Explore agent · 3", substring = true).assertExists()
        compose.onNodeWithText("s · 7 steps", substring = true).assertExists()
        compose.onNodeWithText("Searching flaky").assertExists()
    }

    @Test
    fun `a shell block in an answer opens in a new terminal, typed but not run`() {
        val ran = mutableListOf<String>()
        show {
            ConversationScreen(
                state = items(
                    ConversationItem(
                        "t",
                        Kind.Text("Try:\n\n```console\n$ npm test\n> 12 passed\n```")
                    )
                ),
                background = Color.Black,
                actions = ConversationActions(onRunCommand = { ran += it })
            )
        }
        compose.onNodeWithText("Run in Terminal").performClick()
        assertEquals(listOf("npm test"), ran)
        // The block's own, and the reply's under it.
        compose.onAllNodesWithContentDescription("Copy").assertCountEquals(2)
    }

    @Test
    fun `a long plan keeps to what the agent's on until all of it is asked for`() {
        val todos = (1..12).map {
            ConversationTodo(
                "Step $it",
                when {
                    it < 6 -> ConversationTodo.State.Done
                    it == 6 -> ConversationTodo.State.Active
                    else -> ConversationTodo.State.Pending
                }
            )
        }
        show(items(ConversationItem("p", Kind.Prompt("Go", 0))).copy(plan = todos))
        compose.onNodeWithText("5 done").assertExists()
        compose.onNodeWithContentDescription("Step 6").assertExists()
        compose.onNodeWithContentDescription("Step 8").assertExists()
        compose.onNodeWithContentDescription("Step 9").assertDoesNotExist()
        compose.onNodeWithContentDescription("Step 5").assertDoesNotExist()
        compose.onNodeWithText("4 more after these · Show All 12").performClick()
        compose.onNodeWithContentDescription("Step 12").assertExists()
        compose.onNodeWithText("5 done").assertDoesNotExist()
        compose.onNodeWithText("Show Less").performClick()
        compose.onNodeWithContentDescription("Step 12").assertDoesNotExist()
    }

    @Test
    fun `the plan the agent works from is pinned under the list`() {
        val todos = listOf(
            ConversationTodo("Read the tests", ConversationTodo.State.Done),
            ConversationTodo("Fix the bug", ConversationTodo.State.Active),
            ConversationTodo("Ship it", ConversationTodo.State.Pending)
        )
        show(items(ConversationItem("p", Kind.Prompt("Go", 0))).copy(plan = todos))
        compose.onNodeWithContentDescription("Plan, 1 of 3 done").assertExists()
        compose.onNodeWithContentDescription("Fix the bug").assertExists()
    }

    @Test
    fun `a plan with every item done folds to its line, which opens to the items`() {
        val todos = listOf(
            ConversationTodo("Read the tests", ConversationTodo.State.Done),
            ConversationTodo("Ship it", ConversationTodo.State.Done)
        )
        show(items(ConversationItem("p", Kind.Prompt("Go", 0))).copy(plan = todos))
        val line = compose.onNodeWithContentDescription("Plan, 2 of 2 done")
        line.assert(SemanticsMatcher.expectValue(StateDescription, "Collapsed"))
        compose.onNodeWithContentDescription("Ship it").assertDoesNotExist()
        line.performClick()
        line.assert(SemanticsMatcher.expectValue(StateDescription, "Expanded"))
        compose.onNodeWithContentDescription("Ship it").assertExists()
    }

    @Test
    fun `a gap, a new day and a compaction read as rules and a band`() {
        val nine = LocalDate.now().atTime(9, 0).atZone(ZoneId.systemDefault())
            .toInstant().toEpochMilli()
        show(
            items(
                ConversationItem("p1", Kind.Prompt("One", 0), nine - 1_000),
                ConversationItem("t1", Kind.Text("Done one"), nine),
                ConversationItem("n", Kind.Notice("Conversation compacted")),
                ConversationItem("p2", Kind.Prompt("Two", 0), nine + 3 * 3_600_000),
                live = true
            )
        )
        compose.onNodeWithText(
            "Context compacted. The agent now works from a summary of everything above."
        ).assertExists()
        compose.onNodeWithContentDescription("3 hours later").assertExists()
    }

    @Test
    fun `the conversation's shape stands in until it loads`() {
        show(ConversationUiState())
        compose.onNodeWithContentDescription("Loading the conversation").assertIsDisplayed()
    }

    @Test
    fun `the way back to the end says what came in`() {
        show { JumpToEndButton(count = 3, newest = "Edited a.ts", onClick = {}) }
        compose.onNodeWithText("3 new · Edited a.ts", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("Scroll to Latest")
            .assert(SemanticsMatcher.expectValue(StateDescription, "3 new: Edited a.ts"))
    }

    @Test
    fun `an entry in a few words`() {
        assertEquals(
            "Fix the badge",
            ConversationItem("p", Kind.Prompt("\nFix the badge\nnow", 0)).preview()
        )
        assertEquals("Done here", ConversationItem("t", Kind.Text("**Done** here")).preview())
        assertEquals("Ran npm test", tool("x", "run", "Ran", "npm test").preview())
        val long = ConversationItem("n", Kind.Notice("a".repeat(60))).preview()
        assertEquals("a".repeat(39) + "…", long)
    }
}
