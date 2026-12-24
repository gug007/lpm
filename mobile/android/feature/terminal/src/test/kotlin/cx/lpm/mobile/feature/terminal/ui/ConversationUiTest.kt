package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.data.conversation.PendingPrompt
import cx.lpm.mobile.core.data.conversation.PromptHold
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationFileLinks
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationItem.Kind
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.ConversationTool.State
import cx.lpm.mobile.core.model.ConversationTurnStats
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.UsageTokens
import cx.lpm.mobile.core.model.rows
import cx.lpm.mobile.feature.terminal.conversation.ConversationActions
import cx.lpm.mobile.feature.terminal.conversation.ConversationScreen
import cx.lpm.mobile.feature.terminal.conversation.ConversationUiState
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ConversationUiTest {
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
                onLoadEarlier = { events += "earlier" },
                onLoadDetail = {
                    events += "detail ${it.id}"
                    details[it.id] = ConversationDetail.Parts(
                        listOf(ConversationPart("Output", ConversationPart.Style.Code, "all good"))
                    )
                },
                detail = { details[it.id] },
                onOpenPath = { events += "open $it" },
                onReview = { events += "review $it" },
                projectPath = { it.removePrefix("/p/") },
                onCompose = { events += "compose $it" },
                onShowTerminal = { events += "terminal" },
                links = ConversationFileLinks(state.items)
            )
        )
    }

    private fun items(vararg items: ConversationItem) = ConversationUiState(
        items = items.toList(),
        rows = ConversationRow.rows(items.toList()),
        loaded = true
    )

    private val working = ProjectAgentRow(
        id = "claude_t1",
        state = AgentState.Working,
        title = "Claude",
        provider = "claude",
        terminalId = "t1",
        since = null,
        until = null
    )

    private fun tool(
        id: String,
        what: String,
        verb: String,
        subject: String,
        path: String = "",
        changes: Pair<Int, Int>? = null,
        state: State = State.Done,
        at: Long? = null,
        code: Boolean = true,
        note: String = "",
        command: String = ""
    ) = ConversationItem(
        id,
        Kind.Tool(
            ConversationTool(
                what, verb, subject, code, path, changes?.first, changes?.second, note, state,
                command = command
            )
        ),
        at
    )

    @Test
    fun `a finished turn says how long it took and what it changed`() {
        val now = System.currentTimeMillis()
        show(
            items(
                ConversationItem("p", Kind.Prompt("Fix it", 0), now),
                tool("e1", "edit", "Edited", "a.ts", "/p/a.ts", 2 to 1, at = now + 60_000),
                tool("e2", "edit", "Edited", "b.ts", "/p/b.ts", 3 to 0, at = now + 134_000)
            )
        )
        compose.onNodeWithContentDescription("Worked 2m 14s, edited 2").assertExists()
        compose.onNodeWithContentDescription("2 files changed, 5 added, 1 removed").assertExists()
        compose.onNodeWithContentDescription("b.ts, 3 added, 0 removed").performClick()
        compose.onNodeWithText("This edit has no diff to show.").assertExists()
        compose.onNodeWithText("Open Diff").performClick()
        compose.onNodeWithContentDescription("Open b.ts").performClick()
        assertEquals(listOf("detail e2", "review b.ts", "open /p/b.ts"), events)
    }

    @Test
    fun `what came in since the last look starts under a divider`() {
        val state = items(
            ConversationItem("a", Kind.Text("seen")),
            ConversationItem("b", Kind.Text("not yet"))
        ).copy(newRow = "b")
        show(state)
        compose.onNodeWithContentDescription("New since you last looked").assertExists()
    }

    @Test
    fun `an answer quotes into the reply and its files open`() {
        show(
            items(
                tool("e1", "edit", "Edited", "page.tsx", "/p/app/page.tsx"),
                ConversationItem("t", Kind.Text("Changed **page.tsx**.\n\nDone."))
            )
        )
        compose.onNodeWithContentDescription("Quote in Reply").performClick()
        assertEquals(listOf("compose > Changed page.tsx.\n> Done.\n\n"), events)
    }

    @Test
    fun `a turn's reply copies with a check and has the rest under More`() {
        val answer = ConversationItem("t", Kind.Text("Done."))
        show(items(ConversationItem("p", Kind.Prompt("Fix it", 0)), answer))
        compose.onNodeWithContentDescription("Copy").performClick()
        compose.onNodeWithContentDescription("Copied").assertExists()
        compose.onNodeWithContentDescription("More").performClick()
        compose.onNodeWithText("Copy as Markdown").assertExists()
        compose.onNodeWithText("Share").assertExists()
    }

    @Test
    fun `words still coming have no actions under them`() {
        val items =
            listOf(
                ConversationItem("p", Kind.Prompt("Fix it", 0)),
                ConversationItem("t", Kind.Text("Looking"))
            )
        show(
            ConversationUiState(
                items = items,
                rows = ConversationRow.rows(items, live = true),
                loaded = true
            )
        )
        compose.onNodeWithText("Looking").assertExists()
        compose.onNodeWithContentDescription("Quote in Reply").assertDoesNotExist()
    }

    @Test
    fun `a running command said in words shows the command under it`() {
        val items = listOf(
            tool(
                "x",
                "run",
                "Running",
                "Count characters in X draft posts",
                state = State.Running,
                code = false,
                command = "python3 count_chars.py x-drafts.md"
            )
        )
        show(
            ConversationUiState(
                items = items,
                rows = ConversationRow.rows(items, live = true),
                loaded = true,
                paced = true
            )
        )
        compose.onNodeWithText("⎿ $ python3 count_chars.py x-drafts.md").assertExists()
        compose.onNodeWithText("Open in Terminal").assertDoesNotExist()
    }

    @Test
    fun `a step that failed stays one line, saying why, until it's tapped`() {
        show(
            items(tool("x", "run", "Ran", "npm test", state = State.Failed, note = "exit 1 · boom"))
        )
        compose.onNodeWithText("all good").assertDoesNotExist()
        assertEquals(emptyList<String>(), events)
        compose.onNodeWithContentDescription("Failed, Ran npm test, exit 1 · boom").performClick()
        compose.onNodeWithText("all good").assertExists()
        assertEquals(listOf("detail x"), events)
    }

    @Test
    fun `every entry has its row and reads fold into one`() {
        show(
            items(
                ConversationItem("a", Kind.Prompt("Fix the badge", images = 2)),
                ConversationItem("b", Kind.Text("Looking into it")),
                tool("r1", "read", "Read", "a.ts"),
                tool("r2", "read", "Read", "b.ts"),
                tool("s1", "search", "Searched", "badge"),
                tool("e1", "edit", "Edited", "a.ts", "/p/a.ts", changes = 9 to 3),
                ConversationItem("n", Kind.Notice("Interrupted"))
            )
        )
        compose.onNodeWithText("Fix the badge").assertExists()
        compose.onNodeWithText("2 images").assertExists()
        compose.onNodeWithText("Looking into it").assertExists()
        compose.onNodeWithContentDescription("Done, Read 2 files, searched once").performClick()
        compose.onNodeWithContentDescription("Done, Read b.ts").assertExists()
        compose.onNodeWithContentDescription("Done, Edited a.ts, 9 added, 3 removed").assertExists()
        compose.onNodeWithText("You stopped the agent").assertExists()
        compose.onNodeWithText("Continue").assertExists()
    }

    @Test
    fun `each step says how it went, and one its agent left reads as stopped`() {
        val left = ConversationTool(
            "run", "Running", "npm test", true, "", null, null, "", State.Running, past = "Ran"
        )
        show(
            items(
                ConversationItem("r", Kind.Tool(left)),
                tool("f", "run", "Ran", "npm run lint", state = State.Failed)
            )
        )
        compose.onNodeWithContentDescription("Stopped, Ran npm test, stopped").assertExists()
        compose.onNodeWithContentDescription("Failed, Ran npm run lint").assertExists()
    }

    @Test
    fun `a step opens to what it did and its file`() {
        show(items(tool("e1", "edit", "Edited", "a.ts", "/p/a.ts")))
        compose.onNodeWithContentDescription("Done, Edited a.ts").performClick()
        compose.onNodeWithText("all good").assertExists()
        compose.onNodeWithText("Open File").performClick()
        assertEquals(listOf("detail e1", "open /p/a.ts"), events)
        compose.onNodeWithContentDescription("Done, Edited a.ts").performClick()
        compose.onNodeWithText("all good").assertDoesNotExist()
    }

    @Test
    fun `a prompt on its way shows until the transcript has it`() {
        var state by mutableStateOf(
            items().copy(sending = listOf(PendingPrompt("s1", "ship it")))
        )
        show {
            ConversationScreen(state, Color.Black, ConversationActions())
        }
        compose.onNodeWithText("ship it").assertExists()
        compose.onNodeWithText("Sending…").assertExists()
        state = items(ConversationItem("a", Kind.Prompt("ship it", 0)))
        compose.onNodeWithText("ship it").assertExists()
        compose.onNodeWithText("Sending…").assertDoesNotExist()
    }

    @Test
    fun `an agent just started shows it at work, not an empty conversation`() {
        show(ConversationUiState(loaded = true, agent = working))
        compose.onNodeWithText("No Conversation Yet").assertDoesNotExist()
        compose.onNodeWithText("Working").assertExists()
    }

    @Test
    fun `the working line names the step under way`() {
        val running = tool("r", "run", "Running", "npm test", state = State.Running)
        show(items(ConversationItem("p", Kind.Prompt("ship it", 0)), running).copy(agent = working))
        compose.onNodeWithText("Running").assertExists()
        compose.onNodeWithText("Working").assertDoesNotExist()
    }

    @Test
    fun `the working line says what the turn has written so far`() {
        val written = UsageTokens(0, 0, 0, 0, 0, 7140, 0, 7140)
        val prompt = ConversationItem(
            "p",
            Kind.Prompt("ship it", 0),
            turn = ConversationTurnStats(tokens = written)
        )
        show(items(prompt).copy(agent = working))
        compose.onNodeWithText("7.1k tokens").assertExists()
    }

    @Test
    fun `a prompt sent mid-turn says the agent reads it at its next step`() {
        show(items().copy(sending = listOf(PendingPrompt("s1", "next", queued = true))))
        compose.onNodeWithText("Sent · the agent reads it at its next step").assertExists()
        compose.onNodeWithText("Sending…").assertDoesNotExist()
    }

    @Test
    fun `a prompt held since the agent quit says so and points to the terminal`() {
        val held = PendingPrompt("s1", "hello", failed = true, heldBy = PromptHold.Quit)
        show(items().copy(sending = listOf(held)))
        compose.onNodeWithText("isn't running in this tab", substring = true).assertExists()
        compose.onNodeWithText("Show Terminal").performClick()
        assertEquals(listOf("terminal"), events)
    }

    @Test
    fun `a command the chat never got points to the terminal, not to a failure`() {
        show(items().copy(sending = listOf(PendingPrompt("s1", "/status", inTerminal = true))))
        compose.onNodeWithText("Sent to the terminal").assertExists()
        compose.onNodeWithText("Didn't reach the agent").assertDoesNotExist()
        // Letters are a pixel wide here, so the next button's touch area covers this one.
        compose.onNodeWithText("Show Terminal").performSemanticsAction(SemanticsActions.OnClick)
        assertEquals(listOf("terminal"), events)
    }

    @Test
    fun `earlier entries are asked for before the reader gets there, and from the button`() {
        show(items(ConversationItem("b", Kind.Text("hi"))).copy(more = true))
        compose.waitForIdle()
        assertEquals(listOf("earlier"), events)
        compose.onNodeWithText("Show Earlier").performClick()
        assertEquals(listOf("earlier", "earlier"), events)
    }

    @Test
    fun `an empty conversation and one that can't be read say so`() {
        var state by mutableStateOf(ConversationUiState(loaded = true))
        show { ConversationScreen(state, Color.Black, ConversationActions()) }
        compose.onNodeWithText("No Conversation Yet").assertExists()
        state = ConversationUiState(error = "No such project")
        compose.onNodeWithText("Couldn't Load the Conversation").assertExists()
        compose.onNodeWithText("No such project").assertExists()
    }
}
