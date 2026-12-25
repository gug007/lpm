package cx.lpm.mobile.feature.projects.ci

import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.LaunchpadOption
import cx.lpm.mobile.core.model.LaunchpadTab
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class MemoryContinueTest {
    @get:Rule
    val compose = createComposeRule()

    private val started = mutableListOf<String>()

    private fun option(tab: String, agent: String) =
        LaunchpadOption(id = "$tab:$agent", label = agent, agent = agent)

    private fun tab(id: String, vararg agents: String, menu: Boolean = false): LaunchpadTab {
        val options = agents.map { option(id, it) }
        return LaunchpadTab(id, id, options, if (menu) null else options.firstOrNull())
    }

    private fun show(state: MemoryContinueUiState, enabled: Boolean = true) = compose.setContent {
        LpmTheme { MemoryContinueButtons(state, enabled, onStart = { started += it.id }) }
    }

    @Test
    fun theAgentLastContinuedInLeadsThenTheNewTabSheets() {
        val tabs = listOf(tab("a", "claude"), tab("b", "claude", "codex"))
        fun lead(last: MemoryContinuePick?, newTab: String = "terminal") =
            continueLead(tabs, last, newTab)?.id
        assertEquals("a:claude", lead(null))
        assertEquals("b:codex", lead(null, newTab = "b:codex"))
        assertEquals("b:claude", lead(MemoryContinuePick("b:claude", "claude"), "b:codex"))
        assertEquals("b:codex", lead(MemoryContinuePick("gone", "codex")))
        assertEquals("a:claude", lead(MemoryContinuePick("gone", "gone")))
    }

    @Test
    fun aMenuAloneStillHasALeadAndNoAgentHasNone() {
        val menu = listOf(tab("m", "codex", "claude", menu = true))
        assertEquals("m:codex", continueLead(menu, null, "")?.id)
        assertNull(continueLead(emptyList(), null, "claude"))
    }

    @Test
    fun theButtonStartsTheLeadAndTheArrowTheOthers() {
        val options = listOf(option("a", "Claude"), option("b", "Codex"))
        show(MemoryContinueUiState(offered = true, options = options, lead = options[0]))
        compose.onNodeWithText("Continue in Claude").performClick()
        compose.onNodeWithContentDescription("Continue in another agent").performClick()
        compose.onNodeWithText("Continue in Codex").performClick()
        assertEquals(listOf("a:Claude", "b:Codex"), started)
    }

    @Test
    fun oneAgentHasNoArrowAndTheOneStartingCannotStartTwice() {
        val only = option("a", "Claude")
        show(
            MemoryContinueUiState(
                offered = true,
                options = listOf(only),
                lead = only,
                starting = true
            )
        )
        compose.onNodeWithContentDescription("Continue in another agent").assertDoesNotExist()
        compose.onNodeWithText("Continue in Claude").assertDoesNotExist()
        compose.onNodeWithText("Starting…").performClick()
        assertEquals(emptyList<String>(), started)
    }

    @Test
    fun noAgentSaysWhatToDo() {
        show(MemoryContinueUiState(offered = true, options = emptyList()))
        compose.onNodeWithText("Continue").assertIsNotEnabled()
        compose.onNodeWithText("Install an agent on your Mac to continue this session")
            .assertExists()
    }

    @Test
    fun aSessionBeingDeletedCannotBeContinued() {
        val only = option("a", "Claude")
        val state = MemoryContinueUiState(offered = true, options = listOf(only), lead = only)
        show(state, enabled = false)
        compose.onNodeWithText("Continue in Claude").assertIsNotEnabled()
    }

    @Test
    fun beforeTheAgentsAreKnownItOnlySaysContinue() {
        show(MemoryContinueUiState(offered = true))
        compose.onNodeWithText("Continue").assertIsNotEnabled()
        compose.onNodeWithText("Install an agent", substring = true).assertDoesNotExist()
    }
}
