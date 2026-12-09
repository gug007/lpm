package cx.lpm.mobile.core.demo

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** lpm Link on the watch in Demo Mode: the demo Mac alerts what waits on an answer. */
@OptIn(ExperimentalCoroutinesApi::class)
class DemoWatchTest {
    private fun DemoHarness.alerts(): List<Dict> = server.demoWatchAlerts()

    /** The Claude tab runs its sample turn and ends waiting on the cart badge question. */
    private fun DemoHarness.waiting() {
        send("sub", "id" to TERMINAL)
        advance(37.5)
        clear()
    }

    @Test
    fun theDemoMacAlertsWhatWaitsOnAnAnswerAsARealMacPushesIt() = runTest {
        val demo = DemoHarness(this)
        assertEquals(listOf("automation:release-notes"), demo.alerts().map { it.string("key") })

        demo.waiting()
        val alerts = demo.alerts()
        assertEquals(
            listOf("claude_code_$TERMINAL", "automation:release-notes"),
            alerts.map { it.string("key") }
        )

        val agent = alerts[0]
        assertEquals(DemoServer.SERVER_ID, agent.string("serverId"))
        assertEquals("Claude", agent.string("terminal"))
        assertEquals(TERMINAL, agent.string("terminalId"))
        assertEquals(listOf("pick", "input"), agent.strings("actions"))
        val dialog = agent.sub("dialog")
        assertEquals("demo-cart-badge", dialog.string("id"))
        assertEquals(
            listOf("Yes, update it", "Not now"),
            dialog.dictList("choices").map { it.string("label") }
        )
        assertEquals("3", dialog.string("inputKey"))

        val job = alerts[1]
        assertEquals("automation", job.string("target"))
        assertEquals("release-notes", job.string("automationId"))
        assertEquals(listOf("answerJob"), job.strings("actions"))
        val ask = job.sub("ask")
        assertEquals("confirm", ask.string("type"))
        assertEquals("Publish", ask.string("yes"))
        assertEquals("Not yet", ask.string("no"))
    }

    @Test
    fun anAnsweredQuestionIsNoLongerAlerted() = runTest {
        val demo = DemoHarness(this)
        demo.waiting()
        val agent = demo.alerts()[0]
        demo.exchange(
            0.3,
            "answerAgent",
            "project" to "storefront",
            "terminalId" to TERMINAL,
            "key" to agent["key"],
            "ts" to agent["ts"],
            "action" to "pick",
            "option" to "2",
            "dialog" to agent.sub("dialog")["id"],
            "reqId" to "w-1"
        )
        demo.exchange(
            0.3,
            "answerJobQuestion",
            "project" to "blog",
            "jobId" to "release-notes",
            "askId" to "release-notes-v24",
            "answers" to mapOf("q1" to true)
        )
        assertTrue(demo.alerts().isEmpty())
    }

    private companion object {
        const val TERMINAL = "demo-storefront-claude"
    }
}
