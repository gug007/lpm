package cx.lpm.mobile.feature.projects.list

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.data.agents.AgentProblemsState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentLimit
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.TerminalInfo
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AgentProblemCardTest {
    @get:Rule
    val compose = createComposeRule()

    private val events = mutableListOf<String>()

    private fun json(text: String) = Json.parseToJsonElement(text).jsonObject

    private val tab = TerminalInfo.parse(json("""{"id":"t1","label":"Fix tax","cli":"claude"}"""))
    private val stopped = ProjectAgentRow(
        id = "claude_code_t1",
        state = AgentState.Error,
        title = "Fix tax",
        provider = "Claude Code",
        terminalId = "t1",
        since = 100,
        until = null
    )
    private val stop = LimitStop.parse(
        json(
            """{"kind":"limit","accountLabel":"Main login","window":"weekly",
                "resetsAt":99999999999,"continueAt":99999999999000,
                "offer":{"account":"work","label":"Work"}}"""
        )
    )

    private fun problems(
        row: ProjectAgentRow = stopped,
        state: AgentProblemsState = AgentProblemsState(),
        tabs: List<TerminalInfo> = listOf(tab),
        tryAgain: Boolean = true,
        stop: LimitStop? = null
    ) = listOf(row).problems(tabs, ProblemInputs(state, tryAgain) { stop })

    private fun show(problem: AgentProblem, limited: Boolean = false) = compose.setContent {
        LpmTheme {
            AgentProblemCard(
                problem = problem,
                limited = limited,
                actions = AgentTabActions(
                    continueAtReset = { events += "reset ${it.id}" },
                    switchAccount = { _, offer -> events += "on ${offer.account}" }
                ),
                onTryAgain = { events += "again" }
            )
        }
    }

    @Test
    fun onlyAnAgentStoppedOnAProblemNobodyOpenedHasOne() {
        assertEquals(setOf("claude_code_t1"), problems().keys)
        assertTrue(problems(stopped.copy(seenAt = 200)).isEmpty())
        assertTrue(problems(stopped.copy(state = AgentState.Done)).isEmpty())
        assertTrue(problems(stopped.copy(terminalId = null)).isEmpty())
    }

    @Test
    fun itSaysWhatTheAgentSaidElseWhichLimitItHit() {
        val said = AgentProblemsState(
            said = mapOf("t1" to AgentProblemsState.Said(100, "API Error: 529"))
        )
        val limited = stopped.copy(limit = AgentLimit("Main login hit its weekly limit", 0))
        fun text(row: ProjectAgentRow, state: AgentProblemsState) =
            problems(row, state).getValue(row.id).text
        assertEquals("API Error: 529", text(stopped, said))
        assertNull("the last problem's words", text(stopped.copy(since = 300), said))
        assertEquals("Main login hit its weekly limit", text(limited, AgentProblemsState()))
    }

    @Test
    fun anAgentThatQuitOrAnOlderMacHasNothingToTell() {
        fun tellable(tabs: List<TerminalInfo> = listOf(tab), tryAgain: Boolean = true) =
            problems(tabs = tabs, tryAgain = tryAgain).getValue(stopped.id).tellable
        assertTrue(tellable())
        assertEquals(false, tellable(tabs = listOf(tab.copy(agentEnded = true))))
        assertEquals(false, tellable(tabs = emptyList()))
        assertEquals(false, tellable(tryAgain = false))
    }

    @Test
    fun aProblemOffersAnotherTry() {
        show(problems().getValue(stopped.id))
        compose.onNodeWithText("The turn stopped on an error").assertExists()
        compose.onNodeWithText("Try Again").performClick()
        assertEquals(listOf("again"), events)
    }

    @Test
    fun oneOnItsWayWaitsAndOneThatFailedSaysWhy() {
        val state = AgentProblemsState(
            trying = setOf("t1"),
            errors = mapOf("t1" to "The computer didn't answer")
        )
        show(problems(state = state).getValue(stopped.id))
        compose.onNodeWithText("Try Again").assertIsNotEnabled()
        compose.onNodeWithText("The computer didn't answer").assertExists()
    }

    @Test
    fun aPlansLimitOffersTheResetAndAnotherAccountInstead() {
        val limited = stopped.copy(limit = AgentLimit.of(stop))
        show(problems(limited, stop = stop).getValue(limited.id), limited = true)
        compose.onNodeWithText("Main login hit its weekly limit").assertExists()
        compose.onNodeWithText("Try Again").assertDoesNotExist()
        compose.onAllNodesWithText("Continue", substring = true).assertCountEquals(2)
        compose.onNodeWithText("Continue on Work").performClick()
        assertEquals(listOf("on work"), events)
    }
}
