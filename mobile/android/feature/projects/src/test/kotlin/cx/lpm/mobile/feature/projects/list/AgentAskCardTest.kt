package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.layout.width
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentDialogTab
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.AgentAskCard
import cx.lpm.mobile.core.ui.AskListRoom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
class AgentAskCardTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private val dialog = AgentDialog(
        id = "d-1",
        question = "Run npm test?",
        details = listOf("Bash command", "Run the test suite", "npm test -- --runInBand"),
        options = listOf(
            AgentDialogOption("1", "Yes", "Run it once", typed = false),
            AgentDialogOption("2", "No", "", typed = false),
            AgentDialogOption("3", "Type something.", "", typed = true)
        )
    )
    private val read = AgentDialogRead("api", "t-1", "claude_code_t-1", 42, dialog)

    private fun show(ask: AgentAsk) = compose.setContent {
        LpmTheme {
            AgentAskCard(
                ask = ask,
                onPick = { option, _ -> events += "pick ${option.key}" },
                onOpen = { events += "open" },
                agent = "Claude"
            )
        }
    }

    @Test
    fun theQuestionItsDetailsAndEveryOptionShow() {
        show(AgentAsk(read))
        compose.onNodeWithText("Run npm test?").assertExists()
        compose.onNodeWithText("Run the test suite").assertExists()
        compose.onNodeWithText("npm test -- --runInBand").assertExists()
        compose.onNodeWithContentDescription("Option 1: Yes").assertIsEnabled().performClick()
        compose.onNodeWithContentDescription("Option 2: No").performClick()
        assertEquals(listOf("pick 1", "pick 2"), events)
    }

    private fun SemanticsNodeInteraction.clipped(): Boolean {
        val layouts = mutableListOf<TextLayoutResult>()
        fetchSemanticsNode().config[SemanticsActions.GetTextLayoutResult].action?.invoke(layouts)
        return layouts.single().hasVisualOverflow
    }

    // Real text layout, so a clipped line is measured as clipped.
    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun theWholeCommandShowsWithWhatTheMacSendsApart() {
        val long = "npm run db:migrate -- --env production --tenant acme --dry-run=false " +
            "--verbose --lock-timeout 30s --schema public --target latest --seed none"
        compose.setContent {
            LpmTheme {
                AgentAskCard(
                    ask = AgentAsk(
                        read.copy(
                            dialog = dialog.copy(
                                details = listOf("Bash command", "Migrates", long),
                                more = listOf("echo done")
                            )
                        )
                    ),
                    onPick = { _, _ -> },
                    onOpen = {},
                    agent = "Claude",
                    modifier = Modifier.width(200.dp)
                )
            }
        }
        assertFalse(compose.onNodeWithText("$long\necho done").clipped())
    }

    @Test
    fun aLongCommandInAListSaysHowMuchIsBelowAndKeepsTheAnswersInView() {
        val lines = List(80) { "migrate step_$it" }
        compose.setContent {
            LpmTheme {
                AskListRoom {
                    AgentAskCard(
                        ask = AgentAsk(read.copy(dialog = dialog.copy(details = lines))),
                        onPick = { _, _ -> },
                        onOpen = {},
                        agent = "Claude"
                    )
                }
            }
        }
        compose.onNodeWithContentDescription("Option 2: No").assertIsDisplayed()
        compose.onNodeWithText("more lines below", substring = true).performClick()
        compose.waitForIdle()
        compose.onNodeWithText("more lines below", substring = true).assertDoesNotExist()
    }

    @Test
    fun aCommandIsToldAsItsChatTellsIt() {
        show(AgentAsk(read.copy(dialog = dialog.copy(question = "Do you want to proceed?"))))
        compose.onNodeWithText("Claude wants to run a command").assertExists()
        compose.onNodeWithText("Do you want to proceed?").assertDoesNotExist()
        compose.onNodeWithText("Bash command").assertDoesNotExist()
        compose.onNodeWithText("Run the test suite").assertExists()
    }

    @Test
    fun anEditNamesItsFileAndShowsItsLines() {
        val edit = dialog.copy(
            question = "Do you want to make this edit to cart.ts?",
            details = listOf("Edit file", "src/cart.ts", "4 -const a = 1", "4 +const a = 2")
        )
        show(AgentAsk(read.copy(dialog = edit)))
        compose.onNodeWithText("Claude wants to edit cart.ts").assertExists()
        compose.onNodeWithText("+1").assertExists()
        compose.onNodeWithText("−1").assertExists()
        compose.onNodeWithText("src/").assertExists()
        compose.onNodeWithText("const a = 2").assertExists()
    }

    @Test
    fun aFormsTabsMoveToItsOtherQuestions() {
        val form = dialog.copy(
            question = "Which theme?",
            details = emptyList(),
            tabs = listOf(
                AgentDialogTab("Theme", done = false, current = true),
                AgentDialogTab("Place", done = true, current = false),
                AgentDialogTab("Submit", done = false, current = false)
            )
        )
        var ask by mutableStateOf(AgentAsk(read.copy(dialog = form), form = true))
        compose.setContent {
            LpmTheme {
                AgentAskCard(
                    ask = ask,
                    onPick = { _, _ -> },
                    onOpen = {},
                    agent = "Claude",
                    onForm = { events += "$it" }
                )
            }
        }
        compose.onNodeWithText("Place").performClick()
        assertEquals(listOf("${AgentFormAction.Tab(1)}"), events)
        compose.onNodeWithContentDescription("Next question").assertDoesNotExist()
        ask = ask.copy(form = false)
        compose.onNodeWithText("Place").assertDoesNotExist()
        compose.onNodeWithText("Question 1 of 2").assertExists()
    }

    @Test
    fun aTypedOptionAlsoOpensTheTab() {
        show(AgentAsk(read))
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        assertEquals(listOf("pick 3", "open"), events)
    }

    @Test
    fun aPickOnItsWayHoldsTheOthers() {
        show(AgentAsk(read, picking = "1"))
        compose.onNodeWithContentDescription("Option 2: No").assertIsNotEnabled()
        compose.onNodeWithText("Sent").assertDoesNotExist()
    }

    @Test
    fun aPickThatWentThroughSaysSent() {
        show(AgentAsk(read, answered = true))
        compose.onNodeWithText("Sent").assertExists()
        compose.onNodeWithContentDescription("Option 1: Yes").assertIsNotEnabled()
    }

    @Test
    fun aRefusedPickSaysWhy() {
        show(AgentAsk(read, error = "This prompt was already answered."))
        compose.onNodeWithText("This prompt was already answered.").assertExists()
        compose.onNodeWithContentDescription("Option 1: Yes").assertIsEnabled()
    }

    @Test
    fun theDeckAsksForAWaitingRowsQuestionAndShowsItUnderTheRow() {
        val row = ProjectAgentRow(
            id = "claude_code_t-1",
            state = AgentState.NeedsYou,
            title = "Claude",
            provider = "Claude",
            terminalId = "t-1",
            since = 1L,
            until = null
        )
        var asks by mutableStateOf(emptyMap<String, AgentAsk>())
        compose.setContent {
            LpmTheme {
                ProjectTerminalDeck(
                    rows = listOf(row),
                    edgeRows = AgentEdgeRows(),
                    edgeKey = "p:api",
                    onOpen = { events += "open ${it.terminalId}" },
                    asking = DeckAsking(
                        asks = asks,
                        follow = { r, terminal -> events += "follow $terminal ${r.id}" },
                        pick = { _, option, _ -> events += "pick ${option.key}" }
                    )
                )
            }
        }
        compose.waitForIdle()
        assertEquals(listOf("follow t-1 claude_code_t-1"), events)
        compose.onNodeWithText("Run npm test?").assertDoesNotExist()

        asks = mapOf(row.id to AgentAsk(read))
        compose.onNodeWithContentDescription("Option 3: Something else").performClick()
        assertEquals(
            listOf("follow t-1 claude_code_t-1", "pick 3", "open t-1"),
            events
        )
    }
}
