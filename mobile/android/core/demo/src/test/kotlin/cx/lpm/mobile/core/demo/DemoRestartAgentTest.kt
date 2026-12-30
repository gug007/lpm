package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private const val CLAUDE = "demo-storefront-claude"
private const val PROJECT = "storefront"

@OptIn(ExperimentalCoroutinesApi::class)
class DemoRestartAgentTest {
    private val DemoHarness.waits: Boolean
        get() = server.world.terminals.getValue(PROJECT).single { it.id == CLAUDE }.restartsWhenDone

    private fun DemoHarness.agent(value: String) = server.demoSetAgentStatus(
        PROJECT,
        listOf(mapOf("key" to "claude_code", "value" to value, "paneID" to CLAUDE))
    )

    private fun DemoHarness.restart() =
        send("restartTerminal", "project" to PROJECT, "id" to CLAUDE, "running" to true)

    private fun DemoHarness.welcomes(): Int =
        pushed.count { it.t == "o" && it.frame.string("d")!!.startsWith("\r\n\r\n") }

    @Test
    fun anAgentAtRestStartsAgainAtOnce() = runTest {
        val demo = DemoHarness(this)
        demo.agent("Done")
        demo.restart()
        assertFalse(demo.waits)
        assertEquals(1, demo.welcomes())
    }

    @Test
    fun oneMidTurnWaitsForItsTurnToEnd() = runTest {
        val demo = DemoHarness(this)
        demo.agent("Running")
        demo.restart()
        assertTrue(demo.waits)
        assertEquals(0, demo.welcomes())
        demo.agent("Waiting")
        assertTrue(demo.waits)
        demo.agent("Done")
        assertFalse(demo.waits)
        assertEquals(1, demo.welcomes())
    }
}
