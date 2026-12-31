package cx.lpm.mobile.feature.terminal.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.link.LinkStatusLine
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.feature.terminal.AgentTiming
import cx.lpm.mobile.feature.terminal.TerminalTitle
import cx.lpm.mobile.feature.terminal.TitleAgents
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The line over a tab's title: its project, then what the agent is at. */
@RunWith(RobolectricTestRunner::class)
class TerminalTitleTest {
    @get:Rule
    val compose = createComposeRule()

    private var agent by mutableStateOf<AgentTiming?>(null)
    private var link by mutableStateOf<LinkStatusLine?>(null)

    private fun show(project: String) = compose.setContent {
        LpmTheme {
            Box(Modifier.width(180.dp)) {
                TerminalTitle(
                    label = "Fix badge",
                    project = project,
                    statusLine = link,
                    agent = agent,
                    tells = null,
                    git = null,
                    gitLoading = false,
                    agents = TitleAgents(false, "storefront", "t1", { emptyList() }, {})
                )
            }
        }
    }

    private fun line(text: String) = compose.onNodeWithText(text, useUnmergedTree = true)

    @Test
    fun theProjectIsNamedAndThenItsAgent() {
        show("storefront")
        line("storefront").assertIsDisplayed()
        val now = System.currentTimeMillis()
        agent = AgentTiming(AgentState.NeedsYou, now - 8_000, now)
        line("storefront").assertIsDisplayed()
        line("Needs you 8s").assertIsDisplayed()
        agent = AgentTiming(AgentState.Working, now - 65_000, now)
        line("Working 1m 5s").assertIsDisplayed()
    }

    @Test
    fun aLongProjectShortensBeforeTheState() {
        val now = System.currentTimeMillis()
        agent = AgentTiming(AgentState.NeedsYou, now - 8_000, now)
        val project = "a-project-with-a-name-longer-than-the-title-has-room-for"
        show(project)
        val state = line("Needs you 8s").getUnclippedBoundsInRoot()
        assertTrue(state.right <= 180.dp)
        assertTrue(line(project).getUnclippedBoundsInRoot().right < state.left)
    }

    @Test
    fun aComputerThatIsAwaySaysSoInstead() {
        link = LinkStatusLine("Offline", LinkStatusLine.Tone.Problem)
        show("storefront")
        line("Offline").assertIsDisplayed()
        line("storefront").assertDoesNotExist()
    }
}
