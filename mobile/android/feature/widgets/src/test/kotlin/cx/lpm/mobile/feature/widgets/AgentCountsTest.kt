package cx.lpm.mobile.feature.widgets

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.AgentWidgetRow
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AgentCountsTest {
    private val res = ApplicationProvider.getApplicationContext<Context>().resources

    private fun row(key: String, state: AgentState) =
        AgentWidgetRow(project = "storefront", key = key, title = key, state = state)

    @Test
    fun countsEveryMacsWaitingAndWorkingAgents() {
        val macs = listOf(
            AgentWidgetMac(
                "a",
                listOf(row("1", AgentState.NeedsYou), row("2", AgentState.Working))
            ),
            AgentWidgetMac("b", listOf(row("3", AgentState.Working), row("4", AgentState.Done)))
        )
        assertEquals(AgentCounts(needsYou = 1, working = 2), AgentCounts.of(macs))
    }

    @Test
    fun theTileLineReadsAsTheIosControlDoes() {
        assertEquals("1 needs you", AgentCounts(1, 3).line(res))
        assertEquals("2 need you", AgentCounts(2, 0).line(res))
        assertEquals("3 working", AgentCounts(0, 3).line(res))
        assertEquals("Nothing needs you", AgentCounts(0, 0).line(res))
    }
}
